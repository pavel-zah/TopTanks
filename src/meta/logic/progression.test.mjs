// Unit-тесты чистой прогрессии мета-игры (node --test, Node 24 type stripping).
// Запуск: node --test src/meta/logic/progression.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import { createBaseBattleModifiers } from '../config/modifiers.ts';
import {
  ACHIEVEMENT_DEFS,
  LEAGUE_BOTS,
  TANK_CONFIGS,
  TANK_UPGRADE_COSTS,
  WEAPON_UPGRADE_COSTS,
  getAchievementDef,
  getLeagueScore,
  xpForPlayerLevel,
} from '../config/index.ts';
import {
  MAX_MASTERY_UPGRADES,
  addPlayerXp,
  applyTankCards,
  applyTankStarUpgrade,
  applyTankUnlockWithCards,
  applyTankUpgrade,
  applyWeaponUpgrade,
  buyTank,
  calculateTankStats,
  canBuyTank,
  canClaimAchievement,
  canUpgradeTank,
  canUpgradeTankStar,
  canUpgradeWeapon,
  canUnlockTankWithCards,
  claimAchievement,
  claimProgressReward,
  getBattleModifiers,
  getClaimableProgressLevels,
  getLeague,
  getLeagueTable,
  getMasteryBonuses,
  getMasteryUpgradeCount,
  getPlayerLeagueScore,
  getPlayerLevelProgress,
  getPowerRating,
  getProgressRewardState,
  getStarProgress,
  getStarUpgradeInfo,
  getTankCardUnlockInfo,
  getTankUpgradePreview,
  getWeaponLevel,
  getWeaponUpgradeCost,
} from './progression.ts';
import { applyBattleResult } from './rewards.ts';
import { isHangarWeaponUnlocked } from './selectors.ts';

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

test('calculateTankStats и мощь: база Авангарда 318, уровень/звёзды повышают статы', () => {
  let p = freeze(createDefaultProgress());
  assert.deepEqual(calculateTankStats('avanguard', p), { hp: 3000, damage: 150, fuel: 200 });
  assert.equal(getPowerRating('avanguard', p), 318);
  assert.deepEqual(calculateTankStats('unknown', p), { hp: 0, damage: 0, fuel: 0 });
  assert.equal(getPowerRating('unknown', p), 0);

  p = freeze({
    ...p,
    tanks: { ...p.tanks, avanguard: { ...p.tanks.avanguard, level: 2 } },
  });
  assert.deepEqual(calculateTankStats('avanguard', p), { hp: 3075, damage: 155, fuel: 205 });
  const lvl2Power = getPowerRating('avanguard', p);
  assert.equal(lvl2Power, 326, 'рейтинг мощи не раздувается масштабом HP');
  assert.ok(lvl2Power > 318, 'апгрейд должен повышать мощь');

  p = freeze({
    ...p,
    tanks: { ...p.tanks, avanguard: { ...p.tanks.avanguard, level: 1, stars: 2 } },
  });
  assert.deepEqual(calculateTankStats('avanguard', p), { hp: 3360, damage: 168, fuel: 224 });
  assert.ok(getPowerRating('avanguard', p) > 318, 'звезда должна повышать мощь');
});

