// Loot Flow (S7): 3-шаговая анимация победы/поражения и открытия сундуков.
// Чистый DOM/CSS поверх #meta-modals: сланцевая карточка победы,
// три карты ?, CSS 3D-переворот с каскадом и вспышками, награды из LootCard.

import {
  avatarSvg,
  clear,
  createButton3D,
  createModal,
  el,
  formatNumber,
  icon,
  tankSvg,
} from '../index';
import type {
  Button3DHandle,
  Button3DOptions,
  IconName,
  ModalHandle,
} from '../index';
import type {
  LootAction,
  LootFlowMode,
  LootFlowOptions,
  ScreenHandle,
} from '../../../meta/app/contracts';
import {
  AVATAR_RARITY_COLORS,
  getAvatarDef,
  getMetaWeapon,
  getTankConfig,
} from '../../../meta/config/index.ts';
import {
  CHEST_TIER_CONFIGS,
  CHEST_TIER_RANK,
  OVERFLOW_COINS_PER_CARD,
  SKIN_DUPLICATE_COINS,
  SKIN_RARITY,
  STARR_TAP_COUNT,
  getSkinDef,
  getTankUnitRarity,
} from '../../../meta/lootConfig.ts';
import {
  getStarUpgradeInfo,
  getTankCardUnlockInfo,
} from '../../../meta/logic/progression.ts';
import type {
  BattleRewardSummary,
  ChestOpenResult,
  ChestTier,
  GameProgress,
  LootCard,
  SkinId,
  UnitRarity,
} from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';
import { getGameShareLink, shareGame } from '../../../platform/vkPlatform.ts';
import { hasShareableLoot } from '../../../meta/logic/socialPrompts.ts';

export type { LootAction, LootFlowMode, LootFlowOptions } from '../../../meta/app/contracts';

const STYLE_ID = 'tt-s7-loot';

// Тайминги анимации раскрытия карт (должны совпадать с CSS-переходом 3D-переворота).
const CARD_REVEAL_STAGGER_MS = 260;
const CARD_REVEAL_SETTLE_MS = 640;
const UNAVAILABLE_AUTO_CLOSE_MS = 1600;
const STARR_BURST_DELAY_MS = 500;
const STARR_REVEAL_DELAY_MS = 350;

const CHEST_ICON_SIZE = 140;
const SKULL_ICON_SIZE = 88;
const LOOT_AVATAR_SIZE = 112;
const CARD_TANK_WIDTH = 96;

const CHEST_TIER_ICONS: Readonly<Record<ChestTier, IconName>> = {
  basic: 'chest',
  rare: 'chest-heroic',
  epic: 'chest-epic',
  legendary: 'chest-legendary',
};

function getChestTierIcon(tier: ChestTier): IconName {
  return CHEST_TIER_ICONS[tier] ?? 'chest';
}

function getTierShortName(tier: ChestTier): string {
  return CHEST_TIER_CONFIGS[tier].name.replace(/\s+(сундук|chest)$/i, '');
}

