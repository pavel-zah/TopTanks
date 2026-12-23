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
  /** Масштаб нижних элементов управления (на сенсоре чуть крупнее, на узких экранах ужимается под ширину). */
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
  // Центральная таблетка статуса хода.
  centerX: number;
  centerPillY: number;
  centerPillWidth: number;
  centerPillHeight: number;
  centerPillRadius: number;
  statusY: number;
  statusSize: number;
  statusMinSize: number;
  statusHorizontalPadding: number;
  // Ветер: компактная тёмная капсула под центральной плашкой, подпись по центру.
  windCenterX: number;
  windBarY: number;
  windBarWidth: number;
  windBarHeight: number;
  windBarRadius: number;
  windTextY: number;
  windTextSize: number;
  // Таймер хода: только полоса-шкала без числовых подписей.
  timerX: number;
  timerY: number;
  timerWidth: number;
  timerHeight: number;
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
  // Камера: кнопка «Обзор» под паузой (панорама — обычным драгом по полю).
  viewButtonX: number;
  viewButtonY: number;
  viewButtonWidth: number;
  viewButtonHeight: number;
  viewButtonRadius: number;
  viewButtonFontSize: number;
  // Таблетки УГОЛ/СИЛА и шкала силы (блок над левым стиком).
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
  // Нижняя панель: виртуальные стики (слева — движение, справа — прицел) и топливо.
  leftStickX: number;
  leftStickY: number;
  rightStickX: number;
  rightStickY: number;
  stickBaseRadius: number;
  stickKnobRadius: number;
  stickKnobTravel: number;
  stickHitRadius: number;
  fuelStartX: number;
  fuelPillX: number;
  fuelY: number;
  fuelPillWidth: number;
  fuelHeight: number;
  /** На узком экране топливо поднято над группой кнопок вместо нижнего ряда. */
  fuelAboveGroup: boolean;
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

/** Сдвиг виртуальных стиков внутрь от краёв safe-area (доля доступной ширины/высоты). */
export const STICK_SHIFT_X_RATIO = 0.07;
export const STICK_SHIFT_Y_RATIO = 0.07;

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
  centerPillHeight: 44,
  centerPillY: 37,
  centerPillRadius: 10,
  statusOffsetY: 0,
  statusSize: 17,
  statusMinSize: 11,
  statusHorizontalPadding: 34,
  // Ветер: тёмная капсула 196×34 со скруглением 8 design px под плашкой статуса.
  windGapBelowCenter: 6,
  windBarWidth: 196,
  windBarHeight: 34,
  windBarRadius: 8,
  windTextSize: 18,
  timerY: 64,
  timerRightMargin: 58,
  timerWidth: 160,
  timerHeight: 16,
  timerBarInsetX: 4,
  timerBarHeight: 8,
  timerBarInsetBottom: 4,
  pauseWidth: 84,
  pauseHeight: 30,
  pauseFontSize: 12,
  pauseGapAbove: 8,
  viewWidth: 84,
  viewHeight: 28,
  viewGapBelowPause: 6,
  viewFontSize: 11,
  aimPillWidth: 86,
  aimPillHeight: 50,
  aimPillRadius: 10,
  aimPillLeftX: 20,
  aimPillGap: 10,
  // Блок прицела над левым стиком: нижний край пилюль выше базы стика на 17 design px.
  aimPillGapAboveStick: 17,
  aimValueOffsetY: -8,
  aimValueSize: 22,
  aimLabelOffsetY: 14,
  aimLabelSize: 10,
  powerScaleWidth: 78,
  powerScaleGap: 8,
  powerScaleHeight: 5,
  powerScaleInset: 1,
  powerScaleTickWidth: 3,
  powerScaleTickOverhang: 2,
  // Стики: круглые базы в нижних углах, ровно 1.5× от прежних 74/28/42.
  stickBaseRadius: 111,
  stickKnobRadius: 42,
  stickKnobTravel: 63,
  stickHitPadding: 8,
  stickMargin: 18,
  // Топливо между левым стиком и группой кнопок; группа прижата слева к правому стику.
  bottomRowBottomOffset: 39,
  fuelWidth: 200,
  fuelHeight: 28,
  fuelSideGap: 10,
  fuelLabelOffsetY: -29,
  fuelLabelSize: 10,
  fuelBarMarginX: 10,
  fuelBarHeight: 10,
  minFuelWidth: 96,
  groupGapToRightStick: 10,
  fuelGapToGroup: 8,
  // Минимальный зазор между левой зоной захвата стика и группой кнопок при расчёте нижнего масштаба.
  bottomRowMinGap: 4,
  // Fallback топлива над группой кнопок на узких экранах.
  fuelAboveGroupGap: 8,
  fuelAboveGroupPadding: 8,
  // Кнопка выбора оружия: Dark Scrim высотой 80 (как «ОГОНЬ!»), иконка 58×58 по центру.
  weaponToggleIconSize: 58,
  weaponToggleIconRadius: 8,
  weaponToggleArrowSize: 24,
  weaponTogglePadTop: 11,
  weaponTogglePadRight: 6,
  weaponTogglePadBottom: 11,
  weaponTogglePadLeft: 12,
  weaponToggleArrowGap: 6,
  weaponToggleRadius: 10,
  weaponToggleBadgeSize: 22,
  weaponToggleBadgeRadius: 6,
  weaponToggleBadgeFontSize: 11,
  weaponToggleBadgeInset: 2,
  // Кнопка «ОГОНЬ!»: 170×80 (+30.8% / +25% от 130×64) со скруглением 10.
  fireWidth: 170,
  fireHeight: 80,
  fireRadius: 10,
  fireFontSize: 34,
  toggleFireGap: 10,
  // Нижний отступ группы «переключатель оружия + ОГОНЬ!» от safe-area: 42 = 14 × 3.
  bottomMargin: 42,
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

