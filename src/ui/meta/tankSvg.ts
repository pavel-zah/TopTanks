// Inline-SVG силуэты 5 танков мета-игры (Tank Stars style) и 4 скина (Спринт L4).
// Без внешних ассетов: объём рисуется градиентами, гранями и бликами, id уникальны на вызов.
// Для 2.5D-рига Ангара (src/ui/TankDisplayRig.ts) каждый танк разбит на слои:
// shadow / tracks / hull / turretBack / barrel / turretFront; tankSvg собирает их обратно.

import { tr } from '../../i18n.ts';
import { getTankConfig } from '../../meta/config/tanks.ts';
import { getSkinDef } from '../../meta/lootConfig.ts';
import { TANK_IDS, type SkinId, type TankId } from '../../meta/types.ts';

export type TankSkinId = SkinId;

export interface TankSvgOptions {
  width?: number;
  height?: number;
  /** Обратная совместимость: true → скин 'golden', если skin не задан. */
  golden?: boolean;
  /** Выбранный скин танка (приоритетнее golden). */
  skin?: SkinId;
  className?: string;
}

interface TankPalette {
  light: string;
  main: string;
  dark: string;
  deep: string;
  highlight: string;
  accent: string;
  accentDark: string;
  metalLight: string;
  metal: string;
  metalDark: string;
  trackLight: string;
  track: string;
  trackDark: string;
  glow: string;
}

/** Слои рига танка. */
export type TankLayerKey = 'shadow' | 'tracks' | 'hull' | 'turretBack' | 'barrel' | 'turretFront';

export interface TankLayerMarkup {
  shadow: string;
  tracks: string;
  hull: string;
  turretBack: string;
  barrel: string;
  turretFront: string;
}

/** Геометрия рига в координатах viewBox (160×96). */
export interface TankRigGeometry {
  /** Центр маски пушки — точка вращения ствола (pitch) и перспективного сжатия. */
  pivot: { x: number; y: number };
  /** Центр тени на полу — вокруг него «дышит» слой #shadow. */
  shadow: { x: number; y: number };
  /** Точка дульного среза для вспышки (у РСЗО — внутри повёрнутой группы установки). */
  muzzle: { x: number; y: number };
  /** true — слой ствола рисуется поверх башни (пусковая установка Грозы). */
  barrelOverTurret: boolean;
}

export interface TankLayerSet {
  tankId: TankId;
  skin: SkinId;
  /** Совместимость: true для скина 'golden'. */
  golden: boolean;
  defs: string;
  layers: TankLayerMarkup;
  geometry: TankRigGeometry;
  /** Декор-оверлей скина (золотые искры; пустая строка для остальных). */
  sparkles: string;
}

export interface BuildTankLayersOptions {
  /** Вставить в слой ствола скрытую группу дульной вспышки (.tt-rig__muzzle). */
  muzzleFlash?: boolean;
}

interface TankMuzzleSpec {
  x: number;
  y: number;
  scale: number;
  /** Вертикальные смещения стволов относительно точки вспышки (сдвоенная пушка Крио). */
  barrels: readonly number[];
}

interface RawTankData {
  defs: string;
  layers: TankLayerMarkup;
  geometry: TankRigGeometry;
  muzzle: TankMuzzleSpec;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEWBOX_WIDTH = 160;
const VIEWBOX_HEIGHT = 96;
const ASPECT = VIEWBOX_HEIGHT / VIEWBOX_WIDTH;
const DEFAULT_WIDTH = 160;
// Метка места для дульной вспышки внутри слоя ствола.
const MUZZLE_SLOT = '<!--tt-muzzle-->';

const TANK_PALETTES: Readonly<Record<TankId, TankPalette>> = {
  avanguard: {
    light: '#ffe680',
    main: '#ffcb2f',
    dark: '#f59e0b',
    deep: '#b45309',
    highlight: '#fff6c9',
    accent: '#38bdf8',
    accentDark: '#0284c7',
    metalLight: '#e2e8f0',
    metal: '#94a3b8',
    metalDark: '#475569',
    trackLight: '#8a5a24',
    track: '#4a2e10',
    trackDark: '#2a1a08',
    glow: '#fde68a',
  },
  cryo: {
    light: '#e0f2fe',
    main: '#38bdf8',
    dark: '#0284c7',
    deep: '#075985',
    highlight: '#f0f9ff',
    accent: '#a5f3fc',
    accentDark: '#0e7490',
    metalLight: '#e0f2fe',
    metal: '#7dd3fc',
    metalDark: '#0369a1',
    trackLight: '#3b6d8c',
    track: '#1e3a52',
    trackDark: '#0f2233',
    glow: '#67e8f9',
  },
  inferno: {
    light: '#fde68a',
    main: '#fb923c',
    dark: '#ea580c',
    deep: '#9a3412',
    highlight: '#fff7ed',
    accent: '#ef4444',
    accentDark: '#b91c1c',
    metalLight: '#fdba74',
    metal: '#c2410c',
    metalDark: '#7c2d12',
    trackLight: '#7c2d12',
    track: '#3f150a',
    trackDark: '#210a04',
    glow: '#fde047',
  },
  titan: {
    light: '#d9e08a',
    main: '#8a9a3a',
    dark: '#5c6b24',
    deep: '#384214',
    highlight: '#eef2c0',
    accent: '#f59e0b',
    accentDark: '#92400e',
    metalLight: '#d6c29a',
    metal: '#a3824a',
    metalDark: '#5c4423',
    trackLight: '#6b5a2e',
    track: '#3a2f17',
    trackDark: '#1f190b',
    glow: '#fbbf24',
  },
  groza: {
    light: '#fef08a',
    main: '#facc15',
    dark: '#ca8a04',
    deep: '#854d0e',
    highlight: '#fefce8',
    accent: '#a855f7',
    accentDark: '#6b21a8',
    metalLight: '#e9d5ff',
    metal: '#a855f7',
    metalDark: '#581c87',
    trackLight: '#6d28d9',
    track: '#3b0f6b',
    trackDark: '#1e0638',
    glow: '#f472b6',
  },
};

// Золотой скин: единая золотая палитра для любого танка (форма силуэта сохраняется).
const GOLDEN_PALETTE: TankPalette = {
  light: '#fff8c9',
  main: '#ffd23f',
  dark: '#f59e0b',
  deep: '#b45309',
  highlight: '#fffdf0',
  accent: '#fde68a',
  accentDark: '#d97706',
  metalLight: '#fff3b0',
  metal: '#fbbf24',
  metalDark: '#92400e',
  trackLight: '#a16207',
  track: '#5b3a0c',
  trackDark: '#2e1c05',
  glow: '#fff7cc',
};

// Камуфляж: оливково-зелёная гамма, поверх слоёв — полупрозрачные полосы/пятна.
const CAMO_PALETTE: TankPalette = {
  light: '#dcecb8',
  main: '#5f7f2a',
  dark: '#3f5a1a',
  deep: '#24350d',
  highlight: '#f1f8dd',
  accent: '#c2a35a',
  accentDark: '#7a5c1e',
  metalLight: '#d6d5bf',
  metal: '#8a8f72',
  metalDark: '#4b5238',
  trackLight: '#5a5a3c',
  track: '#33341f',
  trackDark: '#1b1c0f',
  glow: '#a3e635',
};

// Кибер-неон: тёмный индиговый корпус и яркие cyan/magenta-акценты (декор + glow-фильтр).
const NEON_PALETTE: TankPalette = {
  light: '#a5f3fc',
  main: '#312e81',
  dark: '#1e1b4b',
  deep: '#0f0a2e',
  highlight: '#e0e7ff',
  accent: '#22d3ee',
  accentDark: '#c026d3',
  metalLight: '#c4b5fd',
  metal: '#7c3aed',
  metalDark: '#3b0764',
  trackLight: '#4c1d95',
  track: '#231a5c',
  trackDark: '#0b0820',
  glow: '#f0abfc',
};

/** Нормализует скин; неизвестный безопасно падает в 'default' (или 'golden' по флагу). */
function resolveSkinId(skin: SkinId | undefined, golden = false): SkinId {
  if (skin === 'default' || skin === 'camo' || skin === 'neon' || skin === 'golden') {
    return skin;
  }
  return golden ? 'golden' : 'default';
}

function getSkinPalette(skin: SkinId, tankId: TankId): TankPalette {
  switch (skin) {
    case 'golden':
      return GOLDEN_PALETTE;
    case 'camo':
      return CAMO_PALETTE;
    case 'neon':
      return NEON_PALETTE;
    default:
      return TANK_PALETTES[tankId];
  }
}

let tankUidSeq = 0;

/** Уникальный префикс id градиентов для одного инстанса SVG. */
export function nextTankUid(): string {
  tankUidSeq += 1;
  return `tt-tank${tankUidSeq}`;
}

/** Приводит произвольный id к каноническому; неизвестный безопасно падает в Авангард. */
export function resolveTankId(tankId: string): TankId {
  return (TANK_IDS as readonly string[]).includes(tankId) ? (tankId as TankId) : 'avanguard';
}

/** Локализованное название танка для aria-label/подсказок. */
export function getTankDisplayName(tankId: string): string {
  const resolvedId = resolveTankId(tankId);
  return getTankConfig(resolvedId)?.name ?? tr('Авангард', 'Vanguard');
}

function range(start: number, end: number, step: number): number[] {
  const values: number[] = [];
  for (let value = start; value <= end; value += step) {
    values.push(value);
  }
  return values;
}

// Осветляет (amount > 0) или затемняет (amount < 0) hex-цвет на долю 0..1.
function shadeColor(hex: string, amount: number): string {
  const raw = hex.startsWith('#') ? hex.slice(1) : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) {
    return hex;
  }
  const value = Number.parseInt(raw, 16);
  const target = amount >= 0 ? 255 : 0;
  const ratio = Math.min(1, Math.abs(amount));
  const mix = (channel: number): string =>
    Math.round(channel + (target - channel) * ratio)
      .toString(16)
      .padStart(2, '0');
  const r = (value >> 16) & 0xff;
  const g = (value >> 8) & 0xff;
  const b = value & 0xff;
  return `#${mix(r)}${mix(g)}${mix(b)}`;
}

