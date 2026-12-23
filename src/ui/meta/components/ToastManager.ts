// Менеджер тост-уведомлений мета-меню (S6a): стек тёмных плашек с aria-live,
// автозакрытием, тонами и поддержкой prefers-reduced-motion.
// Стили инжектятся один раз в <head> и переиспользуются всеми экранами.

import { el } from '../dom';

export type ToastTone = 'info' | 'success' | 'reward' | 'warning';

export interface ToastOptions {
  /** Время показа в миллисекундах (по умолчанию 2200). */
  durationMs?: number;
  /** Визуальный тон тоста: обычный, успех, награда или предупреждение. */
  tone?: ToastTone;
}

export interface ToastManagerHandle {
  show(message: string, options?: ToastOptions): void;
  destroy(): void;
}

const STYLE_ID = 'tt-toast-manager-styles';
const DEFAULT_DURATION_MS = 2200;
const EXIT_ANIMATION_MS = 180;
const MAX_VISIBLE_TOASTS = 4;

const TOAST_CSS = `
.tt-toast-stack {
  position: fixed;
  top: calc(10px + var(--tt-safe-top, 0px));
  left: 50%;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: min(460px, calc(100vw - 24px - var(--tt-safe-left, 0px) - var(--tt-safe-right, 0px)));
  transform: translateX(-50%);
  pointer-events: none;
  font-family: var(--tt-font);
}
.tt-toast {
  max-width: 100%;
  padding: 12px 18px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.94);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
  color: #ffffff;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.35;
  text-align: center;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.35);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.55);
  animation: tt-toast-in 0.18s ease-out;
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}
.tt-toast.is-leaving {
  opacity: 0;
  transform: translateY(-6px);
}
.tt-toast--success {
  border-color: rgba(74, 222, 128, 0.38);
  background: rgba(20, 83, 45, 0.94);
  color: #ffffff;
}
.tt-toast--reward {
  border-color: rgba(251, 191, 36, 0.4);
  background: rgba(120, 53, 15, 0.94);
  color: #ffffff;
}
.tt-toast--warning {
  border-color: rgba(251, 146, 60, 0.4);
  background: rgba(124, 45, 18, 0.94);
  color: #ffffff;
}
@keyframes tt-toast-in {
  from {
    opacity: 0;
    transform: translateY(-8px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .tt-toast {
    animation: none;
    transition: none;
  }
}
`;

function ensureToastStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = TOAST_CSS;
  document.head.append(style);
}

function resolveTone(tone: ToastTone | undefined): ToastTone {
  if (tone === 'success' || tone === 'reward' || tone === 'warning') {
    return tone;
  }
  return 'info';
}

function resolveDuration(value: number | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  return DEFAULT_DURATION_MS;
}

/**
 * Создаёт менеджер тостов внутри parent (например, #meta-modals).
 * Несколько одновременных тостов складываются в вертикальный стек (до 4 штук).
 */
export function createToastManager(parent: HTMLElement): ToastManagerHandle {
  ensureToastStyles();

  const stack = el('div', { className: 'tt-toast-stack' });
  parent.append(stack);

  const timers = new Set<number>();
  const elements = new Set<HTMLElement>();
  let destroyed = false;

  function dismiss(toast: HTMLElement): void {
    if (!elements.has(toast)) {
      return;
    }
    elements.delete(toast);
    toast.classList.add('is-leaving');
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      toast.remove();
    }, EXIT_ANIMATION_MS);
    timers.add(timer);
  }

  function show(message: string, options: ToastOptions = {}): void {
    if (destroyed) {
      return;
    }
    const text = typeof message === 'string' ? message.trim() : '';
    if (!text) {
      return;
    }
    const tone = resolveTone(options.tone);
    const durationMs = resolveDuration(options.durationMs);

    while (elements.size >= MAX_VISIBLE_TOASTS) {
      const oldest = elements.values().next().value;
      if (!oldest) {
        break;
      }
      elements.delete(oldest);
      oldest.remove();
    }

    const toast = el('div', {
      className: `tt-toast tt-toast--${tone}`,
      attrs: { role: 'status', 'aria-live': 'polite' },
      text,
    });
    stack.append(toast);
    elements.add(toast);

    const timer = window.setTimeout(() => {
      timers.delete(timer);
      dismiss(toast);
    }, durationMs);
    timers.add(timer);
  }

  function destroy(): void {
    if (destroyed) {
      return;
    }
    destroyed = true;
    for (const timer of timers) {
      window.clearTimeout(timer);
    }
    timers.clear();
    elements.clear();
    stack.remove();
  }

  return { show, destroy };
}
