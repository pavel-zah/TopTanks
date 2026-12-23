// Фоновые проходные Props биомов (ТЗ 8.md §2, Спринт 3):
// процедурные CanvasTexture-спрайты на слое позади танков/бочек (depth 6),
// детерминированная расстановка по поверхности рельефа, эффектное сдувание
// от взрыва и падение при разрушении грунта кратером. Коллизий нет.

import type Phaser from 'phaser';
import { BIOME_IDS, BIOME_PROP_LAYOUT, planBiomeProps } from '../game/biomesConfig';
import type {
  BiomeConfig,
  BiomePropDef,
  BiomePropKind,
  BiomePropPlacement,
} from '../game/biomesConfig';
import type { TerrainMask } from '../game/core/terrainMask';
import { DEPTH } from '../ui/theme';

const TAU = Math.PI * 2;
const PROP_TEXTURE_PREFIX = 'toptanks-prop-v1';
const PROP_SUPERSAMPLE = 2;
const PROP_ALPHA = 0.96;
/** Слой Props: перед землёй (TERRAIN=5), позади теней/бочек/танков (6–10). */
const PROP_DEPTH = DEPTH.SHADOW;

/** Уникальный номер текстуры на процесс: ключи не конфликтуют при рестарте/смене биома. */
let propTextureSequence = 0;

/** Параметры реакции Props на взрыв и потерю опоры (Спринт 3). */
export const BIOME_PROP_FX = {
  /** Радиус реакции = blastRadius × factor (чуть больше зоны взрыва). */
  reactionRadiusFactor: 1.4,
  /** Шанс сдувания для Props на внешнем кольце (внутри blastRadius — всегда). */
  outerChance: 0.7,
  liftDurationMs: 130,
  liftMinPx: 26,
  liftMaxPx: 58,
  driftMinPx: 36,
  driftMaxPx: 120,
  fallMinPx: 70,
  fallMaxPx: 150,
  spinMinRad: 1.3,
  spinMaxRad: 4.1,
  fallDurationMinMs: 430,
  fallDurationMaxMs: 640,
  dropDurationMinMs: 480,
  dropDurationMaxMs: 680,
  dropDistancePx: 150,
  dropSpinRad: 0.9,
  /** Если поверхность под пропом ушла вниз сильнее этого — проп падает. */
  minGroundSupportPx: 6,
  /** Заглубление основания в грунт, чтобы проп не парил на сглаженном контуре. */
  groundSinkPx: 2,
  /** Запас к ширине пропа при проверке опоры кратером. */
  craterSupportMargin: 10,
} as const;

interface PropInstance {
  readonly def: BiomePropDef;
  readonly image: Phaser.GameObjects.Image;
  readonly baseX: number;
  readonly baseY: number;
  readonly halfWidth: number;
  readonly centerOffsetY: number;
  alive: boolean;
  reacting: boolean;
}

/**
 * Рендерер фоновых Props текущего биома: создаёт текстуры и спрайты на старте боя,
 * анимирует сдувание/падение через твины и удаляет всё при shutdown/рестарте.
 */
export class BiomePropsRenderer {
  private readonly scene: Phaser.Scene;
  private readonly biome: BiomeConfig;
  private readonly terrain: TerrainMask;
  private readonly createdKeys: string[] = [];
  private readonly textureKeys = new Map<BiomePropKind, string>();
  private readonly props: PropInstance[] = [];
  private readonly reactionRand: () => number;
  private destroyed = false;

  constructor(scene: Phaser.Scene, biome: BiomeConfig, terrain: TerrainMask) {
    this.scene = scene;
    this.biome = biome;
    this.terrain = terrain;
    const biomeIndex = Math.max(0, BIOME_IDS.indexOf(biome.id));
    this.reactionRand = createSeededRandom(
      (0x9e3779b1 ^ Math.imul(biomeIndex + 1, 0x85ebca6b)) >>> 0,
    );
    this.createTextures();
    this.spawnProps();
  }

  /** Создаёт процедурные CanvasTexture-спрайты для всех типов Props биома. */
  private createTextures(): void {
    for (const def of this.biome.props) {
      if (this.textureKeys.has(def.kind)) continue;
      propTextureSequence += 1;
      const key = `${PROP_TEXTURE_PREFIX}-${this.biome.id}-${def.kind}-${propTextureSequence}`;
      if (this.scene.textures.exists(key)) {
        this.scene.textures.remove(key);
      }
      const texture = this.scene.textures.createCanvas(
        key,
        Math.ceil(def.width * PROP_SUPERSAMPLE),
        Math.ceil(def.height * PROP_SUPERSAMPLE),
      );
      if (!texture) {
        throw new Error(`Не удалось создать текстуру Prop "${key}".`);
      }
      const ctx = texture.getContext();
      ctx.save();
      ctx.scale(PROP_SUPERSAMPLE, PROP_SUPERSAMPLE);
      drawPropArt(def.kind, ctx, def.width, def.height);
      ctx.restore();
      texture.refresh();
      this.textureKeys.set(def.kind, key);
      this.createdKeys.push(key);
    }
  }

  /** Детерминированно расставляет Props плана биома по поверхности рельефа. */
  private spawnProps(): void {
    const placements = planBiomeProps(this.biome, (x) => this.terrain.surfaceYAt(x));
    for (const placement of placements) {
      const def = this.biome.props.find((entry) => entry.kind === placement.kind);
      const key = def ? this.textureKeys.get(def.kind) : undefined;
      if (!def || !key) continue;
      const baseY = this.computeBaseY(placement, def);
      if (!Number.isFinite(baseY)) continue;
      const image = this.scene.add
        .image(placement.x, baseY, key)
        .setOrigin(0.5, 1)
        .setScale(placement.scale / PROP_SUPERSAMPLE)
        .setDepth(PROP_DEPTH)
        .setAlpha(PROP_ALPHA);
      if (placement.flip) image.setFlipX(true);
      const displayHeight = def.height * placement.scale;
      this.props.push({
        def,
        image,
        baseX: placement.x,
        baseY,
        halfWidth: (def.width * placement.scale) / 2,
        centerOffsetY: Math.min(displayHeight * 0.35, 36),
        alive: true,
        reacting: false,
      });
    }
  }

  /** Основание Prop по рельефу под центром и краями (нижняя точка — без парения). */
  private computeBaseY(placement: BiomePropPlacement, def: BiomePropDef): number {
    const halfWidth = (def.width * placement.scale) / 2;
    const samples = [placement.x - halfWidth * 0.6, placement.x, placement.x + halfWidth * 0.6];
    let baseY = Number.NEGATIVE_INFINITY;
    for (const sampleX of samples) {
      const surfaceY = this.terrain.surfaceYAt(sampleX);
      if (!Number.isFinite(surfaceY)) return Number.NaN;
      if (surfaceY > baseY) baseY = surfaceY;
    }
    if (baseY >= BIOME_PROP_LAYOUT.maxSurfaceY + 12) return Number.NaN;
    return baseY + BIOME_PROP_FX.groundSinkPx;
  }

  /**
   * Реакция на взрыв (вызывается из resolveBlast): Props в радиусе взрыва (и чуть
   * дальше с шансом) сдуваются/подбрасываются с вращением и растворяются.
   */
  reactToExplosion(x: number, y: number, blastRadius: number): void {
    if (this.destroyed) return;
    const blast = Number.isFinite(blastRadius) && blastRadius > 0 ? blastRadius : 0;
    if (blast <= 0) return;
    const maxDist = blast * BIOME_PROP_FX.reactionRadiusFactor;
    for (const prop of this.props) {
      if (!prop.alive || prop.reacting) continue;
      const dx = prop.baseX - x;
      const dy = prop.baseY - prop.centerOffsetY - y;
      const reach = maxDist + prop.halfWidth * 0.35;
      const dist = Math.hypot(dx, dy);
      if (dist > reach) continue;
      const roll = this.reactionRand();
      if (dist > blast && roll > BIOME_PROP_FX.outerChance) continue;
      const dir = dx === 0 ? (roll < 0.5 ? -1 : 1) : dx > 0 ? 1 : -1;
      const strength = 1 - Math.min(1, dist / Math.max(1, reach));
      this.blowAwayProp(prop, dir, strength);
    }
  }

  /**
   * Реакция на кратер (вызывается из applyCrater после вырезания грунта):
   * Prop без опоры или на кромке кратера падает вниз с вращением и исчезает.
   */
  onCrater(x: number, y: number, radius: number): void {
    if (this.destroyed) return;
    const safeRadius = Number.isFinite(radius) && radius > 0 ? radius : 0;
    for (const prop of this.props) {
      if (!prop.alive || prop.reacting) continue;
      const groundAfter = this.terrain.surfaceYAt(prop.baseX);
      const lostSupport =
        !Number.isFinite(groundAfter) ||
        groundAfter > prop.baseY + BIOME_PROP_FX.minGroundSupportPx;
      const nearCrater =
        safeRadius > 0 &&
        Math.abs(prop.baseX - x) <=
          safeRadius + prop.halfWidth * 0.25 + BIOME_PROP_FX.craterSupportMargin &&
        Math.abs(prop.baseY - y) <= safeRadius + 40;
      if (lostSupport || nearCrater) {
        this.dropProp(prop, prop.baseX - x);
      }
    }
  }

