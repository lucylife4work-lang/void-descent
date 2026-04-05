import Phaser from 'phaser';
import { Enemy } from '../Enemy';
import { TILE_SIZE, SCALE } from '../../utils/Constants';

export class Bat extends Enemy {
  constructor(tileX: number, tileY: number, floor: number) {
    const hpMult = 1 + floor * 0.3;
    const atkMult = 1 + floor * 0.2;
    super({
      tileX, tileY,
      hp: Math.floor(15 * hpMult),
      atk: Math.floor(6 * atkMult),
      def: 1 + floor,
      name: 'Bat',
      expValue: 8 + floor * 3,
      goldDrop: 1 + Math.floor(Math.random() * 4),
    });
    // Ranged attacker: sonic bolt
    this.isRanged = true;
    this.preferredRange = 3;        // keep 3-4 tiles away
    this.rangedDamageMult = 0.8;    // sonic bolt = ATK × 0.8
  }

  draw(scene: Phaser.Scene): void {
    const worldX = this.tileX * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const worldY = this.tileY * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    this.sprite = scene.add.container(worldX, worldY);
    const g = scene.add.graphics();
    const s = SCALE;

    // Body (purple)
    g.fillStyle(0x7733aa);
    g.fillEllipse(0, 0, 6 * s, 5 * s);
    // Wings
    g.fillStyle(0x552288);
    g.fillTriangle(-3 * s, 0, -10 * s, -4 * s, -6 * s, 3 * s);
    g.fillTriangle(3 * s, 0, 10 * s, -4 * s, 6 * s, 3 * s);
    // Eyes
    g.fillStyle(0xff4444);
    g.fillCircle(-2 * s, -1 * s, 1 * s);
    g.fillCircle(2 * s, -1 * s, 1 * s);

    this.sprite.add(g);
    this.sprite.setDepth(9);
  }
}
