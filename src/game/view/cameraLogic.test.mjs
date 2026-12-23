// Unit-тесты чистой логики умной камеры (node --test, без Phaser/DOM).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA_CONTROL, CAMERA_VIEW, GAME, WORLD_WIDTH } from '../constants.ts';
import {
  CameraLogic,
  clampCameraFocus,
  easeInOutCubic,
  followLerp,
  overviewBaseZoomFactor,
  overviewZoomFactor,
  visibleWorldWidth,
} from './cameraLogic.ts';

function assertClose(actual, expected, epsilon = 1e-6, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

// Прогон шагами по 16 мс (60 fps) с одинаковым вводом.
function run(cam, totalMs, input, stepMs = 16) {
  let left = totalMs;
  while (left > 1e-9) {
    const dt = Math.min(stepMs, left);
    cam.step(dt, input);
    left -= dt;
  }
}

test('камера: границы фокуса прижимают окно к [0, WORLD_WIDTH]', () => {
  // Базовое окно 1280: центр может быть в [640, 1760].
  assert.equal(clampCameraFocus(0, CAMERA_VIEW.width), CAMERA_VIEW.width / 2);
  assert.equal(clampCameraFocus(99999, CAMERA_VIEW.width), WORLD_WIDTH - CAMERA_VIEW.width / 2);
  assert.equal(clampCameraFocus(1200, CAMERA_VIEW.width), 1200);
  // Окно во всю карту (обзор): центр строго в середине мира.
  assert.equal(clampCameraFocus(240, WORLD_WIDTH), WORLD_WIDTH / 2);
  assert.equal(clampCameraFocus(2200, CAMERA_VIEW.width, WORLD_WIDTH), WORLD_WIDTH - CAMERA_VIEW.width / 2);
  // Мусор не ломает границы.
  assert.equal(clampCameraFocus(Number.NaN, CAMERA_VIEW.width), WORLD_WIDTH / 2);
});

test('камера: зум-обзор показывает ровно WORLD_WIDTH и возвращает базовую ширину', () => {
  const baseFactor = overviewBaseZoomFactor();
  assertClose(baseFactor, CAMERA_VIEW.width / WORLD_WIDTH);
  assertClose(overviewZoomFactor(0), 1);
  assertClose(overviewZoomFactor(1), baseFactor);
  assertClose(visibleWorldWidth(overviewZoomFactor(0)), CAMERA_VIEW.width);
  assertClose(visibleWorldWidth(overviewZoomFactor(1)), WORLD_WIDTH);
  assertClose(visibleWorldWidth(overviewZoomFactor(0.5)) < WORLD_WIDTH, true, 0, 'промежуточный зум');
  // При обзоре эффективный фокус прижат к центру мира, даже если танк у края.
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.step(0, { tankX: 240, projectileX: null });
  cam.onTurnStart(240);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, { tankX: 240, projectileX: null });
  assertClose(cam.snapshot().appliedFocusX, CAMERA_VIEW.width / 2, 1e-6, 'танк у левого края');
  cam.triggerOverview();
  run(cam, CAMERA_CONTROL.overviewZoomMs + 16, { tankX: 240, projectileX: null });
  const overview = cam.snapshot();
  assert.equal(overview.overviewPhase, 'holding');
  assertClose(overview.overviewProgress, 1);
  assertClose(overview.viewWidth, WORLD_WIDTH, 1e-6, 'видна вся ширина мира');
  assertClose(overview.appliedFocusX, WORLD_WIDTH / 2, 1e-6, 'обзор центрирован');
  // После удержания и возврата камера снова у танка, а не в центре карты.
  run(cam, CAMERA_CONTROL.overviewHoldMs + 16, { tankX: 240, projectileX: null });
  assert.equal(cam.snapshot().overviewPhase, 'zoomingIn');
  run(cam, CAMERA_CONTROL.overviewZoomMs + 32, { tankX: 240, projectileX: null });
  const back = cam.snapshot();
  assert.equal(back.overviewPhase, 'idle');
  assertClose(back.overviewProgress, 0);
  assertClose(back.overviewZoomFactor, 1);
  assertClose(back.appliedFocusX, CAMERA_VIEW.width / 2, 1e-6, 'вернулись к танку у края');
  assert.equal(back.focusX, CAMERA_VIEW.width / 2);
});

