// Чистая логика 7-дневного календаря входа TopTanks (extra.md §6.1):
// состояние стрика по локальной дате, выдача награды 1 раз в день,
// сброс на день 1 после пропуска (>1 дн.) или после 7-го дня.
// Без Phaser/DOM; вход не мутируется, rng инъектируется для тестов.

import {
  LOGIN_CALENDAR_DAYS,
  LOGIN_CALENDAR_REWARDS,
  getCalendarReward,
} from '../config/calendar.ts';
import type { CalendarReward } from '../config/calendar.ts';
import { getLocalDateString } from './missions.ts';
import { applyChestLoot, generateChestLoot } from './rewards.ts';
import type { Rng } from './rewards.ts';
import type { GameProgress, LootCard } from '../types.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Состояние календаря для UI: какой день доступен/следующий и сломан ли стрик. */
export interface LoginCalendarState {
  /** День 1..7, который можно забрать (или следующий в цикле, если сегодня уже забрано). */
  dayToClaim: number;
  canClaim: boolean;
  /** true, если был пропущен хотя бы один день (>1 дн. разрыв) — стрик сброшен на день 1. */
  isStreakBroken: boolean;
  rewards: readonly CalendarReward[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/** Переводит YYYY-MM-DD в номер календарного дня (UTC-полночь) для разницы дат. */
function parseDateToDayNumber(dateString: string): number | null {
  if (!DATE_PATTERN.test(dateString)) {
    return null;
  }
  const [yearText, monthText, dayText] = dateString.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(utc / DAY_MS);
}

function getNextCycleDay(day: number): number {
  return day >= LOGIN_CALENDAR_DAYS ? 1 : day + 1;
}

/**
 * Семантика loginStreakDay: 1..7 — номер последнего полученного дня
 * (дефолт 1); lastLoginClaimDate='' — ещё ничего не получал, первый клейм = день 1.
 * Пропуск дня (>1 дн. разрыв) или день 7 → следующий клейм снова день 1.
 * Если сегодня уже получали (или часы откатили назад) — canClaim=false,
 * dayToClaim указывает следующий день цикла.
 */
export function getLoginCalendarState(progress: GameProgress, nowMs: number): LoginCalendarState {
  const today = getLocalDateString(nowMs);
  const todayNumber = parseDateToDayNumber(today);
  const meta = progress.meta;
  const lastDate = meta.lastLoginClaimDate;
  const lastDay = clamp(Math.floor(finiteOr(meta.loginStreakDay, 1)), 1, LOGIN_CALENDAR_DAYS);
  const rewards = LOGIN_CALENDAR_REWARDS;

  if (!lastDate) {
    return { dayToClaim: 1, canClaim: true, isStreakBroken: false, rewards };
  }
  const lastNumber = parseDateToDayNumber(lastDate);
  if (lastNumber === null || todayNumber === null) {
    return { dayToClaim: 1, canClaim: true, isStreakBroken: false, rewards };
  }

  const gap = todayNumber - lastNumber;
  if (gap <= 0) {
    return {
      dayToClaim: getNextCycleDay(lastDay),
      canClaim: false,
      isStreakBroken: false,
      rewards,
    };
  }
  if (gap === 1) {
    if (lastDay >= LOGIN_CALENDAR_DAYS) {
      return { dayToClaim: 1, canClaim: true, isStreakBroken: false, rewards };
    }
    return { dayToClaim: lastDay + 1, canClaim: true, isStreakBroken: false, rewards };
  }
  return { dayToClaim: 1, canClaim: true, isStreakBroken: true, rewards };
}

/** Начисляет валюты и бустеры дня (без сундука); вход не мутируется. */
function applyCalendarRewardCurrencies(
  progress: GameProgress,
  reward: CalendarReward,
): GameProgress {
  const meta = progress.meta;
  let boostersInventory = meta.boostersInventory;
  if (reward.boosters && reward.boosters.length > 0) {
    boostersInventory = { ...meta.boostersInventory };
    for (const boosterId of reward.boosters) {
      const current = boostersInventory[boosterId];
      const safeCurrent = Number.isFinite(current) ? Math.max(0, Math.floor(current)) : 0;
      boostersInventory[boosterId] = safeCurrent + 1;
    }
  }
  const coins = reward.coins ?? 0;
  const parts = reward.parts ?? 0;
  const gems = reward.gems ?? 0;
  if (coins === 0 && parts === 0 && gems === 0 && boostersInventory === meta.boostersInventory) {
    return progress;
  }
  return {
    ...progress,
    coins: progress.coins + coins,
    parts: progress.parts + parts,
    gems: progress.gems + gems,
    meta:
      boostersInventory === meta.boostersInventory ? meta : { ...meta, boostersInventory },
  };
}

/**
 * Забирает награду текущего дня календаря (идемпотентно 1 раз в локальный день).
 * Валюты/бустеры начисляются напрямую; для сундуков дней 6/7 лут генерируется
 * через generateChestLoot + applyChestLoot без списания кристаллов (openChest не зовём)
 * и возвращается в loot для UI. Обновляет loginStreakDay и lastLoginClaimDate.
 */
export function claimLoginReward(
  progress: GameProgress,
  nowMs: number,
  rng: Rng = Math.random,
): { progress: GameProgress; ok: boolean; reward?: CalendarReward; loot?: LootCard[] } {
  const state = getLoginCalendarState(progress, nowMs);
  if (!state.canClaim) {
    return { progress, ok: false };
  }
  const day = state.dayToClaim;
  const reward = getCalendarReward(day);
  if (!reward) {
    return { progress, ok: false };
  }

  let next = applyCalendarRewardCurrencies(progress, reward);
  let loot: LootCard[] | undefined;
  if (reward.chest) {
    loot = generateChestLoot(reward.chest, next, rng);
    next = applyChestLoot(next, loot);
  }
  next = {
    ...next,
    meta: {
      ...next.meta,
      loginStreakDay: day,
      lastLoginClaimDate: getLocalDateString(nowMs),
    },
  };

  if (loot) {
    return { progress: next, ok: true, reward: { ...reward }, loot };
  }
  return { progress: next, ok: true, reward: { ...reward } };
}
