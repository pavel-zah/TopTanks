// Unit-тесты чистой логики визуальных повреждений танка (S8, node --test, без Phaser/DOM).
// Запуск: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  TANK_DAMAGE_THRESHOLDS,
  normalizeHpRatio,
  resolveTankDamageTier,
  resolveTankDamageVisual,
} from './tankDamageVisual.ts';

test('пороги повреждений: 60% / 30% / 15%', () => {
  assert.equal(TANK_DAMAGE_THRESHOLDS.mediumMaxRatio, 0.6);
  assert.equal(TANK_DAMAGE_THRESHOLDS.lowMaxRatio, 0.3);
  assert.equal(TANK_DAMAGE_THRESHOLDS.criticalMaxRatio, 0.15);
});

test('normalizeHpRatio: обычные значения, границы и выход за диапазон', () => {
  assert.equal(normalizeHpRatio(100, 100), 1);
  assert.equal(normalizeHpRatio(50, 100), 0.5);
  assert.equal(normalizeHpRatio(0, 100), 0);
  assert.equal(normalizeHpRatio(-10, 100), 0);
  assert.equal(normalizeHpRatio(160, 100), 1);
  assert.equal(normalizeHpRatio(25, 50), 0.5);
});

test('normalizeHpRatio: нулевой/отрицательный максимум и NaN/Infinity безопасны', () => {
  assert.equal(normalizeHpRatio(50, 0), 0);
  assert.equal(normalizeHpRatio(0, 0), 0);
  assert.equal(normalizeHpRatio(50, -10), 0);
  assert.equal(normalizeHpRatio(Number.NaN, 100), 0);
  assert.equal(normalizeHpRatio(50, Number.NaN), 0);
  assert.equal(normalizeHpRatio(Number.NaN, Number.NaN), 0);
  assert.equal(normalizeHpRatio(Number.POSITIVE_INFINITY, 100), 0);
  assert.equal(normalizeHpRatio(50, Number.POSITIVE_INFINITY), 0);
});

test('полное HP: танк чистый, эффектов нет', () => {
  for (const [hp, maxHp] of [
    [100, 100],
    [150, 100],
    [61, 100],
  ]) {
    const visual = resolveTankDamageVisual(hp, maxHp);
    assert.equal(visual.tier, 'clean', `hp=${hp}/${maxHp}`);
    assert.equal(visual.destroyed, false);
    assert.equal(visual.scorch, 0);
    assert.equal(visual.fire, 0);
    assert.equal(visual.smoke, 0);
    assert.equal(visual.sparks, 0);
    assert.equal(visual.shakePx, 0);
    assert.equal(visual.flameCount, 0);
    assert.equal(visual.smokeCount, 0);
    assert.equal(visual.sparkCount, 0);
  }
});

test('границы ступеней: 60%, 30%, 15% и соседние значения', () => {
  const checks = [
    [100, 100, 'clean'],
    [61, 100, 'clean'],
    [60, 100, 'medium'],
    [31, 100, 'medium'],
    [30, 100, 'low'],
    [16, 100, 'low'],
    [15, 100, 'critical'],
    [1, 100, 'critical'],
  ];
  for (const [hp, maxHp, tier] of checks) {
    const visual = resolveTankDamageVisual(hp, maxHp);
    assert.equal(visual.tier, tier, `hp=${hp}/${maxHp}`);
    assert.equal(resolveTankDamageTier(hp / maxHp), tier, `ratio=${hp / maxHp}`);
  }
  assert.equal(resolveTankDamageTier(0.6001), 'clean');
  assert.equal(resolveTankDamageTier(0.6), 'medium');
  assert.equal(resolveTankDamageTier(0.3001), 'medium');
  assert.equal(resolveTankDamageTier(0.3), 'low');
  assert.equal(resolveTankDamageTier(0.1501), 'low');
  assert.equal(resolveTankDamageTier(0.15), 'critical');
  assert.equal(resolveTankDamageTier(1.5), 'clean');
  assert.equal(resolveTankDamageTier(-0.5), 'destroyed');
});

test('средний урон (<=60%): копоть, лёгкий дым и искры, без пламени', () => {
  const visual = resolveTankDamageVisual(55, 100);
  assert.equal(visual.tier, 'medium');
  assert.equal(visual.destroyed, false);
  assert.ok(visual.scorch > 0, 'есть потемнение/копоть');
  assert.ok(visual.smoke > 0, 'есть дым');
  assert.ok(visual.sparks > 0, 'есть искры');
  assert.equal(visual.fire, 0, 'пламени на среднем уроне нет');
  assert.equal(visual.flameCount, 0);
  assert.ok(visual.smokeCount >= 2);
  assert.ok(visual.sparkCount >= 2);
  assert.equal(visual.shakePx, 0);
});

