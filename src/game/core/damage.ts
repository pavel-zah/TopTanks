// Чистая логика урона и физики TopTanks: отбрасывание, урон от падения,
// ring-out в кислоте и цепочка бочек. Без Phaser/DOM/таймеров/случайности —
// проверяется через `node --test` (см. damage.test.mjs).
// Импорты с `.ts`, чтобы Node 24 запускал модуль без сборки.

import { FALL_DAMAGE, KNOCKBACK } from '../constants.ts';

/** Импульс отбрасывания танка взрывом (px/s); vy < 0 — вверх в экранных координатах. */
export interface KnockbackVelocity {
  vx: number;
  vy: number;
}

/** Лимиты импульса и накопления в воздухе для выбранного калибра/режима. */
export interface KnockbackLimits {
  readonly maxVx: number;
  readonly maxUpSpeed: number;
  readonly maxSpeed: number;
  readonly airMaxVx: number;
  readonly airMaxUpSpeed: number;
  readonly airMaxSpeed: number;
}

/** Общие поля бочки, нужные чистой логике цепочной детонации. */
export interface BarrelTarget {
  x: number;
  y: number;
  radius: number;
  alive: boolean;
}

/**
 * Лимиты отбрасывания: калибр определяется базовой силой (до PvP-множителя),
 * флаг superKnockback выбирает отдельный повышенный, но безопасный пресет.
 */
