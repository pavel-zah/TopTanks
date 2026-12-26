// Чистый сервис новых сундуков (Спринт L1): Starr-Drop, генерация и начисление лута,
// очередь ожидающих сундуков, магазин за монеты/кристаллы и рекламный сундук.
// Без Phaser/DOM; rng инъектируется, вход не мутируется.

import {
  AD_CHEST_DAILY_LIMIT,
  AD_CHEST_TIER,
  CHEST_TIERS,
  CHEST_TIER_CONFIGS,
  CHEST_TIER_RANK,
  MAX_PENDING_CHESTS,
  OVERFLOW_COINS_PER_CARD,
  PITY_THRESHOLD,
  SKIN_DUPLICATE_COINS,
  SKIN_IDS,
  SKIN_RARITY,
  STARR_TAP_COUNT,
  STARR_UPGRADE_CHANCE,
  getTankUnitRarity,
} from './lootConfig.ts';
import type { ChestTierConfig, CardDropRule } from './lootConfig.ts';
import { TANK_IDS } from './types.ts';
import type {
  ChestOpenResult,
  ChestSource,
  ChestTier,
  GameProgress,
  LootCard,
  SkinId,
  SkinRarity,
} from './types.ts';
import { getTankConfig } from './config/tanks.ts';
import { getLockedAvatars, unlockAvatar } from './logic/avatars.ts';
import { recordTankBought } from './logic/lifetimeStats.ts';
import { applyTankCards, updateAchievementsFromProgress } from './logic/progression.ts';
import { isSkinUnlocked, unlockSkin } from './logic/skins.ts';

/** Генератор случайных чисел 0..1 (как Rng из rewards.ts, локально без импорта значения). */
export type ChestRng = () => number;

export interface StarrDropResult {
  baseTier: ChestTier;
  finalTier: ChestTier;
  steps: (ChestTier | null)[];
  pityTriggered: boolean;
}

export interface ChestOpenOutcome {
  progress: GameProgress;
  result: ChestOpenResult;
}

/** Результат выдачи сундука: либо в очередь, либо сразу открыт при полной очереди. */
export interface ChestGrantOutcome {
  progress: GameProgress;
  /** null — сундук поставлен в очередь; иначе сундук открыт сразу (очередь была заполнена). */
  opened: ChestOpenResult | null;
}

/** Монеты-компенсация, если unlock_unit пришёл для уже открытого/неизвестного танка. */
const UNLOCK_UNIT_FALLBACK_COINS = 500;

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

function isChestTier(value: unknown): value is ChestTier {
  return typeof value === 'string' && (CHEST_TIERS as readonly string[]).includes(value);
}

function normalizeTier(value: unknown): ChestTier {
  return isChestTier(value) ? value : 'basic';
}

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function toUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(0.999999999, Math.max(0, value));
}

/** Случайное целое [min, max] включительно; при некорректных min/max безопасно. */
function randomInt(rng: ChestRng, min: number, max: number): number {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  if (hi <= lo) return lo;
  return lo + Math.floor(toUnit(rng()) * (hi - lo + 1));
}

function pick<T>(items: readonly T[], rng: ChestRng): T {
  if (items.length === 1) return items[0] as T;
  return items[randomInt(rng, 0, items.length - 1)] as T;
}

// ---------------------------------------------------------------------------
// Starr-Drop и пити
// ---------------------------------------------------------------------------

/**
 * Бросает 3 тапа Starr-Drop: на каждом шанс апгрейда тира на ступень выше
 * (STARR_UPGRADE_CHANCE[current]); затем при pityCounter >= PITY_THRESHOLD
 * гарантирует тир не ниже epic. Возвращает шаги апгрейда для анимации/аналитики.
 */
