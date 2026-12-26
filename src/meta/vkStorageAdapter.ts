// Шардированное хранилище мета-игры для VK Games Storage:
// прогресс делится на tt_core_v1 / tt_units_v1 / tt_meta_v1, настройки — в tt_settings_v1.
// Каждый ключ VK Storage ограничен 4096 байтами, поэтому перед отправкой проверяется
// лимит 4000 байт и при необходимости режутся некритичные поля (records, claimedProgressLevels).
// Двойная запись: localStorage обновляется сразу, VK — последовательной очередью с debounce.
// При старте VK и localStorage сливаются по шардам через поле updatedAt (tie → VK).
// Модуль безопасен в Node: @vkontakte/vk-bridge не импортируется статически.

import { createDefaultProgress, createDefaultSettings } from './defaults.ts';
import type { GameProgress, GameSettings } from './types.ts';
import {
  LEGACY_SETTINGS_KEY,
  STORAGE_VERSION,
  encodeProgressForStorage,
  normalizeProgress,
  normalizeSettings,
  parseLegacySettings,
  serializeSettings,
  utf8ByteLength,
} from './storage/serialization.ts';
import { isVkEnvironment } from './storage/StorageService.ts';
import type { LocalStorageLike, VkBridgeLike } from './storage/StorageService.ts';
import { getVkBridge } from '../platform/vkBridge.ts';
import { waitForVkPlatformReady } from '../platform/vkPlatform.ts';

/** Ключи шардов прогресса и настроек в VK Games Storage / localStorage. */
export const VK_STORAGE_KEYS = {
  core: 'tt_core_v1',
  units: 'tt_units_v1',
  meta: 'tt_meta_v1',
  settings: 'tt_settings_v1',
} as const;

/** Старые ключи StorageService (читаются для миграции, никогда не удаляются). */
export const LEGACY_KEYS = {
  settings: 'game_settings',
  progress: 'game_progress',
} as const;

/** Лимит записи одного ключа в VK Storage с запасом от жёстких 4096 байт. */
export const VK_SHARD_LIMIT_BYTES = 4000;

/** Debounce отправки изменённых ключей в VK, мс (ТЗ: 800–1500 мс). */
export const VK_SAVE_DEBOUNCE_MS = 1000;

/** Таймаут ожидания готовности платформы ВК при старте, мс. */
export const VK_STORAGE_INIT_TIMEOUT_MS = 5000;



/** Ключ шарда прогресса. */
type ProgressShardName = 'core' | 'units' | 'meta';
type StorageKey = (typeof VK_STORAGE_KEYS)[keyof typeof VK_STORAGE_KEYS];

const PROGRESS_SHARDS: readonly ProgressShardName[] = ['core', 'units', 'meta'];
const UNITS_SHARD_FIELDS = ['tanks', 'unlockedSkins', 'selectedSkins'] as const;
const META_SHARD_FIELDS = ['achievements', 'meta'] as const;
const UNITS_FIELD_SET = new Set<string>(UNITS_SHARD_FIELDS);
const META_FIELD_SET = new Set<string>(META_SHARD_FIELDS);

/** Ключи, которые читаются из VK одним VKWebAppStorageGet. */
const VK_GET_KEYS = [
  VK_STORAGE_KEYS.core,
  VK_STORAGE_KEYS.units,
  VK_STORAGE_KEYS.meta,
  VK_STORAGE_KEYS.settings,
  LEGACY_KEYS.progress,
  LEGACY_KEYS.settings,
] as const;

/** Минимальный контракт хранилища для MetaStore (StorageService тоже подходит структурно). */
export interface MetaStorage {
  init(): Promise<void>;
  loadSettings(): Promise<GameSettings>;
  saveSettings(settings: GameSettings): Promise<void>;
  loadProgress(): Promise<GameProgress>;
  saveProgress(progress: GameProgress): Promise<void>;
  resetProgress(): Promise<void>;
  flush(): Promise<void>;
}

