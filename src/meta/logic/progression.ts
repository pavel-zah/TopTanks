// Чистая логика прогрессии мета-игры: статы и апгрейды танков, покупка танков,
// звёзды из карточек, мастерство оружия, мощь, XP/уровни, награды шкалы прогресса,
// достижения, лига и боевые модификаторы. Без Phaser/DOM; вход не мутируется.

import { tr } from '../../i18n.ts';
import {
  ACHIEVEMENT_DEFS,
  DEFAULT_BATTLE_MODIFIERS,
  LEAGUE_BOTS,
  LEAGUES,
  MASTERY_BONUSES,
  MAX_TANK_STARS,
  META_WEAPON_MAX_LEVEL,
  PLAYER_PROGRESS_REWARDS,
  TANK_CONFIGS,
  TIER_2_UNLOCK_PLAYER_LEVEL,
  WIN_STREAK_MULTIPLIERS,
  getAchievementDef,
  getLeagueScore,
  getProgressReward,
  getStarStatMultiplier,
  getTankConfig,
  getTankUpgradeCost,
  getWeaponUpgradeCost as getWeaponUpgradeCostByLevel,
  xpForPlayerLevel,
} from '../config/index.ts';
import type { LeagueId } from '../config/economy.ts';
import type { MasteryBonus } from '../config/progression.ts';
import { TANK_HP_SCALE } from '../config/balance.ts';
import { applyChestLoot, generateChestLoot } from './rewards.ts';
import type {
  AchievementProgress,
  BattleModifiers,
  GameProgress,
  TankProgress,
} from '../types.ts';

export { ACHIEVEMENT_DEFS, getAchievementDef };
export type { AchievementDef } from '../config/achievements.ts';
export type { LeagueId };

/** Количество слотов оружия у каждого танка (6 пушек из контракта §4.2). */
const WEAPON_SLOTS_PER_TANK = 6;
/** Максимум очков мастерства: 6 пушек × 5 уровней = 30. */
export const MAX_MASTERY_UPGRADES = WEAPON_SLOTS_PER_TANK * META_WEAPON_MAX_LEVEL;

/** Веса статов для рейтинга мощи (мощь = powerBase + взвешенный прирост от базы).
 *  HP делится на TANK_HP_SCALE, чтобы «большие цифры» не раздували рейтинг и лиги. */
const POWER_WEIGHTS = { hp: 0.1 / TANK_HP_SCALE, damage: 1, fuel: 0.2 } as const;

/** Имя строки игрока в локальной таблице лиги. */
export const PLAYER_LEAGUE_NAME = 'Вы';

const FALLBACK_TANK_ID = 'avanguard';

export interface TankStats {
  hp: number;
  damage: number;
  fuel: number;
}

export interface TankUpgradePreview {
  next: TankStats;
  deltas: TankStats;
  cost: number;
}

export interface StarProgress {
  current: number;
  required: number | null;
}

export interface PlayerLevelProgress {
  level: number;
  xp: number;
  xpForNext: number;
}

export type ProgressRewardState = 'claimed' | 'available' | 'locked';

export interface LeagueRow {
  id: string;
  name: string;
  campaignLevel: number;
  power: number;
  score: number;
  isPlayer: boolean;
  rank: number;
}

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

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

function getTankProgress(progress: GameProgress, tankId: string): TankProgress | undefined {
  if (!Object.hasOwn(progress.tanks, tankId)) {
    return undefined;
  }
  return progress.tanks[tankId];
}

function withUpdatedTank(
  progress: GameProgress,
  tankId: string,
  patch: Partial<TankProgress>,
): GameProgress {
  const tank = getTankProgress(progress, tankId);
  if (!tank) {
    return progress;
  }
  return {
    ...progress,
    tanks: {
      ...progress.tanks,
      [tankId]: { ...tank, ...patch },
    },
  };
}

function getTankLevel(tank: TankProgress, maxLevel: number): number {
  return clamp(Math.floor(finiteOr(tank.level, 1)), 1, maxLevel);
}

function getTankStars(tank: TankProgress): number {
  return clamp(Math.floor(finiteOr(tank.stars, 1)), 1, MAX_TANK_STARS);
}

