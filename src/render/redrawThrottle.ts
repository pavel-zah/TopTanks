// Накопитель времени для ограничения частоты перерисовки CanvasTexture (без Phaser/DOM).
// Позволяет обновлять канвас-слой ~30 раз в секунду вместо каждого кадра, не копя
// «долг» после подвисаний (без серии догоняющих перерисовок и загрузок текстуры).
// Проверяется через `node --test` (redrawThrottle.test.mjs).

export class RedrawThrottle {
  private readonly intervalMs: number;
  private pendingMs = 0;

  constructor(intervalMs: number) {
    this.intervalMs =
      Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : 1;
  }

  /**
   * Добавляет dtMs к накопителю. Когда накопилось не меньше интервала, возвращает
   * накопленный шаг (мс) для обработки и сбрасывает накопитель, иначе возвращает 0.
   */
  push(dtMs: number): number {
    if (!Number.isFinite(dtMs) || dtMs <= 0) return 0;
    this.pendingMs += dtMs;
    if (this.pendingMs < this.intervalMs) return 0;
    const stepMs = this.pendingMs;
    this.pendingMs = 0;
    return stepMs;
  }

  /** Сбрасывает накопитель (рестарт/остановка слоя). */
  reset(): void {
    this.pendingMs = 0;
  }
}
