// Unit-тесты единого расчёта боя BattleLoadout (node --test).
// Запуск: npm test / node --test src/game/battleLoadout.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../meta/defaults.ts';
import { META_WEAPONS } from '../meta/config/weapons.ts';
import { TANK_CONFIGS } from '../meta/config/tanks.ts';
import { applyLoadoutModifiers } from '../meta/logic/loadout.ts';
import {
  calculateTankStats,
  getBattleModifiers,
} from '../meta/logic/progression.ts';
import { buySkin, selectSkin, unlockSkin } from '../meta/logic/skins.ts';
import { TANK_IDS, WEAPON_IDS_BY_TANK } from '../meta/types.ts';
import { WEAPONS, BATTLE_WEAPONS, EXTRA_WEAPONS, getBattleWeaponConfig, getWeaponConfig } from './configs/weapons.ts';
import { WEAPON_FX } from './constants.ts';
import {
  buildBattleLoadout,
  BASE_AIM_TRAJECTORY_LENGTH,
  BOOSTER_ICON_NAMES,
  computeAimPreviewFraction,
} from './battleLoadout.ts';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function makeProgress(patch = {}, metaPatch = {}, tankPatches = {}) {
  const base = createDefaultProgress();
  const tanks = { ...base.tanks };
  for (const [tankId, tankPatch] of Object.entries(tankPatches)) {
    tanks[tankId] = { ...tanks[tankId], ...tankPatch };
  }
  return deepFreeze({
    ...base,
    ...patch,
    tanks,
    meta: { ...base.meta, ...metaPatch },
  });
}

function allWeaponsMaxed(tankId) {
  const levels = {};
  for (const weaponId of WEAPON_IDS_BY_TANK[tankId]) {
    levels[weaponId] = 5;
  }
  return levels;
}

function expectedWeaponMultipliers(weaponId, level) {
  const meta = META_WEAPONS[weaponId];
  return {
    damageMultiplier: Math.round((1 + (meta.damagePerLevel * level) / meta.baseDamage) * 1e4) / 1e4,
    radiusMultiplier: Math.round((1 + (meta.radiusPerLevel * level) / meta.baseRadius) * 1e4) / 1e4,
  };
}

test('buildBattleLoadout: дефолтный прогресс — Авангард, 4 открытые пушки, базовые статы', () => {
  const progress = makeProgress();
  const loadout = buildBattleLoadout(progress);

  assert.equal(loadout.campaignLevel, 1);
  assert.equal(loadout.tankId, 'avanguard');
  assert.equal(loadout.tankName, 'Авангард');
  assert.equal(loadout.tankSpriteVariant, 'avanguard');
  assert.equal(loadout.tankConfig, TANK_CONFIGS.avanguard);

  assert.equal(loadout.weapons.length, 6);
  assert.deepEqual(
    loadout.weapons.map((weapon) => weapon.id),
    [...WEAPON_IDS_BY_TANK.avanguard],
  );
  assert.deepEqual(
    loadout.weapons.map((weapon) => weapon.unlocked),
    [true, true, true, true, false, false],
  );
  assert.deepEqual(
    loadout.unlockedWeapons.map((weapon) => weapon.id),
    ['bazooka', 'grenade', 'airstrike', 'shotgun'],
  );
  assert.equal(loadout.weapons[4].unlockStars, 2);
  assert.equal(loadout.weapons[5].unlockStars, 3);
  assert.equal(loadout.weapons[4].unlockStars, 2);

  assert.equal(loadout.startingWeaponId, 'bazooka');
  assert.equal(loadout.startingWeapon.battleId, 'bazooka');
  assert.equal(loadout.startingWeapon.battleConfig, getWeaponConfig('bazooka'));

  for (const weapon of loadout.weapons) {
    assert.equal(weapon.level, 0);
    assert.equal(weapon.damageMultiplier, 1);
    assert.equal(weapon.radiusMultiplier, 1);
    assert.equal(weapon.battleConfig.damage, META_WEAPONS[weapon.id].baseDamage);
    assert.equal(weapon.battleConfig.blastRadius, META_WEAPONS[weapon.id].baseRadius);
  }

  assert.equal(loadout.stats.baseMaxHp, 3000);
  assert.equal(loadout.stats.maxHp, 3000);
  assert.equal(loadout.stats.effectiveMaxHp, 3000);
  assert.equal(loadout.stats.maxFuelPerTurn, 200);
  assert.equal(loadout.stats.baseAimTrajectoryLength, BASE_AIM_TRAJECTORY_LENGTH);
  assert.equal(loadout.stats.aimTrajectoryLength, BASE_AIM_TRAJECTORY_LENGTH);
  assert.equal(loadout.stats.aimLengthMultiplier, 1);
  assert.equal(loadout.stats.aimPreviewFraction, WEAPON_FX.previewBaseFraction);
  assert.ok(
    loadout.stats.aimPreviewFraction >= 0.25 && loadout.stats.aimPreviewFraction <= 0.35,
    'базовый пунктир показывает первые ~30% полёта',
  );
  assert.equal(loadout.stats.damageMultiplier, 1);
  assert.equal(loadout.stats.tankDamageMultiplier, 1);
  assert.equal(loadout.stats.explosionDamageMultiplier, 1);
  assert.equal(loadout.stats.critChance, 0);
  assert.equal(loadout.stats.critMultiplier, 1.35);
  assert.equal(loadout.stats.incomingDamageMultiplier, 1);
  assert.equal(loadout.stats.playerWindFactor, 1);
  assert.equal(loadout.stats.crateDropDistanceMultiplier, 1);
  assert.equal(loadout.stats.suddenDeathShieldHp, 0);
  assert.equal(loadout.stats.firstShotDamageMultiplier, 1);
  assert.equal(loadout.stats.autoRepairPercent, 0);
  assert.equal(loadout.stats.goldenSkin, false);

  assert.deepEqual(loadout.activeBoosters, []);
  assert.equal(loadout.activeCaptainId, null);
  assert.equal(loadout.captain, null);
  assert.equal(loadout.coinRewardMultiplier, 1);
  assert.deepEqual(loadout.modifiers, getBattleModifiers(progress));
});

