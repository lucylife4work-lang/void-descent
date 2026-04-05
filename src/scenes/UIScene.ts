import Phaser from 'phaser';
import { SCENES, EVENTS, MAP_WIDTH, MAP_HEIGHT, TILES } from '../utils/Constants';
import { Player } from '../entities/Player';
import { FogOfWar } from '../systems/FogOfWar';
import { DungeonData } from '../systems/DungeonGenerator';
import { Enemy } from '../entities/Enemy';
import { ShopPanel } from '../ui/ShopPanel';
import { ShopItem, generateFloorShopItems } from '../ui/ShopPanel';
import { InventoryPanel } from '../ui/InventoryPanel';
import { EventBus } from '../utils/EventBus';

interface EnemyEntry { enemy: Enemy; }
interface MapItemRef { type: string; tileX: number; tileY: number; }

export class UIScene extends Phaser.Scene {
  private player!: Player;
  private floor = 1;
  private fog!: FogOfWar;
  private dungeon!: DungeonData;
  private enemies: EnemyEntry[] = [];
  private items: MapItemRef[] = [];

  // Right panel
  private panelBg!: Phaser.GameObjects.Rectangle;
  private nameText!: Phaser.GameObjects.Text;
  private hpBarBg!: Phaser.GameObjects.Rectangle;
  private hpBarFill!: Phaser.GameObjects.Rectangle;
  private hpText!: Phaser.GameObjects.Text;
  private expBarBg!: Phaser.GameObjects.Rectangle;
  private expBarFill!: Phaser.GameObjects.Rectangle;
  private expText!: Phaser.GameObjects.Text;
  private atkText!: Phaser.GameObjects.Text;
  private defText!: Phaser.GameObjects.Text;
  private goldText!: Phaser.GameObjects.Text;
  private floorText!: Phaser.GameObjects.Text;
  private equipText!: Phaser.GameObjects.Text;

  // Battle log
  private logTexts: Phaser.GameObjects.Text[] = [];
  private logMessages: string[] = [];
  private readonly MAX_LOG = 5;

  private readonly PANEL_W = 180;
  private readonly BAR_W = 150;
  private readonly BAR_H = 14;
  private panelX = 0;

  // Minimap — inside right panel
  private readonly MINIMAP_SIZE = 120;
  private minimapCanvas!: HTMLCanvasElement;
  private minimapCtx!: CanvasRenderingContext2D;
  private minimapImage!: Phaser.GameObjects.Image;
  private minimapTexKey = 'minimap-tex';
  private minimapBlink = 0;

  // Overlay panels
  private shopPanel: ShopPanel | null = null;
  private inventoryPanel: InventoryPanel | null = null;
  private floorShopItems: ShopItem[] = [];

  // Keyboard handler
  private keyHandler?: (event: KeyboardEvent) => void;

  constructor() {
    super(SCENES.UI);
  }

  init(data: { player: Player; floor: number; fog: FogOfWar; dungeon: DungeonData; enemies: EnemyEntry[]; items: MapItemRef[] }): void {
    this.player = data.player;
    this.floor = data.floor;
    this.fog = data.fog;
    this.dungeon = data.dungeon;
    this.enemies = data.enemies;
    this.items = data.items;
    this.logMessages = [];
    this.logTexts = [];
    this.minimapBlink = 0;
    this.shopPanel = null;
    this.inventoryPanel = null;
    // Generate shop stock once per floor
    this.floorShopItems = generateFloorShopItems(6);
  }

