// Unit-тесты чистой логики ИИ TopTanks (node --test, без зависимостей).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI,
  AI_BEHAVIOR,
  AI_ERROR,
  AI_PHASE,
  AIM,
  BARREL,
  CRATE,
  MOVEMENT,
  PROJECTILE,
  TANK,
  TERRAIN,
  WORLD_WIDTH,
} from '../constants.ts';
import { WEAPONS, getWeaponConfig } from '../configs/weapons.ts';
import { getBotProfile } from '../configs/bots.ts';
import { TerrainMask } from './terrainMask.ts';
import { BARREL_LENGTH, computeTurretPivotPoint } from './tankAim.ts';
import { createWeaponAmmo, computeSplashDamage } from './weapons.ts';
import {
  applyAimError,
  chooseBotWeapon,
  createAimCorrectionState,
  getAimErrorScale,
  getAiPhase,
  getBotMuzzlePoint,
  getEffectiveMissStreak,
  getPhaseDamageMultiplier,
  getPhaseProfile,
  planBotMove,
  planBotShot,
  updateAimCorrection,
} from './bot.ts';

const sniper = getBotProfile('sniper');
const demolitionist = getBotProfile('demolitionist');
const lootHunter = getBotProfile('loot_hunter');
const aggressor = getBotProfile('aggressor');
const bazooka = getWeaponConfig('bazooka');
const grenade = getWeaponConfig('grenade');
const shotgun = getWeaponConfig('shotgun');

function assertClose(actual, expected, epsilon = 1e-9, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

function makeGenerator(values) {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)];
}

function targetCenterFromTerrain(terrain, x) {
  return { x, y: terrain.surfaceYAt(x) - TANK.hitOffsetY };
}

test('getAiPhase: фаза 2 с 3 побед, отрицательные и NaN — фаза 1', () => {
  assert.equal(AI_PHASE.winsForPhaseTwo, 3);
  assert.equal(getAiPhase(0), 1);
  assert.equal(getAiPhase(2), 1);
  assert.equal(getAiPhase(2.99), 1);
  assert.equal(getAiPhase(3), 2);
  assert.equal(getAiPhase(4), 2);
  assert.equal(getAiPhase(100), 2);
  assert.equal(getAiPhase(-1), 1);
  assert.equal(getAiPhase(-100), 1);
  assert.equal(getAiPhase(Number.NaN), 1);
});

test('getPhaseProfile: фаза 2 уменьшает только accuracyError и не мутирует вход', () => {
  const before = { ...sniper };
  const phase1 = getPhaseProfile(sniper, 1);
  assert.deepEqual(phase1, before);
  assert.notEqual(phase1, sniper);
  assert.equal(phase1.accuracyError, sniper.accuracyError);

  const phase2 = getPhaseProfile(sniper, 2);
  assertClose(phase2.accuracyError, sniper.accuracyError * AI_PHASE.phaseTwoAccuracyErrorScale, 1e-12);
  assert.ok(phase2.accuracyError < sniper.accuracyError, 'фаза 2 точнее');
  for (const key of ['id', 'name', 'archetype', 'aimCorrectionRate', 'aggressionWeight', 'lootPriorityWeight', 'hazardTargetWeight']) {
    assert.equal(phase2[key], sniper[key], `поле ${key} сохраняется`);
  }
  // Входной профиль не изменился.
  assert.deepEqual(sniper, before);
});

test('getPhaseDamageMultiplier: 1 в фазе 1 и 1.3 в фазе 2', () => {
  assert.equal(getPhaseDamageMultiplier(1), 1);
  assert.equal(getPhaseDamageMultiplier(2), AI_PHASE.phaseTwoDamageMultiplier);
  assertClose(getPhaseDamageMultiplier(2), 1.3, 1e-12);
});

test('getAimErrorScale: (1 - rate)^streak с ограничением серии и защитой от мусора', () => {
  assert.equal(getAimErrorScale(sniper, 0), 1);
  assert.equal(getAimErrorScale(sniper, 1), 0.5);
  assert.equal(getAimErrorScale(sniper, 2), 0.25);
  assert.equal(getAimErrorScale(sniper, 3), 0.125);
  assert.equal(getAimErrorScale(sniper, 4), 0.0625);
  assert.equal(getAimErrorScale(sniper, AI_ERROR.maxMissStreak), 0.0625);
  assert.equal(getAimErrorScale(sniper, 99), 0.0625);
  assert.equal(getAimErrorScale(sniper, -3), 1);
  assert.equal(getAimErrorScale(sniper, Number.NaN), 1);

  const noCorrection = { ...sniper, aimCorrectionRate: 0 };
  assert.equal(getAimErrorScale(noCorrection, 3), 1);
  const fullCorrection = { ...sniper, aimCorrectionRate: 1 };
  assert.equal(getAimErrorScale(fullCorrection, 0), 1);
  assert.equal(getAimErrorScale(fullCorrection, 1), 0);
});

