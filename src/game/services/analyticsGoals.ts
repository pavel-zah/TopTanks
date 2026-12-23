// Реестр целей Яндекс Метрики TopTanks (Спринт 5).
// Чистый модуль без DOM/Phaser: используется аналитикой, тестами и документацией
// docs/YANDEX_METRIKA_GOALS.md (ID целей = имена событий из core/events.ts).

import type { AnalyticsEvent } from '../core/events.ts';
import { CAMPAIGN_TOTAL_LEVELS, isBossLevel } from '../../meta/config/progression.ts';

export const GOAL_GROUPS = ['onboarding', 'battle', 'progress', 'meta'] as const;
export type GoalGroup = (typeof GOAL_GROUPS)[number];

/** Приоритет цели: required — минимальная воронка, recommended — полезно, optional — тех. события. */
export const GOAL_PRIORITIES = ['required', 'recommended', 'optional'] as const;
export type GoalPriority = (typeof GOAL_PRIORITIES)[number];

export interface AnalyticsGoalDefinition {
  /** Точный ID JS-цели в Яндекс Метрике (он же event в analytics.track). */
  readonly id: AnalyticsEvent;
  readonly group: GoalGroup;
  readonly priority: GoalPriority;
}

/** Все цели, которые реально отправляются кодом через analytics.track. */
export const ANALYTICS_GOALS: readonly AnalyticsGoalDefinition[] = [
  // Онбординг (туториал первого запуска).
  { id: 'tutorial_start', group: 'onboarding', priority: 'required' },
  { id: 'tutorial_aim_done', group: 'onboarding', priority: 'required' },
  { id: 'tutorial_fire_done', group: 'onboarding', priority: 'required' },
  { id: 'tutorial_win', group: 'onboarding', priority: 'required' },
  { id: 'tutorial_chest_opened', group: 'onboarding', priority: 'required' },
  { id: 'tutorial_complete', group: 'onboarding', priority: 'required' },

  // Боевая воронка: базовые цели.
  { id: 'battle_start', group: 'battle', priority: 'required' },
  { id: 'level_win', group: 'battle', priority: 'required' },
  { id: 'level_fail', group: 'battle', priority: 'required' },
  { id: 'level_start', group: 'battle', priority: 'recommended' },
  { id: 'battle_end', group: 'battle', priority: 'recommended' },
  { id: 'battle_restart', group: 'battle', priority: 'recommended' },
  { id: 'shot_player', group: 'battle', priority: 'recommended' },
  { id: 'hit_tank', group: 'battle', priority: 'recommended' },
  { id: 'weapon_selected', group: 'battle', priority: 'recommended' },
  { id: 'barrel_exploded', group: 'battle', priority: 'recommended' },
  { id: 'ring_out', group: 'battle', priority: 'recommended' },

  // Боевая воронка: технические/микро-события.
  { id: 'shot_enemy', group: 'battle', priority: 'optional' },
  { id: 'shot_fired', group: 'battle', priority: 'optional' },
  { id: 'projectile_hit', group: 'battle', priority: 'optional' },
  { id: 'turn_start', group: 'battle', priority: 'optional' },
  { id: 'crate_spawned', group: 'battle', priority: 'optional' },
  { id: 'crate_picked', group: 'battle', priority: 'optional' },
  { id: 'crate_destroyed', group: 'battle', priority: 'optional' },
  { id: 'unit_knocked', group: 'battle', priority: 'optional' },
  { id: 'fall_damage', group: 'battle', priority: 'optional' },
  { id: 'bot_aim_corrected', group: 'battle', priority: 'optional' },
  { id: 'mine_placed', group: 'battle', priority: 'optional' },
  { id: 'mine_triggered', group: 'battle', priority: 'optional' },
  { id: 'freeze_applied', group: 'battle', priority: 'optional' },
  { id: 'fire_zone_spawned', group: 'battle', priority: 'optional' },
  { id: 'fire_zone_tick', group: 'battle', priority: 'optional' },
  { id: 'quake_collapse', group: 'battle', priority: 'optional' },

  // Вехи кампании и прогресса.
  { id: 'level_1_win', group: 'progress', priority: 'required' },
  { id: 'level_5_win', group: 'progress', priority: 'required' },
  { id: 'level_10_win', group: 'progress', priority: 'required' },
  { id: 'level_15_win', group: 'progress', priority: 'required' },
  { id: 'boss_win', group: 'progress', priority: 'required' },
  { id: 'campaign_complete', group: 'progress', priority: 'required' },
  { id: 'player_level_up', group: 'progress', priority: 'required' },
  { id: 'league_up', group: 'progress', priority: 'required' },

  // Мета-игра, прогресс и монетизация.
  { id: 'chest_opened', group: 'meta', priority: 'required' },
  { id: 'tank_upgraded', group: 'meta', priority: 'required' },
  { id: 'weapon_upgraded', group: 'meta', priority: 'required' },
  { id: 'mission_claimed', group: 'meta', priority: 'required' },
  { id: 'login_reward_claimed', group: 'meta', priority: 'required' },
  { id: 'shop_card_bought', group: 'meta', priority: 'recommended' },
  { id: 'tank_bought', group: 'meta', priority: 'recommended' },
  { id: 'booster_bought', group: 'meta', priority: 'recommended' },
  { id: 'booster_equipped', group: 'meta', priority: 'recommended' },
  { id: 'skill_upgraded', group: 'meta', priority: 'recommended' },
  { id: 'captain_bought', group: 'meta', priority: 'recommended' },
  { id: 'captain_selected', group: 'meta', priority: 'recommended' },
  { id: 'daily_bonus_chest_claimed', group: 'meta', priority: 'recommended' },
  { id: 'mission_rerolled', group: 'meta', priority: 'recommended' },
  { id: 'progress_reward_claimed', group: 'meta', priority: 'recommended' },
  { id: 'achievement_tier_claimed', group: 'meta', priority: 'recommended' },
  { id: 'tank_selected', group: 'meta', priority: 'recommended' },
  { id: 'weapon_equipped', group: 'meta', priority: 'recommended' },
];