test('buildBattleLoadout: ростер 4/5/6 пушек по звёздам и fallback стартового оружия/танка', () => {
  const base = createDefaultProgress();
  const make = (tankPatch, patch = {}) =>
    makeProgress(patch, {}, { cryo: { unlocked: true, ...tankPatch } });

  const oneStar = buildBattleLoadout(make({ stars: 1 }, { selectedTankId: 'cryo', selectedWeaponId: 'ice_shell' }));
  assert.equal(oneStar.tankId, 'cryo');
  assert.equal(oneStar.tankName, 'Крио');
  assert.equal(oneStar.tankSpriteVariant, 'cryo');
  assert.deepEqual(
    oneStar.unlockedWeapons.map((weapon) => weapon.id),
    ['bazooka', 'grenade', 'ice_shell', 'shotgun'],
  );
  assert.equal(oneStar.startingWeaponId, 'ice_shell');

  // 5-й слот закрыт на 1★ → fallback на первую доступную базуку.
  const lockedFive = buildBattleLoadout(
    make({ stars: 1 }, { selectedTankId: 'cryo', selectedWeaponId: 'frost_mine' }),
  );
  assert.equal(lockedFive.startingWeaponId, 'bazooka');

  // 2★ открывает 5-й слот (frost_mine), 6-й (blizzard) ещё закрыт.
  const twoStars = buildBattleLoadout(
    make({ stars: 2 }, { selectedTankId: 'cryo', selectedWeaponId: 'frost_mine' }),
  );
  assert.equal(twoStars.unlockedWeapons.length, 5);
  assert.equal(twoStars.startingWeaponId, 'frost_mine');
  assert.equal(twoStars.weapons[5].unlocked, false);

  // 3★ открывает 6-й слот.
  const threeStars = buildBattleLoadout(
    make({ stars: 3 }, { selectedTankId: 'cryo', selectedWeaponId: 'blizzard' }),
  );
  assert.equal(threeStars.unlockedWeapons.length, 6);
  assert.equal(threeStars.startingWeaponId, 'blizzard');

  // Пушка чужого танка / неизвестная → fallback на базуку.
  const foreign = buildBattleLoadout({
    ...base,
    selectedWeaponId: 'laser',
  });
  assert.equal(foreign.startingWeaponId, 'bazooka');
  const unknown = buildBattleLoadout({
    ...base,
    selectedWeaponId: 'unknown',
  });
  assert.equal(unknown.startingWeaponId, 'bazooka');

  // Выбранный, но заблокированный танк → Авангард.
  const lockedTank = buildBattleLoadout({
    ...base,
    selectedTankId: 'inferno',
    selectedWeaponId: 'napalm',
  });
  assert.equal(lockedTank.tankId, 'avanguard');
  assert.equal(lockedTank.startingWeaponId, 'bazooka');

  // Все 5 танков дают свой ростер из 6 пушек.
  for (const tankId of TANK_IDS) {
    const loadout = buildBattleLoadout(
      makeProgress({ selectedTankId: tankId }, {}, { [tankId]: { unlocked: true, stars: 3 } }),
    );
    assert.equal(loadout.tankId, tankId);
    assert.equal(loadout.weapons.length, 6);
    assert.deepEqual(
      loadout.weapons.map((weapon) => weapon.id),
      [...WEAPON_IDS_BY_TANK[tankId]],
    );
    assert.equal(loadout.unlockedWeapons.length, 6);
    assert.equal(loadout.startingWeaponId, 'bazooka');
  }
});

