// Чистая геометрия прицеливания танка TopTanks: единый скалярный угол возвышения
// (градусы относительно горизонта в сторону взгляда) + facing (1 — вправо, -1 — влево).
// Без Phaser/DOM и без упакованных углов (−π, π]: проверяется через `node --test`
// (tankAim.test.mjs). Импорты с `.ts`, чтобы Node 24 запускал модуль без сборки.

import { AIM, TANK } from '../constants.ts';
import type { TurnSide } from './turnState.ts';

/** Направление взгляда стороны: +1 — вправо (P1), −1 — влево (P2). */
export type Facing = 1 | -1;

/** Допустимый диапазон угла возвышения в градусах. */
export interface ElevationLimits {
  minDeg: number;
  maxDeg: number;
}

/** Длина ствола от пивота башни до кончика дула (совпадает с визуалом ствола 52 px). */
export const BARREL_LENGTH = TANK.barrelLength + TANK.barrelTipOffset;

const DEG_TO_RAD = Math.PI / 180;

/** Направление взгляда стороны: игрок (P1) — вправо (+1), враг (P2) — влево (−1). */
export function sideFacing(side: TurnSide): Facing {
  return side === 'player' ? 1 : -1;
}

/** Границы возвышения: баллистика и хитскан [-30..85] (вниз до −30°, вверх до 85°). */
export function getElevationLimits(isHitscan: boolean): ElevationLimits {
  return isHitscan
    ? { minDeg: AIM.minAngleHitscan, maxDeg: AIM.maxAngle }
    : { minDeg: AIM.minAngle, maxDeg: AIM.maxAngle };
}

function normalizeLimits(limits: ElevationLimits | null | undefined): ElevationLimits {
  const rawMin = Number.isFinite(limits?.minDeg) ? (limits?.minDeg as number) : AIM.minAngle;
  const rawMax = Number.isFinite(limits?.maxDeg) ? (limits?.maxDeg as number) : AIM.maxAngle;
  return rawMin <= rawMax
    ? { minDeg: rawMin, maxDeg: rawMax }
    : { minDeg: rawMax, maxDeg: rawMin };
}

function clampFinite(value: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  return clamped === 0 ? 0 : clamped;
}

/** Жёсткий clamp скалярного угла возвышения; NaN → defaultAngle, ±∞ → граница. */
export function clampElevation(deg: number, limits: ElevationLimits): number {
  const { minDeg, maxDeg } = normalizeLimits(limits);
  if (deg === Number.POSITIVE_INFINITY) return maxDeg;
  if (deg === Number.NEGATIVE_INFINITY) return minDeg;
  if (!Number.isFinite(deg)) return clampFinite(AIM.defaultAngle, minDeg, maxDeg);
  return clampFinite(deg, minDeg, maxDeg);
}

/**
 * Шаг ввода угла клавиатурой/осью: axis = (вправо ? 1 : 0) − (влево ? 1 : 0)
 * в экранных координатах. Для P2 (facing −1) направление зеркалируется: «к врагу»
 * (влево у P2) поднимает ствол так же, как «вправо» у P1.
 */
export function stepElevationByInput(
  currentDeg: number,
  axis: number,
  facing: Facing,
  dtSec: number,
  limits: ElevationLimits,
  speedDegPerSec: number = AIM.angleSpeed,
): number {
  const safeAxis = Number.isFinite(axis) ? Math.min(1, Math.max(-1, axis)) : 0;
  const safeDt = Number.isFinite(dtSec) ? Math.max(0, dtSec) : 0;
  const speed = Number.isFinite(speedDegPerSec) ? Math.max(0, speedDegPerSec) : 0;
  const dir = facing === -1 ? -1 : 1;
  const base = clampElevation(currentDeg, limits);
  return clampElevation(base + dir * safeAxis * speed * safeDt, limits);
}

