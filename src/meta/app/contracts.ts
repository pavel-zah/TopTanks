// UI-контракты HTML-меню TopTanks (S6): экраны, ScreenContext, LootFlow.
// Только типы — без runtime-импортов DOM/Phaser.

import type { PvpMatchConfig } from '../../game/pvpConfig.ts';
import type { MetaStore } from '../store/MetaStore.ts';
import type {
  BattleRewardSummary,
  ChestOpenResult,
  ChestSource,
  ChestTier,
} from '../types.ts';

/** Идентификаторы экранов мета-меню, доступных роутеру MetaApp. */
export type ScreenId =
  | 'hub'
  | 'campaign'
  | 'missions'
  | 'skills'
  | 'hangar'
  | 'shop'
  | 'progress'
  | 'achievements'
  | 'league'
  | 'pvp';

/** Список всех экранов (для валидации/перебора в роутере и тестах). */
export const SCREEN_IDS: readonly ScreenId[] = [
  'hub',
  'campaign',
  'missions',
  'skills',
  'hangar',
  'shop',
  'progress',
  'achievements',
  'league',
  'pvp',
];

/** Контекст, который MetaApp передаёт каждому экрану при монтировании. */
export interface ScreenContext {
  store: MetaStore;
  navigate(id: ScreenId): void;
  /** Запуск текущего уровня кампании. */
  startBattle(): void;
  /** Текущий сохранённый конфиг локального PvP (копия). */
  getPvpConfig(): PvpMatchConfig;
  /** Сохраняет конфиг локального PvP (нормализует и клонирует). */
  savePvpConfig(config: PvpMatchConfig): void;
  /** Запуск локального PvP-боя 1v1 без влияния на прогресс кампании. */
  startPvpBattle(config: PvpMatchConfig): void;
  /** HTML-модалка настроек поверх текущего экрана. */
  openSettings(): void;
  /** Открывает сундук тира (выдача/покупка/реклама) и показывает Starr-Drop в LootFlow. */
  showChestFlow(tier: ChestTier, options?: ChestFlowOptions): void;
  /** Снимает первый сундук из очереди pendingChests и открывает его в LootFlow. */
  openPendingChest(): void;
  /** Краткое всплывающее уведомление через общий ToastManager приложения. */
  toast(message: string): void;
}

/** Дескриптор смонтированного экрана; destroy() убирает DOM, слушатели и таймеры. */
export interface ScreenHandle {
  destroy(): void;
}

/** Сигнатура mount-функции экрана. */
export type ScreenMount = (container: HTMLElement, ctx: ScreenContext) => ScreenHandle;

/** Модуль экрана, который загружает роутер MetaApp. */
export interface ScreenModule {
  mount: ScreenMount;
}

/** Режим Loot Flow: победа/поражение в бою или открытие сундука из меню. */
export type LootFlowMode = 'battle-win' | 'battle-lose' | 'chest';

/** Действие пользователя в Loot Flow, которое обрабатывает MetaApp. */
export type LootAction = 'next' | 'retry' | 'menu' | 'close';

/** Способ оплаты/выдачи сундука при открытии через showChestFlow. */
export type ChestOpenPayment = 'grant' | 'pending' | 'coins' | 'gems' | 'ad';

export interface ChestFlowOptions {
  /** По умолчанию 'grant' — выдать сундук тира и открыть его. */
  payment?: ChestOpenPayment;
  source?: ChestSource;
  onDone?: () => void;
  onError?: () => void;
  onOpened?: () => void;
}

/** Опции, которые MetaApp передаёт в openLootFlow (S7 реализует LootFlow.ts). */
export interface LootFlowOptions {
  mode: LootFlowMode;
  summary?: BattleRewardSummary;
  /** Уже открытый сундук (награды начислены в store). */
  chestResult?: ChestOpenResult;
  /** Победа над боссом кампании: на экране победы доступна кнопка «ПОДЕЛИТЬСЯ». */
  bossVictory?: boolean;
  ctx: { store: MetaStore };
  onAction(action: LootAction): void;
}

/** Сигнатура openLootFlow из src/ui/meta/screens/LootFlow.ts (S7). */
export type OpenLootFlow = (options: LootFlowOptions) => ScreenHandle;
