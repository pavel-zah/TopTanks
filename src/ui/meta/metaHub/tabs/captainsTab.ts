// Вкладка «Капитаны» единого мета-хаба: 4 крупные карточки капитанов
// (иконка, крупный бонус, состояние: закрыто до 3 уровня / доступен для найма /
// открыт / активен). Сохранение проверок и тостов старого экрана Skills.ts.

import {
  clear,
  createButton3D,
  el,
  formatNumber,
  icon,
} from '../../index';
import type { Button3DHandle, Button3DOptions, Button3DScheme, IconName } from '../../index';
import type { ScreenContext, ScreenHandle } from '../../../../meta/app/contracts';
import { tr } from '../../../../i18n.ts';
import {
  CAPTAIN_DEFS,
  CAPTAINS_UNLOCK_PLAYER_LEVEL,
  TITAN_SUDDEN_DEATH_SHIELD_HP,
} from '../../../../meta/config/index.ts';
import type { CaptainDef } from '../../../../meta/config/index.ts';
import {
  canUnlockCaptain,
  isCaptainsUnlocked,
} from '../../../../meta/logic/loadout.ts';
import type { GameProgress } from '../../../../meta/types.ts';

const STYLE_ID = 'tt-metahub-captains-tab-styles';
const TAB_HEADING_ID = 'tt-metahub-captains-title';
const CAPTAIN_ICON_SIZE = 64;
const CAPTAIN_LOCK_ICON_SIZE = 34;
const HEADER_ICON_SIZE = 20;

function getCaptainsLockedText(): string {
  return tr(
    `Откроется на ${CAPTAINS_UNLOCK_PLAYER_LEVEL} уровне игрока`,
    `Unlocks at player level ${CAPTAINS_UNLOCK_PLAYER_LEVEL}`,
  );
}

interface CaptainVisual {
  color: string;
  iconName: IconName;
  bonusText: string;
}

function getDefaultCaptainVisual(): CaptainVisual {
  return {
    color: '#94a3b8',
    iconName: 'captain',
    bonusText: tr('Бонус капитана', 'Captain bonus'),
  };
}

function getCaptainVisual(captainId: string): CaptainVisual {
  switch (captainId) {
    case 'sergeant':
      return {
        color: '#cbd5e1',
        iconName: 'fire',
        bonusText: tr('+10% урона по бочкам', '+10% barrel damage'),
      };
    case 'storm':
      return {
        color: '#7dd3fc',
        iconName: 'weapon',
        bonusText: tr('Ветер -30%', 'Wind -30%'),
      };
    case 'cryo':
      return {
        color: '#f0abfc',
        iconName: 'snowflake',
        bonusText: tr('Ящики ближе на 25%', 'Crates 25% closer'),
      };
    case 'titan':
      return {
        color: '#fde047',
        iconName: 'crown',
        bonusText: tr(
          `Щит +${formatNumber(TITAN_SUDDEN_DEATH_SHIELD_HP)} HP`,
          `Shield +${formatNumber(TITAN_SUDDEN_DEATH_SHIELD_HP)} HP`,
        ),
      };
    default:
      return getDefaultCaptainVisual();
  }
}

