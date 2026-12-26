// Вкладка «Бустеры» единого мета-хаба (R4b): 5 ярких карточек расходников
// с количеством в инвентаре, слотами экипировки (до 3), покупкой за монеты
// и переключением «ЭКИПИРОВАТЬ / СНЯТЬ». Строит DOM внутри container,
// живёт на подписке MetaStore и чистит всё в destroy().

import { clear, createButton3D, el, formatNumber, icon } from '../../index';
import type { Button3DHandle, IconName } from '../../index';
import type { ScreenContext, ScreenHandle } from '../../../../meta/app/contracts';
import {
  BOOSTER_DEFS,
  BOOSTER_PRICES,
  MAX_BOOSTER_COUNT,
  MAX_EQUIPPED_BOOSTERS,
} from '../../../../meta/config/index.ts';
import type { BoosterDef } from '../../../../meta/config/index.ts';
import { getEquippedBoosterDefs } from '../../../../meta/logic/selectors.ts';
import type { BoosterId, GameProgress } from '../../../../meta/types.ts';
import { tr } from '../../../../i18n.ts';

const STYLE_ID = 'tt-metahub-tab-boosters-styles';

function getBoosterSlotsFullToast(): string {
  return tr(
    `Все ${MAX_EQUIPPED_BOOSTERS} слота заняты — снимите другой бустер`,
    `All ${MAX_EQUIPPED_BOOSTERS} slots are full — unequip another booster`,
  );
}

const SLOT_ICON_SIZE = 36;
const CARD_ICON_SIZE = 88;
const BADGE_ICON_SIZE = 18;
const PRICE_ICON_SIZE = 28;

/** Цветные SVG-иконки бустеров из общего набора ICON_NAMES. */
const BOOSTER_ICONS: Readonly<Record<BoosterId, IconName>> = {
  armor_plate: 'booster-armor',
  double_tank: 'booster-fuel',
  laser_ballistics: 'booster-aim',
  super_charge: 'booster-charge',
  repair_kit: 'booster-repair',
};

interface BoosterView {
  def: BoosterDef;
  price: number;
  element: HTMLElement;
  countEl: HTMLElement;
  equippedBadgeEl: HTMLElement;
  priceEl: HTMLElement;
  equipButton: Button3DHandle;
  buyButton: Button3DHandle;
}

