// Прогрессия мета-игры: кампания, мастерство оружия, шкала уровней игрока,
// XP-кривая, скейлинг врагов и признаки узлов карты. Без Phaser/DOM.

import type { ChestKind } from '../types.ts';

/** Всего уровней кампании (1..30). */
export const CAMPAIGN_TOTAL_LEVELS = 30;

/** Уровень игрока, на котором открывается покупка танков Тира II (Гроза). */
export const TIER_2_UNLOCK_PLAYER_LEVEL = 3;

// ---------------------------------------------------------------------------
// Мастерство оружия (0..30 апгрейдов = 6 пушек × 5 уровней)
// ---------------------------------------------------------------------------

/**
 * Тип бонуса мастерства:
 * - 'fuel' / 'hp' / 'aimLength' / 'damage' — один параметр;
 * - 'allStats' — HP, урон, топливо и длина прицела (30-й порог также даёт золотой скин).
 */
export type MasteryBonusType = 'fuel' | 'hp' | 'aimLength' | 'damage' | 'allStats';

export interface MasteryBonus {
  /** Суммарное число апгрейдов оружия танка (0..30), с которого действует бонус. */
  threshold: number;
  type: MasteryBonusType;
  /** Прибавка в долях от базового значения (0.15 = +15%). */
  value: number;
  /** Золотой скин танка (только порог 30). */
  goldenSkin?: boolean;
  /** Короткая подпись для карточки бонуса в UI. */
  label: string;
}

/** Шесть перманентных бонусов мастерства строго по ТЗ (main-menu.md §3.4). */
export const MASTERY_BONUSES: readonly MasteryBonus[] = [
  { threshold: 5, type: 'fuel', value: 0.15, label: '+15% к топливу' },
  { threshold: 10, type: 'hp', value: 0.15, label: '+15% к здоровью' },
  { threshold: 15, type: 'aimLength', value: 0.2, label: '+20% к длине прицела' },
  { threshold: 20, type: 'damage', value: 0.15, label: '+15% к урону' },
  { threshold: 25, type: 'allStats', value: 0.1, label: '+10% ко всем параметрам' },
  {
    threshold: 30,
    type: 'allStats',
    value: 0.15,
    goldenSkin: true,
    label: 'Золотой скин и +15% ко всем параметрам',
  },
];

// ---------------------------------------------------------------------------
// Шкала прогресса игрока
// ---------------------------------------------------------------------------

export type ProgressRewardKind = 'coins' | 'gems' | 'parts' | 'chest' | 'unlock_tier';

export interface ProgressReward {
  level: number;
  kind: ProgressRewardKind;
  /** Количество валюты для kind === 'coins' | 'gems' | 'parts'. */
  amount?: number;
  /** Тип сундука для kind === 'chest' (S3 выдаёт содержимое сундука этого типа). */
  chestKind?: ChestKind;
  /** Открываемый тир танков для kind === 'unlock_tier'. */
  tier?: 1 | 2;
  /** Короткая подпись для карточки на шкале прогресса. */
  label: string;
}

/** Награды шкалы прогресса: ровно одна награда на каждый уровень игрока 1..20. */
export const PLAYER_PROGRESS_REWARDS: readonly ProgressReward[] = [
  { level: 1, kind: 'coins', amount: 200, label: '200 монет' },
  { level: 2, kind: 'parts', amount: 10, label: '10 шестерёнок' },
  { level: 3, kind: 'unlock_tier', tier: 2, label: 'Доступ к Тиру II' },
  { level: 4, kind: 'coins', amount: 300, label: '300 монет' },
  { level: 5, kind: 'chest', chestKind: 'battle', label: 'Боевой сундук' },
  { level: 6, kind: 'gems', amount: 10, label: '10 кристаллов' },
  { level: 7, kind: 'coins', amount: 500, label: '500 монет' },
  { level: 8, kind: 'parts', amount: 20, label: '20 шестерёнок' },
  { level: 9, kind: 'coins', amount: 650, label: '650 монет' },
  { level: 10, kind: 'chest', chestKind: 'heroic', label: 'Героический сундук' },
  { level: 11, kind: 'gems', amount: 15, label: '15 кристаллов' },
  { level: 12, kind: 'parts', amount: 30, label: '30 шестерёнок' },
  { level: 13, kind: 'coins', amount: 850, label: '850 монет' },
  { level: 14, kind: 'gems', amount: 20, label: '20 кристаллов' },
  { level: 15, kind: 'chest', chestKind: 'epic', label: 'Эпический сундук' },
  { level: 16, kind: 'parts', amount: 40, label: '40 шестерёнок' },
  { level: 17, kind: 'coins', amount: 1200, label: '1200 монет' },
  { level: 18, kind: 'gems', amount: 25, label: '25 кристаллов' },
  { level: 19, kind: 'parts', amount: 50, label: '50 шестерёнок' },
  { level: 20, kind: 'chest', chestKind: 'epic', label: 'Эпический сундук' },
];

