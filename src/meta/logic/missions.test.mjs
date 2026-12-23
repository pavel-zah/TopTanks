// Unit-тесты чистой логики ежедневных миссий (node --test).
// Запуск: node --test src/meta/logic/missions.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import { MISSION_IDS } from '../types.ts';
import {
  DAILY_BONUS_CHEST_REWARD,
  DAILY_MISSION_TEMPLATES,
  MISSION_CATEGORY_REWARDS,
  getDailyMissionTemplate,
  isMissionId,
} from '../missionsConfig.ts';
import { xpForPlayerLevel } from '../config/progression.ts';
import {
  DAILY_MISSIONS_COUNT,
  applyBattleProgressEvent,
  applyBattleStatsToMissions,
  applyMetaActionToMissions,
  claimDailyBonusChest,
  claimMissionReward,
  ensureDailyMissions,
  generateDailyMissions,
  getLocalDateString,
  getMissionProgressState,
  isDailyBonusReady,
  rerollDailyMission,
} from './missions.ts';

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

function fixedRng(value) {
  return () => value;
}

function localDay(year, month, day, hour = 12) {
  return new Date(year, month - 1, day, hour, 0, 0, 0).getTime();
}

function makeProgressWithMissions(ids, initial = {}) {
  const progress = createDefaultProgress();
  progress.meta.dailyMissions = ids.map((id) => {
    const template = getDailyMissionTemplate(id);
    assert.ok(template, `нет шаблона ${id}`);
    return {
      id,
      progress: 0,
      target: template.target,
      claimed: false,
      ...(initial[id] ?? {}),
    };
  });
  return progress;
}

function makeStats(overrides = {}) {
  return {
    outcome: 'win',
    level: 1,
    weaponId: 'bazooka',
    damageDealt: 0,
    damageTaken: 0,
    turns: 1,
    durationSec: 10,
    maxPlayerHitStreak: 0,
    acidDrops: 0,
    barrelBlastsNearEnemy: 0,
    shotsFired: 10,
    directHits: 0,
    cratesCollected: 0,
    barrelsDestroyed: 0,
    fuelSpent: 0,
    distinctWeaponsUsed: 0,
    grenadeRicochetHits: 0,
    maxSingleShotDamage: 0,
    hpPercentAtEnd: 0,
    wonInSuddenDeath: false,
    ...overrides,
  };
}

function missionById(progress, id) {
  return progress.meta.dailyMissions.find((mission) => mission.id === id);
}

// ---------------------------------------------------------------------------
// Конфиг шаблонов
// ---------------------------------------------------------------------------

test('missionsConfig: 18 шаблонов в порядке MISSION_IDS, категории и награды по ТЗ', () => {
  assert.equal(DAILY_MISSION_TEMPLATES.length, 18);
  assert.equal(DAILY_MISSION_TEMPLATES.length, MISSION_IDS.length);
  assert.deepEqual(
    DAILY_MISSION_TEMPLATES.map((template) => template.id),
    [...MISSION_IDS],
  );

  const counts = { A: 0, B: 0, C: 0 };
  for (const template of DAILY_MISSION_TEMPLATES) {
    assert.ok(template.title.length > 0, `${template.id}: пустой title`);
    assert.ok(template.description.length > 0, `${template.id}: пустое description`);
    assert.ok(Number.isInteger(template.target) && template.target > 0);
    assert.deepEqual(template.reward, MISSION_CATEGORY_REWARDS[template.category]);
    counts[template.category] += 1;
    assert.equal(getDailyMissionTemplate(template.id), template);
  }
  assert.deepEqual(counts, { A: 6, B: 6, C: 6 });

  assert.deepEqual(MISSION_CATEGORY_REWARDS.A, { coins: 150, xp: 20 });
  assert.deepEqual(MISSION_CATEGORY_REWARDS.B, { coins: 250, parts: 10, xp: 35 });
  assert.deepEqual(MISSION_CATEGORY_REWARDS.C, { coins: 350, gems: 5, xp: 50 });

  // Пороги пересчитаны под большие цифры: суммарно 14 400, одним выстрелом строго >3 240.
  const dmgTemplate = getDailyMissionTemplate('dmg800');
  assert.equal(dmgTemplate.target, 14400);
  assert.match(dmgTemplate.title, /14 400/);
  assert.match(dmgTemplate.description, /14 400/);
  const oneshotTemplate = getDailyMissionTemplate('oneshot180');
  assert.equal(oneshotTemplate.target, 3241);
  assert.match(oneshotTemplate.title, /3 240/);
  assert.match(oneshotTemplate.description, /3 240/);
  assert.equal(getDailyMissionTemplate('unknown'), undefined);

  for (const id of MISSION_IDS) {
    assert.equal(isMissionId(id), true);
  }
  for (const value of ['unknown', '', null, undefined, 42, {}]) {
    assert.equal(isMissionId(value), false);
  }

  assert.ok(DAILY_BONUS_CHEST_REWARD.coins > 0);
  assert.ok(DAILY_BONUS_CHEST_REWARD.parts > 0);
  assert.ok(DAILY_BONUS_CHEST_REWARD.gems > 0);
});

// ---------------------------------------------------------------------------
// Локальная дата и генерация
// ---------------------------------------------------------------------------

