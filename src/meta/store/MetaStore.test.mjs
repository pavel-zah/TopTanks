// Unit-тесты MetaStore (node:test + assert/strict, без DOM/VK).
// Запуск: node --test src/meta/store/MetaStore.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { MetaStore } from './MetaStore.ts';
import {
  DEFAULT_SETTINGS,
  createDefaultProgress,
  createDefaultSettings,
} from '../defaults.ts';
import {
  ACHIEVEMENT_DEFS,
  SHOP_CARDS_COUNT,
  SHOP_REFRESH_MS,
  TANK_UPGRADE_COSTS,
  WEAPON_UPGRADE_COSTS,
  xpForPlayerLevel,
} from '../config/index.ts';
import {
  applyTankCards,
  claimProgressReward as claimProgressRewardLogic,
} from '../logic/progression.ts';
import {
  applyBattleResult as applyBattleResultLogic,
  buyShopCard as buyShopCardLogic,
} from '../logic/rewards.ts';
import { getLocalDateString } from '../logic/missions.ts';
import { MAX_PENDING_CHESTS } from '../lootConfig.ts';
import { TANK_IDS } from '../types.ts';
import { StorageService } from '../storage/StorageService.ts';
import { parseProgress, parseSettings } from '../storage/serialization.ts';

const clone = (value) => structuredClone(value);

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

/** Полный BattleResultStats (S5 заполняет все поля). */
function makeFullStats(overrides = {}) {
  return {
    outcome: 'win',
    level: 1,
    weaponId: 'bazooka',
    damageDealt: 250,
    damageTaken: 100,
    turns: 5,
    durationSec: 45,
    maxPlayerHitStreak: 4,
    acidDrops: 1,
    barrelBlastsNearEnemy: 2,
    shotsFired: 4,
    directHits: 6,
    cratesCollected: 2,
    barrelsDestroyed: 3,
    fuelSpent: 150,
    distinctWeaponsUsed: 2,
    grenadeRicochetHits: 1,
    maxSingleShotDamage: 190,
    hpPercentAtEnd: 60,
    wonInSuddenDeath: false,
    ...overrides,
  };
}

function localDay(year, month, day, hour = 12) {
  return new Date(year, month - 1, day, hour, 0, 0, 0).getTime();
}

