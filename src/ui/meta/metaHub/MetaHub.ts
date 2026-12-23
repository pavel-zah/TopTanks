// Единый хаб мета-экранов (R4): верхняя панель (назад, уровень/XP, валюты),
// левый сайдбар из 6 вкладок и область контента активной вкладки.
// Вкладки монтируются по контракту (container, ctx) => ScreenHandle и
// уничтожаются при переключении и в destroy().

import { clear, createCurrencyPill, el, formatNumber, icon } from '../index';
import type { CurrencyPillHandle, IconName } from '../index';
import type { ScreenContext, ScreenHandle } from '../../../meta/app/contracts';
import { getPlayerLevelProgress } from '../../../meta/logic/progression.ts';
import type { GameProgress } from '../../../meta/types.ts';
import { mountAchievementsTab } from './tabs/achievementsTab';
import { mountBoostersTab } from './tabs/boostersTab';
import { mountCaptainsTab } from './tabs/captainsTab';
import { mountProfileTab } from './tabs/profileTab';
import { mountProgressionTab } from './tabs/progressionTab';
import { mountSkillsTab } from './tabs/skillsTab';
import type { MetaHubTabId } from './types';
import { tr } from '../../../i18n.ts';
import './metaHub.css';

const BACK_SCREEN = 'campaign';
const DEFAULT_XP_NEEDED = 1;
const XP_ICON_SIZE = 30;
const BACK_ICON_SIZE = 22;
const TAB_ICON_SIZE = 24;

interface MetaHubTabDef {
  id: MetaHubTabId;
  label: string;
  icon: IconName;
}

/** Порядок и подписи вкладок левого сайдбара (сверху вниз). */
const TAB_DEFS: readonly MetaHubTabDef[] = [
  { id: 'profile', get label() { return tr('Профиль', 'Profile'); }, icon: 'profile' },
  { id: 'progress', get label() { return tr('Прогрессия', 'Progression'); }, icon: 'progress' },
  { id: 'achievements', get label() { return tr('Достижения', 'Achievements'); }, icon: 'achievement' },
  { id: 'skills', get label() { return tr('Скиллы', 'Skills'); }, icon: 'skill' },
  { id: 'captains', get label() { return tr('Капитаны', 'Captains'); }, icon: 'captain' },
  { id: 'boosters', get label() { return tr('Бустеры', 'Boosters'); }, icon: 'booster' },
];

type TabMountFn = (container: HTMLElement, ctx: ScreenContext) => ScreenHandle;

/** Контракт с параллельными вкладками: каждая монтируется в контейнер контента. */
const TAB_MOUNTERS: Readonly<Record<MetaHubTabId, TabMountFn>> = {
  profile: mountProfileTab,
  progress: mountProgressionTab,
  achievements: mountAchievementsTab,
  skills: mountSkillsTab,
  captains: mountCaptainsTab,
  boosters: mountBoostersTab,
};

let metaHubUidSeq = 0;

