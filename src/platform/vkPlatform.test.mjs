// Unit-тесты платформенного слоя ВК (node --test, без реального DOM/VK SDK).
// Запуск: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  VK_AD_INTERSTITIAL_COOLDOWN_MS,
  addToFavorites,
  applyVkInsets,
  canShowInterstitial,
  getGameShareLink,
  initVkPlatform,
  isVkWebView,
  parseVkInsets,
  resetInterstitialCooldownForTests,
  resetVkPlatformForTests,
  setVkPlatformBridgeForTests,
  shareGame,
  showInterstitialAd,
  showInviteBox,
  showLeaderBoardBox,
  showRewardedAd,
  waitForVkPlatformReady,
} from './vkPlatform.ts';

function createFakeBridge(handler = () => Promise.resolve({ result: true })) {
  const calls = [];
  const listeners = new Set();
  const bridge = {
    send(method, ...args) {
      const params = args.length > 0 ? args[0] : undefined;
      calls.push({ method, params });
      return handler(method, params);
    },
    subscribe(listener) {
      listeners.add(listener);
    },
    unsubscribe(listener) {
      listeners.delete(listener);
    },
    emit(type, data) {
      for (const listener of [...listeners]) {
        listener({ detail: { type, data } });
      }
    },
  };
  return {
    bridge,
    calls,
    listeners,
    resetCalls() {
      calls.length = 0;
    },
  };
}

async function withPlatform(bridge, options, run) {
  setVkPlatformBridgeForTests(bridge, options);
  try {
    await run();
  } finally {
    resetVkPlatformForTests();
  }
}

function createHooks() {
  const counters = { start: 0, end: 0 };
  return {
    counters,
    options: {
      onAdStart: () => {
        counters.start += 1;
      },
      onAdEnd: () => {
        counters.end += 1;
      },
    },
  };
}

function createFakeDocumentForInsets() {
  const values = new Map();
  const style = {
    setProperty(name, value) {
      values.set(name, value);
    },
    getPropertyValue(name) {
      return values.get(name) ?? '';
    },
  };
  let resizeCount = 0;
  const win = {
    dispatchEvent(event) {
      if (event && event.type === 'resize') resizeCount += 1;
      return true;
    },
  };
  return {
    doc: { documentElement: { style }, defaultView: win },
    style,
    getResizeCount: () => resizeCount,
  };
}

test('initVkPlatform: порядок Init → SetViewSettings → SetSwipeSettings и точные параметры', async () => {
  const fake = createFakeBridge();
  await withPlatform(fake.bridge, { isVk: true }, async () => {
    await initVkPlatform();
    assert.deepEqual(
      fake.calls.map((call) => call.method),
      ['VKWebAppInit', 'VKWebAppSetViewSettings', 'VKWebAppSetSwipeSettings'],
    );
    assert.equal(fake.calls[0].params, undefined);
    assert.deepEqual(fake.calls[1].params, {
      status_bar_style: 'light',
      action_bar_color: '#0f172a',
      navigation_bar_color: '#0f172a',
    });
    assert.deepEqual(fake.calls[2].params, { history: false });
  });
});

test('init идемпотентен, waitForVkPlatformReady запускает init при необходимости', async () => {
  const fake = createFakeBridge();
  await withPlatform(fake.bridge, { isVk: true }, async () => {
    await waitForVkPlatformReady();
    assert.equal(fake.calls.filter((call) => call.method === 'VKWebAppInit').length, 1);
    await initVkPlatform();
    await waitForVkPlatformReady();
    assert.equal(fake.calls.filter((call) => call.method === 'VKWebAppInit').length, 1);
    assert.equal(fake.calls.length, 3);
  });
});

test('ошибка VKWebAppInit не роняет init, настройки всё равно отправляются', async () => {
  const fake = createFakeBridge((method) => {
    if (method === 'VKWebAppInit') return Promise.reject(new Error('outside VK'));
    return Promise.resolve({ result: true });
  });
  await withPlatform(fake.bridge, { isVk: true }, async () => {
    await initVkPlatform();
    assert.deepEqual(
      fake.calls.map((call) => call.method),
      ['VKWebAppInit', 'VKWebAppSetViewSettings', 'VKWebAppSetSwipeSettings'],
    );
  });
});