/** Прогресс с валидными миссиями на дату now и синхронизированным tanksBought=1. */
function makeTodayProgress(now, metaOverrides = {}, progressOverrides = {}) {
  const base = createDefaultProgress();
  return {
    ...base,
    ...progressOverrides,
    meta: {
      ...base.meta,
      dailyDate: getLocalDateString(now),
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

function seededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function captureConsoleError() {
  const original = console.error;
  const messages = [];
  console.error = (...args) => {
    messages.push(
      args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(' '),
    );
  };
  return {
    messages,
    restore() {
      console.error = original;
    },
  };
}

/** Фейковый storage, структурно совместимый с StorageService (нужные MetaStore методы). */
function createFakeStorage(options = {}) {
  const state = {
    settings: options.settings ? clone(options.settings) : createDefaultSettings(),
    progress: options.progress ? clone(options.progress) : createDefaultProgress(),
    loadSettingsCalls: 0,
    loadProgressCalls: 0,
    saveSettingsCalls: [],
    saveProgressCalls: [],
    resetCalls: 0,
    flushCalls: 0,
    failLoadSettings: options.failLoadSettings ?? null,
    failLoadProgress: options.failLoadProgress ?? null,
    failSaveSettings: options.failSaveSettings ?? null,
    failSaveProgress: options.failSaveProgress ?? null,
    failReset: options.failReset ?? null,
    pendingSettings: null,
  };
  return {
    state,
    async init() {},
    async loadSettings() {
      state.loadSettingsCalls += 1;
      if (state.failLoadSettings) throw state.failLoadSettings;
      return clone(state.settings);
    },
    async loadProgress() {
      state.loadProgressCalls += 1;
      if (state.failLoadProgress) throw state.failLoadProgress;
      return clone(state.progress);
    },
    saveSettings(settings) {
      state.saveSettingsCalls.push(clone(settings));
      if (state.failSaveSettings) return Promise.reject(state.failSaveSettings);
      state.pendingSettings = clone(settings);
      return Promise.resolve();
    },
    saveProgress(progress) {
      state.saveProgressCalls.push(clone(progress));
      if (state.failSaveProgress) return Promise.reject(state.failSaveProgress);
      state.progress = clone(progress);
      return Promise.resolve();
    },
    async resetProgress() {
      state.resetCalls += 1;
      if (state.failReset) throw state.failReset;
      state.progress = createDefaultProgress();
    },
    async flush() {
      state.flushCalls += 1;
      if (state.pendingSettings) {
        state.settings = state.pendingSettings;
        state.pendingSettings = null;
      }
    },
  };
}

async function createReadyStore(options = {}) {
  const storage = options.storage ?? createFakeStorage(options.storageOptions);
  let now = options.now ?? 10_000;
  const rng = options.rng ?? seededRng(42);
  const store = new MetaStore({ storage, now: () => now, rng });
  await store.init();
  return {
    store,
    storage,
    getNow: () => now,
    setNow: (value) => {
      now = value;
    },
  };
}

function makeShopProgress(coins = 5000) {
  const progress = createDefaultProgress();
  progress.coins = coins;
  progress.shop = {
    refreshAt: 1_000_000,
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
  return progress;
}

function createMemoryLocal(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

test('init: loading -> ready, загружает сохранения, обновляет витрину и идемпотентен', async () => {
  const savedProgress = createDefaultProgress();
  savedProgress.coins = 321;
  const savedSettings = { ...createDefaultSettings(), musicVolume: 0.2, language: 'en' };
  const storage = createFakeStorage({ settings: savedSettings, progress: savedProgress });
  const store = new MetaStore({ storage, now: () => 5000, rng: seededRng(7) });

  assert.equal(store.getState().status, 'loading');
  const events = [];
  const unsubscribe = store.subscribe((state) => events.push(state));

  await store.init();
  const state = store.getState();
  assert.equal(state.status, 'ready');
  assert.deepEqual(state.settings, savedSettings);
  assert.equal(state.progress.coins, 321);
  assert.equal(state.progress.shop.cards.length, SHOP_CARDS_COUNT);
  assert.equal(state.progress.shop.refreshAt, 5000 + SHOP_REFRESH_MS);
  assert.equal(state.progress.meta.dailyMissions.length, 3);
  assert.equal(state.progress.meta.dailyDate, getLocalDateString(5000));
  assert.equal(state.progress.meta.lifetimeStats.tanksBought, 1);
  assert.equal(events.length, 1);
  assert.equal(events[0], state);
  assert.equal(storage.state.saveProgressCalls.length, 1);
  assert.deepEqual(storage.state.saveProgressCalls[0], state.progress);

  // state заморожен (readonly)
  assert.ok(Object.isFrozen(state));
  assert.ok(Object.isFrozen(state.progress));
  assert.ok(Object.isFrozen(state.progress.meta));
  assert.ok(Object.isFrozen(state.progress.meta.dailyMissions));
  assert.ok(Object.isFrozen(state.progress.meta.dailyMissions[0]));
  assert.throws(() => {
    state.progress.coins = 1;
  }, TypeError);

  // повторный init не перезагружает и не уведомляет
  await store.init();
  assert.equal(storage.state.loadSettingsCalls, 1);
  assert.equal(storage.state.loadProgressCalls, 1);
  assert.equal(events.length, 1);
  assert.equal(store.getState(), state);
  unsubscribe();
});

test('init: ошибка загрузки -> дефолты и ready, игра не зависает', async () => {
  const capture = captureConsoleError();
  try {
    const storageSettingsFail = createFakeStorage({ failLoadSettings: new Error('settings boom') });
    const store1 = new MetaStore({
      storage: storageSettingsFail,
      now: () => 1000,
      rng: seededRng(1),
    });
    await store1.init();
    const state1 = store1.getState();
    assert.equal(state1.status, 'ready');
    assert.deepEqual(state1.settings, DEFAULT_SETTINGS);
    assert.equal(state1.progress.coins, 0);
    assert.equal(state1.progress.playerLevel, 1);
    assert.equal(state1.progress.shop.cards.length, SHOP_CARDS_COUNT);

    const storageProgressFail = createFakeStorage({ failLoadProgress: new Error('progress boom') });
    const store2 = new MetaStore({
      storage: storageProgressFail,
      now: () => 1000,
      rng: seededRng(2),
    });
    await store2.init();
    const state2 = store2.getState();
    assert.equal(state2.status, 'ready');
    assert.deepEqual(state2.settings, DEFAULT_SETTINGS);
    assert.equal(state2.progress.coins, 0);
    assert.equal(state2.progress.shop.cards.length, SHOP_CARDS_COUNT);
    assert.ok(capture.messages.some((message) => message.includes('init failed')));
  } finally {
    capture.restore();
  }
});

test('subscribe/unsubscribe: синхронные уведомления, новый state на изменение, ошибки слушателей изолированы', async () => {
  const { store } = await createReadyStore();
  const seenA = [];
  const seenB = [];
  const unsubscribeA = store.subscribe((state) => seenA.push(state));
  const unsubscribeB = store.subscribe((state) => seenB.push(state));

  const initial = store.getState();
  store.updateSettings({ musicVolume: 0.5 });
  assert.equal(seenA.length, 1);
  assert.equal(seenB.length, 1);
  assert.equal(seenA[0], store.getState());
  assert.equal(seenB[0], store.getState());
  assert.notEqual(store.getState(), initial);

  const first = store.getState();
  store.updateSettings({ sfxVolume: 0.4 });
  assert.notEqual(store.getState(), first);
  assert.equal(seenA[1], store.getState());

  unsubscribeA();
  store.updateSettings({ shake: false });
  assert.equal(seenA.length, 2);
  assert.equal(seenB.length, 3);
  unsubscribeB();
  store.updateSettings({ vibration: false });
  assert.equal(seenB.length, 3);

  const capture = captureConsoleError();
  try {
    const good = [];
    const unsubscribeBad = store.subscribe(() => {
      throw new Error('bad listener');
    });
    const unsubscribeGood = store.subscribe((state) => good.push(state));
    store.updateSettings({ language: 'en' });
    assert.equal(good.length, 1);
    assert.ok(capture.messages.some((message) => message.includes('listener failed')));
    unsubscribeBad();
    unsubscribeGood();
  } finally {
    capture.restore();
  }
});

test('updateSettings: нормализует patch, сохраняет через saveSettings; flushSettings -> flush', async () => {
  const { store, storage } = await createReadyStore();

  store.updateSettings({ musicVolume: 0.25, language: 'en' });
  assert.equal(store.getState().settings.musicVolume, 0.25);
  assert.equal(store.getState().settings.language, 'en');
  assert.equal(storage.state.saveSettingsCalls.length, 1);
  assert.equal(storage.state.saveSettingsCalls[0].musicVolume, 0.25);
  assert.equal(storage.state.saveSettingsCalls[0].sfxVolume, DEFAULT_SETTINGS.sfxVolume);

  store.updateSettings({
    musicVolume: 5,
    sfxVolume: -2,
    language: 'de',
    vibration: 'nope',
    shake: false,
  });
  const settings = store.getState().settings;
  assert.equal(settings.musicVolume, 1);
  assert.equal(settings.sfxVolume, 0);
  assert.equal(settings.language, 'en');
  assert.equal(settings.vibration, DEFAULT_SETTINGS.vibration);
  assert.equal(settings.shake, false);
  assert.equal(storage.state.saveSettingsCalls.length, 2);

  await store.flushSettings();
  assert.equal(storage.state.flushCalls, 1);
});

test('updateSettings: soundMuted сохраняется через storage и переживает перезагрузку', async () => {
  const local = createMemoryLocal();
  const storage = new StorageService({
    isVk: false,
    local,
    debounceMs: 10,
    now: () => 901_000,
  });
  const store = new MetaStore({ storage, now: () => 5000, rng: seededRng(35) });
  await store.init();
  assert.equal(store.getState().settings.soundMuted, false);

  store.updateSettings({ soundMuted: true });
  assert.equal(store.getState().settings.soundMuted, true);
  assert.equal(store.getState().settings.musicVolume, DEFAULT_SETTINGS.musicVolume);
  assert.equal(store.getState().settings.sfxVolume, DEFAULT_SETTINGS.sfxVolume);
  await store.flushSettings();

  const savedRaw = local.getItem('game_settings');
  assert.ok(typeof savedRaw === 'string' && savedRaw.length > 0);
  assert.equal(JSON.parse(savedRaw).soundMuted, true);
  assert.equal(parseSettings(savedRaw).soundMuted, true);
  assert.equal(parseSettings(savedRaw).musicVolume, DEFAULT_SETTINGS.musicVolume);

  const reloadedStorage = new StorageService({
    isVk: false,
    local,
    debounceMs: 10,
    now: () => 902_000,
  });
  const reloaded = new MetaStore({
    storage: reloadedStorage,
    now: () => 5000,
    rng: seededRng(36),
  });
  await reloaded.init();
  assert.equal(reloaded.getState().settings.soundMuted, true);
  assert.equal(reloaded.getState().settings.musicVolume, DEFAULT_SETTINGS.musicVolume);

  reloaded.updateSettings({ soundMuted: false });
  assert.equal(reloaded.getState().settings.soundMuted, false);
  await reloaded.flushSettings();
  assert.equal(parseSettings(local.getItem('game_settings')).soundMuted, false);
});

test('applyBattleResult: победа (с Базовым сундуком) и поражение обновляют state, мету и сохраняют прогресс', async () => {
  const { store, storage } = await createReadyStore({ now: 20_000 });
  const savesAtStart = storage.state.saveProgressCalls.length;
  const events = [];
  store.subscribe((state) => events.push(state));
  const before = store.getState().progress;

  const winSummary = store.applyBattleResult(makeStats({ outcome: 'win', level: 1 }));
  const afterWin = store.getState().progress;
  assert.equal(winSummary.outcome, 'win');
  assert.ok(winSummary.coins > 0);
  assert.ok(winSummary.chest);
  assert.equal(winSummary.chest.baseTier, 'basic');
  assert.equal(winSummary.chest.source, 'battle');
  assert.ok(winSummary.chest.loot.length > 0);
  const chestCoins = afterWin.coins - before.coins - winSummary.coins;
  assert.ok(chestCoins > 0, 'Базовый сундук добавил монеты');
  assert.equal(afterWin.coins, before.coins + winSummary.coins + chestCoins);
  assert.equal(afterWin.winStreak, 1);
  assert.equal(afterWin.currentCampaignLevel, 2);
  assert.equal(afterWin.maxCompletedLevel, 1);
  assert.equal(afterWin.chestWinsProgress, 1);
  assert.equal(afterWin.freeChestBattles, 1);
  assert.equal(afterWin.records.level_1, 100);
  assert.equal(afterWin.meta.lifetimeStats.wins, 1);
  assert.equal(afterWin.meta.lifetimeStats.maxWinStreak, 1);
  assert.equal(afterWin.meta.lifetimeStats.totalCoinsEarned, winSummary.coins + chestCoins);
  assert.equal(afterWin.meta.trophies, 25);
  assert.equal(afterWin.meta.leagueIndex, 0);
  assert.equal(afterWin.meta.dailyMissions.length, 3);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
  assert.deepEqual(storage.state.saveProgressCalls.at(-1), afterWin);
  assert.equal(events.length, 1);

  const expectedWin = applyBattleResultLogic(
    before,
    makeStats({ outcome: 'win', level: 1 }),
    20_000,
  );
  const { chest: _chest, ...baseSummary } = winSummary;
  assert.deepEqual(baseSummary, expectedWin.summary);
  assert.equal(afterWin.playerLevel, expectedWin.progress.playerLevel);
  assert.equal(afterWin.playerXp, expectedWin.progress.playerXp);
  assert.ok(afterWin.parts >= expectedWin.progress.parts);
  assert.equal(afterWin.coins, expectedWin.progress.coins + chestCoins);

  const loseSummary = store.applyBattleResult(makeStats({ outcome: 'lose', level: 2 }));
  const afterLose = store.getState().progress;
  assert.equal(loseSummary.outcome, 'lose');
  assert.equal(loseSummary.chest, undefined);
  assert.ok(loseSummary.coins > 0);
  assert.equal(afterLose.winStreak, 0);
  assert.equal(afterLose.currentCampaignLevel, 2);
  assert.equal(afterLose.maxCompletedLevel, 1);
  assert.equal(afterLose.chestWinsProgress, 1);
  assert.equal(afterLose.meta.lifetimeStats.wins, 1);
  assert.equal(
    afterLose.meta.lifetimeStats.totalCoinsEarned,
    winSummary.coins + chestCoins + loseSummary.coins,
  );
  assert.equal(afterLose.meta.trophies, 25);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);
  assert.equal(events.length, 2);
});

test('openChestTier/buyChest/claimNextPendingChest: недоступные действия возвращают null без изменений', async () => {
  const { store, storage } = await createReadyStore({ now: 1000, rng: seededRng(11) });
  const savesAtStart = storage.state.saveProgressCalls.length;

  const before = store.getState();
  assert.equal(store.buyChest('rare', 'coins'), null);
  assert.equal(store.buyChest('epic', 'gems'), null);
  assert.equal(store.claimNextPendingChest(), null);
  assert.equal(store.getState(), before);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart);

  const battle = store.openChestTier('basic', 'battle');
  assert.ok(battle);
  assert.equal(battle.baseTier, 'basic');
  assert.equal(battle.source, 'battle');
  assert.ok(battle.loot.length > 0);
  assert.ok(store.getState().progress.coins > 0);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
  assert.deepEqual(storage.state.saveProgressCalls.at(-1), store.getState().progress);
});

test('buyChest: списывает кристаллы/монеты и отказывает при нехватке', async () => {
  const progress = createDefaultProgress();
  progress.gems = 25;
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now: 5000,
    rng: seededRng(3),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;

  const epic = store.buyChest('epic', 'gems');
  assert.ok(epic);
  assert.equal(epic.source, 'shop');
  assert.equal(store.getState().progress.gems, 5);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const beforeNext = store.getState();
  assert.equal(store.buyChest('epic', 'gems'), null);
  assert.equal(store.getState(), beforeNext);
  assert.equal(store.buyChest('rare', 'coins'), null);
  assert.equal(store.getState(), beforeNext);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
});

test('upgradeTank: списывает монеты через логику, при неуспехе не меняет state', async () => {
  const progress = createDefaultProgress();
  progress.coins = 60;
  const { store, storage } = await createReadyStore({ storageOptions: { progress } });
  const savesAtStart = storage.state.saveProgressCalls.length;

  assert.equal(store.upgradeTank('avanguard'), true);
  assert.equal(store.getState().progress.tanks.avanguard.level, 2);
  assert.equal(store.getState().progress.coins, 60 - TANK_UPGRADE_COSTS[0]);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const afterFirst = store.getState();
  assert.equal(store.upgradeTank('avanguard'), false);
  assert.equal(store.getState(), afterFirst);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
  assert.equal(store.upgradeTank('cryo'), false);
  assert.equal(store.upgradeTank('unknown'), false);
});

test('buyTank: покупка Крио за монеты, повторная покупка невозможна', async () => {
  const progress = createDefaultProgress();
  progress.coins = 1500;
  const { store, storage } = await createReadyStore({ storageOptions: { progress } });
  const savesAtStart = storage.state.saveProgressCalls.length;

  assert.equal(store.buyTank('cryo'), true);
  assert.equal(store.getState().progress.tanks.cryo.unlocked, true);
  assert.equal(store.getState().progress.coins, 500);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const after = store.getState();
  assert.equal(store.buyTank('cryo'), false);
  assert.equal(store.getState(), after);
  assert.equal(store.buyTank('inferno'), false);
  assert.equal(store.getState(), after);

  // Гроза — Тир II: без 3-го уровня игрока покупка недоступна даже с кристаллами
  const tier2Progress = createDefaultProgress();
  tier2Progress.gems = 100;
  const tier2 = await createReadyStore({ storageOptions: { progress: tier2Progress } });
  assert.equal(tier2.store.buyTank('groza'), false);
  assert.equal(tier2.store.getState().progress.tanks.groza.unlocked, false);
});

test('upgradeWeapon: списывает детали и повышает уровень пушки', async () => {
  const progress = createDefaultProgress();
  progress.parts = 10;
  const { store, storage } = await createReadyStore({ storageOptions: { progress } });
  const savesAtStart = storage.state.saveProgressCalls.length;

  assert.equal(store.upgradeWeapon('avanguard', 'bazooka'), true);
  assert.equal(store.getState().progress.tanks.avanguard.weaponLevels.bazooka, 1);
  assert.equal(store.getState().progress.parts, 10 - WEAPON_UPGRADE_COSTS[0]);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const after = store.getState();
  assert.equal(store.upgradeWeapon('avanguard', 'bazooka'), false);
  assert.equal(store.getState(), after);
  assert.equal(store.upgradeWeapon('avanguard', 'unknown_weapon'), false);
  assert.equal(store.getState(), after);
});

test('selectTank/selectWeapon: валидность танка, принадлежности и слота по звёздам', async () => {
  const progress = createDefaultProgress();
  progress.tanks.cryo.unlocked = true;
  const { store, storage } = await createReadyStore({ storageOptions: { progress } });
  const savesAtStart = storage.state.saveProgressCalls.length;

  // закрытый танк игнорируется
  const initial = store.getState();
  store.selectTank('inferno');
  assert.equal(store.getState(), initial);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart);

  // открытый танк выбирается, валидная пушка сохраняется
  store.selectTank('cryo');
  assert.equal(store.getState().progress.selectedTankId, 'cryo');
  assert.equal(store.getState().progress.selectedWeaponId, 'bazooka');
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  // выбор пушки в открытом слоте
  store.selectWeapon('cryo', 'ice_shell');
  assert.equal(store.getState().progress.selectedWeaponId, 'ice_shell');
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);

  // слот 5 (frost_mine) требует 2★, чужая пушка тоже отклоняется
  const beforeLocked = store.getState();
  store.selectWeapon('cryo', 'frost_mine');
  assert.equal(store.getState(), beforeLocked);
  store.selectWeapon('cryo', 'airstrike');
  assert.equal(store.getState(), beforeLocked);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);

  // со 2★ слот открывается; смена танка подменяет несовместимую пушку
  const progress2 = createDefaultProgress();
  progress2.tanks.cryo.unlocked = true;
  progress2.tanks.cryo.stars = 2;
  const ready2 = await createReadyStore({ storageOptions: { progress: progress2 } });
  ready2.store.selectWeapon('avanguard', 'airstrike');
  assert.equal(ready2.store.getState().progress.selectedWeaponId, 'airstrike');
  ready2.store.selectTank('cryo');
  assert.equal(ready2.store.getState().progress.selectedTankId, 'cryo');
  assert.equal(ready2.store.getState().progress.selectedWeaponId, 'bazooka');
  ready2.store.selectWeapon('cryo', 'frost_mine');
  assert.equal(ready2.store.getState().progress.selectedWeaponId, 'frost_mine');

  // выбор пушки открытого другого танка синхронно переключает и танк
  ready2.store.selectWeapon('avanguard', 'grenade');
  assert.equal(ready2.store.getState().progress.selectedTankId, 'avanguard');
  assert.equal(ready2.store.getState().progress.selectedWeaponId, 'grenade');

  // неизвестные id игнорируются
  const beforeUnknown = ready2.store.getState();
  ready2.store.selectTank('unknown');
  ready2.store.selectWeapon('cryo', 'unknown');
  assert.equal(ready2.store.getState(), beforeUnknown);
});

