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
const AVATAR_ART_SIZE = 64;
const CHECK_ICON_SIZE = 12;
const LOCK_ICON_SIZE = 15;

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
.tt-avatars-modal {
  width: min(700px, 100%);
}
.tt-avatars {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.tt-avatars__summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 10px;
  min-width: 0;
}
.tt-avatars__hint {
  margin: 0;
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.35;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-avatars__counter {
  flex: 0 0 auto;
  padding: 3px 10px;
  border: 0;
  border-radius: 8px;
  background: rgba(15, 8, 40, 0.6);
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-avatars__grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  align-content: start;
}
.tt-avatars__card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 0;
  margin: 0;
  padding: 8px 5px 7px;
  border: 2px solid rgba(196, 181, 253, 0.22);
  border-radius: 14px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.02)),
    rgba(31, 17, 72, 0.78);
  color: #ffffff;
  font-family: var(--tt-font);
  font-weight: 700;
  text-align: center;
  cursor: pointer;
  box-shadow:
    0 4px 10px rgba(8, 3, 28, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
  transition:
    transform 0.1s ease,
    border-color 0.12s ease,
    box-shadow 0.12s ease,
    filter 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-avatars__card.is-unlocked {
  border-color: var(--rarity-color, rgba(196, 181, 253, 0.4));
}
.tt-avatars__card.is-unlocked:hover {
  transform: translateY(-2px);
  box-shadow:
    0 8px 16px rgba(8, 3, 28, 0.42),
    0 0 0 2px var(--rarity-color, rgba(196, 181, 253, 0.4));
}
.tt-avatars__card.is-locked {
  border-color: rgba(196, 181, 253, 0.16);
  background: rgba(18, 9, 44, 0.7);
}
.tt-avatars__card.is-locked:hover {
  border-color: rgba(196, 181, 253, 0.36);
  filter: brightness(1.06);
}
.tt-avatars__card.is-selected {
  border-color: #fde047;
  background:
    linear-gradient(180deg, rgba(253, 224, 71, 0.16), rgba(253, 224, 71, 0.03)),
    rgba(31, 17, 72, 0.86);
  box-shadow:
    0 0 0 2px rgba(253, 224, 71, 0.32),
    0 0 18px rgba(253, 224, 71, 0.26),
    0 6px 14px rgba(8, 3, 28, 0.4);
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
  width: 64px;
  height: 64px;
}
.tt-avatars__art svg {
  display: block;
  width: 64px;
  height: 64px;
  filter: drop-shadow(0 4px 6px rgba(8, 3, 28, 0.45));
}
.tt-avatars__card.is-locked .tt-avatars__art svg {
  opacity: 0.85;
  filter: grayscale(0.85) brightness(0.52);
}
.tt-avatars__lock {
  position: absolute;
  left: 50%;
  top: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin: -14px 0 0 -14px;
  border: 0;
  border-radius: 8px;
  background: rgba(14, 7, 36, 0.84);
  color: #ffffff;
  box-shadow:
    0 2px 6px rgba(0, 0, 0, 0.45),
    inset 0 0 0 2px rgba(196, 181, 253, 0.35);
  pointer-events: none;
}
.tt-avatars__lock svg {
  display: block;
  width: 15px;
  height: 15px;
}
.tt-avatars__check {
  position: absolute;
  top: -5px;
  right: -5px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: 2px solid #ffffff;
  border-radius: 6px;
  background: linear-gradient(180deg, #a3e635, #65a30d);
  color: #ffffff;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.4);
  pointer-events: none;
}
.tt-avatars__check svg {
  display: block;
  width: 12px;
  height: 12px;
}
.tt-avatars__name {
  max-width: 100%;
  overflow: hidden;
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-avatars__rarity {
  color: #ffffff;
  font-size: 10px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-avatars__status {
  min-height: 12px;
  color: #ffffff;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.25;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-avatars__status--locked {
  color: #ffffff;
}
.tt-avatars__card.is-selected .tt-avatars__status {
  color: #ffffff;
  font-weight: 800;
}
@media (max-width: 600px) {
  .tt-avatars__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 600px) and (min-height: 461px) {
  .tt-avatars__grid {
    gap: 7px;
  }
  .tt-avatars__card {
    padding: 8px 4px 7px;
  }
  .tt-avatars__art,
  .tt-avatars__art svg {
    width: 56px;
    height: 56px;
  }
}
@media (max-height: 460px) {
  .tt-avatars {
    gap: 6px;
  }
  .tt-avatars__hint {
    display: none;
  }
  .tt-avatars__summary {
    justify-content: flex-start;
  }
  .tt-avatars__counter {
    padding: 2px 8px;
    font-size: 11px;
  }
  .tt-avatars__grid {
    gap: 5px;
  }
  .tt-avatars__card {
    gap: 2px;
    padding: 5px 4px 4px;
    border-radius: 12px;
  }
  .tt-avatars__art,
  .tt-avatars__art svg {
    width: 44px;
    height: 44px;
  }
  .tt-avatars__lock {
    width: 23px;
    height: 23px;
    margin: -11.5px 0 0 -11.5px;
  }
  .tt-avatars__lock svg {
    width: 13px;
    height: 13px;
  }
  .tt-avatars__check {
    top: -4px;
    right: -4px;
    width: 18px;
    height: 18px;
  }
  .tt-avatars__check svg {
    width: 10px;
    height: 10px;
  }
  .tt-avatars__name {
    font-size: 11px;
  }
  .tt-avatars__rarity {
    font-size: 8.5px;
  }
  .tt-avatars__status {
    min-height: 10px;
    font-size: 9px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tt-avatars__card {
    transition: none;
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

  const counterEl = el('span', {
    className: 'tt-avatars__counter',
    attrs: { 'data-avatars-counter': 'true' },
  });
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
      el('p', {
        className: 'tt-avatars__hint',
        text: tr(
          'Открытые аватары можно выбрать. Закрытые выпадают из сундуков.',
          'Unlocked avatars can be selected. Locked avatars drop from chests.',
        ),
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
    counterEl.textContent = tr(
      `Открыто ${opened} из ${AVATAR_DEFS.length}`,
      `Unlocked ${opened} of ${AVATAR_DEFS.length}`,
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
