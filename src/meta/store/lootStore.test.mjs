// Интеграционные тесты MetaStore для Спринта L1: новые сундуки/очередь/магазин/реклама,
// ручные звёзды, открытие танков карточками, скины и аналитика.

import test from 'node:test';
import assert from 'node:assert/strict';

import { MetaStore } from './MetaStore.ts';
import { createDefaultProgress, createDefaultSettings } from '../defaults.ts';
import { getLocalDateString } from '../logic/missions.ts';
import { getBattleModifiers } from '../logic/progression.ts';
import { setAnalyticsBridgeLoaderForTests } from '../../game/services/AnalyticsService.ts';
import { MAX_PENDING_CHESTS } from '../lootConfig.ts';

const NOW = new Date(2026, 11, 22, 12, 0, 0, 0).getTime();
const NEXT_DAY = new Date(2026, 11, 23, 12, 0, 0, 0).getTime();

function createFakeStorage(initialProgress) {
  const state = {
    progress: structuredClone(initialProgress),
    saveProgressCalls: [],
  };
  return {
    state,
    async init() {},
    async loadSettings() {
      return createDefaultSettings();
    },
    async loadProgress() {
      return structuredClone(state.progress);
    },
    saveSettings() {
      return Promise.resolve();
    },
    saveProgress(next) {
      state.saveProgressCalls.push(structuredClone(next));
      state.progress = structuredClone(next);
      return Promise.resolve();
    },
    async resetProgress() {
      state.progress = createDefaultProgress();
    },
    async flush() {},
  };
}

function makeProgress(overrides = {}, metaOverrides = {}) {
  const base = createDefaultProgress();
  return {
    ...base,
    ...overrides,
    meta: {
      ...base.meta,
      dailyDate: getLocalDateString(NOW),
      dailyMissions: [
        { id: 'play2', progress: 0, target: 2, claimed: false },
        { id: 'win2', progress: 0, target: 2, claimed: false },
        { id: 'chests2', progress: 0, target: 2, claimed: false },
      ],
      lifetimeStats: { ...base.meta.lifetimeStats, tanksBought: 1 },
      ...metaOverrides,
    },
  };
}

async function createReadyStore(progress = makeProgress(), options = {}) {
  const storage = createFakeStorage(progress);
  let now = options.now ?? NOW;
  const rng = options.rng ?? (() => 0.5);
  const store = new MetaStore({ storage, now: () => now, rng });
  await store.init();
  return {
    store,
    storage,
    setNow: (value) => {
      now = value;
    },
  };
}

test('grantChest: кладёт в pendingChests, а при переполнении сразу открывает без потери', async () => {
  const { store, storage } = await createReadyStore();
  const savesAtStart = storage.state.saveProgressCalls.length;

  assert.equal(store.grantChest('basic', 'missions'), true);
  assert.deepEqual(store.getState().progress.pendingChests, ['basic']);
  assert.equal(store.getState().progress.coins, 0);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  assert.equal(store.grantChest('bogus', 'missions'), false);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  for (let index = 1; index < MAX_PENDING_CHESTS; index += 1) {
    assert.equal(store.grantChest('basic', 'missions'), true);
  }
  assert.equal(store.getState().progress.pendingChests.length, MAX_PENDING_CHESTS);
  const savesBeforeOverflow = storage.state.saveProgressCalls.length;

  // Очередь полна — сундук не теряется, а сразу открывается с переданным source.
  const beforeOverflow = store.getState().progress;
  assert.equal(store.grantChest('basic', 'battle'), true);
  const afterOverflow = store.getState().progress;
  assert.equal(afterOverflow.pendingChests.length, MAX_PENDING_CHESTS);
  assert.equal(afterOverflow.coins, beforeOverflow.coins + 150);
  assert.equal(afterOverflow.tanks.avanguard.cards, beforeOverflow.tanks.avanguard.cards + 4);
  assert.equal(afterOverflow.meta.lifetimeStats.totalCoinsEarned, 150);
  assert.equal(
    afterOverflow.meta.dailyMissions.find((mission) => mission.id === 'chests2').progress,
    1,
  );
  assert.equal(storage.state.saveProgressCalls.length, savesBeforeOverflow + 1);
});

