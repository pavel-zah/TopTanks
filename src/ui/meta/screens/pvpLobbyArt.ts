// Локальная геометрическая SVG-графика PvP-лобби (чистые функции без DOM и Phaser):
// живая сцена и мини-превью биома (палитра через CSS-переменные), силуэты ландшафта,
// эмблема VS и иконки плиток настроек. Строки кэшируются по id биома.

import { BIOMES, getBiomeById } from '../../../game/biomesConfig.ts';
import type { BiomeConfig } from '../../../game/biomesConfig.ts';
import type { PvpTerrainPreset } from '../../../game/pvpConfig.ts';

const SCENE_WIDTH = 1600;
const SCENE_HEIGHT = 900;

type Pt = readonly [number, number];

function fmt(value: number): string {
  return String(Math.round(value * 10) / 10);
}

function pointsAttr(points: readonly Pt[]): string {
  return points.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join(' ');
}

function poly(points: readonly Pt[], fill: string, extra = ''): string {
  return `<polygon points="${pointsAttr(points)}" fill="${fill}"${extra ? ` ${extra}` : ''}/>`;
}

function rect(
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  rx = 1,
  extra = '',
): string {
  return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}" rx="${fmt(rx)}" fill="${fill}"${extra ? ` ${extra}` : ''}/>`;
}

function ngon(cx: number, cy: number, radius: number, sides: number, rotation = 0): Pt[] {
  const out: Pt[] = [];
  const step = (Math.PI * 2) / sides;
  for (let i = 0; i < sides; i += 1) {
    const angle = rotation + i * step;
    out.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
  }
  return out;
}

function burstPts(
  cx: number,
  cy: number,
  spikes: number,
  outer: number,
  inner: number,
  rotation = 0,
): Pt[] {
  const out: Pt[] = [];
  const step = Math.PI / spikes;
  for (let i = 0; i < spikes * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = rotation + i * step;
    out.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
  }
  return out;
}

