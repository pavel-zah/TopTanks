// Реактивный store мета-игры TopTanks: единое состояние между StorageService,
// чистой логикой (S3–S5) и UI. Без Phaser/DOM; импорты `.ts` для Node 24 type stripping.

import {
  CHEST_TIER_CONFIGS,
  getProgressReward,
  getTankConfig,
  isBossLevel,
} from '../config/index.ts';
import type { CalendarReward } from '../config/index.ts';
import { createDefaultProgress, createDefaultSettings } from '../defaults.ts';
import {
  applyTankCards,
  applyTankStarUpgrade,
  applyTankUnlockWithCards,
  applyTankUpgrade,
  applyWeaponUpgrade,
  buyTank as buyTankLogic,
  claimAchievement as claimAchievementLogic,
  claimProgressReward as claimProgressRewardLogic,
} from '../logic/progression.ts';
import {
  buyChest as buyChestLogic,
  claimAdChest as claimAdChestLogic,
  dequeuePendingChest,
  grantChestOrOpen,
  openChestTier as openChestTierLogic,
} from '../chestService.ts';
import {
  buySkin as buySkinLogic,
  selectSkin as selectSkinLogic,
} from '../logic/skins.ts';
import {
  applyBattleResult as applyBattleResultLogic,
  buyShopCard as buyShopCardLogic,
  refreshShopIfNeeded,
} from '../logic/rewards.ts';
import {
  applyBattleProgressEvent,
  applyBattleStatsToMissions,
  applyMetaActionToMissions,
  claimDailyBonusChest as claimDailyBonusChestLogic,
  claimMissionReward as claimMissionRewardLogic,
  ensureDailyMissions,
  rerollDailyMission,
} from '../logic/missions.ts';
import { claimLoginReward as claimLoginRewardLogic } from '../logic/loginCalendar.ts';
import { selectAvatar as selectAvatarLogic } from '../logic/avatars.ts';
import {
  buyBooster as buyBoosterLogic,
  consumeEquippedBoosters,
  getCoinRewardMultiplier,
  grantFreeCaptains,
  selectCaptain as selectCaptainLogic,
  toggleBoosterEquip as toggleBoosterEquipLogic,
  unlockCaptain as unlockCaptainLogic,
  upgradeSkill as upgradeSkillLogic,
} from '../logic/loadout.ts';
import {
  addLifetimeCoins,
  recordTankBought,
  recordWeaponUpgrade,
  updateLifetimeStats,
} from '../logic/lifetimeStats.ts';
import { claimAchievementTier as claimAchievementTierLogic } from '../logic/achievementsTiers.ts';
import { applyBattleTrophies } from '../logic/leagues.ts';
import { buildBattleRequest } from '../logic/battle.ts';
import { getEquippedBoosterIds, isHangarWeaponUnlocked } from '../logic/selectors.ts';
import { analytics } from '../../game/services/AnalyticsService.ts';
import type { MetaStorage } from '../vkStorageAdapter.ts';
import { normalizeSettings } from '../storage/serialization.ts';
import { ACHIEVEMENT_TIER_IDS } from '../types.ts';
import type {
  AchievementTierId,
  BattleProgressEvent,
  BattleResultStats,
  BattleRewardSummary,
  BattleStartRequest,
  ChestOpenResult,
  ChestSource,
  ChestTier,
  DailyMissionState,
  GameProgress,
  GameSettings,
  ShopCard,
} from '../types.ts';

export type MetaStoreStatus = 'loading' | 'ready' | 'error';

/** Параметры подготовки боя: tutorial — первый обучающий бой (Спринт 4). */
export interface PrepareBattleRequestOptions {
  tutorial?: boolean;
}

// Туториальный бой всегда идёт на 1 уровне со стартовым танком и базукой.
const TUTORIAL_LEVEL = 1;
const TUTORIAL_TANK_ID = 'avanguard';
const TUTORIAL_WEAPON_ID = 'bazooka';

export interface MetaStoreState {
  status: MetaStoreStatus;
  settings: GameSettings;
  progress: GameProgress;
}

export type Unsubscribe = () => void;

export interface MetaStoreDeps {
  storage: MetaStorage;
  now?: () => number;
  rng?: () => number;
}

type ProgressActionResult = { progress: GameProgress; ok: boolean };

