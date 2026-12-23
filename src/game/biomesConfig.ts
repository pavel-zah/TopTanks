// Восемь уникальных биомов TopTanks (ТЗ 8.md §2, Спринт 3):
// палитры неба/земли/кислоты, наборы фоновых Props и метаданные зверюшек
// для будущего Спринта 4. Чистые данные и хелперы без Phaser/DOM —
// проверяются через `node --test` (см. biomesConfig.test.mjs).

import { tr } from '../i18n.ts';
import { BARREL, TANK, TERRAIN, WORLD_WIDTH } from './constants.ts';

export const BIOME_IDS = [
  'desert_canyon',
  'cursed_graveyard',
  'tactical_polygon',
  'arctic',
  'acid_swamp',
  'volcano_caldera',
  'jungle',
  'lunar_base',
] as const;

export type BiomeId = (typeof BIOME_IDS)[number];

/** Типы фоновых проходных Props (рисуются процедурно в BiomePropsRenderer). */
export type BiomePropKind =
  | 'cactus'
  | 'acacia'
  | 'skull'
  | 'rock_spire'
  | 'gravestone'
  | 'fence'
  | 'dead_tree'
  | 'coffin'
  | 'sandbags'
  | 'hedgehog'
  | 'warning_sign'
  | 'radar_antenna'
  | 'ice_crystal'
  | 'snow_fir'
  | 'polar_post'
  | 'ice_rock'
  | 'stump'
  | 'glow_mushroom'
  | 'rusty_pipe'
  | 'reeds'
  | 'fumarole'
  | 'obsidian_spike'
  | 'charred_trunk'
  | 'ember_rock'
  | 'palm'
  | 'fern'
  | 'totem'
  | 'vine_pillar'
  | 'satellite_dish'
  | 'flag'
  | 'antenna'
  | 'moon_rock';

export interface BiomeSkyPalette {
  readonly skyTop: string;
  readonly skyMid: string;
  readonly skyBottom: string;
  readonly horizonGlow: string;
  readonly sun: string;
}

export interface BiomeBackdropPalette {
  readonly hillsFar: string;
  readonly hillsNear: string;
  readonly tree: string;
  readonly cloud: string;
  /** Яркий акцент биома (сияние, кристаллы, лампы, огонь). */
  readonly accent: string;
  /** Второй тон акцента (аврора, планета, неон). */
  readonly accentSecondary: string;
}

export interface BiomeTerrainPalette {
  readonly base: string;
  readonly patchDark: string;
  readonly patchLight: string;
  readonly surface: string;
  readonly highlight: string;
  readonly scorched: string;
  readonly rock: string;
  readonly rockLight: string;
  readonly rockDark: string;
}

/** Палитра жидкости внизу карты (кислота / лава / ледяная вода / плазма). */
export interface BiomeLiquidPalette {
  readonly light: string;
  readonly main: string;
  readonly mid: string;
  readonly dark: string;
  readonly deep: string;
}

export interface BiomePropDef {
  readonly kind: BiomePropKind;
  /** Относительная частота появления на карте. */
  readonly weight: number;
  readonly scaleMin: number;
  readonly scaleMax: number;
  /** Логический размер спрайта при scale = 1 (px мира). */
  readonly width: number;
  readonly height: number;
}

/** Метаданные обитателей биома для будущего AmbientCritterManager (Спринт 4). */
export interface BiomeCritterMeta {
  readonly ground: readonly string[];
  readonly flying: readonly string[];
  readonly habit: 'ground' | 'mixed' | 'flying';
}

export interface BiomeConfig {
  readonly id: BiomeId;
  readonly name: string;
  readonly sky: BiomeSkyPalette;
  readonly backdrop: BiomeBackdropPalette;
  readonly terrain: BiomeTerrainPalette;
  readonly liquid: BiomeLiquidPalette;
  readonly props: readonly BiomePropDef[];
  readonly critters: BiomeCritterMeta;
  /** Метаданные пониженной гравитации (необязательно; физика боя пока не меняется). */
  readonly gravityScale?: number;
}

