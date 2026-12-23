// Вкладка «Скиллы» единого мета-хаба: сетка 2x3 крупных карточек навыков
// (иконка, 5 ромбиков уровня, крупный бонус, стоимость и 3D-кнопка апгрейда).
// Подписка на MetaStore, сохранение проверок/тостов старого экрана Skills.ts.

import {
  clear,
  createButton3D,
  el,
  formatNumber,
  icon,
} from '../../index';
import type { Button3DHandle, Button3DOptions, IconName } from '../../index';
import type { ScreenContext, ScreenHandle } from '../../../../meta/app/contracts';
import { tr } from '../../../../i18n.ts';
import {
  MAX_SKILL_LEVEL,
  SKILL_DEFS,
  getSkillUpgradeCost,
} from '../../../../meta/config/index.ts';
import type { SkillDef, SkillUpgradeCost } from '../../../../meta/config/index.ts';
import {
  canUpgradeSkill,
  getSkillLevel,
} from '../../../../meta/logic/loadout.ts';
import type { GameProgress } from '../../../../meta/types.ts';

const STYLE_ID = 'tt-metahub-skills-tab-styles';
const TAB_HEADING_ID = 'tt-metahub-skills-title';
const SKILL_ICON_SIZE = 38;
const COST_ICON_SIZE = 18;

interface SkillVisual {
  iconName: IconName;
  accent: string;
  effectLabel: string;
}

function getDefaultSkillVisual(): SkillVisual {
  return {
    iconName: 'skill',
    accent: '#c4b5fd',
    effectLabel: tr('Бонус', 'Bonus'),
  };
}

function getSkillVisual(skillId: string): SkillVisual {
  switch (skillId) {
    case 'engineer':
      return {
        iconName: 'skill-engineer',
        accent: '#fbbf24',
        effectLabel: tr('Урон взрывов', 'Explosion damage'),
      };
    case 'mechanic':
      return {
        iconName: 'skill-mechanic',
        accent: '#60a5fa',
        effectLabel: tr('Броня танков', 'Tank armor'),
      };
    case 'scout':
      return {
        iconName: 'skill-scout',
        accent: '#38bdf8',
        effectLabel: tr('Длина прицела', 'Aim length'),
      };
    case 'marauder':
      return {
        iconName: 'skill-marauder',
        accent: '#f97316',
        effectLabel: tr('Монеты за бой', 'Coins per battle'),
      };
    case 'pyro':
      return {
        iconName: 'skill-pyro',
        accent: '#f87171',
        effectLabel: tr('Взрыв бочек', 'Barrel explosion'),
      };
    case 'lucky':
      return {
        iconName: 'skill-lucky',
        accent: '#4ade80',
        effectLabel: tr('Крит-шанс', 'Crit chance'),
      };
    default:
      return getDefaultSkillVisual();
  }
}

