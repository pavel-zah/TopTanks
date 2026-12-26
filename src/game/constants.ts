// Все игровые числа TopTanks собраны здесь, чтобы правила было легко менять.

import { BASE_BOT_HP, DAMAGE_SCALE, FLAT_HEAL_SCALE } from '../meta/config/balance.ts';
import type { BotArchetype } from './configs/types.ts';

export const GAME = {
  width: 960,
  height: 640,
  title: 'TopTanks',
} as const;

// Компактный мир боя: камера показывает окно CAMERA_VIEW.width (1280) логических px
// и скроллится по WORLD_WIDTH всего на 220 px. При стартовых позициях оба танка
// (визуальный радиус ~50 px) всегда целиком в кадре: общая видимая полоса при любом
// клэмпе камеры = [WORLD_WIDTH - 1280, 1280] = [220, 1280], а танки занимают
// [250, 350] и [1150, 1250] — по 30 px запаса с каждой стороны.
export const WORLD_WIDTH = 1500;
export const CAMERA_VIEW = {
  width: 1280,
  height: GAME.height,
} as const;
export const VIEW_WIDTH = CAMERA_VIEW.width;

export const COLORS = {
  sky: 0x8fd6d0,
  skyLight: 0xc9efdf,
  sun: 0xfff0b5,
  duneFar: 0x7fc0b3,
  duneMid: 0x5aa99a,
  terrain: 0xd39a5d,
  terrainLight: 0xe4b77d,
  terrainDark: 0xb87a43,
  terrainEdge: 0x6f4a2f,
  rock: 0x4d5d66,
  rockLight: 0x687c85,
  rockDark: 0x3b4951,
  acid: 0x3fcf95,
  acidDark: 0x2b9b72,
  acidLine: 0xd9ffe9,
  barrel: 0xc94c3a,
  barrelDark: 0x7e2d22,
  barrelBand: 0xffd166,
  ink: 0x12303a,
  panel: 0x12303a,
  panelLight: 0x1d4a55,
  cream: 0xfff4dc,
  player: 0x1f9d8b,
  playerAccent: 0x9fe3d3,
  enemy: 0xd95d39,
  enemyAccent: 0xffc08a,
  projectile: 0xffd166,
  grenadeProjectile: 0x9be564,
  tracer: 0xfff4dc,
  // Ящики, парашют, символы типов, лазерный прицел и лечение (срез 7).
  crateBody: 0xe0a84a,
  crateDark: 0x8a5a2b,
  crateBand: 0xfff4dc,
  crateCanopy: 0xff7a59,
  crateCanopyLight: 0xffb199,
  crateRope: 0x12303a,
  crateMedkit: 0x2fbf71,
  crateWeapon: 0xe2573e,
  crateUtility: 0x4aa7e8,
  crateSymbol: 0xfff4dc,
  laserSight: 0xff4d6d,
  // Визуал цепочки хода ИИ (срез 8): бейдж оружия и шкала силы над танком врага.
  botBadge: 0x1d4a55,
  botPower: 0xffb703,
  botPowerBack: 0x0a2027,
  explosion: 0xffb703,
  damage: 0xfff4dc,
  fireButton: 0xffb703,
  fireButtonDisabled: 0x6b7f82,
  hpPlayer: 0x19a89d,
  hpEnemy: 0xe2573e,
  hpBack: 0x0a2027,
  trajectory: 0xfff4dc,
  // Срез 9: «призрак» прошлого выстрела и предупреждение таймера хода.
  ghostAim: 0x1f9d8b,
  ghostAimTick: 0xfff4dc,
  timerWarn: 0xe2573e,
  white: 0xffffff,
} as const;

