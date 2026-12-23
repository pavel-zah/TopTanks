// Процедурный генератор сложного ландшафта для локального PvP (pvp_1_1.md, §4).
// Чистый модуль без Phaser/DOM: строит готовую TerrainMask, честные спавны и бочки.
// Проверяется через `node --test` (см. TerrainGenerator.test.mjs).

import { GAME, MOVEMENT, TANK, TERRAIN, WORLD_WIDTH } from './constants.ts';
import { TERRAIN_CELL, TerrainMask } from './core/terrainMask.ts';
import type { TerrainCell } from './core/terrainMask.ts';
import { PVP_TUNING } from './pvpConfig.ts';
import type { PvpTerrainPreset } from './pvpConfig.ts';

/** Результат генерации PvP-ландшафта: маска + честные спавны + бочки. */
export interface PvpTerrainLayout {
  preset: PvpTerrainPreset;
  mask: TerrainMask;
  spawnP1: { x: number; y: number };
  spawnP2: { x: number; y: number };
  barrels: readonly { x: number }[];
}

const CELL = TERRAIN.cellSize;
const COLUMNS = Math.ceil(WORLD_WIDTH / CELL);
const ROWS = Math.ceil(GAME.height / CELL);
// Границы слоёв кратны cellSize: строка rockRow — первый ROCK, строка acidRow — кислота.
const ROCK_ROW = Math.floor(TERRAIN.rockTopY / CELL);
const ACID_ROW = Math.floor(TERRAIN.acidTopY / CELL);
const TAU = Math.PI * 2;

const SPAWN_LAYOUT = {
  baseX: TANK.playerX,
  jitterX: 14,
  edgeMarginPx: 16,
  platformHalfPx: PVP_TUNING.spawnPlatformWidthPx / 2,
  corridorWidthPx: 76,
  corridorHeightPx: 88,
  shelfPaddingPx: CELL,
  minRow: 80,
  maxRow: ROCK_ROW - 12,
} as const;

const BARREL_LAYOUT = {
  edgeMarginPx: 64,
  spawnClearancePx: 68,
  minAcidGapPx: 16,
  spacingPx: 32,
  fallbackSpacingPx: 20,
  pairAttempts: 160,
} as const;

const HILLS = {
  spawnRowMin: 124,
  spawnRowMax: 128,
  peakSlots: [560, 750, 940] as const,
  peakJitterPx: 24,
  peakHeightMin: 112,
  peakHeightMax: 172,
  peakWidthMin: 27,
  peakWidthMax: 40,
  peakFalloff: 1.35,
  wave1AmpMin: 6,
  wave1AmpMax: 12,
  wave1LenMin: 130,
  wave1LenMax: 190,
  wave2AmpMin: 4,
  wave2AmpMax: 9,
  wave2LenMin: 55,
  wave2LenMax: 85,
} as const;

const CANYON = {
  spawnRowMin: 112,
  spawnRowMax: 117,
  chasmCenterJitterPx: 18,
  chasmHalfMinPx: 120,
  chasmHalfMaxPx: 155,
  cliffWaveAmpMin: 8,
  cliffWaveAmpMax: 18,
  cliffWaveLenMin: 110,
  cliffWaveLenMax: 170,
  bridgeDropMinRows: 14,
  bridgeDropMaxRows: 18,
  bridgeThicknessMinRows: 5,
  bridgeThicknessMaxRows: 6,
  bridgeAnchorCols: 4,
  cliffMinAboveBridgeRows: 8,
} as const;

const PLATFORMS = {
  spawnRowMin: 116,
  spawnRowMax: 126,
  sideHalfMinPx: 124,
  sideHalfMaxPx: 150,
  sideThicknessMinRows: 10,
  sideThicknessMaxRows: 13,
  centerHalfMinPx: 70,
  centerHalfMaxPx: 100,
  centerJitterPx: 28,
  centerDeltaRowsMin: -8,
  centerDeltaRowsMax: 8,
  centerThicknessMinRows: 8,
  centerThicknessMaxRows: 11,
  centerTopRowMin: 100,
  centerTopRowMax: 130,
  threeIslandChance: 0.55,
} as const;

