// Локализация меню TopTanks (S14): текущая локаль, подписки и помощник tr().
// Без Phaser/DOM-зависимостей на верхнем уровне — модуль работает в node --test.

export type Locale = 'ru' | 'en';

type LocaleListener = (locale: Locale) => void;

const DEFAULT_LOCALE: Locale = 'ru';

let currentLocale: Locale = DEFAULT_LOCALE;
const listeners = new Set<LocaleListener>();

function normalizeLocale(value: unknown): Locale {
  return value === 'en' ? 'en' : 'ru';
}

/** Текущая активная локаль интерфейса. */
export function getLocale(): Locale {
  return currentLocale;
}

function syncDocument(locale: Locale): void {
  if (typeof document === 'undefined') {
    return;
  }
  if (document.documentElement) {
    document.documentElement.lang = locale;
  }
  if (typeof document.querySelector !== 'function') {
    return;
  }
  const rotateText = document.querySelector('#rotate-overlay p');
  if (rotateText) {
    rotateText.textContent = tr(
      'Поверните телефон горизонтально для лучшей игры',
      'Rotate your phone horizontally for a better experience',
    );
  }
}

/**
 * Переключает локаль (всё, кроме 'en', нормализуется в 'ru').
 * Обновляет DOM-атрибут lang и подсказку поворота, затем уведомляет подписчиков
 * только при фактической смене языка.
 */
export function setLocale(next: Locale): void {
  const normalized = normalizeLocale(next);
  const changed = normalized !== currentLocale;
  currentLocale = normalized;
  syncDocument(normalized);
  if (!changed) {
    return;
  }
  for (const listener of [...listeners]) {
    try {
      listener(normalized);
    } catch (error) {
      console.error('[i18n] locale listener failed', error);
    }
  }
}

/** Подписка на смену языка; возвращает функцию отписки. */
export function onLocaleChange(listener: LocaleListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Возвращает текст на текущем языке; читает локаль в момент вызова. */
export function tr(ru: string, en: string): string {
  return currentLocale === 'en' ? en : ru;
}

/**
 * Массив строк, значения которого читаются из текущей локали при каждом обращении
 * (индексация, итерация, методы map/filter и т.п.). Длина и порядок берутся из ru-варианта.
 */
export function createLocalizedList<const T extends readonly string[]>(
  ru: T,
  en: readonly string[],
): T {
  const target = [...ru];
  return new Proxy(target, {
    get(array, prop, receiver) {
      if (typeof prop === 'string') {
        const index = Number(prop);
        if (Number.isInteger(index) && index >= 0 && index < array.length) {
          return tr(ru[index] ?? '', en[index] ?? ru[index] ?? '');
        }
      }
      return Reflect.get(array, prop, receiver);
    },
  }) as unknown as T;
}