function baseDefs(p: TankPalette, u: string): string {
  const hullTop = shadeColor(p.main, 0.2);
  const hullBottom = shadeColor(p.main, -0.25);
  const turretTop = shadeColor(p.main, 0.22);
  const turretBottom = shadeColor(p.main, -0.25);
  return `
  <defs>
    <linearGradient id="${u}-hull" x1="0.06" y1="0" x2="0.62" y2="1">
      <stop offset="0" stop-color="${shadeColor(hullTop, 0.12)}"/>
      <stop offset="0.38" stop-color="${hullTop}"/>
      <stop offset="0.72" stop-color="${p.main}"/>
      <stop offset="1" stop-color="${hullBottom}"/>
    </linearGradient>
    <linearGradient id="${u}-turret" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="${p.highlight}"/>
      <stop offset="0.24" stop-color="${turretTop}"/>
      <stop offset="0.72" stop-color="${p.main}"/>
      <stop offset="1" stop-color="${turretBottom}"/>
    </linearGradient>
    <linearGradient id="${u}-metal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.metalLight}"/>
      <stop offset="0.38" stop-color="${p.metal}"/>
      <stop offset="0.74" stop-color="${p.metalDark}"/>
      <stop offset="1" stop-color="${p.deep}"/>
    </linearGradient>
    <linearGradient id="${u}-track" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.trackLight}"/>
      <stop offset="0.48" stop-color="${p.track}"/>
      <stop offset="1" stop-color="${p.trackDark}"/>
    </linearGradient>
    <radialGradient id="${u}-wheel" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stop-color="${p.light}"/>
      <stop offset="0.52" stop-color="${p.dark}"/>
      <stop offset="1" stop-color="${p.trackDark}"/>
    </radialGradient>
  </defs>`;
}

// Тёмная гусеничная лента с внутренней тенью и верхним кантом.
function trackBelt(x: number, y: number, w: number, h: number, p: TankPalette, u: string): string {
  const r = h / 2;
  const inset = 3.2;
  const innerR = Math.max(2, r - inset);
  return `
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#${u}-track)"/>
  <rect x="${x + inset}" y="${y + inset}" width="${w - inset * 2}" height="${h - inset * 2}" rx="${innerR}" fill="${p.trackDark}" opacity="0.55"/>
  <path d="M${x + r * 0.6} ${y + 2.4} H${x + w - r * 0.6}" fill="none" stroke="${p.highlight}" stroke-width="1.8" stroke-linecap="round" opacity="0.26"/>
  <path d="M${x + r * 0.5} ${y + h - 2.6} H${x + w - r * 0.5}" fill="none" stroke="${p.trackDark}" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>`;
}

// Детализированные катки: шина, внутренний обод, ступица, болты и ось.
function roadWheels(xs: readonly number[], cy: number, r: number, p: TankPalette, u: string): string {
  const rim = (r * 0.64).toFixed(2);
  const inner = (r * 0.46).toFixed(2);
  const hub = (r * 0.24).toFixed(2);
  const pin = (r * 0.1).toFixed(2);
  const rimStroke = (r * 0.16).toFixed(2);
  const boltR = (r * 0.09).toFixed(2);
  const boltOrbit = r * 0.36;
  return xs
    .map((cx) => {
      const wheelBolts = [45, 135, 225, 315]
        .map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const bx = (cx + Math.cos(rad) * boltOrbit).toFixed(2);
          const by = (cy + Math.sin(rad) * boltOrbit).toFixed(2);
          return `<circle cx="${bx}" cy="${by}" r="${boltR}" fill="${p.highlight}" opacity="0.7"/>`;
        })
        .join('');
      return `
    <g class="tt-rig__wheel" style="transform-origin:${cx}px ${cy}px">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${u}-wheel)" stroke="${p.trackDark}" stroke-width="1"/>
      <circle cx="${cx}" cy="${cy}" r="${rim}" fill="none" stroke="${p.metal}" stroke-width="${rimStroke}" opacity="0.8"/>
      <circle cx="${cx}" cy="${cy}" r="${inner}" fill="${p.metalDark}" opacity="0.9"/>
      ${wheelBolts}
      <circle cx="${cx}" cy="${cy}" r="${hub}" fill="${p.metalLight}" stroke="${p.deep}" stroke-width="0.6"/>
      <circle cx="${cx}" cy="${cy}" r="${pin}" fill="${p.deep}" opacity="0.85"/>
    </g>`;
    })
    .join('');
}

function treadMarks(
  xs: readonly number[],
  y: number,
  width: number,
  height: number,
  color: string,
  opacity: number,
): string {
  return xs
    .map(
      (x) =>
        `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${(height / 2).toFixed(1)}" fill="${color}" opacity="${opacity}"/>`,
    )
    .join('');
}

function rivet(cx: number, cy: number, p: TankPalette, r = 1.3): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${p.deep}" opacity="0.55"/><circle cx="${(cx - r * 0.28).toFixed(2)}" cy="${(cy - r * 0.28).toFixed(2)}" r="${(r * 0.38).toFixed(2)}" fill="${p.highlight}" opacity="0.75"/>`;
}

function rivetRow(xs: readonly number[], cy: number, p: TankPalette, r = 1.3): string {
  return xs.map((x) => rivet(x, cy, p, r)).join('');
}

// Тёмный силуэт задней (обращённой от зрителя) части башни для 2.5D-параллакса.
// В нейтральной позе полностью скрыт передней частью башни, при yaw выглядывает сбоку.
function backSilhouette(turretPath: string, p: TankPalette): string {
  return `<path d="${turretPath}" fill="${shadeColor(p.deep, -0.28)}"/>`;
}

function fmtNum(value: number): string {
  return String(Math.round(value * 100) / 100);
}

// Дульная вспышка: звезда + язык пламени + белое ядро, скрыта до выстрела.
function muzzleFlashMarkup(p: TankPalette, muzzle: TankMuzzleSpec): string {
  const s = muzzle.scale;
  const bursts = muzzle.barrels
    .map(
      (dy) => `
    <g transform="translate(0 ${fmtNum(dy)})">
      <path d="M0 ${fmtNum(-3.2 * s)} L${fmtNum(5.5 * s)} ${fmtNum(-2.4 * s)} L${fmtNum(17 * s)} 0 L${fmtNum(5.5 * s)} ${fmtNum(2.4 * s)} L0 ${fmtNum(3.2 * s)} L${fmtNum(2.2 * s)} ${fmtNum(7.5 * s)} L${fmtNum(-3.4 * s)} ${fmtNum(5 * s)} L${fmtNum(-6 * s)} 0 L${fmtNum(-3.4 * s)} ${fmtNum(-5 * s)} L${fmtNum(2.2 * s)} ${fmtNum(-7.5 * s)} Z" fill="${p.glow}" opacity="0.92"/>
      <path d="M${fmtNum(-1.5 * s)} ${fmtNum(-2 * s)} L${fmtNum(11 * s)} 0 L${fmtNum(-1.5 * s)} ${fmtNum(2 * s)} L${fmtNum(-4 * s)} 0 Z" fill="${p.light}" opacity="0.95"/>
      <circle cx="${fmtNum(1.5 * s)}" r="${fmtNum(2.4 * s)}" fill="#ffffff"/>
    </g>`,
    )
    .join('');
  return `<g class="tt-rig__muzzle" data-part="muzzle" opacity="0" pointer-events="none" transform="translate(${fmtNum(muzzle.x)} ${fmtNum(muzzle.y)})">${bursts}</g>`;
}

// --- Авангард: угловатая башня Abrams, командирский пулемёт, длинный ствол с эжектором, шеврон >> ---

