// Прогрессия мета-игры: кампания, мастерство оружия, шкала уровней игрока,
// XP-кривая, скейлинг врагов и признаки узлов карты. Без Phaser/DOM.

import { tr } from '../../i18n.ts';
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
  {
    threshold: 5,
    type: 'fuel',
    value: 0.15,
    get label() {
      return tr('+15% к топливу', '+15% fuel');
    },
  },
  {
    threshold: 10,
    type: 'hp',
    value: 0.15,
    get label() {
      return tr('+15% к здоровью', '+15% health');
    },
  },
  {
    threshold: 15,
    type: 'aimLength',
    value: 0.2,
    get label() {
      return tr('+20% к длине прицела', '+20% aim length');
    },
  },
  {
    threshold: 20,
    type: 'damage',
    value: 0.15,
    get label() {
      return tr('+15% к урону', '+15% damage');
    },
  },
  {
    threshold: 25,
    type: 'allStats',
    value: 0.1,
    get label() {
      return tr('+10% ко всем параметрам', '+10% to all stats');
    },
  },
  {
    threshold: 30,
    type: 'allStats',
    value: 0.15,
    goldenSkin: true,
    get label() {
      return tr(
        'Золотой скин и +15% ко всем параметрам',
        'Golden skin and +15% to all stats',
      );
    },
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
  {
    level: 1,
    kind: 'coins',
    amount: 200,
    get label() {
      return tr('200 монет', '200 coins');
    },
  },
  {
    level: 2,
    kind: 'parts',
    amount: 10,
    get label() {
      return tr('10 шестерёнок', '10 gears');
    },
  },
  {
    level: 3,
    kind: 'unlock_tier',
    tier: 2,
    get label() {
      return tr('Доступ к Тиру II', 'Access to Tier II');
    },
  },
  {
    level: 4,
    kind: 'coins',
    amount: 300,
    get label() {
      return tr('300 монет', '300 coins');
    },
  },
  {
    level: 5,
    kind: 'chest',
    chestKind: 'battle',
    get label() {
      return tr('Боевой сундук', 'Battle Chest');
    },
  },
  {
    level: 6,
    kind: 'gems',
    amount: 10,
    get label() {
      return tr('10 кристаллов', '10 gems');
    },
  },
  {
    level: 7,
    kind: 'coins',
    amount: 500,
    get label() {
      return tr('500 монет', '500 coins');
    },
  },
  {
    level: 8,
    kind: 'parts',
    amount: 20,
    get label() {
      return tr('20 шестерёнок', '20 gears');
    },
  },
  {
    level: 9,
    kind: 'coins',
    amount: 650,
    get label() {
      return tr('650 монет', '650 coins');
    },
  },
  {
    level: 10,
    kind: 'chest',
    chestKind: 'heroic',
    get label() {
      return tr('Героический сундук', 'Heroic Chest');
    },
  },
  {
    level: 11,
    kind: 'gems',
    amount: 15,
    get label() {
      return tr('15 кристаллов', '15 gems');
    },
  },
  {
    level: 12,
    kind: 'parts',
    amount: 30,
    get label() {
      return tr('30 шестерёнок', '30 gears');
    },
  },
  {
    level: 13,
    kind: 'coins',
    amount: 850,
    get label() {
      return tr('850 монет', '850 coins');
    },
  },
  {
    level: 14,
    kind: 'gems',
    amount: 20,
    get label() {
      return tr('20 кристаллов', '20 gems');
    },
  },
  {
    level: 15,
    kind: 'chest',
    chestKind: 'epic',
    get label() {
      return tr('Эпический сундук', 'Epic Chest');
    },
  },
  {
    level: 16,
    kind: 'parts',
    amount: 40,
    get label() {
      return tr('40 шестерёнок', '40 gears');
    },
  },
  {
    level: 17,
    kind: 'coins',
    amount: 1200,
    get label() {
      return tr('1200 монет', '1200 coins');
    },
  },
  {
    level: 18,
    kind: 'gems',
    amount: 25,
    get label() {
      return tr('25 кристаллов', '25 gems');
    },
  },
  {
    level: 19,
    kind: 'parts',
    amount: 50,
    get label() {
      return tr('50 шестерёнок', '50 gears');
    },
  },
  {
    level: 20,
    kind: 'chest',
    chestKind: 'epic',
    get label() {
      return tr('Эпический сундук', 'Epic Chest');
    },
  },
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

/**
 * Ранние и облегчённые уровни кампании (1..11): индекс = уровень - 1.
 * Ур. 1 — 0.28 (враг 756 HP, базовая базука 810 убивает за 1 попадание,
 * в т.ч. обучающий бой); ур. 2–4 — 0.52/0.56/0.60 (ровно 2 попадания
 * базовой базукой); ур. 5–11 — 0.70..1.18 (3 попадания на 5–7, 4 на 8–11,
 * при типичной прокачке — 3 попадания). С ур. 12 действует прежняя формула.
 */
export const EARLY_LEVEL_HP_MULTIPLIERS: readonly number[] = [
  0.28, 0.52, 0.56, 0.6, 0.7, 0.78, 0.86, 0.94, 1.02, 1.1, 1.18,
];

/**
 * Скейлинг HP и урона врага по уровню кампании (1..30).
 * Ур. 1–11 берут HP-множитель из EARLY_LEVEL_HP_MULTIPLIERS;
 * с ур. 12 — прежняя плавная формула: ур. 12 → 1.88/1.55, ур. 15 → 2.12/1.7,
 * ур. 30 → 3.32/2.45.
 */
export function getEnemyScaling(level: number): { hpMultiplier: number; damageMultiplier: number } {
  const safeLevel = Math.min(CAMPAIGN_TOTAL_LEVELS, normalizeLevel(level));
  const steps = safeLevel - 1;
  const overrideHpMultiplier = EARLY_LEVEL_HP_MULTIPLIERS[safeLevel - 1];
  return {
    hpMultiplier:
      overrideHpMultiplier ?? roundTo(1 + ENEMY_HP_GROWTH_PER_LEVEL * steps, 4),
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
