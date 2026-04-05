import Phaser from 'phaser';
import { SCENES, TILE_SIZE } from '../utils/Constants';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  preload(): void {
    this.generateTileset();
  }

  create(): void {
    this.scene.start(SCENES.MENU);
  }

  private generateTileset(): void {
    const size = TILE_SIZE;
    const canvas = document.createElement('canvas');
    canvas.width = size * 7;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // Updated colors per spec: wall #1a1a2e, floor #16213e, corridor #0f3460
    const tileColors: [string, string][] = [
      ['#000000', '#000000'], // 0: void
      ['#16213e', '#1a2744'], // 1: floor
      ['#1a2744', '#1e2b48'], // 2: floor alt
      ['#1a1a2e', '#222240'], // 3: wall
      ['#222244', '#2a2a50'], // 4: wall top
      ['#0f3460', '#134070'], // 5: corridor
      ['#003322', '#004433'], // 6: stairs
    ];

    tileColors.forEach(([base, highlight], i) => {
      const ox = i * size;
      ctx.fillStyle = base;
      ctx.fillRect(ox, 0, size, size);

      // Subtle noise
      for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
          if (Math.random() < 0.08) {
            ctx.fillStyle = highlight;
            ctx.fillRect(ox + px, py, 1, 1);
          }
        }
      }

      // Grid line on walkable tiles
      if (i >= 1 && i <= 5) {
        ctx.strokeStyle = 'rgba(0,255,255,0.03)';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(ox + 0.5, 0.5, size - 1, size - 1);
      }

      // Stairs: cyan glow marker
      if (i === 6) {
        ctx.fillStyle = 'rgba(0,255,200,0.3)';
        ctx.beginPath();
        ctx.arc(ox + size / 2, size / 2, size / 4, 0, Math.PI * 2);
        ctx.fill();
        // Arrow down indicator
        ctx.fillStyle = 'rgba(0,255,200,0.5)';
        ctx.beginPath();
        ctx.moveTo(ox + size / 2, size * 0.65);
        ctx.lineTo(ox + size * 0.35, size * 0.4);
        ctx.lineTo(ox + size * 0.65, size * 0.4);
        ctx.fill();
      }
    });

    this.textures.addCanvas('dungeon-tiles', canvas);
  }
}
