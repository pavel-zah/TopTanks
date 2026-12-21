// 4 стартовых уровня этапов 1–2 ГДД («База» и «Живая среда», срез 1).
// К сцене пока не подключены; id ботов ссылаются на BOT_PROFILES.

import type { LevelConfig, MechanicFlag } from './types';

// Базовые механики этапа 1: запас топлива и смертельная кислота внизу.
const BASE_MECHANICS: readonly MechanicFlag[] = ['movement_fuel', 'acid_zone'];

// Этап 2 «Живая среда» добавляет ветер, бочки, ящики и отбрасывание.
const LIVE_ENVIRONMENT_MECHANICS: readonly MechanicFlag[] = [
  ...BASE_MECHANICS,
  'wind',
  'barrels',
  'crates',
  'knockback',
];

export const LEVELS: readonly LevelConfig[] = [
  {
    id: 'level_1',
    name: 'Первые дюны',
    mapType: 'open_island',
    enabledMechanics: BASE_MECHANICS,
    suddenDeathTurn: 12, // на этапах 1–2 Sudden Death ещё не включён флагом
    suddenDeathType: 'acid_rise',
    acidRiseSpeed: 20,
    botProfiles: ['sniper'],
  },
  {
    id: 'level_2',
    name: 'Сухое ущелье',
    mapType: 'twin_towers_canyon',
    enabledMechanics: BASE_MECHANICS,
    suddenDeathTurn: 12,
    suddenDeathType: 'acid_rise',
    acidRiseSpeed: 22,
    botProfiles: ['sniper'],
  },
  {
    id: 'level_3',
    name: 'Ветреные плато',
    mapType: 'open_island',
    enabledMechanics: LIVE_ENVIRONMENT_MECHANICS,
    suddenDeathTurn: 11,
    suddenDeathType: 'acid_rise',
    acidRiseSpeed: 26,
    botProfiles: ['loot_hunter'],
  },
  {
    id: 'level_4',
    name: 'Бочки у обрыва',
    mapType: 'twin_towers_canyon',
    enabledMechanics: LIVE_ENVIRONMENT_MECHANICS,
    suddenDeathTurn: 10,
    suddenDeathType: 'acid_rise',
    acidRiseSpeed: 30,
    botProfiles: ['demolitionist'],
  },
];

/** Находит конфиг уровня по id; возвращает undefined, если такого нет. */
export function getLevelConfig(id: string): LevelConfig | undefined {
  return LEVELS.find((level) => level.id === id);
}
