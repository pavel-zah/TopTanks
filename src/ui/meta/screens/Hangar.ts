// Экран «Ангар» (S8): подиум выбранного танка со звёздами и полосой оружия,
// правая панель характеристик с превью апгрейда, карусель всех танков с покупкой,
// левый сайдбар переходов и красные точки по селекторам. Чистый DOM/CSS/SVG.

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
import type { Button3DHandle, Button3DScheme, IconName } from '../index';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import {
  MAX_TANK_STARS,
  META_WEAPON_MAX_LEVEL,
  STARTING_UNLOCKED_TANK,
  TANK_IDS,
  TIER_2_UNLOCK_PLAYER_LEVEL,
  getMetaWeapon,
  getTankConfig,
} from '../../../meta/config/index.ts';
import type { TankConfig } from '../../../meta/config/index.ts';
import {
  calculateTankStats,
  canBuyTank,
  canUpgradeTank,
  getMasteryBonuses,
  getPlayerLevelProgress,
  getPowerRating,
  getStarProgress,
  getTankUpgradePreview,
  getWeaponLevel,
} from '../../../meta/logic/progression.ts';
import {
  INITIAL_UNLOCKED_WEAPON_SLOTS,
  isHangarWeaponUnlocked,
  shouldShowAchievementsBadge,
  shouldShowProgressBadge,
} from '../../../meta/logic/selectors.ts';
import type { GameProgress } from '../../../meta/types.ts';
import { openWeaponModal } from './WeaponModal';

const STYLE_ID = 'tt-s8-hangar';
const HINT_DURATION_MS = 2400;
const SVG_NS = 'http://www.w3.org/2000/svg';
const STAR_ICON_SIZE = 20;
const STAT_ICON_SIZE = 18;
const TANK_ART_WIDTH = 120;