test('openChestTier: миссии, lifetime-монеты, пити и сохранение', async () => {
  const progress = makeProgress(
    {},
    {
      dailyMissions: [
        { id: 'play2', progress: 0, target: 2, claimed: false },
        { id: 'win2', progress: 0, target: 2, claimed: false },
        { id: 'chests2', progress: 1, target: 2, claimed: false },
      ],
    },
  );
  const { store, storage } = await createReadyStore(progress);
  const savesAtStart = storage.state.saveProgressCalls.length;

  const result = store.openChestTier('basic', 'battle');
  assert.ok(result);
  assert.equal(result.tier, 'basic');
  assert.equal(result.baseTier, 'basic');
  assert.equal(result.source, 'battle');
  assert.deepEqual(result.starrSteps, [null, null, null]);
  assert.equal(result.pityTriggered, false);

  const after = store.getState().progress;
  assert.equal(after.coins, 150);
  assert.equal(after.tanks.avanguard.cards, 4);
  assert.equal(after.meta.lifetimeStats.totalCoinsEarned, 150);
  assert.equal(
    after.meta.dailyMissions.find((mission) => mission.id === 'chests2').progress,
    2,
  );
  assert.deepEqual(
    store.drainCompletedMissions().map((mission) => mission.id),
    ['chests2'],
  );
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const beforeInvalid = store.getState();
  assert.equal(store.openChestTier('bogus', 'battle'), null);
  assert.equal(store.getState(), beforeInvalid);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  // Пити 5 → гарантированный epic и сброс счётчика.
  const pityProgress = makeProgress({ pityCounter: 5 });
  const pityStore = await createReadyStore(pityProgress, { rng: () => 0.99 });
  const pityResult = pityStore.store.openChestTier('basic', 'missions');
  assert.ok(pityResult);
  assert.equal(pityResult.tier, 'epic');
  assert.equal(pityResult.baseTier, 'basic');
  assert.equal(pityResult.source, 'missions');
  assert.equal(pityResult.pityTriggered, true);
  assert.equal(pityStore.store.getState().progress.pityCounter, 0);
});

test('claimNextPendingChest: FIFO, source pending, миссии/lifetime и сохранение', async () => {
  const progress = makeProgress({ pendingChests: ['rare', 'basic'] });
  const { store, storage } = await createReadyStore(progress);
  const savesAtStart = storage.state.saveProgressCalls.length;

  const first = store.claimNextPendingChest();
  assert.ok(first);
  assert.equal(first.baseTier, 'rare');
  assert.equal(first.tier, 'rare');
  assert.equal(first.source, 'pending');
  assert.deepEqual(store.getState().progress.pendingChests, ['basic']);
  assert.equal(store.getState().progress.coins, 450);
  assert.equal(store.getState().progress.parts, 20);
  assert.equal(store.getState().progress.tanks.cryo.cards, 6);
  assert.equal(store.getState().progress.meta.lifetimeStats.totalCoinsEarned, 450);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const second = store.claimNextPendingChest();
  assert.ok(second);
  assert.equal(second.baseTier, 'basic');
  assert.equal(second.source, 'pending');
  assert.deepEqual(store.getState().progress.pendingChests, []);
  assert.equal(store.getState().progress.coins, 600);
  assert.equal(store.getState().progress.meta.lifetimeStats.totalCoinsEarned, 600);
  assert.deepEqual(
    store.drainCompletedMissions().map((mission) => mission.id),
    ['chests2'],
  );
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);

  const beforeEmpty = store.getState();
  assert.equal(store.claimNextPendingChest(), null);
  assert.equal(store.getState(), beforeEmpty);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);
});

test('buyChest: покупка за монеты/кристаллы, lifetime-монеты без учёта цены, отказ', async () => {
  const progress = makeProgress({ coins: 1000, gems: 20 });
  const { store, storage } = await createReadyStore(progress);
  const savesAtStart = storage.state.saveProgressCalls.length;

  const rare = store.buyChest('rare', 'coins');
  assert.ok(rare);
  assert.equal(rare.source, 'shop');
  assert.equal(rare.baseTier, 'rare');
  assert.equal(rare.tier, 'rare');
  const afterRare = store.getState().progress;
  assert.equal(afterRare.coins, 1000 - 800 + 450);
  assert.equal(afterRare.parts, 20);
  assert.equal(afterRare.tanks.cryo.cards, 6);
  assert.equal(afterRare.meta.lifetimeStats.totalCoinsEarned, 450);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  // Не хватает монет → null без изменений.
  const beforePoor = store.getState();
  assert.equal(store.buyChest('rare', 'coins'), null);
  assert.equal(store.getState(), beforePoor);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  // Эпический за 20 кристаллов (rng 0.5 → аватар tanker, 850 монет).
  const epic = store.buyChest('epic', 'gems');
  assert.ok(epic);
  assert.equal(epic.source, 'shop');
  assert.equal(epic.baseTier, 'epic');
  assert.equal(epic.tier, 'epic');
  const afterEpic = store.getState().progress;
  assert.equal(afterEpic.gems, 0);
  assert.equal(afterEpic.coins, 650 + 850);
  assert.ok(afterEpic.unlockedAvatars.includes('tanker'));
  assert.equal(afterEpic.meta.lifetimeStats.totalCoinsEarned, 450 + 850);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);
});

