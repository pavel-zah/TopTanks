// Unit-тесты чистой логики бустеров, навыков и командиров (node --test, Node 24).
// Запуск: node --test src/meta/logic/loadout.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import { createBaseBattleModifiers } from '../config/modifiers.ts';
import {
  BOOSTER_DEFS,
  BOOSTER_PRICES,
  MAX_BOOSTER_COUNT,
  MAX_EQUIPPED_BOOSTERS,
  getBoosterDef,
} from '../config/boosters.ts';
import {
  MAX_SKILL_LEVEL,
  SKILL_DEFS,
  SKILL_UPGRADE_COSTS,
  getSkillDef,
  getSkillUpgradeCost,
} from '../config/skills.ts';
import {
  CAPTAIN_DEFS,
  CAPTAINS_UNLOCK_PLAYER_LEVEL,
  getCaptainDef,
} from '../config/captains.ts';
import { BOOSTER_IDS, CAPTAIN_IDS, SKILL_IDS } from '../types.ts';
import {
  addBooster,
  applyLoadoutModifiers,
  buyBooster,
  canUnlockCaptain,
  canUpgradeSkill,
  consumeEquippedBoosters,
  getCoinRewardMultiplier,
  getSkillLevel,
  grantFreeCaptains,
  isCaptainsUnlocked,
  selectCaptain,
  toggleBoosterEquip,
  unlockCaptain,
  upgradeSkill,
} from './loadout.ts';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function makeProgress(patch = {}, metaPatch = {}) {
  const base = createDefaultProgress();
  return deepFreeze({
    ...base,
    ...patch,
    meta: { ...base.meta, ...metaPatch },
  });
}

test('конфиги: 5 бустеров, 6 навыков, 4 командира, цены и эффекты по ТЗ', () => {
  assert.deepEqual(
    BOOSTER_DEFS.map((def) => def.id),
    [...BOOSTER_IDS],
  );
  assert.deepEqual(BOOSTER_PRICES, {
    armor_plate: 100,
    double_tank: 80,
    laser_ballistics: 120,
    super_charge: 150,
    repair_kit: 120,
  });
  assert.equal(MAX_BOOSTER_COUNT, 9999);
  assert.equal(MAX_EQUIPPED_BOOSTERS, 3);
  for (const def of BOOSTER_DEFS) {
    assert.equal(def.price, BOOSTER_PRICES[def.id]);
    assert.ok(def.title.length > 0);
    assert.ok(def.description.length > 0);
    assert.equal(getBoosterDef(def.id), def);
  }
  assert.equal(getBoosterDef('unknown'), undefined);
  assert.equal(getBoosterDef('armor_plate').hpMultiplier, 1.2);
  assert.equal(getBoosterDef('double_tank').fuelMultiplier, 1.4);
  assert.equal(getBoosterDef('laser_ballistics').aimLengthMultiplier, 1.5);
  assert.equal(getBoosterDef('super_charge').firstShotDamageMultiplier, 1.5);
  assert.equal(getBoosterDef('repair_kit').autoRepairPercent, 0.25);

  assert.deepEqual(
    SKILL_DEFS.map((def) => def.id),
    [...SKILL_IDS],
  );
  assert.equal(MAX_SKILL_LEVEL, 5);
  assert.equal(SKILL_UPGRADE_COSTS.length, MAX_SKILL_LEVEL);
  const skillDefs = Object.fromEntries(SKILL_DEFS.map((def) => [def.id, def]));
  assert.equal(skillDefs.engineer.valuePerLevel, 0.05);
  assert.equal(skillDefs.mechanic.valuePerLevel, 0.05);
  assert.equal(skillDefs.scout.valuePerLevel, 0.06);
  assert.equal(skillDefs.marauder.valuePerLevel, 0.1);
  assert.equal(skillDefs.pyro.valuePerLevel, 0.08);
  assert.equal(skillDefs.lucky.valuePerLevel, 0.05);
  for (const def of SKILL_DEFS) {
    assert.ok(def.title.length > 0);
    assert.ok(def.description.length > 0);
    assert.equal(getSkillDef(def.id), def);
  }
  assert.equal(getSkillDef('unknown'), undefined);

  for (let level = 0; level < MAX_SKILL_LEVEL; level += 1) {
    const cost = getSkillUpgradeCost('engineer', level);
    assert.deepEqual(cost, SKILL_UPGRADE_COSTS[level]);
    assert.ok(cost.coins > 0 && cost.parts > 0);
  }
  assert.equal(getSkillUpgradeCost('engineer', MAX_SKILL_LEVEL), null);
  assert.equal(getSkillUpgradeCost('engineer', -1), null);
  assert.equal(getSkillUpgradeCost('engineer', 1.5), null);
  assert.equal(getSkillUpgradeCost('unknown', 0), null);
  // Возвращаемая стоимость — копия, таблица не мутируется
  const costCopy = getSkillUpgradeCost('engineer', 0);
  costCopy.coins = 0;
  assert.deepEqual(getSkillUpgradeCost('engineer', 0), SKILL_UPGRADE_COSTS[0]);

  assert.deepEqual(
    CAPTAIN_DEFS.map((def) => def.id),
    [...CAPTAIN_IDS],
  );
  assert.equal(CAPTAINS_UNLOCK_PLAYER_LEVEL, 3);
  const captainDefs = Object.fromEntries(CAPTAIN_DEFS.map((def) => [def.id, def]));
  assert.equal(captainDefs.sergeant.gemCost, 0);
  assert.equal(captainDefs.storm.gemCost, 15);
  assert.equal(captainDefs.cryo.gemCost, 25);
  assert.equal(captainDefs.titan.gemCost, 40);
  assert.deepEqual(captainDefs.sergeant.effect, { barrelProximityDamageMultiplier: 1.1 });
  assert.deepEqual(captainDefs.storm.effect, { playerWindFactor: 0.7 });
  assert.deepEqual(captainDefs.cryo.effect, { crateDropDistanceMultiplier: 0.75 });
  assert.deepEqual(captainDefs.titan.effect, { suddenDeathShieldHp: 500 });
  for (const def of CAPTAIN_DEFS) {
    assert.ok(def.title.length > 0);
    assert.ok(def.description.length > 0);
    assert.equal(getCaptainDef(def.id), def);
  }
  assert.equal(getCaptainDef('unknown'), undefined);
});

