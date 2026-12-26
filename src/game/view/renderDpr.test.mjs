// Unit-тесты адаптивного DPR рендера (node --test, без Phaser/DOM).

import test from 'node:test';
import assert from 'node:assert/strict';
import { RENDER_DPR_LIMITS, clampRenderDpr } from './renderDpr.ts';

test('clampRenderDpr: телефон и 1280×720@1 сохраняют DPR без изменений', () => {
  assert.equal(clampRenderDpr(2, 844, 390), 2);
  assert.equal(clampRenderDpr(2, 844, 280), 2);
  assert.equal(clampRenderDpr(1, 1280, 720), 1);
  assert.equal(clampRenderDpr(2, 1280, 720), 2);
  assert.equal(clampRenderDpr(3, 844, 390), 2, 'потолок 2x сохраняется');
});

test('clampRenderDpr: большие Retina-экраны ограничены бюджетом пикселей canvas', () => {
  for (const [cw, ch] of [
    [1920, 1080],
    [1512, 982],
    [2560, 1440],
  ]) {
    const dpr = clampRenderDpr(2, cw, ch);
    assert.ok(dpr >= 1 && dpr < 2, `${cw}×${ch}: DPR ${dpr}`);
    const pixels = Math.round(cw * dpr) * Math.round(ch * dpr);
    assert.ok(
      pixels <= RENDER_DPR_LIMITS.maxCanvasPixels * 1.001,
      `${cw}×${ch}: пикселей ${pixels} > бюджета`,
    );
  }
  // 4K@2x не опускается ниже 1x (иначе канвас стал бы мыльным).
  assert.equal(clampRenderDpr(2, 3840, 2160), 1);
  // Дробный DPR меньше 2 не растёт.
  assert.equal(clampRenderDpr(1.25, 1280, 720), 1.25);
});

test('clampRenderDpr: мусорные размеры/DPR не ломают ограничение', () => {
  assert.equal(clampRenderDpr(0, 800, 600), 1);
  assert.equal(clampRenderDpr(Number.NaN, 800, 600), 1);
  assert.equal(clampRenderDpr(3, 0, 0), 2);
  assert.equal(clampRenderDpr(3, Number.NaN, 1080), 2);
  assert.equal(clampRenderDpr(3, -100, 1080), 2);
});
