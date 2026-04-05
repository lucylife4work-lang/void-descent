import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { EventBus } from '../utils/EventBus';
import { EVENTS } from '../utils/Constants';
import { Equipment, rarityColor, sellPrice } from '../systems/EquipmentSystem';

/** Consumable shop item definition */
export interface ShopItem {
  name: string;
  desc: string;
  price: number;
  color: string;
  category: 'weapon' | 'armor' | 'potion' | 'buff';
  bought: boolean;
  apply: (player: Player) => string;
}

const ALL_SHOP_DEFS: Omit<ShopItem, 'bought'>[] = [
  {
    name: 'Iron Sword', desc: 'ATK +4', price: 60, color: '#ff8844', category: 'weapon',
    apply: (p) => { p.baseAtk += 4; return 'ATK +4'; },
  },
  {
    name: 'Steel Blade', desc: 'ATK +8', price: 120, color: '#ff8844', category: 'weapon',
    apply: (p) => { p.baseAtk += 8; return 'ATK +8'; },
  },
  {
    name: 'Void Edge', desc: 'ATK +15', price: 250, color: '#aa44ff', category: 'weapon',
    apply: (p) => { p.baseAtk += 15; return 'ATK +15'; },
  },
  {
    name: 'Leather Armor', desc: 'DEF +3', price: 50, color: '#4488ff', category: 'armor',
    apply: (p) => { p.baseDef += 3; return 'DEF +3'; },
  },
  {
    name: 'Chain Mail', desc: 'DEF +6', price: 100, color: '#4488ff', category: 'armor',
    apply: (p) => { p.baseDef += 6; return 'DEF +6'; },
  },
  {
    name: 'Void Plate', desc: 'DEF +12', price: 220, color: '#aa44ff', category: 'armor',
    apply: (p) => { p.baseDef += 12; return 'DEF +12'; },
  },
  {
    name: 'Small Potion', desc: 'Heal 30% HP', price: 40, color: '#44ff44', category: 'potion',
    apply: (p) => {
      const heal = Math.floor(p.maxHp * 0.3);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      return `+${heal} HP`;
    },
  },
  {
    name: 'Large Potion', desc: 'Heal 100% HP', price: 100, color: '#44ff44', category: 'potion',
    apply: (p) => {
      const heal = p.maxHp - p.hp;
      p.hp = p.maxHp;
      return `+${heal} HP`;
    },
  },
  {
    name: 'Max Elixir', desc: 'MaxHP +30 & full heal', price: 150, color: '#00ffff', category: 'potion',
    apply: (p) => {
      p.maxHp += 30;
      p.hp = p.maxHp;
      return 'MaxHP +30 & Full Heal';
    },
  },
  {
    name: 'Power Stone', desc: 'ATK +5  DEF +2', price: 130, color: '#ffdd00', category: 'buff',
    apply: (p) => { p.baseAtk += 5; p.baseDef += 2; return 'ATK +5  DEF +2'; },
  },
  {
    name: 'Life Crystal', desc: 'MaxHP +40', price: 120, color: '#00ffff', category: 'buff',
    apply: (p) => {
      p.maxHp += 40;
      p.hp = Math.min(p.maxHp, p.hp + 40);
      return 'MaxHP +40';
    },
  },
  {
    name: 'Speed Charm', desc: 'ATK +2  DEF +2  Crit +10%', price: 80, color: '#ffdd00', category: 'buff',
    apply: (p) => {
      p.baseAtk += 2;
      p.baseDef += 2;
      p.baseCrit += 0.1;
      return 'ATK+2 DEF+2 Crit+10%';
    },
  },
];

/** Generate N random shop items for a floor (call once, reuse across visits) */
export function generateFloorShopItems(count: number): ShopItem[] {
  const pool = [...ALL_SHOP_DEFS];
  const result: ShopItem[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    const def = pool.splice(idx, 1)[0];
    result.push({ ...def, bought: false });
  }
  return result;
}

const CATEGORY_ICON: Record<string, string> = {
  weapon: '\u2694',
  armor: '\uD83D\uDEE1',
  potion: '\u2764',
  buff: '\u2B50',
};

