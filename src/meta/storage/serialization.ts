// Сериализация и нормализация сохранений мета-игры TopTanks.
// Чистые функции без DOM/Phaser/VK Bridge; импорты `.ts` для Node 24 type stripping.

import {
  ACHIEVEMENT_IDS,
  ACHIEVEMENT_TIER_IDS,
  AVATAR_IDS,
  BOOSTER_IDS,
  CAPTAIN_IDS,
  DEFAULT_AVATAR_ID,
  DEFAULT_PLAYER_NAME,
  MISSION_IDS,
  SKILL_IDS,
  TANK_IDS,
  WEAPON_IDS_BY_TANK,
} from '../types.ts';
import {
  createDefaultLifetimeStats,
  createDefaultProgress,
  createDefaultSettings,
} from '../defaults.ts';
import {
  AD_CHEST_DAILY_LIMIT,
  MAX_PENDING_CHESTS,
  PITY_THRESHOLD,
  SKIN_IDS,
} from '../lootConfig.ts';
import type {
  AchievementProgress,
  ChestTier,
  DailyMissionState,
  GameProgress,
  GameSettings,
  LifetimeStats,
  MetaExpansionData,
  ShopCard,
  ShopState,
  SkinId,
  TankId,
  TankProgress,
} from '../types.ts';

/** Версия формата сохранения (пишется в корень JSON). */
export const STORAGE_VERSION = 1;

/** Лимит VK Games Storage на один ключ, байт UTF-8. */
export const STORAGE_LIMIT_BYTES = 4096;

/** Старый ключ настроек из Phaser-версии (для миграции). */
export const LEGACY_SETTINGS_KEY = 'toptanks.settings.v1';

const MAX_PLAYER_LEVEL = 9999;
const MAX_TANK_LEVEL = 20;
const MAX_TANK_STARS = 5;
const MAX_WEAPON_LEVEL = 5;
const MAX_CAMPAIGN_LEVEL = 30;
const MAX_CHEST_WINS_PROGRESS = 4;
const MAX_FREE_CHEST_BATTLES = 3;
const MAX_SHOP_BATTLES = 3;
const MAX_SHOP_CARDS = 3;
const MAX_ID_LENGTH = 64;
const MAX_VALUE = Number.MAX_SAFE_INTEGER;
const RECORD_KEY_PATTERN = /^level_(\d+)$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Компактные коды тиров сундуков для строки pendingChests в сохранении. */
const PENDING_CHEST_CODE_BY_TIER: Readonly<Record<ChestTier, string>> = {
  basic: 'b',
  rare: 'r',
  epic: 'e',
  legendary: 'l',
};
const PENDING_CHEST_TIER_BY_CODE: Readonly<Record<string, ChestTier>> = {
  b: 'basic',
  r: 'rare',
  e: 'epic',
  l: 'legendary',
};
/** Биты маски unlockedSkins для не-default скинов. */
const SKIN_MASK_BIT_BY_ID: Partial<Record<SkinId, number>> = {
  camo: 1,
  neon: 2,
  golden: 4,
};

const MAX_PLAYER_NAME_LENGTH = 24;
const MAX_DAILY_MISSIONS = 3;
const MAX_MISSION_TARGET = 1_000_000;
const MAX_BOOSTER_COUNT = 9999;
const MAX_EQUIPPED_BOOSTERS = 3;
const MAX_SKILL_LEVEL = 5;
const MAX_LEAGUE_INDEX = 5;
const MAX_ACHIEVEMENT_TIER = 3;
const MAX_LOGIN_STREAK_DAY = 7;

const textEncoder = new TextEncoder();

/** Длина строки в байтах UTF-8. */
export function utf8ByteLength(text: string): number {
  return textEncoder.encode(text).length;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function toClampedInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const int = Math.trunc(value);
  return Math.min(max, Math.max(min, int));
}

function toVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function isTankId(value: unknown): value is TankId {
  return typeof value === 'string' && (TANK_IDS as readonly string[]).includes(value);
}