test('buyBooster: покупка, нехватка монет, лимит инвентаря, неизменность входа', () => {
  const poor = makeProgress({ coins: 99 });
  const r1 = buyBooster(poor, 'armor_plate');
  assert.equal(r1.ok, false);
  assert.equal(r1.progress, poor);
  assert.equal(r1.progress.coins, 99);

  const rich = makeProgress({ coins: 250 });
  const r2 = buyBooster(rich, 'armor_plate');
  assert.equal(r2.ok, true);
  assert.equal(r2.progress.coins, 150);
  assert.equal(r2.progress.meta.boostersInventory.armor_plate, 1);
  assert.equal(rich.coins, 250);
  assert.equal(rich.meta.boostersInventory.armor_plate, undefined);

  const r3 = buyBooster(r2.progress, 'armor_plate');
  assert.equal(r3.ok, true);
  assert.equal(r3.progress.coins, 50);
  assert.equal(r3.progress.meta.boostersInventory.armor_plate, 2);
  assert.equal(r2.progress.meta.boostersInventory.armor_plate, 1);

  const unknown = buyBooster(rich, 'nope');
  assert.equal(unknown.ok, false);
  assert.equal(unknown.progress, rich);

  const almost = makeProgress({ coins: 149 });
  assert.equal(buyBooster(almost, 'super_charge').ok, false);
  const exact = makeProgress({ coins: 150 });
  const exactRes = buyBooster(exact, 'super_charge');
  assert.equal(exactRes.ok, true);
  assert.equal(exactRes.progress.coins, 0);
  assert.equal(exactRes.progress.meta.boostersInventory.super_charge, 1);

  const capped = makeProgress(
    { coins: 1000 },
    { boostersInventory: { armor_plate: MAX_BOOSTER_COUNT } },
  );
  const rCapped = buyBooster(capped, 'armor_plate');
  assert.equal(rCapped.ok, false);
  assert.equal(rCapped.progress, capped);
  assert.equal(rCapped.progress.coins, 1000);
});

