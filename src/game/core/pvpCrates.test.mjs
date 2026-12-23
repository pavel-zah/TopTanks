// Unit-тесты чистой PvP-логики ящиков: фильтр дропа, мимики и «Ливень коробок».
// Запуск: node --test src/game/core/pvpCrates.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { CRATE } from '../constants.ts';
import { PVP_TUNING } from '../pvpConfig.ts';
import {
  CRATE_KINDS,
  getPvpCrateRainCount,
  pickPvpCrateSpawn,
} from './crates.ts';

function makeFilter(overrides = {}) {
  return {
    medkit: false,
    weapon: false,
    utility: false,
    mimicTrap: false,
    ...overrides,
  };
}

function sequenceRandom(...values) {
  let index = 0;
  return () => {
    const value = values[Math.min(index, values.length - 1)];
    index += 1;
    return value;
  };
}

test('pickPvpCrateSpawn: все флаги выключены → null при любом random', () => {
  const filter = makeFilter();
  const snapshot = { ...filter };
  for (const value of [0, 0.1, 0.25, 0.5, 0.999, 1, -1, 10, Number.NaN]) {
    assert.equal(pickPvpCrateSpawn(filter, () => value), null, `random=${value}`);
  }
  assert.deepEqual(filter, snapshot, 'фильтр не мутируется');
  assert.equal(getPvpCrateRainCount(filter), 0);
});

test('pickPvpCrateSpawn: один разрешённый тип всегда даёт только его (mimic=false без ловушек)', () => {
  for (const kind of CRATE_KINDS) {
    const filter = makeFilter({ [kind]: true });
    for (const value of [0, 0.1, 0.25, 0.5, 0.999, 1, -3, 42, Number.NaN]) {
      assert.deepEqual(
        pickPvpCrateSpawn(filter, () => value),
        { kind, mimic: false },
        `${kind}, random=${value}`,
      );
    }
    // Даже при большом числе вызовов не появляются другие типы.
    for (let i = 0; i < 20; i += 1) {
      const spawn = pickPvpCrateSpawn(filter, () => i / 20);
      assert.equal(spawn.kind, kind);
      assert.equal(spawn.mimic, false);
    }
  }
});

test('pickPvpCrateSpawn: mimicTrap выключен → mimic всегда false', () => {
  const filter = makeFilter({ medkit: true, weapon: true, utility: true });
  for (const value of [0, 0.05, 0.1, 0.2499, 0.25, 0.5, 0.999, Number.NaN, -1, 2]) {
    const spawn = pickPvpCrateSpawn(filter, () => value);
    assert.ok(spawn, `random=${value}`);
    assert.equal(spawn.mimic, false, `random=${value}`);
    assert.ok(CRATE_KINDS.includes(spawn.kind), `kind=${spawn.kind}`);
  }
});

test('pickPvpCrateSpawn: взвешенный выбор среди разрешённых типов', () => {
  // Равные веса medkit/utility: граница ровно посередине суммы весов.
  const weights = CRATE.kindWeights;
  const total = weights.medkit + weights.utility;
  assert.ok(total > 0);
  const boundary = weights.medkit / total;
  const filter = makeFilter({ medkit: true, utility: true });
  assert.equal(pickPvpCrateSpawn(filter, () => 0).kind, 'medkit');
  assert.equal(pickPvpCrateSpawn(filter, () => boundary - 1e-9).kind, 'medkit');
  assert.equal(pickPvpCrateSpawn(filter, () => boundary).kind, 'utility');
  assert.equal(pickPvpCrateSpawn(filter, () => 0.999).kind, 'utility');

  // Три разрешённых типа: границы интервалов по весам.
  const all = makeFilter({ medkit: true, weapon: true, utility: true });
  const totalAll = weights.medkit + weights.weapon + weights.utility;
  assert.ok(totalAll > 0);
  assert.equal(pickPvpCrateSpawn(all, () => 0).kind, 'medkit');
  assert.equal(
    pickPvpCrateSpawn(all, () => weights.medkit / totalAll - 1e-9).kind,
    'medkit',
  );
  assert.equal(pickPvpCrateSpawn(all, () => weights.medkit / totalAll).kind, 'weapon');
  assert.equal(
    pickPvpCrateSpawn(all, () => (weights.medkit + weights.weapon) / totalAll - 1e-9).kind,
    'weapon',
  );
  assert.equal(
    pickPvpCrateSpawn(all, () => (weights.medkit + weights.weapon) / totalAll).kind,
    'utility',
  );
  assert.equal(pickPvpCrateSpawn(all, () => 0.999).kind, 'utility');

  // Разрешённый subset никогда не выдаёт выключенный тип.
  const onlyWeaponUtility = makeFilter({ weapon: true, utility: true });
  for (let i = 0; i < 50; i += 1) {
    const spawn = pickPvpCrateSpawn(onlyWeaponUtility, () => i / 50);
    assert.ok(spawn.kind === 'weapon' || spawn.kind === 'utility', `kind=${spawn.kind}`);
    assert.equal(spawn.mimic, false);
  }
});

