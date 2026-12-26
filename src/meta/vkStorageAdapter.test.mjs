// Unit-тесты шардированного VK Storage адаптера (node:test, без DOM/VK SDK).
// Запуск: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LEGACY_KEYS,
  VK_SAVE_DEBOUNCE_MS,
  VK_SHARD_LIMIT_BYTES,
  VK_STORAGE_KEYS,
  VkStorageAdapter,
  getVkStorageAdapter,
} from './vkStorageAdapter.ts';
import {
  LEGACY_SETTINGS_KEY,
  STORAGE_LIMIT_BYTES,
  STORAGE_VERSION,
  encodeProgressForStorage,
  normalizeProgress,
  normalizeSettings,
  parseProgress,
  parseSettings,
  serializeProgress,
  serializeSettings,
  utf8ByteLength,
} from './storage/serialization.ts';
import {
  ACHIEVEMENT_IDS,
  ACHIEVEMENT_TIER_IDS,
  AVATAR_IDS,
  BOOSTER_IDS,
  CAPTAIN_IDS,
  SKILL_IDS,
  TANK_IDS,
  WEAPON_IDS_BY_TANK,
} from './types.ts';
import {
  AD_CHEST_DAILY_LIMIT,
  MAX_PENDING_CHESTS,
  PITY_THRESHOLD,
  SKIN_IDS,
} from './lootConfig.ts';
import {
  DEFAULT_SETTINGS,
  createDefaultProgress,
  createDefaultSettings,
} from './defaults.ts';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PROGRESS_SHARD_KEYS = [
  VK_STORAGE_KEYS.core,
  VK_STORAGE_KEYS.units,
  VK_STORAGE_KEYS.meta,
];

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

function createBridgeMock(options = {}) {
  const { storage = {}, setDelayMs = 0, getDelayMs = 0, onGet = null, onSet = null } = options;
  let failGet = options.failGet ?? false;
  let failSet = options.failSet ?? false;
  const calls = [];
  let activeSets = 0;
  let maxConcurrentSets = 0;
  return {
    calls,
    storage,
    maxConcurrentSets: () => maxConcurrentSets,
    setFailGet(value) {
      failGet = value;
    },
    setFailSet(value) {
      failSet = value;
    },
    async send(method, params) {
      calls.push({ method, params });
      if (method === 'VKWebAppStorageGet') {
        if (getDelayMs > 0) await sleep(getDelayMs);
        if (onGet) onGet(params);
        if (failGet) throw new Error('VKWebAppStorageGet failed');
        const keys = Array.isArray(params?.keys) ? params.keys : [];
        return { keys: keys.map((key) => ({ key, value: storage[key] ?? '' })) };
      }
      if (method === 'VKWebAppStorageSet') {
        activeSets += 1;
        maxConcurrentSets = Math.max(maxConcurrentSets, activeSets);
        try {
          if (setDelayMs > 0) await sleep(setDelayMs);
          const shouldFail =
            failSet === true ||
            (failSet instanceof Set && failSet.has(params?.key)) ||
            (typeof failSet === 'function' && failSet(params?.key, params?.value));
          if (shouldFail) throw new Error(`VKWebAppStorageSet failed for ${params?.key}`);
          storage[params.key] = params.value;
          if (onSet) onSet(params);
          return { result: true };
        } finally {
          activeSets -= 1;
        }
      }
      return {};
    },
  };
}

function setCalls(bridge) {
  return bridge.calls.filter((call) => call.method === 'VKWebAppStorageSet');
}

function getCalls(bridge) {
  return bridge.calls.filter((call) => call.method === 'VKWebAppStorageGet');
}

function captureConsole() {
  const originalWarn = console.warn;
  const originalError = console.error;
  const warns = [];
  const errors = [];
  console.warn = (...args) => {
    warns.push(args.map((arg) => String(arg)).join(' '));
  };
  console.error = (...args) => {
    errors.push(
      args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(' '),
    );
  };
  return {
    warns,
    errors,
    restore() {
      console.warn = originalWarn;
      console.error = originalError;
    },
  };
}

function createFakeTarget() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener(type, listener) {
      const list = listeners.get(type) ?? [];
      const index = list.indexOf(listener);
      if (index >= 0) list.splice(index, 1);
    },
    dispatch(type) {
      const list = listeners.get(type) ?? [];
      for (const listener of [...list]) listener({ type });
    },
  };
}

async function withGlobal(name, value, fn) {
  const hadOwn = Object.prototype.hasOwnProperty.call(globalThis, name);
  const descriptor = hadOwn ? Object.getOwnPropertyDescriptor(globalThis, name) : undefined;
  Object.defineProperty(globalThis, name, {
    value,
    configurable: true,
    writable: true,
    enumerable: true,
  });
  try {
    return await fn();
  } finally {
    if (hadOwn && descriptor) {
      Object.defineProperty(globalThis, name, descriptor);
    } else {
      delete globalThis[name];
    }
  }
}

function createMaxValidProgress() {
  const progress = createDefaultProgress();
  progress.playerName = 'Командир Танковый';
  progress.unlockedAvatars = [...AVATAR_IDS];
  progress.selectedAvatarId = AVATAR_IDS[AVATAR_IDS.length - 1];
  progress.playerLevel = 99;
  progress.playerXp = 99999999;
  progress.claimedProgressLevels = Array.from({ length: 30 }, (_, index) => index + 1);
  progress.coins = 999999999;
  progress.parts = 999999999;
  progress.gems = 999999999;
  progress.currentCampaignLevel = 30;
  progress.maxCompletedLevel = 30;
  progress.winStreak = 99;
  progress.bestWinStreak = 99;
  progress.chestWinsProgress = 4;
  progress.pendingChests = Array.from({ length: MAX_PENDING_CHESTS }, () => 'legendary');
  progress.unlockedSkins = Object.fromEntries(TANK_IDS.map((id) => [id, [...SKIN_IDS]]));
  progress.selectedSkins = Object.fromEntries(TANK_IDS.map((id) => [id, 'golden']));
  progress.adChestsClaimedToday = AD_CHEST_DAILY_LIMIT;
  progress.adChestDate = '2026-12-22';
  progress.pityCounter = PITY_THRESHOLD;
  progress.selectedTankId = 'groza';
  progress.selectedWeaponId = 'barrage';
  progress.tutorialCompleted = true;
  progress.promoSeen = true;
  progress.favoritePrompted = true;
  for (const tankId of TANK_IDS) {
    const tank = progress.tanks[tankId];
    tank.unlocked = true;
    tank.level = 20;
    tank.stars = 5;
    tank.cards = 9999;
    for (const weaponId of WEAPON_IDS_BY_TANK[tankId]) {
      tank.weaponLevels[weaponId] = 5;
    }
  }
  for (const achievementId of ACHIEVEMENT_IDS) {
    progress.achievements[achievementId] = { progress: 999999, claimed: true };
  }
  for (let level = 1; level <= 30; level += 1) {
    progress.records[`level_${level}`] = 999999;
  }
  progress.shop = {
    refreshAt: 9999999999999,
    battlesSinceRefresh: 3,
    cards: [
      {
        id: 'shop_tank_cards_cryo_1',
        kind: 'tank_cards',
        tankId: 'cryo',
        amount: 99,
        price: 999999,
        purchased: false,
      },
      {
        id: 'shop_weapon_cards_avanguard_laser_2',
        kind: 'weapon_cards',
        tankId: 'avanguard',
        weaponId: 'laser',
        amount: 99,
        price: 999999,
        purchased: true,
      },
      {
        id: 'shop_tank_cards_titan_3',
        kind: 'tank_cards',
        tankId: 'titan',
        amount: 99,
        price: 999999,
        purchased: false,
      },
    ],
  };
  const meta = progress.meta;
  meta.dailyDate = '2026-12-22';
  meta.dailyMissions = [
    { id: 'play2', progress: 2, target: 2, claimed: true },
    { id: 'dmg800', progress: 800, target: 800, claimed: true },
    { id: 'oneshot180', progress: 180, target: 180, claimed: true },
  ];
  meta.dailyRerollUsed = true;
  meta.dailyBonusChestClaimed = true;
  meta.loginStreakDay = 7;
  meta.lastLoginClaimDate = '2026-12-22';
  meta.boostersInventory = Object.fromEntries(BOOSTER_IDS.map((id) => [id, 99]));
  meta.equippedBoosters = [...BOOSTER_IDS].slice(0, 3);
  meta.skills = Object.fromEntries(SKILL_IDS.map((id) => [id, 5]));
  meta.unlockedCaptains = [...CAPTAIN_IDS];
  meta.activeCaptainId = CAPTAIN_IDS[CAPTAIN_IDS.length - 1];
  meta.trophies = 999999;
  meta.leagueIndex = 5;
  meta.lifetimeStats = {
    wins: 999999,
    maxWinStreak: 999999,
    acidKills: 999999,
    directHits: 999999,
    barrelsDestroyed: 999999,
    cratesCollected: 999999,
    totalCoinsEarned: 999999,
    clutchWins: 999999,
    tanksBought: 999999,
    weaponUpgrades: 999999,
  };
  meta.achievementTiers = Object.fromEntries(ACHIEVEMENT_TIER_IDS.map((id) => [id, 3]));
  return progress;
}

