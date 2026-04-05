import Phaser from 'phaser';
import { Equipment, EquipSlot, rarityColor, rarityHex } from '../systems/EquipmentSystem';
import { Player } from '../entities/Player';
import { EventBus } from '../utils/EventBus';
import { EVENTS, MAX_INVENTORY } from '../utils/Constants';

const SLOT_TAG: Record<EquipSlot, string> = { weapon: 'W', armor: 'A', accessory: 'X' };
const SLOT_COLOR: Record<EquipSlot, string> = { weapon: '#ff8844', armor: '#4488ff', accessory: '#44ffaa' };

/**
 * Inventory overlay panel.
 * Left: equipped slots with stats. Right: bag grid with stat preview.
 */
export class InventoryPanel {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private player: Player;

  constructor(scene: Phaser.Scene, player: Player) {
    this.scene = scene;
    this.player = player;

    this.container = scene.add.container(0, 0).setDepth(500);
    this.populate();
  }

  private populate(): void {
    const scene = this.scene;
    const player = this.player;
    const { width, height } = scene.scale;

    const panelW = 540;
    const panelH = 440;
    const cx = width / 2;
    const cy = height / 2;

    // Backdrop
    this.container.add(scene.add.rectangle(cx, cy, panelW, panelH, 0x0a0a18, 0.94)
      .setStrokeStyle(2, 0x00ffff, 0.5));

    // Title
    this.container.add(scene.add.text(cx, cy - panelH / 2 + 18, 'INVENTORY', {
      fontFamily: 'monospace', fontSize: '18px', fontStyle: 'bold', color: '#00ffff',
    }).setOrigin(0.5));

    const leftX = cx - panelW / 2 + 20;
    const rightX = cx + 10;
    let eqY = cy - panelH / 2 + 50;

    // ── Left: Equipment Slots ──
    this.container.add(scene.add.text(leftX, eqY, 'EQUIPPED', {
      fontFamily: 'monospace', fontSize: '11px', color: '#88ccdd',
    }));
    eqY += 20;

    const slots: EquipSlot[] = ['weapon', 'armor', 'accessory'];
    const slotLabels = ['Weapon', 'Armor', 'Accessory'];
    for (let i = 0; i < slots.length; i++) {
      this.createEquipSlot(leftX, eqY, slots[i], slotLabels[i]);
      eqY += 68;
    }

    // Stats summary
    eqY += 6;
    this.container.add(scene.add.text(leftX, eqY, `ATK ${player.atk}  DEF ${player.def}`, {
      fontFamily: 'monospace', fontSize: '11px', color: '#aaaaaa',
    }));
    eqY += 18;
    const extras: string[] = [];
    if (player.critChance > 0) extras.push(`Crit ${Math.round(player.critChance * 100)}%`);
    if (player.lifesteal > 0) extras.push(`Steal ${Math.round(player.lifesteal * 100)}%`);
    if (player.reflect > 0) extras.push(`Reflect ${Math.round(player.reflect * 100)}%`);
    if (player.goldBonus > 0) extras.push(`Gold+${Math.round(player.goldBonus * 100)}%`);
    if (player.killHeal > 0) extras.push(`KillHeal+${player.killHeal}`);
    if (extras.length > 0) {
      this.container.add(scene.add.text(leftX, eqY, extras.join('  '), {
        fontFamily: 'monospace', fontSize: '9px', color: '#888888',
      }));
    }

    // ── Right: Bag Grid (2 cols × 6 rows, taller cells for stats) ──
    let bagY = cy - panelH / 2 + 50;
    this.container.add(scene.add.text(rightX, bagY, `BAG (${player.inventory.length}/${MAX_INVENTORY})`, {
      fontFamily: 'monospace', fontSize: '11px', color: '#88ccdd',
    }));
    bagY += 22;

    const cols = 2;
    const cellW = 125;
    const cellH = 40;
    for (let i = 0; i < MAX_INVENTORY; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cellX = rightX + col * (cellW + 4);
      const cellY = bagY + row * (cellH + 2);
      const item = player.inventory[i] ?? null;
      this.createBagCell(cellX, cellY, cellW, cellH, item);
    }

    // Close hint — bigger
    this.container.add(scene.add.text(cx, cy + panelH / 2 - 18, '[ I ] or [ ESC ] to close', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#00ffff',
    }).setOrigin(0.5));
  }

  private createEquipSlot(x: number, y: number, slot: EquipSlot, label: string): void {
    const s = this.scene;
    const item = this.player.equipped[slot];
    const borderColor = item ? rarityHex(item.rarity) : 0x333333;

    const boxW = 220;
    const boxH = 52;
    this.container.add(s.add.rectangle(x + boxW / 2, y + boxH / 2, boxW, boxH, 0x111122, 0.6)
      .setStrokeStyle(1, borderColor, 0.6)
      .setOrigin(0.5));

    // Slot label with color tag
    const tagColor = SLOT_COLOR[slot];
    this.container.add(s.add.text(x + 4, y + 2, `[${SLOT_TAG[slot]}] ${label}`, {
      fontFamily: 'monospace', fontSize: '9px', color: tagColor,
    }));

    if (item) {
      const color = rarityColor(item.rarity);
      this.container.add(s.add.text(x + 8, y + 16, item.name, {
        fontFamily: 'monospace', fontSize: '10px', color,
      }));

      // Stat summary
      const stats = this.formatItemStats(item);
      if (stats) {
        this.container.add(s.add.text(x + 8, y + 30, stats, {
          fontFamily: 'monospace', fontSize: '8px', color: '#999999',
        }));
      }

      // Unequip button
      const unBtn = s.add.text(x + boxW - 28, y + boxH / 2 - 6, '[X]', {
        fontFamily: 'monospace', fontSize: '9px', color: '#ff4444',
      }).setInteractive({ useHandCursor: true });
      this.container.add(unBtn);
      unBtn.on('pointerdown', () => {
        if (this.player.unequip(slot)) {
          EventBus.emit(EVENTS.COMBAT_LOG, `Unequipped ${item.name}`);
          EventBus.emit(EVENTS.STATS_CHANGED);
          this.rebuild();
        } else {
          EventBus.emit(EVENTS.COMBAT_LOG, 'Inventory full!');
        }
      });
    } else {
      this.container.add(s.add.text(x + 8, y + boxH / 2 - 5, '(empty)', {
        fontFamily: 'monospace', fontSize: '10px', color: '#444444',
      }));
    }
  }

  private createBagCell(x: number, y: number, w: number, h: number, item: Equipment | null): void {
    const s = this.scene;
    const borderColor = item ? rarityHex(item.rarity) : 0x222233;

    const cell = s.add.rectangle(x + w / 2, y + h / 2, w, h, 0x0c0c1a, 0.5)
      .setStrokeStyle(1, borderColor, 0.4)
      .setOrigin(0.5);
    this.container.add(cell);

    if (item) {
      const color = rarityColor(item.rarity);
      const slot = item.type as EquipSlot;
      const tag = SLOT_TAG[slot] ?? '?';
      const tagCol = SLOT_COLOR[slot] ?? '#888888';

      // Type tag
      this.container.add(s.add.text(x + 3, y + 4, `[${tag}]`, {
        fontFamily: 'monospace', fontSize: '9px', color: tagCol,
      }));

      // Item name (clickable to equip)
      const txt = s.add.text(x + 24, y + 4, item.name, {
        fontFamily: 'monospace', fontSize: '9px', color,
      }).setInteractive({ useHandCursor: true });
      this.container.add(txt);

      // Stats line below name
      const stats = this.formatItemStats(item);
      if (stats) {
        this.container.add(s.add.text(x + 24, y + 18, stats, {
          fontFamily: 'monospace', fontSize: '7px', color: '#999999',
        }));
      }

      txt.on('pointerover', () => cell.setFillStyle(0x1a1a33, 0.7));
      txt.on('pointerout', () => cell.setFillStyle(0x0c0c1a, 0.5));
      txt.on('pointerdown', () => {
        this.player.equip(item);
        EventBus.emit(EVENTS.COMBAT_LOG, `Equipped ${item.name}`);
        EventBus.emit(EVENTS.STATS_CHANGED);
        this.rebuild();
      });
    }
  }

  private formatItemStats(item: Equipment): string {
    const parts: string[] = [];
    if (item.atk) parts.push(`ATK+${item.atk}`);
    if (item.def) parts.push(`DEF+${item.def}`);
    if (item.hp) parts.push(`HP+${item.hp}`);
    if (item.critChance) parts.push(`Crit${Math.round(item.critChance * 100)}%`);
    if (item.lifesteal) parts.push(`Steal${Math.round(item.lifesteal * 100)}%`);
    if (item.reflect) parts.push(`Refl${Math.round(item.reflect * 100)}%`);
    if (item.goldBonus) parts.push(`Gold+${Math.round(item.goldBonus * 100)}%`);
    if (item.killHeal) parts.push(`Kill+${item.killHeal}HP`);
    return parts.join(' ');
  }

  private rebuild(): void {
    this.container.removeAll(true);
    this.populate();
  }

  destroy(): void {
    this.container.destroy();
  }
}
