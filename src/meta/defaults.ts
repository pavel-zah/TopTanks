// Дефолтные значения мета-игры (настройки и новый прогресс игрока).

import {
  ACHIEVEMENT_IDS,
  DEFAULT_AVATAR_ID,
  DEFAULT_PLAYER_NAME,
  TANK_IDS,
  WEAPON_IDS_BY_TANK,
} from './types.ts';
import type {
  AchievementProgress,
  GameProgress,
  GameSettings,
  LifetimeStats,
  MetaExpansionData,
  TankId,
  TankProgress,
} from './types.ts';
import { getDefaultSelectedSkins, getDefaultUnlockedSkins } from './lootConfig.ts';

export const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.7,
  sfxVolume: 0.8,
  soundMuted: false,
  language: 'ru',
  vibration: true,
  shake: true,
};

/** Создаёт новый объект дефолтных настроек (без общей ссылки). */
export function createDefaultSettings(): GameSettings {
  return { ...DEFAULT_SETTINGS };
}

/** Нулевая накопленная статистика для многоуровневых ачивок. */
export function createDefaultLifetimeStats(): LifetimeStats {
  return {
    wins: 0,
    maxWinStreak: 0,
    acidKills: 0,
    directHits: 0,
    barrelsDestroyed: 0,
    cratesCollected: 0,
    totalCoinsEarned: 0,
    clutchWins: 0,
    tanksBought: 0,
    weaponUpgrades: 0,
  };
}

/** Новый блок мета-расширений (миссии, календарь, прокачка, лиги, ачивки). */
export function createDefaultMetaExpansion(): MetaExpansionData {
  return {
    dailyDate: '',
    dailyMissions: [],
    dailyRerollUsed: false,
    dailyBonusChestClaimed: false,
    loginStreakDay: 1,
    lastLoginClaimDate: '',
    boostersInventory: {},
    equippedBoosters: [],
    skills: {},
    unlockedCaptains: [],
    activeCaptainId: null,
    trophies: 0,
    leagueIndex: 0,
    lifetimeStats: createDefaultLifetimeStats(),
    achievementTiers: {},
  };
}

/** Создаёт прогресс нового игрока: открыт только Авангард, все пушки базовые. */
export function createDefaultProgress(): GameProgress {
  const tanks: Record<string, TankProgress> = {};
  for (const tankId of TANK_IDS) {
    const weaponLevels: Record<string, number> = {};
    for (const weaponId of WEAPON_IDS_BY_TANK[tankId as TankId]) {
      weaponLevels[weaponId] = 0;
    }
    tanks[tankId] = {
      id: tankId,
      unlocked: tankId === 'avanguard',
      level: 1,
      stars: 1,
      cards: 0,
      weaponLevels,
    };
  }

  const achievements: Record<string, AchievementProgress> = {};
  for (const achievementId of ACHIEVEMENT_IDS) {
    achievements[achievementId] = { progress: 0, claimed: false };
  }

  return {
    playerName: DEFAULT_PLAYER_NAME,
    selectedAvatarId: DEFAULT_AVATAR_ID,
    unlockedAvatars: [DEFAULT_AVATAR_ID],
    playerLevel: 1,
    playerXp: 0,
    claimedProgressLevels: [],
    coins: 0,
    parts: 0,
    gems: 0,
    currentCampaignLevel: 1,
    maxCompletedLevel: 0,
    winStreak: 0,
    bestWinStreak: 0,
    chestWinsProgress: 0,
    lastFreeChestAt: 0,
    freeChestBattles: 0,
    // Новый игрок при первом запуске попадает в туториальный бой (Спринт 4).
    tutorialCompleted: false,
    // Промо-ролик показывается один раз перед первым боем.
    promoSeen: false,
    // Предложение добавить игру в избранное пока не показывалось.
    favoritePrompted: false,
    selectedTankId: 'avanguard',
    selectedWeaponId: 'bazooka',
    tanks,
    achievements,
    records: {},
    shop: {
      refreshAt: 0,
      battlesSinceRefresh: 0,
      cards: [],
    },
    pendingChests: [],
    adChestsClaimedToday: 0,
    adChestDate: '',
    pityCounter: 0,
    unlockedSkins: getDefaultUnlockedSkins(),
    selectedSkins: getDefaultSelectedSkins(),
    meta: createDefaultMetaExpansion(),
  };
}