test('зависший VKWebAppInit не вешает init благодаря таймауту', async () => {
  const fake = createFakeBridge((method) => {
    if (method === 'VKWebAppInit') return new Promise(() => {});
    return Promise.resolve({ result: true });
  });
  await withPlatform(fake.bridge, { isVk: true, initTimeoutMs: 20 }, async () => {
    const started = Date.now();
    await initVkPlatform();
    const elapsed = Date.now() - started;
    assert.ok(elapsed < 500, `init должен завершиться по таймауту, elapsed=${elapsed}`);
    assert.deepEqual(
      fake.calls.map((call) => call.method),
      ['VKWebAppInit', 'VKWebAppSetViewSettings', 'VKWebAppSetSwipeSettings'],
    );
  });
});

test('parseVkInsets: валидные числа >= 0, некорректные поля обнуляются, пустой результат → null', () => {
  assert.deepEqual(parseVkInsets({ top: 44, right: 0, bottom: 34, left: 12.5 }), {
    top: 44,
    right: 0,
    bottom: 34,
    left: 12.5,
  });
  assert.deepEqual(parseVkInsets({ top: -5, right: Number.NaN, bottom: '10', left: 8 }), {
    top: 0,
    right: 0,
    bottom: 0,
    left: 8,
  });
  assert.deepEqual(parseVkInsets({ top: 0 }), { top: 0, right: 0, bottom: 0, left: 0 });
  assert.equal(parseVkInsets({ top: -1, bottom: Number.NaN }), null);
  assert.equal(parseVkInsets(null), null);
  assert.equal(parseVkInsets('insets'), null);
});

test('applyVkInsets пишет CSS-переменные и шлёт resize только при изменении', () => {
  const fake = createFakeDocumentForInsets();
  assert.equal(applyVkInsets(null, fake.doc), false);
  assert.equal(applyVkInsets({ top: -1, bottom: Number.NaN }, fake.doc), false);
  assert.equal(fake.getResizeCount(), 0);

  assert.equal(applyVkInsets({ top: 44, right: 0, bottom: 34, left: 12 }, fake.doc), true);
  assert.equal(fake.style.getPropertyValue('--vk-inset-top'), '44px');
  assert.equal(fake.style.getPropertyValue('--vk-inset-right'), '0px');
  assert.equal(fake.style.getPropertyValue('--vk-inset-bottom'), '34px');
  assert.equal(fake.style.getPropertyValue('--vk-inset-left'), '12px');
  assert.equal(fake.getResizeCount(), 1);

  assert.equal(applyVkInsets({ top: 44, right: 0, bottom: 34, left: 12 }, fake.doc), false);
  assert.equal(fake.getResizeCount(), 1);

  assert.equal(applyVkInsets({ top: 0, right: 0, bottom: 0, left: 0 }, fake.doc), true);
  assert.equal(fake.style.getPropertyValue('--vk-inset-top'), '0px');
  assert.equal(fake.getResizeCount(), 2);
});