test('applyAimError: нулевая ошибка, амплитуды, округление и clamp угла/силы', () => {
  const randomCalls = { count: 0 };
  const failingRandom = () => {
    randomCalls.count += 1;
    throw new Error('random не должен вызываться при нулевой ошибке');
  };
  const zeroProfile = { ...sniper, accuracyError: 0 };
  const zero = applyAimError(50.4, 60.6, zeroProfile, 0, { weapon: bazooka, random: failingRandom });
  assert.equal(zero.angle, 50);
  assert.equal(zero.power, 61);
  assert.equal(zero.angleError, 0);
  assert.equal(zero.powerError, 0);
  assert.equal(zero.errorScale, 1);
  assert.equal(randomCalls.count, 0);

  // Границы амплитуды: sniper 0.12 → ±2.4° и ±2.16 силы.
  const low = applyAimError(50, 60, sniper, 0, { weapon: bazooka, random: () => 0 });
  assertClose(low.angleError, -2.4, 1e-9);
  assertClose(low.powerError, -2.16, 1e-9);
  assert.equal(low.angle, 48);
  assert.equal(low.power, 58);

  const high = applyAimError(50, 60, sniper, 0, { weapon: bazooka, random: () => 1 });
  assertClose(high.angleError, 2.4, 1e-9);
  assertClose(high.powerError, 2.16, 1e-9);
  assert.equal(high.angle, 52);
  assert.equal(high.power, 62);

  // Aggressor 0.28 → ±5.6° и ±5.04 силы.
  const aggr = applyAimError(50, 60, aggressor, 0, { weapon: bazooka, random: () => 1 });
  assertClose(aggr.angleError, 20 * 0.28, 1e-9);
  assertClose(aggr.powerError, 18 * 0.28, 1e-9);

  // Детерминизм при одинаковой последовательности random.
  const a = applyAimError(40, 70, sniper, 0, { weapon: bazooka, random: makeGenerator([0.25, 0.75]) });
  const b = applyAimError(40, 70, sniper, 0, { weapon: bazooka, random: makeGenerator([0.25, 0.75]) });
  assert.deepEqual(a, b);

  // Clamp баллистики: угол AI.minAngle..AI.maxAngle, сила AI.minPower..AI.maxPower.
  const lowAngle = applyAimError(3, 2, aggressor, 0, { weapon: bazooka, random: () => 0 });
  assert.equal(lowAngle.angle, AI.minAngle);
  assert.equal(lowAngle.power, AI.minPower);
  const highAngle = applyAimError(90, 120, aggressor, 0, { weapon: bazooka, random: () => 1 });
  assert.equal(highAngle.angle, AI.maxAngle);
  assert.equal(highAngle.power, AI.maxPower);

  // Clamp хитскана: AIM.minAngleHitscan..AIM.maxAngle (отрицательный угол разрешён).
  const hitscanWeapon = { category: 'hitscan' };
  const hitscanLow = applyAimError(-20, 50, aggressor, 0, { weapon: hitscanWeapon, random: () => 0 });
  assert.equal(hitscanLow.angle, AIM.minAngleHitscan);
  assert.ok(hitscanLow.angle < 0);
  const hitscanHigh = applyAimError(84, 50, aggressor, 0, { weapon: hitscanWeapon, random: () => 1 });
  assert.equal(hitscanHigh.angle, AIM.maxAngle);
  // Даже без ошибки угол вне диапазона прижимается к границам.
  const hitscanNeutral = applyAimError(-30, 10, zeroProfile, 0, { weapon: hitscanWeapon, random: failingRandom });
  assert.equal(hitscanNeutral.angle, AIM.minAngleHitscan);
  assert.equal(hitscanNeutral.power, AI.minPower);

  // Пристрелка и фаза 2 уменьшают разброс при том же random.
  const base = applyAimError(50, 60, sniper, 0, { weapon: bazooka, random: () => 1 });
  const afterMiss = applyAimError(50, 60, sniper, 1, { weapon: bazooka, random: () => 1 });
  assert.equal(afterMiss.errorScale, 0.5);
  assertClose(afterMiss.angleError, base.angleError * 0.5, 1e-9);
  assertClose(afterMiss.powerError, base.powerError * 0.5, 1e-9);
  const phase2Profile = getPhaseProfile(sniper, 2);
  const phase2 = applyAimError(50, 60, phase2Profile, 0, { weapon: bazooka, random: () => 1 });
  assertClose(phase2.angleError, base.angleError * AI_PHASE.phaseTwoAccuracyErrorScale, 1e-9);
  assertClose(phase2.powerError, base.powerError * AI_PHASE.phaseTwoAccuracyErrorScale, 1e-9);
  assert.ok(Math.abs(phase2.angleError) < Math.abs(base.angleError));
});

test('updateAimCorrection и getEffectiveMissStreak: серия, cap, сброс по позиции, без мутации', () => {
  assert.deepEqual(createAimCorrectionState(), { missStreak: 0, lastShotX: null });

  let state = createAimCorrectionState();
  assert.equal(getEffectiveMissStreak(state, 810), 0);

  state = updateAimCorrection(state, 810, false);
  assert.deepEqual(state, { missStreak: 1, lastShotX: 810 });
  assert.equal(getEffectiveMissStreak(state, 810), 1);

  const prev = state;
  const second = updateAimCorrection(state, 810, false);
  assert.deepEqual(prev, { missStreak: 1, lastShotX: 810 }, 'вход не мутируется');
  assert.notEqual(second, state);
  assert.deepEqual(second, { missStreak: 2, lastShotX: 810 });

  // Cap по AI_ERROR.maxMissStreak.
  let capped = { missStreak: AI_ERROR.maxMissStreak, lastShotX: 500 };
  const cappedNext = updateAimCorrection(capped, 500, false);
  assert.equal(cappedNext.missStreak, AI_ERROR.maxMissStreak);
  assert.equal(capped.missStreak, AI_ERROR.maxMissStreak);

  // Попадание сбрасывает серию.
  const hit = updateAimCorrection({ missStreak: 3, lastShotX: 500 }, 500, true);
  assert.deepEqual(hit, { missStreak: 0, lastShotX: 500 });
  assert.equal(getEffectiveMissStreak(hit, 500), 0);

  // Смена позиции строго больше positionResetDistance сбрасывает базу.
  const moved = updateAimCorrection({ missStreak: 3, lastShotX: 810 }, 817, false);
  assert.deepEqual(moved, { missStreak: 1, lastShotX: 817 });
  // Граница ровно positionResetDistance ещё не сбрасывает.
  const boundary = updateAimCorrection({ missStreak: 2, lastShotX: 810 }, 816, false);
  assert.deepEqual(boundary, { missStreak: 3, lastShotX: 816 });
  const justOver = updateAimCorrection({ missStreak: 2, lastShotX: 810 }, 816.01, false);
  assert.deepEqual(justOver, { missStreak: 1, lastShotX: 816.01 });

  // getEffectiveMissStreak: с чужой позиции пристрелка не действует.
  const saved = { missStreak: 3, lastShotX: 810 };
  assert.equal(getEffectiveMissStreak(saved, 810), 3);
  assert.equal(getEffectiveMissStreak(saved, 816), 3);
  assert.equal(getEffectiveMissStreak(saved, 816.5), 0);
  assert.equal(getEffectiveMissStreak(saved, 803.5), 0);
  assert.equal(getEffectiveMissStreak({ missStreak: -5, lastShotX: null }, 100), 0);
  assert.equal(getEffectiveMissStreak({ missStreak: 99, lastShotX: 100 }, 102), AI_ERROR.maxMissStreak);
  assert.equal(getEffectiveMissStreak({ missStreak: Number.NaN, lastShotX: 100 }, 100), 0);
  assert.deepEqual(saved, { missStreak: 3, lastShotX: 810 }, 'вход не мутируется');
});

