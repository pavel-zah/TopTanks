// Unit-тесты селекторов меню (node --test).
// Запуск: node --test src/meta/logic/selectors.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import { FREE_CHEST_BATTLES, FREE_CHEST_COOLDOWN_MS } from '../config/index.ts';
import { getLocalDateString } from './missions.ts';
import {
  getDailyMissionsSummary,
  getEquippedBoosterDefs,
  getEquippedBoosterIds,
  getLeagueSummary,
  getSkillLevel,
  getTankUnlockState,
  getWinStreakMultiplier,
  isHangarWeaponUnlocked,
  shouldShowAchievementTiersBadge,
  shouldShowAchievementsBadge,
  shouldShowBoostersBadge,
  shouldShowCalendarBadge,
  shouldShowHangarBadge,
  shouldShowMissionsBadge,
  shouldShowProgressBadge,
  shouldShowShopBadge,
  shouldShowSkillsBadge,
} from './selectors.ts';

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

test('shouldShowHangarBadge: хватает монет на апгрейд открытого танка', () => {
  let p = freeze(createDefaultProgress());
  assert.equal(shouldShowHangarBadge(p), false);

  p = freeze({ ...p, coins: 50 });
  assert.equal(shouldShowHangarBadge(p), true);

  p = freeze({ ...p, coins: 49 });
  assert.equal(shouldShowHangarBadge(p), false);

  // закрытый танк и максимальный уровень не считаются
  const base = createDefaultProgress();
  const maxed = freeze({
    ...base,
    coins: 100000,
    tanks: {
      ...base.tanks,
      avanguard: { ...base.tanks.avanguard, level: 20 },
    },
  });
  assert.equal(shouldShowHangarBadge(maxed), false);

  // открытый второй танк с доступным апгрейдом даёт точку
  const twoTanks = freeze({
    ...base,
    coins: 50,
    tanks: {
      ...base.tanks,
      avanguard: { ...base.tanks.avanguard, level: 20 },
      cryo: { ...base.tanks.cryo, unlocked: true },
    },
  });
  assert.equal(shouldShowHangarBadge(twoTanks), true);
});

test('shouldShowShopBadge: готов бесплатный сундук (кулдаун или 3 боя)', () => {
  const base = createDefaultProgress();
  assert.equal(shouldShowShopBadge(base, 0), true);
  const opened = { ...base, lastFreeChestAt: 1000, freeChestBattles: 0 };
  assert.equal(shouldShowShopBadge(opened, 1000), false);
  assert.equal(shouldShowShopBadge(opened, 1000 + FREE_CHEST_COOLDOWN_MS - 1), false);
  assert.equal(shouldShowShopBadge(opened, 1000 + FREE_CHEST_COOLDOWN_MS), true);
  assert.equal(
    shouldShowShopBadge({ ...opened, freeChestBattles: FREE_CHEST_BATTLES - 1 }, 1500),
    false,
  );
  assert.equal(
    shouldShowShopBadge({ ...opened, freeChestBattles: FREE_CHEST_BATTLES }, 1500),
    true,
  );
});

test('shouldShowProgressBadge: есть доступная незабранная награда шкалы', () => {
  const base = createDefaultProgress();
  assert.equal(shouldShowProgressBadge(base), true);
  const claimed = freeze({ ...base, claimedProgressLevels: [1] });
  assert.equal(shouldShowProgressBadge(claimed), false);
  const level2 = freeze({ ...claimed, playerLevel: 2 });
  assert.equal(shouldShowProgressBadge(level2), true);
});

test('shouldShowAchievementsBadge: достижение достигнуто и не забрано', () => {
  const base = createDefaultProgress();
  assert.equal(shouldShowAchievementsBadge(base), false);
  const ready = freeze({
    ...base,
    achievements: { ...base.achievements, sniper: { progress: 3, claimed: false } },
  });
  assert.equal(shouldShowAchievementsBadge(ready), true);
  const done = freeze({
    ...base,
    achievements: { ...base.achievements, sniper: { progress: 3, claimed: true } },
  });
  assert.equal(shouldShowAchievementsBadge(done), false);
});

test('getWinStreakMultiplier: 1 / 1.2 (3+) / 1.5 (5+)', () => {
  const base = createDefaultProgress();
  const cases = [
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1.2],
    [4, 1.2],
    [5, 1.5],
    [10, 1.5],
  ];
  for (const [winStreak, expected] of cases) {
    assert.equal(getWinStreakMultiplier({ ...base, winStreak }), expected);
  }
});