function isWeaponOfTank(tankId: TankId, weaponId: string): boolean {
  return (WEAPON_IDS_BY_TANK[tankId] as readonly string[]).includes(weaponId);
}

/** Приводит настройки к валидному объекту: мусор → дефолты, объёмы клампятся в 0..1. */
export function normalizeSettings(value: unknown): GameSettings {
  const defaults = createDefaultSettings();
  if (!isRecord(value)) return defaults;
  const language =
    value.language === 'ru' || value.language === 'en' ? value.language : defaults.language;
  return {
    musicVolume: toVolume(value.musicVolume, defaults.musicVolume),
    sfxVolume: toVolume(value.sfxVolume, defaults.sfxVolume),
    soundMuted: toBoolean(value.soundMuted, defaults.soundMuted),
    language,
    vibration: toBoolean(value.vibration, defaults.vibration),
    shake: toBoolean(value.shake, defaults.shake),
  };
}

/** Ник игрока: обрезка пробелов, ограничение длины, пустое → дефолт. */
function normalizePlayerName(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_PLAYER_NAME;
  const trimmed = value.trim();
  if (trimmed.length === 0) return DEFAULT_PLAYER_NAME;
  return Array.from(trimmed).slice(0, MAX_PLAYER_NAME_LENGTH).join('');
}

function isAvatarId(value: string): boolean {
  return (AVATAR_IDS as readonly string[]).includes(value);
}

/** Коллекция аватаров: только канонические id в порядке AVATAR_IDS, стартовый всегда открыт. */
function normalizeUnlockedAvatars(value: unknown): string[] {
  const unlocked = new Set<string>([DEFAULT_AVATAR_ID]);
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === 'string' && isAvatarId(item)) {
        unlocked.add(item);
      }
    }
  }
  return AVATAR_IDS.filter((id) => unlocked.has(id));
}

function normalizeSelectedAvatar(value: unknown, unlockedAvatars: readonly string[]): string {
  if (typeof value === 'string' && unlockedAvatars.includes(value)) {
    return value;
  }
  return DEFAULT_AVATAR_ID;
}

function normalizeDailyMissions(value: unknown): DailyMissionState[] {
  const missions: DailyMissionState[] = [];
  if (!Array.isArray(value)) return missions;
  const seen = new Set<string>();
  for (const item of value) {
    if (missions.length >= MAX_DAILY_MISSIONS) break;
    if (!isRecord(item)) continue;
    const id = item.id;
    if (typeof id !== 'string' || !(MISSION_IDS as readonly string[]).includes(id) || seen.has(id)) {
      continue;
    }
    const target = toClampedInt(item.target, 1, 1, MAX_MISSION_TARGET);
    const progress = toClampedInt(item.progress, 0, 0, target);
    missions.push({ id, progress, target, claimed: toBoolean(item.claimed, false) });
    seen.add(id);
  }
  return missions;
}

function normalizeLifetimeStats(value: unknown): LifetimeStats {
  const defaults = createDefaultLifetimeStats();
  const source = isRecord(value) ? value : {};
  return {
    wins: toClampedInt(source.wins, defaults.wins, 0, MAX_VALUE),
    maxWinStreak: toClampedInt(source.maxWinStreak, defaults.maxWinStreak, 0, MAX_VALUE),
    acidKills: toClampedInt(source.acidKills, defaults.acidKills, 0, MAX_VALUE),
    directHits: toClampedInt(source.directHits, defaults.directHits, 0, MAX_VALUE),
    barrelsDestroyed: toClampedInt(
      source.barrelsDestroyed,
      defaults.barrelsDestroyed,
      0,
      MAX_VALUE,
    ),
    cratesCollected: toClampedInt(
      source.cratesCollected,
      defaults.cratesCollected,
      0,
      MAX_VALUE,
    ),
    totalCoinsEarned: toClampedInt(
      source.totalCoinsEarned,
      defaults.totalCoinsEarned,
      0,
      MAX_VALUE,
    ),
    clutchWins: toClampedInt(source.clutchWins, defaults.clutchWins, 0, MAX_VALUE),
    tanksBought: toClampedInt(source.tanksBought, defaults.tanksBought, 0, MAX_VALUE),
    weaponUpgrades: toClampedInt(
      source.weaponUpgrades,
      defaults.weaponUpgrades,
      0,
      MAX_VALUE,
    ),
  };
}

