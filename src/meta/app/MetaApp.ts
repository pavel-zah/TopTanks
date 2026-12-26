// Корневой контроллер HTML-меню TopTanks (S6): loading gate, роутер экранов,
// модалки настроек/Loot Flow, запуск боя через BattleLauncher и обработка его событий.

import { clear, createButton3D, createModal, createToastManager, el } from '../../ui/meta/index';
import type {
  Button3DHandle,
  Button3DScheme,
  ModalHandle,
  ToastOptions,
} from '../../ui/meta/index';
import { openSettingsModal } from '../../ui/meta/screens/SettingsModal';
import { showPromoIntro } from '../../ui/promo/PromoIntro';
import type { PromoIntroHandle } from '../../ui/promo/PromoIntro';
import { setLocale, tr } from '../../i18n.ts';
import { clonePvpConfig, createDefaultPvpConfig, normalizePvpConfig } from '../../game/pvpConfig.ts';
import type { PvpMatchConfig } from '../../game/pvpConfig.ts';
import { analytics } from '../../game/services/AnalyticsService.ts';
import { getBattleMilestoneGoals } from '../../game/services/analyticsGoals.ts';
import { CAMPAIGN_TOTAL_LEVELS, getTankConfig, isBossLevel } from '../config/index.ts';
import { createBaseBattleModifiers } from '../config/modifiers.ts';
import { getLeagueSummary } from '../logic/selectors.ts';
import { shouldOfferFavorite, shouldShowInterstitial } from '../logic/socialPrompts.ts';
import { addToFavorites, showInterstitialAd } from '../../platform/vkPlatform.ts';
import type { LeagueSummary } from '../logic/selectors.ts';
import { getDailyMissionTemplate } from '../missionsConfig.ts';
import type { MetaStore, MetaStoreStatus } from '../store/MetaStore.ts';
import type {
  BattleEndPayload,
  BattleLauncher,
  BattleOutcome,
  BattleRewardSummary,
  BattleStartRequest,
  ChestOpenResult,
  ChestTier,
  Language,
} from '../types.ts';
import type {
  ChestFlowOptions,
  ChestOpenPayment,
  LootAction,
  LootFlowOptions,
  ScreenContext,
  ScreenHandle,
  ScreenId,
  ScreenModule,
} from './contracts.ts';

export interface MetaAppOptions {
  root: HTMLElement;
  store: MetaStore;
  battle: BattleLauncher;
}

export interface MetaApp {
  destroy(): void;
  navigate(id: ScreenId): void;
  showScreen(id: ScreenId): void;
  startBattle(): void;
  openSettings(): void;
  showChestFlow(tier: ChestTier, options?: ChestFlowOptions): void;
  openPendingChest(): void;
}

interface LootFlowModule {
  openLootFlow(options: LootFlowOptions): ScreenHandle;
}

type AppScreen = 'menu' | 'battle';
type PlaceholderScreen = 'loading' | 'error';

const SCREEN_LOADERS: Readonly<Record<ScreenId, () => Promise<ScreenModule>>> = {
  hub: () => import('../../ui/meta/screens/CampaignMap'),
  campaign: () => import('../../ui/meta/screens/CampaignMap'),
  missions: () => import('../../ui/meta/screens/Missions'),
  skills: () => import('../../ui/meta/screens/Skills'),
  hangar: () => import('../../ui/meta/screens/Hangar'),
  shop: () => import('../../ui/meta/screens/Shop'),
  progress: () => import('../../ui/meta/screens/ProgressRoad'),
  achievements: () => import('../../ui/meta/screens/Achievements'),
  league: () => import('../../ui/meta/screens/League'),
  pvp: () => import('../../ui/meta/screens/PvpLobby'),
};

function getChestUnavailableMessage(payment: ChestOpenPayment): string {
  switch (payment) {
    case 'coins':
      return tr('Недостаточно монет для покупки сундука.', 'Not enough coins to buy the chest.');
    case 'gems':
      return tr('Недостаточно кристаллов для покупки сундука.', 'Not enough gems to buy the chest.');
    case 'ad':
      return tr('Лимит рекламных сундуков на сегодня исчерпан.', 'Daily ad chest limit reached.');
    case 'pending':
      return tr('Нет сундуков для открытия.', 'No chests to open.');
    default:
      return tr('Сундук сейчас недоступен.', 'The chest is unavailable right now.');
  }
}

