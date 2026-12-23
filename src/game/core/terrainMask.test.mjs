// Unit-тесты 2D-маски рельефа TopTanks (встроенный node --test, без зависимостей).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME, TANK, TERRAIN, WORLD_WIDTH } from '../constants.ts';
import { TERRAIN_CELL, TerrainMask } from './terrainMask.ts';

/** Старая 1D-формула поверхности из ДЗ1 — для сверки стартовых высот. */
function oldSurfaceY(x) {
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
  return Math.min(Math.max(raw, TERRAIN.minHeight), TERRAIN.maxHeight);
}

function snapshot(mask) {
  const data = new Uint8Array(mask.columns * mask.rows);
  for (let row = 0; row < mask.rows; row += 1) {
    for (let col = 0; col < mask.columns; col += 1) {
      data[row * mask.columns + col] = mask.getCell(col, row);
    }
  }
  return data;
}

test('начальная карта: размеры, поверхность, камень и кислота', () => {
  const mask = new TerrainMask();

  assert.equal(mask.width, WORLD_WIDTH);
  assert.equal(mask.height, GAME.height);
  assert.equal(mask.cellSize, 4);
  assert.equal(mask.cellSize, TERRAIN.cellSize);
  assert.equal(mask.columns, Math.ceil(WORLD_WIDTH / TERRAIN.cellSize));
  assert.equal(mask.columns, 375, 'компактная карта 1500 px → 375 колонок');
  assert.equal(mask.rows, 160);
  assert.equal(mask.acidTopY, TERRAIN.acidTopY);
  // Холмы рельефа совпадают со стартовыми позициями танков, возвышенность — между ними.
  assert.equal(TERRAIN.leftHillX, TANK.playerX);
  assert.equal(TERRAIN.rightHillX, TANK.enemyX);
  assert.ok(
    TERRAIN.middleBumpX > TANK.playerX && TERRAIN.middleBumpX < TANK.enemyX,
    'центральная возвышенность между танками',
  );

  // Вверху пусто, ниже поверхности — грунт.
  assert.equal(mask.cellAt(150, 100), TERRAIN_CELL.EMPTY);
  assert.equal(mask.isSolid(150, 100), false);

  for (const tankX of [TANK.playerX, TANK.enemyX]) {
    const surface = mask.surfaceYAt(tankX);
    const oldSurface = oldSurfaceY(tankX);
    assert.ok(
      Math.abs(surface - oldSurface) <= TERRAIN.cellSize,
      `поверхность у танка x=${tankX}: ${surface} вместо ${oldSurface}`,
    );
    assert.equal(mask.cellAt(tankX, surface), TERRAIN_CELL.GROUND);
    assert.equal(mask.isSolid(tankX, surface + TERRAIN.cellSize / 2), true);
    assert.equal(mask.isSolid(tankX, surface - TERRAIN.cellSize / 2), false);
  }
  // Оба стартовых холма выше центральной седловины; рельеф есть по всей ширине мира.
  assert.ok(mask.surfaceYAt(TANK.playerX) < mask.surfaceYAt(TERRAIN.middleBumpX));
  assert.ok(mask.surfaceYAt(TANK.enemyX) < mask.surfaceYAt(TERRAIN.middleBumpX));
  for (const x of [0, 200, 450, TERRAIN.middleBumpX, 1000, 1300, WORLD_WIDTH - 1]) {
    const surface = mask.surfaceYAt(x);
    assert.ok(surface > 0 && surface < TERRAIN.rockTopY, `рельеф на x=${x}: ${surface}`);
    assert.equal(mask.cellAt(x, surface), TERRAIN_CELL.GROUND);
  }

  // Глубокий слой — неразрушаемый камень.
  assert.equal(mask.cellAt(WORLD_WIDTH / 2, TERRAIN.rockTopY - 2), TERRAIN_CELL.GROUND);
  assert.equal(mask.cellAt(WORLD_WIDTH / 2, TERRAIN.rockTopY + 2), TERRAIN_CELL.ROCK);
  assert.equal(mask.isSolid(WORLD_WIDTH / 2, TERRAIN.rockTopY + 2), true);
  assert.equal(mask.cellAt(WORLD_WIDTH / 2, TERRAIN.acidTopY - 1), TERRAIN_CELL.ROCK);

  // Кислота — горизонтальная зона y >= acidTopY; она не solid.
  assert.equal(mask.isAcidAt(0, TERRAIN.acidTopY - 1), false);
  assert.equal(mask.isAcidAt(0, TERRAIN.acidTopY), true);
  assert.equal(mask.isAcidAt(WORLD_WIDTH / 2, GAME.height - 1), true);
  assert.equal(mask.isSolid(WORLD_WIDTH / 2, TERRAIN.acidTopY - 1), true);
  assert.equal(mask.isSolid(WORLD_WIDTH / 2, TERRAIN.acidTopY), false);
  assert.equal(mask.cellAt(WORLD_WIDTH / 2, TERRAIN.acidTopY), TERRAIN_CELL.EMPTY);
});

