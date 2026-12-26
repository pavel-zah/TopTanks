// Общие типы мета-игры TopTanks (главное меню, прогресс, сохранения, бой).
// Только описания данных и константы id — без Phaser/DOM/VK Bridge.

import type { PvpMatchConfig } from '../game/pvpConfig.ts';

export type Language = 'ru' | 'en';
export type Currency = 'coins' | 'parts' | 'gems';
export type ChestKind = 'battle' | 'map' | 'free' | 'heroic' | 'epic';
/** Тир нового сундука (Спринт L1): basic → rare → epic → legendary. */
export type ChestTier = 'basic' | 'rare' | 'epic' | 'legendary';
/** Источник получения/открытия сундука (для аналитики и UI). */
export type ChestSource =
  | 'battle'
  | 'map'
  | 'missions'
  | 'progress'
  | 'calendar'
  | 'league'
  | 'shop'
  | 'ad'
  | 'tutorial'
  | 'pending';
/** Редкость юнита/карточек/скинов. */
export type UnitRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type SkinId = 'default' | 'camo' | 'neon' | 'golden';
export type SkinRarity = UnitRarity;
export type BattleOutcome = 'win' | 'lose';

/** Канонические id танков (используются в сохранении, конфигах и UI). */
export const TANK_IDS = ['avanguard', 'cryo', 'inferno', 'titan', 'groza'] as const;
export type TankId = (typeof TANK_IDS)[number];

/** Канонические id достижений (legacy-набор S10; заменяется в S3 на 3-ступенчатую систему). */
export const ACHIEVEMENT_IDS = ['sniper', 'acid_bath', 'demolitionist', 'collector'] as const;
export type AchievementId = (typeof ACHIEVEMENT_IDS)[number];

/** Канонические id 10 многоуровневых ачивок (3 ступени: Бронза / Серебро / Золото). */
export const ACHIEVEMENT_TIER_IDS = [
  'first_blood',
  'invincible',
  'acid_bath',
  'sniper',
  'demolitionist',
  'crate_hunter',
  'collector',
  'weapon_baron',
  'magnate',
  'last_stand',
] as const;
export type AchievementTierId = (typeof ACHIEVEMENT_TIER_IDS)[number];

/** Канонические id аватаров игрока (коллекционные, выпадают из сундуков). */
export const AVATAR_IDS = [
  'recruit',
  'gunner',
  'sapper',
  'scout',
  'medic',
  'tanker',
  'pilot',
  'ranger',
  'veteran',
  'ace',
] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];

/** Дефолтные ник и аватар нового игрока. */
export const DEFAULT_PLAYER_NAME = 'Командир';
export const DEFAULT_AVATAR_ID: AvatarId = 'recruit';

/** Канонические id 5 расходных бустеров перед боем. */
export const BOOSTER_IDS = [
  'armor_plate',
  'double_tank',
  'laser_ballistics',
  'super_charge',
  'repair_kit',
] as const;
export type BoosterId = (typeof BOOSTER_IDS)[number];

/** Канонические id 6 глобальных навыков (уровни 0..5). */
export const SKILL_IDS = ['engineer', 'mechanic', 'scout', 'marauder', 'pyro', 'lucky'] as const;
export type SkillId = (typeof SKILL_IDS)[number];

/** Канонические id 4 командиров. */
export const CAPTAIN_IDS = ['sergeant', 'storm', 'cryo', 'titan'] as const;
export type CaptainId = (typeof CAPTAIN_IDS)[number];

/**
 * Канонические id 18 ежедневных миссий (пул и тексты — в missionsConfig.ts).
 * Порядок и короткие id участвуют в бюджете сохранения 4096 байт.
 */
export const MISSION_IDS = [
  'play2',
  'shots8',
  'crates2',
  'fuel300',
  'upgrade1',
  'weapons2',
  'win2',
  'dmg800',
  'barrels3',
  'hitstreak4',
  'win_hp50',
  'grenade3',
  'ringout1',
  'winstreak2',
  'sudden_win',
  'oneshot180',
  'win_shots5',
  'chests2',
] as const;
export type MissionId = (typeof MISSION_IDS)[number];

/**
 * Шесть пушек каждого танка: первые 4 открыты сразу, 5-я — за 2★, 6-я — за 3★.
 * Порядок фиксирован контрактом из docs/MAIN_MENU_SPRINTS.md §4.2.
 */
