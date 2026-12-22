// Фон TopTanks в стиле Tank Stars: градиентное небо без шва, мягкие облака,
// холмы кривыми Безье и приглушённые силуэты у линии горизонта.
// Вся статика рисуется один раз в CanvasTexture; update() только двигает слои.

import type Phaser from 'phaser';
import { GAME } from '../game/constants';
import { DEPTH, THEME } from '../ui/theme';

const TAU = Math.PI * 2;
const BG = THEME.colors.bg;

// Уникальные ключи текстур этого модуля: при рестарте сцены старые удаляются.
const TEXTURE_KEY_PREFIX = 'toptanks-bg-v1-';
const SKY_TEXTURE_KEY = `${TEXTURE_KEY_PREFIX}sky`;
const HILLS_FAR_TEXTURE_KEY = `${TEXTURE_KEY_PREFIX}hills-far`;
const HILLS_NEAR_TEXTURE_KEY = `${TEXTURE_KEY_PREFIX}hills-near`;
const CLOUD_TEXTURE_KEYS = [
  `${TEXTURE_KEY_PREFIX}cloud-0`,
  `${TEXTURE_KEY_PREFIX}cloud-1`,
  `${TEXTURE_KEY_PREFIX}cloud-2`,
] as const;

// Горизонтальный запас текстур холмов, чтобы параллакс не открывал край слоя.
const HILLS_OVERSCAN = 32;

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

// 4–6 облаков на разной высоте, alpha 0.15–0.25.
const CLOUD_SPECS: readonly CloudSpec[] = [
  { shapeIndex: 0, startX: 40, y: 92, alpha: 0.22, scale: 1.05, speedFactor: 1.0 },
  { shapeIndex: 1, startX: 330, y: 52, alpha: 0.16, scale: 0.8, speedFactor: 0.85 },
  { shapeIndex: 2, startX: 610, y: 128, alpha: 0.2, scale: 1.15, speedFactor: 1.1 },
  { shapeIndex: 1, startX: 842, y: 196, alpha: 0.18, scale: 0.68, speedFactor: 0.9 },
  { shapeIndex: 0, startX: 176, y: 232, alpha: 0.15, scale: 0.78, speedFactor: 1.05 },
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
  { x: 48, y: 430 },
  { x: 152, y: 392 },
  { x: 268, y: 420 },
  { x: 386, y: 378 },
  { x: 512, y: 410 },
  { x: 648, y: 384 },
  { x: 776, y: 422 },
  { x: 896, y: 394 },
  { x: GAME.width + HILLS_OVERSCAN, y: 426 },
];
const FAR_FRONT_ANCHORS: readonly HillAnchor[] = [
  { x: -HILLS_OVERSCAN, y: 474 },
  { x: 64, y: 452 },
  { x: 184, y: 474 },
  { x: 310, y: 442 },
  { x: 448, y: 468 },
  { x: 588, y: 446 },
  { x: 728, y: 474 },
  { x: 858, y: 452 },
  { x: GAME.width + HILLS_OVERSCAN, y: 470 },
];

// Ближний слой: гряда у горизонта (terrain baseline ≈ 505) + силуэты.
const NEAR_RIDGE_ANCHORS: readonly HillAnchor[] = [
  { x: -HILLS_OVERSCAN, y: 486 },
  { x: 90, y: 470 },
  { x: 210, y: 488 },
  { x: 340, y: 462 },
  { x: 480, y: 482 },
  { x: 610, y: 464 },
  { x: 740, y: 486 },
  { x: 870, y: 468 },
  { x: GAME.width + HILLS_OVERSCAN, y: 482 },
];
const NEAR_RIDGE_GRADIENT_TOP_Y = 460;
const NEAR_RIDGE_BOTTOM_SKY_MIX = 0.22;

interface TreeSpec {
  readonly x: number;
  readonly baseY: number;
  readonly height: number;
  readonly crownWidth: number;
}

// Деревья со скруглёнными кронами в 3 яруса; основания прячутся за рельефом.
const NEAR_TREES: readonly TreeSpec[] = [
  { x: 70, baseY: 528, height: 112, crownWidth: 60 },
  { x: 140, baseY: 522, height: 86, crownWidth: 48 },
  { x: 320, baseY: 526, height: 102, crownWidth: 56 },
  { x: 395, baseY: 530, height: 76, crownWidth: 42 },
  { x: 598, baseY: 526, height: 110, crownWidth: 58 },
  { x: 664, baseY: 532, height: 84, crownWidth: 46 },
  { x: 868, baseY: 524, height: 106, crownWidth: 56 },
  { x: 932, baseY: 530, height: 84, crownWidth: 44 },
];

interface TreeTier {
  readonly centerRatio: number;
  readonly radiusXRatio: number;
  readonly radiusYRatio: number;
}

