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
] as const;

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

/** Дополнительные параметры события: только простые значения. */
export interface AnalyticsParams {
  [key: string]: string | number | boolean;
}
