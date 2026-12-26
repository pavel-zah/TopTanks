// Чистая логика ИИ TopTanks (ГДД §8, срез 8): фаза 2, управляемая ошибка прицела
// и пристрелка, выбор оружия, планирование выстрела симуляцией и движение по архетипам.
// Без Phaser/DOM/таймеров; случайность передаётся параметром random.
// Проверяется через `node --test` (см. bot.test.mjs); импорты с `.ts` для Node 24.

import {
  AI,
  AI_BEHAVIOR,
  AI_ERROR,
  AI_PHASE,
  AIM,
  BARREL,
  CRATE,
  GAME,
  MOVEMENT,
  PROJECTILE,
  TANK,
  WEAPON_FX,
  WORLD_WIDTH,
} from '../constants.ts';
import type { BotProfile, WeaponConfig } from '../configs/types.ts';
import type { ProjectileMotion } from './ballistics.ts';
import {
  computeLaunchVelocity,
  reflectVelocity,
  stepProjectile,
  windAcceleration,
} from './ballistics.ts';
import { barrelWorldRotationRad, computeMuzzlePoint, sideFacing } from './tankAim.ts';
import type { TurnSide } from './turnState.ts';
import { canUseWeapon, computeSplashDamage, getDirectDamage, getSpreadAngles } from './weapons.ts';

/** Фаза сложности ИИ: 1 — обычная, 2 — после 3 побед (точнее и больнее). */
export type AiPhase = 1 | 2;

/**
 * Фаза 2 включается после AI_PHASE.winsForPhaseTwo побед.
 * Отрицательные/NaN/нечисловые значения трактуются как фаза 1.
 */
export function getAiPhase(wins: number): AiPhase {
  if (Number.isNaN(wins) || wins < AI_PHASE.winsForPhaseTwo) return 1;
  return 2;
}

/**
 * Эффективный профиль бота для фазы: в фазе 2 уменьшается только accuracyError
 * (точность ↑), остальные поля сохраняются. Входной профиль не мутируется.
 */
export function getPhaseProfile(profile: BotProfile, phase: AiPhase): BotProfile {
  if (phase !== 2) return { ...profile };
  return {
    ...profile,
    accuracyError: profile.accuracyError * AI_PHASE.phaseTwoAccuracyErrorScale,
  };
}

/** Множитель урона ИИ: 1 в фазе 1, AI_PHASE.phaseTwoDamageMultiplier в фазе 2. */
export function getPhaseDamageMultiplier(phase: AiPhase): number {
  return phase === 2 ? AI_PHASE.phaseTwoDamageMultiplier : 1;
}

/** Состояние пристрелки: серия промахов и X последнего выстрела. */
export interface AimCorrectionState {
  missStreak: number;
  lastShotX: number | null;
}

export function createAimCorrectionState(): AimCorrectionState {
  return { missStreak: 0, lastShotX: null };
}

/**
 * Масштаб ошибки прицела после серии промахов:
 * (1 - aimCorrectionRate) ^ min(max(0, missStreak), AI_ERROR.maxMissStreak).
 * 0 промахов → 1; 1 промах при rate 0.5 → 0.5; 2 → 0.25 и т.д.
 */
export function getAimErrorScale(profile: BotProfile, missStreak: number): number {
  const rate = clamp(finiteOr(profile.aimCorrectionRate, 0), 0, 1);
  const raw = Number.isFinite(missStreak) ? Math.floor(missStreak) : 0;
  const streak = clamp(raw, 0, AI_ERROR.maxMissStreak);
  return Math.pow(1 - rate, streak);
}

/** Сменилась ли позиция относительно последнего выстрела (строго больше дистанции сброса). */
function hasMovedSince(lastShotX: number | null, currentX: number): boolean {
  if (lastShotX === null) return false;
  if (!Number.isFinite(lastShotX) || !Number.isFinite(currentX)) return false;
  return Math.abs(currentX - lastShotX) > AI_ERROR.positionResetDistance;
}

/**
 * Обновляет пристрелку после выстрела (чистая функция, возвращает новое состояние).
 * Смена позиции (> AI_ERROR.positionResetDistance) сбрасывает базу в 0;
 * попадание сбрасывает серию, промах увеличивает её до AI_ERROR.maxMissStreak.
 */
export function updateAimCorrection(
  state: AimCorrectionState,
  shotX: number,
  hit: boolean,
): AimCorrectionState {
  const moved = hasMovedSince(state.lastShotX, shotX);
  const rawStreak = Number.isFinite(state.missStreak) ? Math.floor(state.missStreak) : 0;
  const base = moved ? 0 : clamp(rawStreak, 0, AI_ERROR.maxMissStreak);
  const missStreak = hit ? 0 : Math.min(AI_ERROR.maxMissStreak, base + 1);
  return {
    missStreak,
    lastShotX: Number.isFinite(shotX) ? shotX : null,
  };
}

