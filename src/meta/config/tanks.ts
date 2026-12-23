// Конфиги 5 танков мета-игры: статы, рост, цвета, звёзды, цены и списки пушек.
// Чистые данные без Phaser/DOM. Числа из ТЗ — main-menu.md §4 и §4.4 спринтов.

import { tr } from '../../i18n.ts';
import { TANK_HP_SCALE } from './balance.ts';
import { TANK_IDS, WEAPON_IDS_BY_TANK } from '../types.ts';
import type { TankId } from '../types.ts';

export { TANK_IDS };
export type { TankId };

/** Максимальный уровень апгрейда статов танка. */
export const TANK_MAX_LEVEL = 20;

/** Звёзды эволюции, на которых открываются 5-я и 6-я пушки танка. */
export const TANK_WEAPON_UNLOCK_STARS: readonly [number, number] = [2, 3];

export interface TankConfig {
  id: string;
  name: string;
  /** Короткий подзаголовок/класс танка для карточки в ангаре. */
  title: string;
  description: string;
  /** 1 — базовые танки; 2 — элитные (покупка открывается на TIER_2_UNLOCK_PLAYER_LEVEL). */
  tier: 1 | 2;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  colors: { primary: string; secondary: string; accent: string };
  baseStats: { hp: number; damage: number; fuel: number };
  statGrowth: { hp: number; damage: number; fuel: number };
  maxLevel: 20;
  /** Карточки для звёзд 2, 3, 4 и 5 (индекс 0 → 2★, ..., индекс 3 → 5★). */
  starCards: readonly number[];
  unlock:
    | { type: 'free' }
    | { type: 'coins'; amount: number }
    | { type: 'gems'; amount: number; freeAtPlayerLevel?: number };
  weaponIds: readonly [string, string, string, string, string, string];
  weaponUnlockStars: readonly [number, number];
  powerBase: number;
}

