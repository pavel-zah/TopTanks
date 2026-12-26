import Phaser from 'phaser';
import { onLocaleChange, setLocale, tr } from '../i18n.ts';
import {
  AI,
  AI_BEHAVIOR,
  AIM,
  BACKDROP_BLEED,
  BARREL,
  BOT_FX,
  CAMERA_CONTROL,
  CAMERA_ZOOM_IMPULSE,
  CAMERA_VIEW,
  CHAIN_REACTION,
  COLORS,
  CRATE,
  CRATE_FX,
  CRATE_TEXT_COLORS,
  GAME,
  GHOST_AIM,
  HIT_FLASH,
  HP_LAG,
  KNOCKBACK,
  MENU_UI,
  MOVEMENT,
  OVERLAY_UI,
  PAUSE_UI,
  PROJECTILE,
  SETTINGS,
  SETTINGS_UI,
  SLOW_MOTION,
  TANK,
  TERRAIN,
  TURN,
  TURN_TIMER_HUD,
  VIRTUAL_STICK,
  WEAPON_FX,
  WEAPON_MECHANICS,
  WORLD_WIDTH,
} from './constants';
import { WEAPONS, getWeaponConfig } from './configs/weapons';
import {
  computeAimPreviewFraction,
  type BattleLoadout,
  type LoadoutWeapon,
} from './battleLoadout';
import { BOT_PROFILES, getBotProfile } from './configs/bots';
import { LEVELS } from './configs/levels';
import { getBiomeById, getBiomeForLevel } from './biomesConfig';
import type { BiomeConfig } from './biomesConfig';
import { generatePvpTerrain } from './TerrainGenerator';
import {
  PVP_COLORS,
  PVP_TUNING,
  clonePvpConfig,
  getPvpSeriesWinner,
  getPvpWinsNeeded,
  hasAnyPvpCrateDrop,
  isPvpSeriesComplete,
  resolvePvpMaxHp,
} from './pvpConfig';
import type { PvpMatchConfig } from './pvpConfig';
import type { BotProfile, LevelConfig, MechanicFlag, WeaponConfig } from './configs/types';
import {
  generateWind,
  reflectVelocity,
  stepProjectile,
  windAcceleration,
} from './core/ballistics';
import type { ProjectileMotion } from './core/ballistics';
import {
  applyFreezeTurns,
  clampStrikeTargetX,
  computeBombDropXs,
  computeFireZoneDamage,
  computeFireZoneRadius,
  computeMineTriggerRadius,
  computePiercePoint,
  computeQuakeCollapse,
  computeSalvoVelocities,
  getBehaviorCraterMultiplier,
  getFireZoneFlameXs,
  getFreezeFuelMultiplier,
  getStrikePointCount,
  getWeaponLaunchVelocity,
  isHomingActive,
  isMineTriggered,
  isVerticalStrikeBehavior,
  predictImpact,
  resolveVerticalStrikeY,
  shouldSettleMine,
  stepHoming,
  tickFireZone,
  tickFreezeTurns,
  withCraterMultiplier,
} from './core/weaponMechanics';
import type { VerticalStrikeKind } from './core/weaponMechanics';
import {
  chooseBotWeapon,
  createAimCorrectionState,
  getAiPhase,
  getEffectiveMissStreak,
  getPhaseDamageMultiplier,
  getPhaseProfile,
  planBotMove,
  planBotShot,
  updateAimCorrection,
} from './core/bot';
import type { AimCorrectionState } from './core/bot';
import {
  classifyExplosionElement,
  computeZoomImpulseFactor,
  isStrongExplosion,
  resolveHitstopMs,
} from './core/combatJuice';
import type { CalloutKind, ExplosionElement } from './core/combatJuice';
import {
  accumulateKnockbackVelocity,
  collectBarrelChain,
  computeFallDamage,
  computeKnockbackVelocity,
  getKnockbackLimits,
  isRingOut,
} from './core/damage';
import { formatBattleNumber } from './core/damageText';
import { resolveTankDamageVisual } from './core/tankDamageVisual';
import type { TankDamageVisual } from './core/tankDamageVisual';
import { resolveWindVisual } from './core/windVisual';
import type { WindVisual } from './core/windVisual';
import {
  addUtility,
  applyMedkit,
  collectCrateChain,
  expireUtilities,
  findCrateAt,
  getPvpCrateRainCount,
  getUtilityDamageMultiplier,
  getUtilityExpiry,
  isCratePicked,
  isUtilityActive,
  pickCrateKind,
  pickCrateSpawnX,
  pickPvpCrateSpawn,
  pickUtility,
  pickWeaponReward,
  shouldSpawnCrate,
  stepFallingCrate,
} from './core/crates';
import type { ActiveUtility, CrateKind, UtilityId, WeaponReward } from './core/crates';
import {
  BARREL_PROXIMITY_RADIUS,
  absorbDamage,
  biasCrateSpawnX,
  classifyDamageSource,
  computeAutoRepair,
  computeHpPercent,
  getShotDamageMultiplier,
  isNearBarrel,
  rollCritical,
  scaleDamage,
  scaleWindForOwner,
  shouldActivateSuddenDeath,
} from './core/metaBattle';
import type { DamageSourceKind } from './core/metaBattle';
import { TerrainMask } from './core/terrainMask';
import { TURN_STATE, TurnStateMachine } from './core/turnState';
import type { TurnSide, TurnState } from './core/turnState';
import {
  aimFromStick,
  clampStickOffset,
  isPointInStickZone,
  stickMoveDirection,
  stickOffsetFromAim,
} from './core/virtualSticks';
import {
  ELEVATION_DEGREE_SUFFIX,
  approachExp,
  barrelDirection,
  barrelWorldRotationRad,
  clampElevation,
  computeMuzzlePoint,
  computeTurretPivotPoint,
  formatElevationValue,
  getElevationLimits,
  limitRate,
  sideFacing,
  smoothElevationDeg,
  smoothElevationExpDeg,
  stepElevationByInput,
  turretLocalRotationRad,
} from './core/tankAim';
import type { ElevationLimits } from './core/tankAim';
import { SETTING_KEYS, parseSettings, serializeSettings, toggleSetting } from './core/settings';
import type { GameSettings, SettingKey } from './core/settings';
import {
  TUTORIAL_STEP,
  TUTORIAL_UI,
  canTutorialAimStick,
  createTutorialState,
  doesTutorialBlockGameplay,
  getTutorialHint,
  isTutorialOverlayVisible,
  tutorialTransition,
} from './core/tutorial';
import type { TutorialEvent, TutorialState, TutorialStep } from './core/tutorial';
import { getPlatformAdapter } from './platform/PlatformAdapter';
import { audio } from './view/AudioService';
import {
  canUseWeapon,
  computeSplashDamage,
  consumeWeaponAmmo,
  createWeaponAmmo,
  getDirectDamage,
  getOwnTurnNumber,
  getSpreadAngles,
  isWeaponUnlocked,
} from './core/weapons';
import type { ExplosionProfile } from './core/weapons';
import {
  clampWeaponLevel,
  getWeaponAmmoBadge,
  getWeaponStarStates,
  getWeaponToggleAmmoText,
} from './core/weaponSelector';
import { BackgroundRenderer } from '../render/BackgroundRenderer';
import { AcidRenderer } from '../render/AcidRenderer';
import { BiomePropsRenderer } from '../render/BiomePropsRenderer';
import { AmbientCritterManager } from '../render/AmbientCritterManager';
import { SpriteFactory } from '../render/SpriteFactory';
import type { ProjectileKind, TankSide } from '../render/SpriteFactory';
import { VfxManager } from '../render/VfxManager';
import { DEPTH, THEME, textStyle, toPhaserColor } from '../ui/theme';
import { create3DButton, createPill, isCoarsePointer } from '../ui/widgets';
import type { Button3D, Pill } from '../ui/widgets';
import { CameraController } from './view/CameraController';
import { keepTanksInView } from './view/cameraLogic';
import { clampRenderDpr } from './view/renderDpr';
import { TerrainRenderer } from './view/TerrainRenderer';
import {
  BOOSTER_HUD_RESERVE,
  computeCameraViewRect,
  computeHudLayout,
  computeOverlayStageLayout,
  computeViewportMetricsFromPixels,
  normalizeSafeArea,
} from './view/viewportLayout';
import type {
  CameraViewRect,
  HudLayout,
  OverlayStageLayout,
  SafeAreaInsets,
  ViewportMetrics,
} from './view/viewportLayout';
import { analytics } from './services/AnalyticsService';
import { getBattleRuntime } from '../meta/app/battleBridge';
import type { MetaBattleSession } from '../meta/app/battleBridge';
import { CAMPAIGN_TOTAL_LEVELS } from '../meta/config/progression';
import type {
  BattleEndPayload,
  BattleModifiers,
  BattleProgressEvent,
  BattleResultStats,
  GameSettings as MetaGameSettings,
  SkinId,
} from '../meta/types';

// Кэш настроек на время жизни страницы: при рестарте сцены настройки применяются сразу,
// не мигая дефолтами, а затем синхронизируются с PlatformAdapter.load().
let cachedSettings: GameSettings | null = null;

type SceneMode = 'menu' | 'playing' | 'paused' | 'settings';
type SettingsReturnMode = 'menu' | 'paused';

interface OverlayLayer {
  root: Phaser.GameObjects.Container;
  buttons: Button3D[];
  /** Доп. интерактивные зоны слоя (строки настроек): скрытый слой не ловит клики. */
  extraInputs: Phaser.GameObjects.Rectangle[];
  /** Затемнение на весь экран (рисуется в дизайн-координатах сцены 960×640). */
  shade: Phaser.GameObjects.Graphics;
  shadeAlpha: number;
}

interface SettingRowView {
  key: SettingKey;
  background: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  stateText: Phaser.GameObjects.Text;
  redraw: (enabled: boolean) => void;
}

interface LastPlayerShot {
  angle: number;
  power: number;
}

// Короткие подписи утилит для HUD и всплывающего текста подбора (читают локаль при обращении).
const UTILITY_HUD_NAMES: Readonly<Record<UtilityId, string>> = {
  get damage_x2() {
    return tr('×2 УРОН', '×2 DMG');
  },
  get laser_sight() {
    return tr('ЛАЗЕР', 'LASER');
  },
};

const UTILITY_PICKUP_NAMES: Readonly<Record<UtilityId, string>> = {
  get damage_x2() {
    return tr('×2 УРОН', '×2 DMG');
  },
  get laser_sight() {
    return tr('ЛАЗЕРНЫЙ ПРИЦЕЛ', 'LASER SIGHT');
  },
};

const SETTING_TITLES: Readonly<Record<SettingKey, string>> = {
  get music() {
    return tr('Музыка', 'Music');
  },
  get sound() {
    return tr('Звук', 'Sound');
  },
  get shake() {
    return tr('Тряска экрана', 'Screen shake');
  },
};

// Короткие алиасы палитры UI из дизайн-системы (используются в HUD сцены).
const UI = THEME.colors.ui;
const ACTORS = THEME.colors.actors;

// Единое тёмное затемнение (Dark Scrim) для HUD-подложек: rgba(12, 16, 26, 0.58).
const HUD_SCRIM_COLOR = 0x0c101a;
const HUD_SCRIM_ALPHA = 0.58;

// Топливный виджет HUD: пороги окраски шкалы (зелёный → янтарный → красный) и блик заполнения.
const FUEL_HUD = {
  greenRatio: 0.5,
  amberRatio: 0.2,
  redRatio: 0,
  fillTopLightMix: 0.18,
  fillBottomDarkMix: 0.2,
  glossAlpha: 0.32,
  glossHeightRatio: 0.3,
} as const;

function mixHexColor(from: number, to: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const fromR = (from >> 16) & 0xff;
  const fromG = (from >> 8) & 0xff;
  const fromB = from & 0xff;
  const toR = (to >> 16) & 0xff;
  const toG = (to >> 8) & 0xff;
  const toB = to & 0xff;
  const r = Math.round(fromR + (toR - fromR) * k);
  const g = Math.round(fromG + (toG - fromG) * k);
  const b = Math.round(fromB + (toB - fromB) * k);
  return (r << 16) | (g << 8) | b;
}

// Выезжающая справа панель выбора оружия: длительность анимации и затемнение фона.
const WEAPON_SELECTOR_ANIM = {
  durationMs: 240,
  backdropAlpha: 0.42,
} as const;

// Перекраска фоновой подложки мира: допуск смены видимой полосы (мир. px), ниже
// которого градиент не перерисовывается (микро-зум взрыва/тряска не грузят текстуру каждый кадр).
const BACKDROP_REDRAW_EPSILON_PX = 3.5;

// Все механики, доступные в локальном PvP (кампанийные уровни не ограничивают режим).
const PVP_MECHANICS: readonly MechanicFlag[] = [
  'movement_fuel',
  'acid_zone',
  'wind',
  'barrels',
  'crates',
  'knockback',
  'sudden_death',
  'fall_damage',
  'airstrikes',
  'melee',
  'mines',
  'utilities',
  'terraforming',
  'turn_delay',
];

// Визуальные параметры PvP-обвязки боя: баннеры хода/раунда, маркеры P1/P2, чипы серии.
const PVP_HUD_FX = {
  bannerYRatio: 0.42,
  bannerFontSize: 30,
  bannerPaddingX: 28,
  bannerPaddingY: 14,
  bannerRadius: 12,
  bannerFadeInMs: 120,
  bannerFadeOutMs: 200,
  roundTransitionMs: 1200,
  markerOffsetY: 104,
  markerTriangleHalf: 7,
  markerTriangleHeight: 9,
  markerStroke: '#0c101a',
  markerTextSize: 13,
  markerTextStroke: 3,
  seriesChipSize: 6,
  seriesChipGap: 2,
  seriesChipBottomInset: 4,
  seriesSeparatorWidth: 16,
} as const;

// Оформление экрана результата PvP-серии (дизайн-координаты 960×640).
const PVP_RESULT_UI = {
  shadeAlpha: 0.78,
  cardWidth: 720,
  cardHeight: 540,
  cardRadius: 14,
  cardEdgeDepth: 6,
  titleY: -214,
  titleFontSize: 40,
  subtitleY: -174,
  subtitleFontSize: 14,
  scoreY: -114,
  scoreFontSize: 58,
  statRowWidth: 600,
  statRowHeight: 44,
  statRowYs: [-52, 0, 52] as const,
  statRowRadius: 10,
  statFontSize: 18,
  buttonsY: 142,
  buttonWidth: 212,
  buttonHeight: 54,
  buttonRadius: 12,
  buttonFontSize: 16,
  hintY: 214,
  hintFontSize: 12,
  popInMs: 200,
  popInScale: 0.92,
} as const;

interface PvpSideStats {
  shots: number;
  currentShotDamage: number;
  maxShotDamage: number;
  acidDrops: number;
  cratesCollected: number;
}

interface PvpSeriesScore {
  p1: number;
  p2: number;
}

interface PvpEndInfo {
  winner: TurnSide;
  score: PvpSeriesScore;
  seriesComplete: boolean;
}

interface PendingBattleEnd {
  metaPayload: BattleEndPayload | null;
  pvp?: PvpEndInfo;
}

interface PendingMimicDetonation {
  crate: CrateView;
  x: number;
  y: number;
  owner: TurnSide;
  remainingMs: number;
}

interface PvpBannerState {
  text: string;
  colorCss: string;
  durationMs: number;
  elapsedMs: number;
}

interface PendingPvpRoundTransition {
  config: PvpMatchConfig;
  remainingMs: number;
}

function createPvpSideStats(): PvpSideStats {
  return {
    shots: 0,
    currentShotDamage: 0,
    maxShotDamage: 0,
    acidDrops: 0,
    cratesCollected: 0,
  };
}

function createPvpStatsRecord(): Record<TurnSide, PvpSideStats> {
  return { player: createPvpSideStats(), enemy: createPvpSideStats() };
}

/** Случайный ненулевой ветер −10..+10, отличный от прошлого (модификатор «Ураганный ветер»). */
function pickStormWind(previousWind: number | null): number {
  const min: number = PVP_TUNING.stormWindMin;
  const max: number = PVP_TUNING.stormWindMax;
  const candidates: number[] = [];
  for (let value = min; value <= max; value += 1) {
    if (value === 0) continue;
    if (value === previousWind) continue;
    candidates.push(value);
  }
  if (candidates.length === 0) return min !== 0 ? min : 1;
  const roll = Math.random();
  const safeRoll = Number.isFinite(roll) ? Math.min(1 - Number.EPSILON, Math.max(0, roll)) : 0;
  const index = Math.min(candidates.length - 1, Math.floor(safeRoll * candidates.length));
  return candidates[Math.max(0, index)] ?? candidates[0]!;
}

function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  const inv = 1 - clamped;
  return 1 - inv * inv * inv;
}

function smoothStep01(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function lerpValue(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function easeOutQuadT(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv;
}

// Детерминированный «случайный» 0..1 по seed и индексу: частицы не дрожат между кадрами.
function hash01(seed: number, index: number): number {
  const value = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function rangeFromHash(seed: number, index: number, min: number, max: number): number {
  return min + hash01(seed, index) * (max - min);
}

// Затухание альфы частицы: держим alpha0 до fadeStart, затем плавно гасим до 0.
function particleFade(alpha0: number, fadeStart: number, t: number): number {
  if (t <= fadeStart) return alpha0;
  const u = clamp01((t - fadeStart) / (1 - fadeStart));
  return alpha0 * (1 - u * u * (3 - 2 * u));
}

// Торможение частицы drag'ом: пройденный путь speed * (1 - e^(-drag*t)) / drag.
function dragTravel(speed: number, drag: number, elapsedSec: number): number {
  if (drag <= 0) return speed * elapsedSec;
  return (speed * (1 - Math.exp(-drag * elapsedSec))) / drag;
}

// Повёрнутый прямоугольник из двух треугольников (конфетти и обломки без аллокаций).
function fillRotatedRect(
  g: Phaser.GameObjects.Graphics,
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  angle: number,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const hw = width / 2;
  const hh = height / 2;
  const ax = centerX - cos * hw + sin * hh;
  const ay = centerY - sin * hw - cos * hh;
  const bx = centerX + cos * hw + sin * hh;
  const by = centerY + sin * hw - cos * hh;
  const dx = centerX + cos * hw - sin * hh;
  const dy = centerY + sin * hw + cos * hh;
  const ex = centerX - cos * hw - sin * hh;
  const ey = centerY - sin * hw + cos * hh;
  g.fillTriangle(ax, ay, bx, by, dx, dy);
  g.fillTriangle(ax, ay, dx, dy, ex, ey);
}

function createTankDestructionState(): TankDestructionState {
  return {
    started: false,
    active: false,
    elapsedMs: 0,
    durationMs: DESTRUCTION_FX.durationMs,
    seed: 0,
    centerX: 0,
    centerY: 0,
    startRootX: 0,
    startRootY: 0,
    startScaleX: 1,
    startScaleY: 1,
    baseRotation: 0,
    spinRad: 0,
    driftX: 0,
    shadowStartAlpha: 0,
    shadowStartScaleX: 1,
    shadowStartScaleY: 1,
  };
}

// Вершины звезды с чередованием внешнего и внутреннего радиусов (искры и эмблемы).
function buildStarPoints(
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  points: number,
  rotation: number = -Math.PI / 2,
): Phaser.Math.Vector2[] {
  const vertices: Phaser.Math.Vector2[] = [];
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = rotation + i * step;
    vertices.push(
      new Phaser.Math.Vector2(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius),
    );
  }
  return vertices;
}

// Декоративная четырёхлучевая искра для панелей и карточки результата.
function drawSparkle(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  radius: number,
  color: number,
  alpha: number,
): void {
  g.fillStyle(color, alpha);
  g.fillPoints(buildStarPoints(cx, cy, radius, radius * 0.26, 4), true);
}

// Позиция аркадного выкрика (combat_juice.md §5.5): над зоной боя, ниже верхнего HUD.
// x — центр текущего окна камеры; preferredY — комфортная высота мира, maxY — предел, чтобы не залезать на танки.
const CALLOUT_LAYOUT = {
  x: CAMERA_VIEW.width / 2,
  preferredY: 196,
  maxY: 372,
  hudGapWorld: 18,
  halfHeightWorld: 22,
} as const;

// Смешивает два CSS-цвета '#rrggbb': t=0 — первый, t=1 — второй.
function mixCssColor(hexA: string, hexB: string, t: number): string {
  const k = Math.min(Math.max(t, 0), 1);
  const a = Number.parseInt(hexA.replace('#', ''), 16);
  const b = Number.parseInt(hexB.replace('#', ''), 16);
  const mixChannel = (shift: number): number => {
    const from = (a >> shift) & 0xff;
    const to = (b >> shift) & 0xff;
    return Math.round(from + (to - from) * k);
  };
  const channel = (value: number): string => value.toString(16).padStart(2, '0');
  return `#${channel(mixChannel(16))}${channel(mixChannel(8))}${channel(mixChannel(0))}`;
}

// Компоновка экрана результата (960×640): тёмная карточка, иконка, статистика, кнопка.
const RESULT_UI = {
  shadeAlpha: 0.78,
  cardWidth: 580,
  cardHeight: 400,
  cardX: GAME.width / 2,
  cardY: 315,
  cardRadius: 14,
  cardEdgeDepth: 6,
  iconY: -120,
  iconGlowRadius: 56,
  titleY: -44,
  titleFontSize: 42,
  titleStroke: 7,
  titleShadowOffsetY: 4,
  titleShadowBlur: 10,
  titleGlowY: -46,
  subtitleY: 8,
  subtitleFontSize: 17,
  subtitleWrapWidth: 500,
  statsY: 86,
  statWidth: 160,
  statHeight: 72,
  statGap: 14,
  statRadius: 10,
  statValueY: 78,
  statValueSize: 26,
  statLabelY: 106,
  statLabelSize: 11,
  buttonY: 157,
  buttonWidth: 260,
  buttonHeight: 56,
  buttonRadius: 12,
  buttonFontSize: 21,
  popInScale: 0.92,
  popInMs: 200,
} as const;

// Оформление оверлеев меню/паузы/настроек в единой тёмной теме Tank Stars.
const OVERLAY_LAYOUT = {
  panelRadius: 14,
  panelEdgeDepth: 6,
  panelBorderWidth: 1,
  titleStroke: 7,
  titleShadowOffsetY: 4,
  titleShadowBlur: 10,
  glowHeight: 120,
  glowWidthInset: 90,
  sparkleInsetX: 34,
  sparkleInsetY: 32,
  menuPrimaryWidth: 300,
  menuPrimaryHeight: 56,
  menuPrimaryRadius: 12,
  menuSecondaryWidth: 300,
  menuSecondaryHeight: 46,
  menuSecondaryRadius: 12,
  settingsRowRadius: 10,
  settingsRowEdgeDepth: 4,
  settingsRowPaddingLeft: 20,
  settingsRowPaddingRight: 12,
  settingsPillWidth: 78,
  settingsPillHeight: 28,
  settingsPillRadius: 6,
  settingsPillFontSize: 13,
  settingsPillOffsetY: -2,
} as const;

// Визуальные параметры танков и падающих объектов (наклон, падение, отдача, squash).
const TANK_FX = {
  shadowOffsetY: 2,
  slopeSampleHalf: 18,
  maxSlopeDeg: 35,
  slopeLerp: 12,
  airborneRotLerp: 10,
  airborneTiltMaxDeg: 24,
  dropThreshold: 2,
  groundRiseLerp: 12,
  idleAmplitude: 0.8,
  idleSpeed: 2.2,
  enemyIdlePhase: 1.7,
  recoilDecay: 5,
  recoilBodyOffsetPx: 2,
  recoilBodyTiltDeg: 4,
  recoilBarrelKick: 8,
  recoilBarrelKickMs: 60,
  recoilBarrelReturnMs: 180,
  landSquashScaleX: 1.18,
  landSquashScaleY: 0.82,
  landSquashMs: 70,
  landSquashReturnMs: 180,
  landingBounceMinVy: 400,
  landingBounceFactor: 0.25,
  objectSquashScaleX: 1.1,
  objectSquashScaleY: 0.85,
  objectSquashMs: 150,
  turretLerp: 16,
} as const;

// Визуальные параметры снаряда: граната вращается в полёте (рад/с).
const PROJECTILE_FX = {
  grenadeSpinRadPerSec: 9,
} as const;

// Визуальные параметры новых механик оружия (ТЗ C.2): цвета огня/льда/мин/маркеров.
const HAZARD_FX = {
  iceTint: 0x9fe8ff,
  fireTint: 0xffb066,
  meteorTint: 0xffa04d,
  fireRed: 0xff5a2a,
  fireOrange: 0xff9f1c,
  fireYellow: 0xffe066,
  fireGlow: 0xff7a1a,
  fireZoneGlowAlpha: 0.24,
  fireZoneFlameHeight: 24,
  fireZoneFlameSpeed: 7,
  iceColor: 0xbae6fd,
  iceCore: 0xe0f2fe,
  iceGlow: 0x38bdf8,
  mineGlow: 0xff5a4d,
  frostMineGlow: 0x7dd3fc,
  mineChainPadding: 20,
  strikeLineAlpha: 0.35,
  strikeMarkerRadius: 10,
  strikeDashLength: 8,
  strikeGapLength: 6,
  freezeParticles: 5,
  freezeShardOffsetY: -16,
  freezeTextOffsetY: 46,
  freezeTextColor: '#a8e6ff',
  laserCoreColor: 0xfff4dc,
  laserGlowColor: 0xff4d6d,
  laserLineWidth: 3,
  laserGlowWidth: 9,
  laserBeamDurationMs: 260,
} as const;

// Ручное наведение вертикального удара: маркеры, лучи, бейджи и подсказка (CSS px → мир × worldPerCss).
const STRIKE_TARGETING = {
  markerRadiusCss: 11,
  markerActiveRadiusCss: 14,
  markerLineWidthCss: 2,
  markerActiveLineWidthCss: 2.5,
  markerCrossExtendCss: 4,
  markerAlphaPlaced: 0.9,
  markerWaterAlpha: 0.75,
  rayWidthCss: 2,
  rayActiveWidthCss: 2.5,
  rayAlphaPlaced: 0.42,
  rayAlphaActive: 0.95,
  corridorAlphaPlaced: 0.075,
  corridorAlphaActive: 0.18,
  badgeRadiusCss: 11,
  badgeActiveRadiusCss: 12,
  badgeGapCss: 4,
  badgeFontSizeCss: 13,
  badgeLineWidthCss: 1.5,
  badgeDepth: DEPTH.OVERLAY_FX + 1,
  hitRadiusCss: 34,
  hitRadiusTouchCss: 40,
  touchScale: 1.08,
  dragThresholdCss: 4,
  touchHintOffsetCss: 44,
  touchHintPaddingXCss: 10,
  touchHintPaddingYCss: 6,
  touchHintRadiusCss: 8,
  touchHintFontSizeCss: 12,
  touchHintMinMarginCss: 6,
  hudBlockPadCss: 6,
  colorGround: COLORS.trajectory,
  colorCeiling: 0xffa04d,
  colorWater: 0x4ade80,
  activeGround: 0xffcb2f,
  activeCeiling: 0xffc078,
  activeWater: 0xb9ffd0,
  badgeFill: 0x0c101a,
  badgeFillAlpha: 0.9,
  badgeText: '#ffffff',
  badgeActiveText: '#ffcb2f',
  waterWaveAmp: 0.28,
  waterWaveSpan: 1.3,
  waterDashSegments: 8,
} as const;

// Золотой скин (5★/сундук или старое мастерство 30): тёплый тинт спрайтов и свечение под танком.
const GOLDEN_SKIN_FX = {
  tint: COLORS.projectile,
  glowColor: COLORS.botPower,
  glowWidth: 104,
  glowHeight: 62,
  glowOuterExtra: 18,
  glowOuterRatio: 0.6,
  glowOffsetY: -TANK.hitOffsetY,
  glowAlpha: 0.24,
  glowOuterAlpha: 0.12,
} as const;

// Неоновый скин: два цветных свечения (cyan/magenta) позади танка.
const NEON_SKIN_FX = {
  cyanColor: 0x22d3ee,
  magentaColor: 0xf0abfc,
  glowWidth: 100,
  glowHeight: 58,
  glowOffsetY: -TANK.hitOffsetY,
  offsetX: 14,
  alpha: 0.22,
  outerScale: 1.2,
  outerAlpha: 0.1,
} as const;

function normalizeTankSkin(value: string | undefined): SkinId {
  if (value === 'camo' || value === 'neon' || value === 'golden' || value === 'default') {
    return value;
  }
  return 'default';
}

// Визуал прогрессирующих повреждений танка (S8): копоть, дым, пламя и искры.
// Интенсивности 0..1 и число частиц приходят из pure-модуля core/tankDamageVisual.
const TANK_DAMAGE_FX = {
  sootColor: 0x1c1917,
  sootAlpha: 0.46,
  sootBodyOffsetY: 22,
  sootBodyWidth: 58,
  sootBodyHeight: 27,
  sootSideOffsetX: 17,
  sootSideOffsetY: 32,
  sootSideWidth: 26,
  sootSideHeight: 15,
  sootTopOffsetY: 38,
  sootTopWidth: 22,
  sootTopHeight: 11,
  smokeCycleMs: 840,
  smokeStartOffsetY: 40,
  smokeRisePx: 42,
  smokeSpreadX: 17,
  smokeRadiusBase: 5,
  smokeRadiusGrow: 9,
  smokeBaseAlpha: 0.52,
  smokeIntensityMinScale: 0.4,
  smokeIntensityScale: 0.7,
  smokeDriftBaseScale: 0.55,
  smokeDriftIntensityScale: 0.6,
  smokeRiseBaseScale: 0.65,
  smokeRiseIntensityScale: 0.5,
  smokeRadiusBaseScale: 0.65,
  smokeRadiusIntensityScale: 0.55,
  smokeColors: [0x374151, 0x4b5563, 0x57534e] as readonly number[],
  enemyTimeOffsetMs: 330,
  flameCycleMs: 230,
  flameBaseOffsetY: 33,
  flameSpreadX: 22,
  flameBaseWidth: 13,
  flameBaseHeight: 26,
  flameExtraHeight: 16,
  flameFlickerAmp: 0.26,
  flameSwayFactor: 0.42,
  flameOuterColor: 0xff5a2a,
  flameMidColor: 0xff9f1c,
  flameCoreColor: 0xffe066,
  flameOuterAlpha: 0.92,
  flameInnerAlpha: 0.94,
  flameMidWidthScale: 0.68,
  flameMidHeightScale: 0.68,
  flameCoreWidthScale: 0.38,
  flameCoreHeightScale: 0.4,
  flameBaseEllipseRatio: 0.62,
  flameGlowColor: 0xff9f1c,
  flameGlowAlpha: 0.24,
  flameGlowWidth: 34,
  flameGlowHeight: 30,
  flameGlowBaseScale: 0.6,
  flameGlowFireScale: 0.5,
  sparkCycleMs: 480,
  sparkStartOffsetY: 38,
  sparkRisePx: 44,
  sparkDropPx: 10,
  sparkSpreadX: 20,
  sparkLength: 8,
  sparkWidth: 2,
  sparkColor: 0xffe066,
  sparkHotColor: 0xfff7cc,
  sparkIndexPhaseStep: 2.1,
  sparkIndexDriftStep: 1.7,
  sparkTailSlant: 0.55,
  sparkLengthMinScale: 0.5,
  sparkLengthIntensityScale: 0.8,
  criticalShakeSpeedRadPerSec: 42,
  criticalShakeVerticalFrequency: 1.37,
  criticalShakeVerticalFactor: 0.45,
} as const;

// Мультяшная анимация гибели танка (S8): вспышка, ударные кольца, разноцветные
// огненные шары, звёзды, конфетти, обломки, искры, дым и подброс/закрутка танка.
const DESTRUCTION_FX = {
  durationMs: 900,
  // Результат/emitBattleEnd показываем после анимации, чтобы игрок успел её увидеть.
  revealDelayMs: 900,
  seedRange: 1000,
  seedOffsetPlayer: 1,
  seedOffsetEnemy: 517,
  centerAboveAcidPx: 10,
  flash: {
    durationMs: 140,
    startRadius: 34,
    endRadius: 128,
    haloScale: 1.55,
    alpha: 0.95,
    haloAlpha: 0.6,
    color: 0xffffff,
    haloColor: 0xffe066,
  },
  ring1: {
    delayMs: 0,
    durationMs: 430,
    startRadius: 18,
    endRadius: 158,
    startWidth: 10,
    endWidth: 1.5,
    alpha: 0.95,
    color: 0xffe066,
  },
  ring2: {
    delayMs: 70,
    durationMs: 380,
    startRadius: 12,
    endRadius: 118,
    startWidth: 6,
    endWidth: 1.2,
    alpha: 0.9,
    color: 0x4cc9f0,
  },
  fireballs: {
    count: 8,
    colors: [
      0xffe066,
      0xff9f1c,
      0xff5a5a,
      0xff6fb5,
      0x9b5de5,
      0x4cc9f0,
      0x80ed99,
      0xfff7d6,
    ] as readonly number[],
    coreColor: 0xfff7d6,
    coreRatio: 0.48,
    coreAlpha: 0.85,
    speedMin: 150,
    speedMax: 330,
    angleJitterRad: 0.28,
    radiusMin: 13,
    radiusMax: 23,
    lifeMinMs: 380,
    lifeMaxMs: 640,
    gravity: 220,
    drag: 0.7,
    growEnd: 0.38,
    fadeStart: 0.55,
    glowAlpha: 0.35,
    glowRadiusScale: 0.75,
  },
  stars: {
    count: 6,
    points: 5,
    innerRatio: 0.42,
    colors: [
      0xffe066,
      0xffffff,
      0x4cc9f0,
      0xff6fb5,
      0x80ed99,
      0xff9f1c,
    ] as readonly number[],
    speedMin: 110,
    speedMax: 250,
    angleJitterRad: 0.35,
    radiusMin: 8,
    radiusMax: 14,
    lifeMinMs: 450,
    lifeMaxMs: 760,
    gravity: 110,
    drag: 0.9,
    spinMinRadPerSec: -6,
    spinMaxRadPerSec: 6,
    fadeStart: 0.5,
  },
  confetti: {
    count: 16,
    colors: [
      0xffe066,
      0xff6fb5,
      0x4cc9f0,
      0x80ed99,
      0xff9f1c,
      0x9b5de5,
      0xffffff,
    ] as readonly number[],
    speedMin: 140,
    speedMax: 370,
    upBias: 70,
    angleJitterRad: 0.24,
    widthMin: 4,
    widthMax: 7,
    heightMin: 7,
    heightMax: 12,
    lifeMinMs: 560,
    lifeMaxMs: 880,
    gravity: 430,
    drag: 0.55,
    spinMinRadPerSec: -9,
    spinMaxRadPerSec: 9,
    fadeStart: 0.62,
  },
  debris: {
    count: 11,
    colors: [
      0x52525b,
      0x3f3f46,
      0x27272a,
      0x1f9d8b,
      0xd95d39,
      0xffd166,
    ] as readonly number[],
    speedMin: 130,
    speedMax: 350,
    upBias: 60,
    angleJitterRad: 0.22,
    widthMin: 5,
    widthMax: 10,
    heightMin: 4,
    heightMax: 9,
    lifeMinMs: 620,
    lifeMaxMs: 900,
    gravity: 640,
    drag: 0.35,
    spinMinRadPerSec: -11,
    spinMaxRadPerSec: 11,
    fadeStart: 0.7,
    boltEvery: 4,
    boltRadiusScale: 0.55,
  },
  sparks: {
    count: 18,
    colors: [0xffffff, 0xffe066, 0xff9f1c, 0x4cc9f0] as readonly number[],
    speedMin: 240,
    speedMax: 620,
    angleJitterRad: 0.1,
    lengthMin: 5,
    lengthMax: 13,
    width: 2.4,
    lifeMinMs: 260,
    lifeMaxMs: 620,
    gravity: 320,
    drag: 1.5,
    alpha: 0.95,
    fadeStart: 0.3,
  },
  smoke: {
    count: 9,
    colors: [0x374151, 0x4b5563, 0x57534e, 0x64748b] as readonly number[],
    speedMin: 28,
    speedMax: 110,
    drag: 1.3,
    delayMaxMs: 80,
    radiusMin: 8,
    radiusMax: 16,
    grow: 1.9,
    riseMin: 30,
    riseMax: 88,
    lifeMinMs: 540,
    lifeMaxMs: 900,
    alphaMin: 0.26,
    alphaMax: 0.46,
    fadeInRate: 4,
  },
  tank: {
    jumpPx: 64,
    jumpArcFraction: 0.88,
    driftPx: 20,
    spinMinRad: 4.2,
    spinMaxRad: 5.8,
    popScaleX: 1.14,
    popScaleY: 0.85,
    popFraction: 0.12,
    lateShrink: 0.26,
    fadeStart: 0.66,
    shadowFadeFraction: 0.72,
    shadowShrink: 0.45,
  },
} as const;

// Всплывающие тексты мета-модификаторов (ремонт, щит Sudden Death).
// Крит показывается подписью «КРИТ!» внутри гигантской всплывающей цифры урона
// (VfxManager.damageText), без дублирующего выкрика на весь экран.
const META_FX = {
  repairOffsetY: 60,
  repairColor: CRATE_TEXT_COLORS.medkit,
  shieldOffsetY: 54,
  shieldColor: '#a8e6ff',
} as const;

// Иконки активных бустеров в верхнем левом углу боевого HUD (ТЗ C.3).
// Размеры/паддинги синхронизированы с резервом раскладки BOOSTER_HUD_RESERVE.
const BOOSTER_HUD = {
  ...BOOSTER_HUD_RESERVE,
  gap: 4,
  radius: 10,
  backgroundAlpha: 0.58,
} as const;

// Визуал HUD-индикатора ветра (ui_ux.md §2): тёмная капсула под плашкой статуса,
// бегущие шевроны/линии потока и крупная белая подпись. Размеры — в design px.
const WIND_HUD = {
  paddingX: 12,
  chevronHalfHeight: 5.5,
  chevronHalfWidth: 3.6,
  chevronLineWidth: 2.2,
  chevronFadeFraction: 0.24,
  streakLineHeight: 1.6,
  streakFadeFraction: 0.22,
  streakLaneFractions: [-0.52, 0.46, -0.2, 0.3, -0.68, 0.66] as const,
  streakMinLengthFactor: 0.12,
  streakMaxLengthFactor: 0.22,
  glowColor: 0xbfe4ff,
  glowLineWidth: 1.25,
  glowInset: 0.75,
  streakColor: 0xd8f1ff,
  chevronColor: 0xffffff,
  calmIconColor: 0xffffff,
  calmIconAlpha: 0.36,
  calmIconLineWidth: 1.6,
  calmIconOffsetX: 12,
  calmIconLengths: [11, 15, 8] as const,
  calmIconRowOffsets: [-4.5, 0, 4.5] as const,
  calmTextAlpha: 0.82,
  textStroke: '#0c101a',
  textStrokeThickness: 3,
  shakeWavesPerCycle: 4,
} as const;

// Типографика блока «УГОЛ»/«СИЛА» в боевом HUD: тяжёлый Rubik 900/800, тёмная обводка
// чисел и мягкая тень подписей, чтобы текст выглядел игровым и читался на телефоне.
const AIM_HUD_TEXT = {
  valueFontStyle: '900',
  labelFontStyle: '800',
  // Лёгкое расширение глифов по горизонтали (центр текста сохраняется).
  valueScaleX: 1.06,
  labelScaleX: 1.04,
  // Трекинг в CSS px при controlScale = 1 (масштабируется в applyAimHudTextStyle).
  valueLetterSpacing: 0.9,
  labelLetterSpacing: 0.6,
  // Тёмная обводка чисел в стиле ветра/огня; толщина зависит от controlScale.
  valueStroke: '#0c101a',
  valueStrokeThickness: 3,
  valueMinStrokeThickness: 1.5,
  // Мягкая тень подписей вместо толстой обводки, чтобы мелкие глифы не заплывали.
  labelShadowColor: '#0c101a',
  labelShadowOffsetY: 1,
  labelShadowBlur: 2,
  labelShadowPadding: 2,
  // На самой узкой пилюле (360×640, ~34 px) расширение отключается, чтобы EN-подписи влезали.
  wideBoostMinPillWidth: 40,
  // +1 px к кеглю чисел на сенсорных телефонах, если пилюля это выдерживает (как у топлива).
  valueBoostSize: 1,
  valueBoostMaxBaseSize: 16,
  // Подписи 9 px на пилюлях от 48 px; на 844×280 (~43 px) остаётся 8 px.
  labelMinSize: 9,
  labelMinSizePillWidth: 48,
  // Знак градуса — отдельный текст сразу справа от цифр: зазор в CSS px при controlScale = 1
  // (0 даёт естественный просвет за счёт боковых пробелов глифов) и страховочный отступ
  // от правого края пилюли в design px.
  degreeGap: 0,
  degreePillInset: 1,
} as const;

// Визуал виртуальных стиков (Спринт 2): тёмные scrim-базы, светлая ручка, лёгкий акцент луча прицела.
const STICK_FX = {
  baseAlpha: 0.24,
  ringAlpha: 0.06,
  ringWidth: 1.5,
  knobColor: 0xe2e8f0,
  knobAlpha: 0.46,
  knobActiveAlpha: 0.58,
  knobEdgeWidth: 1.5,
  knobEdgeAlpha: 0.45,
  knobCoreRatio: 0.34,
  knobCoreAlpha: 0.18,
  moveHintAlpha: 0.14,
  moveHintWidth: 2,
  moveHintInner: 0.54,
  moveHintOuter: 0.82,
  moveHintSpread: 0.15,
  aimRayWidth: 2,
  aimRayAlpha: 0.35,
} as const;

// Защита от некорректных множителей в BattleStartRequest (как в battleBridge).
function safeMultiplier(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1;
}

// Боевая статистика мета-режима для BattleResultStats (S5/S11).
interface MetaBattleStats {
  damageTaken: number;
  /** Число выстрелов игрока и врага (одна атака = один ход). */
  turns: number;
  startedAtMs: number;
  currentHitStreak: number;
  maxPlayerHitStreak: number;
  acidDrops: number;
  barrelBlastsNearEnemy: number;
  /** Прямые контакты снаряда/луча игрока с врагом. */
  directHits: number;
  cratesCollected: number;
  barrelsDestroyed: number;
  fuelSpent: number;
  grenadeRicochetHits: number;
  maxSingleShotDamage: number;
  /** Суммарный урон текущего выстрела игрока по врагу (с учётом overkill). */
  currentShotDamage: number;
  autoRepairUsed: boolean;
  suddenDeathStarted: boolean;
}

function createEmptyMetaBattleStats(): MetaBattleStats {
  return {
    damageTaken: 0,
    turns: 0,
    startedAtMs: 0,
    currentHitStreak: 0,
    maxPlayerHitStreak: 0,
    acidDrops: 0,
    barrelBlastsNearEnemy: 0,
    directHits: 0,
    cratesCollected: 0,
    barrelsDestroyed: 0,
    fuelSpent: 0,
    grenadeRicochetHits: 0,
    maxSingleShotDamage: 0,
    currentShotDamage: 0,
    autoRepairUsed: false,
    suddenDeathStarted: false,
  };
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: TurnSide;
  weapon: WeaponConfig;
  fuseRemaining: number;
  kind: ProjectileKind;
  sprite: Phaser.GameObjects.Image;
  /** Время полёта (с) — для самонаводящейся ракеты. */
  age: number;
  /** Сколько отскоков от рельефа пережил снаряд-мина. */
  bounces: number;
  /** Туториальный снаряд (Спринт 4): самонаведение на врага и гарантированный ваншот. */
  tutorialGuided: boolean;
}

/** Вертикальная бомба/метеор авиаудара (падает сверху вниз по маркеру). */
interface BombDrop {
  x: number;
  y: number;
  vy: number;
  /** Задержка перед появлением (мс), чтобы бомбы падали серией. */
  delayMs: number;
  owner: TurnSide;
  weapon: WeaponConfig;
  sprite: Phaser.GameObjects.Image;
  /** Кромка потолка пещеры на момент запуска (если есть) — бомба бьётся о неё. */
  ceilingY: number | null;
  /** Снимок точки удара на момент запуска: поверхность грунта или ватерлиния кислоты. */
  impactY: number;
  impactKind: VerticalStrikeKind;
}

/** Снимок цели вертикального удара для маркеров в полёте (не пересчитывается по живому рельефу). */
interface StrikeTargetSnapshot {
  x: number;
  impactY: number;
  kind: VerticalStrikeKind;
  blastRadius: number;
}

/** Активное перетаскивание/черновик точки удара в ручном режиме. */
interface StrikeDragState {
  pointer: Phaser.Input.Pointer;
  pointerId: number;
  /** Индекс перетаскиваемой существующей точки; null — черновик новой. */
  index: number | null;
  x: number;
  originalX: number | null;
  startCssX: number;
  startCssY: number;
  cssX: number;
  cssY: number;
  touch: boolean;
  moved: boolean;
}

/** Запись отрисовки маркера/луча точки удара (мировые координаты). */
interface StrikeRenderEntry {
  x: number;
  impactY: number;
  kind: VerticalStrikeKind;
  blastRadius: number;
  label: number;
  active: boolean;
}

interface StrikeBadgeEntry {
  label: number;
  x: number;
  badgeY: number;
  active: boolean;
}

interface LaunchShotOptions {
  /** Таймаут хода: ручной удар без полного набора точек добирается авто-раскладкой. */
  autoStrikeFallback?: boolean;
}

/** Установленная мина (тяжёлая или морозная): ждёт цель и взрывается. */
interface MineView {
  x: number;
  y: number;
  owner: TurnSide;
  weapon: WeaponConfig;
  triggerRadius: number;
  turnsLeft: number;
  armedAtMs: number;
  root: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Graphics;
  alive: boolean;
  /** Запланирована цепная детонация. */
  pending: boolean;
}

/** Цель отложенной цепной детонации (бочка, ящик или мина). */
type ChainDetonationTarget =
  | { kind: 'barrel'; barrel: BarrelView }
  | { kind: 'crate'; crate: CrateView }
  | { kind: 'mine'; mine: MineView };

/** Запись очереди цепной реакции: что и через сколько мс реального времени взорвать. */
interface PendingChainDetonation {
  target: ChainDetonationTarget;
  owner: TurnSide;
  remainingMs: number;
  epoch: number;
  /** Звено каскада с задержкой CHAIN_REACTION (для выкрика «ЦЕПНАЯ РЕАКЦИЯ!»). */
  cascade: boolean;
}

/** Снимок штатного тинта спрайта танка для восстановления после Hit Flash. */
interface TintSnapshot {
  image: Phaser.GameObjects.Image;
  tint: number;
  tintMode: Phaser.TintModes;
}

/** Состояние белой вспышки урона (Hit Flash 85 мс) для одной стороны. */
interface HitFlashState {
  active: boolean;
  remainingMs: number;
  snapshots: TintSnapshot[];
}

/** Растущая мультяшная анимация гибели танка (S8), идёт по реальному времени. */
interface TankDestructionState {
  /** Гибель уже запускалась (защита от повторного запуска и от обычного визуала танка). */
  started: boolean;
  active: boolean;
  elapsedMs: number;
  durationMs: number;
  seed: number;
  centerX: number;
  centerY: number;
  startRootX: number;
  startRootY: number;
  startScaleX: number;
  startScaleY: number;
  baseRotation: number;
  spinRad: number;
  driftX: number;
  shadowStartAlpha: number;
  shadowStartScaleX: number;
  shadowStartScaleY: number;
}

/** Горящая зона на земле (напалм/огненный шторм), живёт несколько ходов. */
interface FireZoneView {
  x: number;
  y: number;
  radius: number;
  turnsRemaining: number;
  createdTurnNumber: number;
  owner: TurnSide;
  weapon: WeaponConfig;
  graphics: Phaser.GameObjects.Graphics;
}

interface WeaponSelectorRowView {
  weapon: WeaponConfig;
  /** id оружия, для которого сейчас создана иконка строки (смена стороны PvP). */
  iconWeaponId: string;
  background: Phaser.GameObjects.Graphics;
  stars: Phaser.GameObjects.Graphics;
  hitArea: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  nameText: Phaser.GameObjects.Text;
  statusText: Phaser.GameObjects.Text;
  width: number;
  height: number;
  rowY: number;
  iconX: number;
  nameX: number;
  nameY: number;
  starsX: number;
  starsY: number;
}

interface TankView {
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Image;
  turret: Phaser.GameObjects.Container;
  barrel: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  x: number;
  vx: number;
  vy: number;
  airborne: boolean;
  /** Самая высокая (минимальная по Y) точка полёта — от неё считается fall damage. */
  fallPeakY: number;
  /** Затухающий импульс отдачи корпуса и башни после выстрела (1 → 0). */
  recoilKick: number;
  /** Скорость короткого падения к просевшему грунту (px/s). */
  dropVelocity: number;
  /** Y поверхности под танком — цель плавного следования за рельефом. */
  targetGroundY: number;
  /** Фаза idle-дыхания корпуса, чтобы танки покачивались не синхронно. */
  idlePhase: number;
  /** Активный твин squash-возврата после приземления (его можно отменить отдельно). */
  landSquashTween: Phaser.Tweens.Tween | null;
}

interface BarrelView {
  x: number;
  y: number;
  radius: number;
  alive: boolean;
  /** Запланирована цепная детонация (защита от повторного подрыва). */
  pending: boolean;
  root: Phaser.GameObjects.Container;
  /** Целевая Y корня после кратера; root.y догоняет её с гравитацией. */
  visualTargetY: number;
  dropVelocity: number;
}

interface CrateView {
  kind: CrateKind;
  /** Мимик (PvP-ловушка): выглядит как kind, но взрывается при подборе. */
  mimic: boolean;
  utilityId: UtilityId | null;
  weaponReward: WeaponReward | null;
  x: number;
  y: number;
  radius: number;
  alive: boolean;
  /** Запланирован цепной подрыв (защита от повторного взрыва и подбора). */
  pending: boolean;
  landed: boolean;
  root: Phaser.GameObjects.Container;
  canopy: Phaser.GameObjects.Image;
  /** Целевая Y корня после кратера; root.y догоняет её с гравитацией. */
  visualTargetY: number;
  dropVelocity: number;
}

interface HitscanHit {
  x: number;
  y: number;
  direct: boolean;
  barrel: BarrelView | null;
  crate: CrateView | null;
}

/** Этапы читаемой цепочки хода ИИ (ГДД §8.3). */
type BotTurnStage = 'think' | 'weapon' | 'move' | 'aim' | 'power';

interface BotTurnState {
  stage: BotTurnStage;
  elapsedMs: number;
  moveTargetX: number | null;
  moveRemaining: number;
  aimFromAngle: number;
  aimToAngle: number;
  powerFrom: number;
  powerTo: number;
}

type ResultAction = 'next' | 'retry' | 'reset';

interface ResultViewState {
  action: ResultAction;
  nextLevel: LevelConfig | null;
  nextPhase: number;
}

/**
 * Основная сцена TopTanks: один бой «игрок против ИИ» на разрушаемом рельефе.
 */
export class GameScene extends Phaser.Scene {
  private terrain!: TerrainMask;
  private terrainRenderer!: TerrainRenderer;
  private acidRenderer!: AcidRenderer;
  private background!: BackgroundRenderer;
  /** Текущий биом боя (8 штук по кругу уровня): палитры фона/земли/жидкости и Props. */
  private biome!: BiomeConfig;
  private biomeProps!: BiomePropsRenderer;
  private ambientCritters!: AmbientCritterManager;
  private vfx!: VfxManager;
  // S8: мировой слой эффектов повреждений/гибели танков (реальное время, без утечек).
  private tankDamageGraphics: Phaser.GameObjects.Graphics | null = null;
  private tankGlowGraphics: Phaser.GameObjects.Graphics | null = null;
  private tankFxTimeMs = 0;
  private tankDestruction: Record<TurnSide, TankDestructionState> = {
    player: createTankDestructionState(),
    enemy: createTankDestructionState(),
  };
  private pendingBattleEnd: PendingBattleEnd | null = null;
  private battleEndRevealRemainingMs = 0;
  private trajectoryGraphics!: Phaser.GameObjects.Graphics;
  private strikeGraphics!: Phaser.GameObjects.Graphics;

  private playerTank!: TankView;
  private enemyTank!: TankView;
  private barrels: BarrelView[] = [];
  private crates: CrateView[] = [];
  private playerUtilities: ActiveUtility[] = [];
  private enemyUtilities: ActiveUtility[] = [];
  private retreatInterrupted = false;

  // Кампания в памяти сцены: переживает scene.restart() и не сбрасывается в resetState().
  // showMenu=true только при первой загрузке страницы и после «Выход» из паузы.
  private campaign = { levelIndex: 0, wins: 0, showMenu: true };
  // Мета-режим (S11): сессия активна, когда сцена запущена через battleBridge.
  private meta: MetaBattleSession | null = null;
  /** Единый источник правды боя из сессии (танк, статы, ростер, бустеры, командир). */
  private loadout: BattleLoadout | null = null;
  private metaStats: MetaBattleStats = createEmptyMetaBattleStats();
  private metaShotDealtDamage = false;
  private metaPlayerShield = 0;
  private metaFuelReported = 0;
  private metaWeaponsUsed: Set<string> = new Set();
  private metaShotIsFirst = false;
  private metaShotCritical = false;
  private metaShotRicocheted = false;
  private metaShotWeapon: WeaponConfig | null = null;
  private metaShotFiredThisTurn = false;
  private metaSettingsUnsub: (() => void) | null = null;
  private playerMaxHp: number = TANK.maxHp;
  private enemyMaxHp: number = TANK.maxHp;
  private playerMaxFuel: number = MOVEMENT.maxFuel;
  private enemyMaxFuel: number = MOVEMENT.maxFuel;
  private battleEnded = false;
  private level!: LevelConfig;
  private levelMechanics: ReadonlySet<MechanicFlag> = new Set();
  private botProfile!: BotProfile;
  private effectiveBotProfile!: BotProfile;
  private aiPhase: 1 | 2 = 1;

  // Режимы сцены (срез 9): меню / бой / пауза / настройки.
  private mode: SceneMode = 'menu';
  private settingsReturnMode: SettingsReturnMode = 'menu';
  // Пауза была поставлена именно скрытием окна/рекламой: только её снимает resumeForBackground.
  private pausedForBackground = false;
  private settings: GameSettings = { ...SETTINGS.defaults };
  private settingsLoadToken = 0;

  // «Призрак» прошлого выстрела игрока/стороны и таймер хода (срез 9).
  private lastPlayerShot: LastPlayerShot | null = null;
  private lastEnemyShot: LastPlayerShot | null = null;
  private turnTimeLeftMs = 0;
  private turnTimerUiAccum = 0;
  private turnTimerFired = false;
  // Указатель, которым нажали HUD-кнопку/оверлей: тот же pointerdown не панорамирует и не хватает стик.
  private aimSuppressedPointerId: number | null = null;

  private turn!: TurnStateMachine;
  private projectiles: Projectile[] = [];
  private bombs: BombDrop[] = [];
  private mines: MineView[] = [];
  private fireZones: FireZoneView[] = [];
  private frozenTurns: Record<TurnSide, number> = { player: 0, enemy: 0 };
  /** Номер хода, в который на сторону наложили заморозку (тогда она сгорит в следующий её ход). */
  private frozenAppliedTurn: Record<TurnSide, number> = { player: -1, enemy: -1 };
  private frozenOverlays: Record<TurnSide, Phaser.GameObjects.Graphics | null> = {
    player: null,
    enemy: null,
  };
  private strikeTargets: StrikeTargetSnapshot[] = [];
  /** Ручной вертикальный удар: выбранные X точек в порядке постановки. */
  private strikePoints: number[] = [];
  private strikeDrag: StrikeDragState | null = null;
  /** X предпросмотра под свободной мышью (без зажатия). */
  private strikeHoverX: number | null = null;
  private strikeHoverCssX: number | null = null;
  private playerWeapon!: WeaponConfig;
  private enemyWeapon!: WeaponConfig;
  /** Доступный игроку ростер боевых конфигов (legacy — 3 базовые, мета — открытые пушки танка). */
  private playerWeapons: readonly WeaponConfig[] = WEAPONS;
  private enemyWeapons: readonly WeaponConfig[] = WEAPONS;
  private playerAmmo!: Record<string, number>;
  private enemyAmmo!: Record<string, number>;
  private wind = 0;
  private previousWind: number | null = null;
  /** Накопленное реальное время анимации HUD-ветра (мс); сбрасывается на смене ветра. */
  private windAnimMs = 0;
  private playerFuel: number = MOVEMENT.maxFuel;
  private enemyFuel: number = MOVEMENT.maxFuel;
  private pvpStats: Record<TurnSide, PvpSideStats> = createPvpStatsRecord();
  private pvpSeriesScore: PvpSeriesScore = { p1: 0, p2: 0 };
  private pvpWinner: TurnSide | null = null;
  /** Отложенные взрывы мимиков (по реальному delta кадра, не по game time). */
  private pendingPvPMimics: PendingMimicDetonation[] = [];
  private pvpRoundTransition: PendingPvpRoundTransition | null = null;
  private pvpBannerState: PvpBannerState | null = null;
  private moveLeftHeld = false;
  private moveRightHeld = false;
  private readonly previewMotion: ProjectileMotion = { x: 0, y: 0, vx: 0, vy: 0 };

  private playerHp: number = TANK.maxHp;
  private enemyHp: number = TANK.maxHp;
  private playerAngle: number = AIM.defaultAngle;
  private playerPower: number = AIM.defaultPower;
  private enemyAngle: number = AIM.defaultAngle;
  private enemyPower: number = AIM.defaultPower;
  /** Отображаемый (плавно ведомый) угол возвышения ствола каждой стороны, градусы. */
  private displayElevationDeg: Record<TurnSide, number> = {
    player: AIM.defaultAngle,
    enemy: AIM.defaultAngle,
  };
  private enemyDamageMultiplier = 1;

  // ИИ (срез 8): пристрелка, читаемая цепочка хода и её визуальные элементы.
  private botAim: AimCorrectionState = createAimCorrectionState();
  private botPlayerHpBeforeShot = 0;
  private botFiredThisTurn = false;
  private botTurn: BotTurnState | null = null;
  private botBadge: Phaser.GameObjects.Container | null = null;
  private botBadgeLabel: Phaser.GameObjects.Text | null = null;
  private botBadgeWeapon: WeaponConfig | null = null;
  private botPowerBar: Phaser.GameObjects.Container | null = null;
  private botPowerFill: Phaser.GameObjects.Rectangle | null = null;
  private botPowerText: Phaser.GameObjects.Text | null = null;
  private botPowerValue = 0;

  private hud!: HudLayout;
  private playerHpLag: number = TANK.maxHp;
  private enemyHpLag: number = TANK.maxHp;

  // Hit Flash (Sprint 4): белая вспышка танка-цели на 85 мс с восстановлением штатного тинта.
  private hitFlash: Record<TurnSide, HitFlashState> = {
    player: { active: false, remainingMs: 0, snapshots: [] },
    enemy: { active: false, remainingMs: 0, snapshots: [] },
  };

  // Адаптивный viewport (Track B): логический мир 960×640, камера/фон/HUD под размер окна.
  private viewport: ViewportMetrics | null = null;
  private safeArea: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  private overlayStage: OverlayStageLayout | null = null;
  private safeProbe: HTMLDivElement | null = null;
  private viewportObserver: ResizeObserver | null = null;
  private readonly onWindowResize = (): void => {
    this.refreshViewportSize();
  };
  private backdropImage!: Phaser.GameObjects.Image;
  private backdropTexture!: Phaser.Textures.CanvasTexture;
  /** Полоса мира, под которую сейчас построен градиент backdrop (для обзора/зума). */
  private backdropBandTop = Number.NaN;
  private backdropBandBottom = Number.NaN;

  // Умная динамическая камера (Спринт 2): переезды к танку, слежение за снарядом,
  // задержка на взрыве, ручная панорама драгом и зум-обзор.
  private cameraController: CameraController | null = null;
  private cameraPanDrag: {
    pointer: Phaser.Input.Pointer;
    pointerId: number;
    startCssX: number;
    lastCssX: number;
    started: boolean;
  } | null = null;

  // Виртуальные стики (Спринт 2): левый — движение, правый — прицел. Мультитач по pointer.id.
  private leftStickPointer: Phaser.Input.Pointer | null = null;
  private rightStickPointer: Phaser.Input.Pointer | null = null;
  /** Цель активного правого стика: прицел плавно ведётся к ней в handleAimInput. */
  private rightStickAimTarget: { side: TurnSide; angle: number; power: number } | null = null;
  /** Смещение ручки от центра базы (CSS px) для активного левого стика. */
  private leftStickKnob = { x: 0, y: 0 };
  /** Сырое ограниченное смещение ручки правого стика под пальцем (CSS px). */
  private rightStickKnob = { x: 0, y: 0 };
  private leftStickGraphics: Phaser.GameObjects.Graphics | null = null;
  private rightStickGraphics: Phaser.GameObjects.Graphics | null = null;

  // Внутрибоевой туториал (Спринт 4): активен только в туториальном бою (request.tutorial).
  private tutorialState: TutorialState | null = null;
  private tutorialScrim: Phaser.GameObjects.Graphics | null = null;
  private tutorialOverlayRoot: Phaser.GameObjects.Container | null = null;
  private tutorialHighlight: Phaser.GameObjects.Graphics | null = null;
  private tutorialHintPlate: Phaser.GameObjects.Graphics | null = null;
  private tutorialHintText: Phaser.GameObjects.Text | null = null;
  private tutorialFinger: Phaser.GameObjects.Image | null = null;
  private tutorialAnimMs = 0;

  private hudRoot!: Phaser.GameObjects.Container;
  private hudReady = false;
  private hudWidgetKey = '';
  private hudPillCenter: Pill | null = null;
  private hudPillAngle: Pill | null = null;
  private hudPillPower: Pill | null = null;
  private hudPillFuel: Pill | null = null;
  private hpLabelLeftText!: Phaser.GameObjects.Text;
  private hpLabelRightText!: Phaser.GameObjects.Text;
  private angleLabelText!: Phaser.GameObjects.Text;
  private powerLabelText!: Phaser.GameObjects.Text;
  private fuelIcon!: Phaser.GameObjects.Image;
  private fuelLabelText!: Phaser.GameObjects.Text;
  private fuelValueText!: Phaser.GameObjects.Text;
  private pauseButton3D!: Button3D;
  private viewButton3D!: Button3D;
  private fireButtonEnabled = false;
  private fireButtonReadyCache: boolean | null = null;
  private fireButtonLabelCache = '';
  // HUD режима ручного наведения вертикального удара.
  private strikeHudRoot: Phaser.GameObjects.Container | null = null;
  private strikeHudPill: Pill | null = null;
  private strikeCounterText: Phaser.GameObjects.Text | null = null;
  private strikeUndoButton3D: Button3D | null = null;
  private strikeClearButton3D: Button3D | null = null;
  private strikeTouchHintRoot: Phaser.GameObjects.Container | null = null;
  private strikeTouchHintBg: Phaser.GameObjects.Graphics | null = null;
  private strikeTouchHintText: Phaser.GameObjects.Text | null = null;
  private strikeBadgeTexts: Phaser.GameObjects.Text[] = [];
  private strikeBadgeVisible = false;

  private hpGraphics!: Phaser.GameObjects.Graphics;
  private angleText!: Phaser.GameObjects.Text;
  private angleDegreeText!: Phaser.GameObjects.Text;
  private powerText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private statusResolver: (() => string) | null = null;
  private fireButton3D!: Button3D;
  private windGraphics!: Phaser.GameObjects.Graphics;
  private windText!: Phaser.GameObjects.Text;
  private utilityText!: Phaser.GameObjects.Text;
  private fuelGraphics!: Phaser.GameObjects.Graphics;
  private turnTimerGraphics!: Phaser.GameObjects.Graphics;
  private powerGhostGraphics!: Phaser.GameObjects.Graphics;
  private weaponToggleRoot: Phaser.GameObjects.Container | null = null;
  private weaponToggleGraphics!: Phaser.GameObjects.Graphics;
  private weaponToggleArrowIcon!: Phaser.GameObjects.Image;
  private weaponToggleIcon: Phaser.GameObjects.Image | null = null;
  private weaponToggleBadgeGraphics!: Phaser.GameObjects.Graphics;
  private weaponToggleAmmoText!: Phaser.GameObjects.Text;
  private weaponToggleHitArea!: Phaser.GameObjects.Rectangle;
  private weaponToggleWeaponId = '';
  private weaponSelectorBackdrop: Phaser.GameObjects.Rectangle | null = null;
  private weaponSelectorPanel!: Phaser.GameObjects.Graphics;
  private weaponSelectorTitle!: Phaser.GameObjects.Text;
  private weaponSelectorHitArea!: Phaser.GameObjects.Rectangle;
  private weaponSelectorRoot: Phaser.GameObjects.Container | null = null;
  private weaponSelectorRows: WeaponSelectorRowView[] = [];
  private weaponSelectorOpen = false;
  /** Прогресс выезда панели 0 (закрыта) .. 1 (открыта): ручная анимация без tween. */
  private weaponSelectorProgress = 0;
  private boosterHudRoot: Phaser.GameObjects.Container | null = null;
  private boosterHudGraphics: Phaser.GameObjects.Graphics | null = null;
  private boosterHudIcons: Phaser.GameObjects.Image[] = [];

  private menuOverlay!: OverlayLayer;
  private menuSubtitleText!: Phaser.GameObjects.Text;
  private menuInfoText!: Phaser.GameObjects.Text;
  private menuPlayButton!: Button3D;
  private menuRestartButton!: Button3D;
  private menuSettingsButton!: Button3D;
  private menuHintText!: Phaser.GameObjects.Text;
  private pauseOverlay!: OverlayLayer;
  private pauseTitleText!: Phaser.GameObjects.Text;
  private pauseInfoText!: Phaser.GameObjects.Text;
  private pauseResumeButton!: Button3D;
  private pauseRestartButton!: Button3D;
  private pauseSettingsButton!: Button3D;
  private pauseExitButton!: Button3D;
  private pauseHintText!: Phaser.GameObjects.Text;
  private settingsOverlay!: OverlayLayer;
  private settingsTitleText!: Phaser.GameObjects.Text;
  private settingsBackButton!: Button3D;
  private settingsHintText!: Phaser.GameObjects.Text;
  private settingsRows: SettingRowView[] = [];

  // Статистика боя игрока для экрана результата (сбрасывается в resetState/startBattle).
  private battleStats = { shotsFired: 0, shotsHit: 0, damageDealt: 0 };
  private shotHitCounted = false;

  // Combat juice (Sprint 3): hitstop, slow-mo, отложенные цепные реакции и импульс зума.
  private hitstopRemainingMs = 0;
  private slowMoRemainingMs = 0;
  /** Текущий timeScale симуляции (1 / SLOW_MOTION.scale); hitstop = 0. */
  private sceneTimeScale = 1;
  private pendingChains: PendingChainDetonation[] = [];
  private chainEpoch = 0;
  private zoomImpulseActive = false;
  private zoomImpulseElapsedMs = 0;
  private zoomImpulseDurationMs = 0;
  private zoomImpulseStartFactor = 1;
  private zoomImpulsePeakFactor = 1;

  private resultLayer!: Phaser.GameObjects.Container;
  private resultShadeGraphics!: Phaser.GameObjects.Graphics;
  private resultCard!: Phaser.GameObjects.Container;
  private resultCardGraphics!: Phaser.GameObjects.Graphics;
  private resultGlowGraphics!: Phaser.GameObjects.Graphics;
  private resultIconGraphics!: Phaser.GameObjects.Graphics;
  private resultStatsGraphics!: Phaser.GameObjects.Graphics;
  private resultTitle!: Phaser.GameObjects.Text;
  private resultSubtitle!: Phaser.GameObjects.Text;
  private resultTurnsText!: Phaser.GameObjects.Text;
  private resultAccuracyText!: Phaser.GameObjects.Text;
  private resultDamageText!: Phaser.GameObjects.Text;
  private resultTurnsLabel!: Phaser.GameObjects.Text;
  private resultAccuracyLabel!: Phaser.GameObjects.Text;
  private resultDamageLabel!: Phaser.GameObjects.Text;
  private resultButton!: Button3D;
  private resultAction: ResultAction = 'retry';
  private resultView: ResultViewState | null = null;
  private localeUnsub: (() => void) | null = null;

  // PvP-обвязка боя: серия/результат, маркеры P1/P2, баннер хода/раунда.
  private pvpResultLayer: Phaser.GameObjects.Container | null = null;
  private pvpResultShade: Phaser.GameObjects.Graphics | null = null;
  private pvpResultCard: Phaser.GameObjects.Container | null = null;
  private pvpResultCardGraphics: Phaser.GameObjects.Graphics | null = null;
  private pvpResultStatsGraphics: Phaser.GameObjects.Graphics | null = null;
  private pvpResultTitle: Phaser.GameObjects.Text | null = null;
  private pvpResultSubtitle: Phaser.GameObjects.Text | null = null;
  private pvpResultScore: Phaser.GameObjects.Text | null = null;
  private pvpResultStatTexts: Phaser.GameObjects.Text[] = [];
  private pvpResultHint: Phaser.GameObjects.Text | null = null;
  private pvpResultButtons: Button3D[] = [];
  private pvpResultLocked = false;
  private pvpMarkersGraphics: Phaser.GameObjects.Graphics | null = null;
  private pvpMarkerP1Text: Phaser.GameObjects.Text | null = null;
  private pvpMarkerP2Text: Phaser.GameObjects.Text | null = null;
  private pvpSeriesGraphics: Phaser.GameObjects.Graphics | null = null;
  private pvpBannerRoot: Phaser.GameObjects.Container | null = null;
  private pvpBannerGraphics: Phaser.GameObjects.Graphics | null = null;
  private pvpBannerText: Phaser.GameObjects.Text | null = null;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
  private fireKey!: Phaser.Input.Keyboard.Key;
  private restartKey!: Phaser.Input.Keyboard.Key;
  private pauseKey!: Phaser.Input.Keyboard.Key;
  private enterKey!: Phaser.Input.Keyboard.Key;
  private moveLeftKey!: Phaser.Input.Keyboard.Key;
  private moveRightKey!: Phaser.Input.Keyboard.Key;
  private weaponKeys!: Phaser.Input.Keyboard.Key[];

  constructor() {
    super('GameScene');
  }

  /** Предзагрузка SVG-спрайтов: Phaser вызывает preload() до create(). */
  preload(): void {
    SpriteFactory.preload(this);
  }

  create(): void {
    const runtime = getBattleRuntime();
    if (runtime) {
      const session = runtime.getActiveSession();
      if (!session) {
        // Бой уже покинут до создания сцены: не запускаем legacy-меню.
        runtime.notifySceneShutdown();
        this.scene.stop();
        return;
      }
      this.meta = session;
      this.loadout = session.loadout;
      this.applyMetaCampaign(session.request.campaignLevel);
      this.syncMetaSettings(runtime.getSettings());
      this.metaSettingsUnsub = runtime.subscribeSettings((settings) => {
        this.syncMetaSettings(settings);
      });
    } else {
      this.meta = null;
      this.loadout = null;
    }

    this.loadLevelState();
    const pvpConfig = this.pvpConfig;
    this.biome = pvpConfig
      ? (getBiomeById(pvpConfig.biomeId) ?? getBiomeForLevel(1))
      : getBiomeForLevel(this.getBattleBiomeLevelNumber());
    this.resetState();

    // Viewport-инфраструктура до создания фона: BackgroundRenderer запоминает scroll камеры.
    this.setupViewportFoundation();

    this.background = new BackgroundRenderer(this, this.biome);

    const pvpLayout = pvpConfig ? generatePvpTerrain(pvpConfig.terrainPreset) : null;
    this.terrain = pvpLayout ? pvpLayout.mask : new TerrainMask();
    this.terrainRenderer = new TerrainRenderer(this, this.terrain, this.biome.terrain);
    this.acidRenderer = new AcidRenderer(this, this.terrain.acidTopY, this.biome.liquid);
    this.biomeProps = new BiomePropsRenderer(this, this.biome, this.terrain);
    if (this.hasMechanic('barrels')) {
      this.createBarrels(pvpLayout ? pvpLayout.barrels.map((barrel) => barrel.x) : undefined);
    } else {
      this.barrels = [];
    }

    const spawnP1 = pvpLayout?.spawnP1;
    const spawnP2 = pvpLayout?.spawnP2;
    this.playerTank = this.createTankView(
      spawnP1?.x ?? TANK.playerX,
      'player',
      spawnP1?.y,
    );
    this.enemyTank = this.createTankView(
      spawnP2?.x ?? TANK.enemyX,
      'enemy',
      spawnP2?.y,
    );
    this.updateTurretVisuals(0);

    this.vfx = new VfxManager(this, { isShakeEnabled: () => this.settings.shake });
    // S8: эффекты повреждений и гибели танков (обычный + аддитивный слой поверх VFX).
    this.tankDamageGraphics = this.add.graphics().setDepth(DEPTH.VFX);
    this.tankGlowGraphics = this.add
      .graphics()
      .setDepth(DEPTH.OVERLAY_FX)
      .setBlendMode(Phaser.BlendModes.ADD);
    // Фоновые зверюшки биома (Спринт 4): декор без коллизий, глубина позади танков.
    this.ambientCritters = new AmbientCritterManager(this, this.biome, this.terrain, this.vfx);

    this.trajectoryGraphics = this.add.graphics().setDepth(DEPTH.PROJECTILE);
    this.strikeGraphics = this.add.graphics().setDepth(DEPTH.PROJECTILE - 1);

    this.createHud();
    this.createOverlays();
    this.createResultLayer();
    this.createPvpResultLayer();
    this.createPvpMarkers();
    // Раскладываем HUD/оверлеи/результат под текущий размер окна (и safe-area).
    this.applyViewportLayout();
    this.bindInput();
    this.updateHud();
    this.updateWindHud();
    this.updateFuelHud();
    this.updateWeaponHud();
    this.updateUtilityHud();
    this.updateTurnTimerHud();
    this.updatePvpSeriesHud();
    this.drawPvpTankMarkers();
    this.applyPvpTextStyles();
    if (!this.meta) {
      // Legacy-режим: старые настройки Phaser через PlatformAdapter.
      // В мета-режиме источник правды — GameSettings из HTML-меню (battleBridge).
      this.startSettingsLoad();
    }
    this.hideAllOverlays();
    this.localeUnsub?.();
    this.localeUnsub = onLocaleChange(() => this.refreshLocalizedTexts());

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    if (this.meta) {
      runtime?.notifySceneCreated(this);
    }

    // При первой загрузке страницы (legacy) показываем стартовое меню и ещё не начинаем бой.
    if (this.campaign.showMenu) {
      this.mode = 'menu';
      this.setFireEnabled(false);
      this.updateStatus('');
      this.showMenuOverlay();
    } else {
      this.mode = 'playing';
      this.startBattle();
    }
  }

  update(_time: number, delta: number): void {
    this.handleOverlayHotkeys();
    this.validatePointerGestures();
    this.background.update(delta);
    // Живая анимация HUD-ветра идёт по реальному времени кадра (не зависит от hitstop/slow-mo).
    this.updateWindAnimation(delta);
    if (this.weaponSelectorOpen && !this.isPlayerControl()) {
      this.closeWeaponSelector();
    }
    this.updateWeaponSelectorAnimation(delta);
    this.syncStrikeHud();
    if (this.mode !== 'playing') {
      this.syncCameraAnchoredLayers();
      return;
    }

    // Анимация пальца/пульсации туториала (Спринт 4) идёт по реальному времени кадра.
    this.updateTutorialAnimation(delta);

    // S8: огонь/дым/гибель танков идут по реальному delta (не зависят от hitstop/slow-mo).
    this.updateTankFx(delta);
    this.updatePendingBattleEndReveal(delta);
    this.updatePvpTimedEffects(delta);

    // Импульс зума и Hit Flash идут по реальному времени и не прерываются hitstop.
    this.updateCameraZoomImpulse(delta);
    this.updateHitFlashes(delta);

    // Hitstop: физика, анимации, партиклы и камера замирают (таймеры задержки камеры
    // не тикают), отложенные цепочки тикают, но не детонируют (combat_juice.md §1).
    const hitstopActive = this.advanceHitstop(delta);
    this.updatePendingChains(delta, !hitstopActive);
    if (hitstopActive || this.hitstopRemainingMs > 0) {
      this.syncCameraAnchoredLayers();
      return;
    }

    // Slow-mo победного выстрела: тикает по реальному времени после hitstop.
    if (this.slowMoRemainingMs > 0) {
      this.slowMoRemainingMs = Math.max(0, this.slowMoRemainingMs - delta);
      this.syncSceneTimeScale();
    }
    const simDelta = delta * this.sceneTimeScale;

    const projectileInFlight =
      this.turn.state === TURN_STATE.PROJECTILE_SIM && this.hasActiveAttack();
    this.updateHpLag(simDelta);
    this.acidRenderer.update(simDelta);
    this.vfx.update(simDelta);
    // Пока снаряд/бомбы в полёте, не перерисовываем крупную текстуру рельефа:
    // подтёки кратеров догонят после приземления, не создавая загрузку GPU в полёте.
    if (!projectileInFlight) this.terrainRenderer.update(simDelta);
    const dt = Math.min(simDelta / 1000, 0.05);
    this.ambientCritters.update(dt);
    this.updateTankVisuals(dt);
    this.updateFallingObjects(dt);

    if (this.turn.state !== TURN_STATE.BATTLE_END) {
      this.updateAirborneTanks(dt);
      this.updateCrates(dt);
      this.checkRetreatInterrupt();
    }
    this.updateWeaponHazards();
    if (
      this.isPvp &&
      this.turn.state === TURN_STATE.PLAYER_CONTROL &&
      (this.playerHp <= 0 || this.enemyHp <= 0)
    ) {
      // Гибель активной стороны от мины/ hazard в её ход не оставляет бой без конца хода.
      this.turn.beginProjectile();
      this.turn.beginRetreat();
      this.finishTurn();
    }
    this.drawPvpTankMarkers();

    const playerControlling = this.isPlayerControl();
    if (playerControlling) {
      this.handleWeaponInput();
      this.handleAimInput(dt);
      this.handleMovement(dt);
    } else if (this.turn.state === TURN_STATE.PROJECTILE_SIM && this.hasActiveAttack()) {
      this.updateAttack(dt);
    } else if (this.turn.state === TURN_STATE.RETREAT && this.canPlayerMove()) {
      // В отступлении игрок может только доехать остатком топлива.
      this.handleMovement(dt);
    } else if (
      !this.isPvp &&
      this.turn.state === TURN_STATE.PLAYER_CONTROL &&
      this.turn.activeSide === 'enemy'
    ) {
      this.updateBotTurn(dt);
    }

    // Башни обеих сторон следуют за скалярным углом возвышения уже после наклона корпуса.
    this.updateTurretVisuals(dt);

    if (playerControlling && this.isPlayerControl()) {
      this.updateAimText();
      this.drawTrajectory();

      if (
        !this.isWeaponSelectorBlocking() &&
        Phaser.Input.Keyboard.JustDown(this.fireKey)
      ) {
        this.launchShot(this.turn.activeSide);
      }
      if (this.isPlayerControl()) {
        this.updateTurnTimer(simDelta);
      }
    }

    // Камера обновляется после физики: видит актуальные танк, снаряды и взрывы.
    this.updateCameraController(delta);

    if (
      !this.meta &&
      this.turn.state === TURN_STATE.BATTLE_END &&
      Phaser.Input.Keyboard.JustDown(this.restartKey)
    ) {
      this.continueFromResult();
    }
  }

  /** Мета-режим: уровень кампании 1..30 маппится на механики LEVELS по кругу. */
  private applyMetaCampaign(campaignLevel: number): void {
    const safeLevel = Math.min(
      CAMPAIGN_TOTAL_LEVELS,
      Math.max(1, Math.floor(Number.isFinite(campaignLevel) ? campaignLevel : 1)),
    );
    this.campaign.levelIndex = (safeLevel - 1) % LEVELS.length;
    this.campaign.wins = 0;
    this.campaign.showMenu = false;
  }

  /** Запуск боя текущего уровня из меню: аналитика + первый ход. */
  private startBattle(): void {
    this.resetBattleStats();
    if (this.meta && !this.isPvp) {
      this.metaStats.startedAtMs = Date.now();
    }
    const tutorial = this.tutorialState !== null;
    analytics.track('level_start', {
      level_id: this.getAnalyticsLevelId(),
      index: this.meta ? this.meta.request.campaignLevel : this.campaign.levelIndex + 1,
      phase: this.aiPhase,
      bot_profile: this.botProfile.id,
      tutorial,
    });
    analytics.track('battle_start', {
      level_id: this.getAnalyticsLevelId(),
      phase: this.aiPhase,
      tutorial,
    });
    this.beginTurn();
  }

  /** id уровня для аналитики: в PvP — local_pvp, в мета-кампании — level_N. */
  private getAnalyticsLevelId(): string {
    if (this.isPvp) return 'local_pvp';
    return this.meta ? `level_${this.meta.request.campaignLevel}` : this.level.id;
  }

  /** Номер уровня для выбора биома боя: мета-кампания 1..30 или legacy-уровень 1..4. */
  private getBattleBiomeLevelNumber(): number {
    if (!this.meta) return this.campaign.levelIndex + 1;
    const raw = Math.floor(Number(this.meta.request.campaignLevel));
    if (!Number.isFinite(raw)) return 1;
    return Math.min(CAMPAIGN_TOTAL_LEVELS, Math.max(1, raw));
  }

  /** Уровень из кампании, его механики, профиль бота и фаза (по числу побед). */
  private loadLevelState(): void {
    if (
      !Number.isInteger(this.campaign.levelIndex) ||
      this.campaign.levelIndex < 0 ||
      this.campaign.levelIndex >= LEVELS.length
    ) {
      this.campaign.levelIndex = 0;
    }
    const level = LEVELS[this.campaign.levelIndex] ?? LEVELS[0];
    if (!level) {
      throw new Error('В configs/levels.ts нет ни одного уровня.');
    }
    this.level = level;
    this.levelMechanics = this.isPvp
      ? new Set(PVP_MECHANICS)
      : new Set(level.enabledMechanics);
    const profileId = level.botProfiles[0] ?? 'sniper';
    this.botProfile = getBotProfile(profileId) ?? BOT_PROFILES[0];
    this.aiPhase = getAiPhase(this.campaign.wins);
    this.effectiveBotProfile = getPhaseProfile(this.botProfile, this.aiPhase);
  }

  /** Включена ли механика на текущем уровне (configs/levels.ts, enabledMechanics). */
  private hasMechanic(flag: MechanicFlag): boolean {
    return this.levelMechanics.has(flag);
  }

  private resetState(): void {
    // Туториал (Спринт 4): state создаётся заново на каждый запуск/рестарт сцены;
    // ссылки на оверлей обнуляем — Phaser пересоздаст их в createHud().
    this.tutorialState = this.meta?.request.tutorial === true ? createTutorialState() : null;
    this.tutorialScrim = null;
    this.tutorialOverlayRoot = null;
    this.tutorialHighlight = null;
    this.tutorialHintPlate = null;
    this.tutorialHintText = null;
    this.tutorialFinger = null;
    this.tutorialAnimMs = 0;
    const enemyHpMultiplier = this.meta
      ? safeMultiplier(this.meta.request.enemyScaling.hpMultiplier)
      : 1;
    this.enemyMaxHp = Math.max(1, Math.round(TANK.maxHp * enemyHpMultiplier));

    const bazooka = this.loadWeapon();
    this.playerWeapons = WEAPONS;
    this.enemyWeapons = WEAPONS;
    this.playerWeapon = bazooka;
    this.enemyWeapon = bazooka;
    this.playerMaxHp = TANK.maxHp;
    this.enemyMaxHp = Math.max(1, Math.round(TANK.maxHp * enemyHpMultiplier));
    this.playerMaxFuel = MOVEMENT.maxFuel;
    this.enemyMaxFuel = MOVEMENT.maxFuel;

    const pvp = this.meta?.pvp ?? null;
    if (pvp) {
      // PvP 1v1: у каждой стороны свой танк, ростер из 6 пушек и запас топлива/HP.
      const config = pvp.config;
      const fairPlay = config.fairPlayStats !== false;
      const p1Loadout = pvp.player1Loadout;
      const p2Loadout = pvp.player2Loadout;
      const p1BaseMaxHp = fairPlay
        ? TANK.maxHp
        : Math.max(1, Math.round(p1Loadout.stats.maxHp));
      const p2BaseMaxHp = fairPlay
        ? TANK.maxHp
        : Math.max(1, Math.round(p2Loadout.stats.maxHp));
      // Модификаторы «Двойная броня» (×2) и «1 HP»: приоритет oneHpMode, см. resolvePvpMaxHp.
      this.playerMaxHp = resolvePvpMaxHp(p1BaseMaxHp, config.modifiers);
      this.enemyMaxHp = resolvePvpMaxHp(p2BaseMaxHp, config.modifiers);
      this.playerMaxFuel = fairPlay
        ? MOVEMENT.maxFuel
        : Math.max(1, Math.round(p1Loadout.stats.maxFuelPerTurn));
      this.enemyMaxFuel = fairPlay
        ? MOVEMENT.maxFuel
        : Math.max(1, Math.round(p2Loadout.stats.maxFuelPerTurn));
      const p1Roster = p1Loadout.weapons.map((entry) => entry.battleConfig);
      const p2Roster = p2Loadout.weapons.map((entry) => entry.battleConfig);
      if (p1Roster.length > 0) this.playerWeapons = p1Roster;
      if (p2Roster.length > 0) this.enemyWeapons = p2Roster;
      this.playerWeapon = p1Loadout.startingWeapon.battleConfig;
      this.enemyWeapon = p2Loadout.startingWeapon.battleConfig;
    } else if (this.meta && this.loadout) {
      // Единый BattleLoadout: HP/топливо берём из итоговых статов, ростер — открытые пушки танка.
      this.playerMaxHp = Math.max(1, Math.round(this.loadout.stats.maxHp));
      this.playerMaxFuel = Math.max(1, Math.round(this.loadout.stats.maxFuelPerTurn));
      const rosterConfigs = this.loadout.unlockedWeapons.map((entry) => entry.battleConfig);
      if (rosterConfigs.length > 0) {
        this.playerWeapons = rosterConfigs;
        this.playerWeapon = this.loadout.startingWeapon.battleConfig;
      }
    } else if (this.meta) {
      // Страховочный путь для старой сессии без loadout (обратная совместимость).
      const hpMultiplier = safeMultiplier(this.meta.request.modifiers.hpMultiplier);
      const fuelMultiplier = safeMultiplier(this.meta.request.modifiers.fuelMultiplier);
      this.playerMaxHp = Math.max(1, Math.round(TANK.maxHp * hpMultiplier));
      this.playerMaxFuel = Math.max(1, Math.round(MOVEMENT.maxFuel * fuelMultiplier));
      this.playerWeapon = getWeaponConfig(this.meta.battleWeaponId) ?? bazooka;
    }
    if (this.tutorialState) {
      // Туториал всегда стреляет стартовой базукой (автонаводка + ваншот).
      this.playerWeapon = bazooka;
    }
    this.playerAmmo = createWeaponAmmo(this.playerWeapons);
    this.enemyAmmo = createWeaponAmmo(this.enemyWeapons);
    this.turn = new TurnStateMachine('player');
    this.projectiles = [];
    this.bombs = [];
    this.mines = [];
    this.fireZones = [];
    this.frozenTurns = { player: 0, enemy: 0 };
    this.frozenAppliedTurn = { player: -1, enemy: -1 };
    this.frozenOverlays = { player: null, enemy: null };
    this.strikeTargets = [];
    this.strikePoints = [];
    this.strikeDrag = null;
    this.strikeHoverX = null;
    this.playerHp = this.playerMaxHp;
    this.enemyHp = this.enemyMaxHp;
    this.playerHpLag = this.playerMaxHp;
    this.enemyHpLag = this.enemyMaxHp;
    this.playerAngle = AIM.defaultAngle;
    this.playerPower = AIM.defaultPower;
    this.enemyAngle = AIM.defaultAngle;
    this.enemyPower = AIM.defaultPower;
    this.displayElevationDeg = {
      player: clampElevation(AIM.defaultAngle, this.getSideAimLimits('player')),
      enemy: clampElevation(AIM.defaultAngle, this.getSideAimLimits('enemy')),
    };
    this.enemyDamageMultiplier = this.isPvp
      ? 1
      : getPhaseDamageMultiplier(this.aiPhase) *
        (this.meta ? safeMultiplier(this.meta.request.enemyScaling.damageMultiplier) : 1);
    this.wind = 0;
    this.previousWind = null;
    this.windAnimMs = 0;
    this.playerFuel = this.playerMaxFuel;
    this.enemyFuel = this.enemyMaxFuel;
    this.moveLeftHeld = false;
    this.moveRightHeld = false;
    this.barrels = [];
    this.crates = [];
    this.playerUtilities = [];
    this.enemyUtilities = [];
    this.retreatInterrupted = false;
    this.metaPlayerShield = 0;
    this.botAim = createAimCorrectionState();
    this.botPlayerHpBeforeShot = 0;
    this.botFiredThisTurn = false;
    this.botTurn = null;
    this.botBadge = null;
    this.botBadgeLabel = null;
    this.botBadgeWeapon = null;
    this.botPowerBar = null;
    this.botPowerFill = null;
    this.botPowerText = null;
    this.botPowerValue = 0;
    this.statusResolver = null;
    this.resultAction = 'retry';
    this.resultView = null;
    this.battleEnded = false;
    this.resetBattleStats();
    this.lastPlayerShot = null;
    this.lastEnemyShot = null;
    const pvpScore = this.pvpConfig?.seriesScore;
    this.pvpSeriesScore = pvpScore
      ? { p1: Math.max(0, Math.floor(pvpScore.p1) || 0), p2: Math.max(0, Math.floor(pvpScore.p2) || 0) }
      : { p1: 0, p2: 0 };
    this.pvpWinner = null;
    this.pendingPvPMimics = [];
    this.pvpRoundTransition = null;
    this.pvpBannerState = null;
    this.pendingBattleEnd = null;
    this.battleEndRevealRemainingMs = 0;
    this.pvpResultLocked = false;
    this.pvpResultLayer = null;
    this.pvpResultShade = null;
    this.pvpResultCard = null;
    this.pvpResultCardGraphics = null;
    this.pvpResultStatsGraphics = null;
    this.pvpResultTitle = null;
    this.pvpResultSubtitle = null;
    this.pvpResultScore = null;
    this.pvpResultStatTexts = [];
    this.pvpResultHint = null;
    this.pvpResultButtons = [];
    this.pvpMarkersGraphics = null;
    this.pvpMarkerP1Text = null;
    this.pvpMarkerP2Text = null;
    this.pvpSeriesGraphics = null;
    this.pvpBannerRoot = null;
    this.pvpBannerGraphics = null;
    this.pvpBannerText = null;
    this.turnTimeLeftMs = 0;
    this.turnTimerUiAccum = 0;
    this.turnTimerFired = false;
    this.aimSuppressedPointerId = null;
    this.resetCameraGestures();
    this.weaponSelectorOpen = false;
    this.weaponSelectorProgress = 0;
    this.weaponSelectorRows = [];
    this.weaponToggleWeaponId = '';
    this.weaponToggleRoot = null;
    this.weaponToggleIcon = null;
    this.weaponSelectorBackdrop = null;
    this.weaponSelectorRoot = null;
    this.boosterHudRoot = null;
    this.boosterHudGraphics = null;
    this.boosterHudIcons = [];
    this.fireButtonEnabled = false;
    this.fireButtonReadyCache = null;
    this.fireButtonLabelCache = '';
    this.mode = this.campaign.showMenu ? 'menu' : 'playing';
    this.pausedForBackground = false;
    this.settingsReturnMode = 'menu';
    // Сбрасываем hitstop/slow-mo/цепочки/зум/вспышки до снятия паузы Clock и Tweens.
    this.resetHitFlashState();
    this.resetCombatJuiceState();
    this.resetTankFxState();
    this.cameraController?.reset(WORLD_WIDTH / 2);
    // Clock и TweenManager переживают shutdown сцены: всегда снимаем паузу при создании.
    this.resumeTimeAndTweens();
  }

  /** Сброс статистики боя для экрана результата и BattleResultStats. */
  private resetBattleStats(): void {
    this.battleStats = { shotsFired: 0, shotsHit: 0, damageDealt: 0 };
    this.shotHitCounted = false;
    this.pvpStats = createPvpStatsRecord();
    this.metaStats = createEmptyMetaBattleStats();
    this.metaShotDealtDamage = false;
    this.metaShotIsFirst = false;
    this.metaShotCritical = false;
    this.metaShotRicocheted = false;
    this.metaShotWeapon = null;
    this.metaShotFiredThisTurn = false;
    this.metaFuelReported = 0;
    this.metaWeaponsUsed.clear();
  }

  /** Снимает паузу Clock/TweenManager (обязательно перед scene.restart() из паузы). */
  private resumeTimeAndTweens(): void {
    this.time.paused = false;
    this.tweens.resumeAll();
    this.syncSceneTimeScale();
  }

  /** Конфиг базуки — стартовое оружие игрока и оружие ИИ; без него бой невозможен. */
  private loadWeapon(): WeaponConfig {
    const weapon = getWeaponConfig('bazooka');
    if (!weapon) {
      throw new Error('Не найден конфиг оружия "bazooka" (configs/weapons.ts).');
    }
    return weapon;
  }

  /** Активный локальный PvP-режим (конфиг матча пришёл из PvP-лобби). */
  private get isPvp(): boolean {
    return this.meta?.pvp !== undefined;
  }

  /** Конфиг текущего PvP-матча или null в кампании/legacy. */
  private get pvpConfig(): PvpMatchConfig | null {
    return this.meta?.pvp?.config ?? null;
  }

  /** Сторона, которой сейчас управляет человек (в PvP — активная, в кампании — игрок). */
  private getControlledSide(): TurnSide {
    return this.isPvp ? (this.turn?.activeSide ?? 'player') : 'player';
  }

  /** Управляет ли человек этой стороной (в PvP — обе стороны hotseat). */
  private isHumanSide(side: TurnSide): boolean {
    return this.isPvp || side === 'player';
  }

  /** Лоадаут стороны: в PvP у каждого свой, в кампании — только у игрока. */
  private getSideLoadout(side: TurnSide): BattleLoadout | null {
    const pvp = this.meta?.pvp;
    if (pvp) return side === 'player' ? pvp.player1Loadout : pvp.player2Loadout;
    return side === 'player' ? this.loadout : null;
  }

  /** Запись ростера стороны для боевого конфига оружия (уровень, мета-id). */
  private getWeaponEntryForSide(side: TurnSide, weaponId: string): LoadoutWeapon | null {
    const loadout = this.getSideLoadout(side);
    if (!loadout) return null;
    return (
      loadout.weapons.find(
        (entry) => entry.battleId === weaponId || entry.id === weaponId,
      ) ?? null
    );
  }

  private getPlayerWeaponEntry(weaponId: string): LoadoutWeapon | null {
    return this.getWeaponEntryForSide(this.isPvp ? this.getControlledSide() : 'player', weaponId);
  }

  /** Ростер оружия стороны (в PvP у каждой стороны свой танк и 6 пушек). */
  private getSideWeapons(side: TurnSide): readonly WeaponConfig[] {
    return side === 'player' ? this.playerWeapons : this.enemyWeapons;
  }

  private getSideWeapon(side: TurnSide): WeaponConfig {
    return side === 'player' ? this.playerWeapon : this.enemyWeapon;
  }

  private setSideWeapon(side: TurnSide, weapon: WeaponConfig): void {
    if (side === 'player') {
      this.playerWeapon = weapon;
    } else {
      this.enemyWeapon = weapon;
    }
  }

  private getSideAmmo(side: TurnSide): Record<string, number> {
    return side === 'player' ? this.playerAmmo : this.enemyAmmo;
  }

  private getSideAngle(side: TurnSide): number {
    return side === 'player' ? this.playerAngle : this.enemyAngle;
  }

  private setSideAngle(side: TurnSide, angle: number): void {
    if (side === 'player') {
      this.playerAngle = angle;
    } else {
      this.enemyAngle = angle;
    }
  }

  private getSidePower(side: TurnSide): number {
    return side === 'player' ? this.playerPower : this.enemyPower;
  }

  private setSidePower(side: TurnSide, power: number): void {
    if (side === 'player') {
      this.playerPower = power;
    } else {
      this.enemyPower = power;
    }
  }

  private getSideFuel(side: TurnSide): number {
    return side === 'player' ? this.playerFuel : this.enemyFuel;
  }

  private setSideFuel(side: TurnSide, fuel: number): void {
    if (side === 'player') {
      this.playerFuel = fuel;
    } else {
      this.enemyFuel = fuel;
    }
  }

  private getSideMaxFuel(side: TurnSide): number {
    return side === 'player' ? this.playerMaxFuel : this.enemyMaxFuel;
  }

  private getSideUtilities(side: TurnSide): ActiveUtility[] {
    return side === 'player' ? this.playerUtilities : this.enemyUtilities;
  }

  private setSideUtilities(side: TurnSide, utilities: ActiveUtility[]): void {
    if (side === 'player') {
      this.playerUtilities = utilities;
    } else {
      this.enemyUtilities = utilities;
    }
  }

  private getSideLastShot(side: TurnSide): LastPlayerShot | null {
    return side === 'player' ? this.lastPlayerShot : this.lastEnemyShot;
  }

  private setSideLastShot(side: TurnSide, shot: LastPlayerShot): void {
    if (side === 'player') {
      this.lastPlayerShot = shot;
    } else {
      this.lastEnemyShot = shot;
    }
  }

  /** Собирает актуальный PvP-конфиг с текущим счётом серии (для реванша/выхода). */
  private getPvpConfigWithScore(): PvpMatchConfig | null {
    const config = this.pvpConfig;
    if (!config) return null;
    const next = clonePvpConfig(config);
    next.seriesScore = { ...this.pvpSeriesScore };
    return next;
  }

  /** Наземный переходный статус стороны (в PvP обе стороны — люди). */
  private getPvpSideLabel(side: TurnSide): string {
    return side === 'player'
      ? tr('ИГРОК 1', 'PLAYER 1')
      : tr('ИГРОК 2', 'PLAYER 2');
  }

  /** Актуальные боевые модификаторы: из BattleLoadout, иначе из запроса сессии. */
  private getActiveModifiers(): BattleModifiers | null {
    if (!this.meta) return null;
    return this.loadout?.modifiers ?? this.meta.request.modifiers;
  }

  /** Танк из SVG-спрайтов SpriteFactory: корпус, башня, ствол и отдельная контактная тень. */
  private createTankView(x: number, side: TankSide, yOverride?: number): TankView {
    const surfaceY = yOverride ?? this.terrain.surfaceYAt(x);
    const pvp = this.meta?.pvp;
    const tankId = pvp
      ? side === 'player'
        ? pvp.player1Loadout.tankId
        : pvp.player2Loadout.tankId
      : side === 'player'
        ? (this.loadout?.tankId ?? this.meta?.request.tankId)
        : undefined;
    // Скин: в PvP — из лоадаута каждой стороны; в кампании — выбранный скин,
    // а при 'default' сохраняется старый золотой бонус мастерства (30 очков).
    let skin: SkinId = 'default';
    if (pvp) {
      skin = normalizeTankSkin(
        side === 'player'
          ? pvp.player1Loadout.tankSkinId
          : pvp.player2Loadout.tankSkinId,
      );
    } else if (side === 'player') {
      const loadoutSkin = normalizeTankSkin(this.loadout?.tankSkinId ?? 'default');
      skin =
        loadoutSkin !== 'default'
          ? loadoutSkin
          : this.getActiveModifiers()?.goldenSkin
            ? 'golden'
            : 'default';
    }
    const sprites = SpriteFactory.createTank(this, side, tankId, skin);
    sprites.root.setPosition(x, surfaceY);
    sprites.shadow.setPosition(x, surfaceY + TANK_FX.shadowOffsetY);
    sprites.root.rotation = this.getSlopeRotation(x);

    const tank: TankView = {
      root: sprites.root,
      body: sprites.body,
      turret: sprites.turret,
      barrel: sprites.barrel,
      shadow: sprites.shadow,
      x,
      vx: 0,
      vy: 0,
      airborne: false,
      fallPeakY: surfaceY,
      recoilKick: 0,
      dropVelocity: 0,
      targetGroundY: surfaceY,
      idlePhase: side === 'player' ? 0 : TANK_FX.enemyIdlePhase,
      landSquashTween: null,
    };
    if (skin === 'golden') {
      this.applyGoldenSkin(tank);
    } else if (skin === 'neon') {
      this.applyNeonSkin(tank);
    }
    return tank;
  }

  /** Золотой скин: тёплый тинт спрайтов и мягкое свечение позади танка. */
  private applyGoldenSkin(tank: TankView): void {
    tank.body.setTint(GOLDEN_SKIN_FX.tint);
    tank.barrel.setTint(GOLDEN_SKIN_FX.tint);
    for (const child of tank.turret.list) {
      if (child instanceof Phaser.GameObjects.Image) {
        child.setTint(GOLDEN_SKIN_FX.tint);
      }
    }
    const outer = this.add.ellipse(
      0,
      GOLDEN_SKIN_FX.glowOffsetY,
      GOLDEN_SKIN_FX.glowWidth + GOLDEN_SKIN_FX.glowOuterExtra,
      GOLDEN_SKIN_FX.glowHeight + GOLDEN_SKIN_FX.glowOuterExtra * GOLDEN_SKIN_FX.glowOuterRatio,
      GOLDEN_SKIN_FX.glowColor,
      GOLDEN_SKIN_FX.glowOuterAlpha,
    );
    const inner = this.add.ellipse(
      0,
      GOLDEN_SKIN_FX.glowOffsetY,
      GOLDEN_SKIN_FX.glowWidth,
      GOLDEN_SKIN_FX.glowHeight,
      GOLDEN_SKIN_FX.glowColor,
      GOLDEN_SKIN_FX.glowAlpha,
    );
    // Свечение добавляем первым, чтобы оно рисовалось позади корпуса и башни.
    tank.root.addAt(outer, 0);
    tank.root.addAt(inner, 0);
  }

  /** Неоновый скин: cyan/magenta свечение позади танка (без тинта спрайтов). */
  private applyNeonSkin(tank: TankView): void {
    const fx = NEON_SKIN_FX;
    const outerW = fx.glowWidth * fx.outerScale;
    const outerH = fx.glowHeight * fx.outerScale;
    const outerCyan = this.add.ellipse(
      fx.offsetX,
      fx.glowOffsetY,
      outerW,
      outerH,
      fx.cyanColor,
      fx.outerAlpha,
    );
    const outerMagenta = this.add.ellipse(
      -fx.offsetX,
      fx.glowOffsetY,
      outerW,
      outerH,
      fx.magentaColor,
      fx.outerAlpha,
    );
    const cyan = this.add.ellipse(
      fx.offsetX,
      fx.glowOffsetY,
      fx.glowWidth,
      fx.glowHeight,
      fx.cyanColor,
      fx.alpha,
    );
    const magenta = this.add.ellipse(
      -fx.offsetX,
      fx.glowOffsetY,
      fx.glowWidth,
      fx.glowHeight,
      fx.magentaColor,
      fx.alpha,
    );
    // Свечение добавляем первым, чтобы оно рисовалось позади корпуса и башни.
    tank.root.addAt(outerCyan, 0);
    tank.root.addAt(outerMagenta, 0);
    tank.root.addAt(cyan, 0);
    tank.root.addAt(magenta, 0);
  }

  /** Стартовые взрывные бочки на поверхности рельефа (SVG-спрайт). */
  private createBarrels(xs?: readonly number[]): void {
    this.barrels = [];
    const positions = xs ?? BARREL.positions.map((position) => position.x);
    for (const x of positions) {
      const y = this.terrain.surfaceYAt(x) - BARREL.height / 2;
      const root = this.createBarrelView(x, y);
      this.barrels.push({
        x,
        y,
        radius: BARREL.radius,
        alive: true,
        pending: false,
        root,
        visualTargetY: y,
        dropVelocity: 0,
      });
    }
  }

  private createBarrelView(x: number, y: number): Phaser.GameObjects.Container {
    return SpriteFactory.createBarrel(this, x, y);
  }

  /** Спавн ящика в TURN_START по расписанию (ходы 1, 3, 5, ...) и лимиту активных. */
  private spawnCrateIfDue(): void {
    if (this.turn.state !== TURN_STATE.TURN_START) return;
    if (!this.hasMechanic('crates')) return;
    if (this.isPvp) {
      this.spawnPvpCratesIfDue();
      return;
    }
    const activeCount = this.crates.filter((crate) => crate.alive).length;
    if (!shouldSpawnCrate(this.turn.turnNumber, activeCount)) return;

    const kind = pickCrateKind();
    const utilityId = kind === 'utility' ? pickUtility() : null;
    const weaponReward = kind === 'weapon' ? pickWeaponReward(CRATE.weaponRewards) : null;
    const baseX = pickCrateSpawnX();
    const activeModifiers = this.getActiveModifiers();
    const dropFactor = activeModifiers
      ? safeMultiplier(activeModifiers.crateDropDistanceMultiplier)
      : 1;
    const x =
      dropFactor === 1
        ? baseX
        : biasCrateSpawnX(
            baseX,
            this.playerTank.x,
            dropFactor,
            CRATE.spawnMinX,
            CRATE.spawnMaxX,
          );
    const crate = this.createCrateView(kind, utilityId, weaponReward, x, CRATE.spawnY, false);
    this.crates.push(crate);
    analytics.track('crate_spawned', {
      kind,
      turn: this.turn.turnNumber,
      x: Math.round(x),
      wind: this.wind,
    });
  }

  /**
   * PvP-дроп ящиков: «Ливень коробок» роняет 2 ящика каждый ход,
   * иначе — обычное расписание shouldSpawnCrate; фильтр и мимики учитываются.
   */
  private spawnPvpCratesIfDue(): void {
    const config = this.pvpConfig;
    if (!config) return;
    const filter = config.crateFilter;
    if (!hasAnyPvpCrateDrop(filter)) return;

    let count = 0;
    if (config.modifiers.crateRain) {
      count = getPvpCrateRainCount(filter);
    } else {
      const activeCount = this.crates.filter((crate) => crate.alive).length;
      if (shouldSpawnCrate(this.turn.turnNumber, activeCount)) count = 1;
    }

    for (let i = 0; i < count; i += 1) {
      const spawn = pickPvpCrateSpawn(filter);
      if (!spawn) return;
      const kind = spawn.kind;
      const mimic = spawn.mimic;
      const utilityId = !mimic && kind === 'utility' ? pickUtility() : null;
      const weaponReward =
        !mimic && kind === 'weapon' ? pickWeaponReward(CRATE.weaponRewards) : null;
      const x = pickCrateSpawnX();
      const crate = this.createCrateView(
        kind,
        utilityId,
        weaponReward,
        x,
        CRATE.spawnY,
        mimic,
      );
      this.crates.push(crate);
      analytics.track('crate_spawned', {
        kind,
        mimic,
        turn: this.turn.turnNumber,
        x: Math.round(x),
        wind: this.wind,
      });
    }
  }

  /** Ящик из SVG-спрайтов SpriteFactory: корпус по типу и купол парашюта со стропами. */
  private createCrateView(
    kind: CrateKind,
    utilityId: UtilityId | null,
    weaponReward: WeaponReward | null,
    x: number,
    y: number,
    mimic: boolean = false,
  ): CrateView {
    const sprites = SpriteFactory.createCrate(this, kind, x, y);

    return {
      kind,
      mimic,
      utilityId,
      weaponReward,
      x,
      y,
      radius: CRATE.radius,
      alive: true,
      pending: false,
      landed: false,
      root: sprites.root,
      canopy: sprites.canopy,
      visualTargetY: y,
      dropVelocity: 0,
    };
  }

  /** Падение ящиков под ветром, приземление (купол скрывается) и подбор любым живым танком. */
  private updateCrates(dt: number): void {
    for (const crate of this.crates) {
      if (!crate.alive) continue;
      if (!crate.landed) {
        const surfaceY = this.terrain.surfaceYAt(crate.x);
        stepFallingCrate(crate, dt, this.wind, surfaceY);
        crate.root.x = crate.x;
        crate.root.y = crate.y;
        crate.visualTargetY = crate.y;
        crate.dropVelocity = 0;
        if (crate.landed) {
          crate.canopy.setVisible(false);
        }
      }
      if (this.canPickupCrate(crate, 'player')) {
        this.pickupCrate(crate, 'player');
        continue;
      }
      if (this.canPickupCrate(crate, 'enemy')) {
        this.pickupCrate(crate, 'enemy');
      }
    }
  }

  /** Подбирает живой танк стороны (не в воздухе); ящик должен быть приземлён. */
  private canPickupCrate(crate: CrateView, side: TurnSide): boolean {
    if (!crate.alive || crate.pending) return false;
    if (this.getTankHp(side) <= 0 || this.getTank(side).airborne) return false;
    const center = this.getTankCenter(side);
    return isCratePicked(crate, center.x, center.y);
  }

  private pickupCrate(crate: CrateView, side: TurnSide): void {
    if (!crate.alive || crate.pending) return;
    if (this.isPvp && crate.mimic) {
      // Мимик: визуально обычный ящик, но при подборе не даёт эффект, а через
      // PVP_TUNING.mimicTrapDelayMs взрывается (по реальному delta в update).
      crate.alive = false;
      this.pendingPvPMimics.push({
        crate,
        x: crate.x,
        y: crate.y,
        owner: side,
        remainingMs: PVP_TUNING.mimicTrapDelayMs,
      });
      audio.playSfx('pickup');
      const trapX = crate.x;
      const trapY = crate.y - CRATE.height / 2 - CRATE_FX.pickupTextOffsetY;
      this.spawnPickupText(trapX, trapY, tr('ЛОВУШКА!', 'TRAP!'), '#ff6b6b');
      analytics.track('crate_picked', { kind: 'mimic', side });
      return;
    }
    crate.alive = false;
    if (!this.isPvp) {
      if (this.meta && side === 'player') {
        this.metaStats.cratesCollected += 1;
        this.emitBattleProgressEvent({ type: 'crate_collected' });
      }
    } else {
      this.pvpStats[side].cratesCollected += 1;
    }
    this.tweens.killTweensOf(crate.root);
    crate.root.destroy();
    audio.playSfx('pickup');
    const textX = crate.x;
    const textY = crate.y - CRATE.height / 2 - CRATE_FX.pickupTextOffsetY;

    if (crate.kind === 'medkit') {
      const before = this.getTankHp(side);
      const next = applyMedkit(before, this.getTankMaxHp(side), CRATE.medkitHeal);
      this.setTankHp(side, next);
      const healed = next - before;
      this.updateHud();
      this.spawnPickupText(textX, textY, `+${formatBattleNumber(healed)}`, CRATE_TEXT_COLORS.medkit);
      analytics.track('crate_picked', { kind: 'medkit', side, heal: healed });
      return;
    }

    if (crate.kind === 'weapon') {
      this.pickupWeaponReward(side, crate.weaponReward, textX, textY);
      return;
    }

    this.pickupUtilityReward(side, crate.utilityId, textX, textY);
  }

  /** Оружейный ящик: добавляет заряды награды выбранной стороне, не трогая бесконечные −1. */
  private pickupWeaponReward(
    side: TurnSide,
    reward: WeaponReward | null,
    x: number,
    y: number,
  ): void {
    if (!reward) return;
    const ammo = this.getSideAmmo(side);
    const current = ammo[reward.weaponId] ?? 0;
    if (current !== -1) {
      ammo[reward.weaponId] = Math.max(0, current) + reward.ammo;
    }
    if (side === this.getControlledSide()) {
      this.ensurePlayerWeaponAvailable();
      this.updateWeaponHud();
    }
    const weaponName = getWeaponConfig(reward.weaponId)?.name ?? reward.weaponId;
    this.spawnPickupText(
      x,
      y,
      `${weaponName.toUpperCase()} +${reward.ammo}`,
      CRATE_TEXT_COLORS.weapon,
    );
    analytics.track('crate_picked', {
      kind: 'weapon',
      side,
      weapon_id: reward.weaponId,
      ammo: reward.ammo,
    });
  }

  /** Ящик с утилитой: временный модификатор для стороны до конца её следующего хода. */
  private pickupUtilityReward(
    side: TurnSide,
    utilityId: UtilityId | null,
    x: number,
    y: number,
  ): void {
    if (!utilityId) return;
    const expiresAfterTurn = getUtilityExpiry(
      this.turn.turnNumber,
      this.turn.activeSide,
      side,
    );
    const utilities = addUtility(
      this.getSideUtilities(side),
      utilityId,
      expiresAfterTurn,
    );
    this.setSideUtilities(side, utilities);
    this.updateUtilityHud();
    this.spawnPickupText(x, y, UTILITY_PICKUP_NAMES[utilityId], CRATE_TEXT_COLORS.utility);
    analytics.track('crate_picked', {
      kind: 'utility',
      side,
      utility_id: utilityId,
      expiresAfterTurn,
    });
  }

  /** Короткий всплывающий текст подбора (пул VfxManager). */
  private spawnPickupText(x: number, y: number, text: string, color: string): void {
    this.vfx.pickupText(x, y, text, color);
  }

  /** Строка активных утилит в HUD (пустая, если ничего не активно). */
  private updateUtilityHud(): void {
    const side = this.getControlledSide();
    const names: string[] = [];
    for (const utility of this.getSideUtilities(side)) {
      if (this.turn.turnNumber <= utility.expiresAfterTurn) {
        names.push(UTILITY_HUD_NAMES[utility.id]);
      }
    }
    if (!this.isPvp && this.meta && this.metaPlayerShield > 0) {
      names.push(
        tr(
          `ЩИТ ${formatBattleNumber(Math.round(this.metaPlayerShield))}`,
          `SHIELD ${formatBattleNumber(Math.round(this.metaPlayerShield))}`,
        ),
      );
    }
    this.utilityText.setText(names.length > 0 ? names.join(' · ') : '');
  }

  /** После кратера приземлённые живые ящики садятся на новую поверхность (визуально — падением). */
  private syncCrates(): void {
    for (const crate of this.crates) {
      if (!crate.alive || !crate.landed) continue;
      const targetY = this.terrain.surfaceYAt(crate.x) - CRATE.height / 2;
      crate.y = targetY;
      crate.root.x = crate.x;
      crate.visualTargetY = targetY;
      if (targetY - crate.root.y > TANK_FX.dropThreshold) {
        // Грунт просел: root.y догонит цель с гравитацией в updateFallingObjects.
        crate.dropVelocity = 0;
      } else {
        crate.root.y = targetY;
        crate.dropVelocity = 0;
      }
    }
  }

  // --- Адаптивный viewport: размер canvas, камера, фон, HUD и оверлеи ---

  /** Зонд safe-area, фон-подложка, слушатели resize и первичная синхронизация canvas. */
  private setupViewportFoundation(): void {
    const mainCamera = this.cameras.main;
    // Цвет очистки кадра — верхнее небо биома: даже пиксель за пределами слоёв не чёрный.
    mainCamera.setBackgroundColor(toPhaserColor(this.biome.sky.skyTop));
    this.cameraController = new CameraController(mainCamera, WORLD_WIDTH / 2);
    this.createSafeProbe();
    this.createBackdrop();
    this.installCameraShakeCompensation();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleScaleResize, this);
    window.addEventListener('resize', this.onWindowResize);
    window.visualViewport?.addEventListener('resize', this.onWindowResize);
    const parent = this.game.canvas?.parentElement ?? null;
    if (parent && typeof ResizeObserver !== 'undefined') {
      this.viewportObserver = new ResizeObserver(this.onWindowResize);
      this.viewportObserver.observe(parent);
    }
    this.refreshViewportSize();
  }

  /** Скрытый DOM-зонд: читает env(safe-area-inset-*) и нативные отступы ВК (--vk-inset-*) в CSS-пикселях. */
  private createSafeProbe(): void {
    const probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-top:max(env(safe-area-inset-top,0px),var(--vk-inset-top,0px));' +
      'padding-right:max(env(safe-area-inset-right,0px),var(--vk-inset-right,0px));' +
      'padding-bottom:max(env(safe-area-inset-bottom,0px),var(--vk-inset-bottom,0px));' +
      'padding-left:max(env(safe-area-inset-left,0px),var(--vk-inset-left,0px));';
    document.body.appendChild(probe);
    this.safeProbe = probe;
  }

  private readSafeArea(): SafeAreaInsets {
    const probe = this.safeProbe;
    if (!probe) return normalizeSafeArea(undefined);
    const style = window.getComputedStyle(probe);
    return normalizeSafeArea({
      top: Number.parseFloat(style.paddingTop),
      right: Number.parseFloat(style.paddingRight),
      bottom: Number.parseFloat(style.paddingBottom),
      left: Number.parseFloat(style.paddingLeft),
    });
  }

  /** Подложка за миром: небо/кислота, закрывает поля при нестандартном соотношении сторон. */
  private createBackdrop(): void {
    const key = 'toptanks-viewport-backdrop';
    if (this.textures.exists(key)) this.textures.remove(key);
    const texture = this.textures.createCanvas(key, 16, 128);
    if (!texture) {
      throw new Error('Не удалось создать текстуру фона viewport.');
    }
    this.backdropTexture = texture;
    this.backdropImage = this.add
      .image(0, 0, key)
      .setOrigin(0, 0)
      .setDepth(DEPTH.SKY - 1);
  }

  /**
   * Фон-градиент в world-координатах: небо 0..640, выше skyTop, ниже — кислота.
   * metrics.worldTop/worldBottom — реальное окно камеры; градиент строится с запасом
   * BACKDROP_BLEED сверху и снизу, чтобы тряска камеры не открывала край подложки.
   */
  private updateBackdrop(metrics: ViewportMetrics): void {
    const bandTop = metrics.worldTop - BACKDROP_BLEED;
    const bandBottom = metrics.worldBottom + BACKDROP_BLEED;
    const worldHeight = bandBottom - bandTop;
    const ctx = this.backdropTexture.getContext();
    const width = this.backdropTexture.width;
    const height = this.backdropTexture.height;
    const skyTop = this.biome.sky.skyTop;
    const skyMid = this.biome.sky.skyMid;
    const skyBottom = this.biome.sky.skyBottom;
    const acidDeep = this.biome.liquid.deep;
    for (let row = 0; row < height; row += 1) {
      const t = (row + 0.5) / height;
      const worldY = bandTop + t * worldHeight;
      let color: string;
      if (worldY <= 0) {
        color = skyTop;
      } else if (worldY >= GAME.height) {
        color = acidDeep;
      } else {
        const ratio = worldY / GAME.height;
        color =
          ratio < 0.46
            ? mixCssColor(skyTop, skyMid, ratio / 0.46)
            : mixCssColor(skyMid, skyBottom, (ratio - 0.46) / 0.54);
      }
      ctx.fillStyle = color;
      ctx.fillRect(0, row, width, 1);
    }
    this.backdropTexture.refresh();
    this.backdropBandTop = bandTop;
    this.backdropBandBottom = bandBottom;
    this.positionBackdropFromCamera();
  }

  /** Текущий видимый прямоугольник мира по фактическому состоянию камеры. */
  private getCameraViewRect(): CameraViewRect | null {
    const camera = this.cameras?.main;
    if (!camera) return null;
    return computeCameraViewRect(
      camera.width,
      camera.height,
      camera.zoom,
      camera.scrollX,
      camera.scrollY,
    );
  }

  /**
   * Фокус базовой камеры: активный танк (на старте боя — танк игрока), но если его
   * клэмп увёл бы второй танк за край окна — ближайший фокус, где видны оба танка.
   */
  private getCameraFocusX(): number {
    const activeX =
      this.turn?.activeSide === 'enemy'
        ? (this.enemyTank?.x ?? TANK.enemyX)
        : (this.playerTank?.x ?? TANK.playerX);
    const playerX = this.playerTank?.x;
    const enemyX = this.enemyTank?.x;
    if (
      typeof playerX !== 'number' ||
      typeof enemyX !== 'number' ||
      this.playerHp <= 0 ||
      this.enemyHp <= 0
    ) {
      return activeX;
    }
    // Кадрируем обоих танков по фактической ширине базового окна (умное кадрирование по высоте).
    const viewWidth = this.viewport?.visibleWorldWidth ?? CAMERA_VIEW.width;
    return keepTanksInView(
      activeX,
      playerX,
      enemyX,
      TANK.visualHalfWidth,
      viewWidth,
      WORLD_WIDTH,
    );
  }

  /**
   * Цель слежения камеры в полёте: центроид активных снарядов и/или бомб
   * (залп ракет держится около центра веера, авиаудар — около центра зоны удара).
   */
  private getCameraProjectileFocusX(): number | null {
    let sum = 0;
    let count = 0;
    for (const projectile of this.projectiles) {
      if (Number.isFinite(projectile.x)) {
        sum += projectile.x;
        count += 1;
      }
    }
    for (const bomb of this.bombs) {
      if (Number.isFinite(bomb.x)) {
        sum += bomb.x;
        count += 1;
      }
    }
    return count > 0 ? sum / count : null;
  }

  /**
   * Кадр контроллера камеры (Спринт 2): переезды/слежение/обзор и синхронизация
   * привязанных к экрану слоёв сразу после движения камеры (ручная панорама — драгом по полю).
   */
  private updateCameraController(deltaMs: number): void {
    const controller = this.cameraController;
    if (!controller) return;
    if (this.battleEnded || this.turn.state === TURN_STATE.BATTLE_END) {
      controller.pause();
      this.syncCameraAnchoredLayers();
      return;
    }
    const safeDelta = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
    controller.update(safeDelta, {
      tankX: this.getCameraFocusX(),
      projectileX: this.getCameraProjectileFocusX(),
    });
    this.syncCameraAnchoredLayers();
  }

  /**
   * Текущие живые границы видимого окна мира пишутся в viewport-метрики:
   * экранные слои/фон/оверлеи/HUD остаются согласованными при движении и зуме камеры.
   */
  private syncLiveViewportMetrics(view: CameraViewRect): void {
    const metrics = this.viewport;
    if (!metrics) return;
    const cssWidth = Math.max(1, metrics.cssWidth);
    const cssHeight = Math.max(1, metrics.cssHeight);
    metrics.worldLeft = view.left;
    metrics.worldTop = view.top;
    metrics.worldRight = view.right;
    metrics.worldBottom = view.bottom;
    metrics.worldUnitsPerCssX = view.width / cssWidth;
    metrics.worldUnitsPerCssY = view.height / cssHeight;
  }

  private positionBackdropFromCamera(): void {
    if (!this.backdropImage) return;
    const view = this.getCameraViewRect();
    if (!view) return;
    this.backdropImage.setPosition(view.left - BACKDROP_BLEED, view.top - BACKDROP_BLEED);
    this.backdropImage.setDisplaySize(
      view.width + BACKDROP_BLEED * 2,
      view.height + BACKDROP_BLEED * 2,
    );
  }

  /**
   * Привязывает экранные слои (фон-подложку, HUD, оверлеи) к живому worldView камеры:
   * при движении/зуме/HUD остаётся прибит к экрану, а не уезжает вместе с миром.
   */
  private syncCameraAnchoredLayers(): void {
    const metrics = this.viewport;
    const view = this.getCameraViewRect();
    if (!metrics || !view) return;
    this.syncLiveViewportMetrics(view);
    // Backdrop-градиент строится под текущую видимую вертикальную полосу + запас
    // BACKDROP_BLEED на тряску: при зуме обзора полоса меняется — перекрашиваем 16×128.
    const backdropTop = view.top - BACKDROP_BLEED;
    const backdropBottom = view.bottom + BACKDROP_BLEED;
    if (
      !(
        Math.abs(backdropTop - this.backdropBandTop) <= BACKDROP_REDRAW_EPSILON_PX &&
        Math.abs(backdropBottom - this.backdropBandBottom) <= BACKDROP_REDRAW_EPSILON_PX
      )
    ) {
      this.updateBackdrop({
        ...metrics,
        worldTop: view.top,
        worldBottom: view.bottom,
      });
    } else {
      this.positionBackdropFromCamera();
    }
    if (this.hudReady && this.hudRoot) {
      this.hudRoot.setPosition(view.left, view.top);
      this.hudRoot.setScale(
        view.width / Math.max(1, metrics.cssWidth),
        view.height / Math.max(1, metrics.cssHeight),
      );
    }
    if (this.overlayStage) {
      this.applyOverlayPositions(view, metrics, this.overlayStage);
    }
  }

  /** Позиционирует оверлеи/результат в world-координатах так, чтобы они были прибиты к экрану. */
  private applyOverlayPositions(
    view: CameraViewRect,
    metrics: ViewportMetrics,
    stage: OverlayStageLayout,
  ): void {
    const cssWidth = Math.max(1, metrics.cssWidth);
    const cssHeight = Math.max(1, metrics.cssHeight);
    const worldScaleX = view.width / cssWidth;
    const worldScaleY = view.height / cssHeight;
    const baseX = view.left + stage.offsetX * worldScaleX;
    const baseY = view.top + stage.offsetY * worldScaleY;
    const rootScaleX = stage.scale * worldScaleX;
    const rootScaleY = stage.scale * worldScaleY;
    const layers = [this.menuOverlay, this.pauseOverlay, this.settingsOverlay];
    for (const layer of layers) {
      if (!layer) continue;
      layer.root.setPosition(baseX, baseY);
      layer.root.setScale(rootScaleX, rootScaleY);
    }
    if (this.resultLayer) {
      this.resultLayer.setPosition(baseX, baseY);
      this.resultLayer.setScale(rootScaleX, rootScaleY);
    }
    if (this.pvpResultLayer) {
      this.pvpResultLayer.setPosition(baseX, baseY);
      this.pvpResultLayer.setScale(rootScaleX, rootScaleY);
    }
  }

  /**
   * Phaser Shake умножает смещение на camera.width и zoom²; при zoom камеры > 1
   * компенсируем интенсивность, чтобы тряска оставалась той же долей экрана.
   */
  private installCameraShakeCompensation(): void {
    const camera = this.cameras.main;
    const nativeShake = camera.shake.bind(camera);
    camera.shake = (
      duration?: number,
      intensity?: number | Phaser.Math.Vector2,
      force?: boolean,
      callback?: Function,
      context?: any,
    ): Phaser.Cameras.Scene2D.Camera => {
      const zoom = Math.max(0.0001, camera.zoom);
      const factor = 1 / (zoom * zoom);
      let scaled: number | Phaser.Math.Vector2 | undefined;
      if (typeof intensity === 'number') {
        scaled = intensity * factor;
      } else if (intensity) {
        scaled = new Phaser.Math.Vector2(intensity.x * factor, intensity.y * factor);
      }
      return nativeShake(duration, scaled, force, callback, context);
    };
  }

  private handleScaleResize(): void {
    this.applyViewportLayout();
  }

  /** Пересчитывает размер canvas (CSS-размер × адаптивный DPR) и синхронизирует раскладку. */
  private refreshViewportSize(): void {
    if (!this.game || !this.scale) return;
    const canvas = this.game.canvas;
    const parent = canvas?.parentElement ?? null;
    const rect = parent?.getBoundingClientRect();
    const cssWidth = rect && rect.width > 0 ? rect.width : window.innerWidth;
    const cssHeight = rect && rect.height > 0 ? rect.height : window.innerHeight;
    const dpr = clampRenderDpr(window.devicePixelRatio || 1, cssWidth, cssHeight);
    const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
    const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));
    const changed =
      this.scale.width !== pixelWidth || this.scale.height !== pixelHeight;
    this.scale.zoom = 1 / dpr;
    if (changed) {
      // Scale.NONE: resize меняет буфер canvas и вызывает RESIZE → applyViewportLayout.
      this.scale.resize(pixelWidth, pixelHeight);
    } else {
      this.applyViewportLayout();
    }
  }

  private applyViewportLayout(): void {
    if (!this.game || !this.cameras?.main) return;
    const canvas = this.game.canvas;
    const rect = canvas.getBoundingClientRect();
    let cssWidth = rect.width;
    let cssHeight = rect.height;
    if (!(cssWidth > 0 && cssHeight > 0)) {
      cssWidth = window.innerWidth;
      cssHeight = window.innerHeight;
    }
    const metrics = computeViewportMetricsFromPixels(
      cssWidth,
      cssHeight,
      Math.max(1, canvas.width),
      Math.max(1, canvas.height),
      this.getCameraFocusX(),
    );
    this.viewport = metrics;

    const camera = this.cameras.main;
    if (camera.width !== metrics.pixelWidth || camera.height !== metrics.pixelHeight) {
      camera.setSize(metrics.pixelWidth, metrics.pixelHeight);
    }
    // Камера-контроллер сохраняет фокус/режим/обзор, пересчитывая zoom и границы под resize.
    this.cameraController?.setViewport(metrics);
    this.cameraController?.setZoomImpulseFactor(this.currentZoomImpulseFactor());
    const liveView = this.getCameraViewRect();
    if (liveView) this.syncLiveViewportMetrics(liveView);
    this.resetBackgroundParallaxBaseline();
    this.updateBackdrop(metrics);
    this.safeArea = this.readSafeArea();
    this.updateHudForViewport(metrics);
    this.updateOverlayStageLayout(metrics);
    this.updateWorldTextResolution(metrics);
    this.syncCameraAnchoredLayers();
  }

  /**
   * BackgroundRenderer запоминает scroll камеры в конструкторе; при resize scroll меняется.
   * Базой параллакса всегда считаем крайнее левое окно мира (worldView.left = 0),
   * чтобы слои холмов перекрывали всё окно при любом фокусе камеры [0, WORLD_WIDTH].
   */
  private resetBackgroundParallaxBaseline(): void {
    if (!this.background) return;
    const camera = this.cameras.main;
    const bg = this.background as unknown as { baseScrollX: number; baseScrollY: number };
    const zoom = Number.isFinite(camera.zoom) && camera.zoom > 0 ? camera.zoom : 1;
    // scrollX крайнего левого окна (worldView.left = 0) при текущей ширине окна камеры.
    bg.baseScrollX = (camera.width / zoom) / 2 - camera.width / 2;
    bg.baseScrollY = camera.scrollY;
  }

  private computeCurrentHudLayout(): HudLayout {
    const metrics = this.viewport;
    return computeHudLayout({
      cssWidth: metrics?.cssWidth ?? window.innerWidth,
      cssHeight: metrics?.cssHeight ?? window.innerHeight,
      safe: this.safeArea,
      touch: isCoarsePointer(),
      weaponRows: this.getPlayerWeaponRowCount(),
      visibleWorldWidth: metrics?.visibleWorldWidth ?? CAMERA_VIEW.width,
      boosterCount: this.getHudBoosterCount(),
    });
  }

  /** Сколько иконок бустеров реально показано в верхнем левом углу HUD (для раскладки топлива). */
  private getHudBoosterCount(): number {
    if (this.isPvp || !this.meta) return 0;
    return this.loadout?.activeBoosters.length ?? 0;
  }

  /** Число строк селектора: открытые пушки танка в мете, 3 базовые в legacy. */
  private getPlayerWeaponRowCount(): number {
    return Math.max(
      1,
      this.playerWeapons.length,
      this.isPvp ? this.enemyWeapons.length : 0,
    );
  }

  private hudScaleKey(): string {
    return `${this.hud.scale.toFixed(3)}|${this.hud.controlScale.toFixed(3)}|${this.hud.chromeIconButtons ? 'icons' : 'text'}|${this.hud.pauseWidth.toFixed(2)}|${this.hud.viewButtonWidth.toFixed(2)}`;
  }

  private updateHudForViewport(metrics: ViewportMetrics): void {
    if (!this.hudReady || !this.hudRoot) return;
    this.hud = computeHudLayout({
      cssWidth: metrics.cssWidth,
      cssHeight: metrics.cssHeight,
      safe: this.safeArea,
      touch: isCoarsePointer(),
      weaponRows: this.getPlayerWeaponRowCount(),
      visibleWorldWidth: metrics.visibleWorldWidth,
      boosterCount: this.getHudBoosterCount(),
    });
    this.applyHudLayout();
  }

  /** Перестраивает и перерисовывает боевой HUD под актуальную раскладку L. */
  private applyHudLayout(): void {
    if (!this.hudReady || !this.hudRoot) return;
    const L = this.hud;
    const key = this.hudScaleKey();
    if (key !== this.hudWidgetKey) {
      this.hudWidgetKey = key;
      this.rebuildHudPills();
      this.rebuildHudButtons();
      this.rebuildStrikeHudWidgets();
    }

    this.hudPillCenter?.root.setPosition(L.centerX, L.centerPillY);
    this.hudPillAngle?.root.setPosition(L.anglePillX, L.aimPillY);
    this.hudPillPower?.root.setPosition(L.powerPillX, L.aimPillY);
    this.hudPillFuel?.setSize(L.fuelPillWidth, L.fuelHeight);
    this.hudPillFuel?.root.setPosition(L.fuelPillX, L.fuelY);

    this.hpLabelLeftText.setPosition(L.hpLeftX, L.hpLabelY).setFontSize(L.hpLabelSize);
    this.hpLabelRightText
      .setPosition(L.hpRightX + L.hpBarWidth, L.hpLabelY)
      .setFontSize(L.hpLabelSize);
    this.statusText.setPosition(L.centerX, L.statusY);
    this.refreshStatus();
    this.windText.setPosition(L.windCenterX, L.windTextY).setFontSize(L.windTextSize);
    this.utilityText.setPosition(L.hpLeftX, L.utilityY).setFontSize(L.utilitySize);
    this.angleText.setPosition(L.anglePillX, L.aimValueY);
    this.powerText.setPosition(L.powerPillX, L.aimValueY);
    this.angleLabelText.setPosition(L.anglePillX, L.aimLabelY);
    this.powerLabelText.setPosition(L.powerPillX, L.aimLabelY);
    this.applyAimHudTextStyle();
    this.layoutAngleDegree();
    this.fuelIcon
      .setPosition(L.fuelIconX, L.fuelIconY)
      .setDisplaySize(L.fuelIconSize, L.fuelIconSize);
    this.fuelLabelText
      .setPosition(L.fuelLabelX, L.fuelLabelY)
      .setFontSize(L.fuelLabelSize)
      .setVisible(!L.fuelCompact);
    this.fuelValueText
      .setPosition(L.fuelValueX, L.fuelValueY)
      .setFontSize(L.fuelValueSize);

    // Кнопки HUD тоже переставляются при resize (включая смену safe-area без смены scale).
    this.pauseButton3D?.setPosition(L.pauseX, L.pauseY);
    this.fireButton3D?.setPosition(L.fireX, L.fireY);
    this.viewButton3D?.setPosition(L.viewButtonX, L.viewButtonY);
    this.leftStickGraphics?.setPosition(L.leftStickX, L.leftStickY);
    this.rightStickGraphics?.setPosition(L.rightStickX, L.rightStickY);
    this.strikeHudPill?.setSize(L.strikePanelWidth, L.strikePanelHeight);
    this.strikeHudPill?.root.setPosition(L.strikePanelX, L.strikePanelY);
    this.strikeCounterText
      ?.setPosition(L.strikeCounterX, L.strikeCounterY)
      .setFontSize(L.strikeCounterSize);
    this.strikeUndoButton3D?.setPosition(L.strikeUndoX, L.strikeUndoY);
    this.strikeClearButton3D?.setPosition(L.strikeClearX, L.strikeClearY);

    this.layoutWeaponToggle();
    this.layoutWeaponSelector();
    this.layoutBoosterHud();
    this.updateWeaponHud();
    this.drawHpBars();
    this.updateWindHud();
    this.updateFuelHud();
    this.updateTurnTimerHud();
    this.drawPowerScaleHud();
    this.updatePvpSeriesHud();
    if (this.pvpBannerState) this.drawPvpBannerFrame();
    this.updateStickVisuals();
    this.syncStrikeHud();
    if (this.strikeDrag?.touch) this.updateStrikeTouchHint();
    this.refreshTutorialOverlay();
    this.applyTextResolutionTo(this.hudRoot, this.desiredHudTextResolution());
  }

  /** Стилизует тексты УГОЛ/СИЛА под текущую раскладку: Rubik 900/800, обводка, тень, трекинг. */
  private applyAimHudTextStyle(): void {
    const L = this.hud;
    // На узкой пилюле (360×640) не расширяем текст, чтобы EN-подписи не выходили за край.
    const compact = L.aimPillWidth < AIM_HUD_TEXT.wideBoostMinPillWidth;
    const valueBoost =
      !compact && L.aimValueSize <= AIM_HUD_TEXT.valueBoostMaxBaseSize
        ? AIM_HUD_TEXT.valueBoostSize
        : 0;
    const labelSize =
      L.aimPillWidth >= AIM_HUD_TEXT.labelMinSizePillWidth
        ? Math.max(L.aimLabelSize, AIM_HUD_TEXT.labelMinSize)
        : L.aimLabelSize;
    const valueTracking = compact
      ? 0
      : Math.round(AIM_HUD_TEXT.valueLetterSpacing * L.controlScale * 10) / 10;
    const labelTracking = compact
      ? 0
      : Math.round(AIM_HUD_TEXT.labelLetterSpacing * L.controlScale * 10) / 10;
    const valueStrokeThickness = Math.max(
      AIM_HUD_TEXT.valueMinStrokeThickness,
      Math.round(AIM_HUD_TEXT.valueStrokeThickness * L.controlScale),
    );
    const valueScaleX = compact ? 1 : AIM_HUD_TEXT.valueScaleX;
    const labelScaleX = compact ? 1 : AIM_HUD_TEXT.labelScaleX;

    for (const text of [this.angleText, this.powerText, this.angleDegreeText]) {
      text
        .setFontSize(L.aimValueSize + valueBoost)
        .setLetterSpacing(valueTracking)
        .setStroke(AIM_HUD_TEXT.valueStroke, valueStrokeThickness)
        .setScale(valueScaleX, 1);
    }
    for (const text of [this.angleLabelText, this.powerLabelText]) {
      text
        .setFontSize(labelSize)
        .setLetterSpacing(labelTracking)
        .setShadow(
          0,
          AIM_HUD_TEXT.labelShadowOffsetY,
          AIM_HUD_TEXT.labelShadowColor,
          AIM_HUD_TEXT.labelShadowBlur,
        )
        .setScale(labelScaleX, 1);
    }
  }

  /**
   * Ставит «°» отдельным текстом сразу справа от фактического правого края цифр,
   * не сдвигая их центр. На сверхузкой пилюле сжимает по X только знак, не цифры.
   */
  private layoutAngleDegree(): void {
    const L = this.hud;
    if (!L || !this.angleDegreeText) return;
    const gap = AIM_HUD_TEXT.degreeGap * L.controlScale;
    const degreeLeft = this.angleText.x + this.angleText.displayWidth / 2 + gap;
    const pillRight =
      L.anglePillX + L.aimPillWidth / 2 - AIM_HUD_TEXT.degreePillInset * L.controlScale;
    const baseScaleX = this.angleText.scaleX;
    const naturalWidth = this.angleDegreeText.width * baseScaleX;
    const available = pillRight - degreeLeft;
    const fit =
      naturalWidth > 0 && available < naturalWidth
        ? Math.max(0, available / naturalWidth)
        : 1;
    this.angleDegreeText.setScale(baseScaleX * fit, 1);
    this.angleDegreeText.setPosition(degreeLeft, this.angleText.y);
  }

  private desiredHudTextResolution(): number {
    return Math.max(1, Math.min(2, Math.ceil(this.viewport?.dpr ?? 1)));
  }

  private rebuildHudPills(): void {
    const L = this.hud;
    this.hudPillCenter?.destroy();
    this.hudPillAngle?.destroy();
    this.hudPillPower?.destroy();
    this.hudPillFuel?.destroy();
    const center = createPill(this, {
      x: L.centerX,
      y: L.centerPillY,
      width: L.centerPillWidth,
      height: L.centerPillHeight,
      radius: L.centerPillRadius,
    });
    const angle = createPill(this, {
      x: L.anglePillX,
      y: L.aimPillY,
      width: L.aimPillWidth,
      height: L.aimPillHeight,
      radius: L.aimPillRadius,
      fill: UI.fuelPanel,
    });
    const power = createPill(this, {
      x: L.powerPillX,
      y: L.aimPillY,
      width: L.aimPillWidth,
      height: L.aimPillHeight,
      radius: L.aimPillRadius,
      fill: UI.fuelPanel,
    });
    const fuel = createPill(this, {
      x: L.fuelPillX,
      y: L.fuelY,
      width: L.fuelPillWidth,
      height: L.fuelHeight,
      radius: L.fuelPillRadius,
      fill: UI.fuelPanel,
    });
    const pills = [center, angle, power, fuel];
    pills.forEach((pill, index) => {
      this.hudRoot.addAt(pill.root, Math.min(index, this.hudRoot.length));
    });
    this.hudPillCenter = center;
    this.hudPillAngle = angle;
    this.hudPillPower = power;
    this.hudPillFuel = fuel;
  }

  private rebuildHudButtons(): void {
    const L = this.hud;
    this.pauseButton3D?.destroy();
    this.fireButton3D?.destroy();
    this.viewButton3D?.destroy();
    this.resetCameraGestures();
    this.destroyVirtualSticks();

    const iconChrome = L.chromeIconButtons;
    this.pauseButton3D = create3DButton(this, {
      x: L.pauseX,
      y: L.pauseY,
      width: L.pauseWidth,
      height: L.pauseHeight,
      radius: L.pauseRadius,
      label: iconChrome ? undefined : tr('ПАУЗА', 'PAUSE'),
      glyph: iconChrome ? 'pause' : undefined,
      fontSize: L.pauseFontSize,
      scheme: 'secondary',
      onClick: () => {
        if (this.mode === 'playing' && this.turn.state !== TURN_STATE.BATTLE_END) {
          this.openPause();
        }
      },
    });
    this.fireButton3D = create3DButton(this, {
      x: L.fireX,
      y: L.fireY,
      width: L.fireWidth,
      height: L.fireHeight,
      radius: L.fireRadius,
      label: tr('ОГОНЬ!', 'FIRE!'),
      fontSize: L.fireFontSize,
      scheme: 'fireAction',
      enabled: this.fireButtonEnabled,
      onClick: () => {
        if (this.isPlayerControl()) this.launchShot(this.turn.activeSide);
      },
    });
    this.viewButton3D = create3DButton(this, {
      x: L.viewButtonX,
      y: L.viewButtonY,
      width: L.viewButtonWidth,
      height: L.viewButtonHeight,
      radius: L.viewButtonRadius,
      label: iconChrome ? undefined : tr('ОБЗОР', 'OVERVIEW'),
      glyph: iconChrome ? 'overview' : undefined,
      fontSize: L.viewButtonFontSize,
      scheme: 'secondary',
      onClick: () => {
        if (this.triggerCameraOverview()) this.playUiClick();
      },
    });
    this.suppressAimForHudButton(this.pauseButton3D);
    this.suppressAimForHudButton(this.fireButton3D);
    this.suppressAimForHudButton(this.viewButton3D);
    this.hudRoot.add([
      this.pauseButton3D.root,
      this.fireButton3D.root,
      this.viewButton3D.root,
    ]);
    this.createVirtualSticks();
    if (this.weaponSelectorBackdrop) {
      this.hudRoot.bringToTop(this.weaponSelectorBackdrop);
    }
    if (this.weaponSelectorRoot) {
      this.hudRoot.bringToTop(this.weaponSelectorRoot);
    }
    if (this.pvpBannerRoot) {
      this.hudRoot.bringToTop(this.pvpBannerRoot);
    }
    this.fireButtonReadyCache = null;
    this.fireButtonLabelCache = '';
    this.refreshFireButton();
  }

  // --- HUD ручного наведения вертикального удара -----------------------------

  /** Создаёт слой счётчика/кнопок режима наведения и плавающую touch-подсказку. */
  private createStrikeHud(): void {
    if (!this.hudRoot || !this.hud) return;
    this.rebuildStrikeHudWidgets();
    const hintRoot = this.add.container(0, 0).setVisible(false);
    const hintBg = this.add.graphics();
    const hintText = this.add
      .text(0, 0, '', textStyle(STRIKE_TARGETING.touchHintFontSizeCss, UI.textLight))
      .setOrigin(0.5, 0.5);
    hintRoot.add([hintBg, hintText]);
    this.hudRoot.add(hintRoot);
    this.strikeTouchHintRoot = hintRoot;
    this.strikeTouchHintBg = hintBg;
    this.strikeTouchHintText = hintText;
  }

  /** Пересоздаёт панель/счётчик/кнопки ОТМЕНА и СБРОС под текущую раскладку L. */
  private rebuildStrikeHudWidgets(): void {
    if (!this.hudRoot || !this.hud) return;
    const L = this.hud;
    this.strikeHudRoot?.destroy(true);
    this.strikeHudRoot = null;
    this.strikeHudPill = null;
    this.strikeCounterText = null;
    this.strikeUndoButton3D = null;
    this.strikeClearButton3D = null;

    const root = this.add.container(0, 0).setVisible(false);
    this.hudRoot.add(root);
    const pill = createPill(this, {
      x: L.strikePanelX,
      y: L.strikePanelY,
      width: L.strikePanelWidth,
      height: L.strikePanelHeight,
      radius: L.strikePanelRadius,
      fill: UI.fuelPanel,
    });
    root.add(pill.root);
    const counter = this.add
      .text(
        L.strikeCounterX,
        L.strikeCounterY,
        '',
        textStyle(L.strikeCounterSize, UI.textLight, { fontStyle: '800' }),
      )
      .setOrigin(0.5, 0.5);
    root.add(counter);
    const undo = create3DButton(this, {
      x: L.strikeUndoX,
      y: L.strikeUndoY,
      width: L.strikeButtonWidth,
      height: L.strikeButtonHeight,
      radius: L.strikeButtonRadius,
      label: tr('ОТМЕНА', 'UNDO'),
      fontSize: L.strikeButtonFontSize,
      scheme: 'secondary',
      onClick: () => this.undoStrikePoint(),
    });
    const clear = create3DButton(this, {
      x: L.strikeClearX,
      y: L.strikeClearY,
      width: L.strikeButtonWidth,
      height: L.strikeButtonHeight,
      radius: L.strikeButtonRadius,
      label: tr('СБРОС', 'CLEAR'),
      fontSize: L.strikeButtonFontSize,
      scheme: 'secondary',
      onClick: () => this.clearStrikePoints(),
    });
    this.suppressAimForHudButton(undo);
    this.suppressAimForHudButton(clear);
    undo.setEnabled(false);
    clear.setEnabled(false);
    root.add([undo.root, clear.root]);
    this.strikeHudRoot = root;
    this.strikeHudPill = pill;
    this.strikeCounterText = counter;
    this.strikeUndoButton3D = undo;
    this.strikeClearButton3D = clear;
    if (this.strikeTouchHintRoot) {
      this.hudRoot.bringToTop(this.strikeTouchHintRoot);
    }
    this.refreshFireButton();
  }

  /**
   * Единая синхронизация видимости HUD режима наведения: скрывает стики, пилюли
   * УГОЛ/СИЛА, шкалу силы и ghost-прицел, показывает счётчик и обновляет кнопки.
   */
  private syncStrikeHud(): void {
    if (!this.hudReady || !this.hudRoot || !this.hud) return;
    const active = this.isStrikeTargetingActive();
    const weapon = this.getSideWeapon(this.getControlledSide());
    const vertical = isVerticalStrikeBehavior(weapon.behavior);
    const limit = vertical ? getStrikePointCount(weapon) : 0;
    const count = this.strikePoints.length;

    this.leftStickGraphics?.setVisible(!active);
    this.rightStickGraphics?.setVisible(!active);
    this.hudPillAngle?.setVisible(!active);
    this.hudPillPower?.setVisible(!active);
    this.angleText?.setVisible(!active);
    this.angleDegreeText?.setVisible(!active);
    this.powerText?.setVisible(!active);
    this.angleLabelText?.setVisible(!active);
    this.powerLabelText?.setVisible(!active);
    this.powerGhostGraphics?.setVisible(!active);
    if (active) this.powerGhostGraphics?.clear();
    this.strikeHudRoot?.setVisible(active);

    if (active) {
      const text = tr(
        `ТОЧКИ УДАРА: ${count} / ${limit}`,
        `STRIKE POINTS: ${count} / ${limit}`,
      );
      if (this.strikeCounterText) {
        if (this.strikeCounterText.text !== text) this.strikeCounterText.setText(text);
        this.strikeCounterText.setColor(count >= limit ? UI.gold : UI.textLight);
      }
      const canUndo = count > 0;
      this.strikeUndoButton3D?.setEnabled(canUndo);
      this.strikeClearButton3D?.setEnabled(canUndo);
      if (!this.strikeDrag || !this.strikeDrag.touch) this.hideStrikeTouchHint();
    } else {
      this.strikeUndoButton3D?.setEnabled(false);
      this.strikeClearButton3D?.setEnabled(false);
      this.hideStrikeTouchHint();
      if (this.strikeTargets.length === 0) this.hideStrikeBadges();
    }
    this.refreshFireButton();
  }

  /** Кнопка ОГОНЬ!/УДАР!: в режиме наведения активна только при полном наборе точек. */
  private refreshFireButton(): void {
    const active = this.isStrikeTargetingActive();
    let ready = this.fireButtonEnabled;
    if (ready && active) {
      const weapon = this.getSideWeapon(this.getControlledSide());
      ready = this.strikePoints.length === getStrikePointCount(weapon);
    }
    const label = active ? tr('УДАР!', 'STRIKE!') : tr('ОГОНЬ!', 'FIRE!');
    if (this.fireButton3D) {
      if (this.fireButtonReadyCache !== ready) {
        this.fireButtonReadyCache = ready;
        this.fireButton3D.setEnabled(ready);
      }
      if (this.fireButtonLabelCache !== label) {
        this.fireButtonLabelCache = label;
        this.fireButton3D.setLabel(label);
      }
    }
  }

  /** Размер интерактивного прямоугольника и его хитбокса (Phaser Shape input). */
  private resizeHitArea(
    rect: Phaser.GameObjects.Rectangle,
    width: number,
    height: number,
  ): void {
    rect.setSize(width, height);
    const hit = rect.input?.hitArea;
    if (hit instanceof Phaser.Geom.Rectangle) {
      hit.setSize(width, height);
    }
  }

  /** Позиционирует кнопку выбора оружия: скрим, стрелки, квадратная иконка и бейдж. */
  private layoutWeaponToggle(): void {
    if (!this.weaponToggleRoot) return;
    const L = this.hud;
    this.weaponToggleRoot.setPosition(L.weaponToggleX, L.weaponToggleY);
    this.weaponToggleArrowIcon
      .setPosition(L.weaponToggleArrowOffsetX, L.weaponToggleArrowOffsetY)
      .setDisplaySize(L.weaponToggleArrowSize, L.weaponToggleArrowSize);
    this.weaponToggleIcon
      ?.setPosition(L.weaponToggleIconOffsetX, L.weaponToggleIconOffsetY)
      .setDisplaySize(L.weaponToggleIconSize, L.weaponToggleIconSize);
    this.weaponToggleAmmoText
      .setPosition(L.weaponToggleBadgeOffsetX, L.weaponToggleBadgeOffsetY)
      .setFontSize(L.weaponToggleBadgeFontSize);
    this.resizeHitArea(this.weaponToggleHitArea, L.weaponToggleWidth, L.weaponToggleHeight);
  }

  /** Позиции выезжающей справа панели, заголовка и карточек оружия под текущий экран. */
  private layoutWeaponSelector(): void {
    if (!this.weaponSelectorRoot || !this.weaponSelectorPanel || !this.weaponSelectorTitle) {
      return;
    }
    const L = this.hud;
    this.drawWeaponSelectorPanel(
      this.weaponSelectorPanel,
      L.selectorWidth,
      L.selectorHeight,
      L.selectorRadius,
    );
    this.weaponSelectorTitle
      .setPosition(
        -L.selectorWidth / 2 + L.selectorPadding,
        -L.selectorHeight / 2 + L.selectorPadding + L.selectorHeaderHeight / 2,
      )
      .setFontSize(L.selectorTitleSize);
    this.resizeHitArea(this.weaponSelectorHitArea, L.selectorWidth, L.selectorHeight);

    const rowWidth = L.selectorRowWidth;
    const rowHeight = L.selectorRowHeight;
    const iconSize = L.selectorIconSize;
    const iconX = -rowWidth / 2 + L.selectorRowPadding + iconSize / 2;
    const nameX = iconX + iconSize / 2 + L.selectorTextGap;
    const firstRowTop =
      -L.selectorHeight / 2 + L.selectorPadding + L.selectorHeaderHeight;
    const firstRowY = firstRowTop + rowHeight / 2;
    const nameLineHeight = L.selectorNameSize * 1.2;
    const textBlockHeight = nameLineHeight + L.selectorStarSize;

    this.weaponSelectorRows.forEach((row, index) => {
      const rowY = firstRowY + index * (rowHeight + L.selectorRowGap);
      row.width = rowWidth;
      row.height = rowHeight;
      row.rowY = rowY;
      row.iconX = iconX;
      row.nameX = nameX;
      row.nameY = rowY - textBlockHeight / 2 + nameLineHeight / 2;
      row.starsX = nameX;
      row.starsY = rowY - textBlockHeight / 2 + nameLineHeight + L.selectorStarSize / 2;
      row.background.setPosition(0, rowY);
      row.stars.setPosition(0, 0);
      row.icon.setPosition(iconX, rowY).setDisplaySize(iconSize, iconSize);
      row.nameText.setPosition(nameX, row.nameY).setFontSize(L.selectorNameSize);
      row.statusText.setPosition(0, rowY).setFontSize(L.selectorStatusSize);
      this.resizeHitArea(row.hitArea, rowWidth, rowHeight);
      row.hitArea.setPosition(0, rowY);
    });

    if (this.weaponSelectorBackdrop) {
      this.weaponSelectorBackdrop.setPosition(L.cssWidth / 2, L.cssHeight / 2);
      this.resizeHitArea(this.weaponSelectorBackdrop, L.cssWidth, L.cssHeight);
    }
    this.applyWeaponSelectorTransform();
  }

  private updateOverlayStageLayout(metrics: ViewportMetrics): void {
    if (!this.menuOverlay || !this.pauseOverlay || !this.settingsOverlay) return;
    const stage = computeOverlayStageLayout(
      metrics.cssWidth,
      metrics.cssHeight,
      this.safeArea,
    );
    this.overlayStage = stage;
    const view = this.getCameraViewRect() ?? {
      left: metrics.worldLeft,
      top: metrics.worldTop,
      right: metrics.worldRight,
      bottom: metrics.worldBottom,
      width: metrics.worldRight - metrics.worldLeft,
      height: metrics.worldBottom - metrics.worldTop,
    };
    this.applyOverlayPositions(view, metrics, stage);
    const layers = [this.menuOverlay, this.pauseOverlay, this.settingsOverlay];
    for (const layer of layers) {
      this.drawOverlayShade(layer.shade, layer.shadeAlpha, stage);
    }
    if (this.resultLayer) {
      if (this.resultShadeGraphics) {
        this.drawOverlayShade(this.resultShadeGraphics, RESULT_UI.shadeAlpha, stage);
      }
      this.applyTextResolutionTo(
        this.resultLayer,
        this.desiredOverlayTextResolution(stage, metrics),
      );
    }
    if (this.pvpResultLayer) {
      if (this.pvpResultShade) {
        this.drawOverlayShade(this.pvpResultShade, PVP_RESULT_UI.shadeAlpha, stage);
      }
      this.applyTextResolutionTo(
        this.pvpResultLayer,
        this.desiredOverlayTextResolution(stage, metrics),
      );
    }
    const res = this.desiredOverlayTextResolution(stage, metrics);
    for (const layer of layers) {
      this.applyTextResolutionTo(layer.root, res);
    }
    this.syncOverlayKeyboardHints();
  }

  /** Клавиатурные подсказки оверлеев скрываем на сенсорных устройствах. */
  private syncOverlayKeyboardHints(): void {
    const visible = !isCoarsePointer();
    this.menuHintText?.setVisible(visible);
    this.pauseHintText?.setVisible(visible);
    this.settingsHintText?.setVisible(visible);
  }

  private desiredOverlayTextResolution(
    stage: OverlayStageLayout,
    metrics: ViewportMetrics,
  ): number {
    const backingPerCss = Math.max(
      metrics.pixelWidth / metrics.cssWidth,
      metrics.pixelHeight / metrics.cssHeight,
    );
    return Math.max(1, Math.min(4, Math.ceil(stage.scale * backingPerCss - 0.01)));
  }

  private drawOverlayShade(
    g: Phaser.GameObjects.Graphics,
    alpha: number,
    stage: OverlayStageLayout,
  ): void {
    g.clear();
    g.fillStyle(toPhaserColor(UI.hpBack), alpha);
    g.fillRect(stage.coverLeft, stage.coverTop, stage.coverWidth, stage.coverHeight);
  }

  private applyTextResolutionTo(root: Phaser.GameObjects.Container, resolution: number): void {
    for (const child of root.list) {
      if (child instanceof Phaser.GameObjects.Text) {
        if (child.style.resolution !== resolution) {
          child.setResolution(resolution);
        }
      } else if (child instanceof Phaser.GameObjects.Container) {
        this.applyTextResolutionTo(child, resolution);
      }
    }
  }

  private desiredWorldTextResolution(): number {
    return Math.max(1, Math.min(4, Math.ceil((this.viewport?.zoom ?? 1) - 0.01)));
  }

  /** Мировые тексты (всплывающий урон/подбор) тоже масштабируются камерой — держим их чёткими. */
  private updateWorldTextResolution(_metrics: ViewportMetrics): void {
    const resolution = this.desiredWorldTextResolution();
    for (const child of this.children.list) {
      if (child instanceof Phaser.GameObjects.Text && child.style.resolution !== resolution) {
        child.setResolution(resolution);
      }
    }
  }

  private createHud(): void {
    this.hud = this.computeCurrentHudLayout();
    const L = this.hud;
    this.hudRoot = this.add.container(0, 0).setDepth(DEPTH.HUD_BACK);
    this.hudReady = false;

    // Таблетки-подложки создаются первыми (нижний слой HUD).
    this.rebuildHudPills();

    this.hpGraphics = this.add.graphics();
    this.windGraphics = this.add.graphics();
    this.fuelGraphics = this.add.graphics();
    this.turnTimerGraphics = this.add.graphics();
    this.powerGhostGraphics = this.add.graphics();
    this.hudRoot.add([
      this.hpGraphics,
      this.windGraphics,
      this.fuelGraphics,
      this.turnTimerGraphics,
      this.powerGhostGraphics,
    ]);

    // Подписи сторон под HP-полосами (без числовых значений HP).
    this.hpLabelLeftText = this.add.text(
      L.hpLeftX,
      L.hpLabelY,
      this.isPvp ? tr('ИГРОК 1', 'PLAYER 1') : tr('ВЫ', 'YOU'),
      textStyle(L.hpLabelSize, this.isPvp ? PVP_COLORS.p1Css : UI.textMuted),
    );
    this.hpLabelRightText = this.add
      .text(
        L.hpRightX + L.hpBarWidth,
        L.hpLabelY,
        this.isPvp ? tr('ИГРОК 2', 'PLAYER 2') : tr('ПРОТИВНИК', 'ENEMY'),
        textStyle(L.hpLabelSize, this.isPvp ? PVP_COLORS.p2Css : UI.textMuted),
      )
      .setOrigin(1, 0);

    this.statusText = this.add
      .text(L.centerX, L.statusY, '', textStyle(L.statusSize, UI.textLight))
      .setOrigin(0.5, 0.5);
    this.windText = this.add
      .text(
        L.windCenterX,
        L.windTextY,
        '',
        textStyle(L.windTextSize, UI.textLight, {
          stroke: WIND_HUD.textStroke,
          strokeThickness: Math.max(2, Math.round(WIND_HUD.textStrokeThickness * L.scale)),
        }),
      )
      .setOrigin(0.5, 0.5);
    this.utilityText = this.add.text(
      L.hpLeftX,
      L.utilityY,
      '',
      textStyle(L.utilitySize, UI.textMuted),
    );

    const aimValueStyle = textStyle(L.aimValueSize, UI.textLight, {
      fontStyle: AIM_HUD_TEXT.valueFontStyle,
      stroke: AIM_HUD_TEXT.valueStroke,
      strokeThickness: Math.max(
        AIM_HUD_TEXT.valueMinStrokeThickness,
        Math.round(AIM_HUD_TEXT.valueStrokeThickness * L.controlScale),
      ),
    });
    const aimLabelStyle = textStyle(L.aimLabelSize, UI.textMuted, {
      fontStyle: AIM_HUD_TEXT.labelFontStyle,
      shadow: {
        offsetX: 0,
        offsetY: AIM_HUD_TEXT.labelShadowOffsetY,
        color: AIM_HUD_TEXT.labelShadowColor,
        blur: AIM_HUD_TEXT.labelShadowBlur,
        fill: true,
      },
      padding: {
        x: AIM_HUD_TEXT.labelShadowPadding,
        y: AIM_HUD_TEXT.labelShadowPadding,
      },
    });
    this.angleText = this.add
      .text(L.anglePillX, L.aimValueY, '', aimValueStyle)
      .setOrigin(0.5, 0.5);
    this.angleDegreeText = this.add
      .text(L.anglePillX, L.aimValueY, '', aimValueStyle)
      .setOrigin(0, 0.5);
    this.powerText = this.add
      .text(L.powerPillX, L.aimValueY, '', aimValueStyle)
      .setOrigin(0.5, 0.5);
    this.angleLabelText = this.add
      .text(L.anglePillX, L.aimLabelY, tr('УГОЛ', 'ANGLE'), aimLabelStyle)
      .setOrigin(0.5, 0.5);
    this.powerLabelText = this.add
      .text(L.powerPillX, L.aimLabelY, tr('СИЛА', 'POWER'), aimLabelStyle)
      .setOrigin(0.5, 0.5);
    this.fuelIcon = SpriteFactory.createFuelIcon(this, L.fuelIconSize);
    this.fuelIcon.setPosition(L.fuelIconX, L.fuelIconY);
    this.fuelLabelText = this.add
      .text(
        L.fuelLabelX,
        L.fuelLabelY,
        tr('ТОПЛИВО', 'FUEL'),
        textStyle(L.fuelLabelSize, UI.textLight),
      )
      .setOrigin(0, 0.5)
      .setVisible(!L.fuelCompact);
    this.fuelValueText = this.add
      .text(
        L.fuelValueX,
        L.fuelValueY,
        '',
        textStyle(L.fuelValueSize, UI.textLight, { fontStyle: '800' }),
      )
      .setOrigin(1, 0.5);

    this.hudRoot.add([
      this.hpLabelLeftText,
      this.hpLabelRightText,
      this.statusText,
      this.windText,
      this.utilityText,
      this.angleText,
      this.angleDegreeText,
      this.powerText,
      this.angleLabelText,
      this.powerLabelText,
      this.fuelIcon,
      this.fuelLabelText,
      this.fuelValueText,
    ]);

    this.pvpSeriesGraphics = this.add.graphics();
    this.hudRoot.add(this.pvpSeriesGraphics);

    this.createWeaponToggle();
    this.rebuildHudButtons();
    this.createWeaponSelector();
    this.createBoosterHud();
    this.createPvpBannerHud();
    this.createStrikeHud();
    this.hudWidgetKey = this.hudScaleKey();
    this.hudReady = true;
    this.createTutorialOverlay();
  }

  /** Баннер хода/раунда PvP внутри HUD (поверх всех элементов, скрыт вне PvP). */
  private createPvpBannerHud(): void {
    const root = this.add.container(0, 0).setVisible(false);
    const graphics = this.add.graphics();
    const text = this.add
      .text(0, 0, '', textStyle(PVP_HUD_FX.bannerFontSize, '#ffffff'))
      .setOrigin(0.5, 0.5);
    root.add([graphics, text]);
    this.hudRoot.add(root);
    this.pvpBannerRoot = root;
    this.pvpBannerGraphics = graphics;
    this.pvpBannerText = text;
  }

  /** Иконки активных бустеров боя (ТЗ C.3): создаются один раз по loadout.activeBoosters. */
  private createBoosterHud(): void {
    this.boosterHudRoot = null;
    this.boosterHudGraphics = null;
    this.boosterHudIcons = [];
    const boosters = this.loadout?.activeBoosters ?? [];
    if (this.isPvp || !this.meta || boosters.length === 0) return;

    const root = this.add.container(0, 0);
    this.hudRoot.add(root);
    const graphics = this.add.graphics();
    root.add(graphics);
    const icons: Phaser.GameObjects.Image[] = [];
    for (const booster of boosters) {
      const icon = SpriteFactory.createBoosterIcon(this, booster.id, BOOSTER_HUD.iconSize);
      root.add(icon);
      icons.push(icon);
    }
    this.boosterHudRoot = root;
    this.boosterHudGraphics = graphics;
    this.boosterHudIcons = icons;
    this.layoutBoosterHud();
  }

  /** Раскладка иконок бустеров в верхнем левом углу HUD с привязкой к safe-area и resize. */
  private layoutBoosterHud(): void {
    if (!this.boosterHudRoot || !this.boosterHudGraphics || this.boosterHudIcons.length === 0) {
      return;
    }
    const L = this.hud;
    const iconSize = Math.max(BOOSTER_HUD.minIconSize, BOOSTER_HUD.iconSize * L.scale);
    const gap = BOOSTER_HUD.gap * L.scale;
    const pad = BOOSTER_HUD.padding * L.scale;
    const frameSize = iconSize + pad * 2;
    const step = frameSize + gap;
    const startX = L.hpLeftX;
    const centerY =
      L.utilityY +
      L.utilitySize * BOOSTER_HUD.rowGapFromUtility +
      pad +
      iconSize / 2;
    const g = this.boosterHudGraphics;
    g.clear();
    this.boosterHudIcons.forEach((icon, index) => {
      const frameX = startX + index * step;
      const frameY = centerY - frameSize / 2;
      g.fillStyle(HUD_SCRIM_COLOR, BOOSTER_HUD.backgroundAlpha);
      g.fillRoundedRect(frameX, frameY, frameSize, frameSize, BOOSTER_HUD.radius * L.scale);
      icon.setPosition(frameX + frameSize / 2, centerY).setDisplaySize(iconSize, iconSize);
    });
  }

  /** Клик по HUD-кнопке не должен запускать панораму камеры или захватывать стик. */
  private suppressAimForHudButton(button: Button3D): void {
    button.hitArea.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.aimSuppressedPointerId = pointer?.id ?? -1;
    });
  }

  /** Создаёт графику виртуальных стиков под текущую раскладку (слои внутри hudRoot). */
  private createVirtualSticks(): void {
    const L = this.hud;
    const left = this.add.graphics().setPosition(L.leftStickX, L.leftStickY);
    const right = this.add.graphics().setPosition(L.rightStickX, L.rightStickY);
    this.hudRoot.add([left, right]);
    this.leftStickGraphics = left;
    this.rightStickGraphics = right;
    this.leftStickKnob = { x: 0, y: 0 };
    this.updateStickVisuals();
  }

  /** Уничтожает графику стиков при resize/пересборке HUD и на shutdown (без утечек). */
  private destroyVirtualSticks(): void {
    this.leftStickGraphics?.destroy();
    this.rightStickGraphics?.destroy();
    this.leftStickGraphics = null;
    this.rightStickGraphics = null;
  }

  /**
   * Смещение ручки правого стика: пока палец держит стик — сырое ограниченное смещение
   * под пальцем; в покое — по текущему прицелу (угол/сила, в т.ч. после клавиатуры).
   */
  private getRightStickKnobOffset(): { x: number; y: number } {
    const L = this.hud;
    if (!L) return { x: 0, y: 0 };
    if (this.rightStickPointer !== null) {
      const clamped = clampStickOffset(
        this.rightStickKnob.x,
        this.rightStickKnob.y,
        L.stickKnobTravel,
      );
      return { x: clamped.dx, y: clamped.dy };
    }
    const side = this.getControlledSide();
    const limits = this.getSideAimLimits(side);
    const offset = stickOffsetFromAim(
      this.getSideDisplayElevation(side),
      this.getSidePower(side),
      {
        maxRadius: L.stickKnobTravel,
        deadZone: VIRTUAL_STICK.deadZone,
        minAngle: limits.minDeg,
        maxAngle: limits.maxDeg,
        minPower: AIM.minPower,
        maxPower: AIM.maxPower,
        facing: sideFacing(side),
      },
    );
    return { x: offset.dx, y: offset.dy };
  }

  /** Перерисовывает базы и ручки стиков (после resize/движения/смены прицела). */
  private updateStickVisuals(): void {
    if (!this.hud || !this.hudRoot) return;
    const L = this.hud;
    if (this.leftStickGraphics) {
      const clamped = clampStickOffset(
        this.leftStickKnob.x,
        this.leftStickKnob.y,
        L.stickKnobTravel,
      );
      this.leftStickKnob = { x: clamped.dx, y: clamped.dy };
      this.drawStickGraphics(
        this.leftStickGraphics,
        L,
        clamped.dx,
        clamped.dy,
        this.leftStickPointer !== null,
        'move',
      );
    }
    if (this.rightStickGraphics) {
      this.updateRightStickVisual();
    }
  }

  /** Перерисовывает только правый стик (ручка следует за углом/силой прицела). */
  private updateRightStickVisual(): void {
    if (!this.hud || !this.rightStickGraphics) return;
    const offset = this.getRightStickKnobOffset();
    this.drawStickGraphics(
      this.rightStickGraphics,
      this.hud,
      offset.x,
      offset.y,
      this.rightStickPointer !== null,
      'aim',
    );
  }

  /** Отрисовка одного стика в локальных координатах его графики (центр базы = 0,0). */
  private drawStickGraphics(
    g: Phaser.GameObjects.Graphics,
    L: HudLayout,
    knobX: number,
    knobY: number,
    active: boolean,
    side: 'move' | 'aim',
  ): void {
    const c = Math.max(0.5, L.controlScale);
    const radius = L.stickBaseRadius;
    const knobRadius = L.stickKnobRadius;
    g.clear();

    // Тёмная полупрозрачная подложка и тонкое внутреннее кольцо (без цветной рамки).
    g.fillStyle(HUD_SCRIM_COLOR, STICK_FX.baseAlpha);
    g.fillCircle(0, 0, radius);
    const ringWidth = Math.max(1, STICK_FX.ringWidth * c);
    g.lineStyle(ringWidth, 0xffffff, STICK_FX.ringAlpha);
    g.strokeCircle(0, 0, radius - ringWidth / 2);

    if (side === 'move') {
      // Лёгкие шевроны влево/вправо подсказывают горизонтальное движение (вне ручки в центре).
      const innerX = radius * STICK_FX.moveHintInner;
      const outerX = radius * STICK_FX.moveHintOuter;
      const arm = radius * STICK_FX.moveHintSpread;
      g.lineStyle(Math.max(1, STICK_FX.moveHintWidth * c), 0xffffff, STICK_FX.moveHintAlpha);
      g.lineBetween(-innerX, -arm, -outerX, 0);
      g.lineBetween(-outerX, 0, -innerX, arm);
      g.lineBetween(innerX, -arm, outerX, 0);
      g.lineBetween(outerX, 0, innerX, arm);
    } else {
      // Лёгкий луч от центра к ручке показывает направление прицела и при отпущенном стике.
      const distance = Math.hypot(knobX, knobY);
      if (distance > 0.5) {
        g.lineStyle(
          Math.max(1, STICK_FX.aimRayWidth * c),
          toPhaserColor(UI.gold),
          STICK_FX.aimRayAlpha,
        );
        g.lineBetween(0, 0, knobX, knobY);
      }
      // Маленькая точка в центре — нейтральное положение.
      g.fillStyle(0xffffff, STICK_FX.ringAlpha);
      g.fillCircle(0, 0, Math.max(1.5, 2 * c));
    }

    // Ручка: светлый круг с тёмной окантовкой и мягким углублением в центре.
    g.fillStyle(STICK_FX.knobColor, active ? STICK_FX.knobActiveAlpha : STICK_FX.knobAlpha);
    g.fillCircle(knobX, knobY, knobRadius);
    const edgeWidth = Math.max(1, STICK_FX.knobEdgeWidth * c);
    g.lineStyle(edgeWidth, HUD_SCRIM_COLOR, STICK_FX.knobEdgeAlpha);
    g.strokeCircle(knobX, knobY, knobRadius + edgeWidth / 2);
    g.fillStyle(HUD_SCRIM_COLOR, STICK_FX.knobCoreAlpha);
    g.fillCircle(knobX, knobY, Math.max(2, knobRadius * STICK_FX.knobCoreRatio));
  }

  /** Сбрасывает незавершённые жесты камеры и отпускает оба стика (пауза, blur, shutdown, resize HUD). */
  private resetCameraGestures(): void {
    this.cameraPanDrag = null;
    this.resetVirtualSticks();
    this.cancelStrikeDrag();
    this.strikeHoverX = null;
  }

  /** Полностью отпускает стики: движение стоп, ручки возвращаются к нейтрали/текущему прицелу. */
  private resetVirtualSticks(): void {
    this.releaseLeftStick();
    this.releaseRightStick();
  }

  // --- Внутрибоевой туториал (Спринт 4) -------------------------------------

  /**
   * Применяет событие к state machine туториала (чистые переходы в core/tutorial.ts).
   * Возвращает true, только если шаг реально сменился.
   */
  private applyTutorialEvent(event: TutorialEvent): boolean {
    if (!this.tutorialState) return false;
    const next = tutorialTransition(this.tutorialState, event);
    if (next === this.tutorialState) return false;
    this.tutorialState = next;
    this.tutorialAnimMs = 0;
    this.refreshTutorialOverlay();
    if (event.type === 'aim_input' && next.step === TUTORIAL_STEP.FIRE) {
      analytics.track('tutorial_aim_done', { source: event.source });
    } else if (event.type === 'fire_input' && next.step === TUTORIAL_STEP.COMPLETED) {
      analytics.track('tutorial_fire_done', { source: event.source });
    }
    return true;
  }

  /** Игрок подействовал на наведение (правый стик или клавиатура) — aim → fire. */
  private handleTutorialAimInput(source: 'stick' | 'keyboard'): void {
    if (!this.tutorialState) return;
    this.applyTutorialEvent({ type: 'aim_input', source });
  }

  /** Создаёт scrim, подсветку, палец и подсказку туториала поверх HUD (только в туториале). */
  private createTutorialOverlay(): void {
    if (!this.tutorialState || !this.hudRoot) return;
    const scrim = this.add.graphics();
    this.hudRoot.add(scrim);
    this.tutorialScrim = scrim;

    const overlay = this.add.container(0, 0);
    const highlight = this.add.graphics();
    const hintPlate = this.add.graphics();
    const hintText = this.add
      .text(0, 0, '', textStyle(TUTORIAL_UI.hintFontSize, UI.textLight))
      .setOrigin(0.5, 0.5);
    const finger = SpriteFactory.createTutorialFinger(this);
    finger.setOrigin(0.5, TUTORIAL_UI.fingerOriginY);
    overlay.add([highlight, hintPlate, hintText, finger]);
    this.hudRoot.add(overlay);
    this.tutorialOverlayRoot = overlay;
    this.tutorialHighlight = highlight;
    this.tutorialHintPlate = hintPlate;
    this.tutorialHintText = hintText;
    this.tutorialFinger = finger;
    this.tutorialAnimMs = 0;
    this.refreshTutorialOverlay();
  }

  /** Уничтожает объекты туториала (shutdown сцены). */
  private destroyTutorialOverlay(): void {
    this.tutorialScrim?.destroy();
    this.tutorialOverlayRoot?.destroy(true);
    this.tutorialScrim = null;
    this.tutorialOverlayRoot = null;
    this.tutorialHighlight = null;
    this.tutorialHintPlate = null;
    this.tutorialHintText = null;
    this.tutorialFinger = null;
  }

  /**
   * Перерисовывает scrim/подсказку и поднимает нужные слои под текущий шаг и раскладку.
   * Вызывается при смене шага, resize и старте хода.
   */
  private refreshTutorialOverlay(): void {
    const scrim = this.tutorialScrim;
    const overlay = this.tutorialOverlayRoot;
    if (!this.tutorialState || !scrim || !overlay || !this.hudRoot || !this.hud) {
      scrim?.setVisible(false);
      overlay?.setVisible(false);
      return;
    }
    if (!isTutorialOverlayVisible(this.tutorialState)) {
      scrim.clear();
      scrim.setVisible(false);
      overlay.setVisible(false);
      return;
    }
    const step = this.tutorialState.step;
    const L = this.hud;
    scrim.setVisible(true);
    overlay.setVisible(true);
    this.drawTutorialScrim(step, L);
    this.layoutTutorialHint(step, L);
    this.raiseTutorialLayers(step);
    this.drawTutorialHighlightAndFinger(step, L);
  }

  /**
   * Порядок слоёв внутри hudRoot: scrim над всем HUD/полем, активный элемент
   * (стик/кнопка) — над scrim (не затемнён и ловит ввод), аннотации — поверх всего.
   */
  private raiseTutorialLayers(step: TutorialStep): void {
    if (!this.hudRoot) return;
    if (this.tutorialScrim) this.hudRoot.bringToTop(this.tutorialScrim);
    if (step === TUTORIAL_STEP.AIM && this.rightStickGraphics) {
      this.hudRoot.bringToTop(this.rightStickGraphics);
    } else if (step === TUTORIAL_STEP.FIRE && this.fireButton3D) {
      this.hudRoot.bringToTop(this.fireButton3D.root);
    }
    if (this.tutorialOverlayRoot) this.hudRoot.bringToTop(this.tutorialOverlayRoot);
  }

  /** Тёмный scrim на весь экран с «окном»-вырезом вокруг активного элемента. */
  private drawTutorialScrim(step: TutorialStep, L: HudLayout): void {
    const g = this.tutorialScrim;
    if (!g) return;
    g.clear();
    g.fillStyle(TUTORIAL_UI.scrimColor, TUTORIAL_UI.scrimAlpha);
    const c = Math.max(0.6, L.controlScale);
    if (step === TUTORIAL_STEP.AIM) {
      const radius = L.stickBaseRadius + TUTORIAL_UI.stickHolePadding * c;
      this.fillScrimOutsideCircle(g, L.cssWidth, L.cssHeight, L.rightStickX, L.rightStickY, radius);
    } else if (step === TUTORIAL_STEP.FIRE) {
      const pad = TUTORIAL_UI.fireHolePadding * c;
      const x = L.fireX - L.fireWidth / 2 - pad;
      const y = L.fireY - L.fireHeight / 2 - pad;
      const w = L.fireWidth + pad * 2;
      const h = L.fireHeight + pad * 2;
      const r = Math.min(L.fireRadius + pad, w / 2, h / 2);
      this.fillScrimOutsideRoundedRect(g, L.cssWidth, L.cssHeight, x, y, w, h, r);
    }
  }

  /** Точки дуги окружности для полигонов-уголков выреза (шаг 6 сегментов). */
  private buildArcPoints(
    cx: number,
    cy: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    segments: number = 6,
  ): Phaser.Math.Vector2[] {
    const points: Phaser.Math.Vector2[] = [];
    for (let i = 0; i <= segments; i += 1) {
      const angle = startAngle + ((endAngle - startAngle) * i) / segments;
      points.push(
        new Phaser.Math.Vector2(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius),
      );
    }
    return points;
  }

  /** Scrim вне круга (вырез под правый стик): 4 полосы + 4 угловых сектора. */
  private fillScrimOutsideCircle(
    g: Phaser.GameObjects.Graphics,
    width: number,
    height: number,
    cx: number,
    cy: number,
    radius: number,
  ): void {
    if (!(radius > 0)) {
      g.fillRect(0, 0, width, height);
      return;
    }
    const left = Math.max(0, cx - radius);
    const right = Math.min(width, cx + radius);
    const top = Math.max(0, cy - radius);
    const bottom = Math.min(height, cy + radius);
    if (top > 0) g.fillRect(0, 0, width, top);
    if (bottom < height) g.fillRect(0, bottom, width, height - bottom);
    if (left > 0) g.fillRect(0, top, left, bottom - top);
    if (right < width) g.fillRect(right, top, width - right, bottom - top);

    const V = Phaser.Math.Vector2;
    if (cx - radius >= 0 && cy - radius >= 0) {
      g.fillPoints(
        [
          new V(cx - radius, cy - radius),
          ...this.buildArcPoints(cx, cy, radius, Math.PI, Math.PI * 1.5),
        ],
        true,
      );
    }
    if (cx + radius <= width && cy - radius >= 0) {
      g.fillPoints(
        [
          new V(cx + radius, cy - radius),
          ...this.buildArcPoints(cx, cy, radius, Math.PI * 1.5, Math.PI * 2),
        ],
        true,
      );
    }
    if (cx + radius <= width && cy + radius <= height) {
      g.fillPoints(
        [
          new V(cx + radius, cy + radius),
          ...this.buildArcPoints(cx, cy, radius, 0, Math.PI * 0.5),
        ],
        true,
      );
    }
    if (cx - radius >= 0 && cy + radius <= height) {
      g.fillPoints(
        [
          new V(cx - radius, cy + radius),
          ...this.buildArcPoints(cx, cy, radius, Math.PI * 0.5, Math.PI),
        ],
        true,
      );
    }
  }

  /** Scrim вне скруглённого прямоугольника (вырез под кнопку «ОГОНЬ!»). */
  private fillScrimOutsideRoundedRect(
    g: Phaser.GameObjects.Graphics,
    width: number,
    height: number,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
  ): void {
    if (!(w > 0 && h > 0)) {
      g.fillRect(0, 0, width, height);
      return;
    }
    const x0 = x;
    const y0 = y;
    const x1 = x + w;
    const y1 = y + h;
    const r = Math.min(Math.max(0, radius), w / 2, h / 2);
    const left = Math.max(0, x0);
    const right = Math.min(width, x1);
    const top = Math.max(0, y0);
    const bottom = Math.min(height, y1);
    if (top > 0) g.fillRect(0, 0, width, top);
    if (bottom < height) g.fillRect(0, bottom, width, height - bottom);
    if (left > 0) g.fillRect(0, top, left, bottom - top);
    if (right < width) g.fillRect(right, top, width - right, bottom - top);
    if (r <= 0.01) return;

    const V = Phaser.Math.Vector2;
    if (x0 >= 0 && y0 >= 0) {
      g.fillPoints(
        [
          new V(x0, y0),
          ...this.buildArcPoints(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5),
        ],
        true,
      );
    }
    if (x1 <= width && y0 >= 0) {
      g.fillPoints(
        [
          new V(x1, y0),
          ...this.buildArcPoints(x1 - r, y0 + r, r, Math.PI * 1.5, Math.PI * 2),
        ],
        true,
      );
    }
    if (x1 <= width && y1 <= height) {
      g.fillPoints(
        [
          new V(x1, y1),
          ...this.buildArcPoints(x1 - r, y1 - r, r, 0, Math.PI * 0.5),
        ],
        true,
      );
    }
    if (x0 >= 0 && y1 <= height) {
      g.fillPoints(
        [
          new V(x0, y1),
          ...this.buildArcPoints(x0 + r, y1 - r, r, Math.PI * 0.5, Math.PI),
        ],
        true,
      );
    }
  }

  /** Плашка-подсказка над активным элементом (подстраивается под размер экрана/шрифта). */
  private layoutTutorialHint(step: TutorialStep, L: HudLayout): void {
    const text = this.tutorialHintText;
    const plate = this.tutorialHintPlate;
    if (!text || !plate) return;
    const hint = getTutorialHint(step);
    const k = Math.max(0.8, L.scale);
    const fontSize = Math.max(12, Math.round(TUTORIAL_UI.hintFontSize * k));
    text.setFontSize(fontSize);
    text.setText(hint);
    text.setPosition(0, 0);
    const padX = TUTORIAL_UI.hintPadX * k;
    const padY = TUTORIAL_UI.hintPadY * k;
    const plateWidth = text.width + padX * 2;
    const plateHeight = text.height + padY * 2;
    const margin = TUTORIAL_UI.hintMargin;
    const minX = L.safe.left + plateWidth / 2 + margin;
    const maxX = L.cssWidth - L.safe.right - plateWidth / 2 - margin;
    const c = Math.max(0.6, L.controlScale);
    let anchorX: number;
    let anchorY: number;
    if (step === TUTORIAL_STEP.AIM) {
      anchorX = Phaser.Math.Clamp(L.rightStickX, minX, Math.max(minX, maxX));
      anchorY = Math.max(
        L.safe.top + plateHeight / 2 + margin,
        L.rightStickY - L.stickHitRadius - TUTORIAL_UI.hintGap * c - plateHeight / 2,
      );
    } else {
      anchorX = Phaser.Math.Clamp(L.fireX, minX, Math.max(minX, maxX));
      anchorY = Math.max(
        L.safe.top + plateHeight / 2 + margin,
        L.fireY - L.fireHeight / 2 - TUTORIAL_UI.hintGap * c - plateHeight / 2,
      );
    }
    text.setPosition(anchorX, anchorY);
    plate.clear();
    plate.fillStyle(HUD_SCRIM_COLOR, 0.9);
    plate.fillRoundedRect(
      anchorX - plateWidth / 2,
      anchorY - plateHeight / 2,
      plateWidth,
      plateHeight,
      TUTORIAL_UI.hintRadius,
    );
  }

  /** Пульсирующее кольцо подсветки, тап-волна и анимированный палец под текущий шаг. */
  private drawTutorialHighlightAndFinger(step: TutorialStep, L: HudLayout): void {
    const g = this.tutorialHighlight;
    const finger = this.tutorialFinger;
    if (!g || !finger) return;
    g.clear();
    const t = this.tutorialAnimMs;
    const c = Math.max(0.6, L.controlScale);
    const lineWidth = Math.max(2, TUTORIAL_UI.highlightLineWidth * c);
    const pulse =
      0.5 -
      0.5 * Math.cos((t / TUTORIAL_UI.highlightPulsePeriodMs) * Math.PI * 2);
    const ringAlpha =
      TUTORIAL_UI.ringAlphaMin +
      (TUTORIAL_UI.ringAlphaMax - TUTORIAL_UI.ringAlphaMin) * pulse;
    const ringExpand = pulse * TUTORIAL_UI.ringExpandPx * c;

    if (step === TUTORIAL_STEP.AIM) {
      g.lineStyle(lineWidth, 0xffffff, ringAlpha);
      g.strokeCircle(
        L.rightStickX,
        L.rightStickY,
        L.stickBaseRadius + TUTORIAL_UI.stickRingPadding * c + ringExpand,
      );
      // Палец плавно «ведёт» ручку стика по диагонали вверх-вправо (наведение).
      const cycle = (t % TUTORIAL_UI.fingerDragPeriodMs) / TUTORIAL_UI.fingerDragPeriodMs;
      const travel =
        (0.5 - 0.5 * Math.cos(cycle * Math.PI * 2)) * TUTORIAL_UI.fingerDragTravel;
      const dirLength =
        Math.hypot(TUTORIAL_UI.fingerDragDirX, TUTORIAL_UI.fingerDragDirY) || 1;
      const fx =
        L.rightStickX +
        (TUTORIAL_UI.fingerDragDirX / dirLength) * travel * L.stickKnobTravel;
      const fy =
        L.rightStickY +
        (TUTORIAL_UI.fingerDragDirY / dirLength) * travel * L.stickKnobTravel;
      const size = Phaser.Math.Clamp(
        L.stickBaseRadius * TUTORIAL_UI.fingerStickSizeRatio,
        TUTORIAL_UI.fingerMinSize,
        TUTORIAL_UI.fingerMaxSize,
      );
      finger
        .setPosition(fx, fy)
        .setDisplaySize(size, size)
        .setRotation(Phaser.Math.DegToRad(TUTORIAL_UI.fingerAimRotationDeg));
      return;
    }

    // Шаг выстрела: пульсирующая рамка вокруг «ОГОНЬ!», тап-волна и палец.
    const pad = TUTORIAL_UI.fireRingPadding * c + ringExpand;
    const ringW = L.fireWidth + pad * 2;
    const ringH = L.fireHeight + pad * 2;
    g.lineStyle(lineWidth, 0xffffff, ringAlpha);
    g.strokeRoundedRect(
      L.fireX - ringW / 2,
      L.fireY - ringH / 2,
      ringW,
      ringH,
      Math.min(L.fireRadius + pad, ringW / 2, ringH / 2),
    );
    const cycle = (t % TUTORIAL_UI.fingerTapPeriodMs) / TUTORIAL_UI.fingerTapPeriodMs;
    const ripple = Math.min(1, cycle / 0.55);
    if (ripple > 0 && ripple < 1) {
      const rippleMax = TUTORIAL_UI.rippleMaxRadius * c;
      const radius =
        TUTORIAL_UI.rippleStartRadius +
        (rippleMax - TUTORIAL_UI.rippleStartRadius) * ripple;
      g.lineStyle(Math.max(2, 3 * c * (1 - ripple * 0.5)), 0xffffff, (1 - ripple) * 0.75);
      g.strokeCircle(L.fireX, L.fireY, radius);
    }
    const lift = TUTORIAL_UI.fingerTapLiftPx * c;
    const dip = TUTORIAL_UI.fingerTapDipPx * c;
    const offsetY =
      cycle < 0.5
        ? -lift + (dip + lift) * easeOutCubic(cycle / 0.5)
        : dip - (dip + lift) * easeOutCubic((cycle - 0.5) / 0.5);
    const size = Phaser.Math.Clamp(
      L.fireHeight * TUTORIAL_UI.fingerFireSizeRatio,
      TUTORIAL_UI.fingerMinSize,
      TUTORIAL_UI.fingerMaxSize,
    );
    finger
      .setPosition(L.fireX, L.fireY + offsetY)
      .setDisplaySize(size, size)
      .setRotation(0);
  }

  /** Покадровая анимация пальца/пульсации (не идёт на паузе). */
  private updateTutorialAnimation(deltaMs: number): void {
    if (!this.tutorialState || !this.hud) return;
    if (!isTutorialOverlayVisible(this.tutorialState)) return;
    if (!this.tutorialOverlayRoot?.visible) return;
    this.tutorialAnimMs += Math.max(0, deltaMs);
    this.drawTutorialHighlightAndFinger(this.tutorialState.step, this.hud);
  }

  /**
   * Автонаводка туториального выстрела: доводит угол/силу к врагу решением
   * существующего планировщика (идеальный профиль, без ошибки прицела).
   */
  private applyTutorialAutoAim(): void {
    const target = this.getTankCenter('enemy');
    const barrels = this.barrels
      .filter((barrel) => barrel.alive)
      .map((barrel) => ({
        x: barrel.x,
        y: barrel.y,
        radius: barrel.radius,
        alive: barrel.alive,
      }));
    const crates = this.crates
      .filter((crate) => crate.alive)
      .map((crate) => ({
        x: crate.x,
        y: crate.y,
        radius: crate.radius,
        alive: crate.alive,
      }));
    const profile: BotProfile = {
      ...this.effectiveBotProfile,
      accuracyError: 0,
      hazardTargetWeight: 0,
      aggressionWeight: 1,
    };
    const shot = planBotShot({
      weapon: this.loadWeapon(),
      profile,
      side: 'player',
      botX: this.playerTank.x,
      botY: this.playerTank.root.y,
      targetX: target.x,
      targetY: target.y,
      barrels,
      crates,
      terrain: this.terrain,
      wind: this.wind,
      gravity: PROJECTILE.gravity,
      hullTiltRad: this.playerTank.root.rotation,
      missStreak: 0,
      random: () => 0.5,
    });
    const limits = this.getSideAimLimits('player');
    const angle = clampElevation(shot.angle, limits);
    this.setSideAngle('player', angle);
    this.displayElevationDeg.player = angle;
    this.setSidePower('player', Phaser.Math.Clamp(shot.power, AIM.minPower, AIM.maxPower));
    this.applyTurretRotation('player');
    this.updateAimText();
  }

  /**
   * Самонаведение туториального снаряда: каждый кадр доворачивает его точно в центр
   * врага и взрывает прямым попаданием (страховка, если планировщик/ветер промахнулись).
   */
  private updateTutorialGuidedProjectile(projectile: Projectile, dt: number): void {
    const target = this.getTankCenter('enemy');
    const dx = target.x - projectile.x;
    const dy = target.y - projectile.y;
    const distance = Math.hypot(dx, dy);
    const speed = TUTORIAL_UI.guidedProjectileSpeed;
    const safeDt = Math.max(0.001, Math.min(dt, 0.05));
    const step = speed * safeDt;
    if (!Number.isFinite(distance) || distance <= Math.max(TANK.hitRadius * 0.5, step)) {
      projectile.x = target.x;
      projectile.y = target.y;
      projectile.sprite.setPosition(projectile.x, projectile.y);
      this.explodeProjectile(projectile, projectile.x, projectile.y, true);
      return;
    }
    const ux = dx / distance;
    const uy = dy / distance;
    projectile.vx = ux * speed;
    projectile.vy = uy * speed;
    projectile.x += ux * step;
    projectile.y += uy * step;
    projectile.age += dt;
    projectile.sprite.setPosition(projectile.x, projectile.y).setRotation(Math.atan2(uy, ux));
    this.vfx.spawnProjectileTrail(projectile.x, projectile.y, projectile.kind);
  }

  /** Можно ли игроку сейчас двигать камеру вручную (свой ход/отступление, бой идёт). */
  private canPlayerControlCamera(): boolean {
    if (doesTutorialBlockGameplay(this.tutorialState)) return false;
    if (this.mode !== 'playing' || this.battleEnded) return false;
    if (this.isWeaponSelectorBlocking()) return false;
    if (this.isStrikeTargetingActive()) return false;
    if (this.playerHp <= 0 || this.enemyHp <= 0) return false;
    if (!this.isHumanSide(this.turn.activeSide)) return false;
    return (
      this.turn.state === TURN_STATE.PLAYER_CONTROL ||
      this.turn.state === TURN_STATE.RETREAT
    );
  }

  /** Запуск зум-обзора всей карты (кнопка «Обзор» или колесо мыши). */
  private triggerCameraOverview(): boolean {
    if (this.tutorialState) return false;
    if (this.mode !== 'playing' || this.battleEnded) return false;
    if (this.isWeaponSelectorBlocking()) return false;
    if (this.turn.state === TURN_STATE.BATTLE_END || !this.cameraController) return false;
    this.cameraController.triggerOverview();
    return true;
  }

  /**
   * Кнопка выбора оружия слева вплотную от «ОГОНЬ!»: единый тёмный скрим с выступом влево,
   * белые стрелки смены оружия, квадратная иконка текущего оружия и бейдж боезапаса.
   */
  private createWeaponToggle(): void {
    const L = this.hud;
    this.weaponToggleRoot = this.add.container(L.weaponToggleX, L.weaponToggleY);
    this.hudRoot.add(this.weaponToggleRoot);
    this.weaponToggleGraphics = this.add.graphics();
    this.weaponToggleRoot.add(this.weaponToggleGraphics);
    this.weaponToggleArrowIcon = SpriteFactory.createWeaponSwitchIcon(
      this,
      L.weaponToggleArrowSize,
    );
    this.weaponToggleArrowIcon.setPosition(
      L.weaponToggleArrowOffsetX,
      L.weaponToggleArrowOffsetY,
    );
    this.weaponToggleRoot.add(this.weaponToggleArrowIcon);
    this.weaponToggleIcon = null;
    this.weaponToggleWeaponId = '';
    this.weaponToggleBadgeGraphics = this.add.graphics();
    this.weaponToggleRoot.add(this.weaponToggleBadgeGraphics);
    this.weaponToggleAmmoText = this.add
      .text(
        L.weaponToggleBadgeOffsetX,
        L.weaponToggleBadgeOffsetY,
        '',
        textStyle(L.weaponToggleBadgeFontSize, UI.textLight),
      )
      .setOrigin(0.5, 0.5);
    this.weaponToggleRoot.add(this.weaponToggleAmmoText);

    this.weaponToggleHitArea = this.add
      .rectangle(0, 0, L.weaponToggleWidth, L.weaponToggleHeight, 0x000000, 0.001)
      .setInteractive({ useHandCursor: true });
    this.weaponToggleHitArea.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.aimSuppressedPointerId = pointer?.id ?? -1;
      this.toggleWeaponSelector();
    });
    this.weaponToggleRoot.add(this.weaponToggleHitArea);
    this.layoutWeaponToggle();
  }

  /** Меняет SVG-иконку на кнопке выбора оружия (пересоздаёт Image из SpriteFactory). */
  private setWeaponToggleIcon(weaponId: string): void {
    if (!this.weaponToggleRoot) return;
    if (this.weaponToggleIcon) {
      this.weaponToggleIcon.destroy();
      this.weaponToggleIcon = null;
    }
    const icon = SpriteFactory.createWeaponIcon(
      this,
      weaponId,
      this.hud.weaponToggleIconSize,
    );
    icon.setPosition(
      this.hud.weaponToggleIconOffsetX,
      this.hud.weaponToggleIconOffsetY,
    );
    this.weaponToggleRoot.addAt(icon, 2);
    this.weaponToggleIcon = icon;
  }

  /** Фон кнопки выбора оружия: тёмный скрим, квадратная плитка под иконку и бейдж боезапаса. */
  private drawWeaponToggle(available: boolean): void {
    if (!this.weaponToggleRoot) return;
    const L = this.hud;
    const g = this.weaponToggleGraphics;
    const w = L.weaponToggleWidth;
    const h = L.weaponToggleHeight;
    const radius = Math.min(L.weaponToggleRadius, w / 2, h / 2);
    g.clear();
    g.fillStyle(HUD_SCRIM_COLOR, HUD_SCRIM_ALPHA);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, radius);

    const iconLeft = L.weaponToggleIconOffsetX - L.weaponToggleIconSize / 2;
    const iconTop = L.weaponToggleIconOffsetY - L.weaponToggleIconSize / 2;
    g.fillStyle(HUD_SCRIM_COLOR, 0.45);
    g.fillRoundedRect(
      iconLeft,
      iconTop,
      L.weaponToggleIconSize,
      L.weaponToggleIconSize,
      Math.min(L.weaponToggleIconRadius, L.weaponToggleIconSize / 2),
    );

    const badge = this.weaponToggleBadgeGraphics;
    badge.clear();
    const badgeSize = L.weaponToggleBadgeSize;
    badge.fillStyle(HUD_SCRIM_COLOR, 0.92);
    badge.fillRoundedRect(
      L.weaponToggleBadgeOffsetX - badgeSize / 2,
      L.weaponToggleBadgeOffsetY - badgeSize / 2,
      badgeSize,
      badgeSize,
      L.weaponToggleBadgeRadius,
    );

    this.weaponToggleIcon?.setAlpha(available ? 1 : 0.55);
    this.weaponToggleArrowIcon.setAlpha(available ? 1 : 0.7);
    this.weaponToggleAmmoText.setColor(UI.textLight);
  }

  /** Выезжающая справа панель «ВЫБЕРИТЕ ОРУЖИЕ»: затемнение, заголовок и карточки оружия. */
  private createWeaponSelector(): void {
    const L = this.hud;
    this.weaponSelectorBackdrop = this.add
      .rectangle(L.cssWidth / 2, L.cssHeight / 2, L.cssWidth, L.cssHeight, 0x05070d, 1)
      .setVisible(false)
      .setAlpha(0)
      .setInteractive();
    this.weaponSelectorBackdrop.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.aimSuppressedPointerId = pointer?.id ?? -1;
      this.closeWeaponSelector();
    });
    this.hudRoot.add(this.weaponSelectorBackdrop);

    this.weaponSelectorRoot = this.add.container(L.selectorX, L.selectorY).setVisible(false);
    this.hudRoot.add(this.weaponSelectorRoot);

    this.weaponSelectorPanel = this.add.graphics();
    this.weaponSelectorRoot.add(this.weaponSelectorPanel);

    // Клик по пустому месту самой панели не закрывает её и не пробивает в прицел.
    this.weaponSelectorHitArea = this.add
      .rectangle(0, 0, L.selectorWidth, L.selectorHeight, 0x000000, 0.001)
      .setInteractive();
    this.weaponSelectorHitArea.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.aimSuppressedPointerId = pointer?.id ?? -1;
    });
    this.weaponSelectorRoot.add(this.weaponSelectorHitArea);

    this.weaponSelectorTitle = this.add
      .text(
        -L.selectorWidth / 2 + L.selectorPadding,
        -L.selectorHeight / 2 + L.selectorPadding + L.selectorHeaderHeight / 2,
        tr('ВЫБЕРИТЕ ОРУЖИЕ', 'CHOOSE WEAPON'),
        textStyle(L.selectorTitleSize, UI.textLight, { fontStyle: '800' }),
      )
      .setOrigin(0, 0.5);
    this.weaponSelectorRoot.add(this.weaponSelectorTitle);

    this.weaponSelectorRows = [];
    const initialWeapons = this.getSideWeapons(this.getControlledSide());
    for (let rowIndex = 0; rowIndex < this.getPlayerWeaponRowCount(); rowIndex += 1) {
      const weapon = initialWeapons[rowIndex] ?? initialWeapons[0] ?? this.loadWeapon();
      const background = this.add.graphics();
      const stars = this.add.graphics();
      const icon = SpriteFactory.createWeaponIcon(this, weapon.id, L.selectorIconSize);
      const nameText = this.add
        .text(0, 0, weapon.name, textStyle(L.selectorNameSize, UI.textLight))
        .setOrigin(0, 0.5);
      const statusText = this.add
        .text(0, 0, '', textStyle(L.selectorStatusSize, UI.textLight))
        .setOrigin(1, 0.5);
      const hitArea = this.add
        .rectangle(0, 0, L.selectorRowWidth, L.selectorRowHeight, 0x000000, 0.001)
        .setInteractive({ useHandCursor: true });
      hitArea.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        // Клик по карточке не должен одновременно целиться в ту же точку.
        this.aimSuppressedPointerId = pointer?.id ?? -1;
        const row = this.weaponSelectorRows[rowIndex];
        if (row) this.onWeaponRowClick(row.weapon);
      });

      this.weaponSelectorRoot?.add([background, stars, icon, nameText, statusText, hitArea]);
      this.weaponSelectorRows.push({
        weapon,
        iconWeaponId: weapon.id,
        background,
        stars,
        hitArea,
        icon,
        nameText,
        statusText,
        width: L.selectorRowWidth,
        height: L.selectorRowHeight,
        rowY: 0,
        iconX: 0,
        nameX: 0,
        nameY: 0,
        starsX: 0,
        starsY: 0,
      });
    }
    this.weaponSelectorOpen = false;
    this.weaponSelectorProgress = 0;
    this.layoutWeaponSelector();
  }

  /** Меняет иконку строки селектора при смене активной стороны в PvP (без пересоздания строки). */
  private setWeaponSelectorRowIcon(row: WeaponSelectorRowView, weaponId: string): void {
    if (row.iconWeaponId === weaponId) return;
    const size = this.hud.selectorIconSize;
    const probe = SpriteFactory.createWeaponIcon(this, weaponId, size);
    const key = probe.texture.key;
    probe.destroy();
    row.icon.setTexture(key);
    row.icon.setDisplaySize(size, size);
    row.iconWeaponId = weaponId;
  }

  /** Фон панели «ВЫБЕРИТЕ ОРУЖИЕ»: тёмно-фиолетовый скрим с мягким диагональным паттерном. */
  private drawWeaponSelectorPanel(
    g: Phaser.GameObjects.Graphics,
    width: number,
    height: number,
    radius: number,
  ): void {
    const halfW = width / 2;
    const halfH = height / 2;
    const left = -halfW;
    const top = -halfH;
    g.clear();
    // Мягкая тень влево от панели.
    g.fillStyle(0x000000, 0.32);
    g.fillRoundedRect(left - 8, top + 4, width, height, radius);
    // Полупрозрачная фиолетово-тёмная основа с вертикальным градиентом.
    g.fillStyle(0x171128, 0.9);
    g.fillRoundedRect(left, top, width, height, radius);
    g.fillGradientStyle(0x33235f, 0x33235f, 0x171128, 0x171128, 0.9, 0.9, 0.9, 0.9);
    g.fillRoundedRect(left, top, width, height, radius);

    // Диагональные полосы 45° внутри центральной области (не залезают в скруглённые углы).
    const innerLeft = left + radius;
    const innerRight = left + width - radius;
    const innerTop = top + radius;
    const innerBottom = top + height - radius;
    const stripeWidth = 10;
    const period = 34;
    g.lineStyle(stripeWidth, 0xffffff, 0.045);
    const minC = innerLeft - innerBottom;
    const maxC = innerRight - innerTop;
    for (let c = minC; c <= maxC; c += period) {
      const yStart = Math.max(innerTop, innerLeft - c);
      const yEnd = Math.min(innerBottom, innerRight - c);
      if (yEnd - yStart <= 1) continue;
      g.lineBetween(c + yStart, yStart, c + yEnd, yEnd);
    }
  }

  /**
   * Карточка оружия в панели: тёмное затемнение, подсветка выбранного (без цветной рамки),
   * квадратная full-bleed иконка, компактный бейдж боезапаса.
   */
  private drawWeaponSelectorRow(
    row: WeaponSelectorRowView,
    selected: boolean,
    available: boolean,
    level: number,
  ): void {
    const L = this.hud;
    const g = row.background;
    const w = row.width;
    const h = row.height;
    const halfW = w / 2;
    const halfH = h / 2;
    const radius = Math.min(L.selectorRowRadius, halfW, halfH);

    g.clear();
    g.fillStyle(HUD_SCRIM_COLOR, selected || available ? 0.45 : 0.3);
    g.fillRoundedRect(-halfW, -halfH, w, h, radius);
    if (selected) {
      // Яркая бело-голубая подсветка выбранного оружия + светлая полоса слева.
      g.fillStyle(toPhaserColor(UI.hpPlayerLight), 0.22);
      g.fillRoundedRect(-halfW, -halfH, w, h, radius);
      g.fillStyle(0xffffff, 0.1);
      g.fillRoundedRect(-halfW, -halfH, w, h, radius);
      const stripeHeight = Math.max(4, h - Math.max(10, h * 0.28));
      g.fillStyle(0xe0f2fe, 0.95);
      g.fillRoundedRect(
        -halfW + 3,
        -stripeHeight / 2,
        Math.max(3, Math.min(4, w * 0.02)),
        stripeHeight,
        Math.min(2, stripeHeight / 2),
      );
    }

    // Квадратная плитка под иконкой (скругление 8, без рамки).
    const iconLeft = row.iconX - L.selectorIconSize / 2;
    const iconTop = -L.selectorIconSize / 2;
    g.fillStyle(HUD_SCRIM_COLOR, 0.45);
    g.fillRoundedRect(
      iconLeft,
      iconTop,
      L.selectorIconSize,
      L.selectorIconSize,
      Math.min(L.selectorIconRadius, L.selectorIconSize / 2),
    );

    // Компактный бейдж боезапаса/статуса справа от названия.
    const badgePadX = 6;
    const badgeHeight = Math.min(
      Math.max(12, h - 4),
      Math.max(L.selectorStatusSize + 8, 20),
    );
    const badgeWidth = Math.max(
      L.selectorStatusSize * 1.6,
      row.statusText.width + badgePadX * 2,
    );
    const badgeRight = halfW - L.selectorStatusInset;
    const badgeLeft = badgeRight - badgeWidth;
    g.fillStyle(HUD_SCRIM_COLOR, 0.75);
    g.fillRoundedRect(
      badgeLeft,
      -badgeHeight / 2,
      badgeWidth,
      badgeHeight,
      Math.min(6, badgeHeight / 2),
    );
    row.statusText.setPosition(badgeRight - badgePadX, row.rowY);

    this.drawWeaponStars(row, level);
  }

  /** 5 звёзд прокачки под названием: прокачанные золотые, остальные тёмные. */
  private drawWeaponStars(row: WeaponSelectorRowView, level: number): void {
    const L = this.hud;
    const g = row.stars;
    g.clear();
    const states = getWeaponStarStates(level);
    const size = L.selectorStarSize;
    const gap = L.selectorStarGap;
    const outer = size / 2;
    const inner = outer * 0.45;
    for (let index = 0; index < states.length; index += 1) {
      const cx = row.starsX + index * (size + gap) + outer;
      const points = buildStarPoints(cx, row.starsY, outer, inner, 5);
      g.fillStyle(
        states[index] ? toPhaserColor(UI.gold) : HUD_SCRIM_COLOR,
        states[index] ? 1 : 0.8,
      );
      g.fillPoints(points, true);
    }
  }

  /** Панель выбора оружия открыта или ещё доезжает — блокирует прицел и камеру. */
  private isWeaponSelectorBlocking(): boolean {
    return this.weaponSelectorOpen || this.weaponSelectorProgress > 0.001;
  }

  private setWeaponSelectorRowsInteractive(enabled: boolean): void {
    for (const row of this.weaponSelectorRows) {
      if (row.hitArea.input) row.hitArea.input.enabled = enabled;
    }
  }

  /** Ставит панель и затемнение по прогрессу выезда от правого края экрана. */
  private applyWeaponSelectorTransform(): void {
    if (!this.weaponSelectorRoot || !this.hud) return;
    const L = this.hud;
    const eased = easeOutCubic(this.weaponSelectorProgress);
    const x = L.selectorClosedX + (L.selectorX - L.selectorClosedX) * eased;
    this.weaponSelectorRoot.setPosition(x, L.selectorY);
    this.weaponSelectorBackdrop?.setAlpha(eased * WEAPON_SELECTOR_ANIM.backdropAlpha);
  }

  /** Плавная ручная анимация выезда/закрытия панели (не зависит от paused tweens). */
  private updateWeaponSelectorAnimation(deltaMs: number): void {
    if (!this.weaponSelectorRoot) return;
    const target = this.weaponSelectorOpen ? 1 : 0;
    if (this.weaponSelectorProgress === target) {
      if (target === 0) {
        this.weaponSelectorRoot.setVisible(false);
        this.weaponSelectorBackdrop?.setVisible(false);
      }
      return;
    }
    const safeDelta = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
    const step = safeDelta / WEAPON_SELECTOR_ANIM.durationMs;
    this.weaponSelectorProgress =
      this.weaponSelectorProgress < target
        ? Math.min(target, this.weaponSelectorProgress + step)
        : Math.max(target, this.weaponSelectorProgress - step);
    this.weaponSelectorRoot.setVisible(true);
    this.weaponSelectorBackdrop?.setVisible(true);
    this.applyWeaponSelectorTransform();
    if (this.weaponSelectorProgress === 0 && target === 0) {
      this.weaponSelectorRoot.setVisible(false);
      this.weaponSelectorBackdrop?.setVisible(false);
    }
  }

  /** Открывает/закрывает выезжающую панель выбора оружия по кнопке со стрелками. */
  private toggleWeaponSelector(): void {
    if (this.tutorialState) return;
    if (!this.isPlayerControl() || !this.weaponSelectorRoot) return;
    if (this.weaponSelectorOpen) {
      this.closeWeaponSelector();
      return;
    }
    this.weaponSelectorOpen = true;
    this.resetCameraGestures();
    this.weaponSelectorBackdrop?.setVisible(true);
    this.weaponSelectorRoot.setVisible(true);
    this.weaponSelectorRoot.setPosition(this.hud.selectorClosedX, this.hud.selectorY);
    this.applyWeaponSelectorTransform();
    this.updateWeaponHud();
    this.syncStrikeHud();
  }

  /** Закрывает панель; плавный выезд вправо доводится в updateWeaponSelectorAnimation. */
  private closeWeaponSelector(): void {
    if (!this.weaponSelectorOpen) return;
    this.weaponSelectorOpen = false;
    this.setWeaponSelectorRowsInteractive(false);
    if (this.weaponSelectorProgress <= 0) {
      this.weaponSelectorRoot?.setVisible(false);
      this.weaponSelectorBackdrop?.setVisible(false);
    }
  }

  private onWeaponRowClick(weapon: WeaponConfig): void {
    if (!this.isPlayerControl()) return;
    this.selectPlayerWeapon(weapon);
  }

  /** Перерисовывает кнопку выбора оружия, бейдж боезапаса и карточки панели активной стороны. */
  private updateWeaponHud(): void {
    if (!this.weaponToggleRoot || !this.weaponSelectorRoot) return;
    const side = this.getControlledSide();
    const roster = this.getSideWeapons(side);
    const ammo = this.getSideAmmo(side);
    const ownTurn = getOwnTurnNumber(this.turn.turnNumber);
    const active = this.getSideWeapon(side);
    const activeUnlocked = isWeaponUnlocked(active, ownTurn);
    const activeAvailable = canUseWeapon(active, ammo, ownTurn);

    if (this.weaponToggleWeaponId !== active.id) {
      this.weaponToggleWeaponId = active.id;
      this.setWeaponToggleIcon(active.id);
    }
    this.drawWeaponToggle(activeAvailable);
    const activeRemaining = ammo[active.id] ?? 0;
    this.weaponToggleAmmoText.setText(
      getWeaponToggleAmmoText(active, activeRemaining, activeUnlocked),
    );

    const playerControl = this.isPlayerControl();
    const rowsInteractive = playerControl && this.weaponSelectorOpen;
    for (let index = 0; index < this.weaponSelectorRows.length; index += 1) {
      const row = this.weaponSelectorRows[index];
      if (!row) continue;
      const weapon = roster[index] ?? row.weapon;
      if (row.weapon.id !== weapon.id) row.weapon = weapon;
      this.setWeaponSelectorRowIcon(row, weapon.id);
      const unlocked = isWeaponUnlocked(weapon, ownTurn);
      const available = canUseWeapon(weapon, ammo, ownTurn);
      const selected = active.id === weapon.id;
      const remaining = ammo[weapon.id] ?? 0;
      const loadoutWeapon = this.getWeaponEntryForSide(side, weapon.id);
      const level = clampWeaponLevel(loadoutWeapon?.level ?? 0);
      const badge = getWeaponAmmoBadge(weapon, remaining, unlocked);

      row.statusText.setText(badge.text);
      row.nameText.setFontSize(this.hud.selectorNameSize);
      row.nameText.setText(loadoutWeapon?.name ?? weapon.name);
      // Длинное название не залезает на бейдж боезапаса: слегка ужимаем шрифт строки.
      const badgeWidth = Math.max(
        this.hud.selectorStatusSize * 1.6,
        row.statusText.width + 12,
      );
      const nameMaxWidth =
        row.width / 2 - this.hud.selectorStatusInset - badgeWidth - 6 - row.nameX;
      if (nameMaxWidth > 0 && row.nameText.width > nameMaxWidth) {
        const fitted = Math.max(
          8,
          Math.floor(
            this.hud.selectorNameSize * (nameMaxWidth / row.nameText.width),
          ),
        );
        row.nameText.setFontSize(fitted);
      }
      row.nameText.setColor(UI.textLight);
      row.statusText.setColor(UI.textLight);
      const textAlpha = available || selected ? 1 : 0.55;
      row.nameText.setAlpha(textAlpha);
      row.statusText.setAlpha(textAlpha);
      row.icon.setAlpha(available ? 1 : 0.45);
      this.drawWeaponSelectorRow(row, selected, available, level);

      if (row.hitArea.input) {
        row.hitArea.input.enabled = available && rowsInteractive;
      }
    }
  }

  /** Выбор оружия активной стороной: только в её ход и только если оружие открыто и есть заряд. */
  private selectPlayerWeapon(weapon: WeaponConfig): void {
    if (this.tutorialState) return;
    if (!this.isPlayerControl()) return;
    const side = this.getControlledSide();
    const ammo = this.getSideAmmo(side);
    const ownTurn = getOwnTurnNumber(this.turn.turnNumber);
    if (!canUseWeapon(weapon, ammo, ownTurn)) return;
    if (this.getSideWeapon(side).id === weapon.id) {
      this.closeWeaponSelector();
      this.updateWeaponHud();
      return;
    }

    this.setSideWeapon(side, weapon);
    this.clampPlayerAngle();
    this.closeWeaponSelector();
    this.resetStrikeSelection();
    this.updateWeaponHud();
    analytics.track('weapon_selected', { weapon_id: weapon.id });
  }

  /** Если выбранное оружие закончилось или закрыто — вернуть бесконечную базуку. */
  private ensurePlayerWeaponAvailable(): void {
    const side = this.getControlledSide();
    const ammo = this.getSideAmmo(side);
    const ownTurn = getOwnTurnNumber(this.turn.turnNumber);
    if (canUseWeapon(this.getSideWeapon(side), ammo, ownTurn)) return;
    this.setSideWeapon(side, this.loadWeapon());
    this.clampPlayerAngle();
    this.updateAimText();
    this.resetStrikeSelection();
  }

  /** Границы возвышения стороны по текущему оружию (хитскан — с отрицательным минимумом). */
  private getSideAimLimits(side: TurnSide): ElevationLimits {
    return getElevationLimits(this.getSideWeapon(side).category === 'hitscan');
  }

  /** Отображаемый (ведомый) угол возвышения стороны, всегда в актуальных границах. */
  private getSideDisplayElevation(side: TurnSide): number {
    return clampElevation(this.displayElevationDeg[side], this.getSideAimLimits(side));
  }

  /** Выставляет поворот башни по отображаемому углу и наклону корпуса. */
  private applyTurretRotation(side: TurnSide): void {
    const tank = this.getTank(side);
    if (!tank?.turret) return;
    const display = this.getSideDisplayElevation(side);
    tank.turret.rotation = turretLocalRotationRad(
      sideFacing(side),
      display,
      tank.root.rotation,
    );
  }

  /** Зажимает целевой угол стороны под лимиты оружия и (опционально) синхронизирует display. */
  private clampSideElevation(side: TurnSide, snapDisplay: boolean): number {
    const limits = this.getSideAimLimits(side);
    const angle = clampElevation(this.getSideAngle(side), limits);
    this.setSideAngle(side, angle);
    this.displayElevationDeg[side] = snapDisplay
      ? angle
      : clampElevation(this.displayElevationDeg[side], limits);
    this.applyTurretRotation(side);
    return angle;
  }

  /** Синхронизирует отображаемый угол стороны с текущим целевым (например, прицел бота). */
  private syncSideDisplayElevation(side: TurnSide): number {
    const display = clampElevation(this.getSideAngle(side), this.getSideAimLimits(side));
    this.displayElevationDeg[side] = display;
    this.applyTurretRotation(side);
    return display;
  }

  /** Плавно ведёт display каждой живой стороны и выставляет turret.rotation с учётом наклона. */
  private updateTurretVisuals(dt: number): void {
    for (const side of ['player', 'enemy'] as const) {
      const tank = this.getTank(side);
      if (!tank?.turret) continue;
      if (this.tankDestruction[side].started || !tank.root.visible) continue;
      const limits = this.getSideAimLimits(side);
      const current = clampElevation(this.displayElevationDeg[side], limits);
      const target = clampElevation(this.getSideAngle(side), limits);
      const display = smoothElevationDeg(current, target, TANK_FX.turretLerp, dt, limits);
      this.displayElevationDeg[side] = display;
      tank.turret.rotation = turretLocalRotationRad(
        sideFacing(side),
        display,
        tank.root.rotation,
      );
    }
  }

  private clampPlayerAngle(): void {
    this.clampSideElevation(this.getControlledSide(), true);
  }

  private handleWeaponInput(): void {
    if (this.tutorialState) return;
    const side = this.getControlledSide();
    const roster = this.getSideWeapons(side);
    for (let i = 0; i < this.weaponKeys.length; i += 1) {
      if (!Phaser.Input.Keyboard.JustDown(this.weaponKeys[i])) continue;
      const weapon = roster[i];
      if (weapon) this.selectPlayerWeapon(weapon);
    }
  }

  private createResultLayer(): void {
    this.resultLayer = this.add.container(0, 0).setDepth(DEPTH.RESULT).setVisible(false);

    const shade = this.add.graphics();
    shade.fillStyle(toPhaserColor(UI.hpBack), RESULT_UI.shadeAlpha);
    shade.fillRect(0, 0, GAME.width, GAME.height);
    this.resultShadeGraphics = shade;
    this.resultLayer.add(shade);

    this.resultCard = this.add.container(RESULT_UI.cardX, RESULT_UI.cardY);
    this.resultLayer.add(this.resultCard);

    this.resultCardGraphics = this.add.graphics();
    this.resultGlowGraphics = this.add.graphics();
    this.resultIconGraphics = this.add.graphics();
    this.resultCard.add([
      this.resultCardGraphics,
      this.resultGlowGraphics,
      this.resultIconGraphics,
    ]);

    this.resultTitle = this.add
      .text(0, RESULT_UI.titleY, '', textStyle(RESULT_UI.titleFontSize, UI.textLight))
      .setOrigin(0.5)
      .setStroke(UI.panelEdge, RESULT_UI.titleStroke)
      .setShadow(
        0,
        RESULT_UI.titleShadowOffsetY,
        UI.panelEdge,
        RESULT_UI.titleShadowBlur,
        true,
        true,
      );
    this.resultCard.add(this.resultTitle);

    this.resultSubtitle = this.add
      .text(
        0,
        RESULT_UI.subtitleY,
        '',
        textStyle(RESULT_UI.subtitleFontSize, UI.textMuted, { fontStyle: 'normal' }),
      )
      .setOrigin(0.5)
      .setAlign('center')
      .setWordWrapWidth(RESULT_UI.subtitleWrapWidth);
    this.resultCard.add(this.resultSubtitle);

    this.resultStatsGraphics = this.add.graphics();
    this.resultCard.add(this.resultStatsGraphics);

    const statSpacing = RESULT_UI.statWidth + RESULT_UI.statGap;
    const valueStyle = textStyle(RESULT_UI.statValueSize, UI.textLight);
    const labelStyle = textStyle(RESULT_UI.statLabelSize, UI.textMuted);
    this.resultTurnsText = this.add
      .text(-statSpacing, RESULT_UI.statValueY, '0', { ...valueStyle })
      .setOrigin(0.5);
    this.resultAccuracyText = this.add
      .text(0, RESULT_UI.statValueY, '0', { ...valueStyle })
      .setOrigin(0.5);
    this.resultDamageText = this.add
      .text(statSpacing, RESULT_UI.statValueY, '0', { ...valueStyle })
      .setOrigin(0.5);
    this.resultTurnsLabel = this.add
      .text(-statSpacing, RESULT_UI.statLabelY, tr('ХОДЫ', 'TURNS'), { ...labelStyle })
      .setOrigin(0.5);
    this.resultAccuracyLabel = this.add
      .text(0, RESULT_UI.statLabelY, tr('ТОЧНОСТЬ', 'ACCURACY'), { ...labelStyle })
      .setOrigin(0.5);
    this.resultDamageLabel = this.add
      .text(statSpacing, RESULT_UI.statLabelY, tr('УРОН', 'DAMAGE'), { ...labelStyle })
      .setOrigin(0.5);
    this.resultCard.add([
      this.resultTurnsText,
      this.resultAccuracyText,
      this.resultDamageText,
      this.resultTurnsLabel,
      this.resultAccuracyLabel,
      this.resultDamageLabel,
    ]);

    this.resultButton = create3DButton(this, {
      x: 0,
      y: RESULT_UI.buttonY,
      width: RESULT_UI.buttonWidth,
      height: RESULT_UI.buttonHeight,
      radius: RESULT_UI.buttonRadius,
      label: tr('ЗАНОВО (R)', 'RESTART (R)'),
      fontSize: RESULT_UI.buttonFontSize,
      scheme: 'fire',
      enabled: false,
      onClick: () => this.continueFromResult(),
    });
    this.resultCard.add(this.resultButton.root);

    this.drawResultStats();
    this.drawResultVisuals(true);
    this.resultCard.setScale(RESULT_UI.popInScale).setAlpha(0);
  }

  /** Фон карточки результата: тень, тёмный градиент, кромки и рамка цвета исхода. */
  private drawResultCard(playerWon: boolean): void {
    const g = this.resultCardGraphics;
    const width = RESULT_UI.cardWidth;
    const height = RESULT_UI.cardHeight;
    const halfW = width / 2;
    const halfH = height / 2;
    const radius = RESULT_UI.cardRadius;
    const faceHeight = height - RESULT_UI.cardEdgeDepth;
    const faceRadius = Math.min(radius, faceHeight / 2);
    const frameColor = toPhaserColor(playerWon ? UI.gold : UI.red);

    g.clear();
    // Мягкая тень под карточкой.
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-halfW, -halfH + 10, width, height, radius);
    // Тёмная нижняя грань карточки.
    g.fillStyle(toPhaserColor(UI.panelEdge), 1);
    g.fillRoundedRect(-halfW, -halfH, width, height, radius);
    // Лицевая часть: вертикальный градиент panelLight → panel.
    g.fillGradientStyle(
      toPhaserColor(UI.panelLight),
      toPhaserColor(UI.panelLight),
      toPhaserColor(UI.panel),
      toPhaserColor(UI.panel),
      1,
      1,
      1,
      1,
    );
    g.fillRoundedRect(-halfW, -halfH, width, faceHeight, faceRadius);
    // Дополнительная тёмная полоса в нижней части лица для глубины.
    g.fillStyle(toPhaserColor(UI.panelEdge), 0.22);
    g.fillRoundedRect(
      -halfW + 3,
      -halfH + faceHeight * 0.58,
      width - 6,
      faceHeight * 0.42 - 1,
      Math.max(0, faceRadius - 3),
    );
    // Верхний глянцевый блик.
    g.fillStyle(0xffffff, 0.07);
    g.fillRoundedRect(-halfW + 14, -halfH + 6, width - 28, 18, 6);
    // Внутренняя светлая кромка.
    g.lineStyle(2, 0xffffff, 0.14);
    g.strokeRoundedRect(
      -halfW + 3,
      -halfH + 3,
      width - 6,
      faceHeight - 6,
      Math.max(0, faceRadius - 3),
    );
    // Тонкая цветная рамка (золото/красный).
    g.lineStyle(2, frameColor, 0.5);
    g.strokeRoundedRect(-halfW + 1, -halfH + 1, width - 2, height - 2, Math.max(0, radius - 1));
  }

  /** Свечение, лучи, звёзды и векторная иконка кубка для победы/поражения. */
  private drawResultVisuals(playerWon: boolean): void {
    const glow = this.resultGlowGraphics;
    const icon = this.resultIconGraphics;
    const accentColor = playerWon ? UI.gold : UI.red;
    const outerColor = playerWon ? UI.gold : UI.blue;
    const accent = toPhaserColor(accentColor);
    const outer = toPhaserColor(outerColor);
    const cardHalfW = RESULT_UI.cardWidth / 2;
    const cardHalfH = RESULT_UI.cardHeight / 2;

    glow.clear();
    // Многослойное геометрическое свечение за заголовком (скруглённые плашки).
    glow.fillStyle(outer, 0.05);
    glow.fillRoundedRect(-cardHalfW + 35, RESULT_UI.titleGlowY - 70, cardHalfW * 2 - 70, 140, 14);
    glow.fillStyle(accent, 0.07);
    glow.fillRoundedRect(-cardHalfW + 85, RESULT_UI.titleGlowY - 54, cardHalfW * 2 - 170, 108, 12);
    glow.fillStyle(accent, 0.1);
    glow.fillRoundedRect(-cardHalfW + 140, RESULT_UI.titleGlowY - 38, cardHalfW * 2 - 280, 76, 10);
    // Свечение вокруг иконки: вложенные скруглённые квадраты вместо кругов.
    const glowOuter = RESULT_UI.iconGlowRadius + 20;
    const glowMid = RESULT_UI.iconGlowRadius;
    const glowInner = RESULT_UI.iconGlowRadius - 16;
    glow.fillStyle(accent, 0.05);
    glow.fillRoundedRect(-glowOuter, RESULT_UI.iconY - glowOuter, glowOuter * 2, glowOuter * 2, 14);
    glow.fillStyle(accent, 0.08);
    glow.fillRoundedRect(-glowMid, RESULT_UI.iconY - glowMid, glowMid * 2, glowMid * 2, 12);
    glow.fillStyle(accent, 0.12);
    glow.fillRoundedRect(-glowInner, RESULT_UI.iconY - glowInner, glowInner * 2, glowInner * 2, 10);
    // Лучи-искры вокруг верхней части иконки.
    const rayAngles = [-150, -120, -90, -60, -30];
    for (const deg of rayAngles) {
      const rad = Phaser.Math.DegToRad(deg);
      const inner = RESULT_UI.iconGlowRadius + 4;
      const outerR = inner + (deg === -90 ? 12 : 8);
      glow.lineStyle(3, accent, playerWon ? 0.5 : 0.35);
      glow.lineBetween(
        Math.cos(rad) * inner,
        RESULT_UI.iconY + Math.sin(rad) * inner,
        Math.cos(rad) * outerR,
        RESULT_UI.iconY + Math.sin(rad) * outerR,
      );
    }
    // Декоративные звёздочки по углам.
    drawSparkle(glow, -cardHalfW + 60, -cardHalfH + 88, 10, accent, 0.5);
    drawSparkle(glow, cardHalfW - 58, -cardHalfH + 72, 12, accent, 0.42);
    drawSparkle(glow, -cardHalfW + 138, -cardHalfH + 44, 5, accent, 0.35);
    drawSparkle(glow, cardHalfW - 134, -cardHalfH + 128, 6, accent, 0.35);

    this.drawTrophyIcon(icon, 0, RESULT_UI.iconY, playerWon);
  }

  /** Векторный кубок: золотой со звездой для победы, приглушённый с трещиной для поражения. */
  private drawTrophyIcon(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    playerWon: boolean,
  ): void {
    const palette = playerWon
      ? {
          main: UI.gold,
          light: THEME.colors.actors.player.light,
          dark: THEME.colors.actors.player.shadow,
          edge: THEME.colors.actors.player.dark,
          emblem: '#fff7d6',
        }
      : {
          main: THEME.colors.terrain.rockLight,
          light: UI.textMuted,
          dark: THEME.colors.terrain.rockDark,
          edge: THEME.colors.terrain.rockDark,
          emblem: THEME.colors.actors.enemy.light,
        };

    g.clear();
    // Угловатые ручки кубка (скруглённые прямоугольные скобы; внутреннюю часть перекроет чаша).
    g.lineStyle(6, toPhaserColor(palette.dark), 1);
    g.strokeRoundedRect(cx - 36, cy - 33, 16, 22, 4);
    g.strokeRoundedRect(cx + 20, cy - 33, 16, 22, 4);
    // Тень-основание под кубком.
    g.fillStyle(toPhaserColor(UI.panelEdge), 0.55);
    g.fillRoundedRect(cx - 28, cy + 27, 56, 12, 4);
    // Ножка и подставка.
    g.fillStyle(toPhaserColor(palette.dark), 1);
    g.fillRoundedRect(cx - 5, cy + 2, 10, 18, 3);
    g.fillRoundedRect(cx - 14, cy + 16, 28, 7, 3);
    g.fillStyle(toPhaserColor(palette.edge), 1);
    g.fillRoundedRect(cx - 22, cy + 21, 44, 9, 4);
    g.fillStyle(toPhaserColor(palette.main), 1);
    g.fillRoundedRect(cx - 20, cy + 21, 40, 5, 2.5);
    // Чаша кубка.
    const bowlPoints = [
      new Phaser.Math.Vector2(cx - 22, cy - 36),
      new Phaser.Math.Vector2(cx + 22, cy - 36),
      new Phaser.Math.Vector2(cx + 16, cy - 8),
      new Phaser.Math.Vector2(cx + 7, cy + 4),
      new Phaser.Math.Vector2(cx, cy + 7),
      new Phaser.Math.Vector2(cx - 7, cy + 4),
      new Phaser.Math.Vector2(cx - 16, cy - 8),
    ];
    g.fillStyle(toPhaserColor(palette.dark), 1);
    g.fillPoints(
      bowlPoints.map((p) => new Phaser.Math.Vector2(p.x, p.y + 2)),
      true,
    );
    g.fillStyle(toPhaserColor(palette.main), 1);
    g.fillPoints(bowlPoints, true);
    // Верхний обод.
    g.fillStyle(toPhaserColor(palette.edge), 1);
    g.fillRoundedRect(cx - 25, cy - 41, 50, 8, 4);
    g.fillStyle(toPhaserColor(palette.light), 1);
    g.fillRoundedRect(cx - 23, cy - 40, 46, 4, 2);
    // Блик на чаше.
    g.fillStyle(toPhaserColor(palette.light), 0.75);
    g.fillRoundedRect(cx - 16, cy - 29, 6, 20, 3);
    // Эмблема: звезда для победы или трещина для поражения.
    if (playerWon) {
      g.fillStyle(toPhaserColor(palette.emblem), 0.95);
      g.fillPoints(buildStarPoints(cx, cy - 17, 9, 4, 5), true);
    } else {
      g.lineStyle(3, toPhaserColor(UI.panelEdge), 0.85);
      g.lineBetween(cx + 3, cy - 33, cx - 3, cy - 20);
      g.lineBetween(cx - 3, cy - 20, cx + 5, cy - 9);
    }
  }

  /** Три тёмные ячейки статистики боя (ходы, точность, урон). */
  private drawResultStats(): void {
    const g = this.resultStatsGraphics;
    const spacing = RESULT_UI.statWidth + RESULT_UI.statGap;
    g.clear();
    for (const x of [-spacing, 0, spacing]) {
      const left = x - RESULT_UI.statWidth / 2;
      const top = RESULT_UI.statsY - RESULT_UI.statHeight / 2;
      g.fillStyle(toPhaserColor(UI.panelEdge), 0.7);
      g.fillRoundedRect(
        left,
        top,
        RESULT_UI.statWidth,
        RESULT_UI.statHeight,
        RESULT_UI.statRadius,
      );
      g.lineStyle(1.5, toPhaserColor(UI.panelLight), 0.85);
      g.strokeRoundedRect(
        left + 1,
        top + 1,
        RESULT_UI.statWidth - 2,
        RESULT_UI.statHeight - 2,
        Math.max(0, RESULT_UI.statRadius - 1),
      );
      g.fillStyle(0xffffff, 0.06);
      g.fillRoundedRect(left + 6, top + 4, RESULT_UI.statWidth - 12, 12, 6);
    }
  }

  /** Обновляет три значения статистики боя перед показом экрана результата. */
  private updateResultStats(): void {
    const { shotsFired, shotsHit, damageDealt } = this.battleStats;
    const accuracy =
      shotsFired > 0 ? `${Math.round((100 * shotsHit) / shotsFired)}%` : '—';
    this.resultTurnsText.setText(`${this.turn.turnNumber}`);
    this.resultAccuracyText.setText(accuracy);
    this.resultDamageText.setText(formatBattleNumber(damageDealt));
  }

  /** Тексты экрана результата по сохранённому исходу (обновляются при смене языка). */
  private refreshResultTexts(): void {
    const view = this.resultView;
    if (!view || !this.resultTitle || !this.resultSubtitle || !this.resultButton) return;
    if (view.action === 'next' && view.nextLevel) {
      this.resultTitle.setText(tr('УРОВЕНЬ ПРОЙДЕН!', 'LEVEL COMPLETE!'));
      let subtitle = tr(
        `Следующий уровень: «${view.nextLevel.name}»`,
        `Next level: "${view.nextLevel.name}"`,
      );
      if (view.nextPhase === 2) {
        subtitle += tr(' · ФАЗА 2', ' · PHASE 2');
      }
      this.resultSubtitle.setText(subtitle);
      this.resultButton.setLabel(tr('ДАЛЬШЕ (R)', 'NEXT (R)'));
      return;
    }
    if (view.action === 'reset') {
      this.resultTitle.setText(tr('КАМПАНИЯ ПРОЙДЕНА!', 'CAMPAIGN COMPLETE!'));
      this.resultSubtitle.setText(
        tr(
          'Все 4 уровня пройдены! Фаза 2: враг точнее и больнее.',
          'All 4 levels completed! Phase 2: the enemy is more accurate and hits harder.',
        ),
      );
      this.resultButton.setLabel(tr('ЗАНОВО (R)', 'RESTART (R)'));
      return;
    }
    this.resultTitle.setText(tr('ПОРАЖЕНИЕ', 'DEFEAT'));
    this.resultSubtitle.setText(tr('Ваш танк уничтожен.', 'Your tank has been destroyed.'));
    this.resultButton.setLabel(tr('ПОВТОРИТЬ (R)', 'RETRY (R)'));
  }

  /** Оверлеи меню, паузы и настроек: создаются один раз в create(), скрыты по умолчанию. */
  private createOverlays(): void {
    this.menuOverlay = this.createMenuOverlay();
    this.pauseOverlay = this.createPauseOverlay();
    this.settingsOverlay = this.createSettingsOverlay();
    this.syncOverlayKeyboardHints();
  }

  private createOverlayLayer(depth: number): OverlayLayer {
    const root = this.add.container(0, 0).setDepth(depth).setVisible(false);
    const shade = this.add.graphics();
    root.add(shade);
    return {
      root,
      buttons: [],
      extraInputs: [],
      shade,
      shadeAlpha: 0,
    };
  }

  private addOverlayPanel(
    layer: OverlayLayer,
    width: number,
    height: number,
    shadeAlpha: number,
    panelY: number,
    titleY: number,
  ): void {
    layer.shadeAlpha = shadeAlpha;
    layer.shade.clear();
    layer.shade.fillStyle(toPhaserColor(UI.hpBack), shadeAlpha);
    layer.shade.fillRect(0, 0, GAME.width, GAME.height);

    const panel = this.add.graphics().setPosition(GAME.width / 2, panelY);
    this.drawOverlayPanelCard(panel, width, height, titleY - panelY);
    layer.root.add(panel);
  }

  /** Тёмная нейтральная панель оверлея: тень, градиент, блик и геометрическое свечение. */
  private drawOverlayPanelCard(
    g: Phaser.GameObjects.Graphics,
    width: number,
    height: number,
    glowLocalY: number,
  ): void {
    const halfW = width / 2;
    const halfH = height / 2;
    const radius = OVERLAY_LAYOUT.panelRadius;
    const faceHeight = height - OVERLAY_LAYOUT.panelEdgeDepth;
    const faceRadius = Math.min(radius, faceHeight / 2);
    const accent = toPhaserColor(UI.textLight);

    g.clear();
    // Тень под панелью.
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-halfW, -halfH + 8, width, height, radius);
    // Тёмная нижняя грань.
    g.fillStyle(toPhaserColor(UI.panelEdge), 1);
    g.fillRoundedRect(-halfW, -halfH, width, height, radius);
    // Лицевая часть: нейтральный тёмный градиент panelLight → panel.
    g.fillGradientStyle(
      toPhaserColor(UI.panelLight),
      toPhaserColor(UI.panelLight),
      toPhaserColor(UI.panel),
      toPhaserColor(UI.panel),
      1,
      1,
      1,
      1,
    );
    g.fillRoundedRect(-halfW, -halfH, width, faceHeight, faceRadius);
    // Верхний глянцевый блик.
    g.fillStyle(0xffffff, 0.07);
    g.fillRoundedRect(-halfW + 14, -halfH + 5, width - 28, 16, 6);
    // Геометрическое свечение за заголовком (скруглённые плашки вместо овалов).
    const glowW = width - OVERLAY_LAYOUT.glowWidthInset;
    const glowH = OVERLAY_LAYOUT.glowHeight;
    g.fillStyle(accent, 0.04);
    g.fillRoundedRect(-glowW / 2, glowLocalY - glowH / 2, glowW, glowH, 14);
    g.fillStyle(accent, 0.05);
    g.fillRoundedRect(
      -(glowW - 80) / 2,
      glowLocalY - (glowH - 26) / 2,
      glowW - 80,
      glowH - 26,
      12,
    );
    g.fillStyle(accent, 0.07);
    g.fillRoundedRect(
      -(glowW - 170) / 2,
      glowLocalY - (glowH - 52) / 2,
      glowW - 170,
      glowH - 52,
      10,
    );
    // Внутренняя светлая кромка без цветной рамки.
    g.lineStyle(OVERLAY_LAYOUT.panelBorderWidth, 0xffffff, 0.1);
    g.strokeRoundedRect(
      -halfW + 2,
      -halfH + 2,
      width - 4,
      faceHeight - 4,
      Math.max(0, faceRadius - 2),
    );
    // Декоративные искры в верхних углах.
    drawSparkle(
      g,
      -halfW + OVERLAY_LAYOUT.sparkleInsetX,
      -halfH + OVERLAY_LAYOUT.sparkleInsetY,
      7,
      accent,
      0.45,
    );
    drawSparkle(
      g,
      halfW - OVERLAY_LAYOUT.sparkleInsetX,
      -halfH + OVERLAY_LAYOUT.sparkleInsetY,
      5,
      accent,
      0.32,
    );
  }

  /** Единый стиль заголовков оверлеев: тёмная обводка и тень. */
  private styleOverlayTitle(title: Phaser.GameObjects.Text): void {
    title.setStroke(UI.panelEdge, OVERLAY_LAYOUT.titleStroke);
    title.setShadow(
      0,
      OVERLAY_LAYOUT.titleShadowOffsetY,
      UI.panelEdge,
      OVERLAY_LAYOUT.titleShadowBlur,
      true,
      true,
    );
  }

  private addOverlayText(
    layer: OverlayLayer,
    x: number,
    y: number,
    text: string,
    fontSize: number,
    color: string = UI.textLight,
    bold: boolean = true,
    alpha: number = 1,
  ): Phaser.GameObjects.Text {
    const label = this.add
      .text(x, y, text, textStyle(fontSize, color, { fontStyle: bold ? 'bold' : 'normal' }))
      .setOrigin(0.5)
      .setAlpha(alpha);
    layer.root.add(label);
    return label;
  }

  private addOverlayButton(
    layer: OverlayLayer,
    x: number,
    y: number,
    width: number,
    height: number,
    text: string,
    primary: boolean,
    onClick: () => void,
    fontSize: number,
    radius: number = OVERLAY_LAYOUT.menuSecondaryRadius,
  ): Button3D {
    const button = create3DButton(this, {
      x,
      y,
      width,
      height,
      radius,
      label: text,
      fontSize,
      scheme: primary ? 'fire' : 'secondary',
      onClick,
    });
    button.hitArea.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      // Клик по кнопке (например, «ИГРАТЬ»/«Продолжить») не должен целиться в ту же точку.
      this.aimSuppressedPointerId = pointer?.id ?? -1;
    });
    layer.root.add(button.root);
    layer.buttons.push(button);
    return button;
  }

  /** Строка-переключатель настроек: нейтральная scrim-карточка и прямоугольный индикатор состояния. */
  private drawSettingRow(g: Phaser.GameObjects.Graphics, enabled: boolean): void {
    const width = SETTINGS_UI.rowWidth;
    const height = SETTINGS_UI.rowHeight;
    const halfW = width / 2;
    const halfH = height / 2;
    const radius = OVERLAY_LAYOUT.settingsRowRadius;

    g.clear();
    // Нейтральная тёмная scrim-подложка строки без цветной рамки.
    g.fillStyle(HUD_SCRIM_COLOR, HUD_SCRIM_ALPHA);
    g.fillRoundedRect(-halfW, -halfH, width, height, radius);
    if (enabled) {
      g.fillStyle(toPhaserColor(UI.green), 0.95);
      g.fillRoundedRect(-halfW + 5, -halfH + 10, 4, height - 20, 2);
    }
    // Индикатор состояния справа: зелёный при включении, нейтральный тёмный при выключении.
    const pillW = OVERLAY_LAYOUT.settingsPillWidth;
    const pillH = OVERLAY_LAYOUT.settingsPillHeight;
    const pillR = Math.min(OVERLAY_LAYOUT.settingsPillRadius, pillH / 2);
    const pillX = halfW - OVERLAY_LAYOUT.settingsRowPaddingRight - pillW / 2;
    const pillY = OVERLAY_LAYOUT.settingsPillOffsetY;
    g.fillStyle(toPhaserColor(enabled ? ACTORS.acid.mid : UI.panelLight), 1);
    g.fillRoundedRect(pillX - pillW / 2, pillY - pillH / 2, pillW, pillH, pillR);
    if (enabled) {
      g.fillStyle(0xffffff, 0.24);
      g.fillRoundedRect(pillX - pillW / 2 + 4, pillY - pillH / 2 + 3, pillW - 8, 8, 4);
    }
  }

  private createMenuOverlay(): OverlayLayer {
    const cx = GAME.width / 2;
    const layer = this.createOverlayLayer(MENU_UI.depth);
    this.addOverlayPanel(
      layer,
      MENU_UI.panelWidth,
      MENU_UI.panelHeight,
      MENU_UI.shadeAlpha,
      MENU_UI.panelY,
      MENU_UI.titleY,
    );
    const title = this.addOverlayText(
      layer,
      cx,
      MENU_UI.titleY,
      'TOPTANKS',
      MENU_UI.titleFontSize,
      UI.textLight,
    );
    this.styleOverlayTitle(title);
    this.menuSubtitleText = this.addOverlayText(
      layer,
      cx,
      MENU_UI.subtitleY,
      tr('Танковая артиллерия', 'Tank artillery'),
      MENU_UI.subtitleFontSize,
      UI.textMuted,
      false,
      0.95,
    );
    this.menuInfoText = this.addOverlayText(
      layer,
      cx,
      MENU_UI.infoY,
      '',
      MENU_UI.infoFontSize,
      UI.textLight,
    );
    this.menuPlayButton = this.addOverlayButton(
      layer,
      cx,
      MENU_UI.playY,
      OVERLAY_LAYOUT.menuPrimaryWidth,
      OVERLAY_LAYOUT.menuPrimaryHeight,
      tr('ИГРАТЬ', 'PLAY'),
      true,
      () => this.startFromMenu(),
      MENU_UI.buttonFontSize,
      OVERLAY_LAYOUT.menuPrimaryRadius,
    );
    this.menuRestartButton = this.addOverlayButton(
      layer,
      cx,
      MENU_UI.restartY,
      OVERLAY_LAYOUT.menuSecondaryWidth,
      OVERLAY_LAYOUT.menuSecondaryHeight,
      tr('НАЧАТЬ ЗАНОВО', 'START OVER'),
      false,
      () => this.restartCampaignFromMenu(),
      MENU_UI.secondaryButtonFontSize,
      OVERLAY_LAYOUT.menuSecondaryRadius,
    );
    this.menuSettingsButton = this.addOverlayButton(
      layer,
      cx,
      MENU_UI.settingsY,
      OVERLAY_LAYOUT.menuSecondaryWidth,
      OVERLAY_LAYOUT.menuSecondaryHeight,
      tr('НАСТРОЙКИ', 'SETTINGS'),
      false,
      () => this.openSettingsFromMenu(),
      MENU_UI.secondaryButtonFontSize,
      OVERLAY_LAYOUT.menuSecondaryRadius,
    );
    this.menuHintText = this.addOverlayText(
      layer,
      cx,
      MENU_UI.hintY,
      tr('Enter / Пробел — играть', 'Enter / Space — play'),
      MENU_UI.hintFontSize,
      UI.textMuted,
      false,
      OVERLAY_UI.hintAlpha,
    );
    return layer;
  }

  private createPauseOverlay(): OverlayLayer {
    const cx = GAME.width / 2;
    const layer = this.createOverlayLayer(PAUSE_UI.depth);
    this.addOverlayPanel(
      layer,
      PAUSE_UI.panelWidth,
      PAUSE_UI.panelHeight,
      PAUSE_UI.shadeAlpha,
      PAUSE_UI.panelY,
      PAUSE_UI.titleY,
    );
    this.pauseTitleText = this.addOverlayText(
      layer,
      cx,
      PAUSE_UI.titleY,
      tr('ПАУЗА', 'PAUSE'),
      PAUSE_UI.titleFontSize,
      UI.textLight,
    );
    this.styleOverlayTitle(this.pauseTitleText);
    this.pauseInfoText = this.addOverlayText(
      layer,
      cx,
      PAUSE_UI.infoY,
      '',
      PAUSE_UI.infoFontSize,
      UI.textLight,
      true,
      OVERLAY_UI.hintAlpha,
    );
    this.pauseResumeButton = this.addOverlayButton(
      layer,
      cx,
      PAUSE_UI.resumeY,
      PAUSE_UI.buttonWidth,
      PAUSE_UI.buttonHeight,
      tr('ПРОДОЛЖИТЬ', 'RESUME'),
      true,
      () => this.resumeFromPause(),
      PAUSE_UI.buttonFontSize,
      PAUSE_UI.buttonRadius,
    );
    this.pauseRestartButton = this.addOverlayButton(
      layer,
      cx,
      PAUSE_UI.restartY,
      PAUSE_UI.buttonWidth,
      PAUSE_UI.buttonHeight,
      tr('ЗАНОВО', 'RESTART'),
      false,
      () => this.restartFromPause(),
      PAUSE_UI.buttonFontSize,
      PAUSE_UI.buttonRadius,
    );
    this.pauseSettingsButton = this.addOverlayButton(
      layer,
      cx,
      PAUSE_UI.settingsY,
      PAUSE_UI.buttonWidth,
      PAUSE_UI.buttonHeight,
      tr('НАСТРОЙКИ', 'SETTINGS'),
      false,
      () => this.openSettingsFromPause(),
      PAUSE_UI.buttonFontSize,
      PAUSE_UI.buttonRadius,
    );
    this.pauseExitButton = this.addOverlayButton(
      layer,
      cx,
      PAUSE_UI.exitY,
      PAUSE_UI.buttonWidth,
      PAUSE_UI.buttonHeight,
      tr('ВЫХОД', 'EXIT'),
      false,
      () => this.exitToMenuFromPause(),
      PAUSE_UI.buttonFontSize,
      PAUSE_UI.buttonRadius,
    );
    this.pauseHintText = this.addOverlayText(
      layer,
      cx,
      PAUSE_UI.hintY,
      tr('Esc — продолжить', 'Esc — resume'),
      PAUSE_UI.hintFontSize,
      UI.textMuted,
      false,
      OVERLAY_UI.hintAlpha,
    );
    return layer;
  }

  private createSettingsOverlay(): OverlayLayer {
    const cx = GAME.width / 2;
    const layer = this.createOverlayLayer(SETTINGS_UI.depth);
    this.addOverlayPanel(
      layer,
      SETTINGS_UI.panelWidth,
      SETTINGS_UI.panelHeight,
      SETTINGS_UI.shadeAlpha,
      SETTINGS_UI.panelY,
      SETTINGS_UI.titleY,
    );
    this.settingsTitleText = this.addOverlayText(
      layer,
      cx,
      SETTINGS_UI.titleY,
      tr('НАСТРОЙКИ', 'SETTINGS'),
      SETTINGS_UI.titleFontSize,
      UI.textLight,
    );
    this.styleOverlayTitle(this.settingsTitleText);

    this.settingsRows = [];
    const pillX =
      SETTINGS_UI.rowWidth / 2 -
      OVERLAY_LAYOUT.settingsRowPaddingRight -
      OVERLAY_LAYOUT.settingsPillWidth / 2;
    SETTING_KEYS.forEach((key, index) => {
      const y = SETTINGS_UI.rowYs[index] ?? SETTINGS_UI.rowYs[0];
      const contentY = y + OVERLAY_LAYOUT.settingsPillOffsetY;
      const background = this.add.graphics().setPosition(cx, y);
      const label = this.add
        .text(
          cx - SETTINGS_UI.rowWidth / 2 + OVERLAY_LAYOUT.settingsRowPaddingLeft,
          contentY,
          SETTING_TITLES[key],
          textStyle(SETTINGS_UI.rowFontSize, UI.textLight),
        )
        .setOrigin(0, 0.5);
      const stateText = this.add
        .text(
          cx + pillX,
          contentY,
          tr('ВКЛ', 'ON'),
          textStyle(OVERLAY_LAYOUT.settingsPillFontSize, UI.textLight),
        )
        .setOrigin(0.5, 0.5);
      const hitArea = this.add
        .rectangle(cx, y, SETTINGS_UI.rowWidth, SETTINGS_UI.rowHeight, 0x000000, 0.001)
        .setInteractive({ useHandCursor: true });
      hitArea.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (!hitArea.input?.enabled) return;
        this.aimSuppressedPointerId = pointer?.id ?? -1;
        this.toggleSettingFromUi(key);
      });
      const row: SettingRowView = {
        key,
        background,
        label,
        stateText,
        redraw: (enabled: boolean) => this.drawSettingRow(background, enabled),
      };
      layer.root.add([background, label, stateText, hitArea]);
      layer.extraInputs.push(hitArea);
      this.settingsRows.push(row);
    });

    this.settingsBackButton = this.addOverlayButton(
      layer,
      cx,
      SETTINGS_UI.backY,
      SETTINGS_UI.backWidth,
      SETTINGS_UI.backHeight,
      tr('НАЗАД', 'BACK'),
      false,
      () => this.closeSettings(),
      SETTINGS_UI.backFontSize,
      OVERLAY_LAYOUT.menuSecondaryRadius,
    );
    this.settingsHintText = this.addOverlayText(
      layer,
      cx,
      SETTINGS_UI.hintY,
      tr('Esc — назад', 'Esc — back'),
      SETTINGS_UI.hintFontSize,
      UI.textMuted,
      false,
      OVERLAY_UI.hintAlpha,
    );
    return layer;
  }

  /** Показывает/скрывает слой и включает/выключает ввод его кнопок (скрытые не ловят клики). */
  private setLayerVisible(layer: OverlayLayer, visible: boolean): void {
    layer.root.setVisible(visible);
    for (const button of layer.buttons) {
      if (button.hitArea.input) {
        button.hitArea.input.enabled = visible && button.root.visible;
      }
    }
    for (const hitArea of layer.extraInputs) {
      if (hitArea.input) {
        hitArea.input.enabled = visible && hitArea.visible;
      }
    }
  }

  private hideAllOverlays(): void {
    this.setLayerVisible(this.menuOverlay, false);
    this.setLayerVisible(this.pauseOverlay, false);
    this.setLayerVisible(this.settingsOverlay, false);
  }

  private hasCampaignProgress(): boolean {
    return this.campaign.wins > 0 || this.campaign.levelIndex > 0;
  }

  private showMenuOverlay(): void {
    this.setLayerVisible(this.pauseOverlay, false);
    this.setLayerVisible(this.settingsOverlay, false);
    this.cameraController?.pause();
    this.resetCameraGestures();
    const hasProgress = this.hasCampaignProgress();
    this.menuRestartButton.setVisible(hasProgress);
    const settingsY = hasProgress ? MENU_UI.settingsWithRestartY : MENU_UI.settingsY;
    this.menuSettingsButton.setPosition(GAME.width / 2, settingsY);
    this.updateLevelInfoTexts();
    this.setLayerVisible(this.menuOverlay, true);
  }

  private showPauseOverlay(): void {
    this.setLayerVisible(this.menuOverlay, false);
    this.setLayerVisible(this.settingsOverlay, false);
    this.updateLevelInfoTexts();
    this.setLayerVisible(this.pauseOverlay, true);
  }

  private showSettingsOverlay(): void {
    this.setLayerVisible(this.menuOverlay, false);
    this.setLayerVisible(this.pauseOverlay, false);
    this.updateSettingsHud();
    this.setLayerVisible(this.settingsOverlay, true);
  }

  /** Подпись уровня/фазы для меню и паузы (и HUD уровня). */
  private getLevelPhaseLabel(): string {
    if (this.isPvp) {
      return tr(
        `ДУЭЛЬ 1v1 · СЧЁТ ${this.pvpSeriesScore.p1} : ${this.pvpSeriesScore.p2}`,
        `DUEL 1v1 · SCORE ${this.pvpSeriesScore.p1} : ${this.pvpSeriesScore.p2}`,
      );
    }
    if (this.meta) {
      return tr(
        `УРОВЕНЬ ${this.meta.request.campaignLevel}/${CAMPAIGN_TOTAL_LEVELS} · ${this.level.name.toUpperCase()}`,
        `LEVEL ${this.meta.request.campaignLevel}/${CAMPAIGN_TOTAL_LEVELS} · ${this.level.name.toUpperCase()}`,
      );
    }
    const levelNumber = this.campaign.levelIndex + 1;
    const phase = getAiPhase(this.campaign.wins);
    return tr(
      `УРОВЕНЬ ${levelNumber}/${LEVELS.length} · ${this.level.name.toUpperCase()} · ФАЗА ${phase}`,
      `LEVEL ${levelNumber}/${LEVELS.length} · ${this.level.name.toUpperCase()} · PHASE ${phase}`,
    );
  }

  private updateLevelInfoTexts(): void {
    if (!this.level) return;
    const info = this.getLevelPhaseLabel();
    const color = UI.textLight;
    if (this.menuInfoText) {
      this.menuInfoText.setText(info);
      this.menuInfoText.setColor(color);
    }
    if (this.pauseInfoText) {
      this.pauseInfoText.setText(info);
      this.pauseInfoText.setColor(color);
    }
  }

  private updateSettingsHud(): void {
    for (const row of this.settingsRows) {
      const enabled = this.settings[row.key];
      row.label.setText(SETTING_TITLES[row.key]);
      row.label.setColor(UI.textLight);
      row.stateText.setText(enabled ? tr('ВКЛ', 'ON') : tr('ВЫКЛ', 'OFF'));
      row.stateText.setColor(UI.textLight);
      row.redraw(enabled);
    }
  }

  /** Live-обновление всех подписей боя/оверлеев при смене языка без перезапуска сцены. */
  private refreshLocalizedTexts(): void {
    if (!this.hudReady || !this.hudRoot || !this.hud) return;
    this.applyPvpTextStyles();
    this.angleLabelText.setText(tr('УГОЛ', 'ANGLE'));
    this.powerLabelText.setText(tr('СИЛА', 'POWER'));
    this.fuelLabelText.setText(tr('ТОПЛИВО', 'FUEL'));
    // На сенсоре пауза и обзор — квадратные кнопки с векторными иконками без подписей.
    if (!this.hud.chromeIconButtons) {
      this.pauseButton3D?.setLabel(tr('ПАУЗА', 'PAUSE'));
      this.viewButton3D?.setLabel(tr('ОБЗОР', 'OVERVIEW'));
    }
    this.strikeUndoButton3D?.setLabel(tr('ОТМЕНА', 'UNDO'));
    this.strikeClearButton3D?.setLabel(tr('СБРОС', 'CLEAR'));
    this.weaponSelectorTitle?.setText(tr('ВЫБЕРИТЕ ОРУЖИЕ', 'CHOOSE WEAPON'));

    this.refreshStatus();
    this.updateWindHud();
    this.updateUtilityHud();
    this.updateWeaponHud();
    this.updatePvpSeriesHud();
    this.syncStrikeHud();
    if (this.strikeDrag?.touch) this.updateStrikeTouchHint();
    this.refreshFireButton();
    if (this.pvpBannerState) this.drawPvpBannerFrame();
    this.refreshPvpResultTexts();
    if (this.botBadgeLabel && this.botBadgeWeapon) {
      this.botBadgeLabel.setText(this.botBadgeWeapon.name);
    }
    if (this.botPowerText) {
      this.botPowerText.setText(`${tr('СИЛА', 'POWER')} ${Math.round(this.botPowerValue)}`);
    }
    this.refreshTutorialOverlay();

    this.menuSubtitleText?.setText(tr('Танковая артиллерия', 'Tank artillery'));
    this.menuPlayButton?.setLabel(tr('ИГРАТЬ', 'PLAY'));
    this.menuRestartButton?.setLabel(tr('НАЧАТЬ ЗАНОВО', 'START OVER'));
    this.menuSettingsButton?.setLabel(tr('НАСТРОЙКИ', 'SETTINGS'));
    this.menuHintText?.setText(tr('Enter / Пробел — играть', 'Enter / Space — play'));

    this.pauseTitleText?.setText(tr('ПАУЗА', 'PAUSE'));
    this.pauseResumeButton?.setLabel(tr('ПРОДОЛЖИТЬ', 'RESUME'));
    this.pauseRestartButton?.setLabel(tr('ЗАНОВО', 'RESTART'));
    this.pauseSettingsButton?.setLabel(tr('НАСТРОЙКИ', 'SETTINGS'));
    this.pauseExitButton?.setLabel(tr('ВЫХОД', 'EXIT'));
    this.pauseHintText?.setText(tr('Esc — продолжить', 'Esc — resume'));

    this.settingsTitleText?.setText(tr('НАСТРОЙКИ', 'SETTINGS'));
    this.settingsBackButton?.setLabel(tr('НАЗАД', 'BACK'));
    this.settingsHintText?.setText(tr('Esc — назад', 'Esc — back'));
    this.syncOverlayKeyboardHints();
    this.updateSettingsHud();
    this.updateLevelInfoTexts();

    this.resultTurnsLabel?.setText(tr('ХОДЫ', 'TURNS'));
    this.resultAccuracyLabel?.setText(tr('ТОЧНОСТЬ', 'ACCURACY'));
    this.resultDamageLabel?.setText(tr('УРОН', 'DAMAGE'));
    this.refreshResultTexts();
  }

  /** Звук UI-клика: заодно будит AudioContext по пользовательскому жесту. */
  private playUiClick(): void {
    audio.unlock();
    audio.playSfx('click');
  }

  /** Загружает настройки: сразу из кэша/дефолтов, затем асинхронно из PlatformAdapter. */
  private startSettingsLoad(): void {
    this.settings = cachedSettings ? { ...cachedSettings } : { ...SETTINGS.defaults };
    this.applySettings();
    this.updateSettingsHud();

    const token = ++this.settingsLoadToken;
    void getPlatformAdapter()
      .load(SETTINGS.storageKey)
      .then((raw) => {
        if (token !== this.settingsLoadToken || !this.scene.isActive()) return;
        const loaded = parseSettings(raw);
        cachedSettings = { ...loaded };
        this.settings = loaded;
        this.applySettings();
        this.updateSettingsHud();
      })
      .catch(() => undefined);
  }

  private saveSettings(): void {
    cachedSettings = { ...this.settings };
    void getPlatformAdapter()
      .save(SETTINGS.storageKey, serializeSettings(this.settings))
      .catch(() => undefined);
  }

  /** Применяет настройки сразу: музыка/звук в AudioService, тряска — в VfxManager. */
  private applySettings(): void {
    audio.setMusicEnabled(this.settings.music);
    audio.setSoundEnabled(this.settings.sound);
    if (!this.settings.shake && this.cameras?.main) {
      this.cameras.main.shakeEffect.reset();
    }
  }

  /** Мета-режим: громкости уже применены battleBridge, сцена синхронизирует тряску и язык. */
  private syncMetaSettings(settings: MetaGameSettings): void {
    this.settings = {
      music: settings.musicVolume > 0,
      sound: settings.sfxVolume > 0,
      shake: settings.shake,
    };
    // Смена языка в HTML-настройках: onLocaleChange обновит подписи боя без рестарта.
    setLocale(settings.language);
    if (!this.settings.shake && this.cameras?.main) {
      this.cameras.main.shakeEffect.reset();
    }
  }

  private toggleSettingFromUi(key: SettingKey): void {
    if (this.mode !== 'settings') return;
    this.settings = toggleSetting(this.settings, key);
    this.saveSettings();
    this.applySettings();
    this.updateSettingsHud();
    this.playUiClick();
  }

  private openPause(playClick = true): boolean {
    if (this.mode !== 'playing') return false;
    if (this.turn.state === TURN_STATE.BATTLE_END) return false;
    this.pausedForBackground = false;
    this.mode = 'paused';
    this.time.paused = true;
    this.tweens.pauseAll();
    this.cameraController?.pause();
    this.resetCameraGestures();
    this.resetMoveHeld();
    this.clearGhostAim();
    this.closeWeaponSelector();
    this.updateWeaponHud();
    this.syncStrikeHud();
    if (playClick) this.playUiClick();
    this.showPauseOverlay();
    return true;
  }

  /**
   * Фоновая пауза (скрытие вкладки/окна VK, показ рекламы): переводит бой в паузу
   * без звука клика и запоминает, что пауза фоновая.
   * В меню/настройках/уже на паузе или после завершения боя — безопасный no-op.
   */
  public pauseForBackground(): void {
    if (!this.openPause(false)) return;
    this.pausedForBackground = true;
  }

  /**
   * Снимает только фоновую паузу (возврат из фона/после рекламы).
   * Ручную паузу игрока не трогает: без флага метода — no-op.
   */
  public resumeForBackground(): void {
    if (!this.pausedForBackground) return;
    this.pausedForBackground = false;
    if (this.mode !== 'paused') return;
    this.resumeFromPause(false);
  }

  private resumeFromPause(playClick = true): void {
    if (this.mode !== 'paused') return;
    this.pausedForBackground = false;
    this.mode = 'playing';
    this.setLayerVisible(this.pauseOverlay, false);
    this.resumeTimeAndTweens();
    this.cameraController?.resume();
    this.updateTurnTimerHud();
    this.syncStrikeHud();
    if (playClick) this.playUiClick();
  }

  private restartFromPause(): void {
    if (this.mode !== 'paused') return;
    this.pausedForBackground = false;
    this.playUiClick();
    this.resumeTimeAndTweens();
    analytics.track('battle_restart');
    this.campaign.showMenu = false;
    this.scene.restart();
  }

  private exitToMenuFromPause(): void {
    if (this.mode !== 'paused') return;
    this.pausedForBackground = false;
    this.playUiClick();
    this.resumeTimeAndTweens();
    if (this.meta) {
      // В мета-режиме выход возвращает в HTML-меню через MetaApp → battle.exitBattle().
      this.setLayerVisible(this.pauseOverlay, false);
      getBattleRuntime()?.emitExitRequest();
      return;
    }
    this.campaign.showMenu = true;
    this.scene.restart();
  }

  private openSettingsFromMenu(): void {
    if (this.mode !== 'menu') return;
    this.playUiClick();
    this.settingsReturnMode = 'menu';
    this.mode = 'settings';
    this.showSettingsOverlay();
  }

  private openSettingsFromPause(): void {
    if (this.mode !== 'paused') return;
    this.playUiClick();
    if (this.meta) {
      // HTML-модалка настроек S6 поверх паузы; старый Phaser-оверлей не открываем.
      getBattleRuntime()?.emitOpenSettingsRequest();
      return;
    }
    this.settingsReturnMode = 'paused';
    this.mode = 'settings';
    this.showSettingsOverlay();
  }

  private closeSettings(): void {
    if (this.mode !== 'settings') return;
    this.playUiClick();
    this.setLayerVisible(this.settingsOverlay, false);
    if (this.settingsReturnMode === 'paused') {
      this.mode = 'paused';
      this.showPauseOverlay();
    } else {
      this.mode = 'menu';
      this.showMenuOverlay();
    }
  }

  private startFromMenu(): void {
    if (this.mode !== 'menu') return;
    this.playUiClick();
    this.campaign.showMenu = false;
    this.mode = 'playing';
    this.setLayerVisible(this.menuOverlay, false);
    this.startBattle();
  }

  private restartCampaignFromMenu(): void {
    if (this.mode !== 'menu' || !this.hasCampaignProgress()) return;
    this.playUiClick();
    this.campaign.levelIndex = 0;
    this.campaign.wins = 0;
    this.campaign.showMenu = false;
    this.scene.restart();
  }

  /** Горячие клавиши оверлеев: Esc (пауза/назад/продолжить), Enter/Пробел в меню. */
  private handleOverlayHotkeys(): void {
    const escPressed = Phaser.Input.Keyboard.JustDown(this.pauseKey);
    if (this.mode === 'playing') {
      Phaser.Input.Keyboard.JustDown(this.enterKey);
      if (escPressed && this.turn.state !== TURN_STATE.BATTLE_END) {
        this.openPause();
      }
      return;
    }
    const enterPressed = Phaser.Input.Keyboard.JustDown(this.enterKey);
    const firePressed = Phaser.Input.Keyboard.JustDown(this.fireKey);
    if (this.mode === 'menu') {
      if (enterPressed || firePressed) this.startFromMenu();
    } else if (this.mode === 'paused') {
      if (escPressed) this.resumeFromPause();
    } else if (this.mode === 'settings') {
      if (escPressed) this.closeSettings();
    }
  }

  private updateTurnTimer(deltaMs: number): void {
    // Туториал: таймер хода не тикает и не может выстрелить/проиграть за игрока.
    if (doesTutorialBlockGameplay(this.tutorialState)) return;
    if (!this.isPlayerControl() || this.turnTimerFired) return;
    const timerSec = this.isPvp
      ? (this.pvpConfig?.turnTimerSec ?? 0)
      : TURN.turnTimeSec;
    if (!(timerSec > 0)) return;
    this.turnTimeLeftMs = Math.max(0, this.turnTimeLeftMs - deltaMs);
    this.turnTimerUiAccum += deltaMs;
    if (this.turnTimeLeftMs <= 0) {
      this.turnTimerFired = true;
      this.ensurePlayerWeaponAvailable();
      this.updateTurnTimerHud();
      // Таймаут не блокируется неполным набором точек: autoStrikeFallback доберёт раскладку сам.
      this.launchShot(this.turn.activeSide, { autoStrikeFallback: true });
      return;
    }
    if (this.turnTimerUiAccum >= TURN_TIMER_HUD.refreshMs) {
      this.turnTimerUiAccum = 0;
      this.updateTurnTimerHud();
    }
  }

  /** Полоса таймера хода активной стороны (без цифр; обновляется не чаще refreshMs). */
  private updateTurnTimerHud(): void {
    if (!this.turnTimerGraphics || !this.hud) return;
    const L = this.hud;
    const g = this.turnTimerGraphics;
    g.clear();
    const timerSec = this.isPvp
      ? (this.pvpConfig?.turnTimerSec ?? 0)
      : TURN.turnTimeSec;
    if (!(timerSec > 0)) return;

    // Тёмная scrim-плашка таймера со скруглением по шкале и трек полосы (без рамки).
    const plateRadius = Math.min(10 * L.scale, 14, L.timerHeight / 2);
    g.fillStyle(HUD_SCRIM_COLOR, HUD_SCRIM_ALPHA);
    g.fillRoundedRect(L.timerX, L.timerY, L.timerWidth, L.timerHeight, plateRadius);

    const barHeight = L.timerBarHeight;
    const barRadius = Math.min(6, barHeight / 2);
    const barX = L.timerX + L.timerBarInsetX;
    const barY = L.timerY + L.timerHeight - barHeight - L.timerBarInsetBottom;
    g.fillStyle(toPhaserColor(UI.panelEdge), 0.9);
    g.fillRoundedRect(
      barX,
      barY,
      L.timerBarWidth,
      barHeight,
      barRadius,
    );

    if (!this.isPlayerControl()) return;

    const totalMs = timerSec * 1000;
    const leftMs = Math.max(0, this.turnTimeLeftMs);
    const warning = leftMs <= TURN.timerWarnSec * 1000;
    const ratio = totalMs > 0 ? Phaser.Math.Clamp(leftMs / totalMs, 0, 1) : 0;
    if (ratio > 0) {
      g.fillStyle(toPhaserColor(warning ? UI.red : UI.gold), 1);
      g.fillRoundedRect(
        barX,
        barY,
        Math.max(barHeight, L.timerBarWidth * ratio),
        barHeight,
        barRadius,
      );
    }
  }

  /** Очищает «призрак» прошлого выстрела и шкалу силы (выстрел, пауза, смена хода). */
  private clearGhostAim(): void {
    if (this.trajectoryGraphics) this.trajectoryGraphics.clear();
    if (this.powerGhostGraphics) this.powerGhostGraphics.clear();
  }

  /** Полупрозрачная пунктирная линия прошлого угла от пивота башни активной стороны. */
  private drawGhostAim(g: Phaser.GameObjects.Graphics): void {
    const side = this.getControlledSide();
    const last = this.getSideLastShot(side);
    if (!last) return;

    const tank = this.getTank(side);
    const pivot = computeTurretPivotPoint({
      tankX: tank.root.x,
      tankY: tank.root.y,
      hullTiltRad: tank.root.rotation,
      pivotX: tank.turret.x,
      pivotY: tank.turret.y,
    });
    // Направление ствола из той же геометрии, что видимый кончик дула (с учётом facing).
    const dir = barrelDirection(sideFacing(side), last.angle);
    const length = GHOST_AIM.length * this.getAimLengthMultiplier();
    g.lineStyle(GHOST_AIM.lineWidth, COLORS.ghostAim, GHOST_AIM.alpha);
    for (let dist = 0; dist < length; dist += GHOST_AIM.dashLength + GHOST_AIM.gapLength) {
      const start = dist;
      const end = Math.min(length, dist + GHOST_AIM.dashLength);
      g.lineBetween(
        pivot.x + dir.x * start,
        pivot.y + dir.y * start,
        pivot.x + dir.x * end,
        pivot.y + dir.y * end,
      );
    }
  }

  /** Шкала силы под таблеткой «СИЛА»: заполнение текущей силы + риска прошлого выстрела. */
  private drawPowerScaleHud(): void {
    const g = this.powerGhostGraphics;
    if (!g) return;
    g.clear();
    if (!this.isPlayerControl()) return;
    if (this.isStrikeTargetingActive()) return;

    const side = this.getControlledSide();
    const power = this.getSidePower(side);
    const L = this.hud;
    const barWidth = L.powerScaleWidth;
    const barHeight = L.powerScaleHeight;
    const inset = L.powerScaleInset;
    const x = L.powerScaleX;
    const y = L.powerScaleY;
    const innerWidth = barWidth - inset * 2;
    const range = AIM.maxPower - AIM.minPower;
    const ratio =
      range > 0
        ? Phaser.Math.Clamp((power - AIM.minPower) / range, 0, 1)
        : 0;

    g.fillStyle(toPhaserColor(UI.hpBack), 0.85);
    g.fillRoundedRect(x, y, barWidth, barHeight, Math.min(6, barHeight / 2));
    if (ratio > 0) {
      g.fillStyle(toPhaserColor(UI.gold), 1);
      g.fillRoundedRect(
        x + inset,
        y + inset,
        Math.max(2, innerWidth * ratio),
        barHeight - inset * 2,
        Math.min(6, Math.max(1, (barHeight - inset * 2) / 2)),
      );
    }

    const last = this.getSideLastShot(side);
    if (last) {
      const prevRatio =
        range > 0
          ? Phaser.Math.Clamp((last.power - AIM.minPower) / range, 0, 1)
          : 0;
      const tickX = x + inset + innerWidth * prevRatio;
      g.fillStyle(0xffffff, 0.95);
      g.fillRect(
        tickX - L.powerScaleTickWidth / 2,
        y - L.powerScaleTickOverhang,
        L.powerScaleTickWidth,
        barHeight + L.powerScaleTickOverhang * 2,
      );
    }
  }

  private bindInput(): void {
    if (!this.input.keyboard) {
      throw new Error('Keyboard input is unavailable.');
    }
    // Мультитач: два виртуальных стика + запасной палец для кнопок HUD (ОГОНЬ!/смена оружия).
    if (!this.input.pointer2) {
      this.input.addPointer(1);
    }
    if (!this.input.pointer3) {
      this.input.addPointer(1);
    }
    this.input.mouse?.disableContextMenu();

    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
    this.fireKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.restartKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.pauseKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.enterKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.moveLeftKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
    this.moveRightKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.weaponKeys = [
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FIVE),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SIX),
    ];

    // Виртуальные стики (движение/прицел) и панорама камеры обычным drag'ом по полю.
    this.input.on('pointerdown', this.handleScenePointerDown, this);
    this.input.on('pointermove', this.handleScenePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.input.on('pointerupoutside', this.handlePointerUp, this);
    this.input.on('wheel', this.handlePointerWheel, this);
    this.input.once('pointerdown', this.handleFirstGesture, this);
    this.input.keyboard.once('keydown', this.handleFirstGesture, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.handleBlur, this);
  }

  private onShutdown(): void {
    this.settingsLoadToken += 1;
    this.localeUnsub?.();
    this.localeUnsub = null;
    this.metaSettingsUnsub?.();
    this.metaSettingsUnsub = null;
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleScaleResize, this);
    window.removeEventListener('resize', this.onWindowResize);
    window.visualViewport?.removeEventListener('resize', this.onWindowResize);
    this.viewportObserver?.disconnect();
    this.viewportObserver = null;
    this.safeProbe?.remove();
    this.safeProbe = null;
    this.backdropImage?.destroy();
    if (this.textures.exists('toptanks-viewport-backdrop')) {
      this.textures.remove('toptanks-viewport-backdrop');
    }
    this.hudReady = false;
    this.hudWidgetKey = '';
    this.hudPillCenter = null;
    this.hudPillAngle = null;
    this.hudPillPower = null;
    this.hudPillFuel = null;
    this.strikeHudRoot = null;
    this.strikeHudPill = null;
    this.strikeCounterText = null;
    this.strikeUndoButton3D = null;
    this.strikeClearButton3D = null;
    this.strikeTouchHintRoot = null;
    this.strikeTouchHintBg = null;
    this.strikeTouchHintText = null;
    this.viewport = null;
    this.overlayStage = null;
    this.input.off('pointerdown', this.handleScenePointerDown, this);
    this.input.off('pointermove', this.handleScenePointerMove, this);
    this.input.off('pointerup', this.handlePointerUp, this);
    this.input.off('pointerupoutside', this.handlePointerUp, this);
    this.input.off('wheel', this.handlePointerWheel, this);
    this.input.off('pointerdown', this.handleFirstGesture, this);
    this.input.off('keydown', this.handleFirstGesture, this);
    this.game.events.off(Phaser.Core.Events.BLUR, this.handleBlur, this);
    this.cancelBotTurn();
    this.resetMoveHeld();
    this.resetCameraGestures();
    this.destroyVirtualSticks();
    this.destroyTutorialOverlay();
    this.tutorialState = null;
    this.tutorialAnimMs = 0;
    this.closeWeaponSelector();
    this.weaponSelectorOpen = false;
    this.weaponSelectorProgress = 0;
    this.weaponSelectorRows = [];
    this.weaponSelectorBackdrop = null;
    this.weaponSelectorRoot = null;
    this.weaponToggleRoot = null;
    this.weaponToggleIcon = null;
    this.weaponToggleWeaponId = '';
    this.boosterHudRoot = null;
    this.boosterHudGraphics = null;
    this.boosterHudIcons = [];
    this.fireButtonEnabled = false;
    this.fireButtonReadyCache = null;
    this.fireButtonLabelCache = '';
    this.aimSuppressedPointerId = null;
    this.pendingPvPMimics = [];
    this.pvpRoundTransition = null;
    this.pvpBannerState = null;
    this.pendingBattleEnd = null;
    this.battleEndRevealRemainingMs = 0;
    this.pvpResultLocked = false;
    this.pvpResultLayer = null;
    this.pvpResultShade = null;
    this.pvpResultCard = null;
    this.pvpResultCardGraphics = null;
    this.pvpResultStatsGraphics = null;
    this.pvpResultTitle = null;
    this.pvpResultSubtitle = null;
    this.pvpResultScore = null;
    this.pvpResultStatTexts = [];
    this.pvpResultHint = null;
    this.pvpResultButtons = [];
    this.pvpMarkersGraphics = null;
    this.pvpMarkerP1Text = null;
    this.pvpMarkerP2Text = null;
    this.pvpSeriesGraphics = null;
    this.pvpBannerRoot = null;
    this.pvpBannerGraphics = null;
    this.pvpBannerText = null;
    // Clock/TweenManager переживают shutdown: снимаем паузу и чистим отложенные события.
    this.time.paused = false;
    this.tweens.resumeAll();
    this.time.removeAllEvents();
    this.tweens.killAll();
    // Сбрасываем hitstop/slow-mo/цепочки/зум/вспышки и возвращаем timeScale плагинов к 1.
    this.restoreAllHitFlashes();
    this.resetHitFlashState();
    this.resetCombatJuiceState();
    // После shutdown контроллер камеры уничтожен и больше не трогает Phaser-камеру.
    this.cameraController?.destroy();
    this.cameraController = null;
    this.clearGhostAim();
    this.settingsRows = [];
    for (const projectile of this.projectiles) projectile.sprite.destroy();
    this.projectiles = [];
    for (const bomb of this.bombs) bomb.sprite.destroy();
    this.bombs = [];
    for (const mine of this.mines) mine.root.destroy();
    this.mines = [];
    for (const zone of this.fireZones) zone.graphics.destroy();
    this.fireZones = [];
    for (const side of ['player', 'enemy'] as const) {
      this.frozenOverlays[side]?.destroy();
      this.frozenOverlays[side] = null;
    }
    this.frozenTurns = { player: 0, enemy: 0 };
    this.frozenAppliedTurn = { player: -1, enemy: -1 };
    this.strikeTargets = [];
    this.strikePoints = [];
    this.strikeDrag = null;
    this.strikeHoverX = null;
    for (const text of this.strikeBadgeTexts) text.destroy();
    this.strikeBadgeTexts = [];
    this.strikeBadgeVisible = false;
    this.biomeProps?.destroy();
    this.ambientCritters?.destroy();
    this.background.destroy();
    this.terrainRenderer.destroy();
    this.acidRenderer.destroy();
    this.destroyTankFx();
    this.vfx.destroy();
    this.pausedForBackground = false;
    getBattleRuntime()?.notifySceneShutdown();
    this.meta = null;
    this.loadout = null;
    this.playerWeapons = WEAPONS;
    this.enemyWeapons = WEAPONS;
  }

  /** Первый пользовательский жест: будим Web Audio (ленивое создание AudioContext). */
  private handleFirstGesture(): void {
    audio.unlock();
  }

  private handlePointerUp(pointer?: Phaser.Input.Pointer): void {
    if (!pointer) {
      this.aimSuppressedPointerId = null;
      this.cancelStrikeDrag();
      this.strikeHoverX = null;
      this.resetCameraGestures();
      return;
    }
    const pointerId = pointer.id;
    if (this.aimSuppressedPointerId === pointerId) this.aimSuppressedPointerId = null;
    this.finishStrikePointerUp(pointer);
    this.strikeHoverX = null;
    if (this.leftStickPointer && this.leftStickPointer.id === pointerId) {
      this.releaseLeftStick();
    }
    if (this.rightStickPointer && this.rightStickPointer.id === pointerId) {
      this.releaseRightStick();
    }
    if (this.cameraPanDrag && this.cameraPanDrag.pointerId === pointerId) {
      this.cameraPanDrag = null;
    }
  }

  private handleBlur(): void {
    this.aimSuppressedPointerId = null;
    this.resetCameraGestures();
    this.syncStrikeHud();
  }

  /**
   * Страховка от пропущенного pointerup/cancel: отпускает стики и панораму,
   * если Phaser уже считает указатель отпущенным или панорама стала недоступна.
   */
  private validatePointerGestures(): void {
    if (this.leftStickPointer && !this.leftStickPointer.isDown) {
      this.releaseLeftStick();
    }
    if (this.rightStickPointer && !this.rightStickPointer.isDown) {
      this.releaseRightStick();
    }
    if (
      this.cameraPanDrag &&
      (!this.cameraPanDrag.pointer.isDown || !this.canPlayerControlCamera())
    ) {
      this.cameraPanDrag = null;
    }
    if (
      this.strikeDrag &&
      (!this.strikeDrag.pointer.isDown || !this.isStrikeTargetingActive())
    ) {
      this.cancelStrikeDrag();
      this.syncStrikeHud();
    }
    if (this.strikeHoverX !== null && !this.isStrikeTargetingActive()) {
      this.strikeHoverX = null;
    }
  }

  /** Сдвигает камеру вслед за пальцем/мышью: сдвиг в CSS px → мир. px с учётом зума. */
  private panCameraByCssDelta(deltaCssX: number): void {
    if (!this.cameraController || !Number.isFinite(deltaCssX) || deltaCssX === 0) return;
    const viewport = this.viewport;
    const view = this.getCameraViewRect();
    if (!viewport || !view) return;
    const worldDelta = -(deltaCssX / Math.max(1, viewport.cssWidth)) * view.width;
    this.cameraController.panBy(worldDelta);
    this.syncCameraAnchoredLayers();
  }

  /**
   * Глобальный pointerdown боя: сначала захват виртуальных стиков по их зонам,
   * затем — старт панорамы камеры обычным drag'ом по полю (мышь/один палец).
   * Нажатия на HUD-кнопки/панель/селектор помечаются aimSuppressedPointerId до этого события.
   */
  private handleScenePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.mode !== 'playing' || this.battleEnded) return;
    if (!pointer.isDown) return;
    const suppressed = this.aimSuppressedPointerId === pointer.id;
    const css = this.pointerToCss(pointer);
    if (suppressed) return;
    if (this.isStrikeTargetingActive()) {
      this.handleStrikePointerDown(pointer, css);
      return;
    }
    if (this.strikeDrag) this.cancelStrikeDrag();
    this.strikeHoverX = null;
    if (!this.isWeaponSelectorBlocking()) {
      if (this.tryCaptureVirtualStick(pointer, css)) return;
    }
    if (!this.canPlayerControlCamera()) return;
    if (this.cameraPanDrag) return;
    if (
      !pointer.wasTouch &&
      !pointer.leftButtonDown() &&
      !pointer.rightButtonDown() &&
      !pointer.middleButtonDown()
    ) {
      return;
    }
    this.cameraPanDrag = {
      pointer,
      pointerId: pointer.id,
      startCssX: css.x,
      lastCssX: css.x,
      started: false,
    };
  }

  /** Движение указателей: активные стики ведут себя независимо (мультитач), остальные панорамируют. */
  private handleScenePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isStrikeTargetingActive()) {
      this.handleStrikePointerMove(pointer, this.pointerToCss(pointer));
      return;
    }
    if (this.strikeDrag) {
      this.cancelStrikeDrag();
      this.syncStrikeHud();
    }
    this.strikeHoverX = null;
    if (this.leftStickPointer && pointer.id === this.leftStickPointer.id) {
      if (!pointer.isDown) {
        this.releaseLeftStick();
      } else if (this.mode === 'playing' && !this.isWeaponSelectorBlocking()) {
        this.updateLeftStickFromPointer(pointer);
      }
      return;
    }
    if (this.rightStickPointer && pointer.id === this.rightStickPointer.id) {
      if (!pointer.isDown) {
        this.releaseRightStick();
      } else if (this.mode === 'playing' && !this.isWeaponSelectorBlocking()) {
        this.updateRightStickFromPointer(pointer);
      }
      return;
    }
    const drag = this.cameraPanDrag;
    if (!drag || pointer.id !== drag.pointerId) return;
    if (!pointer.isDown) {
      this.cameraPanDrag = null;
      return;
    }
    if (!this.canPlayerControlCamera()) {
      this.cameraPanDrag = null;
      return;
    }
    const css = this.pointerToCss(pointer);
    if (!drag.started) {
      const total = css.x - drag.startCssX;
      if (Math.abs(total) < CAMERA_CONTROL.panDragThresholdCssPx) return;
      drag.started = true;
      drag.lastCssX = css.x;
      this.panCameraByCssDelta(total);
      return;
    }
    const dx = css.x - drag.lastCssX;
    drag.lastCssX = css.x;
    this.panCameraByCssDelta(dx);
  }

  /**
   * Захват виртуального стика по зоне нажатия. Зона стика всегда поглощает primary-нажатие,
   * даже если стик сейчас недоступен (чтобы драг с неё не начинал панораму камеры).
   */
  private tryCaptureVirtualStick(
    pointer: Phaser.Input.Pointer,
    css: { x: number; y: number },
  ): boolean {
    const L = this.hud;
    if (!L) return false;
    const primary = pointer.wasTouch || pointer.leftButtonDown();
    if (!primary) return false;
    const leftZone = isPointInStickZone(
      css.x,
      css.y,
      L.leftStickX,
      L.leftStickY,
      L.stickHitRadius,
    );
    if (leftZone) {
      if (!this.leftStickPointer && this.canPlayerMove()) {
        this.leftStickPointer = pointer;
        this.leftStickKnob = { x: 0, y: 0 };
        this.updateLeftStickFromPointer(pointer);
      }
      return true;
    }
    const rightZone = isPointInStickZone(
      css.x,
      css.y,
      L.rightStickX,
      L.rightStickY,
      L.stickHitRadius,
    );
    if (rightZone) {
      const tutorialAllowsStick =
        this.tutorialState === null || canTutorialAimStick(this.tutorialState);
      if (!this.rightStickPointer && this.isPlayerControl() && tutorialAllowsStick) {
        this.rightStickPointer = pointer;
        this.updateRightStickFromPointer(pointer);
      }
      return true;
    }
    return false;
  }

  /** Левый стик: горизонтальное отклонение → движение влево/вправо (через те же флаги топлива). */
  private updateLeftStickFromPointer(pointer: Phaser.Input.Pointer): void {
    const L = this.hud;
    if (!L) return;
    const css = this.pointerToCss(pointer);
    const clamped = clampStickOffset(
      css.x - L.leftStickX,
      css.y - L.leftStickY,
      L.stickKnobTravel,
    );
    this.leftStickKnob = { x: clamped.dx, y: clamped.dy };
    const normalizedX = L.stickKnobTravel > 0 ? clamped.dx / L.stickKnobTravel : 0;
    const direction = stickMoveDirection(normalizedX, VIRTUAL_STICK.moveDeadZone);
    if (this.canPlayerMove()) {
      this.moveLeftHeld = direction < 0;
      this.moveRightHeld = direction > 0;
    } else {
      this.moveLeftHeld = false;
      this.moveRightHeld = false;
    }
    this.updateStickVisuals();
  }

  /**
   * Правый стик: направление → цель угла (с клампом оружия), длина → цель силы;
   * ручка под пальцем повторяет сырое смещение, а прицел плавно ведётся к цели в handleAimInput.
   */
  private updateRightStickFromPointer(pointer: Phaser.Input.Pointer): void {
    const L = this.hud;
    if (!L) return;
    const css = this.pointerToCss(pointer);
    const clamped = clampStickOffset(
      css.x - L.rightStickX,
      css.y - L.rightStickY,
      L.stickKnobTravel,
    );
    this.rightStickKnob = { x: clamped.dx, y: clamped.dy };
    // В туториале стик доступен на шаге наведения; уже зажатый палец доигрывает прицел и на шаге огня.
    const tutorialAllowsAim =
      this.tutorialState === null ||
      this.tutorialState.step === TUTORIAL_STEP.AIM ||
      this.tutorialState.step === TUTORIAL_STEP.FIRE;
    if (this.isPlayerControl() && !this.isWeaponSelectorBlocking() && tutorialAllowsAim) {
      const side = this.getControlledSide();
      const limits = this.getSideAimLimits(side);
      const aim = aimFromStick(clamped.dx, clamped.dy, {
        maxRadius: L.stickKnobTravel,
        deadZone: VIRTUAL_STICK.deadZone,
        minAngle: limits.minDeg,
        maxAngle: limits.maxDeg,
        minPower: AIM.minPower,
        maxPower: AIM.maxPower,
        facing: sideFacing(side),
      });
      if (aim) {
        // Активное прицеливание после осмотра карты мягко возвращает камеру к танку.
        this.cameraController?.onAimStart();
        // Цель обновляется сразу, а угол/сила плавно догоняют её в handleAimInput.
        this.rightStickAimTarget = { side, angle: aim.angle, power: aim.power };
      }
    }
    this.updateStickVisuals();
    if (this.tutorialState && this.tutorialState.step === TUTORIAL_STEP.AIM) {
      this.handleTutorialAimInput('stick');
    }
  }

  /**
   * Покадровое плавное ведение прицела к цели активного правого стика: угол —
   * экспоненциально с пределом угловой скорости, сила — экспоненциально; оба в лимитах оружия.
   */
  private applyRightStickAim(dt: number): boolean {
    if (!this.isPlayerControl()) return false;
    const target = this.rightStickAimTarget;
    if (!target) return false;
    const side = this.getControlledSide();
    if (target.side !== side) {
      this.rightStickAimTarget = null;
      return false;
    }
    const limits = this.getSideAimLimits(side);
    const currentAngle = clampElevation(this.getSideAngle(side), limits);
    const currentPower = Phaser.Math.Clamp(
      this.getSidePower(side),
      AIM.minPower,
      AIM.maxPower,
    );
    const desiredAngle = smoothElevationExpDeg(
      currentAngle,
      target.angle,
      AIM.stickAimLerp,
      dt,
      limits,
    );
    const angle = limitRate(currentAngle, desiredAngle, AIM.stickMaxAngleSpeed, dt);
    const power = Phaser.Math.Clamp(
      approachExp(currentPower, target.power, AIM.stickPowerLerp, dt),
      AIM.minPower,
      AIM.maxPower,
    );
    this.setSideAngle(side, angle);
    this.setSidePower(side, power);
    return true;
  }

  /** Отпускает левый стик: движение немедленно прекращается, ручка возвращается в центр. */
  private releaseLeftStick(): void {
    const wasActive =
      this.leftStickPointer !== null || this.moveLeftHeld || this.moveRightHeld;
    this.leftStickPointer = null;
    this.leftStickKnob = { x: 0, y: 0 };
    this.moveLeftHeld = false;
    this.moveRightHeld = false;
    if (wasActive) this.updateStickVisuals();
  }

  /** Отпускает правый стик: прицел фиксируется на текущем угле/силе, ручка возвращается к прицелу. */
  private releaseRightStick(): void {
    const wasActive = this.rightStickPointer !== null;
    this.rightStickPointer = null;
    this.rightStickAimTarget = null;
    this.rightStickKnob = { x: 0, y: 0 };
    if (wasActive) this.updateStickVisuals();
  }

  /** Колесо мыши: зум-обзор всей карты (как кнопка «Обзор»). */
  private handlePointerWheel(
    _pointer: Phaser.Input.Pointer,
    _currentlyOver: Phaser.GameObjects.GameObject[],
    _deltaX: number,
    deltaY: number,
    _deltaZ: number,
  ): void {
    if (!Number.isFinite(deltaY) || deltaY === 0) return;
    this.triggerCameraOverview();
  }

  private resetMoveHeld(): void {
    this.releaseLeftStick();
  }

  /** Человек управляет прицелом и огнём в свой ход (в PvP — любая активная сторона hotseat). */
  private isPlayerControl(): boolean {
    return (
      this.mode === 'playing' &&
      this.turn.state === TURN_STATE.PLAYER_CONTROL &&
      this.isHumanSide(this.turn.activeSide)
    );
  }

  /** Движение разрешено в ход стороны и в её отступлении, пока бой не окончен и танк на земле. */
  private canPlayerMove(): boolean {
    if (doesTutorialBlockGameplay(this.tutorialState)) return false;
    if (this.mode !== 'playing') return false;
    if (this.playerHp <= 0 || this.enemyHp <= 0) return false;
    if (!this.isHumanSide(this.turn.activeSide)) return false;
    const side = this.turn.activeSide;
    if (this.getTank(side).airborne) return false;
    return (
      this.turn.state === TURN_STATE.PLAYER_CONTROL ||
      this.turn.state === TURN_STATE.RETREAT
    );
  }

  /** Горизонтальное движение активного танка с расходом его топлива и привязкой к рельефу. */
  private handleMovement(dt: number): void {
    if (!this.canPlayerMove()) return;
    const side = this.turn.activeSide;
    const fuel = this.getSideFuel(side);
    if (fuel <= 0) return;
    if (this.isWeaponSelectorBlocking()) return;
    if (this.isStrikeTargetingActive()) return;

    const left = this.moveLeftKey.isDown || this.moveLeftHeld;
    const right = this.moveRightKey.isDown || this.moveRightHeld;
    const direction = left === right ? 0 : left ? -1 : 1;
    if (direction === 0) return;

    const tank = this.getTank(side);
    const maxDistance = fuel / MOVEMENT.fuelPerPixel;
    const requested = MOVEMENT.speed * dt;
    const deltaX = direction * Math.min(requested, maxDistance);
    const nextX = this.stepTankX(tank.x, deltaX);
    const moved = Math.abs(nextX - tank.x);
    if (moved <= 0) return;

    this.setTankX(side, nextX);
    const fuelUsed = Math.min(fuel, moved * MOVEMENT.fuelPerPixel);
    this.setSideFuel(side, Math.max(0, fuel - fuelUsed));
    if (!this.isPvp && this.meta && side === 'player' && fuelUsed > 0) {
      this.metaStats.fuelSpent += fuelUsed;
      // Копим дробные шаги и эмитим целые единицы топлива (сумма событий = floor(fuelSpent)).
      const reportedTotal = Math.floor(this.metaStats.fuelSpent);
      const reportDelta = reportedTotal - this.metaFuelReported;
      if (reportDelta > 0) {
        this.metaFuelReported = reportedTotal;
        this.emitBattleProgressEvent({ type: 'fuel_spent', amount: reportDelta });
      }
    }
    this.updateFuelHud();
  }

  /**
   * Шаг X с учётом поля движения: танк вне поля после отбрасывания может двигаться
   * только внутрь (не дальше границы), без рывка и телепорта на minX/maxX.
   */
  private stepTankX(currentX: number, deltaX: number): number {
    const targetX = currentX + deltaX;
    if (currentX < MOVEMENT.minX) {
      return Math.min(MOVEMENT.minX, Math.max(currentX, targetX));
    }
    if (currentX > MOVEMENT.maxX) {
      return Math.max(MOVEMENT.maxX, Math.min(currentX, targetX));
    }
    return Phaser.Math.Clamp(targetX, MOVEMENT.minX, MOVEMENT.maxX);
  }

  /** Ставит танк стороны на новую X; Y и наклон плавно ведёт updateTankVisuals. */
  private setTankX(side: TurnSide, x: number): void {
    const tank = this.getTank(side);
    tank.x = x;
    tank.root.x = x;
  }

  private setPlayerTankX(x: number): void {
    this.setTankX('player', x);
  }

  /** Экранные координаты указателя (буфер canvas) → CSS-пиксели HUD-раскладки. */
  private pointerToCss(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    const viewport = this.viewport;
    if (!viewport) return { x: pointer.x, y: pointer.y };
    return {
      x: (pointer.x / viewport.pixelWidth) * viewport.cssWidth,
      y: (pointer.y / viewport.pixelHeight) * viewport.cssHeight,
    };
  }

  /** Активен ли ручной выбор точек вертикального удара (бой, ход человека, не туториал/селектор). */
  private isStrikeTargetingActive(): boolean {
    if (this.mode !== 'playing' || this.battleEnded) return false;
    if (this.tutorialState !== null) return false;
    if (!this.isPlayerControl()) return false;
    if (this.isWeaponSelectorBlocking()) return false;
    const weapon = this.getSideWeapon(this.getControlledSide());
    return isVerticalStrikeBehavior(weapon.behavior);
  }

  /**
   * Геометрическая блокировка HUD в режиме наведения: верхняя полоса (HP, статус,
   * ветер, таймер, пауза, обзор), панель счётчика, топливо, переключатель оружия,
   * FIRE и открытый селектор. Скрытые стики сюда не входят — тапы по полю свободны.
   */
  private isStrikeCssPointBlocked(cssX: number, cssY: number): boolean {
    const L = this.hud;
    if (!L || !Number.isFinite(cssX) || !Number.isFinite(cssY)) return true;
    const pad = STRIKE_TARGETING.hudBlockPadCss;
    const hit = (left: number, top: number, right: number, bottom: number): boolean =>
      cssX >= left - pad &&
      cssX <= right + pad &&
      cssY >= top - pad &&
      cssY <= bottom + pad;
    const topHudBottom = Math.max(
      L.hpBarY + L.hpBarHeight,
      L.hpLabelY + L.hpLabelSize * 1.4,
      L.utilityY + L.utilitySize * 1.4,
      L.centerPillY + L.centerPillHeight / 2,
      L.windBarY + L.windBarHeight,
      L.timerY + L.timerHeight,
      L.pauseY + L.pauseHeight / 2,
      L.viewButtonY + L.viewButtonHeight / 2,
    );
    if (hit(L.safe.left, L.safe.top, L.cssWidth - L.safe.right, topHudBottom)) {
      return true;
    }
    if (
      hit(
        L.strikePanelX - L.strikePanelWidth / 2,
        L.strikePanelY - L.strikePanelHeight / 2,
        L.strikePanelX + L.strikePanelWidth / 2,
        L.strikePanelY + L.strikePanelHeight / 2,
      )
    ) {
      return true;
    }
    if (
      hit(
        L.fuelPillX - L.fuelPillWidth / 2,
        L.fuelY - L.fuelHeight / 2,
        L.fuelPillX + L.fuelPillWidth / 2,
        L.fuelY + L.fuelHeight / 2,
      )
    ) {
      return true;
    }
    if (
      hit(
        L.fireX - L.fireWidth / 2,
        L.fireY - L.fireHeight / 2,
        L.fireX + L.fireWidth / 2,
        L.fireY + L.fireHeight / 2,
      )
    ) {
      return true;
    }
    if (
      hit(
        L.weaponToggleX - L.weaponToggleWidth / 2,
        L.weaponToggleY - L.weaponToggleHeight / 2,
        L.weaponToggleX + L.weaponToggleWidth / 2,
        L.weaponToggleY + L.weaponToggleHeight / 2,
      )
    ) {
      return true;
    }
    if (this.isWeaponSelectorBlocking()) return true;
    return false;
  }

  /** Экранный указатель (буфер canvas) → логические координаты мира по живой камере. */
  private pointerToWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } | null {
    const viewport = this.viewport;
    const view = this.getCameraViewRect();
    if (!viewport || !view || !(viewport.pixelWidth > 0) || !(viewport.pixelHeight > 0)) {
      return null;
    }
    const u = pointer.x / viewport.pixelWidth;
    const v = pointer.y / viewport.pixelHeight;
    if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
    return { x: view.left + u * view.width, y: view.top + v * view.height };
  }

  /** Логические координаты мира → CSS-пиксели HUD по живой камере. */
  private worldToCssPoint(worldX: number, worldY: number): { x: number; y: number } | null {
    const viewport = this.viewport;
    const view = this.getCameraViewRect();
    if (
      !viewport ||
      !view ||
      !(view.width > 0) ||
      !(view.height > 0) ||
      !Number.isFinite(worldX) ||
      !Number.isFinite(worldY)
    ) {
      return null;
    }
    return {
      x: ((worldX - view.left) / view.width) * viewport.cssWidth,
      y: ((worldY - view.top) / view.height) * viewport.cssHeight,
    };
  }

  private getStrikeWorldPerCss(): number {
    const viewport = this.viewport;
    const view = this.getCameraViewRect();
    if (!viewport || !view) return 1;
    return view.width / Math.max(1, viewport.cssWidth);
  }

  /** Текущая цель вертикального удара в колонке x по живому рельефу и кромке кислоты. */
  private resolveStrikeTargetAt(
    x: number,
    pierceTerrain: boolean,
    blastRadius: number,
  ): StrikeTargetSnapshot {
    const safeX = clampStrikeTargetX(x);
    const topSurfaceY = this.terrain.surfaceYAt(safeX);
    const resolved = resolveVerticalStrikeY(
      this.terrain,
      safeX,
      topSurfaceY,
      pierceTerrain,
      this.terrain.acidTopY,
    );
    return {
      x: safeX,
      impactY: resolved.impactY,
      kind: resolved.kind,
      blastRadius: Number.isFinite(blastRadius) && blastRadius > 1 ? blastRadius : 1,
    };
  }

  private getStrikeBlastRadius(weapon: WeaponConfig): number {
    const radius = this.getEffectiveBlastProfile(
      weapon,
      this.getControlledSide(),
      weapon.id,
    ).blastRadius;
    return Number.isFinite(radius) && radius > 1 ? radius : 1;
  }

  private getStrikeTouchScale(): number {
    const L = this.hud;
    if (!L) return 1;
    return L.controlScale > L.scale + 1e-6 ? STRIKE_TARGETING.touchScale : 1;
  }

  /** Индекс существующей точки (маркер или бейдж) под CSS-координатой, либо null. */
  private findStrikePointIndexAtCss(
    cssX: number,
    cssY: number,
    hitRadiusCss: number,
    weapon: WeaponConfig,
  ): number | null {
    const pierce = weapon.pierceTerrain === true;
    const radius = this.getStrikeBlastRadius(weapon);
    const rSq = hitRadiusCss * hitRadiusCss;
    const badgeOffsetCss =
      STRIKE_TARGETING.markerRadiusCss +
      STRIKE_TARGETING.badgeRadiusCss +
      STRIKE_TARGETING.badgeGapCss;
    let best: number | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let index = 0; index < this.strikePoints.length; index += 1) {
      const target = this.resolveStrikeTargetAt(this.strikePoints[index]!, pierce, radius);
      const markerCss = this.worldToCssPoint(target.x, target.impactY);
      if (!markerCss) continue;
      const dx = markerCss.x - cssX;
      const dMarker = dx * dx + (markerCss.y - cssY) ** 2;
      const dBadge = dx * dx + (markerCss.y - badgeOffsetCss - cssY) ** 2;
      const d = Math.min(dMarker, dBadge);
      if (d <= rSq && d < bestDist) {
        bestDist = d;
        best = index;
      }
    }
    return best;
  }

  /** Pointerdown в режиме наведения: старт перетаскивания существующей или черновик новой точки. */
  private handleStrikePointerDown(
    pointer: Phaser.Input.Pointer,
    css: { x: number; y: number },
  ): void {
    if (!this.isStrikeTargetingActive()) return;
    if (!pointer.wasTouch && !pointer.leftButtonDown()) return;
    if (this.strikeDrag) return;
    if (this.isStrikeCssPointBlocked(css.x, css.y)) {
      this.strikeHoverX = null;
      return;
    }
    const world = this.pointerToWorld(pointer);
    if (!world) return;
    const side = this.getControlledSide();
    const weapon = this.getSideWeapon(side);
    if (!isVerticalStrikeBehavior(weapon.behavior)) return;
    const limit = getStrikePointCount(weapon);
    const touch = pointer.wasTouch;
    const hitRadiusCss = touch
      ? STRIKE_TARGETING.hitRadiusTouchCss
      : STRIKE_TARGETING.hitRadiusCss;
    const hitIndex = this.findStrikePointIndexAtCss(css.x, css.y, hitRadiusCss, weapon);
    this.strikeHoverX = null;
    let drag: StrikeDragState;
    if (hitIndex !== null) {
      const originalX = this.strikePoints[hitIndex]!;
      drag = {
        pointer,
        pointerId: pointer.id,
        index: hitIndex,
        x: originalX,
        originalX,
        startCssX: css.x,
        startCssY: css.y,
        cssX: css.x,
        cssY: css.y,
        touch,
        moved: false,
      };
    } else if (this.strikePoints.length < limit) {
      drag = {
        pointer,
        pointerId: pointer.id,
        index: null,
        x: clampStrikeTargetX(world.x),
        originalX: null,
        startCssX: css.x,
        startCssY: css.y,
        cssX: css.x,
        cssY: css.y,
        touch,
        moved: false,
      };
    } else {
      return;
    }
    this.strikeDrag = drag;
    if (drag.touch) this.updateStrikeTouchHint();
  }

  /** Pointermove: ведёт черновик/перетаскиваемую точку или hover-предпросмотр мыши. */
  private handleStrikePointerMove(
    pointer: Phaser.Input.Pointer,
    css: { x: number; y: number },
  ): void {
    const drag = this.strikeDrag;
    if (drag) {
      if (pointer.id !== drag.pointerId) return;
      if (!pointer.isDown) {
        this.cancelStrikeDrag();
        this.syncStrikeHud();
        return;
      }
      const world = this.pointerToWorld(pointer);
      if (!world) return;
      drag.x = clampStrikeTargetX(world.x);
      drag.cssX = css.x;
      drag.cssY = css.y;
      if (
        Math.hypot(css.x - drag.startCssX, css.y - drag.startCssY) >=
        STRIKE_TARGETING.dragThresholdCss
      ) {
        drag.moved = true;
      }
      if (drag.touch) this.updateStrikeTouchHint();
      return;
    }
    if (pointer.wasTouch || pointer.isDown) return;
    if (this.isStrikeCssPointBlocked(css.x, css.y)) {
      this.strikeHoverX = null;
      this.strikeHoverCssX = null;
      return;
    }
    const weapon = this.getSideWeapon(this.getControlledSide());
    if (!isVerticalStrikeBehavior(weapon.behavior)) {
      this.strikeHoverX = null;
      this.strikeHoverCssX = null;
      return;
    }
    if (this.strikePoints.length >= getStrikePointCount(weapon)) {
      this.strikeHoverX = null;
      this.strikeHoverCssX = null;
      return;
    }
    const world = this.pointerToWorld(pointer);
    this.strikeHoverX = world ? clampStrikeTargetX(world.x) : null;
    this.strikeHoverCssX = world ? css.x : null;
  }

  /** Pointerup/pointerupoutside: фиксирует черновик (новая точка или замена X перетаскиваемой). */
  private finishStrikePointerUp(pointer: Phaser.Input.Pointer): void {
    const drag = this.strikeDrag;
    if (!drag || drag.pointerId !== pointer.id) return;
    this.strikeDrag = null;
    this.hideStrikeTouchHint();
    if (!this.isStrikeTargetingActive()) {
      this.syncStrikeHud();
      return;
    }
    const weapon = this.getSideWeapon(this.getControlledSide());
    if (!isVerticalStrikeBehavior(weapon.behavior)) {
      this.syncStrikeHud();
      return;
    }
    const x = clampStrikeTargetX(
      this.pointerToWorld(drag.pointer)?.x ?? drag.x,
    );
    if (drag.index !== null) {
      if (drag.index >= 0 && drag.index < this.strikePoints.length) {
        this.strikePoints[drag.index] = x;
      }
    } else if (this.strikePoints.length < getStrikePointCount(weapon)) {
      this.strikePoints.push(x);
    }
    this.syncStrikeHud();
  }

  /** Отменяет активный черновик/перетаскивание без изменения набора точек. */
  private cancelStrikeDrag(): void {
    if (!this.strikeDrag) return;
    this.strikeDrag = null;
    this.hideStrikeTouchHint();
  }

  private hideStrikeTouchHint(): void {
    this.strikeTouchHintRoot?.setVisible(false);
  }

  /** Плавающая подсказка над пальцем (touch): номер новой точки или перетаскиваемой. */
  private updateStrikeTouchHint(): void {
    const root = this.strikeTouchHintRoot;
    const bg = this.strikeTouchHintBg;
    const text = this.strikeTouchHintText;
    const L = this.hud;
    const drag = this.strikeDrag;
    if (!root || !bg || !text || !L || !drag || !drag.touch || !this.isStrikeTargetingActive()) {
      this.hideStrikeTouchHint();
      return;
    }
    const number = drag.index !== null ? drag.index + 1 : this.strikePoints.length + 1;
    const label =
      drag.index !== null
        ? tr(`СБРОС ${number}`, `DROP ${number}`)
        : tr(`ТОЧКА ${number}`, `POINT ${number}`);
    text.setText(label);
    const padX = STRIKE_TARGETING.touchHintPaddingXCss;
    const padY = STRIKE_TARGETING.touchHintPaddingYCss;
    const width = Math.max(56, Math.ceil(text.width) + padX * 2);
    const height = Math.max(24, Math.ceil(text.height) + padY * 2);
    const radius = Math.min(STRIKE_TARGETING.touchHintRadiusCss, height / 2);
    bg.clear();
    bg.fillStyle(HUD_SCRIM_COLOR, 0.9);
    bg.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
    bg.lineStyle(1.5, toPhaserColor(UI.gold), 0.85);
    bg.strokeRoundedRect(-width / 2, -height / 2, width, height, radius);
    text.setPosition(0, 0);
    const margin = STRIKE_TARGETING.touchHintMinMarginCss;
    const minX = L.safe.left + width / 2 + margin;
    const maxX = Math.max(minX, L.cssWidth - L.safe.right - width / 2 - margin);
    const minY = L.safe.top + height / 2 + margin;
    const maxY = Math.max(minY, L.cssHeight - L.safe.bottom - height / 2 - margin);
    const posX = Math.min(Math.max(drag.cssX, minX), maxX);
    const posY = Math.min(
      Math.max(drag.cssY - STRIKE_TARGETING.touchHintOffsetCss, minY),
      maxY,
    );
    root.setPosition(posX, posY).setVisible(true);
  }

  /** Кнопка ОТМЕНА: убрать последнюю поставленную точку. */
  private undoStrikePoint(): void {
    if (!this.isStrikeTargetingActive()) return;
    if (this.strikeDrag) this.cancelStrikeDrag();
    this.strikeHoverX = null;
    if (this.strikePoints.length === 0) return;
    this.strikePoints.pop();
    this.playUiClick();
    this.syncStrikeHud();
  }

  /** Кнопка СБРОС: очистить все выбранные точки. */
  private clearStrikePoints(): void {
    if (!this.isStrikeTargetingActive()) return;
    if (this.strikePoints.length === 0 && !this.strikeDrag) return;
    this.cancelStrikeDrag();
    this.strikeHoverX = null;
    this.strikePoints = [];
    this.playUiClick();
    this.syncStrikeHud();
  }

  /** Полный сброс выбора целей (смена оружия, выстрел, начало хода, конец боя, рестарт). */
  private resetStrikeSelection(): void {
    this.strikePoints = [];
    this.cancelStrikeDrag();
    this.strikeHoverX = null;
    this.syncStrikeHud();
  }

  private handleAimInput(dt: number): void {
    if (!this.isPlayerControl()) return;
    if (this.isWeaponSelectorBlocking()) return;
    if (this.isStrikeTargetingActive()) return;
    const tutorialStep = this.tutorialState?.step ?? null;
    if (
      tutorialStep === TUTORIAL_STEP.FIRE ||
      tutorialStep === TUTORIAL_STEP.COMPLETED
    ) {
      // На шаге выстрела прицел зафиксирован клавиатурой; уже зажатый стик плавно доигрывает цель.
      if (tutorialStep === TUTORIAL_STEP.FIRE) this.applyRightStickAim(dt);
      return;
    }

    const left = this.cursors.left.isDown || this.keys.left.isDown;
    const right = this.cursors.right.isDown || this.keys.right.isDown;
    const up = this.cursors.up.isDown || this.keys.up.isDown;
    const down = this.cursors.down.isDown || this.keys.down.isDown;

    const side = this.getControlledSide();
    const limits = this.getSideAimLimits(side);
    let angle = this.getSideAngle(side);
    let power = this.getSidePower(side);
    // Горизонталь зеркалируется по facing: у P2 «влево» (к врагу) поднимает ствол.
    const axis = (right ? 1 : 0) - (left ? 1 : 0);
    // Активный правый стик плавно ведёт прицел к цели; клавиатура при одновременном вводе приоритетнее.
    if (axis === 0 && !up && !down && this.applyRightStickAim(dt)) return;
    if (axis !== 0) {
      angle = stepElevationByInput(angle, axis, sideFacing(side), dt, limits);
    } else {
      angle = clampElevation(angle, limits);
    }
    if (up) power += AIM.powerSpeed * dt;
    if (down) power -= AIM.powerSpeed * dt;

    power = Phaser.Math.Clamp(power, AIM.minPower, AIM.maxPower);
    this.setSideAngle(side, angle);
    this.setSidePower(side, power);
    if (tutorialStep === TUTORIAL_STEP.AIM && (left || right || up || down)) {
      this.handleTutorialAimInput('keyboard');
    }
  }

  private updateAimText(): void {
    const side = this.getControlledSide();
    const angle = this.getSideDisplayElevation(side);
    const power = this.getSidePower(side);
    this.angleText.setText(formatElevationValue(angle));
    this.angleDegreeText.setText(ELEVATION_DEGREE_SUFFIX);
    this.powerText.setText(`${Math.round(power)}`);
    this.layoutAngleDegree();
    this.drawPowerScaleHud();
    // Ручка правого стика в покое отражает текущий угол/силу (в т.ч. после клавиатуры).
    this.updateRightStickVisual();
  }

  /** Длина предпросмотра прицела: мастерство + Разведчик + Лазерный баллистик. */
  private getAimLengthMultiplier(): number {
    if (!this.meta) return 1;
    if (this.isPvp) return 1;
    if (this.loadout) {
      return Math.max(1, safeMultiplier(this.loadout.stats.aimLengthMultiplier));
    }
    return Math.max(1, safeMultiplier(this.meta.request.modifiers.aimLengthMultiplier));
  }

  /** Видимая доля полной траектории в пунктире прицела (30%…45% с бустерами/навыками). */
  private getAimPreviewFraction(): number {
    return computeAimPreviewFraction(this.getAimLengthMultiplier());
  }

  private drawTrajectory(): void {
    const g = this.trajectoryGraphics;
    g.clear();
    if (this.isStrikeTargetingActive()) {
      // В ручном режиме вертикального удара — только прицел удара, без ghost aim и laser sight.
      this.drawStrikeTargetingPreview(g);
      return;
    }
    this.hideStrikeBadges();
    this.drawGhostAim(g);

    const side = this.getControlledSide();
    const weapon = this.getSideWeapon(side);
    const activeAngle = this.getSideDisplayElevation(side);
    if (weapon.category === 'hitscan') {
      this.drawHitscanPreview(g, weapon, side);
    } else if (isVerticalStrikeBehavior(weapon.behavior)) {
      this.drawAirstrikePreview(g, weapon, side);
    } else if (weapon.behavior === 'rocket_salvo') {
      this.drawSalvoPreview(g, weapon, side);
    } else {
      this.drawBallisticPreview(g, weapon, side);
    }

    if (
      this.isPlayerControl() &&
      isUtilityActive(this.getSideUtilities(side), 'laser_sight', this.turn.turnNumber)
    ) {
      this.drawLaserSight(g, side, weapon, activeAngle);
    }
  }

  /** Предпросмотр обычной баллистики (для миномёта — его более крутая дуга). */
  private drawBallisticPreview(
    g: Phaser.GameObjects.Graphics,
    weapon: WeaponConfig,
    side: TurnSide,
  ): void {
    const angle = this.getSideDisplayElevation(side);
    const start = this.getMuzzle(side, angle);
    const velocity = getWeaponLaunchVelocity(
      side,
      angle,
      this.getSidePower(side),
      weapon.behavior,
    );
    const modifiers = {
      gravity: PROJECTILE.gravity,
      windAcceleration: this.getWindAccelerationForOwner(
        side,
        this.wind,
        weapon.affectedByWind,
      ),
    };
    this.drawProjectilePreview(g, start.x, start.y, velocity.vx, velocity.vy, modifiers, 0.75);
  }

  /**
   * Точки траектории одного снаряда: сначала честно симулируем полный полёт до
   * рельефа/границ мира, затем рисуем только начальную долю (30%…45%) — остальное
   * игрок досчитывает сам с учётом ветра и рельефа.
   */
  private drawProjectilePreview(
    g: Phaser.GameObjects.Graphics,
    startX: number,
    startY: number,
    vx: number,
    vy: number,
    modifiers: { gravity: number; windAcceleration: number },
    alpha: number,
    radiusScale = 1,
  ): void {
    const motion = this.previewMotion;
    const resetMotion = (): void => {
      motion.x = startX;
      motion.y = startY;
      motion.vx = vx;
      motion.vy = vy;
    };

    resetMotion();
    let fullSteps = 0;
    const maxSteps = WEAPON_FX.previewMaxSteps;
    for (let i = 0; i < maxSteps; i += 1) {
      stepProjectile(motion, WEAPON_FX.previewStep, modifiers);
      fullSteps += 1;
      if (motion.x < 0 || motion.x > WORLD_WIDTH || motion.y > GAME.height) break;
      if (this.terrain.isSolid(motion.x, motion.y)) break;
    }
    if (fullSteps <= 0) return;

    const visibleSteps = Math.max(
      1,
      Math.round(fullSteps * this.getAimPreviewFraction()),
    );
    resetMotion();
    g.fillStyle(COLORS.trajectory, alpha);
    for (let i = 0; i < visibleSteps; i += 1) {
      stepProjectile(motion, WEAPON_FX.previewStep, modifiers);

      if (motion.x < 0 || motion.x > WORLD_WIDTH || motion.y > GAME.height) break;
      if (this.terrain.isSolid(motion.x, motion.y)) {
        g.fillCircle(motion.x, motion.y, 4 * radiusScale);
        break;
      }
      g.fillCircle(motion.x, motion.y, 3 * radiusScale);
    }
  }

  /** Предпросмотр веера ракет (залп из 3 ракет): три дуги вокруг прицела. */
  private drawSalvoPreview(
    g: Phaser.GameObjects.Graphics,
    weapon: WeaponConfig,
    side: TurnSide,
  ): void {
    const angle = this.getSideDisplayElevation(side);
    const start = this.getMuzzle(side, angle);
    const modifiers = {
      gravity: PROJECTILE.gravity,
      windAcceleration: this.getWindAccelerationForOwner(
        side,
        this.wind,
        weapon.affectedByWind,
      ),
    };
    const launches = computeSalvoVelocities(
      side,
      angle,
      this.getSidePower(side),
      weapon.projectilesCount,
      WEAPON_MECHANICS.salvoSpreadDeg,
    );
    for (const launch of launches) {
      this.drawProjectilePreview(
        g,
        start.x,
        start.y,
        launch.vx,
        launch.vy,
        modifiers,
        0.55,
        0.85,
      );
    }
  }

  /** Предпросмотр авто-авиаудара (вне ручного режима, например пока открыт селектор оружия). */
  private drawAirstrikePreview(
    g: Phaser.GameObjects.Graphics,
    weapon: WeaponConfig,
    side: TurnSide,
  ): void {
    const viewport = this.viewport;
    const view = this.getCameraViewRect();
    if (!viewport || !view) return;
    const angle = this.getSideDisplayElevation(side);
    const muzzle = this.getMuzzle(side, angle);
    const impact = predictImpact(
      muzzle.x,
      muzzle.y,
      side,
      angle,
      this.getSidePower(side),
      this.terrain,
      { gravity: PROJECTILE.gravity },
    );
    const effectiveRadius = this.getEffectiveBlastProfile(weapon, side, weapon.id).blastRadius;
    const count = getStrikePointCount(weapon);
    const xs = computeBombDropXs(
      impact.x,
      count,
      effectiveRadius,
      WEAPON_MECHANICS.bombTargetMinX,
      WEAPON_MECHANICS.bombTargetMaxX,
    );
    const pierce = weapon.pierceTerrain === true;
    const entries: StrikeRenderEntry[] = xs.map((x, index) => {
      const target = this.resolveStrikeTargetAt(x, pierce, effectiveRadius);
      return {
        x: target.x,
        impactY: target.impactY,
        kind: target.kind,
        blastRadius: target.blastRadius,
        label: index + 1,
        active: false,
      };
    });
    this.renderStrikeEntries(g, view, viewport, entries, false);
    this.hideStrikeBadges();
  }

  /** Прицел ручного вертикального удара: коридоры, лучи, маркеры и номера выбранных точек. */
  private drawStrikeTargetingPreview(g: Phaser.GameObjects.Graphics): void {
    const viewport = this.viewport;
    const view = this.getCameraViewRect();
    if (!viewport || !view) {
      this.hideStrikeBadges();
      return;
    }
    const side = this.getControlledSide();
    const weapon = this.getSideWeapon(side);
    if (!isVerticalStrikeBehavior(weapon.behavior)) {
      this.hideStrikeBadges();
      return;
    }
    const limit = getStrikePointCount(weapon);
    const pierce = weapon.pierceTerrain === true;
    const blastRadius = this.getStrikeBlastRadius(weapon);
    const drag = this.strikeDrag;
    const hiddenIndex = drag && drag.index !== null ? drag.index : -1;
    // Живая привязка к указателю: при движении/зуме камеры X следует за курсором/пальцем.
    if (drag) {
      const liveWorld = this.pointerToWorld(drag.pointer);
      if (liveWorld) drag.x = clampStrikeTargetX(liveWorld.x);
    } else if (this.strikeHoverX !== null && this.strikeHoverCssX !== null && viewport.cssWidth > 0) {
      this.strikeHoverX = clampStrikeTargetX(
        view.left + (this.strikeHoverCssX / viewport.cssWidth) * view.width,
      );
    }
    const entries: StrikeRenderEntry[] = [];
    for (let index = 0; index < this.strikePoints.length; index += 1) {
      if (index === hiddenIndex) continue;
      const target = this.resolveStrikeTargetAt(
        this.strikePoints[index]!,
        pierce,
        blastRadius,
      );
      entries.push({
        x: target.x,
        impactY: target.impactY,
        kind: target.kind,
        blastRadius: target.blastRadius,
        label: index + 1,
        active: false,
      });
    }
    let activeX: number | null = null;
    let activeLabel = 0;
    if (drag) {
      activeX = drag.x;
      activeLabel = drag.index !== null ? drag.index + 1 : this.strikePoints.length + 1;
    } else if (this.strikeHoverX !== null && this.strikePoints.length < limit) {
      activeX = this.strikeHoverX;
      activeLabel = this.strikePoints.length + 1;
    }
    if (activeX !== null) {
      const target = this.resolveStrikeTargetAt(activeX, pierce, blastRadius);
      entries.push({
        x: target.x,
        impactY: target.impactY,
        kind: target.kind,
        blastRadius: target.blastRadius,
        label: activeLabel,
        active: true,
      });
    }
    this.renderStrikeEntries(g, view, viewport, entries, true);
  }

  private ensureStrikeBadgePool(count: number): void {
    while (this.strikeBadgeTexts.length < count) {
      const text = this.add
        .text(0, 0, '', textStyle(STRIKE_TARGETING.badgeFontSizeCss, STRIKE_TARGETING.badgeText, {
          fontStyle: '800',
        }))
        .setOrigin(0.5, 0.5)
        .setDepth(STRIKE_TARGETING.badgeDepth)
        .setVisible(false);
      text.setResolution(this.desiredWorldTextResolution());
      this.strikeBadgeTexts.push(text);
    }
  }

  private syncStrikeBadges(badges: readonly StrikeBadgeEntry[], scale: number): void {
    this.ensureStrikeBadgePool(badges.length);
    const resolution = this.desiredWorldTextResolution();
    const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
    for (let index = 0; index < this.strikeBadgeTexts.length; index += 1) {
      const text = this.strikeBadgeTexts[index]!;
      const badge = badges[index];
      if (!badge) {
        text.setVisible(false);
        continue;
      }
      text
        .setText(String(badge.label))
        .setPosition(badge.x, badge.badgeY)
        .setScale(safeScale)
        .setColor(badge.active ? STRIKE_TARGETING.badgeActiveText : STRIKE_TARGETING.badgeText)
        .setVisible(true);
      if (text.style.resolution !== resolution) text.setResolution(resolution);
    }
    this.strikeBadgeVisible = badges.length > 0;
  }

  private hideStrikeBadges(): void {
    if (!this.strikeBadgeVisible) return;
    for (const text of this.strikeBadgeTexts) text.setVisible(false);
    this.strikeBadgeVisible = false;
  }

  /**
   * Рисует набор целей вертикального удара в мировых координатах: полупрозрачный
   * коридор шириной 2×blastRadius, луч от верха экрана, маркер (грунт/свод/вода) и номер.
   * Все размеры заданы в CSS px и переводятся в мир через worldPerCss.
   */
  private renderStrikeEntries(
    g: Phaser.GameObjects.Graphics,
    view: CameraViewRect,
    viewport: ViewportMetrics,
    entries: readonly StrikeRenderEntry[],
    showBadges: boolean,
  ): void {
    const worldPerCss = view.width / Math.max(1, viewport.cssWidth);
    if (!(worldPerCss > 0) || !Number.isFinite(worldPerCss)) return;
    const touchScale = this.getStrikeTouchScale();
    const scaleCss = worldPerCss * touchScale;
    const rayTop = Math.min(0, Number.isFinite(view.top) ? view.top : 0);
    const badges: StrikeBadgeEntry[] = [];
    const prepared: Array<{
      entry: StrikeRenderEntry;
      markerRadius: number;
      color: number;
      dim: number;
    }> = [];
    for (const entry of entries) {
      if (!Number.isFinite(entry.x) || !Number.isFinite(entry.impactY)) continue;
      if (!Number.isFinite(entry.blastRadius)) continue;
      const markerRadius =
        (entry.active
          ? STRIKE_TARGETING.markerActiveRadiusCss
          : STRIKE_TARGETING.markerRadiusCss) * scaleCss;
      if (!(markerRadius > 0)) continue;
      // Точка выше/у самой кромки экрана — не рисуем битые кресты и отрицательные координаты.
      if (entry.impactY <= rayTop + markerRadius) continue;
      const isWater = entry.kind === 'water';
      const baseColor = isWater
        ? STRIKE_TARGETING.colorWater
        : entry.kind === 'ceiling'
          ? STRIKE_TARGETING.colorCeiling
          : STRIKE_TARGETING.colorGround;
      const activeColor = isWater
        ? STRIKE_TARGETING.activeWater
        : entry.kind === 'ceiling'
          ? STRIKE_TARGETING.activeCeiling
          : STRIKE_TARGETING.activeGround;
      prepared.push({
        entry,
        markerRadius,
        color: entry.active ? activeColor : baseColor,
        dim: isWater && !entry.active ? 0.85 : 1,
      });
    }

    // 1) Коридоры поражения от верха экрана вниз.
    for (const item of prepared) {
      const { entry, dim } = item;
      const halfWidth = Math.max(1, entry.blastRadius);
      const height = entry.impactY - rayTop;
      if (!(height > 0) || !Number.isFinite(halfWidth)) continue;
      const base = entry.kind === 'water'
        ? STRIKE_TARGETING.colorWater
        : entry.kind === 'ceiling'
          ? STRIKE_TARGETING.colorCeiling
          : STRIKE_TARGETING.colorGround;
      const alpha =
        (entry.active
          ? STRIKE_TARGETING.corridorAlphaActive
          : STRIKE_TARGETING.corridorAlphaPlaced) * dim;
      g.fillStyle(base, alpha);
      g.fillRect(entry.x - halfWidth, rayTop, halfWidth * 2, height);
    }

    // 2) Лучи, маркеры приземления и бейджи с номерами.
    for (const item of prepared) {
      const { entry, markerRadius, color, dim } = item;
      const x = entry.x;
      const y = entry.impactY;
      const rayWidth = Math.max(
        1,
        (entry.active ? STRIKE_TARGETING.rayActiveWidthCss : STRIKE_TARGETING.rayWidthCss) *
          scaleCss,
      );
      const rayAlpha =
        (entry.active ? STRIKE_TARGETING.rayAlphaActive : STRIKE_TARGETING.rayAlphaPlaced) * dim;
      g.lineStyle(rayWidth, color, rayAlpha);
      const lineEnd = y - markerRadius;
      if (lineEnd > rayTop) g.lineBetween(x, rayTop, x, lineEnd);

      const lineWidth = Math.max(
        1,
        (entry.active
          ? STRIKE_TARGETING.markerActiveLineWidthCss
          : STRIKE_TARGETING.markerLineWidthCss) * scaleCss,
      );
      const markerAlpha =
        entry.active ? 1 : entry.kind === 'water' ? STRIKE_TARGETING.markerWaterAlpha : STRIKE_TARGETING.markerAlphaPlaced;
      const extend = STRIKE_TARGETING.markerCrossExtendCss * scaleCss;
      g.lineStyle(lineWidth, color, markerAlpha);
      if (entry.kind === 'water') {
        // Пунктирное кольцо и волна на ватерлинии кислоты.
        const segments = STRIKE_TARGETING.waterDashSegments;
        for (let seg = 0; seg < segments; seg += 2) {
          g.beginPath();
          g.arc(
            x,
            y,
            markerRadius,
            (seg / segments) * Math.PI * 2,
            ((seg + 1) / segments) * Math.PI * 2,
            false,
          );
          g.strokePath();
        }
        const span = markerRadius * STRIKE_TARGETING.waterWaveSpan;
        const amp = markerRadius * STRIKE_TARGETING.waterWaveAmp;
        const waveY = y + markerRadius * 0.55;
        g.lineStyle(lineWidth, color, markerAlpha);
        g.lineBetween(x - span, waveY + amp, x - span / 3, waveY - amp);
        g.lineBetween(x - span / 3, waveY - amp, x + span / 3, waveY + amp);
        g.lineBetween(x + span / 3, waveY + amp, x + span, waveY - amp);
      } else {
        g.strokeCircle(x, y, markerRadius);
        g.lineBetween(x - markerRadius - extend, y, x + markerRadius + extend, y);
        g.lineBetween(x, y - markerRadius - extend, x, y + markerRadius + extend);
        if (entry.kind === 'ceiling') {
          const capY = y - markerRadius - extend * 1.6;
          g.lineBetween(x - markerRadius, capY, x + markerRadius, capY);
        }
      }
      g.fillStyle(color, markerAlpha);
      g.fillCircle(x, y, Math.max(1.2, 2.2 * scaleCss));

      if (showBadges) {
        const badgeRadius =
          (entry.active
            ? STRIKE_TARGETING.badgeActiveRadiusCss
            : STRIKE_TARGETING.badgeRadiusCss) * scaleCss;
        const badgeY =
          y - markerRadius - badgeRadius - STRIKE_TARGETING.badgeGapCss * scaleCss;
        if (
          Number.isFinite(badgeY) &&
          badgeRadius > 0 &&
          badgeY - badgeRadius > rayTop
        ) {
          g.fillStyle(STRIKE_TARGETING.badgeFill, STRIKE_TARGETING.badgeFillAlpha);
          g.fillCircle(x, badgeY, badgeRadius);
          g.lineStyle(
            Math.max(1, STRIKE_TARGETING.badgeLineWidthCss * scaleCss),
            color,
            markerAlpha,
          );
          g.strokeCircle(x, badgeY, badgeRadius);
          badges.push({ label: entry.label, x, badgeY, active: entry.active });
        }
      }
    }
    if (showBadges) {
      this.syncStrikeBadges(badges, scaleCss);
    } else {
      this.hideStrikeBadges();
    }
  }

  /** Предпросмотр хитскана (дробовик/лазер): прямые лучи без ветра и гравитации. */
  private drawHitscanPreview(
    g: Phaser.GameObjects.Graphics,
    weapon: WeaponConfig,
    side: TurnSide,
  ): void {
    const angle = this.getSideDisplayElevation(side);
    const muzzle = this.getMuzzle(side, angle);
    const baseAngle = Phaser.Math.RadToDeg(this.getBarrelRotation(side, angle));
    const angles =
      weapon.behavior === 'laser'
        ? [baseAngle]
        : getSpreadAngles(baseAngle, weapon.projectilesCount, WEAPON_FX.shotgunSpreadDeg);
    const maxSteps = Math.ceil(
      (Math.hypot(WORLD_WIDTH, GAME.height) / WEAPON_FX.hitscanStep) *
        this.getAimLengthMultiplier(),
    );

    g.fillStyle(
      weapon.behavior === 'laser' ? HAZARD_FX.laserGlowColor : COLORS.trajectory,
      0.75,
    );
    for (const spreadAngle of angles) {
      const radians = Phaser.Math.DegToRad(spreadAngle);
      const dirX = Math.cos(radians);
      const dirY = Math.sin(radians);
      let x = muzzle.x;
      let y = muzzle.y;

      for (let i = 0; i < maxSteps; i += 1) {
        x += dirX * WEAPON_FX.hitscanStep;
        y += dirY * WEAPON_FX.hitscanStep;
        if (x < 0 || x > WORLD_WIDTH || y < 0 || y > GAME.height) break;
        if (this.terrain.isSolid(x, y)) {
          g.fillCircle(x, y, 4);
          break;
        }
        if (i % WEAPON_FX.hitscanPreviewDotEvery === WEAPON_FX.hitscanPreviewDotEvery - 1) {
          g.fillCircle(x, y, 2);
        }
      }
    }
  }

  /**
   * Лазерный прицел (утилита laser_sight): точные лучи разброса для хитскана,
   * для остального оружия — прямая линия вдоль ствола до первой преграды
   * (танк, бочка, ящик, рельеф, иначе — до края экрана). Работает для обеих сторон.
   */
  private drawLaserSight(
    g: Phaser.GameObjects.Graphics,
    owner: TurnSide = 'player',
    weapon: WeaponConfig = this.getSideWeapon(owner),
    angleDeg: number = this.getSideDisplayElevation(owner),
  ): void {
    const muzzle = this.getMuzzle(owner, angleDeg);
    const baseAngle = Phaser.Math.RadToDeg(this.getBarrelRotation(owner, angleDeg));
    const angles =
      weapon.category === 'hitscan' && weapon.behavior !== 'laser'
        ? getSpreadAngles(baseAngle, weapon.projectilesCount, WEAPON_FX.shotgunSpreadDeg)
        : [baseAngle];
    const targetCenter = this.getTankCenter(owner === 'player' ? 'enemy' : 'player');
    const maxDistance = Math.hypot(WORLD_WIDTH, GAME.height);

    g.lineStyle(CRATE_FX.laserWidth, COLORS.laserSight, CRATE_FX.laserAlpha);
    for (const angle of angles) {
      const radians = Phaser.Math.DegToRad(angle);
      const dirX = Math.cos(radians);
      const dirY = Math.sin(radians);
      const hit = this.traceHitscanRay(muzzle.x, muzzle.y, dirX, dirY, targetCenter);
      const endX = hit ? hit.x : muzzle.x + dirX * maxDistance;
      const endY = hit ? hit.y : muzzle.y + dirY * maxDistance;
      g.lineBetween(muzzle.x, muzzle.y, endX, endY);
    }
  }

  private getMuzzle(owner: TurnSide, angleDeg: number): { x: number; y: number } {
    const tank = this.getTank(owner);
    return computeMuzzlePoint({
      tankX: tank.root.x,
      tankY: tank.root.y,
      facing: sideFacing(owner),
      elevationDeg: angleDeg,
      hullTiltRad: tank.root.rotation,
      pivotX: tank.turret.x,
      pivotY: tank.turret.y,
    });
  }

  private getBarrelRotation(owner: TurnSide, angleDeg: number): number {
    return barrelWorldRotationRad(sideFacing(owner), angleDeg);
  }

  private launchShot(owner: TurnSide, options: LaunchShotOptions = {}): void {
    if (
      this.mode !== 'playing' ||
      this.turn.state !== TURN_STATE.PLAYER_CONTROL ||
      owner !== this.turn.activeSide
    ) {
      return;
    }

    // Туториал (Спринт 4): выстрел разрешён только на шаге fire и ровно один раз;
    // перед запуском прицел автоматически доводится к врагу.
    let tutorialShot = false;
    if (owner === 'player' && this.tutorialState !== null) {
      const fired = this.applyTutorialEvent({ type: 'fire_input', source: 'button' });
      if (!fired) return;
      tutorialShot = true;
      this.applyTutorialAutoAim();
    }

    let weapon = this.getSideWeapon(owner);
    if (tutorialShot) {
      // Туториальный выстрел всегда базука (снаряд с самонаведением).
      weapon = this.loadWeapon();
      this.setSideWeapon(owner, weapon);
    }
    const ownTurn = getOwnTurnNumber(this.turn.turnNumber);
    const ammo = this.getSideAmmo(owner);
    if (!canUseWeapon(weapon, ammo, ownTurn)) {
      if (!this.isPvp && owner === 'player') return;
      // Страховка: если выбранное оружие недоступно — бесконечная базука.
      weapon = this.loadWeapon();
      this.setSideWeapon(owner, weapon);
    }

    // Guard ручного вертикального удара ДО любых списаний аммо/аналитики/статистики:
    // FIRE/SPACE запускают удар только при полном наборе точек; таймаут передаёт
    // autoStrikeFallback и добирает авто-раскладку. Бот/авто идут без selectedXs.
    let selectedStrikeXs: number[] | undefined;
    if (
      isVerticalStrikeBehavior(weapon.behavior) &&
      this.isHumanSide(owner) &&
      this.tutorialState === null
    ) {
      const limit = getStrikePointCount(weapon);
      if (this.strikePoints.length === limit) {
        selectedStrikeXs = this.strikePoints.map((x) => clampStrikeTargetX(x));
      } else if (!options.autoStrikeFallback) {
        return;
      }
    }

    const angle = this.getSideDisplayElevation(owner);
    // Логический угол стороны фиксируем на фактически выстреленном (отображаемом) угле,
    // чтобы башня не «доезжала» после выстрела и призрак совпадал с ним.
    this.displayElevationDeg[owner] = angle;
    this.setSideAngle(owner, angle);
    const power = this.getSidePower(owner);
    const muzzle = this.getMuzzle(owner, angle);
    const velocity = getWeaponLaunchVelocity(owner, angle, power, weapon.behavior);

    if (this.meta && !this.isPvp) {
      // Ход = одна атака (выстрел игрока или врага).
      this.metaStats.turns += 1;
      if (owner === 'player') {
        // Серия попаданий: если прошлый выстрел игрока не нанёс урон врагу — серия сброшена.
        if (!this.metaShotDealtDamage) {
          this.metaStats.currentHitStreak = 0;
        }
        this.metaShotDealtDamage = false;
        const modifiers = this.getActiveModifiers() ?? this.meta.request.modifiers;
        // Первый выстрел игрока в бою (battleStats.shotsFired ниже ещё не увеличен).
        this.metaShotIsFirst = this.battleStats.shotsFired === 0;
        this.metaShotCritical = rollCritical(modifiers.critChance);
        this.metaShotRicocheted = false;
        this.metaShotWeapon = weapon;
        this.metaShotFiredThisTurn = true;
        this.metaStats.currentShotDamage = 0;
        const metaShotWeaponId = this.getMetaShotWeaponId(weapon);
        this.metaWeaponsUsed.add(metaShotWeaponId);
        this.emitBattleProgressEvent({ type: 'shot_fired', weaponId: metaShotWeaponId });
      }
    }
    if (this.isPvp) {
      // PvP-статистика матча: выстрелы и максимальный урон за выстрел каждой стороны.
      this.pvpStats[owner].shots += 1;
      this.pvpStats[owner].currentShotDamage = 0;
    }

    // «Призрак» прошлого выстрела: у каждой стороны свой угол/сила.
    this.setSideLastShot(owner, { angle, power });
    if (this.isHumanSide(owner)) {
      this.turnTimerFired = true;
    }
    if (!this.isPvp && owner === 'player') {
      // Статистика боя кампании: каждый реальный выстрел игрока (включая хитскан).
      this.battleStats.shotsFired += 1;
      this.shotHitCounted = false;
    }

    this.turn.beginProjectile();
    this.resetVirtualSticks();
    this.resetStrikeSelection();
    this.closeWeaponSelector();
    audio.playSfx('shot');
    // Визуальная отдача для любого оружия (включая хитскан с ранним return ниже).
    this.playShotRecoil(this.getTank(owner), owner);
    // Вспышка у дула вдоль того же направления ствола (угол вверх-положительный от +X).
    const flashDir = barrelDirection(sideFacing(owner), angle);
    const flashAngleDeg = (Math.atan2(-flashDir.y, flashDir.x) * 180) / Math.PI;
    this.vfx.muzzleFlash(muzzle.x, muzzle.y, flashAngleDeg);
    if (this.isHumanSide(owner)) {
      this.updateTurnTimerHud();
    }

    // Один заряд за атаку (дробовик с 2 лучами тратит 1 заряд).
    consumeWeaponAmmo(weapon, ammo);
    if (this.isPvp) {
      this.ensurePlayerWeaponAvailable();
      this.updateWeaponHud();
    } else if (owner === 'player') {
      this.ensurePlayerWeaponAvailable();
      this.updateWeaponHud();
    } else {
      // Запоминание HP игрока до выстрела ИИ для пристрелки.
      this.botPlayerHpBeforeShot = this.playerHp;
      this.botFiredThisTurn = true;
    }

    this.clearGhostAim();
    this.setFireEnabled(false);
    if (this.isPvp) {
      this.setStatus(
        () => `${this.getPvpSideLabel(owner)} · ${tr('СНАРЯД В ПОЛЁТЕ…', 'SHELL IN FLIGHT…')}`,
      );
    } else {
      this.setStatus(() =>
        owner === 'player'
          ? tr('Снаряд в полёте…', 'Shell in flight…')
          : tr('Ход противника…', 'Enemy turn…'),
      );
    }

    analytics.track(owner === 'player' ? 'shot_player' : 'shot_enemy', {
      angle: Math.round(angle),
      power: Math.round(power),
    });
    analytics.track('shot_fired', {
      weapon_id: weapon.id,
      turn: this.turn.turnNumber,
      affectedByWind: weapon.affectedByWind,
      owner,
    });

    if (weapon.category === 'hitscan') {
      this.resolveHitscan(owner, weapon, angle);
      return;
    }

    if (isVerticalStrikeBehavior(weapon.behavior)) {
      this.launchVerticalStrike(owner, weapon, angle, power, selectedStrikeXs);
      return;
    }

    if (weapon.behavior === 'rocket_salvo') {
      this.launchRocketSalvo(owner, weapon, angle, power, muzzle);
      return;
    }

    const kind: ProjectileKind = weapon.category === 'ricochet_timer' ? 'grenade' : 'rocket';
    const projectile = this.spawnProjectile(
      owner,
      weapon,
      muzzle.x,
      muzzle.y,
      velocity.vx,
      velocity.vy,
      kind,
    );
    projectile.tutorialGuided = tutorialShot;
    this.projectiles.push(projectile);
  }

  /** Создаёт снаряд с нужным спрайтом и лёгким стилем по поведению оружия. */
  private spawnProjectile(
    owner: TurnSide,
    weapon: WeaponConfig,
    x: number,
    y: number,
    vx: number,
    vy: number,
    kind: ProjectileKind,
  ): Projectile {
    const sprite = SpriteFactory.createProjectile(this, kind);
    sprite.setPosition(x, y);
    if (kind === 'rocket') {
      sprite.setRotation(Math.atan2(vy, vx));
    }
    if (weapon.behavior === 'bunker_buster') {
      sprite.setScale(sprite.scaleX * 1.2).setTint(HAZARD_FX.meteorTint);
    } else if (weapon.behavior === 'earthquake') {
      sprite.setScale(sprite.scaleX * 1.25).setTint(HAZARD_FX.fireTint);
    } else if (weapon.behavior === 'ice_shell') {
      sprite.setTint(HAZARD_FX.iceTint);
    } else if (weapon.behavior === 'napalm') {
      sprite.setTint(HAZARD_FX.fireTint);
    } else if (weapon.behavior === 'homing_rocket') {
      sprite.setTint(HAZARD_FX.iceCore);
    } else if (weapon.behavior === 'mine') {
      sprite.setTint(weapon.id === 'frost_mine' ? HAZARD_FX.iceTint : HAZARD_FX.meteorTint);
    }
    return {
      x,
      y,
      vx,
      vy,
      owner,
      weapon,
      fuseRemaining: weapon.fuseTime,
      kind,
      sprite,
      age: 0,
      bounces: 0,
      tutorialGuided: false,
    };
  }

  /** Вертикальный удар: бомбы/метеор падают сверху вниз по маркеру (цель — прицел игрока). */
  private launchVerticalStrike(
    owner: TurnSide,
    weapon: WeaponConfig,
    angle: number,
    power: number,
    selectedXs?: readonly number[],
  ): void {
    const effective = this.getEffectiveBlastProfile(weapon, owner, weapon.id);
    const effectiveRadius =
      Number.isFinite(effective.blastRadius) && effective.blastRadius > 0
        ? effective.blastRadius
        : 1;
    const count = getStrikePointCount(weapon);
    const pierce = weapon.pierceTerrain === true;
    let bombXs: number[];
    if (selectedXs && selectedXs.length === count) {
      // Ручной выбор игрока: ровно выбранные X в порядке постановки.
      bombXs = selectedXs.map((x) => clampStrikeTargetX(x));
    } else {
      // Бот/авто/таймаут-фолбэк: старая баллистическая раскладка вокруг прицела.
      const muzzle = this.getMuzzle(owner, angle);
      const impact = predictImpact(
        muzzle.x,
        muzzle.y,
        owner,
        angle,
        power,
        this.terrain,
        { gravity: PROJECTILE.gravity },
      );
      bombXs = computeBombDropXs(
        impact.x,
        count,
        effectiveRadius,
        WEAPON_MECHANICS.bombTargetMinX,
        WEAPON_MECHANICS.bombTargetMaxX,
      );
    }

    // Снимок целей на момент запуска: маркеры в полёте не пересчитываются по живому рельефу.
    const targets: StrikeTargetSnapshot[] = [];
    for (let i = 0; i < bombXs.length; i += 1) {
      const x = clampStrikeTargetX(bombXs[i] ?? 0);
      const delayMs = i * WEAPON_MECHANICS.bombDropIntervalMs;
      const sprite = this.createBombSprite(weapon);
      sprite.setPosition(x, WEAPON_MECHANICS.bombSpawnY);
      if (delayMs > 0) sprite.setVisible(false);
      // Потолок пещеры/вода/грунт фиксируем на момент запуска: даже если первые бомбы
      // пробьют дыру или поднимут кислоту, остальные бьют по снимку.
      const target = this.resolveStrikeTargetAt(x, pierce, effectiveRadius);
      const ceilingY = !pierce && target.kind === 'ceiling' ? target.impactY : null;
      targets.push(target);
      this.bombs.push({
        x: target.x,
        y: WEAPON_MECHANICS.bombSpawnY,
        vy: WEAPON_MECHANICS.bombInitialVy,
        delayMs,
        owner,
        weapon,
        sprite,
        ceilingY,
        impactY: target.impactY,
        impactKind: target.kind,
      });
    }
    this.strikeTargets = targets;
    this.drawStrikeMarkers();

    this.setStatus(() => {
      if (weapon.behavior === 'meteor') return tr('МЕТЕОР ПАДАЕТ…', 'METEOR INCOMING…');
      if (weapon.behavior === 'blizzard') return tr('ЛЕДЯНОЙ ШТОРМ!', 'BLIZZARD!');
      if (weapon.behavior === 'firestorm') return tr('ОГНЕННЫЙ ВАЛ!', 'FIRESTORM!');
      if (weapon.behavior === 'barrage') return tr('ШКВАЛЬНЫЙ ОГОНЬ!', 'BARRAGE!');
      return tr('АВИАУДАР!', 'AIRSTRIKE!');
    });
  }

  /** Спрайт вертикальной бомбы: метеор — крупная ракета вниз, остальные — бомбы-гранаты. */
  private createBombSprite(weapon: WeaponConfig): Phaser.GameObjects.Image {
    const isMeteor = weapon.behavior === 'meteor';
    const sprite = SpriteFactory.createProjectile(this, isMeteor ? 'rocket' : 'grenade');
    if (isMeteor) {
      sprite
        .setRotation(Math.PI / 2)
        .setScale(sprite.scaleX * 1.9)
        .setTint(HAZARD_FX.meteorTint);
    } else if (weapon.behavior === 'firestorm') {
      sprite.setScale(sprite.scaleX * 0.9).setTint(HAZARD_FX.fireTint);
    } else if (weapon.behavior === 'blizzard') {
      sprite.setScale(sprite.scaleX * 0.9).setTint(HAZARD_FX.iceTint);
    } else if (weapon.behavior === 'barrage') {
      sprite.setScale(sprite.scaleX * 0.8);
    }
    return sprite;
  }

  /** Залп из 3 ракет: веер скоростей из дула, все ракеты летят одновременно. */
  private launchRocketSalvo(
    owner: TurnSide,
    weapon: WeaponConfig,
    angle: number,
    power: number,
    muzzle: { x: number; y: number },
  ): void {
    const launches = computeSalvoVelocities(
      owner,
      angle,
      power,
      weapon.projectilesCount,
      WEAPON_MECHANICS.salvoSpreadDeg,
    );
    for (const launch of launches) {
      this.projectiles.push(
        this.spawnProjectile(owner, weapon, muzzle.x, muzzle.y, launch.vx, launch.vy, 'rocket'),
      );
    }
    this.setStatus(() => tr('ЗАЛП РАКЕТ!', 'ROCKET SALVO!'));
  }

  /** Есть ли ещё активные снаряды/бомбы текущей атаки (один выстрел = один ход). */
  private hasActiveAttack(): boolean {
    return this.projectiles.length > 0 || this.bombs.length > 0;
  }

  /** Один кадр PROJECTILE_SIM: бомбы вертикального удара и обычные снаряды. */
  private updateAttack(dt: number): void {
    this.updateBombs(dt);
    this.updateProjectiles(dt);
  }

  /** Завершает атаку, только когда ВСЕ снаряды/бомбы отработали. */
  private tryFinishAttack(prefix: () => string): void {
    if (this.turn.state !== TURN_STATE.PROJECTILE_SIM) return;
    if (this.hasActiveAttack()) return;
    this.clearStrikeMarkers();
    this.turn.beginRetreat();
    this.setStatus(() => this.getRetreatStatus(prefix()));
    this.scheduleRetreatEnd();
  }

  /** Падение вертикальных бомб: разгон вниз, попадание в танк/бочку/ящик/рельеф (в т.ч. потолок). */
  private updateBombs(dt: number): void {
    if (this.bombs.length === 0) return;
    const snapshot = [...this.bombs];
    for (const bomb of snapshot) {
      if (!this.bombs.includes(bomb)) continue;
      if (bomb.delayMs > 0) {
        bomb.delayMs = Math.max(0, bomb.delayMs - dt * 1000);
        if (bomb.delayMs > 0) continue;
        bomb.sprite.setVisible(true).setPosition(bomb.x, bomb.y);
      }

      const steps = 3;
      const h = Math.min(dt, 0.05) / steps;
      for (let step = 0; step < steps; step += 1) {
        bomb.vy += WEAPON_MECHANICS.bombFallGravity * h;
        bomb.y += bomb.vy * h;

        const target = this.getTankCenter(bomb.owner === 'player' ? 'enemy' : 'player');
        if (Phaser.Math.Distance.Between(bomb.x, bomb.y, target.x, target.y) <= TANK.hitRadius) {
          this.explodeBomb(bomb, bomb.x, bomb.y, true);
          break;
        }
        const barrel = this.findBarrelAt(bomb.x, bomb.y);
        if (barrel) {
          this.hitBarrelWithBomb(bomb, barrel);
          break;
        }
        const crate = findCrateAt(this.crates, bomb.x, bomb.y);
        if (crate) {
          this.hitCrateWithBomb(bomb, crate);
          break;
        }
        // Кислота: бомба детонирует на ватерлинии со всплеском, а не улетает в «Промах!».
        if (bomb.impactKind === 'water' && bomb.y >= bomb.impactY) {
          this.explodeBombInAcid(bomb, bomb.x, bomb.impactY);
          break;
        }
        if (bomb.y > GAME.height + 160) {
          this.removeBomb(bomb);
          this.tryFinishAttack(() => tr('Промах!', 'Miss!'));
          break;
        }
        // В пещере бомба пролетает сквозь толщу потолка и бьётся о его нижнюю кромку,
        // зафиксированную при запуске (даже если первая бомба уже пробила дыру).
        if (bomb.ceilingY !== null) {
          if (bomb.y >= bomb.ceilingY) {
            this.explodeBomb(bomb, bomb.x, bomb.ceilingY, false);
            break;
          }
          continue;
        }
        // Открытая карта: первый твёрдый слой — земля.
        if (this.terrain.isSolid(bomb.x, bomb.y)) {
          this.explodeBomb(bomb, bomb.x, bomb.y, false);
          break;
        }
        // Страховка, если кислота поднялась/грунт под точкой исчез во время полёта.
        if (bomb.y >= this.terrain.acidTopY) {
          this.explodeBombInAcid(bomb, bomb.x, this.terrain.acidTopY);
          break;
        }
      }
      if (!this.bombs.includes(bomb)) continue;
      bomb.sprite.setPosition(bomb.x, bomb.y);
      this.vfx.spawnProjectileTrail(
        bomb.x,
        bomb.y,
        bomb.weapon.behavior === 'meteor' ? 'rocket' : 'grenade',
      );
    }
  }

  private removeBomb(bomb: BombDrop): void {
    bomb.sprite.destroy();
    const index = this.bombs.indexOf(bomb);
    if (index >= 0) this.bombs.splice(index, 1);
  }

  private explodeBomb(bomb: BombDrop, x: number, y: number, directHit: boolean): void {
    const { owner, weapon } = bomb;
    this.removeBomb(bomb);
    this.resolveWeaponImpact(owner, weapon, x, y, directHit);
    analytics.track('projectile_hit', { weapon_id: weapon.id, owner, direct: directHit });
    this.updateHud();
    this.tryFinishAttack(() => tr('ВЗРЫВ!', 'BOOM!'));
  }

  /** Детонация бомбы на ватерлинии кислоты: всплеск + взрыв, удар завершается как попадание. */
  private explodeBombInAcid(bomb: BombDrop, x: number, y: number): void {
    const { owner, weapon } = bomb;
    this.removeBomb(bomb);
    const splashY = Number.isFinite(y) ? y : this.terrain.acidTopY;
    this.spawnAcidSplash(x, splashY);
    this.resolveWeaponImpact(owner, weapon, x, splashY, false);
    analytics.track('projectile_hit', { weapon_id: weapon.id, owner, direct: false });
    this.updateHud();
    this.tryFinishAttack(() => tr('ВЗРЫВ!', 'BOOM!'));
  }

  private hitBarrelWithBomb(bomb: BombDrop, barrel: BarrelView): void {
    const { owner, weapon } = bomb;
    this.removeBomb(bomb);
    this.detonateBarrelAndChain(barrel, owner);
    analytics.track('projectile_hit', { weapon_id: weapon.id, owner, direct: false });
    this.updateHud();
    this.tryFinishAttack(() => tr('ВЗРЫВ!', 'BOOM!'));
  }

  private hitCrateWithBomb(bomb: BombDrop, crate: CrateView): void {
    const { owner, weapon } = bomb;
    this.removeBomb(bomb);
    this.destroyCrate(crate, owner);
    analytics.track('projectile_hit', { weapon_id: weapon.id, owner, direct: false });
    this.updateHud();
    this.tryFinishAttack(() => tr('ВЗРЫВ!', 'BOOM!'));
  }

  private updateProjectiles(dt: number): void {
    // Без копии массива каждый кадр: если текущий снаряд убран (взрыв/мина/промах),
    // следующий сдвигается на его место и обрабатывается без пропуска.
    let index = 0;
    while (index < this.projectiles.length) {
      const projectile = this.projectiles[index];
      this.updateSingleProjectile(projectile, dt);
      if (this.projectiles[index] === projectile) index += 1;
    }
  }

  private updateSingleProjectile(projectile: Projectile, dt: number): void {
    if (projectile.tutorialGuided && projectile.owner === 'player') {
      this.updateTutorialGuidedProjectile(projectile, dt);
      return;
    }
    const steps = 4;
    const h = Math.min(dt, 0.04) / steps;
    const modifiers = {
      gravity: PROJECTILE.gravity,
      windAcceleration: this.getWindAccelerationForOwner(
        projectile.owner,
        this.wind,
        projectile.weapon.affectedByWind,
      ),
    };
    const hasFuse = projectile.weapon.fuseTime > 0;
    const isMine = projectile.weapon.behavior === 'mine';
    const homingStrength = projectile.weapon.homingStrength ?? 0;
    const isHoming = projectile.weapon.behavior === 'homing_rocket' && homingStrength > 0;
    projectile.age += dt;

    for (let i = 0; i < steps; i += 1) {
      const prevX = projectile.x;
      const prevY = projectile.y;
      stepProjectile(projectile, h, modifiers);
      if (isHoming && isHomingActive(projectile.age, projectile.vy)) {
        const target = this.getTankCenter(
          projectile.owner === 'player' ? 'enemy' : 'player',
        );
        stepHoming(projectile, target.x, target.y, homingStrength, h);
      }
      if (hasFuse) {
        projectile.fuseRemaining -= h;
      }

      const target = this.getTankCenter(
        projectile.owner === 'player' ? 'enemy' : 'player',
      );
      const hitDistance = Phaser.Math.Distance.Between(
        projectile.x,
        projectile.y,
        target.x,
        target.y,
      );

      if (hitDistance <= TANK.hitRadius) {
        this.explodeProjectile(projectile, projectile.x, projectile.y, true);
        return;
      }

      const barrel = this.findBarrelAt(projectile.x, projectile.y);
      if (barrel) {
        this.resolveBarrelProjectileHit(barrel, projectile);
        return;
      }

      const crate = findCrateAt(this.crates, projectile.x, projectile.y);
      if (crate) {
        this.resolveCrateProjectileHit(crate, projectile);
        return;
      }

      if (
        projectile.x < -40 ||
        projectile.x > WORLD_WIDTH + 40 ||
        projectile.y > GAME.height + 200
      ) {
        this.resolveMiss(projectile);
        return;
      }

      if (hasFuse && projectile.fuseRemaining <= 0) {
        if (isMine) {
          this.settleMine(projectile, projectile.x);
          return;
        }
        this.explodeProjectile(projectile, projectile.x, projectile.y, false);
        return;
      }

      if (this.terrain.isSolid(projectile.x, projectile.y)) {
        if (isMine) {
          // Мина катится с отскоком и встаёт на грунт, когда затухла.
          projectile.x = prevX;
          projectile.y = prevY;
          const reflected = reflectVelocity(
            projectile.vx,
            projectile.vy,
            WEAPON_MECHANICS.mineRestitution,
          );
          projectile.vx = reflected.vx;
          projectile.vy = reflected.vy;
          projectile.bounces += 1;
          if (!this.isPvp && projectile.owner === 'player') {
            this.metaShotRicocheted = true;
          }
          if (shouldSettleMine(projectile.bounces, Math.hypot(projectile.vx, projectile.vy))) {
            this.settleMine(projectile, projectile.x);
            return;
          }
          continue;
        }
        if (projectile.weapon.bounces && hasFuse) {
          // Возвращаем гранату на последнюю не-твёрдую позицию и отражаем скорость.
          projectile.x = prevX;
          projectile.y = prevY;
          const reflected = reflectVelocity(
            projectile.vx,
            projectile.vy,
            WEAPON_FX.grenadeRestitution,
          );
          projectile.vx = reflected.vx;
          projectile.vy = reflected.vy;
          if (!this.isPvp && projectile.owner === 'player') {
            this.metaShotRicocheted = true;
          }
          continue;
        }
        if (projectile.weapon.pierceTerrain) {
          // Бункер-бастер: зарывается на N px в грунт (не вылетая из плиты) и там взрывается.
          const pierce = computePiercePoint(
            projectile.x,
            projectile.y,
            projectile.vx,
            projectile.vy,
            WEAPON_MECHANICS.bunkerPierceDistance,
            (px, py) => this.terrain.isSolid(px, py),
            { minX: 0, maxX: WORLD_WIDTH, minY: 0, maxY: this.terrain.rockTopY - 2 },
          );
          this.explodeProjectile(projectile, pierce.x, pierce.y, false);
          return;
        }
        this.explodeProjectile(projectile, projectile.x, projectile.y, false);
        return;
      }
    }

    projectile.sprite.setPosition(projectile.x, projectile.y);
    if (projectile.kind === 'rocket') {
      projectile.sprite.setRotation(Math.atan2(projectile.vy, projectile.vx));
    } else {
      projectile.sprite.rotation += PROJECTILE_FX.grenadeSpinRadPerSec * dt;
    }
    this.vfx.spawnProjectileTrail(projectile.x, projectile.y, projectile.kind);
  }

  private removeProjectile(projectile: Projectile): void {
    projectile.sprite.destroy();
    const index = this.projectiles.indexOf(projectile);
    if (index >= 0) this.projectiles.splice(index, 1);
  }

  private explodeProjectile(
    projectile: Projectile,
    x: number,
    y: number,
    directHit: boolean,
  ): void {
    const { owner, weapon } = projectile;
    this.removeProjectile(projectile);
    this.resolveWeaponImpact(owner, weapon, x, y, directHit);
    analytics.track('projectile_hit', { weapon_id: weapon.id, owner, direct: directHit });
    this.updateHud();
    this.tryFinishAttack(() => tr('ВЗРЫВ!', 'BOOM!'));
  }

  private resolveMiss(projectile: Projectile): void {
    this.removeProjectile(projectile);
    this.tryFinishAttack(() => tr('Промах!', 'Miss!'));
  }

  /** Прямое попадание снаряда в бочку: снаряд останавливается, бочка взрывается цепочкой. */
  private resolveBarrelProjectileHit(barrel: BarrelView, projectile: Projectile): void {
    const { owner, weapon } = projectile;
    this.removeProjectile(projectile);
    this.detonateBarrelAndChain(barrel, owner);
    analytics.track('projectile_hit', { weapon_id: weapon.id, owner, direct: false });
    this.updateHud();
    this.tryFinishAttack(() => tr('ВЗРЫВ!', 'BOOM!'));
  }

  /** Прямое попадание снаряда в ящик: снаряд останавливается, ящик взрывается цепочкой. */
  private resolveCrateProjectileHit(crate: CrateView, projectile: Projectile): void {
    const { owner, weapon } = projectile;
    this.removeProjectile(projectile);
    this.destroyCrate(crate, owner);
    analytics.track('projectile_hit', { weapon_id: weapon.id, owner, direct: false });
    this.updateHud();
    this.tryFinishAttack(() => tr('ВЗРЫВ!', 'BOOM!'));
  }

  /**
   * Единый взрыв оружия (снаряд, бомба, мина, хитскан): профиль с поправкой кратера
   * по поведению, blast, цепочки бочек/ящиков/мин и особые эффекты (лёд, огонь, обвал).
   */
  private resolveWeaponImpact(
    owner: TurnSide,
    weapon: WeaponConfig,
    x: number,
    y: number,
    directHit: boolean,
    chainBaseDelayMs: number = 0,
  ): ExplosionProfile {
    const profile = withCraterMultiplier(
      weapon,
      getBehaviorCraterMultiplier(weapon.behavior),
    );
    const blast = this.resolveBlast(profile, x, y, owner, directHit, weapon.id);
    this.triggerBarrelChain(x, y, blast.blastRadius, owner, chainBaseDelayMs);
    this.triggerCrateChain(x, y, blast.blastRadius, owner, chainBaseDelayMs);
    this.triggerMineChain(x, y, blast.blastRadius, owner, chainBaseDelayMs);

    const freezeTurns = weapon.freezeTurns ?? 0;
    if (freezeTurns > 0) {
      this.applyFreezeInRadius(owner, x, y, blast.blastRadius, freezeTurns);
    }
    const fireZoneTurns = weapon.fireZoneTurns ?? 0;
    if (fireZoneTurns > 0) {
      this.spawnFireZone(owner, weapon, x, y, blast);
    }
    if (weapon.behavior === 'earthquake') {
      this.applyEarthquakeCollapse(x, blast.blastRadius);
    }
    return blast;
  }

  /** Мгновенная хитскан-атака: дробовик — лучи с разбросом, лазер — один точный луч. */
  private resolveHitscan(owner: TurnSide, weapon: WeaponConfig, angle: number): void {
    const muzzle = this.getMuzzle(owner, angle);
    const baseAngle = Phaser.Math.RadToDeg(this.getBarrelRotation(owner, angle));
    const isLaser = weapon.behavior === 'laser';
    const angles = isLaser
      ? [baseAngle]
      : getSpreadAngles(baseAngle, weapon.projectilesCount, WEAPON_FX.shotgunSpreadDeg);
    const targetSide: TurnSide = owner === 'player' ? 'enemy' : 'player';
    let hitCount = 0;

    for (const spreadAngle of angles) {
      const radians = Phaser.Math.DegToRad(spreadAngle);
      const hit = this.traceHitscanRay(
        muzzle.x,
        muzzle.y,
        Math.cos(radians),
        Math.sin(radians),
        this.getTankCenter(targetSide),
      );
      if (!hit) continue;

      hitCount += 1;
      if (isLaser) {
        this.drawLaserBeam(muzzle.x, muzzle.y, hit.x, hit.y);
      } else {
        this.drawTracer(muzzle.x, muzzle.y, hit.x, hit.y);
      }
      if (hit.barrel) {
        this.detonateBarrelAndChain(hit.barrel, owner);
        analytics.track('projectile_hit', {
          weapon_id: weapon.id,
          owner,
          direct: false,
        });
        continue;
      }
      if (hit.crate) {
        this.destroyCrate(hit.crate, owner);
        analytics.track('projectile_hit', {
          weapon_id: weapon.id,
          owner,
          direct: false,
        });
        continue;
      }

      this.resolveWeaponImpact(owner, weapon, hit.x, hit.y, hit.direct);
      analytics.track('projectile_hit', {
        weapon_id: weapon.id,
        owner,
        direct: hit.direct,
      });
    }

    this.syncTankGround();
    this.updateHud();
    this.turn.beginRetreat();
    this.setStatus(() =>
      this.getRetreatStatus(
        hitCount > 0 ? tr('ВЗРЫВ!', 'BOOM!') : tr('Промах!', 'Miss!'),
      ),
    );
    this.scheduleRetreatEnd();
  }

  /** Яркий луч лазера: толстое розовое свечение + белое ядро, гаснет за ~260 мс. */
  private drawLaserBeam(x1: number, y1: number, x2: number, y2: number): void {
    this.vfx.tracer(x1, y1, x2, y2);
    const beam = this.add.graphics().setDepth(DEPTH.VFX + 1);
    beam.lineStyle(HAZARD_FX.laserGlowWidth, HAZARD_FX.laserGlowColor, 0.45);
    beam.lineBetween(x1, y1, x2, y2);
    beam.lineStyle(HAZARD_FX.laserLineWidth, HAZARD_FX.laserCoreColor, 0.95);
    beam.lineBetween(x1, y1, x2, y2);
    this.tweens.add({
      targets: beam,
      alpha: 0,
      duration: HAZARD_FX.laserBeamDurationMs,
      ease: 'Quad.easeOut',
      onComplete: () => beam.destroy(),
    });
  }

  /**
   * Ведёт луч до первого попадания в танк (direct), бочку, ящик или твёрдый рельеф;
   * край экрана — мимо.
   */
  private traceHitscanRay(
    startX: number,
    startY: number,
    dirX: number,
    dirY: number,
    targetCenter: { x: number; y: number },
  ): HitscanHit | null {
    const step = WEAPON_FX.hitscanStep;
    const maxSteps = Math.ceil(Math.hypot(WORLD_WIDTH, GAME.height) / step);
    let x = startX;
    let y = startY;

    for (let i = 0; i < maxSteps; i += 1) {
      x += dirX * step;
      y += dirY * step;

      if (x < 0 || x > WORLD_WIDTH || y < 0 || y > GAME.height) return null;

      const hitDistance = Phaser.Math.Distance.Between(
        x,
        y,
        targetCenter.x,
        targetCenter.y,
      );
      if (hitDistance <= TANK.hitRadius) {
        return { x, y, direct: true, barrel: null, crate: null };
      }
      const barrel = this.findBarrelAt(x, y);
      if (barrel) {
        return { x, y, direct: false, barrel, crate: null };
      }
      const crate = findCrateAt(this.crates, x, y);
      if (crate) {
        return { x, y, direct: false, barrel: null, crate };
      }
      if (this.terrain.isSolid(x, y)) {
        return { x, y, direct: false, barrel: null, crate: null };
      }
    }
    return null;
  }

  private drawTracer(x1: number, y1: number, x2: number, y2: number): void {
    this.vfx.tracer(x1, y1, x2, y2);
  }

  private getTank(side: TurnSide): TankView {
    return side === 'player' ? this.playerTank : this.enemyTank;
  }

  private getTankHp(side: TurnSide): number {
    return side === 'player' ? this.playerHp : this.enemyHp;
  }

  private getTankMaxHp(side: TurnSide): number {
    return side === 'player' ? this.playerMaxHp : this.enemyMaxHp;
  }

  private setTankHp(side: TurnSide, hp: number): void {
    const previous = this.getTankHp(side);
    if (side === 'player') {
      this.playerHp = hp;
    } else {
      this.enemyHp = hp;
    }
    if (previous > 0 && hp <= 0) {
      // Любой путь потери последнего HP (взрыв, падение, ring-out) запускает гибель танка.
      this.startTankDestruction(side);
    } else if (hp > 0 && this.tankDestruction[side].started) {
      this.cancelTankDestruction(side);
    }
  }

  /** Фактический центр танка (root стоит на земле или в воздухе, центр — выше на hitOffsetY). */
  private getTankCenter(side: TurnSide): { x: number; y: number } {
    const tank = this.getTank(side);
    return { x: tank.root.x, y: tank.root.y - TANK.hitOffsetY };
  }

  private getTankCenters(): Record<TurnSide, { x: number; y: number }> {
    return {
      player: this.getTankCenter('player'),
      enemy: this.getTankCenter('enemy'),
    };
  }

  /** Живая бочка, в круг радиуса которой попала точка (снаряд/луч). */
  private findBarrelAt(x: number, y: number): BarrelView | null {
    for (const barrel of this.barrels) {
      if (!barrel.alive) continue;
      const distance = Phaser.Math.Distance.Between(x, y, barrel.x, barrel.y);
      if (distance <= barrel.radius) {
        return barrel;
      }
    }
    return null;
  }

  /**
   * Единая обработка взрыва (оружие, бочка или ящик): вспышка, урон, кратер, привязка
   * к рельефу и отбрасывание живых танков в радиусе.
   */
  private resolveBlast(
    profile: ExplosionProfile,
    x: number,
    y: number,
    owner: TurnSide,
    directHit: boolean,
    source: string,
  ): ExplosionProfile {
    const effective = this.getEffectiveBlastProfile(profile, owner, source);
    const element = classifyExplosionElement(source);
    const centers = this.getTankCenters();
    const playerHpBefore = this.playerHp;
    const enemyHpBefore = this.enemyHp;
    this.spawnExplosion(x, y, effective.blastRadius, element);
    // Фоновые Props биома рядом с взрывом эффектно сдуваются/падают (без коллизий).
    this.biomeProps?.reactToExplosion(x, y, effective.blastRadius);
    // Зверюшки в радиусе 1.5× от взрыва комично подбрасываются/пугаются (декор).
    this.ambientCritters?.reactToExplosion(x, y, effective.blastRadius);
    // Камера запоминает точку взрыва: после окончания полёта задержится здесь на impactHoldMs.
    this.cameraController?.onExplosion(x);
    this.applyDamage(effective, x, y, owner, directHit, centers, source);

    // Hitstop и slow-mo (combat_juice.md §1): сила зависит от попадания, крита, оружия и гибели.
    const enemyKilled = enemyHpBefore > 0 && this.enemyHp <= 0;
    const playerKilled = playerHpBefore > 0 && this.playerHp <= 0;
    const critDealt =
      this.meta !== null &&
      owner === 'player' &&
      this.metaShotCritical &&
      this.enemyHp < enemyHpBefore;
    this.triggerHitstop(
      resolveHitstopMs({
        source,
        directHit,
        killed: enemyKilled || playerKilled,
        crit: critDealt,
      }),
    );
    if (enemyKilled && this.playerHp > 0) {
      this.triggerSlowMotion();
    }
    if (isStrongExplosion(source, effective.blastRadius)) {
      this.triggerCameraZoomImpulse();
    }

    // Сначала помечаем подброшенных airborne, затем кратер и привязка к рельефу:
    // syncTankGround не должен сбрасывать только что подброшенный танк на землю.
    this.applyKnockback(effective, x, y, source);
    this.applyCrater(x, y, effective.craterRadius, element);
    this.updateHud();
    return effective;
  }

  /** Радиус/кратер оружия стороны: в PvP — только при «Из прокачки», в кампании — бонусы игрока. */
  private getEffectiveBlastProfile(
    profile: ExplosionProfile,
    owner: TurnSide,
    source: string,
  ): ExplosionProfile {
    if (this.isPvp) {
      const config = this.pvpConfig;
      if (!config || config.fairPlayStats !== false) return profile;
      if (source === 'barrel' || source === 'crate') return profile;
      const entry = this.getWeaponEntryForSide(owner, source);
      const radiusMultiplier = safeMultiplier(entry?.radiusMultiplier ?? 1);
      if (radiusMultiplier <= 1) return profile;
      return {
        ...profile,
        blastRadius: Math.round(profile.blastRadius * radiusMultiplier),
        craterRadius: Math.round(profile.craterRadius * radiusMultiplier),
      };
    }
    const modifiers = this.getActiveModifiers();
    if (!modifiers || owner !== 'player') return profile;
    if (source === 'barrel') {
      // Пиротехник: радиус взрыва и отбрасывание бочек, подорванных игроком.
      const barrelRadius = safeMultiplier(modifiers.barrelBlastRadiusMultiplier);
      const barrelKnockback = safeMultiplier(modifiers.barrelKnockbackMultiplier);
      if (barrelRadius === 1 && barrelKnockback === 1) return profile;
      return {
        ...profile,
        blastRadius: Math.round(profile.blastRadius * barrelRadius),
        knockbackForce: profile.knockbackForce * barrelKnockback,
      };
    }
    if (source === 'crate') return profile;
    const weaponEntry = this.getPlayerWeaponEntry(source);
    const radiusMultiplier = safeMultiplier(weaponEntry?.radiusMultiplier ?? 1);
    if (radiusMultiplier <= 1) return profile;
    return {
      ...profile,
      blastRadius: Math.round(profile.blastRadius * radiusMultiplier),
      craterRadius: Math.round(profile.craterRadius * radiusMultiplier),
    };
  }

  /** Вырезает кратер и привязывает танки, бочки и приземлённые ящики к новой поверхности. */
  private applyCrater(
    x: number,
    y: number,
    radius: number,
    element: ExplosionElement = 'standard',
  ): void {
    const dirty = this.terrain.destroyAt(x, y, radius);
    this.terrainRenderer.redraw(dirty, { x, y, radius, element });
    // Props без опоры под кратером падают и исчезают, а не висят в воздухе.
    this.biomeProps?.onCrater(x, y, radius);
    // Зверюшки на выбитом кратером грунте тоже падают/исчезают, не висят в воздухе.
    this.ambientCritters?.onCrater(x, y, radius);
    this.syncTankGround();
    this.syncBarrels();
    this.syncCrates();
  }

  /** Отбрасывание живых танков в радиусе взрыва; повторный взрыв в воздухе суммирует импульс. */
  private applyKnockback(
    profile: ExplosionProfile,
    x: number,
    y: number,
    source: string,
  ): void {
    if (!this.hasMechanic('knockback')) return;
    if (!(profile.knockbackForce > 0)) return;
    const baseForce = profile.knockbackForce;
    const superKnockback = this.pvpConfig?.modifiers.superKnockback === true;
    const force = superKnockback
      ? baseForce * PVP_TUNING.superKnockbackMultiplier
      : baseForce;
    // Калибр и air-лимиты выбираем по базовой силе и флагу super, а не по ×2.5.
    const limits = getKnockbackLimits(baseForce, superKnockback);

    for (const side of ['player', 'enemy'] as const) {
      if (this.getTankHp(side) <= 0) continue;
      const tank = this.getTank(side);
      const center = this.getTankCenter(side);
      const impulse = computeKnockbackVelocity(
        x,
        y,
        center.x,
        center.y,
        force,
        profile.blastRadius,
        limits,
      );
      if (impulse.vx === 0 && impulse.vy === 0) continue;

      if (!tank.airborne) {
        tank.airborne = true;
        tank.fallPeakY = tank.root.y;
        this.cancelTankLandingSquash(tank);
      }
      const nextVelocity = accumulateKnockbackVelocity(
        { vx: tank.vx, vy: tank.vy },
        impulse,
        limits,
      );
      tank.vx = nextVelocity.vx;
      tank.vy = nextVelocity.vy;

      analytics.track('unit_knocked', {
        side,
        source,
        force,
        vx: Math.round(impulse.vx),
        vy: Math.round(impulse.vy),
      });
    }
  }

  /**
   * Взрыв бочки/ящика задевает соседей с каскадной задержкой (combat_juice.md §5.3):
   * сам взрыв уже случился, поэтому следующее звено детонирует через CHAIN_REACTION.delayMs.
   */
  private triggerHazardChains(
    x: number,
    y: number,
    blastRadius: number,
    owner: TurnSide,
  ): void {
    this.triggerBarrelChain(x, y, blastRadius, owner, CHAIN_REACTION.delayMs);
    this.triggerCrateChain(x, y, blastRadius, owner, CHAIN_REACTION.delayMs);
  }

  /**
   * Цепная детонация живых бочек в BFS-порядке collectBarrelChain.
   * Первое звено при baseDelayMs = 0 детонирует сразу, остальные — с шагом CHAIN_REACTION.delayMs.
   * pending/alive защищают от повторного подрыва при наложении цепочек.
   */
  private triggerBarrelChain(
    x: number,
    y: number,
    blastRadius: number,
    owner: TurnSide,
    baseDelayMs: number = 0,
  ): void {
    // Радиус цепной детонации бочек тоже учитывает бонус Пиротехника для игрока.
    const chainBlastRadius = this.getEffectiveBlastProfile(BARREL, owner, 'barrel').blastRadius;
    const chain = collectBarrelChain(this.barrels, x, y, blastRadius, chainBlastRadius);
    let link = 0;
    for (const barrel of chain) {
      if (!barrel.alive || barrel.pending) continue;
      this.scheduleChainDetonation(
        { kind: 'barrel', barrel },
        owner,
        baseDelayMs + link * CHAIN_REACTION.delayMs,
      );
      link += 1;
    }
    this.processDueChainDetonations();
  }

  /** Прямое попадание в бочку: сначала она сама, затем соседи (бочки и ящики) с задержкой. */
  private detonateBarrelAndChain(barrel: BarrelView, owner: TurnSide): void {
    this.detonateBarrel(barrel, owner);
  }

  private detonateBarrel(barrel: BarrelView, owner: TurnSide): void {
    if (!barrel.alive) return;
    barrel.alive = false;
    barrel.pending = false;
    this.tweens.killTweensOf(barrel.root);
    barrel.root.destroy();
    if (!this.isPvp && this.meta && owner === 'player') {
      // Миссия «Взорвать 3 бочки»: считаем подрывы, инициированные игроком (включая цепные).
      this.metaStats.barrelsDestroyed += 1;
      this.emitBattleProgressEvent({ type: 'barrel_destroyed' });
    }
    const enemyHpBefore = this.enemyHp;
    const blast = this.resolveBlast(BARREL, barrel.x, barrel.y, owner, false, 'barrel');
    if (!this.isPvp && this.meta && owner === 'player' && this.enemyHp < enemyHpBefore) {
      this.metaStats.barrelBlastsNearEnemy += 1;
    }
    analytics.track('barrel_exploded', {
      x: Math.round(barrel.x),
      y: Math.round(barrel.y),
      owner,
    });
    this.triggerHazardChains(barrel.x, barrel.y, blast.blastRadius, owner);
  }

  /** Цепной подрыв живых ящиков в BFS-порядке collectCrateChain с задержкой между звеньями. */
  private triggerCrateChain(
    x: number,
    y: number,
    blastRadius: number,
    owner: TurnSide,
    baseDelayMs: number = 0,
  ): void {
    const chain = collectCrateChain(this.crates, x, y, blastRadius, CRATE.blastRadius);
    let link = 0;
    for (const crate of chain) {
      if (!crate.alive || crate.pending) continue;
      this.scheduleChainDetonation(
        { kind: 'crate', crate },
        owner,
        baseDelayMs + link * CHAIN_REACTION.delayMs,
      );
      link += 1;
    }
    this.processDueChainDetonations();
  }

  /** Взрыв ящика (попадание или цепочка): профиль CRATE, затем соседние бочки и ящики. */
  private destroyCrate(crate: CrateView, owner: TurnSide): void {
    if (!crate.alive) return;
    crate.alive = false;
    crate.pending = false;
    this.tweens.killTweensOf(crate.root);
    crate.root.destroy();
    this.resolveBlast(CRATE, crate.x, crate.y, owner, false, 'crate');
    analytics.track('crate_destroyed', {
      kind: crate.kind,
      x: Math.round(crate.x),
      y: Math.round(crate.y),
      owner,
    });
    this.triggerHazardChains(crate.x, crate.y, CRATE.blastRadius, owner);
  }

  // --------------------------------------------------------------------------
  // Очередь отложенных цепных детонаций (combat_juice.md §5.3)
  // --------------------------------------------------------------------------

  /** Ставит цель в очередь цепной детонации через delayMs и сразу помечает pending. */
  private scheduleChainDetonation(
    target: ChainDetonationTarget,
    owner: TurnSide,
    delayMs: number,
  ): void {
    if (!this.isChainTargetAlive(target) || this.isChainTargetPending(target)) return;
    this.setChainTargetPending(target, true);
    this.pendingChains.push({
      target,
      owner,
      remainingMs: Math.max(0, delayMs),
      epoch: this.chainEpoch,
      cascade: delayMs > 0,
    });
  }

  /** Продвигает очередь на реальное deltaMs; при canDetonate=false только тикает таймеры. */
  private updatePendingChains(deltaMs: number, canDetonate: boolean): void {
    if (this.pendingChains.length === 0) return;
    for (const entry of this.pendingChains) {
      if (entry.epoch !== this.chainEpoch) continue;
      entry.remainingMs = Math.max(0, entry.remainingMs - deltaMs);
    }
    if (canDetonate) {
      this.processDueChainDetonations();
    }
  }

  /** Детонирует созревшие звенья цепочки; новые звенья планируются с задержкой. */
  private processDueChainDetonations(): void {
    if (this.pendingChains.length === 0) return;
    const due: PendingChainDetonation[] = [];
    const remaining: PendingChainDetonation[] = [];
    for (const entry of this.pendingChains) {
      if (entry.epoch !== this.chainEpoch) continue;
      if (entry.remainingMs <= 0) {
        due.push(entry);
      } else {
        remaining.push(entry);
      }
    }
    if (due.length === 0) return;
    this.pendingChains = remaining;

    for (const entry of due) {
      if (entry.epoch !== this.chainEpoch) break;
      const { target } = entry;
      if (!this.isChainTargetAlive(target) || !this.isChainTargetPending(target)) continue;
      this.setChainTargetPending(target, false);
      this.detonateChainTarget(target, entry.owner, entry.cascade);
    }
  }

  private detonateChainTarget(
    target: ChainDetonationTarget,
    owner: TurnSide,
    cascade: boolean,
  ): void {
    if (cascade) {
      // Отложенное звено каскада (CHAIN_REACTION.delayMs) — показываем «ЦЕПНАЯ РЕАКЦИЯ!».
      this.announceCallout('chain_reaction');
    }
    if (target.kind === 'barrel') {
      this.detonateBarrel(target.barrel, owner);
    } else if (target.kind === 'crate') {
      this.destroyCrate(target.crate, owner);
    } else {
      this.detonateMine(target.mine, true);
    }
  }

  private isChainTargetAlive(target: ChainDetonationTarget): boolean {
    if (target.kind === 'barrel') return target.barrel.alive;
    if (target.kind === 'crate') return target.crate.alive;
    return target.mine.alive;
  }

  private isChainTargetPending(target: ChainDetonationTarget): boolean {
    if (target.kind === 'barrel') return target.barrel.pending;
    if (target.kind === 'crate') return target.crate.pending;
    return target.mine.pending;
  }

  private setChainTargetPending(target: ChainDetonationTarget, pending: boolean): void {
    if (target.kind === 'barrel') {
      target.barrel.pending = pending;
    } else if (target.kind === 'crate') {
      target.crate.pending = pending;
    } else {
      target.mine.pending = pending;
    }
  }

  /** Отменяет все отложенные звенья (смена хода, конец боя, рестарт сцены). */
  private clearPendingChains(): void {
    for (const entry of this.pendingChains) {
      if (entry.epoch !== this.chainEpoch) continue;
      if (this.isChainTargetAlive(entry.target)) {
        this.setChainTargetPending(entry.target, false);
      }
    }
    this.pendingChains = [];
    this.chainEpoch += 1;
  }

  /** Понятный статус на время RETREAT: игроку подсказка о движении, врагу — ожидание. */
  private getRetreatStatus(prefix: string): string {
    if (this.playerHp <= 0 || this.enemyHp <= 0) return prefix;
    if (this.isPvp) {
      return `${prefix} ${this.getPvpSideLabel(this.turn.activeSide)} · ${tr(
        'ОТСТУПЛЕНИЕ — можно двигаться',
        'RETREAT — you can move',
      )}`;
    }
    if (this.turn.activeSide === 'player') {
      return `${prefix} ${tr('ОТСТУПЛЕНИЕ — можно двигаться', 'RETREAT — you can move')}`;
    }
    return `${prefix} ${tr('Ход противника…', 'Enemy turn…')}`;
  }

  /** Завершает RETREAT: при гибели танка — короткая пауза, иначе полное время отступления. */
  private scheduleRetreatEnd(): void {
    const battleOver = this.playerHp <= 0 || this.enemyHp <= 0;
    const delay = battleOver ? TURN.battleEndDelayMs : TURN.retreatMs;
    const turn = this.turn;
    const side = turn.activeSide;
    const turnNumber = turn.turnNumber;
    this.time.delayedCall(delay, () => {
      if (!this.isSameTurn(turn, TURN_STATE.RETREAT, side, turnNumber)) return;
      this.finishTurn();
    });
  }

  private applyDamage(
    profile: ExplosionProfile,
    x: number,
    y: number,
    owner: TurnSide,
    directHit: boolean,
    centers: Record<TurnSide, { x: number; y: number }>,
    source: string,
    shotStats: boolean = true,
  ): void {
    const targets: TurnSide[] = ['player', 'enemy'];
    const directTarget: TurnSide = owner === 'player' ? 'enemy' : 'player';
    const isWeaponAttack = source !== 'barrel' && source !== 'crate';

    for (const target of targets) {
      const hp = this.getTankHp(target);
      if (hp <= 0) continue;

      const center = centers[target];
      const distance = Phaser.Math.Distance.Between(x, y, center.x, center.y);
      let damage = 0;

      if (directHit && target === directTarget) {
        damage = getDirectDamage(profile);
      } else {
        damage = computeSplashDamage(profile, distance);
      }

      if (damage > 0) {
        if (this.isPvp) {
          // PvP: утилиты стороны; при «Из прокачки» — бонусы урона её лоадаута, в Fair Play — нет.
          let multiplier = getUtilityDamageMultiplier(
            this.getSideUtilities(owner),
            this.turn.turnNumber,
          );
          const config = this.pvpConfig;
          if (config && config.fairPlayStats === false) {
            const loadout = this.getSideLoadout(owner);
            if (loadout) {
              if (isWeaponAttack) {
                const entry = this.getWeaponEntryForSide(owner, source);
                multiplier *=
                  safeMultiplier(loadout.stats.damageMultiplier) *
                  safeMultiplier(entry?.damageMultiplier ?? 1);
              } else {
                multiplier *= safeMultiplier(loadout.stats.explosionDamageMultiplier);
              }
            }
          }
          damage = Math.round(damage * multiplier);
        } else if (owner === 'player') {
          let multiplier = getUtilityDamageMultiplier(
            this.playerUtilities,
            this.turn.turnNumber,
          );
          const modifiers = this.getActiveModifiers();
          if (this.meta && modifiers) {
            if (this.loadout) {
              if (isWeaponAttack) {
                // Урон = статы танка (+ Инженер) × уровень конкретной используемой пушки.
                const entry = this.getPlayerWeaponEntry(source);
                multiplier *=
                  safeMultiplier(this.loadout.stats.damageMultiplier) *
                  safeMultiplier(entry?.damageMultiplier ?? 1);
              } else {
                // Цепные бочки/ящики: только «Инженер» (без бонуса оружия).
                multiplier *= safeMultiplier(this.loadout.stats.explosionDamageMultiplier);
              }
            } else {
              if (isWeaponAttack) {
                // Совместимость: бонус прокачки танка × уровень выбранного оружия.
                multiplier *=
                  safeMultiplier(modifiers.damageMultiplier) *
                  safeMultiplier(this.meta.weaponDamageMultiplier);
              }
              // Инженер: множитель урона всех взрывов игрока (включая цепные бочки/ящики).
              multiplier *= safeMultiplier(modifiers.explosionDamageMultiplier);
            }
            if (target === 'enemy') {
              // Сержант Взрыв: +урон по врагу рядом с живой бочкой или с эпицентром
              // взрыва бочки (сама бочка к моменту расчёта урона уже помечена взорванной).
              const proximity = safeMultiplier(modifiers.barrelProximityDamageMultiplier);
              if (proximity > 1) {
                const nearLiveBarrel = isNearBarrel(
                  center.x,
                  center.y,
                  this.barrels,
                  BARREL_PROXIMITY_RADIUS,
                );
                const nearBarrelBlast =
                  source === 'barrel' &&
                  Phaser.Math.Distance.Between(x, y, center.x, center.y) <=
                    BARREL_PROXIMITY_RADIUS;
                if (nearLiveBarrel || nearBarrelBlast) {
                  multiplier *= proximity;
                }
              }
              // Супер-заряд (первый выстрел) и крит применяются ко всему урону выстрела по врагу.
              multiplier *= getShotDamageMultiplier({
                firstShotMultiplier: safeMultiplier(modifiers.firstShotDamageMultiplier),
                isFirstShot: this.metaShotIsFirst,
                critical: this.metaShotCritical,
                critMultiplier: safeMultiplier(modifiers.critMultiplier),
              });
            }
          }
          damage = Math.round(damage * multiplier);
        } else {
          // Урон ИИ: множитель фазы 2 / скейлинга мета-уровня и утилита damage_x2 (×2).
          damage = Math.round(
            damage *
              this.enemyDamageMultiplier *
              getUtilityDamageMultiplier(this.enemyUtilities, this.turn.turnNumber),
          );
        }

        // Механик: броня игрока уменьшает любой входящий урон (только кампания).
        if (!this.isPvp && damage > 0 && target === 'player') {
          const activeModifiers = this.getActiveModifiers();
          if (activeModifiers) {
            damage = scaleDamage(
              damage,
              safeMultiplier(activeModifiers.incomingDamageMultiplier),
            );
          }
        }
      }
      // Туториал (Спринт 4): выстрел игрока гарантированно убивает врага с одного попадания.
      if (
        damage > 0 &&
        this.tutorialState !== null &&
        owner === 'player' &&
        target === 'enemy'
      ) {
        damage = Math.max(damage, hp);
      }
      if (damage <= 0) continue;

      const shield = !this.isPvp && target === 'player' && this.meta ? this.metaPlayerShield : 0;
      const absorption = absorbDamage(hp, shield, damage);
      const actualDamage = absorption.hpLost;
      if (!this.isPvp && target === 'player' && this.meta && absorption.shieldLost > 0) {
        this.metaPlayerShield = absorption.shield;
        this.updateUtilityHud();
      }

      // Статистика боя: фактически нанесённый урон врагу и одно попадание на выстрел.
      // shotStats=false — периодический урон зон (огонь): идёт в урон/миссии, но не в счёт выстрела.
      if (this.isPvp) {
        if (target !== owner && actualDamage > 0 && shotStats) {
          const stats = this.pvpStats[owner];
          stats.currentShotDamage += actualDamage;
          if (stats.currentShotDamage > stats.maxShotDamage) {
            stats.maxShotDamage = stats.currentShotDamage;
          }
        }
      } else if (owner === 'player' && target === 'enemy' && actualDamage > 0) {
        this.battleStats.damageDealt += actualDamage;
        if (shotStats && !this.shotHitCounted) {
          this.battleStats.shotsHit += 1;
          this.shotHitCounted = true;
        }
        if (this.meta) {
          const damageSource = this.getCurrentMetaDamageSource();
          if (shotStats) {
            this.metaStats.currentShotDamage += damage;
            if (this.metaStats.currentShotDamage > this.metaStats.maxSingleShotDamage) {
              this.metaStats.maxSingleShotDamage = this.metaStats.currentShotDamage;
            }
            if (directHit) {
              this.metaStats.directHits += 1;
            }
            if (damageSource === 'grenade' || damageSource === 'ricochet') {
              this.metaStats.grenadeRicochetHits += 1;
            }
          }
          this.emitBattleProgressEvent({
            type: 'damage_dealt',
            amount: actualDamage,
            source: damageSource,
          });
          if (shotStats && !this.metaShotDealtDamage) {
            // Одно попадание на выстрел (включая хитскан и цепные взрывы той же атаки).
            this.metaShotDealtDamage = true;
            this.metaStats.currentHitStreak += 1;
            if (this.metaStats.currentHitStreak > this.metaStats.maxPlayerHitStreak) {
              this.metaStats.maxPlayerHitStreak = this.metaStats.currentHitStreak;
            }
            this.emitBattleProgressEvent({
              type: 'direct_hit',
              streak: this.metaStats.currentHitStreak,
            });
          }
        }
      } else if (this.meta && target === 'player') {
        this.metaStats.damageTaken += absorption.totalLost;
      }

      this.setTankHp(target, absorption.hp);
      if (absorption.totalLost > 0) {
        this.startHitFlash(target);
      }
      const critHit =
        !this.isPvp &&
        owner === 'player' &&
        target === 'enemy' &&
        this.meta !== null &&
        this.metaShotCritical;
      this.spawnDamageText(center.x, center.y - 34, damage, critHit);
      const directCallout =
        this.isPvp
          ? target !== owner
          : owner === 'player' && target === 'enemy';
      if (directCallout && directHit && actualDamage > 0 && !critHit) {
        // Крит уже показан подписью «КРИТ!» в гигантской цифре и не дублируется выкриком.
        this.announceCallout('direct_hit');
      }
      analytics.track('hit_tank', { target, damage, owner });
      if (!this.isPvp && target === 'player') {
        this.tryAutoRepair();
      }
    }
  }

  private spawnExplosion(
    x: number,
    y: number,
    radius: number,
    element: ExplosionElement = 'standard',
  ): void {
    audio.playSfx('explosion');
    this.vfx.explosion(x, y, radius, element);
  }

  private spawnDamageText(x: number, y: number, damage: number, crit = false): void {
    audio.playSfx('hit');
    this.vfx.damageText(x, y, damage, crit ? 'crit' : 'normal');
  }

  // --------------------------------------------------------------------------
  // Combat juice (Sprint 3): hitstop, slow-mo и импульс зума камеры
  // --------------------------------------------------------------------------

  /**
   * Синхронизирует timeScale Clock/Tweens с текущим состоянием:
   * hitstop = 0 (полная заморозка), slow-mo = 0.35, обычное время = 1.
   * При паузе оверлея Clock.paused/TweenManager.paused управляют отдельно.
   */
  private syncSceneTimeScale(): void {
    const scale =
      this.hitstopRemainingMs > 0
        ? 0
        : this.slowMoRemainingMs > 0
          ? SLOW_MOTION.scale
          : 1;
    this.sceneTimeScale = scale;
    if (this.time) this.time.timeScale = scale;
    if (this.tweens) this.tweens.timeScale = scale;
  }

  /** Запускает hitstop на durationMs (несколько попаданий подряд берут максимум). */
  private triggerHitstop(durationMs: number): void {
    if (!(durationMs > 0) || this.mode !== 'playing') return;
    this.hitstopRemainingMs = Math.max(this.hitstopRemainingMs, durationMs);
    this.syncSceneTimeScale();
  }

  /** Победный выстрел: лёгкое замедление времени на SLOW_MOTION.durationMs. */
  private triggerSlowMotion(): void {
    if (this.mode !== 'playing') return;
    this.slowMoRemainingMs = Math.max(this.slowMoRemainingMs, SLOW_MOTION.durationMs);
    this.syncSceneTimeScale();
  }

  /** Продвигает hitstop по реальному времени; true — кадр ещё заморожен. */
  private advanceHitstop(deltaMs: number): boolean {
    if (this.hitstopRemainingMs <= 0) return false;
    this.hitstopRemainingMs = Math.max(0, this.hitstopRemainingMs - deltaMs);
    if (this.hitstopRemainingMs > 0) return true;
    this.syncSceneTimeScale();
    return false;
  }

  /** Сброс hitstop/slow-mo/очереди цепочек/зума (resetState, shutdown, restart). */
  private resetCombatJuiceState(): void {
    this.hitstopRemainingMs = 0;
    this.slowMoRemainingMs = 0;
    this.pendingChains = [];
    this.chainEpoch += 1;
    this.zoomImpulseActive = false;
    this.zoomImpulseElapsedMs = 0;
    this.zoomImpulseDurationMs = 0;
    this.zoomImpulseStartFactor = 1;
    this.zoomImpulsePeakFactor = 1;
    this.applyCameraZoom();
    this.syncSceneTimeScale();
  }

  /** Продвигает импульс зума по реальному времени и возвращает базовый zoom. */
  private updateCameraZoomImpulse(deltaMs: number): void {
    if (!this.zoomImpulseActive) return;
    this.zoomImpulseElapsedMs += deltaMs;
    if (this.zoomImpulseElapsedMs >= this.zoomImpulseDurationMs) {
      this.zoomImpulseActive = false;
      this.zoomImpulseElapsedMs = 0;
      this.applyCameraZoom();
      return;
    }
    this.applyCameraZoom();
  }

  /** Текущий множитель импульса зума (1, если импульс не активен). */
  private currentZoomImpulseFactor(): number {
    if (!this.zoomImpulseActive) return 1;
    return computeZoomImpulseFactor(
      this.zoomImpulseElapsedMs,
      this.zoomImpulseDurationMs,
      this.zoomImpulseStartFactor,
      this.zoomImpulsePeakFactor,
    );
  }

  /**
   * Импульс зума при сильном взрыве: 1.0 → 1.04 → 1.0 за 240 мс.
   * При повторном взрыве стартует от текущего множителя — без скачка зума.
   */
  private triggerCameraZoomImpulse(): void {
    const current = this.currentZoomImpulseFactor();
    this.zoomImpulseStartFactor = current;
    this.zoomImpulsePeakFactor = Math.max(current, CAMERA_ZOOM_IMPULSE.peakScale);
    this.zoomImpulseElapsedMs = 0;
    this.zoomImpulseDurationMs = CAMERA_ZOOM_IMPULSE.durationMs;
    this.zoomImpulseActive = true;
    this.applyCameraZoom();
  }

  /**
   * Передаёт множитель импульса зума контроллеру камеры: он складывает его
   * с базовым zoom и зумом обзора (не ломая resize/тряску/обзор).
   */
  private applyCameraZoom(): void {
    this.cameraController?.setZoomImpulseFactor(this.currentZoomImpulseFactor());
  }

  // --------------------------------------------------------------------------
  // Sprint 4: Hit Flash и аркадные выкрики
  // --------------------------------------------------------------------------

  /** Все спрайты танка, которые участвуют в Hit Flash (корпус, ствол, башня). */
  private getTankFlashImages(tank: TankView): Phaser.GameObjects.Image[] {
    const images: Phaser.GameObjects.Image[] = [tank.body];
    for (const child of tank.turret.list) {
      if (child instanceof Phaser.GameObjects.Image) {
        images.push(child);
      }
    }
    return images;
  }

  /**
   * Белая вспышка урона на 85 мс (combat_juice.md §5.2). При повторном попадании
   * таймер просто продлевается без пересъёмки тинта — прежний (золотой/иной) тинт
   * восстанавливается ровно один раз после последней вспышки.
   */
  private startHitFlash(side: TurnSide): void {
    if (!this.playerTank || !this.enemyTank) return;
    const state = this.hitFlash[side];
    if (!state.active) {
      const tank = this.getTank(side);
      state.snapshots = this.getTankFlashImages(tank).map((image) => ({
        image,
        tint: image.tintTopLeft,
        tintMode: image.tintMode,
      }));
      state.active = true;
      for (const snapshot of state.snapshots) {
        snapshot.image.setTint(COLORS.white);
        snapshot.image.setTintMode(Phaser.TintModes.FILL);
      }
    }
    state.remainingMs = HIT_FLASH.durationMs;
  }

  /** Продвигает Hit Flash по реальному времени (не замирает в hitstop). */
  private updateHitFlashes(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    this.advanceHitFlash('player', deltaMs);
    this.advanceHitFlash('enemy', deltaMs);
  }

  private advanceHitFlash(side: TurnSide, deltaMs: number): void {
    const state = this.hitFlash[side];
    if (!state.active) return;
    state.remainingMs -= deltaMs;
    if (state.remainingMs > 0) return;
    this.restoreHitFlash(side);
  }

  /** Возвращает спрайтам танка штатный тинт (золотой скин и т.п.) и сбрасывает вспышку. */
  private restoreHitFlash(side: TurnSide): void {
    const state = this.hitFlash[side];
    for (const snapshot of state.snapshots) {
      const image = snapshot.image;
      if (!image || !image.scene) continue;
      image.setTint(snapshot.tint);
      image.setTintMode(snapshot.tintMode);
    }
    state.snapshots = [];
    state.active = false;
    state.remainingMs = 0;
  }

  private restoreAllHitFlashes(): void {
    this.restoreHitFlash('player');
    this.restoreHitFlash('enemy');
  }

  private resetHitFlashState(): void {
    for (const side of ['player', 'enemy'] as const) {
      const state = this.hitFlash[side];
      state.active = false;
      state.remainingMs = 0;
      state.snapshots = [];
    }
  }

  /** Показывает аркадный выкрик в зоне боя (VfxManager сам решает приоритет/замену). */
  private announceCallout(kind: CalloutKind): void {
    const position = this.getCalloutPosition();
    this.vfx.callout(kind, position.x, position.y);
  }

  /**
   * Мировая позиция выкрика: центр окна камеры по X, над зоной боя. Y опускается ниже
   * верхнего HUD для текущего viewport, но не залезает на танки (CALLOUT_LAYOUT).
   */
  private getCalloutPosition(): { x: number; y: number } {
    const viewport = this.viewport;
    const L = this.hud;
    const view = this.getCameraViewRect();
    if (!viewport || !L || !view) {
      return { x: CALLOUT_LAYOUT.x, y: CALLOUT_LAYOUT.preferredY };
    }
    const unitsPerCssY = view.height / Math.max(1, viewport.cssHeight);
    const topHudCss = Math.max(
      L.hpBarY + L.hpBarHeight,
      L.hpLabelY + L.hpLabelSize * 1.4,
      L.utilityY + L.utilitySize * 1.4,
      L.windBarY + L.windBarHeight,
      L.timerY + L.timerHeight,
      L.pauseY + L.pauseHeight / 2,
    );
    const hudBottomWorld = view.top + topHudCss * unitsPerCssY;
    const minY =
      hudBottomWorld + CALLOUT_LAYOUT.hudGapWorld + CALLOUT_LAYOUT.halfHeightWorld;
    const x = view.left + view.width / 2;
    if (minY > CALLOUT_LAYOUT.maxY) {
      return { x, y: minY };
    }
    const y = Math.max(CALLOUT_LAYOUT.preferredY, minY);
    return { x, y: Math.min(y, CALLOUT_LAYOUT.maxY) };
  }

  // --------------------------------------------------------------------------
  // Уникальные механики оружия (ТЗ C.2): огонь, лёд, мины, маркеры авиаудара
  // --------------------------------------------------------------------------

  /** Покадровое обновление визуала и триггеров новых механик (вызывается в update). */
  private updateWeaponHazards(): void {
    const timeMs = this.time.now;
    this.updateFireZoneVisuals(timeMs);
    this.updateMineVisuals(timeMs);
    this.updateFrozenVisuals(timeMs);
    if (this.strikeTargets.length > 0) {
      this.drawStrikeMarkers();
    }
    // Страховка: в PROJECTILE_SIM не осталось активных снарядов — завершаем атаку.
    if (this.turn.state === TURN_STATE.PROJECTILE_SIM && !this.hasActiveAttack()) {
      this.tryFinishAttack(() => tr('ГОТОВО!', 'DONE!'));
    }
    if (this.turn.state === TURN_STATE.BATTLE_END || this.battleEnded) return;
    this.checkMineTriggers(timeMs);
  }

  /** Заморозка всех танков в радиусе взрыва (кроме стороны-владельца). */
  private applyFreezeInRadius(
    owner: TurnSide,
    x: number,
    y: number,
    radius: number,
    turns: number,
  ): void {
    if (!(turns > 0) || !(radius > 0)) return;
    const targetSide: TurnSide = owner === 'player' ? 'enemy' : 'player';
    if (this.getTankHp(targetSide) <= 0) return;
    const center = this.getTankCenter(targetSide);
    if (Phaser.Math.Distance.Between(x, y, center.x, center.y) > radius) return;

    this.frozenTurns[targetSide] = applyFreezeTurns(this.frozenTurns[targetSide], turns);
    this.frozenAppliedTurn[targetSide] = this.turn.turnNumber;
    this.refreshFrozenVisual(targetSide);
    this.vfx.iceBurst(center.x, center.y);
    this.vfx.pickupText(
      center.x,
      center.y - HAZARD_FX.freezeTextOffsetY,
      tr('ЗАМОРОЗКА!', 'FROZEN!'),
      HAZARD_FX.freezeTextColor,
    );
    analytics.track('freeze_applied', {
      target: targetSide,
      turns: this.frozenTurns[targetSide],
    });
  }

  /** Создаёт или убирает ледяной оверлей на танке по числу оставшихся ходов заморозки. */
  private refreshFrozenVisual(side: TurnSide): void {
    if (this.frozenTurns[side] > 0) {
      if (!this.frozenOverlays[side]) {
        const overlay = this.add.graphics();
        this.getTank(side).root.add(overlay);
        this.frozenOverlays[side] = overlay;
        this.drawFrozenOverlay(overlay, this.time.now);
      }
      return;
    }
    const overlay = this.frozenOverlays[side];
    if (overlay) {
      overlay.destroy();
      this.frozenOverlays[side] = null;
    }
  }

  private updateFrozenVisuals(timeMs: number): void {
    for (const side of ['player', 'enemy'] as const) {
      if (this.frozenTurns[side] <= 0) continue;
      const overlay = this.frozenOverlays[side];
      if (overlay) {
        this.drawFrozenOverlay(overlay, timeMs);
      }
    }
  }

  /** Иней и голубые кристаллы вокруг корпуса замороженного танка (в его локальных координатах). */
  private drawFrozenOverlay(g: Phaser.GameObjects.Graphics, timeMs: number): void {
    g.clear();
    const t = timeMs / 1000;
    g.fillStyle(HAZARD_FX.iceGlow, 0.18);
    g.fillEllipse(0, -TANK.hitOffsetY, 72, 42);
    g.lineStyle(3, HAZARD_FX.iceColor, 0.85);
    g.strokeEllipse(0, -TANK.hitOffsetY, 66, 38);
    for (let i = 0; i < HAZARD_FX.freezeParticles; i += 1) {
      const drift = (t * 0.9 + i * 0.23) % 1;
      const x = Math.cos(i * 2.2 + 0.4) * 30;
      const y = HAZARD_FX.freezeShardOffsetY + Math.sin(i * 1.7) * 14 - drift * 16;
      const size = 4 + (i % 2) * 2;
      g.fillStyle(i % 2 === 0 ? HAZARD_FX.iceCore : HAZARD_FX.iceColor, 0.8 - drift * 0.35);
      g.fillTriangle(
        x,
        y - size,
        x - size * 0.7,
        y + size * 0.6,
        x + size * 0.7,
        y + size * 0.6,
      );
    }
  }

  /** Оставляет горящую зону на земле (напалм/огненный шторм) на fireZoneTurns ходов. */
  private spawnFireZone(
    owner: TurnSide,
    weapon: WeaponConfig,
    x: number,
    y: number,
    blast: ExplosionProfile,
  ): void {
    const turns = weapon.fireZoneTurns ?? 0;
    const radius = computeFireZoneRadius(blast.blastRadius);
    if (turns <= 0 || radius <= 0) return;

    const anchorX = Phaser.Math.Clamp(x, 8, WORLD_WIDTH - 8);
    const surfaceY = this.terrain.surfaceYAt(anchorX);
    const anchorY = surfaceY < GAME.height ? surfaceY : Math.min(y, GAME.height - 8);
    const graphics = this.add.graphics().setDepth(DEPTH.PROJECTILE);
    const zone: FireZoneView = {
      x: anchorX,
      y: anchorY,
      radius,
      turnsRemaining: turns,
      createdTurnNumber: this.turn.turnNumber,
      owner,
      weapon,
      graphics,
    };
    this.fireZones.push(zone);
    this.drawFireZone(zone, this.time.now);
    analytics.track('fire_zone_spawned', {
      weapon_id: weapon.id,
      owner,
      turns,
      radius,
      x: Math.round(anchorX),
    });
  }

  private updateFireZoneVisuals(timeMs: number): void {
    if (this.fireZones.length === 0) return;
    for (const zone of this.fireZones) {
      // Зона следует за поверхностью рельефа, даже если кратер её изменил.
      const surfaceY = this.terrain.surfaceYAt(zone.x);
      if (surfaceY < GAME.height) zone.y = surfaceY;
      this.drawFireZone(zone, timeMs);
    }
  }

  /** Пламя зоны: тёплое зарево на земле + мерцающие языки огня вдоль поверхности. */
  private drawFireZone(zone: FireZoneView, timeMs: number): void {
    const g = zone.graphics;
    g.clear();
    const t = timeMs / 1000;
    g.fillStyle(HAZARD_FX.fireGlow, HAZARD_FX.fireZoneGlowAlpha);
    g.fillEllipse(zone.x, zone.y + 4, zone.radius * 2, zone.radius * 0.5);
    const flameXs = getFireZoneFlameXs(
      zone.x,
      zone.radius,
      WEAPON_MECHANICS.fireZoneFlameCount,
    );
    for (let i = 0; i < flameXs.length; i += 1) {
      const fx = flameXs[i];
      const surfaceY = this.terrain.surfaceYAt(fx);
      if (surfaceY >= GAME.height) continue;
      const flicker =
        0.62 + 0.38 * Math.abs(Math.sin(t * HAZARD_FX.fireZoneFlameSpeed + i * 1.7));
      const height = HAZARD_FX.fireZoneFlameHeight * flicker + 6;
      const width = 9 + (i % 2) * 3;
      const sway = Math.sin(t * 5 + i) * 3;
      g.fillStyle(HAZARD_FX.fireRed, 0.85);
      g.fillTriangle(fx - width, surfaceY + 2, fx + width, surfaceY + 2, fx + sway, surfaceY - height);
      g.fillStyle(HAZARD_FX.fireOrange, 0.9);
      g.fillTriangle(
        fx - width * 0.65,
        surfaceY + 2,
        fx + width * 0.65,
        surfaceY + 2,
        fx + sway * 0.7,
        surfaceY - height * 0.72,
      );
      g.fillStyle(HAZARD_FX.fireYellow, 0.95);
      g.fillTriangle(
        fx - width * 0.32,
        surfaceY + 1,
        fx + width * 0.32,
        surfaceY + 1,
        fx,
        surfaceY - height * 0.42,
      );
    }
  }

  /** Конец хода: горящие зоны наносят урон танкам в радиусе и теряют один ход срока. */
  private tickFireZones(endedTurnNumber: number): void {
    if (this.fireZones.length === 0) return;
    const snapshot = [...this.fireZones];
    for (const zone of snapshot) {
      const result = tickFireZone(zone, endedTurnNumber);
      if (!result.ticks) continue;
      const damage = computeFireZoneDamage(zone.weapon);
      if (damage > 0) {
        const profile: ExplosionProfile = {
          damage,
          blastRadius: zone.radius,
          splashMaxDamage: damage,
          splashMinDamage: damage,
          craterRadius: 0,
          knockbackForce: 0,
        };
        this.applyDamage(
          profile,
          zone.x,
          zone.y,
          zone.owner,
          false,
          this.getTankCenters(),
          zone.weapon.id,
          false,
        );
      }
      analytics.track('fire_zone_tick', {
        weapon_id: zone.weapon.id,
        x: Math.round(zone.x),
        turns_left: result.nextTurns,
      });
      if (result.nextTurns <= 0) {
        this.removeFireZone(zone);
      } else {
        zone.turnsRemaining = result.nextTurns;
      }
    }
    this.updateHud();
  }

  private removeFireZone(zone: FireZoneView): void {
    zone.graphics.destroy();
    const index = this.fireZones.indexOf(zone);
    if (index >= 0) this.fireZones.splice(index, 1);
  }

  /** Снаряд-мина приземлился: превращаем его в видимую мину на поверхности. */
  private settleMine(projectile: Projectile, x: number): void {
    const { owner, weapon } = projectile;
    this.removeProjectile(projectile);
    const mineX = Phaser.Math.Clamp(x, MOVEMENT.minX, MOVEMENT.maxX);
    const mineY = this.terrain.surfaceYAt(mineX) - WEAPON_MECHANICS.mineVisualOffsetY;
    const effective = this.getEffectiveBlastProfile(weapon, owner, weapon.id);
    const triggerRadius = computeMineTriggerRadius(effective.blastRadius);

    const root = this.add.container(mineX, mineY).setDepth(DEPTH.CRATES);
    const icon = SpriteFactory.createWeaponIcon(
      this,
      weapon.id,
      WEAPON_MECHANICS.mineVisualSize,
    );
    root.add(icon);
    const glow = this.add.graphics();
    root.add(glow);

    const mine: MineView = {
      x: mineX,
      y: mineY,
      owner,
      weapon,
      triggerRadius,
      turnsLeft: WEAPON_MECHANICS.mineLifetimeTurns,
      armedAtMs: this.time.now + WEAPON_MECHANICS.mineArmedDelayMs,
      root,
      glow,
      alive: true,
      pending: false,
    };
    this.mines.push(mine);
    this.drawMineGlow(mine, this.time.now);
    analytics.track('mine_placed', {
      weapon_id: weapon.id,
      owner,
      x: Math.round(mineX),
      triggerRadius,
    });
    this.updateHud();
    this.tryFinishAttack(() => tr('МИНА УСТАНОВЛЕНА!', 'MINE PLACED!'));
  }

  private updateMineVisuals(timeMs: number): void {
    for (const mine of this.mines) {
      if (mine.alive) this.drawMineGlow(mine, timeMs);
    }
  }

  private drawMineGlow(mine: MineView, timeMs: number): void {
    const g = mine.glow;
    g.clear();
    const pulse = 0.5 + 0.5 * Math.sin(timeMs * 0.008 + mine.x * 0.05);
    const color =
      mine.weapon.id === 'frost_mine' ? HAZARD_FX.frostMineGlow : HAZARD_FX.mineGlow;
    g.lineStyle(2, color, 0.35 + 0.35 * pulse);
    g.strokeCircle(0, 0, 12 + pulse * 5);
    g.fillStyle(color, 0.55 + 0.35 * pulse);
    g.fillCircle(0, -12, 2.5);
  }

  /**
   * Мина срабатывает при приближении танка противника (в ход врага или при
   * разрешении атаки игрока). В ход игрока и в его отступление не проверяем.
   */
  private checkMineTriggers(timeMs: number): void {
    if (this.mines.length === 0) return;
    const activePhase =
      this.turn.state === TURN_STATE.PLAYER_CONTROL ||
      this.turn.state === TURN_STATE.RETREAT;
    const canTrigger =
      this.turn.state === TURN_STATE.PROJECTILE_SIM ||
      (activePhase && (this.isPvp || this.turn.activeSide === 'enemy'));
    if (!canTrigger) return;

    const snapshot = [...this.mines];
    for (const mine of snapshot) {
      if (!mine.alive || mine.pending || timeMs < mine.armedAtMs) continue;
      const targetSide: TurnSide = mine.owner === 'player' ? 'enemy' : 'player';
      if (
        this.isPvp &&
        activePhase &&
        targetSide !== this.turn.activeSide
      ) {
        // В PvP мина срабатывает в ход той стороны, по чьему танку она поставлена.
        continue;
      }
      if (this.getTankHp(targetSide) <= 0) continue;
      const center = this.getTankCenter(targetSide);
      if (isMineTriggered(mine.x, mine.y, mine.triggerRadius, center.x, center.y)) {
        this.detonateMine(mine, false);
      }
    }
  }

  /** Взрыв рядом с миной подрывает её цепочкой (как бочки) с задержкой между звеньями. */
  private triggerMineChain(
    x: number,
    y: number,
    blastRadius: number,
    owner: TurnSide,
    baseDelayMs: number = 0,
  ): void {
    if (this.mines.length === 0) return;
    const snapshot = [...this.mines];
    let link = 0;
    for (const mine of snapshot) {
      if (!mine.alive || mine.pending) continue;
      const distance = Phaser.Math.Distance.Between(x, y, mine.x, mine.y);
      if (distance <= blastRadius + HAZARD_FX.mineChainPadding) {
        this.scheduleChainDetonation(
          { kind: 'mine', mine },
          owner,
          baseDelayMs + link * CHAIN_REACTION.delayMs,
        );
        link += 1;
      }
    }
    this.processDueChainDetonations();
  }

  private detonateMine(mine: MineView, chained: boolean): void {
    if (!mine.alive) return;
    mine.alive = false;
    mine.pending = false;
    mine.root.destroy();
    const index = this.mines.indexOf(mine);
    if (index >= 0) this.mines.splice(index, 1);

    analytics.track('mine_triggered', {
      weapon_id: mine.weapon.id,
      owner: mine.owner,
      chained,
    });
    // Соседние мины/бочки/ящики от взрыва мины детонируют через паузу цепочки.
    // Стихия мины берётся из mine.weapon.id (frost_mine → cryo, heavy_mine → standard)
    // в resolveBlast → classifyExplosionElement.
    this.resolveWeaponImpact(
      mine.owner,
      mine.weapon,
      mine.x,
      mine.y,
      false,
      CHAIN_REACTION.delayMs,
    );
    if (
      this.turn.state === TURN_STATE.RETREAT &&
      (this.playerHp <= 0 || this.enemyHp <= 0)
    ) {
      this.retreatInterrupted = true;
    }
    this.updateHud();
  }

  /** Конец хода: мины теряют один ход срока, последний ход — детонация. */
  private tickMinesAtTurnEnd(): void {
    if (this.mines.length === 0) return;
    const snapshot = [...this.mines];
    for (const mine of snapshot) {
      if (!mine.alive) continue;
      mine.turnsLeft -= 1;
      if (mine.turnsLeft <= 0) {
        this.detonateMine(mine, false);
      }
    }
  }

  /**
   * Конец хода стороны: заморозка тратится один ход. Если её наложили в этот же
   * ход стороны (например, мина сработала при движении врага), она доживает
   * до следующего хода стороны.
   */
  private tickFrozenTurns(side: TurnSide, endedTurnNumber: number): void {
    if (this.frozenTurns[side] <= 0) return;
    if (this.frozenAppliedTurn[side] === endedTurnNumber) return;
    this.frozenTurns[side] = tickFreezeTurns(this.frozenTurns[side]);
    this.refreshFrozenVisual(side);
  }

  /** Землетрясение: дополнительные обвалы грунта по обе стороны от эпицентра. */
  private applyEarthquakeCollapse(x: number, blastRadius: number): void {
    const points = computeQuakeCollapse(x, blastRadius);
    for (const point of points) {
      const surfaceY = this.terrain.surfaceYAt(point.x);
      if (surfaceY >= GAME.height) continue;
      const craterY = surfaceY + Math.min(point.radius * 0.35, 20);
      // Обвалы землетрясения — обычный грунт (standard): тёмный обгар биома + трещины.
      this.applyCrater(point.x, craterY, point.radius, 'standard');
      this.vfx.explosion(point.x, craterY, Math.max(24, point.radius * 0.7));
    }
    if (points.length > 0) {
      analytics.track('quake_collapse', { x: Math.round(x), points: points.length });
    }
  }

  /** Маркеры вертикального удара текущей атаки (пока бомбы летят). */
  private drawStrikeMarkers(): void {
    if (!this.strikeGraphics) return;
    const g = this.strikeGraphics;
    g.clear();
    if (this.strikeTargets.length === 0) {
      this.hideStrikeBadges();
      return;
    }
    const viewport = this.viewport;
    const view = this.getCameraViewRect();
    if (!viewport || !view) return;
    const entries: StrikeRenderEntry[] = this.strikeTargets.map((target, index) => ({
      x: target.x,
      impactY: target.impactY,
      kind: target.kind,
      blastRadius: target.blastRadius,
      label: index + 1,
      active: false,
    }));
    this.renderStrikeEntries(g, view, viewport, entries, true);
  }

  private clearStrikeMarkers(): void {
    this.strikeTargets = [];
    if (this.strikeGraphics) {
      this.strikeGraphics.clear();
    }
    this.hideStrikeBadges();
  }

  /** Live-событие мета-боя (миссии/тосты); только при активной кампанийной сессии. */
  private emitBattleProgressEvent(event: BattleProgressEvent): void {
    if (!this.meta || this.isPvp) return;
    getBattleRuntime()?.emitBattleProgress(event);
  }

  /** Авто-ремонт (Ремкомплект, кампания): один раз за бой при HP ниже 30% максимума. */
  private tryAutoRepair(): void {
    if (this.isPvp || !this.meta || this.metaStats.autoRepairUsed) return;
    const modifiers = this.getActiveModifiers();
    const percent = modifiers?.autoRepairPercent ?? 0;
    if (!(percent > 0)) return;
    const result = computeAutoRepair(this.playerHp, this.playerMaxHp, percent);
    if (!result.triggered || result.healed <= 0) return;
    this.metaStats.autoRepairUsed = true;
    this.setTankHp('player', result.hp);
    const center = this.getTankCenter('player');
    this.vfx.repairBurst(center.x, center.y);
    const healedText = formatBattleNumber(result.healed);
    this.spawnPickupText(
      center.x,
      center.y - META_FX.repairOffsetY,
      tr(`+${healedText} РЕМОНТ`, `+${healedText} REPAIR`),
      META_FX.repairColor,
    );
    this.updateHud();
  }

  /** Множитель ветра с учётом playerWindFactor (только для снарядов игрока в кампании). */
  private getWindAccelerationForOwner(
    owner: TurnSide,
    wind: number,
    affectedByWind: boolean,
  ): number {
    const acceleration = windAcceleration(wind, affectedByWind);
    if (this.isPvp) return acceleration;
    const modifiers = this.getActiveModifiers();
    if (!modifiers || owner !== 'player') return acceleration;
    return scaleWindForOwner(
      acceleration,
      owner,
      safeMultiplier(modifiers.playerWindFactor),
    );
  }

  /** Мета-id оружия для shot_fired/миссий по боевому конфигу из ростера. */
  private getMetaShotWeaponId(weapon: WeaponConfig): string {
    const entry = this.getPlayerWeaponEntry(weapon.id);
    if (entry) {
      return entry.id;
    }
    if (this.meta && weapon.id === this.meta.battleWeaponId) {
      return this.meta.request.weaponId;
    }
    return weapon.id;
  }

  /** Источник урона текущего выстрела игрока для damage_dealt. */
  private getCurrentMetaDamageSource(): DamageSourceKind {
    return classifyDamageSource(this.metaShotWeapon, this.metaShotRicocheted);
  }

  /**
   * Вход в Sudden Death (после хода suddenDeathTurn в мета-бою):
   * один раз за бой фиксирует флаг и выдаёт щит suddenDeathShieldHp.
   * Подъём кислоты пока не реализован в сцене — момент входа определяется по ходам.
   */
  private updateSuddenDeathState(): void {
    if (this.isPvp || !this.meta || this.metaStats.suddenDeathStarted) return;
    if (!shouldActivateSuddenDeath(this.turn.turnNumber, this.level.suddenDeathTurn)) {
      return;
    }
    this.metaStats.suddenDeathStarted = true;
    const rawShield = this.getActiveModifiers()?.suddenDeathShieldHp ?? 0;
    const shieldHp = Number.isFinite(rawShield) ? Math.max(0, Math.round(rawShield)) : 0;
    if (shieldHp <= 0) return;
    this.metaPlayerShield = shieldHp;
    const center = this.getTankCenter('player');
    const shieldText = formatBattleNumber(shieldHp);
    this.spawnPickupText(
      center.x,
      center.y - META_FX.shieldOffsetY,
      tr(`+${shieldText} ЩИТ`, `+${shieldText} SHIELD`),
      META_FX.shieldColor,
    );
    this.updateUtilityHud();
    this.updateHud();
  }

  /** Запускает читаемую цепочку хода ИИ: пауза размышления → оружие → движение → ... */
  private startBotTurn(): void {
    if (this.isPvp) return;
    this.cancelBotTurn();
    this.botFiredThisTurn = false;
    this.botPlayerHpBeforeShot = this.playerHp;
    this.botTurn = {
      stage: 'think',
      elapsedMs: 0,
      moveTargetX: null,
      moveRemaining: 0,
      aimFromAngle: this.enemyAngle,
      aimToAngle: this.enemyAngle,
      powerFrom: 0,
      powerTo: this.enemyPower,
    };
    const enemyFrozen = this.frozenTurns.enemy > 0;
    this.setStatus(() =>
      enemyFrozen
        ? tr('ПРОТИВНИК ЗАМОРОЖЕН…', 'ENEMY FROZEN…')
        : tr('ПРОТИВНИК ДУМАЕТ…', 'ENEMY IS THINKING…'),
    );
  }

  /** Отменяет цепочку ИИ и уничтожает её визуальные объекты (бейдж, шкалу силы). */
  private cancelBotTurn(): void {
    this.botTurn = null;
    this.destroyBotObjects();
  }

  private destroyBotObjects(): void {
    if (this.botBadge) {
      this.botBadge.destroy(true);
      this.botBadge = null;
    }
    this.botBadgeLabel = null;
    this.botBadgeWeapon = null;
    if (this.botPowerBar) {
      this.botPowerBar.destroy(true);
      this.botPowerBar = null;
    }
    this.botPowerFill = null;
    this.botPowerText = null;
    this.botPowerValue = 0;
  }

  /** Один кадр цепочки ИИ; планирование выстрела выполняется один раз за ход. */
  private updateBotTurn(dt: number): void {
    if (this.isPvp) return;
    const bot = this.botTurn;
    if (!bot) return;
    if (
      this.turn.state !== TURN_STATE.PLAYER_CONTROL ||
      this.turn.activeSide !== 'enemy'
    ) {
      this.cancelBotTurn();
      return;
    }
    if (this.playerHp <= 0 || this.enemyHp <= 0) {
      // Страховка: бой завершился до выстрела ИИ (например, падение при приземлении).
      this.cancelBotTurn();
      this.turn.beginProjectile();
      this.turn.beginRetreat();
      this.finishTurn();
      return;
    }

    bot.elapsedMs += dt * 1000;

    switch (bot.stage) {
      case 'think':
        // Пауза ≥ AI.thinkMs; если враг в воздухе — ждём приземления.
        if (bot.elapsedMs >= AI.thinkMs && !this.enemyTank.airborne) {
          this.planBotTurn(bot);
        }
        break;
      case 'weapon':
        if (bot.elapsedMs >= AI.weaponShowMs) {
          if (bot.moveTargetX !== null) {
            bot.stage = 'move';
            bot.elapsedMs = 0;
            this.setStatus(() => tr('ПРОТИВНИК ПЕРЕДВИГАЕТСЯ…', 'ENEMY IS MOVING…'));
          } else {
            this.beginBotAim(bot);
          }
        }
        break;
      case 'move':
        this.updateBotMove(bot, dt);
        break;
      case 'aim':
        this.updateBotAim(bot);
        break;
      case 'power':
        this.updateBotPower(bot);
        break;
    }
  }

  /** Конец паузы размышления: выбор оружия и план движения (один раз за ход). */
  private planBotTurn(bot: BotTurnState): void {
    const ownTurn = getOwnTurnNumber(this.turn.turnNumber);
    const weapon =
      chooseBotWeapon(this.effectiveBotProfile, WEAPONS, this.enemyAmmo, ownTurn) ??
      this.loadWeapon();
    this.enemyWeapon = weapon;

    const crateTargets = this.crates
      .filter((crate) => crate.alive)
      .map((crate) => ({
        x: crate.x,
        y: crate.y,
        alive: crate.alive,
        landed: crate.landed,
      }));
    const move = planBotMove({
      profile: this.effectiveBotProfile,
      botX: this.enemyTank.x,
      botY: this.enemyTank.root.y,
      playerX: this.playerTank.x,
      playerY: this.playerTank.root.y,
      crates: crateTargets,
      surfaceYAt: (x) => this.terrain.surfaceYAt(x),
      airborne: this.enemyTank.airborne,
      // Заморозка: враг на этот ход получает только половину топлива/дальности хода.
      maxDistance:
        AI_BEHAVIOR.defaultMoveDistance * getFreezeFuelMultiplier(this.frozenTurns.enemy),
    });
    bot.moveTargetX = move.distance > AI.moveEpsilon ? move.targetX : null;
    bot.moveRemaining = move.distance;
    bot.stage = 'weapon';
    bot.elapsedMs = 0;

    this.showBotWeaponBadge(weapon);
    this.setStatus(() => `${tr('ПРОТИВНИК', 'ENEMY')}: ${weapon.name.toUpperCase()}`);
  }

  /** Завершает движение бота: доводит до цели в пределах поля (без телепорта) и начинает прицел. */
  private finishBotMove(bot: BotTurnState, targetX: number | null): void {
    if (targetX !== null) {
      const currentX = this.enemyTank.x;
      const snappedX = this.stepTankX(currentX, targetX - currentX);
      if (Math.abs(snappedX - targetX) <= 1e-9) {
        this.setEnemyTankX(targetX);
      }
    }
    bot.moveRemaining = 0;
    this.beginBotAim(bot);
  }

  /** Плавное перемещение врага к огневой точке по рельефу (не дальше плана и топлива). */
  private updateBotMove(bot: BotTurnState, dt: number): void {
    if (this.enemyTank.airborne) return;
    const targetX = bot.moveTargetX;
    if (targetX === null) {
      this.finishBotMove(bot, null);
      return;
    }
    const prevX = this.enemyTank.x;
    const remaining = targetX - prevX;
    const distanceLeft = Math.abs(remaining);
    const step = Math.min(distanceLeft, MOVEMENT.speed * dt);
    const nextX = this.stepTankX(prevX, Math.sign(remaining) * step);
    const moved = Math.abs(nextX - prevX);
    if (moved <= 1e-9) {
      // Шаг не дал прогресса (например, бот вне поля, а цель ещё дальше наружу):
      // завершаем движение без телепорта и переходим к прицеливанию.
      this.finishBotMove(bot, null);
      return;
    }

    this.setEnemyTankX(nextX);
    bot.moveRemaining = Math.abs(targetX - nextX);
    this.updateBotOverlayPosition();

    if (bot.moveRemaining <= AI.moveEpsilon || nextX === targetX) {
      this.finishBotMove(bot, targetX);
    }
  }

  /** Ставит танк врага на X; Y и наклон плавно ведёт updateTankVisuals. */
  private setEnemyTankX(x: number): void {
    this.setTankX('enemy', x);
  }

  /** План выстрела (один раз, после движения) + ошибка прицела и пристрелка. */
  private beginBotAim(bot: BotTurnState): void {
    const missStreak = getEffectiveMissStreak(this.botAim, this.enemyTank.x);
    const target = this.getTankCenter('player');
    const barrels = this.barrels
      .filter((barrel) => barrel.alive)
      .map((barrel) => ({
        x: barrel.x,
        y: barrel.y,
        radius: barrel.radius,
        alive: barrel.alive,
      }));
    const crates = this.crates
      .filter((crate) => crate.alive)
      .map((crate) => ({
        x: crate.x,
        y: crate.y,
        radius: crate.radius,
        alive: crate.alive,
      }));
    const shot = planBotShot({
      weapon: this.enemyWeapon,
      profile: this.effectiveBotProfile,
      side: 'enemy',
      botX: this.enemyTank.x,
      botY: this.terrain.surfaceYAt(this.enemyTank.x),
      targetX: target.x,
      targetY: target.y,
      barrels,
      crates,
      terrain: this.terrain,
      wind: this.wind,
      gravity: PROJECTILE.gravity,
      hullTiltRad: this.getSlopeRotation(this.enemyTank.x),
      missStreak,
    });

    bot.aimFromAngle = this.enemyAngle;
    bot.aimToAngle = shot.angle;
    bot.powerFrom = 0;
    bot.powerTo = shot.power;
    bot.elapsedMs = 0;
    bot.stage = 'aim';
    this.setStatus(() => tr('ПРОТИВНИК ЦЕЛИТСЯ…', 'ENEMY IS AIMING…'));

    if (missStreak > 0 && shot.errorScale < 1) {
      analytics.track('bot_aim_corrected', {
        level_id: this.level.id,
        miss_streak: missStreak,
        error_scale: shot.errorScale,
      });
    }
  }

  /** Плавный поворот ствола к целевому углу за AI.aimTurnMs. */
  private updateBotAim(bot: BotTurnState): void {
    const duration = Math.max(1, AI.aimTurnMs);
    const t = Phaser.Math.Clamp(bot.elapsedMs / duration, 0, 1);
    this.enemyAngle = clampElevation(
      bot.aimFromAngle + (bot.aimToAngle - bot.aimFromAngle) * t,
      this.getSideAimLimits('enemy'),
    );
    // У бота цель уже анимирована по t: display синхронизируем с ней (без лишнего лага).
    this.syncSideDisplayElevation('enemy');
    this.updateBotOverlayPosition();
    this.drawEnemyLaserIfActive();
    if (t >= 1) {
      this.enemyAngle = clampElevation(bot.aimToAngle, this.getSideAimLimits('enemy'));
      this.syncSideDisplayElevation('enemy');
      this.beginBotPower(bot);
    }
  }

  /** Визуальный набор силы: шкала над врагом от 0 до целевой силы за AI.powerChargeMs. */
  private beginBotPower(bot: BotTurnState): void {
    bot.stage = 'power';
    bot.elapsedMs = 0;
    bot.powerFrom = 0;
    this.createBotPowerBar();
    this.updateBotPowerBar(0);
    this.updateBotOverlayPosition();
    this.setStatus(() => tr('ПРОТИВНИК НАБИРАЕТ СИЛУ…', 'ENEMY IS CHARGING…'));
  }

  private updateBotPower(bot: BotTurnState): void {
    const duration = Math.max(1, AI.powerChargeMs);
    const t = Phaser.Math.Clamp(bot.elapsedMs / duration, 0, 1);
    const power = bot.powerFrom + (bot.powerTo - bot.powerFrom) * t;
    this.updateBotPowerBar(power);
    this.updateBotOverlayPosition();
    this.drawEnemyLaserIfActive();
    if (t >= 1) {
      this.enemyAngle = clampElevation(bot.aimToAngle, this.getSideAimLimits('enemy'));
      this.enemyPower = bot.powerTo;
      this.syncSideDisplayElevation('enemy');
      this.botTurn = null;
      this.destroyBotObjects();
      this.trajectoryGraphics.clear();
      this.launchShot('enemy');
    }
  }

  /** Лазерный прицел врага (утилита laser_sight) во время прицеливания и набора силы. */
  private drawEnemyLaserIfActive(): void {
    this.trajectoryGraphics.clear();
    if (!isUtilityActive(this.enemyUtilities, 'laser_sight', this.turn.turnNumber)) return;
    this.drawLaserSight(
      this.trajectoryGraphics,
      'enemy',
      this.enemyWeapon,
      this.getSideDisplayElevation('enemy'),
    );
  }

  /** Процедурный бейдж выбранного оружия над вражеским танком (до выстрела). */
  private showBotWeaponBadge(weapon: WeaponConfig): void {
    this.destroyBotObjects();
    const container = this.add
      .container(this.enemyTank.root.x, this.enemyTank.root.y - BOT_FX.badgeOffsetY)
      .setDepth(DEPTH.OVERLAY_FX);
    const background = this.add
      .rectangle(0, 0, BOT_FX.badgeWidth, BOT_FX.badgeHeight, COLORS.botBadge)
      .setStrokeStyle(2, COLORS.ink);
    const accentColor =
      weapon.category === 'hitscan'
        ? COLORS.tracer
        : weapon.category === 'ricochet_timer'
          ? COLORS.grenadeProjectile
          : COLORS.fireButton;
    const accent = this.add.circle(
      -BOT_FX.badgeWidth / 2 + BOT_FX.badgeAccentOffsetX,
      0,
      BOT_FX.badgeAccentRadius,
      accentColor,
    );
    const label = this.add
      .text(8, 0, weapon.name, textStyle(BOT_FX.badgeTextSize, UI.textLight))
      .setOrigin(0.5)
      .setResolution(this.desiredWorldTextResolution());
    container.add([background, accent, label]);
    this.botBadge = container;
    this.botBadgeLabel = label;
    this.botBadgeWeapon = weapon;
  }

  /** Шкала силы над врагом: подпись «СИЛА N» и заполняющаяся полоса. */
  private createBotPowerBar(): void {
    if (this.botPowerBar) {
      this.botPowerBar.destroy(true);
      this.botPowerBar = null;
    }
    const container = this.add
      .container(this.enemyTank.root.x, this.enemyTank.root.y - BOT_FX.powerOffsetY)
      .setDepth(DEPTH.OVERLAY_FX);
    const background = this.add
      .rectangle(0, 0, BOT_FX.powerWidth, BOT_FX.powerHeight, COLORS.botPowerBack, 0.92)
      .setStrokeStyle(2, COLORS.ink);
    const barBack = this.add
      .rectangle(
        -BOT_FX.powerBarWidth / 2,
        BOT_FX.powerBarOffsetY,
        BOT_FX.powerBarWidth,
        BOT_FX.powerBarHeight,
        COLORS.hpBack,
      )
      .setOrigin(0, 0.5);
    const fill = this.add
      .rectangle(
        -BOT_FX.powerBarWidth / 2,
        BOT_FX.powerBarOffsetY,
        BOT_FX.powerBarWidth,
        BOT_FX.powerBarHeight,
        COLORS.botPower,
      )
      .setOrigin(0, 0.5);
    fill.scaleX = 0;
    const label = this.add
      .text(
        0,
        BOT_FX.powerTextOffsetY,
        `${tr('СИЛА', 'POWER')} 0`,
        textStyle(BOT_FX.powerTextSize, UI.textLight),
      )
      .setOrigin(0.5)
      .setResolution(this.desiredWorldTextResolution());
    container.add([background, barBack, fill, label]);
    this.botPowerBar = container;
    this.botPowerFill = fill;
    this.botPowerText = label;
    this.botPowerValue = 0;
  }

  private updateBotPowerBar(power: number): void {
    this.botPowerValue = power;
    const ratio = AI.maxPower > 0 ? Phaser.Math.Clamp(power / AI.maxPower, 0, 1) : 0;
    if (this.botPowerFill) {
      this.botPowerFill.scaleX = ratio;
    }
    if (this.botPowerText) {
      this.botPowerText.setText(`${tr('СИЛА', 'POWER')} ${Math.round(power)}`);
    }
  }

  private updateBotOverlayPosition(): void {
    const rootX = this.enemyTank.root.x;
    const rootY = this.enemyTank.root.y;
    if (this.botBadge) {
      this.botBadge.setPosition(rootX, rootY - BOT_FX.badgeOffsetY);
    }
    if (this.botPowerBar) {
      this.botPowerBar.setPosition(rootX, rootY - BOT_FX.powerOffsetY);
    }
  }

  /** Проверяет, что отложенный таймер всё ещё относится к текущему бою/ходу. */
  private isSameTurn(
    turn: TurnStateMachine,
    state: TurnState,
    side: TurnSide,
    turnNumber: number,
  ): boolean {
    return (
      this.turn === turn &&
      turn.state === state &&
      turn.activeSide === side &&
      turn.turnNumber === turnNumber
    );
  }

  /** Начало хода активной стороны: TURN_START (ветер + топливо) → PLAYER_CONTROL. */
  private beginTurn(): void {
    const side = this.turn.activeSide;
    const activeX = this.getTank(side).x;
    // Новый ход/сторона: прежние выбранные точки удара и снимок в полёте не переносятся.
    this.resetStrikeSelection();
    this.clearStrikeMarkers();
    // Умная камера: плавный переезд к активному танку с кадрированием обоих (600 мс).
    this.cameraController?.resume();
    this.cameraController?.onTurnStart(this.getCameraFocusX());
    if (this.hasMechanic('wind')) {
      this.wind =
        this.pvpConfig?.modifiers.stormWind === true
          ? pickStormWind(this.previousWind)
          : generateWind(this.previousWind, activeX, WORLD_WIDTH);
      this.previousWind = this.wind;
    } else {
      // На уровнях без флага wind ветер всегда 0 (generateWind не вызывается).
      this.wind = 0;
      this.previousWind = null;
    }
    this.windAnimMs = 0;
    this.updateWindHud();
    this.updateSuddenDeathState();

    analytics.track('turn_start', {
      side,
      turn: this.turn.turnNumber,
      wind: this.wind,
      level_id: this.getAnalyticsLevelId(),
      phase: this.aiPhase,
    });
    this.spawnCrateIfDue();
    this.turn.completeTurnStart();
    this.clearGhostAim();
    this.resetVirtualSticks();
    this.closeWeaponSelector();
    this.updateUtilityHud();

    if (this.isPvp) {
      // Быстрая кислота: подъём кромки с 3-го хода и проверка стоящих в жидкости танков.
      this.updatePvpSuddenDeathAtTurnStart();
      if (this.playerHp <= 0 || this.enemyHp <= 0) {
        this.turn.beginProjectile();
        this.turn.beginRetreat();
        this.finishTurn();
        return;
      }
      this.updatePvpSeriesHud();
      this.showPvpTurnBanner(side);
    }

    if (this.isHumanSide(side)) {
      const frozen = this.frozenTurns[side] > 0;
      this.setSideFuel(
        side,
        Math.max(
          1,
          Math.round(
            this.getSideMaxFuel(side) * getFreezeFuelMultiplier(this.frozenTurns[side]),
          ),
        ),
      );
      this.updateFuelHud();
      this.ensurePlayerWeaponAvailable();
      this.updateWeaponHud();
      this.setStatus(() => {
        if (this.isPvp) {
          const base = tr(
            `ХОД ИГРОКА ${side === 'player' ? 1 : 2}`,
            `PLAYER ${side === 'player' ? 1 : 2} TURN`,
          );
          return frozen
            ? `${base} · ${tr('ЗАМОРОЗКА (−50% ТОПЛИВА)', 'FROZEN (−50% FUEL)')}`
            : base;
        }
        return frozen
          ? tr('ВАШ ХОД · ЗАМОРОЗКА (−50% ТОПЛИВА)', 'YOUR TURN · FROZEN (−50% FUEL)')
          : tr('ВАШ ХОД', 'YOUR TURN');
      });
      this.setFireEnabled(true);
      this.updateAimText();
      // Таймер хода: 0 в PvP — без таймера; 20/30 с и кампанийные 30 с тикают в PLAYER_CONTROL.
      const timerSec = this.isPvp
        ? (this.pvpConfig?.turnTimerSec ?? 0)
        : TURN.turnTimeSec;
      this.turnTimeLeftMs = Math.max(0, timerSec * 1000);
      this.turnTimerUiAccum = 0;
      this.turnTimerFired = false;
      this.updateTurnTimerHud();
      if (this.tutorialState) {
        // Туториал: подсветка/подсказка актуального шага (aim или fire).
        this.refreshTutorialOverlay();
      }
      audio.playSfx('turn');
      return;
    }

    this.turnTimeLeftMs = 0;
    this.turnTimerUiAccum = 0;
    this.turnTimerFired = false;
    this.updateTurnTimerHud();
    this.setFireEnabled(false);
    if (this.tutorialState) {
      // Туториал: враг не отвечает ходом — страхово пропускаем его ход.
      this.turn.beginProjectile();
      this.turn.beginRetreat();
      this.finishTurn();
      return;
    }
    this.startBotTurn();
  }

  /** Завершение паузы RETREAT: TURN_END → BATTLE_END или следующий TURN_START. */
  private finishTurn(): void {
    if (!this.turn.canTransition(TURN_STATE.TURN_END)) return;
    // Ход завершён: незрелые звенья старой цепочки не должны взрываться в новом ходу.
    this.clearPendingChains();
    const endedTurnNumber = this.turn.turnNumber;
    const endedSide = this.turn.activeSide;
    this.retreatInterrupted = false;
    this.cancelBotTurn();
    this.turn.finishRetreat();

    if (!this.isPvp && this.meta && endedSide === 'player') {
      if (this.metaShotFiredThisTurn && !this.metaShotDealtDamage) {
        this.emitBattleProgressEvent({ type: 'shot_missed' });
      }
      this.metaShotFiredThisTurn = false;
      this.metaShotIsFirst = false;
      this.metaShotCritical = false;
      this.metaShotWeapon = null;
    }

    // Пристрелка ИИ: попадание/промах определяем по HP игрока до выстрела врага.
    if (!this.isPvp && endedSide === 'enemy' && this.botFiredThisTurn) {
      const hit = this.playerHp < this.botPlayerHpBeforeShot;
      this.botAim = updateAimCorrection(this.botAim, this.enemyTank.x, hit);
      this.botFiredThisTurn = false;
    }

    // Уникальные эффекты в конце хода: огонь жжёт и гаснет, мины тикают, лёд тает.
    this.tickFireZones(endedTurnNumber);
    this.tickMinesAtTurnEnd();
    this.tickFrozenTurns(endedSide, endedTurnNumber);

    const battleOver = this.playerHp <= 0 || this.enemyHp <= 0;
    // В PvP при взаимном уничтожении раунд забирает сторона, которая стреляла/активна.
    const playerWon = this.isPvp
      ? this.playerHp <= 0 && this.enemyHp <= 0
        ? endedSide === 'player'
        : this.enemyHp <= 0
      : this.enemyHp <= 0;
    this.turn.finishTurn(battleOver);
    // Утилиты обеих сторон истекают в конце хода с номером expiresAfterTurn (до смены хода).
    this.playerUtilities = expireUtilities(this.playerUtilities, endedTurnNumber);
    this.enemyUtilities = expireUtilities(this.enemyUtilities, endedTurnNumber);
    this.updateUtilityHud();

    if (this.turn.state === TURN_STATE.BATTLE_END) {
      this.endBattle(playerWon);
      return;
    }

    this.beginTurn();
  }

  private endBattle(playerWon: boolean): void {
    if (this.turn.state !== TURN_STATE.BATTLE_END || this.battleEnded || this.resultLayer.visible) {
      return;
    }
    this.battleEnded = true;
    this.clearPendingChains();
    this.cameraController?.pause();
    this.resetCameraGestures();

    this.cancelBotTurn();
    this.clearGhostAim();
    this.resetStrikeSelection();
    this.clearStrikeMarkers();
    this.closeWeaponSelector();
    this.updateWeaponHud();
    this.updateTurnTimerHud();
    this.setFireEnabled(false);
    this.resetMoveHeld();
    if (this.isPvp) {
      this.clearPendingPvPMimics(true);
      this.hidePvpBanner();
      this.setStatus(() => tr('Бой окончен', 'Battle over'));

      const winner: TurnSide = playerWon ? 'player' : 'enemy';
      this.pvpWinner = winner;
      if (winner === 'player') {
        this.pvpSeriesScore.p1 += 1;
      } else {
        this.pvpSeriesScore.p2 += 1;
      }
      this.updatePvpSeriesHud();
      const config = this.getPvpConfigWithScore();
      const seriesComplete = config
        ? isPvpSeriesComplete(config.bestOf, this.pvpSeriesScore)
        : true;
      const pvpInfo: PvpEndInfo = {
        winner,
        score: { ...this.pvpSeriesScore },
        seriesComplete,
      };
      analytics.track('battle_end', {
        result: playerWon ? 'win' : 'lose',
        level_id: 'local_pvp',
        p1: this.pvpSeriesScore.p1,
        p2: this.pvpSeriesScore.p2,
        best_of: config?.bestOf ?? 1,
        series_complete: seriesComplete,
      });

      const revealDelayMs = this.getBattleEndRevealDelayMs();
      if (revealDelayMs > 0) {
        this.pendingBattleEnd = { metaPayload: null, pvp: pvpInfo };
        this.battleEndRevealRemainingMs = revealDelayMs;
        return;
      }
      this.revealBattleResult(null, pvpInfo);
      return;
    }
    this.setStatus(() => tr('Бой окончен', 'Battle over'));

    const isLastLevel = this.campaign.levelIndex >= LEVELS.length - 1;
    if (playerWon) {
      // Победа в уровне засчитывается один раз (guard battleEnded выше).
      this.campaign.wins += 1;
    }

    const analyticsLevelId = this.getAnalyticsLevelId();
    const tutorial = this.tutorialState !== null;
    analytics.track(playerWon ? 'level_win' : 'level_fail', {
      level_id: analyticsLevelId,
      phase: this.aiPhase,
      tutorial,
    });
    analytics.track('battle_end', {
      result: playerWon ? 'win' : 'lose',
      level_id: analyticsLevelId,
      phase: this.aiPhase,
      tutorial,
    });

    let metaPayload: BattleEndPayload | null = null;
    if (this.meta) {
      // Мета-режим: старый Phaser-результат не показываем; HTML LootFlow открывает MetaApp
      // после короткой задержки, чтобы игрок увидел мультяшный взрыв до перехода.
      const stats = this.buildMetaResultStats(playerWon);
      metaPayload = { outcome: stats.outcome, stats };
    } else {
      if (playerWon && !isLastLevel) {
        const nextLevel = LEVELS[this.campaign.levelIndex + 1] ?? this.level;
        this.resultAction = 'next';
        this.resultView = {
          action: 'next',
          nextLevel,
          nextPhase: getAiPhase(this.campaign.wins),
        };
      } else if (playerWon) {
        this.resultAction = 'reset';
        this.resultView = { action: 'reset', nextLevel: null, nextPhase: 1 };
      } else {
        this.resultAction = 'retry';
        this.resultView = { action: 'retry', nextLevel: null, nextPhase: 1 };
      }
      this.refreshResultTexts();

      this.resultTitle.setColor(UI.textLight);
      this.updateResultStats();
      this.drawResultVisuals(playerWon);
    }

    // Даём мультяшной анимации гибели танка доиграть до экрана результата/LootFlow.
    const revealDelayMs = this.getBattleEndRevealDelayMs();
    if (revealDelayMs > 0) {
      this.pendingBattleEnd = { metaPayload };
      this.battleEndRevealRemainingMs = revealDelayMs;
      return;
    }
    this.revealBattleResult(metaPayload);
  }

  /** Сколько реального времени осталось до показа результата (0 — можно показывать сразу). */
  private getBattleEndRevealDelayMs(): number {
    let remainingMs = 0;
    for (const side of ['player', 'enemy'] as const) {
      const state = this.tankDestruction[side];
      if (!state.started) continue;
      remainingMs = Math.max(
        remainingMs,
        DESTRUCTION_FX.revealDelayMs - state.elapsedMs,
      );
    }
    return Math.max(0, remainingMs);
  }

  /** Показывает результат/отправляет emitBattleEnd после завершения анимации гибели. */
  private revealBattleResult(metaPayload: BattleEndPayload | null, pvpInfo?: PvpEndInfo): void {
    this.pendingBattleEnd = null;
    this.battleEndRevealRemainingMs = 0;
    this.clearTankFxForBattleEnd();
    if (pvpInfo) {
      this.revealPvpBattleResult(pvpInfo);
      return;
    }
    if (this.meta && !this.isPvp) {
      if (metaPayload) {
        getBattleRuntime()?.emitBattleEnd(metaPayload);
      }
      return;
    }
    if (!this.resultLayer || this.resultLayer.visible) return;
    this.resultLayer.setVisible(true);
    this.resultButton.setEnabled(true);
    // Pop-in карточки: 0.92 → 1 и alpha 0 → 1 с лёгким перелётом.
    this.tweens.killTweensOf(this.resultCard);
    this.resultCard.setScale(RESULT_UI.popInScale).setAlpha(0);
    this.tweens.add({
      targets: this.resultCard,
      scale: 1,
      alpha: 1,
      duration: RESULT_UI.popInMs,
      ease: 'Back.easeOut',
    });
  }

  /** Реальный таймер отложенного показа результата (переживает hitstop/slow-mo). */
  private updatePendingBattleEndReveal(deltaMs: number): void {
    if (!this.pendingBattleEnd || !Number.isFinite(deltaMs) || deltaMs <= 0) return;
    this.battleEndRevealRemainingMs -= deltaMs;
    if (this.battleEndRevealRemainingMs > 0) return;
    const pending = this.pendingBattleEnd;
    this.battleEndRevealRemainingMs = 0;
    this.pendingBattleEnd = null;
    this.revealBattleResult(pending.metaPayload, pending.pvp);
  }

  // --------------------------------------------------------------------------
  // PvP: серия Bo1/Bo3/Bo5, таймеры, мимики, экран результата
  // --------------------------------------------------------------------------

  /** Реальное время PvP-эффектов (баннер, отложенные мимики, переход раунда). */
  private updatePvpTimedEffects(deltaMs: number): void {
    if (!this.isPvp || !Number.isFinite(deltaMs) || deltaMs <= 0) return;
    this.updatePvpBanner(deltaMs);
    this.updatePendingPvPMimics(deltaMs);
    const transition = this.pvpRoundTransition;
    if (!transition) return;
    transition.remainingMs = Math.max(0, transition.remainingMs - deltaMs);
    if (transition.remainingMs > 0) return;
    this.pvpRoundTransition = null;
    const runtime = getBattleRuntime();
    if (runtime) {
      runtime.requestPvpRematch(transition.config);
    } else {
      this.scene.restart();
    }
  }

  /** Отложенный взрыв мимика по реальному delta (не зависит от hitstop/slow-mo). */
  private updatePendingPvPMimics(deltaMs: number): void {
    if (this.pendingPvPMimics.length === 0) return;
    const due: PendingMimicDetonation[] = [];
    const remaining: PendingMimicDetonation[] = [];
    for (const entry of this.pendingPvPMimics) {
      entry.remainingMs = Math.max(0, entry.remainingMs - deltaMs);
      if (entry.remainingMs <= 0) {
        due.push(entry);
      } else {
        remaining.push(entry);
      }
    }
    this.pendingPvPMimics = remaining;
    for (const entry of due) {
      if (this.mode !== 'playing' || this.battleEnded) continue;
      this.detonatePendingMimic(entry);
    }
  }

  /** Взрыв мимика: профиль CRATE, цепные реакции и досрочное завершение хода при гибели. */
  private detonatePendingMimic(entry: PendingMimicDetonation): void {
    const { crate } = entry;
    crate.alive = false;
    crate.pending = false;
    this.tweens.killTweensOf(crate.root);
    crate.root.destroy();
    const wasOver = this.playerHp <= 0 || this.enemyHp <= 0;
    this.resolveBlast(CRATE, entry.x, entry.y, entry.owner, false, 'crate');
    this.triggerBarrelChain(entry.x, entry.y, CRATE.blastRadius, entry.owner, 0);
    this.triggerCrateChain(entry.x, entry.y, CRATE.blastRadius, entry.owner, 0);
    this.triggerMineChain(entry.x, entry.y, CRATE.blastRadius, entry.owner, 0);
    this.processDueChainDetonations();
    analytics.track('crate_destroyed', {
      kind: 'mimic',
      x: Math.round(entry.x),
      y: Math.round(entry.y),
      owner: entry.owner,
    });
    this.updateHud();
    if (!wasOver && (this.playerHp <= 0 || this.enemyHp <= 0)) {
      if (this.turn.state === TURN_STATE.PLAYER_CONTROL) {
        this.turn.beginProjectile();
        this.turn.beginRetreat();
        this.finishTurn();
      } else if (this.turn.state === TURN_STATE.RETREAT) {
        this.finishTurn();
      }
    }
  }

  /** Сбрасывает ожидающие взрывы мимиков (без детонации); при необходимости уничтожает спрайты. */
  private clearPendingPvPMimics(destroyRoots: boolean): void {
    for (const entry of this.pendingPvPMimics) {
      entry.crate.alive = false;
      if (destroyRoots && entry.crate.root?.scene) {
        entry.crate.root.destroy();
      }
    }
    this.pendingPvPMimics = [];
  }

  /**
   * «Быстрая кислота» (PvP): с 3-го хода кромка поднимается на 18 px/ход
   * (не выше 220 px); стоящие в кислоте танки мгновенно тонут (ring-out).
   */
  private updatePvpSuddenDeathAtTurnStart(): void {
    const config = this.pvpConfig;
    if (!config || !config.modifiers.fastSuddenDeath) return;
    const turnNumber = this.turn.turnNumber;
    if (turnNumber < PVP_TUNING.fastSuddenDeathTurn) return;
    const riseTurns = turnNumber - PVP_TUNING.fastSuddenDeathTurn + 1;
    const raisePx = Math.min(
      PVP_TUNING.fastSuddenDeathMaxRisePx,
      riseTurns * PVP_TUNING.fastSuddenDeathRisePxPerTurn,
    );
    this.terrain.setAcidTopY(TERRAIN.acidTopY - raisePx);
    this.acidRenderer.setRaisePx(raisePx);
    const acidTopY = this.terrain.acidTopY;
    for (const side of ['player', 'enemy'] as const) {
      if (this.getTankHp(side) <= 0) continue;
      const tank = this.getTank(side);
      const submerged =
        tank.root.y >= acidTopY ||
        (!tank.airborne && this.terrain.surfaceYAt(tank.x) >= acidTopY);
      if (!submerged) continue;
      tank.airborne = false;
      tank.vx = 0;
      tank.vy = 0;
      this.handleRingOut(side, tank);
    }
  }

  /** После анимации гибели: либо баннер раунда + авто-реванш, либо экран результата серии. */
  private revealPvpBattleResult(info: PvpEndInfo): void {
    const config = this.getPvpConfigWithScore();
    if (!info.seriesComplete && config) {
      const next = clonePvpConfig(config);
      next.seriesScore = { ...info.score };
      const color =
        info.winner === 'player' ? PVP_COLORS.p1Css : PVP_COLORS.p2Css;
      const text = `${this.getPvpSideLabel(info.winner)} ${tr(
        'ЗАБИРАЕТ РАУНД',
        'TAKES THE ROUND',
      )} · ${tr('СЧЁТ', 'SCORE')} ${info.score.p1} : ${info.score.p2}`;
      this.showPvpBanner(text, color, PVP_HUD_FX.roundTransitionMs);
      this.pvpRoundTransition = {
        config: next,
        remainingMs: PVP_HUD_FX.roundTransitionMs,
      };
      return;
    }
    const bestOf = config?.bestOf ?? 1;
    const seriesWinner = config
      ? getPvpSeriesWinner(bestOf, this.pvpSeriesScore)
      : null;
    const winner: TurnSide =
      seriesWinner === 1
        ? 'player'
        : seriesWinner === 2
          ? 'enemy'
          : info.winner;
    this.showPvpResultScreen(winner);
  }

  /** Создаёт отдельный слой результата PvP-серии (кампанийный resultLayer не трогается). */
  private createPvpResultLayer(): void {
    if (!this.isPvp) {
      this.pvpResultLayer = null;
      return;
    }
    const layer = this.add.container(0, 0).setDepth(DEPTH.RESULT + 1).setVisible(false);
    this.pvpResultLayer = layer;

    const shade = this.add.graphics();
    shade.fillStyle(toPhaserColor(UI.hpBack), PVP_RESULT_UI.shadeAlpha);
    shade.fillRect(0, 0, GAME.width, GAME.height);
    this.pvpResultShade = shade;
    layer.add(shade);

    const card = this.add.container(GAME.width / 2, GAME.height / 2);
    this.pvpResultCard = card;
    layer.add(card);

    const cardGraphics = this.add.graphics();
    const statsGraphics = this.add.graphics();
    this.pvpResultCardGraphics = cardGraphics;
    this.pvpResultStatsGraphics = statsGraphics;
    card.add([cardGraphics, statsGraphics]);

    this.pvpResultTitle = this.add
      .text(0, PVP_RESULT_UI.titleY, '', textStyle(PVP_RESULT_UI.titleFontSize, UI.textLight))
      .setOrigin(0.5)
      .setStroke(UI.panelEdge, 6)
      .setShadow(0, 4, UI.panelEdge, 10, true, true);
    this.pvpResultSubtitle = this.add
      .text(0, PVP_RESULT_UI.subtitleY, '', textStyle(PVP_RESULT_UI.subtitleFontSize, UI.textMuted))
      .setOrigin(0.5);
    this.pvpResultScore = this.add
      .text(0, PVP_RESULT_UI.scoreY, '', textStyle(PVP_RESULT_UI.scoreFontSize, UI.textLight))
      .setOrigin(0.5)
      .setStroke(UI.panelEdge, 6)
      .setShadow(0, 4, UI.panelEdge, 10, true, true);
    card.add([this.pvpResultTitle, this.pvpResultSubtitle, this.pvpResultScore]);

    this.pvpResultStatTexts = PVP_RESULT_UI.statRowYs.map((rowY) => {
      const text = this.add
        .text(0, rowY, '', textStyle(PVP_RESULT_UI.statFontSize, UI.textLight))
        .setOrigin(0.5);
      card.add(text);
      return text;
    });

    const buttonGap = 14;
    const step = PVP_RESULT_UI.buttonWidth + buttonGap;
    const makeButton = (
      x: number,
      scheme: 'fire' | 'secondary',
      onClick: () => void,
    ): Button3D => {
      const button = create3DButton(this, {
        x,
        y: PVP_RESULT_UI.buttonsY,
        width: PVP_RESULT_UI.buttonWidth,
        height: PVP_RESULT_UI.buttonHeight,
        radius: PVP_RESULT_UI.buttonRadius,
        label: '',
        fontSize: PVP_RESULT_UI.buttonFontSize,
        scheme,
        enabled: false,
        onClick,
      });
      button.hitArea.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        this.aimSuppressedPointerId = pointer?.id ?? -1;
      });
      card.add(button.root);
      return button;
    };
    this.pvpResultButtons = [
      makeButton(-step, 'fire', () => this.onPvpRematchClick()),
      makeButton(0, 'secondary', () => this.onPvpSettingsClick()),
      makeButton(step, 'secondary', () => this.onPvpMenuClick()),
    ];

    this.pvpResultHint = this.add
      .text(
        0,
        PVP_RESULT_UI.hintY,
        '',
        textStyle(PVP_RESULT_UI.hintFontSize, UI.textMuted),
      )
      .setOrigin(0.5)
      .setAlpha(0.85);
    card.add(this.pvpResultHint);

    card.setScale(PVP_RESULT_UI.popInScale).setAlpha(0);
    this.refreshPvpResultTexts();
    this.drawPvpResultCard('player');
  }

  /** Фон карточки результата PvP и три тёмные строки номинаций. */
  private drawPvpResultCard(winner: TurnSide): void {
    const g = this.pvpResultCardGraphics;
    const statsG = this.pvpResultStatsGraphics;
    if (!g || !statsG) return;
    const width = PVP_RESULT_UI.cardWidth;
    const height = PVP_RESULT_UI.cardHeight;
    const halfW = width / 2;
    const halfH = height / 2;
    const radius = PVP_RESULT_UI.cardRadius;
    const faceHeight = height - PVP_RESULT_UI.cardEdgeDepth;
    const faceRadius = Math.min(radius, faceHeight / 2);
    const accent = toPhaserColor(
      winner === 'player' ? PVP_COLORS.p1Css : PVP_COLORS.p2Css,
    );

    g.clear();
    // Тень и нижняя грань панели.
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-halfW, -halfH + 10, width, height, radius);
    g.fillStyle(toPhaserColor(UI.panelEdge), 1);
    g.fillRoundedRect(-halfW, -halfH, width, height, radius);
    // Лицевая часть: тёмный градиент panelLight → panel.
    g.fillGradientStyle(
      toPhaserColor(UI.panelLight),
      toPhaserColor(UI.panelLight),
      toPhaserColor(UI.panel),
      toPhaserColor(UI.panel),
      1,
      1,
      1,
      1,
    );
    g.fillRoundedRect(-halfW, -halfH, width, faceHeight, faceRadius);
    g.fillStyle(toPhaserColor(UI.panelEdge), 0.22);
    g.fillRoundedRect(
      -halfW + 3,
      -halfH + faceHeight * 0.58,
      width - 6,
      faceHeight * 0.42 - 1,
      Math.max(0, faceRadius - 3),
    );
    // Тёплое свечение в цвет победителя за заголовком/счётом.
    g.fillStyle(accent, 0.12);
    g.fillRoundedRect(-300, PVP_RESULT_UI.titleY - 30, 600, 60, 14);
    g.fillStyle(accent, 0.08);
    g.fillRoundedRect(-220, PVP_RESULT_UI.titleY - 18, 440, 36, 10);
    g.fillStyle(accent, 0.1);
    g.fillRoundedRect(-180, PVP_RESULT_UI.scoreY - 32, 360, 64, 12);
    // Верхний глянцевый блик и внутренняя кромка.
    g.fillStyle(0xffffff, 0.07);
    g.fillRoundedRect(-halfW + 14, -halfH + 6, width - 28, 18, 6);
    g.lineStyle(2, 0xffffff, 0.14);
    g.strokeRoundedRect(
      -halfW + 3,
      -halfH + 3,
      width - 6,
      faceHeight - 6,
      Math.max(0, faceRadius - 3),
    );
    // Тонкая цветная рамка победителя.
    g.lineStyle(2, accent, 0.6);
    g.strokeRoundedRect(-halfW + 1, -halfH + 1, width - 2, height - 2, Math.max(0, radius - 1));

    // Три строки номинаций.
    statsG.clear();
    const rowW = PVP_RESULT_UI.statRowWidth;
    const rowH = PVP_RESULT_UI.statRowHeight;
    const rowR = PVP_RESULT_UI.statRowRadius;
    for (const rowY of PVP_RESULT_UI.statRowYs) {
      const left = -rowW / 2;
      const top = rowY - rowH / 2;
      statsG.fillStyle(toPhaserColor(UI.panelEdge), 0.72);
      statsG.fillRoundedRect(left, top, rowW, rowH, rowR);
      statsG.lineStyle(1.5, toPhaserColor(UI.panelLight), 0.75);
      statsG.strokeRoundedRect(left + 1, top + 1, rowW - 2, rowH - 2, Math.max(0, rowR - 1));
      statsG.fillStyle(accent, 0.55);
      statsG.fillRoundedRect(left + 8, top + 10, 4, rowH - 20, 2);
    }
  }

  /** Тексты экрана результата PvP (победитель, счёт серии и 3 номинации). */
  private refreshPvpResultTexts(): void {
    if (!this.isPvp || !this.pvpResultTitle || !this.pvpResultScore) return;
    const config = this.getPvpConfigWithScore();
    const bestOf = config?.bestOf ?? 1;
    const seriesWinner = config
      ? getPvpSeriesWinner(bestOf, this.pvpSeriesScore)
      : null;
    const winner: TurnSide =
      seriesWinner === 1
        ? 'player'
        : seriesWinner === 2
          ? 'enemy'
          : (this.pvpWinner ?? 'player');
    const color = winner === 'player' ? PVP_COLORS.p1Css : PVP_COLORS.p2Css;
    this.pvpResultTitle.setText(
      winner === 'player'
        ? tr('ПОБЕДИЛ ИГРОК 1!', 'PLAYER 1 WINS!')
        : tr('ПОБЕДИЛ ИГРОК 2!', 'PLAYER 2 WINS!'),
    );
    this.pvpResultTitle.setColor(color);
    this.pvpResultSubtitle?.setText(
      tr(`СЕРИЯ ЗАВЕРШЕНА · Bo${bestOf}`, `SERIES COMPLETE · Bo${bestOf}`),
    );
    this.pvpResultScore?.setText(
      `${this.pvpSeriesScore.p1} : ${this.pvpSeriesScore.p2}`,
    );

    const maxShotDamage = Math.max(
      this.pvpStats.player.maxShotDamage,
      this.pvpStats.enemy.maxShotDamage,
    );
    const totalShots = this.pvpStats.player.shots + this.pvpStats.enemy.shots;
    const totalAcidDrops =
      this.pvpStats.player.acidDrops + this.pvpStats.enemy.acidDrops;
    const lines = [
      tr(
        `Макс. урон за выстрел: ${formatBattleNumber(maxShotDamage)}`,
        `Best shot damage: ${formatBattleNumber(maxShotDamage)}`,
      ),
      tr(
        `Сделано выстрелов: ${formatBattleNumber(totalShots)}`,
        `Shots fired: ${formatBattleNumber(totalShots)}`,
      ),
      tr(
        `Сбито в кислоту: ${formatBattleNumber(totalAcidDrops)}`,
        `Knocked into acid: ${formatBattleNumber(totalAcidDrops)}`,
      ),
    ];
    this.pvpResultStatTexts.forEach((text, index) => {
      text.setText(lines[index] ?? '');
    });
    this.pvpResultButtons.forEach((button, index) => {
      const label =
        index === 0
          ? tr('РЕВАНШ', 'REMATCH')
          : index === 1
            ? tr('НАСТРОЙКИ', 'SETTINGS')
            : tr('В МЕНЮ', 'MENU');
      button.setLabel(label);
    });
    this.pvpResultHint?.setText(
      tr(
        'Реванш начнёт новую серию на новой карте',
        'Rematch starts a new series on fresh terrain',
      ),
    );
    this.drawPvpResultCard(winner);
  }

  private setPvpResultButtonsEnabled(enabled: boolean): void {
    for (const button of this.pvpResultButtons) {
      button.setEnabled(enabled);
    }
  }

  /** Показ экрана результата завершённой PvP-серии. */
  private showPvpResultScreen(winner: TurnSide): void {
    this.pvpWinner = winner;
    this.pvpResultLocked = false;
    if (!this.pvpResultLayer || !this.pvpResultCard) return;
    this.pvpResultLayer.setVisible(true);
    this.refreshPvpResultTexts();
    this.setPvpResultButtonsEnabled(true);
    this.pvpResultCard.setScale(PVP_RESULT_UI.popInScale).setAlpha(0);
    this.tweens.killTweensOf(this.pvpResultCard);
    this.tweens.add({
      targets: this.pvpResultCard,
      scale: 1,
      alpha: 1,
      duration: PVP_RESULT_UI.popInMs,
      ease: 'Back.easeOut',
    });
    this.cameraController?.pause();
    this.resetCameraGestures();
  }

  private onPvpRematchClick(): void {
    if (!this.isPvp || this.pvpResultLocked || !this.pvpResultLayer?.visible) return;
    this.playUiClick();
    this.pvpResultLocked = true;
    this.setPvpResultButtonsEnabled(false);
    const config = this.getPvpConfigWithScore();
    const runtime = getBattleRuntime();
    if (!config) {
      this.scene.restart();
      return;
    }
    const next = clonePvpConfig(config);
    next.seriesScore = { p1: 0, p2: 0 };
    if (runtime) {
      runtime.requestPvpRematch(next);
    } else {
      this.scene.restart();
    }
  }

  private onPvpSettingsClick(): void {
    this.exitPvpResult('lobby');
  }

  private onPvpMenuClick(): void {
    this.exitPvpResult('menu');
  }

  private exitPvpResult(destination: 'lobby' | 'menu'): void {
    if (!this.isPvp || this.pvpResultLocked || !this.pvpResultLayer?.visible) return;
    this.playUiClick();
    this.pvpResultLocked = true;
    this.setPvpResultButtonsEnabled(false);
    const config = this.getPvpConfigWithScore();
    const runtime = getBattleRuntime();
    if (config && runtime) {
      runtime.exitPvpBattle(config, destination);
    } else {
      this.scene.restart();
    }
  }

  /** Собирает BattleResultStats мета-боя из накопленной статистики сцены. */
  private buildMetaResultStats(playerWon: boolean): BattleResultStats {
    const request = this.meta?.request;
    const startedAt = this.metaStats.startedAtMs;
    const durationSec = startedAt > 0 ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : 0;
    return {
      outcome: playerWon ? 'win' : 'lose',
      level: request?.campaignLevel ?? 1,
      weaponId: this.loadout?.startingWeaponId ?? request?.weaponId ?? 'bazooka',
      damageDealt: Math.max(0, Math.round(this.battleStats.damageDealt)),
      damageTaken: Math.max(0, Math.round(this.metaStats.damageTaken)),
      turns: this.metaStats.turns,
      durationSec,
      maxPlayerHitStreak: this.metaStats.maxPlayerHitStreak,
      acidDrops: this.metaStats.acidDrops,
      barrelBlastsNearEnemy: this.metaStats.barrelBlastsNearEnemy,
      shotsFired: this.battleStats.shotsFired,
      directHits: this.metaStats.directHits,
      cratesCollected: this.metaStats.cratesCollected,
      barrelsDestroyed: this.metaStats.barrelsDestroyed,
      fuelSpent: Math.max(0, Math.floor(this.metaStats.fuelSpent)),
      distinctWeaponsUsed: this.metaWeaponsUsed.size,
      grenadeRicochetHits: this.metaStats.grenadeRicochetHits,
      maxSingleShotDamage: Math.max(0, Math.round(this.metaStats.maxSingleShotDamage)),
      hpPercentAtEnd: computeHpPercent(this.playerHp, this.playerMaxHp),
      wonInSuddenDeath: playerWon && this.metaStats.suddenDeathStarted,
    };
  }

  /** R или кнопка на экране результата: дальше / повторить / заново (сброс кампании). */
  private continueFromResult(): void {
    if (
      this.meta ||
      this.turn.state !== TURN_STATE.BATTLE_END ||
      !this.resultLayer.visible ||
      this.pendingBattleEnd !== null
    ) {
      return;
    }
    this.resultButton.setEnabled(false);
    analytics.track('battle_restart');
    this.campaign.showMenu = false;
    if (this.resultAction === 'next') {
      this.campaign.levelIndex = Math.min(LEVELS.length - 1, this.campaign.levelIndex + 1);
    } else if (this.resultAction === 'reset') {
      this.campaign.levelIndex = 0;
      this.campaign.wins = 0;
    }
    this.resumeTimeAndTweens();
    this.scene.restart();
  }

  /** Привязывает стоящие на земле танки к рельефу; подброшенные взрывом не трогает. */
  private syncTankGround(): void {
    this.syncTankToGround(this.playerTank);
    this.syncTankToGround(this.enemyTank);
  }

  private syncTankToGround(tank: TankView): void {
    if (tank.airborne) return;
    tank.root.x = tank.x;
    tank.targetGroundY = this.terrain.surfaceYAt(tank.x);
  }

  /** После кратера бочки садятся на новую поверхность; root.y догоняет цель падением. */
  private syncBarrels(): void {
    for (const barrel of this.barrels) {
      if (!barrel.alive) continue;
      const targetY = this.terrain.surfaceYAt(barrel.x) - BARREL.height / 2;
      barrel.y = targetY;
      barrel.root.x = barrel.x;
      barrel.visualTargetY = targetY;
      if (targetY - barrel.root.y > TANK_FX.dropThreshold) {
        // Грунт просел: root.y догонит цель с гравитацией в updateFallingObjects.
        barrel.dropVelocity = 0;
      } else {
        barrel.root.y = targetY;
        barrel.dropVelocity = 0;
      }
    }
  }

  /** Наклон по склону, плавное следование за рельефом, тень, idle-дыхание и отдача. */
  private updateTankVisuals(dt: number): void {
    this.updateTankVisual('player', this.playerTank, dt);
    this.updateTankVisual('enemy', this.enemyTank, dt);
  }

  private updateTankVisual(side: TurnSide, tank: TankView, dt: number): void {
    // Гибель танка анимируется отдельным слоем; уничтоженный/скрытый танк не трогаем.
    if (this.tankDestruction[side].started) return;
    if (!tank.root.visible) return;

    const surfaceY = this.terrain.surfaceYAt(tank.x);
    tank.targetGroundY = surfaceY;
    tank.shadow.x = tank.x;
    tank.shadow.y = surfaceY + TANK_FX.shadowOffsetY;

    if (tank.airborne) {
      // Во время полёта Y ведёт updateAirborneTanks; корпус наклоняется по вектору движения.
      tank.dropVelocity = 0;
      tank.root.rotation = Phaser.Math.Linear(
        tank.root.rotation,
        this.getAirborneTilt(tank),
        Math.min(1, TANK_FX.airborneRotLerp * dt),
      );
    } else {
      tank.root.x = tank.x;
      const dy = surfaceY - tank.root.y;
      if (dy > 0) {
        if (dy > TANK_FX.dropThreshold || tank.dropVelocity > 0) {
          // Грунт просел: короткое падение с гравитацией и squash при касании.
          tank.dropVelocity += KNOCKBACK.gravity * dt;
          const nextY = Math.min(surfaceY, tank.root.y + tank.dropVelocity * dt);
          tank.root.y = nextY;
          if (nextY >= surfaceY) {
            tank.root.y = surfaceY;
            tank.dropVelocity = 0;
            this.playTankLandingFx(tank, surfaceY);
          }
        } else {
          tank.root.y = surfaceY;
        }
      } else if (dy < -TANK_FX.dropThreshold) {
        // Подъём/выравнивание: плавный lerp без телепорта.
        tank.dropVelocity = 0;
        tank.root.y = Phaser.Math.Linear(
          tank.root.y,
          surfaceY,
          Math.min(1, TANK_FX.groundRiseLerp * dt),
        );
      } else {
        tank.root.y = surfaceY;
        tank.dropVelocity = 0;
      }

      tank.root.rotation = Phaser.Math.Linear(
        tank.root.rotation,
        this.getSlopeRotation(tank.x),
        Math.min(1, TANK_FX.slopeLerp * dt),
      );
    }

    // Отдача затухает и откидывает корпус/башню назад по подвеске:
    // игрок смотрит вправо (наклон назад — против часовой, −4°), враг влево (+4°).
    tank.recoilKick = Math.max(0, tank.recoilKick - dt * TANK_FX.recoilDecay);
    const kick = tank.recoilKick;
    const recoilDir = side === 'player' ? -1 : 1;
    const bob = tank.airborne
      ? 0
      : Math.sin((this.time.now / 1000) * TANK_FX.idleSpeed + tank.idlePhase) *
        TANK_FX.idleAmplitude;
    tank.body.x = recoilDir * TANK_FX.recoilBodyOffsetPx * kick;
    tank.body.y = bob;
    tank.body.rotation =
      recoilDir * Phaser.Math.DegToRad(TANK_FX.recoilBodyTiltDeg) * kick;
    tank.turret.x = recoilDir * TANK_FX.recoilBodyOffsetPx * kick;
    tank.turret.y = -TANK.turretPivotY + bob;

    // Критическое повреждение: лёгкая дрожь корпуса (по реальному времени эффектов).
    if (!tank.airborne && !this.battleEnded) {
      const damage = resolveTankDamageVisual(this.getTankHp(side), this.getTankMaxHp(side));
      if (damage.shakePx > 0) {
        const tSec = this.tankFxTimeMs / 1000;
        const phase = tSec * TANK_DAMAGE_FX.criticalShakeSpeedRadPerSec;
        tank.root.x += Math.sin(phase) * damage.shakePx;
        tank.root.y +=
          Math.cos(phase * TANK_DAMAGE_FX.criticalShakeVerticalFrequency) *
          damage.shakePx *
          TANK_DAMAGE_FX.criticalShakeVerticalFactor;
      }
    }
  }

  // --------------------------------------------------------------------------
  // S8: визуальные повреждения и мультяшная гибель танков (реальное время)
  // --------------------------------------------------------------------------

  /** Продвигает и перерисовывает повреждения/гибель танков по реальному delta кадра. */
  private updateTankFx(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    this.tankFxTimeMs += deltaMs;
    const g = this.tankDamageGraphics;
    const glow = this.tankGlowGraphics;
    if (g) g.clear();
    if (glow) glow.clear();
    if (!g || !glow) return;
    this.drawTankDamageStates(g, glow);
    this.updateTankDestructions(deltaMs, g, glow);
  }

  /** Постоянные эффекты повреждений на живых танках по доле HP (без огня на уничтоженных). */
  private drawTankDamageStates(
    g: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
  ): void {
    if (this.battleEnded && this.pendingBattleEnd === null) return;
    for (const side of ['player', 'enemy'] as const) {
      if (this.tankDestruction[side].started) continue;
      const tank = side === 'player' ? this.playerTank : this.enemyTank;
      if (!tank || !tank.root.visible) continue;
      const hp = this.getTankHp(side);
      if (!(hp > 0)) continue;
      const visual = resolveTankDamageVisual(hp, this.getTankMaxHp(side));
      if (visual.destroyed || visual.tier === 'clean') continue;
      const timeMs =
        this.tankFxTimeMs + (side === 'player' ? 0 : TANK_DAMAGE_FX.enemyTimeOffsetMs);
      this.drawTankSoot(g, tank, visual);
      this.drawTankSmoke(g, tank, visual, timeMs);
      this.drawTankFlames(g, glow, tank, visual, timeMs);
      this.drawTankSparks(glow, tank, visual, timeMs);
    }
  }

  /** Копоть и подпалины поверх корпуса/башни (растут с повреждением). */
  private drawTankSoot(
    g: Phaser.GameObjects.Graphics,
    tank: TankView,
    visual: TankDamageVisual,
  ): void {
    const alpha = TANK_DAMAGE_FX.sootAlpha * visual.scorch;
    if (alpha <= 0) return;
    const x = tank.root.x;
    const y = tank.root.y;
    g.fillStyle(TANK_DAMAGE_FX.sootColor, alpha);
    g.fillEllipse(
      x,
      y - TANK_DAMAGE_FX.sootBodyOffsetY,
      TANK_DAMAGE_FX.sootBodyWidth,
      TANK_DAMAGE_FX.sootBodyHeight,
    );
    g.fillEllipse(
      x - TANK_DAMAGE_FX.sootSideOffsetX,
      y - TANK_DAMAGE_FX.sootSideOffsetY,
      TANK_DAMAGE_FX.sootSideWidth,
      TANK_DAMAGE_FX.sootSideHeight,
    );
    g.fillEllipse(
      x + TANK_DAMAGE_FX.sootSideOffsetX,
      y - TANK_DAMAGE_FX.sootSideOffsetY,
      TANK_DAMAGE_FX.sootSideWidth,
      TANK_DAMAGE_FX.sootSideHeight,
    );
    g.fillEllipse(
      x,
      y - TANK_DAMAGE_FX.sootTopOffsetY,
      TANK_DAMAGE_FX.sootTopWidth,
      TANK_DAMAGE_FX.sootTopHeight,
    );
  }

  /** Клубы дыма, поднимающиеся от повреждённого танка (циклы по реальному времени). */
  private drawTankSmoke(
    g: Phaser.GameObjects.Graphics,
    tank: TankView,
    visual: TankDamageVisual,
    timeMs: number,
  ): void {
    const count = visual.smokeCount;
    if (count <= 0 || visual.smoke <= 0) return;
    const baseX = tank.root.x;
    const baseY = tank.root.y - TANK_DAMAGE_FX.smokeStartOffsetY;
    for (let i = 0; i < count; i += 1) {
      const phase = ((timeMs / TANK_DAMAGE_FX.smokeCycleMs + i / count) % 1 + 1) % 1;
      const drift = Math.sin(phase * Math.PI * 2 + i * 2.37) * TANK_DAMAGE_FX.smokeSpreadX;
      const x =
        baseX +
        drift *
          (TANK_DAMAGE_FX.smokeDriftBaseScale +
            visual.smoke * TANK_DAMAGE_FX.smokeDriftIntensityScale);
      const y =
        baseY -
        phase *
          TANK_DAMAGE_FX.smokeRisePx *
          (TANK_DAMAGE_FX.smokeRiseBaseScale +
            visual.smoke * TANK_DAMAGE_FX.smokeRiseIntensityScale);
      const radius =
        (TANK_DAMAGE_FX.smokeRadiusBase + phase * TANK_DAMAGE_FX.smokeRadiusGrow) *
        (TANK_DAMAGE_FX.smokeRadiusBaseScale +
          visual.smoke * TANK_DAMAGE_FX.smokeRadiusIntensityScale);
      const alpha =
        (1 - phase) *
        TANK_DAMAGE_FX.smokeBaseAlpha *
        (TANK_DAMAGE_FX.smokeIntensityMinScale +
          visual.smoke * TANK_DAMAGE_FX.smokeIntensityScale);
      const color =
        TANK_DAMAGE_FX.smokeColors[i % TANK_DAMAGE_FX.smokeColors.length] ??
        TANK_DAMAGE_FX.smokeColors[0];
      g.fillStyle(color, alpha);
      g.fillCircle(x, y, radius);
    }
  }

  /** Языки пламени: внешний красно-оранжевый, средний оранжевый, ядро жёлтое + свечение. */
  private drawTankFlames(
    g: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
    tank: TankView,
    visual: TankDamageVisual,
    timeMs: number,
  ): void {
    const count = visual.flameCount;
    if (count <= 0 || visual.fire <= 0) return;
    const baseY = tank.root.y - TANK_DAMAGE_FX.flameBaseOffsetY;
    for (let i = 0; i < count; i += 1) {
      const phase = (timeMs / TANK_DAMAGE_FX.flameCycleMs) * Math.PI * 2 + i * 2.17;
      const offsetX =
        count > 1 ? (i / (count - 1) - 0.5) * 2 * TANK_DAMAGE_FX.flameSpreadX : 0;
      const x = tank.root.x + offsetX;
      const flicker = 1 + Math.sin(phase) * TANK_DAMAGE_FX.flameFlickerAmp;
      const width = TANK_DAMAGE_FX.flameBaseWidth * (0.62 + visual.fire * 0.6);
      const height =
        (TANK_DAMAGE_FX.flameBaseHeight + visual.fire * TANK_DAMAGE_FX.flameExtraHeight) *
        flicker;
      const sway = Math.sin(phase * 0.7 + i) * width * TANK_DAMAGE_FX.flameSwayFactor;

      g.fillStyle(TANK_DAMAGE_FX.flameOuterColor, TANK_DAMAGE_FX.flameOuterAlpha);
      this.fillFlameShape(g, x, baseY, width, height, sway);
      g.fillStyle(TANK_DAMAGE_FX.flameMidColor, TANK_DAMAGE_FX.flameInnerAlpha);
      this.fillFlameShape(
        g,
        x,
        baseY,
        width * TANK_DAMAGE_FX.flameMidWidthScale,
        height * TANK_DAMAGE_FX.flameMidHeightScale,
        sway * TANK_DAMAGE_FX.flameMidWidthScale,
      );
      g.fillStyle(TANK_DAMAGE_FX.flameCoreColor, TANK_DAMAGE_FX.flameInnerAlpha);
      this.fillFlameShape(
        g,
        x,
        baseY,
        width * TANK_DAMAGE_FX.flameCoreWidthScale,
        height * TANK_DAMAGE_FX.flameCoreHeightScale,
        sway * TANK_DAMAGE_FX.flameCoreWidthScale,
      );

      const glowScale =
        TANK_DAMAGE_FX.flameGlowBaseScale + visual.fire * TANK_DAMAGE_FX.flameGlowFireScale;
      glow.fillStyle(
        TANK_DAMAGE_FX.flameGlowColor,
        TANK_DAMAGE_FX.flameGlowAlpha * visual.fire,
      );
      glow.fillEllipse(
        x,
        baseY - height * 0.35,
        TANK_DAMAGE_FX.flameGlowWidth * glowScale,
        TANK_DAMAGE_FX.flameGlowHeight * glowScale,
      );
    }
  }

  /** Простая каплевидная форма языка пламени: треугольник + скруглённое основание. */
  private fillFlameShape(
    g: Phaser.GameObjects.Graphics,
    x: number,
    baseY: number,
    width: number,
    height: number,
    sway: number,
  ): void {
    g.fillTriangle(
      x - width / 2,
      baseY,
      x + width / 2,
      baseY,
      x + sway,
      baseY - height,
    );
    g.fillEllipse(x, baseY, width, width * TANK_DAMAGE_FX.flameBaseEllipseRatio);
  }

  /** Летящие вверх искры от повреждённого танка (аддитивный слой). */
  private drawTankSparks(
    glow: Phaser.GameObjects.Graphics,
    tank: TankView,
    visual: TankDamageVisual,
    timeMs: number,
  ): void {
    const count = visual.sparkCount;
    if (count <= 0 || visual.sparks <= 0) return;
    const baseX = tank.root.x;
    const baseY = tank.root.y - TANK_DAMAGE_FX.sparkStartOffsetY;
    for (let i = 0; i < count; i += 1) {
      const phase = ((timeMs / TANK_DAMAGE_FX.sparkCycleMs + i / count) % 1 + 1) % 1;
      const indexPhase = i * TANK_DAMAGE_FX.sparkIndexPhaseStep;
      const driftPhase = i * TANK_DAMAGE_FX.sparkIndexDriftStep;
      const x =
        baseX +
        Math.sin(indexPhase) * TANK_DAMAGE_FX.sparkSpreadX +
        Math.sin(driftPhase) * TANK_DAMAGE_FX.sparkSpreadX * phase;
      const y =
        baseY -
        phase * TANK_DAMAGE_FX.sparkRisePx +
        phase * phase * TANK_DAMAGE_FX.sparkDropPx;
      const alpha = (1 - phase) * visual.sparks;
      if (alpha <= 0.01) continue;
      const length =
        TANK_DAMAGE_FX.sparkLength *
        (TANK_DAMAGE_FX.sparkLengthMinScale +
          visual.sparks * TANK_DAMAGE_FX.sparkLengthIntensityScale);
      const tailX = Math.sin(driftPhase) * TANK_DAMAGE_FX.sparkTailSlant * length;
      glow.lineStyle(
        TANK_DAMAGE_FX.sparkWidth,
        i % 2 === 0 ? TANK_DAMAGE_FX.sparkColor : TANK_DAMAGE_FX.sparkHotColor,
        alpha,
      );
      glow.lineBetween(x, y, x + tailX, y - length);
    }
  }

  /** Запускает мультяшную анимацию гибели танка при переходе HP с >0 к <=0. */
  private startTankDestruction(side: TurnSide): void {
    const state = this.tankDestruction[side];
    if (state.started) return;
    if (!this.playerTank || !this.enemyTank) return;
    const tank = this.getTank(side);
    // Снимаем возможный squash-твин приземления, чтобы он не спорил с анимацией гибели.
    this.cancelTankLandingSquash(tank);
    this.tweens.killTweensOf(tank.root);

    state.started = true;
    state.active = true;
    state.elapsedMs = 0;
    state.durationMs = DESTRUCTION_FX.durationMs;
    state.seed =
      Math.random() * DESTRUCTION_FX.seedRange +
      (side === 'player'
        ? DESTRUCTION_FX.seedOffsetPlayer
        : DESTRUCTION_FX.seedOffsetEnemy);
    state.centerX = Phaser.Math.Clamp(tank.root.x, 0, WORLD_WIDTH);
    const rawCenterY = tank.root.y - TANK.hitOffsetY;
    state.centerY = Math.min(
      rawCenterY,
      this.terrain.acidTopY - DESTRUCTION_FX.centerAboveAcidPx,
    );
    state.startRootX = tank.root.x;
    state.startRootY = tank.root.y;
    state.startScaleX = tank.root.scaleX;
    state.startScaleY = tank.root.scaleY;
    state.baseRotation = tank.root.rotation;
    const spinSign = side === 'player' ? 1 : -1;
    state.spinRad =
      spinSign *
      rangeFromHash(
        state.seed,
        1,
        DESTRUCTION_FX.tank.spinMinRad,
        DESTRUCTION_FX.tank.spinMaxRad,
      );
    state.driftX = rangeFromHash(
      state.seed,
      2,
      -DESTRUCTION_FX.tank.driftPx,
      DESTRUCTION_FX.tank.driftPx,
    );
    state.shadowStartAlpha = tank.shadow.alpha;
    state.shadowStartScaleX = tank.shadow.scaleX;
    state.shadowStartScaleY = tank.shadow.scaleY;

    tank.root.setAlpha(1);
    tank.root.setVisible(true);
    tank.shadow.setVisible(true);
  }

  /** Страховка: если танк снова получил HP > 0, возвращаем его к обычному визуалу. */
  private cancelTankDestruction(side: TurnSide): void {
    const state = this.tankDestruction[side];
    if (!state.started) return;
    const tank = this.playerTank && this.enemyTank ? this.getTank(side) : null;
    if (tank) {
      tank.root.setVisible(true);
      tank.root.setAlpha(1);
      tank.root.setScale(1, 1);
      tank.shadow.setVisible(true);
      tank.shadow.setAlpha(state.shadowStartAlpha);
      tank.shadow.setScale(state.shadowStartScaleX, state.shadowStartScaleY);
    }
    this.tankDestruction[side] = createTankDestructionState();
  }

  /** Продвигает активные анимации гибели, рисует частицы и скрывает танк в конце. */
  private updateTankDestructions(
    deltaMs: number,
    g: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
  ): void {
    for (const side of ['player', 'enemy'] as const) {
      const state = this.tankDestruction[side];
      if (!state.active) continue;
      state.elapsedMs += deltaMs;
      if (state.elapsedMs >= state.durationMs) {
        state.elapsedMs = state.durationMs;
        state.active = false;
        this.finishTankDestruction(side);
        continue;
      }
      const tank = this.getTank(side);
      if (tank) this.animateDestroyedTank(tank, state);
      this.drawTankDestruction(state, g, glow);
    }
  }

  /** Подброс, закрутка, сжатие/растворение танка и плавное исчезновение тени. */
  private animateDestroyedTank(tank: TankView, state: TankDestructionState): void {
    const t = clamp01(state.elapsedMs / state.durationMs);
    const cfg = DESTRUCTION_FX.tank;
    const arcT = Math.min(1, t / cfg.jumpArcFraction);
    const jump = Math.sin(arcT * Math.PI) * cfg.jumpPx;
    const ease = easeOutCubic(t);

    tank.root.x = state.startRootX + state.driftX * ease;
    tank.root.y = state.startRootY - jump;
    tank.root.rotation = state.baseRotation + state.spinRad * ease;

    const pop = t < cfg.popFraction ? easeOutCubic(t / cfg.popFraction) : 1;
    const shrink = 1 - cfg.lateShrink * ease;
    const scaleX = state.startScaleX * (1 + (cfg.popScaleX - 1) * pop) * shrink;
    const scaleY = state.startScaleY * (1 + (cfg.popScaleY - 1) * pop) * shrink;
    tank.root.setScale(scaleX, scaleY);
    tank.root.setAlpha(particleFade(1, cfg.fadeStart, t));

    const shadowT = clamp01(t / cfg.shadowFadeFraction);
    const shadowShrink = 1 - cfg.shadowShrink * shadowT;
    tank.shadow.x = state.startRootX + state.driftX * easeOutCubic(shadowT);
    tank.shadow.setScale(
      state.shadowStartScaleX * shadowShrink,
      state.shadowStartScaleY * shadowShrink,
    );
    tank.shadow.setAlpha(state.shadowStartAlpha * (1 - shadowT));
  }

  /** Прячет танк и тень после завершения анимации гибели. */
  private finishTankDestruction(side: TurnSide): void {
    const tank = this.getTank(side);
    tank.root.setVisible(false);
    tank.root.setAlpha(0);
    tank.shadow.setVisible(false);
  }

  /** Рисует все слои мультяшного взрыва гибели танка (частицы — аналитически, без аллокаций). */
  private drawTankDestruction(
    state: TankDestructionState,
    g: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
  ): void {
    this.drawDestructionSmoke(g, state);
    this.drawDestructionDebris(g, state);
    this.drawDestructionConfetti(g, state);
    this.drawDestructionFireballs(g, glow, state);
    this.drawDestructionStars(g, state);
    this.drawDestructionFlashAndRings(glow, state);
    this.drawDestructionSparks(glow, state);
  }

  /** Дым взрыва: клубы расходятся, растут и всплывают вверх. */
  private drawDestructionSmoke(
    g: Phaser.GameObjects.Graphics,
    state: TankDestructionState,
  ): void {
    const cfg = DESTRUCTION_FX.smoke;
    const elapsedMs = state.elapsedMs;
    for (let i = 0; i < cfg.count; i += 1) {
      const base = i * 9;
      const delayMs = rangeFromHash(state.seed, base + 1, 0, cfg.delayMaxMs);
      const ageMs = elapsedMs - delayMs;
      if (ageMs <= 0) continue;
      const lifeMs = rangeFromHash(state.seed, base + 2, cfg.lifeMinMs, cfg.lifeMaxMs);
      if (ageMs >= lifeMs) continue;
      const lifeT = ageMs / lifeMs;
      const ageSec = ageMs / 1000;
      const angle =
        (Math.PI * 2 * i) / cfg.count + rangeFromHash(state.seed, base + 3, 0, 0.7);
      const speed = rangeFromHash(state.seed, base + 4, cfg.speedMin, cfg.speedMax);
      const travel = dragTravel(speed, cfg.drag, ageSec);
      const rise = rangeFromHash(state.seed, base + 5, cfg.riseMin, cfg.riseMax) * lifeT;
      const x = state.centerX + Math.cos(angle) * travel;
      const y = state.centerY + Math.sin(angle) * travel * 0.5 - rise;
      const baseRadius = rangeFromHash(state.seed, base + 6, cfg.radiusMin, cfg.radiusMax);
      const radius = baseRadius * (1 + cfg.grow * easeOutQuadT(lifeT));
      const fadeIn = Math.min(1, lifeT * cfg.fadeInRate);
      const alpha =
        fadeIn *
        (1 - lifeT) *
        rangeFromHash(state.seed, base + 7, cfg.alphaMin, cfg.alphaMax);
      const color = cfg.colors[i % cfg.colors.length] ?? cfg.colors[0];
      g.fillStyle(color, alpha);
      g.fillCircle(x, y, radius);
    }
  }

  /** Разлетающиеся обломки/детали танка: летят по баллистике, крутятся, гаснут. */
  private drawDestructionDebris(
    g: Phaser.GameObjects.Graphics,
    state: TankDestructionState,
  ): void {
    const cfg = DESTRUCTION_FX.debris;
    const elapsedMs = state.elapsedMs;
    const elapsedSec = elapsedMs / 1000;
    for (let i = 0; i < cfg.count; i += 1) {
      const base = i * 8;
      const lifeMs = rangeFromHash(state.seed, base + 1, cfg.lifeMinMs, cfg.lifeMaxMs);
      if (elapsedMs >= lifeMs) continue;
      const lifeT = elapsedMs / lifeMs;
      const angle =
        (Math.PI * 2 * i) / cfg.count +
        rangeFromHash(state.seed, base + 2, -cfg.angleJitterRad, cfg.angleJitterRad);
      const speed = rangeFromHash(state.seed, base + 3, cfg.speedMin, cfg.speedMax);
      const travel = dragTravel(speed, cfg.drag, elapsedSec);
      const x = state.centerX + Math.cos(angle) * travel;
      const y =
        state.centerY +
        Math.sin(angle) * travel -
        cfg.upBias * elapsedSec +
        0.5 * cfg.gravity * elapsedSec * elapsedSec;
      const width = rangeFromHash(state.seed, base + 4, cfg.widthMin, cfg.widthMax);
      const height = rangeFromHash(state.seed, base + 5, cfg.heightMin, cfg.heightMax);
      const rotation =
        rangeFromHash(state.seed, base + 6, 0, Math.PI * 2) +
        rangeFromHash(state.seed, base + 7, cfg.spinMinRadPerSec, cfg.spinMaxRadPerSec) *
          elapsedSec;
      const alpha = particleFade(1, cfg.fadeStart, lifeT);
      const color = cfg.colors[i % cfg.colors.length] ?? cfg.colors[0];
      g.fillStyle(color, alpha);
      if (i % cfg.boltEvery === 0) {
        g.fillCircle(x, y, Math.max(width, height) * cfg.boltRadiusScale);
      } else {
        fillRotatedRect(g, x, y, width, height, rotation);
      }
    }
  }

  /** Разноцветное конфетти: фонтанчиком разлетается и опадает с вращением. */
  private drawDestructionConfetti(
    g: Phaser.GameObjects.Graphics,
    state: TankDestructionState,
  ): void {
    const cfg = DESTRUCTION_FX.confetti;
    const elapsedMs = state.elapsedMs;
    const elapsedSec = elapsedMs / 1000;
    for (let i = 0; i < cfg.count; i += 1) {
      const base = i * 9;
      const lifeMs = rangeFromHash(state.seed, base + 1, cfg.lifeMinMs, cfg.lifeMaxMs);
      if (elapsedMs >= lifeMs) continue;
      const lifeT = elapsedMs / lifeMs;
      const angle =
        (Math.PI * 2 * i) / cfg.count +
        rangeFromHash(state.seed, base + 2, -cfg.angleJitterRad, cfg.angleJitterRad);
      const speed = rangeFromHash(state.seed, base + 3, cfg.speedMin, cfg.speedMax);
      const travel = dragTravel(speed, cfg.drag, elapsedSec);
      const x = state.centerX + Math.cos(angle) * travel;
      const y =
        state.centerY +
        Math.sin(angle) * travel -
        cfg.upBias * elapsedSec +
        0.5 * cfg.gravity * elapsedSec * elapsedSec;
      const width = rangeFromHash(state.seed, base + 4, cfg.widthMin, cfg.widthMax);
      const height = rangeFromHash(state.seed, base + 5, cfg.heightMin, cfg.heightMax);
      const rotation =
        rangeFromHash(state.seed, base + 6, 0, Math.PI * 2) +
        rangeFromHash(state.seed, base + 7, cfg.spinMinRadPerSec, cfg.spinMaxRadPerSec) *
          elapsedSec;
      const alpha = particleFade(1, cfg.fadeStart, lifeT);
      const color = cfg.colors[i % cfg.colors.length] ?? cfg.colors[0];
      g.fillStyle(color, alpha);
      fillRotatedRect(g, x, y, width, height, rotation);
    }
  }

  /** Разноцветные огненные шары с ярким ядром и аддитивным ореолом. */
  private drawDestructionFireballs(
    g: Phaser.GameObjects.Graphics,
    glow: Phaser.GameObjects.Graphics,
    state: TankDestructionState,
  ): void {
    const cfg = DESTRUCTION_FX.fireballs;
    const elapsedMs = state.elapsedMs;
    const elapsedSec = elapsedMs / 1000;
    for (let i = 0; i < cfg.count; i += 1) {
      const base = i * 7;
      const lifeMs = rangeFromHash(state.seed, base + 1, cfg.lifeMinMs, cfg.lifeMaxMs);
      if (elapsedMs >= lifeMs) continue;
      const lifeT = elapsedMs / lifeMs;
      const angle =
        (Math.PI * 2 * i) / cfg.count +
        rangeFromHash(state.seed, base + 2, -cfg.angleJitterRad, cfg.angleJitterRad);
      const speed = rangeFromHash(state.seed, base + 3, cfg.speedMin, cfg.speedMax);
      const travel = dragTravel(speed, cfg.drag, elapsedSec);
      const x = state.centerX + Math.cos(angle) * travel;
      const y =
        state.centerY +
        Math.sin(angle) * travel +
        0.5 * cfg.gravity * elapsedSec * elapsedSec;
      const baseRadius = rangeFromHash(state.seed, base + 4, cfg.radiusMin, cfg.radiusMax);
      const radiusT =
        lifeT < cfg.growEnd
          ? easeOutQuadT(lifeT / cfg.growEnd)
          : 1 - easeOutQuadT((lifeT - cfg.growEnd) / (1 - cfg.growEnd));
      const radius = baseRadius * radiusT;
      if (radius <= 0.2) continue;
      const alpha = particleFade(1, cfg.fadeStart, lifeT);
      const color = cfg.colors[i % cfg.colors.length] ?? cfg.colors[0];
      g.fillStyle(color, alpha);
      g.fillCircle(x, y, radius);
      g.fillStyle(cfg.coreColor, alpha * cfg.coreAlpha);
      g.fillCircle(x, y, radius * cfg.coreRatio);
      glow.fillStyle(color, alpha * cfg.glowAlpha);
      glow.fillCircle(x, y, radius * cfg.glowRadiusScale);
    }
  }

  /** Яркие разноцветные звёзды, вылетающие из взрыва с вращением. */
  private drawDestructionStars(
    g: Phaser.GameObjects.Graphics,
    state: TankDestructionState,
  ): void {
    const cfg = DESTRUCTION_FX.stars;
    const elapsedMs = state.elapsedMs;
    const elapsedSec = elapsedMs / 1000;
    for (let i = 0; i < cfg.count; i += 1) {
      const base = i * 7;
      const lifeMs = rangeFromHash(state.seed, base + 1, cfg.lifeMinMs, cfg.lifeMaxMs);
      if (elapsedMs >= lifeMs) continue;
      const lifeT = elapsedMs / lifeMs;
      const angle =
        (Math.PI * 2 * i) / cfg.count +
        rangeFromHash(state.seed, base + 2, -cfg.angleJitterRad, cfg.angleJitterRad);
      const speed = rangeFromHash(state.seed, base + 3, cfg.speedMin, cfg.speedMax);
      const travel = dragTravel(speed, cfg.drag, elapsedSec);
      const x = state.centerX + Math.cos(angle) * travel;
      const y =
        state.centerY +
        Math.sin(angle) * travel +
        0.5 * cfg.gravity * elapsedSec * elapsedSec;
      const radius =
        rangeFromHash(state.seed, base + 4, cfg.radiusMin, cfg.radiusMax) *
        (0.45 + 0.55 * Math.sin(Math.PI * lifeT));
      const rotation =
        rangeFromHash(state.seed, base + 5, 0, Math.PI * 2) +
        rangeFromHash(state.seed, base + 6, cfg.spinMinRadPerSec, cfg.spinMaxRadPerSec) *
          elapsedSec;
      const alpha = particleFade(1, cfg.fadeStart, lifeT);
      const color = cfg.colors[i % cfg.colors.length] ?? cfg.colors[0];
      g.fillStyle(color, alpha);
      g.fillPoints(
        buildStarPoints(x, y, radius, radius * cfg.innerRatio, cfg.points, rotation),
        true,
      );
    }
  }

  /** Вспышка в центре и два расходящихся ударных кольца (аддитивный слой). */
  private drawDestructionFlashAndRings(
    glow: Phaser.GameObjects.Graphics,
    state: TankDestructionState,
  ): void {
    const elapsedMs = state.elapsedMs;
    const cx = state.centerX;
    const cy = state.centerY;
    const flash = DESTRUCTION_FX.flash;
    if (elapsedMs < flash.durationMs) {
      const p = elapsedMs / flash.durationMs;
      const radius = lerpValue(flash.startRadius, flash.endRadius, easeOutCubic(p));
      glow.fillStyle(flash.haloColor, flash.haloAlpha * (1 - p));
      glow.fillCircle(cx, cy, radius * flash.haloScale);
      glow.fillStyle(flash.color, flash.alpha * (1 - p));
      glow.fillCircle(cx, cy, radius);
    }
    for (const ring of [DESTRUCTION_FX.ring1, DESTRUCTION_FX.ring2]) {
      const localMs = elapsedMs - ring.delayMs;
      if (localMs <= 0 || localMs >= ring.durationMs) continue;
      const p = localMs / ring.durationMs;
      const radius = lerpValue(ring.startRadius, ring.endRadius, easeOutCubic(p));
      const width = lerpValue(ring.startWidth, ring.endWidth, p);
      glow.lineStyle(width, ring.color, ring.alpha * (1 - p));
      glow.strokeCircle(cx, cy, radius);
    }
  }

  /** Вытянутые яркие искры, разлетающиеся во все стороны (аддитивный слой). */
  private drawDestructionSparks(
    glow: Phaser.GameObjects.Graphics,
    state: TankDestructionState,
  ): void {
    const cfg = DESTRUCTION_FX.sparks;
    const elapsedMs = state.elapsedMs;
    const elapsedSec = elapsedMs / 1000;
    for (let i = 0; i < cfg.count; i += 1) {
      const base = i * 6;
      const lifeMs = rangeFromHash(state.seed, base + 1, cfg.lifeMinMs, cfg.lifeMaxMs);
      if (elapsedMs >= lifeMs) continue;
      const lifeT = elapsedMs / lifeMs;
      const angle =
        (Math.PI * 2 * i) / cfg.count +
        rangeFromHash(state.seed, base + 2, -cfg.angleJitterRad, cfg.angleJitterRad);
      const speed = rangeFromHash(state.seed, base + 3, cfg.speedMin, cfg.speedMax);
      const travel = dragTravel(speed, cfg.drag, elapsedSec);
      const x = state.centerX + Math.cos(angle) * travel;
      const y =
        state.centerY +
        Math.sin(angle) * travel +
        0.5 * cfg.gravity * elapsedSec * elapsedSec;
      const tail =
        rangeFromHash(state.seed, base + 4, cfg.lengthMin, cfg.lengthMax) * (1 - lifeT * 0.6);
      const alpha = particleFade(cfg.alpha, cfg.fadeStart, lifeT);
      const color = cfg.colors[i % cfg.colors.length] ?? cfg.colors[0];
      glow.lineStyle(cfg.width, color, alpha);
      glow.lineBetween(
        x,
        y,
        x - Math.cos(angle) * tail,
        y - Math.sin(angle) * tail,
      );
    }
  }

  private clearTankFxGraphics(): void {
    this.tankDamageGraphics?.clear();
    this.tankGlowGraphics?.clear();
  }

  /** После конца боя убираем всю графику эффектов и прячем погибшие танки. */
  private clearTankFxForBattleEnd(): void {
    this.clearTankFxGraphics();
    for (const side of ['player', 'enemy'] as const) {
      const state = this.tankDestruction[side];
      if (!state.started) continue;
      state.active = false;
      state.elapsedMs = state.durationMs;
      const tank = this.getTank(side);
      tank.root.setVisible(false);
      tank.root.setAlpha(0);
      tank.shadow.setVisible(false);
    }
  }

  /** Полный сброс эффектов танков (resetState / shutdown / restart). */
  private resetTankFxState(): void {
    this.tankFxTimeMs = 0;
    this.tankDestruction.player = createTankDestructionState();
    this.tankDestruction.enemy = createTankDestructionState();
    this.pendingBattleEnd = null;
    this.battleEndRevealRemainingMs = 0;
    this.clearTankFxGraphics();
  }

  /** Уничтожает Graphics-слои эффектов танков при shutdown сцены. */
  private destroyTankFx(): void {
    this.resetTankFxState();
    this.tankDamageGraphics?.destroy();
    this.tankDamageGraphics = null;
    this.tankGlowGraphics?.destroy();
    this.tankGlowGraphics = null;
  }

  /** Целевой угол наклона корпуса по двум точкам поверхности под гусеницами. */
  private getSlopeRotation(x: number): number {
    const half = TANK_FX.slopeSampleHalf;
    const dy = this.terrain.surfaceYAt(x + half) - this.terrain.surfaceYAt(x - half);
    const maxRad = Phaser.Math.DegToRad(TANK_FX.maxSlopeDeg);
    return Phaser.Math.Clamp(Math.atan2(dy, half * 2), -maxRad, maxRad);
  }

  /** Наклон корпуса в полёте по вектору движения: нос вверх на подъёме, вниз на спуске. */
  private getAirborneTilt(tank: TankView): number {
    const maxRad = Phaser.Math.DegToRad(TANK_FX.airborneTiltMaxDeg);
    const verticalAngle = Math.atan2(tank.vy, Math.max(Math.abs(tank.vx), 1));
    const direction = tank.vx < 0 ? -1 : 1;
    return Phaser.Math.Clamp(direction * verticalAngle, -maxRad, maxRad);
  }

  /** Короткое падение бочек и приземлённых ящиков к просевшему после кратера грунту. */
  private updateFallingObjects(dt: number): void {
    for (const barrel of this.barrels) {
      if (!barrel.alive) continue;
      this.updateFallingObject(barrel.root, barrel, dt);
    }
    for (const crate of this.crates) {
      if (!crate.alive || !crate.landed) continue;
      this.updateFallingObject(crate.root, crate, dt);
    }
  }

  private updateFallingObject(
    root: Phaser.GameObjects.Container,
    state: { visualTargetY: number; dropVelocity: number },
    dt: number,
  ): void {
    const targetY = state.visualTargetY;
    const dy = targetY - root.y;
    if (dy > 0) {
      if (dy > TANK_FX.dropThreshold || state.dropVelocity > 0) {
        state.dropVelocity += KNOCKBACK.gravity * dt;
        const nextY = Math.min(targetY, root.y + state.dropVelocity * dt);
        root.y = nextY;
        if (nextY >= targetY) {
          root.y = targetY;
          state.dropVelocity = 0;
          this.playLandingSquash(
            root,
            TANK_FX.objectSquashScaleX,
            TANK_FX.objectSquashScaleY,
            TANK_FX.objectSquashMs,
          );
        }
        return;
      }
    }
    // Цель выше или разница мала: прижимаем без падения.
    root.y = targetY;
    state.dropVelocity = 0;
  }

  /** Squash&stretch при падении бочек и ящиков: кратковременно сжимает и возвращает масштаб 1. */
  private playLandingSquash(
    target: Phaser.GameObjects.Container,
    scaleX: number,
    scaleY: number,
    durationMs: number,
  ): void {
    this.tweens.killTweensOf(target);
    target.setScale(scaleX, scaleY);
    this.tweens.add({
      targets: target,
      scaleX: 1,
      scaleY: 1,
      duration: durationMs,
      ease: 'Back.easeOut',
    });
  }

  /** Squash & stretch танка (combat_juice.md §3.2): сжатие 70 мс → пружинный возврат 180 мс. */
  private playTankLandingSquash(tank: TankView): void {
    this.cancelTankLandingSquash(tank);
    const root = tank.root;
    tank.landSquashTween = this.tweens.add({
      targets: root,
      scaleX: TANK_FX.landSquashScaleX,
      scaleY: TANK_FX.landSquashScaleY,
      duration: TANK_FX.landSquashMs,
      ease: 'Quad.easeOut',
      onComplete: () => {
        tank.landSquashTween = this.tweens.add({
          targets: root,
          scaleX: 1,
          scaleY: 1,
          duration: TANK_FX.landSquashReturnMs,
          ease: 'Back.easeOut',
          onComplete: () => {
            tank.landSquashTween = null;
          },
        });
      },
    });
  }

  /** Отменяет только твин squash танка и сбрасывает масштаб (отдача ствола не затрагивается). */
  private cancelTankLandingSquash(tank: TankView): void {
    if (tank.landSquashTween) {
      tank.landSquashTween.remove();
      tank.landSquashTween = null;
    }
    tank.root.setScale(1, 1);
  }

  /** Касание земли танком: squash + облачко пыли из-под гусениц. */
  private playTankLandingFx(tank: TankView, surfaceY: number): void {
    this.playTankLandingSquash(tank);
    this.vfx.landingDust(tank.root.x, surfaceY);
  }

  /** Отдача при выстреле: импульс корпусу/башне, tween ствола назад и золотая гильза. */
  private playShotRecoil(tank: TankView, owner: TurnSide): void {
    tank.recoilKick = 1;
    this.tweens.killTweensOf(tank.barrel);
    tank.barrel.x = 0;
    this.tweens.add({
      targets: tank.barrel,
      x: -TANK_FX.recoilBarrelKick,
      duration: TANK_FX.recoilBarrelKickMs,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: tank.barrel,
          x: 0,
          duration: TANK_FX.recoilBarrelReturnMs,
          ease: 'Sine.easeInOut',
        });
      },
    });
    // Гильза вылетает из-за башни/казённика назад по дуге (пул VfxManager).
    this.vfx.ejectShell(
      tank.root.x,
      tank.root.y - TANK.turretPivotY,
      owner === 'player' ? -1 : 1,
    );
  }

  /** Гравитация, полёт, приземление/урон от падения и ring-out подброшенных танков. */
  private updateAirborneTanks(dt: number): void {
    this.updateAirborneTank('player', this.playerTank, dt);
    this.updateAirborneTank('enemy', this.enemyTank, dt);
  }

  private updateAirborneTank(side: TurnSide, tank: TankView, dt: number): void {
    if (this.tankDestruction[side].started) return;
    if (!tank.airborne) return;

    tank.vy += KNOCKBACK.gravity * dt;
    tank.x += tank.vx * dt;
    tank.root.x = tank.x;
    tank.root.y += tank.vy * dt;
    if (tank.root.y < tank.fallPeakY) {
      tank.fallPeakY = tank.root.y;
    }

    if (isRingOut(tank.root.y, this.terrain.acidTopY)) {
      this.handleRingOut(side, tank);
      return;
    }

    // За пределами карты по X рельефа нет — танк падает в кислоту.
    if (tank.x < 0 || tank.x > WORLD_WIDTH) return;

    // Тонкий след пыли из-под гусениц в полёте (пул VfxManager, троттлинг внутри).
    this.vfx.tankAirTrail(tank.root.x, tank.root.y);

    const surfaceY = this.terrain.surfaceYAt(tank.x);
    if (tank.root.y < surfaceY) return;

    const impactVy = tank.vy;
    tank.root.y = surfaceY;
    tank.airborne = false;
    tank.vx = 0;
    tank.vy = 0;
    const fallDistance = surfaceY - tank.fallPeakY;
    tank.fallPeakY = surfaceY;
    this.handleFallLanding(side, tank, fallDistance);
    if (!this.tankDestruction[side].started) {
      this.playTankLandingFx(tank, surfaceY);
    }

    // Микро-подскок только при сильном ударе; следующий отскок уже слабее порога.
    if (impactVy >= TANK_FX.landingBounceMinVy && this.getTankHp(side) > 0) {
      tank.airborne = true;
      tank.vy = -impactVy * TANK_FX.landingBounceFactor;
      tank.fallPeakY = surfaceY;
    }
  }

  private handleFallLanding(side: TurnSide, tank: TankView, fallDistance: number): void {
    // Приземление мгновенное: Y на поверхности, наклон — по склону.
    tank.root.y = this.terrain.surfaceYAt(tank.x);
    tank.root.rotation = this.getSlopeRotation(tank.x);
    tank.dropVelocity = 0;
    const baseDamage = computeFallDamage(fallDistance);
    if (baseDamage <= 0) return;

    const hp = this.getTankHp(side);
    if (hp <= 0) return;

    let damage = baseDamage;
    let nextHp: number;
    if (this.isPvp) {
      // PvP: урон от падения без кампанийных бонусов/щита/статистики.
      nextHp = Math.max(0, hp - damage);
      this.setTankHp(side, nextHp);
    } else {
      if (this.meta && side === 'player') {
        const modifiers = this.getActiveModifiers();
        if (modifiers) {
          damage = scaleDamage(
            baseDamage,
            safeMultiplier(modifiers.incomingDamageMultiplier),
          );
        }
      }
      if (damage <= 0) return;

      if (this.meta && side === 'player') {
        const absorption = absorbDamage(hp, this.metaPlayerShield, damage);
        if (absorption.shieldLost > 0) {
          this.metaPlayerShield = absorption.shield;
          this.updateUtilityHud();
        }
        nextHp = absorption.hp;
        this.setTankHp(side, nextHp);
        this.metaStats.damageTaken += absorption.totalLost;
      } else {
        nextHp = Math.max(0, hp - damage);
        this.setTankHp(side, nextHp);
        if (this.meta && side === 'enemy' && this.turn.activeSide === 'player') {
          // Падение врага от взрыва игрока — попадание, а не промах.
          this.metaShotDealtDamage = true;
        }
      }
    }
    if (damage <= 0) return;
    const center = this.getTankCenter(side);
    this.startHitFlash(side);
    this.spawnDamageText(center.x, center.y - 34, damage);
    analytics.track('fall_damage', {
      side,
      damage,
      fallDistance: Math.round(fallDistance),
    });
    this.interruptRetreatOnHazard(side, nextHp <= 0);
    if (!this.isPvp && this.meta && side === 'player') {
      this.tryAutoRepair();
    }
    this.updateHud();
  }

  private handleRingOut(side: TurnSide, tank: TankView): void {
    const hp = this.getTankHp(side);
    tank.airborne = false;
    tank.vx = 0;
    tank.vy = 0;
    this.restoreHitFlash(side);
    this.setTankHp(side, 0);
    if (!this.isPvp && this.meta && side === 'player') {
      if (hp > 0) {
        this.metaStats.damageTaken += hp;
      }
      if (this.metaPlayerShield > 0) {
        this.metaPlayerShield = 0;
        this.updateUtilityHud();
      }
    }
    if (!this.tankDestruction[side].active) {
      tank.root.setVisible(false);
      tank.shadow.setVisible(false);
    }
    this.spawnAcidSplash(
      Phaser.Math.Clamp(tank.root.x, 0, WORLD_WIDTH),
      this.terrain.acidTopY,
    );
    this.updateHud();
    if (hp <= 0) return;
    if (this.isPvp) {
      // PvP-номинация «Сбито в кислоту»: засчитываем противоположной стороне.
      const opponent: TurnSide = side === 'player' ? 'enemy' : 'player';
      this.pvpStats[opponent].acidDrops += 1;
      this.announceCallout('acid_drop');
    } else if (this.meta && side === 'enemy') {
      this.metaStats.acidDrops += 1;
      if (this.turn.activeSide === 'player') {
        this.metaShotDealtDamage = true;
      }
      this.emitBattleProgressEvent({ type: 'ring_out' });
    }

    if (!this.isPvp && side === 'enemy') {
      this.announceCallout('acid_drop');
    }
    analytics.track('ring_out', { side });
    this.interruptRetreatOnHazard(side, true);
  }

  /** ГДД §3.2: падение активного юнита с уроном/ring-out (или гибель любого) прерывает RETREAT. */
  private interruptRetreatOnHazard(side: TurnSide, battleJustEnded: boolean): void {
    if (this.turn.state !== TURN_STATE.RETREAT) return;
    if (side === this.turn.activeSide || battleJustEnded) {
      this.retreatInterrupted = true;
    }
  }

  private checkRetreatInterrupt(): void {
    if (this.turn.state !== TURN_STATE.RETREAT || !this.retreatInterrupted) return;
    if (this.playerTank.airborne || this.enemyTank.airborne) return;
    this.retreatInterrupted = false;
    this.finishTurn();
  }

  private spawnAcidSplash(x: number, y: number): void {
    this.vfx.acidSplash(x, y);
  }

  private setFireEnabled(enabled: boolean): void {
    this.fireButtonEnabled = enabled;
    this.refreshFireButton();
  }

  /** Плавное «догоняние» белой полосы урона до текущего HP (350 мс на полную шкалу). */
  private updateHpLag(deltaMs: number): void {
    const playerStep = (this.playerMaxHp / HP_LAG.durationMs) * deltaMs;
    const enemyStep = (this.enemyMaxHp / HP_LAG.durationMs) * deltaMs;
    let changed = false;

    if (this.playerHpLag > this.playerHp) {
      this.playerHpLag = Math.max(this.playerHp, this.playerHpLag - playerStep);
      changed = true;
    } else if (this.playerHpLag < this.playerHp) {
      this.playerHpLag = this.playerHp;
      changed = true;
    }
    if (this.enemyHpLag > this.enemyHp) {
      this.enemyHpLag = Math.max(this.enemyHp, this.enemyHpLag - enemyStep);
      changed = true;
    } else if (this.enemyHpLag < this.enemyHp) {
      this.enemyHpLag = this.enemyHp;
      changed = true;
    }

    if (changed) {
      this.drawHpBars();
    }
  }

  private updateHud(): void {
    // Лечение: белая полоса мгновенно догоняет выросшее HP.
    if (this.playerHpLag < this.playerHp) this.playerHpLag = this.playerHp;
    if (this.enemyHpLag < this.enemyHp) this.enemyHpLag = this.enemyHp;
    this.drawHpBars();
  }

  /** Верхние HP-полосы игрока и врага + бейджи-щиты у внешних краёв. */
  private drawHpBars(): void {
    if (!this.hpGraphics || !this.hud) return;
    const L = this.hud;
    const g = this.hpGraphics;
    g.clear();
    this.drawHpBar(
      g,
      L.hpLeftX,
      L.hpBarY,
      this.playerHp,
      this.playerHpLag,
      this.playerMaxHp,
      true,
      UI.hpPlayer,
      UI.hpPlayerLight,
    );
    this.drawHpBar(
      g,
      L.hpRightX,
      L.hpBarY,
      this.enemyHp,
      this.enemyHpLag,
      this.enemyMaxHp,
      false,
      UI.hpEnemy,
      UI.hpEnemyLight,
    );
    this.drawShieldBadge(g, L.hpBadgeLeftX, L.hpBadgeY, UI.hpPlayer, UI.hpPlayerLight);
    this.drawShieldBadge(g, L.hpBadgeRightX, L.hpBadgeY, UI.hpEnemy, UI.hpEnemyLight);
    if (!this.isPvp && this.meta && this.metaPlayerShield > 0) {
      this.drawActiveShieldOverlay(g, L);
    }
  }

  /** Голубая светящаяся рамка HP-полосы игрока, пока активен щит (Генерал Титан). */
  private drawActiveShieldOverlay(g: Phaser.GameObjects.Graphics, L: HudLayout): void {
    const pad = Math.max(2, 2 * L.scale);
    const radius = L.hpBarRadius + pad;
    g.lineStyle(Math.max(2, 2.5 * L.scale), 0x38bdf8, 0.35);
    g.strokeRoundedRect(
      L.hpLeftX - pad * 1.8,
      L.hpBarY - pad * 1.8,
      L.hpBarWidth + pad * 3.6,
      L.hpBarHeight + pad * 3.6,
      radius + pad,
    );
    g.lineStyle(Math.max(1.5, 1.8 * L.scale), toPhaserColor(UI.hpPlayerLight), 0.95);
    g.strokeRoundedRect(
      L.hpLeftX - pad,
      L.hpBarY - pad,
      L.hpBarWidth + pad * 2,
      L.hpBarHeight + pad * 2,
      radius,
    );
  }

  /** Одна HP-полоса: подложка, белая полоса урона, цветная заливка с верхним бликом. */
  private drawHpBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    hp: number,
    lag: number,
    maxHp: number,
    fillFromLeft: boolean,
    mainHex: string,
    lightHex: string,
  ): void {
    const L = this.hud;
    const width = L.hpBarWidth;
    const height = L.hpBarHeight;
    const inset = L.hpBarInset;
    const radius = L.hpBarRadius;
    const innerX = x + inset;
    const innerY = y + inset;
    const innerW = width - inset * 2;
    const innerH = height - inset * 2;
    const innerR = Math.max(0, radius - inset);
    const safeMaxHp = Math.max(1, maxHp);
    const hpRatio = Phaser.Math.Clamp(hp / safeMaxHp, 0, 1);
    const lagRatio = Phaser.Math.Clamp(Math.max(hp, lag) / safeMaxHp, 0, 1);
    const hpW = innerW * hpRatio;

    // 1. Тёмная скруглённая подложка и тонкая внутренняя кромка.
    g.fillStyle(toPhaserColor(UI.hpBack), 0.82);
    g.fillRoundedRect(x, y, width, height, radius);
    g.lineStyle(1, 0xffffff, 0.12);
    g.strokeRoundedRect(x + 0.5, y + 0.5, width - 1, height - 1, Math.max(0, radius - 0.5));

    // 2. Белая полупрозрачная «догоняющая» полоса урона до lag (цветная заливка перекроет её до hp).
    if (lagRatio > hpRatio + 0.0001) {
      const lagW = Math.max(2, innerW * lagRatio);
      const lagX = fillFromLeft ? innerX : innerX + innerW - lagW;
      g.fillStyle(toPhaserColor(UI.hpLag), 0.95);
      g.fillRoundedRect(lagX, innerY, lagW, innerH, Math.min(innerR, lagW / 2));
    }

    // 3. Цветная заливка текущего HP с внутренним верхним бликом.
    if (hpW > 0.5) {
      const fillW = Math.max(2, hpW);
      const fillX = fillFromLeft ? innerX : innerX + innerW - fillW;
      const fillR = Math.min(innerR, fillW / 2);
      g.fillStyle(toPhaserColor(mainHex), 1);
      g.fillRoundedRect(fillX, innerY, fillW, innerH, fillR);
      if (fillW > 8) {
        const glossInset = 3;
        const glossW = fillW - glossInset * 2;
        const glossH = Math.max(2, innerH * 0.32);
        g.fillStyle(toPhaserColor(lightHex), 0.6);
        g.fillRoundedRect(
          fillX + glossInset,
          innerY + 2,
          glossW,
          glossH,
          Math.min(Math.max(1, fillR - 2), glossH / 2),
        );
      }
    }
  }

  /** Скруглённый квадратный бейдж у внешнего края HP-полосы с белым силуэтом щита. */
  private drawShieldBadge(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    mainHex: string,
    lightHex: string,
  ): void {
    const r = this.hud.hpBadgeRadius;
    const radius = Math.min(6, r);
    const innerR = Math.max(0, radius - 1.5);
    const main = toPhaserColor(mainHex);
    const light = toPhaserColor(lightHex);

    g.fillStyle(toPhaserColor(UI.hpBack), 0.9);
    g.fillRoundedRect(cx - r, cy - r, r * 2, r * 2, radius);
    g.fillStyle(main, 1);
    g.fillRoundedRect(cx - r + 2.5, cy - r + 2.5, (r - 2.5) * 2, (r - 2.5) * 2, innerR);
    g.fillStyle(light, 0.45);
    const glossW = Math.max(2, (r - 6) * 2);
    g.fillRoundedRect(
      cx - glossW / 2,
      cy - r + 5,
      glossW,
      Math.max(2, (r - 5) * 0.5),
      Math.max(1, radius - 2),
    );
    g.lineStyle(1.5, light, 0.75);
    g.strokeRoundedRect(cx - r + 2.5, cy - r + 2.5, (r - 2.5) * 2, (r - 2.5) * 2, innerR);

    // Белый силуэт щита с маленьким цветным крестом внутри.
    const s = r * 0.5;
    const shield = [
      new Phaser.Math.Vector2(cx, cy - s * 1.08),
      new Phaser.Math.Vector2(cx + s * 0.86, cy - s * 0.72),
      new Phaser.Math.Vector2(cx + s * 0.86, cy + s * 0.12),
      new Phaser.Math.Vector2(cx + s * 0.56, cy + s * 0.74),
      new Phaser.Math.Vector2(cx, cy + s * 1.1),
      new Phaser.Math.Vector2(cx - s * 0.56, cy + s * 0.74),
      new Phaser.Math.Vector2(cx - s * 0.86, cy + s * 0.12),
      new Phaser.Math.Vector2(cx - s * 0.86, cy - s * 0.72),
    ];
    g.fillStyle(0xffffff, 0.96);
    g.fillPoints(shield, true);
    const arm = s * 0.5;
    const armT = s * 0.24;
    const offsetY = cy - s * 0.06;
    g.fillStyle(main, 1);
    g.fillRect(cx - armT / 2, offsetY - arm / 2, armT, arm);
    g.fillRect(cx - arm / 2, offsetY - armT / 2, arm, armT);
  }

  /** Ставит статус HUD через провайдер текста, чтобы пересобирать его при смене языка. */
  private setStatus(resolver: () => string): void {
    this.statusResolver = resolver;
    this.updateStatus(resolver());
  }

  /** Перерисовывает статус из последнего провайдера (resize/смена языка). */
  private refreshStatus(): void {
    if (!this.statusText) return;
    if (this.statusResolver) {
      this.updateStatus(this.statusResolver());
    } else {
      this.updateStatus(this.statusText.text);
    }
  }

  private updateStatus(text: string): void {
    this.statusText.setText(text);
    if (this.isPvp) {
      this.statusText.setColor(
        this.turn.activeSide === 'player' ? PVP_COLORS.p1Css : PVP_COLORS.p2Css,
      );
    } else {
      this.statusText.setColor(UI.textLight);
    }
    // Длинные статусы (например, отступление) ужимаем по ширине центральной таблетки.
    const L = this.hud;
    const maxWidth = Math.max(1, L.centerPillWidth - L.statusHorizontalPadding);
    this.statusText.setFontSize(L.statusSize);
    const width = this.statusText.width;
    const scale = width > maxWidth ? maxWidth / width : 1;
    this.statusText.setFontSize(Math.max(L.statusMinSize, Math.round(L.statusSize * scale)));
  }

  /** Подписи HP-полос: в PvP — ИГРОК 1/2 в цветах сторон, в кампании — ВЫ/ПРОТИВНИК. */
  private applyPvpTextStyles(): void {
    if (!this.hudReady || !this.hpLabelLeftText || !this.hpLabelRightText) return;
    if (this.isPvp) {
      this.hpLabelLeftText.setText(tr('ИГРОК 1', 'PLAYER 1')).setColor(PVP_COLORS.p1Css);
      this.hpLabelRightText.setText(tr('ИГРОК 2', 'PLAYER 2')).setColor(PVP_COLORS.p2Css);
    } else {
      this.hpLabelLeftText.setText(tr('ВЫ', 'YOU')).setColor(UI.textMuted);
      this.hpLabelRightText
        .setText(tr('ПРОТИВНИК', 'ENEMY'))
        .setColor(UI.textMuted);
    }
  }

  /** Квадратные индикаторы побед серии в центральной плашке статуса (PvP). */
  private updatePvpSeriesHud(): void {
    const g = this.pvpSeriesGraphics;
    if (!g || !this.hud) return;
    g.clear();
    if (!this.isPvp || !this.hudReady) return;
    const config = this.pvpConfig;
    if (!config) return;
    const L = this.hud;
    const needed = getPvpWinsNeeded(config.bestOf);
    const size = Math.max(4, PVP_HUD_FX.seriesChipSize * L.scale);
    const gap = Math.max(1.5, PVP_HUD_FX.seriesChipGap * L.scale);
    const inset = Math.max(2, PVP_HUD_FX.seriesChipBottomInset * L.scale);
    const sepW = Math.max(8, PVP_HUD_FX.seriesSeparatorWidth * L.scale);
    const sideW = needed * size + Math.max(0, needed - 1) * gap;
    const totalW = sideW * 2 + sepW;
    const startX = L.centerX - totalW / 2;
    const centerY = L.centerPillY + L.centerPillHeight / 2 - inset - size / 2;
    const radius = Math.max(1, size * 0.25);

    const drawSide = (originX: number, score: number, colorCss: string): void => {
      const filledColor = toPhaserColor(colorCss);
      for (let i = 0; i < needed; i += 1) {
        const chipX = originX + i * (size + gap);
        const chipY = centerY - size / 2;
        if (i < score) {
          g.fillStyle(filledColor, 1);
          g.fillRoundedRect(chipX, chipY, size, size, radius);
        } else {
          g.fillStyle(toPhaserColor(UI.panelEdge), 0.95);
          g.fillRoundedRect(chipX, chipY, size, size, radius);
          g.lineStyle(1, 0xffffff, 0.16);
          g.strokeRoundedRect(chipX + 0.5, chipY + 0.5, size - 1, size - 1, Math.max(0, radius - 0.5));
        }
      }
    };
    drawSide(startX, this.pvpSeriesScore.p1, PVP_COLORS.p1Css);
    drawSide(startX + sideW + sepW, this.pvpSeriesScore.p2, PVP_COLORS.p2Css);

    const sepX = startX + sideW + sepW / 2;
    const sepH = Math.max(1.5, 2 * L.scale);
    g.fillStyle(toPhaserColor(UI.textMuted), 0.7);
    g.fillRoundedRect(sepX - sepW * 0.32, centerY - sepH / 2, sepW * 0.64, sepH, sepH / 2);
  }

  /** Мировые маркеры P1/P2 над танками (PvP, в т.ч. зеркальные танки). */
  private createPvpMarkers(): void {
    this.pvpMarkersGraphics?.destroy();
    this.pvpMarkersGraphics = null;
    this.pvpMarkerP1Text?.destroy();
    this.pvpMarkerP1Text = null;
    this.pvpMarkerP2Text?.destroy();
    this.pvpMarkerP2Text = null;
    if (!this.isPvp) return;
    this.pvpMarkersGraphics = this.add.graphics().setDepth(DEPTH.OVERLAY_FX);
    const makeLabel = (label: string, colorCss: string): Phaser.GameObjects.Text =>
      this.add
        .text(0, 0, label, textStyle(PVP_HUD_FX.markerTextSize, colorCss, {
          stroke: PVP_HUD_FX.markerStroke,
          strokeThickness: PVP_HUD_FX.markerTextStroke,
        }))
        .setOrigin(0.5, 1)
        .setDepth(DEPTH.OVERLAY_FX + 1)
        .setResolution(this.desiredWorldTextResolution())
        .setVisible(false);
    this.pvpMarkerP1Text = makeLabel('P1', PVP_COLORS.p1Css);
    this.pvpMarkerP2Text = makeLabel('P2', PVP_COLORS.p2Css);
  }

  /** Каждый кадр перерисовывает треугольники и подписи P1/P2 над живыми танками. */
  private drawPvpTankMarkers(): void {
    if (!this.isPvp) {
      this.pvpMarkerP1Text?.setVisible(false);
      this.pvpMarkerP2Text?.setVisible(false);
      return;
    }
    const g = this.pvpMarkersGraphics;
    if (!g) return;
    g.clear();
    const half = PVP_HUD_FX.markerTriangleHalf;
    const height = PVP_HUD_FX.markerTriangleHeight;
    for (const side of ['player', 'enemy'] as const) {
      const tank = this.getTank(side);
      const label = side === 'player' ? this.pvpMarkerP1Text : this.pvpMarkerP2Text;
      const visible =
        tank.root.visible && this.getTankHp(side) > 0 && !this.tankDestruction[side].started;
      if (!visible) {
        label?.setVisible(false);
        continue;
      }
      const color = toPhaserColor(
        side === 'player' ? PVP_COLORS.p1Css : PVP_COLORS.p2Css,
      );
      const x = tank.root.x;
      const triTop = tank.root.y - PVP_HUD_FX.markerOffsetY - height;
      const tip = triTop + height;
      g.fillStyle(color, 0.96);
      g.fillTriangle(x - half, triTop, x + half, triTop, x, tip);
      g.lineStyle(1.5, toPhaserColor(PVP_HUD_FX.markerStroke), 0.85);
      g.lineBetween(x - half, triTop, x + half, triTop);
      g.lineBetween(x + half, triTop, x, tip);
      g.lineBetween(x, tip, x - half, triTop);
      if (label) {
        label.setPosition(x, triTop - 2).setVisible(true);
      }
    }
  }

  /** Показывает баннер хода/раунда в центре экрана (не блокирует ввод). */
  private showPvpBanner(text: string, colorCss: string, durationMs: number): void {
    if (
      !this.isPvp ||
      !this.pvpBannerRoot ||
      !this.pvpBannerText ||
      !this.pvpBannerGraphics
    ) {
      return;
    }
    const duration =
      Number.isFinite(durationMs) && durationMs > 0 ? durationMs : PVP_TUNING.turnBannerMs;
    this.pvpBannerState = {
      text,
      colorCss,
      durationMs: duration,
      elapsedMs: 0,
    };
    this.pvpBannerText.setText(text);
    this.pvpBannerRoot.setVisible(true);
    this.pvpBannerRoot.setAlpha(0);
    this.hudRoot?.bringToTop(this.pvpBannerRoot);
    this.drawPvpBannerFrame();
  }

  private showPvpTurnBanner(side: TurnSide): void {
    const text =
      side === 'player'
        ? tr('ХОД ИГРОКА 1', 'PLAYER 1 TURN')
        : tr('ХОД ИГРОКА 2', 'PLAYER 2 TURN');
    this.showPvpBanner(
      text,
      side === 'player' ? PVP_COLORS.p1Css : PVP_COLORS.p2Css,
      PVP_TUNING.turnBannerMs,
    );
  }

  private hidePvpBanner(): void {
    this.pvpBannerState = null;
    if (this.pvpBannerRoot) {
      this.pvpBannerRoot.setVisible(false).setAlpha(1).setScale(1);
    }
  }

  private updatePvpBanner(deltaMs: number): void {
    const state = this.pvpBannerState;
    if (!state || !this.pvpBannerRoot) return;
    state.elapsedMs += deltaMs;
    if (state.elapsedMs >= state.durationMs) {
      this.hidePvpBanner();
      return;
    }
    this.drawPvpBannerFrame();
  }

  /** Перерисовывает фон/текст баннера и лёгкую анимацию появления/скрытия. */
  private drawPvpBannerFrame(): void {
    const state = this.pvpBannerState;
    const root = this.pvpBannerRoot;
    const g = this.pvpBannerGraphics;
    const text = this.pvpBannerText;
    const L = this.hud;
    if (!state || !root || !g || !text || !L || !this.hudReady) return;
    const uiScale = Math.max(0.65, Math.min(1.5, L.scale));
    const fontSize = Math.max(16, Math.round(PVP_HUD_FX.bannerFontSize * uiScale));
    text.setText(state.text);
    text.setFontSize(fontSize);
    const padX = PVP_HUD_FX.bannerPaddingX * uiScale;
    const padY = PVP_HUD_FX.bannerPaddingY * uiScale;
    const width = Math.max(220 * uiScale, text.width + padX * 2);
    const height = Math.max(52 * uiScale, fontSize * 1.25 + padY * 2);
    const radius = Math.min(PVP_HUD_FX.bannerRadius * uiScale, height / 2);

    const fadeIn = Math.min(
      1,
      state.elapsedMs / Math.max(1, PVP_HUD_FX.bannerFadeInMs),
    );
    const remaining = Math.max(0, state.durationMs - state.elapsedMs);
    const fadeOut = Math.min(
      1,
      remaining / Math.max(1, PVP_HUD_FX.bannerFadeOutMs),
    );
    const easedIn = easeOutCubic(fadeIn);
    root.setPosition(
      L.cssWidth / 2,
      L.cssHeight * PVP_HUD_FX.bannerYRatio - (1 - easedIn) * 10 * uiScale,
    );
    root.setScale(0.92 + 0.08 * easedIn);
    root.setAlpha(Math.min(easedIn, fadeOut));

    const color = toPhaserColor(state.colorCss);
    g.clear();
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-width / 2, -height / 2 + 5 * uiScale, width, height, radius);
    g.fillStyle(color, 0.95);
    g.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
    g.fillStyle(0xffffff, 0.14);
    g.fillRoundedRect(
      -width / 2 + 4 * uiScale,
      -height / 2 + 3 * uiScale,
      width - 8 * uiScale,
      Math.max(2, height * 0.32),
      Math.max(2, radius - 3 * uiScale),
    );
    g.lineStyle(Math.max(1.5, 2 * uiScale), 0xffffff, 0.4);
    g.strokeRoundedRect(
      -width / 2 + 1,
      -height / 2 + 1,
      width - 2,
      height - 2,
      Math.max(0, radius - 1),
    );
    text.setPosition(0, 0);
    text.setColor('#ffffff');
    text.setStroke(
      PVP_HUD_FX.markerStroke,
      Math.max(2, Math.round(3 * uiScale)),
    );
  }

  /** Обновляет подпись/стиль HUD-ветра и перерисовывает индикатор (смена ветра, resize). */
  private updateWindHud(): void {
    this.background?.setWind(this.wind);
    if (!this.hudReady || !this.windGraphics || !this.windText || !this.hud) return;
    const L = this.hud;
    const visual = resolveWindVisual(this.wind);
    this.windText.setPosition(L.windCenterX, L.windTextY);
    this.windText.setFontSize(L.windTextSize);
    this.windText.setColor(UI.textLight);
    this.windText.setAlpha(visual.tier === 'calm' ? WIND_HUD.calmTextAlpha : 1);
    this.windText.setStroke(
      WIND_HUD.textStroke,
      Math.max(2, Math.round(WIND_HUD.textStrokeThickness * L.scale)),
    );
    this.windText.setText(visual.label);
    this.drawWindHudFrame();
  }

  /** Непрерывная анимация HUD-ветра по реальному delta кадра (не зависит от hitstop/slow-mo). */
  private updateWindAnimation(deltaMs: number): void {
    if (!this.hudReady || !this.windGraphics || !this.windText || !this.hud) return;
    const visual = resolveWindVisual(this.wind);
    if (visual.cycleMs <= 0) return;
    const safeDelta = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
    if (safeDelta <= 0) return;
    this.windAnimMs = (this.windAnimMs + safeDelta) % visual.cycleMs;
    this.drawWindHudFrame();
  }

  /** Полный кадр индикатора ветра: капсула, шевроны/потоки, подпись и вибрация шторма. */
  private drawWindHudFrame(): void {
    const g = this.windGraphics;
    const L = this.hud;
    if (!g || !L || !this.windText) return;
    const visual = resolveWindVisual(this.wind);
    const s = L.scale;
    const cycleMs = visual.cycleMs;
    const phase = cycleMs > 0 ? (this.windAnimMs % cycleMs) / cycleMs : 0;
    let shakeX = 0;
    if (visual.shakePx > 0 && cycleMs > 0) {
      const wave = Math.sin(
        (this.windAnimMs / cycleMs) * Math.PI * 2 * WIND_HUD.shakeWavesPerCycle,
      );
      shakeX = wave * visual.shakePx * s;
    }

    const width = L.windBarWidth;
    const height = L.windBarHeight;
    const x = L.windCenterX - width / 2 + shakeX;
    const y = L.windBarY;
    const midY = y + height / 2;

    g.clear();
    // Тёмная полупрозрачная капсула (Dark Scrim) со скруглением 8 design px.
    g.fillStyle(HUD_SCRIM_COLOR, HUD_SCRIM_ALPHA);
    g.fillRoundedRect(x, y, width, height, L.windBarRadius);

    if (visual.glowAlpha > 0) {
      const inset = Math.max(0.5, WIND_HUD.glowInset * s);
      const glowWidth = Math.max(1, width - inset * 2);
      const glowHeight = Math.max(1, height - inset * 2);
      g.lineStyle(
        Math.max(1, WIND_HUD.glowLineWidth * s),
        WIND_HUD.glowColor,
        visual.glowAlpha,
      );
      g.strokeRoundedRect(
        x + inset,
        y + inset,
        glowWidth,
        glowHeight,
        Math.max(0, L.windBarRadius - inset),
      );
    }

    if (visual.tier === 'calm') {
      this.drawCalmWindIcon(g, x, midY, s);
    } else {
      this.drawWindStreaks(g, visual, phase, x, y, width, height, s);
      this.drawWindChevrons(g, visual, phase, x, width, midY, s);
    }

    this.windText.setPosition(L.windCenterX + shakeX, L.windTextY);
  }

  /** Тусклая статичная иконка ветра слева в капсуле при штиле. */
  private drawCalmWindIcon(
    g: Phaser.GameObjects.Graphics,
    capsuleX: number,
    midY: number,
    scale: number,
  ): void {
    const startX = capsuleX + WIND_HUD.calmIconOffsetX * scale;
    g.lineStyle(
      Math.max(1, WIND_HUD.calmIconLineWidth * scale),
      WIND_HUD.calmIconColor,
      WIND_HUD.calmIconAlpha,
    );
    WIND_HUD.calmIconRowOffsets.forEach((rowOffset, index) => {
      const lineY = midY + rowOffset * scale;
      const length = WIND_HUD.calmIconLengths[index] * scale;
      g.lineBetween(startX, lineY, startX + length, lineY);
    });
  }

  /** Плавное затухание у краёв капсулы: появление с одного края и исчезание у другого. */
  private windEdgeFade(t: number, fraction: number): number {
    const fadeIn = smoothStep01(t / fraction);
    const fadeOut = smoothStep01((1 - t) / fraction);
    return fadeIn * fadeOut;
  }

  /** Тонкие линии потока, бегущие в сторону ветра. */
  private drawWindStreaks(
    g: Phaser.GameObjects.Graphics,
    visual: WindVisual,
    phase: number,
    x: number,
    y: number,
    width: number,
    height: number,
    scale: number,
  ): void {
    const count = Math.min(visual.streakCount, WIND_HUD.streakLaneFractions.length);
    if (count <= 0 || visual.direction === 0) return;
    const pad = WIND_HUD.paddingX * scale;
    const left = x + pad;
    const right = x + width - pad;
    const travel = Math.max(1, right - left);
    const edgeInset = Math.max(2, 4 * scale);
    const minX = x + edgeInset;
    const maxX = x + width - edgeInset;
    const midY = y + height / 2;
    const lineWidth = Math.max(1, WIND_HUD.streakLineHeight * scale);
    const lengthRange = WIND_HUD.streakMaxLengthFactor - WIND_HUD.streakMinLengthFactor;

    for (let i = 0; i < count; i += 1) {
      const t = ((phase + (i + 0.35) / count) % 1 + 1) % 1;
      const fade = this.windEdgeFade(t, WIND_HUD.streakFadeFraction);
      if (fade <= 0.001) continue;
      const laneY = midY + WIND_HUD.streakLaneFractions[i] * height * 0.36;
      const lengthFactor =
        WIND_HUD.streakMinLengthFactor + lengthRange * ((i % 3) / 2);
      const length = Math.max(2, travel * lengthFactor);
      const head = left + visual.direction * t * travel;
      const tail = head - visual.direction * length;
      const fromX = Math.min(maxX, Math.max(minX, Math.min(tail, head)));
      const toX = Math.min(maxX, Math.max(minX, Math.max(tail, head)));
      if (toX - fromX <= 0.5) continue;
      g.lineStyle(lineWidth, WIND_HUD.streakColor, visual.streakAlpha * fade);
      g.lineBetween(fromX, laneY, toX, laneY);
    }
  }

  /** Угловатые шевроны «>»/«<», бегущие в сторону ветра с затуханием у краёв. */
  private drawWindChevrons(
    g: Phaser.GameObjects.Graphics,
    visual: WindVisual,
    phase: number,
    x: number,
    width: number,
    midY: number,
    scale: number,
  ): void {
    const count = visual.chevronCount;
    if (count <= 0 || visual.direction === 0) return;
    const pad = WIND_HUD.paddingX * scale;
    const left = x + pad;
    const right = x + width - pad;
    const travel = Math.max(1, right - left);
    const halfH = WIND_HUD.chevronHalfHeight * scale;
    const halfW = WIND_HUD.chevronHalfWidth * scale;
    const lineWidth = Math.max(1, WIND_HUD.chevronLineWidth * scale);
    const dir = visual.direction;

    for (let i = 0; i < count; i += 1) {
      const t = ((phase + i / count) % 1 + 1) % 1;
      const fade = this.windEdgeFade(t, WIND_HUD.chevronFadeFraction);
      if (fade <= 0.001) continue;
      const px = left + dir * t * travel;
      g.lineStyle(lineWidth, WIND_HUD.chevronColor, visual.chevronAlpha * fade);
      g.lineBetween(px - dir * halfW, midY - halfH, px + dir * halfW, midY);
      g.lineBetween(px + dir * halfW, midY, px - dir * halfW, midY + halfH);
    }
  }

  /** Перерисовывает запас топлива; вызывается при изменении топлива, resize и начале хода. */
  private updateFuelHud(): void {
    const g = this.fuelGraphics;
    const L = this.hud;
    if (!g || !L) return;

    const side = this.getControlledSide();
    const fuel = Math.max(0, this.getSideFuel(side));
    const maxFuel = Math.max(1, this.getSideMaxFuel(side));
    const ratio = Phaser.Math.Clamp(fuel / maxFuel, 0, 1);

    g.clear();

    // На сенсоре тонкий кант отделяет тёмную полупрозрачную панель топлива от поля.
    if (L.touchControls) {
      const plateLeft = L.fuelPillX - L.fuelPillWidth / 2;
      const plateTop = L.fuelY - L.fuelHeight / 2;
      const plateRadius = Math.max(
        1,
        Math.min(L.fuelPillRadius, L.fuelHeight / 2, L.fuelPillWidth / 2),
      );
      g.lineStyle(1, 0xffffff, 0.16);
      g.strokeRoundedRect(
        plateLeft + 0.5,
        plateTop + 0.5,
        Math.max(1, L.fuelPillWidth - 1),
        Math.max(1, L.fuelHeight - 1),
        plateRadius,
      );
    }

    // Тёмная плитка под иконкой топлива — как плитка иконки оружия.
    g.fillStyle(HUD_SCRIM_COLOR, 0.45);
    g.fillRoundedRect(
      L.fuelIconTileX - L.fuelIconTileSize / 2,
      L.fuelIconTileY - L.fuelIconTileSize / 2,
      L.fuelIconTileSize,
      L.fuelIconTileSize,
      Math.min(L.fuelIconTileRadius, L.fuelIconTileSize / 2),
    );

    // Тёмный трек шкалы.
    const barX = L.fuelBarX;
    const barY = L.fuelBarY - L.fuelBarHeight / 2;
    const barWidth = Math.max(1, L.fuelBarWidth);
    const barHeight = L.fuelBarHeight;
    const barRadius = Math.min(L.fuelBarRadius, barHeight / 2, barWidth / 2);
    g.fillStyle(toPhaserColor(UI.fuelTrack), 0.82);
    g.fillRoundedRect(barX, barY, barWidth, barHeight, barRadius);

    if (ratio > 0) {
      const fillW = Math.min(barWidth, Math.max(barHeight, barWidth * ratio));
      const fillRadius = Math.min(barRadius, fillW / 2);
      const baseColor = this.fuelBarColorAt(ratio);
      const topColor = mixHexColor(baseColor, 0xffffff, FUEL_HUD.fillTopLightMix);
      const bottomColor = mixHexColor(baseColor, 0x000000, FUEL_HUD.fillBottomDarkMix);
      g.fillStyle(bottomColor, 1);
      g.fillGradientStyle(topColor, topColor, bottomColor, bottomColor, 1, 1, 1, 1);
      g.fillRoundedRect(barX, barY, fillW, barHeight, fillRadius);

      // Верхний блик заполненной части шкалы.
      const glossInset = Math.min(3, Math.max(1, fillW * 0.08));
      const glossW = fillW - glossInset * 2;
      const glossH = Math.max(2, barHeight * FUEL_HUD.glossHeightRatio);
      if (glossW > 2) {
        g.fillStyle(0xffffff, FUEL_HUD.glossAlpha);
        g.fillRoundedRect(
          barX + glossInset,
          barY + Math.max(1.5, barHeight * 0.14),
          glossW,
          glossH,
          Math.min(glossH / 2, fillRadius),
        );
      }
    }

    if (this.fuelValueText) {
      this.fuelValueText.setText(String(Math.ceil(fuel)));
    }
    if (this.fuelLabelText) {
      this.fuelLabelText.setVisible(!L.fuelCompact);
    }
  }

  /** Цвет шкалы топлива: зелёный → янтарный → красный непрерывно по доле остатка. */
  private fuelBarColorAt(ratio: number): number {
    const t = Phaser.Math.Clamp(ratio, 0, 1);
    const high = toPhaserColor(UI.fuelHigh);
    const mid = toPhaserColor(UI.fuelMid);
    const low = toPhaserColor(UI.fuelLow);
    if (t >= FUEL_HUD.greenRatio) return high;
    if (t >= FUEL_HUD.amberRatio) {
      const k =
        (t - FUEL_HUD.amberRatio) / (FUEL_HUD.greenRatio - FUEL_HUD.amberRatio);
      return mixHexColor(mid, high, k);
    }
    const k =
      (t - FUEL_HUD.redRatio) / (FUEL_HUD.amberRatio - FUEL_HUD.redRatio);
    return mixHexColor(low, mid, Phaser.Math.Clamp(k, 0, 1));
  }
}
