import Phaser from 'phaser';
import { Enemy } from '../Enemy';
import { TILE_SIZE, SCALE } from '../../utils/Constants';

export class Shadow extends Enemy {
  private isCloaked = false;

  constructor(tileX: number, tileY: number, floor: number) {
    const hpMult = 1 + floor * 0.3;
    const atkMult = 1 + floor * 0.2;
    super({
      tileX, tileY,
      hp: Math.floor(30 * hpMult),
      atk: Math.floor(10 * atkMult),
      def: 3 + floor,
      name: 'Shadow',
      expValue: 15 + floor * 4,
      goldDrop: 3 + Math.floor(Math.random() * 6),
    });
    this.alertRange = 6;
    // Ranged attacker: shadow ball (tracking)
    this.isRanged = true;
    this.preferredRange = 2;        // keep 2-3 tiles away
    this.rangedDamageMult = 1.2;    // shadow ball = ATK × 1.2
  }

  draw(scene: Phaser.Scene): void {
    const worldX = this.tileX * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    const worldY = this.tileY * TILE_SIZE * SCALE + (TILE_SIZE * SCALE) / 2;
    this.sprite = scene.add.container(worldX, worldY);
    const g = scene.add.graphics();
    const s = SCALE;

    // Ghostly dark body
    g.fillStyle(0x222244, 0.7);
    g.fillEllipse(0, 0, 10 * s, 14 * s);
    // Inner shadow
    g.fillStyle(0x111133, 0.5);
    g.fillEllipse(0, 2 * s, 6 * s, 8 * s);
    // Glowing eyes
    g.fillStyle(0xcc44ff);
    g.fillCircle(-2 * s, -2 * s, 1.5 * s);
    g.fillCircle(2 * s, -2 * s, 1.5 * s);
    // Aura
    g.fillStyle(0x6622aa, 0.1);
    g.fillCircle(0, 0, 10 * s);

    this.sprite.add(g);
    this.sprite.setDepth(9);

    // Stealth shimmer animation
    scene.tweens.add({
      targets: this.sprite,
      alpha: { from: 0.4, to: 0.8 },
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  doTurn(playerTX: number, playerTY: number, tiles: number[][], enemies: Enemy[]): void {
    // Shadow can cloak when in patrol mode
    const dist = Math.abs(this.tileX - playerTX) + Math.abs(this.tileY - playerTY);
    if (dist > this.alertRange) {
      this.isCloaked = true;
      if (this.sprite) this.sprite.setAlpha(0.15);
    } else {
      this.isCloaked = false;
      // Don't reset alpha — the tween handles it
    }

    super.doTurn(playerTX, playerTY, tiles, enemies);
  }
}
