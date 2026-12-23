// Вкладка «Прогрессия» единого мета-хаба (R4b): крупные светло-сиреневые карточки
// наград за уровни, непрерывная шкала со звёздами-узлами и кнопка «ЗАБРАТЬ».
// Строит DOM внутри container, живёт на подписке MetaStore и чистит всё в destroy().

import { clear, createButton3D, el, formatNumber, icon } from '../../index';
import type { Button3DHandle, IconName } from '../../index';
import type { ScreenContext, ScreenHandle } from '../../../../meta/app/contracts';
import { PLAYER_PROGRESS_REWARDS } from '../../../../meta/config/index.ts';
import type { ProgressReward } from '../../../../meta/config/index.ts';
import {
  getClaimableProgressLevels,
  getPlayerLevelProgress,
  getProgressRewardState,
} from '../../../../meta/logic/progression.ts';
import type { ProgressRewardState } from '../../../../meta/logic/progression.ts';
import type { GameProgress } from '../../../../meta/types.ts';
import { tr } from '../../../../i18n.ts';

const STYLE_ID = 'tt-metahub-tab-progression-styles';
const DEFAULT_MIN_REWARD_LEVEL = 1;
const MIN_REWARD_LEVEL = PLAYER_PROGRESS_REWARDS[0]?.level ?? DEFAULT_MIN_REWARD_LEVEL;
const MAX_REWARD_LEVEL =
  PLAYER_PROGRESS_REWARDS[PLAYER_PROGRESS_REWARDS.length - 1]?.level ?? DEFAULT_MIN_REWARD_LEVEL;

const LEVEL_STAR_SIZE = 34;
const CARD_ICON_SIZE = 96;
const NODE_STAR_SIZE = 56;
const STAMP_ICON_SIZE = 24;
const STATUS_ICON_SIZE = 20;
const COUNTER_ICON_SIZE = 22;

const TIER_ROMAN: Readonly<Record<number, string>> = {
  1: 'I',
  2: 'II',
};

const REWARD_KIND_ICON: Readonly<Record<ProgressReward['kind'], IconName>> = {
  coins: 'coin',
  gems: 'gem',
  parts: 'parts',
  chest: 'chest',
  unlock_tier: 'crown',
};

const STATE_TITLE: Readonly<Record<ProgressRewardState, { ru: string; en: string }>> = {
  claimed: { ru: 'Получено', en: 'Claimed' },
  available: { ru: 'Доступно', en: 'Available' },
  locked: { ru: 'Закрыто', en: 'Locked' },
};

function getStateTitle(state: ProgressRewardState): string {
  const title = STATE_TITLE[state];
  return tr(title.ru, title.en);
}

const STATE_ICON: Readonly<Record<ProgressRewardState, IconName>> = {
  claimed: 'check',
  available: 'gift',
  locked: 'lock',
};

