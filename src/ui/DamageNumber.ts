import Phaser from 'phaser';

export function spawnDamageNumber(scene: Phaser.Scene, x: number, y: number, amount: number, color = '#ff4040'): void {
  const text = scene.add.text(x, y, `-${amount}`, {
    fontFamily: 'monospace',
    fontSize: '14px',
    fontStyle: 'bold',
    color,
    stroke: '#000000',
    strokeThickness: 3,
  }).setOrigin(0.5).setDepth(100);

  scene.tweens.add({
    targets: text,
    y: y - 30,
    alpha: 0,
    duration: 800,
    ease: 'Power2',
    onComplete: () => text.destroy(),
  });
}