function formatOrdinal(value: number): string {
  const abs = Math.abs(value);
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${value}th`;
  }
  switch (abs % 10) {
    case 1:
      return `${value}st`;
    case 2:
      return `${value}nd`;
    case 3:
      return `${value}rd`;
    default:
      return `${value}th`;
  }
}

const STYLE_ID = 'tt-s6-app-styles';
/** Длительность неблокирующего тоста о выполненной миссии (ТЗ C.4: ~2.5 с). */
const MISSION_COMPLETED_TOAST_MS = 2500;

const APP_CSS = `
.tt-app-gate {
  position: relative;
  z-index: 1;
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: center;
  min-height: 0;
  padding: 12px;
}
.tt-app-gate__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: min(420px, 100%);
  padding: 22px 20px;
  text-align: center;
}
.tt-app-gate__spinner {
  width: 52px;
  height: 52px;
  border: 5px solid rgba(255, 255, 255, 0.22);
  border-top-color: #fde047;
  border-right-color: #a3e635;
  border-radius: 6px;
  animation: tt-app-spin 0.9s linear infinite;
}
@keyframes tt-app-spin {
  to { transform: rotate(360deg); }
}
.tt-app-gate__text { margin: 0; color: var(--tt-text-soft); font-size: 15px; font-weight: 700; }
.tt-app-gate__note { margin: 0; color: var(--tt-text-muted); font-size: 12px; font-weight: 600; line-height: 1.4; }
.tt-app-gate__actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 4px; }

