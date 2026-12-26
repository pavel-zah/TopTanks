// Unit-тесты чистых условий социальных фич ВК (Шаг 4).
// Запуск: node --test src/meta/logic/socialPrompts.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import {
  FAVORITE_PROMPT_WINS,
  INTERSTITIAL_MIN_WINS,
  hasShareableLoot,
  shouldOfferFavorite,
  shouldShowInterstitial,
} from './socialPrompts.ts';

function withProgress(patch = {}) {
  const base = createDefaultProgress();
  const { wins, ...rest } = patch;
  return {
    ...base,
    ...rest,
    meta: {
      ...base.meta,
      lifetimeStats: {
        ...base.meta.lifetimeStats,
        ...(wins === undefined ? {} : { wins }),
      },
    },
  };
}

test('shouldOfferFavorite: false по умолчанию, true после 3-й победы, false после показа', () => {
  assert.equal(FAVORITE_PROMPT_WINS, 3);
  assert.equal(shouldOfferFavorite(withProgress()), false);
  assert.equal(shouldOfferFavorite(withProgress({ wins: 2 })), false);
  assert.equal(shouldOfferFavorite(withProgress({ wins: 3 })), true);
  assert.equal(shouldOfferFavorite(withProgress({ wins: 10 })), true);
  assert.equal(shouldOfferFavorite(withProgress({ wins: 3, favoritePrompted: true })), false);
});

test('shouldShowInterstitial: только после туториала и минимум 2 побед', () => {
  assert.equal(INTERSTITIAL_MIN_WINS, 2);
  assert.equal(shouldShowInterstitial(withProgress({ wins: 5, tutorialCompleted: false })), false);
  assert.equal(shouldShowInterstitial(withProgress({ wins: 1, tutorialCompleted: true })), false);
  assert.equal(shouldShowInterstitial(withProgress({ wins: 2, tutorialCompleted: false })), false);
  assert.equal(shouldShowInterstitial(withProgress({ wins: 2, tutorialCompleted: true })), true);
  assert.equal(shouldShowInterstitial(withProgress({ wins: 7, tutorialCompleted: true })), true);
});

test('hasShareableLoot: новый танк или новый скин, но не дубликат скина', () => {
  assert.equal(hasShareableLoot([]), false);
  assert.equal(hasShareableLoot([{ kind: 'coins', amount: 100 }]), false);
  assert.equal(hasShareableLoot([{ kind: 'parts', amount: 10 }]), false);
  assert.equal(
    hasShareableLoot([{ kind: 'tank_cards', tankId: 'avanguard', amount: 5 }]),
    false,
  );
  assert.equal(
    hasShareableLoot([{ kind: 'unlock_unit', tankId: 'groza' }]),
    true,
  );
  assert.equal(
    hasShareableLoot([{ kind: 'skin', tankId: 'avanguard', skinId: 'desert' }]),
    true,
  );
  assert.equal(
    hasShareableLoot([{ kind: 'skin', tankId: 'avanguard', skinId: 'desert', duplicate: false }]),
    true,
  );
  assert.equal(
    hasShareableLoot([{ kind: 'skin', tankId: 'avanguard', skinId: 'desert', duplicate: true }]),
    false,
  );
  assert.equal(
    hasShareableLoot([
      { kind: 'coins', amount: 50 },
      { kind: 'unlock_unit', tankId: 'groza' },
    ]),
    true,
  );
});
