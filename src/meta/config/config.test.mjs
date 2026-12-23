// Инварианты data-driven конфигов мета-игры (node --test, без зависимостей).
// Запуск: node --test src/meta/config/config.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACHIEVEMENT_DEFS,
  BASE_BOT_HP,
  BATTLE_REWARDS,
  CAMPAIGN_TOTAL_LEVELS,
  CHESTS,
  CHEST_LOOT_CARDS,
  DAMAGE_SCALE,
  FLAT_HEAL_SCALE,
  FREE_CHEST_BATTLES,
  FREE_CHEST_COOLDOWN_MS,
  LEAGUES,
  LEAGUE_BOTS,
  MASTERY_BONUSES,
  META_WEAPONS,
  PLAYER_PROGRESS_REWARDS,
  SHOP_CARDS_COUNT,
  SHOP_CARD_CONFIGS,
  SHOP_REFRESH_BATTLES,
  SHOP_REFRESH_MS,
  STAR_STAT_BONUS_PER_STAR,
  STARTING_UNLOCKED_TANK,
  TANK_CONFIGS,
  TANK_HP_SCALE,
  TANK_IDS,
  TANK_MAX_LEVEL,
  TANK_UPGRADE_COSTS,
  WEAPON_UPGRADE_COSTS,
  WIN_STREAK_MULTIPLIERS,
  getEnemyScaling,
  getLeagueScore,
  getMetaWeapon,
  getProgressReward,
  getStarStatMultiplier,
  getTankConfig,
  getTankUpgradeCost,
  getWeaponUpgradeCost,
  isBossLevel,
  isGiftLevel,
  xpForPlayerLevel,
} from './index.ts';
import { ACHIEVEMENT_IDS, WEAPON_IDS_BY_TANK } from '../types.ts';

