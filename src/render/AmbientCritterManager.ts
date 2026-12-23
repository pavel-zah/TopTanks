// Фоновые интерактивные зверюшки биомов (ТЗ 8.md §3, Спринт 4):
// процедурные CanvasTexture-спрайты (без внешних ассетов), ходьба по рельефу,
// полёт по синусоиде, комичная реакция на взрыв (радиус 1.5×) и очистка
// текстур/твинов. Коллизий со снарядами/танками/бочками нет — зверюшки живут
// на слое декора (depth 8–9) и не влияют на геймплей.

import type Phaser from 'phaser';
import { BIOME_IDS } from '../game/biomesConfig';
import type { BiomeConfig } from '../game/biomesConfig';
import type { TerrainMask } from '../game/core/terrainMask';
import {
  AMBIENT_CRITTER_RULES,
  CRITTER_DEFS,
  createCritterState,
  getCritterAlpha,
  getCritterTiltRad,
  getCritterWalkBobPx,
  planAmbientCritters,
  resolveCritterReaction,
  stepCritter,
} from '../game/core/ambientCritters';
import type {
  CritterKind,
  CritterKindDef,
  CritterReaction,
  CritterState,
} from '../game/core/ambientCritters';
import { DEPTH, textStyle, toPhaserColor } from '../ui/theme';
import { tr } from '../i18n.ts';
import type { VfxManager } from './VfxManager';

const TAU = Math.PI * 2;
const CRITTER_TEXTURE_PREFIX = 'toptanks-critter-v1';
const CRITTER_PARTICLE_PREFIX = 'toptanks-critter-fx-v1';
const CRITTER_SUPERSAMPLE = 2;
/** Слой декора: перед props (6) и бочками (7), позади танков (10) и снарядов (15). */
const CRITTER_GROUND_DEPTH = DEPTH.CRATES;
const CRITTER_FLYING_DEPTH = DEPTH.CRATES + 1;

/** Уникальный номер текстуры на процесс: ключи не конфликтуют при рестарте/смене биома. */
let critterTextureSequence = 0;

/** Визуальные параметры реакций зверюшек (длительности/амплитуды/цвета). */
export const CRITTER_FX = {
  /** Длительность подлёта наземной зверюшки вверх и вращение. */
  launchLiftMs: 140,
  launchLiftMinPx: 46,
  launchLiftMaxPx: 82,
  launchDriftMinPx: 66,
  launchDriftMaxPx: 150,
  launchSpinMinRad: 2.4,
  launchSpinMaxRad: 5.2,
  launchFallMsMin: 540,
  launchFallMsMax: 720,
  launchFallMinPx: 90,
  launchFallMaxPx: 170,
  /** Призрак: пугается (краснеет/раздувается) и с дымком улетает вверх. */
  ghostTint: 0xff5a5a,
  ghostScareMs: 280,
  ghostScaleUp: 1.5,
  ghostScareLiftPx: 16,
  ghostFleeMs: 720,
  ghostRisePx: 360,
  ghostAlphaScared: 0.95,
  /** Летучие мыши/туканы: испуганный рывок вверх-в сторону и улёт за экран. */
  fleeScatterMs: 260,
  fleeScatterLiftPx: 30,
  fleeScatterDriftPx: 28,
  fleeRiseMs: 560,
  fleeRisePx: 280,
  fleeSpinMin: 2.6,
  fleeSpinMax: 4.4,
  /** Падение при исчезновении грунта под наземной зверюшкой. */
  dropMinPx: 120,
  dropMaxPx: 190,
  dropMsMin: 420,
  dropMsMax: 560,
  dropDriftPx: 18,
  dropSpinRad: 2.2,
  /** Частицы реакции. */
  particleCount: 6,
  particleSpreadPx: 34,
  particleRisePx: 44,
  particleLifeMinMs: 380,
  particleLifeMaxMs: 620,
  particleScaleMin: 0.55,
  particleScaleMax: 1.1,
  /** Мультяшная подпись «ПУФ!» над подброшенной зверюшкой. */
  get puffCaption(): string {
    return tr('ПУФ!', 'POOF!');
  },
  puffCaptionLifeMs: 620,
  puffCaptionRisePx: 42,
  puffCaptionFontSize: 16,
  puffCaptionColor: '#fff7d6',
  puffCaptionStroke: '#3a2030',
  puffCaptionStrokeWidth: 4,
  /** Смещение подписи «+5 монет» (чисто визуальная пасхалка через VfxManager). */
  coinOffsetY: 18,
} as const;

type CritterParticleKind = 'puff' | 'feather' | 'gear';
type CritterFxObject = Phaser.GameObjects.Image | Phaser.GameObjects.Text;

interface CritterFxProfile {
  readonly particle: CritterParticleKind;
  readonly tints: readonly string[];
}

// Процедурные частицы под вид зверюшки: перья, шестерёнки или облачко/дым.
const CRITTER_REACTION_FX: Readonly<Record<CritterKind, CritterFxProfile>> = {
  camel: { particle: 'puff', tints: ['#e8c48a', '#c99a5b', '#f4efe2'] },
  sheep: { particle: 'feather', tints: ['#ffffff', '#f4efe2', '#cbd5e1'] },
  ghost: { particle: 'puff', tints: ['#dbeafe', '#93c5fd', '#cbd5e1'] },
  bat: { particle: 'puff', tints: ['#7c3aed', '#4c1d95', '#cbd5e1'] },
  robot_scout: { particle: 'gear', tints: ['#cbd5e1', '#94a3b8', '#38bdf8'] },
  penguin: { particle: 'feather', tints: ['#ffffff', '#e2e8f0', '#334155'] },
  spider: { particle: 'puff', tints: ['#a3e635', '#4d7c0f', '#3b2457'] },
  frog: { particle: 'puff', tints: ['#4ade80', '#86efac', '#16a34a'] },
  salamander: { particle: 'puff', tints: ['#fb923c', '#fde047', '#ef4444'] },
  ember: { particle: 'puff', tints: ['#ff7a2e', '#ffd166', '#57534e'] },
  monkey: { particle: 'puff', tints: ['#d9a066', '#8b5a2b', '#f4efe2'] },
  beetle: { particle: 'puff', tints: ['#1f9d8b', '#5eead4', '#0f766e'] },
  toucan: { particle: 'feather', tints: ['#fb923c', '#facc15', '#ffffff'] },
  lunar_rover: { particle: 'gear', tints: ['#cbd5e1', '#eab308', '#64748b'] },
  alien_slug: { particle: 'puff', tints: ['#a78bfa', '#ddd6fe', '#c4b5fd'] },
};

interface CritterInstance {
  state: CritterState;
  readonly def: CritterKindDef;
  readonly image: Phaser.GameObjects.Image;
  baseScale: number;
  alive: boolean;
  reacting: boolean;
}

/**
 * Менеджер фоновых зверюшек текущего биома: создаёт спрайты на старте боя,
 * двигает их в update-цикле (с учётом simDelta/hitstop/slow-mo/паузы сцены),
 * запускает комичные реакции через твины и полностью чистит ресурсы при shutdown.
 */
export class AmbientCritterManager {
  private readonly scene: Phaser.Scene;
  private readonly biome: BiomeConfig;
  private readonly terrain: TerrainMask;
  private readonly vfx: VfxManager;
  private readonly createdKeys: string[] = [];
  private readonly textureKeys = new Map<CritterKind, string>();
  private readonly critters: CritterInstance[] = [];
  private readonly fxObjects: Set<CritterFxObject> = new Set();
  private readonly fxRand: () => number;
  private puffKey = '';
  private featherKey = '';
  private gearKey = '';
  private destroyed = false;

