// Unit-тесты коллекционных аватаров: каталог, дроп из сундуков, unlock/select, SVG (node --test).
// Запуск: node --test src/meta/logic/avatars.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { AVATAR_IDS, DEFAULT_AVATAR_ID } from '../types.ts';
import {
  AVATAR_DEFS,
  AVATAR_DROP_CHANCE,
  AVATAR_RARITY_COLORS,
  DUPLICATE_AVATAR_COINS,
  getAvatarDef,
} from '../config/avatars.ts';
import {
  getAvatarCompensation,
  getLockedAvatars,
  isAvatarUnlocked,
  rollAvatarDrop,
  selectAvatar,
  unlockAvatar,
} from './avatars.ts';
import { avatarSvg } from '../../ui/meta/avatarSvg.ts';
import { createDefaultProgress } from '../defaults.ts';

const CHEST_KINDS = ['battle', 'map', 'free', 'heroic', 'epic'];
const RARITIES = ['common', 'rare', 'epic', 'legendary'];

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function freeze(value) {
  return deepFreeze(value);
}

function seededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function fixedRng(value) {
  return () => value;
}

function unlockAll() {
  let progress = createDefaultProgress();
  for (const id of AVATAR_IDS) {
    progress = unlockAvatar(progress, id);
  }
  return progress;
}

// ---------------------------------------------------------------------------
// Каталог и конфиг
// ---------------------------------------------------------------------------

test('каталог покрывает все AVATAR_IDS без дублей в каноническом порядке', () => {
  assert.equal(AVATAR_DEFS.length, AVATAR_IDS.length);
  assert.deepEqual(
    AVATAR_DEFS.map((def) => def.id),
    [...AVATAR_IDS],
  );
  assert.equal(new Set(AVATAR_DEFS.map((def) => def.id)).size, AVATAR_IDS.length);
  assert.equal(new Set(AVATAR_DEFS.map((def) => def.emblem)).size, AVATAR_IDS.length);
});

