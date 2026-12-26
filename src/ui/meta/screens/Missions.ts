// Экран «Миссии и календарь» (S7): ежедневные миссии с рероллом/клеймом наград,
// бонусный сундук 3/3 и 7-дневный календарь входа. Чистый DOM/CSS/SVG поверх
// HTML-меню; живёт на подписке MetaStore, таймер смены дня очищается в destroy().

import {
  cancelCurrencyFlies,
  clear,
  createButton3D,
  createCurrencyPill,
  el,
  formatNumber,
  icon,
  playCurrencyFly,
} from '../index';
import type {
  Button3DHandle,
  CurrencyKind,
  CurrencyPillHandle,
  CurrencyPoint,
  IconName,
} from '../index';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import {
  CHESTS,
  LOGIN_CALENDAR_DAYS,
  getAvatarDef,
  getBoosterDef,
  getCalendarReward,
  getMetaWeapon,
  getTankConfig,
} from '../../../meta/config/index.ts';
import type { CalendarReward } from '../../../meta/config/index.ts';
import { getLoginCalendarState } from '../../../meta/logic/loginCalendar.ts';
import type { LoginCalendarState } from '../../../meta/logic/loginCalendar.ts';
import { DAILY_MISSIONS_COUNT, isDailyBonusReady } from '../../../meta/logic/missions.ts';
import type { DailyMissionStatus } from '../../../meta/logic/missions.ts';
import { getDailyMissionsSummary } from '../../../meta/logic/selectors.ts';
import { DAILY_BONUS_CHEST_REWARD, getDailyMissionTemplate } from '../../../meta/missionsConfig.ts';
import type { MissionCategory } from '../../../meta/missionsConfig.ts';
import type { DailyMissionState, GameProgress, LootCard } from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';

const STYLE_ID = 'tt-s7-missions-styles';
const BACK_SCREEN = 'hub';

// Угловатая геометрическая иконка реролла (две прямые стрелки) вместо юникод-символа.
const REROLL_ICON_SVG = `
<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path d="M4 5h9V2l7 5-7 5V9H4z" fill="currentColor"/>
  <path d="M20 19h-9v3l-7-5 7-5v3h9z" fill="currentColor"/>
</svg>`;
const TIME_REFRESH_INTERVAL_MS = 30_000;
const PERCENT_MAX = 100;
const MIN_TARGET = 1;
const CHEST_ICON_SIZE = 48;
const MISSION_ICON_SIZE = 64;
const REWARD_ICON_SIZE = 34;
const CALENDAR_ICON_SIZE = 56;
const CALENDAR_LOCK_ICON_SIZE = 18;
const CALENDAR_CHECK_ICON_SIZE = 44;
const CALENDAR_VALUE_ICON_SIZE = 24;
const CHIP_ICON_SIZE = 22;
const COUNT_ICON_SIZE = 22;
const STATE_ICON_SIZE = 24;
const CALENDAR_LOOT_ICON_SIZE = 20;
const WIDE_CALENDAR_DAY = 7;
const CURRENCY_KINDS: readonly CurrencyKind[] = ['coins', 'parts', 'gems'];
const FLY_ICON_COUNT_SINGLE = 6;
const FLY_ICON_COUNT_MULTI = 5;
const FLY_ICON_COUNT_MAX = 8;
const FLY_ICON_BIG_DELTA = 300;

const CATEGORY_META: Readonly<
  Record<MissionCategory, { labelRu: string; labelEn: string; icon: IconName }>
> = {
  A: { labelRu: 'Лёгкая', labelEn: 'Easy', icon: 'star' },
  B: { labelRu: 'Средняя', labelEn: 'Medium', icon: 'fire' },
  C: { labelRu: 'Сложная', labelEn: 'Hard', icon: 'skull' },
};

function getCategoryMeta(category: MissionCategory): { label: string; icon: IconName } {
  const meta = CATEGORY_META[category];
  return { label: tr(meta.labelRu, meta.labelEn), icon: meta.icon };
}

const MISSION_STATUS_LABEL: Readonly<
  Record<DailyMissionStatus, { ru: string; en: string }>
> = {
  active: { ru: 'В процессе', en: 'In progress' },
  completed: { ru: 'Готово к получению', en: 'Ready to claim' },
  claimed: { ru: 'Получено', en: 'Claimed' },
};

function getMissionStatusLabel(status: DailyMissionStatus): string {
  const label = MISSION_STATUS_LABEL[status];
  return tr(label.ru, label.en);
}

type RewardChipKey = 'coins' | 'parts' | 'gems' | 'xp';

interface RewardChipMeta {
  key: RewardChipKey;
  icon: IconName;
  titleRu: string;
  titleEn: string;
  suffix: string;
}

const REWARD_CHIP_META: readonly RewardChipMeta[] = [
  { key: 'coins', icon: 'coin', titleRu: 'Монеты', titleEn: 'Coins', suffix: '' },
  { key: 'parts', icon: 'parts', titleRu: 'Шестерёнки', titleEn: 'Gears', suffix: '' },
  { key: 'gems', icon: 'gem', titleRu: 'Кристаллы', titleEn: 'Gems', suffix: '' },
  { key: 'xp', icon: 'star', titleRu: 'Опыт', titleEn: 'XP', suffix: ' XP' },
];

