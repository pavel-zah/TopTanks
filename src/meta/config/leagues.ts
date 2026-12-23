// Конфиг живой системы Лиг (Спринт S3): 6 дивизионов, пороги трофеев,
// цвета/иконки, награды за переход и правила начисления трофеев.
// Чистые данные без Phaser/DOM.

import { createLocalizedList, tr } from '../../i18n.ts';

export type LeagueDivisionId = 'recruit' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'legend';

export interface LeagueDivisionConfig {
  id: LeagueDivisionId;
  /** Индекс дивизиона 0..5. */
  index: number;
  name: string;
  /** Минимальное число трофеев для входа в дивизион. */
  minTrophies: number;
  color: string;
  icon: string;
  /** Текст награды за переход в следующий дивизион; у Легенды — null. */
  promotionReward: string | null;
}

/** 6 дивизионов строго по extra.md §5: Рекрут → Бронза → Серебро → Золото → Платина → Легенда. */
export const LEAGUE_DIVISIONS: readonly LeagueDivisionConfig[] = [
  {
    id: 'recruit',
    index: 0,
    get name() {
      return tr('Рекрут', 'Recruit');
    },
    minTrophies: 0,
    color: '#64748b',
    icon: 'shield-recruit',
    get promotionReward() {
      return tr(
        'Героический сундук + 10 кристаллов',
        'Heroic Chest + 10 Gems',
      );
    },
  },
  {
    id: 'bronze',
    index: 1,
    get name() {
      return tr('Бронза', 'Bronze');
    },
    minTrophies: 100,
    color: '#b45309',
    icon: 'shield-bronze',
    get promotionReward() {
      return tr(
        'Героический сундук + 20 кристаллов',
        'Heroic Chest + 20 Gems',
      );
    },
  },
  {
    id: 'silver',
    index: 2,
    get name() {
      return tr('Серебро', 'Silver');
    },
    minTrophies: 250,
    color: '#94a3b8',
    icon: 'shield-silver',
    get promotionReward() {
      return tr('Эпический сундук + 25 кристаллов', 'Epic Chest + 25 Gems');
    },
  },
  {
    id: 'gold',
    index: 3,
    get name() {
      return tr('Золото', 'Gold');
    },
    minTrophies: 500,
    color: '#fbbf24',
    icon: 'shield-gold',
    get promotionReward() {
      return tr('Эпический сундук + 40 кристаллов', 'Epic Chest + 40 Gems');
    },
  },
  {
    id: 'platinum',
    index: 4,
    get name() {
      return tr('Платина', 'Platinum');
    },
    minTrophies: 900,
    color: '#22d3ee',
    icon: 'shield-platinum',
    get promotionReward() {
      return tr('Эпический сундук + 60 кристаллов', 'Epic Chest + 60 Gems');
    },
  },
  {
    id: 'legend',
    index: 5,
    get name() {
      return tr('Легенда', 'Legend');
    },
    minTrophies: 1400,
    color: '#ef4444',
    icon: 'shield-legend',
    promotionReward: null,
  },
];

export const LEAGUE_DIVISION_COUNT = LEAGUE_DIVISIONS.length;
export const MAX_LEAGUE_INDEX = LEAGUE_DIVISION_COUNT - 1;

/** Верхняя граница трофеев последнего дивизиона (Легенда) для диапазона таблицы. */
export const LEGEND_TROPHY_CEILING = 2200;

/** Таблица лиги: 19 ботов + игрок. */
export const LEAGUE_TABLE_SIZE = 20;
export const LEAGUE_BOT_COUNT = LEAGUE_TABLE_SIZE - 1;
/** Зона повышения в таблице лиги — топ-3. */
export const PROMOTION_ZONE_SIZE = 3;