  /** Уничтожает все Props, останавливает их твины и удаляет созданные текстуры. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const prop of this.props) {
      if (!prop.alive) continue;
      prop.alive = false;
      this.scene.tweens.killTweensOf(prop.image);
      prop.image.destroy();
    }
    this.props.length = 0;
    for (const key of this.createdKeys) {
      if (this.scene.textures.exists(key)) {
        this.scene.textures.remove(key);
      }
    }
    this.createdKeys.length = 0;
    this.textureKeys.clear();
  }

  /** Подбрасывает и сдувает проп по дуге с вращением (два последовательных твина). */
  private blowAwayProp(prop: PropInstance, dir: number, strength: number): void {
    prop.reacting = true;
    const rand = this.reactionRand;
    const lift =
      lerp(BIOME_PROP_FX.liftMinPx, BIOME_PROP_FX.liftMaxPx, rand()) * (0.75 + strength * 0.5);
    const drift =
      lerp(BIOME_PROP_FX.driftMinPx, BIOME_PROP_FX.driftMaxPx, rand()) * (0.7 + strength * 0.6);
    const fall = lerp(BIOME_PROP_FX.fallMinPx, BIOME_PROP_FX.fallMaxPx, rand());
    const spin =
      lerp(BIOME_PROP_FX.spinMinRad, BIOME_PROP_FX.spinMaxRad, rand()) *
      (0.75 + strength * 0.45);
    const fallMs = lerp(
      BIOME_PROP_FX.fallDurationMinMs,
      BIOME_PROP_FX.fallDurationMaxMs,
      rand(),
    );
    const image = prop.image;
    const startX = image.x;
    const startY = image.y;
    const startRotation = image.rotation;
    const baseScaleX = image.scaleX;
    const baseScaleY = image.scaleY;

    this.scene.tweens.add({
      targets: image,
      x: startX + dir * drift * 0.35,
      y: startY - lift,
      rotation: startRotation + dir * spin * 0.35,
      duration: BIOME_PROP_FX.liftDurationMs,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (this.destroyed || !prop.alive) return;
        this.scene.tweens.add({
          targets: image,
          x: startX + dir * drift,
          y: startY + fall,
          rotation: startRotation + dir * spin,
          scaleX: baseScaleX * 0.82,
          scaleY: baseScaleY * 0.9,
          alpha: 0,
          duration: fallMs,
          ease: 'Cubic.easeIn',
          onComplete: () => this.retireProp(prop),
        });
      },
    });
  }

  /** Роняет проп без опоры (грунт выбит кратером): вниз, с вращением, в затухание. */
  private dropProp(prop: PropInstance, dxFromCrater: number): void {
    prop.reacting = true;
    const rand = this.reactionRand;
    const dir = dxFromCrater === 0 ? (rand() < 0.5 ? -1 : 1) : dxFromCrater > 0 ? 1 : -1;
    const fallMs = lerp(
      BIOME_PROP_FX.dropDurationMinMs,
      BIOME_PROP_FX.dropDurationMaxMs,
      rand(),
    );
    const image = prop.image;
    const startX = image.x;
    const startY = image.y;
    const startRotation = image.rotation;
    const groundAfter = this.terrain.surfaceYAt(prop.baseX);
    const dropDistance = Math.max(
      BIOME_PROP_FX.dropDistancePx,
      Number.isFinite(groundAfter) ? groundAfter - startY + 40 : BIOME_PROP_FX.dropDistancePx,
    );

    this.scene.tweens.add({
      targets: image,
      x: startX + dir * 18,
      y: startY + dropDistance,
      rotation: startRotation + dir * BIOME_PROP_FX.dropSpinRad,
      alpha: 0,
      duration: fallMs,
      ease: 'Quad.easeIn',
      onComplete: () => this.retireProp(prop),
    });
  }

  private retireProp(prop: PropInstance): void {
    if (!prop.alive) return;
    prop.alive = false;
    prop.reacting = false;
    prop.image.destroy();
  }
}

// ============================================================================
// Процедурная графика Props (логические координаты width×height)
// ============================================================================

function drawPropArt(
  kind: BiomePropKind,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  switch (kind) {
    case 'cactus':
      drawCactus(ctx, w, h);
      break;
    case 'acacia':
      drawAcacia(ctx, w, h);
      break;
    case 'skull':
      drawSkull(ctx, w, h);
      break;
    case 'rock_spire':
      drawRockSpire(ctx, w, h);
      break;
    case 'gravestone':
      drawGravestone(ctx, w, h);
      break;
    case 'fence':
      drawFence(ctx, w, h);
      break;
    case 'dead_tree':
      drawDeadTreeProp(ctx, w, h);
      break;
    case 'coffin':
      drawCoffin(ctx, w, h);
      break;
    case 'sandbags':
      drawSandbags(ctx, w, h);
      break;
    case 'hedgehog':
      drawHedgehog(ctx, w, h);
      break;
    case 'warning_sign':
      drawWarningSign(ctx, w, h);
      break;
    case 'radar_antenna':
      drawRadarAntenna(ctx, w, h);
      break;
    case 'ice_crystal':
      drawIceCrystal(ctx, w, h);
      break;
    case 'snow_fir':
      drawSnowFir(ctx, w, h);
      break;
    case 'polar_post':
      drawPolarPost(ctx, w, h);
      break;
    case 'ice_rock':
      drawIceRock(ctx, w, h);
      break;
    case 'stump':
      drawStump(ctx, w, h);
      break;
    case 'glow_mushroom':
      drawGlowMushroom(ctx, w, h);
      break;
    case 'rusty_pipe':
      drawRustyPipe(ctx, w, h);
      break;
    case 'reeds':
      drawReeds(ctx, w, h);
      break;
    case 'fumarole':
      drawFumarole(ctx, w, h);
      break;
    case 'obsidian_spike':
      drawObsidianSpike(ctx, w, h);
      break;
    case 'charred_trunk':
      drawCharredTrunk(ctx, w, h);
      break;
    case 'ember_rock':
      drawEmberRock(ctx, w, h);
      break;
    case 'palm':
      drawPalm(ctx, w, h);
      break;
    case 'fern':
      drawFern(ctx, w, h);
      break;
    case 'totem':
      drawTotem(ctx, w, h);
      break;
    case 'vine_pillar':
      drawVinePillar(ctx, w, h);
      break;
    case 'satellite_dish':
      drawSatelliteDish(ctx, w, h);
      break;
    case 'flag':
      drawFlag(ctx, w, h);
      break;
    case 'antenna':
      drawAntennaProp(ctx, w, h);
      break;
    case 'moon_rock':
      drawMoonRock(ctx, w, h);
      break;
    default:
      break;
  }
}

// --- Мелкие хелперы рисования ---

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radii: number | number[],
  fill: string,
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radii);
  ctx.fill();
}

function fillPoly(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
  fill: string,
): void {
  const first = points[0];
  if (!first) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i < points.length; i += 1) {
    const point = points[i];
    if (point) ctx.lineTo(point[0], point[1]);
  }
  ctx.closePath();
  ctx.fill();
}

function fillEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  rotation = 0,
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rotation, 0, TAU);
  ctx.fill();
}

function strokeLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function cssRgba(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  const r = (value >> 16) & 0xff;
  const g = (value >> 8) & 0xff;
  const b = value & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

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

// --- Дикий Каньон ---

function drawCactus(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const green = '#3f7d4a';
  const light = '#6aa85a';
  const dark = '#2a5636';
  // Левая рука.
  fillRoundRect(ctx, w * 0.08, h * 0.42, w * 0.2, h * 0.36, w * 0.1, green);
  fillRoundRect(ctx, w * 0.17, h * 0.58, w * 0.24, h * 0.17, w * 0.08, green);
  // Правая рука.
  fillRoundRect(ctx, w * 0.72, h * 0.31, w * 0.2, h * 0.38, w * 0.1, green);
  fillRoundRect(ctx, w * 0.59, h * 0.49, w * 0.24, h * 0.16, w * 0.08, green);
  // Ствол.
  fillRoundRect(ctx, w * 0.36, h * 0.05, w * 0.28, h * 0.95, w * 0.14, green);
  // Рёбра и блик.
  ctx.save();
  ctx.lineCap = 'round';
  for (const ratio of [0.46, 0.53]) {
    strokeLine(ctx, w * ratio, h * 0.12, w * ratio, h * 0.96, cssRgba(dark, 0.55), 1.2);
  }
  for (const ratio of [0.13, 0.77]) {
    strokeLine(ctx, w * ratio, h * 0.5, w * ratio, h * 0.72, cssRgba(light, 0.65), 1.4);
  }
  strokeLine(ctx, w * 0.4, h * 0.12, w * 0.4, h * 0.94, cssRgba(light, 0.55), 1.6);
  ctx.restore();
  // Колючки и цветок.
  ctx.fillStyle = dark;
  for (let i = 0; i < 7; i += 1) {
    const x = w * (0.43 + (i % 2) * 0.1);
    const y = h * (0.18 + i * 0.11);
    ctx.fillRect(x, y, 1.2, 1.2);
  }
  fillEllipse(ctx, w * 0.5, h * 0.06, w * 0.07, h * 0.035, '#ff7aa2');
  fillEllipse(ctx, w * 0.5, h * 0.06, w * 0.03, h * 0.018, '#ffe066');
}

function drawAcacia(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const trunk = '#5a3a2c';
  const trunkDark = '#3e261d';
  const crown = '#586a30';
  const crownLight = '#7d9244';
  // Ствол с развилкой.
  fillPoly(
    ctx,
    [
      [w * 0.43, h],
      [w * 0.48, h * 0.42],
      [w * 0.52, h * 0.42],
      [w * 0.57, h],
    ],
    trunk,
  );
  ctx.strokeStyle = trunk;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.46);
  ctx.lineTo(w * 0.28, h * 0.32);
  ctx.moveTo(w * 0.5, h * 0.46);
  ctx.lineTo(w * 0.72, h * 0.32);
  ctx.stroke();
  ctx.strokeStyle = cssRgba(trunkDark, 0.7);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.47, h * 0.94);
  ctx.lineTo(w * 0.49, h * 0.5);
  ctx.stroke();
  // Плоская зонтичная крона.
  fillEllipse(ctx, w * 0.5, h * 0.24, w * 0.46, h * 0.17, crown);
  fillEllipse(ctx, w * 0.2, h * 0.3, w * 0.2, h * 0.11, crown);
  fillEllipse(ctx, w * 0.8, h * 0.29, w * 0.21, h * 0.12, crown);
  fillEllipse(ctx, w * 0.42, h * 0.18, w * 0.28, h * 0.1, crownLight);
  fillEllipse(ctx, w * 0.68, h * 0.22, w * 0.2, h * 0.08, cssRgba(crownLight, 0.85));
  // Земляная тень у корней.
  fillEllipse(ctx, w * 0.5, h, w * 0.18, h * 0.035, cssRgba(trunkDark, 0.55));
}

function drawSkull(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bone = '#e8dcc0';
  const shade = '#b8aa8c';
  const horn = '#c9b48f';
  ctx.save();
  // Рога.
  ctx.strokeStyle = horn;
  ctx.lineCap = 'round';
  ctx.lineWidth = w * 0.1;
  ctx.beginPath();
  ctx.moveTo(w * 0.3, h * 0.5);
  ctx.quadraticCurveTo(w * 0.08, h * 0.34, w * 0.06, h * 0.06);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w * 0.7, h * 0.5);
  ctx.quadraticCurveTo(w * 0.92, h * 0.34, w * 0.94, h * 0.06);
  ctx.stroke();
  // Череп и морда.
  fillEllipse(ctx, w * 0.5, h * 0.56, w * 0.28, h * 0.32, bone);
  fillRoundRect(ctx, w * 0.36, h * 0.66, w * 0.28, h * 0.3, w * 0.08, bone);
  fillEllipse(ctx, w * 0.5, h * 0.88, w * 0.16, h * 0.06, shade);
  // Глазницы и нос.
  fillEllipse(ctx, w * 0.38, h * 0.56, w * 0.075, h * 0.11, '#2b2430');
  fillEllipse(ctx, w * 0.62, h * 0.56, w * 0.075, h * 0.11, '#2b2430');
  fillPoly(
    ctx,
    [
      [w * 0.5, h * 0.66],
      [w * 0.55, h * 0.78],
      [w * 0.45, h * 0.78],
    ],
    '#3a3040',
  );
  ctx.restore();
}

function drawRockSpire(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const dark = '#6e332c';
  const mid = '#9a4b38';
  const light = '#c7724c';
  const cap = '#e09a68';
  // Нижний ярус.
  fillRoundRect(ctx, w * 0.08, h * 0.56, w * 0.84, h * 0.44, [4, 4, 2, 2], mid);
  fillPoly(
    ctx,
    [
      [w * 0.2, h * 0.3],
      [w * 0.8, h * 0.3],
      [w * 0.88, h * 0.6],
      [w * 0.14, h * 0.6],
    ],
    light,
  );
  fillPoly(
    ctx,
    [
      [w * 0.3, h * 0.06],
      [w * 0.7, h * 0.06],
      [w * 0.78, h * 0.32],
      [w * 0.22, h * 0.32],
    ],
    cap,
  );
  // Затенённая правая грань.
  fillPoly(
    ctx,
    [
      [w * 0.56, h * 0.65],
      [w * 0.86, h * 0.62],
      [w * 0.9, h],
      [w * 0.56, h],
    ],
    cssRgba(dark, 0.55),
  );
  // Слоистые уступы.
  ctx.strokeStyle = cssRgba(dark, 0.6);
  ctx.lineWidth = 1.4;
  for (const t of [0.38, 0.52, 0.74, 0.88]) {
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h * t);
    ctx.lineTo(w * 0.88, h * t);
    ctx.stroke();
  }
  fillEllipse(ctx, w * 0.5, h * 0.035, w * 0.28, h * 0.02, cssRgba(cap, 0.8));
}

// --- Проклятое Кладбище ---

function drawGravestone(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.translate(w * 0.5, h);
  ctx.rotate(-0.065);
  ctx.translate(-w * 0.5, -h);
  // Земляная насыпь.
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.42, h * 0.07, '#3a3348');
  // Каменная плита.
  fillRoundRect(ctx, w * 0.24, h * 0.08, w * 0.52, h * 0.9, [w * 0.26, w * 0.26, 3, 3], '#6d6886');
  fillRoundRect(ctx, w * 0.29, h * 0.12, w * 0.42, h * 0.8, [w * 0.21, w * 0.21, 2, 2], '#8b86a6');
  // Трещина и гравировка-крест.
  ctx.strokeStyle = '#3a3550';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.6, h * 0.2);
  ctx.lineTo(w * 0.54, h * 0.36);
  ctx.lineTo(w * 0.6, h * 0.44);
  ctx.stroke();
  strokeLine(ctx, w * 0.5, h * 0.3, w * 0.5, h * 0.62, '#4b4664', 3);
  strokeLine(ctx, w * 0.4, h * 0.42, w * 0.6, h * 0.42, '#4b4664', 3);
  // Мох.
  fillEllipse(ctx, w * 0.3, h * 0.88, w * 0.09, h * 0.035, cssRgba('#5f7a52', 0.8));
  ctx.restore();
}

function drawFence(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const iron = '#2b2a44';
  const ironLight = '#4a4870';
  const rust = '#8a5a3a';
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.46, h * 0.08, cssRgba('#241f38', 0.6));
  // Прутья с пиками.
  const bars = 6;
  for (let i = 0; i < bars; i += 1) {
    const x = w * (0.12 + (i * 0.76) / (bars - 1));
    fillRoundRect(ctx, x - w * 0.024, h * 0.16, w * 0.048, h * 0.82, 1.5, iron);
    fillPoly(
      ctx,
      [
        [x, h * 0.03],
        [x + w * 0.045, h * 0.19],
        [x - w * 0.045, h * 0.19],
      ],
      iron,
    );
    strokeLine(ctx, x - w * 0.012, h * 0.22, x - w * 0.012, h * 0.94, cssRgba(ironLight, 0.7), 1.2);
    if (i % 2 === 0) {
      fillEllipse(ctx, x + w * 0.01, h * 0.66, w * 0.014, h * 0.04, cssRgba(rust, 0.7));
    }
  }
  // Две перекладины.
  fillRoundRect(ctx, w * 0.04, h * 0.34, w * 0.92, h * 0.075, 2, iron);
  fillRoundRect(ctx, w * 0.04, h * 0.72, w * 0.92, h * 0.075, 2, iron);
  strokeLine(ctx, w * 0.04, h * 0.35, w * 0.96, h * 0.35, cssRgba(ironLight, 0.6), 1);
}

function drawDeadTreeProp(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bark = '#241f3a';
  const barkLight = '#3d365c';
  ctx.save();
  ctx.lineCap = 'round';
  fillEllipse(ctx, w * 0.5, h * 0.99, w * 0.26, h * 0.025, cssRgba(bark, 0.7));
  // Основной ствол.
  ctx.strokeStyle = bark;
  ctx.lineWidth = w * 0.14;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.quadraticCurveTo(w * 0.42, h * 0.62, w * 0.5, h * 0.36);
  ctx.stroke();
  // Коряги-ветви.
  ctx.lineWidth = w * 0.075;
  ctx.beginPath();
  ctx.moveTo(w * 0.47, h * 0.52);
  ctx.quadraticCurveTo(w * 0.24, h * 0.42, w * 0.12, h * 0.24);
  ctx.moveTo(w * 0.24, h * 0.38);
  ctx.lineTo(w * 0.3, h * 0.12);
  ctx.moveTo(w * 0.5, h * 0.38);
  ctx.quadraticCurveTo(w * 0.68, h * 0.26, w * 0.86, h * 0.2);
  ctx.moveTo(w * 0.72, h * 0.26);
  ctx.lineTo(w * 0.8, h * 0.06);
  ctx.stroke();
  ctx.lineWidth = w * 0.04;
  ctx.beginPath();
  ctx.moveTo(w * 0.32, h * 0.13);
  ctx.lineTo(w * 0.18, h * 0.08);
  ctx.moveTo(w * 0.8, h * 0.07);
  ctx.lineTo(w * 0.94, h * 0.1);
  ctx.stroke();
  // Блик и дупло.
  ctx.strokeStyle = cssRgba(barkLight, 0.55);
  ctx.lineWidth = w * 0.035;
  ctx.beginPath();
  ctx.moveTo(w * 0.47, h * 0.9);
  ctx.quadraticCurveTo(w * 0.43, h * 0.62, w * 0.48, h * 0.42);
  ctx.stroke();
  fillEllipse(ctx, w * 0.53, h * 0.62, w * 0.035, h * 0.05, '#120e22');
  ctx.restore();
}