test('getLocalDateString: локальная дата YYYY-MM-DD без UTC-сдвига', () => {
  assert.equal(getLocalDateString(localDay(2026, 1, 5, 0)), '2026-01-05');
  assert.equal(getLocalDateString(localDay(2026, 12, 31, 23)), '2026-12-31');

  const now = new Date(2026, 5, 15, 0, 30, 0, 0);
  const expected = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  assert.equal(getLocalDateString(now.getTime()), expected);
  assert.match(getLocalDateString(Number.NaN), /^\d{4}-\d{2}-\d{2}$/);
});

test('generateDailyMissions: ровно 3 (A/B/C), цели из шаблонов, детерминизм rng', () => {
  for (const seed of [1, 2, 42, 123456]) {
    const first = generateDailyMissions(seededRng(seed));
    const second = generateDailyMissions(seededRng(seed));
    assert.deepEqual(first, second);
    assert.equal(first.length, DAILY_MISSIONS_COUNT);
    assert.equal(new Set(first.map((mission) => mission.id)).size, 3);

    const categories = first.map((mission) => getDailyMissionTemplate(mission.id).category);
    assert.deepEqual(categories, ['A', 'B', 'C']);

    for (const mission of first) {
      const template = getDailyMissionTemplate(mission.id);
      assert.equal(mission.progress, 0);
      assert.equal(mission.claimed, false);
      assert.equal(mission.target, template.target);
    }
  }

  assert.deepEqual(
    generateDailyMissions(fixedRng(0)).map((mission) => mission.id),
    ['play2', 'win2', 'ringout1'],
  );
  assert.deepEqual(
    generateDailyMissions(fixedRng(0.999999)).map((mission) => mission.id),
    ['weapons2', 'grenade3', 'chests2'],
  );
});

// ---------------------------------------------------------------------------
// ensureDailyMissions и смена даты
// ---------------------------------------------------------------------------

test('ensureDailyMissions: выдает 3 миссии на сегодня и сбрасывает дневные флаги', () => {
  const now = localDay(2026, 3, 10, 9);
  const yesterdayMissions = generateDailyMissions(seededRng(3)).map((mission) => ({
    ...mission,
    progress: mission.target,
    claimed: true,
  }));
  const base = freeze({
    ...createDefaultProgress(),
    coins: 77,
    meta: {
      ...createDefaultProgress().meta,
      dailyDate: '2026-03-09',
      dailyMissions: yesterdayMissions,
      dailyRerollUsed: true,
      dailyBonusChestClaimed: true,
    },
  });

  const next = ensureDailyMissions(base, now, seededRng(10));
  assert.notEqual(next, base);
  assert.equal(next.coins, 77);
  assert.equal(next.meta.dailyDate, getLocalDateString(now));
  assert.equal(next.meta.dailyDate, '2026-03-10');
  assert.equal(next.meta.dailyMissions.length, 3);
  assert.equal(next.meta.dailyRerollUsed, false);
  assert.equal(next.meta.dailyBonusChestClaimed, false);
  for (const mission of next.meta.dailyMissions) {
    assert.equal(mission.progress, 0);
    assert.equal(mission.claimed, false);
    assert.equal(mission.target, getDailyMissionTemplate(mission.id).target);
  }
  assert.deepEqual(
    next.meta.dailyMissions.map((mission) => getDailyMissionTemplate(mission.id).category),
    ['A', 'B', 'C'],
  );

  // В тот же день с валидными миссиями — тот же объект.
  const sameDay = ensureDailyMissions(next, localDay(2026, 3, 10, 23), seededRng(99));
  assert.equal(sameDay, next);

  // Невалидные миссии при совпадающей дате — перегенерация.
  for (const badMissions of [
    [],
    next.meta.dailyMissions.slice(0, 2),
    [{ ...next.meta.dailyMissions[0] }, { ...next.meta.dailyMissions[0] }, next.meta.dailyMissions[1]],
    [{ ...next.meta.dailyMissions[0], id: 'unknown' }, ...next.meta.dailyMissions.slice(1)],
  ]) {
    const broken = freeze({
      ...createDefaultProgress(),
      meta: {
        ...createDefaultProgress().meta,
        dailyDate: '2026-03-10',
        dailyMissions: badMissions,
        dailyRerollUsed: true,
        dailyBonusChestClaimed: true,
      },
    });
    const repaired = ensureDailyMissions(broken, now, seededRng(11));
    assert.notEqual(repaired, broken);
    assert.equal(repaired.meta.dailyDate, '2026-03-10');
    assert.equal(repaired.meta.dailyMissions.length, 3);
    assert.equal(new Set(repaired.meta.dailyMissions.map((m) => m.id)).size, 3);
    assert.equal(repaired.meta.dailyRerollUsed, false);
    assert.equal(repaired.meta.dailyBonusChestClaimed, false);
  }

  // Валидные миссии с прогрессом в тот же день не трогаем.
  const withProgress = freeze({
    ...next,
    meta: {
      ...next.meta,
      dailyMissions: next.meta.dailyMissions.map((m, index) =>
        index === 0 ? { ...m, progress: 1 } : m,
      ),
    },
  });
  assert.equal(ensureDailyMissions(withProgress, now, seededRng(12)), withProgress);
});

