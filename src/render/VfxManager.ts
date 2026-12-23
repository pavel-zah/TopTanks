import Phaser from 'phaser';
import { WEAPON_FX } from '../game/constants';
import {
  CALLOUT_LABELS,
  resolveCalloutAction,
  resolveCameraShake,
} from '../game/core/combatJuice';
import type { CalloutKind, ExplosionElement } from '../game/core/combatJuice';
import {
  DAMAGE_TEXT_COLORS,
  buildDamageText,
  resolveDamageTextSpec,
} from '../game/core/damageText';
import type { DamageTextSpec } from '../game/core/damageText';
import { DEPTH, THEME, textStyle, toPhaserColor } from '../ui/theme';

/**
 * VfxManager — пуловые визуальные эффекты TopTanks (этап 5 «VFX и сочность»).
 *
 * Все Game Objects создаются один раз в конструкторе; update() и spawn-методы только
 * меняют свойства уже существующих объектов (никаких scene.add.* / new в рантайме).
 * Если пул исчерпан, переиспользуется самый старый активный слот (по ageMs).
 * Цвета — из THEME или именованных констант ниже, глубины — из DEPTH.
 */

// ============================================================================
// Константы пулов, цветов и таймингов
// ============================================================================

// Базовые радиусы фигур: размер меняем масштабом (setScale), а не setRadius,
// чтобы Phaser не пересобирал геометрию Arc каждый кадр.
const PARTICLE_BASE_RADIUS = 16;
const RING_BASE_RADIUS = 24;

const DEG_TO_RAD = Math.PI / 180;
// Максимальный шаг симуляции: после сворачивания вкладки частицы не телепортируются.
const MAX_FRAME_DT_MS = 50;

// Размеры пулов (объекты создаются в конструкторе и переиспользуются).
// Запас рассчитан на цепные взрывы: несколько взрывов подряд не перезаписывают друг друга.
const POOL_SIZES = {
  // Частицы: 120 (огонь/дым/пузыри/языки/шлейф/капли).
  particles: 120,
  debris: 64,
  sparks: 48,
  flashes: 8,
  rings: 8,
  lightning: 4,
  damageTexts: 14,
  pickupTexts: 10,
  tracers: 6,
  // Гильзы и аркадные выкрики: отдельные пулы, чтобы не занимать частицы/цифры урона.
  shells: 8,
  callouts: 2,
} as const;

// Угловатые контуры кусочков осыпи (координаты 0..2, origin 0.5 — центр).
const DEBRIS_SHAPES: readonly (readonly number[])[] = [
  [0.2, 0.5, 1.7, 0, 2, 1.1, 0.8, 1.9, 0.1, 1.4],
  [0.3, 0.1, 1.8, 0.4, 1.6, 1.9, 0.4, 1.7],
  [0.2, 1.8, 1.1, 0.1, 1.9, 1.4],
  [0.1, 0.9, 1.5, 0.1, 2, 1.2, 1, 1.9, 0.3, 1.6],
];

// Дополнительные оттенки огня/искр, которых нет в THEME (0xRRGGBB считается один раз).
const FIRE_YELLOW = toPhaserColor('#fef08a');
const FIRE_ORANGE = toPhaserColor('#fb923c');
const GRENADE_TRAIL = toPhaserColor('#c9d96b'); // золотисто-зелёный шлейф гранаты

// Стихийная палитра взрыва (combat_juice.md §4): цвета слоёв и особые элементы.
interface ExplosionPalette {
  halo: number;
  shockwave: number;
  /** Огненные шары: жёлтый → оранжевый → алый (3 ступени). */
  fire: readonly [number, number, number];
  smoke: readonly number[];
  sparks: readonly number[];
  /** Ледяные осколки (крио) — угловатые частицы пула debris. */
  shards: readonly number[];
  /** Цвета зигзагов молний (электричество) — пул lightning. */
  lightning: readonly number[];
  /** Кислота: вместо клубов дыма всплывают неоновые пузыри. */
  bubbles: boolean;
  iceShards: boolean;
  lightningBolts: boolean;
}

function hexColors(hexes: readonly string[]): readonly number[] {
  return hexes.map((hex) => toPhaserColor(hex));
}

// Стандарт/Инферно: бело-жёлто-оранжевый (огненные шары #fef08a → #fb923c → #ef4444).
const STANDARD_PALETTE: ExplosionPalette = {
  halo: toPhaserColor('#ffe9a8'),
  shockwave: toPhaserColor('#fff7d6'),
  fire: [FIRE_YELLOW, FIRE_ORANGE, toPhaserColor('#ef4444')],
  smoke: hexColors(['#3a3345', '#4b4459', '#3f3f46', '#57534e', '#2e2a38']),
  sparks: hexColors(['#ffffff', '#fef08a', '#fb923c']),
  shards: [],
  lightning: [],
  bubbles: false,
  iceShards: false,
  lightningBolts: false,
};

// Палитры по стихии оружия: крио — бело-голубой + ледяные осколки,
// кислота/яд — неоново-лаймовый + пузыри, гроза — бело-фиолетово-синий + молнии.
const EXPLOSION_PALETTES: Readonly<Record<ExplosionElement, ExplosionPalette>> = {
  standard: STANDARD_PALETTE,
  fire: STANDARD_PALETTE,
  cryo: {
    halo: toPhaserColor('#bae6fd'),
    shockwave: toPhaserColor('#e0f2fe'),
    fire: [toPhaserColor('#f0f9ff'), toPhaserColor('#7dd3fc'), toPhaserColor('#38bdf8')],
    smoke: hexColors(['#94a3b8', '#64748b', '#cbd5e1', '#7c8da6']),
    sparks: hexColors(['#ffffff', '#e0f2fe', '#38bdf8']),
    shards: hexColors(['#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8']),
    lightning: [],
    bubbles: false,
    iceShards: true,
    lightningBolts: false,
  },
  acid: {
    halo: toPhaserColor('#d9f99d'),
    shockwave: toPhaserColor('#ecfccb'),
    fire: [toPhaserColor('#f7fee7'), toPhaserColor('#a3e635'), toPhaserColor('#65a30d')],
    smoke: hexColors(['#a3e635', '#bef264', '#84cc16', '#d9f99d']),
    sparks: hexColors(['#ffffff', '#d9f99d', '#a3e635']),
    shards: [],
    lightning: [],
    bubbles: true,
    iceShards: false,
    lightningBolts: false,
  },
  electric: {
    halo: toPhaserColor('#c4b5fd'),
    shockwave: toPhaserColor('#e0e7ff'),
    fire: [toPhaserColor('#ffffff'), toPhaserColor('#a78bfa'), toPhaserColor('#6366f1')],
    smoke: hexColors(['#312e81', '#4c1d95', '#3b3a5c', '#52527a']),
    sparks: hexColors(['#ffffff', '#c4b5fd', '#818cf8']),
    shards: [],
    lightning: hexColors(['#e9d5ff', '#a5b4fc', '#f5f3ff']),
    bubbles: false,
    iceShards: false,
    lightningBolts: true,
  },
};

// Палитра частиц (числовые цвета Phaser, только из THEME и констант выше).
const PARTICLE_COLORS = {
  white: toPhaserColor(THEME.colors.ui.hpLag),
  muzzlePale: toPhaserColor(THEME.colors.bg.sun),
  muzzleTongues: [toPhaserColor(THEME.colors.ui.hpLag), FIRE_YELLOW, FIRE_ORANGE],
  dust: [
    toPhaserColor(THEME.colors.terrain.base),
    toPhaserColor(THEME.colors.terrain.surface),
    toPhaserColor(THEME.colors.terrain.patchLight),
    toPhaserColor(THEME.colors.terrain.highlight),
    toPhaserColor(THEME.colors.terrain.patchDark),
  ],
  // Светлая пыль из-под гусениц танка (приземление и след в полёте).
  lightDust: [
    toPhaserColor(THEME.colors.ui.hpLag),
    toPhaserColor(THEME.colors.terrain.highlight),
    toPhaserColor(THEME.colors.terrain.surface),
  ],
  smoke: [
    toPhaserColor(THEME.colors.terrain.patchDark),
    toPhaserColor(THEME.colors.terrain.scorched),
    toPhaserColor(THEME.colors.terrain.rockDark),
  ],
  rocketTrail: [
    toPhaserColor(THEME.colors.actors.projectile.trail),
    toPhaserColor(THEME.colors.ui.textMuted),
  ],
  grenadeTrail: GRENADE_TRAIL,
  muzzleSmoke: [
    toPhaserColor(THEME.colors.actors.projectile.trail),
    toPhaserColor(THEME.colors.ui.textMuted),
  ],
  acidDropMain: toPhaserColor(THEME.colors.actors.acid.main),
  acidDropLight: toPhaserColor(THEME.colors.actors.acid.light),
  acidRing: toPhaserColor(THEME.colors.actors.acid.main),
  acidRingLight: toPhaserColor(THEME.colors.actors.acid.light),
  heal: [
    toPhaserColor('#86efac'),
    toPhaserColor(THEME.colors.ui.green),
    toPhaserColor('#dcfce7'),
  ],
  iceRing: toPhaserColor('#7dd3fc'),
  iceShards: [
    toPhaserColor('#bae6fd'),
    toPhaserColor('#e0f2fe'),
    toPhaserColor('#38bdf8'),
  ],
  tracer: toPhaserColor(THEME.colors.ui.textLight),
  shell: toPhaserColor(THEME.colors.ui.gold),
} as const;

// Строковые цвета текстов (CSS hex для Phaser.Text).
const TEXT_COLORS = {
  stroke: THEME.colors.ui.panelEdge,
  damage: THEME.colors.ui.textLight,
  pickupFallback: THEME.colors.ui.textLight,
} as const;

// Тайминги pop-анимации всплывающего урона (размеры/стили/подпись — в core/damageText).
// Pop: 0.6 -> пик ступени (1.18/1.3/1.4) -> 1.0.
const DAMAGE_TEXT = {
  lifeMs: 750,
  popInMs: 120,
  popSettleMs: 150,
  scaleStart: 0.6,
  fadeStart: 0.62,
} as const;

// Яркая белая вспышка позади гигантских (1200+) и крит-цифр (пул flashes, ADD).
const DAMAGE_FLASH = {
  startRadius: 18,
  endRadius: 64,
  lifeMs: 150,
  alpha: 0.55,
} as const;

// Всплывающий текст подбора: меньше урона, лёгкий scale-in.
const PICKUP_TEXT = {
  fontSize: 20,
  strokeThickness: 4,
  lifeMs: 900,
  risePx: 44,
  popInMs: 130,
  popSettleMs: 140,
  scaleStart: 0.55,
  scalePeak: 1.06,
  fadeStart: 0.55,
} as const;

// Трейсер хитскана: быстрая яркая линия, тающая за 140 мс.
const TRACER = {
  baseWidth: 1,
  thicknessPx: WEAPON_FX.tracerWidth,
  durationMs: WEAPON_FX.tracerDurationMs,
  alpha: 0.85,
} as const;