test('мастерство: 0/30, пороги 5..30, аддитивные бонусы и goldenSkin', () => {
  const base = createDefaultProgress();
  const weapons = [...TANK_CONFIGS.avanguard.weaponIds];
  const withCount = (counts) => {
    const weaponLevels = {};
    weapons.forEach((id, index) => {
      weaponLevels[id] = counts[index] ?? 0;
    });
    return freeze({
      ...base,
      tanks: {
        ...base.tanks,
        avanguard: { ...base.tanks.avanguard, weaponLevels },
      },
    });
  };

  let p = freeze(base);
  assert.equal(getMasteryUpgradeCount('avanguard', p), 0);
  assert.deepEqual(getMasteryBonuses('avanguard', p), []);
  assert.deepEqual(getBattleModifiers(p), createBaseBattleModifiers());

  // 5 апгрейдов → +15% топлива
  p = withCount([5]);
  assert.equal(getMasteryUpgradeCount('avanguard', p), 5);
  assert.deepEqual(getMasteryBonuses('avanguard', p).map((b) => b.threshold), [5]);
  assert.equal(calculateTankStats('avanguard', p).fuel, 230);
  assert.equal(calculateTankStats('avanguard', p).hp, 3000);
  assert.equal(getBattleModifiers(p).aimLengthMultiplier, 1);

  // 10 → +15% HP
  p = withCount([5, 5]);
  assert.equal(getMasteryUpgradeCount('avanguard', p), 10);
  assert.deepEqual(getMasteryBonuses('avanguard', p).map((b) => b.threshold), [5, 10]);
  assert.equal(calculateTankStats('avanguard', p).hp, 3450);

  // 15 → +20% к длине прицела
  p = withCount([5, 5, 5]);
  assert.equal(getMasteryUpgradeCount('avanguard', p), 15);
  assert.equal(calculateTankStats('avanguard', p).damage, 150);
  assert.equal(getBattleModifiers(p).aimLengthMultiplier, 1.2);

  // 20 → +15% урона
  p = withCount([5, 5, 5, 5]);
  assert.equal(calculateTankStats('avanguard', p).damage, 172.5);
  assert.equal(calculateTankStats('avanguard', p).hp, 3450);
  assert.equal(getBattleModifiers(p).damageMultiplier, 1.15);

  // 25 → +10% ко всем
  p = withCount([5, 5, 5, 5, 5]);
  assert.equal(getMasteryUpgradeCount('avanguard', p), 25);
  assert.equal(calculateTankStats('avanguard', p).hp, 3750);
  assert.equal(calculateTankStats('avanguard', p).damage, 187.5);
  assert.equal(calculateTankStats('avanguard', p).fuel, 250);
  assert.equal(getBattleModifiers(p).aimLengthMultiplier, 1.3);

  // 30 → +15% ко всем + золотой скин
  p = withCount([5, 5, 5, 5, 5, 5]);
  assert.equal(getMasteryUpgradeCount('avanguard', p), 30);
  assert.equal(getMasteryUpgradeCount('avanguard', p), MAX_MASTERY_UPGRADES);
  const bonuses = getMasteryBonuses('avanguard', p);
  assert.deepEqual(bonuses.map((b) => b.threshold), [5, 10, 15, 20, 25, 30]);
  assert.equal(bonuses[5].goldenSkin, true);
  assert.deepEqual(calculateTankStats('avanguard', p), { hp: 4200, damage: 210, fuel: 280 });
  const mods = getBattleModifiers(p);
  assert.equal(mods.hpMultiplier, 1.4);
  assert.equal(mods.damageMultiplier, 1.4);
  assert.equal(mods.fuelMultiplier, 1.4);
  assert.equal(mods.aimLengthMultiplier, 1.45);
  assert.equal(mods.goldenSkin, true);

  // Прокачанный танк (20 ур. + 5★ + мастерство 30) выходит за 6000 HP.
  const maxed = freeze({
    ...createDefaultProgress(),
    tanks: {
      ...createDefaultProgress().tanks,
      avanguard: {
        ...createDefaultProgress().tanks.avanguard,
        level: 20,
        stars: 5,
        weaponLevels: {
          bazooka: 5,
          grenade: 5,
          airstrike: 5,
          shotgun: 5,
          mortar: 5,
          laser: 5,
        },
      },
    },
  });
  assert.ok(calculateTankStats('avanguard', maxed).hp >= 6000);

  // значения выше 5 не раздувают счётчик мастерства
  p = withCount([99, 0, 0, 0, 0, 0]);
  assert.equal(getWeaponLevel('avanguard', 'bazooka', p), 5);
  assert.equal(getMasteryUpgradeCount('avanguard', p), 5);
});

test('апгрейд оружия: детали, стоимость, максимум 5 и чужая пушка', () => {
  let p = freeze({ ...createDefaultProgress(), parts: WEAPON_UPGRADE_COSTS[0] - 1 });
  assert.equal(canUpgradeWeapon(p, 'avanguard', 'bazooka'), false);
  assert.equal(applyWeaponUpgrade(p, 'avanguard', 'bazooka').ok, false);

  p = freeze({ ...p, parts: WEAPON_UPGRADE_COSTS[0] });
  assert.equal(getWeaponUpgradeCost('avanguard', 'bazooka', p), WEAPON_UPGRADE_COSTS[0]);
  assert.equal(canUpgradeWeapon(p, 'avanguard', 'bazooka'), true);
  const res = applyWeaponUpgrade(p, 'avanguard', 'bazooka');
  assert.equal(res.ok, true);
  assert.equal(getWeaponLevel('avanguard', 'bazooka', res.progress), 1);
  assert.equal(res.progress.parts, 0);
  assert.equal(getWeaponLevel('avanguard', 'bazooka', p), 0, 'вход не мутирован');

  // чужая пушка (есть у Крио, не у Авангарда)
  assert.equal(canUpgradeWeapon(p, 'avanguard', 'ice_shell'), false);
  assert.equal(getWeaponLevel('avanguard', 'ice_shell', p), 0);
  assert.equal(getWeaponUpgradeCost('avanguard', 'ice_shell', p), null);
  assert.equal(applyWeaponUpgrade(p, 'avanguard', 'ice_shell').ok, false);

  // уровень 4 → 5, затем максимум
  const base = createDefaultProgress();
  p = freeze({
    ...base,
    parts: 100000,
    tanks: {
      ...base.tanks,
      avanguard: {
        ...base.tanks.avanguard,
        weaponLevels: { ...base.tanks.avanguard.weaponLevels, bazooka: 4 },
      },
    },
  });
  assert.equal(getWeaponUpgradeCost('avanguard', 'bazooka', p), WEAPON_UPGRADE_COSTS[4]);
  const maxed = applyWeaponUpgrade(p, 'avanguard', 'bazooka');
  assert.equal(maxed.ok, true);
  assert.equal(getWeaponLevel('avanguard', 'bazooka', maxed.progress), 5);
  assert.equal(maxed.progress.parts, 100000 - WEAPON_UPGRADE_COSTS[4]);
  assert.equal(canUpgradeWeapon(maxed.progress, 'avanguard', 'bazooka'), false);
  assert.equal(getWeaponUpgradeCost('avanguard', 'bazooka', maxed.progress), null);
  assert.equal(applyWeaponUpgrade(maxed.progress, 'avanguard', 'bazooka').ok, false);
});