test('claimAdChest: лимит в день, сброс на следующий день, source ad', async () => {
  const { store, storage, setNow } = await createReadyStore();
  const savesAtStart = storage.state.saveProgressCalls.length;

  for (let index = 1; index <= 5; index += 1) {
    const result = store.claimAdChest();
    assert.ok(result, `рекламный сундук #${index}`);
    assert.equal(result.source, 'ad');
    assert.equal(result.baseTier, 'basic');
    const progress = store.getState().progress;
    assert.equal(progress.adChestDate, '2026-12-22');
    assert.equal(progress.adChestsClaimedToday, index);
  }
  assert.equal(store.getState().progress.coins, 750);
  assert.equal(store.getState().progress.meta.lifetimeStats.totalCoinsEarned, 750);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 5);

  const beforeLimit = store.getState();
  assert.equal(store.claimAdChest(), null);
  assert.equal(store.getState(), beforeLimit);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 5);

  setNow(NEXT_DAY);
  const nextDay = store.claimAdChest();
  assert.ok(nextDay);
  assert.equal(store.getState().progress.adChestDate, '2026-12-23');
  assert.equal(store.getState().progress.adChestsClaimedToday, 1);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 6);
});

test('upgradeTankStar: карточки+монеты, миссия upgrade1, перк 4★ и golden на 5★', async () => {
  const base = createDefaultProgress();
  const progress = makeProgress(
    {
      coins: 1500,
      tanks: {
        ...base.tanks,
        avanguard: { ...base.tanks.avanguard, stars: 3, cards: 12, unlocked: true },
      },
    },
    {
      dailyMissions: [
        { id: 'upgrade1', progress: 0, target: 1, claimed: false },
        { id: 'win2', progress: 0, target: 2, claimed: false },
        { id: 'chests2', progress: 0, target: 2, claimed: false },
      ],
    },
  );
  const { store, storage } = await createReadyStore(progress);
  const savesAtStart = storage.state.saveProgressCalls.length;
  assert.equal(getBattleModifiers(store.getState().progress).critChance, 0);

  assert.equal(store.upgradeTankStar('avanguard'), true);
  const after = store.getState().progress;
  assert.equal(after.tanks.avanguard.stars, 4);
  assert.equal(after.tanks.avanguard.cards, 0);
  assert.equal(after.coins, 0);
  assert.equal(getBattleModifiers(after).critChance, 0.1);
  assert.equal(
    after.meta.dailyMissions.find((mission) => mission.id === 'upgrade1').progress,
    1,
  );
  assert.deepEqual(
    store.drainCompletedMissions().map((mission) => mission.id),
    ['upgrade1'],
  );
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const beforeFail = store.getState();
  assert.equal(store.upgradeTankStar('avanguard'), false);
  assert.equal(store.getState(), beforeFail);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  // 4★ → 5★ требует 25 карточек и 3000 монет, открывает golden-скин.
  const base5 = createDefaultProgress();
  const near5 = makeProgress({
    coins: 3000,
    tanks: {
      ...base5.tanks,
      avanguard: { ...base5.tanks.avanguard, stars: 4, cards: 25, unlocked: true },
    },
  });
  const ready5 = await createReadyStore(near5);
  assert.equal(ready5.store.upgradeTankStar('avanguard'), true);
  const after5 = ready5.store.getState().progress;
  assert.equal(after5.tanks.avanguard.stars, 5);
  assert.equal(after5.coins, 0);
  assert.ok(after5.unlockedSkins.avanguard.includes('golden'));
});

test('unlockTankWithCards: открывает танк, tanksBought и коллекционер', async () => {
  const base = createDefaultProgress();
  const progress = makeProgress({
    tanks: {
      ...base.tanks,
      cryo: { ...base.tanks.cryo, cards: 10, unlocked: false },
    },
  });
  const { store, storage } = await createReadyStore(progress);
  const savesAtStart = storage.state.saveProgressCalls.length;

  assert.equal(store.unlockTankWithCards('cryo'), true);
  const after = store.getState().progress;
  assert.equal(after.tanks.cryo.unlocked, true);
  assert.equal(after.tanks.cryo.cards, 0);
  assert.equal(after.meta.lifetimeStats.tanksBought, 2);
  assert.equal(after.achievements.collector.progress, 2);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const beforeFail = store.getState();
  assert.equal(store.unlockTankWithCards('cryo'), false);
  assert.equal(store.getState(), beforeFail);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const basePoor = createDefaultProgress();
  const poor = makeProgress({
    tanks: {
      ...basePoor.tanks,
      cryo: { ...basePoor.tanks.cryo, cards: 9, unlocked: false },
    },
  });
  const readyPoor = await createReadyStore(poor);
  const savesPoor = readyPoor.storage.state.saveProgressCalls.length;
  assert.equal(readyPoor.store.unlockTankWithCards('cryo'), false);
  assert.equal(readyPoor.storage.state.saveProgressCalls.length, savesPoor);
});

