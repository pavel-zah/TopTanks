// Чистая логика виртуальных стиков (Спринт 2): мёртвая зона, ограничение хода ручки,
// горизонталь движения, вектор прицела → угол/сила и обратное отображение прицела на ручку.
// Без Phaser/DOM — проверяется через `node --test` (virtualSticks.test.mjs).

/** Смещение ручки от центра базы, ограниченное радиусом хода (CSS px). */
export interface StickOffset {
  dx: number;
  dy: number;
  /** Сырая длина смещения как доля радиуса хода (0..1, до мёртвой зоны). */
  rawMagnitude: number;
}

/** Состояние стика после мёртвой зоны: нормализованный вектор и магнитуда 0..1. */
export interface StickState {
  active: boolean;
  x: number;
  y: number;
  magnitude: number;
}

/** Параметры отображения стика на прицел. */
export interface AimStickOptions {
  maxRadius: number;
  deadZone: number;
  minAngle: number;
  maxAngle: number;
  minPower: number;
  maxPower: number;
  /** Направление взгляда танка: +1 — вправо (P1), −1 — влево (P2, зеркально). */
  facing?: 1 | -1;
}

/** Результат отклонения правого стика: угол (градусы) и сила прицела. */
export interface AimStickState {
  angle: number;
  power: number;
  magnitude: number;
  x: number;
  y: number;
}