/** Делит закодированный прогресс на поля шардов (как адаптер). */
function splitEncoded(progress) {
  const encoded = encodeProgressForStorage(normalizeProgress(progress));
  const units = {};
  for (const key of ['tanks', 'unlockedSkins', 'selectedSkins']) {
    if (Object.hasOwn(encoded, key)) units[key] = encoded[key];
  }
  const meta = {};
  for (const key of ['achievements', 'meta']) {
    if (Object.hasOwn(encoded, key)) meta[key] = encoded[key];
  }
  const core = {};
  for (const key of Object.keys(encoded)) {
    if (key in units || key in meta) continue;
    if (key === 'achievements' || key === 'meta') continue;
    core[key] = encoded[key];
  }
  return { core, units, meta };
}

function shardRaw(fields, updatedAt, truncated = false) {
  return JSON.stringify({
    ...fields,
    version: STORAGE_VERSION,
    updatedAt,
    ...(truncated ? { truncated: true } : {}),
  });
}

function parseJson(raw) {
  return JSON.parse(raw);
}

function stripEnvelope(raw) {
  const parsed = parseJson(raw);
  delete parsed.version;
  delete parsed.updatedAt;
  return parsed;
}

test('константы контракта: ключи шардов, лимит 4000 и debounce 1000 мс', () => {
  assert.deepEqual(VK_STORAGE_KEYS, {
    core: 'tt_core_v1',
    units: 'tt_units_v1',
    meta: 'tt_meta_v1',
    settings: 'tt_settings_v1',
  });
  assert.deepEqual(LEGACY_KEYS, {
    settings: 'game_settings',
    progress: 'game_progress',
  });
  assert.equal(VK_SHARD_LIMIT_BYTES, 4000);
  assert.equal(VK_SAVE_DEBOUNCE_MS, 1000);
  assert.ok(VK_SAVE_DEBOUNCE_MS >= 800 && VK_SAVE_DEBOUNCE_MS <= 1500);
  assert.ok(VK_SHARD_LIMIT_BYTES < STORAGE_LIMIT_BYTES);
  assert.equal(typeof getVkStorageAdapter, 'function');
  assert.equal(getVkStorageAdapter(), getVkStorageAdapter());
});

test('VK init: ожидание платформы до StorageGet, один запрос 6 ключей, init идемпотентен', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  let waited = false;
  let waitCalls = 0;
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => {
      await sleep(5);
      waitCalls += 1;
      waited = true;
    },
    now: () => 100,
    debounceMs: 5,
  });
  bridge.calls.length = 0;
  const originalSend = bridge.send.bind(bridge);
  bridge.send = async (method, params) => {
    if (method === 'VKWebAppStorageGet') assert.equal(waited, true);
    return originalSend(method, params);
  };

  await Promise.all([adapter.init(), adapter.init()]);
  await adapter.init();
  assert.equal(waitCalls, 1);
  assert.equal(getCalls(bridge).length, 1);
  assert.deepEqual(getCalls(bridge)[0].params.keys, [
    'tt_core_v1',
    'tt_units_v1',
    'tt_meta_v1',
    'tt_settings_v1',
    'game_progress',
    'game_settings',
  ]);
  assert.equal(bridge.calls.filter((call) => call.method === 'VKWebAppInit').length, 0);
  assert.equal(setCalls(bridge).length, 0);
});

test('round-trip дефолтного прогресса и настроек: 3 шарда + settings, без legacy-ключей', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  await adapter.init();

  await adapter.saveProgress(createDefaultProgress());
  // localStorage обновляется сразу до VK-отправки.
  for (const key of PROGRESS_SHARD_KEYS) assert.ok(local.getItem(key) !== null);
  assert.equal(setCalls(bridge).length, 0);

  await adapter.flush();
  const sentKeys = setCalls(bridge).map((call) => call.params.key).sort();
  assert.deepEqual(sentKeys, [...PROGRESS_SHARD_KEYS].sort());
  assert.equal(bridge.storage[VK_STORAGE_KEYS.settings], undefined);

  for (const key of PROGRESS_SHARD_KEYS) {
    const raw = bridge.storage[key];
    assert.equal(raw, local.getItem(key));
    const parsed = parseJson(raw);
    assert.equal(parsed.version, STORAGE_VERSION);
    assert.equal(parsed.updatedAt, 1000);
    assert.ok(utf8ByteLength(raw) <= VK_SHARD_LIMIT_BYTES);
  }
  const core = parseJson(bridge.storage[VK_STORAGE_KEYS.core]);
  assert.equal(Object.hasOwn(core, 'favoritePrompted'), false);
  assert.deepEqual(await adapter.loadProgress(), createDefaultProgress());

  const settings = {
    ...DEFAULT_SETTINGS,
    musicVolume: 0.25,
    sfxVolume: 0.4,
    soundMuted: true,
    language: 'en',
    vibration: false,
    shake: false,
  };
  await adapter.saveSettings(settings);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.settings)).musicVolume, 0.25);
  await adapter.flush();
  assert.equal(setCalls(bridge).length, 4);
  assert.equal(setCalls(bridge).at(-1).params.key, VK_STORAGE_KEYS.settings);
  const rawSettings = bridge.storage[VK_STORAGE_KEYS.settings];
  assert.ok(utf8ByteLength(rawSettings) <= VK_SHARD_LIMIT_BYTES);
  assert.equal(parseJson(rawSettings).version, STORAGE_VERSION);
  assert.equal(parseJson(rawSettings).updatedAt, 1001);
  assert.deepEqual(await adapter.loadSettings(), normalizeSettings(settings));

  for (const legacyKey of ['game_settings', 'game_progress']) {
    assert.equal(local.getItem(legacyKey), null);
    assert.equal(bridge.storage[legacyKey], undefined);
  }
});

test('максимальное валидное состояние: каждый шард < 4000, round-trip без потерь и без обрезки', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1700000000000,
    debounceMs: 10,
  });
  const maxState = createMaxValidProgress();
  const totalBefore = utf8ByteLength(serializeProgress(maxState, 1700000000000));
  assert.ok(totalBefore < STORAGE_LIMIT_BYTES);

  const capture = captureConsole();
  try {
    await adapter.init();
    await adapter.saveProgress(maxState);
    await adapter.flush();
    await adapter.saveSettings({
      ...DEFAULT_SETTINGS,
      musicVolume: 0.15,
      sfxVolume: 0.35,
      soundMuted: true,
      language: 'en',
    });
    await adapter.flush();
  } finally {
    capture.restore();
  }
  assert.deepEqual(capture.warns, []);
  assert.deepEqual(capture.errors, []);

  const sizes = [];
  for (const key of PROGRESS_SHARD_KEYS) {
    const raw = bridge.storage[key];
    const bytes = utf8ByteLength(raw);
    sizes.push(bytes);
    assert.ok(bytes <= VK_SHARD_LIMIT_BYTES, `${key}: ${bytes} > ${VK_SHARD_LIMIT_BYTES}`);
    assert.ok(bytes < STORAGE_LIMIT_BYTES, `${key}: ${bytes} >= ${STORAGE_LIMIT_BYTES}`);
    assert.equal(local.getItem(key), raw);
  }
  assert.ok(sizes.reduce((sum, value) => sum + value, 0) < STORAGE_LIMIT_BYTES * 2);

  const core = parseJson(bridge.storage[VK_STORAGE_KEYS.core]);
  const units = parseJson(bridge.storage[VK_STORAGE_KEYS.units]);
  const meta = parseJson(bridge.storage[VK_STORAGE_KEYS.meta]);

  // core: валюты/уровень/кампания/очередь сундуков/пити/рекорды/магазин и т.п.
  assert.equal(core.coins, 999999999);
  assert.equal(core.playerLevel, 99);
  assert.equal(core.currentCampaignLevel, 30);
  assert.equal(core.pendingChests, 'l'.repeat(MAX_PENDING_CHESTS));
  assert.equal(core.pityCounter, PITY_THRESHOLD);
  assert.equal(core.adChestsClaimedToday, AD_CHEST_DAILY_LIMIT);
  assert.equal(core.favoritePrompted, true);
  assert.equal(Object.keys(core.records).length, 30);
  assert.equal(core.claimedProgressLevels.length, 30);
  assert.equal(core.shop.cards.length, 3);
  for (const forbidden of [
    'tanks',
    'unlockedSkins',
    'selectedSkins',
    'achievements',
    'meta',
  ]) {
    assert.equal(Object.hasOwn(core, forbidden), false, `core не должен содержать ${forbidden}`);
  }

  // units: танки, звёзды, карточки, уровни оружия, скины.
  assert.equal(Object.hasOwn(units, 'tanks'), true);
  assert.equal(Object.hasOwn(units, 'unlockedSkins'), true);
  assert.equal(Object.hasOwn(units, 'selectedSkins'), true);
  assert.equal(Object.hasOwn(units, 'coins'), false);
  assert.equal(Object.hasOwn(units, 'achievements'), false);
  assert.equal(units.tanks.groza.cards, 9999);
  assert.equal(units.tanks.groza.stars, 5);
  assert.equal(units.tanks.groza.weaponLevels.barrage, 5);
  assert.equal(units.unlockedSkins.groza, 7);
  assert.equal(units.selectedSkins.groza, 3);

  // meta: ачивки, миссии, календарь, бустеры, навыки, капитаны, лиги.
  assert.equal(Object.hasOwn(meta, 'achievements'), true);
  assert.equal(Object.hasOwn(meta, 'meta'), true);
  assert.equal(Object.hasOwn(meta, 'coins'), false);
  assert.equal(Object.hasOwn(meta, 'tanks'), false);
  assert.equal(meta.meta.loginStreakDay, 7);
  assert.equal(meta.meta.trophies, 999999);
  assert.equal(meta.meta.leagueIndex, 5);
  assert.equal(meta.achievements[ACHIEVEMENT_IDS[0]].claimed, true);

  const combined = {
    ...stripEnvelope(bridge.storage[VK_STORAGE_KEYS.core]),
    ...stripEnvelope(bridge.storage[VK_STORAGE_KEYS.units]),
    ...stripEnvelope(bridge.storage[VK_STORAGE_KEYS.meta]),
  };
  assert.deepEqual(normalizeProgress(combined), maxState);
  assert.deepEqual(await adapter.loadProgress(), maxState);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.settings]).language, 'en');
});

