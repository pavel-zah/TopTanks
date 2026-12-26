// Чистые механики уникального оружия TopTanks (ТЗ C.2): точка падения
// авиаудара, потолок пещер, веер ракет, самонаводка, огненная зона, заморозка,
// мины, пробитие грунта и обрушение от землетрясения.
// Без Phaser/DOM/таймеров — проверяется через `node --test`
// (см. weaponMechanics.test.mjs). Импорты с `.ts`, чтобы Node 24 запускал модуль без сборки.

import { GAME, PROJECTILE, WEAPON_MECHANICS, WORLD_WIDTH } from '../constants.ts';
import type { WeaponBehavior } from '../configs/types.ts';
import type { ProjectileMotion } from './ballistics.ts';
import { computeLaunchVelocity, stepProjectile } from './ballistics.ts';
import type { TurnSide } from './turnState.ts';
import type { ExplosionProfile } from './weapons.ts';
import { getSpreadAngles } from './weapons.ts';

const DEG_TO_RAD = Math.PI / 180;

/** Минимальный интерфейс рельефа для проверки твёрдости точки. */
export interface TerrainProbe {
  isSolid(x: number, y: number): boolean;
}

/** Точка падения снаряда (результат симуляции прицела). */
export interface ImpactPoint {
  x: number;
  y: number;
  hit: boolean;
}

/** Состояние горящей зоны на земле (чистая часть, без визуала). */
export interface FireZoneState {
  x: number;
  y: number;
  radius: number;
  turnsRemaining: number;
  createdTurnNumber: number;
}

/** Один снаряд веера ракетного залпа. */
export interface SalvoLaunch {
  angleDeg: number;
  vx: number;
  vy: number;
}

/** Точка обрушения грунта при землетрясении. */
export interface QuakeCollapsePoint {
  x: number;
  radius: number;
}

/** Границы карты для пробития грунта бункер-бастером. */
export interface PierceBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Поведения, при которых бомбы падают вертикально сверху по маркеру. */
const VERTICAL_STRIKE_BEHAVIORS: ReadonlySet<WeaponBehavior> = new Set<WeaponBehavior>([
  'airstrike',
  'firestorm',
  'blizzard',
  'meteor',
  'barrage',
]);

/** Падают ли бомбы сверху вниз по выбранной области (авиаудар и т.п.). */
export function isVerticalStrikeBehavior(behavior: WeaponBehavior | undefined): boolean {
  return behavior !== undefined && VERTICAL_STRIKE_BEHAVIORS.has(behavior);
}

/**
 * Начальная скорость выстрела с учётом поведения оружия.
 * Миномёт (mortar) бросает снаряд круче и ближе: дуга выше, ветер всё так же влияет.
 */
export function getWeaponLaunchVelocity(
  side: TurnSide,
  angleDeg: number,
  power: number,
  behavior: WeaponBehavior | undefined,
): { vx: number; vy: number } {
  const base = computeLaunchVelocity(side, angleDeg, power);
  if (behavior !== 'mortar') return base;
  return {
    vx: base.vx * WEAPON_MECHANICS.mortarForwardMultiplier,
    vy: base.vy * WEAPON_MECHANICS.mortarLiftMultiplier,
  };
}

/**
 * Веер из count ракет: углы равномерно распределены вокруг прицела,
 * крайние ракеты чуть медленнее центральной (не идеальный веер).
 */
export function computeSalvoVelocities(
  side: TurnSide,
  angleDeg: number,
  power: number,
  count: number,
  spreadDeg: number = WEAPON_MECHANICS.salvoSpreadDeg,
): SalvoLaunch[] {
  const safeCount = Math.max(1, Math.floor(Number.isFinite(count) ? count : 1));
  const angles = getSpreadAngles(angleDeg, safeCount, spreadDeg);
  const centerIndex = (safeCount - 1) / 2;
  return angles.map((angle, index) => {
    const base = computeLaunchVelocity(side, angle, power);
    const speedScale = index === centerIndex ? 1 : WEAPON_MECHANICS.salvoOuterSpeedScale;
    return {
      angleDeg: angle,
      vx: base.vx * speedScale,
      vy: base.vy * speedScale,
    };
  });
}