test('описания аватаров: имя, редкость, описание, 3 hex-цвета, getAvatarDef', () => {
  for (const def of AVATAR_DEFS) {
    assert.equal(typeof def.name, 'string');
    assert.ok(def.name.length >= 2, `${def.id}: пустое имя`);
    assert.ok(RARITIES.includes(def.rarity), `${def.id}: неизвестная редкость`);
    assert.ok(def.description.length >= 10, `${def.id}: слишком короткое описание`);
    for (const key of ['background', 'primary', 'accent']) {
      assert.match(def.colors[key], /^#[0-9a-f]{6}$/i, `${def.id}: цвет ${key}`);
    }
    assert.equal(getAvatarDef(def.id), def);
  }
  assert.equal(getAvatarDef('unknown'), undefined);
  assert.equal(getAvatarDef(''), undefined);
});

test('AVATAR_RARITY_COLORS и DUPLICATE_AVATAR_COINS заданы для всех редкостей', () => {
  for (const rarity of RARITIES) {
    assert.match(AVATAR_RARITY_COLORS[rarity], /^#[0-9a-f]{6}$/i);
    assert.ok(Number.isInteger(DUPLICATE_AVATAR_COINS[rarity]));
    assert.ok(DUPLICATE_AVATAR_COINS[rarity] > 0);
  }
});

test('AVATAR_DROP_CHANCE: все типы сундуков, значения 0..1, epic = 1', () => {
  assert.deepEqual(Object.keys(AVATAR_DROP_CHANCE).sort(), [...CHEST_KINDS].sort());
  for (const kind of CHEST_KINDS) {
    const chance = AVATAR_DROP_CHANCE[kind];
    assert.equal(typeof chance, 'number');
    assert.ok(chance >= 0 && chance <= 1, `${kind}: шанс вне 0..1`);
  }
  assert.equal(AVATAR_DROP_CHANCE.epic, 1);
});

// ---------------------------------------------------------------------------
// Статус открытия и дроп
// ---------------------------------------------------------------------------

test('новый игрок: recruit открыт, остальные 9 закрыты в каноническом порядке', () => {
  const p = freeze(createDefaultProgress());
  assert.equal(isAvatarUnlocked(p, DEFAULT_AVATAR_ID), true);
  for (const id of AVATAR_IDS) {
    assert.equal(isAvatarUnlocked(p, id), id === DEFAULT_AVATAR_ID);
  }
  assert.equal(isAvatarUnlocked(p, 'unknown'), false);
  assert.equal(isAvatarUnlocked(p, ''), false);
  assert.deepEqual(
    getLockedAvatars(p),
    AVATAR_IDS.filter((id) => id !== DEFAULT_AVATAR_ID),
  );
  assert.deepEqual(getLockedAvatars(unlockAll()), []);
});

test('rollAvatarDrop: null, если все аватары уже открыты (даже при шансе 1)', () => {
  const all = freeze(unlockAll());
  for (const kind of CHEST_KINDS) {
    assert.equal(rollAvatarDrop(all, kind, fixedRng(0)), null);
    assert.equal(rollAvatarDrop(all, kind, fixedRng(0.5)), null);
    assert.equal(rollAvatarDrop(all, kind, fixedRng(1)), null);
  }
});

test('rollAvatarDrop: детерминизм при переданном rng, результат только из закрытых', () => {
  const p = freeze(createDefaultProgress());
  const locked = getLockedAvatars(p);
  const run = (seed, kind) => {
    const rng = seededRng(seed);
    return Array.from({ length: 40 }, () => rollAvatarDrop(p, kind, rng));
  };
  const first = run(12345, 'map');
  const second = run(12345, 'map');
  assert.deepEqual(first, second);
  assert.ok(first.some((drop) => drop !== null), 'должны быть выпадения');
  assert.ok(first.some((drop) => drop === null), 'должны быть промахи');
  for (const drop of first) {
    if (drop === null) continue;
    assert.ok(locked.includes(drop.avatarId));
    assert.deepEqual(drop.card, { kind: 'avatar', avatarId: drop.avatarId });
    assert.equal(isAvatarUnlocked(p, drop.avatarId), false);
  }
});

test('rollAvatarDrop: фиксированный rng даёт предсказуемый выбор из закрытых', () => {
  const p = freeze(createDefaultProgress());
  const locked = getLockedAvatars(p);
  // epic (шанс 1) не тратит rng на бросок шанса: первый вызов rng выбирает индекс.
  const first = rollAvatarDrop(p, 'epic', fixedRng(0));
  assert.equal(first.avatarId, locked[0]);
  assert.deepEqual(first.card, { kind: 'avatar', avatarId: locked[0] });

  const last = rollAvatarDrop(p, 'epic', fixedRng(0.999999));
  assert.equal(last.avatarId, locked[locked.length - 1]);

  // map (0.6): rng=0 проходит шанс, второй вызов 0 → первый закрытый.
  let calls = 0;
  const zero = () => {
    calls += 1;
    return 0;
  };
  const drop = rollAvatarDrop(p, 'map', zero);
  assert.equal(drop.avatarId, locked[0]);
  assert.equal(calls, 2);
});

test('rollAvatarDrop: краевые случаи шанса 0 и 1', () => {
  const p = freeze(createDefaultProgress());
  // Неизвестный тип сундука → шанс 0 → null, rng не вызывается.
  let calls = 0;
  const countingRng = () => {
    calls += 1;
    return 0;
  };
  assert.equal(rollAvatarDrop(p, 'unknown_kind', countingRng), null);
  assert.equal(calls, 0);

  // Шанс 1 (epic) срабатывает даже при rng, близком к 1.
  assert.notEqual(rollAvatarDrop(p, 'epic', fixedRng(0.999999)), null);

  // Маленький шанс free (0.15): rng чуть ниже 1 → промах, rng 0 → выпадение.
  assert.equal(rollAvatarDrop(p, 'free', fixedRng(0.999999)), null);
  assert.notEqual(rollAvatarDrop(p, 'free', fixedRng(0)), null);

  // Некорректный rng (NaN) не роняет функцию.
  assert.doesNotThrow(() => rollAvatarDrop(p, 'battle', fixedRng(Number.NaN)));
});

test('rollAvatarDrop: эмпирическая частота выпадения близка к AVATAR_DROP_CHANCE', () => {
  const p = freeze(createDefaultProgress());
  const trials = 4000;
  for (const kind of ['free', 'battle', 'map', 'heroic', 'epic']) {
    const rng = seededRng(777);
    let drops = 0;
    for (let i = 0; i < trials; i += 1) {
      if (rollAvatarDrop(p, kind, rng) !== null) {
        drops += 1;
      }
    }
    const rate = drops / trials;
    const expected = AVATAR_DROP_CHANCE[kind];
    assert.ok(
      Math.abs(rate - expected) < 0.03,
      `${kind}: частота ${rate} далека от ${expected}`,
    );
  }
});

// ---------------------------------------------------------------------------
// unlockAvatar / selectAvatar / компенсация
// ---------------------------------------------------------------------------

test('unlockAvatar: добавляет в каноническом порядке, не мутирует вход, идемпотентен', () => {
  const base = freeze(createDefaultProgress());
  const withAce = unlockAvatar(base, 'ace');
  assert.notEqual(withAce, base);
  assert.deepEqual(base.unlockedAvatars, ['recruit']);
  assert.deepEqual(withAce.unlockedAvatars, ['recruit', 'ace']);
  assert.equal(isAvatarUnlocked(withAce, 'ace'), true);

  const withScout = unlockAvatar(withAce, 'scout');
  assert.deepEqual(withScout.unlockedAvatars, ['recruit', 'scout', 'ace']);
  assert.deepEqual(withAce.unlockedAvatars, ['recruit', 'ace']);

  const repeated = unlockAvatar(withScout, 'ace');
  assert.deepEqual(repeated.unlockedAvatars, ['recruit', 'scout', 'ace']);
  assert.equal(repeated.unlockedAvatars.length, 3);

  // Неканонический вход нормализуется в порядок AVATAR_IDS.
  const messy = freeze({ ...createDefaultProgress(), unlockedAvatars: ['ace', 'recruit'] });
  const fixed = unlockAvatar(messy, 'scout');
  assert.deepEqual(fixed.unlockedAvatars, ['recruit', 'scout', 'ace']);
  assert.deepEqual(messy.unlockedAvatars, ['ace', 'recruit']);
});

test('unlockAvatar: неизвестный id игнорируется и возвращает тот же прогресс', () => {
  const base = freeze(createDefaultProgress());
  for (const bad of ['ghost', '', 'RECRUIT', 'avanguard']) {
    const next = unlockAvatar(base, bad);
    assert.equal(next, base);
    assert.deepEqual(next.unlockedAvatars, ['recruit']);
  }
});

test('unlockAvatar: все 10 аватаров открываются, дубликаты не плодятся', () => {
  const all = unlockAll();
  assert.deepEqual(all.unlockedAvatars, [...AVATAR_IDS]);
  assert.deepEqual(getLockedAvatars(all), []);
  const again = unlockAvatar(all, 'medic');
  assert.deepEqual(again.unlockedAvatars, [...AVATAR_IDS]);
});

test('selectAvatar: можно выбрать только открытый аватар', () => {
  const base = freeze(createDefaultProgress());
  const locked = selectAvatar(base, 'ace');
  assert.equal(locked.ok, false);
  assert.equal(locked.progress, base);
  assert.equal(locked.progress.selectedAvatarId, DEFAULT_AVATAR_ID);

  const unknown = selectAvatar(base, 'ghost');
  assert.equal(unknown.ok, false);
  assert.equal(unknown.progress, base);

  const opened = unlockAvatar(base, 'scout');
  const selected = selectAvatar(opened, 'scout');
  assert.equal(selected.ok, true);
  assert.equal(selected.progress.selectedAvatarId, 'scout');
  assert.equal(opened.selectedAvatarId, DEFAULT_AVATAR_ID);
  assert.deepEqual(selected.progress.unlockedAvatars, ['recruit', 'scout']);
  assert.deepEqual(base.unlockedAvatars, ['recruit']);

  const back = selectAvatar(selected.progress, 'recruit');
  assert.equal(back.ok, true);
  assert.equal(back.progress.selectedAvatarId, 'recruit');
  assert.equal(selected.progress.selectedAvatarId, 'scout');
});

test('getAvatarCompensation: монеты по редкости, неизвестный id → 0', () => {
  for (const def of AVATAR_DEFS) {
    const value = getAvatarCompensation(def.id);
    assert.equal(value, DUPLICATE_AVATAR_COINS[def.rarity]);
    assert.ok(value > 0);
  }
  assert.equal(getAvatarCompensation('ghost'), 0);
  assert.equal(getAvatarCompensation(''), 0);
});

// ---------------------------------------------------------------------------
// SVG-рендер
// ---------------------------------------------------------------------------

test('avatarSvg: для всех 10 id возвращает валидный SVG 64x64 с цветом редкости', () => {
  for (const id of AVATAR_IDS) {
    const def = getAvatarDef(id);
    const svg = avatarSvg(id);
    assert.equal(typeof svg, 'string');
    assert.ok(svg.startsWith('<svg'), `${id}: нет открывающего тега`);
    assert.ok(svg.endsWith('</svg>'), `${id}: нет закрывающего тега`);
    assert.ok(svg.includes('viewBox="0 0 64 64"'), `${id}: неверный viewBox`);
    assert.ok(svg.includes('width="48"'), `${id}: размер по умолчанию`);
    assert.ok(svg.includes('height="48"'), `${id}: размер по умолчанию`);
    assert.ok(svg.includes(`data-avatar="${id}"`), `${id}: data-avatar`);
    assert.ok(svg.includes(`data-rarity="${def.rarity}"`), `${id}: data-rarity`);
    assert.ok(svg.includes(AVATAR_RARITY_COLORS[def.rarity]), `${id}: цвет редкости`);
    assert.ok(svg.includes(def.colors.background), `${id}: цвет фона`);
    assert.ok(svg.includes(def.name), `${id}: подпись aria-label`);
    assert.ok(svg.includes('role="img"'), `${id}: роль`);
  }
});

test('avatarSvg: размер применяется к width/height, некорректный → 48', () => {
  const svg64 = avatarSvg('scout', 64);
  assert.ok(svg64.includes('width="64"'));
  assert.ok(svg64.includes('height="64"'));
  const svg32 = avatarSvg('tanker', 32);
  assert.ok(svg32.includes('width="32"'));
  assert.ok(svg32.includes('height="32"'));
  for (const bad of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
    const svg = avatarSvg('ace', bad);
    assert.ok(svg.includes('width="48"'), `size=${bad}: fallback 48`);
    assert.ok(svg.includes('height="48"'), `size=${bad}: fallback 48`);
  }
});

test('avatarSvg: неизвестный id безопасно падает в recruit', () => {
  const fallback = avatarSvg('does_not_exist');
  assert.ok(fallback.startsWith('<svg'));
  assert.ok(fallback.includes('data-avatar="recruit"'));
  assert.ok(fallback.includes('tt-avatar-svg--fallback'));
  assert.ok(avatarSvg('').includes('data-avatar="recruit"'));
  assert.ok(avatarSvg(undefined).includes('data-avatar="recruit"'));
  const recruit = avatarSvg('recruit');
  assert.ok(!recruit.includes('tt-avatar-svg--fallback'));
});

test('avatarSvg: id градиентов/клипов уникальны между вызовами и внутри одного SVG', () => {
  const idsOf = (svg) => [...svg.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const first = avatarSvg('ace');
  const second = avatarSvg('ace');
  const firstIds = idsOf(first);
  const secondIds = idsOf(second);
  assert.ok(firstIds.length >= 3, 'ожидаются defs с id');
  assert.equal(new Set(firstIds).size, firstIds.length, 'дубли id внутри SVG');
  assert.equal(new Set(secondIds).size, secondIds.length, 'дубли id внутри SVG');
  for (const id of firstIds) {
    assert.ok(!secondIds.includes(id), `id ${id} повторяется между вызовами`);
  }
  for (const id of firstIds) {
    assert.ok(first.includes(`url(#${id})`), `градиент ${id} не используется`);
  }
});

test('avatarSvg: все 10 аватаров визуально различаются (уникальные эмблемы/палитры)', () => {
  const stripUid = (svg) => svg.replace(/tt-av-[a-z]+-\d+/g, 'UID');
  const normalized = AVATAR_IDS.map((id) => stripUid(avatarSvg(id)));
  assert.equal(new Set(normalized).size, AVATAR_IDS.length);
});