test('chooseBotWeapon: порядок предпочтений архетипов, боезапас, Turn Delay, fallback', () => {
  assert.deepEqual(AI.weaponPreferences.sniper, ['shotgun', 'bazooka', 'grenade']);
  assert.deepEqual(AI.weaponPreferences.demolitionist, ['bazooka', 'grenade', 'shotgun']);
  assert.deepEqual(AI.weaponPreferences.loot_hunter, ['bazooka', 'shotgun', 'grenade']);
  assert.deepEqual(AI.weaponPreferences.aggressor, ['shotgun', 'bazooka', 'grenade']);

  const ammo = createWeaponAmmo(WEAPONS);
  assert.equal(ammo.bazooka, -1);
  assert.equal(ammo.shotgun, 2);
  assert.equal(chooseBotWeapon(sniper, WEAPONS, ammo, 1).id, 'shotgun');
  assert.equal(chooseBotWeapon(aggressor, WEAPONS, ammo, 1).id, 'shotgun');
  assert.equal(chooseBotWeapon(demolitionist, WEAPONS, ammo, 1).id, 'bazooka');
  assert.equal(chooseBotWeapon(lootHunter, WEAPONS, ammo, 1).id, 'bazooka');

  // Израсходованный дробовик → следующее оружие по предпочтениям.
  const noShotgun = { ...ammo, shotgun: 0 };
  assert.equal(chooseBotWeapon(sniper, WEAPONS, noShotgun, 1).id, 'bazooka');
  assert.equal(chooseBotWeapon(aggressor, WEAPONS, noShotgun, 1).id, 'bazooka');

  // Если базука недоступна (синтетический запас 0) — grenade по списку sniper.
  const noBazooka = { bazooka: 0, shotgun: 0, grenade: -1 };
  assert.equal(chooseBotWeapon(sniper, WEAPONS, noBazooka, 1).id, 'grenade');

  // Fallback: оружия из списка нет в списке доступных — первое доступное из weapons.
  const customWeapons = [
    shotgun,
    { ...bazooka, id: 'mortar', turnDelay: 2, ammo: 5 },
  ];
  const customProfile = { ...sniper, archetype: 'unknown' };
  const customAmmo = { shotgun: 0, mortar: 5 };
  assert.equal(chooseBotWeapon(customProfile, customWeapons, customAmmo, 1), undefined);
  assert.equal(chooseBotWeapon(customProfile, customWeapons, customAmmo, 2).id, 'mortar');

  // Turn Delay: оружие из предпочтений закрыто до указанного хода.
  const delayedShotgun = { ...shotgun, turnDelay: 2 };
  const delayedWeapons = [delayedShotgun, bazooka];
  assert.equal(chooseBotWeapon(sniper, delayedWeapons, { shotgun: 2, bazooka: -1 }, 1).id, 'bazooka');
  assert.equal(chooseBotWeapon(sniper, delayedWeapons, { shotgun: 2, bazooka: -1 }, 2).id, 'shotgun');

  // Пустой список оружия → undefined; аммо не мутируется.
  const ammoBefore = { ...ammo };
  assert.equal(chooseBotWeapon(sniper, [], ammo, 1), undefined);
  chooseBotWeapon(sniper, WEAPONS, ammo, 1);
  assert.deepEqual(ammo, ammoBefore);
});

test('getBotMuzzlePoint: совпадает с формулой getMuzzle в сцене (пивот, длина, поворот)', () => {
  assert.equal(TANK.barrelTipOffset, 4);
  const length = TANK.barrelLength + TANK.barrelTipOffset;

  const enemyZero = getBotMuzzlePoint('enemy', 810, 420, 0);
  assertClose(enemyZero.x, 810 - length, 1e-9);
  assertClose(enemyZero.y, 420 - TANK.turretPivotY, 1e-9);

  const enemyUp = getBotMuzzlePoint('enemy', 810, 420, 90);
  assertClose(enemyUp.x, 810, 1e-9);
  assertClose(enemyUp.y, 420 - TANK.turretPivotY - length, 1e-9);

  const playerZero = getBotMuzzlePoint('player', 150, 420, 0);
  assertClose(playerZero.x, 150 + length, 1e-9);
  assertClose(playerZero.y, 420 - TANK.turretPivotY, 1e-9);

  const playerUp = getBotMuzzlePoint('player', 150, 420, 90);
  assertClose(playerUp.x, 150, 1e-9);
  assertClose(playerUp.y, 420 - TANK.turretPivotY - length, 1e-9);

  // Наклон 30°: enemy ствол смотрит влево-вверх, player — вправо-вверх.
  const angle = 30;
  const rad = (angle * Math.PI) / 180;
  const enemy30 = getBotMuzzlePoint('enemy', 810, 420, angle);
  assertClose(enemy30.x, 810 + Math.cos(Math.PI + rad) * length, 1e-9);
  assertClose(enemy30.y, 420 - TANK.turretPivotY + Math.sin(Math.PI + rad) * length, 1e-9);
  const player30 = getBotMuzzlePoint('player', 150, 420, angle);
  assertClose(player30.x, 150 + Math.cos(-rad) * length, 1e-9);
  assertClose(player30.y, 420 - TANK.turretPivotY + Math.sin(-rad) * length, 1e-9);
});

test('getBotMuzzlePoint: hullTiltRad учитывает наклон корпуса, зеркальность P1/P2 сохраняется', () => {
  const tankX = 810;
  const tankY = 420;
  const tilt = 0.28;
  const angle = 35;
  const pivot = computeTurretPivotPoint({ tankX, tankY, hullTiltRad: tilt });
  const p1 = getBotMuzzlePoint('player', tankX, tankY, angle, tilt);
  const p2 = getBotMuzzlePoint('enemy', tankX, tankY, angle, tilt);

  assertClose(BARREL_LENGTH, 52, 1e-9, 'длина ствола совпадает с визуалом');
  assertClose(Math.hypot(p1.x - pivot.x, p1.y - pivot.y), BARREL_LENGTH, 1e-9);
  assertClose(Math.hypot(p2.x - pivot.x, p2.y - pivot.y), BARREL_LENGTH, 1e-9);
  assertClose(p2.x - pivot.x, -(p1.x - pivot.x), 1e-9, 'X-зеркальность от наклонённого пивота');
  assertClose(p2.y - pivot.y, p1.y - pivot.y, 1e-9, 'Y симметричен');

  const flat = getBotMuzzlePoint('player', tankX, tankY, angle, 0);
  assert.ok(Math.hypot(p1.x - flat.x, p1.y - flat.y) > 1, 'наклон меняет точку дула');
  assert.deepEqual(getBotMuzzlePoint('player', tankX, tankY, angle), flat, 'по умолчанию tilt=0');
  assert.deepEqual(
    getBotMuzzlePoint('player', tankX, tankY, angle, Number.NaN),
    flat,
    'мусорный tilt трактуется как 0',
  );
});

test('planBotShot: hullTiltRad на склоне не ломает планирование попадания', () => {
  const terrain = { isSolid: (x, y) => y >= 540 };
  const base = {
    weapon: bazooka,
    profile: { ...sniper, accuracyError: 0 },
    side: 'enemy',
    botX: 810,
    botY: 540,
    targetX: 150,
    targetY: 540 - TANK.hitOffsetY,
    barrels: [],
    crates: [],
    terrain,
    wind: 0,
    gravity: PROJECTILE.gravity,
    random: () => 0.5,
  };
  const flatPlan = planBotShot(base);
  const tiltedPlan = planBotShot({ ...base, hullTiltRad: 0.28 });

  assert.equal(flatPlan.targetKind, 'tank');
  assert.equal(tiltedPlan.targetKind, 'tank');
  assert.ok(tiltedPlan.expectedDamage > 0, 'наклонный план попадает по танку');
  assert.ok(tiltedPlan.angle >= AIM.minAngle && tiltedPlan.angle <= AIM.maxAngle);
  assert.ok(tiltedPlan.power >= AI.minPower && tiltedPlan.power <= AI.maxPower);
  assert.deepEqual(tiltedPlan, planBotShot({ ...base, hullTiltRad: 0.28 }), 'детерминирован');
});

