// Чистая логика стихийных подтёков и следов на земле после взрыва (ТЗ 8.md §4, Спринт 5):
// детерминированный план полосок (seeded RNG), прогресс/кадры анимации, границы
// decal-региона, палитры стихий и остывание огня до угля.
// Без Phaser/DOM/таймеров — проверяется через `node --test` (см. terrainDrips.test.mjs).
// Импорты с `.ts`, чтобы Node 24 запускал модуль без сборки.

import type { ExplosionElement } from './combatJuice.ts';

/** Параметры стихийных подтёков (ТЗ 8.md §4): 5–9 полосок, 4–10 px, 18–55 px, 400–600 мс. */
export const TERRAIN_DRIPS = {
  minStripes: 5,
  maxStripes: 9,
  minWidthPx: 4,
  maxWidthPx: 10,
  minLengthPx: 18,
  maxLengthPx: 55,
  minDurationMs: 400,
  maxDurationMs: 600,
  minSteps: 10,
  maxSteps: 15,
  /** Старт полоски по нижней/боковой кромке кратера: доля радиуса. */
  rimStartMinRatio: 0.78,
  rimStartMaxRatio: 1,
  /** Разброс углов по нижней дуге кратера (рад, y вниз). */
  arcStartRad: Math.PI * 0.1,
  arcEndRad: Math.PI * 0.9,
  /** Максимальный горизонтальный уклон стекания (px). */
  maxDriftPx: 6,
  /** Максимальная задержка старта полоски (доля длительности). */
  maxDelayRatio: 0.32,
  /** Зигзаги-разряды электричества: резкие, 3–5 изломов. */
  electricMinZigzags: 3,
  electricMaxZigzags: 5,
  electricMinAmpPx: 5,
  electricMaxAmpPx: 11,
  /** Трещины обычного обгара: один лёгкий излом. */
  standardZigzags: 1,
  standardMinAmpPx: 1,
  standardMaxAmpPx: 3,
  /** Пузырьки кислоты вдоль полоски. */
  acidMinBubbles: 1,
  acidMaxBubbles: 3,
  bubbleMinRadiusPx: 1.6,
  bubbleMaxRadiusPx: 3.4,
} as const;

const DRIP_ELEMENTS: readonly ExplosionElement[] = [
  'standard',
  'fire',
  'cryo',
  'acid',
  'electric',
];

/** Входные данные кратера для генерации подтёков. */
export interface CraterDripInput {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly element?: ExplosionElement;
}

/** Пузырёк кислоты на полоске (появляется при достижении порога `at`). */
export interface DripBubble {
  /** Порог прогресса полоски 0..1, с которого пузырёк виден. */
  readonly at: number;
  /** Боковое смещение от оси полоски в долях её толщины (-1..1). */
  readonly side: number;
  /** Радиус пузырька в px. */
  readonly radius: number;
}

/** Одна вертикальная полоска подтёка, стекающая от кромки кратера вглубь грунта. */
export interface DripStripe {
  /** Старт X относительно центра кратера (px). */
  readonly offsetX: number;
  /** Старт Y относительно центра кратера (px, вниз). */
  readonly startY: number;
  /** Толщина полоски (4–10 px). */
  readonly width: number;
  /** Длина стекания (18–55 px). */
  readonly length: number;
  /** Горизонтальный уклон стекания (px на всю длину). */
  readonly driftX: number;
  /** Задержка старта (доля длительности анимации). */
  readonly delayRatio: number;
  /** Число изломов зигзага (0 — ровная полоска). */
  readonly zigzagCount: number;
  /** Амплитуда зигзага (px). */
  readonly zigzagAmp: number;
  /** Детерминированная фаза формы (направление первого излома и т.п.). */
  readonly phase: number;
  /** Пузырьки кислоты (только для acid). */
  readonly bubbles: readonly DripBubble[];
}

/** Детерминированный план подтёков одного кратера. */
export interface CraterDripPlan {
  readonly element: ExplosionElement;
  readonly seed: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly durationMs: number;
  readonly steps: number;
  readonly stripes: readonly DripStripe[];
}

