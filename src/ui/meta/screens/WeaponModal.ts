// Модалка «Оружие и Мастерство» (S8): слева шкала мастерства 0/30 и 6 бонусов
// из MASTERY_BONUSES, справа — 6 пушек танка с ромбиками уровня, ценой в шестерёнках,
// кнопками «УЛУЧШИТЬ» / «ВЫБРАТЬ». Подписана на store и чистит ресурсы при закрытии.

import { clear, createButton3D, createModal, el, formatNumber, icon } from '../index';
import type { Button3DHandle, Button3DScheme, IconName } from '../index';
import type { ScreenContext, ScreenHandle } from '../../../meta/app/contracts';
import {
  MASTERY_BONUSES,
  MAX_TANK_STARS,
  META_WEAPON_MAX_LEVEL,
  getMetaWeapon,
  getTankConfig,
} from '../../../meta/config/index.ts';
import type { TankConfig } from '../../../meta/config/index.ts';
import {
  MAX_MASTERY_UPGRADES,
  canUpgradeWeapon,
  getMasteryBonuses,
  getMasteryUpgradeCount,
  getWeaponLevel,
  getWeaponUpgradeCost,
} from '../../../meta/logic/progression.ts';
import {
  INITIAL_UNLOCKED_WEAPON_SLOTS,
  isHangarWeaponUnlocked,
} from '../../../meta/logic/selectors.ts';
import type { GameProgress } from '../../../meta/types.ts';

const STYLE_ID = 'tt-s8-weapon-modal';
const HINT_DURATION_MS = 2200;
const BONUS_STATE_ICON_SIZE = 14;
const WEAPON_ICON_SIZE = 26;
const COST_ICON_SIZE = 14;