const BOOSTERS_CSS = `
.tt-metahub-boost {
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

/* --- Шапка: заголовок, слоты экипировки, кнопка магазина ------------------ */

.tt-metahub-boost__head {
  display: flex;
  align-items: center;
  gap: 8px 12px;
  flex: 0 0 auto;
  flex-wrap: wrap;
  min-width: 0;
}
.tt-metahub-boost__title {
  margin: 0;
  color: #ffffff;
  font-size: clamp(24px, 2.8vw, 36px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-boost__slots-wrap {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}
.tt-metahub-boost__slots-label {
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-boost__slots-label.is-full {
  color: #ffffff;
}
.tt-metahub-boost__slots {
  display: flex;
  align-items: center;
  gap: 6px;
}
.tt-metahub-boost__slot {
  --boost-accent: #94a3b8;
  --boost-glow: rgba(148, 163, 184, 0.22);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 52px;
  height: 52px;
  padding: 6px;
  border: 0;
  border-radius: 12px;
  background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%);
  box-shadow:
    0 4px 0 #0f172a,
    0 6px 10px rgba(2, 6, 23, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    inset 0 0 0 2px rgba(148, 163, 184, 0.28);
  color: #ffffff;
  cursor: pointer;
  transition:
    transform 0.08s ease,
    box-shadow 0.08s ease,
    filter 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-metahub-boost__slot svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-metahub-boost__slot.is-filled {
  background: linear-gradient(180deg, #334155 0%, #1e293b 100%);
  box-shadow:
    0 4px 0 #0f172a,
    0 0 12px var(--boost-glow),
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    inset 0 0 0 2px var(--boost-accent);
}
.tt-metahub-boost__slot.is-empty {
  cursor: default;
}
.tt-metahub-boost__slot.is-empty svg {
  width: 55%;
  height: 55%;
  opacity: 0.72;
}
.tt-metahub-boost__slot:disabled {
  opacity: 1;
}
.tt-metahub-boost__slot:not(:disabled):hover {
  filter: brightness(1.08);
}
.tt-metahub-boost__slot:not(:disabled):active {
  transform: translateY(3px);
  box-shadow:
    0 1px 0 #0f172a,
    inset 0 2px 0 rgba(255, 255, 255, 0.2),
    inset 0 0 0 2px var(--boost-accent);
}
.tt-metahub-boost__slot:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: 2px;
}
.tt-metahub-boost__shop.tt-btn {
  margin-left: auto;
  flex: 0 0 auto;
  min-height: 58px;
  height: 58px;
  padding: 8px 16px;
  gap: 8px;
  border-radius: 12px;
  font-size: 20px;
  letter-spacing: 0.02em;
}

/* --- Акценты бустеров (сланцевые карточки + цветные иконки) -------------- */

.tt-metahub-boost__card[data-booster="armor_plate"],
.tt-metahub-boost__slot[data-booster="armor_plate"] {
  --boost-accent: #60a5fa;
  --boost-glow: rgba(96, 165, 250, 0.28);
}
.tt-metahub-boost__card[data-booster="double_tank"],
.tt-metahub-boost__slot[data-booster="double_tank"] {
  --boost-accent: #fbbf24;
  --boost-glow: rgba(251, 191, 36, 0.26);
}
.tt-metahub-boost__card[data-booster="laser_ballistics"],
.tt-metahub-boost__slot[data-booster="laser_ballistics"] {
  --boost-accent: #22d3ee;
  --boost-glow: rgba(34, 211, 238, 0.26);
}
.tt-metahub-boost__card[data-booster="super_charge"],
.tt-metahub-boost__slot[data-booster="super_charge"] {
  --boost-accent: #f87171;
  --boost-glow: rgba(248, 113, 113, 0.28);
}
.tt-metahub-boost__card[data-booster="repair_kit"],
.tt-metahub-boost__slot[data-booster="repair_kit"] {
  --boost-accent: #4ade80;
  --boost-glow: rgba(74, 222, 128, 0.26);
}

/* --- Список карточек ------------------------------------------------------- */

.tt-metahub-boost__scroll {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  padding: 4px 4px max(12px, env(safe-area-inset-bottom, 0px));
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.45) transparent;
}
.tt-metahub-boost__scroll::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.tt-metahub-boost__scroll::-webkit-scrollbar-thumb {
  border-radius: 6px;
  background: rgba(148, 163, 184, 0.42);
}
.tt-metahub-boost__scroll::-webkit-scrollbar-track {
  background: transparent;
}

.tt-metahub-boost__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: minmax(min-content, 1fr);
  align-items: stretch;
  align-content: stretch;
  flex: 1 0 auto;
  gap: 8px;
  min-width: 0;
}

.tt-metahub-boost__card {
  --boost-accent: #60a5fa;
  --boost-glow: rgba(96, 165, 250, 0.26);
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-areas: "media body side";
  align-items: center;
  gap: 12px;
  min-width: 0;
  min-height: 104px;
  padding: 4px 12px 4px 10px;
  border-radius: 12px;
  color: #ffffff;
  background: rgba(30, 41, 59, 0.92);
  box-shadow:
    inset 5px 0 0 var(--boost-accent),
    0 6px 16px rgba(2, 6, 23, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition:
    transform 0.12s ease,
    box-shadow 0.12s ease,
    filter 0.12s ease;
}
.tt-metahub-boost__card.is-equipped {
  transform: translateY(-1px);
  box-shadow:
    inset 5px 0 0 var(--boost-accent),
    0 0 0 3px #fde047,
    0 8px 18px rgba(2, 6, 23, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.tt-metahub-boost__media {
  grid-area: media;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}
.tt-metahub-boost__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 96px;
  height: 96px;
  padding: 2px;
  border: 2px solid var(--boost-accent);
  border-radius: 12px;
  background: radial-gradient(circle at 50% 32%, #1e293b 0%, #0f172a 78%);
  box-shadow:
    0 0 16px var(--boost-glow),
    inset 0 2px 0 rgba(255, 255, 255, 0.1),
    inset 0 -8px 14px rgba(2, 6, 23, 0.5);
}
.tt-metahub-boost__icon svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-metahub-boost__count {
  position: absolute;
  top: 2px;
  right: 2px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  padding: 1px 7px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.92);
  color: #ffffff;
  font-size: 28px;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
  box-shadow:
    0 3px 0 rgba(2, 6, 23, 0.55),
    inset 0 0 0 2px rgba(148, 163, 184, 0.35);
}
.tt-metahub-boost__count.is-empty {
  background: rgba(127, 29, 29, 0.82);
  box-shadow:
    0 3px 0 rgba(2, 6, 23, 0.55),
    inset 0 0 0 2px rgba(248, 113, 113, 0.55);
}

.tt-metahub-boost__body {
  grid-area: body;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  min-width: 0;
}
.tt-metahub-boost__name {
  margin: 0;
  color: #ffffff;
  font-size: 22px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  overflow-wrap: anywhere;
}
.tt-metahub-boost__effect {
  display: block;
  max-width: 100%;
  color: #ffffff;
  font-size: 30px;
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.01em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  overflow-wrap: anywhere;
}

.tt-metahub-boost__side {
  grid-area: side;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  min-width: 0;
}
.tt-metahub-boost__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 28px;
  flex: 0 0 auto;
}
.tt-metahub-boost__price {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #ffffff;
  font-size: 28px;
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-boost__price svg {
  display: block;
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
}
.tt-metahub-boost__price.is-short {
  color: #fca5a5;
}
.tt-metahub-boost__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 8px;
  background: linear-gradient(180deg, #a3e635 0%, #65a30d 100%);
  color: #ffffff;
  font-size: 16px;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
  box-shadow:
    0 2px 0 #3f6212,
    inset 0 1px 0 rgba(255, 255, 255, 0.4);
}
.tt-metahub-boost__badge svg {
  display: block;
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
}
.tt-metahub-boost__badge[hidden] {
  display: none;
}

.tt-metahub-boost__actions {
  display: flex;
  flex-direction: row;
  align-items: stretch;
  gap: 8px;
  width: 100%;
  min-width: 0;
}
.tt-metahub-boost__btn.tt-btn {
  min-height: 58px;
  height: 58px;
  padding: 8px 10px;
  gap: 6px;
  border-radius: 12px;
  font-size: 20px;
  letter-spacing: 0.02em;
  box-shadow:
    0 4px 0 var(--tt-btn-edge),
    0 7px 12px rgba(2, 6, 23, 0.38),
    inset 0 2px 0 rgba(255, 255, 255, 0.4),
    inset 0 -2px 0 rgba(0, 0, 0, 0.16);
}
.tt-metahub-boost__btn.tt-btn:active:not(:disabled):not(.is-disabled) {
  transform: translateY(3px);
  box-shadow:
    0 1px 0 var(--tt-btn-edge),
    0 2px 5px rgba(2, 6, 23, 0.38),
    inset 0 2px 0 rgba(255, 255, 255, 0.28);
}
.tt-metahub-boost__btn--equip {
  flex: 1 1 auto;
  min-width: 164px;
}
.tt-metahub-boost__btn--buy {
  flex: 0 0 auto;
  min-width: 92px;
}

/* --- Низкий ландшафт (640x360, 844x390) ----------------------------------- */

@media (max-height: 460px) {
  .tt-metahub-boost {
    gap: 6px;
  }
  .tt-metahub-boost__head {
    gap: 6px 8px;
  }
  .tt-metahub-boost__title {
    font-size: 24px;
  }
  .tt-metahub-boost__slots-label {
    font-size: 20px;
  }
  .tt-metahub-boost__slots {
    gap: 4px;
  }
  .tt-metahub-boost__slot {
    width: 40px;
    height: 40px;
    padding: 5px;
    border-radius: 10px;
  }
  .tt-metahub-boost__shop.tt-btn {
    height: 44px;
    min-height: 44px;
    padding: 6px 10px;
    border-radius: 10px;
    font-size: 18px;
  }
  .tt-metahub-boost__scroll {
    padding: 3px 3px max(12px, env(safe-area-inset-bottom, 0px));
  }
  .tt-metahub-boost__grid {
    gap: 6px;
  }
  .tt-metahub-boost__card {
    gap: 8px;
    min-height: 84px;
    padding: 4px 8px;
    border-radius: 10px;
  }
  .tt-metahub-boost__top {
    min-height: 22px;
  }
  .tt-metahub-boost__count {
    min-width: 36px;
    padding: 1px 6px;
    font-size: 22px;
  }
  .tt-metahub-boost__badge {
    padding: 2px 6px;
    font-size: 16px;
  }
  .tt-metahub-boost__badge svg {
    width: 16px;
    height: 16px;
  }
  .tt-metahub-boost__icon {
    width: 72px;
    height: 72px;
  }
  .tt-metahub-boost__name {
    font-size: 20px;
  }
  .tt-metahub-boost__effect {
    font-size: 24px;
  }
  .tt-metahub-boost__price {
    gap: 4px;
    font-size: 22px;
  }
  .tt-metahub-boost__price svg {
    width: 22px;
    height: 22px;
  }
  .tt-metahub-boost__actions {
    gap: 6px;
  }
  .tt-metahub-boost__btn.tt-btn {
    height: 44px;
    min-height: 44px;
    padding: 6px 8px;
    border-radius: 10px;
    font-size: 18px;
    letter-spacing: 0.01em;
  }
}

/* --- Узкая область контента (мобильный ландшафт / сайдбар) ---------------- */

@container (max-width: 600px) {
  .tt-metahub-boost__head {
    gap: 6px 8px;
  }
  .tt-metahub-boost__title {
    font-size: 24px;
  }
  .tt-metahub-boost__slots-wrap {
    gap: 6px;
  }
  .tt-metahub-boost__slots {
    gap: 4px;
  }
  .tt-metahub-boost__slot {
    width: 46px;
    height: 46px;
    padding: 5px;
    border-radius: 12px;
  }
  .tt-metahub-boost__shop.tt-btn {
    padding: 8px 12px;
  }
  .tt-metahub-boost__scroll {
    padding: 4px 3px max(12px, env(safe-area-inset-bottom, 0px));
  }
  .tt-metahub-boost__card {
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-areas:
      "media body"
      "media top"
      "actions actions";
    gap: 6px 10px;
    padding: 10px;
  }
  .tt-metahub-boost__media {
    align-self: center;
  }
  .tt-metahub-boost__body {
    align-self: center;
  }
  .tt-metahub-boost__effect {
    font-size: 28px;
  }
  .tt-metahub-boost__side {
    display: contents;
  }
  .tt-metahub-boost__top {
    grid-area: top;
    align-self: center;
    justify-content: flex-start;
    gap: 14px;
  }
  .tt-metahub-boost__actions {
    grid-area: actions;
    display: grid;
    grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr);
  }
  .tt-metahub-boost__btn.tt-btn {
    width: 100%;
    min-width: 0;
  }
}

@container (max-width: 340px) {
  .tt-metahub-boost__actions {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* --- Десктоп: просторнее карточки ----------------------------------------- */

@media (min-width: 1280px) and (min-height: 720px) {
  .tt-metahub-boost {
    gap: 10px;
  }
  .tt-metahub-boost__card {
    gap: 14px;
    padding: 4px 14px 4px 12px;
  }
  .tt-metahub-boost__effect {
    font-size: 32px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-metahub-boost__slot,
  .tt-metahub-boost__card,
  .tt-metahub-boost__btn.tt-btn {
    transition: none;
  }
  .tt-metahub-boost__slot:not(:disabled):active,
  .tt-metahub-boost__card.is-equipped {
    transform: none;
  }
}
`;

function ensureBoostersStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = BOOSTERS_CSS;
  document.head.append(style);
}

function toBoosterCount(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

function coinsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'монета';
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'монеты';
  }
  return 'монет';
}

function formatCoins(count: number): string {
  const abs = Math.abs(Math.round(count));
  return tr(
    `${formatNumber(count)} ${coinsWord(count)}`,
    `${formatNumber(count)} ${abs === 1 ? 'coin' : 'coins'}`,
  );
}

function formatMultiplier(value: number): string {
  if (!Number.isFinite(value)) {
    return '1';
  }
  const text = String(value);
  return tr(text.replace('.', ','), text);
}

/** Короткая крупная подпись эффекта бустера (без мелкого поясняющего текста). */
function getEffectShort(def: BoosterDef): string {
  if (def.hpMultiplier !== undefined) {
    return `+${Math.round((def.hpMultiplier - 1) * 100)}% HP`;
  }
  if (def.fuelMultiplier !== undefined) {
    return tr(
      `+${Math.round((def.fuelMultiplier - 1) * 100)}% ТОПЛИВА`,
      `+${Math.round((def.fuelMultiplier - 1) * 100)}% FUEL`,
    );
  }
  if (def.aimLengthMultiplier !== undefined) {
    return tr(
      `ПРИЦЕЛ ×${formatMultiplier(def.aimLengthMultiplier)}`,
      `AIM ×${formatMultiplier(def.aimLengthMultiplier)}`,
    );
  }
  if (def.firstShotDamageMultiplier !== undefined) {
    return tr(
      `УРОН ×${formatMultiplier(def.firstShotDamageMultiplier)}`,
      `DAMAGE ×${formatMultiplier(def.firstShotDamageMultiplier)}`,
    );
  }
  if (def.autoRepairPercent !== undefined) {
    return tr(
      `РЕМОНТ ${Math.round(def.autoRepairPercent * 100)}%`,
      `REPAIR ${Math.round(def.autoRepairPercent * 100)}%`,
    );
  }
  return def.description;
}

