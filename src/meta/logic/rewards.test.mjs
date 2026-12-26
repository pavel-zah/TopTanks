// Unit-тесты наград мета-игры: бой, сундуки, магазин (node --test).
// Запуск: node --test src/meta/logic/rewards.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import {
  BATTLE_REWARDS,
  SHOP_CARDS_COUNT,
  SHOP_CARD_CONFIGS,
  SHOP_REFRESH_BATTLES,
  SHOP_REFRESH_MS,
  TANK_CONFIGS,
} from '../config/index.ts';
import {
  MAP_CHEST_WINS_REQUIRED,
  applyBattleResult,
  buyShopCard,
  calculateBattleRewards,
  generateShopCards,
  refreshShopIfNeeded,
} from './rewards.ts';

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

function makeStats(overrides = {}) {
  return {
    outcome: 'win',
    level: 1,
    weaponId: 'bazooka',
    damageDealt: 100,
    damageTaken: 20,
    turns: 4,
    durationSec: 40,
    maxPlayerHitStreak: 0,
    acidDrops: 0,
    barrelBlastsNearEnemy: 0,
    ...overrides,
  };
}

function seededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test('calculateBattleRewards: победа 1 уровня, XP, unlockedLevel, без мутаций', () => {
  const p = freeze(createDefaultProgress());
  const summary = calculateBattleRewards(makeStats({ damageDealt: 123 }), p);
  assert.equal(summary.outcome, 'win');
  assert.equal(summary.coins, BATTLE_REWARDS.winCoinsBase);
  assert.equal(summary.xp, BATTLE_REWARDS.winXpBase);
  assert.equal(
    summary.parts,
    Math.round((BATTLE_REWARDS.winPartsMin + BATTLE_REWARDS.winPartsMax) / 2),
  );
  assert.equal(summary.gems, 0);
  assert.equal(summary.streakMultiplier, 1);
  assert.equal(summary.winStreak, 1);
  assert.equal(summary.chestWinsProgress, 1);
  assert.equal(summary.chestReady, false);
  assert.equal(summary.unlockedLevel, 2);
  assert.equal(summary.xpLeveledUp, false);
  assert.equal(summary.newPlayerLevel, 1);
  assert.equal(summary.newPlayerXp, BATTLE_REWARDS.winXpBase);
  assert.equal(p.winStreak, 0);
  assert.equal(p.coins, 0);
});

test('calculateBattleRewards: винстрик-множители 1.2/1.5, босс, поражение', () => {
  const base = createDefaultProgress();

  // 3-я победа подряд → 1.2; 5-й уровень — босс
  let p = freeze({ ...base, winStreak: 2 });
  let s = calculateBattleRewards(makeStats({ level: 5 }), p);
  assert.equal(s.winStreak, 3);
  assert.equal(s.streakMultiplier, 1.2);
  const bossBaseCoins =
    BATTLE_REWARDS.winCoinsBase +
    BATTLE_REWARDS.winCoinsPerLevel * 4 +
    BATTLE_REWARDS.bossBonusCoins;
  assert.equal(s.coins, Math.round(bossBaseCoins * 1.2));
  assert.equal(s.xp, BATTLE_REWARDS.winXpBase + BATTLE_REWARDS.winXpPerLevel * 4);
  assert.equal(
    s.parts,
    Math.round((BATTLE_REWARDS.winPartsMin + BATTLE_REWARDS.winPartsMax) / 2) +
      BATTLE_REWARDS.bossBonusParts,
  );
  assert.equal(s.gems, BATTLE_REWARDS.bossBonusGems);

  // 5-я победа подряд → 1.5
  p = freeze({ ...base, winStreak: 4 });
  s = calculateBattleRewards(makeStats({ level: 1 }), p);
  assert.equal(s.winStreak, 5);
  assert.equal(s.streakMultiplier, 1.5);
  assert.equal(s.coins, Math.round(BATTLE_REWARDS.winCoinsBase * 1.5));

  // поражение: утешительные монеты/XP, стрик сброшен, без деталей/кристаллов
  p = freeze({ ...base, winStreak: 4, chestWinsProgress: 2 });
  s = calculateBattleRewards(makeStats({ outcome: 'lose', level: 5 }), p);
  assert.equal(s.outcome, 'lose');
  assert.equal(s.winStreak, 0);
  assert.equal(s.streakMultiplier, 1);
  assert.equal(s.coins, BATTLE_REWARDS.loseCoinsBase + BATTLE_REWARDS.loseCoinsPerLevel * 4);
  assert.equal(s.xp, BATTLE_REWARDS.loseXpBase + BATTLE_REWARDS.loseXpPerLevel * 4);
  assert.equal(s.parts, 0);
  assert.equal(s.gems, 0);
  assert.equal(s.chestWinsProgress, 2);
  assert.equal(s.unlockedLevel, null);
});

