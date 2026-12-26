// Unit-тесты чистой логики скинов танков (Спринт L1): открытие, выбор, покупка,
// дубликаты, индикатор нового скина и гарантированный golden на 5★.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../defaults.ts';
import { SKIN_IDS } from '../lootConfig.ts';
import {
  buySkin,
  canBuySkin,
  getSelectedSkinId,
  getSkinDuplicateCoins,
  getUnlockedSkins,
  hasUnseenSkins,
  isSkinUnlocked,
  selectSkin,
  unlockSkin,
} from './skins.ts';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

function freeze(value) {
  return deepFreeze(value);
}

test('getUnlockedSkins/isSkinUnlocked: канонический порядок, default всегда, 5★ добавляет golden', () => {
  const base = freeze(createDefaultProgress());
  assert.deepEqual(getUnlockedSkins(base, 'avanguard'), ['default']);
  assert.deepEqual(getUnlockedSkins(base, 'unknown'), ['default']);
  assert.equal(isSkinUnlocked(base, 'avanguard', 'default'), true);
  assert.equal(isSkinUnlocked(base, 'avanguard', 'camo'), false);
  assert.equal(isSkinUnlocked(base, 'unknown', 'default'), false);
  assert.equal(isSkinUnlocked(base, 'avanguard', 'unknown'), false);

  const messy = freeze({
    ...base,
    unlockedSkins: {
      ...base.unlockedSkins,
      avanguard: ['neon', 'default', 'bogus', 'camo', 'camo'],
    },
  });
  assert.deepEqual(getUnlockedSkins(messy, 'avanguard'), ['default', 'camo', 'neon']);

  const fiveStars = freeze({
    ...base,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, stars: 5 } },
  });
  assert.deepEqual(getUnlockedSkins(fiveStars, 'avanguard'), ['default', 'golden']);
  assert.equal(isSkinUnlocked(fiveStars, 'avanguard', 'golden'), true);
  assert.equal(isSkinUnlocked(fiveStars, 'avanguard', 'camo'), false);
});

test('getSelectedSkinId/selectSkin: только открытый скин, ошибки не меняют прогресс', () => {
  const base = freeze(createDefaultProgress());
  assert.equal(getSelectedSkinId(base, 'avanguard'), 'default');
  assert.equal(getSelectedSkinId(base, 'unknown'), 'default');

  const bad = selectSkin(base, 'avanguard', 'camo');
  assert.equal(bad.ok, false);
  assert.equal(bad.progress, base);

  const withCamo = freeze(unlockSkin(base, 'avanguard', 'camo').progress);
  const selected = selectSkin(withCamo, 'avanguard', 'camo');
  assert.equal(selected.ok, true);
  assert.equal(getSelectedSkinId(selected.progress, 'avanguard'), 'camo');
  assert.equal(withCamo.selectedSkins.avanguard, 'default', 'вход не мутирован');

  // Повторный выбор того же скина — ok без новой копии.
  const same = selectSkin(selected.progress, 'avanguard', 'camo');
  assert.equal(same.ok, true);
  assert.equal(same.progress, selected.progress);
  assert.equal(selectSkin(selected.progress, 'avanguard', 'neon').ok, false);
  assert.equal(selectSkin(withCamo, 'unknown', 'camo').ok, false);

  // Битое сохранение с выбранным закрытым скином откатывается к default.
  const corrupted = freeze({
    ...base,
    selectedSkins: { ...base.selectedSkins, avanguard: 'camo' },
  });
  assert.equal(getSelectedSkinId(corrupted, 'avanguard'), 'default');
});

test('unlockSkin: идемпотентно, валидирует id, фиксирует golden на 5★', () => {
  const base = freeze(createDefaultProgress());
  const once = unlockSkin(base, 'avanguard', 'neon');
  assert.equal(once.newlyUnlocked, true);
  assert.deepEqual(once.progress.unlockedSkins.avanguard, ['default', 'neon']);
  assert.equal(base.unlockedSkins.avanguard.includes('neon'), false);

  const again = unlockSkin(freeze(once.progress), 'avanguard', 'neon');
  assert.equal(again.newlyUnlocked, false);
  assert.equal(again.progress, once.progress);

  const ordered = unlockSkin(freeze(once.progress), 'avanguard', 'camo');
  assert.equal(ordered.newlyUnlocked, true);
  assert.deepEqual(ordered.progress.unlockedSkins.avanguard, ['default', 'camo', 'neon']);

  assert.equal(unlockSkin(base, 'avanguard', 'default').newlyUnlocked, false);
  assert.equal(unlockSkin(base, 'unknown', 'camo').progress, base);
  assert.equal(unlockSkin(base, 'avanguard', 'unknown').progress, base);

  // 5★-танк: golden выводится как открытый, но unlockSkin явно фиксирует его в сохранении.
  const fiveStars = freeze({
    ...base,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, stars: 5 } },
  });
  const golden = unlockSkin(fiveStars, 'avanguard', 'golden');
  assert.equal(golden.newlyUnlocked, true);
  assert.deepEqual(golden.progress.unlockedSkins.avanguard, ['default', 'golden']);
  assert.equal(unlockSkin(golden.progress, 'avanguard', 'golden').newlyUnlocked, false);

  assert.deepEqual([...SKIN_IDS], ['default', 'camo', 'neon', 'golden']);
});