export type MoveDirection = -1 | 0 | 1;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function finiteOr(value: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Ограничивает смещение указателя от центра базы радиусом хода ручки. */
export function clampStickOffset(dx: number, dy: number, maxRadius: number): StickOffset {
  const radius = finiteOr(maxRadius, 0);
  const sx = finiteOr(dx, 0);
  const sy = finiteOr(dy, 0);
  if (radius <= 0) return { dx: 0, dy: 0, rawMagnitude: 0 };
  const distance = Math.hypot(sx, sy);
  if (distance <= 0) return { dx: 0, dy: 0, rawMagnitude: 0 };
  const clampedDistance = Math.min(distance, radius);
  const scale = clampedDistance / distance;
  return {
    dx: sx * scale,
    dy: sy * scale,
    rawMagnitude: clampedDistance / radius,
  };
}

/**
 * Мёртвая зона: внутри радиуса deadZone (доля хода) стик нейтрален; снаружи
 * магнитуда плавно растёт от 0 до 1, направление сохраняется.
 */
export function evaluateStick(
  dx: number,
  dy: number,
  maxRadius: number,
  deadZone: number,
): StickState {
  const raw = clampStickOffset(dx, dy, maxRadius);
  const radius = finiteOr(maxRadius, 0);
  const dz = clamp(finiteOr(deadZone, 0), 0, 0.95);
  if (radius <= 0 || raw.rawMagnitude <= 0 || raw.rawMagnitude <= dz) {
    return { active: false, x: 0, y: 0, magnitude: 0 };
  }
  const magnitude = clamp((raw.rawMagnitude - dz) / (1 - dz), 0, 1);
  const unitX = raw.dx / (raw.rawMagnitude * radius);
  const unitY = raw.dy / (raw.rawMagnitude * radius);
  return {
    active: true,
    x: unitX * magnitude,
    y: unitY * magnitude,
    magnitude,
  };
}

/**
 * Горизонталь левого стика → направление движения танка.
 * normalizedX — горизонтальное смещение как доля радиуса хода (-1..1).
 */
export function stickMoveDirection(
  normalizedX: number,
  deadZone: number = 0,
): MoveDirection {
  const x = clamp(finiteOr(normalizedX, 0), -1, 1);
  const dz = clamp(finiteOr(deadZone, 0), 0, 0.95);
  if (x < -dz) return -1;
  if (x > dz) return 1;
  return 0;
}

/**
 * Вектор правого стика → прицел: направление отклонения даёт угол возвышения (в пределах
 * minAngle..maxAngle, в т.ч. отрицательный minAngle для хитскана), длина — силу
 * minPower..maxPower. Для facing −1 (P2) горизонталь зеркалируется. Внутри мёртвой зоны
 * возвращается null (прицел не меняется).
 */
export function aimFromStick(
  dx: number,
  dy: number,
  options: AimStickOptions,
): AimStickState | null {
  const state = evaluateStick(dx, dy, options.maxRadius, options.deadZone);
  if (!state.active) return null;

  const angleA = finiteOr(options.minAngle, 0);
  const angleB = finiteOr(options.maxAngle, 180);
  const minAngle = Math.min(angleA, angleB);
  const maxAngle = Math.max(angleA, angleB);
  // Экранный Y растёт вниз, поэтому для математического угла вверх берём -dy.
  // Для P2 управление зеркалируется по facing: «к врагу» (влево) поднимает ствол.
  // Нормализуем -0, чтобы толчок ровно влево давал +180°, а не -180°.
  const facing = options.facing === -1 ? -1 : 1;
  const rawDx = finiteOr(dx, 0);
  const rawDy = finiteOr(dy, 0);
  const localDx = rawDx === 0 ? 0 : facing * rawDx;
  const up = rawDy === 0 ? 0 : -rawDy;
  const rawAngle = (Math.atan2(up, localDx) * 180) / Math.PI;
  const angle = clamp(rawAngle, minAngle, maxAngle);

  const powerA = finiteOr(options.minPower, 0);
  const powerB = finiteOr(options.maxPower, 100);
  const minPower = Math.min(powerA, powerB);
  const maxPower = Math.max(powerA, powerB);
  const power = clamp(
    Math.round(minPower + (maxPower - minPower) * state.magnitude),
    minPower,
    maxPower,
  );

  return {
    angle,
    power,
    magnitude: state.magnitude,
    x: state.x,
    y: state.y,
  };
}

/**
 * Обратное отображение прицела на ручку: где должна стоять ручка правого стика,
 * чтобы её смещение соответствовало текущим углу и силе (в т.ч. после клавиатуры).
 */
export function stickOffsetFromAim(
  angleDeg: number,
  power: number,
  options: AimStickOptions,
): { dx: number; dy: number } {
  const angleA = finiteOr(options.minAngle, 0);
  const angleB = finiteOr(options.maxAngle, 180);
  const minAngle = Math.min(angleA, angleB);
  const maxAngle = Math.max(angleA, angleB);
  const angle = clamp(finiteOr(angleDeg, minAngle), minAngle, maxAngle);

  const powerA = finiteOr(options.minPower, 0);
  const powerB = finiteOr(options.maxPower, 100);
  const minPower = Math.min(powerA, powerB);
  const maxPower = Math.max(powerA, powerB);
  const span = maxPower - minPower;
  const ratio =
    span > 0 ? clamp((finiteOr(power, minPower) - minPower) / span, 0, 1) : 0;

  const facing = options.facing === -1 ? -1 : 1;
  const radius = Math.max(0, finiteOr(options.maxRadius, 0));
  if (radius <= 0) return { dx: 0, dy: 0 };
  const dz = clamp(finiteOr(options.deadZone, 0), 0, 0.95);
  const magnitude = dz + ratio * (1 - dz);
  const radians = (angle * Math.PI) / 180;
  const dx = facing * Math.cos(radians) * magnitude * radius;
  const dy = -Math.sin(radians) * magnitude * radius;
  return {
    dx: dx === 0 ? 0 : dx,
    dy: dy === 0 ? 0 : dy,
  };
}

/** Попадает ли точка (CSS px) в круглую зону стика. */
export function isPointInStickZone(
  x: number,
  y: number,
  centerX: number,
  centerY: number,
  radius: number,
): boolean {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(centerX) ||
    !Number.isFinite(centerY)
  ) {
    return false;
  }
  const safeRadius = Number.isFinite(radius) && radius > 0 ? radius : 0;
  return Math.hypot(x - centerX, y - centerY) <= safeRadius;
}