/** Параметры симуляции прицела для поиска точки падения. */
export interface PredictImpactOptions {
  gravity?: number;
  stepSec?: number;
  maxSteps?: number;
}

/**
 * Симулирует баллистический полёт снаряда (без ветра) до рельефа и возвращает
 * точку падения. Используется для маркера авиаудара и выбора X бомб.
 */
export function predictImpact(
  startX: number,
  startY: number,
  side: TurnSide,
  angleDeg: number,
  power: number,
  terrain: TerrainProbe,
  options: PredictImpactOptions = {},
): ImpactPoint {
  const gravity = options.gravity ?? PROJECTILE.gravity;
  const stepSec = options.stepSec ?? WEAPON_MECHANICS.bombAimStepSec;
  const maxSteps = options.maxSteps ?? WEAPON_MECHANICS.bombAimMaxSteps;
  const velocity = computeLaunchVelocity(side, angleDeg, power);
  const motion: ProjectileMotion = {
    x: startX,
    y: startY,
    vx: velocity.vx,
    vy: velocity.vy,
  };
  const modifiers = { gravity, windAcceleration: 0 };

  for (let i = 0; i < maxSteps; i += 1) {
    stepProjectile(motion, stepSec, modifiers);
    if (motion.x < 0 || motion.x > WORLD_WIDTH || motion.y > GAME.height) {
      return {
        x: clamp(motion.x, 0, WORLD_WIDTH),
        y: clamp(motion.y, 0, GAME.height),
        hit: false,
      };
    }
    if (terrain.isSolid(motion.x, motion.y)) {
      return { x: motion.x, y: motion.y, hit: true };
    }
  }
  return {
    x: clamp(motion.x, 0, WORLD_WIDTH),
    y: clamp(motion.y, 0, GAME.height),
    hit: false,
  };
}

/** X точки падения для маркера/авиаудара (см. predictImpact). */
export function predictImpactX(
  startX: number,
  startY: number,
  side: TurnSide,
  angleDeg: number,
  power: number,
  terrain: TerrainProbe,
  options: PredictImpactOptions = {},
): number {
  return predictImpact(startX, startY, side, angleDeg, power, terrain, options).x;
}

/**
 * X-координаты падения count бомб вокруг targetX: равномерный шаг
 * blastRadius × bombSpreadFactor, с прижатием к краям карты.
 */
export function computeBombDropXs(
  targetX: number,
  count: number,
  blastRadius: number,
  minX: number = WEAPON_MECHANICS.bombTargetMinX,
  maxX: number = WEAPON_MECHANICS.bombTargetMaxX,
): number[] {
  const safeCount = Math.max(1, Math.floor(Number.isFinite(count) ? count : 1));
  const radius = Number.isFinite(blastRadius) && blastRadius > 0 ? blastRadius : 0;
  const spacing = radius * WEAPON_MECHANICS.bombSpreadFactor;
  const rawLow = Number.isFinite(minX) ? minX : WEAPON_MECHANICS.bombTargetMinX;
  const rawHigh = Number.isFinite(maxX) ? maxX : WEAPON_MECHANICS.bombTargetMaxX;
  const low = Math.min(rawLow, rawHigh);
  const high = Math.max(rawLow, rawHigh);
  const safeTarget = Number.isFinite(targetX) ? targetX : (low + high) / 2;
  const center = (safeCount - 1) / 2;
  const xs: number[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    xs.push(clamp(safeTarget + (i - center) * spacing, low, high));
  }
  return xs;
}

/** Безопасный X точки вертикального удара: clamp в игровые границы, нефинитные → центр. */
export function clampStrikeTargetX(x: number): number {
  const low = WEAPON_MECHANICS.bombTargetMinX;
  const high = WEAPON_MECHANICS.bombTargetMaxX;
  if (!Number.isFinite(x)) return (low + high) / 2;
  return clamp(x, low, high);
}

