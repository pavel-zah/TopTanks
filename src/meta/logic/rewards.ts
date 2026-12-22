// Чистая логика наград мета-игры: итоги боя (монеты/XP/винстрик/рекорды),
// сундуки (лут из 3 карточек, доступность, открытие), витрина магазина и покупка карточек.
// Без Phaser/DOM; вход не мутируется, rng инъектируется для тестов.

import {
  BATTLE_REWARDS,
  CHESTS,
  FREE_CHEST_BATTLES,
  FREE_CHEST_COOLDOWN_MS,
  SHOP_CARD_CONFIGS,
  SHOP_CARDS_COUNT,
  SHOP_REFRESH_BATTLES,
  SHOP_REFRESH_MS,
  TANK_CONFIGS,
  getTankConfig,
  isBossLevel,
} from '../config/index.ts';
import { CAMPAIGN_TOTAL_LEVELS } from '../config/progression.ts';
import type { RewardRange } from '../config/economy.ts';
import {
  addPlayerXp,
  applyTankCards,
  getWinStreakMultiplierForStreak,
  updateAchievementsFromBattle,
  updateAchievementsFromProgress,
} from './progression.ts';
import { rollAvatarDrop } from './avatars.ts';
import { AVATAR_IDS } from '../types.ts';
import type {
  BattleResultStats,
  BattleRewardSummary,
  ChestKind,
  GameProgress,
  LootCard,
  ShopCard,
  ShopState,
} from '../types.ts';

/** Генератор случайных чисел 0..1 (по умолчанию Math.random; в тестах — детерминированный). */
export type Rng = () => number;

/** Сколько побед на карте нужно для большого сундука (main-menu.md §3.1: 0/4). */
export const MAP_CHEST_WINS_REQUIRED = 4;

/** Доступные типы карточек витрины магазина. */
const SHOP_CARD_KINDS: readonly ('tank_cards' | 'weapon_cards')[] = [
  'tank_cards',
  'weapon_cards',
];

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Случайное целое в [min, max] включительно; при некорректных значениях rng безопасно. */
function randomInt(rng: Rng, min: number, max: number): number {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  if (hi <= lo) {
    return lo;
  }
  const value = rng();
  const unit = Number.isFinite(value) ? Math.min(0.999999999, Math.max(0, value)) : 0;
  return lo + Math.floor(unit * (hi - lo + 1));
}

function randomInRange(rng: Rng, range: RewardRange): number {
  return randomInt(rng, range.min, range.max);
}

function pick<T>(items: readonly T[], rng: Rng): T {
  return items[randomInt(rng, 0, items.length - 1)];
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Множитель монет за бой: конечное неотрицательное число, иначе 1. */
function normalizeCoinMultiplier(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 1;
  }
  return value;
}

/** Уровень кампании из статистики: целое 1..CAMPAIGN_TOTAL_LEVELS. */
function normalizeCampaignLevel(level: number): number {
  if (!Number.isFinite(level)) {
    return 1;
  }
  return clampNumber(Math.floor(level), 1, CAMPAIGN_TOTAL_LEVELS);
}

/** id открытых танков; если открытых нет (битое сохранение) — все танки конфига. */
function getUnlockedTankIds(progress: GameProgress): string[] {
  const allIds = Object.keys(TANK_CONFIGS);
  const unlocked = allIds.filter((tankId) => progress.tanks[tankId]?.unlocked === true);
  return unlocked.length > 0 ? unlocked : allIds;
}

/** Выбор танка для лута: только из открытых, с небольшим bias на выбранный танк. */
function pickLootTankId(progress: GameProgress, rng: Rng): string {
  const pool = getUnlockedTankIds(progress);
  if (pool.includes(progress.selectedTankId)) {
    return pick([...pool, progress.selectedTankId], rng);
  }
  return pick(pool, rng);
}

// ---------------------------------------------------------------------------
// Награды за бой
// ---------------------------------------------------------------------------

