// Интеграционные тесты аналитики MetaStore (Спринт 5): события уходят в VK через
// VKWebAppTrackEvent, не срабатывают при неудаче/no-op, а сам MetaStore импортируется
// в node --test без window.
import test from 'node:test';
import assert from 'node:assert/strict';

import { MetaStore } from './MetaStore.ts';
import { setAnalyticsBridgeLoaderForTests } from '../../game/services/AnalyticsService.ts';
import { createDefaultProgress, createDefaultSettings } from '../defaults.ts';
import { getLocalDateString } from '../logic/missions.ts';

const NOW = new Date(2026, 4, 1, 12, 0, 0, 0).getTime();

function createFakeStorage(progress) {
  const state = {
    settings: createDefaultSettings(),
    progress: structuredClone(progress),
  };
  return {
    state,
    async init() {},
    async loadSettings() {
      return structuredClone(state.settings);
    },
    async loadProgress() {
      return structuredClone(state.progress);
    },
    saveSettings() {
      return Promise.resolve();
    },
    saveProgress(next) {
      state.progress = structuredClone(next);
      return Promise.resolve();
    },
    async resetProgress() {
      state.progress = createDefaultProgress();
    },
    async flush() {},
  };
}

function seededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeProgress(overrides = {}) {
  const progress = createDefaultProgress();
  progress.playerLevel = 5;
  progress.coins = 10_000;
  progress.parts = 1000;
  progress.gems = 100;
  progress.shop = {
    refreshAt: NOW + 1_000_000,
    battlesSinceRefresh: 0,
    cards: [
      {
        id: 'shop_0_tank_avanguard_2',
        kind: 'tank_cards',
        tankId: 'avanguard',
        amount: 2,
        price: 240,
        purchased: false,
      },
      {
        id: 'shop_1_weapon_avanguard_bazooka_3',
        kind: 'weapon_cards',
        tankId: 'avanguard',
        weaponId: 'bazooka',
        amount: 3,
        price: 240,
        purchased: false,
      },
      {
        id: 'shop_2_tank_cryo_1',
        kind: 'tank_cards',
        tankId: 'cryo',
        amount: 1,
        price: 120,
        purchased: false,
      },
    ],
  };
  progress.meta.dailyDate = getLocalDateString(NOW);
  progress.meta.dailyMissions = [
    { id: 'play2', progress: 2, target: 2, claimed: false },
    { id: 'win2', progress: 0, target: 2, claimed: false },
    { id: 'chests2', progress: 2, target: 2, claimed: false },
  ];
  progress.meta.lifetimeStats.wins = 5;
  return { ...progress, ...overrides };
}

async function createReadyStore(progress = makeProgress()) {
  const storage = createFakeStorage(progress);
  const store = new MetaStore({ storage, now: () => NOW, rng: seededRng(7) });
  await store.init();
  return { store, storage };
}

async function waitForAsyncWork() {
  await new Promise((resolve) => setImmediate(resolve));
}

async function withVkAnalytics(run) {
  const calls = [];
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const previous = globalThis.window;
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
    await run(calls);
  } finally {
    setAnalyticsBridgeLoaderForTests();
    if (hadWindow) globalThis.window = previous;
    else delete globalThis.window;
  }
}

function eventsOf(calls, event) {
  return calls.filter((call) => call.event === event);
}

