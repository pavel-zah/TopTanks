// Чистый расчёт адаптивной раскладки боя: камера (видимое окно CAMERA_VIEW.width
// внутри мира WORLD_WIDTH×GAME.height), боевой HUD по CSS-якорям с учётом safe-area и сцена оверлеев.
// Модуль не зависит от Phaser/DOM, чтобы его можно было проверить в node --test.

import { CAMERA_VIEW, GAME, WORLD_WIDTH } from '../constants.ts';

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

/** Видимая область мира (прямоугольник камеры в логических координатах). */
export interface CameraViewRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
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
  // Камера: кнопка «Обзор» и мини-стрелки панорамы под паузой (не перекрывают HUD).
  viewButtonX: number;
  viewButtonY: number;
  viewButtonWidth: number;
  viewButtonHeight: number;
  viewButtonRadius: number;
  viewButtonFontSize: number;
  panLeftX: number;
  panRightX: number;
  panY: number;
  panWidth: number;
  panHeight: number;
  panRadius: number;
  panFontSize: number;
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
  // Кнопка выбора оружия (Dark Scrim + стрелки + квадратная иконка) и кнопка «ОГОНЬ!».
  weaponToggleX: number;
  weaponToggleY: number;
  weaponToggleWidth: number;
  weaponToggleHeight: number;
  weaponToggleRadius: number;
  weaponToggleIconSize: number;
  weaponToggleIconRadius: number;
  weaponToggleIconOffsetX: number;
  weaponToggleIconOffsetY: number;
  weaponToggleArrowSize: number;
  weaponToggleArrowOffsetX: number;
  weaponToggleArrowOffsetY: number;
  weaponToggleBadgeSize: number;
  weaponToggleBadgeOffsetX: number;
  weaponToggleBadgeOffsetY: number;
  weaponToggleBadgeRadius: number;
  weaponToggleBadgeFontSize: number;
  fireX: number;
  fireY: number;
  fireWidth: number;
  fireHeight: number;
  fireRadius: number;
  fireFontSize: number;
  // Выезжающая справа панель «ВЫБЕРИТЕ ОРУЖИЕ».
  selectorX: number;
  /** Центр панели за правым краем экрана (закрытое состояние). */
  selectorClosedX: number;
  selectorY: number;
  selectorWidth: number;
  selectorHeight: number;
  selectorRadius: number;
  selectorPadding: number;
  selectorHeaderHeight: number;
  selectorTitleX: number;
  selectorTitleY: number;
  selectorTitleSize: number;
  selectorRowWidth: number;
  selectorRowHeight: number;
  selectorRowGap: number;
  selectorRowRadius: number;
  selectorRowPadding: number;
  selectorIconSize: number;
  selectorIconRadius: number;
  selectorTextGap: number;
  selectorNameSize: number;
  selectorStarSize: number;
  selectorStarGap: number;
  selectorStatusSize: number;
  selectorStatusInset: number;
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
  viewWidth: 84,
  viewHeight: 28,
  viewGapBelowPause: 6,
  viewFontSize: 11,
  panWidth: 30,
  panGap: 6,
  panFontSize: 14,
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
  // Кнопка выбора оружия: Dark Scrim с выступом влево (стрелки) и квадратной иконкой 58×58.
  weaponToggleIconSize: 58,
  weaponToggleIconRadius: 8,
  weaponToggleArrowSize: 24,
  weaponTogglePadTop: 6,
  weaponTogglePadRight: 6,
  weaponTogglePadBottom: 6,
  weaponTogglePadLeft: 12,
  weaponToggleArrowGap: 6,
  weaponToggleRadius: 10,
  weaponToggleBadgeSize: 22,
  weaponToggleBadgeRadius: 6,
  weaponToggleBadgeFontSize: 11,
  weaponToggleBadgeInset: 2,
  // Кнопка «ОГОНЬ!»: компактный прямоугольник 130×64 со скруглением 10.
  fireWidth: 130,
  fireHeight: 64,
  fireRadius: 10,
  fireFontSize: 26,
  toggleFireGap: 10,
  groupCenterOffset: 32,
  bottomMargin: 14,
  touchCenterShift: 16,
  // Выезжающая справа панель «ВЫБЕРИТЕ ОРУЖИЕ» (CSS px, не масштабируется controlScale).
  selectorWidth: 300,
  selectorClosedMargin: 16,
  selectorRadius: 10,
  selectorPadding: 14,
  selectorHeaderHeight: 44,
  selectorTitleSize: 17,
  selectorRowHeight: 72,
  selectorRowGap: 8,
  selectorRowRadius: 10,
  selectorRowPadding: 8,
  selectorIconSize: 56,
  selectorIconRadius: 8,
  selectorTextGap: 10,
  selectorNameSize: 15,
  selectorStarSize: 13,
  selectorStarGap: 3,
  selectorStatusSize: 12,
  selectorStatusInset: 8,
  selectorMinRowScale: 0.25,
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