/** Число точек ручного вертикального удара: floor(projectilesCount), clamp 1..max. */
export function getStrikePointCount(
  weapon: { projectilesCount?: number } | null | undefined,
): number {
  const raw = weapon?.projectilesCount;
  const count = Number.isFinite(raw) ? Math.floor(raw as number) : 1;
  return clamp(count, 1, WEAPON_MECHANICS.strikeMaxTargets);
}

/**
 * Нижняя кромка потолка пещеры в колонке x: ищет сплошную твёрдую полосу
 * от самого верха карты (y = 0) вниз до startY. Нет потолка — null.
 */
export function findCeilingBottomY(
  terrain: TerrainProbe,
  x: number,
  startY: number,
  stepPx: number = WEAPON_MECHANICS.ceilingScanStep,
  gapTolerancePx: number = WEAPON_MECHANICS.ceilingGapTolerance,
): number | null {
  if (!(startY > 0) || !(stepPx > 0)) return null;
  let seenSolid = false;
  let bandBottom = -1;
  let gap = 0;

  for (let y = 0; y < startY; y += stepPx) {
    if (terrain.isSolid(x, y)) {
      seenSolid = true;
      bandBottom = y;
      gap = 0;
    } else if (seenSolid) {
      gap += stepPx;
      if (gap > gapTolerancePx) break;
    }
  }

  if (!seenSolid || bandBottom < 0) return null;
  if (bandBottom >= startY - WEAPON_MECHANICS.ceilingMinGap) return null;
  return bandBottom;
}

/**
 * Y, о который разобьётся вертикальная бомба: потолок пещеры (если есть)
 * или поверхность земли. pierceTerrain (бункер-бастер) потолок игнорирует.
 */
export function getBombImpactY(
  terrain: TerrainProbe,
  x: number,
  groundY: number,
  pierceTerrain: boolean,
): number {
  if (pierceTerrain) return groundY;
  const ceilingY = findCeilingBottomY(terrain, x, groundY);
  return ceilingY ?? groundY;
}

/** Первая твёрдая точка ниже startY (ищет грунт под потолком пещеры). */
export function findGroundBelow(
  terrain: TerrainProbe,
  x: number,
  startY: number,
  stepPx: number = WEAPON_MECHANICS.ceilingScanStep,
): number {
  if (!(stepPx > 0)) return GAME.height;
  const from = Number.isFinite(startY) ? Math.max(0, startY) : 0;
  for (let y = from + stepPx; y < GAME.height; y += stepPx) {
    if (terrain.isSolid(x, y)) return y;
  }
  return GAME.height;
}

/** Тип опоры, на которой срабатывает вертикальный удар. */
export type VerticalStrikeKind = 'ground' | 'ceiling' | 'water';

/** Результат разбора колонки для вертикальной бомбы (пещера, грунт или кислота). */
export interface VerticalStrikeY {
  ceilingY: number | null;
  groundY: number;
  impactY: number;
  kind: VerticalStrikeKind;
}

/**
 * Определяет потолок и грунт в колонке x для вертикального удара.
 * Потолок — твёрдая полоса от верхней кромки карты (y = 0) с воздухом под ней;
 * topSurfaceY — верхняя твёрдая точка колонки из surfaceYAt (может быть потолком).
 * waterlineY — кромка кислоты: сухой грунт только строго выше неё, иначе удар
 * приходится на ватерлинию (kind='water'); impactY никогда не бывает 0.
 */
