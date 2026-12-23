// Вкладка «Достижения» единого мета-хаба (R4c): список крупных горизонтальных
// карточек многоуровневых достижений (3 ступени: Бронза / Серебро / Золото).
// Строит DOM внутри container, живёт на подписке MetaStore и чистит всё в destroy().

import {
  clear,
  createButton3D,
  createNotificationDot,
  el,
  formatNumber,
  icon,
} from '../../index';
import type { Button3DHandle, IconName, NotificationDotHandle } from '../../index';
import { tr } from '../../../../i18n.ts';
import type {
  ScreenContext,
  ScreenHandle,
  ScreenId,
} from '../../../../meta/app/contracts';
import {
  ACHIEVEMENT_STAGE_COUNT,
  ACHIEVEMENT_TIER_DEFS,
  ACHIEVEMENT_TIER_NAMES,
  ACHIEVEMENT_TIER_ROMANS,
  getAchievementStageLabel,
  getAchievementTierDef,
} from '../../../../meta/config/achievementsTiers.ts';
import type {
  AchievementStageIndex,
  AchievementTierCategory,
} from '../../../../meta/config/achievementsTiers.ts';
import {
  getAchievementOverallProgress,
  getAchievementTierState,
  getClaimableAchievementTiers,
} from '../../../../meta/logic/achievementsTiers.ts';
import type { AchievementTierState } from '../../../../meta/logic/achievementsTiers.ts';
import type { AchievementTierId, GameProgress } from '../../../../meta/types.ts';

const STYLE_ID = 'tt-metahub-tab-achievements-styles';
const MAX_PERCENT = 100;

// Размеры SVG-иконок (CSS при необходимости масштабирует их под адаптив).
const SUMMARY_ICON_SIZE = 30;
const CARD_ICON_SIZE = 40;
const REWARD_ICON_SIZE = 20;
const BADGE_ICON_SIZE = 15;
const TIER_ICON_SIZE = 11;
const SUMMARY_BADGE_ICON_SIZE = 16;
const DONE_ICON_SIZE = 16;

/** Канонический порядок категорий (совпадает с порядком ACHIEVEMENT_TIER_DEFS). */
const CATEGORY_ORDER: readonly AchievementTierCategory[] = [
  'combat',
  'style',
  'chaos',
  'progress',
  'survival',
];

/** Индексы ступеней 0..2 (Бронза / Серебро / Золото). */
const STAGE_INDEXES: readonly AchievementStageIndex[] = Array.from(
  { length: ACHIEVEMENT_STAGE_COUNT },
  (_, index) => index as AchievementStageIndex,
);

/** Цветные SVG-иконки 10 достижений из общего набора ICON_NAMES. */
const ACHIEVEMENT_ICONS: Readonly<Record<AchievementTierId, IconName>> = {
  first_blood: 'achievement',
  invincible: 'crown',
  acid_bath: 'skull',
  sniper: 'weapon',
  demolitionist: 'fire',
  crate_hunter: 'chest',
  collector: 'tank',
  weapon_baron: 'parts',
  magnate: 'coin',
  last_stand: 'star',
};

/** Релевантный экран для кнопки «ПЕРЕЙТИ» у ещё не готовой ступени. */
const ACHIEVEMENT_NAV_TARGET: Readonly<Record<AchievementTierId, ScreenId>> = {
  first_blood: 'campaign',
  invincible: 'campaign',
  acid_bath: 'campaign',
  sniper: 'campaign',
  demolitionist: 'campaign',
  crate_hunter: 'campaign',
  collector: 'hangar',
  weapon_baron: 'hangar',
  magnate: 'missions',
  last_stand: 'campaign',
};

/** Подсказки к целевому экрану для aria-label кнопки «ПЕРЕЙТИ». */
function getNavHint(screen: ScreenId): string {
  if (screen === 'campaign') {
    return tr('карта кампании', 'campaign map');
  }
  if (screen === 'missions') {
    return tr('миссии', 'missions');
  }
  if (screen === 'hangar') {
    return tr('ангар', 'hangar');
  }
  return tr('нужный экран', 'relevant screen');
}

