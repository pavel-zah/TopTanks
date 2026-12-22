// Публичный API UI-kit мета-меню: тема, DOM-хелперы, иконки, SVG танков и компоненты.

import './theme.css';

export { el, clear, formatNumber } from './dom';
export type { DomChild, ElementProps } from './dom';

export { icon, ICON_NAMES } from './icons';
export type { IconName } from './icons';

export { tankSvg } from './tankSvg';
export type { TankSvgOptions } from './tankSvg';

export { avatarSvg } from './avatarSvg';

export { createButton3D } from './components/Button3D';
export type { Button3DOptions, Button3DHandle, Button3DScheme, Button3DSize } from './components/Button3D';

export { createToastManager } from './components/ToastManager';
export type { ToastManagerHandle, ToastOptions, ToastTone } from './components/ToastManager';

export { createNotificationDot } from './components/NotificationDot';
export type { NotificationDotHandle, NotificationDotOptions } from './components/NotificationDot';

export { createCurrencyPill } from './components/CurrencyPill';
export type { CurrencyKind, CurrencyPillHandle, CurrencyPillOptions } from './components/CurrencyPill';

export { animateCountUp, cancelCurrencyFlies, playCurrencyFly } from './components/CurrencyFly';
export type { CurrencyFlyOptions, CurrencyPoint } from './components/CurrencyFly';

export { createModal } from './components/Modal';
export type { ModalHandle, ModalOptions } from './components/Modal';
