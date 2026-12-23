// Чистая логика визуальных градаций ветра TopTanks (ui_ux.md §2):
// сила ветра → tier, направление, подпись и параметры анимации HUD/неба.
// Без Phaser/DOM — проверяется через `node --test` (см. windVisual.test.mjs).
// Импорт constants.ts с `.ts`, чтобы Node 24 запускал модуль без сборки.

import { WIND } from '../constants.ts';
import { tr } from '../../i18n.ts';

/** Визуальная ступень ветра: штиль, слабый, сильный, шторм. */
export type WindTier = 'calm' | 'weak' | 'strong' | 'storm';

/** Направление ветра: 1 — вправо, -1 — влево, 0 — штиль. */
export type WindDirection = -1 | 0 | 1;

export interface WindTierSpec {
  /** Количество бегущих шевронов в HUD (0/2/3/4). */
  readonly chevronCount: number;
  /** Длительность полного цикла анимации в мс (0 — анимация остановлена). */
  readonly cycleMs: number;
  /** Ступень плотности/заметности линий потока: 0..3. */
  readonly streakLevel: number;
  /** Количество линий потока за цикл. */
  readonly streakCount: number;
  /** Базовая прозрачность линий потока. */
  readonly streakAlpha: number;
  /** Яркость шевронов 0..1. */
  readonly chevronAlpha: number;
  /** Лёгкая подсветка капсулы/индикатора 0..1. */
  readonly glowAlpha: number;
  /** Амплитуда микро-вибрации плашки в design px (0 или 1). */
  readonly shakePx: number;
}

export interface WindVisual extends WindTierSpec {
  /** Нормализованная сила ветра (конечное число в [WIND.min, WIND.max]). */
  readonly wind: number;
  readonly absWind: number;
  readonly tier: WindTier;
  readonly direction: WindDirection;
  /** Подпись для HUD: «ШТИЛЬ» при 0, иначе «+5» / «-8». */
  readonly label: string;
}

/** Градации из ui_ux.md §2.2: 0 — штиль, 1–3 слабый, 4–7 сильный, 8–10 шторм. */
export const WIND_VISUAL_TIERS: Readonly<Record<WindTier, WindTierSpec>> = {
  calm: {
    chevronCount: 0,
    cycleMs: 0,
    streakLevel: 0,
    streakCount: 0,
    streakAlpha: 0,
    chevronAlpha: 0,
    glowAlpha: 0,
    shakePx: 0,
  },
  weak: {
    chevronCount: 2,
    cycleMs: 1400,
    streakLevel: 1,
    streakCount: 2,
    streakAlpha: 0.28,
    chevronAlpha: 0.55,
    glowAlpha: 0,
    shakePx: 0,
  },
  strong: {
    chevronCount: 3,
    cycleMs: 700,
    streakLevel: 2,
    streakCount: 4,
    streakAlpha: 0.44,
    chevronAlpha: 0.85,
    glowAlpha: 0.16,
    shakePx: 0,
  },
  storm: {
    chevronCount: 4,
    cycleMs: 350,
    streakLevel: 3,
    streakCount: 6,
    streakAlpha: 0.58,
    chevronAlpha: 0.96,
    glowAlpha: 0.24,
    shakePx: 1,
  },
};

export interface WindSkyProfile {
  readonly wind: number;
  readonly absWind: number;
  readonly tier: WindTier;
  readonly direction: WindDirection;
  /** Множитель скорости дрейфа облаков относительно базовой. */
  readonly cloudSpeedFactor: number;
  readonly particleCount: number;
  readonly particleSpeedPxPerSec: number;
  readonly particleAlpha: number;
  /** Максимальное число одновременных полос-порывов (0 — без полос). */
  readonly streakCount: number;
  readonly streakAlpha: number;
  readonly streakSpeedPxPerSec: number;
  /** Интервал между запусками полос в мс (0 — полосы не запускаются). */
  readonly streakSpawnIntervalMs: number;
}

