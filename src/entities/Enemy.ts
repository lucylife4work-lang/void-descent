import Phaser from 'phaser';
import { TILE_SIZE, SCALE, TILES } from '../utils/Constants';

export type AIState = 'patrol' | 'alert' | 'attack';

let nextEnemyId = 0;

export abstract class Enemy {
  readonly id: number;
  sprite!: Phaser.GameObjects.Container;
  tileX: number;
  tileY: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  name: string;
  expValue: number;
  goldDrop: number;
  aiState: AIState = 'patrol';
  alertRange = 5;
  isElite = false;

  // Defense system
  isDefending = false;
  defendChance = 0.2;

  // Ranged attack system
  isRanged = false;
  preferredRange = 0;       // ideal distance to keep from player
  rangedDamageMult = 1.0;   // damage multiplier for ranged attacks
  wantsRangedAttack = false; // set by doTurn, read by GameScene

  /** Room bounds for patrol */
  patrolBounds: { x: number; y: number; w: number; h: number } | null = null;

  constructor(config: {
    tileX: number; tileY: number;
    hp: number; atk: number; def: number;
    name: string; expValue: number; goldDrop: number;
  }) {
    this.id = nextEnemyId++;
    this.tileX = config.tileX;
    this.tileY = config.tileY;
    this.hp = config.hp;
    this.maxHp = config.hp;
    this.atk = config.atk;
    this.def = config.def;
    this.name = config.name;
    this.expValue = config.expValue;
    this.goldDrop = config.goldDrop;
  }

  get isDead(): boolean {
    return this.hp <= 0;
  }

  takeDamage(amount: number): void {
    this.hp = Math.max(0, this.hp - amount);
  }

  /** Draw the enemy sprite — must be called after construction with the scene */
  abstract draw(scene: Phaser.Scene): void;

  /** AI turn: decide action based on player position */
  doTurn(playerTX: number, playerTY: number, tiles: number[][], enemies: Enemy[]): void {
    if (this.isDead) return;

    // Clear per-turn state
    this.isDefending = false;
    this.wantsRangedAttack = false;

    const dist = Math.abs(this.tileX - playerTX) + Math.abs(this.tileY - playerTY);

    // Adjacent = melee attack (all enemies can melee when adjacent)
    if (dist <= 1) {
      this.aiState = 'attack';
      return; // Attack handled by GameScene
    }

    // Defense check (only when player is in alert range, not adjacent)
    if (dist <= this.alertRange) {
      const defChance = this.isElite ? 0.35 : this.defendChance;
      if (Math.random() < defChance) {
        this.isDefending = true;
        this.aiState = 'alert';
        return; // Defending: no move, no attack
      }
    }

    // State transitions
    if (dist <= this.alertRange) {
      this.aiState = 'alert';
    } else {
      this.aiState = 'patrol';
    }

    // Ranged enemies have special movement when alert
    if (this.isRanged && this.aiState === 'alert') {
      this.doRangedTurn(playerTX, playerTY, tiles, enemies, dist);
      return;
    }

    // Normal melee movement
    let dx = 0, dy = 0;

    if (this.aiState === 'alert') {
      // Chase player
      dx = Math.sign(playerTX - this.tileX);
      dy = Math.sign(playerTY - this.tileY);
      if (dx !== 0 && this.canMove(this.tileX + dx, this.tileY, tiles, enemies)) {
        dy = 0;
      } else if (dy !== 0 && this.canMove(this.tileX, this.tileY + dy, tiles, enemies)) {
        dx = 0;
      } else {
        dx = 0;
        dy = 0;
      }
    } else if (this.aiState === 'patrol') {
      if (Math.random() < 0.3) {
        const dirs = [
          { dx: 0, dy: -1 }, { dx: 0, dy: 1 },
          { dx: -1, dy: 0 }, { dx: 1, dy: 0 },
        ];
        const shuffled = dirs.sort(() => Math.random() - 0.5);
        for (const d of shuffled) {
          const nx = this.tileX + d.dx;
          const ny = this.tileY + d.dy;
          if (this.canMove(nx, ny, tiles, enemies)) {
            if (this.patrolBounds) {
              const b = this.patrolBounds;
              if (nx < b.x || nx >= b.x + b.w || ny < b.y || ny >= b.y + b.h) continue;
            }
            dx = d.dx;
            dy = d.dy;
            break;
          }
        }
      }
    }

    if (dx !== 0 || dy !== 0) {
      this.moveTo(this.tileX + dx, this.tileY + dy);
    }
  }

  /** Ranged enemy AI: maintain preferred distance, fire projectile */
  protected doRangedTurn(
    playerTX: number, playerTY: number,
    tiles: number[][], enemies: Enemy[], dist: number,
  ): void {
    const minRange = this.preferredRange;
    const maxRange = this.preferredRange + 1;

    if (dist >= minRange && dist <= maxRange) {
      // In preferred range — fire and hold position
      this.wantsRangedAttack = true;
      return;
    }

    if (dist < minRange) {
      // Too close — move AWAY from player, then fire
      const awayDx = Math.sign(this.tileX - playerTX);
      const awayDy = Math.sign(this.tileY - playerTY);
      if (awayDx !== 0 && this.canMove(this.tileX + awayDx, this.tileY, tiles, enemies)) {
        this.moveTo(this.tileX + awayDx, this.tileY);
      } else if (awayDy !== 0 && this.canMove(this.tileX, this.tileY + awayDy, tiles, enemies)) {
        this.moveTo(this.tileX, this.tileY + awayDy);
      }
      this.wantsRangedAttack = true;
      return;
    }

    // Too far — move toward player
    const dx = Math.sign(playerTX - this.tileX);
    const dy = Math.sign(playerTY - this.tileY);
    if (dx !== 0 && this.canMove(this.tileX + dx, this.tileY, tiles, enemies)) {
      this.moveTo(this.tileX + dx, this.tileY);
    } else if (dy !== 0 && this.canMove(this.tileX, this.tileY + dy, tiles, enemies)) {
      this.moveTo(this.tileX, this.tileY + dy);
    }
  }

  protected canMove(tx: number, ty: number, tiles: number[][], enemies: Enemy[]): boolean {
    if (ty < 0 || ty >= tiles.length || tx < 0 || tx >= tiles[0].length) return false;
    const t = tiles[ty][tx];
    if (t !== TILES.FLOOR && t !== TILES.FLOOR_ALT && t !== TILES.CORRIDOR && t !== TILES.STAIRS) return false;
    if (enemies.some(e => !e.isDead && e !== this && e.tileX === tx && e.tileY === ty)) return false;
    return true;
  }

  moveTo(tx: number, ty: number): void {
    this.tileX = tx;
    this.tileY = ty;
    const worldX = tx * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const worldY = ty * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;

    if (this.sprite?.scene) {
      this.sprite.scene.tweens.add({
        targets: this.sprite,
        x: worldX,
        y: worldY,
        duration: 150,
        ease: 'Power1',
      });
    }
  }

  setWorldPosition(): void {
    if (this.sprite) {
      this.sprite.x = this.tileX * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
      this.sprite.y = this.tileY * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    }
  }
}
