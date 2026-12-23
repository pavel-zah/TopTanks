// Модальное окно меню: затемнённый фон, карточка, закрытие по Esc/клику по фону/крестику.
// Монтируется в #meta-modals (fallback document.body); блокирует клики под собой.

import { el } from '../dom';
import { icon } from '../icons';
import { tr } from '../../../i18n.ts';

export interface ModalOptions {
  title?: string;
  content: HTMLElement;
  onClose?: () => void;
  dismissible?: boolean;
  className?: string;
}

export interface ModalHandle {
  element: HTMLElement;
  body: HTMLElement;
  close(): void;
  destroy(): void;
}

interface ModalStackEntry {
  dismiss(): void;
}

const MODALS_CONTAINER_ID = 'meta-modals';
const CLOSE_ICON_SIZE = 18;

// Стек открытых модалок: Esc закрывает только верхнюю.
const modalStack: ModalStackEntry[] = [];
let escapeListenerAttached = false;

function handleDocumentKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || modalStack.length === 0) {
    return;
  }
  const top = modalStack[modalStack.length - 1];
  if (!top) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  top.dismiss();
}

function pushModal(entry: ModalStackEntry): void {
  modalStack.push(entry);
  if (!escapeListenerAttached) {
    document.addEventListener('keydown', handleDocumentKeydown, true);
    escapeListenerAttached = true;
  }
}

function removeModal(entry: ModalStackEntry): void {
  const index = modalStack.lastIndexOf(entry);
  if (index >= 0) {
    modalStack.splice(index, 1);
  }
  if (modalStack.length === 0 && escapeListenerAttached) {
    document.removeEventListener('keydown', handleDocumentKeydown, true);
    escapeListenerAttached = false;
  }
}

function getMountTarget(): HTMLElement {
  return document.getElementById(MODALS_CONTAINER_ID) ?? document.body;
}

let modalTitleSeq = 0;

/** Создаёт и монтирует модалку; возвращает корневой элемент (фон) и body для контента. */
export function createModal(opts: ModalOptions): ModalHandle {
  const dismissible = opts.dismissible !== false;
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const titleId = `tt-modal-title-${(modalTitleSeq += 1)}`;

  const backdrop = el('div', { className: 'tt-modal-backdrop' });
  const dialogClasses = ['tt-modal', opts.className ?? ''].filter(Boolean).join(' ');
  const dialog = el('div', {
    className: dialogClasses,
    attrs: {
      role: 'dialog',
      'aria-modal': 'true',
    },
  });
  dialog.tabIndex = -1;

  let closeButton: HTMLButtonElement | null = null;

  if (opts.title || dismissible) {
    const header = el('div', { className: 'tt-modal__header' });
    if (opts.title) {
      const titleEl = el('h2', { className: 'tt-modal__title', text: opts.title });
      titleEl.id = titleId;
      dialog.setAttribute('aria-labelledby', titleId);
      header.append(titleEl);
    }
    if (dismissible) {
      closeButton = el('button', {
        className: 'tt-modal__close',
        attrs: { type: 'button', 'aria-label': tr('Закрыть', 'Close') },
      });
      closeButton.append(icon('close', CLOSE_ICON_SIZE));
      header.append(closeButton);
    }
    dialog.append(header);
  } else {
    dialog.setAttribute('aria-label', tr('Окно', 'Window'));
  }

  const body = el('div', { className: 'tt-modal__body' });
  body.append(opts.content);
  dialog.append(body);
  backdrop.append(dialog);

  let closed = false;
  let destroyed = false;

  const cleanup = (): void => {
    if (closed) {
      return;
    }
    closed = true;
    removeModal(entry);
    if (closeButton) {
      closeButton.removeEventListener('click', onCloseClick);
    }
    backdrop.removeEventListener('click', onBackdropClick);
    backdrop.remove();
    if (previousFocus && previousFocus.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
  };

  const close = (): void => {
    if (closed) {
      return;
    }
    cleanup();
    opts.onClose?.();
  };

  const entry: ModalStackEntry = {
    dismiss(): void {
      if (dismissible) {
        close();
      }
    },
  };

  function onCloseClick(): void {
    close();
  }

  function onBackdropClick(event: MouseEvent): void {
    if (dismissible && event.target === backdrop) {
      close();
    }
  }

  if (closeButton) {
    closeButton.addEventListener('click', onCloseClick);
  }
  backdrop.addEventListener('click', onBackdropClick);

  getMountTarget().append(backdrop);
  pushModal(entry);
  dialog.focus({ preventScroll: true });

  return {
    element: backdrop,
    body,
    close,
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      cleanup();
    },
  };
}
