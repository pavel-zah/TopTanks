// Экран «Шкала прогресса» (S10): верхняя панель с уровнем/XP и валютами,
// горизонтальная лента наград уровней 1..N с получением и автопрокруткой.

import {
  clear,
  createButton3D,
  createCurrencyPill,
  el,
  formatNumber,
  icon,
} from '../index';
import type { Button3DHandle, CurrencyPillHandle, IconName } from '../index';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import { CHEST_LOOT_CARDS, PLAYER_PROGRESS_REWARDS } from '../../../meta/config/index.ts';
import type { ProgressReward } from '../../../meta/config/index.ts';
import {
  getClaimableProgressLevels,
  getPlayerLevelProgress,
  getProgressRewardState,
} from '../../../meta/logic/progression.ts';
import type { ProgressRewardState } from '../../../meta/logic/progression.ts';
import type { GameProgress } from '../../../meta/types.ts';

const STYLE_ID = 'tt-s10-progress-styles';
const SCREEN_TITLE = 'ПРОГРЕСС';
const BACK_SCREEN = 'hub';
const HINT_DURATION_MS = 2200;
const DEFAULT_MIN_REWARD_LEVEL = 1;

const MIN_REWARD_LEVEL = PLAYER_PROGRESS_REWARDS[0]?.level ?? DEFAULT_MIN_REWARD_LEVEL;
const MAX_REWARD_LEVEL =
  PLAYER_PROGRESS_REWARDS[PLAYER_PROGRESS_REWARDS.length - 1]?.level ?? DEFAULT_MIN_REWARD_LEVEL;

const TIER_ROMAN: Readonly<Record<number, string>> = {
  1: 'I',
  2: 'II',
};

const REWARD_KIND_ICON: Readonly<Record<ProgressReward['kind'], IconName>> = {
  coins: 'coin',
  gems: 'gem',
  parts: 'parts',
  chest: 'chest',
  unlock_tier: 'crown',
};

const REWARD_KIND_SUBLABEL: Readonly<Record<ProgressReward['kind'], string>> = {
  coins: 'Монеты на апгрейды',
  gems: 'Кристаллы на сундуки',
  parts: 'Шестерёнки для оружия',
  chest: `Сундук · ${CHEST_LOOT_CARDS} награды`,
  unlock_tier: '',
};

const STATE_TITLE: Readonly<Record<ProgressRewardState, string>> = {
  claimed: 'Получено',
  available: 'Доступно',
  locked: 'Закрыто',
};

const STATE_ICON: Readonly<Record<ProgressRewardState, IconName>> = {
  claimed: 'check',
  available: 'gift',
  locked: 'lock',
};

