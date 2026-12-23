// Unit-тесты генератора сложного PvP-ландшафта (node:test, без зависимостей).
// Запуск: node --test src/game/TerrainGenerator.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { GAME, MOVEMENT, TERRAIN, WORLD_WIDTH } from './constants.ts';
import { TERRAIN_CELL, TerrainMask } from './core/terrainMask.ts';
import { resolveVerticalStrikeY } from './core/weaponMechanics.ts';
import { PVP_TUNING } from './pvpConfig.ts';
import { generatePvpTerrain } from './TerrainGenerator.ts';

const PRESETS = ['hills', 'canyon', 'platforms', 'caverns'];
const SEEDS = Array.from({ length: 24 }, (_, index) =>
  Math.imul(index + 1, 0x9e3779b1) >>> 0,
);

/** Детерминированный PRNG (mulberry32) для стабильных тестов. */
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertMaskValidity(mask, label) {
  assert.ok(mask instanceof TerrainMask, `${label}: маска должна быть TerrainMask`);
  assert.equal(mask.width, WORLD_WIDTH, label);
  assert.equal(mask.height, GAME.height, label);
  assert.equal(mask.cellSize, TERRAIN.cellSize, label);
  assert.equal(mask.rockTopY, TERRAIN.rockTopY, label);
  assert.equal(mask.acidTopY, TERRAIN.acidTopY, label);

  for (let row = 0; row < mask.rows; row += 1) {
    const cellCenterY = row * mask.cellSize + mask.cellSize / 2;
    for (let col = 0; col < mask.columns; col += 1) {
      const cell = mask.getCell(col, row);
      if (
        cell !== TERRAIN_CELL.EMPTY &&
        cell !== TERRAIN_CELL.GROUND &&
        cell !== TERRAIN_CELL.ROCK
      ) {
        assert.fail(`${label}: некорректная ячейка ${cell} (col=${col}, row=${row})`);
      }
      if (cellCenterY >= TERRAIN.acidTopY && cell !== TERRAIN_CELL.EMPTY) {
        assert.fail(`${label}: твёрдая ячейка в зоне кислоты (col=${col}, row=${row})`);
      }
      if (
        cellCenterY >= TERRAIN.rockTopY &&
        cellCenterY < TERRAIN.acidTopY &&
        cell === TERRAIN_CELL.GROUND
      ) {
        assert.fail(`${label}: GROUND ниже rockTopY (col=${col}, row=${row})`);
      }
    }
  }

  // Кислота статична: y >= acidTopY, не твёрдая.
  assert.equal(mask.isAcidAt(0, TERRAIN.acidTopY - 1), false, label);
  assert.equal(mask.isAcidAt(0, TERRAIN.acidTopY), true, label);
  assert.equal(mask.isAcidAt(WORLD_WIDTH / 2, GAME.height - 1), true, label);
  assert.equal(mask.isSolid(WORLD_WIDTH / 2, TERRAIN.acidTopY), false, label);
}

