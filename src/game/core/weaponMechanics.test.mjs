// Unit-тесты чистых механик уникального оружия (ТЗ C.2, node --test).
// Запуск: npm test / node --test src/game/core/weaponMechanics.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { BATTLE_WEAPONS, getWeaponConfig } from '../configs/weapons.ts';
import { WEAPON_MECHANICS, WORLD_WIDTH } from '../constants.ts';
import { computeLaunchVelocity } from './ballistics.ts';
import {
  applyFreezeTurns,
  clampStrikeTargetX,
  computeBombDropXs,
  computeFireZoneDamage,
  computeFireZoneRadius,
  computeMineTriggerRadius,
  computePiercePoint,
  computeQuakeCollapse,
  computeSalvoVelocities,
  findCeilingBottomY,
  findGroundBelow,
  getBehaviorCraterMultiplier,
  getBombImpactY,
  getFireZoneFlameXs,
  getFreezeFuelMultiplier,
  getStrikePointCount,
  getWeaponLaunchVelocity,
  isHomingActive,
  isInFireZone,
  isMineTriggered,
  isVerticalStrikeBehavior,
  predictImpact,
  predictImpactX,
  resolveVerticalStrikeY,
  shouldSettleMine,
  stepHoming,
  tickFireZone,
  tickFreezeTurns,
  withCraterMultiplier,
} from './weaponMechanics.ts';

