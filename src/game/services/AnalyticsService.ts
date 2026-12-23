// Единая точка аналитики TopTanks: события уходят в VK через VK Bridge (VKWebAppTrackEvent).
// Имена и типы событий — в едином реестре core/events.ts, описание целей — analyticsGoals.ts.
// Сервис безопасен в Node-тестах и вне VK: bridge лениво импортируется только в VK-окружении.

import type { AnalyticsEvent, AnalyticsParams } from '../core/events.ts';

export type { AnalyticsEvent, AnalyticsParams } from '../core/events.ts';

const VK_LAUNCH_PARAM_NAMES = ['vk_app_id', 'vk_user_id', 'vk_platform'];
const VK_UA_PATTERN = /VKAndroidApp|VKiOS|VKWebApp|VKClient/i;

interface VkBridgeLike {
  send(method: string, params?: unknown): Promise<unknown>;
}

type VkBridgeLoader = () => Promise<VkBridgeLike | null>;

function isDevMode(): boolean {
  try {
    // В Node-тестах import.meta.env отсутствует — optional chaining не падает.
    return import.meta.env?.DEV === true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBridgeLike(value: unknown): value is VkBridgeLike {
  return isRecord(value) && typeof value.send === 'function';
}

function hasVkLaunchParams(params: URLSearchParams): boolean {
  return VK_LAUNCH_PARAM_NAMES.some((name) => params.has(name));
}

/** Проверяет, запущена ли игра внутри VK Mini App (URL-параметры запуска или UA VK). */
function isVkEnvironment(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const location = window.location;
    if (location) {
      const search = typeof location.search === 'string' ? location.search : '';
      if (hasVkLaunchParams(new URLSearchParams(search))) return true;
      const hash = typeof location.hash === 'string' ? location.hash.replace(/^#/, '') : '';
      if (hash.length > 0) {
        const queryStart = hash.indexOf('?');
        const hashQuery = queryStart >= 0 ? hash.slice(queryStart + 1) : hash;
        if (hasVkLaunchParams(new URLSearchParams(hashQuery))) return true;
      }
    }
    const userAgent =
      typeof navigator !== 'undefined' && typeof navigator.userAgent === 'string'
        ? navigator.userAgent
        : '';
    return VK_UA_PATTERN.test(userAgent);
  } catch {
    return false;
  }
}

async function importVkBridge(): Promise<VkBridgeLike | null> {
  try {
    const moduleValue: unknown = await import('@vkontakte/vk-bridge');
    const moduleRecord = moduleValue as { default?: unknown };
    const candidate = moduleRecord.default ?? moduleValue;
    return isBridgeLike(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

let loadVkBridge: VkBridgeLoader = importVkBridge;
let vkBridgePromise: Promise<VkBridgeLike | null> | null = null;

/** Для тестов: подменяет загрузчик VK Bridge, чтобы не импортировать реальный SDK. */
export function setAnalyticsBridgeLoaderForTests(loader?: VkBridgeLoader): void {
  loadVkBridge = loader ?? importVkBridge;
  vkBridgePromise = null;
}

function getVkBridge(): Promise<VkBridgeLike | null> {
  if (!vkBridgePromise) {
    vkBridgePromise = Promise.resolve()
      .then(() => loadVkBridge())
      .catch(() => null);
  }
  return vkBridgePromise;
}

export const analytics = {
  track(event: AnalyticsEvent, params: AnalyticsParams = {}): void {
    if (isDevMode()) {
      console.debug('[analytics]', event, params);
    }

    if (!isVkEnvironment()) {
      return;
    }

    void getVkBridge()
      .then((bridge) => {
        if (!bridge) return;
        return bridge.send('VKWebAppTrackEvent', {
          event_name: event,
          event_params: params,
        });
      })
      .catch(() => undefined);
  },
};