const CAVERNS = {
  spawnRowMin: 124,
  spawnRowMax: 128,
  floorAmpMinPx: 5,
  floorAmpMaxPx: 11,
  floorWaveLenMinPx: 120,
  floorWaveLenMaxPx: 190,
  pocketHalfMinPx: 70,
  pocketHalfMaxPx: 110,
  pocketDepthMinRows: 4,
  pocketDepthMaxRows: 8,
  pocketJitterPx: 30,
  ceilingInsetMinPx: 470,
  ceilingInsetMaxPx: 520,
  ceilingBottomRowMin: 24,
  ceilingBottomRowMax: 33,
  ceilingWaveAmpRows: 2.2,
  ceilingMinBottomRow: 12,
  stalactiteCountMin: 4,
  stalactiteCountMax: 6,
  stalactiteHalfBaseMinCols: 3,
  stalactiteHalfBaseMaxCols: 6,
  stalactiteLengthMinRows: 16,
  stalactiteLengthMaxRows: 30,
  stalactiteEdgeMarginPx: 50,
} as const;

type RandomFn = () => number;

interface TerrainDraft {
  grid: Uint8Array;
  spawnRow: number;
}

/**
 * Генерирует сложный PvP-ландшафт выбранного пресета.
 * Для любого random (включая 0 и значения у края [0, 1)) результат проходит
 * проверки честного спавна: площадка 70 px на GROUND, свободный коридор к центру,
 * разница высот спавнов 0 px, 3–5 бочек на грунте выше кислоты.
 */
export function generatePvpTerrain(
  preset: PvpTerrainPreset,
  random: () => number = Math.random,
): PvpTerrainLayout {
  const rand = createRandom(random);
  const spawnMinX =
    Math.max(MOVEMENT.minX, WORLD_WIDTH - MOVEMENT.maxX) + SPAWN_LAYOUT.edgeMarginPx;
  const spawnMaxX =
    Math.min(MOVEMENT.maxX, WORLD_WIDTH - MOVEMENT.minX) - SPAWN_LAYOUT.edgeMarginPx;
  const rawSpawnX = SPAWN_LAYOUT.baseX + (rand() * 2 - 1) * SPAWN_LAYOUT.jitterX;
  const spawnX = clamp(rawSpawnX, spawnMinX, spawnMaxX);
  const spawnX2 = WORLD_WIDTH - spawnX;

  const draft = buildPreset(preset, spawnX, spawnX2, rand);
  const mask = new TerrainMask();
  mask.setCells(draft.grid);

  // Спавны симметричны и выровнены на одну строку, поэтому |y1 - y2| = 0 <= 96 px.
  const spawnY = draft.spawnRow * CELL;
  const spawnP1 = { x: spawnX, y: spawnY };
  const spawnP2 = { x: spawnX2, y: spawnY };
  const barrels = placeBarrels(mask, spawnP1, spawnP2, rand);

  return { preset, mask, spawnP1, spawnP2, barrels };
}

function buildPreset(
  preset: PvpTerrainPreset,
  spawnX1: number,
  spawnX2: number,
  rand: RandomFn,
): TerrainDraft {
  switch (preset) {
    case 'hills':
      return buildHills(spawnX1, spawnX2, rand);
    case 'canyon':
      return buildCanyon(spawnX1, spawnX2, rand);
    case 'platforms':
      return buildPlatforms(spawnX1, spawnX2, rand);
    case 'caverns':
      return buildCaverns(spawnX1, spawnX2, rand);
  }
}

// ---------------------------------------------------------------------------
// Пресеты ландшафта
// ---------------------------------------------------------------------------