function avanguardData(p: TankPalette, u: string): RawTankData {
  const top = shadeColor(p.main, 0.2);
  const bottom = shadeColor(p.main, -0.25);
  const turretMain = 'M54 42.6 L57.4 29 L66.6 20.8 L94.6 19.8 L105.6 28 L109.6 42.6 Z';
  return {
    defs: baseDefs(p, u),
    geometry: {
      pivot: { x: 104, y: 29.8 },
      shadow: { x: 80, y: 90 },
      muzzle: { x: 158, y: 29.8 },
      barrelOverTurret: false,
    },
    muzzle: { x: 158, y: 29.8, scale: 0.95, barrels: [0] },
    layers: {
      shadow: `
  <ellipse cx="80" cy="90" rx="68" ry="5.4" fill="#12071f" opacity="0.34"/>`,
      tracks: `
  <!-- гусеничная рама -->
  ${trackBelt(14, 64, 132, 22, p, u)}
  ${roadWheels([30, 54, 78, 102, 126], 74.9, 7.8, p, u)}
  ${treadMarks(range(26, 126, 11), 65.3, 6.4, 2.1, p.trackDark, 0.62)}
  ${treadMarks(range(26, 126, 11), 82.2, 6.4, 2.1, p.highlight, 0.22)}`,
      hull: `
  <!-- бронированный корпус -->
  <path d="M18 69 L18 54 Q18 49.6 23 48.2 L45 44 L99 41.6 L123 44.6 L141 52.4 L150 61.8 Q152.4 65 149 69 Z" fill="url(#${u}-hull)"/>
  <path d="M23 48.4 L45 44.2 L99 41.8 L123 44.8 L134 49.2 L96 48.4 L44 51.8 L21 57 Z" fill="${top}" opacity="0.9"/>
  <path d="M20 66.6 H148.4 L149 69 H18.4 Z" fill="${bottom}" opacity="0.9"/>
  <!-- кормовой отсек -->
  <path d="M18 62.6 L18 54 Q18 49.8 23 48.4 L42 45.4 L45 49 L45 62.6 Z" fill="url(#${u}-hull)"/>
  <path d="M23 49.2 L41.6 46.4 L43.6 49 L43.6 52.4 L22 55.8 Z" fill="${top}" opacity="0.65"/>
  <path d="M22 57.4 H42 M22 59.6 H42" stroke="${p.deep}" stroke-width="1.4" opacity="0.5"/>
  <rect x="23" y="61" width="17" height="2.2" rx="1" fill="${p.deep}" opacity="0.45"/>
  <!-- надгусеничные полки -->
  <path d="M13 65.4 L22 61.8 H56 L60 65.4 Z" fill="${top}" opacity="0.85"/>
  <path d="M13 65.4 H60 L59 67.4 H14.4 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M106 62 L146 62 L152 66.8 L148 68.6 L104 67.4 Z" fill="url(#${u}-hull)"/>
  <path d="M108 62.8 L145.4 62.8 L149 65.8 L111 65.6 Z" fill="${top}" opacity="0.8"/>
  <!-- скошенная лобовая броня и яркий блик -->
  <path d="M124 44.8 L141 52.6 L150 62 L151.4 66.6 L136 67.4 L131.4 55.6 L119.6 46.4 Z" fill="${p.highlight}" opacity="0.3"/>
  <path d="M125.4 46.2 L139.6 53.4 L148.2 61.8" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" opacity="0.9"/>
  <path d="M128.6 50.4 L134.6 54.4" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>
  <!-- шеврон >> на борту -->
  <path d="M51 52.6 L58.4 56.6 L51 60.6 M59.4 52.6 L66.8 56.6 L59.4 60.6" fill="none" stroke="${p.deep}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity="0.45"/>
  <path d="M51 52.6 L58.4 56.6 L51 60.6 M59.4 52.6 L66.8 56.6 L59.4 60.6" fill="none" stroke="${p.accent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M51.4 52.6 L58 55.8 M59.8 52.6 L66.4 55.8" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" opacity="0.7"/>
  <!-- панельные линии и люки корпуса -->
  <path d="M72 45.4 V64 M96 43.4 V64" stroke="${p.deep}" stroke-width="1.2" opacity="0.35"/>
  <rect x="76" y="51.6" width="15" height="8.4" rx="2" fill="${p.deep}" opacity="0.22"/>
  <path d="M78 53.4 H89" stroke="${p.highlight}" stroke-width="1" opacity="0.55"/>
  <circle cx="30" cy="52" r="1.1" fill="${p.deep}" opacity="0.5"/>
  <!-- контактная тень башни остаётся на корпусе при повороте башни (yaw) -->
  <ellipse cx="82" cy="42.6" rx="28" ry="4.6" fill="${p.deep}" opacity="0.4"/>`,
      turretBack: `
  ${backSilhouette(turretMain, p)}`,
      barrel: `
  <!-- длинный ствол с эжектором и дульным тормозом -->
  <rect x="98" y="25.6" width="51" height="8.4" rx="2.4" fill="url(#${u}-metal)"/>
  <rect x="100" y="27" width="43" height="2" rx="1" fill="#ffffff" opacity="0.48"/>
  <rect x="116" y="23.4" width="13" height="12.8" rx="3.2" fill="url(#${u}-hull)"/>
  <rect x="117.4" y="24.8" width="10.2" height="1.8" rx="0.9" fill="#ffffff" opacity="0.55"/>
  <path d="M116 34.2 H129" stroke="${p.deep}" stroke-width="1.2" opacity="0.55"/>
  <rect x="148" y="23" width="9.4" height="13.6" rx="3" fill="url(#${u}-metal)"/>
  <rect x="150.6" y="25.8" width="3" height="8" rx="1.2" fill="${p.deep}" opacity="0.7"/>
  <rect x="153.6" y="27.4" width="2.6" height="4.8" rx="1" fill="${p.deep}" opacity="0.55"/>${MUZZLE_SLOT}`,
      turretFront: `
  <!-- командирский пулемёт на башне -->
  <rect x="65" y="14" width="5" height="8" rx="1.8" fill="url(#${u}-metal)"/>
  <rect x="62.5" y="13" width="16" height="5.2" rx="2.2" fill="url(#${u}-metal)"/>
  <rect x="78" y="14.2" width="19" height="2.4" rx="1.2" fill="${p.metalDark}"/>
  <rect x="94.4" y="13.4" width="3.4" height="4" rx="1" fill="${p.deep}"/>
  <rect x="60.4" y="14.4" width="4.6" height="6.4" rx="1.4" fill="url(#${u}-hull)"/>
  <path d="M63 15.6 H66" stroke="${p.highlight}" stroke-width="1" opacity="0.6"/>
  <!-- угловатая башня Abrams -->
  <path d="${turretMain}" fill="url(#${u}-turret)"/>
  <path d="M66.8 21.4 L94 20.4 L103.4 27.2 L72 28.8 Z" fill="${top}" opacity="0.95"/>
  <path d="M55 41 L108.8 41 L109.6 43.4 L54 43.4 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M62 25.4 L69.4 21.4" fill="none" stroke="${p.highlight}" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
  <path d="M60 34.8 H102" stroke="${p.deep}" stroke-width="1.3" opacity="0.35"/>
  <rect x="98" y="24" width="12" height="15" rx="2.4" fill="url(#${u}-metal)"/>
  <rect x="99.4" y="25.6" width="8.6" height="2" rx="1" fill="#ffffff" opacity="0.45"/>
  <!-- люк командира и приборы -->
  <ellipse cx="82" cy="27.4" rx="8.6" ry="4.2" fill="${p.dark}" opacity="0.75"/>
  <ellipse cx="82" cy="27.4" rx="6.6" ry="3.1" fill="url(#${u}-metal)" stroke="${p.deep}" stroke-width="0.8" stroke-opacity="0.5"/>
  <path d="M79.4 27.4 H84.6" stroke="${p.deep}" stroke-width="1" opacity="0.65"/>
  <rect x="71" y="32.4" width="8" height="2.4" rx="1.1" fill="${p.deep}" opacity="0.65"/>
  <rect x="93" y="31.6" width="5" height="3.2" rx="1" fill="${p.accent}" opacity="0.8"/>
  <!-- антенна -->
  <path d="M60.4 24.4 L57.4 8.6" fill="none" stroke="${p.metalDark}" stroke-width="1.2" stroke-linecap="round"/>
  <circle cx="57.3" cy="8.2" r="1.2" fill="${p.accent}"/>`,
    },
  };
}

// --- Крио: сдвоенная футуристичная пушка, кристаллы льда на башне, бело-голубые блики ---