// Ширина нижнего ряда в design px, при которой группа «переключатель + ОГОНЬ!»
// помещается между зонами захвата стиков с минимальными зазорами.
const WEAPON_TOGGLE_DESIGN_WIDTH =
  HUD_DESIGN.weaponTogglePadLeft +
  HUD_DESIGN.weaponToggleArrowSize +
  HUD_DESIGN.weaponToggleArrowGap +
  HUD_DESIGN.weaponToggleIconSize +
  HUD_DESIGN.weaponTogglePadRight;
const BOTTOM_GROUP_DESIGN_WIDTH =
  WEAPON_TOGGLE_DESIGN_WIDTH + HUD_DESIGN.toggleFireGap + HUD_DESIGN.fireWidth;
const STICK_HIT_DESIGN_RADIUS =
  HUD_DESIGN.stickBaseRadius + HUD_DESIGN.stickHitPadding;
const BOTTOM_ROW_REQUIRED_DESIGN_WIDTH =
  2 * HUD_DESIGN.stickMargin +
  2 * (HUD_DESIGN.stickBaseRadius + STICK_HIT_DESIGN_RADIUS) +
  BOTTOM_GROUP_DESIGN_WIDTH +
  Math.max(0, HUD_DESIGN.groupGapToRightStick - HUD_DESIGN.stickHitPadding) +
  HUD_DESIGN.bottomRowMinGap;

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
  const chromeControlScale =
    scale * (input.touch ? VIEWPORT_LIMITS.touchControlBoost : 1);
  // Нижний ряд ужимается только если увеличенные стики и группа не помещаются по ширине.
  const bottomFitScale =
    (innerW * (1 - 2 * STICK_SHIFT_X_RATIO)) / BOTTOM_ROW_REQUIRED_DESIGN_WIDTH;
  const controlScale = Math.max(0.01, Math.min(chromeControlScale, bottomFitScale));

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

  const windCenterX = centerX;
  const windBarY =
    centerPillY + centerPillHeight / 2 + HUD_DESIGN.windGapBelowCenter * scale;
  const windBarWidth = HUD_DESIGN.windBarWidth * scale;
  const windBarHeight = HUD_DESIGN.windBarHeight * scale;
  const windBarRadius = HUD_DESIGN.windBarRadius * scale;
  const windTextY = windBarY + windBarHeight / 2;
  const windTextSize = fontSize(HUD_DESIGN.windTextSize, scale);

  const timerWidth = HUD_DESIGN.timerWidth * scale;
  const timerHeight = HUD_DESIGN.timerHeight * scale;
  const timerX =
    cssWidth - safe.right - HUD_DESIGN.timerRightMargin * scale - timerWidth;
  const timerY = safe.top + HUD_DESIGN.timerY * scale;
  const timerBarInsetX = HUD_DESIGN.timerBarInsetX * scale;
  const timerBarWidth = Math.max(0, timerWidth - timerBarInsetX * 2);
  const timerBarHeight = Math.max(2, HUD_DESIGN.timerBarHeight * scale);
  const timerBarInsetBottom = HUD_DESIGN.timerBarInsetBottom * scale;

  const pauseWidth = HUD_DESIGN.pauseWidth * chromeControlScale;
  const pauseHeight = HUD_DESIGN.pauseHeight * chromeControlScale;
  const pauseRight = cssWidth - safe.right - HUD_DESIGN.timerRightMargin * scale;
  const pauseX = pauseRight - pauseWidth / 2;
  const pauseY =
    timerY + timerHeight + HUD_DESIGN.pauseGapAbove * scale + pauseHeight / 2;
  const pauseFontSize = fontSize(HUD_DESIGN.pauseFontSize, chromeControlScale);
  const pauseRadius = Math.min(10 * scale, 14, pauseHeight / 2);

  // Кнопка «Обзор»: колонка под паузой, выровненная по её правому краю.
  const viewButtonWidth = HUD_DESIGN.viewWidth * chromeControlScale;
  const viewButtonHeight = HUD_DESIGN.viewHeight * chromeControlScale;
  const viewButtonX = pauseRight - viewButtonWidth / 2;
  const viewButtonY =
    pauseY +
    pauseHeight / 2 +
    HUD_DESIGN.viewGapBelowPause * scale +
    viewButtonHeight / 2;
  const viewButtonRadius = Math.min(10 * chromeControlScale, 14, viewButtonHeight / 2);
  const viewButtonFontSize = fontSize(HUD_DESIGN.viewFontSize, chromeControlScale);

  // --- Нижняя панель: стики сдвинуты внутрь, топливо и группа кнопок между ними ---
  const c = controlScale;
  const stickBaseRadius = HUD_DESIGN.stickBaseRadius * c;
  const stickKnobRadius = HUD_DESIGN.stickKnobRadius * c;
  const stickKnobTravel = HUD_DESIGN.stickKnobTravel * c;
  const stickHitRadius = stickBaseRadius + HUD_DESIGN.stickHitPadding * c;
  const stickMargin = HUD_DESIGN.stickMargin * c;
  const stickShiftX = innerW * STICK_SHIFT_X_RATIO;
  const stickShiftY = innerH * STICK_SHIFT_Y_RATIO;
  const leftStickX = safe.left + stickMargin + stickShiftX + stickBaseRadius;
  const rightStickX =
    cssWidth - safe.right - stickMargin - stickShiftX - stickBaseRadius;
  const stickY =
    cssHeight - safe.bottom - stickMargin - stickShiftY - stickBaseRadius;
  const leftStickBaseRight = leftStickX + stickBaseRadius;
  const rightStickBaseLeft = rightStickX - stickBaseRadius;

  // --- Кнопка выбора оружия и «ОГОНЬ!» (прижаты к правому стику) ---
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
  const minGroupCenterX = safe.left + groupWidth / 2 + 8 * c;
  const maxGroupCenterX =
    rightStickBaseLeft - HUD_DESIGN.groupGapToRightStick * c - groupWidth / 2;
  const groupCenterX = clamp(maxGroupCenterX, minGroupCenterX, maxGroupCenterX);
  const groupBottom = cssHeight - safe.bottom - HUD_DESIGN.bottomMargin * c;
  const groupLeft = groupCenterX - groupWidth / 2;
  const groupTop = groupBottom - Math.max(weaponToggleHeight, fireHeight);
  const weaponToggleX = groupLeft + weaponToggleWidth / 2;
  const weaponToggleY = groupBottom - weaponToggleHeight / 2;
  const fireX = groupLeft + weaponToggleWidth + toggleFireGap + fireWidth / 2;
  const fireY = groupBottom - fireHeight / 2;

  // Топливо в нижнем ряду ужимается до minFuelWidth, а если места меньше — поднимается над группой.
  const fuelHeight = HUD_DESIGN.fuelHeight * c;
  const fuelDesiredWidth = HUD_DESIGN.fuelWidth * c;
  const minFuelWidth = HUD_DESIGN.minFuelWidth * c;
  const fuelGapToGroup = HUD_DESIGN.fuelGapToGroup * c;
  const fuelRowStartX = leftStickBaseRight + HUD_DESIGN.fuelSideGap * c;
  const fuelRoom = groupLeft - fuelGapToGroup - fuelRowStartX;
  const fuelAboveGroup = fuelRoom < minFuelWidth;
  let fuelPillWidth: number;
  let fuelStartX: number;
  let fuelPillX: number;
  let fuelY: number;
  if (fuelAboveGroup) {
    const fuelEdgeInset = HUD_DESIGN.fuelAboveGroupPadding * c;
    const maxFuelWidth = Math.max(1, innerW - fuelEdgeInset * 2);
    fuelPillWidth = Math.min(fuelDesiredWidth, maxFuelWidth);
    const halfWidth = fuelPillWidth / 2;
    const minCenterX = Math.max(
      safe.left + fuelEdgeInset + halfWidth,
      leftStickX + stickHitRadius + fuelGapToGroup + halfWidth,
    );
    const maxCenterX = Math.min(
      cssWidth - safe.right - fuelEdgeInset - halfWidth,
      rightStickX - stickHitRadius - fuelGapToGroup - halfWidth,
    );
    fuelPillX =
      minCenterX <= maxCenterX
        ? clamp(groupCenterX, minCenterX, maxCenterX)
        : safe.left + innerW / 2;
    fuelStartX = fuelPillX - halfWidth;
    fuelY = groupTop - HUD_DESIGN.fuelAboveGroupGap * c - fuelHeight / 2;
  } else {
    fuelPillWidth = Math.min(fuelDesiredWidth, fuelRoom);
    fuelStartX = fuelRowStartX;
    fuelPillX = fuelStartX + fuelPillWidth / 2;
    fuelY = cssHeight - safe.bottom - HUD_DESIGN.bottomRowBottomOffset * c;
  }
  const fuelLabelY = fuelY + HUD_DESIGN.fuelLabelOffsetY * c;
  const fuelLabelSize = fontSize(HUD_DESIGN.fuelLabelSize, c);
  const fuelBarMarginX = HUD_DESIGN.fuelBarMarginX * c;
  const fuelBarHeight = Math.max(3, HUD_DESIGN.fuelBarHeight * c);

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
  const aimPillY =
    stickY -
    stickBaseRadius -
    HUD_DESIGN.aimPillGapAboveStick * c -
    aimPillHeight / 2;
  const anglePillX = safe.left + HUD_DESIGN.aimPillLeftX * c + aimPillWidth / 2;
  const powerPillX = anglePillX + aimPillWidth + HUD_DESIGN.aimPillGap * c;
  const aimValueY = aimPillY + HUD_DESIGN.aimValueOffsetY * c;
  const aimValueSize = fontSize(HUD_DESIGN.aimValueSize, c);
  const aimLabelY = aimPillY + HUD_DESIGN.aimLabelOffsetY * c;
  const aimLabelSize = fontSize(HUD_DESIGN.aimLabelSize, c);
  const powerScaleWidth = HUD_DESIGN.powerScaleWidth * c;
  const powerScaleHeight = Math.max(3, HUD_DESIGN.powerScaleHeight * c);
  const powerScaleX = powerPillX - powerScaleWidth / 2;
  const powerScaleY =
    aimPillY -
    aimPillHeight / 2 -
    HUD_DESIGN.powerScaleGap * c -
    powerScaleHeight / 2;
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
    windCenterX,
    windBarY,
    windBarWidth,
    windBarHeight,
    windBarRadius,
    windTextY,
    windTextSize,
    timerX,
    timerY,
    timerWidth,
    timerHeight,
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
    leftStickX,
    leftStickY: stickY,
    rightStickX,
    rightStickY: stickY,
    stickBaseRadius,
    stickKnobRadius,
    stickKnobTravel,
    stickHitRadius,
    fuelStartX,
    fuelPillX,
    fuelY,
    fuelPillWidth,
    fuelHeight,
    fuelAboveGroup,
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
