// Unit-тесты чистой логики парашютных ящиков и утилит TopTanks (node --test, без зависимостей).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { CRATE, GAME, TANK, WORLD_WIDTH } from '../constants.ts';
import { WEAPONS, getWeaponConfig } from '../configs/weapons.ts';
import {
  CRATE_KINDS,
  addUtility,
  applyMedkit,
  collectCrateChain,
  expireUtilities,
  findCrateAt,
  findCratesInBlast,
  getEffectiveGravity,
  getUtilityDamageMultiplier,
  getUtilityExpiry,
  isCratePicked,
  isUtilityActive,
  pickCrateKind,
  pickCrateSpawnX,
  pickUtility,
  pickWeaponReward,
  shouldSpawnCrate,
  stepFallingCrate,
} from './crates.ts';

function assertClose(actual, expected, epsilon = 1e-9, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

function makeCrate(id, x, y, overrides = {}) {
  return { id, x, y, radius: CRATE.radius, alive: true, landed: true, ...overrides };
}

test('shouldSpawnCrate: расписание 1/3/5, лимит maxActive и границы ходов', () => {
  assert.equal(CRATE.firstSpawnTurn, 1);
  assert.equal(CRATE.spawnIntervalTurns, 2);
  assert.equal(CRATE.maxActive, 2);

  assert.equal(shouldSpawnCrate(1, 0), true);
  assert.equal(shouldSpawnCrate(2, 0), false);
  assert.equal(shouldSpawnCrate(3, 1), true);
  assert.equal(shouldSpawnCrate(4, 0), false);
  assert.equal(shouldSpawnCrate(5, 1), true);
  assert.equal(shouldSpawnCrate(7, 0), true);

  for (let turn = 1; turn <= 12; turn += 1) {
    const expected = (turn - CRATE.firstSpawnTurn) % CRATE.spawnIntervalTurns === 0;
    assert.equal(shouldSpawnCrate(turn, 0), expected, `ход ${turn}`);
    assert.equal(shouldSpawnCrate(turn, CRATE.maxActive - 1), expected, `ход ${turn}, 1 активный`);
    assert.equal(shouldSpawnCrate(turn, CRATE.maxActive), false, `ход ${turn}, лимит`);
    assert.equal(shouldSpawnCrate(turn, CRATE.maxActive + 1), false, `ход ${turn}, сверх лимита`);
  }

  assert.equal(shouldSpawnCrate(0, 0), false);
  assert.equal(shouldSpawnCrate(-1, 0), false);
  assert.equal(shouldSpawnCrate(-100, 0), false);
  assert.equal(shouldSpawnCrate(Number.NaN, 0), false);
  assert.equal(shouldSpawnCrate(1, Number.NaN), false);
});

test('pickCrateKind: детерминированный выбор по весам, края и границы интервалов', () => {
  const weights = CRATE.kindWeights;
  const total = weights.medkit + weights.weapon + weights.utility;
  assert.ok(total > 0, 'сумма весов должна быть > 0');
  for (const kind of CRATE_KINDS) {
    assert.ok(weights[kind] >= 0, `вес ${kind}`);
  }
  assert.deepEqual([...CRATE_KINDS].sort(), ['medkit', 'utility', 'weapon']);

  // Края: 0 → первый тип, 0.999 → последний.
  assert.equal(pickCrateKind(() => 0), CRATE_KINDS[0]);
  assert.equal(pickCrateKind(() => 0.999), CRATE_KINDS[CRATE_KINDS.length - 1]);

  // Точные границы интервалов для весов 1/1/1.
  assert.equal(pickCrateKind(() => weights.medkit / total - 1e-9), 'medkit');
  assert.equal(pickCrateKind(() => weights.medkit / total), 'weapon');
  assert.equal(pickCrateKind(() => (weights.medkit + weights.weapon) / total - 1e-9), 'weapon');
  assert.equal(pickCrateKind(() => (weights.medkit + weights.weapon) / total), 'utility');

  // Защита от 1/NaN/отрицательных значений.
  assert.equal(pickCrateKind(() => 1), 'utility');
  assert.equal(pickCrateKind(() => Number.NaN), 'medkit');
  assert.equal(pickCrateKind(() => -5), 'medkit');

  // Детерминированность и сбалансированность при равных весах.
  const samples = [0, 0.1, 0.2, 0.33, 0.34, 0.5, 0.66, 0.67, 0.9, 0.999];
  const first = samples.map((value) => pickCrateKind(() => value));
  const second = samples.map((value) => pickCrateKind(() => value));
  assert.deepEqual(first, second);
  assert.equal(first.filter((kind) => kind === 'medkit').length, 4);
  assert.equal(first.filter((kind) => kind === 'weapon').length, 3);
  assert.equal(first.filter((kind) => kind === 'utility').length, 3);
});

test('pickCrateSpawnX: X в пределах spawnMinX..spawnMaxX и поля карты', () => {
  assert.ok(CRATE.minX <= CRATE.spawnMinX);
  assert.ok(CRATE.spawnMinX < CRATE.spawnMaxX);
  assert.ok(CRATE.spawnMaxX <= CRATE.maxX);

  assert.equal(pickCrateSpawnX(() => 0), CRATE.spawnMinX);
  assert.equal(pickCrateSpawnX(() => 0.5), (CRATE.spawnMinX + CRATE.spawnMaxX) / 2);
  const nearMax = pickCrateSpawnX(() => 0.999);
  assert.ok(nearMax > (CRATE.spawnMinX + CRATE.spawnMaxX) / 2 && nearMax <= CRATE.spawnMaxX);

  for (const value of [0, 0.01, 0.25, 0.5, 0.75, 0.999, 1, Number.NaN, -1]) {
    const x = pickCrateSpawnX(() => value);
    assert.ok(x >= CRATE.spawnMinX && x <= CRATE.spawnMaxX, `random ${value} → ${x}`);
    assert.ok(x >= CRATE.minX && x <= CRATE.maxX, `random ${value} в поле`);
  }
  const values = [0.1, 0.2, 0.3];
  const first = values.map((value) => pickCrateSpawnX(() => value));
  const second = values.map((value) => pickCrateSpawnX(() => value));
  assert.deepEqual(first, second);
});

test('pickUtility: выбор из CRATE.utilityIds по random', () => {
  const ids = CRATE.utilityIds;
  assert.equal(ids.length, 3);
  assert.deepEqual([...ids].sort(), ['damage_x2', 'laser_sight', 'low_gravity']);

  assert.equal(pickUtility(() => 0), ids[0]);
  assert.equal(pickUtility(() => 0.2), ids[0]);
  assert.equal(pickUtility(() => 1 / 3), ids[1]);
  assert.equal(pickUtility(() => 0.5), ids[1]);
  assert.equal(pickUtility(() => 2 / 3), ids[2]);
  assert.equal(pickUtility(() => 0.999), ids[2]);
  assert.equal(pickUtility(() => 1), ids[ids.length - 1]);
  assert.equal(pickUtility(() => Number.NaN), ids[0]);

  for (const value of [0, 0.1, 0.34, 0.66, 0.99]) {
    assert.ok(ids.includes(pickUtility(() => value)), `random ${value}`);
  }
});

test('pickWeaponReward: детерминированный выбор, копия и ошибка при пустом списке', () => {
  const rewards = [
    { weaponId: 'shotgun', ammo: 2 },
    { weaponId: 'grenade', ammo: 3 },
  ];
  assert.deepEqual(pickWeaponReward(rewards, () => 0), rewards[0]);
  assert.deepEqual(pickWeaponReward(rewards, () => 0.49), rewards[0]);
  assert.deepEqual(pickWeaponReward(rewards, () => 0.5), rewards[1]);
  assert.deepEqual(pickWeaponReward(rewards, () => 0.999), rewards[1]);
  assert.deepEqual(pickWeaponReward(rewards, () => 1), rewards[1]);
  assert.deepEqual(pickWeaponReward(rewards, () => Number.NaN), rewards[0]);

  const picked = pickWeaponReward(rewards, () => 0);
  assert.notEqual(picked, rewards[0], 'возвращается копия, а не объект из конфига');
  picked.ammo = 99;
  assert.equal(rewards[0].ammo, 2, 'входной список не мутируется');

  assert.throws(() => pickWeaponReward([]), /список наград оружия пуст/);
  assert.throws(() => pickWeaponReward([], () => 0.5), Error);

  const defaultReward = pickWeaponReward(CRATE.weaponRewards, () => 0);
  assert.deepEqual(defaultReward, { weaponId: 'shotgun', ammo: 2 });
  assert.ok(getWeaponConfig(defaultReward.weaponId));
});

test('stepFallingCrate: ветер сносит вправо/влево, при 0 — без сноса; мутация объекта', () => {
  const surfaceY = 5000;
  const dt = 1;

  const right = { x: 400, y: 0, landed: false };
  stepFallingCrate(right, dt, 10, surfaceY);
  assertClose(right.x, 400 + 10 * CRATE.windDriftPerWind * dt, 1e-9, 'ветер +10');
  assertClose(right.y, CRATE.fallSpeed * dt, 1e-9, 'падение вниз');
  assert.equal(right.landed, false);

  const left = { x: 400, y: 0, landed: false };
  stepFallingCrate(left, dt, -10, surfaceY);
  assertClose(left.x, 400 - 10 * CRATE.windDriftPerWind * dt, 1e-9, 'ветер −10');
  assertClose(left.y, CRATE.fallSpeed * dt, 1e-9);

  const calm = { x: 400, y: 0, landed: false };
  stepFallingCrate(calm, dt, 0, surfaceY);
  assertClose(calm.x, 400, 1e-9, 'ветер 0');
  assertClose(calm.y, CRATE.fallSpeed * dt, 1e-9);

  const mutated = { x: 400, y: 0, landed: false };
  const sameRef = mutated;
  stepFallingCrate(mutated, 0.5, 4, surfaceY);
  assert.equal(mutated, sameRef, 'шаг мутирует переданный объект');
  assertClose(mutated.x, 400 + 4 * CRATE.windDriftPerWind * 0.5);
  assertClose(mutated.y, CRATE.fallSpeed * 0.5);
});

test('stepFallingCrate: clamp по CRATE.minX..CRATE.maxX', () => {
  const highSurface = 100000;
  const rightEdge = { x: CRATE.maxX - 5, y: 0, landed: false };
  stepFallingCrate(rightEdge, 10, 10, highSurface);
  assert.equal(rightEdge.x, CRATE.maxX);
  assert.equal(rightEdge.landed, false);

  const leftEdge = { x: CRATE.minX + 5, y: 0, landed: false };
  stepFallingCrate(leftEdge, 10, -10, highSurface);
  assert.equal(leftEdge.x, CRATE.minX);

  const outside = { x: CRATE.maxX + 200, y: 0, landed: false };
  stepFallingCrate(outside, 0.1, 0, highSurface);
  assert.equal(outside.x, CRATE.maxX);

  const outsideLeft = { x: CRATE.minX - 200, y: 0, landed: false };
  stepFallingCrate(outsideLeft, 0.1, 0, highSurface);
  assert.equal(outsideLeft.x, CRATE.minX);
});

test('stepFallingCrate: приземление точно на surfaceY - height/2 и landed=true', () => {
  const surfaceY = 500;
  const halfHeight = CRATE.height / 2;

  // Нижний край касается поверхности ровно через шаг.
  const exact = {
    x: 300,
    y: surfaceY - halfHeight - CRATE.fallSpeed * 0.5,
    landed: false,
  };
  stepFallingCrate(exact, 0.5, 7, surfaceY);
  assert.equal(exact.landed, true);
  assertClose(exact.y, surfaceY - halfHeight, 1e-9, 'точное приземление');
  assertClose(exact.x, 300 + 7 * CRATE.windDriftPerWind * 0.5, 1e-9, 'снос до приземления');

  // После приземления шаг ничего не меняет (даже с ветром и «нулевой» поверхностью).
  const landedSnapshot = { ...exact };
  stepFallingCrate(exact, 1, 10, 0);
  assert.deepEqual(exact, landedSnapshot);

  // За один шаг нижний край уходит ниже поверхности — садим ровно на поверхность.
  const overshoot = { x: 350, y: surfaceY - 40, landed: false };
  stepFallingCrate(overshoot, 1, 0, surfaceY);
  assert.equal(overshoot.landed, true);
  assert.equal(overshoot.y, surfaceY - halfHeight);
  assert.equal(overshoot.y + halfHeight, surfaceY);
});

test('stepFallingCrate: нулевой/отрицательный/NaN dt безопасны', () => {
  const crate = { x: 400, y: 100, landed: false };
  for (const dt of [0, -0.5, -10, Number.NaN]) {
    const before = { ...crate };
    stepFallingCrate(crate, dt, 10, 0);
    assert.deepEqual(crate, before, `dt=${dt}`);
    assert.equal(crate.landed, false, `dt=${dt} не приземляет`);
  }
});

test('isCratePicked: только landed && alive, граница pickupRadius', () => {
  const crate = makeCrate('c', 100, 200);
  assert.equal(isCratePicked(crate, 100, 200), true);
  assert.equal(isCratePicked(crate, 100 + CRATE.pickupRadius, 200), true, 'ровно на границе');
  assert.equal(isCratePicked(crate, 100, 200 - CRATE.pickupRadius), true, 'ровно на границе сверху');
  assert.equal(isCratePicked(crate, 100 + CRATE.pickupRadius + 0.01, 200), false);
  assert.equal(isCratePicked(crate, 0, 0), false);
  assert.equal(isCratePicked({ ...crate, landed: false }, 100, 200), false, 'падающий не подобрать');
  assert.equal(isCratePicked({ ...crate, alive: false }, 100, 200), false, 'мёртвый не подобрать');
  assert.equal(isCratePicked({ ...crate, alive: false, landed: false }, 100, 200), false);
});

test('applyMedkit: обычное лечение, ограничение maxHp, 0/отрицательный heal, hp <= 0', () => {
  assert.equal(CRATE.medkitHeal, 250);
  assert.equal(applyMedkit(50, 100, 25), 75);
  assert.equal(applyMedkit(50, 1000, CRATE.medkitHeal), 50 + CRATE.medkitHeal);
  assert.equal(applyMedkit(80, 100, 25), 100, 'не выше maxHp');
  assert.equal(applyMedkit(99, 100, 25), 100);
  assert.equal(applyMedkit(100, 100, 25), 100);
  assert.equal(applyMedkit(90, TANK.maxHp, CRATE.medkitHeal), 90 + CRATE.medkitHeal);
  assert.equal(applyMedkit(1800, TANK.maxHp, CRATE.medkitHeal), TANK.maxHp, 'не выше TANK.maxHp');

  assert.equal(applyMedkit(50, 100, 0), 50);
  assert.equal(applyMedkit(50, 100, -10), 50, 'отрицательный heal не лечит и не вредит');
  assert.equal(applyMedkit(50, 100, Number.NaN), 50);

  assert.equal(applyMedkit(0, 100, 25), 25);
  assert.equal(applyMedkit(-20, 100, 25), 25, 'отрицательный hp поднимается до 0 и лечится');
  assert.equal(applyMedkit(-20, 100, 0), 0, 'HP не отрицательный');
});

test('getUtilityExpiry: свой ход (+2) и ход противника (+1)', () => {
  assert.equal(getUtilityExpiry(1, 'player', 'player'), 3);
  assert.equal(getUtilityExpiry(3, 'player', 'player'), 5);
  assert.equal(getUtilityExpiry(2, 'enemy', 'player'), 3);
  assert.equal(getUtilityExpiry(4, 'enemy', 'player'), 5);
  assert.equal(getUtilityExpiry(2, 'enemy', 'enemy'), 4);
  assert.equal(getUtilityExpiry(1, 'player', 'enemy'), 2);
});

test('утилиты: добавление, продление без дублей, активность и истечение', () => {
  const empty = [];
  const added = addUtility(empty, 'damage_x2', 3);
  assert.deepEqual(added, [{ id: 'damage_x2', expiresAfterTurn: 3 }]);
  assert.equal(empty.length, 0, 'входной массив не мутируется');
  assert.notEqual(added, empty);

  const two = addUtility(added, 'laser_sight', 3);
  assert.deepEqual(two, [
    { id: 'damage_x2', expiresAfterTurn: 3 },
    { id: 'laser_sight', expiresAfterTurn: 3 },
  ]);
  assert.equal(added.length, 1, 'исходный массив не изменился');

  const extended = addUtility(two, 'damage_x2', 5);
  assert.equal(extended.length, 2, 'без дублей');
  assert.deepEqual(extended, [
    { id: 'damage_x2', expiresAfterTurn: 5 },
    { id: 'laser_sight', expiresAfterTurn: 3 },
  ]);
  assert.deepEqual(two, [
    { id: 'damage_x2', expiresAfterTurn: 3 },
    { id: 'laser_sight', expiresAfterTurn: 3 },
  ]);

  const notShortened = addUtility(extended, 'damage_x2', 3);
  assert.deepEqual(notShortened, extended, 'срок не укорачивается');

  assert.equal(isUtilityActive(two, 'damage_x2', 1), true);
  assert.equal(isUtilityActive(two, 'damage_x2', 3), true, 'активна в ход истечения');
  assert.equal(isUtilityActive(two, 'damage_x2', 4), false);
  assert.equal(isUtilityActive(two, 'low_gravity', 1), false);

  const expired = expireUtilities(extended, 3);
  assert.deepEqual(expired, [{ id: 'damage_x2', expiresAfterTurn: 5 }]);
  assert.equal(extended.length, 2, 'expireUtilities не мутирует вход');
  assert.deepEqual(expireUtilities(extended, 4), [{ id: 'damage_x2', expiresAfterTurn: 5 }]);
  assert.deepEqual(expireUtilities(extended, 5), []);
  assert.deepEqual(expireUtilities([], 1), []);
});

test('getUtilityDamageMultiplier и getEffectiveGravity: активная, истёкшая, отсутствующая', () => {
  const none = [];
  const damage = [{ id: 'damage_x2', expiresAfterTurn: 5 }];
  const gravity = [{ id: 'low_gravity', expiresAfterTurn: 5 }];
  const laser = [{ id: 'laser_sight', expiresAfterTurn: 5 }];
  const both = [...damage, ...gravity];

  assert.equal(CRATE.utilities.damageX2Multiplier, 2);
  assert.equal(CRATE.utilities.lowGravityScale, 0.5);

  assert.equal(getUtilityDamageMultiplier(none, 1), 1);
  assert.equal(getUtilityDamageMultiplier(damage, 1), 2);
  assert.equal(getUtilityDamageMultiplier(damage, 5), 2, 'действует до конца хода истечения');
  assert.equal(getUtilityDamageMultiplier(damage, 6), 1, 'после срока не действует');
  assert.equal(getUtilityDamageMultiplier(laser, 1), 1);
  assert.equal(getUtilityDamageMultiplier(gravity, 1), 1);
  assert.equal(getUtilityDamageMultiplier(both, 1), 2);

  assert.equal(getEffectiveGravity(520, none, 1), 520);
  assert.equal(getEffectiveGravity(520, gravity, 1), 520 * CRATE.utilities.lowGravityScale);
  assert.equal(getEffectiveGravity(520, gravity, 5), 260);
  assert.equal(getEffectiveGravity(520, gravity, 6), 520, 'после срока — базовая гравитация');
  assert.equal(getEffectiveGravity(520, damage, 1), 520);
  assert.equal(getEffectiveGravity(520, laser, 1), 520);
  assert.equal(getEffectiveGravity(520, both, 1), 520 * CRATE.utilities.lowGravityScale);
});

test('findCrateAt: первый живой ящик в круге, граница радиуса, мёртвые пропускаются', () => {
  const dead = makeCrate('dead', 110, 100, { alive: false });
  const a = makeCrate('a', 100, 100);
  const falling = makeCrate('falling', 140, 100, { landed: false });
  const far = makeCrate('far', 300, 300);
  const crates = [dead, a, falling, far];

  assert.equal(findCrateAt(crates, 100, 100), a);
  assert.equal(findCrateAt(crates, 116, 100), a, 'ровно на границе радиуса');
  assert.equal(findCrateAt(crates, 116.01, 100), null);
  assert.equal(findCrateAt(crates, 0, 0), null);
  assert.equal(findCrateAt(crates, 140, 100), falling, 'падающий ящик тоже можно расстрелять');
  assert.equal(findCrateAt([dead], 110, 100), null, 'мёртвый ящик пропускается');
  assert.equal(findCrateAt([], 0, 0), null);
  assert.equal(a.alive, true, 'входные данные не меняются');
  assert.equal(dead.alive, false);
});

test('findCratesInBlast: только живые в радиусе blastRadius + radius, край радиуса', () => {
  const a = makeCrate('a', 100, 100);
  const edge = makeCrate('edge', 216, 100); // 100 + 16 = 116 — ровно на границе
  const past = makeCrate('past', 216.1, 100);
  const dead = makeCrate('dead', 100, 100, { alive: false });

  const hit = findCratesInBlast([a, edge, past, dead], 100, 100, 100);
  assert.deepEqual(hit.map((crate) => crate.id), ['a', 'edge']);
  assert.deepEqual(findCratesInBlast([a], 100, 100, 0), []);
  assert.deepEqual(findCratesInBlast([a], 100, 100, -5), []);
  assert.equal(dead.alive, false);
  assert.equal(a.alive, true);
});

test('collectCrateChain: радиус, цепочка без повторов и циклов, вход не мутируется', () => {
  // Треугольник A-B-C: первичный взрыв (35 + 16 = 51) задевает только A,
  // цепочка (115 + 16 = 131) — соседей, дальний и мёртвый не задеты.
  const a = makeCrate('a', 0, 0);
  const b = makeCrate('b', 80, 0);
  const c = makeCrate('c', 40, 70);
  const far = makeCrate('far', 900, 0);
  const dead = makeCrate('dead', 20, 0, { alive: false });
  const input = [a, b, c, far, dead];

  const chain = collectCrateChain(input, 0, 0, 35, 115);
  assert.deepEqual(chain.map((crate) => crate.id), ['a', 'b', 'c']);
  assert.equal(new Set(chain).size, 3, 'каждый ящик ровно один раз');
  assert.ok(!chain.includes(far), 'далёкий ящик не задет');
  assert.ok(!chain.includes(dead), 'мёртвый ящик пропущен');
  assert.equal(a.alive, true, 'чистая функция не мутирует alive');
  assert.equal(dead.alive, false);
  assert.deepEqual(input.map((crate) => crate.id), ['a', 'b', 'c', 'far', 'dead']);
  assert.deepEqual(
    collectCrateChain(input, 0, 0, 35, 115).map((crate) => crate.id),
    ['a', 'b', 'c'],
    'порядок детерминирован',
  );

  // Цикл A ↔ B: каждый взрывается ровно один раз.
  const cycA = makeCrate('a', 0, 0);
  const cycB = makeCrate('b', 100, 0);
  const cycle = collectCrateChain([cycA, cycB], 0, 0, 50, 100);
  assert.deepEqual(cycle.map((crate) => crate.id), ['a', 'b']);
  assert.equal(new Set(cycle).size, 2);

  // Линейная цепочка A → B → C, D вне радиуса цепочки.
  const l1 = makeCrate('a', 0, 0);
  const l2 = makeCrate('b', 100, 0);
  const l3 = makeCrate('c', 200, 0);
  const l4 = makeCrate('d', 400, 0);
  const linear = collectCrateChain([l1, l2, l3, l4], 0, 0, 50, 100);
  assert.deepEqual(linear.map((crate) => crate.id), ['a', 'b', 'c']);

  // Нулевой радиус цепочки — только первично задетый ящик.
  const single = collectCrateChain([l1, l2, l3, l4], 0, 0, 50, 0);
  assert.deepEqual(single.map((crate) => crate.id), ['a']);

  // Отрицательный/нулевой радиус первичного взрыва — пусто.
  assert.deepEqual(collectCrateChain([a], 0, 0, 0, 100), []);
  assert.deepEqual(collectCrateChain([a], 0, 0, -10, 100), []);
});

test('CRATE: конфиг согласован (геометрия, расписание, награды, утилиты, взрыв)', () => {
  assert.ok(CRATE.radius > 0);
  assert.ok(CRATE.width > 0 && CRATE.height > 0);
  assert.ok(CRATE.radius >= CRATE.width / 2);
  assert.ok(CRATE.spawnY < 0);
  assert.ok(CRATE.fallSpeed > 0);
  assert.ok(CRATE.windDriftPerWind > 0);
  assert.ok(CRATE.minX >= 0 && CRATE.maxX <= WORLD_WIDTH);
  assert.ok(CRATE.maxX > GAME.width, 'ящики доступны по всей ширине мира');
  assert.ok(CRATE.minX < CRATE.spawnMinX);
  assert.ok(CRATE.spawnMinX < CRATE.spawnMaxX);
  assert.ok(CRATE.spawnMaxX < CRATE.maxX);
  assert.ok(CRATE.pickupRadius > CRATE.radius);

  assert.ok(CRATE.firstSpawnTurn >= 1);
  assert.ok(CRATE.spawnIntervalTurns >= 1);
  assert.ok(CRATE.maxActive >= 1);

  const totalWeights =
    CRATE.kindWeights.medkit + CRATE.kindWeights.weapon + CRATE.kindWeights.utility;
  assert.ok(totalWeights > 0);

  assert.ok(CRATE.medkitHeal > 0 && CRATE.medkitHeal <= TANK.maxHp);
  assert.equal(CRATE.medkitHeal, 250, 'лечение масштабировано вместе с уроном');
  assert.equal(TANK.maxHp, 2000, 'базовое HP ботов согласовано с TTK 4–6 попаданий');

  assert.ok(CRATE.weaponRewards.length > 0);
  for (const reward of CRATE.weaponRewards) {
    assert.ok(reward.ammo > 0);
    assert.ok(
      WEAPONS.some((weapon) => weapon.id === reward.weaponId),
      `нет оружия "${reward.weaponId}"`,
    );
  }

  assert.deepEqual([...CRATE.utilityIds].sort(), ['damage_x2', 'laser_sight', 'low_gravity']);
  assert.ok(CRATE.utilities.damageX2Multiplier > 1);
  assert.ok(CRATE.utilities.lowGravityScale > 0 && CRATE.utilities.lowGravityScale < 1);

  assert.ok(CRATE.blastRadius > CRATE.radius);
  assert.ok(CRATE.damage >= CRATE.splashMaxDamage);
  assert.ok(CRATE.splashMaxDamage > CRATE.splashMinDamage);
  assert.ok(CRATE.splashMinDamage > 0);
  assert.ok(CRATE.craterRadius >= 46 && CRATE.craterRadius <= 56);
  assert.ok(CRATE.knockbackForce > 0);
});