test('MetaStore: мета-события уходят после успешных действий и с параметрами', async () => {
  await withVkAnalytics(async (calls) => {
    const { store } = await createReadyStore();

    assert.ok(store.openChestTier('basic', 'battle'));
    assert.equal(store.openChestTier('bogus', 'battle'), null); // no-op не должен ничего слать
    assert.equal(store.upgradeTank('avanguard'), true);
    assert.equal(store.upgradeTank('cryo'), false);
    assert.equal(store.upgradeWeapon('avanguard', 'bazooka'), true);
    assert.equal(store.buyTank('cryo'), true);
    assert.equal(store.buyShopCard('shop_1_weapon_avanguard_bazooka_3'), true);
    assert.equal(store.buyBooster('armor_plate'), true);
    assert.equal(store.toggleBoosterEquip('armor_plate'), true);
    assert.equal(store.toggleBoosterEquip('armor_plate'), true); // снятие — без booster_equipped
    assert.equal(store.toggleBoosterEquip('double_tank'), false);
    assert.equal(store.upgradeSkill('engineer'), true);
    assert.equal(store.upgradeSkill('unknown'), false);
    assert.equal(store.unlockCaptain('storm'), true);
    assert.equal(store.selectCaptain('storm'), true);
    assert.equal(store.selectCaptain('storm'), true); // no-op
    assert.equal(store.selectCaptain(null), true); // снятие — без события
    assert.equal(store.claimMission('play2'), true);
    assert.equal(store.claimMission('play2'), false);
    assert.equal(store.rerollMission('win2'), true);
    assert.equal(store.rerollMission('win2'), false);
    const login = store.claimLoginReward();
    assert.equal(login.ok, true);
    assert.equal(store.claimLoginReward().ok, false);
    assert.equal(store.claimProgressReward(1), true);
    assert.equal(store.claimProgressReward(1), false);
    const tier = store.claimAchievementTier('first_blood');
    assert.equal(tier.ok, true);
    store.selectTank('cryo');
    store.selectWeapon('cryo', 'ice_shell');
    await waitForAsyncWork();

    assert.deepEqual(eventsOf(calls, 'chest_opened').map((c) => c.params), [
      { tier: 'basic', source: 'battle', upgraded: false, pity: false },
    ]);
    assert.deepEqual(eventsOf(calls, 'tank_upgraded').map((c) => c.params), [
      { tankId: 'avanguard', level: 2 },
    ]);
    assert.deepEqual(eventsOf(calls, 'weapon_upgraded').map((c) => c.params), [
      { tankId: 'avanguard', weaponId: 'bazooka', level: 1 },
    ]);
    assert.deepEqual(eventsOf(calls, 'tank_bought').map((c) => c.params), [{ tankId: 'cryo' }]);
    assert.deepEqual(eventsOf(calls, 'shop_card_bought').map((c) => c.params), [
      {
        kind: 'weapon_cards',
        tank: 'avanguard',
        weapon: 'bazooka',
        price: 240,
      },
    ]);
    assert.deepEqual(eventsOf(calls, 'booster_bought').map((c) => c.params), [
      { boosterId: 'armor_plate' },
    ]);
    assert.deepEqual(eventsOf(calls, 'booster_equipped').map((c) => c.params), [
      { boosterId: 'armor_plate' },
    ]);
    assert.deepEqual(eventsOf(calls, 'skill_upgraded').map((c) => c.params), [
      { skillId: 'engineer', level: 1 },
    ]);
    assert.deepEqual(eventsOf(calls, 'captain_bought').map((c) => c.params), [
      { captainId: 'storm' },
    ]);
    assert.deepEqual(eventsOf(calls, 'captain_selected').map((c) => c.params), [
      { captainId: 'storm' },
    ]);
    assert.deepEqual(eventsOf(calls, 'mission_claimed').map((c) => c.params), [
      { missionId: 'play2' },
    ]);
    assert.equal(eventsOf(calls, 'mission_rerolled').length, 1);
    assert.equal(eventsOf(calls, 'mission_rerolled')[0].params.missionId, 'win2');
    assert.deepEqual(eventsOf(calls, 'login_reward_claimed').map((c) => c.params), [{ day: 1 }]);
    assert.deepEqual(eventsOf(calls, 'progress_reward_claimed').map((c) => c.params), [
      { level: 1 },
    ]);
    assert.deepEqual(eventsOf(calls, 'achievement_tier_claimed').map((c) => c.params), [
      { id: 'first_blood', tier: 1 },
    ]);
    assert.deepEqual(eventsOf(calls, 'tank_selected').map((c) => c.params), [
      { tankId: 'cryo', weaponId: 'bazooka' },
    ]);
    assert.deepEqual(eventsOf(calls, 'weapon_equipped').map((c) => c.params), [
      { weaponId: 'ice_shell', tankId: 'cryo' },
    ]);
    assert.ok(calls.length > 0);
    assert.ok(calls.every((call) => call.method === 'VKWebAppTrackEvent'));
  });
});

test('MetaStore: daily_bonus_chest_claimed только при успешном клейме', async () => {
  const progress = makeProgress();
  progress.meta.dailyMissions = [
    { id: 'play2', progress: 2, target: 2, claimed: true },
    { id: 'win2', progress: 2, target: 2, claimed: false },
    { id: 'chests2', progress: 2, target: 2, claimed: false },
  ];
  await withVkAnalytics(async (calls) => {
    const { store } = await createReadyStore(progress);
    assert.equal(store.claimDailyBonusChest(), true);
    assert.equal(store.claimDailyBonusChest(), false);
    await waitForAsyncWork();
    assert.equal(eventsOf(calls, 'daily_bonus_chest_claimed').length, 1);
  });
});

test('MetaStore: player_level_up при XP-награде миссии', async () => {
  const progress = makeProgress();
  progress.playerLevel = 1;
  progress.playerXp = 95;
  await withVkAnalytics(async (calls) => {
    const { store } = await createReadyStore(progress);
    assert.equal(store.claimMission('play2'), true);
    await waitForAsyncWork();
    assert.equal(eventsOf(calls, 'mission_claimed').length, 1);
    assert.deepEqual(eventsOf(calls, 'player_level_up').map((c) => c.params), [
      { level: 2, source: 'mission' },
    ]);
  });
});
