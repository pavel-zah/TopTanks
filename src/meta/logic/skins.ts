// Чистая логика скинов танков (Спринт L1): открытие, выбор, покупка,
// индикатор нового скина и гарантированный 'golden' на 5★.
// Без Phaser/DOM; вход не мутируется.

import {
  SKIN_DUPLICATE_COINS,
  SKIN_IDS,
  SKIN_RARITY,
  getSkinDef,
} from '../lootConfig.ts';
import { TANK_IDS } from '../types.ts';
import type { GameProgress, SkinId, SkinRarity } from '../types.ts';

const SKIN_RARITY_RANK: Readonly<Record<SkinRarity, number>> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
};

function isSkinId(value: string): value is SkinId {
  return (SKIN_IDS as readonly string[]).includes(value);
}

function isKnownTank(tankId: string): boolean {
  return (TANK_IDS as readonly string[]).includes(tankId);
}

function getTankStars(progress: GameProgress, tankId: string): number {
  const tank = Object.hasOwn(progress.tanks, tankId) ? progress.tanks[tankId] : undefined;
  if (!tank) return 1;
  const stars = Number.isFinite(tank.stars) ? Math.floor(tank.stars) : 1;
  return Math.min(5, Math.max(1, stars));
}

/** Канонический список открытых скинов танка (всегда с 'default'; 5★ добавляет 'golden'). */
export function getUnlockedSkins(progress: GameProgress, tankId: string): SkinId[] {
  if (!isKnownTank(tankId)) {
    return ['default'];
  }
  const unlocked = new Set<SkinId>(['default']);
  const stored = progress.unlockedSkins?.[tankId];
  if (Array.isArray(stored)) {
    for (const skinId of stored) {
      if (typeof skinId === 'string' && isSkinId(skinId)) {
        unlocked.add(skinId);
      }
    }
  }
  if (getTankStars(progress, tankId) >= 5) {
    unlocked.add('golden');
  }
  return SKIN_IDS.filter((skinId) => unlocked.has(skinId));
}

/** Открыт ли скин у танка (неизвестные tankId/skinId → false). */
export function isSkinUnlocked(progress: GameProgress, tankId: string, skinId: string): boolean {
  if (!isKnownTank(tankId) || !isSkinId(skinId)) {
    return false;
  }
  return getUnlockedSkins(progress, tankId).includes(skinId);
}

/** Выбранный скин танка; если он не открыт/невалиден — 'default'. */
export function getSelectedSkinId(progress: GameProgress, tankId: string): SkinId {
  if (!isKnownTank(tankId)) {
    return 'default';
  }
  const selected = progress.selectedSkins?.[tankId];
  if (typeof selected === 'string' && isSkinId(selected) && isSkinUnlocked(progress, tankId, selected)) {
    return selected;
  }
  return 'default';
}

/**
 * Есть ли у танка открытый скин (не 'default') с редкостью выше выбранного —
 * индикатор «новый скин» без дополнительного поля в сохранении.
 */
export function hasUnseenSkins(progress: GameProgress, tankId: string): boolean {
  if (!isKnownTank(tankId)) {
    return false;
  }
  const selected = getSelectedSkinId(progress, tankId);
  const selectedRank = SKIN_RARITY_RANK[SKIN_RARITY[selected]] ?? 0;
  for (const skinId of getUnlockedSkins(progress, tankId)) {
    if (skinId === 'default') continue;
    if ((SKIN_RARITY_RANK[SKIN_RARITY[skinId]] ?? 0) > selectedRank) {
      return true;
    }
  }
  return false;
}

/**
 * Открывает скин танку (идемпотентно, канонический порядок).
 * Невалидные tankId/skinId и уже открытый скин → newlyUnlocked: false без изменений.
 */
export function unlockSkin(
  progress: GameProgress,
  tankId: string,
  skinId: string,
): { progress: GameProgress; newlyUnlocked: boolean } {
  if (!isKnownTank(tankId) || !isSkinId(skinId)) {
    return { progress, newlyUnlocked: false };
  }
  const stored = progress.unlockedSkins?.[tankId];
  const storedList = Array.isArray(stored) ? stored : [];
  // 'default' открыт всегда; для остальных смотрим именно сохранённый список,
  // чтобы 5★-танку можно было явно зафиксировать 'golden' в unlockedSkins.
  if (skinId === 'default' || storedList.includes(skinId)) {
    return { progress, newlyUnlocked: false };
  }
  const current = getUnlockedSkins(progress, tankId);
  const nextList = SKIN_IDS.filter((id) => id === skinId || current.includes(id));
  return {
    progress: {
      ...progress,
      unlockedSkins: {
        ...progress.unlockedSkins,
        [tankId]: nextList,
      },
    },
    newlyUnlocked: true,
  };
}

/** Выбирает только открытый скин; повторный выбор того же скина — ok без новой копии. */
export function selectSkin(
  progress: GameProgress,
  tankId: string,
  skinId: string,
): { progress: GameProgress; ok: boolean } {
  if (!isSkinUnlocked(progress, tankId, skinId)) {
    return { progress, ok: false };
  }
  if (getSelectedSkinId(progress, tankId) === skinId) {
    return { progress, ok: true };
  }
  return {
    progress: {
      ...progress,
      selectedSkins: {
        ...progress.selectedSkins,
        [tankId]: skinId as SkinId,
      },
    },
    ok: true,
  };
}

/** Можно ли купить скин: существует, не открыт, есть цена и хватает валюты, танк есть в прогрессе. */
export function canBuySkin(progress: GameProgress, tankId: string, skinId: string): boolean {
  if (!isKnownTank(tankId) || !isSkinId(skinId)) {
    return false;
  }
  if (!Object.hasOwn(progress.tanks, tankId)) {
    return false;
  }
  const def = getSkinDef(skinId);
  if (!def || isSkinUnlocked(progress, tankId, skinId)) {
    return false;
  }
  if (def.priceCoins === undefined && def.priceGems === undefined) {
    return false;
  }
  if (def.priceCoins !== undefined && progress.coins < def.priceCoins) {
    return false;
  }
  if (def.priceGems !== undefined && progress.gems < def.priceGems) {
    return false;
  }
  return true;
}

/** Покупка скина: списывает цену, открывает и сразу выбирает его. */
export function buySkin(
  progress: GameProgress,
  tankId: string,
  skinId: string,
): { progress: GameProgress; ok: boolean } {
  if (!canBuySkin(progress, tankId, skinId)) {
    return { progress, ok: false };
  }
  const def = getSkinDef(skinId);
  if (!def) {
    return { progress, ok: false };
  }
  const paid: GameProgress = {
    ...progress,
    coins: def.priceCoins !== undefined ? progress.coins - def.priceCoins : progress.coins,
    gems: def.priceGems !== undefined ? progress.gems - def.priceGems : progress.gems,
  };
  const unlocked = unlockSkin(paid, tankId, skinId);
  const selected = selectSkin(unlocked.progress, tankId, skinId);
  return { progress: selected.progress, ok: true };
}

/** Монеты за дубликат скина по его редкости (для тестов/UI). */
export function getSkinDuplicateCoins(skinId: string): number {
  const def = getSkinDef(skinId);
  return def ? SKIN_DUPLICATE_COINS[def.rarity] : 0;
}