export const TERRAIN = {
  cellSize: 4,
  baseline: 505,
  minHeight: 190,
  maxHeight: 610,
  craterRadius: 64,
  // Ниже rockTopY — неразрушаемый камень, ниже acidTopY — смертельная зона кислоты.
  rockTopY: 596,
  acidTopY: 616,
  // Форма стартового ландшафта на всю ширину мира: холмы под танками (TANK.playerX/enemyX),
  // центральная возвышенность между ними и волна.
  leftHillX: 300,
  leftHillHeight: 86,
  leftHillWidth: 190,
  rightHillX: 1200,
  rightHillHeight: 84,
  rightHillWidth: 200,
  middleBumpX: 750,
  middleBumpHeight: 34,
  middleBumpWidth: 220,
  waveAmplitude: 7,
  waveLength: 140,
} as const;

// Параметры отрисовки 2D-рельефа (используются только во view/TerrainRenderer.ts).
export const TERRAIN_RENDER = {
  textureKey: 'terrain-mask',
  underlayTextureKey: 'terrain-underlay',
  depth: 1,
  surfaceEdgeHeight: 1,
  rockEdgeHeight: 2,
  waterlineHeight: 3,
  acidDeepOffset: 12,
} as const;

// Запас отрисовки мира за пределами логического поля (px): небо выше y=0 и
// глубина грунта/кислоты ниже GAME.height, чтобы камера и тряска не открывали пустоту.
export const VERTICAL_BLEED = {
  sky: 400,
  ground: 400,
} as const;

// Умное кадрирование камеры по высоте: целевая видимая высота мира (~680 px:
// небо, рельеф и кислота в кадре) и предел при максимальном отдалении (640 + 2×400).
export const CAMERA_FRAMING = {
  targetVisibleWorldHeight: 680,
  maxVisibleWorldHeight: 1440,
} as const;

// Запас подложки-backdrop вокруг видимого окна камеры на время тряски (мир. px).
export const BACKDROP_BLEED = 48;

export const TANK = {
  // Стартовые позиции на компактной карте: дистанция 900 px, оба танка в окне 1280 px
  // при любом допустимом положении камеры (см. комментарий к WORLD_WIDTH).
  playerX: 300,
  enemyX: WORLD_WIDTH - 300,
  // Базовое HP ботов/legacy (8.md §5): согласовано с танками и уроном (TTK 3–4).
  maxHp: BASE_BOT_HP,
  turretPivotY: 30,
  // Длина ствола от пивота башни до конца видимого спрайта ствола 52 px
  // (SpriteFactory SIZE.tankBarrel.w), вместе с barrelTipOffset = 52.
  barrelLength: 48,
  // Смещение дула за конец ствола (используется сценой и планировщиком ИИ).
  barrelTipOffset: 4,
  hitRadius: 28,
  hitOffsetY: 18,
  // Горизонтальный визуальный радиус танка (тень 86 px, ствол по горизонтали ~50 px):
  // используется для гарантии, что танк целиком помещается в окно камеры.
  visualHalfWidth: 50,
} as const;

export const AIM = {
  // Наклон вниз до -30°: при пивоте 30 px и стволе 52 px дуло остаётся ~4 px выше земли.
  minAngle: -30,
  // Хитскан имеет тот же диапазон вниз, чтобы не уступать баллистике.
  minAngleHitscan: -30,
  maxAngle: 85,
  minPower: 15,
  maxPower: 100,
  defaultAngle: 50,
  defaultPower: 50,
  angleSpeed: 42,
  powerSpeed: 48,
  // Плавность сенсорного наведения правым стиком (экспоненциальное ведение, 1/с):
  // угол — постоянная времени ~111 мс, сила — ~91 мс.
  stickAimLerp: 9,
  stickPowerLerp: 11,
  // Предел угловой скорости доводки стиком (град/с): гасит рывки при резком движении пальца.
  stickMaxAngleSpeed: 110,
} as const;

// Дальность под компактную карту 1500 px: при maxSpeed 1000 и gravity 520 полёт
// на 45–55° улетает на ~1700–1900 px (даже со встречным ветром достаёт край карты),
// стартовая дистанция между танками 900 px; на 50°/50% дуга ~950 px.
export const PROJECTILE = {
  gravity: 520,
  minSpeed: 420,
  maxSpeed: 1000,
  radius: 6,
} as const;

