// Селекторы состояния меню: красные точки уведомлений, винстрик-множитель,
// доступность пушек по звёздам, статус покупки танка, сводки миссий/лиги
// и helper-селекторы для Живого Хаба. Без Phaser/DOM.

import {
  BOOSTER_DEFS,
  CAPTAIN_DEFS,
  SKILL_DEFS,
  getBoosterDef,
  getCaptainDef,
  getLeagueByIndex,
  getTankConfig,
  normalizeLeagueIndex,
} from '../config/index.ts';
import type { BoosterDef, LeagueDivisionConfig } from '../config/index.ts';
import {
  canBuyTank,
  canClaimAchievement,
  canUpgradeTank,
  getClaimableProgressLevels,
  getWinStreakMultiplierForStreak,
} from './progression.ts';
import { canClaimAdChest } from '../chestService.ts';
import { isDailyBonusReady } from './missions.ts';
import { getLoginCalendarState } from './loginCalendar.ts';
import {
  canUnlockCaptain,
  canUpgradeSkill,
  getSkillLevel as getSkillLevelLogic,
  isCaptainsUnlocked,
} from './loadout.ts';
import { getClaimableAchievementTiers } from './achievementsTiers.ts';
import { getPlayerLeagueRank } from './leagues.ts';
import type { GameProgress } from '../types.ts';

/** Первые 4 слота оружия танка открыты сразу; 5-й — 2★, 6-й — 3★. */
export const INITIAL_UNLOCKED_WEAPON_SLOTS = 4;

export type TankUnlockState = 'owned' | 'buyable' | 'locked';

/** Сводка ежедневных миссий для бейджа и счётчика хаба. */
export interface DailyMissionsSummary {
  /** Миссии, достигшие цели (включая уже забранные). */
  completed: number;
  /** Всего активных миссий дня (обычно 3). */
  total: number;
  /** Доступен ли ещё не забранный бонусный сундук 3/3. */
  bonusReady: boolean;
  /** Выполненные, но ещё не забранные миссии (для красной точки). */
  claimableCount: number;
}

/** Сводка лиги игрока для плашки хаба. */
export interface LeagueSummary {
  leagueIndex: number;
  league: LeagueDivisionConfig;
  trophies: number;
  /** Место игрока в таблице лиги 1..20. */
  rank: number;
}

/** Красная точка на «АНГАР»: хватает монет хотя бы на один апгрейд открытого танка. */
export function shouldShowHangarBadge(progress: GameProgress): boolean {
  for (const tankId of Object.keys(progress.tanks)) {
    if (canUpgradeTank(progress, tankId)) {
      return true;
    }
  }
  return false;
}

/** Красная точка на «МАГАЗИН»: есть ожидающий сундук или доступен рекламный сундук. */
export function shouldShowShopBadge(progress: GameProgress, now: number): boolean {
  return progress.pendingChests.length > 0 || canClaimAdChest(progress, now);
}

/** Красная точка на «ПРОГРЕСС»: есть доступная незабранная награда шкалы. */
export function shouldShowProgressBadge(progress: GameProgress): boolean {
  return getClaimableProgressLevels(progress).length > 0;
}

/** Красная точка на «ДОСТИЖЕНИЯ»: есть достижение, готовое к получению. */
export function shouldShowAchievementsBadge(progress: GameProgress): boolean {
  for (const id of Object.keys(progress.achievements)) {
    if (canClaimAchievement(progress, id)) {
      return true;
    }
  }
  return false;
}

/** Текущий множитель монет за серию побед (1 / 1.2 / 1.5). */
export function getWinStreakMultiplier(progress: GameProgress): number {
  return getWinStreakMultiplierForStreak(progress.winStreak);
}

/**
 * Открыта ли пушка в ангаре: слоты 0..3 — сразу, 5-й слот (индекс 4) — за 2★,
 * 6-й (индекс 5) — за 3★ (weaponUnlockStars из конфига танка).
 */
export function isHangarWeaponUnlocked(
  tankId: string,
  weaponId: string,
  progress: GameProgress,
): boolean {
  const config = getTankConfig(tankId);
  if (!config) {
    return false;
  }
  const slotIndex = config.weaponIds.indexOf(weaponId);
  if (slotIndex < 0) {
    return false;
  }
  if (slotIndex < INITIAL_UNLOCKED_WEAPON_SLOTS) {
    return true;
  }
  const tank = progress.tanks[tankId];
  if (!tank) {
    return false;
  }
  const stars = Number.isFinite(tank.stars) ? Math.max(1, Math.floor(tank.stars)) : 1;
  const unlockStar = config.weaponUnlockStars[slotIndex - INITIAL_UNLOCKED_WEAPON_SLOTS];
  return unlockStar !== undefined && stars >= unlockStar;
}

/**
 * Статус танка для UI: 'owned' — уже открыт, 'buyable' — можно купить прямо сейчас
 * (условия тира и валюты выполнены, см. canBuyTank), 'locked' — покупка недоступна.
 */