function hexToRgba(hex: string, alpha: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) {
    return `rgba(56, 189, 248, ${alpha})`;
  }
  const value = Number.parseInt(match[1] ?? '38bdf8', 16);
  const r = (value >> 16) & 0xff;
  const g = (value >> 8) & 0xff;
  const b = value & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getAvatarRarityLabel(rarity: UnitRarity): string {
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

function getCardRarityLabel(rarity: UnitRarity): string {
  switch (rarity) {
    case 'common':
      return tr('Обычные карточки', 'Common cards');
    case 'rare':
      return tr('Редкие карточки', 'Rare cards');
    case 'epic':
      return tr('Эпические карточки', 'Epic cards');
    case 'legendary':
      return tr('Легендарные карточки', 'Legendary cards');
  }
}

// Цвета карт по порядку: золотая, синяя, золотая (намёк на редкость).
// Тон 'pink' сохранён как имя класса, но оформлен в золотой семантической гамме.
const CARD_TONES: readonly ('pink' | 'blue')[] = ['pink', 'blue', 'pink'];

const LOOT_CSS = `
.tt-modal-backdrop.tt-loot-backdrop {
  background:
    radial-gradient(circle at 50% 35%, rgba(56, 189, 248, 0.16), transparent 58%),
    radial-gradient(circle at 50% 40%, rgba(253, 224, 71, 0.1), transparent 42%),
    rgba(10, 15, 26, 0.88);
}

.tt-modal.tt-loot-modal {
  width: min(760px, 100%);
  min-width: 0;
  padding: 18px 20px 20px;
  border: 2px solid rgba(148, 163, 184, 0.34);
  border-radius: 12px;
  background: linear-gradient(180deg, #1e293b 0%, #172033 52%, #0f172a 100%);
  box-shadow:
    0 24px 60px rgba(2, 6, 23, 0.7),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.tt-modal.tt-loot-modal--win {
  background:
    radial-gradient(90% 65% at 50% 0%, rgba(250, 204, 21, 0.2), transparent 62%),
    linear-gradient(180deg, #1e293b 0%, #172033 52%, #0f172a 100%);
  border-color: rgba(250, 204, 21, 0.55);
  box-shadow:
    0 24px 60px rgba(2, 6, 23, 0.7),
    0 0 0 1px rgba(250, 204, 21, 0.16),
    0 0 34px rgba(250, 204, 21, 0.18),
    inset 0 2px 0 rgba(255, 255, 255, 0.12);
}

.tt-modal.tt-loot-modal--lose {
  width: min(560px, 100%);
  background:
    radial-gradient(90% 65% at 50% 0%, rgba(248, 113, 113, 0.18), transparent 62%),
    linear-gradient(180deg, #1e293b 0%, #172033 52%, #0f172a 100%);
  border-color: rgba(248, 113, 113, 0.5);
  box-shadow:
    0 24px 60px rgba(2, 6, 23, 0.7),
    0 0 0 1px rgba(248, 113, 113, 0.14),
    0 0 28px rgba(248, 113, 113, 0.14),
    inset 0 2px 0 rgba(255, 255, 255, 0.1);
}

.tt-modal.tt-loot-modal--chest {
  --tt-tier-color: #38bdf8;
  --tt-tier-glow: #7dd3fc;
  --tt-tier-soft: rgba(56, 189, 248, 0.18);
  background:
    radial-gradient(90% 65% at 50% 0%, var(--tt-tier-soft), transparent 62%),
    linear-gradient(180deg, #1e293b 0%, #172033 52%, #0f172a 100%);
  border-color: var(--tt-tier-color);
  box-shadow:
    0 24px 60px rgba(2, 6, 23, 0.7),
    0 0 0 1px var(--tt-tier-soft),
    0 0 30px var(--tt-tier-soft),
    inset 0 2px 0 rgba(255, 255, 255, 0.1);
}

.tt-loot-flow {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 2px 0;
  text-align: center;
}

/* Обёртки нужны только для 2-колоночной раскладки на низком ландшафте;
   на десктопе display: contents сохраняет исходный поток. */
.tt-loot-result__main,
.tt-loot-result__side {
  display: contents;
}

.tt-loot-ribbon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  padding: 10px 36px;
  border-radius: 12px;
  color: #ffffff;
  background: linear-gradient(180deg, #f59e0b 0%, #b45309 100%);
  font-size: clamp(24px, 4vw, 34px);
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(69, 26, 3, 0.65);
  box-shadow:
    0 5px 0 #78350f,
    0 10px 20px rgba(2, 6, 23, 0.5),
    inset 0 2px 0 rgba(255, 255, 255, 0.32);
  animation: tt-loot-ribbon-in 0.4s cubic-bezier(0.2, 1.4, 0.4, 1) both;
}

.tt-loot-ribbon--lose {
  color: #ffffff;
  background: linear-gradient(180deg, #ef4444 0%, #b91c1c 100%);
  text-shadow: 0 2px 0 rgba(69, 10, 10, 0.65);
  box-shadow:
    0 5px 0 #7f1d1d,
    0 10px 20px rgba(2, 6, 23, 0.5),
    inset 0 2px 0 rgba(255, 255, 255, 0.3);
}

.tt-loot-chest-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 200px;
  height: 180px;
  margin: 2px 0;
}

.tt-loot-rays {
  position: absolute;
  inset: -8px;
  border-radius: 12px;
  background: repeating-conic-gradient(
    from 0deg,
    rgba(253, 224, 71, 0.34) 0 9deg,
    rgba(253, 224, 71, 0) 9deg 24deg
  );
  -webkit-mask-image: radial-gradient(circle, #000 0 24%, transparent 68%);
  mask-image: radial-gradient(circle, #000 0 24%, transparent 68%);
  animation: tt-loot-rays-spin 10s linear infinite;
  pointer-events: none;
}

.tt-loot-halo {
  position: absolute;
  width: 160px;
  height: 160px;
  border-radius: 12px;
  background: radial-gradient(
    circle,
    rgba(253, 224, 71, 0.5),
    rgba(56, 189, 248, 0.2) 48%,
    transparent 70%
  );
  animation: tt-loot-halo-pulse 1.5s ease-in-out infinite;
  pointer-events: none;
}

.tt-loot-chest-icon {
  position: relative;
  z-index: 1;
  display: inline-flex;
  width: 140px;
  height: 140px;
  filter: drop-shadow(0 10px 16px rgba(2, 6, 23, 0.5));
  animation: tt-loot-chest-pulse 1.4s ease-in-out infinite;
}

.tt-loot-chest-icon svg {
  display: block;
  width: 100%;
  height: 100%;
}

.tt-loot-emblem {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 124px;
  height: 124px;
  border: 2px solid rgba(248, 113, 113, 0.5);
  border-radius: 12px;
  background: radial-gradient(
    circle at 50% 35%,
    rgba(248, 113, 113, 0.36),
    rgba(15, 23, 42, 0.95) 70%
  );
  color: #ffffff;
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.14),
    0 8px 18px rgba(2, 6, 23, 0.5);
}

.tt-loot-emblem svg {
  display: block;
  width: 88px;
  height: 88px;
}

.tt-loot-heading {
  margin: 0;
  color: #ffffff;
  font-size: clamp(24px, 3.2vw, 30px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
  overflow-wrap: anywhere;
}

.tt-loot-hint {
  margin: 0;
  color: #ffffff;
  font-size: clamp(18px, 2.2vw, 22px);
  font-weight: 800;
  line-height: 1.3;
  text-align: center;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
}

.tt-loot-hint--error {
  color: #fecaca;
}

.tt-loot-summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.tt-loot-rewards {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.tt-loot-reward-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px 8px 10px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  color: #ffffff;
  font-size: clamp(28px, 3vw, 32px);
  font-weight: 900;
  line-height: 1.1;
  text-shadow: 0 2px 0 rgba(2, 6, 23, 0.45);
  box-shadow:
    0 3px 0 rgba(15, 23, 42, 0.65),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.tt-loot-reward-chip__icon {
  display: inline-flex;
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
}

.tt-loot-reward-chip__icon svg {
  display: block;
  width: 100%;
  height: 100%;
}

.tt-loot-level-row {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
}

.tt-loot-level-text {
  color: #ffffff;
  font-size: clamp(18px, 2.2vw, 22px);
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
}

.tt-loot-level-up {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px 6px 10px;
  border-radius: 12px;
  background: linear-gradient(180deg, #fbbf24, #d97706);
  color: #ffffff;
  font-size: clamp(18px, 2.2vw, 22px);
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(69, 26, 3, 0.6);
  box-shadow:
    0 3px 0 #92400e,
    0 0 14px rgba(251, 191, 36, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.3);
  animation: tt-loot-level-pop 0.5s cubic-bezier(0.2, 1.4, 0.4, 1) both;
}

.tt-loot-level-up svg {
  display: block;
  width: 22px;
  height: 22px;
}

.tt-loot-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: stretch;
  justify-content: center;
  gap: 14px;
  width: 100%;
  min-width: 0;
}

.tt-loot-card {
  --tt-card-border: #fbbf24;
  --tt-card-edge: #92400e;
  --tt-card-top: #f59e0b;
  --tt-card-bottom: #b45309;
  --tt-card-glow: rgba(251, 191, 36, 0.45);
  position: relative;
  display: block;
  width: 100%;
  min-width: 0;
  height: clamp(188px, 28vh, 232px);
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: none;
  color: #ffffff;
  font: inherit;
  perspective: 1000px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.16s ease;
}

.tt-loot-card:disabled {
  cursor: default;
}

.tt-loot-card:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: 3px;
}

.tt-loot-card--blue {
  --tt-card-border: #38bdf8;
  --tt-card-edge: #075985;
  --tt-card-top: #0ea5e9;
  --tt-card-bottom: #075985;
  --tt-card-glow: rgba(56, 189, 248, 0.45);
}

.tt-loot-card__inner {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transform: rotateY(0deg);
  transition: transform 0.58s cubic-bezier(0.3, 0.75, 0.35, 1);
  will-change: transform;
}

.tt-loot-card.is-revealed .tt-loot-card__inner {
  transform: rotateY(180deg);
}

.tt-loot-card__face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 10px 8px;
  overflow: hidden;
  border-radius: 12px;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}

.tt-loot-card__face--back {
  border: 2px solid var(--tt-card-border);
  background:
    radial-gradient(circle at 50% 30%, rgba(255, 255, 255, 0.3), transparent 48%),
    repeating-linear-gradient(
      135deg,
      rgba(255, 255, 255, 0.12) 0 8px,
      transparent 8px 18px
    ),
    linear-gradient(165deg, var(--tt-card-top) 0%, var(--tt-card-bottom) 100%);
  box-shadow:
    0 5px 0 var(--tt-card-edge),
    0 10px 20px rgba(2, 6, 23, 0.5),
    inset 0 2px 0 rgba(255, 255, 255, 0.4);
}

.tt-loot-card__question {
  color: #ffffff;
  font-size: clamp(56px, 12vh, 84px);
  font-weight: 900;
  line-height: 1;
  text-shadow:
    0 4px 0 rgba(15, 23, 42, 0.35),
    0 0 18px rgba(255, 255, 255, 0.45);
  animation: tt-loot-question-float 1.8s ease-in-out infinite;
}

.tt-loot-card__face--front {
  transform: rotateY(180deg);
  border: 2px solid var(--tt-card-border);
  background:
    radial-gradient(circle at 50% 24%, var(--tt-card-glow), transparent 62%),
    linear-gradient(180deg, rgba(30, 41, 59, 0.98) 0%, rgba(15, 23, 42, 0.99) 100%);
  box-shadow:
    0 5px 0 var(--tt-card-edge),
    0 10px 20px rgba(2, 6, 23, 0.5),
    inset 0 2px 0 rgba(255, 255, 255, 0.16);
}

.tt-loot-card.is-revealed .tt-loot-card__face--front {
  box-shadow:
    0 5px 0 var(--tt-card-edge),
    0 0 22px var(--tt-card-glow),
    0 10px 20px rgba(2, 6, 23, 0.5),
    inset 0 2px 0 rgba(255, 255, 255, 0.16);
}

.tt-loot-card__flash {
  position: absolute;
  inset: -8%;
  border-radius: 12px;
  background: radial-gradient(
    circle,
    #ffffff 0%,
    rgba(253, 224, 71, 0.9) 32%,
    transparent 68%
  );
  opacity: 0;
  pointer-events: none;
}

.tt-loot-card.is-revealed .tt-loot-card__flash {
  animation: tt-loot-card-flash 0.5s ease-out 0.14s both;
}

.tt-loot-card__reward-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 100%;
  height: clamp(52px, 9vh, 68px);
  max-width: 100%;
}

.tt-loot-card__reward-icon .tt-icon {
  display: block;
  width: clamp(48px, 9vh, 64px);
  height: clamp(48px, 9vh, 64px);
}

.tt-loot-card__reward-icon .tt-tank-svg {
  display: block;
  width: clamp(84px, 16vh, 120px);
  height: auto;
  max-width: 100%;
}

.tt-loot-card__reward-icon--avatar {
  width: clamp(60px, 10vh, 88px);
  height: clamp(60px, 10vh, 88px);
}

.tt-loot-card__reward-icon--avatar svg {
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 4px 6px rgba(2, 6, 23, 0.5));
}

.tt-loot-card__reward-tags {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 2px 6px;
  max-width: 100%;
}

.tt-loot-card__reward-kind {
  max-width: 100%;
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.4);
  overflow-wrap: anywhere;
}

.tt-loot-card__reward-rarity {
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.4);
}

.tt-loot-card__reward-label {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(16px, 2vw, 20px);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.4);
  overflow-wrap: anywhere;
}

.tt-loot-card__reward-value {
  color: #ffffff;
  font-size: clamp(28px, 3.6vw, 34px);
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.4);
  white-space: nowrap;
}

.tt-loot-card__badge {
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: calc(100% - 12px);
  padding: 2px 6px;
  border: 1px solid var(--tt-card-border);
  border-radius: 7px;
  background: rgba(15, 23, 42, 0.88);
  color: #ffffff;
  font-size: 11px;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
}

.tt-loot-card__reward-sub {
  max-width: 100%;
  overflow: hidden;
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.4);
}

.tt-loot-card__note {
  max-width: 100%;
  color: #fde68a;
  font-size: 11px;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-align: center;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
  overflow-wrap: anywhere;
}

.tt-loot-card__note--ready {
  color: #86efac;
}

.tt-loot-card__note--muted {
  color: #cbd5e1;
}

/* --- Starr-Drop сцена (3 тапа) -------------------------------------------- */

.tt-loot-flow--starr {
  gap: clamp(8px, 1.8vh, 14px);
}

.tt-loot-starr__name {
  margin: 0;
  color: var(--tt-tier-color, #38bdf8);
  font-size: clamp(22px, 3.6vw, 32px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.06em;
  text-align: center;
  text-transform: uppercase;
  overflow-wrap: anywhere;
  text-shadow:
    0 2px 0 rgba(0, 0, 0, 0.45),
    0 0 16px var(--tt-tier-soft, rgba(56, 189, 248, 0.25));
}

.tt-loot-starr__banner-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: clamp(32px, 6vh, 46px);
  width: 100%;
}

.tt-loot-starr__banner {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  padding: 6px 16px;
  border: 2px solid rgba(255, 255, 255, 0.55);
  border-radius: 12px;
  background: linear-gradient(
    180deg,
    var(--tt-tier-glow, #7dd3fc) 0%,
    var(--tt-tier-color, #38bdf8) 100%
  );
  color: #0f172a;
  font-size: clamp(16px, 2.6vw, 24px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.04em;
  text-align: center;
  text-transform: uppercase;
  box-shadow:
    0 4px 0 rgba(15, 23, 42, 0.55),
    0 0 22px var(--tt-tier-glow-soft, rgba(125, 211, 252, 0.4)),
    inset 0 2px 0 rgba(255, 255, 255, 0.5);
  animation: tt-starr-banner-in 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
  overflow-wrap: anywhere;
}

.tt-loot-starr__banner[hidden] {
  display: none;
}

.tt-loot-starr__stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: min(320px, 82vw);
  height: clamp(168px, 30vh, 236px);
  margin: 0;
  overflow: visible;
}

.tt-loot-starr__chest {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: clamp(132px, 24vh, 184px);
  height: clamp(132px, 24vh, 184px);
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  filter:
    drop-shadow(0 10px 16px rgba(2, 6, 23, 0.5))
    drop-shadow(0 0 18px var(--tt-tier-glow-soft, rgba(125, 211, 252, 0.35)));
  animation: tt-loot-chest-pulse 1.4s ease-in-out infinite;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}

.tt-loot-starr__chest svg {
  display: block;
  width: 100%;
  height: 100%;
}

.tt-loot-starr__chest:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: 4px;
}

.tt-loot-starr__chest:disabled {
  cursor: default;
}

.tt-loot-starr__chest.is-tapping {
  animation: tt-starr-tap 0.34s cubic-bezier(0.22, 0.9, 0.3, 1);
}

.tt-loot-starr__flash {
  position: absolute;
  inset: 4%;
  z-index: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    #ffffff 0%,
    var(--tt-tier-glow, #7dd3fc) 34%,
    transparent 68%
  );
  opacity: 0;
  pointer-events: none;
}

.tt-loot-starr__flash.is-flashing {
  animation: tt-starr-flash 0.42s ease-out;
}

.tt-loot-starr__taps {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.tt-loot-starr__tap {
  display: block;
  width: 18px;
  height: 18px;
  border: 2px solid rgba(255, 255, 255, 0.34);
  border-radius: 6px;
  background: rgba(148, 163, 184, 0.26);
  transform: rotate(45deg);
  transition:
    background 0.16s ease,
    border-color 0.16s ease,
    box-shadow 0.16s ease,
    transform 0.16s ease;
}

.tt-loot-starr__tap.is-done {
  border-color: var(--tt-tier-glow, #7dd3fc);
  background: var(--tt-tier-color, #38bdf8);
  box-shadow: 0 0 12px var(--tt-tier-glow-soft, rgba(125, 211, 252, 0.5));
  transform: rotate(45deg) scale(1.08);
}

.tt-loot-flow--starr.is-burst .tt-loot-starr__chest,
.tt-loot-starr__chest.is-burst {
  animation: tt-starr-burst 0.35s ease-out forwards;
}

.tt-loot-flow--starr.is-burst .tt-loot-starr__flash {
  animation: tt-starr-burst-flash 0.35s ease-out forwards;
}

.tt-loot-flow--starr.is-burst .tt-loot-rays {
  animation-duration: 0.45s;
}

.tt-loot-reveal__starr {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.tt-loot-reveal__starr-line {
  margin: 0;
  color: #fde68a;
  font-size: clamp(13px, 1.8vw, 16px);
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.03em;
  text-align: center;
  text-transform: uppercase;
}

.tt-loot-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: 100%;
  margin-top: 4px;
}

.tt-loot-actions .tt-btn {
  min-width: 200px;
  min-height: 64px;
  padding: 14px 28px;
  border-radius: 12px;
  font-size: 24px;
}

.tt-loot-actions--stack {
  flex-direction: column;
  flex-wrap: nowrap;
  gap: 12px;
  width: min(100%, 340px);
  margin: 4px auto 0;
}

.tt-loot-actions--stack .tt-btn {
  width: 100%;
  min-width: 0;
}

.tt-loot-actions .tt-loot-open-btn {
  min-width: 260px;
}

/* Компактная кнопка «ПОДЕЛИТЬСЯ» рядом с основной (открыть/закрыть). */
.tt-loot-actions .tt-loot-share-btn {
  min-width: 0;
  padding: 12px 18px;
  font-size: 20px;
}

.tt-loot-btn-pop {
  animation: tt-loot-btn-pop 0.32s cubic-bezier(0.2, 1.5, 0.4, 1);
}

@media (hover: hover) {
  .tt-loot-cards.is-interactive .tt-loot-card:hover {
    transform: translateY(-4px);
  }
}

.tt-loot-cards.is-interactive .tt-loot-card:active {
  transform: translateY(2px);
}

@keyframes tt-loot-ribbon-in {
  from {
    opacity: 0;
    transform: scale(0.8) translateY(-8px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}

@keyframes tt-loot-rays-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes tt-loot-halo-pulse {
  0%,
  100% {
    transform: scale(0.9);
    opacity: 0.65;
  }
  50% {
    transform: scale(1.08);
    opacity: 1;
  }
}

@keyframes tt-loot-chest-pulse {
  0%,
  100% {
    transform: translateY(0) scale(1);
  }
  50% {
    transform: translateY(-3px) scale(1.06);
  }
}

@keyframes tt-loot-question-float {
  0%,
  100% {
    transform: translateY(0) scale(1);
  }
  50% {
    transform: translateY(-3px) scale(1.06);
  }
}

@keyframes tt-loot-card-flash {
  0% {
    opacity: 0;
    transform: scale(0.6);
  }
  30% {
    opacity: 1;
    transform: scale(1.06);
  }
  100% {
    opacity: 0;
    transform: scale(1.35);
  }
}

@keyframes tt-loot-level-pop {
  from {
    opacity: 0;
    transform: scale(0.75);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes tt-loot-btn-pop {
  0% {
    transform: scale(0.94);
  }
  55% {
    transform: scale(1.04);
  }
  100% {
    transform: scale(1);
  }
}

@keyframes tt-starr-banner-in {
  from {
    opacity: 0;
    transform: scale(0.82) translateY(-6px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}

@keyframes tt-starr-tap {
  0% {
    transform: translateY(0) scale(1) rotate(0deg);
  }
  25% {
    transform: translateY(-10px) scale(1.08) rotate(-3deg);
  }
  50% {
    transform: translateY(2px) scale(0.96) rotate(3deg);
  }
  75% {
    transform: translateY(-4px) scale(1.03) rotate(-1deg);
  }
  100% {
    transform: translateY(0) scale(1) rotate(0deg);
  }
}

@keyframes tt-starr-flash {
  0% {
    opacity: 0;
    transform: scale(0.65);
  }
  30% {
    opacity: 0.95;
    transform: scale(1.08);
  }
  100% {
    opacity: 0;
    transform: scale(1.4);
  }
}

@keyframes tt-starr-burst {
  0% {
    transform: scale(1);
    opacity: 1;
  }
  55% {
    transform: scale(1.22) rotate(4deg);
    opacity: 0.9;
  }
  100% {
    transform: scale(1.65) rotate(-6deg);
    opacity: 0;
  }
}

@keyframes tt-starr-burst-flash {
  0% {
    opacity: 0.2;
    transform: scale(0.8);
  }
  50% {
    opacity: 1;
    transform: scale(1.6);
  }
  100% {
    opacity: 0;
    transform: scale(2.1);
  }
}

@media (max-width: 480px) {
  .tt-modal.tt-loot-modal {
    padding: 12px 12px 14px;
  }

  .tt-loot-flow {
    gap: 10px;
  }

  .tt-loot-ribbon {
    padding: 8px 22px;
    font-size: 24px;
  }

  .tt-loot-chest-stage {
    width: 170px;
    height: 150px;
  }

  .tt-loot-chest-icon {
    width: 116px;
    height: 116px;
  }

  .tt-loot-halo {
    width: 132px;
    height: 132px;
  }

  .tt-loot-emblem {
    width: 108px;
    height: 108px;
  }

  .tt-loot-emblem svg {
    width: 76px;
    height: 76px;
  }

  .tt-loot-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    max-height: min(52vh, 520px);
    overflow-y: auto;
    padding: 2px;
  }

  .tt-loot-card {
    height: clamp(168px, 26vh, 208px);
  }

  .tt-loot-card__face {
    gap: 3px;
    padding: 8px 4px;
  }

  .tt-loot-starr__stage {
    width: min(270px, 80vw);
    height: clamp(150px, 27vh, 200px);
  }

  .tt-loot-starr__chest {
    width: clamp(116px, 21vh, 150px);
    height: clamp(116px, 21vh, 150px);
  }

  .tt-loot-starr__tap {
    width: 15px;
    height: 15px;
  }

  .tt-loot-reward-chip {
    padding: 7px 13px 7px 8px;
  }

  .tt-loot-reward-chip__icon {
    width: 28px;
    height: 28px;
  }

  .tt-loot-actions .tt-btn,
  .tt-loot-actions .tt-loot-open-btn {
    width: 100%;
    min-width: 0;
  }

  .tt-loot-actions--stack {
    width: 100%;
  }
}

@media (max-height: 460px) {
  .tt-modal.tt-loot-modal {
    padding: 10px 12px 12px;
  }

  .tt-loot-flow {
    gap: 8px;
    padding: 0;
  }

  /* Победа/поражение: горизонтальная 2-колоночная раскладка (zero-scroll). */
  .tt-loot-flow--victory,
  .tt-loot-flow--lose {
    display: grid;
    grid-template-columns: minmax(156px, 190px) minmax(0, 1fr);
    align-items: center;
    gap: 0 14px;
  }

  /* Поражение: узкая модалка, левая колонка сжимается под ленту/эмблему. */
  .tt-loot-flow--lose {
    max-width: 500px;
    margin: 0 auto;
    grid-template-columns: auto minmax(0, 1fr);
  }

  .tt-loot-flow--victory .tt-loot-result__main,
  .tt-loot-flow--lose .tt-loot-result__main {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-width: 0;
  }

  .tt-loot-flow--victory .tt-loot-result__side,
  .tt-loot-flow--lose .tt-loot-result__side {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    min-width: 0;
  }

  .tt-loot-flow--victory .tt-loot-ribbon,
  .tt-loot-flow--lose .tt-loot-ribbon {
    max-width: 100%;
    padding: 6px 10px;
    font-size: 20px;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }

  .tt-loot-flow--victory .tt-loot-hint,
  .tt-loot-flow--lose .tt-loot-hint {
    font-size: 16px;
    line-height: 1.25;
  }

  .tt-loot-ribbon {
    padding: 7px 26px;
    font-size: 24px;
  }

  .tt-loot-chest-stage {
    width: 150px;
    height: 112px;
    margin: 0;
    /* Лучи/ореол не должны раздувать scrollHeight модалки (zero-scroll). */
    overflow: hidden;
  }

  .tt-loot-chest-icon {
    width: 104px;
    height: 104px;
  }

  .tt-loot-rays {
    inset: 0;
  }

  .tt-loot-halo {
    width: 112px;
    height: 112px;
  }

  .tt-loot-emblem {
    width: 92px;
    height: 92px;
  }

  .tt-loot-emblem svg {
    width: 64px;
    height: 64px;
  }

  .tt-loot-heading {
    font-size: 24px;
  }

  .tt-loot-hint {
    font-size: 18px;
  }

  .tt-loot-summary {
    gap: 4px;
  }

  .tt-loot-rewards {
    gap: 6px;
  }

  .tt-loot-reward-chip {
    gap: 5px;
    padding: 4px 10px 4px 6px;
    border-radius: 10px;
    font-size: 24px;
  }

  .tt-loot-reward-chip__icon {
    width: 22px;
    height: 22px;
  }

  .tt-loot-level-row {
    min-height: 24px;
  }

  .tt-loot-level-text,
  .tt-loot-level-up {
    font-size: 16px;
  }

  .tt-loot-level-up {
    gap: 5px;
    padding: 4px 10px 4px 7px;
  }

  .tt-loot-level-up svg {
    width: 18px;
    height: 18px;
  }

  .tt-loot-cards {
    gap: 8px;
    max-height: min(44vh, 190px);
    overflow-y: auto;
    padding: 2px;
  }

  .tt-loot-card {
    height: 128px;
  }

  .tt-loot-starr__name {
    font-size: 20px;
  }

  .tt-loot-starr__banner-slot {
    min-height: 26px;
  }

  .tt-loot-starr__banner {
    padding: 3px 10px;
    font-size: 15px;
  }

  .tt-loot-starr__stage {
    width: min(220px, 60vw);
    height: clamp(88px, 30vh, 130px);
  }

  .tt-loot-starr__chest {
    width: clamp(84px, 27vh, 116px);
    height: clamp(84px, 27vh, 116px);
  }

  .tt-loot-starr__tap {
    width: 13px;
    height: 13px;
  }

  .tt-loot-card__face {
    gap: 2px;
    padding: 6px 4px;
  }

  .tt-loot-card__question {
    font-size: 42px;
  }

  .tt-loot-card__reward-icon {
    height: 36px;
  }

  .tt-loot-card__reward-icon .tt-icon {
    width: 32px;
    height: 32px;
  }

  .tt-loot-card__reward-icon .tt-tank-svg {
    width: 56px;
  }

  .tt-loot-card__reward-icon--avatar {
    width: 40px;
    height: 40px;
  }

  .tt-loot-card__reward-tags {
    gap: 1px 4px;
  }

  .tt-loot-card__reward-kind,
  .tt-loot-card__reward-rarity {
    font-size: 13px;
    letter-spacing: 0.02em;
  }

  .tt-loot-card__reward-label {
    font-size: 14px;
    line-height: 1.08;
  }

  .tt-loot-card__reward-value {
    font-size: 24px;
  }

  .tt-loot-card__badge {
    top: 3px;
    left: 3px;
    padding: 1px 4px;
    font-size: 9px;
  }

  .tt-loot-card__reward-sub,
  .tt-loot-card__note {
    font-size: 9px;
  }

  .tt-loot-actions {
    gap: 8px;
    margin-top: 0;
  }

  .tt-loot-actions .tt-btn {
    gap: 6px;
    min-height: 46px;
    padding: 8px 14px;
    border-radius: 10px;
    font-size: 18px;
  }

  .tt-loot-flow--victory .tt-loot-actions .tt-btn {
    min-height: 48px;
    padding: 8px 24px;
    font-size: 20px;
  }

  .tt-loot-actions--stack {
    flex-direction: row;
    flex-wrap: nowrap;
    gap: 8px;
    width: min(100%, 460px);
    margin: 0 auto;
  }

  .tt-loot-actions--stack .tt-btn {
    flex: 1 1 0;
    width: auto;
    min-width: 0;
  }

  .tt-loot-actions .tt-loot-open-btn {
    min-width: 220px;
  }

  .tt-loot-flow--victory .tt-loot-actions .tt-loot-open-btn {
    width: 100%;
    max-width: 280px;
    min-width: 0;
  }

  .tt-loot-actions--with-share {
    flex-wrap: nowrap;
  }

  .tt-loot-actions--with-share .tt-btn,
  .tt-loot-flow--victory .tt-loot-actions--with-share .tt-btn,
  .tt-loot-flow--victory .tt-loot-actions--with-share .tt-loot-open-btn {
    flex: 1 1 0;
    width: auto;
    max-width: none;
    min-width: 0;
    padding: 8px 12px;
    font-size: 18px;
    gap: 6px;
  }
}

@media (max-height: 350px) {
  .tt-modal.tt-loot-modal {
    padding: 6px 10px 8px;
  }

  .tt-loot-flow {
    gap: 4px;
  }

  .tt-loot-flow--victory,
  .tt-loot-flow--lose {
    grid-template-columns: minmax(132px, 150px) minmax(0, 1fr);
    column-gap: 8px;
  }

  .tt-loot-flow--lose {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .tt-loot-flow--victory .tt-loot-result__main,
  .tt-loot-flow--lose .tt-loot-result__main {
    gap: 3px;
  }

  .tt-loot-flow--victory .tt-loot-result__side,
  .tt-loot-flow--lose .tt-loot-result__side {
    gap: 5px;
  }

  .tt-loot-flow--victory .tt-loot-ribbon,
  .tt-loot-flow--lose .tt-loot-ribbon {
    padding: 5px 8px;
    font-size: 17px;
    letter-spacing: 0.03em;
  }

  .tt-loot-chest-stage {
    width: 112px;
    height: 86px;
  }

  .tt-loot-chest-icon {
    width: 72px;
    height: 72px;
  }

  .tt-loot-halo {
    width: 84px;
    height: 84px;
  }

  .tt-loot-emblem {
    width: 72px;
    height: 72px;
    border-radius: 10px;
  }

  .tt-loot-emblem svg {
    width: 48px;
    height: 48px;
  }

  .tt-loot-heading {
    font-size: 20px;
  }

  .tt-loot-hint {
    font-size: 15px;
    line-height: 1.2;
  }

  .tt-loot-flow--victory .tt-loot-hint,
  .tt-loot-flow--lose .tt-loot-hint {
    font-size: 14px;
    line-height: 1.2;
  }

  .tt-loot-cards {
    gap: 8px;
  }

  .tt-loot-card {
    height: 108px;
  }

  .tt-loot-starr__stage {
    width: min(180px, 52vw);
    height: 74px;
  }

  .tt-loot-starr__chest {
    width: 68px;
    height: 68px;
  }

  .tt-loot-card__badge {
    top: 3px;
    left: 3px;
    padding: 1px 4px;
    font-size: 9px;
  }

  .tt-loot-card__reward-sub,
  .tt-loot-card__note {
    font-size: 9px;
  }

  .tt-loot-card__face {
    gap: 2px;
    padding: 5px 3px;
  }

  .tt-loot-card__question {
    font-size: 38px;
  }

  .tt-loot-card__reward-icon {
    height: 28px;
  }

  .tt-loot-card__reward-icon .tt-icon {
    width: 26px;
    height: 26px;
  }

  .tt-loot-card__reward-icon .tt-tank-svg {
    width: 46px;
  }

  .tt-loot-card__reward-icon--avatar {
    width: 32px;
    height: 32px;
  }

  .tt-loot-card__reward-kind,
  .tt-loot-card__reward-rarity {
    font-size: 12px;
  }

  .tt-loot-card__reward-label {
    font-size: 13px;
    line-height: 1.06;
  }

  .tt-loot-card__reward-value {
    font-size: 20px;
  }

  .tt-loot-actions .tt-btn {
    min-height: 44px;
    padding: 6px 12px;
    font-size: 17px;
  }

  .tt-loot-flow--victory .tt-loot-actions .tt-btn {
    min-height: 44px;
    padding: 7px 20px;
    font-size: 18px;
  }

  .tt-loot-actions--stack {
    gap: 8px;
    width: 100%;
  }

  .tt-loot-actions .tt-loot-open-btn {
    width: 100%;
    max-width: 280px;
    min-width: 0;
  }

  .tt-loot-actions--with-share {
    flex-wrap: nowrap;
  }

  .tt-loot-actions--with-share .tt-btn,
  .tt-loot-flow--victory .tt-loot-actions--with-share .tt-btn,
  .tt-loot-flow--victory .tt-loot-actions--with-share .tt-loot-open-btn {
    flex: 1 1 0;
    width: auto;
    max-width: none;
    min-width: 0;
    padding: 7px 10px;
    font-size: 16px;
    gap: 5px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-loot-ribbon,
  .tt-loot-rays,
  .tt-loot-halo,
  .tt-loot-chest-icon,
  .tt-loot-level-up,
  .tt-loot-card__question,
  .tt-loot-btn-pop,
  .tt-loot-starr__chest,
  .tt-loot-starr__chest.is-tapping,
  .tt-loot-starr__flash.is-flashing,
  .tt-loot-starr__banner,
  .tt-loot-flow--starr.is-burst .tt-loot-starr__chest,
  .tt-loot-flow--starr.is-burst .tt-loot-starr__flash,
  .tt-loot-card.is-revealed .tt-loot-card__flash {
    animation: none !important;
  }

  .tt-loot-card,
  .tt-loot-card__inner,
  .tt-loot-starr__tap {
    transition: none;
  }

  .tt-loot-card.is-revealed .tt-loot-card__flash {
    display: none;
  }
}
`;

function ensureLootStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = LOOT_CSS;
  document.head.append(style);
}

