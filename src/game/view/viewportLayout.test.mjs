// Юнит-тесты адаптивной раскладки боя (node --test, без Phaser/DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_FRAMING,
  CAMERA_VIEW,
  GAME,
  MOVEMENT,
  PAUSE_UI,
  TANK,
  TERRAIN,
  VERTICAL_BLEED,
  WORLD_WIDTH,
} from '../constants.ts';
import { TerrainMask } from '../core/terrainMask.ts';
import { generatePvpTerrain } from '../TerrainGenerator.ts';
import { keepTanksInView } from './cameraLogic.ts';
import {
  clampCameraLeft,
  clampDevicePixelRatio,
  computeCameraViewRect,
  computeHudLayout,
  computeOverlayStageLayout,
  computeViewportMetrics,
  computeViewportMetricsFromPixels,
  FUEL_TEXT_METRICS,
  normalizeSafeArea,
  STICK_SHIFT_X_RATIO,
  STICK_SHIFT_Y_RATIO,
  tankScreenRightRatio,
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

function worldRectToScreenRect(metrics, worldLeft, worldTop, worldRight, worldBottom) {
  return {
    left: (worldLeft - metrics.worldLeft) / metrics.worldUnitsPerCssX,
    right: (worldRight - metrics.worldLeft) / metrics.worldUnitsPerCssX,
    top: (worldTop - metrics.worldTop) / metrics.worldUnitsPerCssY,
    bottom: (worldBottom - metrics.worldTop) / metrics.worldUnitsPerCssY,
  };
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

test('viewport портрет: отдаление ограничено запасом VERTICAL_BLEED, окно центрировано', () => {
  const m = computeViewportMetrics(900, 1200, 1);
  assertClose(m.zoom, 1200 / CAMERA_FRAMING.maxVisibleWorldHeight);
  assertClose(
    m.worldBottom - m.worldTop,
    CAMERA_FRAMING.maxVisibleWorldHeight,
    1e-6,
    'видимая высота = maxVisibleWorldHeight (640 + 2×400)',
  );
  assertClose(m.worldTop, GAME.height / 2 - CAMERA_FRAMING.maxVisibleWorldHeight / 2);
  assertClose(m.worldBottom, GAME.height / 2 + CAMERA_FRAMING.maxVisibleWorldHeight / 2);
  assertClose(m.worldTop, -VERTICAL_BLEED.sky);
  assertClose(m.worldBottom, GAME.height + VERTICAL_BLEED.ground);
  assertClose(m.visibleWorldWidth, 900 / m.zoom);
  assertClose(m.worldLeft, 0);
  assertClose(m.worldRight, m.visibleWorldWidth);
});

test('viewport умное кадрирование: 844×390, 844×280 и 768×1024', () => {
  // 844×390 @2x (iPhone landscape): frameZoom 780/680 → окно ~1472×680 (небо и кислота в кадре).
  const phoneLandscape = computeViewportMetrics(844, 390, 2);
  assert.equal(phoneLandscape.pixelWidth, 1688);
  assert.equal(phoneLandscape.pixelHeight, 780);
  assertClose(phoneLandscape.zoom, 780 / CAMERA_FRAMING.targetVisibleWorldHeight);
  assertClose(phoneLandscape.worldBottom - phoneLandscape.worldTop, 680);
  assertClose(phoneLandscape.worldLeft, 0);
  assertClose(phoneLandscape.worldRight, phoneLandscape.visibleWorldWidth);
  assertClose(phoneLandscape.visibleWorldWidth, 1688 / (780 / 680));
  assert.ok(phoneLandscape.worldTop <= 0, 'видно небо выше мира');
  assert.ok(phoneLandscape.worldBottom >= GAME.height, 'видна кислота до дна мира');

  // 844×280 @2x (браузер с панелями): окно упирается в ширину мира (zoom = 1688/1500).
  const phoneShort = computeViewportMetrics(844, 280, 2);
  assert.equal(phoneShort.pixelWidth, 1688);
  assert.equal(phoneShort.pixelHeight, 560);
  assertClose(phoneShort.zoom, 1688 / WORLD_WIDTH);
  assertClose(phoneShort.visibleWorldWidth, WORLD_WIDTH);
  assertClose(phoneShort.worldLeft, 0);
  assertClose(phoneShort.worldRight, WORLD_WIDTH);
  const shortHeight = 560 / (1688 / WORLD_WIDTH);
  assertClose(phoneShort.worldBottom - phoneShort.worldTop, shortHeight);
  assertClose(phoneShort.worldBottom, GAME.height, 1e-6, 'низ мира прижат к низу экрана');
  assertClose(phoneShort.worldTop, GAME.height - shortHeight);

  // 768×1024 портрет: отдаление ограничено VERTICAL_BLEED (видимая высота 1440).
  const tabletPortrait = computeViewportMetrics(768, 1024, 1);
  assertClose(tabletPortrait.zoom, 1024 / CAMERA_FRAMING.maxVisibleWorldHeight);
  assertClose(
    tabletPortrait.worldBottom - tabletPortrait.worldTop,
    CAMERA_FRAMING.maxVisibleWorldHeight,
  );
  assertClose(tabletPortrait.worldTop, -VERTICAL_BLEED.sky);
  assertClose(tabletPortrait.worldBottom, GAME.height + VERTICAL_BLEED.ground);
  assertClose(tabletPortrait.visibleWorldWidth, 1080);
  assertClose(tabletPortrait.worldRight, 1080);

  // Фокус на враге при неполной ширине окна прижимается к правому краю мира.
  const enemyFocus = computeViewportMetrics(844, 390, 2, TANK.enemyX);
  assertClose(enemyFocus.worldLeft, WORLD_WIDTH - phoneLandscape.visibleWorldWidth);
  assertClose(enemyFocus.worldRight, WORLD_WIDTH);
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
    [844, 390],
    [844, 280],
    [667, 375],
    [800, 360],
    [900, 1200],
    [768, 1024],
    [360, 640],
  ];
  const tankSpan = TANK.enemyX + tankHalfWidth - (TANK.playerX - tankHalfWidth);
  for (const [w, h] of ratios) {
    const probe = computeViewportMetrics(w, h, 1);
    for (const focus of [-9999, 0, TANK.playerX, WORLD_WIDTH / 2, TANK.enemyX, 9999]) {
      const m = computeViewportMetrics(w, h, 1, focus);
      if (probe.visibleWorldWidth >= 1280 - 1e-6) {
        // Окно не уже классического 1280: оба танка видны при любом допустимом фокусе.
        assert.ok(m.worldLeft <= TANK.playerX - tankHalfWidth, `${w}x${h} focus ${focus}: левый танк виден`);
        assert.ok(m.worldRight >= TANK.enemyX + tankHalfWidth, `${w}x${h} focus ${focus}: правый танк виден`);
      } else {
        assert.ok(m.worldLeft >= 0, `${w}x${h}: окно не левее мира`);
        assert.ok(m.worldRight <= WORLD_WIDTH + 1e-6, `${w}x${h}: окно не правее мира`);
        assertClose(m.worldRight - m.worldLeft, probe.visibleWorldWidth, 1e-6);
      }
    }
    // Умное кадрирование активного танка: если окно вмещает оба танка, фокус
    // keepTanksInView показывает и игрока, и врага целиком.
    if (probe.visibleWorldWidth >= tankSpan - 1e-6) {
      for (const [label, activeX] of [
        ['игрок', TANK.playerX],
        ['враг', TANK.enemyX],
      ]) {
        const focusX = keepTanksInView(
          activeX,
          TANK.playerX,
          TANK.enemyX,
          tankHalfWidth,
          probe.visibleWorldWidth,
          WORLD_WIDTH,
        );
        const left = focusX - probe.visibleWorldWidth / 2;
        const right = focusX + probe.visibleWorldWidth / 2;
        assert.ok(left <= TANK.playerX - tankHalfWidth + 1e-6, `${w}x${h} (${label}): левый танк в кадре`);
        assert.ok(right >= TANK.enemyX + tankHalfWidth - 1e-6, `${w}x${h} (${label}): правый танк в кадре`);
      }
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
  assert.equal(b.visibleWorldWidth, a.visibleWorldWidth);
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
  { name: 'HD+ 1366×768', w: 1366, h: 768, touch: false, safe: {} },
  { name: '4:3', w: 1024, h: 768, touch: false, safe: {} },
  { name: 'Портрет планшета', w: 900, h: 1200, touch: true, safe: {} },
  {
    name: 'Телефон landscape 844×390 с вырезом',
    w: 844,
    h: 390,
    touch: true,
    safe: { left: 44, right: 44, bottom: 21 },
  },
  { name: 'Телефон landscape 844×280', w: 844, h: 280, touch: true, safe: {} },
  {
    name: 'Телефон landscape 844×280 safe 44/0/21',
    w: 844,
    h: 280,
    touch: true,
    safe: { left: 44, right: 0, bottom: 21 },
  },
  { name: 'Телефон landscape 640×360', w: 640, h: 360, touch: true, safe: {} },
  { name: 'Телефон landscape 568×320', w: 568, h: 320, touch: true, safe: {} },
  { name: 'Узкий телефон 667×375', w: 667, h: 375, touch: true, safe: {} },
  { name: 'Телефон landscape 800×360', w: 800, h: 360, touch: true, safe: {} },
  {
    name: 'Телефон landscape 932×430 с вырезом',
    w: 932,
    h: 430,
    touch: true,
    safe: { left: 44, right: 44, bottom: 21 },
  },
  { name: 'Мини-телефон портрет 360×640', w: 360, h: 640, touch: true, safe: {} },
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
      const rectOf = (cx, cy, width, height) => ({
        left: cx - width / 2,
        right: cx + width / 2,
        top: cy - height / 2,
        bottom: cy + height / 2,
      });
      const overlapsRect = (a, b) =>
        a.left < b.right - 0.5 &&
        a.right > b.left + 0.5 &&
        a.top < b.bottom - 0.5 &&
        a.bottom > b.top + 0.5;
      const pauseRect = rectOf(L.pauseX, L.pauseY, L.pauseWidth, L.pauseHeight);
      const viewRect = rectOf(
        L.viewButtonX,
        L.viewButtonY,
        L.viewButtonWidth,
        L.viewButtonHeight,
      );
      const windRect = {
        left: L.windCenterX - L.windBarWidth / 2,
        right: L.windCenterX + L.windBarWidth / 2,
        top: L.windBarY,
        bottom: L.windBarY + L.windBarHeight,
      };
      const centerRect = rectOf(
        L.centerX,
        L.centerPillY,
        L.centerPillWidth,
        L.centerPillHeight,
      );
      const timerRect = rectOf(
        L.timerX + L.timerWidth / 2,
        L.timerY + L.timerHeight / 2,
        L.timerWidth,
        L.timerHeight,
      );
      const enemyHpRect = {
        left: L.hpRightX,
        right: L.hpRightX + L.hpBarWidth,
        top: L.hpBarY,
        bottom: L.hpBarY + L.hpBarHeight,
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
      assert.ok(
        pauseRect.top >= timerRect.bottom - 0.5,
        `${label}: пауза под таймером`,
      );
      assert.ok(!overlapsRect(pauseRect, enemyHpRect), `${label}: пауза не перекрывает HP врага`);
      withinX(L.viewButtonX, L.viewButtonWidth / 2, 'view button');
      withinY(L.viewButtonY, L.viewButtonHeight / 2, 'view button');
      assert.ok(
        viewRect.top >= timerRect.bottom - 0.5,
        `${label}: обзор под таймером`,
      );
      assert.ok(!overlapsRect(viewRect, enemyHpRect), `${label}: обзор не перекрывает HP врага`);
      assert.ok(!overlapsRect(pauseRect, viewRect), `${label}: пауза и обзор не перекрывают друг друга`);
      assert.equal(L.chromeIconButtons, c.touch, `${label}: иконки паузы/обзора только на сенсоре`);
      if (L.chromeIconButtons) {
        // Сенсор: две квадратные кнопки-иконки clamp(44 + 14*scale, 48, 64) px
        // рядом под таймером, выровнены по правому краю вражеской HP-полосы.
        const expectedSide = Math.round(
          Math.min(64, Math.max(48, 44 + 14 * L.scale)),
        );
        for (const [name, w, h] of [
          ['pause', L.pauseWidth, L.pauseHeight],
          ['view', L.viewButtonWidth, L.viewButtonHeight],
        ]) {
          assertClose(w, expectedSide, 1e-6, `${label}: ${name} ширина по формуле`);
          assertClose(h, expectedSide, 1e-6, `${label}: ${name} высота по формуле`);
          assert.ok(w >= 48 - 1e-6 && w <= 64 + 1e-6, `${label}: ${name} ширина 48–64`);
          assert.ok(h >= 48 - 1e-6 && h <= 64 + 1e-6, `${label}: ${name} высота 48–64`);
        }
        assertClose(L.pauseWidth, L.pauseHeight, 1e-6, `${label}: пауза квадратная`);
        assertClose(L.viewButtonWidth, L.viewButtonHeight, 1e-6, `${label}: обзор квадратный`);
        assertClose(L.pauseY, L.viewButtonY, 1e-6, `${label}: кнопки на одной высоте`);
        assert.ok(viewRect.left >= pauseRect.right - 0.5, `${label}: обзор справа от паузы`);
        assertClose(
          viewRect.right,
          enemyHpRect.right,
          0.5,
          `${label}: правый край пары = правый край HP врага`,
        );
        assert.ok(!overlapsRect(pauseRect, windRect), `${label}: пауза не перекрывает ветер`);
        assert.ok(!overlapsRect(viewRect, windRect), `${label}: обзор не перекрывает ветер`);
        assert.ok(L.pauseRadius >= 10 - 1e-6 && L.pauseRadius <= 14 + 1e-6);
        assert.ok(L.viewButtonRadius >= 10 - 1e-6 && L.viewButtonRadius <= 14 + 1e-6);
        assert.ok(L.pauseRadius <= L.pauseHeight / 2 + 0.5);
        assert.ok(L.viewButtonRadius <= L.viewButtonHeight / 2 + 0.5);
      } else {
        // Десктоп: прежняя колонка текстовых кнопок «ПАУЗА» и «ОБЗОР».
        assertClose(
          viewRect.right,
          pauseRect.right,
          0.5,
          `${label}: правый край обзора = правый край паузы`,
        );
        assert.ok(
          viewRect.top >= pauseRect.bottom + 0.5,
          `${label}: обзор ниже паузы`,
        );
        assert.ok(viewRect.top >= windRect.bottom - 0.5, `${label}: обзор ниже ветра`);
        assert.ok(L.viewButtonY >= L.centerPillY + L.centerPillHeight / 2, `${label}: обзор ниже центральной таблетки`);
        assert.ok(L.viewButtonFontSize >= 8, `${label}: шрифт обзора`);
      }
      const topHudBottom = Math.max(
        L.timerY + L.timerHeight,
        L.pauseY + L.pauseHeight / 2,
        L.viewButtonY + L.viewButtonHeight / 2,
        L.windBarY + L.windBarHeight,
        L.centerPillY + L.centerPillHeight / 2,
      );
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
      const powerScaleTopRect = {
        left: L.powerScaleX,
        right: L.powerScaleX + L.powerScaleWidth,
        top: powerScaleTop,
        bottom: powerScaleBottom,
      };
      assert.ok(powerScaleBottom + 0.5 <= pillsTop, `${label}: шкала силы выше пилюль`);
      assert.ok(
        powerScaleTop >= L.boosterRowBottom + 0.5,
        `${label}: шкала силы ниже резерва бустеров/HP`,
      );
      for (const [name, rect] of [
        ['паузу', pauseRect],
        ['обзор', viewRect],
        ['таймер', timerRect],
        ['ветер', windRect],
        ['центр', centerRect],
        ['HP врага', enemyHpRect],
      ]) {
        assert.ok(
          !overlapsRect(powerScaleTopRect, rect),
          `${label}: шкала силы не перекрывает ${name}`,
        );
      }
      withinX(L.anglePillX, L.aimPillWidth / 2, 'angle pill');
      withinX(L.powerPillX, L.aimPillWidth / 2, 'power pill');
      withinY(L.aimPillY, L.aimPillHeight / 2, 'aim pills');
      withinX(L.powerScaleX + L.powerScaleWidth / 2, L.powerScaleWidth / 2, 'power scale');
      withinY(L.powerScaleY, L.powerScaleHeight / 2 + L.powerScaleTickOverhang, 'power scale');

      // Группа кнопок и топливо: границы для проверок пересечений.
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
      const groupRect = {
        left: groupLeft,
        right: groupRight,
        top: groupTop,
        bottom: groupBottom,
      };
      const fuelLeft = L.fuelPillX - L.fuelPillWidth / 2;
      const fuelRight = L.fuelPillX + L.fuelPillWidth / 2;
      const fuelTop = L.fuelY - L.fuelHeight / 2;
      const fuelBottom = L.fuelY + L.fuelHeight / 2;
      const fuelRect = {
        left: fuelLeft,
        right: fuelRight,
        top: fuelTop,
        bottom: fuelBottom,
      };
      const strikeRect = rectOf(
        L.strikePanelX,
        L.strikePanelY,
        L.strikePanelWidth,
        L.strikePanelHeight,
      );
      const pillsRect = {
        left: pillsLeft,
        right: pillsRight,
        top: pillsTop,
        bottom: pillsBottom,
      };
      const powerScaleRect = {
        left: L.powerScaleX,
        right: L.powerScaleX + L.powerScaleWidth,
        top: powerScaleTop,
        bottom: powerScaleBottom,
      };

      // Топливо: на сенсоре и десктопе — слева над УГОЛ/СИЛА; fallback — только аварийно.
      assert.equal(typeof L.fuelAboveGroup, 'boolean', `${label}: признак топлива над группой`);
      assert.equal(typeof L.fuelBelowStrike, 'boolean', `${label}: режим топлива`);
      assert.equal(typeof L.fuelLeftZone, 'boolean', `${label}: левая зона топлива`);
      if (L.fuelAboveGroup) {
        assert.ok(
          L.fuelLeftZone && !L.fuelBelowStrike,
          `${label}: топливо над УГОЛ/СИЛА в левой зоне`,
        );
        assertClose(fuelLeft, pillsLeft, 1e-6, `${label}: левый край топлива выровнен с пилюлями`);
        assert.ok(
          fuelBottom <= powerScaleTop - 2 + 1e-6,
          `${label}: топливо выше шкалы силы с зазором ≥2 px`,
        );
        assert.ok(
          fuelBottom >= powerScaleTop - 4 - 1e-6,
          `${label}: топливо вплотную над шкалой силы (зазор ≤4 px)`,
        );
      }
      if (L.fuelLeftZone) {
        assert.ok(!L.fuelBelowStrike, `${label}: левая зона не под панелью удара`);
        assert.ok(L.fuelAboveGroup, `${label}: левая зона расположена над пилюлями`);
      }
      if (L.touchControls && !L.fuelBelowStrike) {
        assert.ok(L.fuelLeftZone, `${label}: сенсорное топливо в левой зоне`);
      }
      withinX(L.fuelPillX, L.fuelPillWidth / 2, 'fuel pill');
      withinY(L.fuelY, L.fuelHeight / 2, 'fuel pill');
      const maxFuelWidth = L.touchControls && L.fuelLeftZone
        ? 220 + 0.5
        : 280 * L.controlScale + 0.5;
      assert.ok(
        L.fuelPillWidth > 0 && L.fuelPillWidth <= maxFuelWidth,
        `${label}: ширина топлива`,
      );
      assert.ok(!overlapsRect(fuelRect, strikeRect), `${label}: топливо не перекрывает панель удара`);
      assert.ok(!overlapsRect(fuelRect, groupRect), `${label}: топливо не перекрывает группу`);
      assert.ok(!overlapsRect(fuelRect, pillsRect), `${label}: топливо не перекрывает УГОЛ/СИЛУ`);
      assert.ok(
        !overlapsRect(fuelRect, powerScaleRect),
        `${label}: топливо не перекрывает шкалу силы`,
      );
      assert.ok(!overlapsRect(fuelRect, centerRect), `${label}: топливо не перекрывает центр`);
      assert.ok(!overlapsRect(fuelRect, windRect), `${label}: топливо не перекрывает ветер`);
      assert.ok(!overlapsRect(fuelRect, timerRect), `${label}: топливо не перекрывает таймер`);
      assert.ok(!overlapsRect(fuelRect, pauseRect), `${label}: топливо не перекрывает паузу`);
      assert.ok(!overlapsRect(fuelRect, viewRect), `${label}: топливо не перекрывает обзор`);
      assert.ok(!overlapsRect(fuelRect, enemyHpRect), `${label}: топливо не перекрывает HP врага`);

      if (L.fuelLeftZone) {
        assert.ok(
          fuelTop >= L.boosterRowBottom + 0.5,
          `${label}: топливо ниже резерва бустеров`,
        );
        const separatedFromStrike =
          fuelRight <= strikeRect.left - 0.5 ||
          fuelBottom <= strikeRect.top - 0.5 ||
          fuelTop >= strikeRect.bottom + 0.5;
        assert.ok(
          separatedFromStrike,
          `${label}: топливо разнесено с панелью удара (слева или по вертикали)`,
        );
      } else {
        assert.ok(fuelTop >= topHudBottom + 0.5, `${label}: топливо ниже верхнего HUD`);
      }
      if (L.fuelBelowStrike) {
        assert.ok(
          fuelTop >= strikeRect.bottom - 0.5,
          `${label}: на узком экране топливо под панелью удара`,
        );
      } else if (!L.fuelLeftZone) {
        const tankBoundary =
          c.w *
          ((MOVEMENT.maxX + 72 - (WORLD_WIDTH - CAMERA_VIEW.width)) /
            CAMERA_VIEW.width);
        assert.ok(
          fuelLeft >= tankBoundary - 0.5,
          `${label}: топливо в правой свободной от танка полосе`,
        );
      }
      if (L.touchControls && L.fuelLeftZone) {
        assertClose(L.fuelLabelY, L.fuelY, 1e-6, `${label}: подпись по центру панели`);
        assertClose(L.fuelValueY, L.fuelY, 1e-6, `${label}: число по центру панели`);
        assertClose(L.fuelBarY, L.fuelY, 1e-6, `${label}: шкала по центру панели`);
      } else {
        assert.ok(L.fuelLabelY < L.fuelY, `${label}: подпись/число выше шкалы`);
        assert.ok(L.fuelValueY < L.fuelY, `${label}: число выше шкалы`);
        assert.ok(L.fuelBarY > L.fuelY, `${label}: шкала ниже строки текста`);
      }
      assert.ok(
        L.fuelPillRadius >= 8 - 1e-6 && L.fuelPillRadius <= 10 + 1e-6,
        `${label}: скругление панели 8–10 CSS px`,
      );
      const minFuelBarHeight = L.touchControls ? 18 : 12;
      const maxFuelBarHeight = L.touchControls ? 22 : 16;
      assert.ok(
        L.fuelBarHeight >= minFuelBarHeight - 1e-6 &&
          L.fuelBarHeight <= maxFuelBarHeight + 1e-6,
        `${label}: высота шкалы ${minFuelBarHeight}–${maxFuelBarHeight} CSS px`,
      );
      assert.ok(
        L.fuelLabelSize >= 12 && L.fuelLabelSize <= 14,
        `${label}: подпись топлива 12–14 CSS px`,
      );
      assert.ok(
        L.fuelValueSize >= 16 && L.fuelValueSize <= 28,
        `${label}: число топлива 16–28 CSS px`,
      );
      const denseTouchFuel = L.touchControls && L.fuelLeftZone && L.fuelHeight < 26;
      const minFuelIconSize = denseTouchFuel ? 14 : L.fuelLeftZone ? 18 : 22;
      assert.ok(
        L.fuelIconSize >= minFuelIconSize && L.fuelIconSize <= 34,
        `${label}: иконка топлива ${minFuelIconSize}–34 CSS px`,
      );
      assert.ok(
        L.fuelIconSize <= L.fuelIconTileSize && L.fuelIconTileRadius > 0,
        `${label}: иконка в тёмной плитке`,
      );
      assert.equal(typeof L.fuelCompact, 'boolean', `${label}: флаг компактного режима`);
      const tileLeft = L.fuelIconTileX - L.fuelIconTileSize / 2;
      const tileTop = L.fuelIconTileY - L.fuelIconTileSize / 2;
      assert.ok(
        tileLeft >= fuelLeft - 0.5 &&
          tileLeft + L.fuelIconTileSize <= fuelRight + 0.5 &&
          tileTop >= fuelTop - 0.5 &&
          tileTop + L.fuelIconTileSize <= fuelBottom + 0.5,
        `${label}: плитка иконки внутри панели`,
      );
      assert.ok(
        L.fuelLabelX >= tileLeft + L.fuelIconTileSize - 0.5 &&
          L.fuelValueX <= fuelRight - L.fuelBarMarginX + 0.5,
        `${label}: подпись и число справа от иконки`,
      );
      if (L.touchControls && L.fuelLeftZone) {
        assert.ok(
          L.fuelBarX >= L.fuelValueX - 0.5,
          `${label}: шкала топлива справа от числа`,
        );
        assert.ok(
          L.fuelBarX >= fuelLeft + L.fuelBarMarginX - 0.5 &&
            L.fuelBarX + L.fuelBarWidth <= fuelRight - L.fuelBarMarginX + 0.5,
          `${label}: шкала топлива с отступами внутри панели`,
        );
      } else {
        assertClose(
          L.fuelBarX,
          fuelLeft + L.fuelBarMarginX,
          1e-6,
          `${label}: шкала с отступом от края панели`,
        );
      }
      assert.ok(
        L.fuelBarWidth > 1 &&
          L.fuelBarX + L.fuelBarWidth <= fuelRight - L.fuelBarMarginX + 0.5 &&
          L.fuelBarY - L.fuelBarHeight / 2 >= fuelTop - 0.5 &&
          L.fuelBarY + L.fuelBarHeight / 2 <= fuelBottom + 0.5,
        `${label}: шкала внутри панели`,
      );
      assert.ok(L.fuelBarRadius > 0 && L.fuelBarRadius <= L.fuelBarHeight / 2 + 0.5);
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

      // Внутренняя геометрия переключателя: на десктопе стрелки слева + иконка 58×58 справа,
      // на сенсоре компактная кнопка с центрированными стрелками и иконкой.
      assert.ok(L.weaponToggleWidth > 0 && L.weaponToggleHeight > 0);
      assert.ok(L.weaponToggleIconSize > 0 && L.weaponToggleIconSize < L.weaponToggleHeight);
      const toggleHalfW = L.weaponToggleWidth / 2;
      const toggleHalfH = L.weaponToggleHeight / 2;
      const arrowLeft = L.weaponToggleArrowOffsetX - L.weaponToggleArrowSize / 2;
      const arrowRight = L.weaponToggleArrowOffsetX + L.weaponToggleArrowSize / 2;
      const iconLeft = L.weaponToggleIconOffsetX - L.weaponToggleIconSize / 2;
      const iconRight = L.weaponToggleIconOffsetX + L.weaponToggleIconSize / 2;
      if (L.compactTouchControls) {
        assertClose(L.weaponToggleHeight, L.fireHeight, 1e-6, `${label}: высота переключателя = ОГОНЬ`);
        assert.ok(
          L.weaponToggleWidth >= 80 - 1e-6 && L.weaponToggleWidth <= 95 + 1e-6,
          `${label}: ширина переключателя 80–95`,
        );
        assert.ok(
          L.weaponToggleRadius > 0 &&
            L.weaponToggleRadius <= Math.min(toggleHalfW, toggleHalfH) + 0.5,
          `${label}: скругление скрима`,
        );
        assert.ok(
          L.weaponToggleIconRadius > 0 &&
            L.weaponToggleIconRadius <= L.weaponToggleIconSize / 2 + 0.5,
          `${label}: скругление иконки`,
        );
        assertClose(L.weaponToggleIconOffsetY, 0, 1e-6, `${label}: иконка по центру высоты`);
        assertClose(L.weaponToggleArrowOffsetY, 0, 1e-6, `${label}: стрелки по центру высоты`);
        assertClose(
          iconRight,
          -arrowLeft,
          1e-6,
          `${label}: содержимое переключателя центрировано`,
        );
      } else {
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
      }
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
    if (L.chromeIconButtons) {
      const windRect = {
        left: capsuleLeft,
        right: capsuleRight,
        top: L.windBarY,
        bottom: capsuleBottom,
      };
      for (const [name, cx, cy, w, h] of [
        ['пауза', L.pauseX, L.pauseY, L.pauseWidth, L.pauseHeight],
        ['обзор', L.viewButtonX, L.viewButtonY, L.viewButtonWidth, L.viewButtonHeight],
      ]) {
        const btn = {
          left: cx - w / 2,
          right: cx + w / 2,
          top: cy - h / 2,
          bottom: cy + h / 2,
        };
        const overlaps =
          btn.left < windRect.right - 0.5 &&
          btn.right > windRect.left + 0.5 &&
          btn.top < windRect.bottom - 0.5 &&
          btn.bottom > windRect.top + 0.5;
        assert.ok(!overlaps, `${c.name}: ${name} не перекрывает капсулу ветра`);
      }
    } else {
      assert.ok(
        L.viewButtonY - L.viewButtonHeight / 2 >= capsuleBottom - 0.5,
        `${c.name}: кнопка «Обзор» ниже капсулы ветра`,
      );
    }
    assert.equal('windArrowReserve' in L, false, `${c.name}: нет устаревшего windArrowReserve`);
    assert.equal('windArrowTip' in L, false, `${c.name}: нет устаревшего windArrowTip`);
  }
});

test('HUD: пауза и обзор крупнее — на сенсоре clamp(44+14*scale, 48, 64), на десктопе +25%', () => {
  const sideForScale = (scale) => Math.round(Math.min(64, Math.max(48, 44 + 14 * scale)));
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
    const enemyHpRight = L.hpRightX + L.hpBarWidth;
    assert.ok(L.viewButtonWidth > 0 && L.viewButtonHeight > 0);
    assert.ok(L.viewButtonFontSize >= 8);
    assert.ok(L.viewButtonRadius > 0);
    assert.equal('panLeftX' in L, false, `${c.name}: стрелок панорамы нет`);
    assert.equal('panRightX' in L, false, `${c.name}: стрелок панорамы нет`);
    if (L.chromeIconButtons) {
      assert.ok(c.touch, `${c.name}: иконки только на сенсоре`);
      const expected = sideForScale(L.scale);
      for (const [name, w, h] of [
        ['пауза', L.pauseWidth, L.pauseHeight],
        ['обзор', L.viewButtonWidth, L.viewButtonHeight],
      ]) {
        assertClose(w, expected, 1e-6, `${c.name}: ${name} ширина по формуле`);
        assertClose(h, expected, 1e-6, `${c.name}: ${name} высота по формуле`);
        assert.ok(w >= 48 - 1e-6 && w <= 64 + 1e-6, `${c.name}: ${name} ширина 48–64`);
        assert.ok(h >= 48 - 1e-6 && h <= 64 + 1e-6, `${c.name}: ${name} высота 48–64`);
      }
      assertClose(L.pauseY, L.viewButtonY, 1e-6, `${c.name}: кнопки на одной высоте`);
      assert.ok(
        L.viewButtonX - L.viewButtonWidth / 2 >= L.pauseX + L.pauseWidth / 2 - 0.5,
        `${c.name}: обзор справа от паузы`,
      );
      assertClose(viewRight, enemyHpRight, 0.5, `${c.name}: правый край пары = правый край HP врага`);
      assert.ok(
        L.pauseY - L.pauseHeight / 2 >= L.timerY + L.timerHeight - 0.5,
        `${c.name}: пара под таймером`,
      );
      assert.ok(L.pauseRadius >= 10 - 1e-6 && L.pauseRadius <= 14 + 1e-6);
    } else {
      const chromeScale = L.controlScale * 1.25;
      assertClose(L.pauseWidth, 84 * chromeScale, 1e-6, `${c.name}: пауза ширины +25%`);
      assertClose(L.pauseHeight, 30 * chromeScale, 1e-6, `${c.name}: пауза высоты +25%`);
      assertClose(L.viewButtonWidth, 84 * chromeScale, 1e-6, `${c.name}: обзор ширины +25%`);
      assertClose(L.viewButtonHeight, 28 * chromeScale, 1e-6, `${c.name}: обзор высоты +25%`);
      assert.equal(
        L.pauseFontSize,
        Math.max(8, Math.round(12 * chromeScale)),
        `${c.name}: шрифт паузы пропорционален`,
      );
      assert.equal(
        L.viewButtonFontSize,
        Math.max(8, Math.round(11 * chromeScale)),
        `${c.name}: шрифт обзора пропорционален`,
      );
      assertClose(viewRight, pauseRight, 0.5, `${c.name}: правый край обзора = правый край паузы`);
      assert.ok(
        L.viewButtonY - L.viewButtonHeight / 2 >= L.pauseY + L.pauseHeight / 2 + 0.5,
        `${c.name}: обзор под паузой`,
      );
    }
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

test('HUD: «ОГОНЬ!» — на десктопе 170×80 design px, на сенсоре clamp 126–140×54–60 CSS px', () => {
  for (const c of HUD_CASES) {
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe: c.safe,
      touch: c.touch,
      weaponRows: 3,
    });
    if (L.compactTouchControls) {
      assert.ok(c.touch, `${c.name}: компактные clamp-кнопки только на сенсоре`);
      assert.ok(
        L.fireWidth >= 126 - 1e-6 && L.fireWidth <= 140 + 1e-6,
        `${c.name}: ширина ОГОНЬ 126–140 (${L.fireWidth.toFixed(1)})`,
      );
      assert.ok(
        L.fireHeight >= 54 - 1e-6 && L.fireHeight <= 60 + 1e-6,
        `${c.name}: высота ОГОНЬ 54–60 (${L.fireHeight.toFixed(1)})`,
      );
      assertClose(
        L.fireWidth,
        Math.min(140, Math.max(126, 170 * L.controlScale)),
        1e-6,
        `${c.name}: ширина = clamp(170c, 126, 140)`,
      );
      assertClose(
        L.fireHeight,
        Math.min(60, Math.max(54, 80 * L.controlScale)),
        1e-6,
        `${c.name}: высота = clamp(80c, 54, 60)`,
      );
      assertClose(
        L.weaponToggleWidth,
        Math.min(95, Math.max(80, 106 * L.controlScale)),
        1e-6,
        `${c.name}: ширина переключателя = clamp(106c, 80, 95)`,
      );
      assert.ok(
        L.weaponToggleWidth >= 80 - 1e-6 && L.weaponToggleWidth <= 95 + 1e-6,
        `${c.name}: ширина переключателя 80–95`,
      );
      assertClose(
        L.weaponToggleHeight,
        L.fireHeight,
        1e-6,
        `${c.name}: высота переключателя = высоте ОГОНЬ`,
      );
    } else {
      assertClose(L.fireWidth, 170 * L.controlScale, 1e-6, `${c.name}: ширина 170c`);
      assertClose(L.fireHeight, 80 * L.controlScale, 1e-6, `${c.name}: высота 80c`);
    }
    assertClose(L.fireRadius / L.controlScale, 10, 1e-6, `${c.name}: радиус 10`);
    assert.equal(
      L.fireFontSize,
      Math.max(8, Math.round((34 * L.fireHeight) / 80)),
      `${c.name}: шрифт пропорционален высоте кнопки`,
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

    // Блок УГОЛ/СИЛА над левым стиком: 17 design px, в коротком сенсорном ландшафте
    // с нижним safe-area — 10 design px, чтобы сверху поместилось топливо.
    const shortTouchLandscape = c.touch && innerH <= 300 && safe.bottom > 0;
    const expectedAimGap = shortTouchLandscape ? 10 : 17;
    const pillsBottom = L.aimPillY + L.aimPillHeight / 2;
    const stickTop = L.leftStickY - L.stickBaseRadius;
    assertClose(
      (stickTop - pillsBottom) / L.controlScale,
      expectedAimGap,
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

test('HUD: переключатель оружия той же высоты, что «ОГОНЬ!»; на сенсоре 80–95 px с центрированными иконками', () => {
  for (const c of HUD_CASES) {
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe: c.safe,
      touch: c.touch,
      weaponRows: 3,
    });
    assertClose(
      L.weaponToggleHeight,
      L.fireHeight,
      1e-6,
      `${c.name}: высота переключателя = высоте ОГОНЬ`,
    );
    assertClose(L.weaponToggleIconOffsetY, 0, 1e-6, `${c.name}: иконка по центру высоты`);
    assertClose(L.weaponToggleArrowOffsetY, 0, 1e-6, `${c.name}: стрелки по центру высоты`);
    if (L.compactTouchControls) {
      assert.ok(
        L.fireWidth >= 126 - 1e-6 && L.fireWidth <= 140 + 1e-6,
        `${c.name}: ширина ОГОНЬ 126–140`,
      );
      assert.ok(
        L.fireHeight >= 54 - 1e-6 && L.fireHeight <= 60 + 1e-6,
        `${c.name}: высота ОГОНЬ 54–60`,
      );
      assert.ok(
        L.weaponToggleWidth >= 80 - 1e-6 && L.weaponToggleWidth <= 95 + 1e-6,
        `${c.name}: ширина переключателя 80–95`,
      );
      const arrowLeft = L.weaponToggleArrowOffsetX - L.weaponToggleArrowSize / 2;
      const iconRight = L.weaponToggleIconOffsetX + L.weaponToggleIconSize / 2;
      assertClose(iconRight, -arrowLeft, 1e-6, `${c.name}: иконка и стрелки центрированы`);
    } else {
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
    }
  }
});

test('HUD: мобильный сенсорный ландшафт 844×390/844×280/640×360/568×320 — эргономика и отсутствие пересечений', () => {
  const cases = [
    {
      name: '844×390 safe 44/44/21',
      w: 844,
      h: 390,
      safe: { left: 44, right: 44, bottom: 21 },
    },
    { name: '844×280 safe 0', w: 844, h: 280, safe: {} },
    {
      name: '844×280 safe 44/0/21',
      w: 844,
      h: 280,
      safe: { left: 44, right: 0, bottom: 21 },
    },
    { name: '640×360', w: 640, h: 360, safe: {} },
    { name: '568×320', w: 568, h: 320, safe: {} },
  ];
  const overlaps = (a, b) =>
    a.left < b.right - 0.5 &&
    a.right > b.left + 0.5 &&
    a.top < b.bottom - 0.5 &&
    a.bottom > b.top + 0.5;
  for (const c of cases) {
    const safe = normalizeSafeArea(c.safe);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe,
      touch: true,
      weaponRows: 3,
      boosterCount: 2,
    });
    assert.ok(L.compactTouchControls, `${c.name}: сенсорные clamp-кнопки`);
    assert.ok(L.chromeIconButtons, `${c.name}: квадратные иконки паузы/обзора`);
    assert.ok(L.fuelLeftZone && !L.fuelBelowStrike, `${c.name}: топливо в левой зоне`);

    // «ОГОНЬ!» и переключатель: размеры и нижний отступ от safe-area.
    assert.ok(L.fireWidth >= 126 - 1e-6 && L.fireWidth <= 140 + 1e-6, `${c.name}: ширина ОГОНЬ`);
    assert.ok(L.fireHeight >= 54 - 1e-6 && L.fireHeight <= 60 + 1e-6, `${c.name}: высота ОГОНЬ`);
    assertClose(L.weaponToggleHeight, L.fireHeight, 1e-6, `${c.name}: высота переключателя`);
    assert.ok(
      L.weaponToggleWidth >= 80 - 1e-6 && L.weaponToggleWidth <= 95 + 1e-6,
      `${c.name}: ширина переключателя`,
    );
    assert.ok(
      c.h - safe.bottom - (L.fireY + L.fireHeight / 2) >= 16,
      `${c.name}: группа поднята ≥16 px над safe-bottom`,
    );
    assert.ok(
      c.h - safe.bottom - (L.leftStickY + L.stickBaseRadius) >= 16,
      `${c.name}: стики подняты ≥16 px над safe-bottom`,
    );
    assert.ok(
      c.h - safe.bottom - (L.rightStickY + L.stickBaseRadius) >= 16,
      `${c.name}: правый стик поднят ≥16 px над safe-bottom`,
    );

    const fireRect = {
      left: L.fireX - L.fireWidth / 2,
      right: L.fireX + L.fireWidth / 2,
      top: L.fireY - L.fireHeight / 2,
      bottom: L.fireY + L.fireHeight / 2,
    };
    const toggleRect = {
      left: L.weaponToggleX - L.weaponToggleWidth / 2,
      right: L.weaponToggleX + L.weaponToggleWidth / 2,
      top: L.weaponToggleY - L.weaponToggleHeight / 2,
      bottom: L.weaponToggleY + L.weaponToggleHeight / 2,
    };
    const groupRect = {
      left: Math.min(toggleRect.left, fireRect.left),
      right: Math.max(toggleRect.right, fireRect.right),
      top: Math.min(toggleRect.top, fireRect.top),
      bottom: Math.max(toggleRect.bottom, fireRect.bottom),
    };
    assert.ok(!overlaps(toggleRect, fireRect), `${c.name}: переключатель и ОГОНЬ не пересекаются`);
    assert.ok(
      !rectIntersectsCircle(
        L.rightStickX,
        L.rightStickY,
        L.stickHitRadius,
        groupRect.left,
        groupRect.top,
        groupRect.right,
        groupRect.bottom,
      ),
      `${c.name}: группа не входит в зону правого стика`,
    );
    assert.ok(
      !rectIntersectsCircle(
        L.leftStickX,
        L.leftStickY,
        L.stickHitRadius,
        groupRect.left,
        groupRect.top,
        groupRect.right,
        groupRect.bottom,
      ),
      `${c.name}: группа не входит в зону левого стика`,
    );
    assert.ok(
      groupRect.right <= L.rightStickX - L.stickHitRadius + 0.5,
      `${c.name}: группа прижата к правому стику без перекрытия его зоны`,
    );

    // Пауза и обзор: квадраты clamp(44+14*scale, 48, 64), рядом под таймером,
    // по правому краю HP врага.
    const pauseRect = {
      left: L.pauseX - L.pauseWidth / 2,
      right: L.pauseX + L.pauseWidth / 2,
      top: L.pauseY - L.pauseHeight / 2,
      bottom: L.pauseY + L.pauseHeight / 2,
    };
    const viewRect = {
      left: L.viewButtonX - L.viewButtonWidth / 2,
      right: L.viewButtonX + L.viewButtonWidth / 2,
      top: L.viewButtonY - L.viewButtonHeight / 2,
      bottom: L.viewButtonY + L.viewButtonHeight / 2,
    };
    const expectedChromeSide = Math.round(
      Math.min(64, Math.max(48, 44 + 14 * L.scale)),
    );
    for (const [name, rect] of [
      ['пауза', pauseRect],
      ['обзор', viewRect],
    ]) {
      assertClose(rect.right - rect.left, expectedChromeSide, 1e-6, `${c.name}: ${name} ширина по формуле`);
      assertClose(rect.bottom - rect.top, expectedChromeSide, 1e-6, `${c.name}: ${name} высота по формуле`);
      assert.ok(rect.right - rect.left >= 48 - 1e-6 && rect.right - rect.left <= 64 + 1e-6, `${c.name}: ${name} ширина 48–64`);
      assert.ok(rect.bottom - rect.top >= 48 - 1e-6 && rect.bottom - rect.top <= 64 + 1e-6, `${c.name}: ${name} высота 48–64`);
    }
    assertClose(pauseRect.top, viewRect.top, 1e-6, `${c.name}: кнопки на одной высоте`);
    assert.ok(viewRect.left >= pauseRect.right - 0.5, `${c.name}: обзор справа от паузы`);
    assertClose(
      viewRect.right,
      L.hpRightX + L.hpBarWidth,
      0.5,
      `${c.name}: правый край пары = правый край HP врага`,
    );
    assert.ok(pauseRect.top >= L.timerY + L.timerHeight - 0.5, `${c.name}: пара под таймером`);
    // Кнопки не перекрывают панель удара и группу ОГОНЬ.
    const strikeRectMobile = {
      left: L.strikePanelX - L.strikePanelWidth / 2,
      right: L.strikePanelX + L.strikePanelWidth / 2,
      top: L.strikePanelY - L.strikePanelHeight / 2,
      bottom: L.strikePanelY + L.strikePanelHeight / 2,
    };
    assert.ok(!overlaps(pauseRect, strikeRectMobile), `${c.name}: пауза не перекрывает панель удара`);
    assert.ok(!overlaps(viewRect, strikeRectMobile), `${c.name}: обзор не перекрывает панель удара`);
    assert.ok(!overlaps(pauseRect, groupRect), `${c.name}: пауза не перекрывает группу ОГОНЬ`);
    assert.ok(!overlaps(viewRect, groupRect), `${c.name}: обзор не перекрывает группу ОГОНЬ`);
    const enemyHpRect = {
      left: L.hpRightX,
      right: L.hpRightX + L.hpBarWidth,
      top: L.hpBarY,
      bottom: L.hpBarY + L.hpBarHeight,
    };
    const timerRect = {
      left: L.timerX,
      right: L.timerX + L.timerWidth,
      top: L.timerY,
      bottom: L.timerY + L.timerHeight,
    };
    const windRect = {
      left: L.windCenterX - L.windBarWidth / 2,
      right: L.windCenterX + L.windBarWidth / 2,
      top: L.windBarY,
      bottom: L.windBarY + L.windBarHeight,
    };
    const fuelRect = {
      left: L.fuelPillX - L.fuelPillWidth / 2,
      right: L.fuelPillX + L.fuelPillWidth / 2,
      top: L.fuelY - L.fuelHeight / 2,
      bottom: L.fuelY + L.fuelHeight / 2,
    };
    const pillsRect = {
      left: L.anglePillX - L.aimPillWidth / 2,
      right: L.powerPillX + L.aimPillWidth / 2,
      top: L.aimPillY - L.aimPillHeight / 2,
      bottom: L.aimPillY + L.aimPillHeight / 2,
    };
    const powerScaleRect = {
      left: L.powerScaleX,
      right: L.powerScaleX + L.powerScaleWidth,
      top: L.powerScaleY - L.powerScaleHeight / 2 - L.powerScaleTickOverhang,
      bottom: L.powerScaleY + L.powerScaleHeight / 2 + L.powerScaleTickOverhang,
    };
    const boosterBand = {
      left: safe.left,
      right: c.w - safe.right,
      top: safe.top,
      bottom: L.boosterRowBottom,
    };
    for (const [name, rect] of [
      ['пауза', pauseRect],
      ['обзор', viewRect],
    ]) {
      assert.ok(!overlaps(rect, enemyHpRect), `${c.name}: ${name} не перекрывает HP врага`);
      assert.ok(!overlaps(rect, timerRect), `${c.name}: ${name} не перекрывает таймер`);
      assert.ok(!overlaps(rect, windRect), `${c.name}: ${name} не перекрывает ветер`);
      assert.ok(!overlaps(rect, fuelRect), `${c.name}: ${name} не перекрывает топливо`);
    }

    // Топливо слева: толстая шкала 18–22, ниже бустеров, не пересекает пилюли/шкалу/стики.
    assert.ok(
      L.fuelBarHeight >= 18 - 1e-6 && L.fuelBarHeight <= 22 + 1e-6,
      `${c.name}: толщина шкалы топлива 18–22`,
    );
    assert.ok(L.fuelBarWidth > 1, `${c.name}: шкала топлива не исчезает`);
    assert.ok(
      !overlaps(fuelRect, boosterBand),
      `${c.name}: топливо не перекрывает резерв бустеров/HP`,
    );
    assert.ok(!overlaps(fuelRect, pillsRect), `${c.name}: топливо не перекрывает УГОЛ/СИЛУ`);
    assert.ok(!overlaps(fuelRect, powerScaleRect), `${c.name}: топливо не перекрывает шкалу силы`);
    // С активными бустерами все случаи ставят топливо прямо над пилюлями;
    // на 844×280 safe 44/0/21 используется плотная пластина 22 px с видимой подписью.
    assert.equal(L.fuelAboveGroup, true, `${c.name}: режим «над УГОЛ/СИЛА»`);
    assertClose(fuelRect.left, pillsRect.left, 1e-6, `${c.name}: левый край по пилюлям`);
    assert.ok(
      fuelRect.bottom <= powerScaleRect.top - 2 + 1e-6 &&
        fuelRect.bottom >= powerScaleRect.top - 4 - 1e-6,
      `${c.name}: зазор 2–4 px над шкалой силы (${(powerScaleRect.top - fuelRect.bottom).toFixed(2)})`,
    );
    assert.ok(
      fuelRect.top >= L.boosterRowBottom + 4 - 1e-6,
      `${c.name}: топливо ниже ряда активных бустеров`,
    );
    if (c.name === '844×280 safe 44/0/21') {
      assertClose(L.fuelHeight, 22, 1e-6, `${c.name}: плотная пластина 22 px`);
      assert.equal(L.fuelCompact, false, `${c.name}: подпись видна`);
      assert.equal(L.fuelIconSize, 14, `${c.name}: иконка 14 px`);
    }
    for (const [name, sx, sy] of [
      ['левый', L.leftStickX, L.leftStickY],
      ['правый', L.rightStickX, L.rightStickY],
    ]) {
      assert.ok(
        !rectIntersectsCircle(
          sx,
          sy,
          L.stickHitRadius,
          fuelRect.left,
          fuelRect.top,
          fuelRect.right,
          fuelRect.bottom,
        ),
        `${c.name}: топливо не в зоне ${name} стика`,
      );
    }
    assert.ok(!overlaps(fuelRect, groupRect), `${c.name}: топливо не перекрывает группу ОГОНЬ`);
    const strikeRect = {
      left: L.strikePanelX - L.strikePanelWidth / 2,
      right: L.strikePanelX + L.strikePanelWidth / 2,
      top: L.strikePanelY - L.strikePanelHeight / 2,
      bottom: L.strikePanelY + L.strikePanelHeight / 2,
    };
    assert.ok(!overlaps(fuelRect, strikeRect), `${c.name}: топливо не перекрывает панель удара`);
  }
});

test('HUD: сенсорное топливо над УГОЛ/СИЛА — выравнивание, зазор 2–4 px, толщина шкалы 18–22 и плотная пластина с бустерами', () => {
  const cases = [
    {
      name: '844×390 safe 44/44/21',
      w: 844,
      h: 390,
      safe: { left: 44, right: 44, bottom: 21 },
      compact: false,
    },
    {
      name: '844×280 safe 0',
      w: 844,
      h: 280,
      safe: {},
      compact: false,
    },
    {
      name: '844×280 safe 44/0/21',
      w: 844,
      h: 280,
      safe: { left: 44, right: 0, bottom: 21 },
      compact: false,
    },
    {
      name: '640×360',
      w: 640,
      h: 360,
      safe: {},
      compact: true,
    },
    {
      name: '568×320',
      w: 568,
      h: 320,
      safe: {},
      compact: true,
    },
    {
      name: 'Портрет планшета 900×1200',
      w: 900,
      h: 1200,
      safe: {},
      compact: false,
    },
  ];
  for (const c of cases) {
    for (const boosterCount of [0, 2]) {
      const label = `${c.name}, бустеров ${boosterCount}`;
      const safe = normalizeSafeArea(c.safe);
      const L = computeHudLayout({
        cssWidth: c.w,
        cssHeight: c.h,
        safe,
        touch: true,
        weaponRows: 3,
        boosterCount,
      });
      const pillsLeft = L.anglePillX - L.aimPillWidth / 2;
      const pillsRight = L.powerPillX + L.aimPillWidth / 2;
      const powerScaleTopEdge =
        L.powerScaleY - L.powerScaleHeight / 2 - L.powerScaleTickOverhang;
      const strikeLeftEdge = L.strikePanelX - L.strikePanelWidth / 2;
      const upperLeftHudBottom = Math.max(
        L.hpBarY + L.hpBarHeight,
        L.hpLabelY + L.hpLabelSize * 1.4,
        L.utilityY + L.utilitySize * 1.4,
      );
      const fuel = {
        left: L.fuelPillX - L.fuelPillWidth / 2,
        right: L.fuelPillX + L.fuelPillWidth / 2,
        top: L.fuelY - L.fuelHeight / 2,
        bottom: L.fuelY + L.fuelHeight / 2,
      };
      const dense = c.name === '844×280 safe 44/0/21' && boosterCount > 0;
      assert.ok(L.fuelLeftZone && !L.fuelBelowStrike, `${label}: топливо в левой зоне`);
      assert.equal(L.fuelAboveGroup, true, `${label}: топливо над УГОЛ/СИЛА`);
      assert.equal(L.fuelCompact, c.compact, `${label}: компактный режим как ожидается`);
      assertClose(L.fuelHeight, dense ? 22 : 32, 1e-6, `${label}: высота пластины`);
      assert.equal(L.fuelIconSize, dense ? 14 : 19, `${label}: размер иконки топлива`);
      assert.ok(
        L.fuelBarHeight >= 18 - 1e-6 && L.fuelBarHeight <= 22 + 1e-6,
        `${label}: толщина шкалы 18–22 (${L.fuelBarHeight})`,
      );
      assert.ok(
        L.fuelHeight >= L.fuelBarHeight + 2,
        `${label}: толстая шкала помещается в панель`,
      );
      assert.ok(
        L.fuelBarY - L.fuelBarHeight / 2 >= fuel.top - 0.5 &&
          L.fuelBarY + L.fuelBarHeight / 2 <= fuel.bottom + 0.5,
        `${label}: шкала внутри панели`,
      );
      // Подпись и число не пересекаются и не наезжают на иконку.
      const labelRect = {
        left: L.fuelLabelX,
        right: L.fuelLabelX + L.fuelLabelSize * FUEL_TEXT_METRICS.labelWidthRatio,
      };
      const valueRect = {
        left: L.fuelValueX - L.fuelValueSize * FUEL_TEXT_METRICS.valueWidthRatio,
        right: L.fuelValueX,
      };
      const tileRight = L.fuelIconTileX + L.fuelIconTileSize / 2;
      assert.ok(valueRect.left >= tileRight + 3 - 1e-6, `${label}: число правее иконки`);
      if (!L.fuelCompact) {
        const gap = valueRect.left - labelRect.right;
        assert.ok(
          gap >= FUEL_TEXT_METRICS.touchLabelValueGap - 1e-6,
          `${label}: зазор подписи и числа ${gap.toFixed(2)}`,
        );
      }
      assert.ok(L.fuelBarX >= valueRect.right - 1e-6, `${label}: шкала правее числа`);

      assertClose(fuel.left, pillsLeft, 1e-6, `${label}: левый край выровнен с пилюлями`);
      assert.ok(
        fuel.bottom <= powerScaleTopEdge - 2 + 1e-6 &&
          fuel.bottom >= powerScaleTopEdge - 4 - 1e-6,
        `${label}: нижний край в 2–4 px над шкалой силы (${(powerScaleTopEdge - fuel.bottom).toFixed(2)})`,
      );
      const upperBound = boosterCount > 0 ? L.boosterRowBottom : upperLeftHudBottom;
      assert.ok(
        fuel.top >= upperBound + 4 - 1e-6,
        `${label}: верхний край ниже препятствия с зазором ≥4 px`,
      );
      if (boosterCount === 0) {
        assert.ok(
          fuel.top >= upperLeftHudBottom + 4 - 1e-6,
          `${label}: не перекрывает верхний левый HUD`,
        );
      }
      const strikeRect = {
        left: L.strikePanelX - L.strikePanelWidth / 2,
        right: L.strikePanelX + L.strikePanelWidth / 2,
        top: L.strikePanelY - L.strikePanelHeight / 2,
        bottom: L.strikePanelY + L.strikePanelHeight / 2,
      };
      const overlapsFuelStrike =
        fuel.left < strikeRect.right - 0.5 &&
        fuel.right > strikeRect.left + 0.5 &&
        fuel.top < strikeRect.bottom - 0.5 &&
        fuel.bottom > strikeRect.top + 0.5;
      assert.ok(!overlapsFuelStrike, `${label}: топливо не пересекает панель удара`);
      assert.ok(fuel.right <= strikeLeftEdge - 4 + 1e-6, `${label}: правый край левее панели удара`);
      // Не пересекает сами пилюли и шкалу силы.
      const pillsTop = L.aimPillY - L.aimPillHeight / 2;
      const scaleBottom =
        L.powerScaleY + L.powerScaleHeight / 2 + L.powerScaleTickOverhang;
      assert.ok(fuel.bottom <= powerScaleTopEdge && fuel.top < pillsTop, `${label}: над пилюлями`);
      assert.ok(scaleBottom > powerScaleTopEdge, `${label}: шкала под топливом`);
      // Пилюли не заходят в хит-зону левого стика и остаются над базой стика.
      const pillsBottom = L.aimPillY + L.aimPillHeight / 2;
      const stickBaseTop = L.leftStickY - L.stickBaseRadius;
      assert.ok(pillsBottom <= stickBaseTop + 0.5, `${label}: пилюли выше базы стика`);
      assert.ok(
        !rectIntersectsCircle(
          L.leftStickX,
          L.leftStickY,
          L.stickHitRadius,
          pillsLeft,
          pillsTop,
          pillsRight,
          pillsBottom,
        ),
        `${label}: пилюли не в зоне левого стика`,
      );
    }
  }

  // 844×280 safe 44/0/21: без бустеров — обычная пластина 32 px, с бустерами — плотная 22 px,
  // но всё равно слева над УГОЛ/СИЛА и с видимой подписью; без boosterCount резерв сохраняется.
  const safe = normalizeSafeArea({ left: 44, right: 0, bottom: 21 });
  const noBoosters = computeHudLayout({
    cssWidth: 844,
    cssHeight: 280,
    safe,
    touch: true,
    weaponRows: 3,
    boosterCount: 0,
  });
  const activeBoosters = computeHudLayout({
    cssWidth: 844,
    cssHeight: 280,
    safe,
    touch: true,
    weaponRows: 3,
    boosterCount: 2,
  });
  const conservative = computeHudLayout({
    cssWidth: 844,
    cssHeight: 280,
    safe,
    touch: true,
    weaponRows: 3,
  });
  assert.ok(noBoosters.fuelAboveGroup, 'без бустеров — над УГОЛ/СИЛА');
  assert.equal(noBoosters.fuelCompact, false, 'без бустеров подпись помещается');
  assertClose(noBoosters.fuelHeight, 32, 1e-6, 'без бустеров обычная высота 32');
  assert.ok(
    noBoosters.fuelY - noBoosters.fuelHeight / 2 < noBoosters.boosterRowBottom,
    'без бустеров топливо выше резервной полосы',
  );
  assert.ok(
    noBoosters.fuelY - noBoosters.fuelHeight / 2 >=
      Math.max(
        noBoosters.hpBarY + noBoosters.hpBarHeight,
        noBoosters.hpLabelY + noBoosters.hpLabelSize * 1.4,
        noBoosters.utilityY + noBoosters.utilitySize * 1.4,
      ) +
        4 -
        1e-6,
    'без бустеров соблюдён зазор до верхнего левого HUD',
  );
  assert.ok(activeBoosters.fuelAboveGroup, 'с бустерами — всё ещё над УГОЛ/СИЛА');
  assert.equal(activeBoosters.fuelCompact, false, 'с бустерами подпись остаётся видимой');
  assertClose(activeBoosters.fuelHeight, 22, 1e-6, 'с бустерами плотная пластина 22 px');
  assert.equal(activeBoosters.fuelIconSize, 14, 'с бустерами иконка 14 px');
  assert.ok(
    activeBoosters.fuelY - activeBoosters.fuelHeight / 2 >=
      activeBoosters.boosterRowBottom + 4 - 1e-6,
    'с бустерами соблюдён зазор ≥4 px под рядом иконок',
  );
  assert.ok(
    activeBoosters.fuelY + activeBoosters.fuelHeight / 2 <=
      activeBoosters.powerScaleY -
        activeBoosters.powerScaleHeight / 2 -
        activeBoosters.powerScaleTickOverhang -
        2 +
        1e-6,
    'с бустерами соблюдён зазор ≥2 px до шкалы силы',
  );
  assert.equal(
    conservative.fuelAboveGroup,
    activeBoosters.fuelAboveGroup,
    'без boosterCount резерв бустеров сохраняется консервативно',
  );
  assertClose(
    conservative.fuelPillX,
    activeBoosters.fuelPillX,
    1e-6,
    'без boosterCount геометрия как с активными бустерами',
  );
  assertClose(
    conservative.fuelPillWidth,
    activeBoosters.fuelPillWidth,
    1e-6,
    'без boosterCount ширина как с активными бустерами',
  );
  assertClose(
    conservative.fuelHeight,
    activeBoosters.fuelHeight,
    1e-6,
    'без boosterCount высота как с активными бустерами',
  );
});

test('HUD: топливо слева над УГОЛ/СИЛА на сенсоре и десктопе; fallback — только аварийный', () => {
  const expected = new Map([
    ['Full HD', { leftZone: true, belowStrike: false, compact: false, above: true }],
    ['HD', { leftZone: true, belowStrike: false, compact: false, above: true }],
    ['HD+ 1366×768', { leftZone: true, belowStrike: false, compact: false, above: true }],
    ['4:3', { leftZone: true, belowStrike: false, compact: false, above: true }],
    ['Портрет планшета', { leftZone: true, belowStrike: false, compact: false, above: true }],
    ['Телефон landscape 844×390 с вырезом', { leftZone: true, belowStrike: false, compact: false, above: true }],
    ['Телефон landscape 844×280', { leftZone: true, belowStrike: false, compact: false, above: true }],
    ['Телефон landscape 844×280 safe 44/0/21', { leftZone: true, belowStrike: false, compact: false, above: true }],
    ['Телефон landscape 640×360', { leftZone: true, belowStrike: false, compact: true, above: true }],
    ['Телефон landscape 568×320', { leftZone: true, belowStrike: false, compact: true, above: true }],
    ['Узкий телефон 667×375', { leftZone: true, belowStrike: false, compact: true, above: true }],
    ['Телефон landscape 800×360', { leftZone: true, belowStrike: false, compact: false, above: true }],
    ['Телефон landscape 932×430 с вырезом', { leftZone: true, belowStrike: false, compact: false, above: true }],
    ['Мини-телефон портрет 360×640', { leftZone: true, belowStrike: false, compact: false, above: true }],
  ]);
  const overlaps = (a, b) =>
    a.left < b.right - 0.5 &&
    a.right > b.left + 0.5 &&
    a.top < b.bottom - 0.5 &&
    a.bottom > b.top + 0.5;
  for (const c of HUD_CASES) {
    const safe = normalizeSafeArea(c.safe);
    const visibleWorldWidth = computeViewportMetrics(c.w, c.h, 1, 0).visibleWorldWidth;
    const tankRightRatio = tankScreenRightRatio(visibleWorldWidth);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe,
      touch: c.touch,
      weaponRows: 3,
      visibleWorldWidth,
      boosterCount: 0,
    });
    const e = expected.get(c.name);
    assert.ok(e, `${c.name}: есть ожидание размещения топлива`);
    assert.equal(L.fuelAboveGroup, e.above, `${c.name}: топливо над УГОЛ/СИЛА`);
    assert.equal(L.fuelLeftZone, e.leftZone, `${c.name}: левая зона топлива`);
    assert.equal(L.fuelBelowStrike, e.belowStrike, `${c.name}: режим «под панелью удара»`);
    assert.equal(L.fuelCompact, e.compact, `${c.name}: компактный режим (без подписи)`);
    const fuelLeft = L.fuelPillX - L.fuelPillWidth / 2;
    const fuelRight = L.fuelPillX + L.fuelPillWidth / 2;
    const fuelTop = L.fuelY - L.fuelHeight / 2;
    const fuelBottom = L.fuelY + L.fuelHeight / 2;
    const fuelRect = { left: fuelLeft, right: fuelRight, top: fuelTop, bottom: fuelBottom };
    const strikeRect = {
      left: L.strikePanelX - L.strikePanelWidth / 2,
      right: L.strikePanelX + L.strikePanelWidth / 2,
      top: L.strikePanelY - L.strikePanelHeight / 2,
      bottom: L.strikePanelY + L.strikePanelHeight / 2,
    };
    const topHudBottom = Math.max(
      L.hpBarY + L.hpBarHeight,
      L.hpLabelY + L.hpLabelSize * 1.4,
      L.utilityY + L.utilitySize * 1.4,
      L.centerPillY + L.centerPillHeight / 2,
      L.windBarY + L.windBarHeight,
      L.timerY + L.timerHeight,
      L.pauseY + L.pauseHeight / 2,
      L.viewButtonY + L.viewButtonHeight / 2,
    );
    const maxFuelWidth = e.leftZone && L.touchControls
      ? 220 + 0.5
      : 280 * L.controlScale + 0.5;
    assert.ok(
      L.fuelPillWidth > 0 && L.fuelPillWidth <= maxFuelWidth,
      `${c.name}: ширина топлива в допустимых пределах`,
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
      `${c.name}: топливо не пересекает левый стик`,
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
      `${c.name}: топливо не пересекает правый стик`,
    );
    const pillsRect = {
      left: L.anglePillX - L.aimPillWidth / 2,
      right: L.powerPillX + L.aimPillWidth / 2,
      top: L.aimPillY - L.aimPillHeight / 2,
      bottom: L.aimPillY + L.aimPillHeight / 2,
    };
    const powerScaleRect = {
      left: L.powerScaleX,
      right: L.powerScaleX + L.powerScaleWidth,
      top: L.powerScaleY - L.powerScaleHeight / 2 - L.powerScaleTickOverhang,
      bottom: L.powerScaleY + L.powerScaleHeight / 2 + L.powerScaleTickOverhang,
    };
    if (e.leftZone) {
      assert.ok(fuelLeft >= safe.left - 0.5, `${c.name}: топливо слева в safe-area`);
      const upperLeftHudBottom = Math.max(
        L.hpBarY + L.hpBarHeight,
        L.hpLabelY + L.hpLabelSize * 1.4,
        L.utilityY + L.utilitySize * 1.4,
      );
      assert.ok(
        fuelTop >= upperLeftHudBottom + 4 - 1e-6,
        `${c.name}: топливо ниже верхнего левого HUD без резерва бустеров`,
      );
      const separatedFromStrike =
        fuelRight <= strikeRect.left - 4 + 1e-6 ||
        fuelBottom <= strikeRect.top - 0.5 ||
        fuelTop >= strikeRect.bottom + 0.5;
      assert.ok(
        separatedFromStrike,
        `${c.name}: топливо разнесено с панелью удара (слева или по вертикали)`,
      );
      assert.ok(!overlaps(fuelRect, pillsRect), `${c.name}: топливо не перекрывает УГОЛ/СИЛУ`);
      assert.ok(!overlaps(fuelRect, powerScaleRect), `${c.name}: топливо не перекрывает шкалу силы`);
      if (e.above) {
        assertClose(
          fuelLeft,
          pillsRect.left,
          1e-6,
          `${c.name}: левый край топлива выровнен с пилюлями`,
        );
        assert.ok(
          fuelBottom <= powerScaleRect.top - 2 + 1e-6 &&
            fuelBottom >= powerScaleRect.top - 4 - 1e-6,
          `${c.name}: зазор 2–4 px над шкалой силы`,
        );
      }
    } else if (e.belowStrike) {
      assert.equal(L.touchControls, true, `${c.name}: узкий портрет — сенсорный fallback`);
      assert.ok(fuelTop >= topHudBottom + 0.5, `${c.name}: топливо ниже верхнего HUD`);
      assert.ok(
        fuelTop >= strikeRect.bottom - 0.5,
        `${c.name}: топливо ниже панели удара`,
      );
    } else {
      assert.equal(L.touchControls, false, `${c.name}: верхняя правая полоса — десктоп`);
      assert.ok(fuelTop >= topHudBottom + 0.5, `${c.name}: топливо ниже верхнего HUD`);
      assert.ok(
        fuelLeft >= c.w * tankRightRatio - 0.5,
        `${c.name}: топливо правее максимальной экранной позиции танка`,
      );
      assert.ok(
        fuelRight <= c.w - safe.right + 0.5 &&
          fuelRight >= c.w - safe.right - 12,
        `${c.name}: топливо прижато к правому safe-краю`,
      );
      assert.ok(fuelTop <= topHudBottom + 12, `${c.name}: топливо в верхней полосе`);
    }
    assert.ok(L.fuelBarWidth > 1, `${c.name}: шкала топлива не исчезает`);
    assert.ok(
      L.fuelBarHeight >= (L.touchControls ? 18 : 12) - 1e-6 &&
        L.fuelBarHeight <= (L.touchControls ? 22 : 16) + 1e-6,
      `${c.name}: толщина шкалы топлива`,
    );
    assert.ok(L.fuelValueSize >= 16, `${c.name}: число топлива читаемо`);
    assert.ok(L.fuelLabelSize >= 12, `${c.name}: подпись топлива читаема`);
    const minFuelIcon = L.touchControls && e.leftZone && L.fuelHeight < 26
      ? 14
      : e.leftZone
        ? 18
        : 22;
    assert.ok(
      L.fuelIconSize >= minFuelIcon,
      `${c.name}: иконка топлива читаема`,
    );
  }
});

test('HUD: подпись «ТОПЛИВО» и число топлива не перекрываются на сенсоре и десктопе', () => {
  const cases = [
    {
      name: '844×390 safe 44/44/21',
      w: 844,
      h: 390,
      touch: true,
      safe: { left: 44, right: 44, bottom: 21 },
      labelVisible: true,
    },
    { name: '844×280 safe 0', w: 844, h: 280, touch: true, safe: {}, labelVisible: true },
    {
      name: '844×280 safe 44/0/21',
      w: 844,
      h: 280,
      touch: true,
      safe: { left: 44, right: 0, bottom: 21 },
      boosterCount: 0,
      labelVisible: true,
    },
    {
      name: '844×280 safe 44/0/21 + активные бустеры',
      w: 844,
      h: 280,
      touch: true,
      safe: { left: 44, right: 0, bottom: 21 },
      boosterCount: 2,
      labelVisible: true,
    },
    { name: '640×360', w: 640, h: 360, touch: true, safe: {}, labelVisible: false },
    { name: '568×320', w: 568, h: 320, touch: true, safe: {}, labelVisible: false },
    {
      name: '360×640 портрет',
      w: 360,
      h: 640,
      touch: true,
      safe: {},
      labelVisible: true,
    },
    {
      name: '390×844 портрет с вырезом',
      w: 390,
      h: 844,
      touch: true,
      safe: { top: 44, bottom: 34 },
      labelVisible: true,
    },
    { name: '1280×720', w: 1280, h: 720, touch: false, safe: {}, labelVisible: true },
    { name: '1920×1080', w: 1920, h: 1080, touch: false, safe: {}, labelVisible: true },
    { name: '1024×768', w: 1024, h: 768, touch: false, safe: {}, labelVisible: true },
  ];
  // Консервативные коэффициенты не меньше реальных метрик Rubik bold:
  // «ТОПЛИВО» ≈ 5.044em, три цифры ≈ 2.083em (проверено измерением шрифта).
  assert.ok(FUEL_TEXT_METRICS.labelWidthRatio >= 5.044, 'запас ширины подписи ТОПЛИВО');
  assert.ok(FUEL_TEXT_METRICS.valueWidthRatio >= 2.083, 'запас ширины трёхзначного числа');
  for (const c of cases) {
    const safe = normalizeSafeArea(c.safe);
    const metrics = computeViewportMetrics(c.w, c.h, 1, 0);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe,
      touch: c.touch,
      weaponRows: 3,
      visibleWorldWidth: metrics.visibleWorldWidth,
      boosterCount: c.boosterCount ?? 0,
    });
    assert.equal(
      L.fuelCompact,
      !c.labelVisible,
      `${c.name}: подпись ${c.labelVisible ? 'видна' : 'скрыта в компактном режиме'}`,
    );
    const fuelLeft = L.fuelPillX - L.fuelPillWidth / 2;
    const fuelRight = L.fuelPillX + L.fuelPillWidth / 2;
    const labelRect = {
      left: L.fuelLabelX,
      right: L.fuelLabelX + L.fuelLabelSize * FUEL_TEXT_METRICS.labelWidthRatio,
      top: L.fuelLabelY - L.fuelLabelSize * 0.65,
      bottom: L.fuelLabelY + L.fuelLabelSize * 0.65,
    };
    const valueRect = {
      left: L.fuelValueX - L.fuelValueSize * FUEL_TEXT_METRICS.valueWidthRatio,
      right: L.fuelValueX,
      top: L.fuelValueY - L.fuelValueSize * 0.65,
      bottom: L.fuelValueY + L.fuelValueSize * 0.65,
    };
    const tileRight = L.fuelIconTileX + L.fuelIconTileSize / 2;
    assert.ok(
      valueRect.left >= tileRight + 3 - 1e-6,
      `${c.name}: число не наезжает на иконку топлива`,
    );
    assert.ok(
      valueRect.right <= fuelRight - L.fuelBarMarginX + 0.5,
      `${c.name}: число внутри панели топлива`,
    );
    if (L.fuelCompact) {
      // Подпись скрыта — пересечения с числом невозможно; в сенсорной левой панели
      // число и шкала разнесены по горизонтали.
      assert.ok(L.fuelLeftZone, `${c.name}: компактная подпись только в левой панели`);
      if (L.touchControls) {
        assert.ok(
          L.fuelBarX >= valueRect.right - 1e-6,
          `${c.name}: шкала правее числа`,
        );
      }
    } else {
      const minGap = c.touch
        ? FUEL_TEXT_METRICS.touchLabelValueGap
        : FUEL_TEXT_METRICS.desktopLabelValueGap;
      const gap = valueRect.left - labelRect.right;
      assert.ok(
        gap >= minGap - 1e-6,
        `${c.name}: зазор подписи и числа ${gap.toFixed(2)} < ${minGap}`,
      );
      assert.ok(
        labelRect.left >= fuelLeft + L.fuelBarMarginX - 0.5 &&
          labelRect.left < valueRect.left &&
          labelRect.right <= valueRect.left - minGap + 1e-6 &&
          valueRect.right <= fuelRight - L.fuelBarMarginX + 0.5,
        `${c.name}: прямоугольники подписи и числа не пересекаются`,
      );
      if (L.touchControls && L.fuelLeftZone) {
        assert.ok(
          L.fuelBarX >= valueRect.right - 1e-6,
          `${c.name}: шкала правее блока подписи и числа`,
        );
      }
    }
  }
});

