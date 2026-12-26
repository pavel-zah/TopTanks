// Unit-тесты StorageService и сериализации мета-игры TopTanks (node --test, без DOM/VK).
// Запуск: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  StorageService,
  STORAGE_KEYS,
  STORAGE_LIMIT_BYTES,
  SETTINGS_SAVE_DEBOUNCE_MS,
  VK_INIT_TIMEOUT_MS,
  getStorageService,
  isVkEnvironment,
} from './StorageService.ts';
import {
  STORAGE_VERSION,
  LEGACY_SETTINGS_KEY,
  normalizeProgress,
  normalizeSettings,
  parseLegacySettings,
  parseProgress,
  parseSettings,
  serializeProgress,
  serializeSettings,
  utf8ByteLength,
} from './serialization.ts';
import {
  ACHIEVEMENT_IDS,
  ACHIEVEMENT_TIER_IDS,
  AVATAR_IDS,
  BOOSTER_IDS,
  CAPTAIN_IDS,
  SKILL_IDS,
  TANK_IDS,
  WEAPON_IDS_BY_TANK,
} from '../types.ts';
import {
  AD_CHEST_DAILY_LIMIT,
  MAX_PENDING_CHESTS,
  PITY_THRESHOLD,
  SKIN_IDS,
} from '../lootConfig.ts';
import {
  DEFAULT_SETTINGS,
  createDefaultProgress,
  createDefaultSettings,
} from '../defaults.ts';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
  const {
    storage = {},
    failInit = false,
    hangInit = false,
    failGet = false,
    failSet = false,
    setDelayMs = 0,
  } = options;
  const calls = [];
  return {
    calls,
    storage,
    async send(method, params) {
      calls.push({ method, params });
      if (method === 'VKWebAppInit') {
        if (hangInit) return new Promise(() => {});
        if (failInit) throw new Error('VKWebAppInit failed');
        return { result: true };
      }
      if (method === 'VKWebAppStorageGet') {
        if (failGet) throw new Error('VKWebAppStorageGet failed');
        const keys = Array.isArray(params?.keys) ? params.keys : [];
        return { keys: keys.map((key) => ({ key, value: storage[key] ?? '' })) };
      }
      if (method === 'VKWebAppStorageSet') {
        if (setDelayMs > 0) await sleep(setDelayMs);
        const shouldFail =
          failSet === true
          || (failSet instanceof Set && failSet.has(params?.key))
          || (typeof failSet === 'function' && failSet(params?.key, params?.value));
        if (shouldFail) throw new Error(`VKWebAppStorageSet failed for ${params?.key}`);
        storage[params.key] = params.value;
        return { result: true };
      }
      return {};
    },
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

function createFakeWindow(location = { search: '', hash: '' }) {
  return {
    ...createFakeTarget(),
    location,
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

test('константы контракта: ключи, лимит, debounce, версия', () => {
  assert.deepEqual(STORAGE_KEYS, { settings: 'game_settings', progress: 'game_progress' });
  assert.equal(STORAGE_LIMIT_BYTES, 4096);
  assert.equal(SETTINGS_SAVE_DEBOUNCE_MS, 700);
  assert.ok(SETTINGS_SAVE_DEBOUNCE_MS >= 500 && SETTINGS_SAVE_DEBOUNCE_MS <= 1000);
  assert.equal(VK_INIT_TIMEOUT_MS, 2000);
  assert.equal(STORAGE_VERSION, 1);
  assert.equal(typeof getStorageService, 'function');
  assert.equal(getStorageService(), getStorageService());
});

test('VK-режим: init идемпотентен, порядок VKWebAppInit → StorageGet обоих ключей', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const storage = new StorageService({ bridge, local, isVk: true, now: () => 1000 });

  await storage.init();
  await storage.init();

  assert.deepEqual(
    bridge.calls.map((call) => call.method),
    ['VKWebAppInit', 'VKWebAppStorageGet'],
  );
  assert.deepEqual(bridge.calls[1].params, {
    keys: [STORAGE_KEYS.settings, STORAGE_KEYS.progress],
  });
  assert.deepEqual(await storage.loadSettings(), DEFAULT_SETTINGS);
  assert.deepEqual(await storage.loadProgress(), createDefaultProgress());
  assert.equal(local.data.size, 0);
});

test('VK-режим: loadSettings/loadProgress возвращают новые клоны кэша', async () => {
  const progress = createDefaultProgress();
  progress.coins = 321;
  progress.tanks.avanguard.level = 4;
  progress.records.level_1 = 1500;
  const bridge = createBridgeMock({
    storage: {
      [STORAGE_KEYS.settings]: serializeSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.4 }, 11),
      [STORAGE_KEYS.progress]: serializeProgress(progress, 12),
    },
  });
  const storage = new StorageService({ bridge, local: createMemoryLocal(), isVk: true });
  await storage.init();

  const settingsA = await storage.loadSettings();
  assert.equal(settingsA.musicVolume, 0.4);
  settingsA.musicVolume = 0;
  const settingsB = await storage.loadSettings();
  assert.equal(settingsB.musicVolume, 0.4);
  assert.notEqual(settingsA, settingsB);

  const progressA = await storage.loadProgress();
  assert.equal(progressA.coins, 321);
  progressA.coins = 0;
  progressA.tanks.avanguard.level = 20;
  progressA.achievements.sniper.claimed = true;
  progressA.records.level_1 = 0;
  progressA.shop.cards.push({
    id: 'x',
    kind: 'tank_cards',
    tankId: 'avanguard',
    amount: 1,
    price: 1,
    purchased: false,
  });
  const progressB = await storage.loadProgress();
  assert.equal(progressB.coins, 321);
  assert.equal(progressB.tanks.avanguard.level, 4);
  assert.equal(progressB.achievements.sniper.claimed, false);
  assert.equal(progressB.records.level_1, 1500);
  assert.equal(progressB.shop.cards.length, 0);
});