test('planBotShot: базука находит попадание по танку на реальном рельефе, не мутирует маску', () => {
  const terrain = new TerrainMask();
  const botX = TANK.enemyX;
  const botY = terrain.surfaceYAt(botX);
  const target = targetCenterFromTerrain(terrain, TANK.playerX);

  const sampleXs = [36, TANK.playerX, 450, 600, TERRAIN.middleBumpX, 900, 1050, TANK.enemyX, WORLD_WIDTH - 36];
  const surfaceBefore = sampleXs.map((x) => terrain.surfaceYAt(x));
  const solidBefore = [];
  for (let x = 40; x < WORLD_WIDTH; x += 80) {
    for (let y = 300; y < 640; y += 40) solidBefore.push(terrain.isSolid(x, y));
  }
  const barrels = BARREL.positions.map((p) => ({
    x: p.x,
    y: terrain.surfaceYAt(p.x) - BARREL.height / 2,
    radius: BARREL.radius,
    alive: true,
  }));
  const barrelsBefore = JSON.stringify(barrels);
  const crates = [{ x: 520, y: terrain.surfaceYAt(520) - CRATE.height / 2, radius: CRATE.radius, alive: true }];
  const cratesBefore = JSON.stringify(crates);

  const started = performance.now();
  const plan = planBotShot({
    weapon: bazooka,
    profile: sniper,
    botX,
    botY,
    targetX: target.x,
    targetY: target.y,
    barrels,
    crates,
    terrain,
    wind: 0,
    gravity: PROJECTILE.gravity,
    random: () => 0.5,
  });
  const elapsedMs = performance.now() - started;

  assert.ok(elapsedMs < 50, `planBotShot занял ${elapsedMs.toFixed(2)} мс`);
  assert.equal(plan.targetKind, 'tank');
  assert.ok(
    Math.abs(TANK.enemyX - TANK.playerX) >= 800 &&
      Math.abs(TANK.enemyX - TANK.playerX) <= 1000,
    'стартовая дистанция на компактной карте ~900 px',
  );
  assert.equal(plan.targetBarrelIndex, -1);
  assert.equal(plan.baseAngle, plan.angle, 'random 0.5 → без шума');
  assert.equal(plan.basePower, plan.power);
  assert.ok(Number.isInteger(plan.angle) && Number.isInteger(plan.power));
  assert.ok(plan.angle >= AI.minAngle && plan.angle <= AI.maxAngle);
  assert.ok(plan.power >= AI.minPower && plan.power <= AI.maxPower);
  assert.ok(plan.expectedDamage > 0, 'ожидаемый урон должен быть > 0');
  assert.ok(plan.expectedScore > 0);
  assert.ok(plan.expectedScore <= plan.expectedDamage, 'score учитывает вес aggressionWeight');
  const impactDistance = Math.hypot(plan.impactX - target.x, plan.impactY - target.y);
  assert.ok(
    impactDistance <= TANK.hitRadius + 1e-6 || plan.expectedDamage >= 80,
    `точка падения ${impactDistance.toFixed(1)} px от цели`,
  );

  // Рельеф, бочки и ящики не мутированы.
  assert.deepEqual(sampleXs.map((x) => terrain.surfaceYAt(x)), surfaceBefore);
  const solidAfter = [];
  for (let x = 40; x < WORLD_WIDTH; x += 80) {
    for (let y = 300; y < 640; y += 40) solidAfter.push(terrain.isSolid(x, y));
  }
  assert.deepEqual(solidAfter, solidBefore);
  assert.equal(JSON.stringify(barrels), barrelsBefore);
  assert.equal(JSON.stringify(crates), cratesBefore);

  // Детерминизм при переданном random.
  const again = planBotShot({
    weapon: bazooka,
    profile: sniper,
    botX,
    botY,
    targetX: target.x,
    targetY: target.y,
    barrels,
    crates,
    terrain,
    wind: 0,
    gravity: PROJECTILE.gravity,
    random: () => 0.5,
  });
  assert.deepEqual(again, plan);
});

test('planBotShot: ветер учитывается в симуляции и меняет план на дальней дистанции', () => {
  const terrain = new TerrainMask();
  const botX = TANK.enemyX;
  const botY = terrain.surfaceYAt(botX);
  const target = targetCenterFromTerrain(terrain, TANK.playerX);
  const base = {
    weapon: bazooka,
    profile: sniper,
    botX,
    botY,
    targetX: target.x,
    targetY: target.y,
    barrels: [],
    crates: [],
    terrain,
    gravity: PROJECTILE.gravity,
    random: () => 0.5,
  };
  const headwind = planBotShot({ ...base, wind: 10 });
  const tailwind = planBotShot({ ...base, wind: -10 });
  const calm = planBotShot({ ...base, wind: 0 });

  // Стартовая дистанция ~900 px: все три плана должны реально доставать цель.
  assert.ok(headwind.expectedDamage > 0, `встречный ветер: ${JSON.stringify(headwind)}`);
  assert.ok(tailwind.expectedDamage > 0, `попутный ветер: ${JSON.stringify(tailwind)}`);
  assert.ok(calm.expectedDamage > 0, `штиль: ${JSON.stringify(calm)}`);

  // Ветер меняет дальность/точку падения: хотя бы один план отличается от штиля.
  const differs = (plan) =>
    plan.baseAngle !== calm.baseAngle ||
    plan.basePower !== calm.basePower ||
    Math.abs(plan.impactX - calm.impactX) > 1;
  assert.ok(
    differs(headwind) || differs(tailwind),
    'ветер ±10 должен влиять на план выстрела',
  );
  // Попутный ветер не требует большей силы, чем встречный.
  assert.ok(tailwind.basePower <= headwind.basePower, 'по ветру сила не больше, чем против');
});

test('planBotShot: на стартовой дистанции ~900 px базука поражает танк игрока', () => {
  const terrain = new TerrainMask();
  const botX = TANK.enemyX;
  const botY = terrain.surfaceYAt(botX);
  const target = targetCenterFromTerrain(terrain, TANK.playerX);
  assert.ok(
    Math.abs(botX - target.x) >= 800 && Math.abs(botX - target.x) <= 1000,
    'дистанция между танками ~900 px',
  );

  for (const wind of [0, 10, -10]) {
    const plan = planBotShot({
      weapon: bazooka,
      profile: sniper,
      botX,
      botY,
      targetX: target.x,
      targetY: target.y,
      barrels: [],
      crates: [],
      terrain,
      wind,
      gravity: PROJECTILE.gravity,
      random: () => 0.5,
    });
    assert.equal(plan.targetKind, 'tank');
    assert.ok(plan.expectedDamage > 0, `ветер ${wind}: план не достаёт цель`);
    const impactDistance = Math.hypot(plan.impactX - target.x, plan.impactY - target.y);
    assert.ok(
      impactDistance <= TANK.hitRadius + 1e-6 ||
        computeSplashDamage(bazooka, impactDistance) > 0,
      `ветер ${wind}: точка падения ${impactDistance.toFixed(1)} px от цели`,
    );
  }
});

