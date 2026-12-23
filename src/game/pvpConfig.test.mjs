// Тесты конфигурации локального PvP (Спринт P1): значения по умолчанию,
// нормализация, серия Bo1/Bo3/Bo5 и подсчёт активных модификаторов.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TANK } from './constants.ts';
import {
  PVP_CRATE_FILTER_KEYS,
  PVP_DEFAULT_MODIFIERS,
  PVP_EXCLUSIVE_MODIFIER_PAIRS,
  PVP_MODIFIER_KEYS,
  PVP_TANK_IDS,
  PVP_TERRAIN_PRESETS,
  PVP_TUNING,
  clonePvpConfig,
  countActivePvpModifiers,
  createDefaultPvpConfig,
  getPvpSeriesWinner,
  getPvpWinsNeeded,
  hasAnyPvpCrateDrop,
  hasAnyPvpCrateKind,
  isPvpSeriesComplete,
  normalizePvpConfig,
  normalizePvpModifiers,
  resolvePvpMaxHp,
  setPvpModifier,
} from './pvpConfig.ts';

function modifiersWith(overrides = {}) {
  return { ...createDefaultPvpConfig().modifiers, ...overrides };
}

test('createDefaultPvpConfig: корректные значения по умолчанию', () => {
  const config = createDefaultPvpConfig();
  assert.equal(config.mode, 'local_pvp');
  assert.equal(config.player1UnitId, 'avanguard');
  assert.equal(config.player2UnitId, 'inferno');
  assert.equal(config.bestOf, 1);
  assert.equal(config.turnTimerSec, 0);
  assert.equal(config.fairPlayStats, true);
  assert.deepEqual(config.modifiers, {
    double_hp: false,
    stormWind: false,
    fastSuddenDeath: false,
    superKnockback: false,
    oneHpMode: false,
    crateRain: false,
  });
  assert.deepEqual(config.crateFilter, {
    medkit: true,
    weapon: true,
    utility: true,
    mimicTrap: false,
  });
  assert.deepEqual(config.seriesScore, { p1: 0, p2: 0 });
});

test('PvP-модификаторы: double_hp вместо lowGravity, без lowGravityScale', () => {
  assert.deepEqual([...PVP_MODIFIER_KEYS], [
    'double_hp',
    'stormWind',
    'fastSuddenDeath',
    'superKnockback',
    'oneHpMode',
    'crateRain',
  ]);
  assert.equal('lowGravity' in PVP_DEFAULT_MODIFIERS, false);
  assert.equal('lowGravityScale' in PVP_TUNING, false);
  assert.equal(PVP_TUNING.doubleHpMultiplier, 2);
  assert.deepEqual(
    PVP_EXCLUSIVE_MODIFIER_PAIRS.map((pair) => [...pair].sort()),
    [['double_hp', 'oneHpMode']],
  );
});

test('createDefaultPvpConfig: все 5 танков доступны, одинаковые танки допустимы при явном выборе', () => {
  assert.equal(PVP_TANK_IDS.length, 5);
  const mirror = createDefaultPvpConfig({ player1UnitId: 'titan', player2UnitId: 'titan' });
  assert.equal(mirror.player1UnitId, 'titan');
  assert.equal(mirror.player2UnitId, 'titan');
});

test('createDefaultPvpConfig: неизвестные значения откатываются к безопасным', () => {
  const config = createDefaultPvpConfig({
    player1UnitId: 'unknown',
    player2UnitId: 'unknown',
    terrainPreset: 'lava',
    bestOf: 2,
    turnTimerSec: 99,
  });
  assert.equal(config.player1UnitId, 'avanguard');
  assert.equal(config.player2UnitId, 'inferno');
  assert.equal(config.terrainPreset, 'hills');
  assert.equal(config.bestOf, 1);
  assert.equal(config.turnTimerSec, 0);
});

test('normalizePvpConfig: сохраняет валидные поля, чистит мусор и старый lowGravity', () => {
  const normalized = normalizePvpConfig({
    player1UnitId: 'cryo',
    player2UnitId: 'groza',
    biomeId: 'lunar_base',
    terrainPreset: 'caverns',
    bestOf: 5,
    turnTimerSec: 20,
    fairPlayStats: false,
    modifiers: {
      double_hp: true,
      stormWind: true,
      fastSuddenDeath: false,
      superKnockback: true,
      oneHpMode: false,
      crateRain: true,
      lowGravity: true,
      legacyFlag: true,
    },
    crateFilter: { medkit: false, weapon: true, utility: false, mimicTrap: true },
    seriesScore: { p1: 2, p2: 1 },
  });
  assert.equal(normalized.player1UnitId, 'cryo');
  assert.equal(normalized.player2UnitId, 'groza');
  assert.equal(normalized.biomeId, 'lunar_base');
  assert.equal(normalized.terrainPreset, 'caverns');
  assert.equal(normalized.bestOf, 5);
  assert.equal(normalized.turnTimerSec, 20);
  assert.equal(normalized.fairPlayStats, false);
  assert.deepEqual(normalized.modifiers, {
    double_hp: true,
    stormWind: true,
    fastSuddenDeath: false,
    superKnockback: true,
    oneHpMode: false,
    crateRain: true,
  });
  assert.equal('lowGravity' in normalized.modifiers, false);
  assert.equal('legacyFlag' in normalized.modifiers, false);
  assert.deepEqual(normalized.crateFilter, {
    medkit: false,
    weapon: true,
    utility: false,
    mimicTrap: true,
  });
  assert.deepEqual(normalized.seriesScore, { p1: 2, p2: 1 });
});

