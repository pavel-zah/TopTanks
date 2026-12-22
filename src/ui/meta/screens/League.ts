// Экран «Рейтинг / Лига» (S9): текущий дивизион из 6, трофеи и место игрока,
// зона повышения (топ-3) с наградой перехода, правила трофеев и таблица
// из 20 участников (19 ботов + игрок) с живым обновлением по подписке на store.

import {
  avatarSvg,
  clear,
  createButton3D,
  el,
  formatNumber,
  icon,
} from '../index';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import { getTankConfig } from '../../../meta/config/tanks.ts';
import {
  LEAGUE_DIVISIONS,
  LEAGUE_DIVISION_COUNT,
  LEAGUE_TABLE_SIZE,
  MAX_LEAGUE_INDEX,
  PROMOTION_ZONE_SIZE,
  TROPHY_LOSS_PENALTY,
  TROPHY_LOSS_PROTECTED_LEAGUE_INDEXES,
  TROPHY_WIN_BASE,
  TROPHY_WIN_STREAK_BONUS,
  TROPHY_WIN_STREAK_MIN,
  buildLeagueTable,
  getLeagueByIndex,
  getLeagueTableRewardText,
  getLeagueTrophyRange,
} from '../../../meta/logic/leagues.ts';
import type { LeagueTableRow } from '../../../meta/logic/leagues.ts';
import { getLeagueSummary } from '../../../meta/logic/selectors.ts';
import type { LeagueSummary } from '../../../meta/logic/selectors.ts';
import type { GameProgress } from '../../../meta/types.ts';

const STYLE_ID = 'tt-s9-league-styles';
const SCREEN_TITLE = 'РЕЙТИНГ';
const BACK_SCREEN = 'hub';
const SVG_NS = 'http://www.w3.org/2000/svg';
const AVATAR_SIZE = 32;
const FALLBACK_TANK_NAME = 'Танк';
const NOTICE_DURATION_MS = 3200;

const TABLE_COLUMNS = ['#', 'Игрок', 'Мощь', 'Трофеи'] as const;
const NUMERIC_COLUMN_FROM = 2;

/** Названия дивизионов, где поражение не штрафует трофеи (из конфига). */
const PROTECTED_LEAGUE_NAMES = TROPHY_LOSS_PROTECTED_LEAGUE_INDEXES.map(
  (index) => LEAGUE_DIVISIONS[index]?.name,
).filter((name): name is string => typeof name === 'string' && name.length > 0);
const PROTECTED_LEAGUES_TEXT = PROTECTED_LEAGUE_NAMES.join(' и ');

interface TrophyRule {
  key: string;
  tone: 'win' | 'loss' | 'protect';
  text: string;
}

/** Компактные правила начисления трофеев; все числа берутся из конфига лиг. */
const TROPHY_RULES: readonly TrophyRule[] = [
  { key: 'win', tone: 'win', text: `Победа: +${TROPHY_WIN_BASE}` },
  {
    key: 'streak',
    tone: 'win',
    text: `Серия побед: +${TROPHY_WIN_STREAK_BONUS} (с ${TROPHY_WIN_STREAK_MIN}-й победы подряд)`,
  },
  { key: 'loss', tone: 'loss', text: `Поражение: −${TROPHY_LOSS_PENALTY}` },
  ...(PROTECTED_LEAGUES_TEXT.length > 0
    ? [
        {
          key: 'protect',
          tone: 'protect' as const,
          text: `Без штрафа за поражение: ${PROTECTED_LEAGUES_TEXT}`,
        },
      ]
    : []),
];

