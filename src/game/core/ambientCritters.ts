// Чистая логика фоновых зверюшек TopTanks (ТЗ 8.md §3, Спринт 4):
// детерминированный спавн по биому, ходьба по рельефу, полёт по синусоиде
// и правило комичной реакции на взрыв (радиус 1.5×). Без Phaser/DOM —
// проверяется через `node --test` (см. ambientCritters.test.mjs).
//
// Критично: зверюшки — чистый фон. Они НЕ участвуют в коллизиях, уроне,
// статистике и мета-прогрессе; единственный «приз» — визуальная подпись.

import { TERRAIN, TANK, WORLD_WIDTH } from '../constants.ts';
import { BIOME_IDS } from '../biomesConfig.ts';
import type { BiomeConfig } from '../biomesConfig.ts';
import { tr } from '../../i18n.ts';

const TAU = Math.PI * 2;

export const CRITTER_KINDS = [
  'camel',
  'sheep',
  'ghost',
  'bat',
  'robot_scout',
  'penguin',
  'spider',
  'frog',
  'salamander',
  'ember',
  'monkey',
  'beetle',
  'toucan',
  'lunar_rover',
  'alien_slug',
] as const;

export type CritterKind = (typeof CRITTER_KINDS)[number];

/** Наземные ходят по рельефу, flying летают по синусоиде, ghost — призраки. */
export type CritterLocomotion = 'ground' | 'flying' | 'ghost';

export interface CritterKindDef {
  readonly kind: CritterKind;
  readonly locomotion: CritterLocomotion;
  /** Логический размер спрайта (px мира) при масштабе 1. */
  readonly width: number;
  readonly height: number;
  /** Горизонтальная скорость движения, px/с. */
  readonly speedPxPerSec: number;
  /** Высота полёта над поверхностью на старте (px); для наземных 0. */
  readonly altitudePx: number;
  /** Амплитуда синусоиды полёта / шага, px. */
  readonly bobAmplitudePx: number;
  /** Скорость анимационной фазы, рад/с. */
  readonly phaseRate: number;
  /** Амплитуда наклона/вихляния, рад. */
  readonly tiltRad: number;
  readonly baseAlpha: number;
}

