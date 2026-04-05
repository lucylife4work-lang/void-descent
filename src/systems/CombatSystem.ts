export interface CombatResult {
  damage: number;
  isCrit: boolean;
  lifestealHeal: number;
  reflectDamage: number;
}

export class CombatSystem {
  /**
   * Calculate damage with crit, lifesteal, reflect support.
   * @param atk attacker's attack
   * @param def defender's defense
   * @param critChance 0-1 chance of critical hit
   * @param lifesteal 0-1 fraction of damage to heal
   * @param reflect 0-1 fraction of damage reflected back to attacker (defender's stat)
   */
  calculateDamage(
    atk: number,
    def: number,
    critChance = 0,
    lifesteal = 0,
    reflect = 0,
  ): CombatResult {
    const base = Math.max(1, atk - def);
    const variance = Math.floor(Math.random() * 5) - 2; // -2 to +2
    let damage = Math.max(1, base + variance);

    const isCrit = Math.random() < critChance;
    if (isCrit) {
      damage = Math.floor(damage * 2);
    }

    const lifestealHeal = lifesteal > 0 ? Math.floor(damage * lifesteal) : 0;
    const reflectDamage = reflect > 0 ? Math.floor(damage * reflect) : 0;

    return { damage, isCrit, lifestealHeal, reflectDamage };
  }

  /** Simple damage calc (legacy compat for enemy attacks) */
  simpleDamage(atk: number, def: number): number {
    const base = Math.max(1, atk - def);
    const variance = Math.floor(Math.random() * 5) - 2;
    return Math.max(1, base + variance);
  }
}
