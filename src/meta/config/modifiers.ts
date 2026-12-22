// Базовые значения боевых модификаторов (без бустеров/навыков/командиров).
// Используются логикой сборки запроса на бой и нормализацией в battleBridge.

import type { BattleModifiers } from '../types.ts';

/** Множитель критического урона по умолчанию (навык «Везунчик», x1.35). */
export const DEFAULT_CRIT_MULTIPLIER = 1.35;

/** Все наценки выключены: множители 1, проценты/шансы/щит 0. */
export const DEFAULT_BATTLE_MODIFIERS: Readonly<BattleModifiers> = {
  hpMultiplier: 1,
  damageMultiplier: 1,
  fuelMultiplier: 1,
  aimLengthMultiplier: 1,
  goldenSkin: false,

  firstShotDamageMultiplier: 1,
  autoRepairPercent: 0,

  explosionDamageMultiplier: 1,
  incomingDamageMultiplier: 1,
  barrelBlastRadiusMultiplier: 1,
  barrelKnockbackMultiplier: 1,
  critChance: 0,
  critMultiplier: DEFAULT_CRIT_MULTIPLIER,

  barrelProximityDamageMultiplier: 1,
  playerWindFactor: 1,
  crateDropDistanceMultiplier: 1,
  suddenDeathShieldHp: 0,
};

/** Возвращает новый объект базовых боевых модификаторов (без общей ссылки). */
export function createBaseBattleModifiers(): BattleModifiers {
  return { ...DEFAULT_BATTLE_MODIFIERS };
}