/** Левый край окна камеры по X: окно шириной viewWidth центрируется на focusX и прижимается к [0, worldWidth]. */
export function clampCameraLeft(
  focusX: number,
  viewWidth: number = CAMERA_VIEW.width,
  worldWidth: number = WORLD_WIDTH,
): number {
  const safeWorld =
    Number.isFinite(worldWidth) && worldWidth > 0 ? worldWidth : WORLD_WIDTH;
  const rawView =
    Number.isFinite(viewWidth) && viewWidth > 0 ? viewWidth : CAMERA_VIEW.width;
  const safeView = Math.min(rawView, safeWorld);
  const maxLeft = Math.max(0, safeWorld - safeView);
  const safeFocus = Number.isFinite(focusX) ? focusX : safeView / 2;
  return clamp(safeFocus - safeView / 2, 0, maxLeft);
}

/** Видимый прямоугольник мира по параметрам Phaser-камеры (учитывает zoom и scroll). */
export function computeCameraViewRect(
  cameraWidth: number,
  cameraHeight: number,
  zoom: number,
  scrollX: number,
  scrollY: number,
): CameraViewRect {
  const safeWidth = Math.max(1, Number.isFinite(cameraWidth) ? cameraWidth : 1);
  const safeHeight = Math.max(1, Number.isFinite(cameraHeight) ? cameraHeight : 1);
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const viewWidth = safeWidth / safeZoom;
  const viewHeight = safeHeight / safeZoom;
  const safeScrollX = Number.isFinite(scrollX) ? scrollX : 0;
  const safeScrollY = Number.isFinite(scrollY) ? scrollY : 0;
  const left = safeScrollX + safeWidth / 2 - viewWidth / 2;
  const top = safeScrollY + safeHeight / 2 - viewHeight / 2;
  return {
    left,
    top,
    right: left + viewWidth,
    bottom: top + viewHeight,
    width: viewWidth,
    height: viewHeight,
  };
}

/**
 * Камера «по ширине»: показывает окно CAMERA_VIEW.width логических px, ограниченное [0, WORLD_WIDTH].
 * canvas заполняет окно без чёрных полос. Если видимая высота меньше мира, режется только небо,
 * если больше — мир центрируется по вертикали, а поля закрываются фоном (небо/кислота).
 */
export function computeViewportMetrics(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  focusX: number = 0,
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
    focusX,
  );
}