test('HUD: десктопное топливо слева над пилюлями на широких окнах; dynamic tank ratio и fallback', () => {
  assertClose(
    tankScreenRightRatio(1280),
    (MOVEMENT.maxX + 72 - (WORLD_WIDTH - CAMERA_VIEW.width)) / CAMERA_VIEW.width,
    1e-9,
    '1280: прежняя граница 0.8453',
  );
  assert.ok(
    tankScreenRightRatio(1500) > tankScreenRightRatio(1280) + 0.02,
    '1500: граница танка сдвигается правее',
  );
  const legacy = computeHudLayout({
    cssWidth: 1280,
    cssHeight: 720,
    safe: {},
    touch: false,
    weaponRows: 3,
  });
  const explicit = computeHudLayout({
    cssWidth: 1280,
    cssHeight: 720,
    safe: {},
    touch: false,
    weaponRows: 3,
    visibleWorldWidth: 1280,
  });
  assert.equal(legacy.fuelPillX, explicit.fuelPillX, 'параметр visibleWorldWidth обратно совместим');
  assert.equal(legacy.fuelPillWidth, explicit.fuelPillWidth);
  for (const c of [
    { name: '844×280 non-touch', w: 844, h: 280, touch: false, safe: {} },
    { name: '2520×1080 21:9 non-touch', w: 2520, h: 1080, touch: false, safe: {} },
  ]) {
    const metrics = computeViewportMetrics(c.w, c.h, 1, 0);
    assert.ok(metrics.visibleWorldWidth > CAMERA_VIEW.width, `${c.name}: базовое окно шире 1280`);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe: normalizeSafeArea(c.safe),
      touch: c.touch,
      weaponRows: 3,
      visibleWorldWidth: metrics.visibleWorldWidth,
    });
    assert.equal(L.fuelLeftZone, true, `${c.name}: топливо в левой зоне над пилюлями`);
    assert.equal(L.fuelAboveGroup, true, `${c.name}: топливо над УГОЛ/СИЛА`);
    assert.equal(L.fuelBelowStrike, false, `${c.name}: не аварийный fallback`);
    const fuelLeft = L.fuelPillX - L.fuelPillWidth / 2;
    const pillsLeft = L.anglePillX - L.aimPillWidth / 2;
    const pillsGroupWidth =
      L.powerPillX + L.aimPillWidth / 2 - pillsLeft;
    assertClose(fuelLeft, pillsLeft, 1e-6, `${c.name}: левый край по пилюлям`);
    assert.ok(
      L.fuelPillWidth <= pillsGroupWidth * 1.25 + 0.5,
      `${c.name}: ширина соразмерна блоку пилюль (${L.fuelPillWidth.toFixed(1)} <= ${(pillsGroupWidth * 1.25).toFixed(1)})`,
    );
    const fuelBottom = L.fuelY + L.fuelHeight / 2;
    const powerScaleTopEdge =
      L.powerScaleY - L.powerScaleHeight / 2 - L.powerScaleTickOverhang;
    assert.ok(
      fuelBottom <= powerScaleTopEdge - 2 + 1e-6 &&
        fuelBottom >= powerScaleTopEdge - 4 - 1e-6,
      `${c.name}: зазор 2–4 px над шкалой силы`,
    );
  }
  // Аварийный fallback для очень низкого немобильного окна: топливо не исчезает и не лезет на HUD.
  const emergency = computeHudLayout({
    cssWidth: 480,
    cssHeight: 280,
    safe: {},
    touch: false,
    weaponRows: 3,
    boosterCount: 0,
  });
  assert.equal(emergency.fuelLeftZone, false, '480×280 non-touch: аварийный fallback');
  assert.equal(emergency.fuelAboveGroup, false, '480×280 non-touch: не над пилюлями');
  assert.equal(emergency.fuelBelowStrike, true, '480×280 non-touch: fallback под панелью удара');
  assert.ok(
    emergency.fuelY - emergency.fuelHeight / 2 >=
      emergency.strikePanelY + emergency.strikePanelHeight / 2,
    '480×280 non-touch: топливо ниже панели удара',
  );
});