/** Параметры эффектов неба по ступеням ui_ux.md §2.2 (колонка «Эффект на самой карте»). */
export const WIND_SKY_TIERS: Readonly<Record<WindTier, Omit<WindSkyProfile, 'wind' | 'absWind' | 'tier' | 'direction'>>> = {
  calm: {
    cloudSpeedFactor: 0.05,
    particleCount: 0,
    particleSpeedPxPerSec: 0,
    particleAlpha: 0,
    streakCount: 0,
    streakAlpha: 0,
    streakSpeedPxPerSec: 0,
    streakSpawnIntervalMs: 0,
  },
  weak: {
    cloudSpeedFactor: 0.55,
    particleCount: 5,
    particleSpeedPxPerSec: 28,
    particleAlpha: 0.28,
    streakCount: 0,
    streakAlpha: 0,
    streakSpeedPxPerSec: 0,
    streakSpawnIntervalMs: 0,
  },
  strong: {
    cloudSpeedFactor: 1.15,
    particleCount: 9,
    particleSpeedPxPerSec: 70,
    particleAlpha: 0.34,
    streakCount: 3,
    streakAlpha: 0.18,
    streakSpeedPxPerSec: 260,
    streakSpawnIntervalMs: 1200,
  },
  storm: {
    cloudSpeedFactor: 1.9,
    particleCount: 18,
    particleSpeedPxPerSec: 135,
    particleAlpha: 0.42,
    streakCount: 6,
    streakAlpha: 0.18,
    streakSpeedPxPerSec: 520,
    streakSpawnIntervalMs: 380,
  },
};

/** Нижние пороги absWind для ступеней (включительно). */
export const WIND_TIER_THRESHOLDS = {
  weakMin: 1,
  strongMin: 4,
  stormMin: 8,
} as const;

/** Кламп ветра в [WIND.min, WIND.max]; NaN/Infinity/не число → 0 (штиль). */
export function normalizeWind(wind: number): number {
  if (!Number.isFinite(wind) || wind === 0) return 0;
  return Math.min(WIND.max, Math.max(WIND.min, wind));
}

/** Ступень визуализации по абсолютной силе ветра. */
export function resolveWindTier(absWind: number): WindTier {
  const magnitude = Number.isFinite(absWind) ? Math.abs(absWind) : 0;
  if (magnitude < WIND_TIER_THRESHOLDS.weakMin) return 'calm';
  if (magnitude < WIND_TIER_THRESHOLDS.strongMin) return 'weak';
  if (magnitude < WIND_TIER_THRESHOLDS.stormMin) return 'strong';
  return 'storm';
}

function formatWindLabel(wind: number, tier: WindTier): string {
  if (tier === 'calm') return tr('ШТИЛЬ', 'CALM');
  const rounded = Math.round(wind);
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

/**
 * Полный визуальный профиль ветра для HUD (S3) и эффектов неба (S4):
 * ступень, направление, подпись и параметры анимации.
 */
export function resolveWindVisual(wind: number): WindVisual {
  const safeWind = normalizeWind(wind);
  const absWind = Math.abs(safeWind);
  const tier = resolveWindTier(absWind);
  const spec = WIND_VISUAL_TIERS[tier];
  const direction: WindDirection =
    tier === 'calm' ? 0 : safeWind > 0 ? 1 : -1;
  return {
    wind: safeWind,
    absWind,
    tier,
    direction,
    label: formatWindLabel(safeWind, tier),
    ...spec,
  };
}

/**
 * Чистый профиль эффектов неба для S4: скорость облаков, частицы и полосы-порывы.
 * Направление берётся из знака wind (0 — штиль, движение отсутствует).
 */
export function resolveWindSky(wind: number): WindSkyProfile {
  const safeWind = normalizeWind(wind);
  const absWind = Math.abs(safeWind);
  const tier = resolveWindTier(absWind);
  const direction: WindDirection =
    tier === 'calm' ? 0 : safeWind > 0 ? 1 : -1;
  return {
    wind: safeWind,
    absWind,
    tier,
    direction,
    ...WIND_SKY_TIERS[tier],
  };
}
