// 7-дневный календарь входа TopTanks (extra.md §6.1): дни цикла и награды.
// Чистые данные и хелперы без Phaser/DOM.

import { tr } from '../../i18n.ts';
import { BOOSTER_IDS } from '../types.ts';
import type { BoosterId, ChestTier } from '../types.ts';

/** Сколько дней в цикле календаря входа. */
export const LOGIN_CALENDAR_DAYS = 7;

/**
 * Награда одного дня календаря.
 * Валюты/бустеры начисляются напрямую, сундук (chestTier) попадает в очередь pendingChests.
 */
export interface CalendarReward {
  /** Номер дня в цикле 1..7. */
  day: number;
  /** Короткая подпись для карточки календаря. */
  label: string;
  coins?: number;
  parts?: number;
  gems?: number;
  /** Фиксированные бустеры, выдаваемые по одному (день 3). */
  boosters?: readonly BoosterId[];
  /** Тир наградного сундука (дни 6–7): выдаётся в очередь сундуков. */
  chestTier?: ChestTier;
}

const CALENDAR_DAY_3_BOOSTER_SET: ReadonlySet<BoosterId> = new Set<BoosterId>([
  'armor_plate',
  'double_tank',
  'laser_ballistics',
]);

/**
 * Бустеры дня 3: один раз «Бронепластина» (armor_plate), «Двойной бак» (double_tank)
 * и «Лазерный баллистик» (laser_ballistics). Набор фиксирован и берётся из BOOSTER_IDS,
 * чтобы не зависеть от rng и порядка наград.
 */
export const CALENDAR_DAY_3_BOOSTERS: readonly BoosterId[] = BOOSTER_IDS.filter((id) =>
  CALENDAR_DAY_3_BOOSTER_SET.has(id),
);

/** Семь дней календаря входа строго по extra.md §6.1. */
export const LOGIN_CALENDAR_REWARDS: readonly CalendarReward[] = [
  { day: 1, coins: 200, get label() { return tr('200 монет', '200 coins'); } },
  { day: 2, parts: 15, get label() { return tr('15 шестерёнок', '15 gears'); } },
  { day: 3, boosters: CALENDAR_DAY_3_BOOSTERS, get label() { return tr('3 бустера', '3 boosters'); } },
  { day: 4, coins: 500, get label() { return tr('500 монет', '500 coins'); } },
  { day: 5, gems: 10, get label() { return tr('10 кристаллов', '10 gems'); } },
  {
    day: 6,
    chestTier: 'epic',
    get label() {
      return tr('Эпический сундук', 'Epic Chest');
    },
  },
  {
    day: 7,
    chestTier: 'legendary',
    gems: 25,
    get label() {
      return tr('Легендарный сундук + 25 кристаллов', 'Legendary Chest + 25 Gems');
    },
  },
];

/** Награда конкретного дня 1..7; undefined вне диапазона. */
export function getCalendarReward(day: number): CalendarReward | undefined {
  return LOGIN_CALENDAR_REWARDS.find((reward) => reward.day === day);
}
