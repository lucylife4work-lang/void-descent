import Phaser from 'phaser';
import { MAP_WIDTH, MAP_HEIGHT, TILE_SIZE, SCALE, FOG_RADIUS, TILES } from '../utils/Constants';

/**
 * Fog of War system.
 * - Unexplored: fully black
 * - Explored but out of sight: visible at 40% darkness overlay
 * - In current sight (radius 6): fully visible
 *
 * explored[][] is permanent — once true, stays true forever.
 */
export class FogOfWar {
  private scene: Phaser.Scene;
  private fogGraphics: Phaser.GameObjects.Graphics;
  /** true = this tile has been seen at least once */
  private explored: boolean[][];
  /** true = this tile is in current line-of-sight */
  private visible: boolean[][];
  private tiles: number[][];

  constructor(scene: Phaser.Scene, tiles: number[][]) {
    this.scene = scene;
    this.tiles = tiles;
    this.explored = [];
    this.visible = [];
    for (let y = 0; y < MAP_HEIGHT; y++) {
      this.explored[y] = [];
      this.visible[y] = [];
      for (let x = 0; x < MAP_WIDTH; x++) {
        this.explored[y][x] = false;
        this.visible[y][x] = false;
      }
    }

    this.fogGraphics = scene.add.graphics();
    this.fogGraphics.setDepth(50);
  }

  update(playerTX: number, playerTY: number): void {
    // Clear current visibility
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        this.visible[y][x] = false;
      }
    }

    // Cast LOS rays
    this.revealRadius(playerTX, playerTY, FOG_RADIUS);

    // Redraw fog overlay
    this.redraw();
  }

  /** Is this tile in the player's current line of sight? */
  isVisible(tx: number, ty: number): boolean {
    if (ty < 0 || ty >= MAP_HEIGHT || tx < 0 || tx >= MAP_WIDTH) return false;
    return this.visible[ty][tx];
  }

  /** Has this tile ever been seen? */
  isExplored(tx: number, ty: number): boolean {
    if (ty < 0 || ty >= MAP_HEIGHT || tx < 0 || tx >= MAP_WIDTH) return false;
    return this.explored[ty][tx];
  }

  /** Get visibility state: 0=unexplored, 1=explored-dim, 2=visible */
  getState(tx: number, ty: number): number {
    if (ty < 0 || ty >= MAP_HEIGHT || tx < 0 || tx >= MAP_WIDTH) return 0;
    if (this.visible[ty][tx]) return 2;
    if (this.explored[ty][tx]) return 1;
    return 0;
  }

  private revealRadius(cx: number, cy: number, radius: number): void {
    for (let angle = 0; angle < 360; angle += 1.5) {
      const rad = (angle * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      let x = cx + 0.5;
      let y = cy + 0.5;

      for (let d = 0; d <= radius; d += 0.5) {
        const tx = Math.floor(x);
        const ty = Math.floor(y);
        if (tx < 0 || tx >= MAP_WIDTH || ty < 0 || ty >= MAP_HEIGHT) break;

        this.visible[ty][tx] = true;
        this.explored[ty][tx] = true; // permanently mark explored

        // Walls block LOS but are themselves visible
        const tile = this.tiles[ty][tx];
        if (tile === TILES.WALL || tile === TILES.WALL_TOP) break;

        x += dx * 0.5;
        y += dy * 0.5;
      }
    }
  }

  private redraw(): void {
    this.fogGraphics.clear();

    const ts = TILE_SIZE * SCALE;

    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        if (this.visible[y][x]) {
          // Fully visible — no overlay
          continue;
        }

        if (this.explored[y][x]) {
          // Explored but not in sight — 40% dark overlay
          this.fogGraphics.fillStyle(0x000000, 0.4);
        } else {
          // Unexplored — fully black
          this.fogGraphics.fillStyle(0x000000, 1);
        }
        this.fogGraphics.fillRect(x * ts, y * ts, ts, ts);
      }
    }
  }

  destroy(): void {
    this.fogGraphics.destroy();
  }
}