test('изменение только core не перезаписывает units/meta и их updatedAt', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 5000,
    debounceMs: 10,
  });
  await adapter.init();
  const base = createDefaultProgress();
  await adapter.saveProgress(base);
  await adapter.flush();

  const unitsBefore = local.getItem(VK_STORAGE_KEYS.units);
  const metaBefore = local.getItem(VK_STORAGE_KEYS.meta);
  const coreBefore = parseJson(local.getItem(VK_STORAGE_KEYS.core));
  bridge.calls.length = 0;

  // Меняем только валюту (core). Фиксированный now: updatedAt должен вырасти на 1.
  const withCoins = { ...base, coins: 321 };
  await adapter.saveProgress(withCoins);
  assert.equal(setCalls(bridge).length, 0, 'до flush VK не вызывается');
  await adapter.flush();

  assert.deepEqual(setCalls(bridge).map((call) => call.params.key), [VK_STORAGE_KEYS.core]);
  assert.equal(local.getItem(VK_STORAGE_KEYS.units), unitsBefore);
  assert.equal(local.getItem(VK_STORAGE_KEYS.meta), metaBefore);
  const coreAfter = parseJson(local.getItem(VK_STORAGE_KEYS.core));
  assert.equal(coreAfter.coins, 321);
  assert.equal(coreAfter.updatedAt, coreBefore.updatedAt + 1);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.units)).updatedAt, 5000);

  // Меняем только units (карточки танка) — уходит только units.
  bridge.calls.length = 0;
  const withCards = normalizeProgress({
    ...withCoins,
    tanks: {
      ...withCoins.tanks,
      avanguard: { ...withCoins.tanks.avanguard, cards: 4 },
    },
  });
  await adapter.saveProgress(withCards);
  await adapter.flush();
  assert.deepEqual(setCalls(bridge).map((call) => call.params.key), [VK_STORAGE_KEYS.units]);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.core)).updatedAt, coreAfter.updatedAt);

  // Меняем только meta (трофеи) — уходит только meta.
  bridge.calls.length = 0;
  const withTrophies = normalizeProgress({
    ...withCards,
    meta: { ...withCards.meta, trophies: 42 },
  });
  await adapter.saveProgress(withTrophies);
  await adapter.flush();
  assert.deepEqual(setCalls(bridge).map((call) => call.params.key), [VK_STORAGE_KEYS.meta]);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.meta)).meta.trophies, 42);

  // Тот же прогресс повторно — ничего не пишется и не отправляется.
  bridge.calls.length = 0;
  const coreRawBefore = local.getItem(VK_STORAGE_KEYS.core);
  await adapter.saveProgress(withTrophies);
  await adapter.flush();
  assert.equal(setCalls(bridge).length, 0);
  assert.equal(local.getItem(VK_STORAGE_KEYS.core), coreRawBefore);
});

test('debounce: серия сохранений даёт одну VK-отправку изменённого шарда с последним значением', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 100,
    debounceMs: 30,
  });
  await adapter.init();
  const base = createDefaultProgress();
  await adapter.saveProgress(base);
  await adapter.flush();
  bridge.calls.length = 0;

  await adapter.saveProgress({ ...base, coins: 1 });
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.core)).coins, 1);
  await adapter.saveProgress({ ...base, coins: 2 });
  await adapter.saveProgress({ ...base, coins: 3 });
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.core)).coins, 3);
  assert.equal(setCalls(bridge).length, 0);

  await sleep(70);
  const sets = setCalls(bridge);
  assert.equal(sets.length, 1);
  assert.equal(sets[0].params.key, VK_STORAGE_KEYS.core);
  assert.equal(parseJson(sets[0].params.value).coins, 3);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.core]).coins, 3);
});

test('flush: немедленно отправляет dirty-ключи последовательно и ждёт завершения очереди', async () => {
  const bridge = createBridgeMock({ setDelayMs: 15 });
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 200,
    debounceMs: 600000,
  });
  await adapter.init();
  const progress = { ...createDefaultProgress(), coins: 777 };
  await adapter.saveProgress(progress);

  const startedAt = Date.now();
  await adapter.flush();
  assert.equal(setCalls(bridge).length, 3);
  assert.equal(bridge.maxConcurrentSets(), 1);
  assert.ok(Date.now() - startedAt >= 40, 'flush должен дождаться последовательных VK-запросов');
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.core]).coins, 777);

  // Повторный flush без изменений ничего не отправляет.
  bridge.calls.length = 0;
  await adapter.flush();
  assert.equal(setCalls(bridge).length, 0);
});

test('ошибка VKWebAppStorageSet не роняет игру, данные остаются в localStorage и повторяются при flush', async () => {
  const bridge = createBridgeMock({ failSet: true });
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 300,
    debounceMs: 10,
  });
  await adapter.init();
  const progress = { ...createDefaultProgress(), coins: 55 };

  const capture = captureConsole();
  try {
    await adapter.saveProgress(progress);
    await adapter.flush();
  } finally {
    capture.restore();
  }
  assert.match(capture.errors.join('\n'), /VKWebAppStorageSet failed/);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.core)).coins, 55);
  assert.equal(bridge.storage[VK_STORAGE_KEYS.core], undefined);
  assert.equal(setCalls(bridge).length, 3);

  // VK восстановился: следующий flush повторяет недоставленные dirty-ключи.
  bridge.calls.length = 0;
  bridge.setFailSet(false);
  await adapter.flush();
  assert.equal(setCalls(bridge).length, 3);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.core]).coins, 55);
  assert.deepEqual(await adapter.loadProgress(), normalizeProgress(progress));
});

