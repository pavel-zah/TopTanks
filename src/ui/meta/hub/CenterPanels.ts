// Центральные слоты «Живого Хаба» (S6b): плашка танка над сценой,
// компактный селектор уровня с модалкой карты, 3 слота бустеров с поповером
// выбора и блок «сундук за победы + серия побед» над кнопкой «В БОЙ».

import { clear, el, formatNumber, icon } from '../index';
import type { ScreenContext, ScreenHandle } from '../../../meta/app/contracts';
import {
  BOOSTER_DEFS,
  BOSS_LEVEL_INTERVAL,
  CAMPAIGN_TOTAL_LEVELS,
  MAX_EQUIPPED_BOOSTERS,
  MAX_TANK_STARS,
  getBoosterDef,
  getCampaignBiomeIndex,
  getTankConfig,
  isBossLevel,
} from '../../../meta/config/index.ts';
import { getPowerRating } from '../../../meta/logic/progression.ts';
import { MAP_CHEST_WINS_REQUIRED } from '../../../meta/logic/rewards.ts';
import {
  getEquippedBoosterDefs,
  getWinStreakMultiplier,
} from '../../../meta/logic/selectors.ts';
import type { BoosterId, GameProgress } from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';
import { BIOME_LABELS } from '../screens/CampaignMap';
import { openMapModal } from '../screens/MapModal';
import centerPanelsCss from './centerPanels.css?raw';

const STYLE_ID = 'tt-hub-center-panels-styles';

const MIN_CAMPAIGN_LEVEL = 1;
// 1 победа — ещё не серия; со 2-й уже даёт бонус трофеев (TROPHY_WIN_STREAK_MIN),
// а множитель монет включается с 3-й победы подряд.
const STREAK_BADGE_MIN = 2;
const BOOSTER_SLOT_COUNT = MAX_EQUIPPED_BOOSTERS;
const CHEST_ICON_SIZE = 22;
const BOSS_ICON_SIZE = 11;
const MAP_ICON_SIZE = 13;
const BOOSTERS_ICON_SIZE = 14;
const STREAK_ICON_SIZE = 15;
const CLOSE_ICON_SIZE = 14;

const STAR_ICON_SIZE = 16;

const CHEVRON_LEFT_SVG = `
<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="butt" stroke-linejoin="miter"/>
</svg>`;

const CHEVRON_RIGHT_SVG = `
<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path d="M9.5 5.5L16 12l-6.5 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="butt" stroke-linejoin="miter"/>
</svg>`;

interface BoosterVisual {
  shortNameRu: string;
  shortNameEn: string;
  svg: string;
}

