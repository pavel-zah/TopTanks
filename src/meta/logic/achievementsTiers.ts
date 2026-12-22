// Чистая логика 3-ступенчатых достижений: состояние карточки, список доступных
// наград и клейм ступени (Бронза → Серебро → Золото) с начислением кристаллов.
// Вход не мутируется; прогресс ступеней хранится в progress.meta.achievementTiers.

import { ACHIEVEMENT_TIER_IDS } from '../types.ts';
import type { AchievementTierId, GameProgress } from '../types.ts';
import {
  ACHIEVEMENT_STAGE_COUNT,
  getAchievementTierDef,
} from '../config/achievementsTiers.ts';
import type { AchievementTierDef } from '../config/achievementsTiers.ts';
import { getLifetimeStatValue } from './lifetimeStats.ts';

/** Сколько ступеней уже забрано: 0..3. */
export type ClaimedTierCount = 0 | 1 | 2 | 3;
/** Индекс следующей доступной ступени: 0..2 или null на максимуме. */
export type NextTierIndex = 0 | 1 | 2 | null;

export interface AchievementTierState {
  def: AchievementTierDef;
  /** Сколько ступеней уже забрано (0..3). */
  claimedTiers: ClaimedTierCount;
  /** Индекс следующей ступени (0..2) или null, если забраны все 3. */
  nextTierIndex: NextTierIndex;
  /** Текущее значение метрики из lifetimeStats. */
  value: number;
  /** Порог следующей ступени или null на максимуме. */
  target: number | null;
  /** Можно ли забрать следующую ступень прямо сейчас. */
  canClaim: boolean;
  /** Все 3 ступени забраны. */
  isMaxed: boolean;
  /** Награда в кристаллах за следующую ступень (0 на максимуме). */
  rewardGems: number;
}

export interface ClaimAchievementTierResult {
  progress: GameProgress;
  ok: boolean;
  /** Номер забранной ступени 1..3 (только при ok). */
  tier?: 1 | 2 | 3;
  /** Начислено кристаллов (только при ok). */
  gems?: number;
  /** Готова ли следующая ступень к получению сразу после текущего клейма. */
  nextAvailable?: boolean;
}

export interface AchievementOverallProgress {
  /** Забрано ступеней всего (0..30). */
  claimedTiers: number;
  /** Всего ступеней (10 достижений × 3). */
  totalTiers: number;
  /** Достижения с забранными 3 ступенями. */
  completedAchievements: number;
  totalAchievements: number;
  /** Достижения, у которых следующая ступень доступна к получению. */
  claimableAchievements: number;
}

function getClaimedTiers(progress: GameProgress, id: AchievementTierId): ClaimedTierCount {
  const raw = progress.meta.achievementTiers[id] ?? 0;
  if (!Number.isFinite(raw) || raw <= 0) {
    return 0;
  }
  const clamped = Math.min(ACHIEVEMENT_STAGE_COUNT, Math.floor(raw));
  return clamped as ClaimedTierCount;
}

/** Состояние карточки достижения: следующая ступень, порог, награда и доступность клейма. */
export function getAchievementTierState(
  progress: GameProgress,
  id: AchievementTierId,
): AchievementTierState {
  const def = getAchievementTierDef(id);
  if (!def) {
    throw new Error(`Unknown achievement tier id: ${id}`);
  }
  const claimedTiers = getClaimedTiers(progress, id);
  const value = getLifetimeStatValue(progress, def.metric);
  if (claimedTiers >= ACHIEVEMENT_STAGE_COUNT) {
    return {
      def,
      claimedTiers: 3,
      nextTierIndex: null,
      value,
      target: null,
      canClaim: false,
      isMaxed: true,
      rewardGems: 0,
    };
  }
  const nextTierIndex = claimedTiers as 0 | 1 | 2;
  const target = def.thresholds[nextTierIndex];
  return {
    def,
    claimedTiers,
    nextTierIndex,
    value,
    target,
    canClaim: value >= target,
    isMaxed: false,
    rewardGems: def.rewards[nextTierIndex],
  };
}

/** Id достижений, у которых следующая ступень доступна к получению (для бейджа/списка). */
export function getClaimableAchievementTiers(progress: GameProgress): AchievementTierId[] {
  const claimable: AchievementTierId[] = [];
  for (const id of ACHIEVEMENT_TIER_IDS) {
    if (getAchievementTierState(progress, id).canClaim) {
      claimable.push(id);
    }
  }
  return claimable;
}

/**
 * Забирает следующую ступень достижения: +1 к progress.meta.achievementTiers[id],
 * начисляет кристаллы rewards[claimedTiers] в progress.gems. Если клейм недоступен —
 * возвращает исходный progress и ok: false. nextAvailable=true, если после клейма
 * значение уже дотягивает до следующей ступени (карточка сразу готова к новому клейму).
 */
export function claimAchievementTier(
  progress: GameProgress,
  id: AchievementTierId,
): ClaimAchievementTierResult {
  const state = getAchievementTierState(progress, id);
  if (!state.canClaim || state.nextTierIndex === null) {
    return { progress, ok: false };
  }
  const index = state.nextTierIndex;
  const gems = state.def.rewards[index];
  const tier = (index + 1) as 1 | 2 | 3;
  const nextProgress: GameProgress = {
    ...progress,
    gems: progress.gems + gems,
    meta: {
      ...progress.meta,
      achievementTiers: {
        ...progress.meta.achievementTiers,
        [id]: tier,
      },
    },
  };
  const thresholds: readonly number[] = state.def.thresholds;
  const nextAvailable =
    tier < ACHIEVEMENT_STAGE_COUNT && state.value >= thresholds[tier];
  return {
    progress: nextProgress,
    ok: true,
    tier,
    gems,
    nextAvailable,
  };
}

/** Сводка по всем 10 достижениям: забранные ступени, завершённые и доступные. */
export function getAchievementOverallProgress(
  progress: GameProgress,
): AchievementOverallProgress {
  let claimedTiers = 0;
  let completedAchievements = 0;
  let claimableAchievements = 0;
  for (const id of ACHIEVEMENT_TIER_IDS) {
    const state = getAchievementTierState(progress, id);
    claimedTiers += state.claimedTiers;
    if (state.isMaxed) {
      completedAchievements += 1;
    }
    if (state.canClaim) {
      claimableAchievements += 1;
    }
  }
  return {
    claimedTiers,
    totalTiers: ACHIEVEMENT_TIER_IDS.length * ACHIEVEMENT_STAGE_COUNT,
    completedAchievements,
    totalAchievements: ACHIEVEMENT_TIER_IDS.length,
    claimableAchievements,
  };
}