test('load до init автоматически запускает init (один раз)', async () => {
  const progress = createDefaultProgress();
  progress.coins = 88;
  const bridge = createBridgeMock({
    storage: { [STORAGE_KEYS.progress]: serializeProgress(progress, 1) },
  });
  const storage = new StorageService({ bridge, local: createMemoryLocal(), isVk: true });

  const loaded = await storage.loadProgress();
  assert.equal(loaded.coins, 88);
  await storage.loadSettings();
  await storage.init();
  assert.equal(bridge.calls.filter((call) => call.method === 'VKWebAppInit').length, 1);
  assert.equal(bridge.calls.filter((call) => call.method === 'VKWebAppStorageGet').length, 1);
});

test('VK-режим: 10 быстрых saveSettings → один StorageSet после debounce', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  let now = 5000;
  const storage = new StorageService({
    bridge,
    local,
    isVk: true,
    debounceMs: 20,
    now: () => {
      now += 1;
      return now;
    },
  });
  await storage.init();
  bridge.calls.length = 0;

  const promises = [];
  for (let index = 0; index < 10; index += 1) {
    promises.push(
      storage.saveSettings({ ...DEFAULT_SETTINGS, musicVolume: index / 10 }),
    );
  }
  assert.equal(
    bridge.calls.filter((call) => call.method === 'VKWebAppStorageSet').length,
    0,
  );
  assert.equal((await storage.loadSettings()).musicVolume, 0.9);

  await sleep(70);
  const setCalls = bridge.calls.filter(
    (call) => call.method === 'VKWebAppStorageSet',
  );
  assert.equal(setCalls.length, 1);
  assert.equal(setCalls[0].params.key, STORAGE_KEYS.settings);
  const parsed = JSON.parse(setCalls[0].params.value);
  assert.equal(parsed.musicVolume, 0.9);
  assert.equal(parsed.version, 1);
  assert.equal(typeof parsed.updatedAt, 'number');
  assert.equal(parsed.updatedAt, 5001);
  await Promise.all(promises);
});

test('flush пишет отложенные настройки сразу и будит ожидающих', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const storage = new StorageService({
    bridge,
    local,
    isVk: true,
    debounceMs: 60000,
    now: () => 7777,
  });
  await storage.init();
  bridge.calls.length = 0;

  const pending = storage.saveSettings({ ...DEFAULT_SETTINGS, sfxVolume: 0.3 });
  assert.equal(
    bridge.calls.filter((call) => call.method === 'VKWebAppStorageSet').length,
    0,
  );

  await storage.flush();
  const setCalls = bridge.calls.filter(
    (call) => call.method === 'VKWebAppStorageSet',
  );
  assert.equal(setCalls.length, 1);
  assert.equal(setCalls[0].params.key, STORAGE_KEYS.settings);
  const parsed = JSON.parse(setCalls[0].params.value);
  assert.equal(parsed.sfxVolume, 0.3);
  assert.equal(parsed.updatedAt, 7777);
  await pending;

  await sleep(20);
  assert.equal(
    bridge.calls.filter((call) => call.method === 'VKWebAppStorageSet').length,
    1,
  );
});

test('VK-режим: saveProgress пишет сразу и сохраняет порядок очереди', async () => {
  const storageData = {};
  const writeOrder = [];
  const calls = [];
  let now = 100;
  const bridge = {
    async send(method, params) {
      calls.push({ method, params });
      if (method === 'VKWebAppInit') return { result: true };
      if (method === 'VKWebAppStorageGet') {
        return {
          keys: [
            { key: STORAGE_KEYS.settings, value: '' },
            { key: STORAGE_KEYS.progress, value: '' },
          ],
        };
      }
      if (method === 'VKWebAppStorageSet') {
        const parsed = JSON.parse(params.value);
        if (parsed.coins === 1) await sleep(30);
        storageData[params.key] = params.value;
        writeOrder.push(parsed.coins);
        return { result: true };
      }
      return {};
    },
  };
  const storage = new StorageService({
    bridge,
    local: createMemoryLocal(),
    isVk: true,
    now: () => {
      now += 1;
      return now;
    },
  });
  await storage.init();

  const first = createDefaultProgress();
  first.coins = 1;
  const second = createDefaultProgress();
  second.coins = 2;

  const save1 = storage.saveProgress(first);
  const save2 = storage.saveProgress(second);
  assert.equal((await storage.loadProgress()).coins, 2);

  await Promise.all([save1, save2]);
  const setCalls = calls.filter((call) => call.method === 'VKWebAppStorageSet');
  assert.equal(setCalls.length, 2);
  assert.deepEqual(writeOrder, [1, 2]);
  assert.equal(JSON.parse(storageData[STORAGE_KEYS.progress]).coins, 2);
  assert.equal(JSON.parse(storageData[STORAGE_KEYS.progress]).version, 1);
  assert.equal(setCalls[0].params.key, STORAGE_KEYS.progress);
});

test('VK-режим: ошибка StorageSet → console.error + копия в localStorage', async () => {
  const bridge = createBridgeMock({ failSet: true });
  const local = createMemoryLocal();
  const storage = new StorageService({
    bridge,
    local,
    isVk: true,
    now: () => 4321,
  });
  await storage.init();

  const capture = captureConsoleError();
  try {
    const progress = createDefaultProgress();
    progress.coins = 55;
    await storage.saveProgress(progress);
    const pending = storage.saveSettings({ ...DEFAULT_SETTINGS, vibration: false });
    await storage.flush();
    await pending;
  } finally {
    capture.restore();
  }

  assert.match(capture.messages.join('\n'), /VKWebAppStorageSet failed/);
  const localProgress = JSON.parse(local.getItem(STORAGE_KEYS.progress));
  assert.equal(localProgress.coins, 55);
  assert.equal(localProgress.version, 1);
  assert.equal(localProgress.updatedAt, 4321);
  const localSettings = JSON.parse(local.getItem(STORAGE_KEYS.settings));
  assert.equal(localSettings.vibration, false);
  assert.equal(localSettings.version, 1);
});

