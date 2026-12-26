// Модалка «Карта кампании» поверх Живого Хаба (S6b): широкая модалка с
// переиспользованным экраном CampaignMap. Переходы/бой/сундук сначала закрывают
// модалку и уничтожают карту, затем вызывают оригинальный метод контекста.

import { createModal, el } from '../index';
import type { ModalHandle } from '../index';
import type { ScreenContext, ScreenHandle } from '../../../meta/app/contracts';
import { mount as mountCampaignMap } from './CampaignMap';
import { tr } from '../../../i18n.ts';

const STYLE_ID = 'tt-hub-map-modal-styles';

const MAP_MODAL_CSS = `
.tt-modal.tt-map-modal {
  width: min(1180px, 96vw);
  height: min(860px, 92vh);
  max-height: 92vh;
  padding: 10px 12px 12px;
}
.tt-map-modal .tt-modal__header { margin-bottom: 8px; }
.tt-map-modal .tt-modal__title { font-size: clamp(16px, 2.2vw, 22px); }
.tt-map-modal .tt-modal__body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  padding: 0;
  overflow: hidden;
}
.tt-map-modal__content {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
.tt-map-modal .tt-map-screen {
  flex: 1 1 auto;
  height: 100%;
  min-height: 0;
}
/* В хабе уже есть верхняя панель с валютами — дублирующий topbar карты скрываем. */
.tt-map-modal .tt-map-screen > .tt-topbar { display: none; }

@media (max-height: 460px) {
  .tt-modal.tt-map-modal {
    width: min(1180px, 98vw);
    height: 96vh;
    max-height: 96vh;
    padding: 6px 8px 8px;
  }
  .tt-map-modal .tt-modal__header { margin-bottom: 4px; }
}
`;

function ensureMapModalStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = MAP_MODAL_CSS;
  document.head.append(style);
}

/**
 * Открывает карту кампании в модальном окне.
 * onClosed вызывается ровно один раз после закрытия (крестик, Esc, фон, переход или destroy).
 */
export function openMapModal(ctx: ScreenContext, onClosed?: () => void): ScreenHandle {
  ensureMapModalStyles();

  let destroyed = false;
  let closed = false;
  let modalHandle: ModalHandle | null = null;
  let mapHandle: ScreenHandle | null = null;

  const content = el('div', { className: 'tt-map-modal__content' });

  const finishClose = (): void => {
    if (closed) {
      return;
    }
    closed = true;
    modalHandle = null;
    const handle = mapHandle;
    mapHandle = null;
    if (handle) {
      try {
        handle.destroy();
      } catch (error) {
        console.error('[MapModal] campaign map destroy failed', error);
      }
    }
    onClosed?.();
  };

  const closeModal = (): void => {
    modalHandle?.close();
  };

  const wrappedCtx: ScreenContext = {
    store: ctx.store,
    openSettings: () => {
      ctx.openSettings();
    },
    toast: (message) => {
      ctx.toast(message);
    },
    navigate: (id) => {
      closeModal();
      ctx.navigate(id);
    },
    startBattle: () => {
      closeModal();
      ctx.startBattle();
    },
    showChestFlow: (tier, options) => {
      closeModal();
      ctx.showChestFlow(tier, options);
    },
    openPendingChest: () => {
      closeModal();
      ctx.openPendingChest();
    },
    getPvpConfig: () => ctx.getPvpConfig(),
    savePvpConfig: (config) => {
      ctx.savePvpConfig(config);
    },
    startPvpBattle: (config) => {
      closeModal();
      ctx.startPvpBattle(config);
    },
  };

  modalHandle = createModal({
    title: tr('Карта кампании', 'Campaign map'),
    content,
    className: 'tt-map-modal',
    onClose: () => {
      finishClose();
    },
  });

  try {
    mapHandle = mountCampaignMap(content, wrappedCtx);
  } catch (error) {
    console.error('[MapModal] failed to mount campaign map', error);
    modalHandle?.destroy();
    finishClose();
    throw error;
  }

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      const modal = modalHandle;
      modalHandle = null;
      modal?.destroy();
      finishClose();
    },
  };
}