const MISSIONS_CSS = `
.tt-mis-screen { color: #ffffff; text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45); }
.tt-mis-screen .tt-card { border-radius: 12px; }
.tt-mis-screen .tt-panel {
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
}
.tt-mis-screen .tt-btn { color: #ffffff; text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45); }
.tt-mis-screen .tt-btn--sm { border-radius: 10px; }
.tt-mis-screen .tt-btn--md { border-radius: 12px; }
.tt-mis-screen .tt-btn--neutral {
  border: none;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.85);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
}
.tt-mis-screen .tt-btn--neutral:hover:not(:disabled) { filter: brightness(1.12); }
.tt-mis-screen .tt-btn--neutral:active:not(:disabled) {
  transform: translateY(2px);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
}
.tt-mis-screen .tt-progress { border-radius: 12px; }
.tt-mis-screen .tt-progress__fill { border-radius: 12px; }

/* --- Верхняя панель ------------------------------------------------------- */

.tt-mis-screen .tt-mis-topbar { gap: 8px; }
.tt-mis-screen .tt-mis-topbar .tt-currency-pill {
  border: none;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.78);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
  color: #ffffff;
}
.tt-mis-screen .tt-mis-topbar .tt-currency-pill__value {
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-mis-screen .tt-mis-topbar__left { flex: 0 1 auto; }
.tt-mis-screen .tt-mis-topbar__right { margin-left: auto; flex: 0 0 auto; }
.tt-mis-screen .tt-mis-title {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(20px, 2.6vw, 28px);
  font-weight: 900;
  letter-spacing: 0.04em;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* --- Каркас: сетка на всю высоту экрана ----------------------------------- */

.tt-mis-screen .tt-mis-scroll {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  padding-right: 2px;
  padding-bottom: max(12px, env(safe-area-inset-bottom, 0px));
  touch-action: pan-y;
}
.tt-mis-screen .tt-mis-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  align-items: stretch;
  gap: 12px;
  flex: 1 0 auto;
  width: 100%;
  min-width: 0;
  min-height: 0;
}
.tt-mis-screen .tt-mis-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  min-height: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  box-shadow:
    0 10px 24px rgba(2, 6, 23, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.tt-mis-screen .tt-mis-sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-mis-screen .tt-mis-sec-title {
  margin: 0;
  color: #ffffff;
  font-size: 22px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-mis-screen .tt-mis-count {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  padding: 4px 12px;
  border: 0;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.78);
  color: #ffffff;
  font-size: 20px;
  font-weight: 900;
  line-height: 1.1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.tt-mis-screen .tt-mis-count .tt-icon { display: block; width: 22px; height: 22px; }
.tt-mis-screen .tt-mis-count.is-ready {
  background: rgba(120, 80, 10, 0.7);
  color: #ffffff;
  box-shadow: 0 0 12px rgba(253, 224, 71, 0.28);
}

.tt-mis-screen .tt-mis-missions__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

/* --- Награды-чипы --------------------------------------------------------- */

.tt-mis-screen .tt-mis-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px 2px 4px;
  border: 0;
  border-radius: 8px;
  color: #ffffff;
  font-size: 20px;
  font-weight: 900;
  line-height: 1.1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-mis-screen .tt-mis-chip svg { display: block; width: 22px; height: 22px; }
.tt-mis-screen .tt-mis-chip--coins { background: rgba(120, 80, 10, 0.65); color: #ffffff; }
.tt-mis-screen .tt-mis-chip--parts { background: rgba(51, 65, 85, 0.85); color: #ffffff; }
.tt-mis-screen .tt-mis-chip--gems { background: rgba(157, 23, 77, 0.65); color: #ffffff; }
.tt-mis-screen .tt-mis-chip--xp { background: rgba(120, 80, 10, 0.65); color: #ffffff; }

/* --- Бонусный сундук 3/3 --------------------------------------------------- */

.tt-mis-screen .tt-mis-bonus {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  min-width: 0;
  padding: 8px 12px;
  border-radius: 12px;
  background:
    linear-gradient(180deg, rgba(251, 191, 36, 0.12), rgba(255, 255, 255, 0.02)),
    rgba(15, 23, 42, 0.85);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.1),
    0 4px 10px rgba(2, 6, 23, 0.3);
}
.tt-mis-screen .tt-mis-bonus.is-ready {
  animation: tt-mis-ready-pulse 1.5s ease-in-out infinite;
}
.tt-mis-screen .tt-mis-bonus.is-claimed {
  background: rgba(30, 41, 59, 0.82);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}
.tt-mis-screen .tt-mis-bonus__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 64px;
  height: 64px;
  border: 0;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.75);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}
.tt-mis-screen .tt-mis-bonus__icon svg { display: block; width: 48px; height: 48px; }
.tt-mis-screen .tt-mis-bonus__main {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-mis-screen .tt-mis-bonus__head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.tt-mis-screen .tt-mis-bonus__title {
  margin: 0;
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  white-space: nowrap;
}
.tt-mis-screen .tt-mis-bonus__rewards {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.tt-mis-screen .tt-mis-bonus__progress {
  position: relative;
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  height: 18px;
  min-width: 0;
}
.tt-mis-screen .tt-mis-bonus__progress .tt-progress {
  flex: 1 1 auto;
  min-width: 40px;
  height: 18px;
  border-radius: 9px;
}
.tt-mis-screen .tt-mis-bonus__progress .tt-progress__fill { border-radius: 9px; }
.tt-mis-screen .tt-mis-bonus__label {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 16px;
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
  pointer-events: none;
}
.tt-mis-screen .tt-mis-bonus__action {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
}
.tt-mis-screen .tt-mis-bonus__action .tt-btn {
  min-height: 58px;
  padding: 10px 18px;
  border-radius: 12px;
  font-size: 20px;
  letter-spacing: 0.03em;
}

/* --- Ежедневные миссии ---------------------------------------------------- */

.tt-mis-screen .tt-mis-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}
.tt-mis-screen .tt-mis-empty {
  margin: 0;
  padding: 18px 10px;
  border: 0;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.78);
  color: #ffffff;
  font-size: 20px;
  font-weight: 700;
  text-align: center;
}
.tt-mis-screen .tt-mis-mission {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1 1 0;
  min-width: 0;
  padding: 8px 12px;
  border: 2px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  box-shadow:
    0 6px 14px rgba(2, 6, 23, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.tt-mis-screen .tt-mis-mission.is-completed {
  border-color: rgba(163, 230, 53, 0.6);
  box-shadow:
    0 0 0 2px rgba(163, 230, 53, 0.18),
    0 8px 18px rgba(2, 6, 23, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
}
.tt-mis-screen .tt-mis-mission.is-claimed {
  border-color: rgba(255, 255, 255, 0.06);
  background: rgba(15, 23, 42, 0.72);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}
.tt-mis-screen .tt-mis-mission__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 68px;
  height: 68px;
  border: 0;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.78);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 3px 8px rgba(2, 6, 23, 0.35);
}
.tt-mis-screen .tt-mis-mission__icon svg { display: block; width: 64px; height: 64px; }
.tt-mis-screen .tt-mis-mission--a .tt-mis-mission__icon {
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 0 0 3px rgba(163, 230, 53, 0.4);
}
.tt-mis-screen .tt-mis-mission--b .tt-mis-mission__icon {
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 0 0 3px rgba(251, 191, 36, 0.4);
}
.tt-mis-screen .tt-mis-mission--c .tt-mis-mission__icon {
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 0 0 3px rgba(248, 113, 113, 0.45);
}
.tt-mis-screen .tt-mis-mission.is-claimed .tt-mis-mission__icon {
  filter: saturate(0.6) brightness(0.85);
}
.tt-mis-screen .tt-mis-mission__main {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-mis-screen .tt-mis-mission.is-claimed .tt-mis-mission__main { opacity: 0.65; }
.tt-mis-screen .tt-mis-mission__title {
  margin: 0;
  color: #ffffff;
  font-size: 22px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  overflow-wrap: anywhere;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-mis-screen .tt-mis-mission__bar {
  position: relative;
  width: 100%;
  min-width: 0;
}
.tt-mis-screen .tt-mis-mission__bar .tt-progress {
  height: 24px;
  border-radius: 12px;
}
.tt-mis-screen .tt-mis-mission__bar .tt-progress__fill { border-radius: 12px; }
.tt-mis-screen .tt-mis-mission__count {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 20px;
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  text-shadow:
    0 1px 2px rgba(0, 0, 0, 0.85),
    0 0 4px rgba(0, 0, 0, 0.7);
  pointer-events: none;
}
.tt-mis-screen .tt-mis-mission__side {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-mis-screen .tt-mis-mission__reward {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  padding: 4px 10px 4px 6px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.72);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.tt-mis-screen .tt-mis-mission__reward svg { display: block; width: 34px; height: 34px; }
.tt-mis-screen .tt-mis-mission__reward-value {
  color: #ffffff;
  font-size: 30px;
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-mis-screen .tt-mis-mission__action {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex: 0 0 auto;
}
.tt-mis-screen .tt-mis-mission__action .tt-btn {
  min-width: 168px;
  min-height: 62px;
  padding: 10px 18px;
  border-radius: 12px;
  font-size: 22px;
  letter-spacing: 0.03em;
}
.tt-mis-screen .tt-mis-mission__action .tt-btn__icon svg { width: 24px; height: 24px; }

.tt-mis-screen .tt-mis-reroll {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  width: 56px;
  height: 56px;
  min-height: 56px;
  margin: 0;
  padding: 0;
  border: 2px solid rgba(56, 189, 248, 0.55);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.88);
  color: #ffffff;
  box-shadow:
    0 4px 0 #0b1220,
    0 6px 12px rgba(2, 6, 23, 0.35);
  cursor: pointer;
  transition:
    transform 0.08s ease,
    box-shadow 0.08s ease,
    filter 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-mis-screen .tt-mis-reroll__symbol {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  line-height: 1;
}
.tt-mis-screen .tt-mis-reroll__symbol svg { display: block; width: 100%; height: 100%; }
.tt-mis-screen .tt-mis-reroll:hover:not(:disabled) { filter: brightness(1.18); }
.tt-mis-screen .tt-mis-reroll:active:not(:disabled) {
  transform: translateY(2px);
  box-shadow:
    0 2px 0 #0b1220,
    0 4px 8px rgba(2, 6, 23, 0.35);
}
.tt-mis-screen .tt-mis-reroll:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; }
.tt-mis-screen .tt-mis-reroll:disabled {
  cursor: not-allowed;
  opacity: 0.42;
  filter: grayscale(0.85) brightness(0.8);
  border-color: rgba(148, 163, 184, 0.35);
  transform: translateY(2px);
  box-shadow: 0 2px 0 #0b1220;
}
.tt-mis-screen .tt-mis-done {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 58px;
  padding: 10px 18px;
  border: 0;
  border-radius: 12px;
  background: rgba(63, 98, 18, 0.55);
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}
.tt-mis-screen .tt-mis-done svg { display: block; width: 24px; height: 24px; }

/* --- Календарь 7 дней ------------------------------------------------------ */

.tt-mis-screen .tt-mis-cal-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 10px;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}
.tt-mis-screen .tt-mis-cal-day {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  min-height: 114px;
  margin: 0;
  padding: 6px;
  border: 2px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: 16px;
  text-align: center;
  box-shadow:
    0 4px 10px rgba(2, 6, 23, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition:
    transform 0.08s ease,
    filter 0.12s ease,
    border-color 0.12s ease,
    box-shadow 0.12s ease;
}
.tt-mis-screen .tt-mis-cal-day--wide { grid-column: span 2; }
.tt-mis-screen button.tt-mis-cal-day {
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-mis-screen button.tt-mis-cal-day:hover { filter: brightness(1.1); }
.tt-mis-screen button.tt-mis-cal-day:active { transform: translateY(2px); }
.tt-mis-screen .tt-mis-cal-day:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; }
.tt-mis-screen .tt-mis-cal-day.is-claimed {
  border-color: rgba(74, 222, 128, 0.45);
  background: rgba(15, 23, 42, 0.78);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}
.tt-mis-screen .tt-mis-cal-day.is-claimed.is-today { border-color: rgba(74, 222, 128, 0.7); }
.tt-mis-screen .tt-mis-cal-day.is-available {
  border-color: #22c55e;
  background: linear-gradient(180deg, rgba(34, 197, 94, 0.24), rgba(30, 41, 59, 0.95));
  animation: tt-mis-ready-pulse 1.5s ease-in-out infinite;
}
.tt-mis-screen .tt-mis-cal-day.is-future {
  border-color: rgba(148, 163, 184, 0.22);
  background: rgba(15, 23, 42, 0.78);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}
.tt-mis-screen .tt-mis-cal-day__num {
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}
.tt-mis-screen .tt-mis-cal-day.is-future .tt-mis-cal-day__num { color: #cbd5e1; }
.tt-mis-screen .tt-mis-cal-day__icon {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
}
.tt-mis-screen .tt-mis-cal-day__icon > svg { display: block; width: 56px; height: 56px; }
.tt-mis-screen .tt-mis-cal-day.is-future .tt-mis-cal-day__icon > svg {
  opacity: 0.8;
  filter: saturate(0.15) brightness(0.75);
}
.tt-mis-screen .tt-mis-cal-day.is-claimed .tt-mis-cal-day__icon > svg {
  opacity: 0.85;
  filter: saturate(0.5) brightness(0.85);
}
.tt-mis-screen .tt-mis-cal-day__lock {
  position: absolute;
  right: -4px;
  bottom: -4px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: #0f172a;
  border: 2px solid rgba(148, 163, 184, 0.5);
  color: #cbd5e1;
  box-shadow: 0 2px 4px rgba(2, 6, 23, 0.45);
}
.tt-mis-screen .tt-mis-cal-day__lock svg { display: block; width: 18px; height: 18px; }
.tt-mis-screen .tt-mis-cal-day__check {
  position: absolute;
  inset: -2px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.72);
  color: #4ade80;
  filter: drop-shadow(0 2px 0 rgba(0, 0, 0, 0.45));
}
.tt-mis-screen .tt-mis-cal-day__check svg { display: block; width: 44px; height: 44px; color: #4ade80; }
.tt-mis-screen .tt-mis-cal-day__value {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: #ffffff;
  font-size: 32px;
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-mis-screen .tt-mis-cal-day__value svg { display: block; flex: 0 0 auto; width: 24px; height: 24px; }
.tt-mis-screen .tt-mis-cal-day.is-future .tt-mis-cal-day__value { color: #cbd5e1; }
.tt-mis-screen .tt-mis-cal-day.is-claimed .tt-mis-cal-day__value { color: #dcfce7; }

.tt-mis-screen .tt-mis-cal-result {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 0 0 auto;
  min-width: 0;
  padding: 6px 10px;
  border-radius: 12px;
  background: rgba(63, 98, 18, 0.35);
  color: #ffffff;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.25;
}
.tt-mis-screen .tt-mis-cal-result[hidden] { display: none; }
.tt-mis-screen .tt-mis-cal-result__title {
  color: #ffffff;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}
.tt-mis-screen .tt-mis-cal-result__list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.tt-mis-screen .tt-mis-cal-result__item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px 2px 4px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.6);
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.2;
}
.tt-mis-screen .tt-mis-cal-result__item svg { display: block; width: 20px; height: 20px; }

.tt-mis-screen .tt-mis-cal-footer {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-mis-screen .tt-mis-cal-status {
  margin: 0;
  color: #e2e8f0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.25;
}
.tt-mis-screen .tt-mis-cal-status.is-warning { color: #fde047; }
.tt-mis-screen .tt-mis-cal-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tt-mis-screen .tt-mis-cal-actions .tt-btn {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 62px;
  padding: 10px 20px;
  border-radius: 12px;
  font-size: 22px;
  letter-spacing: 0.03em;
}
.tt-mis-screen .tt-mis-cal-actions .tt-btn__icon svg { width: 24px; height: 24px; }

@keyframes tt-mis-ready-pulse {
  0%, 100% {
    box-shadow:
      0 0 0 0 rgba(74, 222, 128, 0.5),
      0 6px 14px rgba(2, 6, 23, 0.4),
      inset 0 1px 0 rgba(255, 255, 255, 0.12);
  }
  50% {
    box-shadow:
      0 0 0 7px rgba(74, 222, 128, 0),
      0 6px 14px rgba(2, 6, 23, 0.4),
      inset 0 1px 0 rgba(255, 255, 255, 0.12);
  }
}

/* --- Узкий портрет / планшет: одна колонка со скроллом --------------------- */

@media (max-width: 780px) and (min-height: 501px), (max-width: 680px) {
  .tt-mis-screen .tt-mis-grid { grid-template-columns: minmax(0, 1fr); }
  .tt-mis-screen .tt-mis-missions__body { flex: 0 0 auto; }
  .tt-mis-screen .tt-mis-list { flex: 0 0 auto; }
  .tt-mis-screen .tt-mis-mission { flex: 0 0 auto; min-height: 96px; }
  .tt-mis-screen .tt-mis-cal-grid {
    flex: 0 0 auto;
    grid-template-rows: none;
    grid-auto-rows: minmax(116px, auto);
  }
  .tt-mis-screen .tt-mis-cal-day { min-height: 116px; }
}

@media (max-width: 720px) {
  .tt-mis-screen .tt-mis-topbar__right .tt-currency-pill--parts { display: none; }
  .tt-mis-screen .tt-mis-title { font-size: 20px; }
}

@media (max-width: 720px) and (min-height: 501px) {
  .tt-mis-screen .tt-mis-bonus {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr);
    grid-template-areas:
      "icon main"
      "action action";
    align-items: center;
    gap: 8px 10px;
  }
  .tt-mis-screen .tt-mis-bonus__icon { grid-area: icon; }
  .tt-mis-screen .tt-mis-bonus__main { grid-area: main; }
  .tt-mis-screen .tt-mis-bonus__action { grid-area: action; width: 100%; }
  .tt-mis-screen .tt-mis-bonus__action .tt-btn { width: 100%; }
  .tt-mis-screen .tt-mis-mission {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-areas:
      "icon main"
      "side side";
    align-items: center;
    gap: 8px 10px;
  }
  .tt-mis-screen .tt-mis-mission__icon { grid-area: icon; }
  .tt-mis-screen .tt-mis-mission__main { grid-area: main; }
  .tt-mis-screen .tt-mis-mission__side { grid-area: side; width: 100%; justify-content: space-between; }
}

@media (max-width: 460px) and (min-height: 501px) {
  .tt-mis-screen .tt-mis-topbar__right { display: none; }
  .tt-mis-screen .tt-mis-title { font-size: 18px; }
  .tt-mis-screen .tt-mis-cal-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tt-mis-screen .tt-mis-cal-day--wide { grid-column: span 2; }
  .tt-mis-screen .tt-mis-sec-title { font-size: 20px; }
}

/* --- Низкий ландшафт (640x360, 844x390, 800x480) -------------------------- */

@media (max-height: 500px) {
  .tt-mis-screen .tt-mis-title { font-size: 18px; }
  .tt-mis-screen .tt-mis-grid { gap: 8px; }
  .tt-mis-screen .tt-mis-section { gap: 4px; padding: 6px 8px; }
  .tt-mis-screen .tt-mis-sec-title { font-size: 18px; }
  .tt-mis-screen .tt-mis-count { gap: 4px; padding: 2px 8px; font-size: 16px; }
  .tt-mis-screen .tt-mis-count .tt-icon { width: 18px; height: 18px; }
  .tt-mis-screen .tt-mis-missions__body { gap: 4px; }
  .tt-mis-screen .tt-mis-bonus { gap: 6px; padding: 2px 8px; }
  .tt-mis-screen .tt-mis-bonus__icon { width: 44px; height: 44px; border-radius: 10px; }
  .tt-mis-screen .tt-mis-bonus__icon svg { width: 34px; height: 34px; }
  .tt-mis-screen .tt-mis-bonus__main { gap: 2px; }
  .tt-mis-screen .tt-mis-bonus__head { gap: 4px; }
  .tt-mis-screen .tt-mis-bonus__title { font-size: 16px; }
  .tt-mis-screen .tt-mis-bonus__rewards { gap: 4px; }
  .tt-mis-screen .tt-mis-chip { gap: 3px; padding: 1px 6px 1px 3px; font-size: 16px; }
  .tt-mis-screen .tt-mis-chip svg { width: 18px; height: 18px; }
  .tt-mis-screen .tt-mis-bonus__progress { height: 16px; }
  .tt-mis-screen .tt-mis-bonus__progress .tt-progress { height: 16px; border-radius: 8px; }
  .tt-mis-screen .tt-mis-bonus__progress .tt-progress__fill { border-radius: 8px; }
  .tt-mis-screen .tt-mis-bonus__label { font-size: 16px; }
  .tt-mis-screen .tt-mis-bonus__action .tt-btn { min-height: 58px; padding: 8px 12px; font-size: 20px; gap: 6px; }
  .tt-mis-screen .tt-mis-bonus__action .tt-btn__icon svg { width: 20px; height: 20px; }
  .tt-mis-screen .tt-mis-list { gap: 4px; }
  .tt-mis-screen .tt-mis-mission { gap: 8px; padding: 3px 8px; }
  .tt-mis-screen .tt-mis-mission__icon { width: 52px; height: 52px; border-radius: 10px; }
  .tt-mis-screen .tt-mis-mission__icon svg { width: 48px; height: 48px; }
  .tt-mis-screen .tt-mis-mission__main { gap: 3px; }
  .tt-mis-screen .tt-mis-mission__title { font-size: 16px; line-height: 1.1; letter-spacing: 0.01em; }
  .tt-mis-screen .tt-mis-mission__bar .tt-progress { height: 20px; border-radius: 10px; }
  .tt-mis-screen .tt-mis-mission__bar .tt-progress__fill { border-radius: 10px; }
  .tt-mis-screen .tt-mis-mission__count { font-size: 16px; }
  .tt-mis-screen .tt-mis-mission__side { gap: 6px; }
  .tt-mis-screen .tt-mis-mission__reward { gap: 4px; padding: 2px 6px 2px 4px; border-radius: 8px; }
  .tt-mis-screen .tt-mis-mission__reward svg { width: 24px; height: 24px; }
  .tt-mis-screen .tt-mis-mission__reward-value { font-size: 22px; }
  .tt-mis-screen .tt-mis-mission__action .tt-btn {
    min-width: 0;
    min-height: 58px;
    padding: 8px 12px;
    font-size: 20px;
    gap: 6px;
  }
  .tt-mis-screen .tt-mis-mission__action .tt-btn__icon { display: none; }
  .tt-mis-screen .tt-mis-reroll { width: 52px; height: 52px; min-height: 52px; }
  .tt-mis-screen .tt-mis-reroll__symbol { width: 26px; height: 26px; }
  .tt-mis-screen .tt-mis-done { min-height: 58px; gap: 4px; padding: 6px 12px; font-size: 18px; }
  .tt-mis-screen .tt-mis-done svg { width: 20px; height: 20px; }
  .tt-mis-screen .tt-mis-cal-grid { gap: 4px; }
  .tt-mis-screen .tt-mis-cal-day { gap: 2px; min-height: 92px; padding: 4px; border-radius: 10px; }
  .tt-mis-screen .tt-mis-cal-day__num { font-size: 16px; letter-spacing: 0.02em; }
  .tt-mis-screen .tt-mis-cal-day__icon { width: 44px; height: 44px; }
  .tt-mis-screen .tt-mis-cal-day__icon > svg { width: 44px; height: 44px; }
  .tt-mis-screen .tt-mis-cal-day__value { gap: 3px; font-size: 26px; }
  .tt-mis-screen .tt-mis-cal-day__value svg { width: 20px; height: 20px; }
  .tt-mis-screen .tt-mis-cal-day__lock { right: -3px; bottom: -3px; width: 24px; height: 24px; border-radius: 7px; }
  .tt-mis-screen .tt-mis-cal-day__lock svg { width: 16px; height: 16px; }
  .tt-mis-screen .tt-mis-cal-day__check { inset: -2px; }
  .tt-mis-screen .tt-mis-cal-day__check svg { width: 36px; height: 36px; }
  .tt-mis-screen .tt-mis-cal-result { gap: 2px; padding: 4px 8px; font-size: 16px; }
  .tt-mis-screen .tt-mis-cal-result__title { font-size: 16px; }
  .tt-mis-screen .tt-mis-cal-result__item { padding: 1px 6px 1px 3px; font-size: 16px; }
  .tt-mis-screen .tt-mis-cal-result__item svg { width: 16px; height: 16px; }
  .tt-mis-screen .tt-mis-cal-footer { gap: 3px; }
  .tt-mis-screen .tt-mis-cal-status { font-size: 16px; line-height: 1.15; }
  .tt-mis-screen .tt-mis-cal-status:not(.is-warning) { display: none; }
  .tt-mis-screen .tt-mis-cal-actions .tt-btn { min-height: 58px; padding: 8px 14px; font-size: 20px; gap: 6px; }
  .tt-mis-screen .tt-mis-cal-actions .tt-btn__icon svg { width: 20px; height: 20px; }
}

/* --- Очень низкий ландшафт (844x280): ещё компактнее по вертикали --------- */

@media (max-height: 460px) {
  .tt-mis-screen .tt-mis-section { padding: 5px 7px; }
  .tt-mis-screen .tt-mis-mission { gap: 6px; padding: 2px 6px; border-radius: 10px; }
  .tt-mis-screen .tt-mis-mission__icon { width: 42px; height: 42px; }
  .tt-mis-screen .tt-mis-mission__icon svg { width: 38px; height: 38px; }
  .tt-mis-screen .tt-mis-mission__main { gap: 2px; }
  .tt-mis-screen .tt-mis-mission__bar .tt-progress { height: 16px; border-radius: 8px; }
  .tt-mis-screen .tt-mis-mission__bar .tt-progress__fill { border-radius: 8px; }
  .tt-mis-screen .tt-mis-mission__reward { padding: 1px 5px 1px 3px; }
  .tt-mis-screen .tt-mis-mission__reward svg { width: 20px; height: 20px; }
  .tt-mis-screen .tt-mis-mission__reward-value { font-size: 18px; }
  .tt-mis-screen .tt-mis-mission__action .tt-btn {
    min-height: 44px;
    padding: 5px 10px;
    font-size: 18px;
    gap: 4px;
  }
  .tt-mis-screen .tt-mis-reroll { width: 44px; height: 44px; min-height: 44px; border-radius: 10px; }
  .tt-mis-screen .tt-mis-reroll__symbol { width: 22px; height: 22px; }
  .tt-mis-screen .tt-mis-done { min-height: 44px; gap: 4px; padding: 5px 10px; font-size: 16px; border-radius: 10px; }
  .tt-mis-screen .tt-mis-bonus { padding: 2px 6px; gap: 5px; }
  .tt-mis-screen .tt-mis-bonus__icon { width: 36px; height: 36px; border-radius: 8px; }
  .tt-mis-screen .tt-mis-bonus__icon svg { width: 28px; height: 28px; }
  .tt-mis-screen .tt-mis-bonus__action .tt-btn { min-height: 44px; padding: 5px 10px; font-size: 18px; gap: 4px; }
  .tt-mis-screen .tt-mis-cal-day { gap: 1px; min-height: 74px; padding: 3px; }
  .tt-mis-screen .tt-mis-cal-day__icon { width: 36px; height: 36px; }
  .tt-mis-screen .tt-mis-cal-day__icon > svg { width: 36px; height: 36px; }
  .tt-mis-screen .tt-mis-cal-day__value { font-size: 22px; }
  .tt-mis-screen .tt-mis-cal-actions .tt-btn { min-height: 44px; padding: 5px 10px; font-size: 18px; gap: 4px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-mis-screen .tt-mis-bonus.is-ready,
  .tt-mis-screen .tt-mis-cal-day.is-available { animation: none; }
  .tt-mis-screen .tt-mis-cal-day,
  .tt-mis-screen .tt-mis-reroll { transition: none; }
}
`;

function ensureMissionsStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = MISSIONS_CSS;
  document.head.append(style);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, Math.floor(value)));
}

interface RewardAmounts {
  readonly coins?: number;
  readonly parts?: number;
  readonly gems?: number;
  readonly xp?: number;
}

function createRewardChips(reward: RewardAmounts): HTMLElement[] {
  const chips: HTMLElement[] = [];
  for (const meta of REWARD_CHIP_META) {
    const amount = reward[meta.key] ?? 0;
    if (!Number.isFinite(amount) || amount <= 0) {
      continue;
    }
    const text = `+${formatNumber(amount)}${meta.suffix}`;
    const title = `${tr(meta.titleRu, meta.titleEn)}: ${text}`;
    chips.push(
      el(
        'span',
        {
          className: `tt-mis-chip tt-mis-chip--${meta.key}`,
          attrs: { 'aria-label': title, title },
        },
        icon(meta.icon, CHIP_ICON_SIZE),
        el('span', { text }),
      ),
    );
  }
  return chips;
}

interface PrimaryRewardVisual {
  icon: IconName;
  text: string;
}

/** Главная награда миссии для крупного показа справа (монеты, затем детали/кристаллы/опыт). */
function getPrimaryRewardVisual(reward: RewardAmounts): PrimaryRewardVisual | null {
  for (const meta of REWARD_CHIP_META) {
    const amount = reward[meta.key] ?? 0;
    if (Number.isFinite(amount) && amount > 0) {
      return { icon: meta.icon, text: `+${formatNumber(amount)}${meta.suffix}` };
    }
  }
  return null;
}