test('HUD: десктопное топливо слева над УГОЛ/СИЛА — двухрядная геометрия, соразмерная ширина и читаемость', () => {
  const cases = [
    { name: 'HD 1280×720', w: 1280, h: 720, boosterCount: 0, compact: false },
    { name: 'HD 1280×720 + 2 бустера', w: 1280, h: 720, boosterCount: 2, compact: false },
    { name: 'HD+ 1366×768', w: 1366, h: 768, boosterCount: 0, compact: false },
    { name: 'Full HD 1920×1080', w: 1920, h: 1080, boosterCount: 0, compact: false },
    { name: '4:3 1024×768', w: 1024, h: 768, boosterCount: 0, compact: false },
    { name: '2520×1080 21:9', w: 2520, h: 1080, boosterCount: 0, compact: false },
    { name: '844×280 non-touch', w: 844, h: 280, boosterCount: 0, compact: true },
  ];
  for (const c of cases) {
    const safe = normalizeSafeArea({});
    const metrics = computeViewportMetrics(c.w, c.h, 1, 0);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe,
      touch: false,
      weaponRows: 3,
      visibleWorldWidth: metrics.visibleWorldWidth,
      boosterCount: c.boosterCount,
    });
    const fuel = {
      left: L.fuelPillX - L.fuelPillWidth / 2,
      right: L.fuelPillX + L.fuelPillWidth / 2,
      top: L.fuelY - L.fuelHeight / 2,
      bottom: L.fuelY + L.fuelHeight / 2,
    };
    const pills = {
      left: L.anglePillX - L.aimPillWidth / 2,
      right: L.powerPillX + L.aimPillWidth / 2,
      top: L.aimPillY - L.aimPillHeight / 2,
      bottom: L.aimPillY + L.aimPillHeight / 2,
    };
    const pillsGroupWidth = pills.right - pills.left;
    const powerScaleTop =
      L.powerScaleY - L.powerScaleHeight / 2 - L.powerScaleTickOverhang;
    const strike = {
      left: L.strikePanelX - L.strikePanelWidth / 2,
      right: L.strikePanelX + L.strikePanelWidth / 2,
      top: L.strikePanelY - L.strikePanelHeight / 2,
      bottom: L.strikePanelY + L.strikePanelHeight / 2,
    };
    const label = c.name;
    assert.ok(L.fuelLeftZone && L.fuelAboveGroup && !L.fuelBelowStrike, `${label}: топливо слева над пилюлями`);
    assert.ok(!L.chromeIconButtons, `${label}: десктопные текстовые кнопки`);
    assertClose(fuel.left, pills.left, 1e-6, `${label}: левый край по пилюлям`);
    assert.ok(
      fuel.bottom <= powerScaleTop - 2 + 1e-6 &&
        fuel.bottom >= powerScaleTop - 4 - 1e-6,
      `${label}: зазор 2–4 px над шкалой силы (${(powerScaleTop - fuel.bottom).toFixed(2)})`,
    );
    assert.ok(
      L.fuelPillWidth <= pillsGroupWidth * 1.25 + 0.5,
      `${label}: ширина соразмерна пилюлям (${L.fuelPillWidth.toFixed(1)} <= ${(pillsGroupWidth * 1.25).toFixed(1)})`,
    );
    assert.ok(
      L.fuelPillWidth >= pillsGroupWidth * 0.9,
      `${label}: панель не уже блока пилюль`,
    );
    assert.equal(L.fuelCompact, c.compact, `${label}: компактный режим`);
    const upperBound = c.boosterCount > 0
      ? L.boosterRowBottom
      : Math.max(
          L.hpBarY + L.hpBarHeight,
          L.hpLabelY + L.hpLabelSize * 1.4,
          L.utilityY + L.utilitySize * 1.4,
        );
    assert.ok(fuel.top >= upperBound + 4 - 1e-6, `${label}: топливо ниже бустеров/верхнего HUD`);
    assert.ok(!(fuel.left < strike.right - 0.5 && fuel.right > strike.left + 0.5 &&
      fuel.top < strike.bottom - 0.5 && fuel.bottom > strike.top + 0.5), `${label}: не пересекает панель удара`);
    // Двухрядная геометрия: подпись/число в верхней строке, шкала снизу.
    assert.ok(L.fuelLabelY < L.fuelY, `${label}: подпись выше центра`);
    assert.ok(L.fuelValueY < L.fuelY, `${label}: число выше центра`);
    assert.ok(L.fuelBarY > L.fuelY, `${label}: шкала ниже текста`);
    assert.ok(
      L.fuelBarX >= fuel.left + L.fuelBarMarginX - 0.5 &&
        L.fuelBarX + L.fuelBarWidth <= fuel.right - L.fuelBarMarginX + 0.5,
      `${label}: шкала внутри панели`,
    );
    assert.ok(
      L.fuelBarY - L.fuelBarHeight / 2 >= fuel.top - 0.5 &&
        L.fuelBarY + L.fuelBarHeight / 2 <= fuel.bottom + 0.5,
      `${label}: шкала по высоте внутри панели`,
    );
    const tileRight = L.fuelIconTileX + L.fuelIconTileSize / 2;
    assert.ok(L.fuelValueX - L.fuelValueSize * FUEL_TEXT_METRICS.valueWidthRatio >= tileRight + 3 - 1e-6, `${label}: число правее иконки`);
    assert.ok(L.fuelValueX <= fuel.right - L.fuelBarMarginX + 0.5, `${label}: число внутри панели`);
    if (!L.fuelCompact) {
      const labelRight = L.fuelLabelX + L.fuelLabelSize * FUEL_TEXT_METRICS.labelWidthRatio;
      const valueLeft = L.fuelValueX - L.fuelValueSize * FUEL_TEXT_METRICS.valueWidthRatio;
      assert.ok(labelRight + FUEL_TEXT_METRICS.desktopLabelValueGap <= valueLeft + 1e-6, `${label}: подпись и число разнесены`);
    }
    // Крупные десктопные кнопки не конфликтуют с топливом и HUD.
    const pause = {
      left: L.pauseX - L.pauseWidth / 2,
      right: L.pauseX + L.pauseWidth / 2,
      top: L.pauseY - L.pauseHeight / 2,
      bottom: L.pauseY + L.pauseHeight / 2,
    };
    const view = {
      left: L.viewButtonX - L.viewButtonWidth / 2,
      right: L.viewButtonX + L.viewButtonWidth / 2,
      top: L.viewButtonY - L.viewButtonHeight / 2,
      bottom: L.viewButtonY + L.viewButtonHeight / 2,
    };
    for (const [name, r] of [['пауза', pause], ['обзор', view]]) {
      assert.ok(!(r.left < fuel.right && r.right > fuel.left && r.top < fuel.bottom && r.bottom > fuel.top), `${label}: ${name} не пересекает топливо`);
      assert.ok(r.right <= c.w - safe.right + 0.5 && r.top >= safe.top - 0.5 && r.bottom <= c.h - safe.bottom + 0.5, `${label}: ${name} в safe-area`);
    }
  }
});