export function rollStarrDrop(
  baseTier: ChestTier,
  pityCounter: number,
  rng: ChestRng = Math.random,
): StarrDropResult {
  const safeBase = normalizeTier(baseTier);
  let current: ChestTier = safeBase;
  const steps: (ChestTier | null)[] = Array.from({ length: STARR_TAP_COUNT }, () => null);
  for (let tap = 0; tap < STARR_TAP_COUNT; tap += 1) {
    const chance = STARR_UPGRADE_CHANCE[current];
    if (chance > 0 && toUnit(rng()) < chance) {
      const nextTier = CHEST_TIERS[CHEST_TIER_RANK[current] + 1];
      if (nextTier) {
        current = nextTier;
        steps[tap] = current;
      }
    }
  }
  let pityTriggered = false;
  const pity = Number.isFinite(pityCounter) ? Math.max(0, Math.floor(pityCounter)) : 0;
  if (pity >= PITY_THRESHOLD && CHEST_TIER_RANK[current] < CHEST_TIER_RANK.epic) {
    current = 'epic';
    steps[STARR_TAP_COUNT - 1] = 'epic';
    pityTriggered = true;
  }
  return { baseTier: safeBase, finalTier: current, steps, pityTriggered };
}

/** Есть ли в луте то, что сбрасывает счётчик пити (эпик/легендарные карточки, скин, новый танк). */
export function hasPityResettingLoot(loot: readonly LootCard[]): boolean {
  for (const card of loot) {
    if (card.kind === 'skin' || card.kind === 'unlock_unit') {
      return true;
    }
    if (card.kind === 'tank_cards') {
      const rarity = card.rarity ?? getTankUnitRarity(card.tankId);
      if (rarity === 'epic' || rarity === 'legendary') {
        return true;
      }
    }
  }
  return false;
}

/** Следующее значение pityCounter: сброс на 0 при «хорошем» луте, иначе +1 до порога. */
export function getNextPityCounter(pityCounter: number, loot: readonly LootCard[]): number {
  if (hasPityResettingLoot(loot)) {
    return 0;
  }
  const current = Number.isFinite(pityCounter) ? Math.max(0, Math.floor(pityCounter)) : 0;
  return Math.min(PITY_THRESHOLD, current + 1);
}

// ---------------------------------------------------------------------------
// Генерация лута
// ---------------------------------------------------------------------------

/** Карточка скина: неоткрытые комбинации в приоритете, иначе дубликат. */
function rollSkinCard(
  config: ChestTierConfig,
  progress: GameProgress,
  rng: ChestRng,
): LootCard | null {
  const allowedRarities = new Set<SkinRarity>(config.skinRarities);
  const all: Array<{ tankId: string; skinId: SkinId }> = [];
  for (const tankId of TANK_IDS) {
    for (const skinId of SKIN_IDS) {
      if (!allowedRarities.has(SKIN_RARITY[skinId])) continue;
      all.push({ tankId, skinId });
    }
  }
  if (all.length === 0) return null;
  const fresh = all.filter(
    ({ tankId, skinId }) => !isSkinUnlocked(progress, tankId, skinId),
  );
  if (fresh.length > 0) {
    const picked = pick(fresh, rng);
    return {
      kind: 'skin',
      tankId: picked.tankId,
      skinId: picked.skinId,
      rarity: SKIN_RARITY[picked.skinId],
    };
  }
  const picked = pick(all, rng);
  return {
    kind: 'skin',
    tankId: picked.tankId,
    skinId: picked.skinId,
    rarity: SKIN_RARITY[picked.skinId],
    duplicate: true,
  };
}

/** Пул танков правила cardDrops в каноническом порядке TANK_IDS. */
function getRuleTankPool(rule: CardDropRule): string[] {
  return TANK_IDS.filter((tankId) => rule.rarities.includes(getTankUnitRarity(tankId)));
}

/**
 * Генерирует лут сундука по конфигу тира.
 * Детерминированный порядок вызовов rng:
 *  1. монеты: randomInt(coins.min, coins.max);
 *  2. детали (если parts.max > 0): randomInt(parts.min, parts.max);
 *  3. правила cardDrops по порядку: [roll шанса, если chance < 1], выбор танка,
 *     randomInt(min, max) количества;
 *  4. ролл скина/особый (у legendary): [roll skinChance], затем [roll instantUnlockChance,
 *     если есть закрытые танки], выбор закрытого танка ИЛИ выбор скина из пула;
 *  5. аватар: если avatarChance > 0 и есть закрытые аватары — [roll шанса], выбор аватара.
 * При pool.length === 1 выбор элемента не тратит rng (как в randomInt старого кода).
 */