/** Нормализует блок мета-расширений; отсутствующие/битые поля → дефолты. */
function normalizeMetaExpansion(value: unknown): MetaExpansionData {
  const source = isRecord(value) ? value : {};

  const dailyDate =
    typeof source.dailyDate === 'string' && ISO_DATE_PATTERN.test(source.dailyDate)
      ? source.dailyDate
      : '';
  const lastLoginClaimDate =
    typeof source.lastLoginClaimDate === 'string' &&
    ISO_DATE_PATTERN.test(source.lastLoginClaimDate)
      ? source.lastLoginClaimDate
      : '';

  const inventorySource = isRecord(source.boostersInventory) ? source.boostersInventory : {};
  const boostersInventory: Record<string, number> = {};
  for (const boosterId of BOOSTER_IDS) {
    const count = toClampedInt(inventorySource[boosterId], 0, 0, MAX_BOOSTER_COUNT);
    if (count > 0) boostersInventory[boosterId] = count;
  }

  const equippedBoosters: string[] = [];
  if (Array.isArray(source.equippedBoosters)) {
    for (const item of source.equippedBoosters) {
      if (equippedBoosters.length >= MAX_EQUIPPED_BOOSTERS) break;
      if (
        typeof item === 'string' &&
        (BOOSTER_IDS as readonly string[]).includes(item) &&
        !equippedBoosters.includes(item)
      ) {
        equippedBoosters.push(item);
      }
    }
  }

  const skillsSource = isRecord(source.skills) ? source.skills : {};
  const skills: Record<string, number> = {};
  for (const skillId of SKILL_IDS) {
    const level = toClampedInt(skillsSource[skillId], 0, 0, MAX_SKILL_LEVEL);
    if (level > 0) skills[skillId] = level;
  }

  const unlockedCaptainSet = new Set<string>();
  if (Array.isArray(source.unlockedCaptains)) {
    for (const item of source.unlockedCaptains) {
      if (typeof item === 'string' && (CAPTAIN_IDS as readonly string[]).includes(item)) {
        unlockedCaptainSet.add(item);
      }
    }
  }
  const unlockedCaptains = CAPTAIN_IDS.filter((id) => unlockedCaptainSet.has(id));
  const activeCaptainId =
    typeof source.activeCaptainId === 'string' &&
    (unlockedCaptains as readonly string[]).includes(source.activeCaptainId)
      ? source.activeCaptainId
      : null;

  const tiersSource = isRecord(source.achievementTiers) ? source.achievementTiers : {};
  const achievementTiers: Record<string, number> = {};
  for (const achievementId of ACHIEVEMENT_TIER_IDS) {
    const tier = toClampedInt(tiersSource[achievementId], 0, 0, MAX_ACHIEVEMENT_TIER);
    if (tier > 0) achievementTiers[achievementId] = tier;
  }

  return {
    dailyDate,
    dailyMissions: normalizeDailyMissions(source.dailyMissions),
    dailyRerollUsed: toBoolean(source.dailyRerollUsed, false),
    dailyBonusChestClaimed: toBoolean(source.dailyBonusChestClaimed, false),
    loginStreakDay: toClampedInt(source.loginStreakDay, 1, 1, MAX_LOGIN_STREAK_DAY),
    lastLoginClaimDate,
    boostersInventory,
    equippedBoosters,
    skills,
    unlockedCaptains,
    activeCaptainId,
    trophies: toClampedInt(source.trophies, 0, 0, MAX_VALUE),
    leagueIndex: toClampedInt(source.leagueIndex, 0, 0, MAX_LEAGUE_INDEX),
    lifetimeStats: normalizeLifetimeStats(source.lifetimeStats),
    achievementTiers,
  };
}