test('VK-режим: ошибка StorageGet → лог + fallback на localStorage', async () => {
  const savedProgress = createDefaultProgress();
  savedProgress.coins = 77;
  const local = createMemoryLocal({
    [STORAGE_KEYS.settings]: serializeSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.1 }, 1),
    [STORAGE_KEYS.progress]: serializeProgress(savedProgress, 2),
  });
  const bridge = createBridgeMock({ failGet: true });
  const storage = new StorageService({ bridge, local, isVk: true });

  const capture = captureConsoleError();
  try {
    await storage.init();
  } finally {
    capture.restore();
  }

  assert.match(capture.messages.join('\n'), /VKWebAppStorageGet failed/);
  assert.equal((await storage.loadSettings()).musicVolume, 0.1);
  assert.equal((await storage.loadProgress()).coins, 77);
});

test('VK-режим: неожиданный ответ StorageGet не роняет и даёт дефолты', async () => {
  const bridge = {
    calls: [],
    async send(method) {
      this.calls.push(method);
      if (method === 'VKWebAppInit') return { result: true };
      return { unexpected: true };
    },
  };
  const storage = new StorageService({ bridge, local: createMemoryLocal(), isVk: true });
  await storage.init();
  assert.deepEqual(await storage.loadSettings(), DEFAULT_SETTINGS);
  assert.deepEqual(await storage.loadProgress(), createDefaultProgress());
});

test('VK-режим: reject/таймаут VKWebAppInit → init не зависает, fallback на localStorage', async () => {
  for (const mode of ['reject', 'hang']) {
    const savedProgress = createDefaultProgress();
    savedProgress.coins = 12;
    const local = createMemoryLocal({
      [STORAGE_KEYS.progress]: serializeProgress(savedProgress, 5),
    });
    const bridge = createBridgeMock(
      mode === 'reject' ? { failInit: true } : { hangInit: true },
    );
    const storage = new StorageService({
      bridge,
      local,
      isVk: true,
      initTimeoutMs: 20,
    });

    const capture = captureConsoleError();
    try {
      await storage.init();
    } finally {
      capture.restore();
    }

    assert.equal(
      bridge.calls.filter((call) => call.method === 'VKWebAppStorageGet').length,
      0,
      mode,
    );
    assert.equal((await storage.loadProgress()).coins, 12, mode);
    assert.match(capture.messages.join('\n'), /VKWebAppInit failed/, mode);

    const progress = createDefaultProgress();
    progress.coins = 99;
    await storage.saveProgress(progress);
    assert.equal(
      bridge.calls.filter((call) => call.method === 'VKWebAppStorageSet').length,
      0,
      mode,
    );
    assert.equal(JSON.parse(local.getItem(STORAGE_KEYS.progress)).coins, 99, mode);
  }
});

test('до init/без готового VK запись идёт в localStorage', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const storage = new StorageService({ bridge, local, isVk: true });
  const progress = createDefaultProgress();
  progress.coins = 5;
  await storage.saveProgress(progress);
  assert.equal(
    bridge.calls.filter((call) => call.method === 'VKWebAppStorageSet').length,
    0,
  );
  assert.equal(JSON.parse(local.getItem(STORAGE_KEYS.progress)).coins, 5);
});

test('без window и без инъекции bridge сервис работает локально без загрузки VK Bridge', async () => {
  const local = createMemoryLocal();
  const storage = new StorageService({
    local,
    isVk: false,
    debounceMs: 10,
    now: () => 42,
  });
  await storage.init();

  const progress = createDefaultProgress();
  progress.coins = 7;
  await storage.saveProgress(progress);
  assert.equal(JSON.parse(local.getItem(STORAGE_KEYS.progress)).coins, 7);

  const pending = storage.saveSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.5 });
  await sleep(30);
  await pending;
  assert.equal(JSON.parse(local.getItem(STORAGE_KEYS.settings)).musicVolume, 0.5);
  assert.equal(JSON.parse(local.getItem(STORAGE_KEYS.settings)).updatedAt, 42);
});

test('локальный режим: init пробует VKWebAppInit, читает и пишет localStorage', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal({
    [STORAGE_KEYS.settings]: serializeSettings(
      { ...DEFAULT_SETTINGS, sfxVolume: 0.4, language: 'en' },
      11,
    ),
    [STORAGE_KEYS.progress]: serializeProgress(
      { ...createDefaultProgress(), coins: 500 },
      12,
    ),
  });
  const storage = new StorageService({
    bridge,
    local,
    isVk: false,
    debounceMs: 10,
    now: () => 999,
  });
  await storage.init();

  assert.deepEqual(bridge.calls.map((call) => call.method), ['VKWebAppInit']);
  assert.equal((await storage.loadSettings()).sfxVolume, 0.4);
  assert.equal((await storage.loadSettings()).language, 'en');
  assert.equal((await storage.loadProgress()).coins, 500);

  const pending = storage.saveSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.2 });
  await sleep(40);
  await pending;
  const savedSettings = JSON.parse(local.getItem(STORAGE_KEYS.settings));
  assert.equal(savedSettings.musicVolume, 0.2);
  assert.equal(savedSettings.version, 1);
  assert.equal(savedSettings.updatedAt, 999);

  const progress = createDefaultProgress();
  progress.coins = 1234;
  await storage.saveProgress(progress);
  assert.equal(JSON.parse(local.getItem(STORAGE_KEYS.progress)).coins, 1234);
  assert.equal(
    bridge.calls.filter(
      (call) =>
        call.method === 'VKWebAppStorageGet' || call.method === 'VKWebAppStorageSet',
    ).length,
    0,
  );
});

