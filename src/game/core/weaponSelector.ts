// Чистая логика карточек выбора оружия: звёзды прокачки и бейджи боезапаса.
// Без Phaser/DOM — проверяется через `node --test` (weaponSelector.test.mjs).

import type { WeaponConfig } from '../configs/types.ts';
import { tr } from '../../i18n.ts';

/** Максимум звёзд прокачки оружия (уровень 0..5). */
export const WEAPON_STAR_COUNT = 5;

/** Уровень прокачки в диапазоне 0..5 (нечисловые значения → 0). */
export function clampWeaponLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.min(WEAPON_STAR_COUNT, Math.max(0, Math.floor(level)));
}

/** 5 состояний звёзд: true — уровень прокачан (подсвечен), false — тёмная звезда. */
export function getWeaponStarStates(level: number): boolean[] {
  const lit = clampWeaponLevel(level);
  return Array.from({ length: WEAPON_STAR_COUNT }, (_, index) => index < lit);
}

/** Короткий профиль оружия для подписи боезапаса (ammo: -1 — бесконечный). */
export type WeaponAmmoLike = Pick<WeaponConfig, 'ammo' | 'turnDelay'>;

/** Состояние бейджа боезапаса в карточке панели выбора оружия. */
export interface WeaponAmmoBadge {
  text: string;
  locked: boolean;
  infinite: boolean;
  empty: boolean;
}

/** Подпись бейджа: «Ход N» для закрытого по Turn Delay, «∞» для бесконечного, иначе остаток. */
export function getWeaponAmmoBadge(
  weapon: WeaponAmmoLike,
  remaining: number,
  unlocked: boolean,
): WeaponAmmoBadge {
  if (!unlocked) {
    return {
      text: tr(`Ход ${weapon.turnDelay}`, `Turn ${weapon.turnDelay}`),
      locked: true,
      infinite: false,
      empty: true,
    };
  }
  if (weapon.ammo === -1) {
    return { text: '∞', locked: false, infinite: true, empty: false };
  }
  const safeRemaining = Number.isFinite(remaining)
    ? Math.max(0, Math.floor(remaining))
    : 0;
  return {
    text: `${safeRemaining}`,
    locked: false,
    infinite: false,
    empty: safeRemaining <= 0,
  };
}

/** Короткая подпись на компактном бейдже кнопки выбора оружия. */
export function getWeaponToggleAmmoText(
  weapon: WeaponAmmoLike,
  remaining: number,
  unlocked: boolean,
): string {
  if (!unlocked) return '—';
  return getWeaponAmmoBadge(weapon, remaining, true).text;
}