export interface VkStorageAdapterOptions {
  /** Для тестов: мок VK Bridge; по умолчанию лениво берётся из platform/vkBridge. */
  bridge?: VkBridgeLike;
  /** Для тестов: мок localStorage; по умолчанию window.localStorage (в try/catch). */
  local?: LocalStorageLike;
  /** Для тестов: мок окружения ВК; по умолчанию isVkEnvironment(). */
  isVk?: boolean;
  debounceMs?: number;
  now?: () => number;
  /** Для тестов: ожидание готовности платформы ВК (VKWebAppInit и т.п.). */
  waitForVk?: () => Promise<void>;
  /** Для тестов: таймаут ожидания платформы ВК; по умолчанию VK_STORAGE_INIT_TIMEOUT_MS. */
  initTimeoutMs?: number;
}

interface ParsedEnvelope {
  fields: Record<string, unknown>;
  updatedAt: number;
  /** Шард был обрезан под лимит VK (маркер в обёртке, не в полях прогресса). */
  truncated: boolean;
}

interface ShardResolution {
  origin: 'vk' | 'local' | 'legacy' | 'none';
  updatedAt: number;
  fields: Record<string, unknown>;
  truncated: boolean;
  /** Полная локальная копия выбрана поверх такой же по updatedAt обрезанной VK-версии. */
  skipVkSync: boolean;
}

interface CompactedShard {
  fields: Record<string, unknown>;
  raw: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readUpdatedAt(value: Record<string, unknown>): number {
  const raw = value.updatedAt;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 0;
}

/** Разбирает JSON-обёртку шарда: version/updatedAt в корне + поля шарда плоско. */
function parseEnvelope(raw: string | null | undefined): ParsedEnvelope | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const fields: Record<string, unknown> = {};
  for (const key of Object.keys(parsed)) {
    if (key === 'version' || key === 'updatedAt' || key === 'truncated') continue;
    fields[key] = parsed[key];
  }
  return {
    fields,
    updatedAt: readUpdatedAt(parsed),
    truncated: parsed.truncated === true,
  };
}

function serializeShard(
  fields: Record<string, unknown>,
  updatedAt: number,
  truncated = false,
): string {
  const safeUpdatedAt =
    typeof updatedAt === 'number' && Number.isFinite(updatedAt)
      ? Math.max(0, Math.trunc(updatedAt))
      : 0;
  return JSON.stringify({
    ...fields,
    version: STORAGE_VERSION,
    updatedAt: safeUpdatedAt,
    ...(truncated ? { truncated: true } : {}),
  });
}

/** Поля шарда прогресса: units/meta — фиксированные списки, core — всё остальное. */
function pickProgressShardFields(
  shard: ProgressShardName,
  source: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (shard === 'units') {
    for (const key of UNITS_SHARD_FIELDS) {
      if (Object.hasOwn(source, key)) result[key] = source[key];
    }
    return result;
  }
  if (shard === 'meta') {
    for (const key of META_SHARD_FIELDS) {
      if (Object.hasOwn(source, key)) result[key] = source[key];
    }
    return result;
  }
  for (const key of Object.keys(source)) {
    if (key === 'version' || key === 'updatedAt') continue;
    if (UNITS_FIELD_SET.has(key) || META_FIELD_SET.has(key)) continue;
    result[key] = source[key];
  }
  return result;
}

/**
 * Выбирает более свежую обёртку. При равном updatedAt приоритет у VK,
 * кроме случая, когда VK-версия обрезана, а локальная полная и не старше VK.
 */
function pickNewestEnvelope(
  vkEnvelope: ParsedEnvelope | null,
  localEnvelope: ParsedEnvelope | null,
): { source: 'vk' | 'local'; envelope: ParsedEnvelope } | null {
  if (vkEnvelope && localEnvelope) {
    if (
      vkEnvelope.truncated &&
      !localEnvelope.truncated &&
      localEnvelope.updatedAt >= vkEnvelope.updatedAt
    ) {
      return { source: 'local', envelope: localEnvelope };
    }
    return localEnvelope.updatedAt > vkEnvelope.updatedAt
      ? { source: 'local', envelope: localEnvelope }
      : { source: 'vk', envelope: vkEnvelope };
  }
  if (vkEnvelope) return { source: 'vk', envelope: vkEnvelope };
  if (localEnvelope) return { source: 'local', envelope: localEnvelope };
  return null;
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

function resolveWindowLocalStorage(): LocalStorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch (error) {
    console.error('[vkStorageAdapter] localStorage is unavailable', error);
    return null;
  }
}

function unrefTimer(timer: ReturnType<typeof setTimeout>): void {
  if (typeof timer === 'object' && timer !== null && 'unref' in timer) {
    const maybeUnref = (timer as { unref?: unknown }).unref;
    if (typeof maybeUnref === 'function') maybeUnref.call(timer);
  }
}