function getPlayerLevel(progress: GameProgress): number {
  return Math.max(1, Math.floor(finiteOr(progress.playerLevel, 1)));
}

function getPlayerXp(progress: GameProgress): number {
  return Math.max(0, Math.floor(finiteOr(progress.playerXp, 0)));
}

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function resolveSelectedTankId(progress: GameProgress): string {
  const selectedId = progress.selectedTankId;
  const config = getTankConfig(selectedId);
  const tank = getTankProgress(progress, selectedId);
  if (config && tank && tank.unlocked) {
    return selectedId;
  }
  return FALLBACK_TANK_ID;
}

// ---------------------------------------------------------------------------
// Мастерство оружия и статы танка
// ---------------------------------------------------------------------------

/** Уровень конкретной пушки танка 0..5; чужая/неизвестная пушка → 0. */
export function getWeaponLevel(
  tankId: string,
  weaponId: string,
  progress: GameProgress,
): number {
  const config = getTankConfig(tankId);
  const tank = getTankProgress(progress, tankId);
  if (!config || !tank || !config.weaponIds.includes(weaponId)) {
    return 0;
  }
  if (!Object.hasOwn(tank.weaponLevels, weaponId)) {
    return 0;
  }
  return clamp(
    Math.floor(finiteOr(tank.weaponLevels[weaponId], 0)),
    0,
    META_WEAPON_MAX_LEVEL,
  );
}

/** Стоимость следующего улучшения пушки в деталях; null на максимуме/чужой пушке. */
export function getWeaponUpgradeCost(
  tankId: string,
  weaponId: string,
  progress: GameProgress,
): number | null {
  const config = getTankConfig(tankId);
  if (!config || !config.weaponIds.includes(weaponId)) {
    return null;
  }
  if (!getTankProgress(progress, tankId)) {
    return null;
  }
  return getWeaponUpgradeCostByLevel(getWeaponLevel(tankId, weaponId, progress));
}

/** Суммарное число апгрейдов 6 пушек танка (0..30) — шкала мастерства. */
export function getMasteryUpgradeCount(tankId: string, progress: GameProgress): number {
  const config = getTankConfig(tankId);
  if (!config || !getTankProgress(progress, tankId)) {
    return 0;
  }
  let total = 0;
  for (const weaponId of config.weaponIds) {
    total += getWeaponLevel(tankId, weaponId, progress);
  }
  return Math.min(MAX_MASTERY_UPGRADES, total);
}

/** Активные бонусы мастерства (пороги 5/10/15/20/25/30, включительно). */
export function getMasteryBonuses(tankId: string, progress: GameProgress): MasteryBonus[] {
  const count = getMasteryUpgradeCount(tankId, progress);
  return MASTERY_BONUSES.filter((bonus) => count >= bonus.threshold);
}

interface MasteryMultipliers {
  hp: number;
  damage: number;
  fuel: number;
  aimLength: number;
  goldenSkin: boolean;
}

function getMasteryMultipliers(tankId: string, progress: GameProgress): MasteryMultipliers {
  const bonuses = getMasteryBonuses(tankId, progress);
  let hp = 1;
  let damage = 1;
  let fuel = 1;
  let aimLength = 1;
  let goldenSkin = false;
  for (const bonus of bonuses) {
    if (bonus.type === 'hp') {
      hp += bonus.value;
    } else if (bonus.type === 'damage') {
      damage += bonus.value;
    } else if (bonus.type === 'fuel') {
      fuel += bonus.value;
    } else if (bonus.type === 'aimLength') {
      aimLength += bonus.value;
    } else {
      // allStats: HP, урон, топливо и длина прицела.
      hp += bonus.value;
      damage += bonus.value;
      fuel += bonus.value;
      aimLength += bonus.value;
    }
    if (bonus.goldenSkin) {
      goldenSkin = true;
    }
  }
  return { hp, damage, fuel, aimLength, goldenSkin };
}

interface TankConfigStats {
  baseStats: TankStats;
  statGrowth: TankStats;
  maxLevel: number;
}