test('normalizePvpModifiers: читает только strict true, отбрасывает неизвестные ключи', () => {
  const normalized = normalizePvpModifiers({
    double_hp: 'yes',
    stormWind: 1,
    fastSuddenDeath: true,
    superKnockback: null,
    oneHpMode: false,
    crateRain: undefined,
    lowGravity: true,
  });
  assert.deepEqual(normalized, {
    double_hp: false,
    stormWind: false,
    fastSuddenDeath: true,
    superKnockback: false,
    oneHpMode: false,
    crateRain: false,
  });
  assert.deepEqual(normalizePvpModifiers(null), { ...PVP_DEFAULT_MODIFIERS });
  assert.deepEqual(normalizePvpModifiers(undefined), { ...PVP_DEFAULT_MODIFIERS });
  assert.deepEqual(normalizePvpModifiers({}), { ...PVP_DEFAULT_MODIFIERS });
});

test('double_hp ↔ oneHpMode: конфликт разрешается в пользу oneHpMode', () => {
  const raw = modifiersWith({ double_hp: true, oneHpMode: true });
  assert.deepEqual(normalizePvpModifiers(raw), {
    ...raw,
    double_hp: false,
    oneHpMode: true,
  });

  const fromNormalize = normalizePvpConfig({ modifiers: raw });
  assert.equal(fromNormalize.modifiers.oneHpMode, true);
  assert.equal(fromNormalize.modifiers.double_hp, false);

  const fromDefault = createDefaultPvpConfig({ modifiers: raw });
  assert.equal(fromDefault.modifiers.oneHpMode, true);
  assert.equal(fromDefault.modifiers.double_hp, false);
});

test('setPvpModifier: включает флаг и выключает совместимую пару в обе стороны', () => {
  const modifiers = createDefaultPvpConfig().modifiers;

  setPvpModifier(modifiers, 'double_hp', true);
  assert.equal(modifiers.double_hp, true);
  assert.equal(modifiers.oneHpMode, false);

  setPvpModifier(modifiers, 'oneHpMode', true);
  assert.equal(modifiers.oneHpMode, true);
  assert.equal(modifiers.double_hp, false);

  // Выключение не трогает парный флаг (он и так false), а повторное включение double_hp
  // сбрасывает oneHpMode.
  setPvpModifier(modifiers, 'double_hp', true);
  assert.equal(modifiers.double_hp, true);
  assert.equal(modifiers.oneHpMode, false);
  setPvpModifier(modifiers, 'double_hp', false);
  assert.equal(modifiers.double_hp, false);
  assert.equal(modifiers.oneHpMode, false);

  setPvpModifier(modifiers, 'stormWind', true);
  setPvpModifier(modifiers, 'oneHpMode', true);
  assert.equal(modifiers.stormWind, true, 'непарные флаги не сбрасываются');
  assert.equal(modifiers.oneHpMode, true);
  setPvpModifier(modifiers, 'oneHpMode', false);
  assert.equal(modifiers.double_hp, false, 'выключение oneHpMode не включает double_hp');
  assert.equal(modifiers.oneHpMode, false);

  // Неизвестный ключ не роняет и не меняет объект.
  const before = { ...modifiers };
  setPvpModifier(modifiers, 'lowGravity', true);
  assert.deepEqual(modifiers, before);
});

