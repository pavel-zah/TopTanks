// Unit-тесты чистой логики урона/физики TopTanks (node --test, без зависимостей).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BARREL,
  CRATE,
  FALL_DAMAGE,
  GAME,
  KNOCKBACK,
  TANK,
  TERRAIN,
  WORLD_WIDTH,
} from '../constants.ts';
import { BATTLE_WEAPONS, WEAPONS, getWeaponConfig } from '../configs/weapons.ts';
import { PVP_TUNING } from '../pvpConfig.ts';
import { generatePvpTerrain } from '../TerrainGenerator.ts';
import { TerrainMask } from './terrainMask.ts';
import {
  accumulateKnockbackVelocity,
  collectBarrelChain,
  computeFallDamage,
  computeKnockbackVelocity,
  findBarrelsInBlast,
  getKnockbackLimits,
  isRingOut,
} from './damage.ts';

function assertClose(actual, expected, epsilon = 1e-9, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

function assertZeroVelocity(velocity, label) {
  assert.deepEqual(velocity, { vx: 0, vy: 0 }, label);
}

/** Эффективное затухание с учётом minSafeDistance и защиты малых радиусов. */
function knockbackFalloff(distance, radius) {
  const safeDistance = Math.min(
    KNOCKBACK.minSafeDistance,
    radius * KNOCKBACK.minSafeDistanceRadiusRatio,
  );
  return Math.max(0, 1 - Math.max(distance, safeDistance) / radius);
}

/** Ожидаемый импульс по формуле с раздельными лимитами и общим лимитом модуля. */
function expectedKnockback(dx, dy, force, radius, limits = getKnockbackLimits(force, false)) {
  const distance = Math.hypot(dx, dy);
  const falloff = knockbackFalloff(distance, radius);
  const radial = force * KNOCKBACK.velocityScale * falloff;
  const lift = (KNOCKBACK.minLift + force * KNOCKBACK.liftForceScale) * falloff;
  const dirX = distance > 0 ? dx / distance : 0;
  const dirY = distance > 0 ? dy / distance : -1;
  let vx = dirX * radial;
  let vy = dirY * radial - lift;
  vx = Math.min(Math.max(vx, -limits.maxVx), limits.maxVx);
  if (vy < -limits.maxUpSpeed) vy = -limits.maxUpSpeed;
  const magnitude = Math.hypot(vx, vy);
  if (magnitude > limits.maxSpeed && magnitude > 0) {
    const scale = limits.maxSpeed / magnitude;
    vx *= scale;
    vy *= scale;
  }
  return { vx: vx === 0 ? 0 : vx, vy: vy === 0 ? 0 : vy };
}

/** Детерминированный PRNG (mulberry32) для генерации PvP-карт в тестах. */
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Кэширует высоты колонок реального TerrainMask (поведение surfaceYAt то же). */
function makeSurfaceSampler(mask) {
  const heights = Array.from({ length: mask.columns }, (_, col) =>
    mask.surfaceYAt(col * mask.cellSize + mask.cellSize / 2),
  );
  return (x) => {
    const col = Math.min(
      Math.max(Math.floor(x / mask.cellSize), 0),
      mask.columns - 1,
    );
    return heights[col];
  };
}

/**
 * Полёт с тем же шагом, что в updateAirborneTank:
 * гравитация → x += vx·dt → y += vy·dt, затем ring-out/край/приземление.
 */
function simulateTankFlight(surfaceAt, startX, vx, vy, dt) {
  let x = startX;
  let y = surfaceAt(startX);
  let currentVy = vy;
  for (let frame = 1; frame <= 2000; frame += 1) {
    currentVy += KNOCKBACK.gravity * dt;
    x += vx * dt;
    y += currentVy * dt;
    if (x < 0 || x > WORLD_WIDTH) {
      return { kind: 'WORLD_EDGE', x, y, frame };
    }
    if (isRingOut(y, TERRAIN.acidTopY)) {
      return { kind: 'ACID', x, y, frame };
    }
    const surfaceY = surfaceAt(x);
    if (y >= surfaceY) {
      return { kind: 'LAND', x, y: surfaceY, frame };
    }
  }
  return { kind: 'HANG', x, y, frame: 2000 };
}

/**
 * Перебирает допустимые граничные импульсы (vx и максимальный подъём при лимите
 * модуля) и возвращает самый опасный по запасу до края мира. Для не-LAND
 * возвращает отрицательный запас (WORLD_EDGE приоритетнее ACID).
 */
function worstImpulseFlight(surfaceAt, limits, startX, direction, dt) {
  let worst = null;
  const samples = [];
  for (let vx = 0; vx <= limits.maxVx; vx += 5) samples.push(vx);
  if (samples[samples.length - 1] !== limits.maxVx) samples.push(limits.maxVx);
  for (const vx of samples) {
    const maxUp = Math.min(
      limits.maxUpSpeed,
      Math.sqrt(Math.max(0, limits.maxSpeed * limits.maxSpeed - vx * vx)),
    );
    for (const up of [maxUp, maxUp * 0.8]) {
      const flight = simulateTankFlight(surfaceAt, startX, direction * vx, -up, dt);
      let margin;
      if (flight.kind === 'LAND') {
        margin = Math.min(flight.x, WORLD_WIDTH - flight.x);
      } else {
        margin = flight.kind === 'WORLD_EDGE' ? -2 : -1;
      }
      if (!worst || margin < worst.margin) {
        worst = { ...flight, margin, vx, up };
      }
    }
  }
  return worst;
}

function limitSet(limits) {
  return {
    normal: {
      maxVx: limits.maxVx,
      maxUpSpeed: limits.maxUpSpeed,
      maxSpeed: limits.maxSpeed,
    },
    air: {
      maxVx: limits.airMaxVx,
      maxUpSpeed: limits.airMaxUpSpeed,
      maxSpeed: limits.airMaxSpeed,
    },
  };
}

function weaponById(id) {
  const weapon = getWeaponConfig(id);
  assert.ok(weapon, `не найден конфиг оружия "${id}"`);
  return weapon;
}

test('computeKnockbackVelocity: нулевой импульс при force 0, radius 0 и вне радиуса', () => {
  assertZeroVelocity(
    computeKnockbackVelocity(0, 0, 30, 0, 0, 100),
    'force = 0',
  );
  assertZeroVelocity(
    computeKnockbackVelocity(0, 0, 30, 0, -100, 100),
    'force < 0',
  );
  assertZeroVelocity(
    computeKnockbackVelocity(0, 0, 30, 0, 300, 0),
    'radius = 0',
  );
  assertZeroVelocity(
    computeKnockbackVelocity(0, 0, 30, 0, 300, -5),
    'radius < 0',
  );
  assertZeroVelocity(
    computeKnockbackVelocity(0, 0, 101, 0, 300, 100),
    'вне радиуса (101 > 100)',
  );
  assertZeroVelocity(
    computeKnockbackVelocity(0, 0, 100, 0, 300, 100),
    'на самой границе радиуса затухание 0',
  );
  // Некорректные числа не превращаются в NaN-скорость.
  assertZeroVelocity(
    computeKnockbackVelocity(0, 0, Number.NaN, 0, 300, 100),
    'координаты NaN',
  );
});

test('computeKnockbackVelocity: направление по X — от эпицентра к танку, симметрия и подброс', () => {
  const explosionX = 400;
  const explosionY = 300;
  const right = computeKnockbackVelocity(explosionX, explosionY, 460, 300, 320, 100);
  const left = computeKnockbackVelocity(explosionX, explosionY, 340, 300, 320, 100);

  assert.ok(right.vx > 0, 'танк справа от взрыва отлетает вправо');
  assert.ok(left.vx < 0, 'танк слева от взрыва отлетает влево');
  assertClose(right.vx, -left.vx, 1e-9, 'симметрия по X');
  assertClose(right.vy, left.vy, 1e-9, 'симметрия по Y');

  // Танк на одном уровне с эпицентром подбрасывается вверх (vy < 0).
  assert.ok(right.vy < 0 && left.vy < 0, 'подброс вверх для танка на уровне эпицентра');
  const falloff = 1 - 60 / 100;
  const expectedRadial = 320 * KNOCKBACK.velocityScale * falloff;
  const expectedLift = (KNOCKBACK.minLift + 320 * KNOCKBACK.liftForceScale) * falloff;
  assertClose(right.vx, expectedRadial, 1e-9, 'vx по радиальной скорости');
  assertClose(right.vy, -expectedLift, 1e-9, 'vy — гарантированный подброс вверх');
});

test('computeKnockbackVelocity: при нулевом расстоянии — строго вверх', () => {
  const force = 320;
  const radius = 100;
  const limits = getKnockbackLimits(force, false);
  const velocity = computeKnockbackVelocity(250, 250, 250, 250, force, radius);
  assert.equal(velocity.vx, 0);
  assert.ok(velocity.vy < 0, 'vy направлен вверх');
  const falloff = knockbackFalloff(0, radius);
  const rawVertical =
    force * KNOCKBACK.velocityScale * falloff +
    (KNOCKBACK.minLift + force * KNOCKBACK.liftForceScale) * falloff;
  const expected = Math.min(rawVertical, limits.maxUpSpeed, limits.maxSpeed);
  assertClose(Math.abs(velocity.vy), expected, 1e-9, 'вертикальный импульс в центре');
  assert.ok(Math.abs(velocity.vy) <= limits.maxUpSpeed + 1e-9);
});

test('computeKnockbackVelocity: вертикальный подброс зависит от направления и силы', () => {
  const sameHeight = computeKnockbackVelocity(0, 0, 50, 0, 320, 100);
  const above = computeKnockbackVelocity(0, 0, 0, -50, 320, 100);
  const below = computeKnockbackVelocity(0, 0, 0, 50, 320, 100);
  const limits = getKnockbackLimits(320, false);

  assert.ok(sameHeight.vy < 0, 'на уровне — вверх');
  assert.ok(above.vy < 0, 'выше эпицентра — вверх');
  assert.ok(above.vy < sameHeight.vy, 'выше эпицентра подброс сильнее');
  assert.ok(below.vy > sameHeight.vy, 'ниже эпицентра подброс слабее');

  const falloff = 0.5;
  const radial = 320 * KNOCKBACK.velocityScale * falloff;
  const lift = (KNOCKBACK.minLift + 320 * KNOCKBACK.liftForceScale) * falloff;
  assertClose(sameHeight.vx, radial, 1e-9, 'vx на середине радиуса');
  assertClose(sameHeight.vy, -lift, 1e-9, 'vy на середине радиуса — только подброс');
  assertClose(
    above.vy,
    Math.max(-(radial + lift), -limits.maxUpSpeed),
    1e-9,
    'выше эпицентра радиальный импульс складывается с подбросом до лимита',
  );
  assert.equal(above.vy, -limits.maxUpSpeed, 'суммарный подъём упирается в maxUpSpeed');
  assertClose(below.vy, radial - lift, 1e-9, 'ниже эпицентра подброс вычитается');
});

test('computeKnockbackVelocity: затухание от minSafeDistance, малые радиусы и граница радиуса', () => {
  const radius = 100;
  const force = 320;
  const safe = Math.min(
    KNOCKBACK.minSafeDistance,
    radius * KNOCKBACK.minSafeDistanceRadiusRatio,
  );
  assert.ok(KNOCKBACK.minSafeDistance > 0);

  // Внутри minSafeDistance затухание не растёт: точки 10 и safe дают одинаковый импульс.
  const at10 = computeKnockbackVelocity(0, 0, 10, 0, force, radius);
  const atSafe = computeKnockbackVelocity(0, 0, safe, 0, force, radius);
  assertClose(at10.vx, atSafe.vx, 1e-9, 'vx внутри safe-зоны постоянен');
  assertClose(at10.vy, atSafe.vy, 1e-9, 'vy внутри safe-зоны постоянен');
  const safeFalloff = 1 - safe / radius;
  assertClose(
    atSafe.vx,
    force * KNOCKBACK.velocityScale * safeFalloff,
    1e-9,
    'vx на границе safe-зоны',
  );
  assertClose(
    atSafe.vy,
    -(KNOCKBACK.minLift + force * KNOCKBACK.liftForceScale) * safeFalloff,
    1e-9,
    'vy на границе safe-зоны',
  );

  // Дальше safe-зоны затухание линейное (до общих лимитов импульс не дожимает).
  const points = [safe, 50, 75, 90, 99];
  let previousMagnitude = Number.POSITIVE_INFINITY;
  for (const distance of points) {
    const velocity = computeKnockbackVelocity(0, 0, distance, 0, force, radius);
    const magnitude = Math.hypot(velocity.vx, velocity.vy);
    assert.ok(
      magnitude <= previousMagnitude + 1e-9,
      `модуль скорости вырос на расстоянии ${distance}`,
    );
    previousMagnitude = magnitude;

    const falloff = 1 - distance / radius;
    const expectedRadial = force * KNOCKBACK.velocityScale * falloff;
    const expectedLift = (KNOCKBACK.minLift + force * KNOCKBACK.liftForceScale) * falloff;
    assertClose(velocity.vx, expectedRadial, 1e-9, `vx на расстоянии ${distance}`);
    assertClose(velocity.vy, -expectedLift, 1e-9, `vy на расстоянии ${distance}`);
  }

  const middle = computeKnockbackVelocity(0, 0, 50, 0, force, radius);
  const nearEdge = computeKnockbackVelocity(0, 0, 99, 0, force, radius);
  assert.ok(atSafe.vx > middle.vx, 'граница safe-зоны сильнее середины');
  assert.ok(middle.vx > nearEdge.vx, 'середина сильнее края');
  assert.ok(nearEdge.vx > 0, 'у края импульс ещё положительный');
  assert.ok(nearEdge.vy < 0, 'у края подброс ещё положительный (вверх)');
  assertZeroVelocity(
    computeKnockbackVelocity(0, 0, radius, 0, force, radius),
    'на границе импульс 0',
  );

  // Малый радиус: safe-дистанция ограничена долей радиуса, импульс не вырождается в 0.
  const smallRadius = 20;
  const smallFalloff = knockbackFalloff(0, smallRadius);
  assertClose(
    smallFalloff,
    1 - KNOCKBACK.minSafeDistanceRadiusRatio,
    1e-9,
    'малый радиус: safe = доля радиуса',
  );
  const small = computeKnockbackVelocity(0, 0, 0, 0, 300, smallRadius);
  const smallLimits = getKnockbackLimits(300, false);
  assert.ok(small.vy < 0 && Number.isFinite(small.vy));
  assert.ok(Math.abs(small.vy) <= smallLimits.maxUpSpeed + 1e-9);
  assert.deepEqual(small, expectedKnockback(0, 0, 300, smallRadius));
});

test('computeKnockbackVelocity: обязательный вертикальный подброс и его затухание', () => {
  const radius = 100;
  // Даже слабый force поднимает цель на одном уровне с эпицентром за счёт minLift.
  const weak = computeKnockbackVelocity(0, 0, 50, 0, 1, radius);
  const weakFalloff = 0.5;
  assertClose(
    weak.vy,
    -(KNOCKBACK.minLift + 1 * KNOCKBACK.liftForceScale) * weakFalloff,
    1e-9,
    'minLift гарантирует подброс',
  );
  assert.ok(weak.vy < 0, 'слабый импульс всё равно направлен вверх');

  // Тяжёлое оружие подбрасывает сильнее лёгкого.
  const light = computeKnockbackVelocity(0, 0, 50, 0, 320, radius);
  const heavy = computeKnockbackVelocity(0, 0, 50, 0, 800, radius);
  assert.ok(heavy.vy < light.vy, 'тяжёлое оружие подбрасывает сильнее');

  // Подброс линейно затухает от центра к краю радиуса.
  const center = computeKnockbackVelocity(0, 0, 0, 0, 320, radius);
  const middle = computeKnockbackVelocity(0, 0, 50, 0, 320, radius);
  const edge = computeKnockbackVelocity(0, 0, 99, 0, 320, radius);
  assert.ok(center.vy < middle.vy && middle.vy < edge.vy, 'подброс падает от центра к краю');
  assert.ok(edge.vy < 0, 'у края подброс ещё вверх');
  assertZeroVelocity(
    computeKnockbackVelocity(0, 0, radius, 0, 800, radius),
    'на границе радиуса подброса нет',
  );
});

test('computeKnockbackVelocity: сила масштабируется knockbackForce оружий (усиленная шкала)', () => {
  const bazooka = weaponById('bazooka');
  const grenade = weaponById('grenade');
  const shotgun = weaponById('shotgun');
  assert.equal(bazooka.knockbackForce, 800);
  assert.equal(grenade.knockbackForce, 780);
  assert.equal(shotgun.knockbackForce, 240);

  // Одинаковая геометрия и радиус в области без насыщения лимитов, чтобы сравнить
  // именно масштабирование по knockbackForce.
  const radius = 400;
  const forceOf = (force) => {
    const velocity = computeKnockbackVelocity(0, 0, 300, 0, force, radius);
    assert.ok(Math.hypot(velocity.vx, velocity.vy) > 0);
    return velocity.vx;
  };
  const bazookaVx = forceOf(bazooka.knockbackForce);
  const grenadeVx = forceOf(grenade.knockbackForce);
  const shotgunVx = forceOf(shotgun.knockbackForce);

  assert.ok(bazookaVx > grenadeVx && grenadeVx > shotgunVx);
  assertClose(bazookaVx / shotgunVx, 800 / 240, 1e-9, 'отношение сил базука/дробовик');
  assertClose(grenadeVx / shotgunVx, 780 / 240, 1e-9, 'отношение сил граната/дробовик');

  // В близком взрыве сильные пушки упираются в раздельные лимиты своего калибра.
  const closeBazooka = computeKnockbackVelocity(0, 0, 20, 0, bazooka.knockbackForce, 100);
  const closeGrenade = computeKnockbackVelocity(0, 0, 20, 0, grenade.knockbackForce, 100);
  const mediumLimits = getKnockbackLimits(bazooka.knockbackForce, false);
  for (const close of [closeBazooka, closeGrenade]) {
    assert.ok(Math.abs(close.vx) <= mediumLimits.maxVx + 1e-9);
    assert.ok(close.vy >= -mediumLimits.maxUpSpeed - 1e-9);
    assert.ok(Math.hypot(close.vx, close.vy) <= mediumLimits.maxSpeed + 1e-9);
  }

  // Вне blastRadius конкретного оружия импульса нет.
  const shotgunOut = computeKnockbackVelocity(
    0,
    0,
    shotgun.blastRadius + 1,
    0,
    shotgun.knockbackForce,
    shotgun.blastRadius,
  );
  assertZeroVelocity(shotgunOut, 'дробовик вне своего радиуса');
});

test('оружие и взрывные объекты: усиленный knockbackForce у всех 18 пушек', () => {
  assert.equal(BATTLE_WEAPONS.length, 18);
  for (const weapon of BATTLE_WEAPONS) {
    assert.ok(
      weapon.knockbackForce >= 240,
      `${weapon.id}: knockbackForce ${weapon.knockbackForce} ниже новой шкалы`,
    );
  }
  assert.equal(weaponById('laser').knockbackForce, 300);
  assert.equal(weaponById('frost_mine').knockbackForce, 900);
  assert.equal(weaponById('heavy_mine').knockbackForce, 1260);
  assert.equal(weaponById('meteor').knockbackForce, 1200);
  assert.equal(weaponById('earthquake').knockbackForce, 1150);
  assert.equal(weaponById('bunker_buster').knockbackForce, 900);

  // Тяжёлое оружие отбрасывает сильнее лёгкого, формула сохраняет порядок по урону.
  assert.ok(
    weaponById('barrage').knockbackForce > weaponById('mortar').knockbackForce,
    'тяжёлый залп сильнее миномёта',
  );
  assert.ok(
    weaponById('meteor').knockbackForce > weaponById('bazooka').knockbackForce,
    'метеор сильнее базуки',
  );
  assert.ok(
    weaponById('bazooka').knockbackForce > weaponById('shotgun').knockbackForce,
    'базука сильнее дробовика',
  );
  assert.ok(
    weaponById('heavy_mine').knockbackForce > weaponById('frost_mine').knockbackForce,
    'тяжёлая мина сильнее морозной',
  );

  assert.equal(BARREL.knockbackForce, 1140);
  assert.equal(CRATE.knockbackForce, 600);
});

test('getKnockbackLimits: лимиты по калибру, super и air-лимиты в безопасных границах', () => {
  assert.ok(KNOCKBACK.gravity > 0);
  assert.ok(KNOCKBACK.velocityScale > 0);
  assert.ok(KNOCKBACK.minLift > 0);
  assert.ok(KNOCKBACK.liftForceScale > 0);
  assert.ok(KNOCKBACK.minSafeDistance > 0);

  const light = getKnockbackLimits(240, false);
  const medium = getKnockbackLimits(800, false);
  const heavy = getKnockbackLimits(1260, false);
  const superLimits = getKnockbackLimits(800, true);

  assert.deepEqual(getKnockbackLimits(240), light, 'дефолт superKnockback = false');
  assert.deepEqual(getKnockbackLimits(499, false), light);
  assert.deepEqual(getKnockbackLimits(500, false), medium);
  assert.deepEqual(getKnockbackLimits(900, false), medium);
  assert.deepEqual(getKnockbackLimits(1000, false), heavy);
  assert.deepEqual(
    getKnockbackLimits(240, true),
    superLimits,
    'super-лимиты выбираются флагом, а не калибром',
  );
  assert.notDeepEqual(
    getKnockbackLimits(800 * PVP_TUNING.superKnockbackMultiplier, false),
    superLimits,
    'увеличенная сила ×2.5 не трактуется как super-режим',
  );

  for (const limits of [light, medium, heavy, superLimits]) {
    assert.ok(limits.airMaxVx > limits.maxVx, 'airMaxVx выше обычного');
    assert.ok(limits.airMaxUpSpeed > limits.maxUpSpeed, 'airMaxUpSpeed выше обычного');
    assert.ok(limits.airMaxSpeed > limits.maxSpeed, 'airMaxSpeed выше обычного');
  }
  assert.ok(light.maxVx < medium.maxVx && medium.maxVx < heavy.maxVx);
  assert.ok(light.maxUpSpeed < medium.maxUpSpeed && medium.maxUpSpeed < heavy.maxUpSpeed);
  assert.ok(light.maxSpeed < medium.maxSpeed && medium.maxSpeed < heavy.maxSpeed);
  assert.ok(heavy.maxVx < superLimits.maxVx);
  assert.ok(heavy.maxUpSpeed < superLimits.maxUpSpeed);
  assert.ok(heavy.maxSpeed < superLimits.maxSpeed);

  // Ориентиры безопасности: обычные лимиты и super-лимиты.
  assert.ok(light.maxUpSpeed >= 300 && heavy.maxUpSpeed <= 470);
  assert.ok(light.maxVx >= 240 && heavy.maxVx <= 340);
  assert.ok(light.maxSpeed >= 420 && heavy.maxSpeed <= 520);
  assert.equal(superLimits.maxVx, 295);
  assert.equal(superLimits.maxUpSpeed, 430);
  assert.equal(superLimits.maxSpeed, 455);

  // Подброс обычных калибров — 1–2.5 корпуса (44 px).
  const bodyHeight = 44;
  for (const [label, limits] of [
    ['light', light],
    ['medium', medium],
    ['heavy', heavy],
  ]) {
    const apex = (limits.maxUpSpeed * limits.maxUpSpeed) / (2 * KNOCKBACK.gravity);
    assert.ok(
      apex >= bodyHeight && apex <= bodyHeight * 2.5,
      `${label}: вершина ${apex} px вне 1–2.5 корпусов`,
    );
  }
});

test('computeKnockbackVelocity: раздельные clamp по X/подъёму и общий clamp модуля', () => {
  const custom = {
    maxVx: 100,
    maxUpSpeed: 120,
    maxSpeed: 500,
    airMaxVx: 100,
    airMaxUpSpeed: 120,
    airMaxSpeed: 500,
  };
  const separated = computeKnockbackVelocity(0, 0, 10, -10, 100000, 100, custom);
  assert.deepEqual(separated, { vx: 100, vy: -120 }, 'раздельные лимиты без общего');

  const tight = { ...custom, maxSpeed: 150 };
  const scaled = computeKnockbackVelocity(0, 0, 10, -10, 100000, 100, tight);
  const scaledExpected = 150 / Math.hypot(100, 120);
  assertClose(scaled.vx, 100 * scaledExpected, 1e-9, 'общий лимит уменьшает vx');
  assertClose(scaled.vy, -120 * scaledExpected, 1e-9, 'общий лимит уменьшает vy');
  assertClose(Math.hypot(scaled.vx, scaled.vy), 150, 1e-9, 'модуль равен maxSpeed');

  const heavy = getKnockbackLimits(100000, false);
  const hugeCenter = computeKnockbackVelocity(0, 0, 0, 0, 100000, 100);
  assert.equal(hugeCenter.vx, 0);
  assertClose(hugeCenter.vy, -heavy.maxUpSpeed, 1e-9, 'центр упирается в maxUpSpeed');

  const hugeSide = computeKnockbackVelocity(0, 0, 10, 0, 100000, 100);
  assert.ok(Math.abs(hugeSide.vx) <= heavy.maxVx + 1e-9);
  assert.ok(hugeSide.vy >= -heavy.maxUpSpeed - 1e-9);
  assertClose(
    Math.hypot(hugeSide.vx, hugeSide.vy),
    heavy.maxSpeed,
    1e-9,
    'боковой импульс упирается ровно в общий maxSpeed',
  );
});

test('computeKnockbackVelocity: нижняя кромка и угол — радиальный импульс и подброс складываются до лимита', () => {
  const force = 800;
  const radius = 100;
  const limits = getKnockbackLimits(force, false);

  // Эпицентр под танком: радиальный вектор вверх складывается с lift.
  const belowExplosion = computeKnockbackVelocity(0, 20, 0, 0, force, radius);
  assert.equal(belowExplosion.vx, 0);
  assertClose(belowExplosion.vy, -limits.maxUpSpeed, 1e-9, 'подъём упирается в maxUpSpeed');
  const falloff = knockbackFalloff(20, radius);
  const rawVertical =
    force * KNOCKBACK.velocityScale * falloff +
    (KNOCKBACK.minLift + force * KNOCKBACK.liftForceScale) * falloff;
  assert.ok(rawVertical > limits.maxUpSpeed, 'без лимита нижняя кромка дала бы больше');

  // Косая нижняя кромка: есть и X, и подъём, оба в пределах своих и общего лимитов.
  const corner = computeKnockbackVelocity(0, 20, 10, 10, force, radius);
  const expectedCorner = expectedKnockback(10, -10, force, radius, limits);
  assert.ok(corner.vx > 0 && corner.vy < 0);
  assert.ok(Math.abs(corner.vx) <= limits.maxVx + 1e-9);
  assert.ok(corner.vy >= -limits.maxUpSpeed - 1e-9);
  assert.ok(Math.hypot(corner.vx, corner.vy) <= limits.maxSpeed + 1e-9);
  assert.ok(corner.vy > belowExplosion.vy, 'косая кромка подбрасывает слабее прямого низа');
  assertClose(corner.vx, expectedCorner.vx, 1e-9, 'угол vx');
  assertClose(corner.vy, expectedCorner.vy, 1e-9, 'угол vy');
});

test('computeKnockbackVelocity: PvP super-отдача использует отдельные повышенные лимиты', () => {
  const baseForce = 800;
  const normalLimits = getKnockbackLimits(baseForce, false);
  const superLimits = getKnockbackLimits(baseForce, true);
  const force = baseForce * PVP_TUNING.superKnockbackMultiplier;

  const normal = computeKnockbackVelocity(0, 0, 10, -10, force, 100, normalLimits);
  const superVelocity = computeKnockbackVelocity(0, 0, 10, -10, force, 100, superLimits);

  assert.ok(Math.abs(superVelocity.vx) <= superLimits.maxVx + 1e-9);
  assert.ok(superVelocity.vy >= -superLimits.maxUpSpeed - 1e-9);
  assert.ok(Math.hypot(superVelocity.vx, superVelocity.vy) <= superLimits.maxSpeed + 1e-9);
  assertClose(
    Math.hypot(superVelocity.vx, superVelocity.vy),
    superLimits.maxSpeed,
    1e-9,
    'super упирается в свой maxSpeed',
  );
  assert.ok(
    Math.hypot(superVelocity.vx, superVelocity.vy) >
      Math.hypot(normal.vx, normal.vy),
    'super-лимиты выше обычных',
  );

  // Без явных лимитов сила ×2.5 трактуется как обычный тяжёлый калибр.
  const defaultHeavy = computeKnockbackVelocity(0, 0, 10, -10, force, 100);
  const heavyLimits = getKnockbackLimits(force, false);
  assertClose(
    Math.hypot(defaultHeavy.vx, defaultHeavy.vy),
    heavyLimits.maxSpeed,
    1e-9,
    'дефолт без флага super — обычный тяжёлый лимит',
  );
  assert.ok(
    Math.hypot(superVelocity.vx, superVelocity.vy) >
      Math.hypot(defaultHeavy.vx, defaultHeavy.vy),
  );
});

test('accumulateKnockbackVelocity: цепочки/залпы ограничены air-лимитами, падение вниз не тормозится', () => {
  const limits = getKnockbackLimits(1260, false);
  const maxImpulse = computeKnockbackVelocity(0, 0, 10, -10, 100000, 100, limits);
  assert.deepEqual(
    accumulateKnockbackVelocity({ vx: 0, vy: 0 }, maxImpulse, limits),
    maxImpulse,
    'одиночный импульс в пределах air-лимитов не меняется',
  );

  let velocity = { vx: 0, vy: 0 };
  for (let i = 0; i < 6; i += 1) {
    velocity = accumulateKnockbackVelocity(velocity, { vx: 800, vy: -800 }, limits);
  }
  assert.ok(Math.abs(velocity.vx) <= limits.airMaxVx + 1e-9);
  assert.ok(-velocity.vy <= limits.airMaxUpSpeed + 1e-9);
  assert.ok(Math.hypot(velocity.vx, Math.min(velocity.vy, 0)) <= limits.airMaxSpeed + 1e-9);
  assertClose(
    Math.hypot(velocity.vx, Math.min(velocity.vy, 0)),
    limits.airMaxSpeed,
    1e-9,
    'цепочка упирается в air maxSpeed',
  );
  assert.notDeepEqual(velocity, { vx: 800, vy: -800 }, 'нет (800, -800)');
  assert.ok(Math.hypot(velocity.vx, velocity.vy) < 800, 'модуль далёк от прежних 1131');

  const scaled = accumulateKnockbackVelocity(
    { vx: 200, vy: -300 },
    { vx: 150, vy: -170 },
    limits,
  );
  assert.ok(Math.abs(scaled.vx) <= limits.airMaxVx + 1e-9);
  assert.ok(scaled.vy >= -limits.airMaxUpSpeed - 1e-9);
  assertClose(
    Math.hypot(scaled.vx, scaled.vy),
    limits.airMaxSpeed,
    1e-9,
    'общий air-лимит модуля',
  );
  assertClose(scaled.vx / -scaled.vy, limits.airMaxVx / limits.airMaxUpSpeed, 1e-9);

  // Вниз скорость не ограничивается: гравитационное падение и большие vy > 0 сохраняются.
  assert.deepEqual(
    accumulateKnockbackVelocity({ vx: 0, vy: 1200 }, { vx: 0, vy: 0 }, limits),
    { vx: 0, vy: 1200 },
  );
  assert.deepEqual(
    accumulateKnockbackVelocity({ vx: 200, vy: 1500 }, { vx: 0, vy: -200 }, limits),
    { vx: 200, vy: 1300 },
  );
  assert.deepEqual(
    accumulateKnockbackVelocity(
      { vx: limits.airMaxVx, vy: 900 },
      { vx: 0, vy: -50 },
      limits,
    ),
    { vx: limits.airMaxVx, vy: 850 },
  );
  assert.deepEqual(
    accumulateKnockbackVelocity({ vx: 300, vy: -100 }, { vx: -300, vy: 100 }, limits),
    { vx: 0, vy: 0 },
  );
  // Уже набранная (в пределах лимитов) скорость не срезается более слабым лимитом.
  const mixed = accumulateKnockbackVelocity(
    { vx: limits.airMaxVx, vy: -limits.airMaxUpSpeed },
    { vx: 10, vy: 0 },
    getKnockbackLimits(240, false),
  );
  assert.equal(mixed.vx, limits.airMaxVx, 'слабый импульс не уменьшает уже набранный vx');
});

test('реальный TerrainMask: максимальный импульс и air-лимиты со стартов/центра не выносят за карту', () => {
  const mask = new TerrainMask();
  const surfaceAt = makeSurfaceSampler(mask);
  const tiers = [
    ['light', getKnockbackLimits(240, false)],
    ['medium', getKnockbackLimits(800, false)],
    ['heavy', getKnockbackLimits(1260, false)],
    ['super', getKnockbackLimits(800, true)],
  ];
  const starts = [TANK.playerX, TANK.enemyX, WORLD_WIDTH / 2];
  const dts = [1 / 30, 1 / 60, 1 / 120];
  const minMargin = 40;

  for (const [name, limits] of tiers) {
    for (const [mode, cap] of Object.entries(limitSet(limits))) {
      for (const startX of starts) {
        for (const direction of [-1, 1]) {
          for (const dt of dts) {
            const worst = worstImpulseFlight(surfaceAt, cap, startX, direction, dt);
            const label = `${name} ${mode} start=${startX} dir=${direction} dt=${dt.toFixed(4)}`;
            assert.equal(
              worst.kind,
              'LAND',
              `${label}: ${worst.kind} at x=${worst.x.toFixed(1)} frame=${worst.frame}`,
            );
            assert.ok(
              worst.margin >= minMargin - 1e-9,
              `${label}: запас до края ${worst.margin.toFixed(1)} < ${minMargin} (x=${worst.x.toFixed(1)})`,
            );
          }
        }
      }
    }
  }
});

test('смешанная цепочка импульсов: слабый импульс не снижает уже набранную скорость', () => {
  const heavy = getKnockbackLimits(1260, false);
  const light = getKnockbackLimits(240, false);
  const superLimits = getKnockbackLimits(800, true);

  const strong = accumulateKnockbackVelocity(
    { vx: 0, vy: 0 },
    { vx: heavy.airMaxVx, vy: -320 },
    heavy,
  );
  assert.deepEqual(strong, { vx: heavy.airMaxVx, vy: -320 });

  // Слабый импульс той же стороны не должен срезать уже набранную скорость
  // только из-за более строгих light-лимитов.
  const mixed = accumulateKnockbackVelocity(strong, { vx: 10, vy: 0 }, light);
  assert.deepEqual(mixed, strong, 'слабый импульс не уменьшает уже набранную скорость');

  // Встречный импульс при этом естественно гасит скорость.
  const countered = accumulateKnockbackVelocity(strong, { vx: -100, vy: 50 }, light);
  assert.ok(Math.abs(countered.vx) < Math.abs(strong.vx));
  assert.ok(
    Math.hypot(countered.vx, Math.min(countered.vy, 0)) <
      Math.hypot(strong.vx, Math.min(strong.vy, 0)),
  );

  // Из нуля слабый импульс всё равно обязан уважать light air-лимиты.
  const lightOnly = accumulateKnockbackVelocity({ vx: 0, vy: 0 }, { vx: 800, vy: -800 }, light);
  assert.ok(Math.abs(lightOnly.vx) <= light.airMaxVx + 1e-9);
  assert.ok(-lightOnly.vy <= light.airMaxUpSpeed + 1e-9);
  assert.ok(Math.hypot(lightOnly.vx, Math.min(lightOnly.vy, 0)) <= light.airMaxSpeed + 1e-9);

  // Сильная скорость + слабый импульс остаётся в пределах доминирующего super-пресета.
  const superFast = accumulateKnockbackVelocity({ vx: 0, vy: 0 }, { vx: 800, vy: -800 }, superLimits);
  const superMixed = accumulateKnockbackVelocity(superFast, { vx: 800, vy: -800 }, heavy);
  assert.ok(Math.abs(superMixed.vx) <= Math.max(superLimits.airMaxVx, heavy.airMaxVx) + 1e-9);
  assert.ok(
    -superMixed.vy <= Math.max(superLimits.airMaxUpSpeed, heavy.airMaxUpSpeed) + 1e-9,
  );
  assert.ok(
    Math.hypot(superMixed.vx, Math.min(superMixed.vy, 0)) <=
      Math.max(superLimits.airMaxSpeed, heavy.airMaxSpeed) + 1e-9,
  );
  assert.ok(
    Math.hypot(superMixed.vx, Math.min(superMixed.vy, 0)) >=
      Math.hypot(superFast.vx, Math.min(superFast.vy, 0)) - 1e-9,
    'скорость не упала из-за слабого лимита',
  );
});

test('реальный TerrainMask: подброс обычных 1–2.5 корпуса, super заметно сильнее', () => {
  const bodyHeight = 44;
  const tiers = [
    ['light', getKnockbackLimits(240, false)],
    ['medium', getKnockbackLimits(800, false)],
    ['heavy', getKnockbackLimits(1260, false)],
    ['super', getKnockbackLimits(800, true)],
  ];
  let previousApex = 0;
  for (const [name, limits] of tiers) {
    const apex = (limits.maxUpSpeed * limits.maxUpSpeed) / (2 * KNOCKBACK.gravity);
    const bodies = apex / bodyHeight;
    assert.ok(
      bodies >= 1 && bodies <= 2.5,
      `${name}: подброс ${bodies.toFixed(2)} корпуса вне 1–2.5`,
    );
    assert.ok(bodies > previousApex, `${name}: подброс должен расти по ступеням`);
    previousApex = bodies;
  }

  const heavy = getKnockbackLimits(1260, false);
  const superLimits = getKnockbackLimits(800, true);
  assert.ok(superLimits.maxVx > heavy.maxVx);
  assert.ok(superLimits.maxUpSpeed > heavy.maxUpSpeed);
  assert.ok(superLimits.maxSpeed > heavy.maxSpeed);
  const heavyUp = Math.abs(
    computeKnockbackVelocity(0, 0, 0, 0, 100000, 100, heavy).vy,
  );
  const superUp = Math.abs(
    computeKnockbackVelocity(0, 0, 0, 0, 100000, 100, superLimits).vy,
  );
  assert.ok(superUp > heavyUp * 1.05, `super подброс ${superUp} vs heavy ${heavyUp}`);
});

test('реальный TerrainMask: air-цепочка со старта остаётся в карте с запасом', () => {
  const mask = new TerrainMask();
  const surfaceAt = makeSurfaceSampler(mask);
  const tiers = [
    ['light', getKnockbackLimits(240, false)],
    ['medium', getKnockbackLimits(800, false)],
    ['heavy', getKnockbackLimits(1260, false)],
    ['super', getKnockbackLimits(800, true)],
  ];
  const minMargin = 30;
  for (const [name, limits] of tiers) {
    for (const startX of [TANK.playerX, TANK.enemyX]) {
      const direction = startX < WORLD_WIDTH / 2 ? -1 : 1;
      let velocity = { vx: 0, vy: 0 };
      for (let i = 0; i < 6; i += 1) {
        velocity = accumulateKnockbackVelocity(
          velocity,
          { vx: direction * 800, vy: -800 },
          limits,
        );
      }
      for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
        const flight = simulateTankFlight(surfaceAt, startX, velocity.vx, velocity.vy, dt);
        const label = `${name} chain start=${startX} dt=${dt.toFixed(4)}`;
        assert.equal(
          flight.kind,
          'LAND',
          `${label}: ${flight.kind} at x=${flight.x.toFixed(1)}`,
        );
        const margin = Math.min(flight.x, WORLD_WIDTH - flight.x);
        assert.ok(
          margin >= minMargin,
          `${label}: запас ${margin.toFixed(1)} < ${minMargin} (x=${flight.x.toFixed(1)})`,
        );
      }
    }
  }
});

