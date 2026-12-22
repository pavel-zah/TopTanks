// Unit-тесты наград мета-игры: бой, сундуки, магазин (node --test).
// Запуск: node --test src/meta/logic/rewards.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import { AVATAR_IDS } from '../types.ts';
import {
  BATTLE_REWARDS,
  CHESTS,
  FREE_CHEST_BATTLES,
  FREE_CHEST_COOLDOWN_MS,
  SHOP_CARDS_COUNT,
  SHOP_CARD_CONFIGS,
  SHOP_REFRESH_BATTLES,
  SHOP_REFRESH_MS,
  TANK_CONFIGS,
} from '../config/index.ts';
import {
  MAP_CHEST_WINS_REQUIRED,
  applyBattleResult,
  applyChestLoot,
  buyShopCard,
  calculateBattleRewards,
  canOpenChest,
  generateChestLoot,
  generateShopCards,
  openChest,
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

function fixedRng(value) {
  return () => value;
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

test('4 победы → сундук карты (не сбрасывается до открытия), 30-й уровень — потолок', () => {
  const p = freeze({
    ...createDefaultProgress(),
    chestWinsProgress: 3,
    currentCampaignLevel: 30,
    maxCompletedLevel: 29,
  });
  const win = applyBattleResult(p, makeStats({ level: 30 }), 5000);
  assert.equal(win.summary.chestWinsProgress, MAP_CHEST_WINS_REQUIRED);
  assert.equal(win.summary.chestReady, true);
  assert.equal(win.progress.chestWinsProgress, 4);
  assert.equal(win.progress.currentCampaignLevel, 30);
  assert.equal(win.progress.maxCompletedLevel, 30);
  assert.equal(win.summary.unlockedLevel, null);

  const win2 = applyBattleResult(win.progress, makeStats({ level: 30 }), 6000);
  assert.equal(win2.progress.chestWinsProgress, 4, 'счётчик не превышает 4');
  assert.equal(win2.summary.chestReady, true);

  const lose = applyBattleResult(
    win2.progress,
    makeStats({ outcome: 'lose', level: 30 }),
    7000,
  );
  assert.equal(lose.progress.chestWinsProgress, 4, 'поражение не сбрасывает прогресс');

  const opened = openChest(win2.progress, 'map', 8000, fixedRng(0.3));
  assert.ok(opened);
  assert.equal(opened.progress.chestWinsProgress, 0);
  assert.equal(canOpenChest('map', opened.progress, 8000), false);
});

test('freeChestBattles: копится до 3 боёв и даёт доступ к бесплатному сундуку', () => {
  let p = freeze(createDefaultProgress());
  for (let i = 0; i < FREE_CHEST_BATTLES; i += 1) {
    p = applyBattleResult(p, makeStats({ outcome: i % 2 === 0 ? 'win' : 'lose' }), 1000 + i)
      .progress;
  }
  assert.equal(p.freeChestBattles, FREE_CHEST_BATTLES);
  assert.equal(canOpenChest('free', p, 2000), true);
  // после открытия по боям счётчик обнуляется, таймер ставится
  const opened = openChest(p, 'free', 2000, fixedRng(0.25));
  assert.ok(opened);
  assert.equal(opened.progress.freeChestBattles, 0);
  assert.equal(opened.progress.lastFreeChestAt, 2000);
  assert.equal(canOpenChest('free', opened.progress, 2000 + 1000), false);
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

test('canOpenChest: battle/map/free/heroic/epic', () => {
  const base = createDefaultProgress();
  assert.equal(canOpenChest('battle', base, 0), true);
  assert.equal(canOpenChest('map', base, 0), false);
  assert.equal(canOpenChest('map', { ...base, chestWinsProgress: 4 }, 0), true);

  assert.equal(canOpenChest('free', base, 0), true, 'ещё ни разу не открывался');
  const afterOpen = { ...base, lastFreeChestAt: 1000, freeChestBattles: 0 };
  assert.equal(canOpenChest('free', afterOpen, 1000), false);
  assert.equal(canOpenChest('free', afterOpen, 1000 + FREE_CHEST_COOLDOWN_MS - 1), false);
  assert.equal(canOpenChest('free', afterOpen, 1000 + FREE_CHEST_COOLDOWN_MS), true);
  assert.equal(
    canOpenChest(
      'free',
      { ...afterOpen, freeChestBattles: FREE_CHEST_BATTLES - 1 },
      1500,
    ),
    false,
  );
  assert.equal(
    canOpenChest('free', { ...afterOpen, freeChestBattles: FREE_CHEST_BATTLES }, 1500),
    true,
  );

  assert.equal(
    canOpenChest('heroic', { ...base, gems: CHESTS.heroic.gemCost - 1 }, 0),
    false,
  );
  assert.equal(canOpenChest('heroic', { ...base, gems: CHESTS.heroic.gemCost }, 0), true);
  assert.equal(
    canOpenChest('epic', { ...base, gems: CHESTS.epic.gemCost - 1 }, 0),
    false,
  );
  assert.equal(canOpenChest('epic', { ...base, gems: CHESTS.epic.gemCost }, 0), true);
});

test('generateChestLoot: 3 карточки, диапазоны, ветки оружия/деталей, детерминизм', () => {
  const p = freeze(createDefaultProgress());
  // Коллекция собрана — аватар не выпадает, проверяем прежние ветки лута.
  const noAvatarDrop = freeze({
    ...p,
    unlockedAvatars: [...AVATAR_IDS],
  });
  for (const kind of ['battle', 'map', 'free', 'heroic', 'epic']) {
    const chest = CHESTS[kind];
    const loot = generateChestLoot(kind, noAvatarDrop, fixedRng(0.25));
    assert.equal(loot.length, 3);
    assert.equal(loot[0].kind, 'coins');
    assert.ok(loot[0].amount >= chest.coins.min && loot[0].amount <= chest.coins.max);
    assert.equal(loot[1].kind, 'tank_cards');
    assert.equal(loot[1].tankId, 'avanguard');
    assert.ok(loot[1].amount >= chest.tankCards.min && loot[1].amount <= chest.tankCards.max);
    assert.equal(loot[2].kind, 'weapon_cards');
    assert.equal(loot[2].tankId, 'avanguard');
    assert.ok(TANK_CONFIGS.avanguard.weaponIds.includes(loot[2].weaponId));
    assert.ok(
      loot[2].amount >= chest.weaponCards.min && loot[2].amount <= chest.weaponCards.max,
    );

    const lootParts = generateChestLoot(kind, noAvatarDrop, fixedRng(0.75));
    assert.equal(lootParts.length, 3);
    assert.equal(lootParts[2].kind, 'parts');
    assert.ok(
      lootParts[2].amount >= chest.parts.min && lootParts[2].amount <= chest.parts.max,
    );
  }

  // При пустой коллекции battle с fixedRng 0.25 не гарантирует аватар (шанс 0.25, порог >=).
  const noAvatar = generateChestLoot('battle', p, fixedRng(0.25));
  assert.equal(noAvatar.length, 3);
  assert.equal(noAvatar[2].kind, 'weapon_cards');

  // одинаковый seed → одинаковый лут
  const a = generateChestLoot('heroic', p, seededRng(42));
  const b = generateChestLoot('heroic', p, seededRng(42));
  assert.deepEqual(a, b);
  assert.equal(p.coins, 0);
});

test('generateChestLoot: аватарный дроп заменяет третью карточку, детерминизм и все открыты', () => {
  const base = freeze(createDefaultProgress());

  // heroic: шанс 0.8 → при rng 0.25 аватар выпадает; индекс 0.25 * 9 = 2 → scout.
  const heroic = generateChestLoot('heroic', base, fixedRng(0.25));
  assert.equal(heroic.length, 3);
  assert.equal(heroic[0].kind, 'coins');
  assert.equal(heroic[1].kind, 'tank_cards');
  assert.deepEqual(heroic[2], { kind: 'avatar', avatarId: 'scout' });
  // Если аватар не выпал — прежняя третья карточка.
  assert.equal(generateChestLoot('heroic', base, fixedRng(0.9))[2].kind, 'parts');

  // battle: шанс 0.25, rng 0.1 < 0.25 → аватар (индекс 0 → gunner).
  const battle = generateChestLoot('battle', base, fixedRng(0.1));
  assert.deepEqual(battle[2], { kind: 'avatar', avatarId: 'gunner' });
  // battle rng 0.25 >= шанса 0.25 → аватар не выпал.
  assert.notEqual(generateChestLoot('battle', base, fixedRng(0.25))[2].kind, 'avatar');

  // epic: шанс 1 — гарантированный аватар, пока коллекция не собрана.
  const epic = generateChestLoot('epic', base, fixedRng(0));
  assert.equal(epic.length, 3);
  assert.deepEqual(epic[2], { kind: 'avatar', avatarId: 'gunner' });

  // Одинаковый rng → одинаковый лут с аватаром.
  assert.deepEqual(
    generateChestLoot('map', base, seededRng(99)),
    generateChestLoot('map', base, seededRng(99)),
  );

  // Все аватары уже открыты — дроп не выпадает даже в epic.
  const allOpen = freeze({ ...base, unlockedAvatars: [...AVATAR_IDS] });
  for (const kind of ['battle', 'map', 'free', 'heroic', 'epic']) {
    const loot = generateChestLoot(kind, allOpen, fixedRng(0));
    assert.equal(loot.length, 3);
    assert.notEqual(loot[2].kind, 'avatar');
  }
});

test('openChest: аватарная карточка открывает аватар в прогрессе', () => {
  const base = freeze({ ...createDefaultProgress(), gems: CHESTS.epic.gemCost });
  const opened = openChest(base, 'epic', 1000, fixedRng(0.1));
  assert.ok(opened);
  assert.equal(opened.progress.gems, 0);
  assert.equal(opened.loot.length, 3);
  assert.deepEqual(opened.loot[2], { kind: 'avatar', avatarId: 'gunner' });
  assert.ok(opened.progress.unlockedAvatars.includes('gunner'));
  assert.equal(opened.progress.selectedAvatarId, 'recruit');
  assert.equal(base.unlockedAvatars.includes('gunner'), false);
});

test('applyChestLoot: валюты, карточки танка/оружия → звёзды, коллекционер', () => {
  const base = freeze(createDefaultProgress());
  let next = applyChestLoot(base, [
    { kind: 'coins', amount: 120 },
    { kind: 'parts', amount: 15 },
    { kind: 'tank_cards', tankId: 'avanguard', amount: 5 },
  ]);
  assert.equal(next.coins, 120);
  assert.equal(next.parts, 15);
  assert.equal(next.tanks.avanguard.stars, 2);
  assert.equal(next.tanks.avanguard.cards, 0);
  assert.equal(base.coins, 0);
  assert.equal(base.tanks.avanguard.stars, 1);

  // weapon_cards двигают карточки соответствующего танка (10 карточек → 3★)
  next = applyChestLoot(freeze(next), [
    { kind: 'weapon_cards', tankId: 'avanguard', weaponId: 'bazooka', amount: 10 },
  ]);
  assert.equal(next.tanks.avanguard.stars, 3);
  assert.equal(next.tanks.avanguard.cards, 0);

  // коллекционер синхронизируется при 2 открытых танках
  const baseTwo = createDefaultProgress();
  const withTwo = freeze({
    ...baseTwo,
    tanks: { ...baseTwo.tanks, cryo: { ...baseTwo.tanks.cryo, unlocked: true } },
  });
  const synced = applyChestLoot(withTwo, [{ kind: 'coins', amount: 1 }]);
  assert.equal(synced.achievements.collector.progress, 2);
});

test('openChest: free/heroic/epic/battle/map — цены, таймеры, сбросы', () => {
  // free: ставит lastFreeChestAt и обнуляет freeChestBattles
  let base = freeze({ ...createDefaultProgress(), freeChestBattles: 2 });
  const free = openChest(base, 'free', 50_000, fixedRng(0.25));
  assert.ok(free);
  assert.equal(free.loot.length, 3);
  assert.equal(free.progress.lastFreeChestAt, 50_000);
  assert.equal(free.progress.freeChestBattles, 0);
  assert.ok(free.progress.coins >= CHESTS.free.coins.min);
  assert.equal(openChest(free.progress, 'free', 60_000, fixedRng(0.25)), null);

  // heroic: списывает 10 кристаллов
  base = freeze({ ...createDefaultProgress(), gems: CHESTS.heroic.gemCost + 5 });
  const heroic = openChest(base, 'heroic', 1000, fixedRng(0.25));
  assert.ok(heroic);
  assert.equal(heroic.progress.gems, 5);
  assert.equal(canOpenChest('heroic', heroic.progress, 1000), false);
  assert.ok(heroic.progress.coins >= CHESTS.heroic.coins.min);

  // epic: списывает 20 кристаллов
  base = freeze({ ...createDefaultProgress(), gems: CHESTS.epic.gemCost });
  const epic = openChest(base, 'epic', 1000, fixedRng(0.25));
  assert.ok(epic);
  assert.equal(epic.progress.gems, 0);
  assert.ok(epic.progress.coins >= CHESTS.epic.coins.min);

  // нехватка кристаллов → null
  base = freeze({ ...createDefaultProgress(), gems: CHESTS.heroic.gemCost - 1 });
  assert.equal(openChest(base, 'heroic', 1000, fixedRng(0.25)), null);
  assert.equal(openChest(base, 'epic', 1000, fixedRng(0.25)), null);

  // battle: доступен всегда, кристаллы не трогает
  base = freeze(createDefaultProgress());
  const battle = openChest(base, 'battle', 1000, fixedRng(0.25));
  assert.ok(battle);
  assert.equal(battle.progress.gems, 0);
  assert.equal(battle.progress.parts, 0);
  assert.ok(battle.progress.coins >= CHESTS.battle.coins.min);
  assert.equal(battle.progress.tanks.avanguard.stars, 1);
  assert.ok(battle.progress.tanks.avanguard.cards > 0);

  // map: недоступен без 4 побед, открытие обнуляет прогресс
  base = freeze({ ...createDefaultProgress(), chestWinsProgress: 3 });
  assert.equal(openChest(base, 'map', 1000, fixedRng(0.25)), null);
  base = freeze({ ...base, chestWinsProgress: 4 });
  const map = openChest(base, 'map', 1000, fixedRng(0.25));
  assert.ok(map);
  assert.equal(map.progress.chestWinsProgress, 0);
  assert.ok(map.progress.coins >= CHESTS.map.coins.min);
});