function drawCoffin(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.translate(w * 0.5, h);
  ctx.rotate(-0.04);
  ctx.translate(-w * 0.5, -h);
  const wood = '#5a3a2e';
  const woodLight = '#7d5340';
  const woodDark = '#38211a';
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.46, h * 0.07, cssRgba(woodDark, 0.7));
  fillPoly(
    ctx,
    [
      [w * 0.28, h * 0.04],
      [w * 0.72, h * 0.04],
      [w * 0.94, h * 0.32],
      [w * 0.86, h * 0.96],
      [w * 0.14, h * 0.96],
      [w * 0.06, h * 0.32],
    ],
    woodDark,
  );
  fillPoly(
    ctx,
    [
      [w * 0.3, h * 0.1],
      [w * 0.7, h * 0.1],
      [w * 0.87, h * 0.34],
      [w * 0.8, h * 0.88],
      [w * 0.2, h * 0.88],
      [w * 0.13, h * 0.34],
    ],
    wood,
  );
  fillPoly(
    ctx,
    [
      [w * 0.3, h * 0.12],
      [w * 0.7, h * 0.12],
      [w * 0.8, h * 0.3],
      [w * 0.2, h * 0.3],
    ],
    cssRgba(woodLight, 0.5),
  );
  // Металлическая лента и крест.
  fillRoundRect(ctx, w * 0.19, h * 0.52, w * 0.62, h * 0.11, 2, '#b8a060');
  fillRoundRect(ctx, w * 0.2, h * 0.78, w * 0.6, h * 0.07, 2, '#8f7942');
  strokeLine(ctx, w * 0.5, h * 0.24, w * 0.5, h * 0.48, cssRgba(woodLight, 0.85), 2.4);
  strokeLine(ctx, w * 0.4, h * 0.34, w * 0.6, h * 0.34, cssRgba(woodLight, 0.85), 2.4);
  ctx.restore();
}

// --- Тактический Полигон ---

function drawSandbags(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bag = '#b8a67a';
  const light = '#d9caa0';
  const dark = '#8f7f58';
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.48, h * 0.08, cssRgba('#2e2a22', 0.5));
  const drawBag = (x: number, y: number, bw: number, bh: number): void => {
    fillRoundRect(ctx, x, y, bw, bh, bh * 0.42, bag);
    fillRoundRect(ctx, x + bw * 0.06, y + bh * 0.08, bw * 0.88, bh * 0.3, bh * 0.16, light);
    ctx.strokeStyle = cssRgba(dark, 0.8);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + bw * 0.12, y + bh * 0.6);
    ctx.quadraticCurveTo(x + bw * 0.5, y + bh * 0.75, x + bw * 0.88, y + bh * 0.6);
    ctx.stroke();
    for (const t of [0.28, 0.72]) {
      strokeLine(ctx, x + bw * t, y + bh * 0.16, x + bw * t, y + bh * 0.86, cssRgba(dark, 0.45), 1.2);
    }
  };
  // Нижний ряд из 3 мешков, верхний из 2.
  const bw = w * 0.3;
  const bh = h * 0.4;
  drawBag(w * 0.01, h * 0.56, bw, bh);
  drawBag(w * 0.35, h * 0.56, bw, bh);
  drawBag(w * 0.69, h * 0.56, bw, bh);
  drawBag(w * 0.16, h * 0.14, bw, bh);
  drawBag(w * 0.52, h * 0.14, bw, bh);
}

function drawHedgehog(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.97, w * 0.44, h * 0.08, cssRgba('#1f2428', 0.55));
  const beam = '#6b7280';
  const light = '#9aa3b0';
  const rust = '#8a5a3a';
  const drawBeam = (angle: number, length: number, color: string): void => {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.54);
    ctx.rotate(angle);
    fillRoundRect(ctx, -length / 2, -h * 0.055, length, h * 0.11, h * 0.05, color);
    fillRoundRect(ctx, -length / 2 + 2, -h * 0.055, length - 4, h * 0.03, h * 0.015, cssRgba(light, 0.6));
    ctx.restore();
  };
  drawBeam(0.62, w * 0.92, beam);
  drawBeam(-0.78, w * 0.92, beam);
  drawBeam(1.48, w * 0.86, '#5b6270');
  // Ржавчина и сварной узел.
  fillEllipse(ctx, w * 0.5, h * 0.54, w * 0.1, h * 0.12, '#4b505c');
  fillEllipse(ctx, w * 0.34, h * 0.4, w * 0.07, h * 0.07, cssRgba(rust, 0.65));
  fillEllipse(ctx, w * 0.66, h * 0.72, w * 0.06, h * 0.06, cssRgba(rust, 0.55));
}

function drawWarningSign(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.36, h * 0.04, cssRgba('#1f2424', 0.55));
  // Стойка.
  fillRoundRect(ctx, w * 0.45, h * 0.36, w * 0.1, h * 0.64, 1.5, '#5b6470');
  fillRoundRect(ctx, w * 0.45, h * 0.36, w * 0.035, h * 0.64, 1.5, '#8b96a6');
  // Полосатая табличка на стойке.
  fillRoundRect(ctx, w * 0.36, h * 0.7, w * 0.28, h * 0.12, 2, '#f4f1e8');
  fillRoundRect(ctx, w * 0.36, h * 0.7, w * 0.14, h * 0.12, 2, '#e2573e');
  // Жёлтый треугольник.
  fillPoly(
    ctx,
    [
      [w * 0.5, h * 0.03],
      [w * 0.96, h * 0.45],
      [w * 0.04, h * 0.45],
    ],
    '#3a3018',
  );
  fillPoly(
    ctx,
    [
      [w * 0.5, h * 0.09],
      [w * 0.88, h * 0.42],
      [w * 0.12, h * 0.42],
    ],
    '#f2c94c',
  );
  fillRoundRect(ctx, w * 0.46, h * 0.18, w * 0.08, h * 0.14, 2, '#2b2414');
  fillEllipse(ctx, w * 0.5, h * 0.37, w * 0.045, h * 0.025, '#2b2414');
}

function drawRadarAntenna(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const metal = '#7c8aa0';
  const light = '#b6c2d4';
  const dark = '#4a5566';
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.42, h * 0.045, cssRgba('#1f2428', 0.55));
  // Основание-тренога.
  fillPoly(
    ctx,
    [
      [w * 0.26, h],
      [w * 0.46, h * 0.62],
      [w * 0.54, h * 0.62],
      [w * 0.74, h],
    ],
    dark,
  );
  fillRoundRect(ctx, w * 0.44, h * 0.24, w * 0.12, h * 0.62, 2, metal);
  fillRoundRect(ctx, w * 0.44, h * 0.24, w * 0.045, h * 0.62, 2, light);
  // Раскосы.
  ctx.strokeStyle = cssRgba(dark, 0.9);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.36);
  ctx.lineTo(w * 0.3, h * 0.9);
  ctx.moveTo(w * 0.5, h * 0.36);
  ctx.lineTo(w * 0.7, h * 0.9);
  ctx.stroke();
  // Наклонная панель радара.
  ctx.save();
  ctx.translate(w * 0.48, h * 0.2);
  ctx.rotate(-0.42);
  fillRoundRect(ctx, -w * 0.3, -h * 0.09, w * 0.6, h * 0.16, 3, dark);
  fillRoundRect(ctx, -w * 0.29, -h * 0.085, w * 0.58, h * 0.13, 3, light);
  ctx.strokeStyle = cssRgba(metal, 0.85);
  ctx.lineWidth = 1;
  for (const t of [-0.14, 0, 0.14]) {
    ctx.beginPath();
    ctx.moveTo(w * t, -h * 0.08);
    ctx.lineTo(w * t, h * 0.04);
    ctx.stroke();
  }
  ctx.restore();
  // Маячок и дуги сигнала.
  fillEllipse(ctx, w * 0.56, h * 0.22, w * 0.04, h * 0.025, '#e2573e');
  ctx.strokeStyle = cssRgba('#ff8a66', 0.6);
  ctx.lineWidth = 1.4;
  for (const r of [0.08, 0.13]) {
    ctx.beginPath();
    ctx.arc(w * 0.56, h * 0.22, w * r, -1.2, 0.2);
    ctx.stroke();
  }
}

// --- Ледяная Арктика ---

