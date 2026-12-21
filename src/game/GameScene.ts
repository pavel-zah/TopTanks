import Phaser from 'phaser';
import {
  AI,
  AIM,
  BARREL,
  BOT_FX,
  COLORS,
  CRATE,
  CRATE_FX,
  CRATE_TEXT_COLORS,
  GAME,
  GHOST_AIM,
  KNOCKBACK,
  MENU_UI,
  MOVEMENT,
  OVERLAY_UI,
  PAUSE_BUTTON_HUD,
  PAUSE_UI,
  POWER_GHOST_HUD,
  PROJECTILE,
  SCREEN_SHAKE,
  SETTINGS,
  SETTINGS_UI,
  TANK,
  TURN,
  TURN_TIMER_HUD,
  WEAPON_FX,
  WEAPON_HUD,
  WIND,
} from './constants';
import { WEAPONS, getWeaponConfig } from './configs/weapons';
import { BOT_PROFILES, getBotProfile } from './configs/bots';
import { LEVELS } from './configs/levels';
import type { BotProfile, LevelConfig, MechanicFlag, WeaponConfig } from './configs/types';
import {
  computeLaunchVelocity,
  generateWind,
  reflectVelocity,
  stepProjectile,
  windAcceleration,
} from './core/ballistics';
import type { ProjectileMotion } from './core/ballistics';
import {
  chooseBotWeapon,
  createAimCorrectionState,
  getAiPhase,
  getBotMuzzlePoint,
  getEffectiveMissStreak,
  getPhaseDamageMultiplier,
  getPhaseProfile,
  planBotMove,
  planBotShot,
  updateAimCorrection,
} from './core/bot';
import type { AimCorrectionState } from './core/bot';
import {
  collectBarrelChain,
  computeFallDamage,
  computeKnockbackVelocity,
  isRingOut,
} from './core/damage';
import {
  addUtility,
  applyMedkit,
  collectCrateChain,
  expireUtilities,
  findCrateAt,
  getEffectiveGravity,
  getUtilityDamageMultiplier,
  getUtilityExpiry,
  isCratePicked,
  isUtilityActive,
  pickCrateKind,
  pickCrateSpawnX,
  pickUtility,
  pickWeaponReward,
  shouldSpawnCrate,
  stepFallingCrate,
} from './core/crates';
import type { ActiveUtility, CrateKind, UtilityId, WeaponReward } from './core/crates';
import { TerrainMask } from './core/terrainMask';
import { TURN_STATE, TurnStateMachine } from './core/turnState';
import type { TurnSide, TurnState } from './core/turnState';
import { SETTING_KEYS, parseSettings, serializeSettings, toggleSetting } from './core/settings';
import type { GameSettings, SettingKey } from './core/settings';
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
import { TerrainRenderer } from './view/TerrainRenderer';
import { analytics } from './services/AnalyticsService';

// Кэш настроек на время жизни страницы: при рестарте сцены настройки применяются сразу,
// не мигая дефолтами, а затем синхронизируются с PlatformAdapter.load().
let cachedSettings: GameSettings | null = null;

type SceneMode = 'menu' | 'playing' | 'paused' | 'settings';
type SettingsReturnMode = 'menu' | 'paused';

interface UiButton {
  background: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

interface OverlayLayer {
  root: Phaser.GameObjects.Container;
  buttons: Phaser.GameObjects.Rectangle[];
}

interface SettingRowView {
  key: SettingKey;
  title: string;
  background: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

interface LastPlayerShot {
  angle: number;
  power: number;
}

// Короткие подписи утилит для HUD и всплывающего текста подбора.
const UTILITY_HUD_NAMES: Readonly<Record<UtilityId, string>> = {
  damage_x2: '×2 УРОН',
  laser_sight: 'ЛАЗЕР',
  low_gravity: 'НИЗКАЯ ГРАВ.',
};

const UTILITY_PICKUP_NAMES: Readonly<Record<UtilityId, string>> = {
  damage_x2: '×2 УРОН',
  laser_sight: 'ЛАЗЕРНЫЙ ПРИЦЕЛ',
  low_gravity: 'НИЗКАЯ ГРАВИТАЦИЯ',
};

const SETTING_TITLES: Readonly<Record<SettingKey, string>> = {
  music: 'Музыка',
  sound: 'Звук',
  shake: 'Тряска экрана',
};

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: TurnSide;
  weapon: WeaponConfig;
  fuseRemaining: number;
  dot: Phaser.GameObjects.Arc;
}

interface WeaponCardView {
  weapon: WeaponConfig;
  background: Phaser.GameObjects.Rectangle;
  nameText: Phaser.GameObjects.Text;
  ammoText: Phaser.GameObjects.Text;
}

interface TankView {
  root: Phaser.GameObjects.Container;
  turret: Phaser.GameObjects.Container;
  x: number;
  vx: number;
  vy: number;
  airborne: boolean;
  /** Самая высокая (минимальная по Y) точка полёта — от неё считается fall damage. */
  fallPeakY: number;
}

interface BarrelView {
  x: number;
  y: number;
  radius: number;
  alive: boolean;
  root: Phaser.GameObjects.Container;
}

interface CrateView {
  kind: CrateKind;
  utilityId: UtilityId | null;
  weaponReward: WeaponReward | null;
  x: number;
  y: number;
  radius: number;
  alive: boolean;
  landed: boolean;
  root: Phaser.GameObjects.Container;
  canopy: Phaser.GameObjects.Graphics;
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

/**
 * Основная сцена TopTanks: один бой «игрок против ИИ» на разрушаемом рельефе.
 */
export class GameScene extends Phaser.Scene {
  private terrain!: TerrainMask;
  private terrainRenderer!: TerrainRenderer;
  private trajectoryGraphics!: Phaser.GameObjects.Graphics;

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
  private level!: LevelConfig;
  private levelMechanics: ReadonlySet<MechanicFlag> = new Set();
  private botProfile!: BotProfile;
  private effectiveBotProfile!: BotProfile;
  private aiPhase: 1 | 2 = 1;

  // Режимы сцены (срез 9): меню / бой / пауза / настройки.
  private mode: SceneMode = 'menu';
  private settingsReturnMode: SettingsReturnMode = 'menu';
  private settings: GameSettings = { ...SETTINGS.defaults };
  private settingsLoadToken = 0;

  // «Призрак» прошлого выстрела игрока и таймер хода (срез 9).
  private lastPlayerShot: LastPlayerShot | null = null;
  private turnTimeLeftMs = 0;
  private turnTimerUiAccum = 0;
  private turnTimerFired = false;
  // Указатель, которым нажали кнопку оверлея: тот же pointerdown не должен менять прицел.
  private aimSuppressedPointerId: number | null = null;

  private turn!: TurnStateMachine;
  private projectile: Projectile | null = null;
  private playerWeapon!: WeaponConfig;
  private enemyWeapon!: WeaponConfig;
  private playerAmmo!: Record<string, number>;
  private enemyAmmo!: Record<string, number>;
  private wind = 0;
  private previousWind: number | null = null;
  private playerFuel: number = MOVEMENT.maxFuel;
  private moveLeftHeld = false;
  private moveRightHeld = false;
  private readonly previewMotion: ProjectileMotion = { x: 0, y: 0, vx: 0, vy: 0 };

  private playerHp: number = TANK.maxHp;
  private enemyHp: number = TANK.maxHp;
  private playerAngle: number = AIM.defaultAngle;
  private playerPower: number = AIM.defaultPower;
  private enemyAngle: number = AIM.defaultAngle;
  private enemyPower: number = AIM.defaultPower;
  private enemyDamageMultiplier = 1;

  // ИИ (срез 8): пристрелка, читаемая цепочка хода и её визуальные элементы.
  private botAim: AimCorrectionState = createAimCorrectionState();
  private botPlayerHpBeforeShot = 0;
  private botFiredThisTurn = false;
  private botTurn: BotTurnState | null = null;
  private botBadge: Phaser.GameObjects.Container | null = null;
  private botPowerBar: Phaser.GameObjects.Container | null = null;
  private botPowerFill: Phaser.GameObjects.Rectangle | null = null;
  private botPowerText: Phaser.GameObjects.Text | null = null;

  private hpGraphics!: Phaser.GameObjects.Graphics;
  private angleText!: Phaser.GameObjects.Text;
  private powerText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private fireButton!: Phaser.GameObjects.Rectangle;
  private fireLabel!: Phaser.GameObjects.Text;
  private windGraphics!: Phaser.GameObjects.Graphics;
  private windText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private utilityText!: Phaser.GameObjects.Text;
  private fuelGraphics!: Phaser.GameObjects.Graphics;
  private fuelText!: Phaser.GameObjects.Text;
  private moveLeftButton!: Phaser.GameObjects.Rectangle;
  private moveRightButton!: Phaser.GameObjects.Rectangle;
  private weaponCards: WeaponCardView[] = [];
  private turnTimerGraphics!: Phaser.GameObjects.Graphics;
  private turnTimerText!: Phaser.GameObjects.Text;
  private powerGhostGraphics!: Phaser.GameObjects.Graphics;
  private pauseButton!: Phaser.GameObjects.Rectangle;

  private menuOverlay!: OverlayLayer;
  private menuInfoText!: Phaser.GameObjects.Text;
  private menuRestartButton!: UiButton;
  private menuSettingsButton!: UiButton;
  private pauseOverlay!: OverlayLayer;
  private pauseInfoText!: Phaser.GameObjects.Text;
  private settingsOverlay!: OverlayLayer;
  private settingsRows: SettingRowView[] = [];

  private resultLayer!: Phaser.GameObjects.Container;
  private resultTitle!: Phaser.GameObjects.Text;
  private resultSubtitle!: Phaser.GameObjects.Text;
  private resultButtonLabel!: Phaser.GameObjects.Text;
  private resultAction: ResultAction = 'retry';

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

  create(): void {
    this.loadLevelState();
    this.resetState();

    this.drawBackground();

    this.terrain = new TerrainMask();
    this.terrainRenderer = new TerrainRenderer(this, this.terrain);
    if (this.hasMechanic('barrels')) {
      this.createBarrels();
    } else {
      this.barrels = [];
    }

    this.playerTank = this.createTankView(TANK.playerX, COLORS.player, COLORS.playerAccent);
    this.enemyTank = this.createTankView(TANK.enemyX, COLORS.enemy, COLORS.enemyAccent);
    this.updateTurretAngles();

    this.trajectoryGraphics = this.add.graphics().setDepth(4);

    this.createHud();
    this.createOverlays();
    this.createResultLayer();
    this.updateLevelHud();
    this.bindInput();
    this.updateHud();
    this.updateWindHud();
    this.updateFuelHud();
    this.updateWeaponHud();
    this.updateUtilityHud();
    this.updateTurnTimerHud();
    this.startSettingsLoad();
    this.hideAllOverlays();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);

    // При первой загрузке страницы показываем стартовое меню и ещё не начинаем бой.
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
    if (this.mode !== 'playing') return;

    const dt = Math.min(delta / 1000, 0.05);

    if (this.turn.state !== TURN_STATE.BATTLE_END) {
      this.updateAirborneTanks(dt);
      this.updateCrates(dt);
      this.checkRetreatInterrupt();
    }

    if (this.isPlayerControl()) {
      this.handleWeaponInput();
      this.handleAimInput(dt);
      this.handleMovement(dt);
      this.updatePlayerTurret();
      this.updateAimText();
      this.drawTrajectory();

      if (Phaser.Input.Keyboard.JustDown(this.fireKey)) {
        this.launchShot('player');
      }
      if (this.isPlayerControl()) {
        this.updateTurnTimer(delta);
      }
    } else if (this.turn.state === TURN_STATE.PROJECTILE_SIM && this.projectile) {
      this.updateProjectile(dt);
    } else if (this.turn.state === TURN_STATE.RETREAT && this.canPlayerMove()) {
      // В отступлении игрок может только доехать остатком топлива.
      this.handleMovement(dt);
    } else if (
      this.turn.state === TURN_STATE.PLAYER_CONTROL &&
      this.turn.activeSide === 'enemy'
    ) {
      this.updateBotTurn(dt);
    }

    if (
      this.turn.state === TURN_STATE.BATTLE_END &&
      Phaser.Input.Keyboard.JustDown(this.restartKey)
    ) {
      this.continueFromResult();
    }
  }