// Поведение оружия сверх конфигов: рикошет гранаты, разброс/шаг хитскана, предпросмотр.
export const WEAPON_FX = {
  // Доля скорости, сохраняемая гранатой при отскоке от рельефа.
  grenadeRestitution: 0.55,
  // Дробовик (хитскан): полный разброс лучей в градусах и шаг трассировки в px.
  shotgunSpreadDeg: 3,
  hitscanStep: 2,
  // Трассер выстрела дробовика: толщина линии и время жизни в мс.
  tracerWidth: 2,
  tracerDurationMs: 140,
  // Предпросмотр траектории: шаг полной симуляции (с), видимая доля полёта
  // (начальная дуга) и предел с Разведчиком/Лазерным баллистиком.
  previewStep: 0.05,
  previewSteps: 15,
  previewBaseFraction: 0.3,
  previewMaxFraction: 0.45,
  previewMaxSteps: 240,
  // Предпросмотр хитскана: точка каждые N шагов луча.
  hitscanPreviewDotEvery: 10,
} as const;

// Раскладка кнопок-карточек оружия в нижней правой части HUD (960×640).
export const WEAPON_HUD = {
  cardWidth: 112,
  cardHeight: 54,
  gap: 8,
  rightMargin: 20,
  centerY: GAME.height - 57,
  titleOffsetY: -11,
  ammoOffsetY: 11,
} as const;

// Ветер (ГДД §3.1): сила от −10 (влево) до +10 (вправо).
// Ускорение снаряда по X = wind * accelPerUnit (при 0 физика совпадает с прежней).
export const WIND = {
  min: -10,
  max: 10,
  accelPerUnit: 4,
  // У края карты (в пределах edgeMargin) ветер «наружу» с шансом edgeCenterBiasChance
  // заменяется ветром в сторону центра, чтобы не сдувать выстрелы в пропасть.
  edgeMargin: 140,
  edgeCenterBiasChance: 0.65,
} as const;

// Топливо и движение танка игрока (ГДД §5): запас на ход, скорость и поля карты.
// maxFuel / fuelPerPixel ≈ 150 px пути за ход.
// Поле движения — общая видимая полоса при любом клэмпе камеры
// [WORLD_WIDTH - CAMERA_VIEW.width, CAMERA_VIEW.width] = [220, 1280] с отступом
// на визуальный радиус танка: оба танка остаются в кадре и после перемещений.
export const MOVEMENT = {
  maxFuel: 150,
  speed: 110,
  fuelPerPixel: 1,
  minX: WORLD_WIDTH - CAMERA_VIEW.width + TANK.visualHalfWidth,
  maxX: CAMERA_VIEW.width - TANK.visualHalfWidth,
} as const;

// Виртуальные стики (Спринт 2): мёртвые зоны отклонения ручки как доля радиуса хода.
export const VIRTUAL_STICK = {
  // Прицел (правый стик): внутри мёртвой зоны угол и сила не меняются.
  // 0.20 (≈13 CSS px хода) гасит дрожание пальца у центра и микрорывки прицела.
  deadZone: 0.2,
  // Движение (левый стик): горизонталь влево/вправо срабатывает за пределами мёртвой зоны.
  moveDeadZone: 0.16,
} as const;

// Предпочтения оружия по архетипам ботов (ГДД §8.2, срез 8).
const AI_WEAPON_PREFERENCES: Readonly<Record<BotArchetype, readonly string[]>> = {
  sniper: ['shotgun', 'bazooka', 'grenade'],
  demolitionist: ['bazooka', 'grenade', 'shotgun'],
  loot_hunter: ['bazooka', 'shotgun', 'grenade'],
  aggressor: ['shotgun', 'bazooka', 'grenade'],
};