test('PvP-пресеты на сгенерированных картах: со спавна импульсы не вылетают за карту', () => {
  const presets = ['hills', 'canyon', 'platforms', 'caverns'];
  const seeds = [1, 0x9e3779b1 >>> 0, 0x85ebca6b >>> 0];
  const tiers = [
    ['light', getKnockbackLimits(240, false)],
    ['medium', getKnockbackLimits(800, false)],
    ['heavy', getKnockbackLimits(1260, false)],
    ['super', getKnockbackLimits(800, true)],
  ];

  for (const preset of presets) {
    for (const seed of seeds) {
      const layout = generatePvpTerrain(preset, mulberry32(seed));
      const surfaceAt = makeSurfaceSampler(layout.mask);
      for (const spawn of [layout.spawnP1, layout.spawnP2]) {
        for (const direction of [-1, 1]) {
          for (const [name, limits] of tiers) {
            for (const [mode, cap] of Object.entries(limitSet(limits))) {
              for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
                const worst = worstImpulseFlight(surfaceAt, cap, spawn.x, direction, dt);
                const label = `${preset} seed=${seed} spawn=${spawn.x} dir=${direction} ${name} ${mode} dt=${dt.toFixed(4)}`;
                assert.notEqual(
                  worst.kind,
                  'WORLD_EDGE',
                  `${label}: вылет за карту x=${worst.x.toFixed(1)}`,
                );
                if (preset === 'platforms') {
                  // «Платформы» — острова над кислотой: падение в кислоту в разрыв
                  // является намеренной опасностью пресета, но не вылет за мир.
                  assert.ok(
                    worst.kind === 'LAND' || worst.kind === 'ACID',
                    `${label}: неожиданный исход ${worst.kind}`,
                  );
                } else {
                  assert.equal(
                    worst.kind,
                    'LAND',
                    `${label}: ${worst.kind} at x=${worst.x.toFixed(1)}`,
                  );
                }
              }
            }
          }
        }
      }
    }
  }
});