const BOOSTER_VISUALS: Readonly<Record<BoosterId, BoosterVisual>> = {
  armor_plate: {
    shortNameRu: 'Броня',
    shortNameEn: 'Armor',
    svg: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.6 19 5.4v8.6L12 21.9 5 14V5.4z" fill="currentColor"/><path d="M12 6.4v7.2M8.4 10h7.2" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="butt" opacity="0.6"/></svg>`,
  },
  double_tank: {
    shortNameRu: 'Бак',
    shortNameEn: 'Tank',
    svg: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="9.4" y="2.6" width="5.2" height="3" rx="1" fill="currentColor"/><path d="M5 6.4h14l1.4 3V19l-2.4 2.4H6L3.6 19V9.4z" fill="currentColor"/><rect x="8" y="11" width="8" height="4.4" rx="1" fill="#ffffff" opacity="0.5"/></svg>`,
  },
  laser_ballistics: {
    shortNameRu: 'Лазер',
    shortNameEn: 'Laser',
    svg: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor"/><path d="M12 1.8v4.6M12 17.6v4.6M1.8 12h4.6M17.6 12h4.6M5.2 5.2l3.2 3.2M15.6 15.6l3.2 3.2M18.8 5.2l-3.2 3.2M8.4 15.6l-3.2 3.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="butt"/></svg>`,
  },
  super_charge: {
    shortNameRu: 'Заряд',
    shortNameEn: 'Charge',
    svg: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M13.6 2.2 5.4 13.6h5.1l-1.1 8.2 8.4-11.8h-5.2z" fill="currentColor"/></svg>`,
  },
  repair_kit: {
    shortNameRu: 'Ремонт',
    shortNameEn: 'Repair',
    svg: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="9" y="2.8" width="6" height="18.4" rx="2" fill="currentColor"/><rect x="2.8" y="9" width="18.4" height="6" rx="2" fill="currentColor"/></svg>`,
  },
};

function ensureCenterPanelsStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = centerPanelsCss;
  document.head.append(style);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toBoosterCount(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

function hasAnyBooster(progress: GameProgress): boolean {
  return BOOSTER_DEFS.some(
    (def) => toBoosterCount(progress.meta.boostersInventory[def.id]) > 0,
  );
}

function normalizeTankStars(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 1;
  }
  return clamp(Math.floor(value), 1, MAX_TANK_STARS);
}

function resolveCampaignLevel(progress: GameProgress): number {
  const raw = progress.currentCampaignLevel;
  const level = Number.isFinite(raw) ? Math.floor(raw) : MIN_CAMPAIGN_LEVEL;
  return clamp(level, MIN_CAMPAIGN_LEVEL, CAMPAIGN_TOTAL_LEVELS);
}

function normalizeChestProgress(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return clamp(Math.floor(value), 0, MAP_CHEST_WINS_REQUIRED);
}

function winsWordRu(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'победа';
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'победы';
  }
  return 'побед';
}

function winsWordEn(count: number): string {
  return count === 1 ? 'victory' : 'victories';
}

interface BossBadgeInfo {
  label: string;
  isBoss: boolean;
  isFinal: boolean;
}

function resolveBossBadge(level: number): BossBadgeInfo {
  if (isBossLevel(level)) {
    return { label: tr('БОСС', 'BOSS'), isBoss: true, isFinal: false };
  }
  const nextBoss = (Math.floor(level / BOSS_LEVEL_INTERVAL) + 1) * BOSS_LEVEL_INTERVAL;
  if (nextBoss > CAMPAIGN_TOTAL_LEVELS) {
    return { label: tr('ФИНАЛ', 'FINAL'), isBoss: false, isFinal: true };
  }
  return {
    label: tr(
      `БОСС ЧЕРЕЗ ${nextBoss - level}`,
      `BOSS IN ${nextBoss - level}`,
    ),
    isBoss: false,
    isFinal: false,
  };
}

/**
 * Слот НАД танком: название выбранного танка, иконки звёзд эволюции
 * и плашка «Мощь: N».
 */
export function mountTankInfo(slot: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureCenterPanelsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;

  const nameEl = el('span', { className: 'tt-hub-tank-info__name' });
  const starEls: HTMLSpanElement[] = [];
  const starsEl = el('span', {
    className: 'tt-hub-tank-info__stars',
    attrs: { role: 'img' },
  });
  for (let index = 0; index < MAX_TANK_STARS; index += 1) {
    const star = el('span', {
      className: 'tt-hub-tank-info__star',
      attrs: { 'aria-hidden': 'true' },
    });
    star.append(icon('star', STAR_ICON_SIZE));
    starEls.push(star);
    starsEl.append(star);
  }
  const powerValueEl = el('span', { className: 'tt-hub-tank-info__power-value' });
  const powerEl = el(
    'span',
    {
      className: 'tt-hub-tank-info__power',
      attrs: {
        title: tr(
          'Боевая мощь выбранного танка',
          'Combat power of the selected tank',
        ),
      },
    },
    el('span', {
      className: 'tt-hub-tank-info__power-label',
      text: tr('Мощь:', 'Power:'),
    }),
    powerValueEl,
  );
  const root = el('div', { className: 'tt-hub-tank-info' }, nameEl, starsEl, powerEl);
  slot.append(root);

  function render(progress: GameProgress): void {
    const tankId = progress.selectedTankId;
    const config = getTankConfig(tankId);
    const tank = progress.tanks[tankId];
    const tankName = config?.name ?? tr('Танк', 'Tank');
    const stars = normalizeTankStars(tank?.stars);
    const power = getPowerRating(tankId, progress);
    const powerText = formatNumber(power);

    nameEl.textContent = tankName;
    nameEl.title = config?.title ? `${tankName} · ${config.title}` : tankName;

    starEls.forEach((star, index) => {
      const filled = index < stars;
      star.classList.toggle('is-filled', filled);
      star.classList.toggle('is-empty', !filled);
    });
    const starsLabel = tr(
      `Звёзды эволюции: ${stars} из ${MAX_TANK_STARS}`,
      `Evolution stars: ${stars} of ${MAX_TANK_STARS}`,
    );
    starsEl.setAttribute('aria-label', starsLabel);
    starsEl.title = starsLabel;

    powerValueEl.textContent = powerText;
    root.dataset.tank = tankId;
    root.dataset.stars = String(stars);
    root.dataset.power = String(power);
  }

  render(lastProgress);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    render(lastProgress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      root.remove();
    },
  };
}

/**
 * Слот ПОД танком: компактный селектор уровня/режима
 * («УРОВЕНЬ 4 • ПЕЩЕРЫ • [БОСС ЧЕРЕЗ 1]», стрелки < >, кнопка «Карта» и модалка карты).
 */
export function mountLevelSelector(slot: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureCenterPanelsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let viewedLevel = resolveCampaignLevel(lastProgress);
  let mapModal: ScreenHandle | null = null;

  const prevLevelLabel = tr('Предыдущий уровень', 'Previous level');
  const nextLevelLabel = tr('Следующий уровень', 'Next level');
  const prevButton = el('button', {
    className: 'tt-hub-level__arrow tt-hub-level__arrow--prev',
    attrs: {
      type: 'button',
      'aria-label': prevLevelLabel,
      title: prevLevelLabel,
    },
    html: CHEVRON_LEFT_SVG,
    onClick: () => {
      stepViewed(-1);
    },
  });
  const nextButton = el('button', {
    className: 'tt-hub-level__arrow tt-hub-level__arrow--next',
    attrs: {
      type: 'button',
      'aria-label': nextLevelLabel,
      title: nextLevelLabel,
    },
    html: CHEVRON_RIGHT_SVG,
    onClick: () => {
      stepViewed(1);
    },
  });

  const levelNumEl = el('span', { className: 'tt-hub-level__num' });
  const levelEl = el(
    'span',
    { className: 'tt-hub-level__level' },
    el('span', {
      className: 'tt-hub-level__level-label',
      text: tr('УРОВЕНЬ', 'LEVEL'),
    }),
    levelNumEl,
  );
  const biomeTextEl = el('span', { className: 'tt-hub-level__biome-text' });
  const biomeEl = el(
    'span',
    { className: 'tt-hub-level__biome' },
    el('span', {
      className: 'tt-hub-level__biome-dot',
      attrs: { 'aria-hidden': 'true' },
    }),
    biomeTextEl,
  );
  const line1 = el(
    'div',
    { className: 'tt-hub-level__line tt-hub-level__line--main' },
    levelEl,
    el('span', {
      className: 'tt-hub-level__sep',
      text: '•',
      attrs: { 'aria-hidden': 'true' },
    }),
    biomeEl,
  );

  const bossEl = el('span', { className: 'tt-hub-level__boss' });
  const passedEl = el('span', {
    className: 'tt-hub-level__passed',
    text: tr('ПРОЙДЕН', 'COMPLETED'),
  });
  passedEl.hidden = true;
  const recordEl = el('span', { className: 'tt-hub-level__record' });
  recordEl.hidden = true;
  const line2 = el(
    'div',
    { className: 'tt-hub-level__line tt-hub-level__line--meta' },
    bossEl,
    passedEl,
    recordEl,
  );

  const infoEl = el(
    'div',
    { className: 'tt-hub-level__info', attrs: { 'aria-live': 'polite' } },
    line1,
    line2,
  );

  const mapButton = el('button', {
    className: 'tt-hub-level__map',
    attrs: {
      type: 'button',
      'aria-label': tr('Открыть карту уровней', 'Open level map'),
      title: tr('Карта кампании', 'Campaign map'),
    },
    onClick: () => {
      handleMapClick();
    },
  });
  const mapIconWrap = el('span', {
    className: 'tt-hub-level__map-icon',
    attrs: { 'aria-hidden': 'true' },
  });
  mapIconWrap.append(icon('progress', MAP_ICON_SIZE));
  mapButton.append(
    mapIconWrap,
    el('span', {
      className: 'tt-hub-level__map-text',
      text: tr('Карта', 'Map'),
    }),
  );

  const root = el(
    'div',
    {
      className: 'tt-hub-level',
      attrs: {
        role: 'group',
        'aria-label': tr('Выбор уровня кампании', 'Campaign level selection'),
      },
    },
    prevButton,
    infoEl,
    nextButton,
    mapButton,
  );
  slot.append(root);

  function render(progress: GameProgress): void {
    const currentLevel = resolveCampaignLevel(progress);
    viewedLevel = clamp(viewedLevel, MIN_CAMPAIGN_LEVEL, currentLevel);

    const allCompleted = progress.maxCompletedLevel >= CAMPAIGN_TOTAL_LEVELS;
    const completedFinal = allCompleted && viewedLevel === CAMPAIGN_TOTAL_LEVELS;
    const isCompleted = viewedLevel < currentLevel || completedFinal;
    const isCurrent = viewedLevel === currentLevel && !completedFinal;
    const biomeIndex = getCampaignBiomeIndex(viewedLevel);
    const biomeLabel = BIOME_LABELS[biomeIndex] ?? '';
    const boss = resolveBossBadge(viewedLevel);

    levelNumEl.textContent = String(viewedLevel);
    biomeTextEl.textContent = biomeLabel;
    line1.dataset.biome = String(biomeIndex);

    clear(bossEl);
    if (boss.isBoss) {
      const skullWrap = el('span', {
        className: 'tt-hub-level__boss-icon',
        attrs: { 'aria-hidden': 'true' },
      });
      skullWrap.append(icon('skull', BOSS_ICON_SIZE));
      bossEl.append(skullWrap);
    }
    bossEl.append(el('span', { text: boss.label }));
    bossEl.classList.toggle('is-boss', boss.isBoss);
    bossEl.classList.toggle('is-final', boss.isFinal);

    passedEl.hidden = !isCompleted;

    const rawRecord = isCompleted
      ? (progress.records[`level_${viewedLevel}`] ?? 0)
      : 0;
    const record = Number.isFinite(rawRecord) ? Math.max(0, rawRecord) : 0;
    if (record > 0) {
      const recordText = formatNumber(record);
      recordEl.textContent = tr(
        `Рекорд: ${recordText}`,
        `Record: ${recordText}`,
      );
      recordEl.title = tr(
        `Рекорд урона: ${recordText}`,
        `Damage record: ${recordText}`,
      );
      recordEl.hidden = false;
    } else {
      recordEl.textContent = '';
      recordEl.removeAttribute('title');
      recordEl.hidden = true;
    }

    root.classList.toggle('is-current', isCurrent);
    root.classList.toggle('is-completed', isCompleted);
    root.dataset.viewedLevel = String(viewedLevel);
    root.dataset.levelState = isCurrent ? 'current' : 'completed';

    prevButton.disabled = viewedLevel <= MIN_CAMPAIGN_LEVEL;
    nextButton.disabled = viewedLevel >= currentLevel;
    prevButton.setAttribute(
      'aria-label',
      viewedLevel > MIN_CAMPAIGN_LEVEL
        ? tr(
            `Предыдущий уровень: ${viewedLevel - 1}`,
            `Previous level: ${viewedLevel - 1}`,
          )
        : tr('Предыдущий уровень', 'Previous level'),
    );
    nextButton.setAttribute(
      'aria-label',
      viewedLevel < currentLevel
        ? tr(
            `Следующий уровень: ${viewedLevel + 1}`,
            `Next level: ${viewedLevel + 1}`,
          )
        : tr('Следующий уровень', 'Next level'),
    );

    const stateText = isCompleted
      ? tr('Пройден', 'Completed')
      : tr('Текущий уровень', 'Current level');
    root.setAttribute(
      'aria-label',
      tr(
        `Уровень ${viewedLevel}: ${biomeLabel}. ${boss.label}. ${stateText}.`,
        `Level ${viewedLevel}: ${biomeLabel}. ${boss.label}. ${stateText}.`,
      ),
    );
  }

  function stepViewed(delta: number): void {
    if (destroyed) {
      return;
    }
    const currentLevel = resolveCampaignLevel(lastProgress);
    const next = clamp(viewedLevel + delta, MIN_CAMPAIGN_LEVEL, currentLevel);
    if (next === viewedLevel) {
      return;
    }
    viewedLevel = next;
    render(lastProgress);
  }

  function handleMapClick(): void {
    if (destroyed || mapModal) {
      return;
    }
    try {
      mapModal = openMapModal(ctx, () => {
        mapModal = null;
      });
    } catch (error) {
      console.error('[CenterPanels] openMapModal failed', error);
      mapModal = null;
      ctx.toast(tr('Не удалось открыть карту', 'Could not open the map'));
    }
  }

  render(lastProgress);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    // При обновлении прогресса (новый бой, покупка, апгрейд) сбрасываем просмотр на текущий.
    viewedLevel = resolveCampaignLevel(lastProgress);
    render(lastProgress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      const modal = mapModal;
      mapModal = null;
      if (modal) {
        try {
          modal.destroy();
        } catch (error) {
          console.error('[CenterPanels] map modal destroy failed', error);
        }
      }
      root.remove();
    },
  };
}

/**
 * Слот ПОД селектором уровня: 3 мини-ячейки активных бустеров перед боем.
 * Клик по занятой ячейке снимает бустер, клик по пустой открывает поповер выбора.
 */
export function mountBoosterSlots(slot: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureCenterPanelsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let popoverOpen = false;
  let activeSlotIndex: number | null = null;

  const slotRow = el('div', { className: 'tt-hub-boosters__row' });

  const popoverTitle = el('span', {
    className: 'tt-hub-boosters__popover-title',
    text: tr('Бустеры на бой', 'Battle boosters'),
  });
  const popoverCount = el('span', { className: 'tt-hub-boosters__popover-count' });
  const popoverClose = el('button', {
    className: 'tt-hub-boosters__close',
    attrs: {
      type: 'button',
      'aria-label': tr('Закрыть выбор бустеров', 'Close booster selection'),
    },
    onClick: () => {
      closePopover(true);
    },
  });
  popoverClose.append(icon('close', CLOSE_ICON_SIZE));
  const popoverHeader = el(
    'div',
    { className: 'tt-hub-boosters__popover-header' },
    popoverTitle,
    popoverCount,
    popoverClose,
  );

  const popoverList = el('div', { className: 'tt-hub-boosters__list' });

  const shopLink = el('button', {
    className: 'tt-hub-boosters__shop-link',
    attrs: {
      type: 'button',
      'aria-label': tr(
        'Перейти в магазин за бустерами',
        'Go to the shop for boosters',
      ),
    },
    onClick: () => {
      closePopover();
      if (!destroyed) {
        ctx.navigate('shop');
      }
    },
  });
  const shopIconWrap = el('span', {
    className: 'tt-hub-boosters__shop-icon',
    attrs: { 'aria-hidden': 'true' },
  });
  shopIconWrap.append(icon('shop', BOOSTERS_ICON_SIZE));
  shopLink.append(
    shopIconWrap,
    el('span', { text: tr('В магазин', 'To shop') }),
  );
  const popoverFooter = el(
    'div',
    { className: 'tt-hub-boosters__popover-footer' },
    shopLink,
  );

  const popover = el(
    'div',
    {
      className: 'tt-hub-boosters__popover',
      attrs: {
        role: 'dialog',
        'aria-label': tr(
          'Выбор бустеров перед боем',
          'Booster selection before battle',
        ),
      },
    },
    popoverHeader,
    popoverList,
    popoverFooter,
  );

  const root = el('div', { className: 'tt-hub-boosters' }, slotRow);
  slot.append(root);

  function handleDocumentPointerDown(event: PointerEvent): void {
    if (!popoverOpen) {
      return;
    }
    const target = event.target;
    if (target instanceof Node && root.contains(target)) {
      return;
    }
    closePopover();
  }

  function handleDocumentKeyDown(event: KeyboardEvent): void {
    if (!popoverOpen || event.key !== 'Escape') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    closePopover(true);
  }

  function syncTriggerState(): void {
    const triggers = slotRow.querySelectorAll<HTMLButtonElement>('[data-booster-empty]');
    for (const trigger of triggers) {
      const index = Number(trigger.dataset.boosterEmpty);
      const expanded = popoverOpen && activeSlotIndex === index;
      trigger.setAttribute('aria-expanded', String(expanded));
      trigger.classList.toggle('is-active', expanded);
    }
  }

  function openPopover(index: number): void {
    activeSlotIndex = index;
    popoverOpen = true;
    root.append(popover);
    renderPopover(ctx.store.getState().progress);
    document.addEventListener('pointerdown', handleDocumentPointerDown, true);
    document.addEventListener('keydown', handleDocumentKeyDown, true);
    syncTriggerState();
    if (!hasAnyBooster(ctx.store.getState().progress)) {
      ctx.toast(
        tr(
          'Бустеры покупаются в магазине',
          'Boosters can be bought in the shop',
        ),
      );
    }
  }

  function closePopover(returnFocus = false): void {
    if (!popoverOpen) {
      return;
    }
    const focusIndex = activeSlotIndex;
    popoverOpen = false;
    activeSlotIndex = null;
    popover.remove();
    document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
    document.removeEventListener('keydown', handleDocumentKeyDown, true);
    syncTriggerState();
    if (returnFocus && focusIndex !== null && !destroyed) {
      const trigger = slotRow.querySelector<HTMLButtonElement>(
        `[data-booster-empty="${focusIndex}"]`,
      );
      trigger?.focus();
    }
  }

  function handleEmptySlotClick(index: number): void {
    if (destroyed) {
      return;
    }
    if (!popoverOpen) {
      openPopover(index);
      return;
    }
    if (activeSlotIndex === index) {
      closePopover();
      return;
    }
    activeSlotIndex = index;
    syncTriggerState();
  }

  function handleUnequip(boosterId: string): void {
    if (destroyed) {
      return;
    }
    const progress = ctx.store.getState().progress;
    if (!progress.meta.equippedBoosters.includes(boosterId)) {
      return;
    }
    const ok = ctx.store.toggleBoosterEquip(boosterId);
    if (!ok) {
      ctx.toast(tr('Не удалось снять бустер', 'Could not remove booster'));
    }
  }

  function handleToggleBooster(boosterId: string): void {
    if (destroyed) {
      return;
    }
    const def = getBoosterDef(boosterId);
    if (!def) {
      return;
    }
    const progress = ctx.store.getState().progress;
    if (progress.meta.equippedBoosters.includes(boosterId)) {
      const ok = ctx.store.toggleBoosterEquip(boosterId);
      if (!ok) {
        ctx.toast(tr('Не удалось снять бустер', 'Could not remove booster'));
      }
      return;
    }
    const count = toBoosterCount(progress.meta.boostersInventory[boosterId]);
    if (count <= 0) {
      ctx.toast(tr('Этот бустер закончился', 'This booster has run out'));
      return;
    }
    if (progress.meta.equippedBoosters.length >= BOOSTER_SLOT_COUNT) {
      ctx.toast(
        tr(
          `Все ${BOOSTER_SLOT_COUNT} слота заняты — снимите другой бустер`,
          `All ${BOOSTER_SLOT_COUNT} slots are occupied — remove another booster`,
        ),
      );
      return;
    }
    const ok = ctx.store.toggleBoosterEquip(boosterId);
    if (!ok) {
      ctx.toast(tr('Не удалось надеть бустер', 'Could not equip booster'));
    }
  }

  function renderPopover(progress: GameProgress): void {
    const inventory = progress.meta.boostersInventory;
    const equippedIds = progress.meta.equippedBoosters;
    const equippedCount = getEquippedBoosterDefs(progress).length;
    popoverCount.textContent = `${equippedCount}/${BOOSTER_SLOT_COUNT}`;

    clear(popoverList);
    const availableDefs = BOOSTER_DEFS.filter(
      (def) => toBoosterCount(inventory[def.id]) > 0,
    );
    if (availableDefs.length === 0) {
      popoverList.append(
        el('p', {
          className: 'tt-hub-boosters__empty',
          text: tr(
            'Нет бустеров в инвентаре. Бустеры покупаются в магазине.',
            'No boosters in inventory. Boosters can be bought in the shop.',
          ),
        }),
      );
      return;
    }

    for (const def of availableDefs) {
      const count = toBoosterCount(inventory[def.id]);
      const equipped = equippedIds.includes(def.id);
      const visual = BOOSTER_VISUALS[def.id];
      const iconWrap = el('span', {
        className: 'tt-hub-booster-row__icon',
        attrs: { 'aria-hidden': 'true' },
        html: visual.svg,
      });
      const info = el(
        'span',
        { className: 'tt-hub-booster-row__info' },
        el('span', { className: 'tt-hub-booster-row__title', text: def.title }),
        el('span', { className: 'tt-hub-booster-row__desc', text: def.description }),
      );
      const meta = el(
        'span',
        { className: 'tt-hub-booster-row__meta' },
        el('span', { className: 'tt-hub-booster-row__count', text: `×${count}` }),
        el('span', {
          className: `tt-hub-booster-row__status${equipped ? ' is-equipped' : ''}`,
          text: equipped
            ? tr('НАДЕТ', 'EQUIPPED')
            : tr('СНЯТ', 'REMOVED'),
        }),
      );
      const toggleHintRu = equipped
        ? 'Надет — нажмите, чтобы снять'
        : 'Нажмите, чтобы надеть';
      const toggleHintEn = equipped
        ? 'Equipped — tap to remove'
        : 'Tap to equip';
      const row = el(
        'button',
        {
          className: `tt-hub-booster-row${equipped ? ' is-equipped' : ''}`,
          attrs: {
            type: 'button',
            'data-booster': def.id,
            'aria-pressed': String(equipped),
            'aria-label': tr(
              `${def.title}: ${def.description} Осталось ${count}. ${toggleHintRu}`,
              `${def.title}: ${def.description} ${count} left. ${toggleHintEn}`,
            ),
          },
          onClick: () => {
            handleToggleBooster(def.id);
          },
        },
        iconWrap,
        info,
        meta,
      );
      popoverList.append(row);
    }
  }

  function renderSlots(progress: GameProgress): void {
    const defs = getEquippedBoosterDefs(progress);
    clear(slotRow);

    for (let index = 0; index < BOOSTER_SLOT_COUNT; index += 1) {
      const def = defs[index];
      if (def) {
        const visual = BOOSTER_VISUALS[def.id];
        const count = toBoosterCount(progress.meta.boostersInventory[def.id]);
        const iconWrap = el('span', {
          className: 'tt-hub-booster__icon',
          attrs: { 'aria-hidden': 'true' },
          html: visual.svg,
        });
        const button = el(
          'button',
          {
            className: 'tt-hub-booster',
            attrs: {
              type: 'button',
              'data-booster': def.id,
              'aria-label': tr(
                `${def.title}: надет, осталось ${count}. Нажмите, чтобы снять`,
                `${def.title}: equipped, ${count} left. Tap to remove`,
              ),
              title: tr(
                `${def.title} — ${def.description} Осталось: ${count}. Нажмите, чтобы снять.`,
                `${def.title} — ${def.description} Left: ${count}. Tap to remove.`,
              ),
            },
            onClick: () => {
              handleUnequip(def.id);
            },
          },
          iconWrap,
          el('span', {
            className: 'tt-hub-booster__name',
            text: tr(visual.shortNameRu, visual.shortNameEn),
          }),
          el('span', { className: 'tt-hub-booster__count', text: `×${count}` }),
        );
        slotRow.append(button);
      } else {
        const button = el(
          'button',
          {
            className: 'tt-hub-booster tt-hub-booster--empty',
            attrs: {
              type: 'button',
              'data-booster-empty': String(index),
              'aria-label': tr(
                'Пустой слот бустера. Выбрать бустер',
                'Empty booster slot. Choose a booster',
              ),
              'aria-haspopup': 'dialog',
              'aria-expanded': String(popoverOpen && activeSlotIndex === index),
              title: tr('Добавить бустер', 'Add booster'),
            },
            onClick: () => {
              handleEmptySlotClick(index);
            },
          },
          el('span', {
            className: 'tt-hub-booster__plus',
            text: '+',
            attrs: { 'aria-hidden': 'true' },
          }),
        );
        slotRow.append(button);
      }
    }
  }

  function render(progress: GameProgress): void {
    renderSlots(progress);
    if (popoverOpen) {
      renderPopover(progress);
      syncTriggerState();
    }
  }

  render(lastProgress);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    render(lastProgress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      closePopover();
      root.remove();
    },
  };
}

/**
 * Слот НАД кнопкой «В БОЙ»: сундук за победы (2/4) и бейдж серии побед (x3).
 */
export function mountBattleExtras(slot: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureCenterPanelsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;

  const chestIconWrap = el('span', {
    className: 'tt-hub-chest__icon',
    attrs: { 'aria-hidden': 'true' },
  });
  chestIconWrap.append(icon('chest', CHEST_ICON_SIZE));
  const chestLabelEl = el('span', {
    className: 'tt-hub-chest__label',
    text: tr('СУНДУК', 'CHEST'),
  });
  const chestCountEl = el('span', {
    className: 'tt-hub-chest__count',
    text: `0/${MAP_CHEST_WINS_REQUIRED}`,
  });
  const chestBar = el('span', {
    className: 'tt-progress tt-progress--gold tt-hub-chest__bar',
  });
  const chestFill = el('span', { className: 'tt-progress__fill' });
  chestBar.append(chestFill);
  const chestBody = el(
    'span',
    { className: 'tt-hub-chest__body' },
    el('span', { className: 'tt-hub-chest__row' }, chestLabelEl, chestCountEl),
    chestBar,
  );
  const chestButton = el(
    'button',
    {
      className: 'tt-hub-chest',
      attrs: { type: 'button' },
      onClick: () => {
        handleChestClick();
      },
    },
    chestIconWrap,
    chestBody,
  );

  const streakIconWrap = el('span', {
    className: 'tt-hub-streak__icon',
    attrs: { 'aria-hidden': 'true' },
  });
  streakIconWrap.append(icon('fire', STREAK_ICON_SIZE));
  const streakValueEl = el('span', { className: 'tt-hub-streak__value' });
  const streakEl = el(
    'div',
    {
      className: 'tt-hub-streak',
      attrs: { role: 'status', 'aria-label': tr('Серия побед', 'Win streak') },
    },
    streakIconWrap,
    streakValueEl,
  );
  streakEl.hidden = true;

  const root = el('div', { className: 'tt-hub-extras' }, chestButton, streakEl);
  slot.append(root);

  function handleChestClick(): void {
    if (destroyed) {
      return;
    }
    const progress = ctx.store.getState().progress;
    if (progress.pendingChests.length > 0) {
      ctx.openPendingChest();
      return;
    }
    const done = normalizeChestProgress(progress.chestWinsProgress);
    if (done >= MAP_CHEST_WINS_REQUIRED) {
      ctx.openPendingChest();
      return;
    }
    const left = MAP_CHEST_WINS_REQUIRED - done;
    ctx.toast(
      tr(
        `Осталось ${left} ${winsWordRu(left)} до сундука`,
        `${left} ${winsWordEn(left)} left until the chest`,
      ),
    );
  }

  function render(progress: GameProgress): void {
    const pendingCount = progress.pendingChests.length;
    const done = normalizeChestProgress(progress.chestWinsProgress);
    const ready = done >= MAP_CHEST_WINS_REQUIRED || pendingCount > 0;
    const left = MAP_CHEST_WINS_REQUIRED - done;
    const percent = (done / MAP_CHEST_WINS_REQUIRED) * 100;

    chestCountEl.textContent = `${done}/${MAP_CHEST_WINS_REQUIRED}`;
    chestFill.style.width = `${percent.toFixed(1)}%`;
    chestButton.classList.toggle('is-ready', ready);
    chestLabelEl.textContent = ready
      ? tr('ОТКРЫТЬ', 'OPEN')
      : tr('СУНДУК', 'CHEST');
    chestButton.setAttribute(
      'aria-label',
      ready
        ? tr(
            `Сундук за победы готов: ${done}/${MAP_CHEST_WINS_REQUIRED}. Открыть`,
            `Victory chest ready: ${done}/${MAP_CHEST_WINS_REQUIRED}. Open`,
          )
        : tr(
            `Сундук за победы: ${done}/${MAP_CHEST_WINS_REQUIRED}. Осталось ${left} ${winsWordRu(left)} до сундука`,
            `Victory chest: ${done}/${MAP_CHEST_WINS_REQUIRED}. ${left} ${winsWordEn(left)} left until the chest`,
          ),
    );
    chestButton.title = ready
      ? tr('Сундук за победы готов — открыть!', 'Victory chest ready — open it!')
      : tr(
          `Сундук за победы: осталось ${left} ${winsWordRu(left)}`,
          `Victory chest: ${left} ${winsWordEn(left)} left`,
        );

    const rawStreak = Number.isFinite(progress.winStreak)
      ? Math.floor(progress.winStreak)
      : 0;
    const streak = Math.max(0, rawStreak);
    const showStreak = streak >= STREAK_BADGE_MIN;
    streakEl.hidden = !showStreak;
    if (showStreak) {
      const multiplier = getWinStreakMultiplier(progress);
      streakValueEl.textContent = `×${formatNumber(streak)}`;
      streakEl.title =
        multiplier > 1
          ? tr(
              `Серия побед: ${streak} · множитель монет ×${multiplier}`,
              `Win streak: ${streak} · coin multiplier ×${multiplier}`,
            )
          : tr(`Серия побед: ${streak}`, `Win streak: ${streak}`);
      streakEl.setAttribute(
        'aria-label',
        tr(`Серия побед: ${streak}`, `Win streak: ${streak}`),
      );
    } else {
      streakValueEl.textContent = '';
      streakEl.removeAttribute('title');
      streakEl.setAttribute(
        'aria-label',
        tr('Серия побед отсутствует', 'No win streak'),
      );
    }
  }

  render(lastProgress);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    render(lastProgress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      root.remove();
    },
  };
}