  constructor(scene: Phaser.Scene, biome: BiomeConfig, terrain: TerrainMask, vfx: VfxManager) {
    this.scene = scene;
    this.biome = biome;
    this.terrain = terrain;
    this.vfx = vfx;
    const biomeIndex = Math.max(0, BIOME_IDS.indexOf(biome.id));
    this.fxRand = createSeededRandom(
      (0x51f15e ^ Math.imul(biomeIndex + 1, 0x9e3779b1)) >>> 0,
    );
    this.createParticleTextures();
    this.spawnCritters();
  }

  /** Детерминированно расставляет 2–4 зверюшки биома по поверхности карты. */
  private spawnCritters(): void {
    const spawns = planAmbientCritters(this.biome, (x) => this.terrain.surfaceYAt(x));
    spawns.forEach((spawn, index) => {
      const state = createCritterState(spawn, index);
      const def = CRITTER_DEFS[spawn.kind];
      const key = this.ensureCritterTexture(spawn.kind);
      const image = this.scene.add
        .image(state.x, state.y, key)
        .setOrigin(0.5, 0.5)
        .setScale(1 / CRITTER_SUPERSAMPLE)
        .setDepth(
          state.locomotion === 'ground' ? CRITTER_GROUND_DEPTH : CRITTER_FLYING_DEPTH,
        )
        .setAlpha(getCritterAlpha(state))
        .setFlipX(state.dir < 0)
        .setRotation(getCritterTiltRad(state));
      this.critters.push({
        state,
        def,
        image,
        baseScale: 1 / CRITTER_SUPERSAMPLE,
        alive: true,
        reacting: false,
      });
    });
  }