function cryoData(p: TankPalette, u: string): RawTankData {
  const top = shadeColor(p.main, 0.2);
  const bottom = shadeColor(p.main, -0.25);
  const turretMain = 'M58 43 L62.6 28 L76 21.6 L98 22.6 L108.4 30.4 L112.6 43 Z';
  return {
    defs: `${baseDefs(p, u)}
  <defs>
    <linearGradient id="${u}-glow" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ecfeff"/>
      <stop offset="0.5" stop-color="${p.glow}"/>
      <stop offset="1" stop-color="${p.dark}"/>
    </linearGradient>
  </defs>`,
    geometry: {
      pivot: { x: 103.5, y: 28.7 },
      shadow: { x: 82, y: 90 },
      muzzle: { x: 157.8, y: 28.7 },
      barrelOverTurret: false,
    },
    muzzle: { x: 157.8, y: 28.7, scale: 0.72, barrels: [-4.7, 4.7] },
    layers: {
      shadow: `
  <ellipse cx="82" cy="90" rx="66" ry="5.2" fill="#06182b" opacity="0.34"/>`,
      tracks: `
  <!-- гусеничная рама -->
  ${trackBelt(16, 65, 128, 21, p, u)}
  ${roadWheels([32, 56, 80, 104, 128], 75.1, 7.6, p, u)}
  ${treadMarks(range(28, 124, 11), 66.2, 6.4, 2, p.trackDark, 0.62)}
  ${treadMarks(range(28, 124, 11), 82.2, 6.4, 2, p.highlight, 0.22)}`,
      hull: `
  <!-- бронированный корпус -->
  <path d="M16 69 L20 54 L34 48 L96 42.4 L124 45.4 L141 52.6 L149 61.4 Q151.6 65 148 69 Z" fill="url(#${u}-hull)"/>
  <path d="M20.4 54.2 L34 48.6 L95.6 43 L123.4 46 L135 51 L96 50 L42 55 L18 61 Z" fill="${top}" opacity="0.9"/>
  <path d="M17.4 67 H149 L148 69.4 H16.6 Z" fill="${bottom}" opacity="0.9"/>
  <!-- кормовой отсек и малые ледяные шипы -->
  <path d="M16 63 L16 54 L20 50 L38 46 L42 50 L42 63 Z" fill="url(#${u}-hull)"/>
  <path d="M20 50.6 L37.4 47 L40 50.2 L40 53.4 L18 57 Z" fill="${top}" opacity="0.65"/>
  <path d="M20 58 H39 M20 60.4 H39" stroke="${p.deep}" stroke-width="1.4" opacity="0.45"/>
  <path d="M22 48 L18 37 L25 32 L29 42 L28 48 Z" fill="${p.light}"/>
  <path d="M25 32 L29 42 L28 48 L23.6 48 Z" fill="${p.accent}" opacity="0.6"/>
  <path d="M31 48 L32 38 L37 35 L40 44 L38 48 Z" fill="${p.main}"/>
  <path d="M37 35 L40 44 L38 48 L35.4 48 Z" fill="${p.highlight}" opacity="0.65"/>
  <!-- надгусеничные полки -->
  <path d="M15 64.6 L23 61.6 H57 L61 64.6 Z" fill="${top}" opacity="0.85"/>
  <path d="M15 64.6 H61 L60 66.8 H16.4 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M106 62.4 L145 62.4 L151 66.8 L147 68.6 L104 67.2 Z" fill="url(#${u}-hull)"/>
  <path d="M108 63.2 L144.4 63.2 L148.6 66 L111 65.8 Z" fill="${top}" opacity="0.8"/>
  <!-- скошенная лобовая броня и бело-голубой блик -->
  <path d="M125 45.8 L140.6 52.8 L149 61.6 L150.4 66 L136 66.6 L131.6 55.8 L121 46.8 Z" fill="${p.highlight}" opacity="0.34"/>
  <path d="M126.4 47 L139.4 53.4 L147.4 61.2" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.95"/>
  <path d="M129.4 50.8 L135 54.2" fill="none" stroke="${p.accent}" stroke-width="1.2" stroke-linecap="round" opacity="0.85"/>
  <path d="M34 48.6 L95.6 43" fill="none" stroke="${p.highlight}" stroke-width="1.8" stroke-linecap="round" opacity="0.85"/>
  <!-- панельные линии и снежинка на борту -->
  <path d="M58 46 V65 M98 45 V65" stroke="${p.deep}" stroke-width="1.2" opacity="0.32"/>
  <g transform="translate(80 56.6)" fill="none" stroke="${p.highlight}" stroke-width="1.7" stroke-linecap="round" opacity="0.92">
    <path d="M-6 0H6M0 -6V6M-4.2 -4.2L4.2 4.2M4.2 -4.2L-4.2 4.2"/>
    <circle cx="0" cy="0" r="2.1" fill="${p.highlight}" stroke="none"/>
  </g>
  <!-- контактная тень башни остаётся на корпусе при повороте башни (yaw) -->
  <ellipse cx="86" cy="43.4" rx="27" ry="4.5" fill="${p.deep}" opacity="0.4"/>`,
      turretBack: `
  <ellipse cx="84" cy="27" rx="27" ry="10" fill="${p.glow}" opacity="0.16"/>
  ${backSilhouette(turretMain, p)}`,
      barrel: `
  <!-- сдвоенная футуристичная пушка -->
  <rect x="102" y="20.8" width="55" height="6.4" rx="2.4" fill="url(#${u}-metal)"/>
  <rect x="104" y="21.9" width="44" height="1.5" rx="0.8" fill="#ffffff" opacity="0.55"/>
  <rect x="111" y="23.4" width="36" height="1.4" rx="0.7" fill="${p.glow}" opacity="0.85"/>
  <rect x="116" y="20.2" width="4" height="7.6" rx="1.2" fill="url(#${u}-hull)"/>
  <rect x="151" y="19.2" width="6.4" height="9.2" rx="2.2" fill="url(#${u}-metal)"/>
  <rect x="154.4" y="22" width="2.4" height="4.4" rx="1" fill="${p.deep}" opacity="0.75"/>
  <rect x="102" y="30.2" width="55" height="6.4" rx="2.4" fill="url(#${u}-metal)"/>
  <rect x="104" y="31.3" width="44" height="1.5" rx="0.8" fill="#ffffff" opacity="0.55"/>
  <rect x="111" y="32.8" width="36" height="1.4" rx="0.7" fill="${p.glow}" opacity="0.85"/>
  <rect x="116" y="29.6" width="4" height="7.6" rx="1.2" fill="url(#${u}-hull)"/>
  <rect x="151" y="28.8" width="6.4" height="9.2" rx="2.2" fill="url(#${u}-metal)"/>
  <rect x="154.4" y="31.6" width="2.4" height="4.4" rx="1" fill="${p.deep}" opacity="0.75"/>${MUZZLE_SLOT}`,
      turretFront: `
  <!-- гранёная башня -->
  <path d="${turretMain}" fill="url(#${u}-turret)"/>
  <path d="M76.4 22.2 L97.4 23.2 L105.6 29.4 L78 29 Z" fill="${top}" opacity="0.95"/>
  <path d="M59 41.6 L112 41.6 L112.6 43.6 L58 43.6 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M65 29.4 L75.4 22.6" fill="none" stroke="${p.highlight}" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
  <path d="M62 36.4 H105" stroke="${p.deep}" stroke-width="1.2" opacity="0.32"/>
  <!-- маска сдвоенной пушки и энергетический узел -->
  <rect x="97" y="19.2" width="13" height="21.8" rx="3.4" fill="url(#${u}-metal)"/>
  <rect x="98.6" y="20.8" width="9.4" height="2.2" rx="1.1" fill="#ffffff" opacity="0.5"/>
  <circle cx="104" cy="30.2" r="3.4" fill="${p.deep}" opacity="0.7"/>
  <circle cx="104" cy="30.2" r="2.2" fill="url(#${u}-glow)"/>
  <!-- кристаллы льда на башне -->
  <path d="M68 23 L61.6 13.4 L68.4 9.4 L73 17 L71.6 23 Z" fill="${p.light}"/>
  <path d="M68.4 9.4 L73 17 L71.6 23 L68.6 23 L69.4 16.4 Z" fill="${p.accent}" opacity="0.65"/>
  <path d="M78 22.2 L73.8 11 L79.6 5 L85.4 11.6 L84 22.2 Z" fill="${p.main}"/>
  <path d="M79.6 5 L85.4 11.6 L84 22.2 L80.4 22.2 L81.6 12 Z" fill="${p.accent}" opacity="0.75"/>
  <path d="M79.6 5 L78 22.2 L80.4 22.2 L81.6 12 Z" fill="${p.highlight}" opacity="0.85"/>
  <path d="M88 23 L91 12.6 L97.4 10 L98.6 17.8 L93.6 23 Z" fill="${p.main}"/>
  <path d="M97.4 10 L98.6 17.8 L93.6 23 L91 23 L93.8 17.4 Z" fill="${p.highlight}" opacity="0.6"/>
  <path d="M79.6 5 L78 22.2 M79.6 5 L84 22.2 M61.6 13.4 L68 23 M97.4 10 L93.6 23" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.8"/>
  <path d="M60 10l.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8z" fill="#ffffff" opacity="0.85"/>
  <path d="M101 6l.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8z" fill="#ffffff" opacity="0.8"/>`,
    },
  };
}

// --- Инферно: огромный красный топливный баллон сзади, широкое сопло огнемёта спереди ---