export const WEAPON_IDS_BY_TANK: Readonly<Record<TankId, readonly [string, string, string, string, string, string]>> = {
  avanguard: ['bazooka', 'grenade', 'airstrike', 'shotgun', 'mortar', 'laser'],
  cryo: ['bazooka', 'grenade', 'ice_shell', 'shotgun', 'frost_mine', 'blizzard'],
  inferno: ['bazooka', 'grenade', 'napalm', 'shotgun', 'firestorm', 'meteor'],
  titan: ['bazooka', 'grenade', 'shotgun', 'bunker_buster', 'heavy_mine', 'earthquake'],
  groza: ['bazooka', 'grenade', 'shotgun', 'rocket_salvo', 'homing_rocket', 'barrage'],
};

export interface GameSettings {
  /** Громкость музыки 0..1 (0 = выключено). */
  musicVolume: number;
  /** Громкость эффектов 0..1 (0 = выключено). */
  sfxVolume: number;
  /** Пользовательский mute всего звука (музыка и эффекты). */
  soundMuted: boolean;
  language: Language;
  vibration: boolean;
  /** Тряска камеры в бою. */
  shake: boolean;
}

export interface TankProgress {
  id: string;
  unlocked: boolean;
  /** Уровень апгрейда статов 1..20. */
  level: number;
  /** Звёзды эволюции 1..5. */
  stars: number;
  /** Накопленные карточки для следующей звезды. */
  cards: number;
  /** weaponId -> уровень оружия 0..5 (0 = базовый, 5 ромбиков). */
  weaponLevels: Record<string, number>;
}

export interface AchievementProgress {
  progress: number;
  claimed: boolean;
}

/** Активная ежедневная миссия игрока. */
export interface DailyMissionState {
  id: string;
  progress: number;
  target: number;
  claimed: boolean;
}

/** Накопленная статистика за всё время для многоуровневых ачивок. */
export interface LifetimeStats {
  wins: number;
  maxWinStreak: number;
  acidKills: number;
  directHits: number;
  barrelsDestroyed: number;
  cratesCollected: number;
  totalCoinsEarned: number;
  clutchWins: number;
  tanksBought: number;
  weaponUpgrades: number;
}

/** Единый блок мета-расширений внутри PlayerSaveData (миссии, календарь, прокачка, лиги, ачивки). */
export interface MetaExpansionData {
  // Ежедневные миссии
  dailyDate: string; // 'YYYY-MM-DD'
  dailyMissions: DailyMissionState[];
  dailyRerollUsed: boolean;
  dailyBonusChestClaimed: boolean;

  // Календарь
  loginStreakDay: number; // 1..7
  lastLoginClaimDate: string;

  // Бустеры и навыки
  boostersInventory: Record<string, number>; // boosterId -> count
  equippedBoosters: string[]; // до 3 активных на следующий бой
  skills: Record<string, number>; // skillId -> 0..5
  unlockedCaptains: string[];
  activeCaptainId: string | null;

  // Лиги и статистика для многоуровневых ачивок
  trophies: number;
  leagueIndex: number; // 0..5
  lifetimeStats: LifetimeStats;
  achievementTiers: Record<string, number>; // achId -> 0..3 (сколько ступеней забрано)
}

export interface ShopCard {
  id: string;
  kind: 'tank_cards' | 'weapon_cards';
  tankId: string;
  weaponId?: string;
  amount: number;
  /** Цена в монетах. */
  price: number;
  purchased: boolean;
}

export interface ShopState {
  /** timestamp следующего обновления витрины. */
  refreshAt: number;
  /** Боёв с последнего обновления витрины 0..3. */
  battlesSinceRefresh: number;
  /** Ровно 3 карточки после первого refreshShop. */
  cards: ShopCard[];
}

export interface PlayerSaveData {
  /** Отображаемый ник игрока (по умолчанию «Командир»). */
  playerName: string;
  /** Выбранный аватар из unlockedAvatars. */
  selectedAvatarId: string;
  /** Коллекция открытых аватаров (выпадают из сундуков). */
  unlockedAvatars: string[];
  playerLevel: number;
  playerXp: number;
  claimedProgressLevels: number[];
  coins: number;
  parts: number;
  gems: number;
  /** 1..CAMPAIGN.totalLevels — следующий бой кампании. */
  currentCampaignLevel: number;
  /** 0..CAMPAIGN.totalLevels — максимальный пройденный уровень. */
  maxCompletedLevel: number;
  winStreak: number;
  bestWinStreak: number;
  /** 0..4 — прогресс сундука на карте за 4 победы. */
  chestWinsProgress: number;
  /** timestamp последнего открытия бесплатного сундука (0 = ещё не открывался). */
  lastFreeChestAt: number;
  /** 0..3 — боёв до бесплатного сундука. */
  freeChestBattles: number;
  /** Пройден ли первый туториальный бой (Спринт 4): false — новый игрок, сразу в бой. */
  tutorialCompleted: boolean;
  /** Промо-ролик при первом запуске уже показан (не показываем повторно). */
  promoSeen: boolean;
  /** Предложение добавить игру в избранное уже показано (не предлагаем повторно). */
  favoritePrompted: boolean;
  selectedTankId: string;
  selectedWeaponId: string;
  tanks: Record<string, TankProgress>;
  achievements: Record<string, AchievementProgress>;
  /** Ключ level_N -> лучший результат (урон за бой). */
  records: Record<string, number>;
  shop: ShopState;
  /** Очередь ожидающих сундуков новых тиров (Спринт L1). */
  pendingChests: ChestTier[];
  /** Сколько рекламных сундуков уже открыто сегодня (0..AD_CHEST_DAILY_LIMIT). */
  adChestsClaimedToday: number;
  /** Локальная дата последнего рекламного сундука 'YYYY-MM-DD' или ''. */
  adChestDate: string;
  /** Счётчик пити Starr-Drop 0..PITY_THRESHOLD. */
  pityCounter: number;
  /** tankId -> канонический список открытых скинов (всегда с 'default'). */
  unlockedSkins: Record<string, SkinId[]>;
  /** tankId -> выбранный скин (всегда открытый, по умолчанию 'default'). */
  selectedSkins: Record<string, SkinId>;
  /** Мета-расширение (миссии, календарь, бустеры, навыки, капитаны, лиги, ачивки). */
  meta: MetaExpansionData;
}