test('hasUnseenSkins: открытый скин выше выбранного по редкости', () => {
  const base = freeze(createDefaultProgress());
  assert.equal(hasUnseenSkins(base, 'avanguard'), false);

  let p = freeze(unlockSkin(base, 'avanguard', 'camo').progress);
  assert.equal(hasUnseenSkins(p, 'avanguard'), true, 'camo (rare) выше default (common)');
  p = freeze(selectSkin(p, 'avanguard', 'camo').progress);
  assert.equal(hasUnseenSkins(p, 'avanguard'), false);

  p = freeze(unlockSkin(p, 'avanguard', 'neon').progress);
  assert.equal(hasUnseenSkins(p, 'avanguard'), true, 'neon (epic) выше camo (rare)');
  p = freeze(selectSkin(p, 'avanguard', 'neon').progress);
  assert.equal(hasUnseenSkins(p, 'avanguard'), false);

  // 5★: golden (legendary) виден как новый, пока не выбран.
  const fiveStars = freeze({
    ...base,
    tanks: { ...base.tanks, avanguard: { ...base.tanks.avanguard, stars: 5 } },
  });
  assert.equal(hasUnseenSkins(fiveStars, 'avanguard'), true);
  const goldenSelected = freeze(
    selectSkin(
      unlockSkin(fiveStars, 'avanguard', 'golden').progress,
      'avanguard',
      'golden',
    ).progress,
  );
  assert.equal(hasUnseenSkins(goldenSelected, 'avanguard'), false);
  assert.equal(hasUnseenSkins(base, 'unknown'), false);
});

test('canBuySkin/buySkin: цена в монетах/кристаллах, списание, открытие и выбор', () => {
  const base = freeze(createDefaultProgress());
  // default/золотой без цены не покупаются.
  assert.equal(canBuySkin(base, 'avanguard', 'default'), false);
  assert.equal(canBuySkin(base, 'avanguard', 'golden'), false);
  assert.equal(buySkin(base, 'avanguard', 'golden').ok, false);

  const poorCoins = freeze({ ...base, coins: 1199 });
  assert.equal(canBuySkin(poorCoins, 'avanguard', 'camo'), false);
  assert.equal(buySkin(poorCoins, 'avanguard', 'camo').ok, false);

  const richCoins = freeze({ ...base, coins: 1500 });
  assert.equal(canBuySkin(richCoins, 'avanguard', 'camo'), true);
  const boughtCamo = buySkin(richCoins, 'avanguard', 'camo');
  assert.equal(boughtCamo.ok, true);
  assert.equal(boughtCamo.progress.coins, 300);
  assert.equal(boughtCamo.progress.gems, 0);
  assert.deepEqual(boughtCamo.progress.unlockedSkins.avanguard, ['default', 'camo']);
  assert.equal(boughtCamo.progress.selectedSkins.avanguard, 'camo');
  assert.equal(hasUnseenSkins(boughtCamo.progress, 'avanguard'), false);
  assert.equal(canBuySkin(boughtCamo.progress, 'avanguard', 'camo'), false);
  assert.equal(buySkin(boughtCamo.progress, 'avanguard', 'camo').ok, false);
  assert.equal(richCoins.coins, 1500, 'вход не мутирован');

  const poorGems = freeze({ ...base, gems: 24 });
  assert.equal(canBuySkin(poorGems, 'avanguard', 'neon'), false);
  const richGems = freeze({ ...base, gems: 25, coins: 0 });
  const boughtNeon = buySkin(richGems, 'avanguard', 'neon');
  assert.equal(boughtNeon.ok, true);
  assert.equal(boughtNeon.progress.gems, 0);
  assert.deepEqual(boughtNeon.progress.unlockedSkins.avanguard, ['default', 'neon']);
  assert.equal(boughtNeon.progress.selectedSkins.avanguard, 'neon');

  // Закрытый танк, но существующий в progress.tanks — покупка скина доступна.
  assert.equal(canBuySkin(richCoins, 'cryo', 'camo'), true);
  assert.equal(canBuySkin(richCoins, 'unknown', 'camo'), false);
  assert.equal(canBuySkin(richCoins, 'avanguard', 'unknown'), false);

  assert.equal(getSkinDuplicateCoins('camo'), 300);
  assert.equal(getSkinDuplicateCoins('neon'), 800);
  assert.equal(getSkinDuplicateCoins('golden'), 1500);
  assert.equal(getSkinDuplicateCoins('unknown'), 0);
});
