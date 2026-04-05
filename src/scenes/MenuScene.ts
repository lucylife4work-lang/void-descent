import Phaser from 'phaser';
import { SCENES } from '../utils/Constants';
import { hasSave, loadSave } from '../systems/SaveSystem';
import { getScores, ScoreEntry } from '../systems/LeaderboardSystem';

export class MenuScene extends Phaser.Scene {
  private particles: { x: number; y: number; vx: number; vy: number; alpha: number; size: number }[] = [];
  private leaderboardContainer: Phaser.GameObjects.Container | null = null;

  constructor() {
    super(SCENES.MENU);
  }

  create(): void {
    const { width, height } = this.scale;
    this.leaderboardContainer = null;

    this.cameras.main.setBackgroundColor(0x000000);

    // Floating particles
    for (let i = 0; i < 60; i++) {
      this.particles.push({
        x: Math.random() * width, y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.3, vy: -0.2 - Math.random() * 0.5,
        alpha: Math.random() * 0.4, size: 1 + Math.random() * 2,
      });
    }

    // Title
    const title = this.add.text(width / 2, height * 0.25, 'VOID DESCENT', {
      fontFamily: 'monospace', fontSize: '48px', fontStyle: 'bold',
      color: '#00ffff', stroke: '#003344', strokeThickness: 4,
    }).setOrigin(0.5);
    this.tweens.add({ targets: title, alpha: { from: 0.7, to: 1 }, duration: 2000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.add.text(width / 2, height * 0.25 + 50, 'A Roguelike Dungeon Crawler', {
      fontFamily: 'monospace', fontSize: '14px', color: '#336677',
    }).setOrigin(0.5);

    // ── Buttons ──
    let btnY = height * 0.5;

    // New Game button
    this.createButton(width / 2, btnY, 'NEW GAME', () => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.time.delayedCall(400, () => { this.scene.start(SCENES.GAME); });
    });
    btnY += 56;

    // Continue button (if save exists)
    if (hasSave()) {
      const save = loadSave();
      const info = save ? `Floor ${save.floor}  LV.${save.level}` : '';
      this.createButton(width / 2, btnY, 'CONTINUE', () => {
        const sv = loadSave();
        if (!sv) return;
        this.cameras.main.fadeOut(400, 0, 0, 0);
        this.time.delayedCall(400, () => {
          this.scene.start(SCENES.GAME, { floor: sv.floor, continuing: true });
        });
      }, '#44ffaa');
      if (info) {
        this.add.text(width / 2, btnY + 20, info, {
          fontFamily: 'monospace', fontSize: '10px', color: '#336655',
        }).setOrigin(0.5);
      }
      btnY += 56;
    }

    // Leaderboard button
    this.createButton(width / 2, btnY, 'LEADERBOARD', () => {
      this.toggleLeaderboard();
    }, '#ffd040');

    // Version
    this.add.text(width / 2, height - 30, 'WASD to move  |  I=Bag  |  v0.2.0', {
      fontFamily: 'monospace', fontSize: '10px', color: '#223333',
    }).setOrigin(0.5);

    this.cameras.main.fadeIn(600, 0, 0, 0);
  }

  update(): void {
    const g = this.add.graphics();
    const { width, height } = this.scale;

    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -5) { p.y = height + 5; p.x = Math.random() * width; }
      if (p.x < -5) p.x = width + 5;
      if (p.x > width + 5) p.x = -5;
      g.fillStyle(0x00ffff, p.alpha);
      g.fillCircle(p.x, p.y, p.size);
    }

    this.children.each((child) => {
      if (child instanceof Phaser.GameObjects.Graphics && child !== g) child.destroy();
    });
  }

  private createButton(x: number, y: number, text: string, onClick: () => void, color = '#00ffff'): void {
    const btnBg = this.add.rectangle(x, y, 200, 44, 0x001a1a)
      .setStrokeStyle(1, Phaser.Display.Color.HexStringToColor(color).color, 0.5)
      .setInteractive({ useHandCursor: true });

    this.add.text(x, y, text, {
      fontFamily: 'monospace', fontSize: '15px', color,
    }).setOrigin(0.5);

    btnBg.on('pointerover', () => { btnBg.setFillStyle(0x003333); btnBg.setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(color).color, 0.8); });
    btnBg.on('pointerout', () => { btnBg.setFillStyle(0x001a1a); btnBg.setStrokeStyle(1, Phaser.Display.Color.HexStringToColor(color).color, 0.5); });
    btnBg.on('pointerdown', onClick);
  }

  private toggleLeaderboard(): void {
    if (this.leaderboardContainer) {
      this.leaderboardContainer.destroy();
      this.leaderboardContainer = null;
      return;
    }

    const { width, height } = this.scale;
    this.leaderboardContainer = this.add.container(0, 0).setDepth(100);

    const bg = this.add.rectangle(width / 2, height / 2, 440, 360, 0x0a0a18, 0.92)
      .setStrokeStyle(2, 0xffd040, 0.5);
    this.leaderboardContainer.add(bg);

    this.leaderboardContainer.add(this.add.text(width / 2, height / 2 - 155, 'LEADERBOARD', {
      fontFamily: 'monospace', fontSize: '18px', fontStyle: 'bold', color: '#ffd040',
    }).setOrigin(0.5));

    // Header
    const hdrY = height / 2 - 125;
    this.leaderboardContainer.add(this.add.text(width / 2 - 190, hdrY, '#   Floor  Gold  Kills  Time     Result', {
      fontFamily: 'monospace', fontSize: '10px', color: '#666666',
    }));

    const scores = getScores();
    for (let i = 0; i < 10; i++) {
      const y = hdrY + 20 + i * 24;
      if (i < scores.length) {
        const s = scores[i];
        const time = `${Math.floor(s.time / 60)}m${(s.time % 60).toString().padStart(2, '0')}s`;
        const result = s.victory ? 'WIN' : 'DEAD';
        const color = s.victory ? '#44ffaa' : '#ff4444';
        const line = `${(i + 1).toString().padStart(2)}   F${s.floor.toString().padStart(2)}   ${s.gold.toString().padStart(4)}   ${s.kills.toString().padStart(3)}   ${time.padStart(7)}   ${result}`;
        this.leaderboardContainer.add(this.add.text(width / 2 - 190, y, line, {
          fontFamily: 'monospace', fontSize: '10px', color,
        }));
      } else {
        this.leaderboardContainer.add(this.add.text(width / 2 - 190, y, `${(i + 1).toString().padStart(2)}   ---`, {
          fontFamily: 'monospace', fontSize: '10px', color: '#333333',
        }));
      }
    }

    this.leaderboardContainer.add(this.add.text(width / 2, height / 2 + 155, 'Click to close', {
      fontFamily: 'monospace', fontSize: '10px', color: '#556666',
    }).setOrigin(0.5));

    bg.setInteractive();
    bg.on('pointerdown', () => this.toggleLeaderboard());
  }
}