test('битый JSON/пустые значения/массивы → дефолты (parse и сервис)', async () => {
  for (const raw of [
    null,
    undefined,
    '',
    '   ',
    '{',
    'not json',
    'null',
    '[]',
    '[1,2]',
    '123',
    '"str"',
    'true',
  ]) {
    assert.deepEqual(parseSettings(raw), DEFAULT_SETTINGS, String(raw));
    assert.deepEqual(parseProgress(raw), createDefaultProgress(), String(raw));
  }

  const firstSettings = parseSettings(null);
  firstSettings.musicVolume = 0;
  assert.equal(parseSettings(null).musicVolume, DEFAULT_SETTINGS.musicVolume);
  const firstProgress = parseProgress('[]');
  firstProgress.tanks.avanguard.level = 20;
  assert.equal(parseProgress('[]').tanks.avanguard.level, 1);

  const local = createMemoryLocal({
    [STORAGE_KEYS.settings]: '{oops',
    [STORAGE_KEYS.progress]: '[]',
  });
  const storage = new StorageService({
    bridge: createBridgeMock(),
    local,
    isVk: false,
  });
  await storage.init();
  assert.deepEqual(await storage.loadSettings(), DEFAULT_SETTINGS);
  assert.deepEqual(await storage.loadProgress(), createDefaultProgress());
});

test('normalizeSettings: клампы объёмов, язык, boolean-поля, лишние поля отбрасываются', () => {
  assert.deepEqual(
    normalizeSettings({
      musicVolume: 2,
      sfxVolume: -1,
      language: 'en',
      vibration: false,
      shake: 'yes',
      extra: 1,
    }),
    {
      musicVolume: 1,
      sfxVolume: 0,
      soundMuted: false,
      language: 'en',
      vibration: false,
      shake: true,
    },
  );
  assert.deepEqual(
    normalizeSettings({
      musicVolume: 'loud',
      sfxVolume: 0.25,
      soundMuted: true,
      language: 'de',
      vibration: null,
      shake: false,
    }),
    {
      musicVolume: DEFAULT_SETTINGS.musicVolume,
      sfxVolume: 0.25,
      soundMuted: true,
      language: 'ru',
      vibration: true,
      shake: false,
    },
  );
  assert.deepEqual(
    Object.keys(normalizeSettings({ extra: true })).sort(),
    ['language', 'musicVolume', 'sfxVolume', 'shake', 'soundMuted', 'vibration'],
  );
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings([]), DEFAULT_SETTINGS);
  assert.deepEqual(
    normalizeSettings({ musicVolume: NaN, sfxVolume: Infinity }),
    DEFAULT_SETTINGS,
  );
  assert.notEqual(normalizeSettings(null), DEFAULT_SETTINGS);
});

test('soundMuted: миграция старого объекта без поля → false, round-trip serialize/parse', () => {
  const legacyObject = {
    musicVolume: 0.5,
    sfxVolume: 0.6,
    language: 'ru',
    vibration: true,
    shake: true,
  };
  assert.equal(normalizeSettings(legacyObject).soundMuted, false);
  assert.equal(normalizeSettings({ ...legacyObject, soundMuted: true }).soundMuted, true);
  assert.equal(normalizeSettings({ ...legacyObject, soundMuted: 'yes' }).soundMuted, false);

  const raw = serializeSettings({ ...DEFAULT_SETTINGS, soundMuted: true }, 123);
  assert.equal(JSON.parse(raw).soundMuted, true);
  assert.equal(parseSettings(raw).soundMuted, true);
  assert.equal(
    parseSettings(serializeSettings({ ...DEFAULT_SETTINGS, soundMuted: false }, 124)).soundMuted,
    false,
  );
  assert.equal(parseSettings(JSON.stringify(legacyObject)).soundMuted, false);
  assert.equal(parseLegacySettings('{"music":true,"sound":false}').soundMuted, false);
});

