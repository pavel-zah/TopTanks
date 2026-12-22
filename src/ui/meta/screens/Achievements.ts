// Экран «Достижения» (S9): тонкая обёртка над единым хабом мета-экранов,
// открывает вкладку «Достижения».

import type { ScreenMount } from '../../../meta/app/contracts';
import { mountMetaHub } from '../metaHub/MetaHub';

export const mount: ScreenMount = (container, ctx) =>
  mountMetaHub(container, ctx, 'achievements');
