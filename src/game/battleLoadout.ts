// Единый расчётный модуль боя TopTanks (ТЗ C.1): собирает BattleLoadout из
// GameProgress — танк, итоговые статы, ростер оружия с уровнями, активные бустеры,
// навыки и командира. Чистый TS без Phaser/DOM; импорты с `.ts` для node --test.

import { WEAPON_FX } from './constants.ts';
import { getBattleWeaponConfig } from './configs/weapons.ts';
import type { WeaponConfig } from './configs/types.ts';
import { getBoosterDef } from '../meta/config/boosters.ts';
import type { BoosterDef } from '../meta/config/boosters.ts';
import { getCaptainDef } from '../meta/config/captains.ts';
import { CAMPAIGN_TOTAL_LEVELS } from '../meta/config/progression.ts';
import { getTankConfig } from '../meta/config/tanks.ts';
import type { TankConfig } from '../meta/config/tanks.ts';
import { getMetaWeapon } from '../meta/config/weapons.ts';
import {
  applyLoadoutModifiers,
  getCoinRewardMultiplier,
  getSkillLevel,
} from '../meta/logic/loadout.ts';
import {
  calculateTankStats,
  getBattleModifiers,
  getWeaponLevel,
} from '../meta/logic/progression.ts';
import { getEquippedBoosterIds, isHangarWeaponUnlocked } from '../meta/logic/selectors.ts';
import { getSelectedSkinId, isSkinUnlocked } from '../meta/logic/skins.ts';
import type {
  BattleModifiers,
  BoosterId,
  CaptainId,
  GameProgress,
  SkillId,
  SkinId,
  TankId,
} from '../meta/types.ts';
import { SKILL_IDS, TANK_IDS } from '../meta/types.ts';

/** Танк по умолчанию, если выбранный в сохранении недоступен. */
export const FALLBACK_TANK_ID = 'avanguard';
/** Оружие по умолчанию, если выбранное недоступно/не принадлежит танку. */
export const FALLBACK_WEAPON_ID = 'bazooka';
/** Базовая длина линии траектории прицела (в опорных шагах предпросмотра). */
export const BASE_AIM_TRAJECTORY_LENGTH = WEAPON_FX.previewSteps;
/** Видимая доля полёта в линии прицела: базовая и ограниченная бустерами/навыками. */
export function computeAimPreviewFraction(aimLengthMultiplier: number): number {
  const safeMultiplier = Math.max(
    1,
    Number.isFinite(aimLengthMultiplier) ? aimLengthMultiplier : 1,
  );
  const fraction = Math.min(
    WEAPON_FX.previewMaxFraction,
    WEAPON_FX.previewBaseFraction * safeMultiplier,
  );
  return Math.round(Math.max(WEAPON_FX.previewBaseFraction, fraction) * 1e4) / 1e4;
}
/** Множитель критического урона по умолчанию (навык «Везунчик», ×1.35). */
export const DEFAULT_CRIT_MULTIPLIER_VALUE = 1.35;

/** Иконки бустеров (ключи ui/meta/icons: booster-armor и т.д.). */
export const BOOSTER_ICON_NAMES: Readonly<Record<BoosterId, string>> = {
  armor_plate: 'booster-armor',
  double_tank: 'booster-fuel',
  laser_ballistics: 'booster-aim',
  super_charge: 'booster-charge',
  repair_kit: 'booster-repair',
};

export interface LoadoutWeapon {
  /** Мета-id оружия (ключ weaponLevels / миссий / аналитики). */
  id: string;
  /** id боевого WeaponConfig в configs/weapons.ts. */
  battleId: string;
  name: string;
  /** Ключ иконки из META_WEAPONS (bazooka, ice, fire, ...). */
  icon: string;
  /** Слот 0..5 в ростере танка (5-я пушка — индекс 4, 6-я — 5). */
  slot: number;
  /** Уровень прокачки 0..5. */
  level: number;
  unlocked: boolean;
  /** Нужно звёзд для открытия слота (2/3) или null для базовых слотов. */
  unlockStars: number | null;
  baseDamage: number;
  baseRadius: number;
  /** Множители от уровня прокачки относительно базы META_WEAPONS. */
  damageMultiplier: number;
  radiusMultiplier: number;
  battleConfig: WeaponConfig;
}