const TREE_TIERS: readonly TreeTier[] = [
  { centerRatio: 0.5, radiusXRatio: 0.5, radiusYRatio: 0.19 },
  { centerRatio: 0.68, radiusXRatio: 0.42, radiusYRatio: 0.18 },
  { centerRatio: 0.84, radiusXRatio: 0.32, radiusYRatio: 0.16 },
];
const TREE_TRUNK_WIDTH_RATIO = 0.1;
const TREE_MIN_TRUNK_WIDTH = 3.5;
const TREE_TRUNK_HEIGHT_RATIO = 0.5;
const TREE_TRUNK_SKY_MIX = 0.28;

interface BushSpec {
  readonly x: number;
  readonly baseY: number;
  readonly width: number;
  readonly height: number;
}

const NEAR_BUSHES: readonly BushSpec[] = [
  { x: 28, baseY: 520, width: 78, height: 26 },
  { x: 112, baseY: 512, width: 90, height: 30 },
  { x: 190, baseY: 518, width: 62, height: 22 },
  { x: 282, baseY: 514, width: 88, height: 28 },
  { x: 372, baseY: 520, width: 70, height: 24 },
  { x: 462, baseY: 516, width: 92, height: 30 },
  { x: 552, baseY: 520, width: 66, height: 22 },
  { x: 690, baseY: 514, width: 84, height: 28 },
  { x: 800, baseY: 520, width: 72, height: 24 },
  { x: 888, baseY: 516, width: 90, height: 30 },
  { x: 952, baseY: 522, width: 58, height: 22 },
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

// Столбы ЛЭП с провисающими проводами.
const POWER_POLE_XS = [236, 754] as const;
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

// --- Отрисовка статики ---

function drawSky(ctx: CanvasRenderingContext2D): void {
  const width = GAME.width;
  const height = GAME.height;

  // Плавный вертикальный градиент без горизонтального шва.
  const skyGradient = ctx.createLinearGradient(0, 0, 0, height);
  skyGradient.addColorStop(0, BG.skyTop);
  skyGradient.addColorStop(SKY_MID_STOP, BG.skyMid);
  skyGradient.addColorStop(1, BG.skyBottom);
  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, width, height);

  // Мягкая радиальная подсветка у горизонта (нижняя треть).
  ctx.save();
  ctx.translate(width * HORIZON_GLOW.xRatio, height * HORIZON_GLOW.yRatio);
  ctx.scale(1, HORIZON_GLOW.squashY);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, HORIZON_GLOW.radius);
  glow.addColorStop(0, rgba(BG.horizonGlow, HORIZON_GLOW.alpha));
  glow.addColorStop(
    HORIZON_GLOW.midStop,
    rgba(BG.horizonGlow, HORIZON_GLOW.alpha * HORIZON_GLOW.midAlphaFactor),
  );
  glow.addColorStop(1, rgba(BG.horizonGlow, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, HORIZON_GLOW.radius, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Мягкое солнце низкой прозрачности: широкое свечение + деликатное ядро.
  const sunX = width * SUN.xRatio;
  const sunY = height * SUN.yRatio;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, SUN.glowRadius);
  sunGlow.addColorStop(0, rgba(BG.sun, SUN.glowAlpha));
  sunGlow.addColorStop(1, rgba(BG.sun, 0));
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, SUN.glowRadius, 0, TAU);
  ctx.fill();

  const sunCore = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, SUN.coreRadius);
  sunCore.addColorStop(0, rgba(BG.sun, SUN.coreAlpha));
  sunCore.addColorStop(1, rgba(BG.sun, 0));
  ctx.fillStyle = sunCore;
  ctx.beginPath();
  ctx.arc(sunX, sunY, SUN.coreRadius, 0, TAU);
  ctx.fill();
}