test('addBooster: начисление без оплаты, лимит и валидация', () => {
  const p = makeProgress({ coins: 0 });
  const p1 = addBooster(p, 'repair_kit', 3);
  assert.notEqual(p1, p);
  assert.equal(p1.meta.boostersInventory.repair_kit, 3);
  assert.equal(p.meta.boostersInventory.repair_kit, undefined);
  assert.equal(p1.coins, 0);

  const p2 = addBooster(p1, 'repair_kit', 2);
  assert.equal(p2.meta.boostersInventory.repair_kit, 5);
  assert.equal(p1.meta.boostersInventory.repair_kit, 3);

  assert.equal(addBooster(p1, 'repair_kit', 0), p1);
  assert.equal(addBooster(p1, 'repair_kit', -5), p1);
  assert.equal(addBooster(p1, 'repair_kit', Number.NaN), p1);
  assert.equal(addBooster(p1, 'nope', 1), p1);

  const nearCap = makeProgress({}, { boostersInventory: { armor_plate: 9995 } });
  const capped = addBooster(nearCap, 'armor_plate', 10);
  assert.equal(capped.meta.boostersInventory.armor_plate, 9999);
  assert.equal(nearCap.meta.boostersInventory.armor_plate, 9995);

  const full = makeProgress({}, { boostersInventory: { armor_plate: 9999 } });
  assert.equal(addBooster(full, 'armor_plate', 1), full);
});

test('toggleBoosterEquip: наличие, максимум 3 слота, снятие и валидация', () => {
  const p = makeProgress(
    {},
    {
      boostersInventory: {
        armor_plate: 1,
        double_tank: 2,
        laser_ballistics: 1,
        super_charge: 1,
      },
    },
  );
  const noStock = toggleBoosterEquip(p, 'repair_kit');
  assert.equal(noStock.ok, false);
  assert.equal(noStock.progress, p);
  assert.equal(toggleBoosterEquip(p, 'nope').ok, false);

  const e1 = toggleBoosterEquip(p, 'armor_plate');
  assert.equal(e1.ok, true);
  assert.deepEqual(e1.progress.meta.equippedBoosters, ['armor_plate']);
  assert.deepEqual(p.meta.equippedBoosters, []);

  const e2 = toggleBoosterEquip(e1.progress, 'double_tank');
  const e3 = toggleBoosterEquip(e2.progress, 'laser_ballistics');
  assert.deepEqual(e3.progress.meta.equippedBoosters, [
    'armor_plate',
    'double_tank',
    'laser_ballistics',
  ]);

  const e4 = toggleBoosterEquip(e3.progress, 'super_charge');
  assert.equal(e4.ok, false);
  assert.equal(e4.progress, e3.progress);

  const removed = toggleBoosterEquip(e3.progress, 'double_tank');
  assert.equal(removed.ok, true);
  assert.deepEqual(removed.progress.meta.equippedBoosters, [
    'armor_plate',
    'laser_ballistics',
  ]);
  const e4b = toggleBoosterEquip(removed.progress, 'super_charge');
  assert.equal(e4b.ok, true);
  assert.deepEqual(e4b.progress.meta.equippedBoosters, [
    'armor_plate',
    'laser_ballistics',
    'super_charge',
  ]);

  const empty = toggleBoosterEquip(e1.progress, 'armor_plate');
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.progress.meta.equippedBoosters, []);
});

test('consumeEquippedBoosters: списывает по 1 и убирает опустевшие из слотов', () => {
  const p = makeProgress(
    {},
    {
      boostersInventory: { armor_plate: 1, double_tank: 2, repair_kit: 1 },
      equippedBoosters: ['armor_plate', 'double_tank'],
    },
  );
  const once = consumeEquippedBoosters(p);
  assert.notEqual(once, p);
  assert.deepEqual(once.meta.equippedBoosters, ['double_tank']);
  assert.equal(once.meta.boostersInventory.double_tank, 1);
  assert.equal(Object.hasOwn(once.meta.boostersInventory, 'armor_plate'), false);
  assert.equal(once.meta.boostersInventory.repair_kit, 1);
  assert.equal(p.meta.boostersInventory.armor_plate, 1);
  assert.equal(p.meta.boostersInventory.double_tank, 2);
  assert.deepEqual(p.meta.equippedBoosters, ['armor_plate', 'double_tank']);

  const twice = consumeEquippedBoosters(once);
  assert.deepEqual(twice.meta.equippedBoosters, []);
  assert.equal(Object.hasOwn(twice.meta.boostersInventory, 'double_tank'), false);
  assert.equal(twice.meta.boostersInventory.repair_kit, 1);

  assert.equal(consumeEquippedBoosters(twice), twice);

  const broken = makeProgress({}, { equippedBoosters: ['armor_plate'] });
  const fixed = consumeEquippedBoosters(broken);
  assert.deepEqual(fixed.meta.equippedBoosters, []);
  assert.deepEqual(fixed.meta.boostersInventory, {});
});

