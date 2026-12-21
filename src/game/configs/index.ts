// Удобный реэкспорт типов и seed-конфигов (срез 1; используются сценой с среза 8).

export type * from './types';
export { WEAPONS, getWeaponConfig } from './weapons';
export { BOT_PROFILES, getBotProfile } from './bots';
export { LEVELS, getLevelConfig } from './levels';