/** Точка полилинии полоски в мировых координатах. */
export interface DripPoint {
  readonly x: number;
  readonly y: number;
}

/** Прямоугольник decal-региона (мировые координаты). */
export interface DripBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Состояние анимации на дискретном кадре/шаге. */
export interface DripFrameState {
  /** Номер шага 0..steps (всего steps обновлений текстуры). */
  readonly step: number;
  /** Линейный прогресс времени 0..1. */
  readonly progress: number;
  /** Анимация завершена — подтёки остаются на земле. */
  readonly complete: boolean;
}

/** Цветовая палитра подтёков стихии. */
export interface DripPalette {
  /** Цвет кромки кратера. */
  readonly rim: string;
  /** Основной цвет полоски. */
  readonly stripe: string;
  /** Яркая сердцевина/блик (лёд, огонь, кислота, молния). */
  readonly stripeHot: string;
  /** Конечный цвет остывания (огонь → уголь). */
  readonly stripeCool: string;
  /** Цвет пузырьков кислоты. */
  readonly bubble: string;
}

/** Детерминированный seed подтёков из (x, y, radius, element). */
export function hashCraterDrip(
  x: number,
  y: number,
  radius: number,
  element: ExplosionElement,
): number {
  const hx = Math.imul(Math.round(x * 13), 73856093);
  const hy = Math.imul(Math.round(y * 17), 19349663);
  const hr = Math.imul(Math.round(radius * 19), 83492791);
  const elementIndex = Math.max(0, DRIP_ELEMENTS.indexOf(element));
  const he = Math.imul(elementIndex + 1, 0x45d9f3b);
  return (hx ^ hy ^ hr ^ he) >>> 0;
}

/** Строит детерминированный план подтёков кратера; одинаковый вход даёт одинаковый план. */
export function createCraterDripPlan(input: CraterDripInput): CraterDripPlan {
  const element = input.element ?? 'standard';
  const x = finiteOr(input.x, 0);
  const y = finiteOr(input.y, 0);
  const radius = Math.max(0, finiteOr(input.radius, 0));
  const seed = hashCraterDrip(x, y, radius, element);
  const rand = createSeededRandom(seed);

  const stripeCount = randInt(rand, TERRAIN_DRIPS.minStripes, TERRAIN_DRIPS.maxStripes);
  const durationMs = Math.round(
    randRange(rand, TERRAIN_DRIPS.minDurationMs, TERRAIN_DRIPS.maxDurationMs),
  );
  const steps = randInt(rand, TERRAIN_DRIPS.minSteps, TERRAIN_DRIPS.maxSteps);
  const widthFracs = shuffledStratified(stripeCount, rand);
  const lengthFracs = shuffledStratified(stripeCount, rand);
  const stripes: DripStripe[] = [];

  for (let i = 0; i < stripeCount; i += 1) {
    const arcT = clamp01((i + 0.18 + rand() * 0.64) / stripeCount);
    const angle =
      TERRAIN_DRIPS.arcStartRad +
      (TERRAIN_DRIPS.arcEndRad - TERRAIN_DRIPS.arcStartRad) * arcT;
    const rimRatio = randRange(
      rand,
      TERRAIN_DRIPS.rimStartMinRatio,
      TERRAIN_DRIPS.rimStartMaxRatio,
    );
    const offsetX = Math.cos(angle) * radius * rimRatio;
    const startY = Math.sin(angle) * radius * rimRatio;
    const width = clamp(
      TERRAIN_DRIPS.minWidthPx +
        widthFracs[i] * (TERRAIN_DRIPS.maxWidthPx - TERRAIN_DRIPS.minWidthPx),
      TERRAIN_DRIPS.minWidthPx,
      TERRAIN_DRIPS.maxWidthPx,
    );
    const length = clamp(
      TERRAIN_DRIPS.minLengthPx +
        lengthFracs[i] * (TERRAIN_DRIPS.maxLengthPx - TERRAIN_DRIPS.minLengthPx),
      TERRAIN_DRIPS.minLengthPx,
      TERRAIN_DRIPS.maxLengthPx,
    );
    const driftX = (rand() - 0.5) * 2 * TERRAIN_DRIPS.maxDriftPx;
    const delayRatio = rand() * TERRAIN_DRIPS.maxDelayRatio;
    const zigzag = resolveZigzag(element, rand);
    const phase = rand();
    const bubbles = element === 'acid' ? createBubbles(rand) : [];

    stripes.push({
      offsetX,
      startY,
      width,
      length,
      driftX,
      delayRatio,
      zigzagCount: zigzag.zigzagCount,
      zigzagAmp: zigzag.zigzagAmp,
      phase,
      bubbles,
    });
  }

  return { element, seed, x, y, radius, durationMs, steps, stripes };
}

