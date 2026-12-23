// Экран «Карта кампании» (R2): иллюстрированный ландшафт на 100% экрана,
// извилистая грунтовая дорога с узлами-камнями (флажки, номера, боссы/подарки),
// мини-танк игрока с переездом после победы и крупные угловые игровые кнопки.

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
import {
  dailyGiftArt,
  hangarWreathArt,
  missionsTabletArt,
  rewardChestArt,
  shopTentArt,
} from '../components/PropArt';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import {
  CAMPAIGN_TOTAL_LEVELS,
  isBossLevel,
  isGiftLevel,
} from '../../../meta/config/index.ts';
import { getDailyMissionsSummary } from '../../../meta/logic/selectors.ts';
import { getBattleModifiers, getPlayerLevelProgress } from '../../../meta/logic/progression.ts';
import { MAP_CHEST_WINS_REQUIRED } from '../../../meta/logic/rewards.ts';
import { DAILY_MISSIONS_COUNT } from '../../../meta/logic/missions.ts';
import {
  getWinStreakMultiplier,
  shouldShowCalendarBadge,
  shouldShowHangarBadge,
  shouldShowMissionsBadge,
  shouldShowProgressBadge,
  shouldShowShopBadge,
} from '../../../meta/logic/selectors.ts';
import type { GameProgress } from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';

// --- Геометрия карты (px внутри скролл-контейнера) ---------------------------

const MAP_PADDING_TOP = 116;
const MAP_PADDING_BOTTOM = 190;
const MAP_ROW_SPACING = 108;
const MAP_X_AMPLITUDE_RATIO = 0.3;
const MAP_X_WAVE_FREQUENCY = 0.95;
const MAP_NODE_EDGE_MARGIN = 34;
const MAP_SIDE_GAP = 12;
const MAP_TANK_WIDTH = 82;
const MAP_TANK_BOTTOM_OFFSET = 2;
const MAP_HEIGHT =
  MAP_PADDING_TOP + (CAMPAIGN_TOTAL_LEVELS - 1) * MAP_ROW_SPACING + MAP_PADDING_BOTTOM;

const TRAVEL_DURATION_MS = 1100;
const TRAVEL_HOLD_MS = 220;
const SHOP_BADGE_REFRESH_MS = 30_000;
const HINT_DURATION_MS = 1800;
const SURVIVAL_LEVELS_REQUIRED = 10;
const TOURNAMENT_TANKS_REQUIRED = 2;
const SVG_NS = 'http://www.w3.org/2000/svg';

const BIOME_LABEL_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['Зелёная долина', 'Green Valley'],
  ['Пустыня', 'Desert'],
  ['Кислотные пустоши', 'Acid Wastelands'],
];

const BIOME_LABELS_RU: readonly string[] = BIOME_LABEL_PAIRS.map(([ru]) => ru);

export const BIOME_LABELS: readonly string[] = new Proxy(BIOME_LABELS_RU, {
  get(target, prop, receiver) {
    if (typeof prop === 'string' && /^\d+$/.test(prop)) {
      const pair = BIOME_LABEL_PAIRS[Number(prop)];
      if (pair) {
        return tr(pair[0], pair[1]);
      }
    }
    return Reflect.get(target, prop, receiver) as unknown;
  },
});

const STYLE_ID = 'tt-r2-campaign-map-styles';

