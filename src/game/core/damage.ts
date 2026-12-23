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

/** Общие поля бочки, нужные чистой логике цепочной детонации. */
export interface BarrelTarget {
  x: number;
  y: number;
  radius: number;
  alive: boolean;
}

/**
 * Импульс отбрасывания от эпицентра взрыва (ГДД §3.2).
 *
 * Правила:
 * - нулевой/отрицательный импульс, нулевой радиус или расстояние > blastRadius → {0, 0};
 * - направление по X — от эпицентра к танку; при нулевом расстоянии — строго вверх;
 * - линейное затухание силы от центра (1) к границе радиуса (0);
 * - вертикальный подброс вверх: (KNOCKBACK.minLift + knockbackForce * KNOCKBACK.liftForceScale)
 *   с тем же линейным затуханием (combat_juice.md §3.1);
 * - итоговая скорость ограничена KNOCKBACK.maxSpeed.
 */
export function computeKnockbackVelocity(
  explosionX: number,
  explosionY: number,
  targetX: number,
  targetY: number,
  knockbackForce: number,
  blastRadius: number,
): KnockbackVelocity {
  if (!(knockbackForce > 0) || !(blastRadius > 0)) {
    return { vx: 0, vy: 0 };
  }

  const dx = targetX - explosionX;
  const dy = targetY - explosionY;
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || distance > blastRadius) {
    return { vx: 0, vy: 0 };
  }

  const falloff = 1 - distance / blastRadius;
  const radialSpeed = knockbackForce * KNOCKBACK.velocityScale * falloff;
  const dirX = distance > 0 ? dx / distance : 0;
  const dirY = distance > 0 ? dy / distance : -1;
  const lift = (KNOCKBACK.minLift + knockbackForce * KNOCKBACK.liftForceScale) * falloff;
  let vx = dirX * radialSpeed;
  // В экранных координатах вверх — отрицательный Y, поэтому подброс вычитаем.
  let vy = dirY * radialSpeed - lift;

  const magnitude = Math.hypot(vx, vy);
  if (magnitude > KNOCKBACK.maxSpeed && magnitude > 0) {
    const scale = KNOCKBACK.maxSpeed / magnitude;
    vx *= scale;
    vy *= scale;
  }

  return { vx: vx === 0 ? 0 : vx, vy: vy === 0 ? 0 : vy };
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