test('мердж по updatedAt: VK свежее / local свежее / смешанные шарды / tie → VK', async () => {
  const base = createDefaultProgress();
  const coreVk = splitEncoded({ ...base, coins: 100 }).core;
  const coreLocal = splitEncoded({ ...base, coins: 50 }).core;
  const unitsVk = splitEncoded(normalizeProgress({
    ...base,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, cards: 1 } },
  })).units;
  const unitsLocal = splitEncoded(normalizeProgress({
    ...base,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, cards: 9 } },
  })).units;
  const metaVk = splitEncoded(normalizeProgress({
    ...base,
    meta: { ...base.meta, trophies: 77 },
  })).meta;
  const metaLocal = splitEncoded(normalizeProgress({
    ...base,
    meta: { ...base.meta, trophies: 33 },
  })).meta;

  const bridge = createBridgeMock({
    storage: {
      [VK_STORAGE_KEYS.core]: shardRaw(coreVk, 200),
      [VK_STORAGE_KEYS.units]: shardRaw(unitsVk, 150),
      [VK_STORAGE_KEYS.meta]: shardRaw(metaVk, 200),
    },
  });
  const local = createMemoryLocal({
    [VK_STORAGE_KEYS.core]: shardRaw(coreLocal, 100),
    [VK_STORAGE_KEYS.units]: shardRaw(unitsLocal, 300),
    [VK_STORAGE_KEYS.meta]: shardRaw(metaLocal, 200),
  });
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  await adapter.init();
  const loaded = await adapter.loadProgress();
  assert.equal(loaded.coins, 100, 'core из VK (200 > 100)');
  assert.equal(loaded.tanks.avanguard.cards, 9, 'units из local (300 > 150)');
  assert.equal(loaded.meta.trophies, 77, 'meta tie 200 → VK');

  // local-версии, проигравшие VK, сразу заменяются в localStorage.
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.core)).coins, 100);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.meta)).meta.trophies, 77);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.units)).tanks.avanguard.cards, 9);

  bridge.calls.length = 0;
  await adapter.flush();
  assert.deepEqual(setCalls(bridge).map((call) => call.params.key), [VK_STORAGE_KEYS.units]);
  assert.equal(
    parseJson(bridge.storage[VK_STORAGE_KEYS.units]).tanks.avanguard.cards,
    9,
  );
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.core]).coins, 100);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.meta]).meta.trophies, 77);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.units]).updatedAt, 300);
});

test('битый JSON игнорируется: валидный источник выбирается, local-версия отправляется в VK', async () => {
  const base = createDefaultProgress();
  const coreVk = splitEncoded({ ...base, coins: 321 }).core;
  const unitsLocal = splitEncoded(normalizeProgress({
    ...base,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, cards: 5 } },
  })).units;

  const bridge = createBridgeMock({
    storage: {
      [VK_STORAGE_KEYS.core]: shardRaw(coreVk, 200),
      [VK_STORAGE_KEYS.units]: '{сломано',
    },
  });
  const local = createMemoryLocal({
    [VK_STORAGE_KEYS.core]: 'не json',
    [VK_STORAGE_KEYS.units]: shardRaw(unitsLocal, 300),
  });
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  await adapter.init();
  const loaded = await adapter.loadProgress();
  assert.equal(loaded.coins, 321);
  assert.equal(loaded.tanks.avanguard.cards, 5);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.core)).coins, 321);

  bridge.calls.length = 0;
  await adapter.flush();
  assert.deepEqual(setCalls(bridge).map((call) => call.params.key), [VK_STORAGE_KEYS.units]);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.units]).tanks.avanguard.cards, 5);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.units]).updatedAt, 300);
});

test('миграция legacy game_progress: свежайший VK раскладывается на 3 шарда, старые ключи не удаляются', async () => {
  const legacy = createDefaultProgress();
  legacy.coins = 4321;
  legacy.tanks.avanguard.level = 6;
  legacy.meta.trophies = 77;
  legacy.pendingChests = ['rare', 'legendary'];
  legacy.unlockedSkins.avanguard = ['default', 'camo'];
  legacy.selectedSkins.avanguard = 'camo';
  legacy.favoritePrompted = true;

  const localLegacy = createDefaultProgress();
  localLegacy.coins = 111;
  const vkLegacyRaw = serializeProgress(legacy, 500);
  const localLegacyRaw = serializeProgress(localLegacy, 400);

  const bridge = createBridgeMock({
    storage: { [LEGACY_KEYS.progress]: vkLegacyRaw },
  });
  const local = createMemoryLocal({ [LEGACY_KEYS.progress]: localLegacyRaw });
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 100,
    debounceMs: 10,
  });
  await adapter.init();

  assert.deepEqual(await adapter.loadProgress(), normalizeProgress(legacy));
  for (const key of PROGRESS_SHARD_KEYS) {
    const parsed = parseJson(local.getItem(key));
    assert.equal(parsed.updatedAt, 500);
    assert.equal(parsed.version, STORAGE_VERSION);
  }

  bridge.calls.length = 0;
  await adapter.flush();
  const sentKeys = setCalls(bridge).map((call) => call.params.key).sort();
  assert.deepEqual(sentKeys, [...PROGRESS_SHARD_KEYS].sort());
  for (const key of PROGRESS_SHARD_KEYS) {
    assert.ok(typeof bridge.storage[key] === 'string');
    assert.equal(parseJson(bridge.storage[key]).updatedAt, 500);
  }
  // Старые ключи остаются нетронутыми и не удаляются.
  assert.equal(bridge.storage[LEGACY_KEYS.progress], vkLegacyRaw);
  assert.equal(local.getItem(LEGACY_KEYS.progress), localLegacyRaw);
});

test('legacy game_progress перекрывает только шарды, где он строго свежее (per-shard merge)', async () => {
  const base = createDefaultProgress();
  const coreVk = splitEncoded({ ...base, coins: 100 }).core;
  const unitsVk = splitEncoded(normalizeProgress({
    ...base,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, cards: 9 } },
  })).units;
  const metaVk = splitEncoded(base).meta;

  const legacy = createDefaultProgress();
  legacy.coins = 200;
  legacy.tanks.avanguard.cards = 2;
  legacy.meta.trophies = 55;

  const bridge = createBridgeMock({
    storage: {
      [VK_STORAGE_KEYS.core]: shardRaw(coreVk, 100),
      [VK_STORAGE_KEYS.units]: shardRaw(unitsVk, 300),
      [VK_STORAGE_KEYS.meta]: shardRaw(metaVk, 100),
    },
  });
  const local = createMemoryLocal({
    [LEGACY_KEYS.progress]: serializeProgress(legacy, 200),
  });
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 100,
    debounceMs: 10,
  });
  await adapter.init();
  const loaded = await adapter.loadProgress();
  assert.equal(loaded.coins, 200, 'core: legacy 200 > 100');
  assert.equal(loaded.tanks.avanguard.cards, 9, 'units: новый шард 300 > legacy 200');
  assert.equal(loaded.meta.trophies, 55, 'meta: legacy 200 > 100');

  bridge.calls.length = 0;
  await adapter.flush();
  const sentKeys = setCalls(bridge).map((call) => call.params.key).sort();
  assert.deepEqual(sentKeys, [VK_STORAGE_KEYS.core, VK_STORAGE_KEYS.meta].sort());
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.core]).updatedAt, 200);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.core]).coins, 200);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.meta]).updatedAt, 200);
  // units в VK остался прежним (ts 300).
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.units]).updatedAt, 300);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.units]).tanks.avanguard.cards, 9);
  assert.equal(local.getItem(LEGACY_KEYS.progress), serializeProgress(legacy, 200));
});

test('миграция настроек: game_settings VK свежее local и старого toptanks.settings.v1', async () => {
  const vkSettings = {
    ...DEFAULT_SETTINGS,
    musicVolume: 0.33,
    sfxVolume: 0.44,
    language: 'en',
  };
  const localSettings = { ...DEFAULT_SETTINGS, musicVolume: 0.11 };
  const oldSettingsRaw = JSON.stringify({ music: false, sound: false, shake: false });
  const bridge = createBridgeMock({
    storage: { [LEGACY_KEYS.settings]: serializeSettings(vkSettings, 500) },
  });
  const local = createMemoryLocal({
    [LEGACY_KEYS.settings]: serializeSettings(localSettings, 400),
    [LEGACY_SETTINGS_KEY]: oldSettingsRaw,
  });
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 100,
    debounceMs: 10,
  });
  await adapter.init();
  assert.deepEqual(await adapter.loadSettings(), normalizeSettings(vkSettings));

  const localNew = parseJson(local.getItem(VK_STORAGE_KEYS.settings));
  assert.equal(localNew.version, STORAGE_VERSION);
  assert.equal(localNew.updatedAt, 500);
  assert.equal(localNew.musicVolume, 0.33);

  bridge.calls.length = 0;
  await adapter.flush();
  assert.deepEqual(
    setCalls(bridge).map((call) => call.params.key),
    [VK_STORAGE_KEYS.settings],
  );
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.settings]).musicVolume, 0.33);
  // Старые ключи настроек не удаляются.
  assert.equal(
    bridge.storage[LEGACY_KEYS.settings],
    serializeSettings(vkSettings, 500),
  );
  assert.equal(
    local.getItem(LEGACY_KEYS.settings),
    serializeSettings(localSettings, 400),
  );
  assert.equal(local.getItem(LEGACY_SETTINGS_KEY), oldSettingsRaw);
});