const HANGAR_CSS = `
.tt-hangar { gap: 6px; }
.tt-hangar__topbar { flex: 0 0 auto; }
.tt-hangar__topbar .tt-title { font-size: clamp(16px, 2.3vw, 26px); }

.tt-hangar__body {
  display: flex;
  gap: 8px;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

/* Левый сайдбар */
.tt-hangar__side {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 0 0 auto;
  width: clamp(112px, 15vw, 190px);
  min-width: 0;
  min-height: 0;
}
.tt-hangar__side-btn { position: relative; width: 100%; min-width: 0; }
.tt-hangar__side-btn .tt-btn { width: 100%; justify-content: flex-start; }
.tt-hangar__side-spacer { flex: 1 1 auto; min-height: 0; }

/* Центр: звёзды, подиум, оружие */
.tt-hangar__center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  padding: 8px 8px 6px;
  overflow: hidden;
}
.tt-hangar__stars {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  flex: 0 0 auto;
}
.tt-hangar__star {
  display: inline-flex;
  width: 22px;
  height: 22px;
  opacity: 0.5;
  filter: grayscale(1) brightness(0.55);
  transition: filter 0.15s ease, opacity 0.15s ease, transform 0.15s ease;
}
.tt-hangar__star.is-active {
  opacity: 1;
  filter: drop-shadow(0 0 6px rgba(253, 224, 71, 0.75));
  transform: scale(1.04);
}
.tt-hangar__star svg { display: block; width: 100%; height: 100%; }

.tt-hangar__podium {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  min-height: 0;
  padding: 0 4px;
}
.tt-hangar__podium::before {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: min(84%, 380px);
  aspect-ratio: 16 / 9;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgba(253, 224, 71, 0.34),
    rgba(167, 139, 250, 0.24) 55%,
    transparent 100%
  );
  filter: blur(6px);
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.tt-hangar__podium::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: 6%;
  width: min(64%, 300px);
  height: 14px;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(253, 224, 71, 0.36), transparent 100%);
  transform: translateX(-50%);
  pointer-events: none;
}
.tt-hangar__podium svg {
  position: relative;
  z-index: 1;
  display: block;
  width: auto;
  height: clamp(76px, 32vh, 280px);
  max-width: 100%;
  filter: drop-shadow(0 10px 14px rgba(8, 3, 28, 0.55));
}

.tt-hangar__weapons {
  --tt-hangar-weapon: clamp(36px, 6.4vw, 54px);
  align-items: center;
  justify-content: flex-start;
  gap: 4px;
  flex: 0 0 auto;
  max-width: 100%;
  padding: 2px 2px 4px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
  scrollbar-color: rgba(196, 181, 253, 0.45) transparent;
}
.tt-hangar__weapons::-webkit-scrollbar { height: 4px; }
.tt-hangar__weapons::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(196, 181, 253, 0.42);
}
.tt-hangar__weapon {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: var(--tt-hangar-weapon);
  height: var(--tt-hangar-weapon);
  padding: 2px;
  border: 2px solid rgba(196, 181, 253, 0.32);
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(99, 56, 190, 0.72), rgba(36, 18, 79, 0.92));
  color: var(--tt-text);
  font-family: var(--tt-font);
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
  box-shadow:
    0 3px 0 rgba(20, 8, 50, 0.75),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
  transition: transform 0.1s ease, border-color 0.12s ease, box-shadow 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-hangar__weapon:hover { border-color: rgba(253, 224, 71, 0.62); }
.tt-hangar__weapon:active { transform: translateY(2px); }
.tt-hangar__weapon:focus-visible { outline: 3px solid #fef08a; outline-offset: 2px; }
.tt-hangar__weapon.is-selected {
  border-color: #fde047;
  background: linear-gradient(180deg, #38bdf8, #1d4ed8);
  box-shadow:
    0 0 0 2px rgba(253, 224, 71, 0.35),
    0 3px 0 #1e3a8a,
    inset 0 1px 0 rgba(255, 255, 255, 0.35);
}
.tt-hangar__weapon.is-locked {
  border-style: dashed;
  color: var(--tt-text-muted);
  background: linear-gradient(180deg, rgba(60, 40, 118, 0.6), rgba(24, 12, 58, 0.9));
}
.tt-hangar__weapon > .tt-icon {
  width: 64%;
  height: 64%;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35));
}
.tt-hangar__weapon-lock {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  line-height: 1;
}
.tt-hangar__weapon-lock .tt-icon { width: 14px; height: 14px; }
.tt-hangar__weapon-lock span { font-size: 9px; font-weight: 800; }
.tt-hangar__weapon-lvl {
  position: absolute;
  right: -4px;
  bottom: -4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 3px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 999px;
  background: #1e1145;
  color: #fde68a;
  font-size: 9px;
  font-weight: 800;
  line-height: 1;
}

/* Правая панель характеристик */
.tt-hangar__stats {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 0 0 auto;
  width: clamp(186px, 27vw, 300px);
  min-width: 0;
  min-height: 0;
  padding: 10px 12px;
  overflow: hidden;
}
.tt-hangar__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.tt-hangar__identity { min-width: 0; }
.tt-hangar__name {
  margin: 0;
  color: #ffffff;
  font-size: clamp(16px, 1.9vw, 24px);
  font-weight: 800;
  line-height: 1.1;
  text-shadow: 0 2px 0 rgba(20, 8, 50, 0.55);
  overflow-wrap: anywhere;
}
.tt-hangar__tank-title {
  color: var(--tt-text-muted);
  font-size: clamp(9px, 0.95vw, 11px);
  font-weight: 700;
  line-height: 1.2;
}
.tt-hangar__power {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  min-height: 26px;
  padding: 2px 8px 2px 5px;
  border: 1px solid rgba(253, 224, 71, 0.45);
  border-radius: 999px;
  background: rgba(15, 8, 40, 0.65);
  color: #fde68a;
  font-size: clamp(12px, 1.3vw, 16px);
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tt-hangar__power .tt-icon { width: 18px; height: 18px; color: #fbbf24; }

.tt-hangar__star-progress { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.tt-hangar__star-label {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.tt-hangar__star-text {
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
  line-height: 1.2;
  text-transform: uppercase;
  white-space: nowrap;
}
.tt-hangar__star-count {
  color: #fef3c7;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tt-hangar__star-count.is-max { color: #fde047; }
.tt-hangar__star-progress .tt-progress { height: 8px; }

.tt-hangar__stats-list { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.tt-hangar__stat {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  min-height: 26px;
  padding: 3px 7px;
  border: 1px solid rgba(196, 181, 253, 0.18);
  border-radius: 10px;
  background: rgba(15, 8, 40, 0.45);
}
.tt-hangar__stat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
}
.tt-hangar__stat-icon svg { display: block; width: 100%; height: 100%; }
.tt-hangar__stat-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--tt-text-muted);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.05em;
  line-height: 1.1;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
}
.tt-hangar__stat-value {
  flex: 0 0 auto;
  color: #ffffff;
  font-size: clamp(13px, 1.45vw, 17px);
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.5);
}
.tt-hangar__stat-delta {
  flex: 0 0 auto;
  min-width: 28px;
  color: #a3e635;
  font-size: clamp(10px, 1.1vw, 13px);
  font-weight: 800;
  line-height: 1;
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 0 10px rgba(163, 230, 53, 0.35);
}
.tt-hangar__stat-delta.is-empty { color: rgba(196, 181, 253, 0.35); text-shadow: none; }

.tt-hangar__upgrade {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  min-width: 0;
}
.tt-hangar__cost {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-hangar__cost-label {
  color: var(--tt-text-muted);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.06em;
  line-height: 1.15;
  text-transform: uppercase;
  white-space: nowrap;
}
.tt-hangar__cost-value {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  color: #fef3c7;
  font-size: clamp(13px, 1.5vw, 18px);
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tt-hangar__cost-value .tt-icon { width: 18px; height: 18px; }
.tt-hangar__cost-value.is-short { color: #fca5a5; }
.tt-hangar__cost-value.is-max { color: #fde047; }
.tt-hangar__cost-note {
  color: #fca5a5;
  font-size: 9px;
  font-weight: 700;
  line-height: 1.15;
}
.tt-hangar__upgrade-btn { flex: 0 0 auto; }

/* Нижняя карусель танков */
.tt-hangar__carousel {
  align-items: stretch;
  gap: 8px;
  flex: 0 0 auto;
  min-width: 0;
  padding: 2px 2px 6px;
  scrollbar-width: thin;
  scrollbar-color: rgba(196, 181, 253, 0.45) transparent;
}
.tt-hangar__carousel::-webkit-scrollbar { height: 6px; }
.tt-hangar__carousel::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(196, 181, 253, 0.42);
}
.tt-hangar__tank-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  width: clamp(132px, 15vw, 176px);
  padding: 8px 8px 7px;
  color: var(--tt-text);
  font-family: var(--tt-font);
  text-align: center;
  cursor: pointer;
  transition: transform 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;
  -webkit-tap-highlight-color: transparent;
}
.tt-hangar__tank-card:hover { border-color: rgba(253, 224, 71, 0.55); transform: translateY(-2px); }
.tt-hangar__tank-card:active { transform: translateY(0); }
.tt-hangar__tank-card:focus-visible { outline: 3px solid #fef08a; outline-offset: 2px; }
.tt-hangar__tank-card.is-selected {
  border-color: #fde047;
  background:
    linear-gradient(180deg, rgba(253, 224, 71, 0.2), rgba(253, 224, 71, 0.04)),
    var(--tt-card);
  box-shadow:
    0 0 0 2px rgba(253, 224, 71, 0.35),
    0 6px 16px rgba(8, 3, 28, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}
.tt-hangar__tank-card.is-locked { cursor: default; }
.tt-hangar__tank-card.is-locked:hover { border-color: var(--tt-panel-border); transform: none; }
.tt-hangar__tank-card.is-locked .tt-hangar__tank-art { filter: saturate(0.55) brightness(0.82); }
.tt-hangar__tank-art {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 100%;
  height: clamp(34px, 5vw, 52px);
  pointer-events: none;
}
.tt-hangar__tank-art svg {
  display: block;
  width: auto;
  height: 100%;
  max-width: 100%;
  filter: drop-shadow(0 3px 4px rgba(8, 3, 28, 0.45));
}
.tt-hangar__tank-name {
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(11px, 1.15vw, 14px);
  font-weight: 800;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-hangar__tank-meta {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--tt-text-muted);
  font-size: clamp(9px, 0.95vw, 11px);
  font-weight: 700;
  line-height: 1.15;
  white-space: nowrap;
}
.tt-hangar__tank-meta-star {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: #fde68a;
}
.tt-hangar__tank-meta-star .tt-icon { width: 12px; height: 12px; }
.tt-hangar__tank-cond {
  max-width: 100%;
  overflow: hidden;
  color: var(--tt-text-muted);
  font-size: 9px;
  font-weight: 700;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-hangar__tank-cond.is-warn { color: #fca5a5; }
.tt-hangar__tank-cond.is-ok { color: #bef264; }
.tt-hangar__tank-action {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  margin-top: auto;
}
.tt-hangar__tank-action .tt-btn {
  width: 100%;
  min-height: 28px;
  padding: 4px 6px;
  gap: 4px;
  border-radius: 10px;
  font-size: 10.5px;
  letter-spacing: 0.03em;
  box-shadow:
    0 3px 0 var(--tt-btn-edge),
    0 5px 9px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.36);
}
.tt-hangar__tank-action .tt-btn:active:not(:disabled):not(.is-disabled) {
  transform: translateY(2px);
  box-shadow:
    0 1px 0 var(--tt-btn-edge),
    0 2px 4px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.28);
}
.tt-hangar__tank-action .tt-btn__icon svg { width: 14px; height: 14px; }
.tt-hangar__tank-pick {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 28px;
  padding: 3px 8px;
  border: 1px solid rgba(196, 181, 253, 0.3);
  border-radius: 10px;
  background: rgba(15, 8, 40, 0.45);
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.04em;
  line-height: 1.1;
  text-transform: uppercase;
}
.tt-hangar__tank-card.is-selected .tt-hangar__tank-pick {
  border-color: rgba(253, 224, 71, 0.6);
  background: rgba(253, 224, 71, 0.16);
  color: #fde68a;
}
.tt-hangar__tank-badge {
  position: absolute;
  top: 5px;
  right: 5px;
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border: 1px solid rgba(253, 224, 71, 0.55);
  border-radius: 999px;
  background: rgba(15, 8, 40, 0.78);
  color: #fde68a;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.04em;
  line-height: 1.3;
  text-transform: uppercase;
}

/* Всплывающая подсказка/статус экрана */
.tt-hangar__toast {
  position: absolute;
  left: 50%;
  bottom: 8px;
  z-index: 8;
  max-width: calc(100% - 24px);
  padding: 6px 14px;
  border: 1px solid rgba(196, 181, 253, 0.45);
  border-radius: 999px;
  background: rgba(12, 6, 32, 0.94);
  color: var(--tt-text);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.5);
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, 6px);
  transition: opacity 0.16s ease, transform 0.16s ease;
}
.tt-hangar__toast.is-visible { opacity: 1; transform: translate(-50%, 0); }

/* Мобильный ландшафт 640x360+ и низкие окна */
@media (max-height: 460px) {
  .tt-hangar { gap: 5px; }
  .tt-hangar__topbar { min-height: 32px; }
  .tt-hangar__topbar .tt-title { font-size: 16px; }
  .tt-hangar__body { gap: 6px; }

  .tt-hangar__side { width: clamp(104px, 16vw, 132px); gap: 4px; }
  .tt-hangar__side .tt-btn {
    min-height: 30px;
    padding: 4px 6px;
    gap: 4px;
    border-radius: 10px;
    font-size: 10px;
    box-shadow:
      0 3px 0 var(--tt-btn-edge),
      inset 0 1px 0 rgba(255, 255, 255, 0.3);
  }
  .tt-hangar__side .tt-btn:active:not(:disabled):not(.is-disabled) {
    transform: translateY(2px);
    box-shadow:
      0 1px 0 var(--tt-btn-edge),
      inset 0 1px 0 rgba(255, 255, 255, 0.25);
  }
  .tt-hangar__side .tt-btn__icon svg { width: 1.05em; height: 1.05em; }

  .tt-hangar__center { padding: 5px 6px 4px; gap: 3px; }
  .tt-hangar__star { width: 16px; height: 16px; }
  .tt-hangar__stars { gap: 3px; }
  .tt-hangar__podium svg { height: clamp(70px, 23vh, 120px); }
  .tt-hangar__weapons { gap: 3px; padding: 1px 2px 2px; scrollbar-width: none; }
  .tt-hangar__weapons::-webkit-scrollbar { height: 0; }
  .tt-hangar__weapon { border-radius: 10px; }
  .tt-hangar__weapon-lock .tt-icon { width: 12px; height: 12px; }
  .tt-hangar__weapon-lock span { font-size: 8px; }
  .tt-hangar__weapon-lvl { min-width: 14px; height: 14px; font-size: 8px; }

  .tt-hangar__stats { width: clamp(196px, 31vw, 228px); padding: 6px 8px; gap: 4px; }
  .tt-hangar__name { font-size: 15px; }
  .tt-hangar__tank-title { font-size: 8.5px; }
  .tt-hangar__power { min-height: 22px; padding: 1px 7px 1px 4px; gap: 3px; font-size: 12px; }
  .tt-hangar__power .tt-icon { width: 15px; height: 15px; }
  .tt-hangar__star-progress { gap: 2px; }
  .tt-hangar__star-text { font-size: 8.5px; }
  .tt-hangar__star-count { font-size: 10px; }
  .tt-hangar__star-progress .tt-progress { height: 6px; }
  .tt-hangar__stats-list { gap: 3px; }
  .tt-hangar__stat { min-height: 21px; padding: 2px 5px; gap: 4px; border-radius: 8px; }
  .tt-hangar__stat-icon { width: 15px; height: 15px; }
  .tt-hangar__stat-label { font-size: 7.5px; letter-spacing: 0.02em; }
  .tt-hangar__stat-value { font-size: 12px; }
  .tt-hangar__stat-delta { min-width: 20px; font-size: 9.5px; }
  .tt-hangar__upgrade { gap: 5px; }
  .tt-hangar__cost { gap: 1px; }
  .tt-hangar__cost-label { font-size: 7.5px; letter-spacing: 0.02em; }
  .tt-hangar__cost-value { font-size: 12px; gap: 3px; }
  .tt-hangar__cost-value .tt-icon { width: 14px; height: 14px; }
  .tt-hangar__cost-note { font-size: 8px; }
  .tt-hangar__upgrade .tt-btn {
    min-height: 34px;
    padding: 4px 8px;
    gap: 3px;
    border-radius: 11px;
    font-size: 11px;
  }

  .tt-hangar__carousel {
    gap: 6px;
    padding: 1px 2px 4px;
    scrollbar-width: none;
  }
  .tt-hangar__carousel::-webkit-scrollbar { height: 0; }
  .tt-hangar__tank-card { width: clamp(124px, 21vw, 150px); padding: 4px 6px; gap: 2px; border-radius: 12px; }
  .tt-hangar__tank-art { height: 30px; }
  .tt-hangar__tank-name { font-size: 11px; }
  .tt-hangar__tank-meta { gap: 4px; font-size: 9px; }
  .tt-hangar__tank-cond { font-size: 8.5px; }
  .tt-hangar__tank-action .tt-btn {
    min-height: 24px;
    padding: 3px 5px;
    gap: 3px;
    border-radius: 8px;
    font-size: 9.5px;
  }
  .tt-hangar__tank-action .tt-btn__icon svg { width: 12px; height: 12px; }
  .tt-hangar__tank-pick { min-height: 24px; padding: 2px 6px; border-radius: 8px; font-size: 9px; }
  .tt-hangar__tank-badge { top: 3px; right: 3px; font-size: 8px; }
  .tt-hangar__toast { bottom: 6px; padding: 4px 12px; font-size: 11px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-hangar__star,
  .tt-hangar__weapon,
  .tt-hangar__tank-card,
  .tt-hangar__tank-action .tt-btn,
  .tt-hangar__toast { transition: none; }
}
`;

function ensureHangarStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = HANGAR_CSS;
  document.head.append(style);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toFiniteInt(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback;
}

function resolveSelectedTankId(progress: GameProgress): string {
  const selectedId = progress.selectedTankId;
  const tank = progress.tanks[selectedId];
  if (getTankConfig(selectedId) && tank?.unlocked) {
    return selectedId;
  }
  return STARTING_UNLOCKED_TANK;
}

function isGoldenTank(tankId: string, progress: GameProgress): boolean {
  return getMasteryBonuses(tankId, progress).some((bonus) => bonus.goldenSkin === true);
}

function formatDelta(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '';
  }
  return `+${formatNumber(value)}`;
}

// Иконка канистры/топлива: капля с градиентным бликом (в UI-kit нет подходящей иконки).
function createFuelIcon(): SVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML =
    '<path d="M12 2.8c3.3 4.4 6.1 7.8 6.1 11.2a6.1 6.1 0 0 1-12.2 0C5.9 10.6 8.7 7.2 12 2.8z" fill="#f97316"/>' +
    '<path d="M12 5.4c2.2 3.1 4 5.5 4 8a4 4 0 0 1-8 0c0-2.5 1.8-4.9 4-8z" fill="#fde047" opacity="0.9"/>' +
    '<path d="M9.2 13.6c0 1.7 1.2 2.9 2.8 3" fill="none" stroke="#fff7ed" stroke-width="1.2" stroke-linecap="round" opacity="0.8"/>';
  return svg;
}