test('апгрейд танка: превью, списание монет, нехватка, максимум, закрытый танк', () => {
  let p = freeze({ ...createDefaultProgress(), coins: TANK_UPGRADE_COSTS[0] - 1 });
  assert.equal(canUpgradeTank(p, 'avanguard'), false);
  assert.equal(applyTankUpgrade(p, 'avanguard').ok, false);

  // превью не зависит от наличия монет (UI сам блокирует кнопку)
  const preview = getTankUpgradePreview('avanguard', p);
  assert.ok(preview);
  assert.equal(preview.cost, TANK_UPGRADE_COSTS[0]);
  assert.deepEqual(preview.next, { hp: 3075, damage: 155, fuel: 205 });
  assert.deepEqual(preview.deltas, { hp: 75, damage: 5, fuel: 5 });

  p = freeze({ ...p, coins: TANK_UPGRADE_COSTS[0] });
  const res = applyTankUpgrade(p, 'avanguard');
  assert.equal(res.ok, true);
  assert.equal(res.progress.coins, 0);
  assert.equal(res.progress.tanks.avanguard.level, 2);
  assert.equal(p.tanks.avanguard.level, 1, 'вход не мутирован');

  // закрытый танк нельзя качать даже при куче монет
  const rich = freeze({ ...p, coins: 100000 });
  assert.equal(canUpgradeTank(rich, 'cryo'), false);
  assert.equal(getTankUpgradePreview('cryo', rich), null);
  assert.equal(applyTankUpgrade(rich, 'cryo').ok, false);

  // максимальный уровень 20
  const base = createDefaultProgress();
  const maxed = freeze({
    ...base,
    coins: 100000,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, level: 20 } },
  });
  assert.equal(canUpgradeTank(maxed, 'avanguard'), false);
  assert.equal(getTankUpgradePreview('avanguard', maxed), null);
  assert.equal(applyTankUpgrade(maxed, 'avanguard').ok, false);
});

test('покупка танков: монеты, кристаллы, Титан бесплатно на 3 уровне, Гроза Тир II', () => {
  // Крио за 1000 монет
  let p = freeze({ ...createDefaultProgress(), coins: 1000 - 1 });
  assert.equal(canBuyTank(p, 'cryo'), false);
  assert.equal(buyTank(p, 'cryo').ok, false);
  p = freeze({ ...p, coins: 1000 });
  assert.equal(canBuyTank(p, 'cryo'), true);
  const cryo = buyTank(p, 'cryo');
  assert.equal(cryo.ok, true);
  assert.equal(cryo.progress.coins, 0);
  assert.equal(cryo.progress.tanks.cryo.unlocked, true);
  assert.equal(cryo.progress.achievements.collector.progress, 2);
  assert.equal(canBuyTank(cryo.progress, 'cryo'), false);
  assert.equal(buyTank(cryo.progress, 'cryo').ok, false);

  // Инферно за 2500 монет
  p = freeze({ ...createDefaultProgress(), coins: 2500 });
  const inferno = buyTank(p, 'inferno');
  assert.equal(inferno.ok, true);
  assert.equal(inferno.progress.coins, 0);
  assert.equal(inferno.progress.tanks.inferno.unlocked, true);

  // Титан за 25 кристаллов
  p = freeze({ ...createDefaultProgress(), gems: 24 });
  assert.equal(canBuyTank(p, 'titan'), false);
  p = freeze({ ...p, gems: 25 });
  const titan = buyTank(p, 'titan');
  assert.equal(titan.ok, true);
  assert.equal(titan.progress.gems, 0);
  assert.equal(titan.progress.tanks.titan.unlocked, true);

  // Титан бесплатно на 3-м уровне игрока (кристаллы не списываются)
  p = freeze({ ...createDefaultProgress(), playerLevel: 3, gems: 25 });
  assert.equal(canBuyTank(p, 'titan'), true);
  const freeTitan = buyTank(p, 'titan');
  assert.equal(freeTitan.ok, true);
  assert.equal(freeTitan.progress.gems, 25);
  assert.equal(freeTitan.progress.tanks.titan.unlocked, true);

  // Гроза — Тир II: покупка только с 3-го уровня игрока, 40 кристаллов
  const grozaCost = TANK_CONFIGS.groza.unlock.amount;
  p = freeze({ ...createDefaultProgress(), playerLevel: 2, gems: 100 });
  assert.equal(canBuyTank(p, 'groza'), false);
  assert.equal(buyTank(p, 'groza').ok, false);
  p = freeze({ ...p, playerLevel: 3, gems: grozaCost - 1 });
  assert.equal(canBuyTank(p, 'groza'), false);
  p = freeze({ ...p, gems: grozaCost });
  assert.equal(canBuyTank(p, 'groza'), true);
  const groza = buyTank(p, 'groza');
  assert.equal(groza.ok, true);
  assert.equal(groza.progress.gems, 0);
  assert.equal(groza.progress.tanks.groza.unlocked, true);

  assert.equal(canBuyTank(p, 'unknown'), false);
  assert.equal(buyTank(p, 'unknown').ok, false);
});

