// Инварианты data-driven конфигов мета-игры (node --test, без зависимостей).
// Запуск: node --test src/meta/config/config.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACHIEVEMENT_DEFS,
  BASE_BOT_HP,
  BATTLE_REWARDS,
  CAMPAIGN_TOTAL_LEVELS,
  CHEST_TIER_CONFIGS,
  CHEST_TIERS,
  DAMAGE_SCALE,
  EARLY_LEVEL_HP_MULTIPLIERS,
  FLAT_HEAL_SCALE,
  LEAGUES,
  LEAGUE_BOTS,
  MASTERY_BONUSES,
  META_WEAPONS,
  PLAYER_PROGRESS_REWARDS,
  SHOP_CARDS_COUNT,
  SHOP_CARD_CONFIGS,
  SHOP_REFRESH_BATTLES,
  SHOP_REFRESH_MS,
  SKIN_DEFS,
  SKIN_IDS,
  STAR_4_PERKS,
  STAR_STAT_BONUS_BY_TRANSITION,
  STAR_UPGRADE_STEPS,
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
    assert.deepEqual([...tank.starCards], [3, 6, 12, 25], `${id}: единая кривая starCards`);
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
      assert.ok(Object.hasOwn(CHEST_TIER_CONFIGS, reward.chestTier));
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

  const chestTiers = Object.fromEntries(
    PLAYER_PROGRESS_REWARDS.filter((reward) => reward.kind === 'chest').map((reward) => [
      reward.level,
      reward.chestTier,
    ]),
  );
  assert.deepEqual(chestTiers, {
    5: 'basic',
    10: 'rare',
    15: 'epic',
    20: 'legendary',
  });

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

