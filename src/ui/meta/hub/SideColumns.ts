// Боковые колонки «Живого Хаба» (S6c): слева — Миссии, Календарь, Лига, Достижения;
// справа — Ангар, Навыки/Бустеры, Магазин. Кнопки-карточки с иконками, счётчиками,
// красными точками (createNotificationDot) и живым обновлением из MetaStore.

import {
  clear,
  createNotificationDot,
  el,
  formatNumber,
  icon,
  tankSvg,
} from '../index';
import type { ScreenContext, ScreenHandle, ScreenId } from '../../../meta/app/contracts';
import { LOGIN_CALENDAR_DAYS, getTankConfig } from '../../../meta/config/index.ts';
import { getClaimableAchievementTiers } from '../../../meta/logic/achievementsTiers.ts';
import { DAILY_MISSIONS_COUNT } from '../../../meta/logic/missions.ts';
import { getSelectedSkinId } from '../../../meta/logic/skins.ts';
import {
  getDailyMissionsSummary,
  getLeagueSummary,
  shouldShowAchievementTiersBadge,
  shouldShowCalendarBadge,
  shouldShowHangarBadge,
  shouldShowMissionsBadge,
  shouldShowShopBadge,
  shouldShowSkillsBadge,
} from '../../../meta/logic/selectors.ts';
import type { GameProgress } from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';

const STYLE_ID = 'tt-s6c-side-columns-styles';
const ICON_SIZE = 21;
const TANK_PREVIEW_WIDTH = 30;
const TIME_REFRESH_INTERVAL_MS = 30_000;

function fallbackTankName(): string {
  return tr('Танк', 'Tank');
}

