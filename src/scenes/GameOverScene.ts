import Phaser from 'phaser';
import { SCENES } from '../utils/Constants';
import { clearSave } from '../systems/SaveSystem';

export class GameOverScene extends Phaser.Scene {
  private floor = 1;
  private victory = false;
  private gold = 0;
  private kills = 0;

  constructor() {
    super(SCENES.GAME_OVER);
  }

  init(data: { floor?: number; victory?: boolean; gold?: number; kills?: number }): void {
    this.floor = data.floor ?? 1;
    this.victory = data.victory ?? false;
    this.gold = data.gold ?? 0;
    this.kills = data.kills ?? 0;
  }

  create(): void {
    const { width, height } = this.scale;
    clearSave();

    if (this.victory) {
      this.cameras.main.setBackgroundColor(0x001122);
    } else {
      this.cameras.main.setBackgroundColor(0x110000);
    }
    this.cameras.main.fadeIn(800, 0, 0, 0);

    if (this.victory) {
      this.createVictoryScreen(width, height);
    } else {
      this.createDeathScreen(width, height);
    }

    this.time.delayedCall(1000, () => {
      const hint = this.add.text(width / 2, height * 0.88, 'Press any key to continue', {
        fontFamily: 'monospace', fontSize: '12px', color: '#556666',
      }).setOrigin(0.5);
      this.tweens.add({ targets: hint, alpha: 0.3, duration: 1000, yoyo: true, repeat: -1 });

      const goMenu = () => {
        this.cameras.main.fadeOut(400, 0, 0, 0);
        this.time.delayedCall(400, () => this.scene.start(SCENES.MENU));
      };
      this.input.keyboard!.once('keydown', goMenu);
      this.input.once('pointerdown', goMenu);
    });
  }

  private createDeathScreen(w: number, h: number): void {
    this.add.text(w / 2, h * 0.25, 'YOU HAVE FALLEN', {
      fontFamily: 'monospace', fontSize: '36px', fontStyle: 'bold',
      color: '#ff2244', stroke: '#220000', strokeThickness: 4,
    }).setOrigin(0.5);

    this.add.text(w / 2, h * 0.4, `Floor ${this.floor}`, {
      fontFamily: 'monospace', fontSize: '20px', color: '#884444',
    }).setOrigin(0.5);

    this.add.text(w / 2, h * 0.5, `Gold: ${this.gold}    Kills: ${this.kills}`, {
      fontFamily: 'monospace', fontSize: '14px', color: '#666666',
    }).setOrigin(0.5);

    this.add.text(w / 2, h * 0.58, 'The void consumes all...', {
      fontFamily: 'monospace', fontSize: '12px', color: '#553333',
    }).setOrigin(0.5);

    for (let i = 0; i < 30; i++) {
      const x = Math.random() * w;
      const startY = -10 - Math.random() * h;
      const p = this.add.circle(x, startY, 1 + Math.random() * 2, 0xff2244, 0.4);
      this.tweens.add({ targets: p, y: h + 20, duration: 3000 + Math.random() * 4000, repeat: -1, delay: Math.random() * 2000 });
    }
  }

  private createVictoryScreen(w: number, h: number): void {
    const title = this.add.text(w / 2, h * 0.2, 'YOU WIN', {
      fontFamily: 'monospace', fontSize: '48px', fontStyle: 'bold',
      color: '#00ffff', stroke: '#003344', strokeThickness: 6,
    }).setOrigin(0.5);
    this.tweens.add({ targets: title, alpha: 0.7, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.add.text(w / 2, h * 0.35, 'You conquered the Void!', {
      fontFamily: 'monospace', fontSize: '20px', color: '#88ccdd',
    }).setOrigin(0.5);

    this.add.text(w / 2, h * 0.45, `Cleared all ${this.floor} floors`, {
      fontFamily: 'monospace', fontSize: '14px', color: '#66aacc',
    }).setOrigin(0.5);

    this.add.text(w / 2, h * 0.53, `Gold: ${this.gold}    Kills: ${this.kills}`, {
      fontFamily: 'monospace', fontSize: '14px', color: '#88aacc',
    }).setOrigin(0.5);

    for (let i = 0; i < 40; i++) {
      const x = Math.random() * w;
      const startY = h + 10 + Math.random() * 100;
      const p = this.add.circle(x, startY, 1 + Math.random() * 2, 0x00ffff, 0.5);
      this.tweens.add({ targets: p, y: -20, x: x + (Math.random() - 0.5) * 100, duration: 4000 + Math.random() * 4000, repeat: -1, delay: Math.random() * 2000 });
    }
  }
}
