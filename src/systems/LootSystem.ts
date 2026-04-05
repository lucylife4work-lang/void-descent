// Placeholder — will be implemented in a later phase
export class LootSystem {
  rollGold(floor: number): number {
    return 1 + Math.floor(Math.random() * 10) + floor * 2;
  }

  rollExp(floor: number): number {
    return 8 + floor * 5 + Math.floor(Math.random() * 5);
  }
}
