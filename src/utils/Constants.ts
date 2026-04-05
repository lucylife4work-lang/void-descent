export const TILE_SIZE = 16;
export const MAP_WIDTH = 80;
export const MAP_HEIGHT = 60;
export const SCALE = 2;
export const FOG_RADIUS = 6;

export const COLORS = {
  VOID: 0x000000,
  CYAN_GLOW: 0x00ffff,
  CYAN_DIM: 0x006688,
  CYAN_DARK: 0x003344,
  FLOOR: 0x16213e,
  FLOOR_ALT: 0x1a2744,
  WALL: 0x1a1a2e,
  WALL_TOP: 0x222244,
  CORRIDOR: 0x0f3460,
  TEXT_PRIMARY: 0x00ffff,
  TEXT_SECONDARY: 0x88ccdd,
  HP_RED: 0xff0000,
  HP_BG: 0x500000,
  EXP_BLUE: 0x2060ff,
  GOLD: 0xffd040,
  PARTICLE_HIT: 0xff8800,
  PARTICLE_HURT: 0xff2222,
  PARTICLE_KILL: 0xffaa00,
  PARTICLE_PICKUP: 0xffdd44,
  RARITY_COMMON: 0xcccccc,
  RARITY_RARE: 0x4488ff,
  RARITY_EPIC: 0xaa44ff,
} as const;

export const SCENES = {
  BOOT: 'BootScene',
  MENU: 'MenuScene',
  GAME: 'GameScene',
  UI: 'UIScene',
  GAME_OVER: 'GameOverScene',
} as const;

export const EVENTS = {
  PLAYER_MOVED: 'player-moved',
  PLAYER_DAMAGED: 'player-damaged',
  PLAYER_HEALED: 'player-healed',
  ENEMY_DAMAGED: 'enemy-damaged',
  ENEMY_KILLED: 'enemy-killed',
  FLOOR_CHANGED: 'floor-changed',
  GOLD_CHANGED: 'gold-changed',
  EXP_CHANGED: 'exp-changed',
  LEVEL_UP: 'level-up',
  GAME_OVER: 'game-over',
  ITEM_PICKED: 'item-picked',
  COMBAT_LOG: 'combat-log',
  STATS_CHANGED: 'stats-changed',
  VICTORY: 'victory',
  OPEN_SHOP: 'open-shop',
  CLOSE_SHOP: 'close-shop',
  OPEN_INVENTORY: 'open-inventory',
  CLOSE_INVENTORY: 'close-inventory',
  PANEL_STATE: 'panel-state', // true = panel open, blocks game input
} as const;

export const TILES = {
  VOID: 0,
  FLOOR: 1,
  FLOOR_ALT: 2,
  WALL: 3,
  WALL_TOP: 4,
  CORRIDOR: 5,
  STAIRS: 6,
} as const;

export const BSP_MIN_LEAF = 8;
export const BSP_MAX_LEAF = 20;
export const ROOM_MIN_SIZE = 4;
export const ROOM_MAX_SIZE = 10;
export const MAX_ROOMS = 12;

export const PLAYER_SPEED = 240;
export const MAX_FLOOR = 10;
export const MAX_INVENTORY = 12;