const ACHIEVEMENTS_CSS = `
.tt-metahub-ach {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  color: #ffffff;
  font-family: var(--tt-font);
  font-weight: 800;
}

/* --- Сводка общего прогресса ---------------------------------------------- */

.tt-metahub-ach-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  min-width: 0;
  padding: 8px 12px;
  border: 0;
  border-radius: 14px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0) 48%),
    linear-gradient(180deg, rgba(91, 33, 182, 0.94), rgba(46, 16, 101, 0.96));
  box-shadow:
    0 4px 0 rgba(30, 13, 70, 0.95),
    0 8px 16px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.2);
}
.tt-metahub-ach-summary__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
}
.tt-metahub-ach-summary__icon svg { display: block; width: 100%; height: 100%; }
.tt-metahub-ach-summary__main {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-metahub-ach-summary__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.tt-metahub-ach-summary__label {
  overflow: hidden;
  color: #ffffff;
  font-size: 13px;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.05em;
  text-overflow: ellipsis;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-ach-summary__value {
  flex: 0 0 auto;
  color: #ffffff;
  font-size: 16px;
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-ach-summary__bar {
  position: relative;
  height: 10px;
  overflow: hidden;
  border-radius: 6px;
  background: rgba(10, 4, 30, 0.66);
  box-shadow:
    inset 0 3px 5px rgba(0, 0, 0, 0.55),
    0 1px 0 rgba(255, 255, 255, 0.16);
}
.tt-metahub-ach-summary__fill {
  height: 100%;
  width: 0%;
  border-radius: inherit;
  background: linear-gradient(180deg, #a3e635, #65a30d);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.45);
  transition: width 0.25s ease;
}
.tt-metahub-ach-summary__badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex: 0 0 auto;
  min-height: 32px;
  padding: 5px 11px;
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(24, 12, 58, 0.9), rgba(12, 6, 32, 0.94));
  color: #ffffff;
  font-size: 13px;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
  box-shadow:
    0 3px 0 rgba(8, 3, 28, 0.55),
    inset 0 2px 0 rgba(255, 255, 255, 0.18);
}
.tt-metahub-ach-summary__badge svg { display: block; width: 16px; height: 16px; }
.tt-metahub-ach-summary__badge .tt-dot {
  top: -6px;
  right: -5px;
  width: 13px;
  height: 13px;
}
.tt-metahub-ach-summary__badge.is-ready {
  background: linear-gradient(180deg, #bef264, #65a30d);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 3px 0 #3f6212,
    0 0 14px rgba(163, 230, 53, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.42);
}

/* --- Список карточек ------------------------------------------------------ */

.tt-metahub-ach-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 2px 4px 6px 2px;
  scrollbar-width: thin;
  scrollbar-color: rgba(196, 181, 253, 0.45) transparent;
}
.tt-metahub-ach-list::-webkit-scrollbar { width: 8px; }
.tt-metahub-ach-list::-webkit-scrollbar-thumb {
  border-radius: 6px;
  background: rgba(196, 181, 253, 0.42);
}
.tt-metahub-ach-list::-webkit-scrollbar-track { background: transparent; }

.tt-metahub-ach-card {
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 12px;
  flex: 0 0 auto;
  height: 92px;
  padding: 10px 14px;
  border: 0;
  border-radius: 14px;
  color: #ffffff;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0) 44%),
    linear-gradient(160deg, #8b5cf6 0%, #6d28d9 62%, #5b21b6 100%);
  box-shadow:
    0 5px 0 #3f1a8a,
    0 9px 16px rgba(8, 3, 28, 0.38),
    inset 0 2px 0 rgba(255, 255, 255, 0.3),
    inset 0 -2px 0 rgba(0, 0, 0, 0.14);
}
.tt-metahub-ach-card.is-ready {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0) 44%),
    linear-gradient(160deg, #8b5cf6 0%, #6d28d9 56%, #4c1d95 100%);
  box-shadow:
    0 5px 0 #3f6212,
    0 0 0 3px rgba(163, 230, 53, 0.6),
    0 10px 20px rgba(8, 3, 28, 0.42),
    inset 0 2px 0 rgba(255, 255, 255, 0.34);
}
.tt-metahub-ach-card.is-maxed {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0) 44%),
    linear-gradient(160deg, #7c3aed 0%, #5b21b6 60%, #4c1d95 100%);
  box-shadow:
    0 5px 0 #b45309,
    0 0 0 3px rgba(253, 224, 71, 0.62),
    0 9px 16px rgba(8, 3, 28, 0.38),
    inset 0 2px 0 rgba(255, 255, 255, 0.3);
}

.tt-metahub-ach-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 58px;
  height: 58px;
  border-radius: 12px;
  background:
    radial-gradient(circle at 50% 28%, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 62%),
    linear-gradient(180deg, rgba(30, 15, 66, 0.78), rgba(15, 8, 40, 0.9));
  box-shadow:
    0 4px 0 rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.22);
}
.tt-metahub-ach-card__icon svg { display: block; width: 40px; height: 40px; }
.tt-metahub-ach-card.is-ready .tt-metahub-ach-card__icon {
  background:
    radial-gradient(circle at 50% 28%, rgba(254, 240, 138, 0.42), rgba(254, 240, 138, 0) 66%),
    linear-gradient(180deg, #3f6212, #1a2e05);
  box-shadow:
    0 4px 0 rgba(8, 3, 28, 0.45),
    0 0 14px rgba(163, 230, 53, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.25);
}
.tt-metahub-ach-card.is-maxed .tt-metahub-ach-card__icon {
  background:
    radial-gradient(circle at 50% 28%, rgba(253, 224, 71, 0.4), rgba(253, 224, 71, 0) 66%),
    linear-gradient(180deg, #78350f, #3b1a05);
  box-shadow:
    0 4px 0 rgba(8, 3, 28, 0.45),
    0 0 14px rgba(253, 224, 71, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.25);
}

.tt-metahub-ach-card__main {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.tt-metahub-ach-card__title {
  margin: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(13px, calc(1.9cqw + 6px), 19px);
  font-weight: 900;
  line-height: 1.12;
  letter-spacing: 0.03em;
  text-overflow: ellipsis;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}

.tt-metahub-ach-card__progress {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tt-metahub-ach-card__bar {
  position: relative;
  flex: 1 1 auto;
  height: 12px;
  min-width: 30px;
  overflow: hidden;
  border: 0;
  border-radius: 6px;
  background: rgba(10, 4, 30, 0.66);
  box-shadow:
    inset 0 3px 5px rgba(0, 0, 0, 0.55),
    0 1px 0 rgba(255, 255, 255, 0.16);
}
.tt-metahub-ach-card__fill {
  height: 100%;
  width: 0%;
  border-radius: inherit;
  background: linear-gradient(180deg, #a3e635, #65a30d);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.45);
  transition: width 0.25s ease;
}
.tt-metahub-ach-card.is-ready .tt-metahub-ach-card__fill,
.tt-metahub-ach-card.is-maxed .tt-metahub-ach-card__fill {
  background: linear-gradient(180deg, #bef264, #4d7c0f);
}
.tt-metahub-ach-card__count {
  flex: 0 0 auto;
  color: #ffffff;
  font-size: 14px;
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}

.tt-metahub-ach-card__tiers {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  overflow: hidden;
}
.tt-metahub-ach-tier {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 0;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(20, 12, 36, 0.56);
  color: #ffffff;
  font-size: 12px;
  font-weight: 900;
  line-height: 1.2;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.tt-metahub-ach-tier__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 13px;
  height: 13px;
}
.tt-metahub-ach-tier__mark svg { display: block; width: 12px; height: 12px; }
.tt-metahub-ach-tier__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tt-metahub-ach-tier.is-claimed {
  background: linear-gradient(180deg, #a3e635, #65a30d);
  color: #ffffff;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.42),
    0 1px 0 #3f6212;
}
.tt-metahub-ach-tier.is-ready {
  background: linear-gradient(180deg, #fde047, #f59e0b);
  color: #ffffff;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.45),
    0 1px 0 #b45309;
}
.tt-metahub-ach-tier.is-current {
  background: rgba(76, 42, 156, 0.78);
  color: #ffffff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2);
}
.tt-metahub-ach-tier.is-locked {
  background: rgba(20, 12, 36, 0.66);
  color: #ffffff;
}

.tt-metahub-ach-card__reward {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  flex: 0 0 auto;
  min-width: 74px;
  padding: 5px 10px 6px;
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(24, 12, 58, 0.6), rgba(12, 6, 32, 0.72));
  color: #ffffff;
  box-shadow:
    0 3px 0 rgba(8, 3, 28, 0.42),
    inset 0 2px 0 rgba(255, 255, 255, 0.16);
}
.tt-metahub-ach-card__reward-label {
  color: #ffffff;
  font-size: 11px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-ach-card__reward-value {
  display: flex;
  align-items: center;
  gap: 4px;
  color: #ffffff;
  font-size: 18px;
  font-weight: 900;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-ach-card__reward-value svg { display: block; width: 20px; height: 20px; }

.tt-metahub-ach-card__action {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex: 0 0 auto;
  min-width: 118px;
}
.tt-metahub-ach-card__action .tt-btn {
  min-width: 118px;
  min-height: 44px;
  padding: 8px 14px;
  border-radius: 12px;
  font-size: 15px;
}
.tt-metahub-ach-done {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 118px;
  min-height: 44px;
  padding: 8px 12px;
  border-radius: 12px;
  background: linear-gradient(180deg, #fde047 0%, #f59e0b 100%);
  color: #ffffff;
  font-size: 15px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 4px 0 #b45309,
    0 7px 12px rgba(8, 3, 28, 0.4),
    inset 0 3px 0 rgba(255, 255, 255, 0.45),
    inset 0 -2px 0 rgba(0, 0, 0, 0.12);
}
.tt-metahub-ach-done svg { display: block; width: 16px; height: 16px; }

/* --- Компактный режим для узкой правой области (640x360 и уже) ------------ */

@container (max-width: 619px) {
  .tt-metahub-ach-summary {
    gap: 8px;
    padding: 6px 10px;
  }
  .tt-metahub-ach-summary__icon { width: 28px; height: 28px; }
  .tt-metahub-ach-summary__main { gap: 4px; }
  .tt-metahub-ach-summary__label { font-size: 12px; }
  .tt-metahub-ach-summary__value { font-size: 14px; }
  .tt-metahub-ach-summary__bar { height: 8px; }
  .tt-metahub-ach-summary__badge {
    min-height: 28px;
    padding: 4px 9px;
    gap: 4px;
    font-size: 12px;
  }
  .tt-metahub-ach-summary__badge svg { width: 14px; height: 14px; }

  .tt-metahub-ach-list { gap: 8px; }
  .tt-metahub-ach-card {
    gap: 6px;
    padding: 8px 10px;
  }
  .tt-metahub-ach-card__icon {
    width: 46px;
    height: 46px;
    border-radius: 12px;
  }
  .tt-metahub-ach-card__icon svg { width: 32px; height: 32px; }
  .tt-metahub-ach-card__main { gap: 4px; }
  .tt-metahub-ach-card__title { font-size: clamp(12px, 2.6cqw, 16px); }
  .tt-metahub-ach-card__progress { gap: 6px; }
  .tt-metahub-ach-card__bar { height: 10px; }
  .tt-metahub-ach-card__count { font-size: 13px; }
  .tt-metahub-ach-tier { padding: 2px 5px; font-size: 11px; }
  .tt-metahub-ach-tier__name { display: none; }
  .tt-metahub-ach-card__reward {
    min-width: 56px;
    padding: 4px 6px 5px;
    border-radius: 10px;
  }
  .tt-metahub-ach-card__reward-label {
    font-size: 10px;
    letter-spacing: 0.03em;
  }
  .tt-metahub-ach-card__reward-value { font-size: 16px; gap: 3px; }
  .tt-metahub-ach-card__reward-value svg { width: 18px; height: 18px; }
  .tt-metahub-ach-card__action { min-width: 92px; }
  .tt-metahub-ach-card__action .tt-btn {
    min-width: 92px;
    min-height: 42px;
    padding: 7px 9px;
    gap: 4px;
    font-size: 13px;
  }
  .tt-metahub-ach-card__action .tt-btn__icon svg { width: 15px; height: 15px; }
  .tt-metahub-ach-done {
    min-width: 92px;
    min-height: 42px;
    padding: 7px 8px;
    gap: 4px;
    font-size: 13px;
  }
  .tt-metahub-ach-done svg { width: 15px; height: 15px; }
}

/* --- Низкий ландшафт (640x360): компактнее по вертикали ------------------- */

@media (max-height: 460px) {
  .tt-metahub-ach { gap: 6px; }
  .tt-metahub-ach-summary {
    padding: 5px 9px;
    border-radius: 14px;
  }
  .tt-metahub-ach-summary__icon { width: 24px; height: 24px; }
  .tt-metahub-ach-summary__bar { height: 8px; }
  .tt-metahub-ach-list { gap: 8px; padding-bottom: 4px; }
  .tt-metahub-ach-card {
    height: 80px;
    padding: 7px 10px;
  }
  .tt-metahub-ach-card__icon {
    width: 44px;
    height: 44px;
  }
  .tt-metahub-ach-card__icon svg { width: 30px; height: 30px; }
  .tt-metahub-ach-card__main { gap: 3px; }
  .tt-metahub-ach-card__title { font-size: 13px; }
  .tt-metahub-ach-card__bar { height: 9px; }
  .tt-metahub-ach-card__tiers { gap: 3px; }
  .tt-metahub-ach-tier { padding: 1px 5px; font-size: 11px; }
  .tt-metahub-ach-card__reward { padding: 3px 6px 4px; }
  .tt-metahub-ach-card__reward-label { font-size: 10px; }
  .tt-metahub-ach-card__reward-value { font-size: 15px; }
  .tt-metahub-ach-card__reward-value svg { width: 16px; height: 16px; }
  .tt-metahub-ach-card__action .tt-btn {
    min-height: 38px;
    padding: 6px 10px;
    font-size: 13px;
  }
  .tt-metahub-ach-done {
    min-height: 38px;
    padding: 6px 10px;
    font-size: 13px;
  }
}

/* --- Десктоп: просторнее карточки ----------------------------------------- */

@media (min-width: 1280px) and (min-height: 720px) {
  .tt-metahub-ach { gap: 10px; }
  .tt-metahub-ach-list { gap: 12px; }
  .tt-metahub-ach-card { gap: 14px; padding: 10px 16px; }
  .tt-metahub-ach-card__reward { min-width: 82px; }
  .tt-metahub-ach-card__action { min-width: 132px; }
  .tt-metahub-ach-card__action .tt-btn {
    min-width: 132px;
    min-height: 46px;
    font-size: 16px;
  }
  .tt-metahub-ach-done {
    min-width: 132px;
    min-height: 46px;
    font-size: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-metahub-ach-summary__fill,
  .tt-metahub-ach-card__fill { transition: none; }
}
`;

function ensureAchievementsStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = ACHIEVEMENTS_CSS;
  document.head.append(style);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

type AchievementCardState = 'ready' | 'maxed' | 'progress';
type TierVisualState = 'claimed' | 'ready' | 'current' | 'locked';

function getCardState(state: AchievementTierState): AchievementCardState {
  if (state.isMaxed) {
    return 'maxed';
  }
  return state.canClaim ? 'ready' : 'progress';
}

function getTierVisualState(
  state: AchievementTierState,
  stageIndex: AchievementStageIndex,
): TierVisualState {
  if (stageIndex < state.claimedTiers) {
    return 'claimed';
  }
  if (stageIndex === state.nextTierIndex) {
    return state.canClaim ? 'ready' : 'current';
  }
  return 'locked';
}

function getTierAriaLabel(state: AchievementTierState, stageIndex: AchievementStageIndex): string {
  const def = state.def;
  const label = getAchievementStageLabel(stageIndex);
  const reward = def.rewards[stageIndex];
  const threshold = def.thresholds[stageIndex];
  const visual = getTierVisualState(state, stageIndex);
  if (visual === 'claimed') {
    return tr(`Ступень ${label}: получена`, `Tier ${label}: claimed`);
  }
  if (visual === 'ready') {
    return tr(
      `Ступень ${label}: доступна к получению, +${formatNumber(reward)} кристаллов`,
      `Tier ${label}: available to claim, +${formatNumber(reward)} crystals`,
    );
  }
  if (visual === 'current') {
    return tr(
      `Ступень ${label}: следующая цель — ${formatNumber(threshold)} (${def.metricLabel}), награда +${formatNumber(reward)} кристаллов`,
      `Tier ${label}: next goal — ${formatNumber(threshold)} (${def.metricLabel}), reward +${formatNumber(reward)} crystals`,
    );
  }
  return tr(
    `Ступень ${label}: заблокирована, цель — ${formatNumber(threshold)} (${def.metricLabel})`,
    `Tier ${label}: locked, goal — ${formatNumber(threshold)} (${def.metricLabel})`,
  );
}