export type GameProgress = PlayerSaveData;

/** Карточка награды из сундука (для анимации раскрытия). */
export type LootCard =
  | { kind: 'coins'; amount: number; convertedFromOverflow?: boolean }
  | {
      kind: 'tank_cards';
      tankId: string;
      amount: number;
      rarity?: UnitRarity;
      convertedFromOverflow?: boolean;
    }
  | { kind: 'weapon_cards'; tankId: string; weaponId: string; amount: number }
  | { kind: 'parts'; amount: number }
  | { kind: 'avatar'; avatarId: string }
  | { kind: 'skin'; tankId: string; skinId: SkinId; rarity?: SkinRarity; duplicate?: boolean }
  | { kind: 'unlock_unit'; tankId: string; rarity?: UnitRarity };

export interface ChestOpenResult {
  /** Итоговый тир после Starr-Drop и гаранта пити. */
  tier: ChestTier;
  /** Исходный тир, с которым открывали сундук. */
  baseTier: ChestTier;
  source: ChestSource;
  loot: LootCard[];
  /** Для каждого из 3 тапов: новый тир при апгрейде на этом тапе, иначе null. */
  starrSteps: (ChestTier | null)[];
  pityTriggered: boolean;
}

export interface BattleResultStats {
  outcome: BattleOutcome;
  /** 1-based уровень кампании. */
  level: number;
  /** Выбранное оружие (мета id). */
  weaponId: string;
  damageDealt: number;
  damageTaken: number;
  turns: number;
  durationSec: number;
  /** Максимум попаданий игрока подряд. */
  maxPlayerHitStreak: number;
  /** Сбросов врага в кислоту за бой. */
  acidDrops: number;
  /** Взрывов бочек, задевших врага. */
  barrelBlastsNearEnemy: number;
  /** Выстрелов игрока за бой. */
  shotsFired: number;
  /** Прямых попаданий игрока за бой. */
  directHits: number;
  /** Подобранных ящиков с парашюта. */
  cratesCollected: number;
  /** Взорванных бочек (любых). */
  barrelsDestroyed: number;
  /** Потраченного топлива (единицы запаса хода). */
  fuelSpent: number;
  /** Сколько разных видов оружия игрок использовал за бой. */
  distinctWeaponsUsed: number;
  /** Уронов гранатой/рикошетом (для миссии B12). */
  grenadeRicochetHits: number;
  /** Максимальный урон одним выстрелом. */
  maxSingleShotDamage: number;
  /** Процент HP игрока в конце боя (0..100). */
  hpPercentAtEnd: number;
  /** Победа в режиме Sudden Death (кислота уже поднималась). */
  wonInSuddenDeath: boolean;
}

/** Сообщение о прогрессе боя для live-трекинга миссий и тостов (без DOM/Phaser). */
export type BattleProgressEvent =
  | { type: 'shot_fired'; weaponId: string }
  | { type: 'crate_collected' }
  | { type: 'fuel_spent'; amount: number }
  | { type: 'barrel_destroyed' }
  | { type: 'damage_dealt'; amount: number; source: 'grenade' | 'ricochet' | 'other' }
  | { type: 'direct_hit'; streak: number }
  | { type: 'shot_missed' }
  | { type: 'ring_out' };