test('calculateBattleRewards: coinMultiplier умножает монеты победы/поражения и клампится', () => {
  const p = freeze({ ...createDefaultProgress(), winStreak: 2 });
  const win = calculateBattleRewards(makeStats({ level: 1 }), p, 1.2);
  // 60 * 1.2 (винстрик 3) = 72, затем *1.2 (Мародёр) = 86.4 → 86
  assert.equal(win.streakMultiplier, 1.2);
  assert.equal(win.coins, Math.round(60 * 1.2 * 1.2));
  assert.equal(win.winStreak, 3);
  assert.equal(p.coins, 0);

  const loseBase = BATTLE_REWARDS.loseCoinsBase;
  const lose = calculateBattleRewards(
    makeStats({ outcome: 'lose', level: 1 }),
    freeze(createDefaultProgress()),
    1.3,
  );
  assert.equal(lose.coins, Math.round(loseBase * 1.3));
  assert.equal(lose.streakMultiplier, 1);

  const fallback = calculateBattleRewards(
    makeStats({ level: 1 }),
    freeze(createDefaultProgress()),
    Number.NaN,
  );
  assert.equal(fallback.coins, BATTLE_REWARDS.winCoinsBase);
});

test('applyBattleResult: coinMultiplier и rng согласованы с прогрессом и магазином', () => {
  const p = freeze({
    ...createDefaultProgress(),
    coins: 10,
    winStreak: 2,
    maxCompletedLevel: 1,
    currentCampaignLevel: 2,
  });
  const result = applyBattleResult(p, makeStats({ level: 1 }), 5000, seededRng(7), 1.5);
  assert.equal(result.summary.coins, Math.round(BATTLE_REWARDS.winCoinsBase * 1.2 * 1.5));
  assert.equal(result.progress.coins, 10 + result.summary.coins);
  assert.equal(result.progress.shop.cards.length, SHOP_CARDS_COUNT);
  assert.equal(p.coins, 10);
});

