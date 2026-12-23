// Чистая логика визуальных повреждений танка TopTanks (S8):
// доля HP → ступень повреждения и интенсивность огня/дыма/искр/копоти/тряски.
// Без Phaser/DOM/таймеров — проверяется через `node --test` (см. tankDamageVisual.test.mjs).

/** Пороги долей HP (hp / maxHp), на которых меняется визуальное состояние танка. */
export const TANK_DAMAGE_THRESHOLDS = {
  /** Выше порога — танк чистый; <= — средний урон (дым/искры/копоть). */
  mediumMaxRatio: 0.6,
  /** <= порога — низкий HP (пламя, густой дым, потемнение корпуса). */
  lowMaxRatio: 0.3,
  /** <= порога — критический HP (сильное пламя/дым/тряска). */
  criticalMaxRatio: 0.15,
} as const;

/** Ступень визуального повреждения танка по доле оставшегося HP. */
export type TankDamageTier = 'clean' | 'medium' | 'low' | 'critical' | 'destroyed';

/** Готовые параметры эффектов повреждения для отрисовки в GameScene. */
export interface TankDamageVisual {
  readonly tier: TankDamageTier;
  /** HP дошло до нуля (или некорректно): постоянные эффекты на танке не рисуются. */
  readonly destroyed: boolean;
  /** Нормализованная доля HP [0, 1]. */
  readonly hpRatio: number;
  /** Потемнение/копоть корпуса, 0..1. */
  readonly scorch: number;
  /** Активность пламени, 0..1 (0 — огня нет). */
  readonly fire: number;
  /** Густота дыма, 0..1. */
  readonly smoke: number;
  /** Активность искр, 0..1. */
  readonly sparks: number;
  /** Амплитуда дрожания корпуса на критическом HP, px. */
  readonly shakePx: number;
  /** Число языков пламени для отрисовки (0 — не рисовать). */
  readonly flameCount: number;
  /** Число клубов дыма для отрисовки. */
  readonly smokeCount: number;
  /** Число искр для отрисовки. */
  readonly sparkCount: number;
}

interface Range {
  readonly from: number;
  readonly to: number;
}

interface TierRanges {
  readonly scorch: Range;
  readonly fire: Range;
  readonly smoke: Range;
  readonly sparks: Range;
  readonly shakePx: Range;
  readonly flameCount: Range;
  readonly smokeCount: Range;
  readonly sparkCount: Range;
}

// Диапазоны [в начале ступени, у нижней границы ступени]: интенсивность растёт к нулю HP.
const TIER_RANGES: Readonly<Record<'medium' | 'low' | 'critical', TierRanges>> = {
  medium: {
    scorch: { from: 0.25, to: 0.5 },
    fire: { from: 0, to: 0 },
    smoke: { from: 0.25, to: 0.5 },
    sparks: { from: 0.15, to: 0.35 },
    shakePx: { from: 0, to: 0 },
    flameCount: { from: 0, to: 0 },
    smokeCount: { from: 2, to: 3 },
    sparkCount: { from: 2, to: 4 },
  },
  low: {
    scorch: { from: 0.55, to: 0.8 },
    fire: { from: 0.5, to: 0.8 },
    smoke: { from: 0.55, to: 0.8 },
    sparks: { from: 0.4, to: 0.65 },
    shakePx: { from: 0.5, to: 1.1 },
    flameCount: { from: 2, to: 3 },
    smokeCount: { from: 3, to: 5 },
    sparkCount: { from: 4, to: 6 },
  },
  critical: {
    scorch: { from: 0.85, to: 1 },
    fire: { from: 0.85, to: 1 },
    smoke: { from: 0.85, to: 1 },
    sparks: { from: 0.7, to: 1 },
    shakePx: { from: 1.4, to: 2.6 },
    flameCount: { from: 4, to: 5 },
    smokeCount: { from: 5, to: 7 },
    sparkCount: { from: 6, to: 8 },
  },
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function lerpCount(range: Range, t: number): number {
  return Math.round(lerp(range.from, range.to, t));
}

/** Нормализует hp / maxHp в [0, 1]; NaN/0/отрицательный максимум → 0, избыток HP → 1. */
export function normalizeHpRatio(hp: number, maxHp: number): number {
  if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0) return 0;
  if (hp <= 0) return 0;
  if (hp >= maxHp) return 1;
  return hp / maxHp;
}

