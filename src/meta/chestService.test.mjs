// Unit-тесты сервиса новых сундуков (Спринт L1): Starr-Drop, пити, генерация/начисление
// лута, очередь pending, магазин, рекламный сундук и детерминизм rng.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from './defaults.ts';
import { AVATAR_IDS, TANK_IDS } from './types.ts';
import {
  AD_CHEST_DAILY_LIMIT,
  AD_CHEST_TIER,
  CHEST_TIERS,
  CHEST_TIER_CONFIGS,
  MAX_PENDING_CHESTS,
  OVERFLOW_COINS_PER_CARD,
  PITY_THRESHOLD,
  SKIN_DUPLICATE_COINS,
  SKIN_IDS,
  STARR_TAP_COUNT,
  getTankUnitRarity,
} from './lootConfig.ts';
import {
  applyChestLoot,
  buyChest,
  canBuyChest,
  canClaimAdChest,
  claimAdChest,
  dequeuePendingChest,
  enqueuePendingChest,
  generateChestLoot,
  getAdChestsRemainingToday,
  getAdChestsUsedToday,
  getNextPityCounter,
  grantChestOrOpen,
  hasPityResettingLoot,
  openChestTier,
  rollStarrDrop,
} from './chestService.ts';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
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

function scriptedRng(values) {
  let index = 0;
  return () => {
    const value = values[index] ?? 0;
    index += 1;
    return value;
  };
}

function withAllAvatars(progress) {
  return freeze({ ...progress, unlockedAvatars: [...AVATAR_IDS] });
}

// ---------------------------------------------------------------------------
// Starr-Drop и пити
// ---------------------------------------------------------------------------

test('rollStarrDrop: 3 тапа последовательно апгрейдят basic → rare → epic → legendary', () => {
  const result = rollStarrDrop('basic', 0, scriptedRng([0.1, 0.05, 0.01]));
  assert.equal(STARR_TAP_COUNT, 3);
  assert.equal(result.baseTier, 'basic');
  assert.equal(result.finalTier, 'legendary');
  assert.deepEqual(result.steps, ['rare', 'epic', 'legendary']);
  assert.equal(result.pityTriggered, false);

  // Провалы на тапах оставляют тир прежним.
  const none = rollStarrDrop('basic', 0, scriptedRng([0.9, 0.9, 0.9]));
  assert.equal(none.finalTier, 'basic');
  assert.deepEqual(none.steps, [null, null, null]);
  assert.equal(none.pityTriggered, false);

  const partial = rollStarrDrop('basic', 0, scriptedRng([0.1, 0.5, 0.5]));
  assert.equal(partial.finalTier, 'rare');
  assert.deepEqual(partial.steps, ['rare', null, null]);

  // У legendary шанс апгрейда 0 — rng не вызывается.
  let calls = 0;
  const legend = rollStarrDrop('legendary', 0, () => {
    calls += 1;
    return 0;
  });
  assert.equal(calls, 0);
  assert.equal(legend.finalTier, 'legendary');
  assert.deepEqual(legend.steps, [null, null, null]);
});

test('rollStarrDrop: пити на 6-м открытии гарантирует epic, но не откатывает legendary', () => {
  const forced = rollStarrDrop('basic', PITY_THRESHOLD, fixedRng(0.99));
  assert.equal(forced.finalTier, 'epic');
  assert.equal(forced.pityTriggered, true);
  assert.deepEqual(forced.steps, [null, null, 'epic']);

  const notYet = rollStarrDrop('basic', PITY_THRESHOLD - 1, fixedRng(0.99));
  assert.equal(notYet.finalTier, 'basic');
  assert.equal(notYet.pityTriggered, false);

  // Если тапы уже дошли до epic — пити не срабатывает принудительно.
  const viaTaps = rollStarrDrop('basic', PITY_THRESHOLD, scriptedRng([0, 0, 0.5]));
  assert.equal(viaTaps.finalTier, 'epic');
  assert.equal(viaTaps.pityTriggered, false);
  assert.deepEqual(viaTaps.steps, ['rare', 'epic', null]);

  const fromLegendary = rollStarrDrop('legendary', PITY_THRESHOLD, fixedRng(0.99));
  assert.equal(fromLegendary.finalTier, 'legendary');
  assert.equal(fromLegendary.pityTriggered, false);
});