test('камера: зум-обзор — повторные нажатия/колесо не ломают состояние', () => {
  const input = { tankX: 240, projectileX: null };
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.triggerOverview();
  run(cam, CAMERA_CONTROL.overviewZoomMs * 0.5, input);
  const mid = cam.snapshot().overviewProgress;
  assert.ok(mid > 0 && mid < 1);
  // Повторный вызов во время отъезда не сбрасывает прогресс.
  cam.triggerOverview();
  cam.step(1, input);
  assert.ok(cam.snapshot().overviewProgress >= mid, 'прогресс не откатился');

  // Дошли до удержания, повторно продлеваем удержание.
  run(cam, CAMERA_CONTROL.overviewZoomMs + 16, input);
  assert.equal(cam.snapshot().overviewPhase, 'holding');
  run(cam, CAMERA_CONTROL.overviewHoldMs * 0.8, input);
  cam.triggerOverview();
  run(cam, CAMERA_CONTROL.overviewHoldMs * 0.8, input);
  assert.equal(cam.snapshot().overviewPhase, 'holding', 'удержание продлено');
  run(cam, CAMERA_CONTROL.overviewHoldMs * 0.5, input);
  assert.equal(cam.snapshot().overviewPhase, 'zoomingIn');

  // Передумали во время возврата — плавно едем обратно к полной карте без скачка.
  const progressBefore = cam.snapshot().overviewProgress;
  cam.triggerOverview();
  assert.equal(cam.snapshot().overviewPhase, 'zoomingOut');
  assertClose(cam.snapshot().overviewProgress, progressBefore, 1e-9, 'без скачка');
  run(cam, CAMERA_CONTROL.overviewZoomMs + 16, input);
  assert.equal(cam.snapshot().overviewPhase, 'holding');
  assertClose(cam.snapshot().overviewProgress, 1);
});

test('камера: начало хода — плавный переезд за focusMoveMs с ease и без рывка повторно', () => {
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  assertClose(cam.snapshot().focusX, WORLD_WIDTH / 2);
  // Старт боя: переезд из центра карты к танку игрока (клэмп к левому краю 640).
  cam.onTurnStart(240);
  cam.step(0, { tankX: 240, projectileX: null });
  assertClose(easeInOutCubic(0), 0);
  // Половина времени — примерно половина пути (easeInOutCubic(0.5) = 0.5).
  cam.step(CAMERA_CONTROL.focusMoveMs / 2, { tankX: 240, projectileX: null });
  assertClose(cam.snapshot().focusX, 1200 + (640 - 1200) * 0.5, 1e-6, 'середина переезда');
  const midFocus = cam.snapshot().focusX;
  // Повторный вызов с той же целью не перезапускает анимацию и не прыгает.
  cam.onTurnStart(240);
  assertClose(cam.snapshot().focusX, midFocus, 1e-9, 'нет рывка при повторе');
  cam.step(CAMERA_CONTROL.focusMoveMs / 2, { tankX: 240, projectileX: null });
  assertClose(cam.snapshot().focusX, 640, 1e-6, 'переезд завершён');
  assert.equal(cam.snapshot().moveActive, false);

  // Смена хода на врага (2160 → клэмп 1760) и обратно.
  cam.onTurnStart(2160);
  cam.step(CAMERA_CONTROL.focusMoveMs / 2, { tankX: 2160, projectileX: null });
  assert.ok(cam.snapshot().focusX > 640 && cam.snapshot().focusX < 1760);
  cam.step(CAMERA_CONTROL.focusMoveMs, { tankX: 2160, projectileX: null });
  assertClose(cam.snapshot().focusX, 1760, 1e-6);
  cam.onTurnStart(240);
  cam.step(CAMERA_CONTROL.focusMoveMs + 1, { tankX: 240, projectileX: null });
  assertClose(cam.snapshot().focusX, 640, 1e-6);
});

test('камера: ручная панорама клэмпится миром, прицел мягко возвращает к танку', () => {
  const tankX = 240;
  const input = { tankX, projectileX: null };
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, input);
  assertClose(cam.snapshot().focusX, 640);

  // Тянем вправо (смотрим врага): фокус растёт до 1760 и не выходит за мир.
  cam.panBy(400);
  assert.equal(cam.snapshot().mode, 'pan');
  assertClose(cam.snapshot().focusX, 1040);
  cam.step(500, input);
  assertClose(cam.snapshot().focusX, 1040, 1e-9, 'панорама не уезжает сама');
  cam.panBy(5000);
  assertClose(cam.snapshot().focusX, 1760, 1e-6, 'клэмп справа');
  cam.panBy(-99999);
  assertClose(cam.snapshot().focusX, 640, 1e-6, 'клэмп слева');
  cam.panBy(300);
  assertClose(cam.snapshot().focusX, 940);

  // Начало прицеливания: мягкий возврат к танку за aimReturnMs.
  cam.onAimStart();
  assert.equal(cam.snapshot().mode, 'follow');
  assert.equal(cam.snapshot().moveActive, true);
  cam.step(CAMERA_CONTROL.aimReturnMs / 2, input);
  assert.ok(cam.snapshot().focusX < 940 && cam.snapshot().focusX > 640);
  cam.step(CAMERA_CONTROL.aimReturnMs, input);
  assertClose(cam.snapshot().focusX, 640, 1e-6, 'вернулись к танку');
});