test('isHangarWeaponUnlocked: слоты 0..3 сразу, 5-й за 2★, 6-й за 3★', () => {
  const base = createDefaultProgress();
  for (const weaponId of ['bazooka', 'grenade', 'airstrike', 'shotgun']) {
    assert.equal(isHangarWeaponUnlocked('avanguard', weaponId, base), true);
  }
  assert.equal(isHangarWeaponUnlocked('avanguard', 'mortar', base), false);
  assert.equal(isHangarWeaponUnlocked('avanguard', 'laser', base), false);

  const stars2 = freeze({
    ...base,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, stars: 2 } },
  });
  assert.equal(isHangarWeaponUnlocked('avanguard', 'mortar', stars2), true);
  assert.equal(isHangarWeaponUnlocked('avanguard', 'laser', stars2), false);

  const stars3 = freeze({
    ...stars2,
    tanks: { ...stars2.tanks, avanguard: { ...stars2.tanks.avanguard, stars: 3 } },
  });
  assert.equal(isHangarWeaponUnlocked('avanguard', 'laser', stars3), true);

  assert.equal(isHangarWeaponUnlocked('avanguard', 'ice_shell', base), false);
  assert.equal(isHangarWeaponUnlocked('unknown', 'bazooka', base), false);
});

test('getTankUnlockState: owned / buyable / locked (Тир II с 3 уровня)', () => {
  const base = createDefaultProgress();
  assert.equal(getTankUnlockState('avanguard', base), 'owned');
  assert.equal(getTankUnlockState('cryo', base), 'locked');

  let p = freeze({ ...base, coins: 1000 });
  assert.equal(getTankUnlockState('cryo', p), 'buyable');

  p = freeze({ ...p, gems: 40, playerLevel: 2 });
  assert.equal(getTankUnlockState('groza', p), 'locked');

  p = freeze({ ...p, playerLevel: 3 });
  assert.equal(getTankUnlockState('groza', p), 'buyable');
  assert.equal(getTankUnlockState('titan', p), 'buyable');

  const owned = freeze({
    ...p,
    tanks: { ...p.tanks, cryo: { ...p.tanks.cryo, unlocked: true } },
  });
  assert.equal(getTankUnlockState('cryo', owned), 'owned');
  assert.equal(getTankUnlockState('unknown', base), 'locked');
});

function withMeta(progress, patch) {
  return freeze({ ...progress, meta: { ...progress.meta, ...patch } });
}

function makeMissions(entries) {
  return entries.map(([id, progress, target, claimed]) => ({
    id,
    progress,
    target,
    claimed,
  }));
}

test('миссии: getDailyMissionsSummary и shouldShowMissionsBadge', () => {
  const base = createDefaultProgress();
  assert.deepEqual(getDailyMissionsSummary(base), {
    completed: 0,
    total: 0,
    bonusReady: false,
    claimableCount: 0,
  });
  assert.equal(shouldShowMissionsBadge(base), false);

  const oneDone = withMeta(base, {
    dailyMissions: makeMissions([
      ['play2', 2, 2, false],
      ['win2', 1, 2, false],
      ['chests2', 0, 2, false],
    ]),
  });
  assert.deepEqual(getDailyMissionsSummary(oneDone), {
    completed: 1,
    total: 3,
    bonusReady: false,
    claimableCount: 1,
  });
  assert.equal(shouldShowMissionsBadge(oneDone), true);

  const oneClaimed = withMeta(oneDone, {
    dailyMissions: makeMissions([
      ['play2', 2, 2, true],
      ['win2', 1, 2, false],
      ['chests2', 0, 2, false],
    ]),
  });
  assert.equal(getDailyMissionsSummary(oneClaimed).claimableCount, 0);
  assert.equal(getDailyMissionsSummary(oneClaimed).bonusReady, false);
  assert.equal(shouldShowMissionsBadge(oneClaimed), false);

  const allDone = withMeta(base, {
    dailyMissions: makeMissions([
      ['play2', 2, 2, true],
      ['win2', 2, 2, true],
      ['chests2', 2, 2, true],
    ]),
  });
  assert.deepEqual(getDailyMissionsSummary(allDone), {
    completed: 3,
    total: 3,
    bonusReady: true,
    claimableCount: 0,
  });
  assert.equal(shouldShowMissionsBadge(allDone), true);

  const bonusClaimed = withMeta(allDone, { dailyBonusChestClaimed: true });
  assert.equal(getDailyMissionsSummary(bonusClaimed).bonusReady, false);
  assert.equal(shouldShowMissionsBadge(bonusClaimed), false);
});

test('календарь: shouldShowCalendarBadge по canClaim', () => {
  const base = createDefaultProgress();
  const now = new Date(2026, 0, 10, 12, 0, 0).getTime();
  const yesterday = new Date(2026, 0, 9, 12, 0, 0).getTime();

  assert.equal(shouldShowCalendarBadge(base, now), true);

  const claimedToday = withMeta(base, {
    lastLoginClaimDate: getLocalDateString(now),
    loginStreakDay: 1,
  });
  assert.equal(shouldShowCalendarBadge(claimedToday, now), false);

  const claimedYesterday = withMeta(base, {
    lastLoginClaimDate: getLocalDateString(yesterday),
    loginStreakDay: 2,
  });
  assert.equal(shouldShowCalendarBadge(claimedYesterday, now), true);
});

