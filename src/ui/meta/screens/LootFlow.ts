// Loot Flow (S7): 3-шаговая анимация победы/поражения и открытия сундуков.
// Чистый DOM/CSS поверх #meta-modals: фиолетово-золотая карточка победы,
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
import type { AvatarRarity } from '../../../meta/config/avatars.ts';
import type {
  BattleRewardSummary,
  ChestKind,
  ChestOpenResult,
  LootCard,
} from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';

export type { LootAction, LootFlowMode, LootFlowOptions } from '../../../meta/app/contracts';

const STYLE_ID = 'tt-s7-loot';

// Тайминги анимации раскрытия карт (должны совпадать с CSS-переходом 3D-переворота).
const CARD_REVEAL_STAGGER_MS = 260;
const CARD_REVEAL_SETTLE_MS = 640;
const UNAVAILABLE_AUTO_CLOSE_MS = 1600;

const MAX_LOOT_CARDS = 3;
const CHEST_ICON_SIZE = 104;
const SKULL_ICON_SIZE = 60;
const LOOT_AVATAR_SIZE = 96;

function getAvatarRarityLabel(rarity: AvatarRarity): string {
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

// Цвета карт по порядку: розовая, синяя, розовая (намёк на редкость).
const CARD_TONES: readonly ('pink' | 'blue')[] = ['pink', 'blue', 'pink'];

const LOOT_CSS = `
.tt-modal-backdrop.tt-loot-backdrop {
  background:
    radial-gradient(circle at 50% 38%, rgba(192, 132, 252, 0.34), transparent 58%),
    radial-gradient(circle at 50% 38%, rgba(232, 121, 249, 0.18), transparent 36%),
    repeating-linear-gradient(
      135deg,
      rgba(196, 181, 253, 0.1) 0 10px,
      rgba(196, 181, 253, 0) 10px 26px
    ),
    rgba(10, 4, 28, 0.86);
}

.tt-modal.tt-loot-modal {
  width: min(600px, 100%);
  padding: 12px 14px 14px;
  border-color: rgba(196, 181, 253, 0.45);
}

.tt-modal.tt-loot-modal--win {
  background:
    radial-gradient(90% 70% at 50% 0%, rgba(253, 224, 71, 0.2), transparent 62%),
    linear-gradient(
      180deg,
      rgba(99, 56, 190, 0.82) 0%,
      rgba(45, 21, 104, 0.97) 46%,
      rgba(22, 10, 56, 0.99) 100%
    );
  border-color: rgba(253, 224, 71, 0.62);
  box-shadow:
    0 24px 60px rgba(4, 2, 18, 0.7),
    0 0 0 1px rgba(253, 224, 71, 0.2),
    0 0 34px rgba(253, 224, 71, 0.22),
    inset 0 2px 0 rgba(255, 255, 255, 0.2);
}

.tt-modal.tt-loot-modal--lose {
  background:
    radial-gradient(90% 70% at 50% 0%, rgba(248, 113, 113, 0.18), transparent 62%),
    linear-gradient(
      180deg,
      rgba(88, 45, 150, 0.82) 0%,
      rgba(37, 17, 86, 0.97) 46%,
      rgba(18, 8, 46, 0.99) 100%
    );
  border-color: rgba(248, 113, 113, 0.5);
}

.tt-modal.tt-loot-modal--chest {
  border-color: rgba(196, 181, 253, 0.55);
  box-shadow:
    0 24px 60px rgba(4, 2, 18, 0.7),
    0 0 0 1px rgba(20, 8, 50, 0.6),
    0 0 28px rgba(168, 85, 247, 0.24),
    inset 0 2px 0 rgba(255, 255, 255, 0.16);
}

.tt-loot-flow {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 2px 0;
  text-align: center;
}

.tt-loot-ribbon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  padding: 7px 34px;
  color: #ffffff;
  background: linear-gradient(180deg, #fef08a 0%, #fbbf24 56%, #d97706 100%);
  font-size: clamp(20px, 4vw, 30px);
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  clip-path: polygon(0 0, 100% 0, calc(100% - 14px) 50%, 100% 100%, 0 100%, 14px 50%);
  filter: drop-shadow(0 3px 0 #92400e) drop-shadow(0 6px 12px rgba(0, 0, 0, 0.4));
  animation: tt-loot-ribbon-in 0.4s cubic-bezier(0.2, 1.4, 0.4, 1) both;
}

.tt-loot-ribbon--lose {
  color: #ffffff;
  background: linear-gradient(180deg, #fca5a5 0%, #ef4444 55%, #991b1b 100%);
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  filter: drop-shadow(0 3px 0 #7f1d1d) drop-shadow(0 6px 12px rgba(0, 0, 0, 0.4));
}

.tt-loot-chest-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 150px;
  height: 130px;
  margin: 2px 0;
}

.tt-loot-rays {
  position: absolute;
  inset: -14px;
  border-radius: 12px;
  background: repeating-conic-gradient(
    from 0deg,
    rgba(253, 224, 71, 0.5) 0 9deg,
    rgba(253, 224, 71, 0) 9deg 24deg
  );
  -webkit-mask-image: radial-gradient(circle, #000 0 24%, transparent 68%);
  mask-image: radial-gradient(circle, #000 0 24%, transparent 68%);
  animation: tt-loot-rays-spin 10s linear infinite;
  pointer-events: none;
}

.tt-loot-halo {
  position: absolute;
  width: 118px;
  height: 118px;
  border-radius: 12px;
  background: radial-gradient(
    circle,
    rgba(253, 224, 71, 0.55),
    rgba(217, 70, 239, 0.24) 48%,
    transparent 70%
  );
  animation: tt-loot-halo-pulse 1.5s ease-in-out infinite;
  pointer-events: none;
}

.tt-loot-chest-icon {
  position: relative;
  z-index: 1;
  display: inline-flex;
  width: 104px;
  height: 104px;
  filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.45));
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
  width: 92px;
  height: 92px;
  border: 2px solid rgba(248, 113, 113, 0.5);
  border-radius: 12px;
  background: radial-gradient(
    circle at 50% 35%,
    rgba(248, 113, 113, 0.38),
    rgba(46, 16, 101, 0.86) 68%
  );
  color: #ffffff;
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.16),
    0 8px 18px rgba(8, 3, 28, 0.42);
}

.tt-loot-emblem svg {
  display: block;
  width: 54px;
  height: 54px;
}

.tt-loot-heading {
  margin: 0;
  color: #ffffff;
  font-size: clamp(16px, 2.6vw, 22px);
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  overflow-wrap: anywhere;
}

.tt-loot-hint {
  margin: 0;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

.tt-loot-hint--error {
  color: #ffffff;
}

.tt-loot-summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  width: 100%;
  min-width: 0;
}

.tt-loot-rewards {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.tt-loot-reward-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px 3px 5px;
  border: 0;
  border-radius: 10px;
  background: rgba(12, 16, 26, 0.58);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.2;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.tt-loot-reward-chip__icon {
  display: inline-flex;
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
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
  min-height: 20px;
}

.tt-loot-level-text {
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

.tt-loot-level-up {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 10px 2px 6px;
  border-radius: 8px;
  background: linear-gradient(180deg, #fde047, #eab308);
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 2px 0 #a16207,
    0 0 14px rgba(253, 224, 71, 0.5);
  animation: tt-loot-level-pop 0.5s cubic-bezier(0.2, 1.4, 0.4, 1) both;
}

.tt-loot-level-up svg {
  display: block;
  width: 15px;
  height: 15px;
}

.tt-loot-cards {
  display: flex;
  align-items: stretch;
  justify-content: center;
  gap: 10px;
  width: 100%;
  min-width: 0;
}

.tt-loot-card {
  --tt-card-border: #f0abfc;
  --tt-card-edge: #86198f;
  --tt-card-top: #f0abfc;
  --tt-card-bottom: #a21caf;
  --tt-card-glow: rgba(232, 121, 249, 0.5);
  position: relative;
  display: block;
  flex: 1 1 0;
  min-width: 0;
  max-width: 172px;
  height: clamp(126px, 24vh, 168px);
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: none;
  color: #ffffff;
  font: inherit;
  perspective: 900px;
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
  --tt-card-border: #7dd3fc;
  --tt-card-edge: #075985;
  --tt-card-top: #7dd3fc;
  --tt-card-bottom: #0369a1;
  --tt-card-glow: rgba(56, 189, 248, 0.5);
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
  padding: 7px 6px;
  overflow: hidden;
  border-radius: 12px;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}

.tt-loot-card__face--back {
  border: 2px solid var(--tt-card-border);
  background:
    radial-gradient(circle at 50% 32%, rgba(255, 255, 255, 0.34), transparent 46%),
    repeating-linear-gradient(
      135deg,
      rgba(255, 255, 255, 0.16) 0 7px,
      transparent 7px 16px
    ),
    linear-gradient(165deg, var(--tt-card-top) 0%, var(--tt-card-bottom) 100%);
  box-shadow:
    0 5px 0 var(--tt-card-edge),
    0 9px 16px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.45);
}

.tt-loot-card__question {
  color: #ffffff;
  font-size: clamp(34px, 5vw, 52px);
  font-weight: 800;
  line-height: 1;
  text-shadow:
    0 3px 0 rgba(20, 8, 50, 0.38),
    0 0 16px rgba(255, 255, 255, 0.5);
  animation: tt-loot-question-float 1.8s ease-in-out infinite;
}

.tt-loot-card__face--front {
  transform: rotateY(180deg);
  border: 2px solid var(--tt-card-border);
  background:
    radial-gradient(circle at 50% 26%, var(--tt-card-glow), transparent 62%),
    linear-gradient(180deg, rgba(84, 44, 158, 0.97) 0%, rgba(29, 13, 70, 0.99) 100%);
  box-shadow:
    0 5px 0 var(--tt-card-edge),
    0 9px 16px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.24);
}

.tt-loot-card.is-revealed .tt-loot-card__face--front {
  box-shadow:
    0 5px 0 var(--tt-card-edge),
    0 0 20px var(--tt-card-glow),
    0 9px 16px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.24);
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
  width: 68px;
  height: 38px;
  max-width: 100%;
}

.tt-loot-card__reward-icon .tt-icon {
  display: block;
  width: 32px;
  height: 32px;
}

.tt-loot-card__reward-icon .tt-tank-svg {
  display: block;
  width: 68px;
  height: auto;
  max-width: 100%;
}

.tt-loot-card__reward-icon--avatar {
  width: clamp(56px, 11vh, 84px);
  height: clamp(56px, 11vh, 84px);
}

.tt-loot-card__reward-icon--avatar svg {
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 4px 6px rgba(8, 3, 28, 0.45));
}

.tt-loot-card__reward-tags {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 2px 5px;
  max-width: 100%;
}

.tt-loot-card__reward-kind {
  max-width: 100%;
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

.tt-loot-card__reward-rarity {
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

.tt-loot-card__reward-label {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(11px, 1.7vw, 14px);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  overflow-wrap: anywhere;
}

.tt-loot-card__reward-value {
  color: #ffffff;
  font-size: clamp(16px, 2.4vw, 22px);
  font-weight: 800;
  line-height: 1;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}

.tt-loot-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  margin-top: 2px;
}

.tt-loot-actions .tt-btn {
  min-width: 150px;
}

.tt-loot-actions--stack {
  flex-direction: column;
  flex-wrap: nowrap;
  gap: 12px;
  width: min(100%, 280px);
  margin: 2px auto 0;
}

.tt-loot-actions--stack .tt-btn {
  width: 100%;
  min-width: 0;
}

.tt-loot-actions .tt-loot-open-btn {
  min-width: 220px;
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

@media (max-height: 460px) {
  .tt-modal.tt-loot-modal {
    padding: 8px 12px 10px;
  }

  .tt-loot-flow {
    gap: 5px;
    padding: 0;
  }

  .tt-loot-ribbon {
    padding: 5px 28px;
    font-size: 20px;
  }

  .tt-loot-chest-stage {
    width: 112px;
    height: 96px;
    margin: 0;
  }

  .tt-loot-chest-icon {
    width: 80px;
    height: 80px;
  }

  .tt-loot-halo {
    width: 94px;
    height: 94px;
  }

  .tt-loot-emblem {
    width: 74px;
    height: 74px;
  }

  .tt-loot-emblem svg {
    width: 42px;
    height: 42px;
  }

  .tt-loot-cards {
    gap: 8px;
  }

  .tt-loot-card {
    height: 120px;
  }

  .tt-loot-card__face {
    gap: 2px;
    padding: 5px 5px;
  }

  .tt-loot-card__reward-icon {
    width: 54px;
    height: 30px;
  }

  .tt-loot-card__reward-icon .tt-icon {
    width: 26px;
    height: 26px;
  }

  .tt-loot-card__reward-icon .tt-tank-svg {
    width: 54px;
  }

  .tt-loot-card__reward-icon--avatar {
    width: 50px;
    height: 50px;
  }

  .tt-loot-card__reward-kind,
  .tt-loot-card__reward-rarity {
    font-size: 9.5px;
  }

  .tt-loot-card__reward-label {
    font-size: 11px;
  }

  .tt-loot-card__reward-value {
    font-size: 16px;
  }

  .tt-loot-card__question {
    font-size: 36px;
  }

  .tt-loot-heading {
    font-size: 15px;
  }

  .tt-loot-hint {
    font-size: 11px;
  }

  .tt-loot-reward-chip {
    padding: 2px 9px 2px 4px;
    font-size: 12px;
  }

  .tt-loot-level-up {
    font-size: 11px;
  }

  .tt-loot-actions {
    gap: 8px;
  }

  .tt-loot-actions--stack {
    gap: 6px;
    width: min(100%, 240px);
  }

  .tt-loot-actions .tt-btn {
    min-height: 40px;
  }

  .tt-loot-actions .tt-btn--lg {
    min-height: 42px;
    padding: 7px 16px;
    border-radius: 12px;
    font-size: 16px;
  }

  .tt-loot-actions .tt-loot-open-btn {
    min-width: 190px;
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
  .tt-loot-card.is-revealed .tt-loot-card__flash {
    animation: none !important;
  }

  .tt-loot-card,
  .tt-loot-card__inner {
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

type LootPhase = 'victory' | 'cards' | 'reveal' | 'final' | 'lose' | 'unavailable';
type CardTone = 'pink' | 'blue';

interface LootCardView {
  tone: CardTone;
  kindLabel: string;
  title: string;
  value: string;
  iconName?: IconName;
  tankId?: string;
  avatarId?: string;
  rarityLabel?: string;
  rarityColor?: string;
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

function getChestTitle(kind: ChestKind): string {
  switch (kind) {
    case 'battle':
      return tr('БОЕВОЙ СУНДУК', 'Battle chest');
    case 'map':
      return tr('СУНДУК ЗА ПОБЕДЫ', 'Victory chest');
    case 'free':
      return tr('БЕСПЛАТНЫЙ СУНДУК', 'Free chest');
    case 'heroic':
      return tr('ГЕРОИЧЕСКИЙ СУНДУК', 'Heroic chest');
    case 'epic':
      return tr('ЭПИЧЕСКИЙ СУНДУК', 'Epic chest');
    default:
      return tr('СУНДУК', 'Chest');
  }
}

function describeLootCard(card: LootCard, index: number): LootCardView {
  const tone: CardTone = CARD_TONES[index % CARD_TONES.length] ?? 'pink';
  const value = card.kind === 'avatar' ? tr('НОВЫЙ', 'NEW') : `x${formatNumber(card.amount)}`;
  switch (card.kind) {
    case 'coins':
      return {
        tone,
        kindLabel: '',
        title: tr('МОНЕТЫ', 'Coins'),
        value,
        iconName: 'coin',
      };
    case 'tank_cards': {
      const name = getTankConfig(card.tankId)?.name ?? card.tankId;
      return {
        tone,
        kindLabel: tr('КАРТОЧКИ ТАНКА', 'Tank cards'),
        title: name,
        value,
        tankId: card.tankId,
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
  }
}

function createRewardChip(iconName: IconName, text: string, ariaLabel: string): HTMLElement {
  const iconWrap = el('span', {
    className: 'tt-loot-reward-chip__icon',
    attrs: { 'aria-hidden': 'true' },
  });
  iconWrap.append(icon(iconName, 18));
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
      icon('star', 15),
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

function buildCards(loot: readonly LootCard[], interactive: boolean): BuiltCards {
  const row = el('div', {
    className: interactive ? 'tt-loot-cards is-interactive' : 'tt-loot-cards',
  });
  const cards: HTMLButtonElement[] = [];
  const visibleLoot = loot.slice(0, MAX_LOOT_CARDS);

  visibleLoot.forEach((card, index) => {
    const view = describeLootCard(card, index);
    const indexLabel = index + 1;
    const rewardText = [view.kindLabel, view.title, view.rarityLabel, view.value]
      .filter((part): part is string => Boolean(part))
      .join(' ');
    const accessibleLabel = interactive
      ? tr(`Открыть карту ${indexLabel}`, `Open card ${indexLabel}`)
      : tr(`Карта ${indexLabel}: ${rewardText}`, `Card ${indexLabel}: ${rewardText}`);

    const cardEl = el('button', {
      className: `tt-loot-card tt-loot-card--${view.tone}`,
      attrs: {
        type: 'button',
        'aria-label': accessibleLabel,
        title: interactive ? accessibleLabel : rewardText,
        'data-card-index': String(index),
      },
    });
    if (!interactive) {
      cardEl.disabled = true;
    }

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

    const iconWrap = el('span', {
      className: view.avatarId
        ? 'tt-loot-card__reward-icon tt-loot-card__reward-icon--avatar'
        : 'tt-loot-card__reward-icon',
    });
    if (view.avatarId) {
      iconWrap.innerHTML = avatarSvg(view.avatarId, LOOT_AVATAR_SIZE);
    } else if (view.tankId) {
      iconWrap.append(tankSvg(view.tankId, { width: 68 }));
    } else {
      iconWrap.append(icon(view.iconName ?? 'gift', 32));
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
    front.append(el('span', { className: 'tt-loot-card__reward-value', text: view.value }));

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
    options.mode === 'battle-lose' ? 'lose' : options.mode === 'chest' ? 'cards' : 'victory';

  let chestRequested = false;
  let chestResult: ChestOpenResult | null = null;

  const timers = new Set<number>();
  let buttons: Button3DHandle[] = [];
  let activeCards: HTMLButtonElement[] = [];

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

  function handleCardClick(event: MouseEvent): void {
    event.preventDefault();
    handleRevealRequest();
  }

  function resetContent(): void {
    for (const button of buttons) {
      button.destroy();
    }
    buttons = [];
    for (const card of activeCards) {
      card.removeEventListener('click', handleCardClick);
    }
    activeCards = [];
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

  function openChestOnce(kind: ChestKind): ChestOpenResult | null {
    if (chestRequested) {
      return chestResult;
    }
    chestRequested = true;
    try {
      chestResult = options.ctx.store.openChest(kind);
    } catch (error) {
      console.error('[LootFlow] openChest failed', error);
      chestResult = null;
    }
    return chestResult;
  }

  function handleRevealRequest(): void {
    if (destroyed || finished || phase !== 'cards' || !chestResult) {
      return;
    }
    renderRevealStep(chestResult.loot);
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
    const result = openChestOnce('battle');
    if (!result) {
      renderUnavailableState(
        tr(
          'Не удалось открыть сундук. Награды за бой уже начислены.',
          'Could not open the chest. Battle rewards have already been granted.',
        ),
        'menu',
        tr('СУНДУК', 'Chest'),
      );
      return;
    }
    renderCardsHiddenStep(result.loot, tr('СУНДУК ПОБЕДЫ', 'Victory chest'));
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
    const chestIconWrap = el('div', { className: 'tt-loot-chest-icon' });
    chestIconWrap.append(icon('chest', CHEST_ICON_SIZE));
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

    flowRoot.append(ribbon, chestStage);
    if (summaryBlock) {
      flowRoot.append(summaryBlock);
    } else {
      flowRoot.append(
        el('p', {
          className: 'tt-loot-hint',
          text: tr('Награды за бой начислены.', 'Battle rewards have been granted.'),
        }),
      );
    }
    flowRoot.append(el('div', { className: 'tt-loot-actions' }, openButton.element));
    focusDialog();
  }

  function renderCardsHiddenStep(loot: readonly LootCard[], headingText: string): void {
    phase = 'cards';
    resetContent();
    flowRoot.className = 'tt-loot-flow tt-loot-flow--cards';
    setDialogLabel(headingText);

    const built = buildCards(loot, true);
    activeCards = built.cards;
    for (const card of built.cards) {
      card.addEventListener('click', handleCardClick);
    }
    const openButton = addButton({
      label: tr('ОТКРЫТЬ', 'Open'),
      scheme: 'green',
      size: 'md',
      icon: 'gift',
      className: 'tt-loot-open-btn',
      onClick: () => handleRevealRequest(),
    });

    flowRoot.append(
      el('h3', { className: 'tt-loot-heading', text: headingText }),
      el('p', {
        className: 'tt-loot-hint',
        text: tr('Нажми на карту или «ОТКРЫТЬ»', 'Tap a card or press "Open"'),
      }),
      built.row,
      el('div', { className: 'tt-loot-actions' }, openButton.element),
    );
    focusDialog();
  }

  function renderRevealStep(loot: readonly LootCard[]): void {
    phase = 'reveal';
    resetContent();
    flowRoot.className = 'tt-loot-flow tt-loot-flow--reveal';
    setDialogLabel(
      options.mode === 'battle-win'
        ? tr('Награды за победу', 'Victory rewards')
        : getChestTitle(options.kind),
    );

    const built = buildCards(loot, false);
    const closeButton = addButton({
      label: tr('ЗАКРЫТЬ', 'Close'),
      scheme: 'gold',
      size: 'md',
      icon: 'check',
      disabled: true,
      className: 'tt-loot-close-btn',
      onClick: () => handleRevealedClose(),
    });

    flowRoot.append(
      el('h3', { className: 'tt-loot-heading', text: tr('НАГРАДЫ', 'Rewards') }),
      built.row,
      el('div', { className: 'tt-loot-actions' }, closeButton.element),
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
      label: tr('ПОВТОРИТЬ', 'Retry'),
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

    flowRoot.append(
      ribbon,
      emblem,
      el('p', {
        className: 'tt-loot-hint',
        text: tr(
          'Не унывай — впереди новая попытка!',
          "Don't give up — another attempt lies ahead!",
        ),
      }),
    );
    if (summaryBlock) {
      flowRoot.append(summaryBlock);
    }
    flowRoot.append(
      el(
        'div',
        { className: 'tt-loot-actions tt-loot-actions--stack' },
        retryButton.element,
        menuButton.element,
      ),
    );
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
    const result = openChestOnce(options.kind);
    if (!result) {
      renderUnavailableState(
        tr('Сундук сейчас недоступен.', 'This chest is unavailable right now.'),
        'close',
        getChestTitle(options.kind),
      );
    } else {
      renderCardsHiddenStep(result.loot, getChestTitle(options.kind));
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