// ИИ (срез 8): тайминги читаемой цепочки действий (ГДД §8.3, пауза ≥ 0.5 с),
// сетка перебора выстрела и предпочтения оружия архетипов.
export const AI = {
  thinkMs: 650,
  weaponShowMs: 600,
  aimTurnMs: 520,
  powerChargeMs: 560,
  moveEpsilon: 2,
  minAngle: 15,
  maxAngle: 75,
  minPower: 25,
  maxPower: 100,
  angleStep: 3,
  powerStep: 5,
  weaponPreferences: AI_WEAPON_PREFERENCES,
} as const;

// Фаза 2 (ДЗ2): после 3 побед меняются ровно 2 параметра ИИ — точность и урон.
export const AI_PHASE = {
  winsForPhaseTwo: 3,
  phaseTwoAccuracyErrorScale: 0.65,
  phaseTwoDamageMultiplier: 1.3,
} as const;

// Управляемая ошибка прицела и пристрелка после промаха (ГДД §8.1).
export const AI_ERROR = {
  maxAngleErrorDeg: 20,
  maxPowerError: 18,
  maxMissStreak: 4,
  positionResetDistance: 6,
} as const;

// Тайминги фаз хода (мс): отступление после выстрела (ГДД §5) и пауза до экрана результата;
// таймер хода игрока 30 с (ГДД §5: 25–30 с) и подсветка последних секунд.
export const TURN = {
  retreatMs: 3000,
  battleEndDelayMs: 650,
  turnTimeSec: 30,
  timerWarnSec: 5,
} as const;

// Настройки игры (срез 9): ключ хранения в PlatformAdapter и значения по умолчанию.
export const SETTINGS = {
  storageKey: 'toptanks.settings.v1',
  defaults: { music: true, sound: true, shake: true },
} as const;

// HUD таймера хода игрока: только полоса-шкала справа под HP-баром врага (без цифр).
export const TURN_TIMER_HUD = {
  refreshMs: 150,
} as const;

// Кнопка паузы в HUD: справа под таймером хода, не перекрывает ветер/утилиты/карточки.
export const PAUSE_BUTTON_HUD = {
  centerX: GAME.width - 64,
  centerY: 124,
  width: 80,
  height: 28,
  fontSize: 12,
  strokeWidth: 2,
} as const;

// «Призрак» прошлого выстрела (ГДД §10.3): полупрозрачная линия прошлого угла.
export const GHOST_AIM = {
  length: 140,
  alpha: 0.35,
  lineWidth: 2,
  dashLength: 14,
  gapLength: 8,
} as const;

// Компактная шкала силы с отметкой прошлого выстрела рядом с подписью «СИЛА».
export const POWER_GHOST_HUD = {
  barX: 140,
  barY: 555,
  barWidth: 92,
  barHeight: 8,
  fillInset: 2,
  tickWidth: 3,
  tickOverhang: 4,
} as const;

// Тряска камеры при взрывах (отключается настройкой «Тряска экрана»).
export const SCREEN_SHAKE = {
  durationMs: 110,
  intensity: 0.004,
} as const;

// Общие параметры оверлеев (меню, пауза, настройки): толщина рамок и прозрачность подсказок.
export const OVERLAY_UI = {
  panelStrokeWidth: 4,
  buttonStrokeWidth: 3,
  hintAlpha: 0.85,
} as const;

// Стартовое меню (срез 9): панель по центру 960×640.
export const MENU_UI = {
  depth: 50,
  shadeAlpha: 0.78,
  panelWidth: 540,
  panelHeight: 470,
  panelY: GAME.height / 2,
  titleY: 142,
  titleFontSize: 56,
  subtitleY: 196,
  subtitleFontSize: 20,
  infoY: 238,
  infoFontSize: 15,
  buttonWidth: 320,
  primaryButtonHeight: 52,
  secondaryButtonHeight: 44,
  buttonFontSize: 21,
  secondaryButtonFontSize: 18,
  playY: 302,
  restartY: 364,
  settingsY: 364,
  settingsWithRestartY: 426,
  hintY: 512,
  hintFontSize: 14,
} as const;