test('buildBattleLoadout: уровень прокачки каждой пушки даёт множители урона и радиуса', () => {
  const progress = makeProgress(
    { selectedTankId: 'cryo', selectedWeaponId: 'ice_shell' },
    {},
    {
      cryo: {
        unlocked: true,
        stars: 3,
        weaponLevels: {
          bazooka: 5,
          grenade: 0,
          ice_shell: 3,
          shotgun: 1,
          frost_mine: 2,
          blizzard: 5,
        },
      },
    },
  );
  const loadout = buildBattleLoadout(progress);
  assert.equal(loadout.startingWeaponId, 'ice_shell');
  assert.equal(loadout.startingWeapon.level, 3);

  const byId = Object.fromEntries(loadout.weapons.map((weapon) => [weapon.id, weapon]));
  for (const [id, level] of [
    ['bazooka', 5],
    ['grenade', 0],
    ['ice_shell', 3],
    ['shotgun', 1],
    ['frost_mine', 2],
    ['blizzard', 5],
  ]) {
    const weapon = byId[id];
    assert.equal(weapon.level, level);
    const expected = expectedWeaponMultipliers(id, level);
    assert.equal(weapon.damageMultiplier, expected.damageMultiplier, `${id}: урон`);
    assert.equal(weapon.radiusMultiplier, expected.radiusMultiplier, `${id}: радиус`);
  }
  // Базовая пушка 5 уровня: +17.8% урона и +27.8% радиуса (4*5/45 и 4*5/72).
  assert.equal(byId.bazooka.damageMultiplier, 1.4444);
  assert.equal(byId.bazooka.radiusMultiplier, 1.2778);
});