test('destroyAt по грунту: круглый кратер, dirty-регион и симметрия', () => {
  const mask = new TerrainMask();
  const centerX = 298; // центр ячейки (col 74)
  const centerY = 530; // центр ячейки (row 132), квадрат вокруг круга целиком в грунте
  const radius = 40;
  const centerCol = 74;
  const centerRow = 132;

  assert.equal(mask.cellAt(centerX, centerY), TERRAIN_CELL.GROUND);

  const before = snapshot(mask);
  const dirty = mask.destroyAt(centerX, centerY, radius);
  assert.ok(dirty);
  assert.equal(mask.cellAt(centerX, centerY), TERRAIN_CELL.EMPTY);

  const changed = [];
  for (let row = 0; row < mask.rows; row += 1) {
    for (let col = 0; col < mask.columns; col += 1) {
      const after = mask.getCell(col, row);
      const prev = before[row * mask.columns + col];
      if (after === prev) continue;

      changed.push({ col, row });
      assert.equal(prev, TERRAIN_CELL.GROUND);
      assert.equal(after, TERRAIN_CELL.EMPTY);

      const dx = col * mask.cellSize + mask.cellSize / 2 - centerX;
      const dy = row * mask.cellSize + mask.cellSize / 2 - centerY;
      assert.ok(dx * dx + dy * dy <= radius * radius);
      assert.ok(col >= dirty.minCol && col <= dirty.maxCol);
      assert.ok(row >= dirty.minRow && row <= dirty.maxRow);
    }
  }
  assert.ok(changed.length > 0);

  // Dirty — плотный прямоугольник вокруг изменённых ячеек.
  assert.equal(dirty.minCol, Math.min(...changed.map((c) => c.col)));
  assert.equal(dirty.maxCol, Math.max(...changed.map((c) => c.col)));
  assert.equal(dirty.minRow, Math.min(...changed.map((c) => c.row)));
  assert.equal(dirty.maxRow, Math.max(...changed.map((c) => c.row)));

  // Граница радиуса: ячейка ровно на радиусе (dx=40) вырезана, сразу за ней — цела.
  assert.equal(mask.getCell(centerCol + 10, centerRow), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(centerCol - 10, centerRow), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(centerCol, centerRow + 10), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(centerCol, centerRow - 10), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(centerCol + 11, centerRow), TERRAIN_CELL.GROUND);
  assert.equal(mask.getCell(centerCol, centerRow + 11), TERRAIN_CELL.GROUND);
  assert.equal(
    mask.getCell(centerCol + 10, centerRow + 1),
    TERRAIN_CELL.GROUND,
  );

  // Симметрия кратера относительно центра.
  for (let dr = -10; dr <= 10; dr += 1) {
    for (let dc = -10; dc <= 10; dc += 1) {
      const cell = mask.getCell(centerCol + dc, centerRow + dr);
      assert.equal(mask.getCell(centerCol - dc, centerRow + dr), cell);
      assert.equal(mask.getCell(centerCol + dc, centerRow - dr), cell);
    }
  }

  // Глубина кратера уменьшается от центра к краям.
  let previousDepth = Number.POSITIVE_INFINITY;
  for (let dc = 0; dc <= 10; dc += 1) {
    let destroyedInColumn = 0;
    for (let dr = -10; dr <= 10; dr += 1) {
      if (
        mask.getCell(centerCol + dc, centerRow + dr) === TERRAIN_CELL.EMPTY
      ) {
        destroyedInColumn += 1;
      }
    }
    assert.ok(destroyedInColumn > 0);
    assert.ok(destroyedInColumn <= previousDepth);
    previousDepth = destroyedInColumn;
  }
  assert.ok(previousDepth < 21);

  // Повторный взрыв в том же месте ничего не меняет.
  assert.equal(mask.destroyAt(centerX, centerY, radius), null);
});