export interface ActiveBooster {
  id: BoosterId;
  title: string;
  description: string;
  icon: string;
  hpMultiplier?: number;
  fuelMultiplier?: number;
  aimLengthMultiplier?: number;
  firstShotDamageMultiplier?: number;
  autoRepairPercent?: number;
}

export interface BattleLoadoutStats {
  /** HP танка (уровень + звёзды + мастерство) до «Бронепластины». */
  baseMaxHp: number;
  /** Итоговый maxHp: база танка + апгрейд + звёзды + мастерство + «Бронепластина» (+20%). */
  maxHp: number;
  /** Эффективный запас HP с учётом брони «Механика»: maxHp / incomingDamageMultiplier. */
  effectiveMaxHp: number;
  /** Множитель урона танка (уровень + звёзды + мастерство), без «Инженера». */
  tankDamageMultiplier: number;
  /** ТЗ C.1: урон = база танка + апгрейд + «Инженер» + мастерство. */
  damageMultiplier: number;
  /** «Инженер» отдельно — для цепных взрывов бочек/ящиков. */
  explosionDamageMultiplier: number;
  /** Итоговый запас топлива на ход (включая «Двойной бак» +40%). */
  maxFuelPerTurn: number;
  baseAimTrajectoryLength: number;
  aimLengthMultiplier: number;
  /** Итоговая опорная длина линии траектории прицела (шаги предпросмотра). */
  aimTrajectoryLength: number;
  /** Доля полной траектории, видимая в пунктире прицела (0.3…0.45). */
  aimPreviewFraction: number;
  /** «Везунчик»: шанс крита 0..1. */
  critChance: number;
  critMultiplier: number;
  /** «Механик»: броня — множитель входящего урона (< 1 снижает урон). */
  incomingDamageMultiplier: number;
  playerWindFactor: number;
  crateDropDistanceMultiplier: number;
  suddenDeathShieldHp: number;
  barrelProximityDamageMultiplier: number;
  barrelBlastRadiusMultiplier: number;
  barrelKnockbackMultiplier: number;
  firstShotDamageMultiplier: number;
  autoRepairPercent: number;
  goldenSkin: boolean;
}

export interface BattleLoadoutCaptain {
  id: CaptainId;
  title: string;
  description: string;
  effect: Readonly<{
    barrelProximityDamageMultiplier?: number;
    playerWindFactor?: number;
    crateDropDistanceMultiplier?: number;
    suddenDeathShieldHp?: number;
  }>;
}

export interface BattleLoadout {
  campaignLevel: number;
  tankId: TankId;
  tankName: string;
  tankTitle: string;
  /** Вариант спрайта корпуса/башни/ствола в SpriteFactory (5 танков). */
  tankSpriteVariant: TankId;
  /** Выбранный скин танка для боя (Спринт L1). */
  tankSkinId: SkinId;
  tankConfig: TankConfig;
  stats: BattleLoadoutStats;
  modifiers: BattleModifiers;
  /** Полный ростер танка: 6 пушек в порядке TANK_CONFIGS.weaponIds (с флагом unlocked). */
  weapons: readonly LoadoutWeapon[];
  /** Только открытые пушки (4 / 5 / 6 по звёздам) — для селектора боя. */
  unlockedWeapons: readonly LoadoutWeapon[];
  startingWeaponId: string;
  startingWeapon: LoadoutWeapon;
  activeBoosters: readonly ActiveBooster[];
  activeCaptainId: CaptainId | null;
  captain: BattleLoadoutCaptain | null;
  skills: Readonly<Record<SkillId, number>>;
  /** Навык «Мародёр»: множитель монет за бой (1 + 10% за уровень). */
  coinRewardMultiplier: number;
}