/**
 * Плавное ведение отображаемого угла к целевому без циклического wrap через ±180°:
 * линейная интерполяция с ограничением доли шага 0..1 и clamp в limits.
 */
export function smoothElevationDeg(
  currentDeg: number,
  targetDeg: number,
  lerpPerSec: number,
  dtSec: number,
  limits: ElevationLimits,
): number {
  const current = clampElevation(currentDeg, limits);
  const target = clampElevation(targetDeg, limits);
  const lerp = Number.isFinite(lerpPerSec) ? Math.max(0, lerpPerSec) : 0;
  const dt = Number.isFinite(dtSec) ? Math.max(0, dtSec) : 0;
  const alpha = Math.min(1, lerp * dt);
  return clampElevation(current + (target - current) * alpha, limits);
}

/**
 * Экспоненциальное ведение значения к цели за dt: доля шага 1 − e^(−rate·dt),
 * поэтому результат не зависит от частоты кадров (серия мелких шагов ≈ один крупный).
 * Безопасно к NaN/∞/отрицательному dt и нулевой/отрицательной скорости.
 */
export function approachExp(
  current: number,
  target: number,
  ratePerSec: number,
  dtSec: number,
): number {
  const currentFinite = Number.isFinite(current);
  const targetFinite = Number.isFinite(target);
  const safeCurrent = currentFinite ? current : targetFinite ? target : 0;
  const safeTarget = targetFinite ? target : safeCurrent;
  const rate = Number.isFinite(ratePerSec) ? Math.max(0, ratePerSec) : 0;
  const dt = Number.isFinite(dtSec) ? Math.max(0, dtSec) : 0;
  if (rate === 0 || dt === 0 || safeCurrent === safeTarget) {
    return safeCurrent === 0 ? 0 : safeCurrent;
  }
  const alpha = 1 - Math.exp(-rate * dt);
  const value = safeCurrent + (safeTarget - safeCurrent) * alpha;
  return value === 0 ? 0 : value;
}

/**
 * Линейное ограничение скорости шага от current к target: за dt сдвиг не больше
 * maxRatePerSec·dt, перелёт через цель невозможен. Безопасно к мусорным параметрам.
 */
export function limitRate(
  current: number,
  target: number,
  maxRatePerSec: number,
  dtSec: number,
): number {
  const safeCurrent = Number.isFinite(current) ? current : 0;
  const safeTarget = Number.isFinite(target) ? target : safeCurrent;
  const maxRate = Number.isFinite(maxRatePerSec) ? Math.max(0, maxRatePerSec) : 0;
  const dt = Number.isFinite(dtSec) ? Math.max(0, dtSec) : 0;
  const diff = safeTarget - safeCurrent;
  if (diff === 0 || maxRate === 0 || dt === 0) {
    return safeCurrent === 0 ? 0 : safeCurrent;
  }
  const maxStep = maxRate * dt;
  const value =
    Math.abs(diff) <= maxStep ? safeTarget : safeCurrent + Math.sign(diff) * maxStep;
  return value === 0 ? 0 : value;
}

/** Экспоненциальное ведение угла возвышения с клампом в limits (без wrap через ±180°). */
export function smoothElevationExpDeg(
  currentDeg: number,
  targetDeg: number,
  ratePerSec: number,
  dtSec: number,
  limits: ElevationLimits,
): number {
  const current = clampElevation(currentDeg, limits);
  const target = clampElevation(targetDeg, limits);
  return clampElevation(approachExp(current, target, ratePerSec, dtSec), limits);
}

function normalizeFacing(facing: number): Facing {
  return facing === -1 ? -1 : 1;
}

function safeElevation(deg: number): number {
  return Number.isFinite(deg) ? deg : AIM.defaultAngle;
}

/**
 * Единичный вектор ствола в экранных координатах (ось Y вниз):
 * P1 (facing +1) смотрит вправо-вверх, P2 (facing −1) — зеркально влево-вверх.
 */