test('destroyAt по камню: ROCK не разрушается', () => {
  const mask = new TerrainMask();

  // Маленький взрыв целиком внутри каменного слоя ничего не меняет.
  const rockX = 480;
  const rockY = 606; // центр ячейки в каменном слое (596..616)
  assert.equal(mask.cellAt(rockX, rockY), TERRAIN_CELL.ROCK);
  assert.equal(mask.destroyAt(rockX, rockY, 8), null);
  assert.equal(mask.cellAt(rockX, rockY), TERRAIN_CELL.ROCK);

  // Взрыв у границы грунта и камня вырезает грунт, но камень остаётся.
  const before = snapshot(mask);
  const dirty = mask.destroyAt(480, 580, 40);
  assert.ok(dirty);
  assert.equal(mask.cellAt(480, 590), TERRAIN_CELL.EMPTY);
  assert.equal(mask.cellAt(480, 600), TERRAIN_CELL.ROCK);
  assert.equal(mask.cellAt(480, 614), TERRAIN_CELL.ROCK);

  let rockCells = 0;
  for (let row = 0; row < mask.rows; row += 1) {
    for (let col = 0; col < mask.columns; col += 1) {
      const prev = before[row * mask.columns + col];
      if (prev !== TERRAIN_CELL.ROCK) continue;
      rockCells += 1;
      assert.equal(mask.getCell(col, row), TERRAIN_CELL.ROCK);
    }
  }
  assert.ok(rockCells > 0);
  // Изменения затронули только грунт выше камня.
  assert.ok(dirty.maxRow * mask.cellSize < TERRAIN.rockTopY);

  // Большой взрыв с центром в камне не меняет ни одной каменной ячейки.
  const beforeBig = snapshot(mask);
  mask.destroyAt(480, 600, 40);
  for (let row = 0; row < mask.rows; row += 1) {
    for (let col = 0; col < mask.columns; col += 1) {
      if (beforeBig[row * mask.columns + col] === TERRAIN_CELL.ROCK) {
        assert.equal(mask.getCell(col, row), TERRAIN_CELL.ROCK);
      }
    }
  }
});

test('destroyAt в пустоте и вне границ не падает', () => {
  const mask = new TerrainMask();

  assert.equal(mask.destroyAt(480, 100, 30), null); // небо
  assert.equal(mask.destroyAt(-100, 100, 30), null);
  assert.equal(mask.destroyAt(WORLD_WIDTH / 2, 700, 50), null);
  assert.equal(mask.destroyAt(298, 522, 0), null);
  assert.equal(mask.destroyAt(298, 522, -10), null);

  // Частично за левым краем: координаты прижимаются, грунт у края вырезается.
  const dirty = mask.destroyAt(-5, 522, 20);
  assert.ok(dirty);
  assert.equal(dirty.minCol, 0);
  assert.ok(dirty.maxCol >= 0 && dirty.maxCol < mask.columns);
  assert.ok(dirty.minRow >= 0 && dirty.maxRow < mask.rows);
  assert.equal(mask.cellAt(2, 522), TERRAIN_CELL.EMPTY);
});

test('surfaceYAt опускается после кратера под танком', () => {
  const mask = new TerrainMask();
  const before = mask.surfaceYAt(TANK.playerX);
  const enemySurfaceBefore = mask.surfaceYAt(TANK.enemyX);

  const dirty = mask.destroyAt(TANK.playerX, 450, TERRAIN.craterRadius);
  assert.ok(dirty);

  const after = mask.surfaceYAt(TANK.playerX);
  assert.ok(after > before + TERRAIN.craterRadius / 2);
  assert.equal(mask.isSolid(TANK.playerX, before), false);
  assert.equal(mask.isSolid(TANK.playerX, after), true);
  assert.equal(mask.cellAt(TANK.playerX, after), TERRAIN_CELL.GROUND);
  assert.equal(mask.surfaceYAt(TANK.enemyX), enemySurfaceBefore);
});

test('cellAt, getCell и isSolid предсказуемы на границах и за ними', () => {
  const mask = new TerrainMask();

  // За пределами карты — EMPTY / не solid.
  assert.equal(mask.cellAt(-1, 500), TERRAIN_CELL.EMPTY);
  assert.equal(mask.cellAt(WORLD_WIDTH, 500), TERRAIN_CELL.EMPTY);
  assert.equal(mask.cellAt(500, -1), TERRAIN_CELL.EMPTY);
  assert.equal(mask.cellAt(500, GAME.height), TERRAIN_CELL.EMPTY);
  assert.equal(mask.cellAt(0, 0), TERRAIN_CELL.EMPTY);
  assert.equal(
    mask.cellAt(WORLD_WIDTH - 1, GAME.height - 1),
    TERRAIN_CELL.EMPTY,
  );
  assert.equal(mask.isSolid(-1, 500), false);
  assert.equal(mask.isSolid(WORLD_WIDTH, 500), false);
  assert.equal(mask.isSolid(500, GAME.height), false);
  assert.equal(mask.isSolid(0, 0), false);

  // Индексы сетки вне диапазона и дробные — EMPTY.
  assert.equal(mask.getCell(-1, 0), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(mask.columns, 0), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(0, -1), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(0, mask.rows), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(1.5, 0), TERRAIN_CELL.EMPTY);

  // Границы слоёв: грунт → камень → кислота.
  assert.equal(mask.cellAt(0, TERRAIN.rockTopY - 1), TERRAIN_CELL.GROUND);
  assert.equal(mask.cellAt(0, TERRAIN.rockTopY), TERRAIN_CELL.ROCK);
  assert.equal(mask.isSolid(0, TERRAIN.rockTopY), true);
  assert.equal(mask.cellAt(0, TERRAIN.acidTopY - 1), TERRAIN_CELL.ROCK);
  assert.equal(mask.cellAt(0, TERRAIN.acidTopY), TERRAIN_CELL.EMPTY);
  assert.equal(mask.isSolid(0, TERRAIN.acidTopY), false);

  // surfaceYAt прижимает X к крайнему столбцу.
  assert.equal(mask.surfaceYAt(-100), mask.surfaceYAt(0));
  assert.equal(
    mask.surfaceYAt(WORLD_WIDTH + 100),
    mask.surfaceYAt(WORLD_WIDTH - 1),
  );
});