export const BIOMES: readonly BiomeConfig[] = [
  {
    id: 'desert_canyon',
    get name() {
      return tr('Дикий Каньон', 'Wild Canyon');
    },
    sky: {
      skyTop: '#3d3668',
      skyMid: '#b9625c',
      skyBottom: '#f2b160',
      horizonGlow: '#ffd88a',
      sun: '#fff0b8',
    },
    backdrop: {
      hillsFar: '#9c5668',
      hillsNear: '#7c3f57',
      tree: '#5e3438',
      cloud: '#ffe0b8',
      accent: '#ffc46b',
      accentSecondary: '#e07a5f',
    },
    terrain: {
      base: '#8a4b5c',
      patchDark: '#733d50',
      patchLight: '#a05c6a',
      surface: '#c77b6a',
      highlight: '#e8a27c',
      scorched: '#3f2330',
      rock: '#5a4a55',
      rockLight: '#7d6670',
      rockDark: '#3e323c',
    },
    liquid: {
      light: '#c9fff0',
      main: '#3ddbb0',
      mid: '#14a085',
      dark: '#0c5d52',
      deep: '#06302e',
    },
    props: [
      { kind: 'cactus', weight: 3, scaleMin: 0.85, scaleMax: 1.25, width: 36, height: 94 },
      { kind: 'acacia', weight: 2, scaleMin: 0.85, scaleMax: 1.15, width: 108, height: 98 },
      { kind: 'skull', weight: 1.2, scaleMin: 0.8, scaleMax: 1.05, width: 44, height: 32 },
      { kind: 'rock_spire', weight: 1.8, scaleMin: 0.8, scaleMax: 1.2, width: 54, height: 78 },
    ],
    critters: { ground: ['camel', 'sheep'], flying: [], habit: 'ground' },
  },
  {
    id: 'cursed_graveyard',
    get name() {
      return tr('Проклятое Кладбище', 'Cursed Graveyard');
    },
    sky: {
      skyTop: '#0b1030',
      skyMid: '#1a2150',
      skyBottom: '#2e2a5c',
      horizonGlow: '#5a6bc7',
      sun: '#e8efff',
    },
    backdrop: {
      hillsFar: '#232a52',
      hillsNear: '#2d2752',
      tree: '#1c1a38',
      cloud: '#8a97d6',
      accent: '#9fb4ff',
      accentSecondary: '#7a6bd6',
    },
    terrain: {
      base: '#4a3d6b',
      patchDark: '#3a2f54',
      patchLight: '#5b4b80',
      surface: '#7a68a8',
      highlight: '#a08fd6',
      scorched: '#241c38',
      rock: '#3f4459',
      rockLight: '#5e6584',
      rockDark: '#2b2f42',
    },
    liquid: {
      light: '#d6f4ff',
      main: '#6fd0ff',
      mid: '#3a7bd5',
      dark: '#1f3f8a',
      deep: '#0b1740',
    },
    props: [
      { kind: 'gravestone', weight: 3, scaleMin: 0.85, scaleMax: 1.2, width: 42, height: 56 },
      { kind: 'fence', weight: 2, scaleMin: 0.85, scaleMax: 1.1, width: 88, height: 40 },
      { kind: 'dead_tree', weight: 2.2, scaleMin: 0.85, scaleMax: 1.15, width: 78, height: 106 },
      { kind: 'coffin', weight: 1.4, scaleMin: 0.85, scaleMax: 1.1, width: 64, height: 32 },
    ],
    critters: { ground: [], flying: ['ghost', 'bat'], habit: 'flying' },
  },
  {
    id: 'tactical_polygon',
    get name() {
      return tr('Тактический Полигон', 'Tactical Range');
    },
    sky: {
      skyTop: '#3d4a5c',
      skyMid: '#5b6b7d',
      skyBottom: '#7b8a96',
      horizonGlow: '#a9b8c2',
      sun: '#d9e4ea',
    },
    backdrop: {
      hillsFar: '#3f4a54',
      hillsNear: '#34414a',
      tree: '#2a343b',
      cloud: '#c2ced6',
      accent: '#e2b23c',
      accentSecondary: '#c94f3d',
    },
    terrain: {
      base: '#4d5450',
      patchDark: '#3e4542',
      patchLight: '#5d6560',
      surface: '#7b8580',
      highlight: '#a4aea8',
      scorched: '#252a2b',
      rock: '#5a6068',
      rockLight: '#7c858e',
      rockDark: '#3c4249',
    },
    liquid: {
      light: '#fff3a6',
      main: '#e6c84a',
      mid: '#b08a1e',
      dark: '#5e4a12',
      deep: '#2a220a',
    },
    props: [
      { kind: 'sandbags', weight: 3, scaleMin: 0.85, scaleMax: 1.15, width: 80, height: 38 },
      { kind: 'hedgehog', weight: 2.2, scaleMin: 0.85, scaleMax: 1.2, width: 58, height: 46 },
      { kind: 'warning_sign', weight: 1.8, scaleMin: 0.85, scaleMax: 1.15, width: 42, height: 60 },
      { kind: 'radar_antenna', weight: 1.4, scaleMin: 0.85, scaleMax: 1.1, width: 56, height: 94 },
    ],
    critters: { ground: ['robot_scout'], flying: [], habit: 'ground' },
  },
  {
    id: 'arctic',
    get name() {
      return tr('Ледяная Арктика', 'Frozen Arctic');
    },
    sky: {
      skyTop: '#0d2140',
      skyMid: '#1c4a6b',
      skyBottom: '#3b7f9a',
      horizonGlow: '#6fe8d0',
      sun: '#d8f6ff',
    },
    backdrop: {
      hillsFar: '#3c6c8a',
      hillsNear: '#2b5672',
      tree: '#1f4257',
      cloud: '#cfe8f5',
      accent: '#8df2df',
      accentSecondary: '#b18cff',
    },
    terrain: {
      base: '#5c8fae',
      patchDark: '#4a7a99',
      patchLight: '#79aac7',
      surface: '#bfe4f2',
      highlight: '#eaf9ff',
      scorched: '#2a4258',
      rock: '#647c94',
      rockLight: '#8fa9be',
      rockDark: '#43586c',
    },
    liquid: {
      light: '#e6fbff',
      main: '#7ddeff',
      mid: '#2ea8e6',
      dark: '#125a8a',
      deep: '#072a44',
    },
    props: [
      { kind: 'ice_crystal', weight: 2.6, scaleMin: 0.8, scaleMax: 1.25, width: 52, height: 84 },
      { kind: 'snow_fir', weight: 2.4, scaleMin: 0.85, scaleMax: 1.2, width: 60, height: 102 },
      { kind: 'polar_post', weight: 1.6, scaleMin: 0.85, scaleMax: 1.1, width: 28, height: 48 },
      { kind: 'ice_rock', weight: 1.8, scaleMin: 0.85, scaleMax: 1.15, width: 60, height: 36 },
    ],
    critters: { ground: ['penguin'], flying: [], habit: 'ground' },
  },
  {
    id: 'acid_swamp',
    get name() {
      return tr('Кислотные Болота', 'Acid Swamps');
    },
    sky: {
      skyTop: '#1b3a32',
      skyMid: '#315a3a',
      skyBottom: '#7a9a3f',
      horizonGlow: '#b7e04a',
      sun: '#e8ffb0',
    },
    backdrop: {
      hillsFar: '#2a3a2c',
      hillsNear: '#243326',
      tree: '#1a2a1e',
      cloud: '#a8c86a',
      accent: '#9cff3d',
      accentSecondary: '#d4ff7a',
    },
    terrain: {
      base: '#3a4030',
      patchDark: '#2e3427',
      patchLight: '#4a5238',
      surface: '#6b7a3f',
      highlight: '#b4d84a',
      scorched: '#1f2418',
      rock: '#4a4a40',
      rockLight: '#6c6c58',
      rockDark: '#2e2e28',
    },
    liquid: {
      light: '#eaffb0',
      main: '#9cff3d',
      mid: '#4fc41f',
      dark: '#1f6b17',
      deep: '#0a2e0c',
    },
    props: [
      { kind: 'stump', weight: 2.2, scaleMin: 0.85, scaleMax: 1.2, width: 56, height: 36 },
      { kind: 'glow_mushroom', weight: 2.6, scaleMin: 0.8, scaleMax: 1.2, width: 62, height: 64 },
      { kind: 'rusty_pipe', weight: 1.8, scaleMin: 0.85, scaleMax: 1.15, width: 78, height: 38 },
      { kind: 'reeds', weight: 2.4, scaleMin: 0.85, scaleMax: 1.2, width: 56, height: 68 },
    ],
    critters: { ground: ['spider', 'frog'], flying: [], habit: 'ground' },
  },
  {
    id: 'volcano_caldera',
    get name() {
      return tr('Вулканическая Кальдера', 'Volcanic Caldera');
    },
    sky: {
      skyTop: '#2a0f1c',
      skyMid: '#5c1f1f',
      skyBottom: '#b34a22',
      horizonGlow: '#ff8a3d',
      sun: '#ffb066',
    },
    backdrop: {
      hillsFar: '#4a2028',
      hillsNear: '#35171f',
      tree: '#221014',
      cloud: '#d96a3a',
      accent: '#ff7a2e',
      accentSecondary: '#ffd166',
    },
    terrain: {
      base: '#3d363c',
      patchDark: '#302a31',
      patchLight: '#4c434b',
      surface: '#6e5a58',
      highlight: '#e0864c',
      scorched: '#17131a',
      rock: '#463c42',
      rockLight: '#665860',
      rockDark: '#2a2328',
    },
    liquid: {
      light: '#fff1a8',
      main: '#ff9d2e',
      mid: '#f2541d',
      dark: '#8f1f10',
      deep: '#3a0908',
    },
    props: [
      { kind: 'fumarole', weight: 2.4, scaleMin: 0.85, scaleMax: 1.15, width: 54, height: 60 },
      { kind: 'obsidian_spike', weight: 2.4, scaleMin: 0.8, scaleMax: 1.25, width: 50, height: 88 },
      { kind: 'charred_trunk', weight: 2, scaleMin: 0.85, scaleMax: 1.15, width: 48, height: 78 },
      { kind: 'ember_rock', weight: 1.8, scaleMin: 0.85, scaleMax: 1.15, width: 56, height: 34 },
    ],
    critters: { ground: ['salamander', 'ember'], flying: [], habit: 'ground' },
  },
  {
    id: 'jungle',
    get name() {
      return tr('Забытые Джунгли', 'Forgotten Jungle');
    },
    sky: {
      skyTop: '#235a7a',
      skyMid: '#4fa3a5',
      skyBottom: '#ffd27a',
      horizonGlow: '#ffb066',
      sun: '#fff2c2',
    },
    backdrop: {
      hillsFar: '#2f5a4f',
      hillsNear: '#244a3e',
      tree: '#1c3a30',
      cloud: '#e8f5d8',
      accent: '#ffd166',
      accentSecondary: '#7ddc6a',
    },
    terrain: {
      base: '#4f3d2a',
      patchDark: '#403020',
      patchLight: '#614b32',
      surface: '#4fa64a',
      highlight: '#93e06a',
      scorched: '#241b14',
      rock: '#5a5a4e',
      rockLight: '#7f7f6c',
      rockDark: '#3b3b32',
    },
    liquid: {
      light: '#d7ffcf',
      main: '#4fd67b',
      mid: '#1a9a54',
      dark: '#0f5a37',
      deep: '#062718',
    },
    props: [
      { kind: 'palm', weight: 2.4, scaleMin: 0.8, scaleMax: 1.15, width: 92, height: 120 },
      { kind: 'fern', weight: 2.6, scaleMin: 0.85, scaleMax: 1.2, width: 80, height: 50 },
      { kind: 'totem', weight: 1.4, scaleMin: 0.85, scaleMax: 1.1, width: 46, height: 88 },
      { kind: 'vine_pillar', weight: 1.8, scaleMin: 0.85, scaleMax: 1.15, width: 72, height: 102 },
    ],
    critters: { ground: ['monkey', 'beetle'], flying: ['toucan'], habit: 'mixed' },
  },
  {
    id: 'lunar_base',
    get name() {
      return tr('Лунная База', 'Lunar Base');
    },
    sky: {
      skyTop: '#05060f',
      skyMid: '#090b1c',
      skyBottom: '#12162e',
      horizonGlow: '#3a4a8a',
      sun: '#e6ecff',
    },
    backdrop: {
      hillsFar: '#1e2438',
      hillsNear: '#262d45',
      tree: '#1a1f30',
      cloud: '#6b7ba8',
      accent: '#7dd3fc',
      accentSecondary: '#a78bfa',
    },
    terrain: {
      base: '#4d5873',
      patchDark: '#3d4760',
      patchLight: '#5f6c8a',
      surface: '#8f9dbd',
      highlight: '#c4d0ec',
      scorched: '#232a40',
      rock: '#3c4258',
      rockLight: '#606a88',
      rockDark: '#262b3d',
    },
    liquid: {
      light: '#e6e0ff',
      main: '#8b7bff',
      mid: '#5a45d6',
      dark: '#2a1f78',
      deep: '#0c0828',
    },
    props: [
      { kind: 'satellite_dish', weight: 2, scaleMin: 0.85, scaleMax: 1.15, width: 68, height: 76 },
      { kind: 'flag', weight: 1.8, scaleMin: 0.85, scaleMax: 1.1, width: 46, height: 88 },
      { kind: 'antenna', weight: 1.8, scaleMin: 0.85, scaleMax: 1.15, width: 42, height: 106 },
      { kind: 'moon_rock', weight: 2.6, scaleMin: 0.85, scaleMax: 1.2, width: 60, height: 38 },
    ],
    critters: { ground: ['lunar_rover', 'alien_slug'], flying: [], habit: 'ground' },
    // Опциональная заготовка Спринта 4: пониженная гравитация Луны (сейчас только метаданные).
    gravityScale: 0.62,
  },
];

