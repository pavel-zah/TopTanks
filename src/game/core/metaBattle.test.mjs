// Unit-тесты чистой математики боевых модификаторов мета-режима (node --test).
// Запуск: npm test / node --test src/game/core/metaBattle.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBaseBattleModifiers } from '../../meta/config/modifiers.ts';
import {
  AUTO_REPAIR_THRESHOLD,
  BARREL_PROXIMITY_RADIUS,
  absorbDamage,
  biasCrateSpawnX,
  classifyDamageSource,
  computeAutoRepair,
  computeHpPercent,
  getShotDamageMultiplier,
  isNearBarrel,
  rollCritical,
  scaleDamage,
  scaleWindForOwner,
  shouldActivateSuddenDeath,
} from './metaBattle.ts';

function assertClose(actual, expected, epsilon = 1e-9, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

test('absorbDamage: урон сначала съедает щит, затем HP, без отрицательных значений', () => {
  assert.deepEqual(absorbDamage(100, 0, 30), {
    hp: 70,
    shield: 0,
    hpLost: 30,
    shieldLost: 0,
    totalLost: 30,
  });

  // Щит поглощает часть урона, остаток идёт в HP.
  assert.deepEqual(absorbDamage(80, 50, 70), {
    hp: 60,
    shield: 0,
    hpLost: 20,
    shieldLost: 50,
    totalLost: 70,
  });

  // Щит поглощает весь урон и не уходит в минус.
  assert.deepEqual(absorbDamage(80, 50, 20), {
    hp: 80,
    shield: 30,
    hpLost: 0,
    shieldLost: 20,
    totalLost: 20,
  });

  // Оверкилл не опускает HP ниже нуля и не раздувает totalLost.
  assert.deepEqual(absorbDamage(10, 15, 100), {
    hp: 0,
    shield: 0,
    hpLost: 10,
    shieldLost: 15,
    totalLost: 25,
  });

  // Нулевой/отрицательный/NaN урон и защиты не ломают инварианты.
  assert.equal(absorbDamage(50, 20, 0).hp, 50);
  assert.equal(absorbDamage(50, 20, -10).shield, 20);
  assert.equal(absorbDamage(50, 20, Number.NaN).hp, 50);
  assert.equal(absorbDamage(-5, -10, 30).hp, 0);
  assert.equal(absorbDamage(-5, -10, 30).shield, 0);
  assert.equal(absorbDamage(50, 20, 15).shield >= 0, true);
});

test('scaleDamage: округление и защита от некорректных множителей', () => {
  assert.equal(scaleDamage(100, 0.75), 75);
  assert.equal(scaleDamage(45, 1.5), 68);
  assert.equal(scaleDamage(10, 0), 0);
  assert.equal(scaleDamage(10, 1), 10);
  assert.equal(scaleDamage(10, -1), 10);
  assert.equal(scaleDamage(10, Number.NaN), 10);
  assert.equal(scaleDamage(10, Number.POSITIVE_INFINITY), 10);
  assert.equal(scaleDamage(0, 2), 0);
  assert.equal(scaleDamage(-10, 2), 0);
  assert.equal(scaleDamage(Number.NaN, 2), 0);
});

test('getShotDamageMultiplier: супер-заряд только на первом выстреле, крит по флагу', () => {
  // Дефолтные модификаторы ничего не меняют.
  const base = createBaseBattleModifiers();
  const neutral = {
    firstShotMultiplier: base.firstShotDamageMultiplier,
    isFirstShot: true,
    critical: false,
    critMultiplier: base.critMultiplier,
  };
  assert.equal(getShotDamageMultiplier(neutral), 1);

  assert.equal(
    getShotDamageMultiplier({
      firstShotMultiplier: 1.5,
      isFirstShot: true,
      critical: false,
      critMultiplier: 1.35,
    }),
    1.5,
  );
  assert.equal(
    getShotDamageMultiplier({
      firstShotMultiplier: 1.5,
      isFirstShot: false,
      critical: false,
      critMultiplier: 1.35,
    }),
    1,
  );
  assert.equal(
    getShotDamageMultiplier({
      firstShotMultiplier: 1,
      isFirstShot: false,
      critical: true,
      critMultiplier: 1.35,
    }),
    1.35,
  );
  assertClose(
    getShotDamageMultiplier({
      firstShotMultiplier: 1.5,
      isFirstShot: true,
      critical: true,
      critMultiplier: 1.35,
    }),
    2.025,
  );

  // Некорректные множители игнорируются.
  assert.equal(
    getShotDamageMultiplier({
      firstShotMultiplier: Number.NaN,
      isFirstShot: true,
      critical: true,
      critMultiplier: -1,
    }),
    1,
  );
});

test('rollCritical: chance 0/1, порог и защита от NaN', () => {
  assert.equal(rollCritical(0, () => 0), false);
  assert.equal(rollCritical(-0.5, () => 0), false);
  assert.equal(rollCritical(Number.NaN, () => 0), false);

  assert.equal(rollCritical(1, () => 0.999999), true);
  assert.equal(rollCritical(1.5, () => 0.999999), true);

  assert.equal(rollCritical(0.35, () => 0.349), true);
  assert.equal(rollCritical(0.35, () => 0.35), false);
  assert.equal(rollCritical(0.35, () => 0.9), false);
  assert.equal(rollCritical(0.35, () => Number.NaN), false);
});

test('computeAutoRepair: порог 30%, лечение 25%, не выше максимума, 0 отключает', () => {
  assert.equal(AUTO_REPAIR_THRESHOLD, 0.3);

  // Выше и ровно на пороге — не срабатывает.
  assert.deepEqual(computeAutoRepair(30, 100, 0.25), { triggered: false, hp: 30, healed: 0 });
  assert.deepEqual(computeAutoRepair(31, 100, 0.25), { triggered: false, hp: 31, healed: 0 });
  assert.deepEqual(computeAutoRepair(100, 100, 0.25), { triggered: false, hp: 100, healed: 0 });

  // Ниже порога — лечит 25% максимума.
  assert.deepEqual(computeAutoRepair(29, 100, 0.25), { triggered: true, hp: 54, healed: 25 });
  assert.deepEqual(computeAutoRepair(10, 100, 0.25), { triggered: true, hp: 35, healed: 25 });

  // Округление и потолок максимума (при большом проценте).
  assert.deepEqual(computeAutoRepair(10, 100, 0.99), { triggered: true, hp: 100, healed: 90 });
  assert.deepEqual(computeAutoRepair(5, 33, 0.25), { triggered: true, hp: 13, healed: 8 });

  // Отключение и мёртвый танк.
  assert.deepEqual(computeAutoRepair(10, 100, 0), { triggered: false, hp: 10, healed: 0 });
  assert.deepEqual(computeAutoRepair(10, 100, Number.NaN), { triggered: false, hp: 10, healed: 0 });
  assert.deepEqual(computeAutoRepair(0, 100, 0.25), { triggered: false, hp: 0, healed: 0 });
  assert.deepEqual(computeAutoRepair(-10, 100, 0.25), { triggered: false, hp: 0, healed: 0 });

  // Пользовательский порог.
  assert.equal(computeAutoRepair(45, 100, 0.25, 0.5).triggered, true);
  assert.equal(computeAutoRepair(50, 100, 0.25, 0.5).triggered, false);

  // HP не поднимается выше максимума и не портится при maxHp = 0.
  assert.ok(computeAutoRepair(1, 100, 2).hp <= 100);
  assert.deepEqual(computeAutoRepair(10, 0, 0.25), { triggered: false, hp: 0, healed: 0 });
});

test('scaleWindForOwner: playerWindFactor меняет только снаряды игрока', () => {
  assert.equal(scaleWindForOwner(20, 'player', 1), 20);
  assertClose(scaleWindForOwner(20, 'player', 0.7), 14);
  assert.equal(scaleWindForOwner(20, 'enemy', 0.7), 20);
  assert.equal(scaleWindForOwner(-15, 'player', 0.7), -10.5);
  assert.equal(scaleWindForOwner(-15, 'enemy', 0.7), -15);

  // Некорректный множитель/ускорение.
  assert.equal(scaleWindForOwner(20, 'player', Number.NaN), 20);
  assert.equal(scaleWindForOwner(20, 'player', -1), 20);
  assert.equal(scaleWindForOwner(Number.NaN, 'enemy', 0.7), 0);
  assert.equal(scaleWindForOwner(0, 'player', 0.7), 0);
});

test('biasCrateSpawnX: смещение к танку игрока и кламп в границы спавна', () => {
  // factor = 1 — ровно исходная точка.
  assert.equal(biasCrateSpawnX(500, 150, 1, 120, 840), 500);
  // 0.75 — на 25% ближе к игроку.
  assert.equal(biasCrateSpawnX(500, 100, 0.75, 120, 840), 400);
  // factor = 0 — максимально близко к игроку (с клампом в границы).
  assert.equal(biasCrateSpawnX(500, 100, 0, 120, 840), 120);
  assert.equal(biasCrateSpawnX(500, 150, 0, 120, 840), 150);
  assert.equal(biasCrateSpawnX(500, 900, 0, 120, 840), 840);
  // Кламп по границе: игрок далеко за пределами карты.
  assert.equal(biasCrateSpawnX(840, 900, 0.75, 120, 840), 840);
  assert.equal(biasCrateSpawnX(120, 30, 0.75, 120, 840), 120);
  // Выход за верхнюю границу.
  assert.equal(biasCrateSpawnX(840, 200, 0.5, 120, 840), 520);
  assert.equal(biasCrateSpawnX(840, 840, 2, 120, 840), 840);

  // Некорректные значения — безопасный baseX в границах.
  assert.equal(biasCrateSpawnX(500, Number.NaN, 0.75, 120, 840), 500);
  assert.equal(biasCrateSpawnX(500, 100, Number.NaN, 120, 840), 500);
  assert.equal(biasCrateSpawnX(500, 100, -0.5, 120, 840), 500);
  // baseX сначала клампится в границы спавна (840), затем смещается к игроку.
  assert.equal(biasCrateSpawnX(1000, 100, 0.75, 120, 840), 655);
  assert.equal(biasCrateSpawnX(50, 100, 0.75, 120, 840), 120);
});

test('isNearBarrel: живая бочка в радиусе (включительно), мёртвые пропускаются', () => {
  const barrels = [
    { x: 300, y: 400, alive: true },
    { x: 330, y: 400, alive: false },
  ];
  assert.equal(BARREL_PROXIMITY_RADIUS, 120);

  assert.equal(isNearBarrel(300, 400, barrels), true);
  assert.equal(isNearBarrel(300 + 120, 400, barrels), true);
  assert.equal(isNearBarrel(300 + 121, 400, barrels), false);
  // Мёртвая бочка (330) рядом с (330,400) не считается.
  assert.equal(isNearBarrel(330, 400, barrels, 10), false);
  // Бочка без поля alive считается живой.
  assert.equal(isNearBarrel(330, 400, [{ x: 330, y: 400 }], 10), true);
  // Некорректные аргументы.
  assert.equal(isNearBarrel(300, 400, barrels, 0), false);
  assert.equal(isNearBarrel(Number.NaN, 400, barrels), false);
  assert.equal(isNearBarrel(0, 0, []), false);
});

test('computeHpPercent: 0..100, смерть → 0, потолок 100', () => {
  assert.equal(computeHpPercent(100, 100), 100);
  assert.equal(computeHpPercent(50, 100), 50);
  assert.equal(computeHpPercent(1, 3), 33);
  assert.equal(computeHpPercent(2, 3), 67);
  assert.equal(computeHpPercent(0, 100), 0);
  assert.equal(computeHpPercent(-10, 100), 0);
  assert.equal(computeHpPercent(150, 100), 100);
  assert.equal(computeHpPercent(50, 0), 0);
  assert.equal(computeHpPercent(Number.NaN, 100), 0);
  assert.equal(computeHpPercent(50, Number.NaN), 0);
});

test('shouldActivateSuddenDeath: активация после хода suddenDeathTurn', () => {
  assert.equal(shouldActivateSuddenDeath(1, 12), false);
  assert.equal(shouldActivateSuddenDeath(12, 12), false);
  assert.equal(shouldActivateSuddenDeath(13, 12), true);
  assert.equal(shouldActivateSuddenDeath(0, 0), false);
  assert.equal(shouldActivateSuddenDeath(1, 0), true);
  assert.equal(shouldActivateSuddenDeath(Number.NaN, 12), false);
  assert.equal(shouldActivateSuddenDeath(5, Number.NaN), false);
});

test('classifyDamageSource: граната/рикошет/прочее', () => {
  const grenade = { category: 'ricochet_timer', bounces: true };
  const bazooka = { category: 'ballistic', bounces: false };
  const bouncyOther = { category: 'special_trajectory', bounces: true };

  assert.equal(classifyDamageSource(grenade, false), 'grenade');
  assert.equal(classifyDamageSource(grenade, true), 'ricochet');
  assert.equal(classifyDamageSource(bazooka, false), 'other');
  assert.equal(classifyDamageSource(bazooka, true), 'other');
  assert.equal(classifyDamageSource(bouncyOther, true), 'ricochet');
  assert.equal(classifyDamageSource(null, false), 'other');
});