// Экран паузы (срез 9): «Продолжить / Заново / Настройки / Выход».
export const PAUSE_UI = {
  depth: 60,
  shadeAlpha: 0.68,
  panelWidth: 640,
  panelHeight: 600,
  panelY: GAME.height / 2,
  titleY: 86,
  titleFontSize: 64,
  infoY: 146,
  infoFontSize: 20,
  buttonWidth: 460,
  buttonHeight: 84,
  buttonRadius: 14,
  buttonFontSize: 32,
  resumeY: 210,
  restartY: 304,
  settingsY: 398,
  exitY: 492,
  hintY: 580,
  hintFontSize: 20,
} as const;

// Экран настроек (срез 9): три переключателя в одном месте и кнопка «Назад».
export const SETTINGS_UI = {
  depth: 70,
  shadeAlpha: 0.82,
  panelWidth: 480,
  panelHeight: 470,
  panelY: GAME.height / 2,
  titleY: 148,
  titleFontSize: 40,
  rowWidth: 350,
  rowHeight: 48,
  rowFontSize: 19,
  rowYs: [232, 294, 356],
  backY: 432,
  backWidth: 220,
  backHeight: 46,
  backFontSize: 19,
  hintY: 496,
  hintFontSize: 14,
} as const;

// Физика взрывов (ГДД §3.2) и аркадный отброс (combat_juice.md §3.1):
// радиальная скорость = knockbackForce * velocityScale * затухание (1 в центре → 0 на краю),
// плюс гарантированный подброс вверх (minLift + knockbackForce * liftForceScale) * затухание.
// Затухание считается от max(distance, minSafeDistance), чтобы попадание вплотную/в нижнюю
// кромку не складывало максимальный радиальный импульс с подбросом. Для малых радиусов
// безопасная дистанция ограничена долей minSafeDistanceRadiusRatio от радиуса взрыва.
// Лимиты раздельные: по калибру (базовой силе до PvP-множителя) и по фазе — обычный
// импульс ограничен maxVx/maxUpSpeed/maxSpeed, накопление в воздухе — чуть более
// высокими air-лимитами (падение вниз не ограничивается).
// Подброс 1–2.5 корпусов (44 px): maxUpSpeed 320/365/395 → вершина ~51/67/78 px
// (super 430 → ~92 px, заметно сильнее тяжёлого, но тоже в пределах 2.5 корпусов).
// Лимиты поджаты по реальному рельефу (склон стартового холма добавляет ~50 px к полёту):
// один максимальный импульс любого калибра и super со стартов/центра не выносит за карту
// и оставляет запас >= 40 px от её края; air-лимиты (накопление цепочек/залпов) тоже
// укладываются в карту со старта. С края/пропасти ring-out остаётся возможным.
export const KNOCKBACK = {
  gravity: 1000,
  velocityScale: 0.9,
  minLift: 160,
  liftForceScale: 0.65,
  minSafeDistance: 24,
  minSafeDistanceRadiusRatio: 0.5,
  tierThresholds: {
    mediumAtForce: 500,
    heavyAtForce: 1000,
  },
  limits: {
    light: {
      maxVx: 250,
      maxUpSpeed: 320,
      maxSpeed: 420,
      airMaxVx: 260,
      airMaxUpSpeed: 335,
      airMaxSpeed: 430,
    },
    medium: {
      maxVx: 275,
      maxUpSpeed: 365,
      maxSpeed: 425,
      airMaxVx: 285,
      airMaxUpSpeed: 375,
      airMaxSpeed: 435,
    },
    heavy: {
      maxVx: 285,
      maxUpSpeed: 395,
      maxSpeed: 435,
      airMaxVx: 292,
      airMaxUpSpeed: 410,
      airMaxSpeed: 445,
    },
    super: {
      maxVx: 295,
      maxUpSpeed: 430,
      maxSpeed: 455,
      airMaxVx: 300,
      airMaxUpSpeed: 445,
      airMaxSpeed: 460,
    },
  },
} as const;

// Урон от падения: до порога minDistance (включительно) — 0, выше — пропорционально пути.
export const FALL_DAMAGE = {
  minDistance: 90,
  damagePerPixel: 0.15 * DAMAGE_SCALE,
  minDamage: 5 * DAMAGE_SCALE,
  maxDamage: 40 * DAMAGE_SCALE,
} as const;

