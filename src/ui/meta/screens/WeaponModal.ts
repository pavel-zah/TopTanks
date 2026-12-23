// Модалка «Оружие и Мастерство» (S8): слева шкала мастерства 0/30 и 6 бонусов
// из MASTERY_BONUSES, справа — 6 пушек танка с уникальными иконками, ромбиками уровня,
// ценой в шестерёнках и 3D-кнопками «УЛУЧШИТЬ» / «ВЫБРАТЬ».
// Подписана на store и чистит ресурсы при закрытии.

import {
  ICON_NAMES,
  clear,
  createButton3D,
  createModal,
  el,
  formatNumber,
  icon,
} from '../index';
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
import { tr } from '../../../i18n.ts';

const STYLE_ID = 'tt-s8-weapon-modal';
const HINT_DURATION_MS = 2200;
const BONUS_STATE_ICON_SIZE = 18;
const WEAPON_ICON_SIZE = 30;
const COST_ICON_SIZE = 16;

const WEAPON_MODAL_CSS = `
.tt-modal.tt-weapon-modal {
  width: min(1040px, 100%);
  padding: 14px 16px 16px;
  border-radius: 14px;
}
.tt-weapon {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.tt-weapon__grid {
  display: grid;
  grid-template-columns: minmax(220px, 34%) minmax(0, 1fr);
  gap: 12px;
  align-items: start;
  min-width: 0;
  padding: 2px;
}

/* Левая колонка: крупная карточка мастерства без тонкой рамки */
.tt-weapon__mastery {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 14px;
  border: 0;
  border-radius: 14px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0) 38%),
    linear-gradient(165deg, #7c3aed 0%, #5b21b6 58%, #4c1d95 100%);
  box-shadow:
    0 5px 0 #361270,
    0 12px 24px rgba(8, 3, 28, 0.42),
    inset 0 2px 0 rgba(255, 255, 255, 0.28);
}
.tt-weapon__mastery-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.tt-weapon__mastery-title {
  min-width: 0;
  color: #ffffff;
  font-size: clamp(16px, 1.8vw, 21px);
  font-weight: 900;
  letter-spacing: 0.03em;
  line-height: 1.1;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-weapon__mastery-count {
  flex: 0 0 auto;
  color: #ffffff;
  font-size: clamp(20px, 2.2vw, 27px);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-weapon__mastery .tt-progress {
  height: 14px;
  flex: 0 0 auto;
}
.tt-weapon__bonuses {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.tt-weapon__bonus {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 6px 8px;
  border: 0;
  border-radius: 12px;
  background: rgba(15, 8, 40, 0.42);
  color: #ffffff;
  transition: background 0.12s ease, box-shadow 0.12s ease, color 0.12s ease;
}
.tt-weapon__bonus.is-active {
  background: linear-gradient(180deg, rgba(163, 230, 53, 0.42), rgba(77, 124, 15, 0.52));
  color: #ffffff;
  box-shadow:
    0 3px 0 rgba(30, 54, 8, 0.6),
    inset 0 2px 0 rgba(255, 255, 255, 0.28);
}
.tt-weapon__bonus.is-next {
  background: linear-gradient(180deg, rgba(253, 224, 71, 0.34), rgba(245, 158, 11, 0.28));
  color: #ffffff;
  box-shadow:
    inset 0 0 0 3px #fde047,
    0 3px 0 rgba(120, 70, 6, 0.55);
}
.tt-weapon__bonus-threshold {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  flex: 0 0 auto;
  min-width: 40px;
  padding: 3px 8px;
  border-radius: 6px;
  background: rgba(10, 4, 30, 0.62);
  color: #ffffff;
  font-size: 14px;
  font-weight: 900;
  line-height: 1.15;
  text-align: center;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-weapon__bonus-threshold .tt-icon {
  width: 13px;
  height: 13px;
}
.tt-weapon__bonus.is-active .tt-weapon__bonus-threshold {
  background: #365314;
  color: #ffffff;
}
.tt-weapon__bonus.is-next .tt-weapon__bonus-threshold {
  background: rgba(12, 16, 26, 0.58);
  color: #ffffff;
}
.tt-weapon__bonus-text {
  flex: 1 1 auto;
  min-width: 0;
  font-size: clamp(13px, 1.4vw, 15px);
  font-weight: 800;
  line-height: 1.2;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-weapon__bonus-state {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 20px;
  height: 20px;
}
.tt-weapon__bonus-state svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-weapon__bonus.is-active .tt-weapon__bonus-state {
  color: #ffffff;
}
.tt-weapon__bonus.is-next .tt-weapon__bonus-state {
  color: #ffffff;
}
.tt-weapon__bonus.is-locked .tt-weapon__bonus-state {
  color: #ffffff;
}

/* Правая колонка: крупные яркие карточки оружия */
.tt-weapon__list-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.tt-weapon__list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.tt-weapon__list-title {
  margin: 0;
  min-width: 0;
  color: #ffffff;
  font-size: clamp(16px, 1.9vw, 22px);
  font-weight: 900;
  letter-spacing: 0.03em;
  line-height: 1.15;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-weapon__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.tt-weapon__row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 8px 10px;
  border: 0;
  border-radius: 12px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0) 42%),
    linear-gradient(165deg, #6d28d9 0%, #4c1d95 100%);
  box-shadow:
    0 4px 0 #2e1065,
    0 8px 14px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.24);
  transition: transform 0.12s ease, box-shadow 0.12s ease, filter 0.12s ease;
}
.tt-weapon__row.is-selectable {
  cursor: pointer;
}
.tt-weapon__row.is-selectable:hover {
  transform: translateY(-2px);
  filter: brightness(1.06);
}
.tt-weapon__row.is-focused {
  box-shadow:
    0 0 0 3px #38bdf8,
    0 0 16px rgba(56, 189, 248, 0.45),
    0 4px 0 #2e1065,
    inset 0 2px 0 rgba(255, 255, 255, 0.24);
}
.tt-weapon__row.is-selected {
  box-shadow:
    0 0 0 3px #fde047,
    0 0 16px rgba(253, 224, 71, 0.55),
    0 4px 0 #2e1065,
    inset 0 2px 0 rgba(255, 255, 255, 0.3);
}
.tt-weapon__row.is-locked {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0) 42%),
    linear-gradient(165deg, #3b2468 0%, #24123f 100%);
  box-shadow:
    0 4px 0 #150a2c,
    0 6px 10px rgba(8, 3, 28, 0.32),
    inset 0 2px 0 rgba(255, 255, 255, 0.14);
}
.tt-weapon__row.is-locked .tt-weapon__icon {
  filter: grayscale(0.65) brightness(0.72) saturate(0.5);
}
.tt-weapon__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(44px, 5vw, 58px);
  height: clamp(44px, 5vw, 58px);
  border: 0;
  border-radius: 12px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.42), rgba(255, 255, 255, 0) 46%),
    linear-gradient(180deg, #38bdf8 0%, #1d4ed8 100%);
  box-shadow:
    0 3px 0 #1e3a8a,
    inset 0 2px 0 rgba(255, 255, 255, 0.4);
}
.tt-weapon__icon svg {
  display: block;
  width: 68%;
  height: 68%;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.4));
}
.tt-weapon__info {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-weapon__name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  min-width: 0;
}
.tt-weapon__name {
  min-width: 0;
  color: #ffffff;
  font-size: clamp(14px, 1.6vw, 19px);
  font-weight: 900;
  line-height: 1.12;
  letter-spacing: 0.01em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  overflow-wrap: anywhere;
}
.tt-weapon__pips-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.tt-weapon__pips {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.tt-weapon__pip {
  width: clamp(8px, 1vw, 11px);
  height: clamp(8px, 1vw, 11px);
  border: 0;
  border-radius: 2px;
  background: rgba(10, 4, 30, 0.7);
  box-shadow: inset 0 0 0 2px rgba(196, 181, 253, 0.32);
  transform: rotate(45deg);
}
.tt-weapon__pip.is-filled {
  background: linear-gradient(135deg, #e9d5ff, #a855f7 55%, #6d28d9);
  box-shadow: 0 0 8px rgba(168, 85, 247, 0.7);
}
.tt-weapon__level-text {
  color: #ffffff;
  font-size: clamp(12px, 1.25vw, 15px);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-weapon__state-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  padding: 2px 8px;
  border: 0;
  border-radius: 8px;
  background: linear-gradient(180deg, #d97706, #b45309);
  color: #ffffff;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.03em;
  line-height: 1.3;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
  box-shadow: 0 2px 0 #78350f;
}
.tt-weapon__state-chip.is-lock {
  background: rgba(10, 4, 30, 0.68);
  color: #ffffff;
  box-shadow: 0 2px 0 rgba(4, 2, 14, 0.5);
}
.tt-weapon__state-chip .tt-icon {
  width: 13px;
  height: 13px;
  color: currentColor;
}

.tt-weapon__actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 0 0 auto;
  width: clamp(140px, 16vw, 180px);
  min-width: 0;
}
.tt-weapon__buy-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.tt-weapon__cost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  flex: 0 0 auto;
  color: #ffffff;
  font-size: clamp(12px, 1.3vw, 15px);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-weapon__cost .tt-icon {
  width: ${COST_ICON_SIZE}px;
  height: ${COST_ICON_SIZE}px;
}
.tt-weapon__cost.is-short {
  color: #ffffff;
}
.tt-weapon__cost.is-max {
  color: #ffffff;
}
.tt-weapon__cost.is-locked {
  color: #ffffff;
}
.tt-weapon__actions .tt-btn {
  width: 100%;
  min-width: 0;
  min-height: 34px;
  padding: 6px 10px;
  gap: 6px;
  border-radius: 10px;
  color: #ffffff;
  font-size: clamp(12px, 1.25vw, 16px);
  letter-spacing: 0.02em;
  --tt-btn-text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 3px 0 var(--tt-btn-edge),
    0 6px 10px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.36);
}
.tt-weapon__actions .tt-btn:active:not(:disabled):not(.is-disabled) {
  transform: translateY(2px);
  box-shadow:
    0 1px 0 var(--tt-btn-edge),
    0 3px 5px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.28);
}
.tt-weapon__actions .tt-btn__icon svg {
  width: 1.05em;
  height: 1.05em;
}
.tt-weapon__buy-row .tt-btn {
  flex: 1 1 auto;
  min-width: 0;
}
.tt-weapon__actions .tt-btn.is-current:disabled {
  opacity: 1;
  filter: none;
  transform: none;
  box-shadow:
    0 3px 0 var(--tt-btn-edge),
    0 6px 10px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.35);
}

.tt-weapon__hint {
  min-height: 20px;
  color: #ffffff;
  font-size: clamp(13px, 1.5vw, 16px);
  font-weight: 900;
  line-height: 1.25;
  text-align: center;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  opacity: 0;
  transition: opacity 0.15s ease;
}
.tt-weapon__hint.is-visible {
  opacity: 1;
}

@media (max-height: 460px) {
  .tt-modal.tt-weapon-modal {
    padding: 8px 10px 10px;
  }
  .tt-weapon {
    gap: 4px;
  }
  .tt-weapon__grid {
    gap: 8px;
    padding: 1px;
  }
  .tt-weapon__mastery {
    padding: 8px;
    gap: 5px;
    border-radius: 12px;
    box-shadow:
      0 3px 0 #361270,
      0 6px 12px rgba(8, 3, 28, 0.38),
      inset 0 2px 0 rgba(255, 255, 255, 0.24);
  }
  .tt-weapon__mastery-title {
    font-size: 13px;
  }
  .tt-weapon__mastery-count {
    font-size: 16px;
  }
  .tt-weapon__mastery .tt-progress {
    height: 10px;
  }
  .tt-weapon__bonuses {
    gap: 4px;
  }
  .tt-weapon__bonus {
    padding: 3px 5px;
    gap: 5px;
    border-radius: 8px;
  }
  .tt-weapon__bonus.is-active {
    box-shadow:
      0 2px 0 rgba(30, 54, 8, 0.6),
      inset 0 1px 0 rgba(255, 255, 255, 0.24);
  }
  .tt-weapon__bonus.is-next {
    box-shadow:
      inset 0 0 0 2px #fde047,
      0 2px 0 rgba(120, 70, 6, 0.55);
  }
  .tt-weapon__bonus-threshold {
    min-width: 30px;
    padding: 1px 4px;
    gap: 1px;
    font-size: 11px;
  }
  .tt-weapon__bonus-threshold .tt-icon {
    width: 10px;
    height: 10px;
  }
  .tt-weapon__bonus-text {
    font-size: 11px;
    line-height: 1.15;
  }
  .tt-weapon__bonus-state {
    width: 15px;
    height: 15px;
  }
  .tt-weapon__list-wrap {
    gap: 5px;
  }
  .tt-weapon__list-title {
    font-size: 13px;
  }
  .tt-weapon__list {
    gap: 5px;
  }
  .tt-weapon__row {
    padding: 4px 6px;
    gap: 6px;
    border-radius: 12px;
    box-shadow:
      0 3px 0 #2e1065,
      0 5px 8px rgba(8, 3, 28, 0.32),
      inset 0 2px 0 rgba(255, 255, 255, 0.2);
  }
  .tt-weapon__row.is-focused {
    box-shadow:
      0 0 0 2px #38bdf8,
      0 3px 0 #2e1065,
      inset 0 2px 0 rgba(255, 255, 255, 0.2);
  }
  .tt-weapon__row.is-selected {
    box-shadow:
      0 0 0 2px #fde047,
      0 3px 0 #2e1065,
      inset 0 2px 0 rgba(255, 255, 255, 0.26);
  }
  .tt-weapon__row.is-locked {
    box-shadow:
      0 3px 0 #150a2c,
      0 4px 6px rgba(8, 3, 28, 0.3),
      inset 0 1px 0 rgba(255, 255, 255, 0.12);
  }
  .tt-weapon__icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    box-shadow:
      0 2px 0 #1e3a8a,
      inset 0 1px 0 rgba(255, 255, 255, 0.36);
  }
  .tt-weapon__info {
    gap: 3px;
  }
  .tt-weapon__name {
    font-size: 13px;
  }
  .tt-weapon__pips-row {
    gap: 5px;
  }
  .tt-weapon__pips {
    gap: 3px;
  }
  .tt-weapon__pip {
    width: 7px;
    height: 7px;
  }
  .tt-weapon__level-text {
    font-size: 11px;
  }
  .tt-weapon__state-chip {
    padding: 1px 6px;
    font-size: 10px;
  }
  .tt-weapon__state-chip .tt-icon {
    width: 12px;
    height: 12px;
  }
  .tt-weapon__actions {
    width: clamp(132px, 23vw, 148px);
    gap: 4px;
  }
  .tt-weapon__actions .tt-btn {
    min-height: 26px;
    padding: 3px 6px;
    gap: 3px;
    border-radius: 8px;
    font-size: 11.5px;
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
  .tt-weapon__cost {
    font-size: 12px;
  }
  .tt-weapon__cost .tt-icon {
    width: 13px;
    height: 13px;
  }
  .tt-weapon__hint {
    min-height: 15px;
    font-size: 11px;
  }
}

@media (max-width: 560px) {
  .tt-weapon__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-weapon__bonus,
  .tt-weapon__row,
  .tt-weapon__actions .tt-btn,
  .tt-weapon__hint {
    transition: none;
  }
  .tt-weapon__row.is-selectable:hover {
    transform: none;
    filter: none;
  }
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

// Английское число с существительным: 1 coin / 2 coins.
function countEn(count: number, singular: string, plural: string): string {
  return `${formatNumber(count)} ${Math.abs(Math.round(count)) === 1 ? singular : plural}`;
}

// Уникальная иконка оружия по ключу из конфига; fallback — базовая иконка 'weapon'.
function resolveWeaponIcon(iconKey: string | undefined): IconName {
  if (!iconKey) {
    return 'weapon';
  }
  const candidate = `weapon-${iconKey}`;
  return (ICON_NAMES as readonly string[]).includes(candidate)
    ? (candidate as IconName)
    : 'weapon';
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
      showHint(tr('Танк ещё не открыт.', 'Tank is not unlocked yet.'));
      return;
    }
    if (!config.weaponIds.includes(weaponId)) {
      showHint(tr('Это оружие принадлежит другому танку.', 'This weapon belongs to another tank.'));
      return;
    }
    if (!isHangarWeaponUnlocked(tankId, weaponId, progress)) {
      showHint(
        tr(
          `«${name}» откроется ${describeUnlockStars(weaponId)}.`,
          `"${name}" unlocks ${describeUnlockStars(weaponId)}.`,
        ),
      );
      return;
    }
    const cost = getWeaponUpgradeCost(tankId, weaponId, progress);
    if (cost === null) {
      showHint(tr(`«${name}»: максимальный уровень.`, `"${name}": max level.`));
      return;
    }
    if (progress.parts < cost) {
      showHint(
        tr(
          `Не хватает шестерёнок: нужно ${formatNumber(cost)}, есть ${formatNumber(progress.parts)}.`,
          `Not enough gears: need ${countEn(cost, 'gear', 'gears')}, have ${countEn(progress.parts, 'gear', 'gears')}.`,
        ),
      );
      return;
    }
    if (!store.upgradeWeapon(tankId, weaponId)) {
      showHint(tr('Не удалось улучшить оружие.', 'Could not upgrade the weapon.'));
      return;
    }
    const level = getWeaponLevel(tankId, weaponId, store.getState().progress);
    showHint(
      tr(
        `«${name}» улучшено до уровня ${level}/${META_WEAPON_MAX_LEVEL}!`,
        `"${name}" upgraded to level ${level}/${META_WEAPON_MAX_LEVEL}!`,
      ),
    );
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
      showHint(tr('Танк ещё не открыт.', 'Tank is not unlocked yet.'));
      return;
    }
    if (!isHangarWeaponUnlocked(tankId, weaponId, progress)) {
      showHint(
        tr(
          `«${name}» откроется ${describeUnlockStars(weaponId)}.`,
          `"${name}" unlocks ${describeUnlockStars(weaponId)}.`,
        ),
      );
      return;
    }
    store.selectWeapon(tankId, weaponId);
    showHint(tr(`«${name}» выбрано для боя.`, `"${name}" selected for battle.`));
  }

  // Сколько звёзд нужно для открытия слота (null — базовый слот или нет данных).
  function resolveUnlockStars(weaponId: string): number | null {
    const slotIndex = config.weaponIds.indexOf(weaponId);
    if (slotIndex < INITIAL_UNLOCKED_WEAPON_SLOTS) {
      return null;
    }
    const unlockStar = config.weaponUnlockStars[slotIndex - INITIAL_UNLOCKED_WEAPON_SLOTS];
    return unlockStar !== undefined ? unlockStar : null;
  }

  function describeUnlockStars(weaponId: string): string {
    const unlockStar = resolveUnlockStars(weaponId);
    return unlockStar !== null
      ? tr(`при ${unlockStar} звёздах`, `at ${countEn(unlockStar, 'star', 'stars')}`)
      : tr('после повышения звёзд', 'after raising stars');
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
        ? tr(`Активно: ${bonus.label}`, `Active: ${bonus.label}`)
        : isNext
          ? tr(
              `Следующая цель: ${bonus.threshold} апгрейдов — ${bonus.label}`,
              `Next goal: ${countEn(bonus.threshold, 'upgrade', 'upgrades')} — ${bonus.label}`,
            )
          : tr(
              `Откроется на ${bonus.threshold} апгрейдах: ${bonus.label}`,
              `Unlocks at ${countEn(bonus.threshold, 'upgrade', 'upgrades')}: ${bonus.label}`,
            );
      const thresholdEl = el(
        'span',
        { className: 'tt-weapon__bonus-threshold' },
        icon('arrow-up', 13),
        el('span', { text: String(bonus.threshold) }),
      );
      bonusesList.append(
        el(
          'div',
          {
            className: `tt-weapon__bonus ${stateClass}`,
            attrs: {
              title: tooltip,
              'aria-label': tr(
                `Бонус мастерства ${bonus.threshold} апгрейдов: ${bonus.label}. ${tooltip}`,
                `Mastery bonus at ${countEn(bonus.threshold, 'upgrade', 'upgrades')}: ${bonus.label}. ${tooltip}`,
              ),
              'data-threshold': String(bonus.threshold),
            },
          },
          thresholdEl,
          el('span', { className: 'tt-weapon__bonus-text', text: bonus.label }),
          stateEl,
        ),
      );
    }

    return el(
      'section',
      {
        className: 'tt-weapon__mastery',
        attrs: { 'aria-label': tr('Бонусы мастерства', 'Mastery bonuses') },
      },
      el(
        'div',
        { className: 'tt-weapon__mastery-head' },
        el('span', {
          className: 'tt-weapon__mastery-title',
          text: tr('Мастерство', 'Mastery'),
        }),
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
            'aria-label': tr('Шкала мастерства', 'Mastery progress'),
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
      const selected =
        tankUnlocked && progress.selectedWeaponId === weaponId && tankId === progress.selectedTankId;
      const unlockStar =
        index >= INITIAL_UNLOCKED_WEAPON_SLOTS
          ? config.weaponUnlockStars[index - INITIAL_UNLOCKED_WEAPON_SLOTS]
          : undefined;
      const unlockPhrase =
        unlockStar !== undefined
          ? tr(`при ${unlockStar} звёздах`, `at ${countEn(unlockStar, 'star', 'stars')}`)
          : tr('после повышения звёзд', 'after raising stars');
      const cost = unlocked ? getWeaponUpgradeCost(tankId, weaponId, progress) : null;
      const canUpgrade =
        unlocked && tankUnlocked && cost !== null && canUpgradeWeapon(progress, tankId, weaponId);

      // Уникальная иконка оружия в яркой 3D-плашке
      const iconWrap = el('div', { className: 'tt-weapon__icon' });
      iconWrap.append(icon(resolveWeaponIcon(meta?.icon), WEAPON_ICON_SIZE));

      // Название, чип состояния, ромбики уровня
      const nameRow = el(
        'div',
        { className: 'tt-weapon__name-row' },
        el('span', { className: 'tt-weapon__name', text: name }),
      );
      if (!unlocked) {
        const chip = el('span', { className: 'tt-weapon__state-chip is-lock' });
        chip.append(icon('lock', 13));
        if (unlockStar !== undefined) {
          chip.append(el('span', { text: String(unlockStar) }));
        }
        chip.append(icon('star', 13));
        nameRow.append(chip);
      } else if (selected) {
        const chip = el('span', { className: 'tt-weapon__state-chip' });
        chip.append(icon('check', 13), el('span', { text: tr('В бою', 'In battle') }));
        nameRow.append(chip);
      }

      const pips = el('span', {
        className: 'tt-weapon__pips',
        attrs: {
          'aria-label': tr(
            `Уровень ${level} из ${META_WEAPON_MAX_LEVEL}`,
            `Level ${level} of ${META_WEAPON_MAX_LEVEL}`,
          ),
        },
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
        el(
          'div',
          { className: 'tt-weapon__pips-row' },
          pips,
          el('span', {
            className: 'tt-weapon__level-text',
            text: tr(
              `УР. ${level}/${META_WEAPON_MAX_LEVEL}`,
              `LVL ${level}/${META_WEAPON_MAX_LEVEL}`,
            ),
          }),
        ),
      );

      // Цена и кнопка «УЛУЧШИТЬ»
      let costEl: HTMLElement;
      let upgradeTitle: string;
      if (!unlocked) {
        const lockTitle = tr(
          `Откроется ${unlockPhrase} (сейчас звёзд: ${stars})`,
          `Unlocks ${unlockPhrase} (current stars: ${stars})`,
        );
        costEl = el(
          'span',
          { className: 'tt-weapon__cost is-locked', attrs: { title: lockTitle } },
          icon('star', COST_ICON_SIZE),
          el('span', { text: unlockStar !== undefined ? String(unlockStar) : '—' }),
        );
        upgradeTitle = tr(`Оружие откроется ${unlockPhrase}`, `Weapon unlocks ${unlockPhrase}`);
      } else if (cost === null) {
        const maxTitle = tr('Максимальный уровень оружия', 'Max weapon level');
        costEl = el(
          'span',
          { className: 'tt-weapon__cost is-max', attrs: { title: maxTitle } },
          icon('star', COST_ICON_SIZE),
          el('span', { text: tr('МАКС', 'MAX') }),
        );
        upgradeTitle = maxTitle;
      } else {
        const isShort = progress.parts < cost;
        costEl = el(
          'span',
          {
            className: `tt-weapon__cost${isShort ? ' is-short' : ''}`,
            attrs: {
              title: tr(
                `Стоимость: ${formatNumber(cost)} шестерёнок, есть ${formatNumber(progress.parts)}`,
                `Cost: ${countEn(cost, 'gear', 'gears')}, have ${countEn(progress.parts, 'gear', 'gears')}`,
              ),
            },
          },
          icon('parts', COST_ICON_SIZE),
          el('span', { text: formatNumber(cost) }),
        );
        upgradeTitle = isShort
          ? tr(
              `Не хватает шестерёнок: нужно ${formatNumber(cost)}, есть ${formatNumber(progress.parts)}`,
              `Not enough gears: need ${countEn(cost, 'gear', 'gears')}, have ${countEn(progress.parts, 'gear', 'gears')}`,
            )
          : tr('Улучшить оружие', 'Upgrade weapon');
      }

      const upgradeButton = createButton3D({
        label: tr('УЛУЧШИТЬ', 'UPGRADE'),
        scheme: 'green',
        size: 'sm',
        icon: 'arrow-up',
        disabled: !canUpgrade,
        onClick: () => handleUpgrade(weaponId),
      });
      upgradeButton.element.title = upgradeTitle;
      upgradeButton.element.setAttribute('aria-label', `${name}: ${upgradeTitle}`);
      dynamicButtons.push(upgradeButton);

      // Кнопка «ВЫБРАТЬ»
      let selectLabel = tr('ВЫБРАТЬ', 'SELECT');
      let selectDisabled = false;
      let selectScheme: Button3DScheme = 'blue';
      let selectIcon: IconName = 'check';
      let selectTitle = tr(`Выбрать «${name}» для боя`, `Select "${name}" for battle`);
      if (!unlocked) {
        selectLabel = tr('ЗАКРЫТО', 'LOCKED');
        selectDisabled = true;
        selectScheme = 'neutral';
        selectIcon = 'lock';
        selectTitle = tr(`Оружие откроется ${unlockPhrase}`, `Weapon unlocks ${unlockPhrase}`);
      } else if (selected) {
        selectLabel = tr('ВЫБРАН', 'SELECTED');
        selectDisabled = true;
        selectScheme = 'gold';
        selectIcon = 'check';
        selectTitle = tr('Оружие выбрано для боя', 'Weapon selected for battle');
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
            title:
              unlocked && !selected
                ? tr(
                    `Нажмите, чтобы выбрать «${name}» для боя${description ? ` — ${description}` : ''}`,
                    `Click to select "${name}" for battle${description ? ` — ${description}` : ''}`,
                  )
                : description || undefined,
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
      {
        className: 'tt-weapon__list-wrap',
        attrs: { 'aria-label': tr('Оружие танка', 'Tank weapons') },
      },
      el(
        'div',
        { className: 'tt-weapon__list-head' },
        el('h3', {
          className: 'tt-weapon__list-title',
          text: tr(`Оружие · ${config.name}`, `Weapons · ${config.name}`),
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
    title: tr('Оружие и Мастерство', 'Weapons & Mastery'),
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
