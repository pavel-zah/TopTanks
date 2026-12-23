// Конфиги 6 глобальных навыков (уровни 0..5) и кривая их стоимости (extra.md §3.2).
// Навыки действуют на все танки сразу; стоимость — монеты + шестерёнки.

import { tr } from '../../i18n.ts';
import type { SkillId } from '../types.ts';

/** Максимальный уровень любого навыка. */
export const MAX_SKILL_LEVEL = 5;

/** Инженер: +5% к урону всех взрывов за уровень. */
export const ENGINEER_EXPLOSION_DAMAGE_PER_LEVEL = 0.05;
/** Механик: +5% к броне всех танков за уровень. */
export const MECHANIC_ARMOR_PER_LEVEL = 0.05;
/** Разведчик: +6% к длине пунктирной траектории прицела за уровень. */
export const SCOUT_AIM_LENGTH_PER_LEVEL = 0.06;
/** Мародёр: +10% к монетам за бой за уровень. */
export const MARAUDER_COIN_REWARD_PER_LEVEL = 0.1;
/** Пиротехник: +8% к радиусу взрыва бочек и отбрасыванию врагов за уровень. */
export const PYRO_BARREL_BLAST_PER_LEVEL = 0.08;
/** Везунчик: +5% к шансу критического выстрела за уровень (урон ×1.35). */
export const LUCKY_CRIT_CHANCE_PER_LEVEL = 0.05;

export interface SkillDef {
  id: SkillId;
  title: string;
  description: string;
  /** Прибавка к эффекту за каждый уровень (0.05 = +5%). */
  valuePerLevel: number;
}

/** Шесть глобальных навыков строго по ТЗ (extra.md §3.2). */
export const SKILL_DEFS: readonly SkillDef[] = [
  {
    id: 'engineer',
    get title() {
      return tr('Инженер', 'Engineer');
    },
    get description() {
      return tr('+5% к урону всех взрывов за уровень.', '+5% explosion damage per level.');
    },
    valuePerLevel: ENGINEER_EXPLOSION_DAMAGE_PER_LEVEL,
  },
  {
    id: 'mechanic',
    get title() {
      return tr('Механик', 'Mechanic');
    },
    get description() {
      return tr('+5% к броне всех танков за уровень.', '+5% armor for all tanks per level.');
    },
    valuePerLevel: MECHANIC_ARMOR_PER_LEVEL,
  },
  {
    id: 'scout',
    get title() {
      return tr('Разведчик', 'Scout');
    },
    get description() {
      return tr(
        '+6% к длине пунктирной траектории прицела за уровень.',
        '+6% aiming trajectory line length per level.',
      );
    },
    valuePerLevel: SCOUT_AIM_LENGTH_PER_LEVEL,
  },
  {
    id: 'marauder',
    get title() {
      return tr('Мародёр', 'Marauder');
    },
    get description() {
      return tr(
        '+10% к количеству монет за каждый бой за уровень.',
        '+10% coins per battle per level.',
      );
    },
    valuePerLevel: MARAUDER_COIN_REWARD_PER_LEVEL,
  },
  {
    id: 'pyro',
    get title() {
      return tr('Пиротехник', 'Pyro');
    },
    get description() {
      return tr(
        '+8% к радиусу взрыва бочек и отбрасыванию врагов за уровень.',
        '+8% barrel blast radius and enemy knockback per level.',
      );
    },
    valuePerLevel: PYRO_BARREL_BLAST_PER_LEVEL,
  },
  {
    id: 'lucky',
    get title() {
      return tr('Везунчик', 'Lucky');
    },
    get description() {
      return tr(
        '+5% к шансу критического выстрела (×1.35 урона) за уровень.',
        '+5% critical shot chance (×1.35 damage) per level.',
      );
    },
    valuePerLevel: LUCKY_CRIT_CHANCE_PER_LEVEL,
  },
];

export interface SkillUpgradeCost {
  coins: number;
  parts: number;
}

/**
 * Стоимость следующего уровня навыка:
 * индекс 0 — 0→1, индекс 1 — 1→2, ..., индекс 4 — 4→5.
 */
export const SKILL_UPGRADE_COSTS: readonly SkillUpgradeCost[] = [
  { coins: 150, parts: 5 },
  { coins: 300, parts: 10 },
  { coins: 500, parts: 18 },
  { coins: 750, parts: 28 },
  { coins: 1100, parts: 40 },
];

/** Находит описание навыка по id; undefined для неизвестного id. */
export function getSkillDef(id: string): SkillDef | undefined {
  return SKILL_DEFS.find((def) => def.id === id);
}

/**
 * Стоимость повышения навыка с `currentLevel` до следующего уровня.
 * null — неизвестный навык, некорректный уровень или уже максимум (5).
 */
export function getSkillUpgradeCost(
  skillId: string,
  currentLevel: number,
): SkillUpgradeCost | null {
  if (!getSkillDef(skillId)) {
    return null;
  }
  if (
    !Number.isInteger(currentLevel) ||
    currentLevel < 0 ||
    currentLevel >= MAX_SKILL_LEVEL
  ) {
    return null;
  }
  const cost = SKILL_UPGRADE_COSTS[currentLevel];
  return cost ? { coins: cost.coins, parts: cost.parts } : null;
}