// Золотая гильза (combat_juice.md §5.1): вылетает из-за башни назад по дуге с вращением.
const SHELL = {
  width: 4,
  height: 8,
  offsetBackPx: 9,
  offsetUpPx: 2,
  gravity: 780,
  speedXMin: 70,
  speedXMax: 125,
  speedYMin: 170,
  speedYMax: 240,
  spinMin: 9,
  spinMax: 16,
  lifeMs: 720,
  alpha: 1,
  fadeStart: 0.68,
} as const;

// Аркадный выкрик (combat_juice.md §5.5): крупный текст ~1.1 с с pop-анимацией.
const CALLOUT = {
  fontSize: 38,
  strokeThickness: 7,
  lifeMs: 1100,
  popInMs: 130,
  popSettleMs: 220,
  scaleStart: 0.5,
  scalePeak: 1.22,
  fadeStart: 0.66,
  risePx: 10,
  critFlashRadiusStart: 22,
  critFlashRadiusEnd: 78,
  critFlashMs: 150,
  critFlashAlpha: 0.42,
} as const;

// Цвета выкриков по виду: критический — жёлто-белый акцент, кислота — лаймовый.
const CALLOUT_STYLES: Readonly<Record<CalloutKind, { color: string; glow: string | null }>> = {
  direct_hit: { color: THEME.colors.ui.textLight, glow: null },
  crit: { color: '#ffe066', glow: '#ffffff' },
  chain_reaction: { color: THEME.colors.ui.gold, glow: null },
  acid_drop: { color: THEME.colors.actors.acid.light, glow: null },
};

// Шлейф снаряда: внутренний троттлинг 30 мс (в диапазоне 25–35 мс).
const TRAIL = {
  throttleMs: 30,
  drag: 1.7,
  fadeStart: 0.1,
  alpha: 0.5,
  rocketLifeMs: 350,
  rocketRadiusStartMin: 3,
  rocketRadiusStartMax: 3.8,
  rocketRadiusEndMin: 8.5,
  rocketRadiusEndMax: 9.4,
  grenadeLifeMs: 250,
  grenadeRadiusStartMin: 2.4,
  grenadeRadiusStartMax: 3.2,
  grenadeRadiusEndMin: 6.2,
  grenadeRadiusEndMax: 7.4,
} as const;

// Дульная вспышка: бело-жёлтый веер (~80 мс) + 4 светлых клуба дыма (~300 мс).
const MUZZLE = {
  flashOffsetPx: 10,
  flashRadiusStart: 7,
  flashRadiusEnd: 24,
  flashLifeMs: 80,
  flashAlpha: 0.95,
  tongueCount: 3,
  tongueLifeMinMs: 62,
  tongueLifeMaxMs: 74,
  tongueStaggerMs: 4,
  tongueOffsetMinPx: 6,
  tongueOffsetMaxPx: 16,
  tongueRadiusMin: 4.6,
  tongueRadiusMax: 7.4,
  tongueGrow: 1.3,
  tongueLengthMin: 2.2,
  tongueLengthMax: 3.4,
  tongueSpreadRad: 0.26,
  tongueSpeedMin: 80,
  tongueSpeedMax: 150,
  tongueDrag: 2.5,
  smokeCount: 4,
  smokeStaggerMs: 10,
  smokeLifeMinMs: 230,
  smokeLifeMaxMs: 265,
  smokeOffsetMinPx: 8,
  smokeOffsetMaxPx: 16,
  smokeSideMinPx: -7,
  smokeSideMaxPx: 7,
  smokeSpreadRad: 0.22,
  smokeSpeedMin: 80,
  smokeSpeedMax: 190,
  smokeRadiusMin: 4,
  smokeRadiusMax: 6.5,
  smokeGrowMin: 2.2,
  smokeGrowMax: 2.9,
  smokeAlphaMin: 0.32,
  smokeAlphaMax: 0.5,
  smokeDrag: 1.8,
  smokeFadeStart: 0.1,
} as const;

// Многослойный взрыв (combat_juice.md §4): 5 слоёв с таймингом до ~550 мс.
// Слои: 1) ядро+ореол 0–90 мс, 2) ударная волна 0–220 мс, 3) огненные шары 30–300 мс,
// 4) дым/пузыри 100–550 мс, 5) вытянутые искры 0–450 мс + осыпь грунта из Sprint 1.
const EXPLOSION = {
  refRadius: 64,
  minSizeScale: 0.72,
  maxSizeScale: 1.55,
  boostRefMinRadius: 32,
  boostRefMaxRadius: 100,
  // Число частиц: база + прибавка при radius -> 100 (бочка).
  fireBaseCount: 4,
  fireExtraCount: 2,
  smokeBaseCount: 5,
  smokeExtraCount: 2,
  sparkBaseCount: 10,
  sparkExtraCount: 6,
  debrisBaseCount: 6,
  debrisExtraCount: 6,
  shardBaseCount: 4,
  shardExtraCount: 3,
  lightningCount: 3,
  // Слой 1 (0–90 мс): чисто белая вспышка в центре + мягкий радиальный ореол (ADD).
  flashLifeMs: 90,
  flashRadiusStartFrac: 0.34,
  flashRadiusEndFrac: 0.92,
  haloRadiusStartFrac: 0.55,
  haloRadiusEndFrac: 1.35,
  haloAlpha: 0.5,
  // Слой 2 (0–220 мс): тонкое яркое кольцо ударной волны 0.2R → 1.4R.
  shockwaveLifeMs: 220,
  shockwaveStartFrac: 0.2,
  shockwaveEndFrac: 1.4,
  shockwaveAlpha: 0.95,
  shockwaveFinalStrokePx: 2.2,
  // Слой 3 (30–300 мс): 4–6 огненных шаров, сначала растут, потом сжимаются/тают.
  fireDelayMs: 30,
  fireStaggerMs: 8,
  fireLifeMinMs: 170,
  fireLifeMaxMs: 210,
  fireDrag: 1.5,
  fireRadiusMinFrac: 0.27,
  fireRadiusMaxFrac: 0.42,
  fireGrowMin: 1.2,
  fireGrowMax: 1.45,
  fireGrowEnd: 0.45,
  fireShrinkFrac: 0.32,
  fireOffsetMinFrac: 0.06,
  fireOffsetMaxFrac: 0.26,
  fireOutwardMin: 18,
  fireOutwardMax: 60,
  fireRiseMin: 8,
  fireRiseMax: 40,
  fireUpBiasMin: 35,
  fireUpBiasMax: 85,
  fireFadeStart: 0.08,
  fireColorYellowEnd: 0.3,
  fireColorOrangeEnd: 0.65,
  // Слой 4 (100–550 мс): 5–7 клубов тёмного дыма, всплывают вверх и растворяются.
  smokeDelayMs: 100,
  smokeStaggerMs: 10,
  smokeLifeMinMs: 290,
  smokeLifeMaxMs: 360,
  smokeDrag: 1.1,
  smokeRadiusMinFrac: 0.24,
  smokeRadiusMaxFrac: 0.38,
  smokeGrowMin: 1.6,
  smokeGrowMax: 2.0,
  smokeOffsetMinFrac: 0.2,
  smokeOffsetMaxFrac: 0.62,
  smokeDriftMax: 40,
  smokeRiseMin: 45,
  smokeRiseMax: 95,
  smokeAlphaMin: 0.42,
  smokeAlphaMax: 0.56,
  smokeFadeStart: 0.18,
  // Кислота: пузыри вместо дыма — всплывают активнее и меньше расползаются.
  bubbleRiseMin: 60,
  bubbleRiseMax: 120,
  bubbleDriftMax: 22,
  bubbleGrowMin: 1.15,
  bubbleGrowMax: 1.5,
  bubbleAlphaMin: 0.5,
  bubbleAlphaMax: 0.65,
  // Слой 5 (0–450 мс): 10–16 вытянутых искр (ADD), тормозятся трением (drag).
  sparkGravity: 480,
  sparkDrag: 2.4,
  sparkSpeedMin: 260,
  sparkSpeedMax: 540,
  sparkUpKickMin: 30,
  sparkUpKickMax: 90,
  sparkLifeMinMs: 240,
  sparkLifeMaxMs: 420,
  sparkRadiusMin: 1.5,
  sparkRadiusMax: 2.7,
  sparkShrink: 0.45,
  sparkAspectMin: 2.6,
  sparkAspectMax: 4.2,
  sparkFadeStart: 0.25,
  // Крио: ледяные осколки (угловатые частицы пула debris).
  shardGravity: 700,
  shardDrag: 0.45,
  shardSpeedMin: 220,
  shardSpeedMax: 420,
  shardLifeMinMs: 360,
  shardLifeMaxMs: 520,
  shardRadiusMin: 1.8,
  shardRadiusMax: 3.4,
  shardShrink: 0.7,
  shardFadeStart: 0.55,
  // Электричество: зигзаги молний (пул lightning, ADD).
  lightningLifeMinMs: 140,
  lightningLifeMaxMs: 200,
  lightningLengthMinFrac: 0.8,
  lightningLengthMaxFrac: 1.25,
  lightningWidth: 2,
  // Слой 4b: угловатые кусочки земли по баллистике (фонтан вверх + вращение).
  debrisGravity: 900,
  debrisDrag: 0.35,
  debrisSpeedMin: 140,
  debrisSpeedMax: 320,
  debrisAngleMin: -Math.PI * 0.85,
  debrisAngleMax: -Math.PI * 0.15,
  debrisLifeMinMs: 480,
  debrisLifeMaxMs: 720,
  debrisRadiusMin: 2.2,
  debrisRadiusMax: 4.2,
  debrisShrink: 0.8,
  debrisFadeStart: 0.72,
  debrisAngularSpeedMin: -10,
  debrisAngularSpeedMax: 10,
} as const;

// Тряска камеры при взрыве: три ступени по калибру (combat_juice.md §5.4).
// Пороги и значения — в CAMERA_SHAKE (constants.ts), выбор — resolveCameraShake.

// Всплеск кислоты: расширяющееся кольцо (2.6x за 460 мс) + 8 капель по дуге.
// Ремкомплект: зелёное кольцо и поднимающиеся частицы вокруг танка.
const REPAIR = {
  ringStartScale: 0.45,
  ringEndScale: 1.8,
  ringLifeMs: 520,
  ringAlpha: 0.85,
  ringFinalStrokePx: 2.5,
  particleCount: 12,
  particleSpeedMin: 60,
  particleSpeedMax: 170,
  particleLifeMinMs: 380,
  particleLifeMaxMs: 620,
  particleRadiusMin: 2.4,
  particleRadiusMax: 4.2,
  particleAlpha: 0.95,
  particleFadeStart: 0.45,
  particleSpreadX: 18,
  particleGravity: 120,
  particleDrag: 1.4,
} as const;

// Заморозка (лёд): голубое кольцо и колючие ледяные частицы вокруг танка.
const ICE = {
  ringStartScale: 0.35,
  ringEndScale: 1.6,
  ringLifeMs: 460,
  ringAlpha: 0.8,
  ringFinalStrokePx: 2.5,
  particleCount: 12,
  particleSpeedMin: 40,
  particleSpeedMax: 130,
  particleLifeMinMs: 360,
  particleLifeMaxMs: 580,
  particleRadiusMin: 2,
  particleRadiusMax: 3.8,
  particleAlpha: 0.95,
  particleFadeStart: 0.4,
  particleSpreadX: 20,
  particleGravity: -60,
  particleDrag: 1.8,
} as const;

