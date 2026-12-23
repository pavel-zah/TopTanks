// Экономика мета-игры: цены апгрейдов, сундуки, магазин, винстрик, лиги и боты.
// Чистые данные и маленькие хелперы без Phaser/DOM.

import { tr } from '../../i18n.ts';
import type { ChestKind, Currency, TankId } from '../types.ts';
import { TANK_MAX_LEVEL } from './tanks.ts';

// ---------------------------------------------------------------------------
// Стартовые значения
// ---------------------------------------------------------------------------

export const STARTING_UNLOCKED_TANK: TankId = 'avanguard';
export const STARTING_TANK_LEVEL = 1;
export const STARTING_TANK_STARS = 1;
export const STARTING_CURRENCY: Readonly<Record<Currency, number>> = {
  coins: 0,
  parts: 0,
  gems: 0,
};

// ---------------------------------------------------------------------------
// Звёзды эволюции танка
// ---------------------------------------------------------------------------

export const MAX_TANK_STARS = 5;
/** 1★ — базовые статы; каждая следующая звезда даёт +10% к базовым статам. */
export const STAR_STAT_BONUS_PER_STAR = 0.1;

/** Множитель статов за звёзды: 1★ → 1.0, 2★ → 1.1, ..., 5★ → 1.4. */
export function getStarStatMultiplier(stars: number): number {
  const safeStars = Math.min(
    MAX_TANK_STARS,
    Math.max(1, Math.floor(Number.isFinite(stars) ? stars : 1)),
  );
  return roundTo(1 + STAR_STAT_BONUS_PER_STAR * (safeStars - 1), 4);
}

// ---------------------------------------------------------------------------
// Апгрейды танка (монеты) и оружия (шестерёнки)
// ---------------------------------------------------------------------------

/** Стоимость апгрейда танка: индекс 0 — 1→2 уровень, ..., индекс 18 — 19→20. */
export const TANK_UPGRADE_COSTS: readonly number[] = [
  50, 65, 85, 110, 140, 175, 215, 260, 310, 365, 425, 490, 560, 640, 730, 830, 940, 1060, 1200,
];

/** Стоимость следующего уровня танка; null на максимальном уровне (20). */
export function getTankUpgradeCost(currentLevel: number): number | null {
  if (!Number.isInteger(currentLevel) || currentLevel < 1 || currentLevel >= TANK_MAX_LEVEL) {
    return null;
  }
  return TANK_UPGRADE_COSTS[currentLevel - 1] ?? null;
}

/** Стоимость улучшения оружия (шестерёнки): 0→1, 1→2, 2→3, 3→4, 4→5. */
export const WEAPON_UPGRADE_COSTS: readonly number[] = [10, 20, 35, 55, 80];

/** Стоимость следующего уровня оружия (0..4); null на максимуме (5). */
export function getWeaponUpgradeCost(currentLevel: number): number | null {
  if (
    !Number.isInteger(currentLevel) ||
    currentLevel < 0 ||
    currentLevel >= WEAPON_UPGRADE_COSTS.length
  ) {
    return null;
  }
  return WEAPON_UPGRADE_COSTS[currentLevel];
}

// ---------------------------------------------------------------------------
// Сундуки
// ---------------------------------------------------------------------------

export interface RewardRange {
  min: number;
  max: number;
}

export interface ChestConfig {
  kind: ChestKind;
  name: string;
  description: string;
  /** Цена в кристаллах (0 — бесплатный или наградной сундук). */
  gemCost: number;
  /** Монеты — карта 1. */
  coins: RewardRange;
  /** Карточки танка — карта 2. */
  tankCards: RewardRange;
  /** Шестерёнки — вариант карты 3. */
  parts: RewardRange;
  /** Карточки оружия — вариант карты 3. */
  weaponCards: RewardRange;
}

/** В каждом сундуке ровно 3 карточки награды (монеты, карточки танка, оружие/шестерёнки). */
export const CHEST_LOOT_CARDS = 3;

