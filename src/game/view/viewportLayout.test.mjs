// Юнит-тесты адаптивной раскладки боя (node --test, без Phaser/DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA_VIEW, GAME, WORLD_WIDTH } from '../constants.ts';
import {
  clampCameraLeft,
  clampDevicePixelRatio,
  computeCameraViewRect,
  computeHudLayout,
  computeOverlayStageLayout,
  computeViewportMetrics,
  computeViewportMetricsFromPixels,
  normalizeSafeArea,
} from './viewportLayout.ts';

function assertClose(actual, expected, epsilon = 1e-6, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} vs ${expected}`,
  );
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

  const player = computeViewportMetrics(1920, 1080, 1, 240);
  assert.equal(player.worldLeft, 0, 'игрок у левого края — окно прижато к 0');
  assert.equal(player.worldRight, CAMERA_VIEW.width);

  const enemy = computeViewportMetrics(1920, 1080, 1, WORLD_WIDTH - 240);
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
  assert.equal(clampCameraLeft(240, CAMERA_VIEW.width, WORLD_WIDTH), 0);
  assert.equal(
    clampCameraLeft(WORLD_WIDTH - 240, CAMERA_VIEW.width, WORLD_WIDTH),
    WORLD_WIDTH - CAMERA_VIEW.width,
  );

  // Камера 1920×1080 px, zoom 1.5, центр в world (1760, 320) → scroll (800, -220).
  const view = computeCameraViewRect(1920, 1080, 1.5, 800, -220);
  assertClose(view.width, 1280, 1e-9, 'ширина окна');
  assertClose(view.height, 720, 1e-9, 'высота окна');
  assertClose(view.left, 1120, 1e-9, 'левый край');
  assertClose(view.right, 2400, 1e-9, 'правый край');
  assertClose(view.top, -40, 1e-9, 'верх окна');
  assertClose(view.bottom, 680, 1e-9, 'низ окна');
});

test('viewport: computeViewportMetricsFromPixels совпадает с расчётом по DPR и фокусу', () => {
  const a = computeViewportMetrics(1366, 768, 1.25, 2100);
  const b = computeViewportMetricsFromPixels(
    1366,
    768,
    a.pixelWidth,
    a.pixelHeight,
    2100,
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
      assert.ok(L.windTextY + L.windTextSize <= c.h, `${label}: ветер в экране`);

      // Таймер и пауза.
      assert.ok(L.timerX >= safe.left, `${label}: таймер`);
      assert.ok(L.timerX + L.timerWidth <= c.w - safe.right + 0.5, `${label}: таймер справа`);
      withinX(L.pauseX, L.pauseWidth / 2, 'pause');
      withinY(L.pauseY, L.pauseHeight / 2, 'pause');
      assert.ok(L.timerY + L.timerHeight <= L.pauseY + L.pauseHeight / 2 + 1, `${label}: пауза под таймером`);

      // Кнопка «Обзор» и стрелки панорамы камеры: под паузой, в safe-area и без наложений.
      const viewTop = L.viewButtonY - L.viewButtonHeight / 2;
      const viewBottom = L.viewButtonY + L.viewButtonHeight / 2;
      const panLeftEdge = L.panLeftX - L.panWidth / 2;
      const panLeftRight = L.panLeftX + L.panWidth / 2;
      const panRightEdge = L.panRightX - L.panWidth / 2;
      const panRightRight = L.panRightX + L.panWidth / 2;
      withinX(L.viewButtonX, L.viewButtonWidth / 2, 'view button');
      withinY(L.viewButtonY, L.viewButtonHeight / 2, 'view button');
      withinX(L.panLeftX, L.panWidth / 2, 'pan left');
      withinX(L.panRightX, L.panWidth / 2, 'pan right');
      withinY(L.panY, L.panHeight / 2, 'pan row');
      assert.ok(viewTop >= L.pauseY + L.pauseHeight / 2 + 0.5, `${label}: обзор ниже паузы`);
      assert.ok(viewTop >= L.windTextY + L.windTextSize, `${label}: обзор ниже ветра`);
      assert.ok(L.panY === L.viewButtonY, `${label}: стрелки на одной линии с обзором`);
      assert.ok(panLeftRight < panRightEdge, `${label}: стрелки не перекрываются`);
      assert.ok(panRightRight < L.viewButtonX - L.viewButtonWidth / 2, `${label}: стрелки левее обзора`);
      assert.ok(panLeftEdge >= safe.left - 0.5, `${label}: стрелки в safe-area`);
      assert.ok(panLeftEdge >= L.centerX + L.centerPillWidth / 2 - 0.5 || viewTop >= L.centerPillY + L.centerPillHeight / 2, `${label}: камера-кнопки не на центральной таблетке`);

      // Нижние элементы управления.
      withinX(L.moveLeftX, L.moveSize / 2, 'move left');
      withinX(L.moveRightX, L.moveSize / 2, 'move right');
      withinY(L.moveY, L.moveSize / 2, 'move row');
      assert.ok(L.fuelStartX > L.moveRightX + L.moveSize / 2 - 0.5);
      assert.ok(L.fuelPillWidth > 0);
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
      assert.ok(L.fuelPillX + L.fuelPillWidth / 2 <= groupLeft + 1, `${label}: топливо не перекрывает кнопку выбора оружия`);
      assert.ok(groupLeft >= L.moveRightX + L.moveSize / 2 - 0.5);
      withinX(L.anglePillX, L.aimPillWidth / 2, 'angle pill');
      withinX(L.powerPillX, L.aimPillWidth / 2, 'power pill');
      withinY(L.aimPillY, L.aimPillHeight / 2, 'aim pills');

      // Кнопка выбора оружия и «ОГОНЬ!»: в safe-area, не перекрывают УГОЛ/СИЛУ и камеру.
      withinX(L.weaponToggleX, L.weaponToggleWidth / 2, 'weapon toggle');
      withinY(L.weaponToggleY, L.weaponToggleHeight / 2, 'weapon toggle');
      withinX(L.fireX, L.fireWidth / 2, 'fire');
      withinY(L.fireY, L.fireHeight / 2, 'fire');
      assert.ok(groupBottom <= c.h - safe.bottom + 0.5, `${label}: группа снизу в safe-area`);
      assertClose(
        L.fireY + L.fireHeight / 2,
        L.weaponToggleY + L.weaponToggleHeight / 2,
        0.5,
        `${label}: нижние края ОГОНЬ и переключателя совпадают`,
      );
      const pillsLeft = L.anglePillX - L.aimPillWidth / 2;
      const pillsRight = L.powerPillX + L.aimPillWidth / 2;
      const pillsTop = L.aimPillY - L.aimPillHeight / 2;
      const pillsBottom = L.aimPillY + L.aimPillHeight / 2;
      const overlapsPills =
        groupLeft < pillsRight && groupRight > pillsLeft &&
        groupTop < pillsBottom && groupBottom > pillsTop;
      assert.ok(!overlapsPills, `${label}: группа не перекрывает УГОЛ/СИЛУ`);
      const topControlsBottom = Math.max(
        L.pauseY + L.pauseHeight / 2,
        L.viewButtonY + L.viewButtonHeight / 2,
        L.panY + L.panHeight / 2,
      );
      assert.ok(groupTop >= topControlsBottom + 0.5, `${label}: группа ниже кнопок камеры/паузы`);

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
      assert.ok(L.aimExclusionTopY > 0 && L.aimExclusionTopY < c.h);
    }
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
    assert.ok(L.viewButtonFontSize >= 8 && L.panFontSize >= 8);
    assert.ok(L.viewButtonRadius > 0 && L.panRadius > 0);
    assert.ok(L.panWidth > 0 && L.panHeight > 0);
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

test('HUD: кнопка «ОГОНЬ!» компактная, жёлтая геометрия 130×64 и скругление 10', () => {
  for (const c of HUD_CASES) {
    const L = computeHudLayout({
      cssWidth: c.w,
      cssHeight: c.h,
      safe: c.safe,
      touch: c.touch,
      weaponRows: 3,
    });
    assertClose(L.fireWidth / L.controlScale, 130, 1e-6, `${c.name}: ширина 130`);
    assertClose(L.fireHeight / L.controlScale, 64, 1e-6, `${c.name}: высота 64`);
    assertClose(L.fireRadius / L.controlScale, 10, 1e-6, `${c.name}: радиус 10`);
    assert.ok(L.fireFontSize >= 8);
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