function drawIceCrystal(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.44, h * 0.07, cssRgba('#d9f4ff', 0.75));
  // Боковые осколки.
  fillPoly(
    ctx,
    [
      [w * 0.12, h * 0.98],
      [w * 0.18, h * 0.42],
      [w * 0.3, h * 0.56],
      [w * 0.34, h * 0.98],
    ],
    '#5db8e0',
  );
  fillPoly(
    ctx,
    [
      [w * 0.68, h * 0.98],
      [w * 0.72, h * 0.36],
      [w * 0.86, h * 0.54],
      [w * 0.9, h * 0.98],
    ],
    '#4aa6d4',
  );
  // Центральный кристалл.
  fillPoly(
    ctx,
    [
      [w * 0.5, h * 0.02],
      [w * 0.68, h * 0.32],
      [w * 0.62, h * 0.98],
      [w * 0.38, h * 0.98],
      [w * 0.32, h * 0.34],
    ],
    '#7fd6f2',
  );
  fillPoly(
    ctx,
    [
      [w * 0.5, h * 0.02],
      [w * 0.5, h * 0.98],
      [w * 0.38, h * 0.98],
      [w * 0.32, h * 0.34],
    ],
    '#b6f0ff',
  );
  fillPoly(
    ctx,
    [
      [w * 0.5, h * 0.02],
      [w * 0.68, h * 0.32],
      [w * 0.5, h * 0.46],
    ],
    '#d9f9ff',
  );
  // Искры.
  ctx.strokeStyle = cssRgba('#ffffff', 0.85);
  ctx.lineWidth = 1.4;
  for (const [x, y, s] of [
    [w * 0.2, h * 0.3, 4],
    [w * 0.84, h * 0.24, 5],
    [w * 0.62, h * 0.16, 3],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x - s, y);
    ctx.lineTo(x + s, y);
    ctx.moveTo(x, y - s);
    ctx.lineTo(x, y + s);
    ctx.stroke();
  }
}

function drawSnowFir(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.42, h * 0.06, cssRgba('#e8f7ff', 0.7));
  fillRoundRect(ctx, w * 0.44, h * 0.82, w * 0.12, h * 0.18, 2, '#3a2c28');
  const tiers = [
    { top: 0.04, bottom: 0.4, half: 0.27 },
    { top: 0.3, bottom: 0.68, half: 0.38 },
    { top: 0.56, bottom: 0.92, half: 0.5 },
  ] as const;
  for (const tier of tiers) {
    fillPoly(
      ctx,
      [
        [w * 0.5, h * tier.top],
        [w * (0.5 + tier.half), h * tier.bottom],
        [w * (0.5 - tier.half), h * tier.bottom],
      ],
      '#255a70',
    );
    fillPoly(
      ctx,
      [
        [w * 0.5, h * tier.top],
        [w * (0.5 + tier.half * 0.62), h * tier.bottom],
        [w * (0.5 + tier.half * 0.2), h * (tier.bottom - 0.02)],
        [w * (0.5 - tier.half * 0.35), h * (tier.bottom - 0.05)],
      ],
      '#3b7d94',
    );
    // Снежные шапки.
    fillPoly(
      ctx,
      [
        [w * 0.5, h * tier.top],
        [w * (0.5 + tier.half * 0.45), h * (tier.top + (tier.bottom - tier.top) * 0.36)],
        [w * 0.5, h * (tier.top + (tier.bottom - tier.top) * 0.48)],
        [w * (0.5 - tier.half * 0.42), h * (tier.top + (tier.bottom - tier.top) * 0.38)],
      ],
      '#e8f7ff',
    );
  }
}

function drawPolarPost(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.97, w * 0.42, h * 0.09, '#dff4ff');
  const poleX = w * 0.42;
  const poleW = w * 0.16;
  const segments = 5;
  for (let i = 0; i < segments; i += 1) {
    const y = h * (0.14 + (i * 0.76) / segments);
    const segH = (h * 0.76) / segments;
    fillRoundRect(ctx, poleX, y, poleW, segH + 0.5, i === 0 ? 2 : 0, i % 2 === 0 ? '#e85a4a' : '#f4f1e8');
  }
  fillRoundRect(ctx, poleX - w * 0.04, h * 0.1, poleW + w * 0.08, h * 0.07, 2, '#ffd166');
  // Маленький флажок.
  fillPoly(
    ctx,
    [
      [poleX + poleW, h * 0.1],
      [w * 0.94, h * 0.16],
      [poleX + poleW, h * 0.24],
    ],
    '#ff7a59',
  );
  fillEllipse(ctx, poleX + poleW / 2, h * 0.07, w * 0.07, h * 0.04, '#8df2df');
}

function drawIceRock(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.48, h * 0.07, cssRgba('#d9f4ff', 0.65));
  fillPoly(
    ctx,
    [
      [w * 0.04, h * 0.96],
      [w * 0.16, h * 0.42],
      [w * 0.44, h * 0.12],
      [w * 0.72, h * 0.28],
      [w * 0.94, h * 0.64],
      [w * 0.9, h * 0.98],
    ],
    '#5fb4dc',
  );
  fillPoly(
    ctx,
    [
      [w * 0.16, h * 0.42],
      [w * 0.44, h * 0.12],
      [w * 0.56, h * 0.4],
      [w * 0.32, h * 0.56],
    ],
    '#a4e4f7',
  );
  fillPoly(
    ctx,
    [
      [w * 0.44, h * 0.12],
      [w * 0.72, h * 0.28],
      [w * 0.62, h * 0.5],
      [w * 0.56, h * 0.4],
    ],
    '#d9f9ff',
  );
  fillPoly(
    ctx,
    [
      [w * 0.56, h * 0.4],
      [w * 0.62, h * 0.5],
      [w * 0.9, h * 0.66],
      [w * 0.86, h * 0.98],
      [w * 0.52, h * 0.98],
    ],
    '#3f8db8',
  );
  fillEllipse(ctx, w * 0.34, h * 0.46, w * 0.08, h * 0.07, cssRgba('#ffffff', 0.6));
}

// --- Кислотные Болота ---

function drawStump(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bark = '#5a4030';
  const barkDark = '#3a281e';
  const cut = '#b88a5a';
  fillEllipse(ctx, w * 0.5, h * 0.96, w * 0.46, h * 0.09, cssRgba('#1a2414', 0.55));
  fillRoundRect(ctx, w * 0.16, h * 0.3, w * 0.68, h * 0.68, [w * 0.1, w * 0.1, 3, 3], bark);
  // Корни.
  fillPoly(
    ctx,
    [
      [w * 0.16, h * 0.86],
      [w * 0.02, h * 0.98],
      [w * 0.3, h * 0.96],
    ],
    barkDark,
  );
  fillPoly(
    ctx,
    [
      [w * 0.84, h * 0.86],
      [w * 0.98, h * 0.98],
      [w * 0.7, h * 0.96],
    ],
    barkDark,
  );
  // Срез с годовыми кольцами.
  fillEllipse(ctx, w * 0.5, h * 0.3, w * 0.34, h * 0.17, cut);
  ctx.strokeStyle = cssRgba(barkDark, 0.65);
  ctx.lineWidth = 1.2;
  for (const r of [0.26, 0.18, 0.1]) {
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.3, w * r, h * (r * 0.5), 0, 0, TAU);
    ctx.stroke();
  }
  // Кора и мох.
  for (const t of [0.34, 0.48, 0.62]) {
    strokeLine(ctx, w * (0.2 + t * 0.5), h * 0.45, w * (0.2 + t * 0.5), h * 0.9, cssRgba(barkDark, 0.65), 1.4);
  }
  fillEllipse(ctx, w * 0.26, h * 0.76, w * 0.15, h * 0.14, cssRgba('#7a9a3a', 0.85));
}