const PROGRESSION_CSS = `
.tt-metahub-prog {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  color: #ffffff;
  font-family: var(--tt-font);
  font-weight: 800;
}

/* --- Шапка вкладки: уровень + XP + счётчик наград ------------------------- */

.tt-metahub-prog__head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  flex-wrap: wrap;
  min-width: 0;
}
.tt-metahub-prog__level {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 5px 16px 5px 8px;
  border: 0;
  border-radius: 10px;
  background: rgba(12, 16, 26, 0.58);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  box-shadow: none;
  color: #ffffff;
  min-width: 0;
}
.tt-metahub-prog__level-star {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
}
.tt-metahub-prog__level-star svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-metahub-prog__level-num {
  color: #ffffff;
  font-size: clamp(17px, 2vw, 22px);
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-prog__xp {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tt-metahub-prog__xp-bar {
  position: relative;
  width: clamp(84px, 13vw, 170px);
  height: 12px;
  overflow: hidden;
  border-radius: 6px;
  background: rgba(10, 4, 30, 0.66);
  box-shadow:
    inset 0 3px 5px rgba(0, 0, 0, 0.55),
    0 1px 0 rgba(255, 255, 255, 0.14);
}
.tt-metahub-prog__xp-fill {
  height: 100%;
  width: 0%;
  border-radius: inherit;
  background: linear-gradient(180deg, #fde047 0%, #f59e0b 100%);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.45);
  transition: width 0.25s ease;
}
.tt-metahub-prog__xp-text {
  color: #ffffff;
  font-size: clamp(13px, 1.5vw, 16px);
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-prog__counter {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-left: auto;
  min-height: 44px;
  padding: 6px 16px;
  border: 0;
  border-radius: 10px;
  color: #ffffff;
  font-size: clamp(14px, 1.6vw, 18px);
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
  box-shadow:
    0 4px 0 rgba(8, 3, 28, 0.55),
    0 8px 14px rgba(5, 2, 20, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.25);
}
.tt-metahub-prog__counter-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
}
.tt-metahub-prog__counter-icon svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-metahub-prog__counter.is-ready {
  background: linear-gradient(180deg, #a3e635 0%, #65a30d 100%);
  color: #ffffff;
  box-shadow:
    0 4px 0 #3f6212,
    0 8px 14px rgba(8, 3, 28, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.42);
}
.tt-metahub-prog__counter.is-done {
  background: linear-gradient(180deg, rgba(78, 44, 156, 0.94), rgba(24, 12, 58, 0.96));
  color: #ffffff;
}

/* --- Горизонтальная лента наград ------------------------------------------ */

.tt-metahub-prog__scroll {
  display: flex;
  align-items: stretch;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow-x: auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x pan-y;
  padding: 8px 6px 10px;
  scroll-padding-left: 6px;
  scroll-padding-right: 6px;
  scrollbar-width: thin;
  scrollbar-color: rgba(196, 181, 253, 0.45) transparent;
}
.tt-metahub-prog__scroll:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: -3px;
  border-radius: 14px;
}
.tt-metahub-prog__scroll::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.tt-metahub-prog__scroll::-webkit-scrollbar-thumb {
  border-radius: 6px;
  background: rgba(196, 181, 253, 0.42);
}
.tt-metahub-prog__scroll::-webkit-scrollbar-track {
  background: transparent;
}

.tt-metahub-prog__track {
  display: flex;
  align-items: stretch;
  flex: 0 0 auto;
  min-width: 100%;
}

/* --- Колонка уровня: карточка -> звезда на шкале -> действие -------------- */

.tt-metahub-prog__col {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  flex: 0 0 clamp(146px, 17cqw, 196px);
  width: clamp(146px, 17cqw, 196px);
  min-height: 0;
  padding: 0;
  box-sizing: border-box;
}

.tt-metahub-prog__card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  flex: 1 1 auto;
  width: calc(100% - 16px);
  min-height: clamp(108px, 20vh, 220px);
  padding: 6px 8px 8px;
  border: 0;
  border-radius: 14px;
  overflow: hidden;
  background:
    radial-gradient(circle at 50% 48%, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0) 58%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.14), rgba(255, 255, 255, 0) 34%),
    linear-gradient(165deg, #7c5cd6 0%, #5b3fb8 100%);
  box-shadow:
    0 7px 0 #3f1a8a,
    0 14px 22px rgba(8, 3, 28, 0.42),
    inset 0 2px 0 rgba(255, 255, 255, 0.3),
    inset 0 -3px 0 rgba(29, 13, 70, 0.3);
  transition:
    transform 0.12s ease,
    box-shadow 0.12s ease,
    filter 0.12s ease;
}
.tt-metahub-prog__card.is-available {
  background:
    radial-gradient(circle at 50% 48%, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0) 58%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0) 34%),
    linear-gradient(165deg, #8b5cf6 0%, #6d28d9 100%);
  box-shadow:
    0 0 0 5px #fde047,
    0 8px 0 #4c1d95,
    0 18px 26px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.4);
  animation: tt-metahub-prog-ready 1.8s ease-in-out infinite;
}
.tt-metahub-prog__card.is-claimed {
  background:
    radial-gradient(circle at 50% 48%, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0) 58%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0) 34%),
    linear-gradient(165deg, #6b5aa8 0%, #4f4080 100%);
  box-shadow:
    0 6px 0 #3a2d66,
    0 12px 18px rgba(8, 3, 28, 0.38),
    inset 0 2px 0 rgba(255, 255, 255, 0.24),
    inset 0 -2px 0 rgba(20, 12, 36, 0.24);
}
.tt-metahub-prog__card.is-locked {
  background:
    radial-gradient(circle at 50% 48%, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0) 58%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0) 34%),
    linear-gradient(165deg, #6d5cae 0%, #4f4182 100%);
  box-shadow:
    0 6px 0 #3a2d66,
    0 12px 18px rgba(8, 3, 28, 0.38),
    inset 0 2px 0 rgba(255, 255, 255, 0.22),
    inset 0 -2px 0 rgba(20, 12, 36, 0.24);
}

@keyframes tt-metahub-prog-ready {
  0%,
  100% {
    box-shadow:
      0 0 0 5px #fde047,
      0 8px 0 #4c1d95,
      0 18px 26px rgba(8, 3, 28, 0.45),
      inset 0 2px 0 rgba(255, 255, 255, 0.4);
  }
  50% {
    box-shadow:
      0 0 0 7px #fef08a,
      0 8px 0 #4c1d95,
      0 20px 30px rgba(253, 224, 71, 0.36),
      inset 0 2px 0 rgba(255, 255, 255, 0.4);
  }
}

.tt-metahub-prog__card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  min-height: 24px;
  flex: 0 0 auto;
}
.tt-metahub-prog__card-level {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 9px;
  border-radius: 6px;
  background: rgba(46, 16, 101, 0.92);
  color: #ffffff;
  font-size: clamp(12px, 1.5vh, 15px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
  box-shadow:
    0 2px 0 rgba(20, 8, 50, 0.5),
    inset 0 1px 0 rgba(255, 255, 255, 0.25);
}
.tt-metahub-prog__stamp {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(28px, 4.4vh, 38px);
  height: clamp(28px, 4.4vh, 38px);
  border-radius: 8px;
  box-shadow:
    0 3px 0 rgba(8, 3, 28, 0.5),
    inset 0 2px 0 rgba(255, 255, 255, 0.35);
}
.tt-metahub-prog__stamp svg {
  display: block;
  width: 62%;
  height: 62%;
}
.tt-metahub-prog__stamp.is-claimed {
  background: linear-gradient(180deg, #a3e635 0%, #65a30d 100%);
  color: #ffffff;
}
.tt-metahub-prog__stamp.is-locked {
  background: linear-gradient(180deg, #4c1d95 0%, #2e1065 100%);
  color: #ffffff;
}

.tt-metahub-prog__card-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  min-height: 0;
}
.tt-metahub-prog__card-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(42px, 17vh, 138px);
  height: clamp(42px, 17vh, 138px);
  border-radius: 12px;
  background: radial-gradient(
    circle at 50% 36%,
    rgba(255, 255, 255, 0.42),
    rgba(255, 255, 255, 0.12) 55%,
    rgba(255, 255, 255, 0) 72%
  );
  filter: drop-shadow(0 6px 6px rgba(46, 16, 101, 0.35));
}
.tt-metahub-prog__card-icon svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-metahub-prog__card.is-claimed .tt-metahub-prog__card-icon {
  opacity: 0.74;
  filter: saturate(0.72) drop-shadow(0 5px 5px rgba(46, 16, 101, 0.3));
}
.tt-metahub-prog__card.is-locked .tt-metahub-prog__card-icon {
  opacity: 0.82;
  filter: grayscale(0.55) brightness(0.86) drop-shadow(0 5px 5px rgba(46, 16, 101, 0.3));
}

.tt-metahub-prog__card-value {
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(20px, 4vh, 34px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.01em;
  text-align: center;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  font-variant-numeric: tabular-nums;
}
.tt-metahub-prog__card.is-claimed .tt-metahub-prog__card-value,
.tt-metahub-prog__card.is-locked .tt-metahub-prog__card-value {
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

/* --- Непрерывная шкала со звёздами-узлами --------------------------------- */

.tt-metahub-prog__rail {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 100%;
  height: clamp(42px, 8vh, 68px);
}
.tt-metahub-prog__line {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 10px;
  overflow: hidden;
  border-radius: 0;
  background: rgba(20, 12, 36, 0.64);
  box-shadow:
    inset 0 3px 5px rgba(0, 0, 0, 0.5),
    0 1px 0 rgba(255, 255, 255, 0.14);
  transform: translateY(-50%);
}
.tt-metahub-prog__col:first-child .tt-metahub-prog__line {
  border-radius: 6px 0 0 6px;
}
.tt-metahub-prog__col:last-child .tt-metahub-prog__line {
  border-radius: 0 6px 6px 0;
}
.tt-metahub-prog__col:only-child .tt-metahub-prog__line {
  border-radius: 6px;
}
.tt-metahub-prog__line-fill {
  display: block;
  height: 100%;
  width: 0%;
  border-radius: inherit;
  background: linear-gradient(90deg, #fbbf24 0%, #fde047 100%);
  box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.45);
  transition: width 0.25s ease;
}
.tt-metahub-prog__node {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(38px, 7vh, 62px);
  height: clamp(38px, 7vh, 62px);
}
.tt-metahub-prog__node svg {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 4px 4px rgba(8, 3, 28, 0.45));
}
.tt-metahub-prog__node-num {
  position: relative;
  z-index: 1;
  color: #ffffff;
  font-size: clamp(14px, 2.4vh, 22px);
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  font-variant-numeric: tabular-nums;
}
.tt-metahub-prog__node.is-locked svg {
  filter: grayscale(0.9) brightness(0.55) drop-shadow(0 3px 3px rgba(8, 3, 28, 0.45));
}
.tt-metahub-prog__node.is-locked .tt-metahub-prog__node-num {
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-prog__node.is-current svg {
  filter: drop-shadow(0 0 10px rgba(253, 224, 71, 0.95)) drop-shadow(0 4px 4px rgba(8, 3, 28, 0.45));
  animation: tt-metahub-prog-star 1.4s ease-in-out infinite;
}
@keyframes tt-metahub-prog-star {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.1);
  }
}

/* --- Действие под узлом ---------------------------------------------------- */

.tt-metahub-prog__action {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: calc(100% - 16px);
  min-height: clamp(38px, 6.5vh, 54px);
}
.tt-metahub-prog__claim.tt-btn {
  width: 100%;
  min-height: clamp(38px, 6.5vh, 54px);
  padding: 8px 12px;
  gap: 8px;
  border-radius: 12px;
  font-size: clamp(15px, 1.8vw, 20px);
}
.tt-metahub-prog__claim.tt-btn .tt-btn__icon svg {
  width: 1.15em;
  height: 1.15em;
}
.tt-metahub-prog__status {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  width: 100%;
  min-height: clamp(38px, 6.5vh, 54px);
  padding: 8px 10px;
  border-radius: 12px;
  font-size: clamp(14px, 1.7vw, 18px);
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 0.04em;
  text-align: center;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 4px 0 rgba(8, 3, 28, 0.55),
    inset 0 2px 0 rgba(255, 255, 255, 0.28);
}
.tt-metahub-prog__status svg {
  display: block;
  flex: 0 0 auto;
  width: 20px;
  height: 20px;
}
.tt-metahub-prog__status.is-claimed {
  background: linear-gradient(180deg, #65a30d 0%, #365314 100%);
  color: #ffffff;
  box-shadow:
    0 4px 0 #1a2e05,
    inset 0 2px 0 rgba(255, 255, 255, 0.3);
}
.tt-metahub-prog__status.is-locked {
  background: linear-gradient(180deg, #4c1d95 0%, #2e1065 100%);
  color: #ffffff;
  box-shadow:
    0 4px 0 #1e0b45,
    inset 0 2px 0 rgba(255, 255, 255, 0.22);
}

/* --- Узкая область контента (мобильный ландшафт / сайдбар) ---------------- */

@container (max-width: 619px) {
  .tt-metahub-prog__col {
    flex-basis: 138px;
    width: 138px;
  }
  .tt-metahub-prog__card {
    width: calc(100% - 12px);
    border-radius: 14px;
    padding: 5px 6px 7px;
  }
  .tt-metahub-prog__action {
    width: calc(100% - 12px);
  }
  .tt-metahub-prog__card-level {
    padding: 2px 7px;
    font-size: 12px;
  }
  .tt-metahub-prog__status {
    gap: 5px;
    padding: 6px 6px;
    font-size: 13px;
  }
  .tt-metahub-prog__status svg {
    width: 16px;
    height: 16px;
  }
  .tt-metahub-prog__claim.tt-btn {
    padding: 7px 8px;
    gap: 6px;
    font-size: 15px;
  }
}

/* --- Низкий ландшафт (640x360) -------------------------------------------- */

@media (max-height: 460px) {
  .tt-metahub-prog {
    gap: 6px;
  }
  .tt-metahub-prog__head {
    gap: 6px;
  }
  .tt-metahub-prog__level {
    min-height: 44px;
    gap: 6px;
    padding: 3px 10px 3px 6px;
  }
  .tt-metahub-prog__level-star {
    width: 26px;
    height: 26px;
  }
  .tt-metahub-prog__level-num {
    font-size: 15px;
  }
  .tt-metahub-prog__xp-bar {
    width: clamp(64px, 11vw, 110px);
    height: 9px;
  }
  .tt-metahub-prog__xp-text {
    font-size: 12px;
  }
  .tt-metahub-prog__counter {
    min-height: 34px;
    padding: 4px 12px;
    gap: 6px;
    font-size: 13px;
  }
  .tt-metahub-prog__counter-icon {
    width: 18px;
    height: 18px;
  }
  .tt-metahub-prog__scroll {
    padding: 4px 4px 6px;
  }
  .tt-metahub-prog__col {
    flex-basis: 134px;
    width: 134px;
    gap: 4px;
  }
  .tt-metahub-prog__card {
    width: calc(100% - 10px);
    min-height: 100px;
    border-radius: 14px;
    padding: 5px 6px 6px;
    box-shadow:
      0 5px 0 #7c3aed,
      0 9px 14px rgba(8, 3, 28, 0.38),
      inset 0 2px 0 rgba(255, 255, 255, 0.5);
  }
  .tt-metahub-prog__card.is-available {
    box-shadow:
      0 0 0 4px #fde047,
      0 5px 0 #4c1d95,
      0 10px 16px rgba(8, 3, 28, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.38);
    animation: none;
  }
  .tt-metahub-prog__card.is-claimed {
    box-shadow:
      0 5px 0 #3a2d66,
      0 8px 12px rgba(8, 3, 28, 0.35),
      inset 0 2px 0 rgba(255, 255, 255, 0.24);
  }
  .tt-metahub-prog__card.is-locked {
    box-shadow:
      0 5px 0 #3a2d66,
      0 8px 12px rgba(8, 3, 28, 0.35),
      inset 0 2px 0 rgba(255, 255, 255, 0.22);
  }
  .tt-metahub-prog__card-top {
    min-height: 20px;
  }
  .tt-metahub-prog__card-level {
    padding: 2px 6px;
    font-size: 12px;
  }
  .tt-metahub-prog__stamp {
    width: 26px;
    height: 26px;
  }
  .tt-metahub-prog__card-body {
    gap: 2px;
  }
  .tt-metahub-prog__card-icon {
    width: 54px;
    height: 54px;
  }
  .tt-metahub-prog__card-value {
    font-size: 19px;
  }
  .tt-metahub-prog__rail {
    height: 38px;
  }
  .tt-metahub-prog__line {
    height: 8px;
  }
  .tt-metahub-prog__node {
    width: 36px;
    height: 36px;
  }
  .tt-metahub-prog__node-num {
    font-size: 14px;
  }
  .tt-metahub-prog__action {
    width: calc(100% - 10px);
    min-height: 34px;
  }
  .tt-metahub-prog__claim.tt-btn {
    min-height: 34px;
    padding: 6px 8px;
    gap: 5px;
    border-radius: 10px;
    font-size: 13px;
  }
  .tt-metahub-prog__status {
    min-height: 34px;
    padding: 5px 6px;
    gap: 5px;
    border-radius: 10px;
    font-size: 12px;
  }
  .tt-metahub-prog__status svg {
    width: 15px;
    height: 15px;
  }
}

/* --- Десктоп: крупнее карточки и подписи ---------------------------------- */

@media (min-width: 1280px) and (min-height: 720px) {
  .tt-metahub-prog {
    gap: 12px;
  }
  .tt-metahub-prog__col {
    flex-basis: clamp(170px, 16cqw, 210px);
    width: clamp(170px, 16cqw, 210px);
  }
  .tt-metahub-prog__card {
    border-radius: 14px;
    padding: 8px 10px 10px;
  }
  .tt-metahub-prog__card-value {
    font-size: 32px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-metahub-prog__card.is-available,
  .tt-metahub-prog__node.is-current svg {
    animation: none;
  }
  .tt-metahub-prog__xp-fill,
  .tt-metahub-prog__line-fill,
  .tt-metahub-prog__card {
    transition: none;
  }
}
`;

function ensureProgressionStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = PROGRESSION_CSS;
  document.head.append(style);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getRewardValueText(reward: ProgressReward): string {
  if (reward.kind === 'unlock_tier') {
    const tier = reward.tier ?? 1;
    const roman = TIER_ROMAN[tier] ?? String(tier);
    return tr(`ТИР ${roman}`, `TIER ${roman}`);
  }
  if (reward.kind === 'chest') {
    return tr('СУНДУК', 'CHEST');
  }
  return formatNumber(reward.amount ?? 0);
}

function resolveFocusLevel(progress: GameProgress): number {
  const currentLevel = getPlayerLevelProgress(progress).level;
  if (currentLevel >= MIN_REWARD_LEVEL && currentLevel <= MAX_REWARD_LEVEL) {
    if (getProgressRewardState(progress, currentLevel) !== 'claimed') {
      return currentLevel;
    }
  }
  const firstAvailable = getClaimableProgressLevels(progress)[0];
  if (firstAvailable !== undefined) {
    return firstAvailable;
  }
  return clamp(currentLevel, MIN_REWARD_LEVEL, MAX_REWARD_LEVEL);
}

/**
 * Монтирует вкладку «Прогрессия» в правую область мета-хаба.
 * Возвращает ScreenHandle: destroy() отписывает от store и убирает DOM/слушатели.
 */
