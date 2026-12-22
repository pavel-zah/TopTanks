// Unit-тесты S3: лиги (6 дивизионов, трофеи, таблица 20 участников, детерминизм).
// Запуск: node --test src/meta/logic/leagues.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import { AVATAR_IDS, DEFAULT_AVATAR_ID, DEFAULT_PLAYER_NAME, TANK_IDS } from '../types.ts';
import { applyBattleResult } from './rewards.ts';
import { updateLifetimeStats } from './lifetimeStats.ts';
import {
  LEAGUE_BOT_COUNT,
  LEAGUE_DIVISIONS,
  LEAGUE_TABLE_SIZE,
  PROMOTION_ZONE_SIZE,
  TROPHY_LOSS_PENALTY,
  TROPHY_WIN_BASE,
  TROPHY_WIN_STREAK_BONUS,
  applyBattleTrophies,
  buildLeagueTable,
  getLeagueByIndex,
  getLeagueIndexForTrophies,
  getLeagueTableRewardText,
  getLeagueTrophyRange,
  getPlayerLeagueRank,
  getTrophyDelta,
  normalizeLeagueIndex,
} from './leagues.ts';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function withLeague(progress, patch) {
  return deepFreeze({
    ...progress,
    meta: {
      ...progress.meta,
      ...patch,
    },
  });
}

function makeStats(overrides = {}) {
  return {
    outcome: 'win',
    level: 1,
    weaponId: 'bazooka',
    damageDealt: 400,
    damageTaken: 100,
    turns: 4,
    durationSec: 50,
    maxPlayerHitStreak: 2,
    acidDrops: 0,
    barrelBlastsNearEnemy: 0,
    shotsFired: 4,
    directHits: 2,
    cratesCollected: 0,
    barrelsDestroyed: 0,
    fuelSpent: 80,
    distinctWeaponsUsed: 1,
    grenadeRicochetHits: 0,
    maxSingleShotDamage: 140,
    hpPercentAtEnd: 70,
    wonInSuddenDeath: false,
    ...overrides,
  };
}

test('конфиг: 6 дивизионов, пороги, награды и хелперы', () => {
  assert.equal(LEAGUE_DIVISIONS.length, 6);
  assert.deepEqual(
    LEAGUE_DIVISIONS.map((d) => d.name),
    ['Рекрут', 'Бронза', 'Серебро', 'Золото', 'Платина', 'Легенда'],
  );
  assert.deepEqual(
    LEAGUE_DIVISIONS.map((d) => d.id),
    ['recruit', 'bronze', 'silver', 'gold', 'platinum', 'legend'],
  );
  assert.deepEqual(
    LEAGUE_DIVISIONS.map((d) => d.index),
    [0, 1, 2, 3, 4, 5],
  );
  assert.deepEqual(
    LEAGUE_DIVISIONS.map((d) => d.minTrophies),
    [0, 100, 250, 500, 900, 1400],
  );
  for (let i = 0; i < 5; i += 1) {
    assert.equal(typeof LEAGUE_DIVISIONS[i].promotionReward, 'string');
    assert.ok(LEAGUE_DIVISIONS[i].promotionReward.length > 0);
    assert.ok(LEAGUE_DIVISIONS[i].color.length > 0);
    assert.ok(LEAGUE_DIVISIONS[i].icon.length > 0);
    assert.ok(LEAGUE_DIVISIONS[i].minTrophies < LEAGUE_DIVISIONS[i + 1].minTrophies);
  }
  assert.equal(LEAGUE_DIVISIONS[5].promotionReward, null);

  assert.equal(normalizeLeagueIndex(-3), 0);
  assert.equal(normalizeLeagueIndex(2.9), 2);
  assert.equal(normalizeLeagueIndex(99), 5);
  assert.equal(normalizeLeagueIndex(Number.NaN), 0);

  assert.equal(getLeagueByIndex(0).id, 'recruit');
  assert.equal(getLeagueByIndex(5).id, 'legend');
  assert.equal(getLeagueByIndex(10).id, 'legend');
  assert.equal(getLeagueByIndex(-1).id, 'recruit');

  assert.equal(getLeagueTableRewardText(0), LEAGUE_DIVISIONS[0].promotionReward);
  assert.equal(getLeagueTableRewardText(1), 'Героический сундук + 20 кристаллов');
  assert.ok(typeof getLeagueTableRewardText(4) === 'string');
  assert.equal(getLeagueTableRewardText(5), null);
  assert.equal(getLeagueTableRewardText(99), null);

  const boundaries = [
    [0, 0],
    [99, 0],
    [100, 1],
    [249, 1],
    [250, 2],
    [499, 2],
    [500, 3],
    [899, 3],
    [900, 4],
    [1399, 4],
    [1400, 5],
    [99999, 5],
    [-50, 0],
  ];
  for (const [trophies, expected] of boundaries) {
    assert.equal(getLeagueIndexForTrophies(trophies), expected, `трофеи ${trophies}`);
  }

  for (let i = 0; i < 6; i += 1) {
    const range = getLeagueTrophyRange(i);
    assert.equal(range.min, LEAGUE_DIVISIONS[i].minTrophies);
    if (i < 5) {
      assert.equal(range.max, LEAGUE_DIVISIONS[i + 1].minTrophies - 1);
    } else {
      assert.ok(range.max > range.min);
    }
  }
  assert.equal(LEAGUE_TABLE_SIZE, 20);
  assert.equal(LEAGUE_BOT_COUNT, 19);
  assert.equal(PROMOTION_ZONE_SIZE, 3);
});