function calculateWinStreak(progress: GameProgress, win: boolean): number {
  return win ? toNonNegativeInt(progress.winStreak) + 1 : 0;
}

function calculateCoins(
  win: boolean,
  level: number,
  boss: boolean,
  streakMultiplier: number,
): number {
  const levelSteps = level - 1;
  if (!win) {
    return BATTLE_REWARDS.loseCoinsBase + BATTLE_REWARDS.loseCoinsPerLevel * levelSteps;
  }
  const base =
    BATTLE_REWARDS.winCoinsBase +
    BATTLE_REWARDS.winCoinsPerLevel * levelSteps +
    (boss ? BATTLE_REWARDS.bossBonusCoins : 0);
  return Math.round(base * streakMultiplier);
}

function calculateXp(win: boolean, level: number): number {
  const levelSteps = level - 1;
  if (!win) {
    return BATTLE_REWARDS.loseXpBase + BATTLE_REWARDS.loseXpPerLevel * levelSteps;
  }
  return BATTLE_REWARDS.winXpBase + BATTLE_REWARDS.winXpPerLevel * levelSteps;
}

/** Детали за победу: детерминированная середина диапазона + бонус за босса. */
function calculateParts(win: boolean, boss: boolean): number {
  if (!win) {
    return 0;
  }
  const midRange = Math.round((BATTLE_REWARDS.winPartsMin + BATTLE_REWARDS.winPartsMax) / 2);
  return midRange + (boss ? BATTLE_REWARDS.bossBonusParts : 0);
}

function calculateUnlockedLevel(progress: GameProgress, level: number, win: boolean): number | null {
  if (!win) {
    return null;
  }
  const oldMax = toNonNegativeInt(progress.maxCompletedLevel);
  if (level <= oldMax || level >= CAMPAIGN_TOTAL_LEVELS) {
    return null;
  }
  return level + 1;
}

/**
 * Считает итоговые награды за бой без изменения прогресса.
 * Победа: монеты/XP с учётом уровня и босса, множитель винстрика, детали, кристаллы за босса,
 * +1 к счётчику сундука карты (0..4). Поражение: утешительные монеты/XP, винстрик = 0.
 * coinMultiplier (по умолчанию 1) — множитель монет (например, навык «Мародёр»).
 * Счётчики freeChestBattles и battlesSinceRefresh обновляются в applyBattleResult.
 */
export function calculateBattleRewards(
  stats: BattleResultStats,
  progress: GameProgress,
  coinMultiplier: number = 1,
): BattleRewardSummary {
  const win = stats.outcome === 'win';
  const level = normalizeCampaignLevel(stats.level);
  const boss = isBossLevel(level);
  const winStreak = calculateWinStreak(progress, win);
  const streakMultiplier = win ? getWinStreakMultiplierForStreak(winStreak) : 1;
  const baseCoins = calculateCoins(win, level, boss, streakMultiplier);
  const coins = Math.round(baseCoins * normalizeCoinMultiplier(coinMultiplier));
  const xp = calculateXp(win, level);
  const parts = calculateParts(win, boss);
  const gems = win && boss ? BATTLE_REWARDS.bossBonusGems : 0;
  const oldChestProgress = clampNumber(
    toNonNegativeInt(progress.chestWinsProgress),
    0,
    MAP_CHEST_WINS_REQUIRED,
  );
  const chestWinsProgress = win
    ? Math.min(MAP_CHEST_WINS_REQUIRED, oldChestProgress + 1)
    : oldChestProgress;
  const xpResult = addPlayerXp(progress, xp);
  return {
    outcome: win ? 'win' : 'lose',
    coins,
    xp,
    parts,
    gems,
    xpLeveledUp: xpResult.leveledUp,
    newPlayerLevel: xpResult.progress.playerLevel,
    newPlayerXp: xpResult.progress.playerXp,
    streakMultiplier,
    winStreak,
    chestWinsProgress,
    chestReady: chestWinsProgress >= MAP_CHEST_WINS_REQUIRED,
    unlockedLevel: calculateUnlockedLevel(progress, level, win),
  };
}

