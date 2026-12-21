// Все игровые числа TopTanks собраны здесь, чтобы правила было легко менять.

export const GAME = {
  width: 960,
  height: 640,
  title: 'TopTanks',
} as const;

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
  explosion: 0xffb703,
  damage: 0xfff4dc,
  fireButton: 0xffb703,
  fireButtonDisabled: 0x6b7f82,
  hpPlayer: 0x19a89d,
  hpEnemy: 0xe2573e,
  hpBack: 0x0a2027,
  trajectory: 0xfff4dc,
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
  // Форма стартового ландшафта: левый/правый холмы, центральная возвышенность и волна.
  leftHillX: 150,
  leftHillHeight: 86,
  leftHillWidth: 135,
  rightHillX: 810,
  rightHillHeight: 84,
  rightHillWidth: 145,
  middleBumpX: 480,
  middleBumpHeight: 34,
  middleBumpWidth: 95,
  waveAmplitude: 7,
  waveLength: 70,
} as const;

// Параметры отрисовки 2D-рельефа (используются только во view/TerrainRenderer.ts).
export const TERRAIN_RENDER = {
  textureKey: 'terrain-mask',
  depth: 1,
  surfaceEdgeHeight: 1,
  rockEdgeHeight: 2,
  waterlineHeight: 3,
  acidDeepOffset: 12,
} as const;

export const TANK = {
  playerX: 150,
  enemyX: 810,
  maxHp: 100,
  turretPivotY: 30,
  barrelLength: 46,
  hitRadius: 28,
  hitOffsetY: 18,
} as const;

export const AIM = {
  minAngle: 5,
  // Дробовик (хитскан) может целиться чуть вниз: враг на старте чуть ниже линии 0°.
  minAngleHitscan: -15,
  maxAngle: 85,
  minPower: 15,
  maxPower: 100,
  defaultAngle: 50,
  defaultPower: 50,
  angleSpeed: 42,
  powerSpeed: 48,
} as const;

export const PROJECTILE = {
  gravity: 520,
  minSpeed: 360,
  maxSpeed: 760,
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
  // Предпросмотр траектории: шаг по времени (с) и число точек.
  previewStep: 0.065,
  previewSteps: 30,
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
// maxFuel / fuelPerPixel ≈ 150 px пути за ход — меньше ширины карты (960 px).
export const MOVEMENT = {
  maxFuel: 150,
  speed: 110,
  fuelPerPixel: 1,
  minX: 36,
  maxX: GAME.width - 36,
} as const;

export const AI = {
  turnDelayMs: 850,
  shotDelayMs: 500,
  accuracy: 0.72,
  minAngle: 15,
  maxAngle: 75,
  minPower: 25,
  maxPower: 100,
  angleStep: 3,
  powerStep: 5,
} as const;

// Тайминги фаз хода (мс): отступление после выстрела (ГДД §5) и пауза до экрана результата.
export const TURN = {
  retreatMs: 3000,
  battleEndDelayMs: 650,
} as const;

// Физика взрывов (ГДД §3.2): гравитация и импульс отбрасывания танков.
// Скорость импульса = knockbackForce * velocityScale * затухание (1 в центре → 0 на краю).
export const KNOCKBACK = {
  gravity: 1000,
  velocityScale: 0.9,
  liftScale: 0.5,
  maxSpeed: 520,
} as const;

// Урон от падения: до порога minDistance (включительно) — 0, выше — пропорционально пути.
export const FALL_DAMAGE = {
  minDistance: 90,
  damagePerPixel: 0.15,
  minDamage: 5,
  maxDamage: 40,
} as const;

// Взрывные бочки (ГДД §3.3, этап 2): позиции на рельефе и профиль взрыва бочки.
export const BARREL = {
  radius: 15,
  width: 24,
  height: 32,
  positions: [
    { x: 330 },
    { x: 390 },
    { x: 690 },
  ],
  blastRadius: 100,
  damage: 55,
  splashMaxDamage: 40,
  splashMinDamage: 10,
  craterRadius: 54,
  knockbackForce: 380,
} as const;
