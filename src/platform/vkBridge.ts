// Безопасные обёртки над VK Bridge (S1): SDK загружается лениво и только в VK,
// подписка возвращает отписку, отправка методов не даёт unhandled rejection.
// В Node и вне VK все функции работают как тихий no-op без console.error.

import { isVkEnvironment } from '../meta/storage/StorageService.ts';

/** Минимальный контракт события VK Bridge, нужный игре. */
export interface VkBridgeEventLike {
  detail?: {
    type?: string;
    data?: unknown;
  } | null;
}

export type VkBridgeEventListener = (event: VkBridgeEventLike) => void;

/** Минимальный контракт VK Bridge (удобно мокать в тестах). */
export interface VkBridgeLike {
  send(method: string, params?: unknown): Promise<unknown>;
  subscribe?(listener: VkBridgeEventListener): void;
  unsubscribe?(listener: VkBridgeEventListener): void;
}

let bridgePromise: Promise<VkBridgeLike | null> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isBridgeLike(value: unknown): value is VkBridgeLike {
  return (
    isRecord(value)
    && typeof value.send === 'function'
    && (value.subscribe === undefined || typeof value.subscribe === 'function')
    && (value.unsubscribe === undefined || typeof value.unsubscribe === 'function')
  );
}

async function loadBridge(): Promise<VkBridgeLike | null> {
  // В Node (SSR/тесты) и вне VK SDK не загружаем: модуль VK Bridge рассчитан на браузер.
  if (typeof window === 'undefined' || !isVkEnvironment()) {
    return null;
  }
  try {
    const moduleValue: unknown = await import('@vkontakte/vk-bridge');
    const candidate = isRecord(moduleValue) ? (moduleValue.default ?? moduleValue) : moduleValue;
    return isBridgeLike(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

/** Лениво возвращает singleton VK Bridge; вне VK/в Node — null. Promise не отклоняется. */
export function getVkBridge(): Promise<VkBridgeLike | null> {
  if (!bridgePromise) {
    bridgePromise = loadBridge().catch(() => null);
  }
  return bridgePromise;
}

/**
 * Подписывает слушатель на события VK Bridge и возвращает функцию отписки.
 * Безопасно вызывать отписку до завершения ленивой загрузки SDK и повторно.
 */
export function subscribeVk(listener: VkBridgeEventListener): () => void {
  let active = true;
  let subscribedBridge: VkBridgeLike | null = null;
  let wrappedListener: VkBridgeEventListener | null = null;

  const unsubscribe = (): void => {
    if (!active) return;
    active = false;
    const bridge = subscribedBridge;
    const handler = wrappedListener;
    subscribedBridge = null;
    wrappedListener = null;
    if (bridge && handler && typeof bridge.unsubscribe === 'function') {
      try {
        bridge.unsubscribe(handler);
      } catch {
        // Ошибки отписки не должны ломать жизненный цикл страницы.
      }
    }
  };

  void getVkBridge()
    .then((bridge) => {
      if (!active || !bridge || typeof bridge.subscribe !== 'function') {
        return;
      }
      const handler: VkBridgeEventListener = (event) => {
        if (!active) return;
        try {
          listener(event);
        } catch {
          // Ошибка слушателя не должна ломать обработку событий VK Bridge.
        }
      };
      try {
        bridge.subscribe(handler);
        wrappedListener = handler;
        subscribedBridge = bridge;
      } catch {
        // Не смогли подписаться — работаем без событий VK.
      }
    })
    .catch(() => undefined);

  return unsubscribe;
}

/** Отправляет метод VK Bridge; ошибки и отсутствие SDK не всплывают наружу. */
export async function sendVk(method: string, params?: unknown): Promise<unknown> {
  try {
    const bridge = await getVkBridge();
    if (!bridge) return undefined;
    return await bridge.send(method, params);
  } catch {
    return undefined;
  }
}
