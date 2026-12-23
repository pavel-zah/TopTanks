// Пул ежедневных миссий TopTanks (18 шаблонов, extra.md §2):
// 6 лёгких (A), 6 средних (B), 6 сложных (C) и награды строго по категориям.
// Чистые данные и хелперы без Phaser/DOM.

import { tr } from '../i18n.ts';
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

const TOTAL_DAMAGE_TEXT = formatMissionTarget(TOTAL_DAMAGE_TARGET);
const ONESHOT_DAMAGE_TEXT = formatMissionTarget(ONESHOT_DAMAGE_THRESHOLD);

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
    get title() {
      return tr('Сыграть 2 боя', 'Play 2 battles');
    },
    get description() {
      return tr('Сыграйте 2 боя с любым исходом.', 'Play 2 battles with any outcome.');
    },
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },
  {
    id: 'shots8',
    category: 'A',
    get title() {
      return tr('Выпустить 8 снарядов', 'Fire 8 shells');
    },
    get description() {
      return tr('Выпустите 8 снарядов из пушки.', 'Fire 8 shells from your cannon.');
    },
    target: 8,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },
  {
    id: 'crates2',
    category: 'A',
    get title() {
      return tr('Подобрать 2 ящика с парашюта', 'Collect 2 parachute crates');
    },
    get description() {
      return tr('Подберите 2 ящика с парашюта.', 'Collect 2 crates dropped by parachute.');
    },
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },
  {
    id: 'fuel300',
    category: 'A',
    get title() {
      return tr('Потратить 300 единиц топлива', 'Spend 300 fuel');
    },
    get description() {
      return tr(
        'Потратьте 300 единиц топлива (ездите, а не стойте!).',
        "Spend 300 units of fuel (drive, don't stand still!).",
      );
    },
    target: 300,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },
  {
    id: 'upgrade1',
    category: 'A',
    get title() {
      return tr('Улучшить любой танк или пушку 1 раз', 'Upgrade any tank or weapon once');
    },
    get description() {
      return tr('Купите любое улучшение танка или пушки.', 'Buy any tank or weapon upgrade.');
    },
    target: 1,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },
  {
    id: 'weapons2',
    category: 'A',
    get title() {
      return tr(
        'Использовать 2 разных вида оружия в одном бою',
        'Use 2 different weapons in one battle',
      );
    },
    get description() {
      return tr(
        'Используйте 2 разных вида оружия за один бой.',
        'Use 2 different weapon types in a single battle.',
      );
    },
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.A },
  },

  // Категория B — средние
  {
    id: 'win2',
    category: 'B',
    get title() {
      return tr('Победить в 2 боях', 'Win 2 battles');
    },
    get description() {
      return tr('Одержите 2 победы.', 'Win 2 battles.');
    },
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },
  {
    id: 'dmg800',
    category: 'B',
    get title() {
      return tr(
        `Нанести суммарно ${TOTAL_DAMAGE_TEXT} урона`,
        `Deal ${TOTAL_DAMAGE_TEXT} total damage`,
      );
    },
    get description() {
      return tr(
        `Нанесите суммарно ${TOTAL_DAMAGE_TEXT} урона врагам.`,
        `Deal ${TOTAL_DAMAGE_TEXT} total damage to enemies.`,
      );
    },
    target: TOTAL_DAMAGE_TARGET,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },
  {
    id: 'barrels3',
    category: 'B',
    get title() {
      return tr('Взорвать 3 взрывоопасные бочки', 'Blow up 3 explosive barrels');
    },
    get description() {
      return tr('Взорвите 3 взрывоопасные бочки.', 'Blow up 3 explosive barrels.');
    },
    target: 3,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },
  {
    id: 'hitstreak4',
    category: 'B',
    get title() {
      return tr(
        'Попасть по врагу 4 раза подряд без промаха',
        'Hit the enemy 4 times in a row without missing',
      );
    },
    get description() {
      return tr(
        'Попадите по врагу 4 раза подряд без промаха.',
        'Hit the enemy 4 times in a row without missing.',
      );
    },
    target: 4,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },
  {
    id: 'win_hp50',
    category: 'B',
    get title() {
      return tr('Победить, сохранив более 50% HP', 'Win with over 50% HP');
    },
    get description() {
      return tr('Победите, сохранив более 50% HP.', 'Win while keeping over 50% HP.');
    },
    target: 1,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },
  {
    id: 'grenade3',
    category: 'B',
    get title() {
      return tr(
        'Использовать гранату или рикошет для нанесения урона 3 раза',
        'Deal damage with grenade or ricochet 3 times',
      );
    },
    get description() {
      return tr(
        'Нанесите урон гранатой или рикошетом 3 раза.',
        'Deal damage with a grenade or ricochet 3 times.',
      );
    },
    target: 3,
    reward: { ...MISSION_CATEGORY_REWARDS.B },
  },

  // Категория C — сложные
  {
    id: 'ringout1',
    category: 'C',
    get title() {
      return tr('Сбросить врага в кислоту 1 раз', 'Knock an enemy into acid once');
    },
    get description() {
      return tr(
        'Сбросьте врага в кислоту (Ring-out) 1 раз.',
        'Knock an enemy into acid (Ring-out) once.',
      );
    },
    target: 1,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
  {
    id: 'winstreak2',
    category: 'C',
    get title() {
      return tr('Победить 2 раза подряд', 'Win 2 battles in a row');
    },
    get description() {
      return tr('Одержите 2 победы подряд.', 'Win 2 battles in a row.');
    },
    target: 2,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
  {
    id: 'sudden_win',
    category: 'C',
    get title() {
      return tr('Выиграть бой в режиме Sudden Death', 'Win a Sudden Death battle');
    },
    get description() {
      return tr(
        'Выиграйте бой, когда кислота уже поднимается.',
        'Win a battle after the acid starts rising.',
      );
    },
    target: 1,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
  {
    id: 'oneshot180',
    category: 'C',
    get title() {
      return tr(
        `Нанести более ${ONESHOT_DAMAGE_TEXT} урона одним выстрелом`,
        `Deal over ${ONESHOT_DAMAGE_TEXT} damage in one shot`,
      );
    },
    get description() {
      return tr(
        `Нанесите более ${ONESHOT_DAMAGE_TEXT} урона одним выстрелом (бочкой, критом или x2).`,
        `Deal over ${ONESHOT_DAMAGE_TEXT} damage with a single shot (barrel, crit, or x2).`,
      );
    },
    target: ONESHOT_DAMAGE_THRESHOLD + 1,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
  {
    id: 'win_shots5',
    category: 'C',
    get title() {
      return tr(
        'Победить, использовав не более 5 выстрелов',
        'Win using no more than 5 shots',
      );
    },
    get description() {
      return tr(
        'Победите, использовав не более 5 выстрелов.',
        'Win using 5 shots or fewer.',
      );
    },
    target: 1,
    reward: { ...MISSION_CATEGORY_REWARDS.C },
  },
  {
    id: 'chests2',
    category: 'C',
    get title() {
      return tr('Открыть 2 сундука за день', 'Open 2 chests in a day');
    },
    get description() {
      return tr('Откройте 2 сундука за день.', 'Open 2 chests in a day.');
    },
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
