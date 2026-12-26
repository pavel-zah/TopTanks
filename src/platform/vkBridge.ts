// Безопасные обёртки над VK Bridge: SDK загружается лениво только в браузере,
// подписка возвращает отписку, отправка методов не даёт unhandled rejection.
// В Node/SSR все функции работают как тихий no-op без console.error.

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
  isWebView?(): boolean;
}

/** Результат безопасной отправки метода в VK Bridge с таймаутом. */
export interface VkSendOutcome {
  ok: boolean;
  response?: unknown;
}

let bridgePromise: Promise<VkBridgeLike | null> | null = null;
let testBridgeOverride: { bridge: VkBridgeLike | null } | null = null;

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
  // В Node (SSR/тесты) SDK не загружаем: модуль VK Bridge рассчитан на браузер.
  // В браузере грузим и вне VK, чтобы корректно проверить bridge.isWebView()
  // (нужно для dev-фолбэка рекламы при локальном запуске).
  if (typeof window === 'undefined') {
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

/** Лениво возвращает singleton VK Bridge; в Node — null. Promise не отклоняется. */
export function getVkBridge(): Promise<VkBridgeLike | null> {
  if (testBridgeOverride) {
    return Promise.resolve(testBridgeOverride.bridge);
  }
  if (!bridgePromise) {
    bridgePromise = loadBridge().catch(() => null);
  }
  return bridgePromise;
}

/** Для тестов платформенного слоя: подменяет мост (null — имитация отсутствия SDK). */
export function setVkBridgeForTests(bridge: VkBridgeLike | null): void {
  testBridgeOverride = { bridge };
  bridgePromise = null;
}

/** Для тестов: возвращает обычную ленивую загрузку VK Bridge. */
export function resetVkBridgeForTests(): void {
  testBridgeOverride = null;
  bridgePromise = null;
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

/** Таймаут по умолчанию для обычных вызовов VK Bridge (мс). */
export const VK_SEND_TIMEOUT_MS = 10_000;

/**
 * Отправляет метод через конкретный bridge с таймаутом.
 * Никогда не отклоняется: ошибка, reject или зависший вызов → { ok: false }.
 */
export function sendVkMethodWithTimeout(
  bridge: VkBridgeLike,
  method: string,
  params?: unknown,
  timeoutMs: number = VK_SEND_TIMEOUT_MS,
): Promise<VkSendOutcome> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (outcome: VkSendOutcome): void => {
      if (settled) return;
      settled = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      resolve(outcome);
    };

    const safeTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 0;
    if (safeTimeout > 0) {
      timer = setTimeout(() => finish({ ok: false }), safeTimeout);
    }

    try {
      const result = params === undefined
        ? bridge.send(method)
        : bridge.send(method, params);
      Promise.resolve(result).then(
        (response) => finish({ ok: true, response }),
        () => finish({ ok: false }),
      );
    } catch {
      finish({ ok: false });
    }
  });
}

/** Безопасно отправляет метод через ленивый VK Bridge с таймаутом. */
export async function sendVkWithTimeout(
  method: string,
  params?: unknown,
  timeoutMs: number = VK_SEND_TIMEOUT_MS,
): Promise<VkSendOutcome> {
  const bridge = await getVkBridge();
  if (!bridge) return { ok: false };
  return sendVkMethodWithTimeout(bridge, method, params, timeoutMs);
}
