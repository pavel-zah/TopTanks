// Корневой контроллер HTML-меню TopTanks (S6): loading gate, роутер экранов,
// модалки настроек/Loot Flow, запуск боя через BattleLauncher и обработка его событий.

import { clear, createButton3D, createToastManager, el } from '../../ui/meta/index';
import type { Button3DHandle, Button3DScheme, ToastOptions } from '../../ui/meta/index';
import { openSettingsModal } from '../../ui/meta/screens/SettingsModal';
import { showPromoIntro } from '../../ui/promo/PromoIntro';
import type { PromoIntroHandle } from '../../ui/promo/PromoIntro';
import { setLocale, tr } from '../../i18n.ts';
import { clonePvpConfig, createDefaultPvpConfig, normalizePvpConfig } from '../../game/pvpConfig.ts';
import type { PvpMatchConfig } from '../../game/pvpConfig.ts';
import { analytics } from '../../game/services/AnalyticsService.ts';
import { getBattleMilestoneGoals } from '../../game/services/analyticsGoals.ts';
import { CAMPAIGN_TOTAL_LEVELS, getTankConfig } from '../config/index.ts';
import { createBaseBattleModifiers } from '../config/modifiers.ts';
import { getLeagueSummary } from '../logic/selectors.ts';
import type { LeagueSummary } from '../logic/selectors.ts';
import { getDailyMissionTemplate } from '../missionsConfig.ts';
import type { MetaStore, MetaStoreStatus } from '../store/MetaStore.ts';
import type {
  BattleEndPayload,
  BattleLauncher,
  BattleOutcome,
  BattleRewardSummary,
  BattleStartRequest,
  ChestKind,
  ChestOpenResult,
  Language,
} from '../types.ts';
import type {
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
  showChestFlow(kind: ChestKind): void;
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

const CHEST_UNAVAILABLE_MESSAGES: Readonly<Record<ChestKind, () => string>> = {
  battle: () => tr('Боевой сундук сейчас недоступен.', 'The battle chest is unavailable right now.'),
  map: () => tr('Сундук за победы ещё не готов.', 'The victory chest is not ready yet.'),
  free: () => tr('Бесплатный сундук ещё не готов.', 'The free chest is not ready yet.'),
  heroic: () => tr('Недостаточно кристаллов для героического сундука.', 'Not enough gems for the heroic chest.'),
  epic: () => tr('Недостаточно кристаллов для эпического сундука.', 'Not enough gems for the epic chest.'),
};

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

/**
 * Обёртка store для Loot Flow 'chest': MetaApp уже открыл сундук (store.openChest),
 * поэтому повторный вызов ctx.store.openChest(kind) из S7 LootFlow возвращает тот же
 * результат и не списывает награду/кристаллы дважды. Остальные методы идут в реальный store.
 */
function createPreopenedChestStore(
  store: MetaStore,
  kind: ChestKind,
  result: ChestOpenResult,
): MetaStore {
  return new Proxy(store, {
    get(target, prop, receiver) {
      if (prop === 'openChest') {
        return (requested: ChestKind): ChestOpenResult | null => {
          if (requested === kind) {
            return result;
          }
          return target.openChest(requested);
        };
      }
      const value: unknown = Reflect.get(target, prop, receiver);
      if (typeof value === 'function') {
        return (value as (...args: unknown[]) => unknown).bind(target);
      }
      return value;
    },
  });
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
      startBattle();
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
      // Туториальный бой: победа гарантирована (ваншот); сохраняем флаг и сразу
      // показываем боевой сундук с 3 картами, после закрытия — обычный хаб.
      if (payload.outcome === 'win') {
        analytics.track('tutorial_win');
        try {
          store.completeTutorial();
        } catch (error) {
          console.error('[MetaApp] completeTutorial failed', error);
        }
        showCompletedMissionToasts();
        let tutorialFinished = false;
        const finishTutorial = (): void => {
          if (tutorialFinished) {
            return;
          }
          tutorialFinished = true;
          analytics.track('tutorial_complete');
          returnToMenu();
        };
        openChestFlow(
          'battle',
          finishTutorial,
          finishTutorial,
          () => analytics.track('tutorial_chest_opened', { kind: 'battle' }),
        );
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
      kind: 'battle',
      summary,
      ctx: { store },
      onAction: (action) => handleBattleLootAction(action),
    };
    openLootFlowWithOptions(lootOptions);
  }

  function openChestFlow(
    kind: ChestKind,
    onDone?: () => void,
    onError?: () => void,
    onOpened?: () => void,
  ): void {
    if (destroyed) {
      return;
    }
    if (store.getState().status !== 'ready') {
      onDone?.();
      return;
    }
    let result: ChestOpenResult | null;
    try {
      result = store.openChest(kind);
    } catch (error) {
      console.error('[MetaApp] openChest failed', error);
      showToast(tr('Не удалось открыть сундук.', 'Could not open the chest.'));
      onError?.();
      return;
    }
    if (!result) {
      showToast(CHEST_UNAVAILABLE_MESSAGES[kind]());
      onError?.();
      return;
    }
    const sessionStore = createPreopenedChestStore(store, kind, result);
    const lootOptions: LootFlowOptions = {
      mode: 'chest',
      kind,
      ctx: { store: sessionStore },
      onAction: () => {
        closeLootFlow();
        onDone?.();
      },
    };
    openLootFlowWithOptions(lootOptions, onError, onOpened);
  }

  function showChestFlow(kind: ChestKind): void {
    openChestFlow(kind);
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
    showChestFlow: (kind) => showChestFlow(kind),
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
  };
}