/** Результат клейма ступени многоуровневого достижения. */
export interface ClaimAchievementTierOutcome {
  ok: boolean;
  tier?: number;
  gems?: number;
  nextAvailable?: boolean;
}

/** Результат получения награды календаря входа. */
export interface ClaimLoginRewardOutcome {
  ok: boolean;
  reward?: CalendarReward;
  chestTier?: ChestTier;
}

/** Глубоко замораживает state, чтобы подписчики не могли случайно его мутировать. */
function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (!Object.isFrozen(value)) Object.freeze(value);
  const record = value as unknown as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    deepFreeze(record[key]);
  }
  return value;
}

function mergeVolume(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function mergeLanguage(
  value: GameSettings['language'] | undefined,
  fallback: GameSettings['language'],
): GameSettings['language'] {
  return value === 'ru' || value === 'en' ? value : fallback;
}

function mergeBoolean(value: boolean | undefined, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Сливает patch с текущими настройками и нормализует значения (объёмы 0..1, ru/en, boolean). */
function mergeSettings(current: GameSettings, patch: Partial<GameSettings>): GameSettings {
  const merged: GameSettings = {
    musicVolume: mergeVolume(patch.musicVolume, current.musicVolume),
    sfxVolume: mergeVolume(patch.sfxVolume, current.sfxVolume),
    soundMuted: mergeBoolean(patch.soundMuted, current.soundMuted),
    language: mergeLanguage(patch.language, current.language),
    vibration: mergeBoolean(patch.vibration, current.vibration),
    shake: mergeBoolean(patch.shake, current.shake),
  };
  return normalizeSettings(merged);
}

function findShopCard(progress: GameProgress, cardId: string): ShopCard | undefined {
  return progress.shop.cards.find((card) => card.id === cardId);
}

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Число реально открытых танков в сохранении. */
function countUnlockedTanks(progress: GameProgress): number {
  let count = 0;
  for (const tank of Object.values(progress.tanks)) {
    if (tank && tank.unlocked === true) {
      count += 1;
    }
  }
  return count;
}

/** Синхронизирует tanksBought: не меньше числа открытых танков (стартовый считается). */
function syncTanksBought(progress: GameProgress): GameProgress {
  const owned = countUnlockedTanks(progress);
  const current = toNonNegativeInt(progress.meta.lifetimeStats.tanksBought);
  if (owned <= current) {
    return progress;
  }
  return {
    ...progress,
    meta: {
      ...progress.meta,
      lifetimeStats: {
        ...progress.meta.lifetimeStats,
        tanksBought: owned,
      },
    },
  };
}

export class MetaStore {
  private readonly storage: MetaStorage;
  private readonly now: () => number;
  private readonly rng: () => number;
  private readonly listeners = new Set<(state: MetaStoreState) => void>();
  private state: Readonly<MetaStoreState>;
  private initPromise: Promise<void> | null = null;
  /** In-memory очередь выполненных миссий для тостов UI (не сохраняется). */
  private pendingCompletedMissions: DailyMissionState[] = [];

  constructor(deps: MetaStoreDeps) {
    this.storage = deps.storage;
    this.now = deps.now ?? (() => Date.now());
    this.rng = deps.rng ?? (() => Math.random());
    this.state = deepFreeze({
      status: 'loading',
      settings: createDefaultSettings(),
      progress: createDefaultProgress(),
    });
  }

  /** Загружает сохранения и переводит store в ready; при ошибке — дефолты и ready. */
  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.loadInitialState();
    return this.initPromise;
  }

  getState(): Readonly<MetaStoreState> {
    return this.state;
  }

  subscribe(listener: (state: MetaStoreState) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  updateSettings(patch: Partial<GameSettings>): void {
    const settings = mergeSettings(this.state.settings, patch);
    this.setState({
      status: this.state.status,
      settings,
      progress: this.state.progress,
    });
    this.persistSettings(settings);
  }

  flushSettings(): Promise<void> {
    return this.storage.flush();
  }

  /**
   * Итог боя: гарантирует миссии дня, начисляет награды с множителем «Мародёра»,
   * двигает миссии/статистику/трофеи и выдаёт бесплатных капитанов на 3 уровне.
   */
  applyBattleResult(stats: BattleResultStats): BattleRewardSummary {
    const now = this.now();
    const before = this.state.progress;
    let progress = ensureDailyMissions(before, now, this.rng);
    const coinMultiplier = getCoinRewardMultiplier(progress);
    const base = applyBattleResultLogic(progress, stats, now, this.rng, coinMultiplier);
    progress = base.progress;

    const missionResult = applyBattleStatsToMissions(progress, stats);
    progress = missionResult.progress;
    this.enqueueCompleted(missionResult.completed);

    progress = updateLifetimeStats(progress, stats, base.summary.coins);
    const trophies = applyBattleTrophies(progress, stats.outcome);
    progress = trophies.progress;
    const openedNow: ChestOpenResult[] = [];
    if (base.summary.chestReady) {
      const grant = this.grantChestInto(progress, 'rare', 'map');
      progress = grant.progress;
      if (grant.opened) openedNow.push(grant.opened);
    }
    if (trophies.promoted) {
      const grant = this.grantChestInto(progress, 'epic', 'league');
      progress = grant.progress;
      if (grant.opened) openedNow.push(grant.opened);
    }
    const level = Math.min(
      30,
      Math.max(1, Math.floor(Number.isFinite(stats.level) ? stats.level : 1)),
    );
    if (
      stats.outcome === 'win' &&
      isBossLevel(level) &&
      level > before.maxCompletedLevel
    ) {
      const grant = this.grantChestInto(progress, 'legendary', 'battle');
      progress = grant.progress;
      if (grant.opened) openedNow.push(grant.opened);
    }

    let summary: BattleRewardSummary = base.summary;
    if (stats.outcome === 'win') {
      const beforeChest = progress;
      const opened = openChestTierLogic(progress, 'basic', 'battle', this.rng);
      progress = opened.progress;
      const chestCoins = opened.progress.coins - beforeChest.coins;
      if (chestCoins > 0) {
        progress = addLifetimeCoins(progress, chestCoins);
      }
      const chestMissions = applyMetaActionToMissions(progress, 'chest_opened');
      progress = chestMissions.progress;
      this.enqueueCompleted(chestMissions.completed);
      this.trackNewChestOpened(opened.result);
      summary = { ...base.summary, chest: opened.result };
    }

    progress = grantFreeCaptains(progress);
    this.commitProgress(progress);
    for (const chest of openedNow) {
      this.trackNewChestOpened(chest);
    }
    return summary;
  }

  /** Live-событие боя: обновляет миссии дня и возвращает только что выполненные. */
  trackBattleProgress(event: BattleProgressEvent): DailyMissionState[] {
    const current = this.state.progress;
    const ensured = ensureDailyMissions(current, this.now(), this.rng);
    const result = applyBattleProgressEvent(ensured, event);
    const completed = result.completed.map((mission) => ({ ...mission }));
    if (result.progress !== current) {
      this.commitProgress(result.progress);
    }
    if (completed.length > 0) {
      this.pendingCompletedMissions.push(...completed.map((mission) => ({ ...mission })));
    }
    return completed;
  }

  /** Забирает накопленные выполненные миссии для тостов (очищает очередь). */
  drainCompletedMissions(): DailyMissionState[] {
    const completed = this.pendingCompletedMissions;
    this.pendingCompletedMissions = [];
    return completed;
  }

  /** Бесплатный реролл одной активной незавершённой миссии (1 раз в день). */
  rerollMission(missionId: string): boolean {
    const current = this.state.progress;
    const result = rerollDailyMission(current, missionId, this.rng, this.now());
    if (result.ok) {
      this.commitProgress(result.progress);
      analytics.track('mission_rerolled', { missionId });
      return true;
    }
    if (result.progress !== current) {
      this.commitProgress(result.progress);
    }
    return false;
  }

  /** Забирает награду выполненной миссии; монеты/XP/уровень учитываются в мете. */
  claimMission(missionId: string): boolean {
    const current = this.state.progress;
    const ensured = ensureDailyMissions(current, this.now(), this.rng);
    const result = claimMissionRewardLogic(ensured, missionId);
    if (!result.ok) {
      if (ensured !== current) {
        this.commitProgress(ensured);
      }
      return false;
    }
    let next = result.progress;
    if (result.reward && result.reward.coins > 0) {
      next = addLifetimeCoins(next, result.reward.coins);
    }
    next = grantFreeCaptains(next);
    this.commitProgress(next);
    analytics.track('mission_claimed', { missionId });
    if (next.playerLevel > current.playerLevel) {
      analytics.track('player_level_up', { level: next.playerLevel, source: 'mission' });
    }
    return true;
  }

  /** Забирает бонусный сундук за 3/3 выполненных миссий дня: Редкий сундук в очередь. */
  claimDailyBonusChest(): boolean {
    const current = this.state.progress;
    const ensured = ensureDailyMissions(current, this.now(), this.rng);
    const result = claimDailyBonusChestLogic(ensured);
    if (!result.ok) {
      if (ensured !== current) {
        this.commitProgress(ensured);
      }
      return false;
    }
    const grant = this.grantChestInto(result.progress, 'rare', 'missions');
    this.commitProgress(grant.progress);
    if (grant.opened) {
      this.trackNewChestOpened(grant.opened);
    }
    analytics.track('daily_bonus_chest_claimed');
    return true;
  }

  /** Забирает награду дня календаря входа; сундук дней 6/7 кладёт в очередь. */
  claimLoginReward(): ClaimLoginRewardOutcome {
    const current = this.state.progress;
    const now = this.now();
    const ensured = ensureDailyMissions(current, now, this.rng);
    const result = claimLoginRewardLogic(ensured, now);
    if (!result.ok) {
      if (ensured !== current) {
        this.commitProgress(ensured);
      }
      return { ok: false };
    }
    let next = result.progress;
    let opened: ChestOpenResult | null = null;
    const chestTier = result.reward?.chestTier;
    if (chestTier) {
      const grant = this.grantChestInto(next, chestTier, 'calendar');
      next = grant.progress;
      opened = grant.opened;
    }
    const coinsEarned = result.reward?.coins ?? 0;
    if (coinsEarned > 0) {
      next = addLifetimeCoins(next, coinsEarned);
    }
    this.commitProgress(next);
    if (opened) {
      this.trackNewChestOpened(opened);
    }
    analytics.track('login_reward_claimed', { day: result.reward?.day ?? 0 });
    const outcome: ClaimLoginRewardOutcome = { ok: true };
    if (result.reward) {
      outcome.reward = result.reward;
    }
    if (chestTier) {
      outcome.chestTier = chestTier;
    }
    return outcome;
  }

  /** Выбирает открытый аватар игрока. */
  selectAvatar(avatarId: string): boolean {
    const current = this.state.progress;
    const result = selectAvatarLogic(current, avatarId);
    if (!result.ok) {
      return false;
    }
    if (result.progress.selectedAvatarId !== current.selectedAvatarId) {
      this.commitProgress(result.progress);
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Сундуки/карточки/звёзды/скины (Спринт L1)
  // -------------------------------------------------------------------------

  /**
   * Выдаёт сундук нового тира: кладёт в очередь pendingChests либо, если очередь
   * заполнена (MAX_PENDING_CHESTS), сразу открывает через openChestTier, чтобы не потерять награду.
   */
  grantChest(tier: ChestTier, source: ChestSource = 'pending'): boolean {
    if (!Object.hasOwn(CHEST_TIER_CONFIGS, tier)) return false;
    const current = this.state.progress;
    const grant = this.grantChestInto(current, tier, source);
    this.commitProgress(grant.progress);
    if (grant.opened) {
      this.trackNewChestOpened(grant.opened);
    } else {
      analytics.track('chest_granted', { tier, source });
    }
    return true;
  }

  /** Прямое открытие сундука нового тира (награда/туториал/бой) с пост-обработками. */
  openChestTier(tier: ChestTier, source: ChestSource): ChestOpenResult | null {
    if (!Object.hasOwn(CHEST_TIER_CONFIGS, tier)) return null;
    const current = this.state.progress;
    const opened = openChestTierLogic(current, tier, source, this.rng);
    this.applyChestOpen(current, opened.progress);
    this.trackNewChestOpened(opened.result);
    return opened.result;
  }

  /** Снимает первый сундук из очереди и открывает его (source 'pending'). */
  claimNextPendingChest(): ChestOpenResult | null {
    const current = this.state.progress;
    const dequeued = dequeuePendingChest(current);
    if (!dequeued) return null;
    const opened = openChestTierLogic(dequeued.progress, dequeued.tier, 'pending', this.rng);
    this.applyChestOpen(current, opened.progress);
    this.trackNewChestOpened(opened.result);
    return opened.result;
  }

  /** Покупка сундука нового тира за монеты/кристаллы с открытием (source 'shop'). */
  buyChest(tier: ChestTier, currency: 'coins' | 'gems'): ChestOpenResult | null {
    if (!Object.hasOwn(CHEST_TIER_CONFIGS, tier)) return null;
    const current = this.state.progress;
    const bought = buyChestLogic(current, tier, currency, this.rng);
    if (!bought) return null;
    const spentCoins =
      currency === 'coins' ? CHEST_TIER_CONFIGS[tier].coinPrice : 0;
    this.applyChestOpen(current, bought.progress, spentCoins);
    analytics.track('chest_bought', { tier, currency });
    this.trackNewChestOpened(bought.result);
    return bought.result;
  }

  /** Открывает рекламный сундук с дневным лимитом (source 'ad'). */
  claimAdChest(): ChestOpenResult | null {
    const current = this.state.progress;
    const claimed = claimAdChestLogic(current, this.now(), this.rng);
    if (!claimed) return null;
    this.applyChestOpen(current, claimed.progress);
    analytics.track('ad_chest_claimed', { tier: claimed.result.tier });
    this.trackNewChestOpened(claimed.result);
    return claimed.result;
  }

  /** Ручной апгрейд звезды танка карточками и монетами. */
  upgradeTankStar(tankId: string): boolean {
    const result = applyTankStarUpgrade(this.state.progress, tankId);
    if (!result.ok) return false;
    const missionResult = applyMetaActionToMissions(result.progress, 'upgrade_tank_or_weapon');
    this.enqueueCompleted(missionResult.completed);
    this.commitProgress(missionResult.progress);
    analytics.track('tank_star_upgraded', {
      tankId,
      stars: missionResult.progress.tanks[tankId]?.stars ?? 0,
    });
    return true;
  }

  /** Открывает закрытый танк накопленными карточками. */
  unlockTankWithCards(tankId: string): boolean {
    const result = applyTankUnlockWithCards(this.state.progress, tankId);
    if (!result.ok) return false;
    const next = syncTanksBought(recordTankBought(result.progress));
    this.commitProgress(next);
    analytics.track('tank_unlocked', { tankId, source: 'cards' });
    return true;
  }

  /** Выбирает открытый скин танка. */
  selectSkin(tankId: string, skinId: string): boolean {
    const current = this.state.progress;
    const result = selectSkinLogic(current, tankId, skinId);
    if (!result.ok) return false;
    if (result.progress !== current) {
      this.commitProgress(result.progress);
      analytics.track('skin_selected', { tankId, skinId });
    }
    return true;
  }

  /** Покупает скин за валюту, открывает и сразу выбирает его. */
  buySkin(tankId: string, skinId: string): boolean {
    const result = buySkinLogic(this.state.progress, tankId, skinId);
    if (!result.ok) return false;
    this.commitProgress(result.progress);
    analytics.track('skin_bought', { tankId, skinId });
    return true;
  }

  upgradeTank(tankId: string): boolean {
    const result = applyTankUpgrade(this.state.progress, tankId);
    if (!result.ok) return false;
    const missionResult = applyMetaActionToMissions(result.progress, 'upgrade_tank_or_weapon');
    this.enqueueCompleted(missionResult.completed);
    this.commitProgress(missionResult.progress);
    analytics.track('tank_upgraded', {
      tankId,
      level: missionResult.progress.tanks[tankId]?.level ?? 0,
    });
    return true;
  }

  buyTank(tankId: string): boolean {
    const result = buyTankLogic(this.state.progress, tankId);
    if (!result.ok) return false;
    const next = syncTanksBought(recordTankBought(result.progress));
    this.commitProgress(next);
    analytics.track('tank_bought', { tankId });
    return true;
  }

  selectTank(tankId: string): void {
    const progress = this.state.progress;
    const tank = progress.tanks[tankId];
    const config = getTankConfig(tankId);
    if (!tank || !tank.unlocked || !config) return;

    let weaponId = progress.selectedWeaponId;
    const weaponValid =
      config.weaponIds.includes(weaponId) &&
      isHangarWeaponUnlocked(tankId, weaponId, progress);
    if (!weaponValid) {
      const fallback = config.weaponIds.find((id) =>
        isHangarWeaponUnlocked(tankId, id, progress),
      );
      if (!fallback) return;
      weaponId = fallback;
    }

    if (progress.selectedTankId === tankId && progress.selectedWeaponId === weaponId) {
      return;
    }
    this.commitProgress({ ...progress, selectedTankId: tankId, selectedWeaponId: weaponId });
    analytics.track('tank_selected', { tankId, weaponId });
  }

  selectWeapon(tankId: string, weaponId: string): void {
    const progress = this.state.progress;
    const tank = progress.tanks[tankId];
    if (!tank || !tank.unlocked) return;
    if (!isHangarWeaponUnlocked(tankId, weaponId, progress)) return;
    if (progress.selectedTankId === tankId && progress.selectedWeaponId === weaponId) {
      return;
    }
    // Выбор пушки чужого (но открытого) танка синхронно переключает и танк,
    // чтобы selectedWeaponId всегда принадлежал selectedTankId.
    this.commitProgress({ ...progress, selectedTankId: tankId, selectedWeaponId: weaponId });
    analytics.track('weapon_equipped', { weaponId, tankId });
  }

  upgradeWeapon(tankId: string, weaponId: string): boolean {
    const result = applyWeaponUpgrade(this.state.progress, tankId, weaponId);
    if (!result.ok) return false;
    const withUpgradeCount = recordWeaponUpgrade(result.progress);
    const missionResult = applyMetaActionToMissions(withUpgradeCount, 'upgrade_tank_or_weapon');
    this.enqueueCompleted(missionResult.completed);
    this.commitProgress(missionResult.progress);
    analytics.track('weapon_upgraded', {
      tankId,
      weaponId,
      level: missionResult.progress.tanks[tankId]?.weaponLevels[weaponId] ?? 0,
    });
    return true;
  }

  claimProgressReward(level: number): boolean {
    const result = claimProgressRewardLogic(this.state.progress, level);
    if (!result.ok) return false;
    let next = result.progress;
    let opened: ChestOpenResult | null = null;
    const reward = getProgressReward(level);
    if (reward?.kind === 'chest' && reward.chestTier) {
      const grant = this.grantChestInto(next, reward.chestTier, 'progress');
      next = grant.progress;
      opened = grant.opened;
    } else if (reward?.kind === 'coins' && reward.amount && reward.amount > 0) {
      next = addLifetimeCoins(next, reward.amount);
    }
    next = grantFreeCaptains(next);
    this.commitProgress(next);
    if (opened) {
      this.trackNewChestOpened(opened);
    }
    analytics.track('progress_reward_claimed', { level });
    return true;
  }

  /** Legacy-достижения S10 (до UI-спринта): остаются рабочими. */
  claimAchievement(id: string): boolean {
    return this.applyProgressResult(claimAchievementLogic(this.state.progress, id));
  }

  /** Забирает следующую ступень (Бронза → Серебро → Золото) многоуровневой ачивки. */
  claimAchievementTier(id: string): ClaimAchievementTierOutcome {
    if (!(ACHIEVEMENT_TIER_IDS as readonly string[]).includes(id)) {
      return { ok: false };
    }
    const result = claimAchievementTierLogic(this.state.progress, id as AchievementTierId);
    if (!result.ok) {
      return { ok: false };
    }
    this.commitProgress(result.progress);
    if (result.tier !== undefined) {
      analytics.track('achievement_tier_claimed', { id, tier: result.tier });
    }
    return {
      ok: true,
      tier: result.tier,
      gems: result.gems,
      nextAvailable: result.nextAvailable,
    };
  }

  buyBooster(boosterId: string): boolean {
    const result = buyBoosterLogic(this.state.progress, boosterId);
    if (!this.applyProgressResult(result)) return false;
    analytics.track('booster_bought', { boosterId });
    return true;
  }

  toggleBoosterEquip(boosterId: string): boolean {
    const result = toggleBoosterEquipLogic(this.state.progress, boosterId);
    if (!this.applyProgressResult(result)) return false;
    if (result.progress.meta.equippedBoosters.includes(boosterId)) {
      analytics.track('booster_equipped', { boosterId });
    }
    return true;
  }

  upgradeSkill(skillId: string): boolean {
    const result = upgradeSkillLogic(this.state.progress, skillId);
    if (!this.applyProgressResult(result)) return false;
    analytics.track('skill_upgraded', {
      skillId,
      level: result.progress.meta.skills[skillId] ?? 0,
    });
    return true;
  }

  unlockCaptain(captainId: string): boolean {
    const result = unlockCaptainLogic(this.state.progress, captainId);
    if (!this.applyProgressResult(result)) return false;
    analytics.track('captain_bought', { captainId });
    return true;
  }

  selectCaptain(captainId: string | null): boolean {
    const result = selectCaptainLogic(this.state.progress, captainId);
    const changed = result.ok && result.progress !== this.state.progress;
    if (!this.applyProgressResult(result)) return false;
    if (changed && captainId !== null) {
      analytics.track('captain_selected', { captainId });
    }
    return true;
  }

  buyShopCard(cardId: string): boolean {
    const current = this.state.progress;
    const result = buyShopCardLogic(current, cardId);
    if (!result.ok) return false;
    const card = findShopCard(current, cardId);
    if (!card) return false;
    // buyShopCard из logic/rewards.ts только списывает монеты и помечает карточку купленной.
    // Начисляем содержимое здесь: и tank_cards, и weapon_cards увеличивают cards танка
    // (отдельной валюты карточек оружия в сохранении нет).
    const nextProgress = applyTankCards(result.progress, card.tankId, card.amount);
    this.commitProgress(nextProgress);
    analytics.track('shop_card_bought', {
      kind: card.kind,
      tank: card.tankId,
      ...(card.weaponId ? { weapon: card.weaponId } : {}),
      price: card.price,
    });
    return true;
  }

  refreshShop(): void {
    const progress = this.state.progress;
    const next = refreshShopIfNeeded(progress, this.now(), this.rng);
    if (next === progress) return;
    this.commitProgress(next);
  }

  /**
   * Готовит запрос на бой (с бустерами/навыками/капитаном) и списывает надетые
   * бустеры при старте боя. Возвращает null, если store ещё не готов.
   * tutorial: true — первый обучающий бой (уровень 1, стартовый танк/оружие,
   * бустеры не списываются), флаг tutorial передаётся в GameScene.
   */
  prepareBattleRequest(options: PrepareBattleRequestOptions = {}): BattleStartRequest | null {
    if (this.state.status !== 'ready') {
      return null;
    }
    const current = this.state.progress;
    if (options.tutorial === true) {
      // Снимок для туториала: стартовый танк/оружие и без надетых бустеров,
      // реальный прогресс игрока при этом не меняется.
      const tutorialProgress: GameProgress = {
        ...current,
        currentCampaignLevel: TUTORIAL_LEVEL,
        selectedTankId: TUTORIAL_TANK_ID,
        selectedWeaponId: TUTORIAL_WEAPON_ID,
        meta: { ...current.meta, equippedBoosters: [] },
      };
      return {
        ...buildBattleRequest(tutorialProgress, TUTORIAL_LEVEL),
        activeBoosterIds: [],
        progressSnapshot: tutorialProgress,
        tutorial: true,
      };
    }
    const baseRequest = buildBattleRequest(current);
    // Снимок ДО списания бустеров: из него бой собирает BattleLoadout и HUD активных бустеров.
    const activeBoosterIds = getEquippedBoosterIds(current);
    const request: BattleStartRequest = {
      ...baseRequest,
      activeBoosterIds,
      progressSnapshot: current,
    };
    const consumed = consumeEquippedBoosters(current);
    if (consumed !== current) {
      this.commitProgress(consumed);
    }
    return request;
  }

  /**
   * Отмечает туториальный бой пройденным и сохраняет флаг через commitProgress.
   * Повторный вызов ничего не меняет и не пишет в storage.
   */
  completeTutorial(): void {
    const current = this.state.progress;
    if (current.tutorialCompleted) {
      return;
    }
    this.commitProgress({ ...current, tutorialCompleted: true });
  }

  /** Отмечает промо-ролик первого запуска показанным и сохраняет флаг. */
  markPromoSeen(): void {
    const current = this.state.progress;
    if (current.promoSeen) {
      return;
    }
    this.commitProgress({ ...current, promoSeen: true });
  }

  /** Отмечает предложение добавить игру в избранное показанным и сохраняет флаг. */
  markFavoritePrompted(): void {
    const current = this.state.progress;
    if (current.favoritePrompted) {
      return;
    }
    this.commitProgress({ ...current, favoritePrompted: true });
  }

  async resetProgress(): Promise<void> {
    await this.storage.resetProgress();
    const fresh = this.prepareProgress(createDefaultProgress());
    this.pendingCompletedMissions = [];
    this.setState({
      status: this.state.status,
      settings: this.state.settings,
      progress: fresh,
    });
    try {
      await this.storage.saveProgress(fresh);
    } catch (error) {
      console.error('[MetaStore] saveProgress after reset failed', error);
    }
  }

  private async loadInitialState(): Promise<void> {
    let settings: GameSettings;
    let progress: GameProgress;
    try {
      const loaded = await Promise.all([
        this.storage.loadSettings(),
        this.storage.loadProgress(),
      ]);
      settings = loaded[0];
      progress = loaded[1];
    } catch (error) {
      console.error('[MetaStore] init failed, using default state', error);
      settings = createDefaultSettings();
      progress = createDefaultProgress();
    }

    const refreshed = this.prepareProgress(progress);
    if (refreshed !== progress) {
      this.persistProgress(refreshed);
    }
    this.setState({ status: 'ready', settings, progress: refreshed });
  }

  /** Миссии дня, tanksBought, бесплатные капитаны и витрина магазина. */
  private prepareProgress(progress: GameProgress): GameProgress {
    const now = this.now();
    let next = ensureDailyMissions(progress, now, this.rng);
    next = syncTanksBought(next);
    next = grantFreeCaptains(next);
    next = refreshShopIfNeeded(next, now, this.rng);
    return next;
  }

  private applyProgressResult(result: ProgressActionResult): boolean {
    if (!result.ok) return false;
    if (result.progress !== this.state.progress) {
      this.commitProgress(result.progress);
    }
    return true;
  }

  /**
   * Выдаёт сундук в прогресс: обычно в очередь, при полной очереди — сразу открывает
   * и сам учитывает миссию chest_opened и монеты сундука в lifetimeStats (без commit).
   */
  private grantChestInto(
    progress: GameProgress,
    tier: ChestTier,
    source: ChestSource,
  ): { progress: GameProgress; opened: ChestOpenResult | null } {
    const grant = grantChestOrOpen(progress, tier, source, this.rng);
    if (!grant.opened) return grant;
    const coinsEarned = Math.max(0, grant.progress.coins - progress.coins);
    const missionResult = applyMetaActionToMissions(grant.progress, 'chest_opened');
    this.enqueueCompleted(missionResult.completed);
    const next = addLifetimeCoins(missionResult.progress, coinsEarned);
    return { progress: next, opened: grant.opened };
  }

  /**
   * Общие пост-обработки открытия сундука нового тира: миссия 'chest_opened',
   * lifetimeStats.totalCoinsEarned на разницу монет (без учёта цены покупки), commit.
   */
  private applyChestOpen(
    before: GameProgress,
    after: GameProgress,
    spentCoins: number = 0,
  ): void {
    const coinsEarned = after.coins + spentCoins - before.coins;
    const missionResult = applyMetaActionToMissions(after, 'chest_opened');
    this.enqueueCompleted(missionResult.completed);
    const next = addLifetimeCoins(missionResult.progress, coinsEarned);
    this.commitProgress(next);
  }

  private trackNewChestOpened(result: ChestOpenResult): void {
    analytics.track('chest_opened', {
      tier: result.tier,
      source: result.source,
      upgraded: result.tier !== result.baseTier,
      pity: result.pityTriggered,
    });
  }

  private enqueueCompleted(missions: readonly DailyMissionState[]): void {
    if (missions.length === 0) return;
    this.pendingCompletedMissions.push(...missions.map((mission) => ({ ...mission })));
  }

  private commitProgress(progress: GameProgress): void {
    this.setState({
      status: this.state.status,
      settings: this.state.settings,
      progress,
    });
    this.persistProgress(progress);
  }

  private setState(next: MetaStoreState): void {
    this.state = deepFreeze(next);
    for (const listener of [...this.listeners]) {
      try {
        listener(this.state);
      } catch (error) {
        console.error('[MetaStore] listener failed', error);
      }
    }
  }

  private persistSettings(settings: GameSettings): void {
    try {
      const task = this.storage.saveSettings(settings);
      void Promise.resolve(task).catch((error) => {
        console.error('[MetaStore] saveSettings failed', error);
      });
    } catch (error) {
      console.error('[MetaStore] saveSettings failed', error);
    }
  }

  private persistProgress(progress: GameProgress): void {
    try {
      const task = this.storage.saveProgress(progress);
      void Promise.resolve(task).catch((error) => {
        console.error('[MetaStore] saveProgress failed', error);
      });
    } catch (error) {
      console.error('[MetaStore] saveProgress failed', error);
    }
  }
}