test('getTrophyDelta: победа +25, серия +5, поражение -10 с защитой Рекрута/Бронзы', () => {
  assert.equal(TROPHY_WIN_BASE, 25);
  assert.equal(TROPHY_WIN_STREAK_BONUS, 5);
  assert.equal(TROPHY_LOSS_PENALTY, 10);

  assert.equal(getTrophyDelta(0, 'win', 0), 25);
  assert.equal(getTrophyDelta(0, 'win', 1), 25);
  assert.equal(getTrophyDelta(0, 'win', 2), 30);
  assert.equal(getTrophyDelta(3, 'win', 5), 30);
  assert.equal(getTrophyDelta(5, 'win', 10), 30);
  assert.equal(getTrophyDelta(2, 'win', Number.NaN), 25);

  assert.equal(getTrophyDelta(0, 'lose', 0), 0);
  assert.equal(getTrophyDelta(1, 'lose', 0), 0);
  assert.equal(getTrophyDelta(2, 'lose', 0), -10);
  assert.equal(getTrophyDelta(3, 'lose', 0), -10);
  assert.equal(getTrophyDelta(4, 'lose', 0), -10);
  assert.equal(getTrophyDelta(5, 'lose', 0), -10);
  assert.equal(getTrophyDelta(99, 'lose', 0), -10);
});