const PROGRESS_CSS = `
.tt-road-topbar__right { margin-left: auto; flex: 0 0 auto; }
.tt-road-title { white-space: nowrap; }

.tt-road-xp {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 38px;
  padding: 4px 12px 4px 6px;
  border: 1px solid var(--tt-panel-border);
  border-radius: var(--tt-radius-pill);
  background: linear-gradient(180deg, rgba(24, 12, 58, 0.78), rgba(14, 7, 36, 0.86));
  box-shadow: 0 2px 6px rgba(5, 2, 20, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.14);
  color: var(--tt-text);
  user-select: none;
  -webkit-user-select: none;
}
.tt-road-xp__star { display: inline-flex; width: 26px; height: 26px; flex: 0 0 auto; }
.tt-road-xp__star svg { display: block; width: 100%; height: 100%; }
.tt-road-xp__info { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.tt-road-xp__level {
  color: #fef3c7;
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
}
.tt-road-xp .tt-progress { width: 86px; height: 8px; }

.tt-road-pills { display: flex; align-items: center; gap: 6px; }

.tt-road-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-road-head__info { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.tt-road-head__sub {
  overflow: hidden;
  color: var(--tt-text-muted);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-road-count {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  padding: 4px 10px;
  border: 1px solid var(--tt-panel-border);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.58);
  color: var(--tt-text-soft);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
}
.tt-road-count .tt-icon { display: block; width: 14px; height: 14px; }
.tt-road-count.is-ready {
  border-color: rgba(163, 230, 53, 0.7);
  background: rgba(63, 98, 18, 0.68);
  color: #ecfccb;
  box-shadow: 0 0 12px rgba(163, 230, 53, 0.28);
}

.tt-road-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  padding: 8px 8px 4px;
  overflow: hidden;
}
.tt-road-viewport {
  flex: 1 1 auto;
  min-height: 0;
  align-items: center;
  padding: 6px 8px 8px;
  scroll-padding-left: 8px;
  scroll-padding-right: 8px;
}
.tt-road-viewport:focus-visible {
  outline: 3px solid #fef08a;
  outline-offset: -3px;
  border-radius: var(--tt-radius-md);
}

.tt-road-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  flex: 0 0 158px;
  width: 158px;
  height: clamp(232px, 34vh, 284px);
  padding: 9px 10px 10px;
  border: 2px solid rgba(196, 181, 253, 0.22);
  border-radius: 16px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.02)),
    rgba(35, 18, 80, 0.86);
  box-shadow:
    0 5px 12px rgba(8, 3, 28, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
  text-align: center;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.tt-road-card.is-claimed {
  border-color: rgba(163, 230, 53, 0.32);
  background:
    linear-gradient(180deg, rgba(163, 230, 53, 0.08), rgba(255, 255, 255, 0.02)),
    rgba(30, 18, 72, 0.82);
}
.tt-road-card.is-available {
  border-color: rgba(163, 230, 53, 0.78);
  background:
    linear-gradient(180deg, rgba(163, 230, 53, 0.16), rgba(255, 255, 255, 0.02)),
    rgba(32, 24, 74, 0.9);
  box-shadow:
    0 0 0 2px rgba(163, 230, 53, 0.16),
    0 7px 16px rgba(8, 3, 28, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
}
.tt-road-card.is-current {
  border-color: #fde047;
  box-shadow:
    0 0 0 2px rgba(253, 224, 71, 0.32),
    0 8px 18px rgba(8, 3, 28, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.tt-road-card.is-locked {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.01)),
    rgba(26, 14, 62, 0.8);
}

.tt-road-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  min-height: 20px;
}
.tt-road-card__level {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.62);
  color: var(--tt-text-soft);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
}
.tt-road-card.is-current .tt-road-card__level {
  border-color: rgba(253, 224, 71, 0.65);
  color: #fef3c7;
}
.tt-road-card__now {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: var(--tt-radius-pill);
  background: linear-gradient(180deg, #fde047, #eab308);
  color: #3b2004;
  font-size: 9px;
  font-weight: 800;
  line-height: 1.4;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  white-space: nowrap;
  box-shadow: 0 1px 0 #a16207;
}
.tt-road-card__state {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  flex: 0 0 auto;
  color: var(--tt-text-muted);
}
.tt-road-card__state svg { display: block; width: 14px; height: 14px; }
.tt-road-card__state.is-claimed { color: #bef264; }
.tt-road-card__state.is-available { color: #a3e635; }
.tt-road-card__state.is-locked { color: #a78bfa; }

.tt-road-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 54px;
  height: 54px;
  margin: 2px auto 0;
  border: 1px solid rgba(196, 181, 253, 0.28);
  border-radius: 16px;
  background: radial-gradient(circle at 50% 32%, rgba(255, 255, 255, 0.18), rgba(15, 8, 40, 0.4));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.tt-road-card__icon svg { display: block; width: 34px; height: 34px; }
.tt-road-card--coins .tt-road-card__icon { border-color: rgba(251, 191, 36, 0.55); }
.tt-road-card--parts .tt-road-card__icon { border-color: rgba(148, 163, 184, 0.55); }
.tt-road-card--gems .tt-road-card__icon { border-color: rgba(232, 121, 249, 0.55); }
.tt-road-card--chest .tt-road-card__icon { border-color: rgba(251, 146, 60, 0.6); }
.tt-road-card--unlock_tier .tt-road-card__icon { border-color: rgba(253, 224, 71, 0.6); }
.tt-road-card.is-claimed .tt-road-card__icon { opacity: 0.82; }
.tt-road-card.is-locked .tt-road-card__icon {
  filter: saturate(0.55) brightness(0.82);
  opacity: 0.85;
}

.tt-road-card__label {
  color: var(--tt-text);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.tt-road-card.is-locked .tt-road-card__label { color: var(--tt-text-muted); }
.tt-road-card__sub {
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 700;
  line-height: 1.25;
}
.tt-road-card__footer {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  margin-top: auto;
  padding-top: 4px;
  min-height: 34px;
}
.tt-road-card__footer .tt-btn { width: 100%; }

.tt-road-status {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 30px;
  padding: 4px 8px;
  border: 1px dashed rgba(196, 181, 253, 0.3);
  border-radius: 12px;
  color: var(--tt-text-muted);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.tt-road-status svg { display: block; width: 14px; height: 14px; }
.tt-road-status.is-claimed {
  border-style: solid;
  border-color: rgba(163, 230, 53, 0.35);
  background: rgba(63, 98, 18, 0.35);
  color: #d9f99d;
}
.tt-road-status.is-locked {
  border-color: rgba(196, 181, 253, 0.22);
  color: #a78bfa;
}

.tt-road-hint {
  position: absolute;
  left: 50%;
  bottom: 14px;
  z-index: 4;
  max-width: calc(100% - 28px);
  padding: 7px 14px;
  border: 1px solid rgba(196, 181, 253, 0.45);
  border-radius: var(--tt-radius-pill);
  background: rgba(12, 6, 32, 0.94);
  color: var(--tt-text);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.45);
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, 6px);
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.tt-road-hint.is-visible { opacity: 1; transform: translate(-50%, 0); }

@media (max-width: 720px) {
  .tt-road-parts { display: none; }
  .tt-road-xp .tt-progress { width: 68px; }
}

@media (max-height: 460px) {
  .tt-road-xp { min-height: 32px; padding: 3px 10px 3px 5px; gap: 5px; }
  .tt-road-xp__star { width: 22px; height: 22px; }
  .tt-road-xp__level { font-size: 11px; }
  .tt-road-xp .tt-progress { width: 64px; height: 6px; }
  .tt-road-head__sub { font-size: 10px; }
  .tt-road-count { padding: 3px 8px; font-size: 11px; }
  .tt-road-panel { padding: 5px 6px 3px; }
  .tt-road-viewport { padding: 4px 6px 5px; }
  .tt-road-card { flex-basis: 142px; width: 142px; gap: 4px; padding: 7px 8px 8px; border-radius: 14px; }
  .tt-road-card__icon { width: 44px; height: 44px; border-radius: 13px; }
  .tt-road-card__icon svg { width: 28px; height: 28px; }
  .tt-road-card__label { font-size: 11px; }
  .tt-road-card__sub { font-size: 9px; }
  .tt-road-card__footer { min-height: 32px; padding-top: 2px; }
  .tt-road-status { min-height: 26px; padding: 3px 6px; font-size: 10px; }
  .tt-road-hint { bottom: 8px; padding: 5px 12px; font-size: 11px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-road-card, .tt-road-hint { transition: none; }
}
`;

function ensureProgressStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = PROGRESS_CSS;
  document.head.append(style);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getRewardTitle(reward: ProgressReward): string {
  if (reward.kind === 'unlock_tier') {
    const tier = reward.tier ?? 1;
    return `Тир ${TIER_ROMAN[tier] ?? String(tier)}`;
  }
  return reward.label;
}

function getRewardSubLabel(reward: ProgressReward): string {
  if (reward.kind === 'unlock_tier') {
    return reward.label;
  }
  return REWARD_KIND_SUBLABEL[reward.kind];
}

/**
 * Уровень, к карточке которого прокручивается лента:
 * текущий уровень игрока (если награда ещё не забрана), иначе первая доступная награда.
 */
function resolveFocusLevel(progress: GameProgress): number {
  const currentLevel = getPlayerLevelProgress(progress).level;
  if (currentLevel >= MIN_REWARD_LEVEL && currentLevel <= MAX_REWARD_LEVEL) {
    if (getProgressRewardState(progress, currentLevel) !== 'claimed') {
      return currentLevel;
    }
  }
  const firstAvailable = getClaimableProgressLevels(progress)[0];
  if (firstAvailable !== undefined) {
    return firstAvailable;
  }
  return clamp(currentLevel, MIN_REWARD_LEVEL, MAX_REWARD_LEVEL);
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  ensureProgressStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let claimButtons: Button3DHandle[] = [];
  let cardByLevel = new Map<number, HTMLElement>();
  let lastFocusLevel: number | null = null;
  let scrollRaf: number | null = null;
  let hintTimer: number | null = null;

  // --- Верхняя панель --------------------------------------------------------

  const backButton = createButton3D({
    label: 'Назад',
    scheme: 'neutral',
    size: 'sm',
    icon: 'back',
    onClick: () => ctx.navigate(BACK_SCREEN),
  });

  const gemsPill: CurrencyPillHandle = createCurrencyPill({ kind: 'gems', value: lastProgress.gems });
  const coinsPill: CurrencyPillHandle = createCurrencyPill({ kind: 'coins', value: lastProgress.coins });
  const partsPill: CurrencyPillHandle = createCurrencyPill({ kind: 'parts', value: lastProgress.parts });
  partsPill.element.classList.add('tt-road-parts');

  const xpStarWrap = el('span', { className: 'tt-road-xp__star' });
  xpStarWrap.append(icon('star', 26));
  const xpLevelEl = el('span', { className: 'tt-road-xp__level' });
  const xpBar = el('div', { className: 'tt-progress tt-progress--gold' });
  const xpFill = el('div', { className: 'tt-progress__fill' });
  xpBar.append(xpFill);
  const xpBadge = el(
    'div',
    { className: 'tt-road-xp' },
    xpStarWrap,
    el('span', { className: 'tt-road-xp__info' }, xpLevelEl, xpBar),
  );

  const topbar = el(
    'header',
    { className: 'tt-topbar' },
    el(
      'div',
      { className: 'tt-topbar__group' },
      backButton.element,
      el('h1', { className: 'tt-title tt-road-title', text: SCREEN_TITLE }),
    ),
    el(
      'div',
      {
        className:
          'tt-topbar__group tt-topbar__group--right tt-road-topbar__right tt-road-pills',
      },
      xpBadge,
      gemsPill.element,
      coinsPill.element,
      partsPill.element,
    ),
  );

  // --- Строка состояния ленты ------------------------------------------------

  const headSubEl = el('span', { className: 'tt-road-head__sub' });
  const headInfo = el(
    'div',
    { className: 'tt-road-head__info' },
    el('span', { className: 'tt-label', text: 'Награды за уровни' }),
    headSubEl,
  );
  const countEl = el('span', { className: 'tt-road-count' });
  const head = el('div', { className: 'tt-road-head' }, headInfo, countEl);

  // --- Горизонтальная лента уровней -------------------------------------------

  const viewport = el('div', {
    className: 'tt-scroll-x tt-road-viewport',
    attrs: {
      tabindex: '0',
      role: 'list',
      'aria-label': 'Шкала наград за уровни игрока',
    },
  });
  const hintEl = el('div', {
    className: 'tt-road-hint',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const panel = el('div', { className: 'tt-panel tt-road-panel' }, viewport, hintEl);

  const root = el(
    'div',
    { className: 'tt-screen tt-road-screen', attrs: { 'data-screen': 'progress' } },
    topbar,
    head,
    panel,
  );
  container.append(root);

  // --- Обновление интерфейса --------------------------------------------------

  function updateTopbar(progress: GameProgress): void {
    const levelInfo = getPlayerLevelProgress(progress);
    const percent =
      levelInfo.xpForNext > 0
        ? clamp((levelInfo.xp / levelInfo.xpForNext) * 100, 0, 100)
        : 0;
    const xpText = `${formatNumber(levelInfo.xp)} / ${formatNumber(levelInfo.xpForNext)} XP`;
    xpLevelEl.textContent = `Ур. ${levelInfo.level}`;
    xpFill.style.width = `${percent.toFixed(1)}%`;
    xpBadge.title = `Опыт: ${xpText} до уровня ${levelInfo.level + 1}`;
    xpBadge.setAttribute(
      'aria-label',
      `Уровень игрока ${levelInfo.level}. Опыт ${xpText} до следующего уровня.`,
    );
    headSubEl.textContent = `Ур. ${levelInfo.level} · ${xpText} до следующего уровня`;
    gemsPill.setValue(progress.gems);
    coinsPill.setValue(progress.coins);
    partsPill.setValue(progress.parts);
  }

  function updateHead(progress: GameProgress): void {
    const availableCount = getClaimableProgressLevels(progress).length;
    const claimed = new Set(progress.claimedProgressLevels);
    const claimedCount = PLAYER_PROGRESS_REWARDS.filter((reward) =>
      claimed.has(reward.level),
    ).length;
    clear(countEl);
    if (availableCount > 0) {
      countEl.className = 'tt-road-count is-ready';
      countEl.append(icon('gift', 14), el('span', { text: `Доступно: ${availableCount}` }));
      countEl.title = `Можно забрать наград: ${availableCount}`;
    } else {
      countEl.className = 'tt-road-count';
      countEl.append(
        icon('check', 14),
        el('span', { text: `Получено: ${claimedCount} / ${PLAYER_PROGRESS_REWARDS.length}` }),
      );
      countEl.title = 'Нет наград, готовых к получению';
    }
  }

  function showHint(message: string): void {
    if (destroyed) {
      return;
    }
    hintEl.textContent = message;
    hintEl.classList.add('is-visible');
    if (hintTimer !== null) {
      window.clearTimeout(hintTimer);
    }
    hintTimer = window.setTimeout(() => {
      hintTimer = null;
      hintEl.classList.remove('is-visible');
    }, HINT_DURATION_MS);
  }

  function handleClaim(level: number): void {
    if (destroyed) {
      return;
    }
    const reward = PLAYER_PROGRESS_REWARDS.find((item) => item.level === level);
    const ok = ctx.store.claimProgressReward(level);
    if (!ok) {
      return;
    }
    showHint(`Награда за ур. ${level} получена: ${reward?.label ?? 'награда'}.`);
  }

  function createCard(
    reward: ProgressReward,
    state: ProgressRewardState,
    currentLevel: number,
  ): { element: HTMLElement; button: Button3DHandle | null } {
    const level = reward.level;
    const isCurrent = level === currentLevel;
    const title = getRewardTitle(reward);
    const subLabel = getRewardSubLabel(reward);
    const classes = ['tt-road-card', `tt-road-card--${reward.kind}`, `is-${state}`];
    if (isCurrent) {
      classes.push('is-current');
    }
    const stateTitle = STATE_TITLE[state];
    const ariaLabel = `Уровень ${level}: ${title} — ${stateTitle}${isCurrent ? ' (текущий уровень)' : ''}`;
    const card = el('article', {
      className: classes.join(' '),
      attrs: { role: 'listitem', 'aria-label': ariaLabel, title: ariaLabel },
    });

    const top = el('div', { className: 'tt-road-card__top' });
    top.append(el('span', { className: 'tt-road-card__level', text: `Ур. ${level}` }));
    if (isCurrent) {
      top.append(el('span', { className: 'tt-road-card__now', text: 'Сейчас' }));
    } else {
      const stateIcon = el('span', {
        className: `tt-road-card__state is-${state}`,
        attrs: { 'aria-hidden': 'true' },
      });
      stateIcon.append(icon(STATE_ICON[state], 14));
      top.append(stateIcon);
    }

    const iconWrap = el('div', {
      className: 'tt-road-card__icon',
      attrs: { 'aria-hidden': 'true' },
    });
    iconWrap.append(icon(REWARD_KIND_ICON[reward.kind], 34));

    const labelEl = el('div', { className: 'tt-road-card__label', text: title });
    const subEl = el('div', { className: 'tt-road-card__sub', text: subLabel });
    const footer = el('div', { className: 'tt-road-card__footer' });

    let button: Button3DHandle | null = null;
    if (state === 'available') {
      button = createButton3D({
        label: 'Забрать',
        scheme: 'green',
        size: 'sm',
        icon: 'gift',
        onClick: () => handleClaim(level),
      });
      button.element.setAttribute('aria-label', `Забрать награду за уровень ${level}: ${reward.label}`);
      footer.append(button.element);
    } else if (state === 'claimed') {
      footer.append(
        el(
          'span',
          { className: 'tt-road-status is-claimed' },
          icon('check', 14),
          el('span', { text: 'Получено' }),
        ),
      );
    } else {
      footer.append(
        el(
          'span',
          { className: 'tt-road-status is-locked' },
          icon('lock', 14),
          el('span', { text: 'Закрыто' }),
        ),
      );
    }

    card.append(top, iconWrap, labelEl, subEl, footer);
    return { element: card, button };
  }

  function scheduleScrollToLevel(level: number): void {
    if (scrollRaf !== null) {
      window.cancelAnimationFrame(scrollRaf);
    }
    scrollRaf = window.requestAnimationFrame(() => {
      scrollRaf = null;
      if (destroyed) {
        return;
      }
      const card = cardByLevel.get(level);
      if (!card) {
        return;
      }
      const cardRect = card.getBoundingClientRect();
      const viewRect = viewport.getBoundingClientRect();
      const cardCenter =
        cardRect.left - viewRect.left + viewport.scrollLeft + cardRect.width / 2;
      const target = cardCenter - viewport.clientWidth / 2;
      const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      viewport.scrollLeft = clamp(target, 0, maxScroll);
    });
  }

  function renderTrack(progress: GameProgress): void {
    const prevScrollLeft = viewport.scrollLeft;
    for (const button of claimButtons) {
      button.destroy();
    }
    claimButtons = [];
    clear(viewport);
    cardByLevel = new Map();

    const currentLevel = getPlayerLevelProgress(progress).level;
    for (const reward of PLAYER_PROGRESS_REWARDS) {
      const state = getProgressRewardState(progress, reward.level);
      const { element, button } = createCard(reward, state, currentLevel);
      if (button) {
        claimButtons.push(button);
      }
      cardByLevel.set(reward.level, element);
      viewport.append(element);
    }

    // Сохраняем позицию скролла, чтобы обновление после получения награды не «прыгало».
    viewport.scrollLeft = prevScrollLeft;

    const focusLevel = resolveFocusLevel(progress);
    if (lastFocusLevel === null || focusLevel !== lastFocusLevel) {
      lastFocusLevel = focusLevel;
      scheduleScrollToLevel(focusLevel);
    }
  }

  function applyProgress(progress: GameProgress): void {
    updateTopbar(progress);
    updateHead(progress);
    renderTrack(progress);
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
      if (scrollRaf !== null) {
        window.cancelAnimationFrame(scrollRaf);
        scrollRaf = null;
      }
      if (hintTimer !== null) {
        window.clearTimeout(hintTimer);
        hintTimer = null;
      }
      for (const button of claimButtons) {
        button.destroy();
      }
      claimButtons = [];
      backButton.destroy();
      gemsPill.destroy();
      coinsPill.destroy();
      partsPill.destroy();
      cardByLevel.clear();
      root.remove();
    },
  };
};
