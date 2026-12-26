// Отрисовка 2D-рельефа TopTanks в CanvasTexture (Tank Stars style):
// сглаженный контур холмов, крупные пласты грунта, каменный пояс и обгорелые кратеры.
// Физическая маска в core/terrainMask.ts не меняется: рендер только читает её.

import type Phaser from 'phaser';
import { TERRAIN_RENDER, VERTICAL_BLEED } from '../constants';
import { TERRAIN_CELL } from '../core/terrainMask';
import type { DirtyCells, TerrainCell, TerrainMask } from '../core/terrainMask';
import { DEPTH, THEME } from '../../ui/theme';
import type { BiomeTerrainPalette } from '../biomesConfig';
import type { ExplosionElement } from '../core/combatJuice';
import { RedrawThrottle } from '../../render/redrawThrottle';
import {
  buildDripPoints,
  createCraterDripPlan,
  dripFrameAt,
  getDripPlanBounds,
  pointAlongDrip,
  resolveDripCoreColor,
  resolveDripEdgeColor,
  resolveDripPalette,
  stripeProgressAt,
  trimDripPoints,
} from '../core/terrainDrips';
import type {
  CraterDripPlan,
  DripBounds,
  DripPalette,
  DripPoint,
  DripStripe,
} from '../core/terrainDrips';

/** Визуальный кратер, накладываемый поверх перерисованной области рельефа. */
export interface CraterVisual {
  x: number;
  y: number;
  radius: number;
  /** Стихия взрыва; по умолчанию standard (тёмный обгар биома + трещины). */
  element?: ExplosionElement;
}

/** Максимум хранимых decal-записей подтёков (старые вытесняются, память не растёт). */
const MAX_TERRAIN_DECALS = 48;
/** Плотность стихийной кромки кратера (standard использует плотный обгар биома). */
const CRATER_ELEMENT_RIM_ALPHA = 0.82;

interface TerrainDecal {
  readonly plan: CraterDripPlan;
  readonly palette: DripPalette;
  elapsedMs: number;
  /** Последний отрисованный шаг анимации 0..plan.steps. */
  frame: number;
  animating: boolean;
}

/** Все визуальные параметры рельефа (цвета приходят из палитры биома). */
const TERRAIN_ART = {
  // Паттерн грунта: крупные скруглённые пласты без попиксельного шума.
  groundSeed: 0x51a7c0de,
  groundPatchCount: 280,
  groundPatchMinWidth: 40,
  groundPatchMaxWidth: 140,
  groundPatchMinHeight: 16,
  groundPatchMaxHeight: 32,
  groundPatchMinRadius: 10,
  groundPatchMaxRadius: 16,
  groundPatchMinAlpha: 0.88,
  groundPatchMaxAlpha: 1,
  groundDarkChance: 0.52,
  groundSoftSpotCount: 90,
  groundSoftSpotMinRadius: 2.5,
  groundSoftSpotMaxRadius: 7,
  groundSoftSpotMinAlpha: 0.1,
  groundSoftSpotMaxAlpha: 0.2,
  // Паттерн камня: угловатые грани, трещины и прожилки.
  rockSeed: 0x2f6b1a93,
  rockTileHeight: 64,
  rockFacetCount: 115,
  rockFacetMinWidth: 26,
  rockFacetMaxWidth: 86,
  rockFacetMinHeight: 10,
  rockFacetMaxHeight: 24,
  rockFacetMinAlpha: 0.72,
  rockFacetMaxAlpha: 1,
  rockFacetLightChance: 0.56,
  rockCrackCount: 65,
  rockCrackMinLength: 10,
  rockCrackMaxLength: 30,
  rockCrackMinWidth: 1,
  rockCrackMaxWidth: 2.2,
  rockCrackLightChance: 0.3,
  // Сглаживание массива высот: два прохода скользящего среднего.
  smoothPasses: 2,
  // Верхняя кромка грунта: толстая кисть + тонкий блик, обрезанные по области грунта.
  surfaceBrushWidth: 11,
  surfaceBrushTopOverlap: 1,
  surfaceHighlightWidth: 2,
  groundBottomOverlap: 2,
  // Dirty-регион: запас на перерисовку кромки и обгорелую зону кратера.
  dirtyCellMargin: 1,
  dirtyPixelMargin: 12,
  // Кратер: обгорелая кромка 12 px и неровный вырез из 4 бугорков 25–35% радиуса.
  craterScorchExtra: 12,
  craterEdgeBumps: 4,
  craterBumpOffsetRatio: 0.94,
  craterBumpRadiusRatio: 0.3,
  craterBumpScaleMin: 0.84,
  craterBumpScaleMax: 1.16,
  craterRegionExtra: 2,
  // Троттлинг обновления декалей-подтёков (~30 Гц): крупная текстура рельефа
  // не загружается в GPU чаще, чем нужно для дискретных шагов анимации.
  decalUpdateIntervalMs: 33,
} as const;

// Веса скользящего среднего по колонкам (радиус 2 -> окно 5 колонок = 20 px).
const SMOOTH_WEIGHTS = [1, 2, 3, 2, 1] as const;
const SMOOTH_RADIUS = (SMOOTH_WEIGHTS.length - 1) / 2;
const TAU = Math.PI * 2;