test('карточки и ручные звёзды: копятся, апгрейд за карточки+монеты, перк 4★, 5★ golden', () => {
  const base = freeze(createDefaultProgress());
  assert.deepEqual(getStarProgress('avanguard', base), { current: 0, required: 3 });
  assert.deepEqual(getStarUpgradeInfo('avanguard', base), {
    stars: 1,
    cards: 0,
    cardsRequired: 3,
    coinsCost: 300,
    canUpgrade: false,
    isMax: false,
    perk: null,
  });

  // Карточки больше не повышают звёзды автоматически.
  let next = applyTankCards(base, 'avanguard', 3);
  assert.equal(next.tanks.avanguard.stars, 1);
  assert.equal(next.tanks.avanguard.cards, 3);
  assert.deepEqual(getStarProgress('avanguard', next), { current: 3, required: 3 });
  assert.equal(canUpgradeTankStar(next, 'avanguard'), false, 'нет монет');
  const noCoins = applyTankStarUpgrade(next, 'avanguard');
  assert.equal(noCoins.ok, false);
  assert.equal(noCoins.progress, next);

  // Ручной апгрейд 1★→2★: списывает 3 карточки и 300 монет.
  next = freeze({ ...next, coins: 300 });
  assert.equal(canUpgradeTankStar(next, 'avanguard'), true);
  const upgraded = applyTankStarUpgrade(next, 'avanguard');
  assert.equal(upgraded.ok, true);
  assert.equal(upgraded.progress.tanks.avanguard.stars, 2);
  assert.equal(upgraded.progress.tanks.avanguard.cards, 0);
  assert.equal(upgraded.progress.coins, 0);
  assert.deepEqual(getStarProgress('avanguard', upgraded.progress), { current: 0, required: 6 });

  // Карточки сверх нужного не апгрейдят автоматически и копятся у закрытого танка.
  const lots = applyTankCards(base, 'avanguard', 100);
  assert.equal(lots.tanks.avanguard.stars, 1);
  assert.equal(lots.tanks.avanguard.cards, 100);
  const lockedCards = applyTankCards(base, 'cryo', 4);
  assert.equal(lockedCards.tanks.cryo.unlocked, false);
  assert.equal(lockedCards.tanks.cryo.cards, 4);
  assert.equal(lockedCards.tanks.cryo.stars, 1);

  // 4★ активирует перк танка; на 3★ перка нет.
  const baseNoCoins = createDefaultProgress();
  const stars3 = freeze({
    ...baseNoCoins,
    tanks: {
      ...baseNoCoins.tanks,
      avanguard: { ...baseNoCoins.tanks.avanguard, stars: 3, cards: 50 },
    },
  });
  assert.equal(getStarUpgradeInfo('avanguard', stars3).perk, null);
  const stars4 = freeze({
    ...stars3,
    coins: 1000,
    tanks: { ...stars3.tanks, avanguard: { ...stars3.tanks.avanguard, stars: 4 } },
  });
  const info4 = getStarUpgradeInfo('avanguard', stars4);
  assert.equal(info4.cardsRequired, 25);
  assert.equal(info4.coinsCost, 3000);
  assert.equal(info4.canUpgrade, false, 'не хватает монет');
  assert.equal(info4.perk.kind, 'critChance');
  assert.equal(info4.perk.value, 0.1);
});

test('карточки 5★: overflow сразу конвертируется в монеты по редкости', () => {
  const base = createDefaultProgress();
  const avanguard5 = freeze({
    ...base,
    coins: 50,
    tanks: {
      ...base.tanks,
      avanguard: { ...base.tanks.avanguard, stars: 5, cards: 0 },
    },
  });
  const overflow = applyTankCards(avanguard5, 'avanguard', 4);
  assert.equal(overflow.coins, 50 + 4 * 25);
  assert.equal(overflow.tanks.avanguard.stars, 5);
  assert.equal(overflow.tanks.avanguard.cards, 0);
  assert.equal(avanguard5.coins, 50);
  assert.equal(applyTankCards(avanguard5, 'avanguard', 0), avanguard5);
  assert.equal(applyTankCards(avanguard5, 'avanguard', Number.NaN), avanguard5);

  // Редкость из конфига танка: rare cryo = 60, epic inferno = 150, legendary groza = 300.
  const maxed = createDefaultProgress();
  for (const id of ['cryo', 'inferno', 'groza']) {
    maxed.tanks[id].stars = 5;
  }
  const frozenMax = freeze({ ...maxed, coins: 0 });
  assert.equal(applyTankCards(frozenMax, 'cryo', 1).coins, 60);
  assert.equal(applyTankCards(frozenMax, 'inferno', 1).coins, 150);
  assert.equal(applyTankCards(frozenMax, 'groza', 1).coins, 300);
});