/**
 * Обрезает некритичные поля core-шарда, чтобы он влез в лимит VK:
 * сначала рекорды уровней (с конца), затем хвост claimedProgressLevels.
 * Валюты, уровень и прочие критичные поля не трогаются.
 */
function compactCoreShard(
  fields: Record<string, unknown>,
  updatedAt: number,
): CompactedShard | null {
  // Маркер truncated входит в размер шарда, поэтому учитываем его сразу.
  const sizeOf = (value: Record<string, unknown>): number =>
    utf8ByteLength(serializeShard(value, updatedAt, true));
  let current: Record<string, unknown> = { ...fields };
  let changed = false;

  if (isRecord(current.records)) {
    const records = { ...current.records };
    const keys = Object.keys(records);
    for (let index = keys.length - 1; index >= 0; index -= 1) {
      if (sizeOf({ ...current, records }) <= VK_SHARD_LIMIT_BYTES) break;
      delete records[keys[index]];
      changed = true;
    }
    current = { ...current, records };
  }

  if (sizeOf(current) > VK_SHARD_LIMIT_BYTES && Array.isArray(current.claimedProgressLevels)) {
    const levels = current.claimedProgressLevels;
    const base: Record<string, unknown> = { ...current, claimedProgressLevels: [] };
    if (sizeOf(base) > VK_SHARD_LIMIT_BYTES) return null;
    let low = 0;
    let high = levels.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      const candidate = { ...base, claimedProgressLevels: levels.slice(0, mid) };
      if (sizeOf(candidate) <= VK_SHARD_LIMIT_BYTES) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    current = { ...base, claimedProgressLevels: levels.slice(0, low) };
    changed = true;
  }

  if (!changed) return null;
  if (sizeOf(current) > VK_SHARD_LIMIT_BYTES) return null;
  return { fields: current, raw: serializeShard(current, updatedAt, true) };
}

export class VkStorageAdapter implements MetaStorage {
  readonly isVk: boolean;

  private bridge: VkBridgeLike | undefined;
  private readonly local: LocalStorageLike | null;
  private readonly debounceMs: number;
  private readonly now: () => number;
  private readonly waitForVk: () => Promise<void>;
  private readonly initTimeoutMs: number;

  private settingsCache: GameSettings = createDefaultSettings();
  private progressCache: GameProgress = createDefaultProgress();

  private initPromise: Promise<void> | null = null;
  private initialized = false;
  private vkReady = false;

  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly dirtyWrites = new Map<string, string>();
  private sendQueue: Promise<void> = Promise.resolve();

  private lastKnownUpdatedAt = -1;
  private readonly lastFields: Partial<Record<StorageKey, string>> = {};

  private lifecycleRegistered = false;
  private lifecycleCleanup: (() => void) | null = null;

  constructor(options: VkStorageAdapterOptions = {}) {
    this.isVk = options.isVk ?? isVkEnvironment();
    this.bridge = options.bridge;
    this.local = options.local ?? resolveWindowLocalStorage();
    this.debounceMs = options.debounceMs ?? VK_SAVE_DEBOUNCE_MS;
    this.now = options.now ?? (() => Date.now());
    this.waitForVk =
      options.waitForVk ?? (options.bridge ? async () => undefined : waitForVkPlatformReady);
    this.initTimeoutMs = options.initTimeoutMs ?? VK_STORAGE_INIT_TIMEOUT_MS;
  }