/** Холмы: резкие высокие пики в центре перекрывают прямую видимость между танками. */
function buildHills(spawnX1: number, spawnX2: number, rand: RandomFn): TerrainDraft {
  const grid = createGrid();
  const spawnRow = randInt(rand, HILLS.spawnRowMin, HILLS.spawnRowMax);
  const baseY = spawnRow * CELL;
  const peaks = HILLS.peakSlots.map((slotX) => ({
    center: slotX + randRange(rand, -HILLS.peakJitterPx, HILLS.peakJitterPx),
    height: randRange(rand, HILLS.peakHeightMin, HILLS.peakHeightMax),
    width: randRange(rand, HILLS.peakWidthMin, HILLS.peakWidthMax),
  }));
  const wave1 = {
    amp: randRange(rand, HILLS.wave1AmpMin, HILLS.wave1AmpMax),
    len: randRange(rand, HILLS.wave1LenMin, HILLS.wave1LenMax),
    phase: rand() * TAU,
  };
  const wave2 = {
    amp: randRange(rand, HILLS.wave2AmpMin, HILLS.wave2AmpMax),
    len: randRange(rand, HILLS.wave2LenMin, HILLS.wave2LenMax),
    phase: rand() * TAU,
  };

  for (let col = 0; col < COLUMNS; col += 1) {
    const x = col * CELL + CELL / 2;
    const baseSurface =
      baseY +
      wave1.amp * Math.sin((x / wave1.len) * TAU + wave1.phase) +
      wave2.amp * Math.sin((x / wave2.len) * TAU + wave2.phase);
    let rise = 0;
    for (const peak of peaks) {
      const ratio = Math.abs(x - peak.center) / peak.width;
      rise += peak.height * Math.exp(-Math.pow(ratio, HILLS.peakFalloff));
    }
    const topRow = clamp(Math.round((baseSurface - rise) / CELL), 24, ROCK_ROW - 4);
    fillSolidTerrainColumn(grid, col, topRow);
  }

  carveSpawnZone(grid, spawnX1, spawnRow, ROCK_ROW - 1);
  carveSpawnZone(grid, spawnX2, spawnRow, ROCK_ROW - 1);
  return { grid, spawnRow };
}

/** Каньон: высокие скалы по краям, пропасть с кислотой в центре и узкий мост. */
function buildCanyon(spawnX1: number, spawnX2: number, rand: RandomFn): TerrainDraft {
  const grid = createGrid();
  const spawnRow = randInt(rand, CANYON.spawnRowMin, CANYON.spawnRowMax);
  const baseY = spawnRow * CELL;
  const chasmCenter =
    WORLD_WIDTH / 2 + randRange(rand, -CANYON.chasmCenterJitterPx, CANYON.chasmCenterJitterPx);
  const chasmHalf = randRange(rand, CANYON.chasmHalfMinPx, CANYON.chasmHalfMaxPx);
  const chasmLeft = chasmCenter - chasmHalf;
  const chasmRight = chasmCenter + chasmHalf;
  const cliffWave = {
    amp: randRange(rand, CANYON.cliffWaveAmpMin, CANYON.cliffWaveAmpMax),
    len: randRange(rand, CANYON.cliffWaveLenMin, CANYON.cliffWaveLenMax),
    phase: rand() * TAU,
  };
  const bridgeTopRow = spawnRow + randInt(rand, CANYON.bridgeDropMinRows, CANYON.bridgeDropMaxRows);
  const bridgeThickness = randInt(
    rand,
    CANYON.bridgeThicknessMinRows,
    CANYON.bridgeThicknessMaxRows,
  );
  const cliffTopMinRow = Math.max(24, spawnRow - 8);
  const cliffTopMaxRow = bridgeTopRow - CANYON.cliffMinAboveBridgeRows;

  for (let col = 0; col < COLUMNS; col += 1) {
    const x = col * CELL + CELL / 2;
    if (x > chasmLeft && x < chasmRight) continue;
    const surfaceY = baseY + cliffWave.amp * Math.sin((x / cliffWave.len) * TAU + cliffWave.phase);
    const topRow = clamp(Math.round(surfaceY / CELL), cliffTopMinRow, cliffTopMaxRow);
    fillSolidTerrainColumn(grid, col, topRow);
  }

  // Узкий разрушаемый мост-перемычка: только GROUND, с заходом в скалы по краям.
  const bridgeStartCol = Math.max(
    0,
    Math.floor(chasmLeft / CELL) - CANYON.bridgeAnchorCols,
  );
  const bridgeEndCol = Math.min(
    COLUMNS - 1,
    Math.floor(chasmRight / CELL) + CANYON.bridgeAnchorCols,
  );
  for (let col = bridgeStartCol; col <= bridgeEndCol; col += 1) {
    fillGridColumn(
      grid,
      col,
      bridgeTopRow,
      bridgeTopRow + bridgeThickness - 1,
      TERRAIN_CELL.GROUND,
    );
  }

  carveSpawnZone(grid, spawnX1, spawnRow, ROCK_ROW - 1);
  carveSpawnZone(grid, spawnX2, spawnRow, ROCK_ROW - 1);
  return { grid, spawnRow };
}

