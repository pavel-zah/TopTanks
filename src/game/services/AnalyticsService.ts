// Единая точка аналитики TopTanks (Спринт 5: Яндекс Метрика, счётчик 115321870).
// События уходят в Метрику как JS-цели через ym(counterId, 'reachGoal', event, params).
// Имена и типы событий — в едином реестре core/events.ts, описание целей — analyticsGoals.ts.
// Сервис безопасен в Node-тестах: без window/ym и без import.meta.env просто не шлёт сеть.

import type { AnalyticsEvent, AnalyticsParams } from '../core/events.ts';

export type { AnalyticsEvent, AnalyticsParams } from '../core/events.ts';

interface YandexMetricaWindow {
  ym?: (counterId: number, method: string, ...args: unknown[]) => void;
}

type YandexMetricaFn = (counterId: number, method: string, ...args: unknown[]) => void;

/** ID счётчика Яндекс Метрики TopTanks (встроен в index.html). */
export const METRICA_COUNTER_ID = 115321870;

function isDevMode(): boolean {
  try {
    // В Node-тестах import.meta.env отсутствует — optional chaining не падает.
    return import.meta.env?.DEV === true;
  } catch {
    return false;
  }
}

function getMetricaYm(): YandexMetricaFn | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as YandexMetricaWindow;
  return typeof win.ym === 'function' ? win.ym : null;
}

export const analytics = {
  track(event: AnalyticsEvent, params: AnalyticsParams = {}): void {
    if (isDevMode()) {
      console.debug('[analytics]', event, params);
    }

    const ym = getMetricaYm();
    if (METRICA_COUNTER_ID > 0 && ym) {
      try {
        ym(METRICA_COUNTER_ID, 'reachGoal', event, params);
      } catch (error) {
        // Аналитика не должна ломать игру даже при сбое счётчика/расширения.
        console.warn('[analytics] ym reachGoal failed', error);
      }
    }
  },
};