test('hasPityResettingLoot/getNextPityCounter: сброс на редких карточках, скинах и танках', () => {
  assert.equal(hasPityResettingLoot([]), false);
  assert.equal(hasPityResettingLoot([{ kind: 'coins', amount: 10 }]), false);
  assert.equal(
    hasPityResettingLoot([{ kind: 'tank_cards', tankId: 'avanguard', amount: 1 }]),
    false,
  );
  assert.equal(
    hasPityResettingLoot([{ kind: 'tank_cards', tankId: 'inferno', amount: 1 }]),
    true,
    'редкость берётся из конфига танка (epic)',
  );
  assert.equal(
    hasPityResettingLoot([{ kind: 'tank_cards', tankId: 'groza', amount: 1 }]),
    true,
    'groza — legendary',
  );
  assert.equal(
    hasPityResettingLoot([
      { kind: 'tank_cards', tankId: 'avanguard', amount: 1, rarity: 'epic' },
    ]),
    true,
  );
  assert.equal(
    hasPityResettingLoot([
      {
        kind: 'tank_cards',
        tankId: 'groza',
        amount: 1,
        convertedFromOverflow: true,
      },
    ]),
    true,
    'overflow-карточка тоже сбрасывает пити',
  );
  assert.equal(
    hasPityResettingLoot([{ kind: 'weapon_cards', tankId: 'groza', weaponId: 'barrage', amount: 1 }]),
    false,
  );
  assert.equal(
    hasPityResettingLoot([{ kind: 'skin', tankId: 'avanguard', skinId: 'camo' }]),
    true,
  );
  assert.equal(hasPityResettingLoot([{ kind: 'unlock_unit', tankId: 'cryo' }]), true);

  assert.equal(getNextPityCounter(0, []), 1);
  assert.equal(getNextPityCounter(4, []), PITY_THRESHOLD);
  assert.equal(getNextPityCounter(5, []), PITY_THRESHOLD);
  assert.equal(
    getNextPityCounter(2, [{ kind: 'tank_cards', tankId: 'inferno', amount: 1 }]),
    0,
  );
  assert.equal(
    getNextPityCounter(2, [{ kind: 'tank_cards', tankId: 'avanguard', amount: 1 }]),
    3,
  );
  assert.equal(getNextPityCounter(2, [{ kind: 'skin', tankId: 'cryo', skinId: 'neon' }]), 0);
  assert.equal(getNextPityCounter(3, [{ kind: 'unlock_unit', tankId: 'titan' }]), 0);
});

// ---------------------------------------------------------------------------
// Генерация лута
// ---------------------------------------------------------------------------