  /** Процедурная текстура конкретного вида (создаётся лениво, один раз на менеджер). */
  private ensureCritterTexture(kind: CritterKind): string {
    const existing = this.textureKeys.get(kind);
    if (existing) return existing;
    const def = CRITTER_DEFS[kind];
    critterTextureSequence += 1;
    const key = `${CRITTER_TEXTURE_PREFIX}-${this.biome.id}-${kind}-${critterTextureSequence}`;
    if (this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
    const texture = this.scene.textures.createCanvas(
      key,
      Math.ceil(def.width * CRITTER_SUPERSAMPLE),
      Math.ceil(def.height * CRITTER_SUPERSAMPLE),
    );
    if (!texture) {
      throw new Error(`Не удалось создать текстуру зверюшки "${key}".`);
    }
    const ctx = texture.getContext();
    ctx.save();
    ctx.scale(CRITTER_SUPERSAMPLE, CRITTER_SUPERSAMPLE);
    drawCritterArt(kind, ctx, def.width, def.height);
    ctx.restore();
    texture.refresh();
    this.textureKeys.set(kind, key);
    this.createdKeys.push(key);
    return key;
  }

  /** Текстуры процедурных частиц (белые — тонируются под вид зверюшки). */
  private createParticleTextures(): void {
    this.puffKey = this.createParticleTexture('puff', 18, 18, drawPuffParticle);
    this.featherKey = this.createParticleTexture('feather', 14, 10, drawFeatherParticle);
    this.gearKey = this.createParticleTexture('gear', 16, 16, drawGearParticle);
  }

  private createParticleTexture(
    name: string,
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  ): string {
    critterTextureSequence += 1;
    const key = `${CRITTER_PARTICLE_PREFIX}-${name}-${critterTextureSequence}`;
    if (this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
    const texture = this.scene.textures.createCanvas(
      key,
      Math.ceil(width * CRITTER_SUPERSAMPLE),
      Math.ceil(height * CRITTER_SUPERSAMPLE),
    );
    if (!texture) {
      throw new Error(`Не удалось создать текстуру частицы "${key}".`);
    }
    const ctx = texture.getContext();
    ctx.save();
    ctx.scale(CRITTER_SUPERSAMPLE, CRITTER_SUPERSAMPLE);
    draw(ctx, width, height);
    ctx.restore();
    texture.refresh();
    this.createdKeys.push(key);
    return key;
  }

  /**
   * Кадр активного боя: двигает и анимирует зверюшек. dtSec уже учитывает
   * hitstop/slow-mo; при паузе/меню/оверлеях update не вызывается.
   */
  update(dtSec: number): void {
    if (this.destroyed) return;
    const dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    if (dt <= 0) return;
    for (const inst of this.critters) {
      if (!inst.alive || inst.reacting) continue;
      const result = stepCritter(inst.state, dt, this.terrain);
      inst.state = result.state;
      if (result.lostSupport) {
        this.dropCritter(inst, 0);
        continue;
      }
      this.applyPose(inst);
    }
  }

  /**
   * Реакция на взрыв (вызывается из resolveBlast): зверюшки в радиусе 1.5×
   * от точки взрыва комично подбрасываются/пугаются и исчезают. Каждая
   * зверюшка реагирует один раз; «+5 монет» — чисто визуальная пасхалка.
   */
  reactToExplosion(x: number, y: number, blastRadius: number): void {
    if (this.destroyed) return;
    if (!Number.isFinite(blastRadius) || blastRadius <= 0) return;
    let coinShown = false;
    for (const inst of this.critters) {
      if (!inst.alive || inst.reacting) continue;
      const reaction = resolveCritterReaction(inst.state, x, y, blastRadius);
      if (!reaction) continue;
      inst.reacting = true;
      if (reaction.kind === 'ghost_scare') {
        this.scareGhost(inst, reaction);
      } else if (reaction.kind === 'flying_flee') {
        this.fleeFlyingCritter(inst, reaction);
      } else {
        this.launchGroundCritter(inst, reaction);
      }
      if (
        !coinShown &&
        this.fxRand() < AMBIENT_CRITTER_RULES.coinChancePerBlast
      ) {
        coinShown = true;
        this.vfx.pickupText(
          inst.state.x,
          inst.state.y - CRITTER_FX.coinOffsetY,
          AMBIENT_CRITTER_RULES.coinText,
          AMBIENT_CRITTER_RULES.coinColor,
        );
      }
    }
  }

  /**
   * Реакция на кратер (вызывается из applyCrater): наземные зверюшки без опоры
   * или на кромке кратера падают вниз с вращением и исчезают, не висят в воздухе.
   */
  onCrater(x: number, y: number, radius: number): void {
    if (this.destroyed) return;
    const safeRadius = Number.isFinite(radius) && radius > 0 ? radius : 0;
    if (safeRadius <= 0) return;
    for (const inst of this.critters) {
      if (!inst.alive || inst.reacting || inst.state.locomotion !== 'ground') continue;
      const groundAfter = this.terrain.surfaceYAt(inst.state.x);
      const lostSupport =
        !Number.isFinite(groundAfter) ||
        groundAfter > AMBIENT_CRITTER_RULES.maxSurfaceY ||
        groundAfter >= this.terrain.acidTopY - AMBIENT_CRITTER_RULES.acidClearancePx ||
        Math.abs(groundAfter - inst.state.groundY) > AMBIENT_CRITTER_RULES.maxStepDeltaPx;
      const nearCrater =
        Math.abs(inst.state.x - x) <= safeRadius + inst.state.width * 0.5 &&
        Math.abs(inst.state.groundY - y) <= safeRadius + 44;
      if (lostSupport || nearCrater) {
        this.dropCritter(inst, inst.state.x - x);
      }
    }
  }

  /** Полное уничтожение: твины, спрайты, частицы, тексты и созданные текстуры. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const inst of this.critters) {
      if (!inst.alive) continue;
      inst.alive = false;
      inst.reacting = false;
      this.scene.tweens.killTweensOf(inst.image);
      inst.image.destroy();
    }
    this.critters.length = 0;
    for (const obj of this.fxObjects) {
      this.scene.tweens.killTweensOf(obj);
      obj.destroy();
    }
    this.fxObjects.clear();
    for (const key of this.createdKeys) {
      if (this.scene.textures.exists(key)) {
        this.scene.textures.remove(key);
      }
    }
    this.createdKeys.length = 0;
    this.textureKeys.clear();
  }

  /** Применяет к спрайту позицию/разворот/лёгкую анимацию по состоянию. */
  private applyPose(inst: CritterInstance): void {
    const state = inst.state;
    const image = inst.image;
    image.setPosition(state.x, state.y + getCritterWalkBobPx(state));
    image.setFlipX(state.dir < 0);
    image.setRotation(getCritterTiltRad(state));
    if (state.locomotion === 'ghost') {
      image.setAlpha(getCritterAlpha(state));
    }
  }

  /** Наземная зверюшка: подброс с вращением, «ПУФ!», частицы и исчезновение. */
  private launchGroundCritter(inst: CritterInstance, reaction: CritterReaction): void {
    const image = inst.image;
    const rand = this.fxRand;
    const strength = reaction.strength;
    const lift =
      lerp(CRITTER_FX.launchLiftMinPx, CRITTER_FX.launchLiftMaxPx, rand()) *
      (0.75 + strength * 0.5);
    const drift =
      lerp(CRITTER_FX.launchDriftMinPx, CRITTER_FX.launchDriftMaxPx, rand()) *
      (0.7 + strength * 0.6);
    const spin =
      lerp(CRITTER_FX.launchSpinMinRad, CRITTER_FX.launchSpinMaxRad, rand()) *
      (0.75 + strength * 0.45);
    const fall = lerp(CRITTER_FX.launchFallMinPx, CRITTER_FX.launchFallMaxPx, rand());
    const fallMs = lerp(CRITTER_FX.launchFallMsMin, CRITTER_FX.launchFallMsMax, rand());
    const dir = reaction.direction;
    const startX = image.x;
    const startY = image.y;
    const startRotation = image.rotation;
    const baseScale = inst.baseScale;

    this.spawnReactionParticles(inst);
    this.spawnPuffCaption(startX, startY - inst.state.height * 0.45, image.depth + 0.6);

    this.scene.tweens.add({
      targets: image,
      x: startX + dir * drift * 0.35,
      y: startY - lift,
      rotation: startRotation + dir * spin * 0.35,
      scaleX: baseScale * 1.06,
      scaleY: baseScale * 1.06,
      duration: CRITTER_FX.launchLiftMs,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (this.destroyed || !inst.alive) return;
        this.scene.tweens.add({
          targets: image,
          x: startX + dir * drift,
          y: startY + fall,
          rotation: startRotation + dir * spin,
          scaleX: baseScale * 0.84,
          scaleY: baseScale * 0.9,
          alpha: 0,
          duration: fallMs,
          ease: 'Cubic.easeIn',
          onComplete: () => this.retireCritter(inst),
        });
      },
    });
  }

  /** Призрак: на секунду краснеет/раздувается и с дымком улетает вверх за экран. */
  private scareGhost(inst: CritterInstance, reaction: CritterReaction): void {
    const image = inst.image;
    const baseScale = inst.baseScale;
    const startX = image.x;
    const startY = image.y;
    const dir = reaction.direction;
    image.setTint(CRITTER_FX.ghostTint);

    this.scene.tweens.add({
      targets: image,
      scaleX: baseScale * CRITTER_FX.ghostScaleUp,
      scaleY: baseScale * CRITTER_FX.ghostScaleUp,
      y: startY - CRITTER_FX.ghostScareLiftPx,
      alpha: CRITTER_FX.ghostAlphaScared,
      duration: CRITTER_FX.ghostScareMs,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.destroyed || !inst.alive) return;
        this.spawnReactionParticles(inst);
        this.scene.tweens.add({
          targets: image,
          x: startX + dir * (50 + reaction.strength * 40),
          y: Math.min(startY - CRITTER_FX.ghostRisePx, -40),
          rotation: dir * 0.25,
          scaleX: baseScale * CRITTER_FX.ghostScaleUp * 0.8,
          scaleY: baseScale * CRITTER_FX.ghostScaleUp * 0.9,
          alpha: 0,
          duration: CRITTER_FX.ghostFleeMs,
          ease: 'Quad.easeIn',
          onComplete: () => this.retireCritter(inst),
        });
      },
    });
  }

  /** Летучая мышь/тукан: испуганный рывок вверх с перьями/дымком и улёт прочь. */
  private fleeFlyingCritter(inst: CritterInstance, reaction: CritterReaction): void {
    const image = inst.image;
    const baseScale = inst.baseScale;
    const startX = image.x;
    const startY = image.y;
    const startRotation = image.rotation;
    const dir = reaction.direction;
    const strength = reaction.strength;
    const spinDir = this.fxRand() < 0.5 ? -1 : 1;
    const spin = spinDir * (CRITTER_FX.fleeSpinMin + strength * (CRITTER_FX.fleeSpinMax - CRITTER_FX.fleeSpinMin));

    this.spawnReactionParticles(inst);
    this.scene.tweens.add({
      targets: image,
      x: startX + dir * (CRITTER_FX.fleeScatterDriftPx + strength * 26),
      y: startY - (CRITTER_FX.fleeScatterLiftPx + strength * 26),
      rotation: startRotation + spin * 0.4,
      scaleX: baseScale * 1.08,
      scaleY: baseScale * 1.08,
      duration: CRITTER_FX.fleeScatterMs,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (this.destroyed || !inst.alive) return;
        this.scene.tweens.add({
          targets: image,
          x: startX + dir * (90 + strength * 70),
          y: Math.min(startY - CRITTER_FX.fleeRisePx, -40),
          rotation: startRotation + spin,
          alpha: 0,
          duration: CRITTER_FX.fleeRiseMs,
          ease: 'Quad.easeIn',
          onComplete: () => this.retireCritter(inst),
        });
      },
    });
  }

  /** Наземная зверюшка без опоры (кратер/землетрясение): падает вниз и исчезает. */
  private dropCritter(inst: CritterInstance, dxFromCrater: number): void {
    if (!inst.alive || inst.reacting) return;
    inst.reacting = true;
    const image = inst.image;
    const dir =
      dxFromCrater === 0 ? (this.fxRand() < 0.5 ? -1 : 1) : dxFromCrater > 0 ? 1 : -1;
    const fallMs = lerp(CRITTER_FX.dropMsMin, CRITTER_FX.dropMsMax, this.fxRand());
    const groundAfter = this.terrain.surfaceYAt(inst.state.x);
    const dropDistance = Math.max(
      CRITTER_FX.dropMinPx,
      Number.isFinite(groundAfter)
        ? groundAfter - inst.state.groundY + 40
        : CRITTER_FX.dropMaxPx,
    );
    this.scene.tweens.add({
      targets: image,
      x: image.x + dir * CRITTER_FX.dropDriftPx,
      y: image.y + dropDistance,
      rotation: image.rotation + dir * CRITTER_FX.dropSpinRad,
      alpha: 0,
      duration: fallMs,
      ease: 'Quad.easeIn',
      onComplete: () => this.retireCritter(inst),
    });
  }

  /** Облачко частиц под вид зверюшки (перья / шестерёнки / дым-пыль). */
  private spawnReactionParticles(inst: CritterInstance): void {
    const profile = CRITTER_REACTION_FX[inst.state.kind];
    const key =
      profile.particle === 'feather'
        ? this.featherKey
        : profile.particle === 'gear'
          ? this.gearKey
          : this.puffKey;
    const cx = inst.state.x;
    const cy = inst.state.y;
    const depth = inst.image.depth + 0.4;
    for (let i = 0; i < CRITTER_FX.particleCount; i += 1) {
      const angle = (i / CRITTER_FX.particleCount) * TAU + this.fxRand() * 0.6;
      const distance = CRITTER_FX.particleSpreadPx * (0.5 + this.fxRand() * 0.6);
      const targetX = cx + Math.cos(angle) * distance * 1.5;
      const targetY =
        cy + Math.sin(angle) * distance * 0.7 - CRITTER_FX.particleRisePx * (0.5 + this.fxRand() * 0.6);
      const tintHex =
        profile.tints[Math.floor(this.fxRand() * profile.tints.length) % profile.tints.length] ??
        '#ffffff';
      const baseScale =
        (CRITTER_FX.particleScaleMin +
          this.fxRand() * (CRITTER_FX.particleScaleMax - CRITTER_FX.particleScaleMin)) /
        CRITTER_SUPERSAMPLE;
      const particle = this.scene.add
        .image(
          cx + (this.fxRand() - 0.5) * 12,
          cy + (this.fxRand() - 0.5) * 12,
          key,
        )
        .setDepth(depth)
        .setScale(baseScale)
        .setAlpha(0.92)
        .setTint(toPhaserColor(tintHex));
      if (profile.particle === 'gear') {
        particle.setRotation(this.fxRand() * TAU);
      }
      const endScale =
        baseScale * (profile.particle === 'puff' ? 1.45 : 0.82);
      const lifeMs = lerp(
        CRITTER_FX.particleLifeMinMs,
        CRITTER_FX.particleLifeMaxMs,
        this.fxRand(),
      );
      this.trackFx(particle);
      this.scene.tweens.add({
        targets: particle,
        x: targetX,
        y: targetY,
        rotation:
          particle.rotation +
          (this.fxRand() - 0.5) * (profile.particle === 'gear' ? 5 : 2.2),
        scaleX: endScale,
        scaleY: endScale,
        alpha: 0,
        duration: lifeMs,
        ease: 'Quad.easeOut',
        onComplete: () => this.destroyFxObject(particle),
      });
    }
  }

  /** Короткая мультяшная надпись «ПУФ!» с всплытием и растворением. */
  private spawnPuffCaption(x: number, y: number, depth: number): void {
    const caption = this.scene.add
      .text(
        x,
        y,
        CRITTER_FX.puffCaption,
        textStyle(CRITTER_FX.puffCaptionFontSize, CRITTER_FX.puffCaptionColor, {
          stroke: CRITTER_FX.puffCaptionStroke,
          strokeThickness: CRITTER_FX.puffCaptionStrokeWidth,
        }),
      )
      .setOrigin(0.5, 0.5)
      .setDepth(depth)
      .setAngle((this.fxRand() - 0.5) * 14);
    this.trackFx(caption);
    this.scene.tweens.add({
      targets: caption,
      y: y - CRITTER_FX.puffCaptionRisePx,
      scaleX: 1.12,
      scaleY: 1.12,
      alpha: 0,
      duration: CRITTER_FX.puffCaptionLifeMs,
      ease: 'Quad.easeOut',
      onComplete: () => this.destroyFxObject(caption),
    });
  }

  private trackFx(obj: CritterFxObject): void {
    this.fxObjects.add(obj);
  }

  private destroyFxObject(obj: CritterFxObject): void {
    if (this.destroyed) return;
    if (!this.fxObjects.delete(obj)) return;
    obj.destroy();
  }

  private retireCritter(inst: CritterInstance): void {
    if (!inst.alive) return;
    inst.alive = false;
    inst.reacting = false;
    inst.image.destroy();
  }
}