function drawGlowMushroom(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.36, 2, w * 0.5, h * 0.36, w * 0.6);
  glow.addColorStop(0, cssRgba('#b4ff3d', 0.5));
  glow.addColorStop(1, cssRgba('#b4ff3d', 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const drawOne = (cx: number, baseY: number, scale: number): void => {
    const stemH = 34 * scale;
    const capW = 42 * scale;
    const capY = baseY - stemH;
    fillRoundRect(ctx, cx - 4 * scale, capY, 8 * scale, stemH, 4 * scale, '#c9e6a0');
    fillEllipse(ctx, cx, capY, capW / 2, 17 * scale, '#4fa61f');
    fillEllipse(ctx, cx, capY - 1, capW / 2 - 1.5, 14.5 * scale, '#9cff3d');
    fillEllipse(ctx, cx - capW * 0.16, capY - 6 * scale, capW * 0.2, 5 * scale, '#e8ff8a');
    for (const dx of [-0.28, 0.12, 0.32]) {
      fillEllipse(ctx, cx + capW * dx, capY - 4 * scale, 2.4 * scale, 1.8 * scale, '#f2ffb0');
    }
  };
  fillEllipse(ctx, w * 0.5, h * 0.97, w * 0.46, h * 0.07, cssRgba('#1a2414', 0.5));
  drawOne(w * 0.18, h * 0.96, 0.72);
  drawOne(w * 0.82, h * 0.96, 0.78);
  drawOne(w * 0.5, h * 0.97, 1.15);
  // Светящиеся споры.
  fillEllipse(ctx, w * 0.22, h * 0.2, 2, 2, cssRgba('#e8ff8a', 0.85));
  fillEllipse(ctx, w * 0.78, h * 0.14, 2.4, 2.4, cssRgba('#e8ff8a', 0.75));
  fillEllipse(ctx, w * 0.62, h * 0.08, 1.6, 1.6, cssRgba('#e8ff8a', 0.65));
}

function drawRustyPipe(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const rust = '#8a5a3a';
  const light = '#b87a4a';
  const dark = '#5a3a24';
  const hot = '#c97a3a';
  fillEllipse(ctx, w * 0.5, h * 0.97, w * 0.46, h * 0.08, cssRgba('#141a10', 0.55));
  // Горизонтальная труба.
  fillRoundRect(ctx, w * 0.04, h * 0.38, w * 0.92, h * 0.3, h * 0.06, rust);
  fillRoundRect(ctx, w * 0.06, h * 0.4, w * 0.86, h * 0.09, h * 0.045, light);
  fillRoundRect(ctx, w * 0.08, h * 0.56, w * 0.82, h * 0.08, h * 0.04, cssRgba(dark, 0.75));
  // Фланцы с болтами.
  for (const x of [w * 0.18, w * 0.72]) {
    fillRoundRect(ctx, x, h * 0.3, w * 0.09, h * 0.46, 2, '#6b4a32');
    fillRoundRect(ctx, x + 1, h * 0.33, w * 0.035, h * 0.4, 1, light);
    for (const y of [0.36, 0.5, 0.66]) {
      fillEllipse(ctx, x + w * 0.045, h * y, 1.3, 1.3, dark);
    }
  }
  // Ржавые пятна.
  fillEllipse(ctx, w * 0.42, h * 0.48, w * 0.1, h * 0.07, cssRgba(hot, 0.75));
  fillEllipse(ctx, w * 0.85, h * 0.55, w * 0.06, h * 0.06, cssRgba(hot, 0.65));
  // Кислотная капля из стыка.
  fillEllipse(ctx, w * 0.58, h * 0.86, w * 0.035, h * 0.09, '#b4ff3d');
  fillEllipse(ctx, w * 0.58, h * 0.82, w * 0.018, h * 0.035, '#e8ff8a');
  fillEllipse(ctx, w * 0.58, h * 0.98, w * 0.06, h * 0.03, cssRgba('#9cff3d', 0.6));
}

function drawReeds(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.4, h * 0.05, cssRgba('#141a10', 0.45));
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i += 1) {
    const baseX = w * (0.3 + i * 0.08);
    const lean = (i - 2.5) * w * 0.07;
    const topY = h * (0.08 + (i % 3) * 0.08);
    ctx.strokeStyle = i % 2 === 0 ? '#5a7a3a' : '#7a9a4a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(baseX, h);
    ctx.quadraticCurveTo(baseX + lean * 0.4, h * 0.5, baseX + lean, topY);
    ctx.stroke();
    if (i % 2 === 1) {
      fillEllipse(ctx, baseX + lean, topY + h * 0.06, 2.6, h * 0.1, '#5a3a20', lean * 0.004);
    }
  }
  // Светящийся бутон.
  fillEllipse(ctx, w * 0.62, h * 0.14, 3, h * 0.08, cssRgba('#b4ff3d', 0.8));
  fillEllipse(ctx, w * 0.62, h * 0.1, 1.4, 2, '#e8ff8a');
}

// --- Вулканическая Кальдера ---

function drawFumarole(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.97, w * 0.46, h * 0.08, cssRgba('#120c0e', 0.6));
  // Дымовые клубы.
  for (const [x, y, r, a] of [
    [0.58, 0.2, 0.16, 0.34],
    [0.66, 0.12, 0.13, 0.28],
    [0.5, 0.28, 0.17, 0.3],
    [0.72, 0.28, 0.11, 0.22],
  ] as const) {
    fillEllipse(ctx, w * x, h * y, w * r, h * r * 1.15, cssRgba('#a89194', a));
  }
  // Каменистый холм-жерло.
  fillPoly(
    ctx,
    [
      [w * 0.06, h * 0.98],
      [w * 0.26, h * 0.55],
      [w * 0.4, h * 0.46],
      [w * 0.6, h * 0.46],
      [w * 0.76, h * 0.56],
      [w * 0.94, h * 0.98],
    ],
    '#3a2e32',
  );
  fillPoly(
    ctx,
    [
      [w * 0.26, h * 0.55],
      [w * 0.4, h * 0.46],
      [w * 0.52, h * 0.5],
      [w * 0.4, h * 0.7],
      [w * 0.18, h * 0.86],
    ],
    '#584548',
  );
  fillEllipse(ctx, w * 0.5, h * 0.48, w * 0.14, h * 0.06, '#1a1114');
  // Светящаяся трещина.
  ctx.strokeStyle = '#ff7a2e';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.48, h * 0.6);
  ctx.lineTo(w * 0.38, h * 0.74);
  ctx.lineTo(w * 0.46, h * 0.86);
  ctx.moveTo(w * 0.52, h * 0.62);
  ctx.lineTo(w * 0.64, h * 0.78);
  ctx.stroke();
  fillEllipse(ctx, w * 0.5, h * 0.47, w * 0.07, h * 0.035, cssRgba('#ffb066', 0.9));
  // Искры.
  fillEllipse(ctx, w * 0.42, h * 0.3, 1.6, 1.6, '#ffb066');
  fillEllipse(ctx, w * 0.62, h * 0.2, 1.4, 1.4, '#ff7a2e');
}

function drawObsidianSpike(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const glass = '#1f1a26';
  const edge = '#5a4a78';
  const ember = '#ff7a2e';
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.45, h * 0.05, cssRgba('#120c14', 0.6));
  // Боковые шипы.
  fillPoly(
    ctx,
    [
      [w * 0.06, h * 0.98],
      [w * 0.16, h * 0.46],
      [w * 0.34, h * 0.7],
      [w * 0.4, h * 0.98],
    ],
    '#2a2236',
  );
  fillPoly(
    ctx,
    [
      [w * 0.62, h * 0.98],
      [w * 0.76, h * 0.38],
      [w * 0.9, h * 0.72],
      [w * 0.94, h * 0.98],
    ],
    glass,
  );
  // Центральный обсидиановый шип.
  fillPoly(
    ctx,
    [
      [w * 0.46, h * 0.02],
      [w * 0.68, h * 0.38],
      [w * 0.62, h * 0.98],
      [w * 0.32, h * 0.98],
      [w * 0.28, h * 0.42],
    ],
    glass,
  );
  // Гранёные блики.
  fillPoly(
    ctx,
    [
      [w * 0.46, h * 0.02],
      [w * 0.4, h * 0.48],
      [w * 0.32, h * 0.98],
      [w * 0.38, h * 0.98],
      [w * 0.48, h * 0.44],
    ],
    edge,
  );
  fillPoly(
    ctx,
    [
      [w * 0.46, h * 0.02],
      [w * 0.68, h * 0.38],
      [w * 0.52, h * 0.5],
    ],
    cssRgba(edge, 0.55),
  );
  strokeLine(ctx, w * 0.36, h * 0.84, w * 0.44, h * 0.88, ember, 1.8);
  strokeLine(ctx, w * 0.4, h * 0.9, w * 0.48, h * 0.94, cssRgba(ember, 0.8), 1.4);
}

function drawCharredTrunk(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const char = '#1e181a';
  const charLight = '#3f3235';
  const ember = '#ff7a2e';
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.42, h * 0.05, cssRgba('#120c0e', 0.65));
  ctx.lineCap = 'round';
  // Обугленный ствол.
  ctx.strokeStyle = char;
  ctx.lineWidth = w * 0.3;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.quadraticCurveTo(w * 0.42, h * 0.55, w * 0.54, h * 0.28);
  ctx.stroke();
  // Обломанные сучья.
  ctx.lineWidth = w * 0.13;
  ctx.beginPath();
  ctx.moveTo(w * 0.46, h * 0.56);
  ctx.lineTo(w * 0.16, h * 0.4);
  ctx.moveTo(w * 0.52, h * 0.44);
  ctx.lineTo(w * 0.86, h * 0.24);
  ctx.stroke();
  // Пепельные блики.
  ctx.strokeStyle = cssRgba(charLight, 0.75);
  ctx.lineWidth = w * 0.07;
  ctx.beginPath();
  ctx.moveTo(w * 0.44, h * 0.9);
  ctx.quadraticCurveTo(w * 0.4, h * 0.56, w * 0.49, h * 0.34);
  ctx.stroke();
  // Тлеющие трещины.
  ctx.strokeStyle = ember;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.54, h * 0.62);
  ctx.lineTo(w * 0.6, h * 0.74);
  ctx.lineTo(w * 0.54, h * 0.86);
  ctx.stroke();
  fillEllipse(ctx, w * 0.68, h * 0.68, 1.8, 1.8, '#ffb066');
  fillEllipse(ctx, w * 0.36, h * 0.78, 1.5, 1.5, '#ff7a2e');
}

