// Конфиги 4 достижений мета-игры: цели, метрики боя/прогресса и награды.

import type { AchievementId } from '../types.ts';

/**
 * Метрика прогресса достижения:
 * - 'max_hit_streak' — лучшая серия попаданий подряд за один бой (прогресс = максимум);
 * - 'acid_drops' — сбросы врага в кислоту (накопительно);
 * - 'barrel_blasts' — взрывы бочек, задевших врага (накопительно);
 * - 'tanks_owned' — количество купленных/открытых танков.
 */
export type AchievementMetric = 'max_hit_streak' | 'acid_drops' | 'barrel_blasts' | 'tanks_owned';

export interface AchievementReward {
  gems?: number;
  parts?: number;
  coins?: number;
}

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  target: number;
  metric: AchievementMetric;
  reward: AchievementReward;
}

/** Четыре достижения строго по ТЗ (main-menu.md §3.5). */
export const ACHIEVEMENT_DEFS: readonly AchievementDef[] = [
  {
    id: 'sniper',
    title: 'Снайпер',
    description: 'Попади по врагу 3 раза подряд за один бой.',
    target: 3,
    metric: 'max_hit_streak',
    reward: { gems: 5, parts: 10 },
  },
  {
    id: 'acid_bath',
    title: 'Кислотная ванна',
    description: 'Сбрось врага в кислоту 3 раза.',
    target: 3,
    metric: 'acid_drops',
    reward: { gems: 8, parts: 15 },
  },
  {
    id: 'demolitionist',
    title: 'Подрывник',
    description: 'Взорви 5 бочек, задевших врага.',
    target: 5,
    metric: 'barrel_blasts',
    reward: { gems: 10, parts: 20 },
  },
  {
    id: 'collector',
    title: 'Коллекционер',
    description: 'Купи второй танк в ангаре.',
    target: 2,
    metric: 'tanks_owned',
    reward: { gems: 15, parts: 25 },
  },
];

/** Находит описание достижения по id; возвращает undefined для неизвестного id. */
export function getAchievementDef(id: string): AchievementDef | undefined {
  return ACHIEVEMENT_DEFS.find((def) => def.id === id);
}