// Все 15 видов из biomesConfig.critters: размеры, скорости и параметры анимации.
export const CRITTER_DEFS: Readonly<Record<CritterKind, CritterKindDef>> = {
  camel: {
    kind: 'camel',
    locomotion: 'ground',
    width: 44,
    height: 32,
    speedPxPerSec: 22,
    altitudePx: 0,
    bobAmplitudePx: 2.2,
    phaseRate: 6.5,
    tiltRad: 0.06,
    baseAlpha: 1,
  },
  sheep: {
    kind: 'sheep',
    locomotion: 'ground',
    width: 36,
    height: 28,
    speedPxPerSec: 30,
    altitudePx: 0,
    bobAmplitudePx: 2.4,
    phaseRate: 8,
    tiltRad: 0.08,
    baseAlpha: 1,
  },
  ghost: {
    kind: 'ghost',
    locomotion: 'ghost',
    width: 34,
    height: 38,
    speedPxPerSec: 34,
    altitudePx: 150,
    bobAmplitudePx: 10,
    phaseRate: 2.2,
    tiltRad: 0.08,
    baseAlpha: 0.62,
  },
  bat: {
    kind: 'bat',
    locomotion: 'flying',
    width: 34,
    height: 22,
    speedPxPerSec: 76,
    altitudePx: 128,
    bobAmplitudePx: 7,
    phaseRate: 5.4,
    tiltRad: 0.16,
    baseAlpha: 0.96,
  },
  robot_scout: {
    kind: 'robot_scout',
    locomotion: 'ground',
    width: 34,
    height: 26,
    speedPxPerSec: 46,
    altitudePx: 0,
    bobAmplitudePx: 1.4,
    phaseRate: 10,
    tiltRad: 0.03,
    baseAlpha: 1,
  },
  penguin: {
    kind: 'penguin',
    locomotion: 'ground',
    width: 28,
    height: 34,
    speedPxPerSec: 28,
    altitudePx: 0,
    bobAmplitudePx: 2.6,
    phaseRate: 7,
    tiltRad: 0.16,
    baseAlpha: 1,
  },
  spider: {
    kind: 'spider',
    locomotion: 'ground',
    width: 32,
    height: 20,
    speedPxPerSec: 44,
    altitudePx: 0,
    bobAmplitudePx: 1.4,
    phaseRate: 12,
    tiltRad: 0.05,
    baseAlpha: 1,
  },
  frog: {
    kind: 'frog',
    locomotion: 'ground',
    width: 28,
    height: 22,
    speedPxPerSec: 36,
    altitudePx: 0,
    bobAmplitudePx: 4.2,
    phaseRate: 9,
    tiltRad: 0.05,
    baseAlpha: 1,
  },
  salamander: {
    kind: 'salamander',
    locomotion: 'ground',
    width: 34,
    height: 16,
    speedPxPerSec: 40,
    altitudePx: 0,
    bobAmplitudePx: 1.4,
    phaseRate: 11,
    tiltRad: 0.06,
    baseAlpha: 1,
  },
  ember: {
    kind: 'ember',
    locomotion: 'ground',
    width: 20,
    height: 22,
    speedPxPerSec: 34,
    altitudePx: 0,
    bobAmplitudePx: 3,
    phaseRate: 10,
    tiltRad: 0.08,
    baseAlpha: 1,
  },
  monkey: {
    kind: 'monkey',
    locomotion: 'ground',
    width: 30,
    height: 30,
    speedPxPerSec: 38,
    altitudePx: 0,
    bobAmplitudePx: 3,
    phaseRate: 9,
    tiltRad: 0.07,
    baseAlpha: 1,
  },
  beetle: {
    kind: 'beetle',
    locomotion: 'ground',
    width: 26,
    height: 18,
    speedPxPerSec: 32,
    altitudePx: 0,
    bobAmplitudePx: 1,
    phaseRate: 12,
    tiltRad: 0.04,
    baseAlpha: 1,
  },
  toucan: {
    kind: 'toucan',
    locomotion: 'flying',
    width: 34,
    height: 28,
    speedPxPerSec: 62,
    altitudePx: 136,
    bobAmplitudePx: 8,
    phaseRate: 4,
    tiltRad: 0.12,
    baseAlpha: 1,
  },
  lunar_rover: {
    kind: 'lunar_rover',
    locomotion: 'ground',
    width: 40,
    height: 26,
    speedPxPerSec: 42,
    altitudePx: 0,
    bobAmplitudePx: 1,
    phaseRate: 8,
    tiltRad: 0.02,
    baseAlpha: 1,
  },
  alien_slug: {
    kind: 'alien_slug',
    locomotion: 'ground',
    width: 34,
    height: 20,
    speedPxPerSec: 18,
    altitudePx: 0,
    bobAmplitudePx: 2,
    phaseRate: 4.5,
    tiltRad: 0.05,
    baseAlpha: 1,
  },
};

/** Правила спавна, движения и реакции зверюшек (все числа — именованные константы). */
export const AMBIENT_CRITTER_RULES = {
  /** Количество зверюшек на старте боя: 2–4. */
  minCount: 2,
  maxCount: 4,
  /** Отступ спавна от краёв мира (не вплотную к краям/будущему HUD). */
  spawnMarginX: 90,
  /** Граница, у которой летающие/наземные разворачиваются. */
  edgeMarginX: 55,
  /** Свободная зона вокруг стартовых танков. */
  tankClearance: 110,
  /** Минимальная дистанция между зверюшками по X (компактная карта 1500 px). */
  minSpacing: 100,
  /** Попыток подбора позиции в слоте (детерминированный PRNG). */
  maxAttempts: 400,
  seed: 0x5eedc417,
  /** Не спавним на камне и у кислоты (только разрушаемый грунт). */
  maxSurfaceY: TERRAIN.rockTopY - 10,
  acidClearancePx: 14,
  /** Минимальная верхняя кромка спрайта летающей зверюшки (ниже HUD). */
  minFlyingY: 140,
  /** Дистанция зонда впереди зверюшки при поиске обрыва/стены. */
  edgeProbePx: 12,
  /** Максимальный допустимый перепад высоты за шаг/потерю опоры. */
  maxStepDeltaPx: 22,
  /** Реакция на взрыв = blastRadius × factor (ТЗ: 1.5×). */
  reactionRadiusFactor: 1.5,
  /** Шанс показать визуальную пасхалку «+5 монет» на один взрыв. */
  coinChancePerBlast: 0.45,
  get coinText(): string {
    return tr('+5 монет', '+5 coins');
  },
  coinColor: '#ffd166',
  // Критично: никакого влияния на геймплей/коллизии/урон/статистику.
  collidesWithProjectiles: false,
  takesCombatDamage: false,
  dealsCombatDamage: false,
  affectsBattleStats: false,
  coinTextIsCosmetic: true,
} as const;

