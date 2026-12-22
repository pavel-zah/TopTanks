// Экран «Магазин» (S9/S8): верхняя панель валют, вкладки «Сундуки» (бесплатный/героический/
// эпический), «Карточки» (витрина из 3 карточек за монеты) и «Бустеры» (расходники на бой
// за монеты с экипировкой до 3 слотов). Чистый DOM/CSS/SVG поверх
// HTML-меню; подписка на MetaStore и таймеры очищаются в destroy().

import {
  clear,
  createButton3D,
  createCurrencyPill,
  createNotificationDot,
  el,
  formatNumber,
  icon,
  tankSvg,
} from '../index';
import type { Button3DHandle, NotificationDotHandle } from '../index';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import {
  BOOSTER_DEFS,
  BOOSTER_PRICES,
  CHESTS,
  FREE_CHEST_BATTLES,
  FREE_CHEST_COOLDOWN_MS,
  MAX_BOOSTER_COUNT,
  MAX_EQUIPPED_BOOSTERS,
  SHOP_CARD_CONFIGS,
  SHOP_REFRESH_BATTLES,
  getMetaWeapon,
  getTankConfig,
} from '../../../meta/config/index.ts';
import type { BoosterDef } from '../../../meta/config/index.ts';
import { getStarProgress } from '../../../meta/logic/progression.ts';
import { canOpenChest } from '../../../meta/logic/rewards.ts';
import type { BoosterId, GameProgress, ShopCard } from '../../../meta/types.ts';

const SCREEN_TITLE = 'МАГАЗИН';
const TAB_CHESTS_LABEL = 'СУНДУКИ';
const TAB_CARDS_LABEL = 'КАРТОЧКИ';
const TAB_BOOSTERS_LABEL = 'БУСТЕРЫ';
const TAB_CHESTS_ID = 'tt-shop-tab-chests';
const TAB_CARDS_ID = 'tt-shop-tab-cards';
const TAB_BOOSTERS_ID = 'tt-shop-tab-boosters';
const PANEL_CHESTS_ID = 'tt-shop-panel-chests';
const PANEL_CARDS_ID = 'tt-shop-panel-cards';
const PANEL_BOOSTERS_ID = 'tt-shop-panel-boosters';
const STYLE_ID = 'tt-s9-shop';
const BOOSTER_SLOTS_FULL_TOAST = `Слоты бустеров заняты (${MAX_EQUIPPED_BOOSTERS}/${MAX_EQUIPPED_BOOSTERS})`;
const BOOSTER_MAX_INVENTORY_HINT = 'Достигнут максимум бустеров в инвентаре';
const TICK_INTERVAL_MS = 1000;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 60 * SECONDS_PER_MINUTE;
const MAX_TANK_STARS = 5;
const SHOP_CARD_TANK_WIDTH_PX = 112;
const CARD_STARS_MAX_LABEL = 'Макс.';
const CARD_KIND_FALLBACK_LABELS: Readonly<Record<ShopCard['kind'], string>> = {
  tank_cards: 'Карточки танка',
  weapon_cards: 'Карточки оружия',
};
const CARD_AMOUNT_FALLBACK_LABELS: Readonly<Record<ShopCard['kind'], string>> = {
  tank_cards: 'карточек танка',
  weapon_cards: 'карточек оружия',
};

type ShopTab = 'chests' | 'cards' | 'boosters';
type ShopChestKind = 'free' | 'heroic' | 'epic';

const SHOP_CHEST_KINDS: readonly ShopChestKind[] = ['free', 'heroic', 'epic'];

// Процедурные иконки бустеров (совпадают по смыслу с слотами бустеров в хабе).
const BOOSTER_VISUALS: Readonly<Record<BoosterId, string>> = {
  armor_plate:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.6 19 5.4v5.2c0 4.4-2.9 7.9-7 9.9-4.1-2-7-5.5-7-9.9V5.4z" fill="currentColor"/><path d="M12 6.4v7.2M8.4 10h7.2" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.6"/></svg>',
  double_tank:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9.4 5.6V3.6h4.2v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 5.6h9.2l2.8 2.8v10.2c0 1.2-1 2.2-2.2 2.2H7c-1.2 0-2.2-1-2.2-2.2V7.8C4.8 6.6 5.8 5.6 7 5.6z" fill="currentColor"/><path d="M8.4 11h6v4.2h-6z" fill="#ffffff" opacity="0.5"/></svg>',
  laser_ballistics:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="7.4" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 1.8v4.2M12 18v4.2M1.8 12H6M18 12h4.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  super_charge:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M13.6 2.2 5.4 13.6h5.1l-1.1 8.2 8.4-11.8h-5.2z" fill="currentColor"/></svg>',
  repair_kit:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="9" y="2.8" width="6" height="18.4" rx="2" fill="currentColor"/><rect x="2.8" y="9" width="18.4" height="6" rx="2" fill="currentColor"/></svg>',
};

interface BoosterView {
  def: BoosterDef;
  price: number;
  element: HTMLElement;
  countEl: HTMLElement;
  priceEl: HTMLElement;
  equippedBadgeEl: HTMLElement;
  buyButton: Button3DHandle;
  equipButton: Button3DHandle;
}

