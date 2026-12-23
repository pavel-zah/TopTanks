// Чистый расчёт адаптивной раскладки боя: камера (фиксированный мир 960×640),
// боевой HUD по CSS-якорям с учётом safe-area и сцена оверлеев.
// Модуль не зависит от Phaser/DOM, чтобы его можно было проверить в node --test.

import { GAME } from '../constants.ts';

/** Отступы safe-area в CSS-пикселях (на десктопе — нули). */
export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Геометрия камеры и canvas для текущего размера окна. */
export interface ViewportMetrics {
  /** CSS-размер области игры (как её видит браузер). */
  cssWidth: number;
  cssHeight: number;
  /** Фактический DPR рендера (ограничен сверху maxDevicePixelRatio). */
  dpr: number;
  /** Размер буфера canvas в физических пикселях. */
  pixelWidth: number;
  pixelHeight: number;
  /** Масштаб мира: физических пикселей canvas на логическую единицу мира. */
  zoom: number;
  /** Видимая область мира в логических координатах. */
  worldLeft: number;
  worldTop: number;
  worldRight: number;
  worldBottom: number;
  /** Перевод CSS-пикселей экрана в логические единицы мира (по осям). */
  worldUnitsPerCssX: number;
  worldUnitsPerCssY: number;
}

/** Полная раскладка боевого HUD в CSS-пикселях (локальные координаты HUD-слоя). */
export interface HudLayout {
  cssWidth: number;
  cssHeight: number;
  safe: SafeAreaInsets;
  /** Масштаб верхней панели и таблеток (относительно дизайна 960×640). */
  scale: number;
  /** Масштаб нижних элементов управления (на сенсоре чуть крупнее). */
  controlScale: number;
  // Верхние HP-полосы и подписи.
  hpLeftX: number;
  hpRightX: number;
  hpBarY: number;
  hpBarWidth: number;
  hpBarHeight: number;
  hpBarInset: number;
  hpBarRadius: number;
  hpBadgeLeftX: number;
  hpBadgeRightX: number;
  hpBadgeY: number;
  hpBadgeRadius: number;
  hpLabelY: number;
  hpLabelSize: number;
  utilityY: number;
  utilitySize: number;
  // Центральная таблетка статуса и уровня.
  centerX: number;
  centerPillY: number;
  centerPillWidth: number;
  centerPillHeight: number;
  centerPillRadius: number;
  statusY: number;
  statusSize: number;
  statusMinSize: number;
  statusHorizontalPadding: number;
  levelY: number;
  levelSize: number;
  // Ветер.
  windCenterX: number;
  windBarY: number;
  windBarWidth: number;
  windBarHeight: number;
  windArrowReserve: number;
  windArrowTip: number;
  windTextY: number;
  windTextSize: number;
  // Таймер хода.
  timerX: number;
  timerY: number;
  timerWidth: number;
  timerHeight: number;
  timerTextX: number;
  timerTextY: number;
  timerTextSize: number;
  timerBarInsetX: number;
  timerBarWidth: number;
  timerBarHeight: number;
  timerBarInsetBottom: number;
  // Пауза.
  pauseX: number;
  pauseY: number;
  pauseWidth: number;
  pauseHeight: number;
  pauseRadius: number;
  pauseFontSize: number;
  // Таблетки УГОЛ/СИЛА и шкала силы.
  anglePillX: number;
  powerPillX: number;
  aimPillY: number;
  aimPillWidth: number;
  aimPillHeight: number;
  aimPillRadius: number;
  aimValueY: number;
  aimValueSize: number;
  aimLabelY: number;
  aimLabelSize: number;
  powerScaleX: number;
  powerScaleY: number;
  powerScaleWidth: number;
  powerScaleHeight: number;
  powerScaleInset: number;
  powerScaleTickWidth: number;
  powerScaleTickOverhang: number;
  // Нижняя панель слева: движение и топливо.
  moveLeftX: number;
  moveRightX: number;
  moveY: number;
  moveSize: number;
  moveRadius: number;
  moveFontSize: number;
  fuelStartX: number;
  fuelPillX: number;
  fuelPillWidth: number;
  fuelHeight: number;
  fuelLabelY: number;
  fuelLabelSize: number;
  fuelBarMarginX: number;
  fuelBarHeight: number;
  // Карточка оружия и кнопка «ОГОНЬ!».
  cardX: number;
  cardY: number;
  cardSize: number;
  cardRadius: number;
  cardIconSize: number;
  cardIconOffsetY: number;
  cardBadgeRadius: number;
  cardBadgeInset: number;
  cardBadgeFontSize: number;
  cardBorderWidth: number;
  fireX: number;
  fireY: number;
  fireWidth: number;
  fireHeight: number;
  fireRadius: number;
  fireFontSize: number;
  // Селектор оружия.
  selectorX: number;
  selectorY: number;
  selectorWidth: number;
  selectorHeight: number;
  selectorRowHeight: number;
  selectorRowGap: number;
  selectorPadding: number;
  selectorRowWidth: number;
  selectorRadius: number;
  selectorRowRadius: number;
  selectorIconSize: number;
  selectorIconInset: number;
  selectorTextGap: number;
  selectorStatusInset: number;
  selectorNameSize: number;
  selectorStatusSize: number;
  /** Нижняя граница зоны, где клик/драг не должен вращать прицел. */
  aimExclusionTopY: number;
}