const BIOME_BY_ID: ReadonlyMap<string, BiomeConfig> = new Map(
  BIOMES.map((biome) => [biome.id, biome]),
);

/** Конфиг биома по id; undefined, если id неизвестен. */
export function getBiomeById(id: string): BiomeConfig | undefined {
  return BIOME_BY_ID.get(id);
}

/** Индекс биома для уровня боя 1..N (цикл из 8 биомов: 1→Каньон, 8→Луна, 9→Каньон). */
export function getBiomeIndexForLevel(levelNumber: number): number {
  const normalized =
    Number.isFinite(levelNumber) && levelNumber >= 1 ? Math.floor(levelNumber) : 1;
  return (normalized - 1) % BIOMES.length;
}

/** Детерминированный биом боя по номеру уровня (кампания 1..30 или legacy 1..4). */
export function getBiomeForLevel(levelNumber: number): BiomeConfig {
  const index = getBiomeIndexForLevel(levelNumber);
  return BIOMES[index] ?? BIOMES[0]!;
}

// --- Расстановка фоновых Props ---

export const BIOME_PROP_LAYOUT = {
  /** Сколько пропов ставим на компактную карту 1500 px (цель — 10 из ТЗ 10–20). */
  targetCount: 10,
  /** Отступ от краёв мира. */
  margin: 64,
  /** Свободная зона вокруг стартовых танков, чтобы не загораживать их. */
  tankClearance: 110,
  /** Свободная зона вокруг стартовых бочек. */
  barrelClearance: 45,
  /** Минимальная дистанция между пропами по X (плотнее на компактной карте). */
  minSpacing: 64,
  /** Попытки подбора позиций (детерминированный PRNG). */
  maxAttempts: 800,
  /** Не ставим пропы на камень/у кислоты (только на разрушаемый грунт). */
  maxSurfaceY: TERRAIN.rockTopY - 8,
  seed: 0x5eedb10e,
} as const;