/** Минимальный интерфейс рельефа, нужный логике зверюшек (TerrainMask ему соответствует). */
export interface CritterTerrain {
  readonly acidTopY: number;
  surfaceYAt(x: number): number;
  isAcidAt(x: number, y: number): boolean;
}

export interface CritterSpawn {
  readonly kind: CritterKind;
  readonly locomotion: CritterLocomotion;
  readonly x: number;
  readonly y: number;
  readonly baseY: number;
  readonly groundY: number;
  readonly dir: -1 | 1;
  readonly phase: number;
}

export interface CritterState {
  readonly id: number;
  readonly kind: CritterKind;
  readonly locomotion: CritterLocomotion;
  readonly width: number;
  readonly height: number;
  readonly x: number;
  /** Текущая y центра спрайта (наземные — surfaceY − height/2, летающие — волна). */
  readonly y: number;
  /** Центр синусоиды полёта / базовая y наземной зверюшки. */
  readonly baseY: number;
  /** Поверхность под наземной зверюшкой. */
  readonly groundY: number;
  readonly dir: -1 | 1;
  readonly phase: number;
}

export interface CritterStepResult {
  readonly state: CritterState;
  /** Зверюшка развернулась (край мира, обрыв, стена, кислота). */
  readonly turned: boolean;
  /** Грунт под наземной зверюшкой исчез — пора падать/исчезать. */
  readonly lostSupport: boolean;
}

export type CritterReactionKind = 'ground_launch' | 'ghost_scare' | 'flying_flee';

export interface CritterReaction {
  readonly kind: CritterReactionKind;
  /** Направление от взрыва к зверюшке (-1 влево, +1 вправо). */
  readonly direction: -1 | 1;
  /** 0..1 — близость к центру взрыва. */
  readonly strength: number;
}

const CRITTER_KIND_SET: ReadonlySet<string> = new Set(CRITTER_KINDS);

