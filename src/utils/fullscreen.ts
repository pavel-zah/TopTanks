// Полноэкранный режим и динамическая высота вьюпорта для мобильного браузера.
// На iPhone Safari элементный Fullscreen API недоступен: там работает только
// PWA-режим (manifest.json + apple-mobile-web-app-capable) и адаптивная вёрстка.
// Все функции безопасны в SSR/тестах и не выбрасывают исключений наружу.

const APP_HEIGHT_PROPERTY = '--app-height';
const EDITABLE_FIELD_SELECTOR =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

const noop = (): void => {};

function hasDom(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function getRootElement(): HTMLElement | null {
  if (!hasDom()) return null;
  try {
    return document.documentElement ?? null;
  } catch {
    return null;
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
  try {
    return target.closest(EDITABLE_FIELD_SELECTOR) !== null;
  } catch {
    return false;
  }
}

// Кнопка «На весь экран» сама вызывает toggleFullscreen(): авто-вход не должен
// дублировать запрос (иначе первый тап мог бы войти и тут же выйти из fullscreen).
function isManualFullscreenControl(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
  try {
    return target.closest('.tt-map-fullscreen') !== null;
  } catch {
    return false;
  }
}

/** Поддерживает ли браузер настоящий Fullscreen API для элемента (на iPhone — нет). */
export function isFullscreenSupported(): boolean {
  const root = getRootElement();
  if (!root || typeof root.requestFullscreen !== 'function') return false;
  try {
    return document.fullscreenEnabled === true;
  } catch {
    return false;
  }
}

/** Открыт ли сейчас полноэкранный режим. */
export function isFullscreenActive(): boolean {
  if (!hasDom()) return false;
  try {
    return Boolean(document.fullscreenElement);
  } catch {
    return false;
  }
}

async function lockLandscape(): Promise<void> {
  if (typeof screen === 'undefined') return;
  try {
    const orientation = screen.orientation;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
    }
  } catch {
    // Блокировка ориентации необязательна: десктоп/iPhone могут её отклонить.
  }
}

function unlockOrientation(): void {
  if (typeof screen === 'undefined') return;
  try {
    const orientation = screen.orientation;
    if (orientation && typeof orientation.unlock === 'function') {
      orientation.unlock();
    }
  } catch {
    // Разблокировка ориентации не критична.
  }
}

/** Войти в полноэкранный режим и попытаться зафиксировать альбомную ориентацию. */
export async function enterFullscreen(): Promise<boolean> {
  const root = getRootElement();
  if (!root || !isFullscreenSupported()) return false;
  if (isFullscreenActive()) return true;
  try {
    await root.requestFullscreen();
  } catch {
    return false;
  }
  // orientation.lock вызываем только после успешного входа и отдельно:
  // его отказ (десктоп, iOS) не должен считаться ошибкой fullscreen.
  await lockLandscape();
  return isFullscreenActive();
}

/** Выйти из полноэкранного режима (если он активен). */
export async function exitFullscreen(): Promise<boolean> {
  if (!hasDom() || !isFullscreenActive()) return false;
  try {
    if (typeof document.exitFullscreen !== 'function') return false;
    await document.exitFullscreen();
  } catch {
    return isFullscreenActive();
  }
  unlockOrientation();
  return isFullscreenActive();
}

/** Переключить полноэкранный режим: выйти, если активен, иначе войти. */
export async function toggleFullscreen(): Promise<boolean> {
  return isFullscreenActive() ? exitFullscreen() : enterFullscreen();
}

/**
 * Подписка на смену полноэкранного режима (для кнопки в шапке).
 * Возвращает функцию отписки.
 */
export function onFullscreenChange(listener: (active: boolean) => void): () => void {
  if (!hasDom() || typeof document.addEventListener !== 'function') return noop;
  const handler = (): void => {
    try {
      listener(isFullscreenActive());
    } catch {
      // Ошибка подписчика не должна ломать обработку события.
    }
  };
  document.addEventListener('fullscreenchange', handler);
  return () => {
    try {
      document.removeEventListener('fullscreenchange', handler);
    } catch {
      // Игнорируем ошибки очистки.
    }
  };
}

/**
 * Одноразовый авто-вход в fullscreen по первому жесту пользователя.
 * Слушает pointerdown (capture) и keydown Enter/Space (capture); после первого
 * подходящего жеста снимает обработчики. Если пользователь сам вышел из
 * fullscreen, повторно не навязываем его.
 */
export function installAutoFullscreen(): () => void {
  if (!hasDom() || !isFullscreenSupported() || isFullscreenActive()) {
    return noop;
  }

  let active = true;
  let pendingUp: (() => void) | null = null;
  let pendingCancel: (() => void) | null = null;

  const clearPending = (): void => {
    if (pendingUp) {
      window.removeEventListener('pointerup', pendingUp, true);
      pendingUp = null;
    }
    if (pendingCancel) {
      window.removeEventListener('pointercancel', pendingCancel, true);
      pendingCancel = null;
    }
  };

  const cleanup = (): void => {
    if (!active) return;
    active = false;
    window.removeEventListener('pointerdown', handlePointerDown, true);
    window.removeEventListener('keydown', handleKeyDown, true);
    clearPending();
  };

  const trigger = (): void => {
    if (!active) return;
    cleanup();
    void enterFullscreen();
  };

  // Touch/pen pointerdown по правилам браузеров ещё не даёт user activation:
  // transient activation появляется только на pointerup. Поэтому для таких
  // указателей ждём pointerup — первый тап всё равно входит в fullscreen.
  function handlePointerDown(event: PointerEvent): void {
    if (!active || event.button > 0 || isEditableTarget(event.target)) return;
    if (isManualFullscreenControl(event.target)) {
      // Пользователь сам управляет режимом через кнопку — авто-вход отключаем.
      cleanup();
      return;
    }
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') {
      trigger();
      return;
    }
    clearPending();
    pendingUp = (): void => {
      clearPending();
      trigger();
    };
    pendingCancel = (): void => {
      clearPending();
    };
    window.addEventListener('pointerup', pendingUp, true);
    window.addEventListener('pointercancel', pendingCancel, true);
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (!active || event.repeat) return;
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
    if (isEditableTarget(event.target)) return;
    if (isManualFullscreenControl(event.target)) {
      cleanup();
      return;
    }
    trigger();
  }

  window.addEventListener('pointerdown', handlePointerDown, true);
  window.addEventListener('keydown', handleKeyDown, true);
  return cleanup;
}

/**
 * Держит CSS-переменную --app-height равной реальной видимой высоте окна
 * (visualViewport), чтобы вёрстка не зависела от скачков адресной строки.
 * Возвращает функцию очистки слушателей.
 */
export function installAppHeight(): () => void {
  if (!hasDom()) return noop;

  const viewport = window.visualViewport ?? null;

  const update = (): void => {
    try {
      const height = window.visualViewport?.height ?? window.innerHeight;
      if (!Number.isFinite(height) || height <= 0) return;
      const root = getRootElement();
      root?.style.setProperty(APP_HEIGHT_PROPERTY, `${Math.round(height)}px`);
    } catch {
      // В урезанных/тестовых окружениях DOM может не поддерживать style.
    }
  };

  update();
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', update);
  window.addEventListener('fullscreenchange', update);
  viewport?.addEventListener('resize', update);
  viewport?.addEventListener('scroll', update);

  return () => {
    window.removeEventListener('resize', update);
    window.removeEventListener('orientationchange', update);
    window.removeEventListener('fullscreenchange', update);
    viewport?.removeEventListener('resize', update);
    viewport?.removeEventListener('scroll', update);
  };
}