interface TerrainColors {
  readonly groundBase: string;
  readonly patchDark: string;
  readonly patchLight: string;
  readonly surface: string;
  readonly highlight: string;
  readonly rock: string;
  readonly rockLight: string;
  readonly rockDark: string;
  readonly scorched: string;
  readonly scorchedOpaque: string;
  readonly scorchedClear: string;
}

/** Приводит hex-палитру биома к цветам отрисовки; без биома — палитра THEME. */
function createTerrainColors(palette?: BiomeTerrainPalette): TerrainColors {
  const source = palette ?? THEME.colors.terrain;
  return {
    groundBase: source.base,
    patchDark: source.patchDark,
    patchLight: source.patchLight,
    surface: source.surface,
    highlight: source.highlight,
    rock: source.rock,
    rockLight: source.rockLight,
    rockDark: source.rockDark,
    scorched: source.scorched,
    scorchedOpaque: rgba(source.scorched, 1),
    scorchedClear: rgba(source.scorched, 0),
  };
}

interface TerrainRun {
  start: number;
  end: number;
}

/** Сглаженный профиль грунта по колонкам и непрерывные участки, где грунт есть. */
interface TerrainSurface {
  heights: Float32Array;
  runs: TerrainRun[];
}

interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Рисует рельеф в CanvasTexture размером с карту (WORLD_WIDTH×GAME.height).
 * При взрыве перерисовывает только расширенный dirty-регион и накладывает кратер
 * через source-atop / destination-out, не трогая остальную текстуру.
 */
