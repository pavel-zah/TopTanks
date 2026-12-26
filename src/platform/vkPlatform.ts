// Единый платформенный слой ВК: инициализация VK Bridge, системные отступы,
// жизненный цикл, нативная реклама и социальные обёртки.
// Безопасен в Node: SDK грузится лениво через vkBridge, DOM/window не трогаются
// на верхнем уровне, все ошибки и таймауты превращаются в безопасный результат.

import { isVkEnvironment } from '../meta/storage/StorageService.ts';
import {
  getVkBridge,
  resetVkBridgeForTests,
  sendVkMethodWithTimeout,
  setVkBridgeForTests,
} from './vkBridge.ts';
import type { VkBridgeEventLike, VkBridgeLike } from './vkBridge.ts';
import { installVkLifecycle } from './vkLifecycle.ts';

/** Таймаут ожидания VKWebAppInit (мс): вне ВК вызов может зависнуть. */
export const VK_INIT_TIMEOUT_MS = 2000;
/** Таймаут вспомогательных вызовов оформления окна при инициализации (мс). */
const VK_SETTINGS_TIMEOUT_MS = 2000;
/** Таймаут необязательной проверки нативной рекламы (мс). */
const VK_AD_CHECK_TIMEOUT_MS = 2000;
/** Таймаут показа рекламного ролика: пользователь может смотреть его долго. */
const VK_AD_SHOW_TIMEOUT_MS = 120_000;
/** Таймаут социальных вызовов: нативные диалоги ждут действий пользователя. */
const VK_SOCIAL_TIMEOUT_MS = 120_000;
/** Кулдаун interstitial-рекламы: не чаще одного раза в 180 секунд. */
export const VK_AD_INTERSTITIAL_COOLDOWN_MS = 180_000;
/** Задержка dev-имитации рекламы вне ВК (мс). */
export const VK_DEV_FAKE_AD_DELAY_MS = 1000;

const VIEW_SETTINGS_PARAMS = {
  status_bar_style: 'light',
  action_bar_color: '#0f172a',
  navigation_bar_color: '#0f172a',
} as const;
const SWIPE_SETTINGS_PARAMS = { history: false } as const;

/** Безопасные зоны ВК (в пикселях). */
export interface VkInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const INSET_KEYS = ['top', 'right', 'bottom', 'left'] as const;

const INSET_CSS_VARS: Record<keyof VkInsets, string> = {
  top: '--vk-inset-top',
  right: '--vk-inset-right',
  bottom: '--vk-inset-bottom',
  left: '--vk-inset-left',
};

export interface VkPlatformInitOptions {
  /** Скрытие/возврат игры (вкладка, окно, VKWebAppViewHide/Restore, blur/focus). */
  onHiddenChange?: (hidden: boolean) => void;
  /** Начало показа рекламы: глушим звук и ставим бой на паузу. */
  onAdStart?: () => void;
  /** Конец показа рекламы (в том числе ошибка/отмена): возвращаем звук и фон. */
  onAdEnd?: () => void;
}

/** Опции для тестов платформенного слоя (не используются в рантайме приложения). */
export interface VkPlatformTestOptions {
  /** Переопределение dev-режима (иначе import.meta.env.DEV). */
  isDev?: boolean;
  /** Переопределение контекста ВК (иначе isVkEnvironment()/bridge.isWebView()). */
  isVk?: boolean;
  /** Подмена текущего времени для кулдауна interstitial. */
  now?: () => number;
  /** Уменьшение таймаута init-последовательности/отправки в тестах (мс). */
  initTimeoutMs?: number;
  /** Уменьшение таймаута любых VK-вызовов в тестах (мс). */
  sendTimeoutMs?: number;
}

export interface RewardedAdResult {
  rewarded: boolean;
}

interface VkPlatformHooks {
  onHiddenChange?: (hidden: boolean) => void;
  onAdStart?: () => void;
  onAdEnd?: () => void;
}

let hooks: VkPlatformHooks = {};
let testOptions: VkPlatformTestOptions = {};
let initPromise: Promise<void> | null = null;
let lifecycleCleanup: (() => void) | null = null;
let subscribedInsetsBridge: VkBridgeLike | null = null;
let unsubscribeInsetsHandler: (() => void) | null = null;
let lastInterstitialAt: number | null = null;

// Фолбэк-кэш значений CSS-переменных для тестовых/неполных style-объектов без getPropertyValue.
const insetStyleFallback = new WeakMap<object, Partial<Record<keyof VkInsets, string>>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveTimeout(defaultMs: number): number {
  const override = testOptions.sendTimeoutMs ?? testOptions.initTimeoutMs;
  return typeof override === 'number' && Number.isFinite(override) && override > 0
    ? override
    : defaultMs;
}

