// Проверка динамической локализации контента (S15): строки читаются из текущей локали.
import test from 'node:test';
import assert from 'node:assert/strict';

import { getLocale, setLocale } from './i18n.ts';
import { createDefaultProgress } from './meta/defaults.ts';
import { getTankConfig } from './meta/config/tanks.ts';
import { META_WEAPONS, getMetaWeapon } from './meta/config/weapons.ts';
import { getBoosterDef } from './meta/config/boosters.ts';
import { getSkillDef } from './meta/config/skills.ts';
import { getCaptainDef } from './meta/config/captains.ts';
import { getAchievementDef } from './meta/config/achievements.ts';
import {
  ACHIEVEMENT_TIER_CATEGORY_LABELS,
  ACHIEVEMENT_TIER_DEFS,
  ACHIEVEMENT_TIER_NAMES,
  getAchievementStageLabel,
} from './meta/config/achievementsTiers.ts';
import {
  LEAGUE_BOT_NAMES,
  LEAGUE_DIVISIONS,
  getLeagueByIndex,
} from './meta/config/leagues.ts';
import { AVATAR_DEFS, getAvatarDef } from './meta/config/avatars.ts';
import { LOGIN_CALENDAR_REWARDS } from './meta/config/calendar.ts';
import { LEAGUES, LEAGUE_BOTS, SHOP_CARD_CONFIGS } from './meta/config/economy.ts';
import {
  CHEST_TIER_CONFIGS,
  SKIN_DEFS,
  STAR_4_PERKS,
  STAR_UPGRADE_STEPS,
} from './meta/lootConfig.ts';
import { MASTERY_BONUSES, PLAYER_PROGRESS_REWARDS } from './meta/config/progression.ts';
import { DAILY_MISSION_TEMPLATES } from './meta/missionsConfig.ts';
import { LEVELS } from './game/configs/levels.ts';
import { BOT_PROFILES } from './game/configs/bots.ts';
import { BATTLE_WEAPONS, getWeaponConfig } from './game/configs/weapons.ts';
import { buildLeagueTable } from './meta/logic/leagues.ts';
import { getLeagueTable } from './meta/logic/progression.ts';

const CYRILLIC = /[А-Яа-яЁё]/;