test('события UpdateConfig/UpdateInsets обновляют переменные, подписка снимается при reset', async () => {
  const fake = createFakeBridge();
  const fakeDoc = createFakeDocumentForInsets();
  const hadDocument = Object.prototype.hasOwnProperty.call(globalThis, 'document');
  const previousDocument = globalThis.document;
  globalThis.document = fakeDoc.doc;
  try {
    setVkPlatformBridgeForTests(fake.bridge, { isVk: true });
    try {
      await initVkPlatform();
      assert.equal(fake.listeners.size, 1);

      fake.bridge.emit('VKWebAppUpdateConfig', { insets: { top: 44, bottom: 34 } });
      assert.equal(fakeDoc.style.getPropertyValue('--vk-inset-top'), '44px');
      assert.equal(fakeDoc.style.getPropertyValue('--vk-inset-right'), '0px');
      assert.equal(fakeDoc.style.getPropertyValue('--vk-inset-bottom'), '34px');
      assert.equal(fakeDoc.style.getPropertyValue('--vk-inset-left'), '0px');
      assert.equal(fakeDoc.getResizeCount(), 1);

      fake.bridge.emit('VKWebAppUpdateConfig', { insets: { top: 44, bottom: 34 } });
      assert.equal(fakeDoc.getResizeCount(), 1, 'те же значения не должны слать resize повторно');

      fake.bridge.emit('VKWebAppUpdateInsets', {
        insets: { top: 10, bottom: 20, left: 30, right: 40 },
      });
      assert.equal(fakeDoc.style.getPropertyValue('--vk-inset-top'), '10px');
      assert.equal(fakeDoc.style.getPropertyValue('--vk-inset-bottom'), '20px');
      assert.equal(fakeDoc.style.getPropertyValue('--vk-inset-left'), '30px');
      assert.equal(fakeDoc.style.getPropertyValue('--vk-inset-right'), '40px');
      assert.equal(fakeDoc.getResizeCount(), 2);

      fake.bridge.emit('VKWebAppUpdateConfig', { insets: { top: -5, bottom: Number.NaN } });
      assert.equal(fakeDoc.style.getPropertyValue('--vk-inset-top'), '10px');

      resetVkPlatformForTests();
      assert.equal(fake.listeners.size, 0);
      fake.bridge.emit('VKWebAppUpdateInsets', {
        insets: { top: 99, bottom: 0, left: 0, right: 0 },
      });
      assert.equal(fakeDoc.style.getPropertyValue('--vk-inset-top'), '10px');
    } finally {
      resetVkPlatformForTests();
    }
  } finally {
    if (hadDocument) globalThis.document = previousDocument;
    else delete globalThis.document;
  }
});

test('initVkPlatform с onHiddenChange подключает lifecycle и отписывается при reset', async () => {
  const fake = createFakeBridge();
  const changes = [];
  await withPlatform(fake.bridge, { isVk: true }, async () => {
    await initVkPlatform({ onHiddenChange: (hidden) => changes.push(hidden) });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(fake.listeners.size, 2, 'подписки insets и lifecycle');
    fake.bridge.emit('VKWebAppViewHide');
    fake.bridge.emit('VKWebAppViewHide');
    assert.deepEqual(changes, [true]);
    fake.bridge.emit('VKWebAppViewRestore');
    assert.deepEqual(changes, [true, false]);
  });
  assert.equal(fake.listeners.size, 0);
});

test('isVkWebView отражает bridge.isWebView и безопасен без bridge/при ошибке', async () => {
  const fake = createFakeBridge();
  fake.bridge.isWebView = () => true;
  await withPlatform(fake.bridge, {}, async () => {
    assert.equal(await isVkWebView(), true);
  });
  fake.bridge.isWebView = () => {
    throw new Error('isWebView failed');
  };
  await withPlatform(fake.bridge, {}, async () => {
    assert.equal(await isVkWebView(), false);
  });
  const noMethod = createFakeBridge();
  await withPlatform(noMethod.bridge, {}, async () => {
    assert.equal(await isVkWebView(), false);
  });
  await withPlatform(null, {}, async () => {
    assert.equal(await isVkWebView(), false);
  });
});

test('showRewardedAd в ВК: CheckNativeAds не блокирует, result:true → rewarded:true, хуки вызваны', async () => {
  const fake = createFakeBridge((method) => {
    if (method === 'VKWebAppCheckNativeAds') return Promise.resolve({ result: false });
    if (method === 'VKWebAppShowNativeAds') return Promise.resolve({ result: true });
    return Promise.resolve({ result: true });
  });
  fake.bridge.isWebView = () => true;
  await withPlatform(fake.bridge, { isDev: false }, async () => {
    const hooks = createHooks();
    await initVkPlatform(hooks.options);
    fake.resetCalls();
    const result = await showRewardedAd();
    assert.deepEqual(result, { rewarded: true });
    assert.deepEqual(
      fake.calls.map((call) => [call.method, call.params]),
      [
        ['VKWebAppCheckNativeAds', { ad_format: 'reward' }],
        ['VKWebAppShowNativeAds', { ad_format: 'reward' }],
      ],
    );
    assert.equal(hooks.counters.start, 1);
    assert.equal(hooks.counters.end, 1);
  });
});

