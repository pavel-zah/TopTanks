// Юнит-тесты чистой логики визуализации ветра (node --test, без Phaser/DOM).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { WIND } from '../constants.ts';
import {
  WIND_SKY_TIERS,
  WIND_VISUAL_TIERS,
  normalizeWind,
  resolveWindSky,
  resolveWindTier,
  resolveWindVisual,
} from './windVisual.ts';

test('ветер: штиль 0 — анимация остановлена, подпись «ШТИЛЬ»', () => {
  const v = resolveWindVisual(0);
  assert.equal(v.wind, 0);
  assert.equal(v.tier, 'calm');
  assert.equal(v.absWind, 0);
  assert.equal(v.direction, 0);
  assert.equal(v.label, 'ШТИЛЬ');
  assert.equal(v.chevronCount, 0);
  assert.equal(v.cycleMs, 0);
  assert.equal(v.streakLevel, 0);
  assert.equal(v.streakCount, 0);
  assert.equal(v.streakAlpha, 0);
  assert.equal(v.chevronAlpha, 0);
  assert.equal(v.glowAlpha, 0);
  assert.equal(v.shakePx, 0);
  assert.ok(Object.is(resolveWindVisual(-0).wind, 0), '−0 нормализуется в 0');
});

test('ветер: границы ступеней 0, 1, 3, 4, 7, 8, 10', () => {
  const checks = [
    [0, 'calm', 0, 0],
    [1, 'weak', 2, 1400],
    [3, 'weak', 2, 1400],
    [4, 'strong', 3, 700],
    [7, 'strong', 3, 700],
    [8, 'storm', 4, 350],
    [10, 'storm', 4, 350],
  ];
  for (const [wind, tier, chevronCount, cycleMs] of checks) {
    const v = resolveWindVisual(wind);
    assert.equal(v.tier, tier, `${wind}: tier`);
    assert.equal(v.chevronCount, chevronCount, `${wind}: число шевронов`);
    assert.equal(v.cycleMs, cycleMs, `${wind}: длительность цикла`);
    assert.equal(v.absWind, Math.abs(wind), `${wind}: absWind`);
  }
  assert.equal(resolveWindTier(0), 'calm');
  assert.equal(resolveWindTier(0.99), 'calm');
  assert.equal(resolveWindTier(1), 'weak');
  assert.equal(resolveWindTier(3.99), 'weak');
  assert.equal(resolveWindTier(4), 'strong');
  assert.equal(resolveWindTier(7.99), 'strong');
  assert.equal(resolveWindTier(8), 'storm');
  assert.equal(resolveWindTier(10), 'storm');
});

test('ветер: знак задаёт направление и подпись +5 / -8', () => {
  const plus = resolveWindVisual(5);
  assert.equal(plus.direction, 1);
  assert.equal(plus.label, '+5');
  assert.equal(plus.tier, 'strong');

  const minus = resolveWindVisual(-8);
  assert.equal(minus.direction, -1);
  assert.equal(minus.label, '-8');
  assert.equal(minus.tier, 'storm');
  assert.equal(minus.absWind, 8);

  assert.equal(resolveWindVisual(-1).direction, -1);
  assert.equal(resolveWindVisual(-1).label, '-1');
  assert.equal(resolveWindVisual(-10).label, '-10');
  assert.equal(resolveWindVisual(10).label, '+10');
});

test('ветер: все целые -10..10 дают ожидаемые tier/направление/подпись/анимацию', () => {
  const expectedByTier = {
    calm: { chevronCount: 0, cycleMs: 0, streakLevel: 0, shakePx: 0 },
    weak: { chevronCount: 2, cycleMs: 1400, streakLevel: 1, shakePx: 0 },
    strong: { chevronCount: 3, cycleMs: 700, streakLevel: 2, shakePx: 0 },
    storm: { chevronCount: 4, cycleMs: 350, streakLevel: 3, shakePx: 1 },
  };
  for (let wind = -10; wind <= 10; wind += 1) {
    const v = resolveWindVisual(wind);
    const abs = Math.abs(wind);
    const tier = abs === 0 ? 'calm' : abs <= 3 ? 'weak' : abs <= 7 ? 'strong' : 'storm';
    assert.equal(v.tier, tier, `${wind}: tier`);
    assert.equal(v.direction, Math.sign(wind), `${wind}: direction`);
    assert.equal(
      v.label,
      wind === 0 ? 'ШТИЛЬ' : wind > 0 ? `+${wind}` : `${wind}`,
      `${wind}: label`,
    );
    assert.equal(v.chevronCount, expectedByTier[tier].chevronCount, `${wind}: chevrons`);
    assert.equal(v.cycleMs, expectedByTier[tier].cycleMs, `${wind}: cycleMs`);
    assert.equal(v.streakLevel, expectedByTier[tier].streakLevel, `${wind}: streakLevel`);
    assert.equal(v.shakePx, expectedByTier[tier].shakePx, `${wind}: shakePx`);
  }
});

