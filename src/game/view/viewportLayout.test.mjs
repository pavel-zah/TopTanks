// Юнит-тесты адаптивной раскладки боя (node --test, без Phaser/DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA_VIEW, GAME, MOVEMENT, TANK, WORLD_WIDTH } from '../constants.ts';
import {
  clampCameraLeft,
  clampDevicePixelRatio,
  computeCameraViewRect,
  computeHudLayout,
  computeOverlayStageLayout,
  computeViewportMetrics,
  computeViewportMetricsFromPixels,
  normalizeSafeArea,
  STICK_SHIFT_X_RATIO,
  STICK_SHIFT_Y_RATIO,
} from './viewportLayout.ts';

function assertClose(actual, expected, epsilon = 1e-6, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} vs ${expected}`,
  );
}

function rectIntersectsCircle(cx, cy, radius, left, top, right, bottom) {
  const nearestX = Math.max(left, Math.min(cx, right));
  const nearestY = Math.max(top, Math.min(cy, bottom));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy < radius * radius - 1e-6;
}

test('clampDevicePixelRatio: ограничивает DPR сверху двойкой и не ломается на мусоре', () => {
  assert.equal(clampDevicePixelRatio(0), 1);
  assert.equal(clampDevicePixelRatio(Number.NaN), 1);
  assert.equal(clampDevicePixelRatio(1), 1);
  assert.equal(clampDevicePixelRatio(1.5), 1.5);
  assert.equal(clampDevicePixelRatio(2), 2);
  assert.equal(clampDevicePixelRatio(3), 2);
});

test('normalizeSafeArea: отрицательные/NaN превращаются в 0', () => {
  assert.deepEqual(normalizeSafeArea(undefined), { top: 0, right: 0, bottom: 0, left: 0 });
  assert.deepEqual(normalizeSafeArea({ top: 12, right: -5, bottom: Number.NaN, left: 3 }), {
    top: 12,
    right: 0,
    bottom: 0,
    left: 3,
  });
});

test('viewport 16:9: камера показывает окно 1280 px мира и ограничена [0, WORLD_WIDTH]', () => {
  const m = computeViewportMetrics(1920, 1080, 1);
  assert.equal(m.pixelWidth, 1920);
  assert.equal(m.pixelHeight, 1080);
  assertClose(m.zoom, 1920 / CAMERA_VIEW.width);
  assert.equal(m.worldLeft, 0);
  assert.equal(m.worldRight, CAMERA_VIEW.width);
  assert.ok(m.worldLeft >= 0 && m.worldRight <= WORLD_WIDTH);
  assertClose(m.worldRight - m.worldLeft, CAMERA_VIEW.width, 1e-9, 'видна часть ширины мира');
  assert.ok(m.worldRight - m.worldLeft < WORLD_WIDTH, 'виден не весь мир');
  assertClose(m.worldBottom - m.worldTop, 720);
  assertClose(m.worldTop, -40);
  assertClose(m.worldBottom, 680);
  assertClose(m.worldUnitsPerCssX, CAMERA_VIEW.width / 1920);
  assertClose(m.worldUnitsPerCssY, 720 / 1080);
});

test('viewport 16:10 и Retina: DPR учитывается в буфере, пропорции мира сохраняются', () => {
  const m = computeViewportMetrics(1280, 720, 2);
  assert.equal(m.dpr, 2);
  assert.equal(m.pixelWidth, 2560);
  assert.equal(m.pixelHeight, 1440);
  assertClose(m.zoom, 2560 / CAMERA_VIEW.width);
  assertClose(m.worldBottom - m.worldTop, 720);
  assertClose(m.worldTop, -40);
  assertClose(m.worldBottom, 680);
  assertClose(m.worldUnitsPerCssX, 1);
  assertClose(m.worldUnitsPerCssY, 1);
});

test('viewport 4:3: окно мира центрируется по вертикали (сверху небо, снизу кислота)', () => {
  const m = computeViewportMetrics(1024, 768, 1);
  assertClose(m.zoom, 1024 / CAMERA_VIEW.width);
  assertClose(m.worldTop, -160);
  assertClose(m.worldBottom, 800);
  assertClose(m.worldLeft, 0);
  assertClose(m.worldRight, CAMERA_VIEW.width);
  assertClose(m.worldUnitsPerCssX, CAMERA_VIEW.width / 1024);
  assertClose(m.worldUnitsPerCssY, 960 / 768);
});

test('viewport портрет: окно мира по ширине центрировано по высоте', () => {
  const m = computeViewportMetrics(900, 1200, 1);
  assertClose(m.zoom, 900 / CAMERA_VIEW.width);
  const visibleHeight = 1200 / (900 / CAMERA_VIEW.width);
  assertClose(m.worldTop, GAME.height / 2 - visibleHeight / 2);
  assertClose(m.worldBottom, GAME.height / 2 + visibleHeight / 2);
  assertClose(m.worldLeft, 0);
  assertClose(m.worldRight, CAMERA_VIEW.width);
});

test('viewport: фокус на танке центрирует окно и клэмпится границами мира', () => {
  const left = computeViewportMetrics(1920, 1080, 1, 0);
  assert.equal(left.worldLeft, 0);
  assert.equal(left.worldRight, CAMERA_VIEW.width);

  const player = computeViewportMetrics(1920, 1080, 1, TANK.playerX);
  assert.equal(player.worldLeft, 0, 'игрок у левого края — окно прижато к 0');
  assert.equal(player.worldRight, CAMERA_VIEW.width);

  const enemy = computeViewportMetrics(1920, 1080, 1, TANK.enemyX);
  assert.equal(enemy.worldLeft, WORLD_WIDTH - CAMERA_VIEW.width);
  assert.equal(enemy.worldRight, WORLD_WIDTH);

  const center = computeViewportMetrics(
    1920,
    1080,
    1,
    WORLD_WIDTH / 2,
  );
  assertClose(center.worldLeft, WORLD_WIDTH / 2 - CAMERA_VIEW.width / 2);
  assertClose(center.worldRight, WORLD_WIDTH / 2 + CAMERA_VIEW.width / 2);

  const outsideRight = computeViewportMetrics(1920, 1080, 1, 99999);
  assert.equal(outsideRight.worldLeft, WORLD_WIDTH - CAMERA_VIEW.width);
  assert.equal(outsideRight.worldRight, WORLD_WIDTH);
  const outsideLeft = computeViewportMetrics(1920, 1080, 1, -99999);
  assert.equal(outsideLeft.worldLeft, 0);
  assert.equal(outsideLeft.worldRight, CAMERA_VIEW.width);
  const garbage = computeViewportMetrics(1920, 1080, 1, Number.NaN);
  assert.equal(garbage.worldLeft, 0);
});

test('clampCameraLeft и computeCameraViewRect: границы мира и живой worldView камеры', () => {
  assert.equal(clampCameraLeft(0, CAMERA_VIEW.width, WORLD_WIDTH), 0);
  assert.equal(clampCameraLeft(TANK.playerX, CAMERA_VIEW.width, WORLD_WIDTH), 0);
  assert.equal(
    clampCameraLeft(TANK.enemyX, CAMERA_VIEW.width, WORLD_WIDTH),
    WORLD_WIDTH - CAMERA_VIEW.width,
  );

  // Камера 1600×900 px, zoom 1.25 → окно 1280×720; scroll (0, -40) → view [160, 1440] × [50, 770].
  const view = computeCameraViewRect(1600, 900, 1.25, 0, -40);
  assertClose(view.width, 1280, 1e-9, 'ширина окна');
  assertClose(view.height, 720, 1e-9, 'высота окна');
  assertClose(view.left, 160, 1e-9, 'левый край');
  assertClose(view.right, 1440, 1e-9, 'правый край');
  assertClose(view.top, 50, 1e-9, 'верх окна');
  assertClose(view.bottom, 770, 1e-9, 'низ окна');
});

test('компактный мир: оба танка целиком видны при любом допустимом положении камеры', () => {
  // Пересечение всех допустимых окон [focus - 640, focus + 640] при клампе [0, WORLD_WIDTH].
  const commonLeft = WORLD_WIDTH - CAMERA_VIEW.width;
  const commonRight = CAMERA_VIEW.width;
  // Визуальный радиус танка (корпус/тень 86 px, ствол по горизонтали ~50 px) — TANK.visualHalfWidth.
  const tankHalfWidth = TANK.visualHalfWidth;
  assert.ok(
    TANK.playerX - tankHalfWidth >= commonLeft,
    `левый танк целиком в общей видимой полосе: ${TANK.playerX - tankHalfWidth} >= ${commonLeft}`,
  );
  assert.ok(
    TANK.enemyX + tankHalfWidth <= commonRight,
    `правый танк целиком в общей видимой полосе: ${TANK.enemyX + tankHalfWidth} <= ${commonRight}`,
  );
  // Даже в крайних точках поля движения танки остаются в общей видимой полосе.
  assert.ok(
    MOVEMENT.minX - tankHalfWidth >= commonLeft,
    `граница движения слева в кадре: ${MOVEMENT.minX - tankHalfWidth} >= ${commonLeft}`,
  );
  assert.ok(
    MOVEMENT.maxX + tankHalfWidth <= commonRight,
    `граница движения справа в кадре: ${MOVEMENT.maxX + tankHalfWidth} <= ${commonRight}`,
  );
  assert.ok(MOVEMENT.minX <= TANK.playerX && TANK.playerX <= TANK.enemyX && TANK.enemyX <= MOVEMENT.maxX);
  assert.ok(WORLD_WIDTH > CAMERA_VIEW.width, 'камера всё ещё может панорамировать по миру');
  assert.ok(CAMERA_VIEW.width - (WORLD_WIDTH - CAMERA_VIEW.width) >= 1000, 'запас хода камеры умеренный');

  const ratios = [
    [1920, 1080],
    [1280, 800],
    [1024, 768],
    [900, 1200],
    [667, 375],
    [360, 640],
  ];
  for (const [w, h] of ratios) {
    for (const focus of [-9999, 0, TANK.playerX, WORLD_WIDTH / 2, TANK.enemyX, 9999]) {
      const m = computeViewportMetrics(w, h, 1, focus);
      assert.ok(m.worldLeft <= TANK.playerX - tankHalfWidth, `${w}x${h} focus ${focus}: левый танк виден`);
      assert.ok(m.worldRight >= TANK.enemyX + tankHalfWidth, `${w}x${h} focus ${focus}: правый танк виден`);
    }
  }
});

test('viewport: computeViewportMetricsFromPixels совпадает с расчётом по DPR и фокусу', () => {
  const a = computeViewportMetrics(1366, 768, 1.25, TANK.enemyX);
  const b = computeViewportMetricsFromPixels(
    1366,
    768,
    a.pixelWidth,
    a.pixelHeight,
    TANK.enemyX,
  );
  assert.equal(b.zoom, a.zoom);
  assert.equal(b.worldLeft, a.worldLeft);
  assert.equal(b.worldRight, a.worldRight);
  assert.equal(b.worldTop, a.worldTop);
  assert.equal(b.worldBottom, a.worldBottom);
  assert.equal(b.worldUnitsPerCssX, a.worldUnitsPerCssX);
  assert.equal(b.worldUnitsPerCssY, a.worldUnitsPerCssY);
});

const HUD_CASES = [
  { name: 'Full HD', w: 1920, h: 1080, touch: false, safe: {} },
  { name: 'HD', w: 1280, h: 720, touch: false, safe: {} },
  { name: '4:3', w: 1024, h: 768, touch: false, safe: {} },
  { name: 'Портрет планшета', w: 900, h: 1200, touch: true, safe: {} },
  {
    name: 'Телефон landscape с вырезом',
    w: 844,
    h: 390,
    touch: true,
    safe: { left: 44, right: 44, bottom: 21 },
  },
  { name: 'Узкий телефон', w: 667, h: 375, touch: true, safe: {} },
  { name: 'Мини-телефон портрет', w: 360, h: 640, touch: true, safe: {} },
];

test('HUD: при любом размере все элементы в пределах safe-area, без выхода за экран', () => {
  for (const c of HUD_CASES) {
    const safe = normalizeSafeArea(c.safe);
    for (const rows of [3, 6]) {
      const L = computeHudLayout({
        cssWidth: c.w,
        cssHeight: c.h,
        safe,
        touch: c.touch,
        weaponRows: rows,
      });
      const label = `${c.name}/${rows}`;
      const withinX = (x, halfW, name) => {
        assert.ok(x - halfW >= safe.left - 0.5, `${label}: ${name} слева за safe-area`);
        assert.ok(x + halfW <= c.w - safe.right + 0.5, `${label}: ${name} справа за safe-area`);
      };
      const withinY = (y, halfH, name) => {
        assert.ok(y - halfH >= safe.top - 0.5, `${label}: ${name} сверху за safe-area`);
        assert.ok(y + halfH <= c.h - safe.bottom + 0.5, `${label}: ${name} снизу за safe-area`);
      };

      assert.ok(L.scale > 0, `${label}: scale > 0`);
      assert.ok(L.controlScale > 0, `${label}: controlScale > 0`);

      // Верхние HP-полосы и бейджи.
      assert.ok(L.hpLeftX >= safe.left, `${label}: левая HP-полоса`);
      assert.ok(L.hpLeftX + L.hpBarWidth <= L.centerX - L.centerPillWidth / 2 + 1, `${label}: HP слева не лезет на центр`);
      assert.ok(L.hpRightX >= L.centerX + L.centerPillWidth / 2 - 1, `${label}: HP справа не лезет на центр`);
      assert.ok(L.hpRightX + L.hpBarWidth <= c.w - safe.right + 0.5, `${label}: правая HP-полоса`);
      assert.ok(L.hpBadgeLeftX - L.hpBadgeRadius >= safe.left - 0.5, `${label}: левый бейдж`);
      assert.ok(L.hpBadgeRightX + L.hpBadgeRadius <= c.w - safe.right + 0.5, `${label}: правый бейдж`);

      // Центральная таблетка, ветер.
      withinX(L.centerX, L.centerPillWidth / 2, 'center pill');
      assert.ok(L.centerPillY - L.centerPillHeight / 2 >= safe.top - 0.5);
      withinX(L.windCenterX, L.windBarWidth / 2, 'wind capsule');
      withinY(L.windBarY + L.windBarHeight / 2, L.windBarHeight / 2, 'wind capsule');
      assert.ok(
        L.windBarY >= L.centerPillY + L.centerPillHeight / 2 - 0.5,
        `${label}: капсула ветра ниже центральной плашки`,
      );

      // Таймер (только полоса без числового текста) и пауза.
      assert.ok(L.timerX >= safe.left, `${label}: таймер`);
      assert.ok(L.timerX + L.timerWidth <= c.w - safe.right + 0.5, `${label}: таймер справа`);
      assert.ok(L.timerWidth > 0 && L.timerHeight > 0, `${label}: плашка таймера`);
      assert.ok(L.timerBarWidth > 0 && L.timerBarWidth <= L.timerWidth, `${label}: полоса таймера`);
      assert.ok(L.timerBarHeight > 0 && L.timerBarHeight <= L.timerHeight, `${label}: высота полосы таймера`);
      assert.equal('timerTextX' in L, false, `${label}: в раскладке нет текста таймера`);
      assert.equal('timerTextY' in L, false, `${label}: в раскладке нет текста таймера`);
      assert.equal('timerTextSize' in L, false, `${label}: в раскладке нет текста таймера`);
      withinX(L.pauseX, L.pauseWidth / 2, 'pause');
      withinY(L.pauseY, L.pauseHeight / 2, 'pause');
      assert.ok(L.timerY + L.timerHeight <= L.pauseY + L.pauseHeight / 2 + 1, `${label}: пауза под таймером`);

      // Кнопка «Обзор» под паузой, в safe-area; старых стрелок панорамы больше нет.
      const topHudBottom = Math.max(
        L.timerY + L.timerHeight,
        L.pauseY + L.pauseHeight / 2,
        L.viewButtonY + L.viewButtonHeight / 2,
        L.windBarY + L.windBarHeight,
        L.centerPillY + L.centerPillHeight / 2,
      );
      withinX(L.viewButtonX, L.viewButtonWidth / 2, 'view button');
      withinY(L.viewButtonY, L.viewButtonHeight / 2, 'view button');
      assert.ok(L.viewButtonY - L.viewButtonHeight / 2 >= L.pauseY + L.pauseHeight / 2 + 0.5, `${label}: обзор ниже паузы`);
      assert.ok(L.viewButtonY - L.viewButtonHeight / 2 >= L.windBarY + L.windBarHeight, `${label}: обзор ниже ветра`);
      assert.ok(L.viewButtonY >= L.centerPillY + L.centerPillHeight / 2, `${label}: обзор ниже центральной таблетки`);
      assert.equal('panLeftX' in L, false, `${label}: старых стрелок панорамы нет`);
      assert.equal('panRightX' in L, false, `${label}: старых стрелок панорамы нет`);
      assert.equal('moveLeftX' in L, false, `${label}: старых кнопок движения нет`);
      assert.equal('moveRightX' in L, false, `${label}: старых кнопок движения нет`);
      assert.equal('aimExclusionTopY' in L, false, `${label}: зоны исключения прицела нет`);

      // Нижние элементы управления: два виртуальных стика в углах safe-area.
      withinX(L.leftStickX, L.stickHitRadius, 'left stick zone');
      assert.ok(L.leftStickX - L.stickHitRadius >= safe.left - 0.5, `${label}: зона левого стика слева в safe-area`);
      assert.ok(L.leftStickX + L.stickHitRadius <= c.w - safe.right + 0.5, `${label}: левый стик в экране`);
      assert.ok(L.rightStickX - L.stickHitRadius >= safe.left - 0.5, `${label}: правый стик в экране`);
      withinX(L.rightStickX, L.stickHitRadius, 'right stick zone');
      withinY(L.leftStickY, L.stickHitRadius, 'left stick zone');
      withinY(L.rightStickY, L.stickHitRadius, 'right stick zone');
      assert.equal(L.leftStickY, L.rightStickY, `${label}: стики на одной высоте`);
      assert.ok(L.leftStickX < c.w / 2 && L.rightStickX > c.w / 2, `${label}: стики по разным сторонам`);
      assert.ok(L.leftStickY > c.h / 2, `${label}: стики в нижней половине`);
      assert.ok(
        L.leftStickX + L.stickBaseRadius < L.rightStickX - L.stickBaseRadius,
        `${label}: базы стиков не пересекаются`,
      );
      assert.ok(L.stickKnobRadius > 0 && L.stickKnobRadius < L.stickBaseRadius, `${label}: ручка меньше базы`);
      assert.ok(
        L.stickKnobTravel > 0 &&
          L.stickKnobTravel + L.stickKnobRadius <= L.stickBaseRadius + 0.5,
        `${label}: ручка не выходит за базу`,
      );
      assert.ok(L.stickHitRadius > L.stickBaseRadius, `${label}: зона захвата шире базы`);
      const leftStickBaseTop = L.leftStickY - L.stickBaseRadius;
      const rightStickBaseTop = L.rightStickY - L.stickBaseRadius;
      assert.ok(leftStickBaseTop >= topHudBottom + 0.5, `${label}: левый стик ниже верхнего HUD`);
      assert.ok(rightStickBaseTop >= topHudBottom + 0.5, `${label}: правый стик ниже верхнего HUD`);

      // Блок УГОЛ/СИЛА и шкала силы над левым стиком, ниже верхнего HUD.
      const pillsLeft = L.anglePillX - L.aimPillWidth / 2;
      const pillsRight = L.powerPillX + L.aimPillWidth / 2;
      const pillsTop = L.aimPillY - L.aimPillHeight / 2;
      const pillsBottom = L.aimPillY + L.aimPillHeight / 2;
      assert.ok(pillsBottom + 0.5 <= leftStickBaseTop, `${label}: УГОЛ/СИЛА выше левого стика`);
      assert.ok(pillsLeft >= safe.left - 0.5, `${label}: УГОЛ/СИЛА в safe-area слева`);
      const powerScaleTop = L.powerScaleY - L.powerScaleHeight / 2 - L.powerScaleTickOverhang;
      const powerScaleBottom = L.powerScaleY + L.powerScaleHeight / 2 + L.powerScaleTickOverhang;
      assert.ok(powerScaleBottom + 0.5 <= pillsTop, `${label}: шкала силы выше пилюль`);
      assert.ok(powerScaleTop >= topHudBottom + 0.5, `${label}: шкала силы ниже верхнего HUD`);
      withinX(L.anglePillX, L.aimPillWidth / 2, 'angle pill');
      withinX(L.powerPillX, L.aimPillWidth / 2, 'power pill');
      withinY(L.aimPillY, L.aimPillHeight / 2, 'aim pills');
      withinX(L.powerScaleX + L.powerScaleWidth / 2, L.powerScaleWidth / 2, 'power scale');
      withinY(L.powerScaleY, L.powerScaleHeight / 2 + L.powerScaleTickOverhang, 'power scale');

      // Топливо между левым стиком и группой кнопок выбора оружия / «ОГОНЬ!».
      const groupLeft = Math.min(
        L.weaponToggleX - L.weaponToggleWidth / 2,
        L.fireX - L.fireWidth / 2,
      );
      const groupRight = Math.max(
        L.weaponToggleX + L.weaponToggleWidth / 2,
        L.fireX + L.fireWidth / 2,
      );
      const groupTop = Math.min(
        L.weaponToggleY - L.weaponToggleHeight / 2,
        L.fireY - L.fireHeight / 2,
      );
      const groupBottom = Math.max(
        L.weaponToggleY + L.weaponToggleHeight / 2,
        L.fireY + L.fireHeight / 2,
      );
      assert.ok(L.fuelStartX >= L.leftStickX + L.stickBaseRadius - 0.5, `${label}: топливо правее левого стика`);
      withinX(L.fuelPillX, L.fuelPillWidth / 2, 'fuel pill');
      withinY(L.fuelY, L.fuelHeight / 2, 'fuel pill');
      assert.ok(L.fuelPillWidth > 0 && L.fuelPillWidth <= 200 * L.controlScale + 0.5, `${label}: ширина топлива`);
      assert.ok(L.fuelLabelY < L.fuelY, `${label}: подпись топлива над полосой`);
      const fuelLeft = L.fuelPillX - L.fuelPillWidth / 2;
      const fuelRight = L.fuelPillX + L.fuelPillWidth / 2;
      const fuelTop = L.fuelY - L.fuelHeight / 2;
      const fuelBottom = L.fuelY + L.fuelHeight / 2;
      if (L.fuelAboveGroup) {
        assert.ok(
          fuelBottom <= groupTop - 0.5,
          `${label}: поднятое топливо выше группы кнопок`,
        );
        assert.ok(
          !rectIntersectsCircle(
            L.leftStickX,
            L.leftStickY,
            L.stickHitRadius,
            fuelLeft,
            fuelTop,
            fuelRight,
            fuelBottom,
          ),
          `${label}: топливо не в зоне левого стика`,
        );
        assert.ok(
          !rectIntersectsCircle(
            L.rightStickX,
            L.rightStickY,
            L.stickHitRadius,
            fuelLeft,
            fuelTop,
            fuelRight,
            fuelBottom,
          ),
          `${label}: топливо не в зоне правого стика`,
        );
      } else {
        assert.ok(
          L.fuelPillWidth >= 96 * L.controlScale - 0.5,
          `${label}: топливо в ряду не уже minFuelWidth`,
        );
        assert.ok(
          fuelRight <= groupLeft - 0.5,
          `${label}: топливо не перекрывает кнопку выбора оружия`,
        );
        assert.ok(
          !rectIntersectsCircle(
            L.leftStickX,
            L.leftStickY,
            L.stickHitRadius,
            fuelLeft,
            fuelTop,
            fuelRight,
            fuelBottom,
          ),
          `${label}: топливо не в зоне левого стика`,
        );
        assertClose(
          fuelLeft,
          L.fuelStartX,
          1e-6,
          `${label}: подпись у левого края топлива`,
        );
      }
      assert.ok(
        groupLeft >= L.leftStickX + L.stickBaseRadius - 0.5,
        `${label}: группа правее левого стика`,
      );
      assert.ok(
        groupLeft >= L.leftStickX + L.stickHitRadius - 0.5,
        `${label}: группа не заходит в зону левого стика`,
      );

      // Кнопка выбора оружия и «ОГОНЬ!»: в safe-area, левее правого стика и ниже УГОЛ/СИЛЫ.
      withinX(L.weaponToggleX, L.weaponToggleWidth / 2, 'weapon toggle');
      withinY(L.weaponToggleY, L.weaponToggleHeight / 2, 'weapon toggle');
      withinX(L.fireX, L.fireWidth / 2, 'fire');
      withinY(L.fireY, L.fireHeight / 2, 'fire');
      assert.ok(groupBottom <= c.h - safe.bottom + 0.5, `${label}: группа снизу в safe-area`);
      assert.ok(
        groupRight <= L.rightStickX - L.stickBaseRadius - 0.5,
        `${label}: группа левее правого стика`,
      );
      assert.ok(
        L.leftStickX + L.stickHitRadius <= L.fuelStartX + 0.5,
        `${label}: зона левого стика не заходит на топливо`,
      );
      assert.ok(
        groupRight <= L.rightStickX - L.stickHitRadius + 0.5,
        `${label}: зона правого стика не заходит на группу кнопок`,
      );
      assertClose(
        L.fireY + L.fireHeight / 2,
        L.weaponToggleY + L.weaponToggleHeight / 2,
        0.5,
        `${label}: нижние края ОГОНЬ и переключателя совпадают`,
      );
      const overlapsPills =
        groupLeft < pillsRight && groupRight > pillsLeft &&
        groupTop < pillsBottom && groupBottom > pillsTop;
      assert.ok(!overlapsPills, `${label}: группа не перекрывает УГОЛ/СИЛУ`);
      assert.ok(groupTop >= topHudBottom + 0.5, `${label}: группа ниже кнопок камеры/паузы`);
      assert.ok(
        groupTop >= pillsBottom + 0.5 || groupRight <= pillsLeft + 0.5,
        `${label}: группа не залезает на блок прицела`,
      );
      // Базы стиков не пересекаются с верхним HUD и блоком прицела по вертикали.
      assert.ok(leftStickBaseTop >= topHudBottom + 0.5, `${label}: левый стик ниже верхнего HUD`);
      assert.ok(rightStickBaseTop >= topHudBottom + 0.5, `${label}: правый стик ниже верхнего HUD`);
      withinY(L.leftStickY, L.stickBaseRadius, 'left stick base');
      withinY(L.rightStickY, L.stickBaseRadius, 'right stick base');

      // Внутренняя геометрия переключателя: выступ со стрелками слева, иконка 58×58 справа, бейдж внутри.
      assert.ok(L.weaponToggleWidth > L.weaponToggleIconSize, `${label}: скрим выступает влево`);
      assert.ok(L.weaponToggleHeight > L.weaponToggleIconSize, `${label}: паддинги скрима сверху/снизу`);
      assertClose(
        L.weaponToggleIconSize / L.controlScale,
        58,
        1e-6,
        `${label}: размер иконки 58 design px`,
      );
      assertClose(
        L.weaponToggleRadius / L.controlScale,
        10,
        1e-6,
        `${label}: скругление скрима 10`,
      );
      assertClose(
        L.weaponToggleIconRadius / L.controlScale,
        8,
        1e-6,
        `${label}: скругление иконки 8`,
      );
      const toggleHalfW = L.weaponToggleWidth / 2;
      const toggleHalfH = L.weaponToggleHeight / 2;
      const arrowLeft = L.weaponToggleArrowOffsetX - L.weaponToggleArrowSize / 2;
      const arrowRight = L.weaponToggleArrowOffsetX + L.weaponToggleArrowSize / 2;
      const iconLeft = L.weaponToggleIconOffsetX - L.weaponToggleIconSize / 2;
      const iconRight = L.weaponToggleIconOffsetX + L.weaponToggleIconSize / 2;
      assert.ok(arrowLeft >= -toggleHalfW - 0.5, `${label}: стрелки внутри скрима слева`);
      assert.ok(arrowRight <= iconLeft + 0.5, `${label}: стрелки левее иконки оружия`);
      assert.ok(iconRight <= toggleHalfW + 0.5, `${label}: иконка внутри скрима справа`);
      assert.ok(
        L.weaponToggleBadgeOffsetX - L.weaponToggleBadgeSize / 2 >= -toggleHalfW - 0.5 &&
          L.weaponToggleBadgeOffsetX + L.weaponToggleBadgeSize / 2 <= toggleHalfW + 0.5 &&
          L.weaponToggleBadgeOffsetY - L.weaponToggleBadgeSize / 2 >= -toggleHalfH - 0.5 &&
          L.weaponToggleBadgeOffsetY + L.weaponToggleBadgeSize / 2 <= toggleHalfH + 0.5,
        `${label}: бейдж боезапаса внутри кнопки`,
      );

      // Выезжающая справа панель «ВЫБЕРИТЕ ОРУЖИЕ» на всю высоту safe-area.
      const selectorLeft = L.selectorX - L.selectorWidth / 2;
      const selectorRight = L.selectorX + L.selectorWidth / 2;
      const selectorTop = L.selectorY - L.selectorHeight / 2;
      const selectorBottom = L.selectorY + L.selectorHeight / 2;
      assert.ok(selectorLeft >= safe.left - 0.5, `${label}: панель слева в safe-area`);
      assertClose(selectorRight, c.w - safe.right, 0.5, `${label}: панель прижата к правому краю safe-area`);
      assert.ok(selectorTop >= safe.top - 0.5, `${label}: панель сверху в safe-area`);
      assert.ok(selectorBottom <= c.h - safe.bottom + 0.5, `${label}: панель снизу в safe-area`);
      assertClose(L.selectorHeight, c.h - safe.top - safe.bottom, 0.5, `${label}: панель на всю высоту`);
      assert.ok(L.selectorWidth >= 280 && L.selectorWidth <= 310, `${label}: ширина панели 280–310`);
      assert.ok(
        L.selectorClosedX - L.selectorWidth / 2 >= c.w - 0.5,
        `${label}: закрытая панель полностью за правым краем`,
      );
      assert.ok(
        L.selectorTitleX >= selectorLeft &&
          L.selectorTitleX < selectorRight &&
          L.selectorTitleY > selectorTop &&
          L.selectorTitleY < selectorBottom,
        `${label}: заголовок внутри панели`,
      );
      assert.ok(L.selectorTitleSize >= 12, `${label}: заголовок читаемый`);
      const firstRowTop = selectorTop + L.selectorPadding + L.selectorHeaderHeight;
      const lastRowBottom =
        firstRowTop + rows * L.selectorRowHeight + (rows - 1) * L.selectorRowGap;
      assert.ok(
        L.selectorTitleY + L.selectorTitleSize / 2 <= firstRowTop + 0.5,
        `${label}: заголовок выше карточек`,
      );
      assert.ok(
        lastRowBottom <= selectorBottom - L.selectorPadding + 0.5,
        `${label}: все карточки помещаются в панель`,
      );
      assert.ok(L.selectorRowHeight > 0, `${label}: высота строки > 0`);
      assert.ok(L.selectorRowWidth > 0, `${label}: ширина строки > 0`);
      assert.ok(L.selectorRowWidth <= L.selectorWidth + 0.5);
      assert.ok(L.selectorIconSize > 0 && L.selectorIconSize <= L.selectorRowHeight + 0.5);
      assert.ok(L.selectorStarSize > 0 && L.selectorStarGap > 0);
      assert.ok(L.selectorNameSize >= 8 && L.selectorStatusSize >= 8);
    }
  }
});

test('HUD: центральная плашка компактная, только статус по центру, без полей уровня', () => {
  for (const c of HUD_CASES) {
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe: c.safe,
      touch: c.touch,
      weaponRows: 3,
    });
    assert.equal('levelY' in L, false, `${c.name}: в раскладке нет levelY`);
    assert.equal('levelSize' in L, false, `${c.name}: в раскладке нет levelSize`);
    assertClose(L.centerPillHeight / L.scale, 44, 1e-6, `${c.name}: высота плашки 44`);
    assertClose(L.centerPillWidth / L.scale, 310, 1e-6, `${c.name}: ширина плашки 310`);
    assertClose(L.centerPillRadius / L.scale, 10, 1e-6, `${c.name}: радиус плашки 10`);
    assertClose(L.statusY, L.centerPillY, 1e-6, `${c.name}: статус по центру плашки`);
    assert.equal(
      L.statusSize,
      Math.max(8, Math.round(17 * L.scale)),
      `${c.name}: шрифт статуса 17`,
    );
    assert.equal(
      L.statusMinSize,
      Math.max(8, Math.round(11 * L.scale)),
      `${c.name}: минимальный шрифт статуса 11`,
    );
    assertClose(
      L.statusHorizontalPadding / L.scale,
      34,
      1e-6,
      `${c.name}: горизонтальный отступ статуса 34`,
    );
  }
});

test('HUD: капсула ветра 196×34 design px, radius 8, под центральной плашкой без пересечений', () => {
  for (const c of HUD_CASES) {
    const safe = normalizeSafeArea(c.safe);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe,
      touch: c.touch,
      weaponRows: 3,
    });
    assertClose(L.windBarWidth / L.scale, 196, 1e-6, `${c.name}: ширина капсулы 196`);
    assertClose(L.windBarHeight / L.scale, 34, 1e-6, `${c.name}: высота капсулы 34`);
    assertClose(L.windBarRadius / L.scale, 8, 1e-6, `${c.name}: радиус капсулы 8`);
    assert.equal(
      L.windTextSize,
      Math.max(8, Math.round(18 * L.scale)),
      `${c.name}: шрифт силы 18`,
    );
    assertClose(
      L.windTextY,
      L.windBarY + L.windBarHeight / 2,
      1e-6,
      `${c.name}: подпись по центру капсулы`,
    );
    assert.ok(
      L.windTextY - L.windTextSize / 2 >= L.windBarY - 0.5,
      `${c.name}: подпись не выходит сверху капсулы`,
    );
    assert.ok(
      L.windTextY + L.windTextSize / 2 <= L.windBarY + L.windBarHeight + 0.5,
      `${c.name}: подпись не выходит снизу капсулы`,
    );
    const centerBottom = L.centerPillY + L.centerPillHeight / 2;
    assertClose(
      L.windBarY - centerBottom,
      6 * L.scale,
      1e-6,
      `${c.name}: зазор 6 design px под плашкой`,
    );
    assert.ok(L.windBarY >= centerBottom, `${c.name}: капсула ниже центральной плашки`);
    const capsuleLeft = L.windCenterX - L.windBarWidth / 2;
    const capsuleRight = L.windCenterX + L.windBarWidth / 2;
    const capsuleBottom = L.windBarY + L.windBarHeight;
    assert.ok(capsuleLeft >= safe.left - 0.5, `${c.name}: капсула слева в safe-area`);
    assert.ok(capsuleRight <= c.w - safe.right + 0.5, `${c.name}: капсула справа в safe-area`);
    assert.ok(L.windBarY >= safe.top - 0.5, `${c.name}: капсула сверху в safe-area`);
    assert.ok(capsuleBottom <= c.h - safe.bottom + 0.5, `${c.name}: капсула снизу в safe-area`);
    assert.ok(
      L.viewButtonY - L.viewButtonHeight / 2 >= capsuleBottom - 0.5,
      `${c.name}: кнопка «Обзор» ниже капсулы ветра`,
    );
    assert.equal('windArrowReserve' in L, false, `${c.name}: нет устаревшего windArrowReserve`);
    assert.equal('windArrowTip' in L, false, `${c.name}: нет устаревшего windArrowTip`);
  }
});

test('HUD: кнопка «Обзор» прижата к правому краю паузы и доступна на всех экранах', () => {
  for (const c of HUD_CASES) {
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe: c.safe,
      touch: c.touch,
      weaponRows: 3,
    });
    const viewRight = L.viewButtonX + L.viewButtonWidth / 2;
    const pauseRight = L.pauseX + L.pauseWidth / 2;
    assertClose(viewRight, pauseRight, 0.5, `${c.name}: правый край обзора = правый край паузы`);
    assert.ok(L.viewButtonWidth > 0 && L.viewButtonHeight > 0);
    assert.ok(L.viewButtonFontSize >= 8);
    assert.ok(L.viewButtonRadius > 0);
    assert.equal('panLeftX' in L, false, `${c.name}: стрелок панорамы нет`);
    assert.equal('panRightX' in L, false, `${c.name}: стрелок панорамы нет`);
  }
});

test('HUD: панель из 6 карточек сжимается по высоте на маленьком экране и остаётся читаемой', () => {
  const size = { cssWidth: 667, cssHeight: 375, touch: true, safe: {} };
  const three = computeHudLayout({ ...size, weaponRows: 3 });
  const six = computeHudLayout({ ...size, weaponRows: 6 });
  assert.equal(six.selectorHeight, three.selectorHeight, 'панель всегда на всю высоту');
  assert.ok(six.selectorRowHeight < three.selectorRowHeight, '6 карточек сжались по высоте');
  const top = six.selectorY - six.selectorHeight / 2;
  const bottom = six.selectorY + six.selectorHeight / 2;
  assert.ok(top >= 0, 'панель не уходит за верх экрана');
  assert.ok(bottom <= size.cssHeight + 0.5);
  const rowsTop = top + six.selectorPadding + six.selectorHeaderHeight;
  const rowsBottom = rowsTop + 6 * six.selectorRowHeight + 5 * six.selectorRowGap;
  assert.ok(rowsBottom <= bottom - six.selectorPadding + 0.5, 'все 6 карточек внутри панели');
  assert.ok(six.selectorRowHeight > 20, 'карточки остаются читаемыми');
  assert.ok(six.selectorIconSize > 10, 'иконка не исчезает');
});

test('HUD: панель выбора оружия привязана к правому краю safe-area на любом размере', () => {
  for (const c of HUD_CASES) {
    const safe = normalizeSafeArea(c.safe);
    for (const rows of [3, 6]) {
      const L = computeHudLayout({
        cssWidth: c.w,
        cssHeight: c.h,
        safe,
        touch: c.touch,
        weaponRows: rows,
      });
      assertClose(
        L.selectorX + L.selectorWidth / 2,
        c.w - safe.right,
        1e-6,
        `${c.name}/${rows}: правый край панели`,
      );
      assertClose(
        L.selectorY - L.selectorHeight / 2,
        safe.top,
        1e-6,
        `${c.name}/${rows}: верх панели`,
      );
      assertClose(
        L.selectorY + L.selectorHeight / 2,
        c.h - safe.bottom,
        1e-6,
        `${c.name}/${rows}: низ панели`,
      );
    }
  }
});

test('HUD: кнопка «ОГОНЬ!» 170×80 design px, шрифт 34 и скругление 10', () => {
  for (const c of HUD_CASES) {
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe: c.safe,
      touch: c.touch,
      weaponRows: 3,
    });
    assertClose(L.fireWidth / L.controlScale, 170, 1e-6, `${c.name}: ширина 170`);
    assertClose(L.fireHeight / L.controlScale, 80, 1e-6, `${c.name}: высота 80`);
    assertClose(L.fireRadius / L.controlScale, 10, 1e-6, `${c.name}: радиус 10`);
    assert.equal(
      L.fireFontSize,
      Math.max(8, Math.round(34 * L.controlScale)),
      `${c.name}: шрифт 34`,
    );
    assert.ok(L.fireFontSize >= 8);
  }
});

test('HUD: стики ровно 1.5× и сдвинуты внутрь на 6–8% safe-area', () => {
  assert.ok(STICK_SHIFT_X_RATIO >= 0.06 && STICK_SHIFT_X_RATIO <= 0.08);
  assert.ok(STICK_SHIFT_Y_RATIO >= 0.06 && STICK_SHIFT_Y_RATIO <= 0.08);
  for (const c of HUD_CASES) {
    const safe = normalizeSafeArea(c.safe);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe,
      touch: c.touch,
      weaponRows: 3,
    });
    const innerW = c.w - safe.left - safe.right;
    const innerH = c.h - safe.top - safe.bottom;
    const margin = 18 * L.controlScale;
    assertClose(L.stickBaseRadius / L.controlScale, 111, 1e-6, `${c.name}: база 1.5×74`);
    assertClose(L.stickKnobRadius / L.controlScale, 42, 1e-6, `${c.name}: ручка 1.5×28`);
    assertClose(L.stickKnobTravel / L.controlScale, 63, 1e-6, `${c.name}: ход 1.5×42`);

    const leftShift = L.leftStickX - (safe.left + margin + L.stickBaseRadius);
    const rightShift =
      c.w - safe.right - margin - L.stickBaseRadius - L.rightStickX;
    const verticalShift =
      c.h - safe.bottom - margin - L.stickBaseRadius - L.leftStickY;
    assertClose(leftShift / innerW, STICK_SHIFT_X_RATIO, 1e-6, `${c.name}: сдвиг влево-вправо`);
    assertClose(rightShift / innerW, STICK_SHIFT_X_RATIO, 1e-6, `${c.name}: сдвиг вправо-влево`);
    assertClose(verticalShift / innerH, STICK_SHIFT_Y_RATIO, 1e-6, `${c.name}: подъём стиков`);
    assert.ok(leftShift / innerW >= 0.06 && leftShift / innerW <= 0.08);
    assert.ok(rightShift / innerW >= 0.06 && rightShift / innerW <= 0.08);
    assert.ok(verticalShift / innerH >= 0.06 && verticalShift / innerH <= 0.08);
    assert.ok(leftShift > 0 && verticalShift > 0, `${c.name}: стики сдвинуты внутрь`);

    // Блок УГОЛ/СИЛА привязан к верхнему краю базы левого стика с зазором 17 design px.
    const pillsBottom = L.aimPillY + L.aimPillHeight / 2;
    const stickTop = L.leftStickY - L.stickBaseRadius;
    assertClose(
      (stickTop - pillsBottom) / L.controlScale,
      17,
      1e-6,
      `${c.name}: зазор УГОЛ/СИЛА над левым стиком`,
    );
    assert.ok(
      L.powerScaleY + L.powerScaleHeight / 2 + L.powerScaleTickOverhang <=
        L.aimPillY - L.aimPillHeight / 2 + 0.5,
      `${c.name}: шкала силы выше пилюль`,
    );
  }
});

test('HUD: «ОГОНЬ!» +25–30% и переключатель оружия той же высоты 80 design px', () => {
  for (const c of HUD_CASES) {
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe: c.safe,
      touch: c.touch,
      weaponRows: 3,
    });
    const fireW = L.fireWidth / L.controlScale;
    const fireH = L.fireHeight / L.controlScale;
    assert.ok(fireW >= 170 && fireW <= 185, `${c.name}: ширина ОГОНЬ в 170–185`);
    assert.ok(fireH >= 74 && fireH <= 80, `${c.name}: высота ОГОНЬ в 74–80`);
    assert.ok(
      L.fireWidth / (130 * L.controlScale) >= 1.25 - 1e-6,
      `${c.name}: ширина выросла на ≥25%`,
    );
    assert.ok(
      L.fireHeight / (64 * L.controlScale) >= 1.25 - 1e-6,
      `${c.name}: высота выросла на ≥25%`,
    );
    assertClose(
      L.weaponToggleHeight,
      L.fireHeight,
      1e-6,
      `${c.name}: высота переключателя = высоте ОГОНЬ`,
    );
    assertClose(
      L.weaponToggleHeight / L.controlScale,
      80,
      1e-6,
      `${c.name}: высота переключателя 80`,
    );
    assertClose(
      L.weaponToggleWidth / L.controlScale,
      106,
      1e-6,
      `${c.name}: ширина переключателя 106`,
    );
    assertClose(
      L.weaponToggleIconSize / L.controlScale,
      58,
      1e-6,
      `${c.name}: иконка оружия 58`,
    );
    assertClose(L.weaponToggleIconOffsetY, 0, 1e-6, `${c.name}: иконка по центру высоты`);
    assertClose(L.weaponToggleArrowOffsetY, 0, 1e-6, `${c.name}: стрелки по центру высоты`);
  }
});

test('HUD: топливо в нижнем ряду или над группой кнопок на узких экранах', () => {
  const aboveGroupCases = new Set([
    '4:3',
    'Портрет планшета',
    'Узкий телефон',
    'Мини-телефон портрет',
  ]);
  let rowCases = 0;
  let aboveCases = 0;
  for (const c of HUD_CASES) {
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe: c.safe,
      touch: c.touch,
      weaponRows: 3,
    });
    const expectAbove = aboveGroupCases.has(c.name);
    assert.equal(
      L.fuelAboveGroup,
      expectAbove,
      `${c.name}: ожидаемый режим размещения топлива`,
    );
    const groupLeft = Math.min(
      L.weaponToggleX - L.weaponToggleWidth / 2,
      L.fireX - L.fireWidth / 2,
    );
    const groupRight = Math.max(
      L.weaponToggleX + L.weaponToggleWidth / 2,
      L.fireX + L.fireWidth / 2,
    );
    const groupTop = Math.min(
      L.weaponToggleY - L.weaponToggleHeight / 2,
      L.fireY - L.fireHeight / 2,
    );
    if (L.fuelAboveGroup) {
      aboveCases += 1;
      assert.ok(
        L.fuelPillX >= groupLeft - 0.5 && L.fuelPillX <= groupRight + 0.5,
        `${c.name}: поднятое топливо по центру группы`,
      );
      assert.ok(
        L.fuelY + L.fuelHeight / 2 <= groupTop - 0.5,
        `${c.name}: поднятое топливо выше группы`,
      );
      const gap = groupTop - (L.fuelY + L.fuelHeight / 2);
      assert.ok(gap > 0 && gap <= 12 * L.controlScale, `${c.name}: зазор над группой`);
    } else {
      rowCases += 1;
      assert.ok(
        L.fuelPillX + L.fuelPillWidth / 2 <= groupLeft - 0.5,
        `${c.name}: топливо в ряду левее группы`,
      );
      assert.ok(
        L.fuelPillX - L.fuelPillWidth / 2 >=
          L.leftStickX + L.stickBaseRadius - 0.5,
        `${c.name}: топливо в ряду правее левого стика`,
      );
    }
  }
  assert.ok(rowCases > 0 && aboveCases > 0, 'проверены оба режима топлива');
});

test('HUD: группа «переключатель + ОГОНЬ!» отступает от safe-area на 42 design px и не пересекается с другими элементами', () => {
  for (const c of HUD_CASES) {
    const safe = normalizeSafeArea(c.safe);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe,
      touch: c.touch,
      weaponRows: 3,
    });
    const groupLeft = Math.min(
      L.weaponToggleX - L.weaponToggleWidth / 2,
      L.fireX - L.fireWidth / 2,
    );
    const groupRight = Math.max(
      L.weaponToggleX + L.weaponToggleWidth / 2,
      L.fireX + L.fireWidth / 2,
    );
    const groupTop = Math.min(
      L.weaponToggleY - L.weaponToggleHeight / 2,
      L.fireY - L.fireHeight / 2,
    );
    const groupBottom = Math.max(
      L.weaponToggleY + L.weaponToggleHeight / 2,
      L.fireY + L.fireHeight / 2,
    );
    assertClose(
      c.h - safe.bottom - groupBottom,
      42 * L.controlScale,
      1e-6,
      `${c.name}: нижний отступ группы 42 design px`,
    );

    // Группа не пересекает блок УГОЛ/СИЛА и шкалу силы.
    const pillsLeft = L.anglePillX - L.aimPillWidth / 2;
    const pillsRight = L.powerPillX + L.aimPillWidth / 2;
    const pillsTop = L.aimPillY - L.aimPillHeight / 2;
    const pillsBottom = L.aimPillY + L.aimPillHeight / 2;
    const overlapsPills =
      groupLeft < pillsRight &&
      groupRight > pillsLeft &&
      groupTop < pillsBottom &&
      groupBottom > pillsTop;
    assert.ok(!overlapsPills, `${c.name}: группа не пересекает УГОЛ/СИЛУ`);

    // Группа не пересекает зоны захвата обоих стиков.
    for (const [name, sx, sy] of [
      ['left', L.leftStickX, L.leftStickY],
      ['right', L.rightStickX, L.rightStickY],
    ]) {
      assert.ok(
        !rectIntersectsCircle(
          sx,
          sy,
          L.stickHitRadius,
          groupLeft,
          groupTop,
          groupRight,
          groupBottom,
        ),
        `${c.name}: группа не пересекает зону ${name} стика`,
      );
    }

    // Группа ниже верхнего HUD (таймер, пауза, обзор, ветер, центральная плашка).
    const topHudBottom = Math.max(
      L.timerY + L.timerHeight,
      L.pauseY + L.pauseHeight / 2,
      L.viewButtonY + L.viewButtonHeight / 2,
      L.windBarY + L.windBarHeight,
      L.centerPillY + L.centerPillHeight / 2,
    );
    assert.ok(
      groupTop >= topHudBottom + 0.5,
      `${c.name}: группа ниже верхнего HUD`,
    );

    // Группа не пересекает топливо (в нижнем ряду или поднятое над группой).
    if (L.fuelAboveGroup) {
      assert.ok(
        L.fuelY + L.fuelHeight / 2 <= groupTop - 0.5,
        `${c.name}: поднятое топливо выше группы`,
      );
    } else {
      assert.ok(
        L.fuelPillX + L.fuelPillWidth / 2 <= groupLeft - 0.5,
        `${c.name}: топливо в ряду левее группы`,
      );
    }
  }
});

test('HUD: нижний ряд адаптивно ужимается только на тесных экранах', () => {
  const wide = computeHudLayout({
    cssWidth: 1280,
    cssHeight: 720,
    touch: false,
    weaponRows: 3,
  });
  assertClose(wide.controlScale, wide.scale, 1e-6, 'desktop: controlScale = scale');
  const touchLandscape = computeHudLayout({
    cssWidth: 667,
    cssHeight: 375,
    touch: true,
    weaponRows: 3,
  });
  assertClose(
    touchLandscape.controlScale,
    touchLandscape.scale * 1.15,
    1e-6,
    'touch landscape: полный touchControlBoost',
  );
  for (const [w, h] of [
    [360, 640],
    [900, 1200],
  ]) {
    const L = computeHudLayout({
      cssWidth: w,
      cssHeight: h,
      touch: true,
      weaponRows: 3,
    });
    assert.ok(
      L.controlScale < L.scale * 1.15,
      `${w}x${h}: нижний ряд ужат под ширину`,
    );
    assert.ok(L.controlScale > L.scale, `${w}x${h}: touch-boost сохраняется`);
    const groupLeft = Math.min(
      L.weaponToggleX - L.weaponToggleWidth / 2,
      L.fireX - L.fireWidth / 2,
    );
    const groupRight = Math.max(
      L.weaponToggleX + L.weaponToggleWidth / 2,
      L.fireX + L.fireWidth / 2,
    );
    assert.ok(
      groupLeft >= L.leftStickX + L.stickHitRadius - 0.5,
      `${w}x${h}: группа правее зоны левого стика`,
    );
    assert.ok(
      groupRight <= L.rightStickX - L.stickHitRadius + 0.5,
      `${w}x${h}: группа левее зоны правого стика`,
    );
  }
});

test('оверлей-сцена 960×640 вписывается в safe-area на разных экранах', () => {
  const panelRects = [
    { halfW: 270, halfH: 235, cx: 480, cy: 320 }, // меню/пауза/настройки
    { halfW: 290, halfH: 200, cx: 480, cy: 315 }, // карточка результата
  ];
  for (const c of HUD_CASES) {
    const stage = computeOverlayStageLayout(c.w, c.h, c.safe);
    const safe = normalizeSafeArea(c.safe);
    assert.ok(stage.scale > 0);
    for (const r of panelRects) {
      const left = stage.offsetX + (r.cx - r.halfW) * stage.scale;
      const right = stage.offsetX + (r.cx + r.halfW) * stage.scale;
      const top = stage.offsetY + (r.cy - r.halfH) * stage.scale;
      const bottom = stage.offsetY + (r.cy + r.halfH) * stage.scale;
      assert.ok(left >= safe.left - 0.5, `${c.name}: панель слева`);
      assert.ok(right <= c.w - safe.right + 0.5, `${c.name}: панель справа`);
      assert.ok(top >= safe.top - 0.5, `${c.name}: панель сверху`);
      assert.ok(bottom <= c.h - safe.bottom + 0.5, `${c.name}: панель снизу`);
    }
    // Затемнение покрывает весь экран в координатах дизайна.
    const coverRight = stage.coverLeft + stage.coverWidth;
    const coverBottom = stage.coverTop + stage.coverHeight;
    assert.ok(stage.coverLeft * stage.scale + stage.offsetX <= 0.5, `${c.name}: shade слева`);
    assert.ok(coverRight * stage.scale + stage.offsetX >= c.w - 0.5, `${c.name}: shade справа`);
    assert.ok(stage.coverTop * stage.scale + stage.offsetY <= 0.5, `${c.name}: shade сверху`);
    assert.ok(coverBottom * stage.scale + stage.offsetY >= c.h - 0.5, `${c.name}: shade снизу`);
  }
});
