// 3D-кнопка меню (Tank Stars style): градиент, тёмная нижняя грань, блик, вдавливание при нажатии.

import { el } from '../dom';
import { icon, type IconName } from '../icons';

export type Button3DScheme = 'green' | 'gold' | 'blue' | 'red' | 'neutral';
export type Button3DSize = 'sm' | 'md' | 'lg';

export interface Button3DOptions {
  label: string;
  scheme?: Button3DScheme;
  size?: Button3DSize;
  icon?: IconName;
  disabled?: boolean;
  className?: string;
  onClick?: () => void;
}

export interface Button3DHandle {
  element: HTMLButtonElement;
  setDisabled(v: boolean): void;
  setLabel(t: string): void;
  destroy(): void;
}

const ICON_SIZE_BY_SIZE: Readonly<Record<Button3DSize, number>> = {
  sm: 16,
  md: 20,
  lg: 24,
};

/** Создаёт 3D-кнопку с иконкой, подписью и управлением состоянием. */
export function createButton3D(opts: Button3DOptions): Button3DHandle {
  const scheme = opts.scheme ?? 'green';
  const size = opts.size ?? 'md';
  const button = el('button', {
    className: ['tt-btn', `tt-btn--${scheme}`, `tt-btn--${size}`, opts.className ?? ''].filter(Boolean).join(' '),
  });
  button.type = 'button';

  if (opts.icon) {
    const iconWrap = el('span', { className: 'tt-btn__icon' });
    iconWrap.append(icon(opts.icon, ICON_SIZE_BY_SIZE[size]));
    button.append(iconWrap);
  }

  const labelEl = el('span', { className: 'tt-btn__label', text: opts.label });
  button.append(labelEl);

  const handleClick = (): void => {
    if (button.disabled) {
      return;
    }
    opts.onClick?.();
  };
  button.addEventListener('click', handleClick);

  const setDisabled = (value: boolean): void => {
    button.disabled = value;
    button.classList.toggle('is-disabled', value);
  };

  const setLabel = (text: string): void => {
    labelEl.textContent = text;
  };

  setDisabled(opts.disabled === true);

  let destroyed = false;

  return {
    element: button,
    setDisabled,
    setLabel,
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      button.removeEventListener('click', handleClick);
      button.remove();
    },
  };
}