function normalizeTanks(rawTanks: unknown, defaultTanks: Record<string, TankProgress>): Record<string, TankProgress> {
  const source = isRecord(rawTanks) ? rawTanks : {};
  const tanks: Record<string, TankProgress> = {};
  for (const tankId of TANK_IDS) {
    const fallback = defaultTanks[tankId];
    const rawTankValue = source[tankId];
    const rawTank = isRecord(rawTankValue) ? rawTankValue : {};
    const rawWeaponLevelsValue = rawTank.weaponLevels;
    const rawWeaponLevels = isRecord(rawWeaponLevelsValue) ? rawWeaponLevelsValue : {};
    const weaponLevels: Record<string, number> = {};
    for (const weaponId of WEAPON_IDS_BY_TANK[tankId]) {
      weaponLevels[weaponId] = toClampedInt(
        rawWeaponLevels[weaponId],
        fallback.weaponLevels[weaponId] ?? 0,
        0,
        MAX_WEAPON_LEVEL,
      );
    }
    tanks[tankId] = {
      id: tankId,
      // Стартовый танк всегда открыт, иначе сохранение может заблокировать игру.
      unlocked: tankId === 'avanguard' ? true : toBoolean(rawTank.unlocked, fallback.unlocked),
      level: toClampedInt(rawTank.level, fallback.level, 1, MAX_TANK_LEVEL),
      stars: toClampedInt(rawTank.stars, fallback.stars, 1, MAX_TANK_STARS),
      cards: toClampedInt(rawTank.cards, fallback.cards, 0, MAX_VALUE),
      weaponLevels,
    };
  }
  return tanks;
}

function normalizeAchievements(
  rawAchievements: unknown,
  defaultAchievements: Record<string, AchievementProgress>,
): Record<string, AchievementProgress> {
  const source = isRecord(rawAchievements) ? rawAchievements : {};
  const achievements: Record<string, AchievementProgress> = {};
  for (const achievementId of ACHIEVEMENT_IDS) {
    const fallback = defaultAchievements[achievementId];
    const rawEntryValue = source[achievementId];
    const entry = isRecord(rawEntryValue) ? rawEntryValue : {};
    achievements[achievementId] = {
      progress: toClampedInt(entry.progress, fallback.progress, 0, MAX_VALUE),
      claimed: toBoolean(entry.claimed, fallback.claimed),
    };
  }
  return achievements;
}

function normalizeClaimedLevels(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const result: number[] = [];
  const seen = new Set<number>();
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isFinite(item)) continue;
    const level = Math.trunc(item);
    if (level < 1 || level > MAX_PLAYER_LEVEL || seen.has(level)) continue;
    seen.add(level);
    result.push(level);
  }
  return result;
}

function normalizeRecords(value: unknown): Record<string, number> {
  const records: Record<string, number> = {};
  if (!isRecord(value)) return records;
  for (const key of Object.keys(value)) {
    const match = RECORD_KEY_PATTERN.exec(key);
    if (!match) continue;
    const level = Number(match[1]);
    if (!Number.isInteger(level) || level < 1 || level > MAX_CAMPAIGN_LEVEL) continue;
    if (key !== `level_${level}`) continue;
    const rawValue = value[key];
    if (typeof rawValue !== 'number' || !Number.isFinite(rawValue) || rawValue < 0) continue;
    records[key] = Math.min(MAX_VALUE, Math.floor(rawValue));
  }
  return records;
}