/** Платформы: 2–3 разрушаемых острова из GROUND над кислотой с пропастями между ними. */
function buildPlatforms(spawnX1: number, spawnX2: number, rand: RandomFn): TerrainDraft {
  const grid = createGrid();
  const spawnRow = randInt(rand, PLATFORMS.spawnRowMin, PLATFORMS.spawnRowMax);
  const leftHalf = randInt(rand, PLATFORMS.sideHalfMinPx, PLATFORMS.sideHalfMaxPx);
  const rightHalf = randInt(rand, PLATFORMS.sideHalfMinPx, PLATFORMS.sideHalfMaxPx);
  const leftThickness = randInt(
    rand,
    PLATFORMS.sideThicknessMinRows,
    PLATFORMS.sideThicknessMaxRows,
  );
  const rightThickness = randInt(
    rand,
    PLATFORMS.sideThicknessMinRows,
    PLATFORMS.sideThicknessMaxRows,
  );

  fillFloatingIsland(grid, spawnX1, leftHalf, spawnRow, leftThickness, TERRAIN_CELL.GROUND);
  fillFloatingIsland(grid, spawnX2, rightHalf, spawnRow, rightThickness, TERRAIN_CELL.GROUND);

  const hasCenterIsland = rand() < PLATFORMS.threeIslandChance;
  if (hasCenterIsland) {
    const centerX = WORLD_WIDTH / 2 + randRange(
      rand,
      -PLATFORMS.centerJitterPx,
      PLATFORMS.centerJitterPx,
    );
    const centerHalf = randInt(rand, PLATFORMS.centerHalfMinPx, PLATFORMS.centerHalfMaxPx);
    const centerTopRow = clamp(
      spawnRow + randInt(rand, PLATFORMS.centerDeltaRowsMin, PLATFORMS.centerDeltaRowsMax),
      PLATFORMS.centerTopRowMin,
      PLATFORMS.centerTopRowMax,
    );
    const centerThickness = randInt(
      rand,
      PLATFORMS.centerThicknessMinRows,
      PLATFORMS.centerThicknessMaxRows,
    );
    fillFloatingIsland(
      grid,
      centerX,
      centerHalf,
      centerTopRow,
      centerThickness,
      TERRAIN_CELL.GROUND,
    );
  }

  carveSpawnZone(grid, spawnX1, spawnRow, spawnRow + leftThickness - 1);
  carveSpawnZone(grid, spawnX2, spawnRow, spawnRow + rightThickness - 1);
  return { grid, spawnRow };
}

