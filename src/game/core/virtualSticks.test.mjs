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

  // Полное отклонение вправо: направление 0°, внутри диапазона -30..85 — угол 0°.
  const right = aimFromStick(radius * 2, 0, opts);
  assert.ok(right);
  assertClose(right.angle, 0);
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
  // Вниз-вправо ровно -30° — допустимая нижняя граница прицела.
  const down30 = aimFromStick(radius * 2, radius * 2 * Math.tan(Math.PI / 6), opts);
  assert.ok(down30);
  assertClose(down30.angle, -30, 1e-6, 'вниз-вправо -30°');
  // Вниз-вправо круче -30° зажимается minAngle (-30°) для баллистики.
  const down = aimFromStick(radius, radius * 2, opts);
  assert.ok(down);
  assertClose(down.angle, AIM.minAngle, 1e-6, 'вниз-вправо клампится в minAngle');
  assert.ok(down.angle < 0 && AIM.minAngle === -30);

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

  // Хитскан (дробовик): тот же отрицательный minAngle -30° позволяет целиться вниз.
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

test('aimFromStick: увеличенная мёртвая зона 0.2 гасит дрожание пальца у центра', () => {
  const radius = AIM_OPTS.maxRadius;
  assert.ok(VIRTUAL_STICK.deadZone >= 0.2 && VIRTUAL_STICK.deadZone <= 0.22);
  // Небольшой перекос пальца внутри мёртвой зоны не меняет прицел.
  for (const [dx, dy] of [
    [radius * 0.18, 0],
    [0, -radius * 0.18],
    [radius * 0.12, radius * 0.12],
  ]) {
    assert.equal(aimFromStick(dx, dy, AIM_OPTS), null);
  }
  // За пределами мёртвой зоны прицел снова реагирует.
  const out = aimFromStick(radius * 0.24, 0, AIM_OPTS);
  assert.ok(out);
  assertClose(out.angle, 0, 1e-6, 'вправо → угол на горизонте 0°');
  assert.ok(out.power > AIM.minPower && out.power < AIM.maxPower);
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

  // Баллистика вниз на -30°: ручка ниже горизонтали, round-trip сохраняет угол и силу.
  const deepDown = stickOffsetFromAim(-30, 70, opts);
  assert.ok(deepDown.dx > 0 && deepDown.dy > 0, '-30° — ручка вправо-вниз');
  const deepDownState = aimFromStick(deepDown.dx, deepDown.dy, opts);
  assert.ok(deepDownState);
  assertClose(deepDownState.angle, -30, 1e-6, 'round-trip -30°');
  assert.equal(deepDownState.power, 70);

  // Угол/сила вне диапазона и мусор зажимаются, ручка не улетает за базу.
  const clamped = stickOffsetFromAim(999, 999, opts);
  assertClose(Math.hypot(clamped.dx, clamped.dy), radius, 1e-6);
  const low = stickOffsetFromAim(-999, -999, opts);
  assert.ok(Math.hypot(low.dx, low.dy) <= radius * VIRTUAL_STICK.deadZone + 1e-6);
  assert.ok(low.dx > 0 && low.dy > 0, 'minAngle=-30° — ручка ниже горизонтали вправо');
  assert.ok(low.dy > 0, 'отрицательный минимум больше не держит ручку выше горизонтали');
  const garbage = stickOffsetFromAim(Number.NaN, Number.NaN, opts);
  assert.ok(Number.isFinite(garbage.dx) && Number.isFinite(garbage.dy));
  const zeroRadius = stickOffsetFromAim(50, 50, { ...opts, maxRadius: 0 });
  assert.deepEqual(zeroRadius, { dx: 0, dy: 0 });
});

