// Тонкая Phaser-обёртка над чистой CameraLogic (ТЗ §1, Спринт 2):
// двигает главную камеру по миру (горизонтальный clamp [0, WORLD_WIDTH]), управляет
// зумом обзора и складывает его с импульсом зума взрывов; твины не создаёт.

import type Phaser from 'phaser';
import { GAME, WORLD_WIDTH } from '../constants';
import { CameraLogic } from './cameraLogic';
import type { CameraLogicSnapshot, CameraMode, OverviewPhase } from './cameraLogic';
import type { ViewportMetrics } from './viewportLayout';

export class CameraController {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly logic: CameraLogic;
  /** Базовый зум из viewport-метрик (учитывает высоту экрана/кадрирование). */
  private baseZoom = 1;
  /** Вертикальный центр окна в мировых координатах (по раскладке viewport). */
  private centerY = GAME.height / 2;
  private zoomImpulseFactor = 1;
  private paused = false;
  private destroyed = false;

  constructor(
    camera: Phaser.Cameras.Scene2D.Camera,
    initialFocusX: number = WORLD_WIDTH / 2,
  ) {
    this.camera = camera;
    this.logic = new CameraLogic(initialFocusX);
  }

  /** Сброс состояния (рестарт/новый бой): камера мгновенно в фокусе, без «залипших» твинов. */
  reset(initialFocusX: number = WORLD_WIDTH / 2): void {
    if (this.destroyed) return;
    this.logic.reset(initialFocusX);
    this.paused = false;
    this.zoomImpulseFactor = 1;
    this.apply();
  }

  /** Пауза (меню/пауза/результат): контроллер не двигает камеру, состояние сохраняется. */
  pause(): void {
    this.paused = true;
  }

  resume(): void {
    if (this.destroyed) return;
    this.paused = false;
  }

  isPaused(): boolean {
    return this.paused;
  }

  /** Новые метрики viewport (resize/поворот): сохраняет фокус/режим, пересчитывает zoom/центр. */
  setViewport(metrics: ViewportMetrics): void {
    if (this.destroyed) return;
    // Базовая ширина окна мира могла измениться (умное кадрирование по высоте):
    // передаём её в CameraLogic, чтобы клэмпы/обзор считались от фактического окна.
    this.logic.setViewWidth(metrics.visibleWorldWidth);
    this.baseZoom =
      Number.isFinite(metrics.zoom) && metrics.zoom > 0 ? metrics.zoom : 1;
    const top = Number.isFinite(metrics.worldTop) ? metrics.worldTop : 0;
    const bottom = Number.isFinite(metrics.worldBottom)
      ? metrics.worldBottom
      : GAME.height;
    this.centerY = (top + bottom) / 2;
    this.apply();
  }

  /** Множитель импульса зума взрывов (1, если импульс не активен). */
  setZoomImpulseFactor(factor: number): void {
    if (this.destroyed) return;
    const safe = Number.isFinite(factor) && factor > 0 ? factor : 1;
    if (Math.abs(safe - this.zoomImpulseFactor) < 1e-6) return;
    this.zoomImpulseFactor = safe;
    this.apply();
  }

  onTurnStart(tankX: number): void {
    if (this.destroyed) return;
    this.logic.onTurnStart(tankX);
    this.apply();
  }

  onAimStart(): void {
    if (this.destroyed) return;
    this.logic.onAimStart();
    this.apply();
  }

  panBy(deltaWorldX: number): void {
    if (this.destroyed) return;
    this.logic.panBy(deltaWorldX);
    this.apply();
  }

  onExplosion(x: number): void {
    if (this.destroyed) return;
    this.logic.onExplosion(x);
  }

  triggerOverview(): void {
    if (this.destroyed) return;
    this.logic.triggerOverview();
  }

  /** Кадр активного боя: продвигает логику на реальное dtMs и применяет её к камере. */
  update(dtMs: number, input: { tankX: number; projectileX: number | null }): void {
    if (this.destroyed || this.paused) return;
    this.logic.step(dtMs, input);
    this.apply();
  }

  isOverviewActive(): boolean {
    return this.logic.isOverviewActive();
  }

  getSnapshot(): CameraLogicSnapshot {
    return this.logic.snapshot();
  }

  getMode(): CameraMode {
    return this.logic.snapshot().mode;
  }

  getOverviewPhase(): OverviewPhase {
    return this.logic.snapshot().overviewPhase;
  }

  /** Уничтожение (shutdown сцены): дальше контроллер никогда не трогает камеру. */
  destroy(): void {
    this.destroyed = true;
    this.paused = true;
  }

  /**
   * Применяет состояние к Phaser-камере: zoom = base × обзор × импульс взрыва;
   * центр X — с клэмпом по границам мира при текущей видимой ширине.
   */
  private apply(): void {
    if (this.destroyed) return;
    const zoomFactor = this.logic.getOverviewZoomFactor() * this.zoomImpulseFactor;
    const zoom = Math.max(0.0001, this.baseZoom * zoomFactor);
    const centerX = this.logic.getAppliedFocusX();
    this.camera.setZoom(zoom);
    this.camera.centerOn(centerX, this.centerY);
  }
}