test('showRewardedAd в ВК: result:false/reject/check reject → rewarded:false без reject, хуки в finally', async () => {
  for (const mode of ['false', 'reject', 'check-reject']) {
    const fake = createFakeBridge((method) => {
      if (mode === 'check-reject' && method === 'VKWebAppCheckNativeAds') {
        return Promise.reject(new Error('check failed'));
      }
      if (method === 'VKWebAppShowNativeAds') {
        if (mode === 'reject') return Promise.reject(new Error('show failed'));
        return Promise.resolve({ result: false });
      }
      return Promise.resolve({ result: true });
    });
    await withPlatform(fake.bridge, { isVk: true, isDev: false }, async () => {
      const hooks = createHooks();
      await initVkPlatform(hooks.options);
      fake.resetCalls();
      const result = await showRewardedAd();
      assert.deepEqual(result, { rewarded: false });
      assert.ok(fake.calls.some((call) => call.method === 'VKWebAppShowNativeAds'));
      assert.equal(hooks.counters.start, 1);
      assert.equal(hooks.counters.end, 1);
    });
  }
});

test('showRewardedAd вне ВК: dev-имитация rewarded:true, production → false', async () => {
  const devFake = createFakeBridge();
  await withPlatform(devFake.bridge, { isVk: false, isDev: true }, async () => {
    const hooks = createHooks();
    await initVkPlatform(hooks.options);
    devFake.resetCalls();
    assert.deepEqual(await showRewardedAd(0), { rewarded: true });
    assert.equal(devFake.calls.some((call) => call.method === 'VKWebAppShowNativeAds'), false);
    assert.equal(hooks.counters.start, 1);
    assert.equal(hooks.counters.end, 1);
  });

  const prodFake = createFakeBridge();
  await withPlatform(prodFake.bridge, { isVk: false, isDev: false }, async () => {
    await initVkPlatform();
    prodFake.resetCalls();
    assert.deepEqual(await showRewardedAd(0), { rewarded: false });
    assert.equal(prodFake.calls.some((call) => call.method === 'VKWebAppShowNativeAds'), false);
  });
});

test('showRewardedAd: таймаут показа → rewarded:false без reject, хуки в finally', async () => {
  const fake = createFakeBridge((method) => {
    if (method === 'VKWebAppShowNativeAds') return new Promise(() => {});
    return Promise.resolve({ result: true });
  });
  await withPlatform(fake.bridge, { isVk: true, isDev: false, sendTimeoutMs: 20 }, async () => {
    const hooks = createHooks();
    await initVkPlatform(hooks.options);
    fake.resetCalls();
    const started = Date.now();
    const result = await showRewardedAd();
    assert.deepEqual(result, { rewarded: false });
    assert.ok(Date.now() - started < 500, 'показ должен завершиться по таймауту');
    assert.equal(hooks.counters.start, 1);
    assert.equal(hooks.counters.end, 1);
  });
});

test('showInterstitialAd: успех → true, кулдаун 180с блокирует VK-вызов, после 180с снова можно', async () => {
  let now = 1_000_000;
  const fake = createFakeBridge(() => Promise.resolve({ result: true }));
  await withPlatform(fake.bridge, { isVk: true, isDev: false, now: () => now }, async () => {
    const hooks = createHooks();
    await initVkPlatform(hooks.options);
    fake.resetCalls();

    assert.equal(await showInterstitialAd(), true);
    assert.deepEqual(
      fake.calls.map((call) => [call.method, call.params]),
      [['VKWebAppShowNativeAds', { ad_format: 'interstitial' }]],
    );
    assert.equal(hooks.counters.start, 1);
    assert.equal(hooks.counters.end, 1);

    fake.resetCalls();
    assert.equal(await showInterstitialAd(), false);
    assert.equal(fake.calls.length, 0, 'во время кулдауна VK не вызывается');
    assert.equal(hooks.counters.start, 1, 'при кулдауне хуки не вызываются');

    now += VK_AD_INTERSTITIAL_COOLDOWN_MS - 1;
    assert.equal(await showInterstitialAd(), false);
    assert.equal(fake.calls.length, 0);

    now += 1;
    assert.equal(await showInterstitialAd(), true);
    assert.equal(fake.calls.filter((call) => call.method === 'VKWebAppShowNativeAds').length, 1);
    assert.equal(hooks.counters.start, 2);
    assert.equal(hooks.counters.end, 2);
  });
});

