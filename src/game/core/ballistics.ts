// Чистая баллистика TopTanks: шаг полёта, ветер, запуск, рикошет и генерация ветра.
// Без Phaser/DOM и без создания объектов в шаге — проверяется через `node --test`
// (см. ballistics.test.mjs). Импорты с `.ts`, чтобы Node 24 запускал модуль без сборки.

import { AIM, PROJECTILE, WIND } from '../constants.ts';
import { barrelDirection, sideFacing } from './tankAim.ts';
import type { TurnSide } from './turnState.ts';

/** Изменяемое состояние снаряда: шаг симуляции мутирует его без новых объектов. */
export interface ProjectileMotion {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Внешние силы шага: гравитация по Y и ускорение ветра по X (px/s²). */
export interface ProjectileModifiers {
  gravity: number;
  windAcceleration: number;
}

/** Ускорение снаряда по X от ветра: 0, если оружие не подвержено ветру. */
export function windAcceleration(wind: number, affectedByWind: boolean): number {
  if (!affectedByWind) return 0;
  return wind * WIND.accelPerUnit;
}

/**
 * Начальная скорость снаряда из угла возвышения и силы (прежняя формула ДЗ1).
 * Направление берётся из общей геометрии ствола: игрок стреляет вправо-вверх,
 * враг — зеркально влево-вверх.
 */
export function computeLaunchVelocity(
  side: TurnSide,
  angleDeg: number,
  power: number,
): { vx: number; vy: number } {
  const speed =
    PROJECTILE.minSpeed +
    (power / AIM.maxPower) * (PROJECTILE.maxSpeed - PROJECTILE.minSpeed);
  const dir = barrelDirection(sideFacing(side), angleDeg);
  return {
    vx: dir.x * speed,
    vy: dir.y * speed,
  };
}

/**
 * Один шаг интегрирования снаряда (метод Эйлера, как в ДЗ1).
 * Порядок: сначала скорость (ветер по X и гравитация по Y), затем координаты.
 * При windAcceleration === 0 шаг совпадает с прежним: vy += g*dt; x += vx*dt; y += vy*dt.
 */
export function stepProjectile(
  motion: ProjectileMotion,
  dt: number,
  modifiers: ProjectileModifiers,
): void {
  if (modifiers.windAcceleration !== 0) {
    motion.vx += modifiers.windAcceleration * dt;
  }
  motion.vy += modifiers.gravity * dt;
  motion.x += motion.vx * dt;
  motion.y += motion.vy * dt;
}

/**
 * Отражение скорости от горизонтальной поверхности (для будущей гранаты).
 * Нормальная скорость (vy) меняет знак и умножается на restitution;
 * касательная (vx) тоже затухает на restitution — трение о поверхность.
 * Возвращает новый объект; в бою рикошет пока не используется.
 */
export function reflectVelocity(
  vx: number,
  vy: number,
  restitution: number,
): { vx: number; vy: number } {
  const nextVx = vx * restitution;
  const nextVy = vy * restitution;
  return {
    vx: nextVx === 0 ? 0 : nextVx,
    vy: nextVy === 0 ? 0 : -nextVy,
  };
}

/**
 * Генерация силы ветра на ход: целое в [WIND.min, WIND.max].
 * - не повторяет previousWind (если тот задан и попадает в диапазон);
 * - у левого/правого края карты выпавший ветер «наружу» с шансом
 *   WIND.edgeCenterBiasChance заменяется ветром в сторону центра;
 * - детерминирована при переданном random; использует только random(), без циклов.
 */
export function generateWind(
  previousWind: number | null,
  activeX: number,
  width: number,
  random: () => number = Math.random,
): number {
  const min = WIND.min;
  const max = WIND.max;
  if (min >= max) return min;

  const nearLeft = activeX <= WIND.edgeMargin;
  const nearRight = !nearLeft && activeX >= width - WIND.edgeMargin;

  let rangeMin: number = min;
  let rangeMax: number = max;
  let wind = randomIntInRange(min, max, random);

  const blowsOutward = (nearLeft && wind < 0) || (nearRight && wind > 0);
  if (blowsOutward && random() < WIND.edgeCenterBiasChance) {
    if (nearLeft) {
      rangeMin = 1; // слева ветер к центру дует вправо (> 0)
    } else {
      rangeMax = -1; // справа ветер к центру дует влево (< 0)
    }
    wind = randomIntInRange(rangeMin, rangeMax, random);
  }

  if (wind === previousWind) {
    wind = randomIntInRangeExcept(rangeMin, rangeMax, previousWind, random);
  }
  return wind;
}

/** Целое в [min, max] по одному вызову random (без циклов). */
function randomIntInRange(min: number, max: number, random: () => number): number {
  if (min > max) return min;
  const span = max - min + 1;
  const offset = Math.floor(clampRandom(random()) * span);
  return Math.min(max, Math.max(min, min + offset));
}

/** Целое в [min, max], но не равное excluded (если excluded попадает в диапазон). */
function randomIntInRangeExcept(
  min: number,
  max: number,
  excluded: number,
  random: () => number,
): number {
  if (excluded < min || excluded > max) {
    return randomIntInRange(min, max, random);
  }
  const count = max - min; // на одно значение меньше, чем во всём диапазоне
  if (count <= 0) return min;
  const offset = Math.floor(clampRandom(random()) * count);
  const value = min + Math.min(offset, count - 1);
  return value >= excluded ? value + 1 : value;
}

/** Приводит результат random() к [0, 1), защищаясь от 1/NaN/отрицательных значений. */
function clampRandom(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), 1 - Number.EPSILON);
}