test('навыки/капитаны: shouldShowSkillsBadge', () => {
  const base = createDefaultProgress();
  assert.equal(shouldShowSkillsBadge(base), false);

  // Хватает на первый уровень навыка (150 монет + 5 деталей).
  assert.equal(shouldShowSkillsBadge(freeze({ ...base, coins: 150, parts: 5 })), true);
  assert.equal(shouldShowSkillsBadge(freeze({ ...base, coins: 149, parts: 5 })), false);

  // 3 уровень: бесплатный Сержант доступен к разблокировке.
  const level3 = freeze({ ...base, playerLevel: 3 });
  assert.equal(shouldShowSkillsBadge(level3), true);

  // Сержант открыт, но активный командир не выбран — предлагаем выбрать.
  const unlockedNoActive = withMeta(level3, { unlockedCaptains: ['sergeant'] });
  assert.equal(shouldShowSkillsBadge(unlockedNoActive), true);

  // Командир выбран, но нет ресурсов на навыки/новых капитанов — точки нет.
  const settled = withMeta(level3, {
    unlockedCaptains: ['sergeant'],
    activeCaptainId: 'sergeant',
  });
  assert.equal(shouldShowSkillsBadge(settled), false);

  // Хватает кристаллов на Шторма (15).
  const canBuyStorm = freeze({ ...settled, gems: 15 });
  assert.equal(shouldShowSkillsBadge(canBuyStorm), true);

  // До 3 уровня капитаны закрыты, даже если есть кристаллы.
  const lowLevelRich = freeze({ ...base, gems: 100 });
  assert.equal(shouldShowSkillsBadge(lowLevelRich), false);
});

test('ачивки-ступени: shouldShowAchievementTiersBadge', () => {
  const base = createDefaultProgress();
  assert.equal(shouldShowAchievementTiersBadge(base), false);
  const ready = withMeta(base, {
    lifetimeStats: { ...base.meta.lifetimeStats, wins: 5 },
  });
  assert.equal(shouldShowAchievementTiersBadge(ready), true);
  const claimed = withMeta(ready, { achievementTiers: { first_blood: 1 } });
  assert.equal(shouldShowAchievementTiersBadge(claimed), false);
});

test('бустеры: shouldShowBoostersBadge и helper-селекторы экипировки', () => {
  const base = createDefaultProgress();
  assert.equal(shouldShowBoostersBadge(base), false);
  assert.equal(shouldShowBoostersBadge(freeze({ ...base, coins: 79 })), false);
  assert.equal(shouldShowBoostersBadge(freeze({ ...base, coins: 80 })), true);

  const withBooster = withMeta(base, { boostersInventory: { repair_kit: 1 } });
  assert.equal(shouldShowBoostersBadge(withBooster), true);

  const equipped = withMeta(base, {
    boostersInventory: { armor_plate: 2, double_tank: 0, laser_ballistics: 1 },
    equippedBoosters: ['armor_plate', 'double_tank', 'laser_ballistics', 'armor_plate', 'unknown'],
  });
  assert.deepEqual(getEquippedBoosterIds(equipped), ['armor_plate', 'laser_ballistics']);
  const defs = getEquippedBoosterDefs(equipped);
  assert.deepEqual(
    defs.map((def) => def.id),
    ['armor_plate', 'laser_ballistics'],
  );
  assert.equal(defs[0].title, 'Бронепластина');
  assert.deepEqual(getEquippedBoosterIds(base), []);
  assert.deepEqual(getEquippedBoosterDefs(base), []);
});

test('helper-селекторы хаба: getSkillLevel и getLeagueSummary', () => {
  const base = createDefaultProgress();
  assert.equal(getSkillLevel(base, 'engineer'), 0);
  const withSkills = withMeta(base, { skills: { engineer: 3 } });
  assert.equal(getSkillLevel(withSkills, 'engineer'), 3);
  assert.equal(getSkillLevel(withSkills, 'unknown'), 0);

  const defaultLeague = getLeagueSummary(base);
  assert.equal(defaultLeague.leagueIndex, 0);
  assert.equal(defaultLeague.league.id, 'recruit');
  assert.equal(defaultLeague.trophies, 0);
  assert.ok(defaultLeague.rank >= 1 && defaultLeague.rank <= 20);

  const silver = withMeta(base, { leagueIndex: 2, trophies: 260 });
  const silverSummary = getLeagueSummary(silver);
  assert.equal(silverSummary.leagueIndex, 2);
  assert.equal(silverSummary.league.id, 'silver');
  assert.equal(silverSummary.league.name, 'Серебро');
  assert.equal(silverSummary.trophies, 260);
  assert.ok(silverSummary.rank >= 1 && silverSummary.rank <= 20);

  const clamped = withMeta(base, { leagueIndex: 99, trophies: -10 });
  const clampedSummary = getLeagueSummary(clamped);
  assert.equal(clampedSummary.leagueIndex, 5);
  assert.equal(clampedSummary.league.id, 'legend');
  assert.equal(clampedSummary.trophies, 0);
});