function isDevMode(): boolean {
  if (testOptions.isDev !== undefined) return testOptions.isDev;
  try {
    // В Node-тестах import.meta.env отсутствует — optional chaining не падает.
    return import.meta.env?.DEV === true;
  } catch {
    return false;
  }
}

function isInVkContext(bridge: VkBridgeLike | null): boolean {
  if (testOptions.isVk !== undefined) return testOptions.isVk;
  try {
    if (isVkEnvironment()) return true;
  } catch {
    // Ошибка определения окружения не должна ломать платформенный слой.
  }
  if (!bridge || typeof bridge.isWebView !== 'function') return false;
  try {
    return bridge.isWebView() === true;
  } catch {
    return false;
  }
}

async function getBridgeSafe(): Promise<VkBridgeLike | null> {
  try {
    return await getVkBridge();
  } catch {
    return null;
  }
}

function callHook(hook: (() => void) | undefined): void {
  if (!hook) return;
  try {
    hook();
  } catch {
    // Ошибка хука паузы/звука не должна ломать показ рекламы.
  }
}

function normalizeDelay(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Чистый разбор insets из VKWebAppUpdateConfig / VKWebAppUpdateInsets.
 * Валидны только конечные числа >= 0; некорректные поля становятся 0.
 * null — если ни одного валидного поля нет.
 */
export function parseVkInsets(value: unknown): VkInsets | null {
  if (!isRecord(value)) return null;
  const result: VkInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  let hasValid = false;
  for (const key of INSET_KEYS) {
    const raw = value[key];
    if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
      result[key] = raw;
      hasValid = true;
    }
  }
  return hasValid ? result : null;
}

function readStyleValue(style: CSSStyleDeclaration, key: keyof VkInsets): string | null {
  const name = INSET_CSS_VARS[key];
  if (typeof style.getPropertyValue === 'function') {
    try {
      const current = style.getPropertyValue(name);
      return typeof current === 'string' && current !== '' ? current : null;
    } catch {
      return null;
    }
  }
  const cached = insetStyleFallback.get(style as object);
  return cached?.[key] ?? null;
}

function rememberStyleValue(style: CSSStyleDeclaration, key: keyof VkInsets, value: string): void {
  let entry = insetStyleFallback.get(style as object);
  if (!entry) {
    entry = {};
    insetStyleFallback.set(style as object, entry);
  }
  entry[key] = value;
}

function dispatchWindowResize(win: Window | null): void {
  if (!win || typeof win.dispatchEvent !== 'function') return;
  try {
    const event = typeof Event === 'function'
      ? new Event('resize')
      : ({ type: 'resize' } as unknown as Event);
    win.dispatchEvent(event);
  } catch {
    // Ошибка события resize не должна ломать обработку insets.
  }
}

function resolveDocument(doc: Document | null | undefined): Document | null {
  if (doc !== undefined) return doc;
  return typeof document !== 'undefined' ? document : null;
}

function resolveWindow(doc: Document, win: Window | null | undefined): Window | null {
  if (win !== undefined) return win;
  try {
    const view = doc.defaultView;
    if (view) return view;
  } catch {
    // defaultView может быть недоступен в тестовом/урезанном окружении.
  }
  return typeof window !== 'undefined' ? window : null;
}

/**
 * Применяет insets к CSS-переменным --vk-inset-* на documentElement.
 * Если значения изменились — шлёт window resize, чтобы Canvas-HUD пересчитал layout.
 * Возвращает true, только если хотя бы одна переменная изменилась.
 */
export function applyVkInsets(
  value: unknown,
  doc?: Document | null,
  win?: Window | null,
): boolean {
  const insets = parseVkInsets(value);
  if (!insets) return false;
  const targetDoc = resolveDocument(doc);
  if (!targetDoc) return false;

  let style: CSSStyleDeclaration | null = null;
  try {
    style = targetDoc.documentElement?.style ?? null;
  } catch {
    style = null;
  }
  if (!style) return false;

  let changed = false;
  for (const key of INSET_KEYS) {
    const name = INSET_CSS_VARS[key];
    const nextValue = `${insets[key]}px`;
    if (readStyleValue(style, key) === nextValue) continue;
    try {
      if (typeof style.setProperty === 'function') {
        style.setProperty(name, nextValue);
      } else {
        (style as unknown as Record<string, string>)[name] = nextValue;
      }
      rememberStyleValue(style, key, nextValue);
      changed = true;
    } catch {
      // Ошибки записи стиля не должны ломать обработку событий ВК.
    }
  }

  if (changed) {
    dispatchWindowResize(resolveWindow(targetDoc, win));
  }
  return changed;
}