/** То же, но по фактическому размеру буфера canvas (после scale.resize). */
export function computeViewportMetricsFromPixels(
  cssWidth: number,
  cssHeight: number,
  pixelWidth: number,
  pixelHeight: number,
  focusX: number = 0,
): ViewportMetrics {
  const safeCssWidth = Math.max(1, cssWidth);
  const safeCssHeight = Math.max(1, cssHeight);
  const safePixelWidth = Math.max(1, pixelWidth);
  const safePixelHeight = Math.max(1, pixelHeight);
  const zoom = safePixelWidth / CAMERA_VIEW.width;
  const visibleWorldWidth = Math.min(CAMERA_VIEW.width, WORLD_WIDTH);
  const worldLeft = clampCameraLeft(focusX, visibleWorldWidth, WORLD_WIDTH);
  const worldRight = worldLeft + visibleWorldWidth;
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
    worldLeft,
    worldTop,
    worldRight,
    worldBottom,
    worldUnitsPerCssX: (worldRight - worldLeft) / safeCssWidth,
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

  // Кнопка «Обзор» и стрелки панорамы: колонка под паузой, выровненная по её правому краю.
  const viewButtonWidth = HUD_DESIGN.viewWidth * controlScale;
  const viewButtonHeight = HUD_DESIGN.viewHeight * controlScale;
  const viewButtonX = pauseRight - viewButtonWidth / 2;
  const viewButtonY =
    pauseY +
    pauseHeight / 2 +
    HUD_DESIGN.viewGapBelowPause * scale +
    viewButtonHeight / 2;
  const viewButtonRadius = Math.min(10 * controlScale, 14, viewButtonHeight / 2);
  const viewButtonFontSize = fontSize(HUD_DESIGN.viewFontSize, controlScale);
  const panWidth = HUD_DESIGN.panWidth * controlScale;
  const panHeight = viewButtonHeight;
  const panGap = HUD_DESIGN.panGap * controlScale;
  const panRightX = viewButtonX - viewButtonWidth / 2 - panGap - panWidth / 2;
  const panLeftX = panRightX - panWidth - panGap;
  const panY = viewButtonY;
  const panRadius = Math.min(10 * controlScale, 14, panHeight / 2);
  const panFontSize = fontSize(HUD_DESIGN.panFontSize, controlScale);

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

  // --- Кнопка выбора оружия и «ОГОНЬ!» (внизу по центру-справа) ---
  const toggleIconSize = HUD_DESIGN.weaponToggleIconSize * c;
  const toggleArrowSize = HUD_DESIGN.weaponToggleArrowSize * c;
  const togglePadLeft = HUD_DESIGN.weaponTogglePadLeft * c;
  const togglePadRight = HUD_DESIGN.weaponTogglePadRight * c;
  const togglePadTop = HUD_DESIGN.weaponTogglePadTop * c;
  const togglePadBottom = HUD_DESIGN.weaponTogglePadBottom * c;
  const toggleArrowGap = HUD_DESIGN.weaponToggleArrowGap * c;
  const weaponToggleWidth =
    togglePadLeft + toggleArrowSize + toggleArrowGap + toggleIconSize + togglePadRight;
  const weaponToggleHeight = togglePadTop + toggleIconSize + togglePadBottom;
  const fireWidth = HUD_DESIGN.fireWidth * c;
  const fireHeight = HUD_DESIGN.fireHeight * c;
  const toggleFireGap = HUD_DESIGN.toggleFireGap * c;
  const groupWidth = weaponToggleWidth + toggleFireGap + fireWidth;
  const touchShift = input.touch ? HUD_DESIGN.touchCenterShift * c : 0;
  const baseGroupCenterX =
    safe.left + innerW / 2 + HUD_DESIGN.groupCenterOffset * c + touchShift;
  const minGroupCenterX = safe.left + groupWidth / 2 + 8 * c;
  const maxGroupCenterX = cssWidth - safe.right - groupWidth / 2 - 8 * c;
  let groupCenterX = clamp(baseGroupCenterX, minGroupCenterX, maxGroupCenterX);
  const groupBottom = cssHeight - safe.bottom - HUD_DESIGN.bottomMargin * c;

  // Топливо ужимается, если на узком экране упирается в левую кнопку группы.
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
  const weaponToggleX = groupLeft + weaponToggleWidth / 2;
  const weaponToggleY = groupBottom - weaponToggleHeight / 2;
  const fireX = groupLeft + weaponToggleWidth + toggleFireGap + fireWidth / 2;
  const fireY = groupBottom - fireHeight / 2;

  const toggleIconOffsetX =
    weaponToggleWidth / 2 - togglePadRight - toggleIconSize / 2;
  const toggleIconOffsetY =
    -weaponToggleHeight / 2 + togglePadTop + toggleIconSize / 2;
  const toggleArrowOffsetX =
    -weaponToggleWidth / 2 + togglePadLeft + toggleArrowSize / 2;
  const toggleArrowOffsetY = toggleIconOffsetY;
  const toggleBadgeSize = Math.max(
    12,
    Math.min(toggleIconSize * 0.55, HUD_DESIGN.weaponToggleBadgeSize * c),
  );
  const toggleBadgeInset = HUD_DESIGN.weaponToggleBadgeInset * c;
  const toggleBadgeOffsetX =
    toggleIconOffsetX + toggleIconSize / 2 - toggleBadgeSize / 2 - toggleBadgeInset;
  const toggleBadgeOffsetY =
    toggleIconOffsetY - toggleIconSize / 2 + toggleBadgeSize / 2 + toggleBadgeInset;
  const toggleBadgeRadius = Math.min(
    HUD_DESIGN.weaponToggleBadgeRadius * c,
    toggleBadgeSize / 2,
  );
  const toggleBadgeFontSize = Math.max(
    8,
    Math.min(
      Math.round(HUD_DESIGN.weaponToggleBadgeFontSize * c),
      Math.round(toggleBadgeSize * 0.7),
    ),
  );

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

  // --- Выезжающая справа панель «ВЫБЕРИТЕ ОРУЖИЕ» ---
  const rows = Math.max(1, Math.floor(input.weaponRows));
  const selectorWidth = Math.min(HUD_DESIGN.selectorWidth, innerW);
  const selectorHeight = innerH;
  const selectorX = cssWidth - safe.right - selectorWidth / 2;
  const selectorClosedX =
    cssWidth + selectorWidth / 2 + HUD_DESIGN.selectorClosedMargin;
  const selectorY = safe.top + innerH / 2;
  const selectorRadius = HUD_DESIGN.selectorRadius;
  const selectorPadding = Math.min(
    HUD_DESIGN.selectorPadding,
    Math.max(8, (selectorHeight - HUD_DESIGN.selectorHeaderHeight) * 0.06),
  );
  const selectorHeaderHeight = HUD_DESIGN.selectorHeaderHeight;
  const selectorTitleSize = fontSize(HUD_DESIGN.selectorTitleSize, 1);
  const selectorTitleX = selectorX - selectorWidth / 2 + selectorPadding;
  const selectorTitleY =
    selectorY - selectorHeight / 2 + selectorPadding + selectorHeaderHeight / 2;
  const selectorRowWidth = Math.max(1, selectorWidth - selectorPadding * 2);
  const rowsAvailableHeight = Math.max(
    1,
    selectorHeight - selectorPadding * 2 - selectorHeaderHeight,
  );
  let selectorRowHeight = HUD_DESIGN.selectorRowHeight;
  let selectorRowGap = HUD_DESIGN.selectorRowGap;
  const desiredRowsHeight =
    rows * selectorRowHeight + Math.max(0, rows - 1) * selectorRowGap;
  const rowScale =
    desiredRowsHeight > rowsAvailableHeight && desiredRowsHeight > 0
      ? clamp(rowsAvailableHeight / desiredRowsHeight, HUD_DESIGN.selectorMinRowScale, 1)
      : 1;
  selectorRowHeight *= rowScale;
  selectorRowGap *= rowScale;
  const selectorRowRadius = Math.min(
    HUD_DESIGN.selectorRowRadius,
    selectorRowHeight / 2,
  );
  const selectorRowPadding = HUD_DESIGN.selectorRowPadding * rowScale;
  const selectorIconSize = Math.min(
    HUD_DESIGN.selectorIconSize * rowScale,
    Math.max(1, selectorRowHeight - selectorRowPadding * 2),
  );
  const selectorIconRadius = Math.min(
    HUD_DESIGN.selectorIconRadius,
    selectorIconSize / 2,
  );
  const selectorTextGap = HUD_DESIGN.selectorTextGap * rowScale;
  const selectorNameSize = fontSize(HUD_DESIGN.selectorNameSize * rowScale, 1);
  const selectorStarSize = Math.max(6, HUD_DESIGN.selectorStarSize * rowScale);
  const selectorStarGap = Math.max(2, HUD_DESIGN.selectorStarGap * rowScale);
  const selectorStatusSize = fontSize(HUD_DESIGN.selectorStatusSize * rowScale, 1);
  const selectorStatusInset = HUD_DESIGN.selectorStatusInset;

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
    viewButtonX,
    viewButtonY,
    viewButtonWidth,
    viewButtonHeight,
    viewButtonRadius,
    viewButtonFontSize,
    panLeftX,
    panRightX,
    panY,
    panWidth,
    panHeight,
    panRadius,
    panFontSize,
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
    weaponToggleX,
    weaponToggleY,
    weaponToggleWidth,
    weaponToggleHeight,
    weaponToggleRadius: HUD_DESIGN.weaponToggleRadius * c,
    weaponToggleIconSize: toggleIconSize,
    weaponToggleIconRadius: HUD_DESIGN.weaponToggleIconRadius * c,
    weaponToggleIconOffsetX: toggleIconOffsetX,
    weaponToggleIconOffsetY: toggleIconOffsetY,
    weaponToggleArrowSize: toggleArrowSize,
    weaponToggleArrowOffsetX: toggleArrowOffsetX,
    weaponToggleArrowOffsetY: toggleArrowOffsetY,
    weaponToggleBadgeSize: toggleBadgeSize,
    weaponToggleBadgeOffsetX: toggleBadgeOffsetX,
    weaponToggleBadgeOffsetY: toggleBadgeOffsetY,
    weaponToggleBadgeRadius: toggleBadgeRadius,
    weaponToggleBadgeFontSize: toggleBadgeFontSize,
    fireX,
    fireY,
    fireWidth,
    fireHeight,
    fireRadius: HUD_DESIGN.fireRadius * c,
    fireFontSize: fontSize(HUD_DESIGN.fireFontSize, c),
    selectorX,
    selectorClosedX,
    selectorY,
    selectorWidth,
    selectorHeight,
    selectorRadius,
    selectorPadding,
    selectorHeaderHeight,
    selectorTitleX,
    selectorTitleY,
    selectorTitleSize,
    selectorRowWidth,
    selectorRowHeight,
    selectorRowGap,
    selectorRowRadius,
    selectorRowPadding,
    selectorIconSize,
    selectorIconRadius,
    selectorTextGap,
    selectorNameSize,
    selectorStarSize,
    selectorStarGap,
    selectorStatusSize,
    selectorStatusInset,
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