test('настройки: новый шард tt_settings_v1 сливается по updatedAt (VK/local, tie → VK)', async () => {
  const vkRaw = serializeSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.2 }, 500);
  const localRaw = serializeSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.5 }, 100);
  const bridge = createBridgeMock({ storage: { [VK_STORAGE_KEYS.settings]: vkRaw } });
  const local = createMemoryLocal({ [VK_STORAGE_KEYS.settings]: localRaw });
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  await adapter.init();
  assert.equal((await adapter.loadSettings()).musicVolume, 0.2);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.settings)).musicVolume, 0.2);
  bridge.calls.length = 0;
  await adapter.flush();
  assert.equal(setCalls(bridge).length, 0);

  // local свежее VK → берём local и отправляем его в VK.
  const localNew = createMemoryLocal({
    [VK_STORAGE_KEYS.settings]: serializeSettings(
      { ...DEFAULT_SETTINGS, musicVolume: 0.5 },
      600,
    ),
  });
  const bridgeOld = createBridgeMock({ storage: { [VK_STORAGE_KEYS.settings]: vkRaw } });
  const adapter2 = new VkStorageAdapter({
    bridge: bridgeOld,
    local: localNew,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  await adapter2.init();
  assert.equal((await adapter2.loadSettings()).musicVolume, 0.5);
  bridgeOld.calls.length = 0;
  await adapter2.flush();
  assert.deepEqual(
    setCalls(bridgeOld).map((call) => call.params.key),
    [VK_STORAGE_KEYS.settings],
  );
  assert.equal(parseJson(bridgeOld.storage[VK_STORAGE_KEYS.settings]).musicVolume, 0.5);
  assert.equal(parseJson(bridgeOld.storage[VK_STORAGE_KEYS.settings]).updatedAt, 600);

  // Равный updatedAt → приоритет у VK.
  const tieVk = serializeSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.2 }, 100);
  const tieBridge = createBridgeMock({ storage: { [VK_STORAGE_KEYS.settings]: tieVk } });
  const tieLocal = createMemoryLocal({
    [VK_STORAGE_KEYS.settings]: serializeSettings(
      { ...DEFAULT_SETTINGS, musicVolume: 0.5 },
      100,
    ),
  });
  const tieAdapter = new VkStorageAdapter({
    bridge: tieBridge,
    local: tieLocal,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  await tieAdapter.init();
  assert.equal((await tieAdapter.loadSettings()).musicVolume, 0.2);
  tieBridge.calls.length = 0;
  await tieAdapter.flush();
  assert.equal(setCalls(tieBridge).length, 0);
});

test('настройки: legacy game_settings свежее нового шарда перекрывает его; старый toptanks.settings.v1 мигрирует', async () => {
  const newShardSettings = serializeSettings(
    { ...DEFAULT_SETTINGS, musicVolume: 0.2 },
    100,
  );
  const legacySettings = { ...DEFAULT_SETTINGS, musicVolume: 0.6, shake: false };
  const bridge = createBridgeMock({
    storage: { [VK_STORAGE_KEYS.settings]: newShardSettings },
  });
  const local = createMemoryLocal({
    [LEGACY_KEYS.settings]: serializeSettings(legacySettings, 300),
  });
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 100,
    debounceMs: 10,
  });
  await adapter.init();
  const loaded = await adapter.loadSettings();
  assert.equal(loaded.musicVolume, 0.6);
  assert.equal(loaded.shake, false);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.settings)).updatedAt, 300);

  bridge.calls.length = 0;
  await adapter.flush();
  assert.deepEqual(
    setCalls(bridge).map((call) => call.params.key),
    [VK_STORAGE_KEYS.settings],
  );
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.settings]).musicVolume, 0.6);

  // Только старый локальный ключ toptanks.settings.v1 (без новых ключей).
  const oldLocal = createMemoryLocal({
    [LEGACY_SETTINGS_KEY]: JSON.stringify({ music: false, sound: true, shake: false }),
  });
  const bridge2 = createBridgeMock();
  const adapter2 = new VkStorageAdapter({
    bridge: bridge2,
    local: oldLocal,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 777,
    debounceMs: 10,
  });
  await adapter2.init();
  const migrated = await adapter2.loadSettings();
  assert.equal(migrated.musicVolume, 0);
  assert.equal(migrated.sfxVolume, DEFAULT_SETTINGS.sfxVolume);
  assert.equal(migrated.shake, false);
  const migratedShard = parseJson(oldLocal.getItem(VK_STORAGE_KEYS.settings));
  assert.equal(migratedShard.updatedAt, 777);
  assert.equal(migratedShard.musicVolume, 0);
  await adapter2.flush();
  assert.equal(parseJson(bridge2.storage[VK_STORAGE_KEYS.settings]).musicVolume, 0);
  assert.equal(
    oldLocal.getItem(LEGACY_SETTINGS_KEY),
    JSON.stringify({ music: false, sound: true, shake: false }),
  );

  // Настройки не трогают прогресс-шарды.
  assert.equal(oldLocal.getItem(VK_STORAGE_KEYS.core), null);
});

test('resetProgress: дефолт во все 3 шарда с монотонным updatedAt, старый legacy не воскресает', async () => {
  const rich = createDefaultProgress();
  rich.coins = 9999;
  rich.tanks.avanguard.level = 12;
  rich.meta.trophies = 555;
  rich.unlockedSkins.avanguard = ['default', 'camo', 'golden'];
  rich.selectedSkins.avanguard = 'golden';
  rich.favoritePrompted = true;
  const legacyRaw = serializeProgress(rich, 5000);

  const bridge = createBridgeMock({
    storage: { [LEGACY_KEYS.progress]: legacyRaw },
  });
  const local = createMemoryLocal({
    [LEGACY_KEYS.progress]: legacyRaw,
    [LEGACY_KEYS.settings]: serializeSettings(
      { ...DEFAULT_SETTINGS, musicVolume: 0.4 },
      50,
    ),
  });
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 100,
    debounceMs: 600000,
  });
  await adapter.init();
  assert.equal((await adapter.loadProgress()).coins, 9999);
  await adapter.saveSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.4 });
  const settingsBefore = local.getItem(VK_STORAGE_KEYS.settings);

  bridge.calls.length = 0;
  await adapter.resetProgress();
  const defaultProgress = createDefaultProgress();
  assert.deepEqual(await adapter.loadProgress(), defaultProgress);

  for (const key of PROGRESS_SHARD_KEYS) {
    const parsedLocal = parseJson(local.getItem(key));
    assert.equal(parsedLocal.updatedAt, 5001, 'updatedAt больше legacy 5000');
    assert.equal(parsedLocal.version, STORAGE_VERSION);
    assert.equal(local.getItem(key), bridge.storage[key], `${key} отправлен в VK`);
  }
  const combined = {
    ...stripEnvelope(local.getItem(VK_STORAGE_KEYS.core)),
    ...stripEnvelope(local.getItem(VK_STORAGE_KEYS.units)),
    ...stripEnvelope(local.getItem(VK_STORAGE_KEYS.meta)),
  };
  assert.deepEqual(normalizeProgress(combined), defaultProgress);
  // Старые ключи и настройки не тронуты.
  assert.equal(local.getItem(LEGACY_KEYS.progress), legacyRaw);
  assert.equal(bridge.storage[LEGACY_KEYS.progress], legacyRaw);
  assert.equal(local.getItem(VK_STORAGE_KEYS.settings), settingsBefore);

  // Повторный reset при фиксированном now тоже монотонен.
  await adapter.resetProgress();
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.core)).updatedAt, 5002);

  // Новый экземпляр (перезапуск) видит дефолт, а не старый legacy/сейв.
  const reloaded = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 100,
    debounceMs: 10,
  });
  await reloaded.init();
  assert.deepEqual(await reloaded.loadProgress(), defaultProgress);
});