test('ветер: чем сильнее, тем быстрее/плотнее; вибрация только на шторме', () => {
  const weak = resolveWindVisual(2);
  const strong = resolveWindVisual(5);
  const storm = resolveWindVisual(9);

  assert.ok(weak.cycleMs > strong.cycleMs && strong.cycleMs > storm.cycleMs, 'цикл укорачивается');
  assert.ok(
    weak.chevronCount < strong.chevronCount && strong.chevronCount < storm.chevronCount,
    'шевронов больше',
  );
  assert.ok(
    weak.streakLevel < strong.streakLevel && strong.streakLevel < storm.streakLevel,
    'линии потока заметнее',
  );
  assert.ok(
    weak.streakCount > 0 && weak.streakCount < strong.streakCount && strong.streakCount < storm.streakCount,
    'линий потока больше',
  );
  assert.ok(weak.streakAlpha > 0 && weak.streakAlpha < strong.streakAlpha && strong.streakAlpha < storm.streakAlpha);
  assert.ok(weak.chevronAlpha < strong.chevronAlpha && strong.chevronAlpha < storm.chevronAlpha);
  assert.equal(weak.glowAlpha, 0, 'на слабом ветре без подсветки');
  assert.ok(strong.glowAlpha > 0, 'сильный ветер слегка подсвечен');
  assert.ok(storm.glowAlpha > strong.glowAlpha, 'шторм подсвечен сильнее');
  assert.equal(weak.shakePx, 0);
  assert.equal(strong.shakePx, 0);
  assert.equal(storm.shakePx, 1);
});

test('ветер: структура пригодна для S4 (tier/absWind/direction/label/... )', () => {
  const v = resolveWindVisual(-6);
  for (const key of [
    'tier',
    'absWind',
    'direction',
    'label',
    'chevronCount',
    'cycleMs',
    'streakLevel',
    'glowAlpha',
    'shakePx',
  ]) {
    assert.ok(key in v, `нет поля ${key}`);
  }
  assert.equal(v.tier, 'strong');
  assert.equal(v.absWind, 6);
  assert.equal(v.direction, -1);
  assert.equal(v.label, '-6');
  assert.equal(WIND_VISUAL_TIERS.strong.cycleMs, 700);
  assert.equal(WIND_VISUAL_TIERS.weak.cycleMs, 1400);
  assert.equal(WIND_VISUAL_TIERS.storm.cycleMs, 350);
});

test('ветер: NaN/Infinity/не число → штиль, сила клампится в [-10, 10]', () => {
  assert.equal(normalizeWind(Number.NaN), 0);
  assert.equal(normalizeWind(Number.POSITIVE_INFINITY), 0);
  assert.equal(normalizeWind(Number.NEGATIVE_INFINITY), 0);
  assert.equal(normalizeWind(42), WIND.max);
  assert.equal(normalizeWind(-42), WIND.min);

  for (const bad of [
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    undefined,
  ]) {
    const v = resolveWindVisual(bad);
    assert.equal(v.tier, 'calm', `${String(bad)}: tier`);
    assert.equal(v.absWind, 0, `${String(bad)}: absWind`);
    assert.equal(v.direction, 0, `${String(bad)}: direction`);
    assert.equal(v.label, 'ШТИЛЬ', `${String(bad)}: label`);
    assert.equal(v.chevronCount, 0, `${String(bad)}: chevrons`);
    assert.equal(v.cycleMs, 0, `${String(bad)}: cycleMs`);
    assert.equal(v.shakePx, 0, `${String(bad)}: shakePx`);
  }

  const hot = resolveWindVisual(25);
  assert.equal(hot.wind, 10);
  assert.equal(hot.absWind, 10);
  assert.equal(hot.tier, 'storm');
  assert.equal(hot.direction, 1);
  assert.equal(hot.label, '+10');

  const cold = resolveWindVisual(-25);
  assert.equal(cold.wind, -10);
  assert.equal(cold.absWind, 10);
  assert.equal(cold.tier, 'storm');
  assert.equal(cold.direction, -1);
  assert.equal(cold.label, '-10');
});

test('небо: границы ступеней 0, 1, 3, 4, 7, 8, 10', () => {
  const checks = [
    [0, 'calm'],
    [1, 'weak'],
    [3, 'weak'],
    [4, 'strong'],
    [7, 'strong'],
    [8, 'storm'],
    [10, 'storm'],
  ];
  for (const [wind, tier] of checks) {
    const sky = resolveWindSky(wind);
    assert.equal(sky.tier, tier, `${wind}: tier`);
    assert.equal(sky.absWind, Math.abs(wind), `${wind}: absWind`);
    assert.equal(sky.wind, wind, `${wind}: wind`);
  }
});