test('открытие танков карточками: редкость, списание и коллекционер', () => {
  const base = freeze(createDefaultProgress());
  assert.equal(getTankCardUnlockInfo('cryo', base).required, 10);
  assert.equal(getTankCardUnlockInfo('inferno', base).required, 15);
  assert.equal(getTankCardUnlockInfo('titan', base).required, 15);
  assert.equal(getTankCardUnlockInfo('groza', base).required, 20);
  assert.equal(getTankCardUnlockInfo('avanguard', base).canUnlock, false);

  const nine = freeze({
    ...base,
    tanks: { ...base.tanks, cryo: { ...base.tanks.cryo, cards: 9 } },
  });
  assert.equal(canUnlockTankWithCards(nine, 'cryo'), false);
  assert.equal(applyTankUnlockWithCards(nine, 'cryo').ok, false);

  const ten = freeze({
    ...base,
    tanks: { ...base.tanks, cryo: { ...base.tanks.cryo, cards: 10 } },
  });
  assert.equal(canUnlockTankWithCards(ten, 'cryo'), true);
  const unlocked = applyTankUnlockWithCards(ten, 'cryo');
  assert.equal(unlocked.ok, true);
  assert.equal(unlocked.progress.tanks.cryo.unlocked, true);
  assert.equal(unlocked.progress.tanks.cryo.cards, 0);
  assert.equal(unlocked.progress.achievements.collector.progress, 2);
  assert.equal(ten.tanks.cryo.unlocked, false, 'вход не мутирован');
  assert.equal(applyTankUnlockWithCards(unlocked.progress, 'cryo').ok, false);
});

test('достижение 5★ ручным апгрейдом открывает golden-скин', () => {
  const base = createDefaultProgress();
  const near5 = freeze({
    ...base,
    coins: 3000,
    tanks: {
      ...base.tanks,
      avanguard: { ...base.tanks.avanguard, stars: 4, cards: 25 },
    },
  });
  assert.equal(getStarUpgradeInfo('avanguard', near5).isMax, false);
  assert.equal(canUpgradeTankStar(near5, 'avanguard'), true);
  const result = applyTankStarUpgrade(near5, 'avanguard');
  assert.equal(result.ok, true);
  assert.equal(result.progress.tanks.avanguard.stars, 5);
  assert.equal(result.progress.tanks.avanguard.cards, 0);
  assert.equal(result.progress.coins, 0);
  assert.ok(result.progress.unlockedSkins.avanguard.includes('golden'));
  assert.deepEqual(getStarProgress('avanguard', result.progress), { current: 0, required: null });
  assert.equal(getStarUpgradeInfo('avanguard', result.progress).isMax, true);
  assert.equal(canUpgradeTankStar(result.progress, 'avanguard'), false);
  assert.equal(applyTankStarUpgrade(result.progress, 'avanguard').ok, false);
  assert.equal(applyTankStarUpgrade(near5, 'unknown').ok, false);
});

test('XP и уровень игрока: накопление, несколько уровней, getPlayerLevelProgress', () => {
  const p = freeze(createDefaultProgress());
  assert.deepEqual(getPlayerLevelProgress(p), {
    level: 1,
    xp: 0,
    xpForNext: xpForPlayerLevel(1),
  });

  const first = addPlayerXp(p, 40);
  assert.equal(first.leveledUp, false);
  assert.equal(first.progress.playerLevel, 1);
  assert.equal(first.progress.playerXp, 40);

  const multi = addPlayerXp(p, xpForPlayerLevel(1) + xpForPlayerLevel(2) + 30);
  assert.equal(multi.leveledUp, true);
  assert.equal(multi.progress.playerLevel, 3);
  assert.equal(multi.progress.playerXp, 30);
  assert.deepEqual(getPlayerLevelProgress(multi.progress), {
    level: 3,
    xp: 30,
    xpForNext: xpForPlayerLevel(3),
  });

  assert.equal(addPlayerXp(p, 0).progress, p);
  assert.equal(addPlayerXp(p, Number.NaN).progress, p);
});