type LootPhase = 'victory' | 'lose' | 'unavailable' | 'starr' | 'cards' | 'reveal' | 'final';
type CardTone = 'pink' | 'blue';
type NoteTone = 'default' | 'ready' | 'muted';

interface LootCardView {
  tone: CardTone;
  kindLabel: string;
  title: string;
  subtitle?: string;
  value: string;
  iconName?: IconName;
  tankId?: string;
  skinId?: SkinId;
  avatarId?: string;
  rarityLabel?: string;
  rarityColor?: string;
  badge?: string;
  note?: string;
  status?: string;
  noteTone?: NoteTone;
}

interface BuiltCards {
  row: HTMLElement;
  cards: HTMLButtonElement[];
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function modalVariantClass(mode: LootFlowMode): string {
  if (mode === 'battle-win') {
    return 'tt-loot-modal--win';
  }
  if (mode === 'battle-lose') {
    return 'tt-loot-modal--lose';
  }
  return 'tt-loot-modal--chest';
}

function describeLootCard(card: LootCard, index: number, progress: GameProgress): LootCardView {
  const tone: CardTone = CARD_TONES[index % CARD_TONES.length] ?? 'pink';
  const value =
    'amount' in card ? `x${formatNumber(card.amount)}` : tr('НОВЫЙ', 'NEW');
  switch (card.kind) {
    case 'coins':
      return {
        tone,
        kindLabel: '',
        title: tr('МОНЕТЫ', 'Coins'),
        value,
        iconName: 'coin',
        badge: card.convertedFromOverflow ? tr('5★ → МОНЕТЫ', '5★ → COINS') : undefined,
      };
    case 'tank_cards': {
      const name = getTankConfig(card.tankId)?.name ?? card.tankId;
      const rarity = card.rarity ?? getTankUnitRarity(card.tankId);
      const rarityLabel = getCardRarityLabel(rarity);
      if (card.convertedFromOverflow) {
        const overflowCoins = card.amount * OVERFLOW_COINS_PER_CARD[rarity];
        return {
          tone,
          kindLabel: tr('КАРТОЧКИ ТАНКА', 'Tank cards'),
          title: name,
          value,
          tankId: card.tankId,
          rarityLabel,
          badge: tr('КОНВЕРТАЦИЯ', 'CONVERSION'),
          note: tr(
            `5★ → +${formatNumber(overflowCoins)} монет`,
            `5★ → +${formatNumber(overflowCoins)} coins`,
          ),
        };
      }
      const tank = Object.hasOwn(progress.tanks, card.tankId)
        ? progress.tanks[card.tankId]
        : undefined;
      let note: string | undefined;
      let status: string | undefined;
      let noteTone: NoteTone = 'default';
      if (!tank || !tank.unlocked) {
        const info = getTankCardUnlockInfo(card.tankId, progress);
        if (info.isLocked && info.required > 0) {
          const shownCards = Math.min(info.cards, info.required);
          note = tr(
            `ОТКРЫТИЕ: ${shownCards}/${info.required}`,
            `UNLOCK: ${shownCards}/${info.required}`,
          );
          if (info.canUnlock) {
            status = tr('ГОТОВО К ОТКРЫТИЮ!', 'READY TO UNLOCK!');
          }
        }
      } else {
        const info = getStarUpgradeInfo(card.tankId, progress);
        if (info.isMax) {
          note = tr('МАКСИМУМ', 'MAX');
          noteTone = 'muted';
        } else if (info.cardsRequired !== null) {
          const shownCards = Math.min(info.cards, info.cardsRequired);
          note = tr(
            `К ★${info.stars + 1}: ${shownCards}/${info.cardsRequired}`,
            `To ★${info.stars + 1}: ${shownCards}/${info.cardsRequired}`,
          );
          if (info.canUpgrade) {
            status = tr('МОЖНО ПОВЫСИТЬ ★', 'UPGRADE AVAILABLE ★');
          }
        }
      }
      return {
        tone,
        kindLabel: tr('КАРТОЧКИ ТАНКА', 'Tank cards'),
        title: name,
        value,
        tankId: card.tankId,
        rarityLabel,
        note,
        status,
        noteTone,
      };
    }
    case 'weapon_cards': {
      const name = getMetaWeapon(card.weaponId)?.name ?? card.weaponId;
      return {
        tone,
        kindLabel: tr('КАРТОЧКИ ОРУЖИЯ', 'Weapon cards'),
        title: name,
        value,
        iconName: 'weapon',
      };
    }
    case 'parts':
      return {
        tone,
        kindLabel: '',
        title: tr('ШЕСТЕРЁНКИ', 'Gears'),
        value,
        iconName: 'parts',
      };
    case 'avatar': {
      const def = getAvatarDef(card.avatarId);
      const name = def?.name ?? (card.avatarId || tr('Аватар', 'Avatar'));
      return {
        tone,
        kindLabel: tr('АВАТАР', 'Avatar'),
        title: name,
        value,
        avatarId: card.avatarId,
        rarityLabel: def ? getAvatarRarityLabel(def.rarity) : undefined,
        rarityColor: def ? AVATAR_RARITY_COLORS[def.rarity] : undefined,
      };
    }
    case 'skin': {
      const tankName = getTankConfig(card.tankId)?.name ?? card.tankId;
      const skinDef = getSkinDef(card.skinId);
      const skinName = skinDef?.name ?? card.skinId;
      const rarity = card.rarity ?? skinDef?.rarity ?? SKIN_RARITY[card.skinId] ?? 'common';
      const duplicate = card.duplicate === true;
      const duplicateCoins = SKIN_DUPLICATE_COINS[rarity] ?? 0;
      return {
        tone,
        kindLabel: tr('СКИН', 'Skin'),
        title: skinName,
        subtitle: tankName,
        value: duplicate
          ? tr(`+${formatNumber(duplicateCoins)} монет`, `+${formatNumber(duplicateCoins)} coins`)
          : tr('НОВЫЙ', 'NEW'),
        tankId: card.tankId,
        skinId: card.skinId,
        rarityLabel: getAvatarRarityLabel(rarity),
        badge: duplicate ? tr('ДУБЛИКАТ', 'DUPLICATE') : undefined,
      };
    }
    case 'unlock_unit': {
      const tankName = getTankConfig(card.tankId)?.name ?? card.tankId;
      const rarity = card.rarity ?? getTankUnitRarity(card.tankId);
      return {
        tone,
        kindLabel: tr('НОВЫЙ ТАНК', 'New tank'),
        title: tankName,
        value: tr('НОВАЯ ТЕХНИКА!', 'NEW VEHICLE!'),
        tankId: card.tankId,
        rarityLabel: getAvatarRarityLabel(rarity),
      };
    }
  }
}

function createRewardChip(iconName: IconName, text: string, ariaLabel: string): HTMLElement {
  const iconWrap = el('span', {
    className: 'tt-loot-reward-chip__icon',
    attrs: { 'aria-hidden': 'true' },
  });
  iconWrap.append(icon(iconName, 30));
  return el(
    'span',
    { className: 'tt-loot-reward-chip', attrs: { 'aria-label': ariaLabel, title: ariaLabel } },
    iconWrap,
    el('span', { text }),
  );
}

function createSummaryBlock(summary: BattleRewardSummary | undefined): HTMLElement | null {
  if (!summary) {
    return null;
  }
  const coins = formatNumber(summary.coins);
  const xp = formatNumber(summary.xp);
  const chips: HTMLElement[] = [
    createRewardChip('coin', `+${coins}`, tr(`Монеты: +${coins}`, `Coins: +${coins}`)),
    createRewardChip('star', `+${xp} XP`, tr(`Опыт: +${xp}`, `XP: +${xp}`)),
  ];
  if (summary.parts > 0) {
    const parts = formatNumber(summary.parts);
    chips.push(
      createRewardChip('parts', `+${parts}`, tr(`Шестерёнки: +${parts}`, `Gears: +${parts}`)),
    );
  }
  if (summary.gems > 0) {
    const gems = formatNumber(summary.gems);
    chips.push(
      createRewardChip('gem', `+${gems}`, tr(`Кристаллы: +${gems}`, `Gems: +${gems}`)),
    );
  }
  const rewardsRow = el('div', { className: 'tt-loot-rewards' }, ...chips);

  const levelRow = el('div', { className: 'tt-loot-level-row' });
  if (summary.xpLeveledUp) {
    const badge = el('span', { className: 'tt-loot-level-up' });
    badge.append(
      icon('star', 22),
      el('span', {
        text: tr(
          `НОВЫЙ УРОВЕНЬ ${summary.newPlayerLevel}`,
          `New level ${summary.newPlayerLevel}`,
        ),
      }),
    );
    levelRow.append(badge);
  } else {
    levelRow.append(
      el('span', {
        className: 'tt-loot-level-text',
        text: tr(`УРОВЕНЬ ${summary.newPlayerLevel}`, `Level ${summary.newPlayerLevel}`),
      }),
    );
  }

  return el('div', { className: 'tt-loot-summary' }, rewardsRow, levelRow);
}

function buildCards(loot: readonly LootCard[], progress: GameProgress): BuiltCards {
  const row = el('div', { className: 'tt-loot-cards' });
  const cards: HTMLButtonElement[] = [];

  loot.forEach((card, index) => {
    const view = describeLootCard(card, index, progress);
    const indexLabel = index + 1;
    const rewardText = [
      view.kindLabel,
      view.title,
      view.subtitle,
      view.rarityLabel,
      view.value,
      view.note,
      view.status,
    ]
      .filter((part): part is string => Boolean(part))
      .join(' ');
    const accessibleLabel = tr(
      `Карта ${indexLabel}: ${rewardText}`,
      `Card ${indexLabel}: ${rewardText}`,
    );

    const cardEl = el('button', {
      className: `tt-loot-card tt-loot-card--${view.tone}`,
      attrs: {
        type: 'button',
        'aria-label': accessibleLabel,
        title: rewardText,
        'data-card-index': String(index),
      },
    });
    cardEl.disabled = true;

    const inner = el('span', { className: 'tt-loot-card__inner' });
    const back = el(
      'span',
      {
        className: 'tt-loot-card__face tt-loot-card__face--back',
        attrs: { 'aria-hidden': 'true' },
      },
      el('span', { className: 'tt-loot-card__question', text: '?' }),
    );
    const front = el('span', {
      className: 'tt-loot-card__face tt-loot-card__face--front',
      attrs: { 'aria-hidden': 'true' },
    });
    front.append(el('span', { className: 'tt-loot-card__flash' }));
    if (view.badge) {
      front.append(el('span', { className: 'tt-loot-card__badge', text: view.badge }));
    }

    const iconWrap = el('span', {
      className: view.avatarId
        ? 'tt-loot-card__reward-icon tt-loot-card__reward-icon--avatar'
        : 'tt-loot-card__reward-icon',
    });
    if (view.avatarId) {
      iconWrap.innerHTML = avatarSvg(view.avatarId, LOOT_AVATAR_SIZE);
    } else if (view.tankId) {
      iconWrap.append(tankSvg(view.tankId, { width: CARD_TANK_WIDTH, skin: view.skinId }));
    } else {
      iconWrap.append(icon(view.iconName ?? 'gift', 56));
    }
    front.append(iconWrap);
    if (view.kindLabel || view.rarityLabel) {
      const tags = el('span', { className: 'tt-loot-card__reward-tags' });
      if (view.kindLabel) {
        tags.append(el('span', { className: 'tt-loot-card__reward-kind', text: view.kindLabel }));
      }
      if (view.rarityLabel) {
        const rarityEl = el('span', {
          className: 'tt-loot-card__reward-rarity',
          text: view.rarityLabel,
        });
        if (view.rarityColor) {
          rarityEl.style.color = '#ffffff';
        }
        tags.append(rarityEl);
      }
      front.append(tags);
    }
    front.append(el('span', { className: 'tt-loot-card__reward-label', text: view.title }));
    if (view.subtitle) {
      front.append(el('span', { className: 'tt-loot-card__reward-sub', text: view.subtitle }));
    }
    front.append(el('span', { className: 'tt-loot-card__reward-value', text: view.value }));
    if (view.note) {
      const noteClass =
        view.noteTone === 'muted'
          ? 'tt-loot-card__note tt-loot-card__note--muted'
          : 'tt-loot-card__note';
      front.append(el('span', { className: noteClass, text: view.note }));
    }
    if (view.status) {
      front.append(
        el('span', {
          className: 'tt-loot-card__note tt-loot-card__note--ready',
          text: view.status,
        }),
      );
    }

    inner.append(back, front);
    cardEl.append(inner);
    row.append(cardEl);
    cards.push(cardEl);
  });

  return { row, cards };
}

/**
 * Открывает Loot Flow в #meta-modals (через createModal).
 * Возвращает handle с destroy(); onAction вызывается ровно один раз.
 */
export function openLootFlow(options: LootFlowOptions): ScreenHandle {
  ensureLootStyles();

  let destroyed = false;
  let finished = false;
  let phase: LootPhase =
    options.mode === 'battle-lose'
      ? 'lose'
      : options.mode === 'chest'
        ? options.chestResult
          ? 'starr'
          : 'unavailable'
        : 'victory';

  const timers = new Set<number>();
  let buttons: Button3DHandle[] = [];
  let activeCardEls: HTMLButtonElement[] = [];

  const flowRoot = el('div', { className: 'tt-loot-flow' });
  const modal: ModalHandle = createModal({
    content: flowRoot,
    dismissible: false,
    className: `tt-loot-modal ${modalVariantClass(options.mode)}`,
  });
  modal.element.classList.add('tt-loot-backdrop');
  const dialogEl = modal.element.querySelector<HTMLElement>('.tt-modal');

  function setDialogLabel(label: string): void {
    if (dialogEl) {
      dialogEl.setAttribute('aria-label', label);
    }
  }

  function focusDialog(): void {
    if (dialogEl && !destroyed) {
      dialogEl.focus({ preventScroll: true });
    }
  }

  function applyTierVars(tier: ChestTier): void {
    const config = CHEST_TIER_CONFIGS[tier] ?? CHEST_TIER_CONFIGS.basic;
    const targets: HTMLElement[] = [];
    if (dialogEl) targets.push(dialogEl);
    targets.push(flowRoot);
    for (const target of targets) {
      target.style.setProperty('--tt-tier-color', config.color);
      target.style.setProperty('--tt-tier-glow', config.glowColor);
      target.style.setProperty('--tt-tier-soft', hexToRgba(config.color, 0.2));
      target.style.setProperty('--tt-tier-glow-soft', hexToRgba(config.glowColor, 0.35));
      target.dataset.tier = tier;
    }
  }

  function schedule(callback: () => void, delayMs: number): void {
    if (destroyed || finished) {
      return;
    }
    const timerId = window.setTimeout(() => {
      timers.delete(timerId);
      if (!destroyed && !finished) {
        callback();
      }
    }, delayMs);
    timers.add(timerId);
  }

  function clearTimers(): void {
    for (const timerId of timers) {
      window.clearTimeout(timerId);
    }
    timers.clear();
  }

  function resetContent(): void {
    for (const button of buttons) {
      button.destroy();
    }
    buttons = [];
    for (const card of activeCardEls) {
      card.remove();
    }
    activeCardEls = [];
    clear(flowRoot);
  }

  function addButton(opts: Button3DOptions): Button3DHandle {
    const handle = createButton3D(opts);
    buttons.push(handle);
    return handle;
  }

  function finish(action: LootAction): void {
    if (finished || destroyed) {
      return;
    }
    finished = true;
    clearTimers();
    resetContent();
    modal.close();
    try {
      options.onAction(action);
    } catch (error) {
      console.error('[LootFlow] onAction failed', error);
    }
  }

  function handleRevealedClose(): void {
    if (destroyed || finished || phase !== 'reveal') {
      return;
    }
    if (options.mode === 'battle-win') {
      renderFinalStep();
      return;
    }
    finish('close');
  }

  function handleVictoryOpenClick(): void {
    if (destroyed || finished || phase !== 'victory') {
      return;
    }
    if (options.chestResult) {
      renderStarrStep(options.chestResult);
      return;
    }
    renderFinalStep();
  }

  // --- Шаги Loot Flow --------------------------------------------------------

  function renderVictoryStep(): void {
    phase = 'victory';
    resetContent();
    flowRoot.className = 'tt-loot-flow tt-loot-flow--victory';
    setDialogLabel(tr('Победа', 'Victory'));

    const ribbon = el(
      'div',
      { className: 'tt-loot-ribbon' },
      el('span', { text: tr('ПОБЕДА', 'Victory') }),
    );
    const previewTier = options.chestResult?.baseTier ?? 'basic';
    const chestIconWrap = el('div', { className: 'tt-loot-chest-icon' });
    chestIconWrap.append(icon(getChestTierIcon(previewTier), CHEST_ICON_SIZE));
    const chestStage = el(
      'div',
      { className: 'tt-loot-chest-stage', attrs: { 'aria-hidden': 'true' } },
      el('div', { className: 'tt-loot-rays' }),
      el('div', { className: 'tt-loot-halo' }),
      chestIconWrap,
    );
    const summaryBlock = createSummaryBlock(options.summary);
    const openButton = addButton({
      label: tr('ОТКРЫТЬ', 'Open'),
      scheme: 'green',
      size: 'lg',
      icon: 'chest',
      className: 'tt-loot-open-btn',
      onClick: () => handleVictoryOpenClick(),
    });
    const actionChildren: HTMLElement[] = [openButton.element];
    let actionsClass = 'tt-loot-actions';
    if (options.bossVictory === true) {
      const shareButton = addButton({
        label: tr('ПОДЕЛИТЬСЯ', 'Share'),
        scheme: 'blue',
        size: 'md',
        icon: 'trophy',
        className: 'tt-loot-share-btn',
        onClick: () => {
          if (destroyed || finished) {
            return;
          }
          void shareGame(getGameShareLink());
        },
      });
      actionChildren.push(shareButton.element);
      actionsClass += ' tt-loot-actions--with-share';
    }

    const main = el('div', { className: 'tt-loot-result__main' }, ribbon, chestStage);
    const side = el('div', { className: 'tt-loot-result__side' });
    if (summaryBlock) {
      side.append(summaryBlock);
    } else {
      side.append(
        el('p', {
          className: 'tt-loot-hint',
          text: tr('Награды за бой начислены.', 'Battle rewards have been granted.'),
        }),
      );
    }
    side.append(el('div', { className: actionsClass }, ...actionChildren));
    flowRoot.append(main, side);
    focusDialog();
  }

  function renderStarrStep(result: ChestOpenResult): void {
    phase = 'starr';
    resetContent();
    flowRoot.className = 'tt-loot-flow tt-loot-flow--starr';

    let tapIndex = 0;
    let currentTier = result.baseTier;
    applyTierVars(currentTier);

    const nameEl = el('h3', {
      className: 'tt-loot-starr__name',
      text: CHEST_TIER_CONFIGS[currentTier].name,
    });
    setDialogLabel(CHEST_TIER_CONFIGS[currentTier].name);

    const bannerEl = el('div', {
      className: 'tt-loot-starr__banner',
      attrs: { role: 'status', 'aria-live': 'polite' },
    });
    bannerEl.hidden = true;
    const bannerSlot = el('div', { className: 'tt-loot-starr__banner-slot' }, bannerEl);

    const rays = el('div', {
      className: 'tt-loot-rays',
      attrs: { 'aria-hidden': 'true' },
    });
    const halo = el('div', {
      className: 'tt-loot-halo',
      attrs: { 'aria-hidden': 'true' },
    });
    const flashEl = el('span', {
      className: 'tt-loot-starr__flash',
      attrs: { 'aria-hidden': 'true' },
    });
    const chestButtonEl = el('button', {
      className: 'tt-loot-starr__chest',
      attrs: { type: 'button' },
    });
    const stage = el('div', { className: 'tt-loot-starr__stage' }, rays, halo, flashEl, chestButtonEl);

    const hintEl = el('p', {
      className: 'tt-loot-hint',
      text: tr('Нажми на сундук 3 раза!', 'Tap the chest 3 times!'),
    });
    const tapEls: HTMLElement[] = [];
    const tapsEl = el('div', {
      className: 'tt-loot-starr__taps',
      attrs: { 'aria-hidden': 'true' },
    });
    for (let index = 0; index < STARR_TAP_COUNT; index += 1) {
      const tapEl = el('span', { className: 'tt-loot-starr__tap' });
      tapEls.push(tapEl);
      tapsEl.append(tapEl);
    }

    function renderChestIcon(tier: ChestTier): void {
      clear(chestButtonEl);
      chestButtonEl.append(icon(getChestTierIcon(tier), 160));
    }

    function updateTapUi(): void {
      tapEls.forEach((element, index) => {
        element.classList.toggle('is-done', index < tapIndex);
      });
      const done = tapIndex >= STARR_TAP_COUNT;
      chestButtonEl.disabled = done;
      const tapNumber = Math.min(STARR_TAP_COUNT, tapIndex + 1);
      chestButtonEl.setAttribute(
        'aria-label',
        done
          ? tr('Сундук открывается', 'Chest is opening')
          : tr(
              `Нажми на сундук (тап ${tapNumber} из ${STARR_TAP_COUNT})`,
              `Tap the chest (tap ${tapNumber} of ${STARR_TAP_COUNT})`,
            ),
      );
    }

    function updateTierVisual(tier: ChestTier): void {
      applyTierVars(tier);
      const config = CHEST_TIER_CONFIGS[tier];
      nameEl.textContent = config.name;
      setDialogLabel(config.name);
      renderChestIcon(tier);
    }

    function restartClass(element: HTMLElement, className: string): void {
      element.classList.remove(className);
      void element.offsetWidth;
      element.classList.add(className);
    }

    function showBanner(text: string): void {
      bannerEl.textContent = text;
      bannerEl.hidden = false;
      bannerEl.style.animation = 'none';
      void bannerEl.offsetWidth;
      bannerEl.style.animation = '';
    }

    function handleTap(): void {
      if (destroyed || finished || phase !== 'starr' || tapIndex >= STARR_TAP_COUNT) {
        return;
      }
      restartClass(chestButtonEl, 'is-tapping');
      restartClass(flashEl, 'is-flashing');

      const step = result.starrSteps[tapIndex] ?? null;
      if (step && CHEST_TIER_RANK[step] > CHEST_TIER_RANK[currentTier]) {
        currentTier = step;
        updateTierVisual(currentTier);
        const nameUpper = CHEST_TIER_CONFIGS[currentTier].name.toUpperCase();
        const isPity =
          tapIndex === STARR_TAP_COUNT - 1 && result.pityTriggered && step === result.tier;
        showBanner(
          isPity
            ? tr(`ГАРАНТ! ${nameUpper}`, `PITY! ${nameUpper}`)
            : tr(`АПГРЕЙД! ${nameUpper}`, `UPGRADE! ${nameUpper}`),
        );
      }

      tapIndex += 1;
      updateTapUi();

      if (tapIndex >= STARR_TAP_COUNT) {
        const reduced = prefersReducedMotion();
        schedule(
          () => {
            if (destroyed || finished || phase !== 'starr') {
              return;
            }
            flowRoot.classList.add('is-burst');
            chestButtonEl.classList.add('is-burst');
            schedule(
              () => {
                if (destroyed || finished || phase !== 'starr') {
                  return;
                }
                renderRevealStep(result.loot, result);
              },
              reduced ? 0 : STARR_REVEAL_DELAY_MS,
            );
          },
          reduced ? 0 : STARR_BURST_DELAY_MS,
        );
      }
    }

    renderChestIcon(currentTier);
    updateTapUi();
    chestButtonEl.addEventListener('click', handleTap);

    flowRoot.append(nameEl, bannerSlot, stage, hintEl, tapsEl);
    focusDialog();
  }

  function renderRevealStep(loot: readonly LootCard[], result: ChestOpenResult): void {
    phase = 'reveal';
    resetContent();
    flowRoot.className = 'tt-loot-flow tt-loot-flow--reveal';
    applyTierVars(result.tier);
    setDialogLabel(
      options.mode === 'battle-win'
        ? tr('Награды за победу', 'Victory rewards')
        : CHEST_TIER_CONFIGS[result.tier].name,
    );

    const headerChildren: HTMLElement[] = [
      el('h3', { className: 'tt-loot-heading', text: tr('НАГРАДЫ', 'Rewards') }),
    ];
    if (result.tier !== result.baseTier || result.pityTriggered) {
      const lines: HTMLElement[] = [];
      if (result.tier !== result.baseTier) {
        const from = getTierShortName(result.baseTier);
        const to = getTierShortName(result.tier);
        lines.push(
          el('p', {
            className: 'tt-loot-reveal__starr-line',
            text: tr(`Starr-Drop: ${from} → ${to}`, `Starr-Drop: ${from} → ${to}`),
          }),
        );
      }
      if (result.pityTriggered) {
        lines.push(
          el('p', {
            className: 'tt-loot-reveal__starr-line',
            text: tr('Сработал гарант!', 'Pity triggered!'),
          }),
        );
      }
      headerChildren.push(el('div', { className: 'tt-loot-reveal__starr' }, ...lines));
    }

    const progress = options.ctx.store.getState().progress;
    const built = buildCards(loot, progress);
    const closeButton = addButton({
      label: tr('ЗАКРЫТЬ', 'Close'),
      scheme: 'gold',
      size: 'md',
      icon: 'check',
      disabled: true,
      className: 'tt-loot-close-btn',
      onClick: () => handleRevealedClose(),
    });
    const actionChildren: HTMLElement[] = [closeButton.element];
    let actionsClass = 'tt-loot-actions';
    if (hasShareableLoot(loot)) {
      const shareButton = addButton({
        label: tr('ПОДЕЛИТЬСЯ', 'Share'),
        scheme: 'blue',
        size: 'md',
        icon: 'trophy',
        className: 'tt-loot-share-btn',
        onClick: () => {
          if (destroyed || finished) {
            return;
          }
          void shareGame(getGameShareLink());
        },
      });
      actionChildren.push(shareButton.element);
      actionsClass += ' tt-loot-actions--with-share';
    }

    flowRoot.append(
      ...headerChildren,
      built.row,
      el('div', { className: actionsClass }, ...actionChildren),
    );
    focusDialog();

    const reduced = prefersReducedMotion();
    const revealCards = (): void => {
      for (const card of built.cards) {
        card.classList.add('is-revealed');
      }
    };
    const enableClose = (): void => {
      if (destroyed || finished) {
        return;
      }
      closeButton.setDisabled(false);
      closeButton.element.classList.add('tt-loot-btn-pop');
    };

    if (reduced || built.cards.length === 0) {
      revealCards();
      enableClose();
      return;
    }

    built.cards.forEach((card, index) => {
      schedule(() => {
        card.classList.add('is-revealed');
      }, index * CARD_REVEAL_STAGGER_MS);
    });
    const settleMs =
      (built.cards.length - 1) * CARD_REVEAL_STAGGER_MS + CARD_REVEAL_SETTLE_MS;
    schedule(enableClose, settleMs);
  }

  function renderFinalStep(): void {
    phase = 'final';
    resetContent();
    flowRoot.className = 'tt-loot-flow tt-loot-flow--final';
    setDialogLabel(tr('Победа', 'Victory'));

    const nextButton = addButton({
      label: tr('ДАЛЬШЕ', 'Next'),
      scheme: 'green',
      size: 'lg',
      icon: 'arrow-right',
      onClick: () => finish('next'),
    });
    const menuButton = addButton({
      label: tr('В МЕНЮ', 'Back to menu'),
      scheme: 'neutral',
      size: 'lg',
      icon: 'menu',
      onClick: () => finish('menu'),
    });

    flowRoot.append(
      el('h3', { className: 'tt-loot-heading', text: tr('ЧТО ДАЛЬШЕ?', "What's next?") }),
      el('p', {
        className: 'tt-loot-hint',
        text: tr(
          'Награды уже добавлены в твой прогресс.',
          'Rewards have already been added to your progress.',
        ),
      }),
      el(
        'div',
        { className: 'tt-loot-actions tt-loot-actions--stack' },
        nextButton.element,
        menuButton.element,
      ),
    );
    focusDialog();
  }

  function renderLoseStep(): void {
    phase = 'lose';
    resetContent();
    flowRoot.className = 'tt-loot-flow tt-loot-flow--lose';
    setDialogLabel(tr('Поражение', 'Defeat'));

    const ribbon = el(
      'div',
      { className: 'tt-loot-ribbon tt-loot-ribbon--lose' },
      el('span', { text: tr('ПОРАЖЕНИЕ', 'Defeat') }),
    );
    const emblem = el('div', {
      className: 'tt-loot-emblem',
      attrs: { 'aria-hidden': 'true' },
    });
    emblem.append(icon('skull', SKULL_ICON_SIZE));
    const summaryBlock = createSummaryBlock(options.summary);
    const retryButton = addButton({
      label: tr('ЕЩЁ РАЗ', 'Retry'),
      scheme: 'green',
      size: 'lg',
      icon: 'refresh',
      onClick: () => finish('retry'),
    });
    const menuButton = addButton({
      label: tr('В МЕНЮ', 'Back to menu'),
      scheme: 'neutral',
      size: 'lg',
      icon: 'menu',
      onClick: () => finish('menu'),
    });

    const main = el('div', { className: 'tt-loot-result__main' }, ribbon, emblem);
    const side = el('div', { className: 'tt-loot-result__side' });
    side.append(
      el('p', {
        className: 'tt-loot-hint',
        text: tr(
          'Не унывай — впереди новая попытка!',
          "Don't give up — another attempt lies ahead!",
        ),
      }),
    );
    if (summaryBlock) {
      side.append(summaryBlock);
    }
    side.append(
      el(
        'div',
        { className: 'tt-loot-actions tt-loot-actions--stack' },
        retryButton.element,
        menuButton.element,
      ),
    );
    flowRoot.append(main, side);
    focusDialog();
  }

  function renderUnavailableState(message: string, action: LootAction, title: string): void {
    phase = 'unavailable';
    resetContent();
    flowRoot.className = 'tt-loot-flow tt-loot-flow--unavailable';
    setDialogLabel(title);

    const buttonLabel =
      action === 'close'
        ? tr('ЗАКРЫТЬ', 'Close')
        : action === 'menu'
          ? tr('В МЕНЮ', 'Back to menu')
          : tr('ДАЛЬШЕ', 'Next');
    const button = addButton({
      label: buttonLabel,
      scheme: 'neutral',
      size: 'md',
      icon: action === 'menu' ? 'menu' : 'close',
      onClick: () => finish(action),
    });

    flowRoot.append(
      el('h3', { className: 'tt-loot-heading', text: title }),
      el('p', { className: 'tt-loot-hint tt-loot-hint--error', text: message }),
      el('div', { className: 'tt-loot-actions' }, button.element),
    );
    focusDialog();
    schedule(() => finish(action), UNAVAILABLE_AUTO_CLOSE_MS);
  }

  if (options.mode === 'battle-lose') {
    renderLoseStep();
  } else if (options.mode === 'chest') {
    if (options.chestResult) {
      renderStarrStep(options.chestResult);
    } else {
      renderUnavailableState(
        tr('Сундук сейчас недоступен.', 'This chest is unavailable right now.'),
        'close',
        tr('СУНДУК', 'CHEST'),
      );
    }
  } else {
    renderVictoryStep();
  }

  function destroy(): void {
    if (destroyed) {
      return;
    }
    destroyed = true;
    finished = true;
    clearTimers();
    resetContent();
    modal.destroy();
  }

  return { destroy };
}