/**
 * Применяет итог боя к прогрессу: валюты, XP/уровень, винстрик/bestWinStreak,
 * счётчики сундуков/магазина, кампания (current/maxCompleted), рекорд урона level_N,
 * достижения и обновление витрины магазина по времени/3 боям.
 * rng используется для обновления витрины магазина; coinMultiplier умножает монеты боя.
 */
export function applyBattleResult(
  progress: GameProgress,
  stats: BattleResultStats,
  now: number = Date.now(),
  rng: Rng = Math.random,
  coinMultiplier: number = 1,
): { progress: GameProgress; summary: BattleRewardSummary } {
  const summary = calculateBattleRewards(stats, progress, coinMultiplier);
  const win = summary.outcome === 'win';
  const level = normalizeCampaignLevel(stats.level);
  const oldMax = Math.min(
    CAMPAIGN_TOTAL_LEVELS,
    toNonNegativeInt(progress.maxCompletedLevel),
  );
  const oldCurrent = clampNumber(
    Number.isFinite(progress.currentCampaignLevel)
      ? Math.floor(progress.currentCampaignLevel)
      : 1,
    1,
    CAMPAIGN_TOTAL_LEVELS,
  );
  const maxCompletedLevel = win ? Math.min(CAMPAIGN_TOTAL_LEVELS, Math.max(oldMax, level)) : oldMax;
  const currentCampaignLevel =
    win && level >= oldCurrent ? Math.min(CAMPAIGN_TOTAL_LEVELS, level + 1) : oldCurrent;
  const bestWinStreak = Math.max(toNonNegativeInt(progress.bestWinStreak), summary.winStreak);
  const freeChestBattles = Math.min(
    FREE_CHEST_BATTLES,
    toNonNegativeInt(progress.freeChestBattles) + 1,
  );
  const damageDealt = Number.isFinite(stats.damageDealt) ? Math.max(0, stats.damageDealt) : 0;
  const recordKey = `level_${level}`;
  const previousRecord = progress.records[recordKey] ?? 0;
  const records =
    damageDealt > previousRecord
      ? { ...progress.records, [recordKey]: damageDealt }
      : progress.records;
  const xpResult = addPlayerXp(progress, summary.xp);
  let next: GameProgress = {
    ...progress,
    coins: progress.coins + summary.coins,
    parts: progress.parts + summary.parts,
    gems: progress.gems + summary.gems,
    playerLevel: xpResult.progress.playerLevel,
    playerXp: xpResult.progress.playerXp,
    winStreak: summary.winStreak,
    bestWinStreak,
    chestWinsProgress: summary.chestWinsProgress,
    freeChestBattles,
    currentCampaignLevel,
    maxCompletedLevel,
    records,
    shop: {
      ...progress.shop,
      battlesSinceRefresh: Math.min(
        SHOP_REFRESH_BATTLES,
        toNonNegativeInt(progress.shop.battlesSinceRefresh) + 1,
      ),
    },
  };
  next = updateAchievementsFromBattle(next, stats);
  next = refreshShopIfNeeded(next, now, rng);
  return { progress: next, summary };
}

// ---------------------------------------------------------------------------
// Сундуки: генерация лута, начисление, доступность, открытие
// ---------------------------------------------------------------------------

/**
 * Генерирует ровно 3 карточки сундука по ТЗ: монеты, карточки танка, оружие или детали.
 * Танк выбирается из открытых (с bias на выбранный); для карточки оружия берётся
 * пушка этого же танка. Детерминирован при переданном rng.
 */