test('pickPvpCrateSpawn: mimicTrap срабатывает при random < mimicTrapChance и маскируется под разрешённый тип', () => {
  const chance = PVP_TUNING.mimicTrapChance;
  assert.equal(chance, 0.25);
  const filter = makeFilter({ medkit: true, weapon: true, utility: true, mimicTrap: true });
  const snapshot = { ...filter };

  // random() №1 — шанс ловушки, №2 — выбор типа-маскировки.
  const disguisedUtility = pickPvpCrateSpawn(filter, sequenceRandom(0, 0.9));
  assert.deepEqual(disguisedUtility, { kind: 'utility', mimic: true });

  const disguisedWeapon = pickPvpCrateSpawn(filter, sequenceRandom(0.1, 0.34));
  assert.deepEqual(disguisedWeapon, { kind: 'weapon', mimic: true });

  const disguisedMedkit = pickPvpCrateSpawn(filter, sequenceRandom(0.2499, 0));
  assert.deepEqual(disguisedMedkit, { kind: 'medkit', mimic: true });

  for (const value of [0, 0.1, 0.2499]) {
    const spawn = pickPvpCrateSpawn(filter, () => value);
    assert.equal(spawn.mimic, true, `random=${value}`);
    assert.ok(CRATE_KINDS.includes(spawn.kind), `kind=${spawn.kind}`);
  }
  assert.deepEqual(filter, snapshot, 'фильтр не мутируется');
});

test('pickPvpCrateSpawn: mimicTrap не срабатывает при random >= mimicTrapChance', () => {
  const chance = PVP_TUNING.mimicTrapChance;
  const filter = makeFilter({ medkit: true, weapon: true, utility: true, mimicTrap: true });

  // На границе chance — уже обычный ящик; второй random выбирает тип.
  assert.deepEqual(pickPvpCrateSpawn(filter, sequenceRandom(chance, 0.9)), {
    kind: 'utility',
    mimic: false,
  });
  assert.deepEqual(pickPvpCrateSpawn(filter, sequenceRandom(0.5, 0)), {
    kind: 'medkit',
    mimic: false,
  });

  for (const value of [0.25, 0.5, 0.999]) {
    const spawn = pickPvpCrateSpawn(filter, () => value);
    assert.equal(spawn.mimic, false, `random=${value}`);
    assert.ok(CRATE_KINDS.includes(spawn.kind), `kind=${spawn.kind}`);
  }
});

test('pickPvpCrateSpawn: mimicTrap включён, обычные типы все выключены → fallback-ловушка', () => {
  const filter = makeFilter({ mimicTrap: true });
  const snapshot = { ...filter };
  for (const value of [0, 0.1, 0.25, 0.5, 0.999, 1, -1, 5, Number.NaN]) {
    assert.deepEqual(
      pickPvpCrateSpawn(filter, () => value),
      { kind: 'medkit', mimic: true },
      `random=${value}`,
    );
  }
  assert.deepEqual(filter, snapshot, 'фильтр не мутируется');
  assert.equal(getPvpCrateRainCount(filter), PVP_TUNING.crateRainPerTurn);
});

