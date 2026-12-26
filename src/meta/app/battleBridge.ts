// Мост меню → Phaser-бой (S11): лениво создаёт Phaser-игру, передаёт
// BattleStartRequest в GameScene, применяет настройки к звуку и транслирует
// события боя (конец боя, выход в меню, открытие настроек) в MetaApp.

import type Phaser from 'phaser';
import { audio } from '../../game/view/AudioService';
import { buildBattleLoadout } from '../../game/battleLoadout.ts';
import type { BattleLoadout } from '../../game/battleLoadout.ts';
import { clonePvpConfig, normalizePvpConfig } from '../../game/pvpConfig.ts';
import type { PvpMatchConfig } from '../../game/pvpConfig.ts';
import { CAMPAIGN_TOTAL_LEVELS, getTankConfig } from '../config/index.ts';
import { createDefaultProgress, createDefaultSettings } from '../defaults.ts';
import { TANK_IDS } from '../types.ts';
import type {
  BattleEndPayload,
  BattleLauncher,
  BattleProgressEvent,
  BattleStartRequest,
  GameProgress,
  GameSettings,
  PvpExitEvent,
} from '../types.ts';
import { DEFAULT_CRIT_MULTIPLIER } from '../config/modifiers.ts';

const GAME_CONTAINER_ID = 'game';
const FALLBACK_BATTLE_WEAPON_ID = 'bazooka';
const MIN_MULTIPLIER = 0.01;
const SETTINGS_FALLBACK = createDefaultSettings();

export interface BattleLauncherOptions {
  /** Актуальный прогресс для сборки BattleLoadout (если в запросе нет progressSnapshot). */
  getProgress?: () => GameProgress;
  /** Уровень прокачки оружия (0..5) — legacy-fallback, если нет progressSnapshot/getProgress. */
  getWeaponLevel?: (tankId: string, weaponId: string) => number;
}

/** Сессия мета-боя: запрос из меню + единый BattleLoadout + совместимые поля стартового оружия. */
export interface MetaBattleSession {
  readonly request: BattleStartRequest;
  /** Единый источник правды боя (танк, статы, ростер, бустеры, командир). */
  readonly loadout: BattleLoadout;
  /** Боевое оружие, которым игрок стартует (стартовое из ростера). */
  readonly battleWeaponId: string;
  /** Уровень прокачки выбранного мета-оружия 0..5. */
  readonly weaponLevel: number;
  readonly weaponDamageMultiplier: number;
  readonly weaponRadiusMultiplier: number;
  /** PvP-сессия 1v1: конфиг матча и лоадауты обоих игроков (только для local_pvp). */
  readonly pvp?: {
    readonly config: PvpMatchConfig;
    readonly player1Loadout: BattleLoadout;
    readonly player2Loadout: BattleLoadout;
  };
}

/** Runtime-доступ для GameScene к активной сессии и событиям моста. */
export interface BattleRuntime {
  getActiveSession(): MetaBattleSession | null;
  getSettings(): GameSettings;
  subscribeSettings(listener: (settings: GameSettings) => void): () => void;
  notifySceneCreated(scene: Phaser.Scene): void;
  notifySceneShutdown(): void;
  emitBattleEnd(payload: BattleEndPayload): void;
  emitBattleProgress(event: BattleProgressEvent): void;
  emitExitRequest(): void;
  emitOpenSettingsRequest(): void;
  /** Реванш в PvP: обновляет pvp-конфиг сессии (включая счёт серии) и перезапускает сцену. */
  requestPvpRematch(config: PvpMatchConfig): void;
  /** Выход из PvP-боя в лобби или меню с передачей конфига и destination в MetaApp. */
  exitPvpBattle(config: PvpMatchConfig, destination: 'lobby' | 'menu'): void;
}

let activeRuntime: BattleRuntime | null = null;

/** Runtime текущего лаунчера (null, если игра запущена без моста S11 / legacy-путём). */
export function getBattleRuntime(): BattleRuntime | null {
  return activeRuntime;
}

function normalizeNumber(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function normalizeMultiplier(value: number, fallback: number = 1): number {
  return Math.max(MIN_MULTIPLIER, normalizeNumber(value, fallback));
}

function normalizeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, normalizeFinite(value, fallback)));
}

function normalizeCampaignLevel(level: number): number {
  const floored = Math.floor(normalizeNumber(level, 1));
  return Math.min(CAMPAIGN_TOTAL_LEVELS, Math.max(1, floored));
}

