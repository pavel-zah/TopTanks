// Фон TopTanks в стиле Tank Stars: градиентное небо без шва, мягкие облака,
// холмы кривыми Безье, приглушённые силуэты и характерный декор 8 биомов.
// Вся статика рисуется один раз в CanvasTexture; update() только двигает слои.

import type Phaser from 'phaser';
// Логический мир боя шире дизайн-сетки HUD (GAME): камера показывает окно CAMERA_VIEW.width.
import { GAME, WORLD_WIDTH } from '../game/constants';
import { BIOMES } from '../game/biomesConfig';
import type { BiomeConfig } from '../game/biomesConfig';
import { computeCameraViewRect } from '../game/view/viewportLayout';
import { DEPTH } from '../ui/theme';

const TAU = Math.PI * 2;

// Уникальные ключи текстур этого модуля: при рестарте/смене биома старые удаляются.
let backgroundTextureSequence = 0;

// Горизонтальный запас текстур холмов, чтобы параллакс не открывал край слоя.
const HILLS_OVERSCAN = 32;
const HILLS_TEXTURE_WIDTH = WORLD_WIDTH + HILLS_OVERSCAN * 2;

// --- Небо ---
const SKY_MID_STOP = 0.46;
const HORIZON_GLOW = {
  xRatio: 0.5,
  yRatio: 0.68,
  radius: 560,
  squashY: 0.55,
  alpha: 0.5,
  midStop: 0.55,
  midAlphaFactor: 0.35,
} as const;
const SUN = {
  xRatio: 0.78,
  yRatio: 0.22,
  glowRadius: 118,
  glowAlpha: 0.22,
  coreRadius: 34,
  coreAlpha: 0.42,
} as const;

// --- Облака ---
const CLOUD_DRIFT_PX_PER_FRAME = 0.15;
const REFERENCE_FPS = 60;
const CLOUD_BASE_SPEED_PX_PER_SEC = CLOUD_DRIFT_PX_PER_FRAME * REFERENCE_FPS;
const CLOUD_TOP_ALPHA = 0.55;
const CLOUD_MID_STOP = 0.55;
const CLOUD_MID_ALPHA = 0.9;
const CLOUD_FLAT_BOTTOM_RADIUS = 6;
const MAX_FRAME_DT_MS = 100;

interface CloudBump {
  readonly x: number;
  readonly y: number;
  readonly radiusX: number;
  readonly radiusY: number;
}

interface CloudShape {
  readonly width: number;
  readonly height: number;
  readonly bottomY: number;
  readonly base: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly bumps: readonly CloudBump[];
}

// Вытянутые плоские снизу силуэты: скруглённое основание + мягкие верхние бугры.
const CLOUD_SHAPES: readonly CloudShape[] = [
  {
    width: 240,
    height: 90,
    bottomY: 80,
    base: { x: 12, y: 54, width: 216, height: 26 },
    bumps: [
      { x: 70, y: 56, radiusX: 38, radiusY: 20 },
      { x: 116, y: 44, radiusX: 44, radiusY: 28 },
      { x: 164, y: 52, radiusX: 40, radiusY: 24 },
      { x: 200, y: 62, radiusX: 26, radiusY: 16 },
    ],
  },
  {
    width: 280,
    height: 98,
    bottomY: 88,
    base: { x: 14, y: 58, width: 252, height: 30 },
    bumps: [
      { x: 64, y: 62, radiusX: 40, radiusY: 20 },
      { x: 114, y: 48, radiusX: 46, radiusY: 30 },
      { x: 176, y: 46, radiusX: 50, radiusY: 32 },
      { x: 228, y: 60, radiusX: 36, radiusY: 20 },
    ],
  },
  {
    width: 190,
    height: 72,
    bottomY: 64,
    base: { x: 10, y: 44, width: 170, height: 20 },
    bumps: [
      { x: 50, y: 46, radiusX: 30, radiusY: 16 },
      { x: 96, y: 36, radiusX: 38, radiusY: 22 },
      { x: 142, y: 46, radiusX: 30, radiusY: 16 },
    ],
  },
];

interface CloudSpec {
  readonly shapeIndex: number;
  readonly startX: number;
  readonly y: number;
  readonly alpha: number;
  readonly scale: number;
  readonly speedFactor: number;
}

// 4–8 облаков на разной высоте и по всей ширине мира (alpha 0.15–0.25).
const CLOUD_SPECS: readonly CloudSpec[] = [
  { shapeIndex: 0, startX: 120, y: 92, alpha: 0.22, scale: 1.05, speedFactor: 1.0 },
  { shapeIndex: 1, startX: 520, y: 176, alpha: 0.16, scale: 0.78, speedFactor: 0.85 },
  { shapeIndex: 2, startX: 860, y: 128, alpha: 0.2, scale: 1.1, speedFactor: 1.1 },
  { shapeIndex: 1, startX: 1240, y: 54, alpha: 0.18, scale: 0.7, speedFactor: 0.9 },
  { shapeIndex: 0, startX: 1560, y: 226, alpha: 0.15, scale: 0.8, speedFactor: 1.05 },
  { shapeIndex: 2, startX: 1880, y: 112, alpha: 0.2, scale: 1.0, speedFactor: 1.0 },
  { shapeIndex: 1, startX: 2150, y: 190, alpha: 0.17, scale: 0.72, speedFactor: 0.92 },
  { shapeIndex: 0, startX: 2320, y: 74, alpha: 0.2, scale: 0.95, speedFactor: 1.08 },
];

// --- Холмы и силуэты ---
interface HillAnchor {
  readonly x: number;
  readonly y: number;
}

// Дальний слой: две гряды мягких холмов (задняя чуть светлее, ближе к дымке).
const FAR_BACK_SKY_MIX = 0.26;
const FAR_BACK_ANCHORS: readonly HillAnchor[] = [
  { x: -HILLS_OVERSCAN, y: 448 },
  { x: 90, y: 430 },
  { x: 230, y: 392 },
  { x: 390, y: 420 },
  { x: 560, y: 378 },
  { x: 740, y: 410 },
  { x: 930, y: 384 },
  { x: 1120, y: 422 },
  { x: 1310, y: 394 },
  { x: 1500, y: 416 },
  { x: 1680, y: 380 },
  { x: 1860, y: 410 },
  { x: 2040, y: 392 },
  { x: 2210, y: 422 },
  { x: 2360, y: 404 },
  { x: WORLD_WIDTH + HILLS_OVERSCAN, y: 426 },
];
const FAR_FRONT_ANCHORS: readonly HillAnchor[] = [
  { x: -HILLS_OVERSCAN, y: 474 },
  { x: 110, y: 452 },
  { x: 290, y: 474 },
  { x: 470, y: 442 },
  { x: 670, y: 468 },
  { x: 880, y: 446 },
  { x: 1090, y: 474 },
  { x: 1290, y: 452 },
  { x: 1490, y: 470 },
  { x: 1690, y: 446 },
  { x: 1890, y: 472 },
  { x: 2080, y: 452 },
  { x: 2250, y: 470 },
  { x: WORLD_WIDTH + HILLS_OVERSCAN, y: 470 },
];

// Ближний слой: гряда у горизонта (terrain baseline ≈ 505) + силуэты.
const NEAR_RIDGE_ANCHORS: readonly HillAnchor[] = [
  { x: -HILLS_OVERSCAN, y: 486 },
  { x: 120, y: 470 },
  { x: 300, y: 488 },
  { x: 500, y: 462 },
  { x: 720, y: 482 },
  { x: 930, y: 464 },
  { x: 1150, y: 486 },
  { x: 1380, y: 468 },
  { x: 1600, y: 484 },
  { x: 1820, y: 462 },
  { x: 2040, y: 482 },
  { x: 2230, y: 468 },
  { x: WORLD_WIDTH + HILLS_OVERSCAN, y: 482 },
];
const NEAR_RIDGE_GRADIENT_TOP_Y = 460;
const NEAR_RIDGE_BOTTOM_SKY_MIX = 0.22;

interface BushSpec {
  readonly x: number;
  readonly baseY: number;
  readonly width: number;
  readonly height: number;
}

const NEAR_BUSHES: readonly BushSpec[] = [
  { x: 70, baseY: 520, width: 78, height: 26 },
  { x: 280, baseY: 512, width: 90, height: 30 },
  { x: 475, baseY: 518, width: 62, height: 22 },
  { x: 705, baseY: 514, width: 88, height: 28 },
  { x: 930, baseY: 520, width: 70, height: 24 },
  { x: 1155, baseY: 516, width: 92, height: 30 },
  { x: 1380, baseY: 520, width: 66, height: 22 },
  { x: 1600, baseY: 514, width: 86, height: 28 },
  { x: 1800, baseY: 520, width: 74, height: 24 },
  { x: 2020, baseY: 516, width: 90, height: 30 },
  { x: 2220, baseY: 522, width: 72, height: 24 },
  { x: 2370, baseY: 520, width: 58, height: 22 },
];

interface BushLobe {
  readonly offsetXRatio: number;
  readonly centerRatio: number;
  readonly radiusXRatio: number;
  readonly radiusYRatio: number;
}

const BUSH_LOBES: readonly BushLobe[] = [
  { offsetXRatio: 0, centerRatio: 0.5, radiusXRatio: 0.32, radiusYRatio: 0.5 },
  { offsetXRatio: -0.22, centerRatio: 0.38, radiusXRatio: 0.26, radiusYRatio: 0.38 },
  { offsetXRatio: 0.22, centerRatio: 0.36, radiusXRatio: 0.28, radiusYRatio: 0.4 },
];
const BUSH_HILLS_NEAR_MIX = 0.45;

