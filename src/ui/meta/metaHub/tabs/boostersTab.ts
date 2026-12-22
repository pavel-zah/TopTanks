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

const STYLE_ID = 'tt-metahub-tab-boosters-styles';
const TAB_TITLE = 'БУСТЕРЫ';
const SHOP_BUTTON_LABEL = 'Магазин';
const BOOSTER_SLOTS_FULL_TOAST = `Все ${MAX_EQUIPPED_BOOSTERS} слота заняты — снимите другой бустер`;

const SLOT_ICON_SIZE = 28;
const CARD_ICON_SIZE = 72;
const BADGE_ICON_SIZE = 14;
const PRICE_ICON_SIZE = 24;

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
  gap: 10px;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  color: var(--tt-text);
  font-family: var(--tt-font);
  font-weight: 800;
}

/* --- Шапка: заголовок, слоты экипировки, кнопка магазина ------------------ */

.tt-metahub-boost__head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  flex-wrap: wrap;
  min-width: 0;
}
.tt-metahub-boost__title {
  margin: 0;
  color: #ffffff;
  font-size: clamp(20px, 2.6vw, 30px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow:
    0 2px 0 rgba(0, 0, 0, 0.35),
    0 5px 14px rgba(10, 4, 30, 0.45);
  white-space: nowrap;
}
.tt-metahub-boost__slots-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tt-metahub-boost__slots-label {
  color: #ede9fe;
  font-size: clamp(13px, 1.5vw, 16px);
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
  white-space: nowrap;
}
.tt-metahub-boost__slots-label.is-full {
  color: #bef264;
}
.tt-metahub-boost__slots {
  display: flex;
  align-items: center;
  gap: 6px;
}
.tt-metahub-boost__slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(38px, 5.2vh, 50px);
  height: clamp(38px, 5.2vh, 50px);
  padding: 4px;
  border: 0;
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(78, 44, 156, 0.95), rgba(24, 12, 58, 0.96));
  box-shadow:
    0 4px 0 rgba(8, 3, 28, 0.55),
    0 6px 10px rgba(5, 2, 20, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.22);
  color: #a78bfa;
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
  background: linear-gradient(180deg, #8b5cf6 0%, #5b21b6 100%);
  box-shadow:
    0 4px 0 #3f1a8a,
    0 6px 10px rgba(5, 2, 20, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.35);
}
.tt-metahub-boost__slot.is-empty {
  cursor: default;
}
.tt-metahub-boost__slot.is-empty svg {
  width: 55%;
  height: 55%;
  opacity: 0.78;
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
    0 1px 0 #3f1a8a,
    inset 0 2px 0 rgba(255, 255, 255, 0.3);
}
.tt-metahub-boost__slot:focus-visible {
  outline: 3px solid #fef08a;
  outline-offset: 2px;
}
.tt-metahub-boost__shop.tt-btn {
  margin-left: auto;
  flex: 0 0 auto;
}

/* --- Сетка карточек -------------------------------------------------------- */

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
  padding: 6px 4px 10px;
  scrollbar-width: thin;
  scrollbar-color: rgba(196, 181, 253, 0.45) transparent;
}
.tt-metahub-boost__scroll::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.tt-metahub-boost__scroll::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(196, 181, 253, 0.42);
}
.tt-metahub-boost__scroll::-webkit-scrollbar-track {
  background: transparent;
}

.tt-metahub-boost__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(165px, 100%), 1fr));
  grid-auto-rows: minmax(min-content, 1fr);
  align-items: stretch;
  align-content: stretch;
  flex: 1 1 auto;
  gap: 12px;
  min-width: 0;
}

