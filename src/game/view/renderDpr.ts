// Адаптивный DPR рендера: ограничение сверху 2x и бюджетом пикселей буфера canvas
// (~4.5 МП), чтобы большие Retina-экраны не рендерили 6–8 МП с MSAA каждый кадр.
// Телефоны (844×390@2x ≈ 1.3 МП) и 1280×720@1 не затрагиваются; ниже 1 DPR не опускаем.
// Чистая функция без Phaser/DOM — проверяется через `node --test` (renderDpr.test.mjs).

import { clampDevicePixelRatio } from './viewportLayout.ts';

export const RENDER_DPR_LIMITS = {
  maxCanvasPixels: 4_500_000,
} as const;

/** Итоговый DPR рендера для CSS-размера окна (2x-потолок + бюджет пикселей canvas). */
export function clampRenderDpr(rawDpr: number, cssWidth: number, cssHeight: number): number {
  const base = clampDevicePixelRatio(rawDpr);
  if (
    !Number.isFinite(cssWidth) ||
    !Number.isFinite(cssHeight) ||
    !(cssWidth > 0) ||
    !(cssHeight > 0)
  ) {
    return base;
  }
  const budgetCap = Math.sqrt(RENDER_DPR_LIMITS.maxCanvasPixels / (cssWidth * cssHeight));
  return Math.max(1, Math.min(base, budgetCap));
}