test('applyBattleResult: прогресс, кампания, рекорды, freeChestBattles, XP/уровень, магазин', () => {
  const p = freeze({
    ...createDefaultProgress(),
    coins: 10,
    parts: 1,
    gems: 3,
    playerXp: 90,
  });
  const win = applyBattleResult(p, makeStats({ level: 1, damageDealt: 120 }), 1000);
  assert.equal(win.summary.coins, BATTLE_REWARDS.winCoinsBase);
  assert.equal(win.progress.coins, 10 + win.summary.coins);
  assert.equal(win.progress.parts, 1 + win.summary.parts);
  assert.equal(win.progress.gems, 3);
  assert.equal(win.progress.currentCampaignLevel, 2);
  assert.equal(win.progress.maxCompletedLevel, 1);
  assert.equal(win.progress.winStreak, 1);
  assert.equal(win.progress.bestWinStreak, 1);
  assert.equal(win.progress.chestWinsProgress, 1);
  assert.equal(win.progress.freeChestBattles, 1);
  assert.equal(win.progress.records.level_1, 120);
  // XP: 90 + 40 = 130 → 2 уровень, 30 XP
  assert.equal(win.summary.xpLeveledUp, true);
  assert.equal(win.summary.newPlayerLevel, 2);
  assert.equal(win.summary.newPlayerXp, 30);
  assert.equal(win.progress.playerLevel, 2);
  assert.equal(win.progress.playerXp, 30);
  // первый вызов освежает пустой магазин
  assert.equal(win.progress.shop.cards.length, SHOP_CARDS_COUNT);
  assert.equal(win.progress.shop.refreshAt, 1000 + SHOP_REFRESH_MS);
  assert.equal(win.progress.shop.battlesSinceRefresh, 0);

  // поражение не двигает кампанию, рекорд не уменьшается, стрик сбрасывается
  const losing = freeze({
    ...win.progress,
    winStreak: 2,
    bestWinStreak: 4,
    records: { level_1: 200 },
  });
  const lose = applyBattleResult(
    losing,
    makeStats({ outcome: 'lose', level: 1, damageDealt: 90 }),
    2000,
  );
  assert.equal(lose.progress.winStreak, 0);
  assert.equal(lose.progress.bestWinStreak, 4);
  assert.equal(lose.progress.records.level_1, 200);
  assert.equal(lose.progress.currentCampaignLevel, losing.currentCampaignLevel);
  assert.equal(lose.progress.maxCompletedLevel, losing.maxCompletedLevel);
  assert.equal(lose.summary.unlockedLevel, null);
  assert.ok(lose.progress.coins > losing.coins, 'утешительные монеты начислены');
  assert.equal(lose.summary.xp, BATTLE_REWARDS.loseXpBase);
  assert.equal(lose.progress.shop.battlesSinceRefresh, 1);

  // новый рекорд урона обновляет запись
  const lose2 = applyBattleResult(
    lose.progress,
    makeStats({ outcome: 'lose', level: 1, damageDealt: 250 }),
    3000,
  );
  assert.equal(lose2.progress.records.level_1, 250);
});

test('4 победы → сброс счётчика без сундука в pendingChests (выдаёт MetaStore), 30-й уровень — потолок', () => {
  const p = freeze({
    ...createDefaultProgress(),
    chestWinsProgress: 3,
    currentCampaignLevel: 30,
    maxCompletedLevel: 29,
  });
  const win = applyBattleResult(p, makeStats({ level: 30 }), 5000);
  assert.equal(win.summary.chestWinsProgress, MAP_CHEST_WINS_REQUIRED);
  assert.equal(win.summary.chestReady, true);
  assert.equal(win.progress.chestWinsProgress, 0);
  assert.deepEqual(win.progress.pendingChests, []);
  assert.equal(win.progress.currentCampaignLevel, 30);
  assert.equal(win.progress.maxCompletedLevel, 30);
  assert.equal(win.summary.unlockedLevel, null);

  // Следующая победа снова копит 1/4, очередь остаётся пустой до MetaStore.
  const win2 = applyBattleResult(win.progress, makeStats({ level: 30 }), 6000);
  assert.equal(win2.summary.chestWinsProgress, 1);
  assert.equal(win2.summary.chestReady, false);
  assert.equal(win2.progress.chestWinsProgress, 1);
  assert.deepEqual(win2.progress.pendingChests, []);

  const lose = applyBattleResult(
    win2.progress,
    makeStats({ outcome: 'lose', level: 30 }),
    7000,
  );
  assert.equal(lose.progress.chestWinsProgress, 1, 'поражение не сбрасывает прогресс');
  assert.deepEqual(lose.progress.pendingChests, []);
});