interface CalendarTileVisual {
  icon: IconName;
  value: string;
  valueIcon: IconName | null;
}

/** Крупная иконка и цифра/значение плитки календаря без мелких подписей. */
function getCalendarTileVisual(reward: CalendarReward): CalendarTileVisual {
  if (reward.chest) {
    if (reward.gems && reward.gems > 0) {
      return { icon: 'chest', value: `+${formatNumber(reward.gems)}`, valueIcon: 'gem' };
    }
    return { icon: 'chest', value: 'x1', valueIcon: null };
  }
  if (reward.boosters && reward.boosters.length > 0) {
    return { icon: 'gift', value: `x${reward.boosters.length}`, valueIcon: null };
  }
  if (reward.coins) {
    return { icon: 'coin', value: formatNumber(reward.coins), valueIcon: null };
  }
  if (reward.parts) {
    return { icon: 'parts', value: formatNumber(reward.parts), valueIcon: null };
  }
  if (reward.gems) {
    return { icon: 'gem', value: formatNumber(reward.gems), valueIcon: null };
  }
  return { icon: 'gift', value: '', valueIcon: null };
}

function formatRewardAmount(
  amount: number,
  ruLabel: string,
  enSingular: string,
  enPlural: string,
): string {
  const value = formatNumber(amount);
  const ru = `+${value} ${ruLabel}`;
  const en = `+${value} ${amount === 1 ? enSingular : enPlural}`;
  return tr(ru, en);
}

function formatRewardParts(coins: number, parts: number, gems: number, xp: number): string {
  const items: string[] = [];
  if (Number.isFinite(coins) && coins > 0) {
    items.push(formatRewardAmount(coins, 'монет', 'coin', 'coins'));
  }
  if (Number.isFinite(parts) && parts > 0) {
    items.push(formatRewardAmount(parts, 'шестерёнок', 'gear', 'gears'));
  }
  if (Number.isFinite(gems) && gems > 0) {
    items.push(formatRewardAmount(gems, 'кристаллов', 'gem', 'gems'));
  }
  if (Number.isFinite(xp) && xp > 0) {
    items.push(`+${formatNumber(xp)} XP`);
  }
  return items.join(', ');
}