function infernoData(p: TankPalette, u: string): RawTankData {
  const top = shadeColor(p.main, 0.2);
  const bottom = shadeColor(p.main, -0.25);
  const fuelLight = shadeColor(p.accent, 0.36);
  const fuelMid = p.accent;
  const fuelDark = p.accentDark;
  const fuelDeep = shadeColor(p.accentDark, -0.32);
  const turretMain = 'M64 44 L72.4 26.6 L94 20.4 L111 30.4 L118 44 Z';
  return {
    defs: `${baseDefs(p, u)}
  <defs>
    <linearGradient id="${u}-flame" x1="0.5" y1="0" x2="0.5" y2="1">
      <stop offset="0" stop-color="#fef08a"/>
      <stop offset="0.45" stop-color="#fb923c"/>
      <stop offset="1" stop-color="#dc2626"/>
    </linearGradient>
    <radialGradient id="${u}-core" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#fff7cc"/>
      <stop offset="0.45" stop-color="#fdba74"/>
      <stop offset="1" stop-color="#dc2626"/>
    </radialGradient>
    <linearGradient id="${u}-fuel" x1="0.12" y1="0" x2="0.78" y2="1">
      <stop offset="0" stop-color="${fuelLight}"/>
      <stop offset="0.32" stop-color="${fuelMid}"/>
      <stop offset="0.76" stop-color="${fuelDark}"/>
      <stop offset="1" stop-color="${fuelDeep}"/>
    </linearGradient>
  </defs>`,
    geometry: {
      pivot: { x: 104, y: 31.8 },
      shadow: { x: 82, y: 90 },
      muzzle: { x: 158, y: 32.6 },
      barrelOverTurret: false,
    },
    muzzle: { x: 158, y: 32.6, scale: 1.35, barrels: [0] },
    layers: {
      shadow: `
  <ellipse cx="82" cy="90" rx="68" ry="5.5" fill="#1c0703" opacity="0.36"/>`,
      tracks: `
  <!-- гусеничная рама -->
  ${trackBelt(16, 64, 132, 22, p, u)}
  ${roadWheels([32, 56, 80, 104, 128], 75, 7.9, p, u)}
  ${treadMarks(range(28, 130, 12), 65.3, 6.6, 2.1, p.trackDark, 0.64)}
  ${treadMarks(range(28, 130, 12), 82.2, 6.6, 2.1, p.highlight, 0.2)}`,
      hull: `
  <!-- агрессивный клиновидный корпус -->
  <path d="M16 70 L20 55 L34 48.6 L86 42 L128 46 L147 56.6 L154 63.6 Q156 66.4 151 70 Z" fill="url(#${u}-hull)"/>
  <path d="M20.4 55.2 L34 49.2 L85.6 42.6 L127 46.4 L141 53.4 L96 54 L42 58 L18 63 Z" fill="${top}" opacity="0.92"/>
  <path d="M17.4 68 H152 L151 70.4 H16.6 Z" fill="${bottom}" opacity="0.92"/>
  <!-- кормовой отсек -->
  <path d="M16 64 L16 55 L20 51 L38 47.6 L42 51 L42 64 Z" fill="url(#${u}-hull)"/>
  <path d="M20 51.6 L37.4 48.6 L40 51.4 L40 54.4 L18 58.4 Z" fill="${top}" opacity="0.65"/>
  <path d="M20 59.4 H40 M20 61.8 H40" stroke="${p.deep}" stroke-width="1.4" opacity="0.48"/>
  <!-- надгусеничные полки -->
  <path d="M14 65.4 L23 61.8 H58 L62 65.4 Z" fill="${top}" opacity="0.85"/>
  <path d="M14 65.4 H62 L61 67.4 H15.4 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M108 62.2 L146 62.2 L153 66.8 L149 69 L105 67.4 Z" fill="url(#${u}-hull)"/>
  <path d="M110 63 L145.4 63 L150.6 66 L112.4 65.8 Z" fill="${top}" opacity="0.8"/>
  <!-- скошенная лобовая броня и белый блик -->
  <path d="M129 46.8 L146.6 56.8 L153 63.6 L153.6 67 L139 67.6 L135 57 L125 47.6 Z" fill="${p.highlight}" opacity="0.32"/>
  <path d="M130.4 48 L145.4 56.6 L151.4 62.8" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" opacity="0.92"/>
  <path d="M133.6 52 L139 56" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>
  <!-- жаровни и эмблема пламени на борту -->
  <path d="M50 56 l6 -2.8 M55 58 l6 -2.8 M60 60 l6 -2.8" fill="none" stroke="${p.glow}" stroke-width="2" stroke-linecap="round" opacity="0.75"/>
  <path d="M68 55.4 h16 M68 58.4 h20 M68 61.4 h14" stroke="${p.deep}" stroke-width="1.6" stroke-linecap="round" opacity="0.45"/>
  <path d="M88 52.6 C90.4 55 92.2 56.8 92.2 59.4 C92.2 62 90.4 63.8 88 63.8 C85.6 63.8 83.8 62 83.8 59.4 C83.8 57.6 85 56.2 86 54.8 C86.4 56.2 87 56.8 87.4 57.4 C87.6 55.6 87.4 54 88 52.6 Z" fill="${p.glow}" opacity="0.9"/>
  <path d="M88 57 C89.2 58.4 89.8 59.4 89.8 60.6 C89.8 62 89 63 88 63 C87 63 86.2 62 86.2 60.6 C86.2 59.8 86.6 59 87.2 58.2 C87.4 59 87.6 59.2 87.8 59.6 C88 58.8 87.8 57.8 88 57 Z" fill="${p.highlight}" opacity="0.9"/>
  <!-- огромный топливный баллон сзади -->
  <path d="M12 34 H34 Q44 34 44 44 Q44 54 34 54 H12 Q4 54 4 44 Q4 34 12 34 Z" fill="url(#${u}-fuel)"/>
  <path d="M12 36.2 H34 Q40 36.2 41.4 40.2" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.5"/>
  <path d="M6 48.6 Q8 52 12 52 H34 Q39 52 41.8 49" fill="none" stroke="${p.deep}" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>
  <rect x="14" y="33.2" width="4.4" height="21.6" rx="1.4" fill="url(#${u}-metal)"/>
  <rect x="32" y="33.2" width="4.4" height="21.6" rx="1.4" fill="url(#${u}-metal)"/>
  <path d="M15.4 34.6 V53.4 M33.4 34.6 V53.4" stroke="#ffffff" stroke-width="1" opacity="0.35"/>
  <rect x="20" y="29.8" width="6" height="5" rx="1.6" fill="url(#${u}-metal)"/>
  <path d="M21.4 29.8 V28.4 H24.6 V29.8" fill="none" stroke="${p.metalDark}" stroke-width="1.4" stroke-linecap="round"/>
  <rect x="20.4" y="42.8" width="10" height="3.4" rx="1.2" fill="${p.glow}" opacity="0.9"/>
  <path d="M22.4 43.4 V45.6 M25.4 43.4 V45.6 M28.4 43.4 V45.6" stroke="${p.deep}" stroke-width="1" opacity="0.6"/>
  <path d="M25 38.4 C27 40.6 28.6 42 28.6 44.2 C28.6 46.2 27 47.6 25 47.6 C23 47.6 21.4 46.2 21.4 44.2 C21.4 42.8 22.4 41.6 23.2 40.4 C23.6 41.6 24 42 24.4 42.6 C24.6 41 24.6 39.8 25 38.4 Z" fill="#fff7ed" opacity="0.88"/>
  <!-- шланг к башне (конец уходит под башню и не отрывается при yaw) -->
  <path d="M42 39 C49 33 56 35 64 39 C69 41.5 74 38 80 36" fill="none" stroke="${p.metalDark}" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M42 39 C49 33 56 35 64 39 C69 41.5 74 38 80 36" fill="none" stroke="${p.metal}" stroke-width="1.4" stroke-linecap="round" opacity="0.8"/>
  <!-- контактная тень башни остаётся на корпусе при повороте башни (yaw) -->
  <ellipse cx="90" cy="44.4" rx="27" ry="4.6" fill="${p.deep}" opacity="0.4"/>`,
      turretBack: `
  ${backSilhouette(turretMain, p)}`,
      barrel: `
  <!-- широкое сопло огнемёта -->
  <ellipse cx="149" cy="32" rx="10" ry="13" fill="${p.glow}" opacity="0.18"/>
  <rect x="98" y="27" width="32" height="9.6" rx="2.4" fill="url(#${u}-metal)"/>
  <rect x="100" y="28.2" width="24" height="2" rx="1" fill="#ffffff" opacity="0.45"/>
  <path d="M128 26 L153 19.4 Q157.6 18.2 157.6 22.4 L157.6 43 Q157.6 47.2 153 46 L128 39.4 Z" fill="url(#${u}-metal)"/>
  <path d="M130 26.6 L152.6 20.8" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>
  <path d="M141 23.2 L156 21.2 L156 44.4 L141 41.6 Z" fill="${p.deep}"/>
  <path d="M145 25.4 L156 23.6 L156 42 L145 40 Z" fill="url(#${u}-flame)" opacity="0.88"/>
  <rect x="126" y="24" width="7" height="17.6" rx="2.4" fill="url(#${u}-hull)"/>
  <rect x="127.4" y="25.4" width="4" height="2" rx="1" fill="#ffffff" opacity="0.5"/>${MUZZLE_SLOT}`,
      turretFront: `
  <!-- агрессивная башня с тепловым ядром -->
  <path d="${turretMain}" fill="url(#${u}-turret)"/>
  <path d="M73 27 L93.4 21.2 L107.4 28.6 L82 34 Z" fill="${top}" opacity="0.95"/>
  <path d="M65 42.6 L117.6 42.6 L118.4 44.6 L64 44.6 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M69 36 L78.6 27.4" fill="none" stroke="${p.highlight}" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>
  <ellipse cx="84" cy="28" rx="6" ry="2.6" fill="${p.dark}" opacity="0.55"/>
  <path d="M71 38 H80 M71 40.6 H78" stroke="${p.deep}" stroke-width="1.4" stroke-linecap="round" opacity="0.5"/>
  <circle cx="93" cy="33.4" r="6.6" fill="url(#${u}-core)" stroke="${p.deep}" stroke-width="1.2" stroke-opacity="0.55"/>
  <circle cx="91.2" cy="31.4" r="2" fill="#fff7cc" opacity="0.9"/>
  <path d="M103 25.6l1.4 2.8 2.8 1.4-2.8 1.4-1.4 2.8-1.4-2.8-2.8-1.4 2.8-1.4z" fill="${p.glow}" opacity="0.8"/>`,
    },
  };
}

// --- Титан: массивная тяжёлая башня, короткий толстый мортирный ствол, заклёпки и бронещитки ---