function getTankBase(config: TankConfigStats, tank: TankProgress): TankStats {
  const levelSteps = getTankLevel(tank, config.maxLevel) - 1;
  return {
    hp: config.baseStats.hp + config.statGrowth.hp * levelSteps,
    damage: config.baseStats.damage + config.statGrowth.damage * levelSteps,
    fuel: config.baseStats.fuel + config.statGrowth.fuel * levelSteps,
  };
}

/**
 * Итоговые статы танка: база + рост за уровень (level-1),
 * затем множитель звёзд (×getStarStatMultiplier) и бонусы мастерства (аддитивно к 1).
 */
export function calculateTankStats(tankId: string, progress: GameProgress): TankStats {
  const config = getTankConfig(tankId);
  const tank = getTankProgress(progress, tankId);
  if (!config || !tank) {
    return { hp: 0, damage: 0, fuel: 0 };
  }
  const base = getTankBase(config, tank);
  const starMultiplier = getStarStatMultiplier(getTankStars(tank));
  const mastery = getMasteryMultipliers(tankId, progress);
  return {
    hp: roundTo(base.hp * starMultiplier * mastery.hp, 2),
    damage: roundTo(base.damage * starMultiplier * mastery.damage, 2),
    fuel: roundTo(base.fuel * starMultiplier * mastery.fuel, 2),
  };
}

/**
 * Рейтинг мощи: powerBase танка + взвешенный прирост статов относительно базы 1 ур./1★.
 * Монотонно растёт от уровней, звёзд и мастерства.
 */
export function getPowerRating(tankId: string, progress: GameProgress): number {
  const config = getTankConfig(tankId);
  const tank = getTankProgress(progress, tankId);
  if (!config || !tank) {
    return 0;
  }
  const stats = calculateTankStats(tankId, progress);
  const bonus =
    (stats.hp - config.baseStats.hp) * POWER_WEIGHTS.hp +
    (stats.damage - config.baseStats.damage) * POWER_WEIGHTS.damage +
    (stats.fuel - config.baseStats.fuel) * POWER_WEIGHTS.fuel;
  return Math.max(0, Math.round(config.powerBase + bonus));
}

// ---------------------------------------------------------------------------
// Звёзды из карточек
// ---------------------------------------------------------------------------

/** Текущие карточки и требование для следующей звезды; required=null на 5★. */
export function getStarProgress(tankId: string, progress: GameProgress): StarProgress {
  const config = getTankConfig(tankId);
  const tank = getTankProgress(progress, tankId);
  if (!config || !tank) {
    return { current: 0, required: null };
  }
  const stars = getTankStars(tank);
  if (stars >= MAX_TANK_STARS) {
    return { current: 0, required: null };
  }
  const required = config.starCards[stars - 1];
  if (required === undefined || required <= 0) {
    return { current: 0, required: null };
  }
  const cards = toNonNegativeInt(finiteOr(tank.cards, 0));
  return { current: Math.min(cards, required), required };
}

/**
 * Начисляет карточки танку и автоматически повышает звёзды (до 5★),
 * вычитая нужное число карточек за каждую звезду. На 5★ лишние карточки обнуляются.
 */
export function applyTankCards(
  progress: GameProgress,
  tankId: string,
  amount: number,
): GameProgress {
  const config = getTankConfig(tankId);
  const tank = getTankProgress(progress, tankId);
  const add = Number.isFinite(amount) ? Math.floor(amount) : 0;
  if (!config || !tank || add <= 0) {
    return progress;
  }
  let stars = getTankStars(tank);
  if (stars >= MAX_TANK_STARS) {
    return tank.cards === 0 ? progress : withUpdatedTank(progress, tankId, { cards: 0 });
  }
  let cards = toNonNegativeInt(finiteOr(tank.cards, 0)) + add;
  while (stars < MAX_TANK_STARS) {
    const required = config.starCards[stars - 1];
    if (required === undefined || required <= 0 || cards < required) {
      break;
    }
    cards -= required;
    stars += 1;
  }
  if (stars >= MAX_TANK_STARS) {
    cards = 0;
  }
  return withUpdatedTank(progress, tankId, { stars, cards });
}