@media (max-height: 460px) {
  .tt-app-gate__card { gap: 7px; padding: 14px 16px; }
  .tt-app-gate__spinner { width: 40px; height: 40px; border-width: 4px; }
  .tt-app-gate__text { font-size: 13px; }
  .tt-app-gate__note { font-size: 11px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-app-gate__spinner { animation: none; }
}

.tt-modal.tt-favorite-prompt-modal {
  width: min(480px, 100%);
}
.tt-favorite-prompt {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 440px;
  margin: 0 auto;
}
.tt-favorite-prompt__text {
  margin: 0;
  color: var(--tt-text-soft);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.35;
  text-align: center;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-favorite-prompt__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}
.tt-favorite-prompt__actions .tt-btn {
  flex: 1 1 150px;
  min-width: 0;
  min-height: 48px;
  padding: 10px 16px;
  border-radius: 12px;
  font-size: 20px;
  white-space: normal;
  text-align: center;
}
@media (max-height: 460px) {
  .tt-favorite-prompt { gap: 8px; }
  .tt-favorite-prompt__text { font-size: 15px; line-height: 1.25; }
  .tt-favorite-prompt__actions { gap: 8px; }
  .tt-favorite-prompt__actions .tt-btn { min-height: 44px; padding: 8px 12px; font-size: 18px; }
}
`;

function ensureAppStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = APP_CSS;
  document.head.append(style);
}

export function createMetaApp(options: MetaAppOptions): MetaApp {
  ensureAppStyles();

  const { root, store, battle } = options;

  let activeLanguage: Language = store.getState().settings.language === 'en' ? 'en' : 'ru';
  setLocale(activeLanguage);

  const screenRoot = el('div', { attrs: { id: 'meta-screen-root' } });
  const modalsRoot = el('div', { attrs: { id: 'meta-modals' } });
  root.append(screenRoot, modalsRoot);

  let destroyed = false;
  let inBattle = false;
  /** Активный бой — обучающий первый бой (Спринт 4): после победы сразу сундук и хаб. */
  let tutorialBattle = false;
  let activeScreen: ScreenId | PlaceholderScreen | null = null;
  let activeHandle: ScreenHandle | null = null;
  let activeGateRenderer: (() => void) | null = null;
  let navToken = 0;
  let lastStatus: MetaStoreStatus = store.getState().status;
  let localeApplyScheduled = false;

  let lootHandle: ScreenHandle | null = null;
  let lootToken = 0;
  let settingsHandle: ScreenHandle | null = null;
  let promoHandle: PromoIntroHandle | null = null;
  let favoritePromptModal: ModalHandle | null = null;
  let favoritePromptButtons: Button3DHandle[] = [];
  /** Защита от двойного запуска боя, пока показывается interstitial. */
  let nextBattleAdPending = false;
  /** Сохранённые настройки локального PvP-матча (живут в памяти меню). */
  let pvpConfig: PvpMatchConfig = createDefaultPvpConfig();

  const toasts = createToastManager(modalsRoot);

  function applyAppScreen(screen: AppScreen): void {
    document.body.dataset.appScreen = screen;
  }

  applyAppScreen('menu');

  function showToast(message: string, options?: ToastOptions): void {
    if (destroyed) {
      return;
    }
    toasts.show(message, options);
  }

  /** Показывает тосты для накопленных выполненных миссий (очередь store очищается). */
  function showCompletedMissionToasts(): void {
    if (destroyed) {
      return;
    }
    const completed = store.drainCompletedMissions();
    for (const mission of completed) {
      const template = getDailyMissionTemplate(mission.id);
      const title = template?.title ?? mission.id;
      showToast(tr(`Миссия выполнена: ${title}!`, `Mission complete: ${title}!`), {
        durationMs: MISSION_COMPLETED_TOAST_MS,
        tone: 'success',
      });
    }
  }

  // --- Плейсхолдеры loading/error -------------------------------------------

  function destroyActiveScreen(): void {
    navToken += 1;
    activeGateRenderer = null;
    const handle = activeHandle;
    activeHandle = null;
    activeScreen = null;
    if (handle) {
      try {
        handle.destroy();
      } catch (error) {
        console.error('[MetaApp] screen destroy failed', error);
      }
    }
    clear(screenRoot);
  }

  function mountPlaceholder(
    kind: PlaceholderScreen,
    card: HTMLElement,
    cleanup?: () => void,
  ): void {
    destroyActiveScreen();
    activeScreen = kind;
    activeHandle = {
      destroy(): void {
        cleanup?.();
        card.remove();
      },
    };
    screenRoot.append(card);
  }

  function showLoadingGate(): void {
    const card = el(
      'div',
      { className: 'tt-app-gate' },
      el(
        'div',
        { className: 'tt-panel tt-app-gate__card' },
        el('div', { className: 'tt-app-gate__spinner', attrs: { 'aria-hidden': 'true' } }),
        el('h1', { className: 'tt-title', text: 'TopTanks' }),
        el('p', {
          className: 'tt-app-gate__text',
          text: tr('Загрузка прогресса…', 'Loading progress…'),
        }),
        el('p', {
          className: 'tt-app-gate__note',
          text: tr(
            'Подождите немного — сохранения скоро загрузятся.',
            'Please wait a moment — your saves will load shortly.',
          ),
        }),
      ),
    );
    mountPlaceholder('loading', card);
    if (activeScreen === 'loading') {
      activeGateRenderer = showLoadingGate;
    }
  }

  function showErrorGate(
    title: string,
    message: string,
    actions: ReadonlyArray<{
      label: string;
      scheme?: Button3DScheme;
      onClick: () => void;
    }>,
  ): void {
    const buttonHandles: Button3DHandle[] = [];
    const actionsRow = el('div', { className: 'tt-app-gate__actions' });
    for (const action of actions) {
      const handle = createButton3D({
        label: action.label,
        scheme: action.scheme ?? 'neutral',
        size: 'sm',
        onClick: action.onClick,
      });
      buttonHandles.push(handle);
      actionsRow.append(handle.element);
    }
    const card = el(
      'div',
      { className: 'tt-app-gate' },
      el(
        'div',
        { className: 'tt-panel tt-app-gate__card' },
        el('h1', { className: 'tt-title', text: title }),
        el('p', { className: 'tt-app-gate__note', text: message }),
        actionsRow,
      ),
    );
    mountPlaceholder('error', card, () => {
      for (const handle of buttonHandles) {
        handle.destroy();
      }
    });
  }

  function showStatusError(): void {
    showErrorGate(
      tr('Не удалось загрузить игру', 'Could not load the game'),
      tr(
        'Сохранение недоступно или повреждено. Попробуйте повторить загрузку.',
        'The save is unavailable or corrupted. Try loading again.',
      ),
      [
        {
          label: tr('Повторить', 'Retry'),
          scheme: 'green',
          onClick: () => {
            void store
              .init()
              .then(() => {
                if (destroyed) {
                  return;
                }
                lastStatus = store.getState().status;
                handleStatusChange(lastStatus);
              })
              .catch((error) => {
                console.error('[MetaApp] store.init retry failed', error);
              });
          },
        },
      ],
    );
    if (activeScreen === 'error') {
      activeGateRenderer = showStatusError;
    }
  }

  function showScreenLoadError(id: ScreenId): void {
    showErrorGate(
      tr('Не удалось открыть экран', 'Could not open the screen'),
      tr('Проверьте подключение и попробуйте ещё раз.', 'Check your connection and try again.'),
      [
        {
          label: tr('Повторить', 'Retry'),
          scheme: 'green',
          onClick: () => mountScreen(id),
        },
        {
          label: tr('В меню', 'Back to menu'),
          scheme: 'neutral',
          onClick: () => mountScreen('hub'),
        },
      ],
    );
    if (activeScreen === 'error') {
      activeGateRenderer = () => showScreenLoadError(id);
    }
  }

  // --- Роутер экранов -------------------------------------------------------

  function mountScreen(id: ScreenId): void {
    if (destroyed) {
      return;
    }
    destroyActiveScreen();
    activeScreen = id;
    const token = navToken;
    SCREEN_LOADERS[id]()
      .then((module) => {
        if (destroyed || token !== navToken) {
          return;
        }
        let handle: ScreenHandle;
        try {
          handle = module.mount(screenRoot, screenContext);
        } catch (error) {
          console.error(`[MetaApp] failed to mount screen "${id}"`, error);
          if (!destroyed && token === navToken) {
            showScreenLoadError(id);
          }
          return;
        }
        if (destroyed || token !== navToken) {
          try {
            handle.destroy();
          } catch (error) {
            console.error('[MetaApp] stale screen destroy failed', error);
          }
          return;
        }
        activeHandle = handle;
      })
      .catch((error) => {
        console.error(`[MetaApp] failed to load screen "${id}"`, error);
        if (!destroyed && token === navToken) {
          showScreenLoadError(id);
        }
      });
  }

  function navigate(id: ScreenId): void {
    if (destroyed) {
      return;
    }
    if (!inBattle) {
      applyAppScreen('menu');
    }
    mountScreen(id);
  }

  function showScreen(id: ScreenId): void {
    navigate(id);
  }

  function handleStatusChange(status: MetaStoreStatus): void {
    if (destroyed) {
      return;
    }
    if (status === 'loading') {
      if (activeScreen !== 'loading') {
        showLoadingGate();
      }
      return;
    }
    if (status === 'error') {
      if (activeScreen !== 'error') {
        showStatusError();
      }
      return;
    }
    // ready: новый игрок сначала смотрит промо-ролик (один раз), затем туториальный бой;
    // остальные — в живой хаб.
    if (activeScreen === null || activeScreen === 'loading' || activeScreen === 'error') {
      const progress = store.getState().progress;
      if (!inBattle && progress.promoSeen === false) {
        showPromo();
      } else if (!inBattle && progress.tutorialCompleted === false) {
        startTutorialBattle();
      } else {
        navigate('hub');
      }
    }
  }

  // --- Бой, лут и настройки -------------------------------------------------

  function closeLootFlow(): void {
    lootToken += 1;
    const handle = lootHandle;
    lootHandle = null;
    if (handle) {
      try {
        handle.destroy();
      } catch (error) {
        console.error('[MetaApp] lootFlow destroy failed', error);
      }
    }
  }

  function openLootFlowWithOptions(
    lootOptions: LootFlowOptions,
    onError?: () => void,
    onOpened?: () => void,
  ): void {
    closeLootFlow();
    const token = lootToken;
    import('../../ui/meta/screens/LootFlow')
      .then((module: LootFlowModule) => {
        if (destroyed || token !== lootToken) {
          return;
        }
        let handle: ScreenHandle;
        try {
          handle = module.openLootFlow(lootOptions);
        } catch (error) {
          console.error('[MetaApp] openLootFlow failed', error);
          showToast(tr('Не удалось открыть окно наград.', 'Could not open the rewards window.'));
          onError?.();
          return;
        }
        if (destroyed || token !== lootToken) {
          try {
            handle.destroy();
          } catch (error) {
            console.error('[MetaApp] stale lootFlow destroy failed', error);
          }
          return;
        }
        lootHandle = handle;
        onOpened?.();
      })
      .catch((error) => {
        console.error('[MetaApp] failed to load LootFlow', error);
        if (!destroyed && token === lootToken) {
          showToast(tr('Не удалось открыть окно наград.', 'Could not open the rewards window.'));
          onError?.();
        }
      });
  }

  function destroyFavoritePromptButtons(): void {
    const buttons = favoritePromptButtons;
    favoritePromptButtons = [];
    for (const button of buttons) {
      try {
        button.destroy();
      } catch (error) {
        console.error('[MetaApp] favorite prompt button destroy failed', error);
      }
    }
  }

  function closeFavoritePrompt(): void {
    const modal = favoritePromptModal;
    favoritePromptModal = null;
    destroyFavoritePromptButtons();
    if (modal) {
      try {
        modal.destroy();
      } catch (error) {
        console.error('[MetaApp] favorite prompt destroy failed', error);
      }
    }
  }

  /** Один раз после 3-й победы мягко предлагает добавить игру в избранное ВК. */
  function maybeOfferFavorite(): void {
    if (destroyed || favoritePromptModal) {
      return;
    }
    if (lootHandle || settingsHandle || store.getState().status !== 'ready') {
      return;
    }
    if (!shouldOfferFavorite(store.getState().progress)) {
      return;
    }
    store.markFavoritePrompted();
    const addButton = createButton3D({
      label: tr('ДОБАВИТЬ', 'Add'),
      scheme: 'green',
      size: 'md',
      icon: 'star',
      className: 'tt-favorite-prompt__add',
      onClick: () => {
        void addToFavorites();
        favoritePromptModal?.close();
      },
    });
    const laterButton = createButton3D({
      label: tr('ПОЗЖЕ', 'Later'),
      scheme: 'neutral',
      size: 'md',
      className: 'tt-favorite-prompt__later',
      onClick: () => {
        favoritePromptModal?.close();
      },
    });
    favoritePromptButtons = [addButton, laterButton];
    const content = el(
      'div',
      { className: 'tt-favorite-prompt' },
      el('p', {
        className: 'tt-favorite-prompt__text',
        text: tr(
          'Игра понравилась? Добавьте TopTanks в избранное ВКонтакте, чтобы быстро возвращаться к боям.',
          'Enjoying the game? Add TopTanks to your VK favorites to jump back into battle quickly.',
        ),
      }),
      el(
        'div',
        { className: 'tt-favorite-prompt__actions' },
        addButton.element,
        laterButton.element,
      ),
    );
    try {
      favoritePromptModal = createModal({
        title: tr('ДОБАВИТЬ В ИЗБРАННОЕ?', 'ADD TO FAVORITES?'),
        content,
        className: 'tt-favorite-prompt-modal',
        onClose: () => {
          favoritePromptModal = null;
          destroyFavoritePromptButtons();
        },
      });
    } catch (error) {
      console.error('[MetaApp] favorite prompt createModal failed', error);
      favoritePromptModal = null;
      destroyFavoritePromptButtons();
    }
  }

  function returnToMenu(): void {
    if (destroyed) {
      return;
    }
    closeLootFlow();
    tutorialBattle = false;
    inBattle = false;
    try {
      battle.exitBattle();
    } catch (error) {
      console.error('[MetaApp] battle.exitBattle failed', error);
    }
    applyAppScreen('menu');
    navigate('hub');
    maybeOfferFavorite();
  }

  function startBattle(): void {
    if (destroyed) {
      return;
    }
    const request = store.prepareBattleRequest();
    if (!request) {
      return;
    }
    tutorialBattle = false;
    inBattle = true;
    applyAppScreen('battle');
    try {
      battle.startBattle(request);
    } catch (error) {
      console.error('[MetaApp] battle.startBattle failed', error);
      returnToMenu();
    }
  }

  /** Первый запуск нового игрока: сразу обучающий бой (уровень 1, стартовый танк). */
  function startTutorialBattle(): void {
    if (destroyed) {
      return;
    }
    const request = store.prepareBattleRequest({ tutorial: true });
    if (!request) {
      navigate('hub');
      return;
    }
    tutorialBattle = true;
    inBattle = true;
    applyAppScreen('battle');
    try {
      battle.startBattle(request);
    } catch (error) {
      console.error('[MetaApp] tutorial battle.startBattle failed', error);
      returnToMenu();
      return;
    }
    analytics.track('tutorial_start');
  }

  function getPvpConfig(): PvpMatchConfig {
    return clonePvpConfig(pvpConfig);
  }

  function savePvpConfig(config: PvpMatchConfig): void {
    if (destroyed) {
      return;
    }
    pvpConfig = clonePvpConfig(normalizePvpConfig(config));
  }

  /**
   * Старт локального PvP 1v1: запрос собирается без списания бустеров/прогресса
   * и без prepareBattleRequest (кампания изолирована от PvP).
   */
  function startPvpBattle(config: PvpMatchConfig): void {
    if (destroyed) {
      return;
    }
    // Новый бой из лобби всегда начинает серию с чистого счёта;
    // перенос счёта между раундами идёт через requestPvpRematch.
    const normalized = normalizePvpConfig({
      ...config,
      seriesScore: { p1: 0, p2: 0 },
    });
    pvpConfig = clonePvpConfig(normalized);
    const tankConfig = getTankConfig(normalized.player1UnitId);
    const request: BattleStartRequest = {
      campaignLevel: 1,
      tankId: normalized.player1UnitId,
      weaponId: tankConfig?.weaponIds[0] ?? 'bazooka',
      modifiers: createBaseBattleModifiers(),
      enemyScaling: { hpMultiplier: 1, damageMultiplier: 1 },
      activeBoosterIds: [],
      progressSnapshot: store.getState().progress,
      pvp: clonePvpConfig(normalized),
    };
    tutorialBattle = false;
    inBattle = true;
    applyAppScreen('battle');
    try {
      battle.startBattle(request);
    } catch (error) {
      console.error('[MetaApp] pvp battle.startBattle failed', error);
      inBattle = false;
      try {
        battle.exitBattle();
      } catch (exitError) {
        console.error('[MetaApp] pvp battle.exitBattle failed', exitError);
      }
      applyAppScreen('menu');
      navigate('pvp');
    }
  }

  /** Переход к следующему уровню: сначала interstitial (если можно), затем бой. */
  function startNextBattleAfterAd(): void {
    if (destroyed || nextBattleAdPending) {
      return;
    }
    if (!shouldShowInterstitial(store.getState().progress)) {
      startBattle();
      return;
    }
    nextBattleAdPending = true;
    void (async () => {
      try {
        await showInterstitialAd();
      } catch {
        // showInterstitialAd не отклоняется — подстраховка на случай сбоя.
      } finally {
        nextBattleAdPending = false;
        if (!destroyed) {
          startBattle();
        }
      }
    })();
  }

  function handleBattleLootAction(action: LootAction): void {
    if (destroyed) {
      return;
    }
    closeLootFlow();
    if (action === 'next') {
      // После последнего уровня кампании «ДАЛЬШЕ» не запускает его заново, а возвращает в хаб.
      if (store.getState().progress.maxCompletedLevel >= CAMPAIGN_TOTAL_LEVELS) {
        returnToMenu();
        return;
      }
      startNextBattleAfterAd();
      return;
    }
    if (action === 'retry') {
      startBattle();
      return;
    }
    if (action === 'menu') {
      returnToMenu();
      return;
    }
    // 'close' в боевом flow не должен оставлять игрока на пустом экране боя.
    if (inBattle) {
      returnToMenu();
    }
  }

  /** Тост о повышении дивизиона или месте в таблице лиги после победного боя. */
  function showLeagueProgressToast(leagueBefore: LeagueSummary, outcome: BattleOutcome): void {
    if (outcome !== 'win') {
      return;
    }
    const leagueAfter = getLeagueSummary(store.getState().progress);
    if (leagueAfter.leagueIndex > leagueBefore.leagueIndex) {
      showToast(tr(`Новая лига: ${leagueAfter.league.name}!`, `New league: ${leagueAfter.league.name}!`), {
        tone: 'reward',
      });
      return;
    }
    if (
      leagueAfter.leagueIndex === leagueBefore.leagueIndex &&
      leagueAfter.rank < leagueBefore.rank
    ) {
      showToast(
        tr(
          `Вы поднялись на ${leagueAfter.rank}-е место в лиге «${leagueAfter.league.name}»!`,
          `You rose to ${formatOrdinal(leagueAfter.rank)} place in the ${leagueAfter.league.name} league!`,
        ),
        { tone: 'reward' },
      );
    }
  }

  function onBattleEnd(payload: BattleEndPayload): void {
    if (destroyed) {
      return;
    }
    const wasTutorial = tutorialBattle;
    tutorialBattle = false;
    const progressBefore = store.getState().progress;
    let summary: BattleRewardSummary;
    let leagueBefore: LeagueSummary | null = null;
    try {
      leagueBefore = getLeagueSummary(progressBefore);
      summary = store.applyBattleResult(payload.stats);
    } catch (error) {
      console.error('[MetaApp] applyBattleResult failed', error);
      returnToMenu();
      return;
    }
    const progressAfter = store.getState().progress;
    const battleLevel = Math.max(
      1,
      Math.floor(Number.isFinite(payload.stats.level) ? payload.stats.level : 1),
    );
    const firstClear = payload.outcome === 'win' && battleLevel > progressBefore.maxCompletedLevel;
    for (const goal of getBattleMilestoneGoals({
      outcome: payload.outcome,
      level: battleLevel,
      firstClear,
      tutorial: wasTutorial,
    })) {
      analytics.track(goal, { level: battleLevel, tutorial: wasTutorial });
    }
    if (wasTutorial) {
      // Туториальный бой: победа гарантирована (ваншот); сохраняем флаг и
      // показываем уже начисленный базовый сундук за победу, после закрытия — обычный хаб.
      if (payload.outcome === 'win') {
        analytics.track('tutorial_win');
        try {
          store.completeTutorial();
        } catch (error) {
          console.error('[MetaApp] completeTutorial failed', error);
        }
        let tutorialFinished = false;
        const finishTutorial = (): void => {
          if (tutorialFinished) {
            return;
          }
          tutorialFinished = true;
          analytics.track('tutorial_complete');
          returnToMenu();
        };
        let chestResult: ChestOpenResult | null = summary.chest ?? null;
        if (!chestResult) {
          // Аномальный случай (нет summary.chest): выдаём туториальный сундук отдельно.
          try {
            chestResult = store.openChestTier('basic', 'tutorial');
          } catch (error) {
            console.error('[MetaApp] tutorial openChestTier failed', error);
            chestResult = null;
          }
          showCompletedMissionToasts();
        } else {
          showCompletedMissionToasts();
        }
        if (!chestResult) {
          finishTutorial();
          return;
        }
        const lootOptions: LootFlowOptions = {
          mode: 'chest',
          chestResult,
          ctx: { store },
          onAction: finishTutorial,
        };
        openLootFlowWithOptions(lootOptions, finishTutorial, () => {
          analytics.track('tutorial_chest_opened', { tier: 'basic' });
        });
      } else {
        returnToMenu();
      }
      return;
    }
    if (summary.xpLeveledUp) {
      analytics.track('player_level_up', {
        level: summary.newPlayerLevel,
        source: 'battle',
      });
    }
    const leagueAfter = getLeagueSummary(progressAfter);
    if (leagueBefore && leagueAfter.leagueIndex > leagueBefore.leagueIndex) {
      analytics.track('league_up', {
        league: leagueAfter.league.id,
        league_index: leagueAfter.leagueIndex,
      });
    }
    if (leagueBefore) {
      showLeagueProgressToast(leagueBefore, payload.outcome);
    }
    showCompletedMissionToasts();
    const mode = payload.outcome === 'win' ? 'battle-win' : 'battle-lose';
    const lootOptions: LootFlowOptions = {
      mode,
      summary,
      chestResult: summary.chest,
      bossVictory: payload.outcome === 'win' && isBossLevel(battleLevel),
      ctx: { store },
      onAction: (action) => handleBattleLootAction(action),
    };
    openLootFlowWithOptions(lootOptions);
  }

  function openChestFlow(tier: ChestTier, options: ChestFlowOptions = {}): void {
    if (destroyed) {
      return;
    }
    const payment: ChestOpenPayment = options.payment ?? 'grant';
    if (store.getState().status !== 'ready') {
      options.onError?.();
      return;
    }
    let result: ChestOpenResult | null;
    try {
      if (payment === 'coins' || payment === 'gems') {
        result = store.buyChest(tier, payment);
      } else if (payment === 'ad') {
        result = store.claimAdChest();
      } else if (payment === 'pending') {
        result = store.claimNextPendingChest();
      } else {
        result = store.openChestTier(tier, options.source ?? 'shop');
      }
    } catch (error) {
      console.error('[MetaApp] openChest failed', error);
      showToast(tr('Не удалось открыть сундук.', 'Could not open the chest.'));
      options.onError?.();
      return;
    }
    if (!result) {
      showToast(getChestUnavailableMessage(payment));
      options.onError?.();
      return;
    }
    const lootOptions: LootFlowOptions = {
      mode: 'chest',
      chestResult: result,
      ctx: { store },
      onAction: () => {
        closeLootFlow();
        options.onDone?.();
      },
    };
    openLootFlowWithOptions(lootOptions, options.onError, options.onOpened);
  }

  function showChestFlow(tier: ChestTier, options?: ChestFlowOptions): void {
    openChestFlow(tier, options);
  }

  function openPendingChest(): void {
    openChestFlow('basic', { payment: 'pending', source: 'pending' });
  }

  function closePromo(): void {
    const handle = promoHandle;
    promoHandle = null;
    if (handle) {
      try {
        handle.destroy();
      } catch (error) {
        console.error('[MetaApp] promo destroy failed', error);
      }
    }
  }

  /** Закрывает промо, сохраняет флаг и продолжает первый запуск (туториал или хаб). */
  function finishPromo(): void {
    if (destroyed) {
      return;
    }
    closePromo();
    store.markPromoSeen();
    if (store.getState().progress.tutorialCompleted === false) {
      startTutorialBattle();
    } else {
      navigate('hub');
    }
  }

  function showPromo(): void {
    if (destroyed || promoHandle) {
      return;
    }
    promoHandle = showPromoIntro({
      container: root,
      onDone: finishPromo,
    });
  }

  function closeSettings(): void {
    const handle = settingsHandle;
    settingsHandle = null;
    if (handle) {
      try {
        handle.destroy();
      } catch (error) {
        console.error('[MetaApp] settings modal destroy failed', error);
      }
    }
  }

  function openSettings(): void {
    if (destroyed || settingsHandle) {
      return;
    }
    settingsHandle = openSettingsModal(modalsRoot, screenContext, () => {
      settingsHandle = null;
    });
  }

  /** Перемонтирует активный экран и переоткрывает настройки после смены языка. */
  function applyLocaleChange(): void {
    if (destroyed) {
      return;
    }
    const settingsOpen = settingsHandle !== null;
    if (settingsOpen) {
      closeSettings();
    }
    if (!inBattle) {
      if (activeScreen === 'loading') {
        showLoadingGate();
      } else if (activeScreen === 'error') {
        const renderGate = activeGateRenderer;
        if (renderGate) {
          renderGate();
        }
      } else if (activeScreen) {
        mountScreen(activeScreen);
      }
    }
    if (settingsOpen) {
      openSettings();
    }
  }

  /** Откладывает перемонтирование на микрозадачу, чтобы не рвать текущий клик/событие. */
  function scheduleLocaleApply(): void {
    if (destroyed || localeApplyScheduled) {
      return;
    }
    localeApplyScheduled = true;
    queueMicrotask(() => {
      localeApplyScheduled = false;
      if (destroyed) {
        return;
      }
      applyLocaleChange();
    });
  }

  const screenContext: ScreenContext = {
    store,
    navigate: (id) => navigate(id),
    startBattle: () => startBattle(),
    getPvpConfig: () => getPvpConfig(),
    savePvpConfig: (config) => savePvpConfig(config),
    startPvpBattle: (config) => startPvpBattle(config),
    openSettings: () => openSettings(),
    showChestFlow: (tier, options) => showChestFlow(tier, options),
    openPendingChest: () => openPendingChest(),
    toast: (message) => showToast(message),
  };

  // --- Подписки -------------------------------------------------------------

  const unsubscribeStore = store.subscribe((state) => {
    if (destroyed) {
      return;
    }
    const nextLanguage: Language = state.settings.language === 'en' ? 'en' : 'ru';
    let languageChanged = false;
    if (state.status === 'ready' && nextLanguage !== activeLanguage) {
      activeLanguage = nextLanguage;
      setLocale(nextLanguage);
      languageChanged = true;
    }
    // Мета-действия (сундук, улучшение, календарь) кладут выполненные миссии в очередь
    // до commitProgress — забираем их сразу, чтобы тосты не накапливались до боя.
    showCompletedMissionToasts();
    if (state.status !== lastStatus) {
      lastStatus = state.status;
      handleStatusChange(state.status);
    } else if (languageChanged) {
      scheduleLocaleApply();
    }
  });

  const unsubBattleProgress = battle.onBattleProgress((event) => {
    if (destroyed) {
      return;
    }
    try {
      store.trackBattleProgress(event);
    } catch (error) {
      console.error('[MetaApp] trackBattleProgress failed', error);
      return;
    }
    // trackBattleProgress кладёт завершённые миссии в pending-очередь после commitProgress,
    // поэтому drain после вызова — единственный источник тостов без дублей.
    showCompletedMissionToasts();
  });
  const unsubBattleEnd = battle.onBattleEnd((payload) => onBattleEnd(payload));
  const unsubExitRequest = battle.onExitRequest(() => {
    if (!destroyed) {
      returnToMenu();
    }
  });
  const unsubOpenSettings = battle.onOpenSettingsRequest(() => {
    if (!destroyed) {
      openSettings();
    }
  });
  const unsubPvpExit = battle.onPvpExit(({ config, destination }) => {
    if (destroyed) {
      return;
    }
    pvpConfig = clonePvpConfig(normalizePvpConfig(config));
    tutorialBattle = false;
    inBattle = false;
    applyAppScreen('menu');
    if (destination === 'lobby') {
      navigate('pvp');
    } else {
      navigate('hub');
    }
  });

  handleStatusChange(lastStatus);

  function destroy(): void {
    if (destroyed) {
      return;
    }
    destroyed = true;
    navToken += 1;
    lootToken += 1;
    unsubscribeStore();
    unsubBattleProgress();
    unsubBattleEnd();
    unsubExitRequest();
    unsubOpenSettings();
    unsubPvpExit();
    closeLootFlow();
    closeSettings();
    closePromo();
    closeFavoritePrompt();
    nextBattleAdPending = false;
    destroyActiveScreen();
    toasts.destroy();
    screenRoot.remove();
    modalsRoot.remove();
  }

  return {
    destroy,
    navigate,
    showScreen,
    startBattle,
    openSettings,
    showChestFlow,
    openPendingChest,
  };
}
