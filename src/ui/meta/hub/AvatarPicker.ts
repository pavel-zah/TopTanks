// Модалка коллекции аватаров (S6c): сетка всех 10 аватаров из AVATAR_DEFS,
// редкость, замок для закрытых, выбор открытого через MetaStore.selectAvatar.
// Закрытие — Esc/клик по фону/крестик (createModal), плюс destroy() у handle.

import { avatarSvg, clear, createModal, el, icon } from '../index';
import type { ScreenContext, ScreenHandle } from '../../../meta/app/contracts';
import {
  AVATAR_DEFS,
  AVATAR_RARITY_COLORS,
} from '../../../meta/config/avatars.ts';
import type { AvatarDef, AvatarRarity } from '../../../meta/config/avatars.ts';
import { isAvatarUnlocked } from '../../../meta/logic/avatars.ts';
import type { GameProgress } from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';

const STYLE_ID = 'tt-s6c-avatar-picker-styles';
const AVATAR_ART_SIZE = 112;
const CHECK_ICON_SIZE = 18;
const LOCK_ICON_SIZE = 24;

const RARITY_LABELS: Readonly<Record<AvatarRarity, { ru: string; en: string }>> = {
  common: { ru: 'Обычный', en: 'Common' },
  rare: { ru: 'Редкий', en: 'Rare' },
  epic: { ru: 'Эпический', en: 'Epic' },
  legendary: { ru: 'Легендарный', en: 'Legendary' },
};

function getRarityLabel(rarity: AvatarRarity): string {
  const label = RARITY_LABELS[rarity];
  return tr(label.ru, label.en);
}

function getLockedHint(): string {
  return tr('Выпадает из сундуков', 'Drops from chests');
}

const AVATARS_CSS = `
.tt-modal.tt-avatars-modal {
  width: min(880px, 100%);
  border-color: rgba(148, 163, 184, 0.32);
  border-radius: 12px;
  background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%);
  box-shadow:
    0 18px 44px rgba(2, 6, 23, 0.62),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.tt-avatars-modal .tt-modal__title {
  font-size: 24px;
  font-weight: 800;
  line-height: 1.15;
}
.tt-avatars {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  box-sizing: border-box;
}
.tt-avatars__summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 14px;
  min-width: 0;
  padding: 8px 14px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.72);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}
.tt-avatars__title {
  color: #ffffff;
  font-size: 22px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-avatars__counter {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  flex: 0 0 auto;
  padding: 2px 10px;
  border: 0;
  border-radius: 10px;
  background: rgba(30, 41, 59, 0.92);
  color: #ffffff;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-avatars__counter-label {
  font-size: 20px;
  font-weight: 800;
  line-height: 1.1;
}
.tt-avatars__counter-value {
  font-size: 32px;
  font-weight: 900;
  line-height: 1;
}
.tt-avatars__grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
  align-content: start;
  min-width: 0;
}
.tt-avatars__card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 5px;
  min-width: 0;
  margin: 0;
  padding: 10px 8px;
  border: 2px solid rgba(148, 163, 184, 0.28);
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  color: #ffffff;
  font-family: var(--tt-font);
  font-weight: 800;
  text-align: center;
  cursor: pointer;
  box-sizing: border-box;
  box-shadow:
    0 6px 14px rgba(2, 6, 23, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition:
    transform 0.1s ease,
    border-color 0.12s ease,
    box-shadow 0.12s ease,
    filter 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-avatars__card.is-unlocked {
  border-color: var(--rarity-color, #94a3b8);
}
.tt-avatars__card.is-unlocked:hover {
  transform: translateY(-2px);
  box-shadow:
    0 10px 20px rgba(2, 6, 23, 0.48),
    0 0 0 2px var(--rarity-color, #94a3b8);
}
.tt-avatars__card.is-locked {
  border-color: rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.72);
}
.tt-avatars__card.is-locked:hover {
  border-color: rgba(148, 163, 184, 0.5);
  filter: brightness(1.08);
}
.tt-avatars__card.is-selected {
  border-color: #a3e635;
  background: rgba(30, 41, 59, 0.96);
  box-shadow:
    0 0 0 2px rgba(163, 230, 53, 0.32),
    0 0 18px rgba(163, 230, 53, 0.24),
    0 6px 14px rgba(2, 6, 23, 0.42);
}
.tt-avatars__card.is-selected:hover {
  box-shadow:
    0 0 0 2px rgba(163, 230, 53, 0.42),
    0 0 20px rgba(163, 230, 53, 0.3),
    0 10px 20px rgba(2, 6, 23, 0.48);
}
.tt-avatars__card:active {
  transform: translateY(1px);
}
.tt-avatars__card:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: 2px;
}
.tt-avatars__art {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: clamp(88px, 12vw, 112px);
  height: clamp(88px, 12vw, 112px);
}
.tt-avatars__art svg {
  display: block;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 6px 10px rgba(2, 6, 23, 0.45));
}
.tt-avatars__card.is-locked .tt-avatars__art svg {
  opacity: 0.8;
  filter: grayscale(0.85) brightness(0.52);
}
.tt-avatars__lock {
  position: absolute;
  left: 50%;
  top: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  border: 0;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.86);
  color: #ffffff;
  box-shadow:
    0 2px 6px rgba(0, 0, 0, 0.45),
    inset 0 0 0 2px rgba(148, 163, 184, 0.4);
  pointer-events: none;
}
.tt-avatars__lock svg {
  display: block;
  width: 24px;
  height: 24px;
}
.tt-avatars__check {
  position: absolute;
  top: -4px;
  right: -4px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 2px solid #ffffff;
  border-radius: 10px;
  background: linear-gradient(180deg, #a3e635, #65a30d);
  color: #ffffff;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
  pointer-events: none;
}
.tt-avatars__check svg {
  display: block;
  width: 18px;
  height: 18px;
}
.tt-avatars__name {
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-avatars__rarity {
  max-width: 100%;
  overflow: hidden;
  color: var(--rarity-color, #ffffff);
  font-size: 16px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-avatars__card.is-locked .tt-avatars__rarity {
  opacity: 0.8;
}
.tt-avatars__status {
  display: none;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  min-height: 24px;
  padding: 2px 10px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-avatars__status--locked {
  display: none;
}
.tt-avatars__card.is-selected .tt-avatars__status {
  display: inline-flex;
  background: #3f6212;
  color: #ffffff;
  font-weight: 900;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  box-shadow: inset 0 0 0 1px rgba(163, 230, 53, 0.5);
}
@media (max-width: 600px) {
  .tt-avatars__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .tt-avatars__card {
    gap: 4px;
    padding: 8px 6px;
  }
}
@media (max-width: 380px) {
  .tt-avatars__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-height: 460px) {
  .tt-avatars {
    gap: 8px;
  }
  .tt-avatars__summary {
    gap: 6px 10px;
    padding: 5px 10px;
  }
  .tt-avatars__title {
    font-size: 20px;
  }
  .tt-avatars__counter-label {
    font-size: 20px;
  }
  .tt-avatars__counter-value {
    font-size: 28px;
  }
  .tt-avatars__grid {
    gap: 8px;
  }
  .tt-avatars__card {
    gap: 2px;
    padding: 6px 4px;
  }
  .tt-avatars__art {
    width: 88px;
    height: 88px;
  }
  .tt-avatars__lock {
    width: 36px;
    height: 36px;
    margin: -18px 0 0 -18px;
  }
  .tt-avatars__lock svg {
    width: 20px;
    height: 20px;
  }
  .tt-avatars__check {
    top: -4px;
    right: -4px;
    width: 28px;
    height: 28px;
  }
  .tt-avatars__check svg {
    width: 16px;
    height: 16px;
  }
  .tt-avatars__name {
    font-size: 20px;
  }
  .tt-avatars__rarity {
    font-size: 16px;
  }
  .tt-avatars__status {
    min-height: 22px;
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tt-avatars__card {
    transition: none;
  }
  .tt-avatars__card.is-unlocked:hover {
    transform: none;
  }
}
`;

function ensureAvatarPickerStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = AVATARS_CSS;
  document.head.append(style);
}

/** Опции открытия модалки коллекции аватаров. */
export interface AvatarPickerOptions {
  /** Вызывается после закрытия модалки (пользователем или через destroy()). */
  onClose?: () => void;
}

function countUnlocked(progress: GameProgress): number {
  let count = 0;
  for (const def of AVATAR_DEFS) {
    if (isAvatarUnlocked(progress, def.id)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Открывает модалку коллекции аватаров поверх текущего экрана.
 * Возвращает handle: destroy() закрывает модалку и отписывается от store.
 */
export function openAvatarPicker(
  ctx: ScreenContext,
  options?: AvatarPickerOptions,
): ScreenHandle {
  ensureAvatarPickerStyles();

  let closed = false;
  let destroyed = false;
  let unsubscribe: (() => void) | null = null;

  const counterLabelEl = el('span', {
    className: 'tt-avatars__counter-label',
    text: tr('Открыто', 'Unlocked'),
  });
  const counterValueEl = el('span', { className: 'tt-avatars__counter-value' });
  const counterEl = el(
    'span',
    {
      className: 'tt-avatars__counter',
      attrs: { 'data-avatars-counter': 'true' },
    },
    counterLabelEl,
    counterValueEl,
  );
  const gridEl = el('div', {
    className: 'tt-avatars__grid',
    attrs: {
      role: 'group',
      'aria-label': tr('Коллекция аватаров', 'Avatar collection'),
    },
  });

  const content = el(
    'div',
    { className: 'tt-avatars', attrs: { 'data-avatar-picker': 'true' } },
    el(
      'div',
      { className: 'tt-avatars__summary' },
      el('span', {
        className: 'tt-avatars__title',
        text: tr('Коллекция', 'Collection'),
      }),
      counterEl,
    ),
    gridEl,
  );

  function lockedToast(): string {
    return tr('Аватар можно выбить из сундука', 'Avatars can be obtained from chests');
  }

  function handleLockedClick(): void {
    if (closed || destroyed) {
      return;
    }
    ctx.toast(lockedToast());
  }

  function handleUnlockedClick(def: AvatarDef): void {
    if (closed || destroyed) {
      return;
    }
    const current = ctx.store.getState().progress;
    if (!isAvatarUnlocked(current, def.id)) {
      ctx.toast(lockedToast());
      return;
    }
    const ok = ctx.store.selectAvatar(def.id);
    if (!ok) {
      ctx.toast(tr('Не удалось выбрать аватар', 'Could not select avatar'));
      return;
    }
    ctx.toast(tr('Аватар выбран', 'Avatar selected'));
    modalHandle.close();
  }

  function createCard(def: AvatarDef, progress: GameProgress): HTMLButtonElement {
    const unlocked = isAvatarUnlocked(progress, def.id);
    const selected = unlocked && progress.selectedAvatarId === def.id;
    const rarityColor = AVATAR_RARITY_COLORS[def.rarity];
    const rarityLabel = getRarityLabel(def.rarity);
    const lockedHint = getLockedHint();

    const classes = ['tt-avatars__card'];
    classes.push(unlocked ? 'is-unlocked' : 'is-locked');
    if (selected) {
      classes.push('is-selected');
    }

    const art = el('span', {
      className: 'tt-avatars__art',
      attrs: { 'aria-hidden': 'true' },
    });
    art.innerHTML = avatarSvg(def.id, AVATAR_ART_SIZE);
    if (!unlocked) {
      const lock = el('span', { className: 'tt-avatars__lock', attrs: { 'aria-hidden': 'true' } });
      lock.append(icon('lock', LOCK_ICON_SIZE));
      art.append(lock);
    } else if (selected) {
      const check = el('span', {
        className: 'tt-avatars__check',
        attrs: { 'aria-hidden': 'true' },
      });
      check.append(icon('check', CHECK_ICON_SIZE));
      art.append(check);
    }

    const nameEl = el('span', { className: 'tt-avatars__name', text: def.name });
    const rarityEl = el('span', { className: 'tt-avatars__rarity', text: rarityLabel });
    let statusText = tr('Открыт', 'Unlocked');
    if (!unlocked) {
      statusText = lockedHint;
    } else if (selected) {
      statusText = tr('Выбран', 'Selected');
    }
    const statusClass = unlocked ? 'tt-avatars__status' : 'tt-avatars__status tt-avatars__status--locked';
    const statusEl = el('span', { className: statusClass, text: statusText });

    let ariaLabel: string;
    if (!unlocked) {
      ariaLabel = tr(
        `${def.name}, ${rarityLabel}. Закрыт: ${lockedHint.toLowerCase()}`,
        `${def.name}, ${rarityLabel}. Locked: ${lockedHint.toLowerCase()}`,
      );
    } else if (selected) {
      ariaLabel = tr(
        `${def.name}, ${rarityLabel}. Выбран`,
        `${def.name}, ${rarityLabel}. Selected`,
      );
    } else {
      ariaLabel = tr(
        `${def.name}, ${rarityLabel}. Открыт. Выбрать аватар`,
        `${def.name}, ${rarityLabel}. Unlocked. Select avatar`,
      );
    }

    return el(
      'button',
      {
        className: classes.join(' '),
        attrs: {
          type: 'button',
          'aria-label': ariaLabel,
          'aria-pressed': selected ? 'true' : 'false',
          title: unlocked ? def.description : lockedHint,
        },
        dataset: {
          avatarId: def.id,
          avatarRarity: def.rarity,
          avatarState: selected ? 'selected' : unlocked ? 'unlocked' : 'locked',
        },
        style: { '--rarity-color': rarityColor },
        onClick: unlocked ? () => handleUnlockedClick(def) : handleLockedClick,
      },
      art,
      nameEl,
      rarityEl,
      statusEl,
    );
  }

  function render(progress: GameProgress): void {
    const opened = countUnlocked(progress);
    counterValueEl.textContent = `${opened} / ${AVATAR_DEFS.length}`;
    counterEl.setAttribute(
      'aria-label',
      tr(
        `Открыто ${opened} из ${AVATAR_DEFS.length}`,
        `Unlocked ${opened} of ${AVATAR_DEFS.length}`,
      ),
    );
    clear(gridEl);
    const fragment = document.createDocumentFragment();
    for (const def of AVATAR_DEFS) {
      fragment.append(createCard(def, progress));
    }
    gridEl.append(fragment);
  }

  function finishClose(): void {
    if (closed) {
      return;
    }
    closed = true;
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
    clear(gridEl);
    options?.onClose?.();
  }

  render(ctx.store.getState().progress);

  const modalHandle = createModal({
    title: tr('Аватар', 'Avatar'),
    content,
    dismissible: true,
    className: 'tt-avatars-modal',
    onClose: finishClose,
  });

  unsubscribe = ctx.store.subscribe((state) => {
    if (closed || destroyed) {
      return;
    }
    render(state.progress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      modalHandle.destroy();
      finishClose();
    },
  };
}