test('applyBattleTrophies: повышение, понижение, защита и кламп на 0', () => {
  const base = deepFreeze(createDefaultProgress());

  // Победа в Рекруте: 0 → 25.
  const firstWin = applyBattleTrophies(base, 'win');
  assert.equal(firstWin.ok, true);
  assert.equal(firstWin.delta, 25);
  assert.equal(firstWin.leagueBefore, 0);
  assert.equal(firstWin.leagueAfter, 0);
  assert.equal(firstWin.promoted, false);
  assert.equal(firstWin.demoted, false);
  assert.equal(firstWin.progress.meta.trophies, 25);
  assert.equal(firstWin.progress.meta.leagueIndex, 0);
  assert.equal(base.meta.trophies, 0, 'вход не мутирован');

  // Переход Рекрут → Бронза на пороге 100.
  const nearPromotion = withLeague(createDefaultProgress(), { trophies: 90, leagueIndex: 0 });
  const promotedToBronze = applyBattleTrophies(nearPromotion, 'win');
  assert.equal(promotedToBronze.delta, 25);
  assert.equal(promotedToBronze.leagueBefore, 0);
  assert.equal(promotedToBronze.leagueAfter, 1);
  assert.equal(promotedToBronze.promoted, true);
  assert.equal(promotedToBronze.demoted, false);
  assert.equal(promotedToBronze.progress.meta.trophies, 115);
  assert.equal(promotedToBronze.progress.meta.leagueIndex, 1);

  // Серия побед: winStreak уже обновлён базовым applyBattleResult.
  const bronzeStreak = withLeague(createDefaultProgress(), {
    trophies: 240,
    leagueIndex: 1,
  });
  const streakWin = applyBattleTrophies(deepFreeze({ ...bronzeStreak, winStreak: 2 }), 'win');
  assert.equal(streakWin.delta, 30);
  assert.equal(streakWin.progress.meta.trophies, 270);
  assert.equal(streakWin.leagueAfter, 2);
  assert.equal(streakWin.promoted, true);

  // Поражение в Рекруте и Бронзе защищено.
  const recruitLoss = applyBattleTrophies(
    withLeague(createDefaultProgress(), { trophies: 40, leagueIndex: 0 }),
    'lose',
  );
  assert.equal(recruitLoss.delta, 0);
  assert.equal(recruitLoss.progress.meta.trophies, 40);
  assert.equal(recruitLoss.progress.meta.leagueIndex, 0);
  assert.equal(recruitLoss.demoted, false);

  const bronzeLoss = applyBattleTrophies(
    withLeague(createDefaultProgress(), { trophies: 150, leagueIndex: 1 }),
    'lose',
  );
  assert.equal(bronzeLoss.delta, 0);
  assert.equal(bronzeLoss.progress.meta.trophies, 150);
  assert.equal(bronzeLoss.progress.meta.leagueIndex, 1);

  // Поражение в Серебре: -10, без вылета и с вылетом.
  const silverStay = applyBattleTrophies(
    withLeague(createDefaultProgress(), { trophies: 260, leagueIndex: 2 }),
    'lose',
  );
  assert.equal(silverStay.delta, -10);
  assert.equal(silverStay.progress.meta.trophies, 250);
  assert.equal(silverStay.progress.meta.leagueIndex, 2);
  assert.equal(silverStay.demoted, false);

  const silverDrop = applyBattleTrophies(
    withLeague(createDefaultProgress(), { trophies: 255, leagueIndex: 2 }),
    'lose',
  );
  assert.equal(silverDrop.delta, -10);
  assert.equal(silverDrop.progress.meta.trophies, 245);
  assert.equal(silverDrop.progress.meta.leagueIndex, 1);
  assert.equal(silverDrop.demoted, true);
  assert.equal(silverDrop.promoted, false);

  // Кламп на 0 (битое состояние: серебро с малым числом трофеев).
  const clampZero = applyBattleTrophies(
    withLeague(createDefaultProgress(), { trophies: 4, leagueIndex: 2 }),
    'lose',
  );
  assert.equal(clampZero.delta, -10);
  assert.equal(clampZero.progress.meta.trophies, 0);
  assert.equal(clampZero.progress.meta.leagueIndex, 0);
  assert.equal(clampZero.demoted, true);

  // Рекрут: 0 трофеев, поражение — без изменений (тот же объект прогресса).
  const zeroRecruit = withLeague(createDefaultProgress(), { trophies: 0, leagueIndex: 0 });
  const zeroLoss = applyBattleTrophies(zeroRecruit, 'lose');
  assert.equal(zeroLoss.delta, 0);
  assert.equal(zeroLoss.progress.meta.trophies, 0);
  assert.equal(zeroLoss.progress.meta.leagueIndex, 0);
});

test('интеграция: applyBattleResult → lifetimeStats → applyBattleTrophies (серия и поражение)', () => {
  const now = 1_700_000_000_000;
  let progress = withLeague(createDefaultProgress(), { trophies: 240, leagueIndex: 1 });
  const winStats = makeStats({ outcome: 'win' });

  // 1-я победа: +25 (серия 1).
  let base = applyBattleResult(progress, winStats, now);
  progress = updateLifetimeStats(base.progress, winStats, base.summary.coins);
  let trophies = applyBattleTrophies(progress, 'win');
  assert.equal(trophies.delta, 25);
  assert.equal(trophies.progress.meta.trophies, 265);
  assert.equal(trophies.leagueAfter, 2, '240 + 25 = 265 → Серебро');
  assert.equal(trophies.promoted, true);
  progress = trophies.progress;

  // 2-я победа подряд: +30 (серия 2 → бонус +5).
  base = applyBattleResult(progress, winStats, now);
  progress = updateLifetimeStats(base.progress, winStats, base.summary.coins);
  assert.equal(progress.winStreak, 2);
  trophies = applyBattleTrophies(progress, 'win');
  assert.equal(trophies.delta, 30);
  assert.equal(trophies.progress.meta.trophies, 295);
  assert.equal(trophies.leagueAfter, 2);
  progress = trophies.progress;

  // Поражение в Серебре: -10, серия сбрасывается базовым applyBattleResult.
  const loseStats = makeStats({ outcome: 'lose' });
  base = applyBattleResult(progress, loseStats, now);
  assert.equal(base.progress.winStreak, 0);
  trophies = applyBattleTrophies(updateLifetimeStats(base.progress, loseStats, base.summary.coins), 'lose');
  assert.equal(trophies.delta, -10);
  assert.equal(trophies.progress.meta.trophies, 285);
  assert.equal(trophies.progress.meta.leagueIndex, 2);
  assert.equal(trophies.demoted, false);
});

