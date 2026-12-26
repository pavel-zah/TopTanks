// Конфигурация новой системы лута/сундуков/карточек/звёзд/скинов (Спринт L1).
// Чистые данные и хелперы без Phaser/DOM. Импортирует только i18n, типы и конфиг танков,
// чтобы не создавать циклов с economy.ts/progression.ts.

import { tr } from '../i18n.ts';
import { TANK_IDS } from './types.ts';
import type { ChestTier, SkinId, SkinRarity, TankId, UnitRarity } from './types.ts';
import { getTankConfig } from './config/tanks.ts';

export type { ChestTier, SkinId, SkinRarity, UnitRarity };

// ---------------------------------------------------------------------------
// Тиры сундуков, Starr-Drop и пити
// ---------------------------------------------------------------------------

export const CHEST_TIERS: readonly ChestTier[] = ['basic', 'rare', 'epic', 'legendary'];

export const CHEST_TIER_RANK: Readonly<Record<ChestTier, number>> = {
  basic: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
};

/** Сколько «тапов» Starr-Drop делается при открытии каждого сундука. */
export const STARR_TAP_COUNT = 3;

/** Шанс апгрейда тира на одном тапе Starr-Drop по текущему тиру. */
export const STARR_UPGRADE_CHANCE: Readonly<Record<ChestTier, number>> = {
  basic: 0.2,
  rare: 0.1,
  epic: 0.04,
  legendary: 0,
};

/** После стольких открытий без «эпического» лута следующий сундук гарантированно не ниже epic. */
export const PITY_THRESHOLD = 5;

/** Максимум ожидающих сундуков в очереди (переполнение открывается сразу). */
export const MAX_PENDING_CHESTS = 20;

/** Сколько рекламных сундуков можно открыть за локальный день. */
export const AD_CHEST_DAILY_LIMIT = 5;

/** Тир рекламного сундука. */
export const AD_CHEST_TIER: ChestTier = 'basic';

// ---------------------------------------------------------------------------
// Кривая звёзд и стоимость ручного апгрейда
// ---------------------------------------------------------------------------

/** Аддитивные бонусы к множителю статов за переходы 1→2, 2→3, 3→4, 4→5★. */
export const STAR_STAT_BONUS_BY_TRANSITION: readonly number[] = [0.12, 0.15, 0.18, 0.2];

export interface StarUpgradeStep {
  cards: number;
  coins: number;
  statBonus: number;
}

/** Ручной апгрейд звезды: карточки, монеты и прибавка к множителю статов. */
export const STAR_UPGRADE_STEPS: readonly StarUpgradeStep[] = [
  { cards: 3, coins: 300, statBonus: 0.12 },
  { cards: 6, coins: 700, statBonus: 0.15 },
  { cards: 12, coins: 1500, statBonus: 0.18 },
  { cards: 25, coins: 3000, statBonus: 0.2 },
];

/** Сколько карточек нужно, чтобы открыть закрытый танк данной редкости (0 — не открывается карточками). */
export const UNIT_RARITY_UNLOCK_CARDS: Readonly<Record<UnitRarity, number>> = {
  common: 0,
  rare: 10,
  epic: 15,
  legendary: 20,
};

/** Монеты за 1 лишнюю карточку 5★-танка (конвертация overflow). */
export const OVERFLOW_COINS_PER_CARD: Readonly<Record<UnitRarity, number>> = {
  common: 25,
  rare: 60,
  epic: 150,
  legendary: 300,
};

// ---------------------------------------------------------------------------
// Пассивный перк 4★
// ---------------------------------------------------------------------------

export type Star4PerkKind =
  | 'critChance'
  | 'incomingDamage'
  | 'explosionDamage'
  | 'damage'
  | 'aimLength';

export interface Star4Perk {
  kind: Star4PerkKind;
  value: number;
  readonly label: string;
}