test('setCell и setCells: запись ячеек, границы и проверка размера', () => {
  const mask = new TerrainMask();

  mask.setCell(10, 20, TERRAIN_CELL.ROCK);
  assert.equal(mask.getCell(10, 20), TERRAIN_CELL.ROCK);
  mask.setCell(10, 20, TERRAIN_CELL.GROUND);
  assert.equal(mask.getCell(10, 20), TERRAIN_CELL.GROUND);

  // Индексы вне сетки игнорируются.
  mask.setCell(-1, 0, TERRAIN_CELL.ROCK);
  mask.setCell(0, -1, TERRAIN_CELL.ROCK);
  mask.setCell(mask.columns, 0, TERRAIN_CELL.ROCK);
  mask.setCell(0, mask.rows, TERRAIN_CELL.ROCK);
  assert.equal(mask.getCell(-1, 0), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(0, -1), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(mask.columns, 0), TERRAIN_CELL.EMPTY);
  assert.equal(mask.getCell(0, mask.rows), TERRAIN_CELL.EMPTY);
  assert.equal(mask.cellAt(-1, 0), TERRAIN_CELL.EMPTY);

  const cells = new Uint8Array(mask.columns * mask.rows);
  cells[5 * mask.columns + 7] = TERRAIN_CELL.ROCK;
  mask.setCells(cells);
  assert.equal(mask.getCell(7, 5), TERRAIN_CELL.ROCK);
  assert.equal(mask.cellAt(150, 100), TERRAIN_CELL.EMPTY);
  assert.equal(mask.cellAt(0, 500), TERRAIN_CELL.EMPTY);

  // setCells копирует массив, а не хранит ссылку.
  cells[5 * mask.columns + 7] = TERRAIN_CELL.EMPTY;
  assert.equal(mask.getCell(7, 5), TERRAIN_CELL.ROCK);

  assert.throws(() => mask.setCells(new Uint8Array(1)), RangeError);
});

test('acidTopY динамическая: setAcidTopY/raiseAcidTop двигают кромку кислоты', () => {
  const mask = new TerrainMask();
  assert.equal(mask.acidTopY, TERRAIN.acidTopY);
  assert.equal(mask.isAcidAt(100, TERRAIN.acidTopY - 1), false);
  assert.equal(mask.isAcidAt(100, TERRAIN.acidTopY), true);

  mask.setAcidTopY(TERRAIN.acidTopY - 18);
  assert.equal(mask.acidTopY, TERRAIN.acidTopY - 18);
  assert.equal(mask.isAcidAt(100, TERRAIN.acidTopY - 18), true);
  assert.equal(mask.isAcidAt(100, TERRAIN.acidTopY - 19), false);
  // Точка выше кромки перестаёт быть твёрдой (кислота не твёрдая).
  mask.setAcidTopY(400);
  assert.equal(mask.isSolid(300, 410), false);
  assert.equal(mask.isAcidAt(300, 410), true);

  mask.setAcidTopY(TERRAIN.acidTopY);
  mask.raiseAcidTop(30);
  assert.equal(mask.acidTopY, TERRAIN.acidTopY - 30);

  // Некорректные/отрицательные значения игнорируются; setAcidTopY зажимается в границы карты.
  const before = mask.acidTopY;
  mask.raiseAcidTop(-5);
  mask.raiseAcidTop(Number.NaN);
  mask.setAcidTopY(Number.NaN);
  assert.equal(mask.acidTopY, before);
  mask.setAcidTopY(-50);
  assert.equal(mask.acidTopY, 0);
  mask.setAcidTopY(mask.height + 50);
  assert.equal(mask.acidTopY, mask.height);
});
