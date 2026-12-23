// Капсула валюты (монеты / детали / кристаллы): тёмная «таблетка» с иконкой и числом.

import { el, formatNumber } from '../dom';
import { icon, type IconName } from '../icons';
import { tr } from '../../../i18n.ts';

export type CurrencyKind = 'coins' | 'parts' | 'gems';

export interface CurrencyPillOptions {
  kind: CurrencyKind;
  value: number;
}

export interface CurrencyPillHandle {
  element: HTMLElement;
  /** Узел с числом — для плавного count-up в Hub. */
  valueElement: HTMLElement;
  setValue(v: number): void;
  destroy(): void;
}

const CURRENCY_META: Readonly<
  Record<CurrencyKind, { icon: IconName; labelRu: string; labelEn: string }>
> = {
  coins: { icon: 'coin', labelRu: 'Монеты', labelEn: 'Coins' },
  parts: { icon: 'parts', labelRu: 'Шестерёнки', labelEn: 'Gears' },
  gems: { icon: 'gem', labelRu: 'Кристаллы', labelEn: 'Gems' },
};

const PILL_ICON_SIZE = 22;

/** Создаёт капсулу валюты с иконкой и форматированным значением. */
export function createCurrencyPill(opts: CurrencyPillOptions): CurrencyPillHandle {
  const meta = CURRENCY_META[opts.kind];
  const getLabel = (): string => tr(meta.labelRu, meta.labelEn);
  const iconWrap = el('span', { className: 'tt-currency-pill__icon' });
  iconWrap.append(icon(meta.icon, PILL_ICON_SIZE));

  const valueEl = el('span', { className: 'tt-currency-pill__value' });
  const element = el(
    'div',
    {
      className: `tt-currency-pill tt-currency-pill--${opts.kind}`,
      attrs: { role: 'group' },
    },
    iconWrap,
    valueEl,
  );
  element.title = getLabel();

  const setValue = (value: number): void => {
    const text = formatNumber(value);
    valueEl.textContent = text;
    const label = getLabel();
    element.title = label;
    element.setAttribute('aria-label', `${label}: ${text}`);
  };

  setValue(opts.value);

  return {
    element,
    valueElement: valueEl,
    setValue,
    destroy(): void {
      element.remove();
    },
  };
}