test('claimProgressReward: награда выдаётся один раз, сундук на 5 уровне в pending', async () => {
  const progress = createDefaultProgress();
  progress.playerLevel = 20;
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    rng: () => 0.5,
  });
  const savesAtStart = storage.state.saveProgressCalls.length;

  const before = store.getState().progress;
  assert.equal(store.claimProgressReward(1), true);
  assert.equal(store.getState().progress.coins, before.coins + 200);
  assert.ok(store.getState().progress.claimedProgressLevels.includes(1));
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const after = store.getState();
  assert.equal(store.claimProgressReward(1), false);
  assert.equal(store.getState(), after);

  const beforeChest = store.getState().progress;
  assert.equal(store.claimProgressReward(5), true);
  const afterChest = store.getState().progress;
  assert.ok(afterChest.claimedProgressLevels.includes(5));
  assert.deepEqual(afterChest.pendingChests, ['basic']);
  assert.equal(afterChest.coins, beforeChest.coins);
  assert.equal(afterChest.parts, beforeChest.parts);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);

  const expected = claimProgressRewardLogic(beforeChest, 5);
  assert.equal(expected.ok, true);
  assert.deepEqual(
    { ...afterChest, pendingChests: beforeChest.pendingChests },
    expected.progress,
  );

  // Уровни 10/15/20 выдают rare/epic/legendary в очередь.
  for (const [level, tier] of [[10, 'rare'], [15, 'epic'], [20, 'legendary']]) {
    assert.equal(store.claimProgressReward(level), true, `уровень ${level}`);
    assert.ok(store.getState().progress.pendingChests.includes(tier));
  }
});

test('claimAchievement: выдача награды только при выполненной цели и один раз', async () => {
  const progress = createDefaultProgress();
  progress.achievements.sniper.progress = 3;
  const { store, storage } = await createReadyStore({ storageOptions: { progress } });
  const savesAtStart = storage.state.saveProgressCalls.length;

  assert.equal(store.claimAchievement('acid_bath'), false);
  assert.equal(store.claimAchievement('unknown'), false);

  const before = store.getState().progress;
  assert.equal(store.claimAchievement('sniper'), true);
  const after = store.getState().progress;
  const reward = ACHIEVEMENT_DEFS.find((def) => def.id === 'sniper').reward;
  assert.equal(after.achievements.sniper.claimed, true);
  assert.equal(after.gems, before.gems + reward.gems);
  assert.equal(after.parts, before.parts + reward.parts);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const stateAfter = store.getState();
  assert.equal(store.claimAchievement('sniper'), false);
  assert.equal(store.getState(), stateAfter);
});

test('buyShopCard: списывает монеты, начисляет карточки танка и запрещает повторную покупку', async () => {
  const progress = makeShopProgress(5000);
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now: 5000,
    rng: seededRng(5),
  });
  // init сохраняет один раз: досоздаёт миссии дня и синхронизирует tanksBought.
  const savesAtStart = storage.state.saveProgressCalls.length;
  assert.equal(store.getState().progress.meta.dailyMissions.length, 3);

  const before = store.getState().progress;
  const tankCard = before.shop.cards[0];
  const expectedTank = applyTankCards(
    buyShopCardLogic(before, tankCard.id).progress,
    tankCard.tankId,
    tankCard.amount,
  );
  assert.equal(store.buyShopCard(tankCard.id), true);
  const after = store.getState().progress;
  assert.deepEqual(after, expectedTank);
  assert.equal(after.coins, before.coins - tankCard.price);
  assert.equal(after.shop.cards[0].purchased, true);
  assert.ok(
    after.tanks.avanguard.cards > before.tanks.avanguard.cards ||
      after.tanks.avanguard.stars > before.tanks.avanguard.stars,
  );
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
  assert.deepEqual(storage.state.saveProgressCalls.at(-1), after);

  // повторная покупка невозможна
  const stateAfter = store.getState();
  assert.equal(store.buyShopCard(tankCard.id), false);
  assert.equal(store.getState(), stateAfter);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  // weapon_cards тоже увеличивают карточки танка
  const weaponCard = after.shop.cards[1];
  const beforeWeapon = store.getState().progress;
  const expectedWeapon = applyTankCards(
    buyShopCardLogic(beforeWeapon, weaponCard.id).progress,
    weaponCard.tankId,
    weaponCard.amount,
  );
  assert.equal(store.buyShopCard(weaponCard.id), true);
  assert.deepEqual(store.getState().progress, expectedWeapon);
  assert.equal(store.getState().progress.coins, beforeWeapon.coins - weaponCard.price);
  assert.equal(store.getState().progress.shop.cards[1].purchased, true);

  // не хватает монет — отказ без изменений state
  const poor = makeShopProgress(10);
  const readyPoor = await createReadyStore({
    storageOptions: { progress: poor },
    now: 5000,
    rng: seededRng(6),
  });
  const poorBefore = readyPoor.store.getState();
  const poorSavesAtStart = readyPoor.storage.state.saveProgressCalls.length;
  assert.equal(readyPoor.store.buyShopCard('shop_2_tank_cryo_1'), false);
  assert.equal(readyPoor.store.getState(), poorBefore);
  assert.equal(readyPoor.storage.state.saveProgressCalls.length, poorSavesAtStart);
});

test('refreshShop: обновляет витрину по времени/боям и сохраняет только при изменении', async () => {
  let now = 10_000;
  const progress = makeShopProgress(100);
  progress.shop.refreshAt = now + SHOP_REFRESH_MS;
  const storage = createFakeStorage({ progress });
  const store = new MetaStore({ storage, now: () => now, rng: seededRng(12) });
  await store.init();
  const savesAtStart = storage.state.saveProgressCalls.length;

  const initial = store.getState();
  const events = [];
  store.subscribe((state) => events.push(state));
  store.refreshShop();
  assert.equal(store.getState(), initial);
  assert.equal(events.length, 0);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart);

  now += SHOP_REFRESH_MS;
  store.refreshShop();
  const refreshed = store.getState();
  assert.notEqual(refreshed, initial);
  assert.equal(refreshed.progress.shop.cards.length, SHOP_CARDS_COUNT);
  assert.equal(refreshed.progress.shop.refreshAt, now + SHOP_REFRESH_MS);
  assert.equal(refreshed.progress.shop.battlesSinceRefresh, 0);
  assert.equal(events.length, 1);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  // 3 боя с последнего обновления — обновление даже до таймера (через init)
  const battleProgress = makeShopProgress(100);
  battleProgress.shop.refreshAt = now + SHOP_REFRESH_MS;
  battleProgress.shop.battlesSinceRefresh = 3;
  const ready2 = await createReadyStore({
    storageOptions: { progress: battleProgress },
    now,
    rng: seededRng(13),
  });
  assert.equal(ready2.store.getState().progress.shop.battlesSinceRefresh, 0);
  assert.equal(ready2.store.getState().progress.shop.cards.length, SHOP_CARDS_COUNT);
  assert.equal(ready2.storage.state.saveProgressCalls.length, 1);
});