export interface BuildBattleLoadoutOptions {
  campaignLevel?: number;
  /** Явный танк (например, уже разрешённый tankId из BattleStartRequest). */
  tankId?: string;
  /** Явное стартовое оружие (meta id из BattleStartRequest). */
  weaponId?: string;
  /** Явный список активных бустеров (снимок запроса до списания). */
  activeBoosterIds?: readonly string[];
  /** Готовые модификаторы запроса (battleBridge передаёт нормализованный снимок). */
  modifiers?: BattleModifiers;
  /** Явный скин танка (используется, если он открыт; иначе выбранный из прогресса). */
  skinId?: SkinId;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function positiveOr(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function normalizeCampaignLevel(value: number): number {
  const floored = Math.floor(finiteOr(value, 1));
  return clamp(floored, 1, CAMPAIGN_TOTAL_LEVELS);
}

function resolveTankId(progress: GameProgress, override: string | undefined): TankId {
  if (override) {
    const config = getTankConfig(override);
    if (config && Object.hasOwn(progress.tanks, override)) {
      return config.id as TankId;
    }
  }
  const selected = progress.selectedTankId;
  const selectedConfig = getTankConfig(selected);
  const selectedTank = Object.hasOwn(progress.tanks, selected) ? progress.tanks[selected] : undefined;
  if (selectedConfig && selectedTank?.unlocked) {
    return selectedConfig.id as TankId;
  }
  const fallbackConfig = getTankConfig(FALLBACK_TANK_ID);
  if (fallbackConfig) {
    return fallbackConfig.id as TankId;
  }
  return TANK_IDS[0];
}

function resolveStartingWeaponId(
  tankConfig: TankConfig,
  progress: GameProgress,
  override: string | undefined,
): string {
  const unlockedIds = tankConfig.weaponIds.filter((weaponId) =>
    isHangarWeaponUnlocked(tankConfig.id, weaponId, progress),
  );
  for (const candidate of [override, progress.selectedWeaponId]) {
    if (candidate && unlockedIds.includes(candidate)) {
      return candidate;
    }
  }
  return unlockedIds[0] ?? FALLBACK_WEAPON_ID;
}

function resolveActiveBoosters(
  progress: GameProgress,
  explicitIds: readonly string[] | undefined,
): ActiveBooster[] {
  const rawIds = explicitIds ?? progress.meta.equippedBoosters;
  const seen = new Set<string>();
  const boosters: ActiveBooster[] = [];
  for (const boosterId of rawIds) {
    if (seen.has(boosterId)) continue;
    seen.add(boosterId);
    const def = getBoosterDef(boosterId);
    if (!def) continue;
    if (!explicitIds) {
      const count = progress.meta.boostersInventory[boosterId] ?? 0;
      if (!Number.isFinite(count) || Math.floor(count) <= 0) continue;
    }
    boosters.push(toActiveBooster(def));
  }
  return boosters;
}

function toActiveBooster(def: BoosterDef): ActiveBooster {
  const booster: ActiveBooster = {
    id: def.id,
    title: def.title,
    description: def.description,
    icon: BOOSTER_ICON_NAMES[def.id],
  };
  if (def.hpMultiplier !== undefined) booster.hpMultiplier = def.hpMultiplier;
  if (def.fuelMultiplier !== undefined) booster.fuelMultiplier = def.fuelMultiplier;
  if (def.aimLengthMultiplier !== undefined) booster.aimLengthMultiplier = def.aimLengthMultiplier;
  if (def.firstShotDamageMultiplier !== undefined) {
    booster.firstShotDamageMultiplier = def.firstShotDamageMultiplier;
  }
  if (def.autoRepairPercent !== undefined) booster.autoRepairPercent = def.autoRepairPercent;
  return booster;
}

function buildWeaponRoster(
  tankConfig: TankConfig,
  progress: GameProgress,
): LoadoutWeapon[] {
  return tankConfig.weaponIds.map((weaponId, slot) => {
    const meta = getMetaWeapon(weaponId);
    const level = getWeaponLevel(tankConfig.id, weaponId, progress);
    const baseDamage = meta?.baseDamage ?? 0;
    const baseRadius = meta?.baseRadius ?? 0;
    const damageMultiplier =
      meta && baseDamage > 0
        ? roundTo(1 + (meta.damagePerLevel * level) / baseDamage, 4)
        : 1;
    const radiusMultiplier =
      meta && baseRadius > 0
        ? roundTo(1 + (meta.radiusPerLevel * level) / baseRadius, 4)
        : 1;
    const battleConfig =
      getBattleWeaponConfig(weaponId) ?? getBattleWeaponConfig(FALLBACK_WEAPON_ID);
    if (!battleConfig) {
      throw new Error(`Не найден боевой конфиг оружия "${weaponId}" (configs/weapons.ts).`);
    }
    const unlockStars =
      slot >= 4 ? tankConfig.weaponUnlockStars[slot - 4] ?? null : null;
    return {
      id: weaponId,
      battleId: battleConfig.id,
      name: meta?.name ?? battleConfig.name,
      icon: meta?.icon ?? weaponId,
      slot,
      level,
      unlocked: isHangarWeaponUnlocked(tankConfig.id, weaponId, progress),
      unlockStars,
      baseDamage,
      baseRadius,
      damageMultiplier,
      radiusMultiplier,
      battleConfig,
    };
  });
}

/**
 * Собирает единый BattleLoadout для боя из прогресса (снимка сохранения).
 * Вход не мутируется; все итоговые числа уже сведены в stats.
 */
export function buildBattleLoadout(
  progress: GameProgress,
  options: BuildBattleLoadoutOptions = {},
): BattleLoadout {
  const campaignLevel = normalizeCampaignLevel(
    options.campaignLevel ?? progress.currentCampaignLevel,
  );
  const tankId = resolveTankId(progress, options.tankId);
  const tankConfig = getTankConfig(tankId);
  if (!tankConfig) {
    throw new Error(`Не найден конфиг танка "${tankId}" (meta/config/tanks.ts).`);
  }

  // Модификаторы базового танка считаем для выбранного (fallback) танка.
  const progressForTank: GameProgress =
    tankId === progress.selectedTankId
      ? progress
      : { ...progress, selectedTankId: tankId };
  const tankBaseModifiers = getBattleModifiers(progressForTank);
  const derivedModifiers = applyLoadoutModifiers(tankBaseModifiers, progressForTank);
  const modifiers: BattleModifiers = options.modifiers
    ? { ...options.modifiers }
    : derivedModifiers;

  const tankStats = calculateTankStats(tankId, progressForTank);
  const baseMaxHp = tankStats.hp > 0 ? tankStats.hp : tankConfig.baseStats.hp;
  const baseMaxFuel = tankStats.fuel > 0 ? tankStats.fuel : tankConfig.baseStats.fuel;
  const baseDamageStat = tankStats.damage > 0 ? tankStats.damage : tankConfig.baseStats.damage;

  const tankDamageMultiplier = roundTo(
    positiveOr(
      modifiers.damageMultiplier,
      baseDamageStat / Math.max(1, tankConfig.baseStats.damage),
    ),
    4,
  );
  const explosionDamageMultiplier = positiveOr(modifiers.explosionDamageMultiplier, 1);
  const damageMultiplier = roundTo(tankDamageMultiplier * explosionDamageMultiplier, 4);

  // «Бронепластина» / «Двойной бак» уже входят в итоговые модификаторы.
  const hpBoost = clamp(
    positiveOr(modifiers.hpMultiplier, 1) / Math.max(0.0001, positiveOr(tankBaseModifiers.hpMultiplier, 1)),
    0.01,
    100,
  );
  const fuelBoost = clamp(
    positiveOr(modifiers.fuelMultiplier, 1) /
      Math.max(0.0001, positiveOr(tankBaseModifiers.fuelMultiplier, 1)),
    0.01,
    100,
  );
  const maxHp = roundTo(baseMaxHp * hpBoost, 2);
  const maxFuelPerTurn = roundTo(baseMaxFuel * fuelBoost, 2);
  const incomingDamageMultiplier = positiveOr(modifiers.incomingDamageMultiplier, 1);
  const effectiveMaxHp = roundTo(maxHp / incomingDamageMultiplier, 2);

  const aimLengthMultiplier = Math.max(1, positiveOr(modifiers.aimLengthMultiplier, 1));
  const aimTrajectoryLength = roundTo(BASE_AIM_TRAJECTORY_LENGTH * aimLengthMultiplier, 2);
  const aimPreviewFraction = computeAimPreviewFraction(aimLengthMultiplier);
  const critChance = clamp(finiteOr(modifiers.critChance, 0), 0, 1);
  const critMultiplier = positiveOr(modifiers.critMultiplier, DEFAULT_CRIT_MULTIPLIER_VALUE);

  const stats: BattleLoadoutStats = {
    baseMaxHp,
    maxHp,
    effectiveMaxHp,
    tankDamageMultiplier,
    damageMultiplier,
    explosionDamageMultiplier,
    maxFuelPerTurn,
    baseAimTrajectoryLength: BASE_AIM_TRAJECTORY_LENGTH,
    aimLengthMultiplier,
    aimTrajectoryLength,
    aimPreviewFraction,
    critChance,
    critMultiplier,
    incomingDamageMultiplier,
    playerWindFactor: positiveOr(modifiers.playerWindFactor, 1),
    crateDropDistanceMultiplier: positiveOr(modifiers.crateDropDistanceMultiplier, 1),
    suddenDeathShieldHp: Math.max(0, Math.round(finiteOr(modifiers.suddenDeathShieldHp, 0))),
    barrelProximityDamageMultiplier: positiveOr(modifiers.barrelProximityDamageMultiplier, 1),
    barrelBlastRadiusMultiplier: positiveOr(modifiers.barrelBlastRadiusMultiplier, 1),
    barrelKnockbackMultiplier: positiveOr(modifiers.barrelKnockbackMultiplier, 1),
    firstShotDamageMultiplier: positiveOr(modifiers.firstShotDamageMultiplier, 1),
    autoRepairPercent: clamp(finiteOr(modifiers.autoRepairPercent, 0), 0, 1),
    goldenSkin: modifiers.goldenSkin === true,
  };

  const weapons = buildWeaponRoster(tankConfig, progressForTank);
  const unlockedWeapons = weapons.filter((weapon) => weapon.unlocked);
  const startingWeaponId = resolveStartingWeaponId(tankConfig, progressForTank, options.weaponId);
  const startingWeapon =
    unlockedWeapons.find((weapon) => weapon.id === startingWeaponId) ??
    unlockedWeapons[0] ??
    weapons[0];
  if (!startingWeapon) {
    throw new Error(`Пустой ростер оружия танка "${tankId}" (meta/config/tanks.ts).`);
  }

  const activeBoosters = resolveActiveBoosters(progress, options.activeBoosterIds);
  const tankSkinId: SkinId =
    options.skinId && isSkinUnlocked(progressForTank, tankId, options.skinId)
      ? options.skinId
      : getSelectedSkinId(progressForTank, tankId);

  const skills = {} as Record<SkillId, number>;
  for (const skillId of SKILL_IDS) {
    skills[skillId] = getSkillLevel(progressForTank, skillId);
  }

  const rawCaptainId = progress.meta.activeCaptainId;
  const captainDef =
    typeof rawCaptainId === 'string' && progress.meta.unlockedCaptains.includes(rawCaptainId)
      ? getCaptainDef(rawCaptainId)
      : undefined;
  const captain: BattleLoadoutCaptain | null = captainDef
    ? {
        id: captainDef.id,
        title: captainDef.title,
        description: captainDef.description,
        effect: { ...captainDef.effect },
      }
    : null;

  return {
    campaignLevel,
    tankId: tankConfig.id as TankId,
    tankName: tankConfig.name,
    tankTitle: tankConfig.title,
    tankSpriteVariant: tankConfig.id as TankId,
    tankSkinId,
    tankConfig,
    stats,
    modifiers,
    weapons,
    unlockedWeapons,
    startingWeaponId: startingWeapon.id,
    startingWeapon,
    activeBoosters,
    activeCaptainId: captain?.id ?? null,
    captain,
    skills,
    coinRewardMultiplier: getCoinRewardMultiplier(progressForTank),
  };
}