test('buildLeagueTable: ровно 20 строк, 19 ботов + игрок, сортировка и топ-3', () => {
  const progress = withLeague(
    deepFreeze({
      ...createDefaultProgress(),
      playerName: 'Тестер',
      selectedAvatarId: 'ace',
      selectedTankId: 'inferno',
    }),
    { trophies: 320, leagueIndex: 2 },
  );
  const table = buildLeagueTable(progress);

  assert.equal(table.length, 20);
  assert.equal(table.filter((row) => row.isPlayer).length, 1);
  assert.equal(table.filter((row) => !row.isPlayer).length, 19);
  assert.deepEqual(
    table.map((row) => row.rank),
    Array.from({ length: 20 }, (_, i) => i + 1),
  );

  for (let i = 0; i < table.length; i += 1) {
    const row = table[i];
    assert.ok(AVATAR_IDS.includes(row.avatarId), `avatarId ${row.avatarId}`);
    assert.ok(TANK_IDS.includes(row.tankId), `tankId ${row.tankId}`);
    assert.ok(Number.isFinite(row.score));
    assert.ok(Number.isFinite(row.power) && row.power > 0);
    assert.equal(row.inPromotionZone, row.rank <= 3);
    if (i > 0) {
      assert.ok(table[i - 1].score >= row.score, 'сортировка по score по убыванию');
    }
  }
  assert.equal(table.filter((row) => row.inPromotionZone).length, 3);
  assert.deepEqual(
    table.filter((row) => row.inPromotionZone).map((row) => row.rank),
    [1, 2, 3],
  );

  const player = table.find((row) => row.isPlayer);
  assert.equal(player.id, 'player');
  assert.equal(player.name, 'Тестер');
  assert.equal(player.avatarId, 'ace');
  assert.equal(player.tankId, 'inferno');
  assert.equal(player.score, 320);
  assert.equal(getPlayerLeagueRank(progress), player.rank);

  const bots = table.filter((row) => !row.isPlayer);
  assert.equal(new Set(bots.map((row) => row.id)).size, 19);
  assert.equal(new Set(bots.map((row) => row.name)).size, 19);
  assert.equal(new Set(bots.map((row) => row.score)).size, 19, 'у ботов разнообразные score');
  assert.ok(new Set(bots.map((row) => row.avatarId)).size > 1);
  assert.ok(new Set(bots.map((row) => row.tankId)).size > 1);
  const range = getLeagueTrophyRange(2);
  for (const bot of bots) {
    assert.ok(bot.score >= range.min && bot.score <= range.max, `score ${bot.score} в диапазоне`);
    assert.equal(bot.id.startsWith('bot_'), true);
    assert.ok(bot.name.length > 0);
  }
});

test('buildLeagueTable: fallback ника/аватара/танка и валидность для всех 6 лиг', () => {
  const brokenPlayer = withLeague(
    deepFreeze({
      ...createDefaultProgress(),
      playerName: '   ',
      selectedAvatarId: 'not-an-avatar',
      selectedTankId: 'not-a-tank',
    }),
    { trophies: 0, leagueIndex: 0 },
  );
  const table = buildLeagueTable(brokenPlayer);
  const player = table.find((row) => row.isPlayer);
  assert.equal(player.name, DEFAULT_PLAYER_NAME);
  assert.equal(player.avatarId, DEFAULT_AVATAR_ID);
  assert.equal(player.tankId, TANK_IDS[0]);
  assert.equal(player.score, 0);
  assert.equal(player.rank, 20, 'на 0 трофеев игрок в конце таблицы Рекрута');

  for (let leagueIndex = 0; leagueIndex < 6; leagueIndex += 1) {
    const progress = withLeague(createDefaultProgress(), {
      trophies: getLeagueTrophyRange(leagueIndex).min,
      leagueIndex,
    });
    const rows = buildLeagueTable(progress);
    assert.equal(rows.length, 20);
    assert.equal(rows.filter((row) => row.isPlayer).length, 1);
    const range = getLeagueTrophyRange(leagueIndex);
    for (const row of rows) {
      if (!row.isPlayer) {
        assert.ok(row.score >= range.min && row.score <= range.max);
      }
    }
  }
});

