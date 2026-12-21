// Стартовый набор оружия этапов 1–2 ГДД (срез 5: подключён к GameScene через core/weapons.ts).
// Все числа — в конфигах; значения можно менять без правки логики боя.

import type { WeaponConfig } from './types';

export const WEAPONS: readonly WeaponConfig[] = [
  {
    id: 'bazooka',
    name: 'Базука',
    category: 'ballistic',
    affectedByWind: true,
    bounces: false,
    fuseTime: 0, // взрыв при контакте
    blastRadius: 72,
    damage: 45,
    splashMaxDamage: 32, // сплэш 32 → 8 в радиусе 72
    splashMinDamage: 8,
    craterRadius: 64,
    knockbackForce: 320,
    projectilesCount: 1,
    turnDelay: 0, // доступна с первого хода
    ammo: -1, // бесконечный запас
  },
  {
    id: 'shotgun',
    name: 'Дробовик',
    category: 'hitscan',
    affectedByWind: false,
    bounces: false,
    fuseTime: 0, // попадание мгновенное
    blastRadius: 26, // малый радиус взрыва
    damage: 16, // за один выстрел; projectilesCount: 2 даёт до 32 за ход
    splashMaxDamage: 12,
    splashMinDamage: 4,
    craterRadius: 18, // небольшой кратер от каждого луча
    knockbackForce: 80,
    projectilesCount: 2, // два выстрела за ход
    turnDelay: 0,
    ammo: 2, // 2 заряда на бой (ограниченный запас)
  },
  {
    id: 'grenade',
    name: 'Граната',
    category: 'ricochet_timer',
    affectedByWind: false,
    bounces: true,
    fuseTime: 3, // таймер взрыва 1–5 сек
    blastRadius: 64,
    damage: 38,
    splashMaxDamage: 28,
    splashMinDamage: 8,
    craterRadius: 56,
    knockbackForce: 260,
    projectilesCount: 1,
    turnDelay: 0,
    ammo: -1, // базовая граната — бесконечный запас (ГДД §6)
  },
];

/** Находит конфиг оружия по id; возвращает undefined, если такого нет. */
export function getWeaponConfig(id: string): WeaponConfig | undefined {
  return WEAPONS.find((weapon) => weapon.id === id);
}