test('generateChestLoot: детерминированный порядок rng и диапазоны по тирам', () => {
  const base = freeze(createDefaultProgress());
  const noAvatars = withAllAvatars(base);

  // basic: монеты, карточки common (chance 1), провал rare (chance .15), без деталей.
  const basic = generateChestLoot('basic', noAvatars, scriptedRng([0, 0, 0.5]));
  assert.deepEqual(basic, [
    { kind: 'coins', amount: 100 },
    { kind: 'tank_cards', tankId: 'avanguard', amount: 3, rarity: 'common' },
  ]);

  const basicRareHit = generateChestLoot('basic', noAvatars, scriptedRng([0, 0, 0.1, 0]));
  assert.deepEqual(basicRareHit, [
    { kind: 'coins', amount: 100 },
    { kind: 'tank_cards', tankId: 'avanguard', amount: 3, rarity: 'common' },
    { kind: 'tank_cards', tankId: 'cryo', amount: 1, rarity: 'rare' },
  ]);

  // rare: монеты → детали → карточки rare → провал скина (10%).
  const rare = generateChestLoot('rare', noAvatars, scriptedRng([0, 0, 0, 0.5]));
  assert.deepEqual(rare, [
    { kind: 'coins', amount: 350 },
    { kind: 'parts', amount: 15 },
    { kind: 'tank_cards', tankId: 'cryo', amount: 4, rarity: 'rare' },
  ]);

  for (const tier of CHEST_TIERS) {
    const config = CHEST_TIER_CONFIGS[tier];
    for (let seed = 1; seed <= 30; seed += 1) {
      const a = generateChestLoot(tier, base, seededRng(seed));
      const b = generateChestLoot(tier, base, seededRng(seed));
      assert.deepEqual(a, b, `${tier}/${seed}: детерминизм`);

      const coins = a.filter((card) => card.kind === 'coins');
      assert.equal(coins.length, 1);
      assert.ok(
        coins[0].amount >= config.coins.min && coins[0].amount <= config.coins.max,
        `${tier}: монеты`,
      );

      const parts = a.filter((card) => card.kind === 'parts');
      if (config.parts.max > 0) {
        assert.equal(parts.length, 1, `${tier}: детали`);
        assert.ok(parts[0].amount >= config.parts.min && parts[0].amount <= config.parts.max);
      } else {
        assert.equal(parts.length, 0, `${tier}: детали не должны выпадать`);
      }

      const tankCards = a.filter((card) => card.kind === 'tank_cards');
      assert.ok(tankCards.length >= 1, `${tier}: должна быть хотя бы гарантированная карточка`);
      for (const card of tankCards) {
        const rarity = getTankUnitRarity(card.tankId);
        assert.equal(card.rarity, rarity);
        const rule = config.cardDrops.find((item) => item.rarities.includes(rarity));
        assert.ok(rule, `${tier}: редкость ${rarity} должна быть в правилах`);
        assert.ok(card.amount >= rule.min && card.amount <= rule.max);
        assert.equal(card.convertedFromOverflow, undefined, 'на 1★ overflow не помечается');
      }

      const skins = a.filter((card) => card.kind === 'skin');
      for (const card of skins) {
        assert.ok(SKIN_IDS.includes(card.skinId));
        assert.ok(config.skinRarities.includes(card.rarity));
        assert.equal(card.duplicate, undefined, 'в базовом прогрессе есть неоткрытые скины');
      }

      const avatars = a.filter((card) => card.kind === 'avatar');
      for (const card of avatars) {
        assert.ok(AVATAR_IDS.includes(card.avatarId));
        assert.notEqual(card.avatarId, 'recruit', 'открытый аватар не должен выпадать');
      }

      const unlocks = a.filter((card) => card.kind === 'unlock_unit');
      if (unlocks.length > 0) {
        assert.ok(config.instantUnlockChance !== undefined, 'unlock_unit только у legendary');
        for (const card of unlocks) {
          assert.ok(TANK_IDS.includes(card.tankId));
          assert.notEqual(card.tankId, 'avanguard', 'открытый танк не должен выпадать');
          assert.equal(card.rarity, getTankUnitRarity(card.tankId));
        }
      }
    }
  }
});

test('generateChestLoot: legendary — скин, мгновенное открытие танка и дубликат скина', () => {
  const base = freeze(createDefaultProgress());

  // Особый ролл сработал (.1 < .5), мгновенное открытие сработало (.1 < .5) → unlock_unit cryo.
  const unlock = generateChestLoot(
    'legendary',
    base,
    scriptedRng([0, 0, 0, 0, 0.1, 0.1, 0, 0, 0]),
  );
  assert.deepEqual(unlock, [
    { kind: 'coins', amount: 1500 },
    { kind: 'parts', amount: 70 },
    { kind: 'tank_cards', tankId: 'inferno', amount: 5, rarity: 'epic' },
    { kind: 'unlock_unit', tankId: 'cryo', rarity: 'rare' },
    { kind: 'avatar', avatarId: 'gunner' },
  ]);

  // Особый ролл сработал, мгновенное открытие нет (.9 >= .5) → скин neon для avanguard.
  const skin = generateChestLoot(
    'legendary',
    base,
    scriptedRng([0, 0, 0, 0, 0.1, 0.9, 0, 0, 0]),
  );
  assert.deepEqual(skin, [
    { kind: 'coins', amount: 1500 },
    { kind: 'parts', amount: 70 },
    { kind: 'tank_cards', tankId: 'inferno', amount: 5, rarity: 'epic' },
    { kind: 'skin', tankId: 'avanguard', skinId: 'neon', rarity: 'epic' },
    { kind: 'avatar', avatarId: 'gunner' },
  ]);

  // Особый ролл не сработал (.9 >= .5) → ни скина, ни танка.
  const none = generateChestLoot('legendary', base, scriptedRng([0, 0, 0, 0, 0.9, 0, 0]));
  assert.deepEqual(
    none.map((card) => card.kind),
    ['coins', 'parts', 'tank_cards', 'avatar'],
  );
  assert.deepEqual(none[3], { kind: 'avatar', avatarId: 'gunner' });
});