// Взрывные бочки (ГДД §3.3, этап 2): позиции на рельефе и профиль взрыва бочки.
export const BARREL = {
  radius: 15,
  width: 24,
  height: 32,
  // Первые две бочки — цепочка (90 px < blastRadius + radius), третья в правой половине карты.
  positions: [
    { x: 620 },
    { x: 710 },
    { x: 1000 },
  ],
  blastRadius: 100,
  damage: 55 * DAMAGE_SCALE,
  splashMaxDamage: 40 * DAMAGE_SCALE,
  splashMinDamage: 10 * DAMAGE_SCALE,
  craterRadius: 80,
  knockbackForce: 1140,
} as const;

// Парашютные ящики и утилиты (ГДД §7, срез 7):
// геометрия/падение под ветром, расписание спавна, типы, награды и профиль взрыва ящика.
export const CRATE = {
  radius: 16,
  width: 28,
  height: 28,
  // Центр ящика стартует выше экрана и опускается вниз.
  spawnY: -30,
  fallSpeed: 70,
  // Снос ветром: при ветре ±10 — ±45 px/s.
  windDriftPerWind: 4.5,
  minX: 70,
  maxX: WORLD_WIDTH - 70,
  spawnMinX: 120,
  spawnMaxX: WORLD_WIDTH - 120,
  pickupRadius: 36,
  // Каждый ход игрока: ходы 1, 3, 5, ...; не больше maxActive живых ящиков.
  firstSpawnTurn: 1,
  spawnIntervalTurns: 2,
  maxActive: 2,
  kindWeights: { medkit: 1, weapon: 1, utility: 1 },
  medkitHeal: 25 * FLAT_HEAL_SCALE,
  // Пул наград оружейного ящика (расширяемый; новых оружий в срезе 7 нет).
  weaponRewards: [{ weaponId: 'shotgun', ammo: 2 }],
  utilityIds: ['damage_x2', 'laser_sight'],
  utilities: {
    damageX2Multiplier: 2,
  },
  // Профиль взрыва ящика (ExplosionProfile из core/weapons.ts).
  blastRadius: 64,
  damage: 25 * DAMAGE_SCALE,
  splashMaxDamage: 20 * DAMAGE_SCALE,
  splashMinDamage: 5 * DAMAGE_SCALE,
  craterRadius: 52,
  knockbackForce: 600,
} as const;

// Визуальные параметры ящиков/утилит (используются только в GameScene).
export const CRATE_FX = {
  depth: 2,
  canopyY: -50,
  canopyWidth: 54,
  canopyHeight: 20,
  ropeWidth: 1.5,
  ropeInset: 5,
  laserWidth: 2,
  laserAlpha: 0.85,
  pickupTextOffsetY: 12,
  pickupTextRise: 44,
  pickupTextDurationMs: 900,
} as const;

// Цвета всплывающего текста подбора (CSS-строки для Phaser.Text).
export const CRATE_TEXT_COLORS = {
  medkit: '#7dffb0',
  weapon: '#ffd166',
  utility: '#a8e6ff',
} as const;

// Поведение ИИ (срез 8): параметры симуляции выстрела, движения по архетипам.
export const AI_BEHAVIOR = {
  // Шаг и предел времени симуляции полёта (≈5.7 с покрывает дальний полёт нового мира,
  // таймер гранаты 3 с и высокую дугу).
  simStepSec: 0.03,
  simMaxSteps: 190,
  // Хитскан не зависит от силы — фиксируем силу для сетки и ошибки прицела.
  hitscanPower: AIM.defaultPower,
  // Сканирование позиций для снайпера и допуск «танк стоит на земле».
  moveScanStep: 6,
  airborneTolerance: 2,
  // Снайпер: вес возвышенности и дистанции до игрока + порог выигрыша (не дёргаться).
  sniperHeightWeight: 1,
  sniperDistanceWeight: 0.35,
  sniperMinGain: 16,
  // Агрессор: не подъезжает ближе этого расстояния к игроку.
  aggressorStopDistance: 130,
  // Охотник за лутом: останавливается внутри радиуса подбора ящика.
  lootStopOffset: CRATE.pickupRadius / 2,
  // Запас хода по умолчанию совпадает с топливом игрока (150 px).
  defaultMoveDistance: MOVEMENT.maxFuel / MOVEMENT.fuelPerPixel,
} as const;

