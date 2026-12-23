// Юнит-тесты чистой логики виртуальных стиков (node --test, без Phaser/DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import { AIM, VIRTUAL_STICK } from '../constants.ts';
import {
  aimFromStick,
  clampStickOffset,
  evaluateStick,
  isPointInStickZone,
  stickMoveDirection,
  stickOffsetFromAim,
} from './virtualSticks.ts';

const AIM_OPTS = {
  maxRadius: 40,
  deadZone: VIRTUAL_STICK.deadZone,
  minAngle: AIM.minAngle,
  maxAngle: AIM.maxAngle,
  minPower: AIM.minPower,
  maxPower: AIM.maxPower,
};

function assertClose(actual, expected, epsilon = 1e-6, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

test('clampStickOffset: ограничивает ход ручки радиусом и устойчив к мусору', () => {
  assert.deepEqual(clampStickOffset(0, 0, 40), { dx: 0, dy: 0, rawMagnitude: 0 });
  const inside = clampStickOffset(12, -9, 40); // длина 15
  assertClose(inside.dx, 12);
  assertClose(inside.dy, -9);
  assertClose(inside.rawMagnitude, 15 / 40);

  const outside = clampStickOffset(300, 400, 40); // длина 500 → 40 по тому же лучу
  assertClose(Math.hypot(outside.dx, outside.dy), 40);
  assertClose(outside.dx, 24);
  assertClose(outside.dy, 32);
  assertClose(outside.rawMagnitude, 1);

  const diagonal = clampStickOffset(40, 40, 40);
  assertClose(diagonal.dx, Math.SQRT1_2 * 40);
  assertClose(diagonal.dy, Math.SQRT1_2 * 40);
  assertClose(diagonal.rawMagnitude, 1);

  assert.deepEqual(clampStickOffset(10, 10, 0), { dx: 0, dy: 0, rawMagnitude: 0 });
  assert.deepEqual(clampStickOffset(10, 10, -5), { dx: 0, dy: 0, rawMagnitude: 0 });
  assert.deepEqual(clampStickOffset(Number.NaN, 10, 40), { dx: 0, dy: 10, rawMagnitude: 0.25 });
  assert.deepEqual(clampStickOffset(10, Number.POSITIVE_INFINITY, 40), {
    dx: 10,
    dy: 0,
    rawMagnitude: 0.25,
  });
  assert.deepEqual(clampStickOffset(Number.NaN, Number.NEGATIVE_INFINITY, 40), {
    dx: 0,
    dy: 0,
    rawMagnitude: 0,
  });
  assert.deepEqual(clampStickOffset(10, 10, Number.NaN), { dx: 0, dy: 0, rawMagnitude: 0 });
});

test('evaluateStick: мёртвая зона, плавная магнитуда и сохранение направления', () => {
  const radius = 40;
  const dz = VIRTUAL_STICK.deadZone;

  const center = evaluateStick(0, 0, radius, dz);
  assert.deepEqual(center, { active: false, x: 0, y: 0, magnitude: 0 });

  // Внутри мёртвой зоны и ровно на её границе — нейтраль.
  assert.equal(evaluateStick(radius * dz * 0.5, 0, radius, dz).active, false);
  assert.equal(evaluateStick(radius * dz, 0, radius, dz).active, false);

  // Сразу за мёртвой зоной магнитуда начинается с нуля.
  const justOut = evaluateStick(radius * (dz + 0.01), 0, radius, dz);
  assert.equal(justOut.active, true);
  assert.ok(justOut.magnitude > 0 && justOut.magnitude < 0.05);
  assert.ok(justOut.x > 0 && justOut.y === 0);

  // Половина пути после мёртвой зоны → магнитуда 0.5 по направлению.
  const halfway = evaluateStick(radius * (dz + (1 - dz) * 0.5), 0, radius, dz);
  assertClose(halfway.magnitude, 0.5);
  assertClose(halfway.x, 0.5);
  assertClose(halfway.y, 0);

  const full = evaluateStick(3 * radius, 4 * radius, radius, dz);
  assertClose(full.magnitude, 1);
  assertClose(full.x, 0.6);
  assertClose(full.y, 0.8);
  assertClose(Math.hypot(full.x, full.y), 1);

  // Нулевая мёртвая зона: любой сдвиг активен; огромная мёртвая зона ограничена 0.95.
  assert.equal(evaluateStick(1, 0, radius, 0).active, true);
  assertClose(evaluateStick(1, 0, radius, 0).magnitude, 1 / radius);
  assert.equal(evaluateStick(radius * 0.95, 0, radius, 5).active, false);
  assert.equal(evaluateStick(radius, 0, radius, 5).active, true);
  assert.equal(evaluateStick(Number.NaN, Number.NaN, radius, dz).active, false);
});

test('stickMoveDirection: горизонталь → влево/вправо с мёртвой зоной', () => {
  const dz = VIRTUAL_STICK.moveDeadZone;
  assert.equal(stickMoveDirection(-1, dz), -1);
  assert.equal(stickMoveDirection(1, dz), 1);
  assert.equal(stickMoveDirection(0, dz), 0);
  assert.equal(stickMoveDirection(dz, dz), 0);
  assert.equal(stickMoveDirection(-dz, dz), 0);
  assert.equal(stickMoveDirection(dz + 0.01, dz), 1);
  assert.equal(stickMoveDirection(-dz - 0.01, dz), -1);
  // Без мёртвой зоны любой знак задаёт направление.
  assert.equal(stickMoveDirection(-0.01, 0), -1);
  assert.equal(stickMoveDirection(0.01, 0), 1);
  assert.equal(stickMoveDirection(0, 0), 0);
  // Значения за пределами [-1, 1] и мусор не ломают направление.
  assert.equal(stickMoveDirection(50, dz), 1);
  assert.equal(stickMoveDirection(-50, dz), -1);
  assert.equal(stickMoveDirection(Number.NaN, dz), 0);
  assert.equal(stickMoveDirection(0.5, Number.NaN), 1);
});

test('aimFromStick: направление → угол с клампом, длина → сила, мёртвая зона', () => {
  const opts = AIM_OPTS;
  const radius = opts.maxRadius;
  const dz = opts.deadZone;

  // В мёртвой зоне прицел не меняется.
  assert.equal(aimFromStick(0, 0, opts), null);
  assert.equal(aimFromStick(radius * dz, 0, opts), null);
  assert.equal(aimFromStick(0, -radius * dz, opts), null);

  // Полное отклонение вправо: направление 0°, но minAngle=5° зажимает угол.
  const right = aimFromStick(radius * 2, 0, opts);
  assert.ok(right);
  assertClose(right.angle, AIM.minAngle);
  assert.equal(right.power, AIM.maxPower);
  assertClose(right.magnitude, 1);

  // Вверх-вправо 45°: угол 45°, при полном ходе — максимальная сила.
  const upRight = aimFromStick(radius * 3, -radius * 3, opts);
  assert.ok(upRight);
  assertClose(upRight.angle, 45, 1e-6, 'диагональ 45°');
  assert.equal(upRight.power, AIM.maxPower);

  // Строго вверх 90° зажимается maxAngle (85°).
  const up = aimFromStick(0, -radius * 2, opts);
  assert.ok(up);
  assertClose(up.angle, AIM.maxAngle);
  // Вниз-вправо -30° зажимается minAngle (5°) для баллистики.
  const down = aimFromStick(radius, radius * 0.577, opts);
  assert.ok(down);
  assertClose(down.angle, AIM.minAngle, 1e-6, 'вниз-вправо клампится в minAngle');

  // Половина хода после мёртвой зоны → средняя сила (округление).
  const halfRadius = radius * (dz + (1 - dz) * 0.5);
  const mid = aimFromStick(halfRadius, 0, opts);
  assert.ok(mid);
  const expectedMid = Math.round(
    AIM.minPower + (AIM.maxPower - AIM.minPower) * 0.5,
  );
  assert.equal(mid.power, expectedMid);
  // Чуть за мёртвой зоной — минимальная сила.
  const tiny = aimFromStick(radius * (dz + 0.001), 0, opts);
  assert.ok(tiny);
  assert.equal(tiny.power, AIM.minPower);

  // Хитскан (дробовик): отрицательный minAngle позволяет целиться чуть вниз.
  const hitscanOpts = { ...opts, minAngle: AIM.minAngleHitscan };
  const below = aimFromStick(radius * 2, radius * 0.4, hitscanOpts);
  assert.ok(below);
  const expectedDeg = (-Math.atan2(0.4, 2) * 180) / Math.PI;
  assert.ok(expectedDeg < 0 && expectedDeg > AIM.minAngleHitscan);
  assertClose(below.angle, expectedDeg, 1e-6);
  const farBelow = aimFromStick(radius, radius * 2, hitscanOpts);
  assert.ok(farBelow);
  assertClose(farBelow.angle, AIM.minAngleHitscan);

  // Левое направление тоже зажимается допустимым диапазоном.
  const left = aimFromStick(-radius, 0, opts);
  assert.ok(left);
  assertClose(left.angle, AIM.maxAngle);

  // Мусорные параметры не приводят к NaN.
  const broken = aimFromStick(radius, 0, {
    maxRadius: radius,
    deadZone: Number.NaN,
    minAngle: Number.NaN,
    maxAngle: Number.NaN,
    minPower: Number.NaN,
    maxPower: Number.NaN,
  });
  assert.ok(broken);
  assert.ok(Number.isFinite(broken.angle) && Number.isFinite(broken.power));
  assert.equal(aimFromStick(Number.NaN, 1, opts), null);
});

test('stickOffsetFromAim: ручка отражает текущий прицел и обратим для допустимых значений', () => {
  const opts = AIM_OPTS;
  const radius = opts.maxRadius;

  // Максимальная сила — ручка на полном радиусе в направлении угла.
  const max = stickOffsetFromAim(45, AIM.maxPower, opts);
  assertClose(max.dx, radius * Math.cos(Math.PI / 4), 1e-6);
  assertClose(max.dy, -radius * Math.sin(Math.PI / 4), 1e-6);

  // Минимальная сила — ручка на границе мёртвой зоны в направлении угла.
  const zeroAngleOpts = { ...opts, minAngle: -90 };
  const min = stickOffsetFromAim(0, AIM.minPower, zeroAngleOpts);
  assertClose(min.dx, radius * VIRTUAL_STICK.deadZone, 1e-6);
  assertClose(min.dy, 0, 1e-6);

  // Обратимость: смещение из stickOffsetFromAim даёт те же угол и силу.
  for (const [angle, power] of [
    [AIM.defaultAngle, AIM.defaultPower],
    [AIM.minAngle, 40],
    [AIM.maxAngle, 100],
    [25, 60],
  ]) {
    const knob = stickOffsetFromAim(angle, power, opts);
    const state = aimFromStick(knob.dx, knob.dy, opts);
    assert.ok(state, `угол ${angle}, сила ${power}: ручка активна`);
    assertClose(state.angle, angle, 1e-6, `угол ${angle}`);
    assert.equal(state.power, power, `сила ${power}`);
  }

  // Хитскан с отрицательным углом: ручка чуть ниже горизонтали.
  const hitscan = stickOffsetFromAim(-10, 70, {
    ...opts,
    minAngle: AIM.minAngleHitscan,
  });
  assert.ok(hitscan.dx > 0 && hitscan.dy > 0);
  const hitscanState = aimFromStick(
    hitscan.dx,
    hitscan.dy,
    { ...opts, minAngle: AIM.minAngleHitscan },
  );
  assert.ok(hitscanState);
  assertClose(hitscanState.angle, -10, 1e-6);
  assert.equal(hitscanState.power, 70);

  // Угол/сила вне диапазона и мусор зажимаются, ручка не улетает за базу.
  const clamped = stickOffsetFromAim(999, 999, opts);
  assertClose(Math.hypot(clamped.dx, clamped.dy), radius, 1e-6);
  const low = stickOffsetFromAim(-999, -999, opts);
  assert.ok(Math.hypot(low.dx, low.dy) <= radius * VIRTUAL_STICK.deadZone + 1e-6);
  assert.ok(low.dy < 0, 'minAngle=5° — ручка чуть выше горизонтали');
  const garbage = stickOffsetFromAim(Number.NaN, Number.NaN, opts);
  assert.ok(Number.isFinite(garbage.dx) && Number.isFinite(garbage.dy));
  const zeroRadius = stickOffsetFromAim(50, 50, { ...opts, maxRadius: 0 });
  assert.deepEqual(zeroRadius, { dx: 0, dy: 0 });
});

test('isPointInStickZone: круглая зона захвата с границей и защитой от мусора', () => {
  assert.equal(isPointInStickZone(100, 100, 100, 100, 50), true);
  assert.equal(isPointInStickZone(150, 100, 100, 100, 50), true);
  assert.equal(isPointInStickZone(151, 100, 100, 100, 50), false);
  assert.equal(isPointInStickZone(130, 140, 100, 100, 50), true); // 50 px
  assert.equal(isPointInStickZone(131, 140, 100, 100, 50), false);
  assert.equal(isPointInStickZone(Number.NaN, 100, 100, 100, 50), false);
  assert.equal(isPointInStickZone(110, 100, 100, 100, -1), false);
  assert.equal(isPointInStickZone(100, 100, 100, 100, 0), true);
  assert.equal(isPointInStickZone(101, 100, 100, 100, 0), false);
});