test('магазин: generateShopCards — 3 уникальные карточки по конфигам', () => {
  const p = freeze(createDefaultProgress());
  for (let seed = 1; seed <= 20; seed += 1) {
    const cards = generateShopCards(p, seededRng(seed));
    assert.equal(cards.length, SHOP_CARDS_COUNT);
    assert.equal(new Set(cards.map((card) => card.id)).size, SHOP_CARDS_COUNT);
    for (const card of cards) {
      assert.equal(card.purchased, false);
      assert.ok(['tank_cards', 'weapon_cards'].includes(card.kind));
      const config = SHOP_CARD_CONFIGS[card.kind];
      assert.ok(Number.isInteger(card.amount));
      assert.ok(card.amount >= config.amount.min && card.amount <= config.amount.max);
      assert.equal(card.price, card.amount * config.pricePerCard);
      assert.equal(card.tankId, 'avanguard');
      if (card.kind === 'weapon_cards') {
        assert.ok(TANK_CONFIGS.avanguard.weaponIds.includes(card.weaponId));
      }
    }
  }
});

test('магазин: обновление по таймеру/3 боям и покупка карточки', () => {
  let p = freeze(createDefaultProgress());
  p = refreshShopIfNeeded(p, 10_000, seededRng(1));
  assert.equal(p.shop.cards.length, SHOP_CARDS_COUNT);
  assert.equal(p.shop.refreshAt, 10_000 + SHOP_REFRESH_MS);
  assert.equal(p.shop.battlesSinceRefresh, 0);

  // до истечения времени и <3 боёв — возвращается тот же прогресс
  const same = refreshShopIfNeeded(p, 10_000 + SHOP_REFRESH_MS - 1, seededRng(2));
  assert.equal(same, p);

  // время истекло — новая витрина
  const byTime = refreshShopIfNeeded(p, 10_000 + SHOP_REFRESH_MS, seededRng(3));
  assert.notEqual(byTime, p);
  assert.equal(byTime.shop.battlesSinceRefresh, 0);
  assert.equal(byTime.shop.refreshAt, 10_000 + 2 * SHOP_REFRESH_MS);
  assert.equal(byTime.shop.cards.length, SHOP_CARDS_COUNT);

  // 3 боя — новая витрина
  const byBattles = freeze({
    ...p,
    shop: { ...p.shop, battlesSinceRefresh: SHOP_REFRESH_BATTLES },
  });
  const refreshed = refreshShopIfNeeded(byBattles, 10_000, seededRng(4));
  assert.notEqual(refreshed, byBattles);
  assert.equal(refreshed.shop.battlesSinceRefresh, 0);
  assert.equal(refreshed.shop.refreshAt, 10_000 + SHOP_REFRESH_MS);
  assert.equal(refreshed.shop.cards.length, SHOP_CARDS_COUNT);

  // бои через applyBattleResult: 3-й бой после свежей витрины обновляет её
  let battle = p;
  battle = applyBattleResult(battle, makeStats({ level: 1 }), 10_001).progress;
  assert.equal(battle.shop.battlesSinceRefresh, 1);
  battle = applyBattleResult(battle, makeStats({ level: 1 }), 10_002).progress;
  assert.equal(battle.shop.battlesSinceRefresh, 2);
  battle = applyBattleResult(battle, makeStats({ level: 1 }), 10_003).progress;
  assert.equal(battle.shop.battlesSinceRefresh, 0);
  assert.equal(battle.shop.refreshAt, 10_003 + SHOP_REFRESH_MS);

  // покупка карточки
  const card = refreshed.shop.cards[0];
  const poor = freeze({ ...refreshed, coins: card.price - 1 });
  assert.equal(buyShopCard(poor, card.id).ok, false);
  const rich = freeze({ ...refreshed, coins: card.price + 100 });
  const bought = buyShopCard(rich, card.id);
  assert.equal(bought.ok, true);
  assert.equal(bought.progress.coins, 100);
  assert.equal(bought.progress.shop.cards[0].purchased, true);
  assert.equal(bought.progress.shop.cards[1].purchased, false);
  assert.equal(rich.shop.cards[0].purchased, false, 'вход не мутирован');
  assert.equal(buyShopCard(bought.progress, card.id).ok, false, 'повторная покупка');
  assert.equal(buyShopCard(bought.progress, 'unknown').ok, false);
});
