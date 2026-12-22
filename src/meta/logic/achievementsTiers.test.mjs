// Unit-тесты S3: 3-ступенчатые достижения (конфиг + чистая логика клейма).
// Запуск: node --test src/meta/logic/achievementsTiers.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import { ACHIEVEMENT_TIER_IDS } from '../types.ts';
import {
  ACHIEVEMENT_STAGE_COUNT,
  ACHIEVEMENT_TIER_CATEGORY_LABELS,
  ACHIEVEMENT_TIER_DEFS,
  ACHIEVEMENT_TIER_NAMES,
  ACHIEVEMENT_TIER_ROMANS,
  getAchievementStageLabel,
  getAchievementTierDef,
} from '../config/achievementsTiers.ts';
import {
  claimAchievementTier,
  getAchievementOverallProgress,
  getAchievementTierState,
  getClaimableAchievementTiers,
} from './achievementsTiers.ts';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function withMetric(progress, metric, value, claimedById = {}) {
  return deepFreeze({
    ...progress,
    meta: {
      ...progress.meta,
      lifetimeStats: { ...progress.meta.lifetimeStats, [metric]: value },
      achievementTiers: { ...progress.meta.achievementTiers, ...claimedById },
    },
  });
}

const EXPECTED_DEFS = [
  ['first_blood', 'Первая кровь', 'wins', 'combat', 'Бой', [5, 25, 100], [5, 15, 40]],
  ['invincible', 'Непобедимый', 'maxWinStreak', 'combat', 'Бой', [3, 6, 10], [5, 15, 35]],
  ['acid_bath', 'Кислотная ванна', 'acidKills', 'style', 'Стиль', [1, 5, 20], [5, 15, 30]],
  ['sniper', 'Снайпер', 'directHits', 'style', 'Стиль', [15, 75, 250], [5, 10, 25]],
  [
    'demolitionist',
    'Подрывник',
    'barrelsDestroyed',
    'chaos',
    'Хаос',
    [5, 25, 100],
    [5, 12, 30],
  ],
  [
    'crate_hunter',
    'Охотник за дропом',
    'cratesCollected',
    'chaos',
    'Хаос',
    [5, 20, 60],
    [5, 10, 25],
  ],
  ['collector', 'Коллекционер', 'tanksBought', 'progress', 'Прогресс', [2, 3, 5], [10, 20, 50]],
  [
    'weapon_baron',
    'Оружейный барон',
    'weaponUpgrades',
    'progress',
    'Прогресс',
    [5, 15, 30],
    [5, 15, 35],
  ],
  [
    'magnate',
    'Магнат',
    'totalCoinsEarned',
    'progress',
    'Прогресс',
    [2000, 10000, 50000],
    [5, 15, 30],
  ],
  [
    'last_stand',
    'На волоске',
    'clutchWins',
    'survival',
    'Выживание',
    [1, 5, 15],
    [8, 15, 35],
  ],
];

test('конфиг: 10 достижений строго по таблице extra.md §4', () => {
  assert.equal(ACHIEVEMENT_TIER_DEFS.length, 10);
  assert.deepEqual(
    ACHIEVEMENT_TIER_DEFS.map((def) => def.id),
    [...ACHIEVEMENT_TIER_IDS],
  );
  assert.equal(ACHIEVEMENT_STAGE_COUNT, 3);
  assert.deepEqual([...ACHIEVEMENT_TIER_NAMES], ['Бронза', 'Серебро', 'Золото']);
  assert.deepEqual([...ACHIEVEMENT_TIER_ROMANS], ['I', 'II', 'III']);
  assert.equal(getAchievementStageLabel(0), 'I Бронза');
  assert.equal(getAchievementStageLabel(1), 'II Серебро');
  assert.equal(getAchievementStageLabel(2), 'III Золото');
  assert.equal(ACHIEVEMENT_TIER_CATEGORY_LABELS.combat, 'Бой');
  assert.equal(ACHIEVEMENT_TIER_CATEGORY_LABELS.survival, 'Выживание');

  EXPECTED_DEFS.forEach(([id, title, metric, category, categoryLabel, thresholds, rewards], i) => {
    const def = ACHIEVEMENT_TIER_DEFS[i];
    assert.equal(def.id, id);
    assert.equal(def.title, title);
    assert.equal(def.metric, metric);
    assert.equal(def.category, category);
    assert.equal(def.categoryLabel, categoryLabel);
    assert.equal(def.metricLabel.length > 0, true);
    assert.deepEqual([...def.thresholds], thresholds);
    assert.deepEqual([...def.rewards], rewards);
    assert.equal(def.thresholds.length, 3);
    assert.equal(def.rewards.length, 3);
    assert.equal(getAchievementTierDef(id), def);
  });

  assert.equal(getAchievementTierDef('unknown_achievement'), undefined);
});