export function resolveVerticalStrikeY(
  terrain: TerrainProbe,
  x: number,
  topSurfaceY: number,
  pierceTerrain: boolean,
  waterlineY: number = GAME.height,
): VerticalStrikeY {
  const minImpactY = 1;
  const safeX = Number.isFinite(x) ? clamp(x, 0, WORLD_WIDTH) : WORLD_WIDTH / 2;
  const waterline = Number.isFinite(waterlineY)
    ? clamp(waterlineY, minImpactY, GAME.height)
    : GAME.height;
  const surfaceY = Number.isFinite(topSurfaceY)
    ? clamp(topSurfaceY, 0, GAME.height)
    : GAME.height;

  const topSolid = terrain.isSolid(safeX, 0);
  let ceilingY: number | null = null;
  if (topSolid) {
    const candidate = findCeilingBottomY(terrain, safeX, GAME.height);
    if (
      candidate !== null &&
      candidate >= minImpactY &&
      candidate <= waterline - WEAPON_MECHANICS.ceilingMinOpeningPx
    ) {
      ceilingY = candidate;
    }
  }

  let dryGroundY: number | null = null;
  if (ceilingY !== null) {
    const below = findGroundBelow(terrain, safeX, ceilingY);
    if (below > ceilingY && below < waterline && below < GAME.height) {
      dryGroundY = below;
    }
  } else if (topSolid) {
    // Сплошная колонка без воздуха (потолок не выделен): верхняя кромка y=0
    // недопустима как impactY — прижимаем к минимально валидной высоте.
    if (surfaceY < waterline) {
      dryGroundY = Math.max(minImpactY, surfaceY);
    }
  } else if (surfaceY < waterline) {
    if (surfaceY >= minImpactY) {
      dryGroundY = surfaceY;
    } else {
      const below = firstSolidBelow(terrain, safeX, 0);
      if (below !== null && below > 0 && below < waterline) {
        dryGroundY = below;
      }
    }
  }

  const groundY = dryGroundY ?? waterline;
  let impactY: number;
  let kind: VerticalStrikeKind;
  if (ceilingY !== null && !pierceTerrain) {
    impactY = ceilingY;
    kind = 'ceiling';
  } else if (dryGroundY !== null) {
    impactY = dryGroundY;
    kind = 'ground';
  } else {
    impactY = waterline;
    kind = 'water';
  }
  return { ceilingY, groundY, impactY, kind };
}

/** Первая твёрдая точка строго ниже startY (с шагом 1px) или null. */
function firstSolidBelow(terrain: TerrainProbe, x: number, startY: number): number | null {
  for (let y = Math.max(0, Math.floor(startY)) + 1; y < GAME.height; y += 1) {
    if (terrain.isSolid(x, y)) return y;
  }
  return null;
}

/** Активна ли самонаводка: после задержки взлёта или уже на спуске (мимо апогея). */
export function isHomingActive(ageSec: number, vy: number): boolean {
  if (!Number.isFinite(ageSec) || !Number.isFinite(vy)) return false;
  return ageSec >= WEAPON_MECHANICS.homingActivationSec || vy >= 0;
}

/**
 * Один шаг самонаводки: плавно (не мгновенно) доворачивает вектор скорости
 * к цели, сохраняя скорость. Максимальный доворот = strength × turnRate × dt.
 */
export function stepHoming(
  motion: { x: number; y: number; vx: number; vy: number },
  targetX: number,
  targetY: number,
  strength: number,
  dt: number,
): void {
  if (!(strength > 0) || !(dt > 0)) return;
  const speed = Math.hypot(motion.vx, motion.vy);
  if (!(speed > 0)) return;
  const desired = Math.atan2(targetY - motion.y, targetX - motion.x);
  const current = Math.atan2(motion.vy, motion.vx);
  const diff = normalizeAngle(desired - current);
  const maxTurn =
    strength * (WEAPON_MECHANICS.homingTurnRateDegPerSec * DEG_TO_RAD) * dt;
  const turn = clamp(diff, -maxTurn, maxTurn);
  const nextAngle = current + turn;
  motion.vx = Math.cos(nextAngle) * speed;
  motion.vy = Math.sin(nextAngle) * speed;
}