export function mountProgressionTab(container: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureProgressionStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let claimButtons: Button3DHandle[] = [];
  let cardByLevel = new Map<number, HTMLElement>();
  let lastFocusLevel: number | null = null;
  let scrollRaf: number | null = null;

  // --- Шапка вкладки ---------------------------------------------------------

  const levelStarWrap = el(
    'span',
    { className: 'tt-metahub-prog__level-star', attrs: { 'aria-hidden': 'true' } },
    icon('star', LEVEL_STAR_SIZE),
  );
  const levelNumEl = el('span', { className: 'tt-metahub-prog__level-num' });
  const xpFill = el('div', { className: 'tt-metahub-prog__xp-fill' });
  const xpBar = el(
    'div',
    {
      className: 'tt-metahub-prog__xp-bar',
      attrs: {
        role: 'progressbar',
        'aria-label': tr('Опыт уровня', 'Level XP'),
        'aria-valuemin': '0',
        'aria-valuemax': '0',
        'aria-valuenow': '0',
      },
    },
    xpFill,
  );
  const xpTextEl = el('span', { className: 'tt-metahub-prog__xp-text' });
  const xpWrap = el('div', { className: 'tt-metahub-prog__xp' }, xpBar, xpTextEl);
  const levelBadge = el(
    'div',
    { className: 'tt-metahub-prog__level' },
    levelStarWrap,
    levelNumEl,
    xpWrap,
  );

  const counterIconWrap = el('span', {
    className: 'tt-metahub-prog__counter-icon',
    attrs: { 'aria-hidden': 'true' },
  });
  const counterTextEl = el('span', { className: 'tt-metahub-prog__counter-text' });
  const counterEl = el(
    'div',
    { className: 'tt-metahub-prog__counter', attrs: { role: 'status', 'aria-live': 'polite' } },
    counterIconWrap,
    counterTextEl,
  );

  const head = el('header', { className: 'tt-metahub-prog__head' }, levelBadge, counterEl);

  // --- Горизонтальная лента уровней -----------------------------------------

  const track = el('div', { className: 'tt-metahub-prog__track' });
  const viewport = el(
    'div',
    {
      className: 'tt-metahub-prog__scroll',
      attrs: {
        tabindex: '0',
        role: 'list',
        'aria-label': tr(
          'Шкала наград за уровни игрока',
          'Player level reward track',
        ),
      },
    },
    track,
  );

  const root = el(
    'div',
    { className: 'tt-metahub-prog', attrs: { 'data-tab': 'progression' } },
    head,
    viewport,
  );
  container.append(root);

  // --- Логика вкладки --------------------------------------------------------

  function handleClaim(level: number): void {
    if (destroyed) {
      return;
    }
    const reward = PLAYER_PROGRESS_REWARDS.find((item) => item.level === level);
    if (!ctx.store.claimProgressReward(level)) {
      return;
    }
    ctx.toast(
      tr(
        `Награда за ур. ${level} получена: ${reward?.label ?? 'награда'}`,
        `Level ${level} reward claimed: ${reward?.label ?? 'reward'}`,
      ),
    );
  }

  function updateHeader(progress: GameProgress): void {
    const levelInfo = getPlayerLevelProgress(progress);
    const percent =
      levelInfo.xpForNext > 0 ? clamp((levelInfo.xp / levelInfo.xpForNext) * 100, 0, 100) : 0;
    const xpText = `${formatNumber(levelInfo.xp)} / ${formatNumber(levelInfo.xpForNext)} XP`;

    levelNumEl.textContent = tr(`УР. ${levelInfo.level}`, `LVL ${levelInfo.level}`);
    xpTextEl.textContent = xpText;
    xpFill.style.width = `${percent.toFixed(1)}%`;
    xpBar.setAttribute('aria-valuemax', String(levelInfo.xpForNext));
    xpBar.setAttribute('aria-valuenow', String(Math.min(levelInfo.xp, levelInfo.xpForNext)));
    xpBar.setAttribute('aria-valuetext', xpText);
    xpBar.setAttribute(
      'aria-label',
      tr(
        `Опыт уровня ${levelInfo.level}: ${xpText} до следующего уровня`,
        `Level ${levelInfo.level} XP: ${xpText} to the next level`,
      ),
    );
    levelBadge.setAttribute(
      'aria-label',
      tr(
        `Уровень игрока ${levelInfo.level}. Опыт ${xpText} до следующего уровня.`,
        `Player level ${levelInfo.level}. XP ${xpText} to the next level.`,
      ),
    );
    levelBadge.title = tr(
      `Уровень ${levelInfo.level}: ${xpText} до следующего уровня`,
      `Level ${levelInfo.level}: ${xpText} to the next level`,
    );

    const availableCount = getClaimableProgressLevels(progress).length;
    const claimed = new Set(progress.claimedProgressLevels);
    const claimedCount = PLAYER_PROGRESS_REWARDS.filter((reward) =>
      claimed.has(reward.level),
    ).length;

    clear(counterIconWrap);
    if (availableCount > 0) {
      counterEl.className = 'tt-metahub-prog__counter is-ready';
      counterIconWrap.append(icon('gift', COUNTER_ICON_SIZE));
      counterTextEl.textContent = tr(
        `ЗАБРАТЬ: ${availableCount}`,
        `CLAIM: ${availableCount}`,
      );
      counterEl.title = tr(
        `Можно забрать наград: ${availableCount}`,
        `Rewards available to claim: ${availableCount}`,
      );
    } else {
      counterEl.className = 'tt-metahub-prog__counter is-done';
      counterIconWrap.append(icon('check', COUNTER_ICON_SIZE));
      counterTextEl.textContent = tr(
        `ПОЛУЧЕНО: ${claimedCount} / ${PLAYER_PROGRESS_REWARDS.length}`,
        `CLAIMED: ${claimedCount} / ${PLAYER_PROGRESS_REWARDS.length}`,
      );
      counterEl.title = tr(
        'Все доступные награды получены',
        'All available rewards claimed',
      );
    }
  }

  function createColumn(
    reward: ProgressReward,
    state: ProgressRewardState,
    currentLevel: number,
    fillFraction: number,
  ): { element: HTMLElement; card: HTMLElement; button: Button3DHandle | null } {
    const level = reward.level;
    const isCurrent = level === currentLevel;
    const stateTitle = getStateTitle(state);
    const ariaLabel = tr(
      `Уровень ${level}: ${reward.label} — ${stateTitle}${
        isCurrent ? ' (текущий уровень)' : ''
      }`,
      `Level ${level}: ${reward.label} — ${stateTitle}${
        isCurrent ? ' (current level)' : ''
      }`,
    );

    const card = el('div', {
      className: `tt-metahub-prog__card is-${state}`,
      attrs: { title: `${reward.label} — ${stateTitle}` },
    });

    const cardTop = el('div', { className: 'tt-metahub-prog__card-top' });
    cardTop.append(
      el('span', {
        className: 'tt-metahub-prog__card-level',
        text: tr(`Ур. ${level}`, `Lvl ${level}`),
      }),
    );
    if (state !== 'available') {
      const stamp = el(
        'span',
        {
          className: `tt-metahub-prog__stamp is-${state}`,
          attrs: { 'aria-hidden': 'true' },
        },
        icon(STATE_ICON[state], STAMP_ICON_SIZE),
      );
      cardTop.append(stamp);
    }

    const iconWrap = el(
      'div',
      { className: 'tt-metahub-prog__card-icon', attrs: { 'aria-hidden': 'true' } },
      icon(REWARD_KIND_ICON[reward.kind], CARD_ICON_SIZE),
    );
    const valueEl = el('div', {
      className: 'tt-metahub-prog__card-value',
      text: getRewardValueText(reward),
    });
    const cardBody = el('div', { className: 'tt-metahub-prog__card-body' }, iconWrap, valueEl);
    card.append(cardTop, cardBody);

    // Непрерывная линия: сегмент колонки заполнен оранжево-жёлтым по мере
    // прохождения уровней (учитывается дробная часть XP до следующего уровня).
    const lineFill = el('span', {
      className: 'tt-metahub-prog__line-fill',
      style: { width: `${(fillFraction * 100).toFixed(1)}%` },
    });
    const line = el('span', { className: 'tt-metahub-prog__line' }, lineFill);

    const nodeClasses = ['tt-metahub-prog__node'];
    if (level <= currentLevel) {
      nodeClasses.push('is-reached');
    } else {
      nodeClasses.push('is-locked');
    }
    if (isCurrent) {
      nodeClasses.push('is-current');
    }
    const node = el(
      'span',
      {
        className: nodeClasses.join(' '),
        attrs: { 'aria-hidden': 'true' },
      },
      icon('star', NODE_STAR_SIZE),
      el('span', { className: 'tt-metahub-prog__node-num', text: String(level) }),
    );
    const rail = el('div', { className: 'tt-metahub-prog__rail' }, line, node);

    const action = el('div', { className: 'tt-metahub-prog__action' });
    let button: Button3DHandle | null = null;
    if (state === 'available') {
      button = createButton3D({
        label: tr('Забрать', 'Claim'),
        scheme: 'green',
        size: 'md',
        icon: 'gift',
        className: 'tt-metahub-prog__claim',
        onClick: () => handleClaim(level),
      });
      button.element.setAttribute(
        'aria-label',
        tr(
          `Забрать награду за уровень ${level}: ${reward.label}`,
          `Claim level ${level} reward: ${reward.label}`,
        ),
      );
      action.append(button.element);
    } else if (state === 'claimed') {
      action.append(
        el(
          'span',
          {
            className: 'tt-metahub-prog__status is-claimed',
            attrs: { role: 'note' },
          },
          icon('check', STATUS_ICON_SIZE),
          el('span', { text: tr('ПОЛУЧЕНО', 'CLAIMED') }),
        ),
      );
    } else {
      action.append(
        el(
          'span',
          {
            className: 'tt-metahub-prog__status is-locked',
            attrs: { role: 'note' },
          },
          icon('lock', STATUS_ICON_SIZE),
          el('span', { text: tr('ЗАКРЫТО', 'LOCKED') }),
        ),
      );
    }

    const element = el(
      'article',
      {
        className: 'tt-metahub-prog__col',
        attrs: {
          role: 'listitem',
          'aria-label': ariaLabel,
          title: ariaLabel,
          'data-level': String(level),
        },
      },
      card,
      rail,
      action,
    );

    return { element, card, button };
  }

  function scheduleScrollToLevel(level: number): void {
    if (scrollRaf !== null) {
      window.cancelAnimationFrame(scrollRaf);
    }
    scrollRaf = window.requestAnimationFrame(() => {
      scrollRaf = null;
      if (destroyed) {
        return;
      }
      const card = cardByLevel.get(level);
      if (!card) {
        return;
      }
      const cardRect = card.getBoundingClientRect();
      const viewRect = viewport.getBoundingClientRect();
      const cardCenter = cardRect.left - viewRect.left + viewport.scrollLeft + cardRect.width / 2;
      const target = cardCenter - viewport.clientWidth / 2;
      const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      viewport.scrollLeft = clamp(target, 0, maxScroll);
    });
  }

  function renderTrack(progress: GameProgress): void {
    const prevScrollLeft = viewport.scrollLeft;
    for (const button of claimButtons) {
      button.destroy();
    }
    claimButtons = [];
    clear(track);
    cardByLevel = new Map();

    const levelInfo = getPlayerLevelProgress(progress);
    const currentLevel = levelInfo.level;
    const levelFraction =
      levelInfo.xpForNext > 0 ? clamp(levelInfo.xp / levelInfo.xpForNext, 0, 1) : 0;
    const progressPos = currentLevel + levelFraction;

    PLAYER_PROGRESS_REWARDS.forEach((reward, index) => {
      const state = getProgressRewardState(progress, reward.level);
      // Позиция прогресса на шкале: узел 1 в центре колонки 0, шаг = колонка.
      const fillFraction = clamp(progressPos - 0.5 - index, 0, 1);
      const { element, card, button } = createColumn(reward, state, currentLevel, fillFraction);
      if (button) {
        claimButtons.push(button);
      }
      cardByLevel.set(reward.level, card);
      track.append(element);
    });

    // Сохраняем позицию скролла, чтобы обновление после получения награды не «прыгало».
    viewport.scrollLeft = prevScrollLeft;

    const focusLevel = resolveFocusLevel(progress);
    if (lastFocusLevel === null || focusLevel !== lastFocusLevel) {
      lastFocusLevel = focusLevel;
      scheduleScrollToLevel(focusLevel);
    }
  }

  function applyProgress(progress: GameProgress): void {
    updateHeader(progress);
    renderTrack(progress);
  }

  applyProgress(lastProgress);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    applyProgress(state.progress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      if (scrollRaf !== null) {
        window.cancelAnimationFrame(scrollRaf);
        scrollRaf = null;
      }
      for (const button of claimButtons) {
        button.destroy();
      }
      claimButtons = [];
      cardByLevel.clear();
      root.remove();
    },
  };
}
