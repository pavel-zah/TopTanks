// Единая точка аналитики TopTanks.
// Пока пишет события в консоль; позже сюда подключим Яндекс Метрику и VK.
// Имена и типы событий — в едином реестре core/events.ts.

import type { AnalyticsEvent, AnalyticsParams } from '../core/events';

export type { AnalyticsEvent, AnalyticsParams } from '../core/events';

interface YandexMetricaWindow extends Window {
  ym?: (counterId: number, method: string, ...args: unknown[]) => void;
}

/** ID счётчика Яндекс Метрики. 0 = счётчик ещё не подключён. */
const METRICA_COUNTER_ID = 0;

export const analytics = {
  track(event: AnalyticsEvent, params: AnalyticsParams = {}): void {
    if (import.meta.env.DEV) {
      console.debug('[analytics]', event, params);
    }

    const win = window as YandexMetricaWindow;
    if (METRICA_COUNTER_ID > 0 && typeof win.ym === 'function') {
      win.ym(METRICA_COUNTER_ID, 'reachGoal', event, params);
    }
  },
};
