// Юнит-тесты чистой логики карточек выбора оружия (node --test, без Phaser/DOM).
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WEAPON_STAR_COUNT,
  clampWeaponLevel,
  getWeaponAmmoBadge,
  getWeaponStarStates,
  getWeaponToggleAmmoText,
} from './weaponSelector.ts';

test('clampWeaponLevel: уровень прокачки ограничен 0..5 и устойчив к мусору', () => {
  assert.equal(WEAPON_STAR_COUNT, 5);
  assert.equal(clampWeaponLevel(-3), 0);
  assert.equal(clampWeaponLevel(0), 0);
  assert.equal(clampWeaponLevel(3), 3);
  assert.equal(clampWeaponLevel(5), 5);
  assert.equal(clampWeaponLevel(9), 5);
  assert.equal(clampWeaponLevel(2.9), 2);
  assert.equal(clampWeaponLevel(Number.NaN), 0);
});

test('getWeaponStarStates: ровно 5 звёзд, подсвечены первые level', () => {
  assert.deepEqual(getWeaponStarStates(0), [false, false, false, false, false]);
  assert.deepEqual(getWeaponStarStates(1), [true, false, false, false, false]);
  assert.deepEqual(getWeaponStarStates(3), [true, true, true, false, false]);
  assert.deepEqual(getWeaponStarStates(5), [true, true, true, true, true]);
  assert.deepEqual(getWeaponStarStates(99), [true, true, true, true, true]);
  assert.equal(getWeaponStarStates(2).length, 5);
});

test('getWeaponAmmoBadge: бесконечный запас, остаток, Turn Delay и пустой магазин', () => {
  const bazooka = { ammo: -1, turnDelay: 0 };
  const napalm = { ammo: 2, turnDelay: 2 };

  assert.deepEqual(getWeaponAmmoBadge(bazooka, -1, true), {
    text: '∞',
    locked: false,
    infinite: true,
    empty: false,
  });
  assert.deepEqual(getWeaponAmmoBadge(napalm, 2, false), {
    text: 'Ход 2',
    locked: true,
    infinite: false,
    empty: true,
  });
  assert.deepEqual(getWeaponAmmoBadge(napalm, 2, true), {
    text: '2',
    locked: false,
    infinite: false,
    empty: false,
  });
  assert.deepEqual(getWeaponAmmoBadge(napalm, 0, true), {
    text: '0',
    locked: false,
    infinite: false,
    empty: true,
  });
  assert.equal(getWeaponAmmoBadge(napalm, Number.NaN, true).text, '0');
});

test('getWeaponToggleAmmoText: на кнопке «—» для закрытого по ходам, иначе остаток/∞', () => {
  assert.equal(getWeaponToggleAmmoText({ ammo: -1, turnDelay: 0 }, -1, true), '∞');
  assert.equal(getWeaponToggleAmmoText({ ammo: 3, turnDelay: 1 }, 3, true), '3');
  assert.equal(getWeaponToggleAmmoText({ ammo: 3, turnDelay: 1 }, 3, false), '—');
  assert.equal(getWeaponToggleAmmoText({ ammo: 3, turnDelay: 1 }, 0, true), '0');
});