// Столбы ЛЭП с провисающими проводами (используются на Тактическом Полигоне).
const POWER_POLE_XS = [560, 1180, 1800] as const;
const POLE_BASE_Y = 536;
const POLE_HEIGHT = 136;
const POLE_TOP_Y = POLE_BASE_Y - POLE_HEIGHT;
const POLE_SHAFT_WIDTH_TOP = 4;
const POLE_SHAFT_WIDTH_BOTTOM = 6;
const POLE_CROSSARM_OFFSET_Y = 22;
const POLE_CROSSARM_WIDTH = 50;
const POLE_CROSSARM_HEIGHT = 4;
const POLE_INSULATOR_WIDTH = 3;
const POLE_INSULATOR_HEIGHT = 8;
const POLE_CAP_RADIUS = 2.5;
const POLE_SKY_MIX = 0.2;

interface WireAnchor {
  readonly xOffset: number;
  readonly yOffset: number;
}

const WIRE_X_OFFSET = 20;
const WIRE_CENTER_Y_OFFSET = 8;
const WIRE_ANCHORS: readonly WireAnchor[] = [
  { xOffset: -WIRE_X_OFFSET, yOffset: POLE_CROSSARM_OFFSET_Y },
  { xOffset: 0, yOffset: WIRE_CENTER_Y_OFFSET },
  { xOffset: WIRE_X_OFFSET, yOffset: POLE_CROSSARM_OFFSET_Y },
];
const WIRE_SAG_PX = 20;
const WIRE_LINE_WIDTH = 1.4;
const WIRE_ALPHA = 0.75;

// --- Параллакс ---
const FAR_PARALLAX_FACTOR = 0.15;
const NEAR_PARALLAX_FACTOR = 0.35;
const FALLBACK_SHAKE_FREQ_X = 0.05;
const FALLBACK_SHAKE_FREQ_Y = 0.067;

// Узкий интерфейс к внутренним полям Phaser Shake: в d.ts их нет,
// но именно ими камера реально смещает матрицу при тряске.
interface ShakeEffectInternals {
  readonly isRunning: boolean;
  readonly progress: number;
  readonly intensity?: { readonly x: number; readonly y: number } | null;
  readonly _offsetX?: number;
  readonly _offsetY?: number;
}

interface CloudState {
  readonly image: Phaser.GameObjects.Image;
  readonly baseY: number;
  readonly width: number;
  readonly speedPxPerSec: number;
  driftX: number;
}

// --- Хелперы цвета ---

interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

function parseHex(hex: string): Rgb {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return {
    r: (value >> 16) & 0xff,
    g: (value >> 8) & 0xff,
    b: value & 0xff,
  };
}

