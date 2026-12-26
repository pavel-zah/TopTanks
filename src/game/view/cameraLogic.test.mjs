// Unit-тесты чистой логики умной камеры (node --test, без Phaser/DOM).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA_CONTROL, CAMERA_VIEW, GAME, TANK, WORLD_WIDTH } from '../constants.ts';
import {
  CameraLogic,
  clampCameraFocus,
  easeInOutCubic,
  followLerp,
  keepTanksInView,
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
  // Базовое окно 1280 в мире 1500: центр может быть в [640, 860].
  const leftFocus = CAMERA_VIEW.width / 2;
  const rightFocus = WORLD_WIDTH - CAMERA_VIEW.width / 2;
  assert.equal(clampCameraFocus(0, CAMERA_VIEW.width), leftFocus);
  assert.equal(clampCameraFocus(99999, CAMERA_VIEW.width), rightFocus);
  assert.equal(clampCameraFocus(WORLD_WIDTH / 2, CAMERA_VIEW.width), WORLD_WIDTH / 2);
  assert.equal(clampCameraFocus(TANK.playerX, CAMERA_VIEW.width), leftFocus);
  assert.equal(clampCameraFocus(TANK.enemyX, CAMERA_VIEW.width), rightFocus);
  // Окно во всю карту (обзор): центр строго в середине мира.
  assert.equal(clampCameraFocus(TANK.playerX, WORLD_WIDTH), WORLD_WIDTH / 2);
  assert.equal(clampCameraFocus(WORLD_WIDTH - 100, CAMERA_VIEW.width, WORLD_WIDTH), rightFocus);
  // Мусор не ломает границы.
  assert.equal(clampCameraFocus(Number.NaN, CAMERA_VIEW.width), WORLD_WIDTH / 2);
});

test('камера: keepTanksInView кадрирует обоих танков и не ломает фокус активного', () => {
  const leftFocus = CAMERA_VIEW.width / 2;
  const rightFocus = WORLD_WIDTH - CAMERA_VIEW.width / 2;
  // На старте фокус активного танка уже показывает обоих.
  assert.equal(keepTanksInView(TANK.playerX, TANK.playerX, TANK.enemyX), leftFocus);
  assert.equal(keepTanksInView(TANK.enemyX, TANK.playerX, TANK.enemyX), rightFocus);
  // Танк отброшен к левому краю, ход врага: камера сдвигается, чтобы левый танк не ушёл за край.
  const framedLeft = keepTanksInView(TANK.enemyX, 150, TANK.enemyX);
  assert.ok(framedLeft < rightFocus, 'фокус смещён левее');
  const viewLeft = framedLeft - CAMERA_VIEW.width / 2;
  const viewRight = framedLeft + CAMERA_VIEW.width / 2;
  assert.ok(viewLeft <= 150 - TANK.visualHalfWidth + 1e-6, 'левый танк целиком в кадре');
  assert.ok(viewRight >= TANK.enemyX + TANK.visualHalfWidth - 1e-6, 'правый танк целиком в кадре');
  // Танк отброшен к правому краю, ход игрока — зеркально.
  const framedRight = keepTanksInView(TANK.playerX, TANK.playerX, 1350);
  assert.ok(framedRight > leftFocus, 'фокус смещён правее');
  assert.ok(framedRight - CAMERA_VIEW.width / 2 <= TANK.playerX - TANK.visualHalfWidth + 1e-6);
  assert.ok(framedRight + CAMERA_VIEW.width / 2 >= 1350 + TANK.visualHalfWidth - 1e-6);
  // Развести танки шире окна невозможно — возвращается обычный фокус активного танка.
  assert.equal(keepTanksInView(TANK.playerX, 100, 1400), leftFocus);
  // Некорректные координаты не ломают фокус.
  assert.equal(keepTanksInView(TANK.playerX, Number.NaN, TANK.enemyX), leftFocus);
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
  const leftFocus = CAMERA_VIEW.width / 2;
  const input = { tankX: TANK.playerX, projectileX: null };
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.step(0, input);
  cam.onTurnStart(TANK.playerX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, input);
  assertClose(cam.snapshot().appliedFocusX, leftFocus, 1e-6, 'танк у левого края');
  cam.triggerOverview();
  run(cam, CAMERA_CONTROL.overviewZoomMs + 16, input);
  const overview = cam.snapshot();
  assert.equal(overview.overviewPhase, 'holding');
  assertClose(overview.overviewProgress, 1);
  assertClose(overview.viewWidth, WORLD_WIDTH, 1e-6, 'видна вся ширина мира');
  assertClose(overview.appliedFocusX, WORLD_WIDTH / 2, 1e-6, 'обзор центрирован');
  // После удержания и возврата камера снова у танка, а не в центре карты.
  run(cam, CAMERA_CONTROL.overviewHoldMs + 16, input);
  assert.equal(cam.snapshot().overviewPhase, 'zoomingIn');
  run(cam, CAMERA_CONTROL.overviewZoomMs + 32, input);
  const back = cam.snapshot();
  assert.equal(back.overviewPhase, 'idle');
  assertClose(back.overviewProgress, 0);
  assertClose(back.overviewZoomFactor, 1);
  assertClose(back.appliedFocusX, leftFocus, 1e-6, 'вернулись к танку у края');
  assert.equal(back.focusX, leftFocus);
});