// Визуал читаемой цепочки ИИ (только view/GameScene): бейдж оружия и шкала силы.
export const BOT_FX = {
  depth: 12,
  badgeWidth: 128,
  badgeHeight: 30,
  badgeOffsetY: 112,
  badgeTextSize: 14,
  badgeAccentOffsetX: 20,
  badgeAccentRadius: 6,
  powerWidth: 104,
  powerHeight: 26,
  powerOffsetY: 78,
  powerTextOffsetY: -7,
  powerTextSize: 12,
  powerBarWidth: 92,
  powerBarHeight: 8,
  powerBarOffsetY: 6,
} as const;

// Уникальные механики нового оружия (ТЗ C.2): авиаудары, лёд, огонь, мины,
// залп, самонаводка, бункер-бастер, землетрясение, лазер и миномёт.
// Чистая логика читает эти числа в core/weaponMechanics.ts, сцена — в GameScene.ts.
export const WEAPON_MECHANICS = {
  // Вертикальные удары сверху (авиаудар, огненный шторм, метель, метеор, шквал).
  bombSpawnY: -30,
  bombFallGravity: 780,
  bombInitialVy: 60,
  bombDropIntervalMs: 130,
  // Шаг между точками падения бомб = радиус взрыва × фактор.
  bombSpreadFactor: 0.75,
  bombTargetMinX: 48,
  bombTargetMaxX: WORLD_WIDTH - 48,
  // Максимум выбираемых точек ручного вертикального удара (защита от мусора в конфиге).
  strikeMaxTargets: 8,
  // Симуляция прицела для поиска точки падения авиаудара.
  bombAimStepSec: 0.04,
  bombAimMaxSteps: 220,
  // Провка потолка пещер над точкой удара.
  ceilingScanStep: 2,
  ceilingGapTolerance: 4,
  ceilingMinGap: 8,
  // Минимальный просвет под потолком до кислоты: сплошная колонка без воздуха — не потолок.
  ceilingMinOpeningPx: 32,
  // Залп из ракет и самонаводящаяся ракета.
  salvoSpreadDeg: 8,
  salvoOuterSpeedScale: 0.94,
  homingActivationSec: 0.4,
  homingTurnRateDegPerSec: 150,
  // Заморозка (лёд): доля топлива на следующий ход замороженной стороны.
  freezeFuelMultiplier: 0.5,
  // Горящая зона на земле.
  fireZoneRadiusFactor: 0.8,
  fireZoneDamageFactor: 0.32,
  fireZoneMinDamage: 4 * DAMAGE_SCALE,
  fireZoneFlameSpread: 0.85,
  fireZoneFlameCount: 7,
  // Мины (тяжёлая и морозная).
  mineTriggerRadiusFactor: 0.55,
  mineTriggerRadiusMin: 40,
  mineTriggerRadiusMax: 74,
  mineRestitution: 0.3,
  mineSettleSpeed: 150,
  mineMaxBounces: 2,
  mineLifetimeTurns: 4,
  mineArmedDelayMs: 350,
  mineVisualSize: 26,
  mineVisualOffsetY: 10,
  // Бункер-бастер, метеор, землетрясение, лазер.
  bunkerPierceDistance: 46,
  pierceStepPx: 4,
  bunkerCraterMultiplier: 1.4,
  meteorCraterMultiplier: 1.35,
  earthquakeCraterMultiplier: 1.2,
  earthquakeCollapseOffsets: [-0.72, -0.38, 0.38, 0.72],
  earthquakeCollapseRadiusFactor: 0.42,
  laserCraterMultiplier: 1.7,
  // Навесной миномёт: круче дуга, меньше горизонтальная скорость.
  mortarLiftMultiplier: 1.38,
  mortarForwardMultiplier: 0.78,
} as const;