// ============================================================================
// Процедурная графика зверюшек (логические координаты width×height, вид справа)
// ============================================================================

function drawCritterArt(
  kind: CritterKind,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  switch (kind) {
    case 'camel':
      drawCamel(ctx, w, h);
      break;
    case 'sheep':
      drawSheep(ctx, w, h);
      break;
    case 'ghost':
      drawGhost(ctx, w, h);
      break;
    case 'bat':
      drawBat(ctx, w, h);
      break;
    case 'robot_scout':
      drawRobotScout(ctx, w, h);
      break;
    case 'penguin':
      drawPenguin(ctx, w, h);
      break;
    case 'spider':
      drawSpider(ctx, w, h);
      break;
    case 'frog':
      drawFrog(ctx, w, h);
      break;
    case 'salamander':
      drawSalamander(ctx, w, h);
      break;
    case 'ember':
      drawEmber(ctx, w, h);
      break;
    case 'monkey':
      drawMonkey(ctx, w, h);
      break;
    case 'beetle':
      drawBeetle(ctx, w, h);
      break;
    case 'toucan':
      drawToucan(ctx, w, h);
      break;
    case 'lunar_rover':
      drawLunarRover(ctx, w, h);
      break;
    case 'alien_slug':
      drawAlienSlug(ctx, w, h);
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

function fillCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  fill: string,
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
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

// --- Дикий Каньон: верблюд и барашек ---

function drawCamel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const tan = '#d9a05b';
  const light = '#f0c98a';
  const dark = '#8a5a2e';
  const ink = '#3a2416';
  fillEllipse(ctx, w * 0.5, h * 0.95, w * 0.36, h * 0.06, cssRgba(ink, 0.32));
  for (const lx of [0.27, 0.37, 0.59, 0.69]) {
    fillRoundRect(ctx, w * lx, h * 0.56, w * 0.07, h * 0.38, w * 0.03, dark);
    fillRoundRect(ctx, w * lx, h * 0.88, w * 0.085, h * 0.07, w * 0.02, ink);
  }
  fillEllipse(ctx, w * 0.42, h * 0.34, w * 0.14, h * 0.2, tan);
  fillEllipse(ctx, w * 0.58, h * 0.34, w * 0.13, h * 0.19, tan);
  fillEllipse(ctx, w * 0.4, h * 0.31, w * 0.08, h * 0.11, light);
  fillEllipse(ctx, w * 0.57, h * 0.31, w * 0.07, h * 0.1, light);
  fillRoundRect(ctx, w * 0.2, h * 0.38, w * 0.6, h * 0.3, w * 0.15, tan);
  fillPoly(
    ctx,
    [
      [w * 0.66, h * 0.52],
      [w * 0.77, h * 0.15],
      [w * 0.9, h * 0.19],
      [w * 0.8, h * 0.58],
    ],
    tan,
  );
  fillEllipse(ctx, w * 0.85, h * 0.17, w * 0.13, h * 0.09, light);
  fillEllipse(ctx, w * 0.87, h * 0.16, w * 0.1, h * 0.065, tan);
  fillEllipse(ctx, w * 0.76, h * 0.1, w * 0.03, h * 0.06, dark, -0.4);
  fillCircle(ctx, w * 0.89, h * 0.145, w * 0.022, ink);
  fillCircle(ctx, w * 0.955, h * 0.175, w * 0.02, ink);
  strokeLine(ctx, w * 0.2, h * 0.48, w * 0.14, h * 0.62, dark, 1.6);
}

function drawSheep(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const wool = '#f4efe2';
  const woolShade = '#d8d1bf';
  const face = '#3a3340';
  const faceLight = '#6b6478';
  const ink = '#1f1a26';
  fillEllipse(ctx, w * 0.48, h * 0.95, w * 0.34, h * 0.06, cssRgba(ink, 0.3));
  for (const lx of [0.3, 0.4, 0.55, 0.65]) {
    fillRoundRect(ctx, w * lx, h * 0.66, w * 0.07, h * 0.29, w * 0.03, face);
    fillRoundRect(ctx, w * lx, h * 0.89, w * 0.08, h * 0.06, w * 0.02, ink);
  }
  fillEllipse(ctx, w * 0.48, h * 0.48, w * 0.26, h * 0.22, wool);
  fillEllipse(ctx, w * 0.32, h * 0.43, w * 0.12, h * 0.15, wool);
  fillEllipse(ctx, w * 0.48, h * 0.36, w * 0.13, h * 0.14, wool);
  fillEllipse(ctx, w * 0.64, h * 0.43, w * 0.12, h * 0.15, wool);
  fillEllipse(ctx, w * 0.4, h * 0.57, w * 0.12, h * 0.13, wool);
  fillEllipse(ctx, w * 0.58, h * 0.57, w * 0.12, h * 0.13, wool);
  fillEllipse(ctx, w * 0.46, h * 0.62, w * 0.18, h * 0.07, cssRgba(woolShade, 0.85));
  fillEllipse(ctx, w * 0.81, h * 0.36, w * 0.12, w * 0.13, face);
  fillEllipse(ctx, w * 0.77, h * 0.23, w * 0.09, h * 0.085, wool);
  fillEllipse(ctx, w * 0.69, h * 0.34, w * 0.055, h * 0.04, face, -0.4);
  fillEllipse(ctx, w * 0.88, h * 0.41, w * 0.055, h * 0.04, faceLight);
  fillCircle(ctx, w * 0.85, h * 0.33, w * 0.028, '#ffffff');
  fillCircle(ctx, w * 0.855, h * 0.335, w * 0.016, ink);
  fillCircle(ctx, w * 0.9, h * 0.4, w * 0.018, ink);
}

// --- Проклятое Кладбище: призрак и летучая мышь ---

function drawGhost(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(w * 0.2, h * 0.44);
  ctx.quadraticCurveTo(w * 0.2, h * 0.08, w * 0.5, h * 0.08);
  ctx.quadraticCurveTo(w * 0.8, h * 0.08, w * 0.8, h * 0.44);
  ctx.lineTo(w * 0.8, h * 0.8);
  ctx.quadraticCurveTo(w * 0.73, h * 0.95, w * 0.64, h * 0.81);
  ctx.quadraticCurveTo(w * 0.56, h * 0.67, w * 0.47, h * 0.83);
  ctx.quadraticCurveTo(w * 0.38, h * 0.95, w * 0.29, h * 0.81);
  ctx.quadraticCurveTo(w * 0.24, h * 0.73, w * 0.2, h * 0.8);
  ctx.closePath();
  ctx.fillStyle = '#e6f2ff';
  ctx.fill();
  fillEllipse(ctx, w * 0.42, h * 0.34, w * 0.14, h * 0.2, cssRgba('#b7d8ff', 0.55), -0.3);
  fillEllipse(ctx, w * 0.38, h * 0.42, w * 0.075, h * 0.115, '#1e3a5f');
  fillEllipse(ctx, w * 0.62, h * 0.42, w * 0.075, h * 0.115, '#1e3a5f');
  fillCircle(ctx, w * 0.4, h * 0.385, w * 0.026, '#ffffff');
  fillCircle(ctx, w * 0.64, h * 0.385, w * 0.026, '#ffffff');
  fillEllipse(ctx, w * 0.5, h * 0.58, w * 0.085, h * 0.07, '#1e3a5f');
  fillEllipse(ctx, w * 0.5, h * 0.6, w * 0.05, h * 0.035, '#5b8fc7');
  fillEllipse(ctx, w * 0.27, h * 0.62, w * 0.045, h * 0.03, cssRgba('#93c5fd', 0.7));
  fillEllipse(ctx, w * 0.73, h * 0.62, w * 0.045, h * 0.03, cssRgba('#93c5fd', 0.7));
}

function drawBat(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const wing = '#5b21b6';
  const wingLight = '#7c3aed';
  const body = '#33165f';
  // Левое крыло.
  fillPoly(
    ctx,
    [
      [w * 0.46, h * 0.44],
      [w * 0.04, h * 0.18],
      [w * 0.1, h * 0.5],
      [w * 0.17, h * 0.38],
      [w * 0.23, h * 0.64],
      [w * 0.3, h * 0.46],
      [w * 0.37, h * 0.68],
    ],
    wing,
  );
  // Правое крыло.
  fillPoly(
    ctx,
    [
      [w * 0.54, h * 0.44],
      [w * 0.96, h * 0.18],
      [w * 0.9, h * 0.5],
      [w * 0.83, h * 0.38],
      [w * 0.77, h * 0.64],
      [w * 0.7, h * 0.46],
      [w * 0.63, h * 0.68],
    ],
    wing,
  );
  strokeLine(ctx, w * 0.44, h * 0.46, w * 0.1, h * 0.24, cssRgba(wingLight, 0.8), 1.4);
  strokeLine(ctx, w * 0.56, h * 0.46, w * 0.9, h * 0.24, cssRgba(wingLight, 0.8), 1.4);
  fillPoly(ctx, [[w * 0.4, h * 0.34], [w * 0.44, h * 0.06], [w * 0.52, h * 0.3]], body);
  fillPoly(ctx, [[w * 0.6, h * 0.34], [w * 0.56, h * 0.06], [w * 0.48, h * 0.3]], body);
  fillEllipse(ctx, w * 0.5, h * 0.52, w * 0.13, h * 0.28, body);
  fillCircle(ctx, w * 0.43, h * 0.47, w * 0.032, '#fde047');
  fillCircle(ctx, w * 0.57, h * 0.47, w * 0.032, '#fde047');
  fillCircle(ctx, w * 0.43, h * 0.475, w * 0.015, '#1f1a26');
  fillCircle(ctx, w * 0.57, h * 0.475, w * 0.015, '#1f1a26');
  fillPoly(ctx, [[w * 0.46, h * 0.62], [w * 0.48, h * 0.74], [w * 0.5, h * 0.62]], '#ffffff');
  fillPoly(ctx, [[w * 0.5, h * 0.62], [w * 0.52, h * 0.74], [w * 0.54, h * 0.62]], '#ffffff');
}

// --- Тактический Полигон: робот-разведчик ---

function drawRobotScout(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const steel = '#cbd5e1';
  const steelDark = '#64748b';
  const ink = '#1e293b';
  fillEllipse(ctx, w * 0.5, h * 0.94, w * 0.32, h * 0.05, cssRgba(ink, 0.3));
  for (const wx of [0.27, 0.73]) {
    fillCircle(ctx, w * wx, h * 0.83, w * 0.13, ink);
    fillCircle(ctx, w * wx, h * 0.83, w * 0.065, steelDark);
  }
  fillRoundRect(ctx, w * 0.14, h * 0.26, w * 0.72, h * 0.5, w * 0.12, steel);
  fillRoundRect(ctx, w * 0.18, h * 0.55, w * 0.64, h * 0.17, w * 0.06, steelDark);
  // Предупреждающие полосы на корпусе.
  for (let i = 0; i < 4; i += 1) {
    const sx = w * (0.22 + i * 0.16);
    fillPoly(
      ctx,
      [
        [sx, h * 0.7],
        [sx + w * 0.07, h * 0.7],
        [sx + w * 0.11, h * 0.55],
        [sx + w * 0.04, h * 0.55],
      ],
      i % 2 === 0 ? '#facc15' : ink,
    );
  }
  fillRoundRect(ctx, w * 0.28, h * 0.3, w * 0.44, h * 0.18, w * 0.08, ink);
  fillCircle(ctx, w * 0.58, h * 0.39, w * 0.055, '#38bdf8');
  fillCircle(ctx, w * 0.6, h * 0.375, w * 0.02, '#e0f2fe');
  strokeLine(ctx, w * 0.62, h * 0.27, w * 0.7, h * 0.08, steelDark, 2);
  fillCircle(ctx, w * 0.71, h * 0.07, w * 0.045, '#ef4444');
  fillRoundRect(ctx, w * 0.12, h * 0.44, w * 0.07, h * 0.16, w * 0.03, steelDark);
  fillRoundRect(ctx, w * 0.81, h * 0.44, w * 0.07, h * 0.16, w * 0.03, steelDark);
}

// --- Ледяная Арктика: пингвин ---

function drawPenguin(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const black = '#1e293b';
  const blackLight = '#334155';
  const white = '#f8fafc';
  const orange = '#fb923c';
  fillEllipse(ctx, w * 0.5, h * 0.96, w * 0.3, h * 0.045, cssRgba(black, 0.3));
  fillEllipse(ctx, w * 0.35, h * 0.93, w * 0.13, h * 0.055, orange);
  fillEllipse(ctx, w * 0.65, h * 0.93, w * 0.13, h * 0.055, orange);
  fillEllipse(ctx, w * 0.5, h * 0.52, w * 0.34, h * 0.44, black);
  fillEllipse(ctx, w * 0.17, h * 0.52, w * 0.09, h * 0.26, blackLight, 0.28);
  fillEllipse(ctx, w * 0.83, h * 0.52, w * 0.09, h * 0.26, blackLight, -0.28);
  fillEllipse(ctx, w * 0.5, h * 0.6, w * 0.23, h * 0.33, white);
  fillEllipse(ctx, w * 0.4, h * 0.35, w * 0.09, h * 0.09, white);
  fillEllipse(ctx, w * 0.6, h * 0.35, w * 0.09, h * 0.09, white);
  fillCircle(ctx, w * 0.42, h * 0.35, w * 0.03, black);
  fillCircle(ctx, w * 0.58, h * 0.35, w * 0.03, black);
  fillPoly(
    ctx,
    [
      [w * 0.5, h * 0.4],
      [w * 0.68, h * 0.46],
      [w * 0.5, h * 0.51],
    ],
    orange,
  );
  fillEllipse(ctx, w * 0.5, h * 0.73, w * 0.12, h * 0.06, cssRgba('#cbd5e1', 0.7));
}

// --- Кислотные Болота: паучок и лягушка ---

function drawSpider(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const body = '#3b2457';
  const bodyDark = '#241535';
  const lime = '#a3e635';
  const leg = '#2a1b3d';
  const legTargets: readonly (readonly [number, number])[] = [
    [0.06, 0.16],
    [0.02, 0.44],
    [0.08, 0.76],
    [0.24, 0.94],
    [0.94, 0.16],
    [0.98, 0.44],
    [0.92, 0.76],
    [0.76, 0.94],
  ];
  for (const [tx, ty] of legTargets) {
    const kneeX = w * (0.5 + (tx - 0.5) * 0.55);
    const kneeY = h * (ty < 0.5 ? 0.1 : 0.88);
    ctx.strokeStyle = leg;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.55);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(w * tx, h * ty);
    ctx.stroke();
  }
  fillEllipse(ctx, w * 0.38, h * 0.55, w * 0.22, h * 0.27, body);
  fillEllipse(ctx, w * 0.34, h * 0.52, w * 0.1, h * 0.13, bodyDark);
  fillEllipse(ctx, w * 0.36, h * 0.5, w * 0.06, h * 0.1, lime);
  fillEllipse(ctx, w * 0.7, h * 0.58, w * 0.14, h * 0.19, bodyDark);
  fillCircle(ctx, w * 0.68, h * 0.46, w * 0.045, '#f87171');
  fillCircle(ctx, w * 0.8, h * 0.5, w * 0.04, '#f87171');
  fillCircle(ctx, w * 0.69, h * 0.455, w * 0.017, '#ffffff');
  fillCircle(ctx, w * 0.81, h * 0.495, w * 0.015, '#ffffff');
}

