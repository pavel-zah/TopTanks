// Экран «Навыки и Командиры» (S8): 6 глобальных навыков 0..5 (монеты + шестерёнки),
// 4 командира (открываются с 3 уровня, покупка за кристаллы, выбор активного).
// Чистый DOM/CSS/SVG, подписка на MetaStore и очистка в destroy().

import {
  clear,
  createButton3D,
  createCurrencyPill,
  el,
  formatNumber,
  icon,
} from '../index';
import type {
  Button3DHandle,
  Button3DOptions,
  Button3DScheme,
  CurrencyPillHandle,
  IconName,
} from '../index';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import {
  CAPTAIN_DEFS,
  CAPTAINS_UNLOCK_PLAYER_LEVEL,
  MAX_SKILL_LEVEL,
  SKILL_DEFS,
  getSkillUpgradeCost,
} from '../../../meta/config/index.ts';
import type { CaptainDef, SkillDef, SkillUpgradeCost } from '../../../meta/config/index.ts';
import {
  canUnlockCaptain,
  canUpgradeSkill,
  getSkillLevel,
  isCaptainsUnlocked,
} from '../../../meta/logic/loadout.ts';
import type { GameProgress } from '../../../meta/types.ts';

const STYLE_ID = 'tt-s8-skills';
const SCREEN_TITLE = 'НАВЫКИ И КОМАНДИРЫ';
const BACK_SCREEN = 'hub';
const SKILLS_HEADING_ID = 'tt-skills-heading';
const CAPTAINS_HEADING_ID = 'tt-skills-captains-heading';

const SKILLS_SECTION_TITLE = 'Глобальные навыки';
const SKILLS_SECTION_HINT = 'Пассивные бонусы, которые действуют на все танки сразу.';
const CAPTAINS_SECTION_TITLE = 'Командиры';
const CAPTAINS_SECTION_HINT = 'Выберите одного активного командира — его пассивка работает в каждом бою.';
const CAPTAINS_LOCKED_TEXT = `Откроется на ${CAPTAINS_UNLOCK_PLAYER_LEVEL} уровне игрока`;
const CAPTAIN_ACTIVE_BADGE = 'АКТИВЕН';
const CAPTAIN_UNLOCKED_BADGE = 'ОТКРЫТ';
const SKILL_MAX_BADGE = 'МАКС';
const SKILL_MAX_NOTE = 'Максимальный уровень';
const CAPTAIN_LOCKED_NOTE = 'Закрыто';
const SKILL_DEFAULT_HINT = 'Улучшение сейчас недоступно';
const TOAST_SKILL_UPGRADED_PREFIX = 'Навык улучшен: ';
const TOAST_SKILL_UPGRADE_FAILED = 'Не хватает монет или шестерёнок для улучшения навыка';
const TOAST_CAPTAIN_UNLOCKED_PREFIX = 'Командир открыт: ';
const TOAST_CAPTAIN_UNLOCK_FAILED = 'Не удалось открыть командира';
const TOAST_CAPTAIN_SELECTED_PREFIX = 'Командир выбран: ';
const TOAST_CAPTAIN_SELECT_FAILED = 'Не удалось выбрать командира';
const TOAST_CAPTAIN_REMOVED = 'Активный командир снят';
const TOAST_CAPTAIN_REMOVE_FAILED = 'Не удалось снять командира';
const SKILL_ICON_SIZE = 26;
const CAPTAIN_ICON_SIZE = 24;
const COST_ICON_SIZE = 15;

interface SkillVisual {
  iconName: IconName;
  accent: string;
}

const DEFAULT_SKILL_VISUAL: SkillVisual = { iconName: 'star', accent: '#c4b5fd' };

const SKILL_VISUALS: Readonly<Record<string, SkillVisual>> = {
  engineer: { iconName: 'fire', accent: '#fb923c' },
  mechanic: { iconName: 'tank', accent: '#60a5fa' },
  scout: { iconName: 'progress', accent: '#38bdf8' },
  marauder: { iconName: 'coin', accent: '#fbbf24' },
  pyro: { iconName: 'skull', accent: '#f87171' },
  lucky: { iconName: 'star', accent: '#a3e635' },
};

interface CaptainVisual {
  rarityLabel: string;
  color: string;
  iconName: IconName;
}

const DEFAULT_CAPTAIN_VISUAL: CaptainVisual = {
  rarityLabel: 'Командир',
  color: '#c4b5fd',
  iconName: 'crown',
};

const CAPTAIN_VISUALS: Readonly<Record<string, CaptainVisual>> = {
  sergeant: { rarityLabel: 'Обычный', color: '#94a3b8', iconName: 'fire' },
  storm: { rarityLabel: 'Редкий', color: '#38bdf8', iconName: 'weapon' },
  cryo: { rarityLabel: 'Эпический', color: '#a855f7', iconName: 'gift' },
  titan: { rarityLabel: 'Легендарный', color: '#fbbf24', iconName: 'crown' },
};

