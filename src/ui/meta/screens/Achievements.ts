// Экран «Достижения» (S9): 10 многоуровневых достижений × 3 ступени
// (Бронза / Серебро / Золото), сгруппированных по категориям, с клеймом
// кристаллов через MetaStore и живым обновлением по подписке.

import {
  clear,
  createButton3D,
  createCurrencyPill,
  createNotificationDot,
  el,
  formatNumber,
  icon,
} from '../index';
import type {
  Button3DHandle,
  CurrencyPillHandle,
  IconName,
  NotificationDotHandle,
} from '../index';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import {
  ACHIEVEMENT_STAGE_COUNT,
  ACHIEVEMENT_TIER_CATEGORY_LABELS,
  ACHIEVEMENT_TIER_DEFS,
  ACHIEVEMENT_TIER_ROMANS,
  getAchievementStageLabel,
  getAchievementTierDef,
} from '../../../meta/config/achievementsTiers.ts';
import type {
  AchievementStageIndex,
  AchievementTierCategory,
} from '../../../meta/config/achievementsTiers.ts';
import {
  getAchievementOverallProgress,
  getAchievementTierState,
  getClaimableAchievementTiers,
} from '../../../meta/logic/achievementsTiers.ts';
import type { AchievementTierState } from '../../../meta/logic/achievementsTiers.ts';
import type { AchievementTierId, GameProgress } from '../../../meta/types.ts';

const STYLE_ID = 'tt-s9-achievements-styles';
const SCREEN_TITLE = 'ДОСТИЖЕНИЯ';
const BACK_SCREEN = 'hub';

/** Канонический порядок категорий для секций экрана. */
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

/** CSS-ключи цвета ступени по индексу. */
const TIER_CLASS_KEYS: Readonly<Record<AchievementStageIndex, string>> = {
  0: 'bronze',
  1: 'silver',
  2: 'gold',
};

/** Иконки 10 достижений из существующего набора ICON_NAMES. */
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

