// Конфиг 10 многоуровневых достижений (3 ступени: Бронза / Серебро / Золото).
// Чистые данные без Phaser/DOM; пороги и награды — строго по extra.md §4.

import type { LifetimeStats } from '../types.ts';
import type { AchievementTierId } from '../types.ts';

export type { AchievementTierId };

/** Метрика достижения — поле накопленной статистики lifetimeStats. */
export type AchievementTierMetric = keyof LifetimeStats;

export type AchievementTierCategory = 'combat' | 'style' | 'chaos' | 'progress' | 'survival';

/** Подписи категорий для UI (русские названия из таблицы extra.md §4). */
export const ACHIEVEMENT_TIER_CATEGORY_LABELS: Readonly<Record<AchievementTierCategory, string>> = {
  combat: 'Бой',
  style: 'Стиль',
  chaos: 'Хаос',
  progress: 'Прогресс',
  survival: 'Выживание',
};

/** Сколько ступеней у каждого достижения. */
export const ACHIEVEMENT_STAGE_COUNT = 3;

/** Названия ступеней по индексу 0..2 (Бронза / Серебро / Золото). */
export const ACHIEVEMENT_TIER_NAMES = ['Бронза', 'Серебро', 'Золото'] as const;
export type AchievementTierName = (typeof ACHIEVEMENT_TIER_NAMES)[number];

/** Римские номера ступеней по индексу 0..2 (I / II / III). */
export const ACHIEVEMENT_TIER_ROMANS = ['I', 'II', 'III'] as const;
export type AchievementTierRoman = (typeof ACHIEVEMENT_TIER_ROMANS)[number];

/** Индекс ступени 0..2 (Бронза = 0). */
export type AchievementStageIndex = 0 | 1 | 2;
/** Номер ступени 1..3 (Бронза = 1). */
export type AchievementTierNumber = 1 | 2 | 3;

/** Подпись ступени вида «I Бронза», «II Серебро», «III Золото». */
export function getAchievementStageLabel(stageIndex: AchievementStageIndex): string {
  return `${ACHIEVEMENT_TIER_ROMANS[stageIndex]} ${ACHIEVEMENT_TIER_NAMES[stageIndex]}`;
}

export interface AchievementTierDef {
  id: AchievementTierId;
  title: string;
  /** Короткая подпись условия («Победы», «Серия побед» и т.д.). */
  metricLabel: string;
  metric: AchievementTierMetric;
  category: AchievementTierCategory;
  categoryLabel: string;
  /** Пороги ступеней I / II / III (по возрастанию). */
  thresholds: readonly [number, number, number];
  /** Награды в кристаллах за ступени I / II / III. */
  rewards: readonly [number, number, number];
}

/** Все 10 достижений в порядке ACHIEVEMENT_TIER_IDS. */
export const ACHIEVEMENT_TIER_DEFS: readonly AchievementTierDef[] = [
  {
    id: 'first_blood',
    title: 'Первая кровь',
    metricLabel: 'Победы',
    metric: 'wins',
    category: 'combat',
    categoryLabel: ACHIEVEMENT_TIER_CATEGORY_LABELS.combat,
    thresholds: [5, 25, 100],
    rewards: [5, 15, 40],
  },
  {
    id: 'invincible',
    title: 'Непобедимый',
    metricLabel: 'Серия побед',
    metric: 'maxWinStreak',
    category: 'combat',
    categoryLabel: ACHIEVEMENT_TIER_CATEGORY_LABELS.combat,
    thresholds: [3, 6, 10],
    rewards: [5, 15, 35],
  },
  {
    id: 'acid_bath',
    title: 'Кислотная ванна',
    metricLabel: 'Сброс в кислоту',
    metric: 'acidKills',
    category: 'style',
    categoryLabel: ACHIEVEMENT_TIER_CATEGORY_LABELS.style,
    thresholds: [1, 5, 20],
    rewards: [5, 15, 30],
  },
  {
    id: 'sniper',
    title: 'Снайпер',
    metricLabel: 'Прямые попадания',
    metric: 'directHits',
    category: 'style',
    categoryLabel: ACHIEVEMENT_TIER_CATEGORY_LABELS.style,
    thresholds: [15, 75, 250],
    rewards: [5, 10, 25],
  },
  {
    id: 'demolitionist',
    title: 'Подрывник',
    metricLabel: 'Взрывы бочек',
    metric: 'barrelsDestroyed',
    category: 'chaos',
    categoryLabel: ACHIEVEMENT_TIER_CATEGORY_LABELS.chaos,
    thresholds: [5, 25, 100],
    rewards: [5, 12, 30],
  },
  {
    id: 'crate_hunter',
    title: 'Охотник за дропом',
    metricLabel: 'Ящики',
    metric: 'cratesCollected',
    category: 'chaos',
    categoryLabel: ACHIEVEMENT_TIER_CATEGORY_LABELS.chaos,
    thresholds: [5, 20, 60],
    rewards: [5, 10, 25],
  },
  {
    id: 'collector',
    title: 'Коллекционер',
    metricLabel: 'Куплено танков',
    metric: 'tanksBought',
    category: 'progress',
    categoryLabel: ACHIEVEMENT_TIER_CATEGORY_LABELS.progress,
    thresholds: [2, 3, 5],
    rewards: [10, 20, 50],
  },
  {
    id: 'weapon_baron',
    title: 'Оружейный барон',
    metricLabel: 'Апгрейды пушек',
    metric: 'weaponUpgrades',
    category: 'progress',
    categoryLabel: ACHIEVEMENT_TIER_CATEGORY_LABELS.progress,
    thresholds: [5, 15, 30],
    rewards: [5, 15, 35],
  },
  {
    id: 'magnate',
    title: 'Магнат',
    metricLabel: 'Накоплено монет всего',
    metric: 'totalCoinsEarned',
    category: 'progress',
    categoryLabel: ACHIEVEMENT_TIER_CATEGORY_LABELS.progress,
    thresholds: [2000, 10000, 50000],
    rewards: [5, 15, 30],
  },
  {
    id: 'last_stand',
    title: 'На волоске',
    metricLabel: 'Победа с <15% HP',
    metric: 'clutchWins',
    category: 'survival',
    categoryLabel: ACHIEVEMENT_TIER_CATEGORY_LABELS.survival,
    thresholds: [1, 5, 15],
    rewards: [8, 15, 35],
  },
];

/** Находит описание достижения по id; undefined для неизвестного id. */
export function getAchievementTierDef(id: string): AchievementTierDef | undefined {
  return ACHIEVEMENT_TIER_DEFS.find((def) => def.id === id);
}
