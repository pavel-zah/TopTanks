// Unit-тесты чистых правил всплывающих цифр урона (8.md §5, node --test).

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DAMAGE_TEXT_COLORS,
  DAMAGE_TEXT_CRIT_LABEL,
  DAMAGE_TEXT_THRESHOLDS,
  buildDamageText,
  formatBattleNumber,
  resolveDamageTextSpec,
} from './damageText.ts';

test('пороги градаций: 600 и 1200 по ТЗ', () => {
  assert.equal(DAMAGE_TEXT_THRESHOLDS.bigFrom, 600);
  assert.equal(DAMAGE_TEXT_THRESHOLDS.hugeFrom, 1200);
  assert.equal(DAMAGE_TEXT_CRIT_LABEL, 'КРИТ!');
});

test('resolveDamageTextSpec: 3 градации размера/стиля урона', () => {
  // ≤ 600 — белые 26 px, без вспышки и подписи.
  for (const amount of [0, 1, 450, 600]) {
    const spec = resolveDamageTextSpec(amount, 'normal');
    assert.equal(spec.tier, 'normal', `урон ${amount}`);
    assert.equal(spec.fontSize, 26);
    assert.equal(spec.color, DAMAGE_TEXT_COLORS.normal);
    assert.equal(spec.flash, false);
    assert.equal(spec.critLabel, false);
    assert.equal(spec.shadowEnabled, false);
  }

  // 600–1200 (строго больше 600) — 32 px с лёгким отскоком.
  for (const amount of [601, 900, 1199]) {
    const spec = resolveDamageTextSpec(amount, 'normal');
    assert.equal(spec.tier, 'big', `урон ${amount}`);
    assert.equal(spec.fontSize, 32);
    assert.equal(spec.color, DAMAGE_TEXT_COLORS.normal);
    assert.equal(spec.flash, false);
    assert.equal(spec.critLabel, false);
    assert.ok(spec.popPeak > resolveDamageTextSpec(600).popPeak, 'крупные цифры отскакивают сильнее');
  }

  // 1200+ — гигантские 40 px, вспышка, толстая тёмная обводка/тень.
  for (const amount of [1200, 1800, 2400, 9999]) {
    const spec = resolveDamageTextSpec(amount, 'normal');
    assert.equal(spec.tier, 'huge', `урон ${amount}`);
    assert.equal(spec.fontSize, 40);
    assert.equal(spec.flash, true);
    assert.equal(spec.critLabel, false);
    assert.equal(spec.shadowEnabled, true);
    assert.ok(spec.strokeThickness >= 6, 'толстая тёмная обводка');
    assert.ok(spec.shadowOffsetY > 0, 'тёмная тень');
    assert.ok(spec.popPeak > resolveDamageTextSpec(900).popPeak, 'гигантские цифры отскакивают сильнее');
  }
});

test('resolveDamageTextSpec: крит всегда 40 px, вспышка и подпись КРИТ!', () => {
  for (const amount of [100, 608, 1200, 2400]) {
    const spec = resolveDamageTextSpec(amount, 'crit');
    assert.equal(spec.tier, 'huge', `крит ${amount}`);
    assert.equal(spec.fontSize, 40);
    assert.equal(spec.flash, true);
    assert.equal(spec.critLabel, true);
    assert.equal(spec.shadowEnabled, true);
    assert.equal(spec.color, DAMAGE_TEXT_COLORS.crit);
  }
});

test('resolveDamageTextSpec: лечение остаётся зелёным 26 px без крит-стиля', () => {
  for (const amount of [25, 250, 2000]) {
    const spec = resolveDamageTextSpec(amount, 'heal');
    assert.equal(spec.tier, 'heal');
    assert.equal(spec.fontSize, 26);
    assert.equal(spec.color, DAMAGE_TEXT_COLORS.heal);
    assert.equal(spec.flash, false);
    assert.equal(spec.critLabel, false);
    assert.equal(spec.shadowEnabled, false);
  }
});

test('formatBattleNumber: пробелы разрядов и безопасные значения', () => {
  assert.equal(formatBattleNumber(0), '0');
  assert.equal(formatBattleNumber(450), '450');
  assert.equal(formatBattleNumber(1000), '1 000');
  assert.equal(formatBattleNumber(1234), '1 234');
  assert.equal(formatBattleNumber(8000), '8 000');
  assert.equal(formatBattleNumber(1234567), '1 234 567');
  assert.equal(formatBattleNumber(1234.4), '1 234');
  assert.equal(formatBattleNumber(-50), '0');
  assert.equal(formatBattleNumber(Number.NaN), '0');
  assert.equal(formatBattleNumber(Number.POSITIVE_INFINITY), '0');
});

test('buildDamageText: знак, формат больших чисел и подпись КРИТ!', () => {
  assert.equal(buildDamageText(450, 'normal'), '-450');
  assert.equal(buildDamageText(1234, 'normal'), '-1 234');
  assert.equal(buildDamageText(250, 'heal'), '+250');
  assert.equal(buildDamageText(2500, 'heal'), '+2 500');
  assert.equal(buildDamageText(1234, 'crit'), 'КРИТ! -1 234');
  assert.equal(buildDamageText(450, 'crit'), 'КРИТ! -450');
  assert.equal(buildDamageText(-10, 'normal'), '-0');
  assert.equal(buildDamageText(Number.NaN, 'crit'), 'КРИТ! -0');
});