function assertSpawn(mask, spawn, label) {
  assert.ok(Number.isFinite(spawn.x) && Number.isFinite(spawn.y), `${label}: координаты`);
  assert.ok(
    spawn.x >= MOVEMENT.minX + 10 && spawn.x <= MOVEMENT.maxX - 10,
    `${label}: спавн должен быть внутри MOVEMENT с запасом (x=${spawn.x})`,
  );
  assert.equal(
    mask.surfaceYAt(spawn.x),
    spawn.y,
    `${label}: spawn.y должен совпадать с surfaceYAt(spawn.x)`,
  );
  assert.ok(spawn.y < TERRAIN.acidTopY, `${label}: спавн выше кислоты`);
  assert.equal(mask.isAcidAt(spawn.x, spawn.y), false, `${label}: спавн не в кислоте`);
  assert.equal(mask.cellAt(spawn.x, spawn.y), TERRAIN_CELL.GROUND, `${label}: спавн на GROUND`);
  assert.equal(
    mask.cellAt(spawn.x, spawn.y + mask.cellSize / 2),
    TERRAIN_CELL.GROUND,
    `${label}: опора под спавном`,
  );
  assert.equal(
    mask.cellAt(spawn.x, spawn.y + 24),
    TERRAIN_CELL.GROUND,
    `${label}: под спавном нет провала`,
  );
  assert.equal(mask.isSolid(spawn.x, spawn.y + 24), true, `${label}: опора твёрдая`);

  // Ровная площадка шириной PVP_TUNING.spawnPlatformWidthPx (70 px), без ям и кислоты.
  const half = PVP_TUNING.spawnPlatformWidthPx / 2;
  for (let dx = -half; dx <= half; dx += 1) {
    const x = spawn.x + dx;
    const surface = mask.surfaceYAt(x);
    if (Math.abs(surface - spawn.y) > 6) {
      assert.fail(
        `${label}: площадка неровная при x=${x}: surface=${surface}, спавн=${spawn.y}`,
      );
    }
    if (mask.cellAt(x, surface) !== TERRAIN_CELL.GROUND) {
      assert.fail(`${label}: площадка не на GROUND при x=${x}`);
    }
    if (mask.isAcidAt(x, surface)) {
      assert.fail(`${label}: кислота на площадке при x=${x}`);
    }
  }

  // Свободный коридор перед стволом в сторону центра карты (~70×80 px над поверхностью).
  const dir = spawn.x < WORLD_WIDTH / 2 ? 1 : -1;
  for (let dx = 0; dx <= 70; dx += 2) {
    const x = spawn.x + dir * dx;
    for (let dy = 1; dy <= 80; dy += 2) {
      const y = spawn.y - dy;
      if (mask.isSolid(x, y) || mask.cellAt(x, y) !== TERRAIN_CELL.EMPTY) {
        assert.fail(
          `${label}: препятствие в коридоре перед стволом x=${x.toFixed(1)}, y=${y} (dx=${dx}, dy=${dy})`,
        );
      }
    }
  }
}

function assertBarrels(mask, layout, label) {
  const { barrels, spawnP1, spawnP2 } = layout;
  assert.ok(
    barrels.length >= PVP_TUNING.barrelMin && barrels.length <= PVP_TUNING.barrelMax,
    `${label}: бочек ${barrels.length}, ожидалось ${PVP_TUNING.barrelMin}..${PVP_TUNING.barrelMax}`,
  );
  const xs = barrels.map((barrel) => barrel.x);
  assert.equal(new Set(xs).size, xs.length, `${label}: X бочек должны быть уникальны`);
  for (const barrel of barrels) {
    assert.ok(Number.isFinite(barrel.x), `${label}: X бочки конечен`);
    assert.ok(barrel.x >= 0 && barrel.x <= WORLD_WIDTH, `${label}: бочка в пределах карты`);
    const surface = mask.surfaceYAt(barrel.x);
    assert.ok(surface < TERRAIN.acidTopY, `${label}: бочка на x=${barrel.x} в кислоте`);
    assert.equal(mask.isAcidAt(barrel.x, surface), false, `${label}: бочка не в кислоте`);
    assert.equal(
      mask.cellAt(barrel.x, surface),
      TERRAIN_CELL.GROUND,
      `${label}: бочка на x=${barrel.x} должна стоять на GROUND`,
    );
    assert.equal(mask.isSolid(barrel.x, surface + 2), true, `${label}: под бочкой твёрдо`);
    assert.ok(
      Math.abs(barrel.x - spawnP1.x) >= 60,
      `${label}: бочка вплотную к P1 (x=${barrel.x})`,
    );
    assert.ok(
      Math.abs(barrel.x - spawnP2.x) >= 60,
      `${label}: бочка вплотную к P2 (x=${barrel.x})`,
    );
  }
}

function assertFairLayout(layout, label) {
  assertMaskValidity(layout.mask, label);
  assert.ok(layout.spawnP1.x < layout.spawnP2.x, `${label}: P1 должен быть слева от P2`);
  const maxDiff = GAME.height * PVP_TUNING.spawnHeightDiffMaxRatio;
  const diff = Math.abs(layout.spawnP1.y - layout.spawnP2.y);
  assert.ok(diff <= maxDiff, `${label}: |y1-y2|=${diff} > ${maxDiff}`);
  assertSpawn(layout.mask, layout.spawnP1, `${label} P1`);
  assertSpawn(layout.mask, layout.spawnP2, `${label} P2`);
  assertBarrels(layout.mask, layout, label);
}