  /** Запуск боя текущего уровня из меню: аналитика + первый ход. */
  private startBattle(): void {
    analytics.track('level_start', {
      level_id: this.level.id,
      index: this.campaign.levelIndex + 1,
      phase: this.aiPhase,
      bot_profile: this.botProfile.id,
    });
    analytics.track('battle_start', {
      level_id: this.level.id,
      phase: this.aiPhase,
    });
    this.beginTurn();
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
    this.levelMechanics = new Set(level.enabledMechanics);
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
    const bazooka = this.loadWeapon();
    this.playerWeapon = bazooka;
    this.enemyWeapon = bazooka;
    this.playerAmmo = createWeaponAmmo(WEAPONS);
    this.enemyAmmo = createWeaponAmmo(WEAPONS);
    this.turn = new TurnStateMachine('player');
    this.projectile = null;
    this.playerHp = TANK.maxHp;
    this.enemyHp = TANK.maxHp;
    this.playerAngle = AIM.defaultAngle;
    this.playerPower = AIM.defaultPower;
    this.enemyAngle = AIM.defaultAngle;
    this.enemyPower = AIM.defaultPower;
    this.enemyDamageMultiplier = getPhaseDamageMultiplier(this.aiPhase);
    this.wind = 0;
    this.previousWind = null;
    this.playerFuel = MOVEMENT.maxFuel;
    this.moveLeftHeld = false;
    this.moveRightHeld = false;
    this.barrels = [];
    this.crates = [];
    this.playerUtilities = [];
    this.enemyUtilities = [];
    this.retreatInterrupted = false;
    this.botAim = createAimCorrectionState();
    this.botPlayerHpBeforeShot = 0;
    this.botFiredThisTurn = false;
    this.botTurn = null;
    this.botBadge = null;
    this.botPowerBar = null;
    this.botPowerFill = null;
    this.botPowerText = null;
    this.resultAction = 'retry';
    this.lastPlayerShot = null;
    this.turnTimeLeftMs = 0;
    this.turnTimerUiAccum = 0;
    this.turnTimerFired = false;
    this.aimSuppressedPointerId = null;
    this.mode = this.campaign.showMenu ? 'menu' : 'playing';
    this.settingsReturnMode = 'menu';
    // Clock и TweenManager переживают shutdown сцены: всегда снимаем паузу при создании.
    this.resumeTimeAndTweens();
  }

  /** Снимает паузу Clock/TweenManager (обязательно перед scene.restart() из паузы). */
  private resumeTimeAndTweens(): void {
    this.time.paused = false;
    this.tweens.resumeAll();
  }

  /** Конфиг базуки — стартовое оружие игрока и оружие ИИ; без него бой невозможен. */
  private loadWeapon(): WeaponConfig {
    const weapon = getWeaponConfig('bazooka');
    if (!weapon) {
      throw new Error('Не найден конфиг оружия "bazooka" (configs/weapons.ts).');
    }
    return weapon;
  }

  private drawBackground(): void {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(COLORS.sky, 1);
    g.fillRect(0, 0, GAME.width, GAME.height);
    g.fillStyle(COLORS.skyLight, 0.55);
    g.fillRect(0, 0, GAME.width, 150);
    g.fillStyle(COLORS.sun, 0.95);
    g.fillCircle(790, 100, 54);

    g.fillStyle(COLORS.duneFar, 1);
    g.fillPoints(
      [
        [0, 400],
        [130, 325],
        [270, 378],
        [430, 300],
        [600, 372],
        [760, 312],
        [960, 380],
        [960, 640],
        [0, 640],
      ].map(([x, y]) => new Phaser.Math.Vector2(x, y)),
      true,
    );

    g.fillStyle(COLORS.duneMid, 1);
    g.fillPoints(
      [
        [0, 455],
        [170, 405],
        [340, 450],
        [520, 390],
        [700, 445],
        [850, 400],
        [960, 440],
        [960, 640],
        [0, 640],
      ].map(([x, y]) => new Phaser.Math.Vector2(x, y)),
      true,
    );

    g.fillStyle(COLORS.white, 0.35);
    g.fillCircle(180, 110, 34);
    g.fillCircle(220, 122, 24);
    g.fillCircle(590, 78, 26);
    g.fillCircle(624, 88, 18);
  }

  private createTankView(x: number, bodyColor: number, accentColor: number): TankView {
    const surfaceY = this.terrain.surfaceYAt(x);
    const root = this.add.container(x, surfaceY).setDepth(3);

    const hull = this.add.graphics();
    hull.fillStyle(COLORS.ink, 1);
    hull.fillRoundedRect(-30, -16, 60, 16, 6);
    hull.fillStyle(0x24454d, 1);
    hull.fillRoundedRect(-26, -22, 52, 8, 4);
    hull.fillStyle(bodyColor, 1);
    hull.fillRoundedRect(-25, -34, 50, 20, 6);
    hull.fillStyle(accentColor, 1);
    hull.fillRoundedRect(-17, -31, 16, 6, 3);
    hull.fillStyle(COLORS.ink, 0.3);
    for (const wheelX of [-20, -7, 7, 20]) {
      hull.fillCircle(wheelX, -8, 4);
    }
    root.add(hull);

    const turret = this.add.container(0, -TANK.turretPivotY);
    const gun = this.add.graphics();
    gun.fillStyle(accentColor, 1);
    gun.fillCircle(0, 0, 12);
    gun.fillStyle(COLORS.ink, 1);
    gun.fillRect(0, -5, TANK.barrelLength, 10);
    gun.fillStyle(bodyColor, 1);
    gun.fillRect(4, -3, TANK.barrelLength - 8, 4);
    gun.fillStyle(accentColor, 1);
    gun.fillRoundedRect(TANK.barrelLength - 6, -7, 10, 14, 3);
    turret.add(gun);
    root.add(turret);

    return {
      root,
      turret,
      x,
      vx: 0,
      vy: 0,
      airborne: false,
      fallPeakY: surfaceY,
    };
  }

  /** Стартовые взрывные бочки на поверхности рельефа (визуал процедурный). */
  private createBarrels(): void {
    this.barrels = [];
    for (const position of BARREL.positions) {
      const x = position.x;
      const y = this.terrain.surfaceYAt(x) - BARREL.height / 2;
      const root = this.createBarrelView(x, y);
      this.barrels.push({ x, y, radius: BARREL.radius, alive: true, root });
    }
  }

  private createBarrelView(x: number, y: number): Phaser.GameObjects.Container {
    const root = this.add.container(x, y).setDepth(2);
    const g = this.add.graphics();
    const halfWidth = BARREL.width / 2;
    const halfHeight = BARREL.height / 2;

    g.fillStyle(COLORS.ink, 1);
    g.fillRoundedRect(-halfWidth - 2, -halfHeight, BARREL.width + 4, BARREL.height, 5);
    g.fillStyle(COLORS.barrel, 1);
    g.fillRoundedRect(-halfWidth, -halfHeight + 2, BARREL.width, BARREL.height - 4, 4);
    g.fillStyle(COLORS.barrelDark, 1);
    g.fillRect(-halfWidth, -halfHeight + 6, BARREL.width, 4);
    g.fillRect(-halfWidth, halfHeight - 10, BARREL.width, 4);
    g.fillStyle(COLORS.barrelBand, 1);
    g.fillRect(-halfWidth + 3, -2, BARREL.width - 6, 4);

    root.add(g);
    return root;
  }

  /** Спавн ящика в TURN_START по расписанию (ходы 1, 3, 5, ...) и лимиту активных. */
  private spawnCrateIfDue(): void {
    if (this.turn.state !== TURN_STATE.TURN_START) return;
    if (!this.hasMechanic('crates')) return;
    const activeCount = this.crates.filter((crate) => crate.alive).length;
    if (!shouldSpawnCrate(this.turn.turnNumber, activeCount)) return;

    const kind = pickCrateKind();
    const utilityId = kind === 'utility' ? pickUtility() : null;
    const weaponReward = kind === 'weapon' ? pickWeaponReward(CRATE.weaponRewards) : null;
    const x = pickCrateSpawnX();
    const crate = this.createCrateView(kind, utilityId, weaponReward, x, CRATE.spawnY);
    this.crates.push(crate);
    analytics.track('crate_spawned', {
      kind,
      turn: this.turn.turnNumber,
      x: Math.round(x),
      wind: this.wind,
    });
  }