/** Как дизайн-сцена 960×640 вписывается в текущий экран (для оверлеев и результата). */
export interface OverlayStageLayout {
  cssWidth: number;
  cssHeight: number;
  /** CSS-пикселей на единицу дизайна (равномерно по осям). */
  scale: number;
  /** Смещение левого верхнего угла дизайн-сцены в CSS-пикселях экрана. */
  offsetX: number;
  offsetY: number;
  /** Прямоугольник в координатах дизайна, которым затён весь экран. */
  coverLeft: number;
  coverTop: number;
  coverWidth: number;
  coverHeight: number;
}

/** Ограничения масштабирования. */
export const VIEWPORT_LIMITS = {
  maxDevicePixelRatio: 2,
  // Минимальный масштаб HUD и максимальный (на 4K HUD не раздувается бесконечно).
  hudMinScale: 0.35,
  hudMaxScale: 2.2,
  // На сенсорных экранах нижние кнопки чуть крупнее верхней панели.
  touchControlBoost: 1.15,
  // Ширина верхней панели в дизайн-единицах (HP + центр + зазоры).
  topRowRequiredWidth: 930,
} as const;

/** Дизайн-метрики HUD в координатах исходного поля 960×640. */
const HUD_DESIGN = {
  hpBarWidth: 250,
  hpBarHeight: 24,
  hpBarTop: 20,
  hpBarMarginX: 58,
  hpBarInset: 3,
  hpBarRadius: 6,
  hpBadgeRadius: 18,
  hpBadgeCenterX: 34,
  hpBadgeCenterY: 32,
  hpLabelY: 46,
  hpLabelSize: 10,
  utilityY: 62,
  utilitySize: 12,
  centerPillWidth: 310,
  centerPillHeight: 54,
  centerPillY: 37,
  centerPillRadius: 10,
  statusOffsetY: -9,
  statusSize: 17,
  statusMinSize: 11,
  statusHorizontalPadding: 34,
  levelOffsetY: 12,
  levelSize: 11,
  windBarY: 72,
  windBarWidth: 176,
  windBarHeight: 10,
  windArrowReserve: 14,
  windArrowTip: 9,
  windTextOffsetY: 14,
  windTextSize: 11,
  timerY: 64,
  timerRightMargin: 58,
  timerWidth: 160,
  timerHeight: 28,
  timerTextOffsetX: 80,
  timerTextOffsetY: 10,
  timerTextSize: 12,
  timerBarInsetX: 12,
  timerBarHeight: 4,
  timerBarInsetBottom: 4,
  pauseWidth: 84,
  pauseHeight: 30,
  pauseFontSize: 12,
  pauseGapAbove: 8,
  aimPillWidth: 86,
  aimPillHeight: 50,
  aimPillRadius: 10,
  aimPillLeftX: 20,
  aimPillGap: 10,
  aimPillBottomOffset: 104,
  aimValueOffsetY: -8,
  aimValueSize: 22,
  aimLabelOffsetY: 14,
  aimLabelSize: 10,
  powerScaleWidth: 78,
  powerScaleBottomOffset: 75,
  powerScaleHeight: 5,
  powerScaleInset: 1,
  powerScaleTickWidth: 3,
  powerScaleTickOverhang: 2,
  bottomRowBottomOffset: 39,
  moveSize: 46,
  moveMarginLeft: 18,
  moveGap: 8,
  moveRadius: 10,
  moveFontSize: 20,
  fuelWidth: 200,
  fuelHeight: 28,
  fuelGap: 14,
  fuelLabelOffsetY: -29,
  fuelLabelSize: 10,
  fuelBarMarginX: 10,
  fuelBarHeight: 10,
  minFuelWidth: 96,
  cardSize: 62,
  cardRadius: 12,
  cardIconSize: 38,
  cardBadgeRadius: 10,
  cardBadgeInset: 3,
  cardBadgeFontSize: 13,
  cardBorderWidth: 2,
  fireWidth: 160,
  fireHeight: 60,
  fireRadius: 12,
  fireFontSize: 28,
  cardFireGap: 14,
  bottomMargin: 14,
  touchCenterShift: 16,
  selectorWidth: 336,
  selectorRowHeight: 42,
  selectorRowGap: 4,
  selectorPadding: 8,
  selectorGap: 12,
  selectorRadius: 14,
  selectorRowRadius: 10,
  selectorIconSize: 28,
  selectorIconInset: 16,
  selectorTextGap: 10,
  selectorStatusInset: 14,
  selectorNameSize: 14,
  selectorStatusSize: 13,
  selectorSideMargin: 8,
} as const;