// '#rrggbb' + альфа -> строка rgba() для canvas 2D.
function rgba(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Смешивает два '#rrggbb' цвета: t=0 — первый, t=1 — второй.
function mixHex(hexA: string, hexB: string, t: number): string {
  const k = Math.min(Math.max(t, 0), 1);
  const a = parseHex(hexA);
  const b = parseHex(hexB);
  const channel = (from: number, to: number): string =>
    Math.round(from + (to - from) * k)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(a.r, b.r)}${channel(a.g, b.g)}${channel(a.b, b.b)}`;
}

/** Детерминированный PRNG (mulberry32) для звёзд/силуэтов: фон не мигает. */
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

// --- Отрисовка статики: небо и детали биомов ---

function drawSky(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const width = WORLD_WIDTH;
  const height = GAME.height;
  const sky = biome.sky;

  // Плавный вертикальный градиент без горизонтального шва.
  const skyGradient = ctx.createLinearGradient(0, 0, 0, height);
  skyGradient.addColorStop(0, sky.skyTop);
  skyGradient.addColorStop(SKY_MID_STOP, sky.skyMid);
  skyGradient.addColorStop(1, sky.skyBottom);
  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, width, height);

  // Мягкая радиальная подсветка у горизонта (нижняя треть).
  ctx.save();
  ctx.translate(width * HORIZON_GLOW.xRatio, height * HORIZON_GLOW.yRatio);
  ctx.scale(1, HORIZON_GLOW.squashY);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, HORIZON_GLOW.radius);
  glow.addColorStop(0, rgba(sky.horizonGlow, HORIZON_GLOW.alpha));
  glow.addColorStop(
    HORIZON_GLOW.midStop,
    rgba(sky.horizonGlow, HORIZON_GLOW.alpha * HORIZON_GLOW.midAlphaFactor),
  );
  glow.addColorStop(1, rgba(sky.horizonGlow, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, HORIZON_GLOW.radius, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Мягкое солнце/луна низкой прозрачности: широкое свечение + деликатное ядро.
  const sunX = width * SUN.xRatio;
  const sunY = height * SUN.yRatio;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, SUN.glowRadius);
  sunGlow.addColorStop(0, rgba(sky.sun, SUN.glowAlpha));
  sunGlow.addColorStop(1, rgba(sky.sun, 0));
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, SUN.glowRadius, 0, TAU);
  ctx.fill();

  const sunCore = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, SUN.coreRadius);
  sunCore.addColorStop(0, rgba(sky.sun, SUN.coreAlpha));
  sunCore.addColorStop(1, rgba(sky.sun, 0));
  ctx.fillStyle = sunCore;
  ctx.beginPath();
  ctx.arc(sunX, sunY, SUN.coreRadius, 0, TAU);
  ctx.fill();

  drawBiomeSkyDetails(ctx, biome, sunX, sunY);
}

function drawBiomeSkyDetails(
  ctx: CanvasRenderingContext2D,
  biome: BiomeConfig,
  sunX: number,
  sunY: number,
): void {
  switch (biome.id) {
    case 'desert_canyon':
      // Тёплый закат: тонкие светлые перья высоко в небе.
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = biome.sky.horizonGlow;
      for (const [x, y, w] of [
        [320, 86, 300],
        [1080, 64, 360],
        [1820, 104, 280],
      ] as const) {
        ctx.beginPath();
        ctx.ellipse(x, y, w / 2, 7, -0.05, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      break;
    case 'cursed_graveyard':
      drawStars(ctx, 90, 0x1a2b3c, '#dfe8ff', 0.72);
      drawMoon(ctx, sunX, sunY, 34, biome);
      break;
    case 'tactical_polygon':
      // Пасмурные горизонтальные полосы облачности.
      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = biome.backdrop.cloud;
      for (const [x, y, w] of [
        [160, 58, 620],
        [900, 96, 760],
        [1750, 52, 640],
        [540, 150, 520],
      ] as const) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, 12, 6);
        ctx.fill();
      }
      ctx.restore();
      break;
    case 'arctic':
      drawStars(ctx, 55, 0x2a5f7c, '#e8fbff', 0.48);
      drawAurora(ctx, biome);
      break;
    case 'acid_swamp':
      drawMotes(ctx, 30, 0x3ac1d5, biome.backdrop.accent, 260, 470);
      break;
    case 'volcano_caldera':
      drawMotes(ctx, 26, 0x70ca1a, biome.backdrop.accentSecondary, 40, 360);
      break;
    case 'jungle':
      drawSunRays(ctx, biome, sunX, sunY);
      break;
    case 'lunar_base':
      drawStars(ctx, 190, 0x5eed1a, '#eef2ff', 0.86);
      drawPlanet(ctx, biome);
      break;
    default:
      break;
  }
}

function drawStars(
  ctx: CanvasRenderingContext2D,
  count: number,
  seed: number,
  color: string,
  maxYRatio: number,
): void {
  const rand = createSeededRandom(seed);
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const x = rand() * WORLD_WIDTH;
    const y = rand() * GAME.height * maxYRatio;
    const radius = 0.6 + rand() * 1.5;
    const alpha = 0.25 + rand() * 0.65;
    ctx.fillStyle = rgba(color, alpha);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
    if (rand() < 0.07) {
      // Редкая крестовая искорка.
      ctx.strokeStyle = rgba(color, alpha * 0.7);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - radius * 3, y);
      ctx.lineTo(x + radius * 3, y);
      ctx.moveTo(x, y - radius * 3);
      ctx.lineTo(x, y + radius * 3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMoon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  biome: BiomeConfig,
): void {
  ctx.save();
  const body = ctx.createRadialGradient(
    x - radius * 0.3,
    y - radius * 0.3,
    radius * 0.1,
    x,
    y,
    radius,
  );
  body.addColorStop(0, biome.sky.sun);
  body.addColorStop(1, mixHex(biome.sky.sun, biome.sky.skyMid, 0.35));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();

  ctx.fillStyle = rgba(mixHex(biome.sky.sun, biome.sky.skyTop, 0.45), 0.55);
  for (const [dx, dy, r] of [
    [-0.32, -0.18, 0.2],
    [0.22, 0.1, 0.26],
    [-0.08, 0.38, 0.14],
    [0.4, -0.32, 0.11],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x + dx * radius, y + dy * radius, r * radius, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawAurora(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const bands = [
    { y: 96, amp: 28, freq: 230, width: 54, color: biome.backdrop.accent, alpha: 0.2, phase: 0.3 },
    {
      y: 142,
      amp: 24,
      freq: 190,
      width: 44,
      color: biome.backdrop.accentSecondary,
      alpha: 0.17,
      phase: 1.9,
    },
    { y: 74, amp: 18, freq: 310, width: 30, color: biome.backdrop.accent, alpha: 0.13, phase: 3.1 },
  ];
  for (const band of bands) {
    const gradient = ctx.createLinearGradient(0, band.y - 60, 0, band.y + 80);
    gradient.addColorStop(0, rgba(band.color, 0));
    gradient.addColorStop(0.35, rgba(band.color, band.alpha));
    gradient.addColorStop(1, rgba(band.color, 0));
    ctx.strokeStyle = gradient;
    ctx.lineWidth = band.width;
    ctx.beginPath();
    for (let x = -60; x <= WORLD_WIDTH + 60; x += 36) {
      const y =
        band.y +
        Math.sin(x / band.freq + band.phase) * band.amp +
        Math.sin(x / (band.freq * 0.42) + band.phase * 2.1) * band.amp * 0.35;
      if (x === -60) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlanet(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const x = WORLD_WIDTH * 0.76;
  const y = GAME.height * 0.23;
  const radius = 54;

  ctx.save();
  // Мягкий ореол планеты.
  const halo = ctx.createRadialGradient(x, y, radius * 0.8, x, y, radius * 2.3);
  halo.addColorStop(0, rgba(biome.backdrop.accentSecondary, 0.24));
  halo.addColorStop(1, rgba(biome.backdrop.accentSecondary, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, radius * 2.3, 0, TAU);
  ctx.fill();

  // Тело планеты с полосами.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.clip();
  const body = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
  body.addColorStop(0, biome.backdrop.accent);
  body.addColorStop(0.55, mixHex(biome.backdrop.accent, biome.backdrop.accentSecondary, 0.55));
  body.addColorStop(1, mixHex(biome.backdrop.accentSecondary, biome.sky.skyBottom, 0.45));
  ctx.fillStyle = body;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.fillStyle = rgba(biome.sky.skyTop, 0.22);
  for (const [offset, height] of [
    [-0.45, 0.16],
    [-0.1, 0.12],
    [0.3, 0.2],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x, y + radius * offset, radius * 1.2, radius * height, -0.12, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Кольцо планеты (тонкий эллипс).
  ctx.strokeStyle = rgba(biome.backdrop.accent, 0.55);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(x, y, radius * 1.55, radius * 0.42, -0.32, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = rgba(biome.sky.sun, 0.35);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x, y, radius * 1.75, radius * 0.5, -0.32, 0, TAU);
  ctx.stroke();

  // Маленький спутник.
  ctx.fillStyle = rgba(biome.sky.sun, 0.7);
  ctx.beginPath();
  ctx.arc(x - radius * 2.1, y + radius * 0.7, 6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawSunRays(
  ctx: CanvasRenderingContext2D,
  biome: BiomeConfig,
  sunX: number,
  sunY: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rgba(biome.backdrop.accent, 0.06);
  for (let i = 0; i < 4; i += 1) {
    const endX = sunX - 980 + i * 80;
    const endY = GAME.height + 40;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.lineTo(endX, endY);
    ctx.lineTo(endX - 110, endY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawMotes(
  ctx: CanvasRenderingContext2D,
  count: number,
  seed: number,
  color: string,
  minY: number,
  maxY: number,
): void {
  const rand = createSeededRandom(seed);
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const x = rand() * WORLD_WIDTH;
    const y = minY + rand() * (maxY - minY);
    const radius = 1.2 + rand() * 2.4;
    const alpha = 0.12 + rand() * 0.32;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 3);
    glow.addColorStop(0, rgba(color, alpha));
    glow.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius * 3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// --- Отрисовка статики: облака и холмы ---

function drawCloud(ctx: CanvasRenderingContext2D, shape: CloudShape, color: string): void {
  ctx.clearRect(0, 0, shape.width, shape.height);

  // Силуэт: плоское основание + перекрывающиеся бугры одним цветом (без швов).
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(
    shape.base.x,
    shape.base.y,
    shape.base.width,
    shape.base.height,
    [
      shape.base.height / 2,
      shape.base.height / 2,
      CLOUD_FLAT_BOTTOM_RADIUS,
      CLOUD_FLAT_BOTTOM_RADIUS,
    ],
  );
  ctx.fill();

  let topY = shape.base.y;
  for (const bump of shape.bumps) {
    ctx.beginPath();
    ctx.ellipse(bump.x, bump.y, bump.radiusX, bump.radiusY, 0, 0, TAU);
    ctx.fill();
    topY = Math.min(topY, bump.y - bump.radiusY);
  }

  // Мягкая верхушка: заменяем заливку градиентом прозрачности по форме силуэта.
  ctx.globalCompositeOperation = 'source-in';
  const soften = ctx.createLinearGradient(0, topY, 0, shape.bottomY);
  soften.addColorStop(0, rgba(color, CLOUD_TOP_ALPHA));
  soften.addColorStop(CLOUD_MID_STOP, rgba(color, CLOUD_MID_ALPHA));
  soften.addColorStop(1, rgba(color, 1));
  ctx.fillStyle = soften;
  ctx.fillRect(0, 0, shape.width, shape.height);
  ctx.globalCompositeOperation = 'source-over';
}

function traceRidge(ctx: CanvasRenderingContext2D, anchors: readonly HillAnchor[]): void {
  const first = anchors[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < anchors.length - 1; i += 1) {
    const point = anchors[i];
    const next = anchors[i + 1];
    if (!point || !next) break;
    const midX = (point.x + next.x) / 2;
    const midY = (point.y + next.y) / 2;
    ctx.quadraticCurveTo(point.x, point.y, midX, midY);
  }
  const last = anchors[anchors.length - 1];
  if (!last) return;
  ctx.lineTo(last.x, last.y);
}

function fillRidge(ctx: CanvasRenderingContext2D, anchors: readonly HillAnchor[]): void {
  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  if (!first || !last) return;
  traceRidge(ctx, anchors);
  ctx.lineTo(last.x, GAME.height);
  ctx.lineTo(first.x, GAME.height);
  ctx.closePath();
  ctx.fill();
}

function drawHillsFar(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const backdrop = biome.backdrop;
  ctx.save();
  ctx.translate(HILLS_OVERSCAN, 0);

  ctx.fillStyle = mixHex(backdrop.hillsFar, biome.sky.skyBottom, FAR_BACK_SKY_MIX);
  fillRidge(ctx, FAR_BACK_ANCHORS);

  ctx.fillStyle = backdrop.hillsFar;
  fillRidge(ctx, FAR_FRONT_ANCHORS);

  drawBiomeFarSilhouettes(ctx, biome);

  ctx.restore();
}

function drawWires(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = WIRE_LINE_WIDTH;
  ctx.lineCap = 'round';
  ctx.globalAlpha = WIRE_ALPHA;

  const edgeLeftX = -HILLS_OVERSCAN;
  const edgeRightX = WORLD_WIDTH + HILLS_OVERSCAN;

  for (const anchor of WIRE_ANCHORS) {
    const poleY = POLE_TOP_Y + anchor.yOffset;
    const points: { readonly x: number; readonly y: number }[] = [
      { x: edgeLeftX, y: poleY },
      ...POWER_POLE_XS.map((poleX) => ({ x: poleX + anchor.xOffset, y: poleY })),
      { x: edgeRightX, y: poleY },
    ];

    const first = points[0];
    if (!first) continue;
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < points.length; i += 1) {
      const previous = points[i - 1];
      const current = points[i];
      if (!previous || !current) continue;
      const controlX = (previous.x + current.x) / 2;
      const controlY = (previous.y + current.y) / 2 + WIRE_SAG_PX;
      ctx.quadraticCurveTo(controlX, controlY, current.x, current.y);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawPoles(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.save();
  ctx.fillStyle = color;

  for (const poleX of POWER_POLE_XS) {
    // Сужающийся вверх столб.
    ctx.beginPath();
    ctx.moveTo(poleX - POLE_SHAFT_WIDTH_TOP / 2, POLE_TOP_Y);
    ctx.lineTo(poleX + POLE_SHAFT_WIDTH_TOP / 2, POLE_TOP_Y);
    ctx.lineTo(poleX + POLE_SHAFT_WIDTH_BOTTOM / 2, POLE_BASE_Y);
    ctx.lineTo(poleX - POLE_SHAFT_WIDTH_BOTTOM / 2, POLE_BASE_Y);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(poleX, POLE_TOP_Y, POLE_CAP_RADIUS, 0, TAU);
    ctx.fill();

    const crossY = POLE_TOP_Y + POLE_CROSSARM_OFFSET_Y;
    ctx.beginPath();
    ctx.roundRect(
      poleX - POLE_CROSSARM_WIDTH / 2,
      crossY - POLE_CROSSARM_HEIGHT / 2,
      POLE_CROSSARM_WIDTH,
      POLE_CROSSARM_HEIGHT,
      POLE_CROSSARM_HEIGHT / 2,
    );
    ctx.fill();

    // Небольшие изоляторы на концах траверсы.
    for (const anchor of WIRE_ANCHORS) {
      if (anchor.xOffset === 0) continue;
      ctx.beginPath();
      ctx.roundRect(
        poleX + anchor.xOffset - POLE_INSULATOR_WIDTH / 2,
        crossY - POLE_INSULATOR_HEIGHT / 2,
        POLE_INSULATOR_WIDTH,
        POLE_INSULATOR_HEIGHT,
        POLE_INSULATOR_WIDTH / 2,
      );
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawBushes(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.fillStyle = color;
  for (const bush of NEAR_BUSHES) {
    for (const lobe of BUSH_LOBES) {
      ctx.beginPath();
      ctx.ellipse(
        bush.x + bush.width * lobe.offsetXRatio,
        bush.baseY - bush.height * lobe.centerRatio,
        bush.width * lobe.radiusXRatio,
        bush.height * lobe.radiusYRatio,
        0,
        0,
        TAU,
      );
      ctx.fill();
    }
  }
}

function drawHillsNear(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const backdrop = biome.backdrop;
  ctx.save();
  ctx.translate(HILLS_OVERSCAN, 0);

  const ridgeGradient = ctx.createLinearGradient(0, NEAR_RIDGE_GRADIENT_TOP_Y, 0, GAME.height);
  ridgeGradient.addColorStop(0, backdrop.hillsNear);
  ridgeGradient.addColorStop(
    1,
    mixHex(backdrop.hillsNear, biome.sky.skyTop, NEAR_RIDGE_BOTTOM_SKY_MIX),
  );
  ctx.fillStyle = ridgeGradient;
  fillRidge(ctx, NEAR_RIDGE_ANCHORS);

  drawBiomeNearSilhouettes(ctx, biome);
  if (biome.id !== 'lunar_base' && biome.id !== 'volcano_caldera') {
    drawBushes(ctx, mixHex(backdrop.tree, backdrop.hillsNear, BUSH_HILLS_NEAR_MIX));
  }

  ctx.restore();
}

// --- Дальние силуэты биомов (на слое холмов) ---

function drawBiomeFarSilhouettes(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  switch (biome.id) {
    case 'desert_canyon':
      drawDesertFar(ctx, biome);
      break;
    case 'cursed_graveyard':
      drawGraveyardFar(ctx, biome);
      break;
    case 'tactical_polygon':
      drawPolygonFar(ctx, biome);
      break;
    case 'arctic':
      drawArcticFar(ctx, biome);
      break;
    case 'acid_swamp':
      drawSwampFar(ctx, biome);
      break;
    case 'volcano_caldera':
      drawVolcanoFar(ctx, biome);
      break;
    case 'jungle':
      drawJungleFar(ctx, biome);
      break;
    case 'lunar_base':
      drawLunarFar(ctx, biome);
      break;
    default:
      break;
  }
}

function drawDesertFar(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const fit = biome.backdrop;
  const base = mixHex(fit.hillsFar, fit.hillsNear, 0.42);
  const shade = mixHex(fit.hillsFar, biome.sky.skyBottom, 0.28);
  const cap = mixHex(fit.accent, fit.hillsNear, 0.35);
  const mesas = [
    { x: 280, w: 230, top: 344 },
    { x: 770, w: 140, top: 382 },
    { x: 1320, w: 260, top: 336 },
    { x: 1990, w: 180, top: 372 },
  ] as const;
  const baseY = 482;

  for (const mesa of mesas) {
    const half = mesa.w / 2;
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.moveTo(mesa.x - half, baseY);
    ctx.lineTo(mesa.x - half * 0.72, mesa.top + 18);
    ctx.lineTo(mesa.x - half * 0.58, mesa.top);
    ctx.lineTo(mesa.x + half * 0.54, mesa.top);
    ctx.lineTo(mesa.x + half * 0.7, mesa.top + 18);
    ctx.lineTo(mesa.x + half, baseY);
    ctx.closePath();
    ctx.fill();

    // Освещённая закатом кромка и слоистые уступы.
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.moveTo(mesa.x - half * 0.58, mesa.top);
    ctx.lineTo(mesa.x + half * 0.54, mesa.top);
    ctx.lineTo(mesa.x + half * 0.48, mesa.top + 7);
    ctx.lineTo(mesa.x - half * 0.52, mesa.top + 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = shade;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    for (const t of [0.32, 0.58, 0.8]) {
      const y = mesa.top + (baseY - mesa.top) * t;
      ctx.beginPath();
      ctx.moveTo(mesa.x - half * (0.62 + t * 0.3), y);
      ctx.lineTo(mesa.x + half * (0.6 + t * 0.3), y);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Одинокие останцы-столбы.
  ctx.fillStyle = shade;
  for (const [x, w, top] of [
    [560, 26, 396],
    [1060, 20, 408],
    [1710, 30, 388],
    [2250, 22, 404],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x - w / 2, baseY);
    ctx.lineTo(x - w * 0.28, top);
    ctx.lineTo(x + w * 0.26, top);
    ctx.lineTo(x + w / 2, baseY);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGraveyardFar(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const fit = biome.backdrop;
  const stone = mixHex(fit.hillsFar, biome.sky.skyTop, 0.32);
  const edge = mixHex(fit.hillsFar, fit.accent, 0.28);
  const baseY = 478;
  // Склепы и часовни на горизонте.
  for (const [x, w, h] of [
    [250, 60, 48],
    [690, 40, 40],
    [1150, 74, 58],
    [1630, 46, 44],
    [2090, 62, 50],
  ] as const) {
    ctx.fillStyle = stone;
    ctx.fillRect(x - w / 2, baseY - h, w, h);
    ctx.beginPath();
    ctx.moveTo(x - w / 2 - 6, baseY - h);
    ctx.lineTo(x, baseY - h - w * 0.42);
    ctx.lineTo(x + w / 2 + 6, baseY - h);
    ctx.closePath();
    ctx.fill();
    // Крест на крыше.
    ctx.strokeStyle = edge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, baseY - h - w * 0.42);
    ctx.lineTo(x, baseY - h - w * 0.42 - 20);
    ctx.moveTo(x - 7, baseY - h - w * 0.42 - 13);
    ctx.lineTo(x + 7, baseY - h - w * 0.42 - 13);
    ctx.stroke();
    // Тёмный вход.
    ctx.fillStyle = mixHex(stone, biome.sky.skyTop, 0.55);
    ctx.beginPath();
    ctx.roundRect(x - w * 0.14, baseY - h * 0.62, w * 0.28, h * 0.62, [w * 0.14, w * 0.14, 0, 0]);
    ctx.fill();
  }
  // Наклонные кресты на дальних холмах.
  for (const [x, h, tilt] of [
    [480, 34, -0.14],
    [920, 28, 0.16],
    [1420, 38, -0.09],
    [1870, 30, 0.12],
    [2290, 32, -0.18],
  ] as const) {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.rotate(tilt);
    ctx.fillStyle = stone;
    ctx.fillRect(-3, -h, 6, h);
    ctx.fillRect(-h * 0.3, -h * 0.7, h * 0.6, 5);
    ctx.restore();
  }
}

function drawPolygonFar(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const fit = biome.backdrop;
  const metal = mixHex(fit.hillsFar, fit.hillsNear, 0.45);
  const dark = mixHex(metal, biome.sky.skyTop, 0.4);
  const baseY = 480;
  // Ангары/бункеры.
  ctx.fillStyle = mixHex(metal, biome.sky.skyBottom, 0.2);
  for (const [x, w, h] of [
    [610, 130, 30],
    [1520, 150, 34],
    [2240, 110, 26],
  ] as const) {
    ctx.beginPath();
    ctx.roundRect(x - w / 2, baseY - h, w, h, [h * 0.6, h * 0.6, 0, 0]);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(x - w * 0.18, baseY - h * 0.62, w * 0.36, h * 0.62);
    ctx.fillStyle = mixHex(metal, biome.sky.skyBottom, 0.2);
  }
  // Сторожевые вышки с маячками.
  for (const x of [380, 1160, 1900] as const) {
    const top = baseY - 96;
    ctx.strokeStyle = metal;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - 18, baseY);
    ctx.lineTo(x - 10, top + 26);
    ctx.moveTo(x + 18, baseY);
    ctx.lineTo(x + 10, top + 26);
    ctx.moveTo(x - 15, baseY - 24);
    ctx.lineTo(x + 15, baseY - 48);
    ctx.moveTo(x + 15, baseY - 24);
    ctx.lineTo(x - 15, baseY - 48);
    ctx.stroke();

    ctx.fillStyle = metal;
    ctx.fillRect(x - 17, top + 26, 34, 16);
    ctx.fillRect(x - 13, top + 4, 26, 22);
    ctx.beginPath();
    ctx.moveTo(x - 20, top + 4);
    ctx.lineTo(x, top - 14);
    ctx.lineTo(x + 20, top + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, top - 14);
    ctx.lineTo(x, top - 34);
    ctx.stroke();
    ctx.fillStyle = rgba(fit.accentSecondary, 0.85);
    ctx.beginPath();
    ctx.arc(x, top - 35, 3, 0, TAU);
    ctx.fill();
  }
  // Радары.
  for (const x of [780, 1700] as const) {
    const top = baseY - 74;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, top);
    ctx.stroke();
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.ellipse(x + 8, top, 22, 12, -0.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = mixHex(metal, fit.cloud, 0.4);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + 22, top - 10);
    ctx.stroke();
  }
}

function drawArcticFar(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const fit = biome.backdrop;
  const ice = mixHex(fit.hillsFar, fit.cloud, 0.4);
  const shadow = mixHex(fit.hillsFar, biome.sky.skyTop, 0.35);
  const shine = mixHex(fit.cloud, fit.accent, 0.35);
  const baseY = 482;
  const icebergs = [
    { x: 240, w: 190, h: 96 },
    { x: 680, w: 130, h: 68 },
    { x: 1140, w: 220, h: 110 },
    { x: 1660, w: 150, h: 78 },
    { x: 2140, w: 190, h: 92 },
  ] as const;
  for (const berg of icebergs) {
    const left = berg.x - berg.w / 2;
    const right = berg.x + berg.w / 2;
    const peak = baseY - berg.h;
    ctx.fillStyle = ice;
    ctx.beginPath();
    ctx.moveTo(left, baseY);
    ctx.lineTo(left + berg.w * 0.16, baseY - berg.h * 0.42);
    ctx.lineTo(berg.x - berg.w * 0.12, peak + berg.h * 0.12);
    ctx.lineTo(berg.x + berg.w * 0.04, peak);
    ctx.lineTo(berg.x + berg.w * 0.24, baseY - berg.h * 0.55);
    ctx.lineTo(right - berg.w * 0.08, baseY - berg.h * 0.28);
    ctx.lineTo(right, baseY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.moveTo(berg.x + berg.w * 0.04, peak);
    ctx.lineTo(berg.x + berg.w * 0.24, baseY - berg.h * 0.55);
    ctx.lineTo(right - berg.w * 0.08, baseY - berg.h * 0.28);
    ctx.lineTo(right, baseY);
    ctx.lineTo(berg.x + berg.w * 0.1, baseY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = rgba(shine, 0.75);
    ctx.beginPath();
    ctx.moveTo(berg.x - berg.w * 0.12, peak + berg.h * 0.12);
    ctx.lineTo(berg.x + berg.w * 0.04, peak);
    ctx.lineTo(berg.x + berg.w * 0.12, peak + berg.h * 0.18);
    ctx.lineTo(berg.x - berg.w * 0.04, peak + berg.h * 0.26);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSwampFar(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const fit = biome.backdrop;
  const stem = mixHex(fit.hillsNear, fit.cloud, 0.16);
  const cap = mixHex(fit.hillsNear, fit.accent, 0.34);
  const baseY = 480;
  const mushrooms = [
    { x: 210, s: 1.15 },
    { x: 560, s: 0.8 },
    { x: 990, s: 1.38 },
    { x: 1430, s: 0.95 },
    { x: 1900, s: 1.2 },
    { x: 2270, s: 0.86 },
  ] as const;
  for (const shroom of mushrooms) {
    const s = shroom.s;
    const capY = baseY - 56 * s;
    // Неоновое свечение вокруг шляпки.
    const glow = ctx.createRadialGradient(shroom.x, capY, 4, shroom.x, capY, 72 * s);
    glow.addColorStop(0, rgba(fit.accent, 0.22));
    glow.addColorStop(1, rgba(fit.accent, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(shroom.x, capY, 72 * s, 0, TAU);
    ctx.fill();

    ctx.fillStyle = stem;
    ctx.beginPath();
    ctx.roundRect(shroom.x - 5 * s, capY, 10 * s, baseY - capY, 5 * s);
    ctx.fill();

    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.ellipse(shroom.x, capY, 32 * s, 19 * s, 0, Math.PI, TAU);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(shroom.x - 32 * s, capY - 2, 64 * s, 7 * s);

    ctx.fillStyle = rgba(fit.accentSecondary, 0.85);
    for (const dx of [-16, 2, 17]) {
      ctx.beginPath();
      ctx.arc(shroom.x + dx * s, capY - 9 * s - (dx % 2 === 0 ? 4 : 0), 2.6 * s, 0, TAU);
      ctx.fill();
    }
  }
  // Коряги-мангры.
  ctx.strokeStyle = stem;
  ctx.lineCap = 'round';
  for (const x of [420, 1220, 1700, 2080] as const) {
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, baseY + 8);
    ctx.quadraticCurveTo(x - 14, baseY - 40, x + 8, baseY - 74);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 2, baseY - 46);
    ctx.quadraticCurveTo(x + 24, baseY - 64, x + 36, baseY - 52);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 2, baseY - 60);
    ctx.quadraticCurveTo(x - 22, baseY - 78, x - 34, baseY - 68);
    ctx.stroke();
  }
}

function drawVolcanoFar(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const fit = biome.backdrop;
  const baseY = 482;
  const drawCone = (x: number, halfWidth: number, peakY: number, craterWidth: number): void => {
    const gradient = ctx.createLinearGradient(x, peakY, x, baseY);
    gradient.addColorStop(0, mixHex(fit.hillsNear, fit.accent, 0.25));
    gradient.addColorStop(0.45, fit.hillsNear);
    gradient.addColorStop(1, mixHex(fit.hillsFar, fit.hillsNear, 0.5));
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(x - halfWidth, baseY);
    ctx.lineTo(x - craterWidth, peakY);
    ctx.lineTo(x + craterWidth, peakY);
    ctx.lineTo(x + halfWidth, baseY);
    ctx.closePath();
    ctx.fill();

    // Светящееся жерло и потоки лавы по склонам.
    const glow = ctx.createRadialGradient(x, peakY, 2, x, peakY, craterWidth * 3.2);
    glow.addColorStop(0, rgba(fit.accentSecondary, 0.55));
    glow.addColorStop(1, rgba(fit.accent, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, peakY, craterWidth * 3.2, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgba(fit.accent, 0.9);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - craterWidth * 0.6, peakY + 2);
    ctx.quadraticCurveTo(x - halfWidth * 0.25, peakY + (baseY - peakY) * 0.42, x - halfWidth * 0.34, baseY - 18);
    ctx.stroke();
    ctx.strokeStyle = rgba(fit.accentSecondary, 0.9);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + craterWidth * 0.4, peakY + 2);
    ctx.quadraticCurveTo(x + halfWidth * 0.2, peakY + (baseY - peakY) * 0.36, x + halfWidth * 0.2, baseY - 34);
    ctx.stroke();

    // Дымный шлейф.
    const smokeColor = fit.cloud;
    for (let i = 0; i < 5; i += 1) {
      const puffX = x + craterWidth * 0.5 + i * 26;
      const puffY = peakY - 20 - i * 22;
      const puffR = 20 + i * 7;
      ctx.fillStyle = rgba(smokeColor, 0.22 - i * 0.03);
      ctx.beginPath();
      ctx.arc(puffX, puffY, puffR, 0, TAU);
      ctx.fill();
    }
  };
  drawCone(430, 220, 300, 22);
  drawCone(1520, 360, 188, 34);
}

function drawJungleFar(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const fit = biome.backdrop;
  const far = mixHex(fit.hillsFar, biome.sky.skyBottom, 0.14);
  const near = mixHex(fit.hillsFar, fit.hillsNear, 0.45);
  const baseY = 486;
  // Два яруса округлых крон джунглей.
  for (const [color, y, rBase, seed] of [
    [far, 446, 44, 0x51a1],
    [near, 462, 38, 0x72c3],
  ] as const) {
    const rand = createSeededRandom(seed);
    ctx.fillStyle = color;
    for (let x = -20; x <= WORLD_WIDTH + 20; x += 34) {
      const radius = rBase + rand() * 26;
      const cy = y + (rand() - 0.5) * 16;
      ctx.beginPath();
      ctx.arc(x, cy, radius, 0, TAU);
      ctx.fill();
    }
    ctx.fillRect(0, y, WORLD_WIDTH, baseY - y);
  }
  // Высокие пальмы-силуэты на дальних холмах.
  ctx.strokeStyle = mixHex(fit.tree, fit.hillsNear, 0.3);
  ctx.lineCap = 'round';
  for (const [x, h] of [
    [320, 76],
    [880, 92],
    [1380, 70],
    [1860, 88],
    [2280, 74],
  ] as const) {
    const topY = baseY - 30 - h;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, baseY - 18);
    ctx.quadraticCurveTo(x - 10, baseY - 30 - h * 0.5, x + 4, topY);
    ctx.stroke();
    ctx.lineWidth = 3;
    for (const angle of [-2.6, -2.0, -1.2, -0.5, 0.1]) {
      ctx.beginPath();
      ctx.moveTo(x + 4, topY);
      ctx.quadraticCurveTo(
        x + 4 + Math.cos(angle) * 22,
        topY + Math.sin(angle) * 20 - 6,
        x + 4 + Math.cos(angle) * 42,
        topY + Math.sin(angle) * 34 + 8,
      );
      ctx.stroke();
    }
  }
}

function drawLunarFar(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const fit = biome.backdrop;
  const shell = mixHex(fit.hillsFar, fit.hillsNear, 0.55);
  const light = mixHex(fit.cloud, fit.accent, 0.45);
  const baseY = 472;
  // Горные кратеры на горизонте.
  ctx.strokeStyle = rgba(light, 0.25);
  ctx.lineWidth = 2;
  for (const [x, rx] of [
    [300, 90],
    [780, 60],
    [1750, 110],
    [2260, 70],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x, baseY - 8, rx, 14, 0, Math.PI, TAU);
    ctx.stroke();
  }
  // Купола лунной базы.
  const domes = [
    { x: 980, r: 46 },
    { x: 1140, r: 82 },
    { x: 1310, r: 58 },
    { x: 2040, r: 42 },
  ] as const;
  for (const dome of domes) {
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.arc(dome.x, baseY, dome.r, Math.PI, TAU);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(light, 0.45);
    ctx.beginPath();
    ctx.arc(dome.x, baseY, dome.r, Math.PI * 1.08, Math.PI * 1.42);
    ctx.arc(dome.x, baseY, dome.r - 5, Math.PI * 1.42, Math.PI * 1.08, true);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(fit.accent, 0.85);
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.arc(dome.x + i * dome.r * 0.3, baseY - dome.r * 0.24, 2.6, 0, TAU);
      ctx.fill();
    }
  }
  // Соединительные коридоры.
  ctx.fillStyle = shell;
  ctx.fillRect(1020, baseY - 18, 80, 18);
  ctx.fillRect(1220, baseY - 22, 40, 22);
  // Антенна дальней базы.
  ctx.strokeStyle = shell;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(1420, baseY);
  ctx.lineTo(1420, baseY - 84);
  ctx.moveTo(1402, baseY - 66);
  ctx.lineTo(1438, baseY - 66);
  ctx.stroke();
  ctx.fillStyle = rgba(fit.accentSecondary, 0.85);
  ctx.beginPath();
  ctx.arc(1420, baseY - 88, 3, 0, TAU);
  ctx.fill();
}

// --- Ближние силуэты биомов (на гряде у горизонта) ---

function drawBiomeNearSilhouettes(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  const fit = biome.backdrop;
  const tree = fit.tree;
  switch (biome.id) {
    case 'desert_canyon': {
      for (const [x, baseY, h] of [
        [170, 528, 84],
        [540, 524, 66],
        [910, 530, 92],
        [1330, 526, 74],
        [1730, 528, 88],
        [2110, 524, 70],
        [2330, 530, 80],
      ] as const) {
        drawAcaciaSilhouette(ctx, x, baseY, h, tree);
      }
      for (const [x, baseY, h] of [
        [70, 526, 56],
        [360, 522, 70],
        [720, 528, 60],
        [1110, 524, 78],
        [1530, 528, 64],
        [1930, 524, 72],
        [2230, 528, 58],
      ] as const) {
        drawCactusSilhouette(ctx, x, baseY, h, mixHex(tree, fit.hillsNear, 0.2));
      }
      break;
    }
    case 'cursed_graveyard': {
      for (const [x, baseY, h, tilt] of [
        [110, 524, 38, -0.12],
        [330, 520, 30, 0.16],
        [560, 526, 44, -0.06],
        [800, 522, 34, 0.1],
        [1060, 526, 42, -0.14],
        [1310, 522, 32, 0.08],
        [1580, 526, 46, -0.1],
        [1830, 522, 36, 0.14],
        [2070, 528, 40, -0.08],
        [2310, 524, 34, 0.12],
      ] as const) {
        drawCrossSilhouette(ctx, x, baseY, h, tree, tilt);
      }
      for (const [x, baseY, h] of [
        [220, 528, 78],
        [690, 524, 96],
        [1200, 528, 82],
        [1690, 526, 104],
        [2180, 528, 84],
      ] as const) {
        drawDeadTreeSilhouette(ctx, x, baseY, h, tree);
      }
      break;
    }
    case 'tactical_polygon': {
      const poleColor = mixHex(tree, biome.sky.skyTop, POLE_SKY_MIX);
      drawWires(ctx, poleColor);
      drawPoles(ctx, poleColor);
      for (const [x, baseY, h] of [
        [280, 528, 74],
        [1460, 526, 88],
        [2200, 528, 80],
      ] as const) {
        drawWatchtowerSilhouette(ctx, x, baseY, h, mixHex(tree, fit.hillsNear, 0.2), fit.accentSecondary);
      }
      for (const [x, baseY] of [
        [700, 524],
        [1840, 526],
      ] as const) {
        drawRadarSilhouette(ctx, x, baseY, 58, mixHex(tree, fit.hillsNear, 0.25));
      }
      break;
    }
    case 'arctic': {
      const frosted = mixHex(tree, fit.cloud, 0.22);
      for (const [x, baseY, h] of [
        [120, 526, 72],
        [400, 522, 58],
        [690, 528, 86],
        [980, 524, 66],
        [1280, 528, 92],
        [1560, 524, 64],
        [1810, 528, 82],
        [2080, 524, 70],
        [2310, 528, 88],
      ] as const) {
        drawFirSilhouette(ctx, x, baseY, h, frosted, fit.cloud);
      }
      for (const [x, baseY, h] of [
        [250, 522, 52],
        [820, 526, 66],
        [1420, 524, 56],
        [1950, 526, 62],
        [2220, 522, 48],
      ] as const) {
        drawSpikeSilhouette(ctx, x, baseY, h, mixHex(fit.hillsFar, fit.cloud, 0.45), fit.accent);
      }
      break;
    }
    case 'acid_swamp': {
      for (const [x, baseY, h] of [
        [190, 528, 76],
        [640, 524, 92],
        [1110, 528, 68],
        [1580, 524, 88],
        [2040, 528, 72],
        [2300, 524, 80],
      ] as const) {
        drawDeadTreeSilhouette(ctx, x, baseY, h, tree);
      }
      for (const [x, baseY, h] of [
        [90, 526, 42],
        [430, 522, 54],
        [840, 528, 46],
        [1310, 524, 58],
        [1740, 528, 44],
        [2170, 524, 52],
      ] as const) {
        drawMushroomSilhouette(ctx, x, baseY, h, tree, fit.accent, fit.accentSecondary);
      }
      for (const [x, baseY, h] of [
        [310, 526, 34],
        [720, 522, 42],
        [1180, 526, 36],
        [1660, 524, 40],
        [2100, 528, 32],
      ] as const) {
        drawReedCluster(ctx, x, baseY, h, mixHex(tree, fit.accentSecondary, 0.25));
      }
      break;
    }
    case 'volcano_caldera': {
      for (const [x, baseY, h] of [
        [150, 526, 62],
        [540, 522, 78],
        [950, 528, 56],
        [1380, 524, 84],
        [1790, 528, 64],
        [2160, 522, 74],
      ] as const) {
        drawCharredTrunkSilhouette(ctx, x, baseY, h, tree, fit.accent);
      }
      for (const [x, baseY, h] of [
        [350, 522, 54],
        [780, 526, 66],
        [1190, 524, 48],
        [1610, 528, 70],
        [1980, 524, 56],
        [2320, 526, 62],
      ] as const) {
        drawSpikeSilhouette(ctx, x, baseY, h, mixHex(tree, fit.hillsNear, 0.2), fit.accent);
      }
      // Тлеющие разломы на гряде.
      ctx.save();
      ctx.strokeStyle = rgba(fit.accent, 0.55);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      for (const [x, y, w] of [
        [620, 492, 46],
        [1540, 488, 60],
        [2120, 494, 38],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(x - w / 2, y);
        ctx.lineTo(x - w * 0.15, y - 4);
        ctx.lineTo(x + w * 0.1, y + 2);
        ctx.lineTo(x + w / 2, y - 2);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case 'jungle': {
      for (const [x, baseY, h] of [
        [90, 528, 86],
        [340, 522, 104],
        [630, 528, 78],
        [920, 524, 110],
        [1260, 528, 90],
        [1570, 522, 102],
        [1870, 528, 80],
        [2140, 524, 98],
        [2330, 528, 84],
      ] as const) {
        drawPalmSilhouette(ctx, x, baseY, h, tree);
      }
      // Широкие листья у подножия пальм.
      ctx.fillStyle = mixHex(tree, fit.hillsNear, 0.3);
      for (const [x, y, rx, ry] of [
        [210, 506, 58, 16],
        [500, 510, 46, 14],
        [790, 504, 62, 18],
        [1120, 508, 50, 15],
        [1430, 504, 60, 17],
        [1740, 508, 48, 14],
        [2030, 504, 56, 16],
        [2260, 508, 44, 13],
      ] as const) {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
        ctx.fill();
      }
      break;
    }
    case 'lunar_base': {
      for (const [x, baseY, r] of [
        [170, 522, 26],
        [2080, 524, 30],
      ] as const) {
        drawDomeSilhouette(ctx, x, baseY, r, tree, fit.accent);
      }
      for (const [x, baseY, h] of [
        [400, 522, 64],
        [980, 526, 78],
        [1560, 524, 60],
        [2280, 522, 70],
      ] as const) {
        drawAntennaSilhouette(ctx, x, baseY, h, tree, fit.accentSecondary);
      }
      // Лунные валуны на гряде.
      ctx.fillStyle = tree;
      for (const [x, y, rx, ry] of [
        [700, 518, 26, 12],
        [1320, 520, 32, 14],
        [1860, 518, 22, 10],
      ] as const) {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, Math.PI, TAU);
        ctx.fill();
      }
      break;
    }
    default:
      break;
  }
}

// --- Примитивы силуэтов ---

function drawCactusSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
): void {
  const w = Math.max(8, height * 0.2);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, baseY - height, w, height, w / 2);
  ctx.fill();
  // Левая рука.
  ctx.beginPath();
  ctx.roundRect(x - w * 1.5, baseY - height * 0.66, w * 0.72, height * 0.46, w * 0.35);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x - w * 1.5, baseY - height * 0.66, w * 1.4, w * 0.62, w * 0.3);
  ctx.fill();
  // Правая рука чуть выше.
  ctx.beginPath();
  ctx.roundRect(x + w * 0.78, baseY - height * 0.82, w * 0.72, height * 0.4, w * 0.35);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x - w * 0.1, baseY - height * 0.82, w * 1.6, w * 0.62, w * 0.3);
  ctx.fill();
  ctx.restore();
}

function drawAcaciaSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  // Ствол с изгибом и развилкой.
  ctx.lineWidth = Math.max(4, height * 0.075);
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x - height * 0.08, baseY - height * 0.45, x, baseY - height * 0.62);
  ctx.stroke();
  ctx.lineWidth = Math.max(2.5, height * 0.045);
  ctx.beginPath();
  ctx.moveTo(x, baseY - height * 0.55);
  ctx.lineTo(x - height * 0.32, baseY - height * 0.72);
  ctx.moveTo(x, baseY - height * 0.58);
  ctx.lineTo(x + height * 0.3, baseY - height * 0.72);
  ctx.stroke();
  // Плоская зонтичная крона.
  ctx.beginPath();
  ctx.ellipse(x, baseY - height * 0.78, height * 0.62, height * 0.17, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x - height * 0.38, baseY - height * 0.72, height * 0.34, height * 0.11, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + height * 0.36, baseY - height * 0.73, height * 0.36, height * 0.12, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawDeadTreeSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const bend = height * 0.08;
  ctx.lineWidth = Math.max(4, height * 0.085);
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x + bend, baseY - height * 0.4, x - bend * 0.4, baseY - height * 0.72);
  ctx.stroke();
  ctx.lineWidth = Math.max(2.5, height * 0.045);
  // Корявая развилка.
  ctx.beginPath();
  ctx.moveTo(x - bend * 0.3, baseY - height * 0.62);
  ctx.quadraticCurveTo(x - height * 0.22, baseY - height * 0.76, x - height * 0.36, baseY - height * 0.72);
  ctx.moveTo(x - height * 0.2, baseY - height * 0.735);
  ctx.lineTo(x - height * 0.24, baseY - height * 0.9);
  ctx.moveTo(x - bend * 0.4, baseY - height * 0.72);
  ctx.quadraticCurveTo(x + height * 0.16, baseY - height * 0.82, x + height * 0.3, baseY - height * 0.94);
  ctx.moveTo(x + height * 0.17, baseY - height * 0.84);
  ctx.lineTo(x + height * 0.1, baseY - height);
  ctx.stroke();
  ctx.restore();
}

function drawFirSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
  snowColor: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  const tiers = 3;
  for (let i = 0; i < tiers; i += 1) {
    const t = i / tiers;
    const topY = baseY - height * (1 - t * 0.58);
    const tierBaseY = baseY - height * (0.34 - t * 0.32);
    const halfW = height * (0.12 + t * 0.12);
    ctx.beginPath();
    ctx.moveTo(x, topY);
    ctx.lineTo(x + halfW, tierBaseY);
    ctx.lineTo(x - halfW, tierBaseY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = rgba(snowColor, 0.35);
  for (let i = 0; i < tiers; i += 1) {
    const t = i / tiers;
    const topY = baseY - height * (1 - t * 0.58);
    const tierBaseY = baseY - height * (0.34 - t * 0.32);
    const halfW = height * (0.12 + t * 0.12);
    ctx.beginPath();
    ctx.moveTo(x, topY);
    ctx.lineTo(x + halfW * 0.55, tierBaseY - (tierBaseY - topY) * 0.42);
    ctx.lineTo(x - halfW * 0.4, tierBaseY - (tierBaseY - topY) * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSpikeSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
  highlight: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - height * 0.2, baseY);
  ctx.lineTo(x - height * 0.08, baseY - height * 0.55);
  ctx.lineTo(x + height * 0.04, baseY - height);
  ctx.lineTo(x + height * 0.16, baseY - height * 0.48);
  ctx.lineTo(x + height * 0.24, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = rgba(highlight, 0.28);
  ctx.beginPath();
  ctx.moveTo(x + height * 0.04, baseY - height);
  ctx.lineTo(x + height * 0.16, baseY - height * 0.48);
  ctx.lineTo(x + height * 0.24, baseY);
  ctx.lineTo(x + height * 0.08, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCrossSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
  tilt: number,
): void {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.rotate(tilt);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-3, -height, 6, height, 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-height * 0.3, -height * 0.72, height * 0.6, 6, 2);
  ctx.fill();
  ctx.restore();
}

function drawPalmSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  const topX = x + height * 0.12;
  const topY = baseY - height;
  ctx.lineWidth = Math.max(4, height * 0.07);
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x - height * 0.08, baseY - height * 0.5, topX, topY);
  ctx.stroke();
  ctx.lineWidth = Math.max(2.5, height * 0.04);
  const fronds = [
    [-2.6, 0.44, 0.14],
    [-2.1, 0.4, 0.08],
    [-1.45, 0.38, 0.02],
    [-0.8, 0.42, 0.05],
    [-0.25, 0.46, 0.12],
  ] as const;
  for (const [angle, lengthRatio, droop] of fronds) {
    const len = height * lengthRatio;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(angle) * len * 0.55,
      topY + Math.sin(angle) * len * 0.45 - height * 0.06,
      topX + Math.cos(angle) * len,
      topY + Math.sin(angle) * len * 0.55 + height * droop,
    );
    ctx.stroke();
  }
  ctx.restore();
}

function drawWatchtowerSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
  beacon: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  const topY = baseY - height;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - height * 0.16, baseY);
  ctx.lineTo(x - height * 0.08, topY + height * 0.28);
  ctx.moveTo(x + height * 0.16, baseY);
  ctx.lineTo(x + height * 0.08, topY + height * 0.28);
  ctx.moveTo(x - height * 0.12, baseY - height * 0.2);
  ctx.lineTo(x + height * 0.12, baseY - height * 0.42);
  ctx.moveTo(x + height * 0.12, baseY - height * 0.2);
  ctx.lineTo(x - height * 0.12, baseY - height * 0.42);
  ctx.stroke();
  ctx.fillRect(x - height * 0.16, topY + height * 0.26, height * 0.32, height * 0.12);
  ctx.fillRect(x - height * 0.12, topY + height * 0.06, height * 0.24, height * 0.22);
  ctx.beginPath();
  ctx.moveTo(x - height * 0.19, topY + height * 0.06);
  ctx.lineTo(x, topY - height * 0.08);
  ctx.lineTo(x + height * 0.19, topY + height * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = rgba(beacon, 0.85);
  ctx.beginPath();
  ctx.arc(x, topY - height * 0.11, 2.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawRadarSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.lineTo(x, baseY - height);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x + 10, baseY - height, height * 0.42, height * 0.2, -0.55, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, baseY - height);
  ctx.lineTo(x + height * 0.35, baseY - height - height * 0.14);
  ctx.stroke();
  ctx.restore();
}

function drawMushroomSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  stemColor: string,
  capColor: string,
  spotColor: string,
): void {
  ctx.save();
  const capY = baseY - height * 0.72;
  const capRadius = height * 0.46;
  const glow = ctx.createRadialGradient(x, capY, 2, x, capY, capRadius * 2.1);
  glow.addColorStop(0, rgba(capColor, 0.26));
  glow.addColorStop(1, rgba(capColor, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, capY, capRadius * 2.1, 0, TAU);
  ctx.fill();

  ctx.fillStyle = stemColor;
  ctx.beginPath();
  ctx.roundRect(x - height * 0.09, capY, height * 0.18, baseY - capY, height * 0.08);
  ctx.fill();
  ctx.fillStyle = mixHex(stemColor, capColor, 0.45);
  ctx.beginPath();
  ctx.ellipse(x, capY, capRadius, height * 0.26, 0, Math.PI, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - capRadius, capY - 1.5, capRadius * 2, height * 0.08);
  ctx.fillStyle = rgba(spotColor, 0.85);
  for (const dx of [-0.42, 0, 0.44]) {
    ctx.beginPath();
    ctx.arc(x + capRadius * dx, capY - height * 0.12 - (dx === 0 ? height * 0.04 : 0), height * 0.055, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawReedCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.4;
  for (let i = -2; i <= 2; i += 1) {
    const lean = i * height * 0.12;
    const tipX = x + lean;
    const tipY = baseY - height * (0.72 + (i % 2 === 0 ? 0.28 : 0.08));
    ctx.beginPath();
    ctx.moveTo(x + i * 3, baseY);
    ctx.quadraticCurveTo(x + lean * 0.3, baseY - height * 0.5, tipX, tipY);
    ctx.stroke();
    if (i % 2 === 0) {
      ctx.beginPath();
      ctx.ellipse(tipX, tipY + height * 0.06, 2.6, height * 0.11, 0.16 * i, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCharredTrunkSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
  ember: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(5, height * 0.11);
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x - height * 0.06, baseY - height * 0.45, x + height * 0.04, baseY - height * 0.76);
  ctx.stroke();
  ctx.lineWidth = Math.max(3, height * 0.055);
  ctx.beginPath();
  ctx.moveTo(x - height * 0.01, baseY - height * 0.55);
  ctx.lineTo(x - height * 0.28, baseY - height * 0.72);
  ctx.moveTo(x + height * 0.02, baseY - height * 0.62);
  ctx.lineTo(x + height * 0.24, baseY - height * 0.86);
  ctx.stroke();
  ctx.strokeStyle = rgba(ember, 0.55);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - height * 0.02, baseY - height * 0.12);
  ctx.lineTo(x + height * 0.02, baseY - height * 0.46);
  ctx.stroke();
  ctx.restore();
}

function drawDomeSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  radius: number,
  color: string,
  light: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, baseY, radius, Math.PI, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = rgba(light, 0.8);
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.arc(x + i * radius * 0.36, baseY - radius * 0.24, 2.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawAntennaSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  color: string,
  light: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.lineTo(x, baseY - height);
  for (let i = 1; i <= 3; i += 1) {
    const y = baseY - (height * i) / 3.4;
    const w = 10 - i * 2;
    ctx.moveTo(x - w, y);
    ctx.lineTo(x + w, y);
  }
  ctx.stroke();
  ctx.fillStyle = rgba(light, 0.85);
  ctx.beginPath();
  ctx.arc(x, baseY - height - 2, 2.4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// --- Класс рендерера фона ---

/** Рисует и анимирует фоновые слои сцены (небо, облака, холмы, силуэты биома). */
export class BackgroundRenderer {
  private readonly scene: Phaser.Scene;
  private readonly biome: BiomeConfig;
  private readonly createdKeys: string[] = [];
  private readonly clouds: CloudState[] = [];
  private readonly skyTextureKey: string;
  private readonly hillsFarTextureKey: string;
  private readonly hillsNearTextureKey: string;
  private readonly cloudTextureKeys: readonly string[];

  private readonly skyImage: Phaser.GameObjects.Image;
  private readonly hillsFarImage: Phaser.GameObjects.Image;
  private readonly hillsNearImage: Phaser.GameObjects.Image;
  private readonly hillsFarBaseX = -HILLS_OVERSCAN;
  private readonly hillsFarBaseY = 0;
  private readonly hillsNearBaseX = -HILLS_OVERSCAN;
  private readonly hillsNearBaseY = 0;
  private readonly baseScrollX: number;
  private readonly baseScrollY: number;

  private elapsedMs = 0;
  private destroyed = false;

  constructor(scene: Phaser.Scene, biome: BiomeConfig = BIOMES[0]!) {
    this.scene = scene;
    this.biome = biome;
    this.baseScrollX = scene.cameras.main.scrollX;
    this.baseScrollY = scene.cameras.main.scrollY;

    backgroundTextureSequence += 1;
    const prefix = `toptanks-bg-v2-${biome.id}-${backgroundTextureSequence}`;
    this.skyTextureKey = `${prefix}-sky`;
    this.hillsFarTextureKey = `${prefix}-hills-far`;
    this.hillsNearTextureKey = `${prefix}-hills-near`;
    this.cloudTextureKeys = [
      `${prefix}-cloud-0`,
      `${prefix}-cloud-1`,
      `${prefix}-cloud-2`,
    ];

    this.skyImage = this.createSky();
    this.hillsFarImage = this.createHillsImage(
      this.hillsFarTextureKey,
      DEPTH.HILLS_FAR,
      (ctx) => drawHillsFar(ctx, this.biome),
    );
    this.hillsNearImage = this.createHillsImage(
      this.hillsNearTextureKey,
      DEPTH.HILLS_NEAR,
      (ctx) => drawHillsNear(ctx, this.biome),
    );
    this.createClouds();
  }

  /** dtMs — время кадра; слои параллакса читают тряску камеры и дрейфуют. */
  update(dtMs: number): void {
    if (this.destroyed) return;

    const safeDtMs = Number.isFinite(dtMs)
      ? Math.min(Math.max(dtMs, 0), MAX_FRAME_DT_MS)
      : 0;
    const dtSec = safeDtMs / 1000;
    this.elapsedMs += safeDtMs;

    for (const cloud of this.clouds) {
      cloud.driftX += cloud.speedPxPerSec * dtSec;
      if (cloud.driftX > WORLD_WIDTH) {
        cloud.driftX = -cloud.width;
      }
    }

    this.applyParallax();
  }

  /** Уничтожает объекты слоёв и удаляет созданные этим модулем текстуры. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.skyImage.destroy();
    this.hillsFarImage.destroy();
    this.hillsNearImage.destroy();
    for (const cloud of this.clouds) {
      cloud.image.destroy();
    }
    this.clouds.length = 0;

    for (const key of this.createdKeys) {
      if (this.scene.textures.exists(key)) {
        this.scene.textures.remove(key);
      }
    }
    this.createdKeys.length = 0;
  }

  private createCanvasTexture(
    key: string,
    width: number,
    height: number,
  ): Phaser.Textures.CanvasTexture {
    if (this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
    const texture = this.scene.textures.createCanvas(key, width, height);
    if (!texture) {
      throw new Error(`Не удалось создать текстуру фона "${key}".`);
    }
    this.createdKeys.push(key);
    return texture;
  }

  private createSky(): Phaser.GameObjects.Image {
    const texture = this.createCanvasTexture(this.skyTextureKey, WORLD_WIDTH, GAME.height);
    drawSky(texture.getContext(), this.biome);
    texture.refresh();

    return this.scene.add
      .image(0, 0, this.skyTextureKey)
      .setOrigin(0, 0)
      .setDepth(DEPTH.SKY);
  }

  private createHillsImage(
    key: string,
    depth: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): Phaser.GameObjects.Image {
    const textureWidth = WORLD_WIDTH + HILLS_OVERSCAN * 2;
    const texture = this.createCanvasTexture(key, textureWidth, GAME.height);
    paint(texture.getContext());
    texture.refresh();

    return this.scene.add
      .image(-HILLS_OVERSCAN, 0, key)
      .setOrigin(0, 0)
      .setDepth(depth);
  }

  private createClouds(): void {
    CLOUD_SHAPES.forEach((shape, index) => {
      const key = this.cloudTextureKeys[index];
      if (!key) return;
      const texture = this.createCanvasTexture(key, shape.width, shape.height);
      drawCloud(texture.getContext(), shape, this.biome.backdrop.cloud);
      texture.refresh();
    });

    for (const spec of CLOUD_SPECS) {
      const key = this.cloudTextureKeys[spec.shapeIndex];
      if (!key) continue;
      const image = this.scene.add
        .image(spec.startX, spec.y, key)
        .setOrigin(0, 0)
        .setScale(spec.scale)
        .setAlpha(spec.alpha)
        .setDepth(DEPTH.CLOUDS);
      this.clouds.push({
        image,
        baseY: spec.y,
        width: image.displayWidth,
        speedPxPerSec: CLOUD_BASE_SPEED_PX_PER_SEC * spec.speedFactor,
        driftX: spec.startX,
      });
    }
  }

  private applyParallax(): void {
    const camera = this.scene.cameras.main;
    const scrollDx = camera.scrollX - this.baseScrollX;
    const scrollDy = camera.scrollY - this.baseScrollY;

    let shakeX = 0;
    let shakeY = 0;
    const effect = camera.shakeEffect as unknown as ShakeEffectInternals | undefined;
    if (effect && effect.isRunning) {
      if (typeof effect._offsetX === 'number' && typeof effect._offsetY === 'number') {
        shakeX = effect._offsetX;
        shakeY = effect._offsetY;
      } else {
        // Запасной вариант, если внутренние поля Shake недоступны.
        const intensity = effect.intensity;
        const falloff = 1 - Math.min(Math.max(effect.progress, 0), 1);
        const ix = typeof intensity?.x === 'number' ? intensity.x : 0;
        const iy = typeof intensity?.y === 'number' ? intensity.y : 0;
        const zoom = typeof camera.zoom === 'number' ? camera.zoom : 1;
        shakeX =
          Math.sin(this.elapsedMs * FALLBACK_SHAKE_FREQ_X) * ix * camera.width * zoom * falloff;
        shakeY =
          Math.cos(this.elapsedMs * FALLBACK_SHAKE_FREQ_Y) * iy * camera.height * zoom * falloff;
      }
    }

    // Смещение переднего плана в экранных координатах (тряска минус скролл).
    const foregroundDx = shakeX - scrollDx;
    const foregroundDy = shakeY - scrollDy;
    // Phaser уже сдвигает весь мир на foreground; добираем разницу до коэффициента.
    const farOffsetX = (FAR_PARALLAX_FACTOR - 1) * foregroundDx;
    const farOffsetY = (FAR_PARALLAX_FACTOR - 1) * foregroundDy;
    const nearOffsetX = (NEAR_PARALLAX_FACTOR - 1) * foregroundDx;
    const nearOffsetY = (NEAR_PARALLAX_FACTOR - 1) * foregroundDy;

    // В зум-обзоре видимое окно шире базового: прижимаем слои к кадру, чтобы
    // параллакс не открывал пустые края карты (в обычном окне clamp не срабатывает).
    const view = computeCameraViewRect(
      camera.width,
      camera.height,
      camera.zoom,
      camera.scrollX,
      camera.scrollY,
    );
    const fitLayerX = (candidateX: number): number => {
      const minX = view.right - HILLS_TEXTURE_WIDTH;
      const maxX = view.left;
      if (minX > maxX) return candidateX;
      return Math.min(Math.max(candidateX, minX), maxX);
    };
    const farX = fitLayerX(this.hillsFarBaseX + farOffsetX);
    const nearX = fitLayerX(this.hillsNearBaseX + nearOffsetX);
    const farShiftX = farX - this.hillsFarBaseX;

    this.hillsFarImage.setPosition(farX, this.hillsFarBaseY + farOffsetY);
    this.hillsNearImage.setPosition(nearX, this.hillsNearBaseY + nearOffsetY);

    for (const cloud of this.clouds) {
      cloud.image.x = cloud.driftX + farShiftX;
      cloud.image.y = cloud.baseY + farOffsetY;
    }
  }
}
