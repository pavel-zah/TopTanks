// Unit-тесты чистой логики стихийных подтёков (ТЗ 8.md §4, Спринт 5, node --test).
// Без Phaser/DOM — проверяют план полосок, прогресс/кадры, границы, палитры.
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TERRAIN_DRIPS,
  buildDripPoints,
  createCraterDripPlan,
  dripFrameAt,
  getDripPlanBounds,
  hashCraterDrip,
  mixHexColor,
  pointAlongDrip,
  resolveDripCoreColor,
  resolveDripEdgeColor,
  resolveDripPalette,
  stripeProgressAt,
  trimDripPoints,
} from './terrainDrips.ts';

const ELEMENTS = ['standard', 'fire', 'cryo', 'acid', 'electric'];
const HEX_COLOR = /^#[0-9a-f]{6}$/;
const BASE_CRATER = { x: 640, y: 420, radius: 58 };

function assertClose(actual, expected, epsilon = 1e-6, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

test('план подтёков: 5–9 полосок, толщина 4–10 px, длина 18–55 px, 400–600 мс / 10–15 шагов', () => {
  for (const element of ELEMENTS) {
    for (const [x, y, radius] of [
      [640, 420, 58],
      [123, 512, 24],
      [2180, 330, 96],
      [0, 0, 1],
    ]) {
      const plan = createCraterDripPlan({ x, y, radius, element });
      assert.equal(plan.element, element);
      assert.ok(
        plan.stripes.length >= 5 && plan.stripes.length <= 9,
        `${element}: полосок ${plan.stripes.length}`,
      );
      assert.ok(
        Number.isInteger(plan.stripes.length),
        `${element}: число полосок не целое`,
      );
      assert.ok(
        plan.durationMs >= 400 && plan.durationMs <= 600,
        `${element}: длительность ${plan.durationMs}`,
      );
      assert.ok(
        Number.isInteger(plan.steps) && plan.steps >= 10 && plan.steps <= 15,
        `${element}: шагов ${plan.steps}`,
      );
      assert.equal(plan.x, x);
      assert.equal(plan.y, y);
      assert.equal(plan.radius, radius);

      for (const stripe of plan.stripes) {
        assert.ok(stripe.width >= 4 && stripe.width <= 10, `${element}: ширина ${stripe.width}`);
        assert.ok(stripe.length >= 18 && stripe.length <= 55, `${element}: длина ${stripe.length}`);
        assert.ok(stripe.delayRatio >= 0 && stripe.delayRatio <= TERRAIN_DRIPS.maxDelayRatio);
        assert.ok(Math.abs(stripe.driftX) <= TERRAIN_DRIPS.maxDriftPx + 1e-9);
        assert.ok(stripe.startY >= 0, `${element}: полоска должна начинаться на нижней/боковой кромке`);
        assert.ok(Math.hypot(stripe.offsetX, stripe.startY) <= radius + 1e-9);
      }

      // Разные толщины и длины, а не одинаковые полоски.
      const widths = plan.stripes.map((stripe) => stripe.width);
      const lengths = plan.stripes.map((stripe) => stripe.length);
      assert.ok(Math.max(...widths) - Math.min(...widths) > 0.1, `${element}: толщины одинаковы`);
      assert.ok(Math.max(...lengths) - Math.min(...lengths) > 0.1, `${element}: длины одинаковы`);
    }
  }
});

test('план подтёков: детерминирован по (x, y, radius, element) и меняется при смене входа', () => {
  for (const element of ELEMENTS) {
    const input = { ...BASE_CRATER, element };
    const first = createCraterDripPlan(input);
    const second = createCraterDripPlan(input);
    assert.deepEqual(first, second, `${element}: план не детерминирован`);

    const seeds = new Set([
      hashCraterDrip(BASE_CRATER.x, BASE_CRATER.y, BASE_CRATER.radius, element),
      hashCraterDrip(BASE_CRATER.x + 1, BASE_CRATER.y, BASE_CRATER.radius, element),
      hashCraterDrip(BASE_CRATER.x, BASE_CRATER.y + 1, BASE_CRATER.radius, element),
      hashCraterDrip(BASE_CRATER.x, BASE_CRATER.y, BASE_CRATER.radius + 1, element),
    ]);
    assert.equal(seeds.size, 4, `${element}: seed должен зависеть от x/y/radius`);
  }

  const standard = createCraterDripPlan({ ...BASE_CRATER, element: 'standard' });
  for (const element of ELEMENTS) {
    if (element === 'standard') continue;
    const other = createCraterDripPlan({ ...BASE_CRATER, element });
    assert.notEqual(other.seed, standard.seed, `${element}: seed совпал со standard`);
    assert.notDeepEqual(other.stripes, standard.stripes, `${element}: форма совпала со standard`);
  }

  // Некорректные координаты не роняют генерацию.
  const invalid = createCraterDripPlan({
    x: Number.NaN,
    y: Number.POSITIVE_INFINITY,
    radius: -10,
    element: 'fire',
  });
  assert.equal(invalid.x, 0);
  assert.equal(invalid.y, 0);
  assert.equal(invalid.radius, 0);
  assert.ok(invalid.stripes.length >= 5 && invalid.stripes.length <= 9);
});

test('стихийные различия формы: electric — зигзаги, acid — пузырьки, standard — трещины', () => {
  for (const element of ELEMENTS) {
    const plan = createCraterDripPlan({ ...BASE_CRATER, element });
    for (const stripe of plan.stripes) {
      if (element === 'electric') {
        assert.ok(stripe.zigzagCount >= 3 && stripe.zigzagCount <= 5);
        assert.ok(stripe.zigzagAmp >= 5 && stripe.zigzagAmp <= 11);
        assert.equal(stripe.bubbles.length, 0);
      } else if (element === 'standard') {
        assert.equal(stripe.zigzagCount, 1);
        assert.ok(stripe.zigzagAmp >= 1 && stripe.zigzagAmp <= 3);
        assert.equal(stripe.bubbles.length, 0);
      } else if (element === 'acid') {
        assert.equal(stripe.zigzagCount, 0);
        assert.ok(stripe.bubbles.length >= 1 && stripe.bubbles.length <= 3);
      } else {
        assert.equal(stripe.zigzagCount, 0);
        assert.equal(stripe.zigzagAmp, 0);
        assert.equal(stripe.bubbles.length, 0);
      }
    }
  }

  // Пузырьки кислоты: пороги по возрастанию, в (0, 1), радиусы и стороны в пределах.
  const acid = createCraterDripPlan({ ...BASE_CRATER, element: 'acid' });
  for (const stripe of acid.stripes) {
    let previous = 0;
    for (const bubble of stripe.bubbles) {
      assert.ok(bubble.at > previous && bubble.at > 0 && bubble.at < 1);
      assert.ok(bubble.side >= -1 && bubble.side <= 1);
      assert.ok(
        bubble.radius >= TERRAIN_DRIPS.bubbleMinRadiusPx &&
          bubble.radius <= TERRAIN_DRIPS.bubbleMaxRadiusPx,
      );
      previous = bubble.at;
    }
  }
});

test('прогресс полоски: 0 в начале, 1 в конце, монотонный рост и задержка старта', () => {
  const plan = createCraterDripPlan({ ...BASE_CRATER, element: 'cryo' });
  for (const stripe of plan.stripes) {
    assert.equal(stripeProgressAt(stripe, 0, plan.durationMs), 0);
    assert.equal(stripeProgressAt(stripe, -50, plan.durationMs), 0);
    assert.equal(stripeProgressAt(stripe, plan.durationMs, plan.durationMs), 1);
    assert.equal(stripeProgressAt(stripe, plan.durationMs + 500, plan.durationMs), 1);
    assert.equal(stripeProgressAt(stripe, 100, 0), 1);

    if (stripe.delayRatio > 0.02) {
      const beforeDelay = plan.durationMs * stripe.delayRatio * 0.5;
      assert.equal(stripeProgressAt(stripe, beforeDelay, plan.durationMs), 0);
    }

    let previous = 0;
    for (let step = 0; step <= 40; step += 1) {
      const value = stripeProgressAt(stripe, (plan.durationMs * step) / 40, plan.durationMs);
      assert.ok(value >= previous - 1e-12, 'прогресс полоски не должен убывать');
      assert.ok(value >= 0 && value <= 1);
      previous = value;
    }
  }
});

test('кадры анимации: 0..steps, завершение на durationMs, не больше steps обновлений', () => {
  for (const element of ELEMENTS) {
    const plan = createCraterDripPlan({ ...BASE_CRATER, element });
    assert.deepEqual(dripFrameAt(plan, 0), { step: 0, progress: 0, complete: false });

    const end = dripFrameAt(plan, plan.durationMs);
    assert.equal(end.step, plan.steps);
    assert.equal(end.progress, 1);
    assert.equal(end.complete, true);
    assert.equal(dripFrameAt(plan, plan.durationMs + 1000).complete, true);

    let previousStep = 0;
    const seen = new Set([0]);
    for (let elapsed = 0; elapsed <= plan.durationMs; elapsed += 16) {
      const frame = dripFrameAt(plan, elapsed);
      assert.ok(frame.step >= previousStep, 'шаг не должен уменьшаться');
      assert.ok(frame.step <= plan.steps);
      assert.ok(frame.progress >= 0 && frame.progress <= 1);
      assert.equal(frame.complete, elapsed >= plan.durationMs);
      seen.add(frame.step);
      previousStep = frame.step;
    }
    const final = dripFrameAt(plan, plan.durationMs);
    seen.add(final.step);
    assert.equal(seen.size, plan.steps + 1, `${element}: число шагов анимации`);
    assert.ok(plan.steps >= 10 && plan.steps <= 15);
  }
});

test('геометрия полоски: зигзаг, обрезка по прогрессу и позиция пузырьков', () => {
  const plan = createCraterDripPlan({ ...BASE_CRATER, element: 'electric' });
  for (const stripe of plan.stripes) {
    const startX = plan.x + stripe.offsetX;
    const startY = plan.y + stripe.startY;
    const points = buildDripPoints(stripe, startX, startY);
    assert.equal(points.length, stripe.zigzagCount + 2);
    assertClose(points[0].x, startX, 1e-9, 'старт X');
    assertClose(points[0].y, startY, 1e-9, 'старт Y');
    assertClose(points[points.length - 1].x, startX + stripe.driftX, 1e-9, 'конец X');
    assertClose(points[points.length - 1].y, startY + stripe.length, 1e-9, 'конец Y');
    assert.ok(
      points.some((point) => Math.abs(point.x - (startX + (stripe.driftX * 0.5))) > 0.1),
      'у электричества должна быть боковая амплитуда зигзага',
    );

    const zero = trimDripPoints(points, 0);
    assert.equal(zero.length, 1);
    assertClose(zero[0].x, startX, 1e-9);
    assertClose(zero[0].y, startY, 1e-9);

    const full = trimDripPoints(points, 1);
    assert.equal(full.length, points.length);

    const half = trimDripPoints(points, 0.5);
    assert.ok(half.length >= 2 && half.length <= points.length);
    const last = half[half.length - 1];
    assert.ok(last.y > startY && last.y < startY + stripe.length);

    const middle = pointAlongDrip(points, 0.5);
    assertClose(middle.x, last.x, 1e-9);
    assertClose(middle.y, last.y, 1e-9);
    const endPoint = pointAlongDrip(points, 1);
    assertClose(endPoint.x, startX + stripe.driftX, 1e-9);
    assertClose(endPoint.y, startY + stripe.length, 1e-9);
  }
});

test('границы decal-региона покрывают кромку кратера и все полоски', () => {
  for (const element of ELEMENTS) {
    const plan = createCraterDripPlan({ ...BASE_CRATER, element });
    const rimExtra = 12;
    const bounds = getDripPlanBounds(plan, rimExtra);
    assert.ok(bounds.width > 0 && bounds.height > 0);
    assert.ok(bounds.x <= plan.x - plan.radius - rimExtra);
    assert.ok(bounds.y <= plan.y - plan.radius - rimExtra);
    assert.ok(bounds.x + bounds.width >= plan.x + plan.radius + rimExtra);
    assert.ok(bounds.y + bounds.height >= plan.y + plan.radius + rimExtra);

    for (const stripe of plan.stripes) {
      const points = buildDripPoints(
        stripe,
        plan.x + stripe.offsetX,
        plan.y + stripe.startY,
      );
      for (const point of points) {
        assert.ok(point.x >= bounds.x && point.x <= bounds.x + bounds.width, `${element}: X вне границ`);
        assert.ok(point.y >= bounds.y && point.y <= bounds.y + bounds.height, `${element}: Y вне границ`);
      }
      const endY = plan.y + stripe.startY + stripe.length + TERRAIN_DRIPS.bubbleMaxRadiusPx;
      assert.ok(endY <= bounds.y + bounds.height + 1e-9, `${element}: низ полоски вне границ`);
    }
  }
  // Без запаса кромки границы всё равно покрывают сам кратер.
  const zeroExtra = createCraterDripPlan({ x: 300, y: 300, radius: 40, element: 'standard' });
  const tight = getDripPlanBounds(zeroExtra, 0);
  assert.ok(tight.x <= 260 && tight.y <= 260);
  assert.ok(tight.x + tight.width >= 340 && tight.y + tight.height >= 340);
});

test('палитры стихий: валидные hex, различаются, standard берёт обгар биома', () => {
  const biomeScorched = '#3F2330';
  const palettes = {};
  for (const element of ELEMENTS) {
    const palette = resolveDripPalette(element, biomeScorched);
    palettes[element] = palette;
    for (const value of Object.values(palette)) {
      assert.match(value, HEX_COLOR, `${element}: цвет ${value}`);
    }
  }
  // Все 5 палитр попарно различаются.
  for (let i = 0; i < ELEMENTS.length; i += 1) {
    for (let j = i + 1; j < ELEMENTS.length; j += 1) {
      assert.notDeepEqual(
        palettes[ELEMENTS[i]],
        palettes[ELEMENTS[j]],
        `${ELEMENTS[i]} и ${ELEMENTS[j]} не различаются`,
      );
    }
  }
  // standard: кромка и полоски — из палитры биома (нормализованный hex).
  assert.equal(palettes.standard.rim, '#3f2330');
  assert.equal(palettes.standard.stripe, '#3f2330');
  assert.equal(resolveDripPalette('standard', '#000000').rim, '#000000');
  // Стихийные палитры не зависят от цвета обгара биома.
  for (const element of ['cryo', 'fire', 'acid', 'electric']) {
    assert.deepEqual(
      resolveDripPalette(element, '#3f2330'),
      resolveDripPalette(element, '#000000'),
      element,
    );
  }
  // Невалидный цвет биома не ломает палитру.
  assert.match(resolveDripPalette('standard', 'oops').rim, HEX_COLOR);
});

test('огонь остывает до угля, остальные стихии держат цвет', () => {
  const fire = resolveDripPalette('fire', '#000000');
  assert.equal(resolveDripEdgeColor('fire', fire, 0), fire.stripe);
  assert.equal(resolveDripCoreColor('fire', fire, 0), fire.stripeHot);
  assert.equal(resolveDripEdgeColor('fire', fire, 1), fire.stripeCool);

  const coal = mixHexColor(fire.stripeCool, '#000000', 0.35);
  assert.equal(resolveDripCoreColor('fire', fire, 1), coal);

  const mid = resolveDripEdgeColor('fire', fire, 0.7);
  assert.notEqual(mid, fire.stripe);
  assert.notEqual(mid, fire.stripeCool);

  for (const element of ['standard', 'cryo', 'acid', 'electric']) {
    const palette = resolveDripPalette(element, '#3f2330');
    assert.equal(resolveDripEdgeColor(element, palette, 0), palette.stripe);
    assert.equal(resolveDripEdgeColor(element, palette, 1), palette.stripe);
    assert.equal(resolveDripCoreColor(element, palette, 0), palette.stripeHot);
    assert.equal(resolveDripCoreColor(element, palette, 1), palette.stripeHot);
  }
});

test('mixHexColor: корректно смешивает каналы и ограничивает amount', () => {
  assert.equal(mixHexColor('#000000', '#ffffff', 0), '#000000');
  assert.equal(mixHexColor('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(mixHexColor('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mixHexColor('#ff0000', '#0000ff', 0.5), '#800080');
  assert.equal(mixHexColor('#ff0000', '#0000ff', -5), '#ff0000');
  assert.equal(mixHexColor('#ff0000', '#0000ff', 5), '#0000ff');
  assert.equal(mixHexColor('#ff0000', '#0000ff', Number.NaN), '#ff0000');
});
