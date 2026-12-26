// Чистый расчёт адаптивной раскладки боя: камера (видимое окно CAMERA_VIEW.width
// внутри мира WORLD_WIDTH×GAME.height), боевой HUD по CSS-якорям с учётом safe-area и сцена оверлеев.
// Модуль не зависит от Phaser/DOM, чтобы его можно было проверить в node --test.

import { CAMERA_FRAMING, CAMERA_VIEW, GAME, MOVEMENT, WORLD_WIDTH } from '../constants.ts';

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
  /** Базовая видимая ширина мира по X (pixelWidth / zoom, не больше WORLD_WIDTH), без зума обзора. */
  visibleWorldWidth: number;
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
  /** HUD сенсорного устройства (включает квадратные иконки паузы/обзора и утолщённую шкалу топлива). */
  touchControls: boolean;
  /** Пауза и обзор отрисованы компактными квадратными кнопками-иконками (сенсор). */
  chromeIconButtons: boolean;
  /** «ОГОНЬ!» и переключатель оружия используют сенсорные clamp-размеры (126–140×54–60). */
  compactTouchControls: boolean;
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
  /** Нижняя граница резерва под ряд иконок активных бустеров в верхнем левом углу. */
  boosterRowBottom: number;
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
  /** Топливо расположено непосредственно над блоком УГОЛ/СИЛА (левый край выровнен по пилюлям). */
  fuelAboveGroup: boolean;
  /** Топливо в левой зоне над УГОЛ/СИЛА (на сенсоре и десктопе; между бустерами/верхним HUD и шкалой силы). */
  fuelLeftZone: boolean;
  /** Аварийный fallback: топливо уходит под панель удара (не помещается слева/в верхней правой полосе). */
  fuelBelowStrike: boolean;
  fuelPillRadius: number;
  fuelLabelX: number;
  fuelLabelY: number;
  fuelLabelSize: number;
  /** Компактный режим на очень узком портрете: подпись скрыта, число и шкала остаются. */
  fuelCompact: boolean;
  fuelValueX: number;
  fuelValueY: number;
  fuelValueSize: number;
  fuelIconX: number;
  fuelIconY: number;
  fuelIconSize: number;
  fuelIconTileX: number;
  fuelIconTileY: number;
  fuelIconTileSize: number;
  fuelIconTileRadius: number;
  fuelBarX: number;
  fuelBarY: number;
  fuelBarWidth: number;
  fuelBarHeight: number;
  fuelBarRadius: number;
  /** Горизонтальный отступ шкалы от края панели (совместимость с прежним полем). */
  fuelBarMarginX: number;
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
  // HUD режима ручного наведения вертикального удара: счётчик точек и кнопки ОТМЕНА/СБРОС.
  strikePanelX: number;
  strikePanelY: number;
  strikePanelWidth: number;
  strikePanelHeight: number;
  strikePanelRadius: number;
  strikeCounterX: number;
  strikeCounterY: number;
  strikeCounterSize: number;
  strikeButtonWidth: number;
  strikeButtonHeight: number;
  strikeButtonRadius: number;
  strikeButtonFontSize: number;
  strikeButtonGap: number;
  strikeUndoX: number;
  strikeUndoY: number;
  strikeClearX: number;
  strikeClearY: number;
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
  // Топливо: тёмная панель в верхней правой зоне, правее максимальной экранной позиции танка
  // игрока при движении по полю и фокусе камеры на активном танке.
  fuelWidth: 280,
  fuelEdgeInset: 6,
  fuelTankGap: 4,
  fuelTopGap: 8,
  fuelStackGap: 8,
  fuelPillRadius: 9,
  fuelPaddingX: 6,
  fuelPaddingY: 6,
  fuelIconTileSize: 38,
  fuelIconTileRadius: 8,
  fuelIconScale: 0.78,
  fuelIconGap: 8,
  fuelValueSize: 24,
  fuelLabelSize: 14,
  fuelBarGap: 5,
  fuelBarHeight: 12,
  fuelBarRadius: 6,
  // Минимальная ширина правой колонки (CSS px), чтобы подпись и число поместились рядом.
  fuelCompactThreshold: 120,
  // Оценка ширины 3-значного числа в долях от кегля для проверки минимальной ширины.
  fuelCompactValueWidthRatio: 1.8,
  groupGapToRightStick: 10,
  // Минимальный зазор между левой зоной захвата стика и группой кнопок при расчёте нижнего масштаба.
  bottomRowMinGap: 4,
  // Сенсорные ограничения нижнего ряда: «ОГОНЬ!» 126–140×54–60, переключатель 80–95×ту же высоту.
  touchFireMinWidth: 126,
  touchFireMaxWidth: 140,
  touchFireMinHeight: 54,
  touchFireMaxHeight: 60,
  touchToggleMinWidth: 80,
  touchToggleMaxWidth: 95,
  // Сенсорные квадратные кнопки паузы и обзора: 44 + 14*scale, clamp 48..64 CSS px.
  touchChromeBaseSize: 44,
  touchChromeSizeGain: 14,
  touchChromeMinSize: 48,
  touchChromeMaxSize: 64,
  touchChromeButtonGap: 6,
  touchChromeGapBelowTop: 4,
  // Десктоп: текстовые кнопки паузы/обзора крупнее на 25%.
  desktopChromeBoost: 1.25,
  // Десктопное топливо слева над пилюлями: ширина не больше 1.25 ширины блока УГОЛ/СИЛА.
  desktopFuelWidthToPills: 1.25,
  // Короткий сенсорный ландшафт с нижним safe-area: прицел и шкала чуть ближе к стику/пилюлям.
  shortTouchAimGapAboveStick: 10,
  shortTouchPowerScaleGap: 5,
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
  // Счётчик ручного вертикального удара под верхним HUD: тёмная панель, крупная строка и две кнопки.
  strikeGapBelowTopHud: 8,
  strikePanelMaxWidth: 340,
  strikePanelMarginX: 12,
  strikePanelPaddingX: 10,
  strikePanelPaddingY: 8,
  strikePanelRadius: 10,
  strikeCounterSize: 16,
  strikeCounterGap: 6,
  strikeButtonWidth: 96,
  strikeButtonWidthTouch: 104,
  strikeButtonHeight: 36,
  strikeButtonHeightTouch: 44,
  strikeButtonMinHeight: 32,
  strikeButtonRadius: 8,
  strikeButtonFontSize: 13,
  strikeButtonGap: 8,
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