test('HUD: портреты — топливо слева над УГОЛ/СИЛА, не пересекает панель удара/стики/группу', () => {
  const cases = [
    { name: '360×640', w: 360, h: 640, safe: {} },
    { name: '375×667', w: 375, h: 667, safe: {} },
    { name: '390×844 safe 44/34', w: 390, h: 844, safe: { top: 44, bottom: 34 } },
    { name: '768×1024 планшет', w: 768, h: 1024, safe: {} },
    { name: '900×1200 планшет', w: 900, h: 1200, safe: {} },
  ];
  for (const c of cases) {
    for (const boosterCount of [0, 2]) {
      const label = `${c.name}, бустеров ${boosterCount}`;
      const safe = normalizeSafeArea(c.safe);
      const metrics = computeViewportMetrics(c.w, c.h, 1, 0);
      const L = computeHudLayout({
        cssWidth: c.w,
        cssHeight: c.h,
        safe,
        touch: true,
        weaponRows: 3,
        visibleWorldWidth: metrics.visibleWorldWidth,
        boosterCount,
      });
      const fuel = {
        left: L.fuelPillX - L.fuelPillWidth / 2,
        right: L.fuelPillX + L.fuelPillWidth / 2,
        top: L.fuelY - L.fuelHeight / 2,
        bottom: L.fuelY + L.fuelHeight / 2,
      };
      const pills = {
        left: L.anglePillX - L.aimPillWidth / 2,
        right: L.powerPillX + L.aimPillWidth / 2,
        top: L.aimPillY - L.aimPillHeight / 2,
        bottom: L.aimPillY + L.aimPillHeight / 2,
      };
      const powerScaleTop =
        L.powerScaleY - L.powerScaleHeight / 2 - L.powerScaleTickOverhang;
      const strike = {
        left: L.strikePanelX - L.strikePanelWidth / 2,
        right: L.strikePanelX + L.strikePanelWidth / 2,
        top: L.strikePanelY - L.strikePanelHeight / 2,
        bottom: L.strikePanelY + L.strikePanelHeight / 2,
      };
      const overlaps = (a, b) =>
        a.left < b.right - 0.5 &&
        a.right > b.left + 0.5 &&
        a.top < b.bottom - 0.5 &&
        a.bottom > b.top + 0.5;
      const group = {
        left: Math.min(L.weaponToggleX - L.weaponToggleWidth / 2, L.fireX - L.fireWidth / 2),
        right: Math.max(L.weaponToggleX + L.weaponToggleWidth / 2, L.fireX + L.fireWidth / 2),
        top: Math.min(L.weaponToggleY - L.weaponToggleHeight / 2, L.fireY - L.fireHeight / 2),
        bottom: Math.max(L.weaponToggleY + L.weaponToggleHeight / 2, L.fireY + L.fireHeight / 2),
      };
      assert.ok(L.fuelLeftZone && L.fuelAboveGroup && !L.fuelBelowStrike, `${label}: топливо слева над пилюлями`);
      assertClose(fuel.left, pills.left, 1e-6, `${label}: левый край по пилюлям`);
      assert.equal(L.fuelCompact, false, `${label}: подпись ТОПЛИВО видна`);
      assert.ok(
        fuel.bottom <= powerScaleTop - 2 + 1e-6 &&
          fuel.bottom >= powerScaleTop - 4 - 1e-6,
        `${label}: зазор 2–4 px над шкалой силы`,
      );
      assert.ok(fuel.bottom <= pills.top - 0.5, `${label}: нижний край выше пилюль`);
      const upperBound = boosterCount > 0
        ? L.boosterRowBottom
        : Math.max(
            L.hpBarY + L.hpBarHeight,
            L.hpLabelY + L.hpLabelSize * 1.4,
            L.utilityY + L.utilitySize * 1.4,
          );
      assert.ok(fuel.top >= upperBound + 4 - 1e-6, `${label}: ниже бустеров/верхнего HUD`);
      assert.ok(
        fuel.left >= safe.left - 0.5 &&
          fuel.right <= c.w - safe.right + 0.5 &&
          fuel.top >= safe.top - 0.5 &&
          fuel.bottom <= c.h - safe.bottom + 0.5,
        `${label}: топливо в safe-area`,
      );
      assert.ok(!overlaps(fuel, strike), `${label}: не пересекает панель удара`);
      assert.ok(!overlaps(fuel, pills), `${label}: не пересекает пилюли`);
      assert.ok(!overlaps(fuel, group), `${label}: не пересекает группу ОГОНЬ`);
      assert.ok(
        !rectIntersectsCircle(
          L.leftStickX,
          L.leftStickY,
          L.stickHitRadius,
          fuel.left,
          fuel.top,
          fuel.right,
          fuel.bottom,
        ),
        `${label}: не в хит-зоне левого стика`,
      );
      assert.ok(
        !rectIntersectsCircle(
          L.rightStickX,
          L.rightStickY,
          L.stickHitRadius,
          fuel.left,
          fuel.top,
          fuel.right,
          fuel.bottom,
        ),
        `${label}: не в хит-зоне правого стика`,
      );
    }
  }
});

