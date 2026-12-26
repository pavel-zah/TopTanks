// Живая кислота (Tank Stars style): отдельный слой на DEPTH.ACID.
// Рисует узкую полосу-текстуру от acidTopY до низа карты: вертикальный градиент
// (яркая кромка -> плотная тёмная масса), синусоидальную волну из двух гармоник
// и 5–8 медленно всплывающих и лопающихся пузырьков.

import type Phaser from 'phaser';
import { GAME, VERTICAL_BLEED, WORLD_WIDTH } from '../game/constants';
import type { BiomeLiquidPalette } from '../game/biomesConfig';
import { DEPTH, THEME } from '../ui/theme';
import { RedrawThrottle } from './redrawThrottle';

/** Параметры отрисовки и анимации кислоты. */
const ACID_ART = {
  // Волна поднимается над acidTopY на baseRaise + две синусоиды (суммарно ~5 px,
  // но всегда остаётся у кромки кислоты и не заходит на танки).
  waveBaseRaise: 2.5,
  waveAmp1: 1.8,
  waveAmp2: 0.75,
  waveLength1: 190,
  waveLength2: 86,
  waveSpeed1: 1.35, // рад/с
  waveSpeed2: -2.1,
  wavePhase2: 1.6,
  waveSampleStep: 12,
  waveTopPadding: 1,
  crestLineWidth: 1.6,
  crestAlpha: 0.9,
  foamDepth: 5,
  foamAlpha: 0.24,
  // Пузырьки: детерминированные параметры, цикл «всплытие -> лопание».
  bubbleCount: 16,
  bubbleSeed: 0xac1d2026,
  bubbleMinRadius: 1.4,
  bubbleMaxRadius: 3.1,
  bubbleSizeScaleMin: 0.65,
  bubbleSizeScaleMax: 2,
  bubbleBandReferenceHeight: 24,
  bubbleMinSpeed: 4.5, // px/s
  bubbleMaxSpeed: 7,
  bubbleSwayMin: 1.5,
  bubbleSwayMax: 4.5,
  bubbleSwaySpeedMin: 1.2,
  bubbleSwaySpeedMax: 2.3,
  bubbleRisePortion: 0.84,
  bubbleLineWidth: 1.1,
  bubbleAlpha: 0.78,
  bubbleHighlightAlpha: 0.9,
  bubblePopGrow: 1.1,
  // Глубинная подложка ниже дна мира (VERTICAL_BLEED.ground): затемнение deep-цвета книзу.
  deepBleedDarken: 0.32,
  deepDepthOffset: 0.5,
  // Ограничение шага времени, чтобы после сворачивания вкладки волна не прыгала.
  maxDtMs: 100,
  // Троттлинг перерисовки CanvasTexture: ~30 Гц вместо каждого кадра (на 60/120 Гц).
  // Время wave/пузырьков идёт по elapsedMs каждый кадр, поэтому скорость волны не меняется.
  redrawIntervalMs: 33,
} as const;

const TAU = Math.PI * 2;
const WAVE_K1 = TAU / ACID_ART.waveLength1;
const WAVE_K2 = TAU / ACID_ART.waveLength2;
const WAVE_MAX_RAISE =
  ACID_ART.waveBaseRaise + ACID_ART.waveAmp1 + ACID_ART.waveAmp2;
const WAVE_SAMPLES_X = buildWaveSampleXs();

interface AcidColors {
  readonly light: string;
  readonly main: string;
  readonly mid: string;
  readonly dark: string;
  readonly deep: string;
}

/** Палитра жидкости: из биома, с откатом на THEME (кислота по умолчанию). */
function createAcidColors(palette?: BiomeLiquidPalette): AcidColors {
  return {
    light: palette?.light ?? THEME.colors.actors.acid.light,
    main: palette?.main ?? THEME.colors.actors.acid.main,
    mid: palette?.mid ?? THEME.colors.actors.acid.mid,
    dark: palette?.dark ?? THEME.colors.actors.acid.dark,
    deep: palette?.deep ?? THEME.colors.actors.acid.deep,
  };
}