  /** Процедурный вид ящика: корпус, полоса и символ типа, купол парашюта со стропами. */
  private createCrateView(
    kind: CrateKind,
    utilityId: UtilityId | null,
    weaponReward: WeaponReward | null,
    x: number,
    y: number,
  ): CrateView {
    const root = this.add.container(x, y).setDepth(CRATE_FX.depth);
    const g = this.add.graphics();
    const halfWidth = CRATE.width / 2;
    const halfHeight = CRATE.height / 2;

    g.fillStyle(COLORS.ink, 1);
    g.fillRoundedRect(-halfWidth - 2, -halfHeight - 2, CRATE.width + 4, CRATE.height + 4, 5);
    g.fillStyle(COLORS.crateBody, 1);
    g.fillRoundedRect(-halfWidth, -halfHeight, CRATE.width, CRATE.height, 4);
    g.fillStyle(COLORS.crateDark, 1);
    g.fillRect(-halfWidth, -halfHeight + 3, CRATE.width, 4);
    g.fillRect(-halfWidth, halfHeight - 7, CRATE.width, 4);
    g.fillStyle(COLORS.crateBand, 0.9);
    g.fillRect(-halfWidth, -1, CRATE.width, 2);

    const accent =
      kind === 'medkit'
        ? COLORS.crateMedkit
        : kind === 'weapon'
          ? COLORS.crateWeapon
          : COLORS.crateUtility;
    g.fillStyle(accent, 1);
    g.fillCircle(0, 0, 8);
    g.fillStyle(COLORS.crateSymbol, 1);
    if (kind === 'medkit') {
      g.fillRect(-5, -1.5, 10, 3);
      g.fillRect(-1.5, -5, 3, 10);
    } else if (kind === 'weapon') {
      g.fillRect(-2.5, -5, 5, 7);
      g.fillTriangle(-2.5, 2, 2.5, 2, 0, 6);
    } else {
      g.fillTriangle(0, -5, 4, 0, 0, 5);
      g.fillTriangle(0, -5, -4, 0, 0, 5);
    }
    root.add(g);

    const canopy = this.add.graphics();
    const canopyHalf = CRATE_FX.canopyWidth / 2;
    const canopyBottom = CRATE_FX.canopyY + CRATE_FX.canopyHeight / 2;
    canopy.lineStyle(CRATE_FX.ropeWidth, COLORS.crateRope, 1);
    canopy.lineBetween(
      -halfWidth + 3,
      -halfHeight,
      -canopyHalf + CRATE_FX.ropeInset,
      canopyBottom,
    );
    canopy.lineBetween(
      halfWidth - 3,
      -halfHeight,
      canopyHalf - CRATE_FX.ropeInset,
      canopyBottom,
    );
    canopy.fillStyle(COLORS.ink, 0.9);
    canopy.fillEllipse(0, CRATE_FX.canopyY, CRATE_FX.canopyWidth + 3, CRATE_FX.canopyHeight + 3);
    canopy.fillStyle(COLORS.crateCanopy, 1);
    canopy.fillEllipse(0, CRATE_FX.canopyY, CRATE_FX.canopyWidth, CRATE_FX.canopyHeight);
    canopy.fillStyle(COLORS.crateCanopyLight, 1);
    canopy.fillEllipse(
      -canopyHalf * 0.35,
      CRATE_FX.canopyY - CRATE_FX.canopyHeight * 0.15,
      CRATE_FX.canopyWidth * 0.4,
      CRATE_FX.canopyHeight * 0.4,
    );
    root.add(canopy);

    return {
      kind,
      utilityId,
      weaponReward,
      x,
      y,
      radius: CRATE.radius,
      alive: true,
      landed: false,
      root,
      canopy,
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
    if (this.getTankHp(side) <= 0 || this.getTank(side).airborne) return false;
    const center = this.getTankCenter(side);
    return isCratePicked(crate, center.x, center.y);
  }

  private pickupCrate(crate: CrateView, side: TurnSide): void {
    if (!crate.alive) return;
    crate.alive = false;
    crate.root.destroy();
    audio.playSfx('pickup');
    const textX = crate.x;
    const textY = crate.y - CRATE.height / 2 - CRATE_FX.pickupTextOffsetY;

    if (crate.kind === 'medkit') {
      const before = this.getTankHp(side);
      const next = applyMedkit(before, TANK.maxHp, CRATE.medkitHeal);
      this.setTankHp(side, next);
      const healed = next - before;
      this.updateHud();
      this.spawnPickupText(textX, textY, `+${healed}`, CRATE_TEXT_COLORS.medkit);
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
    const ammo = side === 'player' ? this.playerAmmo : this.enemyAmmo;
    const current = ammo[reward.weaponId] ?? 0;
    if (current !== -1) {
      ammo[reward.weaponId] = Math.max(0, current) + reward.ammo;
    }
    if (side === 'player') {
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
    if (side === 'player') {
      this.playerUtilities = addUtility(this.playerUtilities, utilityId, expiresAfterTurn);
      this.updateUtilityHud();
    } else {
      this.enemyUtilities = addUtility(this.enemyUtilities, utilityId, expiresAfterTurn);
    }
    this.spawnPickupText(x, y, UTILITY_PICKUP_NAMES[utilityId], CRATE_TEXT_COLORS.utility);
    analytics.track('crate_picked', {
      kind: 'utility',
      side,
      utility_id: utilityId,
      expiresAfterTurn,
    });
  }

  /** Короткий всплывающий текст подбора; удаляется по завершении tween. */
  private spawnPickupText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color,
        stroke: '#12303a',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(25);

    this.tweens.add({
      targets: label,
      y: y - CRATE_FX.pickupTextRise,
      alpha: 0,
      duration: CRATE_FX.pickupTextDurationMs,
      ease: 'Quad.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  /** Строка активных утилит в HUD (пустая, если ничего не активно). */
  private updateUtilityHud(): void {
    const names: string[] = [];
    for (const utility of this.playerUtilities) {
      if (this.turn.turnNumber <= utility.expiresAfterTurn) {
        names.push(UTILITY_HUD_NAMES[utility.id]);
      }
    }
    this.utilityText.setText(names.length > 0 ? `УТИЛИТЫ: ${names.join(' · ')}` : '');
  }

  /** После кратера приземлённые живые ящики садятся на новую поверхность. */
  private syncCrates(): void {
    for (const crate of this.crates) {
      if (!crate.alive || !crate.landed) continue;
      crate.y = this.terrain.surfaceYAt(crate.x) - CRATE.height / 2;
      crate.root.x = crate.x;
      crate.root.y = crate.y;
    }
  }

  private createHud(): void {
    this.hpGraphics = this.add.graphics().setDepth(20);
    this.windGraphics = this.add.graphics().setDepth(20);
    this.fuelGraphics = this.add.graphics().setDepth(20);
    this.turnTimerGraphics = this.add.graphics().setDepth(20);
    this.powerGhostGraphics = this.add.graphics().setDepth(20);

    const labelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#fff4dc',
    };

    const topLabelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      ...labelStyle,
      color: '#12303a',
    };

    this.add.text(24, 12, 'ВЫ', topLabelStyle).setDepth(21);
    this.add
      .text(GAME.width - 24, 12, 'ПРОТИВНИК', topLabelStyle)
      .setOrigin(1, 0)
      .setDepth(21);

    this.statusText = this.add
      .text(GAME.width / 2, 12, '', {
        ...labelStyle,
        fontSize: '22px',
        color: '#fff4dc',
        stroke: '#12303a',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0)
      .setDepth(21);

    // Строка уровня и фазы: по центру между HP-барами, под статусом и над ветром.
    this.levelText = this.add
      .text(GAME.width / 2, 40, '', {
        ...topLabelStyle,
        fontSize: '13px',
      })
      .setOrigin(0.5, 0)
      .setDepth(21);

    // Ветер: подпись со стрелкой и числом + двусторонняя шкала по центру под HP-барами.
    this.windText = this.add
      .text(GAME.width / 2, 64, '', {
        ...topLabelStyle,
        fontSize: '15px',
      })
      .setOrigin(0.5, 0)
      .setDepth(21);

    // Активные утилиты игрока: строка слева под HP-баром, не пересекается со шкалой ветра.
    this.utilityText = this.add
      .text(24, 66, '', {
        ...topLabelStyle,
        fontSize: '14px',
      })
      .setDepth(21);

    // Таймер хода игрока: текст и полоса справа под HP-баром врага.
    this.turnTimerText = this.add
      .text(TURN_TIMER_HUD.textX, TURN_TIMER_HUD.textY, 'ВРЕМЯ —', {
        ...topLabelStyle,
        fontSize: `${TURN_TIMER_HUD.fontSize}px`,
      })
      .setOrigin(1, 0)
      .setDepth(21);

    this.angleText = this.add
      .text(24, GAME.height - 124, '', {
        ...labelStyle,
        fontSize: '20px',
        color: '#12303a',
      })
      .setDepth(21);
    this.powerText = this.add
      .text(24, GAME.height - 94, '', {
        ...labelStyle,
        fontSize: '20px',
        color: '#12303a',
      })
      .setDepth(21);

    // Топливо: подпись и полоса в нижней левой части, под УГОЛ/СИЛА.
    this.fuelText = this.add
      .text(24, GAME.height - 68, '', {
        ...topLabelStyle,
        fontSize: '15px',
      })
      .setDepth(21);

    this.add
      .text(
        GAME.width / 2,
        GAME.height - 15,
        '1/2/3 — оружие · Q/E — движение · ПРОБЕЛ — выстрел · ESC — пауза',
        {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '13px',
          color: '#12303a',
        },
      )
      .setOrigin(0.5, 0.5)
      .setDepth(21);

    this.fireButton = this.add
      .rectangle(GAME.width / 2, GAME.height - 54, 190, 52, COLORS.fireButton)
      .setStrokeStyle(3, COLORS.ink)
      .setDepth(22)
      .setInteractive({ useHandCursor: true });

    this.fireLabel = this.add
      .text(GAME.width / 2, GAME.height - 54, 'ОГОНЬ!', {
        ...labelStyle,
        fontSize: '24px',
        color: '#12303a',
      })
      .setOrigin(0.5)
      .setDepth(23);

    this.fireButton.on('pointerdown', () => {
      if (this.isPlayerControl()) this.launchShot('player');
    });

    // Экранные кнопки движения: слева от «ОГОНЬ!», в нижней зоне (не мешают прицелу).
    const moveY = GAME.height - 56;
    const moveStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      ...labelStyle,
      fontSize: '22px',
      color: '#fff4dc',
    };
    this.moveLeftButton = this.add
      .rectangle(272, moveY, 56, 48, COLORS.panelLight)
      .setStrokeStyle(3, COLORS.ink)
      .setDepth(22)
      .setInteractive({ useHandCursor: true });
    this.moveRightButton = this.add
      .rectangle(340, moveY, 56, 48, COLORS.panelLight)
      .setStrokeStyle(3, COLORS.ink)
      .setDepth(22)
      .setInteractive({ useHandCursor: true });
    this.add.text(272, moveY, '◀', moveStyle).setOrigin(0.5).setDepth(23);
    this.add.text(340, moveY, '▶', moveStyle).setOrigin(0.5).setDepth(23);

    this.moveLeftButton.on('pointerdown', () => {
      if (this.canPlayerMove()) this.moveLeftHeld = true;
    });
    this.moveRightButton.on('pointerdown', () => {
      if (this.canPlayerMove()) this.moveRightHeld = true;
    });
    this.moveLeftButton.on('pointerup', () => {
      this.moveLeftHeld = false;
    });
    this.moveRightButton.on('pointerup', () => {
      this.moveRightHeld = false;
    });
    this.moveLeftButton.on('pointerout', () => {
      this.moveLeftHeld = false;
    });
    this.moveRightButton.on('pointerout', () => {
      this.moveRightHeld = false;
    });

    // Кнопка паузы: справа под таймером хода; клик работает только в бою.
    this.pauseButton = this.add
      .rectangle(
        PAUSE_BUTTON_HUD.centerX,
        PAUSE_BUTTON_HUD.centerY,
        PAUSE_BUTTON_HUD.width,
        PAUSE_BUTTON_HUD.height,
        COLORS.panelLight,
      )
      .setStrokeStyle(PAUSE_BUTTON_HUD.strokeWidth, COLORS.ink)
      .setDepth(22)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(PAUSE_BUTTON_HUD.centerX, PAUSE_BUTTON_HUD.centerY, 'ПАУЗА', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: `${PAUSE_BUTTON_HUD.fontSize}px`,
        fontStyle: 'bold',
        color: '#fff4dc',
      })
      .setOrigin(0.5)
      .setDepth(23);
    this.pauseButton.on('pointerdown', () => {
      if (this.mode === 'playing' && this.turn.state !== TURN_STATE.BATTLE_END) {
        this.openPause();
      }
    });

    this.createWeaponHud();
  }

  /** Кнопки-карточки оружия в нижней правой части HUD: название, заряд и подсветка выбора. */
  private createWeaponHud(): void {
    const { cardWidth, cardHeight, gap, rightMargin, centerY, titleOffsetY, ammoOffsetY } =
      WEAPON_HUD;
    const totalWidth = WEAPONS.length * cardWidth + (WEAPONS.length - 1) * gap;
    const startX = GAME.width - rightMargin - totalWidth;
    this.weaponCards = [];

    WEAPONS.forEach((weapon, index) => {
      const x = startX + index * (cardWidth + gap) + cardWidth / 2;
      const background = this.add
        .rectangle(x, centerY, cardWidth, cardHeight, COLORS.panel)
        .setStrokeStyle(3, COLORS.ink)
        .setDepth(22)
        .setInteractive({ useHandCursor: true });
      const nameText = this.add
        .text(x, centerY + titleOffsetY, `${index + 1}. ${weapon.name}`, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#fff4dc',
        })
        .setOrigin(0.5)
        .setDepth(23);
      const ammoText = this.add
        .text(x, centerY + ammoOffsetY, '', {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#fff4dc',
        })
        .setOrigin(0.5)
        .setDepth(23);

      background.on('pointerdown', () => this.selectPlayerWeapon(weapon));
      this.weaponCards.push({ weapon, background, nameText, ammoText });
    });
  }

  /** Перерисовывает карточки оружия; вызывается только при выборе/выстреле/начале хода. */
  private updateWeaponHud(): void {
    const ownTurn = getOwnTurnNumber(this.turn.turnNumber);
    for (const card of this.weaponCards) {
      const { weapon } = card;
      const unlocked = isWeaponUnlocked(weapon, ownTurn);
      const available = canUseWeapon(weapon, this.playerAmmo, ownTurn);
      const selected = this.playerWeapon.id === weapon.id;

      if (selected) {
        card.background.setFillStyle(COLORS.fireButton);
        card.background.setStrokeStyle(4, COLORS.ink);
      } else if (available) {
        card.background.setFillStyle(COLORS.panel);
        card.background.setStrokeStyle(3, COLORS.ink);
      } else {
        card.background.setFillStyle(COLORS.fireButtonDisabled);
        card.background.setStrokeStyle(2, COLORS.ink);
      }
      card.background.setAlpha(available ? 1 : 0.8);

      const textColor = selected ? '#12303a' : available ? '#fff4dc' : '#d5dede';
      card.nameText.setColor(textColor);
      card.ammoText.setColor(textColor);

      const remaining = this.playerAmmo[weapon.id] ?? 0;
      if (!unlocked) {
        card.ammoText.setText(`Ход ${weapon.turnDelay}`);
      } else if (weapon.ammo === -1) {
        card.ammoText.setText('∞');
      } else {
        card.ammoText.setText(`${Math.max(0, remaining)}`);
      }

      if (card.background.input) {
        card.background.input.enabled = available;
      }
    }
  }

  /** Выбор оружия игроком: только в его ход и только если оружие открыто и есть заряд. */
  private selectPlayerWeapon(weapon: WeaponConfig): void {
    if (!this.isPlayerControl()) return;
    const ownTurn = getOwnTurnNumber(this.turn.turnNumber);
    if (!canUseWeapon(weapon, this.playerAmmo, ownTurn)) return;
    if (this.playerWeapon.id === weapon.id) return;

    this.playerWeapon = weapon;
    this.clampPlayerAngle();
    this.updateWeaponHud();
    analytics.track('weapon_selected', { weapon_id: weapon.id });
  }

  /** Если выбранное оружие закончилось или закрыто — вернуть бесконечную базуку. */
  private ensurePlayerWeaponAvailable(): void {
    const ownTurn = getOwnTurnNumber(this.turn.turnNumber);
    if (canUseWeapon(this.playerWeapon, this.playerAmmo, ownTurn)) return;
    this.playerWeapon = this.loadWeapon();
    this.clampPlayerAngle();
    this.updatePlayerTurret();
    this.updateAimText();
  }

  /** Минимальный угол прицела: хитскану (дробовику) можно целиться чуть вниз. */
  private getAimMinAngle(): number {
    return this.playerWeapon.category === 'hitscan' ? AIM.minAngleHitscan : AIM.minAngle;
  }

  private clampPlayerAngle(): void {
    this.playerAngle = Phaser.Math.Clamp(
      this.playerAngle,
      this.getAimMinAngle(),
      AIM.maxAngle,
    );
  }

  private handleWeaponInput(): void {
    for (let i = 0; i < this.weaponKeys.length; i += 1) {
      if (!Phaser.Input.Keyboard.JustDown(this.weaponKeys[i])) continue;
      const weapon = WEAPONS[i];
      if (weapon) this.selectPlayerWeapon(weapon);
    }
  }

  private createResultLayer(): void {
    this.resultLayer = this.add.container(0, 0).setDepth(40).setVisible(false);

    const shade = this.add
      .rectangle(0, 0, GAME.width, GAME.height, COLORS.ink, 0.72)
      .setOrigin(0, 0);
    const panel = this.add
      .rectangle(GAME.width / 2, GAME.height / 2 - 10, 560, 280, COLORS.cream)
      .setStrokeStyle(4, COLORS.ink);

    this.resultTitle = this.add
      .text(GAME.width / 2, GAME.height / 2 - 92, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '48px',
        fontStyle: 'bold',
        color: '#12303a',
      })
      .setOrigin(0.5);

    this.resultSubtitle = this.add
      .text(GAME.width / 2, GAME.height / 2 - 34, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '20px',
        color: '#12303a',
      })
      .setOrigin(0.5);

