// Вкладка «Прогрессия» единого мета-хаба (R4b): крупные сланцевые карточки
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

const LEVEL_STAR_SIZE = 42;
const CARD_ICON_SIZE = 120;
const NODE_STAR_SIZE = 56;
const STAMP_ICON_SIZE = 26;
const STATUS_ICON_SIZE = 24;
const COUNTER_ICON_SIZE = 28;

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
  gap: 12px;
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
  gap: 12px;
  flex: 0 0 auto;
  flex-wrap: wrap;
  min-width: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%);
  box-shadow:
    0 8px 22px rgba(2, 6, 23, 0.38),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.tt-metahub-prog__level {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  flex: 1 1 320px;
  min-width: 0;
  min-height: 56px;
  padding: 6px 16px 6px 8px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
}
.tt-metahub-prog__level-star {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(38px, 5.6vh, 46px);
  height: clamp(38px, 5.6vh, 46px);
}
.tt-metahub-prog__level-star svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-metahub-prog__level-num {
  flex: 0 0 auto;
  color: #ffffff;
  font-size: clamp(28px, 4vh, 34px);
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-prog__xp {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-metahub-prog__xp-bar {
  position: relative;
  flex: 1 1 auto;
  min-width: 64px;
  max-width: 300px;
  height: clamp(14px, 2.4vh, 20px);
  overflow: hidden;
  border-radius: 10px;
  background: rgba(2, 6, 23, 0.72);
  box-shadow:
    inset 0 3px 5px rgba(0, 0, 0, 0.55),
    0 1px 0 rgba(255, 255, 255, 0.12);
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
  flex: 0 0 auto;
  color: #ffffff;
  font-size: clamp(20px, 2.4vh, 22px);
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
  gap: 10px;
  margin-left: auto;
  min-height: 56px;
  padding: 8px 18px;
  border: 0;
  border-radius: 12px;
  background: linear-gradient(180deg, #334155 0%, #1e293b 100%);
  color: #ffffff;
  font-size: clamp(20px, 2.2vw, 24px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
  box-shadow:
    0 4px 0 rgba(2, 6, 23, 0.55),
    0 8px 14px rgba(2, 6, 23, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.18);
}
.tt-metahub-prog__counter-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(24px, 3.6vh, 30px);
  height: clamp(24px, 3.6vh, 30px);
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
    0 8px 14px rgba(2, 6, 23, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.42);
}
.tt-metahub-prog__counter.is-done {
  background: linear-gradient(180deg, #334155 0%, #1e293b 100%);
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
  padding: 10px 8px max(12px, env(safe-area-inset-bottom, 0px));
  scroll-padding-left: 8px;
  scroll-padding-right: 8px;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.45) transparent;
}
.tt-metahub-prog__scroll:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: -3px;
  border-radius: 12px;
}
.tt-metahub-prog__scroll::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.tt-metahub-prog__scroll::-webkit-scrollbar-thumb {
  border-radius: 6px;
  background: rgba(148, 163, 184, 0.42);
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
  gap: 8px;
  flex: 0 0 clamp(172px, 25cqw, 232px);
  width: clamp(172px, 25cqw, 232px);
  min-height: 0;
  padding: 0;
  box-sizing: border-box;
}

.tt-metahub-prog__card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  flex: 1 1 auto;
  width: calc(100% - 12px);
  min-height: 186px;
  padding: 10px 10px 12px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 12px;
  overflow: hidden;
  background: rgba(30, 41, 59, 0.92);
  box-shadow:
    0 8px 20px rgba(2, 6, 23, 0.38),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition:
    transform 0.12s ease,
    box-shadow 0.12s ease,
    filter 0.12s ease;
}
.tt-metahub-prog__card.is-available {
  background: linear-gradient(180deg, rgba(51, 65, 85, 0.96) 0%, rgba(30, 41, 59, 0.96) 100%);
  border-color: rgba(253, 224, 71, 0.85);
  box-shadow:
    0 0 0 3px #fde047,
    0 10px 24px rgba(2, 6, 23, 0.5),
    0 0 22px rgba(253, 224, 71, 0.25),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
  animation: tt-metahub-prog-ready 1.8s ease-in-out infinite;
}
.tt-metahub-prog__card.is-claimed {
  background: rgba(30, 41, 59, 0.78);
  border-color: rgba(148, 163, 184, 0.16);
  box-shadow:
    0 6px 16px rgba(2, 6, 23, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);
}
.tt-metahub-prog__card.is-locked {
  background: rgba(30, 41, 59, 0.68);
  border-color: rgba(148, 163, 184, 0.14);
  box-shadow:
    0 6px 16px rgba(2, 6, 23, 0.3),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

@keyframes tt-metahub-prog-ready {
  0%,
  100% {
    box-shadow:
      0 0 0 3px #fde047,
      0 10px 24px rgba(2, 6, 23, 0.5),
      0 0 16px rgba(253, 224, 71, 0.2),
      inset 0 1px 0 rgba(255, 255, 255, 0.12);
  }
  50% {
    box-shadow:
      0 0 0 5px #fef08a,
      0 12px 28px rgba(2, 6, 23, 0.52),
      0 0 28px rgba(253, 224, 71, 0.38),
      inset 0 1px 0 rgba(255, 255, 255, 0.14);
  }
}

.tt-metahub-prog__card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 32px;
  flex: 0 0 auto;
}
.tt-metahub-prog__card-level {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.92);
  color: #ffffff;
  font-size: clamp(20px, 2.6vh, 22px);
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-metahub-prog__stamp {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(34px, 5.4vh, 42px);
  height: clamp(34px, 5.4vh, 42px);
  border-radius: 10px;
  box-shadow:
    0 3px 0 rgba(2, 6, 23, 0.5),
    inset 0 2px 0 rgba(255, 255, 255, 0.3);
}
.tt-metahub-prog__stamp svg {
  display: block;
  width: 64%;
  height: 64%;
}
.tt-metahub-prog__stamp.is-claimed {
  background: linear-gradient(180deg, #a3e635 0%, #65a30d 100%);
  color: #ffffff;
}
.tt-metahub-prog__stamp.is-locked {
  background: linear-gradient(180deg, #475569 0%, #334155 100%);
  color: #ffffff;
}

.tt-metahub-prog__card-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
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
  width: clamp(96px, 18vh, 126px);
  height: clamp(96px, 18vh, 126px);
  border-radius: 16px;
  background: radial-gradient(
    circle at 50% 42%,
    rgba(255, 255, 255, 0.16),
    rgba(255, 255, 255, 0.04) 55%,
    rgba(255, 255, 255, 0) 74%
  );
  filter: drop-shadow(0 8px 10px rgba(2, 6, 23, 0.45));
}
.tt-metahub-prog__card-icon svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-metahub-prog__card.is-claimed .tt-metahub-prog__card-icon {
  opacity: 0.72;
  filter: saturate(0.7) drop-shadow(0 6px 8px rgba(2, 6, 23, 0.4));
}
.tt-metahub-prog__card.is-locked .tt-metahub-prog__card-icon {
  opacity: 0.82;
  filter: grayscale(0.55) brightness(0.86) drop-shadow(0 6px 8px rgba(2, 6, 23, 0.4));
}

.tt-metahub-prog__card-value {
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(28px, 4.4vh, 34px);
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
  height: clamp(46px, 8vh, 64px);
}
.tt-metahub-prog__line {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: clamp(10px, 1.6vh, 14px);
  overflow: hidden;
  border-radius: 0;
  background: rgba(15, 23, 42, 0.85);
  box-shadow:
    inset 0 3px 5px rgba(0, 0, 0, 0.5),
    0 1px 0 rgba(255, 255, 255, 0.1);
  transform: translateY(-50%);
}
.tt-metahub-prog__col:first-child .tt-metahub-prog__line {
  border-radius: 7px 0 0 7px;
}
.tt-metahub-prog__col:last-child .tt-metahub-prog__line {
  border-radius: 0 7px 7px 0;
}
.tt-metahub-prog__col:only-child .tt-metahub-prog__line {
  border-radius: 7px;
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
  width: clamp(46px, 8vh, 64px);
  height: clamp(46px, 8vh, 64px);
}
.tt-metahub-prog__node svg {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 4px 4px rgba(2, 6, 23, 0.45));
}
.tt-metahub-prog__node-num {
  position: relative;
  z-index: 1;
  color: #ffffff;
  font-size: clamp(20px, 2.8vh, 24px);
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  font-variant-numeric: tabular-nums;
}
.tt-metahub-prog__node.is-locked svg {
  filter: grayscale(0.9) brightness(0.55) drop-shadow(0 3px 3px rgba(2, 6, 23, 0.45));
}
.tt-metahub-prog__node.is-locked .tt-metahub-prog__node-num {
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-prog__node.is-current svg {
  filter: drop-shadow(0 0 10px rgba(253, 224, 71, 0.95)) drop-shadow(0 4px 4px rgba(2, 6, 23, 0.45));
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
  width: calc(100% - 12px);
  min-height: 58px;
}
.tt-metahub-prog__claim.tt-btn {
  width: 100%;
  min-width: 0;
  height: clamp(58px, 9vh, 66px);
  min-height: clamp(58px, 9vh, 66px);
  padding: 8px 10px;
  gap: 6px;
  border-radius: 12px;
  font-size: clamp(20px, 2.2vw, 24px);
  letter-spacing: 0.02em;
}
.tt-metahub-prog__claim.tt-btn .tt-btn__icon svg {
  width: 1.15em;
  height: 1.15em;
}
.tt-metahub-prog__status {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  min-height: 58px;
  height: clamp(58px, 9vh, 66px);
  padding: 8px 6px;
  border-radius: 12px;
  font-size: clamp(20px, 2.2vw, 22px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.01em;
  text-align: center;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow:
    0 4px 0 rgba(2, 6, 23, 0.55),
    inset 0 2px 0 rgba(255, 255, 255, 0.2);
}
.tt-metahub-prog__status svg {
  display: block;
  flex: 0 0 auto;
  width: clamp(22px, 3.2vh, 28px);
  height: clamp(22px, 3.2vh, 28px);
}
.tt-metahub-prog__status.is-claimed {
  background: linear-gradient(180deg, #65a30d 0%, #365314 100%);
  color: #ffffff;
  box-shadow:
    0 4px 0 #1a2e05,
    inset 0 2px 0 rgba(255, 255, 255, 0.3);
}
.tt-metahub-prog__status.is-locked {
  background: linear-gradient(180deg, #475569 0%, #334155 100%);
  color: #ffffff;
  box-shadow:
    0 4px 0 #1e293b,
    inset 0 2px 0 rgba(255, 255, 255, 0.22);
}

/* --- Узкая область контента (мобильный ландшафт / сайдбар) ---------------- */

@container (max-width: 619px) {
  .tt-metahub-prog__head {
    padding: 8px 10px;
    gap: 8px;
  }
  .tt-metahub-prog__level {
    flex: 1 1 240px;
    min-width: min-content;
    gap: 8px;
    min-height: 50px;
    padding: 4px 10px 4px 6px;
  }
  .tt-metahub-prog__level-star {
    width: 34px;
    height: 34px;
  }
  .tt-metahub-prog__xp {
    gap: 6px;
  }
  .tt-metahub-prog__xp-bar {
    min-width: 48px;
  }
  .tt-metahub-prog__counter {
    gap: 6px;
    min-height: 50px;
    padding: 6px 12px;
  }
  .tt-metahub-prog__col {
    flex-basis: 168px;
    width: 168px;
  }
  .tt-metahub-prog__card {
    width: calc(100% - 8px);
    padding: 8px 8px 10px;
  }
  .tt-metahub-prog__action {
    width: calc(100% - 8px);
  }
  .tt-metahub-prog__claim.tt-btn {
    padding: 8px 6px;
    gap: 4px;
  }
  .tt-metahub-prog__status {
    padding: 8px 4px;
    gap: 4px;
  }
}

@container (max-width: 460px) {
  .tt-metahub-prog__head {
    padding: 6px 8px;
  }
  .tt-metahub-prog__level {
    gap: 6px;
    padding: 4px 8px 4px 5px;
  }
  .tt-metahub-prog__xp-bar {
    min-width: 32px;
  }
  .tt-metahub-prog__col {
    flex-basis: 152px;
    width: 152px;
  }
  .tt-metahub-prog__card {
    width: calc(100% - 6px);
    padding: 6px 6px 8px;
  }
  .tt-metahub-prog__card-level {
    padding: 3px 6px;
    font-size: 20px;
  }
  .tt-metahub-prog__card-icon {
    width: 88px;
    height: 88px;
  }
  .tt-metahub-prog__card-value {
    font-size: 28px;
  }
  .tt-metahub-prog__action {
    width: calc(100% - 6px);
  }
  .tt-metahub-prog__claim.tt-btn {
    padding: 6px 5px;
    gap: 4px;
    font-size: 20px;
  }
  .tt-metahub-prog__status {
    padding: 6px 4px;
    gap: 4px;
    font-size: 20px;
  }
  .tt-metahub-prog__status svg {
    width: 18px;
    height: 18px;
  }
}

@container (max-width: 330px) {
  .tt-metahub-prog__head {
    padding: 6px 8px;
    gap: 6px;
  }
  .tt-metahub-prog__level {
    flex: 0 1 auto;
    gap: 4px;
    padding: 4px;
  }
  .tt-metahub-prog__level-star {
    width: 24px;
    height: 24px;
  }
  .tt-metahub-prog__xp {
    display: none;
  }
  .tt-metahub-prog__counter {
    padding: 4px 6px;
    min-height: 44px;
    white-space: normal;
    line-height: 1.1;
  }
  .tt-metahub-prog__counter-icon {
    display: none;
  }
  .tt-metahub-prog__col {
    flex-basis: 136px;
    width: 136px;
  }
  .tt-metahub-prog__card {
    width: calc(100% - 4px);
    padding-left: 4px;
    padding-right: 4px;
  }
  .tt-metahub-prog__card-top {
    gap: 4px;
  }
  .tt-metahub-prog__card-level {
    padding: 2px 4px;
    font-size: 20px;
  }
  .tt-metahub-prog__stamp {
    width: 26px;
    height: 26px;
  }
  .tt-metahub-prog__card-icon {
    width: 88px;
    height: 88px;
  }
  .tt-metahub-prog__card-value {
    font-size: 28px;
  }
  .tt-metahub-prog__action {
    width: calc(100% - 4px);
  }
  .tt-metahub-prog__claim.tt-btn {
    padding: 6px 4px;
    font-size: 20px;
  }
  .tt-metahub-prog__claim.tt-btn .tt-btn__icon {
    display: none;
  }
  .tt-metahub-prog__status {
    padding: 4px;
    gap: 4px;
    font-size: 20px;
  }
  .tt-metahub-prog__status svg {
    display: none;
  }
}

/* --- Низкий ландшафт и невысокие экраны (до 560px) ------------------------ */

@media (max-height: 560px) {
  .tt-metahub-prog {
    gap: 4px;
  }
  .tt-metahub-prog__head {
    padding: 2px 6px;
    gap: 6px;
  }
  .tt-metahub-prog__level {
    flex: 1 1 auto;
    min-height: 40px;
    gap: 4px;
    padding: 2px 8px 2px 4px;
    border-radius: 10px;
  }
  .tt-metahub-prog__level-star {
    width: 26px;
    height: 26px;
  }
  .tt-metahub-prog__level-num {
    font-size: 28px;
    letter-spacing: 0.01em;
  }
  .tt-metahub-prog__xp {
    gap: 4px;
  }
  .tt-metahub-prog__xp-bar {
    flex: 0 0 36px;
    width: 36px;
    min-width: 0;
    max-width: none;
    height: 10px;
    border-radius: 6px;
  }
  .tt-metahub-prog__xp-text {
    display: none;
    font-size: 16px;
  }
  .tt-metahub-prog__counter {
    min-height: 40px;
    padding: 4px 6px;
    gap: 4px;
    border-radius: 10px;
    font-size: 20px;
  }
  .tt-metahub-prog__counter-icon {
    width: 18px;
    height: 18px;
  }
  .tt-metahub-prog__scroll {
    padding: 2px 4px max(12px, env(safe-area-inset-bottom, 0px));
  }
  .tt-metahub-prog__col {
    gap: 3px;
    flex-basis: clamp(156px, 22cqw, 196px);
    width: clamp(156px, 22cqw, 196px);
  }
  .tt-metahub-prog__card {
    width: calc(100% - 8px);
    min-height: 148px;
    gap: 2px;
    padding: 3px 6px 5px;
    border-radius: 12px;
    box-shadow:
      0 6px 14px rgba(2, 6, 23, 0.36),
      inset 0 1px 0 rgba(255, 255, 255, 0.08);
  }
  .tt-metahub-prog__card.is-available {
    box-shadow:
      0 0 0 3px #fde047,
      0 6px 14px rgba(2, 6, 23, 0.42),
      0 0 14px rgba(253, 224, 71, 0.24),
      inset 0 1px 0 rgba(255, 255, 255, 0.1);
    animation: none;
  }
  .tt-metahub-prog__card.is-claimed,
  .tt-metahub-prog__card.is-locked {
    box-shadow:
      0 5px 12px rgba(2, 6, 23, 0.3),
      inset 0 1px 0 rgba(255, 255, 255, 0.05);
  }
  .tt-metahub-prog__card-top {
    position: absolute;
    top: 4px;
    left: 6px;
    right: 6px;
    min-height: 0;
    z-index: 2;
  }
  .tt-metahub-prog__card-level {
    padding: 2px 6px;
    border-radius: 8px;
    font-size: 20px;
    line-height: 1;
  }
  .tt-metahub-prog__stamp {
    width: 24px;
    height: 24px;
    border-radius: 8px;
  }
  .tt-metahub-prog__stamp svg {
    width: 70%;
    height: 70%;
  }
  .tt-metahub-prog__card-body {
    gap: 2px;
    justify-content: center;
    padding-top: 20px;
  }
  .tt-metahub-prog__card-icon {
    width: clamp(88px, 20vh, 126px);
    height: clamp(88px, 20vh, 126px);
    border-radius: 12px;
  }
  .tt-metahub-prog__card-value {
    font-size: 28px;
    line-height: 1;
  }
  .tt-metahub-prog__rail {
    height: clamp(36px, 8vh, 56px);
  }
  .tt-metahub-prog__line {
    height: clamp(10px, 1.6vh, 14px);
  }
  .tt-metahub-prog__node {
    width: clamp(32px, 7.4vh, 56px);
    height: clamp(32px, 7.4vh, 56px);
  }
  .tt-metahub-prog__node-num {
    font-size: clamp(20px, 2.8vh, 24px);
  }
  .tt-metahub-prog__action {
    width: calc(100% - 8px);
    min-height: 58px;
  }
  .tt-metahub-prog__claim.tt-btn {
    height: 58px;
    min-height: 58px;
    padding: 6px 8px;
    gap: 4px;
    border-radius: 12px;
    font-size: 20px;
  }
  .tt-metahub-prog__status {
    height: 58px;
    min-height: 58px;
    padding: 6px 6px;
    gap: 4px;
    border-radius: 12px;
    font-size: 20px;
  }
  .tt-metahub-prog__status svg {
    width: 20px;
    height: 20px;
  }
}

/* --- Очень низкий ландшафт (844x280): вся колонка помещается в экран ------ */

@media (max-height: 460px) {
  .tt-metahub-prog {
    gap: 4px;
  }
  .tt-metahub-prog__head {
    min-height: 38px;
    padding: 2px 6px;
    gap: 4px;
  }
  .tt-metahub-prog__level {
    min-height: 38px;
    gap: 4px;
    padding: 1px 6px 1px 4px;
    border-radius: 10px;
  }
  .tt-metahub-prog__level-star {
    width: 24px;
    height: 24px;
  }
  .tt-metahub-prog__level-num {
    font-size: 22px;
    letter-spacing: 0.01em;
  }
  .tt-metahub-prog__xp-bar {
    flex: 0 0 30px;
    width: 30px;
    height: 8px;
  }
  .tt-metahub-prog__xp-text {
    display: none;
  }
  .tt-metahub-prog__counter {
    min-height: 38px;
    padding: 3px 6px;
    gap: 4px;
    border-radius: 10px;
    font-size: 16px;
  }
  .tt-metahub-prog__counter-icon {
    width: 16px;
    height: 16px;
  }
  .tt-metahub-prog__scroll {
    padding: 0 4px max(12px, env(safe-area-inset-bottom, 0px));
  }
  .tt-metahub-prog__col {
    gap: 2px;
    flex-basis: clamp(144px, 22cqw, 196px);
    width: clamp(144px, 22cqw, 196px);
  }
  .tt-metahub-prog__card {
    width: calc(100% - 6px);
    min-height: 78px;
    gap: 1px;
    padding: 2px 5px 3px;
    border-radius: 10px;
    box-shadow:
      0 4px 10px rgba(2, 6, 23, 0.34),
      inset 0 1px 0 rgba(255, 255, 255, 0.08);
  }
  .tt-metahub-prog__card.is-available {
    box-shadow:
      0 0 0 2px #fde047,
      0 4px 10px rgba(2, 6, 23, 0.4),
      inset 0 1px 0 rgba(255, 255, 255, 0.1);
  }
  .tt-metahub-prog__card-top {
    top: 2px;
    left: 4px;
    right: 4px;
  }
  .tt-metahub-prog__card-level {
    padding: 1px 4px;
    border-radius: 6px;
    font-size: 16px;
    line-height: 1.05;
  }
  .tt-metahub-prog__stamp {
    width: 20px;
    height: 20px;
    border-radius: 6px;
  }
  .tt-metahub-prog__card-body {
    gap: 0;
    padding-top: 17px;
  }
  .tt-metahub-prog__card-icon {
    width: clamp(36px, 13vh, 48px);
    height: clamp(36px, 13vh, 48px);
    border-radius: 10px;
    filter: drop-shadow(0 4px 5px rgba(2, 6, 23, 0.42));
  }
  .tt-metahub-prog__card-value {
    font-size: 18px;
    line-height: 1.05;
  }
  .tt-metahub-prog__rail {
    height: 26px;
  }
  .tt-metahub-prog__line {
    height: 8px;
  }
  .tt-metahub-prog__node {
    width: 24px;
    height: 24px;
  }
  .tt-metahub-prog__node-num {
    font-size: 16px;
  }
  .tt-metahub-prog__action {
    width: calc(100% - 6px);
    min-height: 42px;
  }
  .tt-metahub-prog__claim.tt-btn {
    height: 42px;
    min-height: 42px;
    padding: 4px 6px;
    gap: 3px;
    border-radius: 10px;
    font-size: 16px;
  }
  .tt-metahub-prog__status {
    height: 42px;
    min-height: 42px;
    padding: 4px;
    gap: 4px;
    border-radius: 10px;
    font-size: 16px;
  }
  .tt-metahub-prog__status svg {
    width: 16px;
    height: 16px;
  }
}

/* --- Десктоп: крупнее карточки и подписи ---------------------------------- */

@media (min-width: 1280px) and (min-height: 720px) {
  .tt-metahub-prog {
    gap: 14px;
  }
  .tt-metahub-prog__col {
    flex-basis: clamp(196px, 22cqw, 244px);
    width: clamp(196px, 22cqw, 244px);
  }
  .tt-metahub-prog__card {
    padding: 12px 12px 14px;
  }
  .tt-metahub-prog__card-icon {
    width: clamp(112px, 18vh, 130px);
    height: clamp(112px, 18vh, 130px);
  }
  .tt-metahub-prog__card-value {
    font-size: 34px;
  }
  .tt-metahub-prog__claim.tt-btn {
    height: 66px;
    min-height: 66px;
    font-size: 24px;
  }
  .tt-metahub-prog__status {
    height: 66px;
    min-height: 66px;
    font-size: 22px;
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
    if (reward?.kind === 'chest') {
      ctx.toast(
        tr(`Сундук за уровень ${level} получен!`, `Chest for level ${level} received!`),
      );
      ctx.openPendingChest();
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