test('камера: зум-обзор — повторные нажатия/колесо не ломают состояние', () => {
  const input = { tankX: TANK.playerX, projectileX: null };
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
  const leftFocus = CAMERA_VIEW.width / 2;
  const rightFocus = WORLD_WIDTH - CAMERA_VIEW.width / 2;
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  assertClose(cam.snapshot().focusX, WORLD_WIDTH / 2);
  // Старт боя: переезд из центра карты к танку игрока (клэмп к левому краю 640).
  cam.onTurnStart(TANK.playerX);
  cam.step(0, { tankX: TANK.playerX, projectileX: null });
  assertClose(easeInOutCubic(0), 0);
  // Половина времени — примерно половина пути (easeInOutCubic(0.5) = 0.5).
  cam.step(CAMERA_CONTROL.focusMoveMs / 2, { tankX: TANK.playerX, projectileX: null });
  assertClose(
    cam.snapshot().focusX,
    WORLD_WIDTH / 2 + (leftFocus - WORLD_WIDTH / 2) * 0.5,
    1e-6,
    'середина переезда',
  );
  const midFocus = cam.snapshot().focusX;
  // Повторный вызов с той же целью не перезапускает анимацию и не прыгает.
  cam.onTurnStart(TANK.playerX);
  assertClose(cam.snapshot().focusX, midFocus, 1e-9, 'нет рывка при повторе');
  cam.step(CAMERA_CONTROL.focusMoveMs / 2, { tankX: TANK.playerX, projectileX: null });
  assertClose(cam.snapshot().focusX, leftFocus, 1e-6, 'переезд завершён');
  assert.equal(cam.snapshot().moveActive, false);

  // Смена хода на врага (1200 → клэмп 860) и обратно.
  cam.onTurnStart(TANK.enemyX);
  cam.step(CAMERA_CONTROL.focusMoveMs / 2, { tankX: TANK.enemyX, projectileX: null });
  assert.ok(cam.snapshot().focusX > leftFocus && cam.snapshot().focusX < rightFocus);
  cam.step(CAMERA_CONTROL.focusMoveMs, { tankX: TANK.enemyX, projectileX: null });
  assertClose(cam.snapshot().focusX, rightFocus, 1e-6);
  cam.onTurnStart(TANK.playerX);
  cam.step(CAMERA_CONTROL.focusMoveMs + 1, { tankX: TANK.playerX, projectileX: null });
  assertClose(cam.snapshot().focusX, leftFocus, 1e-6);
});