export const STAR_4_PERKS: Readonly<Record<TankId, Star4Perk>> = {
  avanguard: {
    kind: 'critChance',
    value: 0.1,
    get label() {
      return tr('+10% к шансу крита', '+10% crit chance');
    },
  },
  cryo: {
    kind: 'incomingDamage',
    value: 0.15,
    get label() {
      return tr('−15% получаемого урона', '−15% incoming damage');
    },
  },
  inferno: {
    kind: 'explosionDamage',
    value: 0.2,
    get label() {
      return tr('+20% к урону взрывов', '+20% explosion damage');
    },
  },
  titan: {
    kind: 'damage',
    value: 0.1,
    get label() {
      return tr('+10% к урону орудий', '+10% weapon damage');
    },
  },
  groza: {
    kind: 'aimLength',
    value: 0.2,
    get label() {
      return tr('+20% к длине прицела', '+20% aim length');
    },
  },
};

// ---------------------------------------------------------------------------
// Скины танков
// ---------------------------------------------------------------------------

export const SKIN_IDS: readonly SkinId[] = ['default', 'camo', 'neon', 'golden'];

export const SKIN_RARITY: Readonly<Record<SkinId, SkinRarity>> = {
  default: 'common',
  camo: 'rare',
  neon: 'epic',
  golden: 'legendary',
};

export interface SkinDef {
  id: SkinId;
  rarity: SkinRarity;
  readonly name: string;
  readonly description: string;
  priceCoins?: number;
  priceGems?: number;
}

export const SKIN_DEFS: readonly SkinDef[] = [
  {
    id: 'default',
    rarity: 'common',
    get name() {
      return tr('Базовый', 'Standard');
    },
    get description() {
      return tr('Заводская окраска танка.', 'Factory paint of the tank.');
    },
  },
  {
    id: 'camo',
    rarity: 'rare',
    get name() {
      return tr('Камуфляж', 'Camo');
    },
    get description() {
      return tr(
        'Полевая маскировка для засад и неожиданных атак.',
        'Field camouflage for ambushes and surprise attacks.',
      );
    },
    priceCoins: 1200,
  },
  {
    id: 'neon',
    rarity: 'epic',
    get name() {
      return tr('Кибер-Неон', 'Cyber Neon');
    },
    get description() {
      return tr(
        'Яркая неоновая подсветка корпуса в духе киберпанка.',
        'Bright neon body lighting in a cyberpunk spirit.',
      );
    },
    priceGems: 25,
  },
  {
    id: 'golden',
    rarity: 'legendary',
    get name() {
      return tr('Золотой Мастер', 'Golden Master');
    },
    get description() {
      return tr(
        'Золотой скин за 5★ танка или из легендарного сундука.',
        'Golden skin for a 5★ tank or from a legendary chest.',
      );
    },
  },
];

const SKIN_DEFS_BY_ID: Readonly<Record<string, SkinDef>> = Object.fromEntries(
  SKIN_DEFS.map((def) => [def.id, def]),
);

/** Находит описание скина по id; undefined для неизвестного id. */
export function getSkinDef(skinId: string): SkinDef | undefined {
  return Object.hasOwn(SKIN_DEFS_BY_ID, skinId) ? SKIN_DEFS_BY_ID[skinId] : undefined;
}

/** Монеты за повторное выпадение/покупку уже открытого скина. */
export const SKIN_DUPLICATE_COINS: Readonly<Record<SkinRarity, number>> = {
  common: 100,
  rare: 300,
  epic: 800,
  legendary: 1500,
};

/** Дефолтные открытые скины: у всех танков только 'default'. */
export function getDefaultUnlockedSkins(): Record<string, SkinId[]> {
  const result: Record<string, SkinId[]> = {};
  for (const tankId of TANK_IDS) {
    result[tankId] = ['default'];
  }
  return result;
}

/** Дефолтный выбранный скин: у всех танков 'default'. */
export function getDefaultSelectedSkins(): Record<string, SkinId> {
  const result: Record<string, SkinId> = {};
  for (const tankId of TANK_IDS) {
    result[tankId] = 'default';
  }
  return result;
}

/** Редкость юнита (танка) по его конфигу; неизвестный id → common. */
export function getTankUnitRarity(tankId: string): UnitRarity {
  return getTankConfig(tankId)?.rarity ?? 'common';
}