test('pickPvpCrateSpawn: mimicTrap с одним разрешённым обычным типом маскируется под него', () => {
  const filter = makeFilter({ weapon: true, mimicTrap: true });
  assert.deepEqual(pickPvpCrateSpawn(filter, () => 0.1), { kind: 'weapon', mimic: true });
  assert.deepEqual(pickPvpCrateSpawn(filter, () => 0.25), { kind: 'weapon', mimic: false });
  assert.deepEqual(pickPvpCrateSpawn(filter, () => 0.9), { kind: 'weapon', mimic: false });
});

test('pickPvpCrateSpawn: некорректный random (NaN, отрицательные, >1) не ломает функцию', () => {
  const all = makeFilter({ medkit: true, weapon: true, utility: true, mimicTrap: true });
  const noMimic = makeFilter({ medkit: true, weapon: true, utility: true });

  for (const value of [Number.NaN, -5, -0.001, 1.5, 10, Number.POSITIVE_INFINITY]) {
    const spawn = pickPvpCrateSpawn(all, () => value);
    assert.ok(spawn, `random=${value}`);
    assert.ok(CRATE_KINDS.includes(spawn.kind), `kind=${spawn.kind}`);
    const plain = pickPvpCrateSpawn(noMimic, () => value);
    assert.ok(plain, `random=${value} без ловушек`);
    assert.equal(plain.mimic, false);
    assert.ok(CRATE_KINDS.includes(plain.kind));
  }

  // Как clampRandom: NaN/отрицательные/бесконечность → 0 (ловушка + первый тип),
  // конечные >1 → 1 - EPS (обычный последний тип).
  assert.deepEqual(pickPvpCrateSpawn(all, () => Number.NaN), { kind: 'medkit', mimic: true });
  assert.deepEqual(pickPvpCrateSpawn(all, () => -5), { kind: 'medkit', mimic: true });
  assert.deepEqual(pickPvpCrateSpawn(all, () => 1.5), { kind: 'utility', mimic: false });
  assert.deepEqual(pickPvpCrateSpawn(all, () => Number.POSITIVE_INFINITY), {
    kind: 'medkit',
    mimic: true,
  });
});

test('getPvpCrateRainCount: 2 при любом разрешённом дропе и 0 при всех выключенных (16 масок)', () => {
  const perTurn = PVP_TUNING.crateRainPerTurn;
  assert.equal(perTurn, 2);

  for (let mask = 0; mask < 16; mask += 1) {
    const filter = {
      medkit: (mask & 1) !== 0,
      weapon: (mask & 2) !== 0,
      utility: (mask & 4) !== 0,
      mimicTrap: (mask & 8) !== 0,
    };
    const hasAny =
      filter.medkit || filter.weapon || filter.utility || filter.mimicTrap;
    assert.equal(
      getPvpCrateRainCount(filter),
      hasAny ? perTurn : 0,
      `mask=${mask} (${JSON.stringify(filter)})`,
    );

    const snapshot = { ...filter };
    for (const value of [0.1, 0.5]) {
      const spawn = pickPvpCrateSpawn(filter, () => value);
      if (!hasAny) {
        assert.equal(spawn, null, `mask=${mask}: без дропа`);
        continue;
      }
      assert.ok(spawn, `mask=${mask}: спавн есть`);
      if (spawn.mimic) {
        assert.equal(filter.mimicTrap, true, `mask=${mask}: mimic только при mimicTrap`);
        if (filter.medkit || filter.weapon || filter.utility) {
          assert.equal(filter[spawn.kind], true, `mask=${mask}: маскировка под разрешённый тип`);
        } else {
          assert.equal(spawn.kind, 'medkit', `mask=${mask}: fallback-вид ловушки`);
        }
      } else {
        assert.equal(filter[spawn.kind], true, `mask=${mask}: обычный тип разрешён`);
      }
    }
    assert.deepEqual(filter, snapshot, `mask=${mask}: фильтр не мутируется`);
  }
});

test('pickPvpCrateSpawn: random по умолчанию возвращает валидный результат', () => {
  const allOn = makeFilter({ medkit: true, weapon: true, utility: true, mimicTrap: true });
  const spawn = pickPvpCrateSpawn(allOn);
  assert.ok(spawn);
  assert.ok(CRATE_KINDS.includes(spawn.kind));
  assert.equal(typeof spawn.mimic, 'boolean');
  assert.equal(pickPvpCrateSpawn(makeFilter()), null);
});
