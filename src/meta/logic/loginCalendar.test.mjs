// Unit-тесты чистой логики 7-дневного календаря входа (node --test).
// Запуск: node --test src/meta/logic/loginCalendar.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import { BOOSTER_IDS } from '../types.ts';
import {
  CALENDAR_DAY_3_BOOSTERS,
  LOGIN_CALENDAR_DAYS,
  LOGIN_CALENDAR_REWARDS,
  getCalendarReward,
} from '../config/calendar.ts';
import { applyChestLoot, generateChestLoot } from './rewards.ts';
import { getLocalDateString } from './missions.ts';
import { claimLoginReward, getLoginCalendarState } from './loginCalendar.ts';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function freeze(value) {
  return deepFreeze(value);
}

function seededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function localDay(year, month, day, hour = 12, minute = 0) {
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

function progressWithLogin(lastLoginClaimDate, loginStreakDay, extra = {}) {
  const base = createDefaultProgress();
  return {
    ...base,
    ...extra,
    meta: {
      ...base.meta,
      ...(extra.meta ?? {}),
      lastLoginClaimDate,
      loginStreakDay,
    },
  };
}

// ---------------------------------------------------------------------------
// Конфиг календаря
// ---------------------------------------------------------------------------

test('calendar config: 7 дней строго по extra.md §6.1', () => {
  assert.equal(LOGIN_CALENDAR_DAYS, 7);
  assert.equal(LOGIN_CALENDAR_REWARDS.length, 7);
  assert.deepEqual(
    LOGIN_CALENDAR_REWARDS.map((reward) => reward.day),
    [1, 2, 3, 4, 5, 6, 7],
  );

  const day1 = getCalendarReward(1);
  assert.equal(day1.coins, 200);
  assert.equal(day1.parts, undefined);
  assert.equal(day1.gems, undefined);
  assert.equal(day1.chest, undefined);

  const day2 = getCalendarReward(2);
  assert.equal(day2.parts, 15);
  assert.equal(day2.coins, undefined);
  assert.equal(day2.gems, undefined);

  const day3 = getCalendarReward(3);
  assert.equal(day3.boosters.length, 3);
  assert.deepEqual([...day3.boosters], [...CALENDAR_DAY_3_BOOSTERS]);
  assert.deepEqual([...CALENDAR_DAY_3_BOOSTERS], [
    'armor_plate',
    'double_tank',
    'laser_ballistics',
  ]);
  assert.equal(new Set(CALENDAR_DAY_3_BOOSTERS).size, 3);
  for (const boosterId of CALENDAR_DAY_3_BOOSTERS) {
    assert.ok(BOOSTER_IDS.includes(boosterId));
  }

  assert.equal(getCalendarReward(4).coins, 500);
  assert.equal(getCalendarReward(5).gems, 10);

  const day6 = getCalendarReward(6);
  assert.equal(day6.chest, 'heroic');
  assert.equal(day6.gems, undefined);
  assert.equal(day6.coins, undefined);

  const day7 = getCalendarReward(7);
  assert.equal(day7.chest, 'epic');
  assert.equal(day7.gems, 25);

  for (const day of [0, 8, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(getCalendarReward(day), undefined);
  }
});

// ---------------------------------------------------------------------------
// Состояние стрика
// ---------------------------------------------------------------------------

test('getLoginCalendarState: новый игрок — день 1 доступен, стрик не сломан', () => {
  const progress = freeze(createDefaultProgress());
  const now = localDay(2026, 1, 10);
  const state = getLoginCalendarState(progress, now);
  assert.equal(state.dayToClaim, 1);
  assert.equal(state.canClaim, true);
  assert.equal(state.isStreakBroken, false);
  assert.equal(state.rewards, LOGIN_CALENDAR_REWARDS);
  assert.equal(progress.meta.lastLoginClaimDate, '');
  assert.equal(progress.meta.loginStreakDay, 1);
});

test('getLoginCalendarState: последовательные дни, сброс после дня 7 и при пропуске', () => {
  // День 3 получен 10 февраля 2026.
  const base = freeze(progressWithLogin('2026-02-10', 3, { coins: 5 }));

  const sameDay = getLoginCalendarState(base, localDay(2026, 2, 10, 23));
  assert.equal(sameDay.dayToClaim, 4);
  assert.equal(sameDay.canClaim, false);
  assert.equal(sameDay.isStreakBroken, false);

  const nextDay = getLoginCalendarState(base, localDay(2026, 2, 11, 0, 1));
  assert.equal(nextDay.dayToClaim, 4);
  assert.equal(nextDay.canClaim, true);
  assert.equal(nextDay.isStreakBroken, false);

  // Пропущен 11-й, зашли 12-го: разрыв 2 дня → сброс на день 1.
  const missed = getLoginCalendarState(base, localDay(2026, 2, 12, 9));
  assert.equal(missed.dayToClaim, 1);
  assert.equal(missed.canClaim, true);
  assert.equal(missed.isStreakBroken, true);
  assert.deepEqual(base, progressWithLogin('2026-02-10', 3, { coins: 5 }));

  // День 7 получен вчера — сегодня новый цикл с дня 1, без «поломки».
  const afterSeven = freeze(progressWithLogin('2026-02-16', 7));
  const newCycle = getLoginCalendarState(afterSeven, localDay(2026, 2, 17));
  assert.equal(newCycle.dayToClaim, 1);
  assert.equal(newCycle.canClaim, true);
  assert.equal(newCycle.isStreakBroken, false);

  // После дня 7 и пропуска дня — день 1, стрик помечен сломанным.
  const brokenAfterSeven = getLoginCalendarState(afterSeven, localDay(2026, 2, 18));
  assert.equal(brokenAfterSeven.dayToClaim, 1);
  assert.equal(brokenAfterSeven.canClaim, true);
  assert.equal(brokenAfterSeven.isStreakBroken, true);

  // Откат часов назад не даёт получить награду повторно.
  const future = freeze(progressWithLogin('2026-02-20', 2));
  const rollback = getLoginCalendarState(future, localDay(2026, 2, 18));
  assert.equal(rollback.canClaim, false);
  assert.equal(rollback.dayToClaim, 3);
  assert.equal(rollback.isStreakBroken, false);
});

// ---------------------------------------------------------------------------
// Полный цикл 1..7 и повторный клейм
// ---------------------------------------------------------------------------

test('claimLoginReward: дни 1..7 подряд, сундуки 6/7 через лут, повторно в тот же день нельзя', () => {
  let progress = freeze(createDefaultProgress());
  const startDate = new Date(2026, 0, 10, 12, 0, 0, 0); // 10 января 2026, локально

  const dayNow = (day) =>
    new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() + day - 1,
      12,
      0,
      0,
      0,
    ).getTime();

  // День 1: 200 монет.
  let state = getLoginCalendarState(progress, dayNow(1));
  assert.equal(state.dayToClaim, 1);
  assert.equal(state.canClaim, true);
  let result = claimLoginReward(progress, dayNow(1), seededRng(101));
  assert.equal(result.ok, true);
  assert.deepEqual(result.reward, LOGIN_CALENDAR_REWARDS[0]);
  assert.equal(result.loot, undefined);
  assert.equal(result.progress.coins, 200);
  assert.equal(result.progress.parts, 0);
  assert.equal(result.progress.gems, 0);
  assert.equal(result.progress.meta.loginStreakDay, 1);
  assert.equal(result.progress.meta.lastLoginClaimDate, getLocalDateString(dayNow(1)));
  progress = result.progress;

  // Повторный клейм в тот же день запрещён и не меняет ссылку.
  const repeat = claimLoginReward(progress, localDay(2026, 1, 10, 23), seededRng(999));
  assert.equal(repeat.ok, false);
  assert.equal(repeat.progress, progress);
  assert.equal(repeat.reward, undefined);
  assert.equal(repeat.loot, undefined);
  assert.equal(repeat.progress.coins, 200);

  // День 2: 15 шестерёнок.
  state = getLoginCalendarState(progress, dayNow(2));
  assert.equal(state.dayToClaim, 2);
  result = claimLoginReward(progress, dayNow(2), seededRng(102));
  assert.equal(result.ok, true);
  assert.equal(result.loot, undefined);
  assert.equal(result.progress.coins, 200);
  assert.equal(result.progress.parts, 15);
  assert.equal(result.progress.meta.loginStreakDay, 2);
  progress = result.progress;

  // День 3: 3 фиксированных бустера (по одному каждого).
  state = getLoginCalendarState(progress, dayNow(3));
  assert.equal(state.dayToClaim, 3);
  result = claimLoginReward(progress, dayNow(3), seededRng(103));
  assert.equal(result.ok, true);
  assert.equal(result.loot, undefined);
  assert.deepEqual(result.progress.meta.boostersInventory, {
    armor_plate: 1,
    double_tank: 1,
    laser_ballistics: 1,
  });
  assert.equal(result.progress.meta.loginStreakDay, 3);
  progress = result.progress;

  // День 4: 500 монет.
  result = claimLoginReward(progress, dayNow(4), seededRng(104));
  assert.equal(result.ok, true);
  assert.equal(result.loot, undefined);
  assert.equal(result.progress.coins, 700);
  assert.equal(result.progress.meta.loginStreakDay, 4);
  progress = result.progress;

  // День 5: 10 кристаллов.
  result = claimLoginReward(progress, dayNow(5), seededRng(105));
  assert.equal(result.ok, true);
  assert.equal(result.loot, undefined);
  assert.equal(result.progress.gems, 10);
  assert.equal(result.progress.meta.loginStreakDay, 5);
  progress = result.progress;

  // День 6: героический сундук без списания кристаллов, лут детерминирован rng.
  state = getLoginCalendarState(progress, dayNow(6));
  assert.equal(state.dayToClaim, 6);
  const beforeDay6 = progress;
  const expectedLoot6 = generateChestLoot('heroic', beforeDay6, seededRng(106));
  result = claimLoginReward(beforeDay6, dayNow(6), seededRng(106));
  assert.equal(result.ok, true);
  assert.equal(result.reward.chest, 'heroic');
  assert.equal(result.loot.length, 3);
  assert.deepEqual(result.loot, expectedLoot6);
  assert.equal(result.progress.gems, 10); // цена сундука не списана
  assert.equal(result.progress.coins, beforeDay6.coins + expectedLoot6[0].amount);
  const expectedProgress6 = applyChestLoot(beforeDay6, expectedLoot6);
  assert.deepEqual(result.progress, {
    ...expectedProgress6,
    meta: {
      ...expectedProgress6.meta,
      loginStreakDay: 6,
      lastLoginClaimDate: getLocalDateString(dayNow(6)),
    },
  });
  progress = result.progress;

  // День 7: эпический сундук + 25 кристаллов (лут тоже без списания).
  state = getLoginCalendarState(progress, dayNow(7));
  assert.equal(state.dayToClaim, 7);
  const beforeDay7 = progress;
  const withBonusGems = { ...beforeDay7, gems: beforeDay7.gems + 25 };
  const expectedLoot7 = generateChestLoot('epic', withBonusGems, seededRng(107));
  result = claimLoginReward(beforeDay7, dayNow(7), seededRng(107));
  assert.equal(result.ok, true);
  assert.equal(result.reward.chest, 'epic');
  assert.equal(result.reward.gems, 25);
  assert.equal(result.loot.length, 3);
  assert.deepEqual(result.loot, expectedLoot7);
  assert.equal(result.progress.gems, beforeDay7.gems + 25);
  assert.equal(result.progress.meta.loginStreakDay, 7);
  const expectedProgress7 = applyChestLoot(withBonusGems, expectedLoot7);
  assert.deepEqual(result.progress, {
    ...expectedProgress7,
    meta: {
      ...expectedProgress7.meta,
      loginStreakDay: 7,
      lastLoginClaimDate: getLocalDateString(dayNow(7)),
    },
  });
  progress = result.progress;

  // В день получения 7-го дня повторно нельзя, dayToClaim уже указывает на день 1.
  const sameDayAfterSeven = getLoginCalendarState(progress, dayNow(7));
  assert.equal(sameDayAfterSeven.canClaim, false);
  assert.equal(sameDayAfterSeven.dayToClaim, 1);
  assert.equal(sameDayAfterSeven.isStreakBroken, false);

  // На следующий день — новый цикл с дня 1.
  state = getLoginCalendarState(progress, dayNow(8));
  assert.equal(state.dayToClaim, 1);
  assert.equal(state.canClaim, true);
  assert.equal(state.isStreakBroken, false);
  const day8Base = freeze(progress);
  const day8 = claimLoginReward(day8Base, dayNow(8), seededRng(108));
  assert.equal(day8.ok, true);
  assert.equal(day8.reward.day, 1);
  assert.equal(day8.progress.coins, day8Base.coins + 200);
  assert.equal(day8.progress.meta.loginStreakDay, 1);
  assert.equal(day8.progress.meta.lastLoginClaimDate, getLocalDateString(dayNow(8)));
});

test('claimLoginReward: пропуск дня сбрасывает стрик на день 1 и снова выдаёт 200 монет', () => {
  const day1 = freeze(progressWithLogin('2026-03-10', 1));
  const claimedDay2 = claimLoginReward(day1, localDay(2026, 3, 11), seededRng(1));
  assert.equal(claimedDay2.ok, true);
  assert.equal(claimedDay2.reward.day, 2);
  assert.equal(claimedDay2.progress.meta.loginStreakDay, 2);
  assert.equal(claimedDay2.progress.parts, 15);

  // 12 марта пропущено, заход 13 марта.
  const base = freeze(claimedDay2.progress);
  const state = getLoginCalendarState(base, localDay(2026, 3, 13));
  assert.equal(state.dayToClaim, 1);
  assert.equal(state.canClaim, true);
  assert.equal(state.isStreakBroken, true);

  const claimed = claimLoginReward(base, localDay(2026, 3, 13), seededRng(2));
  assert.equal(claimed.ok, true);
  assert.equal(claimed.reward.day, 1);
  assert.equal(claimed.progress.coins, base.coins + 200);
  assert.equal(claimed.progress.parts, 15);
  assert.equal(claimed.progress.meta.loginStreakDay, 1);
  assert.equal(claimed.progress.meta.lastLoginClaimDate, '2026-03-13');
  assert.equal(claimed.loot, undefined);

  // Следующий день 14 марта — уже день 2 без поломки стрика.
  const nextState = getLoginCalendarState(claimed.progress, localDay(2026, 3, 14));
  assert.equal(nextState.dayToClaim, 2);
  assert.equal(nextState.canClaim, true);
  assert.equal(nextState.isStreakBroken, false);
});

test('claimLoginReward: день 3 добавляет бустеры к существующему инвентарю и не трогает остальное', () => {
  const base = freeze(
    progressWithLogin('2026-04-10', 2, {
      coins: 42,
      parts: 7,
      gems: 3,
      meta: {
        boostersInventory: { armor_plate: 2, repair_kit: 1 },
        equippedBoosters: ['repair_kit'],
      },
    }),
  );
  const result = claimLoginReward(base, localDay(2026, 4, 11), seededRng(5));
  assert.equal(result.ok, true);
  assert.equal(result.reward.day, 3);
  assert.equal(result.progress.coins, 42);
  assert.equal(result.progress.parts, 7);
  assert.equal(result.progress.gems, 3);
  assert.deepEqual(result.progress.meta.boostersInventory, {
    armor_plate: 3,
    repair_kit: 1,
    double_tank: 1,
    laser_ballistics: 1,
  });
  assert.deepEqual(result.progress.meta.equippedBoosters, ['repair_kit']);
  assert.equal(result.progress.meta.loginStreakDay, 3);
  assert.equal(result.progress.meta.lastLoginClaimDate, '2026-04-11');
  assert.deepEqual(base.meta.boostersInventory, { armor_plate: 2, repair_kit: 1 });
});

test('claimLoginReward: локальная граница суток и откат часов', () => {
  const lateNight = localDay(2026, 5, 1, 23, 59);
  const justAfterMidnight = localDay(2026, 5, 2, 0, 0);
  const base = freeze(createDefaultProgress());

  const first = claimLoginReward(base, lateNight, seededRng(9));
  assert.equal(first.ok, true);
  assert.equal(first.progress.meta.lastLoginClaimDate, '2026-05-01');

  // Через минуту после полуночи это уже следующий локальный день.
  const nextState = getLoginCalendarState(first.progress, justAfterMidnight);
  assert.equal(nextState.dayToClaim, 2);
  assert.equal(nextState.canClaim, true);
  assert.equal(nextState.isStreakBroken, false);

  // А если часы откатили на 23:30 того же дня — повторно не выдаём.
  const rollbackNow = localDay(2026, 5, 1, 23, 30);
  const rollbackState = getLoginCalendarState(first.progress, rollbackNow);
  assert.equal(rollbackState.canClaim, false);
  assert.equal(rollbackState.dayToClaim, 2);
  const repeat = claimLoginReward(first.progress, rollbackNow, seededRng(10));
  assert.equal(repeat.ok, false);
  assert.equal(repeat.progress, first.progress);
});

test('claimLoginReward: лут сундука дня 6 детерминирован при одинаковом rng', () => {
  const base = freeze(progressWithLogin('2026-06-05', 5));
  const now = localDay(2026, 6, 6);
  const first = claimLoginReward(base, now, seededRng(77));
  const second = claimLoginReward(base, now, seededRng(77));
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.deepEqual(first.loot, second.loot);
  assert.deepEqual(first.progress, second.progress);
  assert.equal(first.loot.length, 3);
  assert.equal(base.coins, 0);
  assert.equal(base.meta.boostersInventory.armor_plate, undefined);
});