const CAPTAINS_CSS = `
.tt-metahub-captains {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  color: #ffffff;
}
.tt-metahub-captains__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-metahub-captains__title {
  margin: 0;
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: clamp(20px, 2.6vw, 32px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captains__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex: 0 0 auto;
  min-height: 40px;
  padding: 6px 14px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 10px;
  background: rgba(30, 41, 59, 0.92);
  box-shadow:
    0 4px 10px rgba(2, 6, 23, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  color: #ffffff;
  font-size: 16px;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captains__badge svg {
  display: block;
  width: 22px;
  height: 22px;
}
.tt-metahub-captains__badge.is-locked {
  gap: 0;
  min-width: 40px;
  height: 40px;
  padding: 6px;
  border-color: rgba(251, 191, 36, 0.55);
  color: #fde047;
  box-shadow:
    0 4px 10px rgba(2, 6, 23, 0.35),
    0 0 14px rgba(251, 191, 36, 0.22),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.tt-metahub-captains__body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

.tt-metahub-captains__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(190px, 1fr));
  gap: 12px;
  flex: 1 1 auto;
  min-height: 0;
  align-content: stretch;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  padding: 8px 10px max(12px, env(safe-area-inset-bottom, 0px)) 8px;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.45) transparent;
}
.tt-metahub-captains__grid::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.tt-metahub-captains__grid::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.42);
  border-radius: 6px;
}
.tt-metahub-captains__grid::-webkit-scrollbar-track {
  background: transparent;
}

.tt-metahub-captain-card {
  --cap-color: #94a3b8;
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
  min-height: 0;
  padding: 16px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 12px;
  color: #ffffff;
  background: rgba(30, 41, 59, 0.92);
  box-shadow:
    0 8px 18px rgba(2, 6, 23, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  overflow: hidden;
}
.tt-metahub-captain-card::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: radial-gradient(115% 95% at 0% 50%, var(--cap-color), transparent 52%);
  opacity: 0.16;
}
.tt-metahub-captain-card > * {
  position: relative;
  z-index: 1;
}
.tt-metahub-captain-card.is-active {
  border-color: rgba(253, 224, 71, 0.75);
  box-shadow:
    0 0 0 3px #fde047,
    0 0 0 6px rgba(253, 224, 71, 0.22),
    0 10px 20px rgba(2, 6, 23, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
}
.tt-metahub-captain-card.is-locked-level {
  background: rgba(30, 41, 59, 0.72);
  border-color: rgba(148, 163, 184, 0.12);
  box-shadow:
    0 6px 14px rgba(2, 6, 23, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
}
.tt-metahub-captain-card.is-locked-level::before {
  opacity: 0.08;
}

.tt-metahub-captain-card__emblem {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 100px;
  height: 100px;
  border: 3px solid var(--cap-color);
  border-radius: 12px;
  background:
    radial-gradient(circle at 50% 26%, rgba(255, 255, 255, 0.22), rgba(15, 23, 42, 0.9) 74%);
  box-shadow:
    0 0 18px var(--cap-color),
    inset 0 2px 0 rgba(255, 255, 255, 0.16);
}
.tt-metahub-captain-card.is-locked-level .tt-metahub-captain-card__emblem {
  box-shadow:
    0 0 10px rgba(148, 163, 184, 0.3),
    inset 0 2px 0 rgba(255, 255, 255, 0.12);
}
.tt-metahub-captain-card__emblem > svg {
  display: block;
  width: 64px;
  height: 64px;
}
.tt-metahub-captain-card__emblem-lock {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
}
.tt-metahub-captain-card__emblem-lock svg {
  display: block;
  width: 34px;
  height: 34px;
}

.tt-metahub-captain-card__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 auto;
  align-self: stretch;
  min-width: 0;
  min-height: 0;
}
.tt-metahub-captain-card__name {
  margin: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: 22px;
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captain-card__bonus {
  margin: 0;
  color: #ffffff;
  font-size: 30px;
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.01em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  overflow-wrap: anywhere;
}

.tt-metahub-captain-card__footer {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding-top: 6px;
  min-width: 0;
}
.tt-metahub-captains .tt-metahub-captain-card__btn {
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  min-height: 62px;
  padding: 10px 16px;
  gap: 10px;
  border-radius: 12px;
  font-size: 22px;
  line-height: 1.05;
  letter-spacing: 0.03em;
}
.tt-metahub-captains .tt-metahub-captain-card__btn .tt-btn__icon svg {
  display: block;
  width: 24px;
  height: 24px;
}
.tt-metahub-captains .tt-metahub-captain-card__btn.is-active-state {
  opacity: 1;
  filter: none;
  transform: none;
  cursor: default;
  box-shadow:
    0 5px 0 var(--tt-btn-edge),
    0 9px 14px rgba(2, 6, 23, 0.4),
    inset 0 3px 0 rgba(255, 255, 255, 0.4),
    inset 0 -3px 0 rgba(0, 0, 0, 0.16);
}
.tt-metahub-captains .tt-metahub-captain-card__btn.is-locked-state:disabled {
  opacity: 0.78;
  filter: grayscale(0.35) brightness(0.92);
  transform: none;
  cursor: not-allowed;
}

@media (max-height: 560px), (max-width: 760px) {
  .tt-metahub-captains {
    gap: 6px;
  }
  .tt-metahub-captains__title {
    font-size: 20px;
  }
  .tt-metahub-captains__badge {
    gap: 6px;
    min-height: 32px;
    padding: 4px 10px;
    font-size: 16px;
  }
  .tt-metahub-captains__badge svg {
    width: 18px;
    height: 18px;
  }
  .tt-metahub-captains__badge.is-locked {
    min-width: 32px;
    height: 32px;
    padding: 4px;
  }
  .tt-metahub-captains__grid {
    grid-template-rows: repeat(2, minmax(176px, 1fr));
    gap: 8px;
    padding: 6px 8px max(12px, env(safe-area-inset-bottom, 0px)) 6px;
  }
  .tt-metahub-captain-card {
    gap: 10px;
    padding: 10px;
  }
  .tt-metahub-captain-card__emblem {
    width: 88px;
    height: 88px;
    border-width: 2px;
  }
  .tt-metahub-captain-card__emblem > svg {
    width: 56px;
    height: 56px;
  }
  .tt-metahub-captain-card__emblem-lock svg {
    width: 28px;
    height: 28px;
  }
  .tt-metahub-captain-card__name {
    font-size: 20px;
  }
  .tt-metahub-captain-card__bonus {
    font-size: 26px;
  }
  .tt-metahub-captain-card__footer {
    padding-top: 4px;
  }
  .tt-metahub-captains .tt-metahub-captain-card__btn {
    min-height: 58px;
    padding: 8px 12px;
    gap: 8px;
    font-size: 20px;
  }
  .tt-metahub-captains .tt-metahub-captain-card__btn .tt-btn__icon svg {
    width: 20px;
    height: 20px;
  }
}

@media (max-height: 460px) {
  .tt-metahub-captains__grid {
    grid-template-rows: repeat(2, minmax(126px, 1fr));
    gap: 6px;
    padding: 4px 6px max(12px, env(safe-area-inset-bottom, 0px)) 4px;
  }
  .tt-metahub-captain-card {
    gap: 8px;
    padding: 8px;
    border-radius: 10px;
  }
  .tt-metahub-captain-card__emblem {
    width: 76px;
    height: 76px;
    border-radius: 10px;
  }
  .tt-metahub-captain-card__emblem > svg {
    width: 48px;
    height: 48px;
  }
  .tt-metahub-captain-card__emblem-lock svg {
    width: 24px;
    height: 24px;
  }
  .tt-metahub-captain-card__body {
    gap: 4px;
  }
  .tt-metahub-captain-card__name {
    font-size: 18px;
  }
  .tt-metahub-captain-card__bonus {
    font-size: 20px;
  }
  .tt-metahub-captain-card__footer {
    padding-top: 2px;
  }
  .tt-metahub-captains .tt-metahub-captain-card__btn {
    min-height: 44px;
    padding: 6px 10px;
    gap: 6px;
    border-radius: 10px;
    font-size: 18px;
  }
  .tt-metahub-captains .tt-metahub-captain-card__btn .tt-btn__icon svg {
    width: 18px;
    height: 18px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-metahub-captain-card {
    transition: none;
  }
}
`;

function ensureCaptainsStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CAPTAINS_CSS;
  document.head.append(style);
}

function crystalsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  let ruWord = 'кристаллов';
  if (mod10 === 1 && mod100 !== 11) {
    ruWord = 'кристалл';
  } else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    ruWord = 'кристалла';
  }
  return tr(ruWord, count === 1 ? 'crystal' : 'crystals');
}

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Монтирует вкладку «Капитаны» в контейнер хаба и возвращает дескриптор очистки. */
export function mountCaptainsTab(container: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureCaptainsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let actionButtons: Button3DHandle[] = [];

  // --- Заголовок и счётчик нанятых ------------------------------------------

  const headerBadgeEl = el('span', { className: 'tt-metahub-captains__badge' });
  const header = el(
    'div',
    { className: 'tt-metahub-captains__head' },
    el('h2', {
      className: 'tt-metahub-captains__title',
      text: tr('КАПИТАНЫ', 'CAPTAINS'),
      attrs: { id: TAB_HEADING_ID },
    }),
    headerBadgeEl,
  );

  const captainsBody = el('div', { className: 'tt-metahub-captains__body' });

  const root = el(
    'div',
    {
      className: 'tt-metahub-captains',
      attrs: { 'data-metahub-tab': 'captains' },
    },
    header,
    captainsBody,
  );
  container.append(root);

  // --- Действия --------------------------------------------------------------

  function addActionButton(options: Button3DOptions): Button3DHandle {
    const handle = createButton3D(options);
    actionButtons.push(handle);
    return handle;
  }

  function handleUnlockCaptain(def: CaptainDef): void {
    if (destroyed) {
      return;
    }
    if (ctx.store.unlockCaptain(def.id)) {
      ctx.toast(
        tr(`Командир открыт: ${def.title}`, `Captain unlocked: ${def.title}`),
      );
      return;
    }
    const progress = ctx.store.getState().progress;
    if (!isCaptainsUnlocked(progress)) {
      ctx.toast(getCaptainsLockedText());
      return;
    }
    if (progress.meta.unlockedCaptains.includes(def.id)) {
      ctx.toast(
        tr(`Командир уже открыт: ${def.title}`, `Captain already unlocked: ${def.title}`),
      );
      return;
    }
    const gems = toNonNegativeInt(progress.gems);
    if (def.gemCost > gems) {
      const short = def.gemCost - gems;
      ctx.toast(
        tr(
          `Не хватает ${formatNumber(short)} ${crystalsWord(short)} на командира «${def.title}»`,
          `Need ${formatNumber(short)} more ${crystalsWord(short)} to unlock captain "${def.title}"`,
        ),
      );
      return;
    }
    ctx.toast(
      tr(`Не удалось открыть командира: ${def.title}`, `Failed to unlock captain: ${def.title}`),
    );
  }

  function handleSelectCaptain(captainId: string | null, def: CaptainDef): void {
    if (destroyed) {
      return;
    }
    if (ctx.store.selectCaptain(captainId)) {
      ctx.toast(
        captainId === null
          ? tr('Активный командир снят', 'Active captain removed')
          : tr(`Командир выбран: ${def.title}`, `Captain selected: ${def.title}`),
      );
      return;
    }
    ctx.toast(
      captainId === null
        ? tr('Не удалось снять командира', 'Failed to remove captain')
        : tr(
            `Не удалось выбрать командира: ${def.title}`,
            `Failed to select captain: ${def.title}`,
          ),
    );
  }

  // --- Карточки --------------------------------------------------------------

  function createCaptainEmblem(visual: CaptainVisual, lockedByLevel: boolean): HTMLElement {
    const emblem = el('span', {
      className: 'tt-metahub-captain-card__emblem',
      attrs: { 'aria-hidden': 'true' },
    });
    emblem.append(icon(visual.iconName, CAPTAIN_ICON_SIZE));
    if (lockedByLevel) {
      const lockOverlay = el('span', {
        className: 'tt-metahub-captain-card__emblem-lock',
        attrs: { 'aria-hidden': 'true' },
      });
      lockOverlay.append(icon('lock', CAPTAIN_LOCK_ICON_SIZE));
      emblem.append(lockOverlay);
    }
    return emblem;
  }

  function createLockedCaptainCard(def: CaptainDef): HTMLElement {
    const visual = getCaptainVisual(def.id);
    const lockedText = getCaptainsLockedText();

    const button = addActionButton({
      label: tr('Закрыто', 'Locked'),
      scheme: 'neutral',
      size: 'lg',
      icon: 'lock',
      className: 'tt-metahub-captain-card__btn is-locked-state',
      disabled: true,
      onClick: () => undefined,
    });
    button.element.title = lockedText;
    button.element.setAttribute(
      'aria-label',
      tr(
        `Открыть командира «${def.title}» пока нельзя: ${lockedText}`,
        `Cannot unlock captain "${def.title}" yet: ${lockedText}`,
      ),
    );

    return el(
      'article',
      {
        className: 'tt-metahub-captain-card is-locked-level',
        attrs: {
          role: 'listitem',
          'aria-disabled': 'true',
          'aria-label': `${def.title}. ${visual.bonusText}. ${lockedText}`,
        },
        dataset: { captain: def.id },
        style: { '--cap-color': visual.color },
      },
      createCaptainEmblem(visual, true),
      el(
        'div',
        { className: 'tt-metahub-captain-card__body' },
        el('h3', {
          className: 'tt-metahub-captain-card__name',
          text: def.title,
          attrs: { title: def.title },
        }),
        el('p', { className: 'tt-metahub-captain-card__bonus', text: visual.bonusText }),
        el('div', { className: 'tt-metahub-captain-card__footer' }, button.element),
      ),
    );
  }

  function createCaptainCard(
    def: CaptainDef,
    progress: GameProgress,
    unlocked: boolean,
    active: boolean,
  ): HTMLElement {
    const visual = getCaptainVisual(def.id);
    const isActive = unlocked && active;

    const footer = el('div', { className: 'tt-metahub-captain-card__footer' });

    if (unlocked) {
      if (isActive) {
        const button = addActionButton({
          label: tr('Активен', 'Active'),
          scheme: 'gold',
          size: 'lg',
          icon: 'check',
          className: 'tt-metahub-captain-card__btn is-active-state',
          onClick: () => handleSelectCaptain(null, def),
        });
        const hint = tr(
          `Нажмите, чтобы снять активного командира «${def.title}»`,
          `Tap to remove active captain "${def.title}"`,
        );
        button.element.title = hint;
        button.element.setAttribute('aria-label', hint);
        footer.append(button.element);
      } else {
        const button = addActionButton({
          label: tr('Выбрать', 'Select'),
          scheme: 'green',
          size: 'lg',
          icon: 'check',
          className: 'tt-metahub-captain-card__btn',
          onClick: () => handleSelectCaptain(def.id, def),
        });
        const hint = tr(
          `Сделать командира «${def.title}» активным`,
          `Make captain "${def.title}" active`,
        );
        button.element.title = hint;
        button.element.setAttribute('aria-label', hint);
        footer.append(button.element);
      }
    } else {
      const canUnlock = canUnlockCaptain(progress, def.id);
      const paid = def.gemCost > 0;
      const scheme: Button3DScheme = paid ? 'gold' : 'green';
      const button = addActionButton({
        label: paid ? formatNumber(def.gemCost) : tr('Открыть', 'Unlock'),
        scheme,
        size: 'lg',
        icon: paid ? 'gem' : 'gift',
        className: 'tt-metahub-captain-card__btn',
        disabled: !canUnlock,
        onClick: () => handleUnlockCaptain(def),
      });
      if (canUnlock) {
        const hint = paid
          ? tr(
              `Открыть командира «${def.title}» за ${formatNumber(def.gemCost)} ${crystalsWord(def.gemCost)}`,
              `Unlock captain "${def.title}" for ${formatNumber(def.gemCost)} ${crystalsWord(def.gemCost)}`,
            )
          : tr(
              `Открыть бесплатного командира «${def.title}»`,
              `Unlock free captain "${def.title}"`,
            );
        button.element.title = hint;
        button.element.setAttribute('aria-label', hint);
      } else {
        const gems = toNonNegativeInt(progress.gems);
        const short = Math.max(0, def.gemCost - gems);
        const hint = paid
          ? tr(
              `Не хватает ${formatNumber(short)} ${crystalsWord(short)} (цена ${formatNumber(def.gemCost)}, у вас ${formatNumber(gems)})`,
              `Need ${formatNumber(short)} more ${crystalsWord(short)} (price ${formatNumber(def.gemCost)}, you have ${formatNumber(gems)})`,
            )
          : tr('Командир сейчас недоступен', 'Captain is currently unavailable');
        button.element.title = hint;
        button.element.setAttribute(
          'aria-label',
          tr(
            `Открыть командира «${def.title}» пока нельзя: ${hint}`,
            `Cannot unlock captain "${def.title}" yet: ${hint}`,
          ),
        );
      }
      footer.append(button.element);
    }

    const statusSuffix = isActive
      ? tr('. Активен', '. Active')
      : unlocked
        ? tr('. Открыт', '. Unlocked')
        : tr('. Доступен для найма', '. Available for hire');

    return el(
      'article',
      {
        className: `tt-metahub-captain-card${isActive ? ' is-active' : ''}${
          unlocked ? ' is-unlocked' : ' is-hire'
        }`,
        attrs: {
          role: 'listitem',
          'aria-label': `${def.title}, ${visual.bonusText}${statusSuffix}`,
        },
        dataset: { captain: def.id },
        style: { '--cap-color': visual.color },
      },
      createCaptainEmblem(visual, false),
      el(
        'div',
        { className: 'tt-metahub-captain-card__body' },
        el('h3', {
          className: 'tt-metahub-captain-card__name',
          text: def.title,
          attrs: { title: def.title },
        }),
        el('p', { className: 'tt-metahub-captain-card__bonus', text: visual.bonusText }),
        footer,
      ),
    );
  }

  // --- Отрисовка -------------------------------------------------------------

  function renderHeaderBadge(progress: GameProgress): void {
    clear(headerBadgeEl);
    if (!isCaptainsUnlocked(progress)) {
      const lockedText = getCaptainsLockedText();
      headerBadgeEl.className = 'tt-metahub-captains__badge is-locked';
      headerBadgeEl.append(icon('lock', HEADER_ICON_SIZE));
      headerBadgeEl.setAttribute('title', lockedText);
      headerBadgeEl.setAttribute(
        'aria-label',
        tr(
          `Капитаны откроются на ${CAPTAINS_UNLOCK_PLAYER_LEVEL} уровне игрока`,
          `Captains unlock at player level ${CAPTAINS_UNLOCK_PLAYER_LEVEL}`,
        ),
      );
      return;
    }
    headerBadgeEl.removeAttribute('title');
    const unlockedIds = progress.meta.unlockedCaptains;
    const hiredCount = CAPTAIN_DEFS.filter((def) => unlockedIds.includes(def.id)).length;
    headerBadgeEl.className = 'tt-metahub-captains__badge';
    headerBadgeEl.append(
      icon('captain', HEADER_ICON_SIZE),
      el('span', {
        text: tr(
          `Нанято: ${hiredCount} / ${CAPTAIN_DEFS.length}`,
          `Hired: ${hiredCount} / ${CAPTAIN_DEFS.length}`,
        ),
      }),
    );
    headerBadgeEl.setAttribute(
      'aria-label',
      tr(
        `Нанято капитанов: ${hiredCount} из ${CAPTAIN_DEFS.length}`,
        `Captains hired: ${hiredCount} of ${CAPTAIN_DEFS.length}`,
      ),
    );
  }

  function renderCaptains(progress: GameProgress): void {
    renderHeaderBadge(progress);
    clear(captainsBody);

    const grid = el('div', {
      className: 'tt-metahub-captains__grid',
      attrs: { role: 'list', 'aria-labelledby': TAB_HEADING_ID },
    });

    if (!isCaptainsUnlocked(progress)) {
      for (const def of CAPTAIN_DEFS) {
        grid.append(createLockedCaptainCard(def));
      }
      captainsBody.append(grid);
      return;
    }

    const unlockedIds = progress.meta.unlockedCaptains;
    const activeId = progress.meta.activeCaptainId;
    for (const def of CAPTAIN_DEFS) {
      grid.append(
        createCaptainCard(
          def,
          progress,
          unlockedIds.includes(def.id),
          activeId === def.id,
        ),
      );
    }
    captainsBody.append(grid);
  }

  function render(progress: GameProgress): void {
    for (const button of actionButtons) {
      button.destroy();
    }
    actionButtons = [];
    renderCaptains(progress);
  }

  // --- Жизненный цикл --------------------------------------------------------

  render(lastProgress);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    render(state.progress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      for (const button of actionButtons) {
        button.destroy();
      }
      actionButtons = [];
      root.remove();
    },
  };
}