test('generateChestLoot: дубликат скина помечается duplicate, когда все скины тира открыты', () => {
  const base = createDefaultProgress();
  const allSkinsOpen = freeze({
    ...base,
    unlockedAvatars: [...AVATAR_IDS],
    unlockedSkins: Object.fromEntries(TANK_IDS.map((id) => [id, ['default', 'camo', 'neon']])),
  });
  // epic: монеты, детали, карточка epic, скин сработал (.1 < .25) → все camo/neon открыты.
  const loot = generateChestLoot('epic', allSkinsOpen, scriptedRng([0, 0, 0, 0, 0.1, 0]));
  assert.deepEqual(loot, [
    { kind: 'coins', amount: 700 },
    { kind: 'parts', amount: 35 },
    { kind: 'tank_cards', tankId: 'inferno', amount: 3, rarity: 'epic' },
    { kind: 'skin', tankId: 'avanguard', skinId: 'camo', rarity: 'rare', duplicate: true },
  ]);
});

test('generateChestLoot: 5★-танк помечает свои карточки convertedFromOverflow', () => {
  const base = createDefaultProgress();
  const maxedAvanguard = freeze({
    ...base,
    unlockedAvatars: [...AVATAR_IDS],
    tanks: {
      ...base.tanks,
      avanguard: { ...base.tanks.avanguard, stars: 5 },
    },
  });
  const loot = generateChestLoot('basic', maxedAvanguard, scriptedRng([0, 0, 0.5]));
  assert.deepEqual(loot[1], {
    kind: 'tank_cards',
    tankId: 'avanguard',
    amount: 3,
    rarity: 'common',
    convertedFromOverflow: true,
  });
});

// ---------------------------------------------------------------------------
// Начисление лута
// ---------------------------------------------------------------------------

test('applyChestLoot: валюты, карточки, overflow 5★, аватары и коллекционер', () => {
  const base = freeze(createDefaultProgress());
  const next = applyChestLoot(base, [
    { kind: 'coins', amount: 120 },
    { kind: 'parts', amount: 15 },
    { kind: 'tank_cards', tankId: 'avanguard', amount: 5, rarity: 'common' },
    { kind: 'weapon_cards', tankId: 'avanguard', weaponId: 'bazooka', amount: 2 },
  ]);
  assert.equal(next.coins, 120);
  assert.equal(next.parts, 15);
  assert.equal(next.tanks.avanguard.stars, 1);
  assert.equal(next.tanks.avanguard.cards, 7);
  assert.equal(base.coins, 0);

  // 5★: обычная карточка танка конвертируется в монеты по редкости.
  const fiveStars = freeze({
    ...base,
    coins: 10,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, stars: 5, cards: 0 } },
  });
  const overflow = applyChestLoot(fiveStars, [
    { kind: 'tank_cards', tankId: 'avanguard', amount: 3, rarity: 'common' },
  ]);
  assert.equal(overflow.coins, 10 + 3 * OVERFLOW_COINS_PER_CARD.common);
  assert.equal(overflow.tanks.avanguard.cards, 0);
  assert.equal(overflow.tanks.avanguard.stars, 5);

  // Карточка с флагом convertedFromOverflow сразу даёт монеты (редкость по конфигу).
  const flagged = applyChestLoot(base, [
    { kind: 'tank_cards', tankId: 'groza', amount: 2, convertedFromOverflow: true },
  ]);
  assert.equal(flagged.coins, 2 * OVERFLOW_COINS_PER_CARD.legendary);
  assert.equal(flagged.tanks.groza.cards, 0);

  // Аватар открывается в каноническом порядке AVATAR_IDS.
  const withAvatar = applyChestLoot(base, [{ kind: 'avatar', avatarId: 'ace' }]);
  assert.deepEqual(withAvatar.unlockedAvatars, ['recruit', 'ace']);
  const withTwo = applyChestLoot(withAvatar, [{ kind: 'avatar', avatarId: 'gunner' }]);
  assert.deepEqual(withTwo.unlockedAvatars, ['recruit', 'gunner', 'ace']);

  // unlock_unit открывает закрытый танк, синхронизирует коллекционера и tanksBought.
  const boughtBefore = base.meta.lifetimeStats.tanksBought;
  const unlockedTank = applyChestLoot(base, [
    { kind: 'unlock_unit', tankId: 'cryo', rarity: 'rare' },
  ]);
  assert.equal(unlockedTank.tanks.cryo.unlocked, true);
  assert.equal(unlockedTank.achievements.collector.progress, 2);
  assert.equal(unlockedTank.meta.lifetimeStats.tanksBought, boughtBefore + 1);
  assert.equal(base.tanks.cryo.unlocked, false);
  assert.equal(base.meta.lifetimeStats.tanksBought, boughtBefore);

  // Повторный unlock_unit уже открытого/неизвестного танка даёт 500 монет и не двигает tanksBought.
  const duplicateUnlock = applyChestLoot(unlockedTank, [
    { kind: 'unlock_unit', tankId: 'cryo', rarity: 'rare' },
    { kind: 'unlock_unit', tankId: 'unknown', rarity: 'rare' },
  ]);
  assert.equal(duplicateUnlock.coins, 1000);
  assert.equal(duplicateUnlock.achievements.collector.progress, 2);
  assert.equal(duplicateUnlock.meta.lifetimeStats.tanksBought, boughtBefore + 1);
});