test('ring-out сохранён: с края x≈100/1400 вылет за карту, платформы роняют в кислоту', () => {
  const mask = new TerrainMask();
  const surfaceAt = makeSurfaceSampler(mask);
  const superLimits = getKnockbackLimits(800, true);
  const impulse = computeKnockbackVelocity(
    0,
    0,
    10,
    0,
    1260 * PVP_TUNING.superKnockbackMultiplier,
    110,
    superLimits,
  );
  const lateral = Math.abs(impulse.vx);
  const up = Math.max(0, -impulse.vy);
  assert.ok(lateral > 150 && up > 300, `импульс super ${lateral.toFixed(1)}/${up.toFixed(1)}`);

  const fromLeftEdge = simulateTankFlight(surfaceAt, 100, -lateral, -up, 1 / 60);
  const fromRightEdge = simulateTankFlight(surfaceAt, 1400, lateral, -up, 1 / 60);
  assert.equal(fromLeftEdge.kind, 'WORLD_EDGE');
  assert.ok(fromLeftEdge.x < 0, `x=${fromLeftEdge.x}`);
  assert.equal(fromRightEdge.kind, 'WORLD_EDGE');
  assert.ok(fromRightEdge.x > WORLD_WIDTH, `x=${fromRightEdge.x}`);

  const fromStart = simulateTankFlight(surfaceAt, TANK.playerX, -lateral, -up, 1 / 60);
  assert.equal(fromStart.kind, 'LAND', 'тот же импульс со старта остаётся на карте');

  const platforms = generatePvpTerrain('platforms', mulberry32(1));
  const platformsSurface = makeSurfaceSampler(platforms.mask);
  const drop = simulateTankFlight(platformsSurface, platforms.spawnP1.x, -lateral, -up, 1 / 60);
  assert.equal(drop.kind, 'ACID', 'остров «Платформы» сбрасывает в кислоту');
  assert.ok(drop.x > 0 && drop.x < WORLD_WIDTH);
});