/**
 * Прогресс отдельной полоски 0..1 с учётом её задержки старта.
 * Плавный ease-out: полоска быстро начинает стекать и мягко замедляется к концу.
 */
export function stripeProgressAt(
  stripe: DripStripe,
  elapsedMs: number,
  durationMs: number,
): number {
  if (!(durationMs > 0)) return 1;
  const time = Number.isFinite(elapsedMs) ? clamp01(elapsedMs / durationMs) : 1;
  const delay = clamp(stripe.delayRatio, 0, 0.45);
  if (time <= delay) return 0;
  const local = clamp01((time - delay) / (1 - delay));
  return 1 - (1 - local) * (1 - local);
}

/** Дискретный кадр анимации: 0..steps, за steps шагов анимация завершается. */
export function dripFrameAt(plan: CraterDripPlan, elapsedMs: number): DripFrameState {
  const steps = Math.max(1, Math.round(plan.steps));
  if (!(plan.durationMs > 0)) {
    return { step: steps, progress: 1, complete: true };
  }
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : plan.durationMs;
  if (elapsed >= plan.durationMs) {
    return { step: steps, progress: 1, complete: true };
  }
  const progress = elapsed / plan.durationMs;
  const step = Math.min(steps, Math.floor(progress * steps));
  return { step, progress, complete: false };
}

/** Границы decal-региона: кромка кратера + все полоски с запасом на зигзаг/пузырьки. */
export function getDripPlanBounds(plan: CraterDripPlan, rimExtraPx: number = 0): DripBounds {
  const rimExtra = Math.max(0, finiteOr(rimExtraPx, 0));
  const rimRadius = Math.max(0, plan.radius) + rimExtra;
  let minX = plan.x - rimRadius;
  let maxX = plan.x + rimRadius;
  let minY = plan.y - rimRadius;
  let maxY = plan.y + rimRadius;

  for (const stripe of plan.stripes) {
    const startX = plan.x + stripe.offsetX;
    const startY = plan.y + stripe.startY;
    const endX = startX + stripe.driftX;
    const endY = startY + stripe.length;
    const padX = stripe.width / 2 + stripe.zigzagAmp + TERRAIN_DRIPS.bubbleMaxRadiusPx;
    const padBottom = stripe.width / 2 + TERRAIN_DRIPS.bubbleMaxRadiusPx;
    minX = Math.min(minX, startX - padX, endX - padX);
    maxX = Math.max(maxX, startX + padX, endX + padX);
    minY = Math.min(minY, startY - stripe.width / 2);
    maxY = Math.max(maxY, endY + padBottom);
  }

  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * Полилиния полоски от кромки вниз: 2 точки для ровной,
 * zigzagCount+2 точек для зигзага (крайние точки фиксированы).
 */
export function buildDripPoints(
  stripe: DripStripe,
  startX: number,
  startY: number,
): DripPoint[] {
  const endX = startX + stripe.driftX;
  const endY = startY + stripe.length;
  const points: DripPoint[] = [{ x: startX, y: startY }];
  const count = Math.max(0, Math.round(stripe.zigzagCount));
  if (count <= 0) {
    points.push({ x: endX, y: endY });
    return points;
  }

  const dx = endX - startX;
  const dy = endY - startY;
  const length = Math.hypot(dx, dy) || 1;
  const normalX = dy / length;
  const normalY = -dx / length;
  const direction = stripe.phase >= 0.5 ? 1 : -1;

  for (let i = 1; i <= count; i += 1) {
    const t = i / (count + 1);
    const side = i % 2 === 1 ? direction : -direction;
    const scale = 0.7 + 0.6 * fract(stripe.phase * 7.13 + i * 0.37);
    const amp = stripe.zigzagAmp * scale * side;
    points.push({
      x: startX + dx * t + normalX * amp,
      y: startY + dy * t + normalY * amp,
    });
  }
  points.push({ x: endX, y: endY });
  return points;
}

/** Часть полилинии до доли прогресса 0..1 (с интерполяцией последней точки). */
export function trimDripPoints(
  points: readonly DripPoint[],
  progress: number,
): DripPoint[] {
  if (points.length === 0) return [];
  const p = clamp01(Number.isFinite(progress) ? progress : 1);
  if (p <= 0) return [points[0]];
  if (p >= 1) return [...points];

  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const segment = Math.hypot(
      points[i].x - points[i - 1].x,
      points[i].y - points[i - 1].y,
    );
    lengths.push(segment);
    total += segment;
  }
  if (!(total > 0)) return [points[0]];

  let remaining = total * p;
  const trimmed: DripPoint[] = [points[0]];
  for (let i = 1; i < points.length; i += 1) {
    const segment = lengths[i - 1];
    if (remaining >= segment) {
      trimmed.push(points[i]);
      remaining -= segment;
    } else {
      const t = segment > 0 ? remaining / segment : 0;
      const prev = points[i - 1];
      const curr = points[i];
      trimmed.push({
        x: prev.x + (curr.x - prev.x) * t,
        y: prev.y + (curr.y - prev.y) * t,
      });
      return trimmed;
    }
  }
  return trimmed;
}

