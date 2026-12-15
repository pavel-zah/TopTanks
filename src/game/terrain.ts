import Phaser from 'phaser';
import { COLORS, GAME, TERRAIN } from './constants';

/**
 * Разрушаемый рельеф TopTanks.
 *
 * Храним высоту грунта для каждой колонки сетки. Взрыв увеличивает высоту
 * (опускает поверхность вниз) в пределах радиуса — получается воронка.
 */
export class Terrain {
  private readonly heights: number[] = [];
  private readonly columns: number;

  constructor() {
    this.columns = Math.ceil(GAME.width / TERRAIN.cellWidth) + 1;
    for (let i = 0; i < this.columns; i += 1) {
      this.heights.push(Terrain.initialHeight(i * TERRAIN.cellWidth));
    }
  }

  heightAt(x: number): number {
    const index = Phaser.Math.Clamp(
      Math.round(x / TERRAIN.cellWidth),
      0,
      this.columns - 1,
    );
    return this.heights[index];
  }

  destroyAt(centerX: number, radius: number): void {
    const from = Math.max(0, Math.floor((centerX - radius) / TERRAIN.cellWidth));
    const to = Math.min(
      this.columns - 1,
      Math.ceil((centerX + radius) / TERRAIN.cellWidth),
    );

    for (let i = from; i <= to; i += 1) {
      const x = i * TERRAIN.cellWidth;
      const normalized = 1 - Math.abs(x - centerX) / radius;
      if (normalized <= 0) continue;

      const depth = TERRAIN.craterDepth * Math.sqrt(normalized);
      this.heights[i] = Math.min(TERRAIN.maxHeight, this.heights[i] + depth);
    }
  }

  draw(graphics: Phaser.GameObjects.Graphics): void {
    graphics.clear();

    graphics.fillStyle(COLORS.terrain, 1);
    graphics.beginPath();
    graphics.moveTo(0, GAME.height);
    for (let i = 0; i < this.columns; i += 1) {
      graphics.lineTo(i * TERRAIN.cellWidth, this.heights[i]);
    }
    graphics.lineTo(GAME.width, GAME.height);
    graphics.closePath();
    graphics.fillPath();

    graphics.fillStyle(COLORS.terrainDark, 1);
    for (let i = 0; i < this.columns; i += 1) {
      const x = i * TERRAIN.cellWidth;
      const y = this.heights[i];
      if (i % 4 === 0) {
        graphics.fillRect(x, y + 34, TERRAIN.cellWidth, 10);
      }
      if (i % 7 === 0) {
        graphics.fillRect(x + 2, y + 82, TERRAIN.cellWidth, 8);
      }
    }

    graphics.lineStyle(4, COLORS.terrainEdge, 1);
    graphics.beginPath();
    graphics.moveTo(0, this.heights[0]);
    for (let i = 1; i < this.columns; i += 1) {
      graphics.lineTo(i * TERRAIN.cellWidth, this.heights[i]);
    }
    graphics.strokePath();
  }

  private static initialHeight(x: number): number {
    const leftHill = 86 * Math.exp(-(((x - 150) / 135) ** 2));
    const rightHill = 84 * Math.exp(-(((x - 810) / 145) ** 2));
    const middleBump = 34 * Math.exp(-(((x - 480) / 95) ** 2));
    const wave = 7 * Math.sin(x / 70);
    const raw = TERRAIN.baseline - leftHill - rightHill - middleBump + wave;
    return Phaser.Math.Clamp(raw, TERRAIN.minHeight, TERRAIN.maxHeight);
  }
}