test('planBotShot: граната учитывает рикошет и таймер (цель под навесом), баллистика — нет', () => {
  // Коридор под навесом: пол y ≥ 500, потолок 345..395 (x 100..700),
  // свисающая стена x 320..360 (y 395..465); цель под навесом слева.
  const terrain = {
    isSolid: (x, y) =>
      y >= 500 ||
      (x >= 100 && x <= 700 && y >= 345 && y <= 395) ||
      (x >= 320 && x <= 360 && y >= 395 && y <= 465),
  };
  const base = {
    profile: sniper,
    side: 'enemy',
    botX: 850,
    botY: 500,
    targetX: 150,
    targetY: 482,
    barrels: [],
    crates: [],
    terrain,
    wind: 0,
    gravity: PROJECTILE.gravity,
    random: () => 0.5,
  };

  const started = performance.now();
  const grenadePlan = planBotShot({ ...base, weapon: grenade });
  const elapsedMs = performance.now() - started;
  assert.ok(elapsedMs < 50, `граната: ${elapsedMs.toFixed(2)} мс`);
  assert.equal(grenadePlan.targetKind, 'tank');
  assert.equal(grenadePlan.expectedDamage, 684, 'граната докатывается/долетает до цели');
  const impactDistance = Math.hypot(
    grenadePlan.impactX - base.targetX,
    grenadePlan.impactY - base.targetY,
  );
  assert.ok(impactDistance <= TANK.hitRadius + 1e-6, `точка взрыва ${impactDistance.toFixed(1)} px`);

  // Базука (без рикошета) и та же граната без отскока/таймера цель не достают.
  const bazookaPlan = planBotShot({ ...base, weapon: bazooka });
  assert.equal(bazookaPlan.targetKind, 'tank');
  assert.equal(bazookaPlan.expectedDamage, 0);
  assert.equal(bazookaPlan.expectedScore, 0);

  const noBounce = { ...grenade, bounces: false, fuseTime: 0 };
  const noBouncePlan = planBotShot({ ...base, weapon: noBounce });
  assert.equal(noBouncePlan.expectedDamage, 0);
});

test('planBotShot: дробовик трассирует лучи и допускает отрицательный угол', () => {
  // Ступенька: слева (x < 700) земля ниже (y ≥ 520), справа — выше (y ≥ 500).
  const terrain = { isSolid: (x, y) => y >= (x < 700 ? 520 : 500) };
  const params = {
    weapon: shotgun,
    profile: sniper,
    side: 'enemy',
    botX: 810,
    botY: 500,
    targetX: 150,
    targetY: 502, // центр танка ниже дула → нужен угол вниз (отрицательный)
    barrels: [],
    crates: [],
    terrain,
    wind: 0,
    gravity: PROJECTILE.gravity,
    random: () => 0.5,
  };
  const started = performance.now();
  const plan = planBotShot(params);
  const elapsedMs = performance.now() - started;

  assert.ok(elapsedMs < 50, `дробовик: ${elapsedMs.toFixed(2)} мс`);
  assert.equal(plan.targetKind, 'tank');
  assert.ok(plan.baseAngle < 0, `ожидается отрицательный угол, получено ${plan.baseAngle}`);
  assert.ok(plan.baseAngle >= AIM.minAngleHitscan);
  assert.equal(plan.basePower, AI_BEHAVIOR.hitscanPower);
  assert.equal(plan.baseAngle, plan.angle);
  assert.ok(plan.expectedDamage >= shotgun.damage, 'хотя бы один луч попал в цель');
  assert.ok(plan.expectedDamage <= shotgun.damage * shotgun.projectilesCount);
  assert.ok(plan.expectedScore > 0);

  // Ошибка прицела хитскана не опускает угол ниже AIM.minAngleHitscan.
  const lowAim = planBotShot({
    ...params,
    profile: aggressor,
    random: () => 0,
  });
  assert.ok(lowAim.angle >= AIM.minAngleHitscan);
  assert.ok(Number.isInteger(lowAim.angle) && Number.isInteger(lowAim.power));
});

test('planBotShot: выбор цели — подрывник предпочитает бочку рядом с игроком, снайпер — танк', () => {
  const terrain = new TerrainMask();
  const botX = TANK.enemyX;
  const botY = terrain.surfaceYAt(botX);
  const target = targetCenterFromTerrain(terrain, 250);
  const barrels = [
    { x: 300, y: terrain.surfaceYAt(300) - BARREL.height / 2, radius: BARREL.radius, alive: true },
    { x: 690, y: terrain.surfaceYAt(690) - BARREL.height / 2, radius: BARREL.radius, alive: true },
  ];
  const base = {
    weapon: bazooka,
    botX,
    botY,
    targetX: target.x,
    targetY: target.y,
    barrels,
    crates: [],
    terrain,
    wind: 0,
    gravity: PROJECTILE.gravity,
    random: () => 0.5,
  };

  const demoPlan = planBotShot({ ...base, profile: demolitionist });
  assert.equal(demoPlan.targetKind, 'barrel');
  assert.equal(demoPlan.targetBarrelIndex, 0);
  assert.equal(demoPlan.targetX, barrels[0].x);
  assert.equal(demoPlan.targetY, barrels[0].y);
  const expectedBarrelDamage = computeSplashDamage(
    BARREL,
    Math.hypot(barrels[0].x - target.x, barrels[0].y - target.y),
  );
  assert.equal(demoPlan.expectedDamage, expectedBarrelDamage);
  assertClose(demoPlan.expectedScore, expectedBarrelDamage * demolitionist.hazardTargetWeight, 1e-9);

  const sniperPlan = planBotShot({ ...base, profile: sniper });
  assert.equal(sniperPlan.targetKind, 'tank');
  assert.equal(sniperPlan.targetBarrelIndex, -1);
  assert.equal(sniperPlan.expectedDamage, bazooka.damage, 'прямое попадание по танку');
  assertClose(sniperPlan.expectedScore, bazooka.damage * sniper.aggressionWeight, 1e-9);

  // Мёртвые/далёкие бочки не выбираются: подрывник тоже стреляет по танку.
  const deadBarrels = barrels.map((barrel) => ({ ...barrel, alive: false }));
  const demoNoBarrels = planBotShot({ ...base, profile: demolitionist, barrels: deadBarrels });
  assert.equal(demoNoBarrels.targetKind, 'tank');

  const farBarrels = [{ ...barrels[0], x: 700, y: barsY(terrain, 700) }];
  const demoFarBarrel = planBotShot({ ...base, profile: demolitionist, barrels: farBarrels });
  assert.equal(demoFarBarrel.targetKind, 'tank');
});

