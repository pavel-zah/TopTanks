// Unit-тесты сборки запроса на бой (node --test).
// Запуск: node --test src/meta/logic/battle.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import { createBaseBattleModifiers } from '../config/modifiers.ts';
import { CAMPAIGN_TOTAL_LEVELS, getEnemyScaling } from '../config/index.ts';
import { buildBattleRequest } from './battle.ts';
import { applyLoadoutModifiers, getCoinRewardMultiplier } from './loadout.ts';
import { getBattleModifiers } from './progression.ts';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function freeze(value) {
  return deepFreeze(value);
}

test('buildBattleRequest: дефолтный прогресс → 1 уровень, Авангард, базука', () => {
  const p = freeze(createDefaultProgress());
  const request = buildBattleRequest(p);
  assert.deepEqual(request, {
    campaignLevel: 1,
    tankId: 'avanguard',
    weaponId: 'bazooka',
    modifiers: createBaseBattleModifiers(),
    enemyScaling: getEnemyScaling(1),
  });
});

test('buildBattleRequest: уровень из currentCampaignLevel/параметра и кламп 1..30', () => {
  const p = freeze({ ...createDefaultProgress(), currentCampaignLevel: 7 });
  assert.equal(buildBattleRequest(p).campaignLevel, 7);
  assert.deepEqual(buildBattleRequest(p).enemyScaling, getEnemyScaling(7));

  const max = buildBattleRequest(p, 30);
  assert.equal(max.campaignLevel, 30);
  assert.deepEqual(max.enemyScaling, getEnemyScaling(30));

  assert.equal(buildBattleRequest(p, 0).campaignLevel, 1);
  assert.equal(buildBattleRequest(p, -5).campaignLevel, 1);
  assert.equal(buildBattleRequest(p, 999).campaignLevel, CAMPAIGN_TOTAL_LEVELS);
  assert.equal(buildBattleRequest(p, Number.NaN).campaignLevel, 1);
});

test('buildBattleRequest: выбранные танк/оружие и fallback при недоступности', () => {
  const base = createDefaultProgress();
  let p = freeze({
    ...base,
    selectedTankId: 'cryo',
    selectedWeaponId: 'ice_shell',
    tanks: {
      ...base.tanks,
      cryo: { ...base.tanks.cryo, unlocked: true },
    },
  });
  let request = buildBattleRequest(p);
  assert.equal(request.tankId, 'cryo');
  assert.equal(request.weaponId, 'ice_shell');
  assert.deepEqual(request.modifiers, getBattleModifiers(p));

  // 5-й слот (frost_mine) закрыт на 1★ → fallback 'bazooka'
  p = freeze({ ...p, selectedWeaponId: 'frost_mine' });
  assert.equal(buildBattleRequest(p).weaponId, 'bazooka');

  // 2★ открывает 5-й слот
  p = freeze({
    ...p,
    tanks: { ...p.tanks, cryo: { ...p.tanks.cryo, stars: 2 } },
  });
  assert.equal(buildBattleRequest(p).weaponId, 'frost_mine');

  // пушка чужого танка → fallback 'bazooka'
  p = freeze({ ...p, selectedWeaponId: 'laser' });
  assert.equal(buildBattleRequest(p).weaponId, 'bazooka');

  // неизвестная пушка → fallback 'bazooka'
  p = freeze({ ...p, selectedWeaponId: 'unknown' });
  assert.equal(buildBattleRequest(p).weaponId, 'bazooka');

  // выбранный танк заблокирован (битое сохранение) → Авангард + базука
  p = freeze({
    ...p,
    selectedWeaponId: 'ice_shell',
    tanks: { ...p.tanks, cryo: { ...p.tanks.cryo, unlocked: false } },
  });
  request = buildBattleRequest(p);
  assert.equal(request.tankId, 'avanguard');
  assert.equal(request.weaponId, 'bazooka');
  assert.deepEqual(request.modifiers, createBaseBattleModifiers());
});

