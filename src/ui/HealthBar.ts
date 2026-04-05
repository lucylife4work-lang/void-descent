import Phaser from 'phaser';

export class HealthBar {
  private bg: Phaser.GameObjects.Rectangle;
  private bar: Phaser.GameObjects.Rectangle;
  private border: Phaser.GameObjects.Rectangle;
  private fullWidth: number;

  constructor(scene: Phaser.Scene, x: number, y: number, width: number, height: number, borderColor = 0xffffff, barColor = 0xff0000, bgColor = 0x500000) {
    this.fullWidth = width;
    this.border = scene.add.rectangle(x, y, width + 2, height + 2).setStrokeStyle(1, borderColor, 0.7).setOrigin(0);
    this.bg = scene.add.rectangle(x + 1, y + 1, width, height, bgColor).setOrigin(0);
    this.bar = scene.add.rectangle(x + 1, y + 1, width, height, barColor).setOrigin(0);
  }

  update(current: number, max: number): void {
    const pct = Math.max(0, current / max);
    this.bar.width = this.fullWidth * pct;
  }

  setPosition(x: number, y: number): void {
    this.border.setPosition(x, y);
    this.bg.setPosition(x + 1, y + 1);
    this.bar.setPosition(x + 1, y + 1);
  }

  setVisible(v: boolean): void {
    this.border.setVisible(v);
    this.bg.setVisible(v);
    this.bar.setVisible(v);
  }

  setDepth(d: number): void {
    this.border.setDepth(d);
    this.bg.setDepth(d);
    this.bar.setDepth(d);
  }
}