const SKILLS_CSS = `
.tt-skills-topbar { flex-wrap: wrap; row-gap: 6px; }
.tt-skills-topbar__right { margin-left: auto; flex-wrap: nowrap; }
.tt-skills-title {
  margin: 0;
  font-size: clamp(18px, 2.5vw, 28px);
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.tt-skills-scroll {
  display: flex;
  flex-direction: column;
  gap: var(--tt-gap-md);
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
}

.tt-skills-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-skills-section__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 10px;
  min-width: 0;
}
.tt-skills-section__title {
  margin: 0;
  color: var(--tt-text);
  font-size: 15px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.55);
}
.tt-skills-section__hint {
  margin: 0;
  color: var(--tt-text-muted);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
}
.tt-skills-section__hint[hidden] { display: none; }
.tt-skills-section__badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  padding: 3px 10px;
  border: 1px solid var(--tt-panel-border);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.58);
  color: var(--tt-text-soft);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-skills-section__badge svg { display: block; width: 14px; height: 14px; }

.tt-skills-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(290px, 100%), 1fr));
  align-content: start;
  gap: var(--tt-gap-sm);
  min-width: 0;
}
.tt-captains-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
  align-content: start;
  gap: var(--tt-gap-sm);
  min-width: 0;
}
.tt-skills-captains-body {
  display: flex;
  flex-direction: column;
  gap: var(--tt-gap-sm);
  min-width: 0;
}

/* --- Карточка навыка ------------------------------------------------------ */

.tt-card.tt-skill-card {
  --skill-accent: #c4b5fd;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 10px 12px;
}
.tt-card.tt-skill-card.is-max {
  border-color: rgba(253, 224, 71, 0.5);
}
.tt-skill-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tt-skill-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border: 1px solid var(--skill-accent);
  border-radius: 12px;
  background: radial-gradient(circle at 50% 40%, rgba(124, 92, 214, 0.3), rgba(15, 8, 40, 0.72) 78%);
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.14),
    0 3px 8px rgba(8, 3, 28, 0.32);
}
.tt-skill-card__icon svg { display: block; width: 26px; height: 26px; }
.tt-skill-card__titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-skill-card__title {
  margin: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.5);
}
.tt-skill-card__max {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  padding: 2px 8px;
  border: 1px solid rgba(253, 224, 71, 0.65);
  border-radius: var(--tt-radius-pill);
  background: linear-gradient(180deg, #fde047, #eab308);
  color: #3b2004;
  font-size: 10px;
  font-weight: 800;
  line-height: 1.3;
  letter-spacing: 0.05em;
  white-space: nowrap;
  box-shadow: 0 1px 0 #a16207;
}
.tt-skill-card__level-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tt-skill-pips {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}
.tt-skill-pip {
  display: block;
  width: 18px;
  height: 8px;
  border: 1px solid rgba(196, 181, 253, 0.35);
  border-radius: var(--tt-radius-pill);
  background: rgba(10, 4, 30, 0.55);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.35);
}
.tt-skill-pip.is-filled {
  border-color: rgba(253, 224, 71, 0.75);
  background: linear-gradient(180deg, #fde047, #eab308);
  box-shadow:
    0 0 6px rgba(253, 224, 71, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.45);
}
.tt-skill-card__level-text {
  color: var(--tt-text-soft);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-skill-card__desc {
  margin: 0;
  color: var(--tt-text-soft);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
}
.tt-skill-card__bonus {
  margin: 0;
  color: #fde68a;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.tt-skill-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 8px;
  margin-top: auto;
  min-width: 0;
}
.tt-skill-costs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
}
.tt-skill-cost {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px 2px 4px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.52);
  color: var(--tt-text-soft);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-skill-cost svg { display: block; width: 15px; height: 15px; }
.tt-skill-cost.is-short {
  border-color: rgba(248, 113, 113, 0.6);
  color: #fca5a5;
}
.tt-skill-card__max-note {
  color: #fde68a;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}
.tt-skill-card__footer .tt-btn { flex: 0 0 auto; min-width: 108px; }

/* --- Карточка командира --------------------------------------------------- */

.tt-card.tt-captain-card {
  --cap-color: #c4b5fd;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 10px 12px;
  border-left: 3px solid var(--cap-color);
}
.tt-card.tt-captain-card.is-active {
  border-color: #fde047;
  border-left-color: var(--cap-color);
  box-shadow:
    0 0 0 2px rgba(253, 224, 71, 0.32),
    0 0 18px rgba(253, 224, 71, 0.22),
    0 6px 14px rgba(8, 3, 28, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.tt-card.tt-captain-card.is-locked-level {
  opacity: 0.68;
  filter: saturate(0.55);
}
.tt-captain-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tt-captain-card__emblem {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 42px;
  height: 42px;
  border: 1px solid var(--cap-color, #c4b5fd);
  border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, rgba(255, 255, 255, 0.18), rgba(15, 8, 40, 0.55) 75%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    0 3px 8px rgba(8, 3, 28, 0.35);
}
.tt-captain-card__emblem > svg { display: block; width: 24px; height: 24px; }
.tt-captain-card__emblem-lock {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(10, 4, 28, 0.64);
  color: #ede9fe;
}
.tt-captain-card__emblem-lock svg { display: block; width: 19px; height: 19px; }
.tt-captain-card__titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-captain-card__name {
  margin: 0;
  color: #ffffff;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.02em;
  overflow-wrap: anywhere;
  text-shadow: 0 1px 0 rgba(20, 8, 50, 0.5);
}
.tt-captain-card__rarity {
  color: var(--cap-color, #c4b5fd);
  font-size: 10px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.tt-captain-card__status {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  padding: 2px 8px;
  border-radius: var(--tt-radius-pill);
  font-size: 9px;
  font-weight: 800;
  line-height: 1.35;
  letter-spacing: 0.05em;
  white-space: nowrap;
}
.tt-captain-card__status svg { display: block; width: 11px; height: 11px; }
.tt-captain-card__status--active {
  border: 1px solid rgba(253, 224, 71, 0.7);
  background: linear-gradient(180deg, #fde047, #eab308);
  color: #3b2004;
  box-shadow: 0 1px 0 #a16207;
}
.tt-captain-card__status--unlocked {
  border: 1px solid rgba(163, 230, 53, 0.55);
  background: rgba(63, 98, 18, 0.55);
  color: #d9f99d;
}
.tt-captain-card__desc {
  margin: 0;
  flex: 1 1 auto;
  color: var(--tt-text-soft);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
}
.tt-captain-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 8px;
  margin-top: auto;
  min-width: 0;
}
.tt-captain-cost {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  min-height: 28px;
  padding: 2px 9px 2px 5px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: var(--tt-radius-pill);
  background: rgba(15, 8, 40, 0.6);
  color: #fef3c7;
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tt-captain-cost svg { display: block; width: 17px; height: 17px; }
.tt-captain-cost.is-free {
  border-color: rgba(163, 230, 53, 0.45);
  color: #d9f99d;
}
.tt-captain-cost.is-short {
  border-color: rgba(248, 113, 113, 0.55);
  color: #fca5a5;
}
.tt-captain-card__footer .tt-btn { flex: 0 0 auto; min-width: 112px; }
.tt-captain-card__locked-note {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--tt-text-muted);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}
.tt-captain-card__locked-note svg { display: block; width: 14px; height: 14px; }

/* --- Замок секции командиров ---------------------------------------------- */

.tt-skills-lock {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid rgba(253, 224, 71, 0.4);
  border-radius: var(--tt-radius-md);
  background: linear-gradient(180deg, rgba(120, 53, 15, 0.34), rgba(30, 15, 68, 0.62));
  box-shadow:
    0 6px 14px rgba(8, 3, 28, 0.3),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}
.tt-skills-lock__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 38px;
  height: 38px;
  border: 1px solid rgba(253, 224, 71, 0.45);
  border-radius: 50%;
  background: rgba(15, 8, 40, 0.6);
  color: #fde68a;
}
.tt-skills-lock__icon svg { display: block; width: 22px; height: 22px; }
.tt-skills-lock__body { min-width: 0; }
.tt-skills-lock__title {
  margin: 0;
  color: #fef3c7;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.02em;
}
.tt-skills-lock__text {
  margin: 2px 0 0;
  color: #fde68a;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
}

@media (max-width: 520px) {
  .tt-skills-topbar__left { width: 100%; }
  .tt-skills-title { font-size: clamp(15px, 4.7vw, 19px); letter-spacing: 0.02em; }
  .tt-skills-topbar__right { margin-left: 0; width: 100%; flex-wrap: wrap; }
  .tt-skills-scroll { gap: 10px; }
  .tt-skill-card__footer .tt-btn,
  .tt-captain-card__footer .tt-btn { flex: 1 1 auto; min-width: 0; }
}

@media (max-height: 460px) {
  .tt-skills-title { font-size: 17px; }
  .tt-skills-scroll { gap: 8px; }
  .tt-skills-section { gap: 4px; }
  .tt-skills-section__title { font-size: 12px; }
  .tt-skills-section__hint { font-size: 10px; }
  .tt-skills-section__badge { padding: 2px 8px; font-size: 11px; }
  .tt-skills-section__badge svg { width: 12px; height: 12px; }
  .tt-skills-grid,
  .tt-captains-grid { gap: 6px; }
  .tt-skills-captains-body { gap: 6px; }
  .tt-card.tt-skill-card,
  .tt-card.tt-captain-card { gap: 4px; padding: 6px 8px; }
  .tt-skill-card__head,
  .tt-captain-card__head { gap: 6px; }
  .tt-skill-card__icon {
    width: 30px;
    height: 30px;
    border-radius: 9px;
  }
  .tt-skill-card__icon svg { width: 19px; height: 19px; }
  .tt-skill-card__title,
  .tt-captain-card__name { font-size: 12px; }
  .tt-skill-card__max { padding: 1px 6px; font-size: 8.5px; }
  .tt-skill-pip { width: 14px; height: 6px; }
  .tt-skill-card__level-row { gap: 6px; }
  .tt-skill-card__level-text { font-size: 10px; }
  .tt-skill-card__desc,
  .tt-captain-card__desc { font-size: 10px; line-height: 1.25; }
  .tt-skill-card__bonus { font-size: 10px; }
  .tt-skill-cost { padding: 1px 6px 1px 3px; font-size: 10px; }
  .tt-skill-cost svg { width: 13px; height: 13px; }
  .tt-skill-card__max-note { font-size: 10px; }
  .tt-captain-card__emblem { width: 32px; height: 32px; }
  .tt-captain-card__emblem > svg { width: 18px; height: 18px; }
  .tt-captain-card__emblem-lock svg { width: 15px; height: 15px; }
  .tt-captain-card__rarity { font-size: 9px; }
  .tt-captain-card__status { padding: 1px 6px; font-size: 8px; }
  .tt-captain-cost { min-height: 24px; padding: 1px 7px 1px 4px; font-size: 11px; }
  .tt-captain-cost svg { width: 14px; height: 14px; }
  .tt-skill-card__footer .tt-btn,
  .tt-captain-card__footer .tt-btn { min-height: 28px; padding: 4px 8px; font-size: 11px; }
  .tt-skills-lock { gap: 8px; padding: 6px 8px; }
  .tt-skills-lock__icon { width: 30px; height: 30px; }
  .tt-skills-lock__icon svg { width: 18px; height: 18px; }
  .tt-skills-lock__title { font-size: 11px; }
  .tt-skills-lock__text { font-size: 10px; }
}
`;

function ensureSkillsStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = SKILLS_CSS;
  document.head.append(style);
}

function coinsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'монета';
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'монеты';
  }
  return 'монет';
}

function partsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'шестерёнка';
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'шестерёнки';
  }
  return 'шестерёнок';
}

function crystalsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return 'кристалл';
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'кристалла';
  }
  return 'кристаллов';
}

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function formatCostLabel(cost: SkillUpgradeCost): string {
  return `${formatNumber(cost.coins)} ${coinsWord(cost.coins)} и ${formatNumber(cost.parts)} ${partsWord(cost.parts)}`;
}

function formatPercent(level: number, valuePerLevel: number): number {
  return Math.round(level * valuePerLevel * 100);
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  ensureSkillsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let actionButtons: Button3DHandle[] = [];

  // --- Верхняя панель --------------------------------------------------------

  const backButton = createButton3D({
    label: 'Назад',
    scheme: 'neutral',
    size: 'sm',
    icon: 'back',
    onClick: () => ctx.navigate(BACK_SCREEN),
  });
  const titleEl = el('h1', { className: 'tt-title tt-skills-title', text: SCREEN_TITLE });
  const gemsPill: CurrencyPillHandle = createCurrencyPill({
    kind: 'gems',
    value: lastProgress.gems,
  });
  const coinsPill: CurrencyPillHandle = createCurrencyPill({
    kind: 'coins',
    value: lastProgress.coins,
  });
  const partsPill: CurrencyPillHandle = createCurrencyPill({
    kind: 'parts',
    value: lastProgress.parts,
  });

  const topbar = el(
    'header',
    { className: 'tt-topbar tt-skills-topbar' },
    el(
      'div',
      { className: 'tt-topbar__group tt-skills-topbar__left' },
      backButton.element,
      titleEl,
    ),
    el(
      'div',
      { className: 'tt-topbar__group tt-topbar__group--right tt-skills-topbar__right' },
      gemsPill.element,
      coinsPill.element,
      partsPill.element,
    ),
  );

  // --- Секция «Глобальные навыки» -------------------------------------------

  const skillsBadgeEl = el('span', { className: 'tt-skills-section__badge' });
  const skillsGrid = el('div', { className: 'tt-skills-grid' });
  const skillsSection = el(
    'section',
    {
      className: 'tt-skills-section',
      attrs: { 'aria-labelledby': SKILLS_HEADING_ID },
    },
    el(
      'div',
      { className: 'tt-skills-section__head' },
      el('h2', {
        className: 'tt-skills-section__title',
        text: SKILLS_SECTION_TITLE,
        attrs: { id: SKILLS_HEADING_ID },
      }),
      skillsBadgeEl,
    ),
    el('p', { className: 'tt-skills-section__hint', text: SKILLS_SECTION_HINT }),
    skillsGrid,
  );

  // --- Секция «Командиры» ---------------------------------------------------

  const captainsHintEl = el('p', { className: 'tt-skills-section__hint' });
  const captainsBody = el('div', { className: 'tt-skills-captains-body' });
  const captainsSection = el(
    'section',
    {
      className: 'tt-skills-section',
      attrs: { 'aria-labelledby': CAPTAINS_HEADING_ID },
    },
    el(
      'div',
      { className: 'tt-skills-section__head' },
      el('h2', {
        className: 'tt-skills-section__title',
        text: CAPTAINS_SECTION_TITLE,
        attrs: { id: CAPTAINS_HEADING_ID },
      }),
    ),
    captainsHintEl,
    captainsBody,
  );

  const scrollEl = el(
    'div',
    { className: 'tt-scroll-y tt-skills-scroll' },
    skillsSection,
    captainsSection,
  );

  const root = el(
    'div',
    {
      className: 'tt-screen tt-skills-screen',
      attrs: { 'data-screen': 'skills' },
    },
    topbar,
    scrollEl,
  );
  container.append(root);

  // --- Действия --------------------------------------------------------------

  function addActionButton(options: Button3DOptions): Button3DHandle {
    const handle = createButton3D(options);
    actionButtons.push(handle);
    return handle;
  }

  function handleUpgradeSkill(def: SkillDef): void {
    if (destroyed) {
      return;
    }
    if (ctx.store.upgradeSkill(def.id)) {
      ctx.toast(`${TOAST_SKILL_UPGRADED_PREFIX}${def.title}`);
      return;
    }
    ctx.toast(TOAST_SKILL_UPGRADE_FAILED);
  }

  function handleUnlockCaptain(def: CaptainDef): void {
    if (destroyed) {
      return;
    }
    if (ctx.store.unlockCaptain(def.id)) {
      ctx.toast(`${TOAST_CAPTAIN_UNLOCKED_PREFIX}${def.title}`);
      return;
    }
    const progress = ctx.store.getState().progress;
    if (!isCaptainsUnlocked(progress)) {
      ctx.toast(CAPTAINS_LOCKED_TEXT);
      return;
    }
    if (progress.meta.unlockedCaptains.includes(def.id)) {
      ctx.toast(`Командир уже открыт: ${def.title}`);
      return;
    }
    const gems = toNonNegativeInt(progress.gems);
    if (def.gemCost > gems) {
      const short = def.gemCost - gems;
      ctx.toast(`Не хватает ${formatNumber(short)} ${crystalsWord(short)} на командира «${def.title}»`);
      return;
    }
    ctx.toast(`${TOAST_CAPTAIN_UNLOCK_FAILED}: ${def.title}`);
  }

  function handleSelectCaptain(captainId: string | null, def: CaptainDef): void {
    if (destroyed) {
      return;
    }
    if (ctx.store.selectCaptain(captainId)) {
      ctx.toast(
        captainId === null ? TOAST_CAPTAIN_REMOVED : `${TOAST_CAPTAIN_SELECTED_PREFIX}${def.title}`,
      );
      return;
    }
    ctx.toast(
      captainId === null ? TOAST_CAPTAIN_REMOVE_FAILED : `${TOAST_CAPTAIN_SELECT_FAILED}: ${def.title}`,
    );
  }

  // --- Создание карточек -----------------------------------------------------

  function createCostChip(
    iconName: 'coin' | 'parts',
    amount: number,
    enough: boolean,
    title: string,
  ): HTMLElement {
    return el(
      'span',
      {
        className: enough ? 'tt-skill-cost' : 'tt-skill-cost is-short',
        attrs: {
          title: enough ? `${title}: ${formatNumber(amount)}` : `${title}: ${formatNumber(amount)} (не хватает)`,
        },
      },
      icon(iconName, COST_ICON_SIZE),
      el('span', { text: formatNumber(amount) }),
    );
  }

  function createSkillCard(def: SkillDef, level: number, progress: GameProgress): HTMLElement {
    const visual = SKILL_VISUALS[def.id] ?? DEFAULT_SKILL_VISUAL;
    const isMax = level >= MAX_SKILL_LEVEL;
    const cost = isMax ? null : getSkillUpgradeCost(def.id, level);

    const iconWrap = el('span', {
      className: 'tt-skill-card__icon',
      attrs: { 'aria-hidden': 'true' },
    });
    iconWrap.append(icon(visual.iconName, SKILL_ICON_SIZE));

    const head = el(
      'div',
      { className: 'tt-skill-card__head' },
      iconWrap,
      el(
        'div',
        { className: 'tt-skill-card__titles' },
        el('h3', {
          className: 'tt-skill-card__title',
          text: def.title,
          attrs: { title: def.title },
        }),
      ),
    );
    if (isMax) {
      head.append(
        el('span', {
          className: 'tt-skill-card__max',
          text: SKILL_MAX_BADGE,
          attrs: { title: SKILL_MAX_NOTE },
        }),
      );
    }

    const pips = el('span', {
      className: 'tt-skill-pips',
      attrs: {
        role: 'img',
        'aria-label': `Уровень навыка «${def.title}»: ${level} из ${MAX_SKILL_LEVEL}`,
      },
    });
    for (let index = 0; index < MAX_SKILL_LEVEL; index += 1) {
      pips.append(
        el('span', {
          className: index < level ? 'tt-skill-pip is-filled' : 'tt-skill-pip',
          attrs: { 'aria-hidden': 'true' },
        }),
      );
    }
    const levelRow = el(
      'div',
      { className: 'tt-skill-card__level-row' },
      pips,
      el('span', {
        className: 'tt-skill-card__level-text',
        text: `Ур. ${level}/${MAX_SKILL_LEVEL}`,
      }),
    );

    const descEl = el('p', { className: 'tt-skill-card__desc', text: def.description });
    const bonusEl = el('p', {
      className: 'tt-skill-card__bonus',
      text: `Бонус сейчас: +${formatPercent(level, def.valuePerLevel)}%`,
    });

    const footer = el('div', { className: 'tt-skill-card__footer' });
    if (isMax) {
      footer.append(el('span', { className: 'tt-skill-card__max-note', text: SKILL_MAX_NOTE }));
      const button = addActionButton({
        label: 'Максимум',
        scheme: 'gold',
        size: 'sm',
        icon: 'check',
        disabled: true,
        onClick: () => undefined,
      });
      button.element.title = SKILL_MAX_NOTE;
      button.element.setAttribute(
        'aria-label',
        `Навык «${def.title}» прокачан до максимума (${MAX_SKILL_LEVEL} из ${MAX_SKILL_LEVEL})`,
      );
      footer.append(button.element);
    } else if (cost) {
      const coinsEnough = toNonNegativeInt(progress.coins) >= cost.coins;
      const partsEnough = toNonNegativeInt(progress.parts) >= cost.parts;
      const costsEl = el(
        'div',
        { className: 'tt-skill-costs' },
        createCostChip('coin', cost.coins, coinsEnough, 'Монеты'),
        createCostChip('parts', cost.parts, partsEnough, 'Шестерёнки'),
      );
      const canUpgrade = canUpgradeSkill(progress, def.id);
      const button = addActionButton({
        label: 'Улучшить',
        scheme: 'green',
        size: 'sm',
        disabled: !canUpgrade,
        onClick: () => handleUpgradeSkill(def),
      });
      if (canUpgrade) {
        const hint = `Улучшить навык «${def.title}» за ${formatCostLabel(cost)}`;
        button.element.title = hint;
        button.element.setAttribute('aria-label', hint);
      } else {
        const shortCoins = Math.max(0, cost.coins - toNonNegativeInt(progress.coins));
        const shortParts = Math.max(0, cost.parts - toNonNegativeInt(progress.parts));
        const lack: string[] = [];
        if (shortCoins > 0) {
          lack.push(`${formatNumber(shortCoins)} ${coinsWord(shortCoins)}`);
        }
        if (shortParts > 0) {
          lack.push(`${formatNumber(shortParts)} ${partsWord(shortParts)}`);
        }
        const hint = lack.length > 0 ? `Не хватает: ${lack.join(', ')}` : SKILL_DEFAULT_HINT;
        button.element.title = hint;
        button.element.setAttribute(
          'aria-label',
          `Улучшить навык «${def.title}» пока нельзя: ${hint}`,
        );
      }
      footer.append(costsEl, button.element);
    }

    return el(
      'article',
      {
        className: `tt-card tt-skill-card${isMax ? ' is-max' : ''}`,
        attrs: {
          'aria-label': `Навык «${def.title}», уровень ${level} из ${MAX_SKILL_LEVEL}`,
        },
        dataset: { skillId: def.id, skillLevel: String(level) },
        style: { '--skill-accent': visual.accent },
      },
      head,
      levelRow,
      descEl,
      bonusEl,
      footer,
    );
  }

  function createCaptainCost(def: CaptainDef, gemsValue: number, unlocked: boolean): HTMLElement {
    if (def.gemCost <= 0) {
      return el(
        'span',
        { className: 'tt-captain-cost is-free' },
        icon('gift', 17),
        el('span', { text: 'Бесплатно' }),
      );
    }
    const gems = toNonNegativeInt(gemsValue);
    const short = !unlocked && gems < def.gemCost;
    return el(
      'span',
      {
        className: short ? 'tt-captain-cost is-short' : 'tt-captain-cost',
        attrs: { title: `Кристаллы: ${formatNumber(def.gemCost)}` },
      },
      icon('gem', 17),
      el('span', { text: formatNumber(def.gemCost) }),
    );
  }

  function createLockedCaptainCard(def: CaptainDef): HTMLElement {
    const visual = CAPTAIN_VISUALS[def.id] ?? DEFAULT_CAPTAIN_VISUAL;
    const emblem = el('span', {
      className: 'tt-captain-card__emblem',
      attrs: { 'aria-hidden': 'true' },
    });
    emblem.append(icon(visual.iconName, CAPTAIN_ICON_SIZE));
    const lockOverlay = el('span', {
      className: 'tt-captain-card__emblem-lock',
      attrs: { 'aria-hidden': 'true' },
    });
    lockOverlay.append(icon('lock', 19));
    emblem.append(lockOverlay);

    return el(
      'article',
      {
        className: 'tt-card tt-captain-card is-locked-level',
        attrs: {
          'aria-disabled': 'true',
          'aria-label': `${def.title}, ${visual.rarityLabel}. ${CAPTAINS_LOCKED_TEXT}`,
        },
        dataset: { captain: def.id },
        style: { '--cap-color': visual.color },
      },
      el(
        'div',
        { className: 'tt-captain-card__head' },
        emblem,
        el(
          'div',
          { className: 'tt-captain-card__titles' },
          el('h3', { className: 'tt-captain-card__name', text: def.title }),
          el('span', { className: 'tt-captain-card__rarity', text: visual.rarityLabel }),
        ),
      ),
      el('p', { className: 'tt-captain-card__desc', text: def.description }),
      el(
        'div',
        { className: 'tt-captain-card__footer' },
        el(
          'span',
          { className: 'tt-captain-card__locked-note' },
          icon('lock', 14),
          el('span', { text: CAPTAIN_LOCKED_NOTE }),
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
    const visual = CAPTAIN_VISUALS[def.id] ?? DEFAULT_CAPTAIN_VISUAL;
    const isActive = unlocked && active;

    const emblem = el('span', {
      className: 'tt-captain-card__emblem',
      attrs: { 'aria-hidden': 'true' },
    });
    emblem.append(icon(visual.iconName, CAPTAIN_ICON_SIZE));

    const head = el(
      'div',
      { className: 'tt-captain-card__head' },
      emblem,
      el(
        'div',
        { className: 'tt-captain-card__titles' },
        el('h3', { className: 'tt-captain-card__name', text: def.title }),
        el('span', { className: 'tt-captain-card__rarity', text: visual.rarityLabel }),
      ),
    );
    if (isActive) {
      const badge = el('span', {
        className: 'tt-captain-card__status tt-captain-card__status--active',
      });
      badge.append(icon('check', 11), el('span', { text: CAPTAIN_ACTIVE_BADGE }));
      head.append(badge);
    } else if (unlocked) {
      const badge = el('span', {
        className: 'tt-captain-card__status tt-captain-card__status--unlocked',
      });
      badge.append(icon('check', 11), el('span', { text: CAPTAIN_UNLOCKED_BADGE }));
      head.append(badge);
    }

    const descEl = el('p', { className: 'tt-captain-card__desc', text: def.description });
    const footer = el('div', { className: 'tt-captain-card__footer' });

    if (unlocked) {
      footer.append(createCaptainCost(def, progress.gems, true));
      if (isActive) {
        const button = addActionButton({
          label: 'Снять',
          scheme: 'neutral',
          size: 'sm',
          onClick: () => handleSelectCaptain(null, def),
        });
        const hint = `Снять активного командира «${def.title}»`;
        button.element.title = hint;
        button.element.setAttribute('aria-label', hint);
        footer.append(button.element);
      } else {
        const button = addActionButton({
          label: 'Выбрать',
          scheme: 'green',
          size: 'sm',
          icon: 'check',
          onClick: () => handleSelectCaptain(def.id, def),
        });
        const hint = `Сделать командира «${def.title}» активным`;
        button.element.title = hint;
        button.element.setAttribute('aria-label', hint);
        footer.append(button.element);
      }
    } else {
      const canUnlock = canUnlockCaptain(progress, def.id);
      const paid = def.gemCost > 0;
      const scheme: Button3DScheme = paid ? 'gold' : 'green';
      const button = addActionButton({
        label: paid ? `Открыть за ${formatNumber(def.gemCost)}` : 'Открыть',
        scheme,
        size: 'sm',
        icon: paid ? 'gem' : 'gift',
        disabled: !canUnlock,
        onClick: () => handleUnlockCaptain(def),
      });
      if (canUnlock) {
        const hint = paid
          ? `Открыть командира «${def.title}» за ${formatNumber(def.gemCost)} ${crystalsWord(def.gemCost)}`
          : `Открыть бесплатного командира «${def.title}»`;
        button.element.title = hint;
        button.element.setAttribute('aria-label', hint);
      } else {
        const gems = toNonNegativeInt(progress.gems);
        const short = Math.max(0, def.gemCost - gems);
        const hint = paid
          ? `Не хватает ${formatNumber(short)} ${crystalsWord(short)} (цена ${formatNumber(def.gemCost)}, у вас ${formatNumber(gems)})`
          : 'Командир сейчас недоступен';
        button.element.title = hint;
        button.element.setAttribute(
          'aria-label',
          `Открыть командира «${def.title}» пока нельзя: ${hint}`,
        );
      }
      footer.append(createCaptainCost(def, progress.gems, false), button.element);
    }

    return el(
      'article',
      {
        className: `tt-card tt-captain-card${isActive ? ' is-active' : ''}${unlocked ? ' is-unlocked' : ''}`,
        attrs: {
          'aria-label': `${def.title}, ${visual.rarityLabel}${
            isActive ? '. Активен' : unlocked ? '. Открыт' : ''
          }`,
        },
        dataset: { captain: def.id },
        style: { '--cap-color': visual.color },
      },
      head,
      descEl,
      footer,
    );
  }

  function createCaptainsLockBanner(progress: GameProgress): HTMLElement {
    const level = Math.max(1, Math.floor(Number.isFinite(progress.playerLevel) ? progress.playerLevel : 1));
    const iconWrap = el('span', {
      className: 'tt-skills-lock__icon',
      attrs: { 'aria-hidden': 'true' },
    });
    iconWrap.append(icon('lock', 22));
    return el(
      'div',
      { className: 'tt-skills-lock', attrs: { role: 'status' } },
      iconWrap,
      el(
        'div',
        { className: 'tt-skills-lock__body' },
        el('p', { className: 'tt-skills-lock__title', text: CAPTAINS_LOCKED_TEXT }),
        el('p', {
          className: 'tt-skills-lock__text',
          text: `Ваш уровень: ${level}. Командиры откроются, когда вы достигнете ${CAPTAINS_UNLOCK_PLAYER_LEVEL} уровня.`,
        }),
      ),
    );
  }

  // --- Отрисовка -------------------------------------------------------------

  function updateTopbar(progress: GameProgress): void {
    gemsPill.setValue(progress.gems);
    coinsPill.setValue(progress.coins);
    partsPill.setValue(progress.parts);
  }

  function renderSkills(progress: GameProgress): void {
    let totalLevel = 0;
    for (const def of SKILL_DEFS) {
      const level = getSkillLevel(progress, def.id);
      totalLevel += level;
      skillsGrid.append(createSkillCard(def, level, progress));
    }
    const maxTotal = SKILL_DEFS.length * MAX_SKILL_LEVEL;
    clear(skillsBadgeEl);
    skillsBadgeEl.append(
      icon('star', 14),
      el('span', { text: `Прокачано: ${totalLevel} / ${maxTotal}` }),
    );
  }

  function renderCaptains(progress: GameProgress): void {
    const unlockedByLevel = isCaptainsUnlocked(progress);
    if (!unlockedByLevel) {
      captainsHintEl.textContent = '';
      captainsHintEl.hidden = true;
      const grid = el('div', { className: 'tt-captains-grid' });
      for (const def of CAPTAIN_DEFS) {
        grid.append(createLockedCaptainCard(def));
      }
      captainsBody.append(createCaptainsLockBanner(progress), grid);
      return;
    }

    captainsHintEl.hidden = false;
    captainsHintEl.textContent = CAPTAINS_SECTION_HINT;
    const unlockedIds = progress.meta.unlockedCaptains;
    const activeId = progress.meta.activeCaptainId;
    const grid = el('div', { className: 'tt-captains-grid' });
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
    updateTopbar(progress);
    for (const button of actionButtons) {
      button.destroy();
    }
    actionButtons = [];
    clear(skillsGrid);
    clear(captainsBody);
    renderSkills(progress);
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
      backButton.destroy();
      gemsPill.destroy();
      coinsPill.destroy();
      partsPill.destroy();
      root.remove();
    },
  };
};