.tt-metahub-boost__card {
  --tt-boost-edge: #3f1a8a;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
  min-height: 0;
  padding: 10px 10px 12px;
  border: 0;
  border-radius: 20px;
  overflow: hidden;
  color: #ffffff;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0) 40%),
    linear-gradient(165deg, #8b5cf6 0%, #6d28d9 62%, #5b21b6 100%);
  box-shadow:
    0 6px 0 var(--tt-boost-edge),
    0 12px 20px rgba(8, 3, 28, 0.42),
    inset 0 3px 0 rgba(255, 255, 255, 0.34),
    inset 0 -3px 0 rgba(0, 0, 0, 0.16);
  transition:
    transform 0.12s ease,
    box-shadow 0.12s ease,
    filter 0.12s ease;
}
.tt-metahub-boost__card[data-booster="armor_plate"] {
  --tt-boost-edge: #172554;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 40%),
    linear-gradient(165deg, #60a5fa 0%, #2563eb 62%, #1e3a8a 100%);
}
.tt-metahub-boost__card[data-booster="double_tank"] {
  --tt-boost-edge: #7c2d12;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 40%),
    linear-gradient(165deg, #fbbf24 0%, #f97316 58%, #c2410c 100%);
}
.tt-metahub-boost__card[data-booster="laser_ballistics"] {
  --tt-boost-edge: #075985;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 40%),
    linear-gradient(165deg, #22d3ee 0%, #0284c7 60%, #075985 100%);
}
.tt-metahub-boost__card[data-booster="super_charge"] {
  --tt-boost-edge: #3b0764;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 40%),
    linear-gradient(165deg, #c084fc 0%, #7c3aed 58%, #4c1d95 100%);
}
.tt-metahub-boost__card[data-booster="repair_kit"] {
  --tt-boost-edge: #14532d;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 40%),
    linear-gradient(165deg, #4ade80 0%, #16a34a 60%, #14532d 100%);
}
.tt-metahub-boost__card.is-equipped {
  transform: translateY(-2px);
  box-shadow:
    0 0 0 4px #fde047,
    0 6px 0 var(--tt-boost-edge),
    0 14px 22px rgba(8, 3, 28, 0.45),
    inset 0 3px 0 rgba(255, 255, 255, 0.42);
}

.tt-metahub-boost__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 28px;
  flex: 0 0 auto;
}
.tt-metahub-boost__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 46px;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(15, 8, 40, 0.72);
  color: #fff7e6;
  font-size: clamp(15px, 1.7vw, 19px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
  white-space: nowrap;
  box-shadow:
    0 2px 0 rgba(8, 3, 28, 0.5),
    inset 0 1px 0 rgba(255, 255, 255, 0.22);
}
.tt-metahub-boost__count.is-empty {
  color: #e2e8f0;
}
.tt-metahub-boost__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  background: linear-gradient(180deg, #a3e635 0%, #65a30d 100%);
  color: #ffffff;
  font-size: clamp(12px, 1.3vw, 14px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.3);
  white-space: nowrap;
  box-shadow:
    0 2px 0 #3f6212,
    inset 0 1px 0 rgba(255, 255, 255, 0.4);
}
.tt-metahub-boost__badge svg {
  display: block;
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
}
.tt-metahub-boost__badge[hidden] {
  display: none;
}

.tt-metahub-boost__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(48px, 16vh, 128px);
  height: clamp(48px, 16vh, 128px);
  margin: 0 auto;
  border-radius: 50%;
  background: radial-gradient(
    circle at 50% 36%,
    rgba(255, 255, 255, 0.42),
    rgba(255, 255, 255, 0.08) 55%,
    rgba(255, 255, 255, 0) 72%
  );
  filter: drop-shadow(0 5px 5px rgba(8, 3, 28, 0.35));
}
.tt-metahub-boost__icon svg {
  display: block;
  width: 100%;
  height: 100%;
}

.tt-metahub-boost__name {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  min-height: 2.2em;
  color: #ffffff;
  font-size: clamp(13px, 1.4vw, 18px);
  font-weight: 900;
  line-height: 1.08;
  letter-spacing: 0.02em;
  text-align: center;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
  overflow-wrap: anywhere;
}

.tt-metahub-boost__effect {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  max-width: 100%;
  padding: 4px 10px;
  overflow: hidden;
  border-radius: 10px;
  background: rgba(20, 12, 36, 0.56);
  color: #fde047;
  font-size: clamp(14px, 1.5vw, 19px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.02em;
  text-align: center;
  text-overflow: ellipsis;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.4);
  white-space: nowrap;
  box-shadow:
    inset 0 2px 4px rgba(0, 0, 0, 0.35),
    0 1px 0 rgba(255, 255, 255, 0.16);
}

.tt-metahub-boost__price {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: #fef3c7;
  font-size: clamp(17px, 2vw, 24px);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
  white-space: nowrap;
}
.tt-metahub-boost__price svg {
  display: block;
  flex: 0 0 auto;
  width: clamp(20px, 2.4vw, 28px);
  height: clamp(20px, 2.4vw, 28px);
}
.tt-metahub-boost__price.is-short {
  color: #fecaca;
}

.tt-metahub-boost__actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}
.tt-metahub-boost__btn.tt-btn {
  width: 100%;
  min-height: 40px;
  padding: 7px 8px;
  gap: 6px;
  border-radius: 13px;
  font-size: clamp(12px, 1.15vw, 15px);
  letter-spacing: 0.02em;
  box-shadow:
    0 4px 0 var(--tt-btn-edge),
    0 7px 10px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.4),
    inset 0 -2px 0 rgba(0, 0, 0, 0.16);
}
.tt-metahub-boost__btn.tt-btn:active:not(:disabled):not(.is-disabled) {
  transform: translateY(3px);
  box-shadow:
    0 1px 0 var(--tt-btn-edge),
    0 2px 5px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.28);
}

/* --- Узкая область контента (мобильный ландшафт / сайдбар) ---------------- */

@container (max-width: 619px) {
  .tt-metahub-boost__head {
    gap: 6px;
  }
  .tt-metahub-boost__title {
    font-size: 16px;
  }
  .tt-metahub-boost__slots-wrap {
    gap: 5px;
  }
  .tt-metahub-boost__slots-label {
    font-size: 12px;
  }
  .tt-metahub-boost__slots {
    gap: 4px;
  }
  .tt-metahub-boost__slot {
    width: 30px;
    height: 30px;
    padding: 3px;
    border-radius: 10px;
    box-shadow:
      0 3px 0 rgba(8, 3, 28, 0.55),
      inset 0 1px 0 rgba(255, 255, 255, 0.2);
  }
  .tt-metahub-boost__shop.tt-btn {
    min-height: 32px;
    padding: 5px 9px;
    gap: 4px;
    border-radius: 10px;
    font-size: 12px;
  }
  .tt-metahub-boost__shop.tt-btn .tt-btn__icon svg {
    width: 14px;
    height: 14px;
  }

  .tt-metahub-boost__scroll {
    padding: 4px 2px 6px;
  }
  .tt-metahub-boost__grid {
    gap: 8px;
  }
  .tt-metahub-boost__card {
    gap: 4px;
    padding: 7px 7px 9px;
    border-radius: 16px;
  }
  .tt-metahub-boost__top {
    min-height: 24px;
    gap: 4px;
  }
  .tt-metahub-boost__count {
    min-width: 36px;
    padding: 2px 8px;
    font-size: 14px;
  }
  .tt-metahub-boost__badge {
    gap: 3px;
    padding: 2px 7px;
    font-size: 11px;
  }
  .tt-metahub-boost__badge svg {
    width: 11px;
    height: 11px;
  }
  .tt-metahub-boost__icon {
    width: 48px;
    height: 48px;
  }
  .tt-metahub-boost__name {
    font-size: 12px;
    min-height: 2.1em;
  }
  .tt-metahub-boost__effect {
    padding: 3px 7px;
    border-radius: 8px;
    font-size: 12px;
  }
  .tt-metahub-boost__price {
    gap: 4px;
    font-size: 15px;
  }
  .tt-metahub-boost__price svg {
    width: 17px;
    height: 17px;
  }
  .tt-metahub-boost__actions {
    gap: 6px;
  }
  .tt-metahub-boost__btn.tt-btn {
    min-height: 32px;
    padding: 5px 6px;
    border-radius: 10px;
    font-size: 12px;
    letter-spacing: 0;
    box-shadow:
      0 3px 0 var(--tt-btn-edge),
      0 5px 8px rgba(8, 3, 28, 0.38),
      inset 0 2px 0 rgba(255, 255, 255, 0.38);
  }
}

/* --- Низкий ландшафт (640x360) -------------------------------------------- */

@media (max-height: 460px) {
  .tt-metahub-boost {
    gap: 6px;
  }
  .tt-metahub-boost__head {
    gap: 6px;
  }
  .tt-metahub-boost__title {
    font-size: 18px;
  }
  .tt-metahub-boost__slots-label {
    font-size: 12px;
  }
  .tt-metahub-boost__slot {
    width: 34px;
    height: 34px;
    padding: 3px;
    border-radius: 11px;
  }
  .tt-metahub-boost__shop.tt-btn {
    min-height: 34px;
    padding: 5px 10px;
    font-size: 12px;
  }
  .tt-metahub-boost__scroll {
    padding: 3px 2px 5px;
  }
  .tt-metahub-boost__grid {
    gap: 8px;
  }
  .tt-metahub-boost__card {
    gap: 4px;
    padding: 6px 7px 8px;
    border-radius: 16px;
    box-shadow:
      0 4px 0 var(--tt-boost-edge),
      0 8px 12px rgba(8, 3, 28, 0.38),
      inset 0 2px 0 rgba(255, 255, 255, 0.32);
  }
  .tt-metahub-boost__card.is-equipped {
    box-shadow:
      0 0 0 3px #fde047,
      0 4px 0 var(--tt-boost-edge),
      0 9px 14px rgba(8, 3, 28, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.4);
  }
  .tt-metahub-boost__top {
    min-height: 22px;
  }
  .tt-metahub-boost__count {
    min-width: 36px;
    padding: 2px 7px;
    font-size: 13px;
  }
  .tt-metahub-boost__badge {
    padding: 2px 6px;
    font-size: 11px;
  }
  .tt-metahub-boost__icon {
    width: 44px;
    height: 44px;
  }
  .tt-metahub-boost__name {
    min-height: 2em;
    font-size: 12px;
  }
  .tt-metahub-boost__effect {
    padding: 3px 7px;
    border-radius: 8px;
    font-size: 12px;
  }
  .tt-metahub-boost__price {
    gap: 4px;
    font-size: 15px;
  }
  .tt-metahub-boost__price svg {
    width: 17px;
    height: 17px;
  }
  .tt-metahub-boost__actions {
    gap: 6px;
  }
  .tt-metahub-boost__btn.tt-btn {
    min-height: 32px;
    padding: 5px 6px;
    border-radius: 10px;
    font-size: 12px;
    letter-spacing: 0;
    box-shadow:
      0 3px 0 var(--tt-btn-edge),
      0 5px 8px rgba(8, 3, 28, 0.38),
      inset 0 2px 0 rgba(255, 255, 255, 0.38);
  }
}

/* --- Десктоп: просторнее карточки ----------------------------------------- */

@media (min-width: 1280px) and (min-height: 720px) {
  .tt-metahub-boost {
    gap: 12px;
  }
  .tt-metahub-boost__grid {
    gap: 14px;
  }
  .tt-metahub-boost__card {
    padding: 12px 12px 14px;
    border-radius: 22px;
  }
  .tt-metahub-boost__btn.tt-btn {
    min-height: 44px;
    font-size: 15px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-metahub-boost__slot,
  .tt-metahub-boost__card {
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

function formatMultiplier(value: number): string {
  return Number.isFinite(value) ? String(value).replace('.', ',') : '1';
}

/** Короткая крупная подпись эффекта бустера (без мелкого поясняющего текста). */
function getEffectShort(def: BoosterDef): string {
  if (def.hpMultiplier !== undefined) {
    return `+${Math.round((def.hpMultiplier - 1) * 100)}% HP`;
  }
  if (def.fuelMultiplier !== undefined) {
    return `+${Math.round((def.fuelMultiplier - 1) * 100)}% ТОПЛИВА`;
  }
  if (def.aimLengthMultiplier !== undefined) {
    return `ПРИЦЕЛ ×${formatMultiplier(def.aimLengthMultiplier)}`;
  }
  if (def.firstShotDamageMultiplier !== undefined) {
    return `УРОН ×${formatMultiplier(def.firstShotDamageMultiplier)}`;
  }
  if (def.autoRepairPercent !== undefined) {
    return `РЕМОНТ ${Math.round(def.autoRepairPercent * 100)}%`;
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

  const titleEl = el('h2', { className: 'tt-metahub-boost__title', text: TAB_TITLE });
  const slotsLabelEl = el('span', { className: 'tt-metahub-boost__slots-label' });
  const slotButtons: HTMLButtonElement[] = [];
  const slotsEl = el('div', {
    className: 'tt-metahub-boost__slots',
    attrs: { role: 'group', 'aria-label': 'Слоты экипированных бустеров' },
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
    label: SHOP_BUTTON_LABEL,
    scheme: 'blue',
    size: 'sm',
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
      ctx.toast(`Куплено: ${def.title}`);
      return;
    }
    const progress = ctx.store.getState().progress;
    const price = BOOSTER_PRICES[def.id] ?? def.price;
    const coins = Number.isFinite(progress.coins) ? Math.max(0, Math.floor(progress.coins)) : 0;
    const count = toBoosterCount(progress.meta.boostersInventory[def.id]);
    if (count >= MAX_BOOSTER_COUNT) {
      ctx.toast(`Максимум бустеров: ${def.title}`);
      return;
    }
    const short = Math.max(1, price - coins);
    ctx.toast(`Не хватает ${formatNumber(short)} ${coinsWord(short)} на «${def.title}»`);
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
        ctx.toast(`Бустер «${def.title}» закончился`);
        return;
      }
      if (equippedIds.length >= MAX_EQUIPPED_BOOSTERS) {
        ctx.toast(BOOSTER_SLOTS_FULL_TOAST);
        return;
      }
    }
    const ok = ctx.store.toggleBoosterEquip(def.id);
    if (!ok) {
      ctx.toast(
        equipped ? `Не удалось снять: ${def.title}` : `Не удалось надеть: ${def.title}`,
      );
      return;
    }
    ctx.toast(equipped ? `Снят: ${def.title}` : `Надет: ${def.title}`);
  }

  function createBoosterView(def: BoosterDef): BoosterView {
    const price = BOOSTER_PRICES[def.id] ?? def.price;

    const countEl = el('span', {
      className: 'tt-metahub-boost__count',
      attrs: { title: 'Количество в инвентаре' },
    });
    const equippedBadgeEl = el('span', { className: 'tt-metahub-boost__badge' });
    equippedBadgeEl.append(icon('check', BADGE_ICON_SIZE), el('span', { text: 'Надет' }));
    equippedBadgeEl.hidden = true;
    const top = el('div', { className: 'tt-metahub-boost__top' }, countEl, equippedBadgeEl);

    const iconWrap = el(
      'div',
      { className: 'tt-metahub-boost__icon', attrs: { 'aria-hidden': 'true' } },
      icon(BOOSTER_ICONS[def.id], CARD_ICON_SIZE),
    );

    const nameEl = el('h3', { className: 'tt-metahub-boost__name', text: def.title });
    const effectEl = el('div', {
      className: 'tt-metahub-boost__effect',
      text: getEffectShort(def),
      attrs: { title: def.description },
    });
    const priceEl = el(
      'div',
      {
        className: 'tt-metahub-boost__price',
        attrs: { title: `Цена: ${formatNumber(price)} ${coinsWord(price)}` },
      },
      icon('coin', PRICE_ICON_SIZE),
      el('span', { text: formatNumber(price) }),
    );

    const equipButton = createButton3D({
      label: 'Экипировать',
      scheme: 'blue',
      size: 'sm',
      className: 'tt-metahub-boost__btn tt-metahub-boost__btn--equip',
      onClick: () => handleToggleBooster(def),
    });
    const buyButton = createButton3D({
      label: 'Купить',
      scheme: 'green',
      size: 'sm',
      className: 'tt-metahub-boost__btn tt-metahub-boost__btn--buy',
      onClick: () => handleBuyBooster(def),
    });
    const actions = el(
      'div',
      { className: 'tt-metahub-boost__actions' },
      equipButton.element,
      buyButton.element,
    );

    const element = el(
      'article',
      {
        className: 'tt-metahub-boost__card',
        dataset: { booster: def.id },
        attrs: { title: def.description },
      },
      top,
      iconWrap,
      nameEl,
      effectEl,
      priceEl,
      actions,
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
    slotsLabelEl.textContent = `СЛОТЫ ${equippedCount}/${MAX_EQUIPPED_BOOSTERS}`;
    slotsLabelEl.classList.toggle('is-full', equippedCount >= MAX_EQUIPPED_BOOSTERS);

    slotButtons.forEach((button, index) => {
      const def = defs[index];
      clear(button);
      if (def) {
        button.className = 'tt-metahub-boost__slot is-filled';
        button.disabled = false;
        button.dataset.booster = def.id;
        button.append(icon(BOOSTER_ICONS[def.id], SLOT_ICON_SIZE));
        const label = `Слот ${index + 1}: ${def.title} надет. Нажмите, чтобы снять`;
        button.setAttribute('aria-label', label);
        button.title = label;
      } else {
        button.className = 'tt-metahub-boost__slot is-empty';
        button.disabled = true;
        button.removeAttribute('data-booster');
        button.append(icon('plus', SLOT_ICON_SIZE));
        const label = `Слот ${index + 1}: пусто`;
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

    view.equipButton.setLabel(equipped ? 'Снять' : 'Экипировать');
    view.equipButton.element.classList.toggle('tt-btn--gold', equipped);
    view.equipButton.element.classList.toggle('tt-btn--blue', !equipped);

    let equipTitle: string;
    let equipAria: string;
    if (equipped) {
      equipTitle = `Снять бустер «${def.title}» (в наличии ${formatNumber(count)})`;
      equipAria = `Снять бустер «${def.title}»`;
    } else if (count <= 0) {
      equipTitle = `Бустер «${def.title}» закончился`;
      equipAria = `Экипировать «${def.title}»: бустер закончился`;
    } else if (equippedIds.length >= MAX_EQUIPPED_BOOSTERS) {
      equipTitle = BOOSTER_SLOTS_FULL_TOAST;
      equipAria = `Экипировать «${def.title}»: ${BOOSTER_SLOTS_FULL_TOAST.toLowerCase()}`;
    } else {
      equipTitle = `Надеть бустер «${def.title}» на следующий бой: ${def.description}`;
      equipAria = `Экипировать бустер «${def.title}» на следующий бой`;
    }
    view.equipButton.element.title = equipTitle;
    view.equipButton.element.setAttribute('aria-label', equipAria);

    let buyTitle: string;
    if (maxed) {
      buyTitle = `Максимум бустеров: ${def.title}`;
    } else if (!canAfford) {
      const short = Math.max(1, price - coins);
      buyTitle = `Не хватает ${formatNumber(short)} ${coinsWord(short)} на «${def.title}»`;
    } else {
      buyTitle = `Купить «${def.title}» за ${formatNumber(price)} ${coinsWord(price)}`;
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