type CalendarDayStatus = 'claimed' | 'available' | 'future';

interface CalendarDayView {
  reward: CalendarReward;
  day: number;
  status: CalendarDayStatus;
  isToday: boolean;
  isClaimedToday: boolean;
}

interface CalendarView {
  calendarState: LoginCalendarState;
  days: CalendarDayView[];
  claimedCount: number;
  todayDay: number;
}

/**
 * Раскладывает семантику S1 по дням цикла:
 * - canClaim=true: dayToClaim доступен сегодня, дни 1..dayToClaim-1 уже получены
 *   (при dayToClaim=1 цикл начат заново / серия сброшена);
 * - canClaim=false: награда за сегодня уже получена, loginStreakDay — сегодняшний день,
 *   дни 1..lastDay получены, dayToClaim указывает следующий день (после 7 → снова 1).
 */
function buildCalendarView(progress: GameProgress, nowMs: number): CalendarView {
  const calendarState = getLoginCalendarState(progress, nowMs);
  const lastDay = clampInt(progress.meta.loginStreakDay, 1, LOGIN_CALENDAR_DAYS);
  const availableDay = calendarState.canClaim ? calendarState.dayToClaim : null;
  const claimedThrough = calendarState.canClaim ? calendarState.dayToClaim - 1 : lastDay;
  const claimedCount = clampInt(claimedThrough, 0, LOGIN_CALENDAR_DAYS);
  const todayDay = calendarState.canClaim ? calendarState.dayToClaim : lastDay;

  const days: CalendarDayView[] = calendarState.rewards.map((reward) => {
    const day = reward.day;
    let status: CalendarDayStatus;
    if (day <= claimedThrough) {
      status = 'claimed';
    } else if (availableDay === day) {
      status = 'available';
    } else {
      status = 'future';
    }
    const isClaimedToday = !calendarState.canClaim && day === lastDay;
    return {
      reward,
      day,
      status,
      isToday: availableDay === day || isClaimedToday,
      isClaimedToday,
    };
  });

  return { calendarState, days, claimedCount, todayDay };
}

function getCalendarSignature(view: CalendarView): string {
  const dayPart = view.days
    .map(
      (day) =>
        `${day.day}:${day.status}:${day.isToday ? 1 : 0}:${day.isClaimedToday ? 1 : 0}`,
    )
    .join(',');
  return `${view.calendarState.dayToClaim}|${view.calendarState.canClaim ? 1 : 0}|${view.calendarState.isStreakBroken ? 1 : 0}|${view.claimedCount}|${view.todayDay}|${dayPart}`;
}

function getCalendarHint(
  progress: GameProgress,
  view: CalendarView,
): { text: string; warning: boolean } {
  const { calendarState, claimedCount, todayDay } = view;
  const hasHistory = progress.meta.lastLoginClaimDate !== '';

  if (calendarState.isStreakBroken) {
    return {
      text: tr(
        'Вы пропустили день — серия прервана. Начните новый цикл с дня 1.',
        'You missed a day — your streak is broken. Start a new cycle from day 1.',
      ),
      warning: true,
    };
  }
  if (calendarState.canClaim) {
    if (calendarState.dayToClaim > 1) {
      return {
        text: tr(
          `Серия продолжается: сегодня доступен день ${calendarState.dayToClaim} из ${LOGIN_CALENDAR_DAYS}.`,
          `Streak continues: day ${calendarState.dayToClaim} of ${LOGIN_CALENDAR_DAYS} is available today.`,
        ),
        warning: false,
      };
    }
    if (hasHistory) {
      return {
        text: tr(
          `Новый ${LOGIN_CALENDAR_DAYS}-дневный цикл! Сегодня доступен день 1 из ${LOGIN_CALENDAR_DAYS}.`,
          `New ${LOGIN_CALENDAR_DAYS}-day cycle! Day 1 of ${LOGIN_CALENDAR_DAYS} is available today.`,
        ),
        warning: false,
      };
    }
    return {
      text: tr(
        `Заберите награду за день 1 и начните серию из ${LOGIN_CALENDAR_DAYS} дней!`,
        `Claim the day 1 reward and start a ${LOGIN_CALENDAR_DAYS}-day streak!`,
      ),
      warning: false,
    };
  }
  if (todayDay >= LOGIN_CALENDAR_DAYS) {
    return {
      text: tr(
        `Все ${LOGIN_CALENDAR_DAYS} дней цикла собраны! Завтра начнётся новый цикл с дня 1.`,
        `All ${LOGIN_CALENDAR_DAYS} days of the cycle collected! A new cycle starts tomorrow from day 1.`,
      ),
      warning: false,
    };
  }
  return {
    text: tr(
      `Награда за сегодня получена. Завтра — день ${calendarState.dayToClaim} (серия ${claimedCount}/${LOGIN_CALENDAR_DAYS}).`,
      `Today's reward has been claimed. Tomorrow is day ${calendarState.dayToClaim} (streak ${claimedCount}/${LOGIN_CALENDAR_DAYS}).`,
    ),
    warning: false,
  };
}

interface CalendarRewardBonus {
  icon: IconName;
  text: string;
  title: string;
}

interface CalendarRewardVisual {
  icon: IconName;
  label: string;
  bonus: CalendarRewardBonus | null;
  title: string;
}

function getCalendarRewardVisual(reward: CalendarReward): CalendarRewardVisual {
  let primaryIcon: IconName = 'gift';
  let label = reward.label;
  let bonus: CalendarRewardBonus | null = null;
  let title = reward.label;

  if (reward.chest) {
    primaryIcon = 'chest';
    label = CHESTS[reward.chest]?.name ?? reward.label;
    if (reward.gems && reward.gems > 0) {
      const gemsText = `+${formatNumber(reward.gems)}`;
      bonus = {
        icon: 'gem',
        text: gemsText,
        title: tr(`Кристаллы: ${gemsText}`, `Gems: ${gemsText}`),
      };
      title = tr(
        `${label} + ${formatNumber(reward.gems)} кристаллов`,
        `${label} + ${formatNumber(reward.gems)} ${reward.gems === 1 ? 'gem' : 'gems'}`,
      );
    } else {
      title = label;
    }
  } else if (reward.boosters && reward.boosters.length > 0) {
    primaryIcon = 'gift';
    const boosterNames = reward.boosters
      .map((boosterId) => getBoosterDef(boosterId)?.title ?? boosterId)
      .join(', ');
    title = boosterNames ? `${reward.label}: ${boosterNames}` : reward.label;
  } else if (reward.coins) {
    primaryIcon = 'coin';
  } else if (reward.parts) {
    primaryIcon = 'parts';
  } else if (reward.gems) {
    primaryIcon = 'gem';
  }

  return { icon: primaryIcon, label, bonus, title };
}

interface LootVisual {
  icon: IconName;
  text: string;
  title: string;
}

function describeLootCard(card: LootCard): LootVisual {
  switch (card.kind) {
    case 'coins': {
      const text = `+${formatNumber(card.amount)}`;
      return { icon: 'coin', text, title: tr(`Монеты: ${text}`, `Coins: ${text}`) };
    }
    case 'parts': {
      const text = `+${formatNumber(card.amount)}`;
      return { icon: 'parts', text, title: tr(`Шестерёнки: ${text}`, `Gears: ${text}`) };
    }
    case 'tank_cards': {
      const name = getTankConfig(card.tankId)?.name ?? card.tankId;
      const amount = formatNumber(card.amount);
      return {
        icon: 'tank',
        text: `${name} +${amount}`,
        title: tr(
          `Карточки танка «${name}»: +${amount}`,
          `Tank cards "${name}": +${amount}`,
        ),
      };
    }
    case 'weapon_cards': {
      const name = getMetaWeapon(card.weaponId)?.name ?? card.weaponId;
      const amount = formatNumber(card.amount);
      return {
        icon: 'weapon',
        text: `${name} +${amount}`,
        title: tr(
          `Карточки оружия «${name}»: +${amount}`,
          `Weapon cards "${name}": +${amount}`,
        ),
      };
    }
    case 'avatar': {
      const name = getAvatarDef(card.avatarId)?.name ?? card.avatarId;
      return {
        icon: 'crown',
        text: name,
        title: tr(`Новый аватар: ${name}`, `New avatar: ${name}`),
      };
    }
    default: {
      const label = tr('Награда', 'Reward');
      return { icon: 'gift', text: label, title: label };
    }
  }
}

function buildCalendarDayAria(dayView: CalendarDayView): string {
  const visual = getCalendarRewardVisual(dayView.reward);
  if (dayView.status === 'available') {
    return tr(
      `День ${dayView.day}: ${visual.title} — доступно сегодня. Нажмите, чтобы забрать.`,
      `Day ${dayView.day}: ${visual.title} — available today. Tap to claim.`,
    );
  }
  if (dayView.status === 'claimed') {
    return tr(
      `День ${dayView.day}: ${visual.title} — получено${dayView.isClaimedToday ? ' сегодня' : ''}.`,
      `Day ${dayView.day}: ${visual.title} — claimed${dayView.isClaimedToday ? ' today' : ''}.`,
    );
  }
  return tr(
    `День ${dayView.day}: ${visual.title} — откроется позже.`,
    `Day ${dayView.day}: ${visual.title} — unlocks later.`,
  );
}