const CAMPAIGN_MAP_CSS = `
.tt-map-screen {
  --tt-map-rail-left: clamp(112px, 16.4vw, 184px);
  --tt-map-rail-right: clamp(118px, 16.9vw, 192px);
  position: relative;
  overflow: hidden;
  border-radius: 14px;
  background:
    radial-gradient(120% 90% at 14% 8%, rgba(253, 224, 71, 0.25), transparent 48%),
    linear-gradient(105deg, #2f8f5b 0%, #3f9e58 52%, #5a4bb0 76%, #3b1b82 100%);
  box-shadow: 0 16px 38px rgba(6, 2, 22, 0.45);
}

.tt-map-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
}
.tt-map-bg__scene {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-map-bg__shade {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(18, 10, 44, 0.42) 0%, rgba(18, 10, 44, 0) 18%, rgba(18, 10, 44, 0) 76%, rgba(18, 10, 44, 0.46) 100%),
    linear-gradient(90deg, rgba(18, 10, 44, 0.26) 0%, rgba(18, 10, 44, 0) 16%, rgba(18, 10, 44, 0) 84%, rgba(18, 10, 44, 0.3) 100%);
}

/* --- Верхняя панель --------------------------------------------------------- */

.tt-map-topbar {
  position: relative;
  z-index: 12;
  flex: 0 0 auto;
  padding: 0 2px;
}
.tt-map-topbar__left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.tt-map-topbar__right {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
  min-width: 0;
}

.tt-map-settings.tt-btn,
.tt-map-sound.tt-btn {
  flex: 0 0 auto;
  width: 56px;
  min-height: 56px;
  height: 56px;
  padding: 0;
  border: none;
  border-radius: 10px;
  gap: 0;
  background: rgba(12, 16, 26, 0.58);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  color: #ffffff;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.28);
}
.tt-map-settings.tt-btn:active:not(:disabled),
.tt-map-sound.tt-btn:active:not(:disabled) {
  transform: translateY(1px);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
}
.tt-map-settings.tt-btn:focus-visible,
.tt-map-sound.tt-btn:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; }
.tt-map-settings .tt-btn__label,
.tt-map-sound .tt-btn__label { display: none; }
.tt-map-settings .tt-btn__icon,
.tt-map-sound .tt-btn__icon { color: #ffffff; }
.tt-map-settings .tt-btn__icon svg,
.tt-map-sound .tt-btn__icon svg {
  width: 28px;
  height: 28px;
}
.tt-map-sound.tt-btn.is-muted { background: rgba(127, 29, 29, 0.72); }

.tt-xp-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 4px 16px 4px 8px;
  border: none;
  border-radius: 10px;
  background: rgba(12, 16, 26, 0.58);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  color: #ffffff;
  font-family: var(--tt-font);
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.28);
  transition: transform 0.08s ease, filter 0.12s ease, box-shadow 0.08s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-xp-badge:hover { filter: brightness(1.08); }
.tt-xp-badge:active {
  transform: translateY(1px);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
}
.tt-xp-badge:focus-visible { outline: 3px solid #ffffff; outline-offset: 3px; }
.tt-xp-badge .tt-dot { top: -4px; right: 2px; }
.tt-xp-badge__star {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  filter: drop-shadow(0 2px 0 rgba(0, 0, 0, 0.35));
}
.tt-xp-badge__star svg { display: block; width: 100%; height: 100%; }
.tt-xp-badge__info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.tt-xp-badge__level {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 900;
  line-height: 1;
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  pointer-events: none;
}
.tt-xp-badge .tt-progress {
  width: 132px;
  height: 12px;
  border-radius: 6px;
}

.tt-map-currency {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-width: 0;
}
.tt-map-currency .tt-currency-pill {
  min-height: 48px;
  padding: 4px 15px 4px 7px;
  gap: 8px;
  font-size: 20px;
  border: none;
  border-radius: 10px;
  background: rgba(12, 16, 26, 0.58);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.28);
}
.tt-map-currency .tt-currency-pill__icon,
.tt-map-currency .tt-currency-pill__icon svg {
  width: 32px;
  height: 32px;
}
.tt-map-currency .tt-currency-pill .tt-currency-pill__value {
  color: #ffffff;
  font-weight: 900;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-map-plus {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  margin-left: 4px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: linear-gradient(180deg, #a3e635 0%, #65a30d 100%);
  color: #ffffff;
  cursor: pointer;
  box-shadow:
    0 4px 0 #3f6212,
    0 6px 10px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.45);
  transition: transform 0.08s ease, box-shadow 0.08s ease, filter 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-map-plus svg {
  display: block;
  width: 17px;
  height: 17px;
  filter: drop-shadow(0 1px 0 rgba(20, 46, 5, 0.55));
}
.tt-map-plus:hover { filter: brightness(1.08); }
.tt-map-plus:active {
  transform: translateY(3px);
  box-shadow:
    0 1px 0 #3f6212,
    0 3px 6px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.36);
}
.tt-map-plus:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; }

/* --- Сцена карты: скролл, дорога, узлы -------------------------------------- */

.tt-map-stage {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

.tt-map-viewport {
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 247, 230, 0.45) transparent;
}
.tt-map-viewport::-webkit-scrollbar { width: 8px; }
.tt-map-viewport::-webkit-scrollbar-thumb {
  border-radius: 6px;
  background: rgba(255, 247, 230, 0.42);
}
.tt-map-canvas { position: relative; width: 100%; }

.tt-map-road {
  position: absolute;
  top: 0;
  left: 0;
  overflow: visible;
  pointer-events: none;
}
.tt-map-road__shadow {
  fill: none;
  stroke: rgba(22, 11, 30, 0.38);
  stroke-width: 38;
  stroke-linecap: round;
  stroke-linejoin: round;
  transform: translate(0, 5px);
}
.tt-map-road__edge {
  fill: none;
  stroke: #5b3a1c;
  stroke-width: 32;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tt-map-road__base {
  fill: none;
  stroke-width: 25;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tt-map-road__dash {
  fill: none;
  stroke: #fff7e6;
  stroke-width: 4.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 12 19;
}

.tt-map-nodes { position: absolute; inset: 0; }

.tt-map-node {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 46px;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: linear-gradient(180deg, #cbd5e1 0%, #94a3b8 100%);
  color: #ffffff;
  font-family: var(--tt-font);
  cursor: pointer;
  transform: translate(-50%, -50%);
  box-shadow:
    0 6px 0 #475569,
    0 8px 12px rgba(8, 3, 28, 0.35);
  transition: transform 0.12s ease, filter 0.12s ease, box-shadow 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-map-node::before {
  content: "";
  position: absolute;
  inset: 0;
  clip-path: polygon(12px 0, calc(100% - 12px) 0, 100% 12px, 100% 38%, 0 60%, 0 12px);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.36), rgba(255, 255, 255, 0.08));
  pointer-events: none;
}
.tt-map-node:hover { filter: brightness(1.06); }
.tt-map-node:active {
  transform: translate(-50%, calc(-50% + 4px));
  box-shadow:
    0 2px 0 #475569,
    0 4px 8px rgba(8, 3, 28, 0.35);
}
.tt-map-node:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: 4px;
  z-index: 7;
}
.tt-map-node__num {
  position: relative;
  z-index: 1;
  display: block;
  font-size: 24px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.01em;
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

.tt-map-node.is-completed {
  background: linear-gradient(180deg, #a78bfa 0%, #7c3aed 100%);
  box-shadow:
    0 6px 0 #4c1d95,
    0 8px 12px rgba(8, 3, 28, 0.38);
}
.tt-map-node.is-completed:active {
  box-shadow:
    0 2px 0 #4c1d95,
    0 4px 8px rgba(8, 3, 28, 0.35);
}
.tt-map-node__flag {
  position: absolute;
  top: -16px;
  left: 50%;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin-left: -14px;
  filter: drop-shadow(0 2px 4px rgba(8, 3, 28, 0.45));
  pointer-events: none;
}
.tt-map-node__flag svg {
  display: block;
  width: 28px;
  height: 28px;
}

.tt-map-node.is-current {
  width: 58px;
  height: 52px;
  z-index: 3;
  background: linear-gradient(180deg, #a3e635 0%, #65a30d 100%);
  box-shadow:
    0 6px 0 #3f6212,
    0 0 0 3px rgba(163, 230, 53, 0.35),
    0 0 22px rgba(163, 230, 53, 0.55),
    0 8px 14px rgba(8, 3, 28, 0.35);
}
.tt-map-node.is-current:active {
  transform: translate(-50%, calc(-50% + 4px));
  box-shadow:
    0 2px 0 #3f6212,
    0 0 0 3px rgba(163, 230, 53, 0.28),
    0 0 14px rgba(163, 230, 53, 0.45);
}
/* Танк стоит на плитке сверху — цифру текущего уровня опускаем в нижнюю видимую часть. */
.tt-map-node.is-current .tt-map-node__num {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 4px;
  z-index: 2;
  font-size: 18px;
  line-height: 1;
  text-align: center;
}

.tt-map-node.is-locked {
  cursor: default;
  box-shadow:
    0 6px 0 #475569,
    0 8px 12px rgba(8, 3, 28, 0.3);
}
.tt-map-node.is-locked:hover { filter: none; }
.tt-map-node.is-locked:active {
  transform: translate(-50%, -50%);
  box-shadow:
    0 6px 0 #475569,
    0 8px 12px rgba(8, 3, 28, 0.3);
}

.tt-map-node.is-boss.is-completed {
  box-shadow:
    0 6px 0 #4c1d95,
    0 0 0 3px rgba(248, 113, 113, 0.55),
    0 8px 12px rgba(8, 3, 28, 0.38);
}
.tt-map-node.is-boss.is-completed:active {
  box-shadow:
    0 2px 0 #4c1d95,
    0 0 0 3px rgba(248, 113, 113, 0.5),
    0 4px 8px rgba(8, 3, 28, 0.35);
}

.tt-map-node__badges {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.tt-map-node__badge {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 2px solid rgba(12, 16, 26, 0.65);
  border-radius: 6px;
  color: #ffffff;
  box-shadow: 0 3px 0 rgba(8, 3, 28, 0.45);
}
.tt-map-node__badge svg {
  display: block;
  width: 15px;
  height: 15px;
}
.tt-map-node__badge--boss {
  top: -10px;
  right: -10px;
  background: #7f1d1d;
}
.tt-map-node__badge--gift {
  right: -10px;
  bottom: -10px;
  background: #9d174d;
}
/* У текущего узла танк стоит сверху, поэтому бейджи босса/подарка уводим под плитку. */
.tt-map-node.is-current .tt-map-node__badge--boss {
  top: auto;
  right: auto;
  left: -10px;
  bottom: -10px;
}
.tt-map-node.is-current .tt-map-node__badge--gift {
  right: -10px;
  bottom: -10px;
}

/* --- Мини-танк и стрелка текущего узла ------------------------------------- */

.tt-map-tank {
  position: absolute;
  z-index: 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
  transform: translate(-50%, -100%);
  filter: drop-shadow(0 6px 8px rgba(8, 3, 28, 0.55));
  animation: tt-map-tank-in 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
}
.tt-map-tank.is-traveling { animation: none; }
.tt-map-tank > svg {
  position: relative;
  z-index: 1;
  display: block;
  width: ${MAP_TANK_WIDTH}px;
  height: auto;
}
/* Пульсирующее кольцо под танком на текущем узле. */
.tt-map-tank__ring {
  position: absolute;
  left: 50%;
  bottom: -4px;
  z-index: 0;
  display: block;
  width: 76px;
  height: 24px;
  margin-left: -38px;
  border: 3px solid rgba(163, 230, 53, 0.9);
  border-radius: 10px;
  box-shadow:
    0 0 10px rgba(163, 230, 53, 0.75),
    inset 0 0 6px rgba(163, 230, 53, 0.45);
  pointer-events: none;
  animation: tt-map-tank-ring 1.7s ease-out infinite;
}
@keyframes tt-map-tank-ring {
  0% {
    transform: scale(0.55);
    opacity: 0.9;
  }
  70%, 100% {
    transform: scale(1.35);
    opacity: 0;
  }
}
.tt-map-tank__arrow {
  position: relative;
  z-index: 2;
  display: block;
  width: 26px;
  margin-bottom: -6px;
  animation: tt-map-arrow-bounce 0.72s ease-in-out infinite;
}
.tt-map-arrow {
  display: block;
  width: 100%;
  height: auto;
  filter: drop-shadow(0 3px 0 rgba(54, 83, 20, 0.55));
}
.tt-map-tank.is-traveling .tt-map-tank__arrow {
  animation-duration: 0.34s;
}
@keyframes tt-map-tank-in {
  from {
    opacity: 0;
    transform: translate(-50%, calc(-100% + 16px)) scale(0.76);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -100%) scale(1);
  }
}
@keyframes tt-map-arrow-bounce {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(9px) scale(1.04); }
}

/* --- Подсказка-уведомление над картой --------------------------------------- */

.tt-map-hint {
  position: absolute;
  top: 8px;
  left: 0;
  right: 0;
  z-index: 20;
  width: fit-content;
  max-width: calc(100% - var(--tt-map-rail-left) - var(--tt-map-rail-right) - 24px);
  margin: 0 auto;
  padding: 9px 16px;
  border: none;
  border-radius: 10px;
  background: rgba(12, 16, 26, 0.58);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  color: #ffffff;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.3;
  text-align: center;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  pointer-events: none;
  opacity: 0;
  transform: translateY(-6px);
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.tt-map-hint.is-visible {
  opacity: 1;
  transform: translateY(0);
}

/* --- Боковые рельсы кнопок -------------------------------------------------- */

.tt-map-left,
.tt-map-right {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 8;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 6px 0 2px;
  pointer-events: none;
}
.tt-map-left {
  left: 0;
  width: var(--tt-map-rail-left);
  align-items: stretch;
}
.tt-map-right {
  right: 0;
  width: var(--tt-map-rail-right);
  align-items: stretch;
}
.tt-map-left > *,
.tt-map-right > * {
  pointer-events: auto;
}
/* Пары «Подарок + Миссии» и «Награда + Ангар» центрируются между верхней
   панелью и нижними кнопками; пустые зоны группы пропускают клики к карте. */
.tt-map-rail-group {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  flex: 1 1 auto;
  gap: clamp(28px, 3.5vh, 36px);
  width: 100%;
  min-height: 0;
  pointer-events: none;
}
.tt-map-left > .tt-map-rail-group,
.tt-map-right > .tt-map-rail-group {
  pointer-events: none;
}
.tt-map-rail-group > * {
  pointer-events: auto;
}

/* Frameless & Pop-Out кнопки: сама крупная SVG-иллюстрация — кнопка,
   снизу компактная тёмная полупрозрачная плашка с текстом. */
.tt-map-screen .floating-prop-btn {
  border-radius: 12px;
  background: transparent;
}
.tt-map-screen .floating-prop-btn:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: 4px;
}
.tt-map-screen .floating-prop-btn__plate {
  border: none;
  border-radius: 8px;
  background: rgba(12, 16, 26, 0.58);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.28);
}
@media (hover: hover) {
  .tt-map-screen .floating-prop-btn:hover .floating-prop-btn__plate {
    background: rgba(12, 16, 26, 0.66);
  }
}
.tt-map-side-btn,
.tt-map-chest,
.tt-map-hangar-btn {
  width: 100%;
  min-height: 0;
}
.tt-map-side-btn { --tt-prop-art-size: 106px; }
.tt-map-chest,
.tt-map-hangar-btn { --tt-prop-art-size: 110px; }
.tt-map-side-btn .floating-prop-btn__plate,
.tt-map-chest .floating-prop-btn__plate,
.tt-map-hangar-btn .floating-prop-btn__plate {
  margin-top: -14px;
  padding: 5px 10px 6px;
}
.tt-map-side-btn .floating-prop-btn__art,
.tt-map-chest .floating-prop-btn__art,
.tt-map-hangar-btn .floating-prop-btn__art {
  width: var(--tt-prop-art-size);
  height: var(--tt-prop-art-size);
}
.tt-map-side-btn .tt-dot,
.tt-map-chest .tt-dot,
.tt-map-hangar-btn .tt-dot {
  top: 0;
  right: 2px;
  width: 22px;
  height: 22px;
}
/* Ежедневный подарок мягко парит над картой. */
.tt-map-daily .floating-prop-btn__art {
  animation: tt-map-prop-float 3.2s ease-in-out infinite;
}
@keyframes tt-map-prop-float {
  0%, 100% { translate: 0 0; }
  50% { translate: 0 -5px; }
}
.tt-map-shop {
  flex: 0 0 auto;
}
.tt-map-side-btn.is-ready .tt-map-tile__label {
  color: #ffffff;
}
.tt-map-side-btn.is-ready .floating-prop-btn__art {
  filter:
    drop-shadow(0 0 10px rgba(163, 230, 53, 0.75))
    drop-shadow(0 6px 10px rgba(0, 0, 0, 0.45));
}
.tt-map-missions .floating-prop-btn__plate {
  flex-direction: row;
  gap: 5px;
  padding: 4px 5px 4px 7px;
}

.tt-map-tile__label {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  color: #ffffff;
  font-size: clamp(12px, 1.75vw, 17px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-align: center;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-map-tile__label--big {
  font-size: 16px;
  letter-spacing: 0.05em;
}
.tt-map-hangar-btn .tt-map-tile__label--big {
  font-size: 22px;
  letter-spacing: 0.04em;
}
.tt-map-tile__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: clamp(32px, 4vw, 44px);
  padding: 3px clamp(5px, 0.7vw, 8px);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  font-size: clamp(13px, 1.85vw, 18px);
  font-weight: 900;
  line-height: 1.05;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: none;
}

/* «Награда 1/4»: группа из подарка и стопки монет + яркая красная полоска прогресса снизу. */
.tt-map-chest {
  padding: 0;
}
.tt-map-reward__art {
  isolation: isolate;
}
.tt-map-chest.is-ready .tt-map-reward__art::before {
  content: "";
  position: absolute;
  inset: -12%;
  z-index: 0;
  background: repeating-conic-gradient(
    from 0deg,
    rgba(253, 224, 71, 0.62) 0deg 10deg,
    transparent 10deg 24deg
  );
  -webkit-mask-image: linear-gradient(180deg, transparent 0%, #000 28%, #000 72%, transparent 100%);
  mask-image: linear-gradient(180deg, transparent 0%, #000 28%, #000 72%, transparent 100%);
  animation: tt-sunburst-spin 10s linear infinite;
  pointer-events: none;
}
.tt-map-reward__art > svg {
  position: relative;
  z-index: 1;
}
.tt-map-reward__bar {
  position: absolute;
  left: 11%;
  right: 11%;
  bottom: 11%;
  z-index: 2;
  height: 13px;
  overflow: hidden;
  border-radius: 6px;
  background: rgba(12, 16, 26, 0.72);
  box-shadow:
    inset 0 2px 3px rgba(0, 0, 0, 0.6),
    0 0 0 2px rgba(255, 255, 255, 0.24),
    0 3px 5px rgba(8, 3, 28, 0.5);
}
.tt-map-reward__fill {
  display: block;
  width: 0%;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(180deg, #fca5a5 0%, #ef4444 45%, #b91c1c 100%);
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.5),
    0 0 10px rgba(239, 68, 68, 0.8);
  transition: width 0.3s ease;
}
.tt-map-chest__count {
  color: #ffffff;
  font-size: 22px;
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-map-chest__label {
  color: #ffffff;
  font-size: 14px;
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-map-chest.is-ready .tt-map-chest__label { color: #ffffff; }
.tt-map-chest.is-ready .floating-prop-btn__art {
  filter:
    drop-shadow(0 0 10px rgba(253, 224, 71, 0.65))
    drop-shadow(0 6px 10px rgba(0, 0, 0, 0.45));
  animation: tt-map-chest-float 1.15s ease-in-out infinite;
}
@keyframes tt-map-chest-float {
  0%, 100% {
    translate: 0 0;
    scale: 1;
  }
  50% {
    translate: 0 -4px;
    scale: 1.05;
  }
}

/* «Ангар»: крупный силуэт танка в золотом лавровом венке. */
.tt-map-hangar-btn {
  width: 100%;
}
.tt-map-hangar-btn .floating-prop-btn__plate {
  padding: 5px 14px 7px;
}

.tt-map-play-wrap {
  display: flex;
  flex-direction: column;
  flex: 0 0 auto;
  gap: 6px;
  width: 100%;
}
.tt-map-streak {
  display: inline-flex;
  align-items: center;
  align-self: center;
  justify-content: center;
  gap: 5px;
  padding: 3px 11px;
  border: none;
  border-radius: 10px;
  background: rgba(12, 16, 26, 0.58);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.2;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.28);
}
.tt-map-streak[hidden] { display: none; }
.tt-map-streak__icon {
  display: inline-flex;
}
.tt-map-streak__icon svg {
  display: block;
  width: 16px;
  height: 16px;
}
.tt-map-streak__mult {
  color: #ffffff;
  font-size: 12px;
}
.tt-map-streak__mult[hidden] { display: none; }

.tt-map-play.tt-btn {
  width: 100%;
  min-height: 104px;
  padding: 12px clamp(1px, 0.4vw, 10px);
  border-radius: 12px;
  gap: clamp(1px, 0.3vw, 8px);
  color: #ffffff;
  font-size: 62px;
  letter-spacing: 0.01em;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-map-play.tt-btn:focus-visible { outline: 3px solid #ffffff; outline-offset: 3px; }
.tt-map-play .tt-btn__icon svg {
  width: clamp(18px, 2.6vw, 44px);
  height: clamp(18px, 2.6vw, 44px);
  filter: drop-shadow(0 2px 0 rgba(20, 46, 5, 0.5));
}
.tt-map-play .tt-btn__label {
  font-size: 1em;
  line-height: 1;
}
.tt-map-play.is-complete {
  gap: 0;
  padding: 12px 2px;
  font-size: clamp(18px, 2.5vw, 26px);
  letter-spacing: 0;
}
.tt-map-play.is-complete .tt-btn__icon { display: none; }

/* --- Нижние карточки-тизеры режимов ---------------------------------------- */

.tt-map-teasers {
  position: absolute;
  left: calc(var(--tt-map-rail-left) + 12px);
  right: calc(var(--tt-map-rail-right) + 12px);
  bottom: 8px;
  z-index: 6;
  display: flex;
  align-items: stretch;
  justify-content: center;
  gap: 10px;
  pointer-events: none;
}
.tt-map-teaser {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 0;
  min-width: 0;
  max-width: 264px;
  padding: 8px 12px 8px 9px;
  border: none;
  border-radius: 12px;
  background: rgba(12, 16, 26, 0.62);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-map-teaser__lock {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 42px;
  height: 42px;
  border: none;
  border-radius: 8px;
  background: rgba(12, 16, 26, 0.58);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  color: #ffffff;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.28);
}
.tt-map-teaser__lock svg {
  display: block;
  width: 22px;
  height: 22px;
  color: #ffffff;
}
.tt-map-teaser__info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-map-teaser__top {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
}
.tt-map-teaser__count {
  color: #ffffff;
  font-size: 19px;
  font-weight: 900;
  line-height: 1;
  flex: 0 0 auto;
}
.tt-map-teaser__kicker {
  overflow: hidden;
  color: #ffffff;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.05em;
  line-height: 1.1;
  text-transform: uppercase;
  text-overflow: ellipsis;
}
.tt-map-teaser__title {
  overflow: hidden;
  color: #ffffff;
  font-size: 15px;
  font-weight: 900;
  letter-spacing: 0.04em;
  line-height: 1.1;
  text-transform: uppercase;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tt-map-teaser .tt-progress {
  display: block;
  width: 100%;
  height: 7px;
  margin-top: 2px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.16);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.45);
}

/* --- Компактный ландшафт 640x360 / 844x390 --------------------------------- */

@media (max-height: 480px) {
  .tt-map-screen {
    --tt-map-rail-left: clamp(106px, 17vw, 140px);
    --tt-map-rail-right: clamp(112px, 18vw, 148px);
    gap: 5px;
  }
  .tt-map-topbar { gap: 6px; min-height: 42px; }
  .tt-map-topbar__left,
  .tt-map-topbar__right { gap: 7px; }
  .tt-map-settings.tt-btn,
  .tt-map-sound.tt-btn {
    width: 44px;
    min-height: 44px;
    height: 44px;
    border-radius: 10px;
  }
  .tt-map-settings .tt-btn__icon svg,
  .tt-map-sound .tt-btn__icon svg { width: 22px; height: 22px; }
  .tt-xp-badge {
    min-height: 40px;
    padding: 4px 12px 4px 5px;
    gap: 6px;
  }
  .tt-xp-badge__star { width: 28px; height: 28px; }
  .tt-xp-badge__level { font-size: 11px; }
  .tt-xp-badge .tt-progress { width: 76px; height: 8px; border-radius: 6px; }
  .tt-xp-badge .tt-dot { width: 16px; height: 16px; top: -5px; right: 0; }

  .tt-map-currency .tt-currency-pill {
    min-height: 38px;
    padding: 3px 15px 3px 6px;
    gap: 5px;
    font-size: 15px;
  }
  .tt-map-currency .tt-currency-pill__icon,
  .tt-map-currency .tt-currency-pill__icon svg { width: 24px; height: 24px; }
  .tt-map-plus {
    width: 28px;
    height: 28px;
    margin-left: 3px;
  }
  .tt-map-plus svg { width: 13px; height: 13px; }

  .tt-map-left,
  .tt-map-right { gap: 3px; padding: 2px 0 1px; }
  .tt-map-rail-group { gap: 12px; }
  .tt-map-side-btn,
  .tt-map-chest,
  .tt-map-hangar-btn { --tt-prop-art-size: 76px; }
  .tt-map-side-btn .tt-dot,
  .tt-map-chest .tt-dot,
  .tt-map-hangar-btn .tt-dot { width: 16px; height: 16px; top: -1px; right: 1px; }
  .tt-map-daily .floating-prop-btn__art { animation: none; }
  .tt-map-side-btn .floating-prop-btn__plate,
  .tt-map-chest .floating-prop-btn__plate,
  .tt-map-hangar-btn .floating-prop-btn__plate {
    margin-top: -11px;
    padding: 2px 7px 3px;
  }
  .tt-map-missions .floating-prop-btn__plate { gap: 4px; padding: 2px 5px 2px 7px; }
  .tt-map-tile__label { font-size: 10px; letter-spacing: 0.02em; }
  .tt-map-tile__label--big { font-size: 12px; }
  .tt-map-hangar-btn .tt-map-tile__label--big { font-size: 12px; }
  .tt-map-tile__count {
    min-width: 30px;
    padding: 1px 5px;
    font-size: 11px;
  }
  .tt-map-reward__bar { bottom: 11%; height: 8px; border-radius: 6px; }
  .tt-map-chest__count { font-size: 12px; }
  .tt-map-chest__label { font-size: 9px; }

  .tt-map-node { width: 46px; height: 42px; }
  .tt-map-node__num { font-size: 19px; }
  .tt-map-node.is-current { width: 50px; height: 46px; }
  .tt-map-node.is-current .tt-map-node__num { bottom: 3px; font-size: 15px; }
  .tt-map-node__flag {
    top: -14px;
    width: 24px;
    height: 24px;
    margin-left: -12px;
  }
  .tt-map-node__flag svg { width: 24px; height: 24px; }
  .tt-map-node__badge { width: 22px; height: 22px; }
  .tt-map-node__badge svg { width: 13px; height: 13px; }
  .tt-map-node__badge--boss { top: -8px; right: -8px; }
  .tt-map-node__badge--gift { right: -8px; bottom: -8px; }
  .tt-map-node.is-current .tt-map-node__badge--boss {
    top: auto;
    right: auto;
    left: -8px;
    bottom: -8px;
  }
  .tt-map-node.is-current .tt-map-node__badge--gift {
    right: -8px;
    bottom: -8px;
  }
  .tt-map-tank > svg { width: 68px; }
  .tt-map-tank__ring { width: 56px; height: 18px; margin-left: -28px; border-radius: 8px; }
  .tt-map-tank__arrow { width: 22px; margin-bottom: -5px; }

  .tt-map-play-wrap { gap: 4px; }
  .tt-map-streak { padding: 2px 8px; font-size: 11px; }
  .tt-map-streak__icon svg { width: 13px; height: 13px; }
  .tt-map-streak__mult { font-size: 10px; }
  .tt-map-play.tt-btn {
    min-height: 72px;
    padding: 8px 4px;
    border-radius: 12px;
    gap: 3px;
    font-size: 47px;
    letter-spacing: 0.01em;
  }
  .tt-map-play .tt-btn__icon svg { width: 32px; height: 32px; }
  .tt-map-play.is-complete {
    gap: 0;
    padding: 8px 2px;
    font-size: clamp(17px, 2.49vw, 21px);
    letter-spacing: 0;
  }

  .tt-map-teasers {
    left: calc(var(--tt-map-rail-left) + 8px);
    right: calc(var(--tt-map-rail-right) + 8px);
    bottom: 5px;
    gap: 6px;
  }
  .tt-map-teaser {
    gap: 6px;
    padding: 5px 8px 5px 6px;
    border-radius: 12px;
    box-shadow: 0 3px 8px rgba(0, 0, 0, 0.3);
  }
  .tt-map-teaser__lock { width: 32px; height: 32px; }
  .tt-map-teaser__lock svg { width: 17px; height: 17px; }
  .tt-map-teaser__info { gap: 2px; }
  .tt-map-teaser__count { font-size: 15px; }
  .tt-map-teaser__kicker { font-size: 11px; }
  .tt-map-teaser__title { font-size: 12px; }
  .tt-map-teaser .tt-progress { height: 5px; margin-top: 1px; border-radius: 6px; }

  .tt-map-hint {
    top: 4px;
    padding: 6px 11px;
    border-radius: 10px;
    font-size: 12px;
  }
}

/* --- Узкий портрет (включая 360px): компактная верхняя панель в одну строку - */

@media (max-width: 640px) and (min-height: 481px) {
  .tt-map-topbar { gap: 2px; padding: 0 2px; }
  .tt-map-topbar__left,
  .tt-map-topbar__right { gap: 2px; }
  .tt-map-settings.tt-btn,
  .tt-map-sound.tt-btn {
    width: 44px;
    min-height: 44px;
    height: 44px;
    border-radius: 10px;
  }
  .tt-map-settings .tt-btn__icon svg,
  .tt-map-sound .tt-btn__icon svg { width: 22px; height: 22px; }
  .tt-xp-badge {
    min-height: 40px;
    padding: 3px 5px 3px 3px;
    gap: 4px;
  }
  .tt-xp-badge__star { width: 28px; height: 28px; }
  .tt-xp-badge__level { font-size: 11px; }
  .tt-xp-badge .tt-progress { width: 32px; height: 8px; border-radius: 6px; }
  .tt-xp-badge .tt-dot { width: 16px; height: 16px; top: -5px; right: -2px; }

  .tt-map-currency .tt-currency-pill {
    min-height: 36px;
    padding: 2px 7px 2px 4px;
    gap: 3px;
    font-size: 12px;
  }
  .tt-map-currency .tt-currency-pill__icon,
  .tt-map-currency .tt-currency-pill__icon svg { width: 22px; height: 22px; }
  .tt-map-plus {
    width: 22px;
    height: 22px;
    margin-left: -7px;
  }
  .tt-map-plus svg { width: 12px; height: 12px; }

  /* Боковые колонки на узком экране: помещаются в узкие рельсы без обрезки. */
  .tt-map-rail-group { gap: 22px; }
  .tt-map-side-btn { --tt-prop-art-size: clamp(88px, 24vw, 104px); }
  .tt-map-chest,
  .tt-map-hangar-btn { --tt-prop-art-size: clamp(92px, 26vw, 108px); }
  .tt-map-side-btn .floating-prop-btn__plate,
  .tt-map-chest .floating-prop-btn__plate,
  .tt-map-hangar-btn .floating-prop-btn__plate {
    margin-top: -12px;
    padding: 3px 7px 4px;
  }
  .tt-map-missions .floating-prop-btn__plate { gap: 4px; padding: 3px 5px 3px 7px; }
  .tt-map-hangar-btn .floating-prop-btn__plate { padding: 3px 10px 5px; }
  .tt-map-tile__label { font-size: clamp(11.5px, 3.3vw, 12.5px); letter-spacing: 0.02em; }
  .tt-map-hangar-btn .tt-map-tile__label--big { font-size: 20px; letter-spacing: 0.03em; }
  .tt-map-tile__count {
    min-width: 34px;
    padding: 1px 5px;
    font-size: 14px;
  }
  .tt-map-chest__count { font-size: 20px; }
  .tt-map-chest__label { font-size: 13px; }
  .tt-map-reward__bar { height: 11px; }

  /* Крупный номер уровня (62px) остаётся в узком рельсе даже двузначным. */
  .tt-map-play.tt-btn {
    padding: 10px 1px;
    gap: 0;
    font-size: 62px;
    letter-spacing: 0;
  }
  .tt-map-play .tt-btn__icon svg { width: 24px; height: 24px; }
  .tt-map-play.is-complete {
    padding: 10px 2px;
    font-size: 18px;
  }
}

/* --- Десктоп: крупнее акценты ---------------------------------------------- */

@media (min-width: 1280px) and (min-height: 720px) {
  .tt-map-screen {
    --tt-map-rail-left: clamp(184px, 14vw, 212px);
    --tt-map-rail-right: clamp(188px, 15vw, 220px);
    border-radius: 14px;
  }
  .tt-map-left,
  .tt-map-right { gap: 12px; padding: 8px 0 4px; }
  .tt-map-settings.tt-btn,
  .tt-map-sound.tt-btn {
    width: 56px;
    min-height: 56px;
    height: 56px;
    border-radius: 10px;
  }
  .tt-map-settings .tt-btn__icon svg,
  .tt-map-sound .tt-btn__icon svg { width: 28px; height: 28px; }
  .tt-xp-badge {
    min-height: 56px;
    padding: 4px 18px 4px 8px;
    gap: 12px;
  }
  .tt-xp-badge__star { width: 46px; height: 46px; }
  .tt-xp-badge__level { font-size: 18px; }
  .tt-xp-badge .tt-progress { width: 148px; height: 12px; border-radius: 6px; }
  .tt-map-currency .tt-currency-pill {
    min-height: 52px;
    padding: 5px 18px 5px 9px;
    gap: 9px;
    font-size: 22px;
  }
  .tt-map-currency .tt-currency-pill__icon,
  .tt-map-currency .tt-currency-pill__icon svg { width: 36px; height: 36px; }
  .tt-map-plus { width: 36px; height: 36px; margin-left: 4px; }
  .tt-map-plus svg { width: 18px; height: 18px; }

  .tt-map-side-btn { --tt-prop-art-size: 108px; }
  .tt-map-chest,
  .tt-map-hangar-btn { --tt-prop-art-size: 112px; }
  .tt-map-side-btn .tt-dot,
  .tt-map-chest .tt-dot,
  .tt-map-hangar-btn .tt-dot { width: 24px; height: 24px; }
  .tt-map-side-btn .floating-prop-btn__plate,
  .tt-map-chest .floating-prop-btn__plate,
  .tt-map-hangar-btn .floating-prop-btn__plate { padding: 6px 12px 8px; }
  .tt-map-missions .floating-prop-btn__plate { gap: 8px; padding: 5px 10px 5px 13px; }
  .tt-map-hangar-btn .floating-prop-btn__plate { padding: 6px 16px 8px; }
  .tt-map-tile__label { font-size: 18px; }
  .tt-map-tile__label--big { font-size: 18px; }
  .tt-map-hangar-btn .tt-map-tile__label--big { font-size: 24px; }
  .tt-map-tile__count { font-size: 20px; min-width: 50px; }
  .tt-map-reward__bar { height: 14px; }
  .tt-map-chest__count { font-size: 24px; }
  .tt-map-chest__label { font-size: 15px; }
  .tt-xp-badge .tt-dot { width: 22px; height: 22px; }
  .tt-map-play.tt-btn {
    min-height: 124px;
    padding: 12px 8px;
    gap: 6px;
    font-size: 75px;
    letter-spacing: 0.01em;
    border-radius: 12px;
  }
  .tt-map-play .tt-btn__icon svg {
    width: clamp(50px, 4.5vw, 62px);
    height: clamp(50px, 4.5vw, 62px);
  }
  .tt-map-play.is-complete {
    padding: 12px 2px;
    font-size: clamp(24px, 2.35vw, 31px);
    letter-spacing: 0;
  }
  .tt-map-teaser { max-width: 310px; padding: 10px 14px 10px 11px; gap: 12px; }
  .tt-map-teaser__lock { width: 50px; height: 50px; }
  .tt-map-teaser__lock svg { width: 26px; height: 26px; }
  .tt-map-teaser__count { font-size: 23px; }
  .tt-map-teaser__kicker { font-size: 15px; }
  .tt-map-teaser__title { font-size: 18px; }
  .tt-map-teaser .tt-progress { height: 9px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-map-tank { animation: none; }
  .tt-map-tank__arrow { animation: none; }
  .tt-map-tank__ring {
    animation: none;
    opacity: 0.45;
    transform: scale(0.9);
  }
  .tt-map-daily .floating-prop-btn__art,
  .tt-map-chest.is-ready .floating-prop-btn__art,
  .tt-map-chest.is-ready .tt-map-reward__art::before {
    animation: none;
  }
  .tt-map-chest.is-ready .floating-prop-btn__art {
    filter:
      drop-shadow(0 0 10px rgba(253, 224, 71, 0.55))
      drop-shadow(0 6px 10px rgba(0, 0, 0, 0.45));
  }
  .tt-map-hint {
    transition: none;
    transform: none;
  }
  .tt-map-node,
  .tt-xp-badge,
  .tt-map-side-btn,
  .tt-map-chest,
  .tt-map-plus,
  .tt-map-reward__fill {
    transition: none;
  }
}
`;

function ensureCampaignMapStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CAMPAIGN_MAP_CSS;
  document.head.append(style);
}

// --- Уникальные id для inline-SVG (градиенты/стрелка) -----------------------

let mapUidSeq = 0;

function nextMapUid(): string {
  mapUidSeq += 1;
  return `tt-map${mapUidSeq}`;
}

// --- Детерминированный генератор фонового ландшафта -------------------------

interface LandscapePalette {
  dark: string;
  mid: string;
  light: string;
  trunk: string;
}

const GREEN_PALETTE: LandscapePalette = {
  dark: '#1b6b3c',
  mid: '#2f9e4f',
  light: '#8be36a',
  trunk: '#6b4423',
};

const PURPLE_PALETTE: LandscapePalette = {
  dark: '#351a7a',
  mid: '#6d28d9',
  light: '#d8b4fe',
  trunk: '#281455',
};

const PURPLE_BIOME_START_X = 1120;

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function rangeValue(rand: () => number, min: number, max: number): number {
  return min + (max - min) * rand();
}

function treeMarkup(x: number, y: number, scale: number, palette: LandscapePalette): string {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})">
    <ellipse cx="0" cy="6" rx="30" ry="9" fill="#0b1f1a" opacity="0.28"/>
    <rect x="-4.7" y="-26" width="9.4" height="32" rx="3.6" fill="${palette.trunk}"/>
    <circle cx="-17" cy="-32" r="18" fill="${palette.dark}"/>
    <circle cx="16" cy="-30" r="17" fill="${palette.dark}"/>
    <circle cx="0" cy="-44" r="22" fill="${palette.mid}"/>
    <circle cx="-9" cy="-50" r="11" fill="${palette.light}" opacity="0.78"/>
    <circle cx="-19" cy="-27" r="10" fill="${palette.mid}" opacity="0.9"/>
    <circle cx="13" cy="-40" r="9" fill="${palette.light}" opacity="0.32"/>
  </g>`;
}

function bushMarkup(x: number, y: number, scale: number, palette: LandscapePalette): string {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})">
    <ellipse cx="0" cy="8" rx="30" ry="8" fill="#0b1f1a" opacity="0.24"/>
    <circle cx="-16" cy="0" r="15" fill="${palette.dark}"/>
    <circle cx="16" cy="0" r="15" fill="${palette.dark}"/>
    <circle cx="0" cy="-8" r="18" fill="${palette.mid}"/>
    <circle cx="-6" cy="-12" r="8" fill="${palette.light}" opacity="0.58"/>
    <circle cx="10" cy="-2" r="7" fill="${palette.light}" opacity="0.3"/>
  </g>`;
}