function nextMetaHubUid(): number {
  metaHubUidSeq += 1;
  return metaHubUidSeq;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function tabElementId(uid: number, id: MetaHubTabId): string {
  return `tt-metahub-${uid}-tab-${id}`;
}

/** Монтирует единый хаб мета-экранов и открывает указанную вкладку. */
export function mountMetaHub(
  container: HTMLElement,
  ctx: ScreenContext,
  initialTab: MetaHubTabId,
): ScreenHandle {
  const uid = nextMetaHubUid();
  const panelId = `tt-metahub-${uid}-panel`;

  let destroyed = false;
  let activeTab: MetaHubTabId = initialTab;
  let activeHandle: ScreenHandle | null = null;
  let lastProgress: GameProgress = ctx.store.getState().progress;

  // --- Верхняя панель: назад, уровень + XP, валюты ---------------------------

  const backButton = el(
    'button',
    {
      className: 'tt-metahub__back',
      attrs: {
        type: 'button',
        'aria-label': tr('Назад к карте кампании', 'Back to campaign map'),
        title: tr('Назад к карте кампании', 'Back to campaign map'),
      },
      onClick: () => {
        if (!destroyed) {
          ctx.navigate(BACK_SCREEN);
        }
      },
    },
    icon('back', BACK_ICON_SIZE),
  );

  const xpLevelEl = el('span', { className: 'tt-metahub__xp-level' });
  const xpStar = el(
    'span',
    { className: 'tt-metahub__xp-star', attrs: { 'aria-hidden': 'true' } },
    icon('star', XP_ICON_SIZE),
    xpLevelEl,
  );
  const xpFill = el('div', { className: 'tt-progress__fill' });
  const xpBar = el(
    'div',
    {
      className: 'tt-progress tt-progress--gold tt-metahub__xp-bar',
      attrs: {
        role: 'progressbar',
        'aria-label': tr('Опыт игрока', 'Player XP'),
        'aria-valuemin': '0',
        'aria-valuemax': String(DEFAULT_XP_NEEDED),
        'aria-valuenow': '0',
      },
    },
    xpFill,
  );
  const xpBadge = el(
    'div',
    { className: 'tt-metahub__xp' },
    xpStar,
    el('div', { className: 'tt-metahub__xp-info' }, xpBar),
  );

  const coinsPill: CurrencyPillHandle = createCurrencyPill({
    kind: 'coins',
    value: lastProgress.coins,
  });
  const partsPill: CurrencyPillHandle = createCurrencyPill({
    kind: 'parts',
    value: lastProgress.parts,
  });
  const gemsPill: CurrencyPillHandle = createCurrencyPill({
    kind: 'gems',
    value: lastProgress.gems,
  });

  const topbar = el(
    'header',
    { className: 'tt-topbar tt-metahub__topbar' },
    el(
      'div',
      { className: 'tt-metahub__topbar-left' },
      backButton,
      xpBadge,
      el('h1', { className: 'tt-sr-only', text: tr('Меню прогресса', 'Progress menu') }),
    ),
    el(
      'div',
      { className: 'tt-metahub__topbar-right' },
      coinsPill.element,
      partsPill.element,
      gemsPill.element,
    ),
  );

  // --- Левый сайдбар с вкладками ---------------------------------------------

  const tabButtons = new Map<MetaHubTabId, HTMLButtonElement>();
  const tabKeyHandlers: Array<{
    button: HTMLButtonElement;
    handler: (event: KeyboardEvent) => void;
  }> = [];

  function handleTabKeydown(event: KeyboardEvent, currentId: MetaHubTabId): void {
    const order = TAB_DEFS.map((tab) => tab.id);
    const index = order.indexOf(currentId);
    let nextIndex = index;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      nextIndex = (index + 1) % order.length;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + order.length) % order.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = order.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextId = order[nextIndex];
    if (!nextId) {
      return;
    }
    selectTab(nextId);
    tabButtons.get(nextId)?.focus();
  }

  const tabsList = el('nav', {
    className: 'tt-metahub__tabs',
    attrs: {
      role: 'tablist',
      'aria-label': tr('Разделы меню', 'Menu sections'),
      'aria-orientation': 'vertical',
    },
  });

  for (const tab of TAB_DEFS) {
    const isActive = tab.id === activeTab;
    const iconWrap = el(
      'span',
      { className: 'tt-metahub__tab-icon', attrs: { 'aria-hidden': 'true' } },
      icon(tab.icon, TAB_ICON_SIZE),
    );
    const button = el(
      'button',
      {
        className: `tt-metahub__tab tt-metahub__tab--${tab.id}${isActive ? ' is-active' : ''}`,
        attrs: {
          type: 'button',
          role: 'tab',
          id: tabElementId(uid, tab.id),
          'aria-selected': isActive ? 'true' : 'false',
          'aria-controls': panelId,
          tabindex: isActive ? '0' : '-1',
        },
        onClick: () => selectTab(tab.id),
      },
      iconWrap,
      el('span', { className: 'tt-metahub__tab-label', text: tab.label }),
    );
    const keyHandler = (event: KeyboardEvent): void => handleTabKeydown(event, tab.id);
    button.addEventListener('keydown', keyHandler);
    tabKeyHandlers.push({ button, handler: keyHandler });
    tabButtons.set(tab.id, button);
    tabsList.append(button);
  }

  const sidebar = el(
    'aside',
    {
      className: 'tt-metahub__sidebar',
      attrs: { 'aria-label': tr('Навигация по мета-меню', 'Meta menu navigation') },
    },
    tabsList,
  );

  // --- Область контента активной вкладки -------------------------------------

  const contentEl = el('section', {
    className: 'tt-metahub__content',
    attrs: {
      id: panelId,
      role: 'tabpanel',
      'aria-labelledby': tabElementId(uid, activeTab),
      tabindex: '0',
    },
  });

  const body = el('div', { className: 'tt-metahub__body' }, sidebar, contentEl);
  const root = el(
    'div',
    {
      className: 'tt-screen tt-metahub',
      attrs: { 'data-screen': 'meta-hub', 'data-active-tab': activeTab },
    },
    topbar,
    body,
  );
  container.append(root);

  // --- Обновление верхней панели ---------------------------------------------

  function updateHeader(progress: GameProgress): void {
    const levelInfo = getPlayerLevelProgress(progress);
    const level = Number.isFinite(levelInfo.level)
      ? Math.max(1, Math.floor(levelInfo.level))
      : 1;
    const xpForNext =
      Number.isFinite(levelInfo.xpForNext) && levelInfo.xpForNext > 0
        ? levelInfo.xpForNext
        : DEFAULT_XP_NEEDED;
    const xp = Number.isFinite(levelInfo.xp)
      ? clamp(Math.floor(levelInfo.xp), 0, xpForNext)
      : 0;
    const percent = clamp((xp / xpForNext) * 100, 0, 100);
    const xpText = `${formatNumber(xp)} / ${formatNumber(xpForNext)} XP`;

    xpLevelEl.textContent = String(level);
    xpFill.style.width = `${percent.toFixed(1)}%`;
    xpBar.setAttribute('aria-valuemax', String(xpForNext));
    xpBar.setAttribute('aria-valuenow', String(xp));
    xpBar.setAttribute('aria-valuetext', xpText);
    xpBadge.title = tr(
      `Опыт: ${xpText} до уровня ${level + 1}`,
      `XP: ${xpText} to level ${level + 1}`,
    );
    xpBadge.setAttribute(
      'aria-label',
      tr(
        `Уровень игрока ${level}. Опыт ${xpText} до следующего уровня.`,
        `Player level ${level}. XP ${xpText} to the next level.`,
      ),
    );

    coinsPill.setValue(progress.coins);
    partsPill.setValue(progress.parts);
    gemsPill.setValue(progress.gems);
  }

  // --- Переключение вкладок --------------------------------------------------

  function destroyActiveTab(): void {
    const handle = activeHandle;
    activeHandle = null;
    if (handle) {
      try {
        handle.destroy();
      } catch (error) {
        console.error('[MetaHub] tab destroy failed', error);
      }
    }
    clear(contentEl);
  }

  function mountTab(tabId: MetaHubTabId): void {
    if (destroyed) {
      return;
    }
    const mountFn = TAB_MOUNTERS[tabId];
    try {
      activeHandle = mountFn(contentEl, ctx);
    } catch (error) {
      console.error(`[MetaHub] failed to mount tab "${tabId}"`, error);
      activeHandle = null;
      clear(contentEl);
    }
  }

  function applyTabState(): void {
    for (const [id, button] of tabButtons) {
      const isActive = id === activeTab;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-selected', isActive ? 'true' : 'false');
      button.tabIndex = isActive ? 0 : -1;
    }
    contentEl.setAttribute('aria-labelledby', tabElementId(uid, activeTab));
    root.dataset.activeTab = activeTab;
  }

  function selectTab(next: MetaHubTabId): void {
    if (destroyed || next === activeTab) {
      return;
    }
    activeTab = next;
    applyTabState();
    destroyActiveTab();
    mountTab(activeTab);
  }

  updateHeader(lastProgress);
  mountTab(activeTab);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    updateHeader(state.progress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      destroyActiveTab();
      for (const item of tabKeyHandlers) {
        item.button.removeEventListener('keydown', item.handler);
      }
      tabKeyHandlers.length = 0;
      tabButtons.clear();
      coinsPill.destroy();
      partsPill.destroy();
      gemsPill.destroy();
      root.remove();
    },
  };
}
