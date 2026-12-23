// Чистая логика Лиги (Спринт S3): трофеи за бой, переходы между дивизионами
// и детерминированная таблица из 20 участников (19 ботов + игрок).
// Без Phaser/DOM; вход не мутируется; сид таблицы зависит только от leagueIndex.

import { tr } from '../../i18n.ts';
import {
  AVATAR_IDS,
  DEFAULT_AVATAR_ID,
  DEFAULT_PLAYER_NAME,
  TANK_IDS,
} from '../types.ts';
import type { AvatarId, BattleOutcome, GameProgress, TankId } from '../types.ts';
import {
  LEAGUE_BOT_COUNT,
  LEAGUE_BOT_NAMES,
  LEAGUE_TABLE_SIZE,
  PROMOTION_ZONE_SIZE,
  TROPHY_LOSS_PENALTY,
  TROPHY_LOSS_PROTECTED_LEAGUE_INDEXES,
  TROPHY_WIN_BASE,
  TROPHY_WIN_STREAK_BONUS,
  TROPHY_WIN_STREAK_MIN,
  getLeagueByIndex,
  getLeagueIndexForTrophies,
  getLeagueTrophyRange,
  normalizeLeagueIndex,
} from '../config/leagues.ts';
import { MAX_TANK_STARS } from '../config/economy.ts';
import { TANK_MAX_LEVEL, getTankConfig } from '../config/tanks.ts';

export * from '../config/leagues.ts';

const PLAYER_POWER_FALLBACK = 300;
const PLAYER_POWER_PER_TANK_LEVEL = 6;
const PLAYER_POWER_PER_TANK_STAR = 15;
const PLAYER_POWER_PER_UNLOCKED_TANK = 10;

const PLAYER_ROW_ID = 'player';

export interface TrophyBattleResult {
  progress: GameProgress;
  ok: boolean;
  /** Изменение трофеев за бой (может быть 0 в защищённых дивизионах). */
  delta: number;
  leagueBefore: number;
  leagueAfter: number;
  promoted: boolean;
  demoted: boolean;
}

export interface LeagueTableRow {
  id: string;
  name: string;
  avatarId: AvatarId;
  tankId: TankId;
  power: number;
  /** Трофеи участника (у игрока — progress.meta.trophies). */
  score: number;
  isPlayer: boolean;
  /** Место в таблице 1..20. */
  rank: number;
  /** Место в зоне повышения (rank <= PROMOTION_ZONE_SIZE). */
  inPromotionZone: boolean;
}

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// ---------------------------------------------------------------------------
// Трофеи за бой и переходы между лигами
// ---------------------------------------------------------------------------

/**
 * Дельта трофеев за бой (winStreakAfter — серия побед уже после базового applyBattleResult).
 * Победа: +25, плюс +5 если серия побед >= 2 (т.е. вторая и последующие победы подряд).
 * Поражение: -10; в Рекруте (0) и Бронзе (1) трофеи не снимаются (0).
 */
export function getTrophyDelta(
  leagueIndex: number,
  outcome: BattleOutcome,
  winStreakAfter: number,
): number {
  if (outcome === 'win') {
    const streak = toNonNegativeInt(winStreakAfter);
    const streakBonus = streak >= TROPHY_WIN_STREAK_MIN ? TROPHY_WIN_STREAK_BONUS : 0;
    return TROPHY_WIN_BASE + streakBonus;
  }
  const index = normalizeLeagueIndex(leagueIndex);
  return TROPHY_LOSS_PROTECTED_LEAGUE_INDEXES.includes(index) ? 0 : -TROPHY_LOSS_PENALTY;
}

/**
 * Применяет трофеи и пересчитывает дивизион. Вызывать ПОСЛЕ базового applyBattleResult
 * (progress.winStreak уже обновлён).
 * leagueIndex всегда соответствует порогу трофеев (getLeagueIndexForTrophies):
 * при росте трофеев — повышение, при потере в незащищённых дивизионах — понижение.
 * В Рекруте/Бронзе поражение не меняет трофеи, поэтому понижения там не бывает.
 * Трофеи не опускаются ниже 0. Вход не мутируется.
 */
export function applyBattleTrophies(
  progress: GameProgress,
  outcome: BattleOutcome,
): TrophyBattleResult {
  const leagueBefore = normalizeLeagueIndex(progress.meta.leagueIndex);
  const trophiesBefore = toNonNegativeInt(progress.meta.trophies);
  const delta = getTrophyDelta(leagueBefore, outcome, progress.winStreak);
  const trophiesAfter = Math.max(0, trophiesBefore + delta);
  const leagueAfter = getLeagueIndexForTrophies(trophiesAfter);
  const promoted = leagueAfter > leagueBefore;
  const demoted = leagueAfter < leagueBefore;
  const changed =
    trophiesAfter !== progress.meta.trophies || leagueAfter !== progress.meta.leagueIndex;
  const nextProgress: GameProgress = changed
    ? {
        ...progress,
        meta: {
          ...progress.meta,
          trophies: trophiesAfter,
          leagueIndex: leagueAfter,
        },
      }
    : progress;
  return {
    progress: nextProgress,
    ok: true,
    delta,
    leagueBefore,
    leagueAfter,
    promoted,
    demoted,
  };
}

// ---------------------------------------------------------------------------
// Детерминированная таблица лиги (20 участников)
// ---------------------------------------------------------------------------

/** mulberry32-подобный PRNG: детерминированная последовательность 0..1 по seed. */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  if (state === 0) {
    state = 1;
  }
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}

function resolvePlayerName(progress: GameProgress): string {
  const raw = typeof progress.playerName === 'string' ? progress.playerName.trim() : '';
  return raw.length > 0 ? raw : DEFAULT_PLAYER_NAME;
}