// Hitstop (combat_juice.md §1): микро-пауза физики/анимаций/партиклов в момент удара.
// Диапазоны по методичке: земля 0–20 мс, прямое/бочка 45 мс, крит/супер/убийство 70–90 мс.
export const HITSTOP = {
  groundMs: 15,
  directMs: 45,
  superWeaponMs: 70,
  critMs: 75,
  lethalMs: 80,
} as const;

// Лёгкое замедление времени при победном выстреле (убийство врага): 0.35 на 250 мс.
export const SLOW_MOTION = {
  scale: 0.35,
  durationMs: 250,
} as const;

// Каскад цепных реакций (combat_juice.md §5.3): пауза между звеньями цепочки, мс.
export const CHAIN_REACTION = {
  delayMs: 150,
} as const;

// Импульс зума камеры при сильном взрыве (combat_juice.md §5.4): 1.0 → 1.04 → 1.0 за 240 мс.
export const CAMERA_ZOOM_IMPULSE = {
  peakScale: 1.04,
  durationMs: 240,
  // Доля длительности на подъём к пику, остальное — плавный возврат к базовому зуму.
  riseFraction: 0.35,
  // Порог «сильного» взрыва по радиусу (бочка 100, тяжёлые калибры 80+).
  minBlastRadius: 80,
} as const;

// Тряска камеры по калибру взрыва (combat_juice.md §5.4): три ступени.
// Порог по радиусу: < standardMinRadius — мелкий выстрел, < heavyMinRadius — стандарт,
// иначе тяжёлый калибр/бочка.
export const CAMERA_SHAKE = {
  standardMinRadius: 46,
  heavyMinRadius: 76,
  light: { intensity: 0.004, durationMs: 120 },
  standard: { intensity: 0.01, durationMs: 200 },
  heavy: { intensity: 0.018, durationMs: 300 },
} as const;

// Умная динамическая камера (ТЗ §1, Спринт 2): тайминги переездов, задержек и зум-обзора,
// скорости мягкого слежения и параметры жестов панорамы.
export const CAMERA_CONTROL = {
  // Плавный переезд к активному танку (начало хода, возврат после взрыва/отступления), мс.
  focusMoveMs: 600,
  // Мягкий возврат к танку при начале прицеливания после ручной панорамы, мс.
  aimReturnMs: 260,
  // Задержка камеры в точке взрыва перед возвратом к танку, мс.
  impactHoldMs: 700,
  // Зум-обзор «вся карта» (ширина WORLD_WIDTH): отъезд, удержание, возврат, мс.
  overviewZoomMs: 300,
  overviewHoldMs: 1000,
  // Экспоненциальное слежение (1/с): за танком, за снарядом и доводка в точке взрыва.
  tankFollowLerpPerSec: 6,
  projectileFollowLerpPerSec: 11,
  holdFocusLerpPerSec: 14,
  // Мёртвая зона слежения за снарядом (мир. px): камера не дёргается на мелких отскоках,
  // но плотнее ведёт снаряд в полёте (меньше отставания и рывков при подлёте к цели).
  projectileDeadZonePx: 28,
  // Ручная панорама драгом по полю: порог начала жеста (CSS px).
  // panButtonSpeedPxPerSec оставлен для совместимости: экранных стрелок панорамы больше нет.
  panDragThresholdCssPx: 6,
  panButtonSpeedPxPerSec: 720,
} as const;

// Hit Flash (combat_juice.md §5.2): белая вспышка танка при получении урона, мс.
export const HIT_FLASH = {
  durationMs: 85,
} as const;

// «Хвост» полученного урона в HP-баре (combat_juice.md §5.2): сгорает за 350 мс.
export const HP_LAG = {
  durationMs: 350,
} as const;