test('upgradeSkill: стоимость по уровням, нехватка валюты, максимум, неизменность', () => {
  const cost0 = getSkillUpgradeCost('engineer', 0);
  const poorCoins = makeProgress({ coins: cost0.coins - 1, parts: cost0.parts });
  assert.equal(canUpgradeSkill(poorCoins, 'engineer'), false);
  const failed = upgradeSkill(poorCoins, 'engineer');
  assert.equal(failed.ok, false);
  assert.equal(failed.progress, poorCoins);

  const poorParts = makeProgress({ coins: 100000, parts: cost0.parts - 1 });
  assert.equal(canUpgradeSkill(poorParts, 'engineer'), false);
  assert.equal(upgradeSkill(poorParts, 'engineer').ok, false);

  assert.equal(canUpgradeSkill(makeProgress({ coins: 10000, parts: 1000 }), 'nope'), false);
  assert.equal(getSkillLevel(makeProgress(), 'engineer'), 0);
  assert.equal(getSkillLevel(makeProgress({}, { skills: { engineer: 9 } }), 'engineer'), 5);
  assert.equal(getSkillLevel(makeProgress(), 'nope'), 0);

  let p = makeProgress({ coins: 10000, parts: 1000 });
  let totalCoins = 0;
  let totalParts = 0;
  for (let level = 0; level < MAX_SKILL_LEVEL; level += 1) {
    const cost = getSkillUpgradeCost('engineer', level);
    assert.ok(cost);
    assert.equal(canUpgradeSkill(p, 'engineer'), true);
    const res = upgradeSkill(p, 'engineer');
    assert.equal(res.ok, true);
    totalCoins += cost.coins;
    totalParts += cost.parts;
    assert.equal(getSkillLevel(res.progress, 'engineer'), level + 1);
    assert.equal(res.progress.coins, 10000 - totalCoins);
    assert.equal(res.progress.parts, 1000 - totalParts);
    assert.equal(p.meta.skills.engineer ?? 0, level);
    p = res.progress;
  }
  assert.equal(getSkillUpgradeCost('engineer', MAX_SKILL_LEVEL), null);
  assert.equal(canUpgradeSkill(p, 'engineer'), false);
  const maxed = upgradeSkill(p, 'engineer');
  assert.equal(maxed.ok, false);
  assert.equal(maxed.progress, p);

  const exact = makeProgress({ coins: cost0.coins, parts: cost0.parts });
  const exactRes = upgradeSkill(exact, 'engineer');
  assert.equal(exactRes.ok, true);
  assert.equal(exactRes.progress.coins, 0);
  assert.equal(exactRes.progress.parts, 0);
  assert.equal(exactRes.progress.meta.skills.engineer, 1);
});