/** Точка на полилинии на доле пути 0..1 (для позиционирования пузырьков). */
export function pointAlongDrip(points: readonly DripPoint[], progress: number): DripPoint {
  const trimmed = trimDripPoints(points, progress);
  return trimmed[trimmed.length - 1] ?? { x: 0, y: 0 };
}

/** Палитра подтёков стихии; для standard цвет обгара берётся из палитры биома. */
export function resolveDripPalette(
  element: ExplosionElement,
  biomeScorched: string,
): DripPalette {
  switch (element) {
    case 'cryo':
      return {
        rim: '#cfefff',
        stripe: '#5bc8ff',
        stripeHot: '#eaf9ff',
        stripeCool: '#2ea8e6',
        bubble: '#bae6fd',
      };
    case 'fire':
      return {
        rim: '#ff8a3d',
        stripe: '#ff8a2e',
        stripeHot: '#fff1a8',
        stripeCool: '#3a2620',
        bubble: '#ffd166',
      };
    case 'acid':
      return {
        rim: '#a3e635',
        stripe: '#9cff3d',
        stripeHot: '#eaffb0',
        stripeCool: '#3f7a1a',
        bubble: '#c6ff5e',
      };
    case 'electric':
      return {
        rim: '#a78bfa',
        stripe: '#a78bfa',
        stripeHot: '#e0e7ff',
        stripeCool: '#4c1d95',
        bubble: '#c4b5fd',
      };
    case 'standard':
    default: {
      const base = normalizeHexColor(biomeScorched, '#2a2320');
      return {
        rim: base,
        stripe: base,
        stripeHot: mixHexColor(base, '#000000', 0.35),
        stripeCool: base,
        bubble: base,
      };
    }
  }
}

/** Линейное смешивание двух hex-цветов `#rrggbb`; amount 0..1. */
export function mixHexColor(from: string, to: string, amount: number): string {
  const a = parseHexColor(from);
  const b = parseHexColor(to);
  const t = clamp01(Number.isFinite(amount) ? amount : 0);
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `#${toHexChannel(r)}${toHexChannel(g)}${toHexChannel(bl)}`;
}

