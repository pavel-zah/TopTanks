// Анимация перелёта валюты (S10): иконки летят по дуге к капсуле валюты,
// а счётчик плавно «накручивается» (count-up). Web Animations API + rAF,
// без таймеров и внешних зависимостей; уважает prefers-reduced-motion.

import { formatNumber } from '../dom';
import { icon } from '../icons';
import type { IconName } from '../icons';
import type { CurrencyKind } from './CurrencyPill';

const STYLE_ID = 'tt-currency-fly-styles';
const DEFAULT_ICON_COUNT = 6;
const MIN_ICON_COUNT = 5;
const MAX_ICON_COUNT = 8;
const DEFAULT_FLIGHT_DURATION_MS = 560;
const MIN_FLIGHT_DURATION_MS = 450;
const MAX_FLIGHT_DURATION_MS = 700;
const STAGGER_MS = 30;
const ICON_SIZE_PX = 22;
const ARC_BEND_RATIO = 0.22;
const ARC_BEND_MIN_PX = 36;
const ARC_BEND_MAX_PX = 120;
const START_SPREAD_PX = 14;
const COUNT_UP_DURATION_MS = 650;
// Выше #ui-root (40) и модалок, но ниже #rotate-overlay (50).
const FLY_Z_INDEX = 46;

const CURRENCY_ICON: Readonly<Record<CurrencyKind, IconName>> = {
  coins: 'coin',
  parts: 'parts',
  gems: 'gem',
};

const CURRENCY_COLOR: Readonly<Record<CurrencyKind, string>> = {
  coins: '#fbbf24',
  parts: '#cbd5e1',
  gems: '#e879f9',
};

const FLY_CSS = `
.tt-currency-fly-layer {
  position: fixed;
  inset: 0;
  z-index: ${FLY_Z_INDEX};
  overflow: hidden;
  pointer-events: none;
}
.tt-currency-fly-item {
  position: absolute;
  left: 0;
  top: 0;
  display: inline-flex;
  width: ${ICON_SIZE_PX}px;
  height: ${ICON_SIZE_PX}px;
  pointer-events: none;
  will-change: transform, opacity;
  filter:
    drop-shadow(0 2px 4px rgba(8, 3, 28, 0.45))
    drop-shadow(0 0 7px var(--fly-color, #fbbf24));
}
.tt-currency-fly-item svg {
  display: block;
  width: 100%;
  height: 100%;
}
`;

/** Точка в координатах viewport (px). */
export interface CurrencyPoint {
  x: number;
  y: number;
}

export interface CurrencyFlyOptions {
  kind: CurrencyKind;
  /** Источник: элемент (берётся его центр) или готовая точка. */
  from: CurrencyPoint | Element;
  /** Целевая капсула валюты (берётся её центр). */
  to: Element;
  /** Желаемое число иконок (клампится в 5..8, по умолчанию 6). */
  count?: number;
  container?: HTMLElement;
  durationMs?: number;
}

interface ActiveFly {
  layer: HTMLElement;
  animations: Animation[];
}

const activeFlies = new Set<ActiveFly>();

function prefersReducedMotion(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function ensureFlyStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = FLY_CSS;
  document.head.append(style);
}

function resolveElementCenter(element: Element): CurrencyPoint | null {
  if (!element.isConnected) {
    return null;
  }
  const rect = element.getBoundingClientRect();
  if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height)) {
    return null;
  }
  if (rect.width <= 0 && rect.height <= 0) {
    return null;
  }
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function resolveFromPoint(from: CurrencyPoint | Element): CurrencyPoint | null {
  if (typeof Element !== 'undefined' && from instanceof Element) {
    const center = resolveElementCenter(from);
    if (center) {
      return center;
    }
    if (typeof window !== 'undefined') {
      return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    }
    return null;
  }
  const point = from as CurrencyPoint;
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    return null;
  }
  return { x: point.x, y: point.y };
}

function removeFly(entry: ActiveFly): void {
  if (!activeFlies.delete(entry)) {
    return;
  }
  for (const animation of entry.animations) {
    animation.onfinish = null;
    animation.oncancel = null;
    try {
      animation.cancel();
    } catch {
      // Анимация могла уже завершиться — очистка продолжается.
    }
  }
  entry.layer.remove();
}

/** Немедленно убирает все активные перелёты (например, при destroy экрана). */
export function cancelCurrencyFlies(): void {
  for (const entry of [...activeFlies]) {
    removeFly(entry);
  }
}

/**
 * Запускает перелёт 5–8 иконок валюты от источника к капсуле.
 * Слой фиксированный, не блокирует клики и удаляется сразу после завершения.
 * При prefers-reduced-motion полёт не создаётся.
 */
