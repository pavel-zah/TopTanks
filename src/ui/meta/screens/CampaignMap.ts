// Экран «Карта кампании» (S6): верхняя панель валют/уровня, извилистая дорога
// 30 уровней по биомам с мини-танком на текущем узле, правый блок (сундук/ангар/играть)
// и нижний блок (магазин + тизеры будущих режимов). Чистый DOM/CSS/SVG поверх HTML-меню.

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
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import {
  CAMPAIGN_TOTAL_LEVELS,
  getCampaignBiomeIndex,
  isBossLevel,
  isGiftLevel,
} from '../../../meta/config/index.ts';
import { getBattleModifiers, getPlayerLevelProgress } from '../../../meta/logic/progression.ts';
import { MAP_CHEST_WINS_REQUIRED } from '../../../meta/logic/rewards.ts';
import {
  getWinStreakMultiplier,
  shouldShowHangarBadge,
  shouldShowProgressBadge,
  shouldShowShopBadge,
} from '../../../meta/logic/selectors.ts';
import type { GameProgress } from '../../../meta/types.ts';

// --- Геометрия карты (px внутри скролл-контейнера) ---------------------------

const MAP_PADDING_TOP = 76;
const MAP_PADDING_BOTTOM = 64;
const MAP_ROW_SPACING = 88;
const MAP_X_AMPLITUDE_RATIO = 0.27;
const MAP_X_WAVE_FREQUENCY = 0.95;
const MAP_NODE_EDGE_MARGIN = 34;
const MAP_TANK_OFFSET_ABOVE_NODE = 29;
const MAP_TANK_WIDTH = 68;
const MAP_HEIGHT =
  MAP_PADDING_TOP + (CAMPAIGN_TOTAL_LEVELS - 1) * MAP_ROW_SPACING + MAP_PADDING_BOTTOM;

const SHOP_BADGE_REFRESH_MS = 30_000;
const HINT_DURATION_MS = 1800;
const SURVIVAL_UNLOCK_LEVEL = 5;
const TOURNAMENT_TANKS_REQUIRED = 2;
const SVG_NS = 'http://www.w3.org/2000/svg';

export const BIOME_LABELS: readonly string[] = ['Зелёная долина', 'Пустыня', 'Кислотные пустоши'];

const STYLE_ID = 'tt-s6-campaign-map-styles';

