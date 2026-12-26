// Unit-тесты накопителя для троттлинга перерисовки CanvasTexture (node --test).

import test from 'node:test';
import assert from 'node:assert/strict';
import { RedrawThrottle } from './redrawThrottle.ts';

test('RedrawThrottle: 60 fps обновляет слой ~30 раз в секунду, шаг сохраняет время', () => {
  const throttle = new RedrawThrottle(33);
  let draws = 0;
  let simulatedMs = 0;
  const dt = 1000 / 60;
  for (let i = 0; i < 60; i += 1) {
    const step = throttle.push(dt);
    if (step > 0) {
      draws += 1;
      simulatedMs += step;
      assert.ok(step >= 33, `шаг ${step} не меньше интервала`);
    }
  }
  assert.ok(draws >= 28 && draws <= 30, `перерисовок за секунду: ${draws}`);
  assert.ok(Math.abs(simulatedMs - 1000) < 1, `шаг покрывает всё время: ${simulatedMs}`);
});

test('RedrawThrottle: 120 fps не перерисовывает чаще ~30 Гц и не копит долг', () => {
  const throttle = new RedrawThrottle(33);
  let draws = 0;
  const dt = 1000 / 120;
  for (let i = 0; i < 120; i += 1) {
    if (throttle.push(dt) > 0) draws += 1;
  }
  assert.ok(draws >= 28 && draws <= 30, `перерисовок за секунду: ${draws}`);

  // После долгого подвисания возвращается один шаг на всё время, без серии догоняющих.
  const afterHitch = throttle.push(500);
  assert.ok(afterHitch >= 500 && afterHitch < 534, `шаг после подвисания: ${afterHitch}`);
  assert.equal(throttle.push(8), 0, 'накопитель сброшен, следующий кадр не перерисовывает');
  assert.ok(throttle.push(25) > 0, 'снова копит с нуля до интервала');
});

test('RedrawThrottle: мусорные dt игнорируются, reset очищает накопитель', () => {
  const throttle = new RedrawThrottle(33);
  assert.equal(throttle.push(0), 0);
  assert.equal(throttle.push(-10), 0);
  assert.equal(throttle.push(Number.NaN), 0);
  assert.equal(throttle.push(20), 0);
  assert.equal(throttle.push(20), 40);
  assert.equal(throttle.push(20), 0);
  throttle.reset();
  assert.equal(throttle.push(20), 0, 'после reset старый накопитель не срабатывает');
  assert.ok(throttle.push(15) > 0);
});