test('normalizeProgress: чинит мусор, клампы, канонические id и записи', () => {
  const normalized = normalizeProgress({
    version: 7,
    updatedAt: 123,
    playerLevel: 0,
    playerXp: -50,
    claimedProgressLevels: [3, 3, 0, -1, 2.9, '4', 10001, 5],
    coins: 123.9,
    parts: 'many',
    gems: 7,
    currentCampaignLevel: 99,
    maxCompletedLevel: -5,
    winStreak: 2,
    bestWinStreak: 0,
    chestWinsProgress: 9,
    lastFreeChestAt: 12345,
    freeChestBattles: -2,
    selectedTankId: 'unknown_tank',
    selectedWeaponId: 'blizzard',
    tanks: {
      avanguard: {
        id: 'hacked',
        unlocked: false,
        level: 999,
        stars: 0,
        cards: -5,
        weaponLevels: {
          bazooka: 99,
          grenade: -3,
          laser: 4.7,
          unknown: 5,
        },
      },
      cryo: {
        id: 'cryo',
        unlocked: true,
        level: '5',
        stars: 12,
        cards: 3,
        weaponLevels: { bazooka: 2, unknown: 5 },
      },
      unknown: { unlocked: true, level: 20 },
    },
    achievements: {
      sniper: { progress: -4, claimed: 'yes' },
      collector: { progress: 2.8, claimed: true },
      unknown: { progress: 100, claimed: true },
    },
    records: {
      level_1: 1500.9,
      level_2: -5,
      level_30: 42,
      level_31: 10,
      level_0: 10,
      level_01: 10,
      bad: 20,
      level_3: 'x',
    },
    shop: {
      refreshAt: -10,
      battlesSinceRefresh: 9,
      cards: [
        {
          id: ' card1 ',
          kind: 'tank_cards',
          tankId: 'cryo',
          weaponId: 'bazooka',
          amount: 0,
          price: -5,
          purchased: 1,
        },
        {
          id: 'card2',
          kind: 'weapon_cards',
          tankId: 'avanguard',
          weaponId: 'laser',
          amount: 2,
          price: 100,
          purchased: true,
        },
        {
          id: 'card3',
          kind: 'weapon_cards',
          tankId: 'cryo',
          weaponId: 'laser',
          amount: 2,
          price: 100,
        },
        {
          id: 'card4',
          kind: 'tank_cards',
          tankId: 'groza',
          amount: 3,
          price: 50,
        },
        {
          id: 'card5',
          kind: 'tank_cards',
          tankId: 'titan',
          amount: 1,
          price: 10,
        },
      ],
    },
  });

  assert.equal(normalized.playerLevel, 1);
  assert.equal(normalized.playerXp, 0);
  assert.deepEqual(normalized.claimedProgressLevels, [3, 2, 5]);
  assert.equal(normalized.coins, 123);
  assert.equal(normalized.parts, 0);
  assert.equal(normalized.gems, 7);
  assert.equal(normalized.currentCampaignLevel, 30);
  assert.equal(normalized.maxCompletedLevel, 0);
  assert.equal(normalized.winStreak, 2);
  assert.equal(normalized.bestWinStreak, 2);
  assert.equal(normalized.chestWinsProgress, 4);
  assert.equal(normalized.lastFreeChestAt, 12345);
  assert.equal(normalized.freeChestBattles, 0);
  assert.equal(normalized.selectedTankId, 'avanguard');
  assert.equal(normalized.selectedWeaponId, 'bazooka');

  assert.deepEqual(Object.keys(normalized.tanks).sort(), [...TANK_IDS].sort());
  assert.deepEqual(normalized.tanks.avanguard, {
    id: 'avanguard',
    unlocked: true,
    level: 20,
    stars: 1,
    cards: 0,
    weaponLevels: {
      bazooka: 5,
      grenade: 0,
      airstrike: 0,
      shotgun: 0,
      mortar: 0,
      laser: 4,
    },
  });
  assert.deepEqual(normalized.tanks.cryo, {
    id: 'cryo',
    unlocked: true,
    level: 1,
    stars: 5,
    cards: 3,
    weaponLevels: {
      bazooka: 2,
      grenade: 0,
      ice_shell: 0,
      shotgun: 0,
      frost_mine: 0,
      blizzard: 0,
    },
  });
  assert.equal(normalized.tanks.inferno.unlocked, false);
  assert.equal(normalized.tanks.groza.level, 1);
  assert.equal(normalized.tanks.groza.stars, 1);

  assert.deepEqual(Object.keys(normalized.achievements).sort(), [
    'acid_bath',
    'collector',
    'demolitionist',
    'sniper',
  ]);
  assert.deepEqual(normalized.achievements.sniper, { progress: 0, claimed: false });
  assert.deepEqual(normalized.achievements.collector, { progress: 2, claimed: true });
  assert.deepEqual(normalized.achievements.acid_bath, { progress: 0, claimed: false });

  assert.deepEqual(normalized.records, { level_1: 1500, level_30: 42 });

  assert.equal(normalized.shop.refreshAt, 0);
  assert.equal(normalized.shop.battlesSinceRefresh, 3);
  assert.equal(normalized.shop.cards.length, 3);
  assert.deepEqual(normalized.shop.cards[0], {
    id: 'card1',
    kind: 'tank_cards',
    tankId: 'cryo',
    amount: 1,
    price: 0,
    purchased: false,
  });
  assert.equal('weaponId' in normalized.shop.cards[0], false);
  assert.deepEqual(normalized.shop.cards[1], {
    id: 'card2',
    kind: 'weapon_cards',
    tankId: 'avanguard',
    weaponId: 'laser',
    amount: 2,
    price: 100,
    purchased: true,
  });
  assert.equal(normalized.shop.cards[2].id, 'card4');
  assert.deepEqual(
    Object.keys(normalized).sort(),
    Object.keys(createDefaultProgress()).sort(),
  );
});

test('normalizeProgress: частично валидный объект сохраняет валидные поля', () => {
  const partial = normalizeProgress({ coins: 42 });
  assert.equal(partial.coins, 42);
  assert.equal(partial.playerLevel, 1);
  assert.equal(partial.tanks.avanguard.unlocked, true);
  assert.equal(partial.tanks.cryo.unlocked, false);
  assert.equal(Object.keys(partial.tanks).length, 5);

  const invalidSelection = normalizeProgress({
    selectedTankId: 'cryo',
    selectedWeaponId: 'ice_shell',
  });
  assert.equal(invalidSelection.selectedTankId, 'avanguard');
  assert.equal(invalidSelection.selectedWeaponId, 'bazooka');

  const validSelection = normalizeProgress({
    selectedTankId: 'cryo',
    selectedWeaponId: 'ice_shell',
    tanks: { cryo: { unlocked: true } },
  });
  assert.equal(validSelection.selectedTankId, 'cryo');
  assert.equal(validSelection.selectedWeaponId, 'ice_shell');
  assert.equal(validSelection.tanks.cryo.unlocked, true);
});