const SIDE_COLUMNS_CSS = `
.tt-sidecol {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.tt-side-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  width: 100%;
  min-width: 0;
  min-height: 54px;
  margin: 0;
  padding: 7px 8px;
  border: 0;
  border-radius: 12px;
  background: rgba(12, 16, 26, 0.58);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.15;
  text-align: left;
  cursor: pointer;
  box-shadow:
    0 3px 0 rgba(12, 16, 26, 0.45),
    0 5px 12px rgba(8, 3, 28, 0.3),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
  transition:
    transform 0.08s ease,
    box-shadow 0.08s ease,
    filter 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-side-btn:hover {
  filter: brightness(1.1);
}
.tt-side-btn:active {
  transform: translateY(2px);
  box-shadow:
    0 1px 0 rgba(12, 16, 26, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
}
.tt-side-btn:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: -2px;
}
.tt-side-btn [hidden] {
  display: none !important;
}
.tt-side-btn__icon {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 12px;
  background: rgba(12, 16, 26, 0.5);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
}
.tt-side-btn__icon > svg {
  display: block;
  width: 21px;
  height: 21px;
}
.tt-side-btn__icon--tank {
  padding: 0 2px;
}
.tt-side-btn__icon--tank .tt-tank-svg {
  display: block;
  width: 30px;
  max-width: 100%;
  height: auto;
}
.tt-side-btn__icon .tt-dot {
  top: -5px;
  right: -5px;
  width: 13px;
  height: 13px;
}
.tt-side-btn__body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-side-btn__label {
  display: block;
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(11.5px, 1.05vw, 13px);
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.01em;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-side-btn__sub {
  display: block;
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-side-btn__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  min-width: 34px;
  padding: 2px 7px;
  border: 0;
  border-radius: 6px;
  background: rgba(12, 16, 26, 0.62);
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-side-btn__count--ready {
  background: linear-gradient(180deg, #fde047, #eab308);
  color: #ffffff;
  box-shadow:
    0 1px 0 #a16207,
    0 0 10px rgba(253, 224, 71, 0.35);
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-side-btn__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: flex-start;
  max-width: 100%;
  padding: 2px 6px;
  border: 0;
  border-radius: 6px;
  background: linear-gradient(180deg, #a3e635, #65a30d);
  color: #ffffff;
  font-size: 8.5px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.04em;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 1px 0 #3f6212,
    0 0 10px rgba(163, 230, 53, 0.32);
}
/* Лига: рамка и свечение иконки цветом дивизиона (--league-color задаёт JS). */
.tt-side-btn--league .tt-side-btn__icon {
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 0 10px -2px var(--league-color, rgba(196, 181, 253, 0.4));
}
/* Календарь: пульсирует, пока награда за сегодня не получена. */
.tt-side-btn--calendar.is-attention {
  animation: tt-side-attention 1.8s ease-in-out infinite;
}
.tt-side-btn--calendar.is-attention .tt-side-btn__icon {
  animation: tt-side-gift-pulse 1.8s ease-in-out infinite;
}
@keyframes tt-side-attention {
  0%,
  100% {
    box-shadow:
      0 3px 0 rgba(20, 10, 50, 0.7),
      0 5px 12px rgba(8, 3, 28, 0.35),
      0 0 0 1px rgba(251, 191, 36, 0.22),
      0 0 10px rgba(251, 191, 36, 0.24),
      inset 0 1px 0 rgba(255, 255, 255, 0.16);
  }
  50% {
    box-shadow:
      0 3px 0 rgba(20, 10, 50, 0.7),
      0 5px 14px rgba(8, 3, 28, 0.4),
      0 0 0 2px rgba(251, 191, 36, 0.38),
      0 0 18px rgba(251, 191, 36, 0.5),
      inset 0 1px 0 rgba(255, 255, 255, 0.2);
  }
}
@keyframes tt-side-gift-pulse {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.1);
  }
}
.tt-side-btn--shop.is-free {
  box-shadow:
    0 3px 0 rgba(20, 10, 50, 0.7),
    0 5px 12px rgba(8, 3, 28, 0.35),
    0 0 12px rgba(163, 230, 53, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
}
/* Мобильная раскладка хаба (одна колонка до 760px): карточки сеткой 2 в ряд. */
@media (max-width: 760px) and (min-height: 461px) {
  .tt-sidecol {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .tt-sidecol--right .tt-side-btn--shop {
    grid-column: 1 / -1;
  }
  .tt-side-btn {
    gap: 6px;
    min-height: 52px;
    padding: 6px;
  }
  .tt-side-btn__icon {
    width: 30px;
    height: 30px;
    border-radius: 10px;
  }
  .tt-side-btn__icon > svg {
    width: 19px;
    height: 19px;
  }
  .tt-side-btn__icon--tank .tt-tank-svg {
    width: 26px;
  }
  .tt-side-btn__sub {
    font-size: 9.5px;
  }
  .tt-side-btn__count {
    min-width: 28px;
    padding: 1px 5px;
    font-size: 10px;
  }
}
/* Низкий ландшафт (640x360, 844x390). */
@media (max-height: 460px) {
  .tt-sidecol {
    gap: 5px;
  }
  .tt-side-btn {
    gap: 5px;
    min-height: 46px;
    padding: 5px;
    border-radius: 12px;
  }
  .tt-side-btn__icon {
    width: 28px;
    height: 28px;
    border-radius: 10px;
  }
  .tt-side-btn__icon > svg {
    width: 17px;
    height: 17px;
  }
  .tt-side-btn__icon--tank .tt-tank-svg {
    width: 24px;
  }
  .tt-side-btn__icon .tt-dot {
    top: -4px;
    right: -4px;
    width: 11px;
    height: 11px;
    border-width: 2px;
  }
  .tt-side-btn__body {
    gap: 1px;
  }
  .tt-side-btn__label {
    font-size: 11.5px;
  }
  .tt-side-btn__sub {
    font-size: 9px;
  }
  .tt-side-btn__count {
    min-width: 26px;
    padding: 1px 4px;
    font-size: 10px;
  }
  .tt-side-btn__badge {
    padding: 1px 5px;
    font-size: 8px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tt-side-btn,
  .tt-side-btn--calendar.is-attention,
  .tt-side-btn--calendar.is-attention .tt-side-btn__icon {
    animation: none;
    transition: none;
  }
}
`;

function ensureSideColumnsStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = SIDE_COLUMNS_CSS;
  document.head.append(style);
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) {
    node.textContent = text;
  }
}

function setAriaLabel(button: HTMLButtonElement, label: string): void {
  if (button.getAttribute('aria-label') !== label) {
    button.setAttribute('aria-label', label);
  }
}

interface SideButtonParts {
  button: HTMLButtonElement;
  iconWrap: HTMLElement;
  body: HTMLElement;
  labelEl: HTMLElement;
  subEl: HTMLElement | null;
}

