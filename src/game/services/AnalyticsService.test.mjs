// Unit-тесты AnalyticsService: безопасная отправка событий в VK через VK Bridge
// и отсутствие сетевых вызовов вне VK-окружения.
import test from 'node:test';
import assert from 'node:assert/strict';

import { analytics, setAnalyticsBridgeLoaderForTests } from './AnalyticsService.ts';

async function waitForAsyncWork() {
  await new Promise((resolve) => setImmediate(resolve));
}

async function withWindow(windowValue, run) {
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const previousWindow = globalThis.window;
  if (windowValue === undefined) {
    delete globalThis.window;
  } else {
    globalThis.window = windowValue;
  }
  try {
    return await run();
  } finally {
    if (hadWindow) {
      globalThis.window = previousWindow;
    } else {
      delete globalThis.window;
    }
  }
}

async function withUserAgent(userAgent, run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent },
    configurable: true,
    writable: true,
  });
  try {
    return await run();
  } finally {
    if (descriptor) {
      Object.defineProperty(globalThis, 'navigator', descriptor);
    } else {
      delete globalThis.navigator;
    }
  }
}

test('track не падает без window и вне VK не создаёт транспорт и не пишет в консоль', async () => {
  let loadCalls = 0;
  const messages = [];
  const prevWarn = console.warn;
  const prevError = console.error;
  console.warn = (...args) => messages.push(args);
  console.error = (...args) => messages.push(args);
  setAnalyticsBridgeLoaderForTests(async () => {
    loadCalls += 1;
    return null;
  });
  try {
    await withWindow(undefined, async () => {
      assert.equal(analytics.track('battle_start', { level_id: 'level_1' }), undefined);
    });

    await withWindow({}, async () => {
      assert.doesNotThrow(() => analytics.track('battle_end', { result: 'win' }));
    });

    const guardedWindow = new Proxy(
      { location: { search: '?foo=1', hash: '#bar' } },
      {
        get(target, prop) {
          if (prop === 'location') return target.location;
          throw new Error(`unexpected window access: ${String(prop)}`);
        },
      },
    );
    await withWindow(guardedWindow, async () => {
      assert.doesNotThrow(() => analytics.track('chest_opened', { kind: 'battle' }));
      await waitForAsyncWork();
    });

    assert.equal(loadCalls, 0);
    assert.equal(messages.length, 0);
  } finally {
    console.warn = prevWarn;
    console.error = prevError;
    setAnalyticsBridgeLoaderForTests();
  }
});

test('track в VK-окружении отправляет VKWebAppTrackEvent и не блокирует вызов', async () => {
  const calls = [];
  let loadCalls = 0;
  setAnalyticsBridgeLoaderForTests(async () => {
    loadCalls += 1;
    return {
      send(method, params) {
        calls.push([method, params]);
        return Promise.resolve({ result: true });
      },
    };
  });
  try {
    await withWindow(
      { location: { search: '?vk_app_id=123&vk_user_id=42&vk_platform=desktop', hash: '' } },
      async () => {
        const result = analytics.track('level_win', {
          level_id: 'level_1',
          phase: 1,
          tutorial: false,
        });
        assert.equal(result, undefined);
        assert.equal(calls.length, 0);
        await waitForAsyncWork();
      },
    );

    await withWindow({ location: { search: '', hash: '#vk_user_id=42' } }, async () => {
      analytics.track('tutorial_start');
      await waitForAsyncWork();
    });

    await withWindow({ location: { search: '', hash: '' } }, async () => {
      await withUserAgent('Mozilla/5.0 VKAndroidApp/8.0', async () => {
        analytics.track('battle_start', { level_id: 'level_1' });
        await waitForAsyncWork();
      });
    });

    assert.equal(loadCalls, 1);
    assert.deepEqual(calls, [
      [
        'VKWebAppTrackEvent',
        {
          event_name: 'level_win',
          event_params: { level_id: 'level_1', phase: 1, tutorial: false },
        },
      ],
      ['VKWebAppTrackEvent', { event_name: 'tutorial_start', event_params: {} }],
      [
        'VKWebAppTrackEvent',
        { event_name: 'battle_start', event_params: { level_id: 'level_1' } },
      ],
    ]);
  } finally {
    setAnalyticsBridgeLoaderForTests();
  }
});

test('track гасит отказы bridge и ошибки загрузки без unhandled rejection', async () => {
  const messages = [];
  const rejections = [];
  const prevWarn = console.warn;
  const prevError = console.error;
  const onUnhandledRejection = (reason) => rejections.push(reason);
  console.warn = (...args) => messages.push(args);
  console.error = (...args) => messages.push(args);
  process.on('unhandledRejection', onUnhandledRejection);
  try {
    setAnalyticsBridgeLoaderForTests(async () => ({
      send() {
        return Promise.reject(new Error('track rejected'));
      },
    }));
    await withWindow({ location: { search: '?vk_app_id=123', hash: '' } }, async () => {
      assert.doesNotThrow(() => analytics.track('battle_start'));
      await waitForAsyncWork();
    });

    setAnalyticsBridgeLoaderForTests(async () => ({
      send() {
        throw new Error('track failed synchronously');
      },
    }));
    await withWindow({ location: { search: '', hash: '#vk_user_id=42' } }, async () => {
      assert.doesNotThrow(() => analytics.track('battle_end', { result: 'lose' }));
      await waitForAsyncWork();
    });

    setAnalyticsBridgeLoaderForTests(async () => {
      throw new Error('bridge import failed');
    });
    await withWindow({ location: { search: '?vk_platform=mobile', hash: '' } }, async () => {
      assert.doesNotThrow(() => analytics.track('chest_opened', { kind: 'battle' }));
      await waitForAsyncWork();
    });

    assert.equal(rejections.length, 0);
    assert.equal(messages.length, 0);
  } finally {
    process.off('unhandledRejection', onUnhandledRejection);
    console.warn = prevWarn;
    console.error = prevError;
    setAnalyticsBridgeLoaderForTests();
  }
});
