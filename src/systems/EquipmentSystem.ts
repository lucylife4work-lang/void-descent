export type Rarity = 'Common' | 'Rare' | 'Epic';
export type EquipSlot = 'weapon' | 'armor' | 'accessory';

export interface Equipment {
  id: string;
  name: string;
  type: EquipSlot;
  rarity: Rarity;
  atk?: number;
  def?: number;
  hp?: number;
  critChance?: number;   // 0-1, e.g. 0.10 = 10%
  lifesteal?: number;    // 0-1, e.g. 0.05 = 5%
  reflect?: number;      // 0-1, e.g. 0.10 = 10%
  goldBonus?: number;    // 0-1, e.g. 0.50 = +50%
  killHeal?: number;     // flat HP per kill
  price: number;
}

// ── All equipment definitions ────────────────────────────────

const WEAPONS: Equipment[] = [
  { id: 'w_rusty_dagger', name: 'Rusty Dagger', type: 'weapon', rarity: 'Common', atk: 3, price: 50 },
  { id: 'w_iron_sword', name: 'Iron Sword', type: 'weapon', rarity: 'Common', atk: 5, price: 70 },
  { id: 'w_shadow_blade', name: 'Shadow Blade', type: 'weapon', rarity: 'Rare', atk: 8, critChance: 0.10, price: 120 },
  { id: 'w_flame_axe', name: 'Flame Axe', type: 'weapon', rarity: 'Rare', atk: 10, price: 140 },
  { id: 'w_void_sword', name: 'Void Sword', type: 'weapon', rarity: 'Epic', atk: 15, critChance: 0.15, lifesteal: 0.05, price: 250 },
  { id: 'w_soul_reaper', name: 'Soul Reaper', type: 'weapon', rarity: 'Epic', atk: 18, lifesteal: 0.10, price: 280 },
];

const ARMORS: Equipment[] = [
  { id: 'a_cloth_armor', name: 'Cloth Armor', type: 'armor', rarity: 'Common', def: 2, price: 50 },
  { id: 'a_leather_vest', name: 'Leather Vest', type: 'armor', rarity: 'Common', def: 3, price: 65 },
  { id: 'a_chain_mail', name: 'Chain Mail', type: 'armor', rarity: 'Rare', def: 6, hp: 20, price: 130 },
  { id: 'a_plate_armor', name: 'Plate Armor', type: 'armor', rarity: 'Rare', def: 8, price: 150 },
  { id: 'a_void_plate', name: 'Void Plate', type: 'armor', rarity: 'Epic', def: 12, hp: 40, reflect: 0.10, price: 260 },
  { id: 'a_shadow_cloak', name: 'Shadow Cloak', type: 'armor', rarity: 'Epic', def: 10, hp: 30, critChance: 0.05, price: 240 },
];

const ACCESSORIES: Equipment[] = [
  { id: 'x_lucky_charm', name: 'Lucky Charm', type: 'accessory', rarity: 'Common', goldBonus: 0.50, price: 60 },
  { id: 'x_iron_ring', name: 'Iron Ring', type: 'accessory', rarity: 'Common', atk: 2, def: 1, price: 55 },
  { id: 'x_blood_ring', name: 'Blood Ring', type: 'accessory', rarity: 'Rare', killHeal: 5, atk: 3, price: 110 },
  { id: 'x_crit_amulet', name: 'Crit Amulet', type: 'accessory', rarity: 'Rare', critChance: 0.12, price: 120 },
  { id: 'x_void_pendant', name: 'Void Pendant', type: 'accessory', rarity: 'Epic', atk: 5, def: 5, hp: 20, critChance: 0.08, price: 220 },
  { id: 'x_life_gem', name: 'Life Gem', type: 'accessory', rarity: 'Epic', hp: 50, killHeal: 8, price: 200 },
];

export const ALL_EQUIPMENT: Equipment[] = [...WEAPONS, ...ARMORS, ...ACCESSORIES];

export function getEquipmentsByRarity(rarity: Rarity): Equipment[] {
  return ALL_EQUIPMENT.filter(e => e.rarity === rarity);
}

export function rarityColor(rarity: Rarity): string {
  switch (rarity) {
    case 'Common': return '#cccccc';
    case 'Rare': return '#4488ff';
    case 'Epic': return '#aa44ff';
  }
}

export function rarityHex(rarity: Rarity): number {
  switch (rarity) {
    case 'Common': return 0xcccccc;
    case 'Rare': return 0x4488ff;
    case 'Epic': return 0xaa44ff;
  }
}

/** Generate random shop items for a floor */
export function generateShopItems(floor: number): Equipment[] {
  const items: Equipment[] = [];
  for (let i = 0; i < 4; i++) {
    const roll = Math.random();
    let pool: Equipment[];
    if (floor >= 7 && roll < 0.25) {
      pool = ALL_EQUIPMENT.filter(e => e.rarity === 'Epic');
    } else if (floor >= 3 && roll < 0.5) {
      pool = ALL_EQUIPMENT.filter(e => e.rarity === 'Rare');
    } else {
      pool = ALL_EQUIPMENT.filter(e => e.rarity === 'Common');
    }
    const item = pool[Math.floor(Math.random() * pool.length)];
    if (item && !items.some(x => x.id === item.id)) {
      // Randomize price a bit
      const variance = Math.floor(item.price * 0.15 * (Math.random() * 2 - 1));
      items.push({ ...item, price: item.price + variance });
    }
  }
  return items;
}

/** Get the sell price of an item (40% of base price) */
export function sellPrice(item: Equipment): number {
  return Math.floor(item.price * 0.4);
}

/** Generate a random equipment drop from a chest */
export function generateChestDrop(floor: number): Equipment | null {
  const roll = Math.random();
  if (roll < 0.3) return null; // 30% just gold, no equip
  let pool: Equipment[];
  if (floor >= 7 && roll < 0.1) {
    pool = ALL_EQUIPMENT.filter(e => e.rarity === 'Epic');
  } else if (floor >= 3 && roll < 0.35) {
    pool = ALL_EQUIPMENT.filter(e => e.rarity === 'Rare');
  } else {
    pool = ALL_EQUIPMENT.filter(e => e.rarity === 'Common');
  }
  return pool[Math.floor(Math.random() * pool.length)] ?? null;
}

/** Generate a guaranteed equipment drop from an Elite enemy (higher Rare/Epic chance) */
export function generateEliteDrop(floor: number): Equipment | null {
  const roll = Math.random();
  let pool: Equipment[];
  if (floor >= 6 && roll < 0.4) {
    pool = ALL_EQUIPMENT.filter(e => e.rarity === 'Epic');
  } else if (roll < 0.75) {
    pool = ALL_EQUIPMENT.filter(e => e.rarity === 'Rare');
  } else {
    pool = ALL_EQUIPMENT.filter(e => e.rarity === 'Common');
  }
  const item = pool[Math.floor(Math.random() * pool.length)];
  return item ? { ...item } : null;
}