test('ensureDailyMissions: локальная полночь меняет дату и перегенерирует миссии', () => {
  const lateEvening = localDay(2026, 4, 1, 23);
  const earlyMorning = localDay(2026, 4, 2, 0);
  const day1 = ensureDailyMissions(createDefaultProgress(), lateEvening, seededRng(1));
  const day2 = ensureDailyMissions(day1, earlyMorning, seededRng(2));
  assert.notEqual(day2, day1);
  assert.equal(day1.meta.dailyDate, '2026-04-01');
  assert.equal(day2.meta.dailyDate, '2026-04-02');
  assert.equal(day2.meta.dailyMissions.every((m) => m.progress === 0), true);
});

// ---------------------------------------------------------------------------
// Реролл
// ---------------------------------------------------------------------------

test('rerollDailyMission: 1 раз в день, та же категория, не активный шаблон', () => {
  const now = localDay(2026, 5, 20, 12);
  const start = freeze(ensureDailyMissions(createDefaultProgress(), now, seededRng(21)));
  const target = start.meta.dailyMissions[0];
  const targetTemplate = getDailyMissionTemplate(target.id);
  const oldIds = new Set(start.meta.dailyMissions.map((mission) => mission.id));

  const result = rerollDailyMission(start, target.id, seededRng(22));
  assert.equal(result.ok, true);
  assert.notEqual(result.progress, start);
  assert.equal(result.progress.meta.dailyRerollUsed, true);
  assert.equal(result.progress.meta.dailyDate, start.meta.dailyDate);
  assert.equal(result.progress.meta.dailyMissions.length, 3);

  const replacement = result.progress.meta.dailyMissions[0];
  const replacementTemplate = getDailyMissionTemplate(replacement.id);
  assert.notEqual(replacement.id, target.id);
  assert.equal(oldIds.has(replacement.id), false);
  assert.equal(replacementTemplate.category, targetTemplate.category);
  assert.equal(replacement.progress, 0);
  assert.equal(replacement.claimed, false);
  assert.equal(replacement.target, replacementTemplate.target);

  // Остальные две миссии не изменились.
  assert.deepEqual(result.progress.meta.dailyMissions.slice(1), start.meta.dailyMissions.slice(1));
  // Исходный прогресс не мутирован.
  assert.equal(start.meta.dailyRerollUsed, false);
  assert.equal(start.meta.dailyMissions[0].id, target.id);

  // Второй реролл в тот же день запрещён и возвращает тот же объект.
  const second = rerollDailyMission(result.progress, result.progress.meta.dailyMissions[1].id, seededRng(23));
  assert.equal(second.ok, false);
  assert.equal(second.progress, result.progress);
});

test('rerollDailyMission: нельзя рероллить выполненную, забранную и неизвестную', () => {
  const base = freeze(
    makeProgressWithMissions(['play2', 'win2', 'ringout1'], {
      play2: { progress: 2 },
      win2: { progress: 1, claimed: true },
    }),
  );
  const completed = rerollDailyMission(base, 'play2', seededRng(1));
  assert.equal(completed.ok, false);
  assert.equal(completed.progress, base);

  const claimed = rerollDailyMission(base, 'win2', seededRng(1));
  assert.equal(claimed.ok, false);
  assert.equal(claimed.progress, base);

  const unknown = rerollDailyMission(base, 'unknown', seededRng(1));
  assert.equal(unknown.ok, false);
  assert.equal(unknown.progress, base);

  // Незавершённая — можно.
  const ok = rerollDailyMission(base, 'ringout1', seededRng(1));
  assert.equal(ok.ok, true);
  assert.equal(ok.progress.meta.dailyRerollUsed, true);
  assert.equal(getDailyMissionTemplate(ok.progress.meta.dailyMissions[2].id).category, 'C');
});

test('rerollDailyMission: разные rng и опциональный nowMs (смена дня)', () => {
  const now = localDay(2026, 6, 10, 12);
  const nextDay = localDay(2026, 6, 11, 12);
  const start = ensureDailyMissions(createDefaultProgress(), now, seededRng(31));
  const activeIds = new Set(start.meta.dailyMissions.map((m) => m.id));

  for (const value of [0, 0.24, 0.5, 0.99]) {
    const target = start.meta.dailyMissions[2];
    const result = rerollDailyMission(start, target.id, fixedRng(value), now);
    assert.equal(result.ok, true);
    const replacement = result.progress.meta.dailyMissions[2];
    assert.equal(getDailyMissionTemplate(replacement.id).category, 'C');
    assert.equal(activeIds.has(replacement.id), false);
  }

  // Наступил новый день: миссии обновляются, реролл не тратится и ok=false.
  const rollover = rerollDailyMission(start, start.meta.dailyMissions[0].id, seededRng(32), nextDay);
  assert.equal(rollover.ok, false);
  assert.notEqual(rollover.progress, start);
  assert.equal(rollover.progress.meta.dailyDate, '2026-06-11');
  assert.equal(rollover.progress.meta.dailyRerollUsed, false);
  assert.equal(rollover.progress.meta.dailyMissions.length, 3);
  assert.equal(rollover.progress.meta.dailyMissions.every((m) => m.progress === 0), true);
});

// ---------------------------------------------------------------------------
// Live-события боя
// ---------------------------------------------------------------------------