interface TankPurchaseInfo {
  buyable: boolean;
  free: boolean;
  scheme: Button3DScheme;
  icon: IconName;
  buttonLabel: string;
  priceText: string;
  conditionText: string;
  hint: string;
}

// Описание покупки закрытого танка по конфигу (цена, валюта, условие Тира II/уровня).
function resolveTankPurchase(tankId: string, progress: GameProgress): TankPurchaseInfo | null {
  const config = getTankConfig(tankId);
  if (!config) {
    return null;
  }
  const playerLevel = getPlayerLevelProgress(progress).level;
  const buyable = canBuyTank(progress, tankId);
  const unlock = config.unlock;

  if (unlock.type === 'free') {
    return {
      buyable,
      free: true,
      scheme: 'green',
      icon: 'gift',
      buttonLabel: 'ЗАБРАТЬ',
      priceText: 'Бесплатно',
      conditionText: 'Доступно бесплатно',
      hint: 'Забрать танк бесплатно',
    };
  }

  if (unlock.type === 'coins') {
    const enough = progress.coins >= unlock.amount;
    return {
      buyable,
      free: false,
      scheme: 'gold',
      icon: 'coin',
      buttonLabel: `КУПИТЬ · ${formatNumber(unlock.amount)}`,
      priceText: `${formatNumber(unlock.amount)} монет`,
      conditionText: enough ? 'Можно купить' : 'Не хватает монет',
      hint: enough
        ? `Купить за ${formatNumber(unlock.amount)} монет`
        : `Не хватает монет: нужно ${formatNumber(unlock.amount)}, есть ${formatNumber(progress.coins)}`,
    };
  }

  const amountText = `${formatNumber(unlock.amount)} кристаллов`;
  if (config.tier === 2 && playerLevel < TIER_2_UNLOCK_PLAYER_LEVEL) {
    return {
      buyable: false,
      free: false,
      scheme: 'gold',
      icon: 'gem',
      buttonLabel: `КУПИТЬ · ${formatNumber(unlock.amount)}`,
      priceText: amountText,
      conditionText: `Тир II · с ур. ${TIER_2_UNLOCK_PLAYER_LEVEL}`,
      hint: `Танк Тира II откроется на ${TIER_2_UNLOCK_PLAYER_LEVEL}-м уровне игрока`,
    };
  }

  const freeByLevel =
    unlock.freeAtPlayerLevel !== undefined && playerLevel >= unlock.freeAtPlayerLevel;
  if (freeByLevel) {
    return {
      buyable,
      free: true,
      scheme: 'green',
      icon: 'gift',
      buttonLabel: 'ЗАБРАТЬ',
      priceText: 'Бесплатно',
      conditionText: `Бесплатно с ур. ${unlock.freeAtPlayerLevel}`,
      hint: `Забрать бесплатно: доступно с ${unlock.freeAtPlayerLevel}-го уровня игрока`,
    };
  }

  const enough = progress.gems >= unlock.amount;
  return {
    buyable,
    free: false,
    scheme: 'gold',
    icon: 'gem',
    buttonLabel: `КУПИТЬ · ${formatNumber(unlock.amount)}`,
    priceText: amountText,
    conditionText: enough ? 'Можно купить' : 'Не хватает кристаллов',
    hint: enough
      ? `Купить за ${formatNumber(unlock.amount)} кристаллов`
      : `Не хватает кристаллов: нужно ${formatNumber(unlock.amount)}, есть ${formatNumber(progress.gems)}`,
  };
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  ensureHangarStyles();

  const store = ctx.store;
  let destroyed = false;
  let lastProgress: GameProgress = store.getState().progress;
  let hintTimer: number | null = null;
  let weaponModal: ScreenHandle | null = null;
  let dynamicButtons: Button3DHandle[] = [];

  // --- Статический каркас: верхняя панель ------------------------------------
  const coinsPill = createCurrencyPill({ kind: 'coins', value: lastProgress.coins });
  const partsPill = createCurrencyPill({ kind: 'parts', value: lastProgress.parts });
  const gemsPill = createCurrencyPill({ kind: 'gems', value: lastProgress.gems });

  const topbar = el(
    'header',
    { className: 'tt-topbar tt-hangar__topbar' },
    el(
      'div',
      { className: 'tt-topbar__group' },
      el('h1', { className: 'tt-title tt-hangar__title', text: 'Ангар' }),
    ),
    el(
      'div',
      { className: 'tt-topbar__group tt-topbar__group--right' },
      coinsPill.element,
      partsPill.element,
      gemsPill.element,
    ),
  );

  // --- Статический сайдбар с кнопками переходов и точками --------------------
  const progressButton = createButton3D({
    label: 'Прогресс',
    scheme: 'blue',
    size: 'sm',
    icon: 'progress',
    onClick: () => {
      if (!destroyed) {
        ctx.navigate('progress');
      }
    },
  });
  const progressDot = createNotificationDot({ visible: false });
  const progressWrap = el(
    'div',
    { className: 'tt-hangar__side-btn tt-has-dot' },
    progressButton.element,
    progressDot.element,
  );

  const achievementsButton = createButton3D({
    label: 'Достижения',
    scheme: 'gold',
    size: 'sm',
    icon: 'achievement',
    onClick: () => {
      if (!destroyed) {
        ctx.navigate('achievements');
      }
    },
  });
  const achievementsDot = createNotificationDot({ visible: false });
  const achievementsWrap = el(
    'div',
    { className: 'tt-hangar__side-btn tt-has-dot' },
    achievementsButton.element,
    achievementsDot.element,
  );

  const leagueButton = createButton3D({
    label: 'Рейтинг',
    scheme: 'neutral',
    size: 'sm',
    icon: 'league',
    onClick: () => {
      if (!destroyed) {
        ctx.navigate('league');
      }
    },
  });

  const backButton = createButton3D({
    label: 'Назад',
    scheme: 'neutral',
    size: 'sm',
    icon: 'back',
    onClick: () => {
      if (!destroyed) {
        ctx.navigate('hub');
      }
    },
  });

  const sidebar = el(
    'aside',
    { className: 'tt-hangar__side', attrs: { 'aria-label': 'Навигация ангара' } },
    progressWrap,
    achievementsWrap,
    leagueButton.element,
    el('div', { className: 'tt-hangar__side-spacer' }),
    backButton.element,
  );

  // --- Динамические области и всплывающая подсказка --------------------------
  const centerPanel = el('section', {
    className: 'tt-panel tt-hangar__center',
    attrs: { 'aria-label': 'Выбранный танк' },
  });
  const statsPanel = el('aside', {
    className: 'tt-panel tt-hangar__stats',
    attrs: { 'aria-label': 'Характеристики танка' },
  });
  const carouselEl = el('div', {
    className: 'tt-scroll-x tt-hangar__carousel',
    attrs: { 'aria-label': 'Карусель танков' },
  });
  const toastEl = el('div', {
    className: 'tt-hangar__toast',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });

  const body = el('div', { className: 'tt-hangar__body' }, sidebar, centerPanel, statsPanel);
  const root = el(
    'div',
    { className: 'tt-screen tt-hangar', attrs: { 'data-screen': 'hangar' } },
    topbar,
    body,
    carouselEl,
    toastEl,
  );
  container.append(root);

  // --- Вспомогательные действия ----------------------------------------------

  function showHint(message: string): void {
    if (destroyed) {
      return;
    }
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    if (hintTimer !== null) {
      window.clearTimeout(hintTimer);
    }
    hintTimer = window.setTimeout(() => {
      hintTimer = null;
      toastEl.classList.remove('is-visible');
    }, HINT_DURATION_MS);
  }

  function destroyDynamicButtons(): void {
    for (const handle of dynamicButtons) {
      try {
        handle.destroy();
      } catch (error) {
        console.error('[Hangar] button destroy failed', error);
      }
    }
    dynamicButtons = [];
  }

  function closeWeaponModal(): void {
    const handle = weaponModal;
    weaponModal = null;
    if (!handle) {
      return;
    }
    try {
      handle.destroy();
    } catch (error) {
      console.error('[Hangar] weapon modal destroy failed', error);
    }
  }

  function openWeapons(initialWeaponId: string): void {
    if (destroyed) {
      return;
    }
    closeWeaponModal();
    const tankId = resolveSelectedTankId(store.getState().progress);
    let handle: ScreenHandle | null = null;
    try {
      handle = openWeaponModal({
        tankId,
        initialWeaponId,
        ctx,
        onClose: () => {
          if (weaponModal === handle) {
            weaponModal = null;
          }
        },
      });
    } catch (error) {
      console.error('[Hangar] openWeaponModal failed', error);
      showHint('Не удалось открыть меню оружия.');
      return;
    }
    weaponModal = handle;
  }

  function handleUpgradeTank(tankId: string): void {
    if (destroyed) {
      return;
    }
    const progress = store.getState().progress;
    const config = getTankConfig(tankId);
    const tank = progress.tanks[tankId];
    if (!config || !tank) {
      return;
    }
    if (!tank.unlocked) {
      showHint('Сначала купите танк.');
      return;
    }
    const preview = getTankUpgradePreview(tankId, progress);
    if (!preview) {
      showHint('Достигнут максимальный уровень танка.');
      return;
    }
    if (progress.coins < preview.cost) {
      showHint(
        `Не хватает монет: нужно ${formatNumber(preview.cost)}, есть ${formatNumber(progress.coins)}.`,
      );
      return;
    }
    if (!store.upgradeTank(tankId)) {
      showHint('Не удалось улучшить танк.');
      return;
    }
    const power = getPowerRating(tankId, store.getState().progress);
    showHint(`«${config.name}» улучшен! Рейтинг мощи: ${formatNumber(power)}.`);
  }

  function handleBuyTank(tankId: string): void {
    if (destroyed) {
      return;
    }
    const progress = store.getState().progress;
    const config = getTankConfig(tankId);
    if (!config) {
      return;
    }
    if (!canBuyTank(progress, tankId)) {
      showHint(resolveTankPurchase(tankId, progress)?.hint ?? 'Покупка сейчас недоступна.');
      return;
    }
    if (!store.buyTank(tankId)) {
      showHint('Не удалось купить танк.');
      return;
    }
    store.selectTank(tankId);
    showHint(`Танк «${config.name}» открыт и выбран!`);
  }

  function handleSelectTank(tankId: string): void {
    if (destroyed) {
      return;
    }
    store.selectTank(tankId);
  }

  // --- Отрисовка динамических областей ---------------------------------------

  function renderPodium(
    target: HTMLElement,
    progress: GameProgress,
    tankId: string,
    config: TankConfig,
  ): HTMLElement {
    const tank = progress.tanks[tankId];
    const stars = clamp(toFiniteInt(tank?.stars, 1), 1, MAX_TANK_STARS);
    const golden = isGoldenTank(tankId, progress);

    const starRow = el('div', {
      className: 'tt-hangar__stars',
      attrs: { role: 'img', 'aria-label': `Звёзды танка: ${stars} из ${MAX_TANK_STARS}` },
    });
    for (let index = 0; index < MAX_TANK_STARS; index += 1) {
      const active = index < stars;
      const starWrap = el('span', {
        className: `tt-hangar__star${active ? ' is-active' : ''}`,
      });
      starWrap.append(icon('star', STAR_ICON_SIZE));
      starRow.append(starWrap);
    }

    const podiumEl = el(
      'div',
      { className: 'tt-hangar__podium' },
      tankSvg(tankId, { golden }),
    );

    const strip = el('div', {
      className: 'tt-hangar__weapons tt-scroll-x',
      attrs: { 'aria-label': 'Оружие танка' },
    });

    const isSelectedTank = resolveSelectedTankId(progress) === tankId;
    config.weaponIds.forEach((weaponId, index) => {
      const meta = getMetaWeapon(weaponId);
      const name = meta?.name ?? weaponId;
      const unlocked = isHangarWeaponUnlocked(tankId, weaponId, progress);
      const weaponLevel = getWeaponLevel(tankId, weaponId, progress);
      const selected = isSelectedTank && progress.selectedWeaponId === weaponId;
      const unlockStar =
        !unlocked && index >= INITIAL_UNLOCKED_WEAPON_SLOTS
          ? config.weaponUnlockStars[index - INITIAL_UNLOCKED_WEAPON_SLOTS]
          : undefined;
      const starLabel = unlockStar !== undefined ? `${unlockStar}★` : '★';

      const classes = ['tt-hangar__weapon'];
      if (selected) {
        classes.push('is-selected');
      }
      if (!unlocked) {
        classes.push('is-locked');
      }

      const button = el('button', {
        className: classes.join(' '),
        attrs: {
          type: 'button',
          'data-weapon': weaponId,
          'aria-label': unlocked
            ? `Оружие «${name}», уровень ${weaponLevel} из ${META_WEAPON_MAX_LEVEL}${selected ? ', выбрано для боя' : ''}. Открыть меню оружия`
            : `Оружие «${name}» закрыто: откроется на ${starLabel}. Открыть меню оружия`,
          title: unlocked
            ? `${name} · ур. ${weaponLevel}/${META_WEAPON_MAX_LEVEL}${selected ? ' · выбрано для боя' : ''}`
            : `${name} · откроется на ${starLabel} (сейчас ${stars}★)`,
        },
        onClick: () => openWeapons(weaponId),
      });

      if (unlocked) {
        button.append(icon('weapon', 26));
        if (weaponLevel > 0) {
          button.append(
            el('span', { className: 'tt-hangar__weapon-lvl', text: String(weaponLevel) }),
          );
        }
      } else {
        const lockWrap = el('span', { className: 'tt-hangar__weapon-lock' });
        lockWrap.append(icon('lock', 14), el('span', { text: starLabel }));
        button.append(lockWrap);
      }
      strip.append(button);
    });

    target.append(starRow, podiumEl, strip);
    return strip;
  }

  function renderStats(progress: GameProgress, tankId: string, config: TankConfig): void {
    const tank = progress.tanks[tankId];
    const owned = tank?.unlocked === true;
    const stats = calculateTankStats(tankId, progress);
    const preview = owned ? getTankUpgradePreview(tankId, progress) : null;
    const deltas = preview ? preview.deltas : null;
    const power = getPowerRating(tankId, progress);

    const head = el(
      'div',
      { className: 'tt-hangar__head' },
      el(
        'div',
        { className: 'tt-hangar__identity' },
        el('h2', { className: 'tt-hangar__name', text: config.name }),
        el('div', { className: 'tt-hangar__tank-title', text: config.title }),
      ),
      el(
        'div',
        {
          className: 'tt-hangar__power',
          attrs: { title: 'Рейтинг Мощи', 'aria-label': `Рейтинг Мощи: ${formatNumber(power)}` },
        },
        icon('tank', 18),
        el('span', { text: formatNumber(power) }),
      ),
    );

    const starProgress = getStarProgress(tankId, progress);
    const isMaxStars = starProgress.required === null;
    const required = starProgress.required ?? 0;
    const percent = isMaxStars
      ? 100
      : clamp((starProgress.current / Math.max(1, required)) * 100, 0, 100);
    const starBar = el(
      'div',
      {
        className: 'tt-hangar__star-progress',
        attrs: {
          title: isMaxStars
            ? `Максимальная эволюция: ${MAX_TANK_STARS}★`
            : `Карточки для следующей звезды: ${starProgress.current}/${required}`,
        },
      },
      el(
        'div',
        { className: 'tt-hangar__star-label' },
        el('span', {
          className: 'tt-hangar__star-text',
          text: isMaxStars ? 'Максимум звёзд' : 'До следующей ★',
        }),
        el('span', {
          className: `tt-hangar__star-count${isMaxStars ? ' is-max' : ''}`,
          text: isMaxStars ? `${MAX_TANK_STARS}★` : `${starProgress.current}/${required}`,
        }),
      ),
      el(
        'div',
        {
          className: 'tt-progress tt-progress--gold',
          attrs: {
            role: 'progressbar',
            'aria-label': 'Прогресс до следующей звезды',
            'aria-valuemin': '0',
            'aria-valuemax': String(isMaxStars ? 100 : required),
            'aria-valuenow': String(isMaxStars ? 100 : starProgress.current),
          },
        },
        el('div', {
          className: 'tt-progress__fill',
          style: { width: `${percent.toFixed(1)}%` },
        }),
      ),
    );

    const statsList = el('div', { className: 'tt-hangar__stats-list' });
    const statDefs: ReadonlyArray<{
      id: string;
      label: string;
      iconEl: SVGElement;
      value: number;
      delta: number | undefined;
    }> = [
      {
        id: 'hp',
        label: 'Щит · Броня',
        iconEl: icon('league', STAT_ICON_SIZE),
        value: stats.hp,
        delta: deltas?.hp,
      },
      {
        id: 'damage',
        label: 'Огонь · Урон',
        iconEl: icon('fire', STAT_ICON_SIZE),
        value: stats.damage,
        delta: deltas?.damage,
      },
      {
        id: 'fuel',
        label: 'Канистра · Топливо',
        iconEl: createFuelIcon(),
        value: stats.fuel,
        delta: deltas?.fuel,
      },
    ];

    for (const def of statDefs) {
      const iconWrap = el('span', { className: 'tt-hangar__stat-icon' });
      iconWrap.append(def.iconEl);
      const deltaText = def.delta !== undefined ? formatDelta(def.delta) : '';
      const deltaEl = el('span', {
        className: `tt-hangar__stat-delta${deltaText ? '' : ' is-empty'}`,
        text: deltaText || '—',
      });
      const row = el(
        'div',
        {
          className: 'tt-hangar__stat',
          attrs: {
            'data-stat': def.id,
            title: `${def.label}: ${formatNumber(def.value)}${deltaText ? ` (следующий уровень ${deltaText})` : ''}`,
          },
        },
        iconWrap,
        el('span', { className: 'tt-hangar__stat-label', text: def.label }),
        el('span', { className: 'tt-hangar__stat-value', text: formatNumber(def.value) }),
        deltaEl,
      );
      statsList.append(row);
    }

    const costBox = el('div', { className: 'tt-hangar__cost' });
    let actionButton: Button3DHandle;

    if (!owned) {
      const purchase = resolveTankPurchase(tankId, progress);
      const valueWrap = el('span', {
        className: `tt-hangar__cost-value${purchase && !purchase.buyable ? ' is-short' : ''}`,
      });
      if (purchase) {
        valueWrap.append(icon(purchase.icon, STAT_ICON_SIZE), el('span', { text: purchase.priceText }));
      } else {
        valueWrap.append(el('span', { text: 'Недоступно' }));
      }
      costBox.append(el('span', { className: 'tt-hangar__cost-label', text: 'Цена танка' }), valueWrap);
      if (purchase && !purchase.buyable) {
        costBox.append(el('span', { className: 'tt-hangar__cost-note', text: purchase.conditionText }));
      }

      const buyTitle = purchase?.hint ?? 'Покупка недоступна';
      actionButton = createButton3D({
        label: purchase?.free ? 'ЗАБРАТЬ' : 'КУПИТЬ',
        scheme: 'green',
        size: 'lg',
        icon: purchase?.free ? 'gift' : 'shop',
        disabled: !purchase?.buyable,
        onClick: () => handleBuyTank(tankId),
      });
      actionButton.element.classList.add('tt-hangar__upgrade-btn');
      actionButton.element.title = buyTitle;
      actionButton.element.setAttribute('aria-label', buyTitle);
      dynamicButtons.push(actionButton);
    } else {
      const canUpgrade = canUpgradeTank(progress, tankId);
      if (preview) {
        const isShort = progress.coins < preview.cost;
        const valueWrap = el(
          'span',
          { className: `tt-hangar__cost-value${isShort ? ' is-short' : ''}` },
          icon('coin', STAT_ICON_SIZE),
          el('span', { text: formatNumber(preview.cost) }),
        );
        costBox.append(
          el('span', { className: 'tt-hangar__cost-label', text: 'Цена улучшения' }),
          valueWrap,
        );
        if (isShort) {
          costBox.append(el('span', { className: 'tt-hangar__cost-note', text: 'Не хватает монет' }));
        }
      } else {
        costBox.append(
          el('span', { className: 'tt-hangar__cost-label', text: 'Уровень танка' }),
          el(
            'span',
            { className: 'tt-hangar__cost-value is-max' },
            icon('star', STAT_ICON_SIZE),
            el('span', { text: 'МАКС' }),
          ),
        );
      }

      let upgradeTitle = 'Улучшить характеристики танка';
      if (!preview) {
        upgradeTitle = 'Достигнут максимальный уровень танка';
      } else if (!canUpgrade) {
        upgradeTitle = `Не хватает монет: нужно ${formatNumber(preview.cost)}, есть ${formatNumber(progress.coins)}`;
      }

      actionButton = createButton3D({
        label: 'УЛУЧШИТЬ',
        scheme: 'green',
        size: 'lg',
        icon: 'plus',
        disabled: !canUpgrade,
        onClick: () => handleUpgradeTank(tankId),
      });
      actionButton.element.classList.add('tt-hangar__upgrade-btn');
      actionButton.element.title = upgradeTitle;
      actionButton.element.setAttribute('aria-label', upgradeTitle);
      dynamicButtons.push(actionButton);
    }

    const upgradeRow = el('div', { className: 'tt-hangar__upgrade' }, costBox, actionButton.element);
    statsPanel.append(head, starBar, statsList, upgradeRow);
  }

  function renderCarousel(progress: GameProgress): HTMLElement[] {
    const selectedId = resolveSelectedTankId(progress);
    const cards: HTMLElement[] = [];

    for (const tankId of TANK_IDS) {
      const config = getTankConfig(tankId);
      const tank = progress.tanks[tankId];
      if (!config || !tank) {
        continue;
      }
      const unlocked = tank.unlocked === true;
      const selected = unlocked && tankId === selectedId;
      const stars = clamp(toFiniteInt(tank.stars, 1), 1, MAX_TANK_STARS);
      const level = clamp(toFiniteInt(tank.level, 1), 1, config.maxLevel);
      const golden = unlocked && isGoldenTank(tankId, progress);

      const art = el(
        'span',
        { className: 'tt-hangar__tank-art' },
        tankSvg(tankId, { golden, width: TANK_ART_WIDTH }),
      );
      const nameEl = el('span', { className: 'tt-hangar__tank-name', text: config.name });
      const meta = el(
        'span',
        { className: 'tt-hangar__tank-meta' },
        el(
          'span',
          { className: 'tt-hangar__tank-meta-star' },
          icon('star', 12),
          el('span', { text: String(stars) }),
        ),
        el('span', { text: `Ур. ${level}` }),
      );

      if (unlocked) {
        const card = el(
          'button',
          {
            className: `tt-card tt-hangar__tank-card tt-card--selectable${selected ? ' is-selected' : ''}`,
            attrs: {
              type: 'button',
              'data-tank': tankId,
              'aria-pressed': selected ? 'true' : 'false',
              'aria-label': `${config.name}, ${stars}★, уровень ${level}${selected ? ', выбран для боя' : '. Выбрать танк'}`,
            },
            onClick: () => handleSelectTank(tankId),
          },
          art,
          nameEl,
          meta,
          el(
            'span',
            { className: 'tt-hangar__tank-action' },
            el('span', {
              className: 'tt-hangar__tank-pick',
              text: selected ? 'Выбран' : 'Выбрать',
            }),
          ),
        );
        if (selected) {
          card.append(el('span', { className: 'tt-hangar__tank-badge', text: 'В бою' }));
        }
        cards.push(card);
        continue;
      }

      const purchase = resolveTankPurchase(tankId, progress);
      const condClass = purchase?.free
        ? ' is-ok'
        : purchase && !purchase.buyable
          ? ' is-warn'
          : '';
      const cond = el('span', {
        className: `tt-hangar__tank-cond${condClass}`,
        text: purchase?.conditionText ?? 'Недоступно',
      });

      const buyButton = createButton3D({
        label: purchase?.buttonLabel ?? 'Недоступно',
        scheme: purchase?.scheme ?? 'neutral',
        size: 'sm',
        icon: purchase?.icon ?? 'lock',
        disabled: !purchase?.buyable,
        onClick: () => handleBuyTank(tankId),
      });
      const buyHint = purchase?.hint ?? 'Покупка недоступна';
      buyButton.element.title = buyHint;
      buyButton.element.setAttribute('aria-label', `${config.name}: ${buyHint}`);
      dynamicButtons.push(buyButton);

      const card = el(
        'div',
        { className: 'tt-card tt-hangar__tank-card is-locked', attrs: { 'data-tank': tankId } },
        art,
        nameEl,
        meta,
        cond,
        el('span', { className: 'tt-hangar__tank-action' }, buyButton.element),
      );
      cards.push(card);
    }

    return cards;
  }

  function render(progress: GameProgress): void {
    if (destroyed) {
      return;
    }
    coinsPill.setValue(progress.coins);
    partsPill.setValue(progress.parts);
    gemsPill.setValue(progress.gems);
    progressDot.setVisible(shouldShowProgressBadge(progress));
    achievementsDot.setVisible(shouldShowAchievementsBadge(progress));

    const tankId = resolveSelectedTankId(progress);
    const config = getTankConfig(tankId) ?? getTankConfig(STARTING_UNLOCKED_TANK);
    if (!config) {
      return;
    }

    const prevCarouselScroll = carouselEl.scrollLeft;
    const prevStripScroll =
      centerPanel.querySelector<HTMLElement>('.tt-hangar__weapons')?.scrollLeft ?? 0;

    destroyDynamicButtons();
    clear(centerPanel);
    clear(statsPanel);
    clear(carouselEl);

    const strip = renderPodium(centerPanel, progress, tankId, config);
    renderStats(progress, tankId, config);
    carouselEl.append(...renderCarousel(progress));

    strip.scrollLeft = prevStripScroll;
    carouselEl.scrollLeft = prevCarouselScroll;
  }

  render(lastProgress);

  const unsubscribe = store.subscribe((state) => {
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
      closeWeaponModal();
      if (hintTimer !== null) {
        window.clearTimeout(hintTimer);
        hintTimer = null;
      }
      destroyDynamicButtons();
      progressButton.destroy();
      progressDot.destroy();
      achievementsButton.destroy();
      achievementsDot.destroy();
      leagueButton.destroy();
      backButton.destroy();
      coinsPill.destroy();
      partsPill.destroy();
      gemsPill.destroy();
      root.remove();
    },
  };
};