export function generateChestLoot(
  tier: ChestTier,
  progress: GameProgress,
  rng: ChestRng = Math.random,
): LootCard[] {
  const safeTier = normalizeTier(tier);
  const config = CHEST_TIER_CONFIGS[safeTier];
  const loot: LootCard[] = [];

  // 1. Монеты.
  loot.push({
    kind: 'coins',
    amount: randomInt(rng, config.coins.min, config.coins.max),
  });

  // 2. Детали (шестерёнки).
  if (config.parts.max > 0) {
    loot.push({
      kind: 'parts',
      amount: randomInt(rng, config.parts.min, config.parts.max),
    });
  }

  // 3. Карточки танков по правилам.
  for (const rule of config.cardDrops) {
    if (rule.chance < 1 && toUnit(rng()) >= rule.chance) {
      continue;
    }
    const pool = getRuleTankPool(rule);
    if (pool.length === 0) continue;
    const tankId = pick(pool, rng);
    const amount = randomInt(rng, rule.min, rule.max);
    const rarity = getTankUnitRarity(tankId);
    const tank = Object.hasOwn(progress.tanks, tankId) ? progress.tanks[tankId] : undefined;
    const stars = tank && Number.isFinite(tank.stars) ? Math.floor(tank.stars) : 1;
    const card: LootCard =
      stars >= 5
        ? {
            kind: 'tank_cards',
            tankId,
            amount,
            rarity,
            convertedFromOverflow: true,
          }
        : { kind: 'tank_cards', tankId, amount, rarity };
    loot.push(card);
  }

  // 4. Скин или «особый» ролл (только у legendary есть instantUnlockChance).
  const hasSkinChance = config.skinChance > 0 && toUnit(rng()) < config.skinChance;
  if (config.instantUnlockChance !== undefined) {
    if (hasSkinChance) {
      const lockedTankIds = TANK_IDS.filter(
        (tankId) => progress.tanks[tankId]?.unlocked !== true,
      );
      const instantChance = config.instantUnlockChance;
      if (
        lockedTankIds.length > 0 &&
        instantChance > 0 &&
        toUnit(rng()) < instantChance
      ) {
        const tankId = pick(lockedTankIds, rng);
        loot.push({
          kind: 'unlock_unit',
          tankId,
          rarity: getTankUnitRarity(tankId),
        });
      } else {
        const skinCard = rollSkinCard(config, progress, rng);
        if (skinCard) loot.push(skinCard);
      }
    }
  } else if (hasSkinChance) {
    const skinCard = rollSkinCard(config, progress, rng);
    if (skinCard) loot.push(skinCard);
  }

  // 5. Аватар.
  if (config.avatarChance > 0) {
    const lockedAvatars = getLockedAvatars(progress);
    if (lockedAvatars.length > 0 && toUnit(rng()) < config.avatarChance) {
      const avatarId = pick(lockedAvatars, rng);
      loot.push({ kind: 'avatar', avatarId });
    }
  }

  return loot;
}

/**
 * Начисляет лут сундука в прогресс (без мутации входа):
 * coins/parts → валюты; tank_cards/weapon_cards → карточки танка (overflow 5★ → монеты);
 * avatar → коллекция; skin → открытие или монеты за дубликат; unlock_unit → открытие танка.
 */
