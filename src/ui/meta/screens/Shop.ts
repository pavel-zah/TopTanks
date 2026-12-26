// Экран «Магазин» (S9/S8): верхняя панель валют, вкладки «Сундуки» (4 тира + рекламный
// Базовый сундук и очередь pending), «Карточки» (витрина из 3 карточек за монеты) и «Бустеры»
// (расходники на бой за монеты с экипировкой до 3 слотов). Чистый DOM/CSS/SVG поверх
// HTML-меню; подписка на MetaStore и таймеры очищаются в destroy().

import {
  clear,
  createButton3D,
  createCurrencyPill,
  createModal,
  createNotificationDot,
  el,
  formatNumber,
  icon,
  tankSvg,
} from '../index';
import type { Button3DHandle, IconName, ModalHandle, NotificationDotHandle } from '../index';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import {
  AD_CHEST_DAILY_LIMIT,
  AD_CHEST_TIER,
  BOOSTER_DEFS,
  BOOSTER_PRICES,
  CHEST_TIER_CONFIGS,
  CHEST_TIERS,
  MAX_BOOSTER_COUNT,
  MAX_EQUIPPED_BOOSTERS,
  SHOP_CARD_CONFIGS,
  SHOP_REFRESH_BATTLES,
  getMetaWeapon,
  getTankConfig,
} from '../../../meta/config/index.ts';
import type { BoosterDef } from '../../../meta/config/index.ts';
import {
  canBuyChest,
  canClaimAdChest,
  getAdChestsRemainingToday,
} from '../../../meta/chestService.ts';
import { showRewardedAd } from '../../../platform/vkPlatform.ts';
import { getStarProgress } from '../../../meta/logic/progression.ts';
import type {
  BoosterId,
  ChestTier,
  GameProgress,
  ShopCard,
  UnitRarity,
} from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';

const getScreenTitle = (): string => tr('МАГАЗИН', 'SHOP');
const getTabChestsLabel = (): string => tr('СУНДУКИ', 'CHESTS');
const getTabCardsLabel = (): string => tr('КАРТОЧКИ', 'CARDS');
const getTabBoostersLabel = (): string => tr('БУСТЕРЫ', 'BOOSTERS');
const TAB_CHESTS_ID = 'tt-shop-tab-chests';
const TAB_CARDS_ID = 'tt-shop-tab-cards';
const TAB_BOOSTERS_ID = 'tt-shop-tab-boosters';
const PANEL_CHESTS_ID = 'tt-shop-panel-chests';
const PANEL_CARDS_ID = 'tt-shop-panel-cards';
const PANEL_BOOSTERS_ID = 'tt-shop-panel-boosters';
const STYLE_ID = 'tt-s9-shop';
const getBoosterSlotsFullToast = (): string =>
  tr(
    `Слоты бустеров заняты (${MAX_EQUIPPED_BOOSTERS}/${MAX_EQUIPPED_BOOSTERS})`,
    `Booster slots are full (${MAX_EQUIPPED_BOOSTERS}/${MAX_EQUIPPED_BOOSTERS})`,
  );
const getBoosterMaxInventoryHint = (): string =>
  tr('Достигнут максимум бустеров в инвентаре', 'Booster inventory limit reached');
const TICK_INTERVAL_MS = 1000;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 60 * SECONDS_PER_MINUTE;
const MAX_TANK_STARS = 5;
const SHOP_CARD_TANK_WIDTH_PX = 112;
const getCardStarsMaxLabel = (): string => tr('Макс.', 'Max');
const getCardKindFallbackLabel = (kind: ShopCard['kind']): string =>
  kind === 'tank_cards'
    ? tr('Карточки танка', 'Tank cards')
    : tr('Карточки оружия', 'Weapon cards');
const getCardAmountFallbackLabel = (kind: ShopCard['kind']): string =>
  kind === 'tank_cards'
    ? tr('карточек танка', 'tank cards')
    : tr('карточек оружия', 'weapon cards');

type ShopTab = 'chests' | 'cards' | 'boosters';
type ChestActionKind = 'coins' | 'gems' | 'ad';

// Иконки сундуков по тиру (общий набор icons.ts).
const SHOP_CHEST_ICONS: Readonly<Record<ChestTier, IconName>> = {
  basic: 'chest',
  rare: 'chest-heroic',
  epic: 'chest-epic',
  legendary: 'chest-legendary',
};

const CHEST_DROP_ICON: IconName = 'tank';

function getCardDropLabel(rarities: readonly UnitRarity[]): string {
  const ruWords: Readonly<Record<UnitRarity, string>> = {
    common: 'обычные',
    rare: 'редкие',
    epic: 'эпические',
    legendary: 'легендарные',
  };
  const enWords: Readonly<Record<UnitRarity, string>> = {
    common: 'common',
    rare: 'rare',
    epic: 'epic',
    legendary: 'legendary',
  };
  const ruNames = rarities.map((rarity) => ruWords[rarity]);
  const enNames = rarities.map((rarity) => enWords[rarity]);
  const ruJoin = ruNames.join(' и ');
  const enJoin = enNames.join(' and ');
  const ruCapital = ruJoin.charAt(0).toUpperCase() + ruJoin.slice(1);
  const enCapital = enJoin.charAt(0).toUpperCase() + enJoin.slice(1);
  return tr(`${ruCapital} карточки`, `${enCapital} cards`);
}

// Геометрические иконки бустеров из общего набора icons.ts.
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
  priceEl: HTMLElement;
  equippedBadgeEl: HTMLElement;
  buyButton: Button3DHandle;
  equipButton: Button3DHandle;
}