test('i18n content: английские названия и описания читаются динамически', () => {
  try {
    setLocale('en');
    assert.equal(getLocale(), 'en');

    assert.equal(getTankConfig('avanguard').name, 'Vanguard');
    assert.equal(getTankConfig('avanguard').title, 'Basic · Gold');
    assert.doesNotMatch(getTankConfig('groza').description, CYRILLIC);

    for (const id of Object.keys(META_WEAPONS)) {
      const meta = getMetaWeapon(id);
      assert.ok(meta.name.length > 0 && !CYRILLIC.test(meta.name), `${id} name`);
      assert.ok(meta.description.length > 0 && !CYRILLIC.test(meta.description), `${id} desc`);
    }
    assert.equal(getMetaWeapon('bazooka').name, 'Bazooka');
    assert.equal(getBoosterDef('armor_plate').title, 'Armor Plate');
    assert.equal(getSkillDef('engineer').title, 'Engineer');
    assert.equal(getCaptainDef('sergeant').title, 'Sergeant Blast');
    assert.match(getCaptainDef('titan').description, /HP/);
    assert.equal(getAchievementDef('sniper').title, 'Sniper');

    assert.deepEqual([...ACHIEVEMENT_TIER_NAMES], ['Bronze', 'Silver', 'Gold']);
    assert.equal(ACHIEVEMENT_TIER_CATEGORY_LABELS.combat, 'Combat');
    assert.equal(getAchievementStageLabel(1), 'II Silver');
    for (const def of ACHIEVEMENT_TIER_DEFS) {
      assert.doesNotMatch(def.title, CYRILLIC, `${def.id} title`);
      assert.doesNotMatch(def.metricLabel, CYRILLIC, `${def.id} metricLabel`);
      assert.doesNotMatch(def.categoryLabel, CYRILLIC, `${def.id} categoryLabel`);
    }

    assert.deepEqual(
      LEAGUE_DIVISIONS.map((division) => division.name),
      ['Recruit', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Legend'],
    );
    assert.equal(getLeagueByIndex(0).promotionReward, 'Heroic Chest + 10 Gems');
    assert.equal(LEAGUE_BOT_NAMES.length, 24);
    assert.equal(new Set(LEAGUE_BOT_NAMES).size, 24);
    for (const name of LEAGUE_BOT_NAMES) {
      assert.doesNotMatch(name, CYRILLIC);
    }

    for (const def of AVATAR_DEFS) {
      assert.doesNotMatch(def.name, CYRILLIC, `${def.id} avatar name`);
      assert.doesNotMatch(getAvatarDef(def.id).description, CYRILLIC, `${def.id} avatar desc`);
    }
    for (const reward of LOGIN_CALENDAR_REWARDS) {
      assert.doesNotMatch(reward.label, CYRILLIC, `calendar day ${reward.day}`);
    }
    for (const chest of Object.values(CHEST_TIER_CONFIGS)) {
      assert.doesNotMatch(chest.name, CYRILLIC, `${chest.tier} chest name`);
      assert.doesNotMatch(chest.description, CYRILLIC, `${chest.tier} chest desc`);
    }
    for (const def of SKIN_DEFS) {
      assert.doesNotMatch(def.name, CYRILLIC, `${def.id} skin name`);
      assert.doesNotMatch(def.description, CYRILLIC, `${def.id} skin desc`);
    }
    for (const perk of Object.values(STAR_4_PERKS)) {
      assert.doesNotMatch(perk.label, CYRILLIC, `perk ${perk.kind}`);
    }
    for (const step of STAR_UPGRADE_STEPS) {
      assert.ok(step.cards > 0 && step.coins > 0 && step.statBonus > 0);
    }
    assert.equal(SHOP_CARD_CONFIGS.tank_cards.label, 'Tank Cards');
    assert.deepEqual(
      LEAGUES.map((league) => league.name),
      ['Bronze', 'Silver', 'Gold', 'Master', 'Legend'],
    );
    for (const bot of LEAGUE_BOTS) {
      assert.doesNotMatch(bot.name, CYRILLIC, `${bot.id} league bot`);
    }
    for (const bonus of MASTERY_BONUSES) {
      assert.doesNotMatch(bonus.label, CYRILLIC, `mastery ${bonus.threshold}`);
    }
    for (const reward of PLAYER_PROGRESS_REWARDS) {
      assert.doesNotMatch(reward.label, CYRILLIC, `progress ${reward.level}`);
    }
    for (const template of DAILY_MISSION_TEMPLATES) {
      assert.doesNotMatch(template.title, CYRILLIC, `${template.id} mission title`);
      assert.doesNotMatch(template.description, CYRILLIC, `${template.id} mission desc`);
    }
    for (const level of LEVELS) {
      assert.doesNotMatch(level.name, CYRILLIC, `${level.id} level name`);
    }
    for (const bot of BOT_PROFILES) {
      assert.doesNotMatch(bot.name, CYRILLIC, `${bot.id} bot profile name`);
    }
    for (const weapon of BATTLE_WEAPONS) {
      assert.ok(weapon.name.length > 0 && !CYRILLIC.test(weapon.name), `${weapon.id} battle name`);
      assert.equal(getWeaponConfig(weapon.id).name, weapon.name, `${weapon.id} getter`);
    }

    const progress = createDefaultProgress();
    const leagueTable = buildLeagueTable(progress);
    for (const row of leagueTable.filter((item) => !item.isPlayer)) {
      assert.doesNotMatch(row.name, CYRILLIC, `${row.id} league table name`);
    }
    const legacyTable = getLeagueTable(progress);
    assert.equal(legacyTable.find((row) => row.isPlayer).name, 'You');
  } finally {
    setLocale('ru');
  }
});

test('i18n content: возврат к ru восстанавливает русские строки', () => {
  assert.equal(getLocale(), 'ru');
  assert.equal(getTankConfig('avanguard').name, 'Авангард');
  assert.equal(getMetaWeapon('bazooka').name, 'Базука');
  assert.equal(getWeaponConfig('bazooka').name, 'Базука');
  assert.equal(getWeaponConfig('meteor').name, 'Метеор');
  assert.equal(getBoosterDef('armor_plate').title, 'Бронепластина');
  assert.deepEqual([...ACHIEVEMENT_TIER_NAMES], ['Бронза', 'Серебро', 'Золото']);
  assert.equal(getAchievementStageLabel(0), 'I Бронза');
  assert.equal(getLeagueByIndex(1).promotionReward, 'Героический сундук + 20 кристаллов');
  assert.equal(LEAGUE_BOT_NAMES[0], 'Стальной Лис');
  assert.equal(LOGIN_CALENDAR_REWARDS[0].label, '200 монет');
  assert.equal(CHEST_TIER_CONFIGS.basic.name, 'Базовый сундук');
  assert.equal(CHEST_TIER_CONFIGS.legendary.name, 'Легендарный сундук');
  assert.equal(SKIN_DEFS[1].name, 'Камуфляж');
  assert.equal(STAR_4_PERKS.titan.label, '+10% к урону орудий');
  assert.equal(PLAYER_PROGRESS_REWARDS[0].label, '200 монет');
  assert.equal(DAILY_MISSION_TEMPLATES[0].title, 'Сыграть 2 боя');
  assert.equal(LEVELS[0].name, 'Первые дюны');
  assert.equal(BOT_PROFILES[0].name, 'Артиллерист');
  assert.equal(getLeagueTable(createDefaultProgress()).find((row) => row.isPlayer).name, 'Вы');
});