test('showInterstitialAd: ошибка/reject → false и кулдаун обновляется после попытки', async () => {
  let now = 500_000;
  const fake = createFakeBridge((method) => {
    if (method === 'VKWebAppShowNativeAds') return Promise.reject(new Error('no fill'));
    return Promise.resolve({ result: true });
  });
  await withPlatform(fake.bridge, { isVk: true, isDev: false, now: () => now }, async () => {
    await initVkPlatform();
    fake.resetCalls();
    assert.equal(await showInterstitialAd(), false);
    assert.equal(fake.calls.length, 1);
    assert.equal(await showInterstitialAd(), false);
    assert.equal(fake.calls.length, 1, 'после попытки кулдаун не даёт спамить VK');
    now += VK_AD_INTERSTITIAL_COOLDOWN_MS;
    assert.equal(await showInterstitialAd(), false);
    assert.equal(fake.calls.length, 2);
  });
});

test('showInterstitialAd вне ВК: dev-имитация с кулдауном, production → false без VK', async () => {
  let now = 200_000;
  const devFake = createFakeBridge();
  await withPlatform(devFake.bridge, { isVk: false, isDev: true, now: () => now }, async () => {
    await initVkPlatform();
    devFake.resetCalls();
    assert.equal(await showInterstitialAd(0), true);
    assert.equal(devFake.calls.some((call) => call.method === 'VKWebAppShowNativeAds'), false);
    assert.equal(await showInterstitialAd(0), false);
    now += VK_AD_INTERSTITIAL_COOLDOWN_MS;
    assert.equal(await showInterstitialAd(0), true);
  });

  const prodFake = createFakeBridge();
  await withPlatform(prodFake.bridge, { isVk: false, isDev: false, now: () => now }, async () => {
    await initVkPlatform();
    prodFake.resetCalls();
    assert.equal(await showInterstitialAd(0), false);
    assert.equal(prodFake.calls.length, 0);
  });
});

test('canShowInterstitial: чистые границы и resetInterstitialCooldownForTests', async () => {
  assert.equal(canShowInterstitial(0, null), true);
  assert.equal(canShowInterstitial(179_999, 0), false);
  assert.equal(canShowInterstitial(180_000, 0), true);
  assert.equal(canShowInterstitial(180_001, 0), true);
  assert.equal(canShowInterstitial(Number.NaN, 0), false);

  const now = 10_000;
  const fake = createFakeBridge(() => Promise.resolve({ result: true }));
  await withPlatform(fake.bridge, { isVk: true, isDev: false, now: () => now }, async () => {
    await initVkPlatform();
    assert.equal(await showInterstitialAd(), true);
    assert.equal(canShowInterstitial(now), false);
    resetInterstitialCooldownForTests();
    assert.equal(canShowInterstitial(now), true);
    assert.equal(await showInterstitialAd(), true);
  });
});

test('соц-обёртки в ВК шлют правильные методы и нормализуют параметры', async () => {
  const fake = createFakeBridge((method) => {
    if (method === 'VKWebAppShowInviteBox') return Promise.resolve({ success: true });
    if (method === 'VKWebAppShowLeaderBoardBox') return Promise.resolve({ success: true });
    if (method === 'VKWebAppShare') return Promise.resolve([]);
    return Promise.resolve({ result: true });
  });
  await withPlatform(fake.bridge, { isVk: true, isDev: false }, async () => {
    await initVkPlatform();
    fake.resetCalls();

    assert.equal(await showInviteBox(), true);
    assert.deepEqual(fake.calls.at(-1), { method: 'VKWebAppShowInviteBox', params: {} });

    assert.equal(await addToFavorites(), true);
    assert.deepEqual(fake.calls.at(-1), { method: 'VKWebAppAddToFavorites', params: {} });

    assert.equal(await shareGame('https://vk.com/app123'), true);
    assert.deepEqual(fake.calls.at(-1), {
      method: 'VKWebAppShare',
      params: { link: 'https://vk.com/app123' },
    });

    assert.equal(await showLeaderBoardBox(12.9), true);
    assert.deepEqual(fake.calls.at(-1), {
      method: 'VKWebAppShowLeaderBoardBox',
      params: { user_result: 12 },
    });

    assert.equal(await showLeaderBoardBox(-5.5), true);
    assert.deepEqual(fake.calls.at(-1), {
      method: 'VKWebAppShowLeaderBoardBox',
      params: { user_result: 0 },
    });

    assert.equal(await showLeaderBoardBox(Number.NaN), true);
    assert.deepEqual(fake.calls.at(-1), {
      method: 'VKWebAppShowLeaderBoardBox',
      params: { user_result: 0 },
    });
  });
});