const SHOP_CSS = `
.tt-shop-screen { color: #ffffff; text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45); }
.tt-shop-screen .tt-card { border-radius: 12px; }
.tt-shop-screen .tt-panel { border-radius: 12px; }
.tt-shop-screen .tt-panel--tight { border-radius: 12px; }
.tt-shop-screen .tt-btn { color: #ffffff; text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45); }
.tt-shop-screen .tt-btn--sm { border-radius: 12px; }
.tt-shop-screen .tt-btn--md,
.tt-shop-screen .tt-btn--lg { border-radius: 12px; }
.tt-shop-screen .tt-btn--neutral {
  border: none;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
}
.tt-shop-screen .tt-btn--neutral:hover:not(:disabled) { filter: brightness(1.12); }
.tt-shop-screen .tt-btn--neutral:active:not(:disabled) {
  transform: translateY(2px);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
}
.tt-shop-screen .tt-progress { border-radius: 6px; }
.tt-shop-screen .tt-progress__fill { border-radius: 6px; }
.tt-shop-screen .tt-shop-topbar .tt-currency-pill {
  border: none;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
  color: #ffffff;
  font-size: 18px;
}
.tt-shop-screen .tt-shop-topbar .tt-currency-pill__value {
  color: #ffffff;
  font-size: 18px;
  font-weight: 900;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-shop-screen .tt-shop-topbar__left { flex: 0 1 auto; }
.tt-shop-screen .tt-shop-topbar__right { margin-left: auto; flex-wrap: nowrap; }
.tt-shop-screen .tt-shop-title {
  margin: 0;
  color: #ffffff;
  font-size: clamp(22px, 3vw, 32px);
  font-weight: 900;
  letter-spacing: 0.05em;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}

.tt-shop-screen .tt-shop-tabs {
  display: flex;
  align-items: center;
  align-self: flex-start;
  gap: 8px;
  flex: 0 0 auto;
  max-width: 100%;
  padding: 4px;
  border: 0;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.24);
}
.tt-shop-screen .tt-shop-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 8px 18px;
  border: 2px solid transparent;
  border-radius: 12px;
  background: transparent;
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: 20px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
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
.tt-shop-screen .tt-shop-tab svg { display: block; width: 22px; height: 22px; flex: 0 0 auto; }
.tt-shop-screen .tt-shop-tab:hover:not(.is-active) { color: #ffffff; background: rgba(255, 255, 255, 0.1); }
.tt-shop-screen .tt-shop-tab.is-active {
  border-color: rgba(56, 189, 248, 0.85);
  background: rgba(15, 23, 42, 0.95);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 2px 8px rgba(0, 0, 0, 0.3),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}
.tt-shop-screen .tt-shop-tab.is-active:active {
  transform: translateY(2px);
  box-shadow:
    0 1px 4px rgba(0, 0, 0, 0.3),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.tt-shop-screen .tt-shop-tab:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; }
.tt-shop-screen .tt-shop-tab .tt-dot { top: -4px; right: -4px; }

.tt-shop-screen .tt-shop-body {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.tt-shop-screen .tt-shop-panel {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--tt-gap-sm);
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  padding-right: 2px;
  padding-bottom: max(12px, env(safe-area-inset-bottom, 0px));
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.5) transparent;
}
.tt-shop-screen .tt-shop-panel[hidden] { display: none; }
.tt-shop-screen .tt-shop-panel::-webkit-scrollbar { width: 8px; }
.tt-shop-screen .tt-shop-panel::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.45);
  border-radius: 6px;
}
.tt-shop-screen .tt-shop-panel--chests { gap: 0; overflow-y: auto; }

/* --- Вкладка «Сундуки» ---------------------------------------------------- */

.tt-shop-screen .tt-shop-chests {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: none;
  align-items: stretch;
  gap: var(--tt-gap-md);
  flex: 0 0 auto;
  width: 100%;
  max-width: 1280px;
  min-width: 0;
  min-height: 0;
  margin: auto;
}
.tt-shop-screen .tt-card.tt-shop-chest {
  --tt-shop-chest-accent: #38bdf8;
  --tt-shop-chest-glow: rgba(56, 189, 248, 0.55);
  --tt-shop-chest-glow-soft: rgba(56, 189, 248, 0.16);
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
  height: auto;
  min-width: 0;
  min-height: 0;
  padding: 16px 18px 18px;
  overflow: hidden;
  border: 2px solid rgba(148, 163, 184, 0.16);
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  box-shadow:
    0 10px 22px rgba(2, 6, 23, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}
.tt-shop-screen .tt-card.tt-shop-chest--basic {
  --tt-shop-chest-accent: #38bdf8;
  --tt-shop-chest-glow: rgba(56, 189, 248, 0.55);
  --tt-shop-chest-glow-soft: rgba(56, 189, 248, 0.16);
  border-color: rgba(56, 189, 248, 0.5);
}
.tt-shop-screen .tt-card.tt-shop-chest--rare {
  --tt-shop-chest-accent: #a3e635;
  --tt-shop-chest-glow: rgba(163, 230, 53, 0.55);
  --tt-shop-chest-glow-soft: rgba(163, 230, 53, 0.16);
  border-color: rgba(163, 230, 53, 0.55);
}
.tt-shop-screen .tt-card.tt-shop-chest--epic {
  --tt-shop-chest-accent: #c084fc;
  --tt-shop-chest-glow: rgba(192, 132, 252, 0.6);
  --tt-shop-chest-glow-soft: rgba(192, 132, 252, 0.18);
  border-color: rgba(192, 132, 252, 0.55);
}
.tt-shop-screen .tt-card.tt-shop-chest--legendary {
  --tt-shop-chest-accent: #fbbf24;
  --tt-shop-chest-glow: rgba(251, 191, 36, 0.62);
  --tt-shop-chest-glow-soft: rgba(251, 191, 36, 0.2);
  border-color: rgba(251, 191, 36, 0.6);
}
.tt-shop-screen .tt-shop-chest__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-shop-screen .tt-shop-chest__name {
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 44px;
  margin: 0;
  color: #ffffff;
  font-size: 24px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  overflow-wrap: anywhere;
}
.tt-shop-screen .tt-shop-chest__info-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 2px solid rgba(148, 163, 184, 0.35);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.88);
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: 20px;
  font-weight: 900;
  line-height: 1;
  cursor: pointer;
  box-shadow:
    0 2px 6px rgba(0, 0, 0, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
  transition:
    background 0.12s ease,
    border-color 0.12s ease,
    transform 0.08s ease,
    filter 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-shop-screen .tt-shop-chest__info-btn:hover {
  background: rgba(30, 41, 59, 0.98);
  border-color: rgba(148, 163, 184, 0.6);
  filter: brightness(1.08);
}
.tt-shop-screen .tt-shop-chest__info-btn:active { transform: translateY(2px); }
.tt-shop-screen .tt-shop-chest__info-btn:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; }
.tt-shop-screen .tt-shop-chest__info-symbol {
  display: block;
  font-size: 20px;
  font-weight: 900;
  line-height: 1;
  font-style: normal;
}
.tt-shop-screen .tt-shop-chest__stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
}
.tt-shop-screen .tt-shop-chest__glow {
  position: absolute;
  width: clamp(150px, 34vh, 250px);
  height: clamp(150px, 34vh, 250px);
  border-radius: 50%;
  background: radial-gradient(
    circle,
    var(--tt-shop-chest-glow) 0%,
    var(--tt-shop-chest-glow-soft) 42%,
    transparent 72%
  );
  filter: blur(8px);
  pointer-events: none;
  opacity: 0.9;
}
.tt-shop-screen .tt-shop-chest__art {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(96px, 24vh, 176px);
  height: clamp(96px, 24vh, 176px);
}
.tt-shop-screen .tt-shop-chest__art > svg {
  display: block;
  width: clamp(96px, 24vh, 176px);
  height: clamp(96px, 24vh, 176px);
  overflow: visible;
  filter: drop-shadow(0 10px 16px rgba(2, 6, 23, 0.55));
}
.tt-shop-screen .tt-shop-chest.is-unaffordable .tt-shop-chest__art {
  opacity: 0.58;
  filter: grayscale(0.5) brightness(0.82);
}
.tt-shop-screen .tt-shop-chest__actions {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  min-width: 0;
  margin-top: auto;
}
.tt-shop-screen .tt-shop-chest__button.tt-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 100%;
  height: 60px;
  min-height: 60px;
  margin: 0;
  padding: 10px 14px;
  gap: 10px;
  border-radius: 12px;
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: 22px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}
.tt-shop-screen .tt-shop-chest__button.tt-btn .tt-btn__icon svg { width: 28px; height: 28px; }
.tt-shop-screen .tt-shop-chest__button.tt-btn .tt-btn__label { font-size: 22px; font-weight: 900; }
.tt-shop-screen .tt-shop-chest__button.tt-btn:focus-visible { outline: 3px solid #ffffff; outline-offset: 3px; }
.tt-shop-screen .tt-shop-chest__button-badge {
  position: absolute;
  top: 6px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 42px;
  padding: 3px 8px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.86);
  color: #ffffff;
  font-size: 16px;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
  text-shadow: none;
  box-shadow:
    0 1px 0 rgba(0, 0, 0, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
  pointer-events: none;
}
.tt-shop-screen .tt-shop-chest__button-badge[hidden] { display: none; }
.tt-shop-screen .tt-shop-pending {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex: 0 0 auto;
  align-self: center;
  width: min(100%, 560px);
  min-height: 62px;
  margin: 0 auto var(--tt-gap-sm);
  padding: 10px 20px;
  border: 2px solid rgba(253, 224, 71, 0.85);
  border-radius: 12px;
  background: linear-gradient(180deg, #a3e635 0%, #65a30d 55%, #4d7c0f 100%);
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: clamp(19px, 2.2vw, 25px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.03em;
  text-align: center;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  cursor: pointer;
  box-shadow:
    0 5px 0 #365314,
    0 0 0 4px rgba(253, 224, 71, 0.25),
    0 10px 22px rgba(2, 6, 23, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.42);
  animation: tt-shop-pending-pulse 1.6s ease-in-out infinite;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-shop-screen .tt-shop-pending[hidden] { display: none; }
.tt-shop-screen .tt-shop-pending svg {
  display: block;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  filter: drop-shadow(0 2px 0 rgba(0, 0, 0, 0.35));
}
.tt-shop-screen .tt-shop-pending:hover { filter: brightness(1.08); }
.tt-shop-screen .tt-shop-pending:active {
  transform: translateY(3px);
  box-shadow:
    0 2px 0 #365314,
    0 0 0 3px rgba(253, 224, 71, 0.2),
    0 6px 14px rgba(2, 6, 23, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.34);
}
.tt-shop-screen .tt-shop-pending:focus-visible { outline: 3px solid #ffffff; outline-offset: 3px; }
@keyframes tt-shop-pending-pulse {
  0%, 100% {
    box-shadow:
      0 5px 0 #365314,
      0 0 0 4px rgba(253, 224, 71, 0.25),
      0 10px 22px rgba(2, 6, 23, 0.45),
      inset 0 2px 0 rgba(255, 255, 255, 0.42);
  }
  50% {
    box-shadow:
      0 5px 0 #365314,
      0 0 0 9px rgba(253, 224, 71, 0),
      0 12px 26px rgba(2, 6, 23, 0.52),
      0 0 26px rgba(253, 224, 71, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.5);
  }
}

/* --- Вкладка «Карточки» --------------------------------------------------- */

.tt-shop-screen .tt-shop-showcase {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 0 0 auto;
  width: 100%;
  max-width: 1280px;
  min-width: 0;
  margin: 0 auto;
}
.tt-shop-screen .tt-shop-showcase__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
  min-width: 0;
}
.tt-shop-screen .tt-shop-showcase__title {
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-shop-screen .tt-shop-showcase__timer {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #ffffff;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-shop-screen .tt-shop-showcase__progress { display: flex; align-items: center; gap: 10px; min-width: 0; }
.tt-shop-screen .tt-shop-showcase__label {
  flex: 0 0 auto;
  color: #ffffff;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-shop-screen .tt-shop-showcase__progress .tt-progress { flex: 1 1 auto; height: 12px; }
.tt-shop-screen .tt-shop-cards {
  flex: 0 0 auto;
  width: 100%;
  max-width: 1280px;
  margin: auto;
  gap: var(--tt-gap-md);
}
.tt-shop-screen .tt-shop-empty {
  grid-column: 1 / -1;
  padding: 24px 12px;
  border: 0;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  color: #ffffff;
  font-size: 18px;
  font-weight: 800;
  text-align: center;
}
.tt-shop-screen .tt-card.tt-shop-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  min-height: 360px;
  padding: 12px;
  background: rgba(30, 41, 59, 0.92);
}
.tt-shop-screen .tt-shop-card.is-purchased { opacity: 0.82; }
.tt-shop-screen .tt-shop-card.is-unaffordable .tt-shop-card__visual { filter: saturate(0.75); }
.tt-shop-screen .tt-shop-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.tt-shop-screen .tt-shop-card__kind {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tt-shop-screen .tt-shop-card__kind svg { display: block; width: 20px; height: 20px; flex: 0 0 auto; }
.tt-shop-screen .tt-shop-card__kind span { overflow: hidden; text-overflow: ellipsis; }
.tt-shop-screen .tt-shop-card__owned {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 0;
  border-radius: 8px;
  background: rgba(63, 98, 18, 0.75);
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}
.tt-shop-screen .tt-shop-card__owned[hidden] { display: none; }
.tt-shop-screen .tt-shop-card__owned svg { display: block; width: 16px; height: 16px; }
.tt-shop-screen .tt-shop-card__visual {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 auto;
  height: auto;
  min-height: 104px;
  overflow: hidden;
  border: 0;
  border-radius: 12px;
  background: radial-gradient(circle at 50% 45%, rgba(56, 189, 248, 0.18), rgba(15, 23, 42, 0.72) 78%);
}
.tt-shop-screen .tt-shop-card__visual--weapon svg { display: block; width: 72px; height: 72px; }
.tt-shop-screen .tt-shop-card__tank { width: 112px; height: auto; }
.tt-shop-screen .tt-shop-card__name {
  margin: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-shop-screen .tt-shop-card__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.tt-shop-screen .tt-shop-card__meta-text {
  min-width: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tt-shop-screen .tt-shop-card__stars {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-shop-screen .tt-shop-card__stars[hidden] { display: none; }
.tt-shop-screen .tt-shop-card__stars svg { display: block; width: 18px; height: 18px; }
.tt-shop-screen .tt-shop-card__footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
  min-width: 0;
}
.tt-shop-screen .tt-shop-card__price {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  min-height: 46px;
  padding: 6px 10px 6px 8px;
  border: 0;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.78);
  color: #ffffff;
  font-size: 28px;
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-shop-screen .tt-shop-card__price svg { display: block; width: 24px; height: 24px; }
.tt-shop-screen .tt-shop-card__price.is-short { background: rgba(127, 29, 29, 0.7); color: #ffffff; }
.tt-shop-screen .tt-shop-card__footer .tt-btn {
  flex: 1 1 120px;
  min-width: 0;
  min-height: 58px;
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 0.03em;
}

/* --- Вкладка «Бустеры» ---------------------------------------------------- */

.tt-shop-screen .tt-shop-boosters {
  display: flex;
  flex-direction: column;
  gap: var(--tt-gap-sm);
  flex: 1 1 auto;
  width: 100%;
  max-width: 1280px;
  min-width: 0;
  min-height: 0;
  margin: 0 auto;
}
.tt-shop-screen .tt-shop-boosters__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  min-width: 0;
}
.tt-shop-screen .tt-shop-boosters__hint {
  margin: 0;
  min-width: 0;
  color: #ffffff;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}
.tt-shop-screen .tt-shop-boosters__slots {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  padding: 6px 12px;
  border: 0;
  border-radius: 10px;
  background: rgba(30, 41, 59, 0.92);
  color: #ffffff;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-shop-screen .tt-shop-boosters__slots.is-full {
  background: rgba(63, 98, 18, 0.75);
  color: #ffffff;
}
.tt-shop-screen .tt-shop-boosters__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(216px, 100%), 1fr));
  align-content: start;
  gap: var(--tt-gap-md);
  min-width: 0;
  margin-block: auto;
}
.tt-shop-screen .tt-card.tt-shop-booster {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 12px;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
}
.tt-shop-screen .tt-card.tt-shop-booster.is-equipped {
  box-shadow:
    0 0 0 3px rgba(163, 230, 53, 0.45),
    0 8px 18px rgba(2, 6, 23, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.tt-shop-screen .tt-card.tt-shop-booster.is-unaffordable .tt-shop-booster__icon { opacity: 0.78; }
.tt-shop-screen .tt-shop-booster__head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}
.tt-shop-screen .tt-shop-booster__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.78);
  color: #ffffff;
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.14),
    0 3px 8px rgba(2, 6, 23, 0.32);
}
.tt-shop-screen .tt-shop-booster__icon svg { display: block; width: 26px; height: 26px; }
.tt-shop-screen .tt-shop-booster__heading {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-shop-screen .tt-shop-booster__name {
  margin: 0;
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.02em;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-shop-screen .tt-shop-booster__badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border: 0;
  border-radius: 8px;
  background: rgba(63, 98, 18, 0.75);
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  white-space: nowrap;
}
.tt-shop-screen .tt-shop-booster__badge[hidden] { display: none; }
.tt-shop-screen .tt-shop-booster__badge svg { display: block; width: 16px; height: 16px; }
.tt-shop-screen .tt-shop-booster__desc {
  margin: 0;
  flex: 1 1 auto;
  color: #ffffff;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.35;
}
.tt-shop-screen .tt-shop-booster__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 10px;
  min-width: 0;
}
.tt-shop-screen .tt-shop-booster__count {
  min-width: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.tt-shop-screen .tt-shop-booster__count.is-empty { color: #ffffff; font-weight: 700; }
.tt-shop-screen .tt-shop-price {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  min-height: 46px;
  padding: 6px 10px 6px 8px;
  border: 0;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.78);
  color: #ffffff;
  font-size: 28px;
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-shop-screen .tt-shop-price svg { display: block; width: 24px; height: 24px; }
.tt-shop-screen .tt-shop-price.is-short { background: rgba(127, 29, 29, 0.7); color: #ffffff; }
.tt-shop-screen .tt-shop-booster__price { min-height: 46px; }
.tt-shop-screen .tt-shop-booster__actions {
  display: flex;
  align-items: stretch;
  gap: 8px;
  min-width: 0;
  margin-top: auto;
}
.tt-shop-screen .tt-shop-booster__actions .tt-btn {
  flex: 1 1 0;
  width: 100%;
  min-width: 0;
  min-height: 58px;
  padding: 10px 8px;
  gap: 6px;
  border-radius: 12px;
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 0.02em;
}
.tt-shop-screen .tt-shop-booster__actions .tt-btn[hidden] { display: none; }

/* --- Модалка состава сундука ---------------------------------------------- */

.tt-modal.tt-shop-chest-modal {
  width: min(520px, 100%);
  border-radius: 12px;
  background: linear-gradient(180deg, #1e293b 0%, #172033 52%, #0f172a 100%);
}
.tt-shop-chest-modal .tt-modal__title {
  font-size: clamp(22px, 3vw, 28px);
  font-weight: 900;
  line-height: 1.12;
}
.tt-shop-chest-modal .tt-shop-chest-info {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.tt-shop-chest-modal .tt-shop-chest-info__row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 10px 12px;
  border: 0;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.82);
}
.tt-shop-chest-modal .tt-shop-chest-info__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: rgba(30, 41, 59, 0.92);
}
.tt-shop-chest-modal .tt-shop-chest-info__icon svg {
  display: block;
  width: 28px;
  height: 28px;
}
.tt-shop-chest-modal .tt-shop-chest-info__label {
  flex: 1 1 auto;
  min-width: 0;
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
}
.tt-shop-chest-modal .tt-shop-chest-info__value {
  flex: 0 0 auto;
  color: #ffffff;
  font-size: 28px;
  font-weight: 900;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

@media (max-width: 559px) {
  .tt-shop-screen .tt-shop-chests {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: none;
    grid-auto-rows: minmax(0, auto);
    gap: 8px;
    flex: 0 0 auto;
  }
  .tt-shop-screen .tt-shop-panel--chests { overflow-y: auto; }
  .tt-shop-screen .tt-card.tt-shop-chest {
    gap: 6px;
    min-height: 0;
    height: auto;
    padding: 8px 8px 10px;
  }
  .tt-shop-screen .tt-shop-chest__name { min-height: 0; font-size: 16px; }
  .tt-shop-screen .tt-shop-chest__info-btn { width: 40px; height: 40px; font-size: 17px; }
  .tt-shop-screen .tt-shop-chest__stage { min-height: 0; padding: 4px 0; }
  .tt-shop-screen .tt-shop-chest__art,
  .tt-shop-screen .tt-shop-chest__art > svg {
    width: clamp(72px, 20vw, 104px);
    height: clamp(72px, 20vw, 104px);
  }
  .tt-shop-screen .tt-shop-chest__glow { width: 120px; height: 120px; }
  .tt-shop-screen .tt-shop-chest__actions { gap: 5px; }
  .tt-shop-screen .tt-shop-chest__button.tt-btn {
    height: 48px;
    min-height: 48px;
    padding: 6px 8px;
    gap: 5px;
    border-radius: 10px;
    font-size: 17px;
  }
  .tt-shop-screen .tt-shop-chest__button.tt-btn .tt-btn__icon svg { width: 20px; height: 20px; }
  .tt-shop-screen .tt-shop-chest__button.tt-btn .tt-btn__label { font-size: 17px; }
  .tt-shop-screen .tt-shop-chest__button-badge {
    top: 2px;
    right: 5px;
    min-width: 32px;
    padding: 1px 4px;
    font-size: 12px;
  }
  .tt-shop-screen .tt-shop-pending {
    min-height: 50px;
    padding: 8px 12px;
    margin-bottom: 8px;
    font-size: 18px;
  }
  .tt-shop-screen .tt-shop-pending svg { width: 26px; height: 26px; }
}

@media (max-width: 520px) {
  .tt-shop-screen .tt-shop-topbar { flex-wrap: wrap; row-gap: 6px; }
  .tt-shop-screen .tt-shop-topbar__right { margin-left: 0; width: 100%; flex-wrap: wrap; }
  .tt-shop-screen .tt-shop-tabs { align-self: stretch; }
  .tt-shop-screen .tt-shop-tab {
    flex: 1 1 0;
    gap: 6px;
    padding-left: 8px;
    padding-right: 8px;
    font-size: 16px;
  }
  .tt-shop-screen .tt-shop-tab svg { width: 18px; height: 18px; }
}

@media (min-width: 1150px) {
  .tt-shop-screen .tt-card.tt-shop-booster { min-height: 320px; }
  .tt-shop-screen .tt-shop-boosters__grid { gap: 10px; }
  .tt-shop-screen .tt-shop-booster__head { gap: 8px; }
  .tt-shop-screen .tt-shop-booster__price { font-size: 24px; padding: 5px 8px 5px 6px; gap: 4px; }
  .tt-shop-screen .tt-shop-booster__price svg { width: 20px; height: 20px; }
}

@media (max-height: 460px) {
  .tt-shop-screen .tt-shop-title { font-size: 20px; }
  .tt-shop-screen .tt-shop-topbar .tt-currency-pill { font-size: 16px; min-height: 34px; padding: 3px 10px 3px 6px; }
  .tt-shop-screen .tt-shop-topbar .tt-currency-pill__value { font-size: 16px; }
  .tt-shop-screen .tt-shop-tabs { gap: 4px; padding: 3px; }
  .tt-shop-screen .tt-shop-tab { min-height: 40px; padding: 6px 14px; font-size: 20px; }
  .tt-shop-screen .tt-shop-tab svg { width: 20px; height: 20px; }
  .tt-shop-screen .tt-shop-panel--chests { overflow-y: auto; }
  .tt-shop-screen .tt-shop-chests {
    flex: 0 0 auto;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-template-rows: none;
    gap: 8px;
  }
  .tt-shop-screen .tt-shop-pending {
    min-height: 40px;
    padding: 4px 12px;
    margin-bottom: 6px;
    font-size: 17px;
  }
  .tt-shop-screen .tt-shop-pending svg { width: 22px; height: 22px; }
  .tt-shop-screen .tt-card.tt-shop-chest { gap: 4px; padding: 8px 10px 10px; border-radius: 10px; }
  .tt-shop-screen .tt-shop-chest__actions { gap: 4px; }
  .tt-shop-screen .tt-shop-chest__name { min-height: 28px; font-size: 18px; }
  .tt-shop-screen .tt-shop-chest__info-btn { width: 40px; height: 40px; border-radius: 8px; font-size: 16px; }
  .tt-shop-screen .tt-shop-chest__art,
  .tt-shop-screen .tt-shop-chest__art > svg { width: clamp(84px, 27vh, 112px); height: clamp(84px, 27vh, 112px); }
  .tt-shop-screen .tt-shop-chest__glow { width: clamp(150px, 42vh, 200px); height: clamp(150px, 42vh, 200px); }
  .tt-shop-screen .tt-shop-chest__button.tt-btn {
    height: 44px;
    min-height: 44px;
    padding: 4px 8px;
    gap: 5px;
    border-radius: 10px;
    font-size: 17px;
  }
  .tt-shop-screen .tt-shop-chest__button.tt-btn .tt-btn__icon svg { width: 20px; height: 20px; }
  .tt-shop-screen .tt-shop-chest__button.tt-btn .tt-btn__label { font-size: 18px; }
  .tt-shop-screen .tt-shop-chest__button-badge { top: 3px; right: 6px; min-width: 34px; padding: 2px 5px; font-size: 13px; }
  .tt-shop-screen .tt-shop-showcase { gap: 4px; }
  .tt-shop-screen .tt-shop-showcase__progress .tt-progress { height: 10px; }
  .tt-shop-screen .tt-shop-cards { gap: 8px; }
  .tt-shop-screen .tt-card.tt-shop-card { gap: 4px; padding: 6px; border-radius: 10px; min-height: 0; }
  .tt-shop-screen .tt-shop-card__visual { flex: 0 0 auto; height: clamp(40px, 14vh, 76px); min-height: 0; border-radius: 8px; }
  .tt-shop-screen .tt-shop-card__tank { width: clamp(56px, 9vh, 92px); }
  .tt-shop-screen .tt-shop-card__visual--weapon svg { width: 40px; height: 40px; }
  .tt-shop-screen .tt-shop-card__price { min-height: 34px; padding: 3px 6px 3px 5px; font-size: 22px; }
  .tt-shop-screen .tt-shop-card__price svg { width: 18px; height: 18px; }
  .tt-shop-screen .tt-shop-card__footer .tt-btn {
    min-height: 46px;
    height: 46px;
    padding: 6px 10px;
    border-radius: 10px;
    font-size: 18px;
  }
  .tt-shop-screen .tt-shop-boosters { gap: 6px; flex: 0 0 auto; min-height: auto; }
  .tt-shop-screen .tt-shop-boosters__slots { padding: 4px 10px; }
  .tt-shop-screen .tt-shop-boosters__grid { gap: 8px; margin-block: 0; }
  .tt-shop-screen .tt-card.tt-shop-booster { gap: 4px; padding: 6px; border-radius: 10px; min-height: 0; }
  .tt-shop-screen .tt-shop-booster__icon { width: 32px; height: 32px; border-radius: 8px; }
  .tt-shop-screen .tt-shop-booster__icon svg { width: 20px; height: 20px; }
  .tt-shop-screen .tt-shop-booster__price { min-height: 34px; padding: 3px 6px 3px 5px; font-size: 22px; }
  .tt-shop-screen .tt-shop-booster__price svg { width: 18px; height: 18px; }
  .tt-shop-screen .tt-shop-booster__actions { gap: 6px; }
  .tt-shop-screen .tt-shop-booster__actions .tt-btn {
    min-height: 46px;
    height: 46px;
    padding: 6px 6px;
    border-radius: 10px;
    font-size: 18px;
  }
}

@media (max-height: 320px) {
  .tt-shop-screen .tt-card.tt-shop-chest { gap: 2px; padding: 4px 8px 6px; }
  .tt-shop-screen .tt-shop-pending { min-height: 44px; padding: 2px 8px; margin-bottom: 4px; font-size: 14px; }
  .tt-shop-screen .tt-shop-pending svg { width: 18px; height: 18px; }
  .tt-shop-screen .tt-shop-chest__name { min-height: 22px; font-size: 16px; }
  .tt-shop-screen .tt-shop-chest__info-btn { width: 40px; height: 40px; font-size: 15px; }
  .tt-shop-screen .tt-shop-chest__button.tt-btn {
    height: 44px;
    min-height: 44px;
    padding: 4px 8px;
    gap: 6px;
    font-size: 17px;
  }
  .tt-shop-screen .tt-shop-chest__button.tt-btn .tt-btn__icon svg { width: 18px; height: 18px; }
  .tt-shop-screen .tt-shop-chest__button.tt-btn .tt-btn__label { font-size: 17px; }
  .tt-shop-screen .tt-shop-chest__art,
  .tt-shop-screen .tt-shop-chest__art > svg { width: clamp(56px, 25vh, 72px); height: clamp(56px, 25vh, 72px); }
}

@media (prefers-reduced-motion: reduce) {
  .tt-shop-screen .tt-shop-pending { animation: none; }
  .tt-shop-screen .tt-shop-tab,
  .tt-shop-screen .tt-shop-chest__info-btn { transition: none; }
}

`;

