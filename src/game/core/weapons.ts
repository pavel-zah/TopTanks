// Чистая логика оружия TopTanks: боезапас, Turn Delay, урон и разброс лучей.
// Без Phaser/DOM/таймеров — проверяется через `node --test` (см. weapons.test.mjs).
// Импорты с `.ts`, чтобы Node 24 запускал модуль без сборки.

import type { WeaponConfig } from '../configs/types.ts';

/**
 * Минимальный профиль взрыва для расчёта урона: подходит и WeaponConfig,
 * и профиль бочки из constants.ts (без фиктивных полей оружия).
 */
export interface ExplosionProfile {
  damage: number;
  blastRadius: number;
  splashMaxDamage: number;
  splashMinDamage: number;
  craterRadius: number;
  knockbackForce: number;
}

/** Начальный боезапас по id оружия из WeaponConfig.ammo (-1 — бесконечный). */
export function createWeaponAmmo(
  weapons: readonly WeaponConfig[],
): Record<string, number> {
  const ammo: Record<string, number> = {};
  for (const weapon of weapons) {
    ammo[weapon.id] = weapon.ammo;
  }
  return ammo;
}

/**
 * Номер хода стороны (1-based) по общему номеру хода TurnStateMachine:
 * ход 1 (игрок) → 1, ход 2 (враг) → 1, ход 3 → 2, ход 4 → 2 ...
 */
export function getOwnTurnNumber(turnNumber: number): number {
  return Math.ceil(turnNumber / 2);
}

/** Оружие открыто по ходам: turnDelay 0 — доступно с первого хода стороны. */
export function isWeaponUnlocked(weapon: WeaponConfig, ownTurn: number): boolean {
  return ownTurn >= weapon.turnDelay;
}

/** Можно ли применить оружие: открыто по ходам и есть заряд (или запас бесконечный). */
export function canUseWeapon(
  weapon: WeaponConfig,
  ammoByWeapon: Readonly<Record<string, number>>,
  ownTurn: number,
): boolean {
  if (!isWeaponUnlocked(weapon, ownTurn)) return false;
  const remaining = ammoByWeapon[weapon.id] ?? 0;
  return remaining === -1 || remaining > 0;
}

/**
 * Списывает один заряд за атаку (не за каждый снаряд) и возвращает остаток.
 * Бесконечный запас (-1) не меняется; конечный уменьшается на 1, но не ниже 0.
 */
export function consumeWeaponAmmo(
  weapon: WeaponConfig,
  ammoByWeapon: Record<string, number>,
): number {
  if (weapon.ammo === -1) return -1;
  const current = ammoByWeapon[weapon.id] ?? 0;
  if (current === -1) return -1;
  const next = Math.max(0, current - 1);
  ammoByWeapon[weapon.id] = next;
  return next;
}

/** Прямое попадание: базовый урон оружия или бочки. */
export function getDirectDamage(weapon: Pick<ExplosionProfile, 'damage'>): number {
  return weapon.damage;
}

/**
 * Сплэш-урон на расстоянии distance от эпицентра:
 * линейно от splashMaxDamage (центр) до splashMinDamage (граница blastRadius),
 * округление Math.round; вне радиуса — 0.
 */
export function computeSplashDamage(
  weapon: Pick<ExplosionProfile, 'blastRadius' | 'splashMaxDamage' | 'splashMinDamage'>,
  distance: number,
): number {
  if (weapon.blastRadius <= 0) return 0;
  if (distance > weapon.blastRadius) return 0;
  const ratio = Math.max(0, distance) / weapon.blastRadius;
  const damage =
    weapon.splashMaxDamage +
    (weapon.splashMinDamage - weapon.splashMaxDamage) * ratio;
  return Math.round(damage);
}

/**
 * Углы лучей хитскана: count лучей равномерно распределены по разбросу spreadDeg
 * симметрично вокруг baseAngle (count 1 → [baseAngle]).
 */
export function getSpreadAngles(
  baseAngle: number,
  count: number,
  spreadDeg: number,
): number[] {
  if (count <= 1) return [baseAngle];
  const step = spreadDeg / (count - 1);
  const start = baseAngle - spreadDeg / 2;
  const angles: number[] = [];
  for (let i = 0; i < count; i += 1) {
    angles.push(start + step * i);
  }
  return angles;
}