// Пыль из-под гусениц танка (combat_juice.md §3.2): облачко при приземлении
// (4–6 светлых кружков влево/вправо) и тонкий след в полёте с троттлингом.
const TANK_DUST = {
  countMin: 4,
  countMax: 6,
  spreadMinPx: 6,
  spreadMaxPx: 24,
  driftSpeedMin: 55,
  driftSpeedMax: 135,
  liftMin: 25,
  liftMax: 85,
  gravity: 30,
  drag: 2.1,
  lifeMinMs: 280,
  lifeMaxMs: 440,
  radiusMin: 3,
  radiusMax: 5.2,
  growMin: 1.9,
  growMax: 2.6,
  alphaMin: 0.45,
  alphaMax: 0.7,
  fadeStart: 0.25,
  trailThrottleMs: 55,
  trailLifeMs: 300,
  trailRadiusMin: 2.2,
  trailRadiusMax: 3.6,
  trailGrow: 2.1,
  trailAlphaMin: 0.22,
  trailAlphaMax: 0.36,
  trailFadeStart: 0.2,
} as const;

const ACID = {
  ringBaseScale: 0.5, // 24 * 0.5 = 12 px стартовый радиус
  ringScaleMultiplier: 2.6,
  ringLifeMs: 460,
  ringAlpha: 0.9,
  ringFinalStrokePx: 3,
  innerRingStartScale: 0.42,
  innerRingDelayMs: 30,
  innerRingLifeMs: 400,
  innerRingAlpha: 0.8,
  innerRingFinalStrokePx: 2,
  dropCount: 8,
  dropGravity: 620,
  dropDrag: 0.4,
  dropSpeedMin: 70,
  dropSpeedMax: 165,
  dropRadiusMin: 2.4,
  dropRadiusMax: 4,
  dropShrink: 0.8,
  dropLifeMinMs: 360,
  dropLifeMaxMs: 560,
  dropAlpha: 0.95,
  dropFadeStart: 0.6,
  dropSpreadX: 8,
} as const;

// ============================================================================
// Типы записей пулов (фиксированные слоты, без аллокаций в update)
// ============================================================================

// Общий тип объектов пула для безопасного destroy/deactivate (нужен setVisible).
type PoolObject = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible;

interface PoolSlotBase {
  active: boolean;
  ageMs: number;
  obj: PoolObject;
}

// Круглая частица: огненный шар, дым, кусочек земли, язык пламени, шлейф, капля.
interface ParticleSlot extends PoolSlotBase {
  obj: Phaser.GameObjects.Arc;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  lifeMs: number;
  r0: number;
  r1: number;
  aspect: number;
  alpha0: number;
  fadeStart: number;
  // 0..2 — ступень цвета огненного шара, -1 — обычная частица.
  colorStage: number;
  // Огненный шар: сначала растёт до r1, затем сжимается (а не только растёт).
  pulseGrow: boolean;
  // Ступени цвета огненного шара (палитра стихии) или null.
  colorSet: readonly number[] | null;
}

// Угловатый кусочек грунта (осыпь): полигон с вращением и угловой скоростью.
interface DebrisSlot extends PoolSlotBase {
  obj: Phaser.GameObjects.Polygon;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  lifeMs: number;
  r0: number;
  r1: number;
  rotation: number;
  angularVelocity: number;
  alpha0: number;
  fadeStart: number;
}

// Искра (аддитивный слой): вытянутый вдоль вектора движения блик.
interface SparkSlot extends PoolSlotBase {
  obj: Phaser.GameObjects.Arc;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  lifeMs: number;
  r0: number;
  r1: number;
  /** Вытянутость вдоль движения (scaleX = scale * aspect). */
  aspect: number;
  alpha0: number;
  fadeStart: number;
}

// Зигзаг молнии (аддитивный слой, пул Graphics): рисуется один раз при эмите.
interface LightningSlot extends PoolSlotBase {
  obj: Phaser.GameObjects.Graphics;
  lifeMs: number;
  alpha0: number;
}

// Крупная вспышка (белое ядро взрыва или дульная вспышка).
interface FlashSlot extends PoolSlotBase {
  obj: Phaser.GameObjects.Arc;
  lifeMs: number;
  r0: number;
  r1: number;
  alpha0: number;
}

// Кольцо (ударная волна или кольцо кислоты): масштаб и толщина штриха.
interface RingSlot extends PoolSlotBase {
  obj: Phaser.GameObjects.Arc;
  lifeMs: number;
  scale0: number;
  scale1: number;
  alpha0: number;
}

// Всплывающий текст (урон, подбор или выкрик).
interface TextSlot extends PoolSlotBase {
  obj: Phaser.GameObjects.Text;
  x: number;
  y: number;
  lifeMs: number;
  risePx: number;
  /** Пик pop-анимации для слота урона (у подбора/выкриков не используется). */
  popPeak: number;
}

// Трейсер хитскана.
interface TracerSlot extends PoolSlotBase {
  obj: Phaser.GameObjects.Rectangle;
  lifeMs: number;
  alpha0: number;
}

// Золотая гильза: прямоугольник с баллистикой и вращением.
interface ShellSlot extends PoolSlotBase {
  obj: Phaser.GameObjects.Rectangle;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  rotation: number;
  angularVelocity: number;
  lifeMs: number;
  alpha0: number;
  fadeStart: number;
}

// ============================================================================
// Мелкие математические помощники (без аллокаций)
// ============================================================================

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickColor(colors: readonly number[]): number {
  return colors[Math.floor(Math.random() * colors.length)];
}

