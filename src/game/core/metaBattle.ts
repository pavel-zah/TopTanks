// Чистая математика боевых модификаторов мета-режима (S5): щит, крит,
// супер-заряд, авто-ремонт, ветер, смещение ящика и боевая телеметрия.
// Без Phaser/DOM/таймеров — проверяется через `node --test` (см. metaBattle.test.mjs).
// Импорты с `.ts`, чтобы Node 24 запускал модуль без сборки.

import type { WeaponConfig } from '../configs/types.ts';
import type { TurnSide } from './turnState.ts';

/** Порог HP (доля от максимума), ниже которого срабатывает авто-ремонт (Ремкомплект). */
export const AUTO_REPAIR_THRESHOLD = 0.3;

/** Радиус (px) «рядом с бочкой» для пассивки Сержанта Взрыв (+10% урона). */
export const BARREL_PROXIMITY_RADIUS = 120;

/** Источник урона игрока для live-события damage_dealt. */
export type DamageSourceKind = 'grenade' | 'ricochet' | 'other';

/** Точка/цель для проверки близости к живой бочке. */
export interface BarrelProximityTarget {
  x: number;
  y: number;
  alive?: boolean;
}

/** Результат поглощения урона щитом и HP. */
export interface ShieldAbsorbResult {
  hp: number;
  shield: number;
  hpLost: number;
  shieldLost: number;
  totalLost: number;
}

/** Результат проверки/применения авто-ремонта. */
export interface AutoRepairResult {
  triggered: boolean;
  hp: number;
  healed: number;
}

/** Параметры множителей одного выстрела игрока (супер-заряд + крит). */
export interface ShotDamageMultiplierOptions {
  firstShotMultiplier: number;
  isFirstShot: boolean;
  critical: boolean;
  critMultiplier: number;
}

/**
 * Урон попадает сначала в щит, затем в HP. Ни щит, ни HP не уходят ниже нуля;
 * totalLost — фактически поглощённый урон (не больше shield + hp).
 */
export function absorbDamage(hp: number, shield: number, damage: number): ShieldAbsorbResult {
  const safeHp = Math.max(0, finiteOr(hp, 0));
  const safeShield = Math.max(0, finiteOr(shield, 0));
  const safeDamage = Math.max(0, finiteOr(damage, 0));
  const shieldLost = Math.min(safeShield, safeDamage);
  const hpDamage = safeDamage - shieldLost;
  const nextHp = Math.max(0, safeHp - hpDamage);
  const hpLost = safeHp - nextHp;
  return {
    hp: nextHp,
    shield: safeShield - shieldLost,
    hpLost,
    shieldLost,
    totalLost: shieldLost + hpLost,
  };
}

/** Округляет урон после множителя (не меньше 0); некорректный множитель → ×1. */
export function scaleDamage(baseDamage: number, multiplier: number): number {
  if (!Number.isFinite(baseDamage) || baseDamage <= 0) return 0;
  const safeMultiplier =
    Number.isFinite(multiplier) && multiplier >= 0 ? multiplier : 1;
  return Math.max(0, Math.round(baseDamage * safeMultiplier));
}

/**
 * Итоговый множитель урона выстрела игрока: супер-заряд (только первый выстрел)
 * и крит (если выпал). При выключенных модификаторах всегда 1.
 */
export function getShotDamageMultiplier(options: ShotDamageMultiplierOptions): number {
  const first =
    options.isFirstShot &&
    Number.isFinite(options.firstShotMultiplier) &&
    options.firstShotMultiplier > 0
      ? options.firstShotMultiplier
      : 1;
  const crit =
    options.critical &&
    Number.isFinite(options.critMultiplier) &&
    options.critMultiplier > 0
      ? options.critMultiplier
      : 1;
  return first * crit;
}

/**
 * Проверка шанса крита: chance <= 0 — никогда, chance >= 1 — всегда,
 * иначе random() < chance. Некорректный chance/random — без крита.
 */
export function rollCritical(
  chance: number,
  random: () => number = Math.random,
): boolean {
  if (!Number.isFinite(chance) || chance <= 0) return false;
  if (chance >= 1) return true;
  const roll = random();
  return Number.isFinite(roll) && roll < chance;
}

/**
 * Авто-ремонт (Ремкомплект): если HP строго ниже threshold * maxHp и > 0,
 * лечит round(maxHp * percent), не выше максимума. percent <= 0 отключает.
 */
