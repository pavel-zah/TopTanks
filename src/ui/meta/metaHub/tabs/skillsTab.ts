// Вкладка «Скиллы» единого мета-хаба: сетка 2x3 крупных карточек навыков
// (иконка, 5 квадратных делений уровня, крупный бонус и 3D-кнопка с ценой внутри).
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
const SKILL_ICON_SIZE = 54;
const COST_ICON_SIZE = 24;
const PROGRESS_ICON_SIZE = 20;

interface SkillVisual {
  iconName: IconName;
  accent: string;
  effectLabel: string;
}

function getDefaultSkillVisual(): SkillVisual {
  return {
    iconName: 'skill',
    accent: '#94a3b8',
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
  gap: 12px;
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
  padding: 8px 16px;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  box-shadow:
    0 6px 14px rgba(2, 6, 23, 0.38),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  color: #ffffff;
  font-size: clamp(16px, 1.5vw, 20px);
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
  grid-template-rows: repeat(3, minmax(min-content, 1fr));
  gap: 12px;
  flex: 1 1 auto;
  min-height: 0;
  align-content: stretch;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  padding: 8px 10px max(12px, env(safe-area-inset-bottom, 0px)) 8px;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.45) transparent;
}
.tt-metahub-skills__grid::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.tt-metahub-skills__grid::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.42);
  border-radius: 6px;
}
.tt-metahub-skills__grid::-webkit-scrollbar-track {
  background: transparent;
}