function normalizeShopCard(value: unknown): ShopCard | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string') return null;
  const id = value.id.trim();
  if (id.length === 0 || id.length > MAX_ID_LENGTH) return null;
  if (value.kind !== 'tank_cards' && value.kind !== 'weapon_cards') return null;
  if (!isTankId(value.tankId)) return null;
  const kind = value.kind;
  const tankId = value.tankId;
  const amount = toClampedInt(value.amount, 1, 1, MAX_VALUE);
  const price = toClampedInt(value.price, 0, 0, MAX_VALUE);
  const purchased = toBoolean(value.purchased, false);
  if (kind === 'weapon_cards') {
    if (typeof value.weaponId !== 'string' || !isWeaponOfTank(tankId, value.weaponId)) {
      return null;
    }
    return { id, kind, tankId, weaponId: value.weaponId, amount, price, purchased };
  }
  return { id, kind, tankId, amount, price, purchased };
}

function normalizeShop(value: unknown, fallback: ShopState): ShopState {
  const raw = isRecord(value) ? value : {};
  const cards: ShopCard[] = [];
  if (Array.isArray(raw.cards)) {
    const seenIds = new Set<string>();
    for (const item of raw.cards) {
      if (cards.length >= MAX_SHOP_CARDS) break;
      const card = normalizeShopCard(item);
      if (!card || seenIds.has(card.id)) continue;
      seenIds.add(card.id);
      cards.push(card);
    }
  }
  return {
    refreshAt: toClampedInt(raw.refreshAt, fallback.refreshAt, 0, MAX_VALUE),
    battlesSinceRefresh: toClampedInt(
      raw.battlesSinceRefresh,
      fallback.battlesSinceRefresh,
      0,
      MAX_SHOP_BATTLES,
    ),
    cards,
  };
}

function normalizeAdChestDate(value: unknown): string {
  return typeof value === 'string' && ISO_DATE_PATTERN.test(value) ? value : '';
}

/** pendingChests: принимает массив полных тиров или компактную строку кодов ('b','r','e','l'). */
function normalizePendingChests(value: unknown): ChestTier[] {
  const result: ChestTier[] = [];
  const pushTier = (tier: ChestTier) => {
    if (result.length < MAX_PENDING_CHESTS) result.push(tier);
  };
  if (typeof value === 'string') {
    for (const code of value) {
      if (result.length >= MAX_PENDING_CHESTS) break;
      const tier = PENDING_CHEST_TIER_BY_CODE[code];
      if (tier) pushTier(tier);
    }
    return result;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      if (result.length >= MAX_PENDING_CHESTS) break;
      if (typeof item === 'string' && Object.hasOwn(PENDING_CHEST_CODE_BY_TIER, item)) {
        pushTier(item as ChestTier);
      }
    }
  }
  return result;
}

/**
 * unlockedSkins: tankId -> массив SkinId или битовая маска (1=camo, 2=neon, 4=golden).
 * Всегда возвращает канонические списки для всех TANK_IDS с 'default';
 * танку на 5★ гарантирован скин 'golden'.
 */
function normalizeUnlockedSkins(
  value: unknown,
  tanks: Record<string, TankProgress>,
): Record<string, SkinId[]> {
  const source = isRecord(value) ? value : {};
  const result: Record<string, SkinId[]> = {};
  for (const tankId of TANK_IDS) {
    const unlocked = new Set<SkinId>(['default']);
    const raw = source[tankId];
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (typeof item === 'string' && (SKIN_IDS as readonly string[]).includes(item)) {
          unlocked.add(item as SkinId);
        }
      }
    } else if (typeof raw === 'number' && Number.isFinite(raw)) {
      const mask = Math.max(0, Math.trunc(raw));
      if (mask & 1) unlocked.add('camo');
      if (mask & 2) unlocked.add('neon');
      if (mask & 4) unlocked.add('golden');
    }
    const stars = tanks[tankId]?.stars ?? 1;
    if (stars >= MAX_TANK_STARS) unlocked.add('golden');
    result[tankId] = SKIN_IDS.filter((skinId) => unlocked.has(skinId));
  }
  return result;
}