/** Пещеры: твёрдый ROCK-свод со сталактитами над центральной зоной и пол с карманом. */
function buildCaverns(spawnX1: number, spawnX2: number, rand: RandomFn): TerrainDraft {
  const grid = createGrid();
  const spawnRow = randInt(rand, CAVERNS.spawnRowMin, CAVERNS.spawnRowMax);
  const baseY = spawnRow * CELL;
  const floorWave = {
    amp: randRange(rand, CAVERNS.floorAmpMinPx, CAVERNS.floorAmpMaxPx),
    len: randRange(rand, CAVERNS.floorWaveLenMinPx, CAVERNS.floorWaveLenMaxPx),
    phase: rand() * TAU,
  };
  const pocketCenter =
    WORLD_WIDTH / 2 + randRange(rand, -CAVERNS.pocketJitterPx, CAVERNS.pocketJitterPx);
  const pocketHalf = randRange(rand, CAVERNS.pocketHalfMinPx, CAVERNS.pocketHalfMaxPx);
  const pocketDepth =
    randInt(rand, CAVERNS.pocketDepthMinRows, CAVERNS.pocketDepthMaxRows) * CELL;

  for (let col = 0; col < COLUMNS; col += 1) {
    const x = col * CELL + CELL / 2;
    let surfaceY = baseY + floorWave.amp * Math.sin((x / floorWave.len) * TAU + floorWave.phase);
    const pocketRatio = Math.abs(x - pocketCenter) / pocketHalf;
    if (pocketRatio < 1) {
      const bowl = 1 - pocketRatio * pocketRatio;
      surfaceY += pocketDepth * Math.pow(bowl, 1.5);
    }
    const topRow = clamp(Math.round(surfaceY / CELL), SPAWN_LAYOUT.minRow, ROCK_ROW - 6);
    fillSolidTerrainColumn(grid, col, topRow);
  }

  // Свод ROCK примыкает к верху карты (y = 0) только над центральной зоной:
  // спавны и бочки остаются под открытым небом, поэтому surfaceYAt в их колонках
  // возвращает пол, а не потолок; вертикальные авиаудары в центре бьются о свод.
  const ceilingInset = randInt(
    rand,
    CAVERNS.ceilingInsetMinPx,
    CAVERNS.ceilingInsetMaxPx,
  );
  const ceilingFirstCol = Math.ceil(ceilingInset / CELL);
  const ceilingLastCol = Math.floor((WORLD_WIDTH - ceilingInset) / CELL);
  const ceilingBaseBottom = randInt(
    rand,
    CAVERNS.ceilingBottomRowMin,
    CAVERNS.ceilingBottomRowMax,
  );
  const bottomWave = {
    len: randRange(rand, 45, 75),
    phase: rand() * TAU,
  };
  const ceilingBottomAt = (x: number): number => {
    const wave = Math.round(
      CAVERNS.ceilingWaveAmpRows * Math.sin((x / bottomWave.len) * TAU + bottomWave.phase),
    );
    return Math.max(CAVERNS.ceilingMinBottomRow, ceilingBaseBottom + wave);
  };

  for (let col = ceilingFirstCol; col <= ceilingLastCol; col += 1) {
    const x = col * CELL + CELL / 2;
    const bottom = ceilingBottomAt(x);
    fillGridColumn(grid, col, 0, bottom, TERRAIN_CELL.ROCK);
  }

  // Сталактиты формируют «карманы» под сводом; всё из неразрушаемого ROCK.
  // Распределяем их по слотам, чтобы под сводом всегда были выраженные выступы.
  const stalactiteCount = randInt(
    rand,
    CAVERNS.stalactiteCountMin,
    CAVERNS.stalactiteCountMax,
  );
  const stalactiteMinX = ceilingInset + CAVERNS.stalactiteEdgeMarginPx;
  const stalactiteMaxX = WORLD_WIDTH - ceilingInset - CAVERNS.stalactiteEdgeMarginPx;
  const slotWidth = (stalactiteMaxX - stalactiteMinX) / stalactiteCount;
  for (let i = 0; i < stalactiteCount; i += 1) {
    const centerX = stalactiteMinX + slotWidth * (i + 0.25 + rand() * 0.5);
    const centerCol = clamp(
      Math.floor(centerX / CELL),
      ceilingFirstCol + 8,
      ceilingLastCol - 8,
    );
    const halfBase = randInt(
      rand,
      CAVERNS.stalactiteHalfBaseMinCols,
      CAVERNS.stalactiteHalfBaseMaxCols,
    );
    const length = randInt(
      rand,
      CAVERNS.stalactiteLengthMinRows,
      CAVERNS.stalactiteLengthMaxRows,
    );
    for (let step = 0; step < length; step += 1) {
      const taper = 1 - step / length;
      const half = Math.max(0, Math.floor(halfBase * taper));
      for (let dc = -half; dc <= half; dc += 1) {
        const targetCol = centerCol + dc;
        // Считаем низ свода именно в целевой колонке, чтобы не было щелей на стыке.
        const localBottom = ceilingBottomAt(targetCol * CELL + CELL / 2);
        setGridCell(grid, targetCol, localBottom + 1 + step, TERRAIN_CELL.ROCK);
      }
    }
  }

  carveSpawnZone(grid, spawnX1, spawnRow, ROCK_ROW - 1);
  carveSpawnZone(grid, spawnX2, spawnRow, ROCK_ROW - 1);
  return { grid, spawnRow };
}

// ---------------------------------------------------------------------------
// Честный спавн
// ---------------------------------------------------------------------------

