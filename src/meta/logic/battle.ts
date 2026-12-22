// Сборка запроса на бой из мета-прогресса: уровень кампании, танк, оружие,
// боевые модификаторы и скейлинг врага. Без Phaser/DOM.

import {
  CAMPAIGN_TOTAL_LEVELS,
  getEnemyScaling,
  getTankConfig,
} from '../config/index.ts';
import { applyLoadoutModifiers } from './loadout.ts';
import { getBattleModifiers } from './progression.ts';
import { isHangarWeaponUnlocked } from './selectors.ts';
import type { BattleStartRequest, GameProgress } from '../types.ts';

/** Танк по умолчанию, если выбранный в сохранении недоступен. */
const FALLBACK_TANK_ID = 'avanguard';
/** Оружие по умолчанию, если выбранное недоступно/не принадлежит танку. */
const FALLBACK_WEAPON_ID = 'bazooka';

function normalizeCampaignLevel(level: number): number {
  if (!Number.isFinite(level)) {
    return 1;
  }
  const floored = Math.floor(level);
  return Math.min(CAMPAIGN_TOTAL_LEVELS, Math.max(1, floored));
}

function resolveTankId(progress: GameProgress): string {
  const selectedId = progress.selectedTankId;
  const config = getTankConfig(selectedId);
  const tank = progress.tanks[selectedId];
  if (config && tank && tank.unlocked) {
    return selectedId;
  }
  return FALLBACK_TANK_ID;
}

function resolveWeaponId(tankId: string, progress: GameProgress): string {
  const selectedWeaponId = progress.selectedWeaponId;
  if (isHangarWeaponUnlocked(tankId, selectedWeaponId, progress)) {
    return selectedWeaponId;
  }
  return FALLBACK_WEAPON_ID;
}

/**
 * Формирует BattleStartRequest: campaignLevel = level ?? currentCampaignLevel (1..30),
 * выбранный танк/оружие с fallback, модификаторы статов/мастерства и скейлинг врага.
 * Поверх базовых модификаторов применяются бустеры, навыки и активный командир.
 */
export function buildBattleRequest(progress: GameProgress, level?: number): BattleStartRequest {
  const campaignLevel = normalizeCampaignLevel(level ?? progress.currentCampaignLevel);
  const tankId = resolveTankId(progress);
  // Модификаторы считаются для выбранного танка; при fallback подменяем выбор в копии.
  const modifierProgress: GameProgress =
    tankId === progress.selectedTankId ? progress : { ...progress, selectedTankId: tankId };
  return {
    campaignLevel,
    tankId,
    weaponId: resolveWeaponId(tankId, progress),
    modifiers: applyLoadoutModifiers(getBattleModifiers(modifierProgress), modifierProgress),
    enemyScaling: getEnemyScaling(campaignLevel),
  };
}