test('шкала прогресса: состояния наград, валюта, unlock_tier и сундук', () => {
  const p = freeze(createDefaultProgress());
  assert.equal(getProgressRewardState(p, 1), 'available');
  assert.equal(getProgressRewardState(p, 2), 'locked');
  assert.equal(getProgressRewardState(p, 999), 'locked');
  assert.deepEqual(getClaimableProgressLevels(p), [1]);

  const fail = claimProgressReward(p, 2);
  assert.equal(fail.ok, false);
  assert.equal(fail.progress, p);

  const claimed1 = claimProgressReward(p, 1);
  assert.equal(claimed1.ok, true);
  assert.equal(claimed1.progress.coins, 200);
  assert.deepEqual(claimed1.progress.claimedProgressLevels, [1]);
  assert.equal(getProgressRewardState(claimed1.progress, 1), 'claimed');
  assert.equal(claimProgressReward(claimed1.progress, 1).ok, false);
  assert.deepEqual(getClaimableProgressLevels(claimed1.progress), []);

  const p2 = freeze({ ...claimed1.progress, playerLevel: 2 });
  assert.deepEqual(getClaimableProgressLevels(p2), [2]);
  const claimed2 = claimProgressReward(p2, 2);
  assert.equal(claimed2.ok, true);
  assert.equal(claimed2.progress.parts, 10);

  // 3 уровень: unlock_tier отмечает claimed, доступ к Тиру II уже по playerLevel
  const p3 = freeze({ ...createDefaultProgress(), playerLevel: 3 });
  const claimed3 = claimProgressReward(p3, 3);
  assert.equal(claimed3.ok, true);
  assert.deepEqual(claimed3.progress.claimedProgressLevels, [3]);
  assert.equal(claimed3.progress.coins, 0);
  assert.equal(claimed3.progress.parts, 0);
  assert.equal(claimed3.progress.gems, 0);

  // 5/10/15/20 уровни: награда-сундук просто отмечается claimed (сундук выдаёт MetaStore).
  for (const level of [5, 10, 15, 20]) {
    const pChest = freeze({ ...createDefaultProgress(), playerLevel: level });
    const claimedChest = claimProgressReward(pChest, level);
    assert.equal(claimedChest.ok, true, `уровень ${level}`);
    assert.deepEqual(claimedChest.progress.claimedProgressLevels, [level]);
    assert.equal(getProgressRewardState(claimedChest.progress, level), 'claimed');
    assert.equal(claimedChest.progress.coins, 0);
    assert.equal(claimedChest.progress.parts, 0);
    assert.equal(claimedChest.progress.gems, 0);
    assert.equal(claimedChest.progress.tanks.avanguard.cards, 0);
    assert.equal(claimedChest.progress.tanks.avanguard.stars, 1);
    assert.deepEqual(claimedChest.progress.pendingChests, []);
    assert.equal(pChest.coins, 0, 'вход не мутирован');
  }
});

test('достижения: прогресс из боя, коллекционер и выдача наград', () => {
  const base = freeze(createDefaultProgress());
  const stats = {
    outcome: 'win',
    level: 1,
    weaponId: 'bazooka',
    damageDealt: 100,
    damageTaken: 0,
    turns: 3,
    durationSec: 30,
    maxPlayerHitStreak: 2,
    acidDrops: 2,
    barrelBlastsNearEnemy: 3,
  };

  let bp = applyBattleResult(base, stats, 1000).progress;
  assert.equal(bp.achievements.sniper.progress, 2);
  assert.equal(bp.achievements.acid_bath.progress, 2);
  assert.equal(bp.achievements.demolitionist.progress, 3);
  assert.equal(bp.achievements.collector.progress, 1);
  assert.equal(canClaimAchievement(bp, 'sniper'), false);
  assert.equal(canClaimAchievement(bp, 'unknown'), false);

  bp = applyBattleResult(
    bp,
    { ...stats, maxPlayerHitStreak: 3, acidDrops: 1, barrelBlastsNearEnemy: 2, damageDealt: 50 },
    2000,
  ).progress;
  assert.equal(bp.achievements.sniper.progress, 3);
  assert.equal(bp.achievements.acid_bath.progress, 3);
  assert.equal(bp.achievements.demolitionist.progress, 5);
  assert.equal(canClaimAchievement(bp, 'sniper'), true);
  assert.equal(canClaimAchievement(bp, 'acid_bath'), true);
  assert.equal(canClaimAchievement(bp, 'demolitionist'), true);
  assert.equal(canClaimAchievement(bp, 'collector'), false);

  const sniperDef = getAchievementDef('sniper');
  assert.ok(sniperDef);
  const before = bp;
  const sniper = claimAchievement(bp, 'sniper');
  assert.equal(sniper.ok, true);
  assert.equal(sniper.progress.gems, before.gems + sniperDef.reward.gems);
  assert.equal(sniper.progress.parts, before.parts + sniperDef.reward.parts);
  assert.equal(sniper.progress.achievements.sniper.claimed, true);
  assert.equal(canClaimAchievement(sniper.progress, 'sniper'), false);
  assert.equal(claimAchievement(sniper.progress, 'sniper').ok, false);
  assert.equal(claimAchievement(bp, 'unknown').ok, false);

  // регресс серии не уменьшает sniper; лишние сбросы/бочки обрезаются целью
  const regress = applyBattleResult(
    bp,
    { ...stats, maxPlayerHitStreak: 1, acidDrops: 10, barrelBlastsNearEnemy: 10 },
    3000,
  ).progress;
  assert.equal(regress.achievements.sniper.progress, 3);
  assert.equal(regress.achievements.acid_bath.progress, 3);
  assert.equal(regress.achievements.demolitionist.progress, 5);
  assert.equal(ACHIEVEMENT_DEFS.length, 4);

  // коллекционер: покупка второго танка
  const rich = freeze({ ...createDefaultProgress(), coins: 1000 });
  const bought = buyTank(rich, 'cryo');
  assert.equal(bought.ok, true);
  assert.equal(bought.progress.achievements.collector.progress, 2);
  assert.equal(canClaimAchievement(bought.progress, 'collector'), true);
  const collectorDef = getAchievementDef('collector');
  const collector = claimAchievement(bought.progress, 'collector');
  assert.equal(collector.ok, true);
  assert.equal(collector.progress.gems, collectorDef.reward.gems);
  assert.equal(collector.progress.parts, collectorDef.reward.parts);
  assert.equal(collector.progress.achievements.collector.claimed, true);
});