test('сериализация: version/updatedAt в корне, компактный JSON, UTF-8 длина', () => {
  const rawSettings = serializeSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.5 }, 1717171717171);
  assert.equal(/\s/.test(rawSettings), false);
  const parsedSettings = JSON.parse(rawSettings);
  assert.equal(parsedSettings.version, 1);
  assert.equal(parsedSettings.updatedAt, 1717171717171);
  assert.equal(parsedSettings.musicVolume, 0.5);
  assert.equal(utf8ByteLength(rawSettings), Buffer.byteLength(rawSettings, 'utf8'));

  const rawProgress = serializeProgress(createDefaultProgress(), 123);
  assert.equal(/\s/.test(rawProgress), false);
  const parsedProgress = JSON.parse(rawProgress);
  assert.equal(parsedProgress.version, 1);
  assert.equal(parsedProgress.updatedAt, 123);
  assert.equal(utf8ByteLength(rawProgress), Buffer.byteLength(rawProgress, 'utf8'));
  assert.equal(utf8ByteLength('привет'), 12);
});

test('максимальное валидное состояние сериализуется меньше 4096 байт', () => {
  const maxState = createMaxValidProgress();
  const raw = serializeProgress(maxState, 1700000000000);
  const bytes = utf8ByteLength(raw);
  assert.ok(bytes < STORAGE_LIMIT_BYTES, `ожидалось < ${STORAGE_LIMIT_BYTES}, получено ${bytes}`);
  const parsed = JSON.parse(raw);
  assert.equal(parsed.version, 1);
  assert.equal(parsed.updatedAt, 1700000000000);
  assert.equal(Object.keys(parsed.tanks).length, 5);
  assert.equal(Object.keys(parsed.records).length, 30);
  assert.equal(parsed.shop.cards.length, 3);
  assert.deepEqual(normalizeProgress(parsed), maxState);
});

test('лимит 4096: превышение → лог, не отправляется в VK, копия в localStorage', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const storage = new StorageService({
    bridge,
    local,
    isVk: true,
    now: () => 111,
  });
  await storage.init();
  bridge.calls.length = 0;

  const huge = createDefaultProgress();
  huge.claimedProgressLevels = Array.from({ length: 1500 }, (_, index) => index + 1);
  assert.ok(utf8ByteLength(serializeProgress(huge, 111)) > STORAGE_LIMIT_BYTES);

  const capture = captureConsoleError();
  try {
    await storage.saveProgress(huge);
  } finally {
    capture.restore();
  }

  assert.match(capture.messages.join('\n'), /exceeds 4096 bytes/);
  assert.equal(
    bridge.calls.filter((call) => call.method === 'VKWebAppStorageSet').length,
    0,
  );
  const saved = JSON.parse(local.getItem(STORAGE_KEYS.progress));
  assert.equal(saved.claimedProgressLevels.length, 1500);
  assert.equal(saved.version, 1);
  assert.equal(saved.updatedAt, 111);
});

test('SecurityError в localStorage не роняет игру (локальный режим)', async () => {
  const throwingLocal = {
    getItem() {
      throw new Error('SecurityError: denied');
    },
    setItem() {
      throw new Error('SecurityError: denied');
    },
  };
  const storage = new StorageService({
    bridge: createBridgeMock(),
    local: throwingLocal,
    isVk: false,
  });

  const capture = captureConsoleError();
  try {
    await storage.init();
    assert.deepEqual(await storage.loadSettings(), DEFAULT_SETTINGS);
    assert.deepEqual(await storage.loadProgress(), createDefaultProgress());
    await storage.saveProgress(createDefaultProgress());
    const pending = storage.saveSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.1 });
    await storage.flush();
    await pending;
  } finally {
    capture.restore();
  }

  assert.match(capture.messages.join('\n'), /localStorage\.getItem failed/);
  assert.match(capture.messages.join('\n'), /localStorage\.setItem failed/);
});

test('VK StorageSet reject + SecurityError localStorage: игра не падает', async () => {
  const throwingLocal = {
    getItem() {
      throw new Error('SecurityError: denied');
    },
    setItem() {
      throw new Error('SecurityError: denied');
    },
  };
  const storage = new StorageService({
    bridge: createBridgeMock({ failSet: true }),
    local: throwingLocal,
    isVk: true,
  });

  const capture = captureConsoleError();
  try {
    await storage.init();
    await storage.saveProgress(createDefaultProgress());
  } finally {
    capture.restore();
  }

  assert.match(capture.messages.join('\n'), /VKWebAppStorageGet|localStorage\.getItem failed/);
  assert.match(capture.messages.join('\n'), /VKWebAppStorageSet failed/);
  assert.match(capture.messages.join('\n'), /localStorage\.setItem failed/);
});

test('SecurityError при доступе к window.localStorage: конструктор не падает', async () => {
  const fakeWindow = {
    get localStorage() {
      throw new Error('SecurityError: denied');
    },
  };
  await withGlobal('window', fakeWindow, async () => {
    const capture = captureConsoleError();
    try {
      const storage = new StorageService({ bridge: createBridgeMock(), isVk: false });
      await storage.init();
      assert.deepEqual(await storage.loadProgress(), createDefaultProgress());
      await storage.saveProgress(createDefaultProgress());
    } finally {
      capture.restore();
    }
  });
});

test('resetProgress: сбрасывает кэш и пишет default-прогресс в VK', async () => {
  const bridge = createBridgeMock();
  const local = createMemoryLocal();
  const storage = new StorageService({
    bridge,
    local,
    isVk: true,
    now: () => 555,
  });
  await storage.init();

  const saved = createDefaultProgress();
  saved.coins = 777;
  saved.tanks.avanguard.level = 10;
  await storage.saveProgress(saved);
  assert.equal((await storage.loadProgress()).coins, 777);

  await storage.resetProgress();
  const setCalls = bridge.calls.filter(
    (call) => call.method === 'VKWebAppStorageSet',
  );
  const last = setCalls[setCalls.length - 1];
  assert.equal(last.params.key, STORAGE_KEYS.progress);
  const raw = JSON.parse(last.params.value);
  assert.equal(raw.coins, 0);
  assert.equal(raw.version, 1);
  assert.equal(raw.updatedAt, 555);
  assert.deepEqual(await storage.loadProgress(), createDefaultProgress());
});