/**
 * Монтирует вкладку «Бустеры» в правую область мета-хаба.
 * Возвращает ScreenHandle: destroy() отписывает от store и убирает DOM/слушатели.
 */
export function mountBoostersTab(container: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureBoostersStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;

  // --- Шапка: заголовок, слоты экипировки, кнопка магазина ------------------

  const titleEl = el('h2', {
    className: 'tt-metahub-boost__title',
    text: tr('БУСТЕРЫ', 'BOOSTERS'),
  });
  const slotsLabelEl = el('span', { className: 'tt-metahub-boost__slots-label' });
  const slotButtons: HTMLButtonElement[] = [];
  const slotsEl = el('div', {
    className: 'tt-metahub-boost__slots',
    attrs: {
      role: 'group',
      'aria-label': tr('Слоты экипированных бустеров', 'Equipped booster slots'),
    },
  });
  for (let index = 0; index < MAX_EQUIPPED_BOOSTERS; index += 1) {
    const slotIndex = index;
    const slotButton = el('button', {
      className: 'tt-metahub-boost__slot is-empty',
      attrs: { type: 'button' },
      onClick: () => {
        if (destroyed) {
          return;
        }
        const def = getEquippedBoosterDefs(ctx.store.getState().progress)[slotIndex];
        if (def) {
          handleToggleBooster(def);
        }
      },
    });
    slotButtons.push(slotButton);
    slotsEl.append(slotButton);
  }
  const slotsWrap = el(
    'div',
    { className: 'tt-metahub-boost__slots-wrap' },
    slotsLabelEl,
    slotsEl,
  );

  const shopButton = createButton3D({
    label: tr('Магазин', 'Shop'),
    scheme: 'blue',
    size: 'md',
    icon: 'shop',
    className: 'tt-metahub-boost__shop',
    onClick: () => {
      if (!destroyed) {
        ctx.navigate('shop');
      }
    },
  });

  const head = el(
    'header',
    { className: 'tt-metahub-boost__head' },
    titleEl,
    slotsWrap,
    shopButton.element,
  );

  // --- Сетка карточек бустеров ----------------------------------------------

  const grid = el('div', { className: 'tt-metahub-boost__grid' });
  const views: BoosterView[] = [];

  function handleBuyBooster(def: BoosterDef): void {
    if (destroyed) {
      return;
    }
    if (ctx.store.buyBooster(def.id)) {
      ctx.toast(tr(`Куплено: ${def.title}`, `Purchased: ${def.title}`));
      return;
    }
    const progress = ctx.store.getState().progress;
    const price = BOOSTER_PRICES[def.id] ?? def.price;
    const coins = Number.isFinite(progress.coins) ? Math.max(0, Math.floor(progress.coins)) : 0;
    const count = toBoosterCount(progress.meta.boostersInventory[def.id]);
    if (count >= MAX_BOOSTER_COUNT) {
      ctx.toast(tr(`Максимум бустеров: ${def.title}`, `Maximum boosters: ${def.title}`));
      return;
    }
    const short = Math.max(1, price - coins);
    ctx.toast(
      tr(
        `Не хватает ${formatCoins(short)} на «${def.title}»`,
        `Need ${formatCoins(short)} more for "${def.title}"`,
      ),
    );
  }

  function handleToggleBooster(def: BoosterDef): void {
    if (destroyed) {
      return;
    }
    const progress = ctx.store.getState().progress;
    const equippedIds = progress.meta.equippedBoosters;
    const equipped = equippedIds.includes(def.id);
    if (!equipped) {
      const count = toBoosterCount(progress.meta.boostersInventory[def.id]);
      if (count <= 0) {
        ctx.toast(
          tr(
            `Бустер «${def.title}» закончился`,
            `Booster "${def.title}" is out of stock`,
          ),
        );
        return;
      }
      if (equippedIds.length >= MAX_EQUIPPED_BOOSTERS) {
        ctx.toast(getBoosterSlotsFullToast());
        return;
      }
    }
    const ok = ctx.store.toggleBoosterEquip(def.id);
    if (!ok) {
      ctx.toast(
        equipped
          ? tr(`Не удалось снять: ${def.title}`, `Failed to unequip: ${def.title}`)
          : tr(`Не удалось надеть: ${def.title}`, `Failed to equip: ${def.title}`),
      );
      return;
    }
    ctx.toast(
      equipped
        ? tr(`Снят: ${def.title}`, `Unequipped: ${def.title}`)
        : tr(`Надет: ${def.title}`, `Equipped: ${def.title}`),
    );
  }

  function createBoosterView(def: BoosterDef): BoosterView {
    const price = BOOSTER_PRICES[def.id] ?? def.price;

    const countEl = el('span', {
      className: 'tt-metahub-boost__count',
      attrs: { title: tr('Количество в инвентаре', 'Inventory count') },
    });
    const equippedBadgeEl = el('span', { className: 'tt-metahub-boost__badge' });
    equippedBadgeEl.append(
      icon('check', BADGE_ICON_SIZE),
      el('span', { text: tr('Надет', 'Equipped') }),
    );
    equippedBadgeEl.hidden = true;

    const iconWrap = el(
      'div',
      { className: 'tt-metahub-boost__icon', attrs: { 'aria-hidden': 'true' } },
      icon(BOOSTER_ICONS[def.id], CARD_ICON_SIZE),
    );
    const media = el('div', { className: 'tt-metahub-boost__media' }, iconWrap, countEl);

    const nameEl = el('h3', { className: 'tt-metahub-boost__name', text: def.title });
    const effectEl = el('div', {
      className: 'tt-metahub-boost__effect',
      text: getEffectShort(def),
      attrs: { title: def.description },
    });
    const body = el('div', { className: 'tt-metahub-boost__body' }, nameEl, effectEl);

    const priceText = formatCoins(price);
    const priceEl = el(
      'div',
      {
        className: 'tt-metahub-boost__price',
        attrs: { title: tr(`Цена: ${priceText}`, `Price: ${priceText}`) },
      },
      icon('coin', PRICE_ICON_SIZE),
      el('span', { text: formatNumber(price) }),
    );
    const top = el('div', { className: 'tt-metahub-boost__top' }, priceEl, equippedBadgeEl);

    const equipButton = createButton3D({
      label: tr('Экипировать', 'Equip'),
      scheme: 'blue',
      size: 'md',
      className: 'tt-metahub-boost__btn tt-metahub-boost__btn--equip',
      onClick: () => handleToggleBooster(def),
    });
    const buyButton = createButton3D({
      label: tr('Купить', 'Buy'),
      scheme: 'green',
      size: 'md',
      className: 'tt-metahub-boost__btn tt-metahub-boost__btn--buy',
      onClick: () => handleBuyBooster(def),
    });
    const actions = el(
      'div',
      { className: 'tt-metahub-boost__actions' },
      equipButton.element,
      buyButton.element,
    );
    const side = el('div', { className: 'tt-metahub-boost__side' }, top, actions);

    const element = el(
      'article',
      {
        className: 'tt-metahub-boost__card',
        dataset: { booster: def.id },
        attrs: { title: def.description },
      },
      media,
      body,
      side,
    );

    return { def, price, element, countEl, equippedBadgeEl, priceEl, equipButton, buyButton };
  }

  for (const def of BOOSTER_DEFS) {
    const view = createBoosterView(def);
    views.push(view);
    grid.append(view.element);
  }

  const scroll = el('div', { className: 'tt-metahub-boost__scroll' }, grid);
  const root = el(
    'div',
    { className: 'tt-metahub-boost', attrs: { 'data-tab': 'boosters' } },
    head,
    scroll,
  );
  container.append(root);

  // --- Обновление интерфейса -------------------------------------------------

  function updateSlots(progress: GameProgress): void {
    const defs = getEquippedBoosterDefs(progress);
    const equippedCount = defs.length;
    slotsLabelEl.textContent = tr(
      `СЛОТЫ ${equippedCount}/${MAX_EQUIPPED_BOOSTERS}`,
      `SLOTS ${equippedCount}/${MAX_EQUIPPED_BOOSTERS}`,
    );
    slotsLabelEl.classList.toggle('is-full', equippedCount >= MAX_EQUIPPED_BOOSTERS);

    slotButtons.forEach((button, index) => {
      const def = defs[index];
      clear(button);
      if (def) {
        button.className = 'tt-metahub-boost__slot is-filled';
        button.disabled = false;
        button.dataset.booster = def.id;
        button.append(icon(BOOSTER_ICONS[def.id], SLOT_ICON_SIZE));
        const label = tr(
          `Слот ${index + 1}: ${def.title} надет. Нажмите, чтобы снять`,
          `Slot ${index + 1}: ${def.title} equipped. Click to unequip`,
        );
        button.setAttribute('aria-label', label);
        button.title = label;
      } else {
        button.className = 'tt-metahub-boost__slot is-empty';
        button.disabled = true;
        button.removeAttribute('data-booster');
        button.append(icon('plus', SLOT_ICON_SIZE));
        const label = tr(`Слот ${index + 1}: пусто`, `Slot ${index + 1}: empty`);
        button.setAttribute('aria-label', label);
        button.title = label;
      }
    });
  }

  function updateBoosterView(view: BoosterView, progress: GameProgress, coins: number): void {
    const { def, price } = view;
    const inventory = progress.meta.boostersInventory;
    const equippedIds = progress.meta.equippedBoosters;
    const count = toBoosterCount(inventory[def.id]);
    const equipped = equippedIds.includes(def.id);
    const canAfford = coins >= price;
    const maxed = count >= MAX_BOOSTER_COUNT;

    view.element.classList.toggle('is-equipped', equipped);
    view.element.dataset.equipped = equipped ? 'true' : 'false';
    view.countEl.textContent = `×${formatNumber(count)}`;
    view.countEl.classList.toggle('is-empty', count <= 0);
    view.equippedBadgeEl.hidden = !equipped;
    view.priceEl.classList.toggle('is-short', !maxed && !canAfford);

    view.equipButton.setLabel(equipped ? tr('Снять', 'Unequip') : tr('Экипировать', 'Equip'));
    view.equipButton.element.classList.toggle('tt-btn--gold', equipped);
    view.equipButton.element.classList.toggle('tt-btn--blue', !equipped);

    let equipTitle: string;
    let equipAria: string;
    if (equipped) {
      equipTitle = tr(
        `Снять бустер «${def.title}» (в наличии ${formatNumber(count)})`,
        `Unequip booster "${def.title}" (${formatNumber(count)} in stock)`,
      );
      equipAria = tr(`Снять бустер «${def.title}»`, `Unequip booster "${def.title}"`);
    } else if (count <= 0) {
      equipTitle = tr(
        `Бустер «${def.title}» закончился`,
        `Booster "${def.title}" is out of stock`,
      );
      equipAria = tr(
        `Экипировать «${def.title}»: бустер закончился`,
        `Equip "${def.title}": booster is out of stock`,
      );
    } else if (equippedIds.length >= MAX_EQUIPPED_BOOSTERS) {
      equipTitle = getBoosterSlotsFullToast();
      equipAria = tr(
        `Экипировать «${def.title}»: ${equipTitle.toLowerCase()}`,
        `Equip "${def.title}": ${equipTitle.toLowerCase()}`,
      );
    } else {
      equipTitle = tr(
        `Надеть бустер «${def.title}» на следующий бой: ${def.description}`,
        `Equip booster "${def.title}" for the next battle: ${def.description}`,
      );
      equipAria = tr(
        `Экипировать бустер «${def.title}» на следующий бой`,
        `Equip booster "${def.title}" for the next battle`,
      );
    }
    view.equipButton.element.title = equipTitle;
    view.equipButton.element.setAttribute('aria-label', equipAria);

    let buyTitle: string;
    if (maxed) {
      buyTitle = tr(`Максимум бустеров: ${def.title}`, `Maximum boosters: ${def.title}`);
    } else if (!canAfford) {
      const short = Math.max(1, price - coins);
      buyTitle = tr(
        `Не хватает ${formatCoins(short)} на «${def.title}»`,
        `Need ${formatCoins(short)} more for "${def.title}"`,
      );
    } else {
      const priceText = formatCoins(price);
      buyTitle = tr(
        `Купить «${def.title}» за ${priceText}`,
        `Buy "${def.title}" for ${priceText}`,
      );
    }
    view.buyButton.element.title = buyTitle;
    view.buyButton.element.setAttribute('aria-label', buyTitle);
  }

  function applyProgress(progress: GameProgress): void {
    const coins = Number.isFinite(progress.coins) ? Math.max(0, Math.floor(progress.coins)) : 0;
    for (const view of views) {
      updateBoosterView(view, progress, coins);
    }
    updateSlots(progress);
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
      for (const view of views) {
        view.equipButton.destroy();
        view.buyButton.destroy();
      }
      shopButton.destroy();
      root.remove();
    },
  };
}