export function applyChestLoot(progress: GameProgress, loot: readonly LootCard[]): GameProgress {
  let next = progress;
  let coinsAdded = 0;
  let partsAdded = 0;
  for (const card of loot) {
    if (card.kind === 'coins') {
      coinsAdded += toNonNegativeInt(card.amount);
      continue;
    }
    if (card.kind === 'parts') {
      partsAdded += toNonNegativeInt(card.amount);
      continue;
    }
    if (card.kind === 'avatar') {
      next = unlockAvatar(next, card.avatarId);
      continue;
    }
    if (card.kind === 'skin') {
      if (
        !(SKIN_IDS as readonly string[]).includes(card.skinId) ||
        !getTankConfig(card.tankId)
      ) {
        continue;
      }
      const rarity = card.rarity ?? SKIN_RARITY[card.skinId];
      const isDuplicate =
        card.duplicate === true || isSkinUnlocked(next, card.tankId, card.skinId);
      if (isDuplicate) {
        coinsAdded += SKIN_DUPLICATE_COINS[rarity] ?? 0;
      } else {
        next = unlockSkin(next, card.tankId, card.skinId).progress;
      }
      continue;
    }
    if (card.kind === 'unlock_unit') {
      const tank = Object.hasOwn(next.tanks, card.tankId) ? next.tanks[card.tankId] : undefined;
      if (tank && !tank.unlocked && getTankConfig(card.tankId)) {
        next = {
          ...next,
          tanks: {
            ...next.tanks,
            [card.tankId]: { ...tank, unlocked: true },
          },
        };
        next = recordTankBought(next);
      } else {
        coinsAdded += UNLOCK_UNIT_FALLBACK_COINS;
      }
      continue;
    }
    const amount = toNonNegativeInt(card.amount);
    if (amount <= 0) continue;
    if (card.kind === 'tank_cards') {
      if (card.convertedFromOverflow) {
        const rarity = card.rarity ?? getTankUnitRarity(card.tankId);
        coinsAdded += amount * OVERFLOW_COINS_PER_CARD[rarity];
      } else {
        next = applyTankCards(next, card.tankId, amount);
      }
    } else if (card.kind === 'weapon_cards') {
      // Legacy-карточки оружия увеличивают карточки танка (как раньше).
      next = applyTankCards(next, card.tankId, amount);
    }
  }
  if (coinsAdded > 0 || partsAdded > 0) {
    next = {
      ...next,
      coins: next.coins + coinsAdded,
      parts: next.parts + partsAdded,
    };
  }
  return updateAchievementsFromProgress(next);
}

// ---------------------------------------------------------------------------
// Открытие сундука
// ---------------------------------------------------------------------------

/** Полный цикл открытия: Starr-Drop → лут итогового тира → начисление → пити. */
export function openChestTier(
  progress: GameProgress,
  tier: ChestTier,
  source: ChestSource,
  rng: ChestRng = Math.random,
): ChestOpenOutcome {
  const drop = rollStarrDrop(tier, progress.pityCounter, rng);
  const loot = generateChestLoot(drop.finalTier, progress, rng);
  const applied = applyChestLoot(progress, loot);
  const nextPityCounter = getNextPityCounter(progress.pityCounter, loot);
  const next: GameProgress = { ...applied, pityCounter: nextPityCounter };
  const result: ChestOpenResult = {
    tier: drop.finalTier,
    baseTier: drop.baseTier,
    source,
    loot,
    starrSteps: [...drop.steps],
    pityTriggered: drop.pityTriggered,
  };
  return { progress: next, result };
}

// ---------------------------------------------------------------------------
// Очередь ожидающих сундуков
// ---------------------------------------------------------------------------

/** Добавляет сундук в очередь; при заполнении (MAX_PENDING_CHESTS) возвращает progress без изменений. */
export function enqueuePendingChest(progress: GameProgress, tier: ChestTier): GameProgress {
  if (!isChestTier(tier)) return progress;
  if (progress.pendingChests.length >= MAX_PENDING_CHESTS) return progress;
  return { ...progress, pendingChests: [...progress.pendingChests, tier] };
}

/** Снимает первый сундук из очереди; пустая очередь/битый первый элемент → null. */
export function dequeuePendingChest(
  progress: GameProgress,
): { progress: GameProgress; tier: ChestTier } | null {
  if (progress.pendingChests.length === 0) return null;
  const [first, ...rest] = progress.pendingChests;
  if (!isChestTier(first)) return null;
  return { progress: { ...progress, pendingChests: rest }, tier: first };
}