test('applyChestLoot: скины — открытие, дубликат в монеты, невалидные игнорируются', () => {
  const base = freeze(createDefaultProgress());
  const fresh = applyChestLoot(base, [
    { kind: 'skin', tankId: 'avanguard', skinId: 'camo', rarity: 'rare' },
  ]);
  assert.deepEqual(fresh.unlockedSkins.avanguard, ['default', 'camo']);
  assert.equal(fresh.selectedSkins.avanguard, 'default');
  assert.equal(fresh.coins, 0);

  // Повторное выпадение уже открытого скина → монеты по редкости.
  const duplicate = applyChestLoot(fresh, [
    { kind: 'skin', tankId: 'avanguard', skinId: 'camo', rarity: 'rare' },
  ]);
  assert.equal(duplicate.coins, SKIN_DUPLICATE_COINS.rare);
  assert.deepEqual(duplicate.unlockedSkins.avanguard, ['default', 'camo']);

  // Явный duplicate: true тоже даёт монеты, даже если скин ещё не был открыт.
  const flagged = applyChestLoot(base, [
    { kind: 'skin', tankId: 'cryo', skinId: 'neon', rarity: 'epic', duplicate: true },
  ]);
  assert.equal(flagged.coins, SKIN_DUPLICATE_COINS.epic);
  assert.deepEqual(flagged.unlockedSkins.cryo, ['default']);

  // Неизвестные id не ломают начисление.
  const invalid = applyChestLoot(base, [
    { kind: 'skin', tankId: 'unknown', skinId: 'camo', rarity: 'rare' },
    { kind: 'skin', tankId: 'avanguard', skinId: 'bogus', rarity: 'rare' },
  ]);
  assert.equal(invalid.coins, 0);
  assert.deepEqual(invalid.unlockedSkins.avanguard, ['default']);
});

// ---------------------------------------------------------------------------
// Открытие, очередь, магазин, реклама
// ---------------------------------------------------------------------------

