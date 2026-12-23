// Конфиги 4 командиров (открываются с 3 уровня игрока, extra.md §3.3).
// У каждого командира одна уникальная пассивка в BattleModifiers.

import { FLAT_HEAL_SCALE } from './balance.ts';
import type { CaptainId } from '../types.ts';

/** Уровень игрока, с которого открываются командиры. */
export const CAPTAINS_UNLOCK_PLAYER_LEVEL = 3;

/** Сержант Взрыв: +10% урона по врагам рядом с бочками. */
export const SERGEANT_BARREL_PROXIMITY_MULTIPLIER = 1.1;
/** Капитан Шторм: ветер влияет на снаряды игрока на 30% слабее. */
export const STORM_PLAYER_WIND_FACTOR = 0.7;
/** Доктор Крио: ящики падают на 25% ближе к танку игрока. */
export const CRYO_CRATE_DROP_DISTANCE_MULTIPLIER = 0.75;
/** Генерал Титан: щит 500 HP (50 × FLAT_HEAL_SCALE) при входе в Sudden Death. */
export const TITAN_SUDDEN_DEATH_SHIELD_HP = 50 * FLAT_HEAL_SCALE;

export interface CaptainEffect {
  barrelProximityDamageMultiplier?: number;
  playerWindFactor?: number;
  crateDropDistanceMultiplier?: number;
  suddenDeathShieldHp?: number;
}

export interface CaptainDef {
  id: CaptainId;
  title: string;
  description: string;
  /** Цена открытия в кристаллах (0 — бесплатный). */
  gemCost: number;
  /** Готовые значения полей BattleModifiers для активного командира. */
  effect: CaptainEffect;
}

/** Четыре командира строго по ТЗ (extra.md §3.3). */
export const CAPTAIN_DEFS: readonly CaptainDef[] = [
  {
    id: 'sergeant',
    title: 'Сержант Взрыв',
    description: '+10% урона по врагам, стоящим рядом с бочками.',
    gemCost: 0,
    effect: { barrelProximityDamageMultiplier: SERGEANT_BARREL_PROXIMITY_MULTIPLIER },
  },
  {
    id: 'storm',
    title: 'Капитан Шторм',
    description: 'Ветер влияет на ваши снаряды на 30% слабее.',
    gemCost: 15,
    effect: { playerWindFactor: STORM_PLAYER_WIND_FACTOR },
  },
  {
    id: 'cryo',
    title: 'Доктор Крио',
    description: 'Ящики с парашюта падают на 25% ближе к вашему танку.',
    gemCost: 25,
    effect: { crateDropDistanceMultiplier: CRYO_CRATE_DROP_DISTANCE_MULTIPLIER },
  },
  {
    id: 'titan',
    title: 'Генерал Титан',
    description: `При входе в Sudden Death вы получаете щит на ${TITAN_SUDDEN_DEATH_SHIELD_HP} HP.`,
    gemCost: 40,
    effect: { suddenDeathShieldHp: TITAN_SUDDEN_DEATH_SHIELD_HP },
  },
];

/** Находит описание командира по id; undefined для неизвестного id. */
export function getCaptainDef(id: string): CaptainDef | undefined {
  return CAPTAIN_DEFS.find((def) => def.id === id);
}
