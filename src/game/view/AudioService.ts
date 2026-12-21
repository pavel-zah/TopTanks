// Процедурный звук TopTanks (Web Audio, без файлов и ассетов, срез 9).
// Модульный singleton: один AudioContext и один цикл музыки на время жизни страницы,
// поэтому рестарты сцены не создают утечек. Все вызовы безопасны (try/catch):
// если Web Audio недоступен — тихий no-op без ошибок в консоли.

import { SETTINGS } from '../constants';

export type SfxName = 'shot' | 'explosion' | 'hit' | 'pickup' | 'click' | 'turn';

interface AudioWindow extends Window {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

// Тихий фоновый цикл: короткие ноты-осцилляторы с мягкой атакой/затуханием.
const MUSIC = {
  intervalMs: 460,
  gain: 0.035,
  attackSec: 0.04,
  releaseSec: 0.34,
  notesHz: [220, 261.63, 293.66, 329.63, 392, 329.63, 293.66, 261.63],
} as const;

interface ToneSpec {
  type: OscillatorType;
  fromHz: number;
  toHz: number;
  durationSec: number;
  gain: number;
}

// Короткие SFX: выстрел, взрыв, попадание, подбор, клик, начало хода.
const SFX: Readonly<Record<SfxName, ToneSpec>> = {
  shot: { type: 'sawtooth', fromHz: 220, toHz: 70, durationSec: 0.16, gain: 0.07 },
  explosion: { type: 'triangle', fromHz: 110, toHz: 38, durationSec: 0.34, gain: 0.11 },
  hit: { type: 'square', fromHz: 180, toHz: 120, durationSec: 0.11, gain: 0.05 },
  pickup: { type: 'sine', fromHz: 660, toHz: 990, durationSec: 0.16, gain: 0.07 },
  click: { type: 'triangle', fromHz: 520, toHz: 440, durationSec: 0.06, gain: 0.05 },
  turn: { type: 'sine', fromHz: 440, toHz: 560, durationSec: 0.14, gain: 0.055 },
};

let context: AudioContext | null = null;
let musicTimer: number | null = null;
let musicStep = 0;
let musicEnabled: boolean = SETTINGS.defaults.music;
let soundEnabled: boolean = SETTINGS.defaults.sound;
let unlocked = false;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as AudioWindow;
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function ensureContext(): AudioContext | null {
  if (context) return context;
  try {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    context = new Ctor();
    return context;
  } catch {
    context = null;
    return null;
  }
}

function playTone(spec: ToneSpec, delaySec = 0): void {
  if (!context) return;
  try {
    const now = context.currentTime + delaySec;
    const osc = context.createOscillator();
    const gain = context.createGain();
    const attack = Math.min(0.02, spec.durationSec * 0.2);
    const end = now + spec.durationSec;

    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.fromHz, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, spec.toHz), end);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, spec.gain), now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(end + 0.02);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Узел уже отключён/контекст закрыт — игнорируем.
      }
    };
  } catch {
    // Звук не критичен для игры: глотаем ошибки Web Audio.
  }
}

function playMusicNote(): void {
  if (!context || !musicEnabled) return;
  try {
    const noteCount = MUSIC.notesHz.length;
    const frequency = MUSIC.notesHz[musicStep % noteCount];
    musicStep += 1;
    if (frequency === undefined) return;

    const now = context.currentTime;
    const duration = MUSIC.attackSec + MUSIC.releaseSec;
    const osc = context.createOscillator();
    const gain = context.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(MUSIC.gain, now + MUSIC.attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Игнорируем при закрытом контексте.
      }
    };
  } catch {
    // Игнорируем ошибки Web Audio.
  }
}

function startMusicLoop(): void {
  if (!musicEnabled || !unlocked || !context) return;
  if (musicTimer !== null) return;
  try {
    musicTimer = window.setInterval(playMusicNote, MUSIC.intervalMs);
    playMusicNote();
  } catch {
    musicTimer = null;
  }
}

function stopMusicLoop(): void {
  if (musicTimer === null) return;
  try {
    window.clearInterval(musicTimer);
  } catch {
    // Игнорируем.
  }
  musicTimer = null;
}

/** Создаёт AudioContext по первому пользовательскому жесту и запускает музыку, если она включена. */
function unlock(): void {
  try {
    const ctx = ensureContext();
    if (!ctx) return;
    unlocked = true;
    if (ctx.state === 'suspended') {
      const resumed = ctx.resume();
      void resumed
        .then(() => {
          if (musicEnabled) startMusicLoop();
        })
        .catch(() => undefined);
    } else if (musicEnabled) {
      startMusicLoop();
    }
  } catch {
    // Web Audio недоступен — остаёмся в режиме no-op.
  }
}

/** Включает/выключает фоновую музыку; при выключении интервал очищается. */
function setMusicEnabled(enabled: boolean): void {
  musicEnabled = enabled === true;
  if (!musicEnabled) {
    stopMusicLoop();
    return;
  }
  if (!unlocked) return;
  try {
    if (context && context.state === 'suspended') {
      const resumed = context.resume();
      void resumed
        .then(() => {
          if (musicEnabled) startMusicLoop();
        })
        .catch(() => undefined);
    } else {
      startMusicLoop();
    }
  } catch {
    // Игнорируем.
  }
}

/** Включает/выключает короткие звуковые эффекты. */
function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled === true;
}

/** Проигрывает короткий процедурный SFX (если звук включён и контекст уже разбужен). */
function playSfx(name: SfxName): void {
  if (!soundEnabled || !unlocked || !context) return;
  if (context.state !== 'running') return;
  const spec = SFX[name];
  if (!spec) return;
  playTone(spec);
}

/** Останавливает фоновый цикл (например, при уходе со страницы/выключении звука). */
function stopAll(): void {
  stopMusicLoop();
}

/** Полностью закрывает AudioContext (в обычной игре не вызывается: сервис — singleton страницы). */
function destroy(): void {
  stopMusicLoop();
  try {
    if (context && context.state !== 'closed') {
      void context.close().catch(() => undefined);
    }
  } catch {
    // Игнорируем.
  }
  context = null;
  unlocked = false;
}

export const audio = {
  unlock,
  setMusicEnabled,
  setSoundEnabled,
  playSfx,
  stopAll,
  destroy,
} as const;