/** Цвет основного штриха с учётом остывания (огонь темнеет до угля). */
export function resolveDripEdgeColor(
  element: ExplosionElement,
  palette: DripPalette,
  progress: number,
): string {
  if (element !== 'fire') return palette.stripe;
  return mixHexColor(palette.stripe, palette.stripeCool, fireCooling(progress));
}

/** Цвет яркой сердцевины/блика с учётом остывания огня до угля. */
export function resolveDripCoreColor(
  element: ExplosionElement,
  palette: DripPalette,
  progress: number,
): string {
  if (element !== 'fire') return palette.stripeHot;
  const coal = mixHexColor(palette.stripeCool, '#000000', 0.35);
  return mixHexColor(palette.stripeHot, coal, fireCooling(progress));
}

/** Огненные подтёки остывают после ~35% прогресса, плавно переходя в уголь. */
function fireCooling(progress: number): number {
  const t = clamp01(Number.isFinite(progress) ? progress : 0);
  const start = 0.35;
  if (t <= start) return 0;
  const u = (t - start) / (1 - start);
  return u * u * (3 - 2 * u);
}

function resolveZigzag(
  element: ExplosionElement,
  rand: () => number,
): { zigzagCount: number; zigzagAmp: number } {
  if (element === 'electric') {
    return {
      zigzagCount: randInt(
        rand,
        TERRAIN_DRIPS.electricMinZigzags,
        TERRAIN_DRIPS.electricMaxZigzags,
      ),
      zigzagAmp: randRange(
        rand,
        TERRAIN_DRIPS.electricMinAmpPx,
        TERRAIN_DRIPS.electricMaxAmpPx,
      ),
    };
  }
  if (element === 'standard') {
    return {
      zigzagCount: TERRAIN_DRIPS.standardZigzags,
      zigzagAmp: randRange(
        rand,
        TERRAIN_DRIPS.standardMinAmpPx,
        TERRAIN_DRIPS.standardMaxAmpPx,
      ),
    };
  }
  return { zigzagCount: 0, zigzagAmp: 0 };
}

function createBubbles(rand: () => number): DripBubble[] {
  const count = randInt(
    rand,
    TERRAIN_DRIPS.acidMinBubbles,
    TERRAIN_DRIPS.acidMaxBubbles,
  );
  const fracs = stratified(count, rand);
  const bubbles: DripBubble[] = [];
  for (let i = 0; i < count; i += 1) {
    bubbles.push({
      at: clamp(0.2 + 0.72 * fracs[i], 0.15, 0.96),
      side: rand() * 2 - 1,
      radius: randRange(
        rand,
        TERRAIN_DRIPS.bubbleMinRadiusPx,
        TERRAIN_DRIPS.bubbleMaxRadiusPx,
      ),
    });
  }
  bubbles.sort((a, b) => a.at - b.at);
  return bubbles;
}

/** Стратифицированные доли 0..1: гарантируют разброс толщин и длин полосок. */
function shuffledStratified(count: number, rand: () => number): number[] {
  const values = stratified(count, rand);
  for (let i = values.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const temp = values[i];
    values[i] = values[j];
    values[j] = temp;
  }
  return values;
}

function stratified(count: number, rand: () => number): number[] {
  const values: number[] = [];
  for (let i = 0; i < count; i += 1) {
    values.push((i + rand()) / count);
  }
  return values;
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

function randRange(rand: () => number, min: number, max: number): number {
  return min + rand() * (max - min);
}

function randInt(rand: () => number, min: number, max: number): number {
  return clamp(min + Math.floor(rand() * (max - min + 1)), min, max);
}

function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const normalized = normalizeHexColor(hex, '#000000');
  const value = Number.parseInt(normalized.slice(1), 16);
  return {
    r: (value >> 16) & 0xff,
    g: (value >> 8) & 0xff,
    b: value & 0xff,
  };
}

function normalizeHexColor(hex: string, fallback: string): string {
  if (typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex.trim())) {
    return hex.trim().toLowerCase();
  }
  return fallback;
}

function toHexChannel(value: number): string {
  return clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0');
}

function fract(value: number): number {
  return value - Math.floor(value);
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