// ---------------------------------------------------------------------------
// Характерные признаки пресетов
// ---------------------------------------------------------------------------

function findHillsPeaks(mask) {
  const centerMinX = WORLD_WIDTH / 2 - 260;
  const centerMaxX = WORLD_WIDTH / 2 + 260;
  const samples = [];
  for (let x = centerMinX; x <= centerMaxX; x += 4) {
    samples.push(mask.surfaceYAt(x));
  }
  const win = 14; // ±56 px
  const candidates = [];
  for (let i = win; i < samples.length - win; i += 1) {
    const y = samples[i];
    let isMin = true;
    let leftMax = Number.NEGATIVE_INFINITY;
    let rightMax = Number.NEGATIVE_INFINITY;
    for (let k = i - win; k <= i + win; k += 1) {
      const value = samples[k];
      if (k !== i && value < y) {
        isMin = false;
        break;
      }
      if (k < i && value > leftMax) leftMax = value;
      if (k > i && value > rightMax) rightMax = value;
    }
    if (!isMin) continue;
    const prominence = Math.min(leftMax, rightMax) - y;
    if (prominence >= 30) candidates.push(i);
  }
  // Соседние сэмплы одной вершины считаем одним пиком.
  const peaks = [];
  for (const index of candidates) {
    if (peaks.length === 0 || index - peaks[peaks.length - 1] > 20) peaks.push(index);
  }
  return { peakCount: peaks.length, minY: Math.min(...samples) };
}

function assertHillsFeatures(layout, label) {
  const { mask, spawnP1 } = layout;
  const { peakCount, minY } = findHillsPeaks(mask);
  assert.ok(
    spawnP1.y - minY >= 75,
    `${label}: центральные пики недостаточно высокие (${spawnP1.y - minY} px над спавном)`,
  );
  assert.ok(peakCount >= 2, `${label}: найдено пиков ${peakCount}, ожидалось несколько`);
  let blocksLine = false;
  for (let x = WORLD_WIDTH / 2 - 240; x <= WORLD_WIDTH / 2 + 240; x += 4) {
    if (mask.isSolid(x, spawnP1.y - 30)) {
      blocksLine = true;
      break;
    }
  }
  assert.ok(blocksLine, `${label}: пики не перекрывают прямую линию огня между танками`);
}

function assertCanyonFeatures(layout, label) {
  const { mask } = layout;
  const centerX = WORLD_WIDTH / 2;
  const bridgeY = mask.surfaceYAt(centerX);
  assert.ok(bridgeY > layout.spawnP1.y + 30, `${label}: мост должен быть ниже скал`);
  assert.ok(bridgeY < TERRAIN.acidTopY - 20, `${label}: мост должен быть выше кислоты`);
  assert.equal(
    mask.cellAt(centerX, bridgeY),
    TERRAIN_CELL.GROUND,
    `${label}: мост должен быть разрушаемым GROUND`,
  );
  // Пропасть открыта: над мостом пусто, под тонким мостом пусто до кислоты.
  for (let y = 32; y < bridgeY; y += 4) {
    if (mask.isSolid(centerX, y)) assert.fail(`${label}: над мостом препятствие y=${y}`);
  }
  for (let y = bridgeY + 28; y < TERRAIN.acidTopY; y += 4) {
    if (mask.isSolid(centerX, y)) assert.fail(`${label}: под мостом опора y=${y}`);
  }
  assert.equal(mask.isAcidAt(centerX, TERRAIN.acidTopY), true, `${label}: нет кислоты в пропасти`);
  assert.equal(mask.isSolid(centerX, 0), false, `${label}: в каньоне не должно быть потолка`);

  // Мост непрерывен через центр и одинаков по высоте.
  for (let x = centerX - 80; x <= centerX + 80; x += 4) {
    const surface = mask.surfaceYAt(x);
    assert.equal(surface, bridgeY, `${label}: мост прерывается на x=${x} (${surface})`);
    assert.equal(mask.cellAt(x, surface), TERRAIN_CELL.GROUND, `${label}: мост не GROUND x=${x}`);
  }
  // Высокие скалы по краям и спавны заметно выше моста.
  for (const x of [80, 150, WORLD_WIDTH - 150, WORLD_WIDTH - 80]) {
    const surface = mask.surfaceYAt(x);
    assert.ok(surface < bridgeY - 20, `${label}: скала у края x=${x} недостаточно высокая`);
    assert.equal(mask.cellAt(x, surface), TERRAIN_CELL.GROUND, `${label}: скала не GROUND x=${x}`);
  }
  assert.ok(layout.spawnP1.y < bridgeY - 40, `${label}: спавн P1 слишком низко к мосту`);
  assert.ok(layout.spawnP2.y < bridgeY - 40, `${label}: спавн P2 слишком низко к мосту`);
}

