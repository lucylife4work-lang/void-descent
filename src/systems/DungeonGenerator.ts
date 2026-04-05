import { MAP_WIDTH, MAP_HEIGHT, TILES } from '../utils/Constants';

export interface Room {
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  isBranch?: boolean; // true = side-branch room (for loot/shop)
}

export interface DungeonData {
  tiles: number[][];
  rooms: Room[];
  spawnPoint: { x: number; y: number };
  stairsPoint: { x: number; y: number };
}

/**
 * Linear corridor dungeon generator.
 *
 * Layout: a main path of 5-7 large rooms connected by 2-wide corridors,
 * with 1-2 branch corridors per main room leading to smaller reward rooms.
 *
 * [Start] ── [Battle] ── [Elite] ── [Battle] ── [Exit]
 *               │                       │
 *            [Branch]                [Branch]
 */
export class DungeonGenerator {
  private tiles: number[][] = [];

  generate(): DungeonData {
    this.tiles = this.createEmptyMap();

    // ── 1. Generate main-path rooms ──
    const mainCount = 6 + Math.floor(Math.random() * 3); // 6-8 rooms
    const mainRooms = this.generateMainRooms(mainCount);

    // Carve main rooms
    for (const room of mainRooms) this.carveRoom(room);

    // Connect main rooms with 2-wide corridors
    for (let i = 0; i < mainRooms.length - 1; i++) {
      this.carveCorridor2Wide(
        mainRooms[i].centerX, mainRooms[i].centerY,
        mainRooms[i + 1].centerX, mainRooms[i + 1].centerY,
      );
    }

    // ── 2. Generate branch rooms ──
    const branchRooms: Room[] = [];
    for (let i = 0; i < mainRooms.length; i++) {
      // Skip the very first room (spawn) for branches sometimes
      const branchCount = (i === 0) ? (Math.random() < 0.4 ? 1 : 0)
        : (Math.random() < 0.5 ? 2 : 1);

      for (let b = 0; b < branchCount; b++) {
        const branch = this.generateBranchRoom(mainRooms[i], mainRooms, branchRooms);
        if (branch) {
          branchRooms.push(branch);
          this.carveRoom(branch);
          this.carveCorridor2Wide(
            mainRooms[i].centerX, mainRooms[i].centerY,
            branch.centerX, branch.centerY,
          );
        }
      }
    }

    // ── 3. Place walls ──
    this.placeWalls();

    // ── 4. Set spawn and stairs ──
    const allRooms = [...mainRooms, ...branchRooms];
    const spawnRoom = mainRooms[0];
    const exitRoom = mainRooms[mainRooms.length - 1];

    const spawnPoint = { x: spawnRoom.centerX, y: spawnRoom.centerY };
    const stairsPoint = { x: exitRoom.centerX, y: exitRoom.centerY };
    this.tiles[stairsPoint.y][stairsPoint.x] = TILES.STAIRS;

    return { tiles: this.tiles, rooms: allRooms, spawnPoint, stairsPoint };
  }

  // ── Main room generation ──────────────────────────────────────

  private generateMainRooms(count: number): Room[] {
    const rooms: Room[] = [];
    const margin = 3; // border margin from map edge
    const minRoomW = 10, maxRoomW = 14;
    const minRoomH = 10, maxRoomH = 14;

    // Strategy: place rooms left-to-right with some vertical variation.
    // Divide horizontal space evenly, then randomize position within each slice.
    const usableW = MAP_WIDTH - margin * 2;
    const sliceW = Math.floor(usableW / count);

    for (let i = 0; i < count; i++) {
      const rw = minRoomW + Math.floor(Math.random() * (maxRoomW - minRoomW + 1));
      const rh = minRoomH + Math.floor(Math.random() * (maxRoomH - minRoomH + 1));

      // Horizontal: within the slice for this room
      const sliceStart = margin + i * sliceW;
      const maxX = Math.min(sliceStart + sliceW - rw - 1, MAP_WIDTH - margin - rw);
      const rx = Math.max(margin, sliceStart + Math.floor(Math.random() * Math.max(1, maxX - sliceStart)));

      // Vertical: random but constrained
      const minY = margin;
      const maxY = MAP_HEIGHT - margin - rh;
      const ry = minY + Math.floor(Math.random() * Math.max(1, maxY - minY));

      const room: Room = {
        x: rx, y: ry, width: rw, height: rh,
        centerX: Math.floor(rx + rw / 2),
        centerY: Math.floor(ry + rh / 2),
      };

      rooms.push(room);
    }

    return rooms;
  }

  // ── Branch room generation ────────────────────────────────────