const ACHIEVEMENTS_CSS = `
.tt-ach-screen { gap: 8px; }
.tt-ach-topbar__right { margin-left: auto; flex: 0 0 auto; }
.tt-ach-title { white-space: nowrap; }

.tt-ach-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-ach-summary__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
}
.tt-ach-summary__icon svg { display: block; width: 100%; height: 100%; }
.tt-ach-summary__main { display: flex; flex-direction: column; gap: 5px; flex: 1 1 auto; min-width: 0; }
.tt-ach-summary__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.tt-ach-summary__text {
  overflow: hidden;
  color: var(--tt-text-soft);
  font-size: 12px;
  font-weight: 800;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-ach-summary .tt-progress { height: 8px; }
.tt-ach-summary__badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  padding: 5px 10px;
  border: 1px solid var(--tt-panel-border);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.58);
  color: var(--tt-text-muted);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
}
.tt-ach-summary__badge .tt-icon { display: block; width: 14px; height: 14px; }
.tt-ach-summary__badge .tt-dot { top: -6px; right: -5px; width: 12px; height: 12px; }
.tt-ach-summary__badge.is-ready {
  border-color: rgba(163, 230, 53, 0.7);
  background: rgba(63, 98, 18, 0.68);
  color: #ecfccb;
  box-shadow: 0 0 12px rgba(163, 230, 53, 0.28);
}

.tt-ach-content {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
}
.tt-ach-section { display: flex; flex-direction: column; gap: 6px; flex: 0 0 auto; }
.tt-ach-section__head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 2px 2px 0;
}
.tt-ach-section__title {
  margin: 0;
  color: var(--tt-text);
  font-size: 13px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.5);
  white-space: nowrap;
}
.tt-ach-section__line {
  flex: 1 1 auto;
  height: 1px;
  min-width: 12px;
  background: linear-gradient(90deg, rgba(196, 181, 253, 0.42), rgba(196, 181, 253, 0));
}
.tt-ach-section__count {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  padding: 2px 8px;
  border: 1px solid rgba(196, 181, 253, 0.22);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.5);
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 800;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tt-ach-section__list { display: flex; flex-direction: column; gap: 6px; }

.tt-ach-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px 12px;
  flex: 0 0 auto;
  padding: 10px 12px;
}
.tt-ach-card.is-ready {
  border-color: rgba(163, 230, 53, 0.65);
  box-shadow:
    0 0 0 2px rgba(163, 230, 53, 0.14),
    0 6px 14px rgba(8, 3, 28, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.tt-ach-card.is-maxed {
  border-color: rgba(253, 224, 71, 0.42);
  background:
    linear-gradient(180deg, rgba(253, 224, 71, 0.08), rgba(255, 255, 255, 0.02)),
    var(--tt-card);
}
.tt-ach-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 50px;
  height: 50px;
  border: 1px solid rgba(253, 224, 71, 0.45);
  border-radius: 50%;
  background: radial-gradient(circle at 50% 30%, rgba(255, 255, 255, 0.18), rgba(15, 8, 40, 0.5));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    0 3px 8px rgba(8, 3, 28, 0.35);
}
.tt-ach-card__icon svg { display: block; width: 28px; height: 28px; }
.tt-ach-card.is-ready .tt-ach-card__icon {
  border-color: rgba(163, 230, 53, 0.7);
  box-shadow:
    0 0 14px rgba(163, 230, 53, 0.3),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
}
.tt-ach-card.is-maxed .tt-ach-card__icon {
  border-color: rgba(253, 224, 71, 0.72);
  box-shadow:
    0 0 12px rgba(253, 224, 71, 0.24),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
}

.tt-ach-card__main { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.tt-ach-card__head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0; }
.tt-ach-card__title {
  margin: 0;
  max-width: 100%;
  overflow: hidden;
  color: var(--tt-text);
  font-size: 15px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.02em;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.5);
}
.tt-ach-card__desc {
  margin: 0;
  color: var(--tt-text-soft);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
}
.tt-ach-ready,
.tt-ach-max {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  padding: 2px 7px;
  border-radius: var(--tt-radius-pill);
  font-size: 9px;
  font-weight: 800;
  line-height: 1.3;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  white-space: nowrap;
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.35);
}
.tt-ach-ready {
  background: linear-gradient(180deg, #bef264, #65a30d);
  color: #1a2e05;
  box-shadow: 0 0 10px rgba(163, 230, 53, 0.3);
}
.tt-ach-max {
  background: linear-gradient(180deg, #fde047, #eab308);
  color: #3b2004;
  box-shadow: 0 1px 0 #a16207;
}
.tt-ach-ready svg,
.tt-ach-max svg { display: block; width: 11px; height: 11px; }

.tt-ach-card__progress { display: flex; align-items: center; gap: 8px; min-width: 0; }
.tt-ach-card__progress .tt-progress { flex: 1 1 auto; min-width: 40px; height: 9px; }
.tt-ach-card__count {
  flex: 0 0 auto;
  min-width: 44px;
  color: var(--tt-text-soft);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}
.tt-ach-card.is-ready .tt-ach-card__count { color: #fef08a; }
.tt-ach-card.is-maxed .tt-ach-card__count { color: #bef264; }

.tt-ach-card__tiers {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  width: 100%;
  max-width: 330px;
  min-width: 0;
}
.tt-ach-tier {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 0;
  padding: 3px 6px;
  overflow: hidden;
  border: 1px solid rgba(196, 181, 253, 0.2);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.42);
  color: #9789c4;
  font-size: 10px;
  font-weight: 800;
  line-height: 1.15;
  white-space: nowrap;
}
.tt-ach-tier__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  font-size: 8.5px;
  font-weight: 800;
  line-height: 1;
}
.tt-ach-tier__mark svg { display: block; width: 10px; height: 10px; }
.tt-ach-tier__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tt-ach-tier.is-claimed {
  border-color: rgba(163, 230, 53, 0.5);
  background: rgba(63, 98, 18, 0.46);
  color: #ecfccb;
}
.tt-ach-tier.is-claimed .tt-ach-tier__mark { background: #a3e635; color: #365314; }
.tt-ach-tier.is-ready {
  border-color: rgba(253, 224, 71, 0.85);
  background: linear-gradient(180deg, rgba(253, 224, 71, 0.28), rgba(234, 179, 8, 0.14));
  color: #fef9c3;
  box-shadow: 0 0 10px rgba(253, 224, 71, 0.24);
}
.tt-ach-tier.is-ready .tt-ach-tier__mark { background: #fde047; color: #3b2004; }
.tt-ach-tier.is-current {
  border-color: rgba(196, 181, 253, 0.55);
  background: rgba(76, 42, 156, 0.42);
  color: var(--tt-text-soft);
}
.tt-ach-tier.is-locked { opacity: 0.85; }
.tt-ach-tier--bronze.is-current .tt-ach-tier__mark { background: rgba(217, 119, 6, 0.5); color: #fff7ed; }
.tt-ach-tier--silver.is-current .tt-ach-tier__mark { background: rgba(148, 163, 184, 0.5); color: #f8fafc; }
.tt-ach-tier--gold.is-current .tt-ach-tier__mark { background: rgba(250, 204, 21, 0.55); color: #3b2004; }

.tt-ach-card__side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  flex: 0 0 auto;
  min-width: 136px;
}
.tt-ach-reward {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px 3px 5px;
  border: 1px solid rgba(232, 121, 249, 0.42);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.55);
  color: #fae8ff;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
}
.tt-ach-reward svg { display: block; width: 16px; height: 16px; }
.tt-ach-card__action { display: flex; justify-content: flex-end; width: 100%; }
.tt-ach-card__action .tt-btn { min-width: 124px; }
.tt-ach-done {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 34px;
  padding: 4px 12px;
  border: 1px solid rgba(163, 230, 53, 0.4);
  border-radius: 12px;
  background: rgba(63, 98, 18, 0.42);
  color: #d9f99d;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}
.tt-ach-done svg { display: block; width: 14px; height: 14px; }

@media (max-width: 720px) {
  .tt-ach-card__side { min-width: 120px; }
  .tt-ach-card__action .tt-btn { min-width: 112px; }
}

@media (max-height: 460px) {
  .tt-ach-screen { gap: 6px; }
  .tt-ach-summary { gap: 7px; padding: 3px 8px; }
  .tt-ach-summary__icon { width: 24px; height: 24px; }
  .tt-ach-summary__main { gap: 3px; }
  .tt-ach-summary__text { font-size: 11px; }
  .tt-ach-summary__badge { padding: 3px 8px; font-size: 10px; }
  .tt-ach-content { gap: 7px; }
  .tt-ach-section { gap: 4px; }
  .tt-ach-section__title { font-size: 11px; }
  .tt-ach-section__list { gap: 4px; }
  .tt-ach-card { gap: 6px 9px; padding: 6px 8px; }
  .tt-ach-card__icon { width: 38px; height: 38px; }
  .tt-ach-card__icon svg { width: 22px; height: 22px; }
  .tt-ach-card__main { gap: 3px; }
  .tt-ach-card__title { font-size: 13px; }
  .tt-ach-card__desc { font-size: 11px; line-height: 1.25; }
  .tt-ach-card__tiers { max-width: 300px; gap: 3px; }
  .tt-ach-tier { padding: 2px 4px; font-size: 9px; }
  .tt-ach-tier__mark { width: 13px; height: 13px; font-size: 8px; }
  .tt-ach-card__side { min-width: 112px; gap: 4px; }
  .tt-ach-reward { padding: 2px 7px 2px 4px; font-size: 10px; }
  .tt-ach-reward svg { width: 14px; height: 14px; }
  .tt-ach-card__action .tt-btn { min-width: 104px; }
  .tt-ach-done { min-height: 28px; padding: 3px 10px; font-size: 10px; }
}

@media (max-width: 560px) {
  .tt-ach-card {
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
  }
  .tt-ach-card__side {
    grid-column: 1 / -1;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-width: 0;
  }
  .tt-ach-card__action { width: auto; }
  .tt-ach-card__action .tt-btn { min-width: 118px; }
  .tt-ach-card__tiers { max-width: 100%; }
}

@media (max-width: 420px) {
  .tt-ach-title { font-size: 17px; }
  .tt-ach-summary { gap: 6px; }
  .tt-ach-summary__text { font-size: 11px; }
  .tt-ach-summary__badge { padding: 4px 7px; font-size: 10px; }
  .tt-ach-card { padding: 8px 9px; gap: 6px 8px; }
  .tt-ach-card__icon { width: 40px; height: 40px; }
  .tt-ach-card__icon svg { width: 23px; height: 23px; }
  .tt-ach-card__title { font-size: 13px; }
  .tt-ach-tier { padding: 2px 3px; font-size: 9px; gap: 3px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-ach-summary .tt-progress__fill { transition: none; }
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
    return `Ступень ${label}: получена`;
  }
  if (visual === 'ready') {
    return `Ступень ${label}: доступна к получению, +${formatNumber(reward)} кристаллов`;
  }
  if (visual === 'current') {
    return `Ступень ${label}: следующая цель — ${formatNumber(threshold)} (${def.metricLabel}), награда +${formatNumber(reward)} кристаллов`;
  }
  return `Ступень ${label}: заблокирована, цель — ${formatNumber(threshold)} (${def.metricLabel})`;
}

function getCardAriaLabel(state: AchievementTierState): string {
  const def = state.def;
  const base = `Достижение «${def.title}», ${def.metricLabel}. Забрано ступеней: ${state.claimedTiers} из ${ACHIEVEMENT_STAGE_COUNT}.`;
  if (state.isMaxed) {
    return `${base} Все ступени получены.`;
  }
  const nextIndex = state.nextTierIndex;
  const target = state.target;
  if (nextIndex === null || target === null) {
    return base;
  }
  const stage = getAchievementStageLabel(nextIndex);
  if (state.canClaim) {
    return `${base} Ступень ${stage} готова к получению: +${formatNumber(state.rewardGems)} кристаллов.`;
  }
  return `${base} Следующая ступень ${stage}: ${formatNumber(state.value)} из ${formatNumber(target)}.`;
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  ensureAchievementsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let cardButtons: Button3DHandle[] = [];

  // --- Верхняя панель --------------------------------------------------------

  const backButton = createButton3D({
    label: 'Назад',
    scheme: 'neutral',
    size: 'sm',
    icon: 'back',
    onClick: () => ctx.navigate(BACK_SCREEN),
  });
  const gemsPill: CurrencyPillHandle = createCurrencyPill({ kind: 'gems', value: lastProgress.gems });

  const topbar = el(
    'header',
    { className: 'tt-topbar' },
    el(
      'div',
      { className: 'tt-topbar__group' },
      backButton.element,
      el('h1', { className: 'tt-title tt-ach-title', text: SCREEN_TITLE }),
    ),
    el(
      'div',
      { className: 'tt-topbar__group tt-topbar__group--right tt-ach-topbar__right' },
      gemsPill.element,
    ),
  );

  // --- Общий прогресс и бейдж готовых наград ---------------------------------

  const summaryIconWrap = el(
    'span',
    { className: 'tt-ach-summary__icon', attrs: { 'aria-hidden': 'true' } },
    icon('achievement', 32),
  );
  const summaryTextEl = el('span', { className: 'tt-ach-summary__text' });
  const summaryFill = el('div', { className: 'tt-progress__fill' });
  const summaryBar = el(
    'div',
    {
      className: 'tt-progress',
      attrs: {
        role: 'progressbar',
        'aria-label': 'Общий прогресс достижений',
        'aria-valuemin': '0',
        'aria-valuemax': '1',
        'aria-valuenow': '0',
      },
    },
    summaryFill,
  );
  const summaryBadgeEl = el('span', { className: 'tt-ach-summary__badge' });
  const summaryDot: NotificationDotHandle = createNotificationDot({ visible: false });

  const summary = el(
    'section',
    {
      className: 'tt-panel tt-panel--tight tt-ach-summary',
      attrs: { 'aria-label': 'Общий прогресс достижений' },
    },
    summaryIconWrap,
    el(
      'div',
      { className: 'tt-ach-summary__main' },
      el(
        'div',
        { className: 'tt-ach-summary__row' },
        el('span', { className: 'tt-label', text: 'Общий прогресс' }),
        summaryTextEl,
      ),
      summaryBar,
    ),
    summaryBadgeEl,
  );

  // --- Скроллируемый список по категориям ------------------------------------

  const contentEl = el('div', {
    className: 'tt-scroll-y tt-ach-content',
    attrs: { 'aria-label': 'Список достижений по категориям' },
  });
  const liveStatusEl = el('div', {
    className: 'tt-sr-only',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });

  const root = el(
    'div',
    { className: 'tt-screen tt-ach-screen', attrs: { 'data-screen': 'achievements' } },
    topbar,
    summary,
    contentEl,
    liveStatusEl,
  );
  container.append(root);

  // --- Логика экрана ---------------------------------------------------------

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
    const message = `Получено ${formatNumber(gems)} кристаллов`;
    liveStatusEl.textContent = `${message}: «${def?.title ?? id}»`;
    ctx.toast(message);
  }

  function createTierChip(state: AchievementTierState, stageIndex: AchievementStageIndex): HTMLElement {
    const def = state.def;
    const visual = getTierVisualState(state, stageIndex);
    const label = getAchievementStageLabel(stageIndex);
    const ariaLabel = getTierAriaLabel(state, stageIndex);
    const mark = el('span', {
      className: 'tt-ach-tier__mark',
      attrs: { 'aria-hidden': 'true' },
    });
    if (visual === 'claimed') {
      mark.append(icon('check', 11));
    } else if (visual === 'locked') {
      mark.append(icon('lock', 10));
    } else {
      mark.append(el('span', { text: ACHIEVEMENT_TIER_ROMANS[stageIndex] }));
    }
    return el(
      'span',
      {
        className: `tt-ach-tier tt-ach-tier--${TIER_CLASS_KEYS[stageIndex]} is-${visual}`,
        attrs: {
          role: 'listitem',
          'aria-label': ariaLabel,
          title: `${ariaLabel}. Награда: +${formatNumber(def.rewards[stageIndex])} кристаллов`,
        },
      },
      mark,
      el('span', { className: 'tt-ach-tier__label', text: label }),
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
      ? 100
      : target !== null && target > 0
        ? clamp((state.value / target) * 100, 0, 100)
        : 0;
    const ariaLabel = getCardAriaLabel(state);

    const iconWrap = el(
      'div',
      { className: 'tt-ach-card__icon', attrs: { 'aria-hidden': 'true' } },
      icon(ACHIEVEMENT_ICONS[def.id], 28),
    );

    const head = el('div', { className: 'tt-ach-card__head' });
    head.append(el('h3', { className: 'tt-ach-card__title', text: def.title }));
    if (state.canClaim) {
      head.append(
        el(
          'span',
          { className: 'tt-ach-ready' },
          icon('gift', 11),
          el('span', { text: 'Готово!' }),
        ),
      );
    }
    if (maxed) {
      head.append(
        el(
          'span',
          { className: 'tt-ach-max' },
          icon('check', 11),
          el('span', { text: 'МАКС' }),
        ),
      );
    }

    const desc = el('p', { className: 'tt-ach-card__desc', text: def.metricLabel });

    const bar = el(
      'div',
      {
        className: `tt-progress${maxed || state.canClaim ? ' tt-progress--gold' : ''}`,
        attrs: {
          role: 'progressbar',
          'aria-label': `Прогресс достижения «${def.title}»`,
          'aria-valuemin': '0',
          'aria-valuemax': maxed ? '100' : String(target ?? 0),
          'aria-valuenow': maxed ? '100' : String(clamp(state.value, 0, target ?? 0)),
          'aria-valuetext': maxed
            ? `${formatNumber(state.value)} — все ступени получены`
            : `${formatNumber(state.value)} из ${formatNumber(target ?? 0)}`,
        },
      },
      el('div', { className: 'tt-progress__fill', style: { width: `${percent.toFixed(1)}%` } }),
    );
    const countEl = el('span', {
      className: 'tt-ach-card__count',
      text: maxed ? formatNumber(state.value) : `${formatNumber(state.value)} / ${formatNumber(target ?? 0)}`,
    });
    const progressRow = el('div', { className: 'tt-ach-card__progress' }, bar, countEl);

    const tiersEl = el('div', {
      className: 'tt-ach-card__tiers',
      attrs: { role: 'list', 'aria-label': `Ступени достижения «${def.title}»` },
    });
    for (const stageIndex of STAGE_INDEXES) {
      tiersEl.append(createTierChip(state, stageIndex));
    }

    const main = el(
      'div',
      { className: 'tt-ach-card__main' },
      head,
      desc,
      progressRow,
      tiersEl,
    );

    const side = el('div', { className: 'tt-ach-card__side' });
    let button: Button3DHandle | null = null;

    if (maxed) {
      side.append(
        el(
          'span',
          { className: 'tt-ach-done' },
          icon('check', 14),
          el('span', { text: `Получено ${state.claimedTiers} / ${ACHIEVEMENT_STAGE_COUNT}` }),
        ),
      );
    } else if (nextIndex !== null && target !== null) {
      const nextStageLabel = getAchievementStageLabel(nextIndex);
      const rewardChip = el(
        'span',
        {
          className: 'tt-ach-reward',
          attrs: {
            'aria-label': `Награда за ступень ${nextStageLabel}: +${formatNumber(state.rewardGems)} кристаллов`,
            title: `Награда за ступень ${nextStageLabel}: +${formatNumber(state.rewardGems)} кристаллов`,
          },
        },
        icon('gem', 16),
        el('span', { text: `+${formatNumber(state.rewardGems)}` }),
      );

      button = createButton3D({
        label: `Забрать ${formatNumber(state.rewardGems)}`,
        scheme: 'green',
        size: 'sm',
        icon: state.canClaim ? 'gem' : 'lock',
        disabled: !state.canClaim,
        onClick: () => handleClaim(def.id),
      });
      if (state.canClaim) {
        button.element.setAttribute(
          'aria-label',
          `Забрать ступень ${nextStageLabel} достижения «${def.title}»: +${formatNumber(state.rewardGems)} кристаллов`,
        );
        button.element.title = `Забрать награду: ${nextStageLabel} — +${formatNumber(state.rewardGems)} кристаллов`;
      } else {
        button.element.setAttribute(
          'aria-label',
          `Награда за ступень ${nextStageLabel} достижения «${def.title}» пока недоступна: ${formatNumber(state.value)} из ${formatNumber(target)}`,
        );
        button.element.title = `Сначала наберите ${formatNumber(target)} (сейчас ${formatNumber(state.value)})`;
      }

      const actionEl = el('div', { className: 'tt-ach-card__action' }, button.element);
      side.append(rewardChip, actionEl);
    }

    const element = el(
      'article',
      {
        className: `tt-card tt-ach-card is-${cardState}`,
        attrs: { role: 'listitem', 'aria-label': ariaLabel, 'data-achievement': def.id },
      },
      iconWrap,
      main,
      side,
    );
    return { element, button };
  }

  function updateSummary(progress: GameProgress): void {
    const overall = getAchievementOverallProgress(progress);
    const claimableCount = getClaimableAchievementTiers(progress).length;
    const percent =
      overall.totalTiers > 0 ? clamp((overall.claimedTiers / overall.totalTiers) * 100, 0, 100) : 0;

    summaryTextEl.textContent = `Забрано ${overall.claimedTiers} из ${overall.totalTiers} ступеней`;
    summaryFill.style.width = `${percent.toFixed(1)}%`;
    summaryBar.setAttribute('aria-valuemax', String(overall.totalTiers));
    summaryBar.setAttribute('aria-valuenow', String(overall.claimedTiers));
    summaryBar.setAttribute(
      'aria-valuetext',
      `Забрано ${overall.claimedTiers} из ${overall.totalTiers} ступеней`,
    );

    clear(summaryBadgeEl);
    if (claimableCount > 0) {
      summaryBadgeEl.className = 'tt-ach-summary__badge is-ready';
      summaryBadgeEl.append(
        icon('gift', 14),
        el('span', { text: `Готово: ${claimableCount}` }),
        summaryDot.element,
      );
      summaryBadgeEl.title = `Можно забрать наград: ${claimableCount}`;
      summaryDot.setVisible(true);
    } else {
      summaryBadgeEl.className = 'tt-ach-summary__badge';
      summaryBadgeEl.append(
        icon('check', 14),
        el('span', {
          text: `Макс: ${overall.completedAchievements} / ${overall.totalAchievements}`,
        }),
      );
      summaryBadgeEl.title = `Пройдено достижений полностью: ${overall.completedAchievements} из ${overall.totalAchievements}`;
      summaryDot.setVisible(false);
    }
  }

  function renderSections(progress: GameProgress): void {
    const prevScrollTop = contentEl.scrollTop;
    for (const button of cardButtons) {
      button.destroy();
    }
    cardButtons = [];
    clear(contentEl);

    for (const category of CATEGORY_ORDER) {
      const defs = ACHIEVEMENT_TIER_DEFS.filter((def) => def.category === category);
      if (defs.length === 0) {
        continue;
      }
      const categoryLabel = ACHIEVEMENT_TIER_CATEGORY_LABELS[category];
      const states = defs.map((def) => getAchievementTierState(progress, def.id));
      const claimedInCategory = states.reduce((sum, state) => sum + state.claimedTiers, 0);
      const totalInCategory = defs.length * ACHIEVEMENT_STAGE_COUNT;

      const sectionTitleId = `tt-ach-cat-${category}`;
      const sectionHead = el(
        'div',
        { className: 'tt-ach-section__head' },
        el('h2', {
          className: 'tt-ach-section__title',
          text: categoryLabel,
          attrs: { id: sectionTitleId },
        }),
        el('span', { className: 'tt-ach-section__line', attrs: { 'aria-hidden': 'true' } }),
        el('span', {
          className: 'tt-ach-section__count',
          text: `${claimedInCategory} / ${totalInCategory}`,
          attrs: {
            'aria-label': `Забрано ступеней в категории «${categoryLabel}»: ${claimedInCategory} из ${totalInCategory}`,
          },
        }),
      );

      const listEl = el('div', {
        className: 'tt-ach-section__list',
        attrs: { role: 'list', 'aria-label': `Достижения категории «${categoryLabel}»` },
      });
      for (const state of states) {
        const { element, button } = createAchievementCard(state);
        if (button) {
          cardButtons.push(button);
        }
        listEl.append(element);
      }

      const section = el(
        'section',
        { className: 'tt-ach-section', attrs: { 'aria-labelledby': sectionTitleId } },
        sectionHead,
        listEl,
      );
      contentEl.append(section);
    }

    contentEl.scrollTop = prevScrollTop;
  }

  function applyProgress(progress: GameProgress): void {
    gemsPill.setValue(progress.gems);
    updateSummary(progress);
    renderSections(progress);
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
      backButton.destroy();
      gemsPill.destroy();
      summaryDot.destroy();
      root.remove();
    },
  };
};