export const CHESTS: Readonly<Record<ChestKind, ChestConfig>> = {
  battle: {
    kind: 'battle',
    get name() {
      return tr('Боевой сундук', 'Battle Chest');
    },
    get description() {
      return tr(
        'Награда за победу в бою: монеты, карточки танка и шестерёнки.',
        'Reward for winning a battle: coins, tank cards, and gears.',
      );
    },
    gemCost: 0,
    coins: { min: 80, max: 140 },
    tankCards: { min: 1, max: 2 },
    parts: { min: 5, max: 10 },
    weaponCards: { min: 1, max: 2 },
  },
  map: {
    kind: 'map',
    get name() {
      return tr('Сундук карты', 'Map Chest');
    },
    get description() {
      return tr(
        'Большой сундук за 4 победы на карте кампании.',
        'A big chest for 4 wins on the campaign map.',
      );
    },
    gemCost: 0,
    coins: { min: 250, max: 400 },
    tankCards: { min: 3, max: 6 },
    parts: { min: 20, max: 35 },
    weaponCards: { min: 2, max: 4 },
  },
  free: {
    kind: 'free',
    get name() {
      return tr('Бесплатный сундук', 'Free Chest');
    },
    get description() {
      return tr(
        'Доступен раз в 4 часа или после 3 боёв.',
        'Available once every 4 hours or after 3 battles.',
      );
    },
    gemCost: 0,
    coins: { min: 60, max: 110 },
    tankCards: { min: 1, max: 2 },
    parts: { min: 4, max: 8 },
    weaponCards: { min: 1, max: 2 },
  },
  heroic: {
    kind: 'heroic',
    get name() {
      return tr('Героический сундук', 'Heroic Chest');
    },
    get description() {
      return tr(
        'Гарантирует редкие шестерёнки и много монет.',
        'Guarantees rare gears and plenty of coins.',
      );
    },
    gemCost: 10,
    coins: { min: 400, max: 650 },
    tankCards: { min: 4, max: 8 },
    parts: { min: 35, max: 60 },
    weaponCards: { min: 3, max: 5 },
  },
  epic: {
    kind: 'epic',
    get name() {
      return tr('Эпический сундук', 'Epic Chest');
    },
    get description() {
      return tr(
        'Максимум карточек танков и оружия.',
        'Maximum tank and weapon cards.',
      );
    },
    gemCost: 20,
    coins: { min: 700, max: 1100 },
    tankCards: { min: 8, max: 15 },
    parts: { min: 60, max: 100 },
    weaponCards: { min: 5, max: 8 },
  },
};

/** Бесплатный сундук: раз в 4 часа. */
export const FREE_CHEST_COOLDOWN_MS = 4 * 60 * 60 * 1000;
/** Бесплатный сундук: или после каждых 3 боёв. */
export const FREE_CHEST_BATTLES = 3;

// ---------------------------------------------------------------------------
// Магазин карточек
// ---------------------------------------------------------------------------

/** Витрина карточек обновляется раз в 15 минут. */
export const SHOP_REFRESH_MS = 15 * 60 * 1000;
/** Витрина карточек обновляется после 3 боёв. */
export const SHOP_REFRESH_BATTLES = 3;
/** В витрине всегда 3 карточки. */
export const SHOP_CARDS_COUNT = 3;

export type ShopCardKind = 'tank_cards' | 'weapon_cards';

export interface ShopCardConfig {
  kind: ShopCardKind;
  /** Заголовок/подпись типа карточки. */
  label: string;
  /** Подпись для количества в награде/витрине. */
  amountLabel: string;
  /** Диапазон количества карточек в одном предложении. */
  amount: RewardRange;
  /** Цена одной карточки в монетах: итоговая цена = amount * pricePerCard. */
  pricePerCard: number;
}

/** Архетипы и подписи карточек витрины. */
export const SHOP_CARD_CONFIGS: Readonly<Record<ShopCardKind, ShopCardConfig>> = {
  tank_cards: {
    kind: 'tank_cards',
    get label() {
      return tr('Карточки танка', 'Tank Cards');
    },
    get amountLabel() {
      return tr('карточек танка', 'tank cards');
    },
    amount: { min: 1, max: 3 },
    pricePerCard: 120,
  },
  weapon_cards: {
    kind: 'weapon_cards',
    get label() {
      return tr('Карточки оружия', 'Weapon Cards');
    },
    get amountLabel() {
      return tr('карточек оружия', 'weapon cards');
    },
    amount: { min: 1, max: 3 },
    pricePerCard: 80,
  },
};

// ---------------------------------------------------------------------------
// Награды за бой и серия побед
// ---------------------------------------------------------------------------

export interface BattleRewardsConfig {
  winCoinsBase: number;
  winCoinsPerLevel: number;
  winXpBase: number;
  winXpPerLevel: number;
  winPartsMin: number;
  winPartsMax: number;
  loseCoinsBase: number;
  loseCoinsPerLevel: number;
  loseXpBase: number;
  loseXpPerLevel: number;
  bossBonusCoins: number;
  bossBonusGems: number;
  bossBonusParts: number;
}

/** Базовые награды за бой до применения множителя серии побед. */
export const BATTLE_REWARDS: BattleRewardsConfig = {
  winCoinsBase: 60,
  winCoinsPerLevel: 8,
  winXpBase: 40,
  winXpPerLevel: 5,
  winPartsMin: 2,
  winPartsMax: 5,
  loseCoinsBase: 15,
  loseCoinsPerLevel: 2,
  loseXpBase: 10,
  loseXpPerLevel: 1,
  bossBonusCoins: 80,
  bossBonusGems: 2,
  bossBonusParts: 8,
};

