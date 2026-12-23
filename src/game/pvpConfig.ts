// Конфигурация локального PvP-режима (Дуэль 1v1 / Hotseat, pvp_1_1.md).
// Чистые типы, значения по умолчанию и хелперы без Phaser/DOM.

import { TANK_IDS } from '../meta/types.ts';
import type { TankId } from '../meta/types.ts';

export type PvpTerrainPreset = 'hills' | 'canyon' | 'platforms' | 'caverns';

export interface PvpModifiers {
  /** «Двойная броня»: максимальное HP обеих сторон × doubleHpMultiplier (конфликтует с oneHpMode). */
  double_hp: boolean;
  stormWind: boolean;
  fastSuddenDeath: boolean;
  superKnockback: boolean;
  oneHpMode: boolean;
  crateRain: boolean;
}

export interface PvpCrateFilter {
  medkit: boolean;
  weapon: boolean;
  utility: boolean;
  mimicTrap: boolean;
}

export interface PvpMatchConfig {
  mode: 'local_pvp';
  player1UnitId: string;
  player2UnitId: string;
  biomeId: string;
  terrainPreset: PvpTerrainPreset;
  bestOf: 1 | 3 | 5;
  turnTimerSec: 0 | 20 | 30; // 0 = без таймера
  fairPlayStats: boolean;
  modifiers: PvpModifiers;
  crateFilter: PvpCrateFilter;
  // Текущий счёт серии (передаётся между раундами Bo3/Bo5)
  seriesScore: { p1: number; p2: number };
}

export const PVP_MODES = ['local_pvp'] as const;

/** Все пресеты ландшафта с подписями для UI (ru/en, локализация в месте показа). */
export const PVP_TERRAIN_PRESETS = [
  { id: 'hills', ru: 'Холмы', en: 'Hills' },
  { id: 'canyon', ru: 'Каньон', en: 'Canyon' },
  { id: 'platforms', ru: 'Платформы', en: 'Platforms' },
  { id: 'caverns', ru: 'Пещеры', en: 'Caverns' },
] as const satisfies readonly { id: PvpTerrainPreset; ru: string; en: string }[];

/** Допустимые форматы серии (Bo1 / Bo3 / Bo5). */
export const PVP_BEST_OF_OPTIONS = [1, 3, 5] as const;

/** Допустимые значения таймера хода (0 — без таймера). */
export const PVP_TURN_TIMER_OPTIONS = [0, 20, 30] as const;

/** Все танки открыты в локальном PvP. */
export const PVP_TANK_IDS: readonly TankId[] = TANK_IDS;

/** Ключи фильтра дропа коробок в порядке UI. */
export const PVP_CRATE_FILTER_KEYS = ['medkit', 'weapon', 'utility', 'mimicTrap'] as const;

/** Ключи модификаторов боя в порядке UI/подсчёта. */
export const PVP_MODIFIER_KEYS = [
  'double_hp',
  'stormWind',
  'fastSuddenDeath',
  'superKnockback',
  'oneHpMode',
  'crateRain',
] as const;

/** Взаимоисключающие пары модификаторов: при включении одного второй выключается. */
export const PVP_EXCLUSIVE_MODIFIER_PAIRS: readonly (readonly [
  keyof PvpModifiers,
  keyof PvpModifiers,
])[] = [['double_hp', 'oneHpMode']];

export const PVP_DEFAULT_MODIFIERS: Readonly<PvpModifiers> = {
  double_hp: false,
  stormWind: false,
  fastSuddenDeath: false,
  superKnockback: false,
  oneHpMode: false,
  crateRain: false,
};

export const PVP_DEFAULT_CRATE_FILTER: Readonly<PvpCrateFilter> = {
  medkit: true,
  weapon: true,
  utility: true,
  mimicTrap: false,
};

export const PVP_DEFAULT_BIOME_ID = 'desert_canyon';
export const PVP_DEFAULT_TERRAIN_PRESET: PvpTerrainPreset = 'hills';

/** Акценты PvP-игроков (CSS и Phaser-числа). */
export const PVP_COLORS = {
  p1Css: '#3b82f6',
  p2Css: '#ef4444',
  p1: 0x3b82f6,
  p2: 0xef4444,
} as const;