function isCritterKind(value: string): value is CritterKind {
  return CRITTER_KIND_SET.has(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Детерминированный PRNG (mulberry32): без Math.random. */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isSpawnSurfaceSafe(surfaceY: number): boolean {
  return (
    Number.isFinite(surfaceY) &&
    surfaceY < AMBIENT_CRITTER_RULES.maxSurfaceY &&
    surfaceY < TERRAIN.acidTopY - AMBIENT_CRITTER_RULES.acidClearancePx
  );
}

function filteredKinds(pool: readonly string[]): CritterKind[] {
  return pool.filter(isCritterKind);
}

function pickCritterKind(
  pool: readonly CritterKind[],
  rand: () => number,
  previous?: CritterKind,
): CritterKind | null {
  if (pool.length === 0) return null;
  const candidates =
    previous !== undefined && pool.length > 1
      ? pool.filter((kind) => kind !== previous)
      : pool;
  const index = Math.min(candidates.length - 1, Math.floor(rand() * candidates.length));
  return candidates[Math.max(0, index)] ?? null;
}

function chooseCritterKinds(
  biome: BiomeConfig,
  count: number,
  rand: () => number,
): CritterKind[] {
  const groundPool = filteredKinds(biome.critters.ground);
  const flyingPool = filteredKinds(biome.critters.flying);
  const useMixed = biome.critters.habit === 'mixed' && groundPool.length > 0 && flyingPool.length > 0;
  const kinds: CritterKind[] = [];

  if (useMixed) {
    // В mixed-биоме обязательно комбинируем наземных и летающих.
    const firstFlying = rand() < 0.5;
    const first = pickCritterKind(firstFlying ? flyingPool : groundPool, rand);
    const second = pickCritterKind(firstFlying ? groundPool : flyingPool, rand);
    if (first) kinds.push(first);
    if (second) kinds.push(second);
    while (kinds.length < count) {
      const pool = rand() < 0.5 ? flyingPool : groundPool;
      const kind = pickCritterKind(pool, rand, kinds[kinds.length - 1]);
      if (!kind) break;
      kinds.push(kind);
    }
    return kinds;
  }

  let pool: CritterKind[];
  if (biome.critters.habit === 'flying') {
    pool = flyingPool.length > 0 ? flyingPool : groundPool;
  } else if (biome.critters.habit === 'ground') {
    pool = groundPool.length > 0 ? groundPool : flyingPool;
  } else {
    const combined = [...groundPool, ...flyingPool];
    pool = combined.length > 0 ? combined : groundPool.length > 0 ? groundPool : flyingPool;
  }

  while (kinds.length < count) {
    const kind = pickCritterKind(pool, rand, kinds[kinds.length - 1]);
    if (!kind) break;
    kinds.push(kind);
  }
  return kinds;
}

/**
 * Детерминированный план зверюшек для биома: 2–4 штуки, по одной на слот ширины
 * мира (распределены по всей карте WORLD_WIDTH), на безопасном грунте, с запасом
 * от стартовых танков, краёв и кислоты. Чистая функция.
 */
export function planAmbientCritters(
  biome: BiomeConfig,
  surfaceYAt: (x: number) => number,
): CritterSpawn[] {
  const biomeIndex = Math.max(0, BIOME_IDS.indexOf(biome.id));
  const rand = createSeededRandom(
    (AMBIENT_CRITTER_RULES.seed ^ Math.imul(biomeIndex + 1, 0x85ebca6b)) >>> 0,
  );
  const rules = AMBIENT_CRITTER_RULES;
  const count =
    rules.minCount + Math.floor(rand() * (rules.maxCount - rules.minCount + 1));
  const kinds = chooseCritterKinds(biome, count, rand);
  if (kinds.length === 0) return [];

  const minX = rules.spawnMarginX;
  const maxX = WORLD_WIDTH - rules.spawnMarginX;
  const slotWidth = (maxX - minX) / kinds.length;
  const spawns: CritterSpawn[] = [];

  for (let i = 0; i < kinds.length; i += 1) {
    const kind = kinds[i];
    if (!kind) continue;
    const def = CRITTER_DEFS[kind];
    const slotMin = minX + slotWidth * i;
    const slotMax = slotMin + slotWidth;

    for (let attempt = 0; attempt < rules.maxAttempts; attempt += 1) {
      const x = slotMin + rand() * (slotMax - slotMin);
      if (Math.abs(x - TANK.playerX) < rules.tankClearance) continue;
      if (Math.abs(x - TANK.enemyX) < rules.tankClearance) continue;
      if (spawns.some((other) => Math.abs(x - other.x) < rules.minSpacing)) continue;
      const surfaceY = surfaceYAt(x);
      if (!isSpawnSurfaceSafe(surfaceY)) continue;

      const phase = rand() * TAU;
      const dir: -1 | 1 = rand() < 0.5 ? -1 : 1;

      if (def.locomotion === 'ground') {
        const centerY = surfaceY - def.height / 2;
        spawns.push({
          kind,
          locomotion: def.locomotion,
          x,
          y: centerY,
          baseY: centerY,
          groundY: surfaceY,
          dir,
          phase,
        });
        break;
      }

      const baseY = surfaceY - def.altitudePx - def.height / 2;
      const centerY = baseY + Math.sin(phase) * def.bobAmplitudePx;
      if (centerY - def.height / 2 < rules.minFlyingY) continue;
      spawns.push({
        kind,
        locomotion: def.locomotion,
        x,
        y: centerY,
        baseY,
        groundY: surfaceY,
        dir,
        phase,
      });
      break;
    }
  }

  spawns.sort((a, b) => a.x - b.x);
  return spawns;
}

export function createCritterState(spawn: CritterSpawn, id: number): CritterState {
  const def = CRITTER_DEFS[spawn.kind];
  return {
    id,
    kind: spawn.kind,
    locomotion: spawn.locomotion,
    width: def.width,
    height: def.height,
    x: spawn.x,
    y: spawn.y,
    baseY: spawn.baseY,
    groundY: spawn.groundY,
    dir: spawn.dir,
    phase: spawn.phase,
  };
}

function isUnsafeGround(x: number, surfaceY: number, terrain: CritterTerrain): boolean {
  const rules = AMBIENT_CRITTER_RULES;
  if (!Number.isFinite(surfaceY)) return true;
  if (surfaceY > rules.maxSurfaceY) return true;
  if (surfaceY >= terrain.acidTopY - rules.acidClearancePx) return true;
  return terrain.isAcidAt(x, surfaceY);
}

function isGroundBlockedAhead(
  probeX: number,
  currentGroundY: number,
  terrain: CritterTerrain,
): boolean {
  const rules = AMBIENT_CRITTER_RULES;
  if (probeX < rules.edgeMarginX || probeX > WORLD_WIDTH - rules.edgeMarginX) return true;
  const aheadY = terrain.surfaceYAt(probeX);
  if (isUnsafeGround(probeX, aheadY, terrain)) return true;
  return Math.abs(aheadY - currentGroundY) > rules.maxStepDeltaPx;
}

function stepFlyingCritter(
  state: CritterState,
  def: CritterKindDef,
  dtSec: number,
): CritterStepResult {
  const rules = AMBIENT_CRITTER_RULES;
  const minX = rules.edgeMarginX;
  const maxX = WORLD_WIDTH - rules.edgeMarginX;
  let x = state.x + state.dir * def.speedPxPerSec * dtSec;
  let dir: -1 | 1 = state.dir;
  if (x <= minX) {
    x = minX;
    dir = 1;
  } else if (x >= maxX) {
    x = maxX;
    dir = -1;
  }
  const phase = state.phase + def.phaseRate * dtSec;
  const y = state.baseY + Math.sin(phase) * def.bobAmplitudePx;
  return {
    state: { ...state, x, y, dir, phase },
    turned: dir !== state.dir,
    lostSupport: false,
  };
}

function stepGroundCritter(
  state: CritterState,
  def: CritterKindDef,
  dtSec: number,
  terrain: CritterTerrain,
): CritterStepResult {
  const rules = AMBIENT_CRITTER_RULES;
  const halfHeight = def.height / 2;
  const nextPhase = state.phase + def.phaseRate * dtSec;
  const probeDistance = def.width / 2 + rules.edgeProbePx;

  // 1. Опора под текущей позицией могла исчезнуть после взрыва/землетрясения.
  const hereY = terrain.surfaceYAt(state.x);
  const supportLost =
    isUnsafeGround(state.x, hereY, terrain) ||
    Math.abs(hereY - state.groundY) > rules.maxStepDeltaPx;
  if (supportLost) {
    return {
      state: { ...state, phase: nextPhase },
      turned: false,
      lostSupport: true,
    };
  }

  const grounded: CritterState = {
    ...state,
    y: hereY - halfHeight,
    baseY: hereY - halfHeight,
    groundY: hereY,
    phase: nextPhase,
  };

  // 2. Проверяем путь впереди: край мира, обрыв/стена, кислота.
  const aheadBlocked = isGroundBlockedAhead(
    state.x + state.dir * probeDistance,
    hereY,
    terrain,
  );
  if (aheadBlocked) {
    const newDir: -1 | 1 = state.dir === 1 ? -1 : 1;
    const otherBlocked = isGroundBlockedAhead(
      state.x + newDir * probeDistance,
      hereY,
      terrain,
    );
    if (otherBlocked) {
      // Зажата на крошечном островке — стоит на месте, не дёргается.
      return { state: grounded, turned: false, lostSupport: false };
    }
    return {
      state: { ...grounded, dir: newDir },
      turned: true,
      lostSupport: false,
    };
  }

  // 3. Шаг по поверхности (y = surfaceY − половина высоты).
  const nextX = state.x + state.dir * def.speedPxPerSec * dtSec;
  const nextSurfaceY = terrain.surfaceYAt(nextX);
  const nextUnsafe =
    isUnsafeGround(nextX, nextSurfaceY, terrain) ||
    Math.abs(nextSurfaceY - hereY) > rules.maxStepDeltaPx;
  if (nextUnsafe) {
    const newDir: -1 | 1 = state.dir === 1 ? -1 : 1;
    return {
      state: { ...grounded, dir: newDir },
      turned: true,
      lostSupport: false,
    };
  }

  return {
    state: {
      ...grounded,
      x: nextX,
      y: nextSurfaceY - halfHeight,
      baseY: nextSurfaceY - halfHeight,
      groundY: nextSurfaceY,
    },
    turned: false,
    lostSupport: false,
  };
}

/** Один шаг симуляции зверюшки. dtSec — уже с учётом hitstop/slow-mo. Чистая функция. */
export function stepCritter(
  state: CritterState,
  dtSec: number,
  terrain: CritterTerrain,
): CritterStepResult {
  const def = CRITTER_DEFS[state.kind];
  const dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
  if (def.locomotion === 'ground') {
    return stepGroundCritter(state, def, dt, terrain);
  }
  return stepFlyingCritter(state, def, dt);
}

/** Радиус реакции на взрыв: blastRadius × 1.5 (0 для некорректного радиуса). */
export function getCritterReactionRadius(blastRadius: number): number {
  if (!Number.isFinite(blastRadius) || blastRadius <= 0) return 0;
  return blastRadius * AMBIENT_CRITTER_RULES.reactionRadiusFactor;
}

/**
 * Решает, попала ли зверюшка под комичную реакцию взрыва.
 * Возвращает только визуальный дескриптор — никакого урона/начисления монет.
 */
export function resolveCritterReaction(
  critter: Pick<CritterState, 'x' | 'y' | 'locomotion'>,
  blastX: number,
  blastY: number,
  blastRadius: number,
): CritterReaction | null {
  const radius = getCritterReactionRadius(blastRadius);
  if (radius <= 0) return null;
  if (!Number.isFinite(blastX) || !Number.isFinite(blastY)) return null;
  const dx = critter.x - blastX;
  const dy = critter.y - blastY;
  const distance = Math.hypot(dx, dy);
  if (distance > radius) return null;
  const direction: -1 | 1 = dx >= 0 ? 1 : -1;
  const strength = clamp(1 - distance / radius, 0, 1);
  const kind: CritterReactionKind =
    critter.locomotion === 'ground'
      ? 'ground_launch'
      : critter.locomotion === 'ghost'
        ? 'ghost_scare'
        : 'flying_flee';
  return { kind, direction, strength };
}

// --- Визуальные позы (чистые хелперы для рендерера) ---

/** Подскок/шаг наземной зверюшки поверх её y (0 для летающих). */
export function getCritterWalkBobPx(state: CritterState): number {
  if (state.locomotion === 'ground') {
    const def = CRITTER_DEFS[state.kind];
    return -Math.abs(Math.sin(state.phase)) * def.bobAmplitudePx;
  }
  return 0;
}

/** Лёгкий наклон корпуса/крыльев по фазе. */
export function getCritterTiltRad(state: CritterState): number {
  const def = CRITTER_DEFS[state.kind];
  return Math.sin(state.phase) * def.tiltRad;
}

/** Прозрачность: призраки полупрозрачные и мягко пульсируют. */
export function getCritterAlpha(state: CritterState): number {
  const def = CRITTER_DEFS[state.kind];
  if (state.locomotion !== 'ghost') return def.baseAlpha;
  const pulse = 0.85 + 0.15 * Math.sin(state.phase * 0.7);
  return clamp(def.baseAlpha * pulse, 0.35, 1);
}