function resolveAvatarId(value: string): AvatarId {
  return (AVATAR_IDS as readonly string[]).includes(value)
    ? (value as AvatarId)
    : DEFAULT_AVATAR_ID;
}

function resolveTankId(value: string): TankId {
  return (TANK_IDS as readonly string[]).includes(value) ? (value as TankId) : TANK_IDS[0];
}

/** Мощь игрока для таблицы: база выбранного танка + уровни/звёзды/открытые танки. */
function getPlayerLeaguePower(progress: GameProgress, tankId: TankId): number {
  const config = getTankConfig(tankId);
  const tank = progress.tanks[tankId];
  const level = clamp(Math.floor(finiteOr(tank?.level ?? 1, 1)), 1, TANK_MAX_LEVEL);
  const stars = clamp(Math.floor(finiteOr(tank?.stars ?? 1, 1)), 1, MAX_TANK_STARS);
  let unlockedTanks = 0;
  for (const id of TANK_IDS) {
    const item = progress.tanks[id];
    if (item && item.unlocked) {
      unlockedTanks += 1;
    }
  }
  const base = config?.powerBase ?? PLAYER_POWER_FALLBACK;
  const bonus =
    (level - 1) * PLAYER_POWER_PER_TANK_LEVEL +
    (stars - 1) * PLAYER_POWER_PER_TANK_STAR +
    Math.max(0, unlockedTanks - 1) * PLAYER_POWER_PER_UNLOCKED_TANK;
  return Math.max(0, Math.round(base + bonus));
}

function buildPlayerRow(progress: GameProgress): LeagueTableRow {
  const tankId = resolveTankId(progress.selectedTankId);
  return {
    id: PLAYER_ROW_ID,
    name: resolvePlayerName(progress),
    avatarId: resolveAvatarId(progress.selectedAvatarId),
    tankId,
    power: getPlayerLeaguePower(progress, tankId),
    score: toNonNegativeInt(progress.meta.trophies),
    isPlayer: true,
    rank: 0,
    inPromotionZone: false,
  };
}

/**
 * 19 ботов дивизиона: сид только от leagueIndex, поэтому таблица не прыгает между
 * рендерами и не зависит от прогресса/трофеев игрока. Очки распределены равномерно
 * по диапазону лиги (уникальны), чтобы рост трофеев игрока реально поднимал его в таблице.
 */
function buildLeagueBots(leagueIndex: number): LeagueTableRow[] {
  const index = normalizeLeagueIndex(leagueIndex);
  const division = getLeagueByIndex(index);
  const { min, max } = getLeagueTrophyRange(index);
  const span = Math.max(0, max - min);
  const rng = createSeededRandom(0x1eaf + index * 0x9e3779b1);
  const names = shuffleWithRng(LEAGUE_BOT_NAMES, rng).slice(0, LEAGUE_BOT_COUNT);
  const bots: LeagueTableRow[] = [];
  for (let i = 0; i < LEAGUE_BOT_COUNT; i += 1) {
    const fraction = (i + 1) / (LEAGUE_BOT_COUNT + 1);
    // Джиттер ≤ ±0.3 шага: очки остаются в диапазоне и не сливаются между ботами.
    const jitter = ((rng() - 0.5) * 0.6) / (LEAGUE_BOT_COUNT + 1);
    const rawScore = min + span * (fraction + jitter);
    const score = clamp(Math.round(rawScore), min, max);
    const powerJitter = Math.round((rng() - 0.5) * 30);
    const power = Math.max(1, Math.round(240 + index * 35 + fraction * 260) + powerJitter);
    bots.push({
      id: `bot_${division.id}_${i + 1}`,
      name: names[i] ?? `${tr('Боец', 'Fighter')} ${i + 1}`,
      avatarId: AVATAR_IDS[(i + index) % AVATAR_IDS.length],
      tankId: TANK_IDS[(i * 2 + index) % TANK_IDS.length],
      power,
      score,
      isPlayer: false,
      rank: 0,
      inPromotionZone: false,
    });
  }
  return bots;
}

/** Сортировка: очки по убыванию; при равенстве игрок выше бота, боты — по id. */
function compareLeagueRows(a: LeagueTableRow, b: LeagueTableRow): number {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  if (a.isPlayer !== b.isPlayer) {
    return a.isPlayer ? -1 : 1;
  }
  if (a.id < b.id) {
    return -1;
  }
  if (a.id > b.id) {
    return 1;
  }
  return 0;
}

/**
 * Таблица лиги на 20 строк: 19 детерминированных ботов + игрок.
 * Сортировка по score (трофеям) по убыванию, rank 1..20, inPromotionZone для топ-3.
 */
export function buildLeagueTable(progress: GameProgress): LeagueTableRow[] {
  const leagueIndex = normalizeLeagueIndex(progress.meta.leagueIndex);
  const rows = buildLeagueBots(leagueIndex);
  rows.push(buildPlayerRow(progress));
  rows.sort(compareLeagueRows);
  return rows.map((row, position) => {
    const rank = position + 1;
    return {
      ...row,
      rank,
      inPromotionZone: rank <= PROMOTION_ZONE_SIZE,
    };
  });
}

/** Место игрока в таблице лиги (1..20). */
export function getPlayerLeagueRank(progress: GameProgress): number {
  const playerRow = buildLeagueTable(progress).find((row) => row.isPlayer);
  return playerRow ? playerRow.rank : LEAGUE_TABLE_SIZE;
}

/** Текст награды за переход в следующий дивизион (для Легенды — null). */
export function getLeagueTableRewardText(leagueIndex: number): string | null {
  return getLeagueByIndex(leagueIndex).promotionReward;
}
