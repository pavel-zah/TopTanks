// Единая точка аналитики TopTanks.
// Пока пишет события в консоль; позже сюда подключим Яндекс Метрику и VK.

export type AnalyticsEvent =
  | 'battle_start'
  | 'shot_player'
  | 'shot_enemy'
  | 'hit_tank'
  | 'battle_end'
  | 'battle_restart';

export interface AnalyticsParams {
  [key: string]: string | number | boolean;
}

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
