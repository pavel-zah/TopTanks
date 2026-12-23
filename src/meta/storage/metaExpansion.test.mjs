// Тесты S0: расширение сохранения (MetaExpansionData, аватары, ник),
// миграция старых сейвов, валидация id и выдача аватаров из лута.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STORAGE_LIMIT_BYTES,
  normalizeProgress,
  parseProgress,
  serializeProgress,
  utf8ByteLength,
} from './serialization.ts';
import {
  ACHIEVEMENT_TIER_IDS,
  AVATAR_IDS,
  BOOSTER_IDS,
  CAPTAIN_IDS,
  DEFAULT_AVATAR_ID,
  DEFAULT_PLAYER_NAME,
  SKILL_IDS,
} from '../types.ts';
import { createDefaultProgress } from '../defaults.ts';
import { applyChestLoot } from '../logic/rewards.ts';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

test('старый сейв без новых полей мигрирует в дефолты мета-расширения', () => {
  const legacy = createDefaultProgress();
  delete legacy.playerName;
  delete legacy.selectedAvatarId;
  delete legacy.unlockedAvatars;
  delete legacy.meta;

  const restored = parseProgress(JSON.stringify(legacy));
  assert.deepEqual(restored, createDefaultProgress());
  assert.equal(restored.playerName, DEFAULT_PLAYER_NAME);
  assert.equal(restored.selectedAvatarId, DEFAULT_AVATAR_ID);
  assert.deepEqual(restored.unlockedAvatars, [DEFAULT_AVATAR_ID]);
  assert.equal(restored.meta.dailyDate, '');
  assert.deepEqual(restored.meta.dailyMissions, []);
  assert.equal(restored.meta.loginStreakDay, 1);
  assert.equal(restored.meta.activeCaptainId, null);
  assert.equal(restored.meta.leagueIndex, 0);
  assert.equal(restored.meta.lifetimeStats.wins, 0);
});

test('normalizeProgress: ник, аватары и meta-поля чистятся и клампятся', () => {
  const normalized = normalizeProgress({
    playerName: '   ',
    unlockedAvatars: ['ace', 'unknown', 'recruit', 'ace', 42],
    selectedAvatarId: 'ace',
    meta: {
      dailyDate: 'bad-date',
      dailyMissions: [
        { id: 'play2', progress: 99, target: 2, claimed: true },
        { id: 'unknown', progress: 1, target: 1 },
        { id: 'play2', progress: 1, target: 1 },
        { id: 'fuel300', progress: -5, target: 300 },
        { id: 'win2', progress: 1, target: 2 },
        { id: 'chests2', progress: 0, target: 2 },
      ],
      dailyRerollUsed: 1,
      dailyBonusChestClaimed: 'yes',
      loginStreakDay: 99,
      lastLoginClaimDate: '2026-13',
      boostersInventory: {
        armor_plate: 2,
        repair_kit: -1,
        bogus: 5,
        double_tank: 99999,
      },
      equippedBoosters: [
        'armor_plate',
        'bogus',
        'armor_plate',
        'double_tank',
        'laser_ballistics',
        'super_charge',
        'repair_kit',
      ],
      skills: { engineer: 3, lucky: 99, plus: 5 },
      unlockedCaptains: ['storm', 'bogus', 'storm'],
      activeCaptainId: 'storm',
      trophies: -5,
      leagueIndex: 9,
      lifetimeStats: { wins: 3, acidKills: -1, barrelsDestroyed: 2.9 },
      achievementTiers: { first_blood: 3, magnate: 9, bogus: 2 },
    },
  });

  assert.equal(normalized.playerName, DEFAULT_PLAYER_NAME);
  assert.deepEqual(normalized.unlockedAvatars, ['recruit', 'ace']);
  assert.equal(normalized.selectedAvatarId, 'ace');

  const { meta } = normalized;
  assert.equal(meta.dailyDate, '');
  assert.deepEqual(meta.dailyMissions, [
    { id: 'play2', progress: 2, target: 2, claimed: true },
    { id: 'fuel300', progress: 0, target: 300, claimed: false },
    { id: 'win2', progress: 1, target: 2, claimed: false },
  ]);
  assert.equal(meta.dailyRerollUsed, false);
  assert.equal(meta.dailyBonusChestClaimed, false);
  assert.equal(meta.loginStreakDay, 7);
  assert.equal(meta.lastLoginClaimDate, '');
  assert.deepEqual(meta.boostersInventory, { armor_plate: 2, double_tank: 9999 });
  assert.deepEqual(meta.equippedBoosters, [
    'armor_plate',
    'double_tank',
    'laser_ballistics',
  ]);
  assert.deepEqual(meta.skills, { engineer: 3, lucky: 5 });
  assert.deepEqual(meta.unlockedCaptains, ['storm']);
  assert.equal(meta.activeCaptainId, 'storm');
  assert.equal(meta.trophies, 0);
  assert.equal(meta.leagueIndex, 5);
  assert.equal(meta.lifetimeStats.wins, 3);
  assert.equal(meta.lifetimeStats.acidKills, 0);
  assert.equal(meta.lifetimeStats.barrelsDestroyed, 2);
  assert.equal(meta.lifetimeStats.directHits, 0);
  assert.deepEqual(meta.achievementTiers, { first_blood: 3, magnate: 3 });
});

