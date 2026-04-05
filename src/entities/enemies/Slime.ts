import Phaser from 'phaser';
import { Enemy } from '../Enemy';
import { TILE_SIZE, SCALE } from '../../utils/Constants';

export class Slime extends Enemy {
  constructor(tileX: number, tileY: number, floor: number) {
    const hpMult = 1 + floor * 0.3;
    const atkMult = 1 + floor * 0.2;
    super({
      tileX, tileY,
      hp: Math.floor(12 * hpMult),
      atk: Math.floor(4 * atkMult),
      def: 0 + floor,
      name: 'Slime',
      expValue: 5 + floor * 2,
      goldDrop: 1 + Math.floor(Math.random() * 3),
    });
  }

  draw(scene: Phaser.Scene): void {
    const worldX = this.tileX * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const worldY = this.tileY * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    this.sprite = scene.add.container(worldX, worldY);
    const g = scene.add.graphics();
    const s = SCALE;

    // Body blob (green)
    g.fillStyle(0x22cc44);
    g.fillEllipse(0, 1 * s, 12 * s, 10 * s);
    // Highlight
    g.fillStyle(0x44ff66, 0.4);
    g.fillEllipse(-2 * s, -1 * s, 4 * s, 3 * s);
    // Eyes
    g.fillStyle(0x000000);
    g.fillCircle(-2 * s, 0, 1.5 * s);
    g.fillCircle(2 * s, 0, 1.5 * s);

    this.sprite.add(g);
    this.sprite.setDepth(9);
  }
}