test('tanks: 5 канонических танков, ключи и id согласованы', () => {
  assert.equal(TANK_IDS.length, 5);
  assert.deepEqual(Object.keys(TANK_CONFIGS).sort(), [...TANK_IDS].sort());

  for (const id of TANK_IDS) {
    const tank = getTankConfig(id);
    assert.ok(tank, `нет конфига танка ${id}`);
    assert.equal(tank.id, id);
    assert.ok(tank.name.length > 0 && tank.title.length > 0 && tank.description.length > 0);
    assert.equal(tank.maxLevel, TANK_MAX_LEVEL);
    assert.equal(tank.maxLevel, 20);
    assert.ok(tank.tier === 1 || tank.tier === 2);
    assert.ok(['common', 'rare', 'epic', 'legendary'].includes(tank.rarity));

    for (const color of Object.values(tank.colors)) {
      assert.match(color, /^#[0-9a-f]{6}$/i, `${id}: цвет ${color} не hex`);
    }
    for (const stat of ['hp', 'damage', 'fuel']) {
      assert.ok(tank.baseStats[stat] > 0, `${id}: baseStats.${stat} <= 0`);
      assert.ok(tank.statGrowth[stat] > 0, `${id}: statGrowth.${stat} <= 0`);
    }
    assert.ok(tank.powerBase > 0);
    assert.equal(tank.starCards.length, 4);
    for (let i = 1; i < tank.starCards.length; i += 1) {
      assert.ok(tank.starCards[i] > tank.starCards[i - 1], `${id}: starCards не возрастают`);
    }
    assert.deepEqual([...tank.weaponUnlockStars], [2, 3]);
    assert.equal(tank.weaponIds.length, 6);
    assert.deepEqual([...tank.weaponIds], [...WEAPON_IDS_BY_TANK[id]]);
    assert.equal(new Set(tank.weaponIds).size, 6, `${id}: дубли пушек`);
  }

  assert.equal(getTankConfig('unknown'), undefined);
});

test('tanks: числа и условия разблокировки из ТЗ', () => {
  const avanguard = TANK_CONFIGS.avanguard;
  assert.deepEqual(avanguard.baseStats, { hp: 3000, damage: 150, fuel: 200 });
  assert.deepEqual(avanguard.statGrowth, { hp: 75, damage: 5, fuel: 5 });
  assert.deepEqual(avanguard.unlock, { type: 'free' });

  assert.deepEqual(TANK_CONFIGS.cryo.unlock, { type: 'coins', amount: 1000 });
  assert.deepEqual(TANK_CONFIGS.inferno.unlock, { type: 'coins', amount: 2500 });
  assert.deepEqual(TANK_CONFIGS.titan.unlock, {
    type: 'gems',
    amount: 25,
    freeAtPlayerLevel: 3,
  });
  assert.equal(TANK_CONFIGS.groza.tier, 2);
  assert.equal(TANK_CONFIGS.groza.unlock.type, 'gems');
  assert.ok(TANK_CONFIGS.groza.unlock.amount > 0);

  for (const id of ['cryo', 'inferno', 'titan', 'groza']) {
    assert.ok(TANK_CONFIGS[id].unlock.type !== 'free');
    if (TANK_CONFIGS[id].unlock.amount !== undefined) {
      assert.ok(TANK_CONFIGS[id].unlock.amount > 0);
    }
  }
});

test('weapons: все 18 уникальных пушек покрыты и валидны', () => {
  const uniqueIds = new Set();
  for (const tankId of TANK_IDS) {
    for (const weaponId of WEAPON_IDS_BY_TANK[tankId]) {
      uniqueIds.add(weaponId);
    }
  }
  assert.equal(uniqueIds.size, 18);
  assert.equal(Object.keys(META_WEAPONS).length, uniqueIds.size);

  for (const id of uniqueIds) {
    const weapon = getMetaWeapon(id);
    assert.ok(weapon, `нет мета-конфига оружия ${id}`);
    assert.equal(weapon.id, id);
    assert.ok(weapon.name.length > 0 && weapon.description.length > 0);
    assert.ok(weapon.icon.length > 0);
    assert.equal(weapon.maxLevel, 5);
    assert.ok(weapon.baseDamage > 0);
    assert.ok(weapon.baseRadius > 0);
    assert.ok(weapon.damagePerLevel >= 0);
    assert.ok(weapon.radiusPerLevel >= 0);
  }

  for (const battleId of ['bazooka', 'grenade', 'shotgun']) {
    assert.equal(META_WEAPONS[battleId].battleWeaponId, battleId);
  }
  for (const [id, weapon] of Object.entries(META_WEAPONS)) {
    if (!['bazooka', 'grenade', 'shotgun'].includes(id)) {
      assert.equal(weapon.battleWeaponId, undefined, `${id} не должен иметь battleWeaponId`);
    }
  }

  assert.equal(getMetaWeapon('unknown'), undefined);
});

test('progression: 30 уровней, бонусы мастерства 5..30 по ТЗ', () => {
  assert.equal(CAMPAIGN_TOTAL_LEVELS, 30);
  assert.deepEqual(
    MASTERY_BONUSES.map((bonus) => bonus.threshold),
    [5, 10, 15, 20, 25, 30],
  );
  assert.deepEqual(
    MASTERY_BONUSES.map((bonus) => [bonus.type, bonus.value]),
    [
      ['fuel', 0.15],
      ['hp', 0.15],
      ['aimLength', 0.2],
      ['damage', 0.15],
      ['allStats', 0.1],
      ['allStats', 0.15],
    ],
  );
  assert.equal(MASTERY_BONUSES[5].goldenSkin, true);
  for (const bonus of MASTERY_BONUSES.slice(0, 5)) {
    assert.ok(!bonus.goldenSkin);
  }
});

test('progression: награды шкалы прогресса и XP-кривая', () => {
  assert.ok(PLAYER_PROGRESS_REWARDS.length >= 15);
  PLAYER_PROGRESS_REWARDS.forEach((reward, index) => {
    assert.equal(reward.level, index + 1, 'уровни наград идут подряд с 1');
    assert.ok(reward.label.length > 0);
    if (reward.kind === 'coins' || reward.kind === 'gems' || reward.kind === 'parts') {
      assert.ok(reward.amount > 0);
    } else if (reward.kind === 'chest') {
      assert.ok(Object.hasOwn(CHESTS, reward.chestKind));
    } else if (reward.kind === 'unlock_tier') {
      assert.ok(reward.tier === 1 || reward.tier === 2);
    } else {
      assert.fail(`неизвестный вид награды ${reward.kind}`);
    }
  });

  const tierUnlock = PLAYER_PROGRESS_REWARDS.find((reward) => reward.kind === 'unlock_tier');
  assert.ok(tierUnlock);
  assert.equal(tierUnlock.level, 3);
  assert.equal(tierUnlock.tier, 2);

  for (let level = 1; level <= 30; level += 1) {
    const xp = xpForPlayerLevel(level);
    assert.ok(xp > 0);
    if (level > 1) {
      assert.ok(xp > xpForPlayerLevel(level - 1));
    }
  }
  assert.equal(getProgressReward(1).level, 1);
  assert.equal(getProgressReward(999), undefined);
});

test('progression: скейлинг врагов плавный и ограничен 1..30', () => {
  assert.deepEqual(getEnemyScaling(1), { hpMultiplier: 1, damageMultiplier: 1 });
  const mid = getEnemyScaling(15);
  const max = getEnemyScaling(30);
  assert.ok(mid.hpMultiplier > 1 && mid.damageMultiplier > 1);
  assert.ok(max.hpMultiplier > mid.hpMultiplier);
  assert.ok(max.damageMultiplier > mid.damageMultiplier);
  assert.deepEqual(getEnemyScaling(0), getEnemyScaling(1));
  assert.deepEqual(getEnemyScaling(999), getEnemyScaling(30));
  assert.equal(getEnemyScaling(30).hpMultiplier, 3.32);
  assert.equal(getEnemyScaling(30).damageMultiplier, 2.45);
});

test('большие цифры и баланс: HP базового танка 3000, базука 810, мощное оружие/крит 1900+', () => {
  assert.equal(TANK_HP_SCALE, 5);
  assert.equal(DAMAGE_SCALE, 18);
  assert.equal(FLAT_HEAL_SCALE, 18);
  assert.equal(BASE_BOT_HP, 2700);

  // Базовый танк 1-го уровня: 2500–3500 HP (Авангард 3000).
  const baseHp = TANK_CONFIGS.avanguard.baseStats.hp;
  assert.ok(baseHp >= 2500 && baseHp <= 3500, `HP базового танка ${baseHp}`);
  assert.equal(baseHp, 600 * TANK_HP_SCALE);
  assert.equal(TANK_CONFIGS.avanguard.statGrowth.hp, 15 * TANK_HP_SCALE);
  for (const id of TANK_IDS) {
    assert.ok(TANK_CONFIGS[id].baseStats.hp >= 2500, `${id}: HP ниже 2500`);
  }

  // Титан остаётся самым тяжёлым (4000 HP), но укладывается в TTK 3–5.
  assert.equal(TANK_CONFIGS.titan.baseStats.hp, 800 * TANK_HP_SCALE);
  for (const id of TANK_IDS) {
    if (id !== 'titan') {
      assert.ok(TANK_CONFIGS.titan.baseStats.hp > TANK_CONFIGS[id].baseStats.hp);
    }
  }

  // Обычный выстрел: базука 810 (3–4 попадания по боту 2700), 5 ур. — 1170.
  const bazooka = META_WEAPONS.bazooka;
  assert.equal(bazooka.baseDamage, 810);
  assert.equal(bazooka.damagePerLevel, 72);
  assert.ok(bazooka.baseDamage >= 700 && bazooka.baseDamage <= 950);
  const bazookaLvl5 = Math.round(
    bazooka.baseDamage + bazooka.damagePerLevel * 5,
  );
  assert.equal(bazookaLvl5, 1170);

  // Мощное оружие: метеор 1296, 5 ур. + крит ×1.35 даёт 2500+.
  const meteor = META_WEAPONS.meteor;
  assert.equal(meteor.baseDamage, 1296);
  assert.equal(meteor.damagePerLevel, 126);
  const meteorLvl5 = Math.round(
    meteor.baseDamage + meteor.damagePerLevel * 5,
  );
  assert.equal(meteorLvl5, 1926);
  const meteorCrit = Math.round(meteorLvl5 * 1.35);
  assert.ok(meteorCrit >= 2500, `крит метеора 5 ур. ${meteorCrit}`);
  // Залповые пушки суммарно тоже выходят за 2500.
  assert.ok(META_WEAPONS.airstrike.baseDamage * 3 >= 2500);
  assert.ok(META_WEAPONS.barrage.baseDamage * 5 >= 2500);
});

test('progression: боссы каждый 5-й, подарки каждый 4-й/10-й', () => {
  const bosses = [];
  const gifts = [];
  for (let level = 1; level <= CAMPAIGN_TOTAL_LEVELS; level += 1) {
    if (isBossLevel(level)) bosses.push(level);
    if (isGiftLevel(level)) gifts.push(level);
  }
  assert.deepEqual(bosses, [5, 10, 15, 20, 25, 30]);
  assert.deepEqual(gifts, [4, 8, 10, 12, 16, 20, 24, 28, 30]);
  assert.equal(isBossLevel(0), false);
  assert.equal(isBossLevel(31), false);
  assert.equal(isGiftLevel(1), false);
});

test('economy: стартовые значения и цены апгрейдов', () => {
  assert.equal(STARTING_UNLOCKED_TANK, 'avanguard');
  assert.equal(TANK_UPGRADE_COSTS.length, TANK_MAX_LEVEL - 1);
  for (let i = 0; i < TANK_UPGRADE_COSTS.length; i += 1) {
    assert.ok(TANK_UPGRADE_COSTS[i] > 0);
    if (i > 0) assert.ok(TANK_UPGRADE_COSTS[i] > TANK_UPGRADE_COSTS[i - 1]);
  }
  assert.equal(getTankUpgradeCost(1), TANK_UPGRADE_COSTS[0]);
  assert.equal(getTankUpgradeCost(19), TANK_UPGRADE_COSTS[18]);
  assert.equal(getTankUpgradeCost(20), null);
  assert.equal(getTankUpgradeCost(0), null);

  assert.equal(WEAPON_UPGRADE_COSTS.length, 5);
  for (let i = 0; i < WEAPON_UPGRADE_COSTS.length; i += 1) {
    assert.ok(WEAPON_UPGRADE_COSTS[i] > 0);
    if (i > 0) assert.ok(WEAPON_UPGRADE_COSTS[i] > WEAPON_UPGRADE_COSTS[i - 1]);
  }
  assert.equal(getWeaponUpgradeCost(0), WEAPON_UPGRADE_COSTS[0]);
  assert.equal(getWeaponUpgradeCost(4), WEAPON_UPGRADE_COSTS[4]);
  assert.equal(getWeaponUpgradeCost(5), null);
});

test('economy: сундуки, кулдауны и цены из ТЗ', () => {
  assert.deepEqual(Object.keys(CHESTS).sort(), ['battle', 'epic', 'free', 'heroic', 'map']);
  assert.equal(CHESTS.free.gemCost, 0);
  assert.equal(CHESTS.battle.gemCost, 0);
  assert.equal(CHESTS.map.gemCost, 0);
  assert.equal(CHESTS.heroic.gemCost, 10);
  assert.equal(CHESTS.epic.gemCost, 20);
  assert.equal(CHEST_LOOT_CARDS, 3);

  for (const [kind, chest] of Object.entries(CHESTS)) {
    assert.equal(chest.kind, kind);
    assert.ok(chest.name.length > 0 && chest.description.length > 0);
    for (const field of ['coins', 'tankCards', 'parts', 'weaponCards']) {
      const range = chest[field];
      assert.ok(range.min > 0, `${kind}.${field}.min <= 0`);
      assert.ok(range.max >= range.min, `${kind}.${field}.max < min`);
    }
  }

  assert.equal(FREE_CHEST_COOLDOWN_MS, 4 * 60 * 60 * 1000);
  assert.equal(FREE_CHEST_BATTLES, 3);
  assert.equal(SHOP_REFRESH_MS, 15 * 60 * 1000);
  assert.equal(SHOP_REFRESH_BATTLES, 3);
  assert.equal(SHOP_CARDS_COUNT, 3);

  for (const kind of ['tank_cards', 'weapon_cards']) {
    const card = SHOP_CARD_CONFIGS[kind];
    assert.equal(card.kind, kind);
    assert.ok(card.label.length > 0 && card.amountLabel.length > 0);
    assert.ok(card.amount.min > 0 && card.amount.max >= card.amount.min);
    assert.ok(card.pricePerCard > 0);
  }
});

test('economy: винстрик, звёзды, лиги и боты', () => {
  assert.deepEqual(WIN_STREAK_MULTIPLIERS, [
    { minStreak: 3, multiplier: 1.2 },
    { minStreak: 5, multiplier: 1.5 },
  ]);

  assert.equal(STAR_STAT_BONUS_PER_STAR, 0.1);
  assert.equal(getStarStatMultiplier(1), 1);
  assert.equal(getStarStatMultiplier(5), 1.4);
  assert.equal(getStarStatMultiplier(99), 1.4);
  assert.equal(getStarStatMultiplier(0), 1);

  assert.deepEqual(
    LEAGUES.map((league) => league.name),
    ['Бронза', 'Серебро', 'Золото', 'Мастер', 'Легенда'],
  );
  assert.equal(LEAGUES[0].minScore, 0);
  for (let i = 1; i < LEAGUES.length; i += 1) {
    assert.ok(LEAGUES[i].minScore > LEAGUES[i - 1].minScore);
  }
  assert.equal(new Set(LEAGUES.map((league) => league.id)).size, LEAGUES.length);

  assert.ok(LEAGUE_BOTS.length >= 10 && LEAGUE_BOTS.length <= 15);
  assert.equal(new Set(LEAGUE_BOTS.map((bot) => bot.id)).size, LEAGUE_BOTS.length);
  assert.equal(new Set(LEAGUE_BOTS.map((bot) => bot.name)).size, LEAGUE_BOTS.length);
  for (let i = 0; i < LEAGUE_BOTS.length; i += 1) {
    const bot = LEAGUE_BOTS[i];
    assert.ok(bot.name.length > 0);
    assert.equal(bot.score, getLeagueScore(bot.campaignLevel, bot.power));
    if (i > 0) assert.ok(bot.score > LEAGUE_BOTS[i - 1].score);
  }
  assert.equal(getLeagueScore(10, 500), 1500);

  assert.ok(BATTLE_REWARDS.winCoinsBase > 0);
  assert.ok(BATTLE_REWARDS.loseCoinsBase > 0);
  assert.ok(BATTLE_REWARDS.winPartsMax >= BATTLE_REWARDS.winPartsMin);
});

test('achievements: 4 достижения с целями, метриками и наградами по ТЗ', () => {
  assert.equal(ACHIEVEMENT_DEFS.length, 4);
  assert.deepEqual(
    ACHIEVEMENT_DEFS.map((def) => def.id),
    [...ACHIEVEMENT_IDS],
  );
  assert.deepEqual(
    ACHIEVEMENT_DEFS.map((def) => [def.id, def.metric, def.target]),
    [
      ['sniper', 'max_hit_streak', 3],
      ['acid_bath', 'acid_drops', 3],
      ['demolitionist', 'barrel_blasts', 5],
      ['collector', 'tanks_owned', 2],
    ],
  );
  for (const def of ACHIEVEMENT_DEFS) {
    assert.ok(def.title.length > 0 && def.description.length > 0);
    const rewardValues = Object.values(def.reward).filter((value) => value !== undefined);
    assert.ok(rewardValues.length > 0, `${def.id}: пустая награда`);
    for (const value of rewardValues) {
      assert.ok(value > 0, `${def.id}: награда <= 0`);
    }
  }
});