const EMPTY_SAFE_AREA: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Размер шрифта в CSS-пикселях: целый и не меньше 8px, чтобы оставался читаемым. */
function fontSize(designSize: number, scale: number): number {
  return Math.max(8, Math.round(designSize * scale));
}

/** Ограничивает DPR сверху (для чёткости хватает 2x, выше — лишняя нагрузка). */
export function clampDevicePixelRatio(rawDpr: number): number {
  if (!Number.isFinite(rawDpr) || rawDpr <= 0) return 1;
  return clamp(rawDpr, 1, VIEWPORT_LIMITS.maxDevicePixelRatio);
}

/** Нормализует safe-area: конечные неотрицательные числа. */
export function normalizeSafeArea(insets: Partial<SafeAreaInsets> | undefined): SafeAreaInsets {
  const safe = (value: number | undefined): number =>
    Number.isFinite(value) && value !== undefined && value > 0 ? value : 0;
  if (!insets) return { ...EMPTY_SAFE_AREA };
  return {
    top: safe(insets.top),
    right: safe(insets.right),
    bottom: safe(insets.bottom),
    left: safe(insets.left),
  };
}

/**
 * Камера «по ширине»: мир 960×640 всегда виден целиком по X (оба танка на экране),
 * canvas заполняет окно без чёрных полос. Если экран шире 3:2, лишняя высота
 * обрезается сверху (там только небо), если уже — мир центрируется по вертикали,
 * а поля сверху/снизу закрываются фоном (небо/кислота).
 */
export function computeViewportMetrics(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
): ViewportMetrics {
  const safeCssWidth = Math.max(1, cssWidth);
  const safeCssHeight = Math.max(1, cssHeight);
  const dpr = clampDevicePixelRatio(devicePixelRatio);
  const pixelWidth = Math.max(1, Math.round(safeCssWidth * dpr));
  const pixelHeight = Math.max(1, Math.round(safeCssHeight * dpr));
  return computeViewportMetricsFromPixels(
    safeCssWidth,
    safeCssHeight,
    pixelWidth,
    pixelHeight,
  );
}