test('resetProgress: сбрасывает storage и state, не трогает settings, обновляет витрину', async () => {
  const progress = createDefaultProgress();
  progress.coins = 999;
  progress.playerLevel = 5;
  progress.tanks.cryo.unlocked = true;
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now: 42_000,
    rng: seededRng(21),
  });
  store.updateSettings({ musicVolume: 0.1, language: 'en' });
  store.applyBattleResult(makeStats({ outcome: 'win', level: 1 }));
  const settingsBefore = store.getState().settings;
  const events = [];
  store.subscribe((state) => events.push(state));

  await store.resetProgress();
  const state = store.getState();
  assert.equal(storage.state.resetCalls, 1);
  assert.equal(state.progress.coins, 0);
  assert.equal(state.progress.playerLevel, 1);
  assert.equal(state.progress.tanks.cryo.unlocked, false);
  assert.equal(state.progress.selectedTankId, 'avanguard');
  assert.equal(state.progress.shop.cards.length, SHOP_CARDS_COUNT);
  assert.equal(state.progress.shop.refreshAt, 42_000 + SHOP_REFRESH_MS);
  assert.equal(state.progress.meta.dailyMissions.length, 3);
  assert.equal(state.progress.meta.lifetimeStats.tanksBought, 1);
  assert.deepEqual(state.settings, settingsBefore);
  assert.equal(events.length, 1);
  assert.equal(events[0], state);
  assert.deepEqual(storage.state.progress, state.progress);
});

test('ошибки сохранения не ломают store: state обновляется, ошибка логируется', async () => {
  const capture = captureConsoleError();
  try {
    const storage = createFakeStorage({
      failSaveProgress: new Error('progress write failed'),
      failSaveSettings: new Error('settings write failed'),
    });
    const store = new MetaStore({ storage, now: () => 1000, rng: seededRng(4) });
    await store.init();
    assert.equal(store.getState().status, 'ready');

    const before = store.getState();
    store.updateSettings({ musicVolume: 0.5 });
    assert.equal(store.getState().settings.musicVolume, 0.5);
    assert.notEqual(store.getState(), before);

    const summary = store.applyBattleResult(makeStats({ outcome: 'win', level: 1 }));
    assert.ok(summary.coins > 0);
    assert.ok(summary.chest);
    assert.ok(store.getState().progress.coins > summary.coins, 'к монетам боя добавлен Базовый сундук');

    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(capture.messages.some((message) => message.includes('saveSettings failed')));
    assert.ok(capture.messages.some((message) => message.includes('saveProgress failed')));
  } finally {
    capture.restore();
  }
});

test('resetProgress: ошибка storage.resetProgress пробрасывается, state не меняется', async () => {
  const storage = createFakeStorage({ failReset: new Error('reset failed') });
  const store = new MetaStore({ storage, now: () => 1000, rng: seededRng(4) });
  await store.init();
  const before = store.getState();
  await assert.rejects(() => store.resetProgress(), /reset failed/);
  assert.equal(store.getState(), before);
});

test('интеграция с StorageService: init, debounce/flush настроек и сохранение прогресса', async () => {
  const local = createMemoryLocal();
  const storage = new StorageService({
    isVk: false,
    local,
    debounceMs: 15,
    now: () => 777_000,
  });
  const store = new MetaStore({ storage, now: () => 5000, rng: seededRng(33) });
  await store.init();
  await storage.flush();
  assert.equal(store.getState().status, 'ready');

  // init сохранил сгенерированную витрину в localStorage
  const savedProgressRaw = local.getItem('game_progress');
  assert.ok(typeof savedProgressRaw === 'string' && savedProgressRaw.length > 0);
  const savedProgress = parseProgress(savedProgressRaw);
  assert.equal(savedProgress.shop.cards.length, SHOP_CARDS_COUNT);
  assert.equal(savedProgress.shop.refreshAt, 5000 + SHOP_REFRESH_MS);

  // настройки: несколько обновлений подряд -> flush пишет последнее значение
  store.updateSettings({ musicVolume: 0.1 });
  store.updateSettings({ musicVolume: 0.4, language: 'en' });
  await store.flushSettings();
  const savedSettingsRaw = local.getItem('game_settings');
  assert.ok(typeof savedSettingsRaw === 'string' && savedSettingsRaw.length > 0);
  const rawSettings = JSON.parse(savedSettingsRaw);
  assert.equal(rawSettings.version, 1);
  assert.equal(rawSettings.updatedAt, 777_000);
  assert.equal(rawSettings.musicVolume, 0.4);
  assert.equal(rawSettings.language, 'en');
  assert.equal(parseSettings(savedSettingsRaw).musicVolume, 0.4);

  // бой сохраняет прогресс; новое хранилище видит актуальные данные
  const summary = store.applyBattleResult(makeStats({ outcome: 'win', level: 1 }));
  const coinsAfterBattle = store.getState().progress.coins;
  await storage.flush();
  const reloadedStorage = new StorageService({
    isVk: false,
    local,
    debounceMs: 15,
    now: () => 888_000,
  });
  const reloaded = new MetaStore({
    storage: reloadedStorage,
    now: () => 5000,
    rng: seededRng(34),
  });
  await reloaded.init();
  assert.equal(reloaded.getState().settings.musicVolume, 0.4);
  assert.equal(reloaded.getState().settings.language, 'en');
  assert.ok(coinsAfterBattle > summary.coins);
  assert.equal(reloaded.getState().progress.coins, coinsAfterBattle);
  assert.equal(reloaded.getState().progress.maxCompletedLevel, 1);

  // сброс через реальный storage
  await reloaded.resetProgress();
  const resetProgress = parseProgress(local.getItem('game_progress'));
  assert.equal(resetProgress.coins, 0);
  assert.equal(resetProgress.shop.cards.length, SHOP_CARDS_COUNT);
  assert.equal(reloaded.getState().progress.coins, 0);
  assert.equal(reloaded.getState().settings.language, 'en');
});

// ---------------------------------------------------------------------------
// S4: миссии, статистика, лиги, бустеры, навыки, капитаны, календарь, аватары
// ---------------------------------------------------------------------------

test('init: создаёт 3 миссии дня, tanksBought=max(открытых танков) и пересоздаёт миссии при смене даты', async () => {
  const now = localDay(2026, 1, 10);
  const base = createDefaultProgress();
  const oldSave = {
    ...base,
    tanks: {
      ...base.tanks,
      cryo: { ...base.tanks.cryo, unlocked: true },
    },
    meta: {
      ...base.meta,
      dailyDate: getLocalDateString(localDay(2026, 1, 9)),
      dailyMissions: [
        { id: 'win2', progress: 2, target: 2, claimed: true },
        { id: 'dmg800', progress: 800, target: 800, claimed: true },
        { id: 'ringout1', progress: 1, target: 1, claimed: true },
      ],
      dailyRerollUsed: true,
      dailyBonusChestClaimed: true,
      lifetimeStats: { ...base.meta.lifetimeStats, tanksBought: 0 },
    },
  };
  const ready = await createReadyStore({
    storageOptions: { progress: oldSave },
    now,
    rng: seededRng(42),
  });
  const { store, storage } = ready;
  const state = store.getState();
  assert.equal(state.progress.meta.dailyDate, '2026-01-10');
  assert.equal(state.progress.meta.dailyMissions.length, 3);
  assert.equal(new Set(state.progress.meta.dailyMissions.map((m) => m.id)).size, 3);
  assert.ok(state.progress.meta.dailyMissions.every((m) => m.progress === 0 && !m.claimed));
  assert.equal(state.progress.meta.dailyRerollUsed, false);
  assert.equal(state.progress.meta.dailyBonusChestClaimed, false);
  assert.equal(state.progress.meta.lifetimeStats.tanksBought, 2);
  assert.equal(storage.state.saveProgressCalls.length, 1);

  // Смена даты во время работы: trackBattleProgress пересоздаёт миссии дня.
  ready.setNow(localDay(2026, 1, 11));
  const completed = store.trackBattleProgress({ type: 'shot_fired', weaponId: 'bazooka' });
  assert.deepEqual(completed, []);
  const next = store.getState().progress;
  assert.equal(next.meta.dailyDate, '2026-01-11');
  assert.equal(next.meta.dailyMissions.length, 3);
  assert.ok(next.meta.dailyMissions.every((m) => !m.claimed && m.progress < m.target));
});

test('trackBattleProgress: прогресс миссий, completed/drain и отсутствие лишних сохранений', async () => {
  const now = localDay(2026, 2, 5);
  const progress = makeTodayProgress(now, {
    dailyMissions: [
      { id: 'shots8', progress: 7, target: 8, claimed: false },
      { id: 'crates2', progress: 0, target: 2, claimed: false },
      { id: 'chests2', progress: 0, target: 2, claimed: false },
    ],
  });
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(5),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;

  // Событие без подходящей миссии не меняет state, не сохраняет и возвращает [].
  const before = store.getState();
  assert.deepEqual(store.trackBattleProgress({ type: 'ring_out' }), []);
  assert.equal(store.getState(), before);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart);
  assert.deepEqual(store.drainCompletedMissions(), []);

  // Событие двигает shots8 7→8 и завершает миссию.
  const completed = store.trackBattleProgress({ type: 'shot_fired', weaponId: 'bazooka' });
  assert.equal(completed.length, 1);
  assert.equal(completed[0].id, 'shots8');
  assert.equal(completed[0].progress, 8);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
  const shots = store.getState().progress.meta.dailyMissions.find((m) => m.id === 'shots8');
  assert.equal(shots.progress, 8);

  // completed лежит в pending-очереди до drain; drain очищает очередь без сохранения.
  assert.deepEqual(
    store.drainCompletedMissions().map((m) => m.id),
    ['shots8'],
  );
  assert.deepEqual(store.drainCompletedMissions(), []);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  // Повторное событие по уже завершённой миссии не меняет прогресс и не сохраняет.
  const afterShot = store.getState();
  assert.deepEqual(store.trackBattleProgress({ type: 'shot_fired', weaponId: 'bazooka' }), []);
  assert.equal(store.getState(), afterShot);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
});

