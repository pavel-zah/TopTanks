// Чистая логика парашютных ящиков и утилит TopTanks (ГДД §7, срез 7).
// Без Phaser/DOM/таймеров/случайности — проверяется через `node --test` (см. crates.test.mjs).
// Импорты с `.ts`, чтобы Node 24 запускал модуль без сборки.

import { CRATE } from '../constants.ts';
import { hasAnyPvpCrateDrop, PVP_TUNING } from '../pvpConfig.ts';
import type { PvpCrateFilter } from '../pvpConfig.ts';
import type { TurnSide } from './turnState.ts';

/** Тип парашютного ящика: аптечка, оружие или утилита. */
export type CrateKind = 'medkit' | 'weapon' | 'utility';

/** Результат PvP-спавна: видимый тип (в т.ч. маскировка) и признак коробки-ловушки. */
export interface PvpCrateSpawn {
  kind: CrateKind;
  mimic: boolean;
}

/** Вид коробки-ловушки, если в фильтре не разрешён ни один обычный тип. */
const PVP_MIMIC_FALLBACK_KIND: CrateKind = 'medkit';

/** Временные тактические модификаторы из ящиков с утилитами. */
export type UtilityId = 'damage_x2' | 'laser_sight';

/** Награда оружейного ящика: id оружия и сколько зарядов он добавляет. */
export interface WeaponReward {
  weaponId: string;
  ammo: number;
}

/** Активная утилита игрока: действует до конца хода с номером expiresAfterTurn. */
export interface ActiveUtility {
  id: UtilityId;
  expiresAfterTurn: number;
}

/** Поля ящика, нужные чистой логике подбора и цепной детонации. */
export interface CrateTarget {
  x: number;
  y: number;
  radius: number;
  alive: boolean;
  landed: boolean;
}

/** Изменяемое состояние падающего ящика для stepFallingCrate. */
export interface FallingCrate {
  x: number;
  y: number;
  landed: boolean;
}

/** Фиксированный порядок типов для взвешенного выбора (ключи CRATE.kindWeights). */
export const CRATE_KINDS: readonly CrateKind[] = ['medkit', 'weapon', 'utility'];

/**
 * Пора ли сбрасывать новый ящик в этом ходу:
 * ходы CRATE.firstSpawnTurn + k * CRATE.spawnIntervalTurns (1, 3, 5, ...),
 * только пока активных (живых) ящиков меньше CRATE.maxActive.
 */
export function shouldSpawnCrate(turnNumber: number, activeCount: number): boolean {
  if (!Number.isFinite(turnNumber) || turnNumber <= 0) return false;
  if (!(CRATE.spawnIntervalTurns > 0)) return false;
  if (turnNumber < CRATE.firstSpawnTurn) return false;
  if (!(activeCount < CRATE.maxActive)) return false;
  return (turnNumber - CRATE.firstSpawnTurn) % CRATE.spawnIntervalTurns === 0;
}

/** Выбор типа ящика по весам CRATE.kindWeights (детерминирован при переданном random). */
export function pickCrateKind(random: () => number = Math.random): CrateKind {
  const weights = CRATE.kindWeights;
  let total = 0;
  for (const kind of CRATE_KINDS) {
    const weight = weights[kind];
    if (weight > 0) total += weight;
  }
  if (!(total > 0)) return CRATE_KINDS[0];

  const roll = clampRandom(random()) * total;
  let accumulated = 0;
  for (const kind of CRATE_KINDS) {
    const weight = weights[kind];
    if (!(weight > 0)) continue;
    accumulated += weight;
    if (roll < accumulated) return kind;
  }
  // Страховка от погрешности вычислений на самой правой границе.
  for (let i = CRATE_KINDS.length - 1; i >= 0; i -= 1) {
    const kind = CRATE_KINDS[i];
    if (weights[kind] > 0) return kind;
  }
  return CRATE_KINDS[0];
}

/** Разрешённые фильтром обычные типы в порядке CRATE_KINDS (без мутации фильтра). */
function getAllowedCrateKinds(filter: Readonly<PvpCrateFilter>): CrateKind[] {
  const allowed: CrateKind[] = [];
  for (const kind of CRATE_KINDS) {
    if (filter[kind]) allowed.push(kind);
  }
  return allowed;
}

/** Взвешенный выбор среди разрешённых типов; единственный разрешённый — без random. */
function pickAllowedCrateKind(allowed: readonly CrateKind[], random: () => number): CrateKind {
  if (allowed.length === 1) return allowed[0];
  const weights = CRATE.kindWeights;
  let total = 0;
  for (const kind of allowed) {
    const weight = weights[kind];
    if (weight > 0) total += weight;
  }
  if (!(total > 0)) return allowed[0] ?? CRATE_KINDS[0];

  const roll = clampRandom(random()) * total;
  let accumulated = 0;
  for (const kind of allowed) {
    const weight = weights[kind];
    if (!(weight > 0)) continue;
    accumulated += weight;
    if (roll < accumulated) return kind;
  }
  // Страховка от погрешности вычислений на самой правой границе.
  for (let i = allowed.length - 1; i >= 0; i -= 1) {
    const kind = allowed[i];
    if (weights[kind] > 0) return kind;
  }
  return allowed[0];
}