function getCardAriaLabel(state: AchievementTierState): string {
  const def = state.def;
  const base = tr(
    `Достижение ${def.title}, ${def.metricLabel}. Забрано ступеней: ${state.claimedTiers} из ${ACHIEVEMENT_STAGE_COUNT}.`,
    `Achievement ${def.title}, ${def.metricLabel}. Tiers claimed: ${state.claimedTiers} of ${ACHIEVEMENT_STAGE_COUNT}.`,
  );
  if (state.isMaxed) {
    return `${base} ${tr('Все ступени получены.', 'All tiers claimed.')}`;
  }
  const nextIndex = state.nextTierIndex;
  const target = state.target;
  if (nextIndex === null || target === null) {
    return base;
  }
  const stage = getAchievementStageLabel(nextIndex);
  if (state.canClaim) {
    return `${base} ${tr(
      `Ступень ${stage} готова к получению: +${formatNumber(state.rewardGems)} кристаллов.`,
      `Tier ${stage} is ready to claim: +${formatNumber(state.rewardGems)} crystals.`,
    )}`;
  }
  return `${base} ${tr(
    `Следующая ступень ${stage}: ${formatNumber(state.value)} из ${formatNumber(target)}.`,
    `Next tier ${stage}: ${formatNumber(state.value)} of ${formatNumber(target)}.`,
  )}`;
}