test('buildBattleLoadout: статы с уровнем, звёздами, мастерством, навыками и бустерами', () => {
  const progress = makeProgress(
    { playerLevel: 3 },
    {
      boostersInventory: {
        armor_plate: 1,
        double_tank: 1,
        laser_ballistics: 1,
        super_charge: 1,
        repair_kit: 1,
      },
      equippedBoosters: ['armor_plate', 'double_tank', 'laser_ballistics'],
      skills: { engineer: 2, mechanic: 2, scout: 1, lucky: 2, marauder: 3 },
    },
    {
      avanguard: {
        level: 5,
        stars: 2,
        weaponLevels: allWeaponsMaxed('avanguard'),
      },
    },
  );

  const tankStats = calculateTankStats('avanguard', progress);
  const baseMods = getBattleModifiers(progress);
  const loadout = buildBattleLoadout(progress);

  // hpMultiplier модификаторов округлён до 4 знаков, поэтому броня даёт чуть иной прирост.
  const maxHp =
    Math.round(tankStats.hp * (loadout.modifiers.hpMultiplier / baseMods.hpMultiplier) * 100) /
    100;
  const maxFuel = Math.round(tankStats.fuel * 1.4 * 100) / 100;
  const tankDamageMultiplier =
    Math.round((tankStats.damage / TANK_CONFIGS.avanguard.baseStats.damage) * 1e4) / 1e4;
  const engineer = 1 + 0.05 * 2;
  const damageMultiplier = Math.round(tankDamageMultiplier * engineer * 1e4) / 1e4;
  const aimMultiplier =
    Math.round(baseMods.aimLengthMultiplier * (1 + 0.06 * 1) * 1.5 * 1e4) / 1e4;

  assert.equal(loadout.stats.baseMaxHp, tankStats.hp);
  assert.equal(loadout.stats.maxHp, maxHp);
  assert.equal(loadout.stats.maxFuelPerTurn, maxFuel);
  assert.equal(loadout.stats.tankDamageMultiplier, tankDamageMultiplier);
  assert.equal(loadout.stats.damageMultiplier, damageMultiplier);
  assert.equal(loadout.stats.explosionDamageMultiplier, 1.1);
  assert.equal(loadout.stats.incomingDamageMultiplier, 0.9);
  assert.equal(loadout.stats.effectiveMaxHp, Math.round((maxHp / 0.9) * 100) / 100);
  assert.equal(loadout.stats.aimLengthMultiplier, aimMultiplier);
  assert.equal(
    loadout.stats.aimTrajectoryLength,
    Math.round(BASE_AIM_TRAJECTORY_LENGTH * aimMultiplier * 100) / 100,
  );
  assert.equal(
    loadout.stats.aimPreviewFraction,
    computeAimPreviewFraction(aimMultiplier),
  );
  assert.ok(
    loadout.stats.aimPreviewFraction > WEAPON_FX.previewBaseFraction &&
      loadout.stats.aimPreviewFraction <= WEAPON_FX.previewMaxFraction,
    'бустеры/навык Разведчик увеличивают видимую дугу, но не раскрывают весь полёт',
  );
  assert.equal(loadout.stats.critChance, 0.1);
  assert.equal(loadout.stats.critMultiplier, 1.35);
  assert.equal(loadout.stats.goldenSkin, true);
  assert.equal(loadout.coinRewardMultiplier, 1.3);
  assert.equal(
    loadout.modifiers.hpMultiplier,
    Math.round((tankStats.hp / TANK_CONFIGS.avanguard.baseStats.hp) * 1.2 * 1e4) / 1e4,
  );
  assert.deepEqual(
    loadout.modifiers,
    applyLoadoutModifiers(getBattleModifiers(progress), progress),
  );

  assert.deepEqual(
    loadout.activeBoosters.map((booster) => booster.id),
    ['armor_plate', 'double_tank', 'laser_ballistics'],
  );
  assert.equal(loadout.activeBoosters[0].title, 'Бронепластина');
  assert.equal(loadout.activeBoosters[0].icon, 'booster-armor');
  assert.equal(loadout.activeBoosters[0].icon, BOOSTER_ICON_NAMES.armor_plate);
  assert.equal(loadout.activeBoosters[0].hpMultiplier, 1.2);
  assert.equal(loadout.activeBoosters[1].fuelMultiplier, 1.4);
  assert.equal(loadout.activeBoosters[2].aimLengthMultiplier, 1.5);
});

test('buildBattleLoadout: Супер-заряд, Ремкомплект и снимок запроса до списания', () => {
  const progress = makeProgress(
    {},
    {
      boostersInventory: { super_charge: 1, repair_kit: 1 },
      equippedBoosters: ['super_charge', 'repair_kit'],
    },
  );
  const loadout = buildBattleLoadout(progress);
  assert.equal(loadout.stats.firstShotDamageMultiplier, 1.5);
  assert.equal(loadout.stats.autoRepairPercent, 0.25);
  assert.deepEqual(
    loadout.activeBoosters.map((booster) => booster.id),
    ['super_charge', 'repair_kit'],
  );
  assert.equal(loadout.activeBoosters[0].firstShotDamageMultiplier, 1.5);
  assert.equal(loadout.activeBoosters[1].autoRepairPercent, 0.25);

  // Снимок запроса (до списания): activeBoosterIds + modifiers дают те же баффы.
  const snapshot = makeProgress(
    {},
    {
      boostersInventory: { armor_plate: 1 },
      equippedBoosters: ['armor_plate'],
    },
  );
  const requestModifiers = applyLoadoutModifiers(getBattleModifiers(snapshot), snapshot);
  const fromRequest = buildBattleLoadout(snapshot, {
    tankId: 'avanguard',
    weaponId: 'bazooka',
    activeBoosterIds: ['armor_plate'],
    modifiers: requestModifiers,
  });
  assert.equal(fromRequest.stats.maxHp, 3600);
  assert.deepEqual(fromRequest.activeBoosters.map((booster) => booster.id), ['armor_plate']);

  // Список бустеров фильтрует неизвестные id и дубли.
  const filtered = buildBattleLoadout(snapshot, {
    activeBoosterIds: ['armor_plate', 'armor_plate', 'unknown'],
    modifiers: requestModifiers,
  });
  assert.deepEqual(filtered.activeBoosters.map((booster) => booster.id), ['armor_plate']);
});