test('лимит 4000: раздутые claimedProgressLevels обрезаются для VK, полная копия остаётся в localStorage', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  await adapter.init();
  const huge = createDefaultProgress();
  huge.coins = 12345;
  huge.playerLevel = 500;
  huge.claimedProgressLevels = Array.from({ length: 3000 }, (_, index) => index + 1);
  assert.ok(utf8ByteLength(serializeProgress(huge, 1)) > STORAGE_LIMIT_BYTES);

  const capture = captureConsole();
  try {
    await adapter.saveProgress(huge);
    await adapter.flush();
  } finally {
    capture.restore();
  }
  assert.match(capture.warns.join('\n'), /tt_core_v1.*exceeds 4000|exceeds 4000 bytes/);
  assert.match(capture.warns.join('\n'), /compacted/);

  // localStorage хранит полный сейв.
  const localCoreRaw = local.getItem(VK_STORAGE_KEYS.core);
  const localCore = parseJson(localCoreRaw);
  assert.equal(localCore.claimedProgressLevels.length, 3000);
  assert.equal(localCore.coins, 12345);

  // В VK уходит обрезанный core <= 4000 байт, критичные поля сохранены.
  const vkCoreRaw = bridge.storage[VK_STORAGE_KEYS.core];
  assert.ok(typeof vkCoreRaw === 'string');
  assert.ok(utf8ByteLength(vkCoreRaw) <= VK_SHARD_LIMIT_BYTES);
  const vkCore = parseJson(vkCoreRaw);
  assert.equal(vkCore.coins, 12345);
  assert.equal(vkCore.playerLevel, 500);
  assert.equal(vkCore.version, STORAGE_VERSION);
  assert.ok(vkCore.claimedProgressLevels.length > 0);
  assert.ok(vkCore.claimedProgressLevels.length < 3000);
  assert.deepEqual(
    vkCore.claimedProgressLevels,
    huge.claimedProgressLevels.slice(0, vkCore.claimedProgressLevels.length),
  );
  // units/meta не пострадали.
  assert.equal(setCalls(bridge).length, 3);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.units]).tanks.avanguard.level, 1);
});

test('лимит 4000: экстремальный валидный сейв тоже обрезается без падения', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  await adapter.init();
  // Большой корректный прогресс + искусственно огромные записи в core через records невозможны
  // (normalize ограничивает 30 уровней), поэтому проверяем обрезку claimedProgressLevels
  // при 9999 уровнях и отсутствие исключений.
  const extreme = createDefaultProgress();
  extreme.claimedProgressLevels = Array.from({ length: 9999 }, (_, index) => index + 1);
  const capture = captureConsole();
  try {
    await adapter.saveProgress(extreme);
    await adapter.flush();
  } finally {
    capture.restore();
  }
  assert.match(capture.warns.join('\n'), /exceeds 4000/);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.core)).claimedProgressLevels.length, 9999);
  assert.ok(utf8ByteLength(bridge.storage[VK_STORAGE_KEYS.core]) <= VK_SHARD_LIMIT_BYTES);
  assert.deepEqual(await adapter.loadProgress(), normalizeProgress(extreme));
});

test('регрессия обрезки: перезагрузка не затирает полную локальную копию обрезанным VK-шардом', async () => {
  const local = createMemoryLocal();
  const bridge = createBridgeMock();
  const huge = createDefaultProgress();
  huge.coins = 12345;
  huge.playerLevel = 500;
  huge.claimedProgressLevels = Array.from({ length: 3000 }, (_, index) => index + 1);
  for (let level = 1; level <= 30; level += 1) {
    huge.records[`level_${level}`] = 123;
  }

  const capture = captureConsole();
  try {
    const adapter = new VkStorageAdapter({
      bridge,
      local,
      isVk: true,
      waitForVk: async () => undefined,
      now: () => 1000,
      debounceMs: 10,
    });
    await adapter.init();
    await adapter.saveProgress(huge);
    await adapter.flush();
  } finally {
    capture.restore();
  }

  // До перезагрузки: local полный без маркера, VK обрезан и помечен.
  const localBefore = parseJson(local.getItem(VK_STORAGE_KEYS.core));
  assert.equal(localBefore.claimedProgressLevels.length, 3000);
  assert.equal(Object.keys(localBefore.records).length, 30);
  assert.equal(localBefore.truncated, undefined);
  const vkBeforeRaw = bridge.storage[VK_STORAGE_KEYS.core];
  assert.ok(utf8ByteLength(vkBeforeRaw) <= VK_SHARD_LIMIT_BYTES);
  const vkBefore = parseJson(vkBeforeRaw);
  assert.equal(vkBefore.truncated, true);
  assert.ok(vkBefore.claimedProgressLevels.length < 3000);

  // Новый адаптер с теми же local и VK (перезагрузка страницы).
  bridge.calls.length = 0;
  const reloaded = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 5000,
    debounceMs: 10,
  });
  const captureReload = captureConsole();
  try {
    await reloaded.init();
    await reloaded.flush();
  } finally {
    captureReload.restore();
  }

  const loaded = await reloaded.loadProgress();
  assert.equal(loaded.claimedProgressLevels.length, 3000);
  assert.equal(Object.keys(loaded.records).length, 30);
  const localAfterLoad = parseJson(local.getItem(VK_STORAGE_KEYS.core));
  assert.equal(localAfterLoad.claimedProgressLevels.length, 3000);
  assert.equal(Object.keys(localAfterLoad.records).length, 30);
  assert.equal(localAfterLoad.truncated, undefined);
  assert.ok(utf8ByteLength(bridge.storage[VK_STORAGE_KEYS.core]) <= VK_SHARD_LIMIT_BYTES);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.core]).truncated, true);
  assert.equal(setCalls(bridge).length, 0, 'init не переотправляет неизменённый VK-шард');

  // Изменение данных снова отправляет только изменённый core (обрезанным и помеченным).
  const changed = { ...loaded, coins: 54321 };
  await reloaded.saveProgress(changed);
  await reloaded.flush();
  assert.deepEqual(setCalls(bridge).map((call) => call.params.key), [VK_STORAGE_KEYS.core]);
  const localAfterChange = parseJson(local.getItem(VK_STORAGE_KEYS.core));
  assert.equal(localAfterChange.coins, 54321);
  assert.equal(localAfterChange.claimedProgressLevels.length, 3000);
  assert.equal(Object.keys(localAfterChange.records).length, 30);
  assert.equal(localAfterChange.truncated, undefined);
  const vkAfterChangeRaw = bridge.storage[VK_STORAGE_KEYS.core];
  assert.ok(utf8ByteLength(vkAfterChangeRaw) <= VK_SHARD_LIMIT_BYTES);
  const vkAfterChange = parseJson(vkAfterChangeRaw);
  assert.equal(vkAfterChange.coins, 54321);
  assert.equal(vkAfterChange.truncated, true);
  assert.ok(vkAfterChange.updatedAt > vkBefore.updatedAt);

  // Повторное сохранение тех же данных не шлёт VK-запись.
  bridge.calls.length = 0;
  await reloaded.saveProgress(changed);
  await reloaded.flush();
  assert.equal(setCalls(bridge).length, 0);
});