interface SideButtonConfig {
  action: string;
  variant: string;
  iconNode: Element;
  labelText: string;
  subText?: string;
  ariaLabel: string;
  onClick: () => void;
}

function createSideButton(config: SideButtonConfig): SideButtonParts {
  const iconWrap = el(
    'span',
    { className: 'tt-side-btn__icon', attrs: { 'aria-hidden': 'true' } },
    config.iconNode,
  );
  const labelEl = el('span', { className: 'tt-side-btn__label', text: config.labelText });
  const subEl = config.subText !== undefined
    ? el('span', { className: 'tt-side-btn__sub', text: config.subText })
    : null;
  const body = el('span', { className: 'tt-side-btn__body' }, labelEl, subEl);
  const button = el(
    'button',
    {
      className: `tt-side-btn tt-side-btn--${config.variant}`,
      attrs: { type: 'button', 'aria-label': config.ariaLabel },
      dataset: { sideAction: config.action },
      onClick: config.onClick,
    },
    iconWrap,
    body,
  );
  return { button, iconWrap, body, labelEl, subEl };
}

/**
 * Левая колонка: Миссии, Календарь, Лига/Рейтинг, Достижения.
 * Правая колонка: Ангар, Навыки/Бустеры, Магазин (блок боя остаётся в Hub.ts).
 */