export interface BiomePropPlacement {
  readonly kind: BiomePropKind;
  readonly x: number;
  /** Множитель к логическому размеру PropDef (1 = width×height из конфига). */
  readonly scale: number;
  readonly flip: boolean;
}

/**
 * Детерминированный план фоновых Props для биома: 10–20 объектов по ширине мира,
 * только на грунте, с запасом от стартовых танков и бочек. Чистая функция.
 */
export function planBiomeProps(
  biome: BiomeConfig,
  surfaceYAt: (x: number) => number,
): BiomePropPlacement[] {
  if (biome.props.length === 0) return [];
  const biomeIndex = Math.max(0, BIOME_IDS.indexOf(biome.id));
  const rand = createSeededRandom(
    (BIOME_PROP_LAYOUT.seed ^ Math.imul(biomeIndex + 1, 0x9e3779b1)) >>> 0,
  );
  const reserved: Array<{ x: number; clearance: number }> = [
    { x: TANK.playerX, clearance: BIOME_PROP_LAYOUT.tankClearance },
    { x: TANK.enemyX, clearance: BIOME_PROP_LAYOUT.tankClearance },
    ...BARREL.positions.map((barrel) => ({
      x: barrel.x,
      clearance: BIOME_PROP_LAYOUT.barrelClearance,
    })),
  ];
  const totalWeight = biome.props.reduce((sum, def) => sum + def.weight, 0);
  const placements: BiomePropPlacement[] = [];
  const minX = BIOME_PROP_LAYOUT.margin;
  const maxX = WORLD_WIDTH - BIOME_PROP_LAYOUT.margin;

  for (
    let attempt = 0;
    attempt < BIOME_PROP_LAYOUT.maxAttempts &&
    placements.length < BIOME_PROP_LAYOUT.targetCount;
    attempt += 1
  ) {
    const x = minX + rand() * (maxX - minX);
    const scaleRoll = rand();
    const flip = rand() < 0.5;
    const kindRoll = rand() * totalWeight;

    if (reserved.some((zone) => Math.abs(x - zone.x) < zone.clearance)) continue;
    if (placements.some((placed) => Math.abs(x - placed.x) < BIOME_PROP_LAYOUT.minSpacing)) {
      continue;
    }
    const surfaceY = surfaceYAt(x);
    if (!Number.isFinite(surfaceY) || surfaceY >= BIOME_PROP_LAYOUT.maxSurfaceY) continue;

    const def = pickWeightedProp(biome.props, kindRoll);
    if (!def) continue;
    placements.push({
      kind: def.kind,
      x,
      scale: def.scaleMin + scaleRoll * (def.scaleMax - def.scaleMin),
      flip,
    });
  }

  placements.sort((a, b) => a.x - b.x);
  return placements;
}

function pickWeightedProp(
  props: readonly BiomePropDef[],
  roll: number,
): BiomePropDef | undefined {
  let remaining = roll;
  for (const def of props) {
    remaining -= def.weight;
    if (remaining <= 0) return def;
  }
  return props[props.length - 1];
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