  private generateBranchRoom(
    parent: Room,
    mainRooms: Room[],
    existingBranches: Room[],
  ): Room | null {
    const minW = 6, maxW = 9;
    const minH = 6, maxH = 9;
    const rw = minW + Math.floor(Math.random() * (maxW - minW + 1));
    const rh = minH + Math.floor(Math.random() * (maxH - minH + 1));

    // Try multiple directions: up, down, left, right from parent room
    const dirs = this.shuffleArray([
      { dx: 0, dy: -(rh + 5) },   // up
      { dx: 0, dy: parent.height + 5 },   // down
      { dx: -(rw + 5), dy: 0 },   // left
      { dx: parent.width + 5, dy: 0 },    // right
    ]);

    for (const dir of dirs) {
      const rx = parent.x + Math.floor(parent.width / 2 - rw / 2) + dir.dx;
      const ry = parent.y + Math.floor(parent.height / 2 - rh / 2) + dir.dy;

      // Bounds check
      if (rx < 2 || ry < 2 || rx + rw >= MAP_WIDTH - 2 || ry + rh >= MAP_HEIGHT - 2) continue;

      // Overlap check
      const candidate: Room = {
        x: rx, y: ry, width: rw, height: rh,
        centerX: Math.floor(rx + rw / 2),
        centerY: Math.floor(ry + rh / 2),
        isBranch: true,
      };

      const overlaps = [...mainRooms, ...existingBranches].some(
        r => this.roomsOverlap(candidate, r, 2),
      );
      if (!overlaps) return candidate;
    }

    return null; // couldn't place
  }

  private roomsOverlap(a: Room, b: Room, pad: number): boolean {
    return !(a.x + a.width + pad <= b.x ||
             b.x + b.width + pad <= a.x ||
             a.y + a.height + pad <= b.y ||
             b.y + b.height + pad <= a.y);
  }

  // ── Carving ───────────────────────────────────────────────────

  private carveRoom(room: Room): void {
    for (let dy = 0; dy < room.height; dy++) {
      for (let dx = 0; dx < room.width; dx++) {
        const ty = room.y + dy;
        const tx = room.x + dx;
        if (ty > 0 && ty < MAP_HEIGHT - 1 && tx > 0 && tx < MAP_WIDTH - 1) {
          this.tiles[ty][tx] = ((tx + ty) % 7 === 0) ? TILES.FLOOR_ALT : TILES.FLOOR;
        }
      }
    }
  }

  /** Carve a 2-wide L-shaped corridor between two points */
  private carveCorridor2Wide(x1: number, y1: number, x2: number, y2: number): void {
    // L-shape: go horizontal first, then vertical
    let x = x1;
    let y = y1;

    // Horizontal segment
    while (x !== x2) {
      this.carveCorridorTile(x, y);
      this.carveCorridorTile(x, y + 1); // 2-wide
      x += x < x2 ? 1 : -1;
    }

    // Vertical segment
    while (y !== y2) {
      this.carveCorridorTile(x, y);
      this.carveCorridorTile(x + 1, y); // 2-wide
      y += y < y2 ? 1 : -1;
    }

    // Final tile
    this.carveCorridorTile(x, y);
    this.carveCorridorTile(x + 1, y);
    this.carveCorridorTile(x, y + 1);
  }

  private carveCorridorTile(x: number, y: number): void {
    if (y > 0 && y < MAP_HEIGHT - 1 && x > 0 && x < MAP_WIDTH - 1) {
      if (this.tiles[y][x] === TILES.VOID) {
        this.tiles[y][x] = TILES.CORRIDOR;
      }
    }
  }

  // ── Walls ─────────────────────────────────────────────────────

  private placeWalls(): void {
    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        if (this.tiles[y][x] !== TILES.VOID) continue;
        let hasFloorNeighbor = false;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const ny = y + dy, nx = x + dx;
            if (ny >= 0 && ny < MAP_HEIGHT && nx >= 0 && nx < MAP_WIDTH) {
              const t = this.tiles[ny][nx];
              if (t === TILES.FLOOR || t === TILES.FLOOR_ALT || t === TILES.CORRIDOR || t === TILES.STAIRS) {
                hasFloorNeighbor = true;
              }
            }
          }
        }
        if (hasFloorNeighbor) {
          const below = y + 1 < MAP_HEIGHT ? this.tiles[y + 1][x] : TILES.VOID;
          this.tiles[y][x] = (below === TILES.FLOOR || below === TILES.FLOOR_ALT || below === TILES.CORRIDOR)
            ? TILES.WALL_TOP : TILES.WALL;
        }
      }
    }
  }

  // ── Helpers ───────────────────────────────────────────────────

  private createEmptyMap(): number[][] {
    const tiles: number[][] = [];
    for (let y = 0; y < MAP_HEIGHT; y++) {
      tiles[y] = [];
      for (let x = 0; x < MAP_WIDTH; x++) {
        tiles[y][x] = TILES.VOID;
      }
    }
    return tiles;
  }

  private shuffleArray<T>(arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
}