/** Уникальный индекс текстуры на процесс: ключи не конфликтуют при scene.restart(). */
let acidTextureSequence = 0;

interface AcidBubble {
  x: number;
  radius: number;
  startY: number;
  endY: number;
  periodMs: number;
  phase: number;
  swayAmp: number;
  swaySpeed: number;
}

/**
 * Слой кислоты (CanvasTexture + Image на DEPTH.ACID).
 * update(dtMs) перерисовывает только узкую полосу WORLD_WIDTH×(band + запас волны),
 * без создания объектов и строк в кадре.
 */
export class AcidRenderer {
  private readonly scene: Phaser.Scene;
  private readonly textureKey: string;
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly context: CanvasRenderingContext2D;
  private readonly image: Phaser.GameObjects.Image;
  private readonly deepTextureKey: string;
  private readonly deepExtension: Phaser.GameObjects.Image;
  private readonly width: number;
  private readonly height: number;
  /** Исходная верхняя Y текстуры кислоты (без подъёма). */
  private readonly baseImageY: number;
  /** Локальная Y-координата acidTopY внутри текстуры. */
  private readonly acidTopLocal: number;
  /** Высота полосы кислоты (без запаса под гребень волны). */
  private readonly bandHeight: number;
  private readonly gradient: CanvasGradient;
  private readonly bubbles: AcidBubble[];
  private readonly colors: AcidColors;
  private readonly belowBody: Phaser.GameObjects.Graphics;
  private readonly redrawThrottle = new RedrawThrottle(ACID_ART.redrawIntervalMs);
  private raisePx = 0;
  private elapsedMs = 0;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    acidTopY: number,
    palette?: BiomeLiquidPalette,
  ) {
    this.scene = scene;
    this.colors = createAcidColors(palette);
    const width = WORLD_WIDTH;
    // Текстура начинается чуть выше acidTopY, чтобы гребень волны не обрезался.
    const topY = Math.max(
      0,
      Math.floor(acidTopY - (WAVE_MAX_RAISE + ACID_ART.waveTopPadding)),
    );
    const height = Math.max(1, GAME.height - topY);
    this.width = width;
    this.height = height;
    this.baseImageY = topY;
    this.acidTopLocal = Math.max(0, acidTopY - topY);
    this.bandHeight = Math.max(0, GAME.height - acidTopY);

    acidTextureSequence += 1;
    this.textureKey = `acid-layer-${acidTextureSequence}`;
    if (scene.textures.exists(this.textureKey)) {
      scene.textures.remove(this.textureKey);
    }
    const texture = scene.textures.createCanvas(this.textureKey, width, height);
    if (!texture) {
      throw new Error(`Не удалось создать текстуру кислоты "${this.textureKey}".`);
    }
    this.texture = texture;
    this.context = texture.getContext();
    this.gradient = this.createBodyGradient();
    this.bubbles = this.createBubbles();

    // Статичное продолжение кислоты ниже дна мира (WORLD_WIDTH×VERTICAL_BLEED.ground):
    // закрывает пустоту под картой при любом зуме/тряске без перерисовки каждый кадр.
    this.deepTextureKey = `${this.textureKey}-deep`;
    if (scene.textures.exists(this.deepTextureKey)) {
      scene.textures.remove(this.deepTextureKey);
    }
    const deepTexture = scene.textures.createCanvas(
      this.deepTextureKey,
      width,
      VERTICAL_BLEED.ground,
    );
    if (!deepTexture) {
      throw new Error(`Не удалось создать текстуру глубины кислоты "${this.deepTextureKey}".`);
    }
    const deepCtx = deepTexture.getContext();
    const deepGradient = deepCtx.createLinearGradient(0, 0, 0, VERTICAL_BLEED.ground);
    deepGradient.addColorStop(0, this.colors.deep);
    deepGradient.addColorStop(
      1,
      mixHex(this.colors.deep, '#000000', ACID_ART.deepBleedDarken),
    );
    deepCtx.fillStyle = deepGradient;
    deepCtx.fillRect(0, 0, width, VERTICAL_BLEED.ground);
    deepTexture.refresh();
    this.deepExtension = scene.add
      .image(0, GAME.height, this.deepTextureKey)
      .setOrigin(0, 0)
      .setDepth(DEPTH.ACID - ACID_ART.deepDepthOffset);

    // Подложка под поднятой полосой: тёмная масса кислоты до низа карты (рисуется под image).
    this.belowBody = scene.add.graphics().setDepth(DEPTH.ACID);
    this.image = scene.add
      .image(0, topY, this.textureKey)
      .setOrigin(0, 0)
      .setDepth(DEPTH.ACID);

    this.redrawBelowBody();
    this.draw();
    this.texture.refresh();
  }

  /**
   * Сдвигает слой кислоты вверх на raisePx (PvP «Быстрая кислота»):
   * волна и пузырьки остаются анимированными, а пространство под полосой
   * заполняется глубоким цветом кислоты до низа карты.
   */
  setRaisePx(px: number): void {
    if (this.destroyed) return;
    const safe = Number.isFinite(px) ? Math.max(0, px) : 0;
    const clamped = Math.min(safe, this.baseImageY);
    this.raisePx = clamped;
    this.image.y = this.baseImageY - this.raisePx;
    this.redrawBelowBody();
  }

  /** Текущий подъём кислоты в px (0 — исходный уровень). */
  getRaisePx(): number {
    return this.raisePx;
  }

  /** Заливка deep-цветом от низа текстуры кислоты до низа карты + глубинный запас (0 при raisePx = 0). */
  private redrawBelowBody(): void {
    const g = this.belowBody;
    g.clear();
    if (this.raisePx <= 0) return;
    const imageBottom = this.baseImageY - this.raisePx + this.height;
    const deepBottom = GAME.height + VERTICAL_BLEED.ground;
    if (imageBottom >= deepBottom) return;
    g.fillStyle(toNumberColor(this.colors.deep), 1);
    g.fillRect(0, imageBottom - 1, this.width, deepBottom - imageBottom + 1);
  }

  /** Продвигает анимацию волны/пузырьков на dtMs и перерисовывает полосу (~30 Гц). */
  update(dtMs: number): void {
    if (this.destroyed || !Number.isFinite(dtMs) || dtMs <= 0) return;
    const stepMs = Math.min(dtMs, ACID_ART.maxDtMs);
    this.elapsedMs += stepMs;
    if (this.redrawThrottle.push(stepMs) <= 0) return;
    this.draw();
    this.texture.refresh();
  }

  /** Уничтожает изображение и собственную текстуру (без утечек при рестарте). */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.belowBody.destroy();
    this.deepExtension.destroy();
    this.image.destroy();
    if (this.scene.textures.exists(this.deepTextureKey)) {
      this.scene.textures.remove(this.deepTextureKey);
    }
    if (this.scene.textures.exists(this.textureKey)) {
      this.scene.textures.remove(this.textureKey);
    }
  }

  /** Вертикальный градиент кислоты: яркая кромка сверху, тёмная масса ниже. */
  private createBodyGradient(): CanvasGradient {
    const ctx = this.context;
    const height = this.height;
    const top = this.acidTopLocal;
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    const stops: Array<{ t: number; color: string }> = [
      { t: 0, color: rgba(this.colors.light, 0.95) },
      { t: clamp(top / height, 0.04, 0.9), color: rgba(this.colors.main, 0.92) },
      { t: clamp((top + 5) / height, 0.1, 0.94), color: rgba(this.colors.mid, 0.95) },
      { t: clamp((top + 12) / height, 0.16, 0.97), color: rgba(this.colors.dark, 0.98) },
      { t: 1, color: rgba(this.colors.deep, 1) },
    ];
    let previous = 0;
    for (let i = 0; i < stops.length; i += 1) {
      const offset = Math.min(1, Math.max(previous, stops[i].t));
      gradient.addColorStop(offset, stops[i].color);
      previous = offset;
    }
    return gradient;
  }

  /** Детерминированные пузырьки, растянутые по ширине карты и высоте полосы. */
  private createBubbles(): AcidBubble[] {
    const rand = createSeededRandom(ACID_ART.bubbleSeed);
    const bubbles: AcidBubble[] = [];
    const scale = clamp(
      this.bandHeight / ACID_ART.bubbleBandReferenceHeight,
      ACID_ART.bubbleSizeScaleMin,
      ACID_ART.bubbleSizeScaleMax,
    );
    // Пузырёк стартует чуть ниже дна текстуры и всплывает до зоны под волной.
    const startY = this.height + 2;
    const endLimit = clamp(this.acidTopLocal + 2.5, 0, Math.max(0, this.height - 2));

    for (let i = 0; i < ACID_ART.bubbleCount; i += 1) {
      const radius =
        randRange(rand, ACID_ART.bubbleMinRadius, ACID_ART.bubbleMaxRadius) * scale;
      const speed = randRange(rand, ACID_ART.bubbleMinSpeed, ACID_ART.bubbleMaxSpeed);
      const endY = clamp(
        endLimit + rand() * 2,
        0,
        Math.max(0, this.height - radius - 0.5),
      );
      const riseDistance = Math.max(1, startY - endY);
      bubbles.push({
        x: ((i + 0.15 + rand() * 0.7) / ACID_ART.bubbleCount) * this.width,
        radius,
        startY,
        endY,
        periodMs: clamp((riseDistance / speed) * 1000, 800, 12000),
        phase: rand(),
        swayAmp: randRange(rand, ACID_ART.bubbleSwayMin, ACID_ART.bubbleSwayMax),
        swaySpeed: randRange(rand, ACID_ART.bubbleSwaySpeedMin, ACID_ART.bubbleSwaySpeedMax),
      });
    }
    return bubbles;
  }

  /** Перерисовывает текстуру кислоты целиком (она очень узкая — WORLD_WIDTH×~30 px). */
  private draw(): void {
    const ctx = this.context;
    ctx.clearRect(0, 0, this.width, this.height);
    if (this.bandHeight <= 0) return;

    const timeSec = this.elapsedMs / 1000;
    ctx.save();
    try {
      ctx.globalAlpha = 1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Тело кислоты: область от волны вниз до низа карты.
      this.beginWavePath(ctx, timeSec);
      ctx.lineTo(this.width, this.height);
      ctx.lineTo(0, this.height);
      ctx.closePath();
      ctx.fillStyle = this.gradient;
      ctx.fill();

      this.drawBubbles(ctx, timeSec);
      this.drawFoam(ctx, timeSec);
      this.drawCrest(ctx, timeSec);
    } finally {
      ctx.restore();
    }
  }

  /** Локальная Y-координата верхнего края волны в точке x в момент timeSec. */
  private waveY(x: number, timeSec: number): number {
    const raise =
      ACID_ART.waveBaseRaise +
      ACID_ART.waveAmp1 * Math.sin(WAVE_K1 * x + timeSec * ACID_ART.waveSpeed1) +
      ACID_ART.waveAmp2 *
        Math.sin(WAVE_K2 * x + timeSec * ACID_ART.waveSpeed2 + ACID_ART.wavePhase2);
    return this.acidTopLocal - raise;
  }

  /** Открывает путь по гребню волны слева направо (без замыкания). */
  private beginWavePath(ctx: CanvasRenderingContext2D, timeSec: number): void {
    ctx.beginPath();
    ctx.moveTo(0, this.waveY(0, timeSec));
    for (let i = 1; i < WAVE_SAMPLES_X.length; i += 1) {
      const x = WAVE_SAMPLES_X[i];
      ctx.lineTo(x, this.waveY(x, timeSec));
    }
  }

  /** Светлая полупрозрачная пенная лента сразу под гребнем. */
  private drawFoam(ctx: CanvasRenderingContext2D, timeSec: number): void {
    const depth = ACID_ART.foamDepth;
    const xs = WAVE_SAMPLES_X;
    this.beginWavePath(ctx, timeSec);
    ctx.lineTo(xs[xs.length - 1], this.waveY(xs[xs.length - 1], timeSec) + depth);
    for (let i = xs.length - 2; i >= 0; i -= 1) {
      ctx.lineTo(xs[i], this.waveY(xs[i], timeSec) + depth);
    }
    ctx.closePath();
    ctx.globalAlpha = ACID_ART.foamAlpha;
    ctx.fillStyle = this.colors.light;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** Яркая обводка гребня волны. */
  private drawCrest(ctx: CanvasRenderingContext2D, timeSec: number): void {
    this.beginWavePath(ctx, timeSec);
    ctx.strokeStyle = this.colors.light;
    ctx.lineWidth = ACID_ART.crestLineWidth;
    ctx.globalAlpha = ACID_ART.crestAlpha;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Всплытие по циклу (0..risePortion), затем лопание: кольцо растёт и тает. */
  private drawBubbles(ctx: CanvasRenderingContext2D, timeSec: number): void {
    const risePortion = ACID_ART.bubbleRisePortion;
    ctx.strokeStyle = this.colors.light;
    ctx.fillStyle = this.colors.light;
    ctx.lineWidth = ACID_ART.bubbleLineWidth;

    for (let i = 0; i < this.bubbles.length; i += 1) {
      const bubble = this.bubbles[i];
      const phase =
        (this.elapsedMs / bubble.periodMs + bubble.phase) % 1;
      const x =
        bubble.x +
        Math.sin(timeSec * bubble.swaySpeed + bubble.phase * TAU) * bubble.swayAmp;

      if (phase < risePortion) {
        const rise = phase / risePortion;
        const y = bubble.startY + (bubble.endY - bubble.startY) * rise;
        const radius = bubble.radius;
        ctx.globalAlpha = ACID_ART.bubbleAlpha;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, TAU);
        ctx.stroke();

        // Маленький блик внутри пузырька.
        ctx.globalAlpha = ACID_ART.bubbleHighlightAlpha;
        ctx.beginPath();
        ctx.arc(
          x - radius * 0.35,
          y - radius * 0.35,
          Math.max(0.45, radius * 0.28),
          0,
          TAU,
        );
        ctx.fill();
      } else {
        const pop = (phase - risePortion) / (1 - risePortion);
        const radius = bubble.radius * (1 + pop * ACID_ART.bubblePopGrow);
        ctx.globalAlpha = (1 - pop) * ACID_ART.bubbleAlpha;
        ctx.beginPath();
        ctx.arc(x, bubble.endY, radius, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Точки выборки волны по X (от 0 до ширины карты включительно). */
function buildWaveSampleXs(): Float32Array {
  const points: number[] = [];
  for (let x = 0; x < WORLD_WIDTH; x += ACID_ART.waveSampleStep) {
    points.push(x);
  }
  if (points[points.length - 1] !== WORLD_WIDTH) {
    points.push(WORLD_WIDTH);
  }
  return Float32Array.from(points);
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

/** '#rrggbb' -> число 0xrrggbb для Phaser Graphics. */
function toNumberColor(hex: string): number {
  return Number.parseInt(hex.replace('#', ''), 16);
}

/** Смешивает два '#rrggbb': t=0 — первый, t=1 — второй. */
function mixHex(hexA: string, hexB: string, t: number): string {
  const k = Math.min(Math.max(t, 0), 1);
  const a = Number.parseInt(hexA.replace('#', ''), 16);
  const b = Number.parseInt(hexB.replace('#', ''), 16);
  const channel = (shift: number): string => {
    const from = (a >> shift) & 0xff;
    const to = (b >> shift) & 0xff;
    return Math.round(from + (to - from) * k)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

/** '#rrggbb' -> CSS rgba() с заданной прозрачностью. */
function rgba(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  const r = (value >> 16) & 0xff;
  const g = (value >> 8) & 0xff;
  const b = value & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