test('лига: getLeague по порогам и таблица 13 ботов + строка игрока', () => {
  let p = freeze(createDefaultProgress());
  assert.equal(getLeague(p), 'bronze');
  assert.equal(getPlayerLeagueScore(p), getLeagueScore(0, getPowerRating('avanguard', p)));

  p = freeze({ ...p, maxCompletedLevel: 10 });
  assert.equal(getPlayerLeagueScore(p), getLeagueScore(10, getPowerRating('avanguard', p)));
  assert.equal(getLeague(p), 'silver');

  p = freeze({ ...p, maxCompletedLevel: 20 });
  assert.equal(getLeague(p), 'gold');

  p = freeze({ ...p, maxCompletedLevel: 30 });
  assert.equal(getLeague(p), 'master');

  // Легенда: максимальная Гроза (30 уровней + мощь > 1000 → счёт >= 4000)
  const base = createDefaultProgress();
  const weaponLevels = {};
  for (const weaponId of TANK_CONFIGS.groza.weaponIds) {
    weaponLevels[weaponId] = 5;
  }
  const maxedGroza = freeze({
    ...base,
    selectedTankId: 'groza',
    maxCompletedLevel: 30,
    tanks: {
      ...base.tanks,
      groza: {
        ...base.tanks.groza,
        unlocked: true,
        level: TANK_CONFIGS.groza.maxLevel,
        stars: 5,
        weaponLevels,
      },
    },
  });
  assert.ok(getPowerRating('groza', maxedGroza) > 1000);
  assert.ok(getPlayerLeagueScore(maxedGroza) >= 4000);
  assert.equal(getLeague(maxedGroza), 'legend');

  // Таблица: 13 ботов + игрок, сортировка по убыванию, ранги 1..14
  const table = getLeagueTable(p);
  assert.equal(table.length, LEAGUE_BOTS.length + 1);
  assert.equal(table.filter((row) => row.isPlayer).length, 1);
  assert.equal(table.filter((row) => !row.isPlayer).length, LEAGUE_BOTS.length);
  table.forEach((row, index) => {
    assert.equal(row.rank, index + 1);
    if (index > 0) {
      assert.ok(row.score <= table[index - 1].score, 'таблица отсортирована по убыванию');
    }
  });
  const playerRow = table.find((row) => row.isPlayer);
  assert.ok(playerRow);
  assert.equal(playerRow.id, 'player');
  assert.equal(playerRow.score, getPlayerLeagueScore(p));
  assert.equal(playerRow.campaignLevel, 30);
  assert.equal(playerRow.power, getPowerRating('avanguard', p));
  // конфиг ботов не мутирован полем rank
  assert.equal('rank' in LEAGUE_BOTS[0], false);
});