/**
 * Монтирует вкладку «Достижения» в правую область мета-хаба.
 * Возвращает ScreenHandle: destroy() отписывает от store и убирает DOM/слушатели.
 */
export function mountAchievementsTab(container: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureAchievementsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let cardButtons: Button3DHandle[] = [];

  // --- Сводка общего прогресса ----------------------------------------------

  const summaryIconWrap = el(
    'span',
    { className: 'tt-metahub-ach-summary__icon', attrs: { 'aria-hidden': 'true' } },
    icon('achievement', SUMMARY_ICON_SIZE),
  );
  const summaryValueEl = el('span', { className: 'tt-metahub-ach-summary__value' });
  const summaryFill = el('div', { className: 'tt-metahub-ach-summary__fill' });
  const summaryBar = el(
    'div',
    {
      className: 'tt-metahub-ach-summary__bar',
      attrs: {
        role: 'progressbar',
        'aria-label': tr('Общий прогресс достижений', 'Overall achievement progress'),
        'aria-valuemin': '0',
        'aria-valuemax': '1',
        'aria-valuenow': '0',
      },
    },
    summaryFill,
  );
  const summaryBadgeEl = el('span', {
    className: 'tt-metahub-ach-summary__badge',
    attrs: { role: 'group' },
  });
  const summaryDot: NotificationDotHandle = createNotificationDot({ visible: false });

  const summary = el(
    'section',
    {
      className: 'tt-metahub-ach-summary',
      attrs: { 'aria-label': tr('Общий прогресс достижений', 'Overall achievement progress') },
    },
    summaryIconWrap,
    el(
      'div',
      { className: 'tt-metahub-ach-summary__main' },
      el(
        'div',
        { className: 'tt-metahub-ach-summary__row' },
        el('span', {
          className: 'tt-metahub-ach-summary__label',
          text: tr('Общий прогресс', 'Overall progress'),
        }),
        summaryValueEl,
      ),
      summaryBar,
    ),
    summaryBadgeEl,
  );

  // --- Скроллируемый список карточек ----------------------------------------

  const listEl = el('div', {
    className: 'tt-metahub-ach-list',
    attrs: { role: 'list', 'aria-label': tr('Список достижений', 'Achievements list') },
  });
  const liveStatusEl = el('div', {
    className: 'tt-sr-only',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });

  const root = el(
    'div',
    {
      className: 'tt-metahub-ach',
      attrs: { 'data-tab': 'achievements' },
    },
    summary,
    listEl,
    liveStatusEl,
  );
  container.append(root);

  // --- Логика вкладки --------------------------------------------------------

  function handleClaim(id: AchievementTierId): void {
    if (destroyed) {
      return;
    }
    const def = getAchievementTierDef(id);
    const result = ctx.store.claimAchievementTier(id);
    if (!result.ok) {
      return;
    }
    const gems = result.gems ?? 0;
    const message = tr(
      `Получено ${formatNumber(gems)} кристаллов`,
      `Received ${formatNumber(gems)} crystals`,
    );
    liveStatusEl.textContent = `${message}: ${def?.title ?? id}`;
    ctx.toast(message);
  }

  function createTierChip(state: AchievementTierState, stageIndex: AchievementStageIndex): HTMLElement {
    const def = state.def;
    const visual = getTierVisualState(state, stageIndex);
    const stageLabel = getAchievementStageLabel(stageIndex);
    const ariaLabel = getTierAriaLabel(state, stageIndex);
    const mark = el('span', {
      className: 'tt-metahub-ach-tier__mark',
      attrs: { 'aria-hidden': 'true' },
    });
    if (visual === 'claimed') {
      mark.append(icon('check', TIER_ICON_SIZE));
    } else if (visual === 'locked') {
      mark.append(icon('lock', TIER_ICON_SIZE));
    } else {
      mark.append(el('span', { text: ACHIEVEMENT_TIER_ROMANS[stageIndex] }));
    }
    return el(
      'span',
      {
        className: `tt-metahub-ach-tier is-${visual}`,
        attrs: {
          role: 'listitem',
          'aria-label': ariaLabel,
          title: tr(
            `${ariaLabel}. Награда: +${formatNumber(def.rewards[stageIndex])} кристаллов`,
            `${ariaLabel}. Reward: +${formatNumber(def.rewards[stageIndex])} crystals`,
          ),
        },
      },
      mark,
      el('span', {
        className: 'tt-metahub-ach-tier__name',
        text: ACHIEVEMENT_TIER_NAMES[stageIndex],
      }),
    );
  }

  function createAchievementCard(
    state: AchievementTierState,
  ): { element: HTMLElement; button: Button3DHandle | null } {
    const def = state.def;
    const cardState = getCardState(state);
    const maxed = state.isMaxed;
    const nextIndex = state.nextTierIndex;
    const target = state.target;
    const percent = maxed
      ? MAX_PERCENT
      : target !== null && target > 0
        ? clamp((state.value / target) * MAX_PERCENT, 0, MAX_PERCENT)
        : 0;
    const ariaLabel = getCardAriaLabel(state);

    const iconWrap = el(
      'div',
      { className: 'tt-metahub-ach-card__icon', attrs: { 'aria-hidden': 'true' } },
      icon(ACHIEVEMENT_ICONS[def.id], CARD_ICON_SIZE),
    );

    const titleEl = el('h3', {
      className: 'tt-metahub-ach-card__title',
      text: def.title,
      attrs: { title: `${def.title}: ${def.metricLabel}` },
    });

    const bar = el(
      'div',
      {
        className: 'tt-metahub-ach-card__bar',
        attrs: {
          role: 'progressbar',
          'aria-label': tr(`Прогресс достижения ${def.title}`, `Achievement progress: ${def.title}`),
          'aria-valuemin': '0',
          'aria-valuemax': maxed ? '100' : String(target ?? 0),
          'aria-valuenow': maxed ? '100' : String(clamp(state.value, 0, target ?? 0)),
          'aria-valuetext': maxed
            ? tr(
                `${formatNumber(state.value)}: все ступени получены`,
                `${formatNumber(state.value)}: all tiers claimed`,
              )
            : tr(
                `${formatNumber(state.value)} из ${formatNumber(target ?? 0)}`,
                `${formatNumber(state.value)} of ${formatNumber(target ?? 0)}`,
              ),
        },
      },
      el('div', {
        className: 'tt-metahub-ach-card__fill',
        style: { width: `${percent.toFixed(1)}%` },
      }),
    );
    const countEl = el('span', {
      className: 'tt-metahub-ach-card__count',
      text: maxed ? formatNumber(state.value) : `${formatNumber(state.value)} / ${formatNumber(target ?? 0)}`,
    });
    const progressRow = el('div', { className: 'tt-metahub-ach-card__progress' }, bar, countEl);

    const tiersEl = el('div', {
      className: 'tt-metahub-ach-card__tiers',
      attrs: {
        role: 'list',
        'aria-label': tr(`Ступени достижения ${def.title}`, `Achievement tiers: ${def.title}`),
      },
    });
    for (const stageIndex of STAGE_INDEXES) {
      tiersEl.append(createTierChip(state, stageIndex));
    }

    const main = el(
      'div',
      { className: 'tt-metahub-ach-card__main' },
      titleEl,
      progressRow,
      tiersEl,
    );

    // Плашка награды: для активной цели — награда следующей ступени,
    // для полностью пройденного достижения — суммарная награда за все ступени.
    const rewardGems = maxed
      ? def.rewards.reduce((sum, value) => sum + value, 0)
      : state.rewardGems;
    const rewardStageLabel =
      nextIndex !== null ? getAchievementStageLabel(nextIndex) : getAchievementStageLabel(2);
    const rewardAria = maxed
      ? tr(
          `Все награды получены: +${formatNumber(rewardGems)} кристаллов`,
          `All rewards claimed: +${formatNumber(rewardGems)} crystals`,
        )
      : tr(
          `Награда за ступень ${rewardStageLabel}: +${formatNumber(rewardGems)} кристаллов`,
          `Reward for tier ${rewardStageLabel}: +${formatNumber(rewardGems)} crystals`,
        );
    const rewardPlate = el(
      'div',
      {
        className: 'tt-metahub-ach-card__reward',
        attrs: { role: 'group', 'aria-label': rewardAria, title: rewardAria },
      },
      el('span', {
        className: 'tt-metahub-ach-card__reward-label',
        text: tr('Награда', 'Reward'),
      }),
      el(
        'span',
        { className: 'tt-metahub-ach-card__reward-value' },
        icon('gem', REWARD_ICON_SIZE),
        el('span', { text: `+${formatNumber(rewardGems)}` }),
      ),
    );

    const action = el('div', { className: 'tt-metahub-ach-card__action' });
    let button: Button3DHandle | null = null;

    if (maxed) {
      action.append(
        el(
          'span',
          {
            className: 'tt-metahub-ach-done',
            attrs: {
              role: 'note',
              'aria-label': tr(
                `Все ступени получены: ${state.claimedTiers} из ${ACHIEVEMENT_STAGE_COUNT}`,
                `All tiers claimed: ${state.claimedTiers} of ${ACHIEVEMENT_STAGE_COUNT}`,
              ),
              title: tr(
                `Получено ${state.claimedTiers} из ${ACHIEVEMENT_STAGE_COUNT}`,
                `Claimed ${state.claimedTiers} of ${ACHIEVEMENT_STAGE_COUNT}`,
              ),
            },
          },
          icon('check', DONE_ICON_SIZE),
          el('span', { text: tr('Получено', 'Claimed') }),
        ),
      );
    } else if (nextIndex !== null) {
      if (state.canClaim) {
        const nextStageLabel = getAchievementStageLabel(nextIndex);
        button = createButton3D({
          label: tr('Забрать', 'Claim'),
          scheme: 'green',
          size: 'sm',
          icon: 'gem',
          className: 'tt-metahub-ach-action-btn',
          onClick: () => handleClaim(def.id),
        });
        button.element.setAttribute(
          'aria-label',
          tr(
            `Забрать ступень ${nextStageLabel} достижения ${def.title}: +${formatNumber(state.rewardGems)} кристаллов`,
            `Claim tier ${nextStageLabel} of achievement ${def.title}: +${formatNumber(state.rewardGems)} crystals`,
          ),
        );
        button.element.title = tr(
          `Забрать награду (${nextStageLabel}): +${formatNumber(state.rewardGems)} кристаллов`,
          `Claim reward (${nextStageLabel}): +${formatNumber(state.rewardGems)} crystals`,
        );
      } else {
        const targetScreen = ACHIEVEMENT_NAV_TARGET[def.id];
        const navHint = getNavHint(targetScreen);
        button = createButton3D({
          label: tr('Перейти', 'Go to'),
          scheme: 'gold',
          size: 'sm',
          icon: 'arrow-right',
          className: 'tt-metahub-ach-action-btn',
          onClick: () => {
            if (!destroyed) {
              ctx.navigate(targetScreen);
            }
          },
        });
        button.element.setAttribute(
          'aria-label',
          tr(
            `Перейти к цели достижения ${def.title}: ${navHint}`,
            `Go to the goal of achievement ${def.title}: ${navHint}`,
          ),
        );
        button.element.title = tr(`Перейти: ${navHint}`, `Go to: ${navHint}`);
      }
      action.append(button.element);
    }

    const element = el(
      'article',
      {
        className: `tt-metahub-ach-card is-${cardState}`,
        attrs: { role: 'listitem', 'aria-label': ariaLabel, 'data-achievement': def.id },
      },
      iconWrap,
      main,
      rewardPlate,
      action,
    );
    return { element, button };
  }

  function updateSummary(progress: GameProgress): void {
    const overall = getAchievementOverallProgress(progress);
    const claimableCount = getClaimableAchievementTiers(progress).length;
    const percent =
      overall.totalTiers > 0
        ? clamp((overall.claimedTiers / overall.totalTiers) * MAX_PERCENT, 0, MAX_PERCENT)
        : 0;

    summaryValueEl.textContent = `${overall.claimedTiers} / ${overall.totalTiers}`;
    summaryFill.style.width = `${percent.toFixed(1)}%`;
    summaryBar.setAttribute('aria-valuemax', String(overall.totalTiers));
    summaryBar.setAttribute('aria-valuenow', String(overall.claimedTiers));
    summaryBar.setAttribute(
      'aria-valuetext',
      tr(
        `Забрано ${overall.claimedTiers} из ${overall.totalTiers} ступеней`,
        `Claimed ${overall.claimedTiers} of ${overall.totalTiers} tiers`,
      ),
    );

    clear(summaryBadgeEl);
    if (claimableCount > 0) {
      summaryBadgeEl.className = 'tt-metahub-ach-summary__badge is-ready';
      summaryBadgeEl.append(
        icon('gift', SUMMARY_BADGE_ICON_SIZE),
        el('span', {
          text: tr(`Готово: ${claimableCount}`, `Ready: ${claimableCount}`),
        }),
        summaryDot.element,
      );
      const readyLabel = tr(
        `Можно забрать наград: ${claimableCount}`,
        `Rewards available to claim: ${claimableCount}`,
      );
      summaryBadgeEl.setAttribute('aria-label', readyLabel);
      summaryBadgeEl.title = readyLabel;
      summaryDot.setVisible(true);
    } else {
      summaryBadgeEl.className = 'tt-metahub-ach-summary__badge';
      summaryBadgeEl.append(
        icon('check', SUMMARY_BADGE_ICON_SIZE),
        el('span', {
          text: tr(
            `Макс: ${overall.completedAchievements} / ${overall.totalAchievements}`,
            `Max: ${overall.completedAchievements} / ${overall.totalAchievements}`,
          ),
        }),
      );
      const completedLabel = tr(
        `Пройдено достижений полностью: ${overall.completedAchievements} из ${overall.totalAchievements}`,
        `Achievements fully completed: ${overall.completedAchievements} of ${overall.totalAchievements}`,
      );
      summaryBadgeEl.setAttribute('aria-label', completedLabel);
      summaryBadgeEl.title = completedLabel;
      summaryDot.setVisible(false);
    }
  }

  function renderList(progress: GameProgress): void {
    const prevScrollTop = listEl.scrollTop;
    for (const button of cardButtons) {
      button.destroy();
    }
    cardButtons = [];
    clear(listEl);

    // Достижения идут по категориям в каноническом порядке (combat -> survival).
    for (const category of CATEGORY_ORDER) {
      for (const def of ACHIEVEMENT_TIER_DEFS) {
        if (def.category !== category) {
          continue;
        }
        const { element, button } = createAchievementCard(
          getAchievementTierState(progress, def.id),
        );
        if (button) {
          cardButtons.push(button);
        }
        listEl.append(element);
      }
    }

    listEl.scrollTop = prevScrollTop;
  }

  function applyProgress(progress: GameProgress): void {
    updateSummary(progress);
    renderList(progress);
  }

  applyProgress(lastProgress);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    applyProgress(state.progress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      for (const button of cardButtons) {
        button.destroy();
      }
      cardButtons = [];
      summaryDot.destroy();
      root.remove();
    },
  };
}