function extractVkInsetsFromEvent(event: VkBridgeEventLike): VkInsets | null {
  const type = event?.detail?.type;
  if (type !== 'VKWebAppUpdateConfig' && type !== 'VKWebAppUpdateInsets') return null;
  const data = event?.detail?.data;
  if (!isRecord(data)) return null;
  if (data.insets !== undefined) return parseVkInsets(data.insets);
  return parseVkInsets(data);
}

function handleVkEvent(event: VkBridgeEventLike): void {
  const insets = extractVkInsetsFromEvent(event);
  if (!insets) return;
  applyVkInsets(insets);
}

function unsubscribeInsets(): void {
  const cleanup = unsubscribeInsetsHandler;
  unsubscribeInsetsHandler = null;
  subscribedInsetsBridge = null;
  if (!cleanup) return;
  try {
    cleanup();
  } catch {
    // Игнорируем ошибки отписки VK Bridge.
  }
}

function subscribeInsets(bridge: VkBridgeLike): void {
  if (subscribedInsetsBridge === bridge) return;
  unsubscribeInsets();
  subscribedInsetsBridge = bridge;
  if (typeof bridge.subscribe !== 'function') return;
  const handler = (event: VkBridgeEventLike): void => {
    handleVkEvent(event);
  };
  try {
    bridge.subscribe(handler);
    unsubscribeInsetsHandler = () => {
      if (typeof bridge.unsubscribe === 'function') {
        bridge.unsubscribe(handler);
      }
    };
  } catch {
    subscribedInsetsBridge = null;
    unsubscribeInsetsHandler = null;
  }
}

function ensureLifecycle(): void {
  if (lifecycleCleanup) return;
  lifecycleCleanup = installVkLifecycle((hidden) => {
    const listener = hooks.onHiddenChange;
    if (!listener) return;
    listener(hidden);
  });
}

async function runVkPlatformInit(): Promise<void> {
  const bridge = await getBridgeSafe();
  if (!bridge) return;

  // События UpdateConfig/UpdateInsets могут прийти сразу после Init.
  subscribeInsets(bridge);

  // 1. VKWebAppInit — самый первый VK-вызов (с таймаутом, вне ВК не зависаем).
  await sendVkMethodWithTimeout(
    bridge,
    'VKWebAppInit',
    undefined,
    resolveTimeout(VK_INIT_TIMEOUT_MS),
  );

  // 2–3. Оформление системных панелей и отключение свайпа «Назад».
  // Отправляем даже если Init не ответил/упал: вне ВК это безопасные no-op.
  const settingsTimeout = resolveTimeout(VK_SETTINGS_TIMEOUT_MS);
  const viewSettingsTask = sendVkMethodWithTimeout(
    bridge,
    'VKWebAppSetViewSettings',
    { ...VIEW_SETTINGS_PARAMS },
    settingsTimeout,
  );
  const swipeSettingsTask = sendVkMethodWithTimeout(
    bridge,
    'VKWebAppSetSwipeSettings',
    { ...SWIPE_SETTINGS_PARAMS },
    settingsTimeout,
  );
  await Promise.all([viewSettingsTask, swipeSettingsTask]);
}

/**
 * Инициализирует платформу ВК (идемпотентно):
 * VKWebAppInit → VKWebAppSetViewSettings → VKWebAppSetSwipeSettings,
 * подписка на insets и (если передан onHiddenChange) на жизненный цикл.
 */
export function initVkPlatform(options: VkPlatformInitOptions = {}): Promise<void> {
  if (options.onHiddenChange) hooks.onHiddenChange = options.onHiddenChange;
  if (options.onAdStart) hooks.onAdStart = options.onAdStart;
  if (options.onAdEnd) hooks.onAdEnd = options.onAdEnd;
  if (hooks.onHiddenChange) ensureLifecycle();
  if (!initPromise) {
    initPromise = runVkPlatformInit().catch(() => undefined);
  }
  return initPromise;
}

/** Ждёт завершения инициализации платформы; при необходимости запускает её. */
export function waitForVkPlatformReady(): Promise<void> {
  if (initPromise) return initPromise;
  return initVkPlatform();
}