const SKILLS_CSS = `
.tt-metahub-skills {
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
.tt-metahub-skills__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex: 0 0 auto;
  min-width: 0;
}
.tt-metahub-skills__title {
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
.tt-metahub-skills__progress {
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
.tt-metahub-skills__progress svg {
  display: block;
  width: 1.3em;
  height: 1.3em;
}

.tt-metahub-skills__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(3, minmax(150px, 1fr));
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
.tt-metahub-skills__grid::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.tt-metahub-skills__grid::-webkit-scrollbar-thumb {
  background: rgba(196, 181, 253, 0.42);
  border-radius: 6px;
}
.tt-metahub-skills__grid::-webkit-scrollbar-track {
  background: transparent;
}

.tt-metahub-skill-card {
  --skill-accent: #c4b5fd;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  min-height: 0;
  padding: 12px 16px;
  border: 0;
  border-radius: 14px;
  color: #ffffff;
  background:
    radial-gradient(circle at 12% 0%, rgba(255, 255, 255, 0.22), transparent 42%),
    linear-gradient(160deg, #8b5cf6 0%, #6d28d9 62%, #5b21b6 100%);
  box-shadow:
    0 5px 0 #3f1a8a,
    0 10px 18px rgba(8, 3, 28, 0.4),
    inset 0 2px 0 rgba(255, 255, 255, 0.3),
    inset 0 -2px 0 rgba(0, 0, 0, 0.14);
  overflow: hidden;
}
.tt-metahub-skill-card::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: radial-gradient(120% 100% at 100% 0%, var(--skill-accent), transparent 55%);
  opacity: 0.28;
}
.tt-metahub-skill-card > * {
  position: relative;
  z-index: 1;
}
.tt-metahub-skill-card.is-max {
  box-shadow:
    0 0 0 4px #fde047,
    0 0 0 8px rgba(253, 224, 71, 0.26),
    0 5px 0 #3f1a8a,
    0 12px 20px rgba(8, 3, 28, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.32);
}

.tt-metahub-skill-card__top {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.tt-metahub-skill-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  border-radius: 12px;
  background:
    radial-gradient(circle at 50% 26%, rgba(255, 255, 255, 0.45), rgba(255, 255, 255, 0) 58%),
    var(--skill-accent);
  box-shadow:
    0 4px 0 rgba(30, 10, 70, 0.55),
    inset 0 2px 0 rgba(255, 255, 255, 0.5);
}
.tt-metahub-skill-card__icon svg {
  display: block;
  width: 38px;
  height: 38px;
}
.tt-metahub-skill-card__info {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
}
.tt-metahub-skill-card__name {
  margin: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: clamp(17px, 1.6vw, 22px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-skill-card__pips {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 3px;
}
.tt-metahub-skill-pip {
  display: block;
  flex: 0 0 auto;
  width: 11px;
  height: 11px;
  border-radius: 2px;
  transform: rotate(45deg);
  background: #2a1460;
  box-shadow:
    inset 0 2px 3px rgba(0, 0, 0, 0.55),
    0 0 0 2px rgba(255, 255, 255, 0.16);
}
.tt-metahub-skill-pip.is-filled {
  background: linear-gradient(180deg, #fff9c4 0%, #fde047 45%, #f59e0b 100%);
  box-shadow:
    0 0 8px rgba(253, 224, 71, 0.65),
    inset 0 2px 0 rgba(255, 255, 255, 0.55);
}

.tt-metahub-skill-card__bonus {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  flex: 0 0 auto;
  min-width: 0;
  text-align: right;
}
.tt-metahub-skill-card__bonus-value {
  color: #ffffff;
  font-size: clamp(26px, 2.8vw, 36px);
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-metahub-skill-card__bonus-label {
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

.tt-metahub-skill-card__desc {
  margin: 0;
  color: #ffffff;
  font-size: clamp(13px, 1.3vw, 15px);
  font-weight: 800;
  line-height: 1.25;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}

.tt-metahub-skill-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.tt-metahub-skill-card__footer .tt-btn {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 220px;
}
.tt-metahub-skill-card__footer .tt-btn--max {
  max-width: none;
  width: 100%;
}
.tt-metahub-skill-costs {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.tt-metahub-skill-cost {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  padding: 3px 9px 3px 5px;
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
.tt-metahub-skill-cost svg {
  display: block;
  width: 18px;
  height: 18px;
}
.tt-metahub-skill-cost.is-short {
  color: #ffffff;
  background: rgba(127, 29, 29, 0.62);
  box-shadow:
    0 3px 0 rgba(69, 10, 10, 0.7),
    inset 0 2px 0 rgba(255, 255, 255, 0.18);
}

@media (max-height: 560px) {
  .tt-metahub-skills {
    gap: 6px;
  }
  .tt-metahub-skills__title {
    font-size: 18px;
  }
  .tt-metahub-skills__progress {
    gap: 5px;
    padding: 4px 10px;
    font-size: 12px;
  }
  .tt-metahub-skills__grid {
    grid-template-rows: repeat(3, minmax(112px, 1fr));
    gap: 8px;
    padding: 5px 7px 9px 5px;
  }
  .tt-metahub-skill-card {
    gap: 6px;
    padding: 9px 11px;
    border-radius: 14px;
  }
  .tt-metahub-skill-card__top {
    gap: 8px;
  }
  .tt-metahub-skill-card__icon {
    width: 42px;
    height: 42px;
    border-radius: 10px;
  }
  .tt-metahub-skill-card__icon svg {
    width: 28px;
    height: 28px;
  }
  .tt-metahub-skill-card__info {
    gap: 4px;
  }
  .tt-metahub-skill-card__name {
    font-size: 15px;
  }
  .tt-metahub-skill-card__pips {
    gap: 6px;
  }
  .tt-metahub-skill-pip {
    width: 9px;
    height: 9px;
  }
  .tt-metahub-skill-card__bonus-value {
    font-size: 24px;
  }
  .tt-metahub-skill-card__bonus-label {
    font-size: 10px;
  }
  .tt-metahub-skill-card__desc {
    display: none;
  }
  .tt-metahub-skill-cost {
    padding: 2px 7px 2px 4px;
    font-size: 13px;
  }
  .tt-metahub-skill-cost svg {
    width: 14px;
    height: 14px;
  }
  .tt-metahub-skill-card__footer .tt-btn {
    min-height: 34px;
    padding: 6px 10px;
    border-radius: 10px;
    font-size: 13px;
    letter-spacing: 0.02em;
  }
}

@media (max-height: 460px), (max-width: 760px) {
  .tt-metahub-skills {
    gap: 5px;
  }
  .tt-metahub-skills__title {
    font-size: 16px;
  }
  .tt-metahub-skills__progress {
    gap: 4px;
    padding: 3px 8px;
    font-size: 10.5px;
    box-shadow:
      0 3px 0 #4c1d95,
      0 5px 8px rgba(8, 3, 28, 0.35),
      inset 0 2px 0 rgba(255, 255, 255, 0.3);
  }
  .tt-metahub-skills__progress svg {
    width: 13px;
    height: 13px;
  }
  .tt-metahub-skills__grid {
    grid-template-rows: repeat(3, minmax(80px, 1fr));
    gap: 8px;
    padding: 4px 6px 8px 4px;
  }
  .tt-metahub-skill-card {
    gap: 4px;
    padding: 6px 7px;
    border-radius: 12px;
    box-shadow:
      0 4px 0 #3f1a8a,
      0 6px 10px rgba(8, 3, 28, 0.35),
      inset 0 2px 0 rgba(255, 255, 255, 0.28),
      inset 0 -2px 0 rgba(0, 0, 0, 0.12);
  }
  .tt-metahub-skill-card.is-max {
    box-shadow:
      0 0 0 3px #fde047,
      0 0 0 6px rgba(253, 224, 71, 0.24),
      0 4px 0 #3f1a8a,
      0 8px 12px rgba(8, 3, 28, 0.4),
      inset 0 2px 0 rgba(255, 255, 255, 0.3);
  }
  .tt-metahub-skill-card__top {
    gap: 5px;
  }
  .tt-metahub-skill-card__icon {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    box-shadow:
      0 2px 0 rgba(30, 10, 70, 0.55),
      inset 0 2px 0 rgba(255, 255, 255, 0.45);
  }
  .tt-metahub-skill-card__icon svg {
    width: 19px;
    height: 19px;
  }
  .tt-metahub-skill-card__info {
    gap: 3px;
  }
  .tt-metahub-skill-card__name {
    font-size: 12px;
    letter-spacing: 0;
  }
  .tt-metahub-skill-card__pips {
    gap: 4px;
    padding-left: 1px;
  }
  .tt-metahub-skill-pip {
    width: 7px;
    height: 7px;
    border-radius: 2px;
  }
  .tt-metahub-skill-card__bonus-value {
    font-size: 19px;
  }
  .tt-metahub-skill-card__bonus-label {
    display: none;
  }
  .tt-metahub-skill-card__footer {
    gap: 4px;
  }
  .tt-metahub-skill-costs {
    gap: 3px;
  }
  .tt-metahub-skill-cost {
    gap: 2px;
    padding: 1px 5px 1px 3px;
    font-size: 11px;
    box-shadow:
      0 2px 0 rgba(8, 3, 28, 0.5),
      inset 0 2px 0 rgba(255, 255, 255, 0.18);
  }
  .tt-metahub-skill-cost svg {
    width: 12px;
    height: 12px;
  }
  .tt-metahub-skill-card__footer .tt-btn {
    min-height: 28px;
    padding: 4px 7px;
    border-radius: 10px;
    font-size: 11px;
    letter-spacing: 0;
    gap: 4px;
    box-shadow:
      0 3px 0 var(--tt-btn-edge),
      0 4px 7px rgba(8, 3, 28, 0.35),
      inset 0 2px 0 rgba(255, 255, 255, 0.35);
  }
  .tt-metahub-skill-card__footer .tt-btn .tt-btn__icon svg {
    width: 12px;
    height: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-metahub-skill-card {
    transition: none;
  }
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
  let ruWord = 'монет';
  if (mod10 === 1 && mod100 !== 11) {
    ruWord = 'монета';
  } else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    ruWord = 'монеты';
  }
  return tr(ruWord, count === 1 ? 'coin' : 'coins');
}

function partsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  let ruWord = 'шестерёнок';
  if (mod10 === 1 && mod100 !== 11) {
    ruWord = 'шестерёнка';
  } else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    ruWord = 'шестерёнки';
  }
  return tr(ruWord, count === 1 ? 'gear' : 'gears');
}

function toNonNegativeInt(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function formatCostLabel(cost: SkillUpgradeCost): string {
  const coins = `${formatNumber(cost.coins)} ${coinsWord(cost.coins)}`;
  const parts = `${formatNumber(cost.parts)} ${partsWord(cost.parts)}`;
  return tr(`${coins} и ${parts}`, `${coins} and ${parts}`);
}

function formatPercent(level: number, valuePerLevel: number): number {
  return Math.round(level * valuePerLevel * 100);
}

/** Монтирует вкладку «Скиллы» в контейнер хаба и возвращает дескриптор очистки. */
export function mountSkillsTab(container: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureSkillsStyles();

  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let actionButtons: Button3DHandle[] = [];

  // --- Заголовок и общий прогресс -------------------------------------------

  const progressBadgeEl = el('span', { className: 'tt-metahub-skills__progress' });
  const header = el(
    'div',
    { className: 'tt-metahub-skills__head' },
    el('h2', {
      className: 'tt-metahub-skills__title',
      text: tr('НАВЫКИ', 'SKILLS'),
      attrs: { id: TAB_HEADING_ID },
    }),
    progressBadgeEl,
  );

  const skillsGrid = el('div', {
    className: 'tt-metahub-skills__grid',
    attrs: { role: 'list', 'aria-labelledby': TAB_HEADING_ID },
  });

  const root = el(
    'div',
    {
      className: 'tt-metahub-skills',
      attrs: { 'data-metahub-tab': 'skills' },
    },
    header,
    skillsGrid,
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
      ctx.toast(tr(`Навык улучшен: ${def.title}`, `Skill upgraded: ${def.title}`));
      return;
    }
    ctx.toast(
      tr(
        'Не хватает монет или шестерёнок для улучшения навыка',
        'Not enough coins or gears to upgrade the skill',
      ),
    );
  }

  // --- Карточка навыка -------------------------------------------------------

  function createCostChip(
    iconName: 'coin' | 'parts',
    amount: number,
    enough: boolean,
    title: string,
  ): HTMLElement {
    return el(
      'span',
      {
        className: enough ? 'tt-metahub-skill-cost' : 'tt-metahub-skill-cost is-short',
        attrs: {
          title: enough
            ? `${title}: ${formatNumber(amount)}`
            : `${title}: ${formatNumber(amount)} ${tr('(не хватает)', '(not enough)')}`,
        },
      },
      icon(iconName, COST_ICON_SIZE),
      el('span', { text: formatNumber(amount) }),
    );
  }

  function createSkillCard(def: SkillDef, level: number, progress: GameProgress): HTMLElement {
    const visual = getSkillVisual(def.id);
    const isMax = level >= MAX_SKILL_LEVEL;
    const cost = isMax ? null : getSkillUpgradeCost(def.id, level);
    const bonusPercent = formatPercent(level, def.valuePerLevel);

    const iconWrap = el('span', {
      className: 'tt-metahub-skill-card__icon',
      attrs: { 'aria-hidden': 'true' },
    });
    iconWrap.append(icon(visual.iconName, SKILL_ICON_SIZE));

    const pips = el('span', {
      className: 'tt-metahub-skill-card__pips',
      attrs: {
        role: 'img',
        'aria-label': tr(
          `Уровень навыка «${def.title}»: ${level} из ${MAX_SKILL_LEVEL}`,
          `Skill level "${def.title}": ${level} of ${MAX_SKILL_LEVEL}`,
        ),
      },
    });
    for (let index = 0; index < MAX_SKILL_LEVEL; index += 1) {
      pips.append(
        el('span', {
          className: index < level ? 'tt-metahub-skill-pip is-filled' : 'tt-metahub-skill-pip',
          attrs: { 'aria-hidden': 'true' },
        }),
      );
    }

    const top = el(
      'div',
      { className: 'tt-metahub-skill-card__top' },
      iconWrap,
      el(
        'div',
        { className: 'tt-metahub-skill-card__info' },
        el('h3', {
          className: 'tt-metahub-skill-card__name',
          text: def.title,
          attrs: { title: def.title },
        }),
        pips,
      ),
      el(
        'div',
        { className: 'tt-metahub-skill-card__bonus' },
        el('span', {
          className: 'tt-metahub-skill-card__bonus-value',
          text: `+${bonusPercent}%`,
        }),
        el('span', {
          className: 'tt-metahub-skill-card__bonus-label',
          text: visual.effectLabel,
        }),
      ),
    );

    const descEl = el('p', { className: 'tt-metahub-skill-card__desc', text: def.description });
    const footer = el('div', { className: 'tt-metahub-skill-card__footer' });

    if (isMax) {
      const button = addActionButton({
        label: tr('МАКС', 'MAX'),
        scheme: 'gold',
        size: 'sm',
        icon: 'check',
        className: 'tt-metahub-skill-card__btn tt-metahub-skill-card__btn--max',
        disabled: true,
        onClick: () => undefined,
      });
      button.element.title = tr('Максимальный уровень', 'Maximum level');
      button.element.setAttribute(
        'aria-label',
        tr(
          `Навык «${def.title}» прокачан до максимума (${MAX_SKILL_LEVEL} из ${MAX_SKILL_LEVEL})`,
          `Skill "${def.title}" is upgraded to the maximum (${MAX_SKILL_LEVEL} of ${MAX_SKILL_LEVEL})`,
        ),
      );
      footer.append(button.element);
    } else if (cost) {
      const coinsEnough = toNonNegativeInt(progress.coins) >= cost.coins;
      const partsEnough = toNonNegativeInt(progress.parts) >= cost.parts;
      const costsEl = el(
        'div',
        { className: 'tt-metahub-skill-costs' },
        createCostChip('coin', cost.coins, coinsEnough, tr('Монеты', 'Coins')),
        createCostChip('parts', cost.parts, partsEnough, tr('Шестерёнки', 'Gears')),
      );
      const canUpgrade = canUpgradeSkill(progress, def.id);
      const button = addActionButton({
        label: tr('Улучшить', 'Upgrade'),
        scheme: 'green',
        size: 'sm',
        className: 'tt-metahub-skill-card__btn',
        disabled: !canUpgrade,
        onClick: () => handleUpgradeSkill(def),
      });
      if (canUpgrade) {
        const hint = tr(
          `Улучшить навык «${def.title}» за ${formatCostLabel(cost)}`,
          `Upgrade skill "${def.title}" for ${formatCostLabel(cost)}`,
        );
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
        const hint =
          lack.length > 0
            ? tr(`Не хватает: ${lack.join(', ')}`, `Missing: ${lack.join(', ')}`)
            : tr('Улучшение сейчас недоступно', 'Upgrade is currently unavailable');
        button.element.title = hint;
        button.element.setAttribute(
          'aria-label',
          tr(
            `Улучшить навык «${def.title}» пока нельзя: ${hint}`,
            `Cannot upgrade skill "${def.title}" yet: ${hint}`,
          ),
        );
      }
      footer.append(costsEl, button.element);
    }

    return el(
      'article',
      {
        className: `tt-metahub-skill-card${isMax ? ' is-max' : ''}`,
        attrs: {
          role: 'listitem',
          'aria-label': tr(
            `Навык «${def.title}», уровень ${level} из ${MAX_SKILL_LEVEL}`,
            `Skill "${def.title}", level ${level} of ${MAX_SKILL_LEVEL}`,
          ),
          title: def.description,
        },
        dataset: { skillId: def.id, skillLevel: String(level) },
        style: { '--skill-accent': visual.accent },
      },
      top,
      descEl,
      footer,
    );
  }

  // --- Отрисовка -------------------------------------------------------------

  function renderSkills(progress: GameProgress): void {
    let totalLevel = 0;
    for (const def of SKILL_DEFS) {
      const level = getSkillLevel(progress, def.id);
      totalLevel += level;
      skillsGrid.append(createSkillCard(def, level, progress));
    }
    const maxTotal = SKILL_DEFS.length * MAX_SKILL_LEVEL;
    clear(progressBadgeEl);
    progressBadgeEl.append(
      icon('star', 18),
      el('span', {
        text: tr(
          `Прокачано: ${totalLevel} / ${maxTotal}`,
          `Upgraded: ${totalLevel} / ${maxTotal}`,
        ),
      }),
    );
    progressBadgeEl.setAttribute(
      'aria-label',
      tr(
        `Прокачано навыков: ${totalLevel} из ${maxTotal}`,
        `Skills upgraded: ${totalLevel} of ${maxTotal}`,
      ),
    );
  }

  function render(progress: GameProgress): void {
    for (const button of actionButtons) {
      button.destroy();
    }
    actionButtons = [];
    clear(skillsGrid);
    renderSkills(progress);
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