export function getTankUnlockState(tankId: string, progress: GameProgress): TankUnlockState {
  const config = getTankConfig(tankId);
  const tank = progress.tanks[tankId];
  if (!config || !tank) {
    return 'locked';
  }
  if (tank.unlocked) {
    return 'owned';
  }
  return canBuyTank(progress, tankId) ? 'buyable' : 'locked';
}

// ---------------------------------------------------------------------------
// Ежедневные миссии и календарь
// ---------------------------------------------------------------------------

/** Сводка миссий дня: выполнено/всего, готов ли бонусный сундук, сколько наград ждёт клейма. */
export function getDailyMissionsSummary(progress: GameProgress): DailyMissionsSummary {
  const missions = progress.meta.dailyMissions;
  let completed = 0;
  let claimableCount = 0;
  for (const mission of missions) {
    const target = Number.isFinite(mission.target) ? mission.target : 0;
    const done = mission.progress >= target;
    if (done) {
      completed += 1;
      if (!mission.claimed) {
        claimableCount += 1;
      }
    }
  }
  return {
    completed,
    total: missions.length,
    bonusReady: isDailyBonusReady(progress),
    claimableCount,
  };
}

/** Красная точка на «МИССИИ»: есть незабранная выполненная миссия или готов бонусный сундук. */
export function shouldShowMissionsBadge(progress: GameProgress): boolean {
  const summary = getDailyMissionsSummary(progress);
  return summary.claimableCount > 0 || summary.bonusReady;
}

/** Красная точка на «КАЛЕНДАРЬ»: сегодняшняя награда входа ещё не забрана. */
export function shouldShowCalendarBadge(progress: GameProgress, now: number): boolean {
  return getLoginCalendarState(progress, now).canClaim;
}

// ---------------------------------------------------------------------------
// Навыки, капитаны, бустеры, ачивки-ступени
// ---------------------------------------------------------------------------

/**
 * Красная точка на «НАВЫКИ/БУСТЕРЫ»: есть навык, который можно прокачать,
 * либо капитаны уже открыты и есть что сделать — разблокировать доступного
 * командира или выбрать активного, когда он ещё не выбран.
 * Переключаться между уже выбранными командирами точка не заставляет.
 */
export function shouldShowSkillsBadge(progress: GameProgress): boolean {
  for (const def of SKILL_DEFS) {
    if (canUpgradeSkill(progress, def.id)) {
      return true;
    }
  }
  if (!isCaptainsUnlocked(progress)) {
    return false;
  }
  for (const def of CAPTAIN_DEFS) {
    if (canUnlockCaptain(progress, def.id)) {
      return true;
    }
  }
  const activeCaptainId = progress.meta.activeCaptainId;
  if (activeCaptainId === null) {
    return progress.meta.unlockedCaptains.some((id) => getCaptainDef(id) !== undefined);
  }
  return false;
}

/** Красная точка на «ДОСТИЖЕНИЯ» (многоуровневые): есть ступень, готовая к получению. */
export function shouldShowAchievementTiersBadge(progress: GameProgress): boolean {
  return getClaimableAchievementTiers(progress).length > 0;
}

/** Красная точка на бустерах: в инвентаре есть бустер или хватает монет купить любой. */
export function shouldShowBoostersBadge(progress: GameProgress): boolean {
  for (const def of BOOSTER_DEFS) {
    const count = progress.meta.boostersInventory[def.id] ?? 0;
    if (Number.isFinite(count) && count > 0) {
      return true;
    }
    if (progress.coins >= def.price) {
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Helper-селекторы для хаба
// ---------------------------------------------------------------------------

/** Реально надетые бустеры: канонические, без дублей и только имеющиеся в инвентаре. */
export function getEquippedBoosterIds(progress: GameProgress): string[] {
  const ids: string[] = [];
  for (const boosterId of progress.meta.equippedBoosters) {
    if (ids.includes(boosterId) || !getBoosterDef(boosterId)) {
      continue;
    }
    const count = progress.meta.boostersInventory[boosterId] ?? 0;
    if (Number.isFinite(count) && Math.floor(count) > 0) {
      ids.push(boosterId);
    }
  }
  return ids;
}

/** Описания надетых бустеров для 3 слотов под танком в хабе. */
export function getEquippedBoosterDefs(progress: GameProgress): BoosterDef[] {
  const defs: BoosterDef[] = [];
  for (const id of getEquippedBoosterIds(progress)) {
    const def = getBoosterDef(id);
    if (def) {
      defs.push(def);
    }
  }
  return defs;
}

/** Уровень глобального навыка 0..5 (для отображения в хабе/экране навыков). */
export function getSkillLevel(progress: GameProgress, skillId: string): number {
  return getSkillLevelLogic(progress, skillId);
}

/** Текущий дивизион, трофеи и место игрока в таблице лиги. */
export function getLeagueSummary(progress: GameProgress): LeagueSummary {
  const leagueIndex = normalizeLeagueIndex(progress.meta.leagueIndex);
  const rawTrophies = progress.meta.trophies;
  const trophies = Number.isFinite(rawTrophies) ? Math.max(0, Math.floor(rawTrophies)) : 0;
  return {
    leagueIndex,
    league: getLeagueByIndex(leagueIndex),
    trophies,
    rank: getPlayerLeagueRank(progress),
  };
}