function findIslands(mask) {
  const acidRow = Math.floor(TERRAIN.acidTopY / mask.cellSize);
  const islands = [];
  let current = null;
  for (let col = 0; col < mask.columns; col += 1) {
    let topRow = -1;
    for (let row = 0; row < acidRow; row += 1) {
      if (mask.getCell(col, row) !== TERRAIN_CELL.EMPTY) {
        topRow = row;
        break;
      }
    }
    const isGroundTop = topRow >= 0 && mask.getCell(col, topRow) === TERRAIN_CELL.GROUND;
    if (isGroundTop) {
      if (!current) current = { firstCol: col, lastCol: col };
      else current.lastCol = col;
    } else if (current) {
      islands.push(current);
      current = null;
    }
  }
  if (current) islands.push(current);
  return islands;
}

function assertPlatformsFeatures(layout, label) {
  const { mask } = layout;
  const acidRow = Math.floor(TERRAIN.acidTopY / mask.cellSize);
  const islands = findIslands(mask);
  assert.ok(
    islands.length >= 2 && islands.length <= 3,
    `${label}: островов ${islands.length}, ожидалось 2–3`,
  );

  for (const island of islands) {
    for (let col = island.firstCol; col <= island.lastCol; col += 1) {
      let topRow = -1;
      let bottomRow = -1;
      for (let row = 0; row < acidRow; row += 1) {
        if (mask.getCell(col, row) !== TERRAIN_CELL.EMPTY) {
          if (topRow < 0) topRow = row;
          bottomRow = row;
        }
      }
      assert.ok(topRow >= 0, `${label}: пустая колонка внутри острова`);
      assert.equal(mask.getCell(col, topRow), TERRAIN_CELL.GROUND, `${label}: остров не GROUND`);
      assert.ok(bottomRow - topRow + 1 >= 4, `${label}: остров слишком тонкий`);
      assert.ok(bottomRow < acidRow - 1, `${label}: остров касается кислоты`);
      for (let row = topRow; row <= bottomRow; row += 1) {
        assert.equal(
          mask.getCell(col, row),
          TERRAIN_CELL.GROUND,
          `${label}: на разрушаемом острове ROCK (col=${col}, row=${row})`,
        );
      }
      // Остров парит над кислотой: под ним до самой кислоты пусто.
      for (let row = bottomRow + 1; row < acidRow; row += 1) {
        if (mask.getCell(col, row) !== TERRAIN_CELL.EMPTY) {
          assert.fail(`${label}: под островом есть опора (col=${col}, row=${row})`);
        }
      }
    }
  }

  // Между соседними островами — пропасти, открытые до кислоты.
  for (let i = 0; i < islands.length - 1; i += 1) {
    const gapCols = islands[i + 1].firstCol - islands[i].lastCol - 1;
    assert.ok(
      gapCols * mask.cellSize >= 40,
      `${label}: пропасть между островами слишком узкая (${gapCols * mask.cellSize} px)`,
    );
    const midCol = Math.floor((islands[i].lastCol + islands[i + 1].firstCol) / 2);
    for (let row = 0; row < acidRow; row += 1) {
      if (mask.getCell(midCol, row) !== TERRAIN_CELL.EMPTY) {
        assert.fail(`${label}: пропасть между островами заполнена (col=${midCol}, row=${row})`);
      }
    }
    const midX = midCol * mask.cellSize + mask.cellSize / 2;
    assert.equal(mask.isAcidAt(midX, TERRAIN.acidTopY), true, `${label}: в пропасти нет кислоты`);
  }

  // Спавны на разных надёжных островах.
  const colP1 = Math.floor(layout.spawnP1.x / mask.cellSize);
  const colP2 = Math.floor(layout.spawnP2.x / mask.cellSize);
  const islandP1 = islands.findIndex((c) => colP1 >= c.firstCol && colP1 <= c.lastCol);
  const islandP2 = islands.findIndex((c) => colP2 >= c.firstCol && colP2 <= c.lastCol);
  assert.ok(
    islandP1 >= 0 && islandP2 >= 0 && islandP1 !== islandP2,
    `${label}: спавны должны стоять на разных островах`,
  );
}