/**
 * Детерминированно выравнивает площадку спавна и коридор перед стволом к центру:
 * очищает всё над уровнем спавна и заливает GROUND от spawnRow до fillBottomRow.
 * Вызывается после процедурного рельефа и перекрывает любые случайные препятствия.
 */
function carveSpawnZone(
  grid: Uint8Array,
  spawnX: number,
  spawnRow: number,
  fillBottomRow: number,
): void {
  const safeRow = clamp(spawnRow, SPAWN_LAYOUT.minRow, SPAWN_LAYOUT.maxRow);
  const half = SPAWN_LAYOUT.platformHalfPx;
  const dir = spawnX < WORLD_WIDTH / 2 ? 1 : -1;
  const corridorEndX = spawnX + dir * SPAWN_LAYOUT.corridorWidthPx;
  const minX = Math.min(spawnX - half, corridorEndX);
  const maxX = Math.max(spawnX + half, corridorEndX);
  const firstCol = Math.max(
    0,
    Math.floor((minX - SPAWN_LAYOUT.shelfPaddingPx) / CELL),
  );
  const lastCol = Math.min(
    COLUMNS - 1,
    Math.floor((maxX + SPAWN_LAYOUT.shelfPaddingPx) / CELL),
  );
  const bottomRow = clamp(fillBottomRow, safeRow, ACID_ROW - 1);

  for (let col = firstCol; col <= lastCol; col += 1) {
    for (let row = 0; row < safeRow; row += 1) {
      grid[row * COLUMNS + col] = TERRAIN_CELL.EMPTY;
    }
    for (let row = safeRow; row <= bottomRow; row += 1) {
      setGridCell(grid, col, row, TERRAIN_CELL.GROUND);
    }
  }
}

// ---------------------------------------------------------------------------
// Бочки
// ---------------------------------------------------------------------------

/** 3–5 бочек на верхней поверхности GROUND выше кислоты, не вплотную к спавнам. */
function placeBarrels(
  mask: TerrainMask,
  spawnP1: { x: number; y: number },
  spawnP2: { x: number; y: number },
  rand: RandomFn,
): { x: number }[] {
  const target = randInt(rand, PVP_TUNING.barrelMin, PVP_TUNING.barrelMax);
  const chosen: number[] = [];
  const farEnough = (x: number, spacing: number): boolean =>
    chosen.every((placed) => Math.abs(placed - x) >= spacing);
  const isGroundSpot = (x: number): boolean => {
    if (x < BARREL_LAYOUT.edgeMarginPx || x > WORLD_WIDTH - BARREL_LAYOUT.edgeMarginPx) {
      return false;
    }
    if (Math.abs(x - spawnP1.x) < BARREL_LAYOUT.spawnClearancePx) return false;
    if (Math.abs(x - spawnP2.x) < BARREL_LAYOUT.spawnClearancePx) return false;
    const col = Math.floor(x / CELL);
    if (col < 0 || col >= COLUMNS) return false;
    for (let row = 0; row < ACID_ROW; row += 1) {
      const cell = mask.getCell(col, row);
      if (cell === TERRAIN_CELL.EMPTY) continue;
      return (
        cell === TERRAIN_CELL.GROUND &&
        row * CELL <= TERRAIN.acidTopY - BARREL_LAYOUT.minAcidGapPx
      );
    }
    return false;
  };

  // Симметричные пары (x и WORLD_WIDTH - x), затем центр для нечётного количества.
  const pairTarget = Math.floor(target / 2);
  let pairsPlaced = 0;
  for (
    let attempt = 0;
    attempt < BARREL_LAYOUT.pairAttempts && pairsPlaced < pairTarget;
    attempt += 1
  ) {
    const left =
      BARREL_LAYOUT.edgeMarginPx +
      rand() * (WORLD_WIDTH / 2 - BARREL_LAYOUT.edgeMarginPx - 24);
    const right = WORLD_WIDTH - left;
    if (right - left < BARREL_LAYOUT.spacingPx) continue;
    if (!isGroundSpot(left) || !isGroundSpot(right)) continue;
    if (!farEnough(left, BARREL_LAYOUT.spacingPx)) continue;
    if (!farEnough(right, BARREL_LAYOUT.spacingPx)) continue;
    chosen.push(left, right);
    pairsPlaced += 1;
  }
  if (target % 2 === 1) {
    const center = WORLD_WIDTH / 2;
    if (isGroundSpot(center) && farEnough(center, BARREL_LAYOUT.spacingPx)) {
      chosen.push(center);
    }
  }

  // Детерминированный добор, если случайные пары/центр не нашли достаточно грунта.
  if (chosen.length < target) {
    const candidates: number[] = [];
    for (let col = 0; col < COLUMNS; col += 1) {
      const x = col * CELL + CELL / 2;
      if (isGroundSpot(x)) candidates.push(x);
    }
    for (const left of candidates) {
      if (chosen.length + 2 > target) break;
      if (left >= WORLD_WIDTH / 2) break;
      const right = WORLD_WIDTH - left;
      if (right - left < BARREL_LAYOUT.spacingPx) continue;
      if (!isGroundSpot(right)) continue;
      if (!farEnough(left, BARREL_LAYOUT.spacingPx)) continue;
      if (!farEnough(right, BARREL_LAYOUT.spacingPx)) continue;
      chosen.push(left, right);
    }
    const spacingPasses = [
      BARREL_LAYOUT.spacingPx,
      BARREL_LAYOUT.fallbackSpacingPx,
      12,
      4,
    ];
    for (const spacing of spacingPasses) {
      if (chosen.length >= target) break;
      for (const x of candidates) {
        if (chosen.length >= target) break;
        if (farEnough(x, spacing)) chosen.push(x);
      }
    }
  }

  chosen.sort((a, b) => a - b);
  return chosen.map((x) => ({ x }));
}

