// Экран «Ангар» (S8): интерьер базы, подиум выбранного танка со звёздами и полосой
// уникальных иконок оружия, правая панель характеристик с превью апгрейда,
// нижняя карусель всех танков с покупкой, левая колонка крупных кнопок навигации
// и красные точки по селекторам. Чистый DOM/CSS/SVG.

import {
  ICON_NAMES,
  animateCountUp,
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
import type { Button3DHandle, Button3DScheme, IconName, ModalHandle } from '../index';
import { createUpgradeArrow } from '../components/UpgradeArrow';
import {
  hangarAchievementsArt,
  hangarProgressArt,
  hangarSkillsArt,
} from '../components/PropArt';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import { mountTankDisplayRig } from '../../TankDisplayRig';
import type { TankDisplayRigHandle } from '../../TankDisplayRig';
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
  canUnlockTankWithCards,
  getPlayerLevelProgress,
  getPowerRating,
  getStarProgress,
  getStarUpgradeInfo,
  getTankCardUnlockInfo,
  getTankUpgradePreview,
  getWeaponLevel,
  getWeaponUpgradeCost,
} from '../../../meta/logic/progression.ts';
import type { TankStats } from '../../../meta/logic/progression.ts';
import {
  canBuySkin,
  getSelectedSkinId,
  hasUnseenSkins,
  isSkinUnlocked,
} from '../../../meta/logic/skins.ts';
import { SKIN_DEFS, STAR_4_PERKS } from '../../../meta/lootConfig.ts';
import type { SkinDef } from '../../../meta/lootConfig.ts';
import {
  INITIAL_UNLOCKED_WEAPON_SLOTS,
  isHangarWeaponUnlocked,
  shouldShowAchievementsBadge,
  shouldShowProgressBadge,
  shouldShowSkillsBadge,
} from '../../../meta/logic/selectors.ts';
import type { GameProgress, SkinId, SkinRarity, TankId } from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';
import { openWeaponModal } from './WeaponModal';

const STYLE_ID = 'tt-s8-hangar';
const HINT_DURATION_MS = 2400;
const STAR_ICON_SIZE = 38;
const STAT_ICON_SIZE = 28;
const POWER_ICON_SIZE = 20;
const WEAPON_ICON_SIZE = 32;
const TANK_ART_WIDTH = 160;
const SKIN_PREVIEW_WIDTH = 150;
const UPGRADE_COUNT_UP_MS = 720;
const UPGRADE_CELEBRATION_MS = 950;
const SPARK_CLEANUP_MS = 1200;
const MODAL_HINT_DURATION_MS = 2000;

const SKIN_RARITY_COLORS: Readonly<Record<SkinRarity, string>> = {
  common: '#94a3b8',
  rare: '#38bdf8',
  epic: '#a855f7',
  legendary: '#fbbf24',
};

interface SparkSpec {
  dx: number;
  dy: number;
  rot: number;
  delay: number;
  dur: number;
  size: number;
}

// Детерминированный разлёт золотых искр празднования апгрейда (без Math.random).
const UPGRADE_SPARKS: readonly SparkSpec[] = [
  { dx: -108, dy: -62, rot: -120, delay: 0, dur: 0.72, size: 10 },
  { dx: -78, dy: -104, rot: -60, delay: 40, dur: 0.82, size: 7 },
  { dx: -42, dy: -128, rot: 20, delay: 0, dur: 0.76, size: 12 },
  { dx: 0, dy: -142, rot: 140, delay: 30, dur: 0.86, size: 8 },
  { dx: 46, dy: -126, rot: -30, delay: 10, dur: 0.78, size: 11 },
  { dx: 82, dy: -102, rot: 90, delay: 50, dur: 0.84, size: 7 },
  { dx: 112, dy: -60, rot: 160, delay: 0, dur: 0.74, size: 10 },
  { dx: -132, dy: -18, rot: -90, delay: 70, dur: 0.8, size: 6 },
  { dx: 134, dy: -14, rot: 70, delay: 60, dur: 0.82, size: 6 },
  { dx: -66, dy: -34, rot: 200, delay: 90, dur: 0.7, size: 8 },
  { dx: 68, dy: -30, rot: -160, delay: 80, dur: 0.72, size: 8 },
  { dx: 14, dy: -96, rot: 260, delay: 100, dur: 0.76, size: 6 },
];