function drawFrog(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const green = '#4ade80';
  const greenDark = '#16a34a';
  const belly = '#bbf7d0';
  const ink = '#14532d';
  fillEllipse(ctx, w * 0.5, h * 0.95, w * 0.34, h * 0.06, cssRgba(ink, 0.3));
  fillEllipse(ctx, w * 0.22, h * 0.8, w * 0.14, h * 0.11, greenDark, 0.3);
  fillEllipse(ctx, w * 0.78, h * 0.8, w * 0.14, h * 0.11, greenDark, -0.3);
  fillEllipse(ctx, w * 0.5, h * 0.62, w * 0.38, h * 0.3, green);
  fillEllipse(ctx, w * 0.5, h * 0.72, w * 0.28, h * 0.16, belly);
  fillEllipse(ctx, w * 0.32, h * 0.34, w * 0.15, h * 0.15, green);
  fillEllipse(ctx, w * 0.68, h * 0.34, w * 0.15, h * 0.15, green);
  fillCircle(ctx, w * 0.32, h * 0.32, w * 0.085, '#ffffff');
  fillCircle(ctx, w * 0.68, h * 0.32, w * 0.085, '#ffffff');
  fillCircle(ctx, w * 0.34, h * 0.33, w * 0.04, ink);
  fillCircle(ctx, w * 0.66, h * 0.33, w * 0.04, ink);
  fillEllipse(ctx, w * 0.42, h * 0.52, w * 0.05, h * 0.035, cssRgba(greenDark, 0.7));
  fillEllipse(ctx, w * 0.62, h * 0.5, w * 0.045, h * 0.03, cssRgba(greenDark, 0.7));
  strokeLine(ctx, w * 0.38, h * 0.56, w * 0.62, h * 0.56, ink, 1.6);
}

