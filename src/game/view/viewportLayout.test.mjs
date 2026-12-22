// Юнит-тесты адаптивной раскладки боя (node --test, без Phaser/DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME } from '../constants.ts';
import {
  clampDevicePixelRatio,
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

test('viewport 16:9: мир заполняет ширину, снизу террейн и кислота, режется только небо', () => {
  const m = computeViewportMetrics(1920, 1080, 1);
  assert.equal(m.pixelWidth, 1920);
  assert.equal(m.pixelHeight, 1080);
  assertClose(m.zoom, 2);
  assert.equal(m.worldLeft, 0);
  assert.equal(m.worldRight, GAME.width);
  assert.equal(m.worldBottom, GAME.height);
  assertClose(m.worldTop, 100);
  assertClose(m.worldRight - m.worldLeft, GAME.width, 1e-9, 'видна вся ширина мира');
});

test('viewport 16:10 и Retina: DPR учитывается в буфере, пропорции мира сохраняются', () => {
  const m = computeViewportMetrics(1280, 720, 2);
  assert.equal(m.dpr, 2);
  assert.equal(m.pixelWidth, 2560);
  assert.equal(m.pixelHeight, 1440);
  assertClose(m.zoom, 2560 / 960);
  assertClose(m.worldBottom - m.worldTop, 540);
  assertClose(m.worldTop, 100);
});

test('viewport 4:3: мир центрируется по вертикали (сверху небо, снизу кислота)', () => {
  const m = computeViewportMetrics(1024, 768, 1);
  assertClose(m.zoom, 1024 / 960);
  assertClose(m.worldTop, -40);
  assertClose(m.worldBottom, 680);
  assertClose(m.worldLeft, 0);
  assertClose(m.worldRight, 960);
});

test('viewport портрет: мир виден целиком по ширине и центрирован по высоте', () => {
  const m = computeViewportMetrics(900, 1200, 1);
  assertClose(m.zoom, 900 / 960);
  assertClose(m.worldTop, -320);
  assertClose(m.worldBottom, 960);
});

test('viewport: computeViewportMetricsFromPixels совпадает с расчётом по DPR', () => {
  const a = computeViewportMetrics(1366, 768, 1.25);
  const b = computeViewportMetricsFromPixels(1366, 768, a.pixelWidth, a.pixelHeight);
  assert.equal(b.zoom, a.zoom);
  assert.equal(b.worldTop, a.worldTop);
  assert.equal(b.worldBottom, a.worldBottom);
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

      // Нижние элементы управления.
      withinX(L.moveLeftX, L.moveSize / 2, 'move left');
      withinX(L.moveRightX, L.moveSize / 2, 'move right');
      withinY(L.moveY, L.moveSize / 2, 'move row');
      assert.ok(L.fuelStartX > L.moveRightX + L.moveSize / 2 - 0.5);
      assert.ok(L.fuelPillWidth > 0);
      assert.ok(L.fuelPillX + L.fuelPillWidth / 2 <= L.cardX - L.cardSize / 2 + 1, `${label}: топливо не перекрывает карточку`);
      withinX(L.anglePillX, L.aimPillWidth / 2, 'angle pill');
      withinX(L.powerPillX, L.aimPillWidth / 2, 'power pill');
      withinY(L.aimPillY, L.aimPillHeight / 2, 'aim pills');
      withinX(L.cardX, L.cardSize / 2, 'card');
      withinY(L.cardY, L.cardSize / 2, 'card');
      withinX(L.fireX, L.fireWidth / 2, 'fire');
      withinY(L.fireY, L.fireHeight / 2, 'fire');
      assert.ok(L.fireY + L.fireHeight / 2 <= c.h - safe.bottom + 0.5);

      // Селектор оружия не вылезает за экран и не залезает на верхний HUD/карточку.
      const selectorTop = L.selectorY - L.selectorHeight / 2;
      const selectorBottom = L.selectorY + L.selectorHeight / 2;
      assert.ok(selectorTop >= safe.top - 0.5, `${label}: селектор сверху`);
      assert.ok(selectorTop >= L.pauseY + L.pauseHeight / 2 - 0.5, `${label}: селектор ниже паузы`);
      assert.ok(selectorBottom <= L.cardY - L.cardSize / 2 + 0.5, `${label}: селектор выше карточки`);
      assert.ok(L.selectorY - L.selectorHeight / 2 >= safe.top - 0.5);
      withinX(L.selectorX, L.selectorWidth / 2, 'selector');
      assert.ok(L.selectorRowHeight > 0, `${label}: высота строки > 0`);
      assert.ok(L.selectorRowWidth > 0, `${label}: ширина строки > 0`);
      assert.ok(L.selectorIconSize > 0);
      assert.ok(L.aimExclusionTopY > 0 && L.aimExclusionTopY < c.h);
    }
  }
});

test('HUD: селектор из 6 строк сжимается по доступной высоте и не вылезает вверх', () => {
  const size = { cssWidth: 667, cssHeight: 375, touch: true, safe: {} };
  const three = computeHudLayout({ ...size, weaponRows: 3 });
  const six = computeHudLayout({ ...size, weaponRows: 6 });
  assert.ok(six.selectorHeight > three.selectorHeight, '6 строк выше 3 строк');
  const top = six.selectorY - six.selectorHeight / 2;
  const bottom = six.selectorY + six.selectorHeight / 2;
  assert.ok(top >= 0, 'селектор не уходит за верх экрана');
  assert.ok(bottom <= three.cardY - three.cardSize / 2 + 0.5);
  assert.ok(six.selectorRowHeight > 8, 'строки остаются читаемыми');
  assert.ok(six.selectorRowHeight <= three.selectorRowHeight + 1e-9, 'строки сжались');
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