test('normalizeProgress: выбранный аватар обязан быть открыт, ник обрезается', () => {
  const fallback = normalizeProgress({
    selectedAvatarId: 'ace',
    unlockedAvatars: ['recruit'],
    playerName: 'А'.repeat(40),
  });
  assert.equal(fallback.selectedAvatarId, DEFAULT_AVATAR_ID);
  assert.deepEqual(fallback.unlockedAvatars, [DEFAULT_AVATAR_ID]);
  assert.equal(Array.from(fallback.playerName).length, 24);

  for (const id of AVATAR_IDS) {
    const unlocked = normalizeProgress({
      unlockedAvatars: [id],
      selectedAvatarId: id,
    });
    assert.ok(unlocked.unlockedAvatars.includes('recruit'));
    assert.ok(unlocked.unlockedAvatars.includes(id));
    assert.equal(unlocked.selectedAvatarId, id);
  }
});

test('нормализация сохраняет валидные id всех новых справочников', () => {
  const progress = createDefaultProgress();
  progress.unlockedAvatars = [...AVATAR_IDS];
  progress.selectedAvatarId = 'ace';
  progress.meta.boostersInventory = Object.fromEntries(BOOSTER_IDS.map((id) => [id, 1]));
  progress.meta.equippedBoosters = [...BOOSTER_IDS].slice(0, 3);
  progress.meta.skills = Object.fromEntries(SKILL_IDS.map((id) => [id, 5]));
  progress.meta.unlockedCaptains = [...CAPTAIN_IDS];
  progress.meta.activeCaptainId = 'titan';
  progress.meta.achievementTiers = Object.fromEntries(
    ACHIEVEMENT_TIER_IDS.map((id) => [id, 3]),
  );
  progress.meta.leagueIndex = 5;

  const roundTrip = parseProgress(serializeProgress(progress, 42));
  assert.deepEqual(roundTrip, progress);
  assert.ok(utf8ByteLength(serializeProgress(progress, 42)) < STORAGE_LIMIT_BYTES);
});

test('tutorialCompleted: новый прогресс false, старый сейв без поля — true, явный false сохраняется', () => {
  assert.equal(createDefaultProgress().tutorialCompleted, false);

  // Старое сохранение без поля туториала: игрок уже играл → туториал не показываем.
  const oldSave = createDefaultProgress();
  delete oldSave.tutorialCompleted;
  oldSave.coins = 123;
  const migrated = parseProgress(JSON.stringify(oldSave));
  assert.equal(migrated.tutorialCompleted, true);
  assert.equal(migrated.coins, 123);

  // Явный false (новый игрок / после resetProgress) переживает нормализацию и сериализацию.
  const fresh = createDefaultProgress();
  fresh.tutorialCompleted = false;
  assert.equal(normalizeProgress(fresh).tutorialCompleted, false);
  assert.equal(parseProgress(serializeProgress(fresh, 1)).tutorialCompleted, false);

  // Явный true и битое значение поля.
  assert.equal(normalizeProgress({ ...fresh, tutorialCompleted: true }).tutorialCompleted, true);
  assert.equal(normalizeProgress({ ...fresh, tutorialCompleted: 'no' }).tutorialCompleted, true);
  // Не-объект → дефолтный новый прогресс (туториал не пройден).
  assert.equal(normalizeProgress(null).tutorialCompleted, false);
});

test('promoSeen: новый прогресс false, старый сейв без поля — true, явный false сохраняется', () => {
  assert.equal(createDefaultProgress().promoSeen, false);

  // Старое сохранение без promoSeen: промо после обновления не показываем.
  const oldSave = createDefaultProgress();
  delete oldSave.promoSeen;
  oldSave.coins = 77;
  const migrated = parseProgress(JSON.stringify(oldSave));
  assert.equal(migrated.promoSeen, true);
  assert.equal(migrated.coins, 77);

  // Новый игрок: promoSeen=false переживает нормализацию и сериализацию.
  const fresh = createDefaultProgress();
  assert.equal(normalizeProgress(fresh).promoSeen, false);
  assert.equal(parseProgress(serializeProgress(fresh, 1)).promoSeen, false);

  assert.equal(normalizeProgress({ ...fresh, promoSeen: true }).promoSeen, true);
  assert.equal(normalizeProgress({ ...fresh, promoSeen: 'no' }).promoSeen, true);
  assert.equal(normalizeProgress(null).promoSeen, false);
});

test('applyChestLoot: карточка avatar открывает аватар один раз и не портит валюты', () => {
  const base = deepFreeze(createDefaultProgress());
  const once = applyChestLoot(base, [
    { kind: 'coins', amount: 50 },
    { kind: 'avatar', avatarId: 'gunner' },
  ]);
  assert.equal(once.coins, 50);
  assert.deepEqual(once.unlockedAvatars, ['recruit', 'gunner']);
  assert.equal(base.unlockedAvatars.length, 1);

  const twice = applyChestLoot(once, [{ kind: 'avatar', avatarId: 'gunner' }]);
  assert.deepEqual(twice.unlockedAvatars, ['recruit', 'gunner']);

  const invalid = applyChestLoot(base, [{ kind: 'avatar', avatarId: 'unknown' }]);
  assert.deepEqual(invalid.unlockedAvatars, ['recruit']);

  const canonical = applyChestLoot(base, [{ kind: 'avatar', avatarId: 'ace' }]);
  assert.deepEqual(canonical.unlockedAvatars, ['recruit', 'ace']);
});
