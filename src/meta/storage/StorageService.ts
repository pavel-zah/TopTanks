// Сервис хранения мета-игры TopTanks: VK Games Storage + fallback на localStorage.
// Тяжёлый @vkontakte/vk-bridge подключается лениво в init(), чтобы Node-тесты не грузили его.

import { createDefaultProgress, createDefaultSettings } from '../defaults.ts';
import type { GameProgress, GameSettings } from '../types.ts';
import {
  LEGACY_SETTINGS_KEY,
  STORAGE_LIMIT_BYTES,
  normalizeProgress,
  normalizeSettings,
  parseLegacySettings,
  parseProgress,
  parseSettings,
  serializeProgress,
  serializeSettings,
  utf8ByteLength,
} from './serialization.ts';

export { STORAGE_LIMIT_BYTES };

/** Ключи VK Games Storage / localStorage. */
export const STORAGE_KEYS = {
  settings: 'game_settings',
  progress: 'game_progress',
} as const;

/** Debounce сохранения настроек, мс (ТЗ: 500–1000 мс). */
export const SETTINGS_SAVE_DEBOUNCE_MS = 700;

/** Таймаут VKWebAppInit, чтобы вне ВК не зависнуть. */
export const VK_INIT_TIMEOUT_MS = 2000;

const VK_LAUNCH_PARAM_NAMES = ['vk_app_id', 'vk_user_id', 'vk_platform'];
const VK_UA_PATTERN = /VKAndroidApp|VKiOS|VKWebApp|VKClient/i;

/** Минимальный контракт VK Bridge, нужный сервису (удобно мокать в тестах). */
export interface VkBridgeLike {
  send(method: string, params?: unknown): Promise<unknown>;
}

/** Минимальный контракт localStorage (удобно мокать в тестах). */
export interface LocalStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface StorageServiceOptions {
  /** Для тестов: мок VK Bridge; по умолчанию реальный @vkontakte/vk-bridge. */
  bridge?: VkBridgeLike;
  /** Для тестов: мок localStorage; по умолчанию window.localStorage (в try/catch). */
  local?: LocalStorageLike;
  /** Для тестов: mock окружения ВК; по умолчанию isVkEnvironment(). */
  isVk?: boolean;
  debounceMs?: number;
  now?: () => number;
  /** Для тестов: таймаут VKWebAppInit; по умолчанию VK_INIT_TIMEOUT_MS. */
  initTimeoutMs?: number;
}