test('buildLeagueTable: детерминизм по leagueIndex и независимость ботов от прогресса игрока', () => {
  const a = withLeague(
    deepFreeze({ ...createDefaultProgress(), playerName: 'Первый' }),
    { trophies: 300, leagueIndex: 2 },
  );
  const b = withLeague(
    deepFreeze({
      ...createDefaultProgress(),
      playerName: 'Второй',
      selectedAvatarId: 'ace',
      selectedTankId: 'titan',
    }),
    { trophies: 450, leagueIndex: 2 },
  );

  const tableA1 = buildLeagueTable(a);
  const tableA2 = buildLeagueTable(a);
  assert.deepEqual(tableA1, tableA2, 'таблица не прыгает между рендерами');

  const botsA = tableA1.filter((row) => !row.isPlayer);
  const botsB = buildLeagueTable(b)
    .filter((row) => !row.isPlayer)
    .map((row) => ({ ...row, rank: 0, inPromotionZone: false }));
  const botsANormalized = botsA.map((row) => ({ ...row, rank: 0, inPromotionZone: false }));
  // Ранги ботов зависят от места игрока, но боты как участники — нет.
  const stripRanks = (rows) =>
    [...rows]
      .map((row) => ({ ...row, rank: 0, inPromotionZone: false }))
      .sort((x, y) => (x.id < y.id ? -1 : 1));
  assert.deepEqual(stripRanks(botsA), stripRanks(botsB));
  assert.deepEqual(stripRanks(botsANormalized), stripRanks(botsB));

  const botsSilver = botsA;
  const tableGold = buildLeagueTable(
    withLeague(createDefaultProgress(), { trophies: 500, leagueIndex: 3 }),
  );
  const botsGold = tableGold.filter((row) => !row.isPlayer);
  assert.notDeepEqual(
    botsSilver.map((row) => row.score),
    botsGold.map((row) => row.score),
    'у разных лиг свои таблицы',
  );
  assert.notEqual(botsSilver[0].id, botsGold[0].id);
});

test('buildLeagueTable: рост трофеев поднимает игрока в таблице до топ-3', () => {
  const makeProgress = (trophies, leagueIndex) =>
    withLeague(createDefaultProgress(), { trophies, leagueIndex });

  const ranks = [];
  for (const trophies of [250, 300, 350, 400, 450, 480, 490, 499]) {
    const rank = getPlayerLeagueRank(makeProgress(trophies, 2));
    ranks.push([trophies, rank]);
  }
  assert.equal(ranks[0][1], 20, 'на входе в Серебро игрок последний');
  for (let i = 1; i < ranks.length; i += 1) {
    assert.ok(
      ranks[i][1] <= ranks[i - 1][1],
      `ранг не должен ухудшаться с ростом трофеев: ${JSON.stringify(ranks)}`,
    );
  }
  assert.ok(ranks[ranks.length - 1][1] < ranks[0][1], 'игрок реально поднимается');
  assert.ok(ranks[ranks.length - 1][1] <= 3, 'на высоких трофеях — зона повышения');

  const topTable = buildLeagueTable(makeProgress(499, 2));
  const playerTop = topTable.find((row) => row.isPlayer);
  assert.equal(playerTop.rank, 1);
  assert.equal(playerTop.inPromotionZone, true);

  const midRank = getPlayerLeagueRank(makeProgress(400, 2));
  assert.ok(midRank > 3 && midRank < 20, 'в середине — вне топ-3 и не последний');
});

test('buildLeagueTable: при равных трофеях игрок выше бота, порядок детерминирован', () => {
  const baseline = withLeague(createDefaultProgress(), { trophies: 0, leagueIndex: 2 });
  const baseTable = buildLeagueTable(baseline);
  const bot = baseTable.find((row) => !row.isPlayer && row.score > 250);
  assert.ok(bot, 'нужен бот');
  const progress = withLeague(createDefaultProgress(), {
    trophies: bot.score,
    leagueIndex: 2,
  });
  const table = buildLeagueTable(progress);
  const player = table.find((row) => row.isPlayer);
  const tiedBot = table.find((row) => row.id === bot.id);
  assert.equal(player.score, tiedBot.score);
  assert.ok(player.rank < tiedBot.rank, 'при равенстве игрок выше бота');
  assert.deepEqual(table, buildLeagueTable(progress));
});