// Суммарный коэффициент design px, который занимают стики и зазор до группы кнопок
// в бюджете ширины между зонами захвата (нужен для проверки сенсорных минимумов).
const TOUCH_ROW_STICK_DESIGN_WIDTH =
  2 * HUD_DESIGN.stickMargin +
  4 * HUD_DESIGN.stickBaseRadius +
  HUD_DESIGN.stickHitPadding +
  HUD_DESIGN.groupGapToRightStick;
// Минимальный зазор (CSS px) между группой кнопок и зоной захвата левого стика.
const TOUCH_ROW_SAFETY_MARGIN = 2;

// Резерв под ряд иконок бустеров (используется и в GameScene для отрисовки BOOSTER_HUD).
export const BOOSTER_HUD_RESERVE = {
  iconSize: 24,
  minIconSize: 12,
  padding: 3,
  rowGapFromUtility: 1.6,
} as const;

// Консервативные ширины текста топлива в долях кегля (Rubik bold 700/800):
// «ТОПЛИВО» ≈ 5.04em, «FUEL» ≈ 2.58em, три цифры ≈ 2.08em. Запас исключает
// наложение подписи и числа при любых значениях топлива.
export const FUEL_TEXT_METRICS = {
  labelWidthRatio: 5.2,
  valueWidthRatio: 2.2,
  touchLabelValueGap: 4,
  desktopLabelValueGap: 6,
  minValueSize: 16,
} as const;

// Параметры сенсорной горизонтальной панели топлива в левой зоне (CSS px).
const TOUCH_FUEL = {
  outerGap: 4,
  // Зазор от нижнего края панели топлива до шкалы силы (2–4 CSS px).
  abovePillGap: 3,
  // Плотная пластина для короткого ландшафта (22 px вместо 32).
  densePaddingY: 2,
  denseIconTile: 18,
  denseAbovePillGap: 2,
  paddingX: 5,
  paddingY: 4,
  iconTile: 24,
  iconScale: 0.78,
  iconGap: 4,
  labelValueGap: FUEL_TEXT_METRICS.touchLabelValueGap,
  valueBarGap: 5,
  minLabelBarWidth: 34,
  targetLabelBarWidth: 60,
  minCompactBarWidth: 20,
  targetCompactBarWidth: 46,
  minBarHeight: 18,
  maxBarHeight: 22,
  barHeightDesign: 30,
  minBarRadius: 5,
  minLabelSize: 12,
  maxLabelSize: 14,
  labelSizeDesign: 16,
  minValueSize: 16,
  maxValueSize: 18,
  valueSizeDesign: 22,
} as const;

function computeBoosterRowBottom(
  utilityY: number,
  utilitySize: number,
  scale: number,
): number {
  const iconSize = Math.max(
    BOOSTER_HUD_RESERVE.minIconSize,
    BOOSTER_HUD_RESERVE.iconSize * scale,
  );
  const pad = BOOSTER_HUD_RESERVE.padding * scale;
  const frameSize = iconSize + pad * 2;
  const centerY =
    utilityY +
    utilitySize * BOOSTER_HUD_RESERVE.rowGapFromUtility +
    pad +
    iconSize / 2;
  return centerY + frameSize / 2;
}

const EMPTY_SAFE_AREA: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };

// Максимальный вылет танка игрока вправо от root.x в мировых px: корпус/тень ±43,
// ствол 52 px плюс сдвиг пивота башни от наклона корпуса до 35° (30·sin35° ≈ 17) → ~70 + запас.
const TANK_FUEL_RIGHT_REACH = 72;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Нормализует базовую видимую ширину мира (окно камеры может быть шире 1280, до 1500). */
export function normalizeBaseVisibleWorldWidth(visibleWorldWidth?: number): number {
  const raw =
    visibleWorldWidth !== undefined &&
    Number.isFinite(visibleWorldWidth) &&
    visibleWorldWidth > 0
      ? visibleWorldWidth
      : CAMERA_VIEW.width;
  return clamp(raw, 1, WORLD_WIDTH);
}

/**
 * Доля ширины экрана, правее которой танк игрока не появляется при движении по полю
 * и фокусе камеры на активном танке для заданной базовой ширины окна камеры.
 * При 1280 это прежние 0.8453; при 1500 (ультраширокий/низкий ландшафт) — 0.868.
 */