  /** Идемпотентная инициализация: ожидание VK, чтение VK+localStorage, мердж по updatedAt. */
  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.doInit();
    return this.initPromise;
  }

  /** Возвращает новый объект настроек (до init — авто-инициализация). */
  async loadSettings(): Promise<GameSettings> {
    if (!this.initialized) await this.init();
    return normalizeSettings(this.settingsCache);
  }

  /** Сохраняет настройки: сразу в localStorage, в VK — с debounce. */
  async saveSettings(settings: GameSettings): Promise<void> {
    if (!this.initialized) await this.init();
    const normalized = normalizeSettings(settings);
    this.settingsCache = normalized;
    const key = VK_STORAGE_KEYS.settings;
    const payload = JSON.stringify(normalized);
    let marked = false;
    if (this.lastFields[key] !== payload) {
      const updatedAt = this.nextUpdatedAt();
      const raw = serializeSettings(normalized, updatedAt);
      this.lastFields[key] = payload;
      this.setLocalItem(key, raw);
      if (this.canSendToVk()) {
        const vkRaw = this.prepareValueForVk(key, raw);
        if (vkRaw !== null) {
          this.dirtyWrites.set(key, vkRaw);
          marked = true;
        }
      }
    }
    if (this.canSendToVk() && (marked || this.dirtyWrites.size > 0)) {
      this.scheduleVkSend();
    }
  }

  /** Возвращает новый объект прогресса (до init — авто-инициализация). */
  async loadProgress(): Promise<GameProgress> {
    if (!this.initialized) await this.init();
    return normalizeProgress(this.progressCache);
  }

  /** Сохраняет прогресс: изменившиеся шарды сразу в localStorage, в VK — с debounce. */
  async saveProgress(progress: GameProgress): Promise<void> {
    if (!this.initialized) await this.init();
    const normalized = normalizeProgress(progress);
    this.progressCache = normalized;
    const encoded = encodeProgressForStorage(normalized);
    let saveUpdatedAt: number | null = null;
    const getUpdatedAt = (): number => {
      if (saveUpdatedAt === null) saveUpdatedAt = this.nextUpdatedAt();
      return saveUpdatedAt;
    };
    let marked = false;
    for (const shard of PROGRESS_SHARDS) {
      const key = VK_STORAGE_KEYS[shard];
      const fields = pickProgressShardFields(shard, encoded);
      const payload = JSON.stringify(fields);
      if (this.lastFields[key] === payload) continue;
      const updatedAt = getUpdatedAt();
      const raw = serializeShard(fields, updatedAt);
      this.lastFields[key] = payload;
      this.setLocalItem(key, raw);
      if (this.canSendToVk()) {
        const vkRaw = this.prepareProgressShardForVk(shard, fields, updatedAt);
        if (vkRaw !== null) {
          this.dirtyWrites.set(key, vkRaw);
          marked = true;
        }
      }
    }
    if (this.canSendToVk() && (marked || this.dirtyWrites.size > 0)) {
      this.scheduleVkSend();
    }
  }

  /** Сбрасывает прогресс к дефолтному: все 3 шарда с новым монотонным updatedAt. */
  async resetProgress(): Promise<void> {
    if (!this.initialized) await this.init();
    const fresh = createDefaultProgress();
    this.progressCache = fresh;
    const encoded = encodeProgressForStorage(fresh);
    const updatedAt = this.nextUpdatedAt();
    for (const shard of PROGRESS_SHARDS) {
      const key = VK_STORAGE_KEYS[shard];
      const fields = pickProgressShardFields(shard, encoded);
      this.lastFields[key] = JSON.stringify(fields);
      const raw = serializeShard(fields, updatedAt);
      this.setLocalItem(key, raw);
      if (this.canSendToVk()) {
        const vkRaw = this.prepareProgressShardForVk(shard, fields, updatedAt);
        if (vkRaw !== null) this.dirtyWrites.set(key, vkRaw);
      }
    }
    await this.flush();
  }

  /** Немедленно отправляет накопленные dirty-ключи в VK и дожидается очереди. */
  async flush(): Promise<void> {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.canSendToVk() && this.dirtyWrites.size > 0) {
      void this.enqueuePendingSend();
    }
    await this.sendQueue;
  }

  /** Снимает таймер и lifecycle-листенеры (для тестов/пересоздания адаптера). */
  dispose(): void {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.lifecycleCleanup?.();
    this.lifecycleCleanup = null;
    this.lifecycleRegistered = false;
  }

  private async doInit(): Promise<void> {
    this.registerLifecycleListeners();
    // localStorage читаем сразу, не дожидаясь готовности платформы VK.
    const localValues = this.readLocalValues();
    try {
      if (this.isVk) {
        await this.resolveVkBridge();
      }
      if (this.canSendToVk() && this.bridge) {
        let vkValues: Map<string, string> | null = null;
        try {
          const response = await this.sendStorageGetWithTimeout();
          vkValues = extractStorageValues(response);
        } catch (error) {
          console.error(
            '[vkStorageAdapter] VKWebAppStorageGet failed, fallback to localStorage',
            error,
          );
        }
        this.mergeSnapshot(localValues, vkValues);
      } else {
        this.mergeSnapshot(localValues, null);
      }
    } catch (error) {
      console.error('[vkStorageAdapter] init failed, using default state', error);
      this.settingsCache = createDefaultSettings();
      this.progressCache = createDefaultProgress();
    }
    this.initialized = true;
    if (this.canSendToVk() && this.dirtyWrites.size > 0) {
      this.scheduleVkSend();
    }
  }

  private async resolveVkBridge(): Promise<void> {
    if (!this.bridge) {
      try {
        const resolved = await getVkBridge();
        if (resolved) this.bridge = resolved;
      } catch (error) {
        console.error('[vkStorageAdapter] failed to load VK Bridge', error);
      }
    }
    if (!this.bridge) return;
    try {
      await this.waitForVkWithTimeout();
      this.vkReady = true;
    } catch (error) {
      this.vkReady = false;
      console.error('[vkStorageAdapter] VK platform init failed, using localStorage', error);
    }
  }

  private async waitForVkWithTimeout(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      await new Promise<void>((resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`VK platform init timeout after ${this.initTimeoutMs} ms`));
        }, this.initTimeoutMs);
        unrefTimer(timer);
        Promise.resolve()
          .then(() => this.waitForVk())
          .then(resolve, reject);
      });
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  /** VKWebAppStorageGet с таймаутом, чтобы зависший вызов не блокировал boot. */
  private async sendStorageGetWithTimeout(): Promise<unknown> {
    const bridge = this.bridge;
    if (!bridge) throw new Error('VK Bridge is not available');
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      return await new Promise<unknown>((resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`VKWebAppStorageGet timeout after ${this.initTimeoutMs} ms`));
        }, this.initTimeoutMs);
        unrefTimer(timer);
        Promise.resolve()
          .then(() => bridge.send('VKWebAppStorageGet', { keys: [...VK_GET_KEYS] }))
          .then(resolve, reject);
      });
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  private canSendToVk(): boolean {
    return this.isVk && this.vkReady && this.bridge !== undefined;
  }

  private observeUpdatedAt(value: number): void {
    if (Number.isFinite(value) && value > this.lastKnownUpdatedAt) {
      this.lastKnownUpdatedAt = Math.trunc(value);
    }
  }

  /** Монотонный updatedAt: max(now, lastKnown + 1). */
  private nextUpdatedAt(): number {
    const rawNow = this.now();
    const base = Number.isFinite(rawNow) ? Math.trunc(rawNow) : 0;
    const next = Math.max(base, this.lastKnownUpdatedAt + 1);
    this.lastKnownUpdatedAt = next;
    return next;
  }

  private readLocalValues(): Map<string, string> {
    const values = new Map<string, string>();
    const keys = [...VK_GET_KEYS, LEGACY_SETTINGS_KEY];
    for (const key of keys) {
      const value = this.getLocalItem(key);
      if (value !== null) values.set(key, value);
    }
    return values;
  }

  private mergeSnapshot(
    localValues: Map<string, string>,
    vkValues: Map<string, string> | null,
  ): void {
    const syncToVk = vkValues !== null && this.canSendToVk();
    const vk = vkValues ?? new Map<string, string>();

    const legacyProgress = this.resolveLegacyProgress(
      localValues.get(LEGACY_KEYS.progress),
      vk.get(LEGACY_KEYS.progress),
    );
    const resolutions: Record<ProgressShardName, ShardResolution> = {
      core: this.resolveProgressShard(
        'core',
        localValues.get(VK_STORAGE_KEYS.core),
        vk.get(VK_STORAGE_KEYS.core),
      ),
      units: this.resolveProgressShard(
        'units',
        localValues.get(VK_STORAGE_KEYS.units),
        vk.get(VK_STORAGE_KEYS.units),
      ),
      meta: this.resolveProgressShard(
        'meta',
        localValues.get(VK_STORAGE_KEYS.meta),
        vk.get(VK_STORAGE_KEYS.meta),
      ),
    };

    // Legacy game_progress перекрывает только те шарды, где он строго свежее
    // (или шарда ещё нет); при равном updatedAt остаётся новый шард.
    let legacyZeroTs: number | null = null;
    if (legacyProgress) {
      for (const shard of PROGRESS_SHARDS) {
        const current = resolutions[shard];
        if (current.origin !== 'none' && legacyProgress.updatedAt <= current.updatedAt) {
          continue;
        }
        let updatedAt = legacyProgress.updatedAt;
        if (updatedAt <= 0) {
          if (legacyZeroTs === null) legacyZeroTs = this.nextUpdatedAt();
          updatedAt = legacyZeroTs;
        }
        resolutions[shard] = {
          origin: 'legacy',
          updatedAt,
          fields: pickProgressShardFields(shard, legacyProgress.fields),
          truncated: false,
          skipVkSync: false,
        };
      }
    }

    const hasProgressData =
      legacyProgress !== null ||
      PROGRESS_SHARDS.some((shard) => resolutions[shard].origin !== 'none');
    if (!hasProgressData) {
      // Совсем нет сохранений — новый игрок (а не «старый сейв» из normalizeProgress({})).
      this.progressCache = createDefaultProgress();
      for (const shard of PROGRESS_SHARDS) {
        delete this.lastFields[VK_STORAGE_KEYS[shard]];
      }
      this.mergeSettings(localValues, vk, syncToVk);
      return;
    }

    const combined: Record<string, unknown> = {};
    for (const shard of PROGRESS_SHARDS) {
      Object.assign(combined, resolutions[shard].fields);
    }
    const normalizedProgress = normalizeProgress(combined);
    const encoded = encodeProgressForStorage(normalizedProgress);
    this.progressCache = normalizedProgress;

    for (const shard of PROGRESS_SHARDS) {
      const key = VK_STORAGE_KEYS[shard];
      const resolved = resolutions[shard];
      if (resolved.origin === 'none') {
        delete this.lastFields[key];
        continue;
      }
      const fields = pickProgressShardFields(shard, encoded);
      this.lastFields[key] = JSON.stringify(fields);
      const raw = serializeShard(fields, resolved.updatedAt, resolved.truncated);
      this.setLocalItem(key, raw);
      if (
        syncToVk &&
        !resolved.skipVkSync &&
        (resolved.origin === 'local' || resolved.origin === 'legacy')
      ) {
        const vkRaw = this.prepareProgressShardForVk(shard, fields, resolved.updatedAt);
        if (vkRaw !== null) this.dirtyWrites.set(key, vkRaw);
      }
    }

    this.mergeSettings(localValues, vk, syncToVk);
  }

  private resolveProgressShard(
    shard: ProgressShardName,
    localRaw: string | undefined,
    vkRaw: string | undefined,
  ): ShardResolution {
    const localEnvelope = parseEnvelope(localRaw);
    const vkEnvelope = parseEnvelope(vkRaw);
    if (localEnvelope) this.observeUpdatedAt(localEnvelope.updatedAt);
    if (vkEnvelope) this.observeUpdatedAt(vkEnvelope.updatedAt);
    const picked = pickNewestEnvelope(vkEnvelope, localEnvelope);
    if (!picked) {
      return { origin: 'none', updatedAt: -1, fields: {}, truncated: false, skipVkSync: false };
    }
    const truncated = picked.envelope.truncated;
    // VK уже хранит актуальную обрезанную версию с тем же updatedAt — повторно слать не нужно.
    const skipVkSync =
      picked.source === 'local' &&
      !truncated &&
      vkEnvelope !== null &&
      vkEnvelope.truncated &&
      localEnvelope !== null &&
      localEnvelope.updatedAt === vkEnvelope.updatedAt;
    return {
      origin: picked.source,
      updatedAt: picked.envelope.updatedAt,
      fields: pickProgressShardFields(shard, picked.envelope.fields),
      truncated,
      skipVkSync,
    };
  }

  private resolveLegacyProgress(
    localRaw: string | undefined,
    vkRaw: string | undefined,
  ): { fields: Record<string, unknown>; updatedAt: number } | null {
    const localEnvelope = parseEnvelope(localRaw);
    const vkEnvelope = parseEnvelope(vkRaw);
    if (localEnvelope) this.observeUpdatedAt(localEnvelope.updatedAt);
    if (vkEnvelope) this.observeUpdatedAt(vkEnvelope.updatedAt);
    const picked = pickNewestEnvelope(vkEnvelope, localEnvelope);
    if (!picked) return null;
    const progress = normalizeProgress(picked.envelope.fields);
    return {
      fields: encodeProgressForStorage(progress),
      updatedAt: picked.envelope.updatedAt,
    };
  }

  private mergeSettings(
    localValues: Map<string, string>,
    vk: Map<string, string>,
    syncToVk: boolean,
  ): void {
    interface SettingsCandidate {
      origin: 'new-vk' | 'new-local' | 'legacy-vk' | 'legacy-local' | 'old-local';
      updatedAt: number;
      value: GameSettings;
    }
    const candidates: SettingsCandidate[] = [];

    const localNew = parseEnvelope(localValues.get(VK_STORAGE_KEYS.settings));
    const vkNew = parseEnvelope(vk.get(VK_STORAGE_KEYS.settings));
    if (localNew) this.observeUpdatedAt(localNew.updatedAt);
    if (vkNew) this.observeUpdatedAt(vkNew.updatedAt);
    const newPick = pickNewestEnvelope(vkNew, localNew);
    if (newPick) {
      candidates.push({
        origin: newPick.source === 'vk' ? 'new-vk' : 'new-local',
        updatedAt: newPick.envelope.updatedAt,
        value: normalizeSettings(newPick.envelope.fields),
      });
    }

    const localLegacy = parseEnvelope(localValues.get(LEGACY_KEYS.settings));
    const vkLegacy = parseEnvelope(vk.get(LEGACY_KEYS.settings));
    if (localLegacy) this.observeUpdatedAt(localLegacy.updatedAt);
    if (vkLegacy) this.observeUpdatedAt(vkLegacy.updatedAt);
    const legacyPick = pickNewestEnvelope(vkLegacy, localLegacy);
    if (legacyPick) {
      candidates.push({
        origin: legacyPick.source === 'vk' ? 'legacy-vk' : 'legacy-local',
        updatedAt: legacyPick.envelope.updatedAt,
        value: normalizeSettings(legacyPick.envelope.fields),
      });
    }

    const oldLocal = parseLegacySettings(localValues.get(LEGACY_SETTINGS_KEY));
    if (oldLocal) {
      candidates.push({ origin: 'old-local', updatedAt: 0, value: oldLocal });
    }

    // Кандидаты идут по приоритету (новый шард → game_settings → toptanks.settings.v1),
    // поэтому при равном updatedAt побеждает более приоритетный источник.
    let best: SettingsCandidate | null = null;
    for (const candidate of candidates) {
      if (!best || candidate.updatedAt > best.updatedAt) best = candidate;
    }
    const key = VK_STORAGE_KEYS.settings;
    if (!best) {
      this.settingsCache = createDefaultSettings();
      delete this.lastFields[key];
      return;
    }

    const value = normalizeSettings(best.value);
    this.settingsCache = value;
    const resolvedTs = best.updatedAt > 0 ? best.updatedAt : this.nextUpdatedAt();
    const payload = JSON.stringify(value);
    this.lastFields[key] = payload;
    const raw = serializeSettings(value, resolvedTs);
    this.setLocalItem(key, raw);

    const shouldSync =
      best.origin === 'new-local' ||
      best.origin === 'legacy-vk' ||
      best.origin === 'legacy-local' ||
      best.origin === 'old-local' ||
      resolvedTs !== best.updatedAt;
    if (syncToVk && shouldSync) {
      const vkRaw = this.prepareValueForVk(key, raw);
      if (vkRaw !== null) this.dirtyWrites.set(key, vkRaw);
    }
  }

  private prepareProgressShardForVk(
    shard: ProgressShardName,
    fields: Record<string, unknown>,
    updatedAt: number,
  ): string | null {
    const key = VK_STORAGE_KEYS[shard];
    const raw = serializeShard(fields, updatedAt);
    const bytes = utf8ByteLength(raw);
    if (bytes <= VK_SHARD_LIMIT_BYTES) return raw;
    console.warn(
      `[vkStorageAdapter] ${key} exceeds ${VK_SHARD_LIMIT_BYTES} bytes (${bytes}), compacting non-critical fields for VK Storage`,
    );
    const compacted = shard === 'core' ? compactCoreShard(fields, updatedAt) : null;
    if (compacted) {
      const compactedBytes = utf8ByteLength(compacted.raw);
      console.warn(
        `[vkStorageAdapter] ${key} compacted to ${compactedBytes} bytes for VK Storage`,
      );
      return compacted.raw;
    }
    console.warn(
      `[vkStorageAdapter] ${key} still exceeds ${VK_SHARD_LIMIT_BYTES} bytes after compaction; VK send skipped, localStorage copy kept`,
    );
    console.error(`[vkStorageAdapter] ${key} exceeds ${VK_SHARD_LIMIT_BYTES} bytes and cannot be sent to VK Storage`);
    return null;
  }

  private prepareValueForVk(key: StorageKey, raw: string): string | null {
    const bytes = utf8ByteLength(raw);
    if (bytes <= VK_SHARD_LIMIT_BYTES) return raw;
    console.warn(
      `[vkStorageAdapter] ${key} exceeds ${VK_SHARD_LIMIT_BYTES} bytes (${bytes}); VK send skipped, localStorage copy kept`,
    );
    console.error(`[vkStorageAdapter] ${key} exceeds ${VK_SHARD_LIMIT_BYTES} bytes and cannot be sent to VK Storage`);
    return null;
  }

  private scheduleVkSend(): void {
    if (!this.canSendToVk() || this.dirtyWrites.size === 0) return;
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.enqueuePendingSend();
    }, this.debounceMs);
    unrefTimer(this.saveTimer);
  }

  private enqueuePendingSend(): Promise<void> {
    if (!this.canSendToVk() || this.dirtyWrites.size === 0) {
      return this.sendQueue;
    }
    const batch = Array.from(this.dirtyWrites.entries());
    this.dirtyWrites.clear();
    const task = async (): Promise<void> => {
      for (const [key, value] of batch) {
        const sent = await this.sendKey(key, value);
        if (!sent && !this.dirtyWrites.has(key)) {
          this.dirtyWrites.set(key, value);
        }
      }
    };
    const run = this.sendQueue.then(task, task);
    this.sendQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async sendKey(key: string, value: string): Promise<boolean> {
    if (!this.canSendToVk() || !this.bridge) return false;
    const bytes = utf8ByteLength(value);
    if (bytes > VK_SHARD_LIMIT_BYTES) {
      console.warn(
        `[vkStorageAdapter] ${key} exceeds ${VK_SHARD_LIMIT_BYTES} bytes (${bytes}); VK send skipped`,
      );
      return false;
    }
    try {
      await this.bridge.send('VKWebAppStorageSet', { key, value });
      return true;
    } catch (error) {
      console.error(`[vkStorageAdapter] VKWebAppStorageSet failed for ${key}`, error);
      return false;
    }
  }

  private getLocalItem(key: string): string | null {
    if (!this.local) return null;
    try {
      const value = this.local.getItem(key);
      return typeof value === 'string' ? value : null;
    } catch (error) {
      console.error(`[vkStorageAdapter] localStorage.getItem failed for ${key}`, error);
      return null;
    }
  }

  private setLocalItem(key: string, value: string): void {
    if (!this.local) return;
    try {
      this.local.setItem(key, value);
    } catch (error) {
      console.error(`[vkStorageAdapter] localStorage.setItem failed for ${key}`, error);
    }
  }

  private registerLifecycleListeners(): void {
    if (this.lifecycleRegistered) return;
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    this.lifecycleRegistered = true;
    const flushOnLeave = (): void => {
      void this.flush().catch((error) => {
        console.error('[vkStorageAdapter] flush on page leave failed', error);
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
        console.error('[vkStorageAdapter] visibilitychange handler failed', error);
      }
    };
    try {
      window.addEventListener('pagehide', onPageHide);
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', onVisibilityChange);
      }
      this.lifecycleCleanup = () => {
        try {
          window.removeEventListener('pagehide', onPageHide);
        } catch {
          // Ошибка снятия обработчика не должна ломать dispose.
        }
        try {
          if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', onVisibilityChange);
          }
        } catch {
          // Ошибка снятия обработчика не должна ломать dispose.
        }
      };
    } catch (error) {
      console.error('[vkStorageAdapter] failed to register lifecycle listeners', error);
    }
  }
}

let vkStorageAdapterSingleton: VkStorageAdapter | null = null;

/** Singleton адаптера шардированного VK Storage для приложения. */
export function getVkStorageAdapter(): VkStorageAdapter {
  if (!vkStorageAdapterSingleton) vkStorageAdapterSingleton = new VkStorageAdapter();
  return vkStorageAdapterSingleton;
}