export class TerrainRenderer {
  private readonly scene: Phaser.Scene;
  private readonly mask: TerrainMask;
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly context: CanvasRenderingContext2D;
  private readonly underlayImage: Phaser.GameObjects.Image;
  private readonly image: Phaser.GameObjects.Image;
  private readonly groundPattern: CanvasPattern | null;
  private readonly rockPattern: CanvasPattern | null;
  private readonly colors: TerrainColors;
  private readonly decals: TerrainDecal[] = [];
  private readonly decalThrottle = new RedrawThrottle(TERRAIN_ART.decalUpdateIntervalMs);
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    mask: TerrainMask,
    palette?: BiomeTerrainPalette,
  ) {
    this.scene = scene;
    this.mask = mask;
    this.colors = createTerrainColors(palette);

    const key = TERRAIN_RENDER.textureKey;
    if (scene.textures.exists(key)) {
      scene.textures.remove(key);
    }
    const texture = scene.textures.createCanvas(key, mask.width, mask.height);
    if (!texture) {
      throw new Error(`Не удалось создать текстуру рельефа "${key}".`);
    }
    this.texture = texture;
    this.context = texture.getContext();

    // Паттерны генерируются один раз при создании и привязаны к координатам канваса,
    // поэтому частичные перерисовки не дают швов.
    this.groundPattern = this.context.createPattern(this.createGroundPattern(), 'repeat');
    this.rockPattern = this.context.createPattern(this.createRockPattern(), 'repeat');

    // Тёмная подложка только в глубокой зоне (от rockTopY и ниже): кратеры выше
    // каменного пояса (destination-out) остаются прозрачными и открывают фон/небо.
    this.underlayImage = this.createUnderlayTexture();

    this.image = scene.add
      .image(0, 0, key)
      .setOrigin(0, 0)
      .setDepth(DEPTH.TERRAIN);

    const visibleBottom = Math.min(mask.height, Math.max(0, mask.acidTopY));
    if (visibleBottom > 0) {
      this.drawRegion({ x: 0, y: 0, width: mask.width, height: visibleBottom });
    }
    this.texture.refresh();
  }

  /**
   * Перерисовывает расширенную область изменённых ячеек и (если передан) кратер.
   * Кислоту рендер не рисует — за неё отвечает AcidRenderer.
   */
  redraw(dirty: DirtyCells | null, crater?: CraterVisual): void {
    if (!dirty && !crater) return;
    const region = this.computeDirtyRect(dirty, crater);
    if (!region) return;

    this.drawRegion(region);
    // Сначала возвращаем ранее оставленные следы в перерисованную область,
    // затем накладываем новый кратер (его вырез и кромка перекрывают старые подтёки).
    this.replayDecals(region);
    if (crater) {
      this.applyCrater(crater, region);
    }
    this.texture.refresh();
  }

  /**
   * Продвигает анимации подтёков (drips) и обновляет CanvasTexture только на смене
   * шага (10–15 обновлений на кратер), не чаще ~30 Гц (decalUpdateIntervalMs).
   * Во время hitstop/паузы/полёта снаряда не вызывается — замирает.
   */
  update(deltaMs: number): void {
    if (this.destroyed || this.decals.length === 0) {
      this.decalThrottle.reset();
      return;
    }
    const stepMs = this.decalThrottle.push(deltaMs);
    if (stepMs <= 0) return;
    let textureDirty = false;
    for (const decal of this.decals) {
      if (!decal.animating) continue;
      const duration = decal.plan.durationMs;
      const nextElapsed = Math.min(duration, decal.elapsedMs + stepMs);
      const frame = dripFrameAt(decal.plan, nextElapsed);
      const frameChanged = frame.step !== decal.frame || frame.complete;
      decal.elapsedMs = nextElapsed;
      if (frame.complete) {
        decal.elapsedMs = duration;
        decal.animating = false;
      }
      if (!frameChanged) continue;
      decal.frame = frame.step;
      this.redrawDecal(decal);
      textureDirty = true;
    }
    if (textureDirty) this.texture.refresh();
  }

  /** Освобождает объект, активные подтёки и текстуру при рестарте/остановке сцены. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.decals.length = 0;
    this.underlayImage.destroy();
    this.image.destroy();
    if (this.scene.textures.exists(TERRAIN_RENDER.underlayTextureKey)) {
      this.scene.textures.remove(TERRAIN_RENDER.underlayTextureKey);
    }
    if (this.scene.textures.exists(TERRAIN_RENDER.textureKey)) {
      this.scene.textures.remove(TERRAIN_RENDER.textureKey);
    }
  }

  /**
   * Статичная непрозрачная подложка (DEPTH.TERRAIN - 0.5): сплошная тёмная полоса
   * от rockTopY до GAME.height + запас. Выше неё подложки нет, поэтому вырезы
   * кратеров в грунте прозрачны и показывают небо/фон.
   */
  private createUnderlayTexture(): Phaser.GameObjects.Image {
    const key = TERRAIN_RENDER.underlayTextureKey;
    const mask = this.mask;
    const fullHeight = mask.height + VERTICAL_BLEED.ground;
    if (this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
    const texture = this.scene.textures.createCanvas(key, mask.width, fullHeight);
    if (!texture) {
      throw new Error(`Не удалось создать текстуру подложки рельефа "${key}".`);
    }
    const ctx = texture.getContext();
    const earth = mixHex(this.colors.groundBase, this.colors.rockDark, 0.55);
    const gradient = ctx.createLinearGradient(0, 0, 0, fullHeight);
    gradient.addColorStop(0, mixHex(earth, '#000000', 0.62));
    gradient.addColorStop(1, mixHex(earth, '#000000', 0.82));
    ctx.fillStyle = gradient;

    // Только глубокая подложка: без заливки по силуэту поверхности, чтобы
    // destination-out кратеров выше rockTopY не показывал тёмные пятна.
    const bandTop = Math.min(mask.rockTopY, fullHeight);
    ctx.fillRect(0, bandTop, mask.width, Math.max(0, fullHeight - bandTop));
    texture.refresh();

    return this.scene.add
      .image(0, 0, key)
      .setOrigin(0, 0)
      .setDepth(DEPTH.TERRAIN - 0.5);
  }

  /** Границы dirty-региона в пикселях: запас в ячейках, 12 px и область кратера. */
  private computeDirtyRect(
    dirty: DirtyCells | null,
    crater?: CraterVisual,
  ): PixelRect | null {
    const mask = this.mask;
    const cellSize = mask.cellSize;
    const maxBottom = Math.min(mask.height, Math.max(0, mask.acidTopY));
    if (maxBottom <= 0) return null;

    let left = mask.width;
    let top = maxBottom;
    let right = 0;
    let bottom = 0;

    if (dirty) {
      const minCol = clamp(dirty.minCol - TERRAIN_ART.dirtyCellMargin, 0, mask.columns - 1);
      const maxCol = clamp(dirty.maxCol + TERRAIN_ART.dirtyCellMargin, 0, mask.columns - 1);
      const minRow = clamp(dirty.minRow - TERRAIN_ART.dirtyCellMargin, 0, mask.rows - 1);
      const maxRow = clamp(dirty.maxRow + TERRAIN_ART.dirtyCellMargin, 0, mask.rows - 1);
      left = Math.min(left, minCol * cellSize - TERRAIN_ART.dirtyPixelMargin);
      top = Math.min(top, minRow * cellSize - TERRAIN_ART.dirtyPixelMargin);
      right = Math.max(right, (maxCol + 1) * cellSize + TERRAIN_ART.dirtyPixelMargin);
      bottom = Math.max(bottom, (maxRow + 1) * cellSize + TERRAIN_ART.dirtyPixelMargin);
    }

    if (crater) {
      const radius = Math.max(0, crater.radius);
      const bumpReach =
        radius *
        (TERRAIN_ART.craterBumpOffsetRatio +
          TERRAIN_ART.craterBumpRadiusRatio * TERRAIN_ART.craterBumpScaleMax);
      const reach =
        Math.max(radius + TERRAIN_ART.craterScorchExtra, bumpReach) +
        TERRAIN_ART.craterRegionExtra;
      left = Math.min(left, crater.x - reach);
      top = Math.min(top, crater.y - reach);
      right = Math.max(right, crater.x + reach);
      bottom = Math.max(bottom, crater.y + reach);
    }

    const x0 = clamp(Math.floor(left), 0, mask.width);
    const y0 = clamp(Math.floor(top), 0, maxBottom);
    const x1 = clamp(Math.ceil(right), 0, mask.width);
    const y1 = clamp(Math.ceil(bottom), 0, maxBottom);
    if (x1 <= x0 || y1 <= y0) return null;
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  }

  /** Очищает регион и рисует в нём рельеф, ограниченный clip-прямоугольником. */
  private drawRegion(region: PixelRect): void {
    const ctx = this.context;
    ctx.clearRect(region.x, region.y, region.width, region.height);
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(region.x, region.y, region.width, region.height);
      ctx.clip();
      this.drawTerrain(region);
    } finally {
      ctx.restore();
    }
  }

  /** Грунт по сглаженному контуру, объёмная кромка и каменный пояс. */
  private drawTerrain(region: PixelRect): void {
    const ctx = this.context;
    const mask = this.mask;
    const cellSize = mask.cellSize;
    const surface = this.computeSurface();

    const colPad = SMOOTH_RADIUS + 2;
    const firstCol = clamp(Math.floor(region.x / cellSize) - colPad, 0, mask.columns - 1);
    const lastCol = clamp(
      Math.ceil((region.x + region.width) / cellSize) + colPad,
      0,
      mask.columns - 1,
    );

    // Заливка грунта паттерном: область между сглаженным верхом и rockTopY.
    ctx.fillStyle = this.groundPattern ?? this.colors.groundBase;
    for (let i = 0; i < surface.runs.length; i += 1) {
      const run = surface.runs[i];
      if (run.end < firstCol || run.start > lastCol) continue;
      this.traceGroundPath(ctx, surface.heights, run.start, run.end);
      ctx.fill();
    }

    // Кромка: толстая кисть со сдвигом внутрь грунта + тонкий блик по верху.
    // Clip по контуру грунта не даёт кисти вылезти в небо.
    const brushOffset =
      TERRAIN_ART.surfaceBrushWidth / 2 - TERRAIN_ART.surfaceBrushTopOverlap;
    const highlightOffset = TERRAIN_ART.surfaceHighlightWidth / 2;
    for (let i = 0; i < surface.runs.length; i += 1) {
      const run = surface.runs[i];
      if (run.end < firstCol || run.start > lastCol) continue;
      ctx.save();
      try {
        this.traceGroundPath(ctx, surface.heights, run.start, run.end);
        ctx.clip();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.strokeStyle = this.colors.surface;
        ctx.lineWidth = TERRAIN_ART.surfaceBrushWidth;
        ctx.beginPath();
        this.traceTopCurve(ctx, surface.heights, run.start, run.end, brushOffset);
        ctx.stroke();

        ctx.strokeStyle = this.colors.highlight;
        ctx.lineWidth = TERRAIN_ART.surfaceHighlightWidth;
        ctx.beginPath();
        this.traceTopCurve(ctx, surface.heights, run.start, run.end, highlightOffset);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
    }

    // Камень рисуем последним: он перекрывает нижний стык грунта и не разрушается.
    this.drawRockBand(region);
  }

  /** Полоса неразрушаемого камня от rockTopY до acidTopY. */
  private drawRockBand(region: PixelRect): void {
    const mask = this.mask;
    const bandTop = mask.rockTopY;
    const bandBottom = Math.min(mask.acidTopY, mask.height);
    const y0 = Math.max(region.y, bandTop);
    const y1 = Math.min(region.y + region.height, bandBottom);
    if (y1 <= y0) return;
    const ctx = this.context;
    ctx.fillStyle = this.rockPattern ?? this.colors.rock;
    ctx.fillRect(region.x, y0, region.width, y1 - y0);
  }

  /** Замкнутый контур грунта для одного непрерывного участка колонок. */
  private traceGroundPath(
    ctx: CanvasRenderingContext2D,
    heights: Float32Array,
    startCol: number,
    endCol: number,
    bottomY: number = this.mask.rockTopY + TERRAIN_ART.groundBottomOverlap,
  ): void {
    const cellSize = this.mask.cellSize;
    const xLeft = startCol * cellSize;
    const xRight = (endCol + 1) * cellSize;

    ctx.beginPath();
    this.traceTopCurve(ctx, heights, startCol, endCol, 0);
    ctx.lineTo(xRight, bottomY);
    ctx.lineTo(xLeft, bottomY);
    ctx.closePath();
  }

  /**
   * Плавная кривая поверхности через середины отрезков между центрами колонок
   * (квадратичные кривые Безье). Вызывающий код сам открывает путь.
   */
  private traceTopCurve(
    ctx: CanvasRenderingContext2D,
    heights: Float32Array,
    startCol: number,
    endCol: number,
    offsetY: number,
  ): void {
    const cellSize = this.mask.cellSize;
    const centers = endCol - startCol + 1;
    ctx.moveTo(startCol * cellSize, heights[startCol] + offsetY);

    for (let k = 1; k <= centers; k += 1) {
      const cx = (startCol + k - 0.5) * cellSize;
      const cy = heights[startCol + k - 1] + offsetY;
      const nx = k < centers ? (startCol + k + 0.5) * cellSize : (endCol + 1) * cellSize;
      const ny =
        k < centers ? heights[startCol + k] + offsetY : heights[endCol] + offsetY;
      ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
    }

    const lastX = (endCol + 1) * cellSize;
    const lastY = heights[endCol] + offsetY;
    ctx.quadraticCurveTo(lastX, lastY, lastX, lastY);
  }

  /**
   * Высота поверхности по колонкам: верхняя твёрдая ячейка, сглаживание скользящим
   * средним и разбиение на участки, где есть грунт (колонки с голым камнем исключены).
   */
  private computeSurface(): TerrainSurface {
    const mask = this.mask;
    const columns = mask.columns;
    const cellSize = mask.cellSize;
    const raw = new Float32Array(columns);
    const grounded = new Uint8Array(columns);

    for (let col = 0; col < columns; col += 1) {
      let topRow = -1;
      let topCell: TerrainCell = TERRAIN_CELL.EMPTY;
      for (let row = 0; row < mask.rows; row += 1) {
        const cell = mask.getCell(col, row);
        if (cell !== TERRAIN_CELL.EMPTY) {
          topRow = row;
          topCell = cell;
          break;
        }
      }
      if (topCell === TERRAIN_CELL.GROUND && topRow >= 0) {
        raw[col] = topRow * cellSize;
        grounded[col] = 1;
      } else if (topCell === TERRAIN_CELL.ROCK) {
        raw[col] = mask.rockTopY;
      } else {
        raw[col] = mask.height;
      }
    }

    let heights: Float32Array = raw;
    for (let pass = 0; pass < TERRAIN_ART.smoothPasses; pass += 1) {
      heights = smoothHeights(heights);
    }
    for (let col = 0; col < columns; col += 1) {
      heights[col] = clamp(heights[col], 0, mask.rockTopY);
    }

    const runs: TerrainRun[] = [];
    let runStart = -1;
    for (let col = 0; col <= columns; col += 1) {
      const hasGround = col < columns && grounded[col] === 1;
      if (hasGround && runStart < 0) {
        runStart = col;
      } else if (!hasGround && runStart >= 0) {
        runs.push({ start: runStart, end: col - 1 });
        runStart = -1;
      }
    }

    return { heights, runs };
  }

  /**
   * Кратер поверх уже перерисованного региона:
   * 1) source-atop — стихийная кромка radius + 12 с мягким затуханием (только по грунту);
   * 2) destination-out — ровный вырез radius + 4 смещённых кружка для неровности;
   * 3) возврат каменного пояса, так как физически камень не разрушается;
   * 4) запуск анимированных подтёков (decal-запись живёт до destroy/вытеснения).
   */
  private applyCrater(crater: CraterVisual, region: PixelRect): void {
    const ctx = this.context;
    const radius = Math.max(0, crater.radius);
    const element: ExplosionElement = crater.element ?? 'standard';
    const palette = resolveDripPalette(element, this.colors.scorched);
    const scorchRadius = radius + TERRAIN_ART.craterScorchExtra;
    const plan = createCraterDripPlan({ x: crater.x, y: crater.y, radius, element });
    const decal: TerrainDecal = {
      plan,
      palette,
      elapsedMs: 0,
      frame: 0,
      animating: true,
    };

    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(region.x, region.y, region.width, region.height);
      ctx.clip();

      ctx.globalCompositeOperation = 'source-atop';
      this.drawCraterRim(ctx, crater.x, crater.y, radius, scorchRadius, element, palette);

      if (radius > 0) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(crater.x, crater.y, radius, 0, TAU);
        ctx.fill();
        this.cutCraterEdgeBumps(ctx, crater, radius);
      }
    } finally {
      ctx.restore();
    }

    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(region.x, region.y, region.width, region.height);
      ctx.clip();
      this.drawRockBand(region);
    } finally {
      ctx.restore();
    }

    // Полоски начнут стекать с первого update(); кромка уже нарисована.
    this.addDecal(decal);
  }

  /** Кромка кратера: обгар биома для standard или цвет стихии (source-atop). */
  private drawCraterRim(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    scorchRadius: number,
    element: ExplosionElement,
    palette: DripPalette,
  ): void {
    const gradientOuter = Math.max(1, scorchRadius);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, gradientOuter);
    // Плотная кромка до края выреза и мягкое затухание на последних 12 px.
    const solidStop = clamp(radius / gradientOuter, 0.02, 0.95);
    const innerColor =
      element === 'standard'
        ? this.colors.scorchedOpaque
        : rgba(palette.rim, CRATER_ELEMENT_RIM_ALPHA);
    const outerColor =
      element === 'standard' ? this.colors.scorchedClear : rgba(palette.rim, 0);
    gradient.addColorStop(0, innerColor);
    gradient.addColorStop(solidStop, innerColor);
    gradient.addColorStop(1, outerColor);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, gradientOuter, 0, TAU);
    ctx.fill();
  }

  /** Добавляет decal-запись подтёка, вытесняя самые старые при переполнении. */
  private addDecal(decal: TerrainDecal): void {
    this.decals.push(decal);
    while (this.decals.length > MAX_TERRAIN_DECALS) {
      let removeIndex = this.decals.findIndex((item) => !item.animating);
      if (removeIndex < 0) removeIndex = 0;
      this.decals.splice(removeIndex, 1);
    }
  }

  /** Восстанавливает ранее оставленные подтёки в перерисованной области (клип по region). */
  private replayDecals(region: PixelRect): void {
    for (const decal of this.decals) {
      const bounds = getDripPlanBounds(decal.plan, TERRAIN_ART.craterScorchExtra);
      if (!rectsIntersect(bounds, region)) continue;
      this.drawDecal(decal, region);
    }
  }

  /** Полная перерисовка decal-записи (кромка + подтёки до текущего прогресса) в clip. */
  private drawDecal(decal: TerrainDecal, clip: PixelRect): void {
    const ctx = this.context;
    const mask = this.mask;
    const bounds = getDripPlanBounds(decal.plan, TERRAIN_ART.craterScorchExtra);
    const x0 = Math.max(clip.x, Math.floor(bounds.x), 0);
    const y0 = Math.max(clip.y, Math.floor(bounds.y), 0);
    const x1 = Math.min(clip.x + clip.width, Math.ceil(bounds.x + bounds.width), mask.width);
    const y1 = Math.min(
      clip.y + clip.height,
      Math.ceil(bounds.y + bounds.height),
      mask.height,
      mask.rockTopY,
    );
    if (x1 <= x0 || y1 <= y0) return;

    const local: PixelRect = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(local.x, local.y, local.width, local.height);
      ctx.clip();
      ctx.globalCompositeOperation = 'source-atop';
      const radius = Math.max(0, decal.plan.radius);
      this.drawCraterRim(
        ctx,
        decal.plan.x,
        decal.plan.y,
        radius,
        radius + TERRAIN_ART.craterScorchExtra,
        decal.plan.element,
        decal.palette,
      );
      this.drawDecalStripes(decal, local);
    } finally {
      ctx.restore();
    }
  }

  /** Перерисовывает полоски активного подтёка в его декоре-регионе (без всей карты). */
  private redrawDecal(decal: TerrainDecal): void {
    const bounds = getDripPlanBounds(decal.plan, TERRAIN_ART.craterScorchExtra);
    const mask = this.mask;
    const x0 = clamp(Math.floor(bounds.x), 0, mask.width);
    const y0 = clamp(Math.floor(bounds.y), 0, mask.height);
    const x1 = clamp(Math.ceil(bounds.x + bounds.width), 0, mask.width);
    const y1 = clamp(
      Math.ceil(bounds.y + bounds.height),
      0,
      Math.min(mask.height, mask.rockTopY),
    );
    if (x1 <= x0 || y1 <= y0) return;
    this.drawDecalStripes(decal, { x: x0, y: y0, width: x1 - x0, height: y1 - y0 });
  }

  /** Рисует полоски/пузырьки подтёка только по существующему грунту (source-atop). */
  private drawDecalStripes(decal: TerrainDecal, region: PixelRect): void {
    const ctx = this.context;
    const plan = decal.plan;
    const timeProgress =
      plan.durationMs > 0 ? clamp(decal.elapsedMs / plan.durationMs, 0, 1) : 1;
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(region.x, region.y, region.width, region.height);
      ctx.clip();
      ctx.globalCompositeOperation = 'source-atop';
      for (const stripe of plan.stripes) {
        const progress = stripeProgressAt(stripe, decal.elapsedMs, plan.durationMs);
        if (progress <= 0) continue;
        this.drawStripe(ctx, plan, stripe, decal.palette, progress, timeProgress);
      }
    } finally {
      ctx.restore();
    }
  }

  /** Одна полоска подтёка: лёд-сосулька, огонь/кислота/трещина или зигзаг-разряд. */
  private drawStripe(
    ctx: CanvasRenderingContext2D,
    plan: CraterDripPlan,
    stripe: DripStripe,
    palette: DripPalette,
    progress: number,
    timeProgress: number,
  ): void {
    const startX = plan.x + stripe.offsetX;
    const startY = plan.y + stripe.startY;
    const points = buildDripPoints(stripe, startX, startY);
    const visible = trimDripPoints(points, progress);
    if (visible.length < 2) return;
    const edgeColor = resolveDripEdgeColor(plan.element, palette, timeProgress);
    const coreColor = resolveDripCoreColor(plan.element, palette, timeProgress);

    if (plan.element === 'cryo') {
      this.drawIcicleStripe(ctx, stripe, visible, edgeColor, coreColor);
    } else {
      this.drawStrokeStripe(ctx, plan.element, stripe, visible, edgeColor, coreColor);
    }

    if (plan.element === 'acid' && stripe.bubbles.length > 0) {
      this.drawAcidBubbles(ctx, stripe, points, palette, coreColor, progress);
    }
  }

  /** Крио: сужающаяся ледяная сосулька с бело-голубым бликом. */
  private drawIcicleStripe(
    ctx: CanvasRenderingContext2D,
    stripe: DripStripe,
    visible: readonly DripPoint[],
    edgeColor: string,
    coreColor: string,
  ): void {
    const base = visible[0];
    const tip = visible[visible.length - 1];
    const dx = tip.x - base.x;
    const dy = tip.y - base.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = dy / length;
    const ny = -dx / length;
    const baseHalf = stripe.width / 2;
    const tipHalf = Math.max(0.8, stripe.width * 0.08);

    ctx.fillStyle = edgeColor;
    ctx.beginPath();
    ctx.moveTo(base.x + nx * baseHalf, base.y + ny * baseHalf);
    ctx.lineTo(base.x - nx * baseHalf, base.y - ny * baseHalf);
    ctx.lineTo(tip.x - nx * tipHalf, tip.y - ny * tipHalf);
    ctx.lineTo(tip.x + nx * tipHalf, tip.y + ny * tipHalf);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = coreColor;
    ctx.lineWidth = Math.max(1.2, stripe.width * 0.3);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    traceVisiblePath(ctx, visible);
    ctx.stroke();
  }

  /** Огонь/кислота/трещины/молния: основной штрих + яркая или тёмная сердцевина. */
  private drawStrokeStripe(
    ctx: CanvasRenderingContext2D,
    element: ExplosionElement,
    stripe: DripStripe,
    visible: readonly DripPoint[],
    edgeColor: string,
    coreColor: string,
  ): void {
    const isElectric = element === 'electric';
    const sharp = isElectric || element === 'standard';

    ctx.lineCap = isElectric ? 'butt' : 'round';
    ctx.lineJoin = sharp ? 'miter' : 'round';
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = stripe.width;
    traceVisiblePath(ctx, visible);
    ctx.stroke();

    ctx.strokeStyle = coreColor;
    ctx.lineWidth = Math.max(
      1.2,
      stripe.width * (element === 'fire' ? 0.42 : element === 'acid' ? 0.34 : 0.32),
    );
    traceVisiblePath(ctx, visible);
    ctx.stroke();
  }

  /** Кислота: неоновые пузырьки, всплывающие вдоль полоски по мере стекания. */
  private drawAcidBubbles(
    ctx: CanvasRenderingContext2D,
    stripe: DripStripe,
    points: readonly DripPoint[],
    palette: DripPalette,
    coreColor: string,
    progress: number,
  ): void {
    for (const bubble of stripe.bubbles) {
      if (progress < bubble.at) continue;
      const position = pointAlongDrip(points, bubble.at);
      const grow = clamp((progress - bubble.at) / 0.12, 0, 1);
      const radius = bubble.radius * (0.55 + 0.45 * grow);
      const cx = position.x + bubble.side * stripe.width * 0.75;
      const cy = position.y;
      ctx.fillStyle = palette.bubble;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TAU);
      ctx.fill();
      ctx.fillStyle = coreColor;
      ctx.beginPath();
      ctx.arc(cx - radius * 0.3, cy - radius * 0.3, Math.max(0.6, radius * 0.35), 0, TAU);
      ctx.fill();
    }
  }

  /** 3–4 маленьких кружка у края кратера (25–35% радиуса) для неровности выреза. */
  private cutCraterEdgeBumps(
    ctx: CanvasRenderingContext2D,
    crater: CraterVisual,
    radius: number,
  ): void {
    const bumpRadius = radius * TERRAIN_ART.craterBumpRadiusRatio;
    if (bumpRadius <= 0.5) return;

    const rand = createSeededRandom(hashCrater(crater.x, crater.y, radius));
    const baseAngle = rand() * TAU;
    const offset = radius * TERRAIN_ART.craterBumpOffsetRatio;
    const bumps = TERRAIN_ART.craterEdgeBumps;

    ctx.beginPath();
    for (let i = 0; i < bumps; i += 1) {
      const angle = baseAngle + (i / bumps) * TAU + (rand() - 0.5) * 0.8;
      const bx = crater.x + Math.cos(angle) * offset;
      const by = crater.y + Math.sin(angle) * offset;
      const r =
        bumpRadius *
        randRange(rand, TERRAIN_ART.craterBumpScaleMin, TERRAIN_ART.craterBumpScaleMax);
      ctx.moveTo(bx + r, by);
      ctx.arc(bx, by, r, 0, TAU);
    }
    ctx.fill();
  }

  /** Offscreen-паттерн грунта: база + крупные скруглённые пласты + редкие мягкие блики. */
  private createGroundPattern(): HTMLCanvasElement {
    const width = this.mask.width;
    const height = this.mask.height;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Не удалось получить 2D-контекст для паттерна грунта.');
    }

    ctx.fillStyle = this.colors.groundBase;
    ctx.fillRect(0, 0, width, height);

    const rand = createSeededRandom(TERRAIN_ART.groundSeed);
    for (let i = 0; i < TERRAIN_ART.groundPatchCount; i += 1) {
      const patchWidth = randRange(
        rand,
        TERRAIN_ART.groundPatchMinWidth,
        TERRAIN_ART.groundPatchMaxWidth,
      );
      const patchHeight = randRange(
        rand,
        TERRAIN_ART.groundPatchMinHeight,
        TERRAIN_ART.groundPatchMaxHeight,
      );
      const radius = randRange(
        rand,
        TERRAIN_ART.groundPatchMinRadius,
        TERRAIN_ART.groundPatchMaxRadius,
      );
      const x = rand() * (width - patchWidth);
      const y = rand() * (height - patchHeight);
      ctx.globalAlpha = randRange(
        rand,
        TERRAIN_ART.groundPatchMinAlpha,
        TERRAIN_ART.groundPatchMaxAlpha,
      );
      ctx.fillStyle =
        rand() < TERRAIN_ART.groundDarkChance
          ? this.colors.patchDark
          : this.colors.patchLight;
      fillRoundedRect(ctx, x, y, patchWidth, patchHeight, radius);
    }

    ctx.globalAlpha = 1;
    for (let i = 0; i < TERRAIN_ART.groundSoftSpotCount; i += 1) {
      const x = rand() * width;
      const y = rand() * height;
      const radius = randRange(
        rand,
        TERRAIN_ART.groundSoftSpotMinRadius,
        TERRAIN_ART.groundSoftSpotMaxRadius,
      );
      const alpha = randRange(
        rand,
        TERRAIN_ART.groundSoftSpotMinAlpha,
        TERRAIN_ART.groundSoftSpotMaxAlpha,
      );
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, rgba(this.colors.patchLight, alpha));
      gradient.addColorStop(1, rgba(this.colors.patchLight, 0));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.fill();
    }

    return canvas;
  }

  /** Offscreen-паттерн камня: угловатые многогранники, трещины и светлые прожилки. */
  private createRockPattern(): HTMLCanvasElement {
    const width = this.mask.width;
    const tileHeight = TERRAIN_ART.rockTileHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = tileHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Не удалось получить 2D-контекст для паттерна камня.');
    }

    ctx.fillStyle = this.colors.rock;
    ctx.fillRect(0, 0, width, tileHeight);

    const rand = createSeededRandom(TERRAIN_ART.rockSeed);
    for (let i = 0; i < TERRAIN_ART.rockFacetCount; i += 1) {
      const cx = rand() * width;
      const cy = randRange(rand, 8, tileHeight - 8);
      const halfWidth = randRange(
        rand,
        TERRAIN_ART.rockFacetMinWidth,
        TERRAIN_ART.rockFacetMaxWidth,
      ) / 2;
      const halfHeight = randRange(
        rand,
        TERRAIN_ART.rockFacetMinHeight,
        TERRAIN_ART.rockFacetMaxHeight,
      ) / 2;
      const sides = 4 + Math.floor(rand() * 2);
      const rotation = rand() * TAU;

      ctx.beginPath();
      for (let s = 0; s < sides; s += 1) {
        const angle = rotation + (s / sides) * TAU + (rand() - 0.5) * 0.5;
        const rx = halfWidth * (0.55 + rand() * 0.45);
        const ry = halfHeight * (0.55 + rand() * 0.45);
        const px = cx + Math.cos(angle) * rx;
        const py = clamp(cy + Math.sin(angle) * ry, 1, tileHeight - 1);
        if (s === 0) {
          ctx.moveTo(px, py);
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.closePath();
      ctx.globalAlpha = randRange(
        rand,
        TERRAIN_ART.rockFacetMinAlpha,
        TERRAIN_ART.rockFacetMaxAlpha,
      );
      ctx.fillStyle =
        rand() < TERRAIN_ART.rockFacetLightChance
          ? this.colors.rockLight
          : this.colors.rockDark;
      ctx.fill();
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < TERRAIN_ART.rockCrackCount; i += 1) {
      let x = rand() * width;
      let y = randRange(rand, 4, tileHeight - 4);
      let angle = rand() * TAU;
      const segments = 2 + Math.floor(rand() * 2);
      const length = randRange(
        rand,
        TERRAIN_ART.rockCrackMinLength,
        TERRAIN_ART.rockCrackMaxLength,
      ) / segments;
      const isLight = rand() < TERRAIN_ART.rockCrackLightChance;

      ctx.strokeStyle = isLight ? this.colors.rockLight : this.colors.rockDark;
      ctx.globalAlpha = isLight ? 0.72 : 0.9;
      ctx.lineWidth = randRange(
        rand,
        TERRAIN_ART.rockCrackMinWidth,
        TERRAIN_ART.rockCrackMaxWidth,
      );
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < segments; s += 1) {
        angle += (rand() - 0.5) * 1.1;
        x += Math.cos(angle) * length;
        y = clamp(y + Math.sin(angle) * length, 1, tileHeight - 1);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    return canvas;
  }
}

/** Один проход взвешенного скользящего среднего по массиву высот. */
function smoothHeights(input: Float32Array): Float32Array {
  const count = input.length;
  const output = new Float32Array(count);
  const weightSum = SMOOTH_WEIGHTS.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < count; i += 1) {
    let sum = 0;
    for (let k = -SMOOTH_RADIUS; k <= SMOOTH_RADIUS; k += 1) {
      const index = clamp(i + k, 0, count - 1);
      sum += input[index] * SMOOTH_WEIGHTS[k + SMOOTH_RADIUS];
    }
    output[i] = sum / weightSum;
  }
  return output;
}

/** Детерминированный PRNG (mulberry32): без Math.random, одинаковый паттерн каждый запуск. */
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

/** Скруглённый прямоугольник без зависимости от ctx.roundRect (старые браузеры). */
function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
}

/** Обводит полилинию полоски в текущем пути контекста (без beginPath). */
function traceVisiblePath(
  ctx: CanvasRenderingContext2D,
  points: readonly DripPoint[],
): void {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i].x, points[i].y);
  }
}

/** Пересекаются ли bounds decal-записи с dirty-регионом redraw. */
function rectsIntersect(bounds: DripBounds, region: PixelRect): boolean {
  return (
    bounds.x < region.x + region.width &&
    bounds.x + bounds.width > region.x &&
    bounds.y < region.y + region.height &&
    bounds.y + bounds.height > region.y
  );
}

/** Детерминированный seed кратера из его координат и радиуса. */
function hashCrater(x: number, y: number, radius: number): number {
  const hx = Math.imul(Math.round(x * 13), 73856093);
  const hy = Math.imul(Math.round(y * 17), 19349663);
  const hr = Math.imul(Math.round(radius * 19), 83492791);
  return (hx ^ hy ^ hr) >>> 0;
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