/**
 * Выдаёт сундук без потери награды: обычно кладёт в очередь, а если очередь
 * заполнена (MAX_PENDING_CHESTS) — сразу открывает с указанным source.
 */
export function grantChestOrOpen(
  progress: GameProgress,
  tier: ChestTier,
  source: ChestSource,
  rng: ChestRng = Math.random,
): ChestGrantOutcome {
  const queued = enqueuePendingChest(progress, tier);
  if (queued !== progress) return { progress: queued, opened: null };
  const opened = openChestTier(progress, tier, source, rng);
  return { progress: opened.progress, opened: opened.result };
}

// ---------------------------------------------------------------------------
// Магазин сундуков
// ---------------------------------------------------------------------------

/** Доступен ли сундук к покупке за валюту (цена > 0 и хватает средств). */
export function canBuyChest(
  progress: GameProgress,
  tier: ChestTier,
  currency: 'coins' | 'gems',
): boolean {
  if (!Object.hasOwn(CHEST_TIER_CONFIGS, tier)) return false;
  const config = CHEST_TIER_CONFIGS[tier];
  if (currency === 'coins') {
    return config.coinPrice > 0 && progress.coins >= config.coinPrice;
  }
  if (currency === 'gems') {
    return config.gemPrice > 0 && progress.gems >= config.gemPrice;
  }
  return false;
}

/** Покупка и открытие сундука за монеты/кристаллы (source 'shop'). */
export function buyChest(
  progress: GameProgress,
  tier: ChestTier,
  currency: 'coins' | 'gems',
  rng: ChestRng = Math.random,
): ChestOpenOutcome | null {
  if (!canBuyChest(progress, tier, currency)) return null;
  const config = CHEST_TIER_CONFIGS[tier];
  const price = currency === 'coins' ? config.coinPrice : config.gemPrice;
  const paid: GameProgress =
    currency === 'coins'
      ? { ...progress, coins: progress.coins - price }
      : { ...progress, gems: progress.gems - price };
  return openChestTier(paid, tier, 'shop', rng);
}

// ---------------------------------------------------------------------------
// Рекламный сундук (дневной лимит)
// ---------------------------------------------------------------------------

/** Локальная дата (не UTC) в формате YYYY-MM-DD — как в logic/missions.ts. */
function getLocalDateString(nowMs: number = Date.now()): string {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const date = new Date(safeMs);
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Сколько рекламных сундуков уже открыто сегодня (0..AD_CHEST_DAILY_LIMIT). */
export function getAdChestsUsedToday(progress: GameProgress, nowMs: number = Date.now()): number {
  if (progress.adChestDate !== getLocalDateString(nowMs)) {
    return 0;
  }
  const used = Number.isFinite(progress.adChestsClaimedToday)
    ? Math.floor(progress.adChestsClaimedToday)
    : 0;
  return Math.min(AD_CHEST_DAILY_LIMIT, Math.max(0, used));
}

export function getAdChestsRemainingToday(
  progress: GameProgress,
  nowMs: number = Date.now(),
): number {
  return Math.max(0, AD_CHEST_DAILY_LIMIT - getAdChestsUsedToday(progress, nowMs));
}

export function canClaimAdChest(progress: GameProgress, nowMs: number = Date.now()): boolean {
  return getAdChestsRemainingToday(progress, nowMs) > 0;
}

/** Открывает рекламный сундук с учётом дневного лимита и смены даты. */
export function claimAdChest(
  progress: GameProgress,
  nowMs: number = Date.now(),
  rng: ChestRng = Math.random,
): ChestOpenOutcome | null {
  if (!canClaimAdChest(progress, nowMs)) return null;
  const today = getLocalDateString(nowMs);
  const used = getAdChestsUsedToday(progress, nowMs);
  const base: GameProgress = {
    ...progress,
    adChestDate: today,
    adChestsClaimedToday: used + 1,
  };
  return openChestTier(base, AD_CHEST_TIER, 'ad', rng);
}
