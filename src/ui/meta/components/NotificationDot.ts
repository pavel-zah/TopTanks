// Пульсирующий бейдж уведомлений (гранёный красный квадрат с белым «!» и расходящимся кольцом):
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

// Inline-SVG бейджа в стиле Hard-Edge Geometric 2.5D: плоские грани и резкий белый блик.
function buildBadgeSvg(): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <rect x="3" y="3.6" width="18" height="18" rx="2" fill="#450a0a" opacity="0.55"/>
    <rect x="2" y="2" width="20" height="20" rx="2" fill="#7f1d1d"/>
    <polygon points="3,3 21,3 17.5,6.5 6.5,6.5" fill="#f87171"/>
    <polygon points="3,3 6.5,6.5 6.5,17.5 3,21" fill="#f87171"/>
    <polygon points="21,3 21,21 17.5,17.5 17.5,6.5" fill="#b91c1c"/>
    <polygon points="21,21 3,21 6.5,17.5 17.5,17.5" fill="#991b1b"/>
    <polygon points="6.5,6.5 17.5,6.5 17.5,17.5 6.5,17.5" fill="#ef4444"/>
    <polygon points="4.4,4.1 10.2,4.1 8.6,5.7 5.9,5.7" fill="#ffffff" opacity="0.85"/>
    <polygon points="7.4,7.6 9.4,7.6 7.4,9.6" fill="#ffffff" opacity="0.9"/>
    <polygon points="10.8,7.3 14.2,7.3 13.7,13.9 11.3,13.9" fill="#7f1d1d" opacity="0.8"/>
    <polygon points="10.3,6.8 13.7,6.8 13.2,13.4 10.8,13.4" fill="#ffffff"/>
    <rect x="10.9" y="15.7" width="3.2" height="3.2" fill="#7f1d1d" opacity="0.8"/>
    <rect x="10.4" y="15.2" width="3.2" height="3.2" fill="#ffffff"/>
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
    html: buildBadgeSvg(),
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