function assertCavernsFeatures(layout, label) {
  const { mask } = layout;
  const cell = mask.cellSize;
  const acidRow = Math.floor(TERRAIN.acidTopY / cell);

  // Свод примыкает к верху карты и накрывает центральную зону.
  for (let x = 560; x <= 940; x += 20) {
    const col = Math.floor(x / cell);
    assert.equal(mask.getCell(col, 0), TERRAIN_CELL.ROCK, `${label}: нет ROCK-свода на x=${x}`);
    assert.equal(mask.isSolid(x, 0), true, `${label}: свод не твёрдый на x=${x}`);
  }

  // В центре: ROCK-свод/сталактит, под ним воздух, затем разрушаемый пол.
  const x = WORLD_WIDTH / 2;
  const col = Math.floor(x / cell);
  let row = 0;
  while (row < acidRow && mask.getCell(col, row) === TERRAIN_CELL.ROCK) row += 1;
  const ceilingEndRow = row;
  assert.ok(ceilingEndRow >= 4, `${label}: свод слишком тонкий`);
  while (row < acidRow && mask.getCell(col, row) === TERRAIN_CELL.EMPTY) row += 1;
  const floorRow = row;
  assert.ok(floorRow < acidRow, `${label}: под сводом нет пола`);
  assert.ok(
    (floorRow - ceilingEndRow) * cell >= 60,
    `${label}: под сводом слишком мало места для боя`,
  );
  assert.equal(mask.getCell(col, floorRow), TERRAIN_CELL.GROUND, `${label}: пол под сводом не GROUND`);

  // Свод не разрушается взрывом.
  assert.equal(
    mask.destroyAt(x, ceilingEndRow * cell - 8, 20),
    null,
    `${label}: свод должен быть неразрушаемым`,
  );

  // Вертикальный удар в центре видит потолок; пробой долетает до пола.
  const topSurfaceY = mask.surfaceYAt(x);
  assert.equal(topSurfaceY, 0, `${label}: surfaceYAt в центре должен вернуть верх свода`);
  const strike = resolveVerticalStrikeY(mask, x, topSurfaceY, false);
  assert.ok(strike.ceilingY !== null, `${label}: авиаудар не видит свод`);
  assert.equal(strike.impactY, strike.ceilingY, `${label}: авиаудар должен взрываться о свод`);
  assert.ok(strike.groundY > strike.ceilingY, `${label}: пол должен быть ниже свода`);
  assert.ok(
    Math.abs(strike.groundY - floorRow * cell) <= cell,
    `${label}: groundY=${strike.groundY} не совпадает с полом row=${floorRow}`,
  );
  const pierce = resolveVerticalStrikeY(mask, x, topSurfaceY, true);
  assert.equal(pierce.impactY, strike.groundY, `${label}: пробой должен долетать до пола`);

  // «Карманы» сверху: сталактиты свисают ниже максимальной толщины свода (144 px).
  let hasStalactite = false;
  for (let sampleX = 600; sampleX <= 900; sampleX += 4) {
    const sampleCol = Math.floor(sampleX / cell);
    if (mask.getCell(sampleCol, 37) === TERRAIN_CELL.ROCK) {
      hasStalactite = true;
      break;
    }
  }
  assert.ok(hasStalactite, `${label}: под сводом нет свисающих карманов/сталактитов`);
}

function assertPresetFeatures(preset, layout, label) {
  if (preset === 'hills') assertHillsFeatures(layout, label);
  else if (preset === 'canyon') assertCanyonFeatures(layout, label);
  else if (preset === 'platforms') assertPlatformsFeatures(layout, label);
  else assertCavernsFeatures(layout, label);
}

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------