interface CalendarClaimResult {
  label: string;
  loot: readonly LootCard[];
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  ensureMissionsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let lastCalendarSignature = '';
  let lastCalendarClaim: CalendarClaimResult | null = null;
  let missionButtons: Button3DHandle[] = [];

  // --- Верхняя панель --------------------------------------------------------

  const backButton = createButton3D({
    label: tr('Назад', 'Back'),
    scheme: 'neutral',
    size: 'sm',
    icon: 'back',
    onClick: () => ctx.navigate(BACK_SCREEN),
  });

  const gemsPill: CurrencyPillHandle = createCurrencyPill({ kind: 'gems', value: lastProgress.gems });
  const coinsPill: CurrencyPillHandle = createCurrencyPill({ kind: 'coins', value: lastProgress.coins });
  const partsPill: CurrencyPillHandle = createCurrencyPill({ kind: 'parts', value: lastProgress.parts });
  const currencyPills: Readonly<Record<CurrencyKind, CurrencyPillHandle>> = {
    gems: gemsPill,
    coins: coinsPill,
    parts: partsPill,
  };

  const topbar = el(
    'header',
    { className: 'tt-topbar tt-mis-topbar' },
    el(
      'div',
      { className: 'tt-topbar__group tt-mis-topbar__left' },
      backButton.element,
      el('h1', {
        className: 'tt-title tt-mis-title',
        text: tr('МИССИИ И КАЛЕНДАРЬ', 'MISSIONS & CALENDAR'),
      }),
    ),
    el(
      'div',
      { className: 'tt-topbar__group tt-topbar__group--right tt-mis-topbar__right' },
      gemsPill.element,
      coinsPill.element,
      partsPill.element,
    ),
  );

  // --- Секция «Ежедневные миссии» -------------------------------------------

  const missionsTitleId = 'tt-mis-missions-title';
  const misCountEl = el('span', { className: 'tt-mis-count' });
  const missionsBody = el('div', { className: 'tt-mis-missions__body' });
  const missionsSection = el(
    'section',
    {
      className: 'tt-panel tt-mis-section tt-mis-missions',
      attrs: { 'aria-labelledby': missionsTitleId },
    },
    el(
      'div',
      { className: 'tt-mis-sec-head' },
      el('h2', {
        className: 'tt-mis-sec-title',
        attrs: { id: missionsTitleId },
        text: tr('Ежедневные миссии', 'Daily missions'),
      }),
      misCountEl,
    ),
    missionsBody,
  );

  // --- Секция «Календарь наград» --------------------------------------------

  const calendarTitleId = 'tt-mis-calendar-title';
  const calCountEl = el('span', { className: 'tt-mis-count' });
  const calendarGrid = el('div', { className: 'tt-mis-cal-grid' });
  const calendarResultEl = el('div', { className: 'tt-mis-cal-result' });
  calendarResultEl.hidden = true;
  const calendarStatusEl = el('p', { className: 'tt-mis-cal-status' });
  const calendarClaimButton = createButton3D({
    label: tr('Забрать день 1', 'Claim day 1'),
    scheme: 'green',
    size: 'md',
    icon: 'gift',
    onClick: () => handleClaimCalendar(calendarClaimButton.element),
  });
  const calendarSection = el(
    'section',
    {
      className: 'tt-panel tt-mis-section tt-mis-calendar',
      attrs: { 'aria-labelledby': calendarTitleId },
    },
    el(
      'div',
      { className: 'tt-mis-sec-head' },
      el('h2', {
        className: 'tt-mis-sec-title',
        attrs: { id: calendarTitleId },
        text: tr('Календарь наград', 'Reward calendar'),
      }),
      calCountEl,
    ),
    calendarGrid,
    calendarResultEl,
    el(
      'div',
      { className: 'tt-mis-cal-footer' },
      calendarStatusEl,
      el('div', { className: 'tt-mis-cal-actions' }, calendarClaimButton.element),
    ),
  );

  // --- Каркас экрана ---------------------------------------------------------

  const grid = el('div', { className: 'tt-mis-grid' }, missionsSection, calendarSection);
  const scrollEl = el('div', { className: 'tt-scroll-y tt-mis-scroll' }, grid);
  const root = el(
    'div',
    { className: 'tt-screen tt-mis-screen', attrs: { 'data-screen': 'missions' } },
    topbar,
    scrollEl,
  );
  container.append(root);

  // --- Действия --------------------------------------------------------------

