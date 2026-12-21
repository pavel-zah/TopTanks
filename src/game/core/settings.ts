// Настройки TopTanks (музыка, звук, тряска экрана): чистая логика без Phaser/DOM/таймеров.
// Хранятся как JSON в PlatformAdapter под ключом SETTINGS.storageKey.
// Импорт constants.ts с `.ts`, чтобы Node 24 запускал модуль через type stripping.

import { SETTINGS } from '../constants.ts';

export interface GameSettings {
  music: boolean;
  sound: boolean;
  shake: boolean;
}

export type SettingKey = keyof GameSettings;

/** Все ключи настроек в порядке отображения на экране настроек. */
export const SETTING_KEYS: readonly SettingKey[] = ['music', 'sound', 'shake'];

/** Новый объект с дефолтными настройками (из constants.ts). */
function createDefaults(): GameSettings {
  return {
    music: SETTINGS.defaults.music,
    sound: SETTINGS.defaults.sound,
    shake: SETTINGS.defaults.shake,
  };
}

/** Поле принимается только если это строго boolean, иначе — дефолт этого поля. */
function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Приводит произвольное значение к GameSettings: не объект/массив/мусор → дефолты,
 * частично валидный объект сохраняет валидные булевы поля, лишние поля игнорируются.
 */
export function normalizeSettings(value: unknown): GameSettings {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return createDefaults();
  }
  const record = value as Record<string, unknown>;
  return {
    music: readBoolean(record.music, SETTINGS.defaults.music),
    sound: readBoolean(record.sound, SETTINGS.defaults.sound),
    shake: readBoolean(record.shake, SETTINGS.defaults.shake),
  };
}

/**
 * Разбирает сохранённую строку JSON: null/пустая строка/битый JSON/не объект → дефолты.
 * Всегда возвращает новый объект ровно с тремя булевыми полями.
 */
export function parseSettings(raw: string | null): GameSettings {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return createDefaults();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return createDefaults();
  }
  return normalizeSettings(parsed);
}

/** Сериализует настройки в JSON ровно с тремя булевыми полями. */
export function serializeSettings(settings: GameSettings): string {
  const normalized = normalizeSettings(settings);
  return JSON.stringify({
    music: normalized.music,
    sound: normalized.sound,
    shake: normalized.shake,
  });
}

/** Возвращает новый объект с переключённым полем; вход не мутируется. */
export function toggleSetting(settings: GameSettings, key: SettingKey): GameSettings {
  const current = normalizeSettings(settings);
  if (key === 'music') return { ...current, music: !current.music };
  if (key === 'sound') return { ...current, sound: !current.sound };
  return { ...current, shake: !current.shake };
}

/** Возвращает новый объект с установленным булевым полем; вход не мутируется. */
export function setSetting(
  settings: GameSettings,
  key: SettingKey,
  value: boolean,
): GameSettings {
  const current = normalizeSettings(settings);
  const next = value === true;
  if (key === 'music') return { ...current, music: next };
  if (key === 'sound') return { ...current, sound: next };
  return { ...current, shake: next };
}