/** Числовые параметры PvP-модификаторов и правил матча. */
export const PVP_TUNING = {
  superKnockbackMultiplier: 2.5,
  doubleHpMultiplier: 2,
  fastSuddenDeathTurn: 3,
  fastSuddenDeathRisePxPerTurn: 18,
  fastSuddenDeathMaxRisePx: 220,
  stormWindMin: -10,
  stormWindMax: 10,
  crateRainPerTurn: 2,
  mimicTrapChance: 0.25,
  mimicTrapDelayMs: 320,
  oneHp: 1,
  turnBannerMs: 1100,
  barrelMin: 3,
  barrelMax: 5,
  spawnHeightDiffMaxRatio: 0.15,
  spawnPlatformWidthPx: 70,
  /** Символический бонус монет за завершённый PvP-матч (не влияет на кампанию). */
  matchCoinsReward: 30,
} as const;

export function isPvpTerrainPreset(value: unknown): value is PvpTerrainPreset {
  return (
    value === 'hills' ||
    value === 'canyon' ||
    value === 'platforms' ||
    value === 'caverns'
  );
}

export function isPvpTankId(value: unknown): value is TankId {
  return typeof value === 'string' && (TANK_IDS as readonly string[]).includes(value);
}

export function createDefaultPvpModifiers(): PvpModifiers {
  return { ...PVP_DEFAULT_MODIFIERS };
}

/**
 * Нормализует флаги модификаторов из сырого объекта (мост/сохранение/UI):
 * - читает только известные ключи и считает включённым только строгое `true`;
 * - отбрасывает неизвестные/устаревшие поля старого конфига;
 * - конфликт double_hp ↔ oneHpMode разрешает в пользу oneHpMode (double_hp → false).
 */
export function normalizePvpModifiers(
  raw: Partial<PvpModifiers> | null | undefined,
): PvpModifiers {
  const source = typeof raw === 'object' && raw !== null ? raw : {};
  const oneHpMode = source.oneHpMode === true;
  return {
    double_hp: !oneHpMode && source.double_hp === true,
    stormWind: source.stormWind === true,
    fastSuddenDeath: source.fastSuddenDeath === true,
    superKnockback: source.superKnockback === true,
    oneHpMode,
    crateRain: source.crateRain === true,
  };
}

/**
 * Переключает флаг модификатора (мутация для UI) и при включении выключает
 * взаимоисключающую пару (`double_hp` ↔ `oneHpMode`). При выключении парный флаг
 * не трогается; неизвестный ключ игнорируется.
 */
export function setPvpModifier(
  modifiers: PvpModifiers,
  key: keyof PvpModifiers,
  enabled: boolean,
): void {
  if (!(PVP_MODIFIER_KEYS as readonly string[]).includes(key)) return;
  const next = enabled === true;
  modifiers[key] = next;
  if (!next) return;
  for (const [a, b] of PVP_EXCLUSIVE_MODIFIER_PAIRS) {
    if (key === a) modifiers[b] = false;
    else if (key === b) modifiers[a] = false;
  }
}

/**
 * Итоговый максимум HP стороны в PvP с учётом модификаторов:
 * oneHpMode → PVP_TUNING.oneHp (приоритет над double_hp), double_hp → база ×
 * PVP_TUNING.doubleHpMultiplier, иначе база. Всегда целое ≥ 1.
 */
export function resolvePvpMaxHp(
  baseMaxHp: number,
  modifiers: Readonly<PvpModifiers>,
): number {
  const flags = modifiers ?? PVP_DEFAULT_MODIFIERS;
  if (flags.oneHpMode === true) return PVP_TUNING.oneHp;
  const base = Number.isFinite(baseMaxHp) ? baseMaxHp : 1;
  if (flags.double_hp === true) {
    return Math.max(1, Math.round(base * PVP_TUNING.doubleHpMultiplier));
  }
  return Math.max(1, Math.round(base));
}

export function createDefaultPvpCrateFilter(): PvpCrateFilter {
  return { ...PVP_DEFAULT_CRATE_FILTER };
}

