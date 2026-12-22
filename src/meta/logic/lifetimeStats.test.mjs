// Unit-тесты S3: чистая логика lifetimeStats (победа/поражение, clutchWins,
// maxWinStreak, покупки/апгрейды, монеты вне боя, интеграция с applyBattleResult).
// Запуск: node --test src/meta/logic/lifetimeStats.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultLifetimeStats, createDefaultProgress } from '../defaults.ts';
import { applyBattleResult } from './rewards.ts';
import {
  CLUTCH_WIN_HP_PERCENT_THRESHOLD,
  addLifetimeCoins,
  getLifetimeStatValue,
  recordTankBought,
  recordWeaponUpgrade,
  updateLifetimeStats,
} from './lifetimeStats.ts';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function makeStats(overrides = {}) {
  return {
    outcome: 'win',
    level: 1,
    weaponId: 'bazooka',
    damageDealt: 500,
    damageTaken: 100,
    turns: 5,
    durationSec: 60,
    maxPlayerHitStreak: 3,
    acidDrops: 0,
    barrelBlastsNearEnemy: 0,
    shotsFired: 5,
    directHits: 0,
    cratesCollected: 0,
    barrelsDestroyed: 0,
    fuelSpent: 100,
    distinctWeaponsUsed: 1,
    grenadeRicochetHits: 0,
    maxSingleShotDamage: 150,
    hpPercentAtEnd: 80,
    wonInSuddenDeath: false,
    ...overrides,
  };
}

function withLifetime(progress, patch) {
  return deepFreeze({
    ...progress,
    meta: {
      ...progress.meta,
      lifetimeStats: { ...progress.meta.lifetimeStats, ...patch },
    },
  });
}

test('дефолтная lifetimeStats: все 10 полей равны нулю', () => {
  assert.deepEqual(createDefaultLifetimeStats(), {
    wins: 0,
    maxWinStreak: 0,
    acidKills: 0,
    directHits: 0,
    barrelsDestroyed: 0,
    cratesCollected: 0,
    totalCoinsEarned: 0,
    clutchWins: 0,
    tanksBought: 0,
    weaponUpgrades: 0,
  });
  assert.equal(CLUTCH_WIN_HP_PERCENT_THRESHOLD, 15);
});

test('updateLifetimeStats: победа накапливает метрики, maxWinStreak и clutchWins', () => {
  const start = withLifetime(createDefaultProgress(), {
    wins: 2,
    maxWinStreak: 4,
    acidKills: 1,
    directHits: 10,
    barrelsDestroyed: 3,
    cratesCollected: 2,
    totalCoinsEarned: 500,
    clutchWins: 1,
    tanksBought: 2,
    weaponUpgrades: 7,
  });
  const progress = deepFreeze({ ...start, winStreak: 6 });
  const stats = makeStats({
    outcome: 'win',
    acidDrops: 2,
    directHits: 4,
    barrelsDestroyed: 3,
    cratesCollected: 1,
    hpPercentAtEnd: 10,
  });

  const next = updateLifetimeStats(progress, stats, 120);

  assert.deepEqual(next.meta.lifetimeStats, {
    wins: 3,
    maxWinStreak: 6,
    acidKills: 3,
    directHits: 14,
    barrelsDestroyed: 6,
    cratesCollected: 3,
    totalCoinsEarned: 620,
    clutchWins: 2,
    tanksBought: 2,
    weaponUpgrades: 7,
  });
  assert.equal(next.winStreak, 6);
  assert.equal(next.gems, start.gems);
  assert.deepEqual(progress.meta.lifetimeStats, start.meta.lifetimeStats, 'вход не мутирован');
  assert.equal(start.meta.lifetimeStats.wins, 2);

  // Серия меньше сохранённого максимума — maxWinStreak не уменьшается.
  const lowerStreak = updateLifetimeStats(deepFreeze({ ...start, winStreak: 2 }), stats, 0);
  assert.equal(lowerStreak.meta.lifetimeStats.maxWinStreak, 4);
});