function easeOutQuad(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

// Плавное затухание: держит alpha0 до fadeStart, затем гасит по smoothstep до 0.
function fadeAlpha(alpha0: number, fadeStart: number, t: number): number {
  if (t <= fadeStart) return alpha0;
  const u = clamp01((t - fadeStart) / (1 - fadeStart));
  const smooth = u * u * (3 - 2 * u);
  return alpha0 * (1 - smooth);
}

function damagePopScale(ageMs: number, peak: number = 1.2): number {
  if (ageMs < DAMAGE_TEXT.popInMs) {
    const p = ageMs / DAMAGE_TEXT.popInMs;
    return DAMAGE_TEXT.scaleStart + (peak - DAMAGE_TEXT.scaleStart) * easeOutQuad(p);
  }
  const settleEnd = DAMAGE_TEXT.popInMs + DAMAGE_TEXT.popSettleMs;
  if (ageMs < settleEnd) {
    const p = (ageMs - DAMAGE_TEXT.popInMs) / DAMAGE_TEXT.popSettleMs;
    return peak - (peak - 1) * easeOutQuad(p);
  }
  return 1;
}

function pickupPopScale(ageMs: number): number {
  if (ageMs < PICKUP_TEXT.popInMs) {
    const p = ageMs / PICKUP_TEXT.popInMs;
    return PICKUP_TEXT.scaleStart + (PICKUP_TEXT.scalePeak - PICKUP_TEXT.scaleStart) * easeOutQuad(p);
  }
  const settleEnd = PICKUP_TEXT.popInMs + PICKUP_TEXT.popSettleMs;
  if (ageMs < settleEnd) {
    const p = (ageMs - PICKUP_TEXT.popInMs) / PICKUP_TEXT.popSettleMs;
    return PICKUP_TEXT.scalePeak - (PICKUP_TEXT.scalePeak - 1) * easeOutQuad(p);
  }
  return 1;
}

// Pop-анимация выкрика: быстрый overshoot до пика, затем плавный settle к 1.
function calloutPopScale(ageMs: number): number {
  if (ageMs < CALLOUT.popInMs) {
    const p = ageMs / CALLOUT.popInMs;
    return CALLOUT.scaleStart + (CALLOUT.scalePeak - CALLOUT.scaleStart) * easeOutCubic(p);
  }
  const settleEnd = CALLOUT.popInMs + CALLOUT.popSettleMs;
  if (ageMs < settleEnd) {
    const p = (ageMs - CALLOUT.popInMs) / CALLOUT.popSettleMs;
    return CALLOUT.scalePeak - (CALLOUT.scalePeak - 1) * easeOutQuad(p);
  }
  return 1;
}

// ============================================================================
// VfxManager
// ============================================================================

export class VfxManager {
  private readonly scene: Phaser.Scene;
  private readonly isShakeEnabled?: () => boolean;

  private readonly particles: ParticleSlot[];
  private readonly debris: DebrisSlot[];
  private readonly sparks: SparkSlot[];
  private readonly flashes: FlashSlot[];
  private readonly rings: RingSlot[];
  private readonly lightnings: LightningSlot[];
  private readonly damageTexts: TextSlot[];
  private readonly pickupTexts: TextSlot[];
  private readonly callouts: TextSlot[];
  private readonly tracers: TracerSlot[];
  private readonly shells: ShellSlot[];

  // Активный выкрик: одновременно на экране не больше одного (приоритет/замена).
  private activeCalloutSlot: TextSlot | null = null;
  private activeCalloutKind: CalloutKind | null = null;

  // Внутреннее время (мс), обновляется в update(); нужно для троттлинга шлейфов.
  private nowMs = 0;
  private lastTrailMs = -TRAIL.throttleMs;
  private lastAirTrailMs = -TANK_DUST.trailThrottleMs;
  private destroyed = false;

  constructor(scene: Phaser.Scene, options?: { isShakeEnabled?: () => boolean }) {
    this.scene = scene;
    this.isShakeEnabled = options?.isShakeEnabled;
    this.particles = this.createParticlePool();
    this.debris = this.createDebrisPool();
    this.sparks = this.createSparkPool();
    this.flashes = this.createFlashPool();
    this.rings = this.createRingPool();
    this.lightnings = this.createLightningPool();
    this.damageTexts = this.createTextPool(true);
    this.pickupTexts = this.createTextPool(false);
    this.callouts = this.createCalloutPool();
    this.tracers = this.createTracerPool();
    this.shells = this.createShellPool();
  }

  /** Продвигает все активные эффекты на dtMs миллисекунд. */
  update(dtMs: number): void {
    if (this.destroyed) return;
    if (!Number.isFinite(dtMs) || dtMs <= 0) return;
    const dt = Math.min(dtMs, MAX_FRAME_DT_MS);
    this.nowMs += dt;
    this.updateParticles(dt);
    this.updateDebris(dt);
    this.updateSparks(dt);
    this.updateFlashes(dt);
    this.updateRings(dt);
    this.updateLightnings(dt);
    this.updateShells(dt);
    this.updateFloatingTexts(this.damageTexts, dt, true);
    this.updateFloatingTexts(this.pickupTexts, dt, false);
    this.updateCallouts(dt);
    this.updateTracers(dt);
  }

  /** Золотая гильза из-за башни: назад по дуге с гравитацией и вращением. */
  ejectShell(x: number, y: number, backDirX: number): void {
    if (this.destroyed) return;
    const dir = backDirX < 0 ? -1 : 1;
    const slot = this.acquireSlot(this.shells);
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = 0;
    slot.lifeMs = SHELL.lifeMs;
    slot.x = x + dir * SHELL.offsetBackPx;
    slot.y = y - SHELL.offsetUpPx;
    slot.vx = dir * randRange(SHELL.speedXMin, SHELL.speedXMax);
    slot.vy = -randRange(SHELL.speedYMin, SHELL.speedYMax);
    slot.gravity = SHELL.gravity;
    slot.rotation = randRange(0, Math.PI * 2);
    slot.angularVelocity = dir * randRange(SHELL.spinMin, SHELL.spinMax);
    slot.alpha0 = SHELL.alpha;
    slot.fadeStart = SHELL.fadeStart;

    obj.setPosition(slot.x, slot.y);
    obj.setRotation(slot.rotation);
    obj.setAlpha(SHELL.alpha);
    obj.setActive(true);
    obj.setVisible(true);
  }

  /**
   * Аркадный выкрик над зоной боя (combat_juice.md §5.5): один активный слот,
   * более приоритетный выкрик заменяет текущий, менее приоритетный игнорируется.
   */
  callout(kind: CalloutKind, x: number, y: number): void {
    if (this.destroyed) return;
    if (resolveCalloutAction(this.activeCalloutKind, kind) === 'ignore') return;
    if (this.activeCalloutSlot && this.activeCalloutSlot.active) {
      this.deactivate(this.activeCalloutSlot);
    }
    const slot = this.acquireSlot(this.callouts);
    const style = CALLOUT_STYLES[kind];
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = 0;
    slot.lifeMs = CALLOUT.lifeMs;
    slot.x = x;
    slot.y = y;
    slot.risePx = CALLOUT.risePx;

    obj.setText(CALLOUT_LABELS[kind]);
    obj.setColor(style.color);
    if (style.glow) {
      obj.setShadow(0, 0, style.glow, 9, true, true);
    } else {
      obj.setShadow(0, 0, '#000000', 0, false, false);
    }
    obj.setPosition(x, y);
    obj.setScale(CALLOUT.scaleStart);
    obj.setAlpha(1);
    obj.setActive(true);
    obj.setVisible(true);
    this.activeCalloutSlot = slot;
    this.activeCalloutKind = kind;

    if (kind === 'crit') {
      // Жёлто-белый акцент крита: мягкая вспышка позади текста (пул flashes).
      this.emitFlash(
        x,
        y,
        CALLOUT.critFlashRadiusStart,
        CALLOUT.critFlashRadiusEnd,
        CALLOUT.critFlashMs,
        CALLOUT.critFlashAlpha,
        FIRE_YELLOW,
      );
    }
  }

  /** Дульная вспышка; angleDeg — угол прицела (0° вправо, 90° вверх). */
  muzzleFlash(x: number, y: number, angleDeg: number): void {
    if (this.destroyed) return;
    const rad = angleDeg * DEG_TO_RAD;
    const dirX = Math.cos(rad);
    const dirY = -Math.sin(rad);
    // Экранный угол поворота (ось Y вниз): локальный +X смотрит вдоль ствола.
    const screenAngle = -rad;

    // Яркое ядро вспышки у конца ствола (аддитивный слой над сценой).
    this.emitFlash(
      x + dirX * MUZZLE.flashOffsetPx,
      y + dirY * MUZZLE.flashOffsetPx,
      MUZZLE.flashRadiusStart,
      MUZZLE.flashRadiusEnd,
      MUZZLE.flashLifeMs,
      MUZZLE.flashAlpha,
      PARTICLE_COLORS.muzzlePale,
    );

    // 2–3 вытянутых языка пламени веером вдоль направления ствола (~80 мс).
    for (let i = 0; i < MUZZLE.tongueCount; i += 1) {
      const spread =
        (i - (MUZZLE.tongueCount - 1) / 2) * MUZZLE.tongueSpreadRad + randRange(-0.07, 0.07);
      const dirAngle = screenAngle + spread;
      const ux = Math.cos(dirAngle);
      const uy = Math.sin(dirAngle);
      const offset = randRange(MUZZLE.tongueOffsetMinPx, MUZZLE.tongueOffsetMaxPx);
      const speed = randRange(MUZZLE.tongueSpeedMin, MUZZLE.tongueSpeedMax);
      const r0 = randRange(MUZZLE.tongueRadiusMin, MUZZLE.tongueRadiusMax) * (i === 1 ? 1.15 : 0.95);
      const aspect = randRange(MUZZLE.tongueLengthMin, MUZZLE.tongueLengthMax);
      const color =
        PARTICLE_COLORS.muzzleTongues[i % PARTICLE_COLORS.muzzleTongues.length];
      const slot = this.emitParticle(
        x + ux * offset,
        y + uy * offset,
        ux * speed,
        uy * speed,
        0,
        MUZZLE.tongueDrag,
        i * MUZZLE.tongueStaggerMs,
        randRange(MUZZLE.tongueLifeMinMs, MUZZLE.tongueLifeMaxMs),
        r0,
        r0 * MUZZLE.tongueGrow,
        0.95,
        0,
        color,
      );
      // Вытягиваем круг в эллипс вдоль ствола.
      slot.aspect = aspect;
      slot.obj.setRotation(dirAngle);
      const baseScale = r0 / PARTICLE_BASE_RADIUS;
      slot.obj.setScale(baseScale * aspect, baseScale);
    }

    // 3–4 клуба светлого дыма, улетающих по направлению ствола (~250–300 мс).
    const perpX = -dirY;
    const perpY = dirX;
    for (let i = 0; i < MUZZLE.smokeCount; i += 1) {
      const smokeAngle = screenAngle + randRange(-MUZZLE.smokeSpreadRad, MUZZLE.smokeSpreadRad);
      const speed = randRange(MUZZLE.smokeSpeedMin, MUZZLE.smokeSpeedMax);
      const side = randRange(MUZZLE.smokeSideMinPx, MUZZLE.smokeSideMaxPx);
      const startOffset = randRange(MUZZLE.smokeOffsetMinPx, MUZZLE.smokeOffsetMaxPx);
      const r0 = randRange(MUZZLE.smokeRadiusMin, MUZZLE.smokeRadiusMax);
      const color =
        PARTICLE_COLORS.muzzleSmoke[i % PARTICLE_COLORS.muzzleSmoke.length];
      this.emitParticle(
        x + dirX * startOffset + perpX * side,
        y + dirY * startOffset + perpY * side,
        Math.cos(smokeAngle) * speed + perpX * randRange(-12, 12),
        Math.sin(smokeAngle) * speed + perpY * randRange(-12, 12),
        0,
        MUZZLE.smokeDrag,
        i * MUZZLE.smokeStaggerMs,
        randRange(MUZZLE.smokeLifeMinMs, MUZZLE.smokeLifeMaxMs),
        r0,
        r0 * randRange(MUZZLE.smokeGrowMin, MUZZLE.smokeGrowMax),
        randRange(MUZZLE.smokeAlphaMin, MUZZLE.smokeAlphaMax),
        MUZZLE.smokeFadeStart,
        color,
      );
    }
  }

  /** Шлейф снаряда; можно звать каждый кадр — троттлинг 30 мс внутри. */
  spawnProjectileTrail(x: number, y: number, kind: 'rocket' | 'grenade'): void {
    if (this.destroyed) return;
    if (this.nowMs - this.lastTrailMs < TRAIL.throttleMs) return;
    this.lastTrailMs = this.nowMs;

    if (kind === 'rocket') {
      const r0 = randRange(TRAIL.rocketRadiusStartMin, TRAIL.rocketRadiusStartMax);
      this.emitParticle(
        x + randRange(-2.4, 2.4),
        y + randRange(-2.4, 2.4),
        randRange(-14, 14),
        randRange(-22, -2),
        0,
        TRAIL.drag,
        0,
        TRAIL.rocketLifeMs,
        r0,
        randRange(TRAIL.rocketRadiusEndMin, TRAIL.rocketRadiusEndMax),
        TRAIL.alpha,
        TRAIL.fadeStart,
        pickColor(PARTICLE_COLORS.rocketTrail),
      );
      return;
    }

    const r0 = randRange(TRAIL.grenadeRadiusStartMin, TRAIL.grenadeRadiusStartMax);
    this.emitParticle(
      x + randRange(-2, 2),
      y + randRange(-2, 2),
      randRange(-10, 10),
      randRange(-16, 0),
      0,
      TRAIL.drag,
      0,
      TRAIL.grenadeLifeMs,
      r0,
      randRange(TRAIL.grenadeRadiusEndMin, TRAIL.grenadeRadiusEndMax),
      TRAIL.alpha,
      TRAIL.fadeStart,
      PARTICLE_COLORS.grenadeTrail,
    );
  }

  /**
   * Многослойный взрыв (combat_juice.md §4): ядро+ореол, ударная волна, огненные шары,
   * дым/пузыри, вытянутые искры, осыпь грунта + тряска камеры.
   * element — стихийная палитра оружия; по умолчанию standard (обратная совместимость).
   */
  explosion(x: number, y: number, radius: number, element: ExplosionElement = 'standard'): void {
    if (this.destroyed) return;
    const palette = EXPLOSION_PALETTES[element] ?? STANDARD_PALETTE;
    const R = Number.isFinite(radius) && radius > 0 ? radius : EXPLOSION.refRadius;
    const size = clamp(R / EXPLOSION.refRadius, EXPLOSION.minSizeScale, EXPLOSION.maxSizeScale);
    const boost = clamp(
      (R - EXPLOSION.boostRefMinRadius) /
        (EXPLOSION.boostRefMaxRadius - EXPLOSION.boostRefMinRadius),
      0,
      1,
    );
    const speedScale = Math.sqrt(size);

    // Слой 1 (0–90 мс): мягкий радиальный ореол + чисто белая вспышка в центре (ADD).
    this.emitFlash(
      x,
      y,
      R * EXPLOSION.haloRadiusStartFrac,
      R * EXPLOSION.haloRadiusEndFrac,
      EXPLOSION.flashLifeMs,
      EXPLOSION.haloAlpha,
      palette.halo,
    );
    this.emitFlash(
      x,
      y,
      R * EXPLOSION.flashRadiusStartFrac,
      R * EXPLOSION.flashRadiusEndFrac,
      EXPLOSION.flashLifeMs,
      1,
      PARTICLE_COLORS.white,
    );

    // Слой 2 (0–220 мс): тонкое яркое кольцо ударной волны 0.2R → 1.4R.
    this.emitRing(
      x,
      y,
      (R * EXPLOSION.shockwaveStartFrac) / RING_BASE_RADIUS,
      (R * EXPLOSION.shockwaveEndFrac) / RING_BASE_RADIUS,
      0,
      EXPLOSION.shockwaveLifeMs,
      EXPLOSION.shockwaveAlpha,
      palette.shockwave,
      EXPLOSION.shockwaveFinalStrokePx,
    );

    // Тряска камеры: три ступени по калибру взрыва (мелкий/стандарт/тяжёлый).
    const shake = resolveCameraShake(R);
    this.tryShake(shake.durationMs, shake.intensity);

    // Слой 3 (30–300 мс): 4–6 перекрывающихся огненных шаров (палитра стихии),
    // сначала растут, затем сжимаются и исчезают.
    const fireCount = EXPLOSION.fireBaseCount + Math.round(EXPLOSION.fireExtraCount * boost);
    for (let i = 0; i < fireCount; i += 1) {
      const angle = (Math.PI * 2 * i) / fireCount + randRange(-0.4, 0.4);
      const dist = R * randRange(EXPLOSION.fireOffsetMinFrac, EXPLOSION.fireOffsetMaxFrac);
      const r0 =
        EXPLOSION.refRadius *
        size *
        randRange(EXPLOSION.fireRadiusMinFrac, EXPLOSION.fireRadiusMaxFrac);
      const slot = this.emitParticle(
        x + Math.cos(angle) * dist,
        y + Math.sin(angle) * dist - R * 0.06,
        Math.cos(angle) * randRange(EXPLOSION.fireOutwardMin, EXPLOSION.fireOutwardMax) * size,
        Math.sin(angle) * randRange(EXPLOSION.fireRiseMin, EXPLOSION.fireRiseMax) * size -
          randRange(EXPLOSION.fireUpBiasMin, EXPLOSION.fireUpBiasMax) * size,
        0,
        EXPLOSION.fireDrag,
        EXPLOSION.fireDelayMs + i * EXPLOSION.fireStaggerMs,
        randRange(EXPLOSION.fireLifeMinMs, EXPLOSION.fireLifeMaxMs),
        r0,
        r0 * randRange(EXPLOSION.fireGrowMin, EXPLOSION.fireGrowMax),
        randRange(0.88, 1),
        EXPLOSION.fireFadeStart,
        palette.fire[0],
      );
      slot.colorStage = 0;
      slot.pulseGrow = true;
      slot.colorSet = palette.fire;
    }

    // Слой 4 (100–550 мс): 5–7 клубов тёмного дыма (или неоновых пузырей кислоты),
    // всплывают вверх и растворяются; alpha <= ~0.55, чтобы не закрывать танк.
    const smokeCount = EXPLOSION.smokeBaseCount + Math.round(EXPLOSION.smokeExtraCount * boost);
    const bubbles = palette.bubbles;
    const riseMin = bubbles ? EXPLOSION.bubbleRiseMin : EXPLOSION.smokeRiseMin;
    const riseMax = bubbles ? EXPLOSION.bubbleRiseMax : EXPLOSION.smokeRiseMax;
    const driftMax = bubbles ? EXPLOSION.bubbleDriftMax : EXPLOSION.smokeDriftMax;
    const growMin = bubbles ? EXPLOSION.bubbleGrowMin : EXPLOSION.smokeGrowMin;
    const growMax = bubbles ? EXPLOSION.bubbleGrowMax : EXPLOSION.smokeGrowMax;
    const alphaMin = bubbles ? EXPLOSION.bubbleAlphaMin : EXPLOSION.smokeAlphaMin;
    const alphaMax = bubbles ? EXPLOSION.bubbleAlphaMax : EXPLOSION.smokeAlphaMax;
    for (let i = 0; i < smokeCount; i += 1) {
      const angle = ((i + 0.5) / smokeCount) * Math.PI * 2 + randRange(-0.35, 0.35);
      const dist = R * randRange(EXPLOSION.smokeOffsetMinFrac, EXPLOSION.smokeOffsetMaxFrac);
      const r0 =
        EXPLOSION.refRadius *
        size *
        randRange(EXPLOSION.smokeRadiusMinFrac, EXPLOSION.smokeRadiusMaxFrac);
      this.emitParticle(
        x + Math.cos(angle) * dist,
        y + Math.sin(angle) * dist - R * 0.16,
        Math.cos(angle) * randRange(8, driftMax) * size,
        -randRange(riseMin, riseMax) * size,
        0,
        EXPLOSION.smokeDrag,
        EXPLOSION.smokeDelayMs + i * EXPLOSION.smokeStaggerMs,
        randRange(EXPLOSION.smokeLifeMinMs, EXPLOSION.smokeLifeMaxMs),
        r0,
        r0 * randRange(growMin, growMax),
        randRange(alphaMin, alphaMax),
        EXPLOSION.smokeFadeStart,
        pickColor(palette.smoke),
      );
    }

    // Слой 5 (0–450 мс): 10–16 вытянутых ярких полосок-искр (ADD), тормозятся drag.
    const sparkCount = EXPLOSION.sparkBaseCount + Math.round(EXPLOSION.sparkExtraCount * boost);
    for (let i = 0; i < sparkCount; i += 1) {
      const angle = randRange(0, Math.PI * 2);
      const speed = randRange(EXPLOSION.sparkSpeedMin, EXPLOSION.sparkSpeedMax) * speedScale;
      const r0 = randRange(EXPLOSION.sparkRadiusMin, EXPLOSION.sparkRadiusMax) * size;
      this.emitSpark(
        x + randRange(-0.12, 0.12) * R,
        y + randRange(-0.12, 0.12) * R,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - randRange(EXPLOSION.sparkUpKickMin, EXPLOSION.sparkUpKickMax),
        EXPLOSION.sparkGravity,
        EXPLOSION.sparkDrag,
        randRange(EXPLOSION.sparkLifeMinMs, EXPLOSION.sparkLifeMaxMs),
        r0,
        r0 * EXPLOSION.sparkShrink,
        randRange(0.85, 1),
        EXPLOSION.sparkFadeStart,
        pickColor(palette.sparks),
        randRange(EXPLOSION.sparkAspectMin, EXPLOSION.sparkAspectMax),
      );
    }

    // Осыпь грунта из Sprint 1: 6–12 угловатых кусочков земли фонтаном вверх с вращением.
    const debrisCount =
      EXPLOSION.debrisBaseCount + Math.round(EXPLOSION.debrisExtraCount * boost);
    for (let i = 0; i < debrisCount; i += 1) {
      const angle = randRange(EXPLOSION.debrisAngleMin, EXPLOSION.debrisAngleMax);
      const speed = randRange(EXPLOSION.debrisSpeedMin, EXPLOSION.debrisSpeedMax) * speedScale;
      const r0 = randRange(EXPLOSION.debrisRadiusMin, EXPLOSION.debrisRadiusMax) * size;
      this.emitDebris(
        x + randRange(-0.18, 0.18) * R,
        y + randRange(-0.14, 0.08) * R,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        EXPLOSION.debrisGravity,
        EXPLOSION.debrisDrag,
        randRange(EXPLOSION.debrisLifeMinMs, EXPLOSION.debrisLifeMaxMs),
        r0,
        r0 * EXPLOSION.debrisShrink,
        1,
        EXPLOSION.debrisFadeStart,
        pickColor(PARTICLE_COLORS.dust),
        randRange(0, Math.PI * 2),
        randRange(EXPLOSION.debrisAngularSpeedMin, EXPLOSION.debrisAngularSpeedMax),
      );
    }

    // Крио: дополнительные ледяные осколки (угловатые частицы пула debris).
    if (palette.iceShards) {
      const shardCount =
        EXPLOSION.shardBaseCount + Math.round(EXPLOSION.shardExtraCount * boost);
      for (let i = 0; i < shardCount; i += 1) {
        const angle = randRange(0, Math.PI * 2);
        const speed = randRange(EXPLOSION.shardSpeedMin, EXPLOSION.shardSpeedMax) * speedScale;
        const r0 = randRange(EXPLOSION.shardRadiusMin, EXPLOSION.shardRadiusMax) * size;
        this.emitDebris(
          x + randRange(-0.15, 0.15) * R,
          y + randRange(-0.15, 0.1) * R,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed - randRange(30, 90),
          EXPLOSION.shardGravity,
          EXPLOSION.shardDrag,
          randRange(EXPLOSION.shardLifeMinMs, EXPLOSION.shardLifeMaxMs),
          r0,
          r0 * EXPLOSION.shardShrink,
          0.95,
          EXPLOSION.shardFadeStart,
          pickColor(palette.shards),
          randRange(0, Math.PI * 2),
          randRange(EXPLOSION.debrisAngularSpeedMin, EXPLOSION.debrisAngularSpeedMax),
        );
      }
    }

    // Электричество: зигзаги молний (ADD) из пула lightning.
    if (palette.lightningBolts && palette.lightning.length > 0) {
      for (let i = 0; i < EXPLOSION.lightningCount; i += 1) {
        const angle = (Math.PI * 2 * i) / EXPLOSION.lightningCount + randRange(-0.5, 0.5);
        const length =
          R * randRange(EXPLOSION.lightningLengthMinFrac, EXPLOSION.lightningLengthMaxFrac);
        this.emitLightning(
          x,
          y,
          angle,
          length,
          EXPLOSION.lightningWidth,
          pickColor(palette.lightning),
          randRange(EXPLOSION.lightningLifeMinMs, EXPLOSION.lightningLifeMaxMs),
          0.95,
        );
      }
    }
  }

  /**
   * Всплывающий жирный урон: 3 градации по величине/криту (8.md §5) и +N для лечения.
   * Стиль/размер/тень меняются у переиспользуемого текста пула и сбрасываются
   * при следующем использовании слота; крит получает вспышку и подпись «КРИТ!».
   */
  damageText(
    x: number,
    y: number,
    damage: number,
    kind: 'normal' | 'crit' | 'heal' = 'normal',
  ): void {
    if (this.destroyed) return;
    const slot = this.acquireSlot(this.damageTexts);
    const amount = Number.isFinite(damage) ? Math.max(0, Math.round(damage)) : 0;
    const spec = resolveDamageTextSpec(amount, kind);
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = 0;
    slot.lifeMs = DAMAGE_TEXT.lifeMs;
    slot.x = x;
    slot.y = y;
    slot.risePx = spec.risePx;
    slot.popPeak = spec.popPeak;

    obj.setText(buildDamageText(amount, kind));
    this.applyDamageTextStyle(obj, spec);
    obj.setPosition(x, y);
    obj.setScale(DAMAGE_TEXT.scaleStart);
    obj.setAlpha(1);
    obj.setActive(true);
    obj.setVisible(true);

    if (spec.flash) {
      this.emitFlash(
        x,
        y,
        DAMAGE_FLASH.startRadius,
        DAMAGE_FLASH.endRadius,
        DAMAGE_FLASH.lifeMs,
        DAMAGE_FLASH.alpha,
        PARTICLE_COLORS.white,
      );
    }
  }

  /** Применяет стиль градации к тексту пула; сбрасывает тень/обводку при переиспользовании. */
  private applyDamageTextStyle(obj: Phaser.GameObjects.Text, spec: DamageTextSpec): void {
    obj.setFontSize(spec.fontSize);
    obj.setColor(spec.color);
    obj.setStroke(DAMAGE_TEXT_COLORS.stroke, spec.strokeThickness);
    if (spec.shadowEnabled) {
      obj.setShadow(
        spec.shadowOffsetX,
        spec.shadowOffsetY,
        DAMAGE_TEXT_COLORS.shadow,
        spec.shadowBlur,
        true,
        true,
      );
    } else {
      obj.setShadow(0, 0, DAMAGE_TEXT_COLORS.shadow, 0, false, false);
    }
  }

  /** Короткий всплывающий текст подбора (лечение, оружие, утилита). */
  pickupText(x: number, y: number, text: string, color?: string): void {
    if (this.destroyed) return;
    const slot = this.acquireSlot(this.pickupTexts);
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = 0;
    slot.lifeMs = PICKUP_TEXT.lifeMs;
    slot.x = x;
    slot.y = y;
    slot.risePx = PICKUP_TEXT.risePx;

    obj.setText(text);
    obj.setColor(color ?? TEXT_COLORS.pickupFallback);
    obj.setPosition(x, y);
    obj.setScale(PICKUP_TEXT.scaleStart);
    obj.setAlpha(1);
    obj.setActive(true);
    obj.setVisible(true);
  }

  /** Всплеск кислоты: расширяющееся кольцо (2.6x за 460 мс) + 8 капель по дуге. */
  acidSplash(x: number, y: number): void {
    if (this.destroyed) return;

    this.emitRing(
      x,
      y,
      ACID.ringBaseScale,
      ACID.ringBaseScale * ACID.ringScaleMultiplier,
      0,
      ACID.ringLifeMs,
      ACID.ringAlpha,
      PARTICLE_COLORS.acidRing,
      ACID.ringFinalStrokePx,
    );
    this.emitRing(
      x,
      y,
      ACID.innerRingStartScale,
      ACID.innerRingStartScale * ACID.ringScaleMultiplier,
      ACID.innerRingDelayMs,
      ACID.innerRingLifeMs,
      ACID.innerRingAlpha,
      PARTICLE_COLORS.acidRingLight,
      ACID.innerRingFinalStrokePx,
    );

    for (let i = 0; i < ACID.dropCount; i += 1) {
      const angle = randRange(-Math.PI * 0.9, -Math.PI * 0.1);
      const speed = randRange(ACID.dropSpeedMin, ACID.dropSpeedMax);
      const r0 = randRange(ACID.dropRadiusMin, ACID.dropRadiusMax);
      this.emitParticle(
        x + randRange(-ACID.dropSpreadX, ACID.dropSpreadX),
        y + randRange(-4, 0),
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        ACID.dropGravity,
        ACID.dropDrag,
        0,
        randRange(ACID.dropLifeMinMs, ACID.dropLifeMaxMs),
        r0,
        r0 * ACID.dropShrink,
        ACID.dropAlpha,
        ACID.dropFadeStart,
        i % 2 === 0 ? PARTICLE_COLORS.acidDropMain : PARTICLE_COLORS.acidDropLight,
      );
    }
  }

  /** Зелёный всплеск ремонта (Ремкомплект): кольцо + частицы, поднимающиеся вверх. */
  repairBurst(x: number, y: number): void {
    if (this.destroyed) return;

    this.emitRing(
      x,
      y,
      REPAIR.ringStartScale,
      REPAIR.ringEndScale,
      0,
      REPAIR.ringLifeMs,
      REPAIR.ringAlpha,
      PARTICLE_COLORS.heal[1],
      REPAIR.ringFinalStrokePx,
    );
    for (let i = 0; i < REPAIR.particleCount; i += 1) {
      const angle = randRange(-Math.PI * 0.95, -Math.PI * 0.05);
      const speed = randRange(REPAIR.particleSpeedMin, REPAIR.particleSpeedMax);
      const r0 = randRange(REPAIR.particleRadiusMin, REPAIR.particleRadiusMax);
      this.emitParticle(
        x + randRange(-REPAIR.particleSpreadX, REPAIR.particleSpreadX),
        y + randRange(-6, 6),
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        REPAIR.particleGravity,
        REPAIR.particleDrag,
        0,
        randRange(REPAIR.particleLifeMinMs, REPAIR.particleLifeMaxMs),
        r0,
        r0 * 0.45,
        REPAIR.particleAlpha,
        REPAIR.particleFadeStart,
        PARTICLE_COLORS.heal[i % PARTICLE_COLORS.heal.length],
      );
    }
  }

  /** Голубой ледяной всплеск заморозки: кольцо + поднимающиеся снежинки-частицы. */
  iceBurst(x: number, y: number): void {
    if (this.destroyed) return;

    this.emitRing(
      x,
      y,
      ICE.ringStartScale,
      ICE.ringEndScale,
      0,
      ICE.ringLifeMs,
      ICE.ringAlpha,
      PARTICLE_COLORS.iceRing,
      ICE.ringFinalStrokePx,
    );
    for (let i = 0; i < ICE.particleCount; i += 1) {
      const angle = randRange(-Math.PI, 0);
      const speed = randRange(ICE.particleSpeedMin, ICE.particleSpeedMax);
      const r0 = randRange(ICE.particleRadiusMin, ICE.particleRadiusMax);
      this.emitParticle(
        x + randRange(-ICE.particleSpreadX, ICE.particleSpreadX),
        y + randRange(-8, 8),
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        ICE.particleGravity,
        ICE.particleDrag,
        0,
        randRange(ICE.particleLifeMinMs, ICE.particleLifeMaxMs),
        r0,
        r0 * 0.35,
        ICE.particleAlpha,
        ICE.particleFadeStart,
        PARTICLE_COLORS.iceShards[i % PARTICLE_COLORS.iceShards.length],
      );
    }
  }

  /** Облачко пыли при приземлении танка: 4–6 светлых кружков влево/вправо из-под гусениц. */
  landingDust(x: number, y: number): void {
    if (this.destroyed) return;
    const count =
      TANK_DUST.countMin +
      Math.floor(Math.random() * (TANK_DUST.countMax - TANK_DUST.countMin + 1));
    for (let i = 0; i < count; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const r0 = randRange(TANK_DUST.radiusMin, TANK_DUST.radiusMax);
      this.emitParticle(
        x + side * randRange(TANK_DUST.spreadMinPx, TANK_DUST.spreadMaxPx),
        y - randRange(0, 4),
        side * randRange(TANK_DUST.driftSpeedMin, TANK_DUST.driftSpeedMax),
        -randRange(TANK_DUST.liftMin, TANK_DUST.liftMax),
        TANK_DUST.gravity,
        TANK_DUST.drag,
        0,
        randRange(TANK_DUST.lifeMinMs, TANK_DUST.lifeMaxMs),
        r0,
        r0 * randRange(TANK_DUST.growMin, TANK_DUST.growMax),
        randRange(TANK_DUST.alphaMin, TANK_DUST.alphaMax),
        TANK_DUST.fadeStart,
        pickColor(PARTICLE_COLORS.lightDust),
      );
    }
  }

  /** Тонкий след пыли из-под гусениц в полёте; троттлинг внутри, можно звать каждый кадр. */
  tankAirTrail(x: number, y: number): void {
    if (this.destroyed) return;
    if (this.nowMs - this.lastAirTrailMs < TANK_DUST.trailThrottleMs) return;
    this.lastAirTrailMs = this.nowMs;
    const r0 = randRange(TANK_DUST.trailRadiusMin, TANK_DUST.trailRadiusMax);
    this.emitParticle(
      x + randRange(-10, 10),
      y - randRange(0, 6),
      randRange(-18, 18),
      randRange(-12, 14),
      TANK_DUST.gravity,
      TANK_DUST.drag,
      0,
      TANK_DUST.trailLifeMs,
      r0,
      r0 * TANK_DUST.trailGrow,
      randRange(TANK_DUST.trailAlphaMin, TANK_DUST.trailAlphaMax),
      TANK_DUST.trailFadeStart,
      pickColor(PARTICLE_COLORS.lightDust),
    );
  }

  /** Быстрый яркий трейсер хитскана: alpha 0.85 -> 0 за 140 мс. */
  tracer(x1: number, y1: number, x2: number, y2: number): void {
    if (this.destroyed) return;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.max(1, Math.hypot(dx, dy));
    const slot = this.acquireSlot(this.tracers);
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = 0;
    slot.lifeMs = TRACER.durationMs;
    slot.alpha0 = TRACER.alpha;

    // Rectangle 1×2 px: origin в центре, position — середина отрезка, scaleX — длина.
    obj.setPosition((x1 + x2) / 2, (y1 + y2) / 2);
    obj.setRotation(Math.atan2(dy, dx));
    obj.setScale(length / TRACER.baseWidth, 1);
    obj.setAlpha(TRACER.alpha);
    obj.setActive(true);
    obj.setVisible(true);
  }

  /** Безопасно уничтожает все пуловые объекты (переживает shutdown/restart сцены). */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.activeCalloutSlot = null;
    this.activeCalloutKind = null;
    this.destroyPool(this.particles);
    this.destroyPool(this.debris);
    this.destroyPool(this.sparks);
    this.destroyPool(this.flashes);
    this.destroyPool(this.rings);
    this.destroyPool(this.lightnings);
    this.destroyPool(this.damageTexts);
    this.destroyPool(this.pickupTexts);
    this.destroyPool(this.callouts);
    this.destroyPool(this.tracers);
    this.destroyPool(this.shells);
  }

  // --------------------------------------------------------------------------
  // Создание пулов (единственное место с scene.add.*)
  // --------------------------------------------------------------------------

  private createParticlePool(): ParticleSlot[] {
    const pool: ParticleSlot[] = [];
    for (let i = 0; i < POOL_SIZES.particles; i += 1) {
      const obj = this.scene.add
        .circle(0, 0, PARTICLE_BASE_RADIUS, PARTICLE_COLORS.white, 1)
        .setDepth(DEPTH.VFX)
        .setAlpha(0)
        .setActive(false)
        .setVisible(false);
      pool.push({
        active: false,
        ageMs: 0,
        obj,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        gravity: 0,
        drag: 0,
        lifeMs: 1,
        r0: 1,
        r1: 1,
        aspect: 1,
        alpha0: 1,
        fadeStart: 0,
        colorStage: -1,
        pulseGrow: false,
        colorSet: null,
      });
    }
    return pool;
  }

  private createDebrisPool(): DebrisSlot[] {
    const pool: DebrisSlot[] = [];
    for (let i = 0; i < POOL_SIZES.debris; i += 1) {
      const points = DEBRIS_SHAPES[i % DEBRIS_SHAPES.length];
      const obj = this.scene.add
        .polygon(0, 0, points, PARTICLE_COLORS.dust[0], 1)
        .setOrigin(0.5, 0.5)
        .setDepth(DEPTH.VFX)
        .setAlpha(0)
        .setActive(false)
        .setVisible(false);
      pool.push({
        active: false,
        ageMs: 0,
        obj,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        gravity: 0,
        drag: 0,
        lifeMs: 1,
        r0: 1,
        r1: 1,
        rotation: 0,
        angularVelocity: 0,
        alpha0: 1,
        fadeStart: 0,
      });
    }
    return pool;
  }

  private createSparkPool(): SparkSlot[] {
    const pool: SparkSlot[] = [];
    for (let i = 0; i < POOL_SIZES.sparks; i += 1) {
      const obj = this.scene.add
        .circle(0, 0, PARTICLE_BASE_RADIUS, PARTICLE_COLORS.white, 1)
        .setDepth(DEPTH.VFX)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setActive(false)
        .setVisible(false);
      pool.push({
        active: false,
        ageMs: 0,
        obj,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        gravity: 0,
        drag: 0,
        lifeMs: 1,
        r0: 1,
        r1: 1,
        aspect: 1,
        alpha0: 1,
        fadeStart: 0,
      });
    }
    return pool;
  }

  private createFlashPool(): FlashSlot[] {
    const pool: FlashSlot[] = [];
    for (let i = 0; i < POOL_SIZES.flashes; i += 1) {
      const obj = this.scene.add
        .circle(0, 0, PARTICLE_BASE_RADIUS, PARTICLE_COLORS.white, 1)
        .setDepth(DEPTH.OVERLAY_FX)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setActive(false)
        .setVisible(false);
      pool.push({
        active: false,
        ageMs: 0,
        obj,
        lifeMs: 1,
        r0: 1,
        r1: 1,
        alpha0: 1,
      });
    }
    return pool;
  }

  private createRingPool(): RingSlot[] {
    const pool: RingSlot[] = [];
    for (let i = 0; i < POOL_SIZES.rings; i += 1) {
      const obj = this.scene.add
        .circle(0, 0, RING_BASE_RADIUS)
        .setDepth(DEPTH.VFX)
        .setStrokeStyle(1, PARTICLE_COLORS.white, 1)
        .setAlpha(0)
        .setActive(false)
        .setVisible(false);
      pool.push({
        active: false,
        ageMs: 0,
        obj,
        lifeMs: 1,
        scale0: 1,
        scale1: 1,
        alpha0: 1,
      });
    }
    return pool;
  }

  private createLightningPool(): LightningSlot[] {
    const pool: LightningSlot[] = [];
    for (let i = 0; i < POOL_SIZES.lightning; i += 1) {
      const obj = this.scene.add
        .graphics()
        .setDepth(DEPTH.OVERLAY_FX)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setActive(false)
        .setVisible(false);
      pool.push({
        active: false,
        ageMs: 0,
        obj,
        lifeMs: 1,
        alpha0: 1,
      });
    }
    return pool;
  }

  private createTextPool(damage: boolean): TextSlot[] {
    const pool: TextSlot[] = [];
    const count = damage ? POOL_SIZES.damageTexts : POOL_SIZES.pickupTexts;
    const damageSpec = resolveDamageTextSpec(0, 'normal');
    const style = damage
      ? textStyle(damageSpec.fontSize, damageSpec.color, {
          stroke: DAMAGE_TEXT_COLORS.stroke,
          strokeThickness: damageSpec.strokeThickness,
        })
      : textStyle(PICKUP_TEXT.fontSize, TEXT_COLORS.pickupFallback, {
          stroke: TEXT_COLORS.stroke,
          strokeThickness: PICKUP_TEXT.strokeThickness,
        });
    for (let i = 0; i < count; i += 1) {
      const obj = this.scene.add
        .text(0, 0, '', style)
        .setOrigin(0.5)
        .setDepth(DEPTH.OVERLAY_FX)
        .setActive(false)
        .setVisible(false);
      pool.push({
        active: false,
        ageMs: 0,
        obj,
        x: 0,
        y: 0,
        lifeMs: 1,
        risePx: 0,
        popPeak: 0,
      });
    }
    return pool;
  }

  private createTracerPool(): TracerSlot[] {
    const pool: TracerSlot[] = [];
    for (let i = 0; i < POOL_SIZES.tracers; i += 1) {
      const obj = this.scene.add
        .rectangle(0, 0, TRACER.baseWidth, TRACER.thicknessPx, PARTICLE_COLORS.tracer, 1)
        .setOrigin(0.5, 0.5)
        .setDepth(DEPTH.PROJECTILE + 1)
        .setAlpha(0)
        .setActive(false)
        .setVisible(false);
      pool.push({
        active: false,
        ageMs: 0,
        obj,
        lifeMs: 1,
        alpha0: 1,
      });
    }
    return pool;
  }

  private createCalloutPool(): TextSlot[] {
    const pool: TextSlot[] = [];
    const style = textStyle(CALLOUT.fontSize, TEXT_COLORS.damage, {
      stroke: TEXT_COLORS.stroke,
      strokeThickness: CALLOUT.strokeThickness,
    });
    for (let i = 0; i < POOL_SIZES.callouts; i += 1) {
      const obj = this.scene.add
        .text(0, 0, '', style)
        .setOrigin(0.5)
        .setDepth(DEPTH.OVERLAY_FX + 1)
        .setActive(false)
        .setVisible(false);
      pool.push({
        active: false,
        ageMs: 0,
        obj,
        x: 0,
        y: 0,
        lifeMs: 1,
        risePx: 0,
        popPeak: 0,
      });
    }
    return pool;
  }

  private createShellPool(): ShellSlot[] {
    const pool: ShellSlot[] = [];
    for (let i = 0; i < POOL_SIZES.shells; i += 1) {
      const obj = this.scene.add
        .rectangle(0, 0, SHELL.width, SHELL.height, PARTICLE_COLORS.shell, 1)
        .setOrigin(0.5, 0.5)
        .setDepth(DEPTH.VFX)
        .setAlpha(0)
        .setActive(false)
        .setVisible(false);
      pool.push({
        active: false,
        ageMs: 0,
        obj,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        gravity: 0,
        rotation: 0,
        angularVelocity: 0,
        lifeMs: 1,
        alpha0: 1,
        fadeStart: 0,
      });
    }
    return pool;
  }

  // --------------------------------------------------------------------------
  // Внутренние эмиттеры (только переиспользование слотов, без создания объектов)
  // --------------------------------------------------------------------------

  /** Берёт свободный слот, а если пул исчерпан — самый старый активный (макс. ageMs). */
  private acquireSlot<T extends PoolSlotBase>(slots: readonly T[]): T {
    let oldest = slots[0];
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      if (!slot.active) return slot;
      if (slot.ageMs > oldest.ageMs) oldest = slot;
    }
    return oldest;
  }

  private deactivate(slot: PoolSlotBase): void {
    slot.active = false;
    slot.ageMs = 0;
    const obj = slot.obj;
    if (obj && obj.scene) {
      obj.setActive(false);
      obj.setVisible(false);
    }
  }

  // Универсальная круглая частица: слот particles.
  private emitParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity: number,
    drag: number,
    delayMs: number,
    lifeMs: number,
    r0: number,
    r1: number,
    alpha0: number,
    fadeStart: number,
    color: number,
  ): ParticleSlot {
    const slot = this.acquireSlot(this.particles);
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = -delayMs;
    slot.lifeMs = Math.max(1, lifeMs);
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.gravity = gravity;
    slot.drag = drag;
    slot.r0 = r0;
    slot.r1 = r1;
    slot.aspect = 1;
    slot.alpha0 = alpha0;
    slot.fadeStart = fadeStart;
    slot.colorStage = -1;
    slot.pulseGrow = false;
    slot.colorSet = null;

    const scale = r0 / PARTICLE_BASE_RADIUS;
    obj.setPosition(x, y);
    obj.setRotation(0);
    obj.setFillStyle(color, 1);
    obj.setScale(scale, scale);
    // Частицы с задержкой стартуют невидимыми (alpha 0), пока ageMs < 0.
    obj.setAlpha(delayMs > 0 ? 0 : alpha0);
    obj.setActive(true);
    obj.setVisible(true);
    return slot;
  }

  // Угловатый кусочек осыпи: слот debris.
  private emitDebris(
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity: number,
    drag: number,
    lifeMs: number,
    r0: number,
    r1: number,
    alpha0: number,
    fadeStart: number,
    color: number,
    rotation: number,
    angularVelocity: number,
  ): void {
    const slot = this.acquireSlot(this.debris);
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = 0;
    slot.lifeMs = Math.max(1, lifeMs);
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.gravity = gravity;
    slot.drag = drag;
    slot.r0 = r0;
    slot.r1 = r1;
    slot.rotation = rotation;
    slot.angularVelocity = angularVelocity;
    slot.alpha0 = alpha0;
    slot.fadeStart = fadeStart;

    obj.setPosition(x, y);
    obj.setRotation(rotation);
    obj.setFillStyle(color, 1);
    obj.setScale(r0, r0);
    obj.setAlpha(alpha0);
    obj.setActive(true);
    obj.setVisible(true);
  }

  // Аддитивная искра: слот sparks. Вытянута вдоль вектора скорости (rotation + aspect).
  private emitSpark(
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity: number,
    drag: number,
    lifeMs: number,
    r0: number,
    r1: number,
    alpha0: number,
    fadeStart: number,
    color: number,
    aspect: number = 1,
  ): void {
    const slot = this.acquireSlot(this.sparks);
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = 0;
    slot.lifeMs = Math.max(1, lifeMs);
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.gravity = gravity;
    slot.drag = drag;
    slot.r0 = r0;
    slot.r1 = r1;
    slot.aspect = Math.max(1, aspect);
    slot.alpha0 = alpha0;
    slot.fadeStart = fadeStart;

    const scale = r0 / PARTICLE_BASE_RADIUS;
    obj.setPosition(x, y);
    if (vx !== 0 || vy !== 0) {
      obj.setRotation(Math.atan2(vy, vx));
    }
    obj.setFillStyle(color, 1);
    obj.setScale(scale * slot.aspect, scale);
    obj.setAlpha(alpha0);
    obj.setActive(true);
    obj.setVisible(true);
  }

  // Зигзаг молнии: слот lightnings (аддитивный Graphics, перерисовка только при эмите).
  private emitLightning(
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    color: number,
    lifeMs: number,
    alpha0: number,
  ): void {
    const slot = this.acquireSlot(this.lightnings);
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = 0;
    slot.lifeMs = Math.max(1, lifeMs);
    slot.alpha0 = alpha0;

    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const perpX = -dirY;
    const perpY = dirX;
    const segments = 5;
    obj.clear();
    obj.setPosition(x, y);
    obj.lineStyle(width, color, 1);
    obj.beginPath();
    obj.moveTo(0, 0);
    for (let i = 1; i <= segments; i += 1) {
      const along = (length * i) / segments;
      const jitter = i === segments ? 0 : randRange(-length * 0.16, length * 0.16);
      obj.lineTo(dirX * along + perpX * jitter, dirY * along + perpY * jitter);
    }
    obj.strokePath();
    obj.setAlpha(alpha0);
    obj.setActive(true);
    obj.setVisible(true);
  }

  // Крупная вспышка: слот flashes (аддитивная, глубина OVERLAY_FX).
  private emitFlash(
    x: number,
    y: number,
    r0: number,
    r1: number,
    lifeMs: number,
    alpha0: number,
    color: number,
  ): void {
    const slot = this.acquireSlot(this.flashes);
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = 0;
    slot.lifeMs = Math.max(1, lifeMs);
    slot.r0 = r0;
    slot.r1 = r1;
    slot.alpha0 = alpha0;

    const scale = r0 / PARTICLE_BASE_RADIUS;
    obj.setPosition(x, y);
    obj.setFillStyle(color, 1);
    obj.setScale(scale, scale);
    obj.setAlpha(alpha0);
    obj.setActive(true);
    obj.setVisible(true);
  }

  // Кольцо: слот rings. Толщина штриха задаётся так, чтобы к концу роста она была
  // равна finalStrokePx (масштабирование Arc утолщает штрих пропорционально scale).
  private emitRing(
    x: number,
    y: number,
    scale0: number,
    scale1: number,
    delayMs: number,
    lifeMs: number,
    alpha0: number,
    color: number,
    finalStrokePx: number,
  ): void {
    const slot = this.acquireSlot(this.rings);
    const obj = slot.obj;

    slot.active = true;
    slot.ageMs = -delayMs;
    slot.lifeMs = Math.max(1, lifeMs);
    slot.scale0 = scale0;
    slot.scale1 = scale1;
    slot.alpha0 = alpha0;

    const finalScale = Math.max(0.0001, scale1);
    obj.setPosition(x, y);
    obj.setStrokeStyle(finalStrokePx / finalScale, color, 1);
    obj.setScale(scale0, scale0);
    obj.setAlpha(delayMs > 0 ? 0 : alpha0);
    obj.setActive(true);
    obj.setVisible(true);
  }

  // --------------------------------------------------------------------------
  // Обновление пулов
  // --------------------------------------------------------------------------

  private updateParticles(dtMs: number): void {
    const dtSec = dtMs / 1000;
    for (let i = 0; i < this.particles.length; i += 1) {
      const slot = this.particles[i];
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      if (slot.ageMs < 0) continue; // отложенный слой ещё не стартовал
      if (slot.ageMs >= slot.lifeMs) {
        this.deactivate(slot);
        continue;
      }

      const t = slot.ageMs / slot.lifeMs;
      slot.x += slot.vx * dtSec;
      slot.y += slot.vy * dtSec;
      slot.vy += slot.gravity * dtSec;
      if (slot.drag > 0) {
        const damp = Math.max(0, 1 - slot.drag * dtSec);
        slot.vx *= damp;
        slot.vy *= damp;
      }

      let radius: number;
      if (slot.pulseGrow) {
        // Огненный шар: растёт до r1 за fireGrowEnd, затем сжимается и исчезает.
        if (t < EXPLOSION.fireGrowEnd) {
          radius = slot.r0 + (slot.r1 - slot.r0) * easeOutQuad(t / EXPLOSION.fireGrowEnd);
        } else {
          const shrinkT = (t - EXPLOSION.fireGrowEnd) / (1 - EXPLOSION.fireGrowEnd);
          const endRadius = slot.r0 * EXPLOSION.fireShrinkFrac;
          radius = slot.r1 + (endRadius - slot.r1) * easeOutQuad(shrinkT);
        }
      } else {
        radius = slot.r0 + (slot.r1 - slot.r0) * easeOutQuad(t);
      }
      const scale = radius / PARTICLE_BASE_RADIUS;
      const obj = slot.obj;
      obj.setPosition(slot.x, slot.y);
      obj.setScale(scale * slot.aspect, scale);
      obj.setAlpha(fadeAlpha(slot.alpha0, slot.fadeStart, t));

      // Огненный шар перекрашивается по ступеням палитры стихии (3 цвета).
      if (slot.colorStage >= 0 && slot.colorSet) {
        const stage =
          t < EXPLOSION.fireColorYellowEnd ? 0 : t < EXPLOSION.fireColorOrangeEnd ? 1 : 2;
        if (stage !== slot.colorStage) {
          slot.colorStage = stage;
          obj.setFillStyle(slot.colorSet[stage] ?? slot.colorSet[0], 1);
        }
      }
    }
  }

  private updateDebris(dtMs: number): void {
    const dtSec = dtMs / 1000;
    for (let i = 0; i < this.debris.length; i += 1) {
      const slot = this.debris[i];
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      if (slot.ageMs >= slot.lifeMs) {
        this.deactivate(slot);
        continue;
      }

      const t = slot.ageMs / slot.lifeMs;
      slot.x += slot.vx * dtSec;
      slot.y += slot.vy * dtSec;
      slot.vy += slot.gravity * dtSec;
      if (slot.drag > 0) {
        const damp = Math.max(0, 1 - slot.drag * dtSec);
        slot.vx *= damp;
        slot.vy *= damp;
      }
      slot.rotation += slot.angularVelocity * dtSec;

      const radius = slot.r0 + (slot.r1 - slot.r0) * easeOutQuad(t);
      const obj = slot.obj;
      obj.setPosition(slot.x, slot.y);
      obj.setRotation(slot.rotation);
      obj.setScale(radius, radius);
      obj.setAlpha(fadeAlpha(slot.alpha0, slot.fadeStart, t));
    }
  }

  private updateSparks(dtMs: number): void {
    const dtSec = dtMs / 1000;
    for (let i = 0; i < this.sparks.length; i += 1) {
      const slot = this.sparks[i];
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      if (slot.ageMs >= slot.lifeMs) {
        this.deactivate(slot);
        continue;
      }

      const t = slot.ageMs / slot.lifeMs;
      slot.x += slot.vx * dtSec;
      slot.y += slot.vy * dtSec;
      slot.vy += slot.gravity * dtSec;
      if (slot.drag > 0) {
        const damp = Math.max(0, 1 - slot.drag * dtSec);
        slot.vx *= damp;
        slot.vy *= damp;
      }

      const radius = slot.r0 + (slot.r1 - slot.r0) * t;
      const scale = radius / PARTICLE_BASE_RADIUS;
      const obj = slot.obj;
      obj.setPosition(slot.x, slot.y);
      // Вытянутая искра всегда ориентирована вдоль текущего вектора скорости.
      if (Math.abs(slot.vx) > 0.001 || Math.abs(slot.vy) > 0.001) {
        obj.setRotation(Math.atan2(slot.vy, slot.vx));
      }
      obj.setScale(scale * slot.aspect, scale);
      obj.setAlpha(fadeAlpha(slot.alpha0, slot.fadeStart, t));
    }
  }

  private updateFlashes(dtMs: number): void {
    for (let i = 0; i < this.flashes.length; i += 1) {
      const slot = this.flashes[i];
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      if (slot.ageMs >= slot.lifeMs) {
        this.deactivate(slot);
        continue;
      }

      const t = slot.ageMs / slot.lifeMs;
      const radius = slot.r0 + (slot.r1 - slot.r0) * easeOutCubic(t);
      const scale = radius / PARTICLE_BASE_RADIUS;
      const obj = slot.obj;
      obj.setScale(scale, scale);
      obj.setAlpha(slot.alpha0 * (1 - t));
    }
  }

  private updateRings(dtMs: number): void {
    for (let i = 0; i < this.rings.length; i += 1) {
      const slot = this.rings[i];
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      if (slot.ageMs < 0) continue;
      if (slot.ageMs >= slot.lifeMs) {
        this.deactivate(slot);
        continue;
      }

      const t = slot.ageMs / slot.lifeMs;
      const scale = slot.scale0 + (slot.scale1 - slot.scale0) * easeOutCubic(t);
      const obj = slot.obj;
      obj.setScale(scale, scale);
      obj.setAlpha(slot.alpha0 * (1 - t));
    }
  }

  private updateLightnings(dtMs: number): void {
    for (let i = 0; i < this.lightnings.length; i += 1) {
      const slot = this.lightnings[i];
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      if (slot.ageMs >= slot.lifeMs) {
        this.deactivate(slot);
        continue;
      }

      const t = slot.ageMs / slot.lifeMs;
      slot.obj.setAlpha(slot.alpha0 * (1 - t));
    }
  }

  private updateFloatingTexts(slots: TextSlot[], dtMs: number, damage: boolean): void {
    const fadeStart = damage ? DAMAGE_TEXT.fadeStart : PICKUP_TEXT.fadeStart;
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      if (slot.ageMs >= slot.lifeMs) {
        this.deactivate(slot);
        continue;
      }

      const t = slot.ageMs / slot.lifeMs;
      const obj = slot.obj;
      // Подъём с ease-out: быстро в начале, плавно в конце.
      obj.setPosition(slot.x, slot.y - slot.risePx * easeOutQuad(t));
      obj.setScale(
        damage
          ? damagePopScale(slot.ageMs, slot.popPeak > 0 ? slot.popPeak : 1.2)
          : pickupPopScale(slot.ageMs),
      );
      const u = t <= fadeStart ? 0 : (t - fadeStart) / (1 - fadeStart);
      obj.setAlpha(1 - u * u);
    }
  }

  private updateCallouts(dtMs: number): void {
    for (let i = 0; i < this.callouts.length; i += 1) {
      const slot = this.callouts[i];
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      if (slot.ageMs >= slot.lifeMs) {
        const wasActive = slot === this.activeCalloutSlot;
        this.deactivate(slot);
        if (wasActive) {
          this.activeCalloutSlot = null;
          this.activeCalloutKind = null;
        }
        continue;
      }

      const t = slot.ageMs / slot.lifeMs;
      const obj = slot.obj;
      obj.setPosition(slot.x, slot.y - slot.risePx * easeOutQuad(t));
      obj.setScale(calloutPopScale(slot.ageMs));
      const u = t <= CALLOUT.fadeStart ? 0 : (t - CALLOUT.fadeStart) / (1 - CALLOUT.fadeStart);
      obj.setAlpha(1 - u * u);
    }
  }

  private updateShells(dtMs: number): void {
    const dtSec = dtMs / 1000;
    for (let i = 0; i < this.shells.length; i += 1) {
      const slot = this.shells[i];
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      if (slot.ageMs >= slot.lifeMs) {
        this.deactivate(slot);
        continue;
      }

      const t = slot.ageMs / slot.lifeMs;
      slot.x += slot.vx * dtSec;
      slot.y += slot.vy * dtSec;
      slot.vy += slot.gravity * dtSec;
      slot.rotation += slot.angularVelocity * dtSec;

      const obj = slot.obj;
      obj.setPosition(slot.x, slot.y);
      obj.setRotation(slot.rotation);
      obj.setAlpha(fadeAlpha(slot.alpha0, slot.fadeStart, t));
    }
  }

  private updateTracers(dtMs: number): void {
    for (let i = 0; i < this.tracers.length; i += 1) {
      const slot = this.tracers[i];
      if (!slot.active) continue;
      slot.ageMs += dtMs;
      if (slot.ageMs >= slot.lifeMs) {
        this.deactivate(slot);
        continue;
      }

      const t = slot.ageMs / slot.lifeMs;
      slot.obj.setAlpha(slot.alpha0 * (1 - t));
    }
  }

  // --------------------------------------------------------------------------
  // Тряска камеры и освобождение ресурсов
  // --------------------------------------------------------------------------

  private tryShake(durationMs: number, intensity: number): void {
    if (this.isShakeEnabled && !this.isShakeEnabled()) return;
    const camera = this.scene.cameras?.main;
    if (!camera) return;
    // Компенсация zoom (как в GameScene.installCameraShakeCompensation): сравниваем
    // новую интенсивность с уже идущей в тех же единицах, чтобы тяжёлый взрыв
    // (например, цепная бочка) перебивал ещё не догоревшую стандартную тряску.
    const zoom = Math.max(0.0001, camera.zoom);
    const scaledIntensity = intensity / (zoom * zoom);
    const effect = camera.shakeEffect;
    const runningIntensity = effect?.isRunning ? effect.intensity.x : 0;
    const force = !effect?.isRunning || scaledIntensity >= runningIntensity;
    camera.shake(durationMs, intensity, force);
  }

  private destroyPool(slots: PoolSlotBase[]): void {
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      slot.active = false;
      slot.ageMs = 0;
      const obj = slot.obj;
      // Если сцена уже начала shutdown, объект мог быть уничтожен (scene === undefined).
      if (!obj || !obj.scene) continue;
      if (obj.active) obj.setActive(false);
      obj.setVisible(false);
      obj.destroy();
    }
    slots.length = 0;
  }
}