test('computeKnockbackVelocity: детерминированность и конечные числа', () => {
  const args = [120, 300, 168, 286, 800, 100];
  const first = computeKnockbackVelocity(...args);
  const second = computeKnockbackVelocity(...args);
  assert.deepEqual(first, second);
  assert.ok(Number.isFinite(first.vx) && Number.isFinite(first.vy));
});

test('computeFallDamage: 0 при 0, отрицательном, NaN и ниже порога', () => {
  assert.ok(FALL_DAMAGE.minDistance > 0);
  assert.equal(computeFallDamage(0), 0);
  assert.equal(computeFallDamage(-10), 0);
  assert.equal(computeFallDamage(-1000), 0);
  assert.equal(computeFallDamage(Number.NaN), 0);
  assert.equal(computeFallDamage(FALL_DAMAGE.minDistance - 1), 0);
  assert.equal(
    computeFallDamage(FALL_DAMAGE.minDistance),
    0,
    'на пороге урона ещё нет',
  );
});

test('computeFallDamage: положительный целый урон выше порога, линейный рост и потолок', () => {
  const justAbove = computeFallDamage(FALL_DAMAGE.minDistance + 0.01);
  assert.ok(justAbove > 0);
  assert.ok(Number.isInteger(justAbove));
  assert.ok(justAbove >= FALL_DAMAGE.minDamage);
  assert.ok(justAbove <= FALL_DAMAGE.maxDamage);

  const expected = (distance) =>
    Math.min(
      FALL_DAMAGE.maxDamage,
      Math.max(
        FALL_DAMAGE.minDamage,
        Math.round(distance * FALL_DAMAGE.damagePerPixel),
      ),
    );

  for (const distance of [100, 120, 150, 200, 260]) {
    assert.equal(computeFallDamage(distance), expected(distance), `дистанция ${distance}`);
    assert.ok(Number.isInteger(computeFallDamage(distance)));
  }
  assert.ok(computeFallDamage(200) > computeFallDamage(150));

  // Монотонное неубывание на всей шкале, значения целые и в допустимых границах.
  let previous = 0;
  for (let distance = 0; distance <= 600; distance += 5) {
    const damage = computeFallDamage(distance);
    assert.ok(damage >= previous, `урон упал на дистанции ${distance}`);
    assert.ok(Number.isInteger(damage), `не целое на ${distance}`);
    assert.ok(damage >= 0 && damage <= FALL_DAMAGE.maxDamage);
    previous = damage;
  }

  assert.equal(computeFallDamage(10000), FALL_DAMAGE.maxDamage);
  assert.equal(computeFallDamage(Number.POSITIVE_INFINITY), FALL_DAMAGE.maxDamage);
});