// --- Вулканическая Кальдера: саламандра и уголёк ---

function drawSalamander(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const orange = '#fb923c';
  const light = '#fdba74';
  const dark = '#9a3412';
  const yellow = '#fde047';
  fillEllipse(ctx, w * 0.52, h * 0.92, w * 0.34, h * 0.06, cssRgba('#120c0e', 0.35));
  // Хвост.
  ctx.strokeStyle = orange;
  ctx.lineWidth = h * 0.18;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.3, h * 0.6);
  ctx.quadraticCurveTo(w * 0.14, h * 0.56, w * 0.06, h * 0.36);
  ctx.stroke();
  // Лапки.
  for (const lx of [0.34, 0.58]) {
    fillEllipse(ctx, w * lx, h * 0.82, w * 0.06, h * 0.12, dark);
    fillEllipse(ctx, w * lx + w * 0.07, h * 0.84, w * 0.05, h * 0.1, dark);
  }
  fillEllipse(ctx, w * 0.52, h * 0.58, w * 0.3, h * 0.25, orange);
  fillEllipse(ctx, w * 0.52, h * 0.66, w * 0.24, h * 0.12, light);
  fillEllipse(ctx, w * 0.8, h * 0.5, w * 0.16, h * 0.25, orange);
  fillEllipse(ctx, w * 0.74, h * 0.44, w * 0.1, h * 0.09, light);
  fillCircle(ctx, w * 0.84, h * 0.4, w * 0.035, '#1f130c');
  fillCircle(ctx, w * 0.85, h * 0.39, w * 0.013, '#ffffff');
  fillEllipse(ctx, w * 0.42, h * 0.5, w * 0.07, h * 0.055, yellow);
  fillEllipse(ctx, w * 0.58, h * 0.52, w * 0.06, h * 0.05, yellow);
  fillEllipse(ctx, w * 0.72, h * 0.55, w * 0.045, h * 0.04, yellow);
  strokeLine(ctx, w * 0.2, h * 0.6, w * 0.34, h * 0.6, cssRgba(dark, 0.5), 1.4);
}