test('applyBattleProgressEvent: shots/crates/fuel/barrels/ringout и completed только на переходе', () => {
  let progress = freeze(makeProgressWithMissions(['shots8', 'crates2', 'fuel300']));

  for (let i = 1; i <= 7; i += 1) {
    const result = applyBattleProgressEvent(progress, { type: 'shot_fired', weaponId: 'bazooka' });
    assert.equal(result.completed.length, 0);
    assert.equal(missionById(result.progress, 'shots8').progress, i);
    progress = result.progress;
  }
  let result = applyBattleProgressEvent(progress, { type: 'shot_fired', weaponId: 'bazooka' });
  assert.equal(missionById(result.progress, 'shots8').progress, 8);
  assert.deepEqual(result.completed.map((m) => m.id), ['shots8']);
  assert.equal(result.completed[0].progress, 8);
  const extraShot = applyBattleProgressEvent(result.progress, { type: 'shot_fired', weaponId: 'bazooka' });
  assert.deepEqual(extraShot.completed, []);
  assert.equal(extraShot.progress, result.progress);
  assert.equal(missionById(result.progress, 'shots8').progress, 8);

  // crates2
  progress = freeze(makeProgressWithMissions(['play2', 'crates2', 'ringout1']));
  result = applyBattleProgressEvent(progress, { type: 'crate_collected' });
  assert.equal(missionById(result.progress, 'crates2').progress, 1);
  assert.deepEqual(result.completed, []);
  result = applyBattleProgressEvent(result.progress, { type: 'crate_collected' });
  assert.equal(missionById(result.progress, 'crates2').progress, 2);
  assert.deepEqual(result.completed.map((m) => m.id), ['crates2']);

  // fuel300
  progress = freeze(makeProgressWithMissions(['shots8', 'crates2', 'fuel300']));
  result = applyBattleProgressEvent(progress, { type: 'fuel_spent', amount: 120 });
  assert.equal(missionById(result.progress, 'fuel300').progress, 120);
  result = applyBattleProgressEvent(result.progress, { type: 'fuel_spent', amount: 180 });
  assert.equal(missionById(result.progress, 'fuel300').progress, 300);
  assert.deepEqual(result.completed.map((m) => m.id), ['fuel300']);
  const extraFuel = applyBattleProgressEvent(result.progress, { type: 'fuel_spent', amount: 50 });
  assert.equal(extraFuel.progress, result.progress);
  assert.deepEqual(extraFuel.completed, []);

  // barrels3 + ringout1
  progress = freeze(makeProgressWithMissions(['barrels3', 'ringout1', 'play2']));
  result = applyBattleProgressEvent(progress, { type: 'barrel_destroyed' });
  result = applyBattleProgressEvent(result.progress, { type: 'barrel_destroyed' });
  assert.equal(missionById(result.progress, 'barrels3').progress, 2);
  assert.deepEqual(result.completed, []);
  result = applyBattleProgressEvent(result.progress, { type: 'barrel_destroyed' });
  assert.deepEqual(result.completed.map((m) => m.id), ['barrels3']);
  assert.equal(missionById(result.progress, 'barrels3').progress, 3);

  const ring = applyBattleProgressEvent(result.progress, { type: 'ring_out' });
  assert.equal(missionById(ring.progress, 'ringout1').progress, 1);
  assert.deepEqual(ring.completed.map((m) => m.id), ['ringout1']);
});

test('applyBattleProgressEvent: damage_dealt (dmg800 на 14 400 + grenade3 по source) и direct_hit max', () => {
  let progress = freeze(makeProgressWithMissions(['dmg800', 'grenade3', 'hitstreak4']));

  let result = applyBattleProgressEvent(progress, {
    type: 'damage_dealt',
    amount: 5000,
    source: 'other',
  });
  assert.equal(missionById(result.progress, 'dmg800').progress, 5000);
  assert.equal(missionById(result.progress, 'grenade3').progress, 0);
  assert.deepEqual(result.completed, []);

  result = applyBattleProgressEvent(result.progress, {
    type: 'damage_dealt',
    amount: 4000,
    source: 'grenade',
  });
  assert.equal(missionById(result.progress, 'dmg800').progress, 9000);
  assert.equal(missionById(result.progress, 'grenade3').progress, 1);

  result = applyBattleProgressEvent(result.progress, {
    type: 'damage_dealt',
    amount: 2000,
    source: 'ricochet',
  });
  assert.equal(missionById(result.progress, 'dmg800').progress, 11000);
  assert.equal(missionById(result.progress, 'grenade3').progress, 2);

  result = applyBattleProgressEvent(result.progress, {
    type: 'damage_dealt',
    amount: 3400,
    source: 'grenade',
  });
  assert.equal(missionById(result.progress, 'dmg800').progress, 14400);
  assert.equal(missionById(result.progress, 'grenade3').progress, 3);
  assert.deepEqual(result.completed.map((m) => m.id).sort(), ['dmg800', 'grenade3']);

  // Нулевой урон не двигает ни dmg800, ни grenade3.
  const zeroBase = freeze(makeProgressWithMissions(['dmg800', 'grenade3', 'play2']));
  const zero = applyBattleProgressEvent(zeroBase, {
    type: 'damage_dealt',
    amount: 0,
    source: 'grenade',
  });
  assert.equal(zero.progress, zeroBase);
  assert.deepEqual(zero.completed, []);

  // direct_hit хранит максимум streak, shot_missed ничего не ломает.
  progress = freeze(makeProgressWithMissions(['hitstreak4', 'dmg800', 'grenade3']));
  result = applyBattleProgressEvent(progress, { type: 'direct_hit', streak: 2 });
  assert.equal(missionById(result.progress, 'hitstreak4').progress, 2);
  result = applyBattleProgressEvent(result.progress, { type: 'direct_hit', streak: 1 });
  assert.equal(missionById(result.progress, 'hitstreak4').progress, 2);
  assert.deepEqual(result.completed, []);
  const missed = applyBattleProgressEvent(result.progress, { type: 'shot_missed' });
  assert.equal(missed.progress, result.progress);
  assert.deepEqual(missed.completed, []);
  result = applyBattleProgressEvent(result.progress, { type: 'direct_hit', streak: 3 });
  assert.equal(missionById(result.progress, 'hitstreak4').progress, 3);
  result = applyBattleProgressEvent(result.progress, { type: 'direct_hit', streak: 4 });
  assert.equal(missionById(result.progress, 'hitstreak4').progress, 4);
  assert.deepEqual(result.completed.map((m) => m.id), ['hitstreak4']);
  const again = applyBattleProgressEvent(result.progress, { type: 'direct_hit', streak: 5 });
  assert.equal(missionById(again.progress, 'hitstreak4').progress, 4);
  assert.deepEqual(again.completed, []);
  assert.equal(again.progress, result.progress);
});