test('isRingOut: граница кислоты acidTopY и реальные константы карты', () => {
  assert.equal(isRingOut(0, 100), false);
  assert.equal(isRingOut(99.999, 100), false);
  assert.equal(isRingOut(100, 100), true);
  assert.equal(isRingOut(100.001, 100), true);
  assert.equal(isRingOut(200, 100), true);

  const acidTop = TERRAIN.acidTopY;
  assert.ok(acidTop < GAME.height, 'зона кислоты должна быть внутри карты');
  assert.equal(isRingOut(terrainSurfaceSample(), acidTop), false);
  assert.equal(isRingOut(acidTop - 1, acidTop), false);
  assert.equal(isRingOut(acidTop, acidTop), true);
  assert.equal(isRingOut(GAME.height, acidTop), true);
});

function terrainSurfaceSample() {
  // Стартовая поверхность заведомо выше кислоты (см. terrainMask).
  return TERRAIN.rockTopY;
}

test('findBarrelsInBlast: только живые бочки в радиусе, включая край радиуса', () => {
  const barrels = [
    { id: 'a', x: 100, y: 100, radius: 15, alive: true },
    { id: 'b', x: 215, y: 100, radius: 15, alive: true }, // ровно 100 + 15
    { id: 'c', x: 215.1, y: 100, radius: 15, alive: true }, // чуть за границей
    { id: 'd', x: 100, y: 100, radius: 15, alive: false },
    { id: 'e', x: 0, y: 0, radius: 15, alive: true },
  ];

  const hit = findBarrelsInBlast(barrels, 100, 100, 100);
  assert.deepEqual(hit.map((barrel) => barrel.id), ['a', 'b']);
  assert.deepEqual(findBarrelsInBlast(barrels, 100, 100, 0), []);
  assert.deepEqual(findBarrelsInBlast(barrels, 100, 100, -10), []);
  assert.equal(barrels[3].alive, false, 'входные данные не меняются');
});