export function generateChestLoot(
  kind: ChestKind,
  progress: GameProgress,
  rng: Rng = Math.random,
): LootCard[] {
  const chest = CHESTS[kind] ?? CHESTS.battle;
  const tankId = pickLootTankId(progress, rng);
  const coins: LootCard = { kind: 'coins', amount: randomInRange(rng, chest.coins) };
  const tankCards: LootCard = {
    kind: 'tank_cards',
    tankId,
    amount: randomInRange(rng, chest.tankCards),
  };
  let third: LootCard;
  const rawUnit = rng();
  const unit = Number.isFinite(rawUnit) ? clampNumber(rawUnit, 0, 0.999999999) : 0;
  if (unit < 0.5) {
    const config = getTankConfig(tankId);
    const weaponIds = config ? config.weaponIds : ['bazooka'];
    third = {
      kind: 'weapon_cards',
      tankId,
      weaponId: pick(weaponIds, rng),
      amount: randomInRange(rng, chest.weaponCards),
    };
  } else {
    third = { kind: 'parts', amount: randomInRange(rng, chest.parts) };
  }
  // Аватар (если выпал) заменяет третью карточку; при пустой коллекции/без дропа — прежний лут.
  const avatarDrop = rollAvatarDrop(progress, chest.kind, rng);
  if (avatarDrop) {
    third = avatarDrop.card;
  }
  return [coins, tankCards, third];
}

/**
 * Начисляет лут сундука: монеты и детали идут в валюты, tank_cards и weapon_cards
 * увеличивают cards соответствующего танка (отдельной валюты карточек оружия в сохранении
 * нет — карточки оружия также двигают звёзды танка) с авто-повышением звёзд.
 */
export function applyChestLoot(progress: GameProgress, loot: readonly LootCard[]): GameProgress {
  let next = progress;
  let coinsAdded = 0;
  let partsAdded = 0;
  for (const card of loot) {
    if (card.kind === 'avatar') {
      if (
        (AVATAR_IDS as readonly string[]).includes(card.avatarId) &&
        !next.unlockedAvatars.includes(card.avatarId)
      ) {
        const unlocked = new Set([...next.unlockedAvatars, card.avatarId]);
        next = {
          ...next,
          unlockedAvatars: AVATAR_IDS.filter((id) => unlocked.has(id)),
        };
      }
      continue;
    }
    const amount = toNonNegativeInt(card.amount);
    if (amount <= 0) {
      continue;
    }
    if (card.kind === 'coins') {
      coinsAdded += amount;
    } else if (card.kind === 'parts') {
      partsAdded += amount;
    } else {
      next = applyTankCards(next, card.tankId, amount);
    }
  }
  if (coinsAdded > 0 || partsAdded > 0) {
    next = { ...next, coins: next.coins + coinsAdded, parts: next.parts + partsAdded };
  }
  if (next === progress) {
    next = { ...progress };
  }
  return updateAchievementsFromProgress(next);
}

function isFreeChestReady(progress: GameProgress, now: number): boolean {
  if (progress.lastFreeChestAt <= 0) {
    return true;
  }
  if (toNonNegativeInt(progress.freeChestBattles) >= FREE_CHEST_BATTLES) {
    return true;
  }
  if (!Number.isFinite(now)) {
    return false;
  }
  return now - progress.lastFreeChestAt >= FREE_CHEST_COOLDOWN_MS;
}

/** Проверяет доступность сундука: battle — всегда, map — 4 победы, free — 4 часа/3 боя. */
export function canOpenChest(kind: ChestKind, progress: GameProgress, now: number): boolean {
  switch (kind) {
    case 'battle':
      return true;
    case 'map':
      return progress.chestWinsProgress >= MAP_CHEST_WINS_REQUIRED;
    case 'free':
      return isFreeChestReady(progress, now);
    case 'heroic':
      return progress.gems >= CHESTS.heroic.gemCost;
    case 'epic':
      return progress.gems >= CHESTS.epic.gemCost;
    default:
      return false;
  }
}

/**
 * Открывает сундук: проверяет доступность, списывает кристаллы (heroic/epic),
 * обнуляет прогресс сундука карты (map) или обновляет таймер/бои (free),
 * генерирует и начисляет лут. При недоступности возвращает null.
 */