/** Радиус горящей зоны от эффективного радиуса взрыва. */
export function computeFireZoneRadius(blastRadius: number): number {
  if (!(blastRadius > 0)) return 0;
  return Math.max(8, Math.round(blastRadius * WEAPON_MECHANICS.fireZoneRadiusFactor));
}

/** Урон огненной зоны за один тик (конец хода). */
export function computeFireZoneDamage(profile: Pick<ExplosionProfile, 'splashMaxDamage'>): number {
  const base = profile.splashMaxDamage;
  if (!(base > 0)) return 0;
  return Math.max(
    WEAPON_MECHANICS.fireZoneMinDamage,
    Math.round(base * WEAPON_MECHANICS.fireZoneDamageFactor),
  );
}

/** Попадает ли точка в круг горящей зоны. */
export function isInFireZone(
  zone: Pick<FireZoneState, 'x' | 'y' | 'radius'>,
  x: number,
  y: number,
): boolean {
  if (!(zone.radius > 0)) return false;
  return Math.hypot(x - zone.x, y - zone.y) <= zone.radius;
}

/**
 * Тик горящей зоны в конце хода endedTurnNumber:
 * в ход создания зона не горит, затем каждый завершённый ход уменьшает срок.
 */
export function tickFireZone(
  zone: FireZoneState,
  endedTurnNumber: number,
): { ticks: boolean; nextTurns: number } {
  if (endedTurnNumber <= zone.createdTurnNumber) {
    return { ticks: false, nextTurns: zone.turnsRemaining };
  }
  return {
    ticks: zone.turnsRemaining > 0,
    nextTurns: Math.max(0, zone.turnsRemaining - 1),
  };
}

/** X позиции языков пламени, равномерно распределённых по ширине зоны. */
export function getFireZoneFlameXs(centerX: number, radius: number, count: number): number[] {
  const safeCount = Math.max(1, Math.floor(Number.isFinite(count) ? count : 1));
  if (!(radius > 0)) return [clamp(centerX, 0, WORLD_WIDTH)];
  const span = radius * WEAPON_MECHANICS.fireZoneFlameSpread;
  const xs: number[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    const t = safeCount === 1 ? 0.5 : i / (safeCount - 1);
    xs.push(clamp(centerX - span + span * 2 * t, 0, WORLD_WIDTH));
  }
  return xs;
}

/** Множитель топлива на ход: замороженная сторона получает −50% топлива. */
export function getFreezeFuelMultiplier(frozenTurns: number): number {
  return frozenTurns > 0 ? WEAPON_MECHANICS.freezeFuelMultiplier : 1;
}

/** Накладывает заморозку: длительность не складывается, берётся максимум. */
export function applyFreezeTurns(currentTurns: number, addedTurns: number): number {
  const current = Number.isFinite(currentTurns) ? Math.max(0, Math.floor(currentTurns)) : 0;
  const added = Number.isFinite(addedTurns) ? Math.max(0, Math.floor(addedTurns)) : 0;
  return Math.max(current, added);
}

/** Снимает один ход заморозки (в конце хода замороженной стороны). */
export function tickFreezeTurns(turns: number): number {
  if (!Number.isFinite(turns)) return 0;
  return Math.max(0, Math.floor(turns) - 1);
}

/** Радиус срабатывания мины по радиусу её взрыва (clamp в разумных пределах). */
export function computeMineTriggerRadius(blastRadius: number): number {
  if (!(blastRadius > 0)) return WEAPON_MECHANICS.mineTriggerRadiusMin;
  const raw = Math.round(blastRadius * WEAPON_MECHANICS.mineTriggerRadiusFactor);
  return clamp(raw, WEAPON_MECHANICS.mineTriggerRadiusMin, WEAPON_MECHANICS.mineTriggerRadiusMax);
}

/** Сработала ли мина: танк (его центр) вошёл в радиус срабатывания. */
export function isMineTriggered(
  mineX: number,
  mineY: number,
  triggerRadius: number,
  tankX: number,
  tankY: number,
): boolean {
  if (!(triggerRadius > 0)) return false;
  return Math.hypot(tankX - mineX, tankY - mineY) <= triggerRadius;
}