test('командиры: замок до 3 ур., бесплатный Сержант, покупка, выбор только открытого', () => {
  assert.equal(CAPTAINS_UNLOCK_PLAYER_LEVEL, 3);
  const low = makeProgress({ playerLevel: 2, gems: 100 });
  assert.equal(isCaptainsUnlocked(low), false);
  assert.equal(grantFreeCaptains(low), low);
  assert.equal(canUnlockCaptain(low, 'sergeant'), false);
  const lowUnlock = unlockCaptain(low, 'sergeant');
  assert.equal(lowUnlock.ok, false);
  assert.equal(lowUnlock.progress, low);

  const level3 = makeProgress({ playerLevel: 3, gems: 60 });
  assert.equal(isCaptainsUnlocked(level3), true);

  const granted = grantFreeCaptains(level3);
  assert.notEqual(granted, level3);
  assert.deepEqual(granted.meta.unlockedCaptains, ['sergeant']);
  assert.equal(grantFreeCaptains(granted), granted);
  assert.equal(level3.meta.unlockedCaptains.length, 0);
  assert.equal(unlockCaptain(granted, 'sergeant').ok, false);

  const manual = unlockCaptain(level3, 'sergeant');
  assert.equal(manual.ok, true);
  assert.deepEqual(manual.progress.meta.unlockedCaptains, ['sergeant']);
  assert.equal(manual.progress.gems, 60);

  const noGems = makeProgress({ playerLevel: 3, gems: 14 });
  const failStorm = unlockCaptain(noGems, 'storm');
  assert.equal(failStorm.ok, false);
  assert.equal(failStorm.progress, noGems);
  assert.equal(canUnlockCaptain(makeProgress({ playerLevel: 3, gems: 15 }), 'storm'), true);

  const buyStorm = unlockCaptain(level3, 'storm');
  assert.equal(buyStorm.ok, true);
  assert.equal(buyStorm.progress.gems, 45);
  assert.deepEqual(buyStorm.progress.meta.unlockedCaptains, ['storm']);
  assert.equal(canUnlockCaptain(buyStorm.progress, 'storm'), false);
  assert.equal(unlockCaptain(buyStorm.progress, 'storm').ok, false);
  assert.equal(level3.gems, 60);

  const withSergeant = unlockCaptain(buyStorm.progress, 'sergeant');
  assert.equal(withSergeant.ok, true);
  assert.deepEqual(withSergeant.progress.meta.unlockedCaptains, ['sergeant', 'storm']);
  assert.equal(unlockCaptain(level3, 'nope').ok, false);

  const lockedSelect = selectCaptain(level3, 'storm');
  assert.equal(lockedSelect.ok, false);
  assert.equal(lockedSelect.progress, level3);
  assert.equal(selectCaptain(level3, 'nope').ok, false);

  const selected = selectCaptain(withSergeant.progress, 'storm');
  assert.equal(selected.ok, true);
  assert.equal(selected.progress.meta.activeCaptainId, 'storm');
  assert.equal(withSergeant.progress.meta.activeCaptainId, null);

  const selectedSame = selectCaptain(selected.progress, 'storm');
  assert.equal(selectedSame.ok, true);
  assert.equal(selectedSame.progress.meta.activeCaptainId, 'storm');

  const cleared = selectCaptain(selected.progress, null);
  assert.equal(cleared.ok, true);
  assert.equal(cleared.progress.meta.activeCaptainId, null);
  const clearedAgain = selectCaptain(cleared.progress, null);
  assert.equal(clearedAgain.ok, true);
});

test('applyLoadoutModifiers: бустеры — только надетые и имеющиеся в инвентаре', () => {
  const base = deepFreeze(createBaseBattleModifiers());
  const empty = makeProgress();
  const none = applyLoadoutModifiers(base, empty);
  assert.notEqual(none, base);
  assert.deepEqual(none, createBaseBattleModifiers());
  assert.deepEqual(base, createBaseBattleModifiers());

  const all = makeProgress(
    {},
    {
      boostersInventory: {
        armor_plate: 1,
        double_tank: 1,
        laser_ballistics: 1,
        super_charge: 1,
        repair_kit: 1,
      },
      equippedBoosters: ['armor_plate', 'double_tank', 'laser_ballistics'],
    },
  );
  const m1 = applyLoadoutModifiers(base, all);
  assert.equal(m1.hpMultiplier, 1.2);
  assert.equal(m1.fuelMultiplier, 1.4);
  assert.equal(m1.aimLengthMultiplier, 1.5);
  assert.equal(m1.firstShotDamageMultiplier, 1);
  assert.equal(m1.autoRepairPercent, 0);
  assert.deepEqual(base, createBaseBattleModifiers());

  const m2 = applyLoadoutModifiers(
    base,
    makeProgress(
      {},
      {
        boostersInventory: { super_charge: 1, repair_kit: 1 },
        equippedBoosters: ['super_charge', 'repair_kit'],
      },
    ),
  );
  assert.equal(m2.firstShotDamageMultiplier, 1.5);
  assert.equal(m2.autoRepairPercent, 0.25);
  assert.equal(m2.hpMultiplier, 1);

  const depleted = applyLoadoutModifiers(
    base,
    makeProgress({}, { boostersInventory: {}, equippedBoosters: ['armor_plate'] }),
  );
  assert.equal(depleted.hpMultiplier, 1);

  const notEquipped = applyLoadoutModifiers(
    base,
    makeProgress(
      {},
      { boostersInventory: { armor_plate: 3 }, equippedBoosters: [] },
    ),
  );
  assert.equal(notEquipped.hpMultiplier, 1);

  const upgradedBase = {
    ...createBaseBattleModifiers(),
    hpMultiplier: 1.5,
    fuelMultiplier: 1.25,
    aimLengthMultiplier: 1.2,
  };
  const upgradedSnapshot = { ...upgradedBase };
  const m3 = applyLoadoutModifiers(upgradedBase, all);
  assert.equal(m3.hpMultiplier, 1.8);
  assert.equal(m3.fuelMultiplier, 1.75);
  assert.equal(m3.aimLengthMultiplier, 1.8);
  assert.deepEqual(upgradedBase, upgradedSnapshot);
});

