import Phaser from 'phaser';
import { Enemy } from '../Enemy';
import { TILE_SIZE, SCALE } from '../../utils/Constants';

export class Skeleton extends Enemy {
  constructor(tileX: number, tileY: number, floor: number) {
    const hpMult = 1 + floor * 0.3;
    const atkMult = 1 + floor * 0.2;
    super({
      tileX, tileY,
      hp: Math.floor(20 * hpMult),
      atk: Math.floor(8 * atkMult),
      def: 2 + floor,
      name: 'Skeleton',
      expValue: 10 + floor * 3,
      goldDrop: 1 + Math.floor(Math.random() * 5),
    });
  }

  draw(scene: Phaser.Scene): void {
    const worldX = this.tileX * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const worldY = this.tileY * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    this.sprite = scene.add.container(worldX, worldY);
    const g = scene.add.graphics();
    const s = SCALE;

    // Skull (red theme)
    g.fillStyle(0xcc3333);
    g.fillRect(-4 * s, -7 * s, 8 * s, 6 * s);
    // Eyes
    g.fillStyle(0x220000);
    g.fillRect(-3 * s, -5 * s, 2 * s, 2 * s);
    g.fillRect(1 * s, -5 * s, 2 * s, 2 * s);
    // Body
    g.fillStyle(0x992222);
    g.fillRect(-3 * s, -1 * s, 6 * s, 5 * s);
    // Ribs
    g.fillStyle(0x661111);
    g.fillRect(-1 * s, 0, 2 * s, 3 * s);
    // Legs
    g.fillStyle(0x882222);
    g.fillRect(-3 * s, 4 * s, 2 * s, 4 * s);
    g.fillRect(1 * s, 4 * s, 2 * s, 4 * s);

    this.sprite.add(g);
    this.sprite.setDepth(9);
  }
}