test('камера: ручная панорама клэмпится миром, прицел мягко возвращает к танку', () => {
  const leftFocus = CAMERA_VIEW.width / 2;
  const rightFocus = WORLD_WIDTH - CAMERA_VIEW.width / 2;
  const tankX = TANK.playerX;
  const input = { tankX, projectileX: null };
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, input);
  assertClose(cam.snapshot().focusX, leftFocus);

  // Панорама вправо ограничена правым краем мира (860).
  cam.panBy(100);
  assert.equal(cam.snapshot().mode, 'pan');
  assertClose(cam.snapshot().focusX, leftFocus + 100);
  cam.step(500, input);
  assertClose(cam.snapshot().focusX, leftFocus + 100, 1e-9, 'панорама не уезжает сама');
  cam.panBy(5000);
  assertClose(cam.snapshot().focusX, rightFocus, 1e-6, 'клэмп справа');
  cam.panBy(-99999);
  assertClose(cam.snapshot().focusX, leftFocus, 1e-6, 'клэмп слева');
  cam.panBy(60);
  assertClose(cam.snapshot().focusX, leftFocus + 60);

  // Начало прицеливания: мягкий возврат к танку за aimReturnMs.
  cam.onAimStart();
  assert.equal(cam.snapshot().mode, 'follow');
  assert.equal(cam.snapshot().moveActive, true);
  cam.step(CAMERA_CONTROL.aimReturnMs / 2, input);
  assert.ok(cam.snapshot().focusX < leftFocus + 60 && cam.snapshot().focusX > leftFocus);
  cam.step(CAMERA_CONTROL.aimReturnMs, input);
  assertClose(cam.snapshot().focusX, leftFocus, 1e-6, 'вернулись к танку');
});

test('камера: слежение за снарядом плавное, с мёртвой зоной, без рывка на отскоке', () => {
  const leftFocus = CAMERA_VIEW.width / 2;
  const rightFocus = WORLD_WIDTH - CAMERA_VIEW.width / 2;
  const tankX = TANK.playerX;
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, { tankX, projectileX: null });
  assertClose(cam.snapshot().focusX, leftFocus);

  // Снаряд летит вправо: камера плавно догоняет, шаг за кадр ограничен.
  let projX = 400;
  cam.step(16, { tankX, projectileX: projX });
  assert.equal(cam.snapshot().mode, 'projectile');
  let prev = cam.snapshot().focusX;
  for (let i = 0; i < 60; i += 1) {
    projX += 12; // 750 px/s — в пределах мира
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
  cam.step(16, { tankX, projectileX: projX - 400 });
  const afterBounce = cam.snapshot().focusX;
  assert.ok(beforeBounce - afterBounce >= 0, 'плавный разворот');
  assert.ok(beforeBounce - afterBounce < 45, 'нет рывка на отскоке');

  // У края мира камера уважает границы [0, WORLD_WIDTH].
  for (let i = 0; i < 120; i += 1) {
    cam.step(16, { tankX, projectileX: 100 });
  }
  assertClose(cam.snapshot().appliedFocusX, leftFocus, 1e-6, 'левый край');
  for (let i = 0; i < 300; i += 1) {
    cam.step(16, { tankX, projectileX: WORLD_WIDTH + 200 });
  }
  assertClose(cam.snapshot().appliedFocusX, rightFocus, 1e-6, 'правый край');
});