test('низкий HP (<=30%): активное пламя, густой дым, потемнение, тряска', () => {
  const low = resolveTankDamageVisual(25, 100);
  const medium = resolveTankDamageVisual(60, 100);
  assert.equal(low.tier, 'low');
  assert.ok(low.fire > 0, 'есть пламя');
  assert.ok(low.flameCount >= 2);
  assert.ok(low.smoke > medium.smoke, 'дым гуще среднего урона');
  assert.ok(low.scorch > medium.scorch, 'корпус темнее');
  assert.ok(low.sparks > medium.sparks);
  assert.ok(low.shakePx > 0);
  assert.ok(low.smokeCount > medium.smokeCount);
});

test('критический HP (<=15%): сильнее низкого HP по всем эффектам', () => {
  const critical = resolveTankDamageVisual(10, 100);
  const low = resolveTankDamageVisual(30, 100);
  assert.equal(critical.tier, 'critical');
  assert.ok(critical.fire > low.fire);
  assert.ok(critical.smoke > low.smoke);
  assert.ok(critical.scorch > low.scorch);
  assert.ok(critical.sparks > low.sparks);
  assert.ok(critical.shakePx > low.shakePx);
  assert.ok(critical.flameCount > low.flameCount);
  assert.ok(critical.smokeCount > low.smokeCount);
  assert.ok(critical.sparkCount > low.sparkCount);
  assert.ok(critical.fire >= 0.85 && critical.fire <= 1);
  assert.ok(critical.shakePx >= 1.4);
});

test('интенсивность монотонно растёт по мере падения HP до нуля', () => {
  const scalarKeys = ['scorch', 'fire', 'smoke', 'sparks', 'shakePx'];
  const countKeys = ['flameCount', 'smokeCount', 'sparkCount'];
  let previous = resolveTankDamageVisual(100, 100);
  // От 100% вниз до 1% с шагом 1%: каждая ступень не слабее предыдущей.
  for (let percent = 99; percent >= 1; percent -= 1) {
    const current = resolveTankDamageVisual(percent, 100);
    for (const key of scalarKeys) {
      assert.ok(
        current[key] >= previous[key] - 1e-9,
        `${key} не должен падать: ${percent}% (${current[key]}) < ${previous[key]}`,
      );
    }
    for (const key of countKeys) {
      assert.ok(
        current[key] >= previous[key],
        `${key} не должен падать: ${percent}% (${current[key]}) < ${previous[key]}`,
      );
    }
    previous = current;
  }
  assert.ok(previous.fire > 0 && previous.fire <= 1);
  assert.ok(previous.smoke > 0 && previous.smoke <= 1);
});

test('внутри ступеней интенсивность растёт к нулю', () => {
  for (const [highHp, lowHp] of [
    [60, 31],
    [30, 16],
    [15, 1],
  ]) {
    const weak = resolveTankDamageVisual(highHp, 100);
    const strong = resolveTankDamageVisual(lowHp, 100);
    assert.ok(strong.scorch >= weak.scorch);
    assert.ok(strong.fire >= weak.fire);
    assert.ok(strong.smoke >= weak.smoke);
    assert.ok(strong.sparks >= weak.sparks);
    assert.ok(strong.shakePx >= weak.shakePx);
  }
  const criticalAlmostZero = resolveTankDamageVisual(1, 100);
  assert.ok(criticalAlmostZero.fire > resolveTankDamageVisual(15, 100).fire);
  assert.ok(criticalAlmostZero.smoke > resolveTankDamageVisual(15, 100).smoke);
  assert.ok(criticalAlmostZero.shakePx > resolveTankDamageVisual(15, 100).shakePx);
});

test('уничтоженное состояние: HP 0, отрицательный, NaN и нулевой максимум', () => {
  for (const [hp, maxHp] of [
    [0, 100],
    [-5, 100],
    [Number.NaN, 100],
    [50, 0],
    [0, 0],
  ]) {
    const visual = resolveTankDamageVisual(hp, maxHp);
    assert.equal(visual.tier, 'destroyed', `hp=${hp}/${maxHp}`);
    assert.equal(visual.destroyed, true);
    assert.equal(visual.hpRatio, 0);
    assert.equal(visual.scorch, 1);
    assert.equal(visual.fire, 0, 'постоянное пламя на уничтоженном танке не рисуется');
    assert.equal(visual.smoke, 0);
    assert.equal(visual.sparks, 0);
    assert.equal(visual.shakePx, 0);
    assert.equal(visual.flameCount, 0);
    assert.equal(visual.smokeCount, 0);
    assert.equal(visual.sparkCount, 0);
  }
  assert.equal(resolveTankDamageTier(0), 'destroyed');
  assert.equal(resolveTankDamageTier(Number.NaN), 'destroyed');
});
