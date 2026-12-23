// Unit-тесты чистой логики оружия TopTanks (встроенный node --test, без зависимостей).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, getWeaponConfig } from '../configs/weapons.ts';
import {
  canUseWeapon,
  computeSplashDamage,
  consumeWeaponAmmo,
  createWeaponAmmo,
  getDirectDamage,
  getOwnTurnNumber,
  getSpreadAngles,
  isWeaponUnlocked,
} from './weapons.ts';

function weaponById(id) {
  const weapon = getWeaponConfig(id);
  assert.ok(weapon, `не найден конфиг оружия "${id}"`);
  return weapon;
}

function assertClose(actual, expected, epsilon = 1e-9, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

test('getOwnTurnNumber: ходы игрока/врага складываются в номер хода стороны', () => {
  assert.equal(getOwnTurnNumber(1), 1);
  assert.equal(getOwnTurnNumber(2), 1);
  assert.equal(getOwnTurnNumber(3), 2);
  assert.equal(getOwnTurnNumber(4), 2);
  assert.equal(getOwnTurnNumber(5), 3);
  assert.equal(getOwnTurnNumber(6), 3);
});

test('createWeaponAmmo: стартовый боезапас WEAPONS (bazooka -1, shotgun 2, grenade -1)', () => {
  const ammo = createWeaponAmmo(WEAPONS);
  assert.equal(ammo.bazooka, -1);
  assert.equal(ammo.shotgun, 2);
  assert.equal(ammo.grenade, -1);

  // Каждый вызов возвращает новый объект: запас одного боя не влияет на другой.
  const other = createWeaponAmmo(WEAPONS);
  consumeWeaponAmmo(weaponById('shotgun'), ammo);
  assert.equal(ammo.shotgun, 1);
  assert.equal(other.shotgun, 2);
});

test('consumeWeaponAmmo: конечный запас 2→1→0→0, бесконечный остаётся -1', () => {
  const ammo = createWeaponAmmo(WEAPONS);
  const shotgun = weaponById('shotgun');
  const bazooka = weaponById('bazooka');
  const grenade = weaponById('grenade');

  assert.equal(consumeWeaponAmmo(shotgun, ammo), 1);
  assert.equal(ammo.shotgun, 1);
  assert.equal(consumeWeaponAmmo(shotgun, ammo), 0);
  assert.equal(ammo.shotgun, 0);
  assert.equal(consumeWeaponAmmo(shotgun, ammo), 0);
  assert.equal(ammo.shotgun, 0, 'запас не уходит ниже нуля');

  assert.equal(consumeWeaponAmmo(bazooka, ammo), -1);
  assert.equal(ammo.bazooka, -1);
  assert.equal(consumeWeaponAmmo(grenade, ammo), -1);
  assert.equal(ammo.grenade, -1);
});

test('consumeWeaponAmmo: списание один раз за атаку, а не за каждый снаряд', () => {
  const ammo = createWeaponAmmo(WEAPONS);
  const shotgun = weaponById('shotgun');
  assert.equal(shotgun.projectilesCount, 2);

  // Одна атака дробовика (2 луча) списывает 1 заряд: 2 → 1.
  consumeWeaponAmmo(shotgun, ammo);
  assert.equal(ammo.shotgun, 1);
  assert.equal(canUseWeapon(shotgun, ammo, 1), true);

  // Вторая атака: 1 → 0, после чего оружие недоступно.
  consumeWeaponAmmo(shotgun, ammo);
  assert.equal(ammo.shotgun, 0);
  assert.equal(canUseWeapon(shotgun, ammo, 1), false);
});

test('isWeaponUnlocked: turnDelay 0 доступно с первого хода, turnDelay 2 — со второго', () => {
  const bazooka = weaponById('bazooka');
  for (const weapon of WEAPONS) {
    assert.equal(weapon.turnDelay, 0);
    assert.equal(isWeaponUnlocked(weapon, 1), true, `${weapon.id} доступно с 1-го хода`);
  }

  const delayed = { ...bazooka, id: 'test_delayed', turnDelay: 2 };
  assert.equal(isWeaponUnlocked(delayed, 1), false);
  assert.equal(isWeaponUnlocked(delayed, 2), true);
  assert.equal(isWeaponUnlocked(delayed, 3), true);
});

test('canUseWeapon: учитывает Turn Delay, конечный/нулевой/бесконечный запас', () => {
  const bazooka = weaponById('bazooka');
  const shotgun = weaponById('shotgun');
  const delayed = { ...bazooka, id: 'test_delayed', turnDelay: 2, ammo: 1 };

  const ammo = createWeaponAmmo(WEAPONS);
  ammo.test_delayed = 1;

  // Turn Delay 0 и бесконечный запас — доступно с первого хода.
  assert.equal(canUseWeapon(bazooka, ammo, 1), true);
  assert.equal(canUseWeapon(bazooka, ammo, 5), true);

  // Turn Delay 2: закрыто на 1-м ходу стороны, открыто на 2-м.
  assert.equal(canUseWeapon(delayed, ammo, 1), false);
  assert.equal(canUseWeapon(delayed, ammo, 2), true);

  // Нулевой запас закрывает даже открытое по ходам оружие.
  assert.equal(canUseWeapon(shotgun, ammo, 1), true);
  ammo.shotgun = 0;
  assert.equal(canUseWeapon(shotgun, ammo, 1), false);

  // Комбинация условий: после расхода последнего заряда закрыто и на 2-м ходу.
  consumeWeaponAmmo(delayed, ammo);
  assert.equal(ammo.test_delayed, 0);
  assert.equal(canUseWeapon(delayed, ammo, 2), false);
  assert.equal(canUseWeapon(delayed, ammo, 3), false);

  // Оружия нет в карте запасов — считаем запас нулевым.
  assert.equal(canUseWeapon(shotgun, {}, 1), false);

  // Связка с номером хода стороны: turnNumber 3 — это 2-й ход игрока.
  ammo.test_delayed = 1;
  assert.equal(canUseWeapon(delayed, ammo, getOwnTurnNumber(1)), false);
  assert.equal(canUseWeapon(delayed, ammo, getOwnTurnNumber(3)), true);
});

test('урон базуки: прямое 810, сплэш 576→144 в радиусе 72, вне радиуса 0', () => {
  const bazooka = weaponById('bazooka');
  assert.equal(getDirectDamage(bazooka), 810);
  assert.equal(bazooka.blastRadius, 72);

  assert.equal(computeSplashDamage(bazooka, 0), 576);
  assert.equal(computeSplashDamage(bazooka, 72), 144);
  assert.equal(computeSplashDamage(bazooka, 72.01), 0);
  assert.equal(computeSplashDamage(bazooka, 200), 0);

  // Линейная интерполяция с прежним округлением Math.round.
  assert.equal(computeSplashDamage(bazooka, 36), 360);
  assert.equal(computeSplashDamage(bazooka, 18), 468);
  assert.equal(computeSplashDamage(bazooka, 54), 252);

  // Монотонное убывание внутри радиуса.
  let previous = Number.POSITIVE_INFINITY;
  for (let distance = 0; distance <= 72; distance += 4) {
    const damage = computeSplashDamage(bazooka, distance);
    assert.ok(damage <= previous, `урон вырос на расстоянии ${distance}`);
    assert.ok(damage >= 144 && damage <= 576);
    previous = damage;
  }
});

test('урон гранаты и дробовика берётся из конфигов', () => {
  const grenade = weaponById('grenade');
  assert.equal(getDirectDamage(grenade), 684);
  assert.equal(computeSplashDamage(grenade, 0), grenade.splashMaxDamage);
  assert.equal(computeSplashDamage(grenade, grenade.blastRadius), grenade.splashMinDamage);
  assert.equal(computeSplashDamage(grenade, grenade.blastRadius + 1), 0);

  const shotgun = weaponById('shotgun');
  assert.equal(getDirectDamage(shotgun), 288);
  assert.equal(computeSplashDamage(shotgun, 0), shotgun.splashMaxDamage);
  assert.equal(computeSplashDamage(shotgun, shotgun.blastRadius), shotgun.splashMinDamage);
  assert.equal(computeSplashDamage(shotgun, shotgun.blastRadius + 1), 0);

  // Без радиуса взрыва сплэш-урона нет.
  const noBlast = { ...shotgun, blastRadius: 0 };
  assert.equal(computeSplashDamage(noBlast, 0), 0);
});

test('WEAPONS и getWeaponConfig сохраняют контракт seed-оружий', () => {
  assert.deepEqual(
    WEAPONS.map((weapon) => weapon.id),
    ['bazooka', 'shotgun', 'grenade'],
  );
  assert.equal(getWeaponConfig('missing'), undefined);

  const bazooka = weaponById('bazooka');
  assert.equal(bazooka.category, 'ballistic');
  assert.equal(bazooka.affectedByWind, true);
  assert.equal(bazooka.bounces, false);
  assert.equal(bazooka.fuseTime, 0);
  assert.equal(bazooka.blastRadius, 72);
  assert.equal(bazooka.damage, 810);
  assert.equal(bazooka.splashMaxDamage, 576);
  assert.equal(bazooka.splashMinDamage, 144);
  assert.equal(bazooka.craterRadius, 52);
  assert.equal(bazooka.projectilesCount, 1);
  assert.equal(bazooka.turnDelay, 0);
  assert.equal(bazooka.ammo, -1);

  const shotgun = weaponById('shotgun');
  assert.equal(shotgun.category, 'hitscan');
  assert.equal(shotgun.affectedByWind, false);
  assert.equal(shotgun.bounces, false);
  assert.equal(shotgun.fuseTime, 0);
  assert.equal(shotgun.blastRadius, 26);
  assert.equal(shotgun.damage, 288);
  assert.equal(shotgun.projectilesCount, 2);
  assert.equal(shotgun.turnDelay, 0);
  assert.equal(shotgun.ammo, 2);
  assert.ok(shotgun.craterRadius >= 20 && shotgun.craterRadius <= 26);
  assert.ok(shotgun.craterRadius < bazooka.craterRadius);

  const grenade = weaponById('grenade');
  assert.equal(grenade.category, 'ricochet_timer');
  assert.equal(grenade.affectedByWind, false);
  assert.equal(grenade.bounces, true);
  assert.equal(grenade.fuseTime, 3);
  assert.equal(grenade.blastRadius, 64);
  assert.equal(grenade.damage, 684);
  assert.equal(grenade.projectilesCount, 1);
  assert.equal(grenade.turnDelay, 0);
  assert.equal(grenade.ammo, -1);
  assert.equal(grenade.craterRadius, 52);
  assert.ok(grenade.craterRadius >= 46 && grenade.craterRadius <= 56);
  assert.ok(shotgun.craterRadius < grenade.craterRadius);
});

test('большие цифры: урон оружия ×18, отброс не растёт вместе с уроном', () => {
  const bazooka = weaponById('bazooka');
  const grenade = weaponById('grenade');
  const shotgun = weaponById('shotgun');
  const meteor = weaponById('meteor');
  const barrage = weaponById('barrage');

  // Обычный выстрел 810, мощное оружие 1296–1332 за снаряд.
  assert.ok(bazooka.damage >= 700 && bazooka.damage <= 950);
  assert.equal(meteor.damage, 1296);
  assert.equal(barrage.damage, 1332);
  assert.equal(meteor.splashMaxDamage, Math.round(1296 * 0.7));
  assert.equal(meteor.splashMinDamage, Math.round(1296 * 0.18));

  // Геометрия/радиусы/кратеры не масштабируются вместе с уроном.
  assert.equal(bazooka.blastRadius, 72);
  assert.equal(bazooka.craterRadius, 52);
  assert.equal(grenade.blastRadius, 64);
  assert.equal(shotgun.blastRadius, 26);
  assert.equal(meteor.blastRadius, 120);
  assert.equal(meteor.craterRadius, 105);

  // Явные силы отброса остались прежними.
  assert.equal(bazooka.knockbackForce, 800);
  assert.equal(grenade.knockbackForce, 780);
  assert.equal(shotgun.knockbackForce, 240);
  assert.equal(meteor.knockbackForce, 1200);
  assert.equal(weaponById('bunker_buster').knockbackForce, 900);

  // Формула отброса развязана с масштабом урона: значения как до ×10.
  assert.equal(weaponById('airstrike').knockbackForce, 915);
  assert.equal(weaponById('mortar').knockbackForce, 850);
  assert.equal(weaponById('ice_shell').knockbackForce, 772);
  assert.equal(weaponById('blizzard').knockbackForce, 954);
  assert.equal(weaponById('napalm').knockbackForce, 876);
  assert.equal(weaponById('firestorm').knockbackForce, 954);
  assert.equal(weaponById('rocket_salvo').knockbackForce, 1058);
  assert.equal(weaponById('homing_rocket').knockbackForce, 902);
  assert.equal(barrage.knockbackForce, 1162);
});

test('getSpreadAngles: лучи симметричны вокруг угла прицела', () => {
  assert.deepEqual(getSpreadAngles(10, 1, 3), [10]);
  assert.deepEqual(getSpreadAngles(10, 2, 0), [10, 10]);

  const two = getSpreadAngles(0, 2, 3);
  assert.equal(two.length, 2);
  assertClose(two[0], -1.5, 1e-9, 'левый луч');
  assertClose(two[1], 1.5, 1e-9, 'правый луч');

  const three = getSpreadAngles(10, 3, 6);
  assert.equal(three.length, 3);
  assertClose(three[0], 7, 1e-9, 'первый луч');
  assertClose(three[1], 10, 1e-9, 'центральный луч');
  assertClose(three[2], 13, 1e-9, 'последний луч');

  // Симметрия относительно baseAngle.
  const angles = getSpreadAngles(25, 4, 9);
  for (let i = 0; i < angles.length; i += 1) {
    assertClose(angles[i] + angles[angles.length - 1 - i], 50, 1e-9, 'симметрия');
  }
});
