// Чистая логика расходных бустеров, глобальных навыков и командиров.
// Все функции не мутируют вход и возвращают новый прогресс/модификаторы.

import {
  CAPTAIN_DEFS,
  CAPTAINS_UNLOCK_PLAYER_LEVEL,
  getCaptainDef,
} from '../config/captains.ts';
import {
  getBoosterDef,
  MAX_BOOSTER_COUNT,
  MAX_EQUIPPED_BOOSTERS,
} from '../config/boosters.ts';
import {
  ENGINEER_EXPLOSION_DAMAGE_PER_LEVEL,
  LUCKY_CRIT_CHANCE_PER_LEVEL,
  MARAUDER_COIN_REWARD_PER_LEVEL,
  MAX_SKILL_LEVEL,
  MECHANIC_ARMOR_PER_LEVEL,
  PYRO_BARREL_BLAST_PER_LEVEL,
  SCOUT_AIM_LENGTH_PER_LEVEL,
  getSkillDef,
  getSkillUpgradeCost,
} from '../config/skills.ts';
import type { BattleModifiers, GameProgress } from '../types.ts';

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function getPlayerLevel(progress: GameProgress): number {
  return Math.max(1, Math.floor(Number.isFinite(progress.playerLevel) ? progress.playerLevel : 1));
}

function withCanonicalCaptains(ids: Iterable<string>): string[] {
  const set = new Set(ids);
  return CAPTAIN_DEFS.filter((def) => set.has(def.id)).map((def) => def.id);
}

// ---------------------------------------------------------------------------
// Бустеры
// ---------------------------------------------------------------------------

/** Покупка бустера за монеты: +1 в инвентарь (лимит 9999). */
export function buyBooster(
  progress: GameProgress,
  boosterId: string,
): { progress: GameProgress; ok: boolean } {
  const def = getBoosterDef(boosterId);
  if (!def) {
    return { progress, ok: false };
  }
  const inventory = progress.meta.boostersInventory;
  const current = toNonNegativeInt(inventory[boosterId] ?? 0);
  if (current >= MAX_BOOSTER_COUNT || progress.coins < def.price) {
    return { progress, ok: false };
  }
  return {
    progress: {
      ...progress,
      coins: progress.coins - def.price,
      meta: {
        ...progress.meta,
        boostersInventory: { ...inventory, [boosterId]: current + 1 },
      },
    },
    ok: true,
  };
}

/** Бесплатное начисление бустеров (сундуки, календарь, миссии). */
export function addBooster(
  progress: GameProgress,
  boosterId: string,
  amount: number,
): GameProgress {
  if (!getBoosterDef(boosterId)) {
    return progress;
  }
  const add = Number.isFinite(amount) ? Math.floor(amount) : 0;
  if (add <= 0) {
    return progress;
  }
  const inventory = progress.meta.boostersInventory;
  const current = toNonNegativeInt(inventory[boosterId] ?? 0);
  const nextCount = Math.min(MAX_BOOSTER_COUNT, current + add);
  if (nextCount === current) {
    return progress;
  }
  return {
    ...progress,
    meta: {
      ...progress.meta,
      boostersInventory: { ...inventory, [boosterId]: nextCount },
    },
  };
}

/**
 * Надевает/снимает бустер на следующий бой.
 * Надеть можно только при наличии (count > 0) и если надето меньше 3 бустеров.
 */
export function toggleBoosterEquip(
  progress: GameProgress,
  boosterId: string,
): { progress: GameProgress; ok: boolean } {
  if (!getBoosterDef(boosterId)) {
    return { progress, ok: false };
  }
  const equipped = progress.meta.equippedBoosters;
  if (equipped.includes(boosterId)) {
    return {
      progress: {
        ...progress,
        meta: {
          ...progress.meta,
          equippedBoosters: equipped.filter((id) => id !== boosterId),
        },
      },
      ok: true,
    };
  }
  const count = toNonNegativeInt(progress.meta.boostersInventory[boosterId] ?? 0);
  if (count <= 0 || equipped.length >= MAX_EQUIPPED_BOOSTERS) {
    return { progress, ok: false };
  }
  return {
    progress: {
      ...progress,
      meta: {
        ...progress.meta,
        equippedBoosters: [...equipped, boosterId],
      },
    },
    ok: true,
  };
}

/**
 * Списание бустеров при старте боя: по 1 из инвентаря за каждый надетый.
 * Бустеры, у которых остаток стал 0, убираются из equippedBoosters и инвентаря.
 */
export function consumeEquippedBoosters(progress: GameProgress): GameProgress {
  const equipped = progress.meta.equippedBoosters;
  if (equipped.length === 0) {
    return progress;
  }
  const inventory = { ...progress.meta.boostersInventory };
  const nextEquipped: string[] = [];
  for (const boosterId of equipped) {
    if (!getBoosterDef(boosterId) || nextEquipped.includes(boosterId)) {
      continue;
    }
    const count = toNonNegativeInt(inventory[boosterId] ?? 0);
    if (count <= 1) {
      delete inventory[boosterId];
      continue;
    }
    inventory[boosterId] = count - 1;
    nextEquipped.push(boosterId);
  }
  return {
    ...progress,
    meta: {
      ...progress.meta,
      boostersInventory: inventory,
      equippedBoosters: nextEquipped,
    },
  };
}