/** Вехи побед на конкретных уровнях кампании (первая победа). */
export const CAMPAIGN_MILESTONE_GOALS: Readonly<Record<number, AnalyticsEvent>> = {
  1: 'level_1_win',
  5: 'level_5_win',
  10: 'level_10_win',
  15: 'level_15_win',
};

export interface BattleMilestoneInput {
  outcome: 'win' | 'lose';
  /** 1-based уровень кампании. */
  level: number;
  /** Первая победа на этом уровне (уровень ещё не был пройден до боя). */
  firstClear: boolean;
  /** Туториальный бой (уровень 1): считается только level_1_win. */
  tutorial: boolean;
}

/**
 * Вехи, которые нужно отправить после боя.
 * Туториал считается первой победой на уровне 1 (он же двигает прогресс кампании),
 * поэтому даёт level_1_win, но не даёт boss_win/campaign_complete и прочие вехи.
 * Обычные вехи отправляются один раз — при первой победе на уровне.
 */
export function getBattleMilestoneGoals(input: BattleMilestoneInput): AnalyticsEvent[] {
  if (input.outcome !== 'win' || !Number.isFinite(input.level)) {
    return [];
  }
  const level = Math.floor(input.level);
  if (input.tutorial) {
    return level === 1 ? ['level_1_win'] : [];
  }
  if (!input.firstClear) {
    return [];
  }
  const goals: AnalyticsEvent[] = [];
  const milestone = CAMPAIGN_MILESTONE_GOALS[level];
  if (milestone) {
    goals.push(milestone);
  }
  if (isBossLevel(level)) {
    goals.push('boss_win');
  }
  if (level === CAMPAIGN_TOTAL_LEVELS) {
    goals.push('campaign_complete');
  }
  return goals;
}