test('камера: после взрыва задерживается ~700 мс, затем возвращается к танку', () => {
  const tankX = TANK.playerX;
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, { tankX, projectileX: null });

  // Снаряд летит к позиции 820 и взрывается (в пределах диапазона фокуса [640, 860]).
  for (let i = 0; i < 90; i += 1) {
    cam.step(16, { tankX, projectileX: 600 + i * 2.4 });
  }
  cam.onExplosion(820);
  cam.step(16, { tankX, projectileX: null });
  let s = cam.snapshot();
  assert.equal(s.mode, 'hold');
  assertClose(s.holdX, 820, 1e-6);
  assert.ok(s.holdRemainingMs > CAMERA_CONTROL.impactHoldMs - 20);
  const holdFocus = s.focusX;

  // Через 350 мс всё ещё держим точку взрыва (с доводкой без рывка).
  run(cam, 350, { tankX, projectileX: null }, 50);
  s = cam.snapshot();
  assert.equal(s.mode, 'hold');
  assert.ok(s.holdRemainingMs > 300);
  assertClose(s.focusX, 820, 2, 'камера в точке взрыва');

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
  assertClose(s.focusX, CAMERA_VIEW.width / 2, 1e-6, 'вернулись к танку');
  assert.ok(holdFocus > CAMERA_VIEW.width / 2);
});

test('камера: цепочка взрывов продлевает удержание и не обрывается (якорь — основной взрыв)', () => {
  const tankX = TANK.enemyX;
  const input = { tankX, projectileX: null };
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, input);

  cam.onExplosion(800);
  cam.step(0, input);
  assert.equal(cam.snapshot().mode, 'hold');
  assertClose(cam.snapshot().holdX, 800);

  run(cam, 500, input);
  assert.equal(cam.snapshot().mode, 'hold');
  // Цепное звено через 150 мс после основного взрыва (на 500 мс):
  cam.onExplosion(820);
  let s = cam.snapshot();
  assertClose(s.holdRemainingMs, CAMERA_CONTROL.impactHoldMs, 1e-6, 'таймер перезапущен');
  assertClose(s.holdX, 800, 1e-6, 'якорь не прыгает на соседнюю бочку');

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
  const tankX = TANK.playerX;
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, { tankX, projectileX: null });

  cam.step(16, { tankX, projectileX: 700 });
  assert.equal(cam.snapshot().mode, 'projectile');
  // Первая ракета залпа попала, две ещё в полёте: продолжаем следить, hold не включаем.
  cam.onExplosion(760);
  cam.step(16, { tankX, projectileX: 780 });
  assert.equal(cam.snapshot().mode, 'projectile');
  // Вторая попала, последняя в полёте — якорь будущего удержания обновляется.
  cam.onExplosion(800);
  cam.step(16, { tankX, projectileX: 810 });
  assert.equal(cam.snapshot().mode, 'projectile');
  // Последняя попала.
  cam.onExplosion(830);
  cam.step(16, { tankX, projectileX: null });
  const s = cam.snapshot();
  assert.equal(s.mode, 'hold');
  assertClose(s.holdX, 830, 1e-6, 'держим последнее попадание залпа');
  assert.ok(s.holdRemainingMs > CAMERA_CONTROL.impactHoldMs - 20);
});

test('камера: промах/установка мины без взрыва возвращают камеру к танку', () => {
  const tankX = TANK.playerX;
  const input = { tankX, projectileX: null };
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(tankX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, input);

  for (let i = 0; i < 40; i += 1) cam.step(16, { tankX, projectileX: 800 });
  assert.equal(cam.snapshot().mode, 'projectile');
  cam.step(16, { tankX, projectileX: null });
  assert.equal(cam.snapshot().mode, 'follow');
  assert.equal(cam.snapshot().moveActive, true);
  run(cam, CAMERA_CONTROL.focusMoveMs + 32, input);
  assertClose(cam.snapshot().focusX, CAMERA_VIEW.width / 2, 1e-6);
});

test('камера: начало хода отменяет обзор/удержание и плавно едет к новому танку', () => {
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.triggerOverview();
  run(cam, CAMERA_CONTROL.overviewZoomMs + 16, { tankX: TANK.playerX, projectileX: null });
  assert.equal(cam.snapshot().overviewPhase, 'holding');
  cam.onExplosion(820);
  cam.step(0, { tankX: TANK.playerX, projectileX: null });
  // hold не включается? onTurnStart сбросит всё.
  cam.onTurnStart(TANK.enemyX);
  assert.equal(cam.snapshot().mode, 'follow');
  assert.equal(cam.snapshot().moveActive, true);
  assert.equal(cam.snapshot().overviewPhase, 'zoomingIn');
  // Идём к врагу и одновременно плавно возвращаем зум.
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, { tankX: TANK.enemyX, projectileX: null });
  assertClose(
    cam.snapshot().focusX,
    WORLD_WIDTH - CAMERA_VIEW.width / 2,
    1e-6,
  );
  assert.equal(cam.snapshot().overviewPhase, 'idle');
});