export function barrelDirection(
  facing: Facing,
  elevationDeg: number,
): { x: number; y: number } {
  const dir = normalizeFacing(facing);
  const rad = safeElevation(elevationDeg) * DEG_TO_RAD;
  const x = dir * Math.cos(rad);
  const y = -Math.sin(rad);
  return {
    x: x === 0 ? 0 : x,
    y: y === 0 ? 0 : y,
  };
}

/** Мировой угол поворота ствола (рад) для Phaser: atan2(dir.y, dir.x). */
export function barrelWorldRotationRad(facing: Facing, elevationDeg: number): number {
  const dir = barrelDirection(facing, elevationDeg);
  const rotation = Math.atan2(dir.y, dir.x);
  return rotation === 0 ? 0 : rotation;
}

/**
 * Локальный поворот башни (рад): башня — дочерний объект наклонённого корпуса root,
 * поэтому turret.rotation = мировой угол ствола − наклон корпуса.
 * root.rotation + turretLocalRotationRad = мировой угол (Phaser может завернуть в (−π, π]).
 */
export function turretLocalRotationRad(
  facing: Facing,
  elevationDeg: number,
  hullTiltRad: number = 0,
): number {
  const tilt = Number.isFinite(hullTiltRad) ? hullTiltRad : 0;
  const local = barrelWorldRotationRad(facing, elevationDeg) - tilt;
  return local === 0 ? 0 : local;
}

/** Параметры мирового пивота башни. */
export interface TurretPivotParams {
  tankX: number;
  tankY: number;
  /** Наклон корпуса (root.rotation), рад. */
  hullTiltRad?: number;
  /** Локальное смещение башни в корпусе (turret.x / turret.y); по умолчанию (0, -TANK.turretPivotY). */
  pivotX?: number;
  pivotY?: number;
}

/** Мировая точка пивота башни с учётом наклона корпуса. */
export function computeTurretPivotPoint(params: TurretPivotParams): { x: number; y: number } {
  const tankX = Number.isFinite(params.tankX) ? params.tankX : 0;
  const tankY = Number.isFinite(params.tankY) ? params.tankY : 0;
  const tilt = Number.isFinite(params.hullTiltRad) ? (params.hullTiltRad as number) : 0;
  const localX = Number.isFinite(params.pivotX) ? (params.pivotX as number) : 0;
  const localY = Number.isFinite(params.pivotY)
    ? (params.pivotY as number)
    : -TANK.turretPivotY;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const x = tankX + cos * localX - sin * localY;
  const y = tankY + sin * localX + cos * localY;
  return { x: x === 0 ? 0 : x, y: y === 0 ? 0 : y };
}

export interface MuzzleParams extends TurretPivotParams {
  facing: Facing;
  elevationDeg: number;
}

/** Мировая точка кончика дула: пивот башни (с наклоном корпуса) + ствол по barrelDirection. */
export function computeMuzzlePoint(params: MuzzleParams): { x: number; y: number } {
  const pivot = computeTurretPivotPoint(params);
  const dir = barrelDirection(params.facing, params.elevationDeg);
  const x = pivot.x + dir.x * BARREL_LENGTH;
  const y = pivot.y + dir.y * BARREL_LENGTH;
  return { x: x === 0 ? 0 : x, y: y === 0 ? 0 : y };
}

/** Знак градуса в подписи угла для HUD (одинаков для RU/EN). */
export const ELEVATION_DEGREE_SUFFIX = '°';

/** Числовая часть подписи угла: «5», «85», «-30», «0»; без знака градуса и без -0. */
export function formatElevationValue(deg: number): string {
  const safe = Number.isFinite(deg) ? Math.round(deg) : 0;
  return `${safe === 0 ? 0 : safe}`;
}

/** Подпись угла возвышения для HUD: «-30°»..«85°», никогда не 180+e. */
export function formatElevationLabel(deg: number): string {
  return `${formatElevationValue(deg)}${ELEVATION_DEGREE_SUFFIX}`;
}