function drawEmberRock(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.97, w * 0.46, h * 0.07, cssRgba('#120c0e', 0.6));
  fillPoly(
    ctx,
    [
      [w * 0.04, h * 0.96],
      [w * 0.16, h * 0.44],
      [w * 0.42, h * 0.14],
      [w * 0.7, h * 0.26],
      [w * 0.96, h * 0.62],
      [w * 0.9, h * 0.98],
    ],
    '#332c30',
  );
  fillPoly(
    ctx,
    [
      [w * 0.16, h * 0.44],
      [w * 0.42, h * 0.14],
      [w * 0.56, h * 0.42],
      [w * 0.3, h * 0.58],
    ],
    '#584a50',
  );
  fillPoly(
    ctx,
    [
      [w * 0.56, h * 0.42],
      [w * 0.7, h * 0.26],
      [w * 0.96, h * 0.62],
      [w * 0.88, h * 0.98],
      [w * 0.54, h * 0.98],
    ],
    '#241e22',
  );
  // Огненные прожилки.
  ctx.strokeStyle = '#ff8a3a';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.3, h * 0.6);
  ctx.lineTo(w * 0.44, h * 0.72);
  ctx.lineTo(w * 0.38, h * 0.88);
  ctx.moveTo(w * 0.56, h * 0.68);
  ctx.lineTo(w * 0.7, h * 0.8);
  ctx.stroke();
  fillEllipse(ctx, w * 0.44, h * 0.72, 2.4, 2, '#ffd166');
}

// --- Забытые Джунгли ---

function drawPalm(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const trunk = '#6b4a2e';
  const trunkLight = '#93703f';
  const leaf = '#2f8f4a';
  const leafLight = '#5cbf62';
  fillEllipse(ctx, w * 0.42, h * 0.98, w * 0.28, h * 0.035, cssRgba('#241b14', 0.55));
  const crownX = w * 0.55;
  const crownY = h * 0.3;
  // Изогнутый ствол.
  ctx.strokeStyle = trunk;
  ctx.lineWidth = w * 0.105;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.38, h);
  ctx.quadraticCurveTo(w * 0.34, h * 0.62, crownX, crownY);
  ctx.stroke();
  // Кольца коры.
  ctx.strokeStyle = cssRgba(trunkLight, 0.8);
  ctx.lineWidth = 1.6;
  for (let i = 1; i <= 6; i += 1) {
    const t = i / 7;
    const px = w * 0.38 + (crownX - w * 0.38) * t * t;
    const py = h - (h - crownY) * t;
    ctx.beginPath();
    ctx.moveTo(px - w * 0.045, py);
    ctx.lineTo(px + w * 0.045, py - 2);
    ctx.stroke();
  }
  // Пальмовые листья.
  const fronds = [
    [-2.7, 0.42],
    [-2.15, 0.44],
    [-1.55, 0.4],
    [-0.95, 0.42],
    [-0.38, 0.46],
    [-0.05, 0.36],
  ] as const;
  for (const [angle, reach] of fronds) {
    const ex = crownX + Math.cos(angle) * w * reach;
    const ey = crownY + Math.sin(angle) * h * reach * 0.72;
    const cx = crownX + Math.cos(angle) * w * reach * 0.52;
    const cy = crownY + Math.sin(angle) * h * reach * 0.35 - h * 0.07;
    ctx.strokeStyle = leaf;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(crownX, crownY);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
    // Листочки вдоль ветви.
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = leafLight;
    for (let i = 1; i <= 4; i += 1) {
      const t = i / 5;
      const lx = crownX + (ex - crownX) * t;
      const ly = crownY + (ey - crownY) * t - h * 0.02;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx - 4, ly + 8);
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + 4, ly + 8);
      ctx.stroke();
    }
  }
  // Кокосы.
  fillEllipse(ctx, crownX - w * 0.08, crownY + h * 0.07, w * 0.05, h * 0.04, '#5a3a20');
  fillEllipse(ctx, crownX + w * 0.06, crownY + h * 0.08, w * 0.05, h * 0.04, '#6b4a2e');
}

function drawFern(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const dark = '#2f7a3a';
  const light = '#5cbf5f';
  fillEllipse(ctx, w * 0.5, h * 0.97, w * 0.42, h * 0.07, cssRgba('#241b14', 0.45));
  const baseX = w * 0.5;
  const baseY = h * 0.97;
  for (let i = 0; i < 6; i += 1) {
    const t = (i - 2.5) / 2.5;
    const tipX = baseX + t * w * 0.46;
    const tipY = h * (0.14 + Math.abs(t) * 0.24);
    const ctrlX = baseX + t * w * 0.24;
    const ctrlY = h * 0.06;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.stroke();
    // Листочки-перья по обе стороны вайи.
    ctx.fillStyle = light;
    for (let k = 1; k <= 6; k += 1) {
      const u = k / 7;
      const inv = 1 - u;
      const lx = inv * inv * baseX + 2 * inv * u * ctrlX + u * u * tipX;
      const ly = inv * inv * baseY + 2 * inv * u * ctrlY + u * u * tipY;
      const size = (1 - u * 0.55) * 7;
      fillEllipse(ctx, lx - size * 0.55, ly + 1, size, size * 0.42, light, -0.5);
      fillEllipse(ctx, lx + size * 0.55, ly + 1, size, size * 0.42, cssRgba(dark, 0.9), 0.5);
    }
  }
}

function drawTotem(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const stone = '#6b6a5a';
  const light = '#93927a';
  const dark = '#44443a';
  const moss = '#5fa64a';
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.42, h * 0.045, cssRgba('#241b14', 0.5));
  // Нижний блок.
  fillRoundRect(ctx, w * 0.14, h * 0.68, w * 0.72, h * 0.32, [3, 3, 2, 2], stone);
  fillRoundRect(ctx, w * 0.18, h * 0.7, w * 0.28, h * 0.26, 2, light);
  // Средний блок.
  fillRoundRect(ctx, w * 0.1, h * 0.37, w * 0.8, h * 0.33, [4, 4, 2, 2], dark);
  fillRoundRect(ctx, w * 0.14, h * 0.4, w * 0.4, h * 0.25, 2, stone);
  // Голова.
  fillRoundRect(ctx, w * 0.08, h * 0.06, w * 0.84, h * 0.33, [w * 0.16, w * 0.16, 3, 3], stone);
  fillRoundRect(ctx, w * 0.14, h * 0.1, w * 0.36, h * 0.25, [w * 0.12, w * 0.12, 2, 2], light);
  // Лицо: глаза и зубастый рот.
  fillPoly(
    ctx,
    [
      [w * 0.24, h * 0.2],
      [w * 0.4, h * 0.2],
      [w * 0.32, h * 0.29],
    ],
    '#2e2b22',
  );
  fillPoly(
    ctx,
    [
      [w * 0.6, h * 0.2],
      [w * 0.76, h * 0.2],
      [w * 0.68, h * 0.29],
    ],
    '#2e2b22',
  );
  fillEllipse(ctx, w * 0.32, h * 0.235, 2.2, 2.2, '#ffd166');
  fillEllipse(ctx, w * 0.68, h * 0.235, 2.2, 2.2, '#ffd166');
  fillRoundRect(ctx, w * 0.28, h * 0.31, w * 0.44, h * 0.05, 1, '#2e2b22');
  for (let i = 0; i < 4; i += 1) {
    fillRoundRect(ctx, w * (0.31 + i * 0.1), h * 0.305, w * 0.05, h * 0.035, 1, light);
  }
  // Мох и трещины.
  fillEllipse(ctx, w * 0.18, h * 0.78, w * 0.1, h * 0.035, cssRgba(moss, 0.85));
  fillEllipse(ctx, w * 0.8, h * 0.46, w * 0.08, h * 0.03, cssRgba(moss, 0.75));
  strokeLine(ctx, w * 0.66, h * 0.44, w * 0.72, h * 0.62, cssRgba(dark, 0.8), 1.4);
}

function drawVinePillar(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bark = '#4a3a2a';
  const barkLight = '#6f5a3a';
  const leaf = '#2f7a3a';
  const leafLight = '#6fcf5a';
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.38, h * 0.03, cssRgba('#241b14', 0.5));
  // Ствол-колонна.
  fillPoly(
    ctx,
    [
      [w * 0.32, h],
      [w * 0.36, h * 0.16],
      [w * 0.64, h * 0.16],
      [w * 0.68, h],
    ],
    bark,
  );
  fillPoly(
    ctx,
    [
      [w * 0.38, h * 0.96],
      [w * 0.4, h * 0.2],
      [w * 0.48, h * 0.2],
      [w * 0.46, h * 0.96],
    ],
    barkLight,
  );
  ctx.strokeStyle = cssRgba('#2a1e14', 0.7);
  ctx.lineWidth = 1.3;
  for (const t of [0.32, 0.48, 0.64, 0.8]) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * t);
    ctx.lineTo(w * 0.64, h * (t + 0.04));
    ctx.stroke();
  }
  // Корни.
  fillPoly(
    ctx,
    [
      [w * 0.32, h],
      [w * 0.14, h * 0.98],
      [w * 0.34, h * 0.9],
    ],
    bark,
  );
  fillPoly(
    ctx,
    [
      [w * 0.68, h],
      [w * 0.86, h * 0.98],
      [w * 0.66, h * 0.9],
    ],
    bark,
  );
  // Лианы с листьями.
  ctx.strokeStyle = leaf;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.6, h * 0.2);
  ctx.quadraticCurveTo(w * 0.84, h * 0.38, w * 0.72, h * 0.66);
  ctx.moveTo(w * 0.38, h * 0.28);
  ctx.quadraticCurveTo(w * 0.14, h * 0.48, w * 0.26, h * 0.78);
  ctx.stroke();
  for (const [x, y, a] of [
    [0.74, 0.36, 0.5],
    [0.78, 0.5, -0.4],
    [0.72, 0.62, 0.6],
    [0.26, 0.44, -0.5],
    [0.2, 0.58, 0.4],
    [0.26, 0.74, -0.6],
  ] as const) {
    fillEllipse(ctx, w * x, h * y, 7, 3.4, leafLight, a);
  }
  // Крона сверху.
  fillEllipse(ctx, w * 0.5, h * 0.1, w * 0.46, h * 0.1, leaf);
  fillEllipse(ctx, w * 0.36, h * 0.08, w * 0.24, h * 0.07, leafLight);
  fillEllipse(ctx, w * 0.68, h * 0.12, w * 0.24, h * 0.07, cssRgba(leafLight, 0.8));
}