/** Множитель монет за серию побед (пороги по возрастанию). */
export const WIN_STREAK_MULTIPLIERS: readonly { minStreak: number; multiplier: number }[] = [
  { minStreak: 3, multiplier: 1.2 },
  { minStreak: 5, multiplier: 1.5 },
];

// ---------------------------------------------------------------------------
// Лиги и локальная таблица соперников
// ---------------------------------------------------------------------------

export type LeagueId = 'bronze' | 'silver' | 'gold' | 'master' | 'legend';

export interface LeagueConfig {
  id: LeagueId;
  name: string;
  /** Минимальный счёт лиги (getLeagueScore). */
  minScore: number;
  color: string;
  icon: string;
}

/** Вклад пройденного уровня кампании в счёт лиги. */
export const LEAGUE_SCORE_PER_CAMPAIGN_LEVEL = 100;

/** Счёт лиги: пройденные уровни кампании + мощь выбранного танка. */
export function getLeagueScore(maxCompletedLevel: number, powerRating: number): number {
  const levels = Math.max(
    0,
    Math.floor(Number.isFinite(maxCompletedLevel) ? maxCompletedLevel : 0),
  );
  const power = Math.max(0, Math.floor(Number.isFinite(powerRating) ? powerRating : 0));
  return levels * LEAGUE_SCORE_PER_CAMPAIGN_LEVEL + power;
}

/** Лиги по возрастанию порога: Бронза → Серебро → Золото → Мастер → Легенда. */
export const LEAGUES: readonly LeagueConfig[] = [
  {
    id: 'bronze',
    get name() {
      return tr('Бронза', 'Bronze');
    },
    minScore: 0,
    color: '#b45309',
    icon: 'shield-bronze',
  },
  {
    id: 'silver',
    get name() {
      return tr('Серебро', 'Silver');
    },
    minScore: 900,
    color: '#94a3b8',
    icon: 'shield-silver',
  },
  {
    id: 'gold',
    get name() {
      return tr('Золото', 'Gold');
    },
    minScore: 1800,
    color: '#fbbf24',
    icon: 'shield-gold',
  },
  {
    id: 'master',
    get name() {
      return tr('Мастер', 'Master');
    },
    minScore: 2800,
    color: '#e879f9',
    icon: 'shield-master',
  },
  {
    id: 'legend',
    get name() {
      return tr('Легенда', 'Legend');
    },
    minScore: 4000,
    color: '#ef4444',
    icon: 'shield-legend',
  },
];

export interface LeagueBot {
  id: string;
  name: string;
  /** Пройдено уровней кампании. */
  campaignLevel: number;
  /** Мощь основного танка бота. */
  power: number;
  /** Итоговый счёт в таблице (getLeagueScore). */
  score: number;
}

function createLeagueBot(
  id: string,
  nameRu: string,
  nameEn: string,
  campaignLevel: number,
  power: number,
): LeagueBot {
  return {
    id,
    get name() {
      return tr(nameRu, nameEn);
    },
    campaignLevel,
    power,
    score: getLeagueScore(campaignLevel, power),
  };
}

/** 13 локальных «соперников» с реалистичными никами и растущей силой. */
export const LEAGUE_BOTS: readonly LeagueBot[] = [
  createLeagueBot('bot_1', 'Стальной Лис', 'Steel Fox', 1, 290),
  createLeagueBot('bot_2', 'LuckyShot', 'LuckyShot', 2, 330),
  createLeagueBot('bot_3', 'Капитан Порох', 'Captain Gunpowder', 4, 360),
  createLeagueBot('bot_4', 'ShadowShell', 'ShadowShell', 6, 420),
  createLeagueBot('bot_5', 'Танкист228', 'Tanker228', 8, 460),
  createLeagueBot('bot_6', 'Бронебой', 'Armor Piercer', 10, 520),
  createLeagueBot('bot_7', 'IronWolf', 'IronWolf', 12, 580),
  createLeagueBot('bot_8', 'Майор Гром', 'Major Thunder', 14, 640),
  createLeagueBot('bot_9', 'NightRaider', 'NightRaider', 17, 720),
  createLeagueBot('bot_10', 'CryoQueen', 'CryoQueen', 20, 820),
  createLeagueBot('bot_11', 'General_Boom', 'General_Boom', 24, 900),
  createLeagueBot('bot_12', 'SteelTitan', 'SteelTitan', 28, 1050),
  createLeagueBot('bot_13', 'Адмирал Грозы', 'Admiral Storm', 30, 1250),
];

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