test('камера: слежение за снарядом плавное, с мёртвой зоной, без рывка на отскоке', () => {
  const tankX = 240;
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, { tankX, projectileX: null });
  assertClose(cam.snapshot().focusX, 640);

  // Снаряд летит вправо: камера плавно догоняет, шаг за кадр ограничен.
  let projX = 400;
  cam.step(16, { tankX, projectileX: projX });
  assert.equal(cam.snapshot().mode, 'projectile');
  let prev = cam.snapshot().focusX;
  for (let i = 0; i < 80; i += 1) {
    projX += 15; // 937.5 px/s — в пределах мира
    cam.step(16, { tankX, projectileX: projX });
    const cur = cam.snapshot().focusX;
    assert.ok(cur - prev <= 45, `скорость камеры ограничена плавным lerp: ${cur - prev}`);
    assert.ok(cur >= prev - 1e-9, 'камера следует вправо');
    prev = cur;
  }
  // Снаряд в кадре: отклонение от центра не больше половины экрана.
  assert.ok(Math.abs(projX - cam.snapshot().appliedFocusX) < CAMERA_VIEW.width / 2);

  // Отскок: цель резко прыгает влево — фокус не прыгает, а плавно разворачивается.
  const beforeBounce = cam.snapshot().focusX;
  cam.step(16, { tankX, projectileX: projX - 300 });
  const afterBounce = cam.snapshot().focusX;
  assert.ok(beforeBounce - afterBounce >= 0, 'плавный разворот');
  assert.ok(beforeBounce - afterBounce < 45, 'нет рывка на отскоке');

  // У края мира камера уважает границы [0, WORLD_WIDTH].
  for (let i = 0; i < 120; i += 1) {
    cam.step(16, { tankX, projectileX: 100 });
  }
  assertClose(cam.snapshot().appliedFocusX, 640, 1e-6, 'левый край');
  for (let i = 0; i < 300; i += 1) {
    cam.step(16, { tankX, projectileX: 2600 });
  }
  assertClose(cam.snapshot().appliedFocusX, 1760, 1e-6, 'правый край');
});

test('камера: после взрыва задерживается ~700 мс, затем возвращается к танку', () => {
  const tankX = 240;
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, { tankX, projectileX: null });

  // Снаряд летит к позиции 1500 и взрывается.
  for (let i = 0; i < 90; i += 1) {
    cam.step(16, { tankX, projectileX: 900 + i * 7 });
  }
  cam.onExplosion(1500);
  cam.step(16, { tankX, projectileX: null });
  let s = cam.snapshot();
  assert.equal(s.mode, 'hold');
  assertClose(s.holdX, 1500, 1e-6);
  assert.ok(s.holdRemainingMs > CAMERA_CONTROL.impactHoldMs - 20);
  const holdFocus = s.focusX;

  // Через 350 мс всё ещё держим точку взрыва (с доводкой без рывка).
  run(cam, 350, { tankX, projectileX: null }, 50);
  s = cam.snapshot();
  assert.equal(s.mode, 'hold');
  assert.ok(s.holdRemainingMs > 300);
  assertClose(s.focusX, 1500, 2, 'камера в точке взрыва');

  // Суммарно после 700+16 мс — уже возврат к танку.
  let left = CAMERA_CONTROL.impactHoldMs - 366 + 20;
  while (left > 0) {
    cam.step(Math.min(16, left), { tankX, projectileX: null });
    left -= 16;
  }
  s = cam.snapshot();
  assert.equal(s.mode, 'follow');
  assert.equal(s.moveActive, true);
  run(cam, CAMERA_CONTROL.focusMoveMs + 32, { tankX, projectileX: null });
  s = cam.snapshot();
  assertClose(s.focusX, 640, 1e-6, 'вернулись к танку');
  assert.ok(holdFocus > 640);
});