test('rerollMission: 1 раз в день заменяет незавершённую миссию', async () => {
  const now = localDay(2026, 2, 6);
  const progress = makeTodayProgress(now, {
    dailyMissions: [
      { id: 'play2', progress: 1, target: 2, claimed: false },
      { id: 'win2', progress: 0, target: 2, claimed: false },
      { id: 'chests2', progress: 0, target: 2, claimed: false },
    ],
  });
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(9),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;

  assert.equal(store.rerollMission('unknown'), false);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart);

  assert.equal(store.rerollMission('win2'), true);
  const after = store.getState().progress;
  assert.equal(after.meta.dailyRerollUsed, true);
  assert.equal(after.meta.dailyMissions.length, 3);
  const replaced = after.meta.dailyMissions[1];
  assert.notEqual(replaced.id, 'win2');
  assert.equal(replaced.progress, 0);
  assert.equal(replaced.claimed, false);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  // Повторный реролл в тот же день невозможен без изменения state/save.
  const stateAfter = store.getState();
  assert.equal(store.rerollMission('play2'), false);
  assert.equal(store.getState(), stateAfter);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
});

test('applyBattleResult: завершает миссии, копит lifetimeStats, открывает сундук и меняет трофеи', async () => {
  const now = localDay(2026, 2, 7);
  const progress = makeTodayProgress(now, {
    dailyMissions: [
      { id: 'play2', progress: 1, target: 2, claimed: false },
      { id: 'win2', progress: 1, target: 2, claimed: false },
      { id: 'win_hp50', progress: 0, target: 1, claimed: false },
    ],
  });
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(11),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;
  const before = store.getState().progress;

  const summary = store.applyBattleResult(makeFullStats({ hpPercentAtEnd: 60 }));
  const after = store.getState().progress;

  assert.equal(summary.outcome, 'win');
  assert.ok(summary.chest);
  assert.equal(summary.chest.tier, 'basic');
  const chestCoins = after.coins - before.coins - summary.coins;
  assert.equal(after.coins, before.coins + summary.coins + chestCoins);
  assert.equal(summary.coins, 60); // 1 уровень, без босса/серии/Мародёра
  for (const id of ['play2', 'win2', 'win_hp50']) {
    const mission = after.meta.dailyMissions.find((m) => m.id === id);
    assert.equal(mission.progress, mission.target);
  }
  assert.deepEqual(
    store
      .drainCompletedMissions()
      .map((m) => m.id)
      .sort(),
    ['play2', 'win2', 'win_hp50'],
  );
  assert.equal(after.meta.lifetimeStats.wins, 1);
  assert.equal(after.meta.lifetimeStats.maxWinStreak, 1);
  assert.equal(after.meta.lifetimeStats.acidKills, 1);
  assert.equal(after.meta.lifetimeStats.barrelsDestroyed, 3);
  assert.equal(after.meta.lifetimeStats.cratesCollected, 2);
  assert.equal(after.meta.lifetimeStats.directHits, 6);
  assert.equal(after.meta.lifetimeStats.clutchWins, 0);
  assert.equal(after.meta.lifetimeStats.tanksBought, 1);
  assert.equal(after.meta.lifetimeStats.totalCoinsEarned, summary.coins + chestCoins);
  assert.equal(after.meta.trophies, 25);
  assert.equal(after.meta.leagueIndex, 0);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  // Вторая победа подряд: +30 трофеев (25+5), clutchWin при HP < 15%, миссии уже закрыты.
  const second = store.applyBattleResult(makeFullStats({ hpPercentAtEnd: 10 }));
  const afterSecond = store.getState().progress;
  assert.equal(second.winStreak, 2);
  assert.ok(second.chest);
  assert.equal(afterSecond.meta.trophies, 55);
  assert.equal(afterSecond.meta.lifetimeStats.wins, 2);
  assert.equal(afterSecond.meta.lifetimeStats.clutchWins, 1);
  assert.equal(afterSecond.meta.lifetimeStats.maxWinStreak, 2);
  assert.deepEqual(store.drainCompletedMissions(), []);
});

test('applyBattleResult: Мародёр умножает монеты, а 3 уровень открывает капитанов', async () => {
  const now = localDay(2026, 2, 8);
  const progress = makeTodayProgress(
    now,
    {
      skills: { marauder: 2 },
      dailyMissions: [
        { id: 'play2', progress: 1, target: 2, claimed: false },
        { id: 'win2', progress: 0, target: 2, claimed: false },
        { id: 'chests2', progress: 0, target: 2, claimed: false },
      ],
    },
    {
      playerLevel: 2,
      playerXp: xpForPlayerLevel(2) - 1,
    },
  );
  const { store } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(13),
  });
  const before = store.getState().progress;
  const summary = store.applyBattleResult(makeFullStats({ damageDealt: 100 }));
  const after = store.getState().progress;

  assert.equal(summary.coins, Math.round(60 * 1.2));
  const chestCoins = after.coins - before.coins - summary.coins;
  assert.ok(chestCoins > 0);
  assert.equal(after.coins, before.coins + summary.coins + chestCoins);
  assert.equal(after.meta.lifetimeStats.totalCoinsEarned, summary.coins + chestCoins);
  assert.equal(summary.xpLeveledUp, true);
  assert.equal(summary.newPlayerLevel, 3);
  assert.equal(after.playerLevel, 3);
  assert.ok(after.meta.unlockedCaptains.includes('sergeant'));
  assert.deepEqual(
    store.drainCompletedMissions().map((m) => m.id),
    ['play2'],
  );
});

test('бустеры: покупка/экипировка → prepareBattleRequest с баффом и списанием', async () => {
  const now = localDay(2026, 3, 1);
  const progress = makeTodayProgress(now, {}, { coins: 300 });
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(21),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;

  const loadingStore = new MetaStore({
    storage: createFakeStorage(),
    now: () => now,
    rng: seededRng(1),
  });
  assert.equal(loadingStore.prepareBattleRequest(), null);

  assert.equal(store.toggleBoosterEquip('armor_plate'), false);
  assert.equal(store.buyBooster('armor_plate'), true);
  assert.equal(store.getState().progress.coins, 300 - 100);
  assert.equal(store.getState().progress.meta.boostersInventory.armor_plate, 1);
  assert.equal(store.toggleBoosterEquip('armor_plate'), true);
  assert.deepEqual(store.getState().progress.meta.equippedBoosters, ['armor_plate']);
  assert.equal(store.buyBooster('unknown'), false);
  assert.equal(store.toggleBoosterEquip('unknown'), false);

  const request = store.prepareBattleRequest();
  assert.ok(request);
  assert.equal(request.modifiers.hpMultiplier, 1.2);
  const afterStart = store.getState().progress;
  assert.equal(afterStart.meta.boostersInventory.armor_plate, undefined);
  assert.deepEqual(afterStart.meta.equippedBoosters, []);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 3);

  // Второй бой — без баффа, лишнего сохранения нет.
  const second = store.prepareBattleRequest();
  assert.ok(second);
  assert.equal(second.modifiers.hpMultiplier, 1);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 3);

  // С двумя экземплярами списывается один, слот остаётся до исчерпания.
  const doubleProgress = makeTodayProgress(now, {
    boostersInventory: { armor_plate: 2 },
    equippedBoosters: ['armor_plate'],
  });
  const ready2 = await createReadyStore({
    storageOptions: { progress: doubleProgress },
    now,
    rng: seededRng(22),
  });
  const r1 = ready2.store.prepareBattleRequest();
  assert.equal(r1.modifiers.hpMultiplier, 1.2);
  assert.equal(ready2.store.getState().progress.meta.boostersInventory.armor_plate, 1);
  assert.deepEqual(ready2.store.getState().progress.meta.equippedBoosters, ['armor_plate']);
  const r2 = ready2.store.prepareBattleRequest();
  assert.equal(r2.modifiers.hpMultiplier, 1.2);
  assert.equal(ready2.store.getState().progress.meta.boostersInventory.armor_plate, undefined);
  assert.deepEqual(ready2.store.getState().progress.meta.equippedBoosters, []);
  const r3 = ready2.store.prepareBattleRequest();
  assert.equal(r3.modifiers.hpMultiplier, 1);
});

test('prepareBattleRequest: снимок прогресса и activeBoosterIds до списания', async () => {
  const now = localDay(2026, 3, 4);
  const progress = makeTodayProgress(now, {
    boostersInventory: { armor_plate: 1, super_charge: 1 },
    equippedBoosters: ['armor_plate', 'super_charge'],
  });
  const { store } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(41),
  });

  const request = store.prepareBattleRequest();
  assert.ok(request);
  assert.deepEqual(request.activeBoosterIds, ['armor_plate', 'super_charge']);
  assert.ok(request.progressSnapshot);
  // Снимок содержит состояние ДО списания — из него строится BattleLoadout и HUD бустеров.
  assert.deepEqual(request.progressSnapshot.meta.equippedBoosters, ['armor_plate', 'super_charge']);
  assert.equal(request.progressSnapshot.meta.boostersInventory.armor_plate, 1);
  assert.equal(request.modifiers.hpMultiplier, 1.2);
  assert.equal(request.modifiers.firstShotDamageMultiplier, 1.5);

  // Store уже списал по 1 шт. и очистил слоты.
  const after = store.getState().progress;
  assert.deepEqual(after.meta.equippedBoosters, []);
  assert.equal(after.meta.boostersInventory.armor_plate, undefined);
  assert.equal(after.meta.boostersInventory.super_charge, undefined);

  // Повторный бой (retry/next/new scene) без бустеров: баффов и activeBoosterIds нет.
  const second = store.prepareBattleRequest();
  assert.ok(second);
  assert.deepEqual(second.activeBoosterIds, []);
  assert.equal(second.modifiers.hpMultiplier, 1);
  assert.equal(second.modifiers.firstShotDamageMultiplier, 1);
  assert.deepEqual(second.progressSnapshot.meta.equippedBoosters, []);
});