  function captureCenter(source: Element | null | undefined): CurrencyPoint | null {
    if (!source || !source.isConnected) {
      return null;
    }
    const rect = source.getBoundingClientRect();
    if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height)) {
      return null;
    }
    if (rect.width <= 0 && rect.height <= 0) {
      return null;
    }
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  /** Перелёт иконок к капсулам валют по реальному приросту валют после клейма. */
  function flyCurrencyGains(
    origin: CurrencyPoint | null,
    before: GameProgress,
    after: GameProgress,
  ): void {
    if (destroyed || !origin) {
      return;
    }
    const gains: Array<{ kind: CurrencyKind; delta: number }> = [];
    for (const kind of CURRENCY_KINDS) {
      const delta = after[kind] - before[kind];
      if (Number.isFinite(delta) && delta > 0) {
        gains.push({ kind, delta });
      }
    }
    for (const gain of gains) {
      const count =
        gains.length > 1
          ? FLY_ICON_COUNT_MULTI
          : gain.delta >= FLY_ICON_BIG_DELTA
            ? FLY_ICON_COUNT_MAX
            : FLY_ICON_COUNT_SINGLE;
      playCurrencyFly({
        kind: gain.kind,
        from: origin,
        to: currencyPills[gain.kind].element,
        count,
      });
    }
  }

  function handleReroll(missionId: string): void {
    if (destroyed) {
      return;
    }
    const before = ctx.store.getState().progress;
    if (before.meta.dailyRerollUsed) {
      ctx.toast(tr('Реролл уже использован', 'Reroll already used'));
      return;
    }
    const index = before.meta.dailyMissions.findIndex((mission) => mission.id === missionId);
    const ok = ctx.store.rerollMission(missionId);
    if (!ok) {
      const after = ctx.store.getState().progress;
      ctx.toast(
        after.meta.dailyRerollUsed
          ? tr('Реролл уже использован', 'Reroll already used')
          : tr('Нельзя заменить эту миссию', 'Cannot replace this mission'),
      );
      return;
    }
    const after = ctx.store.getState().progress;
    const replacement = index >= 0 ? after.meta.dailyMissions[index] : undefined;
    const replacementTitle = replacement ? getDailyMissionTemplate(replacement.id)?.title : undefined;
    ctx.toast(
      replacementTitle
        ? tr(`Миссия заменена: ${replacementTitle}`, `Mission replaced: ${replacementTitle}`)
        : tr('Миссия заменена', 'Mission replaced'),
    );
  }

  function handleClaimMission(missionId: string, source?: Element | null): void {
    if (destroyed) {
      return;
    }
    const current = ctx.store.getState().progress;
    const mission = current.meta.dailyMissions.find((item) => item.id === missionId);
    if (!mission || mission.claimed || mission.progress < mission.target) {
      return;
    }
    // Координаты кнопки снимаем до клейма: подписка перерисует карточку.
    const origin = captureCenter(source);
    const template = getDailyMissionTemplate(missionId);
    const ok = ctx.store.claimMission(missionId);
    if (!ok) {
      return;
    }
    flyCurrencyGains(origin, current, ctx.store.getState().progress);
    const rewardText = template
      ? formatRewardParts(template.reward.coins, template.reward.parts ?? 0, template.reward.gems ?? 0, template.reward.xp)
      : tr('награда', 'reward');
    ctx.toast(tr(`Награда получена: ${rewardText}`, `Reward claimed: ${rewardText}`));
  }

  function handleClaimBonus(source?: Element | null): void {
    if (destroyed) {
      return;
    }
    const before = ctx.store.getState().progress;
    if (!isDailyBonusReady(before)) {
      return;
    }
    const origin = captureCenter(source);
    const ok = ctx.store.claimDailyBonusChest();
    if (!ok) {
      return;
    }
    flyCurrencyGains(origin, before, ctx.store.getState().progress);
    const reward = DAILY_BONUS_CHEST_REWARD;
    const rewardText = formatRewardParts(reward.coins, reward.parts, reward.gems, 0);
    ctx.toast(tr(`Сундук получен: ${rewardText}`, `Chest claimed: ${rewardText}`));
  }

  function handleClaimCalendar(source?: Element | null): void {
    if (destroyed) {
      return;
    }
    const before = ctx.store.getState().progress;
    const origin = captureCenter(source);
    const res = ctx.store.claimLoginReward();
    if (!res.ok) {
      ctx.toast(
        tr('Награда за сегодня уже получена', "Today's reward has already been claimed"),
      );
      return;
    }
    flyCurrencyGains(origin, before, ctx.store.getState().progress);
    const label = res.reward?.label ?? tr('награда', 'reward');
    const loot: readonly LootCard[] = res.loot && res.loot.length > 0 ? res.loot : [];
    lastCalendarClaim = { label, loot };
    updateCalendarResult();
    ctx.toast(tr(`Получено: ${label}!`, `Claimed: ${label}!`));
  }

  // --- Отрисовка -------------------------------------------------------------

  function updateTopbar(progress: GameProgress): void {
    gemsPill.setValue(progress.gems);
    coinsPill.setValue(progress.coins);
    partsPill.setValue(progress.parts);
  }

  function updateCalendarResult(): void {
    clear(calendarResultEl);
    if (!lastCalendarClaim) {
      calendarResultEl.hidden = true;
      return;
    }
    calendarResultEl.hidden = false;
    calendarResultEl.append(
      el('span', {
        className: 'tt-mis-cal-result__title',
        text: tr(
          `Получено: ${lastCalendarClaim.label}`,
          `Claimed: ${lastCalendarClaim.label}`,
        ),
      }),
    );
    if (lastCalendarClaim.loot.length > 0) {
      const list = el('div', { className: 'tt-mis-cal-result__list' });
      for (const card of lastCalendarClaim.loot) {
        const visual = describeLootCard(card);
        list.append(
          el(
            'span',
            {
              className: 'tt-mis-cal-result__item',
              attrs: { title: visual.title },
            },
            icon(visual.icon, CALENDAR_LOOT_ICON_SIZE),
            el('span', { text: visual.text }),
          ),
        );
      }
      calendarResultEl.append(list);
    }
  }

  function createMissionCard(mission: DailyMissionState, progress: GameProgress): HTMLElement {
    const template = getDailyMissionTemplate(mission.id);
    const category = template?.category;
    const title = template?.title ?? mission.id;
    const target = Math.max(
      MIN_TARGET,
      Math.floor(Number.isFinite(mission.target) ? mission.target : (template?.target ?? MIN_TARGET)),
    );
    const rawProgress = Number.isFinite(mission.progress) ? Math.max(0, Math.floor(mission.progress)) : 0;
    const progressValue = clamp(rawProgress, 0, target);
    const claimed = mission.claimed === true;
    const status: DailyMissionStatus = claimed
      ? 'claimed'
      : progressValue >= target
        ? 'completed'
        : 'active';
    const percent = clamp((progressValue / target) * PERCENT_MAX, 0, PERCENT_MAX);
    const categoryMeta = category ? getCategoryMeta(category) : null;
    const primaryReward = template ? getPrimaryRewardVisual(template.reward) : null;
    const rewardText = template
      ? formatRewardParts(
          template.reward.coins,
          template.reward.parts ?? 0,
          template.reward.gems ?? 0,
          template.reward.xp,
        )
      : tr('награда', 'reward');
    const ariaLabel = tr(
      `Миссия «${title}» (${categoryMeta?.label ?? 'задание'}): ${progressValue} из ${target}. Награда: ${rewardText}. ${getMissionStatusLabel(status)}.`,
      `Mission "${title}" (${categoryMeta?.label ?? 'task'}): ${progressValue} of ${target}. Reward: ${rewardText}. ${getMissionStatusLabel(status)}.`,
    );

    const classes = ['tt-card', 'tt-mis-mission', `is-${status}`];
    if (category) {
      classes.push(`tt-mis-mission--${category.toLowerCase()}`);
    }
    const card = el('article', {
      className: classes.join(' '),
      attrs: { role: 'listitem', 'aria-label': ariaLabel },
      dataset: { mission: mission.id, state: status },
    });

    const iconWrap = el('div', {
      className: 'tt-mis-mission__icon',
      attrs: { 'aria-hidden': 'true' },
    });
    iconWrap.append(icon(categoryMeta?.icon ?? 'star', MISSION_ICON_SIZE));

    const titleEl = el('h3', { className: 'tt-mis-mission__title', text: title });

    const barClass =
      status === 'completed' || status === 'claimed'
        ? 'tt-progress tt-progress--gold'
        : 'tt-progress';
    const bar = el(
      'div',
      {
        className: barClass,
        attrs: {
          role: 'progressbar',
          'aria-label': tr(
            `Прогресс миссии «${title}»`,
            `Progress of mission "${title}"`,
          ),
          'aria-valuemin': '0',
          'aria-valuemax': String(target),
          'aria-valuenow': String(progressValue),
        },
      },
      el('div', {
        className: 'tt-progress__fill',
        style: { width: `${percent.toFixed(1)}%` },
      }),
    );
    const countEl = el('span', {
      className: 'tt-mis-mission__count',
      text: `${formatNumber(progressValue)} / ${formatNumber(target)}`,
    });
    const barWrap = el('div', { className: 'tt-mis-mission__bar' }, bar, countEl);

    const main = el('div', { className: 'tt-mis-mission__main' }, titleEl, barWrap);

    const side = el('div', { className: 'tt-mis-mission__side' });
    if (primaryReward) {
      side.append(
        el(
          'div',
          {
            className: 'tt-mis-mission__reward',
            attrs: {
              title: tr(`Награда: ${rewardText}`, `Reward: ${rewardText}`),
              'aria-label': tr(`Награда: ${rewardText}`, `Reward: ${rewardText}`),
            },
          },
          icon(primaryReward.icon, REWARD_ICON_SIZE),
          el('span', { className: 'tt-mis-mission__reward-value', text: primaryReward.text }),
        ),
      );
    }

    const actionEl = el('div', { className: 'tt-mis-mission__action' });
    if (status === 'active') {
      const rerollUsed = progress.meta.dailyRerollUsed === true;
      const rerollLabel = rerollUsed
        ? tr(`Реролл уже использован. Миссия «${title}»`, `Reroll already used. Mission "${title}"`)
        : tr(
            `Заменить миссию «${title}» (реролл 1 из 1)`,
            `Replace mission "${title}" (reroll 1 of 1)`,
          );
      const rerollButton = el(
        'button',
        {
          className: 'tt-mis-reroll',
          attrs: {
            type: 'button',
            disabled: rerollUsed,
            'aria-label': rerollLabel,
            title: rerollLabel,
          },
          onClick: () => handleReroll(mission.id),
        },
        el('span', {
          className: 'tt-mis-reroll__symbol',
          attrs: { 'aria-hidden': 'true' },
          html: REROLL_ICON_SVG,
        }),
      );
      actionEl.append(rerollButton);
    } else if (status === 'completed') {
      const claimButton = createButton3D({
        label: tr('Забрать', 'Claim'),
        scheme: 'green',
        size: 'md',
        icon: 'gift',
        onClick: () => handleClaimMission(mission.id, claimButton.element),
      });
      claimButton.element.setAttribute(
        'aria-label',
        tr(`Забрать награду за миссию «${title}»`, `Claim reward for mission "${title}"`),
      );
      claimButton.element.title = tr(
        `Забрать награду: ${rewardText}`,
        `Claim reward: ${rewardText}`,
      );
      missionButtons.push(claimButton);
      actionEl.append(claimButton.element);
    } else {
      actionEl.append(
        el(
          'span',
          { className: 'tt-mis-done' },
          icon('check', STATE_ICON_SIZE),
          el('span', { text: tr('Получено', 'Claimed') }),
        ),
      );
    }
    side.append(actionEl);

    card.append(iconWrap, main, side);
    return card;
  }

  function renderMissions(progress: GameProgress): void {
    for (const handle of missionButtons) {
      handle.destroy();
    }
    missionButtons = [];
    clear(missionsBody);

    const summary = getDailyMissionsSummary(progress);
    const total = summary.total > 0 ? summary.total : DAILY_MISSIONS_COUNT;
    const completed = clamp(summary.completed, 0, total);
    const bonusReady = isDailyBonusReady(progress);
    const bonusClaimed = progress.meta.dailyBonusChestClaimed === true;

    misCountEl.classList.toggle('is-ready', summary.claimableCount > 0 || bonusReady);
    clear(misCountEl);
    misCountEl.append(icon('star', COUNT_ICON_SIZE), el('span', { text: `${completed} / ${total}` }));
    const countTitle =
      summary.claimableCount > 0
        ? tr(
            `Выполнено ${completed} из ${total}. Наград к получению: ${summary.claimableCount}`,
            `Completed ${completed} of ${total}. ${summary.claimableCount === 1 ? 'Reward' : 'Rewards'} to claim: ${summary.claimableCount}`,
          )
        : tr(
            `Выполнено ${completed} из ${total}`,
            `Completed ${completed} of ${total}`,
          );
    misCountEl.title = countTitle;
    misCountEl.setAttribute('aria-label', countTitle);

    const percent = total > 0 ? clamp((completed / total) * PERCENT_MAX, 0, PERCENT_MAX) : 0;
    const bonusBar = el(
      'div',
      {
        className: `tt-progress${bonusReady || bonusClaimed ? ' tt-progress--gold' : ''}`,
        attrs: {
          role: 'progressbar',
          'aria-label': tr('Прогресс бонусного сундука', 'Bonus chest progress'),
          'aria-valuemin': '0',
          'aria-valuemax': String(total),
          'aria-valuenow': String(completed),
        },
      },
      el('div', {
        className: 'tt-progress__fill',
        style: { width: `${percent.toFixed(1)}%` },
      }),
    );

    const missionsWordEn = total === 1 ? 'mission' : 'missions';
    const bonusHintText = bonusClaimed
      ? tr('Сундук за сегодня уже получен.', "Today's chest has already been claimed.")
      : bonusReady
        ? tr(
            'Все миссии выполнены — забирайте награду!',
            'All missions completed — claim your reward!',
          )
        : tr(
            `Выполните все ${total} миссии, чтобы открыть сундук.`,
            `Complete all ${total} ${missionsWordEn} to unlock the chest.`,
          );

    const bonusAction = el('div', { className: 'tt-mis-bonus__action' });
    if (bonusClaimed) {
      bonusAction.append(
        el(
          'span',
          { className: 'tt-mis-done' },
          icon('check', STATE_ICON_SIZE),
          el('span', { text: tr('Получено', 'Claimed') }),
        ),
      );
    } else {
      const bonusButton = createButton3D({
        label: tr('Забрать', 'Claim'),
        scheme: 'green',
        size: 'md',
        icon: bonusReady ? 'gift' : undefined,
        disabled: !bonusReady,
        onClick: () => handleClaimBonus(bonusButton.element),
      });
      if (bonusReady) {
        const hint = tr(
          'Забрать ежедневный сундук за 3 выполненные миссии',
          'Claim the daily chest for completing 3 missions',
        );
        bonusButton.element.title = hint;
        bonusButton.element.setAttribute('aria-label', hint);
      } else {
        const hint = tr(
          `Сундук пока недоступен: выполнено ${completed} из ${total} миссий`,
          `Chest unavailable: completed ${completed} of ${total} ${missionsWordEn}`,
        );
        bonusButton.element.title = hint;
        bonusButton.element.setAttribute('aria-label', hint);
      }
      missionButtons.push(bonusButton);
      bonusAction.append(bonusButton.element);
    }

    const bonusBanner = el(
      'div',
      {
        className: `tt-mis-bonus${bonusReady ? ' is-ready' : ''}${bonusClaimed ? ' is-claimed' : ''}`,
        attrs: { title: bonusHintText },
      },
      el(
        'div',
        { className: 'tt-mis-bonus__icon', attrs: { 'aria-hidden': 'true' } },
        icon('chest', CHEST_ICON_SIZE),
      ),
      el(
        'div',
        { className: 'tt-mis-bonus__main' },
        el(
          'div',
          { className: 'tt-mis-bonus__head' },
          el('h3', {
            className: 'tt-mis-bonus__title',
            text: tr('Бонусный сундук', 'Bonus chest'),
          }),
          el(
            'div',
            { className: 'tt-mis-bonus__rewards' },
            ...createRewardChips(DAILY_BONUS_CHEST_REWARD),
          ),
        ),
        el(
          'div',
          { className: 'tt-mis-bonus__progress' },
          bonusBar,
          el('span', {
            className: 'tt-mis-bonus__label',
            text: `${completed} / ${total}`,
          }),
        ),
      ),
      bonusAction,
    );

    const list = el('div', {
      className: 'tt-mis-list',
      attrs: { role: 'list', 'aria-label': tr('Ежедневные миссии', 'Daily missions') },
    });
    for (const mission of progress.meta.dailyMissions) {
      list.append(createMissionCard(mission, progress));
    }
    if (progress.meta.dailyMissions.length === 0) {
      list.append(
        el('p', {
          className: 'tt-mis-empty',
          text: tr('На сегодня миссий нет.', 'No missions for today.'),
        }),
      );
    }
    missionsBody.append(bonusBanner, list);
  }

  function createCalendarDayCard(dayView: CalendarDayView): HTMLElement {
    const tile = getCalendarTileVisual(dayView.reward);
    const isAvailable = dayView.status === 'available';
    const classes = ['tt-mis-cal-day', `is-${dayView.status}`];
    if (dayView.day === WIDE_CALENDAR_DAY) {
      classes.push('tt-mis-cal-day--wide');
    }
    if (dayView.reward.chest) {
      classes.push('tt-mis-cal-day--chest');
    }
    if (dayView.isToday) {
      classes.push('is-today');
    }
    const ariaLabel = buildCalendarDayAria(dayView);

    const children: HTMLElement[] = [];
    children.push(
      el('span', {
        className: 'tt-mis-cal-day__num',
        text: tr(`День ${dayView.day}`, `Day ${dayView.day}`),
      }),
    );

    const iconWrap = el('div', {
      className: 'tt-mis-cal-day__icon',
      attrs: { 'aria-hidden': 'true' },
    });
    iconWrap.append(icon(tile.icon, CALENDAR_ICON_SIZE));
    if (dayView.status === 'future') {
      iconWrap.append(
        el(
          'span',
          { className: 'tt-mis-cal-day__lock' },
          icon('lock', CALENDAR_LOCK_ICON_SIZE),
        ),
      );
    } else if (dayView.status === 'claimed') {
      iconWrap.append(
        el(
          'span',
          { className: 'tt-mis-cal-day__check' },
          icon('check', CALENDAR_CHECK_ICON_SIZE),
        ),
      );
    }
    children.push(iconWrap);

    const valueEl = el('div', { className: 'tt-mis-cal-day__value' });
    if (tile.valueIcon) {
      valueEl.append(icon(tile.valueIcon, CALENDAR_VALUE_ICON_SIZE));
    }
    if (tile.value) {
      valueEl.append(el('span', { text: tile.value }));
    }
    children.push(valueEl);

    const baseProps = {
      className: classes.join(' '),
      attrs: { 'aria-label': ariaLabel, title: ariaLabel },
      dataset: { day: String(dayView.day), state: dayView.status },
    };

    if (isAvailable) {
      return el(
        'button',
        {
          ...baseProps,
          attrs: { ...baseProps.attrs, type: 'button' },
          onClick: (event) => {
            const target = event.currentTarget;
            handleClaimCalendar(target instanceof Element ? target : null);
          },
        },
        ...children,
      );
    }
    return el('article', baseProps, ...children);
  }

  function renderCalendar(progress: GameProgress, now: number): void {
    const view = buildCalendarView(progress, now);
    const state = view.calendarState;
    lastCalendarSignature = getCalendarSignature(view);

    calCountEl.classList.toggle('is-ready', state.canClaim);
    clear(calCountEl);
    calCountEl.append(
      icon(state.canClaim ? 'gift' : 'check', COUNT_ICON_SIZE),
      el('span', { text: `${view.claimedCount} / ${LOGIN_CALENDAR_DAYS}` }),
    );
    const countTitle = state.canClaim
      ? tr(
          `Сегодня доступна награда: день ${state.dayToClaim}`,
          `Reward available today: day ${state.dayToClaim}`,
        )
      : tr(
          `Получено дней в цикле: ${view.claimedCount} из ${LOGIN_CALENDAR_DAYS}`,
          `Days claimed in cycle: ${view.claimedCount} of ${LOGIN_CALENDAR_DAYS}`,
        );
    calCountEl.title = countTitle;
    calCountEl.setAttribute('aria-label', countTitle);

    clear(calendarGrid);
    for (const dayView of view.days) {
      calendarGrid.append(createCalendarDayCard(dayView));
    }

    const hint = getCalendarHint(progress, view);
    calendarStatusEl.textContent = hint.text;
    calendarStatusEl.classList.toggle('is-warning', hint.warning);

    const dayReward = getCalendarReward(state.dayToClaim);
    const dayRewardLabel = dayReward?.label ?? tr('награда', 'reward');
    calendarClaimButton.setLabel(
      tr(`Забрать день ${state.dayToClaim}`, `Claim day ${state.dayToClaim}`),
    );
    calendarClaimButton.setDisabled(!state.canClaim);
    if (state.canClaim) {
      const label = tr(
        `Забрать награду за день ${state.dayToClaim}: ${dayRewardLabel}`,
        `Claim reward for day ${state.dayToClaim}: ${dayRewardLabel}`,
      );
      calendarClaimButton.element.title = label;
      calendarClaimButton.element.setAttribute('aria-label', label);
    } else {
      const label = tr(
        `Награда за сегодня уже получена. Следующая награда — день ${state.dayToClaim}`,
        `Today's reward has already been claimed. Next reward: day ${state.dayToClaim}`,
      );
      calendarClaimButton.element.title = label;
      calendarClaimButton.element.setAttribute('aria-label', label);
    }

    updateCalendarResult();
  }

  function renderAll(progress: GameProgress, now: number): void {
    const prevScrollTop = scrollEl.scrollTop;
    updateTopbar(progress);
    renderMissions(progress);
    renderCalendar(progress, now);
    scrollEl.scrollTop = prevScrollTop;
  }

  // --- Жизненный цикл --------------------------------------------------------

  renderAll(lastProgress, Date.now());

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    renderAll(state.progress, Date.now());
  });

  // Смена локального дня/серии: обновляем календарь, только если состояние изменилось.
  const refreshTimer = window.setInterval(() => {
    if (destroyed) {
      return;
    }
    const progress = ctx.store.getState().progress;
    const now = Date.now();
    const view = buildCalendarView(progress, now);
    if (getCalendarSignature(view) === lastCalendarSignature) {
      return;
    }
    const prevScrollTop = scrollEl.scrollTop;
    renderCalendar(progress, now);
    scrollEl.scrollTop = prevScrollTop;
  }, TIME_REFRESH_INTERVAL_MS);

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      window.clearInterval(refreshTimer);
      cancelCurrencyFlies();
      for (const handle of missionButtons) {
        handle.destroy();
      }
      missionButtons = [];
      backButton.destroy();
      calendarClaimButton.destroy();
      gemsPill.destroy();
      coinsPill.destroy();
      partsPill.destroy();
      root.remove();
    },
  };
};