test('applyLoadoutModifiers: навыки по уровням и комбинация с бустерами', () => {
  const base = deepFreeze(createBaseBattleModifiers());
  const withSkills = (skills) => applyLoadoutModifiers(base, makeProgress({}, { skills }));

  const engineer = withSkills({ engineer: 2 });
  assert.equal(engineer.explosionDamageMultiplier, 1.1);
  assert.equal(engineer.incomingDamageMultiplier, 1);
  assert.equal(engineer.aimLengthMultiplier, 1);

  assert.equal(withSkills({ engineer: 5 }).explosionDamageMultiplier, 1.25);
  assert.equal(withSkills({ mechanic: 2 }).incomingDamageMultiplier, 0.9);
  assert.equal(withSkills({ mechanic: 4 }).incomingDamageMultiplier, 0.8);
  assert.equal(withSkills({ mechanic: 5 }).incomingDamageMultiplier, 0.75);
  assert.equal(withSkills({ scout: 3 }).aimLengthMultiplier, 1.18);

  const pyro = withSkills({ pyro: 2 });
  assert.equal(pyro.barrelBlastRadiusMultiplier, 1.16);
  assert.equal(pyro.barrelKnockbackMultiplier, 1.16);

  const lucky = withSkills({ lucky: 5 });
  assert.equal(lucky.critChance, 0.25);
  assert.equal(lucky.critMultiplier, 1.35);

  const cappedCrit = applyLoadoutModifiers(
    { ...createBaseBattleModifiers(), critChance: 0.9 },
    makeProgress({}, { skills: { lucky: 5 } }),
  );
  assert.equal(cappedCrit.critChance, 1);

  const marauder = withSkills({ marauder: 5 });
  assert.deepEqual(marauder, createBaseBattleModifiers());

  const combinedBase = {
    ...createBaseBattleModifiers(),
    hpMultiplier: 1.5,
    aimLengthMultiplier: 1.2,
    critChance: 0.1,
  };
  const combined = applyLoadoutModifiers(
    combinedBase,
    makeProgress(
      {},
      {
        boostersInventory: { armor_plate: 1, laser_ballistics: 1 },
        equippedBoosters: ['armor_plate', 'laser_ballistics'],
        skills: { engineer: 1, mechanic: 1, scout: 1, pyro: 1, lucky: 1, marauder: 2 },
      },
    ),
  );
  assert.equal(combined.hpMultiplier, 1.8);
  assert.equal(combined.aimLengthMultiplier, 1.908);
  assert.equal(combined.explosionDamageMultiplier, 1.05);
  assert.equal(combined.incomingDamageMultiplier, 0.95);
  assert.equal(combined.barrelBlastRadiusMultiplier, 1.08);
  assert.equal(combined.barrelKnockbackMultiplier, 1.08);
  assert.equal(combined.critChance, 0.15);
  assert.equal(combined.critMultiplier, 1.35);
  assert.equal(combined.firstShotDamageMultiplier, 1);
  assert.equal(combined.autoRepairPercent, 0);
  assert.deepEqual(base, createBaseBattleModifiers());
});

