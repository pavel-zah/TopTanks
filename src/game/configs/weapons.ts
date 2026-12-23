// Боевые конфиги оружия TopTanks.
// WEAPONS — 3 базовые пушки (legacy-бой и ИИ); EXTRA_WEAPONS — 15 уникальных
// мета-пушек (числа берутся из META_WEAPONS, чтобы не расходиться с мета-балансом).
// Все числа — в конфигах; значения можно менять без правки логики боя.

import { DAMAGE_SCALE } from '../../meta/config/balance.ts';
import { META_WEAPONS } from '../../meta/config/weapons.ts';
import type { WeaponBehavior, WeaponCategory, WeaponConfig } from './types';

// Калибры кратеров по типам оружия (combat_juice.md §2.1): 24 / 52 / 80 / 105 px.
export const CRATER_CALIBER = {
  mini: 24,
  standard: 52,
  heavy: 80,
  siege: 105,
} as const;

// Сила отброса для оружия без явного значения (combat_juice.md §3.1):
// ≈2.4× от прежней damage * 5.5 + 80 с сохранением относительной силы по урону.
// Урон в конфигах масштабирован ×DAMAGE_SCALE, поэтому коэффициент делим на масштаб:
// отброс остаётся прежним и не растёт вместе с «большими цифрами».
export const KNOCKBACK_FORMULA = {
  perDamage: 13 / DAMAGE_SCALE,
  base: 200,
} as const;

