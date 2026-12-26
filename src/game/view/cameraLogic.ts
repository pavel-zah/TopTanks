// Чистая логика умной динамической камеры TopTanks (ТЗ §1, Спринт 2):
// режимы follow / pan / projectile / hold + независимый зум-обзор всей карты.
// Без Phaser/DOM/таймеров — проверяется через `node --test` (cameraLogic.test.mjs).
// Импорты с `.ts`, чтобы Node 24 запускал модуль без сборки.

import { CAMERA_CONTROL, CAMERA_VIEW, TANK, WORLD_WIDTH } from '../constants.ts';

/** Режим наведения камеры по горизонтали. */
export type CameraMode = 'follow' | 'pan' | 'projectile' | 'hold';

/** Фаза зум-обзора «вся карта» (может идти параллельно любому режиму наведения). */
export type OverviewPhase = 'idle' | 'zoomingOut' | 'holding' | 'zoomingIn';

export interface CameraStepInput {
  /** X активного танка (цель начала хода / возврата). */
  tankX: number;
  /** X активного снаряда/центра группы или null, если активных снарядов и бомб нет. */
  projectileX: number | null;
}

export interface CameraLogicOptions {
  worldWidth?: number;
  viewWidth?: number;
}

export interface CameraLogicSnapshot {
  mode: CameraMode;
  /** Желаемый центр камеры (клэмп по базовому окну CAMERA_VIEW.width). */
  focusX: number;
  /** Фактический центр с учётом текущего зума обзора (в обзоре прижат к центру мира). */
  appliedFocusX: number;
  followTargetX: number;
  moveActive: boolean;
  projectileX: number | null;
  holdX: number;
  holdRemainingMs: number;
  overviewPhase: OverviewPhase;
  overviewProgress: number;
  overviewZoomFactor: number;
  overviewActive: boolean;
  /** Фактическая видимая ширина мира при текущем зуме обзора. */
  viewWidth: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function safePositive(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Центр окна шириной viewWidth, прижатого к границам мира [0, worldWidth]:
 * диапазон центра = [viewWidth/2, worldWidth - viewWidth/2].
 */
export function clampCameraFocus(
  focusX: number,
  viewWidth: number,
  worldWidth: number = WORLD_WIDTH,
): number {
  const world = safePositive(worldWidth, WORLD_WIDTH);
  const view = Math.min(safePositive(viewWidth, CAMERA_VIEW.width), world);
  const minCenter = view / 2;
  const maxCenter = world - view / 2;
  const safeFocus = Number.isFinite(focusX) ? focusX : (minCenter + maxCenter) / 2;
  return clamp(safeFocus, minCenter, maxCenter);
}

/**
 * Фокус камеры, при котором оба танка (центры tankAX/tankBX, визуальный радиус halfWidth)
 * целиком помещаются в окно viewWidth. Если активный фокус уже подходит — возвращается он;
 * если не подходит — ближайший допустимый фокус в пределах клэмпа камеры; если оба танка
 * одновременно не помещаются — активный фокус без изменений.
 */
export function keepTanksInView(
  activeFocusX: number,
  tankAX: number,
  tankBX: number,
  halfWidth: number = TANK.visualHalfWidth,
  viewWidth: number = CAMERA_VIEW.width,
  worldWidth: number = WORLD_WIDTH,
): number {
  const base = clampCameraFocus(activeFocusX, viewWidth, worldWidth);
  if (!Number.isFinite(tankAX) || !Number.isFinite(tankBX)) return base;
  const world = safePositive(worldWidth, WORLD_WIDTH);
  const view = Math.min(safePositive(viewWidth, CAMERA_VIEW.width), world);
  const halfView = view / 2;
  const safeHalf = Number.isFinite(halfWidth) && halfWidth > 0 ? halfWidth : 0;
  const minTank = Math.min(tankAX, tankBX);
  const maxTank = Math.max(tankAX, tankBX);
  // Окно [focus - halfView, focus + halfView] содержит оба танка с запасом safeHalf.
  const feasibleMin = maxTank + safeHalf - halfView;
  const feasibleMax = minTank - safeHalf + halfView;
  if (feasibleMin > feasibleMax) return base;
  const lo = Math.max(feasibleMin, halfView);
  const hi = Math.min(feasibleMax, world - halfView);
  if (lo > hi) return base;
  return clamp(base, lo, hi);
}

/** Множитель зума обзора: 1 — базовое окно CAMERA_VIEW.width, меньше — видна вся карта. */
export function overviewBaseZoomFactor(
  viewWidth: number = CAMERA_VIEW.width,
  worldWidth: number = WORLD_WIDTH,
): number {
  const world = safePositive(worldWidth, WORLD_WIDTH);
  const view = safePositive(viewWidth, CAMERA_VIEW.width);
  return Math.min(1, view / world);
}

/** Плавная кривая 0..1 для переездов камеры (easeInOutCubic). */
export function easeInOutCubic(t: number): number {
  const p = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

/** Мягкая кривая 0..1 (smoothstep) для зума обзора. */
export function easeInOutQuad(t: number): number {
  const p = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  return p * p * (3 - 2 * p);
}

/**
 * Фактический множитель зума обзора при линейном прогрессе 0..1:
 * 1 → overviewBaseZoomFactor (ширина окна CAMERA_VIEW.width → WORLD_WIDTH).
 */
export function overviewZoomFactor(
  progress: number,
  viewWidth: number = CAMERA_VIEW.width,
  worldWidth: number = WORLD_WIDTH,
): number {
  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  const base = overviewBaseZoomFactor(viewWidth, worldWidth);
  return 1 + (base - 1) * easeInOutQuad(p);
}

/** Видимая ширина мира при множителе зума factor (1 = базовое окно 1280). */
export function visibleWorldWidth(
  zoomFactor: number,
  viewWidth: number = CAMERA_VIEW.width,
  worldWidth: number = WORLD_WIDTH,
): number {
  const world = safePositive(worldWidth, WORLD_WIDTH);
  const view = safePositive(viewWidth, CAMERA_VIEW.width);
  const safeFactor = safePositive(zoomFactor, 1);
  return Math.min(world, Math.max(view, view / safeFactor));
}

/** Экспоненциальный lerp, независимый от частоты кадров (dtMs, ratePerSec — 1/с). */
export function followLerp(
  current: number,
  target: number,
  dtMs: number,
  ratePerSec: number,
): number {
  const safeCurrent = Number.isFinite(current) ? current : target;
  const safeTarget = Number.isFinite(target) ? target : safeCurrent;
  const safeDt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
  const safeRate = Number.isFinite(ratePerSec) && ratePerSec > 0 ? ratePerSec : 0;
  if (safeDt === 0 || safeRate === 0) return safeCurrent;
  const alpha = 1 - Math.exp(-safeRate * (safeDt / 1000));
  return safeCurrent + (safeTarget - safeCurrent) * alpha;
}

/**
 * Чистая машина состояний камеры: переезды к танку, ручная панорама, слежение за
 * снарядом, задержка на взрыве и зум-обзор. Не знает про Phaser и экранные пиксели.
 */
export class CameraLogic {
  private readonly worldWidth: number;
  /** Ширина базового окна в мировых px (из viewport-метрик; по умолчанию CAMERA_VIEW.width). */
  private viewWidth: number;

  private mode: CameraMode = 'follow';
  private focusX: number;
  private followTargetX: number;
  private moveFromX: number;
  private moveToX: number;
  private moveElapsedMs = 0;
  private moveDurationMs = 0;
  private moveActive = false;
  private projectileX: number | null = null;
  private holdX: number;
  private holdRemainingMs = 0;
  private pendingHoldX: number | null = null;
  private pendingHoldMs = 0;
  private overviewPhase: OverviewPhase = 'idle';
  private overviewProgress = 0;
  private overviewHoldElapsedMs = 0;

  constructor(initialFocusX: number = WORLD_WIDTH / 2, options: CameraLogicOptions = {}) {
    this.worldWidth = safePositive(options.worldWidth, WORLD_WIDTH);
    this.viewWidth = Math.min(
      this.worldWidth,
      safePositive(options.viewWidth, CAMERA_VIEW.width),
    );
    this.focusX = this.clampBaseFocus(initialFocusX);
    this.followTargetX = this.focusX;
    this.holdX = this.focusX;
    this.moveFromX = this.focusX;
    this.moveToX = this.focusX;
  }

  /**
   * Обновляет ширину базового окна под текущий viewport (resize/поворот):
   * пересчитывает допустимый клэмп фокуса, не сбрасывая режим/обзор.
   */
  setViewWidth(viewWidth: number): void {
    const next = Math.min(this.worldWidth, safePositive(viewWidth, CAMERA_VIEW.width));
    if (Math.abs(next - this.viewWidth) < 1e-6) return;
    this.viewWidth = next;
    this.focusX = this.clampBaseFocus(this.focusX);
    this.followTargetX = this.clampBaseFocus(this.followTargetX);
    this.holdX = this.clampBaseFocus(this.holdX);
    this.moveFromX = this.clampBaseFocus(this.moveFromX);
    this.moveToX = this.clampBaseFocus(this.moveToX);
    if (this.pendingHoldX !== null) {
      this.pendingHoldX = this.clampBaseFocus(this.pendingHoldX);
    }
  }

  /** Полный сброс (рестарт сцены, выход в меню): камера сразу в focusX, без твинов. */
  reset(focusX: number = this.worldWidth / 2): void {
    this.focusX = this.clampBaseFocus(focusX);
    this.followTargetX = this.focusX;
    this.holdX = this.focusX;
    this.mode = 'follow';
    this.moveFromX = this.focusX;
    this.moveToX = this.focusX;
    this.moveElapsedMs = 0;
    this.moveDurationMs = 0;
    this.moveActive = false;
    this.projectileX = null;
    this.holdRemainingMs = 0;
    this.pendingHoldX = null;
    this.pendingHoldMs = 0;
    this.overviewPhase = 'idle';
    this.overviewProgress = 0;
    this.overviewHoldElapsedMs = 0;
  }

  /**
   * Начало хода: плавный переезд к активному танку за focusMoveMs.
   * Повторный вызов с той же целью не перезапускает анимацию (без рывка).
   */
  onTurnStart(tankX: number): void {
    const target = this.clampBaseFocus(tankX);
    this.followTargetX = target;
    this.mode = 'follow';
    this.projectileX = null;
    this.clearHold();
    if (this.moveActive && Math.abs(this.moveToX - target) <= 0.5) {
      // Уже едем к этому танку — продолжаем с текущей точки.
    } else if (Math.abs(this.focusX - target) <= 0.5) {
      this.focusX = target;
      this.moveActive = false;
      this.moveFromX = target;
      this.moveToX = target;
      this.moveElapsedMs = 0;
      this.moveDurationMs = 0;
    } else {
      this.beginMove(target, CAMERA_CONTROL.focusMoveMs);
    }
    this.cancelOverview();
  }

  /** Начало прицеливания: мягкий возврат к активному танку после панорамы/задержки. */
  onAimStart(): void {
    if (this.mode !== 'pan' && this.mode !== 'hold') return;
    this.clearHold();
    this.mode = 'follow';
    const target = this.clampBaseFocus(this.followTargetX);
    if (Math.abs(this.focusX - target) > 0.5) {
      this.beginMove(target, CAMERA_CONTROL.aimReturnMs);
    } else {
      this.focusX = target;
      this.moveActive = false;
    }
  }

  /** Ручная панорама (deltaX — мир. px): доступна из follow/pan, клэмпится миром. */
  panBy(deltaX: number): void {
    if (this.mode !== 'follow' && this.mode !== 'pan') return;
    const delta = Number.isFinite(deltaX) ? deltaX : 0;
    if (delta === 0) return;
    this.mode = 'pan';
    this.moveActive = false;
    this.moveElapsedMs = 0;
    this.moveDurationMs = 0;
    this.focusX = this.clampBaseFocus(this.focusX + delta);
  }

  /**
   * Взрыв в точке x: при отсутствии активных снарядов камера задерживается здесь на
   * impactHoldMs. Второй взрыв во время удержания (цепочка) продлевает задержку,
   * не перебрасывая камеру на новую точку; попадания залпа обновляют точку до последнего.
   */
  onExplosion(x: number): void {
    if (!Number.isFinite(x)) return;
    const duration = CAMERA_CONTROL.impactHoldMs;
    if (this.mode === 'hold') {
      this.holdRemainingMs = duration;
      return;
    }
    this.pendingHoldX = x;
    this.pendingHoldMs = duration;
  }

  /** Зум-обзор: плавно показать всю карту, подержать overviewHoldMs и вернуться. */
  triggerOverview(): void {
    if (this.overviewPhase === 'idle') {
      this.overviewPhase = 'zoomingOut';
      this.overviewHoldElapsedMs = 0;
    } else if (this.overviewPhase === 'holding') {
      // Повторное нажатие/колесо во время удержания продлевает удержание.
      this.overviewHoldElapsedMs = 0;
    } else if (this.overviewPhase === 'zoomingIn') {
      // Передумали возвращаться — плавно разворачиваемся обратно без скачка зума.
      this.overviewPhase = 'zoomingOut';
      this.overviewHoldElapsedMs = 0;
    }
  }

  /** Мягко отменяет обзор (начало хода/сброс): возврат зума из текущего прогресса. */
  cancelOverview(): void {
    if (this.overviewPhase === 'idle') return;
    if (this.overviewProgress > 0) {
      this.overviewPhase = 'zoomingIn';
    } else {
      this.overviewPhase = 'idle';
      this.overviewProgress = 0;
    }
    this.overviewHoldElapsedMs = 0;
  }

  getOverviewZoomFactor(): number {
    return overviewZoomFactor(this.overviewProgress, this.viewWidth, this.worldWidth);
  }

  getAppliedFocusX(): number {
    const currentViewWidth = visibleWorldWidth(
      this.getOverviewZoomFactor(),
      this.viewWidth,
      this.worldWidth,
    );
    return clampCameraFocus(this.focusX, currentViewWidth, this.worldWidth);
  }

  isOverviewActive(): boolean {
    return this.overviewPhase !== 'idle' || this.overviewProgress > 0;
  }

  /** Продвигает состояние на dtMs (реальное время, мс) и текущие цели сцены. */
  step(dtMs: number, input: CameraStepInput): void {
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
    this.stepOverview(dt);

    const tankX = input && Number.isFinite(input.tankX) ? input.tankX : Number.NaN;
    if (Number.isFinite(tankX)) {
      this.followTargetX = this.clampBaseFocus(tankX);
    }
    const projectileInput =
      input && typeof input.projectileX === 'number' && Number.isFinite(input.projectileX)
        ? input.projectileX
        : null;

    // --- Полёт снаряда: мягкое слежение с мёртвой зоной (без рывков на отскоках) ---
    if (projectileInput !== null) {
      if (this.mode !== 'projectile') {
        this.mode = 'projectile';
        this.moveActive = false;
        this.clearHold();
      }
      this.projectileX = projectileInput;
      const dx = projectileInput - this.focusX;
      if (Math.abs(dx) > CAMERA_CONTROL.projectileDeadZonePx) {
        this.focusX = followLerp(
          this.focusX,
          projectileInput,
          dt,
          CAMERA_CONTROL.projectileFollowLerpPerSec,
        );
      }
      this.focusX = this.clampBaseFocus(this.focusX);
      return;
    }

    // --- Активных снарядов нет: завершаем слежение ---
    if (this.mode === 'projectile') {
      this.projectileX = null;
      if (this.pendingHoldX !== null) {
        this.beginHold();
      } else {
        this.startFollowReturn();
      }
    } else if (this.mode !== 'hold' && this.pendingHoldX !== null) {
      this.beginHold();
    }

    // --- Задержка в точке взрыва ---
    if (this.mode === 'hold') {
      this.holdRemainingMs = Math.max(0, this.holdRemainingMs - dt);
      this.focusX = followLerp(
        this.focusX,
        this.holdX,
        dt,
        CAMERA_CONTROL.holdFocusLerpPerSec,
      );
      this.focusX = this.clampBaseFocus(this.focusX);
      if (this.holdRemainingMs <= 0) {
        this.holdRemainingMs = 0;
        this.startFollowReturn();
      }
      return;
    }

    // --- Ручная панорама: камера стоит там, куда её сдвинул игрок ---
    if (this.mode === 'pan') {
      this.focusX = this.clampBaseFocus(this.focusX);
      return;
    }

    // --- Следование за активным танком ---
    if (this.moveActive) {
      this.moveElapsedMs += dt;
      const t = clamp(this.moveElapsedMs / Math.max(1, this.moveDurationMs), 0, 1);
      const eased = easeInOutCubic(t);
      this.focusX = this.moveFromX + (this.moveToX - this.moveFromX) * eased;
      if (t >= 1) {
        this.focusX = this.moveToX;
        this.moveActive = false;
      } else if (Number.isFinite(tankX)) {
        // Цель может двигаться (например, отступление): плавно обновляем конечную точку.
        this.moveToX = this.clampBaseFocus(tankX);
      }
    } else {
      const target = this.clampBaseFocus(this.followTargetX);
      if (Math.abs(target - this.focusX) > 0.5) {
        this.focusX = followLerp(
          this.focusX,
          target,
          dt,
          CAMERA_CONTROL.tankFollowLerpPerSec,
        );
      } else {
        this.focusX = target;
      }
    }
    this.focusX = this.clampBaseFocus(this.focusX);
  }

  /** Снимок состояния для отладки и юнит-тестов. */
  snapshot(): CameraLogicSnapshot {
    return {
      mode: this.mode,
      focusX: this.focusX,
      appliedFocusX: this.getAppliedFocusX(),
      followTargetX: this.followTargetX,
      moveActive: this.moveActive,
      projectileX: this.projectileX,
      holdX: this.holdX,
      holdRemainingMs: this.holdRemainingMs,
      overviewPhase: this.overviewPhase,
      overviewProgress: this.overviewProgress,
      overviewZoomFactor: this.getOverviewZoomFactor(),
      overviewActive: this.isOverviewActive(),
      viewWidth: visibleWorldWidth(
        this.getOverviewZoomFactor(),
        this.viewWidth,
        this.worldWidth,
      ),
    };
  }

  private clampBaseFocus(focusX: number): number {
    return clampCameraFocus(focusX, this.viewWidth, this.worldWidth);
  }

  private beginMove(targetX: number, durationMs: number): void {
    this.moveFromX = this.focusX;
    this.moveToX = targetX;
    this.moveElapsedMs = 0;
    this.moveDurationMs = Math.max(1, durationMs);
    this.moveActive = true;
  }

  private startFollowReturn(): void {
    this.mode = 'follow';
    const target = this.clampBaseFocus(this.followTargetX);
    if (Math.abs(this.focusX - target) > 0.5) {
      this.beginMove(target, CAMERA_CONTROL.focusMoveMs);
    } else {
      this.focusX = target;
      this.moveActive = false;
    }
  }

  private beginHold(): void {
    const x = this.pendingHoldX ?? this.focusX;
    const duration =
      this.pendingHoldMs > 0 ? this.pendingHoldMs : CAMERA_CONTROL.impactHoldMs;
    this.pendingHoldX = null;
    this.pendingHoldMs = 0;
    this.mode = 'hold';
    this.moveActive = false;
    this.projectileX = null;
    this.holdX = this.clampBaseFocus(x);
    this.holdRemainingMs = duration;
  }

  private clearHold(): void {
    this.holdRemainingMs = 0;
    this.pendingHoldX = null;
    this.pendingHoldMs = 0;
  }

  private stepOverview(dt: number): void {
    const zoomMs = Math.max(1, CAMERA_CONTROL.overviewZoomMs);
    if (this.overviewPhase === 'zoomingOut') {
      this.overviewProgress = Math.min(1, this.overviewProgress + dt / zoomMs);
      if (this.overviewProgress >= 1) {
        this.overviewProgress = 1;
        this.overviewPhase = 'holding';
        this.overviewHoldElapsedMs = 0;
      }
    } else if (this.overviewPhase === 'holding') {
      this.overviewHoldElapsedMs += dt;
      if (this.overviewHoldElapsedMs >= CAMERA_CONTROL.overviewHoldMs) {
        this.overviewPhase = 'zoomingIn';
        this.overviewHoldElapsedMs = 0;
      }
    } else if (this.overviewPhase === 'zoomingIn') {
      this.overviewProgress = Math.max(0, this.overviewProgress - dt / zoomMs);
      if (this.overviewProgress <= 0) {
        this.overviewProgress = 0;
        this.overviewPhase = 'idle';
      }
    }
  }
}
