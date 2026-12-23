// Unit-тесты чистой геометрии прицеливания танка (node --test, без Phaser/DOM).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { AIM, PROJECTILE, TANK } from '../constants.ts';
import { computeLaunchVelocity, stepProjectile } from './ballistics.ts';
import {
  BARREL_LENGTH,
  barrelDirection,
  barrelWorldRotationRad,
  clampElevation,
  computeMuzzlePoint,
  computeTurretPivotPoint,
  formatElevationLabel,
  getElevationLimits,
  sideFacing,
  smoothElevationDeg,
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

test('sideFacing и getElevationLimits: P1 вправо, P2 влево, лимиты 5..85 и -15..85', () => {
  assert.equal(sideFacing('player'), 1);
  assert.equal(sideFacing('enemy'), -1);

  assert.deepEqual(BALLISTIC, { minDeg: AIM.minAngle, maxDeg: AIM.maxAngle });
  assert.deepEqual(HITSCAN, {
    minDeg: AIM.minAngleHitscan,
    maxDeg: AIM.maxAngle,
  });
  assert.equal(BALLISTIC.minDeg, 5);
  assert.equal(BALLISTIC.maxDeg, 85);
  assert.equal(HITSCAN.minDeg, -15);
  assert.equal(HITSCAN.maxDeg, 85);
});

test('clampElevation: границы, NaN/Infinity/мусор и перевёрнутые лимиты', () => {
  assert.equal(clampElevation(50, BALLISTIC), 50);
  assert.equal(clampElevation(0, BALLISTIC), 5);
  assert.equal(clampElevation(-100, BALLISTIC), 5);
  assert.equal(clampElevation(90, BALLISTIC), 85);
  assert.equal(clampElevation(1000, BALLISTIC), 85);
  assert.equal(clampElevation(5, BALLISTIC), 5);
  assert.equal(clampElevation(85, BALLISTIC), 85);

  // Хитскан позволяет целиться чуть вниз.
  assert.equal(clampElevation(-15, HITSCAN), -15);
  assert.equal(clampElevation(-30, HITSCAN), -15);
  assert.equal(clampElevation(-10, HITSCAN), -10);
  assert.equal(clampElevation(0, HITSCAN), 0);

  // NaN → безопасный defaultAngle внутри лимитов; ±Infinity → соответствующая граница.
  assert.equal(clampElevation(Number.NaN, BALLISTIC), AIM.defaultAngle);
  assert.equal(clampElevation(Number.NaN, HITSCAN), AIM.defaultAngle);
  assert.equal(clampElevation(Number.POSITIVE_INFINITY, BALLISTIC), 85);
  assert.equal(clampElevation(Number.NEGATIVE_INFINITY, BALLISTIC), 5);
  assert.equal(clampElevation(Number.POSITIVE_INFINITY, HITSCAN), 85);
  assert.equal(clampElevation(Number.NEGATIVE_INFINITY, HITSCAN), -15);

  // Мусорные/перевёрнутые лимиты не ломают результат.
  const reversed = { minDeg: 85, maxDeg: -15 };
  assert.equal(clampElevation(200, reversed), 85);
  assert.equal(clampElevation(-200, reversed), -15);
  const blank = { minDeg: Number.NaN, maxDeg: Number.NaN };
  assert.equal(clampElevation(0, blank), AIM.minAngle);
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
  assert.equal(stepElevationByInput(10, -1, 1, 10, BALLISTIC), 5);
  assert.equal(stepElevationByInput(-10, -1, 1, 10, HITSCAN), -15);
  assert.equal(stepElevationByInput(80, -1, -1, 10, BALLISTIC), 85);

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

  // Серия кадров по всему диапазону -15..85 со сменой направления.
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
  assert.equal(smoothElevationDeg(10, -200, 16, 10, HITSCAN), -15);
  // Мусорные параметры не дают NaN/Infinity.
  assert.ok(Number.isFinite(smoothElevationDeg(Number.NaN, 50, lerp, dt, BALLISTIC)));
  assert.ok(Number.isFinite(smoothElevationDeg(50, Number.NaN, lerp, dt, BALLISTIC)));
  assert.equal(smoothElevationDeg(50, 85, Number.NaN, dt, BALLISTIC), 50);
});

test('barrelDirection и barrelWorldRotationRad: единичный вектор и зеркальность P1/P2', () => {
  for (const elevation of [-15, 0, 5, 45, 85, 90]) {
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

  for (const facing of [1, -1]) {
    for (const elevation of [-15, 5, 45, 85]) {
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
    for (const elevation of [-15, 5, 30, 50, 85]) {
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
  let targetElev = -15;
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
    assert.ok(localDelta < 0.5, `кадр ${frame}: нет оборота, Δlocal=${localDelta}`);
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

  // Точка на расстоянии визуальной длины по направлению ствола.
  for (const facing of [1, -1]) {
    for (const deg of [-15, 5, 30, 50, 85]) {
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
    for (const angle of [5, 30, 50, 85]) {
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
    }
  }
});

test('formatElevationLabel: HUD показывает 5..85/-15, без 180+/210°', () => {
  assert.equal(formatElevationLabel(5), '5°');
  assert.equal(formatElevationLabel(85), '85°');
  assert.equal(formatElevationLabel(50), '50°');
  assert.equal(formatElevationLabel(-15), '-15°');
  assert.equal(formatElevationLabel(0), '0°');
  assert.equal(formatElevationLabel(-0), '0°');
  assert.equal(formatElevationLabel(54.6), '55°');
  assert.equal(formatElevationLabel(-14.6), '-15°');
  assert.equal(formatElevationLabel(Number.NaN), '0°');
  assert.equal(formatElevationLabel(Number.POSITIVE_INFINITY), '0°');

  for (let deg = -15; deg <= 85; deg += 1) {
    const label = formatElevationLabel(deg);
    assert.ok(!label.startsWith('180') && !label.startsWith('210'), label);
    assert.ok(!label.startsWith('-16'), label);
    assert.equal(label, `${deg}°`);
  }
});