test('applyBattleProgressEvent: нет активной миссии — no-op без мутаций', () => {
  const base = freeze(makeProgressWithMissions(['play2', 'win2', 'upgrade1']));
  for (const event of [
    { type: 'shot_fired', weaponId: 'bazooka' },
    { type: 'crate_collected' },
    { type: 'fuel_spent', amount: 50 },
    { type: 'barrel_destroyed' },
    { type: 'damage_dealt', amount: 100, source: 'grenade' },
    { type: 'direct_hit', streak: 3 },
    { type: 'shot_missed' },
    { type: 'ring_out' },
  ]) {
    const result = applyBattleProgressEvent(base, event);
    assert.equal(result.progress, base);
    assert.deepEqual(result.completed, []);
  }
});

// ---------------------------------------------------------------------------
// Итог боя
// ---------------------------------------------------------------------------

test('applyBattleStatsToMissions: play2, win2, win_hp50 (строго >50% HP)', () => {
  let progress = freeze(makeProgressWithMissions(['play2', 'win2', 'win_hp50']));

  // Поражение: только play2 +1.
  let result = applyBattleStatsToMissions(
    progress,
    makeStats({ outcome: 'lose', hpPercentAtEnd: 100 }),
  );
  assert.equal(missionById(result.progress, 'play2').progress, 1);
  assert.equal(missionById(result.progress, 'win2').progress, 0);
  assert.equal(missionById(result.progress, 'win_hp50').progress, 0);
  assert.deepEqual(result.completed, []);

  // Вторая победа с ровно 50% HP: play2 и win2 завершаются, win_hp50 — нет.
  result = applyBattleStatsToMissions(
    result.progress,
    makeStats({ outcome: 'win', hpPercentAtEnd: 50 }),
  );
  assert.equal(missionById(result.progress, 'play2').progress, 2);
  assert.equal(missionById(result.progress, 'win2').progress, 1);
  assert.equal(missionById(result.progress, 'win_hp50').progress, 0);
  assert.deepEqual(result.completed.map((m) => m.id), ['play2']);

  // Победа с 50.1% HP: win2 и win_hp50 завершаются.
  result = applyBattleStatsToMissions(
    result.progress,
    makeStats({ outcome: 'win', hpPercentAtEnd: 50.1 }),
  );
  assert.equal(missionById(result.progress, 'play2').progress, 2);
  assert.equal(missionById(result.progress, 'win2').progress, 2);
  assert.equal(missionById(result.progress, 'win_hp50').progress, 1);
  assert.deepEqual(result.completed.map((m) => m.id).sort(), ['win2', 'win_hp50']);

  // Победа с полным HP тоже засчитывает win_hp50.
  const fresh = applyBattleStatsToMissions(
    freeze(makeProgressWithMissions(['play2', 'win2', 'win_hp50'])),
    makeStats({ outcome: 'win', hpPercentAtEnd: 100 }),
  );
  assert.equal(missionById(fresh.progress, 'win_hp50').progress, 1);
  assert.equal(missionById(fresh.progress, 'win2').progress, 1);
});