/** То же, но по фактическому размеру буфера canvas (после scale.resize). */
export function computeViewportMetricsFromPixels(
  cssWidth: number,
  cssHeight: number,
  pixelWidth: number,
  pixelHeight: number,
): ViewportMetrics {
  const safeCssWidth = Math.max(1, cssWidth);
  const safeCssHeight = Math.max(1, cssHeight);
  const safePixelWidth = Math.max(1, pixelWidth);
  const safePixelHeight = Math.max(1, pixelHeight);
  const zoom = safePixelWidth / GAME.width;
  const visibleWorldHeight = safePixelHeight / zoom;
  let worldTop: number;
  let worldBottom: number;
  if (visibleWorldHeight <= GAME.height) {
    // Широкий экран: прижимаем низ мира (террейн и кислота) к низу, режем только небо.
    worldBottom = GAME.height;
    worldTop = GAME.height - visibleWorldHeight;
  } else {
    worldTop = GAME.height / 2 - visibleWorldHeight / 2;
    worldBottom = GAME.height / 2 + visibleWorldHeight / 2;
  }
  const effectiveDpr = Math.max(
    1,
    Math.min(
      VIEWPORT_LIMITS.maxDevicePixelRatio,
      Math.max(safePixelWidth / safeCssWidth, safePixelHeight / safeCssHeight),
    ),
  );
  return {
    cssWidth: safeCssWidth,
    cssHeight: safeCssHeight,
    dpr: effectiveDpr,
    pixelWidth: safePixelWidth,
    pixelHeight: safePixelHeight,
    zoom,
    worldLeft: 0,
    worldTop,
    worldRight: GAME.width,
    worldBottom,
    worldUnitsPerCssX: GAME.width / safeCssWidth,
    worldUnitsPerCssY: visibleWorldHeight / safeCssHeight,
  };
}

