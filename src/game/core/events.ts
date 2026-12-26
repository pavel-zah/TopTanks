// Единый реестр имён событий аналитики TopTanks (docs/PROJECT_PLAN.md §7).
// Старые имена из ДЗ1 не переименовываем: по ним уже могут собирать данные.

export const ANALYTICS_EVENTS = [
  // Базовые события боя из прототипа ДЗ1.
  'battle_start',
  'shot_player',
  'shot_enemy',
  'hit_tank',
  'battle_end',
  'battle_restart',

  // Ход, движение, оружие и ИИ.
  'turn_start',
  'move_used',
  'weapon_selected',
  'shot_fired',
  'projectile_hit',
  'retreat_used',
  'bot_aim_corrected',

  // Ящики, опасности и физика.
  'crate_spawned',
  'crate_picked',
  'crate_destroyed',
  'barrel_exploded',
  'mine_placed',
  'mine_triggered',
  'unit_knocked',
  'fall_damage',
  'ring_out',

  // Уникальные механики оружия (ТЗ C.2): лёд, огонь, обвал.
  'freeze_applied',
  'fire_zone_spawned',
  'fire_zone_tick',
  'quake_collapse',

  // Sudden Death и прогресс кампании.
  'sudden_death_start',
  'level_start',
  'level_win',
  'level_fail',

  // Туториал первого запуска (Спринт 5, воронка онбординга).
  'tutorial_start',
  'tutorial_aim_done',
  'tutorial_fire_done',
  'tutorial_win',
  'tutorial_chest_opened',
  'tutorial_complete',

  // Вехи кампании и прогресса (Спринт 5).
  'level_1_win',
  'level_5_win',
  'level_10_win',
  'level_15_win',
  'boss_win',
  'campaign_complete',
  'player_level_up',
  'league_up',

  // Мета-игра и монетизация (Спринт 5).
  'chest_opened',
  'shop_card_bought',
  'tank_bought',
  'tank_upgraded',
  'weapon_upgraded',
  'booster_bought',
  'booster_equipped',
  'skill_upgraded',
  'captain_bought',
  'captain_selected',
  'mission_claimed',
  'daily_bonus_chest_claimed',
  'login_reward_claimed',
  'mission_rerolled',
  'progress_reward_claimed',
  'achievement_tier_claimed',
  'tank_selected',
  'weapon_equipped',

  // Новая система лута/карточек/звёзд/скинов (Спринт L1).
  'chest_granted',
  'chest_bought',
  'ad_chest_claimed',
  'tank_star_upgraded',
  'tank_unlocked',
  'skin_selected',
  'skin_bought',
] as const;

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

/** Дополнительные параметры события: только простые значения. */
export interface AnalyticsParams {
  [key: string]: string | number | boolean;
}