test('hills: честный спавн, бочки и высокие пики в центре на множестве seed', () => {
  for (const seed of SEEDS) {
    const layout = generatePvpTerrain('hills', mulberry32(seed));
    const label = `hills seed=${seed}`;
    assert.equal(layout.preset, 'hills');
    assertFairLayout(layout, label);
    assertHillsFeatures(layout, label);
  }
});

test('canyon: честный спавн, бочки, скалы, пропасть с кислотой и мост на множестве seed', () => {
  for (const seed of SEEDS) {
    const layout = generatePvpTerrain('canyon', mulberry32(seed));
    const label = `canyon seed=${seed}`;
    assert.equal(layout.preset, 'canyon');
    assertFairLayout(layout, label);
    assertCanyonFeatures(layout, label);
  }
});

test('platforms: честный спавн, бочки и 2–3 острова над кислотой на множестве seed', () => {
  for (const seed of SEEDS) {
    const layout = generatePvpTerrain('platforms', mulberry32(seed));
    const label = `platforms seed=${seed}`;
    assert.equal(layout.preset, 'platforms');
    assertFairLayout(layout, label);
    assertPlatformsFeatures(layout, label);
  }
});

test('caverns: честный спавн, бочки и твёрдый свод со сталактитами на множестве seed', () => {
  for (const seed of SEEDS) {
    const layout = generatePvpTerrain('caverns', mulberry32(seed));
    const label = `caverns seed=${seed}`;
    assert.equal(layout.preset, 'caverns');
    assertFairLayout(layout, label);
    assertCavernsFeatures(layout, label);
  }
});

test('граничные значения random (0, 0.5, почти 1, NaN) и default random', () => {
  const randomFactories = [
    () => 0,
    () => 0.5,
    () => 0.9999999,
    () => Number.NaN,
  ];
  for (const preset of PRESETS) {
    for (let i = 0; i < randomFactories.length; i += 1) {
      const layout = generatePvpTerrain(preset, randomFactories[i]);
      const label = `${preset} random#${i}`;
      assert.equal(layout.preset, preset);
      assertFairLayout(layout, label);
      assertPresetFeatures(preset, layout, label);
    }
    // random по умолчанию (Math.random) тоже даёт валидную раскладку.
    const defaultLayout = generatePvpTerrain(preset);
    assertFairLayout(defaultLayout, `${preset} default random`);
    assertPresetFeatures(preset, defaultLayout, `${preset} default random`);
  }
});

test('детерминизм по seed и различие ландшафтов на разных seed', () => {
  const snapshot = (mask) => {
    const data = new Uint8Array(mask.columns * mask.rows);
    for (let row = 0; row < mask.rows; row += 1) {
      for (let col = 0; col < mask.columns; col += 1) {
        data[row * mask.columns + col] = mask.getCell(col, row);
      }
    }
    return data;
  };
  for (const preset of PRESETS) {
    const first = generatePvpTerrain(preset, mulberry32(12345));
    const second = generatePvpTerrain(preset, mulberry32(12345));
    assert.deepEqual(first.spawnP1, second.spawnP1, `${preset}: детерминизм spawnP1`);
    assert.deepEqual(first.spawnP2, second.spawnP2, `${preset}: детерминизм spawnP2`);
    assert.deepEqual(first.barrels, second.barrels, `${preset}: детерминизм бочек`);
    assert.deepEqual(snapshot(first.mask), snapshot(second.mask), `${preset}: детерминизм маски`);

    const other = generatePvpTerrain(preset, mulberry32(54321));
    const firstMask = snapshot(first.mask);
    const otherMask = snapshot(other.mask);
    let maskDiffers = false;
    for (let i = 0; i < firstMask.length; i += 1) {
      if (firstMask[i] !== otherMask[i]) {
        maskDiffers = true;
        break;
      }
    }
    const differs =
      maskDiffers ||
      first.spawnP1.x !== other.spawnP1.x ||
      first.barrels.length !== other.barrels.length ||
      first.barrels.some((barrel, index) => barrel.x !== other.barrels[index]?.x);
    assert.ok(differs, `${preset}: разные seed должны давать разный ландшафт`);
  }
});