    const resultButton = this.add
      .rectangle(GAME.width / 2, GAME.height / 2 + 52, 240, 56, COLORS.fireButton)
      .setStrokeStyle(3, COLORS.ink)
      .setInteractive({ useHandCursor: true });
    this.resultButtonLabel = this.add
      .text(GAME.width / 2, GAME.height / 2 + 52, 'ЗАНОВО (R)', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#12303a',
      })
      .setOrigin(0.5);

    resultButton.on('pointerdown', () => this.continueFromResult());

    this.resultLayer.add([
      shade,
      panel,
      this.resultTitle,
      this.resultSubtitle,
      resultButton,
      this.resultButtonLabel,
    ]);
  }

  /** Оверлеи меню, паузы и настроек: создаются один раз в create(), скрыты по умолчанию. */
  private createOverlays(): void {
    this.menuOverlay = this.createMenuOverlay();
    this.pauseOverlay = this.createPauseOverlay();
    this.settingsOverlay = this.createSettingsOverlay();
  }

  private createOverlayLayer(depth: number): OverlayLayer {
    return {
      root: this.add.container(0, 0).setDepth(depth).setVisible(false),
      buttons: [],
    };
  }

  private addOverlayPanel(
    layer: OverlayLayer,
    width: number,
    height: number,
    shadeAlpha: number,
    panelY: number,
  ): void {
    const shade = this.add
      .rectangle(0, 0, GAME.width, GAME.height, COLORS.ink, shadeAlpha)
      .setOrigin(0, 0);
    const panel = this.add
      .rectangle(GAME.width / 2, panelY, width, height, COLORS.cream)
      .setStrokeStyle(OVERLAY_UI.panelStrokeWidth, COLORS.ink);
    layer.root.add([shade, panel]);
  }

  private addOverlayText(
    layer: OverlayLayer,
    x: number,
    y: number,
    text: string,
    fontSize: number,
    color: string = '#12303a',
    bold: boolean = true,
    alpha: number = 1,
  ): Phaser.GameObjects.Text {
    const label = this.add
      .text(x, y, text, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: `${fontSize}px`,
        fontStyle: bold ? 'bold' : 'normal',
        color,
      })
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
  ): UiButton {
    const background = this.add
      .rectangle(x, y, width, height, primary ? COLORS.fireButton : COLORS.panelLight)
      .setStrokeStyle(OVERLAY_UI.buttonStrokeWidth, COLORS.ink)
      .setInteractive({ useHandCursor: true });
    background.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!background.input?.enabled) return;
      // Клик по кнопке (например, «ИГРАТЬ»/«Продолжить») не должен целиться в ту же точку.
      this.aimSuppressedPointerId = pointer?.id ?? -1;
      onClick();
    });
    const label = this.add
      .text(x, y, text, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: `${fontSize}px`,
        fontStyle: 'bold',
        color: primary ? '#12303a' : '#fff4dc',
      })
      .setOrigin(0.5);
    layer.root.add([background, label]);
    layer.buttons.push(background);
    return { background, label };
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
    );
    this.addOverlayText(layer, cx, MENU_UI.titleY, 'TOPTANKS', MENU_UI.titleFontSize);
    this.addOverlayText(
      layer,
      cx,
      MENU_UI.subtitleY,
      'Танковая артиллерия',
      MENU_UI.subtitleFontSize,
      '#12303a',
      false,
      0.9,
    );
    this.menuInfoText = this.addOverlayText(
      layer,
      cx,
      MENU_UI.infoY,
      '',
      MENU_UI.infoFontSize,
    );
    this.addOverlayButton(
      layer,
      cx,
      MENU_UI.playY,
      MENU_UI.buttonWidth,
      MENU_UI.primaryButtonHeight,
      'ИГРАТЬ',
      true,
      () => this.startFromMenu(),
      MENU_UI.buttonFontSize,
    );
    this.menuRestartButton = this.addOverlayButton(
      layer,
      cx,
      MENU_UI.restartY,
      MENU_UI.buttonWidth,
      MENU_UI.secondaryButtonHeight,
      'НАЧАТЬ ЗАНОВО',
      false,
      () => this.restartCampaignFromMenu(),
      MENU_UI.secondaryButtonFontSize,
    );
    this.menuSettingsButton = this.addOverlayButton(
      layer,
      cx,
      MENU_UI.settingsY,
      MENU_UI.buttonWidth,
      MENU_UI.secondaryButtonHeight,
      'НАСТРОЙКИ',
      false,
      () => this.openSettingsFromMenu(),
      MENU_UI.secondaryButtonFontSize,
    );
    this.addOverlayText(
      layer,
      cx,
      MENU_UI.hintY,
      'Enter / Пробел — играть',
      MENU_UI.hintFontSize,
      '#12303a',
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
    );
    this.addOverlayText(layer, cx, PAUSE_UI.titleY, 'ПАУЗА', PAUSE_UI.titleFontSize);
    this.pauseInfoText = this.addOverlayText(
      layer,
      cx,
      PAUSE_UI.infoY,
      '',
      PAUSE_UI.infoFontSize,
      '#12303a',
      true,
      OVERLAY_UI.hintAlpha,
    );
    this.addOverlayButton(
      layer,
      cx,
      PAUSE_UI.resumeY,
      PAUSE_UI.buttonWidth,
      PAUSE_UI.buttonHeight,
      'ПРОДОЛЖИТЬ',
      true,
      () => this.resumeFromPause(),
      PAUSE_UI.buttonFontSize,
    );
    this.addOverlayButton(
      layer,
      cx,
      PAUSE_UI.restartY,
      PAUSE_UI.buttonWidth,
      PAUSE_UI.buttonHeight,
      'ЗАНОВО',
      false,
      () => this.restartFromPause(),
      PAUSE_UI.buttonFontSize,
    );
    this.addOverlayButton(
      layer,
      cx,
      PAUSE_UI.settingsY,
      PAUSE_UI.buttonWidth,
      PAUSE_UI.buttonHeight,
      'НАСТРОЙКИ',
      false,
      () => this.openSettingsFromPause(),
      PAUSE_UI.buttonFontSize,
    );
    this.addOverlayButton(
      layer,
      cx,
      PAUSE_UI.exitY,
      PAUSE_UI.buttonWidth,
      PAUSE_UI.buttonHeight,
      'ВЫХОД',
      false,
      () => this.exitToMenuFromPause(),
      PAUSE_UI.buttonFontSize,
    );
    this.addOverlayText(
      layer,
      cx,
      PAUSE_UI.hintY,
      'Esc — продолжить',
      PAUSE_UI.hintFontSize,
      '#12303a',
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
    );
    this.addOverlayText(layer, cx, SETTINGS_UI.titleY, 'НАСТРОЙКИ', SETTINGS_UI.titleFontSize);
    this.settingsRows = [];
    SETTING_KEYS.forEach((key, index) => {
      const y = SETTINGS_UI.rowYs[index] ?? SETTINGS_UI.rowYs[0];
      const button = this.addOverlayButton(
        layer,
        cx,
        y,
        SETTINGS_UI.rowWidth,
        SETTINGS_UI.rowHeight,
        '',
        false,
        () => this.toggleSettingFromUi(key),
        SETTINGS_UI.rowFontSize,
      );
      this.settingsRows.push({
        key,
        title: SETTING_TITLES[key],
        background: button.background,
        label: button.label,
      });
    });
    this.addOverlayButton(
      layer,
      cx,
      SETTINGS_UI.backY,
      SETTINGS_UI.backWidth,
      SETTINGS_UI.backHeight,
      'НАЗАД',
      false,
      () => this.closeSettings(),
      SETTINGS_UI.backFontSize,
    );
    this.addOverlayText(
      layer,
      cx,
      SETTINGS_UI.hintY,
      'Esc — назад',
      SETTINGS_UI.hintFontSize,
      '#12303a',
      false,
      OVERLAY_UI.hintAlpha,
    );
    return layer;
  }

  /** Показывает/скрывает слой и включает/выключает ввод его кнопок (скрытые не ловят клики). */
  private setLayerVisible(layer: OverlayLayer, visible: boolean): void {
    layer.root.setVisible(visible);
    for (const button of layer.buttons) {
      if (button.input) {
        button.input.enabled = visible && button.visible;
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
    const hasProgress = this.hasCampaignProgress();
    this.menuRestartButton.background.setVisible(hasProgress);
    this.menuRestartButton.label.setVisible(hasProgress);
    const settingsY = hasProgress ? MENU_UI.settingsWithRestartY : MENU_UI.settingsY;
    this.menuSettingsButton.background.setY(settingsY);
    this.menuSettingsButton.label.setY(settingsY);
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
    const levelNumber = this.campaign.levelIndex + 1;
    const phase = getAiPhase(this.campaign.wins);
    return `УРОВЕНЬ ${levelNumber}/${LEVELS.length} · ${this.level.name.toUpperCase()} · ФАЗА ${phase}`;
  }

  private updateLevelInfoTexts(): void {
    if (!this.level) return;
    const info = this.getLevelPhaseLabel();
    const color = getAiPhase(this.campaign.wins) === 2 ? '#b23a1f' : '#12303a';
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
      row.label.setText(`${row.title}: ${enabled ? 'ВКЛ' : 'ВЫКЛ'}`);
      row.background.setFillStyle(enabled ? COLORS.fireButton : COLORS.panelLight);
      row.background.setStrokeStyle(OVERLAY_UI.buttonStrokeWidth, COLORS.ink);
      row.label.setColor(enabled ? '#12303a' : '#fff4dc');
    }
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

  /** Применяет настройки сразу: музыка/звук в AudioService, тряска — в spawnExplosion. */
  private applySettings(): void {
    audio.setMusicEnabled(this.settings.music);
    audio.setSoundEnabled(this.settings.sound);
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

  private openPause(): void {
    if (this.mode !== 'playing') return;
    if (this.turn.state === TURN_STATE.BATTLE_END) return;
    this.mode = 'paused';
    this.time.paused = true;
    this.tweens.pauseAll();
    this.resetMoveHeld();
    this.clearGhostAim();
    this.playUiClick();
    this.showPauseOverlay();
  }

  private resumeFromPause(): void {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.setLayerVisible(this.pauseOverlay, false);
    this.resumeTimeAndTweens();
    this.updateTurnTimerHud();
    this.playUiClick();
  }

  private restartFromPause(): void {
    if (this.mode !== 'paused') return;
    this.playUiClick();
    this.resumeTimeAndTweens();
    analytics.track('battle_restart');
    this.campaign.showMenu = false;
    this.scene.restart();
  }

  private exitToMenuFromPause(): void {
    if (this.mode !== 'paused') return;
    this.playUiClick();
    this.resumeTimeAndTweens();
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
    if (!this.isPlayerControl() || this.turnTimerFired) return;
    this.turnTimeLeftMs = Math.max(0, this.turnTimeLeftMs - deltaMs);
    this.turnTimerUiAccum += deltaMs;
    if (this.turnTimeLeftMs <= 0) {
      this.turnTimerFired = true;
      this.ensurePlayerWeaponAvailable();
      this.updateTurnTimerHud();
      this.launchShot('player');
      return;
    }
    if (this.turnTimerUiAccum >= TURN_TIMER_HUD.refreshMs) {
      this.turnTimerUiAccum = 0;
      this.updateTurnTimerHud();
    }
  }

  /** Текст и полоса таймера хода игрока (обновляется не чаще refreshMs, не каждый кадр). */
  private updateTurnTimerHud(): void {
    if (!this.turnTimerText || !this.turnTimerGraphics) return;
    const g = this.turnTimerGraphics;
    g.clear();

    if (!this.isPlayerControl()) {
      this.turnTimerText.setText('ВРЕМЯ —');
      this.turnTimerText.setColor('#12303a');
      return;
    }

    const totalMs = TURN.turnTimeSec * 1000;
    const leftMs = Math.max(0, this.turnTimeLeftMs);
    const seconds = Math.ceil(leftMs / 1000);
    const warning = leftMs <= TURN.timerWarnSec * 1000;
    this.turnTimerText.setText(`ВРЕМЯ ${seconds}`);
    this.turnTimerText.setColor(warning ? '#b23a1f' : '#12303a');

    g.fillStyle(COLORS.hpBack, 0.85);
    g.fillRoundedRect(
      TURN_TIMER_HUD.barX,
      TURN_TIMER_HUD.barY,
      TURN_TIMER_HUD.barWidth,
      TURN_TIMER_HUD.barHeight,
      TURN_TIMER_HUD.barHeight / 2,
    );
    const ratio = totalMs > 0 ? Phaser.Math.Clamp(leftMs / totalMs, 0, 1) : 0;
    if (ratio > 0) {
      g.fillStyle(warning ? COLORS.timerWarn : COLORS.fireButton, 1);
      g.fillRoundedRect(
        TURN_TIMER_HUD.barX + 2,
        TURN_TIMER_HUD.barY + 2,
        Math.max(4, (TURN_TIMER_HUD.barWidth - 4) * ratio),
        TURN_TIMER_HUD.barHeight - 4,
        (TURN_TIMER_HUD.barHeight - 4) / 2,
      );
    }
  }

  /** Очищает «призрак» прошлого выстрела и шкалу силы (выстрел, пауза, смена хода). */
  private clearGhostAim(): void {
    if (this.trajectoryGraphics) this.trajectoryGraphics.clear();
    if (this.powerGhostGraphics) this.powerGhostGraphics.clear();
  }

  /** Полупрозрачная пунктирная линия прошлого угла от пивота башни игрока. */
  private drawGhostAim(g: Phaser.GameObjects.Graphics): void {
    const last = this.lastPlayerShot;
    if (!last) return;

    const pivotX = this.playerTank.root.x;
    const pivotY = this.playerTank.root.y - TANK.turretPivotY;
    const radians = Phaser.Math.DegToRad(last.angle);
    const dirX = Math.cos(radians);
    const dirY = -Math.sin(radians);
    g.lineStyle(GHOST_AIM.lineWidth, COLORS.ghostAim, GHOST_AIM.alpha);
    for (let dist = 0; dist < GHOST_AIM.length; dist += GHOST_AIM.dashLength + GHOST_AIM.gapLength) {
      const start = dist;
      const end = Math.min(GHOST_AIM.length, dist + GHOST_AIM.dashLength);
      g.lineBetween(
        pivotX + dirX * start,
        pivotY + dirY * start,
        pivotX + dirX * end,
        pivotY + dirY * end,
      );
    }
  }

  /** Шкала силы рядом с «СИЛА»: заполнение текущей силы + риска прошлого выстрела. */
  private drawPowerScaleHud(): void {
    const g = this.powerGhostGraphics;
    if (!g) return;
    g.clear();
    if (!this.isPlayerControl()) return;

    const range = AIM.maxPower - AIM.minPower;
    const ratio =
      range > 0
        ? Phaser.Math.Clamp((this.playerPower - AIM.minPower) / range, 0, 1)
        : 0;
    const innerWidth = POWER_GHOST_HUD.barWidth - POWER_GHOST_HUD.fillInset * 2;

    g.fillStyle(COLORS.hpBack, 0.85);
    g.fillRoundedRect(
      POWER_GHOST_HUD.barX,
      POWER_GHOST_HUD.barY,
      POWER_GHOST_HUD.barWidth,
      POWER_GHOST_HUD.barHeight,
      POWER_GHOST_HUD.barHeight / 2,
    );
    if (ratio > 0) {
      g.fillStyle(COLORS.fireButton, 1);
      g.fillRoundedRect(
        POWER_GHOST_HUD.barX + POWER_GHOST_HUD.fillInset,
        POWER_GHOST_HUD.barY + POWER_GHOST_HUD.fillInset,
        Math.max(4, innerWidth * ratio),
        POWER_GHOST_HUD.barHeight - POWER_GHOST_HUD.fillInset * 2,
        (POWER_GHOST_HUD.barHeight - POWER_GHOST_HUD.fillInset * 2) / 2,
      );
    }

    const last = this.lastPlayerShot;
    if (last) {
      const prevRatio =
        range > 0
          ? Phaser.Math.Clamp((last.power - AIM.minPower) / range, 0, 1)
          : 0;
      const tickX =
        POWER_GHOST_HUD.barX + POWER_GHOST_HUD.fillInset + innerWidth * prevRatio;
      g.fillStyle(COLORS.ghostAimTick, 1);
      g.fillRect(
        tickX - POWER_GHOST_HUD.tickWidth / 2,
        POWER_GHOST_HUD.barY - POWER_GHOST_HUD.tickOverhang,
        POWER_GHOST_HUD.tickWidth,
        POWER_GHOST_HUD.barHeight + POWER_GHOST_HUD.tickOverhang * 2,
      );
    }
  }

  private bindInput(): void {
    if (!this.input.keyboard) {
      throw new Error('Keyboard input is unavailable.');
    }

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
    ];

    this.input.on('pointerdown', this.handlePointerAim, this);
    this.input.on('pointermove', this.handlePointerAim, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.input.on('pointerupoutside', this.handlePointerUp, this);
    this.input.once('pointerdown', this.handleFirstGesture, this);
    this.input.keyboard.once('keydown', this.handleFirstGesture, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.handleBlur, this);
  }

  private onShutdown(): void {
    this.settingsLoadToken += 1;
    this.input.off('pointerdown', this.handlePointerAim, this);
    this.input.off('pointermove', this.handlePointerAim, this);
    this.input.off('pointerup', this.handlePointerUp, this);
    this.input.off('pointerupoutside', this.handlePointerUp, this);
    this.input.off('pointerdown', this.handleFirstGesture, this);
    this.input.off('keydown', this.handleFirstGesture, this);
    this.game.events.off(Phaser.Core.Events.BLUR, this.handleBlur, this);
    this.cancelBotTurn();
    this.resetMoveHeld();
    this.aimSuppressedPointerId = null;
    // Clock/TweenManager переживают shutdown: снимаем паузу и чистим отложенные события.
    this.time.paused = false;
    this.tweens.resumeAll();
    this.time.removeAllEvents();
    this.tweens.killAll();
    this.clearGhostAim();
    this.settingsRows = [];
    this.terrainRenderer.destroy();
  }

  /** Первый пользовательский жест: будим Web Audio (ленивое создание AudioContext). */
  private handleFirstGesture(): void {
    audio.unlock();
  }

  private handlePointerUp(): void {
    this.aimSuppressedPointerId = null;
    this.resetMoveHeld();
  }

  private handleBlur(): void {
    this.aimSuppressedPointerId = null;
    this.resetMoveHeld();
  }

  private resetMoveHeld(): void {
    this.moveLeftHeld = false;
    this.moveRightHeld = false;
  }

  /** Игрок управляет прицелом и огнём только в свой ход и только в активном бою. */
  private isPlayerControl(): boolean {
    return (
      this.mode === 'playing' &&
      this.turn.state === TURN_STATE.PLAYER_CONTROL &&
      this.turn.activeSide === 'player'
    );
  }

  /** Движение разрешено в ход игрока и в его отступлении, пока бой не окончен и танк на земле. */
  private canPlayerMove(): boolean {
    if (this.mode !== 'playing') return false;
    if (this.playerHp <= 0 || this.enemyHp <= 0) return false;
    if (this.playerTank.airborne) return false;
    if (this.turn.activeSide !== 'player') return false;
    return (
      this.turn.state === TURN_STATE.PLAYER_CONTROL ||
      this.turn.state === TURN_STATE.RETREAT
    );
  }

  /** Горизонтальное движение танка игрока с расходом топлива и привязкой к рельефу. */
  private handleMovement(dt: number): void {
    if (!this.canPlayerMove() || this.playerFuel <= 0) return;

    const left = this.moveLeftKey.isDown || this.moveLeftHeld;
    const right = this.moveRightKey.isDown || this.moveRightHeld;
    const direction = left === right ? 0 : left ? -1 : 1;
    if (direction === 0) return;

    const maxDistance = this.playerFuel / MOVEMENT.fuelPerPixel;
    const requested = MOVEMENT.speed * dt;
    const nextX = Phaser.Math.Clamp(
      this.playerTank.x + direction * Math.min(requested, maxDistance),
      MOVEMENT.minX,
      MOVEMENT.maxX,
    );
    const moved = Math.abs(nextX - this.playerTank.x);
    if (moved <= 0) return;

    this.setPlayerTankX(nextX);
    this.playerFuel = Math.max(0, this.playerFuel - moved * MOVEMENT.fuelPerPixel);
    this.updateFuelHud();
  }

  /** Ставит танк игрока на новую X и прижимает к поверхности рельефа. */
  private setPlayerTankX(x: number): void {
    this.playerTank.x = x;
    this.playerTank.root.x = x;
    this.playerTank.root.y = this.terrain.surfaceYAt(x);
  }

  private handlePointerAim(pointer: Phaser.Input.Pointer): void {
    if (!this.isPlayerControl() || !pointer.isDown) return;
    if (this.aimSuppressedPointerId === pointer.id) return;
    if (pointer.y > GAME.height - 140) return;
    if (
      Math.abs(pointer.x - PAUSE_BUTTON_HUD.centerX) <= PAUSE_BUTTON_HUD.width / 2 &&
      Math.abs(pointer.y - PAUSE_BUTTON_HUD.centerY) <= PAUSE_BUTTON_HUD.height / 2
    ) {
      return;
    }

    const pivotX = this.playerTank.root.x;
    const pivotY = this.playerTank.root.y - TANK.turretPivotY;
    const dx = pointer.x - pivotX;
    const dy = pivotY - pointer.y;
    if (dx <= 20) return;

    const distance = Math.hypot(dx, dy);
    this.playerAngle = Phaser.Math.Clamp(
      Phaser.Math.RadToDeg(Math.atan2(dy, dx)),
      this.getAimMinAngle(),
      AIM.maxAngle,
    );
    this.playerPower = Phaser.Math.Clamp(
      Math.round(distance / 4.2),
      AIM.minPower,
      AIM.maxPower,
    );
  }

  private handleAimInput(dt: number): void {
    if (!this.isPlayerControl()) return;

    const left = this.cursors.left.isDown || this.keys.left.isDown;
    const right = this.cursors.right.isDown || this.keys.right.isDown;
    const up = this.cursors.up.isDown || this.keys.up.isDown;
    const down = this.cursors.down.isDown || this.keys.down.isDown;

    if (left) this.playerAngle -= AIM.angleSpeed * dt;
    if (right) this.playerAngle += AIM.angleSpeed * dt;
    if (up) this.playerPower += AIM.powerSpeed * dt;
    if (down) this.playerPower -= AIM.powerSpeed * dt;

    this.playerAngle = Phaser.Math.Clamp(
      this.playerAngle,
      this.getAimMinAngle(),
      AIM.maxAngle,
    );
    this.playerPower = Phaser.Math.Clamp(this.playerPower, AIM.minPower, AIM.maxPower);
  }

  private updateTurretAngles(): void {
    this.updatePlayerTurret();
    this.enemyTank.turret.rotation =
      Math.PI + Phaser.Math.DegToRad(this.enemyAngle);
  }

  private updatePlayerTurret(): void {
    this.playerTank.turret.rotation = -Phaser.Math.DegToRad(this.playerAngle);
  }

  private updateAimText(): void {
    this.angleText.setText(`УГОЛ ${Math.round(this.playerAngle)}°`);
    this.powerText.setText(`СИЛА ${Math.round(this.playerPower)}`);
    this.drawPowerScaleHud();
  }

  private drawTrajectory(): void {
    const g = this.trajectoryGraphics;
    g.clear();
    this.drawGhostAim(g);

    const weapon = this.playerWeapon;
    if (weapon.category === 'hitscan') {
      this.drawHitscanPreview(g, weapon);
    } else {
      const start = this.getMuzzle('player', this.playerAngle);
      const velocity = computeLaunchVelocity('player', this.playerAngle, this.playerPower);
      const motion = this.previewMotion;
      motion.x = start.x;
      motion.y = start.y;
      motion.vx = velocity.vx;
      motion.vy = velocity.vy;
      const modifiers = {
        gravity: getEffectiveGravity(
          PROJECTILE.gravity,
          this.playerUtilities,
          this.turn.turnNumber,
        ),
        windAcceleration: windAcceleration(this.wind, weapon.affectedByWind),
      };

      g.fillStyle(COLORS.trajectory, 0.75);
      for (let i = 0; i < WEAPON_FX.previewSteps; i += 1) {
        stepProjectile(motion, WEAPON_FX.previewStep, modifiers);

        if (motion.x < 0 || motion.x > GAME.width || motion.y > GAME.height) break;
        if (this.terrain.isSolid(motion.x, motion.y)) {
          g.fillCircle(motion.x, motion.y, 4);
          break;
        }
        if (i % 2 === 1) {
          g.fillCircle(motion.x, motion.y, 3);
        }
      }
    }

    if (
      this.isPlayerControl() &&
      isUtilityActive(this.playerUtilities, 'laser_sight', this.turn.turnNumber)
    ) {
      this.drawLaserSight(g);
    }
  }

  /** Предпросмотр хитскана (дробовик): прямые лучи разброса без ветра и гравитации. */
  private drawHitscanPreview(
    g: Phaser.GameObjects.Graphics,
    weapon: WeaponConfig,
  ): void {
    const muzzle = this.getMuzzle('player', this.playerAngle);
    const baseAngle = Phaser.Math.RadToDeg(
      this.getBarrelRotation('player', this.playerAngle),
    );
    const angles = getSpreadAngles(
      baseAngle,
      weapon.projectilesCount,
      WEAPON_FX.shotgunSpreadDeg,
    );
    const maxSteps = Math.ceil(
      Math.hypot(GAME.width, GAME.height) / WEAPON_FX.hitscanStep,
    );

    g.fillStyle(COLORS.trajectory, 0.75);
    for (const spreadAngle of angles) {
      const radians = Phaser.Math.DegToRad(spreadAngle);
      const dirX = Math.cos(radians);
      const dirY = Math.sin(radians);
      let x = muzzle.x;
      let y = muzzle.y;

      for (let i = 0; i < maxSteps; i += 1) {
        x += dirX * WEAPON_FX.hitscanStep;
        y += dirY * WEAPON_FX.hitscanStep;
        if (x < 0 || x > GAME.width || y < 0 || y > GAME.height) break;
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
    weapon: WeaponConfig = this.playerWeapon,
    angleDeg: number = this.playerAngle,
  ): void {
    const muzzle = this.getMuzzle(owner, angleDeg);
    const baseAngle = Phaser.Math.RadToDeg(this.getBarrelRotation(owner, angleDeg));
    const angles =
      weapon.category === 'hitscan'
        ? getSpreadAngles(baseAngle, weapon.projectilesCount, WEAPON_FX.shotgunSpreadDeg)
        : [baseAngle];
    const targetCenter = this.getTankCenter(owner === 'player' ? 'enemy' : 'player');
    const maxDistance = Math.hypot(GAME.width, GAME.height);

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
    return getBotMuzzlePoint(owner, tank.root.x, tank.root.y, angleDeg);
  }

  private getBarrelRotation(owner: TurnSide, angleDeg: number): number {
    const radians = Phaser.Math.DegToRad(angleDeg);
    return owner === 'player' ? -radians : Math.PI + radians;
  }

  private launchShot(owner: TurnSide): void {
    if (
      this.mode !== 'playing' ||
      this.turn.state !== TURN_STATE.PLAYER_CONTROL ||
      owner !== this.turn.activeSide
    ) {
      return;
    }

    let weapon = owner === 'player' ? this.playerWeapon : this.enemyWeapon;
    const ownTurn = getOwnTurnNumber(this.turn.turnNumber);
    if (owner === 'player') {
      if (!canUseWeapon(weapon, this.playerAmmo, ownTurn)) return;
    } else if (!canUseWeapon(weapon, this.enemyAmmo, ownTurn)) {
      // Страховка: если выбранное оружие ИИ вдруг недоступно — бесконечная базука.
      weapon = this.loadWeapon();
      this.enemyWeapon = weapon;
    }

    const angle = owner === 'player' ? this.playerAngle : this.enemyAngle;
    const power = owner === 'player' ? this.playerPower : this.enemyPower;
    const muzzle = this.getMuzzle(owner, angle);
    const velocity = computeLaunchVelocity(owner, angle, power);

    // «Призрак» прошлого выстрела: запоминаем угол/силу для следующих ходов игрока.
    if (owner === 'player') {
      this.lastPlayerShot = { angle, power };
      this.turnTimerFired = true;
    }

    this.turn.beginProjectile();
    this.resetMoveHeld();
    audio.playSfx('shot');
    if (owner === 'player') {
      this.updateTurnTimerHud();
    }

    if (owner === 'player') {
      // Один заряд за атаку (дробовик с 2 лучами тратит 1 заряд).
      consumeWeaponAmmo(weapon, this.playerAmmo);
      this.ensurePlayerWeaponAvailable();
      this.updateWeaponHud();
    } else {
      // Боезапас ИИ и запоминание HP игрока до выстрела для пристрелки.
      consumeWeaponAmmo(weapon, this.enemyAmmo);
      this.botPlayerHpBeforeShot = this.playerHp;
      this.botFiredThisTurn = true;
    }

    this.clearGhostAim();
    this.setFireEnabled(false);
    this.updateStatus(owner === 'player' ? 'Снаряд в полёте…' : 'Ход противника…');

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

    const dot = this.add
      .circle(muzzle.x, muzzle.y, PROJECTILE.radius, this.getProjectileColor(weapon))
      .setStrokeStyle(2, COLORS.ink)
      .setDepth(6);

    this.projectile = {
      x: muzzle.x,
      y: muzzle.y,
      vx: velocity.vx,
      vy: velocity.vy,
      owner,
      weapon,
      fuseRemaining: weapon.fuseTime,
      dot,
    };
  }

  private getProjectileColor(weapon: WeaponConfig): number {
    return weapon.category === 'ricochet_timer'
      ? COLORS.grenadeProjectile
      : COLORS.projectile;
  }

  private updateProjectile(dt: number): void {
    const projectile = this.projectile;
    if (!projectile) return;

    const steps = 4;
    const h = Math.min(dt, 0.04) / steps;
    const ownerUtilities =
      projectile.owner === 'player' ? this.playerUtilities : this.enemyUtilities;
    const gravity = getEffectiveGravity(
      PROJECTILE.gravity,
      ownerUtilities,
      this.turn.turnNumber,
    );
    const modifiers = {
      gravity,
      windAcceleration: windAcceleration(this.wind, projectile.weapon.affectedByWind),
    };
    const hasFuse = projectile.weapon.fuseTime > 0;

    for (let i = 0; i < steps; i += 1) {
      const prevX = projectile.x;
      const prevY = projectile.y;
      stepProjectile(projectile, h, modifiers);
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
        this.resolveExplosion(projectile.x, projectile.y, true);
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
        projectile.x > GAME.width + 40 ||
        projectile.y > GAME.height + 200
      ) {
        this.resolveMiss();
        return;
      }

      if (hasFuse && projectile.fuseRemaining <= 0) {
        this.resolveExplosion(projectile.x, projectile.y, false);
        return;
      }

      if (this.terrain.isSolid(projectile.x, projectile.y)) {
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
          continue;
        }
        this.resolveExplosion(projectile.x, projectile.y, false);
        return;
      }
    }

    projectile.dot.setPosition(projectile.x, projectile.y);
  }

  private resolveMiss(): void {
    const projectile = this.projectile;
    if (projectile) {
      projectile.dot.destroy();
      this.projectile = null;
    }

    this.turn.beginRetreat();
    this.updateStatus(this.getRetreatStatus('Промах!'));
    this.scheduleRetreatEnd();
  }

  private resolveExplosion(x: number, y: number, directHit: boolean): void {
    const projectile = this.projectile;
    if (!projectile) return;

    const owner = projectile.owner;
    const weapon = projectile.weapon;
    projectile.dot.destroy();
    this.projectile = null;
    this.turn.beginRetreat();

    this.resolveBlast(weapon, x, y, owner, directHit, weapon.id);
    analytics.track('projectile_hit', {
      weapon_id: weapon.id,
      owner,
      direct: directHit,
    });
    this.triggerBarrelChain(x, y, weapon.blastRadius, owner);
    this.triggerCrateChain(x, y, weapon.blastRadius, owner);
    this.updateHud();
    this.updateStatus(this.getRetreatStatus('ВЗРЫВ!'));
    this.scheduleRetreatEnd();
  }

  /** Прямое попадание снаряда в бочку: снаряд останавливается, бочка взрывается цепочкой. */
  private resolveBarrelProjectileHit(barrel: BarrelView, projectile: Projectile): void {
    const owner = projectile.owner;
    const weapon = projectile.weapon;
    projectile.dot.destroy();
    this.projectile = null;
    this.turn.beginRetreat();

    this.detonateBarrelAndChain(barrel, owner);
    analytics.track('projectile_hit', {
      weapon_id: weapon.id,
      owner,
      direct: false,
    });
    this.updateHud();
    this.updateStatus(this.getRetreatStatus('ВЗРЫВ!'));
    this.scheduleRetreatEnd();
  }

  /** Прямое попадание снаряда в ящик: снаряд останавливается, ящик взрывается цепочкой. */
  private resolveCrateProjectileHit(crate: CrateView, projectile: Projectile): void {
    const owner = projectile.owner;
    const weapon = projectile.weapon;
    projectile.dot.destroy();
    this.projectile = null;
    this.turn.beginRetreat();

    this.destroyCrate(crate, owner);
    analytics.track('projectile_hit', {
      weapon_id: weapon.id,
      owner,
      direct: false,
    });
    this.updateHud();
    this.updateStatus(this.getRetreatStatus('ВЗРЫВ!'));
    this.scheduleRetreatEnd();
  }

  /** Мгновенная хитскан-атака (дробовик): projectilesCount лучей с разбросом. */
  private resolveHitscan(owner: TurnSide, weapon: WeaponConfig, angle: number): void {
    const muzzle = this.getMuzzle(owner, angle);
    const baseAngle = Phaser.Math.RadToDeg(this.getBarrelRotation(owner, angle));
    const angles = getSpreadAngles(
      baseAngle,
      weapon.projectilesCount,
      WEAPON_FX.shotgunSpreadDeg,
    );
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
      this.drawTracer(muzzle.x, muzzle.y, hit.x, hit.y);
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

      this.resolveBlast(weapon, hit.x, hit.y, owner, hit.direct, weapon.id);
      analytics.track('projectile_hit', {
        weapon_id: weapon.id,
        owner,
        direct: hit.direct,
      });
      this.triggerBarrelChain(hit.x, hit.y, weapon.blastRadius, owner);
      this.triggerCrateChain(hit.x, hit.y, weapon.blastRadius, owner);
    }

    this.syncTankGround();
    this.updateHud();
    this.turn.beginRetreat();
    this.updateStatus(this.getRetreatStatus(hitCount > 0 ? 'ВЗРЫВ!' : 'Промах!'));
    this.scheduleRetreatEnd();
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
    const maxSteps = Math.ceil(Math.hypot(GAME.width, GAME.height) / step);
    let x = startX;
    let y = startY;

    for (let i = 0; i < maxSteps; i += 1) {
      x += dirX * step;
      y += dirY * step;

      if (x < 0 || x > GAME.width || y < 0 || y > GAME.height) return null;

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
    const tracer = this.add.graphics().setDepth(7);
    tracer.lineStyle(WEAPON_FX.tracerWidth, COLORS.tracer, 0.95);
    tracer.lineBetween(x1, y1, x2, y2);
    this.tweens.add({
      targets: tracer,
      alpha: 0,
      duration: WEAPON_FX.tracerDurationMs,
      onComplete: () => tracer.destroy(),
    });
  }

  private getTank(side: TurnSide): TankView {
    return side === 'player' ? this.playerTank : this.enemyTank;
  }

  private getTankHp(side: TurnSide): number {
    return side === 'player' ? this.playerHp : this.enemyHp;
  }

  private setTankHp(side: TurnSide, hp: number): void {
    if (side === 'player') {
      this.playerHp = hp;
    } else {
      this.enemyHp = hp;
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
  ): void {
    const centers = this.getTankCenters();
    this.spawnExplosion(x, y);
    this.applyDamage(profile, x, y, owner, directHit, centers);
    // Сначала помечаем подброшенных airborne, затем кратер и привязка к рельефу:
    // syncTankGround не должен сбрасывать только что подброшенный танк на землю.
    this.applyKnockback(profile, x, y, source);
    this.applyCrater(x, y, profile.craterRadius);
    this.updateHud();
  }

  /** Вырезает кратер и привязывает танки, бочки и приземлённые ящики к новой поверхности. */
  private applyCrater(x: number, y: number, radius: number): void {
    const dirty = this.terrain.destroyAt(x, y, radius);
    this.terrainRenderer.redraw(dirty);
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

    for (const side of ['player', 'enemy'] as const) {
      if (this.getTankHp(side) <= 0) continue;
      const tank = this.getTank(side);
      const center = this.getTankCenter(side);
      const impulse = computeKnockbackVelocity(
        x,
        y,
        center.x,
        center.y,
        profile.knockbackForce,
        profile.blastRadius,
      );
      if (impulse.vx === 0 && impulse.vy === 0) continue;

      if (!tank.airborne) {
        tank.airborne = true;
        tank.fallPeakY = tank.root.y;
      }
      tank.vx = Phaser.Math.Clamp(
        tank.vx + impulse.vx,
        -KNOCKBACK.maxSpeed,
        KNOCKBACK.maxSpeed,
      );
      tank.vy = Phaser.Math.Clamp(
        tank.vy + impulse.vy,
        -KNOCKBACK.maxSpeed,
        KNOCKBACK.maxSpeed,
      );

      analytics.track('unit_knocked', {
        side,
        source,
        force: profile.knockbackForce,
        vx: Math.round(impulse.vx),
        vy: Math.round(impulse.vy),
      });
    }
  }

  /** Любой взрыв задевает бочки, а затем ящики; цепочки не зацикливаются благодаря alive. */
  private triggerHazardChains(
    x: number,
    y: number,
    blastRadius: number,
    owner: TurnSide,
  ): void {
    this.triggerBarrelChain(x, y, blastRadius, owner);
    this.triggerCrateChain(x, y, blastRadius, owner);
  }

  /** Цепная детонация живых бочек, задетых взрывом; каждая бочка взрывается ровно один раз. */
  private triggerBarrelChain(
    x: number,
    y: number,
    blastRadius: number,
    owner: TurnSide,
  ): void {
    const chain = collectBarrelChain(this.barrels, x, y, blastRadius, BARREL.blastRadius);
    for (const barrel of chain) {
      if (!barrel.alive) continue;
      this.detonateBarrel(barrel, owner);
    }
  }

  /** Прямое попадание в бочку: сначала она сама, затем соседи (бочки и ящики) в её радиусе. */
  private detonateBarrelAndChain(barrel: BarrelView, owner: TurnSide): void {
    this.detonateBarrel(barrel, owner);
  }

  private detonateBarrel(barrel: BarrelView, owner: TurnSide): void {
    if (!barrel.alive) return;
    barrel.alive = false;
    barrel.root.destroy();
    this.resolveBlast(BARREL, barrel.x, barrel.y, owner, false, 'barrel');
    analytics.track('barrel_exploded', {
      x: Math.round(barrel.x),
      y: Math.round(barrel.y),
      owner,
    });
    this.triggerHazardChains(barrel.x, barrel.y, BARREL.blastRadius, owner);
  }

  /** Цепной подрыв живых ящиков, задетых взрывом; каждый ящик взрывается ровно один раз. */
  private triggerCrateChain(
    x: number,
    y: number,
    blastRadius: number,
    owner: TurnSide,
  ): void {
    const chain = collectCrateChain(this.crates, x, y, blastRadius, CRATE.blastRadius);
    for (const crate of chain) {
      if (!crate.alive) continue;
      this.destroyCrate(crate, owner);
    }
  }

  /** Взрыв ящика (попадание или цепочка): профиль CRATE, затем соседние бочки и ящики. */
  private destroyCrate(crate: CrateView, owner: TurnSide): void {
    if (!crate.alive) return;
    crate.alive = false;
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

  /** Понятный статус на время RETREAT: игроку подсказка о движении, врагу — ожидание. */
  private getRetreatStatus(prefix: string): string {
    if (this.playerHp <= 0 || this.enemyHp <= 0) return prefix;
    if (this.turn.activeSide === 'player') {
      return `${prefix} ОТСТУПЛЕНИЕ — можно двигаться`;
    }
    return `${prefix} Ход противника…`;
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
  ): void {
    const targets: TurnSide[] = ['player', 'enemy'];
    const directTarget: TurnSide = owner === 'player' ? 'enemy' : 'player';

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
        if (owner === 'player') {
          damage = Math.round(
            damage * getUtilityDamageMultiplier(this.playerUtilities, this.turn.turnNumber),
          );
        } else {
          // Урон ИИ: множитель фазы 2 (×1.3) и утилита damage_x2 (×2), если активна.
          damage = Math.round(
            damage *
              this.enemyDamageMultiplier *
              getUtilityDamageMultiplier(this.enemyUtilities, this.turn.turnNumber),
          );
        }
      }
      if (damage <= 0) continue;

      this.setTankHp(target, Math.max(0, hp - damage));
      this.spawnDamageText(center.x, center.y - 34, damage);
      analytics.track('hit_tank', { target, damage, owner });
    }
  }

  private spawnExplosion(x: number, y: number): void {
    if (this.settings.shake) {
      this.cameras.main.shake(SCREEN_SHAKE.durationMs, SCREEN_SHAKE.intensity);
    }
    audio.playSfx('explosion');

    const flash = this.add
      .circle(x, y, 14, COLORS.explosion, 0.95)
      .setDepth(8)
      .setStrokeStyle(3, COLORS.ink);
    this.tweens.add({
      targets: flash,
      scale: 4.2,
      alpha: 0,
      duration: 280,
      onComplete: () => flash.destroy(),
    });

    for (let i = 0; i < 10; i += 1) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const speed = Phaser.Math.Between(45, 120);
      const particle = this.add
        .circle(x, y, Phaser.Math.Between(3, 6), i % 2 === 0 ? COLORS.terrainDark : COLORS.explosion)
        .setDepth(7);
      this.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed + 30,
        alpha: 0,
        duration: Phaser.Math.Between(420, 650),
        ease: 'Quad.easeOut',
        onComplete: () => particle.destroy(),
      });
    }
  }

  private spawnDamageText(x: number, y: number, damage: number): void {
    audio.playSfx('hit');
    const text = this.add
      .text(x, y, `-${damage}`, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#fff4dc',
        stroke: '#12303a',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(25);

    this.tweens.add({
      targets: text,
      y: y - 46,
      alpha: 0,
      duration: 750,
      ease: 'Quad.easeOut',
      onComplete: () => text.destroy(),
    });
  }

  /** Запускает читаемую цепочку хода ИИ: пауза размышления → оружие → движение → ... */
  private startBotTurn(): void {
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
    this.updateStatus('ПРОТИВНИК ДУМАЕТ…');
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
    if (this.botPowerBar) {
      this.botPowerBar.destroy(true);
      this.botPowerBar = null;
    }
    this.botPowerFill = null;
    this.botPowerText = null;
  }

  /** Один кадр цепочки ИИ; планирование выстрела выполняется один раз за ход. */
  private updateBotTurn(dt: number): void {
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
            this.updateStatus('ПРОТИВНИК ПЕРЕДВИГАЕТСЯ…');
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
    });
    bot.moveTargetX = move.distance > AI.moveEpsilon ? move.targetX : null;
    bot.moveRemaining = move.distance;
    bot.stage = 'weapon';
    bot.elapsedMs = 0;

    this.showBotWeaponBadge(weapon);
    this.updateStatus(`ПРОТИВНИК: ${weapon.name.toUpperCase()}`);
  }

  /** Плавное перемещение врага к огневой точке по рельефу (не дальше плана и топлива). */
  private updateBotMove(bot: BotTurnState, dt: number): void {
    if (this.enemyTank.airborne) return;
    const targetX = bot.moveTargetX;
    if (targetX === null) {
      this.beginBotAim(bot);
      return;
    }
    const remaining = targetX - this.enemyTank.x;
    const distanceLeft = Math.abs(remaining);
    if (distanceLeft <= AI.moveEpsilon) {
      this.setEnemyTankX(targetX);
      bot.moveRemaining = 0;
      this.beginBotAim(bot);
      return;
    }

    const prevX = this.enemyTank.x;
    const step = Math.min(distanceLeft, MOVEMENT.speed * dt);
    const nextX = Phaser.Math.Clamp(
      prevX + Math.sign(remaining) * step,
      MOVEMENT.minX,
      MOVEMENT.maxX,
    );
    this.setEnemyTankX(nextX);
    bot.moveRemaining = Math.abs(targetX - nextX);
    this.enemyTank.turret.rotation = Math.PI + Phaser.Math.DegToRad(this.enemyAngle);
    this.updateBotOverlayPosition();

    if (
      bot.moveRemaining <= AI.moveEpsilon ||
      nextX === targetX ||
      Math.abs(nextX - prevX) < 1e-9
    ) {
      this.setEnemyTankX(targetX);
      bot.moveRemaining = 0;
      this.beginBotAim(bot);
    }
  }

  /** Ставит танк врага на X и привязывает к поверхности рельефа. */
  private setEnemyTankX(x: number): void {
    this.enemyTank.x = x;
    this.enemyTank.root.x = x;
    this.enemyTank.root.y = this.terrain.surfaceYAt(x);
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
    const gravity = getEffectiveGravity(
      PROJECTILE.gravity,
      this.enemyUtilities,
      this.turn.turnNumber,
    );
    const shot = planBotShot({
      weapon: this.enemyWeapon,
      profile: this.effectiveBotProfile,
      side: 'enemy',
      botX: this.enemyTank.x,
      botY: this.enemyTank.root.y,
      targetX: target.x,
      targetY: target.y,
      barrels,
      crates,
      terrain: this.terrain,
      wind: this.wind,
      gravity,
      missStreak,
    });

    bot.aimFromAngle = this.enemyAngle;
    bot.aimToAngle = shot.angle;
    bot.powerFrom = 0;
    bot.powerTo = shot.power;
    bot.elapsedMs = 0;
    bot.stage = 'aim';
    this.updateStatus('ПРОТИВНИК ЦЕЛИТСЯ…');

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
    this.enemyAngle = bot.aimFromAngle + (bot.aimToAngle - bot.aimFromAngle) * t;
    this.enemyTank.turret.rotation = Math.PI + Phaser.Math.DegToRad(this.enemyAngle);
    this.updateBotOverlayPosition();
    this.drawEnemyLaserIfActive();
    if (t >= 1) {
      this.enemyAngle = bot.aimToAngle;
      this.enemyTank.turret.rotation = Math.PI + Phaser.Math.DegToRad(this.enemyAngle);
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
    this.updateStatus('ПРОТИВНИК НАБИРАЕТ СИЛУ…');
  }

  private updateBotPower(bot: BotTurnState): void {
    const duration = Math.max(1, AI.powerChargeMs);
    const t = Phaser.Math.Clamp(bot.elapsedMs / duration, 0, 1);
    const power = bot.powerFrom + (bot.powerTo - bot.powerFrom) * t;
    this.updateBotPowerBar(power);
    this.updateBotOverlayPosition();
    this.drawEnemyLaserIfActive();
    if (t >= 1) {
      this.enemyAngle = bot.aimToAngle;
      this.enemyPower = bot.powerTo;
      this.enemyTank.turret.rotation = Math.PI + Phaser.Math.DegToRad(this.enemyAngle);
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
    this.drawLaserSight(this.trajectoryGraphics, 'enemy', this.enemyWeapon, this.enemyAngle);
  }

  /** Процедурный бейдж выбранного оружия над вражеским танком (до выстрела). */
  private showBotWeaponBadge(weapon: WeaponConfig): void {
    this.destroyBotObjects();
    const container = this.add
      .container(this.enemyTank.root.x, this.enemyTank.root.y - BOT_FX.badgeOffsetY)
      .setDepth(BOT_FX.depth);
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
      .text(8, 0, weapon.name, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: `${BOT_FX.badgeTextSize}px`,
        fontStyle: 'bold',
        color: '#fff4dc',
      })
      .setOrigin(0.5);
    container.add([background, accent, label]);
    this.botBadge = container;
  }

  /** Шкала силы над врагом: подпись «СИЛА N» и заполняющаяся полоса. */
  private createBotPowerBar(): void {
    if (this.botPowerBar) {
      this.botPowerBar.destroy(true);
      this.botPowerBar = null;
    }
    const container = this.add
      .container(this.enemyTank.root.x, this.enemyTank.root.y - BOT_FX.powerOffsetY)
      .setDepth(BOT_FX.depth);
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
      .text(0, BOT_FX.powerTextOffsetY, 'СИЛА 0', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: `${BOT_FX.powerTextSize}px`,
        fontStyle: 'bold',
        color: '#fff4dc',
      })
      .setOrigin(0.5);
    container.add([background, barBack, fill, label]);
    this.botPowerBar = container;
    this.botPowerFill = fill;
    this.botPowerText = label;
  }

  private updateBotPowerBar(power: number): void {
    const ratio = AI.maxPower > 0 ? Phaser.Math.Clamp(power / AI.maxPower, 0, 1) : 0;
    if (this.botPowerFill) {
      this.botPowerFill.scaleX = ratio;
    }
    if (this.botPowerText) {
      this.botPowerText.setText(`СИЛА ${Math.round(power)}`);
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
    const activeX =
      this.turn.activeSide === 'player' ? this.playerTank.x : this.enemyTank.x;
    if (this.hasMechanic('wind')) {
      this.wind = generateWind(this.previousWind, activeX, GAME.width);
      this.previousWind = this.wind;
    } else {
      // На уровнях без флага wind ветер всегда 0 (generateWind не вызывается).
      this.wind = 0;
      this.previousWind = null;
    }
    this.updateWindHud();

    analytics.track('turn_start', {
      side: this.turn.activeSide,
      turn: this.turn.turnNumber,
      wind: this.wind,
      level_id: this.level.id,
      phase: this.aiPhase,
    });
    this.spawnCrateIfDue();
    this.turn.completeTurnStart();
    this.clearGhostAim();
    this.resetMoveHeld();
    this.updateUtilityHud();

    if (this.turn.activeSide === 'player') {
      this.playerFuel = MOVEMENT.maxFuel;
      this.updateFuelHud();
      this.ensurePlayerWeaponAvailable();
      this.updateWeaponHud();
      this.updateStatus('ВАШ ХОД');
      this.setFireEnabled(true);
      this.updateAimText();
      // Таймер хода игрока: 30 с, тикает только в PLAYER_CONTROL и не во время паузы.
      this.turnTimeLeftMs = TURN.turnTimeSec * 1000;
      this.turnTimerUiAccum = 0;
      this.turnTimerFired = false;
      this.updateTurnTimerHud();
      audio.playSfx('turn');
      return;
    }

    this.turnTimeLeftMs = 0;
    this.turnTimerUiAccum = 0;
    this.turnTimerFired = false;
    this.updateTurnTimerHud();
    this.setFireEnabled(false);
    this.startBotTurn();
  }

  /** Завершение паузы RETREAT: TURN_END → BATTLE_END или следующий TURN_START. */
  private finishTurn(): void {
    if (!this.turn.canTransition(TURN_STATE.TURN_END)) return;
    const endedTurnNumber = this.turn.turnNumber;
    const endedSide = this.turn.activeSide;
    this.retreatInterrupted = false;
    this.cancelBotTurn();
    this.turn.finishRetreat();

    // Пристрелка ИИ: попадание/промах определяем по HP игрока до выстрела врага.
    if (endedSide === 'enemy' && this.botFiredThisTurn) {
      const hit = this.playerHp < this.botPlayerHpBeforeShot;
      this.botAim = updateAimCorrection(this.botAim, this.enemyTank.x, hit);
      this.botFiredThisTurn = false;
    }

    const battleOver = this.playerHp <= 0 || this.enemyHp <= 0;
    const playerWon = this.enemyHp <= 0;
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
    if (this.turn.state !== TURN_STATE.BATTLE_END || this.resultLayer.visible) {
      return;
    }

    this.cancelBotTurn();
    this.clearGhostAim();
    this.updateTurnTimerHud();
    this.setFireEnabled(false);
    this.resetMoveHeld();
    this.updateStatus('Бой окончен');

    const isLastLevel = this.campaign.levelIndex >= LEVELS.length - 1;
    if (playerWon) {
      // Победа в уровне засчитывается один раз (guard resultLayer.visible выше).
      this.campaign.wins += 1;
    }

    analytics.track(playerWon ? 'level_win' : 'level_fail', {
      level_id: this.level.id,
      phase: this.aiPhase,
    });
    analytics.track('battle_end', {
      result: playerWon ? 'win' : 'lose',
      level_id: this.level.id,
      phase: this.aiPhase,
    });

    if (playerWon && !isLastLevel) {
      const nextLevel = LEVELS[this.campaign.levelIndex + 1] ?? this.level;
      const nextPhase = getAiPhase(this.campaign.wins);
      this.resultAction = 'next';
      this.resultTitle.setText('УРОВЕНЬ ПРОЙДЕН!');
      this.resultTitle.setColor('#1f9d8b');
      let subtitle = `Следующий уровень: «${nextLevel.name}»`;
      if (nextPhase === 2) {
        subtitle += ' · ФАЗА 2';
      }
      this.resultSubtitle.setText(subtitle);
      this.resultButtonLabel.setText('ДАЛЬШЕ (R)');
    } else if (playerWon) {
      this.resultAction = 'reset';
      this.resultTitle.setText('КАМПАНИЯ ПРОЙДЕНА!');
      this.resultTitle.setColor('#1f9d8b');
      this.resultSubtitle.setText('Все 4 уровня пройдены! Фаза 2: враг точнее и больнее.');
      this.resultButtonLabel.setText('ЗАНОВО (R)');
    } else {
      this.resultAction = 'retry';
      this.resultTitle.setText('ПОРАЖЕНИЕ');
      this.resultTitle.setColor('#d95d39');
      this.resultSubtitle.setText('Ваш танк уничтожен.');
      this.resultButtonLabel.setText('ПОВТОРИТЬ (R)');
    }
    this.resultLayer.setVisible(true);
  }

  /** R или кнопка на экране результата: дальше / повторить / заново (сброс кампании). */
  private continueFromResult(): void {
    if (this.turn.state !== TURN_STATE.BATTLE_END) return;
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
    tank.root.y = this.terrain.surfaceYAt(tank.x);
  }

  private syncBarrels(): void {
    for (const barrel of this.barrels) {
      if (!barrel.alive) continue;
      barrel.y = this.terrain.surfaceYAt(barrel.x) - BARREL.height / 2;
      barrel.root.x = barrel.x;
      barrel.root.y = barrel.y;
    }
  }

  /** Гравитация, полёт, приземление/урон от падения и ring-out подброшенных танков. */
  private updateAirborneTanks(dt: number): void {
    this.updateAirborneTank('player', this.playerTank, dt);
    this.updateAirborneTank('enemy', this.enemyTank, dt);
  }

  private updateAirborneTank(side: TurnSide, tank: TankView, dt: number): void {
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
    if (tank.x < 0 || tank.x > GAME.width) return;

    const surfaceY = this.terrain.surfaceYAt(tank.x);
    if (tank.root.y < surfaceY) return;

    tank.root.y = surfaceY;
    tank.airborne = false;
    tank.vx = 0;
    tank.vy = 0;
    const fallDistance = surfaceY - tank.fallPeakY;
    tank.fallPeakY = surfaceY;
    this.handleFallLanding(side, tank, fallDistance);
  }

  private handleFallLanding(side: TurnSide, tank: TankView, fallDistance: number): void {
    const damage = computeFallDamage(fallDistance);
    if (damage <= 0) return;

    const hp = this.getTankHp(side);
    if (hp <= 0) return;

    const nextHp = Math.max(0, hp - damage);
    this.setTankHp(side, nextHp);
    const center = this.getTankCenter(side);
    this.spawnDamageText(center.x, center.y - 34, damage);
    analytics.track('fall_damage', {
      side,
      damage,
      fallDistance: Math.round(fallDistance),
    });
    this.interruptRetreatOnHazard(side, nextHp <= 0);
    this.updateHud();
  }

  private handleRingOut(side: TurnSide, tank: TankView): void {
    const hp = this.getTankHp(side);
    tank.airborne = false;
    tank.vx = 0;
    tank.vy = 0;
    this.setTankHp(side, 0);
    tank.root.setVisible(false);
    this.spawnAcidSplash(
      Phaser.Math.Clamp(tank.root.x, 0, GAME.width),
      this.terrain.acidTopY,
    );
    this.updateHud();
    if (hp <= 0) return;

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
    const ring = this.add
      .circle(x, y, 12, COLORS.acid, 0.9)
      .setDepth(8)
      .setStrokeStyle(3, COLORS.acidLine);
    this.tweens.add({
      targets: ring,
      scale: 2.6,
      alpha: 0,
      duration: 460,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });

    for (let i = 0; i < 8; i += 1) {
      const angle = Phaser.Math.FloatBetween(-Math.PI, 0);
      const speed = Phaser.Math.Between(50, 120);
      const drop = this.add
        .circle(
          x,
          y,
          Phaser.Math.Between(3, 5),
          i % 2 === 0 ? COLORS.acid : COLORS.acidLine,
        )
        .setDepth(8);
      this.tweens.add({
        targets: drop,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed,
        alpha: 0,
        duration: Phaser.Math.Between(360, 560),
        ease: 'Quad.easeOut',
        onComplete: () => drop.destroy(),
      });
    }
  }

  private setFireEnabled(enabled: boolean): void {
    this.fireButton.setFillStyle(
      enabled ? COLORS.fireButton : COLORS.fireButtonDisabled,
    );
    this.fireButton.input!.enabled = enabled;
    this.fireLabel.setAlpha(enabled ? 1 : 0.55);
  }

  private updateHud(): void {
    const barWidth = 240;
    const barHeight = 18;
    const leftX = 70;
    const rightX = GAME.width - 70 - barWidth;
    const y = 40;

    this.hpGraphics.clear();

    this.hpGraphics.fillStyle(COLORS.hpBack, 0.9);
    this.hpGraphics.fillRoundedRect(leftX, y, barWidth, barHeight, 9);
    this.hpGraphics.fillRoundedRect(rightX, y, barWidth, barHeight, 9);

    const playerRatio = this.playerHp / TANK.maxHp;
    const enemyRatio = this.enemyHp / TANK.maxHp;

    if (playerRatio > 0) {
      this.hpGraphics.fillStyle(COLORS.hpPlayer, 1);
      this.hpGraphics.fillRoundedRect(
        leftX + 2,
        y + 2,
        Math.max(4, (barWidth - 4) * playerRatio),
        barHeight - 4,
        6,
      );
    }

    if (enemyRatio > 0) {
      this.hpGraphics.fillStyle(COLORS.hpEnemy, 1);
      this.hpGraphics.fillRoundedRect(
        rightX + 2,
        y + 2,
        Math.max(4, (barWidth - 4) * enemyRatio),
        barHeight - 4,
        6,
      );
    }
  }

  private updateStatus(text: string): void {
    this.statusText.setText(text);
  }

  /** Строка HUD «УРОВЕНЬ N/4 · НАЗВАНИЕ · ФАЗА N» (в фазе 2 выделяется цветом). */
  private updateLevelHud(): void {
    if (!this.levelText || !this.level) return;
    const phase = getAiPhase(this.campaign.wins);
    this.levelText.setText(this.getLevelPhaseLabel());
    this.levelText.setColor(phase === 2 ? '#b23a1f' : '#12303a');
  }

  /** Перерисовывает шкалу ветра; вызывается только при смене ветра (начало хода). */
  private updateWindHud(): void {
    const g = this.windGraphics;
    const centerX = GAME.width / 2;
    const barWidth = 180;
    const barHeight = 10;
    const x = centerX - barWidth / 2;
    const y = 88;
    const maxAbs = Math.max(Math.abs(WIND.min), Math.abs(WIND.max));
    const midY = y + barHeight / 2;

    g.clear();
    g.fillStyle(COLORS.hpBack, 0.85);
    g.fillRoundedRect(x, y, barWidth, barHeight, 5);
    g.fillStyle(COLORS.cream, 0.9);
    g.fillRect(centerX - 1, y - 3, 2, barHeight + 6);

    if (this.wind !== 0) {
      const maxLength = barWidth / 2 - 20;
      const length = Math.max(6, (Math.abs(this.wind) / maxAbs) * maxLength);
      g.fillStyle(COLORS.fireButton, 1);
      if (this.wind > 0) {
        g.fillRoundedRect(centerX, y + 2, length, barHeight - 4, 3);
        g.fillTriangle(
          centerX + length + 10,
          midY,
          centerX + length,
          y - 1,
          centerX + length,
          y + barHeight + 1,
        );
      } else {
        g.fillRoundedRect(centerX - length, y + 2, length, barHeight - 4, 3);
        g.fillTriangle(
          centerX - length - 10,
          midY,
          centerX - length,
          y - 1,
          centerX - length,
          y + barHeight + 1,
        );
      }
    }

    const arrow = this.wind > 0 ? ' →' : this.wind < 0 ? ' ←' : '';
    const sign = this.wind > 0 ? '+' : '';
    this.windText.setText(`ВЕТЕР ${sign}${this.wind}${arrow}`);
  }

  /** Перерисовывает запас топлива; вызывается при изменении топлива и начале хода. */
  private updateFuelHud(): void {
    const g = this.fuelGraphics;
    const x = 24;
    const y = GAME.height - 46;
    const barWidth = 150;
    const barHeight = 12;

    g.clear();
    g.fillStyle(COLORS.hpBack, 0.85);
    g.fillRoundedRect(x, y, barWidth, barHeight, 6);

    const ratio = Phaser.Math.Clamp(this.playerFuel / MOVEMENT.maxFuel, 0, 1);
    if (ratio > 0) {
      g.fillStyle(COLORS.fireButton, 1);
      g.fillRoundedRect(
        x + 2,
        y + 2,
        Math.max(4, (barWidth - 4) * ratio),
        barHeight - 4,
        4,
      );
    }

    this.fuelText.setText(`ТОПЛИВО ${Math.ceil(this.playerFuel)}`);
  }
}
