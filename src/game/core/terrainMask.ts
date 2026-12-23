// 2D-маска рельефа TopTanks: грунт, неразрушаемый камень и зона кислоты.
// Чистая логика без Phaser/DOM — проверяется через `node --test` (см. terrainMask.test.mjs).

import { GAME, TERRAIN, WORLD_WIDTH } from '../constants.ts';

/**
 * Типы ячеек 2D-маски.
 * Обычный объект вместо TS enum, чтобы Node 24 запускал модуль без сборки (type stripping).
 */
export const TERRAIN_CELL = {
  EMPTY: 0,
  GROUND: 1,
  ROCK: 2,
} as const;

export type TerrainCell = (typeof TERRAIN_CELL)[keyof typeof TERRAIN_CELL];

/** Прямоугольник изменённых ячеек маски; границы включительно. */
export interface DirtyCells {
  minCol: number;
  minRow: number;
  maxCol: number;
  maxRow: number;
}

/**
 * 2D-сетка рельефа с ячейкой TERRAIN.cellSize px.
 *
 * Правила:
 * - всё выше поверхности — EMPTY;
 * - от поверхности до rockTopY — разрушаемый GROUND;
 * - от rockTopY до acidTopY — неразрушаемый ROCK;
 * - от acidTopY до низа — зона кислоты (ячейки EMPTY, отдельный запрос isAcidAt).
 */
export class TerrainMask {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly columns: number;
  readonly rows: number;
  readonly rockTopY: number;
  private _acidTopY: number;

  private readonly cells: Uint8Array;

  constructor() {
    this.cellSize = TERRAIN.cellSize;
    this.width = WORLD_WIDTH;
    this.height = GAME.height;
    this.columns = Math.ceil(this.width / this.cellSize);
    this.rows = Math.ceil(this.height / this.cellSize);
    this.rockTopY = TERRAIN.rockTopY;
    this._acidTopY = TERRAIN.acidTopY;
    this.cells = new Uint8Array(this.columns * this.rows);
    this.fillInitialMap();
  }

  /** Текущая верхняя кромка кислоты по Y (может подниматься в PvP). */
  get acidTopY(): number {
    return this._acidTopY;
  }

  /** Задаёт верхнюю кромку кислоты (px); некорректные значения игнорируются. */
  setAcidTopY(y: number): void {
    if (!Number.isFinite(y)) return;
    this._acidTopY = clamp(y, 0, this.height);
  }

  /** Поднимает кислоту на deltaPx вверх (кромка уходит к меньшему Y). */
  raiseAcidTop(deltaPx: number): void {
    if (!Number.isFinite(deltaPx) || deltaPx <= 0) return;
    this.setAcidTopY(this._acidTopY - deltaPx);
  }

  /**
   * Тип ячейки в пиксельных координатах.
   * За пределами карты (x < 0, y < 0, x >= width, y >= height) возвращает EMPTY.
   */
  cellAt(x: number, y: number): TerrainCell {
    const col = Math.floor(x / this.cellSize);
    const row = Math.floor(y / this.cellSize);
    return this.getCell(col, row);
  }

  /** Тип ячейки по индексам колонки и строки; вне сетки — EMPTY. */
  getCell(col: number, row: number): TerrainCell {
    if (
      !Number.isInteger(col) ||
      !Number.isInteger(row) ||
      col < 0 ||
      row < 0 ||
      col >= this.columns ||
      row >= this.rows
    ) {
      return TERRAIN_CELL.EMPTY;
    }
    return this.cells[row * this.columns + col] as TerrainCell;
  }

  /** Записывает ячейку по индексам колонки и строки; индексы вне сетки игнорируются. */
  setCell(col: number, row: number, cell: TerrainCell): void {
    if (
      !Number.isInteger(col) ||
      !Number.isInteger(row) ||
      col < 0 ||
      row < 0 ||
      col >= this.columns ||
      row >= this.rows
    ) {
      return;
    }
    this.cells[row * this.columns + col] = cell;
  }

  /**
   * Полностью заменяет ячейки маски (порядок row-major, длина columns * rows).
   * Используется генератором сложного ландшафта; копирует данные, а не хранит ссылку.
   */
  setCells(cells: Uint8Array): void {
    if (cells.length !== this.cells.length) {
      throw new RangeError(
        `Ожидалось ${this.cells.length} ячеек маски, получено ${cells.length}.`,
      );
    }
    this.cells.set(cells);
  }

  /** Твёрдая ли точка (грунт или камень). Кислота не твёрдая. */
  isSolid(x: number, y: number): boolean {
    if (this.isAcidAt(x, y)) return false;
    const cell = this.cellAt(x, y);
    return cell === TERRAIN_CELL.GROUND || cell === TERRAIN_CELL.ROCK;
  }