/** Ступень повреждения по нормализованной доле HP (0 — уничтожен, 1 — чистый). */
export function resolveTankDamageTier(hpRatio: number): TankDamageTier {
  const ratio = clamp01(hpRatio);
  if (ratio <= 0) return 'destroyed';
  if (ratio <= TANK_DAMAGE_THRESHOLDS.criticalMaxRatio) return 'critical';
  if (ratio <= TANK_DAMAGE_THRESHOLDS.lowMaxRatio) return 'low';
  if (ratio <= TANK_DAMAGE_THRESHOLDS.mediumMaxRatio) return 'medium';
  return 'clean';
}

function makeVisual(tier: TankDamageTier, hpRatio: number, range: TierRanges, progress: number): TankDamageVisual {
  return {
    tier,
    destroyed: false,
    hpRatio,
    scorch: lerp(range.scorch.from, range.scorch.to, progress),
    fire: lerp(range.fire.from, range.fire.to, progress),
    smoke: lerp(range.smoke.from, range.smoke.to, progress),
    sparks: lerp(range.sparks.from, range.sparks.to, progress),
    shakePx: lerp(range.shakePx.from, range.shakePx.to, progress),
    flameCount: lerpCount(range.flameCount, progress),
    smokeCount: lerpCount(range.smokeCount, progress),
    sparkCount: lerpCount(range.sparkCount, progress),
  };
}

/**
 * Полный визуал повреждений танка по текущему и максимальному HP:
 * чистый (>60%), средний урон (<=60%), низкий HP (<=30%), критический (<=15%),
 * уничтожен (HP <= 0 или некорректные значения).
 */
export function resolveTankDamageVisual(hp: number, maxHp: number): TankDamageVisual {
  const hpRatio = normalizeHpRatio(hp, maxHp);
  const tier = resolveTankDamageTier(hpRatio);

  if (tier === 'clean') {
    return {
      tier,
      destroyed: false,
      hpRatio,
      scorch: 0,
      fire: 0,
      smoke: 0,
      sparks: 0,
      shakePx: 0,
      flameCount: 0,
      smokeCount: 0,
      sparkCount: 0,
    };
  }

  if (tier === 'destroyed') {
    return {
      tier,
      destroyed: true,
      hpRatio: 0,
      scorch: 1,
      fire: 0,
      smoke: 0,
      sparks: 0,
      shakePx: 0,
      flameCount: 0,
      smokeCount: 0,
      sparkCount: 0,
    };
  }

  if (tier === 'critical') {
    const progress = clamp01((TANK_DAMAGE_THRESHOLDS.criticalMaxRatio - hpRatio) /
      TANK_DAMAGE_THRESHOLDS.criticalMaxRatio);
    return makeVisual(tier, hpRatio, TIER_RANGES.critical, progress);
  }

  if (tier === 'low') {
    const span = TANK_DAMAGE_THRESHOLDS.lowMaxRatio - TANK_DAMAGE_THRESHOLDS.criticalMaxRatio;
    const progress = clamp01((TANK_DAMAGE_THRESHOLDS.lowMaxRatio - hpRatio) / span);
    return makeVisual(tier, hpRatio, TIER_RANGES.low, progress);
  }

  const span = TANK_DAMAGE_THRESHOLDS.mediumMaxRatio - TANK_DAMAGE_THRESHOLDS.lowMaxRatio;
  const progress = clamp01((TANK_DAMAGE_THRESHOLDS.mediumMaxRatio - hpRatio) / span);
  return makeVisual('medium', hpRatio, TIER_RANGES.medium, progress);
}