const LEAGUE_CSS = `
.tt-league-screen { gap: 8px; }
.tt-league-topbar__right { margin-left: auto; flex: 0 0 auto; }
.tt-league-title { white-space: nowrap; }
.tt-league-rankchip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  padding: 5px 10px;
  font-size: 12px;
  line-height: 1.1;
  white-space: nowrap;
}
.tt-league-rankchip__dot {
  flex: 0 0 auto;
  width: 10px;
  height: 10px;
  border: 1px solid rgba(255, 255, 255, 0.55);
  border-radius: 50%;
  box-shadow: 0 1px 3px rgba(8, 3, 28, 0.5);
}

.tt-league-hero {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-league-emblem {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 54px;
  height: 60px;
  color: var(--tt-gold);
  filter: drop-shadow(0 4px 8px rgba(8, 3, 28, 0.5));
}
.tt-league-emblem svg { display: block; width: 50px; height: 50px; }
.tt-league-hero__info { display: flex; flex-direction: column; gap: 4px; flex: 1 1 auto; min-width: 0; }
.tt-league-hero__namerow { display: flex; align-items: center; gap: 7px; min-width: 0; }
.tt-league-hero__dot {
  flex: 0 0 auto;
  width: 11px;
  height: 11px;
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: 50%;
  box-shadow: 0 1px 3px rgba(8, 3, 28, 0.5);
}
.tt-league-hero__name {
  overflow: hidden;
  color: #fff7e6;
  font-size: 19px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(20, 8, 50, 0.6);
}
.tt-league-bar { height: 9px; }
.tt-league-hero__next {
  overflow: hidden;
  color: var(--tt-text-muted);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-league-stats { display: flex; align-items: stretch; gap: 6px; flex: 0 0 auto; }
.tt-league-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 68px;
  padding: 5px 8px;
  border: 1px solid rgba(196, 181, 253, 0.22);
  border-radius: 12px;
  background: rgba(15, 8, 40, 0.45);
  text-align: center;
}
.tt-league-stat__value {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  color: #fef3c7;
  font-size: 15px;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.4);
}
.tt-league-stat__value svg { display: block; flex: 0 0 auto; width: 14px; height: 14px; color: #fde047; }
.tt-league-stat__label {
  color: var(--tt-text-muted);
  font-size: 9px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  white-space: nowrap;
}

.tt-league-meta { display: flex; flex-direction: column; gap: 5px; flex: 0 0 auto; padding: 6px 10px; }
.tt-league-promo {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px 10px;
  min-width: 0;
}
.tt-league-promo__lead {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #d9f99d;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
}
.tt-league-promo__arrow { color: #a3e635; font-size: 10px; line-height: 1; }
.tt-league-promo__reward {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  color: var(--tt-text-soft);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
}
.tt-league-promo__reward[hidden] { display: none; }
.tt-league-promo__reward .tt-icon { display: block; width: 14px; height: 14px; }
.tt-league-promo__zone {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  padding: 3px 8px;
  border: 1px solid rgba(253, 224, 71, 0.7);
  border-radius: var(--tt-radius-pill);
  background: linear-gradient(180deg, #fde047, #eab308);
  color: #3b2004;
  font-size: 10px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  white-space: nowrap;
  box-shadow: 0 0 12px rgba(253, 224, 71, 0.25);
}
.tt-league-promo__zone[hidden] { display: none; }

.tt-league-rules { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
.tt-league-rule {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border: 1px solid rgba(196, 181, 253, 0.2);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.45);
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
}
.tt-league-rule--win { border-color: rgba(163, 230, 53, 0.4); color: #ecfccb; }
.tt-league-rule--loss { border-color: rgba(248, 113, 113, 0.4); color: #fecaca; }
.tt-league-rule--protect { border-color: rgba(196, 181, 253, 0.3); color: var(--tt-text-soft); }

.tt-league-tablewrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 auto;
  min-height: 0;
  padding: 6px 8px 4px;
  overflow: hidden;
}
.tt-league-tablehead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: 0 0 auto;
  min-width: 0;
  padding: 0 2px;
}
.tt-league-tablehead__zone {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #bef264;
  font-size: 10px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
}
.tt-league-tablescroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: rgba(196, 181, 253, 0.45) transparent;
}
.tt-league-tablescroll::-webkit-scrollbar { width: 8px; height: 8px; }
.tt-league-tablescroll::-webkit-scrollbar-thumb {
  background: rgba(196, 181, 253, 0.42);
  border-radius: var(--tt-radius-pill);
}
.tt-league-tablescroll::-webkit-scrollbar-track { background: transparent; }

.tt-league-table {
  width: 100%;
  min-width: 460px;
  border-collapse: separate;
  border-spacing: 0 4px;
  table-layout: fixed;
  color: var(--tt-text-soft);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
}
.tt-league-col--rank { width: 42px; }
.tt-league-col--power { width: 68px; }
.tt-league-col--score { width: 88px; }
.tt-league-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 2px 8px 4px;
  background: #1d0f45;
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.07em;
  text-align: left;
  text-transform: uppercase;
}
.tt-league-table thead th.tt-league-th--num { text-align: right; }

.tt-league-row > td {
  padding: 4px 8px;
  border-top: 1px solid rgba(196, 181, 253, 0.14);
  border-bottom: 1px solid rgba(196, 181, 253, 0.14);
  background: rgba(27, 14, 64, 0.62);
  vertical-align: middle;
}
.tt-league-row > td:first-child {
  padding-left: 6px;
  border-left: 1px solid rgba(196, 181, 253, 0.14);
  border-radius: 11px 0 0 11px;
}
.tt-league-row > td:last-child {
  padding-right: 10px;
  border-right: 1px solid rgba(196, 181, 253, 0.14);
  border-radius: 0 11px 11px 0;
}
.tt-league-row.is-promotion > td {
  border-color: rgba(163, 230, 53, 0.45);
  background:
    linear-gradient(180deg, rgba(163, 230, 53, 0.22), rgba(163, 230, 53, 0.07)),
    rgba(24, 16, 58, 0.68);
}
.tt-league-row.is-promotion > td:first-child {
  padding-left: 4px;
  border-left: 3px solid #a3e635;
}
.tt-league-row.is-player > td {
  border-color: #fde047;
  background:
    linear-gradient(180deg, rgba(253, 224, 71, 0.2), rgba(163, 230, 53, 0.08)),
    rgba(32, 24, 74, 0.92);
  color: var(--tt-text);
}
.tt-league-row.is-player > td:first-child { border-left-color: #fde047; }

.tt-league-cell--rank { white-space: nowrap; }
.tt-league-rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 1px solid rgba(196, 181, 253, 0.25);
  border-radius: 50%;
  background: rgba(15, 8, 40, 0.65);
  color: var(--tt-text-muted);
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.tt-league-rank.is-medal {
  border-color: rgba(255, 255, 255, 0.5);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.4),
    0 2px 4px rgba(8, 3, 28, 0.4);
}
.tt-league-rank--1 { background: linear-gradient(180deg, #fef08a, #eab308); color: #3b2004; }
.tt-league-rank--2 { background: linear-gradient(180deg, #f1f5f9, #94a3b8); color: #1e293b; }
.tt-league-rank--3 { background: linear-gradient(180deg, #fdba74, #c2410c); color: #2b1204; }

.tt-league-player { display: flex; align-items: center; gap: 7px; min-width: 0; }
.tt-league-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
}
.tt-league-avatar svg { display: block; width: 100%; height: 100%; }
.tt-league-player__text { display: flex; flex-direction: column; gap: 1px; flex: 1 1 auto; min-width: 0; }
.tt-league-player__namerow { display: flex; align-items: center; gap: 4px; min-width: 0; }
.tt-league-player__namerow .tt-icon { display: block; flex: 0 0 auto; }
.tt-league-player__name {
  overflow: hidden;
  color: inherit;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-league-row.is-player .tt-league-player__name { color: #fef08a; }
.tt-league-you {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  padding: 1px 5px;
  border-radius: var(--tt-radius-pill);
  background: linear-gradient(180deg, #fde047, #eab308);
  color: #3b2004;
  font-size: 8.5px;
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.tt-league-player__tank {
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
  color: var(--tt-text-muted);
  font-size: 10px;
  font-weight: 700;
  line-height: 1.15;
}
.tt-league-player__tank .tt-icon { display: block; flex: 0 0 auto; opacity: 0.85; }
.tt-league-player__tanktext { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tt-league-row.is-player .tt-league-player__tank { color: #e9d5ff; }

.tt-league-cell--num {
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}
.tt-league-row__power { color: var(--tt-text-soft); }
.tt-league-row__score { color: #fef3c7; font-weight: 800; }
.tt-league-row.is-player .tt-league-row__score { color: #fde047; }
.tt-league-score { display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px; }
.tt-league-score svg { display: block; flex: 0 0 auto; width: 13px; height: 13px; color: #fde047; }

.tt-league-notice {
  position: absolute;
  left: 50%;
  bottom: 12px;
  z-index: 4;
  max-width: calc(100% - 24px);
  padding: 7px 14px;
  border: 1px solid rgba(163, 230, 53, 0.6);
  border-radius: var(--tt-radius-pill);
  background: rgba(12, 6, 32, 0.94);
  color: #ecfccb;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.3;
  text-align: center;
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.45);
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, 6px);
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.tt-league-notice.is-visible { opacity: 1; transform: translate(-50%, 0); }

@media (max-width: 720px) {
  .tt-league-hero { gap: 8px; }
  .tt-league-stat { min-width: 60px; padding: 4px 6px; }
  .tt-league-col--rank { width: 36px; }
  .tt-league-col--power { width: 60px; }
  .tt-league-col--score { width: 80px; }
}

@media (max-height: 460px) {
  .tt-league-screen { gap: 6px; }
  .tt-league-hero { gap: 8px; padding: 5px 8px; }
  .tt-league-emblem { width: 42px; height: 46px; }
  .tt-league-emblem svg { width: 40px; height: 40px; }
  .tt-league-hero__info { gap: 3px; }
  .tt-league-hero__namerow { gap: 5px; }
  .tt-league-hero__name { font-size: 16px; }
  .tt-league-bar { height: 7px; }
  .tt-league-hero__next { font-size: 10px; }
  .tt-league-stat { min-width: 56px; padding: 3px 6px; border-radius: 10px; }
  .tt-league-stat__value { font-size: 13px; }
  .tt-league-stat__label { font-size: 8px; }
  .tt-league-meta { gap: 3px; padding: 4px 8px; }
  .tt-league-promo { gap: 3px 8px; }
  .tt-league-promo__lead,
  .tt-league-promo__reward { font-size: 10px; }
  .tt-league-promo__zone { padding: 2px 6px; font-size: 9px; }
  .tt-league-rules { gap: 3px 4px; }
  .tt-league-rule { padding: 1px 6px; font-size: 9px; }
  .tt-league-tablewrap { gap: 2px; padding: 4px 6px 3px; }
  .tt-league-tablehead { display: none; }
  .tt-league-table { min-width: 420px; border-spacing: 0 3px; font-size: 11px; }
  .tt-league-table thead th { padding: 1px 5px 3px; font-size: 9px; }
  .tt-league-row > td { padding: 3px 5px; }
  .tt-league-row > td:first-child { padding-left: 4px; }
  .tt-league-row > td:last-child { padding-right: 7px; }
  .tt-league-col--rank { width: 32px; }
  .tt-league-col--power { width: 52px; }
  .tt-league-col--score { width: 72px; }
  .tt-league-rank { width: 21px; height: 21px; font-size: 10px; }
  .tt-league-avatar { width: 26px; height: 26px; }
  .tt-league-player { gap: 5px; }
  .tt-league-player__name { font-size: 11px; }
  .tt-league-player__tank { font-size: 9px; }
  .tt-league-you { padding: 0 4px; font-size: 8px; }
  .tt-league-score svg { width: 12px; height: 12px; }
  .tt-league-notice { bottom: 6px; padding: 5px 12px; font-size: 11px; }
}

@media (max-width: 520px) {
  .tt-league-hero { flex-wrap: wrap; }
  .tt-league-emblem { width: 44px; height: 48px; }
  .tt-league-emblem svg { width: 42px; height: 42px; }
  .tt-league-stats { width: 100%; }
  .tt-league-stat { flex: 1 1 0; min-width: 0; }
  .tt-league-promo__zone { margin-left: 0; }
  .tt-league-tablehead { display: none; }
  .tt-league-table { min-width: 0; width: 100%; border-spacing: 0 3px; font-size: 11px; }
  .tt-league-table thead th { padding: 1px 4px 3px; font-size: 9px; }
  .tt-league-row > td { padding: 3px 4px; }
  .tt-league-row > td:first-child { padding-left: 4px; }
  .tt-league-row > td:last-child { padding-right: 6px; }
  .tt-league-col--rank { width: 30px; }
  .tt-league-col--power { width: 46px; }
  .tt-league-col--score { width: 64px; }
  .tt-league-rank { width: 21px; height: 21px; font-size: 10px; }
  .tt-league-avatar { width: 24px; height: 24px; }
  .tt-league-player { gap: 4px; }
  .tt-league-player__name { font-size: 11px; }
  .tt-league-player__tank { font-size: 9px; }
  .tt-league-player__tank .tt-icon { width: 10px; height: 10px; }
  .tt-league-you { padding: 0 4px; font-size: 8px; }
  .tt-league-score { gap: 3px; }
  .tt-league-score svg { width: 11px; height: 11px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-league-bar .tt-progress__fill { transition: none; }
  .tt-league-notice { transition: none; }
}
`;

function ensureLeagueStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = LEAGUE_CSS;
  document.head.append(style);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Русская форма слова «трофей» для числа: 1 трофей, 2 трофея, 5 трофеев. */
function pluralizeTrophies(count: number): string {
  const abs = Math.abs(Math.round(count));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) {
    return 'трофеев';
  }
  if (mod10 === 1) {
    return 'трофей';
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return 'трофея';
  }
  return 'трофеев';
}

function formatTrophies(count: number): string {
  return `${formatNumber(count)} ${pluralizeTrophies(count)}`;
}

/** Щит лиги: основной цвет приходит из конфига дивизиона через currentColor. */
function createLeagueShield(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = `
    <path d="M24 3.5l16.5 6v12.2c0 10.7-6.9 18.8-16.5 22.8-9.6-4-16.5-12.1-16.5-22.8V9.5z" fill="currentColor" stroke="#160b36" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M24 7.6l12.5 4.5v9.6c0 8.3-5.2 14.6-12.5 17.9-7.3-3.3-12.5-9.6-12.5-17.9v-9.6z" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.4"/>
    <path d="M24 13.2l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L24 28.05l-5.8 3.05 1.1-6.45-4.7-4.6 6.5-.95z" fill="rgba(255,255,255,0.92)" stroke="rgba(15,8,40,0.35)" stroke-width="0.8" stroke-linejoin="round"/>
  `;
  return svg;
}

