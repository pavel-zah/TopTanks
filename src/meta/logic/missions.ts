// Чистая логика ежедневных миссий TopTanks: генерация 3 миссий на локальный день,
// бесплатный реролл, live-трекинг событий боя, итог боя, мета-действия,
// выдача наград по кнопке и бонусный сундук 3/3.
// Без Phaser/DOM; вход не мутируется, rng инъектируется для тестов.

import {
  DAILY_BONUS_CHEST_REWARD,
  DAILY_MISSION_TEMPLATES,
  getDailyMissionTemplate,
  isMissionId,
} from '../missionsConfig.ts';
import type {
  DailyBonusChestReward,
  DailyMissionTemplate,
  MissionCategory,
  MissionReward,
} from '../missionsConfig.ts';
import { addPlayerXp } from './progression.ts';
import type { Rng } from './rewards.ts';
import type {
  BattleProgressEvent,
  BattleResultStats,
  DailyMissionState,
  GameProgress,
  MissionId,
} from '../types.ts';

/** Сколько миссий выдаётся на день: 1 лёгкая (A) + 1 средняя (B) + 1 сложная (C). */
export const DAILY_MISSIONS_COUNT = 3;

/** Порог миссии win_hp50: «более 50% HP» — строго больше. */
const WIN_HP_PERCENT_THRESHOLD = 50;
/** Лимит выстрелов миссии win_shots5: «не более 5 выстрелов». */
const WIN_SHOTS_LIMIT = 5;

const DAILY_MISSION_CATEGORIES: readonly MissionCategory[] = ['A', 'B', 'C'];

// ---------------------------------------------------------------------------
// Вспомогательные функции
// ---------------------------------------------------------------------------

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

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

function getTemplatesByCategory(category: MissionCategory): DailyMissionTemplate[] {
  return DAILY_MISSION_TEMPLATES.filter((template) => template.category === category);
}

function createMissionState(template: DailyMissionTemplate): DailyMissionState {
  return {
    id: template.id,
    progress: 0,
    target: template.target,
    claimed: false,
  };
}

function areDailyMissionsValid(missions: readonly DailyMissionState[]): boolean {
  if (!Array.isArray(missions) || missions.length !== DAILY_MISSIONS_COUNT) {
    return false;
  }
  const seen = new Set<string>();
  for (const mission of missions) {
    if (!mission || typeof mission.id !== 'string') {
      return false;
    }
    if (!isMissionId(mission.id) || seen.has(mission.id)) {
      return false;
    }
    seen.add(mission.id);
  }
  return true;
}

// ---------------------------------------------------------------------------
// Локальная дата и генерация миссий на день
// ---------------------------------------------------------------------------