test('мердж: обрезанный VK-шард свежее локального полного берётся из VK, и наоборот', async () => {
  const base = createDefaultProgress();
  const vkSource = { ...base, coins: 222, claimedProgressLevels: [1] };
  const localSource = {
    ...base,
    coins: 111,
    claimedProgressLevels: [1, 2, 3, 4, 5],
    records: { level_1: 7 },
  };
  const vkCoreFields = splitEncoded(vkSource).core;
  const localCoreFields = splitEncoded(localSource).core;

  // VK truncated свежее (200 > 100) → берётся VK-версия.
  const bridgeVkNewer = createBridgeMock({
    storage: {
      [VK_STORAGE_KEYS.core]: shardRaw(vkCoreFields, 200, true),
    },
  });
  const localVkNewer = createMemoryLocal({
    [VK_STORAGE_KEYS.core]: shardRaw(localCoreFields, 100),
  });
  const adapterVkNewer = new VkStorageAdapter({
    bridge: bridgeVkNewer,
    local: localVkNewer,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  await adapterVkNewer.init();
  await adapterVkNewer.flush();
  const loadedVkNewer = await adapterVkNewer.loadProgress();
  assert.equal(loadedVkNewer.coins, 222);
  assert.deepEqual(loadedVkNewer.claimedProgressLevels, [1]);
  assert.equal(parseJson(localVkNewer.getItem(VK_STORAGE_KEYS.core)).coins, 222);
  assert.equal(
    parseJson(localVkNewer.getItem(VK_STORAGE_KEYS.core)).truncated,
    true,
  );
  assert.equal(setCalls(bridgeVkNewer).length, 0);

  // Нет локальной копии, есть только truncated VK → грузится без падения.
  const bridgeFresh = createBridgeMock({
    storage: {
      [VK_STORAGE_KEYS.core]: shardRaw(vkCoreFields, 300, true),
    },
  });
  const adapterFresh = new VkStorageAdapter({
    bridge: bridgeFresh,
    local: createMemoryLocal(),
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  await adapterFresh.init();
  const loadedFresh = await adapterFresh.loadProgress();
  assert.equal(loadedFresh.coins, 222);
  assert.deepEqual(loadedFresh.claimedProgressLevels, [1]);

  // Локальный полный свежее (300 > 200) → берётся локальный, VK догоняет обрезанной копией.
  const bridgeLocalNewer = createBridgeMock({
    storage: {
      [VK_STORAGE_KEYS.core]: shardRaw(vkCoreFields, 200, true),
    },
  });
  const localLocalNewer = createMemoryLocal({
    [VK_STORAGE_KEYS.core]: shardRaw(localCoreFields, 300),
  });
  const adapterLocalNewer = new VkStorageAdapter({
    bridge: bridgeLocalNewer,
    local: localLocalNewer,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 1000,
    debounceMs: 10,
  });
  const capture = captureConsole();
  try {
    await adapterLocalNewer.init();
    await adapterLocalNewer.flush();
  } finally {
    capture.restore();
  }
  const loadedLocalNewer = await adapterLocalNewer.loadProgress();
  assert.equal(loadedLocalNewer.coins, 111);
  assert.deepEqual(loadedLocalNewer.claimedProgressLevels, [1, 2, 3, 4, 5]);
  assert.equal(loadedLocalNewer.records.level_1, 7);
  assert.equal(parseJson(localLocalNewer.getItem(VK_STORAGE_KEYS.core)).truncated, undefined);
  assert.equal(
    parseJson(localLocalNewer.getItem(VK_STORAGE_KEYS.core)).claimedProgressLevels.length,
    5,
  );
  assert.deepEqual(setCalls(bridgeLocalNewer).map((call) => call.params.key), [
    VK_STORAGE_KEYS.core,
  ]);
  const syncedVkCore = parseJson(bridgeLocalNewer.storage[VK_STORAGE_KEYS.core]);
  assert.equal(syncedVkCore.coins, 111);
  assert.equal(syncedVkCore.updatedAt, 300);
});

test('вне ВК (isVk:false): ни одного VK-вызова, только localStorage по новым ключам', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  let waitCalls = 0;
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: false,
    waitForVk: async () => {
      waitCalls += 1;
    },
    now: () => 900,
    debounceMs: 10,
  });
  await adapter.init();
  const progress = { ...createDefaultProgress(), coins: 404, favoritePrompted: true };
  await adapter.saveProgress(progress);
  await adapter.saveSettings({ ...DEFAULT_SETTINGS, language: 'en' });
  await adapter.flush();

  assert.equal(waitCalls, 0);
  assert.equal(bridge.calls.length, 0);
  for (const key of [...PROGRESS_SHARD_KEYS, VK_STORAGE_KEYS.settings]) {
    assert.ok(local.getItem(key) !== null, `local должен содержать ${key}`);
  }
  assert.equal(local.getItem(LEGACY_KEYS.progress), null);
  assert.equal(local.getItem(LEGACY_KEYS.settings), null);

  // loadProgress/loadSettings возвращают новые объекты, мутация не портит кэш.
  const first = await adapter.loadProgress();
  assert.equal(first.coins, 404);
  assert.equal(first.favoritePrompted, true);
  first.coins = 1;
  assert.equal((await adapter.loadProgress()).coins, 404);
  assert.equal((await adapter.loadSettings()).language, 'en');

  // Новый экземпляр читает те же localStorage-шарды без VK.
  const reloaded = new VkStorageAdapter({
    bridge,
    local,
    isVk: false,
    now: () => 901,
    debounceMs: 10,
  });
  await reloaded.init();
  assert.equal((await reloaded.loadProgress()).coins, 404);
  assert.equal((await reloaded.loadSettings()).language, 'en');

  // Вне ВК legacy game_progress раскладывается в новые локальные ключи, старый остаётся.
  const legacyLocal = createMemoryLocal({
    [LEGACY_KEYS.progress]: serializeProgress({ ...createDefaultProgress(), coins: 77 }, 123),
  });
  const legacyAdapter = new VkStorageAdapter({
    bridge,
    local: legacyLocal,
    isVk: false,
    now: () => 200,
    debounceMs: 10,
  });
  await legacyAdapter.init();
  assert.equal((await legacyAdapter.loadProgress()).coins, 77);
  assert.equal(parseJson(legacyLocal.getItem(VK_STORAGE_KEYS.core)).updatedAt, 123);
  assert.ok(legacyLocal.getItem(VK_STORAGE_KEYS.units) !== null);
  assert.ok(legacyLocal.getItem(VK_STORAGE_KEYS.meta) !== null);
  assert.ok(legacyLocal.getItem(LEGACY_KEYS.progress) !== null);
  assert.equal(bridge.calls.length, 0);
});

test('ошибки SecurityError localStorage не роняют init/save/load/reset', async () => {
  const throwingLocal = {
    getItem() {
      throw new Error('SecurityError: denied');
    },
    setItem() {
      throw new Error('SecurityError: denied');
    },
  };
  const bridge = createBridgeMock();
  const adapter = new VkStorageAdapter({
    bridge,
    local: throwingLocal,
    isVk: false,
    now: () => 100,
    debounceMs: 10,
  });
  const capture = captureConsole();
  try {
    await adapter.init();
    assert.deepEqual(await adapter.loadProgress(), createDefaultProgress());
    assert.deepEqual(await adapter.loadSettings(), createDefaultSettings());
    const rich = { ...createDefaultProgress(), coins: 10 };
    await adapter.saveProgress(rich);
    await adapter.saveSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.2 });
    await adapter.flush();
    assert.deepEqual(await adapter.loadProgress(), normalizeProgress(rich));
    await adapter.resetProgress();
    assert.deepEqual(await adapter.loadProgress(), createDefaultProgress());
  } finally {
    capture.restore();
  }
  assert.match(capture.errors.join('\n'), /localStorage\.getItem failed/);
  assert.match(capture.errors.join('\n'), /localStorage\.setItem failed/);
  assert.equal(bridge.calls.length, 0);

  // localStorage бросает, но VK работает: сохранение всё равно уходит в VK.
  const bridgeVk = createBridgeMock();
  const vkAdapter = new VkStorageAdapter({
    bridge: bridgeVk,
    local: throwingLocal,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 500,
    debounceMs: 10,
  });
  const captureVk = captureConsole();
  try {
    await vkAdapter.init();
    const rich = { ...createDefaultProgress(), coins: 606 };
    await vkAdapter.saveProgress(rich);
    await vkAdapter.flush();
  } finally {
    captureVk.restore();
  }
  assert.equal(parseJson(bridgeVk.storage[VK_STORAGE_KEYS.core]).coins, 606);
  assert.equal(setCalls(bridgeVk).length, 3);
  assert.match(captureVk.errors.join('\n'), /localStorage\.setItem failed/);
  assert.deepEqual(await vkAdapter.loadProgress(), normalizeProgress({ ...createDefaultProgress(), coins: 606 }));

  // SecurityError на window.localStorage в конструкторе.
  const fakeWindow = {
    get localStorage() {
      throw new Error('SecurityError: denied');
    },
  };
  await withGlobal('window', fakeWindow, async () => {
    const captureWindow = captureConsole();
    try {
      const windowAdapter = new VkStorageAdapter({
        bridge: createBridgeMock(),
        isVk: false,
        now: () => 100,
      });
      await windowAdapter.init();
      assert.deepEqual(await windowAdapter.loadProgress(), createDefaultProgress());
      await windowAdapter.saveProgress(createDefaultProgress());
    } finally {
      captureWindow.restore();
    }
    assert.match(captureWindow.errors.join('\n'), /localStorage is unavailable/);
  });
});

test('VKWebAppStorageGet упал: fallback на localStorage, init не падает, следующие save синхронизируются', async () => {
  const local = createMemoryLocal();
  const seed = new VkStorageAdapter({
    bridge: createBridgeMock(),
    local,
    isVk: false,
    now: () => 50,
    debounceMs: 10,
  });
  const rich = { ...createDefaultProgress(), coins: 777, tanks: { ...createDefaultProgress().tanks } };
  rich.tanks.avanguard.level = 7;
  rich.meta.trophies = 88;
  await seed.saveProgress(rich);
  await seed.saveSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.3 });

  const bridge = createBridgeMock({ failGet: true });
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 100,
    debounceMs: 10,
  });
  const capture = captureConsole();
  try {
    await adapter.init();
    await adapter.flush();
  } finally {
    capture.restore();
  }
  assert.match(capture.errors.join('\n'), /VKWebAppStorageGet failed, fallback to localStorage/);
  assert.equal(getCalls(bridge).length, 1);
  assert.equal(setCalls(bridge).length, 0, 'после ошибки чтения init не перезаписывает VK');
  assert.equal((await adapter.loadProgress()).coins, 777);
  assert.equal((await adapter.loadProgress()).meta.trophies, 88);
  assert.equal((await adapter.loadSettings()).musicVolume, 0.3);

  // Последующее явное сохранение снова шлёт изменения в VK.
  const changed = { ...rich, coins: 888 };
  await adapter.saveProgress(changed);
  await adapter.flush();
  assert.deepEqual(setCalls(bridge).map((call) => call.params.key), [VK_STORAGE_KEYS.core]);
  assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.core]).coins, 888);
});

