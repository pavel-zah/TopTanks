// Прыгающая жёлтая стрелка апгрейда (.upgrade-arrow-indicator): декоративный «магнит внимания»
// поверх правого угла доступной кнопки/иконки. Не перехватывает клики и скрыт от скринридеров.

import { el } from '../dom';

let arrowUidSeq = 0;

function nextArrowUid(): string {
  arrowUidSeq += 1;
  return `tt-uga${arrowUidSeq}`;
}

function buildArrowSvg(uid: string): string {
  return `<svg viewBox="0 0 32 36" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${uid}-body" x1="0.28" y1="0" x2="0.72" y2="1">
        <stop offset="0" stop-color="#fffde7"/>
        <stop offset="0.3" stop-color="#fde047"/>
        <stop offset="0.72" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#c2410c"/>
      </linearGradient>
    </defs>
    <path d="M16 4 L30 19 H22 V33 H10 V19 H2 Z" fill="#3f2a08" opacity="0.68" transform="translate(0 2.4)"/>
    <path d="M16 3 L29.5 18.4 H21.4 V31.6 H10.6 V18.4 H2.5 Z" fill="url(#${uid}-body)" stroke="#422006" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M13.4 6.6 L7.4 13.4" fill="none" stroke="#fffef0" stroke-width="2.4" stroke-linecap="round" opacity="0.92"/>
    <path d="M13.2 20.6 V29" fill="none" stroke="#fffef0" stroke-width="2" stroke-linecap="round" opacity="0.45"/>
    <path d="M25 20.2 H21.4" fill="none" stroke="#7c2d12" stroke-width="1.8" stroke-linecap="round" opacity="0.55"/>
  </svg>`;
}

/** Создаёт элемент-стрелку апгрейда; позиционируется CSS-правилами родителя. */
export function createUpgradeArrow(): HTMLElement {
  return el('span', {
    className: 'upgrade-arrow-indicator',
    attrs: { 'aria-hidden': 'true' },
    html: buildArrowSvg(nextArrowUid()),
  });
}