function drawCloud(ctx: CanvasRenderingContext2D, shape: CloudShape): void {
  ctx.clearRect(0, 0, shape.width, shape.height);

  // Силуэт: плоское основание + перекрывающиеся бугры одним цветом (без швов).
  ctx.fillStyle = BG.cloud;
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
  soften.addColorStop(0, rgba(BG.cloud, CLOUD_TOP_ALPHA));
  soften.addColorStop(CLOUD_MID_STOP, rgba(BG.cloud, CLOUD_MID_ALPHA));
  soften.addColorStop(1, rgba(BG.cloud, 1));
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

function drawHillsFar(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.translate(HILLS_OVERSCAN, 0);

  ctx.fillStyle = mixHex(BG.hillsFar, BG.skyBottom, FAR_BACK_SKY_MIX);
  fillRidge(ctx, FAR_BACK_ANCHORS);

  ctx.fillStyle = BG.hillsFar;
  fillRidge(ctx, FAR_FRONT_ANCHORS);

  ctx.restore();
}

function drawWires(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = WIRE_LINE_WIDTH;
  ctx.lineCap = 'round';
  ctx.globalAlpha = WIRE_ALPHA;

  const edgeLeftX = -HILLS_OVERSCAN;
  const edgeRightX = GAME.width + HILLS_OVERSCAN;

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

function drawTrees(ctx: CanvasRenderingContext2D): void {
  const trunkColor = mixHex(BG.tree, BG.skyTop, TREE_TRUNK_SKY_MIX);
  const crownColor = BG.tree;

  for (const tree of NEAR_TREES) {
    const trunkWidth = Math.max(
      TREE_MIN_TRUNK_WIDTH,
      tree.crownWidth * TREE_TRUNK_WIDTH_RATIO,
    );
    const trunkTopY = tree.baseY - tree.height * TREE_TRUNK_HEIGHT_RATIO;

    ctx.fillStyle = trunkColor;
    ctx.beginPath();
    ctx.roundRect(
      tree.x - trunkWidth / 2,
      trunkTopY,
      trunkWidth,
      tree.baseY - trunkTopY,
      trunkWidth / 2,
    );
    ctx.fill();

    ctx.fillStyle = crownColor;
    for (const tier of TREE_TIERS) {
      const centerY = tree.baseY - tree.height * tier.centerRatio;
      ctx.beginPath();
      ctx.ellipse(
        tree.x,
        centerY,
        tree.crownWidth * tier.radiusXRatio,
        tree.height * tier.radiusYRatio,
        0,
        0,
        TAU,
      );
      ctx.fill();
    }
  }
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

function drawHillsNear(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.translate(HILLS_OVERSCAN, 0);

  const ridgeGradient = ctx.createLinearGradient(0, NEAR_RIDGE_GRADIENT_TOP_Y, 0, GAME.height);
  ridgeGradient.addColorStop(0, BG.hillsNear);
  ridgeGradient.addColorStop(1, mixHex(BG.hillsNear, BG.skyTop, NEAR_RIDGE_BOTTOM_SKY_MIX));
  ctx.fillStyle = ridgeGradient;
  fillRidge(ctx, NEAR_RIDGE_ANCHORS);

  const poleColor = mixHex(BG.tree, BG.skyTop, POLE_SKY_MIX);
  drawWires(ctx, poleColor);
  drawPoles(ctx, poleColor);
  drawTrees(ctx);
  drawBushes(ctx, mixHex(BG.tree, BG.hillsNear, BUSH_HILLS_NEAR_MIX));

  ctx.restore();
}

/** Рисует и анимирует фоновые слои сцены (небо, облака, холмы, силуэты). */
export class BackgroundRenderer {
  private readonly scene: Phaser.Scene;
  private readonly createdKeys: string[] = [];
  private readonly clouds: CloudState[] = [];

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

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.baseScrollX = scene.cameras.main.scrollX;
    this.baseScrollY = scene.cameras.main.scrollY;

    this.skyImage = this.createSky();
    this.hillsFarImage = this.createHillsImage(
      HILLS_FAR_TEXTURE_KEY,
      DEPTH.HILLS_FAR,
      drawHillsFar,
    );
    this.hillsNearImage = this.createHillsImage(
      HILLS_NEAR_TEXTURE_KEY,
      DEPTH.HILLS_NEAR,
      drawHillsNear,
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
      if (cloud.driftX > GAME.width) {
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
    const texture = this.createCanvasTexture(SKY_TEXTURE_KEY, GAME.width, GAME.height);
    drawSky(texture.getContext());
    texture.refresh();

    return this.scene.add
      .image(0, 0, SKY_TEXTURE_KEY)
      .setOrigin(0, 0)
      .setDepth(DEPTH.SKY);
  }

  private createHillsImage(
    key: string,
    depth: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): Phaser.GameObjects.Image {
    const textureWidth = GAME.width + HILLS_OVERSCAN * 2;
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
      const key = CLOUD_TEXTURE_KEYS[index];
      if (!key) return;
      const texture = this.createCanvasTexture(key, shape.width, shape.height);
      drawCloud(texture.getContext(), shape);
      texture.refresh();
    });

    for (const spec of CLOUD_SPECS) {
      const key = CLOUD_TEXTURE_KEYS[spec.shapeIndex];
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

    this.hillsFarImage.setPosition(
      this.hillsFarBaseX + farOffsetX,
      this.hillsFarBaseY + farOffsetY,
    );
    this.hillsNearImage.setPosition(
      this.hillsNearBaseX + nearOffsetX,
      this.hillsNearBaseY + nearOffsetY,
    );

    for (const cloud of this.clouds) {
      cloud.image.x = cloud.driftX + farOffsetX;
      cloud.image.y = cloud.baseY + farOffsetY;
    }
  }
}
