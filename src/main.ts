import './style.css';
import { createBattleLauncher } from './meta/app/battleBridge.ts';
import { createMetaApp } from './meta/app/MetaApp.ts';
import { getWeaponLevel } from './meta/logic/progression.ts';
import { getStorageService } from './meta/storage/StorageService.ts';
import { MetaStore } from './meta/store/MetaStore.ts';
import type { MetaStoreState } from './meta/store/MetaStore.ts';
import { getPlatformAdapter } from './game/platform/PlatformAdapter';
import { audio } from './game/view/AudioService';

// Legacy-адаптер платформы (S1+ использует StorageService); оставлен для совместимости.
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
  document.body.dataset.appScreen = 'menu';
  installAudioUnlock();

  // Шрифты грузим параллельно с инициализацией хранилища и прогресса.
  void waitForFonts(FONT_LOAD_TIMEOUT_MS);

  const storage = getStorageService();
  const store = new MetaStore({ storage });
  const battle = createBattleLauncher({
    // Уровень прокачки оружия берём из актуального прогресса store (без правки BattleStartRequest).
    getWeaponLevel: (tankId, weaponId) => getWeaponLevel(tankId, weaponId, store.getState().progress),
  });
  createMetaApp({ root: resolveUiRoot(), store, battle });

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
    battle.applySettings(state.settings);
  };
  store.subscribe((state) => applySettings(state));
  applySettings(store.getState());

  // MetaApp уже смонтирован и показывает loading gate, пока store не перейдёт в ready.
  try {
    await storage.init();
  } catch (error) {
    console.error('[main] storage.init failed', error);
  }
  await store.init();
}

void boot();