function assertClose(actual, expected, epsilon = 1e-6, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

function flatTerrain(surfaceY = 500) {
  return { isSolid: (_x, y) => y >= surfaceY };
}

function caveTerrain(ceilingBottom = 40, surfaceY = 500) {
  return { isSolid: (_x, y) => y >= surfaceY || y <= ceilingBottom };
}

test('isVerticalStrikeBehavior: сверху падают только авиаудары/штормы/метеор/шквал', () => {
  for (const behavior of ['airstrike', 'firestorm', 'blizzard', 'meteor', 'barrage']) {
    assert.equal(isVerticalStrikeBehavior(behavior), true, behavior);
  }
  for (const behavior of [
    undefined,
    'standard',
    'mortar',
    'laser',
    'ice_shell',
    'mine',
    'napalm',
    'bunker_buster',
    'earthquake',
    'rocket_salvo',
    'homing_rocket',
  ]) {
    assert.equal(isVerticalStrikeBehavior(behavior), false, String(behavior));
  }
});

test('все 15 новых пушек имеют ожидаемое поведение behavior', () => {
  const expected = {
    airstrike: 'airstrike',
    mortar: 'mortar',
    laser: 'laser',
    ice_shell: 'ice_shell',
    frost_mine: 'mine',
    blizzard: 'blizzard',
    napalm: 'napalm',
    firestorm: 'firestorm',
    meteor: 'meteor',
    bunker_buster: 'bunker_buster',
    heavy_mine: 'mine',
    earthquake: 'earthquake',
    rocket_salvo: 'rocket_salvo',
    homing_rocket: 'homing_rocket',
    barrage: 'barrage',
  };
  assert.equal(BATTLE_WEAPONS.length, 18);
  for (const [id, behavior] of Object.entries(expected)) {
    const weapon = getWeaponConfig(id);
    assert.ok(weapon, id);
    assert.equal(weapon.behavior, behavior, id);
  }
});

test('getWeaponLaunchVelocity: миномёт круче и ближе, остальные — обычный запуск', () => {
  const normal = getWeaponLaunchVelocity('player', 45, 60, 'standard');
  const base = computeLaunchVelocity('player', 45, 60);
  assertClose(normal.vx, base.vx);
  assertClose(normal.vy, base.vy);

  const mortar = getWeaponLaunchVelocity('player', 45, 60, 'mortar');
  assertClose(mortar.vx, base.vx * WEAPON_MECHANICS.mortarForwardMultiplier);
  assertClose(mortar.vy, base.vy * WEAPON_MECHANICS.mortarLiftMultiplier);
  assert.ok(Math.abs(mortar.vy) > Math.abs(base.vy), 'дуга круче вверх');
  assert.ok(Math.abs(mortar.vx) < Math.abs(base.vx), 'горизонталь медленнее');

  const enemyMortar = getWeaponLaunchVelocity('enemy', 45, 60, 'mortar');
  assert.ok(enemyMortar.vx < 0, 'враг стреляет влево');
  assert.ok(enemyMortar.vy < 0, 'враг стреляет вверх');
  assertClose(
    Math.abs(enemyMortar.vx),
    Math.abs(base.vx) * WEAPON_MECHANICS.mortarForwardMultiplier,
  );
});

test('computeSalvoVelocities: веер из 3 ракет симметричен, центр без замедления', () => {
  const salvo = computeSalvoVelocities('player', 50, 50, 3, 8);
  assert.equal(salvo.length, 3);
  assertClose(salvo[0].angleDeg, 46);
  assertClose(salvo[1].angleDeg, 50);
  assertClose(salvo[2].angleDeg, 54);

  const base = computeLaunchVelocity('player', 50, 50);
  assertClose(salvo[1].vx, base.vx);
  assertClose(salvo[1].vy, base.vy);

  const baseSpeed = Math.hypot(base.vx, base.vy);
  for (const sideRocket of [salvo[0], salvo[2]]) {
    const speed = Math.hypot(sideRocket.vx, sideRocket.vy);
    assertClose(speed, baseSpeed * WEAPON_MECHANICS.salvoOuterSpeedScale, 1e-5);
  }
  assert.ok(salvo[0].vy > salvo[2].vy, 'крайние ракеты расходятся по углу');

  const single = computeSalvoVelocities('player', 50, 50, 1, 8);
  assert.equal(single.length, 1);
  assertClose(single[0].vx, base.vx);
  assertClose(single[0].vy, base.vy);

  const enemy = computeSalvoVelocities('enemy', 50, 50, 3, 8);
  assert.ok(enemy[1].vx < 0, 'вражеский залп зеркален');
});

test('predictImpact: баллистика без ветра находит точку падения на рельефе', () => {
  const terrain = flatTerrain(500);
  const low = predictImpact(100, 100, 'player', 30, 30, terrain);
  const high = predictImpact(100, 100, 'player', 30, 40, terrain);
  assert.equal(low.hit, true);
  assert.equal(high.hit, true);
  assert.ok(low.y >= 500 && low.y < 530, `y=${low.y}`);
  assert.ok(high.x > low.x, 'сильнее выстрел — дальше падение');
  assert.ok(predictImpactX(100, 100, 'player', 30, 40, terrain) > 100);

  const enemy = predictImpact(WORLD_WIDTH - 100, 100, 'enemy', 30, 35, terrain);
  assert.equal(enemy.hit, true);
  assert.ok(enemy.x > 0 && enemy.x < WORLD_WIDTH - 100, 'выстрел врага летит влево');

  // Слишком сильный выстрел улетает за карту — не зависает, hit=false и клип по WORLD_WIDTH.
  const overshoot = predictImpact(100, 100, 'player', 30, 100, terrain);
  assert.equal(overshoot.hit, false);
  assert.equal(overshoot.x, WORLD_WIDTH);

  // Симуляция не улетает в бесконечность даже при малом числе шагов.
  const capped = predictImpact(100, 100, 'player', 45, 100, terrain, { maxSteps: 2 });
  assert.equal(capped.hit, false);
});

test('computeBombDropXs: бомбы раскладываются вокруг цели с шагом от радиуса', () => {
  const xs5 = computeBombDropXs(480, 5, 100);
  assert.deepEqual(xs5, [330, 405, 480, 555, 630]);

  const xs3 = computeBombDropXs(480, 3, 80);
  assert.deepEqual(xs3, [420, 480, 540]);

  assert.deepEqual(computeBombDropXs(480, 1, 120), [480]);

  const clamped = computeBombDropXs(60, 3, 100);
  assert.equal(clamped[0], WEAPON_MECHANICS.bombTargetMinX);
  assert.equal(clamped[1], 60);
  assert.equal(clamped[2], 135);

  const custom = computeBombDropXs(950, 3, 200, 10, 900);
  assert.deepEqual(custom, [800, 900, 900]);

  const nearRightEdge = computeBombDropXs(WORLD_WIDTH - 60, 3, 100);
  assert.equal(nearRightEdge[2], WEAPON_MECHANICS.bombTargetMaxX);
  assert.ok(nearRightEdge.every((x) => x <= WORLD_WIDTH));
});

test('потолок пещер: findCeilingBottomY и getBombImpactY', () => {
  const cave = caveTerrain(40, 500);
  assert.equal(findCeilingBottomY(cave, 400, 500), 40);
  assert.equal(findCeilingBottomY(flatTerrain(500), 400, 500), null);
  assert.equal(findCeilingBottomY(cave, 400, 20), null, 'старт выше кромки — потолка нет');

  assert.equal(getBombImpactY(cave, 400, 500, false), 40, 'бомба бьётся о потолок');
  assert.equal(getBombImpactY(cave, 400, 500, true), 500, 'пробой потолка игнорирует его');
  assert.equal(getBombImpactY(flatTerrain(500), 400, 500, false), 500);

  assert.equal(findGroundBelow(cave, 400, 40), 500);
  assert.equal(findGroundBelow(flatTerrain(500), 400, 200), 500);
  assert.equal(
    findGroundBelow(caveTerrain(40, 700), 400, 40),
    640,
    'под потолком нет грунта — дно карты',
  );

  // Реальная карта: surfaceYAt в пещере возвращает верх потолка (0), грунт ниже.
  const caveResult = resolveVerticalStrikeY(cave, 400, 0, false);
  assert.equal(caveResult.ceilingY, 40);
  assert.equal(caveResult.groundY, 500);
  assert.equal(caveResult.impactY, 40, 'бомба взрывается о потолок');
  assert.equal(caveResult.kind, 'ceiling');

  const cavePierce = resolveVerticalStrikeY(cave, 400, 0, true);
  assert.equal(cavePierce.ceilingY, 40);
  assert.equal(cavePierce.impactY, 500, 'пробой долетает до грунта');
  assert.equal(cavePierce.kind, 'ground');

  const openResult = resolveVerticalStrikeY(flatTerrain(500), 400, 500, false);
  assert.equal(openResult.ceilingY, null);
  assert.equal(openResult.groundY, 500);
  assert.equal(openResult.impactY, 500);
  assert.equal(openResult.kind, 'ground');

  // Колонка, залитая грунтом до низа (кислота внизу), — не потолок, но и не impactY=0.
  const columnTerrain = { isSolid: (_x, y) => y < 616 };
  const noCave = resolveVerticalStrikeY(columnTerrain, 400, 0, false);
  assert.equal(noCave.ceilingY, null);
  assert.ok(noCave.impactY > 0 && Number.isFinite(noCave.impactY));

  // Пещера с поднятой кислотой выше пола: удар по своду, а с пробоем — по воде.
  const caveAcid = resolveVerticalStrikeY(cave, 400, 0, false, 460);
  assert.equal(caveAcid.impactY, 40);
  assert.equal(caveAcid.kind, 'ceiling');
  const caveAcidPierce = resolveVerticalStrikeY(cave, 400, 0, true, 460);
  assert.equal(caveAcidPierce.impactY, 460, 'нет сухого грунта — ватерлиния кислоты');
  assert.equal(caveAcidPierce.kind, 'water');
  assert.equal(caveAcidPierce.groundY, 460);

  // Пещера без грунта под сводом (дно карты): с пробоем — вода/дно, не 0.
  const caveNoFloor = { isSolid: (_x, y) => y <= 40 };
  const noFloor = resolveVerticalStrikeY(caveNoFloor, 400, 0, false, 460);
  assert.equal(noFloor.impactY, 40);
  assert.equal(noFloor.kind, 'ceiling');
  const noFloorPierce = resolveVerticalStrikeY(caveNoFloor, 400, 0, true, 460);
  assert.equal(noFloorPierce.impactY, 460);
  assert.equal(noFloorPierce.kind, 'water');
});

test('resolveVerticalStrikeY: пустая колонка и затопленный грунт дают ватерлинию кислоты', () => {
  const emptyTerrain = { isSolid: () => false };
  const empty = resolveVerticalStrikeY(emptyTerrain, 400, 640, false, 616);
  assert.equal(empty.ceilingY, null);
  assert.equal(empty.impactY, 616);
  assert.equal(empty.groundY, 616);
  assert.equal(empty.kind, 'water');

  const submerged = resolveVerticalStrikeY(flatTerrain(620), 400, 620, false, 616);
  assert.equal(submerged.impactY, 616);
  assert.equal(submerged.kind, 'water');

  const submergedPierce = resolveVerticalStrikeY(flatTerrain(620), 400, 620, true, 616);
  assert.equal(submergedPierce.impactY, 616);
  assert.equal(submergedPierce.kind, 'water');

  const nonFinite = resolveVerticalStrikeY(
    flatTerrain(500),
    Number.NaN,
    Number.POSITIVE_INFINITY,
    false,
    Number.NaN,
  );
  assert.ok(Number.isFinite(nonFinite.impactY) && nonFinite.impactY > 0);
  assert.equal(nonFinite.kind, 'water');

  // Вода/дно с некорректной ватерлинией: impactY остаётся конечным и положительным.
  const badWaterline = resolveVerticalStrikeY(
    emptyTerrain,
    Number.POSITIVE_INFINITY,
    640,
    false,
    -50,
  );
  assert.ok(Number.isFinite(badWaterline.impactY) && badWaterline.impactY >= 1);
});

test('clampStrikeTargetX и getStrikePointCount: границы точек и числа целей', () => {
  assert.equal(clampStrikeTargetX(-100), WEAPON_MECHANICS.bombTargetMinX);
  assert.equal(clampStrikeTargetX(0), WEAPON_MECHANICS.bombTargetMinX);
  assert.equal(clampStrikeTargetX(400), 400);
  assert.equal(clampStrikeTargetX(WORLD_WIDTH), WEAPON_MECHANICS.bombTargetMaxX);
  assert.equal(clampStrikeTargetX(99999), WEAPON_MECHANICS.bombTargetMaxX);
  const mid = (WEAPON_MECHANICS.bombTargetMinX + WEAPON_MECHANICS.bombTargetMaxX) / 2;
  assert.equal(clampStrikeTargetX(Number.NaN), mid);
  assert.equal(clampStrikeTargetX(Number.POSITIVE_INFINITY), mid);
  assert.equal(clampStrikeTargetX(Number.NEGATIVE_INFINITY), mid);

  assert.equal(getStrikePointCount(getWeaponConfig('airstrike')), 3);
  assert.equal(getStrikePointCount(getWeaponConfig('firestorm')), 3);
  assert.equal(getStrikePointCount(getWeaponConfig('blizzard')), 3);
  assert.equal(getStrikePointCount(getWeaponConfig('meteor')), 1);
  assert.equal(getStrikePointCount(getWeaponConfig('barrage')), 5);
  assert.equal(getStrikePointCount({ projectilesCount: 0 }), 1);
  assert.equal(getStrikePointCount({ projectilesCount: -3 }), 1);
  assert.equal(getStrikePointCount({ projectilesCount: 2.9 }), 2);
  assert.equal(getStrikePointCount({ projectilesCount: Number.NaN }), 1);
  assert.equal(getStrikePointCount(undefined), 1);
  assert.equal(
    getStrikePointCount({ projectilesCount: 999 }),
    WEAPON_MECHANICS.strikeMaxTargets,
  );

  // computeBombDropXs безопасен к нефинитной цели.
  const nanXs = computeBombDropXs(Number.NaN, 3, 80);
  assert.equal(nanXs.length, 3);
  assert.ok(nanXs.every((x) => Number.isFinite(x) && x >= WEAPON_MECHANICS.bombTargetMinX && x <= WEAPON_MECHANICS.bombTargetMaxX));
  assert.deepEqual(computeBombDropXs(Number.POSITIVE_INFINITY, 3, 80), nanXs);
});

test('stepHoming: плавно доворачивает к цели с ограничением скорости поворота', () => {
  const strength = 0.35;
  const dt = 0.1;
  const motion = { x: 0, y: 0, vx: 100, vy: 0 };
  stepHoming(motion, 0, 100, 0, dt);
  assert.deepEqual(motion, { x: 0, y: 0, vx: 100, vy: 0 }, 'без силы не меняется');

  stepHoming(motion, 0, 100, strength, dt);
  const speedAfter = Math.hypot(motion.vx, motion.vy);
  assertClose(speedAfter, 100, 1e-6, 'скорость сохраняется');
  const angle = Math.atan2(motion.vy, motion.vx);
  const maxTurn = strength * (WEAPON_MECHANICS.homingTurnRateDegPerSec * Math.PI) / 180 * dt;
  assertClose(angle, maxTurn, 1e-6, 'поворот ровно на максимальный шаг');

  // Более сильная самонаводка доворачивает быстрее.
  const strong = { x: 0, y: 0, vx: 100, vy: 0 };
  stepHoming(strong, 0, 100, 0.7, dt);
  assert.ok(strong.vy > motion.vy);

  // Много шагов: ракета постепенно наводится на цель.
  const tracking = { x: 0, y: 0, vx: 100, vy: 0 };
  for (let i = 0; i < 40; i += 1) {
    stepHoming(tracking, 0, 100, strength, dt);
  }
  assert.ok(tracking.vy > 50, 'ракета довернула вниз к цели');
});

test('isHomingActive: самонаводка включается после задержки или на спуске', () => {
  assert.equal(isHomingActive(0, -100), false);
  assert.equal(isHomingActive(0.39, -1), false);
  assert.equal(isHomingActive(WEAPON_MECHANICS.homingActivationSec, -200), true);
  assert.equal(isHomingActive(0.05, 0), true);
  assert.equal(isHomingActive(0.05, 20), true);
  assert.equal(isHomingActive(Number.NaN, 20), false);
});

test('огненная зона: радиус, урон за тик, попадание и срок жизни', () => {
  assert.equal(computeFireZoneRadius(100), 80);
  assert.equal(computeFireZoneRadius(0), 0);
  assert.equal(WEAPON_MECHANICS.fireZoneMinDamage, 72);
  assert.equal(computeFireZoneDamage({ splashMaxDamage: 380 }), 122);
  assert.equal(computeFireZoneDamage({ splashMaxDamage: 1 }), WEAPON_MECHANICS.fireZoneMinDamage);

  const zone = { x: 300, y: 500, radius: 80 };
  assert.equal(isInFireZone(zone, 300, 500), true);
  assert.equal(isInFireZone(zone, 380, 500), true);
  assert.equal(isInFireZone(zone, 381, 500), false);
  assert.equal(isInFireZone({ ...zone, radius: 0 }, 300, 500), false);

  const fire = { ...zone, turnsRemaining: 2, createdTurnNumber: 3 };
  assert.deepEqual(tickFireZone(fire, 3), { ticks: false, nextTurns: 2 }, 'в ход создания не горит');
  assert.deepEqual(tickFireZone(fire, 2), { ticks: false, nextTurns: 2 });
  assert.deepEqual(tickFireZone(fire, 4), { ticks: true, nextTurns: 1 });
  assert.deepEqual(tickFireZone({ ...fire, turnsRemaining: 1 }, 4), { ticks: true, nextTurns: 0 });
  assert.deepEqual(tickFireZone({ ...fire, turnsRemaining: 0 }, 4), { ticks: false, nextTurns: 0 });
});

test('getFireZoneFlameXs: языки пламени распределены по ширине зоны и не выходят за карту', () => {
  const xs = getFireZoneFlameXs(480, 80, 7);
  assert.equal(xs.length, 7);
  const span = 80 * WEAPON_MECHANICS.fireZoneFlameSpread;
  assertClose(xs[0], 480 - span);
  assertClose(xs[6], 480 + span);
  for (let i = 1; i < xs.length; i += 1) {
    assert.ok(xs[i] > xs[i - 1]);
  }
  const nearEdge = getFireZoneFlameXs(10, 60, 5);
  assert.ok(nearEdge.every((x) => x >= 0));
  const nearRight = getFireZoneFlameXs(WORLD_WIDTH - 10, 60, 5);
  assert.ok(nearRight.every((x) => x <= WORLD_WIDTH));
  assert.equal(nearRight[nearRight.length - 1], WORLD_WIDTH);
  assert.equal(getFireZoneFlameXs(480, 0, 3).length, 1);
});

test('заморозка: множитель топлива, накопление и снятие хода', () => {
  assert.equal(getFreezeFuelMultiplier(0), 1);
  assert.equal(getFreezeFuelMultiplier(-2), 1);
  assert.equal(getFreezeFuelMultiplier(1), 0.5);
  assert.equal(getFreezeFuelMultiplier(2), 0.5);

  assert.equal(applyFreezeTurns(0, 1), 1);
  assert.equal(applyFreezeTurns(1, 1), 1, 'не складывается бесконечно');
  assert.equal(applyFreezeTurns(2, 1), 2);
  assert.equal(applyFreezeTurns(0, 3), 3);
  assert.equal(applyFreezeTurns(Number.NaN, 1), 1);

  assert.equal(tickFreezeTurns(1), 0);
  assert.equal(tickFreezeTurns(0), 0);
  assert.equal(tickFreezeTurns(-3), 0);
  assert.equal(tickFreezeTurns(Number.NaN), 0);
  assert.equal(getFreezeFuelMultiplier(tickFreezeTurns(1)), 1, 'после хода эффект снят');
});

test('мины: радиус срабатывания, детект цели и остановка после отскока', () => {
  assert.equal(computeMineTriggerRadius(80), 44);
  assert.equal(computeMineTriggerRadius(110), 61);
  assert.equal(computeMineTriggerRadius(20), WEAPON_MECHANICS.mineTriggerRadiusMin);
  assert.equal(computeMineTriggerRadius(400), WEAPON_MECHANICS.mineTriggerRadiusMax);
  assert.equal(computeMineTriggerRadius(0), WEAPON_MECHANICS.mineTriggerRadiusMin);

  assert.equal(isMineTriggered(100, 500, 50, 150, 500), true);
  assert.equal(isMineTriggered(100, 500, 50, 150.1, 500), false);
  assert.equal(isMineTriggered(100, 500, 0, 100, 500), false);
  assert.equal(isMineTriggered(100, 500, 50, 130, 540), true);

  assert.equal(shouldSettleMine(WEAPON_MECHANICS.mineMaxBounces, 500), true);
  assert.equal(shouldSettleMine(1, WEAPON_MECHANICS.mineSettleSpeed), true);
  assert.equal(shouldSettleMine(1, 400), false);
});

test('computePiercePoint: бункер-бастер зарывается в грунт вдоль скорости', () => {
  const ground = (_x, y) => y >= 100;
  const down = computePiercePoint(50, 100, 0, 100, 40, ground, {
    minX: 0,
    maxX: 960,
    minY: 0,
    maxY: 600,
  });
  assert.equal(down.x, 50);
  assert.equal(down.y, 140);

  const slab = (_x, y) => y >= 100 && y <= 110;
  const slabHit = computePiercePoint(50, 100, 0, 100, 40, slab, {
    minX: 0,
    maxX: 960,
    minY: 0,
    maxY: 600,
  });
  assert.equal(slabHit.y, 108, 'не вылетает из тонкой плиты');

  const air = computePiercePoint(50, 50, 0, 100, 40, () => false);
  assert.deepEqual(air, { x: 50, y: 50 }, 'если грунта нет — взрыв в точке входа');

  const diagonal = computePiercePoint(50, 50, 30, 40, 25);
  assertClose(diagonal.x, 50 + 15, 1e-6);
  assertClose(diagonal.y, 50 + 20, 1e-6);
});

test('множители кратера, withCraterMultiplier и обрушение от землетрясения', () => {
  assert.equal(getBehaviorCraterMultiplier('bunker_buster'), 1.4);
  assert.equal(getBehaviorCraterMultiplier('meteor'), 1.35);
  assert.equal(getBehaviorCraterMultiplier('earthquake'), 1.2);
  assert.equal(getBehaviorCraterMultiplier('laser'), 1.7);
  assert.equal(getBehaviorCraterMultiplier('napalm'), 1);
  assert.equal(getBehaviorCraterMultiplier(undefined), 1);

  const profile = { damage: 1, blastRadius: 10, splashMaxDamage: 1, splashMinDamage: 1, craterRadius: 50, knockbackForce: 1 };
  assert.equal(withCraterMultiplier(profile, 1), profile);
  assert.equal(withCraterMultiplier(profile, 1.4).craterRadius, 70);
  assert.equal(withCraterMultiplier(profile, Number.NaN), profile);

  const points = computeQuakeCollapse(300, 120);
  assert.equal(points.length, WEAPON_MECHANICS.earthquakeCollapseOffsets.length);
  assert.equal(points[0].radius, Math.round(120 * WEAPON_MECHANICS.earthquakeCollapseRadiusFactor));
  for (let i = 1; i < points.length; i += 1) {
    assert.ok(points[i].x > points[i - 1].x);
  }
  assert.ok(points.some((p) => p.x < 300) && points.some((p) => p.x > 300));
  const edge = computeQuakeCollapse(20, 120);
  assert.ok(edge.every((p) => p.x >= 0));
  assert.ok(edge.length < points.length, 'за краем карты обрушений нет');
  const rightEdge = computeQuakeCollapse(WORLD_WIDTH - 20, 120);
  assert.ok(rightEdge.every((p) => p.x <= WORLD_WIDTH));
  assert.ok(rightEdge.length < points.length, 'за правым краем карты обрушений нет');
  assert.deepEqual(computeQuakeCollapse(300, 0), []);
});
