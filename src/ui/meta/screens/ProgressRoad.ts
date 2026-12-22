// Экран «Шкала прогресса» (S10): тонкая обёртка над единым хабом мета-экранов,
// открывает вкладку «Прогрессия».

import type { ScreenMount } from '../../../meta/app/contracts';
import { mountMetaHub } from '../metaHub/MetaHub';

export const mount: ScreenMount = (container, ctx) => mountMetaHub(container, ctx, 'progress');