test('все 10×3 порогов и наград: доступность и клейм каждой ступени', () => {
  for (const [id, , metric, , , thresholds, rewards] of EXPECTED_DEFS) {
    for (let stage = 0; stage < 3; stage += 1) {
      const threshold = thresholds[stage];
      const base = withMetric(createDefaultProgress(), metric, threshold - 1, {
        [id]: stage,
      });
      const before = getAchievementTierState(base, id);
      assert.equal(before.claimedTiers, stage);
      assert.equal(before.nextTierIndex, stage);
      assert.equal(before.value, threshold - 1);
      assert.equal(before.target, threshold);
      assert.equal(before.rewardGems, rewards[stage]);
      assert.equal(before.canClaim, false);
      assert.equal(before.isMaxed, false);

      const failed = claimAchievementTier(base, id);
      assert.equal(failed.ok, false);
      assert.equal(failed.progress, base, 'недоступный клейм возвращает исходный объект');

      const ready = withMetric(createDefaultProgress(), metric, threshold, { [id]: stage });
      const state = getAchievementTierState(ready, id);
      assert.equal(state.canClaim, true);
      assert.equal(state.target, threshold);

      const gemsBefore = ready.gems;
      const result = claimAchievementTier(ready, id);
      assert.equal(result.ok, true);
      assert.equal(result.tier, stage + 1);
      assert.equal(result.gems, rewards[stage]);
      assert.equal(result.progress.gems, gemsBefore + rewards[stage]);
      assert.equal(result.progress.meta.achievementTiers[id], stage + 1);
      assert.equal(ready.meta.achievementTiers[id] ?? 0, stage, 'вход не мутирован');
      assert.equal(ready.gems, gemsBefore, 'вход не мутирован');

      const after = getAchievementTierState(result.progress, id);
      assert.equal(after.claimedTiers, stage + 1);
      if (stage < 2) {
        assert.equal(after.nextTierIndex, stage + 1);
        assert.equal(after.target, thresholds[stage + 1]);
        assert.equal(after.rewardGems, rewards[stage + 1]);
        assert.equal(after.isMaxed, false);
        // значение threshold < thresholds[stage + 1], значит следующая ступень ещё закрыта
        assert.equal(after.canClaim, false);
      } else {
        assert.equal(after.isMaxed, true);
        assert.equal(after.nextTierIndex, null);
        assert.equal(after.target, null);
        assert.equal(after.rewardGems, 0);
        assert.equal(after.canClaim, false);
      }
    }
  }
});

test('цепочка Бронза→Серебро→Золото при достаточном значении и nextAvailable', () => {
  for (const [id, , metric, , , thresholds, rewards] of EXPECTED_DEFS) {
    const maxValue = thresholds[2];
    let progress = withMetric(createDefaultProgress(), metric, maxValue);
    const initialGems = progress.gems;

    const bronze = claimAchievementTier(progress, id);
    assert.equal(bronze.ok, true);
    assert.equal(bronze.tier, 1);
    assert.equal(bronze.gems, rewards[0]);
    assert.equal(bronze.nextAvailable, true, 'Серебро уже доступно сразу после Бронзы');
    progress = deepFreeze(bronze.progress);

    const silver = claimAchievementTier(progress, id);
    assert.equal(silver.ok, true);
    assert.equal(silver.tier, 2);
    assert.equal(silver.gems, rewards[1]);
    assert.equal(silver.nextAvailable, true, 'Золото уже доступно сразу после Серебра');
    progress = deepFreeze(silver.progress);

    const gold = claimAchievementTier(progress, id);
    assert.equal(gold.ok, true);
    assert.equal(gold.tier, 3);
    assert.equal(gold.gems, rewards[2]);
    assert.equal(gold.nextAvailable, false);
    progress = gold.progress;

    assert.equal(progress.gems, initialGems + rewards[0] + rewards[1] + rewards[2]);
    assert.equal(progress.meta.achievementTiers[id], 3);

    const maxed = getAchievementTierState(progress, id);
    assert.equal(maxed.isMaxed, true);
    assert.equal(maxed.claimedTiers, 3);
    assert.equal(maxed.nextTierIndex, null);
    assert.equal(maxed.target, null);
    assert.equal(maxed.canClaim, false);
    assert.equal(maxed.rewardGems, 0);

    const fourth = claimAchievementTier(progress, id);
    assert.equal(fourth.ok, false);
    assert.equal(fourth.progress, progress, 'повторный клейм идемпотентен');
    assert.equal(fourth.progress.gems, progress.gems);
  }
});