test('selectSkin/buySkin: покупка, выбор, отказы и сохранение', async () => {
  const progress = makeProgress({ coins: 1500, gems: 25 });
  const { store, storage } = await createReadyStore(progress);
  const savesAtStart = storage.state.saveProgressCalls.length;

  assert.equal(store.selectSkin('avanguard', 'camo'), false);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart);

  assert.equal(store.buySkin('avanguard', 'camo'), true);
  assert.equal(store.getState().progress.coins, 300);
  assert.deepEqual(store.getState().progress.unlockedSkins.avanguard, ['default', 'camo']);
  assert.equal(store.getState().progress.selectedSkins.avanguard, 'camo');
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  assert.equal(store.buySkin('avanguard', 'camo'), false);
  assert.equal(store.selectSkin('avanguard', 'neon'), false);
  assert.equal(store.selectSkin('avanguard', 'default'), true);
  assert.equal(store.getState().progress.selectedSkins.avanguard, 'default');
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);

  const sameState = store.getState();
  assert.equal(store.selectSkin('avanguard', 'default'), true);
  assert.equal(store.getState(), sameState, 'повторный выбор без коммита');
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);

  assert.equal(store.buySkin('avanguard', 'neon'), true);
  assert.equal(store.getState().progress.gems, 0);
  assert.deepEqual(store.getState().progress.unlockedSkins.avanguard, [
    'default',
    'camo',
    'neon',
  ]);
  assert.equal(store.getState().progress.selectedSkins.avanguard, 'neon');
  assert.equal(store.buySkin('avanguard', 'golden'), false);
  assert.equal(store.buySkin('unknown', 'camo'), false);
});

test('аналитика новых действий: chest_granted/chest_opened/chest_bought/ad/skins', async () => {
  const calls = [];
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const previousWindow = globalThis.window;
  globalThis.window = {
    location: { search: '?vk_app_id=123&vk_user_id=42&vk_platform=desktop', hash: '' },
  };
  setAnalyticsBridgeLoaderForTests(async () => ({
    send(method, payload) {
      calls.push({
        method,
        event: payload?.event_name,
        params: payload?.event_params,
      });
      return Promise.resolve({ result: true });
    },
  }));
  try {
    const base = createDefaultProgress();
    const progress = makeProgress({
      coins: 5000,
      gems: 100,
      tanks: {
        ...base.tanks,
        avanguard: { ...base.tanks.avanguard, stars: 3, cards: 12, unlocked: true },
        cryo: { ...base.tanks.cryo, cards: 10, unlocked: false },
      },
    });
    const { store } = await createReadyStore(progress, { rng: () => 0.5 });

    assert.equal(store.grantChest('basic', 'missions'), true);
    assert.ok(store.openChestTier('basic', 'battle'));
    assert.ok(store.buyChest('rare', 'coins'));
    assert.ok(store.claimAdChest());
    assert.equal(store.upgradeTankStar('avanguard'), true);
    assert.equal(store.unlockTankWithCards('cryo'), true);
    assert.equal(store.buySkin('avanguard', 'camo'), true);
    assert.equal(store.selectSkin('avanguard', 'default'), true);
    await new Promise((resolve) => setImmediate(resolve));

    const events = (name) => calls.filter((call) => call.event === name).map((call) => call.params);
    assert.deepEqual(events('chest_granted'), [{ tier: 'basic', source: 'missions' }]);
    assert.deepEqual(events('chest_opened'), [
      { tier: 'basic', source: 'battle', upgraded: false, pity: false },
      { tier: 'rare', source: 'shop', upgraded: false, pity: false },
      { tier: 'basic', source: 'ad', upgraded: false, pity: false },
    ]);
    assert.deepEqual(events('chest_bought'), [{ tier: 'rare', currency: 'coins' }]);
    assert.deepEqual(events('ad_chest_claimed'), [{ tier: 'basic' }]);
    assert.deepEqual(events('tank_star_upgraded'), [{ tankId: 'avanguard', stars: 4 }]);
    assert.deepEqual(events('tank_unlocked'), [{ tankId: 'cryo', source: 'cards' }]);
    assert.deepEqual(events('skin_bought'), [{ tankId: 'avanguard', skinId: 'camo' }]);
    assert.deepEqual(events('skin_selected'), [{ tankId: 'avanguard', skinId: 'default' }]);
    assert.ok(calls.every((call) => call.method === 'VKWebAppTrackEvent'));
  } finally {
    setAnalyticsBridgeLoaderForTests();
    if (hadWindow) globalThis.window = previousWindow;
    else delete globalThis.window;
  }
});