interface ChestActionHandle {
  kind: ChestActionKind;
  button: Button3DHandle;
  badgeEl: HTMLElement | null;
}

interface ChestCardHandle {
  tier: ChestTier;
  element: HTMLElement;
  actions: ChestActionHandle[];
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
  const ru = mod10 === 1 && mod100 !== 11 ? 'кристалла' : 'кристаллов';
  const en = count === 1 ? 'gem' : 'gems';
  return tr(ru, en);
}

function coinsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  let ru = 'монет';
  if (mod10 === 1 && mod100 !== 11) {
    ru = 'монета';
  } else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    ru = 'монеты';
  }
  const en = count === 1 ? 'coin' : 'coins';
  return tr(ru, en);
}

function createChestInfoRow(iconName: IconName, label: string, value: string): HTMLElement {
  return el(
    'div',
    { className: 'tt-shop-chest-info__row' },
    el('span', { className: 'tt-shop-chest-info__icon' }, icon(iconName, 28)),
    el('span', { className: 'tt-shop-chest-info__label', text: label }),
    el('span', { className: 'tt-shop-chest-info__value', text: value }),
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
  let chestInfoModal: ModalHandle | null = null;
  let adBusy = false;
  let adAction: ChestActionHandle | null = null;

  // --- Верхняя панель --------------------------------------------------------

  const backButton = createButton3D({
    label: tr('Назад', 'Back'),
    scheme: 'neutral',
    size: 'sm',
    icon: 'back',
    onClick: () => ctx.navigate('hub'),
  });

  const titleEl = el('h1', { className: 'tt-title tt-shop-title', text: getScreenTitle() });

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
    el('span', { text: getTabChestsLabel() }),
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
    el('span', { text: getTabCardsLabel() }),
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
    el('span', { text: getTabBoostersLabel() }),
  );

  const tabs = el(
    'nav',
    {
      className: 'tt-shop-tabs',
      attrs: { role: 'tablist', 'aria-label': tr('Разделы магазина', 'Shop sections') },
    },
    chestsTabButton,
    cardsTabButton,
    boostersTabButton,
  );

  // --- Вкладка «Сундуки» -----------------------------------------------------

  const pendingLabelEl = el('span', { className: 'tt-shop-pending__label' });
  const pendingButton = el(
    'button',
    {
      className: 'tt-shop-pending',
      attrs: { type: 'button' },
      onClick: () => {
        if (!destroyed) {
          ctx.openPendingChest();
        }
      },
    },
    icon('chest', 34),
    pendingLabelEl,
  );
  pendingButton.hidden = true;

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
      el('span', { className: 'tt-shop-showcase__title', text: tr('Витрина карточек', 'Card showcase') }),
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
      text: tr(
        `Действуют 1 бой. Надеть можно до ${MAX_EQUIPPED_BOOSTERS} бустеров — они тратятся при старте боя.`,
        `Active for 1 battle. Equip up to ${MAX_EQUIPPED_BOOSTERS} boosters — they are consumed when a battle starts.`,
      ),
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
    pendingButton,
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

  for (const tier of CHEST_TIERS) {
    const handle = createChestCard(tier);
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

  function createChestCard(tier: ChestTier): ChestCardHandle {
    const config = CHEST_TIER_CONFIGS[tier];

    const glowEl = el('span', {
      className: 'tt-shop-chest__glow',
      attrs: { 'aria-hidden': 'true' },
    });
    const artEl = el('span', {
      className: 'tt-shop-chest__art',
      attrs: { 'aria-hidden': 'true' },
    });
    artEl.append(icon(SHOP_CHEST_ICONS[tier], 176));
    const stageEl = el('div', { className: 'tt-shop-chest__stage' }, glowEl, artEl);

    const infoLabel = tr(`Состав сундука «${config.name}»`, `Contents of "${config.name}"`);
    const infoButton = el(
      'button',
      {
        className: 'tt-shop-chest__info-btn',
        attrs: { type: 'button', 'aria-label': infoLabel, title: infoLabel },
        onClick: () => openChestInfoModal(tier),
      },
      el('span', {
        className: 'tt-shop-chest__info-symbol',
        text: 'i',
        attrs: { 'aria-hidden': 'true' },
      }),
    );

    const head = el(
      'div',
      { className: 'tt-shop-chest__head' },
      el('h2', { className: 'tt-shop-chest__name', text: config.name }),
      infoButton,
    );

    const actionsEl = el('div', { className: 'tt-shop-chest__actions' });
    const actions: ChestActionHandle[] = [];
    const addAction = (
      kind: ChestActionKind,
      options: Parameters<typeof createButton3D>[0],
    ): ChestActionHandle => {
      const button = createButton3D(options);
      const action: ChestActionHandle = { kind, button, badgeEl: null };
      actions.push(action);
      actionsEl.append(button.element);
      return action;
    };

    if (config.coinPrice > 0) {
      addAction('coins', {
        label: formatNumber(config.coinPrice),
        scheme: 'gold',
        size: 'lg',
        icon: 'coin',
        className: 'tt-shop-chest__button',
        onClick: () => handleBuyChestClick(tier, 'coins'),
      });
    }
    if (config.gemPrice > 0) {
      addAction('gems', {
        label: formatNumber(config.gemPrice),
        scheme: tier === 'legendary' ? 'gold' : 'blue',
        size: 'lg',
        icon: 'gem',
        className: 'tt-shop-chest__button',
        onClick: () => handleBuyChestClick(tier, 'gems'),
      });
    }
    if (tier === 'basic') {
      const ad = addAction('ad', {
        label: tr('БЕСПЛАТНО', 'FREE'),
        scheme: 'green',
        size: 'lg',
        icon: 'play',
        className: 'tt-shop-chest__button tt-shop-chest__ad-btn',
        onClick: () => {
          void handleAdChestClick();
        },
      });
      const badgeEl = el('span', {
        className: 'tt-shop-chest__button-badge',
        attrs: { 'aria-hidden': 'true' },
      });
      ad.button.element.append(badgeEl);
      ad.badgeEl = badgeEl;
      adAction = ad;
    }

    const element = el(
      'article',
      {
        className: `tt-card tt-shop-chest tt-shop-chest--${tier}`,
        dataset: { chest: tier },
      },
      head,
      stageEl,
      actionsEl,
    );

    return { tier, element, actions };
  }

  function openChestInfoModal(tier: ChestTier): void {
    if (destroyed) {
      return;
    }
    closeChestInfoModal();
    const config = CHEST_TIER_CONFIGS[tier];
    const rows: HTMLElement[] = [
      createChestInfoRow('coin', tr('Монеты', 'Coins'), formatRange(config.coins)),
    ];
    if (config.parts.max > 0) {
      rows.push(
        createChestInfoRow('parts', tr('Шестерёнки', 'Gears'), formatRange(config.parts)),
      );
    }
    for (const rule of config.cardDrops) {
      const value =
        rule.chance < 1
          ? `${formatRange(rule)} · ${Math.round(rule.chance * 100)}%`
          : formatRange(rule);
      rows.push(createChestInfoRow(CHEST_DROP_ICON, getCardDropLabel(rule.rarities), value));
    }
    if (config.skinChance > 0) {
      const chance = `${Math.round(config.skinChance * 100)}%`;
      const label =
        tier === 'legendary'
          ? tr('Скин или новый танк', 'Skin or new tank')
          : tr('Скин', 'Skin');
      rows.push(createChestInfoRow('star', label, chance));
    }
    const content = el('div', { className: 'tt-shop-chest-info' }, ...rows);
    const handle = createModal({
      title: config.name,
      content,
      dismissible: true,
      className: 'tt-shop-chest-modal',
      onClose: () => {
        chestInfoModal = null;
      },
    });
    chestInfoModal = handle;
  }

  function closeChestInfoModal(): void {
    if (!chestInfoModal) {
      return;
    }
    const handle = chestInfoModal;
    chestInfoModal = null;
    handle.destroy();
  }

  function createShopCardView(card: ShopCard): ShopCardView {
    const kindConfig = SHOP_CARD_CONFIGS[card.kind];
    const kindLabel = kindConfig?.label ?? getCardKindFallbackLabel(card.kind);
    const amountLabel = kindConfig?.amountLabel ?? getCardAmountFallbackLabel(card.kind);
    const tankConfig = getTankConfig(card.tankId);
    const tankName = tankConfig?.name ?? card.tankId;

    let title = tankName;
    let metaText = `×${formatNumber(card.amount)} ${amountLabel}`;
    if (card.kind === 'weapon_cards') {
      const weapon = card.weaponId ? getMetaWeapon(card.weaponId) : undefined;
      title = weapon?.name ?? card.weaponId ?? tr('Оружие', 'Weapon');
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
    ownedBadgeEl.append(icon('check', 12), el('span', { text: tr('Куплено', 'Owned') }));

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
      label: tr('Купить', 'Buy'),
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
    });
    iconWrap.append(icon(BOOSTER_ICONS[def.id] ?? 'booster-armor', 22));
    const equippedBadgeEl = el('span', { className: 'tt-shop-booster__badge' });
    equippedBadgeEl.append(icon('check', 10), el('span', { text: tr('Надет', 'Equipped') }));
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
      label: tr('Купить', 'Buy'),
      scheme: 'green',
      size: 'sm',
      onClick: () => handleBuyBooster(def),
    });
    const equipButton = createButton3D({
      label: tr('Надеть', 'Equip'),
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
    const config = CHEST_TIER_CONFIGS[handle.tier];
    const coins = Number.isFinite(progress.coins) ? Math.max(0, Math.floor(progress.coins)) : 0;
    const gems = Number.isFinite(progress.gems) ? Math.max(0, Math.floor(progress.gems)) : 0;
    let anyAvailable = false;

    for (const action of handle.actions) {
      if (action.kind === 'coins') {
        const can = canBuyChest(progress, handle.tier, 'coins');
        anyAvailable = anyAvailable || can;
        action.button.setDisabled(!can);
        const cost = config.coinPrice;
        if (can) {
          const hint = tr(
            `Купить ${config.name.toLowerCase()} за ${formatNumber(cost)} ${coinsWord(cost)}`,
            `Buy ${config.name.toLowerCase()} for ${formatNumber(cost)} ${coinsWord(cost)}`,
          );
          action.button.element.title = hint;
          action.button.element.setAttribute('aria-label', hint);
        } else {
          const hint = tr(
            `Нужно ${formatNumber(cost)} ${coinsWord(cost)}, у вас ${formatNumber(coins)}`,
            `Requires ${formatNumber(cost)} ${coinsWord(cost)}, you have ${formatNumber(coins)}`,
          );
          action.button.element.title = hint;
          action.button.element.setAttribute(
            'aria-label',
            tr(
              `Купить ${config.name.toLowerCase()} пока нельзя: ${hint}`,
              `Cannot buy ${config.name.toLowerCase()} yet: ${hint}`,
            ),
          );
        }
        continue;
      }

      if (action.kind === 'gems') {
        const can = canBuyChest(progress, handle.tier, 'gems');
        anyAvailable = anyAvailable || can;
        action.button.setDisabled(!can);
        const cost = config.gemPrice;
        if (can) {
          const hint = tr(
            `Купить ${config.name.toLowerCase()} за ${formatNumber(cost)} ${crystalsWord(cost)}`,
            `Buy ${config.name.toLowerCase()} for ${formatNumber(cost)} ${crystalsWord(cost)}`,
          );
          action.button.element.title = hint;
          action.button.element.setAttribute('aria-label', hint);
        } else {
          const hint = tr(
            `Нужно ${formatNumber(cost)} ${crystalsWord(cost)}, у вас ${formatNumber(gems)}`,
            `Requires ${formatNumber(cost)} ${crystalsWord(cost)}, you have ${formatNumber(gems)}`,
          );
          action.button.element.title = hint;
          action.button.element.setAttribute(
            'aria-label',
            tr(
              `Купить ${config.name.toLowerCase()} пока нельзя: ${hint}`,
              `Cannot buy ${config.name.toLowerCase()} yet: ${hint}`,
            ),
          );
        }
        continue;
      }

      const remaining = getAdChestsRemainingToday(progress, now);
      const canAd = canClaimAdChest(progress, now);
      anyAvailable = anyAvailable || canAd;
      if (action.badgeEl) {
        action.badgeEl.textContent = `${remaining}/${AD_CHEST_DAILY_LIMIT}`;
      }
      if (adBusy) {
        action.button.setDisabled(true);
        continue;
      }
      action.button.setLabel(tr('БЕСПЛАТНО', 'FREE'));
      action.button.setDisabled(!canAd);
      if (canAd) {
        const hint = tr(
          `Открыть рекламный сундук бесплатно (осталось ${remaining}/${AD_CHEST_DAILY_LIMIT})`,
          `Open ad chest for free (${remaining}/${AD_CHEST_DAILY_LIMIT} left today)`,
        );
        action.button.element.title = hint;
        action.button.element.setAttribute('aria-label', hint);
      } else {
        const hint = tr(
          `Лимит рекламных сундуков на сегодня исчерпан (${AD_CHEST_DAILY_LIMIT}/${AD_CHEST_DAILY_LIMIT})`,
          `Daily ad chest limit reached (${AD_CHEST_DAILY_LIMIT}/${AD_CHEST_DAILY_LIMIT})`,
        );
        action.button.element.title = hint;
        action.button.element.setAttribute(
          'aria-label',
          tr(`Открыть рекламный сундук пока нельзя: ${hint}`, `Cannot open ad chest yet: ${hint}`),
        );
      }
    }

    handle.element.classList.toggle('is-unaffordable', !anyAvailable);
    handle.element.title = config.description;
  }

  function updateChests(progress: GameProgress, now: number): void {
    for (const handle of chestViews) {
      updateChestCard(handle, progress, now);
    }
    const pendingCount = progress.pendingChests.length;
    pendingButton.hidden = pendingCount <= 0;
    if (pendingCount > 0) {
      const label = tr(`ОТКРЫТЬ СУНДУК (${pendingCount})`, `OPEN CHEST (${pendingCount})`);
      pendingLabelEl.textContent = label;
      pendingButton.title = label;
      pendingButton.setAttribute(
        'aria-label',
        tr(
          `Открыть ожидающий сундук (в очереди ${pendingCount})`,
          `Open pending chest (${pendingCount} in queue)`,
        ),
      );
    }
    chestTabDot.setVisible(pendingCount > 0 || canClaimAdChest(progress, now));
  }

  function updateBoosters(progress: GameProgress): void {
    const coins = Number.isFinite(progress.coins) ? Math.max(0, Math.floor(progress.coins)) : 0;
    const inventory = progress.meta.boostersInventory;
    const equippedIds = progress.meta.equippedBoosters;
    const equippedCount = BOOSTER_DEFS.filter((def) => equippedIds.includes(def.id)).length;

    boostersSlotsEl.textContent = tr(
      `Надето: ${equippedCount} / ${MAX_EQUIPPED_BOOSTERS}`,
      `Equipped: ${equippedCount} / ${MAX_EQUIPPED_BOOSTERS}`,
    );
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
      view.countEl.textContent = tr(
        `В наличии: ${formatNumber(count)}`,
        `Owned: ${formatNumber(count)}`,
      );
      view.countEl.classList.toggle('is-empty', count <= 0);
      view.priceEl.classList.toggle('is-short', !maxed && !canAfford);
      view.equippedBadgeEl.hidden = !equipped;

      view.buyButton.setDisabled(buyDisabled);
      if (maxed) {
        const maxHint = getBoosterMaxInventoryHint();
        view.buyButton.element.title = maxHint;
        view.buyButton.element.setAttribute(
          'aria-label',
          tr(
            `Купить «${def.title}» нельзя: ${maxHint.toLowerCase()}`,
            `Cannot buy "${def.title}": ${maxHint.toLowerCase()}`,
          ),
        );
      } else if (!canAfford) {
        const short = Math.max(0, price - coins);
        const hint = tr(
          `Не хватает ${formatNumber(short)} ${coinsWord(short)} (цена ${formatNumber(price)}, у вас ${formatNumber(coins)})`,
          `Not enough: ${formatNumber(short)} ${coinsWord(short)} (price ${formatNumber(price)}, you have ${formatNumber(coins)})`,
        );
        view.buyButton.element.title = hint;
        view.buyButton.element.setAttribute(
          'aria-label',
          tr(
            `Купить «${def.title}» пока нельзя: ${hint}`,
            `Cannot buy "${def.title}" yet: ${hint}`,
          ),
        );
      } else {
        const hint = tr(
          `Купить «${def.title}» за ${formatNumber(price)} ${coinsWord(price)}`,
          `Buy "${def.title}" for ${formatNumber(price)} ${coinsWord(price)}`,
        );
        view.buyButton.element.title = hint;
        view.buyButton.element.setAttribute('aria-label', hint);
      }

      view.equipButton.element.hidden = !showEquip;
      view.equipButton.setLabel(equipped ? tr('Снять', 'Unequip') : tr('Надеть', 'Equip'));
      if (equipped) {
        const hint = tr(
          `Снять бустер «${def.title}» (в наличии ${formatNumber(count)})`,
          `Unequip booster "${def.title}" (owned ${formatNumber(count)})`,
        );
        view.equipButton.element.title = hint;
        view.equipButton.element.setAttribute('aria-label', hint);
      } else if (equippedIds.length >= MAX_EQUIPPED_BOOSTERS) {
        const slotsFullToast = getBoosterSlotsFullToast();
        view.equipButton.element.title = slotsFullToast;
        view.equipButton.element.setAttribute(
          'aria-label',
          tr(
            `Надеть «${def.title}» нельзя: ${slotsFullToast}`,
            `Cannot equip "${def.title}": ${slotsFullToast}`,
          ),
        );
      } else {
        const hint = tr(
          `Надеть бустер «${def.title}» на следующий бой`,
          `Equip booster "${def.title}" for the next battle`,
        );
        view.equipButton.element.title = hint;
        view.equipButton.element.setAttribute('aria-label', hint);
      }
    }
  }

  function updateShowcase(progress: GameProgress, now: number): void {
    const shop = progress.shop;
    const remainingMs = shop.refreshAt - now;
    showcaseTimerEl.textContent =
      remainingMs > 0
        ? tr(
            `Обновление через ${formatDuration(remainingMs, false)}`,
            `Refresh in ${formatDuration(remainingMs, false)}`,
          )
        : tr('Обновление…', 'Refreshing…');
    const battles = clampInt(shop.battlesSinceRefresh, 0, SHOP_REFRESH_BATTLES);
    showcaseLabelEl.textContent = tr(
      `Бои до обновления: ${battles}/${SHOP_REFRESH_BATTLES}`,
      `Battles to refresh: ${battles}/${SHOP_REFRESH_BATTLES}`,
    );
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
      view.button.setLabel(tr('Куплено', 'Owned'));
      view.button.element.title = tr('Карточка уже куплена', 'Card already owned');
      view.button.element.setAttribute(
        'aria-label',
        tr('Карточка уже куплена', 'Card already owned'),
      );
    } else if (!canAfford) {
      const short = Math.max(0, card.price - coins);
      view.button.setLabel(tr('Купить', 'Buy'));
      const hint = tr(
        `Не хватает ${formatNumber(short)} ${coinsWord(short)} (цена ${formatNumber(card.price)}, у вас ${formatNumber(coins)})`,
        `Not enough: ${formatNumber(short)} ${coinsWord(short)} (price ${formatNumber(card.price)}, you have ${formatNumber(coins)})`,
      );
      view.button.element.title = hint;
      view.button.element.setAttribute(
        'aria-label',
        tr(`Купить карточку пока нельзя: ${hint}`, `Cannot buy card yet: ${hint}`),
      );
    } else {
      view.button.setLabel(tr('Купить', 'Buy'));
      const hint = tr(
        `Купить за ${formatNumber(card.price)} монет`,
        `Buy for ${formatNumber(card.price)} coins`,
      );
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
      view.starsTextEl.textContent = getCardStarsMaxLabel();
      view.starsEl.title = tr(
        `Максимальное число звёзд: ${MAX_TANK_STARS}`,
        `Maximum stars: ${MAX_TANK_STARS}`,
      );
    } else {
      const nextStar = Math.min(MAX_TANK_STARS, stars + 1);
      view.starsTextEl.textContent = `${starInfo.current}/${starInfo.required}`;
      view.starsEl.title = tr(
        `Карточки танка: ${starInfo.current}/${starInfo.required} до звезды ${nextStar}`,
        `Tank cards: ${starInfo.current}/${starInfo.required} to star ${nextStar}`,
      );
    }
  }

  function rebuildCards(cards: readonly ShopCard[], progress: GameProgress): void {
    for (const view of cardViews) {
      view.button.destroy();
    }
    cardViews = [];
    clear(cardsGrid);

    if (cards.length === 0) {
      cardsGrid.append(
        el('div', {
          className: 'tt-shop-empty',
          text: tr('Витрина обновляется…', 'Showcase refreshing…'),
        }),
      );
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

  function handleBuyChestClick(tier: ChestTier, currency: 'coins' | 'gems'): void {
    if (destroyed) {
      return;
    }
    const state = ctx.store.getState();
    if (state.status !== 'ready') {
      return;
    }
    if (!canBuyChest(state.progress, tier, currency)) {
      // Состояние могло устареть между тиками — синхронизируем кнопки/подсказки.
      updateChests(state.progress, Date.now());
      return;
    }
    ctx.showChestFlow(tier, { payment: currency, source: 'shop' });
  }

  async function handleAdChestClick(): Promise<void> {
    if (destroyed || adBusy) {
      return;
    }
    const state = ctx.store.getState();
    if (state.status !== 'ready') {
      return;
    }
    const now = Date.now();
    if (!canClaimAdChest(state.progress, now)) {
      updateChests(state.progress, now);
      ctx.toast(
        tr('Лимит рекламных сундуков на сегодня исчерпан', 'Daily ad chest limit reached'),
      );
      return;
    }
    adBusy = true;
    const action = adAction;
    if (action) {
      action.button.setDisabled(true);
      action.button.setLabel(tr('РЕКЛАМА…', 'AD…'));
    }
    let rewarded = false;
    try {
      const result = await showRewardedAd();
      rewarded = result.rewarded;
    } catch (error) {
      console.error('[Shop] showRewardedAd failed', error);
      rewarded = false;
    }
    if (destroyed) {
      return;
    }
    adBusy = false;
    if (action) {
      action.button.setLabel(tr('БЕСПЛАТНО', 'FREE'));
    }
    if (rewarded) {
      ctx.showChestFlow(AD_CHEST_TIER, { payment: 'ad', source: 'ad' });
    } else {
      ctx.toast(tr('Реклама не просмотрена', 'Ad was not watched'));
    }
    updateChests(ctx.store.getState().progress, Date.now());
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
      ctx.toast(tr(`Куплено: ${def.title}`, `Purchased: ${def.title}`));
      return;
    }
    const progress = ctx.store.getState().progress;
    const price = BOOSTER_PRICES[def.id] ?? def.price;
    const coins = Number.isFinite(progress.coins) ? Math.max(0, Math.floor(progress.coins)) : 0;
    const count = toBoosterCount(progress.meta.boostersInventory[def.id]);
    if (count >= MAX_BOOSTER_COUNT) {
      ctx.toast(tr(`Максимум бустеров: ${def.title}`, `Max boosters: ${def.title}`));
      return;
    }
    const short = Math.max(1, price - coins);
    ctx.toast(
      tr(
        `Не хватает ${formatNumber(short)} ${coinsWord(short)} на «${def.title}»`,
        `Need ${formatNumber(short)} ${coinsWord(short)} more for "${def.title}"`,
      ),
    );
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
        ctx.toast(tr(`Бустер «${def.title}» закончился`, `Booster "${def.title}" is out`));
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
      closeChestInfoModal();

      backButton.destroy();
      for (const view of chestViews) {
        for (const action of view.actions) {
          action.button.destroy();
        }
      }
      chestViews = [];
      adAction = null;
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