// ---------------------------------------------------------------------------
// Апгрейды и покупка танков / оружия
// ---------------------------------------------------------------------------

export function canUpgradeTank(progress: GameProgress, tankId: string): boolean {
  const config = getTankConfig(tankId);
  const tank = getTankProgress(progress, tankId);
  if (!config || !tank || !tank.unlocked) {
    return false;
  }
  const level = getTankLevel(tank, config.maxLevel);
  if (level >= config.maxLevel) {
    return false;
  }
  const cost = getTankUpgradeCost(level);
  return cost !== null && progress.coins >= cost;
}

/** Превью следующего уровня танка: новые статы, приросты и цена в монетах. */
export function getTankUpgradePreview(
  tankId: string,
  progress: GameProgress,
): TankUpgradePreview | null {
  const config = getTankConfig(tankId);
  const tank = getTankProgress(progress, tankId);
  if (!config || !tank || !tank.unlocked) {
    return null;
  }
  const level = getTankLevel(tank, config.maxLevel);
  if (level >= config.maxLevel) {
    return null;
  }
  const cost = getTankUpgradeCost(level);
  if (cost === null) {
    return null;
  }
  const current = calculateTankStats(tankId, progress);
  const nextProgress = withUpdatedTank(progress, tankId, { level: level + 1 });
  const next = calculateTankStats(tankId, nextProgress);
  return {
    next,
    deltas: {
      hp: roundTo(next.hp - current.hp, 2),
      damage: roundTo(next.damage - current.damage, 2),
      fuel: roundTo(next.fuel - current.fuel, 2),
    },
    cost,
  };
}

export function applyTankUpgrade(
  progress: GameProgress,
  tankId: string,
): { progress: GameProgress; ok: boolean } {
  if (!canUpgradeTank(progress, tankId)) {
    return { progress, ok: false };
  }
  const config = getTankConfig(tankId);
  const tank = getTankProgress(progress, tankId);
  if (!config || !tank) {
    return { progress, ok: false };
  }
  const level = getTankLevel(tank, config.maxLevel);
  const cost = getTankUpgradeCost(level);
  if (cost === null) {
    return { progress, ok: false };
  }
  const next = withUpdatedTank(progress, tankId, { level: level + 1 });
  return { progress: { ...next, coins: progress.coins - cost }, ok: true };
}

export function canBuyTank(progress: GameProgress, tankId: string): boolean {
  const config = getTankConfig(tankId);
  const tank = getTankProgress(progress, tankId);
  if (!config || !tank || tank.unlocked) {
    return false;
  }
  if (config.tier === 2 && getPlayerLevel(progress) < TIER_2_UNLOCK_PLAYER_LEVEL) {
    return false;
  }
  const unlock = config.unlock;
  if (unlock.type === 'free') {
    return true;
  }
  if (unlock.type === 'coins') {
    return progress.coins >= unlock.amount;
  }
  if (unlock.freeAtPlayerLevel !== undefined && getPlayerLevel(progress) >= unlock.freeAtPlayerLevel) {
    return true;
  }
  return progress.gems >= unlock.amount;
}

interface TankPurchasePlan {
  coins: number;
  gems: number;
}

function getTankPurchasePlan(progress: GameProgress, tankId: string): TankPurchasePlan {
  const config = getTankConfig(tankId);
  const plan: TankPurchasePlan = { coins: progress.coins, gems: progress.gems };
  if (!config || config.unlock.type === 'free') {
    return plan;
  }
  if (config.unlock.type === 'coins') {
    plan.coins -= config.unlock.amount;
    return plan;
  }
  const free =
    config.unlock.freeAtPlayerLevel !== undefined &&
    getPlayerLevel(progress) >= config.unlock.freeAtPlayerLevel;
  if (!free) {
    plan.gems -= config.unlock.amount;
  }
  return plan;
}

