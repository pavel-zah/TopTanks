// Вкладка «Капитаны» единого мета-хаба: 4 крупные карточки капитанов
// (иконка, крупный бонус, состояние: закрыто до 3 уровня / доступен для найма /
// открыт / активен). Сохранение проверок и тостов старого экрана Skills.ts.

import {
  clear,
  createButton3D,
  el,
  formatNumber,
  icon,
} from '../../index';
import type { Button3DHandle, Button3DOptions, Button3DScheme, IconName } from '../../index';
import type { ScreenContext, ScreenHandle } from '../../../../meta/app/contracts';
import { tr } from '../../../../i18n.ts';
import {
  CAPTAIN_DEFS,
  CAPTAINS_UNLOCK_PLAYER_LEVEL,
  TITAN_SUDDEN_DEATH_SHIELD_HP,
} from '../../../../meta/config/index.ts';
import type { CaptainDef } from '../../../../meta/config/index.ts';
import {
  canUnlockCaptain,
  isCaptainsUnlocked,
} from '../../../../meta/logic/loadout.ts';
import type { GameProgress } from '../../../../meta/types.ts';

const STYLE_ID = 'tt-metahub-captains-tab-styles';
const TAB_HEADING_ID = 'tt-metahub-captains-title';
const CAPTAIN_ICON_SIZE = 34;
const CAPTAIN_LOCK_ICON_SIZE = 24;
const COST_ICON_SIZE = 18;

function getCaptainsLockedText(): string {
  return tr(
    `Откроется на ${CAPTAINS_UNLOCK_PLAYER_LEVEL} уровне игрока`,
    `Unlocks at player level ${CAPTAINS_UNLOCK_PLAYER_LEVEL}`,
  );
}

interface CaptainVisual {
  rarityLabel: string;
  color: string;
  iconName: IconName;
  bonusText: string;
}

function getDefaultCaptainVisual(): CaptainVisual {
  return {
    rarityLabel: tr('Командир', 'Captain'),
    color: '#c4b5fd',
    iconName: 'captain',
    bonusText: tr('Бонус капитана', 'Captain bonus'),
  };
}

function getCaptainVisual(captainId: string): CaptainVisual {
  switch (captainId) {
    case 'sergeant':
      return {
        rarityLabel: tr('Обычный', 'Common'),
        color: '#cbd5e1',
        iconName: 'fire',
        bonusText: tr('+10% урона у бочек', '+10% barrel damage'),
      };
    case 'storm':
      return {
        rarityLabel: tr('Редкий', 'Rare'),
        color: '#7dd3fc',
        iconName: 'weapon',
        bonusText: tr('Ветер -30%', 'Wind -30%'),
      };
    case 'cryo':
      return {
        rarityLabel: tr('Эпический', 'Epic'),
        color: '#f0abfc',
        iconName: 'snowflake',
        bonusText: tr('Ящики ближе на 25%', 'Crates 25% closer'),
      };
    case 'titan':
      return {
        rarityLabel: tr('Легендарный', 'Legendary'),
        color: '#fde047',
        iconName: 'crown',
        bonusText: tr(
          `Щит +${formatNumber(TITAN_SUDDEN_DEATH_SHIELD_HP)} HP`,
          `Shield +${formatNumber(TITAN_SUDDEN_DEATH_SHIELD_HP)} HP`,
        ),
      };
    default:
      return getDefaultCaptainVisual();
  }
}