export function mountSideColumns(
  leftSlot: HTMLElement,
  rightSlot: HTMLElement,
  ctx: ScreenContext,
): ScreenHandle {
  ensureSideColumnsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let lastTankId: string | null = null;
  let lastSkinKey = '';
  let lastTankName = fallbackTankName();

  const navigateTo = (screen: ScreenId): (() => void) => {
    return (): void => {
      if (!destroyed) {
        ctx.navigate(screen);
      }
    };
  };

  // --- Левая колонка: активности и цели --------------------------------------

  const missionsDot = createNotificationDot({ visible: false });
  const missionsCountEl = el('span', { className: 'tt-side-btn__count', text: '0/0' });
  const missionsBtn = createSideButton({
    action: 'missions',
    variant: 'missions',
    iconNode: icon('star', ICON_SIZE),
    labelText: tr('Миссии', 'Missions'),
    subText: tr('Ежедневные', 'Daily'),
    ariaLabel: tr('Миссии', 'Missions'),
    onClick: navigateTo('missions'),
  });
  missionsBtn.iconWrap.append(missionsDot.element);
  missionsBtn.button.append(missionsCountEl);

  const calendarDot = createNotificationDot({ visible: false });
  const calendarBtn = createSideButton({
    action: 'calendar',
    variant: 'calendar',
    iconNode: icon('gift', ICON_SIZE),
    labelText: tr('Календарь', 'Calendar'),
    subText: tr(
      `${LOGIN_CALENDAR_DAYS} дней`,
      `${LOGIN_CALENDAR_DAYS} days`,
    ),
    ariaLabel: tr('Календарь входа', 'Login calendar'),
    onClick: navigateTo('missions'),
  });
  calendarBtn.iconWrap.append(calendarDot.element);

  const leagueBtn = createSideButton({
    action: 'league',
    variant: 'league',
    iconNode: icon('league', ICON_SIZE),
    labelText: tr('Лига', 'League'),
    subText: tr('Рекрут • #1', 'Recruit • #1'),
    ariaLabel: tr('Лига и рейтинг', 'League and leaderboard'),
    onClick: navigateTo('league'),
  });

  const achievementsDot = createNotificationDot({ visible: false });
  const achievementsCountEl = el('span', {
    className: 'tt-side-btn__count tt-side-btn__count--ready',
    text: '0',
  });
  achievementsCountEl.hidden = true;
  const achievementsBtn = createSideButton({
    action: 'achievements',
    variant: 'achievements',
    iconNode: icon('achievement', ICON_SIZE),
    labelText: tr('Достижения', 'Achievements'),
    ariaLabel: tr('Достижения', 'Achievements'),
    onClick: navigateTo('achievements'),
  });
  achievementsBtn.iconWrap.append(achievementsDot.element);
  achievementsBtn.button.append(achievementsCountEl);

  // --- Правая колонка: прокачка и магазин ------------------------------------

  const hangarDot = createNotificationDot({ visible: false });
  const tankPreviewHost = el('span', { className: 'tt-side-btn__tank' });
  const hangarBtn = createSideButton({
    action: 'hangar',
    variant: 'hangar',
    iconNode: tankPreviewHost,
    labelText: tr('Ангар', 'Hangar'),
    subText: fallbackTankName(),
    ariaLabel: tr('Ангар', 'Hangar'),
    onClick: navigateTo('hangar'),
  });
  hangarBtn.iconWrap.classList.add('tt-side-btn__icon--tank');
  hangarBtn.iconWrap.append(hangarDot.element);

  const skillsDot = createNotificationDot({ visible: false });
  const skillsBtn = createSideButton({
    action: 'skills',
    variant: 'skills',
    iconNode: icon('weapon', ICON_SIZE),
    labelText: tr('Навыки', 'Skills'),
    subText: tr('Бустеры и командиры', 'Boosters and commanders'),
    ariaLabel: tr(
      'Навыки: бустеры и командиры',
      'Skills: boosters and commanders',
    ),
    onClick: navigateTo('skills'),
  });
  skillsBtn.iconWrap.append(skillsDot.element);

  const shopBadge = el('span', {
    className: 'tt-side-btn__badge',
    text: tr('БЕСПЛАТНО', 'FREE'),
  });
  shopBadge.hidden = true;
  const shopBtn = createSideButton({
    action: 'shop',
    variant: 'shop',
    iconNode: icon('shop', ICON_SIZE),
    labelText: tr('Магазин', 'Shop'),
    ariaLabel: tr('Магазин', 'Shop'),
    onClick: navigateTo('shop'),
  });
  shopBtn.body.append(shopBadge);

  const leftRoot = el(
    'div',
    { className: 'tt-sidecol tt-sidecol--left', dataset: { sideColumn: 'left' } },
    missionsBtn.button,
    calendarBtn.button,
    leagueBtn.button,
    achievementsBtn.button,
  );
  const rightRoot = el(
    'div',
    { className: 'tt-sidecol tt-sidecol--right', dataset: { sideColumn: 'right' } },
    hangarBtn.button,
    skillsBtn.button,
    shopBtn.button,
  );

  // --- Обновление по состоянию и времени -------------------------------------

  function updateMissions(progress: GameProgress): void {
    const summary = getDailyMissionsSummary(progress);
    const total = summary.total > 0 ? summary.total : DAILY_MISSIONS_COUNT;
    const completed = Math.min(Math.max(0, summary.completed), total);
    const countText = `${completed}/${total}`;
    setText(missionsCountEl, countText);
    const alert = shouldShowMissionsBadge(progress);
    missionsDot.setVisible(alert);
    missionsBtn.button.classList.toggle('is-ready', alert);
    const label = alert
      ? tr(
          `Миссии: выполнено ${completed} из ${total}, есть награда к получению`,
          `Missions: ${completed} of ${total} completed, reward available`,
        )
      : tr(
          `Миссии: выполнено ${completed} из ${total}`,
          `Missions: ${completed} of ${total} completed`,
        );
    setAriaLabel(missionsBtn.button, label);
    missionsBtn.button.title = label;
  }

  function updateCalendar(progress: GameProgress, now: number): void {
    const alert = shouldShowCalendarBadge(progress, now);
    calendarDot.setVisible(alert);
    calendarBtn.button.classList.toggle('is-attention', alert);
    const label = alert
      ? tr(
          `Календарь входа: ${LOGIN_CALENDAR_DAYS} дней, награда за сегодня не получена`,
          `Login calendar: ${LOGIN_CALENDAR_DAYS} days, today's reward not claimed`,
        )
      : tr(
          `Календарь входа: ${LOGIN_CALENDAR_DAYS} дней`,
          `Login calendar: ${LOGIN_CALENDAR_DAYS} days`,
        );
    setAriaLabel(calendarBtn.button, label);
    calendarBtn.button.title = label;
  }

  function updateLeague(progress: GameProgress): void {
    const summary = getLeagueSummary(progress);
    if (leagueBtn.subEl) {
      setText(leagueBtn.subEl, `${summary.league.name} • #${summary.rank}`);
    }
    leagueBtn.iconWrap.style.setProperty('--league-color', summary.league.color);
    const label = tr(
      `Лига: ${summary.league.name}, место ${summary.rank}, трофеев ${formatNumber(summary.trophies)}`,
      `League: ${summary.league.name}, rank ${summary.rank}, trophies ${formatNumber(summary.trophies)}`,
    );
    setAriaLabel(leagueBtn.button, label);
    leagueBtn.button.title = label;
  }

  function updateAchievements(progress: GameProgress): void {
    const claimable = getClaimableAchievementTiers(progress).length;
    const alert = shouldShowAchievementTiersBadge(progress);
    achievementsCountEl.hidden = claimable <= 0;
    setText(achievementsCountEl, String(claimable));
    achievementsDot.setVisible(alert);
    const label = alert
      ? tr(
          `Достижения: готово наград к получению ${claimable}`,
          `Achievements: ${claimable} rewards ready to claim`,
        )
      : tr(
          'Достижения: нет готовых наград',
          'Achievements: no rewards ready to claim',
        );
    setAriaLabel(achievementsBtn.button, label);
    achievementsBtn.button.title = label;
  }

  function updateHangar(progress: GameProgress): void {
    const tankId = progress.selectedTankId;
    const skin = getSelectedSkinId(progress, tankId);
    if (tankId !== lastTankId || skin !== lastSkinKey) {
      lastTankId = tankId;
      lastSkinKey = skin;
      clear(tankPreviewHost);
      tankPreviewHost.append(tankSvg(tankId, { width: TANK_PREVIEW_WIDTH, skin }));
      lastTankName = getTankConfig(tankId)?.name ?? fallbackTankName();
      if (hangarBtn.subEl) {
        setText(hangarBtn.subEl, lastTankName);
      }
    }
    const alert = shouldShowHangarBadge(progress);
    hangarDot.setVisible(alert);
    const label = alert
      ? tr(
          `Ангар: ${lastTankName}. Доступно улучшение`,
          `Hangar: ${lastTankName}. Upgrade available`,
        )
      : tr(`Ангар: ${lastTankName}`, `Hangar: ${lastTankName}`);
    setAriaLabel(hangarBtn.button, label);
    hangarBtn.button.title = label;
  }

  function updateSkills(progress: GameProgress): void {
    const alert = shouldShowSkillsBadge(progress);
    skillsDot.setVisible(alert);
    const label = alert
      ? tr(
          'Навыки: бустеры и командиры. Доступно улучшение',
          'Skills: boosters and commanders. Upgrade available',
        )
      : tr('Навыки: бустеры и командиры', 'Skills: boosters and commanders');
    setAriaLabel(skillsBtn.button, label);
    skillsBtn.button.title = label;
  }

  function updateShop(progress: GameProgress, now: number): void {
    const freeReady = shouldShowShopBadge(progress, now);
    shopBadge.hidden = !freeReady;
    shopBtn.button.classList.toggle('is-free', freeReady);
    const label = freeReady
      ? tr('Магазин: доступен бесплатный сундук', 'Shop: free chest available')
      : tr('Магазин', 'Shop');
    setAriaLabel(shopBtn.button, label);
    shopBtn.button.title = label;
  }

  function updateAll(progress: GameProgress, now: number): void {
    if (destroyed) {
      return;
    }
    lastProgress = progress;
    updateMissions(progress);
    updateCalendar(progress, now);
    updateLeague(progress);
    updateAchievements(progress);
    updateHangar(progress);
    updateSkills(progress);
    updateShop(progress, now);
  }

  leftSlot.append(leftRoot);
  rightSlot.append(rightRoot);
  updateAll(lastProgress, Date.now());

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed) {
      return;
    }
    updateAll(state.progress, Date.now());
  });

  // Календарь и бесплатный сундук зависят от текущего времени — обновляем бейджи.
  const refreshTimer = window.setInterval(() => {
    if (destroyed) {
      return;
    }
    updateAll(lastProgress, Date.now());
  }, TIME_REFRESH_INTERVAL_MS);

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      window.clearInterval(refreshTimer);
      missionsDot.destroy();
      calendarDot.destroy();
      achievementsDot.destroy();
      hangarDot.destroy();
      skillsDot.destroy();
      leftRoot.remove();
      rightRoot.remove();
    },
  };
}
