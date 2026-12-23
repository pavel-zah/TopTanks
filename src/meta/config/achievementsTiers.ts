// Конфиг 10 многоуровневых достижений (3 ступени: Бронза / Серебро / Золото).
// Чистые данные без Phaser/DOM; пороги и награды — строго по extra.md §4.

import { createLocalizedList, tr } from '../../i18n.ts';
import type { LifetimeStats } from '../types.ts';
import type { AchievementTierId } from '../types.ts';

export type { AchievementTierId };

/** Метрика достижения — поле накопленной статистики lifetimeStats. */
export type AchievementTierMetric = keyof LifetimeStats;

export type AchievementTierCategory = 'combat' | 'style' | 'chaos' | 'progress' | 'survival';

/** Подписи категорий для UI (русские названия из таблицы extra.md §4). */
export const ACHIEVEMENT_TIER_CATEGORY_LABELS: Readonly<Record<AchievementTierCategory, string>> = {
  get combat() {
    return tr('Бой', 'Combat');
  },
  get style() {
    return tr('Стиль', 'Style');
  },
  get chaos() {
    return tr('Хаос', 'Chaos');
  },
  get progress() {
    return tr('Прогресс', 'Progress');
  },
  get survival() {
    return tr('Выживание', 'Survival');
  },
};

/** Сколько ступеней у каждого достижения. */
export const ACHIEVEMENT_STAGE_COUNT = 3;

/** Названия ступеней по индексу 0..2 (Бронза / Серебро / Золото). */
export const ACHIEVEMENT_TIER_NAMES = createLocalizedList(
  ['Бронза', 'Серебро', 'Золото'],
  ['Bronze', 'Silver', 'Gold'],
);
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
    get title() {
      return tr('Первая кровь', 'First Blood');
    },
    get metricLabel() {
      return tr('Победы', 'Wins');
    },
    metric: 'wins',
    category: 'combat',
    get categoryLabel() {
      return ACHIEVEMENT_TIER_CATEGORY_LABELS.combat;
    },
    thresholds: [5, 25, 100],
    rewards: [5, 15, 40],
  },
  {
    id: 'invincible',
    get title() {
      return tr('Непобедимый', 'Invincible');
    },
    get metricLabel() {
      return tr('Серия побед', 'Win Streak');
    },
    metric: 'maxWinStreak',
    category: 'combat',
    get categoryLabel() {
      return ACHIEVEMENT_TIER_CATEGORY_LABELS.combat;
    },
    thresholds: [3, 6, 10],
    rewards: [5, 15, 35],
  },
  {
    id: 'acid_bath',
    get title() {
      return tr('Кислотная ванна', 'Acid Bath');
    },
    get metricLabel() {
      return tr('Сброс в кислоту', 'Acid Drops');
    },
    metric: 'acidKills',
    category: 'style',
    get categoryLabel() {
      return ACHIEVEMENT_TIER_CATEGORY_LABELS.style;
    },
    thresholds: [1, 5, 20],
    rewards: [5, 15, 30],
  },
  {
    id: 'sniper',
    get title() {
      return tr('Снайпер', 'Sniper');
    },
    get metricLabel() {
      return tr('Прямые попадания', 'Direct Hits');
    },
    metric: 'directHits',
    category: 'style',
    get categoryLabel() {
      return ACHIEVEMENT_TIER_CATEGORY_LABELS.style;
    },
    thresholds: [15, 75, 250],
    rewards: [5, 10, 25],
  },
  {
    id: 'demolitionist',
    get title() {
      return tr('Подрывник', 'Demolitionist');
    },
    get metricLabel() {
      return tr('Взрывы бочек', 'Barrel Blasts');
    },
    metric: 'barrelsDestroyed',
    category: 'chaos',
    get categoryLabel() {
      return ACHIEVEMENT_TIER_CATEGORY_LABELS.chaos;
    },
    thresholds: [5, 25, 100],
    rewards: [5, 12, 30],
  },
  {
    id: 'crate_hunter',
    get title() {
      return tr('Охотник за дропом', 'Crate Hunter');
    },
    get metricLabel() {
      return tr('Ящики', 'Crates');
    },
    metric: 'cratesCollected',
    category: 'chaos',
    get categoryLabel() {
      return ACHIEVEMENT_TIER_CATEGORY_LABELS.chaos;
    },
    thresholds: [5, 20, 60],
    rewards: [5, 10, 25],
  },
  {
    id: 'collector',
    get title() {
      return tr('Коллекционер', 'Collector');
    },
    get metricLabel() {
      return tr('Куплено танков', 'Tanks Bought');
    },
    metric: 'tanksBought',
    category: 'progress',
    get categoryLabel() {
      return ACHIEVEMENT_TIER_CATEGORY_LABELS.progress;
    },
    thresholds: [2, 3, 5],
    rewards: [10, 20, 50],
  },
  {
    id: 'weapon_baron',
    get title() {
      return tr('Оружейный барон', 'Weapon Baron');
    },
    get metricLabel() {
      return tr('Апгрейды пушек', 'Weapon Upgrades');
    },
    metric: 'weaponUpgrades',
    category: 'progress',
    get categoryLabel() {
      return ACHIEVEMENT_TIER_CATEGORY_LABELS.progress;
    },
    thresholds: [5, 15, 30],
    rewards: [5, 15, 35],
  },
  {
    id: 'magnate',
    get title() {
      return tr('Магнат', 'Magnate');
    },
    get metricLabel() {
      return tr('Накоплено монет всего', 'Total Coins Earned');
    },
    metric: 'totalCoinsEarned',
    category: 'progress',
    get categoryLabel() {
      return ACHIEVEMENT_TIER_CATEGORY_LABELS.progress;
    },
    thresholds: [2000, 10000, 50000],
    rewards: [5, 15, 30],
  },
  {
    id: 'last_stand',
    get title() {
      return tr('На волоске', 'Last Stand');
    },
    get metricLabel() {
      return tr('Победа с <15% HP', 'Win with <15% HP');
    },
    metric: 'clutchWins',
    category: 'survival',
    get categoryLabel() {
      return ACHIEVEMENT_TIER_CATEGORY_LABELS.survival;
    },
    thresholds: [1, 5, 15],
    rewards: [8, 15, 35],
  },
];

/** Находит описание достижения по id; undefined для неизвестного id. */
export function getAchievementTierDef(id: string): AchievementTierDef | undefined {
  return ACHIEVEMENT_TIER_DEFS.find((def) => def.id === id);
}