export function buyTank(
  progress: GameProgress,
  tankId: string,
): { progress: GameProgress; ok: boolean } {
  if (!canBuyTank(progress, tankId)) {
    return { progress, ok: false };
  }
  const tank = getTankProgress(progress, tankId);
  if (!tank) {
    return { progress, ok: false };
  }
  const plan = getTankPurchasePlan(progress, tankId);
  const paid: GameProgress = { ...progress, coins: plan.coins, gems: plan.gems };
  const unlocked = withUpdatedTank(paid, tankId, { unlocked: true });
  const next = updateAchievementsFromProgress(unlocked);
  return { progress: next, ok: true };
}

export function canUpgradeWeapon(
  progress: GameProgress,
  tankId: string,
  weaponId: string,
): boolean {
  const config = getTankConfig(tankId);
  const tank = getTankProgress(progress, tankId);
  if (!config || !tank || !config.weaponIds.includes(weaponId)) {
    return false;
  }
  if (getWeaponLevel(tankId, weaponId, progress) >= META_WEAPON_MAX_LEVEL) {
    return false;
  }
  const cost = getWeaponUpgradeCostByLevel(getWeaponLevel(tankId, weaponId, progress));
  return cost !== null && progress.parts >= cost;
}

export function applyWeaponUpgrade(
  progress: GameProgress,
  tankId: string,
  weaponId: string,
): { progress: GameProgress; ok: boolean } {
  if (!canUpgradeWeapon(progress, tankId, weaponId)) {
    return { progress, ok: false };
  }
  const tank = getTankProgress(progress, tankId);
  const cost = getWeaponUpgradeCost(tankId, weaponId, progress);
  if (!tank || cost === null) {
    return { progress, ok: false };
  }
  const nextLevel = getWeaponLevel(tankId, weaponId, progress) + 1;
  const next = withUpdatedTank(progress, tankId, {
    weaponLevels: { ...tank.weaponLevels, [weaponId]: nextLevel },
  });
  return { progress: { ...next, parts: progress.parts - cost }, ok: true };
}

// ---------------------------------------------------------------------------
// XP, уровень игрока и шкала прогресса
// ---------------------------------------------------------------------------

export function getPlayerLevelProgress(progress: GameProgress): PlayerLevelProgress {
  const level = getPlayerLevel(progress);
  return {
    level,
    xp: getPlayerXp(progress),
    xpForNext: xpForPlayerLevel(level),
  };
}

/** Начисляет XP игроку; при накоплении поднимает уровень (можно несколько). */
export function addPlayerXp(
  progress: GameProgress,
  amount: number,
): { progress: GameProgress; leveledUp: boolean } {
  const gain = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
  if (gain <= 0) {
    return { progress, leveledUp: false };
  }
  let level = getPlayerLevel(progress);
  let xp = getPlayerXp(progress) + gain;
  let leveledUp = false;
  let needed = xpForPlayerLevel(level);
  while (xp >= needed) {
    xp -= needed;
    level += 1;
    leveledUp = true;
    needed = xpForPlayerLevel(level);
  }
  return { progress: { ...progress, playerLevel: level, playerXp: xp }, leveledUp };
}

export function getProgressRewardState(
  progress: GameProgress,
  level: number,
): ProgressRewardState {
  const reward = getProgressReward(level);
  if (!reward) {
    return 'locked';
  }
  if (progress.claimedProgressLevels.includes(level)) {
    return 'claimed';
  }
  if (getPlayerLevel(progress) >= level) {
    return 'available';
  }
  return 'locked';
}

/** Уровни шкалы прогресса, награды которых можно забрать прямо сейчас. */
export function getClaimableProgressLevels(progress: GameProgress): number[] {
  const levels: number[] = [];
  for (const reward of PLAYER_PROGRESS_REWARDS) {
    if (getProgressRewardState(progress, reward.level) === 'available') {
      levels.push(reward.level);
    }
  }
  return levels.sort((a, b) => a - b);
}

/**
 * Забирает награду уровня: валюту, сундук (через generateChestLoot + applyChestLoot)
 * или отметку unlock_tier (доступ к Тиру II уже определяется по playerLevel).
 */