test('buildBattleRequest: прокачанный танк передаёт модификаторы уровня/звёзд/мастерства', () => {
  const base = createDefaultProgress();
  const weaponLevels = {
    ...base.tanks.avanguard.weaponLevels,
    bazooka: 5,
    grenade: 5,
    airstrike: 5,
  };
  const upgraded = freeze({
    ...base,
    currentCampaignLevel: 5,
    tanks: {
      ...base.tanks,
      avanguard: {
        ...base.tanks.avanguard,
        level: 2,
        stars: 2,
        weaponLevels,
      },
    },
  });
  const request = buildBattleRequest(upgraded);
  assert.equal(request.campaignLevel, 5);
  assert.equal(request.tankId, 'avanguard');
  assert.equal(request.weaponId, 'bazooka');
  assert.deepEqual(request.modifiers, getBattleModifiers(upgraded));
  assert.ok(request.modifiers.hpMultiplier > 1.25);
  assert.ok(request.modifiers.damageMultiplier > 1.1);
  assert.ok(request.modifiers.fuelMultiplier > 1.25);
  assert.equal(request.modifiers.aimLengthMultiplier, 1.2);
  assert.equal(request.modifiers.goldenSkin, false);
  assert.deepEqual(request.enemyScaling, getEnemyScaling(5));
  // исходный прогресс не изменён
  assert.equal(upgraded.tanks.avanguard.level, 2);
});

test('buildBattleRequest: бустеры armor_plate/others попадают в модификаторы', () => {
  const base = createDefaultProgress();
  const equipped = freeze({
    ...base,
    meta: {
      ...base.meta,
      boostersInventory: { armor_plate: 1, super_charge: 1, repair_kit: 1 },
      equippedBoosters: ['armor_plate', 'super_charge', 'repair_kit'],
    },
  });
  const request = buildBattleRequest(equipped);
  assert.equal(request.modifiers.hpMultiplier, 1.2);
  assert.equal(request.modifiers.firstShotDamageMultiplier, 1.5);
  assert.equal(request.modifiers.autoRepairPercent, 0.25);
  assert.equal(request.modifiers.fuelMultiplier, 1);
  assert.equal(request.modifiers.aimLengthMultiplier, 1);
  assert.deepEqual(request.modifiers, applyLoadoutModifiers(getBattleModifiers(equipped), equipped));

  const mobility = freeze({
    ...base,
    meta: {
      ...base.meta,
      boostersInventory: { double_tank: 1, laser_ballistics: 1 },
      equippedBoosters: ['double_tank', 'laser_ballistics'],
    },
  });
  const mobilityRequest = buildBattleRequest(mobility);
  assert.equal(mobilityRequest.modifiers.fuelMultiplier, 1.4);
  assert.equal(mobilityRequest.modifiers.aimLengthMultiplier, 1.5);
  assert.equal(mobilityRequest.modifiers.hpMultiplier, 1);
});

test('buildBattleRequest: навыки и активный командир добавляют баффы', () => {
  const base = createDefaultProgress();
  const progress = freeze({
    ...base,
    playerLevel: 3,
    meta: {
      ...base.meta,
      skills: { engineer: 2, mechanic: 1, lucky: 1, marauder: 2 },
      unlockedCaptains: ['sergeant', 'storm'],
      activeCaptainId: 'storm',
    },
  });
  const request = buildBattleRequest(progress);
  assert.equal(request.modifiers.explosionDamageMultiplier, 1.1);
  assert.equal(request.modifiers.incomingDamageMultiplier, 0.95);
  assert.equal(request.modifiers.critChance, 0.05);
  assert.equal(request.modifiers.critMultiplier, 1.35);
  assert.equal(request.modifiers.playerWindFactor, 0.7);
  assert.equal(request.modifiers.barrelProximityDamageMultiplier, 1);
  assert.deepEqual(request.modifiers, applyLoadoutModifiers(getBattleModifiers(progress), progress));
  // Мародёр влияет только на монеты, не на боевые модификаторы.
  assert.equal(getCoinRewardMultiplier(progress), 1.2);

  const sergeant = freeze({
    ...progress,
    meta: { ...progress.meta, activeCaptainId: 'sergeant' },
  });
  const sergeantRequest = buildBattleRequest(sergeant);
  assert.equal(sergeantRequest.modifiers.barrelProximityDamageMultiplier, 1.1);
  assert.equal(sergeantRequest.modifiers.playerWindFactor, 1);

  const cryo = freeze({
    ...progress,
    meta: { ...progress.meta, unlockedCaptains: ['sergeant', 'cryo', 'titan'] },
  });
  assert.equal(buildBattleRequest({ ...cryo, meta: { ...cryo.meta, activeCaptainId: 'cryo' } }).modifiers.crateDropDistanceMultiplier, 0.75);
  assert.equal(buildBattleRequest({ ...cryo, meta: { ...cryo.meta, activeCaptainId: 'titan' } }).modifiers.suddenDeathShieldHp, 500);
});
