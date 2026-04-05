import Phaser from 'phaser';
import {
  SCENES, TILE_SIZE, SCALE, MAP_WIDTH, MAP_HEIGHT, TILES, EVENTS, MAX_FLOOR, COLORS,
} from '../utils/Constants';
import { DungeonGenerator, DungeonData, Room } from '../systems/DungeonGenerator';
import { CombatSystem } from '../systems/CombatSystem';
import { FogOfWar } from '../systems/FogOfWar';
import { Player } from '../entities/Player';
import { Enemy } from '../entities/Enemy';
import { Skeleton } from '../entities/enemies/Skeleton';
import { Slime } from '../entities/enemies/Slime';
import { Bat } from '../entities/enemies/Bat';
import { Shadow } from '../entities/enemies/Shadow';
import { Boss } from '../entities/enemies/Boss';
import { HealthBar } from '../ui/HealthBar';
import { spawnDamageNumber } from '../ui/DamageNumber';
import { EventBus } from '../utils/EventBus';
import { generateChestDrop, generateEliteDrop, Equipment } from '../systems/EquipmentSystem';
import { writeSave, clearSave, SaveData, loadSave } from '../systems/SaveSystem';
import { addScore } from '../systems/LeaderboardSystem';

interface EnemyEntry {
  enemy: Enemy;
  hpBar: HealthBar;
  shieldGraphic?: Phaser.GameObjects.Graphics;
}

export interface MapItem {
  type: 'potion' | 'chest' | 'shop';
  tileX: number;
  tileY: number;
  sprite: Phaser.GameObjects.Container;
}

interface Projectile {
  tileX: number;
  tileY: number;
  dx: number;
  dy: number;
  damage: number;
  type: 'sonic' | 'shadow';
  sprite: Phaser.GameObjects.Container;
  turnsLeft: number;
  sourceName: string;
}

/** Elite boss count range per floor (index = floor number, 0=unused, 10=final boss) */
const ELITE_COUNT: [number, number][] = [
  [0, 0], // floor 0 (unused)
  [0, 0], // floor 1: no elites
  [1, 1], // floor 2
  [1, 1], // floor 3
  [1, 2], // floor 4
  [1, 1], // floor 5
  [2, 3], // floor 6
  [1, 2], // floor 7
  [2, 3], // floor 8
  [3, 3], // floor 9
  [0, 0], // floor 10: final boss only
];

