// Удобный реэкспорт типов и seed-конфигов (срез 1).
// Пока модуль никем не импортируется и не влияет на стартовый бандл.

export type * from './types';
export { WEAPONS, getWeaponConfig } from './weapons';
export { BOT_PROFILES, getBotProfile } from './bots';
export { LEVELS, getLevelConfig } from './levels';
