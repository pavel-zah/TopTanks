// Экран «Рейтинг / Лига» (S9): тонкая обёртка над единым хабом мета-экранов,
// открывает вкладку «Профиль» (аватар, статистика, лига, таблица и награды).

import type { ScreenMount } from '../../../meta/app/contracts';
import { mountMetaHub } from '../metaHub/MetaHub';

export const mount: ScreenMount = (container, ctx) => mountMetaHub(container, ctx, 'profile');