  create(): void {
    const { width, height } = this.scale;
    this.panelX = width - this.PANEL_W;

    // ── Right Panel ──
    this.panelBg = this.add.rectangle(this.panelX, 0, this.PANEL_W, height, 0x0a0a14, 0.85).setOrigin(0, 0);
    this.add.rectangle(this.panelX, 0, 1, height, 0x00ffff, 0.2).setOrigin(0, 0);

    const px = this.panelX + 15;
    let py = 16;

    this.nameText = this.add.text(px, py, '', { fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#00ffff' });
    py += 24;

    this.add.text(px, py, 'HP', { fontFamily: 'monospace', fontSize: '10px', color: '#884444' });
    py += 14;
    this.hpBarBg = this.add.rectangle(px, py, this.BAR_W, this.BAR_H, 0x500000).setOrigin(0).setStrokeStyle(1, 0xff4444, 0.3);
    this.hpBarFill = this.add.rectangle(px, py, this.BAR_W, this.BAR_H, 0xff0000).setOrigin(0);
    this.hpText = this.add.text(px + this.BAR_W / 2, py + this.BAR_H / 2, '', { fontFamily: 'monospace', fontSize: '10px', color: '#ffffff' }).setOrigin(0.5);
    py += this.BAR_H + 8;

    this.add.text(px, py, 'EXP', { fontFamily: 'monospace', fontSize: '10px', color: '#4444aa' });
    py += 14;
    this.expBarBg = this.add.rectangle(px, py, this.BAR_W, 8, 0x111133).setOrigin(0);
    this.expBarFill = this.add.rectangle(px, py, 0, 8, 0x2060ff).setOrigin(0);
    this.expText = this.add.text(px + this.BAR_W, py + 4, '', { fontFamily: 'monospace', fontSize: '9px', color: '#6688cc' }).setOrigin(1, 0.5);
    py += 18;

    this.add.rectangle(px, py, this.BAR_W, 1, 0x00ffff, 0.1).setOrigin(0);
    py += 8;
    this.atkText = this.add.text(px, py, '', { fontFamily: 'monospace', fontSize: '11px', color: '#ff8844' });
    py += 18;
    this.defText = this.add.text(px, py, '', { fontFamily: 'monospace', fontSize: '11px', color: '#4488ff' });
    py += 22;

    this.goldText = this.add.text(px, py, '', { fontFamily: 'monospace', fontSize: '18px', fontStyle: 'bold', color: '#ffd040', stroke: '#443300', strokeThickness: 2 });
    py += 28;

    this.add.rectangle(px, py, this.BAR_W, 1, 0x00ffff, 0.1).setOrigin(0);
    py += 8;
    this.floorText = this.add.text(px, py, '', { fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#00ffff', stroke: '#002233', strokeThickness: 2 });
    py += 24;

    // Equipment summary
    this.add.rectangle(px, py, this.BAR_W, 1, 0x00ffff, 0.1).setOrigin(0);
    py += 6;
    this.equipText = this.add.text(px, py, '', { fontFamily: 'monospace', fontSize: '9px', color: '#888888', wordWrap: { width: this.BAR_W } });

    // Bag hint — bigger and more visible
    this.add.text(px, height - 50, '[ I ] Open Bag', {
      fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: '#00ffff',
      stroke: '#002233', strokeThickness: 2,
    });

    // Battle log
    for (let i = 0; i < this.MAX_LOG; i++) {
      const lt = this.add.text(8, height - 16 - (this.MAX_LOG - 1 - i) * 16, '', {
        fontFamily: 'monospace', fontSize: '10px', color: '#88aaaa',
        wordWrap: { width: this.panelX - 16 },
      }).setAlpha(0);
      this.logTexts.push(lt);
    }

    // Minimap inside right panel
    this.createMinimap();

    // ── Keyboard: I / ESC handled directly in UIScene ──
    this.keyHandler = (event: KeyboardEvent) => {
      if (event.code === 'KeyI') {
        if (this.inventoryPanel) {
          this.closeInventory();
        } else if (!this.shopPanel) {
          this.openInventory();
        }
      } else if (event.code === 'Escape') {
        this.closeShop();
        this.closeInventory();
      }
    };
    this.input.keyboard!.on('keydown', this.keyHandler, this);

    // Event listeners
    EventBus.on(EVENTS.COMBAT_LOG, this.addLog, this);
    EventBus.on(EVENTS.STATS_CHANGED, this.flashStats, this);
    EventBus.on(EVENTS.LEVEL_UP, this.flashLevelUp, this);
    EventBus.on(EVENTS.OPEN_SHOP, this.openShop, this);
    EventBus.on(EVENTS.CLOSE_SHOP, this.closeShop, this);
    EventBus.on(EVENTS.OPEN_INVENTORY, this.openInventory, this);
    EventBus.on(EVENTS.CLOSE_INVENTORY, this.closeInventory, this);

    this.scale.on('resize', this.onResize, this);
  }

  update(_time: number, _delta: number): void {
    if (!this.player) return;

    const hpPct = Math.max(0, this.player.hp / this.player.maxHp);
    this.hpBarFill.width = this.BAR_W * hpPct;
    this.hpText.setText(`${this.player.hp} / ${this.player.maxHp}`);

    const expNext = this.player.expToNext();
    const expPct = expNext > 0 ? Math.min(1, this.player.exp / expNext) : 0;
    this.expBarFill.width = this.BAR_W * expPct;
    this.expText.setText(`${this.player.exp}/${expNext}`);

    this.nameText.setText(`HERO  LV.${this.player.level}`);
    this.atkText.setText(`ATK ${this.player.atk}  DEF ${this.player.def}`);
    this.defText.setText('');
    this.goldText.setText(`${this.player.gold} G`);
    this.floorText.setText(`FLOOR ${this.floor}`);

    // Equipment summary
    const lines: string[] = [];
    if (this.player.equipped.weapon) lines.push(`W: ${this.player.equipped.weapon.name}`);
    if (this.player.equipped.armor) lines.push(`A: ${this.player.equipped.armor.name}`);
    if (this.player.equipped.accessory) lines.push(`X: ${this.player.equipped.accessory.name}`);
    const extras: string[] = [];
    if (this.player.critChance > 0) extras.push(`Crit ${Math.round(this.player.critChance * 100)}%`);
    if (this.player.lifesteal > 0) extras.push(`Steal ${Math.round(this.player.lifesteal * 100)}%`);
    if (this.player.reflect > 0) extras.push(`Refl ${Math.round(this.player.reflect * 100)}%`);
    if (extras.length > 0) lines.push(extras.join(' '));
    this.equipText.setText(lines.join('\n'));

    this.minimapBlink += _delta;
    this.drawMinimap();
  }

  // ── Shop / Inventory panels ──────────────────────────────────
  private openShop = (): void => {
    if (this.shopPanel) return;
    this.closeInventory();
    this.shopPanel = new ShopPanel(this, this.player, this.floorShopItems, () => this.closeShop());
    EventBus.emit(EVENTS.PANEL_STATE, true);
  };

  private closeShop = (): void => {
    if (this.shopPanel) {
      this.shopPanel.destroy();
      this.shopPanel = null;
      EventBus.emit(EVENTS.PANEL_STATE, false);
    }
  };

  private openInventory = (): void => {
    if (this.inventoryPanel) { this.closeInventory(); return; }
    this.closeShop();
    this.inventoryPanel = new InventoryPanel(this, this.player);
    EventBus.emit(EVENTS.PANEL_STATE, true);
  };

  private closeInventory = (): void => {
    if (this.inventoryPanel) {
      this.inventoryPanel.destroy();
      this.inventoryPanel = null;
      EventBus.emit(EVENTS.PANEL_STATE, false);
    }
  };

  // ── Minimap (inside right panel) ─────────────────────────────
  private createMinimap(): void {
    const size = this.MINIMAP_SIZE;
    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.width = size;
    this.minimapCanvas.height = size;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;

    if (this.textures.exists(this.minimapTexKey)) this.textures.remove(this.minimapTexKey);
    this.textures.addCanvas(this.minimapTexKey, this.minimapCanvas);

    const { height } = this.scale;
    // Place minimap inside right panel, centered horizontally, above the bag hint
    const mmX = this.panelX + (this.PANEL_W - size) / 2;
    const mmY = height - size - 70;

    const bgRect = this.add.rectangle(mmX - 2, mmY - 2, size + 4, size + 4, 0x000000, 0.6)
      .setOrigin(0, 0).setDepth(199).setStrokeStyle(1, 0x00ffff, 0.3);
    this.minimapImage = this.add.image(mmX, mmY, this.minimapTexKey)
      .setOrigin(0, 0).setDepth(200);
  }

  private drawMinimap(): void {
    const ctx = this.minimapCtx;
    const size = this.MINIMAP_SIZE;
    const tiles = this.dungeon.tiles;
    const pxPerTile = Math.max(1, Math.floor(size / Math.max(MAP_WIDTH, MAP_HEIGHT)));
    const offsetX = Math.floor((size - MAP_WIDTH * pxPerTile) / 2);
    const offsetY = Math.floor((size - MAP_HEIGHT * pxPerTile) / 2);

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < MAP_HEIGHT; y++) {
      for (let x = 0; x < MAP_WIDTH; x++) {
        const state = this.fog.getState(x, y);
        if (state === 0) continue;
        const tile = tiles[y][x];
        const vis = state === 2;
        if (tile === TILES.WALL || tile === TILES.WALL_TOP) ctx.fillStyle = vis ? '#444' : '#333';
        else if (tile === TILES.FLOOR || tile === TILES.FLOOR_ALT) ctx.fillStyle = vis ? '#888' : '#555';
        else if (tile === TILES.CORRIDOR) ctx.fillStyle = vis ? '#777' : '#444';
        else if (tile === TILES.STAIRS) ctx.fillStyle = '#00cc66';
        else if (tile === TILES.VOID) continue;
        else ctx.fillStyle = '#333';
        ctx.fillRect(offsetX + x * pxPerTile, offsetY + y * pxPerTile, pxPerTile, pxPerTile);
      }
    }

    for (const item of this.items) {
      if (!this.fog.isExplored(item.tileX, item.tileY)) continue;
      ctx.fillStyle = item.type === 'chest' ? '#ffcc00' : item.type === 'shop' ? '#ffd040' : '#ff4444';
      ctx.fillRect(offsetX + item.tileX * pxPerTile, offsetY + item.tileY * pxPerTile, pxPerTile, pxPerTile);
    }

    for (const entry of this.enemies) {
      const e = entry.enemy;
      if (e.isDead || !this.fog.isVisible(e.tileX, e.tileY)) continue;
      ctx.fillStyle = '#ff2222';
      ctx.fillRect(offsetX + e.tileX * pxPerTile, offsetY + e.tileY * pxPerTile, pxPerTile, pxPerTile);
    }

    const blink = Math.sin(this.minimapBlink * 0.005) > 0;
    ctx.fillStyle = blink ? '#00ffff' : '#0088cc';
    ctx.fillRect(offsetX + this.player.tileX * pxPerTile - 1, offsetY + this.player.tileY * pxPerTile - 1, pxPerTile + 2, pxPerTile + 2);

    const tex = this.textures.get(this.minimapTexKey);
    (tex as Phaser.Textures.CanvasTexture).refresh();
    this.minimapImage.setTexture(this.minimapTexKey);
  }

  // ── Battle Log ───────────────────────────────────────────────
  private addLog = (msg: string): void => {
    this.logMessages.push(msg);
    if (this.logMessages.length > this.MAX_LOG) this.logMessages.shift();
    for (let i = 0; i < this.MAX_LOG; i++) {
      const lt = this.logTexts[i];
      if (i < this.logMessages.length) { lt.setText(this.logMessages[i]); lt.setAlpha(0.4 + 0.6 * (i / this.MAX_LOG)); }
      else { lt.setText(''); lt.setAlpha(0); }
    }
    const newest = this.logTexts[this.logMessages.length - 1];
    if (newest) { newest.setAlpha(1); this.tweens.add({ targets: newest, alpha: 0.8, duration: 600 }); }
  };

  private flashStats = (): void => {
    this.tweens.add({ targets: this.goldText, scaleX: 1.2, scaleY: 1.2, duration: 100, yoyo: true });
  };

  private flashLevelUp = (): void => {
    this.tweens.add({ targets: this.nameText, scaleX: 1.3, scaleY: 1.3, duration: 200, yoyo: true, repeat: 1 });
  };

  private onResize(gameSize: Phaser.Structs.Size): void {
    this.panelX = gameSize.width - this.PANEL_W;
    this.panelBg.setPosition(this.panelX, 0);
    this.panelBg.height = gameSize.height;
  }

  shutdown(): void {
    if (this.keyHandler) {
      this.input.keyboard?.off('keydown', this.keyHandler, this);
    }
    EventBus.off(EVENTS.COMBAT_LOG, this.addLog, this);
    EventBus.off(EVENTS.STATS_CHANGED, this.flashStats, this);
    EventBus.off(EVENTS.LEVEL_UP, this.flashLevelUp, this);
    EventBus.off(EVENTS.OPEN_SHOP, this.openShop, this);
    EventBus.off(EVENTS.CLOSE_SHOP, this.closeShop, this);
    EventBus.off(EVENTS.OPEN_INVENTORY, this.openInventory, this);
    EventBus.off(EVENTS.CLOSE_INVENTORY, this.closeInventory, this);
    this.closeShop();
    this.closeInventory();
  }
}