export function claimProgressReward(
  progress: GameProgress,
  level: number,
  rng: () => number = Math.random,
): { progress: GameProgress; ok: boolean } {
  if (getProgressRewardState(progress, level) !== 'available') {
    return { progress, ok: false };
  }
  const reward = getProgressReward(level);
  if (!reward) {
    return { progress, ok: false };
  }
  let next: GameProgress = { ...progress };
  if (reward.kind === 'coins' || reward.kind === 'gems' || reward.kind === 'parts') {
    const amount = reward.amount ?? 0;
    if (reward.kind === 'coins') {
      next.coins = progress.coins + amount;
    } else if (reward.kind === 'gems') {
      next.gems = progress.gems + amount;
    } else {
      next.parts = progress.parts + amount;
    }
  } else if (reward.kind === 'chest') {
    const chestKind = reward.chestKind ?? 'battle';
    const loot = generateChestLoot(chestKind, progress, rng);
    next = applyChestLoot(next, loot);
  }
  const claimed = [...progress.claimedProgressLevels, level].sort((a, b) => a - b);
  next = { ...next, claimedProgressLevels: claimed };
  return { progress: next, ok: true };
}

// ---------------------------------------------------------------------------
// Достижения
// ---------------------------------------------------------------------------

function getUnlockedTankCount(progress: GameProgress): number {
  let count = 0;
  for (const tankId of Object.keys(TANK_CONFIGS)) {
    const tank = getTankProgress(progress, tankId);
    if (tank && tank.unlocked) {
      count += 1;
    }
  }
  return count;
}

/** Синхронизирует достижение «Коллекционер» (число открытых танков). */
export function updateAchievementsFromProgress(progress: GameProgress): GameProgress {
  let nextAchievements: Record<string, AchievementProgress> | null = null;
  const owned = getUnlockedTankCount(progress);
  for (const def of ACHIEVEMENT_DEFS) {
    if (def.metric !== 'tanks_owned') {
      continue;
    }
    const old = progress.achievements[def.id] ?? { progress: 0, claimed: false };
    const value = clamp(owned, 0, def.target);
    if (value !== old.progress) {
      nextAchievements ??= { ...progress.achievements };
      nextAchievements[def.id] = { ...old, progress: value };
    }
  }
  if (!nextAchievements) {
    return progress;
  }
  return { ...progress, achievements: nextAchievements };
}

/** Обновляет прогресс достижений по статистике боя и текущему составу танков. */
export function updateAchievementsFromBattle(
  progress: GameProgress,
  stats: {
    maxPlayerHitStreak: number;
    acidDrops: number;
    barrelBlastsNearEnemy: number;
  },
): GameProgress {
  const hitStreak = toNonNegativeInt(finiteOr(stats.maxPlayerHitStreak, 0));
  const acidDrops = toNonNegativeInt(finiteOr(stats.acidDrops, 0));
  const barrelBlasts = toNonNegativeInt(finiteOr(stats.barrelBlastsNearEnemy, 0));
  const owned = getUnlockedTankCount(progress);
  let nextAchievements: Record<string, AchievementProgress> | null = null;
  for (const def of ACHIEVEMENT_DEFS) {
    const old = progress.achievements[def.id] ?? { progress: 0, claimed: false };
    let value = old.progress;
    if (def.metric === 'max_hit_streak') {
      value = Math.max(old.progress, hitStreak);
    } else if (def.metric === 'acid_drops') {
      value = old.progress + acidDrops;
    } else if (def.metric === 'barrel_blasts') {
      value = old.progress + barrelBlasts;
    } else {
      value = owned;
    }
    value = clamp(value, 0, def.target);
    if (value !== old.progress) {
      nextAchievements ??= { ...progress.achievements };
      nextAchievements[def.id] = { ...old, progress: value };
    }
  }
  if (!nextAchievements) {
    return progress;
  }
  return { ...progress, achievements: nextAchievements };
}

export function canClaimAchievement(progress: GameProgress, id: string): boolean {
  const def = getAchievementDef(id);
  if (!def) {
    return false;
  }
  const state = progress.achievements[id];
  if (!state || state.claimed) {
    return false;
  }
  return state.progress >= def.target;
}