test('resetProgress: в локальном режиме пишет default в localStorage', async () => {
  const saved = createDefaultProgress();
  saved.coins = 500;
  const local = createMemoryLocal({
    [STORAGE_KEYS.progress]: serializeProgress(saved, 1),
    [STORAGE_KEYS.settings]: serializeSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.3 }, 1),
  });
  const storage = new StorageService({
    bridge: createBridgeMock(),
    local,
    isVk: false,
    now: () => 888,
  });
  await storage.init();
  assert.equal((await storage.loadProgress()).coins, 500);

  await storage.resetProgress();
  const stored = JSON.parse(local.getItem(STORAGE_KEYS.progress));
  assert.equal(stored.coins, 0);
  assert.equal(stored.version, 1);
  assert.equal(stored.updatedAt, 888);
  assert.deepEqual(await storage.loadProgress(), createDefaultProgress());
  assert.equal(JSON.parse(local.getItem(STORAGE_KEYS.settings)).musicVolume, 0.3);
});

test('миграция старого ключа toptanks.settings.v1 при пустом game_settings', async () => {
  const legacy = JSON.stringify({ music: false, sound: true, shake: false });
  const local = createMemoryLocal({ [LEGACY_SETTINGS_KEY]: legacy });
  const storage = new StorageService({
    bridge: createBridgeMock(),
    local,
    isVk: false,
  });
  await storage.init();
  const settings = await storage.loadSettings();
  assert.equal(settings.musicVolume, 0);
  assert.equal(settings.sfxVolume, DEFAULT_SETTINGS.sfxVolume);
  assert.equal(settings.shake, false);
  assert.equal(settings.language, DEFAULT_SETTINGS.language);
  assert.equal(settings.vibration, DEFAULT_SETTINGS.vibration);

  const localWithNew = createMemoryLocal({
    [LEGACY_SETTINGS_KEY]: legacy,
    [STORAGE_KEYS.settings]: serializeSettings(
      { ...DEFAULT_SETTINGS, musicVolume: 0.15 },
      1,
    ),
  });
  const storage2 = new StorageService({
    bridge: createBridgeMock(),
    local: localWithNew,
    isVk: false,
  });
  await storage2.init();
  assert.equal((await storage2.loadSettings()).musicVolume, 0.15);

  assert.equal(parseLegacySettings('{bad'), null);
  assert.equal(parseLegacySettings('{}'), null);
  assert.deepEqual(parseLegacySettings('{"music":true,"sound":false}'), {
    ...createDefaultSettings(),
    sfxVolume: 0,
  });
});

test('isVkEnvironment: безопасно без window, определяет VK по URL-параметрам', async () => {
  assert.equal(isVkEnvironment(), false);
  await withGlobal(
    'window',
    { location: { search: '?vk_app_id=123&vk_platform=desktop', hash: '' } },
    async () => {
      assert.equal(isVkEnvironment(), true);
    },
  );
  await withGlobal(
    'window',
    { location: { search: '?foo=bar', hash: '' } },
    async () => {
      assert.equal(isVkEnvironment(), false);
    },
  );
  await withGlobal(
    'window',
    { location: { search: '', hash: '#vk_user_id=42' } },
    async () => {
      assert.equal(isVkEnvironment(), true);
    },
  );
  await withGlobal(
    'window',
    { location: { search: '', hash: '#/campaign' } },
    async () => {
      assert.equal(isVkEnvironment(), false);
    },
  );
});

test('pagehide и visibilitychange(hidden) сбрасывают отложенные настройки', async () => {
  const fakeWindow = createFakeWindow();
  const fakeDocument = createFakeTarget();
  fakeDocument.visibilityState = 'visible';

  await withGlobal('window', fakeWindow, async () => {
    await withGlobal('document', fakeDocument, async () => {
      const local = createMemoryLocal();
      const storage = new StorageService({
        bridge: createBridgeMock(),
        local,
        isVk: false,
        debounceMs: 600000,
        now: () => 4242,
      });
      try {
        await storage.init();

        const first = storage.saveSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.11 });
        assert.equal(local.getItem(STORAGE_KEYS.settings), null);
        fakeWindow.dispatch('pagehide');
        await sleep(0);
        await first;
        assert.equal(
          JSON.parse(local.getItem(STORAGE_KEYS.settings)).musicVolume,
          0.11,
        );

        const second = storage.saveSettings({ ...DEFAULT_SETTINGS, musicVolume: 0.22 });
        fakeDocument.visibilityState = 'visible';
        fakeDocument.dispatch('visibilitychange');
        await sleep(0);
        assert.equal(
          JSON.parse(local.getItem(STORAGE_KEYS.settings)).musicVolume,
          0.11,
        );

        fakeDocument.visibilityState = 'hidden';
        fakeDocument.dispatch('visibilitychange');
        await sleep(0);
        await second;
        assert.equal(
          JSON.parse(local.getItem(STORAGE_KEYS.settings)).musicVolume,
          0.22,
        );
      } finally {
        await storage.flush();
      }
    });
  });
});