/**
 * Пристрелка, применимая с текущей позиции (например, после движения ИИ):
 * если танк сменил позицию, серия промахов с чужой позиции не действует (0).
 */
export function getEffectiveMissStreak(state: AimCorrectionState, currentX: number): number {
  if (hasMovedSince(state.lastShotX, currentX)) return 0;
  const raw = Number.isFinite(state.missStreak) ? Math.floor(state.missStreak) : 0;
  return clamp(raw, 0, AI_ERROR.maxMissStreak);
}

export interface AimErrorOptions {
  weapon: Pick<WeaponConfig, 'category'>;
  random?: () => number;
}

export interface AimErrorResult {
  angle: number;
  power: number;
  errorScale: number;
  /** Наложенный шум угла (градусы, до округления/ограничения). */
  angleError: number;
  /** Наложенный шум силы (единицы силы, до округления/ограничения). */
  powerError: number;
}

/**
 * Накладывает управляемую ошибку на идеальный угол/силу:
 * - амплитуда угла = AI_ERROR.maxAngleErrorDeg * accuracyError * errorScale;
 * - амплитуда силы = AI_ERROR.maxPowerError * accuracyError * errorScale;
 * - шум = (random()*2 - 1) * амплитуда (по два вызова random: угол, затем сила);
 * - угол и сила округляются до целых и ограничиваются диапазоном оружия:
 *   hitscan — AIM.minAngleHitscan..AIM.maxAngle, остальные — AI.minAngle..AI.maxAngle;
 *   сила — AI.minPower..AI.maxPower;
 * - при accuracyError = 0 или errorScale = 0 ошибка равна 0 и random не вызывается.
 */
export function applyAimError(
  bestAngle: number,
  bestPower: number,
  profile: BotProfile,
  missStreak: number,
  options: AimErrorOptions,
): AimErrorResult {
  const random = options.random ?? Math.random;
  const errorScale = getAimErrorScale(profile, missStreak);
  const accuracy = Number.isFinite(profile.accuracyError)
    ? Math.max(0, profile.accuracyError)
    : 0;
  const angleAmplitude = AI_ERROR.maxAngleErrorDeg * accuracy * errorScale;
  const powerAmplitude = AI_ERROR.maxPowerError * accuracy * errorScale;

  let angleError = 0;
  let powerError = 0;
  if (angleAmplitude > 0) {
    angleError = (clampRandom(random()) * 2 - 1) * angleAmplitude;
  }
  if (powerAmplitude > 0) {
    powerError = (clampRandom(random()) * 2 - 1) * powerAmplitude;
  }

  const isHitscan = options.weapon.category === 'hitscan';
  const minAngle = isHitscan ? AIM.minAngleHitscan : AI.minAngle;
  const maxAngle = isHitscan ? AIM.maxAngle : AI.maxAngle;
  const baseAngle = Number.isFinite(bestAngle) ? bestAngle : minAngle;
  const basePower = Number.isFinite(bestPower) ? bestPower : AI.minPower;

  return {
    angle: clamp(Math.round(baseAngle + angleError), minAngle, maxAngle),
    power: clamp(Math.round(basePower + powerError), AI.minPower, AI.maxPower),
    errorScale,
    angleError,
    powerError,
  };
}

/**
 * Выбор оружия ИИ: идут по AI.weaponPreferences[архетип] и берут первое доступное
 * (canUseWeapon: ходы + боезапас); если из списка ничего нет — первое доступное из weapons.
 * Пустой список оружия → undefined.
 */