function barsY(terrain, x) {
  return terrain.surfaceYAt(x) - BARREL.height / 2;
}

test('planBotShot: ошибка прицела, пристрелка и фаза 2 уменьшают разброс; замер времени', () => {
  const terrain = new TerrainMask();
  const botX = TANK.enemyX;
  const botY = terrain.surfaceYAt(botX);
  const target = targetCenterFromTerrain(terrain, TANK.playerX);
  const base = {
    weapon: bazooka,
    botX,
    botY,
    targetX: target.x,
    targetY: target.y,
    barrels: [],
    crates: [],
    terrain,
    wind: 0,
    gravity: PROJECTILE.gravity,
  };

  const phase1 = planBotShot({ ...base, profile: sniper, missStreak: 0, random: () => 1 });
  const phase1Miss = planBotShot({ ...base, profile: sniper, missStreak: 1, random: () => 1 });
  const phase2 = planBotShot({
    ...base,
    profile: getPhaseProfile(sniper, 2),
    missStreak: 0,
    random: () => 1,
  });
  const phase2Miss = planBotShot({
    ...base,
    profile: getPhaseProfile(sniper, 2),
    missStreak: 1,
    random: () => 1,
  });

  assert.equal(phase1.errorScale, 1);
  assert.equal(phase1Miss.errorScale, 0.5);
  assert.equal(phase2.errorScale, 1);
  assert.equal(phase2Miss.errorScale, 0.5);
  assertClose(phase1Miss.angleError, phase1.angleError * 0.5, 1e-9);
  assertClose(phase2.angleError, phase1.angleError * AI_PHASE.phaseTwoAccuracyErrorScale, 1e-9);
  assertClose(phase2Miss.angleError, phase1.angleError * 0.5 * AI_PHASE.phaseTwoAccuracyErrorScale, 1e-9);
  assert.ok(Math.abs(phase2.angleError) < Math.abs(phase1.angleError));
  assert.ok(Math.abs(phase1Miss.angleError) < Math.abs(phase1.angleError));
  assert.equal(phase1.baseAngle, phase1Miss.baseAngle, 'идеальный план одинаков');
  assert.equal(phase1.basePower, phase1Miss.basePower);

  // Замер времени расчёта на реальной маске с бочками и ящиками (ориентир ≤ 5 мс, тест < 50 мс).
  const barrels = BARREL.positions.map((p) => ({
    x: p.x,
    y: terrain.surfaceYAt(p.x) - BARREL.height / 2,
    radius: BARREL.radius,
    alive: true,
  }));
  const crates = [
    { x: 250, y: terrain.surfaceYAt(250) - CRATE.height / 2, radius: CRATE.radius, alive: true },
    { x: 520, y: terrain.surfaceYAt(520) - CRATE.height / 2, radius: CRATE.radius, alive: true },
  ];
  const timedParams = {
    ...base,
    profile: demolitionist,
    barrels,
    crates,
    wind: 4,
    random: () => 0.5,
  };
  // Прогрев JIT, затем серия замеров.
  planBotShot(timedParams);
  let maxMs = 0;
  for (let i = 0; i < 10; i += 1) {
    const started = performance.now();
    planBotShot(timedParams);
    maxMs = Math.max(maxMs, performance.now() - started);
  }
  assert.ok(maxMs < 50, `максимальный расчёт ${maxMs.toFixed(2)} мс`);
});

test('planBotMove: охотник за лутом идёт к ближайшему ящику в пределах топлива', () => {
  const terrain = new TerrainMask();
  const botX = 810;
  const botY = terrain.surfaceYAt(botX);
  const base = {
    profile: lootHunter,
    botX,
    botY,
    playerX: 150,
    playerY: terrain.surfaceYAt(150),
    surfaceYAt: (x) => terrain.surfaceYAt(x),
  };

  // Ящик в пределах досягаемости: подходит и останавливается внутри радиуса подбора.
  const near = planBotMove({ ...base, crates: [{ x: 700, y: 400, alive: true, landed: true }] });
  assert.equal(near.reason, 'loot');
  assert.ok(near.distance > 0);
  assert.ok(near.distance <= AI_BEHAVIOR.defaultMoveDistance);
  assert.equal(near.distance, Math.abs(near.targetX - botX));
  assert.ok(near.targetX < botX, 'движется влево к ящику');
  assert.ok(Math.abs(near.targetX - 700) <= CRATE.pickupRadius);

  // Ящик дальше топлива: проходит максимум топлива, не дальше.
  const far = planBotMove({ ...base, crates: [{ x: 300, alive: true, landed: true }] });
  assert.equal(far.reason, 'loot');
  assert.equal(far.distance, AI_BEHAVIOR.defaultMoveDistance);
  assert.equal(AI_BEHAVIOR.defaultMoveDistance, MOVEMENT.maxFuel / MOVEMENT.fuelPerPixel);
  assert.equal(far.targetX, botX - AI_BEHAVIOR.defaultMoveDistance);
  assert.ok(Math.abs(far.targetX - 300) > CRATE.pickupRadius);

  // Уже в зоне подбора — не двигается.
  const inZone = planBotMove({ ...base, crates: [{ x: 815, alive: true, landed: true }] });
  assert.equal(inZone.reason, 'loot');
  assert.equal(inZone.distance, 0);
  assert.equal(inZone.targetX, botX);

  // Ближайший из нескольких ящиков; мёртвые и падающие игнорируются.
  const multiple = planBotMove({
    ...base,
    crates: [
      { x: 760, alive: true, landed: true },
      { x: 500, alive: true, landed: true },
      { x: 800, alive: false, landed: true },
      { x: 805, alive: true, landed: false },
    ],
  });
  assert.equal(multiple.reason, 'loot');
  assert.ok(Math.abs(multiple.targetX - 760) <= CRATE.pickupRadius, 'идёт к ближайшему ящику (760)');

  // Нет приземлённых живых ящиков — остаётся на месте.
  const noCrates = planBotMove({ ...base, crates: [{ x: 700, alive: true, landed: false }] });
  assert.equal(noCrates.distance, 0);
  assert.equal(noCrates.targetX, botX);
  assert.equal(noCrates.reason, 'hold');
  assert.equal(planBotMove({ ...base, crates: [] }).reason, 'hold');

  // Границы карты и пользовательские границы соблюдаются.
  const customBounds = planBotMove({
    ...base,
    botX: 850,
    botY: terrain.surfaceYAt(850),
    crates: [{ x: 700, alive: true, landed: true }],
    maxX: 700,
    minX: 100,
  });
  assert.ok(customBounds.targetX <= 700);
  assert.equal(customBounds.targetX, 700);
  assert.equal(customBounds.distance, Math.abs(700 - 850));

  // Входные данные не мутируются.
  const cratesInput = [{ x: 700, y: 400, alive: true, landed: true }];
  const snapshot = JSON.stringify(cratesInput);
  planBotMove({ ...base, crates: cratesInput });
  assert.equal(JSON.stringify(cratesInput), snapshot);
});