/** Локальная дата (не UTC) в формате YYYY-MM-DD для сброса миссий и календаря. */
export function getLocalDateString(nowMs: number = Date.now()): string {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const date = new Date(safeMs);
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Ровно 3 миссии на день: случайные 1 из A, 1 из B, 1 из C; progress 0, claimed false. */
export function generateDailyMissions(rng: Rng = Math.random): DailyMissionState[] {
  const missions: DailyMissionState[] = [];
  for (const category of DAILY_MISSION_CATEGORIES) {
    const pool = getTemplatesByCategory(category);
    if (pool.length === 0) {
      continue;
    }
    const template = pool[randomInt(rng, 0, pool.length - 1)];
    missions.push(createMissionState(template));
  }
  return missions;
}

/**
 * Гарантирует актуальные миссии на локальный день nowMs.
 * Если дата другая или миссии пусты/невалидны (не 3, неизвестный id, дубли) —
 * выдаёт 3 новые и сбрасывает дневные флаги реролла/бонусного сундука.
 * Если менять нечего — возвращает исходный объект по ссылке.
 */
export function ensureDailyMissions(
  progress: GameProgress,
  nowMs: number,
  rng: Rng = Math.random,
): GameProgress {
  const today = getLocalDateString(nowMs);
  const meta = progress.meta;
  if (meta.dailyDate === today && areDailyMissionsValid(meta.dailyMissions)) {
    return progress;
  }
  return {
    ...progress,
    meta: {
      ...meta,
      dailyDate: today,
      dailyMissions: generateDailyMissions(rng),
      dailyRerollUsed: false,
      dailyBonusChestClaimed: false,
    },
  };
}

/**
 * Бесплатный реролл одной незавершённой и незабранной миссии (1 раз в день):
 * заменяет её случайным другим шаблоном той же категории, не активным сейчас.
 * Если передан nowMs и наступил новый день — сначала обновляет миссии дня,
 * но реролл в этом вызове не тратит (ok=false).
 */
export function rerollDailyMission(
  progress: GameProgress,
  missionId: string,
  rng: Rng = Math.random,
  nowMs?: number,
): { progress: GameProgress; ok: boolean } {
  let current = progress;
  if (nowMs !== undefined) {
    const ensured = ensureDailyMissions(progress, nowMs, rng);
    if (ensured !== progress) {
      return { progress: ensured, ok: false };
    }
    current = ensured;
  }
  const meta = current.meta;
  if (meta.dailyRerollUsed) {
    return { progress: current, ok: false };
  }
  const index = meta.dailyMissions.findIndex((mission) => mission.id === missionId);
  if (index < 0) {
    return { progress: current, ok: false };
  }
  const mission = meta.dailyMissions[index];
  const template = getDailyMissionTemplate(mission.id);
  if (!template || mission.claimed || mission.progress >= mission.target) {
    return { progress: current, ok: false };
  }
  const activeIds = new Set(meta.dailyMissions.map((item) => item.id));
  const candidates = getTemplatesByCategory(template.category).filter(
    (item) => item.id !== mission.id && !activeIds.has(item.id),
  );
  if (candidates.length === 0) {
    return { progress: current, ok: false };
  }
  const replacement = candidates[randomInt(rng, 0, candidates.length - 1)];
  const nextMissions = meta.dailyMissions.map((item, itemIndex) =>
    itemIndex === index ? createMissionState(replacement) : item,
  );
  return {
    progress: {
      ...current,
      meta: {
        ...meta,
        dailyMissions: nextMissions,
        dailyRerollUsed: true,
      },
    },
    ok: true,
  };
}

// ---------------------------------------------------------------------------
// Обновление прогресса активных миссий
// ---------------------------------------------------------------------------

/** Возвращает новое значение progress миссии или null, если миссия не меняется. */
type MissionProgressResolver = (
  mission: DailyMissionState,
  template: DailyMissionTemplate,
) => number | null;

/**
 * Единый проход по активным миссиям: skipped claimed/неизвестные, кламп 0..target.
 * completed содержит только миссии, достигшие target именно этим обновлением.
 */
function updateDailyMissions(
  progress: GameProgress,
  resolve: MissionProgressResolver,
): { progress: GameProgress; completed: DailyMissionState[] } {
  const missions = progress.meta.dailyMissions;
  if (missions.length === 0) {
    return { progress, completed: [] };
  }
  const completed: DailyMissionState[] = [];
  let changed = false;
  const nextMissions = missions.map((mission) => {
    if (mission.claimed) {
      return mission;
    }
    const template = getDailyMissionTemplate(mission.id);
    if (!template) {
      return mission;
    }
    const candidate = resolve(mission, template);
    if (candidate === null || !Number.isFinite(candidate)) {
      return mission;
    }
    const target = Math.max(1, Math.floor(finiteOr(mission.target, template.target)));
    const nextProgress = clamp(Math.floor(candidate), 0, target);
    if (nextProgress === mission.progress) {
      return mission;
    }
    changed = true;
    const nextMission: DailyMissionState = { ...mission, progress: nextProgress };
    if (mission.progress < target && nextProgress >= target) {
      completed.push(nextMission);
    }
    return nextMission;
  });
  if (!changed) {
    return { progress, completed: [] };
  }
  return {
    progress: {
      ...progress,
      meta: { ...progress.meta, dailyMissions: nextMissions },
    },
    completed,
  };
}

function addMissionProgress(mission: DailyMissionState, amount: number): number | null {
  const gain = toNonNegativeInt(amount);
  if (gain <= 0) {
    return null;
  }
  return mission.progress + gain;
}

// ---------------------------------------------------------------------------
// Live-события боя
// ---------------------------------------------------------------------------

/**
 * Применяет одно live-событие боя (S5/S11 эмитят, UI показывает тост по completed).
 * live-метрики обновляются только здесь и не дублируются в applyBattleStatsToMissions.
 */
export function applyBattleProgressEvent(
  progress: GameProgress,
  event: BattleProgressEvent,
): { progress: GameProgress; completed: DailyMissionState[] } {
  switch (event.type) {
    case 'shot_fired':
      return updateDailyMissions(progress, (mission) =>
        mission.id === 'shots8' ? addMissionProgress(mission, 1) : null,
      );
    case 'crate_collected':
      return updateDailyMissions(progress, (mission) =>
        mission.id === 'crates2' ? addMissionProgress(mission, 1) : null,
      );
    case 'fuel_spent':
      return updateDailyMissions(progress, (mission) =>
        mission.id === 'fuel300' ? addMissionProgress(mission, event.amount) : null,
      );
    case 'barrel_destroyed':
      return updateDailyMissions(progress, (mission) =>
        mission.id === 'barrels3' ? addMissionProgress(mission, 1) : null,
      );
    case 'damage_dealt': {
      const amount = toNonNegativeInt(event.amount);
      if (amount <= 0) {
        return { progress, completed: [] };
      }
      const countsGrenade = event.source === 'grenade' || event.source === 'ricochet';
      return updateDailyMissions(progress, (mission) => {
        if (mission.id === 'dmg800') {
          return mission.progress + amount;
        }
        if (mission.id === 'grenade3' && countsGrenade) {
          return mission.progress + 1;
        }
        return null;
      });
    }
    case 'direct_hit': {
      const streak = toNonNegativeInt(event.streak);
      return updateDailyMissions(progress, (mission) =>
        mission.id === 'hitstreak4' ? Math.max(mission.progress, streak) : null,
      );
    }
    case 'shot_missed':
      // Серия попаданий хранится как максимум; новый direct_hit передаёт актуальный streak.
      return { progress, completed: [] };
    case 'ring_out':
      return updateDailyMissions(progress, (mission) =>
        mission.id === 'ringout1' ? addMissionProgress(mission, 1) : null,
      );
    default:
      return { progress, completed: [] };
  }
}

// ---------------------------------------------------------------------------
// Итог боя и мета-действия
// ---------------------------------------------------------------------------

/**
 * Применяет итог боя один раз в конце матча: play2, win2, win_hp50, weapons2,
 * hitstreak4, oneshot180, win_shots5, sudden_win, winstreak2.
 * Live-метрики (shots/crates/fuel/barrels/dmg/grenade/ringout) здесь НЕ обновляются.
 * hitstreak4 берётся как максимум — идемпотентно с live-событиями.
 */
export function applyBattleStatsToMissions(
  progress: GameProgress,
  stats: BattleResultStats,
): { progress: GameProgress; completed: DailyMissionState[] } {
  const win = stats.outcome === 'win';
  const distinctWeapons = toNonNegativeInt(stats.distinctWeaponsUsed);
  const maxHitStreak = toNonNegativeInt(stats.maxPlayerHitStreak);
  const maxSingleShotDamage = Number.isFinite(stats.maxSingleShotDamage)
    ? Math.max(0, stats.maxSingleShotDamage)
    : 0;
  const hpPercentAtEnd = Number.isFinite(stats.hpPercentAtEnd) ? stats.hpPercentAtEnd : 0;
  const shotsWithinLimit =
    Number.isFinite(stats.shotsFired) &&
    stats.shotsFired >= 0 &&
    stats.shotsFired <= WIN_SHOTS_LIMIT;

  return updateDailyMissions(progress, (mission, template) => {
    switch (mission.id) {
      case 'play2':
        return addMissionProgress(mission, 1);
      case 'win2':
        return win ? addMissionProgress(mission, 1) : null;
      case 'win_hp50':
        return win && hpPercentAtEnd > WIN_HP_PERCENT_THRESHOLD
          ? addMissionProgress(mission, 1)
          : null;
      case 'weapons2':
        return Math.max(mission.progress, distinctWeapons);
      case 'hitstreak4':
        return Math.max(mission.progress, maxHitStreak);
      case 'oneshot180': {
        // target шаблона = 180 × DAMAGE_SCALE + 1 (сейчас 3241): строго «более 3240».
        const threshold = template.target - 1;
        const candidate =
          maxSingleShotDamage > threshold
            ? template.target
            : Math.min(threshold, Math.floor(maxSingleShotDamage));
        return Math.max(mission.progress, candidate);
      }
      case 'win_shots5':
        return win && shotsWithinLimit ? addMissionProgress(mission, 1) : null;
      case 'sudden_win':
        return win && stats.wonInSuddenDeath === true ? addMissionProgress(mission, 1) : null;
      case 'winstreak2':
        if (win) {
          return addMissionProgress(mission, 1);
        }
        // Поражение обнуляет серию, пока миссия ещё не выполнена.
        return mission.progress < mission.target ? 0 : null;
      default:
        return null;
    }
  });
}

/** Мета-действия вне боя, которые двигают ежедневные миссии. */
export type MetaMissionAction = 'upgrade_tank_or_weapon' | 'chest_opened';

/**
 * Обновляет миссии по мета-действию: улучшение танка/пушки → upgrade1,
 * открытие сундука → chests2. Возвращает completed для тоста/уведомления.
 */
export function applyMetaActionToMissions(
  progress: GameProgress,
  action: MetaMissionAction,
): { progress: GameProgress; completed: DailyMissionState[] } {
  switch (action) {
    case 'upgrade_tank_or_weapon':
      return updateDailyMissions(progress, (mission) =>
        mission.id === 'upgrade1' ? addMissionProgress(mission, 1) : null,
      );
    case 'chest_opened':
      return updateDailyMissions(progress, (mission) =>
        mission.id === 'chests2' ? addMissionProgress(mission, 1) : null,
      );
    default:
      return { progress, completed: [] };
  }
}

// ---------------------------------------------------------------------------
// Награды по кнопке и бонусный сундук
// ---------------------------------------------------------------------------

/**
 * Забирает награду выполненной миссии по кнопке (не автоматически):
 * начисляет валюты шаблона и XP через addPlayerXp, ставит claimed=true.
 */
export function claimMissionReward(
  progress: GameProgress,
  missionId: string,
): { progress: GameProgress; ok: boolean; reward?: MissionReward } {
  const missions = progress.meta.dailyMissions;
  const index = missions.findIndex((mission) => mission.id === missionId);
  if (index < 0) {
    return { progress, ok: false };
  }
  const mission = missions[index];
  if (mission.claimed || mission.progress < mission.target) {
    return { progress, ok: false };
  }
  const template = getDailyMissionTemplate(mission.id);
  if (!template) {
    return { progress, ok: false };
  }
  const reward = template.reward;
  const nextMissions = missions.map((item, itemIndex) =>
    itemIndex === index ? { ...item, claimed: true } : item,
  );
  const withReward: GameProgress = {
    ...progress,
    coins: progress.coins + reward.coins,
    parts: progress.parts + (reward.parts ?? 0),
    gems: progress.gems + (reward.gems ?? 0),
    meta: {
      ...progress.meta,
      dailyMissions: nextMissions,
    },
  };
  const xpResult = addPlayerXp(withReward, reward.xp);
  return {
    progress: xpResult.progress,
    ok: true,
    reward: { ...reward },
  };
}

/** Бонусный сундук доступен, когда все 3 миссии выполнены и он ещё не забран. */
export function isDailyBonusReady(progress: GameProgress): boolean {
  const meta = progress.meta;
  if (meta.dailyBonusChestClaimed) {
    return false;
  }
  if (!areDailyMissionsValid(meta.dailyMissions)) {
    return false;
  }
  return meta.dailyMissions.every((mission) => mission.progress >= mission.target);
}

/** Забирает бонусный сундук 3/3: валюты DAILY_BONUS_CHEST_REWARD, без XP/уровней. */
export function claimDailyBonusChest(
  progress: GameProgress,
): { progress: GameProgress; ok: boolean; reward?: DailyBonusChestReward } {
  if (!isDailyBonusReady(progress)) {
    return { progress, ok: false };
  }
  const reward = DAILY_BONUS_CHEST_REWARD;
  return {
    progress: {
      ...progress,
      coins: progress.coins + reward.coins,
      parts: progress.parts + reward.parts,
      gems: progress.gems + reward.gems,
      meta: {
        ...progress.meta,
        dailyBonusChestClaimed: true,
      },
    },
    ok: true,
    reward: { ...reward },
  };
}

/** Статус миссии для UI: активна, выполнена (можно забрать) или награда получена. */
export type DailyMissionStatus = 'active' | 'completed' | 'claimed';

/** Возвращает статус активной миссии по id или null, если её нет в текущем дне. */
export function getMissionProgressState(
  progress: GameProgress,
  missionId: string,
): DailyMissionStatus | null {
  const mission = progress.meta.dailyMissions.find((item) => item.id === missionId);
  if (!mission) {
    return null;
  }
  if (mission.claimed) {
    return 'claimed';
  }
  if (mission.progress >= mission.target) {
    return 'completed';
  }
  return 'active';
}
