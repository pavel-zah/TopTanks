// Боевые конфиги оружия TopTanks.
// WEAPONS — 3 базовые пушки (legacy-бой и ИИ); EXTRA_WEAPONS — 15 уникальных
// мета-пушек (числа берутся из META_WEAPONS, чтобы не расходиться с мета-балансом).
// Все числа — в конфигах; значения можно менять без правки логики боя.

import { META_WEAPONS } from '../../meta/config/weapons.ts';
import type { WeaponBehavior, WeaponCategory, WeaponConfig } from './types';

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

interface ExtraWeaponSpec {
  category: WeaponCategory;
  behavior: WeaponBehavior;
  affectedByWind: boolean;
  bounces?: boolean;
  fuseTime?: number;
  projectilesCount?: number;
  ammo: number;
  turnDelay?: number;
  freezeTurns?: number;
  fireZoneTurns?: number;
  pierceTerrain?: boolean;
  homingStrength?: number;
  knockbackForce?: number;
}

// 15 уникальных мета-пушек (порядок не важен, ключ — id из META_WEAPONS).
const EXTRA_WEAPON_SPECS: Readonly<Record<string, ExtraWeaponSpec>> = {
  airstrike: {
    category: 'airstrike',
    behavior: 'airstrike',
    affectedByWind: false,
    projectilesCount: 3,
    ammo: 2,
  },
  mortar: {
    category: 'ballistic',
    behavior: 'mortar',
    affectedByWind: true,
    ammo: 3,
  },
  laser: {
    category: 'hitscan',
    behavior: 'laser',
    affectedByWind: false,
    ammo: 3,
    knockbackForce: 120,
  },
  ice_shell: {
    category: 'ballistic',
    behavior: 'ice_shell',
    affectedByWind: true,
    ammo: 3,
    freezeTurns: 1,
  },
  frost_mine: {
    category: 'ricochet_timer',
    behavior: 'mine',
    affectedByWind: false,
    bounces: true,
    fuseTime: 2,
    ammo: 2,
    freezeTurns: 1,
  },
  blizzard: {
    category: 'airstrike',
    behavior: 'blizzard',
    affectedByWind: false,
    projectilesCount: 3,
    ammo: 2,
    freezeTurns: 1,
  },
  napalm: {
    category: 'ballistic',
    behavior: 'napalm',
    affectedByWind: true,
    ammo: 2,
    fireZoneTurns: 2,
  },
  firestorm: {
    category: 'airstrike',
    behavior: 'firestorm',
    affectedByWind: false,
    projectilesCount: 3,
    ammo: 2,
    fireZoneTurns: 2,
  },
  meteor: {
    category: 'airstrike',
    behavior: 'meteor',
    affectedByWind: false,
    ammo: 1,
    knockbackForce: 480,
  },
  bunker_buster: {
    category: 'ballistic',
    behavior: 'bunker_buster',
    affectedByWind: true,
    ammo: 2,
    pierceTerrain: true,
    knockbackForce: 380,
  },
  heavy_mine: {
    category: 'ricochet_timer',
    behavior: 'mine',
    affectedByWind: false,
    bounces: true,
    fuseTime: 2,
    ammo: 2,
    knockbackForce: 420,
  },
  earthquake: {
    category: 'special_trajectory',
    behavior: 'earthquake',
    affectedByWind: false,
    ammo: 1,
    knockbackForce: 460,
  },
  rocket_salvo: {
    category: 'special_trajectory',
    behavior: 'rocket_salvo',
    affectedByWind: true,
    projectilesCount: 3,
    ammo: 2,
  },
  homing_rocket: {
    category: 'special_trajectory',
    behavior: 'homing_rocket',
    affectedByWind: false,
    ammo: 3,
    homingStrength: 0.35,
  },
  barrage: {
    category: 'airstrike',
    behavior: 'barrage',
    affectedByWind: false,
    projectilesCount: 5,
    ammo: 1,
  },
};

function buildExtraWeaponConfig(id: string): WeaponConfig {
  const meta = META_WEAPONS[id];
  const spec = EXTRA_WEAPON_SPECS[id];
  if (!meta || !spec) {
    throw new Error(`Не найден конфиг оружия "${id}" (configs/weapons.ts / META_WEAPONS).`);
  }
  const damage = Math.max(1, Math.round(meta.baseDamage));
  const blastRadius = Math.max(1, Math.round(meta.baseRadius));
  return {
    id,
    name: meta.name,
    category: spec.category,
    affectedByWind: spec.affectedByWind,
    bounces: spec.bounces ?? false,
    fuseTime: spec.fuseTime ?? 0,
    blastRadius,
    damage,
    splashMaxDamage: Math.max(1, Math.round(damage * 0.7)),
    splashMinDamage: Math.max(1, Math.round(damage * 0.18)),
    craterRadius: Math.max(1, Math.round(blastRadius * 0.8)),
    knockbackForce: spec.knockbackForce ?? Math.round(damage * 5.5 + 80),
    projectilesCount: spec.projectilesCount ?? 1,
    turnDelay: spec.turnDelay ?? 0,
    ammo: spec.ammo,
    behavior: spec.behavior,
    ...(spec.freezeTurns !== undefined ? { freezeTurns: spec.freezeTurns } : {}),
    ...(spec.fireZoneTurns !== undefined ? { fireZoneTurns: spec.fireZoneTurns } : {}),
    ...(spec.pierceTerrain ? { pierceTerrain: true } : {}),
    ...(spec.homingStrength !== undefined ? { homingStrength: spec.homingStrength } : {}),
  };
}

/** 15 дополнительных боевых пушек (всего с WEAPONS — 18 из META_WEAPONS). */
export const EXTRA_WEAPONS: readonly WeaponConfig[] = Object.keys(EXTRA_WEAPON_SPECS).map(
  buildExtraWeaponConfig,
);

/** Полный боевой арсенал (18 пушек); не используется ботами и legacy-меню напрямую. */
export const BATTLE_WEAPONS: readonly WeaponConfig[] = [...WEAPONS, ...EXTRA_WEAPONS];

const WEAPONS_BY_ID: ReadonlyMap<string, WeaponConfig> = new Map(
  BATTLE_WEAPONS.map((weapon) => [weapon.id, weapon]),
);

/** Находит конфиг оружия по id среди всех 18 боевых пушек. */
export function getWeaponConfig(id: string): WeaponConfig | undefined {
  return WEAPONS_BY_ID.get(id);
}

/**
 * Боевой конфиг для мета-оружия: прямое совпадение id или маппинг battleWeaponId
 * (для базовых bazooka/grenade/shotgun). undefined — неизвестное мета-оружие.
 */
export function getBattleWeaponConfig(metaWeaponId: string): WeaponConfig | undefined {
  const direct = WEAPONS_BY_ID.get(metaWeaponId);
  if (direct) {
    return direct;
  }
  const meta = Object.hasOwn(META_WEAPONS, metaWeaponId)
    ? META_WEAPONS[metaWeaponId]
    : undefined;
  const mapped = meta?.battleWeaponId;
  return mapped ? WEAPONS_BY_ID.get(mapped) : undefined;
}