/** Пора ли мине остановиться после отскока: лимит отскоков или малая скорость. */
export function shouldSettleMine(bouncesAfter: number, speedAfter: number): boolean {
  if (bouncesAfter >= WEAPON_MECHANICS.mineMaxBounces) return true;
  return !(speedAfter > WEAPON_MECHANICS.mineSettleSpeed);
}

/**
 * Точка взрыва бункер-бастера после входа в твёрдый рельеф: идём вдоль
 * скорости на расстояние distance, оставаясь внутри грунта (solidAt).
 * Если рельеф кончился раньше — возвращаем последнюю твёрдую точку.
 */
export function computePiercePoint(
  x: number,
  y: number,
  vx: number,
  vy: number,
  distance: number,
  solidAt?: (px: number, py: number) => boolean,
  bounds: PierceBounds = {
    minX: 0,
    maxX: WORLD_WIDTH,
    minY: 0,
    maxY: GAME.height,
  },
): { x: number; y: number } {
  const speed = Math.hypot(vx, vy);
  if (!(speed > 0) || !(distance > 0)) return { x, y };
  const dirX = vx / speed;
  const dirY = vy / speed;
  const stepPx = WEAPON_MECHANICS.pierceStepPx;
  const samples: number[] = [];
  for (let traveled = stepPx; traveled < distance - 1e-6; traveled += stepPx) {
    samples.push(traveled);
  }
  samples.push(distance);
  let lastX = x;
  let lastY = y;
  let moved = false;

  for (const traveled of samples) {
    const px = clamp(x + dirX * traveled, bounds.minX, bounds.maxX);
    const py = clamp(y + dirY * traveled, bounds.minY, bounds.maxY);
    if (solidAt && !solidAt(px, py)) break;
    lastX = px;
    lastY = py;
    moved = true;
  }
  return moved ? { x: lastX, y: lastY } : { x, y };
}

/** Множитель кратера по поведению оружия (бункер-бастер, метеор, землетрясение, лазер). */
export function getBehaviorCraterMultiplier(behavior: WeaponBehavior | undefined): number {
  switch (behavior) {
    case 'bunker_buster':
      return WEAPON_MECHANICS.bunkerCraterMultiplier;
    case 'meteor':
      return WEAPON_MECHANICS.meteorCraterMultiplier;
    case 'earthquake':
      return WEAPON_MECHANICS.earthquakeCraterMultiplier;
    case 'laser':
      return WEAPON_MECHANICS.laserCraterMultiplier;
    default:
      return 1;
  }
}

/** Копия профиля взрыва с умноженным радиусом кратера (1 — без изменений). */
export function withCraterMultiplier(
  profile: ExplosionProfile,
  multiplier: number,
): ExplosionProfile {
  const safe = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
  if (safe === 1) return profile;
  return { ...profile, craterRadius: Math.max(0, Math.round(profile.craterRadius * safe)) };
}

/** Точки обрушения грунта вокруг эпицентра землетрясения (без учёта рельефа). */
export function computeQuakeCollapse(centerX: number, blastRadius: number): QuakeCollapsePoint[] {
  if (!(blastRadius > 0)) return [];
  const radius = Math.max(
    6,
    Math.round(blastRadius * WEAPON_MECHANICS.earthquakeCollapseRadiusFactor),
  );
  const points: QuakeCollapsePoint[] = [];
  for (const offset of WEAPON_MECHANICS.earthquakeCollapseOffsets) {
    const x = centerX + offset * blastRadius;
    if (x < 0 || x > WORLD_WIDTH) continue;
    points.push({ x, radius });
  }
  return points;
}

function normalizeAngle(angle: number): number {
  let value = angle;
  while (value > Math.PI) value -= Math.PI * 2;
  while (value < -Math.PI) value += Math.PI * 2;
  return value;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
