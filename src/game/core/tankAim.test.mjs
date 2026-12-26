// Unit-тесты чистой геометрии прицеливания танка (node --test, без Phaser/DOM).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { AIM, PROJECTILE, TANK } from '../constants.ts';
import { computeLaunchVelocity, stepProjectile } from './ballistics.ts';
import {
  BARREL_LENGTH,
  approachExp,
  barrelDirection,
  barrelWorldRotationRad,
  clampElevation,
  computeMuzzlePoint,
  computeTurretPivotPoint,
  formatElevationLabel,
  formatElevationValue,
  getElevationLimits,
  limitRate,
  sideFacing,
  smoothElevationDeg,
  smoothElevationExpDeg,
  stepElevationByInput,
  turretLocalRotationRad,
} from './tankAim.ts';

function assertClose(actual, expected, epsilon = 1e-9, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

const BALLISTIC = getElevationLimits(false);
const HITSCAN = getElevationLimits(true);

test('sideFacing и getElevationLimits: P1 вправо, P2 влево, лимиты -30..85 для всех пушек', () => {
  assert.equal(sideFacing('player'), 1);
  assert.equal(sideFacing('enemy'), -1);

  assert.deepEqual(BALLISTIC, { minDeg: AIM.minAngle, maxDeg: AIM.maxAngle });
  assert.deepEqual(HITSCAN, {
    minDeg: AIM.minAngleHitscan,
    maxDeg: AIM.maxAngle,
  });
  assert.equal(BALLISTIC.minDeg, -30);
  assert.equal(BALLISTIC.maxDeg, 85);
  assert.equal(HITSCAN.minDeg, -30);
  assert.equal(HITSCAN.maxDeg, 85);
});

test('clampElevation: границы -30..85, NaN/Infinity/мусор и перевёрнутые лимиты', () => {
  assert.equal(clampElevation(50, BALLISTIC), 50);
  assert.equal(clampElevation(0, BALLISTIC), 0);
  assert.equal(clampElevation(-10, BALLISTIC), -10);
  assert.equal(clampElevation(-30, BALLISTIC), -30);
  assert.equal(clampElevation(-100, BALLISTIC), -30);
  assert.equal(clampElevation(90, BALLISTIC), 85);
  assert.equal(clampElevation(1000, BALLISTIC), 85);
  assert.equal(clampElevation(5, BALLISTIC), 5);
  assert.equal(clampElevation(85, BALLISTIC), 85);

  // Хитскан целится вниз до той же границы -30°.
  assert.equal(clampElevation(-30, HITSCAN), -30);
  assert.equal(clampElevation(-45, HITSCAN), -30);
  assert.equal(clampElevation(-10, HITSCAN), -10);
  assert.equal(clampElevation(0, HITSCAN), 0);

  // NaN → безопасный defaultAngle внутри лимитов; ±Infinity → соответствующая граница.
  assert.equal(clampElevation(Number.NaN, BALLISTIC), AIM.defaultAngle);
  assert.equal(clampElevation(Number.NaN, HITSCAN), AIM.defaultAngle);
  assert.equal(clampElevation(Number.POSITIVE_INFINITY, BALLISTIC), 85);
  assert.equal(clampElevation(Number.NEGATIVE_INFINITY, BALLISTIC), -30);
  assert.equal(clampElevation(Number.POSITIVE_INFINITY, HITSCAN), 85);
  assert.equal(clampElevation(Number.NEGATIVE_INFINITY, HITSCAN), -30);

  // Мусорные/перевёрнутые лимиты не ломают результат.
  const reversed = { minDeg: 85, maxDeg: -30 };
  assert.equal(clampElevation(200, reversed), 85);
  assert.equal(clampElevation(-200, reversed), -30);
  const blank = { minDeg: Number.NaN, maxDeg: Number.NaN };
  assert.equal(clampElevation(0, blank), 0);
  assert.equal(clampElevation(-100, blank), AIM.minAngle);
  assert.equal(clampElevation(999, blank), AIM.maxAngle);
  const zero = clampElevation(-0, HITSCAN);
  assert.ok(Object.is(zero, 0), '-0 нормализуется в 0');
});

test('stepElevationByInput: P1 вправо/влево, P2 зеркально (влево к врагу поднимает)', () => {
  const dt = 0.5;
  const delta = AIM.angleSpeed * dt;

  // P1: вправо (axis +1) поднимает, влево (axis -1) опускает.
  assertClose(stepElevationByInput(50, 1, 1, dt, BALLISTIC), 50 + delta);
  assertClose(stepElevationByInput(50, -1, 1, dt, BALLISTIC), 50 - delta);

  // P2: влево (axis -1, к врагу) поднимает, вправо (axis +1, от врага) опускает.
  assertClose(stepElevationByInput(50, -1, -1, dt, BALLISTIC), 50 + delta);
  assertClose(stepElevationByInput(50, 1, -1, dt, BALLISTIC), 50 - delta);

  // Симметрия: одинаковый шаг по модулю для P1/P2 при зеркальном вводе.
  assertClose(
    stepElevationByInput(40, -1, -1, dt, BALLISTIC),
    stepElevationByInput(40, 1, 1, dt, BALLISTIC),
  );

  // Кламп по границам, в т.ч. при огромном dt.
  assert.equal(stepElevationByInput(80, 1, 1, 10, BALLISTIC), 85);
  assert.equal(stepElevationByInput(10, -1, 1, 10, BALLISTIC), -30);
  assert.equal(stepElevationByInput(-10, -1, 1, 10, HITSCAN), -30);
  assert.equal(stepElevationByInput(80, -1, -1, 10, BALLISTIC), 85);
  // Отрицательные углы набираются и снизу ограничиваются -30°.
  assertClose(stepElevationByInput(-10, -1, 1, 0.1, BALLISTIC), -10 - AIM.angleSpeed * 0.1);
  assert.equal(stepElevationByInput(-25, -1, 1, 10, BALLISTIC), -30);

  // Нулевой/огромный/мусорный ввод и dt безопасны.
  assert.equal(stepElevationByInput(50, 0, 1, dt, BALLISTIC), 50);
  assert.equal(stepElevationByInput(50, 1, 1, 0, BALLISTIC), 50);
  assert.equal(stepElevationByInput(50, 1, 1, -1, BALLISTIC), 50);
  assert.equal(stepElevationByInput(50, 1, 1, Number.NaN, BALLISTIC), 50);
  assert.equal(stepElevationByInput(50, Number.NaN, 1, dt, BALLISTIC), 50);
  assert.equal(stepElevationByInput(Number.NaN, 1, 1, dt, BALLISTIC), clampElevation(AIM.defaultAngle + delta, BALLISTIC));
  assert.ok(Number.isFinite(stepElevationByInput(50, 99, 1, dt, BALLISTIC)));
  // У ограничения оси [-1..1] огромный axis не проскакивает дальше одного шага.
  assertClose(stepElevationByInput(50, 100, 1, dt, BALLISTIC), 50 + delta);
});

test('smoothElevationDeg: плавное ведение без wrap через ±180° и без скачков', () => {
  const lerp = 16;
  const dt = 1 / 60;

  assert.equal(smoothElevationDeg(50, 50, lerp, dt, BALLISTIC), 50);
  assert.equal(smoothElevationDeg(50, 85, lerp, 0, BALLISTIC), 50);
  assert.equal(smoothElevationDeg(50, 85, lerp, -1, BALLISTIC), 50);

  // Серия кадров по всему диапазону -30..85 со сменой направления.
  let current = HITSCAN.minDeg;
  let target = HITSCAN.maxDeg;
  let previous = current;
  let maxStep = 0;
  for (let frame = 0; frame < 400; frame += 1) {
    if (frame === 120) target = HITSCAN.minDeg;
    if (frame === 240) target = HITSCAN.maxDeg;
    if (frame === 320) target = 35;
    const next = smoothElevationDeg(current, target, lerp, dt, HITSCAN);
    assert.ok(next >= HITSCAN.minDeg && next <= HITSCAN.maxDeg, `кадр ${frame}: ${next}`);
    const step = Math.abs(next - current);
    maxStep = Math.max(maxStep, step);
    assert.ok(
      step <= Math.abs(target - current) + 1e-9,
      `кадр ${frame}: шаг ${step} не больше пути к цели`,
    );
    assert.ok(step <= Math.abs(HITSCAN.maxDeg - HITSCAN.minDeg));
    previous = current;
    current = next;
  }
  assertClose(current, 35, 1e-6, 'сошлось к цели');
  // Линейный шаг ограничен долей lerp*dt от всего диапазона — без оборотов через ±180°.
  const maxFrameStep = (HITSCAN.maxDeg - HITSCAN.minDeg) * Math.min(1, lerp * dt);
  assert.ok(maxStep <= maxFrameStep + 1e-9, `нет скачков/оборотов: maxStep=${maxStep}`);
  assert.ok(maxStep < 180, 'шаг за кадр меньше полуоборота');

  // Большой dt: доходит за один кадр ровно к цели, не перелетает и не крутится.
  assert.equal(smoothElevationDeg(10, 80, 16, 10, BALLISTIC), 80);
  assert.equal(smoothElevationDeg(80, 10, 16, 10, BALLISTIC), 10);
  // Цель вне лимитов — зажимается.
  assert.equal(smoothElevationDeg(10, 200, 16, 10, BALLISTIC), 85);
  assert.equal(smoothElevationDeg(10, -200, 16, 10, HITSCAN), -30);
  // Мусорные параметры не дают NaN/Infinity.
  assert.ok(Number.isFinite(smoothElevationDeg(Number.NaN, 50, lerp, dt, BALLISTIC)));
  assert.ok(Number.isFinite(smoothElevationDeg(50, Number.NaN, lerp, dt, BALLISTIC)));
  assert.equal(smoothElevationDeg(50, 85, Number.NaN, dt, BALLISTIC), 50);
});

test('approachExp: экспоненциальное ведение независимо от FPS, сходится и не перелетает', () => {
  const rate = AIM.stickAimLerp;
  const dt = 1 / 60;

  // Нулевой/отрицательный шаг и нулевая скорость не двигают значение.
  assert.equal(approachExp(50, 85, rate, 0), 50);
  assert.equal(approachExp(50, 85, rate, -1), 50);
  assert.equal(approachExp(50, 85, 0, dt), 50);
  assert.equal(approachExp(50, 50, rate, dt), 50);

  // Независимость от частоты кадров: 1 шаг 0.25 с ≈ 60 шагов по 0.25/60 с.
  const oneShot = approachExp(10, 70, rate, 0.25);
  let stepped = 10;
  for (let i = 0; i < 60; i += 1) stepped = approachExp(stepped, 70, rate, 0.25 / 60);
  assertClose(stepped, oneShot, 1e-9, '60 подшагов = один шаг');

  // 30 FPS vs 120 FPS за 0.5 с дают одинаковый результат.
  let at30 = 5;
  let at120 = 5;
  for (let i = 0; i < 15; i += 1) at30 = approachExp(at30, 85, rate, 1 / 30);
  for (let i = 0; i < 60; i += 1) at120 = approachExp(at120, 85, rate, 1 / 120);
  assertClose(at30, at120, 1e-9, '30 FPS = 120 FPS');

  // Монотонная сходимость без перелёта в обе стороны.
  let up = 5;
  for (let i = 0; i < 600; i += 1) {
    const next = approachExp(up, 85, rate, dt);
    assert.ok(next >= up && next <= 85, `вверх кадр ${i}: ${next}`);
    up = next;
  }
  assertClose(up, 85, 1e-4, 'сошлось вверх');
  let down = 85;
  for (let i = 0; i < 600; i += 1) {
    const next = approachExp(down, 5, rate, dt);
    assert.ok(next <= down && next >= 5, `вниз кадр ${i}: ${next}`);
    down = next;
  }
  assertClose(down, 5, 1e-4, 'сошлось вниз');

  // Большой dt доходит до цели; мусор не даёт NaN/Infinity.
  assert.equal(approachExp(5, 85, rate, 100), 85);
  assert.ok(Number.isFinite(approachExp(Number.NaN, 50, rate, dt)));
  assert.ok(Number.isFinite(approachExp(50, Number.NaN, rate, dt)));
  assert.ok(Number.isFinite(approachExp(50, 80, Number.NaN, dt)));
  assert.equal(approachExp(50, 80, rate, Number.NaN), 50);
  assert.ok(Number.isFinite(approachExp(50, Number.NaN, Number.NaN, Number.NaN)));
});

test('limitRate: скорость шага ограничена, без перелёта и независимо от разбиения', () => {
  const maxSpeed = AIM.stickMaxAngleSpeed;
  const dt = 1 / 60;
  // В пределах лимита — сразу к цели, без перелёта.
  assert.equal(limitRate(10, 12, maxSpeed, 0.1), 12);
  assert.equal(limitRate(12, 10, maxSpeed, 0.1), 10);
  // Свыше лимита — ровно maxSpeed·dt в сторону цели.
  assertClose(limitRate(10, 80, maxSpeed, 0.1), 10 + maxSpeed * 0.1);
  assertClose(limitRate(80, 10, maxSpeed, 0.1), 80 - maxSpeed * 0.1);
  // Разбиение на мелкие шаги даёт тот же путь, что и один крупный шаг.
  const oneShot = limitRate(10, 85, maxSpeed, 0.5);
  let stepped = 10;
  for (let i = 0; i < 50; i += 1) stepped = limitRate(stepped, 85, maxSpeed, 0.5 / 50);
  assertClose(stepped, oneShot, 1e-9, '50 подшагов = один шаг');
  // Монотонно, без перелёта, за большой dt доходит ровно до цели.
  let value = 10;
  for (let i = 0; i < 120; i += 1) {
    const next = limitRate(value, 85, maxSpeed, dt);
    assert.ok(next >= value && next <= 85, `кадр ${i}: ${next}`);
    assert.ok(next - value <= maxSpeed * dt + 1e-9);
    value = next;
  }
  assert.equal(value, 85);
  assert.equal(limitRate(10, 80, maxSpeed, 10), 80);
  // Нулевые/мусорные параметры безопасны.
  assert.equal(limitRate(10, 80, 0, 1), 10);
  assert.equal(limitRate(10, 80, maxSpeed, 0), 10);
  assert.equal(limitRate(10, 80, maxSpeed, -1), 10);
  assert.equal(limitRate(10, Number.NaN, maxSpeed, 1), 10);
  assertClose(limitRate(Number.NaN, 80, maxSpeed, 0.1), maxSpeed * 0.1);
  assert.ok(Number.isFinite(limitRate(10, 80, Number.NaN, 1)));
});

test('smoothElevationExpDeg + limitRate: плавная доводка стика в лимитах и без рывков', () => {
  const rate = AIM.stickAimLerp;
  const maxSpeed = AIM.stickMaxAngleSpeed;
  const dt = 1 / 60;
  // Полный ход -30..85: монотонно, шаг не больше предела скорости, сходится.
  let angle = HITSCAN.minDeg;
  const target = HITSCAN.maxDeg;
  let prev = angle;
  let maxStep = 0;
  for (let frame = 0; frame < 300; frame += 1) {
    const desired = smoothElevationExpDeg(angle, target, rate, dt, HITSCAN);
    const next = limitRate(angle, desired, maxSpeed, dt);
    assert.ok(next >= prev - 1e-12 && next <= target + 1e-9, `кадр ${frame}: ${next}`);
    assert.ok(Number.isFinite(next));
    const step = next - prev;
    assert.ok(step <= maxSpeed * dt + 1e-9, `кадр ${frame}: шаг ${step}`);
    maxStep = Math.max(maxStep, step);
    prev = next;
    angle = next;
  }
  assert.ok(maxStep > 0 && maxStep <= maxSpeed * dt + 1e-9);
  assertClose(angle, target, 1e-3, 'сошлось к максимуму');
  // Кламп лимитов хитскана/баллистики при цели за пределами диапазона.
  const back = smoothElevationExpDeg(85, -200, rate, 0.5, HITSCAN);
  assert.ok(back < 85 && back >= HITSCAN.minDeg);
  assert.equal(smoothElevationExpDeg(50, 200, rate, 100, BALLISTIC), BALLISTIC.maxDeg);
  assert.equal(smoothElevationExpDeg(50, -200, rate, 100, HITSCAN), HITSCAN.minDeg);
  // Нулевой/мусорный dt не двигает угол.
  assert.equal(smoothElevationExpDeg(50, 85, rate, 0, BALLISTIC), 50);
  assert.equal(smoothElevationExpDeg(50, 85, rate, Number.NaN, BALLISTIC), 50);
  assert.ok(Number.isFinite(smoothElevationExpDeg(Number.NaN, 85, rate, dt, BALLISTIC)));
});

test('barrelDirection и barrelWorldRotationRad: единичный вектор и зеркальность P1/P2', () => {
  for (const elevation of [-30, 0, 5, 45, 85, 90]) {
    const p1 = barrelDirection(1, elevation);
    const p2 = barrelDirection(-1, elevation);
    assertClose(Math.hypot(p1.x, p1.y), 1, 1e-9, `единичная длина P1 ${elevation}`);
    assertClose(Math.hypot(p2.x, p2.y), 1, 1e-9, `единичная длина P2 ${elevation}`);
    assertClose(p2.x, -p1.x, 1e-12, `X-зеркальность ${elevation}`);
    assertClose(p2.y, p1.y, 1e-12, `Y совпадает ${elevation}`);
    // Ось Y экранная (вниз), поэтому подъём — отрицательный Y.
    const rad = (elevation * Math.PI) / 180;
    assertClose(p1.x, Math.cos(rad), 1e-12);
    assertClose(p1.y, -Math.sin(rad), 1e-12);
  }

  assert.deepEqual(barrelDirection(1, 0), { x: 1, y: 0 });
  assert.deepEqual(barrelDirection(-1, 0), { x: -1, y: 0 });
  const up = barrelDirection(1, 90);
  assertClose(up.x, 0, 1e-12);
  assertClose(up.y, -1, 1e-12);

  // Отрицательный угол -30° направлен вниз (Y экранной оси растёт вниз), с сохранением facing.
  const downRight = barrelDirection(1, -30);
  const downLeft = barrelDirection(-1, -30);
  assertClose(downRight.x, Math.cos(Math.PI / 6), 1e-12);
  assertClose(downRight.y, 0.5, 1e-12);
  assert.ok(downRight.x > 0 && downRight.y > 0, 'P1 при -30° смотрит вправо-вниз');
  assertClose(downLeft.x, -Math.cos(Math.PI / 6), 1e-12);
  assertClose(downLeft.y, 0.5, 1e-12);
  assert.ok(downLeft.x < 0 && downLeft.y > 0, 'P2 при -30° смотрит влево-вниз');
  assertClose(barrelWorldRotationRad(1, -30), Math.PI / 6, 1e-12);
  assertClose(barrelWorldRotationRad(-1, -30), (5 * Math.PI) / 6, 1e-12);

  for (const facing of [1, -1]) {
    for (const elevation of [-30, 5, 45, 85]) {
      const dir = barrelDirection(facing, elevation);
      const rotation = barrelWorldRotationRad(facing, elevation);
      assertClose(Math.cos(rotation), dir.x, 1e-9, `cos(${facing},${elevation})`);
      assertClose(Math.sin(rotation), dir.y, 1e-9, `sin(${facing},${elevation})`);
    }
  }
  // Нулевой угол: P1 смотрит вправо (0), P2 — влево (π).
  assert.equal(barrelWorldRotationRad(1, 0), 0);
  assertClose(barrelWorldRotationRad(-1, 0), Math.PI, 1e-12);
});

test('turretLocalRotationRad: компенсирует наклон корпуса, мировой угол точный', () => {
  for (const facing of [1, -1]) {
    for (const elevation of [-30, 5, 30, 50, 85]) {
      for (const tilt of [-0.5, -0.2, 0, 0.15, 0.45]) {
        const world = barrelWorldRotationRad(facing, elevation);
        const local = turretLocalRotationRad(facing, elevation, tilt);
        assertClose(tilt + local, world, 1e-12, `tilt+local=${facing}/${elevation}/${tilt}`);
        const dir = barrelDirection(facing, elevation);
        // Визуальный ствол после root.rotation + turret.rotation смотрит по barrelDirection.
        assertClose(Math.cos(tilt + local), dir.x, 1e-9);
        assertClose(Math.sin(tilt + local), dir.y, 1e-9);
      }
    }
  }
  assert.equal(turretLocalRotationRad(1, 50, 0), barrelWorldRotationRad(1, 50));
  assertClose(turretLocalRotationRad(1, 50, 0.3), barrelWorldRotationRad(1, 50) - 0.3);
  // Мусорный наклон трактуется как 0.
  assert.equal(
    turretLocalRotationRad(1, 50, Number.NaN),
    barrelWorldRotationRad(1, 50),
  );
});

test('серия кадров turretLocalRotationRad: локальный угол меняется не больше |Δelev|+|Δhull| без ±2π', () => {
  const dt = 1 / 60;
  const lerp = 16;
  let elev = 85;
  let tilt = 0;
  let targetElev = -30;
  let targetTilt = 0.45;
  let prevLocal = turretLocalRotationRad(1, elev, tilt);
  let maxDelta = 0;

  for (let frame = 0; frame < 300; frame += 1) {
    if (frame === 100) targetElev = 85;
    if (frame === 200) targetTilt = -0.45;
    const nextElev = smoothElevationDeg(elev, targetElev, lerp, dt, HITSCAN);
    const nextTilt = tilt + (targetTilt - tilt) * Math.min(1, 12 * dt);
    const nextLocal = turretLocalRotationRad(1, nextElev, nextTilt);
    const localDelta = Math.abs(nextLocal - prevLocal);
    const bound = Math.abs(nextElev - elev) + Math.abs(nextTilt - tilt) + 1e-9;
    assert.ok(localDelta <= bound, `кадр ${frame}: Δlocal ${localDelta} > ${bound}`);
    assert.ok(localDelta < 1, `кадр ${frame}: нет оборота на 2π, Δlocal=${localDelta}`);
    maxDelta = Math.max(maxDelta, localDelta);
    elev = nextElev;
    tilt = nextTilt;
    prevLocal = nextLocal;
  }
  assert.ok(maxDelta > 0);
});

test('computeTurretPivotPoint и computeMuzzlePoint: длина 52, зеркальность и наклон корпуса', () => {
  // Визуальная длина ствола SpriteFactory (SIZE.tankBarrel.w = 52) совпадает с физикой.
  assert.equal(BARREL_LENGTH, 52);
  assert.equal(TANK.barrelLength + TANK.barrelTipOffset, 52);

  const tankX = 300;
  const tankY = 500;
  const elevation = 45;

  const pivot = computeTurretPivotPoint({ tankX, tankY });
  assertClose(pivot.x, tankX, 1e-12);
  assertClose(pivot.y, tankY - TANK.turretPivotY, 1e-12);

  // -30°: дуло опускается ниже пивота и остаётся ~4 px выше уровня земли (root.y).
  for (const facing of [1, -1]) {
    const lowMuzzle = computeMuzzlePoint({
      tankX: 0,
      tankY: 0,
      facing,
      elevationDeg: -30,
    });
    assertClose(lowMuzzle.y, -TANK.turretPivotY + BARREL_LENGTH * 0.5, 1e-9);
    assert.ok(lowMuzzle.y < 0, 'дуло не уходит под уровень земли');
    assert.ok(Math.abs(lowMuzzle.y + 4) < 1e-9, 'дуло примерно на 4 px выше root.y');
  }

  // Точка на расстоянии визуальной длины по направлению ствола.
  for (const facing of [1, -1]) {
    for (const deg of [-30, 5, 30, 50, 85]) {
      const dir = barrelDirection(facing, deg);
      const p = computeTurretPivotPoint({ tankX, tankY });
      const muzzle = computeMuzzlePoint({
        tankX,
        tankY,
        facing,
        elevationDeg: deg,
      });
      assertClose(Math.hypot(muzzle.x - p.x, muzzle.y - p.y), 52, 1e-9);
      assertClose(muzzle.x, p.x + dir.x * 52, 1e-9);
      assertClose(muzzle.y, p.y + dir.y * 52, 1e-9);
    }
  }

  // X-зеркальность P1/P2 относительно танка.
  const p1 = computeMuzzlePoint({ tankX, tankY, facing: 1, elevationDeg: elevation });
  const p2 = computeMuzzlePoint({ tankX, tankY, facing: -1, elevationDeg: elevation });
  assertClose(p2.x - tankX, -(p1.x - tankX), 1e-9, 'X-зеркальность дула');
  assertClose(p2.y, p1.y, 1e-9, 'Y дула симметричен');

  // Учёт наклона корпуса: пивот и дуло поворачиваются вокруг root на hullTiltRad.
  const tilt = 0.3;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const localPivotY = -TANK.turretPivotY;
  const tiltedPivot = computeTurretPivotPoint({ tankX, tankY, hullTiltRad: tilt });
  assertClose(tiltedPivot.x, tankX - sin * localPivotY, 1e-9);
  assertClose(tiltedPivot.y, tankY + cos * localPivotY, 1e-9);
  for (const facing of [1, -1]) {
    const tilted = computeMuzzlePoint({
      tankX,
      tankY,
      facing,
      elevationDeg: elevation,
      hullTiltRad: tilt,
    });
    const dir = barrelDirection(facing, elevation);
    assertClose(tilted.x, tiltedPivot.x + dir.x * 52, 1e-9);
    assertClose(tilted.y, tiltedPivot.y + dir.y * 52, 1e-9);
    // Отличие от нетактированного дула есть, но длина от наклонённого пивота та же.
    const untilted = computeMuzzlePoint({ tankX, tankY, facing, elevationDeg: elevation });
    assert.ok(Math.abs(tilted.x - untilted.x) > 1);
  }

  // Смещение башни (отдача/покачивание) учитывается в мировом пивоте.
  const shifted = computeMuzzlePoint({
    tankX,
    tankY,
    facing: 1,
    elevationDeg: 0,
    hullTiltRad: 0,
    pivotX: 2,
    pivotY: -TANK.turretPivotY + 0.8,
  });
  assertClose(shifted.x, tankX + 2 + 52, 1e-9);
  assertClose(shifted.y, tankY - TANK.turretPivotY + 0.8, 1e-9);
});

test('computeMuzzlePoint согласен с computeLaunchVelocity и первым шагом траектории', () => {
  for (const side of ['player', 'enemy']) {
    const facing = sideFacing(side);
    for (const angle of [-30, 5, 30, 50, 85]) {
      const dir = barrelDirection(facing, angle);
      const velocity = computeLaunchVelocity(side, angle, 70);
      const speed = Math.hypot(velocity.vx, velocity.vy);
      assert.ok(speed > 0);
      assertClose(velocity.vx / speed, dir.x, 1e-12, `vx ${side} ${angle}`);
      assertClose(velocity.vy / speed, dir.y, 1e-12, `vy ${side} ${angle}`);

      const muzzle = computeMuzzlePoint({
        tankX: side === 'player' ? 300 : 1200,
        tankY: 500,
        facing,
        elevationDeg: angle,
      });
      const motion = { x: muzzle.x, y: muzzle.y, vx: velocity.vx, vy: velocity.vy };
      const dt = 0.01;
      stepProjectile(motion, dt, { gravity: PROJECTILE.gravity, windAcceleration: 0 });
      const dx = motion.x - muzzle.x;
      const dy = motion.y - muzzle.y;
      // Начальное направление шага (с учётом лёгкого влияния гравитации на vy) совпадает со стволом.
      assert.ok(dx * dir.x + dy * dir.y > 0, `старт вдоль ствола ${side}/${angle}`);
      assertClose(dx, velocity.vx * dt, 1e-9, `dx ${side}/${angle}`);
      if (angle < 0) {
        assert.ok(velocity.vy > 0 && dy > 0, `отрицательный угол ${side}/${angle} идёт вниз`);
      }
    }
  }
});

test('formatElevationValue: числовая часть без градуса, включая отрицательные углы', () => {
  assert.equal(formatElevationValue(5), '5');
  assert.equal(formatElevationValue(50), '50');
  assert.equal(formatElevationValue(85), '85');
  assert.equal(formatElevationValue(0), '0');
  assert.equal(formatElevationValue(-0), '0');
  assert.equal(formatElevationValue(-5), '-5');
  assert.equal(formatElevationValue(-15), '-15');
  assert.equal(formatElevationValue(-30), '-30');
  assert.equal(formatElevationValue(54.6), '55');
  assert.equal(formatElevationValue(-14.6), '-15');
  assert.equal(formatElevationValue(-29.6), '-30');
  assert.equal(formatElevationValue(Number.NaN), '0');
  assert.equal(formatElevationValue(Number.POSITIVE_INFINITY), '0');
  assert.equal(formatElevationValue(Number.NEGATIVE_INFINITY), '0');

  for (let deg = -30; deg <= 85; deg += 1) {
    const value = formatElevationValue(deg);
    assert.equal(value, `${deg}`);
    assert.equal(formatElevationLabel(deg), `${value}°`);
  }
});

test('formatElevationLabel: HUD показывает -30..85, без 180+/210°', () => {
  assert.equal(formatElevationLabel(5), '5°');
  assert.equal(formatElevationLabel(85), '85°');
  assert.equal(formatElevationLabel(50), '50°');
  assert.equal(formatElevationLabel(-15), '-15°');
  assert.equal(formatElevationLabel(-30), '-30°');
  assert.equal(formatElevationLabel(0), '0°');
  assert.equal(formatElevationLabel(-0), '0°');
  assert.equal(formatElevationLabel(54.6), '55°');
  assert.equal(formatElevationLabel(-14.6), '-15°');
  assert.equal(formatElevationLabel(-29.6), '-30°');
  assert.equal(formatElevationLabel(Number.NaN), '0°');
  assert.equal(formatElevationLabel(Number.POSITIVE_INFINITY), '0°');

  for (let deg = -30; deg <= 85; deg += 1) {
    const label = formatElevationLabel(deg);
    assert.ok(!label.startsWith('180') && !label.startsWith('210'), label);
    assert.ok(!label.startsWith('-31'), label);
    assert.equal(label, `${deg}°`);
  }
});