test('planBotMove: снайпер ищет возвышенность/дистанцию, агрессор сближается, подрывник стоит', () => {
  const terrain = new TerrainMask();
  const botX = TANK.enemyX;
  const botY = terrain.surfaceYAt(botX);
  const playerX = TANK.playerX;

  // Снайпер на левом склоне правого холма (x = enemyX - 160) двигается к вершине: выше и дальше от игрока.
  const hillStartX = TANK.enemyX - 160;
  const hillStartY = terrain.surfaceYAt(hillStartX);
  const sniperFromSlope = planBotMove({
    profile: sniper,
    botX: hillStartX,
    botY: hillStartY,
    playerX,
    playerY: terrain.surfaceYAt(playerX),
    surfaceYAt: (x) => terrain.surfaceYAt(x),
  });
  assert.equal(sniperFromSlope.reason, 'sniper');
  assert.ok(sniperFromSlope.distance > 0);
  assert.ok(sniperFromSlope.distance <= AI_BEHAVIOR.defaultMoveDistance);
  assert.ok(sniperFromSlope.targetX > hillStartX);
  assert.ok(
    terrain.surfaceYAt(sniperFromSlope.targetX) < hillStartY,
    'новая позиция выше (меньше surfaceY)',
  );
  assert.ok(
    Math.abs(sniperFromSlope.targetX - playerX) > Math.abs(hillStartX - playerX),
    'дистанция до игрока больше',
  );

  // Из центральной возвышенности снайпер уходит вправо, увеличивая дистанцию в пределах топлива.
  const sniperFromBump = planBotMove({
    profile: sniper,
    botX: TERRAIN.middleBumpX,
    botY: terrain.surfaceYAt(TERRAIN.middleBumpX),
    playerX,
    playerY: terrain.surfaceYAt(playerX),
    surfaceYAt: (x) => terrain.surfaceYAt(x),
  });
  assert.equal(sniperFromBump.reason, 'sniper');
  assert.ok(sniperFromBump.targetX > TERRAIN.middleBumpX);
  assert.ok(sniperFromBump.distance <= AI_BEHAVIOR.defaultMoveDistance);

  // На вершине правого холма небольшой выигрыш от сдвига меньше порога — не дёргается.
  const sniperHold = planBotMove({
    profile: sniper,
    botX,
    botY,
    playerX,
    playerY: terrain.surfaceYAt(playerX),
    surfaceYAt: (x) => terrain.surfaceYAt(x),
    maxDistance: 10,
  });
  assert.equal(sniperHold.reason, 'hold');
  assert.equal(sniperHold.distance, 0);
  assert.equal(sniperHold.targetX, botX);

  // Маленький выигрыш меньше порога — остаётся на месте.
  const sniperTiny = planBotMove({
    profile: sniper,
    botX: 500,
    botY: 500,
    playerX: 100,
    playerY: 500,
    surfaceYAt: () => 500,
    maxDistance: 20,
  });
  assert.equal(sniperTiny.reason, 'hold');
  assert.equal(sniperTiny.distance, 0);

  // Синтетический склон: вправо выше и дальше от игрока слева → идёт вправо на весь запас.
  const sniperSlope = planBotMove({
    profile: sniper,
    botX: 500,
    botY: 500,
    playerX: 100,
    playerY: 500,
    surfaceYAt: (x) => 550 - 0.1 * x,
    maxDistance: 120,
  });
  assert.equal(sniperSlope.reason, 'sniper');
  assert.equal(sniperSlope.targetX, 620);
  assert.equal(sniperSlope.distance, 120);

  // Агрессор: сокращает дистанцию на весь запас, но не ближе aggressorStopDistance.
  const aggressorPlan = planBotMove({
    profile: aggressor,
    botX,
    botY,
    playerX: 150,
    playerY: terrain.surfaceYAt(150),
    surfaceYAt: (x) => terrain.surfaceYAt(x),
  });
  assert.equal(aggressorPlan.reason, 'aggressor');
  assert.equal(aggressorPlan.distance, AI_BEHAVIOR.defaultMoveDistance);
  assert.equal(aggressorPlan.targetX, botX - AI_BEHAVIOR.defaultMoveDistance);

  const aggressorStop = planBotMove({
    profile: aggressor,
    botX: 300,
    botY: 500,
    playerX: 150,
    playerY: 500,
    surfaceYAt: () => 500,
    maxDistance: 500,
  });
  assert.equal(aggressorStop.reason, 'aggressor');
  assert.equal(aggressorStop.distance, 300 - 150 - AI_BEHAVIOR.aggressorStopDistance);
  assert.equal(aggressorStop.targetX, 150 + AI_BEHAVIOR.aggressorStopDistance);

  // Уже на дистанции остановки — не двигается.
  const aggressorClose = planBotMove({
    profile: aggressor,
    botX: 250,
    botY: 500,
    playerX: 150,
    playerY: 500,
    surfaceYAt: () => 500,
  });
  assert.equal(aggressorClose.reason, 'hold');
  assert.equal(aggressorClose.distance, 0);

  // Подрывник остаётся на месте (выбирает цель-бочку при стрельбе).
  const demoPlan = planBotMove({
    profile: demolitionist,
    botX,
    botY,
    playerX: 150,
    playerY: terrain.surfaceYAt(150),
    crates: [{ x: 700, alive: true, landed: true }],
    surfaceYAt: (x) => terrain.surfaceYAt(x),
  });
  assert.equal(demoPlan.reason, 'hold');
  assert.equal(demoPlan.distance, 0);
  assert.equal(demoPlan.targetX, botX);
});