/** Награда за конкретный уровень шкалы прогресса; undefined, если награды нет. */
export function getProgressReward(level: number): ProgressReward | undefined {
  return PLAYER_PROGRESS_REWARDS.find((reward) => reward.level === level);
}

/** Базовое XP для перехода с 1-го на 2-й уровень. */
export const XP_BASE_PER_LEVEL = 100;
/** Прибавка к требуемому XP за каждый следующий уровень. */
export const XP_STEP_PER_LEVEL = 50;

/** Сколько XP нужно, чтобы перейти с уровня `level` на `level + 1`. */
export function xpForPlayerLevel(level: number): number {
  const safeLevel = normalizeLevel(level);
  return XP_BASE_PER_LEVEL + (safeLevel - 1) * XP_STEP_PER_LEVEL;
}

// ---------------------------------------------------------------------------
// Скейлинг врагов по уровню кампании (1..30)
// ---------------------------------------------------------------------------

export const ENEMY_HP_GROWTH_PER_LEVEL = 0.08;
export const ENEMY_DAMAGE_GROWTH_PER_LEVEL = 0.05;

/** Плавный рост HP и урона врага: уровень 1 → 1.0/1.0, уровень 30 → 3.32/2.45. */
export function getEnemyScaling(level: number): { hpMultiplier: number; damageMultiplier: number } {
  const safeLevel = Math.min(CAMPAIGN_TOTAL_LEVELS, normalizeLevel(level));
  const steps = safeLevel - 1;
  return {
    hpMultiplier: roundTo(1 + ENEMY_HP_GROWTH_PER_LEVEL * steps, 4),
    damageMultiplier: roundTo(1 + ENEMY_DAMAGE_GROWTH_PER_LEVEL * steps, 4),
  };
}

// ---------------------------------------------------------------------------
// Узлы карты кампании
// ---------------------------------------------------------------------------

/** Каждый 5-й уровень — босс. */
export const BOSS_LEVEL_INTERVAL = 5;
/** Подарок/сундук на карте: каждый 4-й и каждый 10-й уровень. */
export const GIFT_LEVEL_INTERVALS: readonly number[] = [4, 10];
/** Смена биома каждые 10 уровней (0..2). */
export const BIOME_LEVEL_SPAN = 10;

export function isBossLevel(level: number): boolean {
  return isCampaignLevel(level) && level % BOSS_LEVEL_INTERVAL === 0;
}

export function isGiftLevel(level: number): boolean {
  return isCampaignLevel(level) && GIFT_LEVEL_INTERVALS.some((step) => level % step === 0);
}

/** Индекс биома карты для уровня 1..30: 0 (1–10), 1 (11–20), 2 (21–30). */
export function getCampaignBiomeIndex(level: number): number {
  const safeLevel = Math.min(CAMPAIGN_TOTAL_LEVELS, normalizeLevel(level));
  return Math.floor((safeLevel - 1) / BIOME_LEVEL_SPAN);
}

function isCampaignLevel(level: number): boolean {
  return Number.isInteger(level) && level >= 1 && level <= CAMPAIGN_TOTAL_LEVELS;
}

function normalizeLevel(level: number): number {
  if (!Number.isFinite(level)) {
    return 1;
  }
  return Math.max(1, Math.floor(level));
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