// ---------------------------------------------------------------------------
// Конфиги сундуков новых тиров
// ---------------------------------------------------------------------------

export interface CardDropRule {
  rarities: readonly UnitRarity[];
  min: number;
  max: number;
  chance: number;
}

export interface ChestTierConfig {
  tier: ChestTier;
  color: string;
  glowColor: string;
  coinPrice: number;
  gemPrice: number;
  coins: { min: number; max: number };
  parts: { min: number; max: number };
  cardDrops: readonly CardDropRule[];
  skinChance: number;
  skinRarities: readonly SkinRarity[];
  /** Только legendary: шанс мгновенного открытия закрытого танка внутри «особого» ролла. */
  instantUnlockChance?: number;
  avatarChance: number;
  readonly name: string;
  readonly description: string;
}

export const CHEST_TIER_CONFIGS: Readonly<Record<ChestTier, ChestTierConfig>> = {
  basic: {
    tier: 'basic',
    color: '#38bdf8',
    glowColor: '#7dd3fc',
    coinPrice: 250,
    gemPrice: 0,
    coins: { min: 100, max: 200 },
    parts: { min: 0, max: 0 },
    cardDrops: [
      { rarities: ['common'], min: 3, max: 5, chance: 1 },
      { rarities: ['rare'], min: 1, max: 2, chance: 0.15 },
    ],
    skinChance: 0,
    skinRarities: [],
    avatarChance: 0.1,
    get name() {
      return tr('Базовый сундук', 'Basic Chest');
    },
    get description() {
      return tr(
        'Монеты, обычные карточки и шанс 15% на редкие.',
        'Coins, common cards, and a 15% chance of rare cards.',
      );
    },
  },
  rare: {
    tier: 'rare',
    color: '#a3e635',
    glowColor: '#bef264',
    coinPrice: 800,
    gemPrice: 10,
    coins: { min: 350, max: 550 },
    parts: { min: 15, max: 25 },
    cardDrops: [{ rarities: ['rare'], min: 4, max: 7, chance: 1 }],
    skinChance: 0.1,
    skinRarities: ['rare'],
    avatarChance: 0.3,
    get name() {
      return tr('Редкий сундук', 'Rare Chest');
    },
    get description() {
      return tr(
        'Редкие карточки танков, шестерёнки и шанс 10% на скин.',
        'Rare tank cards, gears, and a 10% skin chance.',
      );
    },
  },
  epic: {
    tier: 'epic',
    color: '#c084fc',
    glowColor: '#d8b4fe',
    coinPrice: 0,
    gemPrice: 20,
    coins: { min: 700, max: 1000 },
    parts: { min: 35, max: 50 },
    cardDrops: [{ rarities: ['epic'], min: 3, max: 5, chance: 1 }],
    skinChance: 0.25,
    skinRarities: ['rare', 'epic'],
    avatarChance: 0.6,
    get name() {
      return tr('Эпический сундук', 'Epic Chest');
    },
    get description() {
      return tr(
        'Эпические карточки, много шестерёнок и шанс 25% на скин.',
        'Epic cards, plenty of gears, and a 25% skin chance.',
      );
    },
  },
  legendary: {
    tier: 'legendary',
    color: '#fbbf24',
    glowColor: '#fde68a',
    coinPrice: 0,
    gemPrice: 45,
    coins: { min: 1500, max: 2000 },
    parts: { min: 70, max: 100 },
    cardDrops: [{ rarities: ['epic', 'legendary'], min: 5, max: 8, chance: 1 }],
    skinChance: 0.5,
    skinRarities: ['epic', 'legendary'],
    instantUnlockChance: 0.5,
    avatarChance: 1,
    get name() {
      return tr('Легендарный сундук', 'Legendary Chest');
    },
    get description() {
      return tr(
        'Эпические и легендарные карточки, шанс 50% на скин или новый танк.',
        'Epic and legendary cards, a 50% chance of a skin or a new tank.',
      );
    },
  },
};