export function computeAutoRepair(
  hp: number,
  maxHp: number,
  percent: number,
  threshold: number = AUTO_REPAIR_THRESHOLD,
): AutoRepairResult {
  const safeMaxHp = Math.max(0, finiteOr(maxHp, 0));
  const safeHp = clamp(finiteOr(hp, 0), 0, safeMaxHp);
  const safePercent = Math.max(0, finiteOr(percent, 0));
  const safeThreshold = Math.max(0, finiteOr(threshold, AUTO_REPAIR_THRESHOLD));
  if (safeMaxHp <= 0 || safeHp <= 0 || safePercent <= 0) {
    return { triggered: false, hp: safeHp, healed: 0 };
  }
  if (safeHp >= safeMaxHp * safeThreshold) {
    return { triggered: false, hp: safeHp, healed: 0 };
  }
  const nextHp = Math.min(safeMaxHp, safeHp + Math.round(safeMaxHp * safePercent));
  return { triggered: true, hp: nextHp, healed: nextHp - safeHp };
}

/** Множитель ветра для снаряда: playerWindFactor действует только на снаряды игрока. */
export function scaleWindForOwner(
  windAccel: number,
  owner: TurnSide,
  playerWindFactor: number,
): number {
  const base = finiteOr(windAccel, 0);
  if (owner !== 'player') return base;
  const factor =
    Number.isFinite(playerWindFactor) && playerWindFactor >= 0 ? playerWindFactor : 1;
  return base * factor;
}

/**
 * Смещает точку спавна ящика к танку игрока:
 * newX = playerX + (baseX - playerX) * factor, с клампом в [minX, maxX].
 * factor = 1 возвращает исходный baseX; некорректные значения — безопасный baseX.
 */
export function biasCrateSpawnX(
  baseX: number,
  playerX: number,
  factor: number,
  minX: number,
  maxX: number,
): number {
  const rawBase = finiteOr(baseX, 0);
  const rawMin = finiteOr(minX, rawBase);
  const rawMax = finiteOr(maxX, rawBase);
  const low = Math.min(rawMin, rawMax);
  const high = Math.max(rawMin, rawMax);
  const safeBase = clamp(rawBase, low, high);
  if (!Number.isFinite(playerX) || !Number.isFinite(factor) || factor < 0) {
    return safeBase;
  }
  const x = playerX + (safeBase - playerX) * factor;
  return clamp(x, low, high);
}

/** Есть ли живая бочка в радиусе radius от точки (включительно). */
export function isNearBarrel(
  x: number,
  y: number,
  barrels: readonly BarrelProximityTarget[],
  radius: number = BARREL_PROXIMITY_RADIUS,
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !(radius > 0)) return false;
  for (const barrel of barrels) {
    if (barrel.alive === false) continue;
    if (!Number.isFinite(barrel.x) || !Number.isFinite(barrel.y)) continue;
    if (Math.hypot(barrel.x - x, barrel.y - y) <= radius) return true;
  }
  return false;
}

/** Процент HP игрока в конце боя (целое 0..100; смерть/некорректные значения → 0). */
export function computeHpPercent(hp: number, maxHp: number): number {
  if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0 || hp <= 0) {
    return 0;
  }
  return Math.round(clamp((hp / maxHp) * 100, 0, 100));
}

/**
 * Sudden Death активируется после завершения хода suddenDeathTurn:
 * начиная со следующего хода (turnNumber > suddenDeathTurn).
 */
export function shouldActivateSuddenDeath(
  turnNumber: number,
  suddenDeathTurn: number,
): boolean {
  if (!Number.isFinite(turnNumber) || !Number.isFinite(suddenDeathTurn)) return false;
  return turnNumber > suddenDeathTurn;
}

/**
 * Источник урона для damage_dealt: граната без отскока — 'grenade',
 * граната после отскока/рикошетящее оружие — 'ricochet', остальное — 'other'.
 */
export function classifyDamageSource(
  weapon: Pick<WeaponConfig, 'category' | 'bounces'> | null,
  ricocheted: boolean,
): DamageSourceKind {
  if (!weapon) return 'other';
  if (weapon.category === 'ricochet_timer') {
    return ricocheted ? 'ricochet' : 'grenade';
  }
  if (weapon.bounces) return 'ricochet';
  return 'other';
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