test('aimFromStick/stickOffsetFromAim: P2 (facing −1) зеркален P1, ручка смотрит вдоль ствола', () => {
  const radius = AIM_OPTS.maxRadius;

  // P2: вверх-влево (к врагу) — 45°, как вверх-вправо у P1.
  const p2UpLeft = aimFromStick(-radius * 3, -radius * 3, { ...AIM_OPTS, facing: -1 });
  assert.ok(p2UpLeft);
  assertClose(p2UpLeft.angle, 45, 1e-6, 'P2 вверх-влево 45°');
  const p1UpRight = aimFromStick(radius * 3, -radius * 3, AIM_OPTS);
  assert.ok(p1UpRight);
  assertClose(p1UpRight.angle, p2UpLeft.angle, 1e-9, 'зеркальность P1/P2');

  // P2: влево (к врагу) → 0° на горизонте, вправо (от врага) → максимум, вверх → максимум.
  const p2Left = aimFromStick(-radius * 2, 0, { ...AIM_OPTS, facing: -1 });
  assert.ok(p2Left);
  assertClose(p2Left.angle, 0, 1e-9, 'P2 влево → 0');
  const p1Right = aimFromStick(radius * 2, 0, AIM_OPTS);
  assert.ok(p1Right);
  assertClose(p1Right.angle, 0, 1e-9, 'P1 вправо → 0');
  const p2Right = aimFromStick(radius * 2, 0, { ...AIM_OPTS, facing: -1 });
  assert.ok(p2Right);
  assertClose(p2Right.angle, AIM.maxAngle, 1e-9, 'P2 вправо → max');
  const p1Left = aimFromStick(-radius * 2, 0, AIM_OPTS);
  assert.ok(p1Left);
  assertClose(p1Left.angle, AIM.maxAngle, 1e-9, 'P1 влево → max');
  const p2Up = aimFromStick(0, -radius * 2, { ...AIM_OPTS, facing: -1 });
  assert.ok(p2Up);
  assertClose(p2Up.angle, AIM.maxAngle, 1e-9, 'P2 вверх → max');
  const p2Down = aimFromStick(0, radius * 2, { ...AIM_OPTS, facing: -1 });
  assert.ok(p2Down);
  assertClose(p2Down.angle, AIM.minAngle, 1e-9, 'P2 вниз → min');
  // P2 вниз-влево (к врагу ниже горизонта) на -30°.
  const p2Down30 = aimFromStick(
    -radius * 2,
    radius * 2 * Math.tan(Math.PI / 6),
    { ...AIM_OPTS, facing: -1 },
  );
  assert.ok(p2Down30);
  assertClose(p2Down30.angle, -30, 1e-6, 'P2 вниз-влево -30°');

  // Зеркальность для произвольных направлений: dx у P2 противоположен dx у P1.
  for (const [dx, dy] of [
    [radius, -radius * 0.5],
    [radius * 0.6, -radius],
    [-radius * 0.8, -radius * 0.4],
    [-radius * 0.3, radius],
  ]) {
    const p1 = aimFromStick(dx, dy, AIM_OPTS);
    const p2 = aimFromStick(-dx, dy, { ...AIM_OPTS, facing: -1 });
    assert.ok(p1 && p2);
    assertClose(p2.angle, p1.angle, 1e-9, `зеркало ${dx}/${dy}`);
    assert.equal(p2.power, p1.power);
    assertClose(p2.x, -p1.x, 1e-9);
    assertClose(p2.y, p1.y, 1e-9);
  }

  // Хитскан P2: чуть вниз-влево (к врагу ниже горизонта) даёт отрицательный угол, кламп -30°.
  const p2Hitscan = aimFromStick(-radius, radius * 0.2, {
    ...AIM_OPTS,
    minAngle: AIM.minAngleHitscan,
    facing: -1,
  });
  assert.ok(p2Hitscan);
  const expected = (-Math.atan2(0.2, 1) * 180) / Math.PI;
  assertClose(p2Hitscan.angle, expected, 1e-6);
  const p2HitscanDown = aimFromStick(-radius, radius * 2, {
    ...AIM_OPTS,
    minAngle: AIM.minAngleHitscan,
    facing: -1,
  });
  assert.ok(p2HitscanDown);
  assertClose(p2HitscanDown.angle, AIM.minAngleHitscan, 1e-9);

  // Ручка правого стика P2 смотрит вдоль ствола (X зеркально P1, Y совпадает).
  const p1Knob = stickOffsetFromAim(45, AIM.maxPower, AIM_OPTS);
  const p2Knob = stickOffsetFromAim(45, AIM.maxPower, { ...AIM_OPTS, facing: -1 });
  assertClose(p2Knob.dx, -p1Knob.dx, 1e-9, 'ручка P2 зеркальна по X');
  assertClose(p2Knob.dy, p1Knob.dy, 1e-9, 'ручка P2 совпадает по Y');
  assert.ok(p2Knob.dx < 0 && p2Knob.dy < 0, 'P2 ручка смотрит влево-вверх');
  assertClose(
    Math.hypot(p2Knob.dx, p2Knob.dy),
    radius,
    1e-9,
    'полная сила — полный радиус',
  );

  // Круговой round-trip ручки для P2 (включая хитскан с отрицательным углом).
  const p2HitscanOpts = {
    ...AIM_OPTS,
    minAngle: AIM.minAngleHitscan,
    facing: -1,
  };
  for (const [angle, power] of [
    [AIM.minAngleHitscan, 70],
    [5, 40],
    [AIM.defaultAngle, AIM.defaultPower],
    [AIM.maxAngle, 100],
    [25, 60],
  ]) {
    const knob = stickOffsetFromAim(angle, power, p2HitscanOpts);
    const state = aimFromStick(knob.dx, knob.dy, p2HitscanOpts);
    assert.ok(state, `P2 round-trip ${angle}/${power}: ручка активна`);
    assertClose(state.angle, angle, 1e-6, `P2 round-trip угол ${angle}`);
    assert.equal(state.power, power, `P2 round-trip сила ${power}`);
  }

  // Без facing поведение совпадает с facing: 1 (обратная совместимость).
  const noFacing = aimFromStick(radius * 2, -radius, AIM_OPTS);
  const explicit = aimFromStick(radius * 2, -radius, { ...AIM_OPTS, facing: 1 });
  assert.deepEqual(noFacing, explicit);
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
