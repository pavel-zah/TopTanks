// Чистая логика коллекционных аватаров: статус открытия, дроп из сундуков,
// разблокировка/выбор и компенсация за дубликат.
// Без Phaser/DOM; вход не мутируется, rng инъектируется для тестов.

import { AVATAR_DROP_CHANCE, DUPLICATE_AVATAR_COINS, getAvatarDef } from '../config/avatars.ts';
import { AVATAR_IDS } from '../types.ts';
import type { AvatarId, ChestKind, GameProgress, LootCard } from '../types.ts';
import type { Rng } from './rewards.ts';

/** Результат розыгрыша аватара из сундука. */
export interface AvatarDropResult {
  avatarId: AvatarId;
  card: LootCard;
}

function isAvatarId(value: string): value is AvatarId {
  return (AVATAR_IDS as readonly string[]).includes(value);
}

/** Значение rng в [0, 1); нечисловые/выходящие значения безопасно нормализуются. */
function toUnit(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(0.999999999, Math.max(0, value));
}

/** Открыт ли аватар в прогрессе (неизвестный id — всегда false). */
export function isAvatarUnlocked(progress: GameProgress, avatarId: string): boolean {
  return isAvatarId(avatarId) && progress.unlockedAvatars.includes(avatarId);
}

/** Ещё не открытые аватары в каноническом порядке AVATAR_IDS. */
export function getLockedAvatars(progress: GameProgress): AvatarId[] {
  return AVATAR_IDS.filter((id) => !isAvatarUnlocked(progress, id));
}

/**
 * Розыгрыш аватара из сундука: если все открыты — null; иначе с шансом
 * AVATAR_DROP_CHANCE[chestKind] выбирается случайный закрытый аватар.
 * Порядок вызовов rng: [шанс, если 0 < chance < 1], затем выбор из закрытых.
 * Детерминирован при переданном rng; вход не мутируется.
 */
export function rollAvatarDrop(
  progress: GameProgress,
  chestKind: ChestKind,
  rng: Rng = Math.random,
): AvatarDropResult | null {
  const locked = getLockedAvatars(progress);
  if (locked.length === 0) {
    return null;
  }
  const rawChance = AVATAR_DROP_CHANCE[chestKind];
  const chance = Number.isFinite(rawChance) ? Math.min(1, Math.max(0, rawChance)) : 0;
  if (chance <= 0) {
    return null;
  }
  if (chance < 1 && toUnit(rng()) >= chance) {
    return null;
  }
  const index = Math.min(locked.length - 1, Math.floor(toUnit(rng()) * locked.length));
  const avatarId = locked[index];
  return { avatarId, card: { kind: 'avatar', avatarId } };
}

/**
 * Открывает аватар: добавляет валидный id в unlockedAvatars в каноническом порядке
 * AVATAR_IDS. Неизвестный id игнорируется; повторный вызов идемпотентен.
 * Если коллекция не изменилась — возвращает исходный progress без копии.
 */
export function unlockAvatar(progress: GameProgress, avatarId: string): GameProgress {
  if (!isAvatarId(avatarId)) {
    return progress;
  }
  const current = progress.unlockedAvatars;
  const unlocked = new Set<string>(current);
  unlocked.add(avatarId);
  const next = AVATAR_IDS.filter((id) => unlocked.has(id));
  const unchanged =
    next.length === current.length && next.every((id, index) => current[index] === id);
  if (unchanged) {
    return progress;
  }
  return { ...progress, unlockedAvatars: next };
}

/**
 * Выбирает аватар из открытых. Для закрытого/неизвестного id возвращает
 * ok: false и тот же объект progress; для открытого — новый прогресс с выбранным id.
 */
export function selectAvatar(
  progress: GameProgress,
  avatarId: string,
): { progress: GameProgress; ok: boolean } {
  if (!isAvatarUnlocked(progress, avatarId)) {
    return { progress, ok: false };
  }
  return {
    progress: { ...progress, selectedAvatarId: avatarId },
    ok: true,
  };
}

/** Монеты за дубликат аватара по его редкости; для неизвестного id — 0. */
export function getAvatarCompensation(avatarId: string): number {
  const def = getAvatarDef(avatarId);
  return def ? DUPLICATE_AVATAR_COINS[def.rarity] : 0;
}