test('HUD: итоговые размеры и позиции кнопок паузы/обзора (touch и desktop), safe-area и без пересечений', () => {
  const overlaps = (a, b) =>
    a.left < b.right - 0.5 &&
    a.right > b.left + 0.5 &&
    a.top < b.bottom - 0.5 &&
    a.bottom > b.top + 0.5;
  const touchCases = [
    { name: '844×390 safe 44/44/21', w: 844, h: 390, safe: { left: 44, right: 44, bottom: 21 }, side: 53 },
    { name: '844×280 safe 44/0/21', w: 844, h: 280, safe: { left: 44, right: 0, bottom: 21 }, side: 50 },
    { name: '844×280 safe 0', w: 844, h: 280, safe: {}, side: 50 },
    { name: '568×320 safe 0', w: 568, h: 320, safe: {}, side: 51 },
    { name: '640×360 safe 0', w: 640, h: 360, safe: {}, side: 52 },
    { name: '1024×768 планшет', w: 1024, h: 768, safe: {}, side: 59 },
    { name: '1180×820 планшет', w: 1180, h: 820, safe: {}, side: 61 },
    { name: '768×1024 портрет', w: 768, h: 1024, safe: {}, side: 55 },
    { name: '900×1200 портрет', w: 900, h: 1200, safe: {}, side: 57 },
    { name: '360×640 портрет', w: 360, h: 640, safe: {}, side: 49 },
    { name: '390×844 портрет', w: 390, h: 844, safe: { top: 44, bottom: 34 }, side: 50 },
  ];
  for (const c of touchCases) {
    const safe = normalizeSafeArea(c.safe);
    const metrics = computeViewportMetrics(c.w, c.h, 1, 0);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe,
      touch: true,
      weaponRows: 3,
      visibleWorldWidth: metrics.visibleWorldWidth,
      boosterCount: 2,
    });
    const pause = {
      left: L.pauseX - L.pauseWidth / 2,
      right: L.pauseX + L.pauseWidth / 2,
      top: L.pauseY - L.pauseHeight / 2,
      bottom: L.pauseY + L.pauseHeight / 2,
    };
    const view = {
      left: L.viewButtonX - L.viewButtonWidth / 2,
      right: L.viewButtonX + L.viewButtonWidth / 2,
      top: L.viewButtonY - L.viewButtonHeight / 2,
      bottom: L.viewButtonY + L.viewButtonHeight / 2,
    };
    assertClose(L.pauseWidth, c.side, 1e-6, `${c.name}: pause side=${c.side}`);
    assertClose(L.pauseHeight, c.side, 1e-6, `${c.name}: pause height=${c.side}`);
    assertClose(L.viewButtonWidth, c.side, 1e-6, `${c.name}: view side=${c.side}`);
    assertClose(L.viewButtonHeight, c.side, 1e-6, `${c.name}: view height=${c.side}`);
    assertClose(L.pauseY, L.viewButtonY, 1e-6, `${c.name}: кнопки в ряд`);
    assert.ok(view.left >= pause.right + 5.5, `${c.name}: зазор 6 px между кнопками`);
    assertClose(view.right, L.hpRightX + L.hpBarWidth, 0.5, `${c.name}: правый край = HP врага`);
    assert.ok(
      pause.left >= safe.left - 0.5 &&
        view.right <= c.w - safe.right + 0.5 &&
        pause.top >= safe.top - 0.5 &&
        pause.bottom <= c.h - safe.bottom + 0.5,
      `${c.name}: пара в safe-area`,
    );
    assert.ok(pause.top >= L.timerY + L.timerHeight - 0.5, `${c.name}: пара под таймером`);
    assert.ok(L.pauseRadius >= 10 - 1e-6 && L.pauseRadius <= 14 + 1e-6, `${c.name}: радиус 10–14`);
    const enemyHp = { left: L.hpRightX, right: L.hpRightX + L.hpBarWidth, top: L.hpBarY, bottom: L.hpBarY + L.hpBarHeight };
    const timer = { left: L.timerX, right: L.timerX + L.timerWidth, top: L.timerY, bottom: L.timerY + L.timerHeight };
    const wind = {
      left: L.windCenterX - L.windBarWidth / 2,
      right: L.windCenterX + L.windBarWidth / 2,
      top: L.windBarY,
      bottom: L.windBarY + L.windBarHeight,
    };
    const fuel = {
      left: L.fuelPillX - L.fuelPillWidth / 2,
      right: L.fuelPillX + L.fuelPillWidth / 2,
      top: L.fuelY - L.fuelHeight / 2,
      bottom: L.fuelY + L.fuelHeight / 2,
    };
    const strike = {
      left: L.strikePanelX - L.strikePanelWidth / 2,
      right: L.strikePanelX + L.strikePanelWidth / 2,
      top: L.strikePanelY - L.strikePanelHeight / 2,
      bottom: L.strikePanelY + L.strikePanelHeight / 2,
    };
    const group = {
      left: Math.min(L.weaponToggleX - L.weaponToggleWidth / 2, L.fireX - L.fireWidth / 2),
      right: Math.max(L.weaponToggleX + L.weaponToggleWidth / 2, L.fireX + L.fireWidth / 2),
      top: Math.min(L.weaponToggleY - L.weaponToggleHeight / 2, L.fireY - L.fireHeight / 2),
      bottom: Math.max(L.weaponToggleY + L.weaponToggleHeight / 2, L.fireY + L.fireHeight / 2),
    };
    for (const [name, r] of [['пауза', pause], ['обзор', view]]) {
      for (const [otherName, o] of [
        ['HP врага', enemyHp],
        ['таймер', timer],
        ['ветер', wind],
        ['топливо', fuel],
        ['панель удара', strike],
        ['группа ОГОНЬ', group],
      ]) {
        assert.ok(!overlaps(r, o), `${c.name}: ${name} не пересекает ${otherName}`);
      }
    }
    assert.ok(!overlaps(pause, view), `${c.name}: пауза и обзор не пересекаются`);
    // На 844×280 safe-bottom 21 панель удара и группа ОГОНЬ не пересекаются.
    if (c.name === '844×280 safe 44/0/21') {
      assert.ok(!overlaps(strike, group), `${c.name}: панель удара не пересекает группу ОГОНЬ`);
      assert.ok(strike.top >= L.timerY + L.timerHeight + 8 - 0.5, `${c.name}: панель удара под таймером`);
      assert.ok(strike.bottom <= group.top - 0.5, `${c.name}: панель удара выше группы ОГОНЬ`);
    }
  }

  const desktopCases = [
    { name: '1280×720', w: 1280, h: 720, pauseW: 118.125, pauseH: 42.1875, viewW: 118.125, viewH: 39.375, pauseFont: 17, viewFont: 15 },
    { name: '1366×768', w: 1366, h: 768, pauseW: 126, pauseH: 45, viewW: 126, viewH: 42, pauseFont: 18, viewFont: 17 },
    { name: '1920×1080', w: 1920, h: 1080, pauseW: 177.1875, pauseH: 63.28125, viewW: 177.1875, viewH: 59.0625, pauseFont: 25, viewFont: 23 },
    { name: '1024×768', w: 1024, h: 768, pauseW: 112, pauseH: 40, viewW: 112, viewH: 37.3333, pauseFont: 16, viewFont: 15 },
  ];
  for (const c of desktopCases) {
    const metrics = computeViewportMetrics(c.w, c.h, 1, 0);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe: {},
      touch: false,
      weaponRows: 3,
      visibleWorldWidth: metrics.visibleWorldWidth,
      boosterCount: 0,
    });
    assertClose(L.pauseWidth, c.pauseW, 1e-4, `${c.name}: pause width`);
    assertClose(L.pauseHeight, c.pauseH, 1e-4, `${c.name}: pause height`);
    assertClose(L.viewButtonWidth, c.viewW, 1e-4, `${c.name}: view width`);
    assertClose(L.viewButtonHeight, c.viewH, 1e-4, `${c.name}: view height`);
    assert.equal(L.pauseFontSize, c.pauseFont, `${c.name}: pause font`);
    assert.equal(L.viewButtonFontSize, c.viewFont, `${c.name}: view font`);
    const pause = {
      left: L.pauseX - L.pauseWidth / 2,
      right: L.pauseX + L.pauseWidth / 2,
      top: L.pauseY - L.pauseHeight / 2,
      bottom: L.pauseY + L.pauseHeight / 2,
    };
    const view = {
      left: L.viewButtonX - L.viewButtonWidth / 2,
      right: L.viewButtonX + L.viewButtonWidth / 2,
      top: L.viewButtonY - L.viewButtonHeight / 2,
      bottom: L.viewButtonY + L.viewButtonHeight / 2,
    };
    assertClose(pause.right, L.hpRightX + L.hpBarWidth, 0.5, `${c.name}: правый край паузы = HP врага`);
    assertClose(view.right, pause.right, 0.5, `${c.name}: правый край обзора = паузы`);
    assert.ok(view.top >= pause.bottom + 0.5, `${c.name}: обзор под паузой`);
    assert.ok(pause.top >= L.timerY + L.timerHeight + 0.5, `${c.name}: пауза под таймером`);
    assert.ok(pause.left >= 0 && view.right <= c.w + 0.5 && view.bottom <= c.h, `${c.name}: кнопки в экране`);
    const fuel = {
      left: L.fuelPillX - L.fuelPillWidth / 2,
      right: L.fuelPillX + L.fuelPillWidth / 2,
      top: L.fuelY - L.fuelHeight / 2,
      bottom: L.fuelY + L.fuelHeight / 2,
    };
    const strike = {
      left: L.strikePanelX - L.strikePanelWidth / 2,
      right: L.strikePanelX + L.strikePanelWidth / 2,
      top: L.strikePanelY - L.strikePanelHeight / 2,
      bottom: L.strikePanelY + L.strikePanelHeight / 2,
    };
    const group = {
      left: Math.min(L.weaponToggleX - L.weaponToggleWidth / 2, L.fireX - L.fireWidth / 2),
      right: Math.max(L.weaponToggleX + L.weaponToggleWidth / 2, L.fireX + L.fireWidth / 2),
      top: Math.min(L.weaponToggleY - L.weaponToggleHeight / 2, L.fireY - L.fireHeight / 2),
      bottom: Math.max(L.weaponToggleY + L.weaponToggleHeight / 2, L.fireY + L.fireHeight / 2),
    };
    for (const [name, r] of [['пауза', pause], ['обзор', view]]) {
      for (const [otherName, o] of [['топливо', fuel], ['панель удара', strike], ['группа ОГОНЬ', group]]) {
        assert.ok(!overlaps(r, o), `${c.name}: ${name} не пересекает ${otherName}`);
      }
    }
    assert.ok(!overlaps(pause, view), `${c.name}: пауза и обзор не пересекаются`);
    // Кнопки больше прежних на 25%.
    assert.ok(L.pauseWidth > 84 * L.controlScale * 1.24, `${c.name}: пауза крупнее на ~25%`);
    assert.ok(L.pauseHeight > 30 * L.controlScale * 1.24, `${c.name}: высота паузы крупнее на ~25%`);
  }
});
test('HUD: топливо слева над пилюлями (в т.ч. портрет); fallback остаётся выше кромки кислоты', () => {
  for (const c of HUD_CASES) {
    const safe = normalizeSafeArea(c.safe);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe,
      touch: c.touch,
      weaponRows: 3,
    });
    const metrics = computeViewportMetrics(c.w, c.h, 1, TANK.playerX);
    const acidTopCss = (TERRAIN.acidTopY - metrics.worldTop) / metrics.worldUnitsPerCssY;
    const fuelTop = L.fuelY - L.fuelHeight / 2;
    const fuelBottom = L.fuelY + L.fuelHeight / 2;
    if (L.fuelLeftZone) {
      // В левой зоне топливо привязано к пилюлям УГОЛ/СИЛА (в портрете они сами лежат
      // ниже кромки кислоты), поэтому проверяем привязку к пилюлям, а не к кислоте.
      const pillsTop = L.aimPillY - L.aimPillHeight / 2;
      assert.ok(fuelBottom <= pillsTop - 0.5, `${c.name}: топливо выше пилюль`);
      assert.ok(L.fuelAboveGroup, `${c.name}: топливо в левой зоне над пилюлями`);
      assert.ok(
        fuelTop >= safe.top - 0.5 && fuelBottom <= c.h - safe.bottom + 0.5,
        `${c.name}: топливо в пределах safe-area`,
      );
      continue;
    }
    assert.ok(
      fuelBottom <= acidTopCss - 0.5,
      `${c.name}: fallback выше кромки кислоты (${fuelBottom.toFixed(1)} <= ${acidTopCss.toFixed(1)})`,
    );
    assert.ok(acidTopCss - fuelBottom >= 24, `${c.name}: запас fallback до кислоты не меньше 24px`);
  }
  // Аварийный fallback (480×280 non-touch) по-прежнему выше кислоты с запасом ≥24 px.
  const emergency = computeHudLayout({
    cssWidth: 480,
    cssHeight: 280,
    safe: {},
    touch: false,
    weaponRows: 3,
    boosterCount: 0,
  });
  assert.equal(emergency.fuelLeftZone, false, '480×280: fallback');
  const metrics = computeViewportMetrics(480, 280, 1, TANK.playerX);
  const acidTopCss = (TERRAIN.acidTopY - metrics.worldTop) / metrics.worldUnitsPerCssY;
  const fuelBottom = emergency.fuelY + emergency.fuelHeight / 2;
  assert.ok(fuelBottom <= acidTopCss - 24, 'аварийный fallback выше кислоты с запасом');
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

    // Группа не пересекает топливо (на сенсоре и десктопе оно слева над УГОЛ/СИЛА).
    assert.equal(typeof L.fuelAboveGroup, 'boolean', `${c.name}: признак топлива над группой`);
    const fuel = {
      left: L.fuelPillX - L.fuelPillWidth / 2,
      right: L.fuelPillX + L.fuelPillWidth / 2,
      top: L.fuelY - L.fuelHeight / 2,
      bottom: L.fuelY + L.fuelHeight / 2,
    };
    const group = {
      left: groupLeft,
      right: groupRight,
      top: groupTop,
      bottom: groupBottom,
    };
    const overlapsFuel =
      group.left < fuel.right - 0.5 &&
      group.right > fuel.left + 0.5 &&
      group.top < fuel.bottom - 0.5 &&
      group.bottom > fuel.top + 0.5;
    assert.ok(!overlapsFuel, `${c.name}: группа не перекрывает топливо`);
  }
});