/**
 * PvP-спавн ящика по фильтру дропа (pvp_1_1.md §3):
 * - все флаги выключены → null (хардкор без дропа);
 * - разрешены только mimicTrap → ловушка с fallback-видом PVP_MIMIC_FALLBACK_KIND;
 * - mimicTrap включён → первый random() проверяет шанс PVP_TUNING.mimicTrapChance;
 *   при срабатывании kind маскируется под случайный разрешённый обычный тип;
 * - иначе (или mimicTrap выключен) — взвешенный выбор обычного типа по CRATE.kindWeights.
 * random() вызывается в порядке: [шанс ловушки] → [выбор/маскировка типа].
 * Фильтр не мутируется; некорректные значения random обрабатываются как в clampRandom.
 */
export function pickPvpCrateSpawn(
  filter: Readonly<PvpCrateFilter>,
  random: () => number = Math.random,
): PvpCrateSpawn | null {
  if (!hasAnyPvpCrateDrop(filter)) return null;

  const allowed = getAllowedCrateKinds(filter);
  if (allowed.length === 0) {
    return { kind: PVP_MIMIC_FALLBACK_KIND, mimic: true };
  }

  if (filter.mimicTrap && clampRandom(random()) < PVP_TUNING.mimicTrapChance) {
    return { kind: pickAllowedCrateKind(allowed, random), mimic: true };
  }
  return { kind: pickAllowedCrateKind(allowed, random), mimic: false };
}

/**
 * Сколько ящиков сбрасывает модификатор «Ливень коробок» за ход:
 * PVP_TUNING.crateRainPerTurn при любом разрешённом дропе, иначе 0.
 */
export function getPvpCrateRainCount(filter: Readonly<PvpCrateFilter>): number {
  return hasAnyPvpCrateDrop(filter) ? PVP_TUNING.crateRainPerTurn : 0;
}

/** Случайная стартовая X ящика в пределах CRATE.spawnMinX..CRATE.spawnMaxX. */
export function pickCrateSpawnX(random: () => number = Math.random): number {
  const min = CRATE.spawnMinX;
  const max = CRATE.spawnMaxX;
  if (!(max > min)) return min;
  return min + clampRandom(random()) * (max - min);
}

/** Случайная утилита из CRATE.utilityIds (детерминированно при переданном random). */
export function pickUtility(random: () => number = Math.random): UtilityId {
  const ids = CRATE.utilityIds;
  const index = pickIndex(ids.length, random);
  return ids[index];
}

/** Случайная награда из списка; пустой список — понятная ошибка конфигурации. */
export function pickWeaponReward(
  rewards: readonly WeaponReward[],
  random: () => number = Math.random,
): WeaponReward {
  if (rewards.length === 0) {
    throw new Error('pickWeaponReward(): список наград оружия пуст (CRATE.weaponRewards).');
  }
  const reward = rewards[pickIndex(rewards.length, random)];
  return { weaponId: reward.weaponId, ammo: reward.ammo };
}

/**
 * Один шаг падения ящика (мутирует переданный объект, как stepProjectile).
 * Ветер сносит по X (clamp по CRATE.minX..maxX), затем ящик опускается по Y.
 * Когда нижний край (y + CRATE.height / 2) достигает surfaceY, ящик садится
 * точно на surfaceY - CRATE.height / 2 и landed становится true.
 * После приземления и при dt <= 0 / нечисловом dt шаг ничего не меняет.
 */
export function stepFallingCrate(
  crate: FallingCrate,
  dt: number,
  wind: number,
  surfaceY: number,
): void {
  if (crate.landed || !Number.isFinite(dt) || dt <= 0) return;

  const safeWind = Number.isFinite(wind) ? wind : 0;
  crate.x = clamp(
    crate.x + safeWind * CRATE.windDriftPerWind * dt,
    CRATE.minX,
    CRATE.maxX,
  );
  crate.y += CRATE.fallSpeed * dt;

  if (crate.y + CRATE.height / 2 >= surfaceY) {
    crate.y = surfaceY - CRATE.height / 2;
    crate.landed = true;
  }
}

/** Можно ли подобрать ящик танком: ящик жив, приземлён и центр танка в pickupRadius. */
export function isCratePicked(
  crate: Pick<CrateTarget, 'x' | 'y' | 'alive' | 'landed'>,
  tankCenterX: number,
  tankCenterY: number,
): boolean {
  if (!crate.alive || !crate.landed) return false;
  return Math.hypot(crate.x - tankCenterX, crate.y - tankCenterY) <= CRATE.pickupRadius;
}

/** Первый живой ящик, в круг радиуса которого попала точка (снаряд/луч). */
export function findCrateAt<T extends CrateTarget>(
  crates: readonly T[],
  x: number,
  y: number,
): T | null {
  for (const crate of crates) {
    if (!crate.alive) continue;
    if (Math.hypot(crate.x - x, crate.y - y) <= crate.radius) {
      return crate;
    }
  }
  return null;
}