/** selectedSkins: tankId -> SkinId или числовой индекс в SKIN_IDS, только из открытых. */
function normalizeSelectedSkins(
  value: unknown,
  unlockedSkins: Record<string, SkinId[]>,
): Record<string, SkinId> {
  const source = isRecord(value) ? value : {};
  const result: Record<string, SkinId> = {};
  for (const tankId of TANK_IDS) {
    const unlocked = unlockedSkins[tankId] ?? ['default'];
    let selected: SkinId = 'default';
    const raw = source[tankId];
    if (typeof raw === 'string' && (SKIN_IDS as readonly string[]).includes(raw)) {
      if (unlocked.includes(raw as SkinId)) selected = raw as SkinId;
    } else if (typeof raw === 'number' && Number.isFinite(raw)) {
      const index = Math.trunc(raw);
      if (index >= 0 && index < SKIN_IDS.length) {
        const candidate = SKIN_IDS[index];
        if (candidate && unlocked.includes(candidate)) selected = candidate;
      }
    }
    result[tankId] = selected;
  }
  return result;
}

function normalizeSelectedTank(
  value: unknown,
  tanks: Record<string, TankProgress>,
  fallbackId: string,
): string {
  const candidate = isTankId(value) ? value : fallbackId;
  const candidateTank = tanks[candidate];
  if (candidateTank && candidateTank.unlocked) return candidate;
  const fallbackTank = tanks[fallbackId];
  if (fallbackTank && fallbackTank.unlocked) return fallbackId;
  const firstUnlocked = TANK_IDS.find((id) => tanks[id]?.unlocked);
  return firstUnlocked ?? fallbackId;
}

function normalizeSelectedWeapon(value: unknown, tankId: string, fallbackId: string): string {
  const tankWeapons = WEAPON_IDS_BY_TANK[tankId as TankId] ?? WEAPON_IDS_BY_TANK.avanguard;
  if (typeof value === 'string' && (tankWeapons as readonly string[]).includes(value)) {
    return value;
  }
  if ((tankWeapons as readonly string[]).includes(fallbackId)) return fallbackId;
  return tankWeapons[0];
}

/**
 * Приводит прогресс к валидной структуре: мусор → дефолты, частично валидные поля
 * сохраняются, диапазоны и канонические id проверяются.
 */
