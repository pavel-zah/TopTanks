// Отрисовка 2D-рельефа TopTanks в CanvasTexture.
// Phaser используется только здесь: маска рельефа остаётся чистой логикой в core/terrainMask.ts.

import Phaser from 'phaser';
import { COLORS, TERRAIN_RENDER } from '../constants';
import { TERRAIN_CELL } from '../core/terrainMask';
import type { DirtyCells, TerrainCell, TerrainMask } from '../core/terrainMask';

/** Переводит цвет 0xRRGGBB в CSS-строку для 2D-контекста canvas. */
function toCssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

/**
 * Рисует рельеф один раз в CanvasTexture размером с карту (960×640).
 * После взрыва перерисовывает только dirty-прямоугольник ячеек, а не всю карту.
 */
export class TerrainRenderer {
  private readonly scene: Phaser.Scene;
  private readonly mask: TerrainMask;
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly context: CanvasRenderingContext2D;
  private readonly image: Phaser.GameObjects.Image;

  private readonly groundBase = toCssColor(COLORS.terrain);
  private readonly groundLight = toCssColor(COLORS.terrainLight);
  private readonly groundDark = toCssColor(COLORS.terrainDark);
  private readonly groundEdge = toCssColor(COLORS.terrainEdge);
  private readonly rockBase = toCssColor(COLORS.rock);
  private readonly rockLight = toCssColor(COLORS.rockLight);
  private readonly rockDark = toCssColor(COLORS.rockDark);
  private readonly acidBase = toCssColor(COLORS.acid);
  private readonly acidDeep = toCssColor(COLORS.acidDark);
  private readonly acidLine = toCssColor(COLORS.acidLine);

  constructor(scene: Phaser.Scene, mask: TerrainMask) {
    this.scene = scene;
    this.mask = mask;

    const key = TERRAIN_RENDER.textureKey;
    if (scene.textures.exists(key)) {
      scene.textures.remove(key);
    }
    const texture = scene.textures.createCanvas(key, mask.width, mask.height);
    if (!texture) {
      throw new Error(`Не удалось создать текстуру рельефа "${key}".`);
    }
    this.texture = texture;
    this.context = texture.getContext();

    this.image = scene.add
      .image(0, 0, key)
      .setOrigin(0, 0)
      .setDepth(TERRAIN_RENDER.depth);

    this.drawRegion(0, 0, mask.columns - 1, mask.rows - 1);
    this.texture.refresh();
  }

  /** Перерисовывает только область изменённых ячеек (плюс 1 ячейка на кромку). */
  redraw(dirty: DirtyCells | null): void {
    if (!dirty) return;

    // Соседние ячейки нужны, чтобы правильно обновить кромку поверхности.
    const minCol = Math.max(0, dirty.minCol - 1);
    const minRow = Math.max(0, dirty.minRow - 1);
    const maxCol = Math.min(this.mask.columns - 1, dirty.maxCol + 1);
    const maxRow = Math.min(this.mask.rows - 1, dirty.maxRow + 1);

    this.drawRegion(minCol, minRow, maxCol, maxRow);
    this.texture.refresh();
  }

  /** Освобождает текстуру при рестарте/остановке сцены. */
  destroy(): void {
    this.image.destroy();
    if (this.scene.textures.exists(TERRAIN_RENDER.textureKey)) {
      this.scene.textures.remove(TERRAIN_RENDER.textureKey);
    }
  }

  private drawRegion(
    minCol: number,
    minRow: number,
    maxCol: number,
    maxRow: number,
  ): void {
    const { cellSize } = this.mask;
    const px = minCol * cellSize;
    const py = minRow * cellSize;
    const width = (maxCol - minCol + 1) * cellSize;
    const height = (maxRow - minRow + 1) * cellSize;

    this.context.clearRect(px, py, width, height);

    for (let row = minRow; row <= maxRow; row += 1) {
      for (let col = minCol; col <= maxCol; col += 1) {
        const cell = this.mask.getCell(col, row);
        if (cell !== TERRAIN_CELL.EMPTY) {
          this.drawCell(col, row, cell);
        }
      }
    }

    this.drawAcid(px, py, width, height);
  }

  private drawCell(col: number, row: number, cell: TerrainCell): void {
    const { cellSize } = this.mask;
    const x = col * cellSize;
    const y = row * cellSize;

    if (cell === TERRAIN_CELL.GROUND) {
      this.context.fillStyle = this.groundColor(col, row);
      this.context.fillRect(x, y, cellSize, cellSize);
      if (this.mask.getCell(col, row - 1) === TERRAIN_CELL.EMPTY) {
        this.context.fillStyle = this.groundEdge;
        this.context.fillRect(x, y, cellSize, TERRAIN_RENDER.surfaceEdgeHeight);
      }
      return;
    }

    this.context.fillStyle = this.rockColor(col, row);
    this.context.fillRect(x, y, cellSize, cellSize);
    if (this.mask.getCell(col, row - 1) !== TERRAIN_CELL.ROCK) {
      this.context.fillStyle = this.rockLight;
      this.context.fillRect(x, y, cellSize, TERRAIN_RENDER.rockEdgeHeight);
    }
  }

  /** Детерминированные слои и вкрапления песка (без Math.random). */
  private groundColor(col: number, row: number): string {
    const grain = (col * 7 + row * 13) % 29;
    if (grain === 0) return this.groundLight;
    if (grain === 1) return this.groundDark;
    if (row % 11 === 6 && (col + row) % 4 !== 0) return this.groundDark;
    return this.groundBase;
  }

  /** Детерминированные прожилки сланца. */
  private rockColor(col: number, row: number): string {
    const grain = (col * 5 + row * 11) % 23;
    if (grain === 0) return this.rockLight;
    if (grain === 1) return this.rockDark;
    if (row % 4 === 0 && (col + row) % 3 === 0) return this.rockDark;
    return this.rockBase;
  }

  /** Кислота: полоса от acidTopY до низа карты с яркой ватерлинией. */
  private drawAcid(
    px: number,
    py: number,
    width: number,
    height: number,
  ): void {
    const { acidTopY } = this.mask;
    const rectBottom = Math.min(py + height, this.mask.height);
    if (rectBottom <= acidTopY) return;

    const acidTop = Math.max(py, acidTopY);
    this.context.fillStyle = this.acidBase;
    this.context.fillRect(px, acidTop, width, rectBottom - acidTop);

    const deepTop = acidTopY + TERRAIN_RENDER.acidDeepOffset;
    if (rectBottom > deepTop) {
      const y = Math.max(py, deepTop);
      this.context.fillStyle = this.acidDeep;
      this.context.fillRect(px, y, width, rectBottom - y);
    }

    if (py <= acidTopY && acidTopY < py + height) {
      this.context.fillStyle = this.acidLine;
      this.context.fillRect(
        px,
        acidTopY,
        width,
        TERRAIN_RENDER.waterlineHeight,
      );
    }
  }
}
