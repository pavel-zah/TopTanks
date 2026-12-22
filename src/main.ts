import './style.css';
import { createGame } from './game/config';
import { getPlatformAdapter } from './game/platform/PlatformAdapter';

const platform = getPlatformAdapter();
void platform.init();

// Предел ожидания шрифтов: при медленной сети или ошибке игра стартует без них.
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

// Шрифты грузим до создания игры: canvas-тексты Phaser не перерисуются после подмены шрифта.
async function boot(): Promise<void> {
  await waitForFonts(FONT_LOAD_TIMEOUT_MS);

  createGame('game');
}

void boot();