const SHOP_CSS = `
.tt-shop-topbar__left { flex: 0 1 auto; }
.tt-shop-topbar__right { margin-left: auto; flex-wrap: nowrap; }
.tt-shop-title {
  margin: 0;
  font-size: clamp(19px, 2.8vw, 28px);
  letter-spacing: 0.05em;
  white-space: nowrap;
}

.tt-shop-tabs {
  display: flex;
  align-items: center;
  align-self: flex-start;
  gap: 6px;
  flex: 0 0 auto;
  max-width: 100%;
  padding: 4px;
  border: 1px solid var(--tt-panel-border);
  border-radius: var(--tt-radius-md);
  background: rgba(15, 8, 40, 0.55);
  box-shadow: inset 0 2px 7px rgba(0, 0, 0, 0.32);
}
.tt-shop-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 5px 16px;
  border: 2px solid transparent;
  border-radius: 12px;
  background: transparent;
  color: var(--tt-text-muted);
  font-family: var(--tt-font);
  font-size: 14px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.12s ease,
    background 0.12s ease,
    border-color 0.12s ease,
    transform 0.08s ease,
    box-shadow 0.08s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-shop-tab svg { display: block; width: 17px; height: 17px; flex: 0 0 auto; }
.tt-shop-tab:hover:not(.is-active) { color: var(--tt-text-soft); background: rgba(124, 92, 214, 0.2); }
.tt-shop-tab.is-active {
  border-color: rgba(253, 224, 71, 0.85);
  background: linear-gradient(180deg, #7c5cd6 0%, #4c2e96 100%);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(20, 8, 50, 0.55);
  box-shadow:
    0 3px 0 #2a1659,
    0 5px 10px rgba(8, 3, 28, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.35);
}
.tt-shop-tab.is-active:active {
  transform: translateY(2px);
  box-shadow:
    0 1px 0 #2a1659,
    inset 0 1px 0 rgba(255, 255, 255, 0.3);
}
.tt-shop-tab:focus-visible { outline: 3px solid #fef08a; outline-offset: 2px; }
.tt-shop-tab .tt-dot { top: -4px; right: -4px; }

.tt-shop-body {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.tt-shop-panel {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--tt-gap-sm);
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 2px;
  scrollbar-width: thin;
  scrollbar-color: rgba(196, 181, 253, 0.45) transparent;
}
.tt-shop-panel[hidden] { display: none; }
.tt-shop-panel::-webkit-scrollbar { width: 8px; }
.tt-shop-panel::-webkit-scrollbar-thumb {
  background: rgba(196, 181, 253, 0.42);
  border-radius: var(--tt-radius-pill);
}

/* --- Вкладка «Сундуки» ---------------------------------------------------- */

.tt-shop-chests {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-content: start;
  gap: var(--tt-gap-md);
  flex: 0 0 auto;
  width: 100%;
  max-width: 1120px;
  min-width: 0;
  margin: auto;
}
.tt-shop-chest {
  --shop-accent: #a3e635;
  --shop-accent-soft: rgba(163, 230, 53, 0.22);
  --shop-accent-border: rgba(163, 230, 53, 0.52);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.tt-shop-chest--heroic {
  --shop-accent: #38bdf8;
  --shop-accent-soft: rgba(56, 189, 248, 0.22);
  --shop-accent-border: rgba(56, 189, 248, 0.52);
}
.tt-shop-chest--epic {
  --shop-accent: #e879f9;
  --shop-accent-soft: rgba(232, 121, 249, 0.24);
  --shop-accent-border: rgba(232, 121, 249, 0.55);
}
.tt-shop-chest__head { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.tt-shop-chest__icon {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  border: 2px solid var(--shop-accent-border);
  border-radius: 16px;
  background: radial-gradient(circle at 50% 42%, var(--shop-accent-soft), rgba(15, 8, 40, 0.72) 78%);
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.16),
    0 4px 10px rgba(8, 3, 28, 0.35);
}
.tt-shop-chest__icon > svg { display: block; width: 42px; height: 42px; }
.tt-shop-chest__info { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.tt-shop-chest__name {
  margin: 0;
  color: #ffffff;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.55);
}
.tt-shop-chest__desc {
  margin: 0;
  color: var(--tt-text-muted);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
}
.tt-shop-chest__loot {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 6px;
  min-width: 0;
}
.tt-shop-loot {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  padding: 3px 6px;
  overflow: hidden;
  border: 1px solid rgba(196, 181, 253, 0.16);
  border-radius: 8px;
  background: rgba(12, 6, 32, 0.45);
  color: var(--tt-text-soft);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
}
.tt-shop-loot svg { display: block; width: 14px; height: 14px; flex: 0 0 auto; }
.tt-shop-loot span { overflow: hidden; text-overflow: ellipsis; }
.tt-shop-chest__note {
  min-height: 15px;
  color: var(--tt-text-soft);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.tt-shop-chest__note.is-ready { color: #fde047; text-shadow: 0 1px 0 rgba(20, 8, 50, 0.5); }
.tt-shop-chest__note.is-short { color: #fca5a5; }
.tt-shop-meter { display: flex; align-items: center; gap: 8px; min-width: 0; }
.tt-shop-meter__label {
  flex: 0 0 auto;
  color: var(--tt-text-muted);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-shop-meter .tt-progress { flex: 1 1 auto; height: 8px; }
.tt-shop-chest__buy {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  margin-top: auto;
  min-width: 0;
}
.tt-shop-chest__buy .tt-shop-price { align-self: center; }
.tt-shop-chest__buy .tt-btn { width: 100%; }
.tt-shop-price {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  min-height: 28px;
  padding: 2px 8px 2px 5px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.6);
  color: #fef3c7;
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-shop-price svg { display: block; width: 17px; height: 17px; }
.tt-shop-price.is-short { border-color: rgba(248, 113, 113, 0.55); color: #fca5a5; }
.tt-shop-chest.is-ready {
  border-color: #fde047;
  animation: tt-shop-ready-pulse 1.4s ease-in-out infinite;
}
.tt-shop-chest.is-unaffordable .tt-shop-chest__icon { opacity: 0.78; }
@keyframes tt-shop-ready-pulse {
  0%, 100% {
    box-shadow:
      0 6px 14px rgba(8, 3, 28, 0.35),
      0 0 0 0 rgba(253, 224, 71, 0.55),
      inset 0 1px 0 var(--tt-panel-highlight);
  }
  50% {
    box-shadow:
      0 6px 14px rgba(8, 3, 28, 0.35),
      0 0 0 7px rgba(253, 224, 71, 0),
      inset 0 1px 0 var(--tt-panel-highlight);
  }
}

/* --- Вкладка «Карточки» --------------------------------------------------- */

.tt-shop-showcase {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 0 0 auto;
  width: 100%;
  max-width: 1120px;
  min-width: 0;
  margin: 0 auto;
}
.tt-shop-showcase__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 10px;
  min-width: 0;
}
.tt-shop-showcase__title {
  color: var(--tt-text);
  font-size: 13px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.tt-shop-showcase__timer {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #fef3c7;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-shop-showcase__progress { display: flex; align-items: center; gap: 8px; min-width: 0; }
.tt-shop-showcase__label {
  flex: 0 0 auto;
  color: var(--tt-text-muted);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-shop-showcase__progress .tt-progress { flex: 1 1 auto; height: 8px; }
.tt-shop-cards {
  flex: 0 0 auto;
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
}
.tt-shop-empty {
  grid-column: 1 / -1;
  padding: 24px 12px;
  border: 1px dashed var(--tt-panel-border);
  border-radius: var(--tt-radius-md);
  color: var(--tt-text-muted);
  font-size: 13px;
  font-weight: 700;
  text-align: center;
}
.tt-shop-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.tt-shop-card.is-purchased { opacity: 0.82; border-color: rgba(163, 230, 53, 0.45); }
.tt-shop-card.is-unaffordable .tt-shop-card__visual { filter: saturate(0.7); }
.tt-shop-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.tt-shop-card__kind {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  overflow: hidden;
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tt-shop-card__kind svg { display: block; width: 14px; height: 14px; flex: 0 0 auto; }
.tt-shop-card__kind span { overflow: hidden; text-overflow: ellipsis; }
.tt-shop-card__owned {
  position: absolute;
  top: 5px;
  right: 5px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border: 1px solid rgba(163, 230, 53, 0.55);
  border-radius: var(--tt-radius-pill);
  background: rgba(63, 98, 18, 0.55);
  color: #d9f99d;
  font-size: 10px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.tt-shop-card__owned[hidden] { display: none; }
.tt-shop-card__owned svg { display: block; width: 12px; height: 12px; }
.tt-shop-card__visual {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 76px;
  overflow: hidden;
  border: 1px solid rgba(196, 181, 253, 0.16);
  border-radius: 12px;
  background: radial-gradient(circle at 50% 45%, rgba(124, 92, 214, 0.32), rgba(12, 6, 32, 0.5) 78%);
}
.tt-shop-card__visual--weapon svg { display: block; width: 64px; height: 64px; }
.tt-shop-card__tank { width: 112px; height: auto; }
.tt-shop-card__name {
  margin: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: 15px;
  font-weight: 800;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.5);
}
.tt-shop-card__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.tt-shop-card__meta-text {
  min-width: 0;
  overflow: hidden;
  color: var(--tt-text-muted);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tt-shop-card__stars {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
  color: #fef3c7;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-shop-card__stars[hidden] { display: none; }
.tt-shop-card__stars svg { display: block; width: 13px; height: 13px; }
.tt-shop-card__footer {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  min-width: 0;
}
.tt-shop-card__price {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  min-height: 28px;
  padding: 2px 8px 2px 5px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.6);
  color: #fef3c7;
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-shop-card__price svg { display: block; width: 17px; height: 17px; }
.tt-shop-card__price.is-short { border-color: rgba(248, 113, 113, 0.55); color: #fca5a5; }
.tt-shop-card__footer .tt-btn { flex: 1 1 auto; min-width: 0; padding-left: 8px; padding-right: 8px; }

/* --- Вкладка «Бустеры» ---------------------------------------------------- */

.tt-shop-boosters {
  display: flex;
  flex-direction: column;
  gap: var(--tt-gap-sm);
  flex: 0 0 auto;
  width: 100%;
  max-width: 1120px;
  min-width: 0;
  margin: 0 auto;
}
.tt-shop-boosters__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 10px;
  min-width: 0;
}
.tt-shop-boosters__hint {
  margin: 0;
  min-width: 0;
  color: var(--tt-text-muted);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
}
.tt-shop-boosters__slots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  padding: 3px 10px;
  border: 1px solid var(--tt-panel-border);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.58);
  color: var(--tt-text-soft);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-shop-boosters__slots.is-full {
  border-color: rgba(163, 230, 53, 0.62);
  background: rgba(63, 98, 18, 0.55);
  color: #ecfccb;
}
.tt-shop-boosters__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(196px, 100%), 1fr));
  align-content: start;
  gap: var(--tt-gap-sm);
  min-width: 0;
}
.tt-card.tt-shop-booster {
  --shop-booster-accent: #fde047;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 10px;
}
.tt-card.tt-shop-booster[data-booster="armor_plate"] { --shop-booster-accent: #93c5fd; }
.tt-card.tt-shop-booster[data-booster="double_tank"] { --shop-booster-accent: #fdba74; }
.tt-card.tt-shop-booster[data-booster="laser_ballistics"] { --shop-booster-accent: #67e8f9; }
.tt-card.tt-shop-booster[data-booster="super_charge"] { --shop-booster-accent: #fde047; }
.tt-card.tt-shop-booster[data-booster="repair_kit"] { --shop-booster-accent: #86efac; }
.tt-card.tt-shop-booster.is-equipped {
  border-color: rgba(163, 230, 53, 0.65);
  box-shadow:
    0 0 0 2px rgba(163, 230, 53, 0.16),
    0 6px 14px rgba(8, 3, 28, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.tt-card.tt-shop-booster.is-unaffordable .tt-shop-booster__icon { opacity: 0.78; }
.tt-shop-booster__head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}
.tt-shop-booster__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  border: 1px solid rgba(196, 181, 253, 0.28);
  border-radius: 11px;
  background: radial-gradient(circle at 50% 42%, rgba(124, 92, 214, 0.32), rgba(15, 8, 40, 0.72) 78%);
  color: var(--shop-booster-accent);
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.14),
    0 3px 8px rgba(8, 3, 28, 0.32);
}
.tt-shop-booster__icon svg { display: block; width: 22px; height: 22px; }
.tt-shop-booster__heading {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-shop-booster__name {
  margin: 0;
  color: #ffffff;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.02em;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.55);
}
.tt-shop-booster__badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 7px;
  border: 1px solid rgba(163, 230, 53, 0.55);
  border-radius: var(--tt-radius-pill);
  background: rgba(63, 98, 18, 0.55);
  color: #d9f99d;
  font-size: 9px;
  font-weight: 800;
  line-height: 1.35;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  white-space: nowrap;
}
.tt-shop-booster__badge[hidden] { display: none; }
.tt-shop-booster__badge svg { display: block; width: 10px; height: 10px; }
.tt-shop-booster__desc {
  margin: 0;
  flex: 1 1 auto;
  color: var(--tt-text-muted);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
}
.tt-shop-booster__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.tt-shop-booster__count {
  min-width: 0;
  overflow: hidden;
  color: var(--tt-text-soft);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.tt-shop-booster__count.is-empty {
  color: var(--tt-text-muted);
  font-weight: 700;
}
.tt-shop-booster__price { min-height: 26px; }
.tt-shop-booster__actions {
  display: flex;
  align-items: stretch;
  gap: 6px;
  min-width: 0;
  margin-top: auto;
}
.tt-shop-booster__actions .tt-btn {
  flex: 1 1 0;
  width: 100%;
  min-width: 0;
  padding-left: 6px;
  padding-right: 6px;
  gap: 4px;
}
.tt-shop-booster__actions .tt-btn[hidden] { display: none; }

@media (max-width: 559px) {
  .tt-shop-chests { grid-template-columns: minmax(0, 1fr); }
}

@media (max-width: 520px) {
  .tt-shop-topbar { flex-wrap: wrap; row-gap: 6px; }
  .tt-shop-topbar__right { margin-left: 0; width: 100%; }
  .tt-shop-tabs { align-self: stretch; }
  .tt-shop-tab { flex: 1 1 0; padding-left: 8px; padding-right: 8px; font-size: 12px; }
  .tt-shop-tab svg { width: 15px; height: 15px; }
}

@media (max-height: 460px) {
  .tt-shop-title { font-size: 18px; }
  .tt-shop-tabs { gap: 4px; padding: 3px; }
  .tt-shop-tab { min-height: 28px; padding: 4px 12px; border-radius: 10px; font-size: 12px; }
  .tt-shop-tab svg { width: 15px; height: 15px; }
  .tt-shop-chests { gap: 8px; }
  .tt-shop-chest { gap: 5px; }
  .tt-shop-chest__icon { width: 44px; height: 44px; border-radius: 13px; }
  .tt-shop-chest__icon > svg { width: 32px; height: 32px; }
  .tt-shop-chest__name { font-size: 12px; }
  .tt-shop-chest__desc { font-size: 10px; line-height: 1.25; }
  .tt-shop-loot { gap: 3px; padding: 2px 5px; font-size: 10px; }
  .tt-shop-loot svg { width: 12px; height: 12px; }
  .tt-shop-chest__note { min-height: 13px; font-size: 11px; }
  .tt-shop-meter__label { font-size: 10px; }
  .tt-shop-meter .tt-progress { height: 6px; }
  .tt-shop-chest__buy { gap: 4px; }
  .tt-shop-price { min-height: 24px; padding: 2px 7px 2px 4px; font-size: 11px; }
  .tt-shop-price svg { width: 14px; height: 14px; }
  .tt-shop-showcase { gap: 4px; padding: 6px 8px; }
  .tt-shop-showcase__title { font-size: 11px; }
  .tt-shop-showcase__timer { font-size: 11px; }
  .tt-shop-showcase__label { font-size: 10px; }
  .tt-shop-showcase__progress .tt-progress { height: 6px; }
  .tt-shop-cards { gap: 8px; }
  .tt-shop-card { gap: 4px; padding: 8px; }
  .tt-shop-card__visual { height: 60px; border-radius: 10px; }
  .tt-shop-card__tank { width: 92px; }
  .tt-shop-card__visual--weapon svg { width: 48px; height: 48px; }
  .tt-shop-card__owned { top: 4px; right: 4px; padding: 1px 6px; font-size: 9px; }
  .tt-shop-card__name { font-size: 13px; }
  .tt-shop-card__meta-text { font-size: 10px; }
  .tt-shop-card__stars { font-size: 10px; }
  .tt-shop-card__stars svg { width: 12px; height: 12px; }
  .tt-shop-card__price { min-height: 24px; padding: 2px 7px 2px 4px; font-size: 11px; }
  .tt-shop-card__price svg { width: 14px; height: 14px; }
  .tt-shop-card .tt-btn--sm { min-height: 30px; padding: 4px 8px; font-size: 11px; }
  .tt-shop-boosters { gap: 6px; }
  .tt-shop-boosters__hint { font-size: 10px; }
  .tt-shop-boosters__slots { padding: 2px 8px; font-size: 11px; }
  .tt-shop-boosters__grid { gap: 6px; }
  .tt-card.tt-shop-booster { gap: 4px; padding: 7px; }
  .tt-shop-booster__icon { width: 30px; height: 30px; border-radius: 9px; }
  .tt-shop-booster__icon svg { width: 18px; height: 18px; }
  .tt-shop-booster__name { font-size: 12px; }
  .tt-shop-booster__desc { font-size: 10px; line-height: 1.25; }
  .tt-shop-booster__count { font-size: 10px; }
  .tt-shop-booster__price { min-height: 22px; padding: 2px 7px 2px 4px; font-size: 11px; }
  .tt-shop-booster__price svg { width: 14px; height: 14px; }
  .tt-shop-booster__actions { gap: 4px; }
  .tt-shop-booster__actions .tt-btn--sm { min-height: 28px; padding: 4px 5px; font-size: 11px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-shop-chest.is-ready {
    animation: none;
    box-shadow:
      0 0 0 3px rgba(253, 224, 71, 0.35),
      0 6px 14px rgba(8, 3, 28, 0.35),
      inset 0 1px 0 var(--tt-panel-highlight);
  }
  .tt-shop-tab { transition: none; }
}
`;

