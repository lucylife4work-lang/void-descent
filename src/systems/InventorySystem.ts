// Placeholder — will be implemented in a later phase
export interface Equipment {
  name: string;
  type: 'weapon' | 'armor';
  bonus: number;
}

export class InventorySystem {
  weapon: Equipment | null = null;
  armor: Equipment | null = null;

  getAtkBonus(): number {
    return this.weapon?.bonus ?? 0;
  }

  getDefBonus(): number {
    return this.armor?.bonus ?? 0;
  }
}