// ---------------------------------------------------------------------------
// Навыки
// ---------------------------------------------------------------------------

/** Уровень навыка 0..5 из сохранения (отсутствует/битый → 0). */
export function getSkillLevel(progress: GameProgress, skillId: string): number {
  if (!getSkillDef(skillId)) {
    return 0;
  }
  return clamp(toNonNegativeInt(progress.meta.skills[skillId] ?? 0), 0, MAX_SKILL_LEVEL);
}

/** Хватает ли валюты на следующий уровень навыка (и не достигнут ли максимум). */
export function canUpgradeSkill(progress: GameProgress, skillId: string): boolean {
  const level = getSkillLevel(progress, skillId);
  if (level >= MAX_SKILL_LEVEL) {
    return false;
  }
  const cost = getSkillUpgradeCost(skillId, level);
  if (!cost) {
    return false;
  }
  return progress.coins >= cost.coins && progress.parts >= cost.parts;
}

/** Повышает уровень навыка, списывая монеты и шестерёнки по кривой стоимости. */
export function upgradeSkill(
  progress: GameProgress,
  skillId: string,
): { progress: GameProgress; ok: boolean } {
  if (!canUpgradeSkill(progress, skillId)) {
    return { progress, ok: false };
  }
  const level = getSkillLevel(progress, skillId);
  const cost = getSkillUpgradeCost(skillId, level);
  if (!cost) {
    return { progress, ok: false };
  }
  return {
    progress: {
      ...progress,
      coins: progress.coins - cost.coins,
      parts: progress.parts - cost.parts,
      meta: {
        ...progress.meta,
        skills: { ...progress.meta.skills, [skillId]: level + 1 },
      },
    },
    ok: true,
  };
}

// ---------------------------------------------------------------------------
// Командиры
// ---------------------------------------------------------------------------

/** Командиры открываются с 3 уровня игрока. */
export function isCaptainsUnlocked(progress: GameProgress): boolean {
  return getPlayerLevel(progress) >= CAPTAINS_UNLOCK_PLAYER_LEVEL;
}

/** На 3+ уровне бесплатно выдаёт бесплатных командиров (Сержант Взрыв). */
export function grantFreeCaptains(progress: GameProgress): GameProgress {
  if (!isCaptainsUnlocked(progress)) {
    return progress;
  }
  const unlocked = progress.meta.unlockedCaptains;
  const missing = CAPTAIN_DEFS.filter(
    (def) => def.gemCost === 0 && !unlocked.includes(def.id),
  );
  if (missing.length === 0) {
    return progress;
  }
  return {
    ...progress,
    meta: {
      ...progress.meta,
      unlockedCaptains: withCanonicalCaptains([
        ...unlocked,
        ...missing.map((def) => def.id),
      ]),
    },
  };
}

/** Можно ли открыть командира: уровень 3+, ещё не открыт, хватает кристаллов. */
export function canUnlockCaptain(progress: GameProgress, captainId: string): boolean {
  const def = getCaptainDef(captainId);
  if (!def) {
    return false;
  }
  if (!isCaptainsUnlocked(progress)) {
    return false;
  }
  if (progress.meta.unlockedCaptains.includes(captainId)) {
    return false;
  }
  return progress.gems >= def.gemCost;
}

/** Открывает командира за кристаллы (бесплатный Сержант — за 0). */
export function unlockCaptain(
  progress: GameProgress,
  captainId: string,
): { progress: GameProgress; ok: boolean } {
  if (!canUnlockCaptain(progress, captainId)) {
    return { progress, ok: false };
  }
  const def = getCaptainDef(captainId);
  if (!def) {
    return { progress, ok: false };
  }
  return {
    progress: {
      ...progress,
      gems: progress.gems - def.gemCost,
      meta: {
        ...progress.meta,
        unlockedCaptains: withCanonicalCaptains([
          ...progress.meta.unlockedCaptains,
          captainId,
        ]),
      },
    },
    ok: true,
  };
}

/** Выбирает активного командира (только открытого) или снимает выбор (null). */
export function selectCaptain(
  progress: GameProgress,
  captainId: string | null,
): { progress: GameProgress; ok: boolean } {
  if (captainId === null) {
    if (progress.meta.activeCaptainId === null) {
      return { progress, ok: true };
    }
    return {
      progress: { ...progress, meta: { ...progress.meta, activeCaptainId: null } },
      ok: true,
    };
  }
  if (!getCaptainDef(captainId)) {
    return { progress, ok: false };
  }
  if (!progress.meta.unlockedCaptains.includes(captainId)) {
    return { progress, ok: false };
  }
  if (progress.meta.activeCaptainId === captainId) {
    return { progress, ok: true };
  }
  return {
    progress: { ...progress, meta: { ...progress.meta, activeCaptainId: captainId } },
    ok: true,
  };
}