test('камера: цепочка взрывов продлевает удержание и не обрывается (якорь — основной взрыв)', () => {
  const tankX = 2160;
  const input = { tankX, projectileX: null };
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, input);

  cam.onExplosion(1500);
  cam.step(0, input);
  assert.equal(cam.snapshot().mode, 'hold');
  assertClose(cam.snapshot().holdX, 1500);

  run(cam, 500, input);
  assert.equal(cam.snapshot().mode, 'hold');
  // Цепное звено через 150 мс после основного взрыва (на 500 мс):
  cam.onExplosion(1540);
  let s = cam.snapshot();
  assertClose(s.holdRemainingMs, CAMERA_CONTROL.impactHoldMs, 1e-6, 'таймер перезапущен');
  assertClose(s.holdX, 1500, 1e-6, 'якорь не прыгает на соседнюю бочку');

  // Ещё через 400 мс (суммарно 900 мс от первого) всё ещё держим — цепочка не оборвана.
  run(cam, 400, input);
  s = cam.snapshot();
  assert.equal(s.mode, 'hold');
  assert.ok(s.holdRemainingMs > 250);
  // После 700 мс от последнего звена — возврат.
  run(cam, 400, input);
  assert.equal(cam.snapshot().mode, 'follow');
});

test('камера: залп — следим за оставшимися снарядами, задержка после последнего попадания', () => {
  const tankX = 240;
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, { tankX, projectileX: null });

  cam.step(16, { tankX, projectileX: 900 });
  assert.equal(cam.snapshot().mode, 'projectile');
  // Первая ракета залпа попала, две ещё в полёте: продолжаем следить, hold не включаем.
  cam.onExplosion(1200);
  cam.step(16, { tankX, projectileX: 1250 });
  assert.equal(cam.snapshot().mode, 'projectile');
  // Вторая попала, последняя в полёте — якорь будущего удержания обновляется.
  cam.onExplosion(1260);
  cam.step(16, { tankX, projectileX: 1300 });
  assert.equal(cam.snapshot().mode, 'projectile');
  // Последняя попала.
  cam.onExplosion(1340);
  cam.step(16, { tankX, projectileX: null });
  const s = cam.snapshot();
  assert.equal(s.mode, 'hold');
  assertClose(s.holdX, 1340, 1e-6, 'держим последнее попадание залпа');
  assert.ok(s.holdRemainingMs > CAMERA_CONTROL.impactHoldMs - 20);
});

test('камера: промах/установка мины без взрыва возвращают камеру к танку', () => {
  const tankX = 240;
  const input = { tankX, projectileX: null };
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, input);

  for (let i = 0; i < 40; i += 1) cam.step(16, { tankX, projectileX: 1000 });
  assert.equal(cam.snapshot().mode, 'projectile');
  cam.step(16, { tankX, projectileX: null });
  assert.equal(cam.snapshot().mode, 'follow');
  assert.equal(cam.snapshot().moveActive, true);
  run(cam, CAMERA_CONTROL.focusMoveMs + 32, input);
  assertClose(cam.snapshot().focusX, 640, 1e-6);
});

test('камера: начало хода отменяет обзор/удержание и плавно едет к новому танку', () => {
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.triggerOverview();
  run(cam, CAMERA_CONTROL.overviewZoomMs + 16, { tankX: 240, projectileX: null });
  assert.equal(cam.snapshot().overviewPhase, 'holding');
  cam.onExplosion(1000);
  cam.step(0, { tankX: 240, projectileX: null });
  // hold не включается? onTurnStart сбросит всё.
  cam.onTurnStart(2160);
  assert.equal(cam.snapshot().mode, 'follow');
  assert.equal(cam.snapshot().moveActive, true);
  assert.equal(cam.snapshot().overviewPhase, 'zoomingIn');
  // Идём к врагу и одновременно плавно возвращаем зум.
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, { tankX: 2160, projectileX: null });
  assertClose(cam.snapshot().focusX, 1760, 1e-6);
  assert.equal(cam.snapshot().overviewPhase, 'idle');
});

test('камера: reset сбрасывает состояние без залипших твинов/обзора/задержек', () => {
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.triggerOverview();
  cam.onTurnStart(2160);
  cam.onExplosion(1000);
  cam.step(50, { tankX: 2160, projectileX: 1200 });
  cam.reset(640);
  const s = cam.snapshot();
  assert.equal(s.mode, 'follow');
  assert.equal(s.moveActive, false);
  assert.equal(s.projectileX, null);
  assert.equal(s.holdRemainingMs, 0);
  assert.equal(s.overviewPhase, 'idle');
  assert.equal(s.overviewProgress, 0);
  assertClose(s.focusX, 640);
});

test('камера: followLerp и easing — корректные края и монотонность', () => {
  assertClose(followLerp(0, 100, 0, 8), 0);
  assertClose(followLerp(0, 100, 100000, 8), 100, 1e-6);
  assert.ok(followLerp(0, 100, 16, 8) > 0 && followLerp(0, 100, 16, 8) < 100);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
  assertClose(easeInOutCubic(0.5), 0.5);
  assert.ok(GAME.height > 0);
});