function titanData(p: TankPalette, u: string): RawTankData {
  const top = shadeColor(p.main, 0.2);
  const bottom = shadeColor(p.main, -0.25);
  const bronzeLight = shadeColor(p.accent, 0.28);
  const bronzeDark = shadeColor(p.accentDark, -0.18);
  const turretMain = 'M40 43.4 L44 24 L56 15 L102 14 L118 22.4 L125 34 L124 43.4 Z';
  return {
    defs: `${baseDefs(p, u)}
  <defs>
    <linearGradient id="${u}-bronze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${bronzeLight}"/>
      <stop offset="0.45" stop-color="${p.accent}"/>
      <stop offset="1" stop-color="${bronzeDark}"/>
    </linearGradient>
  </defs>`,
    geometry: {
      pivot: { x: 114, y: 28 },
      shadow: { x: 80, y: 90 },
      muzzle: { x: 157.4, y: 28 },
      barrelOverTurret: false,
    },
    muzzle: { x: 157.4, y: 28, scale: 1.2, barrels: [0] },
    layers: {
      shadow: `
  <ellipse cx="80" cy="90" rx="72" ry="5.6" fill="#141a06" opacity="0.36"/>`,
      tracks: `
  <!-- гусеничная рама -->
  ${trackBelt(10, 62, 140, 25, p, u)}
  ${roadWheels([28, 54, 80, 106, 132], 74.5, 9.2, p, u)}
  ${treadMarks(range(22, 134, 14), 63.4, 8, 2.4, p.trackDark, 0.62)}
  ${treadMarks(range(22, 134, 14), 83.4, 8, 2.4, p.highlight, 0.2)}`,
      hull: `
  <!-- тяжёлый корпус -->
  <path d="M12 71 L14 53 Q15.4 41.6 26.6 37.4 L44 33 L104 32 L128 36.4 L145.4 46.4 L153 59 Q156 65 151 71 Z" fill="url(#${u}-hull)"/>
  <path d="M15 52.6 Q16.6 42.6 27.4 38.6 L44 34.2 L103.6 33.2 L127 37.4 L138 43.4 L102 42.4 L44 44.4 L18 55 Z" fill="${top}" opacity="0.9"/>
  <path d="M13.6 68.4 H152.4 L151 71.4 H12.4 Z" fill="${bottom}" opacity="0.92"/>
  <!-- кормовой отсек -->
  <path d="M12 65 L12 53 Q13 44 23 41 L38 37.6 L43 42 L43 65 Z" fill="url(#${u}-hull)"/>
  <path d="M17 45.4 L37 39.6 L40 42.4 L40 46.6 L16 52 Z" fill="${top}" opacity="0.6"/>
  <path d="M17 54 H40 M17 57 H40 M17 60 H40" stroke="${p.deep}" stroke-width="1.6" opacity="0.45"/>
  <rect x="18" y="62.2" width="18" height="2.4" rx="1" fill="${p.deep}" opacity="0.45"/>
  <!-- бронещитки над гусеницами -->
  <path d="M9 62.4 L43 58.8 L46 67.4 L11 69.6 Z" fill="url(#${u}-hull)"/>
  <path d="M9.4 62.6 L42.8 59.2 L43.8 61.4 L10.8 64.4 Z" fill="${top}" opacity="0.85"/>
  <path d="M11 67.8 L45.6 65.8 L46 67.4 L11 69.6 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M46 58.8 L85 58 L88 66.8 L49 67.4 Z" fill="url(#${u}-hull)"/>
  <path d="M46.4 59 L84.6 58.4 L85.6 60.4 L47.6 61.4 Z" fill="${top}" opacity="0.85"/>
  <path d="M49 66.8 L87.4 65.8 L88 66.8 L49 67.4 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M88 58 L126 58.6 L128 67.2 L91 66.8 Z" fill="url(#${u}-hull)"/>
  <path d="M88.4 58.4 L125.6 59 L126.6 61 L89.6 61.4 Z" fill="${top}" opacity="0.85"/>
  <path d="M91 65.8 L127.4 66 L128 67.2 L91 66.8 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M129 58.8 L148 61.6 L153 68.4 L131 67.2 Z" fill="url(#${u}-hull)"/>
  <path d="M129.6 59.2 L147.6 61.8 L149 64 L130.6 62.2 Z" fill="${top}" opacity="0.85"/>
  <path d="M131 66.6 L152.2 67.4 L153 68.4 L131 67.2 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M9.6 62.6 L42.8 59.2 M46.6 59 L84.6 58.4 M88.6 58.4 L125.6 59 M129.8 59.2 L147.6 61.8" fill="none" stroke="url(#${u}-bronze)" stroke-width="1.4" stroke-linecap="round" opacity="0.9"/>
  ${rivetRow([16, 26, 36], 64.6, p)}
  ${rivetRow([54, 66, 78], 63.4, p)}
  ${rivetRow([96, 108, 118], 63.2, p)}
  ${rivetRow([136, 145], 64.8, p)}
  <!-- скошенная лобовая броня и белый блик -->
  <path d="M128.4 36.8 L145 46.6 L152.6 59 L153.4 66.6 L139 67.4 L135 56 L124 37.8 Z" fill="${p.highlight}" opacity="0.3"/>
  <path d="M129.6 38 L144.2 46.8 L151 57.4" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.92"/>
  <path d="M132.4 43 L138.4 47.6" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>
  <!-- декор корпуса: броневая полоса и заклёпки -->
  <path d="M26 52.4 H128" fill="none" stroke="url(#${u}-bronze)" stroke-width="3.4" stroke-linecap="round" opacity="0.88"/>
  ${rivetRow([32, 48, 64, 80, 96, 112, 124], 48.4, p, 1.2)}
  <path d="M50 55.4 V62 M82 55.4 V62 M114 55.4 V62" stroke="${p.deep}" stroke-width="1.2" opacity="0.35"/>
  <!-- контактная тень башни остаётся на корпусе при повороте башни (yaw) -->
  <ellipse cx="84" cy="43.4" rx="32" ry="4.8" fill="${p.deep}" opacity="0.42"/>`,
      turretBack: `
  ${backSilhouette(turretMain, p)}`,
      barrel: `
  <!-- короткий толстый мортирный ствол -->
  <rect x="114" y="19.6" width="35" height="16.8" rx="3.2" fill="url(#${u}-metal)"/>
  <rect x="117" y="21.2" width="27" height="2.6" rx="1.3" fill="#ffffff" opacity="0.45"/>
  <rect x="127" y="18.4" width="5.6" height="19.2" rx="1.6" fill="url(#${u}-bronze)"/>
  <rect x="143" y="18.4" width="5.6" height="19.2" rx="1.6" fill="url(#${u}-bronze)"/>
  <rect x="147" y="15.8" width="10.4" height="24.4" rx="4.2" fill="url(#${u}-metal)"/>
  <ellipse cx="155.4" cy="28" rx="3.4" ry="9.6" fill="${p.deep}"/>
  <rect x="149" y="17.6" width="6" height="2.4" rx="1.2" fill="#ffffff" opacity="0.45"/>
  ${rivet(149.4, 21, p, 1)}
  ${rivet(149.4, 35, p, 1)}${MUZZLE_SLOT}`,
      turretFront: `
  <!-- массивная тяжёлая башня -->
  <path d="${turretMain}" fill="url(#${u}-turret)"/>
  <path d="M56.4 15.8 L101.4 15 L114.6 22 L72 24 Z" fill="${top}" opacity="0.95"/>
  <path d="M41 41.8 L124 41.8 L124 43.8 L40 43.8 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M50 30 L58 18.4" fill="none" stroke="${p.highlight}" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>
  <path d="M48 36.6 Q84 31.8 120 35.6 L121 39.2 Q84 35.4 47 40 Z" fill="url(#${u}-bronze)" opacity="0.88"/>
  ${rivetRow([52, 64, 76, 88, 100, 112, 118], 37.8, p, 1.15)}
  <ellipse cx="72" cy="25.4" rx="9" ry="4.2" fill="${p.dark}" opacity="0.7"/>
  <ellipse cx="72" cy="25.4" rx="6.8" ry="3" fill="url(#${u}-metal)" stroke="${p.deep}" stroke-width="0.8" stroke-opacity="0.5"/>
  <path d="M69 25.4 H75" stroke="${p.deep}" stroke-width="1" opacity="0.65"/>
  <rect x="90" y="27.4" width="10" height="3.4" rx="1.4" fill="${p.accent}" opacity="0.85"/>
  <rect x="91" y="28.2" width="6" height="1" rx="0.5" fill="${p.highlight}" opacity="0.7"/>
  <path d="M57 34.4l6-2M100 24.6l7 1.8" fill="none" stroke="${p.highlight}" stroke-width="1.4" stroke-linecap="round" opacity="0.6"/>
  <path d="M47 22.4 L44.4 8.8" fill="none" stroke="${p.metalDark}" stroke-width="1.4" stroke-linecap="round"/>
  <circle cx="44.3" cy="8.4" r="1.2" fill="${p.accent}"/>
  <!-- маска ствола -->
  <rect x="108" y="16.4" width="12.5" height="23.2" rx="3.4" fill="url(#${u}-bronze)"/>
  <path d="M110 18.4 H118.4" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.5"/>
  ${rivet(111.5, 21.5, p, 1.1)}
  ${rivet(111.5, 34.5, p, 1.1)}
  ${rivet(117, 21.5, p, 1.1)}
  ${rivet(117, 34.5, p, 1.1)}`,
    },
  };
}

// --- Гроза: крупная квадратная пусковая установка РСЗО на 6 ракет вместо ствола ---