test('getBattleModifiers: >=1, растут от уровня/звёзд/мастерства, goldenSkin на 30', () => {
  let p = freeze(createDefaultProgress());
  assert.deepEqual(getBattleModifiers(p), createBaseBattleModifiers());

  p = freeze({
    ...p,
    tanks: { ...p.tanks, avanguard: { ...p.tanks.avanguard, level: 2 } },
  });
  const lvl2 = getBattleModifiers(p);
  assert.equal(lvl2.hpMultiplier, 1.025);
  assert.equal(lvl2.fuelMultiplier, 1.025);
  assert.ok(lvl2.damageMultiplier > 1);
  assert.equal(lvl2.aimLengthMultiplier, 1);
  assert.equal(lvl2.goldenSkin, false);

  p = freeze({
    ...p,
    tanks: { ...p.tanks, avanguard: { ...p.tanks.avanguard, level: 1, stars: 2 } },
  });
  const stars2 = getBattleModifiers(p);
  assert.equal(stars2.hpMultiplier, 1.12);
  assert.equal(stars2.damageMultiplier, 1.12);
  assert.equal(stars2.fuelMultiplier, 1.12);
  assert.equal(stars2.aimLengthMultiplier, 1);

  // 15 мастерства: +20% к длине прицела
  const base = createDefaultProgress();
  const [w0, w1, w2] = TANK_CONFIGS.avanguard.weaponIds;
  p = freeze({
    ...base,
    tanks: {
      ...base.tanks,
      avanguard: {
        ...base.tanks.avanguard,
        weaponLevels: { ...base.tanks.avanguard.weaponLevels, [w0]: 5, [w1]: 5, [w2]: 5 },
      },
    },
  });
  const m15 = getBattleModifiers(p);
  assert.equal(m15.aimLengthMultiplier, 1.2);
  assert.equal(m15.hpMultiplier, 1.15);
  assert.equal(m15.fuelMultiplier, 1.15);
  assert.equal(m15.damageMultiplier, 1);

  // выбранный танк (Крио) — множители относительно его базы
  p = freeze({
    ...base,
    selectedTankId: 'cryo',
    tanks: { ...base.tanks, cryo: { ...base.tanks.cryo, unlocked: true } },
  });
  assert.deepEqual(getBattleModifiers(p), createBaseBattleModifiers());
  for (const key of ['hpMultiplier', 'damageMultiplier', 'fuelMultiplier', 'aimLengthMultiplier']) {
    assert.ok(getBattleModifiers(p)[key] >= 1, `${key} должен быть >= 1`);
  }
});

test('getBattleModifiers: перки 4★ применяются по выбранному танку', () => {
  const make = (tankId, stars) => {
    const base = createDefaultProgress();
    base.selectedTankId = tankId;
    base.tanks[tankId] = { ...base.tanks[tankId], unlocked: true, stars };
    return freeze(base);
  };

  // avanguard 4★: +10% к шансу крита.
  assert.equal(getBattleModifiers(make('avanguard', 3)).critChance, 0);
  let mods = getBattleModifiers(make('avanguard', 4));
  assert.equal(mods.critChance, 0.1);
  assert.equal(mods.damageMultiplier, 1.45);

  // cryo 4★: -15% получаемого урона.
  mods = getBattleModifiers(make('cryo', 4));
  assert.equal(mods.incomingDamageMultiplier, 0.85);
  assert.equal(mods.hpMultiplier, 1.45);
  assert.equal(getBattleModifiers(make('cryo', 3)).incomingDamageMultiplier, 1);

  // inferno 4★: +20% к урону взрывов.
  mods = getBattleModifiers(make('inferno', 4));
  assert.equal(mods.explosionDamageMultiplier, 1.2);
  assert.equal(getBattleModifiers(make('inferno', 3)).explosionDamageMultiplier, 1);

  // titan 4★: +10% к урону орудий поверх звёздного множителя 1.45.
  mods = getBattleModifiers(make('titan', 4));
  assert.equal(mods.damageMultiplier, 1.595);
  assert.equal(getBattleModifiers(make('titan', 3)).damageMultiplier, 1.27);

  // groza 4★: +20% к длине прицела.
  mods = getBattleModifiers(make('groza', 4));
  assert.equal(mods.aimLengthMultiplier, 1.2);
  assert.equal(getBattleModifiers(make('groza', 3)).aimLengthMultiplier, 1);
});

test('ручное повышение звёзд открывает 5-ю (2★) и 6-ю (3★) пушки', () => {
  const weaponIds = [...TANK_CONFIGS.avanguard.weaponIds];
  const base = createDefaultProgress();
  assert.equal(isHangarWeaponUnlocked('avanguard', weaponIds[4], base), false);
  assert.equal(isHangarWeaponUnlocked('avanguard', weaponIds[5], base), false);

  // 1★ → 2★: 3 карточки + 300 монет, открывается 5-я пушка.
  const to2 = freeze({
    ...base,
    coins: 300,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, cards: 3 } },
  });
  const up2 = applyTankStarUpgrade(to2, 'avanguard');
  assert.equal(up2.ok, true);
  assert.equal(up2.progress.tanks.avanguard.stars, 2);
  assert.equal(isHangarWeaponUnlocked('avanguard', weaponIds[4], up2.progress), true);
  assert.equal(isHangarWeaponUnlocked('avanguard', weaponIds[5], up2.progress), false);

  // 2★ → 3★: 6 карточек + 700 монет, открывается 6-я пушка.
  const to3 = freeze({
    ...up2.progress,
    coins: 700,
    tanks: {
      ...up2.progress.tanks,
      avanguard: { ...up2.progress.tanks.avanguard, cards: 6 },
    },
  });
  const up3 = applyTankStarUpgrade(to3, 'avanguard');
  assert.equal(up3.ok, true);
  assert.equal(up3.progress.tanks.avanguard.stars, 3);
  assert.equal(isHangarWeaponUnlocked('avanguard', weaponIds[4], up3.progress), true);
  assert.equal(isHangarWeaponUnlocked('avanguard', weaponIds[5], up3.progress), true);
});