const HANGAR_CSS = `
.tt-hangar {
  position: relative;
  gap: clamp(6px, 1vh, 10px);
  color: #ffffff;
}

/* Чистый сланцевый фон ангара: глубокий тёмно-синий градиент без полос. */
.tt-hangar::before {
  content: "";
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background:
    radial-gradient(58% 46% at 50% 34%, rgba(56, 189, 248, 0.1), transparent 72%),
    linear-gradient(180deg, #0f172a 0%, #162033 46%, #1e293b 100%);
}
.tt-hangar::after {
  content: "";
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: 30%;
  z-index: -1;
  pointer-events: none;
  background: radial-gradient(50% 70% at 50% 100%, rgba(2, 6, 23, 0.55), transparent 74%);
}

/* --- Верхняя панель ------------------------------------------------------- */
.tt-hangar__topbar {
  flex: 0 0 auto;
  gap: 10px;
  min-height: 52px;
}
.tt-hangar .tt-hangar__title {
  margin: 0;
  font-size: clamp(24px, 2.6vw, 34px);
  font-weight: 900;
  line-height: 1.05;
  white-space: nowrap;
}
.tt-hangar .tt-hangar__topbar .tt-btn--sm {
  min-height: 50px;
  padding: 8px 16px;
  gap: 8px;
  border: none;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  color: #ffffff;
  font-size: 20px;
  font-weight: 900;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
  --tt-btn-text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-hangar .tt-hangar__topbar .tt-btn--sm .tt-btn__icon svg {
  width: 24px;
  height: 24px;
}
.tt-hangar__topbar .tt-btn--sm .tt-btn__icon {
  color: #ffffff;
}
.tt-hangar .tt-hangar__topbar .tt-btn--sm:active:not(:disabled):not(.is-disabled) {
  transform: translateY(2px);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
}
.tt-hangar .tt-hangar__topbar .tt-btn--sm:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: 2px;
}
.tt-hangar__topbar .tt-currency-pill {
  min-height: 48px;
  padding: 5px 16px 5px 9px;
  gap: 8px;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
  color: #ffffff;
  font-size: 20px;
  font-weight: 900;
}
.tt-hangar__topbar .tt-currency-pill__icon,
.tt-hangar__topbar .tt-currency-pill__icon svg {
  width: 30px;
  height: 30px;
}
.tt-hangar__topbar .tt-currency-pill__value {
  color: #ffffff;
  font-size: 20px;
  font-weight: 900;
}

.tt-hangar__body {
  display: flex;
  gap: clamp(8px, 1vw, 14px);
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

/* --- Левая колонка навигации: крупные Pop-Out иллюстрации ---------------- */
.tt-hangar__side {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: clamp(12px, 2.2vh, 24px);
  flex: 0 0 auto;
  width: 164px;
  min-width: 0;
  min-height: 0;
  padding-top: 0;
}
.tt-hangar__nav {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: #ffffff;
  font-family: var(--tt-font);
  cursor: pointer;
  overflow: visible;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
  transition:
    transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1),
    filter 0.14s ease;
}
.tt-hangar__nav-icon {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  width: clamp(84px, 7vw, 108px);
  height: clamp(84px, 7vw, 108px);
  margin-top: -18px;
  pointer-events: none;
  filter: drop-shadow(0 6px 8px rgba(2, 6, 23, 0.5));
  transition:
    transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1),
    filter 0.16s ease;
}
.tt-hangar__nav-icon > svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.tt-hangar__nav-plate {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 46px;
  margin-top: -14px;
  padding: 16px 4px 8px;
  border-radius: 12px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0) 46%),
    linear-gradient(180deg, #38bdf8 0%, #0284c7 100%);
  box-shadow:
    0 4px 0 #075985,
    0 7px 12px rgba(2, 6, 23, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.4),
    inset 0 -2px 0 rgba(0, 0, 0, 0.18);
  transition:
    transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1),
    box-shadow 0.14s ease,
    filter 0.14s ease;
}
@media (hover: hover) {
  .tt-hangar__nav:hover .tt-hangar__nav-icon {
    transform: translateY(-4px) scale(1.05);
    filter: drop-shadow(0 10px 12px rgba(2, 6, 23, 0.55));
  }
  .tt-hangar__nav:hover .tt-hangar__nav-plate {
    filter: brightness(1.08) saturate(1.06);
  }
}
.tt-hangar__nav:active .tt-hangar__nav-plate {
  transform: translateY(4px);
  box-shadow:
    0 0 0 #075985,
    0 3px 6px rgba(2, 6, 23, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.34);
  transition-duration: 0.06s;
}
.tt-hangar__nav:active .tt-hangar__nav-icon {
  transform: translateY(5px) scale(0.96);
  transition-duration: 0.06s;
}
.tt-hangar__nav:focus-visible {
  outline: none;
}
.tt-hangar__nav:focus-visible .tt-hangar__nav-plate {
  outline: 3px solid #ffffff;
  outline-offset: 4px;
}
.tt-hangar__nav-label {
  display: block;
  max-width: 100%;
  color: #ffffff;
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 0;
  line-height: 1.05;
  text-transform: uppercase;
  text-align: center;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
  pointer-events: none;
}
/* Короткая подпись для компактных плиток мобильного ландшафта (см. медиа ниже). */
.tt-hangar__nav-short {
  display: none;
}
.tt-hangar__nav-plate .tt-dot {
  top: -8px;
  right: -6px;
  width: 26px;
  height: 26px;
}

/* --- Центр: звёзды, танк на подиуме, полоса оружия ----------------------- */
.tt-hangar__center {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: clamp(4px, 0.8vh, 8px);
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  padding: clamp(4px, 1vh, 10px) 6px;
  overflow: hidden;
}
.tt-hangar__stars {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(4px, 0.6vw, 8px);
  flex: 0 0 auto;
  height: clamp(34px, 4.4vw, 46px);
}
.tt-hangar__star {
  display: inline-flex;
  width: clamp(34px, 4.4vw, 46px);
  height: clamp(34px, 4.4vw, 46px);
  opacity: 0.92;
  filter: grayscale(1) brightness(0.35) drop-shadow(0 2px 0 rgba(0, 0, 0, 0.35));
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
  background: radial-gradient(
    closest-side,
    rgba(255, 214, 150, 0.42),
    rgba(255, 170, 120, 0.16) 55%,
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
  height: clamp(12px, 2vh, 22px);
  background: radial-gradient(
    closest-side,
    rgba(2, 6, 23, 0.72),
    rgba(2, 6, 23, 0.25) 60%,
    transparent 100%
  );
  transform: translateX(-50%);
  pointer-events: none;
}
/* 5★: усиленное золотое свечение подиума и корона мастера. */
.tt-hangar__podium.is-max-stars::before {
  background: radial-gradient(
    closest-side,
    rgba(253, 224, 71, 0.62),
    rgba(251, 191, 36, 0.28) 55%,
    transparent 78%
  );
  animation: tt-hangar-max-stars-glow 2.8s ease-in-out infinite;
}
@keyframes tt-hangar-max-stars-glow {
  0%,
  100% {
    filter: blur(4px) brightness(1);
    transform: translate(-50%, -50%) scale(1);
  }
  50% {
    filter: blur(4px) brightness(1.32);
    transform: translate(-50%, -50%) scale(1.06);
  }
}
.tt-hangar__podium-crown {
  position: absolute;
  top: 2px;
  left: 50%;
  z-index: 2;
  width: clamp(28px, 3vw, 40px);
  height: clamp(28px, 3vw, 40px);
  transform: translateX(-50%);
  pointer-events: none;
  filter:
    drop-shadow(0 0 10px rgba(253, 224, 71, 0.85))
    drop-shadow(0 2px 2px rgba(0, 0, 0, 0.4));
}
.tt-hangar__podium-crown .tt-icon,
.tt-hangar__podium-crown svg {
  display: block;
  width: 100%;
  height: 100%;
}
/* Точка монтирования 2.5D-рига танка (Трек A.3): контейнер .tt-hangar__tank-float.
   Анимацию покоя (качание корпуса, осмотр башни, ствол, тень) ведёт rAF-риг из TankDisplayRig. */
.tt-hangar__tank-float {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  min-height: 0;
}
.tt-hangar__tank-float svg {
  display: block;
  width: auto;
  height: clamp(110px, 42vh, 364px);
  max-width: 100%;
  max-height: 100%;
}
/* 2.5D-риг живого танка: кликабельный (мышь/тач), без выделения текста при выстреле. */
.tt-hangar__tank-float svg.tt-rig {
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
  overflow: visible;
}
.tt-hangar__tank-float .tt-rig__muzzle,
.tt-hangar__tank-float .tt-rig__fx,
.tt-hangar__tank-float .tt-rig__sparkles {
  pointer-events: none;
}
/* Катки крутятся синхронно с ходом танка (период 4 с = половина 8-секундного цикла рига):
   ±40.4° = DRIVE_AMPLITUDE(5.5) / радиус катка(7.8). Только CSS — без работы в rAF. */
.tt-hangar__tank-float svg.tt-rig .tt-rig__wheel {
  transform-box: view-box;
  animation: tt-rig-wheel-roll 4s linear infinite;
}
@keyframes tt-rig-wheel-roll {
  0%,
  100% {
    transform: rotate(0deg);
  }
  12.5% {
    transform: rotate(28.6deg);
  }
  25% {
    transform: rotate(40.4deg);
  }
  37.5% {
    transform: rotate(28.6deg);
  }
  50% {
    transform: rotate(0deg);
  }
  62.5% {
    transform: rotate(-28.6deg);
  }
  75% {
    transform: rotate(-40.4deg);
  }
  87.5% {
    transform: rotate(-28.6deg);
  }
}
/* Празднование апгрейда: танк подпрыгивает с squash & stretch. */
.tt-hangar__tank-float.is-celebrating {
  animation: tt-hangar-upgrade-jump 0.72s cubic-bezier(0.3, 1.3, 0.5, 1);
}
@keyframes tt-hangar-upgrade-jump {
  0% {
    transform: translateY(0) scale(1, 1);
  }
  18% {
    transform: translateY(6px) scale(1.08, 0.9);
  }
  45% {
    transform: translateY(-26px) scale(0.94, 1.09);
  }
  68% {
    transform: translateY(0) scale(1.06, 0.93);
  }
  84% {
    transform: translateY(-6px) scale(0.98, 1.03);
  }
  100% {
    transform: translateY(0) scale(1, 1);
  }
}
.tt-hangar__podium.is-celebrating::before {
  animation: tt-hangar-spotlight-flash 0.8s ease-out;
}
@keyframes tt-hangar-spotlight-flash {
  0% {
    filter: blur(4px) brightness(1);
    transform: translate(-50%, -50%) scale(1);
  }
  35% {
    filter: blur(4px) brightness(1.55);
    transform: translate(-50%, -50%) scale(1.1);
  }
  100% {
    filter: blur(4px) brightness(1);
    transform: translate(-50%, -50%) scale(1);
  }
}
/* Контейнер золотых искр при апгрейде. */
.tt-hangar__sparks {
  position: absolute;
  left: 50%;
  top: 54%;
  z-index: 4;
  width: 0;
  height: 0;
  pointer-events: none;
}
.tt-hangar__spark {
  position: absolute;
  left: 0;
  top: 0;
  width: var(--spark-size, 10px);
  height: var(--spark-size, 10px);
  border-radius: 0;
  background: radial-gradient(circle at 35% 30%, #fffde7 0%, #fde047 42%, #f59e0b 78%, rgba(180, 83, 9, 0) 100%);
  box-shadow: 0 0 10px rgba(253, 224, 71, 0.9);
  opacity: 0;
  animation: tt-hangar-spark-fly var(--spark-dur, 0.78s) cubic-bezier(0.16, 0.8, 0.4, 1) var(--spark-delay, 0ms) both;
}
.tt-hangar__spark::before {
  content: "";
  position: absolute;
  left: -140%;
  right: -140%;
  top: 40%;
  height: 22%;
  background: linear-gradient(90deg, transparent, rgba(253, 224, 71, 0.9), transparent);
  transform: rotate(-45deg);
  opacity: 0.7;
}
@keyframes tt-hangar-spark-fly {
  0% {
    opacity: 0;
    transform: translate(-50%, -50%) translate(0, 0) scale(0.4) rotate(0deg);
  }
  18% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -50%) translate(var(--spark-dx, 0px), var(--spark-dy, -90px)) scale(1) rotate(var(--spark-rot, 120deg));
  }
}

/* Полоса оружия: яркие Full-Bleed плитки с цветной SVG-графикой. */
.tt-hangar__weapons {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  align-items: stretch;
  gap: clamp(6px, 0.7vw, 10px);
  flex: 0 0 auto;
  width: min(100%, 600px);
  max-width: 100%;
  padding: clamp(8px, 1.2vh, 12px) clamp(4px, 0.6vw, 8px) clamp(2px, 0.4vh, 4px);
  overflow: visible;
}
.tt-hangar__weapon {
  --wp-a: #f59e0b;
  --wp-b: #7c2d12;
  --wp-edge: #451a03;
  --wp-glow: rgba(253, 224, 71, 0.55);
  position: relative;
  display: block;
  width: 100%;
  min-width: 0;
  aspect-ratio: 1 / 1;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: none;
  color: #ffffff;
  font-family: var(--tt-font);
  cursor: pointer;
  overflow: visible;
  transition:
    transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1),
    filter 0.14s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-hangar__weapon--ice {
  --wp-a: #38bdf8;
  --wp-b: #0c4a6e;
  --wp-edge: #082f49;
  --wp-glow: rgba(165, 243, 252, 0.6);
}
.tt-hangar__weapon--fire {
  --wp-a: #fb923c;
  --wp-b: #7f1d1d;
  --wp-edge: #450a0a;
  --wp-glow: rgba(254, 240, 138, 0.62);
}
.tt-hangar__weapon--verdant {
  --wp-a: #84cc16;
  --wp-b: #1a2e05;
  --wp-edge: #142204;
  --wp-glow: rgba(217, 249, 157, 0.55);
}
.tt-hangar__weapon--tech {
  --wp-a: #22d3ee;
  --wp-b: #1e3a8a;
  --wp-edge: #172554;
  --wp-glow: rgba(103, 232, 249, 0.6);
}
.tt-hangar__weapon--blast {
  --wp-a: #f59e0b;
  --wp-b: #7c2d12;
  --wp-edge: #451a03;
  --wp-glow: rgba(253, 224, 71, 0.55);
}
.tt-hangar__weapon-icon {
  position: absolute;
  inset: 0;
  z-index: 0;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(circle at 50% 46%, var(--wp-glow) 0%, transparent 62%),
    repeating-conic-gradient(from 0deg at 50% 50%, rgba(255, 255, 255, 0.14) 0deg 9deg, transparent 9deg 24deg),
    linear-gradient(160deg, var(--wp-a) 0%, var(--wp-b) 100%);
  box-shadow:
    0 4px 0 var(--wp-edge),
    0 7px 12px rgba(2, 6, 23, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.36),
    inset 0 -3px 0 rgba(0, 0, 0, 0.22);
  transition:
    box-shadow 0.14s ease,
    filter 0.14s ease,
    transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.tt-hangar__weapon-icon > svg {
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 3px 3px rgba(2, 6, 23, 0.55));
}
.tt-hangar__weapon:hover {
  transform: translateY(-3px);
  filter: brightness(1.08) saturate(1.05);
}
.tt-hangar__weapon:active {
  transform: translateY(3px) scale(0.96);
  transition-duration: 0.06s;
}
.tt-hangar__weapon:active .tt-hangar__weapon-icon {
  box-shadow:
    0 1px 0 var(--wp-edge),
    0 2px 4px rgba(2, 6, 23, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.32);
}
.tt-hangar__weapon:focus-visible {
  outline: none;
}
.tt-hangar__weapon:focus-visible .tt-hangar__weapon-icon {
  outline: 3px solid #ffffff;
  outline-offset: 2px;
}
.tt-hangar__weapon.is-selected .tt-hangar__weapon-icon {
  box-shadow:
    0 0 0 3px #ffffff,
    0 0 16px rgba(255, 255, 255, 0.55),
    0 4px 0 var(--wp-edge),
    inset 0 2px 0 rgba(255, 255, 255, 0.5);
}
.tt-hangar__weapon.is-locked .tt-hangar__weapon-icon {
  filter: grayscale(0.55) brightness(0.72) saturate(0.7);
}
.tt-hangar__weapon.is-locked .tt-hangar__weapon-icon::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: rgba(15, 23, 42, 0.38);
}
.tt-hangar__weapon.is-locked .tt-hangar__weapon-pips {
  display: none;
}
.tt-hangar__weapon-lock {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  color: #ffffff;
  transform: translate(-50%, -50%);
  pointer-events: none;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.65));
}
.tt-hangar__weapon-lock > .tt-icon {
  width: clamp(24px, 2.8vw, 34px);
  height: clamp(24px, 2.8vw, 34px);
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.6));
}
.tt-hangar__weapon-req {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 6px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.82);
  color: #ffffff;
  font-size: 16px;
  font-weight: 900;
  line-height: 1.1;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-hangar__weapon-req .tt-icon {
  width: 1em;
  height: 1em;
}
.tt-hangar__weapon-pips {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(3px, 0.5vw, 5px);
  height: auto;
  padding: clamp(5px, 0.8vh, 8px) 2px clamp(5px, 0.7vh, 7px);
  border-radius: 0 0 12px 12px;
  background: linear-gradient(180deg, rgba(15, 23, 42, 0) 0%, rgba(15, 23, 42, 0.78) 58%);
  pointer-events: none;
}
.tt-hangar__pip {
  width: clamp(8px, 0.85vw, 11px);
  height: clamp(8px, 0.85vw, 11px);
  border-radius: 3px;
  background: rgba(15, 23, 42, 0.72);
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.42);
  transform: rotate(45deg);
}
.tt-hangar__pip.is-filled {
  background: linear-gradient(135deg, #fff7c2, #fde047 50%, #f59e0b);
  box-shadow: 0 0 6px rgba(253, 224, 71, 0.8);
}
.tt-hangar__weapon .upgrade-arrow-indicator {
  top: -10px;
  right: -8px;
  width: 28px;
  height: 32px;
}

/* --- Правая панель характеристик: сланцевая карточка 12px ----------------- */
.tt-hangar__stats {
  display: flex;
  flex-direction: column;
  align-self: center;
  gap: clamp(6px, 1.3vh, 12px);
  flex: 0 0 auto;
  width: clamp(300px, 34vw, 380px);
  min-width: 0;
  min-height: 0;
  max-height: 100%;
  padding: clamp(10px, 1.6vh, 16px);
  border: 0;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  color: #ffffff;
  overflow: hidden;
  box-shadow:
    0 12px 26px rgba(2, 6, 23, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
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
  flex: 1 1 auto;
  gap: 10px;
  min-width: 0;
}
.tt-hangar__tier-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  min-width: 42px;
  height: 42px;
  padding: 0 10px;
  border-radius: 12px;
  background: linear-gradient(180deg, #475569, #334155);
  color: #ffffff;
  font-size: 20px;
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 3px 0 #1e293b,
    inset 0 2px 0 rgba(255, 255, 255, 0.22);
}
.tt-hangar__name {
  margin: 0;
  min-width: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(22px, 2.4vw, 30px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.01em;
  text-overflow: ellipsis;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-hangar__skins-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  flex: 0 0 auto;
  min-width: 40px;
  min-height: 40px;
  padding: 4px 10px;
  border: 0;
  border-radius: 10px;
  background: linear-gradient(180deg, #475569, #334155);
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.03em;
  line-height: 1;
  cursor: pointer;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 2px 0 #1e293b,
    inset 0 1px 0 rgba(255, 255, 255, 0.22);
  -webkit-tap-highlight-color: transparent;
}
@media (hover: hover) {
  .tt-hangar__skins-btn:hover {
    filter: brightness(1.1);
  }
}
.tt-hangar__skins-btn:active {
  transform: translateY(1px);
  box-shadow:
    0 0 0 #1e293b,
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.tt-hangar__skins-btn:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: 2px;
}
.tt-hangar__skins-btn .tt-icon {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
}
.tt-hangar__skins-btn-label {
  pointer-events: none;
}
.tt-hangar__skins-btn .tt-dot {
  top: -7px;
  right: -7px;
  width: 18px;
  height: 18px;
}
.tt-hangar__power {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  min-height: 42px;
  padding: 4px 12px 4px 8px;
  border: none;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  font-size: clamp(22px, 2vw, 26px);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  backdrop-filter: blur(4px);
}
.tt-hangar__power .tt-icon {
  width: clamp(22px, 2vw, 26px);
  height: clamp(22px, 2vw, 26px);
  color: #ffffff;
}

.tt-hangar__star-progress {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.tt-hangar__star-progress .tt-progress {
  flex: 1 1 auto;
  min-width: 0;
  height: clamp(14px, 1.8vh, 18px);
  border-radius: 8px;
}
.tt-hangar__star-progress .tt-progress__fill {
  border-radius: 8px;
}
.tt-hangar__star-next {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(28px, 2.6vw, 34px);
  height: clamp(28px, 2.6vw, 34px);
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
.tt-hangar__star-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  color: #fde68a;
  font-size: clamp(13px, 1.25vw, 15px);
  font-weight: 800;
  line-height: 1.15;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
}
.tt-hangar__star-meta.is-max {
  justify-content: center;
  color: #fde047;
}
.tt-hangar__star-cards {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-hangar__star-cost {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  white-space: nowrap;
}
.tt-hangar__star-cost .tt-icon {
  width: 16px;
  height: 16px;
}
.tt-hangar__perk {
  min-width: 0;
  padding: 4px 8px;
  overflow: hidden;
  border-radius: 8px;
  font-size: clamp(12px, 1.15vw, 14px);
  font-weight: 800;
  line-height: 1.2;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-hangar__perk.is-active {
  color: #ffffff;
  background: linear-gradient(180deg, rgba(163, 230, 53, 0.28), rgba(77, 124, 15, 0.32));
  box-shadow:
    0 0 0 1px rgba(163, 230, 53, 0.6),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
}
.tt-hangar__perk.is-preview {
  color: rgba(226, 232, 240, 0.68);
  background: rgba(15, 23, 42, 0.45);
}

.tt-hangar__stats-list {
  display: flex;
  flex-direction: column;
  gap: clamp(4px, 0.9vh, 8px);
  min-width: 0;
}
.tt-hangar__stat {
  display: flex;
  align-items: center;
  gap: clamp(8px, 1vw, 12px);
  min-width: 0;
  min-height: clamp(32px, 5.6vh, 52px);
  padding: 2px clamp(8px, 1vw, 12px);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.72);
}
.tt-hangar__stat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(28px, 2.6vw, 36px);
  height: clamp(28px, 2.6vw, 36px);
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
  font-size: clamp(28px, 2.4vw, 34px);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-hangar__stat-delta {
  flex: 0 0 auto;
  margin-left: auto;
  min-width: 2.2em;
  color: #ffffff;
  font-size: clamp(24px, 2vw, 28px);
  font-weight: 900;
  line-height: 1;
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-hangar__stat-delta.is-empty {
  visibility: hidden;
}
/* Вспышка строки стата и подскок цифр при успешном апгрейде. */
.tt-hangar__stat.is-upgraded {
  animation: tt-hangar-stat-flash 0.85s ease-out;
}
.tt-hangar__stat.is-upgraded .tt-hangar__stat-value {
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  animation: tt-hangar-stat-pop 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
}
@keyframes tt-hangar-stat-flash {
  0% {
    background: rgba(163, 230, 53, 0.42);
    box-shadow:
      0 0 0 2px rgba(163, 230, 53, 0.75),
      0 0 18px rgba(163, 230, 53, 0.5);
  }
  100% {
    background: rgba(15, 23, 42, 0.72);
    box-shadow: none;
  }
}
@keyframes tt-hangar-stat-pop {
  0% {
    transform: scale(0.86);
  }
  45% {
    transform: scale(1.16);
  }
  100% {
    transform: scale(1);
  }
}

/* Футер панели: строка «цена + кнопка уровня», под ней — кнопка звезды. */
.tt-hangar__upgrade {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  flex-shrink: 0;
  margin-top: auto;
  min-width: 0;
}
.tt-hangar__upgrade-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.tt-hangar__cost {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 auto;
  min-width: 0;
  color: #ffffff;
}
.tt-hangar__cost .tt-icon {
  flex: 0 0 auto;
  width: clamp(28px, 2.4vw, 34px);
  height: clamp(28px, 2.4vw, 34px);
  filter: drop-shadow(0 2px 1px rgba(0, 0, 0, 0.4));
}
.tt-hangar__cost-value {
  min-width: 0;
  color: inherit;
  font-size: clamp(28px, 2.4vw, 34px);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-hangar__cost.is-short {
  color: #ffffff;
}
.tt-hangar__cost.is-max {
  color: #ffffff;
}
.tt-hangar__upgrade-btn-wrap {
  position: relative;
  display: flex;
  flex: 0 0 auto;
}
.tt-hangar__upgrade-btn-wrap .upgrade-arrow-indicator {
  top: -14px;
  right: -8px;
  width: 32px;
  height: 36px;
}
.tt-hangar .tt-hangar__upgrade-btn {
  flex: 0 0 auto;
  min-height: clamp(58px, 8vh, 66px);
  padding: 10px 16px;
  gap: 8px;
  border-radius: 12px;
  color: #ffffff;
  font-size: 22px;
  font-weight: 900;
  --tt-btn-text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-hangar__upgrade-btn .tt-btn__icon svg {
  width: 1.15em;
  height: 1.15em;
  filter: drop-shadow(0 1px 0 rgba(0, 0, 0, 0.35));
}
.tt-hangar__star-upgrade-btn-wrap {
  position: relative;
  display: flex;
}
.tt-hangar__star-upgrade-btn-wrap .upgrade-arrow-indicator {
  top: -10px;
  right: -5px;
  width: 24px;
  height: 28px;
}
.tt-hangar .tt-hangar__star-upgrade-btn {
  width: 100%;
  min-height: 44px;
  padding: 6px 10px;
  gap: 8px;
  border-radius: 10px;
  color: #ffffff;
  font-size: 16px;
  font-weight: 900;
  letter-spacing: 0.02em;
  --tt-btn-text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-hangar__star-upgrade-btn .tt-btn__icon svg {
  width: 18px;
  height: 18px;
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

/* --- Нижняя карусель танков на всю ширину --------------------------------- */
.tt-hangar__carousel {
  display: flex;
  align-items: stretch;
  gap: clamp(8px, 0.9vw, 12px);
  flex: 0 0 auto;
  width: 100%;
  min-width: 0;
  padding: clamp(8px, 1.4vh, 12px) 6px clamp(6px, 1vh, 10px);
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.55) transparent;
}
.tt-hangar__carousel::-webkit-scrollbar {
  height: 8px;
}
.tt-hangar__carousel::-webkit-scrollbar-thumb {
  border-radius: 8px;
  background: rgba(148, 163, 184, 0.5);
}
.tt-hangar__tank-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-end;
  flex: 1 1 180px;
  min-width: 180px;
  height: clamp(112px, 21vh, 164px);
  padding: clamp(6px, 0.9vh, 10px) clamp(6px, 0.8vw, 10px);
  border: 0;
  border-radius: 12px;
  color: #ffffff;
  font-family: var(--tt-font);
  text-align: center;
  cursor: pointer;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0) 42%),
    linear-gradient(165deg, #334155 0%, #1e293b 100%);
  box-shadow:
    0 5px 0 #0f172a,
    0 10px 18px rgba(2, 6, 23, 0.42),
    inset 0 2px 0 rgba(255, 255, 255, 0.14);
  transition:
    transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1),
    box-shadow 0.14s ease,
    filter 0.14s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-hangar__tank-card:hover {
  transform: translateY(-3px);
  filter: brightness(1.06) saturate(1.04);
}
.tt-hangar__tank-card:active {
  transform: translateY(3px) scale(0.98);
  transition-duration: 0.06s;
}
.tt-hangar__tank-card:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: 3px;
}
/* Карточка танка, который можно купить: золотое свечение и вращающиеся лучи. */
.tt-hangar__tank-card.is-buyable {
  background:
    radial-gradient(120% 90% at 50% 0%, rgba(253, 224, 71, 0.28), transparent 62%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0) 42%),
    linear-gradient(165deg, #334155 0%, #1e293b 100%);
  box-shadow:
    0 0 0 3px rgba(253, 224, 71, 0.85),
    0 0 18px rgba(253, 224, 71, 0.35),
    0 5px 0 #0f172a,
    0 10px 18px rgba(2, 6, 23, 0.42),
    inset 0 2px 0 rgba(255, 255, 255, 0.16);
}
.tt-hangar__card-rays {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
}
.tt-hangar__card-rays::before {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: 190%;
  aspect-ratio: 1 / 1;
  background: repeating-conic-gradient(
    from 0deg,
    rgba(255, 251, 235, 0.24) 0deg 11deg,
    transparent 11deg 24deg
  );
  transform: translate(-50%, -50%);
  animation: tt-sunburst-spin 14s linear infinite;
}
.tt-hangar__tank-card > .tt-hangar__tank-art,
.tt-hangar__tank-card > .tt-hangar__tank-stars,
.tt-hangar__tank-card > .tt-hangar__tank-action,
.tt-hangar__tank-card > .tt-hangar__card-progress {
  position: relative;
  z-index: 1;
}
/* Стрелка апгрейда над карточкой: правее значка стихии, чтобы не перекрывать его. */
.tt-hangar__tank-card .upgrade-arrow-indicator {
  top: -8px;
  right: 34px;
  width: 24px;
  height: 28px;
  z-index: 6;
}
.tt-hangar__tank-card.is-selected {
  box-shadow:
    0 0 0 4px #ffffff,
    0 0 18px 2px rgba(255, 255, 255, 0.45),
    0 5px 0 #0f172a,
    0 12px 20px rgba(2, 6, 23, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.2);
}
.tt-hangar__tank-card.is-locked {
  cursor: default;
}
.tt-hangar__tank-card.is-locked:hover {
  transform: none;
  filter: none;
}
.tt-hangar__tank-card.is-ready {
  background:
    radial-gradient(120% 90% at 50% 0%, rgba(163, 230, 53, 0.3), transparent 62%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0) 42%),
    linear-gradient(165deg, #334155 0%, #1e293b 100%);
  box-shadow:
    0 0 0 3px rgba(163, 230, 53, 0.85),
    0 0 14px rgba(163, 230, 53, 0.35),
    0 5px 0 #0f172a,
    0 10px 18px rgba(2, 6, 23, 0.42),
    inset 0 2px 0 rgba(255, 255, 255, 0.16);
  animation: tt-hangar-ready-pulse 1.6s ease-in-out infinite;
}
.tt-hangar__tank-card.is-locked.is-ready .tt-hangar__tank-art {
  opacity: 1;
  filter: none;
}
@keyframes tt-hangar-ready-pulse {
  0%,
  100% {
    box-shadow:
      0 0 0 3px rgba(163, 230, 53, 0.85),
      0 0 14px rgba(163, 230, 53, 0.35),
      0 5px 0 #0f172a,
      0 10px 18px rgba(2, 6, 23, 0.42),
      inset 0 2px 0 rgba(255, 255, 255, 0.16);
  }
  50% {
    box-shadow:
      0 0 0 3px rgba(190, 242, 100, 1),
      0 0 24px rgba(163, 230, 53, 0.7),
      0 5px 0 #0f172a,
      0 10px 18px rgba(2, 6, 23, 0.42),
      inset 0 2px 0 rgba(255, 255, 255, 0.22);
  }
}
.tt-hangar__card-progress {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  margin-bottom: 3px;
  pointer-events: none;
}
.tt-hangar__card-progress .tt-progress {
  width: 100%;
  height: 8px;
  border-radius: 4px;
}
.tt-hangar__card-progress-text {
  overflow: hidden;
  color: #fde68a;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.1;
  text-align: center;
  text-overflow: ellipsis;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.5);
  white-space: nowrap;
}
.tt-hangar__unlock-wrap {
  position: relative;
  display: flex;
  width: 100%;
}
.tt-hangar__unlock-wrap .tt-btn {
  width: 100%;
}
.tt-hangar__unlock-badge {
  position: absolute;
  top: -7px;
  right: -5px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  background: linear-gradient(180deg, #fde047, #f59e0b);
  color: #7c2d12;
  font-size: 14px;
  font-weight: 900;
  line-height: 1;
  box-shadow:
    0 2px 0 #92400e,
    0 0 10px rgba(253, 224, 71, 0.7);
  pointer-events: none;
  animation: tt-hangar-unlock-badge 1.2s ease-in-out infinite;
}
@keyframes tt-hangar-unlock-badge {
  0%,
  100% {
    transform: translateY(0) scale(1);
  }
  50% {
    transform: translateY(-2px) scale(1.08);
  }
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
  filter: drop-shadow(0 4px 4px rgba(2, 6, 23, 0.45));
}
.tt-hangar__tank-card.is-locked .tt-hangar__tank-art {
  opacity: 0.9;
  filter: saturate(0.7) brightness(0.88);
}
.tt-hangar__tank-tier {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  padding: 3px 7px;
  border-radius: 8px;
  background: linear-gradient(180deg, #475569, #334155);
  color: #ffffff;
  font-size: 16px;
  font-weight: 900;
  line-height: 1.1;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: 0 2px 0 #0f172a;
  pointer-events: none;
}
.tt-hangar__tank-element {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: clamp(30px, 2.6vw, 38px);
  height: clamp(30px, 2.6vw, 38px);
  padding: 4px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.72);
  pointer-events: none;
}
.tt-hangar__tank-element svg {
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 2px 2px rgba(2, 6, 23, 0.5));
}
.tt-hangar__tank-stars {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(2px, 0.4vw, 5px);
  flex: 0 0 auto;
  height: clamp(18px, 2.4vh, 24px);
  pointer-events: none;
}
.tt-hangar__tank-star {
  display: inline-flex;
  width: clamp(16px, 1.5vw, 20px);
  height: clamp(16px, 1.5vw, 20px);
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
  min-height: 58px;
  padding: 6px 6px;
  gap: 4px;
  border-radius: 12px;
  color: #ffffff;
  font-size: 20px;
  letter-spacing: 0.01em;
  --tt-btn-text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 3px 0 var(--tt-btn-edge),
    0 5px 9px rgba(2, 6, 23, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.36);
}
.tt-hangar__tank-action .tt-btn:active:not(:disabled):not(.is-disabled) {
  transform: translateY(2px);
  box-shadow:
    0 1px 0 var(--tt-btn-edge),
    0 2px 4px rgba(2, 6, 23, 0.35),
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
  bottom: 10px;
  z-index: 8;
  max-width: calc(100% - 24px);
  padding: 10px 20px;
  border: 0;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.88);
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.3;
  text-align: center;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: 0 4px 14px rgba(2, 6, 23, 0.4);
  backdrop-filter: blur(4px);
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, 6px);
  transition: opacity 0.16s ease, transform 0.16s ease;
}
.tt-hangar__toast.is-visible {
  opacity: 1;
  transform: translate(-50%, 0);
}

/* Компактный режим для невысоких и узких экранов (мобильный ландшафт) */
@media (max-height: 560px), (max-width: 820px) {
  .tt-hangar { gap: 4px; }
  .tt-hangar__topbar { min-height: 38px; gap: 6px; }
  .tt-hangar .tt-hangar__title { font-size: 20px; }
  .tt-hangar .tt-hangar__topbar .tt-btn--sm {
    min-height: 36px;
    padding: 5px 10px;
    gap: 5px;
    border-radius: 10px;
    font-size: 16px;
  }
  .tt-hangar .tt-hangar__topbar .tt-btn--sm .tt-btn__icon svg {
    width: 18px;
    height: 18px;
  }
  .tt-hangar__topbar .tt-currency-pill {
    min-height: 36px;
    padding: 3px 10px 3px 6px;
    gap: 5px;
    border-radius: 10px;
    font-size: 16px;
  }
  .tt-hangar__topbar .tt-currency-pill__icon,
  .tt-hangar__topbar .tt-currency-pill__icon svg {
    width: 22px;
    height: 22px;
  }
  .tt-hangar__topbar .tt-currency-pill__value {
    font-size: 16px;
  }

  .tt-hangar__body { gap: 6px; }

  .tt-hangar__side { width: 124px; gap: 4px; }
  .tt-hangar__nav-icon {
    width: 38px;
    height: 38px;
    margin-top: -8px;
  }
  .tt-hangar__nav-plate {
    min-height: 28px;
    margin-top: -8px;
    padding: 8px 2px 3px;
    border-radius: 10px;
    box-shadow:
      0 3px 0 #075985,
      0 5px 8px rgba(2, 6, 23, 0.4),
      inset 0 1px 0 rgba(255, 255, 255, 0.36);
  }
  .tt-hangar__nav-label {
    font-size: 16px;
    letter-spacing: -0.02em;
    line-height: 1;
  }
  .tt-hangar__nav-plate .tt-dot {
    width: 20px;
    height: 20px;
    top: -6px;
    right: -6px;
  }

  .tt-hangar__center { padding: 2px 4px; gap: 3px; }
  .tt-hangar__stars { gap: 3px; height: 28px; }
  .tt-hangar__star { width: 28px; height: 28px; }
  .tt-hangar__tank-float svg { height: 100%; }
  .tt-hangar__weapons {
    gap: 3px;
    padding: 5px 2px 2px;
  }
  .tt-hangar__weapon { border-radius: 10px; }
  .tt-hangar__weapon.is-selected .tt-hangar__weapon-icon {
    box-shadow:
      0 0 0 2px #ffffff,
      0 3px 0 var(--wp-edge),
      inset 0 1px 0 rgba(255, 255, 255, 0.45);
  }
  .tt-hangar__weapon-lock { gap: 1px; }
  .tt-hangar__weapon-lock > .tt-icon {
    width: clamp(18px, 2.4vw, 24px);
    height: clamp(18px, 2.4vw, 24px);
  }
  .tt-hangar__weapon-req { padding: 1px 2px; font-size: 16px; line-height: 1; }
  .tt-hangar__weapon-pips {
    gap: 1px;
    padding: 3px 2px 3px;
    border-radius: 0 0 10px 10px;
  }
  .tt-hangar__pip {
    width: clamp(6px, 0.8vw, 9px);
    height: clamp(6px, 0.8vw, 9px);
  }
  .tt-hangar__weapon .upgrade-arrow-indicator {
    top: -8px;
    right: -5px;
    width: 22px;
    height: 26px;
  }

  .tt-hangar__stats {
    width: clamp(224px, 33vw, 244px);
    padding: 6px;
    gap: 3px;
    border-radius: 12px;
  }
  .tt-hangar__head { gap: 4px; }
  .tt-hangar__identity { gap: 5px; }
  .tt-hangar .tt-hangar__skins-btn {
    min-width: 40px;
    min-height: 40px;
    padding: 2px 6px;
    gap: 3px;
    border-radius: 8px;
    font-size: 11px;
  }
  .tt-hangar .tt-hangar__skins-btn .tt-icon { width: 14px; height: 14px; }
  .tt-hangar .tt-hangar__skins-btn-label { display: none; }
  .tt-hangar .tt-hangar__skins-btn .tt-dot { top: -5px; right: -5px; width: 15px; height: 15px; }
  .tt-hangar__tier-badge {
    min-width: 26px;
    height: 26px;
    padding: 0 6px;
    border-radius: 8px;
    font-size: 16px;
    box-shadow:
      0 2px 0 #1e293b,
      inset 0 1px 0 rgba(255, 255, 255, 0.22);
  }
  .tt-hangar .tt-hangar__name { font-size: 20px; }
  .tt-hangar__power {
    min-height: 26px;
    padding: 2px 7px 2px 5px;
    gap: 4px;
    border-radius: 8px;
    font-size: 18px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.25);
  }
  .tt-hangar__power .tt-icon { width: 18px; height: 18px; }
  .tt-hangar__star-progress { gap: 6px; }
  .tt-hangar__star-progress .tt-progress { height: 12px; border-radius: 6px; }
  .tt-hangar__star-next { width: 20px; height: 20px; }
  .tt-hangar__star-meta { font-size: 12px; gap: 4px; }
  .tt-hangar__star-cost .tt-icon { width: 13px; height: 13px; }
  .tt-hangar__perk { padding: 2px 5px; border-radius: 6px; font-size: 11px; }
  .tt-hangar__stats-list { gap: 2px; }
  .tt-hangar__stat {
    min-height: 26px;
    gap: 6px;
    padding: 1px 6px;
    border-radius: 8px;
  }
  .tt-hangar__stat-icon { width: 22px; height: 22px; }
  .tt-hangar .tt-hangar__stat-value { font-size: 24px; }
  .tt-hangar__stat-delta { min-width: 2em; font-size: 18px; }

  .tt-hangar__upgrade { gap: 4px; }
  .tt-hangar__upgrade-row { gap: 2px; }
  .tt-hangar .tt-hangar__star-upgrade-btn {
    min-height: 40px;
    padding: 4px 6px;
    gap: 4px;
    border-radius: 8px;
    font-size: 14px;
    letter-spacing: 0;
  }
  .tt-hangar__star-upgrade-btn .tt-btn__icon svg { width: 14px; height: 14px; }
  .tt-hangar__star-upgrade-btn-wrap .upgrade-arrow-indicator {
    top: -8px;
    right: -5px;
    width: 20px;
    height: 24px;
  }
  .tt-hangar__cost { gap: 2px; }
  .tt-hangar__cost .tt-icon { width: 18px; height: 18px; }
  .tt-hangar .tt-hangar__cost-value { font-size: 20px; }
  .tt-hangar .tt-hangar__upgrade-btn {
    min-height: 58px;
    padding: 6px 4px;
    gap: 2px;
    border-radius: 10px;
    font-size: 20px;
    letter-spacing: 0;
  }
  .tt-hangar__upgrade-btn .tt-btn__icon svg { width: 16px; height: 16px; }
  .tt-hangar__upgrade-btn-wrap .upgrade-arrow-indicator {
    top: -10px;
    right: -5px;
    width: 24px;
    height: 28px;
  }

  .tt-hangar__carousel {
    gap: 8px;
    padding: 6px 4px 4px;
  }
  .tt-hangar__tank-card {
    flex: 1 0 176px;
    min-width: 176px;
    height: 104px;
    padding: 4px 6px;
    border-radius: 12px;
    box-shadow:
      0 4px 0 #0f172a,
      0 6px 10px rgba(2, 6, 23, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.14);
  }
  .tt-hangar__tank-card.is-selected {
    box-shadow:
      0 0 0 4px #ffffff,
      0 0 14px 2px rgba(255, 255, 255, 0.45),
      0 4px 0 #0f172a,
      inset 0 2px 0 rgba(255, 255, 255, 0.2);
  }
  .tt-hangar__tank-card.is-buyable {
    box-shadow:
      0 0 0 3px rgba(253, 224, 71, 0.85),
      0 0 14px rgba(253, 224, 71, 0.35),
      0 4px 0 #0f172a,
      0 6px 10px rgba(2, 6, 23, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.14);
  }
  .tt-hangar__tank-card .upgrade-arrow-indicator {
    top: -5px;
    right: 28px;
    width: 20px;
    height: 24px;
  }
  .tt-hangar__tank-tier {
    top: 4px;
    left: 4px;
    min-width: 22px;
    padding: 2px 6px;
    border-radius: 8px;
    font-size: 16px;
    box-shadow: 0 2px 0 #0f172a;
  }
  .tt-hangar__tank-element {
    top: 4px;
    right: 4px;
    width: 26px;
    height: 26px;
    padding: 3px;
    border-radius: 8px;
  }
  .tt-hangar__tank-stars { height: 16px; gap: 2px; }
  .tt-hangar__tank-star { width: 14px; height: 14px; }
  .tt-hangar__tank-action .tt-btn {
    min-height: 58px;
    padding: 4px 4px;
    gap: 3px;
    border-radius: 10px;
    font-size: 20px;
    box-shadow:
      0 2px 0 var(--tt-btn-edge),
      0 3px 6px rgba(2, 6, 23, 0.35),
      inset 0 1px 0 rgba(255, 255, 255, 0.32);
  }
  .tt-hangar__tank-action .tt-btn__icon svg { width: 18px; height: 18px; }
  .tt-hangar__card-progress { margin-bottom: 2px; gap: 1px; }
  .tt-hangar__card-progress .tt-progress { height: 6px; border-radius: 3px; }
  .tt-hangar__card-progress-text { font-size: 10px; }
  .tt-hangar__unlock-badge { top: -5px; right: -4px; width: 16px; height: 16px; font-size: 11px; }
  .tt-hangar__toast {
    bottom: 4px;
    padding: 6px 14px;
    border-radius: 10px;
    font-size: 16px;
  }
}

@media (max-height: 430px) {
  .tt-hangar__star-progress {
    display: none;
  }
}

/* Мобильный ландшафт (844×390, 844×280, 640×360): жёсткая сетка экрана.
   Строки: шапка 38px + тело 1fr + карусель 70px; в теле 3 колонки:
   плитки навигации 50–60px, танк на подиуме (минимум 90px) с полосой оружия,
   компактная панель характеристик с полностью видимой кнопкой улучшения. */
@media (orientation: landscape) and (max-height: 480px) and (min-width: 600px) {
  .tt-hangar.tt-screen {
    --tt-land-nav: clamp(50px, min(16vh, 9vw), 60px);
    --tt-land-nav-plate: clamp(15px, 4.2vh, 17px);
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
    gap: 3px;
    height: 100%;
    min-height: 0;
  }

  /* --- Шапка: 38–44px ------------------------------------------------------ */
  .tt-hangar .tt-hangar__topbar {
    height: clamp(38px, 11vh, 44px);
    min-height: clamp(38px, 11vh, 44px);
    gap: 8px;
  }
  .tt-hangar .tt-hangar__topbar .tt-topbar__group {
    gap: 6px;
  }
  .tt-hangar .tt-hangar__title {
    font-size: 20px;
  }
  .tt-hangar .tt-hangar__topbar .tt-btn--sm {
    min-height: clamp(38px, 10.6vh, 42px);
    height: clamp(38px, 10.6vh, 42px);
    padding: 2px 10px;
    gap: 5px;
    border-radius: 10px;
    font-size: 17px;
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.28);
  }
  .tt-hangar .tt-hangar__topbar .tt-btn--sm .tt-btn__icon svg {
    width: 20px;
    height: 20px;
  }
  .tt-hangar .tt-hangar__topbar .tt-currency-pill {
    min-height: clamp(38px, 10.6vh, 42px);
    height: clamp(38px, 10.6vh, 42px);
    padding: 2px 10px 2px 6px;
    gap: 5px;
    border-radius: 10px;
    font-size: 17px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.25);
  }
  .tt-hangar .tt-hangar__topbar .tt-currency-pill__icon,
  .tt-hangar .tt-hangar__topbar .tt-currency-pill__icon svg {
    width: 26px;
    height: 26px;
  }
  .tt-hangar .tt-hangar__topbar .tt-currency-pill__value {
    font-size: 17px;
  }

  /* --- Тело: 3 колонки ----------------------------------------------------- */
  .tt-hangar .tt-hangar__body {
    display: grid;
    grid-template-columns: var(--tt-land-nav) minmax(0, 1fr) clamp(232px, 29vw, 262px);
    align-items: stretch;
    gap: 6px;
    height: 100%;
    min-height: 0;
  }

  /* --- Левая колонка: 3 квадратные плитки 50–60px ------------------------- */
  .tt-hangar .tt-hangar__side {
    width: auto;
    align-items: stretch;
    justify-content: center;
    gap: clamp(3px, 1.2vh, 6px);
    padding-top: 0;
  }
  .tt-hangar .tt-hangar__nav {
    position: relative;
    display: block;
    flex: 0 0 auto;
    width: 100%;
    height: var(--tt-land-nav);
    padding: 0;
    border-radius: 10px;
    background:
      linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 46%),
      linear-gradient(180deg, #38bdf8 0%, #0284c7 100%);
    box-shadow:
      0 3px 0 #075985,
      0 4px 8px rgba(2, 6, 23, 0.4),
      inset 0 1px 0 rgba(255, 255, 255, 0.36);
  }
  .tt-hangar .tt-hangar__nav-icon {
    position: absolute;
    left: 0;
    right: 0;
    top: 1px;
    width: 100%;
    height: calc(var(--tt-land-nav) - var(--tt-land-nav-plate));
    margin: 0;
    filter: drop-shadow(0 2px 2px rgba(2, 6, 23, 0.4));
  }
  .tt-hangar .tt-hangar__nav-icon > svg {
    width: 100%;
    height: 100%;
  }
  .tt-hangar .tt-hangar__nav-plate {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 2;
    height: var(--tt-land-nav-plate);
    min-height: var(--tt-land-nav-plate);
    margin: 0;
    padding: 2px 0;
    border-radius: 0 0 10px 10px;
    background: rgba(15, 23, 42, 0.84);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
  }
  .tt-hangar .tt-hangar__nav-label {
    display: none;
  }
  .tt-hangar .tt-hangar__nav-short {
    display: block;
    max-width: 100%;
    overflow: hidden;
    color: #ffffff;
    font-size: clamp(10px, 2.8vh, 11px);
    font-weight: 900;
    letter-spacing: -0.02em;
    line-height: 1.05;
    text-align: center;
    text-shadow: none;
    white-space: nowrap;
    pointer-events: none;
  }
  .tt-hangar .tt-hangar__nav-plate .tt-dot {
    top: calc(var(--tt-land-nav-plate) - var(--tt-land-nav) + 6px);
    right: 2px;
    width: 16px;
    height: 16px;
  }
  .tt-hangar .tt-hangar__nav:hover .tt-hangar__nav-icon {
    transform: none;
    filter: drop-shadow(0 2px 2px rgba(2, 6, 23, 0.4));
  }
  .tt-hangar .tt-hangar__nav:hover .tt-hangar__nav-plate {
    filter: brightness(1.18);
  }
  .tt-hangar .tt-hangar__nav:active .tt-hangar__nav-plate {
    transform: none;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
  }
  .tt-hangar .tt-hangar__nav:active .tt-hangar__nav-icon {
    transform: translateY(2px);
    transition-duration: 0.06s;
  }
  .tt-hangar .tt-hangar__nav:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: 2px;
  }
  .tt-hangar .tt-hangar__nav:focus-visible .tt-hangar__nav-plate {
    outline: none;
  }

  /* --- Центр: звёзды, танк на подиуме, 6 плиток оружия --------------------- */
  .tt-hangar .tt-hangar__center {
    padding: 0 4px;
    gap: 2px;
  }
  .tt-hangar .tt-hangar__stars {
    height: clamp(16px, 4.5vh, 20px);
    gap: 3px;
  }
  .tt-hangar .tt-hangar__star {
    width: clamp(16px, 4.5vh, 20px);
    height: clamp(16px, 4.5vh, 20px);
  }
  .tt-hangar .tt-hangar__podium {
    flex: 1 1 0;
    min-height: 90px;
    padding: 0 4px;
  }
  .tt-hangar .tt-hangar__podium::before {
    width: min(76%, 320px);
  }
  .tt-hangar .tt-hangar__podium::after {
    bottom: 0;
    width: min(70%, 240px);
    height: 8px;
  }
  .tt-hangar .tt-hangar__tank-float svg {
    width: auto;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
  }
  .tt-hangar .tt-hangar__weapons {
    --tt-land-weapon: clamp(40px, min(13vh, 7vw), 52px);
    grid-template-columns: repeat(6, var(--tt-land-weapon));
    justify-content: center;
    gap: 4px;
    width: auto;
    max-width: 100%;
    padding: 6px 0 2px;
  }
  .tt-hangar .tt-hangar__weapon {
    border-radius: 9px;
  }
  .tt-hangar .tt-hangar__weapon:hover {
    transform: none;
    filter: brightness(1.08) saturate(1.05);
  }
  .tt-hangar .tt-hangar__weapon:active {
    transform: translateY(1px) scale(0.98);
  }
  .tt-hangar .tt-hangar__weapon:focus-visible .tt-hangar__weapon-icon {
    outline: 2px solid #ffffff;
    outline-offset: 1px;
  }
  .tt-hangar .tt-hangar__weapon.is-selected .tt-hangar__weapon-icon {
    box-shadow:
      0 0 0 2px #ffffff,
      0 3px 0 var(--wp-edge),
      inset 0 1px 0 rgba(255, 255, 255, 0.45);
  }
  .tt-hangar .tt-hangar__weapon-pips {
    gap: 2px;
    padding: 3px 2px;
    border-radius: 0 0 9px 9px;
  }
  .tt-hangar .tt-hangar__pip {
    width: 6px;
    height: 6px;
  }
  .tt-hangar .tt-hangar__weapon-lock {
    gap: 1px;
  }
  .tt-hangar .tt-hangar__weapon-lock > .tt-icon {
    width: 14px;
    height: 14px;
  }
  .tt-hangar .tt-hangar__weapon-req {
    padding: 0 3px;
    border-radius: 5px;
    font-size: 11px;
    line-height: 1.1;
  }
  .tt-hangar .tt-hangar__weapon .upgrade-arrow-indicator {
    top: -8px;
    right: -5px;
    width: 20px;
    height: 24px;
  }

  /* --- Правая панель: характеристики и кнопка улучшения -------------------- */
  .tt-hangar .tt-hangar__stats {
    align-self: center;
    width: 100%;
    max-height: 100%;
    padding: 4px 6px;
    gap: 2px;
    border-radius: 12px;
    overflow: visible;
  }
  .tt-hangar .tt-hangar__head {
    gap: 4px;
    min-height: 24px;
  }
  .tt-hangar .tt-hangar__identity {
    gap: 5px;
  }
  .tt-hangar .tt-hangar__skins-btn {
    min-width: 40px;
    min-height: 40px;
    padding: 2px 4px;
    border-radius: 6px;
  }
  .tt-hangar .tt-hangar__skins-btn-label {
    display: none;
  }
  .tt-hangar .tt-hangar__skins-btn .tt-icon {
    width: 14px;
    height: 14px;
  }
  .tt-hangar .tt-hangar__skins-btn .tt-dot {
    top: -5px;
    right: -5px;
    width: 14px;
    height: 14px;
  }
  .tt-hangar .tt-hangar__tier-badge {
    min-width: 24px;
    height: 24px;
    padding: 0 5px;
    border-radius: 7px;
    font-size: 14px;
    box-shadow:
      0 2px 0 #1e293b,
      inset 0 1px 0 rgba(255, 255, 255, 0.22);
  }
  .tt-hangar .tt-hangar__name {
    font-size: 18px;
  }
  .tt-hangar .tt-hangar__power {
    min-height: 24px;
    padding: 2px 6px 2px 4px;
    gap: 3px;
    border-radius: 7px;
    font-size: 16px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.25);
  }
  .tt-hangar .tt-hangar__power .tt-icon {
    width: 16px;
    height: 16px;
  }
  .tt-hangar .tt-hangar__star-progress {
    gap: 5px;
  }
  .tt-hangar .tt-hangar__star-progress .tt-progress {
    height: 10px;
    border-radius: 5px;
  }
  .tt-hangar .tt-hangar__star-next {
    width: 16px;
    height: 16px;
  }
  .tt-hangar .tt-hangar__star-meta {
    gap: 4px;
    font-size: 10px;
  }
  .tt-hangar .tt-hangar__star-cost .tt-icon {
    width: 12px;
    height: 12px;
  }
  .tt-hangar .tt-hangar__perk {
    padding: 1px 4px;
    border-radius: 5px;
    font-size: 10px;
  }
  .tt-hangar .tt-hangar__stats-list {
    gap: 2px;
  }
  .tt-hangar .tt-hangar__stat {
    min-height: 24px;
    gap: 5px;
    padding: 1px 7px;
    border-radius: 8px;
  }
  .tt-hangar .tt-hangar__stat-icon {
    width: 19px;
    height: 19px;
  }
  .tt-hangar .tt-hangar__stat-value {
    font-size: 19px;
  }
  .tt-hangar .tt-hangar__stat-delta {
    min-width: 1.9em;
    font-size: 15px;
  }
  .tt-hangar .tt-hangar__upgrade {
    flex-shrink: 0;
    gap: 3px;
    margin-top: 0;
  }
  .tt-hangar .tt-hangar__upgrade-row {
    gap: 3px;
  }
  .tt-hangar .tt-hangar__star-upgrade-btn {
    min-height: 40px;
    padding: 2px 6px;
    gap: 3px;
    border-radius: 8px;
    font-size: 13px;
    letter-spacing: 0;
  }
  .tt-hangar .tt-hangar__star-upgrade-btn .tt-btn__icon svg {
    width: 13px;
    height: 13px;
  }
  .tt-hangar .tt-hangar__star-upgrade-btn-wrap .upgrade-arrow-indicator {
    display: none;
  }
  .tt-hangar .tt-hangar__cost {
    gap: 2px;
  }
  .tt-hangar .tt-hangar__cost .tt-icon {
    width: 19px;
    height: 19px;
  }
  .tt-hangar .tt-hangar__cost-value {
    font-size: 20px;
  }
  .tt-hangar .tt-hangar__upgrade-btn {
    min-height: 44px;
    padding: 6px 6px;
    gap: 3px;
    border-radius: 10px;
    font-size: 17px;
    letter-spacing: 0;
    box-shadow:
      0 3px 0 var(--tt-btn-edge),
      0 4px 8px rgba(2, 6, 23, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.36);
  }
  .tt-hangar .tt-hangar__upgrade-btn .tt-btn__icon svg {
    width: 16px;
    height: 16px;
  }
  .tt-hangar .tt-hangar__upgrade-btn-wrap .upgrade-arrow-indicator {
    display: none;
  }

  /* --- Нижняя карусель: фиксированная высота 70px -------------------------- */
  .tt-hangar .tt-hangar__carousel {
    height: clamp(70px, 19vh, 82px);
    min-height: 70px;
    gap: 6px;
    padding: 4px 4px 3px;
    scrollbar-width: none;
  }
  .tt-hangar .tt-hangar__carousel::-webkit-scrollbar {
    display: none;
    width: 0;
    height: 0;
  }
  .tt-hangar .tt-hangar__tank-card {
    flex: 0 0 auto;
    width: clamp(140px, 20vw, 164px);
    min-width: 140px;
    height: 100%;
    padding: 2px 5px 3px;
    border-radius: 10px;
    box-shadow:
      0 3px 0 #0f172a,
      0 4px 8px rgba(2, 6, 23, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.14);
  }
  .tt-hangar .tt-hangar__tank-card:hover {
    transform: none;
    filter: brightness(1.06) saturate(1.04);
  }
  .tt-hangar .tt-hangar__tank-card.is-locked:hover {
    filter: none;
  }
  .tt-hangar .tt-hangar__tank-card:active {
    transform: translateY(1px) scale(0.99);
  }
  .tt-hangar .tt-hangar__tank-card.is-locked:active {
    transform: none;
  }
  .tt-hangar .tt-hangar__tank-card.is-selected {
    box-shadow:
      0 0 0 3px #ffffff,
      0 0 12px 2px rgba(255, 255, 255, 0.45),
      0 3px 0 #0f172a,
      inset 0 2px 0 rgba(255, 255, 255, 0.2);
  }
  .tt-hangar .tt-hangar__tank-card.is-buyable {
    box-shadow:
      0 0 0 2px rgba(253, 224, 71, 0.85),
      0 0 12px rgba(253, 224, 71, 0.35),
      0 3px 0 #0f172a,
      0 4px 8px rgba(2, 6, 23, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.14);
  }
  .tt-hangar .tt-hangar__tank-card.is-ready {
    box-shadow:
      0 0 0 2px rgba(163, 230, 53, 0.9),
      0 0 12px rgba(163, 230, 53, 0.45),
      0 3px 0 #0f172a,
      0 4px 8px rgba(2, 6, 23, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.14);
  }
  .tt-hangar .tt-hangar__tank-card .upgrade-arrow-indicator {
    top: 2px;
    right: auto;
    left: 25px;
    width: 14px;
    height: 16px;
  }
  .tt-hangar .tt-hangar__tank-tier {
    top: 2px;
    left: 2px;
    min-width: 18px;
    padding: 1px 4px;
    border-radius: 5px;
    font-size: 11px;
    line-height: 1.1;
    box-shadow: 0 1px 0 #0f172a;
  }
  .tt-hangar .tt-hangar__tank-element {
    top: 2px;
    right: 2px;
    width: 18px;
    height: 18px;
    padding: 2px;
    border-radius: 5px;
  }
  .tt-hangar .tt-hangar__tank-art {
    padding-top: 0;
  }
  .tt-hangar .tt-hangar__tank-stars {
    height: 12px;
    gap: 2px;
  }
  .tt-hangar .tt-hangar__tank-star {
    width: 11px;
    height: 11px;
  }
  .tt-hangar .tt-hangar__tank-action {
    margin-top: 2px;
  }
  .tt-hangar .tt-hangar__tank-action .tt-btn {
    width: 100%;
    min-width: 0;
    min-height: clamp(40px, 11vh, 44px);
    height: clamp(40px, 11vh, 44px);
    padding: 2px 4px;
    gap: 3px;
    border-radius: 8px;
    font-size: 13px;
    letter-spacing: 0.01em;
    line-height: 1;
    box-shadow:
      0 2px 0 var(--tt-btn-edge),
      0 2px 4px rgba(2, 6, 23, 0.35),
      inset 0 1px 0 rgba(255, 255, 255, 0.32);
  }
  .tt-hangar .tt-hangar__tank-action .tt-btn:active:not(:disabled):not(.is-disabled) {
    transform: translateY(1px);
    box-shadow:
      0 1px 0 var(--tt-btn-edge),
      0 1px 2px rgba(2, 6, 23, 0.35),
      inset 0 1px 0 rgba(255, 255, 255, 0.28);
  }
  .tt-hangar .tt-hangar__tank-action .tt-btn__icon svg {
    width: 14px;
    height: 14px;
  }
  .tt-hangar .tt-hangar__card-progress {
    margin-bottom: 1px;
    gap: 0;
  }
  .tt-hangar .tt-hangar__card-progress .tt-progress {
    height: 4px;
    border-radius: 2px;
  }
  .tt-hangar .tt-hangar__card-progress-text {
    display: none;
  }
  .tt-hangar .tt-hangar__unlock-badge {
    top: -4px;
    right: -3px;
    width: 13px;
    height: 13px;
    border-radius: 3px;
    font-size: 9px;
  }
  .tt-hangar .tt-hangar__podium-crown {
    width: 20px;
    height: 20px;
  }
}

/* Большие экраны: раздвигаем кнопки навигации в ангаре, на маленьких — без изменений. */
@media (min-width: 1280px) and (min-height: 720px) {
  .tt-hangar .tt-hangar__side {
    gap: clamp(24px, 3vh, 34px);
  }
}

/* Крупные мобильные ландшафты (844×390, 600×480 и т.п.): больше воздуха между плитками.
   Маленькие 844×280, 640×360 и 568×320 не затрагиваются. */
@media (orientation: landscape) and (min-width: 600px) and (min-height: 375px) and (max-height: 480px) {
  .tt-hangar .tt-hangar__side {
    gap: clamp(10px, 3vh, 14px);
  }
}

@media (max-height: 340px) {
  .tt-hangar__star-meta,
  .tt-hangar__perk {
    display: none;
  }
  .tt-hangar .tt-hangar__star-upgrade-btn {
    min-height: 40px;
    padding: 2px 6px;
    font-size: 12px;
  }
  .tt-hangar .tt-hangar__star-upgrade-btn .tt-btn__icon svg {
    width: 12px;
    height: 12px;
  }
}

/* --- Модалка скинов танка (Спринт L4) ------------------------------------- */
.tt-modal.tt-skins-modal {
  width: min(920px, 100%);
  padding: 10px 12px 12px;
}
.tt-skins-modal .tt-modal__header {
  margin-bottom: 8px;
  gap: 10px;
}
.tt-skins-modal .tt-modal__title {
  font-size: clamp(20px, 2.2vw, 24px);
  line-height: 1.1;
}
.tt-skins-modal .tt-modal__body {
  display: flex;
  flex-direction: column;
  padding: 0;
}
.tt-skins {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.tt-skins__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  min-width: 0;
}
.tt-skins__card {
  --skin-rarity: #94a3b8;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 10px;
  border: 2px solid var(--skin-rarity);
  border-radius: 12px;
  background: linear-gradient(180deg, #1e293b 0%, #172033 100%);
  box-shadow:
    0 4px 0 #0f172a,
    0 8px 16px rgba(2, 6, 23, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}
.tt-skins__card.is-selected {
  border-color: #fde047;
  box-shadow:
    0 0 0 2px rgba(253, 224, 71, 0.9),
    0 0 18px rgba(253, 224, 71, 0.35),
    0 4px 0 #0f172a,
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.tt-skins__card.is-locked {
  background: linear-gradient(180deg, #172033 0%, #0f172a 100%);
}
.tt-skins__preview {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 96px;
  padding: 6px;
  border: 1px solid var(--skin-rarity);
  border-radius: 10px;
  background:
    radial-gradient(circle at 50% 45%, rgba(255, 255, 255, 0.14), transparent 70%),
    rgba(2, 6, 23, 0.55);
}
.tt-skins__preview svg {
  display: block;
  width: 100%;
  height: auto;
  max-height: 112px;
  filter: drop-shadow(0 4px 4px rgba(2, 6, 23, 0.45));
}
.tt-skins__name {
  color: #ffffff;
  font-size: 15px;
  font-weight: 900;
  line-height: 1.15;
  text-align: center;
  text-transform: uppercase;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
}
.tt-skins__rarity {
  align-self: center;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.03em;
  line-height: 1.2;
  text-transform: uppercase;
}
.tt-skins__action {
  display: flex;
  justify-content: center;
  margin-top: auto;
  min-width: 0;
}
.tt-skins__action .tt-btn {
  width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 6px 8px;
  font-size: 15px;
}
.tt-skins__selected {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 100%;
  min-height: 40px;
  padding: 6px 8px;
  border-radius: 10px;
  background: linear-gradient(180deg, #65a30d, #4d7c0f);
  color: #ffffff;
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.03em;
  box-shadow:
    0 3px 0 #365314,
    inset 0 1px 0 rgba(255, 255, 255, 0.3);
}
.tt-skins__selected .tt-icon {
  width: 16px;
  height: 16px;
}
.tt-skins__locked {
  display: block;
  width: 100%;
  padding: 8px 6px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.72);
  color: #cbd5e1;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.25;
  text-align: center;
}
.tt-skins__hint {
  min-height: 20px;
  padding: 2px 6px;
  color: #fde68a;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.2;
  text-align: center;
  opacity: 0;
  transition: opacity 0.15s ease;
}
.tt-skins__hint.is-visible {
  opacity: 1;
}
@media (max-width: 760px) {
  .tt-skins__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .tt-skins__preview {
    min-height: 72px;
  }
  .tt-skins__preview svg {
    max-height: 80px;
  }
}
@media (max-height: 560px) {
  .tt-modal.tt-skins-modal {
    padding: 6px 10px 8px;
  }
  .tt-skins-modal .tt-modal__header {
    margin-bottom: 4px;
  }
  .tt-skins__card {
    gap: 4px;
    padding: 6px;
  }
  .tt-skins__preview {
    min-height: 56px;
    padding: 2px;
  }
  .tt-skins__preview svg {
    max-height: 64px;
  }
  .tt-skins__name {
    font-size: 13px;
  }
  .tt-skins__action .tt-btn,
  .tt-skins__selected {
    min-height: 32px;
    font-size: 13px;
  }
  .tt-skins__hint {
    min-height: 14px;
    font-size: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-hangar__star,
  .tt-hangar__weapon,
  .tt-hangar__weapon-icon,
  .tt-hangar__tank-card,
  .tt-hangar__tank-action .tt-btn,
  .tt-hangar__toast,
  .tt-hangar__nav,
  .tt-hangar__nav-icon,
  .tt-hangar__nav-plate,
  .tt-hangar__upgrade-btn {
    transition: none;
  }
  .tt-hangar__tank-float,
  .tt-hangar__tank-float.is-celebrating,
  .tt-hangar__podium.is-celebrating::before,
  .tt-hangar__podium.is-max-stars::before,
  .tt-hangar__spark,
  .tt-hangar__card-rays::before,
  .tt-hangar__tank-card.is-ready,
  .tt-hangar__unlock-badge,
  .tt-hangar__stat.is-upgraded,
  .tt-hangar__stat.is-upgraded .tt-hangar__stat-value,
  .tt-hangar__arrow {
    animation: none;
  }
  .tt-hangar__tank-float .tt-rig__wheel {
    animation: none;
    transform: none;
  }
  .tt-hangar__weapon:hover,
  .tt-hangar__weapon:active,
  .tt-hangar__tank-card:hover,
  .tt-hangar__tank-card:active,
  .tt-hangar__nav:hover .tt-hangar__nav-icon,
  .tt-hangar__nav:hover .tt-hangar__nav-plate,
  .tt-hangar__nav:active .tt-hangar__nav-icon,
  .tt-hangar__nav:active .tt-hangar__nav-plate {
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

function getSkinRarityLabel(rarity: SkinRarity): string {
  switch (rarity) {
    case 'common':
      return tr('Обычный', 'Common');
    case 'rare':
      return tr('Редкий', 'Rare');
    case 'epic':
      return tr('Эпический', 'Epic');
    case 'legendary':
      return tr('Легендарный', 'Legendary');
  }
}

function getStarPerkPreview(tankId: string): string | null {
  if (!Object.hasOwn(STAR_4_PERKS, tankId)) {
    return null;
  }
  return STAR_4_PERKS[tankId as TankId]?.label ?? null;
}

function formatDelta(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '';
  }
  return `+${formatNumber(value)}`;
}

// Английское число с существительным: 1 coin / 2 coins.
function countEn(count: number, singular: string, plural: string): string {
  return `${formatNumber(count)} ${Math.abs(Math.round(count)) === 1 ? singular : plural}`;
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

// Тема фонового градиента Full-Bleed плитки оружия по типу снаряда/эффекта.
function resolveWeaponThemeClass(iconKey: string | undefined): string {
  switch (iconKey) {
    case 'ice':
    case 'blizzard':
      return 'tt-hangar__weapon--ice';
    case 'fire':
    case 'firestorm':
    case 'airstrike':
    case 'meteor':
      return 'tt-hangar__weapon--fire';
    case 'bazooka':
    case 'mortar':
    case 'earthquake':
      return 'tt-hangar__weapon--verdant';
    case 'laser':
    case 'homing':
      return 'tt-hangar__weapon--tech';
    default:
      return 'tt-hangar__weapon--blast';
  }
}

let hangarArtUidSeq = 0;

function nextHangarArtUid(): string {
  hangarArtUidSeq += 1;
  return `tt-hg${hangarArtUidSeq}`;
}

function prefersReducedMotion(): boolean {
  try {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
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
      buttonLabel: tr('ЗАБРАТЬ', 'CLAIM'),
      priceValue: tr('ДАРОМ', 'FREE'),
      conditionText: tr('Доступно бесплатно', 'Available for free'),
      hint: tr('Забрать танк бесплатно', 'Claim tank for free'),
    };
  }

  if (unlock.type === 'coins') {
    const enough = progress.coins >= unlock.amount;
    return {
      buyable,
      free: false,
      scheme: 'gold',
      icon: 'coin',
      buttonLabel: tr(`КУПИТЬ ${formatNumber(unlock.amount)}`, `BUY ${formatNumber(unlock.amount)}`),
      priceValue: formatNumber(unlock.amount),
      conditionText: enough
        ? tr('Можно купить', 'Can buy')
        : tr('Не хватает монет', 'Not enough coins'),
      hint: enough
        ? tr(
            `Купить за ${formatNumber(unlock.amount)} монет`,
            `Buy for ${countEn(unlock.amount, 'coin', 'coins')}`,
          )
        : tr(
            `Не хватает монет: нужно ${formatNumber(unlock.amount)}, есть ${formatNumber(progress.coins)}`,
            `Not enough coins: need ${countEn(unlock.amount, 'coin', 'coins')}, have ${countEn(progress.coins, 'coin', 'coins')}`,
          ),
    };
  }

  if (config.tier === 2 && playerLevel < TIER_2_UNLOCK_PLAYER_LEVEL) {
    return {
      buyable: false,
      free: false,
      scheme: 'gold',
      icon: 'gem',
      buttonLabel: tr(`КУПИТЬ ${formatNumber(unlock.amount)}`, `BUY ${formatNumber(unlock.amount)}`),
      priceValue: formatNumber(unlock.amount),
      conditionText: tr(
        `Тир II · с ур. ${TIER_2_UNLOCK_PLAYER_LEVEL}`,
        `Tier II · from lvl ${TIER_2_UNLOCK_PLAYER_LEVEL}`,
      ),
      hint: tr(
        `Танк Тира II откроется на ${TIER_2_UNLOCK_PLAYER_LEVEL}-м уровне игрока`,
        `Tier II tank unlocks at player level ${TIER_2_UNLOCK_PLAYER_LEVEL}`,
      ),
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
      buttonLabel: tr('ЗАБРАТЬ', 'CLAIM'),
      priceValue: tr('ДАРОМ', 'FREE'),
      conditionText: tr(
        `Бесплатно с ур. ${unlock.freeAtPlayerLevel}`,
        `Free from level ${unlock.freeAtPlayerLevel}`,
      ),
      hint: tr(
        `Забрать бесплатно: доступно с ${unlock.freeAtPlayerLevel}-го уровня игрока`,
        `Claim for free: available from player level ${unlock.freeAtPlayerLevel}`,
      ),
    };
  }

  const enough = progress.gems >= unlock.amount;
  return {
    buyable,
    free: false,
    scheme: 'gold',
    icon: 'gem',
    buttonLabel: tr(`КУПИТЬ ${formatNumber(unlock.amount)}`, `BUY ${formatNumber(unlock.amount)}`),
    priceValue: formatNumber(unlock.amount),
    conditionText: enough
      ? tr('Можно купить', 'Can buy')
      : tr('Не хватает кристаллов', 'Not enough gems'),
    hint: enough
      ? tr(
          `Купить за ${formatNumber(unlock.amount)} кристаллов`,
          `Buy for ${countEn(unlock.amount, 'gem', 'gems')}`,
        )
      : tr(
          `Не хватает кристаллов: нужно ${formatNumber(unlock.amount)}, есть ${formatNumber(progress.gems)}`,
          `Not enough gems: need ${countEn(unlock.amount, 'gem', 'gems')}, have ${countEn(progress.gems, 'gem', 'gems')}`,
        ),
  };
}

interface NavButtonHandle {
  element: HTMLButtonElement;
  plate: HTMLElement;
  destroy(): void;
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  ensureHangarStyles();

  const store = ctx.store;
  let destroyed = false;
  let lastProgress: GameProgress = store.getState().progress;
  let hintTimer: number | null = null;
  let weaponModal: ScreenHandle | null = null;
  let skinsModal: ScreenHandle | null = null;
  let dynamicButtons: Button3DHandle[] = [];
  let tankRig: TankDisplayRigHandle | null = null;
  let celebrationTimers: number[] = [];
  let countUpCancels: Array<() => void> = [];

  // --- Статический каркас: верхняя панель с кнопкой назад и валютами ---------
  const coinsPill = createCurrencyPill({ kind: 'coins', value: lastProgress.coins });
  const partsPill = createCurrencyPill({ kind: 'parts', value: lastProgress.parts });
  const gemsPill = createCurrencyPill({ kind: 'gems', value: lastProgress.gems });

  const backButton = createButton3D({
    label: tr('Назад', 'Back'),
    scheme: 'neutral',
    size: 'sm',
    icon: 'back',
    onClick: () => {
      if (!destroyed) {
        ctx.navigate('campaign');
      }
    },
  });
  backButton.element.title = tr('Вернуться к карте кампании', 'Return to campaign map');
  backButton.element.setAttribute(
    'aria-label',
    tr('Назад к карте кампании', 'Back to campaign map'),
  );

  const topbar = el(
    'header',
    { className: 'tt-topbar tt-hangar__topbar' },
    el(
      'div',
      { className: 'tt-topbar__group' },
      backButton.element,
      el('h1', { className: 'tt-title tt-hangar__title', text: tr('Ангар', 'Hangar') }),
    ),
    el(
      'div',
      { className: 'tt-topbar__group tt-topbar__group--right' },
      coinsPill.element,
      partsPill.element,
      gemsPill.element,
    ),
  );

  // --- Левая колонка: Pop-Out кнопки — крупная SVG-иллюстрация выходит сверху
  //     за границу компактной глянцевой голубой плашки с подписью. -------------
  const createNavButton = (
    label: string,
    shortLabel: string,
    artMarkup: string,
    modifier: string,
    onClick: () => void,
  ): NavButtonHandle => {
    const button = el('button', {
      className: `tt-hangar__nav ${modifier}`,
      attrs: { type: 'button', 'aria-label': label },
    });
    const iconWrap = el('span', {
      className: 'tt-hangar__nav-icon',
      attrs: { 'aria-hidden': 'true' },
      html: artMarkup,
    });
    const plate = el(
      'span',
      { className: 'tt-hangar__nav-plate' },
      el('span', { className: 'tt-hangar__nav-label', text: label }),
      el('span', {
        className: 'tt-hangar__nav-short',
        text: shortLabel,
        attrs: { 'aria-hidden': 'true' },
      }),
    );
    button.append(iconWrap, plate);
    const handleClick = (): void => {
      if (!destroyed) {
        onClick();
      }
    };
    button.addEventListener('click', handleClick);
    return {
      element: button,
      plate,
      destroy(): void {
        button.removeEventListener('click', handleClick);
      },
    };
  };

  const artUid = nextHangarArtUid();
  const progressNav = createNavButton(
    tr('Прогресс', 'Progress'),
    tr('Прогресс', 'Progress'),
    hangarProgressArt(`${artUid}-progress`),
    'tt-hangar__nav--progress',
    () => {
      ctx.navigate('progress');
    },
  );
  const progressDot = createNotificationDot({ visible: false });
  progressNav.plate.append(progressDot.element);

  const achievementsNav = createNavButton(
    tr('Достижения', 'Achievements'),
    tr('Награды', 'Awards'),
    hangarAchievementsArt(`${artUid}-achievements`),
    'tt-hangar__nav--achievements',
    () => {
      ctx.navigate('achievements');
    },
  );
  const achievementsDot = createNotificationDot({ visible: false });
  achievementsNav.plate.append(achievementsDot.element);

  const skillsNav = createNavButton(
    tr('Навыки', 'Skills'),
    tr('Навыки', 'Skills'),
    hangarSkillsArt(`${artUid}-skills`),
    'tt-hangar__nav--skills',
    () => {
      ctx.navigate('skills');
    },
  );
  const skillsDot = createNotificationDot({ visible: false });
  skillsNav.plate.append(skillsDot.element);

  const sidebar = el(
    'aside',
    {
      className: 'tt-hangar__side',
      attrs: { 'aria-label': tr('Навигация ангара', 'Hangar navigation') },
    },
    progressNav.element,
    achievementsNav.element,
    skillsNav.element,
  );

  // --- Динамические области и всплывающая подсказка --------------------------
  const centerPanel = el('section', {
    className: 'tt-hangar__center',
    attrs: { 'aria-label': tr('Выбранный танк', 'Selected tank') },
  });
  const statsPanel = el('aside', {
    className: 'tt-hangar__stats',
    attrs: { 'aria-label': tr('Характеристики танка', 'Tank stats') },
  });
  const carouselEl = el('div', {
    className: 'tt-hangar__carousel',
    attrs: { 'aria-label': tr('Карусель танков', 'Tank carousel') },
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

  function destroyTankRig(): void {
    const handle = tankRig;
    tankRig = null;
    if (!handle) {
      return;
    }
    try {
      handle.destroy();
    } catch (error) {
      console.error('[Hangar] tank rig destroy failed', error);
    }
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

  function closeSkinsModal(): void {
    const handle = skinsModal;
    skinsModal = null;
    if (!handle) {
      return;
    }
    try {
      handle.destroy();
    } catch (error) {
      console.error('[Hangar] skins modal destroy failed', error);
    }
  }

  function openSkinsModal(tankId: string): void {
    if (destroyed) {
      return;
    }
    closeSkinsModal();
    const config = getTankConfig(tankId);
    if (!config) {
      return;
    }

    let closed = false;
    let modalDestroyed = false;
    let unsubscribe: (() => void) | null = null;
    let modalHintTimer: number | null = null;
    let modalButtons: Button3DHandle[] = [];
    let lastModalProgress: GameProgress = store.getState().progress;

    const gridEl = el('div', { className: 'tt-skins__grid' });
    const hintEl = el('div', {
      className: 'tt-skins__hint',
      attrs: { role: 'status', 'aria-live': 'polite' },
    });
    const content = el('div', { className: 'tt-skins' }, gridEl, hintEl);

    function showModalHint(message: string): void {
      if (closed || modalDestroyed) {
        return;
      }
      hintEl.textContent = message;
      hintEl.classList.add('is-visible');
      if (modalHintTimer !== null) {
        window.clearTimeout(modalHintTimer);
      }
      modalHintTimer = window.setTimeout(() => {
        modalHintTimer = null;
        hintEl.classList.remove('is-visible');
      }, MODAL_HINT_DURATION_MS);
    }

    function destroyModalButtons(): void {
      for (const button of modalButtons) {
        try {
          button.destroy();
        } catch (error) {
          console.error('[Hangar] skin modal button destroy failed', error);
        }
      }
      modalButtons = [];
    }

    function handleSelectSkin(skinId: SkinId): void {
      if (closed || modalDestroyed) {
        return;
      }
      if (!store.selectSkin(tankId, skinId)) {
        showModalHint(tr('Не удалось выбрать скин.', 'Could not select skin.'));
        return;
      }
      showModalHint(tr('Скин выбран!', 'Skin selected!'));
    }

    function handleBuySkin(def: SkinDef): void {
      if (closed || modalDestroyed) {
        return;
      }
      const progress = store.getState().progress;
      if (!canBuySkin(progress, tankId, def.id)) {
        if (def.priceCoins !== undefined && progress.coins < def.priceCoins) {
          showModalHint(
            tr(
              `Не хватает монет: нужно ${formatNumber(def.priceCoins)}, есть ${formatNumber(progress.coins)}.`,
              `Not enough coins: need ${formatNumber(def.priceCoins)}, have ${formatNumber(progress.coins)}.`,
            ),
          );
        } else if (def.priceGems !== undefined && progress.gems < def.priceGems) {
          showModalHint(
            tr(
              `Не хватает кристаллов: нужно ${formatNumber(def.priceGems)}, есть ${formatNumber(progress.gems)}.`,
              `Not enough gems: need ${formatNumber(def.priceGems)}, have ${formatNumber(progress.gems)}.`,
            ),
          );
        } else {
          showModalHint(tr('Покупка сейчас недоступна.', 'Purchase unavailable right now.'));
        }
        return;
      }
      if (!store.buySkin(tankId, def.id)) {
        showModalHint(tr('Не удалось купить скин.', 'Could not buy skin.'));
        return;
      }
      showModalHint(tr('Скин открыт!', 'Skin unlocked!'));
    }

    function renderModal(progress: GameProgress): void {
      if (closed || modalDestroyed) {
        return;
      }
      destroyModalButtons();
      clear(gridEl);
      const selectedSkin = getSelectedSkinId(progress, tankId);

      for (const def of SKIN_DEFS) {
        const unlocked = isSkinUnlocked(progress, tankId, def.id);
        const selected = selectedSkin === def.id;
        const rarityColor = SKIN_RARITY_COLORS[def.rarity];
        const classes = ['tt-skins__card'];
        classes.push(selected ? 'is-selected' : unlocked ? 'is-unlocked' : 'is-locked');

        const preview = el(
          'div',
          { className: 'tt-skins__preview', attrs: { 'aria-hidden': 'true' } },
          tankSvg(tankId, { width: SKIN_PREVIEW_WIDTH, skin: def.id }),
        );
        const nameEl = el('div', { className: 'tt-skins__name', text: def.name });
        const rarityEl = el('span', {
          className: 'tt-skins__rarity',
          text: getSkinRarityLabel(def.rarity),
          style: { background: rarityColor, color: '#0f172a' },
        });

        let actionEl: HTMLElement;
        if (selected) {
          actionEl = el(
            'div',
            { className: 'tt-skins__action' },
            el(
              'span',
              { className: 'tt-skins__selected' },
              icon('check', 16),
              el('span', { text: tr('ВЫБРАН', 'SELECTED') }),
            ),
          );
        } else if (unlocked) {
          const button = createButton3D({
            label: tr('ВЫБРАТЬ', 'SELECT'),
            scheme: 'blue',
            size: 'sm',
            icon: 'check',
            className: 'tt-skins__btn',
            onClick: () => handleSelectSkin(def.id),
          });
          const title = tr(
            `Выбрать скин «${def.name}»`,
            `Select skin "${def.name}"`,
          );
          button.element.title = title;
          button.element.setAttribute('aria-label', title);
          modalButtons.push(button);
          actionEl = el('div', { className: 'tt-skins__action' }, button.element);
        } else if (def.priceCoins !== undefined || def.priceGems !== undefined) {
          const price = def.priceCoins ?? def.priceGems ?? 0;
          const currencyWord =
            def.priceCoins !== undefined ? tr('монет', 'coins') : tr('кристаллов', 'gems');
          const canBuy = canBuySkin(progress, tankId, def.id);
          let reason: string;
          if (canBuy) {
            reason = tr(
              `Купить скин «${def.name}» за ${formatNumber(price)} ${currencyWord}`,
              `Buy skin "${def.name}" for ${formatNumber(price)} ${currencyWord}`,
            );
          } else if (def.priceCoins !== undefined && progress.coins < def.priceCoins) {
            reason = tr(
              `Не хватает монет: нужно ${formatNumber(price)}, есть ${formatNumber(progress.coins)}`,
              `Not enough coins: need ${formatNumber(price)}, have ${formatNumber(progress.coins)}`,
            );
          } else if (def.priceGems !== undefined && progress.gems < def.priceGems) {
            reason = tr(
              `Не хватает кристаллов: нужно ${formatNumber(price)}, есть ${formatNumber(progress.gems)}`,
              `Not enough gems: need ${formatNumber(price)}, have ${formatNumber(progress.gems)}`,
            );
          } else {
            reason = tr('Покупка недоступна', 'Purchase unavailable');
          }
          const button = createButton3D({
            label: formatNumber(price),
            scheme: 'gold',
            size: 'sm',
            icon: def.priceCoins !== undefined ? 'coin' : 'gem',
            disabled: !canBuy,
            className: 'tt-skins__btn',
            onClick: () => handleBuySkin(def),
          });
          button.element.title = reason;
          button.element.setAttribute('aria-label', reason);
          modalButtons.push(button);
          actionEl = el('div', { className: 'tt-skins__action' }, button.element);
        } else {
          actionEl = el(
            'div',
            { className: 'tt-skins__action' },
            el('span', {
              className: 'tt-skins__locked',
              text: tr(
                'Откроется на 5★ или из Легендарного сундука',
                'Unlocks at 5★ or from a Legendary Chest',
              ),
            }),
          );
        }

        gridEl.append(
          el(
            'div',
            {
              className: classes.join(' '),
              attrs: { 'data-skin': def.id },
              style: { '--skin-rarity': rarityColor },
            },
            preview,
            nameEl,
            rarityEl,
            actionEl,
          ),
        );
      }
    }

    renderModal(lastModalProgress);

    function cleanup(): void {
      if (closed) {
        return;
      }
      closed = true;
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
      if (modalHintTimer !== null) {
        window.clearTimeout(modalHintTimer);
        modalHintTimer = null;
      }
      destroyModalButtons();
    }

    const modal = createModal({
      title: tr(`Скины · ${config.name}`, `Skins · ${config.name}`),
      content,
      dismissible: true,
      className: 'tt-skins-modal',
      onClose: () => {
        cleanup();
        if (skinsModal === handle) {
          skinsModal = null;
        }
      },
    });

    const handle: ScreenHandle = {
      destroy(): void {
        if (modalDestroyed) {
          return;
        }
        modalDestroyed = true;
        modal.destroy();
        cleanup();
        if (skinsModal === handle) {
          skinsModal = null;
        }
      },
    };
    skinsModal = handle;

    unsubscribe = store.subscribe((state) => {
      if (closed || modalDestroyed || state.progress === lastModalProgress) {
        return;
      }
      lastModalProgress = state.progress;
      renderModal(state.progress);
    });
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
      showHint(tr('Не удалось открыть меню оружия.', 'Could not open the weapons menu.'));
      return;
    }
    weaponModal = handle;
  }

  function clearUpgradeCelebration(): void {
    for (const timer of celebrationTimers) {
      window.clearTimeout(timer);
    }
    celebrationTimers = [];
    for (const cancel of countUpCancels) {
      cancel();
    }
    countUpCancels = [];
  }

  // Празднование апгрейда: танк подпрыгивает, вспыхивают золотые искры,
  // цифры статов накручиваются вверх (count-up) с зелёной вспышкой.
  function playUpgradeCelebration(before: TankStats, after: TankStats): void {
    if (destroyed) {
      return;
    }
    clearUpgradeCelebration();
    const reduced = prefersReducedMotion();

    const statRows = statsPanel.querySelectorAll<HTMLElement>('.tt-hangar__stat');
    for (const row of statRows) {
      const statId = row.dataset.stat;
      if (statId !== 'hp' && statId !== 'damage' && statId !== 'fuel') {
        continue;
      }
      const valueEl = row.querySelector<HTMLElement>('.tt-hangar__stat-value');
      if (!valueEl) {
        continue;
      }
      const fromValue = before[statId];
      const toValue = after[statId];
      if (Math.abs(toValue - fromValue) < 0.01) {
        continue;
      }
      if (reduced) {
        valueEl.textContent = formatNumber(toValue);
        continue;
      }
      row.classList.remove('is-upgraded');
      // Принудительный reflow перезапускает CSS-анимацию при повторном апгрейде.
      void row.offsetWidth;
      row.classList.add('is-upgraded');
      countUpCancels.push(
        animateCountUp(valueEl, fromValue, toValue, UPGRADE_COUNT_UP_MS, formatNumber),
      );
      celebrationTimers.push(
        window.setTimeout(() => {
          row.classList.remove('is-upgraded');
          valueEl.textContent = formatNumber(toValue);
        }, UPGRADE_CELEBRATION_MS),
      );
    }

    if (reduced) {
      return;
    }

    const tankFloat = centerPanel.querySelector<HTMLElement>('.tt-hangar__tank-float');
    const podium = centerPanel.querySelector<HTMLElement>('.tt-hangar__podium');
    if (tankFloat) {
      tankFloat.classList.remove('is-celebrating');
      void tankFloat.offsetWidth;
      tankFloat.classList.add('is-celebrating');
    }
    if (podium) {
      podium.classList.remove('is-celebrating');
      void podium.offsetWidth;
      podium.classList.add('is-celebrating');
      const sparks = el('div', {
        className: 'tt-hangar__sparks',
        attrs: { 'aria-hidden': 'true' },
      });
      for (const spec of UPGRADE_SPARKS) {
        const spark = el('span', { className: 'tt-hangar__spark' });
        spark.style.setProperty('--spark-dx', `${spec.dx}px`);
        spark.style.setProperty('--spark-dy', `${spec.dy}px`);
        spark.style.setProperty('--spark-rot', `${spec.rot}deg`);
        spark.style.setProperty('--spark-delay', `${spec.delay}ms`);
        spark.style.setProperty('--spark-dur', `${spec.dur}s`);
        spark.style.setProperty('--spark-size', `${spec.size}px`);
        sparks.append(spark);
      }
      podium.append(sparks);
      celebrationTimers.push(
        window.setTimeout(() => {
          sparks.remove();
          tankFloat?.classList.remove('is-celebrating');
          podium.classList.remove('is-celebrating');
        }, SPARK_CLEANUP_MS),
      );
    }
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
      showHint(tr('Сначала купите танк.', 'Buy the tank first.'));
      return;
    }
    const preview = getTankUpgradePreview(tankId, progress);
    if (!preview) {
      showHint(tr('Достигнут максимальный уровень танка.', 'Tank is at maximum level.'));
      return;
    }
    if (progress.coins < preview.cost) {
      showHint(
        tr(
          `Не хватает монет: нужно ${formatNumber(preview.cost)}, есть ${formatNumber(progress.coins)}.`,
          `Not enough coins: need ${countEn(preview.cost, 'coin', 'coins')}, have ${countEn(progress.coins, 'coin', 'coins')}.`,
        ),
      );
      return;
    }
    const beforeStats = calculateTankStats(tankId, progress);
    if (!store.upgradeTank(tankId)) {
      showHint(tr('Не удалось улучшить танк.', 'Could not upgrade the tank.'));
      return;
    }
    // store.upgradeTank() синхронно перерисовывает экран — запускаем празднование на новых DOM-узлах.
    const afterStats = calculateTankStats(tankId, store.getState().progress);
    playUpgradeCelebration(beforeStats, afterStats);
    const power = getPowerRating(tankId, store.getState().progress);
    showHint(
      tr(
        `«${config.name}» улучшен! Рейтинг мощи: ${formatNumber(power)}.`,
        `"${config.name}" upgraded! Power rating: ${formatNumber(power)}.`,
      ),
    );
  }

  function describeStarUnlock(newStars: number, tankId: string): string {
    switch (newStars) {
      case 2:
        return tr('открыто 5-е оружие', '5th weapon unlocked');
      case 3:
        return tr('открыто 6-е оружие', '6th weapon unlocked');
      case 4: {
        const perk = getStarPerkPreview(tankId);
        return perk
          ? tr(`открыт 4★ перк: ${perk}`, `4★ perk unlocked: ${perk}`)
          : tr('открыт 4★ перк', '4★ perk unlocked');
      }
      case 5:
        return tr(
          'открыт золотой скин «Золотой Мастер», максимум звёзд',
          'Golden Master skin unlocked, max stars reached',
        );
      default:
        return tr('звезда повышена', 'star upgraded');
    }
  }

  function handleUpgradeStar(tankId: string): void {
    if (destroyed) {
      return;
    }
    const progress = store.getState().progress;
    const config = getTankConfig(tankId);
    const tank = progress.tanks[tankId];
    if (!config || !tank) {
      return;
    }
    const info = getStarUpgradeInfo(tankId, progress);
    if (info.isMax) {
      showHint(
        tr(
          `«${config.name}»: максимум звёзд — ${MAX_TANK_STARS}★.`,
          `"${config.name}": max stars — ${MAX_TANK_STARS}★.`,
        ),
      );
      return;
    }
    if (!tank.unlocked) {
      showHint(tr('Сначала откройте танк.', 'Unlock the tank first.'));
      return;
    }
    if (!info.canUpgrade) {
      const needCards = info.cardsRequired ?? 0;
      const needCoins = info.coinsCost ?? 0;
      const missing: string[] = [];
      if (info.cards < needCards) {
        missing.push(
          tr(
            `карточек нужно ${needCards}, есть ${info.cards}`,
            `cards needed ${needCards}, have ${info.cards}`,
          ),
        );
      }
      if (progress.coins < needCoins) {
        missing.push(
          tr(
            `монет нужно ${formatNumber(needCoins)}, есть ${formatNumber(progress.coins)}`,
            `coins needed ${formatNumber(needCoins)}, have ${formatNumber(progress.coins)}`,
          ),
        );
      }
      showHint(
        tr(
          `Не хватает: ${missing.join('; ')}.`,
          `Missing: ${missing.join('; ')}.`,
        ),
      );
      return;
    }
    const beforeStats = calculateTankStats(tankId, progress);
    if (!store.upgradeTankStar(tankId)) {
      showHint(tr('Не удалось повысить звезду.', 'Could not upgrade the star.'));
      return;
    }
    // store.upgradeTankStar() синхронно перерисовывает экран — празднуем на новых DOM-узлах.
    const afterStats = calculateTankStats(tankId, store.getState().progress);
    playUpgradeCelebration(beforeStats, afterStats);
    const newStars = Math.min(MAX_TANK_STARS, info.stars + 1);
    const unlockedText = describeStarUnlock(newStars, tankId);
    showHint(
      tr(
        `«${config.name}»: ${newStars}★! ${unlockedText}.`,
        `"${config.name}": ${newStars}★! ${unlockedText}.`,
      ),
    );
  }

  function handleUnlockTankWithCards(tankId: string): void {
    if (destroyed) {
      return;
    }
    const progress = store.getState().progress;
    const config = getTankConfig(tankId);
    if (!config) {
      return;
    }
    if (!canUnlockTankWithCards(progress, tankId)) {
      const info = getTankCardUnlockInfo(tankId, progress);
      showHint(
        tr(
          `Недостаточно карточек: нужно ${info.required}, есть ${info.cards}.`,
          `Not enough cards: need ${info.required}, have ${info.cards}.`,
        ),
      );
      return;
    }
    if (!store.unlockTankWithCards(tankId)) {
      showHint(tr('Не удалось открыть танк.', 'Could not unlock the tank.'));
      return;
    }
    store.selectTank(tankId);
    showHint(
      tr(
        `Танк «${config.name}» открыт за карточки!`,
        `Tank "${config.name}" unlocked with cards!`,
      ),
    );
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
      showHint(
        resolveTankPurchase(tankId, progress)?.hint ??
          tr('Покупка сейчас недоступна.', 'Purchase unavailable right now.'),
      );
      return;
    }
    if (!store.buyTank(tankId)) {
      showHint(tr('Не удалось купить танк.', 'Could not buy the tank.'));
      return;
    }
    store.selectTank(tankId);
    showHint(
      tr(`Танк «${config.name}» открыт и выбран!`, `Tank "${config.name}" unlocked and selected!`),
    );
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
    const skin = getSelectedSkinId(progress, tankId);
    const isMaxStars = stars >= MAX_TANK_STARS;

    const starRow = el('div', {
      className: 'tt-hangar__stars',
      attrs: {
        role: 'img',
        'aria-label': tr(
          `Звёзды танка: ${stars} из ${MAX_TANK_STARS}`,
          `Tank stars: ${stars} of ${MAX_TANK_STARS}`,
        ),
      },
    });
    for (let index = 0; index < MAX_TANK_STARS; index += 1) {
      const active = index < stars;
      const starWrap = el('span', {
        className: `tt-hangar__star${active ? ' is-active' : ''}`,
      });
      starWrap.append(icon('star', STAR_ICON_SIZE));
      starRow.append(starWrap);
    }

    // Точка монтирования 2.5D-рига (Трек A.3): пятислойный живой SVG в .tt-hangar__tank-float.
    const tankFloat = el('div', { className: 'tt-hangar__tank-float' });
    try {
      tankRig = mountTankDisplayRig(tankFloat, { tankId, skin });
    } catch (error) {
      console.error('[Hangar] tank rig mount failed', error);
      tankRig = null;
      tankFloat.append(tankSvg(tankId, { skin }));
    }
    const podiumCrown = isMaxStars
      ? el(
          'span',
          { className: 'tt-hangar__podium-crown', attrs: { 'aria-hidden': 'true' } },
          icon('crown', 36),
        )
      : null;
    const podiumEl = el(
      'div',
      { className: `tt-hangar__podium${isMaxStars ? ' is-max-stars' : ''}` },
      tankFloat,
      podiumCrown,
    );

    const strip = el('div', {
      className: 'tt-hangar__weapons',
      attrs: { 'aria-label': tr('Оружие танка', 'Tank weapons') },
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
        unlockStar !== undefined
          ? tr(`при ${unlockStar} звёздах`, `at ${countEn(unlockStar, 'star', 'stars')}`)
          : tr('после повышения звёзд', 'after raising stars');

      const weaponCost = unlocked ? getWeaponUpgradeCost(tankId, weaponId, progress) : null;
      const canAffordWeaponUpgrade =
        unlocked && weaponCost !== null && weaponCost <= progress.parts;

      const classes = ['tt-hangar__weapon', resolveWeaponThemeClass(meta?.icon)];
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
            ? tr(
                `Оружие «${name}», уровень ${weaponLevel} из ${META_WEAPON_MAX_LEVEL}${selected ? ', выбрано для боя' : ''}. Открыть меню оружия`,
                `Weapon "${name}", level ${weaponLevel} of ${META_WEAPON_MAX_LEVEL}${selected ? ', selected for battle' : ''}. Open weapons menu`,
              )
            : tr(
                `Оружие «${name}» закрыто: откроется ${unlockPhrase}. Открыть меню оружия`,
                `Weapon "${name}" locked: unlocks ${unlockPhrase}. Open weapons menu`,
              ),
          title: unlocked
            ? tr(
                `${name} · ур. ${weaponLevel}/${META_WEAPON_MAX_LEVEL}${selected ? ' · выбрано для боя' : ''}`,
                `${name} · lvl ${weaponLevel}/${META_WEAPON_MAX_LEVEL}${selected ? ' · selected for battle' : ''}`,
              )
            : tr(
                `${name} · откроется ${unlockPhrase} (сейчас звёзд: ${stars})`,
                `${name} · unlocks ${unlockPhrase} (current stars: ${stars})`,
              ),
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
      // Прыгающая жёлтая стрелка апгрейда: хватает шестерёнок на следующее улучшение.
      if (canAffordWeaponUpgrade) {
        button.append(createUpgradeArrow());
      }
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

    const skinsTitle = tr(`Скины танка «${config.name}»`, `Skins of "${config.name}"`);
    const skinsButton = el('button', {
      className: 'tt-hangar__skins-btn',
      attrs: { type: 'button', title: skinsTitle, 'aria-label': skinsTitle },
      onClick: () => openSkinsModal(tankId),
    });
    skinsButton.append(
      icon('palette', 16),
      el('span', { className: 'tt-hangar__skins-btn-label', text: tr('СКИНЫ', 'SKINS') }),
    );
    skinsButton.append(
      createNotificationDot({ visible: hasUnseenSkins(progress, tankId) }).element,
    );

    const head = el(
      'div',
      { className: 'tt-hangar__head' },
      el(
        'div',
        { className: 'tt-hangar__identity' },
        el('span', {
          className: 'tt-hangar__tier-badge',
          text: tierLabel(config),
          attrs: {
            title: tr(`Тир ${config.tier}`, `Tier ${config.tier}`),
            'aria-label': tr(`Тир ${config.tier}`, `Tier ${config.tier}`),
          },
        }),
        el('h2', { className: 'tt-hangar__name', text: config.name }),
        skinsButton,
      ),
      el(
        'div',
        {
          className: 'tt-hangar__power',
          attrs: {
            title: tr('Рейтинг Мощи', 'Power Rating'),
            'aria-label': tr(
              `Рейтинг Мощи: ${formatNumber(power)}`,
              `Power Rating: ${formatNumber(power)}`,
            ),
          },
        },
        icon('tank', POWER_ICON_SIZE),
        el('span', { text: formatNumber(power) }),
      ),
    );

    const starProgress = getStarProgress(tankId, progress);
    const starInfo = getStarUpgradeInfo(tankId, progress);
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
            ? tr(
                `Максимальная эволюция: ${MAX_TANK_STARS} звёзд`,
                `Max evolution: ${countEn(MAX_TANK_STARS, 'star', 'stars')}`,
              )
            : tr(
                `Карточки для следующей звезды: ${starProgress.current}/${required}`,
                `Cards to next star: ${starProgress.current}/${required}`,
              ),
        },
      },
      el(
        'div',
        {
          className: 'tt-progress tt-progress--gold',
          attrs: {
            role: 'progressbar',
            'aria-label': isMaxStars
              ? tr('Максимальная звезда эволюции', 'Max evolution star')
              : tr(
                  `Прогресс до следующей звезды: ${starProgress.current} из ${required}`,
                  `Progress to next star: ${starProgress.current} of ${required}`,
                ),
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

    const starCardsText = isMaxStars
      ? tr(`МАКС ${MAX_TANK_STARS}★`, `MAX ${MAX_TANK_STARS}★`)
      : tr(
          `Карточки: ${starProgress.current}/${required}`,
          `Cards: ${starProgress.current}/${required}`,
        );
    const starMetaTitle = isMaxStars
      ? tr('Максимум звёзд', 'Max stars')
      : tr(
          `Карточки: ${starProgress.current}/${required}; цена следующей звезды: ${formatNumber(starInfo.coinsCost ?? 0)} монет`,
          `Cards: ${starProgress.current}/${required}; next star cost: ${countEn(starInfo.coinsCost ?? 0, 'coin', 'coins')}`,
        );
    const starMeta = el(
      'div',
      {
        className: `tt-hangar__star-meta${isMaxStars ? ' is-max' : ''}`,
        attrs: { title: starMetaTitle, 'aria-label': starMetaTitle },
      },
      el('span', { className: 'tt-hangar__star-cards', text: starCardsText }),
      !isMaxStars && starInfo.coinsCost !== null
        ? el(
            'span',
            { className: 'tt-hangar__star-cost' },
            icon('coin', 16),
            el('span', { text: formatNumber(starInfo.coinsCost) }),
          )
        : null,
    );

    const perkPreview = getStarPerkPreview(tankId);
    const perkActive = starInfo.stars >= 4 && starInfo.perk !== null;
    const perkLabel = perkActive && starInfo.perk ? starInfo.perk.label : perkPreview;
    const perkRow = perkLabel
      ? el('div', {
          className: `tt-hangar__perk${perkActive ? ' is-active' : ' is-preview'}`,
          text: perkActive
            ? tr(`4★ перк: ${perkLabel}`, `4★ perk: ${perkLabel}`)
            : tr(`4★: ${perkLabel}`, `4★: ${perkLabel}`),
          attrs: {
            title: perkActive
              ? tr(`Активный 4★ перк: ${perkLabel}`, `Active 4★ perk: ${perkLabel}`)
              : tr(`Перк 4★: ${perkLabel}`, `4★ perk: ${perkLabel}`),
          },
        })
      : null;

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
        label: tr('Щит · Броня', 'Shield · Armor'),
        iconName: 'shield',
        value: stats.hp,
        delta: deltas?.hp,
      },
      {
        id: 'damage',
        label: tr('Огонь · Урон', 'Fire · Damage'),
        iconName: 'fire',
        value: stats.damage,
        delta: deltas?.damage,
      },
      {
        id: 'fuel',
        label: tr('Канистра · Топливо', 'Canister · Fuel'),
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
            title: tr(
              `${def.label}: ${formatNumber(def.value)}${deltaText ? ` (следующий уровень ${deltaText})` : ''}`,
              `${def.label}: ${formatNumber(def.value)}${deltaText ? ` (next level ${deltaText})` : ''}`,
            ),
            'aria-label': tr(
              `${def.label}: ${formatNumber(def.value)}${deltaText ? `, прирост ${deltaText}` : ''}`,
              `${def.label}: ${formatNumber(def.value)}${deltaText ? `, increase ${deltaText}` : ''}`,
            ),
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
    let actionArrow: HTMLElement | null = null;
    let starButtonWrap: HTMLElement | null = null;

    if (!owned) {
      const purchase = resolveTankPurchase(tankId, progress);
      const unavailable = tr('Покупка недоступна', 'Purchase unavailable');
      costEl = el(
        'div',
        {
          className: `tt-hangar__cost${purchase && !purchase.buyable ? ' is-short' : ''}`,
          attrs: {
            title: purchase?.conditionText ?? unavailable,
            'aria-label': purchase?.conditionText ?? unavailable,
          },
        },
        icon(purchase?.icon ?? 'lock', STAT_ICON_SIZE),
        el('span', {
          className: 'tt-hangar__cost-value',
          text: purchase?.priceValue ?? tr('НЕТ', 'N/A'),
        }),
      );

      const buyTitle = purchase?.hint ?? unavailable;
      actionButton = createButton3D({
        label: purchase?.free ? tr('ЗАБРАТЬ', 'CLAIM') : tr('КУПИТЬ', 'BUY'),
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
        const costTitle = isShort
          ? tr(
              `Не хватает монет: нужно ${formatNumber(preview.cost)}, есть ${formatNumber(progress.coins)}`,
              `Not enough coins: need ${countEn(preview.cost, 'coin', 'coins')}, have ${countEn(progress.coins, 'coin', 'coins')}`,
            )
          : tr(
              `Цена улучшения: ${formatNumber(preview.cost)} монет`,
              `Upgrade cost: ${countEn(preview.cost, 'coin', 'coins')}`,
            );
        costEl = el(
          'div',
          {
            className: `tt-hangar__cost${isShort ? ' is-short' : ''}`,
            attrs: {
              title: costTitle,
              'aria-label': costTitle,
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
              title: tr('Максимальный уровень танка', 'Max tank level'),
              'aria-label': tr('Максимальный уровень танка', 'Max tank level'),
            },
          },
          icon('star', STAT_ICON_SIZE),
          el('span', { className: 'tt-hangar__cost-value', text: tr('МАКС', 'MAX') }),
        );
        buttonIcon = 'star';
      }

      let upgradeTitle = tr('Улучшить характеристики танка', 'Upgrade tank stats');
      if (!preview) {
        upgradeTitle = tr('Достигнут максимальный уровень танка', 'Tank has reached max level');
      } else if (!canUpgrade) {
        upgradeTitle = tr(
          `Не хватает монет: нужно ${formatNumber(preview.cost)}, есть ${formatNumber(progress.coins)}`,
          `Not enough coins: need ${countEn(preview.cost, 'coin', 'coins')}, have ${countEn(progress.coins, 'coin', 'coins')}`,
        );
      }

      actionButton = createButton3D({
        label: tr('УЛУЧШИТЬ', 'UPGRADE'),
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
        // Доступная кнопка апгрейда: блик раз в 3s, «дыхание» и прыгающая стрелка над углом.
        actionButton.element.classList.add('btn-sheen');
        actionArrow = createUpgradeArrow();
      }
      dynamicButtons.push(actionButton);

      const needCards = starInfo.cardsRequired ?? 0;
      const needCoins = starInfo.coinsCost ?? 0;
      let starTitle: string;
      if (starInfo.isMax) {
        starTitle = tr('Максимум звёзд', 'Max stars');
      } else if (!starInfo.canUpgrade) {
        starTitle = tr(
          `Нужно ${needCards} карточек и ${formatNumber(needCoins)} монет; есть ${Math.min(starInfo.cards, needCards)}/${needCards} карточек и ${formatNumber(progress.coins)} монет`,
          `Need ${countEn(needCards, 'card', 'cards')} and ${countEn(needCoins, 'coin', 'coins')}; have ${Math.min(starInfo.cards, needCards)}/${needCards} cards and ${countEn(progress.coins, 'coin', 'coins')}`,
        );
      } else {
        starTitle = tr(
          `Повысить звезду до ${starInfo.stars + 1}★ (${needCards} карточек + ${formatNumber(needCoins)} монет)`,
          `Upgrade star to ${starInfo.stars + 1}★ (${countEn(needCards, 'card', 'cards')} + ${countEn(needCoins, 'coin', 'coins')})`,
        );
      }
      const starButton = createButton3D({
        label: starInfo.isMax
          ? tr(`МАКС ${MAX_TANK_STARS}★`, `MAX ${MAX_TANK_STARS}★`)
          : tr('★ ПОВЫСИТЬ ЗВЕЗДУ', '★ UPGRADE STAR'),
        scheme: starInfo.canUpgrade ? 'green' : 'neutral',
        size: 'md',
        icon: 'star',
        disabled: !starInfo.canUpgrade,
        className: 'tt-hangar__star-upgrade-btn',
        onClick: () => handleUpgradeStar(tankId),
      });
      starButton.element.title = starTitle;
      starButton.element.setAttribute('aria-label', starTitle);
      let starArrow: HTMLElement | null = null;
      if (starInfo.canUpgrade) {
        const starIconWrap = starButton.element.querySelector<HTMLElement>('.tt-btn__icon');
        starIconWrap?.classList.add('tt-hangar__arrow');
        starButton.element.classList.add('btn-sheen');
        starArrow = createUpgradeArrow();
      }
      dynamicButtons.push(starButton);
      starButtonWrap = el(
        'div',
        { className: 'tt-hangar__star-upgrade-btn-wrap' },
        starButton.element,
        starArrow,
      );
    }

    const actionWrap = el(
      'div',
      { className: 'tt-hangar__upgrade-btn-wrap' },
      actionButton.element,
      actionArrow,
    );
    const upgradeMain = el('div', { className: 'tt-hangar__upgrade-row' }, costEl, actionWrap);
    const upgradeRow = el(
      'div',
      { className: 'tt-hangar__upgrade' },
      upgradeMain,
      starButtonWrap,
    );
    const metaRows: HTMLElement[] = [starBar, starMeta];
    if (perkRow) {
      metaRows.push(perkRow);
    }
    statsPanel.append(head, ...metaRows, statsList, upgradeRow);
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
      const skin = getSelectedSkinId(progress, tankId);

      const art = el(
        'span',
        { className: 'tt-hangar__tank-art' },
        tankSvg(tankId, { skin, width: TANK_ART_WIDTH }),
      );
      const tierBadge = el('span', {
        className: 'tt-hangar__tank-tier',
        text: tierLabel(config),
        attrs: {
          'aria-hidden': 'true',
          title: tr(`Тир ${config.tier}`, `Tier ${config.tier}`),
        },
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

        const canUpgradeStarNow = getStarUpgradeInfo(tankId, progress).canUpgrade;
        const canUpgradeNow = canUpgradeTank(progress, tankId) || canUpgradeStarNow;
        const card = el(
          'button',
          {
            className: `tt-hangar__tank-card${selected ? ' is-selected' : ''}${canUpgradeNow ? ' is-upgradable' : ''}`,
            attrs: {
              type: 'button',
              'data-tank': tankId,
              'aria-pressed': selected ? 'true' : 'false',
              'aria-label': tr(
                `${config.name}, тир ${config.tier}, звёзд: ${stars} из ${MAX_TANK_STARS}, уровень ${level}${selected ? ', выбран для боя' : '. Выбрать танк'}${canUpgradeNow ? '. Доступно улучшение' : ''}`,
                `${config.name}, tier ${config.tier}, stars: ${stars} of ${MAX_TANK_STARS}, level ${level}${selected ? ', selected for battle' : '. Select tank'}${canUpgradeNow ? '. Upgrade available' : ''}`,
              ),
            },
            onClick: () => handleSelectTank(tankId),
          },
          art,
          tierBadge,
          elementBadge,
          starsRow,
          canUpgradeNow ? createUpgradeArrow() : null,
        );
        cards.push(card);
        continue;
      }

      const unlockInfo = getTankCardUnlockInfo(tankId, progress);
      const canUnlockNow = unlockInfo.canUnlock;
      const purchase = resolveTankPurchase(tankId, progress);
      const buyableNow = canBuyTank(progress, tankId);
      const showBuyable = buyableNow && !canUnlockNow;

      let progressEl: HTMLElement | null = null;
      if (unlockInfo.required > 0) {
        const shown = Math.min(unlockInfo.cards, unlockInfo.required);
        const percent = clamp((shown / unlockInfo.required) * 100, 0, 100);
        const progressLabel = tr(
          `Карточки для открытия: ${shown}/${unlockInfo.required}`,
          `Cards to unlock: ${shown}/${unlockInfo.required}`,
        );
        progressEl = el(
          'div',
          {
            className: 'tt-hangar__card-progress',
            attrs: { title: progressLabel, 'aria-label': progressLabel },
          },
          el(
            'div',
            {
              className: 'tt-progress tt-progress--gold',
              attrs: {
                role: 'progressbar',
                'aria-label': progressLabel,
                'aria-valuemin': '0',
                'aria-valuemax': String(unlockInfo.required),
                'aria-valuenow': String(shown),
              },
            },
            el('div', {
              className: 'tt-progress__fill',
              style: { width: `${percent.toFixed(1)}%` },
            }),
          ),
          el('span', {
            className: 'tt-hangar__card-progress-text',
            text: tr(
              `${shown}/${unlockInfo.required} карточек`,
              `${shown}/${unlockInfo.required} cards`,
            ),
          }),
        );
      }

      let actionEl: HTMLElement;
      if (canUnlockNow) {
        const unlockButton = createButton3D({
          label: tr('ОТКРЫТЬ!', 'UNLOCK!'),
          scheme: 'green',
          size: 'sm',
          icon: 'check',
          className: 'tt-hangar__unlock-btn',
          onClick: () => handleUnlockTankWithCards(tankId),
        });
        const unlockHint = tr(
          `Открыть танк «${config.name}» за ${unlockInfo.required} карточек`,
          `Unlock "${config.name}" for ${countEn(unlockInfo.required, 'card', 'cards')}`,
        );
        unlockButton.element.title = unlockHint;
        unlockButton.element.setAttribute('aria-label', unlockHint);
        dynamicButtons.push(unlockButton);
        actionEl = el(
          'span',
          { className: 'tt-hangar__tank-action' },
          el(
            'span',
            { className: 'tt-hangar__unlock-wrap' },
            unlockButton.element,
            el('span', {
              className: 'tt-hangar__unlock-badge',
              text: '!',
              attrs: { 'aria-hidden': 'true' },
            }),
          ),
        );
      } else {
        const buyButton = createButton3D({
          label: purchase?.buttonLabel ?? tr('КУПИТЬ', 'BUY'),
          scheme: purchase?.scheme ?? 'neutral',
          size: 'sm',
          icon: purchase?.icon ?? 'lock',
          disabled: !purchase?.buyable,
          onClick: () => handleBuyTank(tankId),
        });
        const buyHint = purchase?.hint ?? tr('Покупка недоступна', 'Purchase unavailable');
        buyButton.element.title = buyHint;
        buyButton.element.setAttribute(
          'aria-label',
          `${config.name}: ${buyHint}${purchase?.conditionText ? ` (${purchase.conditionText})` : ''}`,
        );
        dynamicButtons.push(buyButton);
        actionEl = el('span', { className: 'tt-hangar__tank-action' }, buyButton.element);
      }

      const lockedAria = canUnlockNow
        ? tr(
            `${config.name}: карточки ${Math.min(unlockInfo.cards, unlockInfo.required)}/${unlockInfo.required}, можно открыть за карточки`,
            `${config.name}: cards ${Math.min(unlockInfo.cards, unlockInfo.required)}/${unlockInfo.required}, can unlock with cards`,
          )
        : tr(
            `${config.name}: закрыт, карточки ${Math.min(unlockInfo.cards, unlockInfo.required)}/${unlockInfo.required}`,
            `${config.name}: locked, cards ${Math.min(unlockInfo.cards, unlockInfo.required)}/${unlockInfo.required}`,
          );

      const card = el(
        'div',
        {
          className: `tt-hangar__tank-card is-locked${canUnlockNow ? ' is-ready' : ''}${showBuyable ? ' is-buyable' : ''}`,
          attrs: { 'data-tank': tankId, 'aria-label': lockedAria },
        },
        showBuyable
          ? el('span', { className: 'tt-hangar__card-rays', attrs: { 'aria-hidden': 'true' } })
          : null,
        art,
        tierBadge,
        elementBadge,
        progressEl,
        actionEl,
        showBuyable ? createUpgradeArrow() : null,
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

    destroyTankRig();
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
      closeSkinsModal();
      if (hintTimer !== null) {
        window.clearTimeout(hintTimer);
        hintTimer = null;
      }
      clearUpgradeCelebration();
      destroyTankRig();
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