export function normalizeProgress(value: unknown): GameProgress {
  const defaults = createDefaultProgress();
  if (!isRecord(value)) return defaults;

  const tanks = normalizeTanks(value.tanks, defaults.tanks);
  const achievements = normalizeAchievements(value.achievements, defaults.achievements);
  const records = normalizeRecords(value.records);
  const shop = normalizeShop(value.shop, defaults.shop);
  const selectedTankId = normalizeSelectedTank(value.selectedTankId, tanks, defaults.selectedTankId);
  const selectedWeaponId = normalizeSelectedWeapon(
    value.selectedWeaponId,
    selectedTankId,
    defaults.selectedWeaponId,
  );
  const winStreak = toClampedInt(value.winStreak, defaults.winStreak, 0, MAX_VALUE);
  const bestWinStreak = Math.max(
    winStreak,
    toClampedInt(value.bestWinStreak, defaults.bestWinStreak, 0, MAX_VALUE),
  );
  const maxCompletedLevel = toClampedInt(
    value.maxCompletedLevel,
    defaults.maxCompletedLevel,
    0,
    MAX_CAMPAIGN_LEVEL,
  );
  const currentCampaignLevel = toClampedInt(
    value.currentCampaignLevel,
    defaults.currentCampaignLevel,
    1,
    MAX_CAMPAIGN_LEVEL,
  );
  const unlockedAvatars = normalizeUnlockedAvatars(value.unlockedAvatars);
  const selectedAvatarId = normalizeSelectedAvatar(value.selectedAvatarId, unlockedAvatars);
  const pendingChests = normalizePendingChests(value.pendingChests);
  const unlockedSkins = normalizeUnlockedSkins(value.unlockedSkins, tanks);
  const selectedSkins = normalizeSelectedSkins(value.selectedSkins, unlockedSkins);
  const adChestDate = normalizeAdChestDate(value.adChestDate);
  // Старые сохранения без поля туториала считаются уже игравшими (туториал не навязываем).
  const tutorialCompleted = toBoolean(value.tutorialCompleted, true);
  // Старые сохранения без promoSeen считаются уже видевшими промо (не показываем после обновления).
  const promoSeen = toBoolean(value.promoSeen, true);
  // Старые сохранения без favoritePrompted предложение в избранное ещё не видели.
  const favoritePrompted = toBoolean(value.favoritePrompted, false);

  return {
    playerName: normalizePlayerName(value.playerName),
    selectedAvatarId,
    unlockedAvatars,
    playerLevel: toClampedInt(value.playerLevel, defaults.playerLevel, 1, MAX_PLAYER_LEVEL),
    playerXp: toClampedInt(value.playerXp, defaults.playerXp, 0, MAX_VALUE),
    claimedProgressLevels: normalizeClaimedLevels(value.claimedProgressLevels),
    coins: toClampedInt(value.coins, defaults.coins, 0, MAX_VALUE),
    parts: toClampedInt(value.parts, defaults.parts, 0, MAX_VALUE),
    gems: toClampedInt(value.gems, defaults.gems, 0, MAX_VALUE),
    currentCampaignLevel,
    maxCompletedLevel,
    winStreak,
    bestWinStreak,
    chestWinsProgress: toClampedInt(
      value.chestWinsProgress,
      defaults.chestWinsProgress,
      0,
      MAX_CHEST_WINS_PROGRESS,
    ),
    lastFreeChestAt: toClampedInt(value.lastFreeChestAt, defaults.lastFreeChestAt, 0, MAX_VALUE),
    freeChestBattles: toClampedInt(
      value.freeChestBattles,
      defaults.freeChestBattles,
      0,
      MAX_FREE_CHEST_BATTLES,
    ),
    tutorialCompleted,
    promoSeen,
    favoritePrompted,
    selectedTankId,
    selectedWeaponId,
    tanks,
    achievements,
    records,
    shop,
    pendingChests,
    adChestsClaimedToday: toClampedInt(
      value.adChestsClaimedToday,
      defaults.adChestsClaimedToday,
      0,
      AD_CHEST_DAILY_LIMIT,
    ),
    adChestDate,
    pityCounter: toClampedInt(value.pityCounter, defaults.pityCounter, 0, PITY_THRESHOLD),
    unlockedSkins,
    selectedSkins,
    meta: normalizeMetaExpansion(value.meta),
  };
}