test('навыки и капитаны: апгрейд навыка, разблокировка и выбор командира', async () => {
  const now = localDay(2026, 3, 2);
  const progress = makeTodayProgress(
    now,
    {},
    { coins: 1000, parts: 100, gems: 20, playerLevel: 3 },
  );
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(31),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;
  assert.deepEqual(store.getState().progress.meta.unlockedCaptains, ['sergeant']);
  assert.equal(store.getState().progress.meta.activeCaptainId, null);

  assert.equal(store.upgradeSkill('engineer'), true);
  assert.equal(store.getState().progress.meta.skills.engineer, 1);
  assert.equal(store.getState().progress.coins, 1000 - 150);
  assert.equal(store.getState().progress.parts, 100 - 5);
  assert.equal(store.upgradeSkill('unknown'), false);

  assert.equal(store.unlockCaptain('storm'), true);
  assert.equal(store.getState().progress.gems, 20 - 15);
  assert.deepEqual(store.getState().progress.meta.unlockedCaptains, ['sergeant', 'storm']);
  assert.equal(store.unlockCaptain('storm'), false);
  assert.equal(store.unlockCaptain('titan'), false);

  assert.equal(store.selectCaptain('storm'), true);
  assert.equal(store.getState().progress.meta.activeCaptainId, 'storm');
  const request = store.prepareBattleRequest();
  assert.ok(request);
  assert.equal(request.modifiers.playerWindFactor, 0.7);

  const stateAfterSelect = store.getState();
  assert.equal(store.selectCaptain('storm'), true);
  assert.equal(store.getState(), stateAfterSelect);

  assert.equal(store.selectCaptain(null), true);
  assert.equal(store.getState().progress.meta.activeCaptainId, null);
  assert.equal(store.selectCaptain('titan'), false);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 4);

  // До 3 уровня капитаны закрыты.
  const low = makeTodayProgress(now, {}, { gems: 100, playerLevel: 2 });
  const readyLow = await createReadyStore({
    storageOptions: { progress: low },
    now,
    rng: seededRng(32),
  });
  assert.deepEqual(readyLow.store.getState().progress.meta.unlockedCaptains, []);
  assert.equal(readyLow.store.unlockCaptain('sergeant'), false);
  assert.equal(readyLow.store.unlockCaptain('storm'), false);
});

test('claimMission: награда миссии, XP/уровень, lifetime монеты и бесплатный капитан', async () => {
  const now = localDay(2026, 3, 3);
  const progress = makeTodayProgress(
    now,
    {
      dailyMissions: [
        { id: 'play2', progress: 2, target: 2, claimed: false },
        { id: 'win2', progress: 1, target: 2, claimed: false },
        { id: 'chests2', progress: 0, target: 2, claimed: false },
      ],
    },
    {
      playerLevel: 2,
      playerXp: xpForPlayerLevel(2) - 1,
    },
  );
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(41),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;
  const before = store.getState().progress;

  assert.equal(store.claimMission('win2'), false);
  assert.equal(store.claimMission('unknown'), false);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart);

  assert.equal(store.claimMission('play2'), true);
  const after = store.getState().progress;
  assert.equal(after.coins, before.coins + 150);
  assert.equal(after.playerLevel, 3);
  assert.equal(after.playerXp, 19);
  assert.equal(after.meta.lifetimeStats.totalCoinsEarned, 150);
  assert.ok(after.meta.unlockedCaptains.includes('sergeant'));
  assert.equal(after.meta.dailyMissions.find((m) => m.id === 'play2').claimed, true);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const stateAfter = store.getState();
  assert.equal(store.claimMission('play2'), false);
  assert.equal(store.getState(), stateAfter);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
});

test('claimDailyBonusChest: 3/3 кладёт Редкий сундук в очередь один раз', async () => {
  const now = localDay(2026, 3, 4);
  const progress = makeTodayProgress(now, {
    dailyMissions: [
      { id: 'play2', progress: 2, target: 2, claimed: true },
      { id: 'win2', progress: 2, target: 2, claimed: true },
      { id: 'chests2', progress: 2, target: 2, claimed: true },
    ],
  });
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(42),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;
  const before = store.getState().progress;

  assert.equal(store.claimDailyBonusChest(), true);
  const after = store.getState().progress;
  assert.equal(after.coins, before.coins);
  assert.equal(after.parts, before.parts);
  assert.equal(after.gems, before.gems);
  assert.equal(after.meta.dailyBonusChestClaimed, true);
  assert.deepEqual(after.pendingChests, ['rare']);
  assert.equal(after.meta.lifetimeStats.totalCoinsEarned, before.meta.lifetimeStats.totalCoinsEarned);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const stateAfter = store.getState();
  assert.equal(store.claimDailyBonusChest(), false);
  assert.equal(store.getState(), stateAfter);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
});

test('claimLoginReward: день 1, монеты в lifetimeStats, повторно нельзя', async () => {
  const now = localDay(2026, 4, 1);
  const progress = makeTodayProgress(now);
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(50),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;
  const before = store.getState().progress;

  const first = store.claimLoginReward();
  assert.equal(first.ok, true);
  assert.equal(first.reward.day, 1);
  assert.equal(first.chestTier, undefined);
  assert.equal('loot' in first, false);
  const after = store.getState().progress;
  assert.equal(after.coins, before.coins + 200);
  assert.equal(after.meta.lifetimeStats.totalCoinsEarned, 200);
  assert.equal(after.meta.loginStreakDay, 1);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  const stateAfter = store.getState();
  const repeat = store.claimLoginReward();
  assert.deepEqual(repeat, { ok: false });
  assert.equal(store.getState(), stateAfter);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
});

test('claimLoginReward: день 6 кладёт Эпический сундук в очередь и не двигает chests2', async () => {
  const now = localDay(2026, 4, 10);
  const progress = makeTodayProgress(now, {
    lastLoginClaimDate: getLocalDateString(localDay(2026, 4, 9)),
    loginStreakDay: 5,
    dailyMissions: [
      { id: 'shots8', progress: 0, target: 8, claimed: false },
      { id: 'win2', progress: 0, target: 2, claimed: false },
      { id: 'chests2', progress: 1, target: 2, claimed: false },
    ],
  });
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(51),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;
  const before = store.getState().progress;

  const result = store.claimLoginReward();
  assert.equal(result.ok, true);
  assert.equal(result.reward.day, 6);
  assert.equal(result.chestTier, 'epic');
  assert.equal('loot' in result, false);
  const after = store.getState().progress;
  assert.deepEqual(after.pendingChests, ['epic']);
  assert.equal(after.coins, before.coins);
  assert.equal(after.meta.lifetimeStats.totalCoinsEarned, before.meta.lifetimeStats.totalCoinsEarned);
  const chests = after.meta.dailyMissions.find((m) => m.id === 'chests2');
  assert.equal(chests.progress, 1);
  assert.deepEqual(store.drainCompletedMissions(), []);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
});

test('claimLoginReward: день 7 — Легендарный сундук, 25 кристаллов, без лута', async () => {
  const now = localDay(2026, 4, 11);
  const progress = makeTodayProgress(now, {
    lastLoginClaimDate: getLocalDateString(localDay(2026, 4, 10)),
    loginStreakDay: 6,
    dailyMissions: [
      { id: 'shots8', progress: 0, target: 8, claimed: false },
      { id: 'win2', progress: 0, target: 2, claimed: false },
      { id: 'chests2', progress: 1, target: 2, claimed: false },
    ],
  });
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(52),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;
  const before = store.getState().progress;

  const result = store.claimLoginReward();
  assert.equal(result.ok, true);
  assert.equal(result.reward.day, 7);
  assert.equal(result.reward.gems, 25);
  assert.equal(result.chestTier, 'legendary');
  assert.equal('loot' in result, false);
  const after = store.getState().progress;
  assert.equal(after.gems, before.gems + 25);
  assert.deepEqual(after.pendingChests, ['legendary']);
  assert.equal(after.coins, before.coins);
  assert.equal(after.meta.lifetimeStats.totalCoinsEarned, before.meta.lifetimeStats.totalCoinsEarned);
  const chests = after.meta.dailyMissions.find((m) => m.id === 'chests2');
  assert.equal(chests.progress, 1);
  assert.deepEqual(store.drainCompletedMissions(), []);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
});

test('claimAchievementTier: кристаллы и ступени, неизвестный id безопасен', async () => {
  const now = localDay(2026, 4, 15);
  const base = createDefaultProgress();
  const progress = makeTodayProgress(now, {
    lifetimeStats: { ...base.meta.lifetimeStats, tanksBought: 1, wins: 25 },
  });
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(61),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;
  const before = store.getState().progress;

  assert.deepEqual(store.claimAchievementTier('unknown'), { ok: false });
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart);

  const first = store.claimAchievementTier('first_blood');
  assert.deepEqual(first, { ok: true, tier: 1, gems: 5, nextAvailable: true });
  assert.equal(store.getState().progress.gems, before.gems + 5);
  assert.equal(store.getState().progress.meta.achievementTiers.first_blood, 1);

  const second = store.claimAchievementTier('first_blood');
  assert.deepEqual(second, { ok: true, tier: 2, gems: 15, nextAvailable: false });
  assert.equal(store.getState().progress.gems, before.gems + 20);
  assert.equal(store.getState().progress.meta.achievementTiers.first_blood, 2);

  assert.deepEqual(store.claimAchievementTier('first_blood'), { ok: false });
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);
});