test('камера: reset сбрасывает состояние без залипших твинов/обзора/задержек', () => {
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.triggerOverview();
  cam.onTurnStart(TANK.enemyX);
  cam.onExplosion(820);
  cam.step(50, { tankX: TANK.enemyX, projectileX: 700 });
  const resetFocusX = CAMERA_VIEW.width / 2;
  cam.reset(resetFocusX);
  const s = cam.snapshot();
  assert.equal(s.mode, 'follow');
  assert.equal(s.moveActive, false);
  assert.equal(s.projectileX, null);
  assert.equal(s.holdRemainingMs, 0);
  assert.equal(s.overviewPhase, 'idle');
  assert.equal(s.overviewProgress, 0);
  assertClose(s.focusX, resetFocusX);
});

test('камера: setViewWidth пересчитывает клэмпы и обзор для окна шире/уже 1280', () => {
  const wideView = 1472;
  const cam = new CameraLogic(WORLD_WIDTH / 2);
  cam.onTurnStart(TANK.playerX);
  run(cam, CAMERA_CONTROL.focusMoveMs + 16, { tankX: TANK.playerX, projectileX: null });
  assertClose(cam.snapshot().focusX, CAMERA_VIEW.width / 2);
  cam.setViewWidth(wideView);
  assertClose(cam.snapshot().focusX, wideView / 2, 1e-6, 'левый край окна прижат к 0');
  assertClose(cam.snapshot().appliedFocusX, wideView / 2, 1e-6);
  cam.triggerOverview();
  run(cam, CAMERA_CONTROL.overviewZoomMs + 16, { tankX: TANK.playerX, projectileX: null });
  assertClose(cam.snapshot().overviewZoomFactor, wideView / WORLD_WIDTH, 1e-6);
  assertClose(cam.snapshot().viewWidth, WORLD_WIDTH, 1e-6);
  assertClose(cam.snapshot().appliedFocusX, WORLD_WIDTH / 2, 1e-6);
  // Окно во всю ширину мира: обзор — no-op, фокус в центре.
  cam.setViewWidth(WORLD_WIDTH);
  assertClose(cam.snapshot().focusX, WORLD_WIDTH / 2, 1e-6);
  assertClose(overviewBaseZoomFactor(WORLD_WIDTH, WORLD_WIDTH), 1);

  // Узкое окно (портрет ~1080): диапазон фокуса сужается до [540, 960].
  const narrow = new CameraLogic(0, { viewWidth: 1080 });
  assertClose(narrow.snapshot().focusX, 540, 1e-6);
  narrow.onTurnStart(TANK.enemyX);
  run(narrow, CAMERA_CONTROL.focusMoveMs + 16, { tankX: TANK.enemyX, projectileX: null });
  assertClose(narrow.snapshot().focusX, 960, 1e-6);
  assertClose(clampCameraFocus(99999, 1080, WORLD_WIDTH), 960, 1e-6);
  // keepTanksInView учитывает фактическую ширину окна (оба танка в кадре).
  const focused = keepTanksInView(
    TANK.playerX,
    TANK.playerX,
    TANK.enemyX,
    TANK.visualHalfWidth,
    1080,
    WORLD_WIDTH,
  );
  assert.ok(focused - 540 <= TANK.playerX - TANK.visualHalfWidth + 1e-6);
  assert.ok(focused + 540 >= TANK.enemyX + TANK.visualHalfWidth - 1e-6);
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