test('progression: скейлинг врагов — ранние 1–4, облегчённые 5–11, 12–30 прежняя формула, кламп 1..30', () => {
  // Ранние 1–4: ур. 1 — ваншот базовой базуки (756 HP), ур. 2–4 — 2 попадания.
  // Облегчённые 5–11: базовая базука убивает за 3 (5–7) или 4 (8–11) попадания.
  assert.deepEqual(EARLY_LEVEL_HP_MULTIPLIERS, [
    0.28, 0.52, 0.56, 0.6, 0.7, 0.78, 0.86, 0.94, 1.02, 1.1, 1.18,
  ]);
  assert.deepEqual(getEnemyScaling(1), { hpMultiplier: 0.28, damageMultiplier: 1 });
  assert.deepEqual(getEnemyScaling(2), { hpMultiplier: 0.52, damageMultiplier: 1.05 });
  assert.deepEqual(getEnemyScaling(3), { hpMultiplier: 0.56, damageMultiplier: 1.1 });
  assert.deepEqual(getEnemyScaling(4), { hpMultiplier: 0.6, damageMultiplier: 1.15 });
  assert.deepEqual(getEnemyScaling(5), { hpMultiplier: 0.7, damageMultiplier: 1.2 });
  assert.deepEqual(getEnemyScaling(6), { hpMultiplier: 0.78, damageMultiplier: 1.25 });
  assert.deepEqual(getEnemyScaling(7), { hpMultiplier: 0.86, damageMultiplier: 1.3 });
  assert.deepEqual(getEnemyScaling(8), { hpMultiplier: 0.94, damageMultiplier: 1.35 });
  assert.deepEqual(getEnemyScaling(9), { hpMultiplier: 1.02, damageMultiplier: 1.4 });
  assert.deepEqual(getEnemyScaling(10), { hpMultiplier: 1.1, damageMultiplier: 1.45 });
  assert.deepEqual(getEnemyScaling(11), { hpMultiplier: 1.18, damageMultiplier: 1.5 });

  // С 12 ур. действует прежняя плавная формула (+8% HP и +5% урона за уровень).
  assert.deepEqual(getEnemyScaling(12), { hpMultiplier: 1.88, damageMultiplier: 1.55 });
  for (let level = 12; level <= 30; level += 1) {
    const steps = level - 1;
    assert.deepEqual(getEnemyScaling(level), {
      hpMultiplier: Math.round((1 + 0.08 * steps) * 10000) / 10000,
      damageMultiplier: Math.round((1 + 0.05 * steps) * 10000) / 10000,
    });
  }
  const mid = getEnemyScaling(15);
  const max = getEnemyScaling(30);
  assert.deepEqual(mid, { hpMultiplier: 2.12, damageMultiplier: 1.7 });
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

  // Обычный выстрел: базука 810 (4 попадания по базовому боту 2700 HP; на 1 ур. — ваншот), 5 ур. — 1170.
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

test('economy: витрина карточек, цены и характеристики тиров сундуков', () => {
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

  assert.deepEqual([...STAR_STAT_BONUS_BY_TRANSITION], [0.12, 0.15, 0.18, 0.2]);
  assert.deepEqual(
    STAR_UPGRADE_STEPS.map((step) => [step.cards, step.coins]),
    [[3, 300], [6, 700], [12, 1500], [25, 3000]],
  );
  assert.equal(getStarStatMultiplier(1), 1);
  assert.equal(getStarStatMultiplier(2), 1.12);
  assert.equal(getStarStatMultiplier(3), 1.27);
  assert.equal(getStarStatMultiplier(4), 1.45);
  assert.equal(getStarStatMultiplier(5), 1.65);
  assert.equal(getStarStatMultiplier(99), 1.65);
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

test('lootConfig: 4 тира сундуков, скины и перки 4★ согласованы', () => {
  assert.deepEqual([...CHEST_TIERS], ['basic', 'rare', 'epic', 'legendary']);
  assert.deepEqual(Object.keys(CHEST_TIER_CONFIGS).sort(), [...CHEST_TIERS].sort());
  for (const tier of CHEST_TIERS) {
    const config = CHEST_TIER_CONFIGS[tier];
    assert.equal(config.tier, tier);
    assert.ok(config.name.length > 0 && config.description.length > 0);
    assert.match(config.color, /^#[0-9a-f]{6}$/i);
    assert.match(config.glowColor, /^#[0-9a-f]{6}$/i);
    assert.ok(config.coins.min > 0 && config.coins.max >= config.coins.min);
    assert.ok(config.parts.max >= config.parts.min);
    assert.ok(config.cardDrops.length > 0);
    for (const rule of config.cardDrops) {
      assert.ok(rule.rarities.length > 0);
      assert.ok(rule.min > 0 && rule.max >= rule.min);
      assert.ok(rule.chance > 0 && rule.chance <= 1);
    }
    assert.ok(config.skinChance >= 0 && config.skinChance <= 1);
    assert.ok(config.avatarChance >= 0 && config.avatarChance <= 1);
  }
  assert.equal(CHEST_TIER_CONFIGS.basic.coinPrice, 250);
  assert.equal(CHEST_TIER_CONFIGS.rare.coinPrice, 800);
  assert.equal(CHEST_TIER_CONFIGS.rare.gemPrice, 10);
  assert.equal(CHEST_TIER_CONFIGS.epic.gemPrice, 20);
  assert.equal(CHEST_TIER_CONFIGS.legendary.gemPrice, 45);
  assert.equal(CHEST_TIER_CONFIGS.legendary.instantUnlockChance, 0.5);
  assert.equal(CHEST_TIER_CONFIGS.basic.instantUnlockChance, undefined);

  assert.deepEqual([...SKIN_IDS], ['default', 'camo', 'neon', 'golden']);
  assert.deepEqual(SKIN_DEFS.map((def) => def.id), [...SKIN_IDS]);
  for (const def of SKIN_DEFS) {
    assert.ok(def.name.length > 0 && def.description.length > 0);
  }
  assert.equal(Object.keys(STAR_4_PERKS).length, 5);
  for (const perk of Object.values(STAR_4_PERKS)) {
    assert.ok(perk.value > 0 && perk.label.length > 0);
  }
});
