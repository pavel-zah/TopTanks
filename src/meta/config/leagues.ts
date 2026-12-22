// Конфиг живой системы Лиг (Спринт S3): 6 дивизионов, пороги трофеев,
// цвета/иконки, награды за переход и правила начисления трофеев.
// Чистые данные без Phaser/DOM.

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
    name: 'Рекрут',
    minTrophies: 0,
    color: '#64748b',
    icon: 'shield-recruit',
    promotionReward: 'Героический сундук + 10 кристаллов',
  },
  {
    id: 'bronze',
    index: 1,
    name: 'Бронза',
    minTrophies: 100,
    color: '#b45309',
    icon: 'shield-bronze',
    promotionReward: 'Героический сундук + 20 кристаллов',
  },
  {
    id: 'silver',
    index: 2,
    name: 'Серебро',
    minTrophies: 250,
    color: '#94a3b8',
    icon: 'shield-silver',
    promotionReward: 'Эпический сундук + 25 кристаллов',
  },
  {
    id: 'gold',
    index: 3,
    name: 'Золото',
    minTrophies: 500,
    color: '#fbbf24',
    icon: 'shield-gold',
    promotionReward: 'Эпический сундук + 40 кристаллов',
  },
  {
    id: 'platinum',
    index: 4,
    name: 'Платина',
    minTrophies: 900,
    color: '#22d3ee',
    icon: 'shield-platinum',
    promotionReward: 'Эпический сундук + 60 кристаллов',
  },
  {
    id: 'legend',
    index: 5,
    name: 'Легенда',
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

/** Пул русских ников ботов для таблицы лиги (берётся 19 уникальных на дивизион). */
export const LEAGUE_BOT_NAMES: readonly string[] = [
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
];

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