function drawEmber(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const coal = '#2b2320';
  const coalLight = '#4a3b35';
  const fire = '#ff7a2e';
  const spark = '#ffd166';
  fillEllipse(ctx, w * 0.5, h * 0.95, w * 0.34, h * 0.05, cssRgba('#120c0e', 0.35));
  // Язычок пламени сверху.
  fillPoly(
    ctx,
    [
      [w * 0.5, h * 0.02],
      [w * 0.7, h * 0.3],
      [w * 0.6, h * 0.46],
      [w * 0.5, h * 0.4],
      [w * 0.4, h * 0.46],
      [w * 0.32, h * 0.28],
    ],
    fire,
  );
  fillPoly(
    ctx,
    [
      [w * 0.5, h * 0.14],
      [w * 0.6, h * 0.36],
      [w * 0.5, h * 0.44],
      [w * 0.42, h * 0.34],
    ],
    spark,
  );
  fillPoly(
    ctx,
    [
      [w * 0.14, h * 0.92],
      [w * 0.2, h * 0.56],
      [w * 0.42, h * 0.42],
      [w * 0.68, h * 0.46],
      [w * 0.86, h * 0.68],
      [w * 0.84, h * 0.94],
    ],
    coal,
  );
  fillPoly(
    ctx,
    [
      [w * 0.24, h * 0.62],
      [w * 0.4, h * 0.46],
      [w * 0.52, h * 0.56],
      [w * 0.36, h * 0.72],
    ],
    coalLight,
  );
  // Тлеющие трещинки и глаза.
  strokeLine(ctx, w * 0.3, h * 0.76, w * 0.42, h * 0.7, fire, 1.8);
  strokeLine(ctx, w * 0.42, h * 0.7, w * 0.5, h * 0.82, fire, 1.8);
  strokeLine(ctx, w * 0.62, h * 0.76, w * 0.76, h * 0.84, fire, 1.8);
  fillCircle(ctx, w * 0.46, h * 0.62, w * 0.065, spark);
  fillCircle(ctx, w * 0.64, h * 0.64, w * 0.065, spark);
  fillCircle(ctx, w * 0.47, h * 0.63, w * 0.028, '#2b2320');
  fillCircle(ctx, w * 0.65, h * 0.65, w * 0.028, '#2b2320');
}

// --- Забытые Джунгли: обезьянка, жук и тукан ---

function drawMonkey(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const brown = '#8b5a2b';
  const brownDark = '#5c3a1a';
  const tan = '#d9a066';
  const ink = '#3a2416';
  fillEllipse(ctx, w * 0.52, h * 0.96, w * 0.3, h * 0.05, cssRgba(ink, 0.3));
  // Хвост.
  ctx.strokeStyle = brown;
  ctx.lineWidth = w * 0.09;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.3, h * 0.64);
  ctx.quadraticCurveTo(w * 0.08, h * 0.58, w * 0.08, h * 0.28);
  ctx.stroke();
  // Ноги и руки.
  fillEllipse(ctx, w * 0.42, h * 0.86, w * 0.12, h * 0.11, brownDark);
  fillEllipse(ctx, w * 0.64, h * 0.86, w * 0.12, h * 0.11, brownDark);
  fillEllipse(ctx, w * 0.34, h * 0.68, w * 0.09, h * 0.15, brown, 0.4);
  fillEllipse(ctx, w * 0.72, h * 0.68, w * 0.09, h * 0.15, brown, -0.4);
  fillEllipse(ctx, w * 0.53, h * 0.63, w * 0.23, h * 0.25, brown);
  fillEllipse(ctx, w * 0.53, h * 0.67, w * 0.14, h * 0.16, tan);
  // Голова с ушами и мордочкой.
  fillCircle(ctx, w * 0.38, h * 0.36, w * 0.1, brown);
  fillCircle(ctx, w * 0.82, h * 0.36, w * 0.1, brown);
  fillCircle(ctx, w * 0.39, h * 0.36, w * 0.055, tan);
  fillCircle(ctx, w * 0.81, h * 0.36, w * 0.055, tan);
  fillCircle(ctx, w * 0.6, h * 0.34, w * 0.2, brown);
  fillEllipse(ctx, w * 0.52, h * 0.36, w * 0.09, h * 0.11, tan);
  fillEllipse(ctx, w * 0.68, h * 0.36, w * 0.09, h * 0.11, tan);
  fillEllipse(ctx, w * 0.6, h * 0.46, w * 0.12, h * 0.095, tan);
  fillCircle(ctx, w * 0.53, h * 0.35, w * 0.03, ink);
  fillCircle(ctx, w * 0.67, h * 0.35, w * 0.03, ink);
  fillCircle(ctx, w * 0.6, h * 0.44, w * 0.02, ink);
  strokeLine(ctx, w * 0.53, h * 0.5, w * 0.67, h * 0.5, brownDark, 1.4);
}

function drawBeetle(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const shell = '#1f9d8b';
  const shellDark = '#0f766e';
  const shellLight = '#5eead4';
  const ink = '#0b1220';
  fillEllipse(ctx, w * 0.5, h * 0.94, w * 0.32, h * 0.05, cssRgba(ink, 0.3));
  for (const lx of [0.3, 0.48, 0.66]) {
    strokeLine(ctx, w * lx, h * 0.66, w * (lx - 0.06), h * 0.92, ink, 1.6);
    strokeLine(ctx, w * lx + w * 0.06, h * 0.6, w * (lx + 0.1), h * 0.86, ink, 1.4);
  }
  fillEllipse(ctx, w * 0.48, h * 0.56, w * 0.34, h * 0.28, shellDark);
  fillEllipse(ctx, w * 0.47, h * 0.52, w * 0.31, h * 0.25, shell);
  fillEllipse(ctx, w * 0.42, h * 0.42, w * 0.17, h * 0.08, shellLight, -0.3);
  strokeLine(ctx, w * 0.46, h * 0.3, w * 0.48, h * 0.78, cssRgba(shellDark, 0.85), 1.6);
  fillEllipse(ctx, w * 0.82, h * 0.62, w * 0.13, h * 0.19, ink);
  fillCircle(ctx, w * 0.86, h * 0.56, w * 0.03, '#ffffff');
  strokeLine(ctx, w * 0.78, h * 0.48, w * 0.9, h * 0.16, ink, 2.2);
  strokeLine(ctx, w * 0.8, h * 0.5, w * 0.98, h * 0.3, ink, 1.6);
}