test('частичная цепочка: после Серебра nextAvailable=false, если до Золота не хватает', () => {
  const progress = withMetric(createDefaultProgress(), 'wins', 25);
  const bronze = claimAchievementTier(progress, 'first_blood');
  assert.equal(bronze.ok, true);
  assert.equal(bronze.nextAvailable, true);
  const silver = claimAchievementTier(deepFreeze(bronze.progress), 'first_blood');
  assert.equal(silver.ok, true);
  assert.equal(silver.tier, 2);
  assert.equal(silver.nextAvailable, false);
  const third = claimAchievementTier(deepFreeze(silver.progress), 'first_blood');
  assert.equal(third.ok, false);
  const state = getAchievementTierState(deepFreeze({ ...silver.progress, gems: 0 }), 'first_blood');
  assert.equal(state.claimedTiers, 2);
  assert.equal(state.nextTierIndex, 2);
  assert.equal(state.target, 100);
  assert.equal(state.canClaim, false);
});

test('getClaimableAchievementTiers и getAchievementOverallProgress', () => {
  let progress = deepFreeze(createDefaultProgress());
  assert.deepEqual(getClaimableAchievementTiers(progress), []);
  assert.deepEqual(getAchievementOverallProgress(progress), {
    claimedTiers: 0,
    totalTiers: 30,
    completedAchievements: 0,
    totalAchievements: 10,
    claimableAchievements: 0,
  });

  const stats = {
    ...progress.meta.lifetimeStats,
    wins: 5,
    directHits: 15,
    tanksBought: 2,
  };
  progress = deepFreeze({
    ...progress,
    meta: { ...progress.meta, lifetimeStats: stats },
  });
  assert.deepEqual(
    getClaimableAchievementTiers(progress),
    ['first_blood', 'sniper', 'collector'],
  );
  assert.deepEqual(getAchievementOverallProgress(progress), {
    claimedTiers: 0,
    totalTiers: 30,
    completedAchievements: 0,
    totalAchievements: 10,
    claimableAchievements: 3,
  });

  // Забираем Бронзу first_blood: значение 5 < 25, ступень больше не доступна.
  const afterClaim = claimAchievementTier(progress, 'first_blood');
  assert.equal(afterClaim.ok, true);
  assert.deepEqual(
    getClaimableAchievementTiers(afterClaim.progress),
    ['sniper', 'collector'],
  );

  // Значение 100+ позволяет пройти все 3 ступени first_blood.
  const maxed = withMetric(createDefaultProgress(), 'wins', 100);
  let current = maxed;
  for (let i = 0; i < 3; i += 1) {
    current = claimAchievementTier(current, 'first_blood').progress;
  }
  assert.deepEqual(getClaimableAchievementTiers(current), []);
  const overall = getAchievementOverallProgress(current);
  assert.equal(overall.claimedTiers, 3);
  assert.equal(overall.completedAchievements, 1);
  assert.equal(overall.claimableAchievements, 0);
});

test('битые значения achievementTiers клампятся в 0..3', () => {
  const base = withMetric(createDefaultProgress(), 'wins', 100, { first_blood: 99 });
  const state = getAchievementTierState(base, 'first_blood');
  assert.equal(state.claimedTiers, 3);
  assert.equal(state.isMaxed, true);
  assert.equal(claimAchievementTier(base, 'first_blood').ok, false);

  const negative = withMetric(createDefaultProgress(), 'wins', 5, { first_blood: -4 });
  const stateNegative = getAchievementTierState(negative, 'first_blood');
  assert.equal(stateNegative.claimedTiers, 0);
  assert.equal(stateNegative.canClaim, true);
});