const WEAPON_MODAL_CSS = `
.tt-modal.tt-weapon-modal {
  width: min(920px, 100%);
  padding: 12px 14px 12px;
}
.tt-weapon { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.tt-weapon__grid {
  display: grid;
  grid-template-columns: minmax(200px, 0.82fr) minmax(0, 1.35fr);
  gap: 12px;
  align-items: start;
  min-width: 0;
}

/* Левая колонка: мастерство и бонусы */
.tt-weapon__mastery {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 10px;
  border: 1px solid var(--tt-panel-border);
  border-radius: var(--tt-radius-md);
  background: rgba(20, 10, 50, 0.5);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.tt-weapon__mastery-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.tt-weapon__mastery-count {
  color: #fde68a;
  font-size: 15px;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.5);
}
.tt-weapon__mastery .tt-progress { height: 10px; }
.tt-weapon__mastery-note {
  margin: 0;
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 600;
  line-height: 1.3;
}
.tt-weapon__bonuses { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.tt-weapon__bonus {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 5px 8px;
  border: 1px solid rgba(196, 181, 253, 0.2);
  border-radius: 10px;
  background: rgba(15, 8, 40, 0.45);
  color: var(--tt-text-muted);
  transition: border-color 0.12s ease, background 0.12s ease, color 0.12s ease;
}
.tt-weapon__bonus.is-active {
  border-color: rgba(163, 230, 53, 0.6);
  background: linear-gradient(180deg, rgba(101, 163, 13, 0.32), rgba(54, 83, 20, 0.28));
  color: #ecfccb;
}
.tt-weapon__bonus.is-next {
  border-color: #fde047;
  border-style: dashed;
  color: #fef9c3;
  box-shadow: 0 0 0 2px rgba(253, 224, 71, 0.18);
}
.tt-weapon__bonus-threshold {
  flex: 0 0 auto;
  min-width: 46px;
  padding: 2px 5px;
  border-radius: var(--tt-radius-pill);
  background: rgba(10, 4, 30, 0.55);
  color: #fde68a;
  font-size: 9px;
  font-weight: 800;
  line-height: 1.25;
  text-align: center;
  white-space: nowrap;
}
.tt-weapon__bonus.is-active .tt-weapon__bonus-threshold {
  background: rgba(101, 163, 13, 0.55);
  color: #ffffff;
}
.tt-weapon__bonus.is-next .tt-weapon__bonus-threshold {
  background: #fde047;
  color: #3b2004;
}
.tt-weapon__bonus-text {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
}
.tt-weapon__bonus-state {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
}
.tt-weapon__bonus-state svg { display: block; width: 100%; height: 100%; }
.tt-weapon__bonus.is-active .tt-weapon__bonus-state { color: #a3e635; }
.tt-weapon__bonus.is-next .tt-weapon__bonus-state { color: #fde047; }
.tt-weapon__bonus.is-locked .tt-weapon__bonus-state { color: rgba(196, 181, 253, 0.45); }

/* Правая колонка: список пушек */
.tt-weapon__list-wrap { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.tt-weapon__list-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.tt-weapon__list-title {
  margin: 0;
  min-width: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.03em;
  line-height: 1.2;
  text-overflow: ellipsis;
  text-transform: uppercase;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.5);
  white-space: nowrap;
}
.tt-weapon__list-note {
  flex: 0 0 auto;
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
}
.tt-weapon__list { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.tt-weapon__row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 7px 8px;
  border: 1px solid rgba(196, 181, 253, 0.22);
  border-radius: 12px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.07), rgba(255, 255, 255, 0.02)),
    rgba(30, 15, 68, 0.6);
  transition: border-color 0.12s ease, box-shadow 0.12s ease;
}
.tt-weapon__row.is-focused { border-color: rgba(56, 189, 248, 0.7); }
.tt-weapon__row.is-selectable { cursor: pointer; }
.tt-weapon__row.is-selectable:hover { border-color: rgba(253, 224, 71, 0.55); }
.tt-weapon__row.is-selected {
  border-color: #fde047;
  box-shadow:
    0 0 0 2px rgba(253, 224, 71, 0.25),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.tt-weapon__row.is-locked { background: rgba(18, 9, 42, 0.62); }
.tt-weapon__row.is-locked .tt-weapon__icon { filter: saturate(0.4) brightness(0.8); }
.tt-weapon__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 42px;
  height: 42px;
  border: 1px solid rgba(253, 224, 71, 0.35);
  border-radius: 12px;
  background: linear-gradient(180deg, #5b34aa, #2a155e);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 3px 0 rgba(20, 8, 50, 0.65);
}
.tt-weapon__icon .tt-icon {
  width: ${WEAPON_ICON_SIZE}px;
  height: ${WEAPON_ICON_SIZE}px;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.4));
}
.tt-weapon__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-weapon__name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 5px;
  min-width: 0;
}
.tt-weapon__name {
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.15;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.5);
}
.tt-weapon__desc {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 600;
  line-height: 1.25;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.tt-weapon__pips-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.tt-weapon__pips { display: inline-flex; align-items: center; gap: 3px; }
.tt-weapon__pip {
  width: 8px;
  height: 8px;
  border: 1px solid rgba(196, 181, 253, 0.55);
  border-radius: 1.5px;
  background: rgba(10, 4, 30, 0.6);
  transform: rotate(45deg);
}
.tt-weapon__pip.is-filled {
  border-color: #fef08a;
  background: linear-gradient(135deg, #fef08a, #f59e0b);
  box-shadow: 0 0 6px rgba(253, 224, 71, 0.6);
}
.tt-weapon__level-text {
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.tt-weapon__state-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border: 1px solid rgba(253, 224, 71, 0.5);
  border-radius: var(--tt-radius-pill);
  background: rgba(253, 224, 71, 0.14);
  color: #fde68a;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.04em;
  line-height: 1.3;
  white-space: nowrap;
}
.tt-weapon__state-chip.is-lock {
  border-color: rgba(196, 181, 253, 0.35);
  background: rgba(15, 8, 40, 0.55);
  color: var(--tt-text-muted);
}
.tt-weapon__state-chip .tt-icon { width: 11px; height: 11px; }

.tt-weapon__actions {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 0 0 auto;
  width: clamp(118px, 16vw, 150px);
  min-width: 0;
}
.tt-weapon__buy-row { display: flex; align-items: center; gap: 4px; min-width: 0; }
.tt-weapon__cost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  flex: 0 0 auto;
  min-width: 26px;
  color: #fef3c7;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tt-weapon__cost .tt-icon { width: ${COST_ICON_SIZE}px; height: ${COST_ICON_SIZE}px; }
.tt-weapon__cost.is-short { color: #fca5a5; }
.tt-weapon__cost.is-max { color: #a3e635; font-size: 10px; }
.tt-weapon__cost.is-locked { color: var(--tt-text-muted); font-size: 10px; }
.tt-weapon__actions .tt-btn {
  width: 100%;
  min-height: 28px;
  padding: 3px 6px;
  gap: 4px;
  border-radius: 9px;
  font-size: 10px;
  letter-spacing: 0.02em;
  box-shadow:
    0 3px 0 var(--tt-btn-edge),
    0 5px 9px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.36);
}
.tt-weapon__actions .tt-btn:active:not(:disabled):not(.is-disabled) {
  transform: translateY(2px);
  box-shadow:
    0 1px 0 var(--tt-btn-edge),
    0 2px 4px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.28);
}
.tt-weapon__actions .tt-btn__icon svg { width: 12px; height: 12px; }
.tt-weapon__buy-row .tt-btn { flex: 1 1 auto; min-width: 0; }
.tt-weapon__actions .tt-btn.is-current:disabled {
  opacity: 1;
  filter: none;
  transform: none;
  box-shadow:
    0 3px 0 var(--tt-btn-edge),
    inset 0 1px 0 rgba(255, 255, 255, 0.35);
}

.tt-weapon__hint {
  min-height: 16px;
  color: #fde68a;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  opacity: 0;
  transition: opacity 0.15s ease;
}
.tt-weapon__hint.is-visible { opacity: 1; }

@media (max-height: 460px) {
  .tt-modal.tt-weapon-modal { padding: 8px 10px 8px; }
  .tt-weapon__grid { gap: 8px; }
  .tt-weapon__mastery { padding: 7px 8px; gap: 5px; }
  .tt-weapon__mastery-count { font-size: 13px; }
  .tt-weapon__mastery .tt-progress { height: 8px; }
  .tt-weapon__mastery-note { font-size: 9px; line-height: 1.25; }
  .tt-weapon__bonuses { gap: 4px; }
  .tt-weapon__bonus { padding: 3px 6px; gap: 5px; }
  .tt-weapon__bonus-threshold { min-width: 40px; padding: 1px 4px; font-size: 8px; }
  .tt-weapon__bonus-text { font-size: 10px; }
  .tt-weapon__list { gap: 4px; }
  .tt-weapon__list-title { font-size: 11px; }
  .tt-weapon__list-note { display: none; }
  .tt-weapon__row { padding: 5px 6px; gap: 6px; border-radius: 10px; }
  .tt-weapon__icon { width: 34px; height: 34px; border-radius: 10px; }
  .tt-weapon__icon .tt-icon { width: 23px; height: 23px; }
  .tt-weapon__name { font-size: 12px; }
  .tt-weapon__desc { font-size: 9.5px; }
  .tt-weapon__pip { width: 7px; height: 7px; }
  .tt-weapon__level-text { font-size: 9px; }
  .tt-weapon__state-chip { font-size: 8px; padding: 0 5px; }
  .tt-weapon__actions { width: clamp(108px, 17vw, 132px); gap: 3px; }
  .tt-weapon__actions .tt-btn {
    min-height: 24px;
    padding: 2px 5px;
    gap: 3px;
    border-radius: 8px;
    font-size: 9.5px;
    box-shadow:
      0 2px 0 var(--tt-btn-edge),
      inset 0 1px 0 rgba(255, 255, 255, 0.3);
  }
  .tt-weapon__actions .tt-btn:active:not(:disabled):not(.is-disabled) {
    transform: translateY(1px);
    box-shadow:
      0 1px 0 var(--tt-btn-edge),
      inset 0 1px 0 rgba(255, 255, 255, 0.24);
  }
  .tt-weapon__actions .tt-btn.is-current:disabled {
    box-shadow:
      0 2px 0 var(--tt-btn-edge),
      inset 0 1px 0 rgba(255, 255, 255, 0.3);
  }
  .tt-weapon__cost { font-size: 10.5px; }
  .tt-weapon__cost .tt-icon { width: 13px; height: 13px; }
  .tt-weapon__hint { min-height: 14px; font-size: 10px; }
}

@media (max-width: 560px) {
  .tt-weapon__grid { grid-template-columns: minmax(0, 1fr); }
}

@media (prefers-reduced-motion: reduce) {
  .tt-weapon__bonus,
  .tt-weapon__row,
  .tt-weapon__actions .tt-btn,
  .tt-weapon__hint { transition: none; }
}
`;

function ensureWeaponModalStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = WEAPON_MODAL_CSS;
  document.head.append(style);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toFiniteInt(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback;
}

export interface WeaponModalOptions {
  tankId: string;
  ctx: ScreenContext;
  /** Пушка, по которой кликнули в Ангаре (подсвечивается в списке). */
  initialWeaponId?: string;
  onClose?: () => void;
}

/**
 * Открывает модалку «Оружие и Мастерство» для танка tankId.
 * Монтируется через createModal в #meta-modals; возвращает ScreenHandle для закрытия/очистки.
 */
export function openWeaponModal(options: WeaponModalOptions): ScreenHandle {
  ensureWeaponModalStyles();

  const { tankId, ctx, initialWeaponId } = options;
  const store = ctx.store;
  const foundConfig = getTankConfig(tankId);
  if (!foundConfig) {
    return { destroy(): void {} };
  }
  const config: TankConfig = foundConfig;

  let destroyed = false;
  let closed = false;
  let hintTimer: number | null = null;
  let dynamicButtons: Button3DHandle[] = [];
  let unsubscribe: (() => void) | null = null;

  const gridEl = el('div', { className: 'tt-weapon__grid' });
  const hintEl = el('div', {
    className: 'tt-weapon__hint',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const content = el('div', { className: 'tt-weapon' }, gridEl, hintEl);

  function showHint(message: string): void {
    if (closed || destroyed) {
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

  function destroyDynamicButtons(): void {
    for (const handle of dynamicButtons) {
      try {
        handle.destroy();
      } catch (error) {
        console.error('[WeaponModal] button destroy failed', error);
      }
    }
    dynamicButtons = [];
  }

  function handleUpgrade(weaponId: string): void {
    if (closed || destroyed) {
      return;
    }
    const progress = store.getState().progress;
    const tank = progress.tanks[tankId];
    const meta = getMetaWeapon(weaponId);
    const name = meta?.name ?? weaponId;
    if (!tank || !tank.unlocked) {
      showHint('Танк ещё не открыт.');
      return;
    }
    if (!config.weaponIds.includes(weaponId)) {
      showHint('Это оружие принадлежит другому танку.');
      return;
    }
    if (!isHangarWeaponUnlocked(tankId, weaponId, progress)) {
      const starLabel = resolveUnlockStarLabel(weaponId);
      showHint(`«${name}» откроется на ${starLabel}.`);
      return;
    }
    const cost = getWeaponUpgradeCost(tankId, weaponId, progress);
    if (cost === null) {
      showHint(`«${name}»: максимальный уровень.`);
      return;
    }
    if (progress.parts < cost) {
      showHint(
        `Не хватает шестерёнок: нужно ${formatNumber(cost)}, есть ${formatNumber(progress.parts)}.`,
      );
      return;
    }
    if (!store.upgradeWeapon(tankId, weaponId)) {
      showHint('Не удалось улучшить оружие.');
      return;
    }
    const level = getWeaponLevel(tankId, weaponId, store.getState().progress);
    showHint(`«${name}» улучшено до уровня ${level}/${META_WEAPON_MAX_LEVEL}!`);
  }

  function handleSelect(weaponId: string): void {
    if (closed || destroyed) {
      return;
    }
    const progress = store.getState().progress;
    const tank = progress.tanks[tankId];
    const meta = getMetaWeapon(weaponId);
    const name = meta?.name ?? weaponId;
    if (!tank || !tank.unlocked) {
      showHint('Танк ещё не открыт.');
      return;
    }
    if (!isHangarWeaponUnlocked(tankId, weaponId, progress)) {
      const starLabel = resolveUnlockStarLabel(weaponId);
      showHint(`«${name}» откроется на ${starLabel}.`);
      return;
    }
    store.selectWeapon(tankId, weaponId);
    showHint(`«${name}» выбрано для боя.`);
  }

  function resolveUnlockStarLabel(weaponId: string): string {
    const slotIndex = config.weaponIds.indexOf(weaponId);
    if (slotIndex < INITIAL_UNLOCKED_WEAPON_SLOTS) {
      return '★';
    }
    const unlockStar = config.weaponUnlockStars[slotIndex - INITIAL_UNLOCKED_WEAPON_SLOTS];
    return unlockStar !== undefined ? `${unlockStar}★` : '★';
  }

  function renderMastery(progress: GameProgress): HTMLElement {
    const count = getMasteryUpgradeCount(tankId, progress);
    const activeBonuses = new Set(
      getMasteryBonuses(tankId, progress).map((bonus) => bonus.threshold),
    );
    const nextBonus = MASTERY_BONUSES.find((bonus) => !activeBonuses.has(bonus.threshold));
    const percent = clamp((count / Math.max(1, MAX_MASTERY_UPGRADES)) * 100, 0, 100);

    const bonusesList = el('div', { className: 'tt-weapon__bonuses' });
    for (const bonus of MASTERY_BONUSES) {
      const active = activeBonuses.has(bonus.threshold);
      const isNext = !active && nextBonus?.threshold === bonus.threshold;
      const stateClass = active ? 'is-active' : isNext ? 'is-next' : 'is-locked';
      const stateIcon: IconName = active ? 'check' : isNext ? 'arrow-right' : 'lock';
      const stateEl = el('span', { className: 'tt-weapon__bonus-state' });
      stateEl.append(icon(stateIcon, BONUS_STATE_ICON_SIZE));
      const tooltip = active
        ? `Активно: ${bonus.label}`
        : isNext
          ? `Следующая цель: ${bonus.threshold} апгрейдов — ${bonus.label}`
          : `Откроется на ${bonus.threshold} апгрейдах: ${bonus.label}`;
      bonusesList.append(
        el(
          'div',
          {
            className: `tt-weapon__bonus ${stateClass}`,
            attrs: { title: tooltip, 'data-threshold': String(bonus.threshold) },
          },
          el('span', {
            className: 'tt-weapon__bonus-threshold',
            text: `${bonus.threshold} апгрейдов`,
          }),
          el('span', { className: 'tt-weapon__bonus-text', text: bonus.label }),
          stateEl,
        ),
      );
    }

    return el(
      'section',
      { className: 'tt-weapon__mastery', attrs: { 'aria-label': 'Бонусы мастерства' } },
      el(
        'div',
        { className: 'tt-weapon__mastery-head' },
        el('span', { className: 'tt-label', text: 'Мастерство' }),
        el('span', {
          className: 'tt-weapon__mastery-count',
          text: `${count}/${MAX_MASTERY_UPGRADES}`,
        }),
      ),
      el(
        'div',
        {
          className: 'tt-progress tt-progress--gold',
          attrs: {
            role: 'progressbar',
            'aria-label': 'Шкала мастерства',
            'aria-valuemin': '0',
            'aria-valuemax': String(MAX_MASTERY_UPGRADES),
            'aria-valuenow': String(count),
          },
        },
        el('div', {
          className: 'tt-progress__fill',
          style: { width: `${percent.toFixed(1)}%` },
        }),
      ),
      el('p', {
        className: 'tt-weapon__mastery-note',
        text: 'Каждое улучшение любой пушки усиливает весь танк. Бонусы действуют в бою.',
      }),
      bonusesList,
    );
  }

  function renderWeapons(progress: GameProgress): HTMLElement {
    const tank = progress.tanks[tankId];
    const tankUnlocked = tank?.unlocked === true;
    const stars = clamp(toFiniteInt(tank?.stars, 1), 1, MAX_TANK_STARS);
    const validInitial =
      initialWeaponId !== undefined && config.weaponIds.includes(initialWeaponId)
        ? initialWeaponId
        : null;

    const list = el('div', { className: 'tt-weapon__list' });

    config.weaponIds.forEach((weaponId, index) => {
      const meta = getMetaWeapon(weaponId);
      const name = meta?.name ?? weaponId;
      const description = meta?.description ?? '';
      const level = getWeaponLevel(tankId, weaponId, progress);
      const unlocked = isHangarWeaponUnlocked(tankId, weaponId, progress);
      const selected = tankUnlocked && progress.selectedWeaponId === weaponId && tankId === progress.selectedTankId;
      const unlockStar =
        index >= INITIAL_UNLOCKED_WEAPON_SLOTS
          ? config.weaponUnlockStars[index - INITIAL_UNLOCKED_WEAPON_SLOTS]
          : undefined;
      const starLabel = unlockStar !== undefined ? `${unlockStar}★` : '★';
      const cost = unlocked ? getWeaponUpgradeCost(tankId, weaponId, progress) : null;
      const canUpgrade =
        unlocked && tankUnlocked && cost !== null && canUpgradeWeapon(progress, tankId, weaponId);

      // Иконка в яркой рамке
      const iconWrap = el('div', { className: 'tt-weapon__icon' });
      iconWrap.append(icon('weapon', WEAPON_ICON_SIZE));

      // Название, чип состояния, описание, ромбики уровня
      const nameRow = el(
        'div',
        { className: 'tt-weapon__name-row' },
        el('span', { className: 'tt-weapon__name', text: name }),
      );
      if (!unlocked) {
        const chip = el('span', { className: 'tt-weapon__state-chip is-lock' });
        chip.append(icon('lock', 11), el('span', { text: starLabel }));
        nameRow.append(chip);
      } else if (selected) {
        const chip = el('span', { className: 'tt-weapon__state-chip' });
        chip.append(icon('check', 11), el('span', { text: 'В бою' }));
        nameRow.append(chip);
      }

      const pips = el('span', {
        className: 'tt-weapon__pips',
        attrs: { 'aria-label': `Уровень ${level} из ${META_WEAPON_MAX_LEVEL}` },
      });
      for (let pipIndex = 0; pipIndex < META_WEAPON_MAX_LEVEL; pipIndex += 1) {
        pips.append(
          el('span', {
            className: `tt-weapon__pip${pipIndex < level ? ' is-filled' : ''}`,
            attrs: { 'aria-hidden': 'true' },
          }),
        );
      }

      const info = el(
        'div',
        { className: 'tt-weapon__info' },
        nameRow,
        el('p', {
          className: 'tt-weapon__desc',
          text: description,
          attrs: description ? { title: description } : undefined,
        }),
        el(
          'div',
          { className: 'tt-weapon__pips-row' },
          pips,
          el('span', {
            className: 'tt-weapon__level-text',
            text: `ур. ${level}/${META_WEAPON_MAX_LEVEL}`,
          }),
        ),
      );

      // Цена и кнопка «УЛУЧШИТЬ»
      let costEl: HTMLElement;
      let upgradeTitle: string;
      if (!unlocked) {
        const lockTitle = `Откроется на ${starLabel} (сейчас ${stars}★)`;
        costEl = el(
          'span',
          { className: 'tt-weapon__cost is-locked', attrs: { title: lockTitle } },
          icon('lock', COST_ICON_SIZE),
          el('span', { text: starLabel }),
        );
        upgradeTitle = `Оружие откроется на ${starLabel}`;
      } else if (cost === null) {
        costEl = el(
          'span',
          { className: 'tt-weapon__cost is-max', attrs: { title: 'Максимальный уровень оружия' } },
          icon('star', COST_ICON_SIZE),
          el('span', { text: 'МАКС' }),
        );
        upgradeTitle = 'Максимальный уровень оружия';
      } else {
        const isShort = progress.parts < cost;
        costEl = el(
          'span',
          {
            className: `tt-weapon__cost${isShort ? ' is-short' : ''}`,
            attrs: {
              title: `Стоимость: ${formatNumber(cost)} шестерёнок, есть ${formatNumber(progress.parts)}`,
            },
          },
          icon('parts', COST_ICON_SIZE),
          el('span', { text: formatNumber(cost) }),
        );
        upgradeTitle = isShort
          ? `Не хватает шестерёнок: нужно ${formatNumber(cost)}, есть ${formatNumber(progress.parts)}`
          : 'Улучшить оружие';
      }

      const upgradeButton = createButton3D({
        label: 'Улучшить',
        scheme: 'green',
        size: 'sm',
        disabled: !canUpgrade,
        onClick: () => handleUpgrade(weaponId),
      });
      upgradeButton.element.title = upgradeTitle;
      upgradeButton.element.setAttribute('aria-label', `${name}: ${upgradeTitle}`);
      dynamicButtons.push(upgradeButton);

      // Кнопка «ВЫБРАТЬ»
      let selectLabel = 'Выбрать';
      let selectDisabled = false;
      let selectScheme: Button3DScheme = 'blue';
      let selectIcon: IconName = 'check';
      let selectTitle = `Выбрать «${name}» для боя`;
      if (!unlocked) {
        selectLabel = 'Закрыто';
        selectDisabled = true;
        selectScheme = 'neutral';
        selectIcon = 'lock';
        selectTitle = `Оружие откроется на ${starLabel}`;
      } else if (selected) {
        selectLabel = 'Выбран';
        selectDisabled = true;
        selectScheme = 'gold';
        selectIcon = 'check';
        selectTitle = 'Оружие выбрано для боя';
      }

      const selectButton = createButton3D({
        label: selectLabel,
        scheme: selectScheme,
        size: 'sm',
        icon: selectIcon,
        disabled: selectDisabled,
        className: 'tt-weapon__select',
        onClick: () => handleSelect(weaponId),
      });
      if (selected) {
        selectButton.element.classList.add('is-current');
      }
      selectButton.element.title = selectTitle;
      selectButton.element.setAttribute('aria-label', `${name}: ${selectTitle}`);
      dynamicButtons.push(selectButton);

      const actions = el(
        'div',
        { className: 'tt-weapon__actions' },
        el('div', { className: 'tt-weapon__buy-row' }, costEl, upgradeButton.element),
        selectButton.element,
      );

      const rowClasses = ['tt-weapon__row'];
      if (selected) {
        rowClasses.push('is-selected');
      }
      if (!unlocked) {
        rowClasses.push('is-locked');
      }
      if (unlocked) {
        rowClasses.push('is-selectable');
      }
      if (validInitial === weaponId) {
        rowClasses.push('is-focused');
      }

      const row = el(
        'div',
        {
          className: rowClasses.join(' '),
          attrs: {
            'data-weapon': weaponId,
            title: unlocked && !selected ? `Нажмите, чтобы выбрать «${name}» для боя` : undefined,
          },
          onClick: (event: MouseEvent) => {
            if (!unlocked) {
              return;
            }
            if (event.target instanceof Element && event.target.closest('button')) {
              return;
            }
            handleSelect(weaponId);
          },
        },
        iconWrap,
        info,
        actions,
      );

      list.append(row);
    });

    return el(
      'section',
      { className: 'tt-weapon__list-wrap', attrs: { 'aria-label': 'Оружие танка' } },
      el(
        'div',
        { className: 'tt-weapon__list-head' },
        el('h3', {
          className: 'tt-weapon__list-title',
          text: `Оружие · ${config.name}`,
        }),
        el('span', {
          className: 'tt-weapon__list-note',
          text: 'Клик по строке — выбрать для боя',
        }),
      ),
      list,
    );
  }

  function render(progress: GameProgress): void {
    if (closed || destroyed) {
      return;
    }
    destroyDynamicButtons();
    clear(gridEl);
    gridEl.append(renderMastery(progress), renderWeapons(progress));
  }

  const initialProgress = store.getState().progress;
  render(initialProgress);
  let lastProgress: GameProgress = initialProgress;

  function finishClose(): void {
    if (closed) {
      return;
    }
    closed = true;
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
    if (hintTimer !== null) {
      window.clearTimeout(hintTimer);
      hintTimer = null;
    }
    destroyDynamicButtons();
    options.onClose?.();
  }

  const modalHandle = createModal({
    title: 'Оружие и Мастерство',
    content,
    dismissible: true,
    className: 'tt-weapon-modal',
    onClose: () => finishClose(),
  });

  unsubscribe = store.subscribe((state) => {
    if (closed || destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    const tank = state.progress.tanks[tankId];
    if (!tank || !tank.unlocked) {
      modalHandle.close();
      return;
    }
    render(state.progress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      modalHandle.destroy();
      finishClose();
    },
  };
}