function craterMarkup(
  x: number,
  y: number,
  scale: number,
  outer: string,
  inner: string,
  rim: string,
): string {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})">
    <ellipse cx="0" cy="4" rx="42" ry="22" fill="${outer}"/>
    <ellipse cx="0" cy="0" rx="36" ry="18" fill="${inner}"/>
    <ellipse cx="0" cy="-2" rx="28" ry="12" fill="#10261c" opacity="0.55"/>
    <path d="M-34 0 A36 18 0 0 1 34 0" fill="none" stroke="${rim}" stroke-width="3.4" stroke-linecap="round" opacity="0.55"/>
    <path d="M-20 12 A36 18 0 0 0 20 12" fill="none" stroke="#0a1a14" stroke-width="3" stroke-linecap="round" opacity="0.45"/>
  </g>`;
}

function rockMarkup(x: number, y: number, scale: number): string {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})">
    <ellipse cx="0" cy="9" rx="22" ry="7" fill="#0b1f1a" opacity="0.25"/>
    <path d="M-17 6 L-12 -10 L2 -17 L16 -9 L19 6 Z" fill="#64748b"/>
    <path d="M-12 -10 L2 -17 L16 -9 L3 -5 Z" fill="#cbd5e1" opacity="0.75"/>
    <path d="M-17 6 L3 1 L19 6 L3 10 Z" fill="#334155" opacity="0.7"/>
  </g>`;
}