/** HEX-цвет (#rgb / #rrggbb) в строку "r, g, b" для rgba(var(--x-rgb), a). */
export function hexToRgbTriplet(hex: string): string {
  const raw = hex.trim().replace(/^#/, '');
  const full = raw.length === 3 ? raw.split('').map((ch) => ch + ch).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return '255, 255, 255';
  }
  const value = Number.parseInt(full, 16);
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

/** CSS-переменные палитры биома (--biome-*), которые читают сцена и превью. */
export function biomeCssVars(biome: BiomeConfig): Record<string, string> {
  return {
    '--biome-sky-top': biome.sky.skyTop,
    '--biome-sky-mid': biome.sky.skyMid,
    '--biome-sky-bottom': biome.sky.skyBottom,
    '--biome-horizon-glow': biome.sky.horizonGlow,
    '--biome-sun': biome.sky.sun,
    '--biome-hills-far': biome.backdrop.hillsFar,
    '--biome-hills-near': biome.backdrop.hillsNear,
    '--biome-tree': biome.backdrop.tree,
    '--biome-cloud': biome.backdrop.cloud,
    '--biome-accent': biome.backdrop.accent,
    '--biome-accent-2': biome.backdrop.accentSecondary,
    '--biome-terrain-base': biome.terrain.base,
    '--biome-terrain-patch-dark': biome.terrain.patchDark,
    '--biome-terrain-patch-light': biome.terrain.patchLight,
    '--biome-terrain-surface': biome.terrain.surface,
    '--biome-terrain-highlight': biome.terrain.highlight,
    '--biome-terrain-scorched': biome.terrain.scorched,
    '--biome-terrain-rock': biome.terrain.rock,
    '--biome-terrain-rock-light': biome.terrain.rockLight,
    '--biome-terrain-rock-dark': biome.terrain.rockDark,
    '--biome-liquid-light': biome.liquid.light,
    '--biome-liquid-main': biome.liquid.main,
    '--biome-liquid-mid': biome.liquid.mid,
    '--biome-liquid-dark': biome.liquid.dark,
    '--biome-liquid-deep': biome.liquid.deep,
  };
}

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildRidge(
  rand: () => number,
  segments: number,
  peakY: readonly [number, number],
  valleyY: readonly [number, number],
  edgeY: number,
): Pt[] {
  const points: Pt[] = [[0, edgeY]];
  const step = SCENE_WIDTH / segments;
  for (let i = 1; i < segments; i += 1) {
    const x = Math.round(i * step + (rand() - 0.5) * step * 0.32);
    const t = rand();
    const y =
      i % 2 === 1
        ? peakY[0] + t * (peakY[1] - peakY[0])
        : valleyY[0] + t * (valleyY[1] - valleyY[0]);
    points.push([x, Math.round(y)]);
  }
  points.push([SCENE_WIDTH, edgeY]);
  return points;
}

function sampleRidge(ridge: readonly Pt[], x: number): number {
  for (let i = 1; i < ridge.length; i += 1) {
    const prev = ridge[i - 1];
    const next = ridge[i];
    if (!prev || !next) {
      continue;
    }
    if (x <= next[0]) {
      const span = next[0] - prev[0];
      const t = span > 0 ? (x - prev[0]) / span : 0;
      return prev[1] + (next[1] - prev[1]) * Math.max(0, Math.min(1, t));
    }
  }
  return ridge[ridge.length - 1]?.[1] ?? 700;
}

function desertProp(x: number, y: number, kind: number): string {
  if (kind === 1) {
    return [
      poly([[x - 26, y], [x - 10, y - 72], [x + 4, y - 98], [x + 18, y - 54], [x + 30, y]], 'var(--biome-tree)', 'opacity="0.92"'),
      poly([[x + 4, y - 98], [x + 18, y - 54], [x + 30, y], [x + 2, y]], 'var(--biome-accent)', 'opacity="0.3"'),
    ].join('');
  }
  return [
    rect(x - 8, y - 68, 16, 68, 'var(--biome-tree)', 2, 'opacity="0.94"'),
    rect(x - 32, y - 48, 24, 10, 'var(--biome-tree)', 1.5, 'opacity="0.94"'),
    rect(x - 32, y - 48, 9, 28, 'var(--biome-tree)', 1.5, 'opacity="0.94"'),
    rect(x + 8, y - 56, 26, 10, 'var(--biome-tree)', 1.5, 'opacity="0.94"'),
    rect(x + 25, y - 56, 9, 24, 'var(--biome-tree)', 1.5, 'opacity="0.94"'),
    rect(x - 5, y - 60, 3, 50, 'var(--biome-accent)', 0.5, 'opacity="0.45"'),
  ].join('');
}

function graveyardProp(x: number, y: number, kind: number): string {
  if (kind === 2) {
    return [
      poly([[x - 7, y], [x - 9, y - 46], [x - 2, y - 74], [x + 4, y - 74], [x + 2, y - 42], [x + 8, y]], 'var(--biome-tree)'),
      poly([[x - 2, y - 54], [x - 26, y - 76], [x - 21, y - 82], [x + 3, y - 60]], 'var(--biome-tree)'),
      poly([[x + 2, y - 62], [x + 24, y - 84], [x + 29, y - 78], [x + 6, y - 52]], 'var(--biome-tree)'),
    ].join('');
  }
  return [
    poly([[x - 18, y], [x - 18, y - 40], [x - 10, y - 54], [x + 10, y - 54], [x + 18, y - 40], [x + 18, y]], 'var(--biome-tree)', 'opacity="0.94"'),
    rect(x - 3, y - 44, 6, 22, 'var(--biome-accent)', 0.5, 'opacity="0.5"'),
    rect(x - 9, y - 36, 18, 6, 'var(--biome-accent)', 0.5, 'opacity="0.5"'),
  ].join('');
}

function tacticalProp(x: number, y: number, kind: number): string {
  if (kind === 0) {
    return [
      rect(x - 3, y - 82, 6, 82, 'var(--biome-tree)', 1),
      poly([[x - 30, y - 104], [x + 2, y - 116], [x + 30, y - 96], [x - 2, y - 82]], 'var(--biome-tree)'),
      poly([[x - 30, y - 104], [x + 2, y - 116], [x - 6, y - 90]], 'var(--biome-accent)', 'opacity="0.65"'),
      rect(x - 16, y - 8, 32, 8, 'var(--biome-tree)', 1.5),
    ].join('');
  }
  if (kind === 1) {
    return [
      rect(x - 3, y - 44, 6, 44, 'var(--biome-tree)', 1),
      poly([[x - 24, y - 82], [x + 24, y - 82], [x, y - 42]], 'var(--biome-accent)', 'opacity="0.9"'),
      poly([[x - 9, y - 74], [x + 9, y - 74], [x, y - 58]], '#0b1220', 'opacity="0.75"'),
      rect(x - 12, y - 6, 24, 6, 'var(--biome-tree)', 1.5),
    ].join('');
  }
  return [
    rect(x - 30, y - 18, 20, 18, 'var(--biome-tree)', 1.5, 'opacity="0.92"'),
    rect(x - 8, y - 16, 20, 16, 'var(--biome-tree)', 1.5, 'opacity="0.82"'),
    rect(x + 14, y - 20, 18, 20, 'var(--biome-tree)', 1.5, 'opacity="0.92"'),
    rect(x - 26, y - 28, 18, 12, 'var(--biome-tree)', 1.5, 'opacity="0.86"'),
    rect(x + 2, y - 26, 18, 12, 'var(--biome-tree)', 1.5, 'opacity="0.86"'),
  ].join('');
}

function arcticProp(x: number, y: number, kind: number): string {
  const h = kind === 1 ? 96 : kind === 2 ? 74 : 84;
  return [
    poly([[x, y], [x - 14, y - h * 0.44], [x, y - h], [x + 14, y - h * 0.44]], 'var(--biome-accent)', 'opacity="0.85"'),
    poly([[x, y], [x, y - h], [x + 14, y - h * 0.44]], '#ffffff', 'opacity="0.28"'),
    poly([[x + 22, y], [x + 13, y - h * 0.3], [x + 22, y - h * 0.62], [x + 31, y - h * 0.3]], 'var(--biome-accent-2)', 'opacity="0.8"'),
    poly([[x - 24, y], [x - 32, y - h * 0.22], [x - 24, y - h * 0.46], [x - 16, y - h * 0.22]], 'var(--biome-accent-2)', 'opacity="0.7"'),
  ].join('');
}

function swampProp(x: number, y: number, kind: number): string {
  if (kind === 1) {
    return [
      poly([[x - 24, y], [x - 28, y - 58], [x - 19, y - 72], [x - 14, y]], 'var(--biome-tree)'),
      poly([[x - 4, y], [x - 2, y - 76], [x + 7, y - 86], [x + 6, y]], 'var(--biome-tree)'),
      poly([[x + 16, y], [x + 14, y - 50], [x + 24, y - 64], [x + 24, y]], 'var(--biome-tree)'),
      rect(x - 23, y - 72, 5, 12, 'var(--biome-accent)', 0.6, 'opacity="0.8"'),
      rect(x + 1, y - 86, 6, 13, 'var(--biome-accent)', 0.6, 'opacity="0.8"'),
    ].join('');
  }
  return [
    rect(x - 6, y - 30, 12, 30, 'var(--biome-tree)', 1.5),
    poly([[x - 30, y - 28], [x - 12, y - 56], [x + 12, y - 56], [x + 30, y - 28]], 'var(--biome-accent)', 'opacity="0.82"'),
    poly([[x - 12, y - 56], [x + 12, y - 56], [x + 30, y - 28], [x + 4, y - 28]], 'var(--biome-accent)', 'opacity="0.6"'),
    rect(x - 16, y - 42, 7, 6, '#ffffff', 0.8, 'opacity="0.55"'),
    rect(x + 2, y - 48, 6, 5, '#ffffff', 0.8, 'opacity="0.5"'),
    rect(x + 12, y - 36, 6, 5, '#ffffff', 0.8, 'opacity="0.45"'),
  ].join('');
}

function volcanoProp(x: number, y: number, kind: number): string {
  const h = kind === 1 ? 104 : kind === 0 ? 86 : 70;
  return [
    poly([[x - 22, y], [x - 4, y - h], [x + 16, y]], 'var(--biome-tree)'),
    poly([[x - 4, y - h], [x + 16, y], [x + 2, y]], 'var(--biome-accent)', 'opacity="0.5"'),
    poly([[x + 16, y], [x + 26, y - h * 0.44], [x + 34, y]], 'var(--biome-tree)', 'opacity="0.8"'),
  ].join('');
}

function jungleProp(x: number, y: number, kind: number): string {
  if (kind === 1) {
    return [
      poly([[x - 34, y], [x - 16, y - 42], [x - 4, y]], 'var(--biome-tree)'),
      poly([[x - 8, y], [x + 10, y - 58], [x + 22, y]], 'var(--biome-tree)'),
      poly([[x + 16, y], [x + 36, y - 40], [x + 44, y]], 'var(--biome-tree)'),
      poly([[x + 10, y - 58], [x + 22, y], [x + 12, y]], 'var(--biome-accent)', 'opacity="0.4"'),
    ].join('');
  }
  return [
    poly([[x - 6, y], [x - 2, y - 52], [x + 8, y - 76], [x + 14, y - 72], [x + 5, y - 48], [x + 4, y]], 'var(--biome-tree)'),
    poly([[x - 34, y - 62], [x + 10, y - 78], [x + 34, y - 58], [x + 4, y - 64]], 'var(--biome-tree)'),
    poly([[x - 30, y - 78], [x + 8, y - 90], [x + 30, y - 76], [x + 2, y - 72]], 'var(--biome-accent)', 'opacity="0.72"'),
    poly([[x - 28, y - 48], [x + 8, y - 62], [x + 30, y - 44], [x + 6, y - 50]], 'var(--biome-tree)'),
  ].join('');
}

function lunarProp(x: number, y: number, kind: number): string {
  if (kind === 0) {
    return [
      rect(x - 3, y - 96, 6, 96, 'var(--biome-tree)', 1),
      rect(x - 22, y - 84, 44, 5, 'var(--biome-tree)', 1),
      rect(x - 14, y - 68, 28, 5, 'var(--biome-tree)', 1),
      poly([[x, y - 112], [x + 8, y - 96], [x, y - 84], [x - 8, y - 96]], 'var(--biome-accent)', 'opacity="0.85"'),
      rect(x - 18, y - 8, 36, 8, 'var(--biome-tree)', 1.5),
    ].join('');
  }
  if (kind === 1) {
    return [
      rect(x - 4, y - 62, 8, 62, 'var(--biome-tree)', 1),
      poly([[x - 32, y - 98], [x + 2, y - 112], [x + 32, y - 90], [x - 2, y - 72]], 'var(--biome-tree)'),
      poly([[x - 32, y - 98], [x + 2, y - 112], [x - 4, y - 84]], 'var(--biome-accent)', 'opacity="0.7"'),
      rect(x - 16, y - 8, 32, 8, 'var(--biome-tree)', 1.5),
    ].join('');
  }
  return [
    poly([[x - 32, y], [x - 20, y - 26], [x + 4, y - 34], [x + 28, y - 18], [x + 34, y]], 'var(--biome-tree)'),
    poly([[x - 20, y - 26], [x + 4, y - 34], [x + 10, y - 14], [x - 12, y - 8]], 'var(--biome-accent)', 'opacity="0.35"'),
  ].join('');
}

function biomePropsSvg(biomeId: string, ridge: readonly Pt[]): string {
  const xs = [200, 720, 1280];
  const out: string[] = [];
  xs.forEach((x, index) => {
    const y = sampleRidge(ridge, x) + 6;
    switch (biomeId) {
      case 'desert_canyon':
        out.push(desertProp(x, y, index));
        break;
      case 'cursed_graveyard':
        out.push(graveyardProp(x, y, index));
        break;
      case 'tactical_polygon':
        out.push(tacticalProp(x, y, index));
        break;
      case 'arctic':
        out.push(arcticProp(x, y, index));
        break;
      case 'acid_swamp':
        out.push(swampProp(x, y, index));
        break;
      case 'volcano_caldera':
        out.push(volcanoProp(x, y, index));
        break;
      case 'jungle':
        out.push(jungleProp(x, y, index));
        break;
      case 'lunar_base':
        out.push(lunarProp(x, y, index));
        break;
      default:
        out.push(desertProp(x, y, index));
    }
  });
  return out.join('');
}

function buildBiomeScene(biome: BiomeConfig): string {
  const rand = createRandom(hashSeed(biome.id));
  const parts: string[] = [];

  // Геометрические облака.
  for (let i = 0; i < 3; i += 1) {
    const x = 50 + rand() * (SCENE_WIDTH - 380);
    const y = 70 + rand() * 190;
    const w = 150 + rand() * 170;
    const h = 18 + rand() * 16;
    const cloudOpacity = fmt(0.14 + rand() * 0.1);
    parts.push(
      poly(
        [
          [x + w * 0.14, y],
          [x + w * 0.58, y],
          [x + w * 0.7, y + h * 0.55],
          [x + w * 0.26, y + h * 0.55],
        ],
        'var(--biome-cloud)',
        `opacity="${cloudOpacity}"`,
      ),
      poly(
        [
          [x, y + h * 0.55],
          [x + w, y + h * 0.55],
          [x + w - h * 0.3, y + h],
          [x - h * 0.1, y + h],
        ],
        'var(--biome-cloud)',
        `opacity="${fmt(0.16 + rand() * 0.1)}"`,
      ),
    );
  }

  // Солнце/луна: гранёный восьмиугольник с ореолом.
  const sunX = 280 + rand() * 1040;
  const sunY = 152 + rand() * 74;
  parts.push(
    poly(ngon(sunX, sunY, 118, 8, Math.PI / 8), 'var(--biome-sun)', 'opacity="0.10"'),
    poly(ngon(sunX, sunY, 86, 8, Math.PI / 8), 'var(--biome-sun)', 'opacity="0.16"'),
    poly(ngon(sunX, sunY, 54, 8, Math.PI / 8), 'var(--biome-sun)', 'opacity="0.94"'),
    poly(
      [
        [sunX, sunY - 54],
        [sunX - 38, sunY - 38],
        [sunX, sunY - 10],
        [sunX + 14, sunY - 38],
      ],
      '#ffffff',
      'opacity="0.34"',
    ),
    poly(
      [
        [sunX + 54, sunY],
        [sunX + 38, sunY + 38],
        [sunX + 8, sunY + 12],
      ],
      '#000000',
      'opacity="0.12"',
    ),
  );

  // Световые лучи у горизонта (за дальними холмами).
  parts.push(
    poly(
      [
        [sunX - 96, 510],
        [sunX + 96, 510],
        [sunX + 340, 720],
        [sunX - 340, 720],
      ],
      'var(--biome-horizon-glow)',
      'opacity="0.2"',
    ),
    poly(
      [
        [sunX - 44, 510],
        [sunX + 44, 510],
        [sunX + 170, 720],
        [sunX - 170, 720],
      ],
      'var(--biome-horizon-glow)',
      'opacity="0.24"',
    ),
  );

  // Дальние холмы + грани.
  const farRidge = buildRidge(rand, 12, [350, 500], [560, 640], 610);
  parts.push(poly([[0, SCENE_HEIGHT], ...farRidge, [SCENE_WIDTH, SCENE_HEIGHT]], 'var(--biome-hills-far)'));
  for (let i = 1; i + 1 < farRidge.length; i += 2) {
    const peak = farRidge[i];
    const prev = farRidge[i - 1];
    const next = farRidge[i + 1];
    if (!peak || !prev || !next) {
      continue;
    }
    parts.push(
      poly([peak, next, [peak[0] + (next[0] - peak[0]) * 0.42, next[1]]], 'var(--biome-accent)', 'opacity="0.16"'),
      poly([peak, prev, [peak[0] + (prev[0] - peak[0]) * 0.55, prev[1]]], '#000000', 'opacity="0.10"'),
    );
  }

  // Ближние холмы + грани и силуэты-пропы.
  const nearRidge = buildRidge(rand, 10, [556, 646], [688, 736], 720);
  parts.push(poly([[0, SCENE_HEIGHT], ...nearRidge, [SCENE_WIDTH, SCENE_HEIGHT]], 'var(--biome-hills-near)'));
  for (let i = 1; i + 1 < nearRidge.length; i += 2) {
    const peak = nearRidge[i];
    const prev = nearRidge[i - 1];
    const next = nearRidge[i + 1];
    if (!peak || !prev || !next) {
      continue;
    }
    parts.push(
      poly([peak, next, [peak[0] + (next[0] - peak[0]) * 0.5, next[1]]], '#000000', 'opacity="0.16"'),
      poly([peak, prev, [peak[0] + (prev[0] - peak[0]) * 0.6, prev[1]]], 'var(--biome-accent)', 'opacity="0.1"'),
    );
  }
  parts.push(biomePropsSvg(biome.id, nearRidge));

  // Полоса земли и подсвеченная кромка.
  const groundTop = 752;
  parts.push(rect(0, groundTop, SCENE_WIDTH, SCENE_HEIGHT - groundTop, 'var(--biome-terrain-base)'));
  const groundRidge: Pt[] = [
    [0, 766],
    [140, 754],
    [320, 760],
    [520, 750],
    [760, 758],
    [980, 750],
    [1220, 762],
    [1420, 754],
    [1600, 760],
  ];
  parts.push(poly([...groundRidge, [SCENE_WIDTH, 800], [0, 800]], 'var(--biome-terrain-surface)'));
  const ridgeShifted: Pt[] = groundRidge.map(([x, y]): Pt => [x, y + 6]).reverse();
  parts.push(poly([...groundRidge, ...ridgeShifted], 'var(--biome-terrain-highlight)', 'opacity="0.85"'));
  parts.push(
    poly([[120, 762], [260, 758], [340, 792], [190, 800]], 'var(--biome-terrain-patch-light)', 'opacity="0.5"'),
    poly([[520, 802], [700, 762], [880, 768], [760, 814]], 'var(--biome-terrain-patch-dark)', 'opacity="0.55"'),
    poly([[1120, 764], [1300, 760], [1400, 794], [1200, 802]], 'var(--biome-terrain-patch-light)', 'opacity="0.42"'),
    poly([[1400, 802], [1600, 772], [1600, 832], [1480, 838]], 'var(--biome-terrain-scorched)', 'opacity="0.5"'),
  );

  // Нижняя полоса жидкости с геометрическими волнами и бликами.
  const liquidTop = 842;
  parts.push(rect(0, liquidTop, SCENE_WIDTH, SCENE_HEIGHT - liquidTop, 'var(--biome-liquid-deep)'));
  parts.push(
    poly(
      [
        [0, 852],
        [120, 844],
        [240, 854],
        [380, 845],
        [520, 855],
        [660, 846],
        [800, 856],
        [940, 845],
        [1080, 855],
        [1220, 846],
        [1360, 856],
        [1480, 846],
        [1600, 853],
        [1600, SCENE_HEIGHT],
        [0, SCENE_HEIGHT],
      ],
      'var(--biome-liquid-dark)',
    ),
    poly(
      [
        [0, 860],
        [140, 852],
        [280, 862],
        [420, 853],
        [560, 863],
        [700, 854],
        [840, 864],
        [980, 853],
        [1120, 863],
        [1260, 854],
        [1400, 864],
        [1540, 854],
        [1600, 860],
        [1600, SCENE_HEIGHT],
        [0, SCENE_HEIGHT],
      ],
      'var(--biome-liquid-main)',
    ),
    poly(
      [
        [0, 874],
        [180, 868],
        [360, 878],
        [540, 870],
        [720, 880],
        [900, 870],
        [1080, 880],
        [1260, 872],
        [1440, 880],
        [1600, 872],
        [1600, SCENE_HEIGHT],
        [0, SCENE_HEIGHT],
      ],
      'var(--biome-liquid-mid)',
      'opacity="0.75"',
    ),
    poly([[80, 866], [220, 862], [240, 866], [100, 870]], 'var(--biome-liquid-light)', 'opacity="0.8"'),
    poly([[520, 876], [680, 872], [700, 876], [540, 880]], 'var(--biome-liquid-light)', 'opacity="0.65"'),
    poly([[1020, 866], [1180, 862], [1200, 866], [1040, 870]], 'var(--biome-liquid-light)', 'opacity="0.8"'),
    poly([[1380, 878], [1520, 874], [1540, 878], [1400, 882]], 'var(--biome-liquid-light)', 'opacity="0.6"'),
  );

  return `<svg class="tt-pvp__scene-svg" viewBox="0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
}

const sceneCache = new Map<string, string>();

/** SVG-сцена биома (палитра через var(--biome-*)); неизвестный id → безопасный fallback. */
export function biomeSceneSvg(biomeId: string): string {
  const biome = getBiomeById(biomeId) ?? BIOMES[0];
  if (!biome) {
    return '';
  }
  const cached = sceneCache.get(biome.id);
  if (cached !== undefined) {
    return cached;
  }
  const markup = buildBiomeScene(biome);
  sceneCache.set(biome.id, markup);
  return markup;
}

// --- Иконки плиток и кнопок -------------------------------------------------

export const LOBBY_ICON_NAMES = [
  'chevron-left',
  'chevron-right',
  'dice',
  'lock-open',
  'shield',
  'burst',
  'canister',
  'double-armor',
  'one-hp',
  'wind',
  'acid',
  'knockback',
  'crate-rain',
  'bo1',
  'bo3',
  'bo5',
  'timer-off',
  'timer-20',
  'timer-30',
  'balance',
  'upgrade',
  'medkit',
  'super-weapon',
  'utility',
  'mimic',
] as const;

export type LobbyIconName = (typeof LOBBY_ICON_NAMES)[number];

const SHIELD_OUTER: readonly Pt[] = [
  [16, 2.6],
  [27, 6.6],
  [27, 15.6],
  [23.2, 22.8],
  [16, 29.2],
  [8.8, 22.8],
  [5, 15.6],
  [5, 6.6],
];
const SHIELD_INNER: readonly Pt[] = [
  [16, 4.6],
  [25, 7.8],
  [25, 15.2],
  [21.8, 21.4],
  [16, 26.6],
  [10.2, 21.4],
  [7, 15.2],
  [7, 7.8],
];
const SHIELD_LEFT: readonly Pt[] = [
  [16, 4.6],
  [7, 7.8],
  [7, 15.2],
  [10.2, 21.4],
  [16, 26.6],
];
const SHIELD_HIGHLIGHT: readonly Pt[] = [
  [16, 4.6],
  [7, 7.8],
  [7, 11.8],
  [16, 9.4],
];

function flagIcon(pips: number): string {
  const pipWidth = 3;
  const gap = 1.4;
  const total = pips * pipWidth + (pips - 1) * gap;
  const startX = 17.4 - total / 2;
  const pipMarkup: string[] = [];
  for (let i = 0; i < pips; i += 1) {
    pipMarkup.push(rect(startX + i * (pipWidth + gap), 8.1, pipWidth, 3, '#ffffff', 0.7));
  }
  return [
    rect(7.4, 4.2, 2.6, 23.8, '#cbd5e1', 0.8),
    rect(4.6, 26.4, 10.6, 2.4, '#64748b', 0.8),
    poly([[10, 4.8], [27.6, 4.8], [23.6, 9.8], [27.6, 14.8], [10, 14.8]], '#38bdf8'),
    poly([[23.6, 9.8], [27.6, 14.8], [10, 14.8], [10, 12.4]], '#0369a1', 'opacity="0.6"'),
    poly([[10, 4.8], [27.6, 4.8], [26.2, 6.7], [10, 6.7]], '#ffffff', 'opacity="0.3"'),
    ...pipMarkup,
  ].join('');
}

function hourglass(glass: string, topSand: string, bottomSand: string, extra = ''): string {
  return [
    rect(7.6, 3.8, 16.8, 2.8, '#e2e8f0', 0.8),
    rect(7.6, 25.4, 16.8, 2.8, '#e2e8f0', 0.8),
    poly([[10.6, 6.8], [21.4, 6.8], [16, 15.8]], glass),
    poly([[16, 16.2], [21.4, 25.2], [10.6, 25.2]], glass),
    topSand,
    bottomSand,
    poly([[11.6, 7.8], [13.2, 7.8], [15, 11.8], [14.2, 11.8]], '#ffffff', 'opacity="0.35"'),
    extra,
  ].join('');
}

const ICON_BODIES: Readonly<Record<LobbyIconName, { viewBox: string; body: string }>> = {
  'chevron-left': {
    viewBox: '0 0 24 24',
    body: [
      poly([[16.6, 3.6], [12.2, 3.6], [3.6, 12], [12.2, 20.4], [16.6, 20.4], [8, 12]], 'currentColor'),
      poly([[15.2, 4.8], [12.8, 4.8], [9.1, 8.5], [10.5, 9.9]], '#ffffff', 'opacity="0.3"'),
      poly([[10.5, 14.1], [9.1, 15.5], [12.8, 19.2], [15.2, 19.2]], '#000000', 'opacity="0.2"'),
    ].join(''),
  },
  'chevron-right': {
    viewBox: '0 0 24 24',
    body: [
      poly([[7.4, 3.6], [11.8, 3.6], [20.4, 12], [11.8, 20.4], [7.4, 20.4], [16, 12]], 'currentColor'),
      poly([[8.8, 4.8], [11.2, 4.8], [14.9, 8.5], [13.5, 9.9]], '#ffffff', 'opacity="0.3"'),
      poly([[13.5, 14.1], [14.9, 15.5], [11.2, 19.2], [8.8, 19.2]], '#000000', 'opacity="0.2"'),
    ].join(''),
  },
  dice: {
    viewBox: '0 0 32 32',
    body: [
      poly([[5.2, 9], [10.8, 4], [29.6, 4], [24.8, 9]], '#e2e8f0'),
      poly([[24.8, 9], [29.6, 4], [29.6, 23.2], [24.8, 28.4]], '#64748b'),
      rect(5, 9, 20.2, 19.4, '#0f172a', 2.6),
      rect(6.4, 10.4, 17.4, 16.6, '#f8fafc', 1.8),
      poly([[6.4, 10.4], [10.4, 10.4], [6.4, 17.6]], '#cbd5e1', 'opacity="0.75"'),
      rect(12.8, 5.6, 2.6, 2.2, '#0f172a', 0.7),
      rect(20.6, 5.6, 2.6, 2.2, '#0f172a', 0.7),
      rect(9, 13, 3, 3, '#0f172a', 0.8),
      rect(18.2, 13, 3, 3, '#0f172a', 0.8),
      rect(13.6, 17, 3.2, 3.2, '#ef4444', 0.8),
      rect(9, 21, 3, 3, '#0f172a', 0.8),
      rect(18.2, 21, 3, 3, '#0f172a', 0.8),
      rect(10.2, 11.6, 4.6, 0.9, '#ffffff', 0.3, 'opacity="0.9"'),
    ].join(''),
  },
  'lock-open': {
    viewBox: '0 0 32 32',
    body: [
      poly(
        [
          [10, 15],
          [10, 9.4],
          [11.8, 6.8],
          [15, 5.4],
          [19, 6.2],
          [21.4, 9],
          [21.4, 11.4],
          [18.6, 11.4],
          [18.6, 9.8],
          [17.2, 8.4],
          [14.8, 8],
          [13, 9],
          [12.8, 10.2],
          [12.8, 15],
        ],
        '#cbd5e1',
      ),
      rect(7, 14.4, 18, 13.4, '#0f172a', 2.6),
      rect(8.2, 15.6, 15.6, 11, '#fbbf24', 1.8),
      poly([[8.2, 15.6], [13, 15.6], [8.2, 23.8]], '#fde68a'),
      rect(14.4, 18.6, 3.2, 3.2, '#0f172a', 0.7),
      rect(15.2, 21, 1.6, 3.2, '#0f172a', 0.5),
      rect(9.4, 16.6, 4.8, 0.9, '#fff7c2', 0.3),
    ].join(''),
  },
  shield: {
    viewBox: '0 0 32 32',
    body: [
      poly(SHIELD_OUTER, '#0f2a6b'),
      poly(SHIELD_INNER, '#2563eb'),
      poly(SHIELD_LEFT, '#3b82f6'),
      poly(SHIELD_HIGHLIGHT, '#93c5fd', 'opacity="0.85"'),
      poly([[16, 9.4], [21.4, 11.2], [24.2, 10.2], [25, 7.8]], '#60a5fa', 'opacity="0.8"'),
      poly([[16, 9.4], [18.8, 15.6], [16, 22.2], [13.2, 15.6]], '#bfdbfe'),
      poly([[16, 11.2], [17.2, 15.4], [16, 18.8]], '#ffffff', 'opacity="0.85"'),
    ].join(''),
  },
  burst: {
    viewBox: '0 0 32 32',
    body: [
      poly(burstPts(16, 16.4, 10, 14.6, 7, -Math.PI / 2 + 0.2), '#7c2d12'),
      poly(burstPts(16, 16, 10, 13.2, 6.4, -Math.PI / 2 + 0.2), '#ea580c'),
      poly(burstPts(16, 16, 10, 10.6, 5.2, -Math.PI / 2 + 0.2), '#f97316'),
      poly(burstPts(16, 16, 8, 7.2, 3.6, -Math.PI / 2 + 0.35), '#fbbf24'),
      poly(burstPts(16, 16, 6, 4.2, 2.2, -Math.PI / 2 + 0.5), '#fff7ed'),
      poly([[8.4, 10.2], [11.6, 6.4], [14, 5.6], [11.2, 9.8]], '#ffffff', 'opacity="0.5"'),
    ].join(''),
  },
  canister: {
    viewBox: '0 0 32 32',
    body: [
      poly([[10.6, 5.6], [16.8, 5.6], [16.8, 10.4], [14.4, 10.4], [14.4, 7.8], [13, 7.8], [13, 10.4], [10.6, 10.4]], '#7f1d1d'),
      rect(4.8, 9.6, 22.4, 18, '#7f1d1d', 2.4),
      rect(6.2, 11, 19.6, 15.2, '#dc2626', 1.6),
      poly([[6.2, 11], [11.8, 11], [10, 26.2], [6.2, 26.2]], '#ef4444'),
      poly([[21.4, 11], [25.8, 11], [25.8, 26.2], [21.4, 26.2]], '#991b1b'),
      rect(6.2, 14, 19.6, 2.6, '#fbbf24', 0.6),
      rect(6.2, 21, 19.6, 2.6, '#fbbf24', 0.6),
      rect(8.4, 11.8, 2.4, 12.8, '#ffffff', 0.5, 'opacity="0.25"'),
      poly([[18, 17.6], [20.6, 20], [18, 23], [15.4, 20]], '#fde047'),
    ].join(''),
  },
  'double-armor': {
    viewBox: '0 0 32 32',
    body: [
      `<g transform="translate(10 0.8) scale(0.7)">${poly(SHIELD_OUTER, '#155e75')}${poly(SHIELD_INNER, '#0891b2')}${poly(SHIELD_LEFT, '#22d3ee')}${poly(SHIELD_HIGHLIGHT, '#a5f3fc', 'opacity="0.8"')}</g>`,
      poly(SHIELD_OUTER, '#0c4a6e'),
      poly(SHIELD_INNER, '#0ea5e9'),
      poly(SHIELD_LEFT, '#38bdf8'),
      poly(SHIELD_HIGHLIGHT, '#bae6fd', 'opacity="0.9"'),
      poly([[16, 10.6], [20.6, 12.6], [20.6, 17.6], [18.4, 21.6], [16, 24.6], [13.6, 21.6], [11.4, 17.6], [11.4, 12.6]], '#075985', 'opacity="0.55"'),
      rect(15, 12.4, 2, 9.4, '#e0f2fe', 0.6),
      rect(11.8, 16.1, 8.4, 2, '#e0f2fe', 0.6),
    ].join(''),
  },
  'one-hp': {
    viewBox: '0 0 32 32',
    body: [
      poly(SHIELD_OUTER, '#450a0a'),
      poly(SHIELD_INNER, '#b91c1c'),
      poly(SHIELD_LEFT, '#ef4444'),
      poly(SHIELD_HIGHLIGHT, '#fca5a5', 'opacity="0.8"'),
      poly(
        [
          [17.2, 4.2],
          [14.6, 11],
          [18.2, 14.2],
          [13.4, 19.2],
          [16.2, 26.8],
          [15, 26.4],
          [11.8, 19.4],
          [16.2, 14.6],
          [12.8, 11.4],
          [15.4, 4.8],
        ],
        '#0f172a',
      ),
      poly([[21.4, 12.6], [24.4, 11], [23.2, 14.6]], '#fca5a5'),
      poly([[6.8, 8.4], [9.6, 7.2], [8.6, 10.4]], '#fecaca', 'opacity="0.85"'),
    ].join(''),
  },
  wind: {
    viewBox: '0 0 32 32',
    body: [
      rect(4, 9, 17, 3, '#22d3ee', 0.6),
      poly([[21, 7.6], [28, 10.5], [21, 13.4], [22.6, 10.5]], '#22d3ee'),
      rect(2.4, 15, 22, 3, '#67e8f9', 0.6),
      poly([[24.4, 13.6], [30, 16.5], [24.4, 19.4], [26, 16.5]], '#67e8f9'),
      rect(7, 21, 13, 3, '#a5f3fc', 0.6),
      poly([[20, 19.6], [25.4, 22.5], [20, 25.4], [21.6, 22.5]], '#a5f3fc'),
      rect(4, 11, 16, 1, '#0e7490', 0.3, 'opacity="0.6"'),
      rect(2.4, 17, 21, 1, '#0e7490', 0.3, 'opacity="0.5"'),
    ].join(''),
  },
  acid: {
    viewBox: '0 0 32 32',
    body: [
      poly([[4, 21], [28, 21], [28, 28], [22, 26.4], [16, 29], [9, 26.6], [4, 28.4]], '#3f6212'),
      poly([[4, 24], [10, 22.4], [16, 25], [22, 22.6], [28, 24.6], [28, 28], [22, 26.4], [16, 29], [9, 26.6], [4, 28.4]], '#84cc16'),
      poly([[6.4, 23.4], [11, 22.4], [14.6, 24], [9.4, 24.4]], '#d9f99d', 'opacity="0.85"'),
      poly([[16, 3], [24.4, 13], [19.4, 13], [19.4, 19.4], [12.6, 19.4], [12.6, 13], [7.6, 13]], '#a3e635'),
      poly([[16, 5.4], [21.4, 12], [17.6, 12], [16, 9.4]], '#ecfccb', 'opacity="0.8"'),
      poly([[19, 13.4], [23.4, 13.4], [19, 18.2]], '#4d7c0f', 'opacity="0.7"'),
    ].join(''),
  },
  knockback: {
    viewBox: '0 0 32 32',
    body: [
      poly(burstPts(8.4, 16, 8, 6.4, 3, 0.4), '#b45309'),
      poly([[11.6, 12], [16.4, 12], [16.4, 8.6], [23.6, 16], [16.4, 23.4], [16.4, 20], [11.6, 20]], '#fb923c'),
      poly([[13, 13.6], [16.4, 13.6], [16.4, 11.2], [21.2, 16], [18.4, 18.8], [16.4, 16], [13, 16]], '#fdba74', 'opacity="0.8"'),
      rect(18, 5.6, 10, 2.6, '#fdba74', 0.5, 'opacity="0.9"'),
      poly([[28, 4], [31, 6.9], [28, 9.8]], '#fdba74'),
      rect(20, 23.4, 8, 2.6, '#fdba74', 0.5, 'opacity="0.85"'),
      poly([[28, 21.8], [31, 24.7], [28, 27.6]], '#fdba74'),
    ].join(''),
  },
  'crate-rain': {
    viewBox: '0 0 32 32',
    body: [
      poly([[6.4, 3], [10.6, 3], [12.4, 6.6], [8.4, 6.6]], '#fde047'),
      poly([[13.4, 2.6], [17.6, 2.6], [19.4, 6.2], [15.4, 6.2]], '#fbbf24'),
      poly([[20.4, 3], [24.6, 3], [26.4, 6.6], [22.4, 6.6]], '#fde047'),
      poly([[8, 13], [12.4, 9.4], [28.4, 9.4], [24, 13]], '#fbbf24'),
      poly([[24, 13], [28.4, 9.4], [28.4, 23.4], [24, 28]], '#b45309'),
      rect(8, 13, 16, 15, '#d97706', 1.6),
      poly([[8, 13], [24, 13], [24, 16.4], [8, 16.4]], '#f59e0b'),
      rect(11, 16.4, 2.4, 11.2, '#fde68a', 0.5),
      rect(18.6, 16.4, 2.4, 11.2, '#fde68a', 0.5),
      poly([[13.6, 19.4], [18.4, 19.4], [16, 23.4]], '#fef3c7'),
      poly([[8, 13], [12.4, 9.4], [28.4, 9.4], [27.2, 10.8], [13.2, 10.8], [9.6, 13]], '#ffffff', 'opacity="0.35"'),
    ].join(''),
  },
  bo1: { viewBox: '0 0 32 32', body: flagIcon(1) },
  bo3: { viewBox: '0 0 32 32', body: flagIcon(2) },
  bo5: { viewBox: '0 0 32 32', body: flagIcon(3) },
  'timer-off': {
    viewBox: '0 0 32 32',
    body: hourglass(
      '#64748b',
      poly([[13, 8.4], [19, 8.4], [16, 12.2]], '#94a3b8'),
      poly([[16, 20.8], [18.4, 24.4], [13.6, 24.4]], '#94a3b8'),
      poly([[5.4, 4.6], [8.8, 4.6], [26.6, 26.6], [23.2, 26.6]], '#ef4444'),
    ),
  },
  'timer-20': {
    viewBox: '0 0 32 32',
    body: hourglass(
      '#38bdf8',
      poly([[11.8, 8.2], [20.2, 8.2], [16, 13.2]], '#fde047'),
      poly([[16, 20.2], [19.2, 24.6], [12.8, 24.6]], '#fbbf24'),
    ),
  },
  'timer-30': {
    viewBox: '0 0 32 32',
    body: hourglass(
      '#38bdf8',
      poly([[11, 7.4], [21, 7.4], [16, 14.2]], '#fde047'),
      poly([[16, 19.2], [20, 24.6], [12, 24.6]], '#fbbf24'),
      poly([[25.4, 4.6], [29, 8.2], [25.4, 11.8], [21.8, 8.2]], '#fbbf24'),
    ),
  },
  balance: {
    viewBox: '0 0 32 32',
    body: [
      rect(15, 5, 2.2, 21, '#cbd5e1', 0.6),
      rect(5, 8.6, 22, 2.4, '#e2e8f0', 0.7),
      rect(9, 25.6, 14, 2.6, '#94a3b8', 0.8),
      poly([[6.4, 11], [12.4, 11], [9.4, 18.6]], '#38bdf8'),
      poly([[7.8, 12.2], [11, 12.2], [9.4, 16]], '#bae6fd', 'opacity="0.8"'),
      poly([[19.6, 11], [25.6, 11], [22.6, 18.6]], '#2dd4bf'),
      poly([[21, 12.2], [24.2, 12.2], [22.6, 16]], '#99f6e4', 'opacity="0.8"'),
      rect(8.8, 11, 1.2, 1.6, '#94a3b8', 0.3),
      rect(22, 11, 1.2, 1.6, '#94a3b8', 0.3),
      poly([[16, 2.8], [18.4, 5.6], [16, 8.4], [13.6, 5.6]], '#fbbf24'),
    ].join(''),
  },
  upgrade: {
    viewBox: '0 0 32 32',
    body: [
      rect(4.6, 20, 5.6, 7.6, '#64748b', 0.9),
      rect(11.4, 16, 5.6, 11.6, '#94a3b8', 0.9),
      rect(18.2, 12, 5.6, 15.6, '#cbd5e1', 0.9),
      rect(5.4, 20.8, 1.4, 6, '#94a3b8', 0.3),
      rect(12.2, 16.8, 1.4, 10, '#cbd5e1', 0.3),
      rect(19, 12.8, 1.4, 14, '#f1f5f9', 0.3),
      poly([[25.6, 3], [30.4, 9.6], [27.4, 9.6], [27.4, 15.4], [23.8, 15.4], [23.8, 9.6], [20.8, 9.6]], '#fb923c'),
      poly([[25.6, 5], [28.2, 8.4], [26.4, 8.4], [25.6, 7.2]], '#fdba74'),
    ].join(''),
  },
  medkit: {
    viewBox: '0 0 32 32',
    body: [
      rect(11.6, 5, 8.8, 5.8, '#94a3b8', 1.6),
      rect(13.6, 6.8, 4.8, 2.2, '#0f1a2e', 0.6),
      rect(5, 9.6, 22, 16.4, '#0f172a', 2.4),
      rect(6.4, 11, 19.2, 13.6, '#f8fafc', 1.6),
      poly([[6.4, 11], [12.2, 11], [10.4, 24.6], [6.4, 24.6]], '#e2e8f0'),
      rect(14.2, 13, 3.6, 10, '#ef4444', 0.8),
      rect(10.8, 16.2, 10.4, 3.6, '#ef4444', 0.8),
      rect(15.4, 13.8, 1.2, 4, '#fca5a5', 0.3),
    ].join(''),
  },
  'super-weapon': {
    viewBox: '0 0 32 32',
    body: [
      poly([[8.4, 18.6], [4.4, 24.8], [4.4, 28.4], [10.2, 24.2]], '#b91c1c'),
      poly([[23.6, 18.6], [27.6, 24.8], [27.6, 28.4], [21.8, 24.2]], '#7f1d1d'),
      poly([[8.8, 20.6], [6.4, 24.6], [10.2, 23]], '#f87171'),
      poly([[16, 4.4], [19, 8.4], [20.8, 12.6], [20.8, 22.8], [16, 22.8]], '#94a3b8'),
      poly([[16, 4.4], [13, 8.4], [11.2, 12.6], [11.2, 22.8], [16, 22.8]], '#f8fafc'),
      poly([[16, 2.6], [19.4, 6.8], [12.6, 6.8]], '#ef4444'),
      poly([[16, 3.6], [17.8, 6], [16, 6]], '#fca5a5'),
      rect(10.4, 13.2, 11.2, 2.6, '#f59e0b', 0.6),
      rect(10.4, 17, 11.2, 2.2, '#0ea5e9', 0.6),
      rect(13.4, 17.8, 1.8, 1.6, '#bae6fd', 0.4),
      poly([[12.4, 24.8], [19.6, 24.8], [18, 28.4], [16, 30.6], [14, 28.4]], '#f97316'),
      poly([[14.6, 25.2], [17.4, 25.2], [16.6, 28], [16, 29], [15.4, 28]], '#fde047'),
    ].join(''),
  },
  utility: {
    viewBox: '0 0 32 32',
    body: [
      rect(4, 4, 24, 24, '#0c4a6e', 3),
      rect(5.6, 5.6, 20.8, 20.8, '#0e7490', 2),
      poly([[5.6, 5.6], [14, 5.6], [8.6, 11.8], [5.6, 11.8]], '#38bdf8', 'opacity="0.85"'),
      poly([[5.6, 24.8], [5.6, 16.4], [9.2, 20.2]], '#075985'),
      poly([[18.4, 6], [9.6, 17.4], [14.8, 17.4], [12.2, 26], [22.4, 13.8], [17, 13.8]], '#fbbf24'),
      poly([[17.4, 7.6], [13.4, 14.6], [15.4, 14.6], [13.4, 20.4]], '#fef3c7'),
      rect(6.8, 6.8, 1.8, 1.8, '#7dd3fc', 0.4),
      rect(23.4, 23.4, 1.8, 1.8, '#7dd3fc', 0.4),
    ].join(''),
  },
  mimic: {
    viewBox: '0 0 32 32',
    body: [
      poly([[16, 1.8], [18.4, 4.6], [16, 7.4], [13.6, 4.6]], '#fecdd3'),
      poly([[5, 10], [9.4, 6.4], [27, 6.4], [22.6, 10]], '#9f1239'),
      poly([[22.6, 10], [27, 6.4], [27, 21.8], [22.6, 25.4]], '#881337'),
      rect(5, 10, 22, 17, '#4c0519', 2.2),
      rect(6.4, 11.4, 19.2, 14.2, '#e11d48', 1.6),
      poly([[6.4, 11.4], [22.6, 11.4], [22.6, 14.6], [6.4, 14.6]], '#fb7185'),
      rect(9.4, 15.4, 4.6, 4, '#0f172a', 0.8),
      rect(18, 15.4, 4.6, 4, '#0f172a', 0.8),
      rect(10.6, 16.6, 2.2, 1.8, '#ffffff', 0.5),
      rect(19.2, 16.6, 2.2, 1.8, '#ffffff', 0.5),
      rect(7.6, 20.8, 16.8, 4.6, '#4c0519', 0.6),
      poly([[9, 21], [11.6, 21], [10.3, 24]], '#ffffff'),
      poly([[12.4, 21], [15, 21], [13.7, 24]], '#ffffff'),
      poly([[15.8, 21], [18.4, 21], [17.1, 24]], '#ffffff'),
      poly([[19.2, 21], [21.8, 21], [20.5, 24]], '#ffffff'),
    ].join(''),
  },
};

/** Полная разметка SVG-иконки лобби (размер задаётся CSS). */
export function lobbyIconSvg(name: LobbyIconName): string {
  const def = ICON_BODIES[name];
  return `<svg class="tt-pvp-icon" viewBox="${def.viewBox}" aria-hidden="true" focusable="false">${def.body}</svg>`;
}

// --- Силуэты ландшафта (плитки Холмы/Каньон/Платформы/Пещеры) ---------------

const TERRAIN_ART_BODIES: Readonly<Record<PvpTerrainPreset, string>> = {
  hills: [
    poly([[0, 54], [12, 34], [42, 30], [60, 37], [78, 30], [108, 34], [120, 54]], '#334155'),
    poly([[9, 54], [29, 13], [32, 54]], '#94a3b8'),
    poly([[29, 13], [51, 54], [32, 54]], '#475569'),
    poly([[29, 13], [22, 27], [27, 24], [29, 20], [33, 24], [37, 27]], '#a3e635'),
    poly([[19, 52], [27, 30], [31, 41], [36, 52]], '#cbd5e1', 'opacity="0.45"'),
    poly([[70, 54], [90, 15], [93, 54]], '#94a3b8'),
    poly([[90, 15], [112, 54], [93, 54]], '#334155'),
    poly([[90, 15], [83, 29], [88, 26], [90, 22], [94, 26], [98, 29]], '#a3e635'),
    poly([[80, 52], [88, 32], [92, 42], [97, 52]], '#cbd5e1', 'opacity="0.4"'),
  ].join(''),
  canyon: [
    rect(30, 12, 60, 42, '#0b1220', 1.2),
    poly([[44, 54], [48, 38], [72, 38], [76, 54]], '#0c4a6e'),
    poly([[47, 54], [50, 42], [70, 42], [73, 54]], '#38bdf8'),
    poly([[52, 44], [66, 44], [68, 47], [50, 47]], '#bae6fd', 'opacity="0.75"'),
    poly([[2, 54], [6, 12], [36, 12], [40, 54]], '#475569'),
    poly([[6, 12], [21, 12], [17, 54], [2, 54]], '#94a3b8'),
    poly([[21, 12], [36, 12], [40, 54], [33, 54]], '#334155'),
    rect(5, 11, 32, 5, '#a3e635', 0.8),
    poly([[80, 54], [84, 12], [114, 12], [118, 54]], '#475569'),
    poly([[84, 12], [99, 12], [95, 54], [80, 54]], '#64748b'),
    poly([[99, 12], [114, 12], [118, 54], [112, 54]], '#334155'),
    rect(83, 11, 32, 5, '#a3e635', 0.8),
    poly([[34, 18], [86, 18], [89, 23], [31, 23]], '#f59e0b'),
    poly([[34, 18], [86, 18], [88, 20.4], [33, 20.4]], '#fde047'),
    rect(44, 14, 2, 11, '#92400e', 0.4),
    rect(59, 13, 2, 13, '#92400e', 0.4),
    rect(73, 14, 2, 11, '#92400e', 0.4),
  ].join(''),
  platforms: [
    rect(2, 46, 116, 10, '#0c4a6e', 1.4),
    poly([[4, 47], [116, 47], [112, 52], [8, 52]], '#38bdf8'),
    poly([[16, 48.4], [42, 48.4], [38, 50.4], [12, 50.4]], '#bae6fd', 'opacity="0.8"'),
    poly([[66, 49], [98, 49], [94, 51], [62, 51]], '#bae6fd', 'opacity="0.65"'),
    poly([[8, 30], [40, 30], [33, 40], [14, 40]], '#475569'),
    poly([[8, 30], [40, 30], [37, 34], [11, 34]], '#94a3b8'),
    rect(8, 26.6, 32, 4.6, '#4ade80', 0.9),
    rect(8, 26.6, 32, 1.6, '#a3e635', 0.6),
    poly([[42, 15], [78, 15], [71, 26], [48, 26]], '#475569'),
    poly([[42, 15], [78, 15], [74, 19], [46, 19]], '#64748b'),
    rect(42, 11.6, 36, 4.6, '#4ade80', 0.9),
    rect(42, 11.6, 36, 1.6, '#a3e635', 0.6),
    poly([[80, 32], [112, 32], [106, 41], [86, 41]], '#475569'),
    poly([[80, 32], [112, 32], [108, 36], [83, 36]], '#64748b'),
    rect(80, 28.6, 32, 4.6, '#4ade80', 0.9),
    rect(80, 28.6, 32, 1.6, '#a3e635', 0.6),
    poly([[48, 42], [53, 42], [50.5, 47]], '#334155'),
    poly([[68, 42], [73, 42], [70.5, 47]], '#334155'),
  ].join(''),
  caverns: [
    rect(2, 4, 116, 52, '#475569', 2),
    poly([[14, 54], [18, 30], [30, 18], [48, 11], [72, 11], [90, 18], [102, 30], [106, 54]], '#0b1220'),
    poly([[16, 54], [20, 44], [100, 44], [104, 54]], '#1e293b'),
    poly([[2, 4], [34, 4], [22, 14], [2, 22]], '#64748b'),
    poly([[118, 4], [86, 4], [98, 14], [118, 22]], '#334155'),
    poly([[34, 20], [39, 34], [43, 22]], '#94a3b8'),
    poly([[48, 12], [53, 31], [58, 12]], '#cbd5e1'),
    poly([[64, 13], [69, 35], [74, 13]], '#94a3b8'),
    poly([[80, 18], [85, 31], [89, 20]], '#64748b'),
    poly([[22, 54], [27, 40], [32, 54]], '#64748b'),
    poly([[88, 54], [93, 39], [98, 54]], '#64748b'),
    poly([[56, 47], [60, 37], [64, 47], [60, 53]], '#22d3ee'),
    poly([[60, 37], [64, 47], [60, 53]], '#0e7490'),
    poly([[57.6, 44], [59.6, 39], [59.6, 43]], '#a5f3fc'),
  ].join(''),
};

/** Геометрический силуэт типа ландшафта для плитки. */
export function terrainArtSvg(preset: PvpTerrainPreset): string {
  return `<svg class="tt-pvp__terrain-svg" viewBox="0 0 120 60" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">${TERRAIN_ART_BODIES[preset]}</svg>`;
}

// --- Эмблема VS -------------------------------------------------------------

/** Щит-раскол с синей/красной половинами и молнией (цвета — var(--pvp-p1/p2)). */
export function vsBadgeSvg(): string {
  const parts = [
    poly([[48, 2], [90, 17], [90, 62], [73, 94], [48, 126], [23, 94], [6, 62], [6, 17]], '#0b1220'),
    // Синяя половина с рваным краем раскола.
    poly(
      [
        [48, 8],
        [14, 21],
        [14, 61],
        [26, 89],
        [48, 120],
        [43, 96],
        [50, 82],
        [43, 64],
        [49, 48],
        [44, 33],
        [52, 21],
      ],
      'var(--pvp-p1)',
    ),
    // Красная половина с ответным краем раскола.
    poly(
      [
        [48, 8],
        [53, 21],
        [50, 33],
        [55, 48],
        [50, 64],
        [57, 82],
        [52, 96],
        [48, 120],
        [70, 89],
        [82, 61],
        [82, 21],
      ],
      'var(--pvp-p2)',
    ),
    poly([[48, 8], [14, 21], [14, 33], [48, 22]], '#ffffff', 'opacity="0.28"'),
    poly([[48, 8], [82, 21], [82, 33], [48, 22]], '#ffffff', 'opacity="0.2"'),
    poly([[14, 52], [24, 56], [34, 82], [26, 89], [14, 61]], '#000000', 'opacity="0.18"'),
    poly([[82, 52], [72, 56], [62, 82], [70, 89], [82, 61]], '#000000', 'opacity="0.18"'),
    // Тёмная плита под надпись VS и её верхняя грань.
    poly(
      [
        [48, 24],
        [72, 33],
        [72, 58],
        [62, 80],
        [48, 100],
        [34, 80],
        [24, 58],
        [24, 33],
      ],
      '#0a1020',
      'opacity="0.92"',
    ),
    poly([[48, 27], [31, 34.5], [31, 40], [48, 33]], '#ffffff', 'opacity="0.16"'),
    poly([[48, 27], [69, 34.5], [69, 39], [48, 33]], '#000000', 'opacity="0.2"'),
    // Молниевые искры в разломе над и под плитой.
    poly([[48, 9], [53, 17], [48, 23], [43, 17]], '#ffffff', 'opacity="0.9"'),
    poly([[48, 101], [53, 109], [48, 119], [43, 109]], '#ffffff', 'opacity="0.82"'),
    poly([[14, 22], [26, 34], [22, 44], [14, 34]], '#ffffff', 'opacity="0.16"'),
    poly([[82, 22], [70, 34], [74, 44], [82, 34]], '#000000', 'opacity="0.14"'),
  ];
  return `<svg class="tt-pvp__vs-svg" viewBox="0 0 96 128" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
}