function normalizeVolume(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function normalizeSettings(settings: GameSettings): GameSettings {
  return {
    musicVolume: normalizeVolume(settings.musicVolume, SETTINGS_FALLBACK.musicVolume),
    sfxVolume: normalizeVolume(settings.sfxVolume, SETTINGS_FALLBACK.sfxVolume),
    soundMuted:
      typeof settings.soundMuted === 'boolean'
        ? settings.soundMuted
        : SETTINGS_FALLBACK.soundMuted,
    language: settings.language === 'en' ? 'en' : 'ru',
    vibration: typeof settings.vibration === 'boolean' ? settings.vibration : SETTINGS_FALLBACK.vibration,
    shake: typeof settings.shake === 'boolean' ? settings.shake : SETTINGS_FALLBACK.shake,
  };
}

function cloneRequest(request: BattleStartRequest): BattleStartRequest {
  const modifiers = request.modifiers;
  const scaling = request.enemyScaling;
  const cloned: BattleStartRequest = {
    campaignLevel: normalizeCampaignLevel(request.campaignLevel),
    tankId: request.tankId || 'avanguard',
    weaponId: request.weaponId || FALLBACK_BATTLE_WEAPON_ID,
    modifiers: {
      hpMultiplier: normalizeMultiplier(modifiers?.hpMultiplier ?? 1),
      damageMultiplier: normalizeMultiplier(modifiers?.damageMultiplier ?? 1),
      fuelMultiplier: normalizeMultiplier(modifiers?.fuelMultiplier ?? 1),
      aimLengthMultiplier: normalizeMultiplier(modifiers?.aimLengthMultiplier ?? 1),
      goldenSkin: modifiers?.goldenSkin === true,

      firstShotDamageMultiplier: normalizeMultiplier(modifiers?.firstShotDamageMultiplier ?? 1),
      autoRepairPercent: clampNumber(modifiers?.autoRepairPercent, 0, 0, 1),

      explosionDamageMultiplier: normalizeMultiplier(modifiers?.explosionDamageMultiplier ?? 1),
      incomingDamageMultiplier: normalizeMultiplier(modifiers?.incomingDamageMultiplier ?? 1),
      barrelBlastRadiusMultiplier: normalizeMultiplier(modifiers?.barrelBlastRadiusMultiplier ?? 1),
      barrelKnockbackMultiplier: normalizeMultiplier(modifiers?.barrelKnockbackMultiplier ?? 1),
      critChance: clampNumber(modifiers?.critChance, 0, 0, 1),
      critMultiplier: normalizeMultiplier(modifiers?.critMultiplier ?? DEFAULT_CRIT_MULTIPLIER),

      barrelProximityDamageMultiplier: normalizeMultiplier(
        modifiers?.barrelProximityDamageMultiplier ?? 1,
      ),
      playerWindFactor: normalizeMultiplier(modifiers?.playerWindFactor ?? 1),
      crateDropDistanceMultiplier: normalizeMultiplier(modifiers?.crateDropDistanceMultiplier ?? 1),
      suddenDeathShieldHp: Math.max(
        0,
        Math.round(normalizeFinite(modifiers?.suddenDeathShieldHp, 0)),
      ),
    },
    enemyScaling: {
      hpMultiplier: normalizeMultiplier(scaling?.hpMultiplier ?? 1),
      damageMultiplier: normalizeMultiplier(scaling?.damageMultiplier ?? 1),
    },
  };
  if (Array.isArray(request.activeBoosterIds)) {
    cloned.activeBoosterIds = request.activeBoosterIds.filter(
      (id): id is string => typeof id === 'string',
    );
  }
  if (request.progressSnapshot) {
    cloned.progressSnapshot = request.progressSnapshot;
  }
  if (request.tutorial === true) {
    cloned.tutorial = true;
  }
  if (request.pvp) {
    cloned.pvp = normalizePvpConfig(request.pvp);
  }
  return cloned;
}

/** Legacy-fallback прогресс, если запрос пришёл без снимка и без доступа к store. */
function createFallbackProgress(
  request: BattleStartRequest,
  options: BattleLauncherOptions,
): GameProgress {
  const base = createDefaultProgress();
  const tank = base.tanks[request.tankId];
  if (!tank) {
    return base;
  }
  const rawLevel = options.getWeaponLevel?.(request.tankId, request.weaponId) ?? 0;
  const level = Math.min(5, Math.max(0, Math.floor(normalizeNumber(rawLevel, 0))));
  const weaponLevels = { ...tank.weaponLevels };
  if (Object.hasOwn(weaponLevels, request.weaponId)) {
    weaponLevels[request.weaponId] = level;
  }
  return {
    ...base,
    selectedTankId: request.tankId,
    selectedWeaponId: request.weaponId,
    tanks: {
      ...base.tanks,
      [request.tankId]: { ...tank, unlocked: true, weaponLevels },
    },
  };
}

/**
 * PvP: все 5 танков доступны в бою, поэтому недостающие в снимке танки
 * добираем из дефолтного прогресса (без изменения исходного объекта).
 */
function ensurePvpProgress(progress: GameProgress): GameProgress {
  let base: GameProgress | null = null;
  let tanks: Record<string, GameProgress['tanks'][string]> | null = null;
  for (const tankId of TANK_IDS) {
    if (Object.hasOwn(progress.tanks, tankId)) {
      continue;
    }
    if (!base) {
      base = createDefaultProgress();
    }
    if (!tanks) {
      tanks = { ...progress.tanks };
    }
    const fallbackTank = base.tanks[tankId];
    if (fallbackTank && !Object.hasOwn(tanks, tankId)) {
      tanks[tankId] = { ...fallbackTank, unlocked: true };
    }
  }
  if (!tanks) {
    return progress;
  }
  return { ...progress, tanks };
}

function buildSession(
  request: BattleStartRequest,
  options: BattleLauncherOptions,
): MetaBattleSession {
  const rawProgress =
    request.progressSnapshot ??
    options.getProgress?.() ??
    createFallbackProgress(request, options);
  const pvpConfig = request.pvp ? normalizePvpConfig(request.pvp) : null;
  const progress = pvpConfig ? ensurePvpProgress(rawProgress) : rawProgress;
  const loadout = buildBattleLoadout(progress, {
    campaignLevel: request.campaignLevel,
    tankId: request.tankId,
    weaponId: request.weaponId,
    activeBoosterIds: request.activeBoosterIds,
    modifiers: request.modifiers,
  });

  if (!pvpConfig) {
    return {
      request,
      loadout,
      battleWeaponId: loadout.startingWeapon.battleId,
      weaponLevel: loadout.startingWeapon.level,
      weaponDamageMultiplier: loadout.startingWeapon.damageMultiplier,
      weaponRadiusMultiplier: loadout.startingWeapon.radiusMultiplier,
    };
  }

  const p2Config = getTankConfig(pvpConfig.player2UnitId);
  const player2Loadout = buildBattleLoadout(progress, {
    campaignLevel: 1,
    tankId: pvpConfig.player2UnitId,
    weaponId: p2Config?.weaponIds[0] ?? FALLBACK_BATTLE_WEAPON_ID,
    activeBoosterIds: [],
    modifiers: request.modifiers,
  });
  return {
    request,
    loadout,
    battleWeaponId: loadout.startingWeapon.battleId,
    weaponLevel: loadout.startingWeapon.level,
    weaponDamageMultiplier: loadout.startingWeapon.damageMultiplier,
    weaponRadiusMultiplier: loadout.startingWeapon.radiusMultiplier,
    pvp: {
      config: clonePvpConfig(pvpConfig),
      player1Loadout: loadout,
      player2Loadout,
    },
  };
}

function ensureGameContainer(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(GAME_CONTAINER_ID)) return;
  if (!document.body) return;
  const container = document.createElement('div');
  container.id = GAME_CONTAINER_ID;
  const host = document.getElementById('app') ?? document.body;
  host.insertBefore(container, host.firstChild);
}