export function tankScreenRightRatio(
  visibleWorldWidth: number = CAMERA_VIEW.width,
): number {
  const view = normalizeBaseVisibleWorldWidth(visibleWorldWidth);
  const maxWorldLeft = Math.max(0, WORLD_WIDTH - view);
  return Math.max(0, (MOVEMENT.maxX + TANK_FUEL_RIGHT_REACH - maxWorldLeft) / view);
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
 * Камера с умным кадрированием по высоте: zoom подбирается так, чтобы по вертикали
 * в кадр попадало ~CAMERA_FRAMING.targetVisibleWorldHeight мира (небо + рельеф + кислота),
 * но окно не становилось уже доступной ширины мира и не превышало maxVisibleWorldHeight
 * (запас на тряску в пределах VERTICAL_BLEED). canvas всегда заполнен фоном без полос.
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
  // Умное кадрирование по высоте: на низком ландшафте приближаем (frameZoom), но не
  // сильнее ширины окна CAMERA_VIEW и не дальше всей ширины мира; отдаление ограничено
  // maxVisibleWorldHeight, чтобы не выйти за запас отрисовки VERTICAL_BLEED.
  const widthZoom = safePixelWidth / CAMERA_VIEW.width;
  const worldZoom = safePixelWidth / WORLD_WIDTH;
  const frameZoom = safePixelHeight / CAMERA_FRAMING.targetVisibleWorldHeight;
  const bleedCapZoom = safePixelHeight / CAMERA_FRAMING.maxVisibleWorldHeight;
  const zoom = Math.max(bleedCapZoom, Math.min(widthZoom, Math.max(frameZoom, worldZoom)));
  const visibleWorldWidth = Math.min(WORLD_WIDTH, safePixelWidth / zoom);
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
    visibleWorldWidth,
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
  /** Базовая видимая ширина мира из ViewportMetrics (по умолчанию CAMERA_VIEW.width). */
  visibleWorldWidth?: number;
  /**
   * Число активных иконок бустеров в верхнем левом углу боя. При 0 сенсорная панель
   * топлива может подняться выше резерва бустерного ряда. По умолчанию 1
   * (консервативный резерв полосы для старых вызовов).
   */
  boosterCount?: number;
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
  let controlScale = Math.max(0.01, Math.min(chromeControlScale, bottomFitScale));
  // На сенсоре «ОГОНЬ!» и переключатель имеют минимумы 126×54 и 80×54 CSS px.
  // Если при обычном controlScale они не помещаются между зонами стиков,
  // слегка уменьшаем стики (но не ниже scale), чтобы сохранить удобные кнопки.
  let compactTouchControls = false;
  if (input.touch) {
    const touchRowBudget = (cc: number): number =>
      innerW * (1 - 2 * STICK_SHIFT_X_RATIO) -
      TOUCH_ROW_SAFETY_MARGIN -
      TOUCH_ROW_STICK_DESIGN_WIDTH * cc;
    const touchMinGroupWidth = (cc: number): number =>
      HUD_DESIGN.touchToggleMinWidth +
      HUD_DESIGN.toggleFireGap * cc +
      HUD_DESIGN.touchFireMinWidth;
    if (touchMinGroupWidth(controlScale) <= touchRowBudget(controlScale) + 1e-6) {
      compactTouchControls = true;
    } else {
      const cCap =
        (innerW * (1 - 2 * STICK_SHIFT_X_RATIO) -
          TOUCH_ROW_SAFETY_MARGIN -
          HUD_DESIGN.touchToggleMinWidth -
          HUD_DESIGN.touchFireMinWidth) /
        (TOUCH_ROW_STICK_DESIGN_WIDTH + HUD_DESIGN.toggleFireGap);
      if (cCap >= scale && cCap > 0.01) {
        controlScale = Math.min(controlScale, cCap);
        compactTouchControls =
          touchMinGroupWidth(controlScale) <= touchRowBudget(controlScale) + 1e-6;
      }
    }
  }
  const chromeIconButtons = input.touch;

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
  const boosterRowBottom = computeBoosterRowBottom(utilityY, utilitySize, scale);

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

  let pauseWidth: number;
  let pauseHeight: number;
  let pauseX: number;
  let pauseY: number;
  let pauseRadius: number;
  let pauseFontSize: number;
  let viewButtonWidth: number;
  let viewButtonHeight: number;
  let viewButtonX: number;
  let viewButtonY: number;
  let viewButtonRadius: number;
  let viewButtonFontSize: number;

  if (chromeIconButtons) {
    // Сенсор: две квадратные кнопки-иконки рядом в правом верхнем углу,
    // под таймером и по правому краю вражеской HP-полосы. Размер растёт с масштабом HUD.
    const side = Math.round(
      clamp(
        HUD_DESIGN.touchChromeBaseSize + HUD_DESIGN.touchChromeSizeGain * scale,
        HUD_DESIGN.touchChromeMinSize,
        HUD_DESIGN.touchChromeMaxSize,
      ),
    );
    const gap = HUD_DESIGN.touchChromeButtonGap;
    const gapBelow = HUD_DESIGN.touchChromeGapBelowTop;
    const hpRightEdge = hpRightX + hpBarWidth;
    pauseWidth = side;
    pauseHeight = side;
    viewButtonWidth = side;
    viewButtonHeight = side;
    viewButtonX = hpRightEdge - side / 2;
    pauseX = viewButtonX - side - gap;
    const pairLeft = pauseX - side / 2;
    let pairTop = timerY + timerHeight + gapBelow;
    const overlapsWindHorizontally =
      pairLeft < windCenterX + windBarWidth / 2 &&
      hpRightEdge > windCenterX - windBarWidth / 2;
    if (overlapsWindHorizontally) {
      pairTop = Math.max(pairTop, windBarY + windBarHeight + gapBelow);
    }
    pauseY = pairTop + side / 2;
    viewButtonY = pauseY;
    pauseRadius = clamp(side * 0.24, 10, 14);
    viewButtonRadius = pauseRadius;
    // Кегль не используется (кнопки рисуют векторные иконки), но остаётся валидным.
    pauseFontSize = 8;
    viewButtonFontSize = 8;
  } else {
    // Десктоп: колонка текстовых кнопок «ПАУЗА» и «ОБЗОР», крупнее на 25%.
    const desktopChromeScale = chromeControlScale * HUD_DESIGN.desktopChromeBoost;
    pauseWidth = HUD_DESIGN.pauseWidth * desktopChromeScale;
    pauseHeight = HUD_DESIGN.pauseHeight * desktopChromeScale;
    const pauseRight = cssWidth - safe.right - HUD_DESIGN.timerRightMargin * scale;
    pauseX = pauseRight - pauseWidth / 2;
    pauseY =
      timerY + timerHeight + HUD_DESIGN.pauseGapAbove * scale + pauseHeight / 2;
    pauseFontSize = fontSize(HUD_DESIGN.pauseFontSize, desktopChromeScale);
    pauseRadius = Math.min(10 * desktopChromeScale, 14, pauseHeight / 2);

    viewButtonWidth = HUD_DESIGN.viewWidth * desktopChromeScale;
    viewButtonHeight = HUD_DESIGN.viewHeight * desktopChromeScale;
    viewButtonX = pauseRight - viewButtonWidth / 2;
    viewButtonY =
      pauseY +
      pauseHeight / 2 +
      HUD_DESIGN.viewGapBelowPause * scale +
      viewButtonHeight / 2;
    viewButtonRadius = Math.min(10 * desktopChromeScale, 14, viewButtonHeight / 2);
    viewButtonFontSize = fontSize(HUD_DESIGN.viewFontSize, desktopChromeScale);
  }

  // Нижняя граница верхнего HUD: под ней начинаются панель удара и топливный виджет.
  const topHudBottom = Math.max(
    hpBarY + hpBarHeight,
    hpLabelY + hpLabelSize * 1.4,
    utilityY + utilitySize * 1.4,
    centerPillY + centerPillHeight / 2,
    windBarY + windBarHeight,
    timerY + timerHeight,
    pauseY + pauseHeight / 2,
    viewButtonY + viewButtonHeight / 2,
  );

  // --- Нижняя панель: стики сдвинуты внутрь, группа кнопок между ними ---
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
  const rightStickBaseLeft = rightStickX - stickBaseRadius;

  // --- Кнопка выбора оружия и «ОГОНЬ!» (прижаты к правому стику) ---
  const toggleFireGap = HUD_DESIGN.toggleFireGap * c;
  let toggleIconSize: number;
  let toggleArrowSize: number;
  let weaponToggleWidth: number;
  let weaponToggleHeight: number;
  let fireWidth: number;
  let fireHeight: number;
  let toggleIconOffsetX: number;
  let toggleIconOffsetY: number;
  let toggleArrowOffsetX: number;
  let toggleArrowOffsetY: number;

  if (compactTouchControls) {
    // Сенсор: «ОГОНЬ!» 126–140×54–60, переключатель 80–95 той же высоты,
    // иконка и стрелки собраны в центре кнопки.
    fireWidth = clamp(
      HUD_DESIGN.fireWidth * c,
      HUD_DESIGN.touchFireMinWidth,
      HUD_DESIGN.touchFireMaxWidth,
    );
    fireHeight = clamp(
      HUD_DESIGN.fireHeight * c,
      HUD_DESIGN.touchFireMinHeight,
      HUD_DESIGN.touchFireMaxHeight,
    );
    weaponToggleWidth = clamp(
      WEAPON_TOGGLE_DESIGN_WIDTH * c,
      HUD_DESIGN.touchToggleMinWidth,
      HUD_DESIGN.touchToggleMaxWidth,
    );
    weaponToggleHeight = fireHeight;
    toggleIconSize = weaponToggleHeight * 0.68;
    toggleArrowSize = toggleIconSize * 0.42;
    const toggleArrowGap = toggleIconSize * 0.11;
    const contentWidth = toggleArrowSize + toggleArrowGap + toggleIconSize;
    toggleArrowOffsetX = -contentWidth / 2 + toggleArrowSize / 2;
    toggleIconOffsetX =
      -contentWidth / 2 + toggleArrowSize + toggleArrowGap + toggleIconSize / 2;
    toggleIconOffsetY = 0;
    toggleArrowOffsetY = 0;
  } else {
    // Десктоп (и крошечный портрет, где сенсорные минимумы не помещаются): прежняя геометрия.
    toggleIconSize = HUD_DESIGN.weaponToggleIconSize * c;
    toggleArrowSize = HUD_DESIGN.weaponToggleArrowSize * c;
    const togglePadLeft = HUD_DESIGN.weaponTogglePadLeft * c;
    const togglePadRight = HUD_DESIGN.weaponTogglePadRight * c;
    const togglePadTop = HUD_DESIGN.weaponTogglePadTop * c;
    const togglePadBottom = HUD_DESIGN.weaponTogglePadBottom * c;
    const toggleArrowGap = HUD_DESIGN.weaponToggleArrowGap * c;
    weaponToggleWidth =
      togglePadLeft + toggleArrowSize + toggleArrowGap + toggleIconSize + togglePadRight;
    weaponToggleHeight = togglePadTop + toggleIconSize + togglePadBottom;
    fireWidth = HUD_DESIGN.fireWidth * c;
    fireHeight = HUD_DESIGN.fireHeight * c;
    toggleIconOffsetX =
      weaponToggleWidth / 2 - togglePadRight - toggleIconSize / 2;
    toggleIconOffsetY =
      -weaponToggleHeight / 2 + togglePadTop + toggleIconSize / 2;
    toggleArrowOffsetX =
      -weaponToggleWidth / 2 + togglePadLeft + toggleArrowSize / 2;
    toggleArrowOffsetY = toggleIconOffsetY;
  }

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
  // Кегль «ОГОНЬ!» пропорционален фактической высоте кнопки (на десктопе = 34 * c).
  const fireFontSize = Math.max(
    8,
    Math.round((HUD_DESIGN.fireFontSize * fireHeight) / HUD_DESIGN.fireHeight),
  );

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
  const shortTouchLandscape = input.touch && innerH <= 300 && safe.bottom > 0;
  const aimPillGapAboveStick = shortTouchLandscape
    ? HUD_DESIGN.shortTouchAimGapAboveStick
    : HUD_DESIGN.aimPillGapAboveStick;
  const powerScaleGap = shortTouchLandscape
    ? HUD_DESIGN.shortTouchPowerScaleGap
    : HUD_DESIGN.powerScaleGap;
  const aimPillWidth = HUD_DESIGN.aimPillWidth * c;
  const aimPillHeight = HUD_DESIGN.aimPillHeight * c;
  const aimPillRadius = HUD_DESIGN.aimPillRadius * c;
  const aimPillY =
    stickY -
    stickBaseRadius -
    aimPillGapAboveStick * c -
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
    powerScaleGap * c -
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

  // --- HUD ручного наведения вертикального удара (под верхним HUD, по центру safe-area) ---
  const strikePanelWidth = Math.max(
    1,
    Math.min(
      HUD_DESIGN.strikePanelMaxWidth,
      innerW - HUD_DESIGN.strikePanelMarginX * 2,
    ),
  );
  const strikePadX = HUD_DESIGN.strikePanelPaddingX;
  const strikePadY = HUD_DESIGN.strikePanelPaddingY;
  const strikeButtonGap = HUD_DESIGN.strikeButtonGap;
  const strikeCounterSize = clamp(
    Math.round(HUD_DESIGN.strikeCounterSize * Math.max(scale, input.touch ? 0.86 : 0.9)),
    14,
    20,
  );
  const strikeCounterHeight = Math.max(18, Math.round(strikeCounterSize * 1.35));
  const strikeButtonHeight = input.touch
    ? HUD_DESIGN.strikeButtonHeightTouch
    : clamp(
        Math.round(HUD_DESIGN.strikeButtonHeight * scale),
        HUD_DESIGN.strikeButtonMinHeight,
        44,
      );
  const strikeButtonFontSize = clamp(
    Math.round(HUD_DESIGN.strikeButtonFontSize * Math.max(1, strikeButtonHeight / 40)),
    11,
    input.touch ? 15 : 14,
  );
  let strikeButtonWidth = input.touch
    ? HUD_DESIGN.strikeButtonWidthTouch
    : clamp(Math.round(HUD_DESIGN.strikeButtonWidth * scale), 82, 112);
  const strikeMaxButtonByWidth = Math.floor(
    (strikePanelWidth - strikePadX * 2 - strikeButtonGap) / 2,
  );
  if (strikeMaxButtonByWidth >= 44 && strikeButtonWidth > strikeMaxButtonByWidth) {
    strikeButtonWidth = strikeMaxButtonByWidth;
  }
  const strikePanelHeight =
    strikePadY * 2 + strikeCounterHeight + HUD_DESIGN.strikeCounterGap + strikeButtonHeight;
  const strikePanelX = centerX;
  const strikePanelTop = topHudBottom + HUD_DESIGN.strikeGapBelowTopHud;
  const strikePanelY = strikePanelTop + strikePanelHeight / 2;
  const strikeCounterX = strikePanelX;
  const strikeCounterY = strikePanelTop + strikePadY + strikeCounterHeight / 2;
  const strikeButtonRowY =
    strikePanelTop + strikePanelHeight - strikePadY - strikeButtonHeight / 2;
  const strikeButtonsTotal = strikeButtonWidth * 2 + strikeButtonGap;
  const strikeUndoX = strikePanelX - strikeButtonsTotal / 2 + strikeButtonWidth / 2;
  const strikeClearX = strikeUndoX + strikeButtonWidth + strikeButtonGap;
  const strikeUndoY = strikeButtonRowY;
  const strikeClearY = strikeButtonRowY;

  // --- Топливо ---
  // Приоритет для всех платформ: слева непосредственно над блоком УГОЛ/СИЛА.
  // Если сверху тесно — плотная пластина (сенсор) или меньшие отступы (десктоп);
  // верхняя правая полоса / под панелью удара остаются только аварийным fallback.
  const baseVisibleWorldWidth = normalizeBaseVisibleWorldWidth(input.visibleWorldWidth);
  const fuelEdgeInset = Math.max(4, HUD_DESIGN.fuelEdgeInset * c);
  const fuelTankGap = HUD_DESIGN.fuelTankGap * c;
  const fuelRightEdge = cssWidth - safe.right - fuelEdgeInset;
  const fuelTankBoundary =
    cssWidth * tankScreenRightRatio(baseVisibleWorldWidth) + fuelTankGap;
  const fuelStripRoom = Math.max(0, fuelRightEdge - fuelTankBoundary);
  const fuelTopAtTopHud = topHudBottom + HUD_DESIGN.fuelTopGap;

  let fuelAboveGroup = false;
  let fuelLeftZone = false;
  let fuelBelowStrike = false;
  let fuelPillWidth = 1;
  let fuelPillX = 0;
  let fuelTop = 0;
  let fuelY = 0;
  let fuelHeight = 1;
  let fuelPillRadius = clamp(HUD_DESIGN.fuelPillRadius * c, 8, 10);
  let fuelLabelX = 0;
  let fuelLabelY = 0;
  let fuelLabelSize = 12;
  let fuelCompact = false;
  let fuelValueX = 0;
  let fuelValueY = 0;
  let fuelValueSize = 16;
  let fuelIconX = 0;
  let fuelIconY = 0;
  let fuelIconSize = 22;
  let fuelIconTileX = 0;
  let fuelIconTileY = 0;
  let fuelIconTileSize = 24;
  let fuelIconTileRadius = 6;
  let fuelBarX = 0;
  let fuelBarY = 0;
  let fuelBarWidth = 1;
  let fuelBarHeight = 14;
  let fuelBarRadius = 7;
  let fuelBarMarginX = 5;

  const rawBoosterCount = input.boosterCount;
  const boosterCount =
    rawBoosterCount === undefined || !Number.isFinite(rawBoosterCount)
      ? 1
      : Math.max(0, Math.floor(rawBoosterCount));
  const upperLeftHudBottom = Math.max(
    hpBarY + hpBarHeight,
    hpLabelY + hpLabelSize * 1.4,
    utilityY + utilitySize * 1.4,
  );
  const leftZoneUpperBottom = boosterCount > 0 ? boosterRowBottom : upperLeftHudBottom;
  const outerGap = TOUCH_FUEL.outerGap;
  const bandTop = leftZoneUpperBottom + outerGap;
  const aimPillLeftEdge = anglePillX - aimPillWidth / 2;
  const aimPillsRightEdge = powerPillX + aimPillWidth / 2;
  const pillsGroupWidth = aimPillWidth * 2 + HUD_DESIGN.aimPillGap * c;
  const powerScaleTopEdge =
    powerScaleY - powerScaleHeight / 2 - powerScaleTickOverhang;
  const strikeLeftEdge = strikePanelX - strikePanelWidth / 2;
  const strikeBottomEdge = strikePanelY + strikePanelHeight / 2;
  const safeRightEdge = cssWidth - safe.right;

  // Заполнение двухрядной панели (иконка+подпись/число сверху, шкала снизу) — десктоп/fallback.
  const fillTwoRowFuel = (opts: {
    pillWidth: number;
    pillLeft: number;
    top: number;
    panelHeight: number;
    paddingX: number;
    paddingY: number;
    iconGap: number;
    tileSize: number;
    tileRadius: number;
    valueSize: number;
    labelSize: number;
    barGap: number;
    barHeight: number;
  }): void => {
    const {
      pillWidth,
      pillLeft,
      top,
      panelHeight,
      paddingX,
      paddingY,
      iconGap,
      tileSize,
      tileRadius,
      valueSize,
      labelSize,
      barGap,
      barHeight,
    } = opts;
    fuelPillWidth = pillWidth;
    fuelPillX = pillLeft + pillWidth / 2;
    fuelTop = top;
    fuelHeight = panelHeight;
    fuelY = top + panelHeight / 2;
    fuelPillRadius = clamp(HUD_DESIGN.fuelPillRadius * c, 8, 10);
    fuelLabelSize = labelSize;
    fuelValueSize = valueSize;
    fuelIconTileSize = tileSize;
    fuelIconSize = Math.round(tileSize * HUD_DESIGN.fuelIconScale);
    fuelIconTileRadius = tileRadius;
    fuelBarHeight = barHeight;
    fuelBarRadius = Math.min(
      barHeight / 2,
      Math.max(input.touch ? TOUCH_FUEL.minBarRadius : 3, HUD_DESIGN.fuelBarRadius * c),
    );
    fuelBarMarginX = paddingX;
    const contentLeft = pillLeft + paddingX;
    const contentRight = pillLeft + pillWidth - paddingX;
    const topRowCenterY = top + paddingY + tileSize / 2;
    fuelIconX = contentLeft + tileSize / 2;
    fuelIconY = topRowCenterY;
    fuelIconTileX = fuelIconX;
    fuelIconTileY = fuelIconY;
    const rightColLeft = contentLeft + tileSize + iconGap;
    const rightColWidth = Math.max(0, contentRight - rightColLeft);
    const requiredLabelWidth = labelSize * FUEL_TEXT_METRICS.labelWidthRatio;
    const requiredValueWidthRatio = FUEL_TEXT_METRICS.valueWidthRatio;
    let labelShown = rightColWidth >= HUD_DESIGN.fuelCompactThreshold;
    let fittedValueSize = valueSize;
    if (labelShown) {
      if (
        requiredLabelWidth +
          FUEL_TEXT_METRICS.desktopLabelValueGap +
          fittedValueSize * requiredValueWidthRatio >
        rightColWidth + 1e-6
      ) {
        const maxFitValueSize = Math.floor(
          (rightColWidth -
            requiredLabelWidth -
            FUEL_TEXT_METRICS.desktopLabelValueGap) /
            requiredValueWidthRatio +
            1e-6,
        );
        if (maxFitValueSize >= FUEL_TEXT_METRICS.minValueSize) {
          fittedValueSize = Math.min(fittedValueSize, maxFitValueSize);
        } else {
          labelShown = false;
        }
      }
    }
    fuelCompact = !labelShown;
    if (labelShown) {
      fuelValueSize = fittedValueSize;
    }
    fuelLabelX = rightColLeft;
    fuelLabelY = topRowCenterY;
    fuelValueX = contentRight;
    fuelValueY = topRowCenterY;
    fuelBarX = contentLeft;
    fuelBarWidth = Math.max(1, pillWidth - paddingX * 2);
    fuelBarY = top + paddingY + tileSize + barGap + barHeight / 2;
  };

  if (input.touch) {
    const padX = TOUCH_FUEL.paddingX;
    const labelSize = clamp(
      Math.round(TOUCH_FUEL.labelSizeDesign * c),
      TOUCH_FUEL.minLabelSize,
      TOUCH_FUEL.maxLabelSize,
    );
    const valueSize = clamp(
      Math.round(TOUCH_FUEL.valueSizeDesign * c),
      TOUCH_FUEL.minValueSize,
      TOUCH_FUEL.maxValueSize,
    );
    const barHeight = clamp(
      Math.round(TOUCH_FUEL.barHeightDesign * c),
      TOUCH_FUEL.minBarHeight,
      TOUCH_FUEL.maxBarHeight,
    );
    const makeTouchMetrics = (padY: number, tileSize: number) => {
      const plateHeight = padY * 2 + tileSize;
      const labelWidth = labelSize * FUEL_TEXT_METRICS.labelWidthRatio;
      const valueWidth = valueSize * FUEL_TEXT_METRICS.valueWidthRatio;
      const valueBlock =
        padX * 2 +
        tileSize +
        TOUCH_FUEL.iconGap +
        valueWidth +
        TOUCH_FUEL.valueBarGap;
      const minLabelWidth =
        valueBlock +
        labelWidth +
        TOUCH_FUEL.labelValueGap +
        TOUCH_FUEL.minLabelBarWidth;
      const desiredLabelWidth =
        valueBlock +
        labelWidth +
        TOUCH_FUEL.labelValueGap +
        TOUCH_FUEL.targetLabelBarWidth;
      const minCompactWidth = valueBlock + TOUCH_FUEL.minCompactBarWidth;
      const desiredCompactWidth = valueBlock + TOUCH_FUEL.targetCompactBarWidth;
      return {
        padY,
        tileSize,
        plateHeight,
        labelWidth,
        valueWidth,
        valueBlock,
        minLabelWidth,
        desiredLabelWidth,
        minCompactWidth,
        desiredCompactWidth,
      };
    };
    const normal = makeTouchMetrics(TOUCH_FUEL.paddingY, TOUCH_FUEL.iconTile);
    const dense = makeTouchMetrics(TOUCH_FUEL.densePaddingY, TOUCH_FUEL.denseIconTile);

    const fitsAbovePills = (m: ReturnType<typeof makeTouchMetrics>, gap: number) => {
      const top = powerScaleTopEdge - gap - m.plateHeight;
      if (top < bandTop - 1e-6) return null;
      const bottom = top + m.plateHeight;
      const overlapsStrikeVertically =
        top < strikeBottomEdge - 0.5 && bottom > strikePanelTop + 0.5;
      const rightBound = overlapsStrikeVertically
        ? strikeLeftEdge - outerGap
        : safeRightEdge - outerGap;
      const width = rightBound - aimPillLeftEdge;
      if (width < m.minCompactWidth - 1e-6) return null;
      return { top, width };
    };

    let metrics = normal;
    let placementLeft = aimPillLeftEdge;
    let placementTop = bandTop;
    let placementWidth = 0;
    let chosen: { top: number; width: number } | null = fitsAbovePills(
      normal,
      TOUCH_FUEL.abovePillGap,
    );
    if (chosen) {
      placementTop = chosen.top;
      placementWidth = chosen.width;
      fuelAboveGroup = true;
    } else {
      chosen = fitsAbovePills(dense, TOUCH_FUEL.denseAbovePillGap);
      if (chosen) {
        metrics = dense;
        placementTop = chosen.top;
        placementWidth = chosen.width;
        fuelAboveGroup = true;
      }
    }
    if (!chosen) {
      // Вариант B: справа от пилюль на той же высоте (только если сверху совсем нет места).
      const besideLeft = aimPillsRightEdge + outerGap;
      const besideWidth = strikeLeftEdge - outerGap - besideLeft;
      const besideBottomLimit = stickY - stickHitRadius - outerGap;
      if (
        besideWidth >= normal.minCompactWidth - 1e-6 &&
        bandTop + normal.plateHeight <= besideBottomLimit + 1e-6
      ) {
        metrics = normal;
        placementLeft = besideLeft;
        placementTop = bandTop;
        placementWidth = besideWidth;
        fuelAboveGroup = false;
        chosen = { top: placementTop, width: placementWidth };
      }
    }

    if (chosen) {
      fuelLeftZone = true;
      const withLabel = placementWidth >= metrics.minLabelWidth - 1e-6;
      fuelCompact = !withLabel;
      fuelPillWidth = withLabel
        ? Math.min(metrics.desiredLabelWidth, placementWidth)
        : Math.min(metrics.desiredCompactWidth, placementWidth);
      fuelTop = placementTop;
      fuelHeight = metrics.plateHeight;
      fuelPillX = placementLeft + fuelPillWidth / 2;
      fuelY = fuelTop + metrics.plateHeight / 2;
      fuelPillRadius = clamp(HUD_DESIGN.fuelPillRadius * c, 8, 10);
      fuelLabelSize = labelSize;
      fuelValueSize = valueSize;
      fuelBarHeight = barHeight;
      fuelBarRadius = Math.min(
        barHeight / 2,
        Math.max(TOUCH_FUEL.minBarRadius, HUD_DESIGN.fuelBarRadius * c),
      );
      fuelBarMarginX = padX;
      fuelIconTileSize = metrics.tileSize;
      fuelIconSize = Math.round(metrics.tileSize * TOUCH_FUEL.iconScale);
      fuelIconTileRadius = clamp(HUD_DESIGN.fuelIconTileRadius * c, 5, 8);
      const plateLeft = placementLeft;
      const plateRight = plateLeft + fuelPillWidth;
      fuelIconTileX = plateLeft + padX + metrics.tileSize / 2;
      fuelIconTileY = fuelY;
      fuelIconX = fuelIconTileX;
      fuelIconY = fuelY;
      const textLeft = plateLeft + padX + metrics.tileSize + TOUCH_FUEL.iconGap;
      if (withLabel) {
        fuelLabelX = textLeft;
        fuelValueX =
          textLeft +
          metrics.labelWidth +
          TOUCH_FUEL.labelValueGap +
          metrics.valueWidth;
        fuelBarX = fuelValueX + TOUCH_FUEL.valueBarGap;
      } else {
        fuelLabelX = textLeft;
        fuelValueX = textLeft + metrics.valueWidth;
        fuelBarX = fuelValueX + TOUCH_FUEL.valueBarGap;
      }
      fuelBarWidth = Math.max(1, plateRight - padX - fuelBarX);
      fuelLabelY = fuelY;
      fuelValueY = fuelY;
      fuelBarY = fuelY;
    }
  }

  // Десктоп: топливо тоже переносится в левую зону над УГОЛ/СИЛА.
  if (!fuelLeftZone && !input.touch) {
    const paddingX = clamp(HUD_DESIGN.fuelPaddingX * c, 5, 10);
    const iconGap = clamp(HUD_DESIGN.fuelIconGap * c, 4, 10);
    const tileSize = clamp(HUD_DESIGN.fuelIconTileSize * c, 28, 38);
    const tileRadius = clamp(HUD_DESIGN.fuelIconTileRadius * c, 5, 8);
    const valueSize = clamp(Math.round(HUD_DESIGN.fuelValueSize * c), 16, 28);
    const labelSize = clamp(Math.round(HUD_DESIGN.fuelLabelSize * c), 12, 14);
    const barGap = clamp(HUD_DESIGN.fuelBarGap * c, 4, 6);
    const barHeight = clamp(HUD_DESIGN.fuelBarHeight * c, 12, 16);
    const compactMinWidth =
      paddingX * 2 +
      tileSize +
      iconGap +
      valueSize * FUEL_TEXT_METRICS.valueWidthRatio;
    const tryDesktopAbovePills = (paddingY: number) => {
      const panelHeight = paddingY * 2 + tileSize + barGap + barHeight;
      const top = powerScaleTopEdge - TOUCH_FUEL.abovePillGap - panelHeight;
      if (top < bandTop - 1e-6) return null;
      const bottom = top + panelHeight;
      const overlapsStrikeVertically =
        top < strikeBottomEdge - 0.5 && bottom > strikePanelTop + 0.5;
      const rightBound = overlapsStrikeVertically
        ? strikeLeftEdge - outerGap
        : safeRightEdge - outerGap;
      const placementWidth = rightBound - aimPillLeftEdge;
      if (placementWidth < compactMinWidth - 1e-6) return null;
      return {
        paddingY,
        top,
        panelHeight,
        pillWidth: Math.min(
          HUD_DESIGN.fuelWidth * c,
          pillsGroupWidth * HUD_DESIGN.desktopFuelWidthToPills,
          placementWidth,
        ),
      };
    };
    const basePaddingY = clamp(HUD_DESIGN.fuelPaddingY * c, 6, 8);
    let fit = tryDesktopAbovePills(basePaddingY);
    if (!fit && basePaddingY > 4) {
      fit = tryDesktopAbovePills(4);
    }
    if (fit) {
      fuelLeftZone = true;
      fuelAboveGroup = true;
      fillTwoRowFuel({
        pillWidth: fit.pillWidth,
        pillLeft: aimPillLeftEdge,
        top: fit.top,
        panelHeight: fit.panelHeight,
        paddingX,
        paddingY: fit.paddingY,
        iconGap,
        tileSize,
        tileRadius,
        valueSize,
        labelSize,
        barGap,
        barHeight,
      });
    }
  }

  if (!fuelLeftZone) {
    // Аварийный fallback: верхняя правая полоса или компакт под панелью удара.
    const paddingX = clamp(HUD_DESIGN.fuelPaddingX * c, 5, 10);
    const paddingY = clamp(HUD_DESIGN.fuelPaddingY * c, 6, 8);
    const iconGap = clamp(HUD_DESIGN.fuelIconGap * c, 4, 10);
    const tileSize = clamp(HUD_DESIGN.fuelIconTileSize * c, 28, 38);
    const tileRadius = clamp(HUD_DESIGN.fuelIconTileRadius * c, 5, 8);
    const valueSize = clamp(Math.round(HUD_DESIGN.fuelValueSize * c), 16, 28);
    const labelSize = clamp(Math.round(HUD_DESIGN.fuelLabelSize * c), 12, 14);
    const barGap = clamp(HUD_DESIGN.fuelBarGap * c, 4, 6);
    const barHeight = input.touch
      ? clamp(
          Math.round(TOUCH_FUEL.barHeightDesign * c),
          TOUCH_FUEL.minBarHeight,
          TOUCH_FUEL.maxBarHeight,
        )
      : clamp(HUD_DESIGN.fuelBarHeight * c, 12, 16);
    const panelHeight = paddingY * 2 + tileSize + barGap + barHeight;
    const compactMinWidth =
      paddingX * 2 +
      tileSize +
      iconGap +
      valueSize * FUEL_TEXT_METRICS.valueWidthRatio;
    const topRightPillWidth = Math.min(HUD_DESIGN.fuelWidth * c, fuelStripRoom);
    const topRightLeft = fuelRightEdge - topRightPillWidth;
    const topRightOverlapsStrike =
      topRightLeft < strikePanelX + strikePanelWidth / 2 - 0.5 &&
      fuelRightEdge > strikeLeftEdge + 0.5 &&
      fuelTopAtTopHud < strikeBottomEdge - 0.5 &&
      fuelTopAtTopHud + panelHeight > strikePanelTop + 0.5;
    const fitsTopRight =
      fuelStripRoom >= compactMinWidth &&
      fuelTopAtTopHud + panelHeight <= stickY - stickHitRadius - fuelTankGap &&
      !topRightOverlapsStrike;
    let pillWidth: number;
    let pillLeft: number;
    let top: number;
    if (fitsTopRight) {
      pillWidth = topRightPillWidth;
      pillLeft = fuelRightEdge - pillWidth;
      top = fuelTopAtTopHud;
    } else {
      const fallbackLeft = safe.left + fuelEdgeInset;
      const fallbackRight = cssWidth - safe.right - fuelEdgeInset;
      pillWidth = Math.min(
        HUD_DESIGN.fuelWidth * c,
        Math.max(1, fallbackRight - fallbackLeft),
      );
      pillLeft = safe.left + innerW / 2 - pillWidth / 2;
      top = strikeBottomEdge + HUD_DESIGN.fuelStackGap * c;
    }
    fuelBelowStrike = !fitsTopRight;
    fillTwoRowFuel({
      pillWidth,
      pillLeft,
      top,
      panelHeight,
      paddingX,
      paddingY,
      iconGap,
      tileSize,
      tileRadius,
      valueSize,
      labelSize,
      barGap,
      barHeight,
    });
  }
  const fuelStartX = fuelPillX - fuelPillWidth / 2;

  return {
    cssWidth,
    cssHeight,
    safe,
    scale,
    controlScale: c,
    touchControls: input.touch,
    chromeIconButtons,
    compactTouchControls,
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
    boosterRowBottom,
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
    fuelLeftZone,
    fuelBelowStrike,
    fuelPillRadius,
    fuelLabelX,
    fuelLabelY,
    fuelLabelSize,
    fuelCompact,
    fuelValueX,
    fuelValueY,
    fuelValueSize,
    fuelIconX,
    fuelIconY,
    fuelIconSize,
    fuelIconTileX,
    fuelIconTileY,
    fuelIconTileSize,
    fuelIconTileRadius,
    fuelBarX,
    fuelBarY,
    fuelBarWidth,
    fuelBarHeight,
    fuelBarRadius,
    fuelBarMarginX,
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
    fireFontSize,
    strikePanelX,
    strikePanelY,
    strikePanelWidth,
    strikePanelHeight,
    strikePanelRadius: HUD_DESIGN.strikePanelRadius,
    strikeCounterX,
    strikeCounterY,
    strikeCounterSize,
    strikeButtonWidth,
    strikeButtonHeight,
    strikeButtonRadius: HUD_DESIGN.strikeButtonRadius,
    strikeButtonFontSize,
    strikeButtonGap,
    strikeUndoX,
    strikeUndoY,
    strikeClearX,
    strikeClearY,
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