test('updateLifetimeStats: clutchWins только при победе и строго hpPercentAtEnd < 15', () => {
  const base = deepFreeze({ ...createDefaultProgress(), winStreak: 1 });
  const at15 = updateLifetimeStats(base, makeStats({ hpPercentAtEnd: 15 }), 10);
  assert.equal(at15.meta.lifetimeStats.clutchWins, 0);
  const above = updateLifetimeStats(base, makeStats({ hpPercentAtEnd: 30 }), 10);
  assert.equal(above.meta.lifetimeStats.clutchWins, 0);
  const below = updateLifetimeStats(base, makeStats({ hpPercentAtEnd: 14.9 }), 10);
  assert.equal(below.meta.lifetimeStats.clutchWins, 1);
  const lowButLoss = updateLifetimeStats(
    deepFreeze({ ...base, winStreak: 0 }),
    makeStats({ outcome: 'lose', hpPercentAtEnd: 1 }),
    10,
  );
  assert.equal(lowButLoss.meta.lifetimeStats.clutchWins, 0);
  assert.equal(lowButLoss.meta.lifetimeStats.wins, 0);
  assert.equal(lowButLoss.meta.lifetimeStats.totalCoinsEarned, 10, 'монеты за поражение учитываются');
});

test('updateLifetimeStats: поражение не сбрасывает wins/maxWinStreak, монеты клампятся', () => {
  const start = withLifetime(createDefaultProgress(), {
    wins: 5,
    maxWinStreak: 7,
    totalCoinsEarned: 100,
  });
  const progress = deepFreeze({ ...start, winStreak: 0 });
  const next = updateLifetimeStats(
    progress,
    makeStats({
      outcome: 'lose',
      acidDrops: 1,
      directHits: 2,
      barrelsDestroyed: 1,
      cratesCollected: 3,
      hpPercentAtEnd: 0,
    }),
    15,
  );
  assert.equal(next.meta.lifetimeStats.wins, 5);
  assert.equal(next.meta.lifetimeStats.maxWinStreak, 7);
  assert.equal(next.meta.lifetimeStats.acidKills, 1);
  assert.equal(next.meta.lifetimeStats.directHits, 2);
  assert.equal(next.meta.lifetimeStats.barrelsDestroyed, 1);
  assert.equal(next.meta.lifetimeStats.cratesCollected, 3);
  assert.equal(next.meta.lifetimeStats.totalCoinsEarned, 115);
  assert.equal(next.meta.lifetimeStats.clutchWins, 0);

  const negativeCoins = updateLifetimeStats(progress, makeStats({ outcome: 'lose' }), -50);
  assert.equal(negativeCoins.meta.lifetimeStats.totalCoinsEarned, 100);

  const nanCoins = updateLifetimeStats(progress, makeStats({ outcome: 'lose' }), Number.NaN);
  assert.equal(nanCoins.meta.lifetimeStats.totalCoinsEarned, 100);
});