function crystalMarkup(x: number, y: number, scale: number): string {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})">
    <ellipse cx="0" cy="10" rx="24" ry="7" fill="#160a38" opacity="0.35"/>
    <path d="M-16 8 L-13 -14 L-5 -24 L2 -10 L1 8 Z" fill="#7c3aed"/>
    <path d="M-13 -14 L-5 -24 L-1 -12 L-8 -6 Z" fill="#e9d5ff" opacity="0.85"/>
    <path d="M0 8 L4 -8 L12 -18 L18 -2 L16 8 Z" fill="#a855f7"/>
    <path d="M12 -18 L18 -2 L14 -1 L9 -10 Z" fill="#f5d0fe" opacity="0.8"/>
    <path d="M-18 8 L-10 -2 L-6 8 Z" fill="#c084fc" opacity="0.75"/>
  </g>`;
}

function grassMarkup(x: number, y: number, scale: number, color: string): string {
  return `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})" d="M0 0 C-2 -8 -7 -11 -10 -12 C-6 -8 -4 -4 -4 0 M0 0 C0 -9 2 -14 5 -17 C4 -11 4 -5 4 0 M0 0 C3 -7 8 -9 12 -9 C8 -5 6 -2 5 0" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" opacity="0.58"/>`;
}

// Полноэкранный иллюстрированный ландшафт: слоистые зелёные холмы/уступы,
// деревья, кусты, кратеры и плавный переход справа в фиолетовый биом.
function buildLandscapeSvg(uid: string): string {
  const rand = createSeededRandom(20261222);
  const decor: string[] = [];

  for (let index = 0; index < 18; index += 1) {
    const x = rangeValue(rand, 30, 1570);
    const y = rangeValue(rand, 110, 820);
    const palette = x > PURPLE_BIOME_START_X ? PURPLE_PALETTE : GREEN_PALETTE;
    decor.push(treeMarkup(x, y, rangeValue(rand, 0.62, 1.12), palette));
  }
  for (let index = 0; index < 22; index += 1) {
    const x = rangeValue(rand, 20, 1580);
    const y = rangeValue(rand, 90, 870);
    const palette = x > PURPLE_BIOME_START_X ? PURPLE_PALETTE : GREEN_PALETTE;
    decor.push(bushMarkup(x, y, rangeValue(rand, 0.65, 1.15), palette));
  }
  for (let index = 0; index < 8; index += 1) {
    const x = rangeValue(rand, 80, 1520);
    const y = rangeValue(rand, 120, 820);
    const purple = x > PURPLE_BIOME_START_X;
    decor.push(
      craterMarkup(
        x,
        y,
        rangeValue(rand, 0.7, 1.15),
        purple ? '#4c2a86' : '#2f6b3d',
        purple ? '#2a1659' : '#1d4f2c',
        purple ? '#d8b4fe' : '#a3e635',
      ),
    );
  }
  for (let index = 0; index < 10; index += 1) {
    decor.push(
      rockMarkup(
        rangeValue(rand, 50, 1550),
        rangeValue(rand, 130, 850),
        rangeValue(rand, 0.7, 1.15),
      ),
    );
  }
  for (let index = 0; index < 7; index += 1) {
    decor.push(
      crystalMarkup(
        rangeValue(rand, 1180, 1560),
        rangeValue(rand, 130, 840),
        rangeValue(rand, 0.7, 1.2),
      ),
    );
  }
  for (let index = 0; index < 26; index += 1) {
    const x = rangeValue(rand, 30, 1570);
    decor.push(
      grassMarkup(
        x,
        rangeValue(rand, 100, 870),
        rangeValue(rand, 0.75, 1.25),
        x > PURPLE_BIOME_START_X ? '#c4b5fd' : '#bef264',
      ),
    );
  }

  return `<svg class="tt-map-bg__scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${uid}-base" x1="0" y1="0" x2="1" y2="0.35">
        <stop offset="0" stop-color="#2c8a58"/>
        <stop offset="0.42" stop-color="#3f9e58"/>
        <stop offset="0.62" stop-color="#4b8a67"/>
        <stop offset="0.78" stop-color="#5b45b4"/>
        <stop offset="1" stop-color="#34137a"/>
      </linearGradient>
      <radialGradient id="${uid}-sun" cx="0.16" cy="0.08" r="0.72">
        <stop offset="0" stop-color="#fef08a" stop-opacity="0.5"/>
        <stop offset="0.45" stop-color="#a3e635" stop-opacity="0.16"/>
        <stop offset="1" stop-color="#a3e635" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${uid}-glow" cx="0.92" cy="0.34" r="0.58">
        <stop offset="0" stop-color="#e879f9" stop-opacity="0.4"/>
        <stop offset="0.5" stop-color="#7c3aed" stop-opacity="0.16"/>
        <stop offset="1" stop-color="#7c3aed" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${uid}-far" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#1f6b46"/>
        <stop offset="0.6" stop-color="#2f8a58"/>
        <stop offset="0.8" stop-color="#5d46b0"/>
        <stop offset="1" stop-color="#3b1b82"/>
      </linearGradient>
      <linearGradient id="${uid}-mid" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#278355"/>
        <stop offset="0.58" stop-color="#3d9d5c"/>
        <stop offset="0.8" stop-color="#6d4bc6"/>
        <stop offset="1" stop-color="#4c1d95"/>
      </linearGradient>
      <linearGradient id="${uid}-near" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#1e6f4b"/>
        <stop offset="0.56" stop-color="#2f8b53"/>
        <stop offset="0.78" stop-color="#5236a8"/>
        <stop offset="1" stop-color="#2e1065"/>
      </linearGradient>
      <linearGradient id="${uid}-ledge-green" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7ed957"/>
        <stop offset="0.22" stop-color="#3da45f"/>
        <stop offset="0.72" stop-color="#237a4d"/>
        <stop offset="1" stop-color="#154d35"/>
      </linearGradient>
      <linearGradient id="${uid}-ledge-purple" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#d8b4fe"/>
        <stop offset="0.22" stop-color="#8b5cf6"/>
        <stop offset="0.72" stop-color="#5b21b6"/>
        <stop offset="1" stop-color="#2e1065"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#${uid}-base)"/>
    <rect width="1600" height="900" fill="url(#${uid}-sun)"/>
    <rect width="1600" height="900" fill="url(#${uid}-glow)"/>
    <path d="M0 340 C120 270 250 278 380 320 C520 262 650 270 790 310 C930 248 1080 262 1220 312 C1350 276 1480 286 1600 322 L1600 900 L0 900 Z" fill="url(#${uid}-far)" opacity="0.78"/>
    <path d="M0 470 C140 410 270 420 410 468 C560 404 690 414 830 462 C980 402 1130 414 1280 468 C1400 434 1510 442 1600 470 L1600 900 L0 900 Z" fill="url(#${uid}-mid)" opacity="0.88"/>
    <path d="M60 600 C60 540 120 512 220 504 L420 492 C486 488 532 520 540 574 L550 636 C552 654 540 666 522 666 L104 666 C78 666 60 650 60 626 Z" fill="url(#${uid}-ledge-green)"/>
    <path d="M72 600 C86 552 142 524 222 516 L416 504 C468 500 508 522 528 558 C474 532 410 528 342 534 L168 548 C130 552 96 570 72 600 Z" fill="#ecfccb" opacity="0.28"/>
    <path d="M820 470 C826 426 870 404 944 398 L1100 386 C1150 382 1188 406 1198 448 L1204 500 C1206 514 1198 524 1182 524 L860 524 C836 524 818 508 818 486 Z" fill="url(#${uid}-ledge-green)"/>
    <path d="M834 466 C846 430 886 412 950 406 L1098 394 C1140 391 1170 410 1184 440 C1134 418 1080 414 1020 420 L884 432 C860 436 844 448 834 466 Z" fill="#ecfccb" opacity="0.26"/>
    <path d="M1150 640 C1150 580 1204 550 1300 540 L1508 524 C1570 520 1612 550 1622 606 L1634 664 C1638 680 1626 694 1608 694 L1196 694 C1168 694 1150 676 1150 652 Z" fill="url(#${uid}-ledge-purple)"/>
    <path d="M1166 636 C1180 592 1232 564 1308 556 L1508 540 C1554 536 1588 552 1604 584 C1548 560 1480 558 1410 564 L1280 576 C1228 580 1190 598 1166 636 Z" fill="#f5d0fe" opacity="0.24"/>
    <path d="M1318 260 C1328 208 1376 180 1450 172 L1612 156 L1660 156 L1660 316 L1358 316 C1332 316 1316 298 1318 272 Z" fill="url(#${uid}-ledge-purple)" opacity="0.92"/>
    <path d="M0 820 C160 760 320 772 480 820 C660 772 820 780 980 822 C1160 780 1340 792 1600 830 L1600 900 L0 900 Z" fill="url(#${uid}-near)" opacity="0.9"/>
    ${decor.join('')}
  </svg>`;
}

function buildArrowSvg(uid: string): string {
  return `<svg class="tt-map-arrow" viewBox="0 0 48 44" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${uid}-arrow" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ecfccb"/>
        <stop offset="0.42" stop-color="#a3e635"/>
        <stop offset="0.78" stop-color="#65a30d"/>
        <stop offset="1" stop-color="#3f6212"/>
      </linearGradient>
    </defs>
    <path d="M14 5h20v13h10L24 40 4 18h10z" fill="#365314" opacity="0.6" transform="translate(0 3)"/>
    <path d="M14 5h20v13h10L24 40 4 18h10z" fill="url(#${uid}-arrow)" stroke="#365314" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M17.5 9.5h13" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.8"/>
    <path d="M12 21.5H8.5L22.5 35" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.45"/>
  </svg>`;
}

// --- Утилиты карты -----------------------------------------------------------

interface MapPoint {
  x: number;
  y: number;
}

interface CampaignView {
  currentLevel: number;
  allCompleted: boolean;
}

interface TeaserHandle {
  element: HTMLElement;
  countEl: HTMLElement;
  fillEl: HTMLElement;
}

interface SeenMapState {
  store: object;
  currentLevel: number;
  maxCompletedLevel: number;
}

// Запоминаем последнее состояние карты между размонтированием/монтированием,
// чтобы после победы в бою (экран перемонтируется) танк переехал на новый узел.
let lastSeenMapState: SeenMapState | null = null;
let pendingTravel: { store: object; fromLevel: number } | null = null;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function resolveCampaignView(progress: GameProgress): CampaignView {
  const allCompleted = progress.maxCompletedLevel >= CAMPAIGN_TOTAL_LEVELS;
  const rawLevel = Number.isFinite(progress.currentCampaignLevel)
    ? Math.floor(progress.currentCampaignLevel)
    : 1;
  const currentLevel = clamp(
    allCompleted ? CAMPAIGN_TOTAL_LEVELS : rawLevel,
    1,
    CAMPAIGN_TOTAL_LEVELS,
  );
  return { currentLevel, allCompleted };
}

function computePoints(width: number, leftReserve: number, rightReserve: number): MapPoint[] {
  const safeWidth = width > 0 ? width : 360;
  const fallbackReserve = safeWidth * 0.2;
  const usableLeft = clamp(
    Math.max(leftReserve, fallbackReserve),
    MAP_NODE_EDGE_MARGIN,
    safeWidth - MAP_NODE_EDGE_MARGIN,
  );
  const usableRight = clamp(
    safeWidth - Math.max(rightReserve, fallbackReserve),
    usableLeft,
    safeWidth - MAP_NODE_EDGE_MARGIN,
  );
  const centerX = (usableLeft + usableRight) / 2;
  const maxAmplitude = Math.max(0, (usableRight - usableLeft) / 2 - 34);
  const amplitude = Math.min(safeWidth * MAP_X_AMPLITUDE_RATIO, maxAmplitude);
  const points: MapPoint[] = [];
  for (let index = 0; index < CAMPAIGN_TOTAL_LEVELS; index += 1) {
    const x = centerX + amplitude * Math.sin(index * MAP_X_WAVE_FREQUENCY);
    const y = MAP_PADDING_TOP + index * MAP_ROW_SPACING;
    points.push({
      x: clamp(x, MAP_NODE_EDGE_MARGIN, safeWidth - MAP_NODE_EDGE_MARGIN),
      y,
    });
  }
  return points;
}

// Сглаженная кривая Catmull-Rom -> кубические Безье через центры узлов.
function buildSmoothPath(points: readonly MapPoint[]): string {
  const first = points[0];
  if (!first) {
    return '';
  }
  const parts: string[] = [`M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`];
  for (let index = 0; index < points.length - 1; index += 1) {
    const prev = points[index - 1] ?? points[index];
    const start = points[index];
    const end = points[index + 1];
    const next = points[index + 2] ?? end;
    if (!prev || !start || !end || !next) {
      continue;
    }
    const c1x = start.x + (end.x - prev.x) / 6;
    const c1y = start.y + (end.y - prev.y) / 6;
    const c2x = end.x - (next.x - start.x) / 6;
    const c2y = end.y - (next.y - start.y) / 6;
    parts.push(
      `C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
    );
  }
  return parts.join(' ');
}

// Точка на участке дороги (та же кубическая кривая, что и в buildSmoothPath).
function sampleRoadPoint(
  points: readonly MapPoint[],
  fromIndex: number,
  toIndex: number,
  t: number,
): MapPoint {
  const fromPoint = points[fromIndex];
  if (!fromPoint) {
    return { x: 0, y: 0 };
  }
  const toPoint = points[toIndex];
  if (!toPoint || fromIndex === toIndex) {
    return fromPoint;
  }
  if (toIndex < fromIndex) {
    return {
      x: fromPoint.x + (toPoint.x - fromPoint.x) * t,
      y: fromPoint.y + (toPoint.y - fromPoint.y) * t,
    };
  }
  const steps = toIndex - fromIndex;
  const scaled = t * steps;
  const segment = Math.min(steps - 1, Math.floor(scaled));
  const localT = clamp(scaled - segment, 0, 1);
  const startIndex = fromIndex + segment;
  const start = points[startIndex];
  const end = points[startIndex + 1];
  if (!start || !end) {
    return fromPoint;
  }
  const prev = points[startIndex - 1] ?? start;
  const next = points[startIndex + 2] ?? end;
  const c1x = start.x + (end.x - prev.x) / 6;
  const c1y = start.y + (end.y - prev.y) / 6;
  const c2x = end.x - (next.x - start.x) / 6;
  const c2y = end.y - (next.y - start.y) / 6;
  const u = 1 - localT;
  const x =
    u * u * u * start.x +
    3 * u * u * localT * c1x +
    3 * u * localT * localT * c2x +
    localT * localT * localT * end.x;
  const y =
    u * u * u * start.y +
    3 * u * u * localT * c1y +
    3 * u * localT * localT * c2y +
    localT * localT * localT * end.y;
  return { x, y };
}

function countUnlockedTanks(progress: GameProgress): number {
  let count = 0;
  for (const tank of Object.values(progress.tanks)) {
    if (tank.unlocked) {
      count += 1;
    }
  }
  return count;
}

function winsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  let ruWord = 'побед';
  if (mod10 === 1 && mod100 !== 11) {
    ruWord = 'победа';
  } else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    ruWord = 'победы';
  }
  const enWord = count === 1 ? 'win' : 'wins';
  return tr(ruWord, enWord);
}