test('небо: знак ветра задаёт направление, штиль — 0', () => {
  assert.equal(resolveWindSky(0).direction, 0);
  assert.equal(resolveWindSky(-0).direction, 0);
  assert.equal(resolveWindSky(1).direction, 1);
  assert.equal(resolveWindSky(5).direction, 1);
  assert.equal(resolveWindSky(10).direction, 1);
  assert.equal(resolveWindSky(-1).direction, -1);
  assert.equal(resolveWindSky(-7).direction, -1);
  assert.equal(resolveWindSky(-10).direction, -1);
});

test('небо: штиль — без частиц и полос, облака почти стоят', () => {
  const calm = resolveWindSky(0);
  assert.equal(calm.particleCount, 0);
  assert.equal(calm.particleAlpha, 0);
  assert.equal(calm.particleSpeedPxPerSec, 0);
  assert.equal(calm.streakCount, 0);
  assert.equal(calm.streakAlpha, 0);
  assert.equal(calm.streakSpeedPxPerSec, 0);
  assert.equal(calm.streakSpawnIntervalMs, 0);
  assert.ok(calm.cloudSpeedFactor > 0 && calm.cloudSpeedFactor < 0.2, 'облака почти неподвижны');
});

test('небо: слабый ветер — частицы без полос', () => {
  for (const wind of [1, 3, -2]) {
    const weak = resolveWindSky(wind);
    assert.equal(weak.tier, 'weak');
    assert.ok(weak.particleCount > 0, `${wind}: есть частицы`);
    assert.ok(weak.particleSpeedPxPerSec > 0, `${wind}: частицы движутся`);
    assert.equal(weak.streakCount, 0, `${wind}: полос нет`);
    assert.equal(weak.streakAlpha, 0, `${wind}: alpha полос 0`);
    assert.equal(weak.streakSpawnIntervalMs, 0, `${wind}: полосы не запускаются`);
  }
});

test('небо: сильный ветер — белые полосы alpha 0.18', () => {
  for (const wind of [4, 7, -5]) {
    const strong = resolveWindSky(wind);
    assert.equal(strong.tier, 'strong');
    assert.equal(strong.streakAlpha, 0.18, `${wind}: alpha полос`);
    assert.ok(strong.streakCount > 0, `${wind}: полосы есть`);
    assert.ok(strong.streakSpeedPxPerSec > 0, `${wind}: полосы летят`);
    assert.ok(strong.streakSpawnIntervalMs > 0, `${wind}: полосы периодические`);
    assert.ok(strong.particleCount > 0, `${wind}: немного частиц`);
  }
});

test('небо: шторм быстрее и чаще сильного ветра', () => {
  const weak = resolveWindSky(2);
  const strong = resolveWindSky(5);
  const storm = resolveWindSky(9);

  assert.ok(weak.cloudSpeedFactor < strong.cloudSpeedFactor, 'слабый медленнее сильного');
  assert.ok(strong.cloudSpeedFactor < storm.cloudSpeedFactor, 'шторм ускоряет облака');
  assert.ok(strong.streakCount < storm.streakCount, 'полос больше');
  assert.ok(
    storm.streakSpawnIntervalMs > 0 && storm.streakSpawnIntervalMs < strong.streakSpawnIntervalMs,
    'полосы чаще',
  );
  assert.ok(storm.streakSpeedPxPerSec > strong.streakSpeedPxPerSec, 'полосы быстрее');
  assert.ok(strong.particleCount < storm.particleCount, 'частиц больше');
  assert.ok(storm.particleSpeedPxPerSec > strong.particleSpeedPxPerSec, 'частицы быстрее');
  assert.equal(strong.streakAlpha, 0.18);
  assert.equal(storm.streakAlpha, 0.18);
});

test('небо: NaN/Infinity → штиль, сила клампится в [-10, 10]', () => {
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    const sky = resolveWindSky(bad);
    assert.equal(sky.tier, 'calm', `${String(bad)}: tier`);
    assert.equal(sky.direction, 0, `${String(bad)}: direction`);
    assert.equal(sky.particleCount, 0, `${String(bad)}: частицы`);
    assert.equal(sky.streakCount, 0, `${String(bad)}: полосы`);
  }
  const hot = resolveWindSky(25);
  assert.equal(hot.wind, 10);
  assert.equal(hot.absWind, 10);
  assert.equal(hot.tier, 'storm');
  assert.equal(hot.direction, 1);
  const cold = resolveWindSky(-25);
  assert.equal(cold.wind, -10);
  assert.equal(cold.absWind, 10);
  assert.equal(cold.tier, 'storm');
  assert.equal(cold.direction, -1);
  assert.equal(WIND_SKY_TIERS.strong.streakAlpha, 0.18);
});