/** Enemy count range per floor [min, max] */
const ENEMY_COUNT: [number, number][] = [
  [0, 0],   // floor 0 (unused)
  [10, 12], // floor 1
  [16, 18], // floor 2
  [20, 24], // floor 3
  [24, 28], // floor 4
  [28, 32], // floor 5
  [30, 36], // floor 6
  [34, 40], // floor 7
  [38, 45], // floor 8
  [42, 50], // floor 9
  [25, 30], // floor 10 (+ final boss)
];

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private dungeon!: DungeonData;
  private enemies: EnemyEntry[] = [];
  private items: MapItem[] = [];
  private projectiles: Projectile[] = [];
  private combat = new CombatSystem();
  private fog!: FogOfWar;
  private floor = 1;
  private turnLock = false;
  private panelOpen = false;
  private keyDownHandler?: (event: KeyboardEvent) => void;
  private keyUpHandler?: (event: KeyboardEvent) => void;
  private continuing = false;

  // Key-repeat system
  private heldKeys = new Map<string, { dx: number; dy: number }>();
  private lastMoveCode = '';
  private keyHoldStart = 0;
  private lastRepeatAt = 0;
  private readonly REPEAT_DELAY = 150;
  private readonly REPEAT_RATE = 100;

  // Elite & Boss tracking
  private eliteRoomIndices: number[] = [];
  private eliteWarningsShown = new Set<number>(); // enemy IDs already warned
  private bossRoom: Room | null = null;            // final boss room (floor 10)
  private bossWarningShown = false;

  constructor() {
    super(SCENES.GAME);
  }

  init(data?: { floor?: number; continuing?: boolean }): void {
    this.floor = data?.floor ?? 1;
    this.continuing = data?.continuing ?? false;
    this.enemies = [];
    this.items = [];
    this.projectiles = [];
    this.turnLock = false;
    this.panelOpen = false;
    this.heldKeys.clear();
    this.lastMoveCode = '';
    this.eliteRoomIndices = [];
    this.eliteWarningsShown.clear();
    this.bossRoom = null;
    this.bossWarningShown = false;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x000000);
    this.cameras.main.fadeIn(400, 0, 0, 0);

    // Generate dungeon
    const generator = new DungeonGenerator();
    this.dungeon = generator.generate();

    // Build tilemap
    this.buildTilemap();

    // Spawn player
    const sp = this.dungeon.spawnPoint;
    this.player = new Player(this, sp.x, sp.y, this.dungeon.tiles);

    // Restore save data if continuing
    if (this.continuing) {
      const save = loadSave();
      if (save) {
        this.player.hp = save.hp;
        this.player.maxHp = save.maxHp;
        this.player.baseAtk = save.atk;
        this.player.baseDef = save.def;
        this.player.baseCrit = save.baseCrit ?? 0;
        this.player.gold = save.gold;
        this.player.level = save.level;
        this.player.exp = save.exp;
        this.player.kills = save.kills;
        this.player.startTime = Date.now() - save.elapsed;
        this.player.equipped = save.equipped;
        this.player.inventory = save.inventory;
      }
    }

    // Fog of War
    this.fog = new FogOfWar(this, this.dungeon.tiles);
    this.fog.update(this.player.tileX, this.player.tileY);

    // Spawn enemies & items & shop
    this.spawnEnemies();
    this.spawnItems();
    this.spawnShop();

    // Camera — restrict viewport so the right HUD panel doesn't cover the game
    const { width, height } = this.scale;
    const panelW = 180;
    this.cameras.main.setViewport(0, 0, width - panelW, height);
    const mapPW = MAP_WIDTH * TILE_SIZE * SCALE;
    const mapPH = MAP_HEIGHT * TILE_SIZE * SCALE;
    this.cameras.main.setBounds(0, 0, mapPW, mapPH);
    this.cameras.main.startFollow(this.player.sprite, true, 0.1, 0.1);

    // Listen for panel state (blocks game input)
    EventBus.on(EVENTS.PANEL_STATE, (open: boolean) => {
      this.panelOpen = open;
    });

    // ── Input: key-repeat system ──
    this.keyDownHandler = (event: KeyboardEvent) => {
      if (this.panelOpen) return;
      if (event.code === 'KeyI' || event.code === 'Escape') return;

      let dx = 0, dy = 0;
      switch (event.code) {
        case 'KeyW': case 'ArrowUp': dy = -1; break;
        case 'KeyS': case 'ArrowDown': dy = 1; break;
        case 'KeyA': case 'ArrowLeft': dx = -1; break;
        case 'KeyD': case 'ArrowRight': dx = 1; break;
        default: return;
      }
      event.preventDefault();

      if (!this.heldKeys.has(event.code)) {
        this.heldKeys.set(event.code, { dx, dy });
        this.lastMoveCode = event.code;
        this.keyHoldStart = this.time.now;
        this.lastRepeatAt = 0;

        if (!this.turnLock && this.player.hp > 0 && !this.player.isAnimating) {
          this.doPlayerTurn(dx, dy);
        }
      }
    };

    this.keyUpHandler = (event: KeyboardEvent) => {
      this.heldKeys.delete(event.code);
      if (event.code === this.lastMoveCode && this.heldKeys.size > 0) {
        const entries = [...this.heldKeys.entries()];
        const last = entries[entries.length - 1];
        this.lastMoveCode = last[0];
        this.keyHoldStart = this.time.now;
        this.lastRepeatAt = 0;
      }
    };

    this.input.keyboard!.on('keydown', this.keyDownHandler, this);
    this.input.keyboard!.on('keyup', this.keyUpHandler, this);

    this.showFloorLabel();

    // Launch UI overlay
    this.scene.launch(SCENES.UI, {
      player: this.player,
      floor: this.floor,
      fog: this.fog,
      dungeon: this.dungeon,
      enemies: this.enemies,
      items: this.items,
    });
  }

  update(): void {
    if (this.panelOpen || this.turnLock || this.player.hp <= 0 || this.player.isAnimating) return;

    const held = this.heldKeys.get(this.lastMoveCode);
    if (!held) return;

    const now = this.time.now;
    const holdDuration = now - this.keyHoldStart;

    if (holdDuration >= this.REPEAT_DELAY) {
      if (this.lastRepeatAt === 0) {
        this.lastRepeatAt = now;
        this.doPlayerTurn(held.dx, held.dy);
      } else if (now - this.lastRepeatAt >= this.REPEAT_RATE) {
        this.lastRepeatAt = now;
        this.doPlayerTurn(held.dx, held.dy);
      }
    }
  }

  shutdown(): void {
    if (this.keyDownHandler) {
      this.input.keyboard?.off('keydown', this.keyDownHandler, this);
    }
    if (this.keyUpHandler) {
      this.input.keyboard?.off('keyup', this.keyUpHandler, this);
    }
    this.heldKeys.clear();
    EventBus.off(EVENTS.PANEL_STATE);
  }

  // ══════════════════════════════════════════════════════════════
  //  TURN SYSTEM
  // ══════════════════════════════════════════════════════════════

  private doPlayerTurn(dx: number, dy: number): void {
    this.turnLock = true;
    const targetX = this.player.tileX + dx;
    const targetY = this.player.tileY + dy;

    // Check enemy at target
    const entry = this.enemies.find(e => !e.enemy.isDead && e.enemy.tileX === targetX && e.enemy.tileY === targetY);
    if (entry) {
      this.attackEnemy(entry, () => {
        if (!entry.enemy.isDead) {
          this.enemyCounterAttack(entry.enemy, () => this.doEnemyTurns());
        } else {
          this.doEnemyTurns();
        }
      });
      return;
    }

    // Move player
    if (!this.player.canWalk(targetX, targetY)) {
      this.turnLock = false;
      return;
    }

    this.player.move(dx, dy, () => {
      this.fog.update(this.player.tileX, this.player.tileY);
      this.updateEnemyVisibility();
      this.checkEliteProximity();
      this.checkTile();
      if (this.player.hp > 0 && !this.turnLock) return;
      this.doEnemyTurns();
    });
  }

  private doEnemyTurns(): void {
    // 1. Advance existing projectiles first
    this.advanceProjectiles();

    const allEnemies = this.enemies.map(e => e.enemy);

    for (const entry of this.enemies) {
      if (entry.enemy.isDead) continue;

      // Clear previous shield visual
      this.clearDefenseVisual(entry);

      entry.enemy.doTurn(this.player.tileX, this.player.tileY, this.dungeon.tiles, allEnemies);

      // Defense state
      if (entry.enemy.isDefending) {
        this.showDefenseVisual(entry);
        EventBus.emit(EVENTS.COMBAT_LOG, `${entry.enemy.name} is defending!`);
        this.updateHpBarPosition(entry);
        continue; // Defending = no attack, no move (already handled in doTurn)
      }

      // Melee attack
      const dist = Math.abs(entry.enemy.tileX - this.player.tileX) + Math.abs(entry.enemy.tileY - this.player.tileY);
      if (dist <= 1 && entry.enemy.aiState === 'attack') {
        this.enemyAttacksPlayer(entry.enemy);
      }

      // Ranged attack
      if (entry.enemy.wantsRangedAttack) {
        this.spawnProjectile(entry.enemy);
      }

      this.updateHpBarPosition(entry);
    }

    this.updateEnemyVisibility();
    this.updateProjectileVisibility();

    this.autoSave();

    this.turnLock = false;
    if (this.player.hp <= 0) {
      this.handleDeath();
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  COMBAT
  // ══════════════════════════════════════════════════════════════

  private attackEnemy(entry: EnemyEntry, onComplete: () => void): void {
    const { enemy, hpBar } = entry;
    const result = this.combat.calculateDamage(
      this.player.atk, enemy.def,
      this.player.critChance, this.player.lifesteal, 0,
    );

    // Apply defense reduction (70% less damage when defending)
    let finalDamage = result.damage;
    if (enemy.isDefending) {
      finalDamage = Math.max(1, Math.floor(result.damage * 0.3));
      // Break defense after being hit
      enemy.isDefending = false;
      this.clearDefenseVisual(entry);
      const pos = enemy.sprite;
      const shieldTxt = this.add.text(pos.x, pos.y - 30, 'BLOCKED!', {
        fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold',
        color: '#4488ff', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(101);
      this.tweens.add({ targets: shieldTxt, y: shieldTxt.y - 20, alpha: 0, duration: 800, onComplete: () => shieldTxt.destroy() });
      EventBus.emit(EVENTS.COMBAT_LOG, `${enemy.name}'s defense reduced damage! (${result.damage} → ${finalDamage})`);
    }

    enemy.takeDamage(finalDamage);

    // Damage number
    if (result.isCrit) {
      spawnDamageNumber(this, enemy.sprite.x, enemy.sprite.y - 24, finalDamage, '#ffdd00');
      const critTxt = this.add.text(enemy.sprite.x, enemy.sprite.y - 36, 'CRITICAL!', {
        fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#ffdd00',
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(101);
      this.tweens.add({ targets: critTxt, y: critTxt.y - 20, alpha: 0, duration: 900, onComplete: () => critTxt.destroy() });
      EventBus.emit(EVENTS.COMBAT_LOG, `CRITICAL! You hit ${enemy.name} for ${finalDamage}!`);
    } else {
      spawnDamageNumber(this, enemy.sprite.x, enemy.sprite.y - 16, finalDamage, '#ffffff');
      if (!enemy.isDefending) {
        EventBus.emit(EVENTS.COMBAT_LOG, `You hit ${enemy.name} for ${finalDamage}`);
      }
    }

    // Lifesteal (based on actual damage dealt)
    const lifestealHeal = this.player.lifesteal > 0 ? Math.floor(finalDamage * this.player.lifesteal) : 0;
    if (lifestealHeal > 0) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + lifestealHeal);
      const pos = this.player.getWorldPos();
      spawnDamageNumber(this, pos.x + 16, pos.y - 8, lifestealHeal, '#44ff44');
      EventBus.emit(EVENTS.COMBAT_LOG, `Lifesteal +${lifestealHeal} HP`);
    }

    // Particles
    this.spawnParticles(enemy.sprite.x, enemy.sprite.y, result.isCrit ? 0xffdd00 : COLORS.PARTICLE_HIT, result.isCrit ? 14 : 8);

    // Shake
    this.tweens.add({ targets: enemy.sprite, x: enemy.sprite.x + 4, duration: 40, yoyo: true, repeat: 2 });

    hpBar.setVisible(true);
    hpBar.update(enemy.hp, enemy.maxHp);

    if (enemy.isDead) {
      this.killEnemy(entry, onComplete);
    } else {
      this.time.delayedCall(200, onComplete);
    }
  }

  private killEnemy(entry: EnemyEntry, onComplete: () => void): void {
    const { enemy, hpBar } = entry;
    this.player.kills++;

    const goldDrop = Math.floor(enemy.goldDrop * (1 + this.player.goldBonus));
    this.player.gold += goldDrop;
    this.player.exp += enemy.expValue;

    if (this.player.killHeal > 0) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.killHeal);
      const pos = this.player.getWorldPos();
      spawnDamageNumber(this, pos.x - 16, pos.y - 8, this.player.killHeal, '#44ff44');
    }

    EventBus.emit(EVENTS.COMBAT_LOG, `${enemy.name} defeated! +${enemy.expValue} EXP +${goldDrop}G`);
    EventBus.emit(EVENTS.STATS_CHANGED);
    this.checkLevelUp();

    // Elite guaranteed equipment drop
    if (enemy.isElite) {
      const drop = generateEliteDrop(this.floor);
      if (drop) {
        if (this.player.addToInventory({ ...drop })) {
          EventBus.emit(EVENTS.COMBAT_LOG, `★ Elite drop: ${drop.name}!`);
          spawnDamageNumber(this, enemy.sprite.x, enemy.sprite.y - 20, 0, '#cc44ff');
          const dropTxt = this.add.text(enemy.sprite.x, enemy.sprite.y - 30, `★ ${drop.name}`, {
            fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold',
            color: '#cc44ff', stroke: '#000000', strokeThickness: 3,
          }).setOrigin(0.5).setDepth(101);
          this.tweens.add({
            targets: dropTxt, y: dropTxt.y - 40, alpha: 0,
            duration: 2000, onComplete: () => dropTxt.destroy(),
          });
        } else {
          EventBus.emit(EVENTS.COMBAT_LOG, `★ Elite drop: ${drop.name} but inventory full!`);
        }
      }
    }

    const particleCount = enemy.isElite ? 30 : 16;
    const particleColor = enemy.isElite ? 0xcc44ff : COLORS.PARTICLE_KILL;
    this.spawnParticles(enemy.sprite.x, enemy.sprite.y, particleColor, particleCount);
    spawnDamageNumber(this, enemy.sprite.x, enemy.sprite.y + 8, goldDrop, '#ffd040');

    this.clearDefenseVisual(entry);
    this.tweens.add({
      targets: enemy.sprite, alpha: 0, scaleX: 0.3, scaleY: 0.3, duration: 350,
      onComplete: () => { enemy.sprite.destroy(); hpBar.setVisible(false); onComplete(); },
    });
  }

  private enemyCounterAttack(enemy: Enemy, onComplete: () => void): void {
    // Defending enemies don't counter-attack
    if (enemy.isDefending) {
      onComplete();
      return;
    }

    const dmg = this.combat.simpleDamage(enemy.atk, this.player.def);
    const actualDmg = dmg;

    if (this.player.reflect > 0) {
      const reflected = Math.floor(dmg * this.player.reflect);
      if (reflected > 0) {
        enemy.takeDamage(reflected);
        spawnDamageNumber(this, enemy.sprite.x, enemy.sprite.y - 8, reflected, '#ff88ff');
        EventBus.emit(EVENTS.COMBAT_LOG, `Reflect ${reflected} damage back!`);
        const entry = this.enemies.find(e => e.enemy === enemy);
        if (entry) { entry.hpBar.setVisible(true); entry.hpBar.update(enemy.hp, enemy.maxHp); }
      }
    }

    this.player.hp = Math.max(0, this.player.hp - actualDmg);
    const pos = this.player.getWorldPos();
    spawnDamageNumber(this, pos.x, pos.y - 16, actualDmg, '#ff4040');
    EventBus.emit(EVENTS.COMBAT_LOG, `${enemy.name} hits you for ${actualDmg}!`);
    EventBus.emit(EVENTS.STATS_CHANGED);

    this.spawnParticles(pos.x, pos.y, COLORS.PARTICLE_HURT, 6);
    this.tweens.add({ targets: this.player.sprite, x: this.player.sprite.x - 3, duration: 40, yoyo: true, repeat: 2 });

    this.time.delayedCall(200, onComplete);
  }

  private enemyAttacksPlayer(enemy: Enemy): void {
    const dmg = this.combat.simpleDamage(enemy.atk, this.player.def);

    if (this.player.reflect > 0) {
      const reflected = Math.floor(dmg * this.player.reflect);
      if (reflected > 0) {
        enemy.takeDamage(reflected);
        spawnDamageNumber(this, enemy.sprite.x, enemy.sprite.y - 8, reflected, '#ff88ff');
      }
    }

    this.player.hp = Math.max(0, this.player.hp - dmg);
    const pos = this.player.getWorldPos();
    spawnDamageNumber(this, pos.x, pos.y - 16, dmg, '#ff4040');
    EventBus.emit(EVENTS.COMBAT_LOG, `${enemy.name} attacks for ${dmg}!`);
    EventBus.emit(EVENTS.STATS_CHANGED);
    this.spawnParticles(pos.x, pos.y, COLORS.PARTICLE_HURT, 4);
  }

  // ══════════════════════════════════════════════════════════════
  //  DEFENSE VISUALS
  // ══════════════════════════════════════════════════════════════

  private showDefenseVisual(entry: EnemyEntry): void {
    if (entry.shieldGraphic) return;
    const g = this.add.graphics();
    const r = entry.enemy.isElite ? 18 : 14;
    g.lineStyle(2, 0x4488ff, 0.8);
    g.strokeCircle(0, 0, r);
    g.fillStyle(0x4488ff, 0.15);
    g.fillCircle(0, 0, r);
    entry.enemy.sprite.add(g);
    entry.shieldGraphic = g;

    // Pulse
    this.tweens.add({
      targets: g, alpha: { from: 0.5, to: 1 },
      duration: 400, yoyo: true, repeat: -1,
    });
  }

  private clearDefenseVisual(entry: EnemyEntry): void {
    if (entry.shieldGraphic) {
      entry.shieldGraphic.destroy();
      entry.shieldGraphic = undefined;
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  PROJECTILE SYSTEM
  // ══════════════════════════════════════════════════════════════

  private spawnProjectile(enemy: Enemy): void {
    const dx = Math.sign(this.player.tileX - enemy.tileX);
    const dy = Math.sign(this.player.tileY - enemy.tileY);
    // Pick cardinal direction (prefer axis with larger difference)
    let finalDx = dx, finalDy = dy;
    if (dx !== 0 && dy !== 0) {
      if (Math.abs(this.player.tileX - enemy.tileX) >= Math.abs(this.player.tileY - enemy.tileY)) {
        finalDy = 0;
      } else {
        finalDx = 0;
      }
    }
    if (finalDx === 0 && finalDy === 0) return;

    const isBat = enemy.name.toLowerCase().includes('bat');
    const type: 'sonic' | 'shadow' = isBat ? 'sonic' : 'shadow';
    const color = isBat ? 0x00ffff : 0xaa44ff;
    const damage = Math.max(1, Math.floor(enemy.atk * enemy.rangedDamageMult));

    const startTX = enemy.tileX;
    const startTY = enemy.tileY;
    const worldX = startTX * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const worldY = startTY * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;

    // Create projectile sprite
    const container = this.add.container(worldX, worldY);
    const g = this.add.graphics();
    // Outer glow
    g.fillStyle(color, 0.25);
    g.fillCircle(0, 0, 6 * SCALE);
    // Inner core
    g.fillStyle(color, 0.9);
    g.fillCircle(0, 0, 2.5 * SCALE);
    container.add(g);
    container.setDepth(20);

    this.projectiles.push({
      tileX: startTX, tileY: startTY,
      dx: finalDx, dy: finalDy,
      damage, type, sprite: container,
      turnsLeft: type === 'sonic' ? 6 : 8,
      sourceName: enemy.name,
    });
  }

  private advanceProjectiles(): void {
    const toRemove: number[] = [];

    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];

      // Shadow type: re-aim toward player each step
      if (proj.type === 'shadow') {
        const newDx = Math.sign(this.player.tileX - proj.tileX);
        const newDy = Math.sign(this.player.tileY - proj.tileY);
        if (newDx !== 0 || newDy !== 0) {
          // Pick cardinal direction
          if (newDx !== 0 && newDy !== 0) {
            if (Math.random() < 0.5) { proj.dx = newDx; proj.dy = 0; }
            else { proj.dx = 0; proj.dy = newDy; }
          } else {
            proj.dx = newDx;
            proj.dy = newDy;
          }
        }
      }

      // Move projectile
      proj.tileX += proj.dx;
      proj.tileY += proj.dy;
      proj.turnsLeft--;

      // Animate sprite to new position
      const worldX = proj.tileX * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
      const worldY = proj.tileY * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
      this.tweens.add({
        targets: proj.sprite,
        x: worldX, y: worldY,
        duration: 200, ease: 'Linear',
      });

      // Check wall collision
      const tile = this.dungeon.tiles[proj.tileY]?.[proj.tileX];
      if (tile === undefined || tile === TILES.VOID || tile === TILES.WALL || tile === TILES.WALL_TOP) {
        toRemove.push(i);
        continue;
      }

      // Check player hit
      if (proj.tileX === this.player.tileX && proj.tileY === this.player.tileY) {
        this.projectileHitsPlayer(proj);
        toRemove.push(i);
        continue;
      }

      // Max range
      if (proj.turnsLeft <= 0) {
        toRemove.push(i);
        continue;
      }
    }

    // Remove expired projectiles (reverse order)
    for (let i = toRemove.length - 1; i >= 0; i--) {
      const proj = this.projectiles[toRemove[i]];
      this.tweens.add({
        targets: proj.sprite, alpha: 0, scaleX: 0.2, scaleY: 0.2,
        duration: 200,
        onComplete: () => proj.sprite.destroy(),
      });
      this.projectiles.splice(toRemove[i], 1);
    }
  }

  private projectileHitsPlayer(proj: Projectile): void {
    const actualDmg = Math.max(1, proj.damage - this.player.def);
    this.player.hp = Math.max(0, this.player.hp - actualDmg);

    const pos = this.player.getWorldPos();
    spawnDamageNumber(this, pos.x, pos.y - 16, actualDmg, '#ffffff');
    EventBus.emit(EVENTS.COMBAT_LOG, `${proj.sourceName}'s projectile hits for ${actualDmg}!`);
    EventBus.emit(EVENTS.STATS_CHANGED);

    this.spawnParticles(pos.x, pos.y, proj.type === 'sonic' ? 0x00ffff : 0xaa44ff, 6);

    // Red screen flash
    const flash = this.add.rectangle(
      this.cameras.main.width / 2, this.cameras.main.height / 2,
      this.cameras.main.width, this.cameras.main.height,
      0xff0000, 0.2,
    ).setScrollFactor(0).setDepth(300);
    this.tweens.add({
      targets: flash, alpha: 0, duration: 300,
      onComplete: () => flash.destroy(),
    });

    // Shake player
    this.tweens.add({ targets: this.player.sprite, x: this.player.sprite.x - 3, duration: 40, yoyo: true, repeat: 2 });
  }

  private updateProjectileVisibility(): void {
    for (const proj of this.projectiles) {
      proj.sprite.setVisible(this.fog.isVisible(proj.tileX, proj.tileY));
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  LEVEL UP
  // ══════════════════════════════════════════════════════════════

  private checkLevelUp(): void {
    while (this.player.exp >= this.player.expToNext()) {
      this.player.exp -= this.player.expToNext();
      this.player.level++;
      this.player.maxHp = 120 + (this.player.level - 1) * 20 + this.player.equipHpBonus;
      this.player.baseAtk += 3;
      this.player.baseDef += 1;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.floor(this.player.maxHp * 0.3));

      EventBus.emit(EVENTS.COMBAT_LOG, `LEVEL UP! Now level ${this.player.level}!`);
      EventBus.emit(EVENTS.LEVEL_UP, this.player.level);
      EventBus.emit(EVENTS.STATS_CHANGED);

      const pos = this.player.getWorldPos();
      const txt = this.add.text(pos.x, pos.y - 30, 'LEVEL UP!', {
        fontFamily: 'monospace', fontSize: '16px', fontStyle: 'bold',
        color: '#00ffff', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(100);
      this.tweens.add({ targets: txt, y: txt.y - 30, alpha: 0, duration: 1200, onComplete: () => txt.destroy() });
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  TILE CHECKS
  // ══════════════════════════════════════════════════════════════

  private checkTile(): void {
    const tile = this.dungeon.tiles[this.player.tileY]?.[this.player.tileX];

    const itemIdx = this.items.findIndex(it => it.tileX === this.player.tileX && it.tileY === this.player.tileY);
    if (itemIdx >= 0) {
      this.pickUpItem(itemIdx);
    }

    if (tile === TILES.STAIRS) {
      this.goToNextFloor();
    }
  }

  private pickUpItem(idx: number): void {
    const item = this.items[idx];

    if (item.type === 'shop') {
      EventBus.emit(EVENTS.OPEN_SHOP);
      return;
    }

    this.items.splice(idx, 1);
    this.spawnParticles(item.sprite.x, item.sprite.y, COLORS.PARTICLE_PICKUP, 10);

    if (item.type === 'potion') {
      const heal = Math.floor(this.player.maxHp * 0.3);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
      EventBus.emit(EVENTS.COMBAT_LOG, `Health Potion! +${heal} HP`);
      spawnDamageNumber(this, item.sprite.x, item.sprite.y - 10, heal, '#44ff44');
    } else if (item.type === 'chest') {
      const gold = 10 + Math.floor(Math.random() * 21);
      this.player.gold += gold;
      EventBus.emit(EVENTS.COMBAT_LOG, `Chest! +${gold}G`);
      spawnDamageNumber(this, item.sprite.x, item.sprite.y - 10, gold, '#ffd040');

      const drop = generateChestDrop(this.floor);
      if (drop) {
        if (this.player.addToInventory({ ...drop })) {
          EventBus.emit(EVENTS.COMBAT_LOG, `Found ${drop.name}!`);
        } else {
          EventBus.emit(EVENTS.COMBAT_LOG, `Found ${drop.name} but inventory full!`);
        }
      }
    }

    EventBus.emit(EVENTS.STATS_CHANGED);
    item.sprite.destroy();
  }

  private goToNextFloor(): void {
    this.turnLock = true;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.floor(this.player.maxHp * 0.2));
    EventBus.emit(EVENTS.STATS_CHANGED);

    // Destroy all projectiles
    for (const proj of this.projectiles) proj.sprite.destroy();
    this.projectiles = [];

    if (this.floor >= MAX_FLOOR) {
      this.cameras.main.fadeOut(600, 0, 0, 0);
      this.time.delayedCall(600, () => {
        clearSave();
        addScore({
          floor: this.floor, gold: this.player.gold, kills: this.player.kills,
          time: Math.floor(this.player.elapsed / 1000), date: new Date().toISOString(), victory: true,
        });
        this.scene.stop(SCENES.UI);
        this.scene.start(SCENES.GAME_OVER, { floor: this.floor, victory: true, gold: this.player.gold, kills: this.player.kills });
      });
      return;
    }

    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.time.delayedCall(400, () => {
      this.saveForNextFloor();
      this.fog.destroy();
      this.scene.stop(SCENES.UI);
      this.scene.restart({ floor: this.floor + 1, continuing: true });
    });
  }

  private handleDeath(): void {
    this.turnLock = true;
    clearSave();
    addScore({
      floor: this.floor, gold: this.player.gold, kills: this.player.kills,
      time: Math.floor(this.player.elapsed / 1000), date: new Date().toISOString(), victory: false,
    });
    this.cameras.main.setBackgroundColor(0x220000);
    this.cameras.main.fadeOut(1200, 30, 0, 0);
    this.time.delayedCall(1200, () => {
      this.fog.destroy();
      this.scene.stop(SCENES.UI);
      this.scene.start(SCENES.GAME_OVER, { floor: this.floor, victory: false, gold: this.player.gold, kills: this.player.kills });
    });
  }

  // ══════════════════════════════════════════════════════════════
  //  SAVE
  // ══════════════════════════════════════════════════════════════

  private autoSave(): void {
    const data: SaveData = {
      floor: this.floor,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      atk: this.player.baseAtk,
      def: this.player.baseDef,
      baseCrit: this.player.baseCrit,
      gold: this.player.gold,
      level: this.player.level,
      exp: this.player.exp,
      kills: this.player.kills,
      elapsed: this.player.elapsed,
      equipped: this.player.equipped,
      inventory: this.player.inventory,
    };
    writeSave(data);
  }

  private saveForNextFloor(): void {
    this.autoSave();
  }

  // ══════════════════════════════════════════════════════════════
  //  SPAWNING — ENEMIES
  // ══════════════════════════════════════════════════════════════

  private spawnEnemies(): void {
    const rooms = this.dungeon.rooms;
    const f = this.floor;
    const isBossFloor = f === MAX_FLOOR;

    // ── Determine elite count and pick rooms ──
    const [eliteMin, eliteMax] = ELITE_COUNT[Math.min(f, ELITE_COUNT.length - 1)];
    const eliteCount = eliteMin + Math.floor(Math.random() * (eliteMax - eliteMin + 1));

    // Pick distinct rooms for elites (not room 0 = spawn, not last = stairs)
    // Prefer non-branch main rooms for elites
    const eligibleRoomIndices: number[] = [];
    for (let i = 1; i < rooms.length; i++) {
      if (i === rooms.length - 1 && !isBossFloor) continue; // skip stairs room for elites
      if (!rooms[i].isBranch) eligibleRoomIndices.push(i);
    }
    // If not enough main rooms, also allow branch rooms
    if (eligibleRoomIndices.length < eliteCount) {
      for (let i = 1; i < rooms.length - 1; i++) {
        if (rooms[i].isBranch && !eligibleRoomIndices.includes(i)) eligibleRoomIndices.push(i);
      }
    }
    const shuffledEligible = eligibleRoomIndices.sort(() => Math.random() - 0.5);
    this.eliteRoomIndices = shuffledEligible.slice(0, Math.min(eliteCount, shuffledEligible.length));

    // ── Calculate enemy budget from table ──
    const [countMin, countMax] = ENEMY_COUNT[Math.min(f, ENEMY_COUNT.length - 1)];
    const totalBudget = countMin + Math.floor(Math.random() * (countMax - countMin + 1));

    // ── Boss floor: final boss in last main room + normal enemies ──
    if (isBossFloor) {
      // Find last non-branch room for boss
      let bossRoom = rooms[rooms.length - 1];
      for (let i = rooms.length - 1; i >= 0; i--) {
        if (!rooms[i].isBranch) { bossRoom = rooms[i]; break; }
      }
      this.bossRoom = bossRoom; // store for room-enter detection
      const boss = new Boss(bossRoom.centerX, bossRoom.centerY, f);
      boss.draw(this);
      const hpBar = new HealthBar(this, boss.sprite.x - 24, boss.sprite.y - 28, 48, 4, 0xff0044, 0xff0044, 0x500000);
      hpBar.setDepth(15);
      hpBar.setVisible(false);
      this.enemies.push({ enemy: boss, hpBar });
      // Fall through to also spawn normal enemies on floor 10
    }

    // ── Spawn elites in their rooms ──
    for (const ri of this.eliteRoomIndices) {
      const room = rooms[ri];
      const elite = this.createEliteEnemy(room.centerX, room.centerY);
      elite.patrolBounds = { x: room.x, y: room.y, w: room.width, h: room.height };
      elite.draw(this);
      this.applyEliteVisuals(elite);

      const hpBar = new HealthBar(this, elite.sprite.x - 24, elite.sprite.y - 28, 48, 5, 0xaa44ff, 0xcc44ff, 0x220033);
      hpBar.setDepth(15);
      hpBar.setVisible(false);
      this.enemies.push({ enemy: elite, hpBar });
    }

    // ── Distribute normal enemies across all rooms (except spawn room) ──
    const spawnableRooms: number[] = [];
    for (let i = 1; i < rooms.length; i++) spawnableRooms.push(i);
    if (spawnableRooms.length === 0 && rooms.length > 1) spawnableRooms.push(1);

    const spawnX = this.player.tileX;
    const spawnY = this.player.tileY;
    const SAFE_DIST = 5; // no enemies within 5 tiles of player spawn

    let remaining = totalBudget;
    let attempts = 0;
    const maxAttempts = totalBudget * 6; // more attempts for larger counts
    let roomCycle = 0;
    while (remaining > 0 && attempts < maxAttempts && spawnableRooms.length > 0) {
      const ri = spawnableRooms[roomCycle % spawnableRooms.length];
      const room = rooms[ri];

      const tx = room.x + 1 + Math.floor(Math.random() * Math.max(1, room.width - 2));
      const ty = room.y + 1 + Math.floor(Math.random() * Math.max(1, room.height - 2));

      // Check: walkable, no overlap, not on player, not within 5 tiles of spawn
      const distToSpawn = Math.abs(tx - spawnX) + Math.abs(ty - spawnY);
      if (this.isWalkable(tx, ty) &&
          !this.enemies.some(e => e.enemy.tileX === tx && e.enemy.tileY === ty) &&
          distToSpawn > SAFE_DIST) {
        const enemy = this.createFloorEnemy(tx, ty);
        enemy.patrolBounds = { x: room.x, y: room.y, w: room.width, h: room.height };
        enemy.draw(this);

        const hpBar = new HealthBar(this, enemy.sprite.x - 16, enemy.sprite.y - 20, 32, 3, 0x333333);
        hpBar.setDepth(15);
        hpBar.setVisible(false);
        this.enemies.push({ enemy, hpBar });
        remaining--;
      }
      roomCycle++;
      attempts++;
    }

    this.updateEnemyVisibility();
  }

  /** Create a normal enemy based on floor number */
  private createFloorEnemy(tx: number, ty: number): Enemy {
    const f = this.floor;

    // Floor 1: Slime only
    if (f === 1) {
      return new Slime(tx, ty, f);
    }
    // Floor 2-3: Slime + Skeleton
    if (f <= 3) {
      return Math.random() < 0.5 ? new Slime(tx, ty, f) : new Skeleton(tx, ty, f);
    }
    // Floor 4-5: Skeleton + Bat
    if (f <= 5) {
      return Math.random() < 0.5 ? new Skeleton(tx, ty, f) : new Bat(tx, ty, f);
    }
    // Floor 6-7: Skeleton (strong) + Bat (strong) + Shadow (new)
    if (f <= 7) {
      const roll = Math.random();
      if (roll < 0.35) return new Skeleton(tx, ty, f);
      if (roll < 0.65) return new Bat(tx, ty, f);
      return new Shadow(tx, ty, f);
    }
    // Floor 8-9: All enemies, enhanced
    const roll = Math.random();
    if (roll < 0.3) return new Skeleton(tx, ty, f);
    if (roll < 0.55) return new Shadow(tx, ty, f);
    return new Bat(tx, ty, f);
  }

  /** Create elite enemy based on floor range */
  private createEliteEnemy(tx: number, ty: number): Enemy {
    const f = this.floor;
    let enemy: Enemy;

    if (f <= 3) {
      enemy = new Slime(tx, ty, f);
    } else if (f <= 5) {
      enemy = new Skeleton(tx, ty, f);
    } else if (f <= 7) {
      enemy = new Bat(tx, ty, f);
    } else {
      enemy = new Shadow(tx, ty, f);
    }

    // Elite stat boosts
    enemy.isElite = true;
    enemy.hp = Math.floor(enemy.hp * 3);
    enemy.maxHp = enemy.hp;
    enemy.atk = Math.floor(enemy.atk * 2);
    enemy.expValue = Math.floor(enemy.expValue * 3);
    enemy.goldDrop = 30 + Math.floor(Math.random() * 31);
    enemy.alertRange = 7;

    // Elite name
    if (f <= 3) enemy.name = 'Elite Slime';
    else if (f <= 5) enemy.name = 'Elite Skeleton';
    else if (f <= 7) enemy.name = 'Elite Bat';
    else enemy.name = 'Shadow Lord';

    return enemy;
  }

  /** Apply visual modifications for elite enemies */
  private applyEliteVisuals(enemy: Enemy): void {
    if (!enemy.sprite) return;

    enemy.sprite.setScale(1.5);

    const nameLabel = this.add.text(0, -22, enemy.name, {
      fontFamily: 'monospace', fontSize: '8px', fontStyle: 'bold',
      color: '#cc44ff', stroke: '#000000', strokeThickness: 2,
    }).setOrigin(0.5);
    enemy.sprite.add(nameLabel);

    const aura = this.add.graphics();
    aura.fillStyle(0xaa44ff, 0.08);
    aura.fillCircle(0, 0, 20);
    enemy.sprite.addAt(aura, 0);

    this.tweens.add({
      targets: aura, alpha: { from: 0.4, to: 0.9 },
      duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });
  }

  /** Check if player can SEE any elite — show warning once per elite */
  private checkEliteProximity(): void {
    // ── Elite (mini-boss) warnings: triggered by fog visibility ──
    for (const entry of this.enemies) {
      if (!entry.enemy.isElite || entry.enemy.isDead) continue;
      if (this.eliteWarningsShown.has(entry.enemy.id)) continue;

      // Only trigger when the elite is actually visible (inside fog-of-war radius)
      if (!this.fog.isVisible(entry.enemy.tileX, entry.enemy.tileY)) continue;

      this.eliteWarningsShown.add(entry.enemy.id);

      // Purple text at top of screen
      const camW = this.cameras.main.width;
      const warnTxt = this.add.text(
        camW / 2, 40,
        `⚠️ Elite enemy spotted!`,
        {
          fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold',
          color: '#cc44ff', stroke: '#000000', strokeThickness: 4,
        },
      ).setOrigin(0.5).setScrollFactor(0).setDepth(301);
      this.tweens.add({
        targets: warnTxt, alpha: 0,
        duration: 500, delay: 1500, ease: 'Power2',
        onComplete: () => warnTxt.destroy(),
      });

      EventBus.emit(EVENTS.COMBAT_LOG, `⚠️ Elite enemy spotted: ${entry.enemy.name}!`);
    }

    // ── Void Lord (final boss) warning: triggered by entering boss room ──
    this.checkBossRoomEnter();
  }

  /** Floor 10: show special warning when player walks into the boss room */
  private checkBossRoomEnter(): void {
    if (!this.bossRoom || this.bossWarningShown) return;

    const px = this.player.tileX;
    const py = this.player.tileY;
    const r = this.bossRoom;

    // Check if player is inside the boss room bounds
    if (px < r.x || px >= r.x + r.width || py < r.y || py >= r.y + r.height) return;

    this.bossWarningShown = true;

    const camW = this.cameras.main.width;
    const camH = this.cameras.main.height;

    // Red background flash
    const flash = this.add.rectangle(
      camW / 2, camH / 2, camW, camH,
      0xff0000, 0.35,
    ).setScrollFactor(0).setDepth(300);
    this.tweens.add({
      targets: flash,
      alpha: { from: 0.35, to: 0 },
      duration: 800, ease: 'Power2',
      yoyo: true, repeat: 1,
      onComplete: () => flash.destroy(),
    });

    // Large warning text in center
    const warnTxt = this.add.text(
      camW / 2, camH / 2 - 20,
      '⚠️ VOID LORD AWAKENS ⚠️',
      {
        fontFamily: 'monospace', fontSize: '22px', fontStyle: 'bold',
        color: '#ff2222', stroke: '#000000', strokeThickness: 5,
      },
    ).setOrigin(0.5).setScrollFactor(0).setDepth(301);

    // Fade out after 3 seconds
    this.tweens.add({
      targets: warnTxt,
      alpha: 0, y: warnTxt.y - 20,
      duration: 800, delay: 2200, ease: 'Power2',
      onComplete: () => warnTxt.destroy(),
    });

    EventBus.emit(EVENTS.COMBAT_LOG, 'The Void Lord stirs... Prepare yourself.');
  }

  // ══════════════════════════════════════════════════════════════
  //  SPAWNING — ITEMS & SHOP
  // ══════════════════════════════════════════════════════════════

  private spawnItems(): void {
    const rooms = this.dungeon.rooms;
    const isFloor1 = this.floor === 1;
    const extraChests = this.floor >= 9;

    for (let i = 1; i < rooms.length; i++) {
      const room = rooms[i];
      const isBranch = room.isBranch ?? false;

      // Branch rooms get guaranteed loot (reward for exploring)
      if (isBranch) {
        this.spawnMapItem('chest', room);
        if (Math.random() < 0.6) this.spawnMapItem('potion', room);
        continue;
      }

      // Main path rooms: normal chances
      const potionChance = isFloor1 ? 0.6 : 0.4;
      const chestChance = isFloor1 ? 0.5 : (extraChests ? 0.6 : 0.3);
      if (Math.random() < potionChance) this.spawnMapItem('potion', room);
      if (Math.random() < chestChance) this.spawnMapItem('chest', room);
    }
  }

  private spawnShop(): void {
    const rooms = this.dungeon.rooms;
    if (rooms.length < 3) return;

    const stairsPoint = this.dungeon.stairsPoint;

    // Sort rooms by distance to stairs, prioritize branch rooms (better thematic fit)
    const candidates = rooms
      .map((room, idx) => ({
        idx,
        dist: Math.abs(room.centerX - stairsPoint.x) + Math.abs(room.centerY - stairsPoint.y),
        isBranch: room.isBranch ?? false,
      }))
      .filter(r => r.idx > 0)
      // Prefer branch rooms; within same type, sort by distance to stairs
      .sort((a, b) => {
        if (a.isBranch !== b.isBranch) return a.isBranch ? -1 : 1;
        return a.dist - b.dist;
      });

    // Pick first room that doesn't have an elite
    let shopRoom: Room | null = null;
    for (const cand of candidates) {
      if (!this.eliteRoomIndices.includes(cand.idx)) {
        shopRoom = rooms[cand.idx];
        break;
      }
    }
    if (!shopRoom && candidates.length > 0) {
      shopRoom = rooms[candidates[0].idx];
    }
    if (!shopRoom) return;

    const tx = shopRoom.centerX;
    const ty = shopRoom.centerY;
    if (tx === this.player.tileX && ty === this.player.tileY) return;

    const worldX = tx * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const worldY = ty * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const container = this.add.container(worldX, worldY);
    const g = this.add.graphics();
    const s = SCALE;

    g.fillStyle(0xffd040, 0.9);
    g.fillRect(-4 * s, -6 * s, 8 * s, 12 * s);
    g.fillStyle(0x0a0a18);
    g.fillRect(-2 * s, -4 * s, 4 * s, 3 * s);
    g.fillRect(-2 * s, 1 * s, 4 * s, 3 * s);
    g.fillStyle(0xffd040);
    g.fillRect(-1 * s, -1 * s, 2 * s, 2 * s);

    container.add(g);
    container.setDepth(7);

    this.tweens.add({ targets: container, y: worldY - 3, duration: 1000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.items.push({ type: 'shop', tileX: tx, tileY: ty, sprite: container });
  }

  private spawnMapItem(type: 'potion' | 'chest', room: Room): void {
    const tx = room.x + 1 + Math.floor(Math.random() * Math.max(1, room.width - 2));
    const ty = room.y + 1 + Math.floor(Math.random() * Math.max(1, room.height - 2));
    if (!this.isWalkable(tx, ty)) return;
    if (this.enemies.some(e => e.enemy.tileX === tx && e.enemy.tileY === ty)) return;
    if (this.items.some(it => it.tileX === tx && it.tileY === ty)) return;

    const worldX = tx * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const worldY = ty * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const container = this.add.container(worldX, worldY);
    const g = this.add.graphics();
    const s = SCALE;

    if (type === 'potion') {
      g.fillStyle(0xff2244, 0.9);
      g.fillRoundedRect(-4 * s, -2 * s, 8 * s, 8 * s, 2 * s);
      g.fillStyle(0xff6688, 0.6);
      g.fillRoundedRect(-2 * s, -4 * s, 4 * s, 3 * s, 1 * s);
      g.fillStyle(0xff4466);
      g.fillCircle(-1.5 * s, 1 * s, 2 * s);
      g.fillCircle(1.5 * s, 1 * s, 2 * s);
    } else {
      g.fillStyle(0xddaa22);
      g.fillRect(-5 * s, -3 * s, 10 * s, 7 * s);
      g.fillStyle(0xffcc44);
      g.fillRect(-4 * s, -2 * s, 8 * s, 2 * s);
      g.lineStyle(1, 0x886611);
      g.strokeRect(-5 * s, -3 * s, 10 * s, 7 * s);
      g.fillStyle(0x886611);
      g.fillRect(-1 * s, 0, 2 * s, 2 * s);
    }

    container.add(g);
    container.setDepth(7);
    this.tweens.add({ targets: container, y: worldY - 2, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.items.push({ type, tileX: tx, tileY: ty, sprite: container });
  }

  // ══════════════════════════════════════════════════════════════
  //  VISIBILITY
  // ══════════════════════════════════════════════════════════════

  private updateEnemyVisibility(): void {
    for (const entry of this.enemies) {
      if (entry.enemy.isDead) continue;
      const visible = this.fog.isVisible(entry.enemy.tileX, entry.enemy.tileY);
      entry.enemy.sprite.setVisible(visible);
      if (!visible) entry.hpBar.setVisible(false);
    }
    for (const item of this.items) {
      item.sprite.setVisible(this.fog.isVisible(item.tileX, item.tileY));
    }
  }

  private updateHpBarPosition(entry: EnemyEntry): void {
    const e = entry.enemy;
    if (e.isDead) return;
    const offsetX = e.isElite ? -24 : -16;
    const offsetY = e.isElite ? -36 : -20;
    entry.hpBar.setPosition(e.sprite.x + offsetX, e.sprite.y + offsetY);
    if (e.hp < e.maxHp) {
      entry.hpBar.setVisible(this.fog.isVisible(e.tileX, e.tileY));
      entry.hpBar.update(e.hp, e.maxHp);
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  PARTICLES & HELPERS
  // ══════════════════════════════════════════════════════════════

  private spawnParticles(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.add.circle(x, y, 2 + Math.random() * 2, color, 0.9).setDepth(99);
      const angle = Math.random() * Math.PI * 2;
      const speed = 30 + Math.random() * 50;
      this.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * speed, y: y + Math.sin(angle) * speed,
        alpha: 0, scaleX: 0.2, scaleY: 0.2,
        duration: 300 + Math.random() * 300,
        onComplete: () => p.destroy(),
      });
    }
  }

  private isWalkable(tx: number, ty: number): boolean {
    const t = this.dungeon.tiles[ty]?.[tx];
    return t === TILES.FLOOR || t === TILES.FLOOR_ALT || t === TILES.CORRIDOR;
  }

  private buildTilemap(): void {
    const map = this.make.tilemap({ data: this.dungeon.tiles, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
    const tileset = map.addTilesetImage('dungeon-tiles', 'dungeon-tiles', TILE_SIZE, TILE_SIZE)!;
    const layer = map.createLayer(0, tileset, 0, 0)!;
    layer.setScale(SCALE);
  }

  private showFloorLabel(): void {
    const { width, height } = this.scale;
    const label = this.add.text(width / 2, height / 2, `FLOOR ${this.floor}`, {
      fontFamily: 'monospace', fontSize: '36px', fontStyle: 'bold',
      color: '#00ffff', stroke: '#002233', strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(200);
    this.tweens.add({ targets: label, alpha: 0, duration: 1500, delay: 800, ease: 'Power2', onComplete: () => label.destroy() });
  }
}
