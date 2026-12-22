// Чистая логика накопленной статистики lifetimeStats для многоуровневых ачивок.
// Вызывается ПОСЛЕ базового applyBattleResult: winStreak уже обновлён, монеты начислены.
// Вход не мутируется.

import type { BattleResultStats, GameProgress, LifetimeStats } from '../types.ts';
import type { AchievementTierMetric } from '../config/achievementsTiers.ts';

/** Порог HP в конце боя (строго меньше), при котором победа считается «на волоске». */
export const CLUTCH_WIN_HP_PERCENT_THRESHOLD = 15;

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function withLifetimeStats(progress: GameProgress, stats: LifetimeStats): GameProgress {
  return {
    ...progress,
    meta: {
      ...progress.meta,
      lifetimeStats: stats,
    },
  };
}

/**
 * Обновляет lifetimeStats по итогу боя.
 * Победа: wins +1, clutchWins +1 при hpPercentAtEnd < 15.
 * maxWinStreak = max(текущего значения, progress.winStreak после базового applyBattleResult).
 * Накопительные метрики прибавляются из BattleResultStats; монеты — max(0, coinsEarned).
 */
export function updateLifetimeStats(
  progress: GameProgress,
  stats: BattleResultStats,
  coinsEarned: number,
): GameProgress {
  const old = progress.meta.lifetimeStats;
  const win = stats.outcome === 'win';
  const hpPercent =
    Number.isFinite(stats.hpPercentAtEnd) ? stats.hpPercentAtEnd : Number.POSITIVE_INFINITY;
  const clutchWin = win && hpPercent < CLUTCH_WIN_HP_PERCENT_THRESHOLD;
  return withLifetimeStats(progress, {
    ...old,
    wins: toNonNegativeInt(old.wins) + (win ? 1 : 0),
    maxWinStreak: Math.max(
      toNonNegativeInt(old.maxWinStreak),
      toNonNegativeInt(progress.winStreak),
    ),
    acidKills: toNonNegativeInt(old.acidKills) + toNonNegativeInt(stats.acidDrops),
    directHits: toNonNegativeInt(old.directHits) + toNonNegativeInt(stats.directHits),
    barrelsDestroyed:
      toNonNegativeInt(old.barrelsDestroyed) + toNonNegativeInt(stats.barrelsDestroyed),
    cratesCollected:
      toNonNegativeInt(old.cratesCollected) + toNonNegativeInt(stats.cratesCollected),
    totalCoinsEarned: toNonNegativeInt(old.totalCoinsEarned) + toNonNegativeInt(coinsEarned),
    clutchWins: toNonNegativeInt(old.clutchWins) + (clutchWin ? 1 : 0),
    tanksBought: toNonNegativeInt(old.tanksBought),
    weaponUpgrades: toNonNegativeInt(old.weaponUpgrades),
  });
}

/** Учитывает покупку танка в ангаре (+1 к tanksBought). */
export function recordTankBought(progress: GameProgress): GameProgress {
  const old = progress.meta.lifetimeStats;
  return withLifetimeStats(progress, {
    ...old,
    tanksBought: toNonNegativeInt(old.tanksBought) + 1,
  });
}

/** Учитывает апгрейд пушки (+1 к weaponUpgrades). */
export function recordWeaponUpgrade(progress: GameProgress): GameProgress {
  const old = progress.meta.lifetimeStats;
  return withLifetimeStats(progress, {
    ...old,
    weaponUpgrades: toNonNegativeInt(old.weaponUpgrades) + 1,
  });
}

/** Начисляет монеты в totalCoinsEarned вне боя (награды миссий/сундуков); <= 0 игнорируется. */
export function addLifetimeCoins(progress: GameProgress, coins: number): GameProgress {
  const amount = toNonNegativeInt(coins);
  if (amount <= 0) {
    return progress;
  }
  const old = progress.meta.lifetimeStats;
  return withLifetimeStats(progress, {
    ...old,
    totalCoinsEarned: toNonNegativeInt(old.totalCoinsEarned) + amount,
  });
}

/** Безопасное текущее значение метрики lifetimeStats (неизвестное/битое → 0). */
export function getLifetimeStatValue(progress: GameProgress, metric: AchievementTierMetric): number {
  return toNonNegativeInt(progress.meta.lifetimeStats[metric]);
}