const CAPTAINS_CSS = `
.tt-metahub-captains {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  color: #ffffff;
}
.tt-metahub-captains__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-metahub-captains__title {
  margin: 0;
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: clamp(20px, 2.6vw, 32px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captains__badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  padding: 6px 14px;
  border-radius: 10px;
  background: linear-gradient(180deg, #8b5cf6 0%, #6d28d9 100%);
  box-shadow:
    0 4px 0 #4c1d95,
    0 8px 12px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.35);
  color: #ffffff;
  font-size: clamp(13px, 1.5vw, 17px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captains__badge svg {
  display: block;
  width: 1.3em;
  height: 1.3em;
}
.tt-metahub-captains__badge.is-locked {
  background: linear-gradient(180deg, #fbbf24 0%, #d97706 100%);
  box-shadow:
    0 4px 0 #92400e,
    0 8px 12px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.45);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

.tt-metahub-captains__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

.tt-metahub-captains__lock {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  min-width: 0;
  padding: 8px 14px;
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(78, 44, 156, 0.92), rgba(24, 12, 58, 0.96));
  box-shadow:
    0 5px 0 rgba(8, 3, 28, 0.55),
    0 10px 18px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.2);
}
.tt-metahub-captains__lock-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: linear-gradient(180deg, #fde047 0%, #f59e0b 100%);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 3px 0 #b45309,
    inset 0 2px 0 rgba(255, 255, 255, 0.5);
}
.tt-metahub-captains__lock-icon svg {
  display: block;
  width: 24px;
  height: 24px;
}
.tt-metahub-captains__lock-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.tt-metahub-captains__lock-title {
  margin: 0;
  color: #ffffff;
  font-size: clamp(13px, 1.4vw, 16px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captains__lock-text {
  margin: 0;
  color: #ffffff;
  font-size: clamp(11px, 1.2vw, 13px);
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.02em;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

.tt-metahub-captains__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(190px, 1fr));
  gap: 12px;
  flex: 1 1 auto;
  min-height: 0;
  align-content: stretch;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 8px 10px 12px 8px;
  scrollbar-width: thin;
  scrollbar-color: rgba(196, 181, 253, 0.45) transparent;
}
.tt-metahub-captains__grid::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.tt-metahub-captains__grid::-webkit-scrollbar-thumb {
  background: rgba(196, 181, 253, 0.42);
  border-radius: 6px;
}
.tt-metahub-captains__grid::-webkit-scrollbar-track {
  background: transparent;
}

.tt-metahub-captain-card {
  --cap-color: #c4b5fd;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  min-height: 0;
  padding: 12px 14px;
  border: 0;
  border-radius: 14px;
  color: #ffffff;
  background:
    radial-gradient(circle at 92% 4%, rgba(255, 255, 255, 0.2), transparent 42%),
    linear-gradient(160deg, #8b5cf6 0%, #6d28d9 62%, #5b21b6 100%);
  box-shadow:
    0 5px 0 #3f1a8a,
    0 10px 18px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.3),
    inset 0 -2px 0 rgba(0, 0, 0, 0.14);
  overflow: hidden;
}
.tt-metahub-captain-card::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: radial-gradient(120% 100% at 100% 0%, var(--cap-color), transparent 55%);
  opacity: 0.26;
}
.tt-metahub-captain-card > * {
  position: relative;
  z-index: 1;
}
.tt-metahub-captain-card.is-active {
  background:
    radial-gradient(circle at 92% 4%, rgba(255, 255, 255, 0.26), transparent 42%),
    linear-gradient(160deg, #a78bfa 0%, #7c3aed 58%, #6d28d9 100%);
  box-shadow:
    0 0 0 4px #fde047,
    0 0 0 8px rgba(253, 224, 71, 0.28),
    0 5px 0 #4c1d95,
    0 14px 22px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.35);
}
.tt-metahub-captain-card.is-locked-level {
  background:
    radial-gradient(circle at 92% 4%, rgba(255, 255, 255, 0.12), transparent 42%),
    linear-gradient(160deg, #6d5aa8 0%, #4f3d86 62%, #3f2d72 100%);
  box-shadow:
    0 5px 0 #2c1a5c,
    0 10px 18px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.2),
    inset 0 -2px 0 rgba(0, 0, 0, 0.16);
}
.tt-metahub-captain-card.is-locked-level::before {
  opacity: 0.14;
}

.tt-metahub-captain-card__head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.tt-metahub-captain-card__emblem {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 52px;
  height: 52px;
  border-radius: 12px;
  background:
    radial-gradient(circle at 50% 26%, rgba(255, 255, 255, 0.45), rgba(255, 255, 255, 0) 58%),
    var(--cap-color);
  box-shadow:
    0 4px 0 rgba(30, 10, 70, 0.55),
    inset 0 2px 0 rgba(255, 255, 255, 0.5);
}
.tt-metahub-captain-card__emblem > svg {
  display: block;
  width: 34px;
  height: 34px;
}
.tt-metahub-captain-card__emblem-lock {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: inherit;
  background: rgba(10, 4, 28, 0.7);
  color: #ffffff;
}
.tt-metahub-captain-card__emblem-lock svg {
  display: block;
  width: 24px;
  height: 24px;
}
.tt-metahub-captain-card__titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-metahub-captain-card__name {
  margin: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(16px, 1.6vw, 22px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captain-card__rarity {
  overflow: hidden;
  color: #ffffff;
  font-size: 12px;
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captain-card__status {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  padding: 3px 9px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captain-card__status svg {
  display: block;
  width: 12px;
  height: 12px;
}
.tt-metahub-captain-card__status--active {
  background: linear-gradient(180deg, #fde047 0%, #f59e0b 100%);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 2px 0 #b45309,
    inset 0 1px 0 rgba(255, 255, 255, 0.55);
}
.tt-metahub-captain-card__status--unlocked {
  background: linear-gradient(180deg, #a3e635 0%, #65a30d 100%);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 2px 0 #3f6212,
    inset 0 1px 0 rgba(255, 255, 255, 0.5);
}
.tt-metahub-captain-card__status--hire {
  background: linear-gradient(180deg, #38bdf8 0%, #0284c7 100%);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 2px 0 #075985,
    inset 0 1px 0 rgba(255, 255, 255, 0.45);
}

.tt-metahub-captain-card__bonus {
  margin: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(18px, 1.9vw, 26px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captain-card__desc {
  margin: 0;
  color: #ffffff;
  font-size: clamp(13px, 1.3vw, 15px);
  font-weight: 800;
  line-height: 1.25;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

.tt-metahub-captain-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  min-width: 0;
}
.tt-metahub-captain-card__footer .tt-btn {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 240px;
}
.tt-metahub-captain-cost {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  padding: 3px 10px 3px 5px;
  border-radius: 8px;
  background: rgba(15, 8, 40, 0.62);
  color: #ffffff;
  font-size: 16px;
  font-weight: 900;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 3px 0 rgba(8, 3, 28, 0.5),
    inset 0 2px 0 rgba(255, 255, 255, 0.2);
}
.tt-metahub-captain-cost svg {
  display: block;
  width: 18px;
  height: 18px;
}
.tt-metahub-captain-cost.is-free {
  color: #ffffff;
}
.tt-metahub-captain-cost.is-short {
  color: #ffffff;
  background: rgba(127, 29, 29, 0.62);
  box-shadow:
    0 3px 0 rgba(69, 10, 10, 0.7),
    inset 0 2px 0 rgba(255, 255, 255, 0.18);
}
.tt-metahub-captain-card__locked {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: #ffffff;
  font-size: clamp(12px, 1.3vw, 15px);
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-captain-card__locked svg {
  display: block;
  flex: 0 0 auto;
  width: 1.2em;
  height: 1.2em;
  color: #ffffff;
}

@media (max-height: 560px) {
  .tt-metahub-captains {
    gap: 6px;
  }
  .tt-metahub-captains__title {
    font-size: 18px;
  }
  .tt-metahub-captains__badge {
    gap: 5px;
    padding: 4px 10px;
    font-size: 12px;
  }
  .tt-metahub-captains__body {
    gap: 6px;
  }
  .tt-metahub-captains__lock {
    gap: 8px;
    padding: 5px 10px;
    border-radius: 12px;
  }
  .tt-metahub-captains__lock-icon {
    width: 30px;
    height: 30px;
    border-radius: 8px;
  }
  .tt-metahub-captains__lock-icon svg {
    width: 18px;
    height: 18px;
  }
  .tt-metahub-captains__lock-title {
    font-size: 12px;
  }
  .tt-metahub-captains__lock-text {
    font-size: 10px;
  }
  .tt-metahub-captains__grid {
    grid-template-rows: repeat(2, minmax(118px, 1fr));
    gap: 8px;
    padding: 4px 6px 8px 4px;
  }
  .tt-metahub-captain-card {
    gap: 4px;
    padding: 8px 10px;
    border-radius: 14px;
  }
  .tt-metahub-captain-card__head {
    gap: 7px;
  }
  .tt-metahub-captain-card__emblem {
    width: 38px;
    height: 38px;
    border-radius: 10px;
  }
  .tt-metahub-captain-card__emblem > svg {
    width: 25px;
    height: 25px;
  }
  .tt-metahub-captain-card__emblem-lock svg {
    width: 18px;
    height: 18px;
  }
  .tt-metahub-captain-card__name {
    font-size: 14px;
  }
  .tt-metahub-captain-card__rarity {
    font-size: 10px;
  }
  .tt-metahub-captain-card__status {
    padding: 2px 6px;
    font-size: 9px;
  }
  .tt-metahub-captain-card__status svg {
    width: 10px;
    height: 10px;
  }
  .tt-metahub-captain-card__bonus {
    font-size: 18px;
  }
  .tt-metahub-captain-card__desc {
    display: none;
  }
  .tt-metahub-captain-card__footer {
    gap: 6px;
  }
  .tt-metahub-captain-card__footer .tt-btn {
    min-height: 32px;
    padding: 5px 10px;
    border-radius: 10px;
    font-size: 12px;
    letter-spacing: 0.01em;
    gap: 5px;
  }
  .tt-metahub-captain-card__footer .tt-btn .tt-btn__icon svg {
    width: 13px;
    height: 13px;
  }
  .tt-metahub-captain-cost {
    gap: 3px;
    padding: 2px 7px 2px 4px;
    font-size: 12px;
  }
  .tt-metahub-captain-cost svg {
    width: 14px;
    height: 14px;
  }
  .tt-metahub-captain-card__locked {
    gap: 4px;
    font-size: 11px;
  }
}

@media (max-height: 460px), (max-width: 760px) {
  .tt-metahub-captains {
    gap: 5px;
  }
  .tt-metahub-captains__title {
    font-size: 16px;
  }
  .tt-metahub-captains__badge {
    gap: 4px;
    padding: 3px 8px;
    font-size: 10.5px;
    box-shadow:
      0 3px 0 #4c1d95,
      0 5px 8px rgba(8, 3, 28, 0.35),
      inset 0 2px 0 rgba(255, 255, 255, 0.3);
  }
  .tt-metahub-captains__badge svg {
    width: 13px;
    height: 13px;
  }
  .tt-metahub-captains__body {
    gap: 5px;
  }
  .tt-metahub-captains__lock {
    gap: 6px;
    padding: 4px 8px;
    border-radius: 10px;
    box-shadow:
      0 3px 0 rgba(8, 3, 28, 0.55),
      inset 0 2px 0 rgba(255, 255, 255, 0.18);
  }
  .tt-metahub-captains__lock-icon {
    width: 26px;
    height: 26px;
    border-radius: 8px;
    box-shadow:
      0 2px 0 #b45309,
      inset 0 2px 0 rgba(255, 255, 255, 0.5);
  }
  .tt-metahub-captains__lock-icon svg {
    width: 15px;
    height: 15px;
  }
  .tt-metahub-captains__lock-body {
    gap: 0;
  }
  .tt-metahub-captains__lock-title {
    font-size: 10.5px;
  }
  .tt-metahub-captains__lock-text {
    font-size: 9.5px;
  }
  .tt-metahub-captains__grid {
    grid-template-rows: repeat(2, minmax(96px, 1fr));
    gap: 8px;
    padding: 4px 6px 8px 4px;
  }
  .tt-metahub-captain-card {
    gap: 3px;
    padding: 6px 7px;
    border-radius: 12px;
    box-shadow:
      0 4px 0 #3f1a8a,
      0 6px 10px rgba(8, 3, 28, 0.35),
      inset 0 2px 0 rgba(255, 255, 255, 0.28),
      inset 0 -2px 0 rgba(0, 0, 0, 0.12);
  }
  .tt-metahub-captain-card.is-active {
    box-shadow:
      0 0 0 3px #fde047,
      0 0 0 6px rgba(253, 224, 71, 0.26),
      0 4px 0 #4c1d95,
      0 8px 12px rgba(8, 3, 28, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.32);
  }
  .tt-metahub-captain-card__head {
    gap: 5px;
  }
  .tt-metahub-captain-card__emblem {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    box-shadow:
      0 2px 0 rgba(30, 10, 70, 0.55),
      inset 0 2px 0 rgba(255, 255, 255, 0.45);
  }
  .tt-metahub-captain-card__emblem > svg {
    width: 19px;
    height: 19px;
  }
  .tt-metahub-captain-card__emblem-lock svg {
    width: 14px;
    height: 14px;
  }
  .tt-metahub-captain-card__titles {
    gap: 1px;
  }
  .tt-metahub-captain-card__name {
    font-size: 11px;
    letter-spacing: 0;
  }
  .tt-metahub-captain-card__rarity {
    font-size: 9px;
    letter-spacing: 0.02em;
  }
  .tt-metahub-captain-card__status {
    gap: 2px;
    padding: 1px 4px;
    font-size: 8.5px;
    letter-spacing: 0;
    box-shadow:
      0 1px 0 rgba(8, 3, 28, 0.45),
      inset 0 1px 0 rgba(255, 255, 255, 0.4);
  }
  .tt-metahub-captain-card__status svg {
    display: none;
  }
  .tt-metahub-captain-card__bonus {
    font-size: 15px;
    letter-spacing: 0;
  }
  .tt-metahub-captain-card__footer {
    gap: 4px;
  }
  .tt-metahub-captain-card__footer .tt-btn {
    min-height: 28px;
    padding: 4px 7px;
    border-radius: 10px;
    font-size: 10.5px;
    letter-spacing: 0;
    gap: 3px;
    box-shadow:
      0 3px 0 var(--tt-btn-edge),
      0 4px 7px rgba(8, 3, 28, 0.35),
      inset 0 2px 0 rgba(255, 255, 255, 0.35);
  }
  .tt-metahub-captain-card__footer .tt-btn .tt-btn__icon svg {
    width: 12px;
    height: 12px;
  }
  .tt-metahub-captain-cost {
    gap: 2px;
    padding: 1px 6px 1px 3px;
    font-size: 10.5px;
    box-shadow:
      0 2px 0 rgba(8, 3, 28, 0.5),
      inset 0 2px 0 rgba(255, 255, 255, 0.18);
  }
  .tt-metahub-captain-cost svg {
    width: 12px;
    height: 12px;
  }
  .tt-metahub-captain-card__locked {
    gap: 3px;
    font-size: 10px;
    letter-spacing: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-metahub-captain-card {
    transition: none;
  }
}
`;

function ensureCaptainsStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CAPTAINS_CSS;
  document.head.append(style);
}

function crystalsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  let ruWord = 'кристаллов';
  if (mod10 === 1 && mod100 !== 11) {
    ruWord = 'кристалл';
  } else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    ruWord = 'кристалла';
  }
  return tr(ruWord, count === 1 ? 'crystal' : 'crystals');
}

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Монтирует вкладку «Капитаны» в контейнер хаба и возвращает дескриптор очистки. */
export function mountCaptainsTab(container: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureCaptainsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let actionButtons: Button3DHandle[] = [];

  // --- Заголовок и счётчик нанятых ------------------------------------------

  const headerBadgeEl = el('span', { className: 'tt-metahub-captains__badge' });
  const header = el(
    'div',
    { className: 'tt-metahub-captains__head' },
    el('h2', {
      className: 'tt-metahub-captains__title',
      text: tr('КАПИТАНЫ', 'CAPTAINS'),
      attrs: { id: TAB_HEADING_ID },
    }),
    headerBadgeEl,
  );

  const captainsBody = el('div', { className: 'tt-metahub-captains__body' });

  const root = el(
    'div',
    {
      className: 'tt-metahub-captains',
      attrs: { 'data-metahub-tab': 'captains' },
    },
    header,
    captainsBody,
  );
  container.append(root);

  // --- Действия --------------------------------------------------------------

  function addActionButton(options: Button3DOptions): Button3DHandle {
    const handle = createButton3D(options);
    actionButtons.push(handle);
    return handle;
  }

  function handleUnlockCaptain(def: CaptainDef): void {
    if (destroyed) {
      return;
    }
    if (ctx.store.unlockCaptain(def.id)) {
      ctx.toast(
        tr(`Командир открыт: ${def.title}`, `Captain unlocked: ${def.title}`),
      );
      return;
    }
    const progress = ctx.store.getState().progress;
    if (!isCaptainsUnlocked(progress)) {
      ctx.toast(getCaptainsLockedText());
      return;
    }
    if (progress.meta.unlockedCaptains.includes(def.id)) {
      ctx.toast(
        tr(`Командир уже открыт: ${def.title}`, `Captain already unlocked: ${def.title}`),
      );
      return;
    }
    const gems = toNonNegativeInt(progress.gems);
    if (def.gemCost > gems) {
      const short = def.gemCost - gems;
      ctx.toast(
        tr(
          `Не хватает ${formatNumber(short)} ${crystalsWord(short)} на командира «${def.title}»`,
          `Need ${formatNumber(short)} more ${crystalsWord(short)} to unlock captain "${def.title}"`,
        ),
      );
      return;
    }
    ctx.toast(
      tr(`Не удалось открыть командира: ${def.title}`, `Failed to unlock captain: ${def.title}`),
    );
  }

  function handleSelectCaptain(captainId: string | null, def: CaptainDef): void {
    if (destroyed) {
      return;
    }
    if (ctx.store.selectCaptain(captainId)) {
      ctx.toast(
        captainId === null
          ? tr('Активный командир снят', 'Active captain removed')
          : tr(`Командир выбран: ${def.title}`, `Captain selected: ${def.title}`),
      );
      return;
    }
    ctx.toast(
      captainId === null
        ? tr('Не удалось снять командира', 'Failed to remove captain')
        : tr(
            `Не удалось выбрать командира: ${def.title}`,
            `Failed to select captain: ${def.title}`,
          ),
    );
  }

  // --- Карточки --------------------------------------------------------------

  function createCaptainCost(def: CaptainDef, gemsValue: number, unlocked: boolean): HTMLElement {
    if (def.gemCost <= 0) {
      return el(
        'span',
        { className: 'tt-metahub-captain-cost is-free' },
        icon('gift', COST_ICON_SIZE),
        el('span', { text: tr('Бесплатно', 'Free') }),
      );
    }
    const gems = toNonNegativeInt(gemsValue);
    const short = !unlocked && gems < def.gemCost;
    return el(
      'span',
      {
        className: short ? 'tt-metahub-captain-cost is-short' : 'tt-metahub-captain-cost',
        attrs: {
          title: tr(`Кристаллы: ${formatNumber(def.gemCost)}`, `Crystals: ${formatNumber(def.gemCost)}`),
        },
      },
      icon('gem', COST_ICON_SIZE),
      el('span', { text: formatNumber(def.gemCost) }),
    );
  }

  function createLockedCaptainCard(def: CaptainDef): HTMLElement {
    const visual = getCaptainVisual(def.id);
    const lockedText = getCaptainsLockedText();
    const emblem = el('span', {
      className: 'tt-metahub-captain-card__emblem',
      attrs: { 'aria-hidden': 'true' },
    });
    emblem.append(icon(visual.iconName, CAPTAIN_ICON_SIZE));
    const lockOverlay = el('span', {
      className: 'tt-metahub-captain-card__emblem-lock',
      attrs: { 'aria-hidden': 'true' },
    });
    lockOverlay.append(icon('lock', CAPTAIN_LOCK_ICON_SIZE));
    emblem.append(lockOverlay);

    return el(
      'article',
      {
        className: 'tt-metahub-captain-card is-locked-level',
        attrs: {
          'aria-disabled': 'true',
          'aria-label': `${def.title}, ${visual.rarityLabel}. ${lockedText}`,
          title: def.description,
        },
        dataset: { captain: def.id },
        style: { '--cap-color': visual.color },
      },
      el(
        'div',
        { className: 'tt-metahub-captain-card__head' },
        emblem,
        el(
          'div',
          { className: 'tt-metahub-captain-card__titles' },
          el('h3', {
            className: 'tt-metahub-captain-card__name',
            text: def.title,
            attrs: { title: def.title },
          }),
          el('span', { className: 'tt-metahub-captain-card__rarity', text: visual.rarityLabel }),
        ),
      ),
      el('p', { className: 'tt-metahub-captain-card__bonus', text: visual.bonusText }),
      el('p', { className: 'tt-metahub-captain-card__desc', text: def.description }),
      el(
        'div',
        { className: 'tt-metahub-captain-card__footer' },
        el(
          'span',
          { className: 'tt-metahub-captain-card__locked' },
          icon('lock', 14),
          el('span', { text: lockedText }),
        ),
      ),
    );
  }

  function createCaptainCard(
    def: CaptainDef,
    progress: GameProgress,
    unlocked: boolean,
    active: boolean,
  ): HTMLElement {
    const visual = getCaptainVisual(def.id);
    const isActive = unlocked && active;

    const emblem = el('span', {
      className: 'tt-metahub-captain-card__emblem',
      attrs: { 'aria-hidden': 'true' },
    });
    emblem.append(icon(visual.iconName, CAPTAIN_ICON_SIZE));

    const head = el(
      'div',
      { className: 'tt-metahub-captain-card__head' },
      emblem,
      el(
        'div',
        { className: 'tt-metahub-captain-card__titles' },
        el('h3', {
          className: 'tt-metahub-captain-card__name',
          text: def.title,
          attrs: { title: def.title },
        }),
        el('span', { className: 'tt-metahub-captain-card__rarity', text: visual.rarityLabel }),
      ),
    );

    if (isActive) {
      const badge = el('span', {
        className: 'tt-metahub-captain-card__status tt-metahub-captain-card__status--active',
      });
      badge.append(icon('check', 12), el('span', { text: tr('Активен', 'Active') }));
      head.append(badge);
    } else if (unlocked) {
      const badge = el('span', {
        className: 'tt-metahub-captain-card__status tt-metahub-captain-card__status--unlocked',
      });
      badge.append(icon('check', 12), el('span', { text: tr('Открыт', 'Unlocked') }));
      head.append(badge);
    } else {
      const badge = el('span', {
        className: 'tt-metahub-captain-card__status tt-metahub-captain-card__status--hire',
      });
      badge.append(icon('plus', 12), el('span', { text: tr('Доступен', 'Available') }));
      head.append(badge);
    }

    const bonusEl = el('p', {
      className: 'tt-metahub-captain-card__bonus',
      text: visual.bonusText,
    });
    const descEl = el('p', { className: 'tt-metahub-captain-card__desc', text: def.description });
    const footer = el('div', { className: 'tt-metahub-captain-card__footer' });

    if (unlocked) {
      footer.append(createCaptainCost(def, progress.gems, true));
      if (isActive) {
        const button = addActionButton({
          label: tr('Снять', 'Remove'),
          scheme: 'neutral',
          size: 'sm',
          className: 'tt-metahub-captain-card__btn',
          onClick: () => handleSelectCaptain(null, def),
        });
        const hint = tr(
          `Снять активного командира «${def.title}»`,
          `Remove active captain "${def.title}"`,
        );
        button.element.title = hint;
        button.element.setAttribute('aria-label', hint);
        footer.append(button.element);
      } else {
        const button = addActionButton({
          label: tr('Выбрать', 'Select'),
          scheme: 'green',
          size: 'sm',
          icon: 'check',
          className: 'tt-metahub-captain-card__btn',
          onClick: () => handleSelectCaptain(def.id, def),
        });
        const hint = tr(
          `Сделать командира «${def.title}» активным`,
          `Make captain "${def.title}" active`,
        );
        button.element.title = hint;
        button.element.setAttribute('aria-label', hint);
        footer.append(button.element);
      }
    } else {
      const canUnlock = canUnlockCaptain(progress, def.id);
      const paid = def.gemCost > 0;
      const scheme: Button3DScheme = paid ? 'gold' : 'green';
      const button = addActionButton({
        label: paid
          ? tr(
              `Открыть за ${formatNumber(def.gemCost)}`,
              `Unlock for ${formatNumber(def.gemCost)}`,
            )
          : tr('Открыть', 'Unlock'),
        scheme,
        size: 'sm',
        icon: paid ? 'gem' : 'gift',
        className: 'tt-metahub-captain-card__btn',
        disabled: !canUnlock,
        onClick: () => handleUnlockCaptain(def),
      });
      if (canUnlock) {
        const hint = paid
          ? tr(
              `Открыть командира «${def.title}» за ${formatNumber(def.gemCost)} ${crystalsWord(def.gemCost)}`,
              `Unlock captain "${def.title}" for ${formatNumber(def.gemCost)} ${crystalsWord(def.gemCost)}`,
            )
          : tr(
              `Открыть бесплатного командира «${def.title}»`,
              `Unlock free captain "${def.title}"`,
            );
        button.element.title = hint;
        button.element.setAttribute('aria-label', hint);
      } else {
        const gems = toNonNegativeInt(progress.gems);
        const short = Math.max(0, def.gemCost - gems);
        const hint = paid
          ? tr(
              `Не хватает ${formatNumber(short)} ${crystalsWord(short)} (цена ${formatNumber(def.gemCost)}, у вас ${formatNumber(gems)})`,
              `Need ${formatNumber(short)} more ${crystalsWord(short)} (price ${formatNumber(def.gemCost)}, you have ${formatNumber(gems)})`,
            )
          : tr('Командир сейчас недоступен', 'Captain is currently unavailable');
        button.element.title = hint;
        button.element.setAttribute(
          'aria-label',
          tr(
            `Открыть командира «${def.title}» пока нельзя: ${hint}`,
            `Cannot unlock captain "${def.title}" yet: ${hint}`,
          ),
        );
      }
      footer.append(createCaptainCost(def, progress.gems, false), button.element);
    }

    const statusSuffix = isActive
      ? tr('. Активен', '. Active')
      : unlocked
        ? tr('. Открыт', '. Unlocked')
        : tr('. Доступен для найма', '. Available for hire');

    return el(
      'article',
      {
        className: `tt-metahub-captain-card${isActive ? ' is-active' : ''}${
          unlocked ? ' is-unlocked' : ' is-hire'
        }`,
        attrs: {
          'aria-label': `${def.title}, ${visual.rarityLabel}${statusSuffix}`,
          title: def.description,
        },
        dataset: { captain: def.id },
        style: { '--cap-color': visual.color },
      },
      head,
      bonusEl,
      descEl,
      footer,
    );
  }

  function createCaptainsLockBanner(progress: GameProgress): HTMLElement {
    const level = Math.max(
      1,
      Math.floor(Number.isFinite(progress.playerLevel) ? progress.playerLevel : 1),
    );
    const iconWrap = el('span', {
      className: 'tt-metahub-captains__lock-icon',
      attrs: { 'aria-hidden': 'true' },
    });
    iconWrap.append(icon('lock', 22));
    return el(
      'div',
      { className: 'tt-metahub-captains__lock', attrs: { role: 'status' } },
      iconWrap,
      el(
        'div',
        { className: 'tt-metahub-captains__lock-body' },
        el('p', { className: 'tt-metahub-captains__lock-title', text: getCaptainsLockedText() }),
        el('p', {
          className: 'tt-metahub-captains__lock-text',
          text: tr(
            `Ваш уровень: ${level}. Нужен ${CAPTAINS_UNLOCK_PLAYER_LEVEL} уровень.`,
            `Your level: ${level}. Required level: ${CAPTAINS_UNLOCK_PLAYER_LEVEL}.`,
          ),
        }),
      ),
    );
  }

  // --- Отрисовка -------------------------------------------------------------

  function renderHeaderBadge(progress: GameProgress): void {
    clear(headerBadgeEl);
    if (!isCaptainsUnlocked(progress)) {
      headerBadgeEl.className = 'tt-metahub-captains__badge is-locked';
      headerBadgeEl.append(
        icon('lock', 18),
        el('span', {
          text: tr(
            `Нужен ${CAPTAINS_UNLOCK_PLAYER_LEVEL} уровень`,
            `Level ${CAPTAINS_UNLOCK_PLAYER_LEVEL} required`,
          ),
        }),
      );
      headerBadgeEl.setAttribute(
        'aria-label',
        tr(
          `Капитаны откроются на ${CAPTAINS_UNLOCK_PLAYER_LEVEL} уровне игрока`,
          `Captains unlock at player level ${CAPTAINS_UNLOCK_PLAYER_LEVEL}`,
        ),
      );
      return;
    }
    const unlockedIds = progress.meta.unlockedCaptains;
    const hiredCount = CAPTAIN_DEFS.filter((def) => unlockedIds.includes(def.id)).length;
    headerBadgeEl.className = 'tt-metahub-captains__badge';
    headerBadgeEl.append(
      icon('captain', 18),
      el('span', {
        text: tr(
          `Нанято: ${hiredCount} / ${CAPTAIN_DEFS.length}`,
          `Hired: ${hiredCount} / ${CAPTAIN_DEFS.length}`,
        ),
      }),
    );
    headerBadgeEl.setAttribute(
      'aria-label',
      tr(
        `Нанято капитанов: ${hiredCount} из ${CAPTAIN_DEFS.length}`,
        `Captains hired: ${hiredCount} of ${CAPTAIN_DEFS.length}`,
      ),
    );
  }

  function renderCaptains(progress: GameProgress): void {
    renderHeaderBadge(progress);
    clear(captainsBody);

    const unlockedByLevel = isCaptainsUnlocked(progress);
    if (!unlockedByLevel) {
      const grid = el('div', {
        className: 'tt-metahub-captains__grid',
        attrs: { role: 'list' },
      });
      for (const def of CAPTAIN_DEFS) {
        grid.append(createLockedCaptainCard(def));
      }
      captainsBody.append(createCaptainsLockBanner(progress), grid);
      return;
    }

    const unlockedIds = progress.meta.unlockedCaptains;
    const activeId = progress.meta.activeCaptainId;
    const grid = el('div', {
      className: 'tt-metahub-captains__grid',
      attrs: { role: 'list', 'aria-labelledby': TAB_HEADING_ID },
    });
    for (const def of CAPTAIN_DEFS) {
      grid.append(
        createCaptainCard(
          def,
          progress,
          unlockedIds.includes(def.id),
          activeId === def.id,
        ),
      );
    }
    captainsBody.append(grid);
  }

  function render(progress: GameProgress): void {
    for (const button of actionButtons) {
      button.destroy();
    }
    actionButtons = [];
    renderCaptains(progress);
  }

  // --- Жизненный цикл --------------------------------------------------------

  render(lastProgress);

  const unsubscribe = ctx.store.subscribe((state) => {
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
      for (const button of actionButtons) {
        button.destroy();
      }
      actionButtons = [];
      root.remove();
    },
  };
}
