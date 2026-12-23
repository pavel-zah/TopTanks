// Прыгающая жёлтая стрелка апгрейда (.upgrade-arrow-indicator): декоративный «магнит внимания»
// поверх правого угла доступной кнопки/иконки. Не перехватывает клики и скрыт от скринридеров.

import { el } from '../dom';

// Inline-SVG стрелки в стиле Hard-Edge Geometric 2.5D: только плоские полигоны и грани.
function buildArrowSvg(): string {
  return `<svg viewBox="0 0 32 36" aria-hidden="true" focusable="false">
    <polygon points="16,5 29.6,20.2 22,20.2 22,34.8 10,34.8 10,20.2 2.4,20.2" fill="#3f2a08" opacity="0.68"/>
    <polygon points="16,2.8 29.6,18 22,18 22,32.6 10,32.6 10,18 2.4,18" fill="#422006"/>
    <polygon points="16,5.4 16,17.2 4.7,17.2" fill="#fde047"/>
    <polygon points="16,5.4 27.3,17.2 16,17.2" fill="#f59e0b"/>
    <polygon points="10.9,17.2 16,17.2 16,31.4 10.9,31.4" fill="#facc15"/>
    <polygon points="16,17.2 21.1,17.2 21.1,31.4 16,31.4" fill="#d97706"/>
    <polygon points="23.2,13.8 27.3,17.2 22.6,17.2" fill="#b45309" opacity="0.85"/>
    <polygon points="16,6.2 7.4,15.8 10.4,15.8" fill="#ffffff" opacity="0.88"/>
    <polygon points="11.6,18.8 13.2,18.8 13.2,28.6 11.6,28.6" fill="#ffffff" opacity="0.45"/>
  </svg>`;
}

/** Создаёт элемент-стрелку апгрейда; позиционируется CSS-правилами родителя. */
export function createUpgradeArrow(): HTMLElement {
  return el('span', {
    className: 'upgrade-arrow-indicator',
    attrs: { 'aria-hidden': 'true' },
    html: buildArrowSvg(),
  });
}