test('аватары: openChestTier с детерминированным rng выдаёт avatar-карточку, selectAvatar', async () => {
  const now = localDay(2026, 4, 20);
  const progress = makeTodayProgress(now, {
    dailyMissions: [
      { id: 'shots8', progress: 0, target: 8, claimed: false },
      { id: 'win2', progress: 0, target: 2, claimed: false },
      { id: 'chests2', progress: 1, target: 2, claimed: false },
    ],
  });
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: () => 0,
  });
  const savesAtStart = storage.state.saveProgressCalls.length;

  const result = store.openChestTier('basic', 'battle');
  assert.ok(result);
  const avatarCard = result.loot.find((card) => card.kind === 'avatar');
  assert.ok(avatarCard, 'аватар выпал из Базового сундука');
  const avatarId = avatarCard.avatarId;
  const afterOpen = store.getState().progress;
  assert.ok(afterOpen.unlockedAvatars.includes(avatarId));
  assert.equal(afterOpen.selectedAvatarId, 'recruit');
  const coinCard = result.loot.find((card) => card.kind === 'coins');
  assert.equal(afterOpen.meta.lifetimeStats.totalCoinsEarned, coinCard.amount);
  assert.deepEqual(
    store.drainCompletedMissions().map((m) => m.id),
    ['chests2'],
  );
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  assert.equal(store.selectAvatar(avatarId), true);
  assert.equal(store.getState().progress.selectedAvatarId, avatarId);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);

  // Повторный выбор того же аватара не сохраняет.
  assert.equal(store.selectAvatar(avatarId), true);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);

  // Закрытый аватар выбрать нельзя.
  const stateBeforeLocked = store.getState();
  const lockedId = afterOpen.unlockedAvatars.includes('ace') ? 'pilot' : 'ace';
  assert.equal(store.selectAvatar(lockedId), false);
  assert.equal(store.getState(), stateBeforeLocked);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 2);
});

test('мета-действия: upgradeTank/upgradeWeapon двигают upgrade1, buyTank — tanksBought, claimProgressReward — lifetime монеты', async () => {
  const now = localDay(2026, 4, 25);
  const progress = makeTodayProgress(
    now,
    {
      dailyMissions: [
        { id: 'upgrade1', progress: 0, target: 1, claimed: false },
        { id: 'win2', progress: 0, target: 2, claimed: false },
        { id: 'chests2', progress: 0, target: 2, claimed: false },
      ],
    },
    { coins: 5000, parts: 100, playerLevel: 5 },
  );
  const { store } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(71),
  });
  // init выдал бесплатного Сержанта на 5 уровне.
  assert.deepEqual(store.getState().progress.meta.unlockedCaptains, ['sergeant']);

  assert.equal(store.upgradeTank('avanguard'), true);
  const afterTankUpgrade = store.getState().progress;
  assert.equal(afterTankUpgrade.tanks.avanguard.level, 2);
  assert.equal(
    afterTankUpgrade.meta.dailyMissions.find((m) => m.id === 'upgrade1').progress,
    1,
  );
  assert.deepEqual(
    store.drainCompletedMissions().map((m) => m.id),
    ['upgrade1'],
  );

  assert.equal(store.upgradeWeapon('avanguard', 'bazooka'), true);
  const afterWeaponUpgrade = store.getState().progress;
  assert.equal(afterWeaponUpgrade.tanks.avanguard.weaponLevels.bazooka, 1);
  assert.equal(afterWeaponUpgrade.meta.lifetimeStats.weaponUpgrades, 1);
  // Миссия уже завершена — повторно не увеличивается выше цели.
  assert.equal(
    afterWeaponUpgrade.meta.dailyMissions.find((m) => m.id === 'upgrade1').progress,
    1,
  );

  assert.equal(store.buyTank('cryo'), true);
  assert.equal(store.getState().progress.meta.lifetimeStats.tanksBought, 2);

  const beforeClaim = store.getState().progress;
  assert.equal(store.claimProgressReward(1), true);
  const afterClaim = store.getState().progress;
  assert.equal(afterClaim.coins, beforeClaim.coins + 200);
  assert.equal(
    afterClaim.meta.lifetimeStats.totalCoinsEarned,
    beforeClaim.meta.lifetimeStats.totalCoinsEarned + 200,
  );
});

// ---------------------------------------------------------------------------
// Спринт L2: источники сундуков в applyBattleResult
// ---------------------------------------------------------------------------

test('applyBattleResult: 4-я победа кладёт rare в pendingChests и открывает Базовый сундук', async () => {
  const now = localDay(2026, 7, 1);
  const progress = makeTodayProgress(
    now,
    {},
    { chestWinsProgress: 3, maxCompletedLevel: 0, currentCampaignLevel: 1 },
  );
  const { store } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(101),
  });
  const before = store.getState().progress;

  const summary = store.applyBattleResult(makeStats({ outcome: 'win', level: 1 }));
  const after = store.getState().progress;

  assert.equal(summary.chestWinsProgress, 4);
  assert.equal(summary.chestReady, true);
  assert.ok(summary.chest);
  assert.equal(summary.chest.baseTier, 'basic');
  assert.equal(summary.chest.source, 'battle');
  assert.deepEqual(after.pendingChests, ['rare']);
  assert.equal(after.chestWinsProgress, 0);
  const chests2 = after.meta.dailyMissions.find((mission) => mission.id === 'chests2');
  assert.equal(chests2.progress, 1, 'Базовый сундук двигает миссию chests2');
  const chestCoins = after.coins - before.coins - summary.coins;
  assert.ok(chestCoins > 0);
  assert.equal(after.meta.lifetimeStats.totalCoinsEarned, summary.coins + chestCoins);
});

test('applyBattleResult: повышение лиги кладёт эпический сундук в pendingChests', async () => {
  const now = localDay(2026, 7, 2);
  const progress = makeTodayProgress(
    now,
    { trophies: 240, leagueIndex: 1 },
    { maxCompletedLevel: 0, currentCampaignLevel: 1 },
  );
  const { store } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(102),
  });

  const summary = store.applyBattleResult(makeStats({ outcome: 'win', level: 1 }));
  const after = store.getState().progress;

  assert.ok(summary.chest);
  assert.equal(after.meta.leagueIndex, 2);
  assert.deepEqual(after.pendingChests, ['epic']);
});

test('applyBattleResult: первое прохождение босса даёт legendary, повторное — нет', async () => {
  const now = localDay(2026, 7, 3);
  const progress = makeTodayProgress(
    now,
    {},
    { maxCompletedLevel: 4, currentCampaignLevel: 5 },
  );
  const { store } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(103),
  });

  const first = store.applyBattleResult(makeStats({ outcome: 'win', level: 5 }));
  assert.ok(first.chest);
  const afterFirst = store.getState().progress;
  assert.equal(afterFirst.maxCompletedLevel, 5);
  assert.equal(afterFirst.pendingChests.filter((tier) => tier === 'legendary').length, 1);

  const second = store.applyBattleResult(makeStats({ outcome: 'win', level: 5 }));
  assert.ok(second.chest);
  const afterSecond = store.getState().progress;
  assert.equal(afterSecond.pendingChests.filter((tier) => tier === 'legendary').length, 1);
});

test('туториальный бой: applyBattleResult начисляет ровно один базовый сундук', async () => {
  const now = localDay(2026, 8, 1);
  const progress = makeTodayProgress(
    now,
    {
      dailyMissions: [
        { id: 'play2', progress: 0, target: 2, claimed: false },
        { id: 'win2', progress: 0, target: 2, claimed: false },
        { id: 'chests2', progress: 0, target: 2, claimed: false },
      ],
    },
    { tutorialCompleted: false, maxCompletedLevel: 0, currentCampaignLevel: 1 },
  );
  const { store } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(120),
  });
  const before = store.getState().progress;
  const summary = store.applyBattleResult(makeFullStats({ outcome: 'win', level: 1 }));
  const after = store.getState().progress;

  assert.ok(summary.chest);
  assert.equal(summary.chest.baseTier, 'basic');
  assert.equal(summary.chest.source, 'battle');
  assert.equal(after.pendingChests.includes('basic'), false, 'второй базовый сундук не выдаётся');
  const chestCoins = after.coins - before.coins - summary.coins;
  const lootCoins = summary.chest.loot
    .filter((card) => card.kind === 'coins')
    .reduce((sum, card) => sum + card.amount, 0);
  assert.equal(chestCoins, lootCoins, 'монеты начислены ровно за один сундук');
  const lootCards = summary.chest.loot
    .filter((card) => card.kind === 'tank_cards')
    .reduce((sum, card) => sum + card.amount, 0);
  const cardsGained = after.tanks.avanguard.cards - before.tanks.avanguard.cards;
  const allCardsGained = TANK_IDS.reduce(
    (sum, tankId) => sum + (after.tanks[tankId].cards - before.tanks[tankId].cards),
    0,
  );
  assert.equal(allCardsGained, lootCards);
  assert.ok(cardsGained >= 0);
});

// ---------------------------------------------------------------------------
// Спринт L5: при полной очереди источники открывают сундук сразу без потери
// ---------------------------------------------------------------------------

async function createStoreWithFullQueue(now, progress, rngSeed) {
  const ready = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(rngSeed),
  });
  for (let index = 0; index < MAX_PENDING_CHESTS; index += 1) {
    assert.equal(ready.store.grantChest('basic', 'missions'), true);
  }
  assert.equal(ready.store.getState().progress.pendingChests.length, MAX_PENDING_CHESTS);
  return ready;
}

test('полная очередь: 4-я победа сразу открывает rare и не теряет награду', async () => {
  const now = localDay(2026, 7, 4);
  const progress = makeTodayProgress(
    now,
    {},
    { chestWinsProgress: 3, maxCompletedLevel: 0, currentCampaignLevel: 1 },
  );
  const { store, storage } = await createStoreWithFullQueue(now, progress, 201);
  const before = store.getState().progress;
  const savesBefore = storage.state.saveProgressCalls.length;

  const summary = store.applyBattleResult(makeStats({ outcome: 'win', level: 1 }));
  const after = store.getState().progress;

  assert.equal(summary.chestReady, true);
  assert.ok(summary.chest);
  assert.equal(summary.chest.baseTier, 'basic');
  assert.equal(after.chestWinsProgress, 0);
  assert.equal(after.pendingChests.length, MAX_PENDING_CHESTS);
  assert.ok(after.pendingChests.every((tier) => tier === 'basic'));

  const basicChestCoins = summary.chest.loot
    .filter((card) => card.kind === 'coins')
    .reduce((sum, card) => sum + card.amount, 0);
  const chestCoins = after.coins - before.coins - summary.coins;
  assert.ok(chestCoins > basicChestCoins, 'редкий сундук тоже открылся и начислил монеты');
  const chests2 = after.meta.dailyMissions.find((mission) => mission.id === 'chests2');
  assert.equal(chests2.progress, 2, 'оба сундука (basic и rare) учтены в миссии');
  assert.equal(
    after.meta.lifetimeStats.totalCoinsEarned,
    before.meta.lifetimeStats.totalCoinsEarned + summary.coins + chestCoins,
  );
  assert.equal(storage.state.saveProgressCalls.length, savesBefore + 1);
});