export function claimAchievement(
  progress: GameProgress,
  id: string,
): { progress: GameProgress; ok: boolean } {
  if (!canClaimAchievement(progress, id)) {
    return { progress, ok: false };
  }
  const def = getAchievementDef(id);
  const state = progress.achievements[id];
  if (!def || !state) {
    return { progress, ok: false };
  }
  const reward = def.reward;
  return {
    progress: {
      ...progress,
      coins: progress.coins + (reward.coins ?? 0),
      parts: progress.parts + (reward.parts ?? 0),
      gems: progress.gems + (reward.gems ?? 0),
      achievements: {
        ...progress.achievements,
        [id]: { ...state, claimed: true },
      },
    },
    ok: true,
  };
}

// ---------------------------------------------------------------------------
// Винстрик, лига и боевые модификаторы
// ---------------------------------------------------------------------------

/** Множитель монет для серии побед (наибольший подходящий порог из конфига). */
export function getWinStreakMultiplierForStreak(streak: number): number {
  const safeStreak = Math.max(0, Math.floor(finiteOr(streak, 0)));
  let multiplier = 1;
  for (const rule of WIN_STREAK_MULTIPLIERS) {
    if (safeStreak >= rule.minStreak) {
      multiplier = Math.max(multiplier, rule.multiplier);
    }
  }
  return multiplier;
}

function getSelectedPowerRating(progress: GameProgress): number {
  return getPowerRating(resolveSelectedTankId(progress), progress);
}

/** Счёт игрока в лиге: пройденные уровни кампании × 100 + мощь выбранного танка. */
export function getPlayerLeagueScore(progress: GameProgress): number {
  return getLeagueScore(progress.maxCompletedLevel, getSelectedPowerRating(progress));
}

export function getLeague(progress: GameProgress): LeagueId {
  const score = getPlayerLeagueScore(progress);
  let current: LeagueId = LEAGUES[0]?.id ?? 'bronze';
  for (const league of LEAGUES) {
    if (score >= league.minScore) {
      current = league.id;
    } else {
      break;
    }
  }
  return current;
}

/**
 * Локальная таблица лиги: 13 ботов из LEAGUE_BOTS + строка игрока,
 * сортировка по счёту по убыванию (стабильная), rank с 1.
 */
export function getLeagueTable(progress: GameProgress): LeagueRow[] {
  const power = getSelectedPowerRating(progress);
  const rows: LeagueRow[] = LEAGUE_BOTS.map((bot) => ({
    id: bot.id,
    name: bot.name,
    campaignLevel: bot.campaignLevel,
    power: bot.power,
    score: bot.score,
    isPlayer: false,
    rank: 0,
  }));
  rows.push({
    id: 'player',
    name: tr('Вы', 'You'),
    campaignLevel: Math.max(0, Math.floor(finiteOr(progress.maxCompletedLevel, 0))),
    power,
    score: getLeagueScore(progress.maxCompletedLevel, power),
    isPlayer: true,
    rank: 0,
  });
  rows.sort((a, b) => b.score - a.score);
  return rows.map((row, index) => ({ ...row, rank: index + 1 }));
}

/**
 * Боевые множители относительно базовых статов выбранного танка (уровень 1, 1★, 0 мастерства):
 * hp/damage/fuel — отношение текущих статов к базовым (уровень + звёзды + мастерство);
 * aimLength — только бонусы мастерства (порог 15 + allStats 25/30); goldenSkin — порог 30.
 */
export function getBattleModifiers(progress: GameProgress): BattleModifiers {
  const tankId = resolveSelectedTankId(progress);
  const config = getTankConfig(tankId) ?? TANK_CONFIGS[FALLBACK_TANK_ID];
  const stats = calculateTankStats(tankId, progress);
  const mastery = getMasteryMultipliers(tankId, progress);
  return {
    ...DEFAULT_BATTLE_MODIFIERS,
    hpMultiplier: Math.max(1, roundTo(stats.hp / config.baseStats.hp, 4)),
    damageMultiplier: Math.max(1, roundTo(stats.damage / config.baseStats.damage, 4)),
    fuelMultiplier: Math.max(1, roundTo(stats.fuel / config.baseStats.fuel, 4)),
    aimLengthMultiplier: Math.max(1, roundTo(mastery.aimLength, 4)),
    goldenSkin: mastery.goldenSkin,
  };
}
