// Unit-тесты чистой логики урона/физики TopTanks (node --test, без зависимостей).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { BARREL, FALL_DAMAGE, GAME, KNOCKBACK, TERRAIN } from '../constants.ts';
import { WEAPONS, getWeaponConfig } from '../configs/weapons.ts';
import {
  collectBarrelChain,
  computeFallDamage,
  computeKnockbackVelocity,
  findBarrelsInBlast,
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

test('computeKnockbackVelocity: направление по X — от эпицентра к танку, симметрия', () => {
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
  // Подброс не больше горизонтальной составляющей: (0, -liftScale) поверх направления.
  assertClose(Math.abs(right.vy), right.vx * KNOCKBACK.liftScale, 1e-9, 'liftScale');
});

test('computeKnockbackVelocity: при нулевом расстоянии — строго вверх', () => {
  const velocity = computeKnockbackVelocity(250, 250, 250, 250, 320, 100);
  assert.equal(velocity.vx, 0);
  assert.ok(velocity.vy < 0, 'vy направлен вверх');
  assertClose(
    Math.abs(velocity.vy),
    Math.min(320 * KNOCKBACK.velocityScale * (1 + KNOCKBACK.liftScale), KNOCKBACK.maxSpeed),
    1e-9,
    'вертикальный импульс в центре',
  );
});

test('computeKnockbackVelocity: танк выше эпицентра получает более сильный подброс', () => {
  const sameHeight = computeKnockbackVelocity(0, 0, 50, 0, 320, 100);
  const above = computeKnockbackVelocity(0, 0, 0, -50, 320, 100);
  const below = computeKnockbackVelocity(0, 0, 0, 50, 320, 100);

  assert.ok(sameHeight.vy < 0, 'на уровне — вверх');
  assert.ok(above.vy < 0, 'выше эпицентра — вверх');
  assert.ok(above.vy < sameHeight.vy, 'выше эпицентра подброс сильнее');
  assert.ok(below.vy > 0, 'ниже эпицентра толкает вниз');

  // Для цели на той же высоте горизонтальная скорость равна полной скорости импульса.
  const expectedSpeed = 320 * KNOCKBACK.velocityScale * (1 - 50 / 100);
  assertClose(sameHeight.vx, expectedSpeed, 1e-9, 'vx на середине радиуса');
});

test('computeKnockbackVelocity: линейное затухание от центра к краю радиуса', () => {
  const radius = 100;
  const points = [0, 10, 25, 50, 75, 90, 100];
  let previousMagnitude = Number.POSITIVE_INFINITY;

  for (const distance of points) {
    const velocity = computeKnockbackVelocity(0, 0, distance, 0, 320, radius);
    const magnitude = Math.hypot(velocity.vx, velocity.vy);
    assert.ok(
      magnitude <= previousMagnitude + 1e-9,
      `модуль скорости вырос на расстоянии ${distance}`,
    );
    previousMagnitude = magnitude;

    if (distance > 0 && distance < radius) {
      const expectedSpeed = 320 * KNOCKBACK.velocityScale * (1 - distance / radius);
      assertClose(velocity.vx, expectedSpeed, 1e-9, `скорость на расстоянии ${distance}`);
      assertClose(velocity.vy, -expectedSpeed * KNOCKBACK.liftScale, 1e-9, `vy на ${distance}`);
    }
  }

  const nearCenter = computeKnockbackVelocity(0, 0, 1, 0, 320, radius);
  const middle = computeKnockbackVelocity(0, 0, 50, 0, 320, radius);
  const nearEdge = computeKnockbackVelocity(0, 0, 99, 0, 320, radius);
  assert.ok(nearCenter.vx > middle.vx, 'центр сильнее середины');
  assert.ok(middle.vx > nearEdge.vx, 'середина сильнее края');
  assert.ok(nearEdge.vx > 0, 'у края импульс ещё положительный');
  assertZeroVelocity(
    computeKnockbackVelocity(0, 0, radius, 0, 320, radius),
    'на границе импульс 0',
  );
});

test('computeKnockbackVelocity: сила масштабируется knockbackForce оружий', () => {
  const bazooka = weaponById('bazooka');
  const grenade = weaponById('grenade');
  const shotgun = weaponById('shotgun');
  assert.equal(bazooka.knockbackForce, 320);
  assert.equal(grenade.knockbackForce, 260);
  assert.equal(shotgun.knockbackForce, 80);

  // Одинаковая геометрия и радиус, чтобы сравнить только knockbackForce.
  const radius = 100;
  const forceOf = (force) => {
    const velocity = computeKnockbackVelocity(0, 0, 20, 0, force, radius);
    assert.ok(Math.hypot(velocity.vx, velocity.vy) > 0);
    return velocity.vx;
  };
  const bazookaVx = forceOf(bazooka.knockbackForce);
  const grenadeVx = forceOf(grenade.knockbackForce);
  const shotgunVx = forceOf(shotgun.knockbackForce);

  assert.ok(bazookaVx > grenadeVx && grenadeVx > shotgunVx);
  assertClose(bazookaVx / shotgunVx, 320 / 80, 1e-9, 'отношение сил базука/дробовик');
  assertClose(grenadeVx / shotgunVx, 260 / 80, 1e-9, 'отношение сил граната/дробовик');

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

test('computeKnockbackVelocity: максимум скорости и детерминированность', () => {
  assert.ok(KNOCKBACK.gravity > 0);
  assert.ok(KNOCKBACK.velocityScale > 0);
  assert.ok(KNOCKBACK.liftScale > 0);
  assert.ok(KNOCKBACK.maxSpeed > 0);

  const hugeForce = computeKnockbackVelocity(0, 0, 0, 0, 100000, 100);
  assert.ok(Math.hypot(hugeForce.vx, hugeForce.vy) <= KNOCKBACK.maxSpeed + 1e-9);

  const hugeSide = computeKnockbackVelocity(0, 0, 10, 0, 100000, 100);
  assert.ok(Math.hypot(hugeSide.vx, hugeSide.vy) <= KNOCKBACK.maxSpeed + 1e-9);

  const args = [120, 300, 168, 286, 380, 100];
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
  assert.ok(BARREL.craterRadius > 0);
  assert.ok(BARREL.damage >= BARREL.splashMaxDamage);
  assert.ok(BARREL.splashMaxDamage > BARREL.splashMinDamage);
  assert.ok(BARREL.knockbackForce > 0);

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