interface ChestCardHandle {
  kind: ShopChestKind;
  element: HTMLElement;
  noteEl: HTMLElement;
  meterLabelEl: HTMLElement;
  meterFillEl: HTMLElement;
  priceEl: HTMLElement;
  button: Button3DHandle;
  dot: NotificationDotHandle | null;
}

interface ShopCardView {
  card: ShopCard;
  element: HTMLElement;
  priceEl: HTMLElement;
  button: Button3DHandle;
  ownedBadgeEl: HTMLElement;
  starsEl: HTMLElement;
  starsTextEl: HTMLElement;
}

function ensureShopStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = SHOP_CSS;
  document.head.append(style);
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function toBoosterCount(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

function formatRange(range: { min: number; max: number }): string {
  if (range.min === range.max) {
    return formatNumber(range.min);
  }
  return `${formatNumber(range.min)}–${formatNumber(range.max)}`;
}

function formatDuration(ms: number, withHours: boolean): string {
  const safeMs = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const totalSeconds = Math.ceil(safeMs / MS_PER_SECOND);
  const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (withHours || hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

function crystalsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'кристалла';
  }
  return 'кристаллов';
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

function createLootChip(iconName: 'coin' | 'tank' | 'parts' | 'weapon', text: string, title: string): HTMLElement {
  return el(
    'span',
    { className: 'tt-shop-loot', attrs: { title } },
    icon(iconName, 14),
    el('span', { text }),
  );
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  ensureShopStyles();

  // Витрина должна быть актуальной к первому рендеру (проверка времени/боёв внутри store).
  if (ctx.store.getState().status === 'ready') {
    ctx.store.refreshShop();
  }

  let destroyed = false;
  let activeTab: ShopTab = 'chests';
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let renderedCards: readonly ShopCard[] | null = null;
  let cardViews: ShopCardView[] = [];
  let chestViews: ChestCardHandle[] = [];
  let boosterViews: BoosterView[] = [];

  // --- Верхняя панель --------------------------------------------------------

  const backButton = createButton3D({
    label: 'Назад',
    scheme: 'neutral',
    size: 'sm',
    icon: 'back',
    onClick: () => ctx.navigate('hub'),
  });

  const titleEl = el('h1', { className: 'tt-title tt-shop-title', text: SCREEN_TITLE });

  const gemsPill = createCurrencyPill({ kind: 'gems', value: lastProgress.gems });
  const coinsPill = createCurrencyPill({ kind: 'coins', value: lastProgress.coins });
  const partsPill = createCurrencyPill({ kind: 'parts', value: lastProgress.parts });

  const topbar = el(
    'header',
    { className: 'tt-topbar tt-shop-topbar' },
    el('div', { className: 'tt-topbar__group tt-shop-topbar__left' }, backButton.element, titleEl),
    el(
      'div',
      { className: 'tt-topbar__group tt-topbar__group--right tt-shop-topbar__right' },
      gemsPill.element,
      coinsPill.element,
      partsPill.element,
    ),
  );

  // --- Вкладки ---------------------------------------------------------------

  const chestTabDot = createNotificationDot({ visible: false });
  const chestsTabButton = el(
    'button',
    {
      className: 'tt-shop-tab tt-has-dot is-active',
      attrs: {
        type: 'button',
        role: 'tab',
        id: TAB_CHESTS_ID,
        'aria-selected': 'true',
        'aria-controls': PANEL_CHESTS_ID,
      },
      dataset: { tab: 'chests' },
      onClick: () => setActiveTab('chests'),
    },
    icon('chest', 17),
    el('span', { text: TAB_CHESTS_LABEL }),
    chestTabDot.element,
  );

  const cardsTabButton = el(
    'button',
    {
      className: 'tt-shop-tab',
      attrs: {
        type: 'button',
        role: 'tab',
        id: TAB_CARDS_ID,
        'aria-selected': 'false',
        'aria-controls': PANEL_CARDS_ID,
      },
      dataset: { tab: 'cards' },
      onClick: () => setActiveTab('cards'),
    },
    icon('shop', 17),
    el('span', { text: TAB_CARDS_LABEL }),
  );

  const boostersTabButton = el(
    'button',
    {
      className: 'tt-shop-tab',
      attrs: {
        type: 'button',
        role: 'tab',
        id: TAB_BOOSTERS_ID,
        'aria-selected': 'false',
        'aria-controls': PANEL_BOOSTERS_ID,
      },
      dataset: { tab: 'boosters' },
      onClick: () => setActiveTab('boosters'),
    },
    icon('fire', 17),
    el('span', { text: TAB_BOOSTERS_LABEL }),
  );

  const tabs = el(
    'nav',
    { className: 'tt-shop-tabs', attrs: { role: 'tablist', 'aria-label': 'Разделы магазина' } },
    chestsTabButton,
    cardsTabButton,
    boostersTabButton,
  );

  // --- Вкладка «Сундуки» -----------------------------------------------------

  const chestsGrid = el('div', { className: 'tt-shop-chests' });

  // --- Вкладка «Карточки» ----------------------------------------------------

  const showcaseTimerEl = el('span', { className: 'tt-shop-showcase__timer' });
  const showcaseLabelEl = el('span', { className: 'tt-shop-showcase__label' });
  const showcaseBar = el('div', { className: 'tt-progress tt-progress--blue' });
  const showcaseFill = el('div', { className: 'tt-progress__fill' });
  showcaseBar.append(showcaseFill);

  const showcase = el(
    'div',
    { className: 'tt-panel tt-panel--tight tt-shop-showcase' },
    el(
      'div',
      { className: 'tt-shop-showcase__head' },
      el('span', { className: 'tt-shop-showcase__title', text: 'Витрина карточек' }),
      showcaseTimerEl,
    ),
    el(
      'div',
      { className: 'tt-shop-showcase__progress' },
      showcaseLabelEl,
      showcaseBar,
    ),
  );

  const cardsGrid = el('div', { className: 'tt-shop-cards tt-grid tt-grid--3' });

  // --- Вкладка «Бустеры» -----------------------------------------------------

  const boostersSlotsEl = el('span', { className: 'tt-shop-boosters__slots' });
  const boostersHead = el(
    'div',
    { className: 'tt-shop-boosters__head' },
    el('p', {
      className: 'tt-shop-boosters__hint',
      text: `Действуют 1 бой. Надеть можно до ${MAX_EQUIPPED_BOOSTERS} бустеров — они тратятся при старте боя.`,
    }),
    boostersSlotsEl,
  );
  const boostersGrid = el('div', { className: 'tt-shop-boosters__grid' });
  const boostersPanel = el(
    'div',
    {
      className: 'tt-shop-panel tt-shop-panel--boosters',
      attrs: { role: 'tabpanel', id: PANEL_BOOSTERS_ID, 'aria-labelledby': TAB_BOOSTERS_ID },
    },
    el('div', { className: 'tt-shop-boosters' }, boostersHead, boostersGrid),
  );
  boostersPanel.hidden = true;

  const chestsPanel = el(
    'div',
    {
      className: 'tt-shop-panel tt-shop-panel--chests',
      attrs: { role: 'tabpanel', id: PANEL_CHESTS_ID, 'aria-labelledby': TAB_CHESTS_ID },
    },
    chestsGrid,
  );

  const cardsPanel = el(
    'div',
    {
      className: 'tt-shop-panel tt-shop-panel--cards',
      attrs: { role: 'tabpanel', id: PANEL_CARDS_ID, 'aria-labelledby': TAB_CARDS_ID },
    },
    showcase,
    cardsGrid,
  );
  cardsPanel.hidden = true;

  const body = el('div', { className: 'tt-shop-body' }, chestsPanel, cardsPanel, boostersPanel);

  const root = el(
    'div',
    {
      className: 'tt-screen tt-shop-screen',
      attrs: { 'data-screen': 'shop' },
      dataset: { tab: activeTab },
    },
    topbar,
    tabs,
    body,
  );

  for (const kind of SHOP_CHEST_KINDS) {
    const handle = createChestCard(kind);
    chestViews.push(handle);
    chestsGrid.append(handle.element);
  }

  for (const def of BOOSTER_DEFS) {
    const view = createBoosterView(def);
    boosterViews.push(view);
    boostersGrid.append(view.element);
  }

  container.append(root);

  // --- Создание DOM-элементов ------------------------------------------------

  function createChestCard(kind: ShopChestKind): ChestCardHandle {
    const config = CHESTS[kind];
    const dot = kind === 'free' ? createNotificationDot({ visible: false }) : null;

    const iconWrap = el('div', { className: `tt-shop-chest__icon tt-shop-chest__icon--${kind}` });
    iconWrap.append(icon('chest', 42));
    if (dot) {
      iconWrap.append(dot.element);
    }

    const head = el(
      'div',
      { className: 'tt-shop-chest__head' },
      iconWrap,
      el(
        'div',
        { className: 'tt-shop-chest__info' },
        el('h2', { className: 'tt-shop-chest__name', text: config.name }),
        el('p', { className: 'tt-shop-chest__desc', text: config.description }),
      ),
    );

    const loot = el(
      'div',
      { className: 'tt-shop-chest__loot' },
      createLootChip('coin', formatRange(config.coins), `Монеты: ${formatRange(config.coins)}`),
      createLootChip(
        'tank',
        formatRange(config.tankCards),
        `Карточки танка: ${formatRange(config.tankCards)}`,
      ),
      createLootChip('parts', formatRange(config.parts), `Шестерёнки: ${formatRange(config.parts)}`),
      createLootChip(
        'weapon',
        formatRange(config.weaponCards),
        `Карточки оружия: ${formatRange(config.weaponCards)}`,
      ),
    );

    const noteEl = el('div', { className: 'tt-shop-chest__note' });
    const meterLabelEl = el('span', { className: 'tt-shop-meter__label' });
    const meterBarClass =
      kind === 'heroic'
        ? 'tt-progress tt-progress--blue'
        : kind === 'epic'
          ? 'tt-progress tt-progress--gold'
          : 'tt-progress';
    const meterBar = el('div', { className: meterBarClass });
    const meterFillEl = el('div', { className: 'tt-progress__fill' });
    meterBar.append(meterFillEl);
    const meter = el('div', { className: 'tt-shop-meter' }, meterLabelEl, meterBar);

    const priceEl = el('div', { className: 'tt-shop-price' });
    if (kind === 'free') {
      priceEl.append(icon('gift', 17), el('span', { text: 'Бесплатно' }));
    } else {
      priceEl.append(icon('gem', 17), el('span', { text: formatNumber(config.gemCost) }));
    }

    const button = createButton3D({
      label: 'Открыть',
      scheme: kind === 'free' ? 'green' : kind === 'heroic' ? 'blue' : 'gold',
      size: 'md',
      icon: 'chest',
      onClick: () => handleOpenChest(kind),
    });

    const buy = el('div', { className: 'tt-shop-chest__buy' }, priceEl, button.element);

    const element = el(
      'article',
      {
        className: `tt-card tt-shop-chest tt-shop-chest--${kind}`,
        dataset: { chest: kind },
      },
      head,
      loot,
      noteEl,
      meter,
      buy,
    );

    return { kind, element, noteEl, meterLabelEl, meterFillEl, priceEl, button, dot };
  }

  function createShopCardView(card: ShopCard): ShopCardView {
    const kindConfig = SHOP_CARD_CONFIGS[card.kind];
    const kindLabel = kindConfig?.label ?? CARD_KIND_FALLBACK_LABELS[card.kind];
    const amountLabel = kindConfig?.amountLabel ?? CARD_AMOUNT_FALLBACK_LABELS[card.kind];
    const tankConfig = getTankConfig(card.tankId);
    const tankName = tankConfig?.name ?? card.tankId;

    let title = tankName;
    let metaText = `×${formatNumber(card.amount)} ${amountLabel}`;
    if (card.kind === 'weapon_cards') {
      const weapon = card.weaponId ? getMetaWeapon(card.weaponId) : undefined;
      title = weapon?.name ?? card.weaponId ?? 'Оружие';
      metaText = `${tankName} · ×${formatNumber(card.amount)}`;
    }

    const kindEl = el(
      'span',
      { className: 'tt-shop-card__kind' },
      icon(card.kind === 'tank_cards' ? 'tank' : 'weapon', 14),
      el('span', { text: kindLabel }),
    );

    const top = el('div', { className: 'tt-shop-card__top' }, kindEl);

    const ownedBadgeEl = el('span', { className: 'tt-shop-card__owned' });
    ownedBadgeEl.hidden = true;
    ownedBadgeEl.append(icon('check', 12), el('span', { text: 'Куплено' }));

    const visual = el('div', {
      className:
        card.kind === 'weapon_cards'
          ? 'tt-shop-card__visual tt-shop-card__visual--weapon'
          : 'tt-shop-card__visual',
    });
    if (card.kind === 'tank_cards') {
      visual.append(
        tankSvg(card.tankId, {
          width: SHOP_CARD_TANK_WIDTH_PX,
          className: 'tt-shop-card__tank',
        }),
      );
    } else {
      visual.append(icon('weapon', 64));
    }
    visual.append(ownedBadgeEl);

    const nameEl = el('h3', {
      className: 'tt-shop-card__name',
      text: title,
      attrs: { title },
    });

    const metaEl = el('span', {
      className: 'tt-shop-card__meta-text',
      text: metaText,
      attrs: { title: `${metaText} ${amountLabel}` },
    });
    const starsTextEl = el('span');
    const starsEl = el('span', { className: 'tt-shop-card__stars' }, icon('star', 13), starsTextEl);
    const metaRow = el('div', { className: 'tt-shop-card__meta' }, metaEl, starsEl);

    const priceEl = el('div', { className: 'tt-shop-card__price' });
    priceEl.append(icon('coin', 17), el('span', { text: formatNumber(card.price) }));

    const button = createButton3D({
      label: 'Купить',
      scheme: 'green',
      size: 'sm',
      onClick: () => handleBuyCard(card.id),
    });
    const footer = el('div', { className: 'tt-shop-card__footer' }, priceEl, button.element);

    const element = el(
      'article',
      {
        className: 'tt-card tt-shop-card',
        dataset: {
          cardId: card.id,
          cardKind: card.kind,
          tankId: card.tankId,
        },
      },
      top,
      visual,
      nameEl,
      metaRow,
      footer,
    );

    return { card, element, priceEl, button, ownedBadgeEl, starsEl, starsTextEl };
  }

  function createBoosterView(def: BoosterDef): BoosterView {
    const price = BOOSTER_PRICES[def.id] ?? def.price;
    const iconWrap = el('span', {
      className: 'tt-shop-booster__icon',
      attrs: { 'aria-hidden': 'true' },
      html: BOOSTER_VISUALS[def.id] ?? '',
    });
    const equippedBadgeEl = el('span', { className: 'tt-shop-booster__badge' });
    equippedBadgeEl.append(icon('check', 10), el('span', { text: 'Надет' }));
    equippedBadgeEl.hidden = true;

    const head = el(
      'div',
      { className: 'tt-shop-booster__head' },
      iconWrap,
      el(
        'div',
        { className: 'tt-shop-booster__heading' },
        el('h3', { className: 'tt-shop-booster__name', text: def.title }),
        equippedBadgeEl,
      ),
    );

    const descEl = el('p', { className: 'tt-shop-booster__desc', text: def.description });
    const countEl = el('span', { className: 'tt-shop-booster__count' });
    const priceEl = el(
      'div',
      { className: 'tt-shop-price tt-shop-booster__price' },
      icon('coin', 17),
      el('span', { text: formatNumber(price) }),
    );
    const meta = el('div', { className: 'tt-shop-booster__meta' }, countEl, priceEl);

    const buyButton = createButton3D({
      label: 'Купить',
      scheme: 'green',
      size: 'sm',
      onClick: () => handleBuyBooster(def),
    });
    const equipButton = createButton3D({
      label: 'Надеть',
      scheme: 'blue',
      size: 'sm',
      onClick: () => handleToggleBoosterEquip(def),
    });
    equipButton.element.hidden = true;

    const actions = el(
      'div',
      { className: 'tt-shop-booster__actions' },
      buyButton.element,
      equipButton.element,
    );

    const element = el(
      'article',
      {
        className: 'tt-card tt-shop-booster',
        dataset: { booster: def.id },
      },
      head,
      descEl,
      meta,
      actions,
    );

    return { def, price, element, countEl, priceEl, equippedBadgeEl, buyButton, equipButton };
  }

  // --- Обновление UI ---------------------------------------------------------

  function updateTopbar(progress: GameProgress): void {
    gemsPill.setValue(progress.gems);
    coinsPill.setValue(progress.coins);
    partsPill.setValue(progress.parts);
  }

  function updateChestCard(handle: ChestCardHandle, progress: GameProgress, now: number): void {
    const config = CHESTS[handle.kind];
    const ready = canOpenChest(handle.kind, progress, now);
    handle.button.setDisabled(!ready);

    if (handle.kind === 'free') {
      const battles = clampInt(progress.freeChestBattles, 0, FREE_CHEST_BATTLES);
      handle.meterLabelEl.textContent = `Бои: ${battles}/${FREE_CHEST_BATTLES}`;
      handle.meterFillEl.style.width = `${((battles / FREE_CHEST_BATTLES) * 100).toFixed(1)}%`;
      handle.dot?.setVisible(ready);
      handle.element.classList.toggle('is-ready', ready);
      handle.noteEl.classList.toggle('is-ready', ready);
      handle.noteEl.classList.remove('is-short');

      if (ready) {
        handle.noteEl.textContent = 'Готов к открытию!';
        handle.button.element.title = 'Бесплатный сундук готов — откройте его';
        handle.button.element.setAttribute('aria-label', 'Открыть бесплатный сундук');
        handle.element.title = 'Бесплатный сундук готов к открытию';
        return;
      }

      const lastAt = Number.isFinite(progress.lastFreeChestAt) ? progress.lastFreeChestAt : 0;
      const remainingMs = lastAt > 0 ? lastAt + FREE_CHEST_COOLDOWN_MS - now : 0;
      const timerText = formatDuration(remainingMs, true);
      handle.noteEl.textContent = `Доступен через ${timerText}`;
      const hint = `Сундук будет доступен через ${timerText} или после ${FREE_CHEST_BATTLES} боёв (сейчас ${battles}/${FREE_CHEST_BATTLES})`;
      handle.button.element.title = hint;
      handle.button.element.setAttribute('aria-label', `Открыть бесплатный сундук пока нельзя: ${hint}`);
      handle.element.title = hint;
      return;
    }

    const cost = config.gemCost;
    const gems = Number.isFinite(progress.gems) ? Math.max(0, Math.floor(progress.gems)) : 0;
    const capped = Math.min(gems, cost);
    const short = Math.max(0, cost - gems);
    handle.meterLabelEl.textContent = `Кристаллы: ${capped}/${cost}`;
    handle.meterFillEl.style.width = `${((capped / cost) * 100).toFixed(1)}%`;
    handle.priceEl.classList.toggle('is-short', !ready);
    handle.element.classList.toggle('is-unaffordable', !ready);
    handle.noteEl.classList.toggle('is-short', !ready);
    handle.noteEl.classList.toggle('is-ready', ready);

    if (ready) {
      handle.noteEl.textContent = 'Кристаллов хватает';
      const hint = `Открыть ${config.name.toLowerCase()} за ${formatNumber(cost)} ${crystalsWord(cost)}`;
      handle.button.element.title = hint;
      handle.button.element.setAttribute('aria-label', hint);
      handle.element.title = hint;
      return;
    }

    const lackText = `${formatNumber(short)} ${crystalsWord(short)}`;
    handle.noteEl.textContent = `Не хватает ${lackText}`;
    const hint = `Не хватает ${lackText}: нужно ${formatNumber(cost)} ${crystalsWord(cost)}, у вас ${formatNumber(gems)}`;
    handle.button.element.title = hint;
    handle.button.element.setAttribute('aria-label', `Открыть ${config.name.toLowerCase()} пока нельзя: ${hint}`);
    handle.element.title = hint;
  }

  function updateChests(progress: GameProgress, now: number): void {
    for (const handle of chestViews) {
      updateChestCard(handle, progress, now);
    }
    chestTabDot.setVisible(canOpenChest('free', progress, now));
  }

  function updateBoosters(progress: GameProgress): void {
    const coins = Number.isFinite(progress.coins) ? Math.max(0, Math.floor(progress.coins)) : 0;
    const inventory = progress.meta.boostersInventory;
    const equippedIds = progress.meta.equippedBoosters;
    const equippedCount = BOOSTER_DEFS.filter((def) => equippedIds.includes(def.id)).length;

    boostersSlotsEl.textContent = `Надето: ${equippedCount} / ${MAX_EQUIPPED_BOOSTERS}`;
    boostersSlotsEl.classList.toggle('is-full', equippedCount >= MAX_EQUIPPED_BOOSTERS);

    for (const view of boosterViews) {
      const { def, price } = view;
      const count = toBoosterCount(inventory[def.id]);
      const equipped = equippedIds.includes(def.id);
      const canAfford = coins >= price;
      const maxed = count >= MAX_BOOSTER_COUNT;
      const buyDisabled = maxed || !canAfford;
      const showEquip = count > 0 || equipped;

      view.element.classList.toggle('is-equipped', equipped);
      view.element.classList.toggle('is-unaffordable', !maxed && !canAfford);
      view.element.dataset.equipped = equipped ? 'true' : 'false';
      view.countEl.textContent = `В наличии: ${formatNumber(count)}`;
      view.countEl.classList.toggle('is-empty', count <= 0);
      view.priceEl.classList.toggle('is-short', !maxed && !canAfford);
      view.equippedBadgeEl.hidden = !equipped;

      view.buyButton.setDisabled(buyDisabled);
      if (maxed) {
        view.buyButton.element.title = BOOSTER_MAX_INVENTORY_HINT;
        view.buyButton.element.setAttribute(
          'aria-label',
          `Купить «${def.title}» нельзя: ${BOOSTER_MAX_INVENTORY_HINT.toLowerCase()}`,
        );
      } else if (!canAfford) {
        const short = Math.max(0, price - coins);
        const hint = `Не хватает ${formatNumber(short)} ${coinsWord(short)} (цена ${formatNumber(price)}, у вас ${formatNumber(coins)})`;
        view.buyButton.element.title = hint;
        view.buyButton.element.setAttribute('aria-label', `Купить «${def.title}» пока нельзя: ${hint}`);
      } else {
        const hint = `Купить «${def.title}» за ${formatNumber(price)} ${coinsWord(price)}`;
        view.buyButton.element.title = hint;
        view.buyButton.element.setAttribute('aria-label', hint);
      }

      view.equipButton.element.hidden = !showEquip;
      view.equipButton.setLabel(equipped ? 'Снять' : 'Надеть');
      if (equipped) {
        const hint = `Снять бустер «${def.title}» (в наличии ${formatNumber(count)})`;
        view.equipButton.element.title = hint;
        view.equipButton.element.setAttribute('aria-label', hint);
      } else if (equippedIds.length >= MAX_EQUIPPED_BOOSTERS) {
        view.equipButton.element.title = BOOSTER_SLOTS_FULL_TOAST;
        view.equipButton.element.setAttribute(
          'aria-label',
          `Надеть «${def.title}» нельзя: ${BOOSTER_SLOTS_FULL_TOAST}`,
        );
      } else {
        const hint = `Надеть бустер «${def.title}» на следующий бой`;
        view.equipButton.element.title = hint;
        view.equipButton.element.setAttribute('aria-label', hint);
      }
    }
  }

  function updateShowcase(progress: GameProgress, now: number): void {
    const shop = progress.shop;
    const remainingMs = shop.refreshAt - now;
    showcaseTimerEl.textContent =
      remainingMs > 0 ? `Обновление через ${formatDuration(remainingMs, false)}` : 'Обновление…';
    const battles = clampInt(shop.battlesSinceRefresh, 0, SHOP_REFRESH_BATTLES);
    showcaseLabelEl.textContent = `Бои до обновления: ${battles}/${SHOP_REFRESH_BATTLES}`;
    showcaseFill.style.width = `${((battles / SHOP_REFRESH_BATTLES) * 100).toFixed(1)}%`;
  }

  function updateShopCardView(view: ShopCardView, progress: GameProgress): void {
    const { card } = view;
    const purchased = card.purchased === true;
    const coins = Number.isFinite(progress.coins) ? Math.max(0, progress.coins) : 0;
    const canAfford = coins >= card.price;
    const disabled = purchased || !canAfford;

    view.element.classList.toggle('is-purchased', purchased);
    view.element.classList.toggle('is-unaffordable', !purchased && !canAfford);
    view.ownedBadgeEl.hidden = !purchased;
    view.priceEl.classList.toggle('is-short', !purchased && !canAfford);
    view.button.setDisabled(disabled);

    if (purchased) {
      view.button.setLabel('Куплено');
      view.button.element.title = 'Карточка уже куплена';
      view.button.element.setAttribute('aria-label', 'Карточка уже куплена');
    } else if (!canAfford) {
      const short = Math.max(0, card.price - coins);
      view.button.setLabel('Купить');
      const hint = `Не хватает ${formatNumber(short)} ${coinsWord(short)} (цена ${formatNumber(card.price)}, у вас ${formatNumber(coins)})`;
      view.button.element.title = hint;
      view.button.element.setAttribute('aria-label', `Купить карточку пока нельзя: ${hint}`);
    } else {
      view.button.setLabel('Купить');
      const hint = `Купить за ${formatNumber(card.price)} монет`;
      view.button.element.title = hint;
      view.button.element.setAttribute('aria-label', hint);
    }

    const tank = progress.tanks[card.tankId];
    if (!tank) {
      view.starsEl.hidden = true;
      return;
    }
    view.starsEl.hidden = false;
    const stars = clampInt(tank.stars, 1, MAX_TANK_STARS);
    const starInfo = getStarProgress(card.tankId, progress);
    if (starInfo.required === null) {
      view.starsTextEl.textContent = CARD_STARS_MAX_LABEL;
      view.starsEl.title = 'Максимальное число звёзд ★5';
    } else {
      const nextStar = Math.min(MAX_TANK_STARS, stars + 1);
      view.starsTextEl.textContent = `${starInfo.current}/${starInfo.required}`;
      view.starsEl.title = `Карточки танка: ${starInfo.current}/${starInfo.required} до звезды ★${nextStar}`;
    }
  }

  function rebuildCards(cards: readonly ShopCard[], progress: GameProgress): void {
    for (const view of cardViews) {
      view.button.destroy();
    }
    cardViews = [];
    clear(cardsGrid);

    if (cards.length === 0) {
      cardsGrid.append(el('div', { className: 'tt-shop-empty', text: 'Витрина обновляется…' }));
      return;
    }

    for (const card of cards) {
      const view = createShopCardView(card);
      updateShopCardView(view, progress);
      cardViews.push(view);
      cardsGrid.append(view.element);
    }
  }

  function updateCardsView(progress: GameProgress): void {
    const cards = progress.shop?.cards ?? [];
    if (cards !== renderedCards) {
      renderedCards = cards;
      rebuildCards(cards, progress);
    }
    for (const view of cardViews) {
      updateShopCardView(view, progress);
    }
  }

  function applyProgress(progress: GameProgress, now: number): void {
    updateTopbar(progress);
    updateChests(progress, now);
    updateBoosters(progress);
    updateShowcase(progress, now);
    updateCardsView(progress);
  }

  // --- Действия --------------------------------------------------------------

  function handleOpenChest(kind: ShopChestKind): void {
    if (destroyed) {
      return;
    }
    const state = ctx.store.getState();
    if (state.status !== 'ready') {
      return;
    }
    const now = Date.now();
    if (!canOpenChest(kind, state.progress, now)) {
      // Состояние могло устареть между тиками — синхронизируем кнопки/подсказки.
      updateChests(state.progress, now);
      return;
    }
    ctx.showChestFlow(kind);
  }

  function handleBuyCard(cardId: string): void {
    if (destroyed) {
      return;
    }
    if (!ctx.store.buyShopCard(cardId)) {
      // Покупка отклонена (не хватает монет/уже куплено) — обновляем подсказки по актуальному state.
      const progress = ctx.store.getState().progress;
      updateTopbar(progress);
      updateCardsView(progress);
    }
  }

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

  function handleToggleBoosterEquip(def: BoosterDef): void {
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
      ctx.toast(equipped ? `Не удалось снять: ${def.title}` : `Не удалось надеть: ${def.title}`);
      return;
    }
    ctx.toast(equipped ? `Снят: ${def.title}` : `Надет: ${def.title}`);
  }

  function setActiveTab(tab: ShopTab): void {
    if (destroyed) {
      return;
    }
    activeTab = tab;
    const chestsActive = tab === 'chests';
    const cardsActive = tab === 'cards';
    const boostersActive = tab === 'boosters';
    root.dataset.tab = tab;

    chestsTabButton.classList.toggle('is-active', chestsActive);
    chestsTabButton.setAttribute('aria-selected', String(chestsActive));
    cardsTabButton.classList.toggle('is-active', cardsActive);
    cardsTabButton.setAttribute('aria-selected', String(cardsActive));
    boostersTabButton.classList.toggle('is-active', boostersActive);
    boostersTabButton.setAttribute('aria-selected', String(boostersActive));
    chestsPanel.hidden = !chestsActive;
    cardsPanel.hidden = !cardsActive;
    boostersPanel.hidden = !boostersActive;

    if (cardsActive) {
      if (ctx.store.getState().status === 'ready') {
        ctx.store.refreshShop();
      }
      const progress = ctx.store.getState().progress;
      const now = Date.now();
      updateShowcase(progress, now);
      updateCardsView(progress);
    }
    if (boostersActive) {
      updateBoosters(ctx.store.getState().progress);
    }
  }

  // --- Жизненный цикл --------------------------------------------------------

  applyProgress(lastProgress, Date.now());

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    applyProgress(state.progress, Date.now());
  });

  // Тикер: таймеры бесплатного сундука/витрины и автообновление витрины по времени.
  const tickTimer = window.setInterval(() => {
    if (destroyed) {
      return;
    }
    const state = ctx.store.getState();
    if (state.status === 'ready') {
      // store сам проверит время/бои/количество карточек; без изменений — no-op.
      ctx.store.refreshShop();
    }
    const now = Date.now();
    const progress = ctx.store.getState().progress;
    updateChests(progress, now);
    updateShowcase(progress, now);
  }, TICK_INTERVAL_MS);

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      window.clearInterval(tickTimer);

      backButton.destroy();
      for (const view of chestViews) {
        view.button.destroy();
        view.dot?.destroy();
      }
      chestViews = [];
      for (const view of cardViews) {
        view.button.destroy();
      }
      cardViews = [];
      for (const view of boosterViews) {
        view.buyButton.destroy();
        view.equipButton.destroy();
      }
      boosterViews = [];

      gemsPill.destroy();
      coinsPill.destroy();
      partsPill.destroy();
      chestTabDot.destroy();
      root.remove();
      renderedCards = null;
    },
  };
};