test('полная очередь: claimDailyBonusChest сразу открывает rare', async () => {
  const now = localDay(2026, 7, 5);
  const progress = makeTodayProgress(now, {
    dailyMissions: [
      { id: 'play2', progress: 2, target: 2, claimed: true },
      { id: 'win2', progress: 2, target: 2, claimed: true },
      { id: 'chests2', progress: 2, target: 2, claimed: true },
    ],
  });
  const { store, storage } = await createStoreWithFullQueue(now, progress, 202);
  const before = store.getState().progress;
  const savesBefore = storage.state.saveProgressCalls.length;

  assert.equal(store.claimDailyBonusChest(), true);
  const after = store.getState().progress;

  assert.equal(after.meta.dailyBonusChestClaimed, true);
  assert.equal(after.pendingChests.length, MAX_PENDING_CHESTS);
  assert.ok(after.pendingChests.every((tier) => tier === 'basic'));
  assert.ok(after.coins > before.coins, 'монеты редкого сундука начислены сразу');
  assert.ok(after.parts >= before.parts + 15, 'шестерёнки редкого сундука начислены сразу');
  assert.equal(
    after.meta.lifetimeStats.totalCoinsEarned,
    before.meta.lifetimeStats.totalCoinsEarned + (after.coins - before.coins),
  );
  assert.equal(storage.state.saveProgressCalls.length, savesBefore + 1);
});

test('полная очередь: claimLoginReward день 6 сразу открывает epic', async () => {
  const now = localDay(2026, 7, 6);
  const progress = makeTodayProgress(now, {
    lastLoginClaimDate: getLocalDateString(localDay(2026, 7, 5)),
    loginStreakDay: 5,
  });
  const { store, storage } = await createStoreWithFullQueue(now, progress, 203);
  const before = store.getState().progress;
  const savesBefore = storage.state.saveProgressCalls.length;

  const result = store.claimLoginReward();
  const after = store.getState().progress;

  assert.equal(result.ok, true);
  assert.equal(result.chestTier, 'epic');
  assert.equal(after.meta.loginStreakDay, 6);
  assert.equal(after.pendingChests.length, MAX_PENDING_CHESTS);
  assert.ok(after.pendingChests.every((tier) => tier === 'basic'));
  assert.ok(after.coins >= before.coins + 700, 'монеты эпического сундука начислены сразу');
  assert.ok(after.parts >= before.parts + 35, 'шестерёнки эпического сундука начислены сразу');
  const chests2 = after.meta.dailyMissions.find((mission) => mission.id === 'chests2');
  assert.equal(chests2.progress, 1, 'сундук дня 6 учитывается в миссии chest_opened');
  assert.equal(
    after.meta.lifetimeStats.totalCoinsEarned,
    before.meta.lifetimeStats.totalCoinsEarned + (after.coins - before.coins),
  );
  assert.equal(storage.state.saveProgressCalls.length, savesBefore + 1);
});

test('полная очередь: claimProgressReward(5) сразу открывает basic', async () => {
  const now = localDay(2026, 7, 7);
  const progress = makeTodayProgress(now, {}, { playerLevel: 20 });
  const { store, storage } = await createStoreWithFullQueue(now, progress, 204);
  const before = store.getState().progress;
  const savesBefore = storage.state.saveProgressCalls.length;

  assert.equal(store.claimProgressReward(5), true);
  const after = store.getState().progress;

  assert.ok(after.claimedProgressLevels.includes(5));
  assert.equal(after.pendingChests.length, MAX_PENDING_CHESTS);
  assert.ok(after.pendingChests.every((tier) => tier === 'basic'));
  assert.ok(after.coins >= before.coins + 100, 'монеты базового сундука начислены сразу');
  assert.ok(
    after.tanks.avanguard.cards >= before.tanks.avanguard.cards + 3,
    'карточки avanguard из сундука начислены сразу',
  );
  const chests2 = after.meta.dailyMissions.find((mission) => mission.id === 'chests2');
  assert.equal(chests2.progress, 1);
  assert.equal(
    after.meta.lifetimeStats.totalCoinsEarned,
    before.meta.lifetimeStats.totalCoinsEarned + (after.coins - before.coins),
  );
  assert.equal(storage.state.saveProgressCalls.length, savesBefore + 1);
});

// ---------------------------------------------------------------------------
// Спринт 4: туториальный первый бой
// ---------------------------------------------------------------------------

test('туториал: новый прогресс не пройден, completeTutorial сохраняет флаг один раз', async () => {
  const { store, storage } = await createReadyStore({ now: 50_000 });
  assert.equal(store.getState().progress.tutorialCompleted, false);
  const savesAtStart = storage.state.saveProgressCalls.length;

  store.completeTutorial();
  assert.equal(store.getState().progress.tutorialCompleted, true);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
  assert.equal(storage.state.saveProgressCalls.at(-1).tutorialCompleted, true);
  assert.equal(storage.state.progress.tutorialCompleted, true);

  // Повторный вызов идемпотентен и не пишет в storage.
  const stateAfter = store.getState();
  store.completeTutorial();
  assert.equal(store.getState(), stateAfter);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
});

test('туториал: prepareBattleRequest({tutorial:true}) — 1 уровень, стартовый танк, бустеры не списаны', async () => {
  const now = localDay(2026, 5, 1);
  const progress = makeTodayProgress(
    now,
    {
      boostersInventory: { armor_plate: 1, super_charge: 1 },
      equippedBoosters: ['armor_plate', 'super_charge'],
    },
    {
      currentCampaignLevel: 7,
      selectedTankId: 'cryo',
      selectedWeaponId: 'ice_shell',
      tutorialCompleted: false,
    },
  );
  progress.tanks.cryo = { ...progress.tanks.cryo, unlocked: true };
  const { store, storage } = await createReadyStore({
    storageOptions: { progress },
    now,
    rng: seededRng(81),
  });
  const savesAtStart = storage.state.saveProgressCalls.length;
  const before = store.getState().progress;

  const request = store.prepareBattleRequest({ tutorial: true });
  assert.ok(request);
  assert.equal(request.tutorial, true);
  assert.equal(request.campaignLevel, 1);
  assert.equal(request.tankId, 'avanguard');
  assert.equal(request.weaponId, 'bazooka');
  assert.deepEqual(request.activeBoosterIds, []);
  assert.ok(request.progressSnapshot);
  assert.equal(request.progressSnapshot.selectedTankId, 'avanguard');
  assert.equal(request.progressSnapshot.selectedWeaponId, 'bazooka');
  assert.equal(request.progressSnapshot.currentCampaignLevel, 1);
  assert.deepEqual(request.progressSnapshot.meta.equippedBoosters, []);

  // Реальный прогресс и бустеры не тронуты, лишних сохранений нет.
  assert.equal(store.getState().progress, before);
  assert.deepEqual(store.getState().progress.meta.equippedBoosters, [
    'armor_plate',
    'super_charge',
  ]);
  assert.equal(store.getState().progress.meta.boostersInventory.armor_plate, 1);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart);

  // Обычный запрос (без опции) ведёт себя по-старому.
  const normal = store.prepareBattleRequest();
  assert.ok(normal);
  assert.equal(normal.tutorial, undefined);
  assert.equal(normal.campaignLevel, 7);
  assert.equal(normal.tankId, 'cryo');
  assert.equal(normal.weaponId, 'ice_shell');
});

test('туториал: resetProgress снова даёт tutorialCompleted=false', async () => {
  const { store } = await createReadyStore({ now: 51_000 });
  store.completeTutorial();
  assert.equal(store.getState().progress.tutorialCompleted, true);

  await store.resetProgress();
  assert.equal(store.getState().progress.tutorialCompleted, false);
});

test('промо: markPromoSeen сохраняет флаг один раз и не трогает туториал', async () => {
  const { store, storage } = await createReadyStore({ now: 52_000 });
  assert.equal(store.getState().progress.promoSeen, false);
  assert.equal(store.getState().progress.tutorialCompleted, false);
  const savesAtStart = storage.state.saveProgressCalls.length;

  store.markPromoSeen();
  assert.equal(store.getState().progress.promoSeen, true);
  assert.equal(store.getState().progress.tutorialCompleted, false);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
  assert.equal(storage.state.saveProgressCalls.at(-1).promoSeen, true);

  const stateAfter = store.getState();
  store.markPromoSeen();
  assert.equal(store.getState(), stateAfter);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
});

test('промо: resetProgress снова даёт promoSeen=false', async () => {
  const { store } = await createReadyStore({ now: 53_000 });
  store.markPromoSeen();
  assert.equal(store.getState().progress.promoSeen, true);

  await store.resetProgress();
  assert.equal(store.getState().progress.promoSeen, false);
});

test('избранное: markFavoritePrompted сохраняет флаг один раз, resetProgress сбрасывает', async () => {
  const { store, storage } = await createReadyStore({ now: 54_000 });
  assert.equal(store.getState().progress.favoritePrompted, false);
  const savesAtStart = storage.state.saveProgressCalls.length;

  store.markFavoritePrompted();
  assert.equal(store.getState().progress.favoritePrompted, true);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);
  assert.equal(storage.state.saveProgressCalls.at(-1).favoritePrompted, true);

  const stateAfter = store.getState();
  store.markFavoritePrompted();
  assert.equal(store.getState(), stateAfter);
  assert.equal(storage.state.saveProgressCalls.length, savesAtStart + 1);

  await store.resetProgress();
  assert.equal(store.getState().progress.favoritePrompted, false);
});
