// Красная точка уведомлений (бейдж на кнопках/карточках): позиционируется внутри relative-родителя.

import { el } from '../dom';

export interface NotificationDotOptions {
  visible?: boolean;
}

export interface NotificationDotHandle {
  element: HTMLElement;
  setVisible(v: boolean): void;
  destroy(): void;
}

/** Создаёт пульсирующую красную точку; видимость переключается через setVisible(). */
export function createNotificationDot(opts: NotificationDotOptions = {}): NotificationDotHandle {
  const element = el('span', {
    className: 'tt-dot',
    attrs: { 'aria-hidden': 'true' },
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