/** Живые ящики, попавшие в радиус взрыва: расстояние <= blastRadius + радиус ящика. */
export function findCratesInBlast<T extends CrateTarget>(
  crates: readonly T[],
  x: number,
  y: number,
  blastRadius: number,
): T[] {
  if (!(blastRadius > 0)) return [];
  const hit: T[] = [];
  for (const crate of crates) {
    if (!crate.alive) continue;
    if (Math.hypot(crate.x - x, crate.y - y) <= blastRadius + crate.radius) {
      hit.push(crate);
    }
  }
  return hit;
}

/**
 * Порядок цепного подрыва ящиков (обход в ширину, каждый ящик ровно один раз).
 * Первый взрыв — в точке (x, y) с радиусом blastRadius; каждый задетый ящик
 * взрывается со своим crateBlastRadius и задевает соседей. Мёртвые пропускаются,
 * входной массив и объекты не мутируются.
 */
export function collectCrateChain<T extends CrateTarget>(
  crates: readonly T[],
  x: number,
  y: number,
  blastRadius: number,
  crateBlastRadius: number,
): T[] {
  const order: T[] = [];
  const visited = new Set<T>();
  const queue = findCratesInBlast(crates, x, y, blastRadius);
  let index = 0;

  while (index < queue.length) {
    const crate = queue[index];
    index += 1;
    if (visited.has(crate)) continue;

    visited.add(crate);
    order.push(crate);

    const neighbors = findCratesInBlast(crates, crate.x, crate.y, crateBlastRadius);
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        queue.push(neighbor);
      }
    }
  }

  return order;
}

/**
 * Лечение аптечкой: HP после подбора. Не выше maxHp, не ниже 0;
 * нулевой/отрицательный/нечисловой heal не лечит (и не вредит).
 */
export function applyMedkit(hp: number, maxHp: number, heal: number): number {
  const base = Number.isFinite(hp) ? Math.max(0, hp) : 0;
  const amount = Number.isFinite(heal) && heal > 0 ? heal : 0;
  const limit = Number.isFinite(maxHp) ? Math.max(0, maxHp) : 0;
  return Math.min(limit, base + amount);
}

/**
 * Номер хода, в конце которого истекает утилита, подобранная на ходу turnNumber.
 * В свой ход владельца — до конца следующего его хода (turnNumber + 2),
 * в ход противника — до конца ближайшего хода владельца (turnNumber + 1).
 */
export function getUtilityExpiry(
  turnNumber: number,
  activeSide: TurnSide,
  owner: TurnSide,
): number {
  return activeSide === owner ? turnNumber + 2 : turnNumber + 1;
}

/** Добавляет утилиту или продлевает её срок до максимума; возвращает новый массив. */
export function addUtility(
  utilities: readonly ActiveUtility[],
  id: UtilityId,
  expiresAfterTurn: number,
): ActiveUtility[] {
  let maxExpiry = expiresAfterTurn;
  let found = false;
  for (const utility of utilities) {
    if (utility.id !== id) continue;
    found = true;
    if (utility.expiresAfterTurn > maxExpiry) maxExpiry = utility.expiresAfterTurn;
  }

  if (!found) {
    return [...utilities.map((utility) => ({ ...utility })), { id, expiresAfterTurn }];
  }

  const next: ActiveUtility[] = [];
  let replaced = false;
  for (const utility of utilities) {
    if (utility.id === id) {
      if (!replaced) {
        next.push({ id, expiresAfterTurn: maxExpiry });
        replaced = true;
      }
      continue;
    }
    next.push({ ...utility });
  }
  return next;
}

/** Активна ли утилита id на ходу turnNumber (ход не позже срока истечения). */
export function isUtilityActive(
  utilities: readonly ActiveUtility[],
  id: UtilityId,
  turnNumber: number,
): boolean {
  return utilities.some(
    (utility) => utility.id === id && turnNumber <= utility.expiresAfterTurn,
  );
}

/** Убирает истёкшие утилиты (expiresAfterTurn <= turnNumber); возвращает новый массив. */
export function expireUtilities(
  utilities: readonly ActiveUtility[],
  turnNumber: number,
): ActiveUtility[] {
  const next: ActiveUtility[] = [];
  for (const utility of utilities) {
    if (utility.expiresAfterTurn > turnNumber) {
      next.push({ ...utility });
    }
  }
  return next;
}

/** Множитель урона игрока: ×2 при активной damage_x2, иначе 1. */
export function getUtilityDamageMultiplier(
  utilities: readonly ActiveUtility[],
  turnNumber: number,
): number {
  if (isUtilityActive(utilities, 'damage_x2', turnNumber)) {
    return CRATE.utilities.damageX2Multiplier;
  }
  return 1;
}

/** Индекс элемента по random() в [0, 1) с защитой от 1/NaN/отрицательных значений. */
function pickIndex(length: number, random: () => number): number {
  if (length <= 0) return 0;
  const index = Math.floor(clampRandom(random()) * length);
  return Math.min(length - 1, Math.max(0, index));
}

/** Приводит результат random() к [0, 1), защищаясь от 1/NaN/отрицательных значений. */
function clampRandom(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), 1 - Number.EPSILON);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