test('openChestTier: полный цикл, source, пити 4→5→гарант epic→сброс', () => {
  const base = freeze(createDefaultProgress());
  const opened = openChestTier(base, 'basic', 'battle', fixedRng(0.5));
  assert.equal(opened.result.tier, 'basic');
  assert.equal(opened.result.baseTier, 'basic');
  assert.equal(opened.result.source, 'battle');
  assert.deepEqual(opened.result.starrSteps, [null, null, null]);
  assert.equal(opened.result.pityTriggered, false);
  assert.deepEqual(opened.result.loot, [
    { kind: 'coins', amount: 150 },
    { kind: 'tank_cards', tankId: 'avanguard', amount: 4, rarity: 'common' },
  ]);
  assert.equal(opened.progress.coins, 150);
  assert.equal(opened.progress.tanks.avanguard.cards, 4);
  assert.equal(opened.progress.pityCounter, 1);
  assert.equal(base.pityCounter, 0, 'вход не мутирован');

  // 4 открытия без эпика → счётчик 4, 5-е (pityCounter=5) гарантирует epic и сбрасывает пити.
  const almost = freeze({ ...base, pityCounter: PITY_THRESHOLD - 1 });
  const fifth = openChestTier(almost, 'basic', 'missions', fixedRng(0.99));
  assert.equal(fifth.result.tier, 'basic');
  assert.equal(fifth.result.pityTriggered, false);
  assert.equal(fifth.progress.pityCounter, PITY_THRESHOLD);

  const sixth = openChestTier(fifth.progress, 'basic', 'missions', fixedRng(0.99));
  assert.equal(sixth.result.baseTier, 'basic');
  assert.equal(sixth.result.tier, 'epic');
  assert.equal(sixth.result.pityTriggered, true);
  assert.deepEqual(sixth.result.starrSteps, [null, null, 'epic']);
  assert.equal(sixth.result.source, 'missions');
  assert.ok(
    sixth.result.loot.some(
      (card) =>
        card.kind === 'tank_cards' && (card.tankId === 'inferno' || card.tankId === 'titan'),
    ),
    'лут эпического сундука',
  );
  assert.equal(sixth.progress.pityCounter, 0, 'эпическая карточка сбрасывает пити');

  // Детерминизм при одинаковом seed.
  const a = openChestTier(base, 'rare', 'shop', seededRng(77));
  const b = openChestTier(base, 'rare', 'shop', seededRng(77));
  assert.deepEqual(a, b);
});

test('очередь pendingChests: enqueue до лимита, отказ при переполнении, dequeue FIFO', () => {
  const base = freeze({ ...createDefaultProgress(), pendingChests: [] });
  let progress = base;
  const tiers = ['basic', 'rare', 'epic', 'legendary'];
  for (let index = 0; index < MAX_PENDING_CHESTS; index += 1) {
    const tier = tiers[index % tiers.length];
    const next = enqueuePendingChest(progress, tier);
    assert.notEqual(next, progress);
    assert.equal(next.pendingChests.length, index + 1);
    progress = next;
  }
  assert.equal(base.pendingChests.length, 0);
  // Очередь заполнена → возвращается тот же объект без изменений.
  assert.equal(enqueuePendingChest(progress, 'rare'), progress);
  assert.equal(progress.pendingChests.length, MAX_PENDING_CHESTS);

  const first = dequeuePendingChest(progress);
  assert.ok(first);
  assert.equal(first.tier, 'basic');
  assert.equal(first.progress.pendingChests.length, MAX_PENDING_CHESTS - 1);
  assert.equal(first.progress.pendingChests[0], 'rare');
  assert.equal(progress.pendingChests.length, MAX_PENDING_CHESTS, 'вход не мутирован');

  const empty = freeze({ ...createDefaultProgress(), pendingChests: [] });
  assert.equal(dequeuePendingChest(empty), null);
});

test('grantChestOrOpen: в очередь до лимита, при полной очереди — сразу открывает', () => {
  const base = freeze({ ...createDefaultProgress(), pendingChests: [] });
  const queued = grantChestOrOpen(base, 'rare', 'missions', fixedRng(0.5));
  assert.equal(queued.opened, null);
  assert.deepEqual(queued.progress.pendingChests, ['rare']);

  const full = freeze({
    ...createDefaultProgress(),
    pendingChests: Array.from({ length: MAX_PENDING_CHESTS }, () => 'basic'),
  });
  const opened = grantChestOrOpen(full, 'rare', 'missions', fixedRng(0.5));
  assert.ok(opened.opened);
  assert.equal(opened.opened.tier, 'rare');
  assert.equal(opened.opened.source, 'missions');
  assert.equal(opened.progress.pendingChests.length, MAX_PENDING_CHESTS);
  assert.deepEqual(opened.progress.pendingChests, full.pendingChests);
  assert.ok(opened.progress.coins > full.coins);
});

