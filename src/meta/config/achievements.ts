// Конфиги 4 достижений мета-игры: цели, метрики боя/прогресса и награды.

import { tr } from '../../i18n.ts';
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
    get title() {
      return tr('Снайпер', 'Sniper');
    },
    get description() {
      return tr(
        'Попади по врагу 3 раза подряд за один бой.',
        'Hit an enemy 3 times in a row in a single battle.',
      );
    },
    target: 3,
    metric: 'max_hit_streak',
    reward: { gems: 5, parts: 10 },
  },
  {
    id: 'acid_bath',
    get title() {
      return tr('Кислотная ванна', 'Acid Bath');
    },
    get description() {
      return tr('Сбрось врага в кислоту 3 раза.', 'Knock an enemy into acid 3 times.');
    },
    target: 3,
    metric: 'acid_drops',
    reward: { gems: 8, parts: 15 },
  },
  {
    id: 'demolitionist',
    get title() {
      return tr('Подрывник', 'Demolitionist');
    },
    get description() {
      return tr(
        'Взорви 5 бочек, задевших врага.',
        'Detonate 5 barrels that hit an enemy.',
      );
    },
    target: 5,
    metric: 'barrel_blasts',
    reward: { gems: 10, parts: 20 },
  },
  {
    id: 'collector',
    get title() {
      return tr('Коллекционер', 'Collector');
    },
    get description() {
      return tr('Купи второй танк в ангаре.', 'Buy a second tank in the hangar.');
    },
    target: 2,
    metric: 'tanks_owned',
    reward: { gems: 15, parts: 25 },
  },
];

/** Находит описание достижения по id; возвращает undefined для неизвестного id. */
export function getAchievementDef(id: string): AchievementDef | undefined {
  return ACHIEVEMENT_DEFS.find((def) => def.id === id);
}
