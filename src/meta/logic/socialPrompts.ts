// Чистые условия показа социальных фич ВК: предложение избранного после 3-й победы,
// interstitial между уровнями (никогда после первого боя новичка) и шеринг нового лута.
// Без DOM/Phaser-зависимостей — модуль работает в node --test.

import type { GameProgress, LootCard } from '../types.ts';

/** Сколько побед нужно, чтобы один раз предложить добавить игру в избранное. */
export const FAVORITE_PROMPT_WINS = 3;
/** Минимум побед (включая туториальную), после которого можно показывать interstitial. */
export const INTERSTITIAL_MIN_WINS = 2;

/** Предложить избранное после 3-й победы, если ещё не предлагали. */
export function shouldOfferFavorite(progress: GameProgress): boolean {
  if (progress.favoritePrompted) {
    return false;
  }
  const wins = progress.meta?.lifetimeStats?.wins;
  return typeof wins === 'number' && Number.isFinite(wins) && wins >= FAVORITE_PROMPT_WINS;
}

/**
 * Показывать interstitial при переходе к следующему уровню:
 * только после завершённого туториала и минимум 2 побед (никогда после первого боя новичка).
 */
export function shouldShowInterstitial(progress: GameProgress): boolean {
  if (!progress.tutorialCompleted) {
    return false;
  }
  const wins = progress.meta?.lifetimeStats?.wins;
  return typeof wins === 'number' && Number.isFinite(wins) && wins >= INTERSTITIAL_MIN_WINS;
}

/** Есть ли в наградах новый танк или новый скин — повод показать «ПОДЕЛИТЬСЯ». */
export function hasShareableLoot(loot: readonly LootCard[]): boolean {
  return loot.some(
    (card) =>
      card.kind === 'unlock_unit' || (card.kind === 'skin' && card.duplicate !== true),
  );
}