  /** Попадает ли точка в горизонтальную зону кислоты (y >= acidTopY). */
  isAcidAt(_x: number, y: number): boolean {
    return y >= this.acidTopY;
  }

  /**
   * Верхняя кромка первой твёрдой ячейки сверху в колонке (в пикселях).
   * X за пределами карты прижимается к крайнему столбцу; если твёрдых ячеек нет —
   * возвращается нижняя граница карты (height).
   */
  surfaceYAt(x: number): number {
    const col = clamp(Math.floor(x / this.cellSize), 0, this.columns - 1);
    for (let row = 0; row < this.rows; row += 1) {
      if (this.getCell(col, row) !== TERRAIN_CELL.EMPTY) {
        return row * this.cellSize;
      }
    }
    return this.rows * this.cellSize;
  }

  /**
   * Вырезает круг радиуса radius из GROUND (ячейка становится EMPTY).
   * ROCK не разрушается, ячейки вне круга не трогаются, границы прижимаются к сетке.
   * Возвращает плотный dirty-прямоугольник изменённых ячеек или null, если изменений нет.
   */
  destroyAt(centerX: number, centerY: number, radius: number): DirtyCells | null {
    if (!(radius > 0)) return null;

    const startCol = Math.max(
      0,
      Math.floor((centerX - radius) / this.cellSize),
    );
    const endCol = Math.min(
      this.columns - 1,
      Math.floor((centerX + radius) / this.cellSize),
    );
    const startRow = Math.max(
      0,
      Math.floor((centerY - radius) / this.cellSize),
    );
    const endRow = Math.min(
      this.rows - 1,
      Math.floor((centerY + radius) / this.cellSize),
    );
    if (startCol > endCol || startRow > endRow) return null;

    const radiusSq = radius * radius;
    let dirty: DirtyCells | null = null;

    for (let row = startRow; row <= endRow; row += 1) {
      const cellCenterY = row * this.cellSize + this.cellSize / 2;
      const dy = cellCenterY - centerY;
      for (let col = startCol; col <= endCol; col += 1) {
        if (this.getCell(col, row) !== TERRAIN_CELL.GROUND) continue;

        const cellCenterX = col * this.cellSize + this.cellSize / 2;
        const dx = cellCenterX - centerX;
        if (dx * dx + dy * dy > radiusSq) continue;

        this.cells[row * this.columns + col] = TERRAIN_CELL.EMPTY;
        dirty = expandDirty(dirty, col, row);
      }
    }

    return dirty;
  }

  /** Заполняет маску стартовым ландшафтом по формуле поверхности. */
  private fillInitialMap(): void {
    for (let col = 0; col < this.columns; col += 1) {
      const cellCenterX = col * this.cellSize + this.cellSize / 2;
      const surfaceY = initialSurfaceY(cellCenterX);
      for (let row = 0; row < this.rows; row += 1) {
        const cellCenterY = row * this.cellSize + this.cellSize / 2;
        let cell: TerrainCell = TERRAIN_CELL.EMPTY;

        if (cellCenterY >= this.acidTopY) {
          cell = TERRAIN_CELL.EMPTY;
        } else if (cellCenterY >= this.rockTopY) {
          cell = TERRAIN_CELL.ROCK;
        } else if (cellCenterY >= surfaceY) {
          cell = TERRAIN_CELL.GROUND;
        }

        this.cells[row * this.columns + col] = cell;
      }
    }
  }
}

/** Стартовая высота поверхности в точке x (та же формула холмов, что была в ДЗ1). */
function initialSurfaceY(x: number): number {
  const leftHill =
    TERRAIN.leftHillHeight *
    Math.exp(-(((x - TERRAIN.leftHillX) / TERRAIN.leftHillWidth) ** 2));
  const rightHill =
    TERRAIN.rightHillHeight *
    Math.exp(-(((x - TERRAIN.rightHillX) / TERRAIN.rightHillWidth) ** 2));
  const middleBump =
    TERRAIN.middleBumpHeight *
    Math.exp(-(((x - TERRAIN.middleBumpX) / TERRAIN.middleBumpWidth) ** 2));
  const wave = TERRAIN.waveAmplitude * Math.sin(x / TERRAIN.waveLength);
  const raw = TERRAIN.baseline - leftHill - rightHill - middleBump + wave;
  return clamp(raw, TERRAIN.minHeight, TERRAIN.maxHeight);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Расширяет dirty-прямоугольник координатами изменённой ячейки. */
function expandDirty(
  dirty: DirtyCells | null,
  col: number,
  row: number,
): DirtyCells {
  if (!dirty) {
    return { minCol: col, minRow: row, maxCol: col, maxRow: row };
  }
  if (col < dirty.minCol) dirty.minCol = col;
  if (col > dirty.maxCol) dirty.maxCol = col;
  if (row < dirty.minRow) dirty.minRow = row;
  if (row > dirty.maxRow) dirty.maxRow = row;
  return dirty;
}