test('buildBattleLoadout: командиры применяются только выбранные и открытые', () => {
  const base = createDefaultProgress();
  const make = (activeCaptainId, unlockedCaptains = ['sergeant', 'storm', 'cryo', 'titan']) =>
    makeProgress(
      { playerLevel: 3 },
      { unlockedCaptains, activeCaptainId },
    );

  const sergeant = buildBattleLoadout(make('sergeant'));
  assert.equal(sergeant.activeCaptainId, 'sergeant');
  assert.equal(sergeant.captain.id, 'sergeant');
  assert.equal(sergeant.captain.title, 'Сержант Взрыв');
  assert.equal(sergeant.stats.barrelProximityDamageMultiplier, 1.1);

  const storm = buildBattleLoadout(make('storm'));
  assert.equal(storm.activeCaptainId, 'storm');
  assert.equal(storm.stats.playerWindFactor, 0.7);

  const cryo = buildBattleLoadout(make('cryo'));
  assert.equal(cryo.activeCaptainId, 'cryo');
  assert.equal(cryo.stats.crateDropDistanceMultiplier, 0.75);

  const titan = buildBattleLoadout(make('titan'));
  assert.equal(titan.activeCaptainId, 'titan');
  assert.equal(titan.stats.suddenDeathShieldHp, 900);

  // Неоткрытый командир игнорируется.
  const locked = buildBattleLoadout(make('storm', ['sergeant']));
  assert.equal(locked.activeCaptainId, null);
  assert.equal(locked.captain, null);
  assert.equal(locked.stats.playerWindFactor, 1);

  const none = buildBattleLoadout(make(null));
  assert.equal(none.activeCaptainId, null);
  assert.equal(none.captain, null);
  assert.equal(buildBattleLoadout(base).activeCaptainId, null);
});

