// Unit-тесты чистой логики фоновых зверюшек (node --test, без Phaser/DOM).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { TANK, TERRAIN, WORLD_WIDTH } from '../constants.ts';
import { BIOMES } from '../biomesConfig.ts';
import { TerrainMask } from './terrainMask.ts';
import {
  AMBIENT_CRITTER_RULES,
  CRITTER_DEFS,
  CRITTER_KINDS,
  createCritterState,
  getCritterAlpha,
  getCritterReactionRadius,
  getCritterTiltRad,
  getCritterWalkBobPx,
  planAmbientCritters,
  resolveCritterReaction,
  stepCritter,
} from './ambientCritters.ts';

function assertClose(actual, expected, epsilon = 1e-6, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

function makeTerrain(surfaceAt, options = {}) {
  const acidTopY = options.acidTopY ?? TERRAIN.acidTopY;
  const surfaceYAt = typeof surfaceAt === 'function' ? surfaceAt : () => surfaceAt;
  return {
    acidTopY,
    surfaceYAt,
    isAcidAt: options.isAcidAt ?? ((_x, y) => y >= acidTopY),
  };
}

function makeCritter(overrides = {}) {
  const kind = overrides.kind ?? 'sheep';
  const def = CRITTER_DEFS[kind];
  const surface = overrides.surface ?? 500;
  const x = overrides.x ?? 1000;
  const phase = overrides.phase ?? 0;
  const isGround = def.locomotion === 'ground';
  const baseY = isGround
    ? surface - def.height / 2
    : surface - def.altitudePx - def.height / 2;
  const y = overrides.y ?? (isGround ? baseY : baseY + Math.sin(phase) * def.bobAmplitudePx);
  const spawn = {
    kind,
    locomotion: def.locomotion,
    x,
    y,
    baseY: overrides.baseY ?? baseY,
    groundY: overrides.groundY ?? surface,
    dir: overrides.dir ?? 1,
    phase,
  };
  return createCritterState(spawn, overrides.id ?? 0);
}

test('зверюшки: все 15 видов из biomesConfig описаны и классифицированы', () => {
  assert.equal(CRITTER_KINDS.length, 15);
  const referenced = new Set();
  for (const biome of BIOMES) {
    for (const kind of [...biome.critters.ground, ...biome.critters.flying]) {
      assert.ok(kind in CRITTER_DEFS, `${biome.id}: неизвестный вид зверюшки ${kind}`);
      referenced.add(kind);
    }
  }
  assert.deepEqual([...referenced].sort(), [...CRITTER_KINDS].sort());

  for (const kind of CRITTER_KINDS) {
    const def = CRITTER_DEFS[kind];
    assert.equal(def.kind, kind);
    assert.ok(def.width >= 18 && def.width <= 48, `${kind}: ширина ${def.width}`);
    assert.ok(def.height >= 14 && def.height <= 40, `${kind}: высота ${def.height}`);
    assert.ok(def.speedPxPerSec > 0, `${kind}: скорость`);
    assert.ok(def.bobAmplitudePx >= 0 && def.phaseRate > 0, `${kind}: анимация`);
    assert.ok(def.baseAlpha > 0 && def.baseAlpha <= 1, `${kind}: alpha`);
    if (def.locomotion === 'ground') {
      assert.equal(def.altitudePx, 0, `${kind}: наземная не летает`);
    } else {
      assert.ok(def.altitudePx > 0, `${kind}: летающая выше земли`);
    }
  }
  assert.equal(CRITTER_DEFS.ghost.locomotion, 'ghost');
  assert.equal(CRITTER_DEFS.bat.locomotion, 'flying');
  assert.equal(CRITTER_DEFS.toucan.locomotion, 'flying');
  assert.ok(CRITTER_DEFS.ghost.baseAlpha < 0.8, 'призрак полупрозрачный');
  for (const kind of CRITTER_KINDS) {
    if (kind !== 'ghost' && kind !== 'bat' && kind !== 'toucan') {
      assert.equal(CRITTER_DEFS[kind].locomotion, 'ground', `${kind}: наземный вид`);
    }
  }
});

test('спавн: детерминирован, 2–4 зверюшки, распределены по ширине и не у танков', () => {
  const flat = () => 500;
  const rules = AMBIENT_CRITTER_RULES;
  for (const biome of BIOMES) {
    const first = planAmbientCritters(biome, flat);
    const second = planAmbientCritters(biome, flat);
    assert.deepEqual(first, second, `${biome.id}: план не детерминирован`);
    assert.ok(
      first.length >= rules.minCount && first.length <= rules.maxCount,
      `${biome.id}: ожидалось ${rules.minCount}–${rules.maxCount}, получено ${first.length}`,
    );

    const allowed = new Set([...biome.critters.ground, ...biome.critters.flying]);
    for (let i = 0; i < first.length; i += 1) {
      const spawn = first[i];
      assert.ok(allowed.has(spawn.kind), `${biome.id}: чужой вид ${spawn.kind}`);
      assert.ok(
        spawn.x >= rules.spawnMarginX && spawn.x <= WORLD_WIDTH - rules.spawnMarginX,
        `${biome.id}: край карты x=${spawn.x}`,
      );
      assert.ok(Math.abs(spawn.x - TANK.playerX) >= rules.tankClearance);
      assert.ok(Math.abs(spawn.x - TANK.enemyX) >= rules.tankClearance);
      if (i > 0) {
        assert.ok(spawn.x >= first[i - 1].x, 'план отсортирован по X');
        assert.ok(spawn.x - first[i - 1].x >= rules.minSpacing, 'минимальный интервал');
      }
      const def = CRITTER_DEFS[spawn.kind];
      if (def.locomotion === 'ground') {
        assertClose(spawn.y, 500 - def.height / 2, 1e-6, `${biome.id}: y на земле`);
        assert.equal(spawn.groundY, 500);
      } else {
        const amplitude = Math.max(1, def.bobAmplitudePx);
        assert.ok(Math.abs(spawn.baseY - (500 - def.altitudePx - def.height / 2)) < 1e-6);
        assert.ok(Math.abs(spawn.y - spawn.baseY) <= amplitude + 1e-6);
        assert.ok(
          spawn.y - def.height / 2 >= rules.minFlyingY,
          `${biome.id}: летающая не под HUD`,
        );
      }
      assert.ok(spawn.dir === 1 || spawn.dir === -1);
    }
  }
});

test('спавн: тип биома определяет наземных/летающих, mixed комбинирует', () => {
  const flat = () => 500;
  for (const biome of BIOMES) {
    const spawns = planAmbientCritters(biome, flat);
    const kinds = spawns.map((spawn) => CRITTER_DEFS[spawn.kind].locomotion);
    if (biome.critters.habit === 'ground') {
      assert.ok(kinds.every((motion) => motion === 'ground'), `${biome.id}: только наземные`);
    } else if (biome.critters.habit === 'flying') {
      assert.ok(
        kinds.every((motion) => motion === 'flying' || motion === 'ghost'),
        `${biome.id}: только летающие`,
      );
    } else {
      assert.ok(kinds.includes('ground'), `${biome.id}: есть наземная`);
      assert.ok(
        kinds.some((motion) => motion === 'flying' || motion === 'ghost'),
        `${biome.id}: есть летающая`,
      );
    }
  }
});

test('спавн: реальный рельеф TerrainMask даёт 2–4 зверюшки вне кислоты/камня', () => {
  const terrain = new TerrainMask();
  for (const biome of BIOMES) {
    const spawns = planAmbientCritters(biome, (x) => terrain.surfaceYAt(x));
    assert.ok(
      spawns.length >= AMBIENT_CRITTER_RULES.minCount &&
        spawns.length <= AMBIENT_CRITTER_RULES.maxCount,
      `${biome.id}: на реальной карте ${spawns.length} зверюшек`,
    );
    for (const spawn of spawns) {
      assert.ok(spawn.groundY < AMBIENT_CRITTER_RULES.maxSurfaceY);
      assert.ok(spawn.groundY < TERRAIN.acidTopY - AMBIENT_CRITTER_RULES.acidClearancePx);
    }
  }
});

test('спавн: не ставит зверюшек на кислоту и камень, пустая карта — пусто', () => {
  const biome = BIOMES[0];
  assert.deepEqual(planAmbientCritters(biome, () => TERRAIN.rockTopY + 10), []);
  assert.deepEqual(planAmbientCritters(biome, () => Number.NaN), []);
  assert.deepEqual(planAmbientCritters(biome, () => TERRAIN.acidTopY + 5), []);

  // Правая половина карты — кислота: туда зверюшки не попадают.
  const spawns = planAmbientCritters(biome, (x) => (x < WORLD_WIDTH / 2 ? 500 : TERRAIN.acidTopY));
  assert.ok(spawns.length > 0);
  for (const spawn of spawns) {
    assert.ok(spawn.x < WORLD_WIDTH / 2, `зверюшка в кислоте: x=${spawn.x}`);
  }
});

test('наземные: шаг по поверхности, y = surfaceY − половина высоты, фаза и поза живут', () => {
  const terrain = makeTerrain((x) => 500 - (x - 1000) * 0.02);
  const def = CRITTER_DEFS.sheep;
  const state = makeCritter({ kind: 'sheep', x: 1000, dir: 1, surface: 500 });
  const result = stepCritter(state, 0.5, terrain);
  assert.equal(result.turned, false);
  assert.equal(result.lostSupport, false);
  assertClose(result.state.x, 1000 + def.speedPxPerSec * 0.5, 1e-6, 'шаг');
  const surface = terrain.surfaceYAt(result.state.x);
  assertClose(result.state.y, surface - def.height / 2, 1e-6, 'y по рельефу');
  assertClose(result.state.groundY, surface, 1e-6, 'groundY');
  assert.ok(result.state.phase > state.phase, 'фаза растёт');

  // Лёгкая анимация: подскок/наклон меняются по фазе, но не ломают y состояния.
  const tiltedState = { ...result.state, phase: Math.PI / 2 };
  assert.ok(getCritterWalkBobPx(tiltedState) < 0, 'подскок вверх');
  assert.ok(Math.abs(getCritterTiltRad(tiltedState)) > 0, 'наклон');
});

test('наземные: разворот у краёв мира', () => {
  const terrain = makeTerrain(500);
  const def = CRITTER_DEFS.sheep;
  const edge = AMBIENT_CRITTER_RULES.edgeMarginX;
  const probe = def.width / 2 + AMBIENT_CRITTER_RULES.edgeProbePx;

  const rightState = makeCritter({ x: WORLD_WIDTH - edge - probe + 1, dir: 1 });
  const rightResult = stepCritter(rightState, 0.05, terrain);
  assert.equal(rightResult.turned, true);
  assert.equal(rightResult.state.dir, -1);
  assert.equal(rightResult.lostSupport, false);

  const leftState = makeCritter({ x: edge + probe - 1, dir: -1 });
  const leftResult = stepCritter(leftState, 0.05, terrain);
  assert.equal(leftResult.turned, true);
  assert.equal(leftResult.state.dir, 1);
});

test('наземные: разворот у обрыва, стены и кислоты', () => {
  const rules = AMBIENT_CRITTER_RULES;
  const def = CRITTER_DEFS.sheep;
  const probe = def.width / 2 + rules.edgeProbePx;
  const x = 1000;

  // Обрыв впереди: поверхность резко уходит вниз (кратер).
  const cliffTerrain = makeTerrain((pointX) =>
    pointX > x + probe * 0.5 ? 500 + rules.maxStepDeltaPx + 40 : 500,
  );
  const cliffState = makeCritter({ x, dir: 1 });
  const cliffResult = stepCritter(cliffState, 0.1, cliffTerrain);
  assert.equal(cliffResult.turned, true);
  assert.equal(cliffResult.state.dir, -1);
  assert.equal(cliffResult.lostSupport, false);

  // Стена впереди: резкий подъём.
  const wallTerrain = makeTerrain((pointX) =>
    pointX > x + probe * 0.5 ? 500 - rules.maxStepDeltaPx - 30 : 500,
  );
  const wallResult = stepCritter(makeCritter({ x, dir: 1 }), 0.1, wallTerrain);
  assert.equal(wallResult.turned, true);
  assert.equal(wallResult.state.dir, -1);

  // Кислота впереди (по высоте поверхности).
  const acidTerrain = makeTerrain((pointX) =>
    pointX > x + probe * 0.5 ? TERRAIN.acidTopY - rules.acidClearancePx + 2 : 500,
  );
  const acidResult = stepCritter(makeCritter({ x, dir: 1 }), 0.1, acidTerrain);
  assert.equal(acidResult.turned, true);
  assert.equal(acidResult.state.dir, -1);

  // Кислота впереди (через isAcidAt, даже если поверхность формально та же).
  const acidZoneTerrain = makeTerrain(500, {
    isAcidAt: (pointX) => pointX > x + probe * 0.5,
  });
  const acidZoneResult = stepCritter(makeCritter({ x, dir: 1 }), 0.1, acidZoneTerrain);
  assert.equal(acidZoneResult.turned, true);
  assert.equal(acidZoneResult.state.dir, -1);
});

test('наземные: исчезнувший грунт (кратер/землетрясение) — lostSupport, не висят в воздухе', () => {
  const rules = AMBIENT_CRITTER_RULES;

  // Грунт под лапами провалился до камня.
  const droppedTerrain = makeTerrain(500 + rules.maxStepDeltaPx + 50);
  const dropped = stepCritter(makeCritter({ x: 1000, surface: 500 }), 0.016, droppedTerrain);
  assert.equal(dropped.lostSupport, true);

  // Грунта нет вовсе.
  const voidTerrain = makeTerrain(() => Number.NaN);
  assert.equal(stepCritter(makeCritter({ x: 1000 }), 0.016, voidTerrain).lostSupport, true);

  // Кислота прямо под зверюшкой.
  const acidTerrain = makeTerrain(TERRAIN.acidTopY - 2);
  assert.equal(stepCritter(makeCritter({ x: 1000 }), 0.016, acidTerrain).lostSupport, true);

  // Плавный спуск в пределах maxStepDelta не считается потерей опоры.
  const gentleTerrain = makeTerrain(500 - 2);
  assert.equal(
    stepCritter(makeCritter({ x: 1000, dir: -1, surface: 500 }), 0.016, gentleTerrain).lostSupport,
    false,
  );
});

test('летающие: полёт по синусоиде над землёй, разворот у краёв мира', () => {
  const rules = AMBIENT_CRITTER_RULES;
  const terrain = makeTerrain(500);
  for (const kind of ['ghost', 'bat', 'toucan']) {
    const def = CRITTER_DEFS[kind];
    let state = makeCritter({ kind, x: 1200, dir: 1, surface: 520, phase: 0.4 });
    const baseY = state.baseY;
    assertClose(baseY, 520 - def.altitudePx - def.height / 2, 1e-6, `${kind}: высота`);

    const result = stepCritter(state, 0.25, terrain);
    state = result.state;
    assert.equal(result.lostSupport, false);
    assert.equal(result.turned, false);
    assertClose(state.x, 1200 + def.speedPxPerSec * 0.25, 1e-6, `${kind}: x`);
    assertClose(state.baseY, baseY, 1e-6, `${kind}: база не меняется`);
    assertClose(state.y, baseY + Math.sin(state.phase) * def.bobAmplitudePx, 1e-6, `${kind}: синусоида`);
    assert.ok(state.y >= baseY - def.bobAmplitudePx && state.y <= baseY + def.bobAmplitudePx);

    // Летит волной: вторая точка отличается от прямой.
    const next = stepCritter(state, 0.6, terrain);
    assertClose(
      next.state.y,
      baseY + Math.sin(next.state.phase) * def.bobAmplitudePx,
      1e-6,
      `${kind}: волна`,
    );
  }

  // Разворот у правого края мира.
  const edge = rules.edgeMarginX;
  const bat = makeCritter({ kind: 'bat', x: WORLD_WIDTH - edge - 1, dir: 1, surface: 500 });
  const right = stepCritter(bat, 0.05, terrain);
  assert.equal(right.turned, true);
  assert.equal(right.state.dir, -1);
  assert.ok(right.state.x <= WORLD_WIDTH - edge);

  // Разворот у левого края мира.
  const ghost = makeCritter({ kind: 'ghost', x: edge + 1, dir: -1, surface: 500 });
  const left = stepCritter(ghost, 0.1, terrain);
  assert.equal(left.turned, true);
  assert.equal(left.state.dir, 1);
  assert.ok(left.state.x >= edge);
});

test('призраки: полупрозрачные и плавно пульсируют', () => {
  const ghost = makeCritter({ kind: 'ghost', x: 1200, surface: 500, phase: 0 });
  const alphaA = getCritterAlpha(ghost);
  const alphaB = getCritterAlpha({ ...ghost, phase: (Math.PI / 2) / 0.7 });
  assert.ok(alphaA > 0.35 && alphaA < 0.7, `alpha призрака ${alphaA}`);
  assert.ok(alphaB <= CRITTER_DEFS.ghost.baseAlpha + 1e-9);
  assert.ok(Math.abs(alphaA - alphaB) > 0.01, 'альфа призрака пульсирует');
  assert.equal(getCritterAlpha(makeCritter({ kind: 'sheep' })), 1);
});

test('реакция на взрыв: радиус 1.5×, внутри срабатывает, снаружи — нет', () => {
  const rules = AMBIENT_CRITTER_RULES;
  assert.equal(rules.reactionRadiusFactor, 1.5);
  assert.equal(getCritterReactionRadius(100), 150);
  assert.equal(getCritterReactionRadius(0), 0);
  assert.equal(getCritterReactionRadius(-10), 0);
  assert.equal(getCritterReactionRadius(Number.NaN), 0);

  const sheep = makeCritter({ kind: 'sheep', x: 1000, surface: 500 });
  const blastY = sheep.y;

  // Внутри радиуса 1.5× (dist 149 < 150 при blastRadius 100).
  const inside = resolveCritterReaction(sheep, 1000 - 149, blastY, 100);
  assert.ok(inside, 'внутри 1.5× должна сработать реакция');
  assert.equal(inside.kind, 'ground_launch');
  assert.equal(inside.direction, 1);
  assert.ok(inside.strength > 0 && inside.strength <= 1);
  assert.deepEqual(Object.keys(inside).sort(), ['direction', 'kind', 'strength']);

  // На самой границе 150 — срабатывает.
  assert.ok(resolveCritterReaction(sheep, 1000 - 150, blastY, 100));

  // Чуть за границей 150.1 — не срабатывает.
  assert.equal(resolveCritterReaction(sheep, 1000 - 150.1, blastY, 100), null);
  // Далеко снаружи — не срабатывает.
  assert.equal(resolveCritterReaction(sheep, 1000 - 400, blastY, 100), null);
  // По вертикали тоже считается дистанция.
  assert.equal(resolveCritterReaction(sheep, 1000, blastY + 151, 100), null);
  // Некорректный радиус/координаты — без реакции.
  assert.equal(resolveCritterReaction(sheep, 1000, blastY, 0), null);
  assert.equal(resolveCritterReaction(sheep, 1000, blastY, Number.NaN), null);
  assert.equal(resolveCritterReaction(sheep, Number.NaN, blastY, 100), null);

  // Призрак пугается, летающие (bat/toucan) — улетают.
  const ghost = makeCritter({ kind: 'ghost', x: 1000, surface: 500 });
  const ghostReaction = resolveCritterReaction(ghost, 1100, ghost.y, 100);
  assert.equal(ghostReaction?.kind, 'ghost_scare');
  assert.equal(ghostReaction?.direction, -1);

  const bat = makeCritter({ kind: 'bat', x: 1000, surface: 500 });
  assert.equal(resolveCritterReaction(bat, 1000, bat.y, 100)?.kind, 'flying_flee');
  assert.equal(resolveCritterReaction(bat, 1000, bat.y, 100)?.direction, 1);
});

test('зверюшки: нулевое влияние на коллизии, урон и статистику боя', () => {
  const rules = AMBIENT_CRITTER_RULES;
  assert.equal(rules.collidesWithProjectiles, false);
  assert.equal(rules.takesCombatDamage, false);
  assert.equal(rules.dealsCombatDamage, false);
  assert.equal(rules.affectsBattleStats, false);
  assert.equal(rules.coinTextIsCosmetic, true);
  assert.equal(rules.coinText, '+5 монет');

  // Реакция — чисто визуальный дескриптор без полей урона/наград.
  const sheep = makeCritter({ kind: 'sheep', x: 1000 });
  const reaction = resolveCritterReaction(sheep, 1000, sheep.y, 100);
  assert.ok(reaction);
  assert.equal('damage' in reaction, false);
  assert.equal('hp' in reaction, false);
  assert.equal('coins' in reaction, false);
});