export function createDefaultPvpConfig(
  overrides: Partial<Omit<PvpMatchConfig, 'mode' | 'modifiers' | 'crateFilter' | 'seriesScore'>> & {
    modifiers?: Partial<PvpModifiers>;
    crateFilter?: Partial<PvpCrateFilter>;
    seriesScore?: Partial<{ p1: number; p2: number }>;
  } = {},
): PvpMatchConfig {
  const p1 = isPvpTankId(overrides.player1UnitId) ? overrides.player1UnitId : 'avanguard';
  const p2 = isPvpTankId(overrides.player2UnitId) ? overrides.player2UnitId : 'inferno';
  return {
    mode: 'local_pvp',
    player1UnitId: p1,
    player2UnitId: p2,
    biomeId: overrides.biomeId || PVP_DEFAULT_BIOME_ID,
    terrainPreset: isPvpTerrainPreset(overrides.terrainPreset)
      ? overrides.terrainPreset
      : PVP_DEFAULT_TERRAIN_PRESET,
    bestOf: overrides.bestOf === 3 || overrides.bestOf === 5 ? overrides.bestOf : 1,
    turnTimerSec:
      overrides.turnTimerSec === 20 || overrides.turnTimerSec === 30
        ? overrides.turnTimerSec
        : 0,
    fairPlayStats: overrides.fairPlayStats !== false,
    modifiers: normalizePvpModifiers(overrides.modifiers),
    crateFilter: { ...PVP_DEFAULT_CRATE_FILTER, ...(overrides.crateFilter ?? {}) },
    seriesScore: {
      p1: Math.max(0, Math.floor(Number(overrides.seriesScore?.p1) || 0)),
      p2: Math.max(0, Math.floor(Number(overrides.seriesScore?.p2) || 0)),
    },
  };
}

/** Глубокая копия конфига (без общих ссылок на вложенные объекты). */
export function clonePvpConfig(config: PvpMatchConfig): PvpMatchConfig {
  return {
    ...config,
    modifiers: { ...config.modifiers },
    crateFilter: { ...config.crateFilter },
    seriesScore: { ...config.seriesScore },
  };
}

/** Приводит произвольный объект из моста/сохранения к валидному PvpMatchConfig. */
export function normalizePvpConfig(raw: Partial<PvpMatchConfig> | null | undefined): PvpMatchConfig {
  const source = raw ?? {};
  const crateFilter: Partial<PvpCrateFilter> = source.crateFilter ?? {};
  return createDefaultPvpConfig({
    player1UnitId: source.player1UnitId,
    player2UnitId: source.player2UnitId,
    biomeId: source.biomeId,
    terrainPreset: source.terrainPreset,
    bestOf: source.bestOf,
    turnTimerSec: source.turnTimerSec,
    fairPlayStats: source.fairPlayStats,
    modifiers: normalizePvpModifiers(source.modifiers),
    crateFilter: {
      medkit: crateFilter.medkit !== false,
      weapon: crateFilter.weapon !== false,
      utility: crateFilter.utility !== false,
      mimicTrap: crateFilter.mimicTrap === true,
    },
    seriesScore: source.seriesScore,
  });
}

/** Сколько побед нужно для победы в серии: Bo1 → 1, Bo3 → 2, Bo5 → 3. */
export function getPvpWinsNeeded(bestOf: 1 | 3 | 5): number {
  return (bestOf + 1) / 2;
}

/** Завершена ли серия при текущем счёте. */
export function isPvpSeriesComplete(
  bestOf: 1 | 3 | 5,
  score: Readonly<{ p1: number; p2: number }>,
): boolean {
  const needed = getPvpWinsNeeded(bestOf);
  return score.p1 >= needed || score.p2 >= needed;
}

/** Победитель серии или null, если серия ещё идёт. */
export function getPvpSeriesWinner(
  bestOf: 1 | 3 | 5,
  score: Readonly<{ p1: number; p2: number }>,
): 1 | 2 | null {
  const needed = getPvpWinsNeeded(bestOf);
  if (score.p1 >= needed && score.p1 > score.p2) return 1;
  if (score.p2 >= needed && score.p2 > score.p1) return 2;
  return null;
}

/** Число включённых модификаторов боя (для бейджа на кнопке настроек); учитывает взаимоисключение. */
export function countActivePvpModifiers(modifiers: Readonly<PvpModifiers>): number {
  const normalized = normalizePvpModifiers(modifiers);
  let count = 0;
  for (const key of PVP_MODIFIER_KEYS) {
    if (normalized[key]) count += 1;
  }
  return count;
}

/** Разрешено ли хотя бы одно обычное содержимое ящиков (medkit/weapon/utility). */
export function hasAnyPvpCrateKind(filter: Readonly<PvpCrateFilter>): boolean {
  return filter.medkit || filter.weapon || filter.utility;
}

/** Разрешён ли вообще дроп ящиков в этом бою. */
export function hasAnyPvpCrateDrop(filter: Readonly<PvpCrateFilter>): boolean {
  return hasAnyPvpCrateKind(filter) || filter.mimicTrap;
}