test('applyBattleStatsToMissions: weapons2 и hitstreak4 — max, без регресса и без дубля live', () => {
  let progress = freeze(makeProgressWithMissions(['weapons2', 'hitstreak4', 'play2']));
  let result = applyBattleStatsToMissions(
    progress,
    makeStats({ distinctWeaponsUsed: 1, maxPlayerHitStreak: 2, outcome: 'lose' }),
  );
  assert.equal(missionById(result.progress, 'weapons2').progress, 1);
  assert.equal(missionById(result.progress, 'hitstreak4').progress, 2);
  assert.deepEqual(result.completed, []);

  result = applyBattleStatsToMissions(
    result.progress,
    makeStats({ distinctWeaponsUsed: 0, maxPlayerHitStreak: 1, outcome: 'lose' }),
  );
  assert.equal(missionById(result.progress, 'weapons2').progress, 1);
  assert.equal(missionById(result.progress, 'hitstreak4').progress, 2);

  result = applyBattleStatsToMissions(
    result.progress,
    makeStats({ distinctWeaponsUsed: 2, maxPlayerHitStreak: 4, outcome: 'win' }),
  );
  assert.equal(missionById(result.progress, 'weapons2').progress, 2);
  assert.equal(missionById(result.progress, 'hitstreak4').progress, 4);
  assert.deepEqual(result.completed.map((m) => m.id).sort(), ['hitstreak4', 'weapons2']);

  // Live direct_hit уже завершил hitstreak4 — итог боя не сообщает completed повторно.
  const liveStart = freeze(makeProgressWithMissions(['hitstreak4', 'play2', 'win2']));
  const live = applyBattleProgressEvent(liveStart, { type: 'direct_hit', streak: 4 });
  assert.deepEqual(live.completed.map((m) => m.id), ['hitstreak4']);
  const afterBattle = applyBattleStatsToMissions(
    live.progress,
    makeStats({ maxPlayerHitStreak: 4, outcome: 'win' }),
  );
  assert.equal(missionById(afterBattle.progress, 'hitstreak4').progress, 4);
  assert.deepEqual(afterBattle.completed, []);
});

test('applyBattleStatsToMissions: oneshot180 строго >3240, win_shots5 и sudden_win', () => {
  let progress = freeze(makeProgressWithMissions(['oneshot180', 'win_shots5', 'sudden_win']));

  // 3240 ровно — не засчитывается; 3241 — засчитывается.
  let result = applyBattleStatsToMissions(progress, makeStats({ maxSingleShotDamage: 3240 }));
  assert.equal(missionById(result.progress, 'oneshot180').progress, 3240);
  assert.equal(missionById(result.progress, 'oneshot180').claimed, false);
  assert.deepEqual(result.completed, []);

  result = applyBattleStatsToMissions(result.progress, makeStats({ maxSingleShotDamage: 3241 }));
  assert.equal(missionById(result.progress, 'oneshot180').progress, 3241);
  assert.deepEqual(result.completed.map((m) => m.id), ['oneshot180']);

  const fractional = applyBattleStatsToMissions(
    freeze(makeProgressWithMissions(['oneshot180', 'win_shots5', 'sudden_win'])),
    makeStats({ maxSingleShotDamage: 3240.5 }),
  );
  assert.equal(missionById(fractional.progress, 'oneshot180').progress, 3241);
  assert.deepEqual(fractional.completed.map((m) => m.id), ['oneshot180']);

  // win_shots5: только победа и <=5 выстрелов.
  const shotsBase = freeze(makeProgressWithMissions(['oneshot180', 'win_shots5', 'sudden_win']));
  let shotsResult = applyBattleStatsToMissions(
    shotsBase,
    makeStats({ outcome: 'lose', shotsFired: 3, wonInSuddenDeath: true }),
  );
  assert.equal(missionById(shotsResult.progress, 'win_shots5').progress, 0);
  assert.equal(missionById(shotsResult.progress, 'sudden_win').progress, 0);

  shotsResult = applyBattleStatsToMissions(
    shotsResult.progress,
    makeStats({ outcome: 'win', shotsFired: 6, wonInSuddenDeath: false }),
  );
  assert.equal(missionById(shotsResult.progress, 'win_shots5').progress, 0);
  assert.equal(missionById(shotsResult.progress, 'sudden_win').progress, 0);
  assert.deepEqual(shotsResult.completed, []);

  shotsResult = applyBattleStatsToMissions(
    shotsResult.progress,
    makeStats({ outcome: 'win', shotsFired: 5, wonInSuddenDeath: true }),
  );
  assert.equal(missionById(shotsResult.progress, 'win_shots5').progress, 1);
  assert.equal(missionById(shotsResult.progress, 'sudden_win').progress, 1);
  assert.deepEqual(shotsResult.completed.map((m) => m.id).sort(), ['sudden_win', 'win_shots5']);
});

test('applyBattleStatsToMissions: winstreak2 — победы подряд, поражение сбрасывает незавершённую', () => {
  let progress = freeze(makeProgressWithMissions(['play2', 'win2', 'winstreak2']));
  let result = applyBattleStatsToMissions(progress, makeStats({ outcome: 'win' }));
  assert.equal(missionById(result.progress, 'winstreak2').progress, 1);
  assert.deepEqual(result.completed, []);

  result = applyBattleStatsToMissions(result.progress, makeStats({ outcome: 'win' }));
  assert.equal(missionById(result.progress, 'winstreak2').progress, 2);
  assert.deepEqual(
    result.completed.map((m) => m.id).sort(),
    ['play2', 'win2', 'winstreak2'],
  );

  // После выполнения поражение не откатывает выполненную миссию.
  result = applyBattleStatsToMissions(result.progress, makeStats({ outcome: 'lose' }));
  assert.equal(missionById(result.progress, 'winstreak2').progress, 2);
  assert.deepEqual(result.completed, []);

  // Сброс на поражении, пока миссия не выполнена.
  progress = freeze(makeProgressWithMissions(['play2', 'win2', 'winstreak2']));
  result = applyBattleStatsToMissions(progress, makeStats({ outcome: 'win' }));
  assert.equal(missionById(result.progress, 'winstreak2').progress, 1);
  result = applyBattleStatsToMissions(result.progress, makeStats({ outcome: 'lose' }));
  assert.equal(missionById(result.progress, 'winstreak2').progress, 0);
  result = applyBattleStatsToMissions(result.progress, makeStats({ outcome: 'win' }));
  assert.equal(missionById(result.progress, 'winstreak2').progress, 1);
  result = applyBattleStatsToMissions(result.progress, makeStats({ outcome: 'win' }));
  assert.equal(missionById(result.progress, 'winstreak2').progress, 2);
  assert.deepEqual(result.completed.map((m) => m.id), ['winstreak2']);
});

