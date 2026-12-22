// 7-дневный календарь входа TopTanks (extra.md §6.1): дни цикла и награды.
// Чистые данные и хелперы без Phaser/DOM.

import { BOOSTER_IDS } from '../types.ts';
import type { BoosterId, ChestKind } from '../types.ts';

/** Сколько дней в цикле календаря входа. */
export const LOGIN_CALENDAR_DAYS = 7;

/**
 * Награда одного дня календаря.
 * Валюты/бустеры начисляются напрямую, сундук (chest) — через generateChestLoot.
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
  /** Тип наградного сундука (дни 6–7), лут генерируется без списания кристаллов. */
  chest?: ChestKind;
}

const CALENDAR_DAY_3_BOOSTER_SET: ReadonlySet<BoosterId> = new Set<BoosterId>([
  'armor_plate',
  'double_tank',
  'laser_ballistics',
]);

/**
 * Бустеры дня 3: по одному «Бронепластина» (armor_plate), «Двойной бак» (double_tank)
 * и «Лазерный баллистик» (laser_ballistics). Набор фиксирован и берётся из BOOSTER_IDS,
 * чтобы не зависеть от rng и порядка наград.
 */
export const CALENDAR_DAY_3_BOOSTERS: readonly BoosterId[] = BOOSTER_IDS.filter((id) =>
  CALENDAR_DAY_3_BOOSTER_SET.has(id),
);

/** Семь дней календаря входа строго по extra.md §6.1. */
export const LOGIN_CALENDAR_REWARDS: readonly CalendarReward[] = [
  { day: 1, coins: 200, label: '200 монет' },
  { day: 2, parts: 15, label: '15 шестерёнок' },
  { day: 3, boosters: CALENDAR_DAY_3_BOOSTERS, label: '3 бустера' },
  { day: 4, coins: 500, label: '500 монет' },
  { day: 5, gems: 10, label: '10 кристаллов' },
  { day: 6, chest: 'heroic', label: 'Героический сундук' },
  { day: 7, chest: 'epic', gems: 25, label: 'Эпический сундук + 25 кристаллов' },
];

/** Награда конкретного дня 1..7; undefined вне диапазона. */
export function getCalendarReward(day: number): CalendarReward | undefined {
  return LOGIN_CALENDAR_REWARDS.find((reward) => reward.day === day);
}