export const WEAPONS: readonly WeaponConfig[] = [
  {
    id: 'bazooka',
    get name() {
      return META_WEAPONS.bazooka.name;
    },
    category: 'ballistic',
    affectedByWind: true,
    bounces: false,
    fuseTime: 0, // взрыв при контакте
    blastRadius: 72,
    damage: 45 * DAMAGE_SCALE,
    splashMaxDamage: 32 * DAMAGE_SCALE, // сплэш 576 → 144 в радиусе 72
    splashMinDamage: 8 * DAMAGE_SCALE,
    craterRadius: CRATER_CALIBER.standard,
    knockbackForce: 800, // ×2.5 к прежним 320
    projectilesCount: 1,
    turnDelay: 0, // доступна с первого хода
    ammo: -1, // бесконечный запас
  },
  {
    id: 'shotgun',
    get name() {
      return META_WEAPONS.shotgun.name;
    },
    category: 'hitscan',
    affectedByWind: false,
    bounces: false,
    fuseTime: 0, // попадание мгновенное
    blastRadius: 26, // малый радиус взрыва
    damage: 16 * DAMAGE_SCALE, // за один выстрел; projectilesCount: 2 даёт до 576 за ход
    splashMaxDamage: 12 * DAMAGE_SCALE,
    splashMinDamage: 4 * DAMAGE_SCALE,
    craterRadius: CRATER_CALIBER.mini, // небольшой кратер от каждого луча
    knockbackForce: 240, // ×3 к прежним 80
    projectilesCount: 2, // два выстрела за ход
    turnDelay: 0,
    ammo: 2, // 2 заряда на бой (ограниченный запас)
  },
  {
    id: 'grenade',
    get name() {
      return META_WEAPONS.grenade.name;
    },
    category: 'ricochet_timer',
    affectedByWind: false,
    bounces: true,
    fuseTime: 3, // таймер взрыва 1–5 сек
    blastRadius: 64,
    damage: 38 * DAMAGE_SCALE,
    splashMaxDamage: 28 * DAMAGE_SCALE,
    splashMinDamage: 8 * DAMAGE_SCALE,
    craterRadius: CRATER_CALIBER.standard,
    knockbackForce: 780, // ×3 к прежним 260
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
  craterRadius: number;
}

// 15 уникальных мета-пушек (порядок не важен, ключ — id из META_WEAPONS).
const EXTRA_WEAPON_SPECS: Readonly<Record<string, ExtraWeaponSpec>> = {
  airstrike: {
    category: 'airstrike',
    behavior: 'airstrike',
    affectedByWind: false,
    projectilesCount: 3,
    ammo: 2,
    craterRadius: CRATER_CALIBER.heavy,
  },
  mortar: {
    category: 'ballistic',
    behavior: 'mortar',
    affectedByWind: true,
    ammo: 3,
    craterRadius: CRATER_CALIBER.standard,
  },
  laser: {
    category: 'hitscan',
    behavior: 'laser',
    affectedByWind: false,
    ammo: 3,
    knockbackForce: 300, // ×2.5 к прежним 120
    craterRadius: CRATER_CALIBER.mini,
  },
  ice_shell: {
    category: 'ballistic',
    behavior: 'ice_shell',
    affectedByWind: true,
    ammo: 3,
    freezeTurns: 1,
    craterRadius: CRATER_CALIBER.standard,
  },
  frost_mine: {
    category: 'ricochet_timer',
    behavior: 'mine',
    affectedByWind: false,
    bounces: true,
    fuseTime: 2,
    ammo: 2,
    freezeTurns: 1,
    knockbackForce: 900, // ×3 к прежним 300 (мина — как граната)
    craterRadius: CRATER_CALIBER.heavy,
  },
  blizzard: {
    category: 'airstrike',
    behavior: 'blizzard',
    affectedByWind: false,
    projectilesCount: 3,
    ammo: 2,
    freezeTurns: 1,
    craterRadius: CRATER_CALIBER.heavy,
  },
  napalm: {
    category: 'ballistic',
    behavior: 'napalm',
    affectedByWind: true,
    ammo: 2,
    fireZoneTurns: 2,
    craterRadius: CRATER_CALIBER.standard,
  },
  firestorm: {
    category: 'airstrike',
    behavior: 'firestorm',
    affectedByWind: false,
    projectilesCount: 3,
    ammo: 2,
    fireZoneTurns: 2,
    craterRadius: CRATER_CALIBER.heavy,
  },
  meteor: {
    category: 'airstrike',
    behavior: 'meteor',
    affectedByWind: false,
    ammo: 1,
    knockbackForce: 1200, // ×2.5 к прежним 480
    craterRadius: CRATER_CALIBER.siege,
  },
  bunker_buster: {
    category: 'ballistic',
    behavior: 'bunker_buster',
    affectedByWind: true,
    ammo: 2,
    pierceTerrain: true,
    knockbackForce: 900, // ×2.4 к прежним 380
    craterRadius: CRATER_CALIBER.siege,
  },
  heavy_mine: {
    category: 'ricochet_timer',
    behavior: 'mine',
    affectedByWind: false,
    bounces: true,
    fuseTime: 2,
    ammo: 2,
    knockbackForce: 1260, // ×3 к прежним 420
    craterRadius: CRATER_CALIBER.heavy,
  },
  earthquake: {
    category: 'special_trajectory',
    behavior: 'earthquake',
    affectedByWind: false,
    ammo: 1,
    knockbackForce: 1150, // ×2.5 к прежним 460
    craterRadius: CRATER_CALIBER.siege,
  },
  rocket_salvo: {
    category: 'special_trajectory',
    behavior: 'rocket_salvo',
    affectedByWind: true,
    projectilesCount: 3,
    ammo: 2,
    craterRadius: CRATER_CALIBER.heavy,
  },
  homing_rocket: {
    category: 'special_trajectory',
    behavior: 'homing_rocket',
    affectedByWind: false,
    ammo: 3,
    homingStrength: 0.35,
    craterRadius: CRATER_CALIBER.standard,
  },
  barrage: {
    category: 'airstrike',
    behavior: 'barrage',
    affectedByWind: false,
    projectilesCount: 5,
    ammo: 1,
    craterRadius: CRATER_CALIBER.heavy,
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
    get name() {
      return meta.name;
    },
    category: spec.category,
    affectedByWind: spec.affectedByWind,
    bounces: spec.bounces ?? false,
    fuseTime: spec.fuseTime ?? 0,
    blastRadius,
    damage,
    splashMaxDamage: Math.max(1, Math.round(damage * 0.7)),
    splashMinDamage: Math.max(1, Math.round(damage * 0.18)),
    craterRadius: Math.max(1, Math.round(spec.craterRadius)),
    knockbackForce:
      spec.knockbackForce ??
      Math.round(damage * KNOCKBACK_FORMULA.perDamage + KNOCKBACK_FORMULA.base),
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