test('collectBarrelChain: цепочка без повторов и циклов, порядок BFS и радиус', () => {
  // Треугольник A-B-C: каждая бочка в радиусе цепочки (115) двух других,
  // первоначальный взрыв (радиус 35) задевает только A.
  const a = { id: 'a', x: 0, y: 0, radius: 15, alive: true };
  const b = { id: 'b', x: 80, y: 0, radius: 15, alive: true };
  const c = { id: 'c', x: 40, y: 70, radius: 15, alive: true };
  const far = { id: 'far', x: 900, y: 0, radius: 15, alive: true };
  const dead = { id: 'dead', x: 20, y: 0, radius: 15, alive: false };

  const chain = collectBarrelChain([a, b, c, far, dead], 0, 0, 35, 115);
  assert.deepEqual(chain.map((barrel) => barrel.id), ['a', 'b', 'c']);
  assert.equal(new Set(chain).size, 3, 'каждая бочка ровно один раз');
  assert.ok(!chain.includes(far), 'далёкая бочка не задета');
  assert.ok(!chain.includes(dead), 'мёртвая бочка пропущена');
  assert.equal(a.alive, true, 'чистая функция не мутирует alive');
});

test('collectBarrelChain: линейная цепочка и отсутствие детонации вне радиуса', () => {
  const a = { id: 'a', x: 0, y: 0, radius: 15, alive: true };
  const b = { id: 'b', x: 100, y: 0, radius: 15, alive: true };
  const c = { id: 'c', x: 200, y: 0, radius: 15, alive: true };
  const far = { id: 'far', x: 400, y: 0, radius: 15, alive: true };
  const barrels = [a, b, c, far];

  // Первый взрыв 50 + 15 = 65 задевает только A; цепочка (100 + 15 = 115) идёт A → B → C.
  const chain = collectBarrelChain(barrels, 0, 0, 50, 100);
  assert.deepEqual(chain.map((barrel) => barrel.id), ['a', 'b', 'c']);

  // Если цепочка выключена (радиус 0), взрывается только A из первичного радиуса.
  const single = collectBarrelChain(barrels, 0, 0, 50, 0);
  assert.deepEqual(single.map((barrel) => barrel.id), ['a']);

  // Порядок детерминирован.
  assert.deepEqual(
    collectBarrelChain(barrels, 0, 0, 50, 100).map((barrel) => barrel.id),
    ['a', 'b', 'c'],
  );
});