test('applyBattleStatsToMissions: не дублирует live-метрики (shots/crates/fuel/barrels/dmg/grenade/ringout)', () => {
  const liveOnly = freeze(
    makeProgressWithMissions(['shots8', 'crates2', 'fuel300']),
  );
  const stats = makeStats({
    outcome: 'lose',
    shotsFired: 8,
    cratesCollected: 5,
    fuelSpent: 999,
    barrelsDestroyed: 10,
    damageDealt: 9999,
    grenadeRicochetHits: 10,
    acidDrops: 5,
  });
  const result = applyBattleStatsToMissions(liveOnly, stats);
  assert.equal(result.progress, liveOnly);
  assert.deepEqual(result.completed, []);

  const otherLive = freeze(makeProgressWithMissions(['dmg800', 'barrels3', 'grenade3']));
  const result2 = applyBattleStatsToMissions(otherLive, stats);
  assert.equal(result2.progress, otherLive);
  assert.deepEqual(result2.completed, []);

  const ring = freeze(makeProgressWithMissions(['ringout1', 'dmg800', 'grenade3']));
  const result3 = applyBattleStatsToMissions(ring, stats);
  assert.equal(result3.progress, ring);
  assert.deepEqual(result3.completed, []);
});

// ---------------------------------------------------------------------------
// Мета-действия
// ---------------------------------------------------------------------------

test('applyMetaActionToMissions: upgrade1 и chests2', () => {
  let progress = freeze(makeProgressWithMissions(['upgrade1', 'chests2', 'play2']));

  let result = applyMetaActionToMissions(progress, 'upgrade_tank_or_weapon');
  assert.equal(missionById(result.progress, 'upgrade1').progress, 1);
  assert.deepEqual(result.completed.map((m) => m.id), ['upgrade1']);

  const repeatedUpgrade = applyMetaActionToMissions(result.progress, 'upgrade_tank_or_weapon');
  assert.equal(repeatedUpgrade.progress, result.progress);
  assert.deepEqual(repeatedUpgrade.completed, []);

  result = applyMetaActionToMissions(result.progress, 'chest_opened');
  assert.equal(missionById(result.progress, 'chests2').progress, 1);
  assert.deepEqual(result.completed, []);
  result = applyMetaActionToMissions(result.progress, 'chest_opened');
  assert.equal(missionById(result.progress, 'chests2').progress, 2);
  assert.deepEqual(result.completed.map((m) => m.id), ['chests2']);

  const moreChests = applyMetaActionToMissions(result.progress, 'chest_opened');
  assert.equal(moreChests.progress, result.progress);
  assert.deepEqual(moreChests.completed, []);

  const irrelevant = freeze(makeProgressWithMissions(['shots8', 'crates2', 'fuel300']));
  assert.equal(applyMetaActionToMissions(irrelevant, 'upgrade_tank_or_weapon').progress, irrelevant);
  assert.equal(applyMetaActionToMissions(irrelevant, 'chest_opened').progress, irrelevant);
});

// ---------------------------------------------------------------------------
// Награды миссий и бонусный сундук
// ---------------------------------------------------------------------------

test('claimMissionReward: награды A/B/C, XP через addPlayerXp, только по кнопке', () => {
  // A: play2
  let base = freeze({
    ...makeProgressWithMissions(['play2', 'win2', 'ringout1'], {
      play2: { progress: 2 },
    }),
    coins: 10,
    parts: 5,
    gems: 1,
  });
  let result = claimMissionReward(base, 'play2');
  assert.equal(result.ok, true);
  assert.deepEqual(result.reward, { coins: 150, xp: 20 });
  assert.equal(result.progress.coins, 160);
  assert.equal(result.progress.parts, 5);
  assert.equal(result.progress.gems, 1);
  assert.equal(result.progress.playerXp, 20);
  assert.equal(result.progress.playerLevel, 1);
  assert.equal(missionById(result.progress, 'play2').claimed, true);
  assert.equal(missionById(base, 'play2').claimed, false);
  assert.equal(getMissionProgressState(result.progress, 'play2'), 'claimed');
  const again = claimMissionReward(result.progress, 'play2');
  assert.equal(again.ok, false);
  assert.equal(again.progress, result.progress);

  // B: win2
  base = freeze({
    ...makeProgressWithMissions(['play2', 'win2', 'ringout1'], {
      win2: { progress: 2 },
    }),
  });
  result = claimMissionReward(base, 'win2');
  assert.equal(result.ok, true);
  assert.deepEqual(result.reward, { coins: 250, parts: 10, xp: 35 });
  assert.equal(result.progress.coins, 250);
  assert.equal(result.progress.parts, 10);
  assert.equal(result.progress.gems, 0);
  assert.equal(result.progress.playerXp, 35);
  assert.equal(missionById(result.progress, 'win2').claimed, true);

  // C: ringout1
  base = freeze({
    ...makeProgressWithMissions(['play2', 'win2', 'ringout1'], {
      ringout1: { progress: 1 },
    }),
  });
  result = claimMissionReward(base, 'ringout1');
  assert.equal(result.ok, true);
  assert.deepEqual(result.reward, { coins: 350, gems: 5, xp: 50 });
  assert.equal(result.progress.coins, 350);
  assert.equal(result.progress.parts, 0);
  assert.equal(result.progress.gems, 5);
  assert.equal(result.progress.playerXp, 50);
  assert.equal(missionById(result.progress, 'ringout1').claimed, true);

  // Опыт действительно проходит через addPlayerXp (повышение уровня).
  const nearLevelUp = freeze({
    ...makeProgressWithMissions(['play2', 'win2', 'ringout1'], {
      play2: { progress: 2 },
    }),
    playerLevel: 1,
    playerXp: xpForPlayerLevel(1) - 1,
  });
  const leveled = claimMissionReward(nearLevelUp, 'play2');
  assert.equal(leveled.ok, true);
  assert.equal(leveled.progress.playerLevel, 2);
  assert.equal(leveled.progress.playerXp, xpForPlayerLevel(1) - 1 + 20 - xpForPlayerLevel(1));
});