function grozaData(p: TankPalette, u: string): RawTankData {
  const top = shadeColor(p.main, 0.2);
  const bottom = shadeColor(p.main, -0.25);
  const launcherTop = shadeColor(p.metalLight, 0.08);
  const tubeCols = [91, 110, 129];
  const tubeRows = [21.5, 36.5];
  const tubes = tubeRows
    .flatMap((y) =>
      tubeCols.map(
        (x) => `
      <circle cx="${x}" cy="${y}" r="6.4" fill="${p.metalDark}"/>
      <circle cx="${x}" cy="${y}" r="5.2" fill="#1e0638" stroke="${p.metal}" stroke-width="1.2"/>
      <circle cx="${x}" cy="${y}" r="3.2" fill="url(#${u}-warhead)"/>
      <circle cx="${x - 1}" cy="${y - 1}" r="1" fill="#ffffff" opacity="0.8"/>`,
      ),
    )
    .join('');
  const turretMain = 'M56 45 L62 33.6 L94 31.4 L114 36 L121 45 Z';
  return {
    defs: `${baseDefs(p, u)}
  <defs>
    <linearGradient id="${u}-launcher" x1="0.15" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="${launcherTop}"/>
      <stop offset="0.35" stop-color="${p.accent}"/>
      <stop offset="0.82" stop-color="${p.accentDark}"/>
      <stop offset="1" stop-color="${p.deep}"/>
    </linearGradient>
    <linearGradient id="${u}-warhead" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fef08a"/>
      <stop offset="0.5" stop-color="#fb923c"/>
      <stop offset="1" stop-color="#dc2626"/>
    </linearGradient>
  </defs>`,
    geometry: {
      pivot: { x: 105, y: 33 },
      shadow: { x: 82, y: 90 },
      muzzle: { x: 146, y: 29 },
      barrelOverTurret: true,
    },
    muzzle: { x: 146, y: 29, scale: 0.95, barrels: [-7.5, 7.5] },
    layers: {
      shadow: `
  <ellipse cx="82" cy="90" rx="68" ry="5.3" fill="#100620" opacity="0.35"/>`,
      tracks: `
  <!-- гусеничная рама -->
  ${trackBelt(16, 65, 128, 21, p, u)}
  ${roadWheels([32, 56, 80, 104, 128], 75.1, 7.6, p, u)}
  ${treadMarks(range(28, 124, 11), 66.2, 6.4, 2, p.trackDark, 0.62)}
  ${treadMarks(range(28, 124, 11), 82.2, 6.4, 2, p.main, 0.3)}`,
      hull: `
  <!-- бронированный корпус -->
  <path d="M14 70 L18 55 L32 48.4 L84 44 L126 44 L146 51.6 L154 61.6 Q155.4 66 150 70 Z" fill="url(#${u}-hull)"/>
  <path d="M18.4 55.2 L32 49 L83.6 44.6 L125 44.6 L140 50 L96 53 L40 57.6 L16 62.4 Z" fill="${top}" opacity="0.92"/>
  <path d="M15.4 68 H152 L150.4 70.4 H14.6 Z" fill="${bottom}" opacity="0.92"/>
  <!-- кормовой отсек -->
  <path d="M14 64 L14 55 L18 51 L36 47.6 L40 51 L40 64 Z" fill="url(#${u}-hull)"/>
  <path d="M18 51.6 L35.4 48.6 L38 51.4 L38 54.4 L16 58.4 Z" fill="${top}" opacity="0.65"/>
  <path d="M18 59.4 H38 M18 61.8 H38" stroke="${p.deep}" stroke-width="1.4" opacity="0.45"/>
  <!-- надгусеничные полки -->
  <path d="M12 65.4 L21 61.8 H56 L60 65.4 Z" fill="${top}" opacity="0.85"/>
  <path d="M12 65.4 H60 L59 67.4 H13.4 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M106 62 L144 62 L152 66.4 L148 68.8 L104 67.2 Z" fill="url(#${u}-hull)"/>
  <path d="M108 62.8 L143.4 62.8 L149.6 65.8 L111 65.6 Z" fill="${top}" opacity="0.8"/>
  <!-- скошенная лобовая броня и белый блик -->
  <path d="M127 44.8 L145.6 52 L153 61.6 L153.6 66 L138 67 L134 56 L123 45.8 Z" fill="${p.highlight}" opacity="0.32"/>
  <path d="M128.4 46 L144.4 52.4 L151.4 61" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.92"/>
  <path d="M131.4 49.8 L137 53.2" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>
  <!-- фиолетовые полосы и звезда на борту -->
  <path d="M42 62 L72 48.6 L80 48.8 L50 62.4 Z" fill="${p.accent}"/>
  <path d="M54 63 L82 50.6 L87 50.8 L59 63.4 Z" fill="${p.accentDark}" opacity="0.9"/>
  <path d="M38 56l7-3M46 58l7-3" fill="none" stroke="${p.deep}" stroke-width="1.6" stroke-linecap="round" opacity="0.4"/>
  <path d="M98 52.4 L99.6 55.8 L103.4 56.2 L100.6 58.8 L101.4 62.6 L98 60.8 L94.6 62.6 L95.4 58.8 L92.6 56.2 L96.4 55.8 Z" fill="${p.highlight}" opacity="0.9" stroke="${p.deep}" stroke-width="0.6" stroke-opacity="0.35"/>
  <path d="M112 58.6l12-2.6" fill="none" stroke="${p.accent}" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>
  <!-- контактная тень башни остаётся на корпусе при повороте башни (yaw) -->
  <ellipse cx="88" cy="45" rx="27" ry="4.6" fill="${p.deep}" opacity="0.4"/>`,
      turretBack: `
  ${backSilhouette(turretMain, p)}`,
      turretFront: `
  <!-- низкая башня-основание под пусковую установку -->
  <path d="${turretMain}" fill="url(#${u}-turret)"/>
  <path d="M63 34.2 L93.6 32.2 L109.6 36 L76 39 Z" fill="${top}" opacity="0.95"/>
  <path d="M57 43.4 L120.4 43.4 L121 45.6 L56 45.6 Z" fill="${bottom}" opacity="0.9"/>
  <path d="M66 39 L71.6 33.4" fill="none" stroke="${p.highlight}" stroke-width="2" stroke-linecap="round" opacity="0.82"/>
  <circle cx="86" cy="37.4" r="4.4" fill="${p.accentDark}" opacity="0.8"/>
  <circle cx="86" cy="37.4" r="2.4" fill="${p.main}"/>
  <!-- поворотный кронштейн установки -->
  <rect x="96" y="25" width="18" height="15" rx="3" fill="url(#${u}-metal)"/>
  <rect x="98" y="26.6" width="13" height="2" rx="1" fill="#ffffff" opacity="0.45"/>
  <circle cx="105" cy="34" r="2.4" fill="${p.deep}" opacity="0.7"/>`,
      barrel: `
  <!-- крупная квадратная пусковая установка РСЗО на 6 ракет -->
  <g transform="rotate(-7 108 29)">
    <rect x="74" y="7" width="72" height="44" rx="6" fill="url(#${u}-launcher)" stroke="${p.metalDark}" stroke-width="1.4"/>
    <path d="M78 8.4 H142 L144.4 13 H75.6 Z" fill="${launcherTop}" opacity="0.95"/>
    <path d="M75.6 45 H144.4 L142 49.6 H78 Z" fill="${bottom}" opacity="0.92"/>
    <rect x="80" y="12" width="60" height="33" rx="4" fill="${p.deep}" opacity="0.55" stroke="${p.metalDark}" stroke-width="1.4"/>
    ${tubes}
    <rect x="80" y="43.4" width="60" height="2.2" rx="1.1" fill="${p.main}" opacity="0.95"/>
    <rect x="92" y="4.8" width="36" height="3.2" rx="1.6" fill="url(#${u}-metal)"/>
    <rect x="94" y="5.6" width="30" height="1" rx="0.5" fill="#ffffff" opacity="0.5"/>
    <circle cx="78.6" cy="11.4" r="1.4" fill="${p.deep}" opacity="0.6"/>
    <circle cx="141.4" cy="11.4" r="1.4" fill="${p.deep}" opacity="0.6"/>
    <circle cx="78.6" cy="47" r="1.4" fill="${p.deep}" opacity="0.6"/>
    <circle cx="141.4" cy="47" r="1.4" fill="${p.deep}" opacity="0.6"/>${MUZZLE_SLOT}
  </g>
  <path d="M151 12l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" fill="#fef08a" opacity="0.85"/>`,
    },
  };
}

const TANK_DATA_DRAWERS: Readonly<Record<TankId, (palette: TankPalette, uid: string) => RawTankData>> = {
  avanguard: avanguardData,
  cryo: cryoData,
  inferno: infernoData,
  titan: titanData,
  groza: grozaData,
};

function sparklesSvg(): string {
  return `
  <g fill="#fffbe6" opacity="0.95">
    <path d="M15 12l1.6 3.2 3.2 1.6-3.2 1.6L15 21.6l-1.6-3.2-3.2-1.6 3.2-1.6z"/>
    <path d="M145 8l1.3 2.6 2.6 1.3-2.6 1.3-1.3 2.6-1.3-2.6-2.6-1.3 2.6-1.3z"/>
    <circle cx="132" cy="17" r="1.4"/>
    <circle cx="27" cy="27" r="1.2"/>
  </g>`;
}

// Полупрозрачные камуфляжные полосы/пятна поверх hull/turretFront/barrel.
function camoDecorHullSvg(): string {
  return `
  <g class="tt-tank-decor tt-tank-decor--camo" pointer-events="none">
    <path d="M24 56 L54 48 L68 51 L44 63 Z" fill="#1a2e05" opacity="0.35"/>
    <path d="M76 48 L104 46 L116 50 L90 56 Z" fill="#1a2e05" opacity="0.32"/>
    <path d="M112 58 L140 52 L148 59 L124 65 Z" fill="#1a2e05" opacity="0.32"/>
    <path d="M34 46 L56 42 L64 46 L44 50 Z" fill="#d6c68a" opacity="0.22"/>
    <path d="M86 58 L122 52 L132 57 L100 64 Z" fill="#d6c68a" opacity="0.2"/>
  </g>`;
}