test('applyLoadoutModifiers: активный открытый командир и полная комбинация', () => {
  const base = deepFreeze(createBaseBattleModifiers());
  const withCaptain = (captainId, unlocked = [captainId]) =>
    applyLoadoutModifiers(
      base,
      makeProgress({ playerLevel: 3 }, { unlockedCaptains: unlocked, activeCaptainId: captainId }),
    );

  const sergeant = withCaptain('sergeant');
  assert.equal(sergeant.barrelProximityDamageMultiplier, 1.1);
  assert.deepEqual(applyLoadoutModifiers(base, makeProgress({ playerLevel: 3 }, {
    unlockedCaptains: ['sergeant'],
    activeCaptainId: 'sergeant',
  })), sergeant);

  const storm = withCaptain('storm');
  assert.equal(storm.playerWindFactor, 0.7);
  const cryo = withCaptain('cryo');
  assert.equal(cryo.crateDropDistanceMultiplier, 0.75);
  const titan = withCaptain('titan');
  assert.equal(titan.suddenDeathShieldHp, 500);

  // Командир не открыт или не выбран → эффекта нет
  const locked = withCaptain('titan', ['sergeant']);
  assert.deepEqual(locked, createBaseBattleModifiers());
  const unknown = withCaptain('ghost', ['sergeant']);
  assert.deepEqual(unknown, createBaseBattleModifiers());
  const noCaptain = applyLoadoutModifiers(
    base,
    makeProgress({ playerLevel: 3 }, { unlockedCaptains: ['sergeant'], activeCaptainId: null }),
  );
  assert.deepEqual(noCaptain, createBaseBattleModifiers());

  const full = makeProgress(
    { playerLevel: 3 },
    {
      boostersInventory: {
        armor_plate: 1,
        double_tank: 1,
        laser_ballistics: 1,
        super_charge: 1,
        repair_kit: 1,
      },
      equippedBoosters: ['armor_plate', 'super_charge', 'repair_kit'],
      skills: {
        engineer: 2,
        mechanic: 2,
        scout: 2,
        pyro: 2,
        lucky: 2,
        marauder: 4,
      },
      unlockedCaptains: ['sergeant', 'titan'],
      activeCaptainId: 'titan',
    },
  );
  const modifiers = applyLoadoutModifiers(base, full);
  assert.equal(modifiers.hpMultiplier, 1.2);
  assert.equal(modifiers.fuelMultiplier, 1);
  assert.equal(modifiers.aimLengthMultiplier, 1.12);
  assert.equal(modifiers.firstShotDamageMultiplier, 1.5);
  assert.equal(modifiers.autoRepairPercent, 0.25);
  assert.equal(modifiers.explosionDamageMultiplier, 1.1);
  assert.equal(modifiers.incomingDamageMultiplier, 0.9);
  assert.equal(modifiers.barrelBlastRadiusMultiplier, 1.16);
  assert.equal(modifiers.barrelKnockbackMultiplier, 1.16);
  assert.equal(modifiers.critChance, 0.1);
  assert.equal(modifiers.critMultiplier, 1.35);
  assert.equal(modifiers.suddenDeathShieldHp, 500);
  assert.equal(modifiers.barrelProximityDamageMultiplier, 1);
  assert.equal(modifiers.playerWindFactor, 1);
  assert.equal(modifiers.crateDropDistanceMultiplier, 1);
  assert.equal(getCoinRewardMultiplier(full), 1.4);
  assert.deepEqual(base, createBaseBattleModifiers());

  const again = applyLoadoutModifiers(base, full);
  assert.notEqual(again, modifiers);
  assert.deepEqual(again, modifiers);
});

test('getCoinRewardMultiplier: 1 + 10% за уровень Мародёра, кламп 0..5', () => {
  assert.equal(getCoinRewardMultiplier(makeProgress()), 1);
  assert.equal(getCoinRewardMultiplier(makeProgress({}, { skills: { marauder: 1 } })), 1.1);
  assert.equal(getCoinRewardMultiplier(makeProgress({}, { skills: { marauder: 3 } })), 1.3);
  assert.equal(getCoinRewardMultiplier(makeProgress({}, { skills: { marauder: 5 } })), 1.5);
  assert.equal(getCoinRewardMultiplier(makeProgress({}, { skills: { marauder: 9 } })), 1.5);
  assert.equal(getCoinRewardMultiplier(makeProgress({}, { skills: { engineer: 5 } })), 1);
});