// ---------------------------------------------------------------------------
// Итоговые боевые модификаторы и награды
// ---------------------------------------------------------------------------

/**
 * Возвращает НОВЫЙ объект BattleModifiers: копия base + эффекты надетых
 * бустеров (только имеющихся в инвентаре), навыков и активного открытого командира.
 * base и progress не мутируются.
 */
export function applyLoadoutModifiers(
  base: BattleModifiers,
  progress: GameProgress,
): BattleModifiers {
  const next: BattleModifiers = { ...base };
  const meta = progress.meta;

  const seenBoosters = new Set<string>();
  for (const boosterId of meta.equippedBoosters) {
    if (seenBoosters.has(boosterId)) {
      continue;
    }
    seenBoosters.add(boosterId);
    const def = getBoosterDef(boosterId);
    if (!def) {
      continue;
    }
    const count = toNonNegativeInt(meta.boostersInventory[boosterId] ?? 0);
    if (count <= 0) {
      continue;
    }
    if (def.hpMultiplier !== undefined) {
      next.hpMultiplier = roundTo(next.hpMultiplier * def.hpMultiplier, 4);
    }
    if (def.fuelMultiplier !== undefined) {
      next.fuelMultiplier = roundTo(next.fuelMultiplier * def.fuelMultiplier, 4);
    }
    if (def.aimLengthMultiplier !== undefined) {
      next.aimLengthMultiplier = roundTo(next.aimLengthMultiplier * def.aimLengthMultiplier, 4);
    }
    if (def.firstShotDamageMultiplier !== undefined) {
      next.firstShotDamageMultiplier = def.firstShotDamageMultiplier;
    }
    if (def.autoRepairPercent !== undefined) {
      next.autoRepairPercent = def.autoRepairPercent;
    }
  }

  const engineer = getSkillLevel(progress, 'engineer');
  if (engineer > 0) {
    next.explosionDamageMultiplier = roundTo(
      next.explosionDamageMultiplier * (1 + ENGINEER_EXPLOSION_DAMAGE_PER_LEVEL * engineer),
      4,
    );
  }

  const mechanic = getSkillLevel(progress, 'mechanic');
  if (mechanic > 0) {
    next.incomingDamageMultiplier = roundTo(
      next.incomingDamageMultiplier * (1 - MECHANIC_ARMOR_PER_LEVEL * mechanic),
      4,
    );
  }

  const scout = getSkillLevel(progress, 'scout');
  if (scout > 0) {
    next.aimLengthMultiplier = roundTo(
      next.aimLengthMultiplier * (1 + SCOUT_AIM_LENGTH_PER_LEVEL * scout),
      4,
    );
  }

  const pyro = getSkillLevel(progress, 'pyro');
  if (pyro > 0) {
    const pyroMultiplier = 1 + PYRO_BARREL_BLAST_PER_LEVEL * pyro;
    next.barrelBlastRadiusMultiplier = roundTo(
      next.barrelBlastRadiusMultiplier * pyroMultiplier,
      4,
    );
    next.barrelKnockbackMultiplier = roundTo(
      next.barrelKnockbackMultiplier * pyroMultiplier,
      4,
    );
  }

  const lucky = getSkillLevel(progress, 'lucky');
  if (lucky > 0) {
    next.critChance = roundTo(
      clamp(next.critChance + LUCKY_CRIT_CHANCE_PER_LEVEL * lucky, 0, 1),
      4,
    );
  }

  const activeCaptainId = meta.activeCaptainId;
  if (typeof activeCaptainId === 'string' && meta.unlockedCaptains.includes(activeCaptainId)) {
    const def = getCaptainDef(activeCaptainId);
    if (def) {
      const effect = def.effect;
      if (effect.barrelProximityDamageMultiplier !== undefined) {
        next.barrelProximityDamageMultiplier = effect.barrelProximityDamageMultiplier;
      }
      if (effect.playerWindFactor !== undefined) {
        next.playerWindFactor = effect.playerWindFactor;
      }
      if (effect.crateDropDistanceMultiplier !== undefined) {
        next.crateDropDistanceMultiplier = effect.crateDropDistanceMultiplier;
      }
      if (effect.suddenDeathShieldHp !== undefined) {
        next.suddenDeathShieldHp = effect.suddenDeathShieldHp;
      }
    }
  }

  return next;
}

/** Множитель награды монетами за бой от навыка «Мародёр» (1 + 0.10 × уровень). */
export function getCoinRewardMultiplier(progress: GameProgress): number {
  const level = getSkillLevel(progress, 'marauder');
  return roundTo(1 + MARAUDER_COIN_REWARD_PER_LEVEL * level, 4);
}