/** Запущено ли приложение внутри WebView клиента ВК (безопасно вне браузера). */
export async function isVkWebView(): Promise<boolean> {
  const bridge = await getBridgeSafe();
  if (!bridge || typeof bridge.isWebView !== 'function') return false;
  try {
    return bridge.isWebView() === true;
  } catch {
    return false;
  }
}

function isSuccessfulSocialResponse(response: unknown): boolean {
  if (!isRecord(response)) return true;
  if (response.result === false || response.success === false) return false;
  return true;
}

async function callVkSocial(method: string, params: unknown): Promise<boolean> {
  try {
    const bridge = await getBridgeSafe();
    if (!bridge || !isInVkContext(bridge)) return false;
    const outcome = await sendVkMethodWithTimeout(
      bridge,
      method,
      params,
      resolveTimeout(VK_SOCIAL_TIMEOUT_MS),
    );
    if (!outcome.ok) return false;
    return isSuccessfulSocialResponse(outcome.response);
  } catch {
    return false;
  }
}

/** Чистый кулдаун interstitial: true, если с прошлого показа прошло >= 180 секунд. */
export function canShowInterstitial(
  nowMs: number,
  lastShownMs: number | null = lastInterstitialAt,
): boolean {
  if (!Number.isFinite(nowMs)) return false;
  if (lastShownMs === null || lastShownMs === undefined) return true;
  if (!Number.isFinite(lastShownMs)) return true;
  return nowMs - lastShownMs >= VK_AD_INTERSTITIAL_COOLDOWN_MS;
}

function currentNow(): number {
  if (testOptions.now) {
    try {
      const value = testOptions.now();
      if (Number.isFinite(value)) return value;
    } catch {
      // При ошибке инъекции времени используем системные часы.
    }
  }
  return Date.now();
}

async function checkNativeAds(
  bridge: VkBridgeLike,
  format: 'reward' | 'interstitial',
): Promise<boolean> {
  const outcome = await sendVkMethodWithTimeout(
    bridge,
    'VKWebAppCheckNativeAds',
    { ad_format: format },
    resolveTimeout(VK_AD_CHECK_TIMEOUT_MS),
  );
  if (!outcome.ok) return false;
  return isRecord(outcome.response) && outcome.response.result === true;
}

async function requestNativeAds(
  bridge: VkBridgeLike,
  format: 'reward' | 'interstitial',
): Promise<boolean> {
  const outcome = await sendVkMethodWithTimeout(
    bridge,
    'VKWebAppShowNativeAds',
    { ad_format: format },
    resolveTimeout(VK_AD_SHOW_TIMEOUT_MS),
  );
  if (!outcome.ok) return false;
  return isRecord(outcome.response) && outcome.response.result === true;
}

/**
 * Rewarded-реклама ВК (VKWebAppShowNativeAds, ad_format: 'reward').
 * Никогда не отклоняется. Вне ВК в dev-режиме — имитация через fakeDelayMs (по умолчанию 1с),
 * в production вне ВК награда не выдаётся. Хуки onAdStart/onAdEnd вызываются всегда.
 */
export async function showRewardedAd(fakeDelayMs?: number): Promise<RewardedAdResult> {
  callHook(hooks.onAdStart);
  try {
    const bridge = await getBridgeSafe();
    if (isInVkContext(bridge)) {
      if (!bridge) return { rewarded: false };
      // Проверка не обязательна: result:false/ошибка не должны блокировать показ.
      await checkNativeAds(bridge, 'reward');
      const rewarded = await requestNativeAds(bridge, 'reward');
      return { rewarded };
    }
    if (isDevMode()) {
      const ms = normalizeDelay(fakeDelayMs, VK_DEV_FAKE_AD_DELAY_MS);
      await delay(ms);
      return { rewarded: true };
    }
    return { rewarded: false };
  } catch {
    return { rewarded: false };
  } finally {
    callHook(hooks.onAdEnd);
  }
}

/**
 * Interstitial-реклама ВК (VKWebAppShowNativeAds, ad_format: 'interstitial').
 * Жёсткий кулдаун 180 секунд (canShowInterstitial): при кулдауне возвращает false
 * без VK-вызова и без обновления времени показа. Никогда не отклоняется.
 */