/**
 * Shop overlay — left: BUY consumables, right: SELL equipment from bag.
 * Accepts pre-generated items so the same stock persists across visits.
 */
export class ShopPanel {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private player: Player;
  private shopItems: ShopItem[];
  private goldTxt!: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, player: Player, shopItems: ShopItem[], _onClose: () => void) {
    this.scene = scene;
    this.player = player;
    this.shopItems = shopItems;

    this.container = scene.add.container(0, 0).setDepth(500);
    this.populate();
  }

  private populate(): void {
    const s = this.scene;
    const p = this.player;
    const { width, height } = s.scale;

    const panelW = 680;
    const panelH = 420;
    const cx = width / 2;
    const cy = height / 2;
    const left = cx - panelW / 2;

    // Backdrop
    this.container.add(s.add.rectangle(cx, cy, panelW, panelH, 0x0a0a18, 0.94)
      .setStrokeStyle(2, 0xffd040, 0.6));

    // Title + Gold
    this.container.add(s.add.text(cx, cy - panelH / 2 + 18, '$ SHOP $', {
      fontFamily: 'monospace', fontSize: '20px', fontStyle: 'bold', color: '#ffd040',
    }).setOrigin(0.5));

    this.goldTxt = s.add.text(cx, cy - panelH / 2 + 42, `Gold: ${p.gold}`, {
      fontFamily: 'monospace', fontSize: '13px', color: '#ffd040',
    }).setOrigin(0.5);
    this.container.add(this.goldTxt);

    // Divider
    this.container.add(s.add.rectangle(cx, cy, 1, panelH - 80, 0xffd040, 0.2));

    // ── Left: BUY ──
    const buyX = left + 20;
    const buyTopY = cy - panelH / 2 + 60;

    this.container.add(s.add.text(buyX, buyTopY, 'BUY', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#88ccdd',
    }));

    // Only show non-bought items
    const available = this.shopItems.filter(it => !it.bought);
    if (available.length === 0) {
      this.container.add(s.add.text(buyX, buyTopY + 28, 'Sold out!', {
        fontFamily: 'monospace', fontSize: '11px', color: '#555555',
      }));
    } else {
      const rowH = 48;
      for (let i = 0; i < available.length; i++) {
        this.createBuyRow(buyX, buyTopY + 22 + i * rowH, available[i]);
      }
    }

    // ── Right: SELL ──
    const sellX = cx + 16;
    const sellTopY = cy - panelH / 2 + 60;

    this.container.add(s.add.text(sellX, sellTopY, 'SELL (from bag)', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#88ccdd',
    }));

    if (p.inventory.length === 0) {
      this.container.add(s.add.text(sellX, sellTopY + 28, 'Bag is empty', {
        fontFamily: 'monospace', fontSize: '10px', color: '#555555',
      }));
    } else {
      let sy = sellTopY + 24;
      for (let i = 0; i < p.inventory.length; i++) {
        this.createSellRow(sellX, sy, p.inventory[i]);
        sy += 30;
        if (sy > cy + panelH / 2 - 40) break;
      }
    }

    // Close hint
    this.container.add(s.add.text(cx, cy + panelH / 2 - 16, 'Press ESC to close', {
      fontFamily: 'monospace', fontSize: '10px', color: '#556666',
    }).setOrigin(0.5));
  }

  private createBuyRow(x: number, y: number, item: ShopItem): void {
    const s = this.scene;
    const canBuy = this.player.gold >= item.price;
    const rowW = 310;

    const borderCol = canBuy
      ? Phaser.Display.Color.HexStringToColor(item.color).color
      : 0x333333;
    const rowBg = s.add.rectangle(x + rowW / 2, y + 18, rowW, 42, 0x111122, 0.6)
      .setStrokeStyle(1, borderCol, canBuy ? 0.5 : 0.2)
      .setOrigin(0.5);
    this.container.add(rowBg);

    const icon = CATEGORY_ICON[item.category] ?? '';
    const nameColor = canBuy ? item.color : '#555555';
    const nameTxt = s.add.text(x + 8, y + 4, `${icon} ${item.name}`, {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: nameColor,
    });
    this.container.add(nameTxt);

    this.container.add(s.add.text(x + 8, y + 20, item.desc, {
      fontFamily: 'monospace', fontSize: '9px', color: canBuy ? '#aaaaaa' : '#444444',
    }));

    const btnColor = canBuy ? '#44ff44' : '#ff4444';
    const btn = s.add.text(x + rowW - 40, y + 10, `${item.price}G`, {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold',
      color: btnColor,
      backgroundColor: canBuy ? '#1a2a1a' : '#1a1a1a',
      padding: { x: 6, y: 3 },
    }).setOrigin(0.5);
    this.container.add(btn);

    if (canBuy) {
      btn.setInteractive({ useHandCursor: true });
      btn.on('pointerover', () => rowBg.setFillStyle(0x1a1a33, 0.8));
      btn.on('pointerout', () => rowBg.setFillStyle(0x111122, 0.6));

      btn.on('pointerdown', () => {
        if (this.player.gold < item.price) return;

        this.player.gold -= item.price;
        const effectMsg = item.apply(this.player);
        item.bought = true;   // mark as sold permanently for this floor

        // Floating effect text
        const effectTxt = s.add.text(btn.x, btn.y - 10, effectMsg, {
          fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold',
          color: item.color, stroke: '#000000', strokeThickness: 3,
        }).setOrigin(0.5).setDepth(600);
        s.tweens.add({
          targets: effectTxt, y: effectTxt.y - 30, alpha: 0,
          duration: 1200, ease: 'Power2',
          onComplete: () => effectTxt.destroy(),
        });

        EventBus.emit(EVENTS.COMBAT_LOG, `Bought ${item.name} — ${effectMsg}`);
        EventBus.emit(EVENTS.STATS_CHANGED);

        // Rebuild to hide bought item and update gold
        this.rebuild();
      });
    }
  }

  private createSellRow(x: number, y: number, item: Equipment): void {
    const s = this.scene;
    const color = rarityColor(item.rarity);
    const sp = sellPrice(item);

    const rowW = 300;
    const rowBg = s.add.rectangle(x + rowW / 2, y + 10, rowW, 26, 0x111122, 0.5)
      .setStrokeStyle(1, 0x333333, 0.3)
      .setOrigin(0.5);
    this.container.add(rowBg);

    const tagMap: Record<string, string> = { weapon: '[W]', armor: '[A]', accessory: '[X]' };
    const tagColorMap: Record<string, string> = { weapon: '#ff8844', armor: '#4488ff', accessory: '#44ffaa' };
    this.container.add(s.add.text(x + 6, y + 3, tagMap[item.type] ?? '[ ]', {
      fontFamily: 'monospace', fontSize: '9px', color: tagColorMap[item.type] ?? '#888',
    }));

    const nameTxt = s.add.text(x + 30, y + 3, item.name, {
      fontFamily: 'monospace', fontSize: '10px', color,
    });
    this.container.add(nameTxt);

    const btn = s.add.text(x + rowW - 36, y + 4, `+${sp}G`, {
      fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold',
      color: '#ffcc00',
      backgroundColor: '#1a2a1a',
      padding: { x: 4, y: 2 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.container.add(btn);

    btn.on('pointerover', () => rowBg.setFillStyle(0x1a1a22, 0.7));
    btn.on('pointerout', () => rowBg.setFillStyle(0x111122, 0.5));

    btn.on('pointerdown', () => {
      this.player.removeFromInventory(item);
      this.player.gold += sp;

      const goldFly = s.add.text(btn.x, btn.y - 8, `+${sp}G`, {
        fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold',
        color: '#ffd040', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(600);
      s.tweens.add({
        targets: goldFly, y: goldFly.y - 25, alpha: 0,
        duration: 1000, ease: 'Power2',
        onComplete: () => goldFly.destroy(),
      });

      EventBus.emit(EVENTS.COMBAT_LOG, `Sold ${item.name} for ${sp}G`);
      EventBus.emit(EVENTS.STATS_CHANGED);
      this.rebuild();
    });
  }

  private rebuild(): void {
    this.container.removeAll(true);
    this.populate();
  }

  destroy(): void {
    this.container.destroy();
  }
}
