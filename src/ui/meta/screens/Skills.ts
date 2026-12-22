// Экран «Навыки и Командиры» (S8): тонкая обёртка над единым хабом мета-экранов,
// открывает вкладку «Скиллы».

import type { ScreenMount } from '../../../meta/app/contracts';
import { mountMetaHub } from '../metaHub/MetaHub';

export const mount: ScreenMount = (container, ctx) => mountMetaHub(container, ctx, 'skills');