test('ожидание платформы ВК: таймаут не подвешивает init, VK не вызывается', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: () => new Promise(() => {}),
    initTimeoutMs: 20,
    now: () => 100,
    debounceMs: 10,
  });
  const capture = captureConsole();
  try {
    await adapter.init();
    await adapter.saveProgress({ ...createDefaultProgress(), coins: 15 });
    await adapter.flush();
  } finally {
    capture.restore();
  }
  assert.match(capture.errors.join('\n'), /VK platform init failed|timeout after 20 ms/);
  assert.equal(bridge.calls.length, 0);
  assert.equal((await adapter.loadProgress()).coins, 15);
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.core)).coins, 15);
});

test('init: localStorage читается сразу, не дожидаясь готовности платформы VK', async () => {
  const storage = createMemoryLocal();
  let readCount = 0;
  let readsWhenWaitStarted = -1;
  let waitResolved = false;
  let storageGetBeforeWait = false;
  let releaseWait = () => {};
  const trackedLocal = {
    getItem(key) {
      readCount += 1;
      return storage.getItem(key);
    },
    setItem(key, value) {
      storage.setItem(key, value);
    },
  };
  const bridge = createBridgeMock();
  const originalSend = bridge.send.bind(bridge);
  bridge.send = async (method, params) => {
    if (method === 'VKWebAppStorageGet' && !waitResolved) storageGetBeforeWait = true;
    return originalSend(method, params);
  };
  const waitForVk = () =>
    new Promise((resolve) => {
      readsWhenWaitStarted = readCount;
      releaseWait = () => {
        waitResolved = true;
        resolve();
      };
    });
  const adapter = new VkStorageAdapter({
    bridge,
    local: trackedLocal,
    isVk: true,
    waitForVk,
    now: () => 100,
    debounceMs: 10,
  });
  const initPromise = adapter.init();
  await sleep(0);
  assert.equal(readsWhenWaitStarted > 0, true, 'waitForVk уже начался');
  assert.equal(readsWhenWaitStarted, readCount, 'localStorage прочитан до ожидания VK');
  assert.equal(readCount, 7);
  assert.equal(getCalls(bridge).length, 0, 'StorageGet не вызывается до готовности VK');
  releaseWait();
  await initPromise;
  assert.equal(storageGetBeforeWait, false);
  assert.equal(getCalls(bridge).length, 1);
});

test('зависший VKWebAppStorageGet: таймаут init, fallback на localStorage, следующие save работают', async () => {
  const local = createMemoryLocal();
  const seed = new VkStorageAdapter({
    bridge: createBridgeMock(),
    local,
    isVk: false,
    now: () => 50,
    debounceMs: 10,
  });
  const rich = { ...createDefaultProgress(), coins: 777 };
  await seed.saveProgress(rich);

  const calls = [];
  const hungBridge = {
    async send(method, params) {
      calls.push({ method, params });
      if (method === 'VKWebAppStorageGet') return new Promise(() => {});
      return { result: true };
    },
  };
  const adapter = new VkStorageAdapter({
    bridge: hungBridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    initTimeoutMs: 25,
    now: () => 100,
    debounceMs: 10,
  });
  const startedAt = Date.now();
  const capture = captureConsole();
  try {
    await adapter.init();
  } finally {
    capture.restore();
  }
  assert.ok(Date.now() - startedAt < 1000, 'init не повис на StorageGet');
  assert.match(capture.errors.join('\n'), /VKWebAppStorageGet failed, fallback to localStorage/);
  assert.match(capture.errors.join('\n'), /timeout after 25 ms/);
  assert.equal((await adapter.loadProgress()).coins, 777);

  // После таймаута обычные сохранения снова отправляются в VK.
  await adapter.saveProgress({ ...(await adapter.loadProgress()), coins: 888 });
  await adapter.flush();
  assert.equal(calls.filter((call) => call.method === 'VKWebAppStorageSet').length, 1);
  assert.equal(parseJson(calls.at(-1).params.value).coins, 888);
});

test('favoritePrompted: дефолт false не пишется в JSON, true пишется и читается, старый сейв → false', () => {
  const fresh = createDefaultProgress();
  assert.equal(fresh.favoritePrompted, false);

  const rawDefault = JSON.parse(serializeProgress(fresh, 1));
  assert.equal(Object.hasOwn(rawDefault, 'favoritePrompted'), false);
  assert.deepEqual(normalizeProgress(rawDefault), fresh);

  const oldSave = { ...fresh };
  delete oldSave.favoritePrompted;
  assert.equal(parseProgress(JSON.stringify(oldSave)).favoritePrompted, false);
  assert.equal(normalizeProgress({ ...fresh, favoritePrompted: 'yes' }).favoritePrompted, false);

  const prompted = { ...fresh, favoritePrompted: true };
  const rawPrompted = JSON.parse(serializeProgress(prompted, 2));
  assert.equal(rawPrompted.favoritePrompted, true);
  assert.equal(parseProgress(JSON.stringify(rawPrompted)).favoritePrompted, true);
  assert.equal(normalizeProgress(prompted).favoritePrompted, true);
  assert.equal(encodeProgressForStorage(fresh).favoritePrompted, undefined);
  assert.equal(encodeProgressForStorage(prompted).favoritePrompted, true);
  assert.deepEqual(parseSettings(serializeSettings(DEFAULT_SETTINGS, 3)), DEFAULT_SETTINGS);
});

test('favoritePrompted через адаптер: true переживает round-trip шардов', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 100,
    debounceMs: 10,
  });
  await adapter.init();
  const progress = { ...createDefaultProgress(), favoritePrompted: true };
  await adapter.saveProgress(progress);
  await adapter.flush();
  const core = parseJson(bridge.storage[VK_STORAGE_KEYS.core]);
  assert.equal(core.favoritePrompted, true);
  assert.equal((await adapter.loadProgress()).favoritePrompted, true);

  const reloaded = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 200,
    debounceMs: 10,
  });
  await reloaded.init();
  assert.equal((await reloaded.loadProgress()).favoritePrompted, true);
});

test('загрузка до init автоматически инициализирует адаптер', async () => {
  const bridge = createBridgeMock({
    storage: {
      [VK_STORAGE_KEYS.settings]: serializeSettings(
        { ...DEFAULT_SETTINGS, musicVolume: 0.45 },
        42,
      ),
    },
  });
  const local = createMemoryLocal();
  const adapter = new VkStorageAdapter({
    bridge,
    local,
    isVk: true,
    waitForVk: async () => undefined,
    now: () => 100,
    debounceMs: 10,
  });
  const progress = await adapter.loadProgress();
  assert.deepEqual(progress, createDefaultProgress());
  assert.equal((await adapter.loadSettings()).musicVolume, 0.45);
  assert.equal(getCalls(bridge).length, 1);
  // Настройки из VK записаны в local; прогресс-шардов нет — они не пишутся.
  assert.equal(parseJson(local.getItem(VK_STORAGE_KEYS.settings)).musicVolume, 0.45);
  assert.equal(local.getItem(VK_STORAGE_KEYS.core), null);
});

test('pagehide и visibilitychange(hidden) сбрасывают dirty-ключи в VK', async () => {
  const fakeWindow = createFakeTarget();
  const fakeDocument = createFakeTarget();
  fakeDocument.visibilityState = 'visible';

  await withGlobal('window', fakeWindow, async () => {
    await withGlobal('document', fakeDocument, async () => {
      const bridge = createBridgeMock();
      const local = createMemoryLocal();
      const adapter = new VkStorageAdapter({
        bridge,
        local,
        isVk: true,
        waitForVk: async () => undefined,
        now: () => 4242,
        debounceMs: 600000,
      });
      try {
        await adapter.init();
        await adapter.saveProgress({ ...createDefaultProgress(), coins: 11 });
        assert.equal(setCalls(bridge).length, 0);

        fakeWindow.dispatch('pagehide');
        await sleep(10);
        assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.core]).coins, 11);

        bridge.calls.length = 0;
        await adapter.saveSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.22 });
        fakeDocument.visibilityState = 'visible';
        fakeDocument.dispatch('visibilitychange');
        await sleep(10);
        assert.equal(setCalls(bridge).length, 0);

        fakeDocument.visibilityState = 'hidden';
        fakeDocument.dispatch('visibilitychange');
        await sleep(10);
        assert.equal(parseJson(bridge.storage[VK_STORAGE_KEYS.settings]).musicVolume, 0.22);
      } finally {
        adapter.dispose();
        await adapter.flush();
      }
    });
  });
});