export function playCurrencyFly(options: CurrencyFlyOptions): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }
  if (typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function') {
    return;
  }
  if (prefersReducedMotion() || !options || !options.kind) {
    return;
  }
  const iconName = CURRENCY_ICON[options.kind];
  const target = resolveElementCenter(options.to);
  const start = resolveFromPoint(options.from);
  if (!iconName || !target || !start) {
    return;
  }
  const dx = target.x - start.x;
  const dy = target.y - start.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 1) {
    return;
  }
  const container = options.container ?? document.body;
  if (!container) {
    return;
  }

  const rawCount =
    typeof options.count === 'number' && Number.isFinite(options.count)
      ? Math.round(options.count)
      : DEFAULT_ICON_COUNT;
  const count = clamp(rawCount, MIN_ICON_COUNT, MAX_ICON_COUNT);
  const baseDuration = clamp(
    typeof options.durationMs === 'number' && Number.isFinite(options.durationMs)
      ? options.durationMs
      : DEFAULT_FLIGHT_DURATION_MS,
    MIN_FLIGHT_DURATION_MS,
    MAX_FLIGHT_DURATION_MS,
  );

  // Перпендикуляр к линии «источник → цель»: дуга выгибается вверх/в сторону.
  const perpX = dy / distance;
  const perpY = -dx / distance;
  const bendBase = clamp(distance * ARC_BEND_RATIO, ARC_BEND_MIN_PX, ARC_BEND_MAX_PX);

  ensureFlyStyles();
  const layer = document.createElement('div');
  layer.className = 'tt-currency-fly-layer';
  layer.setAttribute('aria-hidden', 'true');

  const animations: Animation[] = [];
  for (let index = 0; index < count; index += 1) {
    const item = document.createElement('div');
    item.className = 'tt-currency-fly-item';
    item.style.setProperty('--fly-color', CURRENCY_COLOR[options.kind]);
    item.append(icon(iconName, ICON_SIZE_PX));

    // Детерминированный разброс стартовых точек (без Math.random — стабильно).
    const angle = (index / count) * Math.PI * 2 + 0.6;
    const spread = START_SPREAD_PX * (0.35 + ((index * 29) % 7) / 10);
    const startX = start.x + Math.cos(angle) * spread;
    const startY = start.y + Math.sin(angle) * spread;
    item.style.left = `${(startX - ICON_SIZE_PX / 2).toFixed(1)}px`;
    item.style.top = `${(startY - ICON_SIZE_PX / 2).toFixed(1)}px`;
    layer.append(item);

    const direction = index % 2 === 0 ? 1 : -1;
    const bend = bendBase * (0.75 + ((index * 37) % 5) * 0.09) * direction;
    const endDx = target.x - startX;
    const endDy = target.y - startY;
    const midDx = endDx * 0.52 + perpX * bend;
    const midDy = endDy * 0.52 + perpY * bend;
    const rotate = ((index % 3) - 1) * 22;
    const duration = clamp(baseDuration + (index % 3) * 35, MIN_FLIGHT_DURATION_MS, MAX_FLIGHT_DURATION_MS);

    const keyframes: Keyframe[] = [
      {
        offset: 0,
        opacity: 0,
        transform: 'translate3d(0, 0, 0) scale(0.45) rotate(0deg)',
        easing: 'cubic-bezier(0.2, 0.65, 0.35, 1)',
      },
      {
        offset: 0.55,
        opacity: 1,
        transform: `translate3d(${midDx.toFixed(1)}px, ${midDy.toFixed(1)}px, 0) scale(1.12) rotate(${rotate}deg)`,
        easing: 'cubic-bezier(0.35, 0.1, 0.7, 0.9)',
      },
      {
        offset: 1,
        opacity: 0,
        transform: `translate3d(${endDx.toFixed(1)}px, ${endDy.toFixed(1)}px, 0) scale(0.5) rotate(${rotate * 2}deg)`,
      },
    ];
    const animation = item.animate(keyframes, {
      duration,
      delay: index * STAGGER_MS,
      fill: 'both',
    });
    animations.push(animation);
  }

  container.append(layer);
  const entry: ActiveFly = { layer, animations };
  activeFlies.add(entry);
  let remaining = animations.length;
  const handleDone = (): void => {
    remaining -= 1;
    if (remaining <= 0) {
      removeFly(entry);
    }
  };
  for (const animation of animations) {
    animation.onfinish = handleDone;
    animation.oncancel = handleDone;
  }
}

function easeOutCubic(progress: number): number {
  const inverse = 1 - progress;
  return 1 - inverse * inverse * inverse;
}

/**
 * Плавно меняет текст счётчика от from к to через requestAnimationFrame (easeOut).
 * Возвращает функцию отмены; при reduced-motion сразу ставит конечное значение.
 */
export function animateCountUp(
  el: HTMLElement,
  from: number,
  to: number,
  durationMs: number = COUNT_UP_DURATION_MS,
  format: (value: number) => string = formatNumber,
): () => void {
  const safeFrom = Number.isFinite(from) ? from : 0;
  const safeTo = Number.isFinite(to) ? to : 0;
  let cancelled = false;
  let rafId: number | null = null;

  const cancel = (): void => {
    if (cancelled) {
      return;
    }
    cancelled = true;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  if (
    safeFrom === safeTo ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0 ||
    prefersReducedMotion() ||
    typeof requestAnimationFrame !== 'function'
  ) {
    el.textContent = format(safeTo);
    return cancel;
  }

  let startTime: number | null = null;
  el.textContent = format(safeFrom);
  const step = (now: number): void => {
    if (cancelled) {
      return;
    }
    if (startTime === null) {
      startTime = now;
    }
    const progress = clamp((now - startTime) / durationMs, 0, 1);
    if (progress >= 1) {
      el.textContent = format(safeTo);
      rafId = null;
      return;
    }
    const eased = easeOutCubic(progress);
    el.textContent = format(safeFrom + (safeTo - safeFrom) * eased);
    rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
  return cancel;
}