test('HUD: панель режима наведения удара под верхним HUD, в safe-area и без пересечений с топливом/группой', () => {
  for (const c of HUD_CASES) {
    const safe = normalizeSafeArea(c.safe);
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe,
      touch: c.touch,
      weaponRows: 3,
    });
    const panel = {
      left: L.strikePanelX - L.strikePanelWidth / 2,
      right: L.strikePanelX + L.strikePanelWidth / 2,
      top: L.strikePanelY - L.strikePanelHeight / 2,
      bottom: L.strikePanelY + L.strikePanelHeight / 2,
    };
    const label = c.name;
    assert.ok(Number.isFinite(panel.left) && Number.isFinite(panel.top), `${label}: панель конечна`);
    assert.ok(panel.left >= safe.left - 0.5, `${label}: панель слева в safe-area`);
    assert.ok(panel.right <= c.w - safe.right + 0.5, `${label}: панель справа в safe-area`);
    assert.ok(panel.top >= safe.top - 0.5, `${label}: панель сверху в safe-area`);
    assert.ok(panel.bottom <= c.h - safe.bottom + 0.5, `${label}: панель снизу в safe-area`);

    const topHudBottom = Math.max(
      L.hpBarY + L.hpBarHeight,
      L.hpLabelY + L.hpLabelSize * 1.4,
      L.utilityY + L.utilitySize * 1.4,
      L.centerPillY + L.centerPillHeight / 2,
      L.windBarY + L.windBarHeight,
      L.timerY + L.timerHeight,
      L.pauseY + L.pauseHeight / 2,
      L.viewButtonY + L.viewButtonHeight / 2,
    );
    assert.ok(panel.top >= topHudBottom + 0.5, `${label}: панель ниже верхнего HUD/ветра/паузы/обзора`);

    const overlaps = (a, b) =>
      a.left < b.right - 0.5 &&
      a.right > b.left + 0.5 &&
      a.top < b.bottom - 0.5 &&
      a.bottom > b.top + 0.5;
    const fuel = {
      left: L.fuelPillX - L.fuelPillWidth / 2,
      right: L.fuelPillX + L.fuelPillWidth / 2,
      top: L.fuelY - L.fuelHeight / 2,
      bottom: L.fuelY + L.fuelHeight / 2,
    };
    const fire = {
      left: L.fireX - L.fireWidth / 2,
      right: L.fireX + L.fireWidth / 2,
      top: L.fireY - L.fireHeight / 2,
      bottom: L.fireY + L.fireHeight / 2,
    };
    const toggle = {
      left: L.weaponToggleX - L.weaponToggleWidth / 2,
      right: L.weaponToggleX + L.weaponToggleWidth / 2,
      top: L.weaponToggleY - L.weaponToggleHeight / 2,
      bottom: L.weaponToggleY + L.weaponToggleHeight / 2,
    };
    assert.ok(!overlaps(panel, fuel), `${label}: панель не перекрывает топливо`);
    assert.ok(!overlaps(panel, fire), `${label}: панель не перекрывает ОГОНЬ`);
    assert.ok(!overlaps(panel, toggle), `${label}: панель не перекрывает переключатель оружия`);
    const horizontallyApart = panel.right <= fuel.left - 0.5 || fuel.right <= panel.left - 0.5;
    const verticallyApart = panel.bottom <= fuel.top - 0.5 || fuel.bottom <= panel.top - 0.5;
    assert.ok(
      horizontallyApart || verticallyApart,
      `${label}: панель удара и топливо разнесены по горизонтали или вертикали`,
    );

    const undo = {
      left: L.strikeUndoX - L.strikeButtonWidth / 2,
      right: L.strikeUndoX + L.strikeButtonWidth / 2,
      top: L.strikeUndoY - L.strikeButtonHeight / 2,
      bottom: L.strikeUndoY + L.strikeButtonHeight / 2,
    };
    const clear = {
      left: L.strikeClearX - L.strikeButtonWidth / 2,
      right: L.strikeClearX + L.strikeButtonWidth / 2,
      top: L.strikeClearY - L.strikeButtonHeight / 2,
      bottom: L.strikeClearY + L.strikeButtonHeight / 2,
    };
    for (const [name, rect] of [
      ['ОТМЕНА', undo],
      ['СБРОС', clear],
    ]) {
      assert.ok(rect.left >= panel.left - 0.5, `${label}: ${name} внутри панели слева`);
      assert.ok(rect.right <= panel.right + 0.5, `${label}: ${name} внутри панели справа`);
      assert.ok(rect.top >= panel.top - 0.5, `${label}: ${name} внутри панели сверху`);
      assert.ok(rect.bottom <= panel.bottom + 0.5, `${label}: ${name} внутри панели снизу`);
      assert.ok(rect.top >= panel.top + 0.5, `${label}: ${name} не на строке счётчика`);
    }
    assert.ok(!overlaps(undo, clear), `${label}: кнопки не пересекаются`);
    assert.ok(L.strikeButtonWidth > 40, `${label}: кнопка достаточно широкая`);
    if (c.touch) {
      assert.ok(L.strikeButtonHeight >= 40, `${label}: touch-зона кнопки >= 40 CSS px`);
    }
    assert.ok(
      L.strikeCounterX >= panel.left &&
        L.strikeCounterX <= panel.right &&
        L.strikeCounterY >= panel.top &&
        L.strikeCounterY <= undo.top,
      `${label}: счётчик в верхней части панели`,
    );
    assert.ok(L.strikeCounterSize >= 14 && L.strikeCounterSize <= 20, `${label}: шрифт счётчика читаем`);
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
    { halfW: PAUSE_UI.panelWidth / 2, halfH: PAUSE_UI.panelHeight / 2, cx: GAME.width / 2, cy: PAUSE_UI.panelY }, // пауза
    { halfW: 270, halfH: 235, cx: 480, cy: 320 }, // меню/настройки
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

test('пауза: крупные панель, шрифты и кнопки помещаются в safe-area на телефоне и HD', () => {
  const panel = {
    left: GAME.width / 2 - PAUSE_UI.panelWidth / 2,
    right: GAME.width / 2 + PAUSE_UI.panelWidth / 2,
    top: PAUSE_UI.panelY - PAUSE_UI.panelHeight / 2,
    bottom: PAUSE_UI.panelY + PAUSE_UI.panelHeight / 2,
  };
  const textHalf = (fontSize) => fontSize * 0.6;
  const title = {
    top: PAUSE_UI.titleY - textHalf(PAUSE_UI.titleFontSize),
    bottom: PAUSE_UI.titleY + textHalf(PAUSE_UI.titleFontSize),
  };
  const info = {
    top: PAUSE_UI.infoY - textHalf(PAUSE_UI.infoFontSize),
    bottom: PAUSE_UI.infoY + textHalf(PAUSE_UI.infoFontSize),
  };
  const hint = {
    top: PAUSE_UI.hintY - textHalf(PAUSE_UI.hintFontSize),
    bottom: PAUSE_UI.hintY + textHalf(PAUSE_UI.hintFontSize),
  };
  const buttonYs = [
    PAUSE_UI.resumeY,
    PAUSE_UI.restartY,
    PAUSE_UI.settingsY,
    PAUSE_UI.exitY,
  ];
  const buttons = buttonYs.map((cy) => ({
    left: GAME.width / 2 - PAUSE_UI.buttonWidth / 2,
    right: GAME.width / 2 + PAUSE_UI.buttonWidth / 2,
    top: cy - PAUSE_UI.buttonHeight / 2,
    bottom: cy + PAUSE_UI.buttonHeight / 2,
  }));

  // Дизайн-пространство 960×640: панель и содержимое без пересечений и выходов за край.
  assert.ok(panel.left >= 0 && panel.right <= GAME.width, 'панель паузы по ширине в кадре');
  assert.ok(panel.top >= 0 && panel.bottom <= GAME.height, 'панель паузы по высоте в кадре');
  for (const [name, rect] of [
    ['заголовок', title],
    ['строка уровня', info],
    ['подсказка', hint],
    ...buttons.map((rect, index) => [`кнопка ${index + 1}`, rect]),
  ]) {
    assert.ok(rect.top >= panel.top, `${name}: не выше панели`);
    assert.ok(rect.bottom <= panel.bottom, `${name}: не ниже панели`);
    if (rect.left !== undefined) {
      assert.ok(rect.left >= panel.left, `${name}: не левее панели`);
      assert.ok(rect.right <= panel.right, `${name}: не правее панели`);
    }
  }
  assert.ok(title.bottom < info.top, 'заголовок не перекрывает строку уровня');
  assert.ok(info.bottom < buttons[0].top, 'строка уровня не перекрывает первую кнопку');
  for (let i = 0; i < buttons.length; i++) {
    assert.ok(buttons[i].left > panel.left, `кнопка ${i + 1} внутри панели слева`);
    assert.ok(buttons[i].right < panel.right, `кнопка ${i + 1} внутри панели справа`);
    if (i > 0) {
      assert.ok(buttons[i - 1].bottom < buttons[i].top, `кнопки ${i} и ${i + 1} не перекрываются`);
    }
  }
  assert.ok(
    buttons[buttons.length - 1].bottom < hint.top,
    'последняя кнопка не перекрывает подсказку',
  );
  assert.ok(PAUSE_UI.buttonRadius <= 14, 'радиус кнопок паузы в пределах стиля');
  assert.ok(PAUSE_UI.buttonWidth <= PAUSE_UI.panelWidth - 80, 'кнопки заметно уже панели');

  const cases = [
    {
      name: '844×390 safe 44/44/21',
      w: 844,
      h: 390,
      safe: { left: 44, right: 44, bottom: 21 },
      minTitleFont: 36,
      minButtonFont: 18,
      minButtonHeight: 47,
    },
    {
      name: '844×280 safe 0',
      w: 844,
      h: 280,
      safe: {},
      minTitleFont: 27,
      minButtonFont: 13.5,
      minButtonHeight: 35,
    },
    {
      name: '844×280 safe 44/0/21',
      w: 844,
      h: 280,
      safe: { left: 44, right: 0, bottom: 21 },
      minTitleFont: 25,
      minButtonFont: 12.5,
      minButtonHeight: 33,
    },
    {
      name: '1280×720',
      w: 1280,
      h: 720,
      safe: {},
      minTitleFont: 64,
      minButtonFont: 32,
      minButtonHeight: 84,
    },
  ];
  for (const c of cases) {
    const stage = computeOverlayStageLayout(c.w, c.h, c.safe);
    const safe = normalizeSafeArea(c.safe);
    const toCss = (rect) => ({
      left: stage.offsetX + rect.left * stage.scale,
      right: stage.offsetX + rect.right * stage.scale,
      top: stage.offsetY + rect.top * stage.scale,
      bottom: stage.offsetY + rect.bottom * stage.scale,
    });
    const cssPanel = toCss(panel);
    assert.ok(cssPanel.left >= safe.left - 0.5, `${c.name}: панель слева в safe-area`);
    assert.ok(cssPanel.right <= c.w - safe.right + 0.5, `${c.name}: панель справа в safe-area`);
    assert.ok(cssPanel.top >= safe.top - 0.5, `${c.name}: панель сверху в safe-area`);
    assert.ok(cssPanel.bottom <= c.h - safe.bottom + 0.5, `${c.name}: панель снизу в safe-area`);
    for (let i = 0; i < buttons.length; i++) {
      const b = toCss(buttons[i]);
      assert.ok(b.left >= cssPanel.left && b.right <= cssPanel.right, `${c.name}: кнопка ${i + 1} по ширине`);
      assert.ok(b.top >= cssPanel.top && b.bottom <= cssPanel.bottom, `${c.name}: кнопка ${i + 1} по высоте`);
      if (i > 0) {
        const prev = toCss(buttons[i - 1]);
        assert.ok(b.top > prev.bottom, `${c.name}: кнопки ${i} и ${i + 1} не слипаются`);
      }
    }
    const titleFontCss = PAUSE_UI.titleFontSize * stage.scale;
    const buttonFontCss = PAUSE_UI.buttonFontSize * stage.scale;
    const buttonHeightCss = PAUSE_UI.buttonHeight * stage.scale;
    assert.ok(
      titleFontCss >= c.minTitleFont,
      `${c.name}: заголовок ${titleFontCss.toFixed(1)}px достаточно крупный`,
    );
    assert.ok(
      buttonFontCss >= c.minButtonFont,
      `${c.name}: шрифт кнопок ${buttonFontCss.toFixed(1)}px достаточно крупный`,
    );
    assert.ok(
      buttonHeightCss >= c.minButtonHeight,
      `${c.name}: высота кнопок ${buttonHeightCss.toFixed(1)}px достаточно крупная`,
    );
  }
});
