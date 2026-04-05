import Phaser from 'phaser';
import { Enemy } from '../Enemy';
import { TILE_SIZE, SCALE } from '../../utils/Constants';

export class Boss extends Enemy {
  constructor(tileX: number, tileY: number, floor: number) {
    const hpMult = 1 + floor * 0.3;
    const atkMult = 1 + floor * 0.2;
    super({
      tileX, tileY,
      hp: Math.floor(100 * hpMult),
      atk: Math.floor(12 * atkMult),
      def: 6 + floor * 3,
      name: 'Void Lord',
      expValue: 50 + floor * 15,
      goldDrop: 20 + floor * 10,
    });
    this.alertRange = 8;
  }

  draw(scene: Phaser.Scene): void {
    const worldX = this.tileX * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const worldY = this.tileY * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    this.sprite = scene.add.container(worldX, worldY);
    const g = scene.add.graphics();
    const s = SCALE;

    // Large demon body
    g.fillStyle(0x880044);
    g.fillRect(-6 * s, -4 * s, 12 * s, 10 * s);
    // Head
    g.fillStyle(0xaa0044);
    g.fillRect(-5 * s, -10 * s, 10 * s, 7 * s);
    // Horns
    g.fillStyle(0xcc0066);
    g.fillTriangle(-5 * s, -10 * s, -8 * s, -15 * s, -3 * s, -10 * s);
    g.fillTriangle(5 * s, -10 * s, 8 * s, -15 * s, 3 * s, -10 * s);
    // Eyes
    g.fillStyle(0xff0000);
    g.fillCircle(-3 * s, -7 * s, 2 * s);
    g.fillCircle(3 * s, -7 * s, 2 * s);
    // Glow
    g.fillStyle(0xff0044, 0.15);
    g.fillCircle(0, 0, 12 * s);

    this.sprite.add(g);
    this.sprite.setDepth(9);
  }
}
