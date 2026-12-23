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
// Громкость 0..1 поверх включённости: 0 = тишина (совместимо с set*Enabled).
let musicVolume = 1;
let sfxVolume = 1;
let unlocked = false;
// Временная блокировка звука при сворачивании/фоне (visibilitychange/VK).
let suspended = false;
// Пользовательский mute (независим от временной блокировки).
let userMuted = false;

/** Приводит громкость к 0..1; нечисловое значение трактуется как 0 (тишина). */
function normalizeVolume(volume: number): number {
  if (typeof volume !== 'number' || !Number.isFinite(volume)) return 0;
  return Math.min(1, Math.max(0, volume));
}

function isMusicAudible(): boolean {
  return !suspended && !userMuted && musicEnabled && musicVolume > 0;
}

function isSfxAudible(): boolean {
  return !suspended && !userMuted && soundEnabled && sfxVolume > 0;
}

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

function playTone(spec: ToneSpec, delaySec = 0, gainScale = 1): void {
  if (!context) return;
  try {
    const now = context.currentTime + delaySec;
    const osc = context.createOscillator();
    const gain = context.createGain();
    const attack = Math.min(0.02, spec.durationSec * 0.2);
    const end = now + spec.durationSec;
    const peakGain = Math.max(0.0002, spec.gain * gainScale);

    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.fromHz, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, spec.toHz), end);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + attack);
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
  if (!context || !isMusicAudible()) return;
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
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0002, MUSIC.gain * musicVolume),
      now + MUSIC.attackSec,
    );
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
  if (!isMusicAudible() || !unlocked || !context) return;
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

/** Запускает/останавливает цикл музыки по текущим enabled/volume и состоянию контекста. */
function syncMusicLoop(): void {
  if (!isMusicAudible()) {
    stopMusicLoop();
    return;
  }
  if (!unlocked) return;
  try {
    if (context && context.state === 'suspended') {
      const resumed = context.resume();
      void Promise.resolve(resumed)
        .then(() => {
          if (isMusicAudible()) startMusicLoop();
        })
        .catch(() => undefined);
    } else {
      startMusicLoop();
    }
  } catch {
    // Игнорируем.
  }
}

/** Приостанавливает уже созданный AudioContext (не создаёт его до unlock). */
function suspendAudioContext(): void {
  if (!context) return;
  try {
    const suspendedPromise = context.suspend();
    void Promise.resolve(suspendedPromise).catch(() => undefined);
  } catch {
    // Игнорируем ошибки Web Audio.
  }
}

/** Создаёт AudioContext по первому пользовательскому жесту и запускает музыку, если она включена. */
function unlock(): void {
  try {
    const ctx = ensureContext();
    if (!ctx) return;
    unlocked = true;
    if (suspended) {
      suspendAudioContext();
      return;
    }
    if (ctx.state === 'suspended') {
      const resumed = ctx.resume();
      void Promise.resolve(resumed)
        .then(() => {
          if (isMusicAudible()) startMusicLoop();
        })
        .catch(() => undefined);
    } else if (isMusicAudible()) {
      startMusicLoop();
    }
  } catch {
    // Web Audio недоступен — остаёмся в режиме no-op.
  }
}

/** Включает/выключает фоновую музыку; при выключении интервал очищается. */
function setMusicEnabled(enabled: boolean): void {
  musicEnabled = enabled === true;
  syncMusicLoop();
}

/** Устанавливает громкость музыки 0..1 (0 = выключено); включённость остаётся прежней. */
function setMusicVolume(volume: number): void {
  musicVolume = normalizeVolume(volume);
  syncMusicLoop();
}

/** Включает/выключает короткие звуковые эффекты. */
function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled === true;
}

/** Устанавливает громкость эффектов 0..1 (0 = выключено); включённость остаётся прежней. */
function setSfxVolume(volume: number): void {
  sfxVolume = normalizeVolume(volume);
}

/**
 * Временная блокировка звука при скрытии вкладки/окна VK.
 * true — глушит музыку/SFX и приостанавливает уже созданный AudioContext;
 * false — возобновляет контекст и музыку, если звук не выключен пользователем.
 */
function setSuspended(value: boolean): void {
  const next = value === true;
  if (suspended === next) return;
  suspended = next;
  if (suspended) {
    stopMusicLoop();
    suspendAudioContext();
    return;
  }
  if (!unlocked || !context) return;
  try {
    const resumed = context.resume();
    void Promise.resolve(resumed)
      .then(() => {
        if (unlocked && !suspended && isMusicAudible()) startMusicLoop();
      })
      .catch(() => undefined);
  } catch {
    // Игнорируем ошибки Web Audio.
  }
  try {
    if (context.state === 'running' && isMusicAudible()) {
      startMusicLoop();
    }
  } catch {
    // Игнорируем ошибки Web Audio.
  }
}

/** Пользовательский mute: true — тишина, false — вернуть звук, если не suspended. */
function setUserMuted(muted: boolean): void {
  const next = muted === true;
  if (userMuted === next) return;
  userMuted = next;
  if (userMuted) {
    stopMusicLoop();
    return;
  }
  if (!suspended) syncMusicLoop();
}

/** Текущее состояние пользовательского mute. */
function isUserMuted(): boolean {
  return userMuted;
}

/** Проигрывает короткий процедурный SFX (если звук включён и контекст уже разбужен). */
function playSfx(name: SfxName): void {
  if (!isSfxAudible() || !unlocked || !context) return;
  if (context.state !== 'running') return;
  const spec = SFX[name];
  if (!spec) return;
  playTone(spec, 0, sfxVolume);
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
  setMusicVolume,
  setSfxVolume,
  setSuspended,
  setUserMuted,
  isUserMuted,
  playSfx,
  stopAll,
  destroy,
} as const;