// ---------------------------------------------------------------------------
// Работа с сеткой и случайностью
// ---------------------------------------------------------------------------

function createGrid(): Uint8Array {
  return new Uint8Array(COLUMNS * ROWS);
}

/** Запись ячейки; строка кислоты (row >= ACID_ROW) всегда остаётся EMPTY. */
function setGridCell(
  grid: Uint8Array,
  col: number,
  row: number,
  cell: TerrainCell,
): void {
  if (col < 0 || col >= COLUMNS || row < 0 || row >= ACID_ROW) return;
  grid[row * COLUMNS + col] = cell;
}

function fillGridColumn(
  grid: Uint8Array,
  col: number,
  topRow: number,
  bottomRow: number,
  cell: TerrainCell,
): void {
  const top = Math.max(0, Math.floor(topRow));
  const bottom = Math.min(ACID_ROW - 1, Math.floor(bottomRow));
  for (let row = top; row <= bottom; row += 1) {
    setGridCell(grid, col, row, cell);
  }
}

/** Обычная колонка рельефа: GROUND до rockTopY, ниже — неразрушаемый ROCK. */
function fillSolidTerrainColumn(grid: Uint8Array, col: number, topRow: number): void {
  const top = clamp(Math.floor(topRow), 1, ROCK_ROW - 1);
  fillGridColumn(grid, col, top, ROCK_ROW - 1, TERRAIN_CELL.GROUND);
  fillGridColumn(grid, col, ROCK_ROW, ACID_ROW - 1, TERRAIN_CELL.ROCK);
}

/** Плавающий остров/платформа заданной толщины (без опоры до камня/кислоты). */
function fillFloatingIsland(
  grid: Uint8Array,
  centerX: number,
  halfWidthPx: number,
  topRow: number,
  thicknessRows: number,
  cell: TerrainCell,
): void {
  const firstCol = Math.max(0, Math.floor((centerX - halfWidthPx) / CELL));
  const lastCol = Math.min(COLUMNS - 1, Math.floor((centerX + halfWidthPx) / CELL));
  const bottomRow = Math.min(ACID_ROW - 1, topRow + thicknessRows - 1);
  for (let col = firstCol; col <= lastCol; col += 1) {
    fillGridColumn(grid, col, topRow, bottomRow, cell);
  }
}

function createRandom(random: () => number): RandomFn {
  return () => {
    const value = random();
    if (!Number.isFinite(value)) return 0.5;
    return clamp(value, 0, 0.999999999);
  };
}

function randRange(rand: RandomFn, min: number, max: number): number {
  return min + rand() * (max - min);
}

function randInt(rand: RandomFn, min: number, max: number): number {
  return min + Math.floor(rand() * (max - min + 1));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
