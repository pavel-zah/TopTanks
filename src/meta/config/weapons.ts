// Мета-конфиги оружия: названия, иконки, связь с боевыми пушками и рост статов 0..5.
// Покрывает все уникальные id из WEAPON_IDS_BY_TANK (18 штук). Без Phaser/DOM.

import { tr } from '../../i18n.ts';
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
    get name() {
      return tr('Базука', 'Bazooka');
    },
    get description() {
      return tr(
        'Классический реактивный снаряд с надёжным уроном и взрывом.',
        'A classic rocket shell with reliable damage and blast.',
      );
    },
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
    get name() {
      return tr('Граната', 'Grenade');
    },
    get description() {
      return tr(
        'Прыгучая граната с таймером взрыва — удобно стрелять из-за укрытий.',
        'A bouncy timed grenade — handy for firing from cover.',
      );
    },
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
    get name() {
      return tr('Дробовик', 'Shotgun');
    },
    get description() {
      return tr('Два быстрых выстрела на ближней дистанции.', 'Two quick shots at close range.');
    },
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
    get name() {
      return tr('Авиаудар', 'Airstrike');
    },
    get description() {
      return tr(
        'Вызов авиационного удара по позиции врага.',
        'Calls an air strike on the enemy position.',
      );
    },
    icon: 'airstrike',
    baseDamage: 55 * DAMAGE_SCALE,
    baseRadius: 90,
    damagePerLevel: 5 * DAMAGE_SCALE,
    radiusPerLevel: 6,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  mortar: {
    id: 'mortar',
    get name() {
      return tr('Миномёт', 'Mortar');
    },
    get description() {
      return tr(
        'Навесной залп по крутой траектории поверх укрытий.',
        'A high-arc volley over cover.',
      );
    },
    icon: 'mortar',
    baseDamage: 50 * DAMAGE_SCALE,
    baseRadius: 80,
    damagePerLevel: 5 * DAMAGE_SCALE,
    radiusPerLevel: 5,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  laser: {
    id: 'laser',
    get name() {
      return tr('Лазер', 'Laser');
    },
    get description() {
      return tr(
        'Точный энергетический луч, прожигающий броню.',
        'A precise energy beam that burns through armor.',
      );
    },
    icon: 'laser',
    baseDamage: 42 * DAMAGE_SCALE,
    baseRadius: 20,
    damagePerLevel: 4 * DAMAGE_SCALE,
    radiusPerLevel: 2,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  ice_shell: {
    id: 'ice_shell',
    get name() {
      return tr('Ледяной снаряд', 'Ice Shell');
    },
    get description() {
      return tr(
        'Замораживает врага и снижает его топливо на следующий ход.',
        'Freezes the enemy and reduces their fuel on the next turn.',
      );
    },
    icon: 'ice',
    baseDamage: 44 * DAMAGE_SCALE,
    baseRadius: 68,
    damagePerLevel: 4 * DAMAGE_SCALE,
    radiusPerLevel: 4,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  frost_mine: {
    id: 'frost_mine',
    get name() {
      return tr('Морозная мина', 'Frost Mine');
    },
    get description() {
      return tr(
        'Мина, покрывающая врага льдом при срабатывании.',
        'A mine that encases the enemy in ice when triggered.',
      );
    },
    icon: 'mine',
    baseDamage: 40 * DAMAGE_SCALE,
    baseRadius: 80,
    damagePerLevel: 4 * DAMAGE_SCALE,
    radiusPerLevel: 5,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  blizzard: {
    id: 'blizzard',
    get name() {
      return tr('Метель', 'Blizzard');
    },
    get description() {
      return tr('Ледяной шторм по широкой площади.', 'An icy storm across a wide area.');
    },
    icon: 'blizzard',
    baseDamage: 58 * DAMAGE_SCALE,
    baseRadius: 110,
    damagePerLevel: 6 * DAMAGE_SCALE,
    radiusPerLevel: 7,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  napalm: {
    id: 'napalm',
    get name() {
      return tr('Напалм', 'Napalm');
    },
    get description() {
      return tr(
        'Поджигает землю и выжигает врага на площади.',
        'Sets the ground on fire and scorches the enemy over an area.',
      );
    },
    icon: 'fire',
    baseDamage: 52 * DAMAGE_SCALE,
    baseRadius: 84,
    damagePerLevel: 5 * DAMAGE_SCALE,
    radiusPerLevel: 5,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  firestorm: {
    id: 'firestorm',
    get name() {
      return tr('Огненный шторм', 'Firestorm');
    },
    get description() {
      return tr('Огненный вал накрывает широкую область.', 'A wave of fire covers a wide area.');
    },
    icon: 'firestorm',
    baseDamage: 58 * DAMAGE_SCALE,
    baseRadius: 100,
    damagePerLevel: 6 * DAMAGE_SCALE,
    radiusPerLevel: 6,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  meteor: {
    id: 'meteor',
    get name() {
      return tr('Метеор', 'Meteor');
    },
    get description() {
      return tr(
        'Падение раскалённого метеорита с огромным уроном.',
        'A blazing meteor impact with massive damage.',
      );
    },
    icon: 'meteor',
    baseDamage: 72 * DAMAGE_SCALE,
    baseRadius: 120,
    damagePerLevel: 7 * DAMAGE_SCALE,
    radiusPerLevel: 8,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  bunker_buster: {
    id: 'bunker_buster',
    get name() {
      return tr('Бункер-бастер', 'Bunker Buster');
    },
    get description() {
      return tr(
        'Тяжёлый снаряд, пробивающий укрытия и броню.',
        'A heavy shell that pierces cover and armor.',
      );
    },
    icon: 'bunker',
    baseDamage: 64 * DAMAGE_SCALE,
    baseRadius: 60,
    damagePerLevel: 6 * DAMAGE_SCALE,
    radiusPerLevel: 4,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  heavy_mine: {
    id: 'heavy_mine',
    get name() {
      return tr('Тяжёлая мина', 'Heavy Mine');
    },
    get description() {
      return tr(
        'Мощная мина с большим радиусом взрыва.',
        'A powerful mine with a large blast radius.',
      );
    },
    icon: 'mine',
    baseDamage: 60 * DAMAGE_SCALE,
    baseRadius: 110,
    damagePerLevel: 6 * DAMAGE_SCALE,
    radiusPerLevel: 7,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  earthquake: {
    id: 'earthquake',
    get name() {
      return tr('Землетрясение', 'Earthquake');
    },
    get description() {
      return tr(
        'Сотрясает землю, обрушивая позиции врага.',
        'Shakes the ground, collapsing enemy positions.',
      );
    },
    icon: 'earthquake',
    baseDamage: 70 * DAMAGE_SCALE,
    baseRadius: 140,
    damagePerLevel: 7 * DAMAGE_SCALE,
    radiusPerLevel: 9,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  rocket_salvo: {
    id: 'rocket_salvo',
    get name() {
      return tr('Залп из 3 ракет', '3-Rocket Salvo');
    },
    get description() {
      return tr('Три ракеты веером накрывают цель.', 'Three rockets fan out to cover the target.');
    },
    icon: 'rocket',
    baseDamage: 66 * DAMAGE_SCALE,
    baseRadius: 88,
    damagePerLevel: 6 * DAMAGE_SCALE,
    radiusPerLevel: 5,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  homing_rocket: {
    id: 'homing_rocket',
    get name() {
      return tr('Самонаводящаяся ракета', 'Homing Rocket');
    },
    get description() {
      return tr(
        'Ракета сама доводит цель после пуска.',
        'The rocket guides itself to the target after launch.',
      );
    },
    icon: 'homing',
    baseDamage: 54 * DAMAGE_SCALE,
    baseRadius: 64,
    damagePerLevel: 5 * DAMAGE_SCALE,
    radiusPerLevel: 4,
    maxLevel: META_WEAPON_MAX_LEVEL,
  },
  barrage: {
    id: 'barrage',
    get name() {
      return tr('Шквальный огонь', 'Barrage');
    },
    get description() {
      return tr(
        'Серия взрывов по выбранной области.',
        'A series of explosions across the chosen area.',
      );
    },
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
