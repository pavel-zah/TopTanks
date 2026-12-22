// Экран «Ангар» (S8): интерьер базы, подиум выбранного танка со звёздами и полосой
// уникальных иконок оружия, правая панель характеристик с превью апгрейда,
// нижняя карусель всех танков с покупкой, левая колонка крупных кнопок навигации
// и красные точки по селекторам. Чистый DOM/CSS/SVG.

import {
  ICON_NAMES,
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
  shouldShowSkillsBadge,
} from '../../../meta/logic/selectors.ts';
import type { GameProgress } from '../../../meta/types.ts';
import { openWeaponModal } from './WeaponModal';

const STYLE_ID = 'tt-s8-hangar';
const HINT_DURATION_MS = 2400;
const STAR_ICON_SIZE = 38;
const STAT_ICON_SIZE = 28;
const POWER_ICON_SIZE = 20;
const WEAPON_ICON_SIZE = 32;
const TANK_ART_WIDTH = 160;

const HANGAR_CSS = `
.tt-hangar {
  position: relative;
  gap: clamp(5px, 1vh, 10px);
}

/* Иллюстрированный интерьер ангара на весь экран: тёплый пурпурно-вишнёвый градиент,
   прожектор за танком, балки, полосы предупреждения и пол-платформа. */
.tt-hangar::before {
  content: "";
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background:
    radial-gradient(46% 54% at 50% 44%, rgba(255, 205, 140, 0.42), rgba(255, 140, 150, 0.16) 46%, transparent 72%),
    repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.055) 0 3px, transparent 3px 148px),
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.04) 0 3px, transparent 3px 96px),
    repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.045) 0 4px, transparent 4px 46px),
    linear-gradient(180deg, #581c5c 0%, #45164f 48%, #2e1038 100%);
}
.tt-hangar::after {
  content: "";
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: 32%;
  z-index: -1;
  pointer-events: none;
  background:
    repeating-linear-gradient(135deg, rgba(253, 224, 71, 0.34) 0 12px, rgba(30, 14, 38, 0.55) 12px 24px) top left / 100% 7px no-repeat,
    repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.07) 0 2px, transparent 2px 92px),
    linear-gradient(180deg, rgba(46, 16, 56, 0) 0%, rgba(40, 14, 50, 0.55) 26%, rgba(22, 9, 30, 0.88) 100%);
}

.tt-hangar__topbar {
  flex: 0 0 auto;
  gap: 8px;
}
.tt-hangar__title {
  font-size: clamp(20px, 2.4vw, 30px);
  white-space: nowrap;
}
.tt-hangar__topbar .tt-btn--sm {
  min-height: 38px;
  padding: 6px 12px;
  border-radius: 12px;
  font-size: 14px;
}

.tt-hangar__body {
  display: flex;
  gap: clamp(6px, 0.9vw, 12px);
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

/* Левый столбец: 3 крупные глянцевые голубые квадратные кнопки 96x96 */
.tt-hangar__side {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: clamp(8px, 1.4vh, 16px);
  flex: 0 0 auto;
  width: 104px;
  min-width: 0;
  min-height: 0;
  padding-top: 2px;
}
.tt-hangar__nav {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: #ffffff;
  font-family: var(--tt-font);
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-hangar__nav-square {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 96px;
  height: 96px;
  border-radius: 22px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.46), rgba(255, 255, 255, 0) 44%),
    linear-gradient(180deg, #38bdf8 0%, #0284c7 100%);
  box-shadow:
    0 7px 0 #075985,
    0 12px 20px rgba(8, 3, 28, 0.45),
    inset 0 3px 0 rgba(255, 255, 255, 0.48),
    inset 0 -4px 0 rgba(0, 0, 0, 0.18);
  transition: transform 0.09s ease, box-shadow 0.09s ease, filter 0.12s ease;
}
.tt-hangar__nav:hover .tt-hangar__nav-square {
  filter: brightness(1.08) saturate(1.06);
}
.tt-hangar__nav:active .tt-hangar__nav-square {
  transform: translateY(5px);
  box-shadow:
    0 2px 0 #075985,
    0 4px 8px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.36);
}
.tt-hangar__nav:focus-visible {
  outline: none;
}
.tt-hangar__nav:focus-visible .tt-hangar__nav-square {
  outline: 3px solid #fef08a;
  outline-offset: 3px;
}
.tt-hangar__nav-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 58%;
  height: 58%;
  pointer-events: none;
  filter: drop-shadow(0 3px 2px rgba(8, 3, 28, 0.38));
}
.tt-hangar__nav-icon .tt-icon {
  width: 100%;
  height: 100%;
}
.tt-hangar__nav--progress .tt-hangar__nav-icon .tt-icon {
  color: #fff7cc;
}
.tt-hangar__nav-label {
  display: block;
  max-width: 100%;
  color: #ffffff;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.03em;
  line-height: 1.1;
  text-transform: uppercase;
  text-align: center;
  text-shadow:
    0 2px 0 rgba(0, 0, 0, 0.4),
    0 1px 4px rgba(0, 0, 0, 0.45);
  white-space: nowrap;
  pointer-events: none;
}
.tt-hangar__nav-square .tt-dot {
  top: -5px;
  right: -5px;
}

/* Центр: звёзды, танк на подиуме с прожектором, полоса оружия */
.tt-hangar__center {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: clamp(3px, 0.8vh, 7px);
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  padding: clamp(2px, 1vh, 8px) 6px;
  overflow: hidden;
}
.tt-hangar__stars {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(3px, 0.5vw, 7px);
  flex: 0 0 auto;
  height: clamp(26px, 3.8vw, 38px);
}
.tt-hangar__star {
  display: inline-flex;
  width: clamp(26px, 3.4vw, 38px);
  height: clamp(26px, 3.4vw, 38px);
  opacity: 0.92;
  filter: grayscale(1) brightness(0.3) drop-shadow(0 2px 0 rgba(0, 0, 0, 0.35));
  transition: filter 0.15s ease, opacity 0.15s ease, transform 0.15s ease;
}
.tt-hangar__star.is-active {
  opacity: 1;
  filter: drop-shadow(0 3px 0 rgba(0, 0, 0, 0.35)) drop-shadow(0 0 10px rgba(253, 224, 71, 0.85));
  transform: scale(1.06);
}
.tt-hangar__star svg {
  display: block;
  width: 100%;
  height: 100%;
}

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
  top: 46%;
  width: min(88%, 440px);
  aspect-ratio: 16 / 10;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgba(255, 214, 150, 0.55),
    rgba(255, 150, 120, 0.22) 55%,
    transparent 78%
  );
  filter: blur(4px);
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.tt-hangar__podium::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: 4%;
  width: min(66%, 320px);
  height: clamp(10px, 2vh, 20px);
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(10, 4, 22, 0.72), rgba(10, 4, 22, 0.25) 60%, transparent 100%);
  transform: translateX(-50%);
  pointer-events: none;
}
.tt-hangar__tank-float {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  min-height: 0;
  transform-origin: 50% 88%;
  animation: tt-hangar-sway 3.4s ease-in-out infinite;
}
.tt-hangar__tank-float svg {
  display: block;
  width: auto;
  height: clamp(100px, 41vh, 364px);
  max-width: 100%;
  max-height: 100%;
  filter: drop-shadow(0 12px 12px rgba(8, 3, 28, 0.55)) drop-shadow(0 0 18px rgba(255, 196, 128, 0.25));
}
@keyframes tt-hangar-sway {
  0%,
  100% {
    transform: rotate(-1.1deg) translateY(0);
  }
  50% {
    transform: rotate(1.1deg) translateY(-3px);
  }
}

.tt-hangar__weapons {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  align-items: stretch;
  gap: clamp(4px, 0.7vw, 10px);
  flex: 0 0 auto;
  width: min(100%, 560px);
  max-width: 100%;
  padding: clamp(5px, 1vh, 9px) clamp(6px, 1vw, 10px);
  border-radius: 18px;
  background: rgba(15, 8, 40, 0.62);
  box-shadow:
    0 8px 18px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.1);
}
.tt-hangar__weapon {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 3px;
  min-width: 0;
  padding: clamp(4px, 0.8vh, 7px) 3px clamp(3px, 0.6vh, 5px);
  border: 0;
  border-radius: 13px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0) 45%),
    linear-gradient(180deg, #5b21b6, #2e1065);
  color: #ffffff;
  font-family: var(--tt-font);
  cursor: pointer;
  box-shadow:
    0 3px 0 #1a0a3a,
    inset 0 2px 0 rgba(255, 255, 255, 0.2);
  transition: transform 0.1s ease, box-shadow 0.12s ease, filter 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-hangar__weapon:hover {
  filter: brightness(1.1);
  transform: translateY(-2px);
}
.tt-hangar__weapon:active {
  transform: translateY(1px);
}
.tt-hangar__weapon:focus-visible {
  outline: 3px solid #fef08a;
  outline-offset: 2px;
}
.tt-hangar__weapon.is-selected {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0) 45%),
    linear-gradient(180deg, #38bdf8, #1d4ed8);
  box-shadow:
    0 0 0 3px #fde047,
    0 0 14px rgba(253, 224, 71, 0.55),
    0 3px 0 #075985,
    inset 0 2px 0 rgba(255, 255, 255, 0.4);
}
.tt-hangar__weapon.is-locked {
  background: linear-gradient(180deg, #3b2468, #1c0d38);
}
.tt-hangar__weapon-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  max-width: clamp(30px, 4.4vw, 52px);
  aspect-ratio: 1 / 1;
  min-width: 0;
  pointer-events: none;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.4));
}
.tt-hangar__weapon-icon svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-hangar__weapon.is-locked .tt-hangar__weapon-icon {
  opacity: 0.32;
  filter: grayscale(0.7) brightness(0.7);
}
.tt-hangar__weapon-lock {
  position: absolute;
  top: clamp(4px, 0.8vh, 7px);
  left: 50%;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  color: #ffffff;
  transform: translateX(-50%);
  pointer-events: none;
}
.tt-hangar__weapon-lock > .tt-icon {
  width: clamp(20px, 2.6vw, 28px);
  height: clamp(20px, 2.6vw, 28px);
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.6));
}
.tt-hangar__weapon-req {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: #ffffff;
  font-size: clamp(11px, 1.3vw, 14px);
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.5);
}
.tt-hangar__weapon-req .tt-icon {
  width: 1em;
  height: 1em;
}
.tt-hangar__weapon-pips {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 8px;
  pointer-events: none;
}
.tt-hangar__pip {
  width: clamp(5px, 0.7vw, 8px);
  height: clamp(5px, 0.7vw, 8px);
  border-radius: 1.5px;
  background: rgba(10, 4, 30, 0.75);
  box-shadow: inset 0 0 0 2px rgba(196, 181, 253, 0.25);
  transform: rotate(45deg);
}
.tt-hangar__pip.is-filled {
  background: linear-gradient(135deg, #e9d5ff, #a855f7 55%, #7c3aed);
  box-shadow: 0 0 6px rgba(168, 85, 247, 0.75);
}

/* Правая панель характеристик: тёмная полупрозрачная карточка без тонкой рамки */
.tt-hangar__stats {
  display: flex;
  flex-direction: column;
  gap: clamp(6px, 1.2vh, 12px);
  flex: 0 0 auto;
  width: clamp(228px, 30vw, 352px);
  min-width: 0;
  min-height: 0;
  padding: clamp(10px, 1.6vh, 16px);
  border: 0;
  border-radius: 20px;
  background: rgba(20, 12, 36, 0.72);
  color: var(--tt-text);
  overflow: hidden;
  box-shadow:
    0 12px 26px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.08);
}
.tt-hangar__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.tt-hangar__identity {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tt-hangar__tier-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  min-width: 34px;
  height: 34px;
  padding: 0 8px;
  border-radius: 12px;
  background: linear-gradient(180deg, #fde047, #f59e0b);
  color: #3b2004;
  font-size: 17px;
  font-weight: 900;
  line-height: 1;
  box-shadow:
    0 3px 0 #b45309,
    inset 0 2px 0 rgba(255, 255, 255, 0.5);
}
.tt-hangar__name {
  margin: 0;
  min-width: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(18px, 2.2vw, 28px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.02em;
  text-overflow: ellipsis;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
  white-space: nowrap;
}
.tt-hangar__power {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  min-height: 32px;
  padding: 4px 10px 4px 7px;
  border-radius: 999px;
  background: rgba(15, 8, 40, 0.72);
  color: #fde68a;
  font-size: clamp(14px, 1.5vw, 19px);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.12),
    0 3px 0 rgba(8, 3, 28, 0.55);
}
.tt-hangar__power .tt-icon {
  width: clamp(18px, 2vw, 24px);
  height: clamp(18px, 2vw, 24px);
  color: #fbbf24;
}

.tt-hangar__star-progress {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tt-hangar__star-progress .tt-progress {
  flex: 1 1 auto;
  min-width: 0;
  height: clamp(10px, 1.6vh, 16px);
}
.tt-hangar__star-next {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(22px, 2.4vw, 30px);
  height: clamp(22px, 2.4vw, 30px);
  filter: drop-shadow(0 2px 0 rgba(0, 0, 0, 0.35));
}
.tt-hangar__star-next svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-hangar__star-progress.is-max .tt-hangar__star-next {
  filter: drop-shadow(0 0 8px rgba(253, 224, 71, 0.85)) drop-shadow(0 2px 0 rgba(0, 0, 0, 0.35));
}

.tt-hangar__stats-list {
  display: flex;
  flex-direction: column;
  gap: clamp(4px, 0.8vh, 8px);
  min-width: 0;
}
.tt-hangar__stat {
  display: flex;
  align-items: center;
  gap: clamp(6px, 1vw, 10px);
  min-width: 0;
  min-height: clamp(28px, 4.4vh, 42px);
  padding: 2px clamp(6px, 1vw, 10px);
  border-radius: 12px;
  background: rgba(10, 4, 30, 0.36);
}
.tt-hangar__stat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(22px, 2.6vw, 32px);
  height: clamp(22px, 2.6vw, 32px);
}
.tt-hangar__stat-icon svg {
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 2px 1px rgba(0, 0, 0, 0.35));
}
.tt-hangar__stat-value {
  flex: 0 0 auto;
  color: #ffffff;
  font-size: clamp(18px, 2.2vw, 28px);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
}
.tt-hangar__stat-delta {
  flex: 0 0 auto;
  margin-left: auto;
  min-width: 2.6em;
  color: #a3e635;
  font-size: clamp(14px, 1.7vw, 22px);
  font-weight: 900;
  line-height: 1;
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow:
    0 2px 0 rgba(0, 0, 0, 0.3),
    0 0 10px rgba(163, 230, 53, 0.35);
}
.tt-hangar__stat-delta.is-empty {
  visibility: hidden;
}

/* Футер панели: цена слева, кнопка справа, без наезда текста */
.tt-hangar__upgrade {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
  margin-top: auto;
  min-width: 0;
}
.tt-hangar__cost {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
  color: #fef3c7;
}
.tt-hangar__cost .tt-icon {
  flex: 0 0 auto;
  width: clamp(22px, 2.4vw, 30px);
  height: clamp(22px, 2.4vw, 30px);
  filter: drop-shadow(0 2px 1px rgba(0, 0, 0, 0.4));
}
.tt-hangar__cost-value {
  min-width: 0;
  color: inherit;
  font-size: clamp(17px, 2vw, 26px);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
}
.tt-hangar__cost.is-short {
  color: #fca5a5;
}
.tt-hangar__cost.is-max {
  color: #fde047;
}
.tt-hangar__upgrade-btn {
  flex: 0 0 auto;
  min-height: clamp(38px, 5.6vh, 54px);
  padding: 8px 10px;
  gap: 5px;
  border-radius: 14px;
  font-size: clamp(13px, 1.5vw, 21px);
}
.tt-hangar__upgrade-btn .tt-btn__icon svg {
  width: 1.05em;
  height: 1.05em;
  filter: drop-shadow(0 1px 0 rgba(0, 0, 0, 0.35));
}
.tt-hangar__arrow {
  animation: tt-hangar-arrow 0.7s ease-in-out infinite alternate;
}
@keyframes tt-hangar-arrow {
  from {
    transform: translateY(2px);
  }
  to {
    transform: translateY(-4px);
  }
}

/* Нижняя карусель танков на всю ширину */
.tt-hangar__carousel {
  display: flex;
  align-items: stretch;
  gap: clamp(5px, 0.8vw, 10px);
  flex: 0 0 auto;
  width: 100%;
  min-width: 0;
  padding: 6px 4px 8px;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: rgba(196, 181, 253, 0.45) transparent;
}
.tt-hangar__carousel::-webkit-scrollbar {
  height: 5px;
}
.tt-hangar__carousel::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(196, 181, 253, 0.42);
}
.tt-hangar__tank-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-end;
  flex: 1 1 0;
  min-width: 92px;
  height: clamp(96px, 24vh, 145px);
  padding: clamp(5px, 0.8vh, 8px) clamp(6px, 1vw, 12px) clamp(5px, 0.8vh, 9px);
  border: 0;
  border-radius: 18px;
  color: #ffffff;
  font-family: var(--tt-font);
  text-align: center;
  cursor: pointer;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0) 42%),
    linear-gradient(165deg, #8b5cf6 0%, #6366f1 100%);
  box-shadow:
    0 5px 0 #4c1d95,
    0 10px 18px rgba(8, 3, 28, 0.42),
    inset 0 2px 0 rgba(255, 255, 255, 0.32);
  transition: transform 0.12s ease, box-shadow 0.12s ease, filter 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-hangar__tank-card:hover {
  transform: translateY(-3px);
  filter: brightness(1.06) saturate(1.04);
}
.tt-hangar__tank-card:active {
  transform: translateY(0);
}
.tt-hangar__tank-card:focus-visible {
  outline: 3px solid #fef08a;
  outline-offset: 3px;
}
.tt-hangar__tank-card.is-selected {
  box-shadow:
    0 0 0 4px #ffffff,
    0 0 20px 4px rgba(255, 255, 255, 0.65),
    0 6px 0 #4c1d95,
    0 12px 20px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.35);
}
.tt-hangar__tank-card.is-locked {
  cursor: default;
}
.tt-hangar__tank-card.is-locked:hover {
  transform: none;
  filter: none;
}
.tt-hangar__tank-art {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 auto;
  width: 100%;
  min-height: 0;
  padding-top: 2px;
  pointer-events: none;
}
.tt-hangar__tank-art svg {
  display: block;
  width: auto;
  height: 100%;
  max-width: 100%;
  filter: drop-shadow(0 4px 4px rgba(8, 3, 28, 0.45));
}
.tt-hangar__tank-card.is-locked .tt-hangar__tank-art {
  opacity: 0.9;
  filter: saturate(0.7) brightness(0.88);
}
.tt-hangar__tank-tier {
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  padding: 2px 6px;
  border-radius: 8px;
  background: linear-gradient(180deg, #fde047, #f59e0b);
  color: #3b2004;
  font-size: clamp(10px, 1vw, 13px);
  font-weight: 900;
  line-height: 1.1;
  box-shadow: 0 2px 0 #b45309;
  pointer-events: none;
}
.tt-hangar__tank-element {
  position: absolute;
  top: 5px;
  right: 5px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: clamp(24px, 2.4vw, 32px);
  height: clamp(24px, 2.4vw, 32px);
  padding: 3px;
  border-radius: 50%;
  background: rgba(20, 12, 36, 0.38);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.16);
  pointer-events: none;
}
.tt-hangar__tank-element svg {
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 2px 2px rgba(8, 3, 28, 0.5));
}
.tt-hangar__tank-stars {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(2px, 0.4vw, 5px);
  flex: 0 0 auto;
  height: clamp(16px, 2.6vh, 24px);
  pointer-events: none;
}
.tt-hangar__tank-star {
  display: inline-flex;
  width: clamp(13px, 1.5vw, 20px);
  height: clamp(13px, 1.5vw, 20px);
  opacity: 0.85;
  filter: grayscale(1) brightness(0.32) drop-shadow(0 1px 0 rgba(0, 0, 0, 0.35));
}
.tt-hangar__tank-star.is-active {
  opacity: 1;
  filter: drop-shadow(0 2px 0 rgba(0, 0, 0, 0.35)) drop-shadow(0 0 6px rgba(253, 224, 71, 0.7));
}
.tt-hangar__tank-star svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-hangar__tank-action {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 100%;
  margin-top: 2px;
}
.tt-hangar__tank-action .tt-btn {
  width: 100%;
  min-width: 0;
  min-height: clamp(24px, 3.8vh, 34px);
  padding: 3px 4px;
  gap: 3px;
  border-radius: 10px;
  font-size: clamp(10px, 1vw, 13px);
  letter-spacing: 0.02em;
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
.tt-hangar__tank-action .tt-btn__icon svg {
  width: 1.05em;
  height: 1.05em;
}

/* Всплывающая подсказка/статус экрана */
.tt-hangar__toast {
  position: absolute;
  left: 50%;
  bottom: 8px;
  z-index: 8;
  max-width: calc(100% - 24px);
  padding: 8px 18px;
  border: 0;
  border-radius: 999px;
  background: rgba(14, 7, 34, 0.96);
  color: var(--tt-text);
  font-size: 14px;
  font-weight: 800;
  line-height: 1.3;
  text-align: center;
  box-shadow:
    0 4px 0 rgba(4, 2, 14, 0.55),
    0 10px 24px rgba(0, 0, 0, 0.5),
    inset 0 2px 0 rgba(255, 255, 255, 0.16);
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, 6px);
  transition: opacity 0.16s ease, transform 0.16s ease;
}
.tt-hangar__toast.is-visible {
  opacity: 1;
  transform: translate(-50%, 0);
}

/* Мобильный ландшафт 640x360+ и низкие окна */
@media (max-height: 460px) {
  .tt-hangar { gap: 5px; }
  .tt-hangar__topbar { min-height: 32px; gap: 5px; }
  .tt-hangar__title { font-size: 17px; }
  .tt-hangar__topbar .tt-btn--sm {
    min-height: 30px;
    padding: 4px 9px;
    gap: 5px;
    border-radius: 10px;
    font-size: 11px;
    box-shadow:
      0 3px 0 var(--tt-btn-edge),
      inset 0 1px 0 rgba(255, 255, 255, 0.3);
  }
  .tt-hangar__body { gap: 6px; }

  .tt-hangar__side { width: 66px; gap: 5px; padding-top: 0; }
  .tt-hangar__nav { gap: 2px; }
  .tt-hangar__nav-square {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    box-shadow:
      0 4px 0 #075985,
      0 6px 10px rgba(8, 3, 28, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.42);
  }
  .tt-hangar__nav-label { font-size: 9px; letter-spacing: 0; line-height: 1.05; }
  .tt-hangar__nav-square .tt-dot { width: 11px; height: 11px; top: -4px; right: -4px; }

  .tt-hangar__center { padding: 2px 4px; gap: 3px; }
  .tt-hangar__stars { gap: 3px; height: 26px; }
  .tt-hangar__star { width: 26px; height: 26px; }
  .tt-hangar__weapons {
    gap: 4px;
    padding: 5px 6px;
    border-radius: 14px;
  }
  .tt-hangar__weapon {
    padding: 3px 2px;
    gap: 2px;
    border-radius: 10px;
    box-shadow:
      0 2px 0 #1a0a3a,
      inset 0 1px 0 rgba(255, 255, 255, 0.2);
  }
  .tt-hangar__weapon.is-selected {
    box-shadow:
      0 0 0 2px #fde047,
      0 2px 0 #075985,
      inset 0 1px 0 rgba(255, 255, 255, 0.35);
  }
  .tt-hangar__weapon-lock { top: 3px; gap: 0; }
  .tt-hangar__weapon-lock > .tt-icon { width: 18px; height: 18px; }
  .tt-hangar__weapon-req { font-size: 9px; }
  .tt-hangar__weapon-pips { gap: 2px; height: 6px; }
  .tt-hangar__pip { width: 5px; height: 5px; }

  .tt-hangar__stats {
    width: clamp(210px, 34vw, 236px);
    padding: 8px;
    gap: 4px;
    border-radius: 16px;
  }
  .tt-hangar__head { gap: 5px; }
  .tt-hangar__identity { gap: 5px; }
  .tt-hangar__tier-badge {
    min-width: 22px;
    height: 22px;
    padding: 0 5px;
    border-radius: 8px;
    font-size: 12px;
    box-shadow:
      0 2px 0 #b45309,
      inset 0 1px 0 rgba(255, 255, 255, 0.45);
  }
  .tt-hangar__name { font-size: 15px; }
  .tt-hangar__power {
    min-height: 22px;
    padding: 2px 7px 2px 5px;
    gap: 3px;
    font-size: 12px;
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.1),
      0 2px 0 rgba(8, 3, 28, 0.5);
  }
  .tt-hangar__power .tt-icon { width: 15px; height: 15px; }
  .tt-hangar__star-progress { gap: 5px; }
  .tt-hangar__star-progress .tt-progress { height: 10px; }
  .tt-hangar__star-next { width: 20px; height: 20px; }
  .tt-hangar__stats-list { gap: 3px; }
  .tt-hangar__stat {
    min-height: 24px;
    gap: 5px;
    padding: 1px 5px;
    border-radius: 8px;
  }
  .tt-hangar__stat-icon { width: 19px; height: 19px; }
  .tt-hangar__stat-value { font-size: 16px; }
  .tt-hangar__stat-delta { min-width: 2.2em; font-size: 12.5px; }
  .tt-hangar__upgrade { gap: 12px; }
  .tt-hangar__cost { gap: 4px; }
  .tt-hangar__cost .tt-icon { width: 20px; height: 20px; }
  .tt-hangar__cost-value { font-size: 17px; }
  .tt-hangar__upgrade-btn {
    min-height: 34px;
    padding: 5px 8px;
    gap: 4px;
    border-radius: 10px;
    font-size: 13px;
    box-shadow:
      0 3px 0 var(--tt-btn-edge),
      0 5px 9px rgba(8, 3, 28, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.36);
  }
  .tt-hangar__upgrade-btn.tt-btn:active:not(:disabled):not(.is-disabled) {
    transform: translateY(2px);
    box-shadow:
      0 1px 0 var(--tt-btn-edge),
      0 2px 4px rgba(8, 3, 28, 0.35),
      inset 0 2px 0 rgba(255, 255, 255, 0.28);
  }

  .tt-hangar__carousel {
    gap: 5px;
    padding: 4px 4px 5px;
  }
  .tt-hangar__tank-card {
    height: 96px;
    min-width: 88px;
    padding: 5px;
    border-radius: 13px;
    box-shadow:
      0 4px 0 #4c1d95,
      0 6px 10px rgba(8, 3, 28, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.3);
  }
  .tt-hangar__tank-card.is-selected {
    box-shadow:
      0 0 0 4px #ffffff,
      0 0 14px 2px rgba(255, 255, 255, 0.6),
      0 4px 0 #4c1d95,
      inset 0 2px 0 rgba(255, 255, 255, 0.35);
  }
  .tt-hangar__tank-tier {
    top: 4px;
    left: 4px;
    min-width: 17px;
    padding: 1px 4px;
    border-radius: 6px;
    font-size: 9px;
    box-shadow: 0 1px 0 #b45309;
  }
  .tt-hangar__tank-element {
    top: 4px;
    right: 4px;
    width: 22px;
    height: 22px;
    padding: 2px;
  }
  .tt-hangar__tank-stars { height: 14px; gap: 2px; }
  .tt-hangar__tank-star { width: 12px; height: 12px; }
  .tt-hangar__tank-action .tt-btn {
    min-height: 24px;
    padding: 2px 3px;
    gap: 2px;
    border-radius: 8px;
    font-size: 9.5px;
    box-shadow:
      0 2px 0 var(--tt-btn-edge),
      0 3px 6px rgba(8, 3, 28, 0.35),
      inset 0 1px 0 rgba(255, 255, 255, 0.32);
  }
  .tt-hangar__tank-action .tt-btn__icon svg { width: 12px; height: 12px; }
  .tt-hangar__toast { bottom: 4px; padding: 5px 12px; font-size: 12px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-hangar__star,
  .tt-hangar__weapon,
  .tt-hangar__tank-card,
  .tt-hangar__tank-action .tt-btn,
  .tt-hangar__toast,
  .tt-hangar__nav-square {
    transition: none;
  }
  .tt-hangar__tank-float,
  .tt-hangar__arrow {
    animation: none;
  }
  .tt-hangar__weapon:hover,
  .tt-hangar__tank-card:hover,
  .tt-hangar__nav:hover .tt-hangar__nav-square {
    transform: none;
    filter: none;
  }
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

function tierLabel(config: TankConfig): string {
  return config.tier === 2 ? 'II' : 'I';
}

// Иконка класса/стихии для карточки танка в карусели.
function resolveTankElementIcon(tankId: string): IconName {
  switch (tankId) {
    case 'cryo':
      return 'snowflake';
    case 'inferno':
      return 'fire';
    case 'titan':
      return 'fist';
    case 'groza':
      return 'fire';
    case 'avanguard':
    default:
      return 'shield';
  }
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

interface TankPurchaseInfo {
  buyable: boolean;
  free: boolean;
  scheme: Button3DScheme;
  icon: IconName;
  buttonLabel: string;
  priceValue: string;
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
      priceValue: 'ДАРОМ',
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
      buttonLabel: `КУПИТЬ ${formatNumber(unlock.amount)}`,
      priceValue: formatNumber(unlock.amount),
      conditionText: enough ? 'Можно купить' : 'Не хватает монет',
      hint: enough
        ? `Купить за ${formatNumber(unlock.amount)} монет`
        : `Не хватает монет: нужно ${formatNumber(unlock.amount)}, есть ${formatNumber(progress.coins)}`,
    };
  }

  if (config.tier === 2 && playerLevel < TIER_2_UNLOCK_PLAYER_LEVEL) {
    return {
      buyable: false,
      free: false,
      scheme: 'gold',
      icon: 'gem',
      buttonLabel: `КУПИТЬ ${formatNumber(unlock.amount)}`,
      priceValue: formatNumber(unlock.amount),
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
      priceValue: 'ДАРОМ',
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
    buttonLabel: `КУПИТЬ ${formatNumber(unlock.amount)}`,
    priceValue: formatNumber(unlock.amount),
    conditionText: enough ? 'Можно купить' : 'Не хватает кристаллов',
    hint: enough
      ? `Купить за ${formatNumber(unlock.amount)} кристаллов`
      : `Не хватает кристаллов: нужно ${formatNumber(unlock.amount)}, есть ${formatNumber(progress.gems)}`,
  };
}

interface NavButtonHandle {
  element: HTMLButtonElement;
  square: HTMLElement;
  destroy(): void;
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  ensureHangarStyles();

  const store = ctx.store;
  let destroyed = false;
  let lastProgress: GameProgress = store.getState().progress;
  let hintTimer: number | null = null;
  let weaponModal: ScreenHandle | null = null;
  let dynamicButtons: Button3DHandle[] = [];

  // --- Статический каркас: верхняя панель с кнопкой назад и валютами ---------
  const coinsPill = createCurrencyPill({ kind: 'coins', value: lastProgress.coins });
  const partsPill = createCurrencyPill({ kind: 'parts', value: lastProgress.parts });
  const gemsPill = createCurrencyPill({ kind: 'gems', value: lastProgress.gems });

  const backButton = createButton3D({
    label: 'Назад',
    scheme: 'neutral',
    size: 'sm',
    icon: 'back',
    onClick: () => {
      if (!destroyed) {
        ctx.navigate('campaign');
      }
    },
  });
  backButton.element.title = 'Вернуться к карте кампании';
  backButton.element.setAttribute('aria-label', 'Назад к карте кампании');

  const topbar = el(
    'header',
    { className: 'tt-topbar tt-hangar__topbar' },
    el(
      'div',
      { className: 'tt-topbar__group' },
      backButton.element,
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

  // --- Левая колонка: 3 крупные квадратные голубые кнопки навигации ---------
  const createNavButton = (
    label: string,
    iconName: IconName,
    modifier: string,
    onClick: () => void,
  ): NavButtonHandle => {
    const button = el('button', {
      className: `tt-hangar__nav ${modifier}`,
      attrs: { type: 'button', 'aria-label': label },
    });
    const square = el('span', { className: 'tt-hangar__nav-square' });
    const iconWrap = el('span', { className: 'tt-hangar__nav-icon' });
    iconWrap.append(icon(iconName, 48));
    square.append(iconWrap);
    button.append(square, el('span', { className: 'tt-hangar__nav-label', text: label }));
    const handleClick = (): void => {
      if (!destroyed) {
        onClick();
      }
    };
    button.addEventListener('click', handleClick);
    return {
      element: button,
      square,
      destroy(): void {
        button.removeEventListener('click', handleClick);
      },
    };
  };

  const progressNav = createNavButton('Прогресс', 'progress', 'tt-hangar__nav--progress', () => {
    ctx.navigate('progress');
  });
  const progressDot = createNotificationDot({ visible: false });
  progressNav.square.append(progressDot.element);

  const achievementsNav = createNavButton(
    'Достижения',
    'achievement',
    'tt-hangar__nav--achievements',
    () => {
      ctx.navigate('achievements');
    },
  );
  const achievementsDot = createNotificationDot({ visible: false });
  achievementsNav.square.append(achievementsDot.element);

  const skillsNav = createNavButton('Навыки', 'skill', 'tt-hangar__nav--skills', () => {
    ctx.navigate('skills');
  });
  const skillsDot = createNotificationDot({ visible: false });
  skillsNav.square.append(skillsDot.element);

  const sidebar = el(
    'aside',
    { className: 'tt-hangar__side', attrs: { 'aria-label': 'Навигация ангара' } },
    progressNav.element,
    achievementsNav.element,
    skillsNav.element,
  );

  // --- Динамические области и всплывающая подсказка --------------------------
  const centerPanel = el('section', {
    className: 'tt-hangar__center',
    attrs: { 'aria-label': 'Выбранный танк' },
  });
  const statsPanel = el('aside', {
    className: 'tt-hangar__stats',
    attrs: { 'aria-label': 'Характеристики танка' },
  });
  const carouselEl = el('div', {
    className: 'tt-hangar__carousel',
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
  ): void {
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

    const tankFloat = el('div', { className: 'tt-hangar__tank-float' });
    tankFloat.append(tankSvg(tankId, { golden }));
    const podiumEl = el('div', { className: 'tt-hangar__podium' }, tankFloat);

    const strip = el('div', {
      className: 'tt-hangar__weapons',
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
      const unlockPhrase =
        unlockStar !== undefined ? `при ${unlockStar} звёздах` : 'после повышения звёзд';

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
            : `Оружие «${name}» закрыто: откроется ${unlockPhrase}. Открыть меню оружия`,
          title: unlocked
            ? `${name} · ур. ${weaponLevel}/${META_WEAPON_MAX_LEVEL}${selected ? ' · выбрано для боя' : ''}`
            : `${name} · откроется ${unlockPhrase} (сейчас звёзд: ${stars})`,
        },
        onClick: () => openWeapons(weaponId),
      });

      const iconWrap = el('span', { className: 'tt-hangar__weapon-icon' });
      iconWrap.append(icon(resolveWeaponIcon(meta?.icon), WEAPON_ICON_SIZE));
      button.append(iconWrap);

      if (!unlocked) {
        const lockWrap = el('span', { className: 'tt-hangar__weapon-lock' });
        lockWrap.append(icon('lock', 22));
        const req = el('span', { className: 'tt-hangar__weapon-req' });
        if (unlockStar !== undefined) {
          req.append(el('span', { text: String(unlockStar) }));
        }
        req.append(icon('star', 13));
        lockWrap.append(req);
        button.append(lockWrap);
      }

      const pips = el('span', {
        className: 'tt-hangar__weapon-pips',
        attrs: { 'aria-hidden': 'true' },
      });
      for (let pipIndex = 0; pipIndex < META_WEAPON_MAX_LEVEL; pipIndex += 1) {
        pips.append(
          el('span', {
            className: `tt-hangar__pip${pipIndex < weaponLevel ? ' is-filled' : ''}`,
          }),
        );
      }
      button.append(pips);
      strip.append(button);
    });

    target.append(starRow, podiumEl, strip);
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
        el('span', {
          className: 'tt-hangar__tier-badge',
          text: tierLabel(config),
          attrs: { title: `Тир ${config.tier}`, 'aria-label': `Тир ${config.tier}` },
        }),
        el('h2', { className: 'tt-hangar__name', text: config.name }),
      ),
      el(
        'div',
        {
          className: 'tt-hangar__power',
          attrs: { title: 'Рейтинг Мощи', 'aria-label': `Рейтинг Мощи: ${formatNumber(power)}` },
        },
        icon('tank', POWER_ICON_SIZE),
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
        className: `tt-hangar__star-progress${isMaxStars ? ' is-max' : ''}`,
        attrs: {
          title: isMaxStars
            ? `Максимальная эволюция: ${MAX_TANK_STARS} звёзд`
            : `Карточки для следующей звезды: ${starProgress.current}/${required}`,
        },
      },
      el(
        'div',
        {
          className: 'tt-progress tt-progress--gold',
          attrs: {
            role: 'progressbar',
            'aria-label': isMaxStars
              ? 'Максимальная звезда эволюции'
              : `Прогресс до следующей звезды: ${starProgress.current} из ${required}`,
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
      el('span', { className: 'tt-hangar__star-next' }, icon('star', 26)),
    );

    const statsList = el('div', { className: 'tt-hangar__stats-list' });
    const statDefs: ReadonlyArray<{
      id: string;
      label: string;
      iconName: IconName;
      value: number;
      delta: number | undefined;
    }> = [
      {
        id: 'hp',
        label: 'Щит · Броня',
        iconName: 'shield',
        value: stats.hp,
        delta: deltas?.hp,
      },
      {
        id: 'damage',
        label: 'Огонь · Урон',
        iconName: 'fire',
        value: stats.damage,
        delta: deltas?.damage,
      },
      {
        id: 'fuel',
        label: 'Канистра · Топливо',
        iconName: 'canister',
        value: stats.fuel,
        delta: deltas?.fuel,
      },
    ];

    for (const def of statDefs) {
      const iconWrap = el('span', { className: 'tt-hangar__stat-icon' });
      iconWrap.append(icon(def.iconName, STAT_ICON_SIZE));
      const deltaText = def.delta !== undefined ? formatDelta(def.delta) : '';
      const deltaEl = el('span', {
        className: `tt-hangar__stat-delta${deltaText ? '' : ' is-empty'}`,
        text: deltaText,
      });
      const row = el(
        'div',
        {
          className: 'tt-hangar__stat',
          attrs: {
            'data-stat': def.id,
            title: `${def.label}: ${formatNumber(def.value)}${deltaText ? ` (следующий уровень ${deltaText})` : ''}`,
            'aria-label': `${def.label}: ${formatNumber(def.value)}${deltaText ? `, прирост ${deltaText}` : ''}`,
          },
        },
        iconWrap,
        el('span', { className: 'tt-hangar__stat-value', text: formatNumber(def.value) }),
        deltaEl,
      );
      statsList.append(row);
    }

    let costEl: HTMLElement;
    let actionButton: Button3DHandle;

    if (!owned) {
      const purchase = resolveTankPurchase(tankId, progress);
      costEl = el(
        'div',
        {
          className: `tt-hangar__cost${purchase && !purchase.buyable ? ' is-short' : ''}`,
          attrs: {
            title: purchase?.conditionText ?? 'Покупка недоступна',
            'aria-label': purchase?.conditionText ?? 'Покупка недоступна',
          },
        },
        icon(purchase?.icon ?? 'lock', STAT_ICON_SIZE),
        el('span', {
          className: 'tt-hangar__cost-value',
          text: purchase?.priceValue ?? 'НЕТ',
        }),
      );

      const buyTitle = purchase?.hint ?? 'Покупка недоступна';
      actionButton = createButton3D({
        label: purchase?.free ? 'ЗАБРАТЬ' : 'КУПИТЬ',
        scheme: purchase?.scheme ?? 'neutral',
        size: 'lg',
        icon: purchase?.buyable ? (purchase.icon ?? 'gift') : 'lock',
        disabled: !purchase?.buyable,
        className: 'tt-hangar__upgrade-btn',
        onClick: () => handleBuyTank(tankId),
      });
      actionButton.element.title = buyTitle;
      actionButton.element.setAttribute('aria-label', buyTitle);
      dynamicButtons.push(actionButton);
    } else {
      const canUpgrade = canUpgradeTank(progress, tankId);
      let buttonIcon: IconName;

      if (preview) {
        const isShort = progress.coins < preview.cost;
        costEl = el(
          'div',
          {
            className: `tt-hangar__cost${isShort ? ' is-short' : ''}`,
            attrs: {
              title: isShort
                ? `Не хватает монет: нужно ${formatNumber(preview.cost)}, есть ${formatNumber(progress.coins)}`
                : `Цена улучшения: ${formatNumber(preview.cost)} монет`,
              'aria-label': `Цена улучшения: ${formatNumber(preview.cost)} монет`,
            },
          },
          icon('coin', STAT_ICON_SIZE),
          el('span', {
            className: 'tt-hangar__cost-value',
            text: formatNumber(preview.cost),
          }),
        );
        buttonIcon = canUpgrade ? 'arrow-up' : 'lock';
      } else {
        costEl = el(
          'div',
          {
            className: 'tt-hangar__cost is-max',
            attrs: {
              title: 'Максимальный уровень танка',
              'aria-label': 'Максимальный уровень танка',
            },
          },
          icon('star', STAT_ICON_SIZE),
          el('span', { className: 'tt-hangar__cost-value', text: 'МАКС' }),
        );
        buttonIcon = 'star';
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
        icon: buttonIcon,
        disabled: !canUpgrade,
        className: 'tt-hangar__upgrade-btn',
        onClick: () => handleUpgradeTank(tankId),
      });
      actionButton.element.title = upgradeTitle;
      actionButton.element.setAttribute('aria-label', upgradeTitle);
      if (canUpgrade) {
        const iconWrap = actionButton.element.querySelector<HTMLElement>('.tt-btn__icon');
        iconWrap?.classList.add('tt-hangar__arrow');
      }
      dynamicButtons.push(actionButton);
    }

    const upgradeRow = el('div', { className: 'tt-hangar__upgrade' }, costEl, actionButton.element);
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
      const tierBadge = el('span', {
        className: 'tt-hangar__tank-tier',
        text: tierLabel(config),
        attrs: { 'aria-hidden': 'true', title: `Тир ${config.tier}` },
      });
      const elementBadge = el(
        'span',
        { className: 'tt-hangar__tank-element', attrs: { 'aria-hidden': 'true' } },
        icon(resolveTankElementIcon(tankId), 22),
      );

      if (unlocked) {
        const starsRow = el('span', {
          className: 'tt-hangar__tank-stars',
          attrs: { 'aria-hidden': 'true' },
        });
        for (let index = 0; index < MAX_TANK_STARS; index += 1) {
          const active = index < stars;
          const starWrap = el('span', {
            className: `tt-hangar__tank-star${active ? ' is-active' : ''}`,
          });
          starWrap.append(icon('star', 18));
          starsRow.append(starWrap);
        }

        const card = el(
          'button',
          {
            className: `tt-hangar__tank-card${selected ? ' is-selected' : ''}`,
            attrs: {
              type: 'button',
              'data-tank': tankId,
              'aria-pressed': selected ? 'true' : 'false',
              'aria-label': `${config.name}, тир ${config.tier}, звёзд: ${stars} из ${MAX_TANK_STARS}, уровень ${level}${selected ? ', выбран для боя' : '. Выбрать танк'}`,
            },
            onClick: () => handleSelectTank(tankId),
          },
          art,
          tierBadge,
          elementBadge,
          starsRow,
        );
        cards.push(card);
        continue;
      }

      const purchase = resolveTankPurchase(tankId, progress);
      const buyButton = createButton3D({
        label: purchase?.buttonLabel ?? 'КУПИТЬ',
        scheme: purchase?.scheme ?? 'neutral',
        size: 'sm',
        icon: purchase?.icon ?? 'lock',
        disabled: !purchase?.buyable,
        onClick: () => handleBuyTank(tankId),
      });
      const buyHint = purchase?.hint ?? 'Покупка недоступна';
      buyButton.element.title = buyHint;
      buyButton.element.setAttribute(
        'aria-label',
        `${config.name}: ${buyHint}${purchase?.conditionText ? ` (${purchase.conditionText})` : ''}`,
      );
      dynamicButtons.push(buyButton);

      const card = el(
        'div',
        { className: 'tt-hangar__tank-card is-locked', attrs: { 'data-tank': tankId } },
        art,
        tierBadge,
        elementBadge,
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
    skillsDot.setVisible(shouldShowSkillsBadge(progress));

    const tankId = resolveSelectedTankId(progress);
    const config = getTankConfig(tankId) ?? getTankConfig(STARTING_UNLOCKED_TANK);
    if (!config) {
      return;
    }

    const prevCarouselScroll = carouselEl.scrollLeft;

    destroyDynamicButtons();
    clear(centerPanel);
    clear(statsPanel);
    clear(carouselEl);

    renderPodium(centerPanel, progress, tankId, config);
    renderStats(progress, tankId, config);
    carouselEl.append(...renderCarousel(progress));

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
      progressNav.destroy();
      achievementsNav.destroy();
      skillsNav.destroy();
      progressDot.destroy();
      achievementsDot.destroy();
      skillsDot.destroy();
      backButton.destroy();
      coinsPill.destroy();
      partsPill.destroy();
      gemsPill.destroy();
      root.remove();
    },
  };
};
