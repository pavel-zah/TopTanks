// Жизненный цикл VK Mini App (S1): объединяет сворачивание вкладки
// (visibilitychange) и события VK Bridge VKWebAppViewHide / VKWebAppViewRestore.
// Наружу отдаёт только изменения комбинированного состояния hidden.

import { subscribeVk } from './vkBridge.ts';
import type { VkBridgeEventLike } from './vkBridge.ts';

type LifecycleDocument = Pick<
  Document,
  'hidden' | 'addEventListener' | 'removeEventListener'
>;

export interface VkLifecycleDeps {
  /** Для тестов: подмена document; null отключает DOM-события. */
  document?: LifecycleDocument | null;
  /** Для тестов: подмена VK-подписки; по умолчанию subscribeVk из vkBridge. */
  subscribeVk?: (listener: (event: VkBridgeEventLike) => void) => () => void;
}

function readDocumentHidden(doc: LifecycleDocument | null): boolean {
  if (!doc) return false;
  try {
    return doc.hidden === true;
  } catch {
    return false;
  }
}

/**
 * Устанавливает обработчики скрытия/возврата игры.
 * Возвращает функцию очистки: снимает DOM-listener и отписывается от VK Bridge.
 */
export function installVkLifecycle(
  onHiddenChange: (hidden: boolean) => void,
  deps: VkLifecycleDeps = {},
): () => void {
  const doc: LifecycleDocument | null =
    deps.document !== undefined
      ? deps.document
      : typeof document !== 'undefined'
        ? document
        : null;
  const subscribe = deps.subscribeVk ?? subscribeVk;

  let vkHidden = false;
  let lastHidden = readDocumentHidden(doc);
  let disposed = false;
  let documentListenerAdded = false;
  let unsubscribeVk: (() => void) | null = null;

  const update = (): void => {
    if (disposed) return;
    const hidden = readDocumentHidden(doc) || vkHidden;
    if (hidden === lastHidden) return;
    lastHidden = hidden;
    try {
      onHiddenChange(hidden);
    } catch {
      // Ошибка обработчика не должна ломать обработку событий жизненного цикла.
    }
  };

  const onVisibilityChange = (): void => {
    update();
  };

  const onVkEvent = (event: VkBridgeEventLike): void => {
    if (disposed) return;
    const type = event?.detail?.type;
    if (type === 'VKWebAppViewHide') {
      vkHidden = true;
      update();
    } else if (type === 'VKWebAppViewRestore') {
      vkHidden = false;
      update();
    }
  };

  if (doc && typeof doc.addEventListener === 'function') {
    try {
      doc.addEventListener('visibilitychange', onVisibilityChange);
      documentListenerAdded = true;
    } catch {
      documentListenerAdded = false;
    }
  }

  if (typeof subscribe === 'function') {
    try {
      unsubscribeVk = subscribe(onVkEvent);
    } catch {
      unsubscribeVk = null;
    }
  }

  return () => {
    if (disposed) return;
    disposed = true;
    if (doc && documentListenerAdded) {
      documentListenerAdded = false;
      try {
        doc.removeEventListener('visibilitychange', onVisibilityChange);
      } catch {
        // Игнорируем ошибки очистки DOM-listener.
      }
    }
    const unsubscribe = unsubscribeVk;
    unsubscribeVk = null;
    if (typeof unsubscribe === 'function') {
      try {
        unsubscribe();
      } catch {
        // Игнорируем ошибки отписки VK Bridge.
      }
    }
  };
}