test('resolvePvpMaxHp: база, ×2 для double_hp, 1 для oneHpMode, приоритет oneHpMode', () => {
  const base = TANK.maxHp;
  assert.equal(resolvePvpMaxHp(base, modifiersWith()), base);
  assert.equal(
    resolvePvpMaxHp(base, modifiersWith({ double_hp: true })),
    base * PVP_TUNING.doubleHpMultiplier,
  );
  assert.equal(resolvePvpMaxHp(base, modifiersWith({ oneHpMode: true })), PVP_TUNING.oneHp);
  assert.equal(
    resolvePvpMaxHp(base, modifiersWith({ double_hp: true, oneHpMode: true })),
    PVP_TUNING.oneHp,
    'приоритет oneHpMode защищает даже от ненормализованного конфликта',
  );
  assert.equal(resolvePvpMaxHp(0, modifiersWith()), 1);
  assert.equal(resolvePvpMaxHp(-50, modifiersWith()), 1);
  assert.equal(resolvePvpMaxHp(100.4, modifiersWith({ double_hp: true })), 201);
  assert.equal(resolvePvpMaxHp(100.5, modifiersWith()), 101);
  assert.equal(resolvePvpMaxHp(Number.NaN, modifiersWith()), 1);
});

test('clonePvpConfig: глубокая копия без общих ссылок', () => {
  const source = createDefaultPvpConfig({ modifiers: { double_hp: true } });
  const copy = clonePvpConfig(source);
  assert.deepEqual(copy, source);
  copy.modifiers.double_hp = false;
  copy.crateFilter.mimicTrap = true;
  copy.seriesScore.p1 = 2;
  assert.equal(source.modifiers.double_hp, true);
  assert.equal(source.crateFilter.mimicTrap, false);
  assert.equal(source.seriesScore.p1, 0);
});

test('серия: Bo1/Bo3/Bo5 — нужное число побед и победитель', () => {
  assert.equal(getPvpWinsNeeded(1), 1);
  assert.equal(getPvpWinsNeeded(3), 2);
  assert.equal(getPvpWinsNeeded(5), 3);

  assert.equal(isPvpSeriesComplete(1, { p1: 1, p2: 0 }), true);
  assert.equal(isPvpSeriesComplete(3, { p1: 1, p2: 0 }), false);
  assert.equal(isPvpSeriesComplete(3, { p1: 2, p2: 1 }), true);
  assert.equal(isPvpSeriesComplete(5, { p1: 2, p2: 2 }), false);
  assert.equal(isPvpSeriesComplete(5, { p1: 0, p2: 3 }), true);

  assert.equal(getPvpSeriesWinner(1, { p1: 0, p2: 1 }), 2);
  assert.equal(getPvpSeriesWinner(3, { p1: 1, p2: 0 }), null);
  assert.equal(getPvpSeriesWinner(3, { p1: 2, p2: 0 }), 1);
  assert.equal(getPvpSeriesWinner(5, { p1: 2, p2: 3 }), 2);
});

test('countActivePvpModifiers: максимум 5 из-за взаимоисключения double_hp/oneHpMode', () => {
  const config = createDefaultPvpConfig();
  assert.equal(countActivePvpModifiers(config.modifiers), 0);

  const maxValid = createDefaultPvpConfig({
    modifiers: {
      double_hp: true,
      stormWind: true,
      fastSuddenDeath: true,
      superKnockback: true,
      oneHpMode: false,
      crateRain: true,
    },
  });
  assert.equal(countActivePvpModifiers(maxValid.modifiers), 5);

  const allFiveWithOneHp = createDefaultPvpConfig({
    modifiers: {
      double_hp: false,
      stormWind: true,
      fastSuddenDeath: true,
      superKnockback: true,
      oneHpMode: true,
      crateRain: true,
    },
  });
  assert.equal(countActivePvpModifiers(allFiveWithOneHp.modifiers), 5);

  // Сырой конфликтный объект: считаем как нормализованный (oneHpMode побеждает, double_hp не считается).
  const rawConflict = {
    double_hp: true,
    stormWind: true,
    fastSuddenDeath: true,
    superKnockback: true,
    oneHpMode: true,
    crateRain: true,
  };
  assert.equal(countActivePvpModifiers(rawConflict), 5);
  assert.equal(
    countActivePvpModifiers({ ...modifiersWith(), double_hp: true, oneHpMode: true }),
    1,
  );
});

test('хелперы фильтра коробок: все выключены — дропа нет', () => {
  assert.equal(PVP_CRATE_FILTER_KEYS.length, 4);
  const allOff = { medkit: false, weapon: false, utility: false, mimicTrap: false };
  assert.equal(hasAnyPvpCrateKind(allOff), false);
  assert.equal(hasAnyPvpCrateDrop(allOff), false);
  assert.equal(hasAnyPvpCrateDrop({ ...allOff, mimicTrap: true }), true);
  assert.equal(hasAnyPvpCrateDrop({ ...allOff, medkit: true }), true);
});

test('список пресетов ландшафта содержит 4 пресета из ТЗ', () => {
  assert.deepEqual(
    PVP_TERRAIN_PRESETS.map((preset) => preset.id),
    ['hills', 'canyon', 'platforms', 'caverns'],
  );
});