test('конфиги: все 18 мета-пушек имеют боевые конфиги с положительными числами и поведением', () => {
  const metaIds = Object.keys(META_WEAPONS);
  assert.equal(metaIds.length, 18);
  assert.equal(EXTRA_WEAPONS.length, 15);
  assert.equal(BATTLE_WEAPONS.length, 18);
  assert.equal(new Set(BATTLE_WEAPONS.map((weapon) => weapon.id)).size, 18);
  assert.deepEqual(
    WEAPONS.map((weapon) => weapon.id),
    ['bazooka', 'shotgun', 'grenade'],
  );

  for (const metaId of metaIds) {
    const battle = getBattleWeaponConfig(metaId);
    assert.ok(battle, `нет боевого конфига для ${metaId}`);
    assert.equal(battle.id, metaId);
    assert.equal(getWeaponConfig(metaId), battle);
    assert.equal(battle.name, META_WEAPONS[metaId].name);
    assert.ok(battle.damage > 0, `${metaId}: damage`);
    assert.ok(battle.blastRadius > 0, `${metaId}: blastRadius`);
    assert.ok(battle.splashMaxDamage > 0, `${metaId}: splashMax`);
    assert.ok(battle.splashMinDamage > 0, `${metaId}: splashMin`);
    assert.ok(battle.splashMinDamage <= battle.splashMaxDamage, `${metaId}: splash порядок`);
    assert.ok(battle.craterRadius > 0, `${metaId}: crater`);
    assert.ok(battle.knockbackForce > 0, `${metaId}: knockback`);
    assert.ok(battle.projectilesCount >= 1, `${metaId}: projectilesCount`);
    assert.ok(battle.fuseTime >= 0, `${metaId}: fuseTime`);
    assert.ok(battle.turnDelay >= 0, `${metaId}: turnDelay`);
    assert.ok(battle.ammo === -1 || battle.ammo > 0, `${metaId}: ammo`);
  }
  assert.equal(getBattleWeaponConfig('unknown'), undefined);
  assert.equal(getWeaponConfig('missing'), undefined);

  // Базовые 3 конфига: урон масштабирован ×18 (большие цифры), радиусы прежние.
  assert.equal(getWeaponConfig('bazooka').damage, 810);
  assert.equal(getWeaponConfig('bazooka').blastRadius, 72);
  assert.equal(getWeaponConfig('bazooka').splashMaxDamage, 576);
  assert.equal(getWeaponConfig('bazooka').knockbackForce, 800);
  assert.equal(getWeaponConfig('grenade').damage, 684);
  assert.equal(getWeaponConfig('grenade').bounces, true);
  assert.equal(getWeaponConfig('shotgun').damage, 288);
  assert.equal(getWeaponConfig('shotgun').projectilesCount, 2);
  assert.equal(getWeaponConfig('meteor').damage, 1296);
  assert.equal(getWeaponConfig('meteor').knockbackForce, 1200);

  // Категории/особые поведения для C.2.
  assert.equal(getWeaponConfig('airstrike').category, 'airstrike');
  assert.equal(getWeaponConfig('airstrike').behavior, 'airstrike');
  assert.equal(getWeaponConfig('barrage').behavior, 'barrage');
  assert.ok(getWeaponConfig('barrage').projectilesCount >= 3);
  assert.equal(getWeaponConfig('laser').category, 'hitscan');
  assert.equal(getWeaponConfig('laser').behavior, 'laser');
  assert.equal(getWeaponConfig('ice_shell').behavior, 'ice_shell');
  assert.ok(getWeaponConfig('ice_shell').freezeTurns >= 1);
  assert.equal(getWeaponConfig('frost_mine').behavior, 'mine');
  assert.ok(getWeaponConfig('frost_mine').freezeTurns >= 1);
  assert.equal(getWeaponConfig('blizzard').behavior, 'blizzard');
  assert.equal(getWeaponConfig('napalm').behavior, 'napalm');
  assert.ok(getWeaponConfig('napalm').fireZoneTurns >= 2);
  assert.equal(getWeaponConfig('firestorm').behavior, 'firestorm');
  assert.equal(getWeaponConfig('meteor').behavior, 'meteor');
  assert.equal(getWeaponConfig('bunker_buster').pierceTerrain, true);
  assert.equal(getWeaponConfig('heavy_mine').behavior, 'mine');
  assert.ok(getWeaponConfig('heavy_mine').blastRadius > getWeaponConfig('frost_mine').blastRadius);
  assert.equal(getWeaponConfig('earthquake').behavior, 'earthquake');
  assert.equal(getWeaponConfig('rocket_salvo').projectilesCount, 3);
  assert.equal(getWeaponConfig('homing_rocket').behavior, 'homing_rocket');
  assert.ok(getWeaponConfig('homing_rocket').homingStrength > 0);
});

test('прицел: базовая длина уменьшена под начальную дугу, а множитель ограничен долей полёта', () => {
  assert.ok(BASE_AIM_TRAJECTORY_LENGTH > 0);
  assert.ok(BASE_AIM_TRAJECTORY_LENGTH <= 18, 'базовый пунктир не показывает весь полёт');
  assert.equal(BASE_AIM_TRAJECTORY_LENGTH, WEAPON_FX.previewSteps);
  assert.ok(WEAPON_FX.previewStep > 0 && WEAPON_FX.previewMaxSteps > 0);

  assert.equal(computeAimPreviewFraction(1), WEAPON_FX.previewBaseFraction);
  assert.ok(computeAimPreviewFraction(0.5) >= WEAPON_FX.previewBaseFraction);
  assert.ok(computeAimPreviewFraction(Number.NaN) === WEAPON_FX.previewBaseFraction);
  const scout = computeAimPreviewFraction(1.3);
  const laser = computeAimPreviewFraction(1.5);
  assert.ok(scout > WEAPON_FX.previewBaseFraction);
  assert.ok(laser >= scout);
  assert.ok(laser <= WEAPON_FX.previewMaxFraction);
  assert.equal(computeAimPreviewFraction(10), WEAPON_FX.previewMaxFraction);
  assert.ok(
    WEAPON_FX.previewMaxFraction < 0.5,
    'даже с максимальными бустерами видна меньше половины полёта',
  );
});