export interface BattleRewardSummary {
  outcome: BattleOutcome;
  coins: number;
  xp: number;
  parts: number;
  gems: number;
  /** Повысился ли уровень игрока после начисления XP. */
  xpLeveledUp: boolean;
  newPlayerLevel: number;
  newPlayerXp: number;
  /** Множитель монет за серию побед. */
  streakMultiplier: number;
  winStreak: number;
  /** 0..4 после боя. */
  chestWinsProgress: number;
  /** Стал ли доступен большой сундук на карте (4/4). */
  chestReady: boolean;
  /** Следующий уровень кампании, если он разблокирован; иначе null. */
  unlockedLevel: number | null;
  /** Награда-сундук нового тира (Спринт L2); в L1 не заполняется. */
  chest?: ChestOpenResult;
}

export interface BattleModifiers {
  // Базовые статы танка/мастерства (S3) — множители >= 1.
  hpMultiplier: number;
  damageMultiplier: number;
  fuelMultiplier: number;
  aimLengthMultiplier: number;
  goldenSkin: boolean;

  // Бустеры перед боем (S2): значения по умолчанию 1 / 0.
  /** Супер-заряд: множитель урона первого выстрела (1.5 или 1). */
  firstShotDamageMultiplier: number;
  /** Ремкомплект: доля HP для авто-ремонта при падении ниже 30% (0.25 или 0). */
  autoRepairPercent: number;

  // Глобальные навыки (S2).
  /** Инженер: множитель урона взрывов игрока. */
  explosionDamageMultiplier: number;
  /** Механик: множитель получаемого урона (< 1 — броня). */
  incomingDamageMultiplier: number;
  /** Пиротехник: множитель радиуса взрыва бочек. */
  barrelBlastRadiusMultiplier: number;
  /** Пиротехник: множитель отбрасывания от взрывов. */
  barrelKnockbackMultiplier: number;
  /** Везунчик: шанс критического выстрела 0..1. */
  critChance: number;
  /** Везунчик: множитель критического урона (по умолчанию 1.35). */
  critMultiplier: number;

  // Активный командир (S2): значения по умолчанию 1 / 0.
  /** Сержант Взрыв: множитель урона по врагу рядом с бочкой. */
  barrelProximityDamageMultiplier: number;
  /** Капитан Шторм: множитель влияния ветра на снаряды игрока (0.7). */
  playerWindFactor: number;
  /** Доктор Крио: множитель расстояния падения ящика к игроку (0.75). */
  crateDropDistanceMultiplier: number;
  /** Генерал Титан: щит HP при входе в Sudden Death. */
  suddenDeathShieldHp: number;
}

export interface BattleStartRequest {
  campaignLevel: number;
  tankId: string;
  weaponId: string;
  modifiers: BattleModifiers;
  enemyScaling: { hpMultiplier: number; damageMultiplier: number };
  /**
   * Фактически активные бустеры, списанные на этот бой (снимок до списания).
   * Необязательно для обратной совместимости ручных запросов.
   */
  activeBoosterIds?: string[];
  /**
   * Снимок прогресса до списания бустеров: из него GameScene/battleBridge
   * собирает BattleLoadout (ростер, уровни оружия, навыки, командир).
   */
  progressSnapshot?: GameProgress;
  /**
   * Туториальный первый бой (Спринт 4): подсветка стика/кнопки, автонаводка,
   * гарантированный ваншот и ход ИИ отключён. Необязательно для обратной совместимости.
   */
  tutorial?: boolean;
  /** Конфиг локального PvP-матча 1v1 (режим Hotseat). */
  pvp?: PvpMatchConfig;
}

export interface BattleEndPayload {
  outcome: BattleOutcome;
  stats: BattleResultStats;
}

/** Событие выхода из PvP-боя: сохранить конфиг и вернуться в лобби или меню. */
export interface PvpExitEvent {
  config: PvpMatchConfig;
  destination: 'lobby' | 'menu';
}

/** Мост между HTML-меню и Phaser-боем; реализация — в S11 (battleBridge.ts). */
export interface BattleLauncher {
  startBattle(request: BattleStartRequest): void;
  exitBattle(): void;
  /** Пауза боя при скрытии вкладки/окна VK (без авто-возобновления). */
  pauseForBackground(): void;
  /** Снятие только фоновой паузы (ручную паузу игрока не трогает). */
  resumeForBackground?(): void;
  applySettings(settings: GameSettings): void;
  onBattleEnd(listener: (payload: BattleEndPayload) => void): () => void;
  /** Live-события боя для трекинга миссий и тостов (S5 эмитит, S7 слушает). */
  onBattleProgress(listener: (event: BattleProgressEvent) => void): () => void;
  onExitRequest(listener: () => void): () => void;
  onOpenSettingsRequest(listener: () => void): () => void;
  /** Выход из PvP-боя в PvP-лобби ('lobby') или главное меню ('menu'). */
  onPvpExit(listener: (event: PvpExitEvent) => void): () => void;
}