function camoTurretSvg(): string {
  return `
  <g class="tt-tank-decor tt-tank-decor--camo" pointer-events="none">
    <path d="M68 32 L84 29 L94 33 L78 37 Z" fill="#1a2e05" opacity="0.32"/>
    <path d="M84 36 L100 33 L104 37 L88 40 Z" fill="#d6c68a" opacity="0.2"/>
  </g>`;
}

function camoBarrelSvg(): string {
  return `
  <g class="tt-tank-decor tt-tank-decor--camo" pointer-events="none">
    <path d="M118 28 L130 26.6 L136 29 L124 31.4 Z" fill="#1a2e05" opacity="0.34"/>
    <path d="M126 32 L140 29.6 L144 31.6 L130 34 Z" fill="#d6c68a" opacity="0.2"/>
  </g>`;
}

// Неоновые светящиеся линии на корпусе/башне/стволе + glow-фильтр с уникальным id.
function neonDefsSvg(uid: string): string {
  return `
  <defs>
    <filter id="${uid}-neon-glow" x="-30%" y="-40%" width="160%" height="180%" color-interpolation-filters="sRGB">
      <feGaussianBlur stdDeviation="2.2" result="neonBlur"/>
      <feMerge>
        <feMergeNode in="neonBlur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>`;
}

function neonHullSvg(uid: string): string {
  return `
  <g class="tt-tank-decor tt-tank-decor--neon" pointer-events="none">
    <g filter="url(#${uid}-neon-glow)" fill="none" stroke-linecap="round">
      <path d="M28 55 H132" stroke="#22d3ee" stroke-width="3" opacity="0.75"/>
      <path d="M42 63 H120" stroke="#f0abfc" stroke-width="2.4" opacity="0.7"/>
      <path d="M62 48 H110" stroke="#22d3ee" stroke-width="1.8" opacity="0.5"/>
    </g>
    <g fill="none" stroke-linecap="round">
      <path d="M28 55 H132" stroke="#a5f3fc" stroke-width="1.2" opacity="0.95"/>
      <path d="M42 63 H120" stroke="#fdf4ff" stroke-width="1" opacity="0.9"/>
    </g>
  </g>`;
}

function neonTurretSvg(uid: string): string {
  return `
  <g class="tt-tank-decor tt-tank-decor--neon" pointer-events="none">
    <g filter="url(#${uid}-neon-glow)" fill="none" stroke-linecap="round">
      <path d="M66 34 H102" stroke="#f0abfc" stroke-width="2.4" opacity="0.72"/>
      <path d="M74 38 H94" stroke="#22d3ee" stroke-width="1.8" opacity="0.65"/>
    </g>
    <path d="M66 34 H102" fill="none" stroke="#fdf4ff" stroke-width="1" stroke-linecap="round" opacity="0.9"/>
  </g>`;
}

function neonBarrelSvg(uid: string): string {
  return `
  <g class="tt-tank-decor tt-tank-decor--neon" pointer-events="none">
    <path d="M116 31.6 H138" fill="none" stroke="#22d3ee" stroke-width="4" stroke-linecap="round" opacity="0.55" filter="url(#${uid}-neon-glow)"/>
    <path d="M116 31.6 H138" fill="none" stroke="#a5f3fc" stroke-width="1.4" stroke-linecap="round" opacity="0.95"/>
  </g>`;
}

// Золотая корона-декор поверх башни (искры добавляются в TankLayerSet.sparkles).
function goldenCrownSvg(): string {
  return `
  <g class="tt-tank-decor tt-tank-decor--golden" pointer-events="none">
    <path d="M102 15 L100 6 L107 10 L112 3.4 L117 10 L124 6 L122 15 Z" fill="#fbbf24" stroke="#92400e" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M102 15 L100 6 L107 10 L112 3.4 L117 10 L124 6 L122 15 Z" fill="none" stroke="#fde68a" stroke-width="0.6" stroke-linejoin="round" opacity="0.9"/>
    <rect x="101.4" y="14.6" width="21.2" height="3.2" rx="1.1" fill="#f59e0b" stroke="#92400e" stroke-width="0.6"/>
    <circle cx="112" cy="3.4" r="1.5" fill="#fff7cc"/>
    <circle cx="100" cy="6" r="1.1" fill="#fef3c7"/>
    <circle cx="124" cy="6" r="1.1" fill="#fef3c7"/>
    <path d="M106.4 11.4 L112 5.6 L110.2 11.4 Z" fill="#fde68a" opacity="0.75"/>
  </g>`;
}

interface SkinDecorMarkup {
  defs: string;
  hull: string;
  turretFront: string;
  barrel: string;
}

/** Пост-обработка слоёв: добавляет декор выбранного скина без изменения рисователей. */
function buildSkinDecor(skin: SkinId, uid: string): SkinDecorMarkup {
  switch (skin) {
    case 'camo':
      return {
        defs: '',
        hull: camoDecorHullSvg(),
        turretFront: camoTurretSvg(),
        barrel: camoBarrelSvg(),
      };
    case 'neon':
      return {
        defs: neonDefsSvg(uid),
        hull: neonHullSvg(uid),
        turretFront: neonTurretSvg(uid),
        barrel: neonBarrelSvg(uid),
      };
    case 'golden':
      return {
        defs: '',
        hull: '',
        turretFront: goldenCrownSvg(),
        barrel: '',
      };
    default:
      return { defs: '', hull: '', turretFront: '', barrel: '' };
  }
}

/**
 * Собирает разбитые по слоям SVG-фрагменты танка с уникальными id градиентов.
 * Используется 2.5D-ригом Ангара; tankSvg() склеивает те же слои в обратном порядке
 * так, чтобы статичная картинка осталась прежней.
 */
export function buildTankLayers(
  tankId: string,
  skin: SkinId,
  uid: string,
  opts: BuildTankLayersOptions = {},
): TankLayerSet {
  const resolvedId = resolveTankId(tankId);
  const resolvedSkin = resolveSkinId(skin);
  const palette = getSkinPalette(resolvedSkin, resolvedId);
  const raw = TANK_DATA_DRAWERS[resolvedId](palette, uid);
  const decor = buildSkinDecor(resolvedSkin, uid);
  const barrel =
    raw.layers.barrel.replace(
      MUZZLE_SLOT,
      opts.muzzleFlash === true ? muzzleFlashMarkup(palette, raw.muzzle) : '',
    ) + decor.barrel;
  return {
    tankId: resolvedId,
    skin: resolvedSkin,
    golden: resolvedSkin === 'golden',
    defs: raw.defs + decor.defs,
    layers: {
      ...raw.layers,
      hull: raw.layers.hull + decor.hull,
      turretFront: raw.layers.turretFront + decor.turretFront,
      barrel,
    },
    geometry: raw.geometry,
    sparkles: resolvedSkin === 'golden' ? sparklesSvg() : '',
  };
}

function resolveWidth(opts: TankSvgOptions): number {
  if (opts.width !== undefined && Number.isFinite(opts.width) && opts.width > 0) {
    return opts.width;
  }
  if (opts.height !== undefined && Number.isFinite(opts.height) && opts.height > 0) {
    return opts.height / ASPECT;
  }
  return DEFAULT_WIDTH;
}

function resolveHeight(opts: TankSvgOptions, width: number): number {
  if (opts.height !== undefined && Number.isFinite(opts.height) && opts.height > 0) {
    return opts.height;
  }
  return width * ASPECT;
}

function formatSize(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/**
 * Возвращает inline-SVG танка по каноническому id (avanguard/cryo/inferno/titan/groza).
 * Неизвестный id безопасно отображается как Авангард (fallback).
 * skin выбирает палитру и декор (default/camo/neon/golden); golden=true — совместимость.
 */
export function tankSvg(tankId: string, opts: TankSvgOptions = {}): SVGElement {
  const known = (TANK_IDS as readonly string[]).includes(tankId);
  const skin = resolveSkinId(opts.skin, opts.golden === true);
  const uid = nextTankUid();
  const set = buildTankLayers(tankId, skin, uid);
  const width = resolveWidth(opts);
  const height = resolveHeight(opts, width);
  const skinName = set.skin !== 'default' ? getSkinDef(set.skin)?.name : undefined;

  // Порядок слоёв как в исходной отрисовке: ствол под башней, у РСЗО — поверх неё.
  const order: readonly TankLayerKey[] = set.geometry.barrelOverTurret
    ? ['shadow', 'tracks', 'hull', 'turretBack', 'turretFront', 'barrel']
    : ['shadow', 'tracks', 'hull', 'turretBack', 'barrel', 'turretFront'];
  const body = order.map((key) => set.layers[key]).join('');

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`);
  svg.setAttribute('width', formatSize(width));
  svg.setAttribute('height', formatSize(height));
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    `${getTankDisplayName(set.tankId)}${skinName ? ` (${skinName})` : ''}`,
  );
  const classes = [
    'tt-tank-svg',
    `tt-tank-svg--${set.tankId}`,
    `tt-tank-svg--skin-${set.skin}`,
    known ? '' : 'tt-tank-svg--fallback',
    opts.className ?? '',
  ].filter(Boolean);
  svg.setAttribute('class', classes.join(' '));
  svg.setAttribute('data-tank', set.tankId);
  svg.setAttribute('data-skin', set.skin);
  if (set.golden) {
    svg.setAttribute('data-golden', 'true');
  }
  svg.innerHTML = `${set.defs}${body}${set.sparkles}`;
  return svg;
}