test('BARREL: стартовые бочки образуют цепочку и имеют корректный профиль взрыва', () => {
  assert.ok(BARREL.positions.length >= 2 && BARREL.positions.length <= 3);
  assert.ok(BARREL.radius > 0);
  assert.ok(BARREL.blastRadius > BARREL.radius);
  assert.ok(BARREL.craterRadius >= 70 && BARREL.craterRadius <= 88);
  assert.ok(BARREL.damage >= BARREL.splashMaxDamage);
  assert.ok(BARREL.splashMaxDamage > BARREL.splashMinDamage);
  assert.equal(BARREL.knockbackForce, 1140);

  // Пара соседних бочек (x ≈ 330 и 390) должна детонировать цепочкой,
  // а третья (x ≈ 690) — нет.
  const barrels = BARREL.positions.map((position, index) => ({
    id: index,
    x: position.x,
    y: 0,
    radius: BARREL.radius,
    alive: true,
  }));
  const chain = collectBarrelChain(
    barrels,
    barrels[0].x,
    0,
    BARREL.blastRadius,
    BARREL.blastRadius,
  );
  const ids = chain.map((barrel) => barrel.id);
  assert.deepEqual(ids, [0, 1]);
  assert.ok(WEAPONS.length >= 3);
});

test('большие цифры: бочки, ящики и падение масштабированы ×18, knockback прежний', () => {
  // Бочка: 55/40/10 ×18 → 990/720/180; радиусы и отброс не выросли.
  assert.equal(BARREL.damage, 990);
  assert.equal(BARREL.splashMaxDamage, 720);
  assert.equal(BARREL.splashMinDamage, 180);
  assert.equal(BARREL.blastRadius, 100);
  assert.equal(BARREL.craterRadius, 80);
  assert.equal(BARREL.knockbackForce, 1140);

  // Ящик: 25/20/5 ×18 → 450/360/90; радиус/кратер/отброс прежние.
  assert.equal(CRATE.damage, 450);
  assert.equal(CRATE.splashMaxDamage, 360);
  assert.equal(CRATE.splashMinDamage, 90);
  assert.equal(CRATE.blastRadius, 64);
  assert.equal(CRATE.craterRadius, 52);
  assert.equal(CRATE.knockbackForce, 600);
  assert.equal(CRATE.medkitHeal, 450);

  // Урон от падения: 0.15/5/40 ×18 → 2.7/90/720, дистанция порога не изменилась.
  assert.equal(FALL_DAMAGE.minDistance, 90);
  assert.ok(Math.abs(FALL_DAMAGE.damagePerPixel - 2.7) < 1e-9);
  assert.equal(FALL_DAMAGE.minDamage, 90);
  assert.equal(FALL_DAMAGE.maxDamage, 720);
  assert.equal(computeFallDamage(90), 0);
  assert.equal(computeFallDamage(100), 270);
  assert.equal(computeFallDamage(10000), 720);
});
