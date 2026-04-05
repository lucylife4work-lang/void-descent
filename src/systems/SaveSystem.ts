import { Equipment } from './EquipmentSystem';

const SAVE_KEY = 'void-descent-save';

export interface SaveData {
  floor: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  baseCrit: number;
  gold: number;
  level: number;
  exp: number;
  kills: number;
  elapsed: number; // ms played
  equipped: {
    weapon: Equipment | null;
    armor: Equipment | null;
    accessory: Equipment | null;
  };
  inventory: Equipment[];
}

export function hasSave(): boolean {
  return localStorage.getItem(SAVE_KEY) !== null;
}

export function loadSave(): SaveData | null {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SaveData;
  } catch {
    return null;
  }
}

export function writeSave(data: SaveData): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

export function clearSave(): void {
  localStorage.removeItem(SAVE_KEY);
}