export function getKnockbackLimits(
  force: number,
  superKnockback: boolean = false,
): KnockbackLimits {
  if (superKnockback) return KNOCKBACK.limits.super;
  if (!(force > 0)) return KNOCKBACK.limits.light;
  if (force >= KNOCKBACK.tierThresholds.heavyAtForce) return KNOCKBACK.limits.heavy;
  if (force >= KNOCKBACK.tierThresholds.mediumAtForce) return KNOCKBACK.limits.medium;
  return KNOCKBACK.limits.light;
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function clampFinite(value: number, min: number, max: number): number {
  return Math.min(Math.max(finiteOrZero(value), min), max);
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/**
 * Импульс отбрасывания от эпицентра взрыва (ГДД §3.2).
 *
 * Правила:
 * - нулевой/отрицательный/нечисловой импульс, нулевой радиус или расстояние > blastRadius → {0, 0};
 * - направление по X — от эпицентра к танку; при нулевом расстоянии — строго вверх;
 * - линейное затухание силы от эффективной дистанции до границы радиуса;
 *   эффективная дистанция не меньше minSafeDistance (с ограничением долей радиуса для малых
 *   взрывов), чтобы попадание вплотную/в нижнюю кромку не складывало радиальный импульс с подбросом;
 * - вертикальный подброс вверх: (KNOCKBACK.minLift + knockbackForce * KNOCKBACK.liftForceScale)
 *   с тем же затуханием (combat_juice.md §3.1);
 * - раздельные лимиты по X и подъёму (вниз не режем) и общий лимит модуля скорости.
 */
export function computeKnockbackVelocity(
  explosionX: number,
  explosionY: number,
  targetX: number,
  targetY: number,
  knockbackForce: number,
  blastRadius: number,
  limits: KnockbackLimits = getKnockbackLimits(knockbackForce, false),
): KnockbackVelocity {
  if (
    !(knockbackForce > 0) ||
    !Number.isFinite(knockbackForce) ||
    !(blastRadius > 0) ||
    !Number.isFinite(blastRadius)
  ) {
    return { vx: 0, vy: 0 };
  }

  const dx = targetX - explosionX;
  const dy = targetY - explosionY;
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || distance > blastRadius) {
    return { vx: 0, vy: 0 };
  }

  const safeDistance = Math.min(
    KNOCKBACK.minSafeDistance,
    blastRadius * KNOCKBACK.minSafeDistanceRadiusRatio,
  );
  const effectiveDistance = Math.max(distance, safeDistance);
  const falloff = Math.max(0, 1 - effectiveDistance / blastRadius);
  const radialSpeed = knockbackForce * KNOCKBACK.velocityScale * falloff;
  const dirX = distance > 0 ? dx / distance : 0;
  const dirY = distance > 0 ? dy / distance : -1;
  const lift = (KNOCKBACK.minLift + knockbackForce * KNOCKBACK.liftForceScale) * falloff;
  let vx = dirX * radialSpeed;
  // В экранных координатах вверх — отрицательный Y, поэтому подброс вычитаем.
  let vy = dirY * radialSpeed - lift;

  vx = clampFinite(vx, -limits.maxVx, limits.maxVx);
  if (vy < -limits.maxUpSpeed) vy = -limits.maxUpSpeed;

  const magnitude = Math.hypot(vx, vy);
  if (magnitude > limits.maxSpeed && magnitude > 0) {
    const scale = limits.maxSpeed / magnitude;
    vx *= scale;
    vy *= scale;
  }

  return { vx: normalizeZero(vx), vy: normalizeZero(vy) };
}

/**
 * Суммирует текущую скорость танка с новым импульсом в воздухе и применяет
 * air-лимиты: по X, по подъёмной скорости (vy < 0) и по общему модулю только
 * для горизонтали/подъёма. Падение вниз (vy > 0) не тормозится.
 *
 * Смешанная цепочка: если уже набранная скорость была получена от более сильного
 * калибра, новый слабый импульс не должен снижать её только из-за своего более
 * строгого air-лимита. Поэтому эффективные потолки берутся не ниже текущей скорости;
 * встречный импульс по-прежнему может естественно гасить скорость.
 */
export function accumulateKnockbackVelocity(
  current: KnockbackVelocity,
  impulse: KnockbackVelocity,
  limits: KnockbackLimits,
): KnockbackVelocity {
  const currentVx = finiteOrZero(current.vx);
  const currentVy = finiteOrZero(current.vy);
  const currentUp = Math.max(0, -currentVy);
  const maxVxCap = Math.max(limits.airMaxVx, Math.abs(currentVx));
  const maxUpCap = Math.max(limits.airMaxUpSpeed, currentUp);
  const maxSpeedCap = Math.max(
    limits.airMaxSpeed,
    Math.hypot(currentVx, currentUp),
  );

  let vx = clampFinite(
    currentVx + finiteOrZero(impulse.vx),
    -maxVxCap,
    maxVxCap,
  );
  let vy = currentVy + finiteOrZero(impulse.vy);
  if (!Number.isFinite(vy)) vy = 0;
  if (vy < -maxUpCap) vy = -maxUpCap;

  const upwardMagnitude = Math.hypot(vx, Math.min(vy, 0));
  if (upwardMagnitude > maxSpeedCap && upwardMagnitude > 0) {
    const scale = maxSpeedCap / upwardMagnitude;
    vx *= scale;
    if (vy < 0) vy *= scale;
  }

  return { vx: normalizeZero(vx), vy: normalizeZero(vy) };
}

/**
 * Урон от падения (HP, целое ≥ 0).
 * До порога FALL_DAMAGE.minDistance включительно — 0; выше — пропорционально пути,
 * но не меньше minDamage и не больше maxDamage. Отрицательные/NaN/0 → 0.
 */
export function computeFallDamage(fallDistance: number): number {
  if (!(fallDistance > FALL_DAMAGE.minDistance)) return 0;
  const raw = Math.round(fallDistance * FALL_DAMAGE.damagePerPixel);
  const clamped = Math.min(FALL_DAMAGE.maxDamage, Math.max(FALL_DAMAGE.minDamage, raw));
  return Math.max(0, Math.round(clamped));
}

/** Мгновенная гибель при падении в кислоту: y на уровне acidTopY или ниже. */
export function isRingOut(y: number, acidTopY: number): boolean {
  return y >= acidTopY;
}

/**
 * Живые бочки, попавшие в радиус взрыва: расстояние между центрами
 * не больше blastRadius + радиус бочки (бочка касается взрыва краем).
 */
export function findBarrelsInBlast<T extends BarrelTarget>(
  barrels: readonly T[],
  x: number,
  y: number,
  blastRadius: number,
): T[] {
  if (!(blastRadius > 0)) return [];
  const hit: T[] = [];
  for (const barrel of barrels) {
    if (!barrel.alive) continue;
    const distance = Math.hypot(barrel.x - x, barrel.y - y);
    if (distance <= blastRadius + barrel.radius) {
      hit.push(barrel);
    }
  }
  return hit;
}

/**
 * Порядок цепной детонации бочек (обход в ширину, каждая бочка один раз).
 * Первый взрыв — в точке (x, y) с радиусом blastRadius; каждая задетая бочка
 * детонирует со своим радиусом chainBlastRadius и задевает соседей.
 * Уже мёртвые бочки пропускаются; входные объекты не мутируются.
 */
export function collectBarrelChain<T extends BarrelTarget>(
  barrels: readonly T[],
  x: number,
  y: number,
  blastRadius: number,
  chainBlastRadius: number,
): T[] {
  const order: T[] = [];
  const visited = new Set<T>();
  const queue = findBarrelsInBlast(barrels, x, y, blastRadius);
  let index = 0;

  while (index < queue.length) {
    const barrel = queue[index];
    index += 1;
    if (visited.has(barrel)) continue;

    visited.add(barrel);
    order.push(barrel);

    const neighbors = findBarrelsInBlast(
      barrels,
      barrel.x,
      barrel.y,
      chainBlastRadius,
    );
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        queue.push(neighbor);
      }
    }
  }

  return order;
}
