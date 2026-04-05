import Phaser from 'phaser';
import { TILE_SIZE, SCALE, PLAYER_SPEED, TILES, MAX_INVENTORY } from '../utils/Constants';
import { Equipment, EquipSlot } from '../systems/EquipmentSystem';

export class Player {
  sprite: Phaser.GameObjects.Container;
  tileX: number;
  tileY: number;
  private scene: Phaser.Scene;
  private isMoving = false;
  private tiles: number[][];

  // Base stats
  hp = 120;
  maxHp = 120;
  baseAtk = 10;
  baseDef = 5;
  baseCrit = 0;
  gold = 0;
  level = 1;
  exp = 0;
  kills = 0;
  startTime = Date.now();

  // Equipment
  equipped: { weapon: Equipment | null; armor: Equipment | null; accessory: Equipment | null } = {
    weapon: null,
    armor: null,
    accessory: null,
  };
  inventory: Equipment[] = [];

  constructor(scene: Phaser.Scene, tileX: number, tileY: number, tiles: number[][]) {
    this.scene = scene;
    this.tileX = tileX;
    this.tileY = tileY;
    this.tiles = tiles;

    const worldX = tileX * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const worldY = tileY * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;

    this.sprite = scene.add.container(worldX, worldY);
    this.drawCharacter();
    this.sprite.setDepth(10);
  }

  private drawCharacter(): void {
    const s = SCALE;
    const g = this.scene.add.graphics();

    g.fillStyle(0x00aaff, 0.15);
    g.fillCircle(0, 2 * s, 7 * s);

    g.fillStyle(0x2288ff, 0.9);
    g.fillTriangle(0, -8 * s, -6 * s, 0, 0, 8 * s);
    g.fillTriangle(0, -8 * s, 6 * s, 0, 0, 8 * s);

    g.fillStyle(0x44aaff, 0.6);
    g.fillTriangle(0, -5 * s, -3 * s, 0, 0, 5 * s);
    g.fillTriangle(0, -5 * s, 3 * s, 0, 0, 5 * s);

    g.fillStyle(0x88ddff, 0.8);
    g.fillRect(-1 * s, -5 * s, 2 * s, 10 * s);
    g.fillRect(-4 * s, -1 * s, 8 * s, 2 * s);

    g.fillStyle(0xccffff, 0.9);
    g.fillCircle(0, 0, 2 * s);

    g.lineStyle(1, 0x00ffff, 0.6);
    g.beginPath();
    g.moveTo(0, -8 * s);
    g.lineTo(6 * s, 0);
    g.lineTo(0, 8 * s);
    g.lineTo(-6 * s, 0);
    g.closePath();
    g.strokePath();

    this.sprite.add(g);
  }

  // ── Computed stats (base + equipment) ──────────────────────
  get atk(): number {
    let total = this.baseAtk;
    for (const e of this.allEquipped()) { total += e.atk ?? 0; }
    return total;
  }

  get def(): number {
    let total = this.baseDef;
    for (const e of this.allEquipped()) { total += e.def ?? 0; }
    return total;
  }

  get equipHpBonus(): number {
    let total = 0;
    for (const e of this.allEquipped()) { total += e.hp ?? 0; }
    return total;
  }

  get critChance(): number {
    let total = this.baseCrit;
    for (const e of this.allEquipped()) { total += e.critChance ?? 0; }
    return total;
  }

  get lifesteal(): number {
    let total = 0;
    for (const e of this.allEquipped()) { total += e.lifesteal ?? 0; }
    return total;
  }

  get reflect(): number {
    let total = 0;
    for (const e of this.allEquipped()) { total += e.reflect ?? 0; }
    return total;
  }

  get goldBonus(): number {
    let total = 0;
    for (const e of this.allEquipped()) { total += e.goldBonus ?? 0; }
    return total;
  }

  get killHeal(): number {
    let total = 0;
    for (const e of this.allEquipped()) { total += e.killHeal ?? 0; }
    return total;
  }

  private allEquipped(): Equipment[] {
    const list: Equipment[] = [];
    if (this.equipped.weapon) list.push(this.equipped.weapon);
    if (this.equipped.armor) list.push(this.equipped.armor);
    if (this.equipped.accessory) list.push(this.equipped.accessory);
    return list;
  }

  // ── Equipment management ───────────────────────────────────
  equip(item: Equipment): Equipment | null {
    const slot = item.type as EquipSlot;
    const old = this.equipped[slot];
    this.equipped[slot] = item;
    // Remove from inventory
    const idx = this.inventory.indexOf(item);
    if (idx >= 0) this.inventory.splice(idx, 1);
    // If replacing, put old item back in inventory
    if (old && this.inventory.length < MAX_INVENTORY) {
      this.inventory.push(old);
    }
    // Recalc max HP
    this.recalcMaxHp();
    return old;
  }

  unequip(slot: EquipSlot): boolean {
    const item = this.equipped[slot];
    if (!item) return false;
    if (this.inventory.length >= MAX_INVENTORY) return false;
    this.equipped[slot] = null;
    this.inventory.push(item);
    this.recalcMaxHp();
    return true;
  }

  addToInventory(item: Equipment): boolean {
    if (this.inventory.length >= MAX_INVENTORY) return false;
    this.inventory.push(item);
    return true;
  }

  removeFromInventory(item: Equipment): void {
    const idx = this.inventory.indexOf(item);
    if (idx >= 0) this.inventory.splice(idx, 1);
  }

  private recalcMaxHp(): void {
    const baseMax = 120 + (this.level - 1) * 20;
    this.maxHp = baseMax + this.equipHpBonus;
    if (this.hp > this.maxHp) this.hp = this.maxHp;
  }

  // ── Progression ────────────────────────────────────────────
  expToNext(): number {
    return this.level * 50;
  }

  get elapsed(): number {
    return Date.now() - this.startTime;
  }

  get isAnimating(): boolean {
    return this.isMoving;
  }

  canWalk(tx: number, ty: number): boolean {
    if (ty < 0 || ty >= this.tiles.length || tx < 0 || tx >= this.tiles[0].length) return false;
    const t = this.tiles[ty][tx];
    return t === TILES.FLOOR || t === TILES.FLOOR_ALT || t === TILES.CORRIDOR || t === TILES.STAIRS;
  }

  move(dx: number, dy: number, onComplete?: () => void): void {
    if (this.isMoving) return;

    const newTX = this.tileX + dx;
    const newTY = this.tileY + dy;
    if (!this.canWalk(newTX, newTY)) {
      onComplete?.();
      return;
    }

    this.isMoving = true;
    this.tileX = newTX;
    this.tileY = newTY;

    const targetX = newTX * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const targetY = newTY * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;

    const dist = Math.sqrt(dx * dx + dy * dy) * TILE_SIZE * SCALE;
    const duration = (dist / PLAYER_SPEED) * 1000;

    this.scene.tweens.add({
      targets: this.sprite,
      x: targetX,
      y: targetY,
      duration,
      ease: 'Power1',
      onComplete: () => {
        this.isMoving = false;
        onComplete?.();
      },
    });
  }

  teleportTo(tx: number, ty: number): void {
    this.tileX = tx;
    this.tileY = ty;
    this.sprite.x = tx * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    this.sprite.y = ty * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
  }

  getWorldPos(): { x: number; y: number } {
    return { x: this.sprite.x, y: this.sprite.y };
  }
}