/** Раскладка боевого HUD: все элементы привязаны к краям экрана и safe-area. */
export function computeHudLayout(input: {
  cssWidth: number;
  cssHeight: number;
  safe?: Partial<SafeAreaInsets>;
  touch: boolean;
  weaponRows: number;
}): HudLayout {
  const cssWidth = Math.max(1, input.cssWidth);
  const cssHeight = Math.max(1, input.cssHeight);
  const safe = normalizeSafeArea(input.safe);
  const innerW = Math.max(1, cssWidth - safe.left - safe.right);
  const innerH = Math.max(1, cssHeight - safe.top - safe.bottom);

  const fit = Math.min(cssWidth / GAME.width, cssHeight / GAME.height);
  const maxByTopRow = Math.max(0.01, innerW / VIEWPORT_LIMITS.topRowRequiredWidth);
  const rawScale = Math.min(fit, maxByTopRow);
  const minScale = Math.min(VIEWPORT_LIMITS.hudMinScale, maxByTopRow);
  const scale = clamp(rawScale, minScale, VIEWPORT_LIMITS.hudMaxScale);
  const controlScale =
    scale * (input.touch ? VIEWPORT_LIMITS.touchControlBoost : 1);

  // --- Верхняя панель ---
  const hpBarWidth = HUD_DESIGN.hpBarWidth * scale;
  const hpBarHeight = HUD_DESIGN.hpBarHeight * scale;
  const hpLeftX = safe.left + HUD_DESIGN.hpBarMarginX * scale;
  const hpRightX =
    cssWidth - safe.right - HUD_DESIGN.hpBarMarginX * scale - hpBarWidth;
  const hpBarY = safe.top + HUD_DESIGN.hpBarTop * scale;
  const hpBadgeRadius = HUD_DESIGN.hpBadgeRadius * scale;
  const hpBadgeLeftX = safe.left + HUD_DESIGN.hpBadgeCenterX * scale;
  const hpBadgeRightX = cssWidth - safe.right - HUD_DESIGN.hpBadgeCenterX * scale;
  const hpBadgeY = safe.top + HUD_DESIGN.hpBadgeCenterY * scale;
  const hpLabelY = safe.top + HUD_DESIGN.hpLabelY * scale;
  const hpLabelSize = fontSize(HUD_DESIGN.hpLabelSize, scale);
  const utilityY = safe.top + HUD_DESIGN.utilityY * scale;
  const utilitySize = fontSize(HUD_DESIGN.utilitySize, scale);

  const centerX = safe.left + innerW / 2;
  const centerPillY = safe.top + HUD_DESIGN.centerPillY * scale;
  const centerPillWidth = HUD_DESIGN.centerPillWidth * scale;
  const centerPillHeight = HUD_DESIGN.centerPillHeight * scale;
  const centerPillRadius = HUD_DESIGN.centerPillRadius * scale;
  const statusY = centerPillY + HUD_DESIGN.statusOffsetY * scale;
  const statusSize = fontSize(HUD_DESIGN.statusSize, scale);
  const statusMinSize = fontSize(HUD_DESIGN.statusMinSize, scale);
  const statusHorizontalPadding = HUD_DESIGN.statusHorizontalPadding * scale;
  const levelY = centerPillY + HUD_DESIGN.levelOffsetY * scale;
  const levelSize = fontSize(HUD_DESIGN.levelSize, scale);

  const windCenterX = centerX;
  const windBarY = safe.top + HUD_DESIGN.windBarY * scale;
  const windBarWidth = HUD_DESIGN.windBarWidth * scale;
  const windBarHeight = HUD_DESIGN.windBarHeight * scale;
  const windArrowReserve = HUD_DESIGN.windArrowReserve * scale;
  const windArrowTip = HUD_DESIGN.windArrowTip * scale;
  const windTextY = windBarY + HUD_DESIGN.windTextOffsetY * scale;
  const windTextSize = fontSize(HUD_DESIGN.windTextSize, scale);

  const timerWidth = HUD_DESIGN.timerWidth * scale;
  const timerHeight = HUD_DESIGN.timerHeight * scale;
  const timerX =
    cssWidth - safe.right - HUD_DESIGN.timerRightMargin * scale - timerWidth;
  const timerY = safe.top + HUD_DESIGN.timerY * scale;
  const timerTextX = timerX + HUD_DESIGN.timerTextOffsetX * scale;
  const timerTextY = timerY + HUD_DESIGN.timerTextOffsetY * scale;
  const timerTextSize = fontSize(HUD_DESIGN.timerTextSize, scale);
  const timerBarInsetX = HUD_DESIGN.timerBarInsetX * scale;
  const timerBarWidth = Math.max(0, timerWidth - timerBarInsetX * 2);
  const timerBarHeight = Math.max(2, HUD_DESIGN.timerBarHeight * scale);
  const timerBarInsetBottom = HUD_DESIGN.timerBarInsetBottom * scale;

  const pauseWidth = HUD_DESIGN.pauseWidth * controlScale;
  const pauseHeight = HUD_DESIGN.pauseHeight * controlScale;
  const pauseRight = cssWidth - safe.right - HUD_DESIGN.timerRightMargin * scale;
  const pauseX = pauseRight - pauseWidth / 2;
  const pauseY =
    timerY + timerHeight + HUD_DESIGN.pauseGapAbove * scale + pauseHeight / 2;
  const pauseFontSize = fontSize(HUD_DESIGN.pauseFontSize, controlScale);
  const pauseRadius = Math.min(10 * scale, 14, pauseHeight / 2);

  const topHudBottom =
    Math.max(
      hpBarY + hpBarHeight,
      hpLabelY + hpLabelSize * 1.4,
      utilityY + utilitySize * 1.4,
      windTextY + windTextSize * 1.4,
      timerY + timerHeight,
      pauseY + pauseHeight / 2,
    ) +
    HUD_DESIGN.pauseGapAbove * scale;

  // --- Нижняя панель (кнопки движения + топливо) ---
  const c = controlScale;
  const moveSize = HUD_DESIGN.moveSize * c;
  const moveRadius = HUD_DESIGN.moveRadius * c;
  const moveFontSize = fontSize(HUD_DESIGN.moveFontSize, c);
  const moveLeftX = safe.left + HUD_DESIGN.moveMarginLeft * c + moveSize / 2;
  const moveRightX = moveLeftX + moveSize + HUD_DESIGN.moveGap * c;
  const moveY = cssHeight - safe.bottom - HUD_DESIGN.bottomRowBottomOffset * c;
  const fuelGap = HUD_DESIGN.fuelGap * c;
  const fuelStartX = moveRightX + moveSize / 2 + fuelGap;
  const fuelHeight = HUD_DESIGN.fuelHeight * c;
  const fuelLabelOffsetY = HUD_DESIGN.fuelLabelOffsetY * c;
  const fuelLabelSize = fontSize(HUD_DESIGN.fuelLabelSize, c);
  const fuelBarMarginX = HUD_DESIGN.fuelBarMarginX * c;
  const fuelBarHeight = Math.max(3, HUD_DESIGN.fuelBarHeight * c);

  // --- Карточка оружия и «ОГОНЬ!» ---
  const cardSize = HUD_DESIGN.cardSize * c;
  const fireWidth = HUD_DESIGN.fireWidth * c;
  const fireHeight = HUD_DESIGN.fireHeight * c;
  const cardFireGap = HUD_DESIGN.cardFireGap * c;
  const groupWidth = cardSize + cardFireGap + fireWidth;
  const touchShift = input.touch ? HUD_DESIGN.touchCenterShift * c : 0;
  const baseGroupCenterX = safe.left + innerW / 2 + touchShift;
  const minGroupCenterX = safe.left + groupWidth / 2 + 8 * c;
  const maxGroupCenterX = cssWidth - safe.right - groupWidth / 2 - 8 * c;
  let groupCenterX = clamp(baseGroupCenterX, minGroupCenterX, maxGroupCenterX);
  const groupY =
    cssHeight - safe.bottom - HUD_DESIGN.bottomMargin * c - fireHeight / 2;

  // Топливо ужимается, если на узком экране упирается в центральную группу.
  let fuelPillWidth = HUD_DESIGN.fuelWidth * c;
  const minFuelWidth = HUD_DESIGN.minFuelWidth * c;
  const fuelGapToGroup = 8 * c;
  const fuelRoom = (): number =>
    groupCenterX - groupWidth / 2 - fuelGapToGroup - fuelStartX;
  if (fuelRoom() < fuelPillWidth) {
    const needShift = fuelPillWidth - fuelRoom();
    const shift = Math.min(needShift, Math.max(0, maxGroupCenterX - groupCenterX));
    groupCenterX += shift;
    if (fuelRoom() < fuelPillWidth) {
      fuelPillWidth = Math.max(minFuelWidth, fuelRoom());
    }
  }
  const fuelPillX = fuelStartX + fuelPillWidth / 2;
  const fuelLabelY = moveY + fuelLabelOffsetY;
  const groupLeft = groupCenterX - groupWidth / 2;
  const cardX = groupLeft + cardSize / 2;
  const cardY = groupY;
  const fireX = groupLeft + cardSize + cardFireGap + fireWidth / 2;
  const fireY = groupY;

  // --- Таблетки УГОЛ/СИЛА и шкала силы ---
  const aimPillWidth = HUD_DESIGN.aimPillWidth * c;
  const aimPillHeight = HUD_DESIGN.aimPillHeight * c;
  const aimPillRadius = HUD_DESIGN.aimPillRadius * c;
  const aimPillY = cssHeight - safe.bottom - HUD_DESIGN.aimPillBottomOffset * c;
  const anglePillX = safe.left + HUD_DESIGN.aimPillLeftX * c + aimPillWidth / 2;
  const powerPillX = anglePillX + aimPillWidth + HUD_DESIGN.aimPillGap * c;
  const aimValueY = aimPillY + HUD_DESIGN.aimValueOffsetY * c;
  const aimValueSize = fontSize(HUD_DESIGN.aimValueSize, c);
  const aimLabelY = aimPillY + HUD_DESIGN.aimLabelOffsetY * c;
  const aimLabelSize = fontSize(HUD_DESIGN.aimLabelSize, c);
  const powerScaleWidth = HUD_DESIGN.powerScaleWidth * c;
  const powerScaleHeight = Math.max(3, HUD_DESIGN.powerScaleHeight * c);
  const powerScaleX = powerPillX - powerScaleWidth / 2;
  const powerScaleY = cssHeight - safe.bottom - HUD_DESIGN.powerScaleBottomOffset * c;
  const powerScaleInset = Math.max(1, HUD_DESIGN.powerScaleInset * c);
  const powerScaleTickWidth = Math.max(2, HUD_DESIGN.powerScaleTickWidth * c);
  const powerScaleTickOverhang = HUD_DESIGN.powerScaleTickOverhang * c;

  // --- Селектор оружия ---
  const rows = Math.max(1, Math.floor(input.weaponRows));
  const sideMargin = HUD_DESIGN.selectorSideMargin * c;
  const selectorWidth = Math.min(
    HUD_DESIGN.selectorWidth * c,
    Math.max(120 * c, innerW - sideMargin * 2),
  );
  const selectorX = clamp(
    groupCenterX,
    safe.left + selectorWidth / 2 + sideMargin,
    cssWidth - safe.right - selectorWidth / 2 - sideMargin,
  );
  const selectorBottom = groupY - cardSize / 2 - HUD_DESIGN.selectorGap * c;
  const selectorAvailableHeight = Math.max(
    12 * c,
    selectorBottom - topHudBottom,
  );
  let selectorRowHeight = HUD_DESIGN.selectorRowHeight * c;
  let selectorRowGap = HUD_DESIGN.selectorRowGap * c;
  let selectorPadding = HUD_DESIGN.selectorPadding * c;
  const desiredHeight =
    selectorPadding * 2 +
    rows * selectorRowHeight +
    Math.max(0, rows - 1) * selectorRowGap;
  if (desiredHeight > selectorAvailableHeight && desiredHeight > 0) {
    const factor = clamp(
      selectorAvailableHeight / desiredHeight,
      0.2,
      1,
    );
    selectorRowHeight *= factor;
    selectorRowGap *= factor;
    selectorPadding *= factor;
  }
  const selectorHeight =
    selectorPadding * 2 +
    rows * selectorRowHeight +
    Math.max(0, rows - 1) * selectorRowGap;
  const selectorY = selectorBottom - selectorHeight / 2;
  const rowScale = clamp(
    selectorRowHeight / Math.max(0.0001, HUD_DESIGN.selectorRowHeight * c),
    0.2,
    1,
  );
  const selectorRowWidth = Math.max(1, selectorWidth - selectorPadding * 2);
  const selectorIconSize = Math.min(
    HUD_DESIGN.selectorIconSize * c * rowScale,
    selectorRowHeight * 0.72,
  );
  const selectorIconInset = HUD_DESIGN.selectorIconInset * c * rowScale;
  const selectorTextGap = HUD_DESIGN.selectorTextGap * c * rowScale;
  const selectorStatusInset = HUD_DESIGN.selectorStatusInset * c * rowScale;
  const selectorRadius = HUD_DESIGN.selectorRadius * c * rowScale;
  const selectorRowRadius = HUD_DESIGN.selectorRowRadius * c * rowScale;
  const selectorNameSize = fontSize(HUD_DESIGN.selectorNameSize * c * rowScale, 1);
  const selectorStatusSize = fontSize(HUD_DESIGN.selectorStatusSize * c * rowScale, 1);

  return {
    cssWidth,
    cssHeight,
    safe,
    scale,
    controlScale: c,
    hpLeftX,
    hpRightX,
    hpBarY,
    hpBarWidth,
    hpBarHeight,
    hpBarInset: HUD_DESIGN.hpBarInset * scale,
    hpBarRadius: HUD_DESIGN.hpBarRadius * scale,
    hpBadgeLeftX,
    hpBadgeRightX,
    hpBadgeY,
    hpBadgeRadius,
    hpLabelY,
    hpLabelSize,
    utilityY,
    utilitySize,
    centerX,
    centerPillY,
    centerPillWidth,
    centerPillHeight,
    centerPillRadius,
    statusY,
    statusSize,
    statusMinSize,
    statusHorizontalPadding,
    levelY,
    levelSize,
    windCenterX,
    windBarY,
    windBarWidth,
    windBarHeight,
    windArrowReserve,
    windArrowTip,
    windTextY,
    windTextSize,
    timerX,
    timerY,
    timerWidth,
    timerHeight,
    timerTextX,
    timerTextY,
    timerTextSize,
    timerBarInsetX,
    timerBarWidth,
    timerBarHeight,
    timerBarInsetBottom,
    pauseX,
    pauseY,
    pauseWidth,
    pauseHeight,
    pauseRadius,
    pauseFontSize,
    anglePillX,
    powerPillX,
    aimPillY,
    aimPillWidth,
    aimPillHeight,
    aimPillRadius,
    aimValueY,
    aimValueSize,
    aimLabelY,
    aimLabelSize,
    powerScaleX,
    powerScaleY,
    powerScaleWidth,
    powerScaleHeight,
    powerScaleInset,
    powerScaleTickWidth,
    powerScaleTickOverhang,
    moveLeftX,
    moveRightX,
    moveY,
    moveSize,
    moveRadius,
    moveFontSize,
    fuelStartX,
    fuelPillX,
    fuelPillWidth,
    fuelHeight,
    fuelLabelY,
    fuelLabelSize,
    fuelBarMarginX,
    fuelBarHeight,
    cardX,
    cardY,
    cardSize,
    cardRadius: HUD_DESIGN.cardRadius * c,
    cardIconSize: HUD_DESIGN.cardIconSize * c,
    cardIconOffsetY: -2 * c,
    cardBadgeRadius: HUD_DESIGN.cardBadgeRadius * c,
    cardBadgeInset: HUD_DESIGN.cardBadgeInset * c,
    cardBadgeFontSize: fontSize(HUD_DESIGN.cardBadgeFontSize, c),
    cardBorderWidth: Math.max(1, HUD_DESIGN.cardBorderWidth * c),
    fireX,
    fireY,
    fireWidth,
    fireHeight,
    fireRadius: HUD_DESIGN.fireRadius * c,
    fireFontSize: fontSize(HUD_DESIGN.fireFontSize, c),
    selectorX,
    selectorY,
    selectorWidth,
    selectorHeight,
    selectorRowHeight,
    selectorRowGap,
    selectorPadding,
    selectorRowWidth,
    selectorRadius,
    selectorRowRadius,
    selectorIconSize,
    selectorIconInset,
    selectorTextGap,
    selectorStatusInset,
    selectorNameSize,
    selectorStatusSize,
    aimExclusionTopY: cssHeight - 140 * c,
  };
}

