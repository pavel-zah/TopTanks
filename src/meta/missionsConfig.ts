// Пул ежедневных миссий TopTanks (18 шаблонов, extra.md §2):
// 6 лёгких (A), 6 средних (B), 6 сложных (C) и награды строго по категориям.
// Чистые данные и хелперы без Phaser/DOM.

import { DAMAGE_SCALE } from './config/balance.ts';
import { MISSION_IDS } from './types.ts';
import type { MissionId } from './types.ts';

/** Суммарный урон миссии dmg800: 800 × DAMAGE_SCALE (сейчас 14 400). */
const TOTAL_DAMAGE_TARGET = 800 * DAMAGE_SCALE;
/** Порог одного выстрела миссии oneshot180: 180 × DAMAGE_SCALE (сейчас 3 240, строго больше). */
const ONESHOT_DAMAGE_THRESHOLD = 180 * DAMAGE_SCALE;

/** Число с пробелами разрядов для читаемых целей миссий (14 400, 3 240). */
function formatMissionTarget(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Категория сложности ежедневной миссии: A — лёгкая, B — средняя, C — сложная. */
export type MissionCategory = 'A' | 'B' | 'C';

/** Награда за выполнение миссии; XP начисляется через addPlayerXp. */
export interface MissionReward {
  coins: number;
  parts?: number;
  gems?: number;
  xp: number;
}

/** Шаблон ежедневной миссии из пула. */
export interface DailyMissionTemplate {
  id: MissionId;
  category: MissionCategory;
  title: string;
  description: string;
  target: number;
  reward: MissionReward;
}

/** Награда бонусного сундука за все 3 выполненные миссии дня (без XP/уровней). */
export interface DailyBonusChestReward {
  coins: number;
  parts: number;
  gems: number;
}

/** Награды категорий строго по ТЗ (extra.md §2). */
export const MISSION_CATEGORY_REWARDS: Readonly<Record<MissionCategory, MissionReward>> = {
  A: { coins: 150, xp: 20 },
  B: { coins: 250, parts: 10, xp: 35 },
  C: { coins: 350, gems: 5, xp: 50 },
};

/**
 * Пул из 18 ежедневных миссий строго по порядку MISSION_IDS.
 * Короткие id dmg800/oneshot180 сохранены ради совместимости сохранений;
 * их цели пересчитаны под шкалу больших цифр (800 × DAMAGE_SCALE урона
 * и строго больше 180 × DAMAGE_SCALE за выстрел).
 */
export const DAILY_MISSION_TEMPLATES: readonly DailyMissionTemplate[] = [
  // Категория A — лёгкие
  {
    id: 'play2',
    category: 'A',
    title: 'Сыграть 2 боя',
    description: 'Сыграйте 2 боя с любым исходом.',
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },
  {
    id: 'shots8',
    category: 'A',
    title: 'Выпустить 8 снарядов',
    description: 'Выпустите 8 снарядов из пушки.',
    target: 8,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },
  {
    id: 'crates2',
    category: 'A',
    title: 'Подобрать 2 ящика с парашюта',
    description: 'Подберите 2 ящика с парашюта.',
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },
  {
    id: 'fuel300',
    category: 'A',
    title: 'Потратить 300 единиц топлива',
    description: 'Потратьте 300 единиц топлива (ездите, а не стойте!).',
    target: 300,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },
  {
    id: 'upgrade1',
    category: 'A',
    title: 'Улучшить любой танк или пушку 1 раз',
    description: 'Купите любое улучшение танка или пушки.',
    target: 1,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },
  {
    id: 'weapons2',
    category: 'A',
    title: 'Использовать 2 разных вида оружия в одном бою',
    description: 'Используйте 2 разных вида оружия за один бой.',
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },

  // Категория B — средние
  {
    id: 'win2',
    category: 'B',
    title: 'Победить в 2 боях',
    description: 'Одержите 2 победы.',
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },
  {
    id: 'dmg800',
    category: 'B',
    title: `Нанести суммарно ${formatMissionTarget(TOTAL_DAMAGE_TARGET)} урона`,
    description: `Нанесите суммарно ${formatMissionTarget(TOTAL_DAMAGE_TARGET)} урона врагам.`,
    target: TOTAL_DAMAGE_TARGET,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },
  {
    id: 'barrels3',
    category: 'B',
    title: 'Взорвать 3 взрывоопасные бочки',
    description: 'Взорвите 3 взрывоопасные бочки.',
    target: 3,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },
  {
    id: 'hitstreak4',
    category: 'B',
    title: 'Попасть по врагу 4 раза подряд без промаха',
    description: 'Попадите по врагу 4 раза подряд без промаха.',
    target: 4,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },
  {
    id: 'win_hp50',
    category: 'B',
    title: 'Победить, сохранив более 50% HP',
    description: 'Победите, сохранив более 50% HP.',
    target: 1,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },
  {
    id: 'grenade3',
    category: 'B',
    title: 'Использовать гранату или рикошет для нанесения урона 3 раза',
    description: 'Нанесите урон гранатой или рикошетом 3 раза.',
    target: 3,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },

  // Категория C — сложные
  {
    id: 'ringout1',
    category: 'C',
    title: 'Сбросить врага в кислоту 1 раз',
    description: 'Сбросьте врага в кислоту (Ring-out) 1 раз.',
    target: 1,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
  {
    id: 'winstreak2',
    category: 'C',
    title: 'Победить 2 раза подряд',
    description: 'Одержите 2 победы подряд.',
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
  {
    id: 'sudden_win',
    category: 'C',
    title: 'Выиграть бой в режиме Sudden Death',
    description: 'Выиграйте бой, когда кислота уже поднимается.',
    target: 1,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
  {
    id: 'oneshot180',
    category: 'C',
    title: `Нанести более ${formatMissionTarget(ONESHOT_DAMAGE_THRESHOLD)} урона одним выстрелом`,
    description: `Нанесите более ${formatMissionTarget(ONESHOT_DAMAGE_THRESHOLD)} урона одним выстрелом (бочкой, критом или x2).`,
    target: ONESHOT_DAMAGE_THRESHOLD + 1,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
  {
    id: 'win_shots5',
    category: 'C',
    title: 'Победить, использовав не более 5 выстрелов',
    description: 'Победите, использовав не более 5 выстрелов.',
    target: 1,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
  {
    id: 'chests2',
    category: 'C',
    title: 'Открыть 2 сундука за день',
    description: 'Откройте 2 сундука за день.',
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
];

/**
 * Награда ежедневного бонусного сундука за все 3 выполненные миссии:
 * 500 монет + 20 шестерёнок + 10 кристаллов (без XP/уровней).
 * Сопоставимо с суммой наград трёх миссий (750 монет + 10 шестерёнок + 5 кристаллов)
 * и даёт ровно половину стоимости эпического сундука в кристаллах.
 */
export const DAILY_BONUS_CHEST_REWARD: Readonly<DailyBonusChestReward> = {
  coins: 500,
  parts: 20,
  gems: 10,
};

/** Проверяет, является ли значение каноническим id ежедневной миссии. */
export function isMissionId(value: unknown): value is MissionId {
  return typeof value === 'string' && (MISSION_IDS as readonly string[]).includes(value);
}

/** Находит шаблон ежедневной миссии по id; undefined для неизвестного id. */
export function getDailyMissionTemplate(id: string): DailyMissionTemplate | undefined {
  return DAILY_MISSION_TEMPLATES.find((template) => template.id === id);
}