// --- Лунная База ---

function drawSatelliteDish(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const metal = '#8a97ad';
  const light = '#c5d0e2';
  const dark = '#4d5870';
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.44, h * 0.045, cssRgba('#0a0c16', 0.6));
  // Опора-тренога.
  fillPoly(
    ctx,
    [
      [w * 0.2, h],
      [w * 0.42, h * 0.56],
      [w * 0.58, h * 0.56],
      [w * 0.8, h],
    ],
    dark,
  );
  fillRoundRect(ctx, w * 0.45, h * 0.34, w * 0.1, h * 0.48, 2, metal);
  fillRoundRect(ctx, w * 0.45, h * 0.34, w * 0.04, h * 0.48, 2, light);
  // Большая тарелка (наклонный эллипс).
  ctx.save();
  ctx.translate(w * 0.5, h * 0.3);
  ctx.rotate(-0.55);
  fillEllipse(ctx, 0, 0, w * 0.46, h * 0.2, dark);
  fillEllipse(ctx, 0, -1.5, w * 0.44, h * 0.185, metal);
  fillEllipse(ctx, 0, -3, w * 0.34, h * 0.13, light);
  fillEllipse(ctx, 0, -4, w * 0.2, h * 0.075, '#8fa6c9');
  // Облучатель на штанге.
  strokeLine(ctx, 0, -h * 0.08, w * 0.28, -h * 0.16, dark, 2.4);
  fillEllipse(ctx, w * 0.28, -h * 0.16, 3.2, 3.2, '#e6f2ff');
  ctx.restore();
  // Блок электроники и маячок.
  fillRoundRect(ctx, w * 0.6, h * 0.72, w * 0.3, h * 0.16, 3, dark);
  fillRoundRect(ctx, w * 0.64, h * 0.75, w * 0.22, h * 0.06, 2, '#7dd3fc');
  fillEllipse(ctx, w * 0.64, h * 0.6, 2.6, 2.6, '#7dd3fc');
}

function drawFlag(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const pole = '#c9d2e6';
  const poleDark = '#7f8aa3';
  fillEllipse(ctx, w * 0.36, h * 0.98, w * 0.34, h * 0.035, cssRgba('#0a0c16', 0.55));
  // Основание.
  fillRoundRect(ctx, w * 0.14, h * 0.86, w * 0.44, h * 0.13, 3, '#5a6480');
  fillRoundRect(ctx, w * 0.18, h * 0.88, w * 0.36, h * 0.04, 2, '#8a94b0');
  // Шест.
  fillRoundRect(ctx, w * 0.26, h * 0.05, w * 0.08, h * 0.84, 2, poleDark);
  fillRoundRect(ctx, w * 0.27, h * 0.05, w * 0.04, h * 0.84, 2, pole);
  fillEllipse(ctx, w * 0.3, h * 0.05, w * 0.07, h * 0.03, '#e6ecff');
  // Полотнище с волной.
  fillPoly(
    ctx,
    [
      [w * 0.34, h * 0.09],
      [w * 0.94, h * 0.14],
      [w * 0.84, h * 0.25],
      [w * 0.96, h * 0.36],
      [w * 0.34, h * 0.4],
    ],
    '#3a6bb8',
  );
  fillPoly(
    ctx,
    [
      [w * 0.34, h * 0.09],
      [w * 0.94, h * 0.14],
      [w * 0.88, h * 0.2],
      [w * 0.34, h * 0.17],
    ],
    '#5a8fd9',
  );
  // Эмблема-планета и звезда.
  fillEllipse(ctx, w * 0.58, h * 0.25, w * 0.1, h * 0.055, '#e8f0ff');
  fillEllipse(ctx, w * 0.74, h * 0.28, 2, 2, '#ffd166');
  fillEllipse(ctx, w * 0.44, h * 0.3, 1.6, 1.6, '#e8f0ff');
  fillEllipse(ctx, w * 0.82, h * 0.2, 1.4, 1.4, '#e8f0ff');
}

function drawAntennaProp(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const metal = '#8a97ad';
  const light = '#c5d0e2';
  const dark = '#4d5870';
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.42, h * 0.04, cssRgba('#0a0c16', 0.6));
  // Бетонная плита.
  fillRoundRect(ctx, w * 0.18, h * 0.9, w * 0.64, h * 0.09, 2, '#5a6480');
  // Решётчатая мачта.
  ctx.strokeStyle = metal;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.32, h * 0.9);
  ctx.lineTo(w * 0.46, h * 0.1);
  ctx.moveTo(w * 0.68, h * 0.9);
  ctx.lineTo(w * 0.54, h * 0.1);
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = cssRgba(light, 0.8);
  for (let i = 0; i < 5; i += 1) {
    const t0 = i / 5;
    const t1 = (i + 1) / 5;
    const y0 = h * (0.9 - t0 * 0.8);
    const y1 = h * (0.9 - t1 * 0.8);
    const x0L = w * (0.32 + t0 * 0.14);
    const x0R = w * (0.68 - t0 * 0.14);
    const x1L = w * (0.32 + t1 * 0.14);
    const x1R = w * (0.68 - t1 * 0.14);
    ctx.beginPath();
    if (i % 2 === 0) {
      ctx.moveTo(x0L, y0);
      ctx.lineTo(x1R, y1);
    } else {
      ctx.moveTo(x0R, y0);
      ctx.lineTo(x1L, y1);
    }
    ctx.stroke();
  }
  // Поперечные антенны.
  strokeLine(ctx, w * 0.18, h * 0.34, w * 0.82, h * 0.34, dark, 2.4);
  strokeLine(ctx, w * 0.24, h * 0.56, w * 0.76, h * 0.56, dark, 2);
  fillRoundRect(ctx, w * 0.12, h * 0.32, w * 0.14, h * 0.04, 2, light);
  fillRoundRect(ctx, w * 0.74, h * 0.32, w * 0.14, h * 0.04, 2, light);
  // Маячок.
  fillEllipse(ctx, w * 0.5, h * 0.07, 3.2, 3.2, '#ff5a4a');
  fillEllipse(ctx, w * 0.5, h * 0.07, 1.4, 1.4, '#ffd0c0');
  // Небольшая тарелка сбоку.
  fillEllipse(ctx, w * 0.76, h * 0.74, w * 0.16, h * 0.09, dark, 0.6);
  fillEllipse(ctx, w * 0.76, h * 0.73, w * 0.13, h * 0.065, metal, 0.6);
}

function drawMoonRock(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.98, w * 0.48, h * 0.06, cssRgba('#0a0c16', 0.6));
  fillPoly(
    ctx,
    [
      [w * 0.04, h * 0.96],
      [w * 0.2, h * 0.4],
      [w * 0.46, h * 0.1],
      [w * 0.72, h * 0.24],
      [w * 0.96, h * 0.6],
      [w * 0.9, h * 0.98],
    ],
    '#4d5873',
  );
  fillPoly(
    ctx,
    [
      [w * 0.2, h * 0.4],
      [w * 0.46, h * 0.1],
      [w * 0.6, h * 0.4],
      [w * 0.34, h * 0.56],
    ],
    '#8a95b4',
  );
  fillPoly(
    ctx,
    [
      [w * 0.6, h * 0.4],
      [w * 0.72, h * 0.24],
      [w * 0.96, h * 0.6],
      [w * 0.88, h * 0.98],
      [w * 0.56, h * 0.98],
    ],
    '#353f58',
  );
  // Кратеры.
  fillEllipse(ctx, w * 0.66, h * 0.58, w * 0.1, h * 0.11, '#2b3349');
  fillEllipse(ctx, w * 0.68, h * 0.55, w * 0.07, h * 0.07, cssRgba('#8a95b4', 0.65));
  fillEllipse(ctx, w * 0.36, h * 0.7, w * 0.08, h * 0.09, '#3f4a66');
  fillEllipse(ctx, w * 0.3, h * 0.28, w * 0.05, h * 0.06, cssRgba('#c4d0ec', 0.7));
}