/** Конфиги всех танков, ключ — канонический id из TANK_IDS. */
export const TANK_CONFIGS: Readonly<Record<string, TankConfig>> = {
  avanguard: {
    id: 'avanguard',
    get name() {
      return tr('Авангард', 'Vanguard');
    },
    get title() {
      return tr('Базовый · Золотой', 'Basic · Gold');
    },
    get description() {
      return tr(
        'Надёжный базовый танк со сбалансированными характеристиками. Идеально подходит для первых боёв кампании.',
        'A reliable basic tank with balanced stats. Perfect for the first battles of the campaign.',
      );
    },
    tier: 1,
    rarity: 'common',
    colors: { primary: '#fbbf24', secondary: '#b45309', accent: '#fef3c7' },
    baseStats: { hp: 600 * TANK_HP_SCALE, damage: 150, fuel: 200 },
    statGrowth: { hp: 15 * TANK_HP_SCALE, damage: 5, fuel: 5 },
    maxLevel: TANK_MAX_LEVEL,
    starCards: [5, 10, 15, 25],
    unlock: { type: 'free' },
    weaponIds: WEAPON_IDS_BY_TANK.avanguard,
    weaponUnlockStars: TANK_WEAPON_UNLOCK_STARS,
    powerBase: 318,
  },
  cryo: {
    id: 'cryo',
    get name() {
      return tr('Крио', 'Cryo');
    },
    get title() {
      return tr('Ледяной · Неоново-голубой', 'Ice · Neon Blue');
    },
    get description() {
      return tr(
        'Ледяной танк с усиленной бронёй. Фирменный «Ледяной снаряд» снижает топливо врага на следующий ход.',
        'An ice tank with reinforced armor. Its signature "Ice Shell" reduces enemy fuel on the next turn.',
      );
    },
    tier: 1,
    rarity: 'rare',
    colors: { primary: '#38bdf8', secondary: '#0369a1', accent: '#e0f2fe' },
    baseStats: { hp: 750 * TANK_HP_SCALE, damage: 135, fuel: 190 },
    statGrowth: { hp: 20 * TANK_HP_SCALE, damage: 4, fuel: 4 },
    maxLevel: TANK_MAX_LEVEL,
    starCards: [6, 12, 18, 30],
    unlock: { type: 'coins', amount: 1000 },
    weaponIds: WEAPON_IDS_BY_TANK.cryo,
    weaponUnlockStars: TANK_WEAPON_UNLOCK_STARS,
    powerBase: 340,
  },
  inferno: {
    id: 'inferno',
    get name() {
      return tr('Инферно', 'Inferno');
    },
    get title() {
      return tr('Огненный · Оранжево-красный', 'Fire · Orange-Red');
    },
    get description() {
      return tr(
        'Огненный танк с высоким уроном. «Напалм» поджигает землю и не даёт врагу укрыться.',
        'A fire tank with high damage. "Napalm" sets the ground ablaze and leaves the enemy nowhere to hide.',
      );
    },
    tier: 1,
    rarity: 'epic',
    colors: { primary: '#f97316', secondary: '#b91c1c', accent: '#fde68a' },
    baseStats: { hp: 560 * TANK_HP_SCALE, damage: 190, fuel: 210 },
    statGrowth: { hp: 13 * TANK_HP_SCALE, damage: 7, fuel: 5 },
    maxLevel: TANK_MAX_LEVEL,
    starCards: [8, 15, 25, 40],
    unlock: { type: 'coins', amount: 2500 },
    weaponIds: WEAPON_IDS_BY_TANK.inferno,
    weaponUnlockStars: TANK_WEAPON_UNLOCK_STARS,
    powerBase: 365,
  },
  titan: {
    id: 'titan',
    get name() {
      return tr('Титан', 'Titan');
    },
    get title() {
      return tr('Тяжёлый · Оливково-бронзовый', 'Heavy · Olive-Bronze');
    },
    get description() {
      return tr(
        'Тяжёлый штурмовой танк с огромным запасом HP, но низким топливом. Пробивает укрытия «Бункер-бастером» и тяжёлыми минами.',
        'A heavy assault tank with a huge HP pool but low fuel. Breaks through cover with the "Bunker Buster" and heavy mines.',
      );
    },
    tier: 1,
    rarity: 'epic',
    colors: { primary: '#8a9a4b', secondary: '#6b4f2a', accent: '#e7d7a8' },
    // 800 × TANK_HP_SCALE = 4000 HP: остаётся самым тяжёлым танком,
    // но вражеская базука убивает его за ~5 попаданий (TTK 3–5), не за 6+.
    baseStats: { hp: 800 * TANK_HP_SCALE, damage: 160, fuel: 130 },
    statGrowth: { hp: 25 * TANK_HP_SCALE, damage: 5, fuel: 3 },
    maxLevel: TANK_MAX_LEVEL,
    starCards: [10, 20, 30, 50],
    // 25 кристаллов или бесплатно на 3-м уровне игрока.
    unlock: { type: 'gems', amount: 25, freeAtPlayerLevel: 3 },
    weaponIds: WEAPON_IDS_BY_TANK.titan,
    weaponUnlockStars: TANK_WEAPON_UNLOCK_STARS,
    powerBase: 430,
  },
  groza: {
    id: 'groza',
    get name() {
      return tr('Гроза', 'Tempest');
    },
    get title() {
      return tr('Ракетный · Тир II', 'Rocket · Tier II');
    },
    get description() {
      return tr(
        'Элитный ракетный танк Тира II. Залп из трёх ракет и самонаводящиеся снаряды накрывают врага с любой дистанции.',
        'An elite Tier II rocket tank. A three-rocket salvo and homing shells strike the enemy from any distance.',
      );
    },
    tier: 2,
    rarity: 'legendary',
    colors: { primary: '#facc15', secondary: '#7c3aed', accent: '#ede9fe' },
    baseStats: { hp: 680 * TANK_HP_SCALE, damage: 205, fuel: 215 },
    statGrowth: { hp: 18 * TANK_HP_SCALE, damage: 8, fuel: 6 },
    maxLevel: TANK_MAX_LEVEL,
    starCards: [12, 24, 36, 60],
    // Элитный танк Тира II: покупка за кристаллы после открытия Тира II (3-й уровень игрока).
    unlock: { type: 'gems', amount: 40 },
    weaponIds: WEAPON_IDS_BY_TANK.groza,
    weaponUnlockStars: TANK_WEAPON_UNLOCK_STARS,
    powerBase: 480,
  },
};

/** Находит конфиг танка по id; возвращает undefined для неизвестного id. */
export function getTankConfig(id: string): TankConfig | undefined {
  return Object.hasOwn(TANK_CONFIGS, id) ? TANK_CONFIGS[id] : undefined;
}