.tt-metahub-skill-card {
  --skill-accent: #fbbf24;
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  min-height: auto;
  padding: 12px 14px;
  border: 0;
  border-radius: 12px;
  color: #ffffff;
  background: rgba(30, 41, 59, 0.92);
  box-shadow:
    0 8px 18px rgba(2, 6, 23, 0.38),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.tt-metahub-skill-card.is-max {
  box-shadow:
    0 0 0 2px #fde047,
    0 8px 18px rgba(2, 6, 23, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.tt-metahub-skill-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 88px;
  height: 88px;
  border: 3px solid var(--skill-accent);
  border-radius: 16px;
  background: #0f172a;
  box-shadow:
    0 0 18px var(--skill-accent),
    inset 0 2px 0 rgba(255, 255, 255, 0.12),
    inset 0 -10px 16px rgba(2, 6, 23, 0.45);
}
.tt-metahub-skill-card__icon svg {
  display: block;
  width: 54px;
  height: 54px;
}
.tt-metahub-skill-card__main {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
  flex: 1 1 auto;
  align-self: stretch;
  min-width: 0;
  min-height: auto;
}
.tt-metahub-skill-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.tt-metahub-skill-card__name {
  margin: 0;
  min-width: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: 22px;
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
  flex: 0 0 auto;
  flex-wrap: wrap;
  gap: 6px;
}
.tt-metahub-skill-pip {
  display: block;
  flex: 0 0 auto;
  width: 20px;
  height: 20px;
  border-radius: 4px;
  background: #0f172a;
  box-shadow:
    inset 0 2px 4px rgba(0, 0, 0, 0.55),
    0 0 0 2px rgba(148, 163, 184, 0.22);
}
.tt-metahub-skill-pip.is-filled {
  background: var(--skill-accent);
  box-shadow:
    0 0 10px var(--skill-accent),
    inset 0 2px 0 rgba(255, 255, 255, 0.45);
}
.tt-metahub-skill-card__bonus {
  margin: 0;
  color: #ffffff;
  font-size: clamp(28px, 2.2vw, 32px);
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: 0.01em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  overflow-wrap: anywhere;
}
.tt-metahub-skill-card__footer {
  display: flex;
  align-items: center;
  width: 100%;
  min-width: 0;
}
.tt-metahub-skills .tt-metahub-skill-card__footer .tt-btn {
  width: 100%;
  min-width: 0;
  height: 60px;
  min-height: 60px;
  padding: 8px 14px;
  gap: 8px;
  border-radius: 12px;
  font-size: 22px;
  letter-spacing: 0.02em;
}
.tt-metahub-skills .tt-metahub-skill-card__footer .tt-btn:disabled,
.tt-metahub-skills .tt-metahub-skill-card__footer .tt-btn.is-disabled {
  opacity: 0.78;
  filter: grayscale(0.35) brightness(0.88);
}
.tt-metahub-skills .tt-metahub-skill-card__footer .tt-btn--max:disabled,
.tt-metahub-skills .tt-metahub-skill-card__footer .tt-btn--max.is-disabled {
  opacity: 1;
  filter: none;
}
.tt-metahub-skills .tt-metahub-skill-card__footer .tt-btn .tt-btn__label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px;
  min-width: 0;
}
.tt-metahub-skill-card__cost-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: inherit;
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tt-metahub-skill-card__cost-item svg {
  display: block;
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
}

@media (max-height: 560px) {
  .tt-metahub-skills {
    gap: 6px;
  }
  .tt-metahub-skills__title {
    font-size: 20px;
  }
  .tt-metahub-skills__progress {
    gap: 6px;
    padding: 5px 12px;
    font-size: 16px;
  }
  .tt-metahub-skills__grid {
    grid-template-rows: repeat(3, minmax(min-content, 1fr));
    gap: 8px;
    padding: 4px 6px max(12px, env(safe-area-inset-bottom, 0px)) 4px;
  }
  .tt-metahub-skill-card {
    gap: 10px;
    padding: 10px 12px;
  }
  .tt-metahub-skills .tt-metahub-skill-card__footer .tt-btn {
    height: 58px;
    min-height: 58px;
    padding: 6px 12px;
    font-size: 20px;
  }
}

@media (max-height: 460px) {
  .tt-metahub-skills {
    gap: 5px;
  }
  .tt-metahub-skills__title {
    font-size: 20px;
  }
  .tt-metahub-skills__progress {
    gap: 5px;
    padding: 4px 10px;
    font-size: 16px;
  }
  .tt-metahub-skills__grid {
    grid-template-rows: repeat(3, minmax(min-content, 1fr));
    gap: 6px;
    padding: 2px 4px max(12px, env(safe-area-inset-bottom, 0px)) 2px;
  }
  .tt-metahub-skill-card {
    gap: 8px;
    padding: 6px 8px;
    border-radius: 10px;
  }
  .tt-metahub-skill-card__icon {
    width: 64px;
    height: 64px;
    border-radius: 12px;
    border-width: 2px;
  }
  .tt-metahub-skill-card__icon svg {
    width: 40px;
    height: 40px;
  }
  .tt-metahub-skill-card__main {
    gap: 3px;
  }
  .tt-metahub-skill-card__name {
    font-size: 18px;
  }
  .tt-metahub-skill-card__bonus {
    font-size: 20px;
  }
  .tt-metahub-skill-card__pips {
    gap: 4px;
  }
  .tt-metahub-skill-pip {
    width: 14px;
    height: 14px;
  }
  .tt-metahub-skills .tt-metahub-skill-card__footer .tt-btn {
    height: auto;
    min-height: 44px;
    padding: 4px 6px;
    border-radius: 10px;
    font-size: 16px;
  }
  .tt-metahub-skills .tt-metahub-skill-card__footer .tt-btn .tt-btn__label {
    gap: 1px 6px;
  }
  .tt-metahub-skill-card__cost-item {
    gap: 3px;
  }
  .tt-metahub-skill-card__cost-item svg {
    width: 16px;
    height: 16px;
  }
}

@media (max-width: 760px) {
  .tt-metahub-skills__grid {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: repeat(6, minmax(min-content, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-metahub-skill-card,
  .tt-metahub-skills .tt-metahub-skill-card__footer .tt-btn {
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

  function createCostItem(
    iconName: 'coin' | 'parts',
    amount: number,
    enough: boolean,
    title: string,
  ): HTMLElement {
    return el(
      'span',
      {
        className: 'tt-metahub-skill-card__cost-item',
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

    const head = el(
      'div',
      { className: 'tt-metahub-skill-card__head' },
      el('h3', {
        className: 'tt-metahub-skill-card__name',
        text: def.title,
        attrs: { title: def.title },
      }),
      pips,
    );

    const bonusEl = el('p', {
      className: 'tt-metahub-skill-card__bonus',
      text: `+${bonusPercent}% ${visual.effectLabel}`,
    });

    const footer = el('div', { className: 'tt-metahub-skill-card__footer' });

    if (isMax) {
      const button = addActionButton({
        label: tr('МАКС', 'MAX'),
        scheme: 'gold',
        size: 'lg',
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
      const canUpgrade = canUpgradeSkill(progress, def.id);
      const button = addActionButton({
        label: '',
        scheme: 'green',
        size: 'lg',
        className: 'tt-metahub-skill-card__btn',
        disabled: !canUpgrade,
        onClick: () => handleUpgradeSkill(def),
      });
      const buttonLabel = button.element.querySelector<HTMLElement>('.tt-btn__label');
      if (buttonLabel) {
        clear(buttonLabel);
        buttonLabel.append(
          createCostItem('coin', cost.coins, coinsEnough, tr('Монеты', 'Coins')),
          createCostItem('parts', cost.parts, partsEnough, tr('Шестерёнки', 'Gears')),
        );
      }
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
      footer.append(button.element);
    }

    const main = el(
      'div',
      { className: 'tt-metahub-skill-card__main' },
      head,
      bonusEl,
      footer,
    );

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
        },
        dataset: { skillId: def.id, skillLevel: String(level) },
        style: { '--skill-accent': visual.accent },
      },
      iconWrap,
      main,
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
      icon('star', PROGRESS_ICON_SIZE),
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