export async function showInterstitialAd(fakeDelayMs?: number): Promise<boolean> {
  const now = currentNow();
  if (!canShowInterstitial(now)) return false;
  callHook(hooks.onAdStart);
  try {
    const bridge = await getBridgeSafe();
    if (isInVkContext(bridge)) {
      if (!bridge) return false;
      // Фиксируем попытку показа, чтобы при ошибке/пустом филле не спамить VK.
      lastInterstitialAt = now;
      return await requestNativeAds(bridge, 'interstitial');
    }
    if (isDevMode()) {
      const ms = normalizeDelay(fakeDelayMs, VK_DEV_FAKE_AD_DELAY_MS);
      // В dev-имитации кулдаун тоже соблюдается.
      lastInterstitialAt = now;
      await delay(ms);
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    callHook(hooks.onAdEnd);
  }
}

/** Для тестов: сбрасывает время последнего показа interstitial. */
export function resetInterstitialCooldownForTests(): void {
  lastInterstitialAt = null;
}

/** Ссылка на игру для VKWebAppShare (https://vk.com/app<id> или URL без query/hash). */
export function getGameShareLink(): string {
  try {
    if (typeof window === 'undefined') return '';
    const location = window.location;
    if (!location) return '';
    const appId = readVkAppId(location);
    if (appId) return `https://vk.com/app${appId}`;
    const href = typeof location.href === 'string' ? location.href : '';
    if (href === '') return '';
    return href.replace(/[?#].*$/, '');
  } catch {
    return '';
  }
}

interface LocationLike {
  search?: unknown;
  hash?: unknown;
  href?: unknown;
}

function readVkAppId(location: LocationLike): string {
  const queries: string[] = [];
  try {
    if (typeof location.search === 'string' && location.search !== '') {
      queries.push(location.search);
    }
  } catch {
    // Недоступный location.search игнорируем.
  }
  try {
    if (typeof location.hash === 'string' && location.hash !== '') {
      const hash = location.hash.replace(/^#/, '');
      const queryStart = hash.indexOf('?');
      const hashQuery = queryStart >= 0 ? hash.slice(queryStart + 1) : hash;
      if (hashQuery !== '') queries.push(hashQuery);
    }
  } catch {
    // Недоступный location.hash игнорируем.
  }
  for (const query of queries) {
    try {
      const params = new URLSearchParams(query);
      const appId = params.get('vk_app_id');
      if (appId && /^\d+$/.test(appId)) return appId;
    } catch {
      // Некорректная query-строка игнорируется.
    }
  }
  return '';
}

/** Пригласить друга (VKWebAppShowInviteBox). Вне ВК/без bridge — false. */
export function showInviteBox(): Promise<boolean> {
  return callVkSocial('VKWebAppShowInviteBox', {});
}

/** Добавить игру в избранное (VKWebAppAddToFavorites). Вне ВК/без bridge — false. */
export function addToFavorites(): Promise<boolean> {
  return callVkSocial('VKWebAppAddToFavorites', {});
}

/** Поделиться игрой/ссылкой (VKWebAppShare). Вне ВК/без bridge — false. */
export function shareGame(link?: string): Promise<boolean> {
  const explicit = typeof link === 'string' ? link.trim() : '';
  const resolved = explicit !== '' ? explicit : getGameShareLink();
  return callVkSocial('VKWebAppShare', resolved !== '' ? { link: resolved } : {});
}

/** Показать лидерборд ВК (VKWebAppShowLeaderBoardBox). user_result нормализуется в >= 0. */
export function showLeaderBoardBox(userResult: number): Promise<boolean> {
  const normalized = typeof userResult === 'number' && Number.isFinite(userResult)
    ? Math.max(0, Math.floor(userResult))
    : 0;
  return callVkSocial('VKWebAppShowLeaderBoardBox', { user_result: normalized });
}

function teardownRuntime(): void {
  if (lifecycleCleanup) {
    const cleanup = lifecycleCleanup;
    lifecycleCleanup = null;
    try {
      cleanup();
    } catch {
      // Игнорируем ошибки очистки жизненного цикла в тестах.
    }
  }
  unsubscribeInsets();
  initPromise = null;
  hooks = {};
  lastInterstitialAt = null;
}

/**
 * Для тестов: подменяет VK Bridge и опции окружения, сбрасывая состояние init/подписок.
 * bridge === null имитирует отсутствие SDK.
 */
export function setVkPlatformBridgeForTests(
  bridge: VkBridgeLike | null,
  options: VkPlatformTestOptions = {},
): void {
  teardownRuntime();
  setVkBridgeForTests(bridge);
  testOptions = { ...options };
}

/** Для тестов: полный сброс платформенного слоя и возврат обычной ленивой загрузки SDK. */
export function resetVkPlatformForTests(): void {
  teardownRuntime();
  resetVkBridgeForTests();
  testOptions = {};
}