test('магазин: canBuyChest/buyChest за монеты и кристаллы', () => {
  const base = freeze(createDefaultProgress());
  assert.equal(canBuyChest({ ...base, coins: 249 }, 'basic', 'coins'), false);
  assert.equal(canBuyChest({ ...base, coins: 250 }, 'basic', 'coins'), true);
  assert.equal(canBuyChest({ ...base, gems: 9999 }, 'basic', 'gems'), false, 'gemPrice=0');
  assert.equal(canBuyChest({ ...base, coins: 99999 }, 'epic', 'coins'), false, 'coinPrice=0');
  assert.equal(canBuyChest({ ...base, gems: 20 }, 'epic', 'gems'), true);
  assert.equal(canBuyChest({ ...base, coins: 800 }, 'rare', 'coins'), true);
  assert.equal(canBuyChest({ ...base, gems: 10 }, 'rare', 'gems'), true);
  assert.equal(canBuyChest({ ...base, gems: 44 }, 'legendary', 'gems'), false);
  assert.equal(canBuyChest({ ...base, gems: 45 }, 'legendary', 'gems'), true);

  // basic за 250 монет: списание цены, открытие source 'shop'.
  const paid = freeze({ ...base, coins: 250 });
  const bought = buyChest(paid, 'basic', 'coins', fixedRng(0.5));
  assert.ok(bought);
  assert.equal(bought.result.source, 'shop');
  assert.equal(bought.result.baseTier, 'basic');
  assert.equal(bought.result.tier, 'basic');
  assert.equal(bought.progress.coins, 0 + 150, '250 - 250 + 150 монет из сундука');
  assert.equal(bought.progress.tanks.avanguard.cards, 4);
  assert.equal(paid.coins, 250);

  const poor = freeze({ ...base, coins: 249 });
  assert.equal(buyChest(poor, 'basic', 'coins', fixedRng(0.5)), null);

  // epic за 20 кристаллов: списывает кристаллы и открывает эпический лут.
  const richGems = freeze({ ...base, gems: 20 });
  const epic = buyChest(richGems, 'epic', 'gems', fixedRng(0.5));
  assert.ok(epic);
  assert.equal(epic.progress.gems, 0);
  assert.equal(epic.result.source, 'shop');
  assert.equal(epic.result.baseTier, 'epic');
  assert.equal(epic.result.tier, 'epic');

  // Запрещённая валюта/нехватка → null без изменений.
  assert.equal(buyChest(freeze({ ...base, coins: 10000 }), 'epic', 'coins', fixedRng(0.5)), null);
  assert.equal(buyChest(freeze({ ...base, gems: 999 }), 'basic', 'gems', fixedRng(0.5)), null);
});

test('рекламный сундук: дневной лимит, сброс при смене даты, source ad', () => {
  const day1 = new Date(2026, 11, 22, 12, 0, 0, 0).getTime();
  const day1Evening = new Date(2026, 11, 22, 23, 0, 0, 0).getTime();
  const day2 = new Date(2026, 11, 23, 1, 0, 0, 0).getTime();
  let progress = freeze(createDefaultProgress());

  assert.equal(AD_CHEST_TIER, 'basic');
  assert.equal(getAdChestsUsedToday(progress, day1), 0);
  assert.equal(getAdChestsRemainingToday(progress, day1), AD_CHEST_DAILY_LIMIT);
  assert.equal(canClaimAdChest(progress, day1), true);

  for (let index = 1; index <= AD_CHEST_DAILY_LIMIT; index += 1) {
    const claimed = claimAdChest(progress, day1Evening, fixedRng(0.5));
    assert.ok(claimed, `открытие #${index}`);
    assert.equal(claimed.result.source, 'ad');
    assert.equal(claimed.result.baseTier, AD_CHEST_TIER);
    assert.equal(claimed.progress.adChestDate, '2026-12-22');
    assert.equal(claimed.progress.adChestsClaimedToday, index);
    progress = freeze(claimed.progress);
  }
  assert.equal(getAdChestsUsedToday(progress, day1), AD_CHEST_DAILY_LIMIT);
  assert.equal(getAdChestsRemainingToday(progress, day1), 0);
  assert.equal(canClaimAdChest(progress, day1), false);
  assert.equal(claimAdChest(progress, day1, fixedRng(0.5)), null);
  assert.equal(progress.adChestsClaimedToday, AD_CHEST_DAILY_LIMIT);

  // На следующий день счётчик считается нулевым и сбрасывается при открытии.
  assert.equal(getAdChestsUsedToday(progress, day2), 0);
  assert.equal(canClaimAdChest(progress, day2), true);
  const nextDay = claimAdChest(progress, day2, fixedRng(0.5));
  assert.ok(nextDay);
  assert.equal(nextDay.progress.adChestDate, '2026-12-23');
  assert.equal(nextDay.progress.adChestsClaimedToday, 1);
  assert.equal(progress.adChestDate, '2026-12-22', 'вход не мутирован');
});