test('recordTankBought / recordWeaponUpgrade / addLifetimeCoins / getLifetimeStatValue', () => {
  const base = deepFreeze(createDefaultProgress());

  const bought = recordTankBought(base);
  assert.equal(bought.meta.lifetimeStats.tanksBought, 1);
  assert.equal(base.meta.lifetimeStats.tanksBought, 0);
  const boughtAgain = recordTankBought(bought);
  assert.equal(boughtAgain.meta.lifetimeStats.tanksBought, 2);

  const upgraded = recordWeaponUpgrade(base);
  assert.equal(upgraded.meta.lifetimeStats.weaponUpgrades, 1);
  const upgradedTwice = recordWeaponUpgrade(upgraded);
  assert.equal(upgradedTwice.meta.lifetimeStats.weaponUpgrades, 2);
  assert.equal(upgradedTwice.meta.lifetimeStats.tanksBought, 0);

  const withCoins = addLifetimeCoins(base, 250);
  assert.equal(withCoins.meta.lifetimeStats.totalCoinsEarned, 250);
  assert.equal(addLifetimeCoins(base, 0), base, 'ноль не меняет прогресс');
  assert.equal(addLifetimeCoins(base, -100), base, 'отрицательные монеты игнорируются');
  assert.equal(addLifetimeCoins(withCoins, 50).meta.lifetimeStats.totalCoinsEarned, 300);

  const progress = deepFreeze({
    ...base,
    meta: {
      ...base.meta,
      lifetimeStats: {
        ...base.meta.lifetimeStats,
        wins: 9,
        maxWinStreak: 4,
        acidKills: 2,
        directHits: 33,
        barrelsDestroyed: 6,
        cratesCollected: 7,
        totalCoinsEarned: 1234,
        clutchWins: 1,
        tanksBought: 2,
        weaponUpgrades: 8,
      },
    },
  });
  assert.equal(getLifetimeStatValue(progress, 'wins'), 9);
  assert.equal(getLifetimeStatValue(progress, 'maxWinStreak'), 4);
  assert.equal(getLifetimeStatValue(progress, 'acidKills'), 2);
  assert.equal(getLifetimeStatValue(progress, 'directHits'), 33);
  assert.equal(getLifetimeStatValue(progress, 'barrelsDestroyed'), 6);
  assert.equal(getLifetimeStatValue(progress, 'cratesCollected'), 7);
  assert.equal(getLifetimeStatValue(progress, 'totalCoinsEarned'), 1234);
  assert.equal(getLifetimeStatValue(progress, 'clutchWins'), 1);
  assert.equal(getLifetimeStatValue(progress, 'tanksBought'), 2);
  assert.equal(getLifetimeStatValue(progress, 'weaponUpgrades'), 8);
});

test('интеграция: applyBattleResult → updateLifetimeStats (серия побед, поражение)', () => {
  const now = 1_700_000_000_000;
  let progress = createDefaultProgress();
  const winStats = makeStats({
    outcome: 'win',
    acidDrops: 1,
    directHits: 3,
    barrelsDestroyed: 2,
    cratesCollected: 1,
    hpPercentAtEnd: 10,
  });

  const first = applyBattleResult(progress, winStats, now);
  progress = updateLifetimeStats(first.progress, winStats, first.summary.coins);
  assert.equal(progress.winStreak, 1);
  assert.equal(progress.meta.lifetimeStats.wins, 1);
  assert.equal(progress.meta.lifetimeStats.maxWinStreak, 1);
  assert.equal(progress.meta.lifetimeStats.clutchWins, 1);
  assert.equal(progress.meta.lifetimeStats.acidKills, 1);
  assert.equal(progress.meta.lifetimeStats.directHits, 3);
  assert.equal(progress.meta.lifetimeStats.barrelsDestroyed, 2);
  assert.equal(progress.meta.lifetimeStats.cratesCollected, 1);
  assert.equal(progress.meta.lifetimeStats.totalCoinsEarned, first.summary.coins);

  const second = applyBattleResult(progress, winStats, now);
  progress = updateLifetimeStats(second.progress, winStats, second.summary.coins);
  assert.equal(progress.winStreak, 2);
  assert.equal(progress.meta.lifetimeStats.wins, 2);
  assert.equal(progress.meta.lifetimeStats.maxWinStreak, 2);
  assert.equal(progress.meta.lifetimeStats.clutchWins, 2);
  assert.equal(progress.meta.lifetimeStats.acidKills, 2);
  assert.equal(
    progress.meta.lifetimeStats.totalCoinsEarned,
    first.summary.coins + second.summary.coins,
  );

  const loseStats = makeStats({ outcome: 'lose', hpPercentAtEnd: 0 });
  const third = applyBattleResult(progress, loseStats, now);
  progress = updateLifetimeStats(third.progress, loseStats, third.summary.coins);
  assert.equal(progress.winStreak, 0);
  assert.equal(progress.meta.lifetimeStats.wins, 2, 'поражение не увеличивает wins');
  assert.equal(progress.meta.lifetimeStats.maxWinStreak, 2, 'максимальная серия сохраняется');
  assert.equal(progress.meta.lifetimeStats.clutchWins, 2);
  assert.equal(
    progress.meta.lifetimeStats.totalCoinsEarned,
    first.summary.coins + second.summary.coins + third.summary.coins,
  );
});