test('claimMissionReward: нельзя до выполнения, для неизвестной и повторно', () => {
  const base = freeze(
    makeProgressWithMissions(['play2', 'win2', 'ringout1'], {
      play2: { progress: 1 },
      win2: { progress: 2, claimed: true },
    }),
  );
  for (const id of ['play2', 'win2', 'unknown']) {
    const result = claimMissionReward(base, id);
    assert.equal(result.ok, false);
    assert.equal(result.reward, undefined);
    assert.equal(result.progress, base);
  }
  assert.equal(getMissionProgressState(base, 'play2'), 'active');
  assert.equal(getMissionProgressState(base, 'win2'), 'claimed');
  assert.equal(getMissionProgressState(base, 'ringout1'), 'active');
  assert.equal(getMissionProgressState(base, 'unknown'), null);
});

test('isDailyBonusReady и claimDailyBonusChest: 3/3, награда без XP, один раз', () => {
  assert.equal(isDailyBonusReady(createDefaultProgress()), false);
  assert.equal(claimDailyBonusChest(createDefaultProgress()).ok, false);

  const start = ensureDailyMissions(
    createDefaultProgress(),
    localDay(2026, 7, 1, 12),
    seededRng(41),
  );
  const withOne = {
    ...start,
    meta: {
      ...start.meta,
      dailyMissions: start.meta.dailyMissions.map((m, index) =>
        index === 0 ? { ...m, progress: m.target } : m,
      ),
    },
  };
  assert.equal(isDailyBonusReady(withOne), false);

  const twoComplete = {
    ...withOne,
    meta: {
      ...withOne.meta,
      dailyMissions: withOne.meta.dailyMissions.map((m, index) =>
        index === 1 ? { ...m, progress: m.target } : m,
      ),
    },
  };
  assert.equal(isDailyBonusReady(twoComplete), false);

  const notReadyClaim = claimDailyBonusChest(twoComplete);
  assert.equal(notReadyClaim.ok, false);
  assert.equal(notReadyClaim.progress, twoComplete);

  const allComplete = freeze({
    ...twoComplete,
    coins: 100,
    parts: 5,
    gems: 2,
    playerXp: 15,
    meta: {
      ...twoComplete.meta,
      dailyMissions: twoComplete.meta.dailyMissions.map((m) => ({ ...m, progress: m.target })),
    },
  });
  assert.equal(isDailyBonusReady(allComplete), true);

  const claimed = claimDailyBonusChest(allComplete);
  assert.equal(claimed.ok, true);
  assert.deepEqual(claimed.reward, DAILY_BONUS_CHEST_REWARD);
  assert.equal(claimed.progress.coins, 100 + DAILY_BONUS_CHEST_REWARD.coins);
  assert.equal(claimed.progress.parts, 5 + DAILY_BONUS_CHEST_REWARD.parts);
  assert.equal(claimed.progress.gems, 2 + DAILY_BONUS_CHEST_REWARD.gems);
  assert.equal(claimed.progress.playerXp, 15);
  assert.equal(claimed.progress.playerLevel, allComplete.playerLevel);
  assert.equal(claimed.progress.meta.dailyBonusChestClaimed, true);
  assert.equal(
    claimed.progress.meta.dailyMissions.every((m) => m.claimed === false),
    true,
  );
  assert.equal(allComplete.meta.dailyBonusChestClaimed, false);
  assert.equal(isDailyBonusReady(claimed.progress), false);

  const second = claimDailyBonusChest(claimed.progress);
  assert.equal(second.ok, false);
  assert.equal(second.progress, claimed.progress);

  // Невалидный набор (не 3 миссии) — бонус недоступен.
  const invalid = freeze({
    ...allComplete,
    meta: { ...allComplete.meta, dailyMissions: allComplete.meta.dailyMissions.slice(0, 2) },
  });
  assert.equal(isDailyBonusReady(invalid), false);
  assert.equal(claimDailyBonusChest(invalid).ok, false);
});