/** Кубок для колонки «Трофеи» и статов (в ICON_NAMES отдельной иконки кубка нет). */
function createTrophyIcon(size = 14): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = `
    <path d="M7 4h10v6.2a5 5 0 0 1-10 0V4z" fill="currentColor"/>
    <path d="M7 5.6H4.4v2.1a3.6 3.6 0 0 0 3.6 3.6M17 5.6h2.6v2.1a3.6 3.6 0 0 1-3.6 3.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12 15.2V18.6M8.4 19.4h7.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
  `;
  return svg;
}

interface StatHandle {
  element: HTMLElement;
  textEl: HTMLElement;
}

function createStat(label: string, title: string, withTrophy: boolean): StatHandle {
  const textEl = el('span');
  const valueEl = el('span', { className: 'tt-league-stat__value' });
  if (withTrophy) {
    valueEl.append(createTrophyIcon(14));
  }
  valueEl.append(textEl);
  const element = el(
    'div',
    { className: 'tt-league-stat', attrs: { role: 'group', 'aria-label': title, title } },
    valueEl,
    el('span', { className: 'tt-league-stat__label', text: label }),
  );
  return { element, textEl };
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  ensureLeagueStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let lastRank: number | null = null;
  let lastLeagueIndex: number | null = null;
  let playerRowEl: HTMLTableRowElement | null = null;
  let scrollRaf: number | null = null;
  let noticeTimer: number | null = null;

  // --- Верхняя панель --------------------------------------------------------

  const backButton = createButton3D({
    label: 'Назад',
    scheme: 'neutral',
    size: 'sm',
    icon: 'back',
    onClick: () => ctx.navigate(BACK_SCREEN),
  });

  const rankDot = el('span', {
    className: 'tt-league-rankchip__dot',
    attrs: { 'aria-hidden': 'true' },
  });
  const rankChipText = el('span');
  const rankChip = el('span', { className: 'tt-badge tt-league-rankchip' }, rankDot, rankChipText);

  const topbar = el(
    'header',
    { className: 'tt-topbar' },
    el(
      'div',
      { className: 'tt-topbar__group' },
      backButton.element,
      el('h1', { className: 'tt-title tt-league-title', text: SCREEN_TITLE }),
    ),
    el(
      'div',
      { className: 'tt-topbar__group tt-topbar__group--right tt-league-topbar__right' },
      rankChip,
    ),
  );

  // --- Блок текущего дивизиона ----------------------------------------------

  const shieldWrap = el(
    'div',
    { className: 'tt-league-emblem', attrs: { 'aria-hidden': 'true' } },
    createLeagueShield(),
  );
  const leagueDot = el('span', {
    className: 'tt-league-hero__dot',
    attrs: { 'aria-hidden': 'true' },
  });
  const leagueNameEl = el('span', { className: 'tt-league-hero__name' });
  const leagueFill = el('div', { className: 'tt-progress__fill' });
  const leagueBar = el(
    'div',
    {
      className: 'tt-progress tt-league-bar',
      attrs: {
        role: 'progressbar',
        'aria-label': 'Прогресс до следующего дивизиона',
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': '0',
      },
    },
    leagueFill,
  );
  const leagueNextEl = el('div', { className: 'tt-league-hero__next' });
  const leagueInfo = el(
    'div',
    { className: 'tt-league-hero__info' },
    el('span', { className: 'tt-label', text: 'Текущий дивизион' }),
    el('div', { className: 'tt-league-hero__namerow' }, leagueDot, leagueNameEl),
    leagueBar,
    leagueNextEl,
  );

  const trophiesStat = createStat('Трофеи', 'Трофеи', true);
  const rankStat = createStat('Место', 'Место в таблице лиги', false);
  const divisionStat = createStat('Дивизион', 'Дивизион', false);
  const statsEl = el(
    'div',
    { className: 'tt-league-stats' },
    trophiesStat.element,
    rankStat.element,
    divisionStat.element,
  );

  const hero = el(
    'section',
    { className: 'tt-panel tt-panel--tight tt-league-hero' },
    shieldWrap,
    leagueInfo,
    statsEl,
  );

  // --- Зона повышения, награда и правила трофеев ------------------------------

  const promoLeadText = el('span');
  const promoRewardText = el('span');
  const promoRewardEl = el(
    'span',
    { className: 'tt-league-promo__reward' },
    el('span', { attrs: { 'aria-hidden': 'true' } }, icon('gift', 14)),
    promoRewardText,
  );
  const zoneBadgeEl = el(
    'span',
    { className: 'tt-league-promo__zone', attrs: { 'aria-label': 'Вы в зоне повышения' } },
    el('span', { text: '▲', attrs: { 'aria-hidden': 'true' } }),
    el('span', { text: 'Вы в зоне повышения' }),
  );
  zoneBadgeEl.hidden = true;
  const promoRow = el(
    'div',
    { className: 'tt-league-promo' },
    el(
      'span',
      { className: 'tt-league-promo__lead' },
      el('span', { className: 'tt-league-promo__arrow', text: '▲', attrs: { 'aria-hidden': 'true' } }),
      promoLeadText,
    ),
    promoRewardEl,
    zoneBadgeEl,
  );

  const rulesEl = el(
    'div',
    {
      className: 'tt-league-rules',
      attrs: { role: 'group', 'aria-label': 'Правила начисления трофеев' },
    },
    ...TROPHY_RULES.map((rule) =>
      el('span', {
        className: `tt-league-rule tt-league-rule--${rule.tone}`,
        text: rule.text,
        attrs: { title: rule.text },
      }),
    ),
  );

  const metaPanel = el(
    'section',
    { className: 'tt-panel tt-panel--tight tt-league-meta' },
    promoRow,
    rulesEl,
  );

  // --- Таблица лиги (20 участников) -------------------------------------------

  const tableHead = el(
    'div',
    { className: 'tt-league-tablehead' },
    el('span', { className: 'tt-label', text: `Таблица лиги · ${LEAGUE_TABLE_SIZE} участников` }),
    el(
      'span',
      { className: 'tt-league-tablehead__zone' },
      el('span', { text: '▲', attrs: { 'aria-hidden': 'true' } }),
      el('span', { text: `Топ-${PROMOTION_ZONE_SIZE} — зона повышения` }),
    ),
  );

  const colgroup = el(
    'colgroup',
    null,
    el('col', { className: 'tt-league-col--rank' }),
    el('col', { className: 'tt-league-col--player' }),
    el('col', { className: 'tt-league-col--power' }),
    el('col', { className: 'tt-league-col--score' }),
  );
  const headRow = el(
    'tr',
    null,
    ...TABLE_COLUMNS.map((label, index) =>
      el('th', {
        className: index >= NUMERIC_COLUMN_FROM ? 'tt-league-th--num' : undefined,
        text: label,
        attrs: { scope: 'col' },
      }),
    ),
  );
  const thead = el('thead', null, headRow);
  const tbody = el('tbody');
  const table = el('table', { className: 'tt-league-table' }, colgroup, thead, tbody);
  const scrollEl = el('div', { className: 'tt-league-tablescroll' }, table);
  const tableWrap = el(
    'section',
    { className: 'tt-panel tt-league-tablewrap' },
    tableHead,
    scrollEl,
  );

  const noticeEl = el('div', {
    className: 'tt-league-notice',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });

  const root = el(
    'div',
    { className: 'tt-screen tt-league-screen', attrs: { 'data-screen': 'league' } },
    topbar,
    hero,
    metaPanel,
    tableWrap,
    noticeEl,
  );
  container.append(root);

  // --- Логика экрана ---------------------------------------------------------

  function showNotice(message: string): void {
    if (destroyed) {
      return;
    }
    noticeEl.textContent = message;
    noticeEl.classList.add('is-visible');
    if (noticeTimer !== null) {
      window.clearTimeout(noticeTimer);
    }
    noticeTimer = window.setTimeout(() => {
      noticeTimer = null;
      noticeEl.classList.remove('is-visible');
    }, NOTICE_DURATION_MS);
  }

  function createRow(row: LeagueTableRow): HTMLTableRowElement {
    const classes = ['tt-league-row'];
    if (row.inPromotionZone || row.rank <= PROMOTION_ZONE_SIZE) {
      classes.push('is-promotion');
    }
    if (row.isPlayer) {
      classes.push('is-player');
    }
    if (row.rank >= 1 && row.rank <= PROMOTION_ZONE_SIZE) {
      classes.push(`is-top${row.rank}`);
    }

    const rowEl = el('tr', {
      className: classes.join(' '),
      attrs: {
        'aria-current': row.isPlayer ? 'true' : undefined,
        'data-player': row.isPlayer ? 'true' : undefined,
        'data-rank': String(row.rank),
      },
    });

    const isMedal = row.rank >= 1 && row.rank <= PROMOTION_ZONE_SIZE;
    const rankEl = el('span', {
      className: isMedal
        ? `tt-league-rank is-medal tt-league-rank--${row.rank}`
        : 'tt-league-rank',
      text: String(row.rank),
      attrs: { title: `Место ${row.rank}` },
    });
    const rankTd = el(
      'td',
      { className: 'tt-league-cell tt-league-cell--rank' },
      rankEl,
    );

    const avatarWrap = el('span', {
      className: 'tt-league-avatar',
      attrs: { 'aria-hidden': 'true' },
      html: avatarSvg(row.avatarId, AVATAR_SIZE),
    });
    const nameRow = el('span', { className: 'tt-league-player__namerow' });
    if (row.rank === 1) {
      nameRow.append(icon('crown', 13));
    }
    nameRow.append(el('span', { className: 'tt-league-player__name', text: row.name }));
    if (row.isPlayer) {
      nameRow.append(el('span', { className: 'tt-league-you', text: 'ВЫ' }));
    }

    const tankName = getTankConfig(row.tankId)?.name ?? FALLBACK_TANK_NAME;
    const tankRow = el(
      'span',
      {
        className: 'tt-league-player__tank',
        attrs: { title: `Танк: ${tankName}` },
      },
      icon('tank', 12),
      el('span', { className: 'tt-league-player__tanktext', text: tankName }),
    );
    const playerTd = el(
      'td',
      { className: 'tt-league-cell tt-league-cell--player' },
      el(
        'div',
        { className: 'tt-league-player' },
        avatarWrap,
        el('span', { className: 'tt-league-player__text' }, nameRow, tankRow),
      ),
    );

    const powerTd = el('td', {
      className: 'tt-league-cell tt-league-cell--num tt-league-row__power',
      text: formatNumber(row.power),
    });

    const scoreTd = el(
      'td',
      { className: 'tt-league-cell tt-league-cell--num tt-league-row__score' },
      el(
        'span',
        { className: 'tt-league-score' },
        createTrophyIcon(13),
        el('span', { text: formatNumber(row.score) }),
      ),
    );

    rowEl.append(rankTd, playerTd, powerTd, scoreTd);
    return rowEl;
  }

  function scheduleScrollToPlayer(): void {
    if (scrollRaf !== null) {
      window.cancelAnimationFrame(scrollRaf);
    }
    scrollRaf = window.requestAnimationFrame(() => {
      scrollRaf = null;
      if (destroyed || !playerRowEl) {
        return;
      }
      const viewRect = scrollEl.getBoundingClientRect();
      const rowRect = playerRowEl.getBoundingClientRect();
      if (scrollEl.clientHeight <= 0 || rowRect.height <= 0) {
        return;
      }
      const contentTop = rowRect.top - viewRect.top + scrollEl.scrollTop;
      const target = contentTop - (scrollEl.clientHeight - rowRect.height) / 2;
      const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
      scrollEl.scrollTop = clamp(target, 0, maxScroll);
    });
  }

  function updateHero(summary: LeagueSummary, rows: readonly LeagueTableRow[]): void {
    const { leagueIndex, league, trophies, rank } = summary;
    const nextLeague = leagueIndex < MAX_LEAGUE_INDEX ? getLeagueByIndex(leagueIndex + 1) : null;
    const range = getLeagueTrophyRange(leagueIndex);
    const rewardText = getLeagueTableRewardText(leagueIndex);
    const playerRow = rows.find((row) => row.isPlayer);
    const inPromotionZone = playerRow
      ? playerRow.inPromotionZone
      : rank <= PROMOTION_ZONE_SIZE;

    shieldWrap.style.color = league.color;
    leagueDot.style.background = league.color;
    leagueNameEl.textContent = league.name;
    leagueNameEl.title = `${league.name}: ${formatNumber(range.min)}–${formatNumber(range.max)} трофеев`;

    let percent = 100;
    if (nextLeague) {
      const span = Math.max(1, nextLeague.minTrophies - league.minTrophies);
      percent = clamp(((trophies - league.minTrophies) / span) * 100, 0, 100);
      const left = Math.max(0, nextLeague.minTrophies - trophies);
      leagueNextEl.textContent = `До «${nextLeague.name}»: ${formatTrophies(left)}`;
      leagueBar.setAttribute('aria-label', `Прогресс до дивизиона «${nextLeague.name}»`);
      leagueBar.setAttribute(
        'aria-valuetext',
        `${formatTrophies(trophies)}; до «${nextLeague.name}» осталось ${formatTrophies(left)}`,
      );
    } else {
      leagueNextEl.textContent = 'Максимальный дивизион достигнут';
      leagueBar.setAttribute('aria-label', 'Максимальный дивизион достигнут');
      leagueBar.setAttribute(
        'aria-valuetext',
        `${formatTrophies(trophies)}; максимальный дивизион`,
      );
    }
    leagueNextEl.title = leagueNextEl.textContent;
    leagueFill.style.width = `${percent.toFixed(1)}%`;
    leagueFill.style.background = `linear-gradient(180deg, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 55%), ${league.color}`;
    leagueBar.setAttribute('aria-valuenow', String(Math.round(percent)));

    trophiesStat.textEl.textContent = formatNumber(trophies);
    trophiesStat.element.title = `Трофеи: ${formatNumber(trophies)}`;
    trophiesStat.element.setAttribute('aria-label', `Трофеи: ${formatNumber(trophies)}`);

    rankStat.textEl.textContent = `#${rank}`;
    rankStat.element.title = `Место в лиге: ${rank} из ${LEAGUE_TABLE_SIZE}`;
    rankStat.element.setAttribute(
      'aria-label',
      `Место в лиге: ${rank} из ${LEAGUE_TABLE_SIZE}`,
    );

    divisionStat.textEl.textContent = `${leagueIndex + 1} / ${LEAGUE_DIVISION_COUNT}`;
    divisionStat.element.title = `Дивизион ${leagueIndex + 1} из ${LEAGUE_DIVISION_COUNT}: ${league.name}`;
    divisionStat.element.setAttribute(
      'aria-label',
      `Дивизион ${leagueIndex + 1} из ${LEAGUE_DIVISION_COUNT}: ${league.name}`,
    );

    rankChipText.textContent = `#${rank} · ${league.name}`;
    rankChip.title = `Место в таблице лиги: ${rank} из ${LEAGUE_TABLE_SIZE}`;
    rankChip.setAttribute(
      'aria-label',
      `Рейтинг: ${rank}-е место в дивизионе «${league.name}»`,
    );
    rankDot.style.background = league.color;

    if (rewardText) {
      promoLeadText.textContent = `Топ-${PROMOTION_ZONE_SIZE} переходят в следующую лигу`;
      promoRewardEl.hidden = false;
      promoRewardText.textContent = `Награда: ${rewardText}`;
      promoRewardEl.title = `Награда за переход в следующий дивизион: ${rewardText}`;
    } else {
      promoLeadText.textContent = 'Максимальный дивизион';
      promoRewardEl.hidden = true;
    }

    zoneBadgeEl.hidden = !inPromotionZone;
    table.setAttribute(
      'aria-label',
      `Таблица лиги «${league.name}», ${LEAGUE_TABLE_SIZE} участников`,
    );
  }

  function renderTable(rows: readonly LeagueTableRow[], playerRow: LeagueTableRow | undefined): void {
    const prevScrollTop = scrollEl.scrollTop;
    clear(tbody);
    playerRowEl = null;
    for (const row of rows) {
      const rowEl = createRow(row);
      if (row.isPlayer) {
        playerRowEl = rowEl;
      }
      tbody.append(rowEl);
    }
    const rank = playerRow?.rank ?? null;
    if (lastRank === null || rank !== lastRank) {
      lastRank = rank;
      scheduleScrollToPlayer();
    } else {
      scrollEl.scrollTop = prevScrollTop;
    }
  }

  function applyProgress(progress: GameProgress, initial: boolean): void {
    const summary = getLeagueSummary(progress);
    const rows = buildLeagueTable(progress);
    const playerRow = rows.find((row) => row.isPlayer);
    const prevRank = lastRank;
    const prevLeagueIndex = lastLeagueIndex;

    updateHero(summary, rows);
    renderTable(rows, playerRow);
    lastLeagueIndex = summary.leagueIndex;

    if (!initial && prevRank !== null) {
      if (summary.leagueIndex !== prevLeagueIndex) {
        showNotice(`Дивизион «${summary.league.name}» — вы на ${summary.rank}-м месте`);
      } else if (summary.rank < prevRank) {
        showNotice(`Вы поднялись на ${summary.rank}-е место в лиге «${summary.league.name}»`);
      } else if (summary.rank > prevRank) {
        showNotice(`Вы опустились на ${summary.rank}-е место в лиге «${summary.league.name}»`);
      }
    }
  }

  applyProgress(lastProgress, true);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    applyProgress(state.progress, false);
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
      if (noticeTimer !== null) {
        window.clearTimeout(noticeTimer);
        noticeTimer = null;
      }
      backButton.destroy();
      playerRowEl = null;
      root.remove();
    },
  };
};