test('planBotMove: границы, нулевой топлив, воздух и защита от мусора', () => {
  const terrain = new TerrainMask();
  const botX = 810;
  const botY = terrain.surfaceYAt(botX);
  const base = {
    profile: aggressor,
    botX,
    botY,
    playerX: 150,
    playerY: terrain.surfaceYAt(150),
    surfaceYAt: (x) => terrain.surfaceYAt(x),
  };

  // Границы карты: не выходит за minX/maxX.
  const leftBound = planBotMove({ ...base, minX: 700, maxX: 900 });
  assert.equal(leftBound.targetX, 700);
  assert.equal(leftBound.distance, botX - 700);

  // Нулевой/отрицательный/NaN запас топлива → без движения.
  for (const maxDistance of [0, -10, Number.NaN]) {
    const plan = planBotMove({ ...base, maxDistance });
    assert.equal(plan.distance, 0);
    assert.equal(plan.targetX, botX);
    assert.equal(plan.reason, 'no_fuel');
  }

  // Танк в воздухе (флаг или root.y выше поверхности) → движение не планируется.
  const airborneFlag = planBotMove({ ...base, airborne: true });
  assert.equal(airborneFlag.reason, 'airborne');
  assert.equal(airborneFlag.distance, 0);
  const airborneHeight = planBotMove({ ...base, botY: botY - 12 });
  assert.equal(airborneHeight.reason, 'airborne');
  assert.equal(airborneHeight.distance, 0);
  assert.equal(airborneHeight.targetX, botX);

  // Допуск по высоте: небольшое отличие в пределах допуска не считается воздухом.
  const grounded = planBotMove({ ...base, botY: botY - 1 });
  assert.equal(grounded.reason, 'aggressor');

  // Входной профиль не изменяется.
  const profileBefore = { ...aggressor };
  planBotMove(base);
  assert.deepEqual(aggressor, profileBefore);
});

test('planBotMove: бот вне поля планирует только внутрь и не длиннее maxDistance', () => {
  const terrain = new TerrainMask();
  const surfaceYAt = (x) => terrain.surfaceYAt(x);
  const leftOutsideX = MOVEMENT.minX - 90;
  const rightOutsideX = MOVEMENT.maxX + 90;
  const lootBase = {
    profile: lootHunter,
    playerX: 800,
    playerY: terrain.surfaceYAt(800),
    surfaceYAt,
  };

  // Снаружи слева, ящик ещё дальше наружу: план не уводит бота левее.
  const lootOutward = planBotMove({
    ...lootBase,
    botX: leftOutsideX,
    botY: terrain.surfaceYAt(leftOutsideX),
    crates: [{ x: 20, alive: true, landed: true }],
  });
  assert.equal(lootOutward.reason, 'loot');
  assert.equal(lootOutward.targetX, leftOutsideX);
  assert.equal(lootOutward.distance, 0);

  // Мало топлива: ровно maxDistance внутрь, без рывка до minX.
  const lootPartial = planBotMove({
    ...lootBase,
    botX: leftOutsideX,
    botY: terrain.surfaceYAt(leftOutsideX),
    crates: [{ x: 600, alive: true, landed: true }],
    maxDistance: 40,
  });
  assert.equal(lootPartial.reason, 'loot');
  assert.equal(lootPartial.targetX, leftOutsideX + 40);
  assert.ok(lootPartial.targetX < MOVEMENT.minX, 'ещё не дошёл до поля');
  assert.equal(lootPartial.distance, 40);

  // Полный запас: движение внутрь в поле на весь maxDistance, без рывка.
  const lootBoundary = planBotMove({
    ...lootBase,
    botX: leftOutsideX,
    botY: terrain.surfaceYAt(leftOutsideX),
    crates: [{ x: 600, alive: true, landed: true }],
  });
  assert.equal(lootBoundary.reason, 'loot');
  assert.equal(lootBoundary.targetX, leftOutsideX + AI_BEHAVIOR.defaultMoveDistance);
  assert.ok(lootBoundary.targetX >= MOVEMENT.minX);
  assert.equal(lootBoundary.distance, AI_BEHAVIOR.defaultMoveDistance);

  // Агрессор снаружи слева: игрок внутри — шаг внутрь не длиннее топлива.
  const aggressorPartial = planBotMove({
    profile: aggressor,
    botX: leftOutsideX,
    botY: terrain.surfaceYAt(leftOutsideX),
    playerX: 800,
    playerY: terrain.surfaceYAt(800),
    surfaceYAt,
    maxDistance: 30,
  });
  assert.equal(aggressorPartial.reason, 'aggressor');
  assert.equal(aggressorPartial.targetX, leftOutsideX + 30);
  assert.equal(aggressorPartial.distance, 30);

  // Игрок ещё дальше наружу — бот не планирует движение наружу.
  const aggressorOutward = planBotMove({
    profile: aggressor,
    botX: leftOutsideX,
    botY: terrain.surfaceYAt(leftOutsideX),
    playerX: 20,
    playerY: terrain.surfaceYAt(20),
    surfaceYAt,
    maxDistance: 150,
  });
  assert.equal(aggressorOutward.reason, 'hold');
  assert.equal(aggressorOutward.targetX, leftOutsideX);
  assert.equal(aggressorOutward.distance, 0);

  // Зеркально снаружи справа.
  const rightPartial = planBotMove({
    profile: aggressor,
    botX: rightOutsideX,
    botY: terrain.surfaceYAt(rightOutsideX),
    playerX: 500,
    playerY: terrain.surfaceYAt(500),
    surfaceYAt,
    maxDistance: 50,
  });
  assert.equal(rightPartial.reason, 'aggressor');
  assert.equal(rightPartial.targetX, rightOutsideX - 50);
  assert.ok(rightPartial.targetX > MOVEMENT.maxX, 'ещё не дошёл до поля');
  assert.equal(rightPartial.distance, 50);

  const rightLootOutward = planBotMove({
    ...lootBase,
    botX: rightOutsideX,
    botY: terrain.surfaceYAt(rightOutsideX),
    crates: [{ x: WORLD_WIDTH - 20, alive: true, landed: true }],
  });
  assert.equal(rightLootOutward.reason, 'loot');
  assert.equal(rightLootOutward.targetX, rightOutsideX);
  assert.equal(rightLootOutward.distance, 0);

  const rightBoundary = planBotMove({
    ...lootBase,
    botX: rightOutsideX,
    botY: terrain.surfaceYAt(rightOutsideX),
    crates: [{ x: 600, alive: true, landed: true }],
  });
  assert.equal(rightBoundary.reason, 'loot');
  assert.equal(rightBoundary.targetX, rightOutsideX - AI_BEHAVIOR.defaultMoveDistance);
  assert.ok(rightBoundary.targetX <= MOVEMENT.maxX);
  assert.equal(rightBoundary.distance, AI_BEHAVIOR.defaultMoveDistance);

  // Снайпер снаружи не ломается: план не длиннее топлива и не наружу.
  const sniperOutside = planBotMove({
    profile: sniper,
    botX: leftOutsideX,
    botY: terrain.surfaceYAt(leftOutsideX),
    playerX: 150,
    playerY: terrain.surfaceYAt(150),
    surfaceYAt,
  });
  assert.ok(sniperOutside.distance <= AI_BEHAVIOR.defaultMoveDistance);
  assert.ok(sniperOutside.targetX >= leftOutsideX, 'не уходит наружу дальше текущей позиции');
  assert.ok(sniperOutside.targetX <= leftOutsideX + AI_BEHAVIOR.defaultMoveDistance);
});
