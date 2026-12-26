import './style.css';
import { createBattleLauncher } from './meta/app/battleBridge.ts';
import { setLocale } from './i18n.ts';
import { createMetaApp } from './meta/app/MetaApp.ts';
import { getVkStorageAdapter } from './meta/vkStorageAdapter.ts';
import { MetaStore } from './meta/store/MetaStore.ts';
import type { MetaStoreState } from './meta/store/MetaStore.ts';
import { getPlatformAdapter } from './game/platform/PlatformAdapter';
import { audio } from './game/view/AudioService';
import type { BattleLauncher } from './meta/types.ts';
import { initVkPlatform } from './platform/vkPlatform.ts';
import { installAppHeight, installAutoFullscreen } from './utils/fullscreen.ts';

// Legacy-адаптер платформы (платформенный слой ВК — platform/vkPlatform); оставлен для совместимости.
const platform = getPlatformAdapter();
void platform.init();

// Первый пользовательский жест в HTML-меню будит Web Audio, чтобы музыка/звук
// в меню и бою шли с громкостями из GameSettings.
function installAudioUnlock(): void {
  if (typeof window === 'undefined') return;
  const unlock = (): void => {
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    audio.unlock();
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

// Предел ожидания шрифтов: при медленной сети или ошибке меню стартует без них.
const FONT_LOAD_TIMEOUT_MS = 1500;
const FONT_SAMPLE_TEXT = 'ТопТанки TopTanks 0123456789';

// Поля ввода (если появятся) не лишаем системного контекстного меню.
const EDITABLE_FIELD_SELECTOR =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

// Запрет системного контекстного меню на игровой области (#app).
function installContextMenuGuard(): void {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
    return;
  }
  document.addEventListener('contextmenu', (event: MouseEvent) => {
    const app = document.getElementById('app');
    const target = event.target;
    if (!app || !(target instanceof Node) || !app.contains(target)) {
      return;
    }
    if (target instanceof Element && target.closest(EDITABLE_FIELD_SELECTOR) !== null) {
      return;
    }
    event.preventDefault();
  });
}

function waitForFonts(timeoutMs: number): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) {
    return Promise.resolve();
  }

  const loads = Promise.all([
    document.fonts.load('700 16px Rubik', FONT_SAMPLE_TEXT),
    document.fonts.load('800 16px Rubik', FONT_SAMPLE_TEXT),
  ]).then(() => undefined);

  const timeout = new Promise<void>((resolve) => {
    window.setTimeout(resolve, timeoutMs);
  });

  return Promise.race([loads, timeout]).catch(() => undefined);
}

// #ui-root обычно уже есть в index.html; fallback на случай другого шаблона.
function resolveUiRoot(): HTMLElement {
  const existing = document.getElementById('ui-root');
  if (existing) {
    return existing;
  }
  const fallback = document.createElement('div');
  fallback.id = 'ui-root';
  (document.getElementById('app') ?? document.body).append(fallback);
  return fallback;
}

// Меню — стартовый экран; Phaser-игра создаётся лениво из battleBridge (S11).
async function boot(): Promise<void> {
  // Бой создаётся ниже, но хукам платформы нужен доступ к нему через замыкание.
  let battle: BattleLauncher | null = null;

  // Самый первый шаг запуска: VKWebAppInit и настройки окна/отступов до тяжёлой инициализации.
  // Реклама и сворачивание окна глушат звук и ставят бой на фоновую паузу.
  void initVkPlatform({
    onHiddenChange: (hidden) => {
      if (hidden) {
        audio.setSuspended(true);
        battle?.pauseForBackground();
      } else {
        audio.setSuspended(false);
        battle?.resumeForBackground?.();
      }
    },
    onAdStart: () => {
      audio.setSuspended(true);
      battle?.pauseForBackground();
    },
    onAdEnd: () => {
      audio.setSuspended(false);
      battle?.resumeForBackground?.();
    },
  });

  document.body.dataset.appScreen = 'menu';

  // Шардированный VK Storage стартует максимально рано; loading gate держится до store.init().
  const storage = getVkStorageAdapter();
  const storageInitTask = storage.init().catch((error: unknown) => {
    console.error('[main] storage.init failed', error);
  });

  installAudioUnlock();
  installContextMenuGuard();
  // Динамическая высота вьюпорта (--app-height) и авто-вход в fullscreen по первому жесту.
  installAppHeight();
  installAutoFullscreen();

  // Шрифты грузим параллельно с инициализацией хранилища и прогресса.
  void waitForFonts(FONT_LOAD_TIMEOUT_MS);

  const store = new MetaStore({ storage });
  const battleLauncher = createBattleLauncher({
    // Прогресс для BattleLoadout (основной путь — progressSnapshot в самом запросе боя).
    getProgress: () => store.getState().progress,
  });
  battle = battleLauncher;

  createMetaApp({ root: resolveUiRoot(), store, battle: battleLauncher });

  // Настройки из store применяем к бою/звуку при ready и при каждом изменении.
  let appliedSettings: MetaStoreState['settings'] | null = null;
  const applySettings = (state: Readonly<MetaStoreState>): void => {
    if (state.status !== 'ready') {
      return;
    }
    if (appliedSettings === state.settings) {
      return;
    }
    appliedSettings = state.settings;
    setLocale(state.settings.language);
    battleLauncher.applySettings(state.settings);
  };
  store.subscribe((state) => applySettings(state));
  applySettings(store.getState());

  // MetaApp уже смонтирован и показывает loading gate, пока store не перейдёт в ready.
  await storageInitTask;
  await store.init();
}

void boot();