test('калибры кратеров: все 18 пушек укладываются в 4 ступени таблицы 24/52/80/105', () => {
  const tiers = [
    [20, 26],
    [46, 56],
    [70, 88],
    [95, 115],
  ];
  for (const weapon of BATTLE_WEAPONS) {
    const inTier = tiers.some(
      ([min, max]) => weapon.craterRadius >= min && weapon.craterRadius <= max,
    );
    assert.ok(inTier, `${weapon.id}: craterRadius ${weapon.craterRadius} вне калибров таблицы`);
  }

  assert.equal(getWeaponConfig('shotgun').craterRadius, 24);
  assert.equal(getWeaponConfig('bazooka').craterRadius, 52);
  assert.equal(getWeaponConfig('grenade').craterRadius, 52);
  assert.equal(getWeaponConfig('ice_shell').craterRadius, 52);
  assert.equal(getWeaponConfig('frost_mine').craterRadius, 80);
  assert.equal(getWeaponConfig('heavy_mine').craterRadius, 80);
  assert.equal(getWeaponConfig('bunker_buster').craterRadius, 105);
  assert.equal(getWeaponConfig('meteor').craterRadius, 105);
  assert.equal(getWeaponConfig('earthquake').craterRadius, 105);

  const radii = BATTLE_WEAPONS.map((weapon) => weapon.craterRadius);
  const min = Math.min(...radii);
  const max = Math.max(...radii);
  assert.ok(max / min >= 3, `разброс калибров ${min}..${max} меньше 3×`);
});

test('buildBattleLoadout: аддитивная кривая звёзд 1.12/1.27/1.45/1.65 и tankSkinId', () => {
  const starCases = [
    [1, 1],
    [2, 1.12],
    [3, 1.27],
    [4, 1.45],
    [5, 1.65],
  ];
  for (const [stars, multiplier] of starCases) {
    const progress = makeProgress({}, {}, { avanguard: { stars } });
    const loadout = buildBattleLoadout(progress);
    assert.equal(loadout.modifiers.hpMultiplier, multiplier, `${stars}★ hp`);
    assert.equal(loadout.modifiers.damageMultiplier, multiplier, `${stars}★ damage`);
    assert.equal(loadout.modifiers.fuelMultiplier, multiplier, `${stars}★ fuel`);
    assert.equal(loadout.stats.maxHp, Math.round(3000 * multiplier * 100) / 100);
  }

  const base = createDefaultProgress();
  const withCamo = makeProgress({
    unlockedSkins: { ...base.unlockedSkins, avanguard: ['default', 'camo'] },
    selectedSkins: { ...base.selectedSkins, avanguard: 'camo' },
  });
  assert.equal(buildBattleLoadout(withCamo).tankSkinId, 'camo');
  // Явный закрытый скин игнорируется → выбранный из прогресса.
  assert.equal(buildBattleLoadout(withCamo, { skinId: 'neon' }).tankSkinId, 'camo');
  // Открытый явный скин используется.
  const withNeon = makeProgress({
    unlockedSkins: { ...base.unlockedSkins, avanguard: ['default', 'camo', 'neon'] },
    selectedSkins: { ...base.selectedSkins, avanguard: 'camo' },
  });
  assert.equal(buildBattleLoadout(withNeon, { skinId: 'neon' }).tankSkinId, 'neon');
  assert.equal(buildBattleLoadout(makeProgress()).tankSkinId, 'default');
});

test('buildBattleLoadout: скин из покупки/выбора и отдельный скин второго PvP-танка', () => {
  const base = createDefaultProgress();
  const rich = {
    ...base,
    coins: 5000,
    gems: 100,
    tanks: {
      ...base.tanks,
      cryo: { ...base.tanks.cryo, unlocked: true },
    },
  };

  // Покупка скина камуфляж сразу выбирает его для Авангарда.
  const bought = buySkin(rich, 'avanguard', 'camo');
  assert.equal(bought.ok, true);
  assert.equal(buildBattleLoadout(bought.progress).tankSkinId, 'camo');

  // Для Крио открываем и выбираем неон; второй PvP-лоадаут берёт скин своего танка.
  const withNeon = unlockSkin(bought.progress, 'cryo', 'neon').progress;
  const selected = selectSkin(withNeon, 'cryo', 'neon');
  assert.equal(selected.ok, true);

  const p1 = buildBattleLoadout(selected.progress, { tankId: 'avanguard' });
  const p2 = buildBattleLoadout(selected.progress, { tankId: 'cryo' });
  assert.equal(p1.tankSkinId, 'camo');
  assert.equal(p2.tankSkinId, 'neon');
  assert.equal(buildBattleLoadout(selected.progress).tankSkinId, 'camo');
});