/**
 * Создаёт BattleLauncher поверх Phaser: игра создаётся лениво при первом бою,
 * при выходе сцена останавливается и цикл игры усыпляется, повторный старт
 * будит цикл и перезапускает сцену с новым запросом.
 */
export function createBattleLauncher(options: BattleLauncherOptions = {}): BattleLauncher {
  const battleEndListeners = new Set<(payload: BattleEndPayload) => void>();
  const progressListeners = new Set<(event: BattleProgressEvent) => void>();
  const exitListeners = new Set<() => void>();
  const openSettingsListeners = new Set<() => void>();
  const settingsListeners = new Set<(settings: GameSettings) => void>();
  const pvpExitListeners = new Set<(event: PvpExitEvent) => void>();

  let game: Phaser.Game | null = null;
  let gameLoading = false;
  let wantBattle = false;
  let session: MetaBattleSession | null = null;
  let settings: GameSettings = normalizeSettings(createDefaultSettings());
  let sceneHandle: Phaser.Scene | null = null;
  let sceneRunning = false;
  let everStartedScene = false;

  function setAppScreen(screen: 'menu' | 'battle'): void {
    if (typeof document !== 'undefined' && document.body) {
      document.body.dataset.appScreen = screen;
    }
  }

  function applyAudioSettings(): void {
    audio.setMusicVolume(settings.musicVolume);
    audio.setSfxVolume(settings.sfxVolume);
    audio.setUserMuted(settings.soundMuted);
  }

  function notifySettings(): void {
    for (const listener of [...settingsListeners]) {
      try {
        listener(settings);
      } catch (error) {
        console.error('[battleBridge] settings listener failed', error);
      }
    }
  }

  function emitBattleEndInternal(payload: BattleEndPayload): void {
    for (const listener of [...battleEndListeners]) {
      try {
        listener(payload);
      } catch (error) {
        console.error('[battleBridge] battleEnd listener failed', error);
      }
    }
  }

  function emitBattleProgressInternal(event: BattleProgressEvent): void {
    for (const listener of [...progressListeners]) {
      try {
        listener(event);
      } catch (error) {
        console.error('[battleBridge] progress listener failed', error);
      }
    }
  }

  function emitExitRequestInternal(): void {
    for (const listener of [...exitListeners]) {
      try {
        listener();
      } catch (error) {
        console.error('[battleBridge] exitRequest listener failed', error);
      }
    }
  }

  function emitOpenSettingsRequestInternal(): void {
    for (const listener of [...openSettingsListeners]) {
      try {
        listener();
      } catch (error) {
        console.error('[battleBridge] openSettingsRequest listener failed', error);
      }
    }
  }

  function emitPvpExitInternal(event: PvpExitEvent): void {
    for (const listener of [...pvpExitListeners]) {
      try {
        listener({
          config: clonePvpConfig(event.config),
          destination: event.destination,
        });
      } catch (error) {
        console.error('[battleBridge] pvpExit listener failed', error);
      }
    }
  }

  function wakeGameLoop(): void {
    if (!game || !game.isBooted) return;
    try {
      game.loop.wake();
    } catch (error) {
      console.error('[battleBridge] failed to wake game loop', error);
    }
  }

  function sleepGameLoop(): void {
    if (!game || !game.isBooted) return;
    try {
      game.loop.sleep();
    } catch (error) {
      console.error('[battleBridge] failed to sleep game loop', error);
    }
  }

  function ensureGame(): void {
    if (game || gameLoading) return;
    gameLoading = true;
    void import('../../game/config')
      .then(({ createGame }) => {
        if (!wantBattle) return;
        ensureGameContainer();
        game = createGame(GAME_CONTAINER_ID);
      })
      .catch((error: unknown) => {
        console.error('[battleBridge] failed to create Phaser game', error);
        game = null;
        if (wantBattle) {
          wantBattle = false;
          session = null;
          setAppScreen('menu');
          emitExitRequestInternal();
        }
      })
      .finally(() => {
        gameLoading = false;
      });
  }

  /** Будит цикл и перезапускает/стартует сцену боя (как при новом старте). */
  function resumeBattleScene(): void {
    if (!game) {
      ensureGame();
      return;
    }

    wakeGameLoop();
    if (sceneRunning && sceneHandle) {
      try {
        sceneHandle.scene.restart();
      } catch (error) {
        console.error('[battleBridge] failed to restart battle scene', error);
      }
      return;
    }
    if (everStartedScene && sceneHandle) {
      try {
        sceneHandle.scene.start('GameScene');
      } catch (error) {
        console.error('[battleBridge] failed to start battle scene', error);
      }
    }
    // Первый запуск: сцена ещё грузится и сама прочитает актуальную сессию в create().
  }

  function startBattle(request: BattleStartRequest): void {
    const normalized = cloneRequest(request);
    session = buildSession(normalized, options);
    wantBattle = true;
    setAppScreen('battle');
    resumeBattleScene();
  }

  /** PvP-реванш: обновляет pvp-конфиг (включая seriesScore) и перезапускает сцену. */
  function requestPvpRematch(config: PvpMatchConfig): void {
    if (!session || !session.pvp) {
      return;
    }
    const normalized = normalizePvpConfig(config);
    session = {
      ...session,
      request: { ...session.request, pvp: clonePvpConfig(normalized) },
      pvp: {
        config: clonePvpConfig(normalized),
        player1Loadout: session.pvp.player1Loadout,
        player2Loadout: session.pvp.player2Loadout,
      },
    };
    wantBattle = true;
    setAppScreen('battle');
    resumeBattleScene();
  }

  /** Выход из PvP-боя: завершает сессию и эмитит onPvpExit с копией конфига. */
  function exitPvpBattle(config: PvpMatchConfig, destination: 'lobby' | 'menu'): void {
    exitBattle();
    emitPvpExitInternal({
      config: clonePvpConfig(normalizePvpConfig(config)),
      destination: destination === 'lobby' ? 'lobby' : 'menu',
    });
  }

  function exitBattle(): void {
    wantBattle = false;
    session = null;
    setAppScreen('menu');
    if (!game) return;

    if (sceneRunning && sceneHandle) {
      try {
        sceneHandle.scene.stop();
      } catch (error) {
        console.error('[battleBridge] failed to stop battle scene', error);
        sleepGameLoop();
      }
      // Цикл усыпляется в notifySceneShutdown(), когда остановка сцены обработана.
      return;
    }
    if (game.isBooted && everStartedScene) {
      sleepGameLoop();
    }
  }

  function pauseForBackground(): void {
    if (!sceneRunning || !sceneHandle) return;
    try {
      const scene = sceneHandle as Phaser.Scene & { pauseForBackground?: () => void };
      scene.pauseForBackground?.();
    } catch (error) {
      console.error('[battleBridge] failed to pause scene for background', error);
    }
  }

  function resumeForBackground(): void {
    if (!sceneRunning || !sceneHandle) return;
    try {
      const scene = sceneHandle as Phaser.Scene & { resumeForBackground?: () => void };
      scene.resumeForBackground?.();
    } catch (error) {
      console.error('[battleBridge] failed to resume scene after background', error);
    }
  }

  function applySettings(nextSettings: GameSettings): void {
    settings = normalizeSettings(nextSettings);
    applyAudioSettings();
    notifySettings();
  }

  const runtime: BattleRuntime = {
    getActiveSession(): MetaBattleSession | null {
      return wantBattle ? session : null;
    },
    getSettings(): GameSettings {
      return { ...settings };
    },
    subscribeSettings(listener: (next: GameSettings) => void): () => void {
      settingsListeners.add(listener);
      return () => {
        settingsListeners.delete(listener);
      };
    },
    notifySceneCreated(scene: Phaser.Scene): void {
      sceneHandle = scene;
      sceneRunning = true;
      everStartedScene = true;
    },
    notifySceneShutdown(): void {
      sceneRunning = false;
      if (!wantBattle) {
        sleepGameLoop();
      }
    },
    emitBattleEnd(payload: BattleEndPayload): void {
      emitBattleEndInternal(payload);
    },
    emitBattleProgress(event: BattleProgressEvent): void {
      emitBattleProgressInternal(event);
    },
    emitExitRequest(): void {
      emitExitRequestInternal();
    },
    emitOpenSettingsRequest(): void {
      emitOpenSettingsRequestInternal();
    },
    requestPvpRematch(config: PvpMatchConfig): void {
      requestPvpRematch(config);
    },
    exitPvpBattle(config: PvpMatchConfig, destination: 'lobby' | 'menu'): void {
      exitPvpBattle(config, destination);
    },
  };

  activeRuntime = runtime;
  applyAudioSettings();

  return {
    startBattle,
    exitBattle,
    pauseForBackground,
    resumeForBackground,
    applySettings,
    onBattleEnd(listener: (payload: BattleEndPayload) => void): () => void {
      battleEndListeners.add(listener);
      return () => {
        battleEndListeners.delete(listener);
      };
    },
    onBattleProgress(listener: (event: BattleProgressEvent) => void): () => void {
      progressListeners.add(listener);
      return () => {
        progressListeners.delete(listener);
      };
    },
    onExitRequest(listener: () => void): () => void {
      exitListeners.add(listener);
      return () => {
        exitListeners.delete(listener);
      };
    },
    onOpenSettingsRequest(listener: () => void): () => void {
      openSettingsListeners.add(listener);
      return () => {
        openSettingsListeners.delete(listener);
      };
    },
    onPvpExit(listener: (event: PvpExitEvent) => void): () => void {
      pvpExitListeners.add(listener);
      return () => {
        pvpExitListeners.delete(listener);
      };
    },
  };
}