function drawToucan(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const black = '#111827';
  const wing = '#1f2937';
  const white = '#f8fafc';
  const blue = '#38bdf8';
  const orange = '#fb923c';
  const yellow = '#facc15';
  // Хвост.
  fillPoly(
    ctx,
    [
      [w * 0.26, h * 0.62],
      [w * 0.04, h * 0.92],
      [w * 0.2, h * 0.86],
      [w * 0.32, h * 0.72],
    ],
    black,
  );
  fillEllipse(ctx, w * 0.48, h * 0.56, w * 0.24, h * 0.32, black);
  fillEllipse(ctx, w * 0.58, h * 0.66, w * 0.12, h * 0.17, white);
  fillEllipse(ctx, w * 0.42, h * 0.58, w * 0.14, h * 0.22, wing, 0.25);
  strokeLine(ctx, w * 0.35, h * 0.46, w * 0.5, h * 0.72, cssRgba(blue, 0.75), 1.6);
  // Голова.
  fillCircle(ctx, w * 0.68, h * 0.36, w * 0.19, black);
  fillCircle(ctx, w * 0.7, h * 0.35, w * 0.08, '#ffffff');
  fillCircle(ctx, w * 0.7, h * 0.35, w * 0.055, blue);
  fillCircle(ctx, w * 0.71, h * 0.35, w * 0.032, black);
  // Большой клюв.
  fillPoly(
    ctx,
    [
      [w * 0.78, h * 0.25],
      [w * 0.99, h * 0.36],
      [w * 0.86, h * 0.42],
      [w * 0.78, h * 0.38],
    ],
    orange,
  );
  fillPoly(
    ctx,
    [
      [w * 0.8, h * 0.25],
      [w * 0.97, h * 0.34],
      [w * 0.86, h * 0.34],
    ],
    yellow,
  );
  fillPoly(
    ctx,
    [
      [w * 0.79, h * 0.38],
      [w * 0.9, h * 0.43],
      [w * 0.8, h * 0.46],
    ],
    '#f97316',
  );
  strokeLine(ctx, w * 0.28, h * 0.6, w * 0.12, h * 0.86, cssRgba(blue, 0.5), 1.4);
}

// --- Лунная База: луноход и инопланетный слизень ---

function drawLunarRover(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const silver = '#cbd5e1';
  const silverDark = '#64748b';
  const ink = '#1e293b';
  const blue = '#3b82f6';
  fillEllipse(ctx, w * 0.5, h * 0.94, w * 0.36, h * 0.055, cssRgba(ink, 0.4));
  for (const wx of [0.2, 0.44, 0.68]) {
    fillCircle(ctx, w * wx, h * 0.82, h * 0.17, ink);
    fillCircle(ctx, w * wx, h * 0.82, h * 0.075, silverDark);
  }
  fillRoundRect(ctx, w * 0.14, h * 0.34, w * 0.68, h * 0.36, h * 0.1, silver);
  fillRoundRect(ctx, w * 0.14, h * 0.56, w * 0.68, h * 0.14, h * 0.05, silverDark);
  fillPoly(
    ctx,
    [
      [w * 0.12, h * 0.38],
      [w * 0.38, h * 0.12],
      [w * 0.58, h * 0.12],
      [w * 0.34, h * 0.38],
    ],
    blue,
  );
  strokeLine(ctx, w * 0.24, h * 0.32, w * 0.46, h * 0.32, '#bfdbfe', 1);
  strokeLine(ctx, w * 0.3, h * 0.22, w * 0.5, h * 0.22, '#bfdbfe', 1);
  fillRoundRect(ctx, w * 0.56, h * 0.38, w * 0.18, h * 0.14, h * 0.04, '#eab308');
  fillCircle(ctx, w * 0.72, h * 0.46, h * 0.055, '#38bdf8');
  strokeLine(ctx, w * 0.7, h * 0.34, w * 0.8, h * 0.1, silverDark, 2);
  fillCircle(ctx, w * 0.81, h * 0.08, w * 0.045, '#ef4444');
  fillCircle(ctx, w * 0.8, h * 0.065, w * 0.015, '#fecaca');
}

function drawAlienSlug(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const violet = '#a78bfa';
  const violetDark = '#7c3aed';
  const light = '#ddd6fe';
  const lime = '#a3e635';
  const ink = '#1e1b4b';
  fillEllipse(ctx, w * 0.5, h * 0.95, w * 0.38, h * 0.055, cssRgba(ink, 0.35));
  // Слизистое тело с хвостом.
  fillEllipse(ctx, w * 0.52, h * 0.66, w * 0.38, h * 0.24, violet);
  fillEllipse(ctx, w * 0.24, h * 0.72, w * 0.16, h * 0.14, violetDark, 0.2);
  fillEllipse(ctx, w * 0.54, h * 0.78, w * 0.28, h * 0.12, light);
  fillEllipse(ctx, w * 0.38, h * 0.58, w * 0.07, h * 0.09, violetDark);
  fillEllipse(ctx, w * 0.66, h * 0.55, w * 0.06, h * 0.08, violetDark);
  fillEllipse(ctx, w * 0.56, h * 0.62, w * 0.04, h * 0.05, light);
  // Глазные стебельки.
  strokeLine(ctx, w * 0.44, h * 0.54, w * 0.36, h * 0.2, violetDark, 2.4);
  strokeLine(ctx, w * 0.58, h * 0.54, w * 0.64, h * 0.17, violetDark, 2.4);
  fillCircle(ctx, w * 0.35, h * 0.18, w * 0.1, '#f0fdf4');
  fillCircle(ctx, w * 0.65, h * 0.15, w * 0.1, '#f0fdf4');
  fillCircle(ctx, w * 0.37, h * 0.19, w * 0.05, lime);
  fillCircle(ctx, w * 0.67, h * 0.16, w * 0.05, lime);
  fillCircle(ctx, w * 0.37, h * 0.19, w * 0.022, ink);
  fillCircle(ctx, w * 0.67, h * 0.16, w * 0.022, ink);
  // Капелька слизи.
  fillEllipse(ctx, w * 0.84, h * 0.88, w * 0.07, h * 0.06, cssRgba(lime, 0.8));
}

// ============================================================================
// Процедурные частицы (белые, тонируются через setTint)
// ============================================================================

function drawPuffParticle(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const gradient = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.08, w * 0.5, h * 0.5, w * 0.5);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  gradient.addColorStop(0.55, 'rgba(255, 255, 255, 0.7)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.5, w * 0.5, 0, TAU);
  ctx.fill();
}

function drawFeatherParticle(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillEllipse(ctx, w * 0.5, h * 0.5, w * 0.42, h * 0.3, '#ffffff', -0.35);
  strokeLine(ctx, w * 0.14, h * 0.74, w * 0.86, h * 0.26, 'rgba(0, 0, 0, 0.25)', 1.1);
}

function drawGearParticle(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * TAU;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillRect(-w * 0.09, -h * 0.48, w * 0.18, h * 0.2);
    ctx.restore();
  }
  fillCircle(ctx, cx, cy, w * 0.33, '#ffffff');
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  fillCircle(ctx, cx, cy, w * 0.13, '#000000');
  ctx.restore();
}