export function chooseBotWeapon(
  profile: BotProfile,
  weapons: readonly WeaponConfig[],
  ammo: Readonly<Record<string, number>>,
  ownTurn: number,
): WeaponConfig | undefined {
  if (weapons.length === 0) return undefined;
  const preferences = AI.weaponPreferences[profile.archetype] ?? [];
  for (const id of preferences) {
    const weapon = weapons.find((item) => item.id === id);
    if (weapon && canUseWeapon(weapon, ammo, ownTurn)) return weapon;
  }
  for (const weapon of weapons) {
    if (canUseWeapon(weapon, ammo, ownTurn)) return weapon;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Планирование движения ИИ (по архетипам, с топливом)
// ---------------------------------------------------------------------------

/** Живой ящик как цель движения охотника за лутом (падающие не учитываем). */
export interface BotCrateTarget {
  x: number;
  y?: number;
  alive: boolean;
  landed?: boolean;
}

export type BotMoveReason =
  | 'loot'
  | 'sniper'
  | 'aggressor'
  | 'hold'
  | 'airborne'
  | 'no_fuel';

export interface BotMoveParams {
  profile: BotProfile;
  /** Фактическая позиция танка ИИ: root.x / root.y. */
  botX: number;
  botY: number;
  /** Фактическая позиция танка игрока: root.x. */
  playerX: number;
  playerY: number;
  crates?: readonly BotCrateTarget[];
  /** Высота поверхности рельефа в точке x. */
  surfaceYAt: (x: number) => number;
  /** Танк в воздухе — движение не планируется. */
  airborne?: boolean;
  /** Доступный запас хода в px (по умолчанию топливо игрока ≈ 150 px). */
  maxDistance?: number;
  minX?: number;
  maxX?: number;
}

export interface BotMovePlan {
  targetX: number;
  distance: number;
  reason: BotMoveReason;
}

/**
 * План горизонтального перемещения ИИ на один ход (чистая детерминированная функция).
 * - loot_hunter: идёт к ближайшему живому приземлённому ящику в пределах топлива,
 *   останавливаясь внутри радиуса подбора; без ящиков — остаётся;
 * - sniper: ищет в пределах топлива позицию выше и дальше от игрока (порог выигрыша);
 * - aggressor: сокращает дистанцию до игрока, не подъезжая ближе aggressorStopDistance;
 * - demolitionist: остаётся на месте (его фишка — выбор цели-бочки).
 * В воздухе или без топлива движение не планируется; границы карты и топливо соблюдаются.
 */
export function planBotMove(params: BotMoveParams): BotMovePlan {
  const botX = params.botX;
  const hold = (reason: BotMoveReason): BotMovePlan => ({
    targetX: botX,
    distance: 0,
    reason,
  });
  if (!Number.isFinite(botX)) return hold('hold');

  const minX = params.minX ?? MOVEMENT.minX;
  const maxX = params.maxX ?? MOVEMENT.maxX;

  if (params.airborne === true) return hold('airborne');
  const surfaceY = params.surfaceYAt(botX);
  if (
    !Number.isFinite(params.botY) ||
    (Number.isFinite(surfaceY) && params.botY < surfaceY - AI_BEHAVIOR.airborneTolerance)
  ) {
    return hold('airborne');
  }

  const rawFuel = params.maxDistance ?? AI_BEHAVIOR.defaultMoveDistance;
  const maxDistance = Number.isFinite(rawFuel) ? Math.max(0, rawFuel) : 0;
  if (maxDistance <= 0) return hold('no_fuel');

  // Бот вне поля после отбрасывания: не зажимаем цель в [minX, maxX], если до границы
  // не хватает maxDistance (иначе путь превысил бы топливо). Внутрь можно до границы,
  // а цель ещё дальше наружу не уводит бота за текущую позицию.
  const clampTargetX = (x: number): number => {
    if (botX < minX) {
      if (x <= botX) return botX;
      if (minX - botX <= maxDistance) return clamp(x, minX, maxX);
      return Math.min(maxX, x);
    }
    if (botX > maxX) {
      if (x >= botX) return botX;
      if (botX - maxX <= maxDistance) return clamp(x, minX, maxX);
      return Math.max(minX, x);
    }
    return clamp(x, minX, maxX);
  };

  const archetype = params.profile.archetype;
  if (archetype === 'demolitionist') return hold('hold');

  if (archetype === 'loot_hunter') {
    const crates = params.crates ?? [];
    let nearestX: number | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const crate of crates) {
      if (!crate.alive || crate.landed === false) continue;
      if (!Number.isFinite(crate.x)) continue;
      const dist = Math.abs(crate.x - botX);
      if (dist < nearestDistance) {
        nearestDistance = dist;
        nearestX = crate.x;
      }
    }
    if (nearestX === null) return hold('hold');
    const direction = Math.sign(nearestX - botX);
    if (direction === 0) return { targetX: botX, distance: 0, reason: 'loot' };
    const stopOffset = AI_BEHAVIOR.lootStopOffset;
    if (nearestDistance <= stopOffset) return { targetX: botX, distance: 0, reason: 'loot' };
    const approachX = nearestX - direction * stopOffset;
    const step = Math.min(maxDistance, Math.abs(approachX - botX));
    const targetX = clampTargetX(botX + direction * step);
    return { targetX, distance: Math.abs(targetX - botX), reason: 'loot' };
  }

  if (archetype === 'sniper') {
    const heightWeight = AI_BEHAVIOR.sniperHeightWeight;
    const distanceWeight = AI_BEHAVIOR.sniperDistanceWeight;
    const scoreAt = (x: number): number =>
      -params.surfaceYAt(x) * heightWeight + Math.abs(x - params.playerX) * distanceWeight;
    const currentScore = scoreAt(botX);
    const startX = clampTargetX(botX - maxDistance);
    const endX = clampTargetX(botX + maxDistance);
    if (!(endX > startX)) return hold('hold');

    let bestX = botX;
    let bestScore = currentScore;
    const step = AI_BEHAVIOR.moveScanStep;
    const consider = (x: number): void => {
      const score = scoreAt(x);
      if (score > bestScore) {
        bestScore = score;
        bestX = x;
      }
    };
    for (let x = startX; x <= endX; x += step) {
      consider(clampTargetX(x));
    }
    consider(endX);

    if (bestX === botX || bestScore - currentScore <= AI_BEHAVIOR.sniperMinGain) {
      return hold('hold');
    }
    const targetX = clampTargetX(bestX);
    return { targetX, distance: Math.abs(targetX - botX), reason: 'sniper' };
  }

  // aggressor (и неизвестный архетип): сближение с игроком до stopDistance.
  const diff = params.playerX - botX;
  const distanceToPlayer = Math.abs(diff);
  const stopDistance = AI_BEHAVIOR.aggressorStopDistance;
  if (!(distanceToPlayer > stopDistance)) return hold('hold');
  const direction = Math.sign(diff);
  const move = Math.min(maxDistance, distanceToPlayer - stopDistance);
  const targetX = clampTargetX(botX + direction * move);
  const distance = Math.abs(targetX - botX);
  if (!(distance > 0)) return hold('hold');
  return { targetX, distance, reason: 'aggressor' };
}

// ---------------------------------------------------------------------------
// Планирование выстрела ИИ (симуляция без изменения рельефа и без Phaser)
// ---------------------------------------------------------------------------

/** Минимальный запрос к рельефу: твёрдая ли точка (TerrainMask подходит структурно). */
export interface BotTerrainQuery {
  isSolid(x: number, y: number): boolean;
}

export interface BotBarrelTarget {
  x: number;
  y: number;
  radius: number;
  alive: boolean;
}

export interface BotCrateObstacle {
  x: number;
  y: number;
  radius: number;
  alive: boolean;
}

export type BotTargetKind = 'tank' | 'barrel';

export interface BotShotParams {
  weapon: WeaponConfig;
  /** Эффективный профиль (уже с учётом фазы 2). */
  profile: BotProfile;
  /** Сторона бота; по умолчанию 'enemy' (стреляет влево). */
  side?: TurnSide;
  /** Фактическая позиция танка бота: root.x / root.y. */
  botX: number;
  botY: number;
  /** Центр танка игрока (цель). */
  targetX: number;
  targetY: number;
  barrels?: readonly BotBarrelTarget[];
  crates?: readonly BotCrateObstacle[];
  terrain: BotTerrainQuery;
  wind?: number;
  /** Эффективная гравитация снарядов бота, по умолчанию PROJECTILE.gravity. */
  gravity?: number;
  /** Наклон корпуса танка бота (root.rotation, рад) для точки дула на склоне. */
  hullTiltRad?: number;
  /** Пристрелка: серия промахов с текущей позиции (0..AI_ERROR.maxMissStreak). */
  missStreak?: number;
  /** Источник случайности для ошибки прицела (по умолчанию Math.random). */
  random?: () => number;
}

export interface BotShotPlan {
  /** Итоговый угол после ошибки прицела (целый, в диапазоне оружия). */
  angle: number;
  /** Итоговая сила после ошибки прицела (целая, AI.minPower..AI.maxPower). */
  power: number;
  /** Идеальный угол/сила до наложения ошибки. */
  baseAngle: number;
  basePower: number;
  targetKind: BotTargetKind;
  targetX: number;
  targetY: number;
  /** Индекс бочки-цели в barrels или -1 для танка. */
  targetBarrelIndex: number;
  impactX: number;
  impactY: number;
  /** Ожидаемый вес урона: урон × aggressionWeight (танк) или × hazardTargetWeight (бочка). */
  expectedScore: number;
  /** Ожидаемый урон игроку до умножения на вес. */
  expectedDamage: number;
  errorScale: number;
  angleError: number;
  powerError: number;
}

/**
 * Точка дула танка — совпадает с getMuzzle в GameScene (общий computeMuzzlePoint):
 * пивот rootY - TANK.turretPivotY (с учётом наклона корпуса hullTiltRad),
 * длина TANK.barrelLength + TANK.barrelTipOffset по направлению barrelDirection.
 */
export function getBotMuzzlePoint(
  side: TurnSide,
  tankX: number,
  tankY: number,
  angleDeg: number,
  hullTiltRad: number = 0,
): { x: number; y: number } {
  return computeMuzzlePoint({
    tankX,
    tankY,
    facing: sideFacing(side),
    elevationDeg: angleDeg,
    hullTiltRad,
  });
}

/** Изменяемый результат симуляции снаряда (переиспользуется между кандидатами). */
interface ProjectileOutcome {
  impactX: number;
  impactY: number;
  directTank: boolean;
  exploded: boolean;
  hitBarrelIndex: number;
  hitCrateIndex: number;
}

interface HitscanOutcome {
  impactX: number;
  impactY: number;
  damageToTank: number;
  barrelHit: boolean;
}

interface BotSimScratch {
  motion: ProjectileMotion;
  projectile: ProjectileOutcome;
  hitscan: HitscanOutcome;
}

interface ShotContext {
  weapon: WeaponConfig;
  profile: BotProfile;
  side: TurnSide;
  botX: number;
  botY: number;
  targetX: number;
  targetY: number;
  barrels: readonly BotBarrelTarget[];
  crates: readonly BotCrateObstacle[];
  terrain: BotTerrainQuery;
  windAccel: number;
  gravity: number;
  hullTiltRad: number;
  angles: readonly number[];
  powers: readonly number[];
  scratch: BotSimScratch;
}

interface CandidateShot {
  baseAngle: number;
  basePower: number;
  impactX: number;
  impactY: number;
  damage: number;
  score: number;
  targetBarrelIndex: number;
}

/**
 * Симулирует полёт снаряда (баллистика или рикошет с таймером) до первого события:
 * прямое попадание в танк/бочку/ящик, взрыв оружия о рельеф/по таймеру или вылет за карту.
 * Ветка гранаты повторяет updateProjectile: отскок reflectVelocity(grenadeRestitution)
 * и отсчёт fuseTime. Пишет результат в outcome, состояние снаряда — в motion.
 */
function simulateProjectileShot(ctx: ShotContext, angle: number, power: number): void {
  const { weapon, scratch, terrain } = ctx;
  const motion = scratch.motion;
  const outcome = scratch.projectile;
  const muzzle = getBotMuzzlePoint(ctx.side, ctx.botX, ctx.botY, angle, ctx.hullTiltRad);
  const velocity = computeLaunchVelocity(ctx.side, angle, power);
  motion.x = muzzle.x;
  motion.y = muzzle.y;
  motion.vx = velocity.vx;
  motion.vy = velocity.vy;

  const modifiers = { gravity: ctx.gravity, windAcceleration: ctx.windAccel };
  const step = AI_BEHAVIOR.simStepSec;
  const hasFuse = weapon.fuseTime > 0;
  const canBounce = weapon.bounces && hasFuse;
  let fuseRemaining = weapon.fuseTime;

  outcome.directTank = false;
  outcome.exploded = false;
  outcome.hitBarrelIndex = -1;
  outcome.hitCrateIndex = -1;

  const hitRadiusSq = TANK.hitRadius * TANK.hitRadius;

  for (let i = 0; i < AI_BEHAVIOR.simMaxSteps; i += 1) {
    const prevX = motion.x;
    const prevY = motion.y;
    stepProjectile(motion, step, modifiers);
    if (hasFuse) fuseRemaining -= step;

    const tankDx = motion.x - ctx.targetX;
    const tankDy = motion.y - ctx.targetY;
    if (tankDx * tankDx + tankDy * tankDy <= hitRadiusSq) {
      outcome.impactX = motion.x;
      outcome.impactY = motion.y;
      outcome.exploded = true;
      outcome.directTank = true;
      return;
    }

    let hitBarrel = -1;
    for (let b = 0; b < ctx.barrels.length; b += 1) {
      const barrel = ctx.barrels[b];
      if (!barrel.alive) continue;
      const dx = motion.x - barrel.x;
      const dy = motion.y - barrel.y;
      if (dx * dx + dy * dy <= barrel.radius * barrel.radius) {
        hitBarrel = b;
        break;
      }
    }
    if (hitBarrel >= 0) {
      outcome.impactX = motion.x;
      outcome.impactY = motion.y;
      outcome.hitBarrelIndex = hitBarrel;
      return;
    }

    let hitCrate = -1;
    for (let c = 0; c < ctx.crates.length; c += 1) {
      const crate = ctx.crates[c];
      if (!crate.alive) continue;
      const dx = motion.x - crate.x;
      const dy = motion.y - crate.y;
      if (dx * dx + dy * dy <= crate.radius * crate.radius) {
        hitCrate = c;
        break;
      }
    }
    if (hitCrate >= 0) {
      outcome.impactX = motion.x;
      outcome.impactY = motion.y;
      outcome.hitCrateIndex = hitCrate;
      return;
    }

    if (motion.x < -40 || motion.x > WORLD_WIDTH + 40 || motion.y > GAME.height + 200) {
      outcome.impactX = motion.x;
      outcome.impactY = motion.y;
      return;
    }

    if (hasFuse && fuseRemaining <= 0) {
      outcome.impactX = motion.x;
      outcome.impactY = motion.y;
      outcome.exploded = true;
      return;
    }

    if (terrain.isSolid(motion.x, motion.y)) {
      if (canBounce) {
        motion.x = prevX;
        motion.y = prevY;
        const reflected = reflectVelocity(
          motion.vx,
          motion.vy,
          WEAPON_FX.grenadeRestitution,
        );
        motion.vx = reflected.vx;
        motion.vy = reflected.vy;
        continue;
      }
      outcome.impactX = motion.x;
      outcome.impactY = motion.y;
      outcome.exploded = true;
      return;
    }
  }

  // Истекло время симуляции: считаем, что снаряд взрывается в текущей точке.
  outcome.impactX = motion.x;
  outcome.impactY = motion.y;
  outcome.exploded = true;
}

/** Ожидаемый урон игроку от взрыва снаряда, попавшего в танк/бочку/ящик/рельеф. */
function damageToTankFromProjectile(ctx: ShotContext): number {
  const outcome = ctx.scratch.projectile;
  const { weapon, targetX, targetY, barrels, crates } = ctx;
  if (outcome.directTank) return getDirectDamage(weapon);
  if (outcome.hitBarrelIndex >= 0) {
    const barrel = barrels[outcome.hitBarrelIndex];
    if (!barrel) return 0;
    return computeSplashDamage(BARREL, distance(barrel.x, barrel.y, targetX, targetY));
  }
  if (outcome.hitCrateIndex >= 0) {
    const crate = crates[outcome.hitCrateIndex];
    if (!crate) return 0;
    return computeSplashDamage(CRATE, distance(crate.x, crate.y, targetX, targetY));
  }
  if (outcome.exploded) {
    return computeSplashDamage(
      weapon,
      distance(outcome.impactX, outcome.impactY, targetX, targetY),
    );
  }
  return 0;
}

/**
 * Ожидаемый урон игроку от взрыва бочки barrelIndex (профиль BARREL):
 * прямое попадание в неё, либо взрыв оружия в пределах weapon.blastRadius + радиус бочки.
 */
function damageToTankFromBarrel(ctx: ShotContext, barrelIndex: number): number {
  const barrel = ctx.barrels[barrelIndex];
  if (!barrel || !barrel.alive) return 0;
  const barrelDamage = computeSplashDamage(
    BARREL,
    distance(barrel.x, barrel.y, ctx.targetX, ctx.targetY),
  );
  if (!(barrelDamage > 0)) return 0;

  const outcome = ctx.scratch.projectile;
  if (outcome.hitBarrelIndex >= 0) {
    return outcome.hitBarrelIndex === barrelIndex ? barrelDamage : 0;
  }
  if (outcome.hitCrateIndex >= 0 || !outcome.exploded) return 0;
  const reach = ctx.weapon.blastRadius + barrel.radius;
  if (distance(outcome.impactX, outcome.impactY, barrel.x, barrel.y) > reach) return 0;
  return barrelDamage;
}

/**
 * Симулирует хитскан (дробовик): лучи из дула с разбросом getSpreadAngles,
 * шаг WEAPON_FX.hitscanStep, остановка на танке/бочке/ящике/рельефе/краю экрана.
 * Повторяет порядок traceHitscanRay в сцене; для targetBarrelIndex отмечает попадание в цель-бочку.
 */
function simulateHitscanShot(
  ctx: ShotContext,
  angle: number,
  targetBarrelIndex: number,
): void {
  const { weapon, scratch, terrain } = ctx;
  const outcome = scratch.hitscan;
  const muzzle = getBotMuzzlePoint(ctx.side, ctx.botX, ctx.botY, angle, ctx.hullTiltRad);
  const baseAngleDeg =
    (barrelWorldRotationRad(sideFacing(ctx.side), angle) * 180) / Math.PI;
  const rayAngles = getSpreadAngles(
    baseAngleDeg,
    weapon.projectilesCount,
    WEAPON_FX.shotgunSpreadDeg,
  );
  const step = WEAPON_FX.hitscanStep;
  const maxSteps = Math.ceil(Math.hypot(WORLD_WIDTH, GAME.height) / step);
  const hitRadiusSq = TANK.hitRadius * TANK.hitRadius;

  outcome.damageToTank = 0;
  outcome.barrelHit = false;
  outcome.impactX = muzzle.x;
  outcome.impactY = muzzle.y;
  let hasImpact = false;

  for (let r = 0; r < rayAngles.length; r += 1) {
    const radians = (rayAngles[r] * Math.PI) / 180;
    const dirX = Math.cos(radians);
    const dirY = Math.sin(radians);
    let x = muzzle.x;
    let y = muzzle.y;

    for (let i = 0; i < maxSteps; i += 1) {
      x += dirX * step;
      y += dirY * step;

      if (x < 0 || x > WORLD_WIDTH || y < 0 || y > GAME.height) {
        if (!hasImpact) {
          outcome.impactX = x;
          outcome.impactY = y;
          hasImpact = true;
        }
        break;
      }

      const tankDx = x - ctx.targetX;
      const tankDy = y - ctx.targetY;
      if (tankDx * tankDx + tankDy * tankDy <= hitRadiusSq) {
        outcome.damageToTank += getDirectDamage(weapon);
        if (!hasImpact) {
          outcome.impactX = x;
          outcome.impactY = y;
          hasImpact = true;
        }
        break;
      }

      let hitSomething = false;
      for (let b = 0; b < ctx.barrels.length; b += 1) {
        const barrel = ctx.barrels[b];
        if (!barrel.alive) continue;
        const dx = x - barrel.x;
        const dy = y - barrel.y;
        if (dx * dx + dy * dy <= barrel.radius * barrel.radius) {
          if (b === targetBarrelIndex) outcome.barrelHit = true;
          outcome.damageToTank += computeSplashDamage(
            BARREL,
            distance(barrel.x, barrel.y, ctx.targetX, ctx.targetY),
          );
          if (!hasImpact) {
            outcome.impactX = x;
            outcome.impactY = y;
            hasImpact = true;
          }
          hitSomething = true;
          break;
        }
      }
      if (hitSomething) break;

      for (let c = 0; c < ctx.crates.length; c += 1) {
        const crate = ctx.crates[c];
        if (!crate.alive) continue;
        const dx = x - crate.x;
        const dy = y - crate.y;
        if (dx * dx + dy * dy <= crate.radius * crate.radius) {
          outcome.damageToTank += computeSplashDamage(
            CRATE,
            distance(crate.x, crate.y, ctx.targetX, ctx.targetY),
          );
          if (!hasImpact) {
            outcome.impactX = x;
            outcome.impactY = y;
            hasImpact = true;
          }
          hitSomething = true;
          break;
        }
      }
      if (hitSomething) break;

      if (terrain.isSolid(x, y)) {
        outcome.damageToTank += computeSplashDamage(
          weapon,
          distance(x, y, ctx.targetX, ctx.targetY),
        );
        if (!hasImpact) {
          outcome.impactX = x;
          outcome.impactY = y;
          hasImpact = true;
        }
        break;
      }
    }
  }
}

/**
 * Перебор сетки углов/сил под одну цель (танк при targetBarrelIndex = -1 или бочку).
 * Для танка при отсутствии попаданий возвращает ближайший по точке падения план (fallback).
 */
function searchBestShot(ctx: ShotContext, targetBarrelIndex: number): CandidateShot | null {
  const isHitscan = ctx.weapon.category === 'hitscan';
  const weight =
    targetBarrelIndex >= 0 ? ctx.profile.hazardTargetWeight : ctx.profile.aggressionWeight;
  if (targetBarrelIndex >= 0 && !(weight > 0)) return null;

  let barrelSplash = 0;
  if (targetBarrelIndex >= 0) {
    const barrel = ctx.barrels[targetBarrelIndex];
    if (!barrel || !barrel.alive) return null;
    barrelSplash = computeSplashDamage(
      BARREL,
      distance(barrel.x, barrel.y, ctx.targetX, ctx.targetY),
    );
    if (!(barrelSplash > 0)) return null;
  }

  const maxWeaponDamage =
    getDirectDamage(ctx.weapon) * (isHitscan ? ctx.weapon.projectilesCount : 1);
  const maxRawDamage = targetBarrelIndex >= 0 ? barrelSplash : maxWeaponDamage;

  let best: CandidateShot | null = null;
  let closest: CandidateShot | null = null;
  let closestDistSq = Number.POSITIVE_INFINITY;

  outer: for (let ai = 0; ai < ctx.angles.length; ai += 1) {
    const angle = ctx.angles[ai];
    for (let pi = 0; pi < ctx.powers.length; pi += 1) {
      const power = ctx.powers[pi];
      let rawDamage = 0;
      let detonated = false;
      let impactX = 0;
      let impactY = 0;

      if (isHitscan) {
        simulateHitscanShot(ctx, angle, targetBarrelIndex);
        const outcome = ctx.scratch.hitscan;
        rawDamage = outcome.damageToTank;
        detonated = outcome.barrelHit;
        impactX = outcome.impactX;
        impactY = outcome.impactY;
      } else {
        simulateProjectileShot(ctx, angle, power);
        const outcome = ctx.scratch.projectile;
        if (targetBarrelIndex >= 0) {
          rawDamage = damageToTankFromBarrel(ctx, targetBarrelIndex);
          detonated = rawDamage > 0;
        } else {
          rawDamage = damageToTankFromProjectile(ctx);
          detonated = true;
        }
        impactX = outcome.impactX;
        impactY = outcome.impactY;
      }

      if (targetBarrelIndex >= 0) {
        if (!detonated || !(rawDamage > 0)) continue;
        const score = rawDamage * weight;
        if (!best || score > best.score) {
          best = {
            baseAngle: angle,
            basePower: power,
            impactX,
            impactY,
            damage: rawDamage,
            score,
            targetBarrelIndex,
          };
        }
        if (best && rawDamage >= maxRawDamage - 1e-9) break outer;
        continue;
      }

      const dx = impactX - ctx.targetX;
      const dy = impactY - ctx.targetY;
      const distSq = dx * dx + dy * dy;
      if (distSq < closestDistSq) {
        closestDistSq = distSq;
        closest = {
          baseAngle: angle,
          basePower: power,
          impactX,
          impactY,
          damage: rawDamage,
          score: rawDamage * weight,
          targetBarrelIndex: -1,
        };
      }
      if (rawDamage > 0) {
        const score = rawDamage * weight;
        if (score > 0 && (!best || score > best.score)) {
          best = {
            baseAngle: angle,
            basePower: power,
            impactX,
            impactY,
            damage: rawDamage,
            score,
            targetBarrelIndex: -1,
          };
        }
        if (rawDamage >= maxRawDamage - 1e-9) break outer;
      }
    }
  }

  if (targetBarrelIndex < 0) return best ?? closest;
  return best;
}

/**
 * План выстрела ИИ: перебор сетки AI.angleStep/AI.powerStep (для хитскана — только углы
 * от AIM.minAngleHitscan), симуляция на переданном рельефе без его изменения, выбор цели
 * (танк игрока с весом aggressionWeight или живая бочка рядом с игроком с весом
 * hazardTargetWeight), затем наложение ошибки прицела applyAimError с учётом пристрелки.
 * Детерминирован при переданном random; рельеф, бочки и ящики не мутируются.
 */
export function planBotShot(params: BotShotParams): BotShotPlan {
  const weapon = params.weapon;
  const profile = params.profile;
  const side = params.side ?? 'enemy';
  const barrels = params.barrels ?? [];
  const crates = params.crates ?? [];
  const wind = Number.isFinite(params.wind) ? (params.wind as number) : 0;
  const gravityRaw = params.gravity ?? PROJECTILE.gravity;
  const gravity = Number.isFinite(gravityRaw) ? gravityRaw : PROJECTILE.gravity;
  const hullTiltRad = Number.isFinite(params.hullTiltRad)
    ? (params.hullTiltRad as number)
    : 0;
  const isHitscan = weapon.category === 'hitscan';

  const angles = isHitscan
    ? buildGrid(AIM.minAngleHitscan, AI.maxAngle, AI.angleStep)
    : buildGrid(AI.minAngle, AI.maxAngle, AI.angleStep);
  const powers = isHitscan
    ? [AI_BEHAVIOR.hitscanPower]
    : buildGrid(AI.minPower, AI.maxPower, AI.powerStep);

  const scratch: BotSimScratch = {
    motion: { x: 0, y: 0, vx: 0, vy: 0 },
    projectile: {
      impactX: 0,
      impactY: 0,
      directTank: false,
      exploded: false,
      hitBarrelIndex: -1,
      hitCrateIndex: -1,
    },
    hitscan: { impactX: 0, impactY: 0, damageToTank: 0, barrelHit: false },
  };

  const ctx: ShotContext = {
    weapon,
    profile,
    side,
    botX: params.botX,
    botY: params.botY,
    targetX: params.targetX,
    targetY: params.targetY,
    barrels,
    crates,
    terrain: params.terrain,
    windAccel: windAcceleration(wind, weapon.affectedByWind),
    gravity,
    hullTiltRad,
    angles,
    powers,
    scratch,
  };

  let best = searchBestShot(ctx, -1);
  if (!best) {
    best = {
      baseAngle: angles[0] ?? AI.minAngle,
      basePower: powers[0] ?? AI.minPower,
      impactX: params.botX,
      impactY: params.botY,
      damage: 0,
      score: 0,
      targetBarrelIndex: -1,
    };
  }

  if (profile.hazardTargetWeight > 0) {
    for (let b = 0; b < barrels.length; b += 1) {
      const barrel = barrels[b];
      if (!barrel.alive) continue;
      const splash = computeSplashDamage(
        BARREL,
        distance(barrel.x, barrel.y, params.targetX, params.targetY),
      );
      if (!(splash > 0)) continue;
      const candidate = searchBestShot(ctx, b);
      if (candidate && candidate.score > best.score) {
        best = candidate;
      }
    }
  }

  const applied = applyAimError(
    best.baseAngle,
    best.basePower,
    profile,
    params.missStreak ?? 0,
    { weapon, random: params.random },
  );
  const isBarrel = best.targetBarrelIndex >= 0;
  const targetBarrel = isBarrel ? barrels[best.targetBarrelIndex] : undefined;

  return {
    angle: applied.angle,
    power: applied.power,
    baseAngle: best.baseAngle,
    basePower: best.basePower,
    targetKind: isBarrel ? 'barrel' : 'tank',
    targetX: targetBarrel ? targetBarrel.x : params.targetX,
    targetY: targetBarrel ? targetBarrel.y : params.targetY,
    targetBarrelIndex: best.targetBarrelIndex,
    impactX: best.impactX,
    impactY: best.impactY,
    expectedScore: best.score,
    expectedDamage: best.damage,
    errorScale: applied.errorScale,
    angleError: applied.angleError,
    powerError: applied.powerError,
  };
}

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

function buildGrid(min: number, max: number, step: number): number[] {
  const values: number[] = [];
  if (!(step > 0)) return [min];
  for (let value = min; value <= max + 1e-9; value += step) {
    values.push(roundGrid(value));
  }
  return values;
}

/** Убирает накопленную погрешность сложения шага сетки (например, 15.000000000000002). */
function roundGrid(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function distance(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x1 - x2, y1 - y2);
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Приводит результат random() к [0, 1]; нечисловое значение даёт нейтральные 0.5. */
function clampRandom(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return clamp(value, 0, 1);
}
