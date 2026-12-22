// Пульсирующий бейдж уведомлений (объёмный красный кружок с белым «!» и расходящимся кольцом):
// позиционируется внутри relative-родителя, не растягивает layout (position: absolute).

import { el } from '../dom';

export interface NotificationDotOptions {
  visible?: boolean;
}

export interface NotificationDotHandle {
  element: HTMLElement;
  setVisible(v: boolean): void;
  destroy(): void;
}

let notifyUidSeq = 0;

function nextNotifyUid(): string {
  notifyUidSeq += 1;
  return `tt-ntf${notifyUidSeq}`;
}

// Inline-SVG бейджа: градиентный красный шар, блик и белый знак «!» с тёмной обводкой.
function buildBadgeSvg(uid: string): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="${uid}-bg" cx="0.34" cy="0.26" r="0.82">
        <stop offset="0" stop-color="#fecaca"/>
        <stop offset="0.28" stop-color="#f87171"/>
        <stop offset="0.62" stop-color="#ef4444"/>
        <stop offset="1" stop-color="#991b1b"/>
      </radialGradient>
      <radialGradient id="${uid}-gl" cx="0.34" cy="0.22" r="0.62">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.78"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="12" cy="12.9" r="10.1" fill="#5b0f12" opacity="0.5"/>
    <circle cx="12" cy="12" r="10.4" fill="#7f1d1d"/>
    <circle cx="12" cy="11.8" r="9.4" fill="url(#${uid}-bg)"/>
    <circle cx="12" cy="11.8" r="9.4" fill="url(#${uid}-gl)"/>
    <path d="M12 5.5c1.1 0 1.9.9 1.8 2l-.5 5.1c-.1.7-.6 1.2-1.3 1.2s-1.2-.5-1.3-1.2l-.5-5.1c-.1-1.1.7-2 1.8-2z" fill="#ffffff" stroke="#7f1d1d" stroke-width="0.7" stroke-linejoin="round"/>
    <circle cx="12" cy="17.2" r="1.85" fill="#ffffff" stroke="#7f1d1d" stroke-width="0.7"/>
    <path d="M6.6 9.2a6.6 6.6 0 0 1 4.6-3.6" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>
  </svg>`;
}

/**
 * Создаёт пульсирующий бейдж уведомления (световое кольцо + покачивание раз в 2s).
 * Видимость переключается через setVisible(); размеры задаются CSS-классом .tt-dot.
 */
export function createNotificationDot(opts: NotificationDotOptions = {}): NotificationDotHandle {
  const element = el('span', {
    className: 'tt-dot',
    attrs: { 'aria-hidden': 'true' },
    html: buildBadgeSvg(nextNotifyUid()),
  });

  const setVisible = (value: boolean): void => {
    element.hidden = !value;
    element.classList.toggle('is-visible', value);
  };

  setVisible(opts.visible ?? true);

  return {
    element,
    setVisible,
    destroy(): void {
      element.remove();
    },
  };
}