test('normalizeProgress: новые поля лута/скинов/рекламы чистятся, клампятся и канонизируются', () => {
  const normalized = normalizeProgress({
    pendingChests: ['rare', 'bogus', 'legendary'],
    adChestsClaimedToday: 99,
    adChestDate: 'bad-date',
    pityCounter: -3,
    unlockedSkins: {
      avanguard: ['golden', 'bogus', 'camo', 'camo'],
      cryo: 7,
      inferno: 1,
      titan: 0,
      groza: -5,
    },
    selectedSkins: {
      avanguard: 'camo',
      cryo: 2,
      inferno: 'golden',
      titan: 'neon',
      groza: 99,
    },
    tanks: { avanguard: { stars: 5 } },
  });

  assert.deepEqual(normalized.pendingChests, ['rare', 'legendary']);
  assert.equal(normalized.adChestsClaimedToday, AD_CHEST_DAILY_LIMIT);
  assert.equal(normalized.adChestDate, '');
  assert.equal(normalized.pityCounter, 0);

  assert.deepEqual(normalized.unlockedSkins.avanguard, ['default', 'camo', 'golden']);
  assert.deepEqual(normalized.unlockedSkins.cryo, ['default', 'camo', 'neon', 'golden']);
  assert.deepEqual(normalized.unlockedSkins.inferno, ['default', 'camo']);
  assert.deepEqual(normalized.unlockedSkins.titan, ['default']);
  assert.deepEqual(normalized.unlockedSkins.groza, ['default']);

  assert.equal(normalized.selectedSkins.avanguard, 'camo');
  assert.equal(normalized.selectedSkins.cryo, 'neon');
  assert.equal(normalized.selectedSkins.inferno, 'default');
  assert.equal(normalized.selectedSkins.titan, 'default');
  assert.equal(normalized.selectedSkins.groza, 'default');

  // Компактная строка pendingChests: неизвестные коды пропускаются, лимит соблюдается.
  const compact = normalizeProgress({ pendingChests: 'b?rllx' + 'e'.repeat(30) });
  assert.equal(compact.pendingChests.length, MAX_PENDING_CHESTS);
  assert.deepEqual(compact.pendingChests.slice(0, 5), [
    'basic',
    'rare',
    'legendary',
    'legendary',
    'epic',
  ]);
  assert.equal(normalizeProgress({ pendingChests: 42 }).pendingChests.length, 0);
  assert.equal(
    normalizeProgress({ pendingChests: Array(30).fill('epic') }).pendingChests.length,
    MAX_PENDING_CHESTS,
  );

  const clamped = normalizeProgress({
    adChestsClaimedToday: -5,
    adChestDate: '2026-01-02',
    pityCounter: 99,
    unlockedSkins: {},
    selectedSkins: {},
  });
  assert.equal(clamped.adChestsClaimedToday, 0);
  assert.equal(clamped.adChestDate, '2026-01-02');
  assert.equal(clamped.pityCounter, PITY_THRESHOLD);
  assert.deepEqual(clamped.unlockedSkins.avanguard, ['default']);
  assert.equal(clamped.selectedSkins.avanguard, 'default');
});

test('компактное сохранение новых полей: формат, round-trip и отсутствие legacy', () => {
  const progress = createDefaultProgress();
  const rawDefault = JSON.parse(serializeProgress(progress, 1));
  assert.equal(rawDefault.pendingChests, '');
  assert.equal('lastFreeChestAt' in rawDefault, false);
  assert.equal('freeChestBattles' in rawDefault, false);
  assert.equal('unlockedSkins' in rawDefault, false);
  assert.equal('selectedSkins' in rawDefault, false);
  assert.equal('adChestsClaimedToday' in rawDefault, false);
  assert.equal('adChestDate' in rawDefault, false);
  assert.equal('pityCounter' in rawDefault, false);
  assert.deepEqual(normalizeProgress(rawDefault), progress);

  const rich = createDefaultProgress();
  rich.pendingChests = ['basic', 'rare', 'legendary'];
  rich.unlockedSkins.avanguard = ['default', 'camo', 'neon'];
  rich.unlockedSkins.inferno = ['default', 'neon'];
  rich.unlockedSkins.titan = ['default', 'golden'];
  rich.selectedSkins.avanguard = 'neon';
  rich.selectedSkins.titan = 'golden';
  rich.adChestsClaimedToday = 2;
  rich.adChestDate = '2026-12-22';
  rich.pityCounter = 3;

  const rawRich = JSON.parse(serializeProgress(rich, 2));
  assert.equal(rawRich.pendingChests, 'brl');
  assert.deepEqual(rawRich.unlockedSkins, { avanguard: 3, inferno: 2, titan: 4 });
  assert.deepEqual(rawRich.selectedSkins, { avanguard: 2, titan: 3 });
  assert.equal(rawRich.adChestsClaimedToday, 2);
  assert.equal(rawRich.adChestDate, '2026-12-22');
  assert.equal(rawRich.pityCounter, 3);
  assert.equal('lastFreeChestAt' in rawRich, false);
  assert.equal('freeChestBattles' in rawRich, false);
  assert.deepEqual(normalizeProgress(rawRich), normalizeProgress(rich));
  assert.deepEqual(parseProgress(JSON.stringify(rawRich)), normalizeProgress(rich));

  // Legacy-поля бесплатного сундука в JSON не пишутся, но normalize их по-прежнему читает.
  const legacy = { ...rich, lastFreeChestAt: 999, freeChestBattles: 2 };
  const rawLegacy = JSON.parse(serializeProgress(legacy, 3));
  assert.equal('lastFreeChestAt' in rawLegacy, false);
  assert.equal('freeChestBattles' in rawLegacy, false);
  const parsedLegacy = normalizeProgress(rawLegacy);
  assert.equal(parsedLegacy.lastFreeChestAt, 0);
  assert.equal(parsedLegacy.freeChestBattles, 0);
});