function parseJson(raw: string | null | undefined): unknown {
  if (typeof raw !== 'string' || raw.trim() === '') return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** Разбирает сохранённые настройки: пусто/битый JSON/не объект → дефолты. */
export function parseSettings(raw: string | null | undefined): GameSettings {
  const parsed = parseJson(raw);
  if (parsed === undefined) return createDefaultSettings();
  return normalizeSettings(parsed);
}

/** Разбирает сохранённый прогресс: пусто/битый JSON/не объект → дефолты. */
export function parseProgress(raw: string | null | undefined): GameProgress {
  const parsed = parseJson(raw);
  if (parsed === undefined) return createDefaultProgress();
  return normalizeProgress(parsed);
}

function encodePendingChests(tiers: readonly ChestTier[]): string {
  let encoded = '';
  for (const tier of tiers) {
    if (encoded.length >= MAX_PENDING_CHESTS) break;
    encoded += PENDING_CHEST_CODE_BY_TIER[tier] ?? '';
  }
  return encoded;
}

function encodeUnlockedSkins(skins: Record<string, SkinId[]>): Record<string, number> | null {
  const result: Record<string, number> = {};
  for (const tankId of TANK_IDS) {
    const list = skins[tankId] ?? [];
    let mask = 0;
    for (const skinId of list) {
      mask |= SKIN_MASK_BIT_BY_ID[skinId] ?? 0;
    }
    if (mask > 0) result[tankId] = mask;
  }
  return Object.keys(result).length > 0 ? result : null;
}

function encodeSelectedSkins(skins: Record<string, SkinId>): Record<string, number> | null {
  const result: Record<string, number> = {};
  for (const tankId of TANK_IDS) {
    const skinId = skins[tankId] ?? 'default';
    if (skinId === 'default') continue;
    const index = SKIN_IDS.indexOf(skinId);
    if (index > 0) result[tankId] = index;
  }
  return Object.keys(result).length > 0 ? result : null;
}

/**
 * Компактное представление нормализованного прогресса для JSON-обёртки:
 * pendingChests — строка кодов, скины — битмаски/индексы, legacy-поля бесплатного сундука
 * и значения по умолчанию не пишутся (лимит VK Storage 4096 байт).
 */
export function encodeProgressForStorage(progress: GameProgress): Record<string, unknown> {
  const encoded: Record<string, unknown> = { ...progress };
  delete encoded.lastFreeChestAt;
  delete encoded.freeChestBattles;
  encoded.pendingChests = encodePendingChests(progress.pendingChests);
  const unlockedSkins = encodeUnlockedSkins(progress.unlockedSkins);
  if (unlockedSkins) {
    encoded.unlockedSkins = unlockedSkins;
  } else {
    delete encoded.unlockedSkins;
  }
  const selectedSkins = encodeSelectedSkins(progress.selectedSkins);
  if (selectedSkins) {
    encoded.selectedSkins = selectedSkins;
  } else {
    delete encoded.selectedSkins;
  }
  if (progress.adChestsClaimedToday === 0) delete encoded.adChestsClaimedToday;
  if (progress.adChestDate === '') delete encoded.adChestDate;
  if (progress.pityCounter === 0) delete encoded.pityCounter;
  // Флаг избранного не пишем, пока он false, чтобы не раздувать дефолтный сейв.
  if (progress.favoritePrompted === false) delete encoded.favoritePrompted;
  return encoded;
}

function withEnvelope(data: Record<string, unknown>, updatedAt: number): string {
  const safeUpdatedAt =
    typeof updatedAt === 'number' && Number.isFinite(updatedAt)
      ? Math.max(0, Math.trunc(updatedAt))
      : 0;
  return JSON.stringify({
    ...data,
    version: STORAGE_VERSION,
    updatedAt: safeUpdatedAt,
  });
}

/** Компактный JSON настроек с version/updatedAt в корне. */
export function serializeSettings(settings: GameSettings, updatedAt: number): string {
  return withEnvelope({ ...normalizeSettings(settings) }, updatedAt);
}

/** Компактный JSON прогресса с version/updatedAt в корне. */
export function serializeProgress(progress: GameProgress, updatedAt: number): string {
  const normalized = normalizeProgress(progress);
  return withEnvelope(encodeProgressForStorage(normalized), updatedAt);
}

/**
 * Миграция старых настроек `toptanks.settings.v1` ({music, sound, shake} boolean).
 * Возвращает null, если строки нет, она битая или не содержит ни одного boolean-поля.
 */
export function parseLegacySettings(raw: string | null | undefined): GameSettings | null {
  const parsed = parseJson(raw);
  if (!isRecord(parsed)) return null;
  const hasMusic = typeof parsed.music === 'boolean';
  const hasSound = typeof parsed.sound === 'boolean';
  const hasShake = typeof parsed.shake === 'boolean';
  if (!hasMusic && !hasSound && !hasShake) return null;
  const defaults = createDefaultSettings();
  return {
    musicVolume: hasMusic ? (parsed.music ? defaults.musicVolume : 0) : defaults.musicVolume,
    sfxVolume: hasSound ? (parsed.sound ? defaults.sfxVolume : 0) : defaults.sfxVolume,
    soundMuted: false,
    language: defaults.language,
    vibration: defaults.vibration,
    shake: hasShake ? (parsed.shake as boolean) : defaults.shake,
  };
}