const CAMPAIGN_MAP_CSS = `
.tt-map-topbar__left { min-width: 0; }
.tt-map-topbar__right { margin-left: auto; }

.tt-xp-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 38px;
  padding: 4px 12px 4px 6px;
  border: 1px solid var(--tt-panel-border);
  border-radius: var(--tt-radius-pill);
  background: linear-gradient(180deg, rgba(24, 12, 58, 0.78), rgba(14, 7, 36, 0.86));
  color: var(--tt-text);
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(5, 2, 20, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.14);
  -webkit-tap-highlight-color: transparent;
}
.tt-xp-badge:hover { border-color: rgba(253, 224, 71, 0.55); }
.tt-xp-badge:focus-visible { outline: 3px solid #fef08a; outline-offset: 2px; }
.tt-xp-badge__star { display: inline-flex; width: 26px; height: 26px; flex: 0 0 auto; }
.tt-xp-badge__star svg { display: block; width: 100%; height: 100%; }
.tt-xp-badge__info { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.tt-xp-badge__level {
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  color: #fef3c7;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
}
.tt-xp-badge .tt-progress { width: 86px; height: 8px; }

.tt-map-parts-pill { display: inline-flex; }

.tt-map-body { display: flex; gap: 8px; flex: 1 1 auto; min-width: 0; min-height: 0; }

.tt-map-main {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  border: 1px solid var(--tt-panel-border);
  border-radius: var(--tt-radius-lg);
  overflow: hidden;
  background: #150c31;
  box-shadow: inset 0 2px 18px rgba(0, 0, 0, 0.35), 0 8px 20px rgba(8, 3, 28, 0.35);
}
.tt-map-viewport {
  position: absolute;
  inset: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  scrollbar-width: thin;
  scrollbar-color: rgba(196, 181, 253, 0.45) transparent;
}
.tt-map-viewport::-webkit-scrollbar { width: 8px; }
.tt-map-viewport::-webkit-scrollbar-thumb { background: rgba(196, 181, 253, 0.42); border-radius: 999px; }
.tt-map-canvas { position: relative; width: 100%; }

.tt-map-band { position: absolute; left: 0; right: 0; overflow: hidden; }
.tt-map-band::before { content: ""; position: absolute; inset: 0; pointer-events: none; }
.tt-map-band--0 { background: linear-gradient(180deg, #2f7d4a 0%, #256b45 55%, #1f5a3d 100%); }
.tt-map-band--0::before {
  background-image:
    radial-gradient(ellipse at 22% 30%, rgba(163, 230, 53, 0.28) 0 16%, transparent 17%),
    radial-gradient(ellipse at 80% 74%, rgba(16, 185, 129, 0.28) 0 18%, transparent 19%);
  background-size: 180px 200px;
}
.tt-map-band--1 { background: linear-gradient(180deg, #b97b34 0%, #a3652a 55%, #8a5121 100%); }
.tt-map-band--1::before {
  background-image:
    radial-gradient(ellipse at 25% 38%, rgba(253, 224, 71, 0.28) 0 18%, transparent 19%),
    radial-gradient(ellipse at 76% 80%, rgba(120, 53, 15, 0.35) 0 20%, transparent 21%);
  background-size: 200px 220px;
}
.tt-map-band--2 { background: linear-gradient(180deg, #4c1d95 0%, #3b1578 55%, #2a1157 100%); }
.tt-map-band--2::before {
  background-image:
    radial-gradient(circle at 28% 24%, rgba(163, 230, 53, 0.32) 0 8%, transparent 9%),
    radial-gradient(circle at 72% 70%, rgba(232, 121, 249, 0.3) 0 10%, transparent 11%);
  background-size: 170px 190px;
}
.tt-map-band__label {
  position: absolute;
  top: 5px;
  left: 12px;
  padding: 2px 10px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: var(--tt-radius-pill);
  background: rgba(10, 5, 28, 0.45);
  color: rgba(255, 255, 255, 0.88);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  line-height: 1.4;
  text-transform: uppercase;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
  pointer-events: none;
}

.tt-map-road { position: absolute; top: 0; left: 0; pointer-events: none; overflow: visible; }
.tt-map-road__base {
  fill: none;
  stroke: rgba(8, 3, 28, 0.42);
  stroke-width: 12;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tt-map-road__dash {
  fill: none;
  stroke: rgba(255, 247, 230, 0.78);
  stroke-width: 4;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 2 16;
}

.tt-map-nodes { position: absolute; inset: 0; }
.tt-map-node {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 3px solid rgba(255, 255, 255, 0.3);
  border-radius: 50%;
  background: linear-gradient(180deg, #8f84bc 0%, #564985 100%);
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: 17px;
  font-weight: 800;
  line-height: 1;
  text-shadow: 0 2px 0 rgba(20, 8, 50, 0.55);
  cursor: pointer;
  transform: translate(-50%, -50%);
  box-shadow:
    0 4px 0 #2a1f4d,
    0 7px 12px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.35);
  transition: transform 0.12s ease, filter 0.12s ease, box-shadow 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-map-node:active {
  transform: translate(-50%, calc(-50% + 3px));
  box-shadow:
    0 1px 0 #2a1f4d,
    0 3px 7px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.28);
}
.tt-map-node:focus-visible { outline: 3px solid #fef08a; outline-offset: 3px; z-index: 5; }
.tt-map-node.is-completed {
  background: linear-gradient(180deg, #a3e635 0%, #65a30d 100%);
  border-color: rgba(255, 255, 255, 0.55);
  box-shadow:
    0 4px 0 #3f6212,
    0 7px 12px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.45);
}
.tt-map-node.is-current {
  width: 52px;
  height: 52px;
  z-index: 2;
  border-color: #fff7c2;
  background: linear-gradient(180deg, #fde047 0%, #eab308 100%);
  color: #3b2004;
  font-size: 20px;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.45);
  box-shadow:
    0 5px 0 #a16207,
    0 0 0 5px rgba(253, 224, 71, 0.28),
    0 0 22px rgba(253, 224, 71, 0.75),
    inset 0 2px 0 rgba(255, 255, 255, 0.5);
}
.tt-map-node.is-locked {
  opacity: 0.82;
  filter: saturate(0.55) brightness(0.82);
  cursor: default;
  box-shadow:
    0 3px 0 #241a45,
    0 5px 9px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.2);
}
.tt-map-node.is-locked:active {
  transform: translate(-50%, -50%);
  box-shadow:
    0 3px 0 #241a45,
    0 5px 9px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.2);
}
.tt-map-node.is-boss:not(.is-current):not(.is-completed) {
  border-color: #fca5a5;
  background: linear-gradient(180deg, #7f1d1d 0%, #450a0a 100%);
  box-shadow:
    0 4px 0 #2a0606,
    0 7px 12px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.25);
}
.tt-map-node.is-boss.is-completed { border-color: #fecaca; }
.tt-map-node.is-boss.is-current {
  border-color: #fff7ed;
  background: linear-gradient(180deg, #fb923c 0%, #dc2626 100%);
  color: #fff7ed;
  text-shadow: 0 2px 0 #7f1d1d;
  box-shadow:
    0 5px 0 #7f1d1d,
    0 0 0 5px rgba(248, 113, 113, 0.3),
    0 0 22px rgba(248, 113, 113, 0.75),
    inset 0 2px 0 rgba(255, 255, 255, 0.45);
}
.tt-map-node__badges { position: absolute; inset: 0; pointer-events: none; }
.tt-map-node__badge {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: 2px solid rgba(255, 255, 255, 0.78);
  border-radius: 50%;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.4);
}
.tt-map-node__badge svg { display: block; width: 13px; height: 13px; }
.tt-map-node__badge--boss { top: -10px; right: -9px; background: #7f1d1d; color: #fecaca; }
.tt-map-node__badge--gift { right: -9px; bottom: -9px; background: #9d174d; }

.tt-map-tank {
  position: absolute;
  z-index: 3;
  pointer-events: none;
  transform: translate(-50%, -100%);
  filter: drop-shadow(0 6px 8px rgba(8, 3, 28, 0.5));
  animation: tt-map-tank-in 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
}
.tt-map-tank svg { display: block; width: ${MAP_TANK_WIDTH}px; height: auto; }
@keyframes tt-map-tank-in {
  from { opacity: 0; transform: translate(-50%, calc(-100% - 16px)) scale(0.75); }
  to { opacity: 1; transform: translate(-50%, -100%) scale(1); }
}

.tt-map-hint {
  position: absolute;
  left: 50%;
  bottom: 10px;
  z-index: 6;
  max-width: calc(100% - 24px);
  padding: 7px 14px;
  border: 1px solid rgba(196, 181, 253, 0.4);
  border-radius: 999px;
  background: rgba(12, 6, 32, 0.92);
  color: var(--tt-text);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.18s ease;
}
.tt-map-hint.is-visible { opacity: 1; }

.tt-map-side {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 0 0 auto;
  width: clamp(146px, 22vw, 200px);
  min-height: 0;
}
.tt-map-chest {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 100%;
  padding: 8px 8px 7px;
  border: 1px solid var(--tt-panel-border);
  border-radius: var(--tt-radius-md);
  background: linear-gradient(180deg, rgba(99, 56, 190, 0.55), rgba(36, 18, 79, 0.9));
  color: var(--tt-text);
  font-family: var(--tt-font);
  cursor: pointer;
  box-shadow: 0 5px 14px rgba(8, 3, 28, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.16);
  -webkit-tap-highlight-color: transparent;
}
.tt-map-chest:focus-visible { outline: 3px solid #fef08a; outline-offset: 2px; }
.tt-map-chest__icon { display: flex; width: 44px; height: 44px; }
.tt-map-chest__icon svg { display: block; width: 100%; height: 100%; }
.tt-map-chest__count {
  color: #fef3c7;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.05;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
}
.tt-map-chest__label {
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  line-height: 1.2;
}
.tt-map-chest .tt-progress { width: 100%; height: 8px; margin-top: 3px; }
.tt-map-chest.is-ready {
  border-color: #fde047;
  animation: tt-map-chest-pulse 1.25s ease-in-out infinite;
}
.tt-map-chest.is-ready .tt-map-chest__label { color: #fde047; }
@keyframes tt-map-chest-pulse {
  0%, 100% {
    transform: scale(1);
    box-shadow: 0 5px 14px rgba(8, 3, 28, 0.4), 0 0 0 0 rgba(253, 224, 71, 0.55);
  }
  50% {
    transform: scale(1.035);
    box-shadow: 0 5px 14px rgba(8, 3, 28, 0.4), 0 0 0 7px rgba(253, 224, 71, 0);
  }
}

.tt-map-action { width: 100%; }
.tt-map-action .tt-btn { width: 100%; }
/* Точка уведомления у правого края экрана: держим её внутри контейнера, чтобы не обрезалась. */
.tt-map-action .tt-dot { top: -5px; right: 2px; }
.tt-map-play-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  margin-top: auto;
}
.tt-map-streak {
  display: inline-flex;
  align-items: center;
  align-self: center;
  justify-content: center;
  gap: 5px;
  padding: 2px 10px;
  border: 1px solid rgba(251, 146, 60, 0.5);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.65);
  color: #fed7aa;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.2;
}
.tt-map-streak[hidden] { display: none; }
.tt-map-streak__icon { display: inline-flex; }
.tt-map-streak__mult { color: #fde047; font-size: 11px; }
.tt-map-streak__mult[hidden] { display: none; }
.tt-map-play {
  width: 100%;
  min-height: 66px;
  padding: 8px 12px;
  border-radius: 20px;
  font-size: 32px;
  letter-spacing: 0.02em;
}
/* Завершённая кампания: подпись «Пройдено» длиннее номера уровня — уменьшаем кегль. */
.tt-map-play.is-complete {
  gap: 6px;
  font-size: 18px;
  letter-spacing: 0.01em;
}
.tt-map-play .tt-btn__icon svg { width: 1.05em; height: 1.05em; }

.tt-map-bottom { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; min-width: 0; }
.tt-map-shop { flex: 0 0 auto; }
.tt-map-teasers {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-map-teaser {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1 1 0;
  min-width: 0;
  max-width: 250px;
  padding: 5px 9px;
  border: 1px solid var(--tt-panel-border);
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(60, 32, 128, 0.6), rgba(24, 12, 58, 0.78));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
}
.tt-map-teaser__lock {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 26px;
  height: 26px;
  border: 1px solid rgba(196, 181, 253, 0.3);
  border-radius: 50%;
  background: rgba(15, 8, 40, 0.7);
  color: var(--tt-text-muted);
}
.tt-map-teaser__info { display: flex; flex-direction: column; gap: 2px; flex: 1 1 auto; min-width: 0; }
.tt-map-teaser__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  color: var(--tt-text);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.04em;
  line-height: 1.2;
  white-space: nowrap;
}
.tt-map-teaser__count { color: var(--tt-text-muted); font-size: 10px; font-weight: 800; }
.tt-map-teaser__sub {
  overflow: hidden;
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 700;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-map-teaser .tt-progress { height: 5px; margin-top: 1px; }

@media (max-width: 720px) {
  .tt-xp-badge .tt-progress { width: 64px; }
  .tt-map-parts-pill { display: none; }
  .tt-map-side { width: 148px; }
}

@media (max-height: 460px) {
  .tt-map-body { gap: 6px; }
  .tt-map-side { width: clamp(138px, 21vw, 176px); gap: 5px; }
  .tt-map-chest { padding: 4px 6px; gap: 0; }
  .tt-map-chest__icon { width: 34px; height: 34px; }
  .tt-map-chest__count { font-size: 12px; }
  .tt-map-chest__label { font-size: 9px; }
  .tt-map-chest .tt-progress { height: 6px; margin-top: 2px; }
  .tt-map-play-wrap { gap: 4px; }
  .tt-map-play { min-height: 52px; padding: 6px 10px; border-radius: 18px; font-size: 25px; }
  .tt-map-play.is-complete { padding: 6px 8px; gap: 5px; font-size: 15px; }
  .tt-map-streak { padding: 1px 8px; font-size: 11px; }
  .tt-xp-badge { min-height: 32px; padding: 3px 10px 3px 5px; }
  .tt-xp-badge__star { width: 22px; height: 22px; }
  .tt-xp-badge__level { font-size: 11px; }
  .tt-xp-badge .tt-progress { width: 64px; height: 6px; }
  .tt-map-bottom { gap: 6px; }
  .tt-map-teasers { gap: 6px; }
  .tt-map-teaser { gap: 6px; padding: 3px 8px; }
  .tt-map-teaser__lock { width: 22px; height: 22px; }
  .tt-map-teaser__lock svg { width: 14px; height: 14px; }
  .tt-map-teaser__title { font-size: 10px; }
  .tt-map-teaser__sub { font-size: 9px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-map-tank { animation: none; }
  .tt-map-chest.is-ready {
    animation: none;
    box-shadow: 0 0 0 3px rgba(253, 224, 71, 0.35), 0 5px 14px rgba(8, 3, 28, 0.4);
  }
  .tt-map-hint { transition: none; }
  .tt-map-node { transition: none; }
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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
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

function computePoints(width: number): MapPoint[] {
  const safeWidth = width > 0 ? width : 360;
  const centerX = safeWidth / 2;
  const maxAmplitude = Math.max(0, centerX - MAP_NODE_EDGE_MARGIN);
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

// Сглаженная кривая Catmull-Rom → кубические Безье через центры узлов.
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

function getBiomeBands(): Array<{ biome: number; top: number; height: number }> {
  const ranges = new Map<number, { startLevel: number; endLevel: number }>();
  for (let level = 1; level <= CAMPAIGN_TOTAL_LEVELS; level += 1) {
    const biome = getCampaignBiomeIndex(level);
    const range = ranges.get(biome);
    if (range) {
      range.endLevel = level;
    } else {
      ranges.set(biome, { startLevel: level, endLevel: level });
    }
  }
  const bands: Array<{ biome: number; top: number; height: number }> = [];
  for (const [biome, range] of [...ranges.entries()].sort((a, b) => a[0] - b[0])) {
    const startY = MAP_PADDING_TOP + (range.startLevel - 1) * MAP_ROW_SPACING;
    const endY = MAP_PADDING_TOP + (range.endLevel - 1) * MAP_ROW_SPACING;
    const top = range.startLevel <= 1 ? 0 : startY - MAP_ROW_SPACING / 2;
    const bottom =
      range.endLevel >= CAMPAIGN_TOTAL_LEVELS ? MAP_HEIGHT : endY + MAP_ROW_SPACING / 2;
    bands.push({ biome, top, height: Math.max(0, bottom - top) });
  }
  return bands;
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
  if (mod10 === 1 && mod100 !== 11) {
    return 'победа';
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'победы';
  }
  return 'побед';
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

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let view: CampaignView = resolveCampaignView(lastProgress);
  let points: MapPoint[] = computePoints(320);
  let nodeButtons: HTMLButtonElement[] = [];
  let tankMarker: HTMLElement | null = null;
  let hintTimer: number | null = null;
  let scrollRaf: number | null = null;
  let resizeObserver: ResizeObserver | null = null;

  // --- Верхняя панель --------------------------------------------------------
  const settingsButton = createButton3D({
    label: 'Настройки',
    scheme: 'neutral',
    size: 'sm',
    icon: 'settings',
    onClick: () => ctx.openSettings(),
  });

  const xpBadge = el('button', {
    className: 'tt-xp-badge tt-has-dot',
    attrs: { type: 'button' },
    onClick: () => ctx.navigate('progress'),
  });
  const xpStarWrap = el('span', { className: 'tt-xp-badge__star' });
  xpStarWrap.append(icon('star', 26));
  const xpLevelEl = el('span', { className: 'tt-xp-badge__level' });
  const xpBar = el('div', { className: 'tt-progress tt-progress--gold' });
  const xpFill = el('div', { className: 'tt-progress__fill' });
  xpBar.append(xpFill);
  const xpInfo = el('span', { className: 'tt-xp-badge__info' }, xpLevelEl, xpBar);
  xpBadge.append(xpStarWrap, xpInfo);
  const progressDot = createNotificationDot({ visible: false });
  xpBadge.append(progressDot.element);

  const gemsPill = createCurrencyPill({ kind: 'gems', value: lastProgress.gems });
  const coinsPill = createCurrencyPill({ kind: 'coins', value: lastProgress.coins });
  const partsPill = createCurrencyPill({ kind: 'parts', value: lastProgress.parts });
  partsPill.element.classList.add('tt-map-parts-pill');

  const topbar = el(
    'header',
    { className: 'tt-topbar' },
    el(
      'div',
      { className: 'tt-topbar__group tt-map-topbar__left' },
      settingsButton.element,
      xpBadge,
    ),
    el(
      'div',
      { className: 'tt-topbar__group tt-topbar__group--right tt-map-topbar__right' },
      gemsPill.element,
      coinsPill.element,
      partsPill.element,
    ),
  );

  // --- Карта -----------------------------------------------------------------
  const viewport = el('div', {
    className: 'tt-map-viewport',
    attrs: { 'aria-label': 'Карта кампании' },
  });
  const canvas = el('div', {
    className: 'tt-map-canvas',
    style: { height: `${MAP_HEIGHT}px` },
  });

  for (const band of getBiomeBands()) {
    const bandEl = el('div', {
      className: `tt-map-band tt-map-band--${band.biome}`,
      style: { top: `${band.top}px`, height: `${band.height}px` },
      attrs: { 'aria-hidden': 'true' },
    });
    bandEl.append(
      el('span', {
        className: 'tt-map-band__label',
        text: BIOME_LABELS[band.biome] ?? '',
      }),
    );
    canvas.append(bandEl);
  }

  const roadSvg = document.createElementNS(SVG_NS, 'svg');
  roadSvg.setAttribute('class', 'tt-map-road');
  roadSvg.setAttribute('aria-hidden', 'true');
  const roadBase = document.createElementNS(SVG_NS, 'path');
  roadBase.setAttribute('class', 'tt-map-road__base');
  const roadDash = document.createElementNS(SVG_NS, 'path');
  roadDash.setAttribute('class', 'tt-map-road__dash');
  roadSvg.append(roadBase, roadDash);
  canvas.append(roadSvg);

  const nodesLayer = el('div', { className: 'tt-map-nodes' });
  canvas.append(nodesLayer);
  viewport.append(canvas);

  const hintEl = el('div', {
    className: 'tt-map-hint',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const mapMain = el('div', { className: 'tt-map-main' }, viewport, hintEl);

  // --- Правый блок -----------------------------------------------------------
  const chestIconWrap = el('span', { className: 'tt-map-chest__icon' });
  chestIconWrap.append(icon('chest', 44));
  const chestCountEl = el('span', { className: 'tt-map-chest__count', text: '0/4' });
  const chestLabelEl = el('span', { className: 'tt-map-chest__label', text: 'НАГРАДА!' });
  const chestBar = el('div', { className: 'tt-progress tt-progress--gold' });
  const chestFill = el('div', { className: 'tt-progress__fill' });
  chestBar.append(chestFill);
  const chestButton = el(
    'button',
    {
      className: 'tt-map-chest',
      attrs: { type: 'button' },
      onClick: () => handleChestClick(),
    },
    chestIconWrap,
    chestCountEl,
    chestLabelEl,
    chestBar,
  );

  const hangarButton = createButton3D({
    label: 'Ангар',
    scheme: 'blue',
    size: 'md',
    icon: 'tank',
    onClick: () => ctx.navigate('hangar'),
  });
  const hangarDot = createNotificationDot({ visible: false });
  const hangarWrap = el(
    'div',
    { className: 'tt-map-action tt-has-dot' },
    hangarButton.element,
    hangarDot.element,
  );

  const streakIconWrap = el('span', { className: 'tt-map-streak__icon' });
  streakIconWrap.append(icon('fire', 16));
  const streakCountEl = el('span', { text: '0' });
  const streakMultEl = el('span', { className: 'tt-map-streak__mult' });
  const streakEl = el(
    'div',
    { className: 'tt-map-streak', attrs: { 'aria-label': 'Серия побед' } },
    streakIconWrap,
    streakCountEl,
    streakMultEl,
  );
  streakEl.hidden = true;

  const playButton = createButton3D({
    label: '1',
    scheme: 'green',
    size: 'lg',
    icon: 'play',
    className: 'tt-map-play',
    onClick: () => handlePlayClick(),
  });
  const playWrap = el('div', { className: 'tt-map-play-wrap' }, streakEl, playButton.element);

  const side = el(
    'aside',
    { className: 'tt-map-side' },
    chestButton,
    hangarWrap,
    playWrap,
  );

  const mapBody = el('div', { className: 'tt-map-body' }, mapMain, side);

  // --- Нижний блок -----------------------------------------------------------
  const shopButton = createButton3D({
    label: 'Магазин',
    scheme: 'gold',
    size: 'md',
    icon: 'shop',
    onClick: () => ctx.navigate('shop'),
  });
  const shopDot = createNotificationDot({ visible: false });
  const shopWrap = el(
    'div',
    { className: 'tt-map-shop tt-has-dot' },
    shopButton.element,
    shopDot.element,
  );

  const survivalTeaser = createTeaser(
    'ВЫЖИВАНИЕ',
    `Откроется на ур. ${SURVIVAL_UNLOCK_LEVEL}`,
    'tt-progress--gold',
  );
  const tournamentTeaser = createTeaser(
    'ТУРНИР БОТОВ',
    `Нужно ${TOURNAMENT_TANKS_REQUIRED} танка`,
    '',
  );
  const bottom = el(
    'footer',
    { className: 'tt-map-bottom' },
    shopWrap,
    el('div', { className: 'tt-map-teasers' }, survivalTeaser.element, tournamentTeaser.element),
  );

  const root = el('div', { className: 'tt-screen tt-map-screen' }, topbar, mapBody, bottom);
  container.append(root);

  // --- Логика экрана ---------------------------------------------------------

  function createTeaser(
    title: string,
    subtitle: string,
    progressClass: string,
  ): TeaserHandle {
    const lockWrap = el('span', { className: 'tt-map-teaser__lock' });
    lockWrap.append(icon('lock', 16));
    const countEl = el('span', { className: 'tt-map-teaser__count' });
    const titleRow = el(
      'div',
      { className: 'tt-map-teaser__title' },
      el('span', { text: title }),
      countEl,
    );
    const subEl = el('div', { className: 'tt-map-teaser__sub', text: subtitle });
    const bar = el('div', {
      className: `tt-progress${progressClass ? ` ${progressClass}` : ''}`,
    });
    const fillEl = el('div', { className: 'tt-progress__fill' });
    bar.append(fillEl);
    const info = el('div', { className: 'tt-map-teaser__info' }, titleRow, subEl, bar);
    const element = el(
      'div',
      { className: 'tt-map-teaser', attrs: { title: `${title} — ${subtitle}` } },
      lockWrap,
      info,
    );
    return { element, countEl, fillEl };
  }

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
      showHint('Кампания пройдена! Все 30 уровней покорены.');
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
    showHint(`Сундук за победы: осталось ${left} ${winsWord(left)}.`);
  }

  function handleNodeClick(level: number): void {
    if (destroyed) {
      return;
    }
    const progress = ctx.store.getState().progress;
    const current = resolveCampaignView(progress);
    if (level === current.currentLevel) {
      if (current.allCompleted) {
        showHint('Кампания пройдена! Все 30 уровней покорены.');
        return;
      }
      ctx.startBattle();
      return;
    }
    if (level <= progress.maxCompletedLevel) {
      const record = progress.records[`level_${level}`] ?? 0;
      showHint(
        record > 0
          ? `Уровень ${level} пройден. Рекорд урона: ${formatNumber(record)}`
          : `Уровень ${level} уже пройден.`,
      );
      return;
    }
    showHint(`Уровень ${level} закрыт. Сначала пройдите уровень ${current.currentLevel}.`);
  }

  function describeNode(
    level: number,
    progress: GameProgress,
    current: CampaignView,
  ): string {
    if (level === current.currentLevel) {
      if (current.allCompleted) {
        return `Уровень ${level}: кампания пройдена`;
      }
      if (isBossLevel(level)) {
        return `Уровень ${level} (босс) — начать бой`;
      }
      return `Уровень ${level} — начать бой`;
    }
    if (level <= progress.maxCompletedLevel) {
      return `Уровень ${level} пройден`;
    }
    return `Уровень ${level} закрыт`;
  }

  function updateTopbar(progress: GameProgress): void {
    const levelInfo = getPlayerLevelProgress(progress);
    const percent =
      levelInfo.xpForNext > 0
        ? clamp((levelInfo.xp / levelInfo.xpForNext) * 100, 0, 100)
        : 0;
    xpLevelEl.textContent = `Ур. ${levelInfo.level}`;
    xpFill.style.width = `${percent.toFixed(1)}%`;
    xpBadge.title = `Шкала прогресса · опыт ${formatNumber(levelInfo.xp)} / ${formatNumber(levelInfo.xpForNext)}`;
    xpBadge.setAttribute(
      'aria-label',
      `Уровень игрока ${levelInfo.level}. Открыть шкалу прогресса`,
    );
    progressDot.setVisible(shouldShowProgressBadge(progress));
    gemsPill.setValue(progress.gems);
    coinsPill.setValue(progress.coins);
    partsPill.setValue(progress.parts);
  }

  function rebuildMap(progress: GameProgress): void {
    view = resolveCampaignView(progress);
    clear(nodesLayer);
    nodeButtons = [];
    tankMarker = null;

    for (let level = 1; level <= CAMPAIGN_TOTAL_LEVELS; level += 1) {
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

      const badges = el('span', {
        className: 'tt-map-node__badges',
        attrs: { 'aria-hidden': 'true' },
      });
      if (isBossLevel(level)) {
        const bossBadge = el('span', {
          className: 'tt-map-node__badge tt-map-node__badge--boss',
        });
        bossBadge.append(icon('skull', 13));
        badges.append(bossBadge);
      }
      if (isGiftLevel(level)) {
        const giftBadge = el('span', {
          className: 'tt-map-node__badge tt-map-node__badge--gift',
        });
        giftBadge.append(icon('gift', 13));
        badges.append(giftBadge);
      }
      button.append(badges);
      nodesLayer.append(button);
      nodeButtons.push(button);
    }

    tankMarker = el('div', {
      className: 'tt-map-tank',
      attrs: { 'aria-hidden': 'true' },
    });
    tankMarker.append(
      tankSvg(progress.selectedTankId, {
        width: MAP_TANK_WIDTH,
        golden: resolveGoldenSkin(progress),
      }),
    );
    nodesLayer.append(tankMarker);
    layoutNodes();
  }

  function layoutNodes(): void {
    const measuredWidth = viewport.clientWidth;
    const width = measuredWidth > 0 ? measuredWidth : 360;
    points = computePoints(width);

    roadSvg.setAttribute('viewBox', `0 0 ${width} ${MAP_HEIGHT}`);
    roadSvg.setAttribute('width', String(width));
    roadSvg.setAttribute('height', String(MAP_HEIGHT));
    const pathData = buildSmoothPath(points);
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

    if (tankMarker) {
      const index = clamp(view.currentLevel - 1, 0, points.length - 1);
      const point = points[index];
      if (point) {
        tankMarker.style.left = `${point.x.toFixed(1)}px`;
        tankMarker.style.top = `${(point.y - MAP_TANK_OFFSET_ABOVE_NODE).toFixed(1)}px`;
      }
    }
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
      viewport.scrollTop = clamp(point.y - viewportHeight * 0.45, 0, maxScroll);
    });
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
        ? `Сундук за победы готов: ${chestDone}/${MAP_CHEST_WINS_REQUIRED}. Открыть`
        : `Сундук за победы: ${chestDone}/${MAP_CHEST_WINS_REQUIRED}`,
    );
    chestButton.title = chestReady
      ? 'Сундук за победы готов — открыть!'
      : `Сундук за победы: выиграйте ${MAP_CHEST_WINS_REQUIRED} боя`;

    hangarDot.setVisible(shouldShowHangarBadge(progress));

    if (view.allCompleted) {
      playButton.setDisabled(true);
      playButton.setLabel('Пройдено');
      playButton.element.classList.add('is-complete');
      playButton.element.title = 'Кампания пройдена';
    } else {
      playButton.setDisabled(false);
      playButton.setLabel(String(view.currentLevel));
      playButton.element.classList.remove('is-complete');
      playButton.element.title = `Начать бой: уровень ${view.currentLevel}`;
    }

    const streak = Math.max(0, Math.floor(progress.winStreak));
    streakEl.hidden = streak <= 0;
    if (streak > 0) {
      const multiplier = getWinStreakMultiplier(progress);
      streakCountEl.textContent = String(streak);
      streakMultEl.textContent = multiplier > 1 ? `×${multiplier}` : '';
      streakMultEl.hidden = multiplier <= 1;
      streakEl.title = multiplier > 1 ? `Серия побед: множитель монет ×${multiplier}` : 'Серия побед';
    }
  }

  function updateBottom(progress: GameProgress, now: number): void {
    shopDot.setVisible(shouldShowShopBadge(progress, now));

    const survivalDone = clamp(
      Math.floor(progress.maxCompletedLevel),
      0,
      SURVIVAL_UNLOCK_LEVEL,
    );
    survivalTeaser.countEl.textContent = `${survivalDone}/${SURVIVAL_UNLOCK_LEVEL}`;
    survivalTeaser.fillEl.style.width = `${((survivalDone / SURVIVAL_UNLOCK_LEVEL) * 100).toFixed(1)}%`;

    const unlockedTanks = countUnlockedTanks(progress);
    const tournamentDone = Math.min(unlockedTanks, TOURNAMENT_TANKS_REQUIRED);
    tournamentTeaser.countEl.textContent = `${tournamentDone}/${TOURNAMENT_TANKS_REQUIRED}`;
    tournamentTeaser.fillEl.style.width = `${((tournamentDone / TOURNAMENT_TANKS_REQUIRED) * 100).toFixed(1)}%`;
  }

  function applyProgress(progress: GameProgress): void {
    updateTopbar(progress);
    rebuildMap(progress);
    updateSide(progress);
    updateBottom(progress, Date.now());
    scheduleScrollToCurrent();
  }

  // Первичная отрисовка и автопрокрутка к текущему узлу.
  applyProgress(lastProgress);
  scheduleScrollToCurrent();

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
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    applyProgress(state.progress);
  });

  // Красная точка магазина зависит от времени (бесплатный сундук раз в 4 часа).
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
      window.removeEventListener('resize', handleWindowResize);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      settingsButton.destroy();
      progressDot.destroy();
      gemsPill.destroy();
      coinsPill.destroy();
      partsPill.destroy();
      hangarButton.destroy();
      hangarDot.destroy();
      playButton.destroy();
      shopButton.destroy();
      shopDot.destroy();
      root.remove();
      nodeButtons = [];
      tankMarker = null;
    },
  };
};