/** Трофеи за победу. */
export const TROPHY_WIN_BASE = 25;
/** Бонус к победе за серию побед. */
export const TROPHY_WIN_STREAK_BONUS = 5;
/** Минимальная серия побед (winStreak после боя), включающая бонус +5. */
export const TROPHY_WIN_STREAK_MIN = 2;
/** Штраф за поражение (в защищённых дивизионах не применяется). */
export const TROPHY_LOSS_PENALTY = 10;
/** Дивизионы, где поражение не отнимает трофеи: Рекрут (0) и Бронза (1). */
export const TROPHY_LOSS_PROTECTED_LEAGUE_INDEXES: readonly number[] = [0, 1];

/** Пул ников ботов для таблицы лиги (берётся 19 уникальных на дивизион). */
const LEAGUE_BOT_NAMES_RU = [
  'Стальной Лис',
  'Капитан Порох',
  'Бронебой',
  'Майор Гром',
  'Танкист228',
  'Тень Снаряда',
  'Железный Волк',
  'Ледяной Ветер',
  'Генерал Буран',
  'Адмирал Грозы',
  'Лис Пустыни',
  'Меткий Стрелок',
  'Рыцарь Брони',
  'Огненный Шторм',
  'Снайпер Вьюга',
  'Комбат Молот',
  'Бронепоезд',
  'Штурмовик',
  'Титан Стали',
  'Пилот Феникс',
  'Доктор Крио',
  'Сержант Взрыв',
  'Ночной Рейдер',
  'Король Рикошета',
] as const;

const LEAGUE_BOT_NAMES_EN = [
  'Steel Fox',
  'Captain Gunpowder',
  'Armor Piercer',
  'Major Thunder',
  'Tanker228',
  'Shell Shadow',
  'Iron Wolf',
  'Ice Wind',
  'General Blizzard',
  'Admiral Storm',
  'Desert Fox',
  'Sharpshooter',
  'Armor Knight',
  'Fire Storm',
  'Snowstorm Sniper',
  'Combat Hammer',
  'Armored Train',
  'Stormtrooper',
  'Steel Titan',
  'Phoenix Pilot',
  'Doctor Cryo',
  'Sergeant Blast',
  'Night Raider',
  'Ricochet King',
] as const;

export const LEAGUE_BOT_NAMES: readonly string[] = createLocalizedList(
  LEAGUE_BOT_NAMES_RU,
  LEAGUE_BOT_NAMES_EN,
);

/** Приводит индекс дивизиона к целому 0..5 (битые значения → 0). */
export function normalizeLeagueIndex(index: number): number {
  if (!Number.isFinite(index)) {
    return 0;
  }
  return Math.min(MAX_LEAGUE_INDEX, Math.max(0, Math.floor(index)));
}

/** Конфиг дивизиона по индексу 0..5 (индекс клампится). */
export function getLeagueByIndex(index: number): LeagueDivisionConfig {
  const safeIndex = normalizeLeagueIndex(index);
  return LEAGUE_DIVISIONS[safeIndex];
}

/** Индекс дивизиона, соответствующего числу трофеев (по порогам minTrophies). */
export function getLeagueIndexForTrophies(trophies: number): number {
  const safeTrophies = Number.isFinite(trophies) ? Math.max(0, Math.floor(trophies)) : 0;
  let result = 0;
  for (const division of LEAGUE_DIVISIONS) {
    if (safeTrophies >= division.minTrophies) {
      result = division.index;
    } else {
      break;
    }
  }
  return result;
}

/** Диапазон трофеев дивизиона [min, max] для генерации таблицы ботов. */
export function getLeagueTrophyRange(leagueIndex: number): { min: number; max: number } {
  const index = normalizeLeagueIndex(leagueIndex);
  const min = LEAGUE_DIVISIONS[index].minTrophies;
  if (index < MAX_LEAGUE_INDEX) {
    return { min, max: LEAGUE_DIVISIONS[index + 1].minTrophies - 1 };
  }
  return { min, max: Math.max(min, LEGEND_TROPHY_CEILING) };
}