/**
 * Вписывает дизайн-сцену 960×640 (меню/пауза/настройки/результат) в safe-область
 * экрана: панели не обрезаются, а тёмная подложка растягивается на весь экран.
 */
export function computeOverlayStageLayout(
  cssWidth: number,
  cssHeight: number,
  safeInsets?: Partial<SafeAreaInsets>,
): OverlayStageLayout {
  const width = Math.max(1, cssWidth);
  const height = Math.max(1, cssHeight);
  const safe = normalizeSafeArea(safeInsets);
  const innerW = Math.max(1, width - safe.left - safe.right);
  const innerH = Math.max(1, height - safe.top - safe.bottom);
  const scale = Math.max(
    0.01,
    Math.min(innerW / GAME.width, innerH / GAME.height),
  );
  const offsetX = safe.left + (innerW - GAME.width * scale) / 2;
  const offsetY = safe.top + (innerH - GAME.height * scale) / 2;
  const coverLeft = -offsetX / scale;
  const coverTop = -offsetY / scale;
  const coverRight = (width - offsetX) / scale;
  const coverBottom = (height - offsetY) / scale;
  return {
    cssWidth: width,
    cssHeight: height,
    scale,
    offsetX,
    offsetY,
    coverLeft,
    coverTop,
    coverWidth: Math.max(GAME.width, coverRight - coverLeft),
    coverHeight: Math.max(GAME.height, coverBottom - coverTop),
  };
}
