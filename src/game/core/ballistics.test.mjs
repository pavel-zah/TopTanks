// Unit-тесты чистой баллистики TopTanks (встроенный node --test, без зависимостей).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_BEHAVIOR, AIM, PROJECTILE, WIND, WORLD_WIDTH } from '../constants.ts';
import {
  computeLaunchVelocity,
  generateWind,
  reflectVelocity,
  stepProjectile,
  windAcceleration,
} from './ballistics.ts';
import { barrelDirection, sideFacing } from './tankAim.ts';

/** Детерминированный генератор чисел [0, 1) (LCG) для проверок без Math.random. */
function createRandom(seed = 123456789) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/** random() из заранее заданной последовательности; лишний вызов — ошибка теста. */
function sequenceRandom(values) {
  let index = 0;
  const random = () => {
    if (index >= values.length) {
      throw new Error(`random() вызван лишний раз (задано ${values.length})`);
    }
    const value = values[index];
    index += 1;
    return value;
  };
  random.calls = () => index;
  return random;
}

function assertClose(actual, expected, epsilon = 1e-9, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

test('windAcceleration: ветер влияет только на оружие с affectedByWind', () => {
  assert.equal(windAcceleration(10, false), 0);
  assert.equal(windAcceleration(-10, false), 0);
  assert.equal(windAcceleration(0, false), 0);
  assert.equal(windAcceleration(0, true), 0);
  assert.equal(windAcceleration(10, true), 10 * WIND.accelPerUnit);
  assert.equal(windAcceleration(-7, true), -7 * WIND.accelPerUnit);
  assert.equal(windAcceleration(WIND.min, true), WIND.min * WIND.accelPerUnit);
  assert.equal(windAcceleration(WIND.max, true), WIND.max * WIND.accelPerUnit);
});

test('computeLaunchVelocity: 50°/50 совпадает с прежней формулой для игрока и врага', () => {
  const speed =
    PROJECTILE.minSpeed +
    (50 / AIM.maxPower) * (PROJECTILE.maxSpeed - PROJECTILE.minSpeed);
  const radians = (50 * Math.PI) / 180;

  const player = computeLaunchVelocity('player', 50, 50);
  assertClose(player.vx, Math.cos(-radians) * speed, 1e-9, 'player.vx');
  assertClose(player.vy, Math.sin(-radians) * speed, 1e-9, 'player.vy');
  assert.ok(player.vx > 0 && player.vy < 0, 'игрок стреляет вправо-вверх');

  const enemy = computeLaunchVelocity('enemy', 50, 50);
  assertClose(enemy.vx, Math.cos(Math.PI + radians) * speed, 1e-9, 'enemy.vx');
  assertClose(enemy.vy, Math.sin(Math.PI + radians) * speed, 1e-9, 'enemy.vy');
  assert.ok(enemy.vx < 0 && enemy.vy < 0, 'враг стреляет влево-вверх');

  // Зеркальность: враг — та же скорость по модулю, vx противоположен.
  assertClose(enemy.vx, -player.vx, 1e-9, 'зеркальный vx');
  assertClose(enemy.vy, player.vy, 1e-9, 'зеркальный vy');
  assertClose(Math.hypot(player.vx, player.vy), speed, 1e-9, 'модуль скорости игрока');
  assertClose(Math.hypot(enemy.vx, enemy.vy), speed, 1e-9, 'модуль скорости врага');
});

test('computeLaunchVelocity: используется barrelDirection, зеркальность на всём диапазоне', () => {
  for (const angle of [AIM.minAngleHitscan, AIM.minAngle, 30, 50, AIM.maxAngle]) {
    for (const power of [AIM.minPower, 50, AIM.maxPower]) {
      const player = computeLaunchVelocity('player', angle, power);
      const enemy = computeLaunchVelocity('enemy', angle, power);
      const dirP = barrelDirection(1, angle);
      const dirE = barrelDirection(-1, angle);
      const speedP = Math.hypot(player.vx, player.vy);
      const speedE = Math.hypot(enemy.vx, enemy.vy);

      assertClose(player.vx, dirP.x * speedP, 1e-9, `player vx ${angle}/${power}`);
      assertClose(player.vy, dirP.y * speedP, 1e-9, `player vy ${angle}/${power}`);
      assertClose(enemy.vx, dirE.x * speedE, 1e-9, `enemy vx ${angle}/${power}`);
      assertClose(enemy.vy, dirE.y * speedE, 1e-9, `enemy vy ${angle}/${power}`);
      assertClose(enemy.vx, -player.vx, 1e-9, `зеркальный vx ${angle}/${power}`);
      assertClose(enemy.vy, player.vy, 1e-9, `зеркальный vy ${angle}/${power}`);
      assertClose(speedE, speedP, 1e-9, `равный модуль ${angle}/${power}`);
      assert.equal(sideFacing('player'), 1);
      assert.equal(sideFacing('enemy'), -1);
    }
  }
});

test('computeLaunchVelocity: отрицательный угол -30° направляет снаряд вниз у обеих сторон', () => {
  assert.equal(AIM.minAngle, -30);
  for (const side of ['player', 'enemy']) {
    const velocity = computeLaunchVelocity(side, AIM.minAngle, 70);
    const dir = barrelDirection(sideFacing(side), AIM.minAngle);
    const speed = Math.hypot(velocity.vx, velocity.vy);
    assert.ok(velocity.vy > 0, `${side}: при -30° vy направлена вниз`);
    assert.ok(dir.y > 0, `${side}: ствол направлен вниз`);
    assertClose(velocity.vy / speed, dir.y, 1e-12, `${side}: доля vy вниз`);
    if (side === 'player') {
      assert.ok(velocity.vx > 0, 'игрок стреляет вправо-вниз');
    } else {
      assert.ok(velocity.vx < 0, 'враг стреляет влево-вниз');
    }
    // Первый шаг симуляции без ветра уходит вниз по экранной Y.
    const motion = { x: 100, y: 200, vx: velocity.vx, vy: velocity.vy };
    stepProjectile(motion, 0.01, { gravity: PROJECTILE.gravity, windAcceleration: 0 });
    assert.ok(motion.y > 200, `${side}: снаряд на первом шаге идёт вниз`);
  }
});

test('computeLaunchVelocity: скорость растёт с мощностью, границы угла/силы не ломают', () => {
  const speedOf = (velocity) => Math.hypot(velocity.vx, velocity.vy);
  const low = speedOf(computeLaunchVelocity('player', 45, AIM.minPower));
  const mid = speedOf(computeLaunchVelocity('player', 45, 50));
  const high = speedOf(computeLaunchVelocity('player', 45, AIM.maxPower));
  assert.ok(low < mid && mid < high, 'скорость должна расти с мощностью');

  const expectedMin =
    PROJECTILE.minSpeed +
    (AIM.minPower / AIM.maxPower) * (PROJECTILE.maxSpeed - PROJECTILE.minSpeed);
  assertClose(low, expectedMin, 1e-9, 'минимальная сила');
  assertClose(high, PROJECTILE.maxSpeed, 1e-9, 'максимальная сила');

  for (const side of ['player', 'enemy']) {
    for (const angle of [AIM.minAngle, AIM.maxAngle]) {
      for (const power of [AIM.minPower, AIM.maxPower]) {
        const velocity = computeLaunchVelocity(side, angle, power);
        assert.ok(Number.isFinite(velocity.vx), `vx finite: ${side} ${angle} ${power}`);
        assert.ok(Number.isFinite(velocity.vy), `vy finite: ${side} ${angle} ${power}`);
        const speed = speedOf(velocity);
        assert.ok(
          speed >= PROJECTILE.minSpeed - 1e-9 && speed <= PROJECTILE.maxSpeed + 1e-9,
          `скорость в пределах [minSpeed, maxSpeed]: ${speed}`,
        );
        if (angle < 0) {
          assert.ok(velocity.vy > 0, 'при отрицательном угле vy направлена вниз');
        } else if (angle > 0) {
          assert.ok(velocity.vy < 0, 'при положительном угле vy направлена вверх');
        }
        if (side === 'player') {
          assert.ok(velocity.vx > 0, 'игрок всегда стреляет вправо');
        } else {
          assert.ok(velocity.vx < 0, 'враг всегда стреляет влево');
        }
      }
    }
  }
});

test('баллистика: максимальный выстрел уверенно достаёт через весь мир даже со встречным ветром', () => {
  const dt = 1 / 240;
  const startX = 80;
  const startY = 440;
  const groundY = 520;

  function flightRange(angle, power, wind) {
    const velocity = computeLaunchVelocity('player', angle, power);
    const motion = { x: startX, y: startY, vx: velocity.vx, vy: velocity.vy };
    const modifiers = {
      gravity: PROJECTILE.gravity,
      windAcceleration: windAcceleration(wind, true),
    };
    let t = 0;
    while (t < 12) {
      stepProjectile(motion, dt, modifiers);
      t += dt;
      if (motion.x >= WORLD_WIDTH) {
        return { x: WORLD_WIDTH, time: t, reachedEdge: true };
      }
      if (motion.y >= groundY && motion.vy > 0) {
        return { x: motion.x, time: t, reachedEdge: false };
      }
    }
    return { x: motion.x, time: t, reachedEdge: false };
  }

  for (const angle of [45, 50, 55]) {
    for (const wind of [0, WIND.min]) {
      const result = flightRange(angle, AIM.maxPower, wind);
      assert.ok(
        result.reachedEdge || result.x >= WORLD_WIDTH - 80,
        `угол ${angle}°, ветер ${wind}: дальность ${result.x.toFixed(0)} px`,
      );
    }
  }

  // Даже самая высокая дуга на максимуме укладывается в окно симуляции бота.
  const highArc = flightRange(85, AIM.maxPower, 0);
  assert.ok(
    highArc.time <= AI_BEHAVIOR.simStepSec * AI_BEHAVIOR.simMaxSteps,
    `полёт ${highArc.time.toFixed(2)} с дольше симуляции бота`,
  );
});

test('stepProjectile: без ветра совпадает с ручным шагом и прежним циклом', () => {
  const motion = { x: 10, y: 20, vx: 30, vy: -40 };
  const result = stepProjectile(motion, 0.1, { gravity: 520, windAcceleration: 0 });
  assert.equal(result, undefined, 'шаг мутирует объект и ничего не возвращает');
  assertClose(motion.vx, 30, 1e-12, 'vx');
  assertClose(motion.vy, 12, 1e-12, 'vy');
  assertClose(motion.x, 13, 1e-12, 'x');
  assertClose(motion.y, 21.2, 1e-12, 'y');

  // Длинный полёт: шаг в точности повторяет прежний цикл из GameScene.
  const stepped = { x: 100, y: 300, vx: 240, vy: -320 };
  const legacy = { x: 100, y: 300, vx: 240, vy: -320 };
  const dt = 0.016;
  for (let i = 0; i < 150; i += 1) {
    stepProjectile(stepped, dt, { gravity: PROJECTILE.gravity, windAcceleration: 0 });
    legacy.vy += PROJECTILE.gravity * dt;
    legacy.x += legacy.vx * dt;
    legacy.y += legacy.vy * dt;
  }
  assert.deepEqual(stepped, legacy);

  // windAcceleration = 0 (в т.ч. от ветра 0) даёт ту же траекторию.
  const withZeroWind = { x: 100, y: 300, vx: 240, vy: -320 };
  for (let i = 0; i < 150; i += 1) {
    stepProjectile(withZeroWind, dt, {
      gravity: PROJECTILE.gravity,
      windAcceleration: windAcceleration(0, true),
    });
  }
  assert.deepEqual(withZeroWind, legacy);
});

test('stepProjectile: ветер меняет X в нужную сторону и не меняет vy', () => {
  const dt = 0.05;
  const noWind = { x: 0, y: 0, vx: 100, vy: -200 };
  const tailWind = { x: 0, y: 0, vx: 100, vy: -200 };
  const headWind = { x: 0, y: 0, vx: 100, vy: -200 };
  const tailAccel = windAcceleration(10, true);
  const headAccel = windAcceleration(-10, true);

  stepProjectile(noWind, dt, { gravity: 520, windAcceleration: 0 });
  stepProjectile(tailWind, dt, { gravity: 520, windAcceleration: tailAccel });
  stepProjectile(headWind, dt, { gravity: 520, windAcceleration: headAccel });

  assert.equal(tailWind.vy, noWind.vy, 'попутный ветер не меняет vy');
  assert.equal(headWind.vy, noWind.vy, 'встречный ветер не меняет vy');
  assert.equal(tailWind.y, noWind.y, 'попутный ветер не меняет y');
  assert.equal(headWind.y, noWind.y, 'встречный ветер не меняет y');

  assert.ok(tailWind.vx > noWind.vx, 'попутный ветер ускоряет вправо');
  assert.ok(headWind.vx < noWind.vx, 'встречный ветер ускоряет влево');
  assert.ok(tailWind.x > noWind.x, 'попутный ветер сносит вправо');
  assert.ok(headWind.x < noWind.x, 'встречный ветер сносит влево');

  // Точный ручной шаг: vx += a*dt до интегрирования X.
  assertClose(tailWind.vx, 100 + tailAccel * dt, 1e-9, 'vx с ветром');
  assertClose(tailWind.x, (100 + tailAccel * dt) * dt, 1e-9, 'x с ветром');
  assertClose(headWind.vx, 100 + headAccel * dt, 1e-9, 'vx против ветра');
  assertClose(headWind.x, (100 + headAccel * dt) * dt, 1e-9, 'x против ветра');
});

test('stepProjectile: полный ветер ±10 отклоняет типичный выстрел на 40–80 px', () => {
  const flightTime = 1.7;
  const dt = 1 / 240;
  const steps = Math.round(flightTime / dt);

  function fly(accel) {
    const velocity = computeLaunchVelocity('player', 50, 50);
    const motion = { x: 0, y: 0, vx: velocity.vx, vy: velocity.vy };
    const modifiers = { gravity: PROJECTILE.gravity, windAcceleration: accel };
    for (let i = 0; i < steps; i += 1) {
      stepProjectile(motion, dt, modifiers);
    }
    return motion;
  }

  const zero = fly(0);
  const tail = fly(windAcceleration(WIND.max, true));
  const head = fly(windAcceleration(WIND.min, true));

  assertClose(tail.y, zero.y, 1e-9, 'ветер не меняет высоту');
  assertClose(head.y, zero.y, 1e-9, 'ветер не меняет высоту');
  const tailShift = tail.x - zero.x;
  const headShift = zero.x - head.x;
  assert.ok(tailShift >= 40 && tailShift <= 80, `снос попутным ветром: ${tailShift} px`);
  assert.ok(headShift >= 40 && headShift <= 80, `снос встречным ветром: ${headShift} px`);
});

test('stepProjectile: детерминированность и мутация переданного объекта', () => {
  const modifiers = {
    gravity: PROJECTILE.gravity,
    windAcceleration: windAcceleration(-6, true),
  };
  const a = { x: 12, y: 34, vx: 250, vy: -300 };
  const b = { x: 12, y: 34, vx: 250, vy: -300 };
  for (let i = 0; i < 200; i += 1) {
    stepProjectile(a, 0.02, modifiers);
    stepProjectile(b, 0.02, modifiers);
  }
  assert.deepEqual(a, b);

  const target = { x: 12, y: 34, vx: 250, vy: -300 };
  const returned = stepProjectile(target, 0.02, modifiers);
  assert.equal(returned, undefined);
  assert.notEqual(target.x, 12);
  assert.notEqual(target.y, 34);
});

test('reflectVelocity: отражает vy, гасит vx и vy на restitution, включая границы', () => {
  assert.deepEqual(reflectVelocity(100, 80, 0.5), { vx: 50, vy: -40 });
  assert.deepEqual(reflectVelocity(100, -80, 0.5), { vx: 50, vy: 40 });
  assert.deepEqual(reflectVelocity(100, 80, 1), { vx: 100, vy: -80 });
  assert.deepEqual(reflectVelocity(100, 80, 0), { vx: 0, vy: 0 });
  assert.deepEqual(reflectVelocity(0, 0, 0.5), { vx: 0, vy: 0 });
  assert.deepEqual(reflectVelocity(-60, 30, 0.25), { vx: -15, vy: -7.5 });
});

test('generateWind: диапазон −10…+10, целые и анти-повтор на длинной серии', () => {
  const random = createRandom(42);
  const positions = [40, 300, 750, 1200, WORLD_WIDTH - 40];
  let previous = null;

  for (let i = 0; i < 600; i += 1) {
    const wind = generateWind(previous, positions[i % positions.length], WORLD_WIDTH, random);
    assert.ok(Number.isInteger(wind), `ветер не целый: ${wind}`);
    assert.ok(wind >= WIND.min && wind <= WIND.max, `ветер вне диапазона: ${wind}`);
    if (previous !== null) {
      assert.notEqual(wind, previous, `повтор ветра ${previous} на шаге ${i}`);
    }
    previous = wind;
  }
});

test('generateWind: детерминированность при одинаковой последовательности random', () => {
  function run() {
    const random = createRandom(987654321);
    const history = [];
    let previous = null;
    for (let i = 0; i < 120; i += 1) {
      const activeX = i % 2 === 0 ? 60 : WORLD_WIDTH - 60;
      const wind = generateWind(previous, activeX, WORLD_WIDTH, random);
      history.push(wind);
      previous = wind;
    }
    return history;
  }
  assert.deepEqual(run(), run());
});

test('generateWind: у левого края ветер «наружу» с шансом заменяется ветром к центру', () => {
  // 0.05 → базовый ветер −9 (влево, наружу); 0.0 < 0.65 → bias; 0.0 → +1.
  const biasedRandom = sequenceRandom([0.05, 0, 0]);
  const wind = generateWind(null, 60, WORLD_WIDTH, biasedRandom);
  assert.equal(wind, 1);
  assert.ok(wind > 0, 'ветер должен дуть к центру (вправо)');
  assert.equal(biasedRandom.calls(), 3);

  // Порог не сработал: 0.99 >= 0.65 → остаётся ветер «наружу» (−9), лишних вызовов нет.
  const unbiasedRandom = sequenceRandom([0.05, 0.99]);
  assert.equal(generateWind(null, 60, WORLD_WIDTH, unbiasedRandom), -9);
  assert.equal(unbiasedRandom.calls(), 2);
});

test('generateWind: у правого края ветер «наружу» заменяется ветром влево (зеркально)', () => {
  // 0.99 → базовый ветер +10 (вправо, наружу); 0.0 < 0.65 → bias; 0.99 → −1.
  const biasedRandom = sequenceRandom([0.99, 0, 0.99]);
  const wind = generateWind(null, WORLD_WIDTH - 60, WORLD_WIDTH, biasedRandom);
  assert.equal(wind, -1);
  assert.ok(wind < 0, 'ветер должен дуть к центру (влево)');
  assert.equal(biasedRandom.calls(), 3);
});

test('generateWind: bias работает только в пределах edgeMargin', () => {
  // activeX = edgeMargin + 1 — уже не край: ветер «наружу» остаётся, второй вызов не нужен.
  const insideRandom = sequenceRandom([0.05]);
  assert.equal(generateWind(null, WIND.edgeMargin + 1, WORLD_WIDTH, insideRandom), -9);
  assert.equal(insideRandom.calls(), 1);

  // activeX = edgeMargin — ещё край: срабатывает порог и bias.
  const leftEdgeRandom = sequenceRandom([0.05, 0, 0]);
  assert.equal(generateWind(null, WIND.edgeMargin, WORLD_WIDTH, leftEdgeRandom), 1);
  assert.equal(leftEdgeRandom.calls(), 3);

  // Справа граница: WORLD_WIDTH − 140 — край, WORLD_WIDTH − 141 — уже нет.
  const rightEdgeRandom = sequenceRandom([0.99, 0, 0]);
  assert.equal(
    generateWind(null, WORLD_WIDTH - WIND.edgeMargin, WORLD_WIDTH, rightEdgeRandom),
    -10,
  );
  const rightInsideRandom = sequenceRandom([0.99]);
  assert.equal(
    generateWind(null, WORLD_WIDTH - WIND.edgeMargin - 1, WORLD_WIDTH, rightInsideRandom),
    10,
  );
});

test('generateWind: анти-повтор соблюдается вместе с bias и в центре', () => {
  // Слева previousWind = +1; база −9 (наружу), bias включён, первое значение +1 совпало
  // с прошлым ветром → выбор из [1..10] без +1 даёт +2.
  const biasRandom = sequenceRandom([0.05, 0, 0, 0]);
  const biasWind = generateWind(1, 60, WORLD_WIDTH, biasRandom);
  assert.equal(biasWind, 2);
  assert.notEqual(biasWind, 1);
  assert.equal(biasRandom.calls(), 4);

  // Центр: база −9 совпала с previousWind = −9 → выбор из диапазона без −9 даёт −10.
  const centerRandom = sequenceRandom([0.05, 0]);
  const centerWind = generateWind(-9, WORLD_WIDTH / 2, WORLD_WIDTH, centerRandom);
  assert.equal(centerWind, -10);
  assert.notEqual(centerWind, -9);
  assert.equal(centerRandom.calls(), 2);

  // previousWind вне диапазона не совпадает ни с чем и не тратит лишний вызов.
  const outsideRandom = sequenceRandom([0.05]);
  assert.equal(generateWind(99, WORLD_WIDTH / 2, WORLD_WIDTH, outsideRandom), -9);
  assert.equal(outsideRandom.calls(), 1);
});

test('generateWind: крайние значения random не ломают диапазон и анти-повтор', () => {
  assert.equal(generateWind(null, WORLD_WIDTH / 2, WORLD_WIDTH, () => 0), WIND.min);
  assert.equal(generateWind(null, WORLD_WIDTH / 2, WORLD_WIDTH, () => 1), WIND.max);
  const wind = generateWind(WIND.max, WORLD_WIDTH / 2, WORLD_WIDTH, () => 1);
  assert.equal(wind, WIND.max - 1);
});