/** Проверяет, запущена ли игра внутри VK Mini App (URL-параметры запуска или UA VK). */
export function isVkEnvironment(): boolean {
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

export class StorageService {
  readonly isVk: boolean;

  private bridge: VkBridgeLike | undefined;
  private readonly local: LocalStorageLike | null;
  private readonly debounceMs: number;
  private readonly now: () => number;
  private readonly initTimeoutMs: number;

  private settingsCache: GameSettings = createDefaultSettings();
  private progressCache: GameProgress = createDefaultProgress();

  private initPromise: Promise<void> | null = null;
  private initialized = false;
  private vkReady = false;
  private vkInitTask: Promise<boolean> | null = null;

  private settingsTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSettings: GameSettings | null = null;
  private settingsWaiters: Array<() => void> = [];
  private writeQueue: Promise<void> = Promise.resolve();
  private lifecycleRegistered = false;

  constructor(options: StorageServiceOptions = {}) {
    this.isVk = options.isVk ?? isVkEnvironment();
    this.bridge = options.bridge;
    this.local = options.local ?? resolveWindowLocalStorage();
    this.debounceMs = options.debounceMs ?? SETTINGS_SAVE_DEBOUNCE_MS;
    this.now = options.now ?? (() => Date.now());
    this.initTimeoutMs = options.initTimeoutMs ?? VK_INIT_TIMEOUT_MS;
  }

  /** Идемпотентная инициализация: VK WebAppInit → загрузка сохранений → кэш. */
  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.doInit();
    return this.initPromise;
  }

  /** Возвращает новый объект настроек из кэша (до init — авто-инициализация). */
  async loadSettings(): Promise<GameSettings> {
    if (!this.initialized) await this.init();
    return normalizeSettings(this.settingsCache);
  }

  /** Сохраняет настройки с debounce; повторный вызов перезапускает таймер. */
  saveSettings(settings: GameSettings): Promise<void> {
    const normalized = normalizeSettings(settings);
    this.settingsCache = normalized;
    this.pendingSettings = normalized;
    if (this.settingsTimer !== null) {
      clearTimeout(this.settingsTimer);
      this.settingsTimer = null;
    }
    const promise = new Promise<void>((resolve) => {
      this.settingsWaiters.push(resolve);
    });
    this.settingsTimer = setTimeout(() => {
      this.settingsTimer = null;
      void this.commitPendingSettings();
    }, this.debounceMs);
    return promise;
  }

  /** Возвращает новый объект прогресса из кэша (до init — авто-инициализация). */
  async loadProgress(): Promise<GameProgress> {
    if (!this.initialized) await this.init();
    return normalizeProgress(this.progressCache);
  }

  /** Сохраняет прогресс сразу; записи идут через очередь, чтобы не терять порядок. */
  saveProgress(progress: GameProgress): Promise<void> {
    const normalized = normalizeProgress(progress);
    this.progressCache = normalized;
    return this.enqueueWrite(() =>
      this.writeKey(STORAGE_KEYS.progress, serializeProgress(normalized, this.now())),
    );
  }

  /** Сбрасывает прогресс к дефолтному состоянию и записывает его. */
  async resetProgress(): Promise<void> {
    const fresh = createDefaultProgress();
    this.progressCache = fresh;
    await this.enqueueWrite(() =>
      this.writeKey(STORAGE_KEYS.progress, serializeProgress(fresh, this.now())),
    );
  }

  /** Немедленно сбрасывает отложенные настройки и дожидается всех записей. */
  async flush(): Promise<void> {
    if (this.settingsTimer !== null) {
      clearTimeout(this.settingsTimer);
      this.settingsTimer = null;
    }
    if (this.pendingSettings !== null) {
      await this.commitPendingSettings();
    }
    await this.writeQueue;
  }

  private async doInit(): Promise<void> {
    this.registerLifecycleListeners();
    const vkInitTask = this.startVkInit();
    try {
      if (this.isVk) {
        this.vkReady = await vkInitTask;
        if (this.vkReady) {
          await this.loadFromVk();
        } else {
          this.loadFromLocal();
        }
      } else {
        // Вне ВК не блокируем загрузку ожиданием VK: попытка идёт в фоне с таймаутом.
        void vkInitTask;
        this.loadFromLocal();
      }
    } catch (error) {
      console.error('[StorageService] init failed, using default state', error);
      this.settingsCache = createDefaultSettings();
      this.progressCache = createDefaultProgress();
    }
    this.initialized = true;
  }

  private startVkInit(): Promise<boolean> {
    if (!this.vkInitTask) this.vkInitTask = this.runVkInit();
    return this.vkInitTask;
  }

  private async runVkInit(): Promise<boolean> {
    const bridge = this.bridge ?? (await this.resolveBridge());
    if (!bridge) return false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const sendPromise = Promise.resolve(bridge.send('VKWebAppInit'));
      sendPromise.catch(() => undefined);
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`VKWebAppInit timeout after ${this.initTimeoutMs} ms`));
        }, this.initTimeoutMs);
      });
      await Promise.race([sendPromise, timeoutPromise]);
      return true;
    } catch (error) {
      // Вне ВК таймаут/ошибка VKWebAppInit ожидаемы и не засоряют консоль.
      if (this.isVk) {
        console.error('[StorageService] VKWebAppInit failed', error);
      }
      return false;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  private async resolveBridge(): Promise<VkBridgeLike | null> {
    if (this.bridge) return this.bridge;
    // В Node/SSR (без window) браузерную библиотеку VK Bridge не грузим.
    if (typeof window === 'undefined') return null;
    try {
      const moduleValue: unknown = await import('@vkontakte/vk-bridge');
      const moduleRecord = moduleValue as { default?: unknown };
      const candidate = moduleRecord.default ?? moduleValue;
      if (isBridgeLike(candidate)) {
        this.bridge = candidate;
        return candidate;
      }
      return null;
    } catch (error) {
      console.error('[StorageService] failed to load VK Bridge', error);
      return null;
    }
  }

  private async loadFromVk(): Promise<void> {
    const bridge = this.bridge;
    if (!bridge) {
      this.loadFromLocal();
      return;
    }
    try {
      const response = await bridge.send('VKWebAppStorageGet', {
        keys: [STORAGE_KEYS.settings, STORAGE_KEYS.progress],
      });
      const values = extractStorageValues(response);
      this.settingsCache = this.resolveSettings(values.get(STORAGE_KEYS.settings) ?? null);
      this.progressCache = parseProgress(values.get(STORAGE_KEYS.progress) ?? null);
    } catch (error) {
      console.error('[StorageService] VKWebAppStorageGet failed, fallback to localStorage', error);
      this.loadFromLocal();
    }
  }

  private loadFromLocal(): void {
    const rawSettings = this.getLocalItem(STORAGE_KEYS.settings);
    const rawProgress = this.getLocalItem(STORAGE_KEYS.progress);
    this.settingsCache = this.resolveSettings(rawSettings);
    this.progressCache = parseProgress(rawProgress);
  }

  private resolveSettings(raw: string | null): GameSettings {
    if (raw !== null && raw.trim() !== '') return parseSettings(raw);
    const legacy = parseLegacySettings(this.getLocalItem(LEGACY_SETTINGS_KEY));
    return legacy ?? createDefaultSettings();
  }

  private commitPendingSettings(): Promise<void> {
    const waiters = this.settingsWaiters.splice(0);
    const pending = this.pendingSettings;
    this.pendingSettings = null;
    const finish = (): void => {
      for (const resolve of waiters) resolve();
    };
    if (!pending) {
      finish();
      return Promise.resolve();
    }
    const writeTask = this.enqueueWrite(() =>
      this.writeKey(STORAGE_KEYS.settings, serializeSettings(pending, this.now())),
    );
    return writeTask.then(finish, finish);
  }

  private enqueueWrite(task: () => Promise<void>): Promise<void> {
    const run = this.writeQueue.then(task, task);
    this.writeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async writeKey(key: string, value: string): Promise<void> {
    const bytes = utf8ByteLength(value);
    if (bytes > STORAGE_LIMIT_BYTES) {
      console.error(
        `[StorageService] ${key} exceeds ${STORAGE_LIMIT_BYTES} bytes (${bytes}), saving copy to localStorage`,
      );
      this.setLocalItem(key, value);
      return;
    }
    if (this.isVk && this.vkReady && this.bridge) {
      try {
        await this.bridge.send('VKWebAppStorageSet', { key, value });
        return;
      } catch (error) {
        console.error(`[StorageService] VKWebAppStorageSet failed for ${key}`, error);
      }
    }
    this.setLocalItem(key, value);
  }

  private getLocalItem(key: string): string | null {
    if (!this.local) return null;
    try {
      const value = this.local.getItem(key);
      return typeof value === 'string' ? value : null;
    } catch (error) {
      console.error(`[StorageService] localStorage.getItem failed for ${key}`, error);
      return null;
    }
  }

  private setLocalItem(key: string, value: string): void {
    if (!this.local) return;
    try {
      this.local.setItem(key, value);
    } catch (error) {
      console.error(`[StorageService] localStorage.setItem failed for ${key}`, error);
    }
  }

  private registerLifecycleListeners(): void {
    if (this.lifecycleRegistered) return;
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    this.lifecycleRegistered = true;
    const flushOnLeave = (): void => {
      void this.flush().catch((error) => {
        console.error('[StorageService] flush on page leave failed', error);
      });
    };
    const onPageHide = (): void => {
      flushOnLeave();
    };
    const onVisibilityChange = (): void => {
      try {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          flushOnLeave();
        }
      } catch (error) {
        console.error('[StorageService] visibilitychange handler failed', error);
      }
    };
    try {
      window.addEventListener('pagehide', onPageHide);
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', onVisibilityChange);
      }
    } catch (error) {
      console.error('[StorageService] failed to register lifecycle listeners', error);
    }
  }
}

let storageServiceSingleton: StorageService | null = null;

/** Singleton StorageService для приложения (создаётся при первом обращении). */
export function getStorageService(): StorageService {
  if (!storageServiceSingleton) storageServiceSingleton = new StorageService();
  return storageServiceSingleton;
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

function resolveWindowLocalStorage(): LocalStorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch (error) {
    console.error('[StorageService] localStorage is unavailable', error);
    return null;
  }
}

function extractStorageValues(response: unknown): Map<string, string> {
  const values = new Map<string, string>();
  if (!isRecord(response)) return values;
  const rawKeys = response.keys;
  if (!Array.isArray(rawKeys)) return values;
  for (const entry of rawKeys) {
    if (!isRecord(entry)) continue;
    const key = entry.key;
    const value = entry.value;
    if (typeof key === 'string' && typeof value === 'string') {
      values.set(key, value);
    }
  }
  return values;
}