function resolveGoldenSkin(progress: GameProgress): boolean {
  try {
    return getBattleModifiers(progress).goldenSkin;
  } catch (error) {
    console.error('[CampaignMap] getBattleModifiers failed', error);
    return false;
  }
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  ensureCampaignMapStyles();
  const uid = nextMapUid();
  const roadGradId = `${uid}-road`;

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let lastSoundMuted = ctx.store.getState().settings.soundMuted;
  let view: CampaignView = resolveCampaignView(lastProgress);
  let mapSignature = '';
  let points: MapPoint[] = computePoints(320, 70, 70);
  let nodeButtons: HTMLButtonElement[] = [];
  let tankMarker: HTMLElement | null = null;
  let hintTimer: number | null = null;
  let scrollRaf: number | null = null;
  let travelRaf: number | null = null;
  let travelToken = 0;
  let resizeObserver: ResizeObserver | null = null;

  // --- Верхняя панель: настройки, звезда/XP, валюты -------------------------

  const settingsButton = createButton3D({
    label: '',
    scheme: 'neutral',
    size: 'md',
    icon: 'settings',
    className: 'tt-map-settings',
    onClick: () => {
      if (!destroyed) {
        ctx.openSettings();
      }
    },
  });
  settingsButton.element.setAttribute('aria-label', tr('Настройки', 'Settings'));
  settingsButton.element.title = tr('Настройки', 'Settings');

  const soundButton = createButton3D({
    label: '',
    scheme: 'neutral',
    size: 'md',
    icon: 'sound-on',
    className: 'tt-map-sound',
    onClick: () => {
      if (destroyed) {
        return;
      }
      const muted = ctx.store.getState().settings.soundMuted;
      ctx.store.updateSettings({ soundMuted: !muted });
    },
  });

  function renderSoundButton(muted: boolean): void {
    const label = muted
      ? tr('Включить звук', 'Unmute sound')
      : tr('Выключить звук', 'Mute sound');
    soundButton.element.setAttribute('aria-label', label);
    soundButton.element.title = label;
    soundButton.element.setAttribute('aria-pressed', String(muted));
    soundButton.element.classList.toggle('is-muted', muted);
    const iconWrap = soundButton.element.querySelector<HTMLElement>('.tt-btn__icon');
    if (iconWrap) {
      clear(iconWrap);
      iconWrap.append(icon(muted ? 'sound-off' : 'sound-on', 20));
    }
  }

  renderSoundButton(lastSoundMuted);

  const xpBadge = el('button', {
    className: 'tt-xp-badge tt-has-dot',
    attrs: { type: 'button' },
    onClick: () => {
      if (!destroyed) {
        ctx.navigate('progress');
      }
    },
  });
  const xpLevelEl = el('span', { className: 'tt-xp-badge__level' });
  const xpStarWrap = el('span', { className: 'tt-xp-badge__star' });
  xpStarWrap.append(icon('star', 34), xpLevelEl);
  const xpBar = el('div', { className: 'tt-progress tt-progress--gold' });
  const xpFill = el('div', { className: 'tt-progress__fill' });
  xpBar.append(xpFill);
  const xpInfo = el('span', { className: 'tt-xp-badge__info' }, xpBar);
  xpBadge.append(xpStarWrap, xpInfo);
  const progressDot = createNotificationDot({ visible: false });
  xpBadge.append(progressDot.element);

  const gemsPill = createCurrencyPill({ kind: 'gems', value: lastProgress.gems });
  const coinsPill = createCurrencyPill({ kind: 'coins', value: lastProgress.coins });

  const gemsPlus = el(
    'button',
    {
      className: 'tt-map-plus',
      attrs: {
        type: 'button',
        'aria-label': tr(
          'Пополнить кристаллы. Открыть магазин',
          'Top up crystals. Open shop',
        ),
        title: tr('В магазин за кристаллами', 'Get crystals in shop'),
      },
      onClick: () => {
        if (!destroyed) {
          ctx.navigate('shop');
        }
      },
    },
    icon('plus', 16),
  );
  const coinsPlus = el(
    'button',
    {
      className: 'tt-map-plus',
      attrs: {
        type: 'button',
        'aria-label': tr('Пополнить монеты. Открыть магазин', 'Top up coins. Open shop'),
        title: tr('В магазин за монетами', 'Get coins in shop'),
      },
      onClick: () => {
        if (!destroyed) {
          ctx.navigate('shop');
        }
      },
    },
    icon('plus', 16),
  );
  const gemsControl = el(
    'div',
    { className: 'tt-map-currency tt-map-currency--gems' },
    gemsPill.element,
    gemsPlus,
  );
  const coinsControl = el(
    'div',
    { className: 'tt-map-currency tt-map-currency--coins' },
    coinsPill.element,
    coinsPlus,
  );

  const topbar = el(
    'header',
    { className: 'tt-topbar tt-map-topbar' },
    el(
      'div',
      { className: 'tt-map-topbar__left' },
      soundButton.element,
      settingsButton.element,
      xpBadge,
    ),
    el('div', { className: 'tt-map-topbar__right' }, gemsControl, coinsControl),
  );

  // --- Левый край: ежедневный подарок, миссии, магазин -----------------------
  // Frameless-кнопки: крупная многоцветная SVG-иллюстрация + тёмная плашка снизу.

  const dailyDot = createNotificationDot({ visible: false });
  const dailyArt = el('span', {
    className: 'floating-prop-btn__art',
    attrs: { 'aria-hidden': 'true' },
    html: dailyGiftArt(`${uid}-gift`),
  });
  dailyArt.append(dailyDot.element);
  const dailyLabel = el(
    'span',
    { className: 'tt-map-tile__label' },
    el('span', { text: tr('Ежедневный', 'Daily') }),
    el('span', { text: tr('подарок', 'gift') }),
  );
  const dailyButton = el(
    'button',
    {
      className: 'tt-map-side-btn tt-map-daily floating-prop-btn tt-has-dot',
      attrs: {
        type: 'button',
        'aria-label': tr(
          'Ежедневный подарок. Открыть календарь входа',
          'Daily gift. Open login calendar',
        ),
        title: tr('Ежедневный подарок', 'Daily gift'),
      },
      onClick: () => {
        if (!destroyed) {
          ctx.navigate('missions');
        }
      },
    },
    dailyArt,
    el('span', { className: 'floating-prop-btn__plate' }, dailyLabel),
  );

  const missionsDot = createNotificationDot({ visible: false });
  const missionsCountEl = el('span', { className: 'tt-map-tile__count', text: '0/3' });
  const missionsArt = el('span', {
    className: 'floating-prop-btn__art',
    attrs: { 'aria-hidden': 'true' },
    html: missionsTabletArt(`${uid}-tablet`),
  });
  missionsArt.append(missionsDot.element);
  const missionsButton = el(
    'button',
    {
      className: 'tt-map-side-btn tt-map-missions floating-prop-btn tt-has-dot',
      attrs: {
        type: 'button',
        'aria-label': tr('Миссии', 'Missions'),
        title: tr('Ежедневные миссии', 'Daily missions'),
      },
      onClick: () => {
        if (!destroyed) {
          ctx.navigate('missions');
        }
      },
    },
    missionsArt,
    el(
      'span',
      { className: 'floating-prop-btn__plate' },
      el('span', { className: 'tt-map-tile__label', text: tr('Миссии', 'Missions') }),
      missionsCountEl,
    ),
  );

  const shopDot = createNotificationDot({ visible: false });
  const shopArt = el('span', {
    className: 'floating-prop-btn__art',
    attrs: { 'aria-hidden': 'true' },
    html: shopTentArt(`${uid}-tent`),
  });
  shopArt.append(shopDot.element);
  const shopButton = el(
    'button',
    {
      className: 'tt-map-side-btn tt-map-shop floating-prop-btn tt-has-dot',
      attrs: {
        type: 'button',
        'aria-label': tr('Магазин. Открыть витрину карточек', 'Shop. Open card showcase'),
        title: tr('Магазин', 'Shop'),
      },
      onClick: () => {
        if (!destroyed) {
          ctx.navigate('shop');
        }
      },
    },
    shopArt,
    el(
      'span',
      { className: 'floating-prop-btn__plate' },
      el('span', {
        className: 'tt-map-tile__label tt-map-tile__label--big',
        text: tr('Магазин', 'Shop'),
      }),
    ),
  );

  const leftGroup = el(
    'div',
    { className: 'tt-map-rail-group tt-map-left-group' },
    dailyButton,
    missionsButton,
  );
  const leftRail = el(
    'aside',
    {
      className: 'tt-map-left',
      attrs: { 'aria-label': tr('Ежедневные активности и магазин', 'Daily activities and shop') },
    },
    leftGroup,
    shopButton,
  );

  // --- Правый край: награда, ангар, серия побед и запуск боя ----------------

  // «Награда 1/4»: подарок + стопка монет, красная полоска прогресса поверх низа иллюстрации.
  const chestFill = el('span', { className: 'tt-map-reward__fill' });
  const chestBar = el('span', { className: 'tt-map-reward__bar' });
  chestBar.append(chestFill);
  const chestArt = el('span', {
    className: 'floating-prop-btn__art tt-map-reward__art',
    attrs: { 'aria-hidden': 'true' },
    html: rewardChestArt(`${uid}-reward`),
  });
  chestArt.append(chestBar);
  const chestCountEl = el('span', { className: 'tt-map-chest__count', text: '0/4' });
  const chestLabelEl = el('span', {
    className: 'tt-map-chest__label',
    text: tr('Награда!', 'Reward!'),
  });
  const chestButton = el(
    'button',
    {
      className: 'tt-map-chest floating-prop-btn',
      attrs: { type: 'button' },
      onClick: () => handleChestClick(),
    },
    chestArt,
    el('span', { className: 'floating-prop-btn__plate' }, chestCountEl, chestLabelEl),
  );

  // «Ангар»: крупный силуэт танка в золотом лавровом венке.
  const hangarDot = createNotificationDot({ visible: false });
  const hangarArt = el('span', {
    className: 'floating-prop-btn__art',
    attrs: { 'aria-hidden': 'true' },
    html: hangarWreathArt(`${uid}-hangar`),
  });
  hangarArt.append(hangarDot.element);
  const hangarButton = el(
    'button',
    {
      className: 'tt-map-hangar-btn floating-prop-btn tt-has-dot',
      attrs: {
        type: 'button',
        'aria-label': tr('Ангар: прокачка танка', 'Hangar: tank upgrades'),
        title: tr('Ангар: прокачка танка', 'Hangar: tank upgrades'),
      },
      onClick: () => {
        if (!destroyed) {
          ctx.navigate('hangar');
        }
      },
    },
    hangarArt,
    el(
      'span',
      { className: 'floating-prop-btn__plate' },
      el('span', {
        className: 'tt-map-tile__label tt-map-tile__label--big',
        text: tr('Ангар', 'Hangar'),
      }),
    ),
  );

  const streakIconWrap = el(
    'span',
    { className: 'tt-map-streak__icon', attrs: { 'aria-hidden': 'true' } },
    icon('fire', 16),
  );
  const streakCountEl = el('span', { text: '0' });
  const streakMultEl = el('span', { className: 'tt-map-streak__mult' });
  const streakEl = el(
    'div',
    { className: 'tt-map-streak', attrs: { 'aria-label': tr('Серия побед', 'Win streak') } },
    streakIconWrap,
    streakCountEl,
    streakMultEl,
  );
  streakEl.hidden = true;

  const playButton = createButton3D({
    label: String(view.currentLevel),
    scheme: 'green',
    size: 'lg',
    icon: 'play',
    className: 'tt-map-play',
    onClick: () => handlePlayClick(),
  });
  const playWrap = el('div', { className: 'tt-map-play-wrap' }, streakEl, playButton.element);

  const rightGroup = el(
    'div',
    { className: 'tt-map-rail-group tt-map-right-group' },
    chestButton,
    hangarButton,
  );
  const rightRail = el(
    'aside',
    {
      className: 'tt-map-right',
      attrs: {
        'aria-label': tr('Награды, ангар и запуск боя', 'Rewards, hangar and battle start'),
      },
    },
    rightGroup,
    playWrap,
  );

  // --- Сцена карты: фон, скролл, дорога, узлы, подсказка ---------------------

  const background = el('div', {
    className: 'tt-map-bg',
    attrs: { 'aria-hidden': 'true' },
  });
  background.innerHTML = `${buildLandscapeSvg(uid)}<div class="tt-map-bg__shade"></div>`;

  const viewport = el('div', {
    className: 'tt-map-viewport',
    attrs: { 'aria-label': tr('Карта кампании', 'Campaign map') },
  });
  const canvas = el('div', {
    className: 'tt-map-canvas',
    style: { height: `${MAP_HEIGHT}px` },
  });

  const roadSvg = document.createElementNS(SVG_NS, 'svg');
  roadSvg.setAttribute('class', 'tt-map-road');
  roadSvg.setAttribute('aria-hidden', 'true');
  roadSvg.setAttribute('focusable', 'false');
  const roadDefs = document.createElementNS(SVG_NS, 'defs');
  roadDefs.innerHTML = `<linearGradient id="${roadGradId}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#d9a262"/>
    <stop offset="0.5" stop-color="#b77b41"/>
    <stop offset="1" stop-color="#8f5b2e"/>
  </linearGradient>`;
  const roadShadow = document.createElementNS(SVG_NS, 'path');
  roadShadow.setAttribute('class', 'tt-map-road__shadow');
  const roadEdge = document.createElementNS(SVG_NS, 'path');
  roadEdge.setAttribute('class', 'tt-map-road__edge');
  const roadBase = document.createElementNS(SVG_NS, 'path');
  roadBase.setAttribute('class', 'tt-map-road__base');
  roadBase.setAttribute('stroke', `url(#${roadGradId})`);
  const roadDash = document.createElementNS(SVG_NS, 'path');
  roadDash.setAttribute('class', 'tt-map-road__dash');
  roadSvg.append(roadDefs, roadShadow, roadEdge, roadBase, roadDash);

  const nodesLayer = el('div', { className: 'tt-map-nodes' });
  canvas.append(roadSvg, nodesLayer);
  viewport.append(canvas);

  const hintEl = el('div', {
    className: 'tt-map-hint',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });

  function createTeaser(
    kicker: string,
    title: string,
    progressClass: string,
  ): TeaserHandle {
    const lockWrap = el(
      'div',
      { className: 'tt-map-teaser__lock', attrs: { 'aria-hidden': 'true' } },
      icon('lock', 22),
    );
    const countEl = el('span', { className: 'tt-map-teaser__count' });
    const kickerEl = el('span', { className: 'tt-map-teaser__kicker', text: kicker });
    const topRow = el('div', { className: 'tt-map-teaser__top' }, countEl, kickerEl);
    const titleEl = el('div', { className: 'tt-map-teaser__title', text: title });
    const bar = el('div', {
      className: `tt-progress${progressClass ? ` ${progressClass}` : ''}`,
    });
    const fillEl = el('div', { className: 'tt-progress__fill' });
    bar.append(fillEl);
    const info = el('div', { className: 'tt-map-teaser__info' }, topRow, titleEl, bar);
    const element = el(
      'div',
      { className: 'tt-map-teaser', attrs: { role: 'note' } },
      lockWrap,
      info,
    );
    return { element, countEl, fillEl };
  }

  const survivalTeaser = createTeaser(
    tr('Бои', 'Battles'),
    tr('Выживание', 'Survival'),
    'tt-progress--gold',
  );
  const tournamentTeaser = createTeaser(tr('Танки', 'Tanks'), tr('Турниры', 'Tournaments'), '');
  const teasersEl = el(
    'div',
    { className: 'tt-map-teasers' },
    survivalTeaser.element,
    tournamentTeaser.element,
  );

  const stage = el(
    'div',
    { className: 'tt-map-stage' },
    viewport,
    leftRail,
    rightRail,
    teasersEl,
    hintEl,
  );

  const root = el(
    'div',
    { className: 'tt-screen tt-map-screen', attrs: { 'data-screen': 'campaign' } },
    background,
    topbar,
    stage,
  );
  container.append(root);

  // --- Логика экрана ---------------------------------------------------------

  function showHint(message: string): void {
    if (destroyed) {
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

  function handlePlayClick(): void {
    if (destroyed) {
      return;
    }
    const current = resolveCampaignView(ctx.store.getState().progress);
    if (current.allCompleted) {
      showHint(
        tr(
          `Кампания пройдена! Все ${CAMPAIGN_TOTAL_LEVELS} уровней покорены.`,
          `Campaign complete! All ${CAMPAIGN_TOTAL_LEVELS} levels conquered.`,
        ),
      );
      return;
    }
    ctx.startBattle();
  }

  function handleChestClick(): void {
    if (destroyed) {
      return;
    }
    const progress = ctx.store.getState().progress;
    const done = clamp(Math.floor(progress.chestWinsProgress), 0, MAP_CHEST_WINS_REQUIRED);
    if (done >= MAP_CHEST_WINS_REQUIRED) {
      ctx.showChestFlow('map');
      return;
    }
    const left = MAP_CHEST_WINS_REQUIRED - done;
    const word = winsWord(left);
    showHint(
      tr(
        `Сундук за победы: осталось ${left} ${word}.`,
        `Wins chest: ${left} ${word} left.`,
      ),
    );
  }

  function handleNodeClick(level: number): void {
    if (destroyed) {
      return;
    }
    const progress = ctx.store.getState().progress;
    const current = resolveCampaignView(progress);
    if (level === current.currentLevel) {
      if (current.allCompleted) {
        showHint(
          tr(
            `Кампания пройдена! Все ${CAMPAIGN_TOTAL_LEVELS} уровней покорены.`,
            `Campaign complete! All ${CAMPAIGN_TOTAL_LEVELS} levels conquered.`,
          ),
        );
        return;
      }
      ctx.startBattle();
      return;
    }
    if (level <= progress.maxCompletedLevel) {
      const record = progress.records[`level_${level}`] ?? 0;
      showHint(
        record > 0
          ? tr(
              `Уровень ${level} пройден. Рекорд урона: ${formatNumber(record)}`,
              `Level ${level} completed. Damage record: ${formatNumber(record)}`,
            )
          : tr(`Уровень ${level} уже пройден.`, `Level ${level} already completed.`),
      );
      return;
    }
    showHint(
      tr(
        `Уровень ${level} закрыт. Сначала пройдите уровень ${current.currentLevel}.`,
        `Level ${level} locked. Complete level ${current.currentLevel} first.`,
      ),
    );
  }

  function describeNode(
    level: number,
    progress: GameProgress,
    current: CampaignView,
  ): string {
    if (level === current.currentLevel) {
      if (current.allCompleted) {
        return tr(`Уровень ${level}: кампания пройдена`, `Level ${level}: campaign complete`);
      }
      if (isBossLevel(level)) {
        return tr(
          `Уровень ${level} (босс) - начать бой`,
          `Level ${level} (boss) - start battle`,
        );
      }
      return tr(`Уровень ${level} - начать бой`, `Level ${level} - start battle`);
    }
    if (level <= progress.maxCompletedLevel) {
      return tr(`Уровень ${level} пройден`, `Level ${level} completed`);
    }
    return tr(`Уровень ${level} закрыт`, `Level ${level} locked`);
  }

  function updateTopbar(progress: GameProgress): void {
    const levelInfo = getPlayerLevelProgress(progress);
    const percent =
      levelInfo.xpForNext > 0 ? clamp((levelInfo.xp / levelInfo.xpForNext) * 100, 0, 100) : 0;
    xpLevelEl.textContent = String(levelInfo.level);
    xpFill.style.width = `${percent.toFixed(1)}%`;
    xpBadge.title = tr(
      `Шкала прогресса - опыт ${formatNumber(levelInfo.xp)} / ${formatNumber(levelInfo.xpForNext)}`,
      `Progress bar - XP ${formatNumber(levelInfo.xp)} / ${formatNumber(levelInfo.xpForNext)}`,
    );
    xpBadge.setAttribute(
      'aria-label',
      tr(
        `Уровень игрока ${levelInfo.level}. Открыть шкалу прогресса`,
        `Player level ${levelInfo.level}. Open progress bar`,
      ),
    );
    progressDot.setVisible(shouldShowProgressBadge(progress));
    gemsPill.setValue(progress.gems);
    coinsPill.setValue(progress.coins);
  }

  function updateBottom(progress: GameProgress, now: number): void {
    const shopReady = shouldShowShopBadge(progress, now);
    shopDot.setVisible(shopReady);
    shopButton.classList.toggle('is-ready', shopReady);
    shopButton.setAttribute(
      'aria-label',
      shopReady
        ? tr('Магазин. Готов бесплатный сундук - открыть', 'Shop. Free chest ready - open')
        : tr('Магазин. Открыть витрину карточек', 'Shop. Open card showcase'),
    );

    const calendarReady = shouldShowCalendarBadge(progress, now);
    dailyDot.setVisible(calendarReady);
    dailyButton.classList.toggle('is-ready', calendarReady);
    dailyButton.setAttribute(
      'aria-label',
      calendarReady
        ? tr(
            'Ежедневный подарок готов. Открыть календарь входа',
            'Daily gift ready. Open login calendar',
          )
        : tr(
            'Ежедневный подарок. Открыть календарь входа',
            'Daily gift. Open login calendar',
          ),
    );

    const summary = getDailyMissionsSummary(progress);
    const missionsTotal = summary.total > 0 ? summary.total : DAILY_MISSIONS_COUNT;
    const missionsCompleted = clamp(summary.completed, 0, missionsTotal);
    const missionsReady = shouldShowMissionsBadge(progress);
    missionsCountEl.textContent = `${missionsCompleted}/${missionsTotal}`;
    missionsDot.setVisible(missionsReady);
    missionsButton.classList.toggle('is-ready', missionsReady);
    const missionsLabel = tr(
      `Миссии: выполнено ${missionsCompleted} из ${missionsTotal}${missionsReady ? '. Есть награды к получению' : ''}`,
      `Missions: ${missionsCompleted} of ${missionsTotal} completed${missionsReady ? '. Rewards available' : ''}`,
    );
    missionsButton.setAttribute('aria-label', missionsLabel);
    missionsButton.title = missionsLabel;

    const survivalDone = clamp(
      Math.floor(progress.maxCompletedLevel),
      0,
      SURVIVAL_LEVELS_REQUIRED,
    );
    survivalTeaser.countEl.textContent = `${survivalDone}/${SURVIVAL_LEVELS_REQUIRED}`;
    survivalTeaser.fillEl.style.width = `${((survivalDone / SURVIVAL_LEVELS_REQUIRED) * 100).toFixed(1)}%`;
    survivalTeaser.element.setAttribute(
      'aria-label',
      tr(
        `Режим Выживание закрыт: бои ${survivalDone} из ${SURVIVAL_LEVELS_REQUIRED}`,
        `Survival mode locked: ${survivalDone} of ${SURVIVAL_LEVELS_REQUIRED} battles`,
      ),
    );
    survivalTeaser.element.title = tr(
      `Выживание откроется позже: ${survivalDone}/${SURVIVAL_LEVELS_REQUIRED}`,
      `Survival unlocks later: ${survivalDone}/${SURVIVAL_LEVELS_REQUIRED}`,
    );

    const unlockedTanks = countUnlockedTanks(progress);
    const tournamentDone = Math.min(unlockedTanks, TOURNAMENT_TANKS_REQUIRED);
    tournamentTeaser.countEl.textContent = `${tournamentDone}/${TOURNAMENT_TANKS_REQUIRED}`;
    tournamentTeaser.fillEl.style.width = `${((tournamentDone / TOURNAMENT_TANKS_REQUIRED) * 100).toFixed(1)}%`;
    tournamentTeaser.element.setAttribute(
      'aria-label',
      tr(
        `Режим Турниры закрыт: танки ${unlockedTanks} из ${TOURNAMENT_TANKS_REQUIRED}`,
        `Tournaments mode locked: ${unlockedTanks} of ${TOURNAMENT_TANKS_REQUIRED} tanks`,
      ),
    );
    tournamentTeaser.element.title = tr(
      `Турниры откроются позже: ${tournamentDone}/${TOURNAMENT_TANKS_REQUIRED}`,
      `Tournaments unlock later: ${tournamentDone}/${TOURNAMENT_TANKS_REQUIRED}`,
    );
  }

  function updateSide(progress: GameProgress): void {
    view = resolveCampaignView(progress);
    const chestDone = clamp(
      Math.floor(progress.chestWinsProgress),
      0,
      MAP_CHEST_WINS_REQUIRED,
    );
    const chestReady = chestDone >= MAP_CHEST_WINS_REQUIRED;
    chestCountEl.textContent = `${chestDone}/${MAP_CHEST_WINS_REQUIRED}`;
    chestFill.style.width = `${((chestDone / MAP_CHEST_WINS_REQUIRED) * 100).toFixed(1)}%`;
    chestButton.classList.toggle('is-ready', chestReady);
    chestButton.setAttribute(
      'aria-label',
      chestReady
        ? tr(
            `Сундук за победы готов: ${chestDone}/${MAP_CHEST_WINS_REQUIRED}. Открыть`,
            `Wins chest ready: ${chestDone}/${MAP_CHEST_WINS_REQUIRED}. Open`,
          )
        : tr(
            `Сундук за победы: ${chestDone}/${MAP_CHEST_WINS_REQUIRED}`,
            `Wins chest: ${chestDone}/${MAP_CHEST_WINS_REQUIRED}`,
          ),
    );
    chestButton.title = chestReady
      ? tr('Сундук за победы готов - открыть!', 'Wins chest ready - open!')
      : tr(
          `Сундук за победы: выиграйте ${MAP_CHEST_WINS_REQUIRED} боя`,
          `Wins chest: win ${MAP_CHEST_WINS_REQUIRED} battles`,
        );

    const hangarReady = shouldShowHangarBadge(progress);
    hangarDot.setVisible(hangarReady);
    hangarButton.setAttribute(
      'aria-label',
      hangarReady
        ? tr('Ангар: есть доступное улучшение', 'Hangar: upgrade available')
        : tr('Ангар: прокачка танка', 'Hangar: tank upgrades'),
    );

    if (view.allCompleted) {
      playButton.setDisabled(true);
      playButton.setLabel(tr('Пройдено', 'Completed'));
      playButton.element.classList.add('is-complete');
      playButton.element.classList.remove('btn-sheen');
      playButton.element.title = tr('Кампания пройдена', 'Campaign complete');
      playButton.element.setAttribute('aria-label', tr('Кампания пройдена', 'Campaign complete'));
    } else {
      playButton.setDisabled(false);
      playButton.setLabel(String(view.currentLevel));
      playButton.element.classList.remove('is-complete');
      playButton.element.classList.add('btn-sheen');
      const playTitle = tr(
        `Начать бой: уровень ${view.currentLevel}`,
        `Start battle: level ${view.currentLevel}`,
      );
      playButton.element.title = playTitle;
      playButton.element.setAttribute('aria-label', playTitle);
    }

    const streak = Math.max(0, Math.floor(progress.winStreak));
    streakEl.hidden = streak <= 0;
    if (streak > 0) {
      const multiplier = getWinStreakMultiplier(progress);
      streakCountEl.textContent = String(streak);
      streakMultEl.textContent = multiplier > 1 ? `x${multiplier}` : '';
      streakMultEl.hidden = multiplier <= 1;
      const streakTitle =
        multiplier > 1
          ? tr(
              `Серия побед: ${streak}, множитель монет x${multiplier}`,
              `Win streak: ${streak}, coin multiplier x${multiplier}`,
            )
          : tr(`Серия побед: ${streak}`, `Win streak: ${streak}`);
      streakEl.title = streakTitle;
      streakEl.setAttribute('aria-label', streakTitle);
    }
  }

  function createNodeButton(level: number, progress: GameProgress): HTMLButtonElement {
    const completed = level <= progress.maxCompletedLevel;
    const isCurrent = level === view.currentLevel;
    const locked = !completed && !isCurrent;
    const title = describeNode(level, progress, view);
    const classes = ['tt-map-node'];
    if (completed) {
      classes.push('is-completed');
    }
    if (isCurrent) {
      classes.push('is-current');
    }
    if (locked) {
      classes.push('is-locked');
    }
    if (isBossLevel(level)) {
      classes.push('is-boss');
    }
    if (isGiftLevel(level)) {
      classes.push('is-gift');
    }

    const button = el('button', {
      className: classes.join(' '),
      attrs: {
        type: 'button',
        'aria-label': title,
        title,
        'data-level': String(level),
      },
      onClick: () => handleNodeClick(level),
    });

    button.append(el('span', { className: 'tt-map-node__num', text: String(level) }));
    if (completed) {
      const flagWrap = el(
        'span',
        { className: 'tt-map-node__flag', attrs: { 'aria-hidden': 'true' } },
        icon('flag', 34),
      );
      button.append(flagWrap);
    }

    const badges = el('span', {
      className: 'tt-map-node__badges',
      attrs: { 'aria-hidden': 'true' },
    });
    if (isBossLevel(level)) {
      const bossBadge = el(
        'span',
        { className: 'tt-map-node__badge tt-map-node__badge--boss' },
        icon('skull', 18),
      );
      badges.append(bossBadge);
    }
    if (isGiftLevel(level)) {
      const giftBadge = el(
        'span',
        { className: 'tt-map-node__badge tt-map-node__badge--gift' },
        icon('gift', 18),
      );
      badges.append(giftBadge);
    }
    button.append(badges);
    return button;
  }

  function getMapSignature(progress: GameProgress, nextView: CampaignView): string {
    return [
      nextView.currentLevel,
      nextView.allCompleted ? 1 : 0,
      Math.floor(progress.maxCompletedLevel),
      progress.selectedTankId,
      resolveGoldenSkin(progress) ? 1 : 0,
    ].join('|');
  }

  function rebuildMap(progress: GameProgress, travelFrom: number | null): void {
    cancelTankTravel();
    clear(nodesLayer);
    nodeButtons = [];
    tankMarker = null;

    for (let level = 1; level <= CAMPAIGN_TOTAL_LEVELS; level += 1) {
      const button = createNodeButton(level, progress);
      nodesLayer.append(button);
      nodeButtons.push(button);
    }

    const marker = el('div', {
      className: 'tt-map-tank',
      attrs: { 'aria-hidden': 'true' },
    });
    const arrowWrap = el('div', { className: 'tt-map-tank__arrow' });
    arrowWrap.innerHTML = buildArrowSvg(uid);
    const ringEl = el('span', { className: 'tt-map-tank__ring' });
    marker.append(
      arrowWrap,
      tankSvg(progress.selectedTankId, {
        width: MAP_TANK_WIDTH,
        golden: resolveGoldenSkin(progress),
      }),
      ringEl,
    );
    tankMarker = marker;
    nodesLayer.append(marker);
    layoutNodes();

    if (travelFrom !== null && travelFrom < view.currentLevel && !prefersReducedMotion()) {
      startTankTravel(travelFrom, view.currentLevel);
    } else {
      placeTankAtLevel(view.currentLevel);
    }
  }

  function layoutNodes(): void {
    const measuredWidth = viewport.clientWidth;
    const width = measuredWidth > 0 ? measuredWidth : 360;
    const leftReserve = leftRail.offsetWidth + MAP_SIDE_GAP;
    const rightReserve = rightRail.offsetWidth + MAP_SIDE_GAP;
    points = computePoints(width, leftReserve, rightReserve);

    roadSvg.setAttribute('viewBox', `0 0 ${width} ${MAP_HEIGHT}`);
    roadSvg.setAttribute('width', String(width));
    roadSvg.setAttribute('height', String(MAP_HEIGHT));
    const pathData = buildSmoothPath(points);
    roadShadow.setAttribute('d', pathData);
    roadEdge.setAttribute('d', pathData);
    roadBase.setAttribute('d', pathData);
    roadDash.setAttribute('d', pathData);

    nodeButtons.forEach((button, index) => {
      const point = points[index];
      if (!point) {
        return;
      }
      button.style.left = `${point.x.toFixed(1)}px`;
      button.style.top = `${point.y.toFixed(1)}px`;
    });

    if (tankMarker && travelRaf === null) {
      placeTankAtLevel(view.currentLevel);
    }
  }

  function positionTankAtPoint(point: MapPoint): void {
    if (!tankMarker) {
      return;
    }
    tankMarker.style.left = `${point.x.toFixed(1)}px`;
    tankMarker.style.top = `${(point.y - MAP_TANK_BOTTOM_OFFSET).toFixed(1)}px`;
  }

  function placeTankAtLevel(level: number): void {
    const index = clamp(level - 1, 0, points.length - 1);
    const point = points[index];
    if (point) {
      positionTankAtPoint(point);
    }
  }

  function cancelTankTravel(): void {
    travelToken += 1;
    if (travelRaf !== null) {
      window.cancelAnimationFrame(travelRaf);
      travelRaf = null;
    }
    if (tankMarker) {
      tankMarker.classList.remove('is-traveling');
    }
  }

  function startTankTravel(fromLevel: number, toLevel: number): void {
    if (!tankMarker || prefersReducedMotion()) {
      placeTankAtLevel(toLevel);
      return;
    }
    cancelTankTravel();
    const marker = tankMarker;
    const token = travelToken;
    const fromIndex = clamp(fromLevel - 1, 0, points.length - 1);
    const toIndex = clamp(toLevel - 1, 0, points.length - 1);
    if (fromIndex === toIndex) {
      placeTankAtLevel(toLevel);
      return;
    }
    marker.classList.add('is-traveling');
    placeTankAtLevel(fromLevel);

    const startTime = performance.now() + TRAVEL_HOLD_MS;
    const step = (now: number): void => {
      if (destroyed || token !== travelToken || !tankMarker) {
        travelRaf = null;
        return;
      }
      if (now < startTime) {
        const startPoint = points[fromIndex];
        if (startPoint) {
          positionTankAtPoint(startPoint);
        }
        travelRaf = window.requestAnimationFrame(step);
        return;
      }
      const raw = clamp((now - startTime) / TRAVEL_DURATION_MS, 0, 1);
      const eased = easeInOutCubic(raw);
      positionTankAtPoint(sampleRoadPoint(points, fromIndex, toIndex, eased));
      if (raw >= 1) {
        travelRaf = null;
        marker.classList.remove('is-traveling');
        placeTankAtLevel(toLevel);
        return;
      }
      travelRaf = window.requestAnimationFrame(step);
    };
    travelRaf = window.requestAnimationFrame(step);
  }

  function scheduleScrollToCurrent(): void {
    if (scrollRaf !== null) {
      window.cancelAnimationFrame(scrollRaf);
    }
    scrollRaf = window.requestAnimationFrame(() => {
      scrollRaf = null;
      if (destroyed) {
        return;
      }
      const index = clamp(view.currentLevel - 1, 0, points.length - 1);
      const point = points[index];
      if (!point) {
        return;
      }
      const viewportHeight = viewport.clientHeight || MAP_ROW_SPACING * 3;
      const maxScroll = Math.max(0, MAP_HEIGHT - viewportHeight);
      viewport.scrollTop = clamp(point.y - viewportHeight * 0.55, 0, maxScroll);
    });
  }

  function applyScreen(progress: GameProgress, travelFrom: number | null): void {
    const nextView = resolveCampaignView(progress);
    const signature = getMapSignature(progress, nextView);
    view = nextView;
    updateTopbar(progress);
    if (signature !== mapSignature) {
      mapSignature = signature;
      rebuildMap(progress, travelFrom);
      scheduleScrollToCurrent();
    }
    updateSide(progress);
    updateBottom(progress, Date.now());
  }

  // --- Стартовое состояние и переезд танка после боя -------------------------

  const initialSeen = lastSeenMapState && lastSeenMapState.store === ctx.store ? lastSeenMapState : null;
  let initialTravelFrom: number | null = null;
  if (pendingTravel && pendingTravel.store === ctx.store) {
    if (pendingTravel.fromLevel < view.currentLevel) {
      initialTravelFrom = pendingTravel.fromLevel;
    }
    pendingTravel = null;
  } else if (initialSeen && view.currentLevel > initialSeen.currentLevel) {
    initialTravelFrom = initialSeen.currentLevel;
  } else if (!initialSeen && view.currentLevel > 1 && !view.allCompleted) {
    // Свежий запуск игры: танк выезжает с предыдущего пройденного узла.
    initialTravelFrom = view.currentLevel - 1;
  }
  lastSeenMapState = {
    store: ctx.store,
    currentLevel: view.currentLevel,
    maxCompletedLevel: lastProgress.maxCompletedLevel,
  };

  applyScreen(lastProgress, initialTravelFrom);

  const handleWindowResize = (): void => {
    if (!destroyed) {
      layoutNodes();
    }
  };
  window.addEventListener('resize', handleWindowResize);
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (!destroyed) {
        layoutNodes();
      }
    });
    resizeObserver.observe(viewport);
  }

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed) {
      return;
    }
    if (state.settings.soundMuted !== lastSoundMuted) {
      lastSoundMuted = state.settings.soundMuted;
      renderSoundButton(lastSoundMuted);
    }
    if (state.progress === lastProgress) {
      return;
    }
    const previousView = view;
    const progress = state.progress;
    lastProgress = progress;
    const nextView = resolveCampaignView(progress);
    const signature = getMapSignature(progress, nextView);
    let travelFrom: number | null = null;
    if (signature !== mapSignature && nextView.currentLevel > previousView.currentLevel) {
      if (document.body.dataset.appScreen === 'battle') {
        // Экран скрыт боем: запомним переезд, чтобы проиграть его после возврата.
        pendingTravel = { store: ctx.store, fromLevel: previousView.currentLevel };
      } else {
        travelFrom = previousView.currentLevel;
      }
    }
    lastSeenMapState = {
      store: ctx.store,
      currentLevel: nextView.currentLevel,
      maxCompletedLevel: progress.maxCompletedLevel,
    };
    applyScreen(progress, travelFrom);
  });

  // Красная точка магазина и календаря зависит от времени.
  const badgeTimer = window.setInterval(() => {
    if (!destroyed) {
      updateBottom(ctx.store.getState().progress, Date.now());
    }
  }, SHOP_BADGE_REFRESH_MS);

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      window.clearInterval(badgeTimer);
      if (hintTimer !== null) {
        window.clearTimeout(hintTimer);
        hintTimer = null;
      }
      if (scrollRaf !== null) {
        window.cancelAnimationFrame(scrollRaf);
        scrollRaf = null;
      }
      cancelTankTravel();
      window.removeEventListener('resize', handleWindowResize);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      settingsButton.destroy();
      soundButton.destroy();
      progressDot.destroy();
      gemsPill.destroy();
      coinsPill.destroy();
      dailyDot.destroy();
      missionsDot.destroy();
      shopDot.destroy();
      hangarDot.destroy();
      playButton.destroy();
      root.remove();
      nodeButtons = [];
      tankMarker = null;
    },
  };
};