test('соц-обёртки: ошибки/false/вне ВК/без bridge → false без reject', async () => {
  const failing = createFakeBridge(() => Promise.reject(new Error('vk fail')));
  await withPlatform(failing.bridge, { isVk: true, isDev: false }, async () => {
    assert.equal(await showInviteBox(), false);
    assert.equal(await addToFavorites(), false);
    assert.equal(await shareGame('https://vk.com/app123'), false);
    assert.equal(await showLeaderBoardBox(10), false);
  });

  const falseResult = createFakeBridge((method) => {
    if (method === 'VKWebAppShowLeaderBoardBox') return Promise.resolve({ success: false });
    return Promise.resolve({ result: false });
  });
  await withPlatform(falseResult.bridge, { isVk: true, isDev: false }, async () => {
    assert.equal(await showInviteBox(), false);
    assert.equal(await addToFavorites(), false);
    assert.equal(await shareGame('https://vk.com/app123'), false);
    assert.equal(await showLeaderBoardBox(10), false);
  });

  const devOutside = createFakeBridge();
  await withPlatform(devOutside.bridge, { isVk: false, isDev: true }, async () => {
    await initVkPlatform();
    devOutside.resetCalls();
    assert.equal(await showInviteBox(), false);
    assert.equal(await addToFavorites(), false);
    assert.equal(await shareGame('https://vk.com/app123'), false);
    assert.equal(await showLeaderBoardBox(10), false);
    assert.equal(devOutside.calls.length, 0, 'вне ВК соц-методы не отправляются');
  });

  await withPlatform(null, { isVk: false, isDev: false }, async () => {
    assert.equal(await showInviteBox(), false);
    assert.equal(await addToFavorites(), false);
    assert.equal(await shareGame(), false);
    assert.equal(await showLeaderBoardBox(10), false);
  });
});

test('getGameShareLink: vk_app_id из search/hash или href без query/hash', () => {
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const previousWindow = globalThis.window;
  try {
    delete globalThis.window;
    assert.equal(getGameShareLink(), '');

    globalThis.window = {
      location: {
        search: '?vk_app_id=12345',
        hash: '',
        href: 'https://example.com/game/?vk_app_id=12345',
      },
    };
    assert.equal(getGameShareLink(), 'https://vk.com/app12345');

    globalThis.window = {
      location: {
        search: '',
        hash: '#?vk_app_id=777',
        href: 'https://example.com/game#?vk_app_id=777',
      },
    };
    assert.equal(getGameShareLink(), 'https://vk.com/app777');

    globalThis.window = {
      location: {
        search: '?foo=1',
        hash: '',
        href: 'https://example.com/game/?foo=1#bar',
      },
    };
    assert.equal(getGameShareLink(), 'https://example.com/game/');
  } finally {
    if (hadWindow) globalThis.window = previousWindow;
    else delete globalThis.window;
  }
});

test('shareGame без ссылки подставляет getGameShareLink', async () => {
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const previousWindow = globalThis.window;
  const fake = createFakeBridge(() => Promise.resolve([]));
  try {
    globalThis.window = {
      location: {
        search: '?vk_app_id=555',
        hash: '',
        href: 'https://example.com/game/?vk_app_id=555',
      },
    };
    await withPlatform(fake.bridge, { isVk: true, isDev: false }, async () => {
      await initVkPlatform();
      fake.resetCalls();
      assert.equal(await shareGame(), true);
      assert.deepEqual(fake.calls.at(-1), {
        method: 'VKWebAppShare',
        params: { link: 'https://vk.com/app555' },
      });
    });
  } finally {
    if (hadWindow) globalThis.window = previousWindow;
    else delete globalThis.window;
  }
});
