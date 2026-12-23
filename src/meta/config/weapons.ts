// Мета-конфиги оружия: названия, иконки, связь с боевыми пушками и рост статов 0..5.
// Покрывает все уникальные id из WEAPON_IDS_BY_TANK (18 штук). Без Phaser/DOM.

import { DAMAGE_SCALE } from './balance.ts';

/** Максимальный уровень прокачки оружия (0 — базовый, 1..5 — ромбики). */
export const META_WEAPON_MAX_LEVEL = 5;

export interface MetaWeaponConfig {
  id: string;
  name: string;
  description: string;
  /** Строковый ключ иконки для UI (S4/S8 маппят его на SVG). */
  icon: string;
  /**
   * Явный маппинг на базовую боевую пушку (bazooka/grenade/shotgun).
   * У остальных 15 мета-пушек боевой конфиг лежит в configs/weapons.ts под тем же id
   * (см. getBattleWeaponConfig в battleLoadout/battleBridge), поэтому поле не задано.
   */
  battleWeaponId?: 'bazooka' | 'grenade' | 'shotgun';
  baseDamage: number;
  baseRadius: number;
  damagePerLevel: number;
  radiusPerLevel: number;
  maxLevel: 5;
}

/** Все мета-пушки игры, ключ — канонический id из WEAPON_IDS_BY_TANK. */
export const META_WEAPONS: Readonly<Record<string, MetaWeaponConfig>> = {
  bazooka: {
    id: 'bazooka',
    name: 'Базука',
    description: 'Классический реактивный снаряд с надёжным уроном и взрывом.',
    icon: 'bazooka',
    battleWeaponId: 'bazooka',
    baseDamage: 45 * DAMAGE_SCALE,
    baseRadius: 72,
    damagePerLevel: 4 * DAMAGE_SCALE,
    radiusPerLevel: 4,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  grenade: {
    id: 'grenade',
    name: 'Граната',
    description: 'Прыгучая граната с таймером взрыва — удобно стрелять из-за укрытий.',
    icon: 'grenade',
    battleWeaponId: 'grenade',
    baseDamage: 38 * DAMAGE_SCALE,
    baseRadius: 64,
    damagePerLevel: 3 * DAMAGE_SCALE,
    radiusPerLevel: 3,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Дробовик',
    description: 'Два быстрых выстрела на ближней дистанции.',
    icon: 'shotgun',
    battleWeaponId: 'shotgun',
    baseDamage: 16 * DAMAGE_SCALE,
    baseRadius: 26,
    damagePerLevel: 2 * DAMAGE_SCALE,
    radiusPerLevel: 2,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  airstrike: {
    id: 'airstrike',
    name: 'Авиаудар',
    description: 'Вызов авиационного удара по позиции врага.',
    icon: 'airstrike',
    baseDamage: 55 * DAMAGE_SCALE,
    baseRadius: 90,
    damagePerLevel: 5 * DAMAGE_SCALE,
    radiusPerLevel: 6,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  mortar: {
    id: 'mortar',
    name: 'Миномёт',
    description: 'Навесной залп по крутой траектории поверх укрытий.',
    icon: 'mortar',
    baseDamage: 50 * DAMAGE_SCALE,
    baseRadius: 80,
    damagePerLevel: 5 * DAMAGE_SCALE,
    radiusPerLevel: 5,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  laser: {
    id: 'laser',
    name: 'Лазер',
    description: 'Точный энергетический луч, прожигающий броню.',
    icon: 'laser',
    baseDamage: 42 * DAMAGE_SCALE,
    baseRadius: 20,
    damagePerLevel: 4 * DAMAGE_SCALE,
    radiusPerLevel: 2,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  ice_shell: {
    id: 'ice_shell',
    name: 'Ледяной снаряд',
    description: 'Замораживает врага и снижает его топливо на следующий ход.',
    icon: 'ice',
    baseDamage: 44 * DAMAGE_SCALE,
    baseRadius: 68,
    damagePerLevel: 4 * DAMAGE_SCALE,
    radiusPerLevel: 4,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  frost_mine: {
    id: 'frost_mine',
    name: 'Морозная мина',
    description: 'Мина, покрывающая врага льдом при срабатывании.',
    icon: 'mine',
    baseDamage: 40 * DAMAGE_SCALE,
    baseRadius: 80,
    damagePerLevel: 4 * DAMAGE_SCALE,
    radiusPerLevel: 5,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  blizzard: {
    id: 'blizzard',
    name: 'Метель',
    description: 'Ледяной шторм по широкой площади.',
    icon: 'blizzard',
    baseDamage: 58 * DAMAGE_SCALE,
    baseRadius: 110,
    damagePerLevel: 6 * DAMAGE_SCALE,
    radiusPerLevel: 7,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  napalm: {
    id: 'napalm',
    name: 'Напалм',
    description: 'Поджигает землю и выжигает врага на площади.',
    icon: 'fire',
    baseDamage: 52 * DAMAGE_SCALE,
    baseRadius: 84,
    damagePerLevel: 5 * DAMAGE_SCALE,
    radiusPerLevel: 5,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  firestorm: {
    id: 'firestorm',
    name: 'Огненный шторм',
    description: 'Огненный вал накрывает широкую область.',
    icon: 'firestorm',
    baseDamage: 58 * DAMAGE_SCALE,
    baseRadius: 100,
    damagePerLevel: 6 * DAMAGE_SCALE,
    radiusPerLevel: 6,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  meteor: {
    id: 'meteor',
    name: 'Метеор',
    description: 'Падение раскалённого метеорита с огромным уроном.',
    icon: 'meteor',
    baseDamage: 72 * DAMAGE_SCALE,
    baseRadius: 120,
    damagePerLevel: 7 * DAMAGE_SCALE,
    radiusPerLevel: 8,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  bunker_buster: {
    id: 'bunker_buster',
    name: 'Бункер-бастер',
    description: 'Тяжёлый снаряд, пробивающий укрытия и броню.',
    icon: 'bunker',
    baseDamage: 64 * DAMAGE_SCALE,
    baseRadius: 60,
    damagePerLevel: 6 * DAMAGE_SCALE,
    radiusPerLevel: 4,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  heavy_mine: {
    id: 'heavy_mine',
    name: 'Тяжёлая мина',
    description: 'Мощная мина с большим радиусом взрыва.',
    icon: 'mine',
    baseDamage: 60 * DAMAGE_SCALE,
    baseRadius: 110,
    damagePerLevel: 6 * DAMAGE_SCALE,
    radiusPerLevel: 7,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  earthquake: {
    id: 'earthquake',
    name: 'Землетрясение',
    description: 'Сотрясает землю, обрушивая позиции врага.',
    icon: 'earthquake',
    baseDamage: 70 * DAMAGE_SCALE,
    baseRadius: 140,
    damagePerLevel: 7 * DAMAGE_SCALE,
    radiusPerLevel: 9,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  rocket_salvo: {
    id: 'rocket_salvo',
    name: 'Залп из 3 ракет',
    description: 'Три ракеты веером накрывают цель.',
    icon: 'rocket',
    baseDamage: 66 * DAMAGE_SCALE,
    baseRadius: 88,
    damagePerLevel: 6 * DAMAGE_SCALE,
    radiusPerLevel: 5,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  homing_rocket: {
    id: 'homing_rocket',
    name: 'Самонаводящаяся ракета',
    description: 'Ракета сама доводит цель после пуска.',
    icon: 'homing',
    baseDamage: 54 * DAMAGE_SCALE,
    baseRadius: 64,
    damagePerLevel: 5 * DAMAGE_SCALE,
    radiusPerLevel: 4,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  barrage: {
    id: 'barrage',
    name: 'Шквальный огонь',
    description: 'Серия взрывов по выбранной области.',
    icon: 'barrage',
    baseDamage: 74 * DAMAGE_SCALE,
    baseRadius: 120,
    damagePerLevel: 7 * DAMAGE_SCALE,
    radiusPerLevel: 8,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
};

/** Находит мета-конфиг оружия по id; возвращает undefined для неизвестного id. */
export function getMetaWeapon(id: string): MetaWeaponConfig | undefined {
  return Object.hasOwn(META_WEAPONS, id) ? META_WEAPONS[id] : undefined;
}