export function openChest(
  progress: GameProgress,
  kind: ChestKind,
  now: number,
  rng: Rng = Math.random,
): { progress: GameProgress; loot: LootCard[] } | null {
  if (!canOpenChest(kind, progress, now)) {
    return null;
  }
  const chest = CHESTS[kind];
  if (!chest) {
    return null;
  }
  const loot = generateChestLoot(kind, progress, rng);
  const base: GameProgress = { ...progress };
  if (kind === 'map') {
    base.chestWinsProgress = 0;
  } else if (kind === 'free') {
    base.lastFreeChestAt = now;
    base.freeChestBattles = 0;
  } else if (kind === 'heroic' || kind === 'epic') {
    base.gems = progress.gems - chest.gemCost;
  }
  return { progress: applyChestLoot(base, loot), loot };
}

// ---------------------------------------------------------------------------
// Магазин карточек
// ---------------------------------------------------------------------------

/** Генерирует ровно 3 уникальные карточки витрины по SHOP_CARD_CONFIGS. */
export function generateShopCards(progress: GameProgress, rng: Rng = Math.random): ShopCard[] {
  const cards: ShopCard[] = [];
  for (let index = 0; index < SHOP_CARDS_COUNT; index += 1) {
    const config = SHOP_CARD_CONFIGS[pick(SHOP_CARD_KINDS, rng)];
    const tankId = pickLootTankId(progress, rng);
    const amount = randomInRange(rng, config.amount);
    const price = amount * config.pricePerCard;
    if (config.kind === 'tank_cards') {
      cards.push({
        id: `shop_${index}_tank_${tankId}_${amount}`,
        kind: 'tank_cards',
        tankId,
        amount,
        price,
        purchased: false,
      });
    } else {
      const tankConfig = getTankConfig(tankId);
      const weaponIds = tankConfig ? tankConfig.weaponIds : ['bazooka'];
      const weaponId = pick(weaponIds, rng);
      cards.push({
        id: `shop_${index}_weapon_${tankId}_${weaponId}_${amount}`,
        kind: 'weapon_cards',
        tankId,
        weaponId,
        amount,
        price,
        purchased: false,
      });
    }
  }
  return cards;
}

/**
 * Обновляет витрину, если карточек не 3, истёк refreshAt (now >= refreshAt)
 * или накопилось 3 боя. Иначе возвращает исходный прогресс без изменений.
 */
export function refreshShopIfNeeded(
  progress: GameProgress,
  now: number,
  rng: Rng = Math.random,
): GameProgress {
  const shop = progress.shop;
  const safeNow = Number.isFinite(now) ? now : 0;
  const needsRefresh =
    shop.cards.length !== SHOP_CARDS_COUNT ||
    safeNow >= shop.refreshAt ||
    toNonNegativeInt(shop.battlesSinceRefresh) >= SHOP_REFRESH_BATTLES;
  if (!needsRefresh) {
    return progress;
  }
  const nextShop: ShopState = {
    refreshAt: safeNow + SHOP_REFRESH_MS,
    battlesSinceRefresh: 0,
    cards: generateShopCards(progress, rng),
  };
  return { ...progress, shop: nextShop };
}

/** Покупка карточки витрины за монеты: проверка наличия/не куплена/хватает монет. */
export function buyShopCard(
  progress: GameProgress,
  cardId: string,
): { progress: GameProgress; ok: boolean } {
  const index = progress.shop.cards.findIndex((card) => card.id === cardId);
  if (index < 0) {
    return { progress, ok: false };
  }
  const card = progress.shop.cards[index];
  if (card.purchased || progress.coins < card.price) {
    return { progress, ok: false };
  }
  const cards = progress.shop.cards.map((item, itemIndex) =>
    itemIndex === index ? { ...item, purchased: true } : item,
  );
  return {
    progress: {
      ...progress,
      coins: progress.coins - card.price,
      shop: { ...progress.shop, cards },
    },
    ok: true,
  };
}
