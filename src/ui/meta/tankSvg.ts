// Inline-SVG силуэты 5 танков мета-игры (Tank Stars style) и золотой скин.
// Без внешних ассетов: объём рисуется градиентами и бликами, id градиентов уникальны на вызов.

import { TANK_IDS, type TankId } from '../../meta/types';

export interface TankSvgOptions {
  width?: number;
  height?: number;
  golden?: boolean;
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

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEWBOX_WIDTH = 160;
const VIEWBOX_HEIGHT = 96;
const ASPECT = VIEWBOX_HEIGHT / VIEWBOX_WIDTH;
const DEFAULT_WIDTH = 160;

const TANK_NAMES: Readonly<Record<TankId, string>> = {
  avanguard: 'Авангард',
  cryo: 'Крио',
  inferno: 'Инферно',
  titan: 'Титан',
  groza: 'Гроза',
};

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

let tankUidSeq = 0;

function nextTankUid(): string {
  tankUidSeq += 1;
  return `tt-tank${tankUidSeq}`;
}

function isTankId(value: string): value is TankId {
  return (TANK_IDS as readonly string[]).includes(value);
}

function range(start: number, end: number, step: number): number[] {
  const values: number[] = [];
  for (let value = start; value <= end; value += step) {
    values.push(value);
  }
  return values;
}

function baseDefs(p: TankPalette, u: string): string {
  return `
  <defs>
    <linearGradient id="${u}-hull" x1="0.06" y1="0" x2="0.62" y2="1">
      <stop offset="0" stop-color="${p.light}"/>
      <stop offset="0.36" stop-color="${p.main}"/>
      <stop offset="0.76" stop-color="${p.dark}"/>
      <stop offset="1" stop-color="${p.deep}"/>
    </linearGradient>
    <linearGradient id="${u}-turret" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="${p.highlight}"/>
      <stop offset="0.32" stop-color="${p.main}"/>
      <stop offset="0.8" stop-color="${p.dark}"/>
      <stop offset="1" stop-color="${p.deep}"/>
    </linearGradient>
    <linearGradient id="${u}-metal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.metalLight}"/>
      <stop offset="0.38" stop-color="${p.metal}"/>
      <stop offset="0.74" stop-color="${p.metalDark}"/>
      <stop offset="1" stop-color="${p.deep}"/>
    </linearGradient>
    <linearGradient id="${u}-track" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.trackLight}"/>
      <stop offset="0.5" stop-color="${p.track}"/>
      <stop offset="1" stop-color="${p.trackDark}"/>
    </linearGradient>
    <radialGradient id="${u}-wheel" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stop-color="${p.light}"/>
      <stop offset="0.55" stop-color="${p.dark}"/>
      <stop offset="1" stop-color="${p.trackDark}"/>
    </radialGradient>
  </defs>`;
}

function wheelSet(xs: readonly number[], cy: number, r: number, p: TankPalette, u: string): string {
  const hub = (r * 0.42).toFixed(1);
  const pin = (r * 0.17).toFixed(1);
  return xs
    .map(
      (cx) =>
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${u}-wheel)"/><circle cx="${cx}" cy="${cy}" r="${hub}" fill="${p.metalDark}" opacity="0.85"/><circle cx="${cx}" cy="${cy}" r="${pin}" fill="${p.light}"/>`,
    )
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

// --- Авангард: классический сбалансированный танк, округлая башня, один ствол ---

function avanguardSvg(p: TankPalette, u: string): string {
  return `
  <ellipse cx="80" cy="89" rx="66" ry="5.5" fill="#12071f" opacity="0.32"/>
  ${baseDefs(p, u)}
  <rect x="92" y="26" width="54" height="10" rx="3" fill="url(#${u}-metal)"/>
  <rect x="93.5" y="27.4" width="48" height="2.2" rx="1.1" fill="#ffffff" opacity="0.45"/>
  <rect x="102" y="24.4" width="5.2" height="13.2" rx="2.2" fill="url(#${u}-hull)"/>
  <rect x="133" y="22" width="17" height="18" rx="4.2" fill="url(#${u}-metal)"/>
  <rect x="135" y="24.4" width="13" height="2" rx="1" fill="#ffffff" opacity="0.4"/>
  <rect x="135.2" y="28.4" width="3.2" height="5.6" rx="1.3" fill="${p.deep}" opacity="0.75"/>
  <rect x="140.6" y="28.4" width="3.2" height="5.6" rx="1.3" fill="${p.deep}" opacity="0.75"/>
  <rect x="146" y="28.4" width="2.4" height="5.6" rx="1.2" fill="${p.deep}" opacity="0.65"/>
  <rect x="16" y="63" width="128" height="23" rx="11.5" fill="url(#${u}-track)"/>
  <path d="M24 65.6h112" fill="none" stroke="${p.highlight}" stroke-width="1.8" stroke-linecap="round" opacity="0.25"/>
  ${treadMarks(range(26, 128, 12), 65.4, 7, 2, p.trackDark, 0.55)}
  ${treadMarks(range(26, 128, 12), 81.4, 7, 2, p.highlight, 0.22)}
  ${wheelSet([34, 57, 80, 103, 126], 74.5, 7.8, p, u)}
  <path d="M20 70 L26 52 Q29 42 43 40 L102 40 Q118 40 130 50 L146 62 Q151 65 147 70 Z" fill="url(#${u}-hull)"/>
  <path d="M27.5 50 Q32 43 44 41.8 L100 41.8 Q114 41.8 124 47.4" fill="none" stroke="${p.highlight}" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>
  <path d="M22 68.4 H146" fill="none" stroke="${p.deep}" stroke-width="3.2" stroke-linecap="round" opacity="0.55"/>
  <path d="M130 50 L146 62 Q151 65 147 70 L135 70 L132 61 L124 49.6 Z" fill="${p.highlight}" opacity="0.32"/>
  <path d="M130.6 50.6 L143.6 61.2" fill="none" stroke="${p.highlight}" stroke-width="1.4" stroke-linecap="round" opacity="0.8"/>
  <path d="M36 61 L44 53 M44 61 L52 53" fill="none" stroke="${p.deep}" stroke-width="2.2" stroke-linecap="round" opacity="0.38"/>
  <circle cx="82" cy="55" r="7.2" fill="${p.deep}" opacity="0.28"/>
  <path d="M82 50.4 L83.7 53.9 L87.5 54.4 L84.7 57 L85.4 60.7 L82 58.9 L78.6 60.7 L79.3 57 L76.5 54.4 L80.3 53.9 Z" fill="${p.highlight}" opacity="0.9"/>
  <circle cx="64" cy="48.4" r="1" fill="${p.deep}" opacity="0.45"/>
  <circle cx="104" cy="48.4" r="1" fill="${p.deep}" opacity="0.45"/>
  <ellipse cx="82" cy="40.4" rx="27" ry="5.6" fill="${p.deep}" opacity="0.45"/>
  <path d="M58 40 Q58 22 82 19 Q104 22 106 40 Z" fill="url(#${u}-turret)"/>
  <path d="M64 31 Q70 23 81 21.6" fill="none" stroke="${p.highlight}" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>
  <ellipse cx="82" cy="40" rx="24.5" ry="4.8" fill="url(#${u}-hull)"/>
  <ellipse cx="82" cy="40" rx="24.5" ry="4.8" fill="none" stroke="${p.deep}" stroke-width="1" opacity="0.35"/>
  <circle cx="84" cy="31.4" r="6.6" fill="${p.dark}" opacity="0.6"/>
  <circle cx="84" cy="31.4" r="5.4" fill="url(#${u}-metal)" stroke="${p.deep}" stroke-width="1" stroke-opacity="0.45"/>
  <circle cx="84" cy="31.4" r="1.9" fill="${p.deep}" opacity="0.7"/>
  <path d="M72 23.4 L73.4 14.6" fill="none" stroke="${p.metal}" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="73.5" cy="13.8" r="1.8" fill="${p.light}"/>`;
}

// --- Крио: неоново-голубой, ледяные шипы на корме, гранёная башня с кристаллом ---

function cryoSvg(p: TankPalette, u: string): string {
  return `
  <ellipse cx="82" cy="89" rx="64" ry="5.2" fill="#06182b" opacity="0.34"/>
  ${baseDefs(p, u)}
  <defs>
    <linearGradient id="${u}-glow" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ecfeff"/>
      <stop offset="0.5" stop-color="${p.glow}"/>
      <stop offset="1" stop-color="${p.dark}"/>
    </linearGradient>
  </defs>
  <path d="M26 56 L11 29 L34 47 Z" fill="${p.light}"/>
  <path d="M26 56 L11 29 L20 49 Z" fill="${p.accent}" opacity="0.6"/>
  <path d="M38 50 L33 21 L48 43 Z" fill="${p.main}"/>
  <path d="M38 50 L33 21 L40 44 Z" fill="${p.highlight}" opacity="0.6"/>
  <rect x="104" y="30" width="48" height="8" rx="3" fill="url(#${u}-metal)"/>
  <rect x="105.5" y="31.2" width="42" height="1.8" rx="0.9" fill="#ffffff" opacity="0.5"/>
  <rect x="114" y="27.6" width="4.6" height="12.8" rx="2" fill="url(#${u}-hull)"/>
  <rect x="128" y="27.6" width="3.6" height="12.8" rx="1.8" fill="${p.accent}" opacity="0.85"/>
  <rect x="143" y="26.4" width="12" height="15.2" rx="3.4" fill="url(#${u}-metal)"/>
  <rect x="146.4" y="29.6" width="4" height="8.8" rx="2" fill="${p.glow}"/>
  <rect x="144.6" y="27.6" width="8.8" height="1.8" rx="0.9" fill="#ffffff" opacity="0.5"/>
  <rect x="18" y="64" width="124" height="22" rx="11" fill="url(#${u}-track)"/>
  <path d="M27 66.8h106" fill="none" stroke="${p.highlight}" stroke-width="1.8" stroke-linecap="round" opacity="0.28"/>
  ${treadMarks(range(28, 124, 12), 66.2, 7, 2, p.trackDark, 0.55)}
  ${treadMarks(range(28, 124, 12), 82, 7, 2, p.highlight, 0.2)}
  ${wheelSet([36, 64, 92, 120], 75, 8.4, p, u)}
  <path d="M18 70 L28 53 L50 43 L112 43 L138 53 L149 63 Q152 67 147 70 Z" fill="url(#${u}-hull)"/>
  <path d="M28.6 53 L50 43.6 L111 43.6 L132 51.4 L96 54.6 L44 57 Z" fill="${p.highlight}" opacity="0.32"/>
  <path d="M50 44.6 L110 44.6" fill="none" stroke="${p.highlight}" stroke-width="2" stroke-linecap="round" opacity="0.9"/>
  <path d="M20 68.4 H147" fill="none" stroke="${p.deep}" stroke-width="3" stroke-linecap="round" opacity="0.55"/>
  <path d="M138 53 L149 63 Q152 67 147 70 L135 70 L132 59 Z" fill="${p.highlight}" opacity="0.3"/>
  <path d="M60 45 L55 68 M98 45 L103 68" fill="none" stroke="${p.deep}" stroke-width="1.4" opacity="0.3"/>
  <g transform="translate(78 58)" fill="none" stroke="${p.highlight}" stroke-width="1.7" stroke-linecap="round" opacity="0.92">
    <path d="M-6 0H6M0 -6V6M-4.2 -4.2L4.2 4.2M4.2 -4.2L-4.2 4.2"/>
    <circle cx="0" cy="0" r="2.1" fill="${p.highlight}" stroke="none"/>
  </g>
  <ellipse cx="86" cy="43.4" rx="25" ry="5" fill="${p.deep}" opacity="0.42"/>
  <path d="M62 43 L70 27 L90 21 L107 29 L114 43 Z" fill="url(#${u}-turret)"/>
  <path d="M70.6 28 L89.6 22.4 L103 28.6 L78 34 Z" fill="${p.highlight}" opacity="0.42"/>
  <path d="M66 36 L76 27.6" fill="none" stroke="${p.highlight}" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
  <circle cx="88" cy="33" r="7" fill="${p.deep}" opacity="0.65"/>
  <circle cx="88" cy="33" r="5.4" fill="url(#${u}-glow)"/>
  <circle cx="88" cy="33" r="2.2" fill="#ffffff" opacity="0.85"/>
  <circle cx="69" cy="38.4" r="1" fill="${p.highlight}" opacity="0.7"/>
  <circle cx="104" cy="37.4" r="1" fill="${p.highlight}" opacity="0.7"/>
  <path d="M10 42l1.2 2.4 2.4 1.2-2.4 1.2L10 49.2 8.8 46.8 6.4 45.6l2.4-1.2z" fill="${p.highlight}" opacity="0.85"/>
  <path d="M136 34l.9 1.8 1.8.9-1.8.9-.9 1.8-.9-1.8-1.8-.9 1.8-.9z" fill="#ffffff" opacity="0.75"/>`;
}

// --- Инферно: оранжево-красный, выхлопные трубы с пламенем, агрессивный клин ---

function infernoSvg(p: TankPalette, u: string): string {
  return `
  <ellipse cx="82" cy="89" rx="66" ry="5.5" fill="#1c0703" opacity="0.36"/>
  ${baseDefs(p, u)}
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
  </defs>
  <path d="M34 46 L21 27" fill="none" stroke="${p.metalDark}" stroke-width="9" stroke-linecap="round"/>
  <path d="M34 46 L21 27" fill="none" stroke="url(#${u}-metal)" stroke-width="5.6" stroke-linecap="round"/>
  <path d="M48 42 L41 24" fill="none" stroke="${p.metalDark}" stroke-width="7.4" stroke-linecap="round"/>
  <path d="M48 42 L41 24" fill="none" stroke="url(#${u}-metal)" stroke-width="4.4" stroke-linecap="round"/>
  <path d="M20 25 C14 21 17 15 14 11 C20 13 21 8 21 4.5 C26 10 28 17 24 23 Z" fill="url(#${u}-flame)"/>
  <path d="M41 22 C36 18 38 13 36 9.5 C41 11.5 42 7.5 43 5 C46.5 10 47 16 44 21 Z" fill="url(#${u}-flame)" opacity="0.95"/>
  <rect x="104" y="30" width="44" height="12" rx="3" fill="url(#${u}-metal)"/>
  <rect x="105.5" y="31.6" width="37" height="2.4" rx="1.2" fill="#ffffff" opacity="0.42"/>
  <rect x="112" y="28" width="5" height="16" rx="2" fill="url(#${u}-hull)"/>
  <rect x="126" y="29" width="3" height="14" rx="1.5" fill="${p.glow}" opacity="0.85"/>
  <path d="M144 26 L156 22 Q159.5 21.6 159.5 25.5 L159.5 39.5 Q159.5 43.4 156 43 L144 39 Z" fill="url(#${u}-metal)"/>
  <rect x="147" y="28.6" width="8.5" height="3" rx="1.5" fill="${p.deep}" opacity="0.75"/>
  <rect x="147" y="34" width="8.5" height="3" rx="1.5" fill="${p.deep}" opacity="0.75"/>
  <rect x="20" y="64" width="122" height="22" rx="10" fill="url(#${u}-track)"/>
  <path d="M29 66.8h104" fill="none" stroke="${p.highlight}" stroke-width="1.8" stroke-linecap="round" opacity="0.22"/>
  ${treadMarks(range(28, 126, 12), 66.2, 7, 2, p.trackDark, 0.6)}
  ${treadMarks(range(28, 126, 12), 82, 7, 2, p.highlight, 0.18)}
  ${wheelSet([37, 59, 81, 103, 125], 75, 8, p, u)}
  <path d="M16 70 L32 50 L84 42 L128 46 L148 57 L154 64 Q154 68 150 70 Z" fill="url(#${u}-hull)"/>
  <path d="M32.6 50.6 L84 43 L127 46.8 L140 52.6 L96 54.6 L42 58 Z" fill="${p.highlight}" opacity="0.38"/>
  <path d="M19 68.4 H153" fill="none" stroke="${p.deep}" stroke-width="3.2" stroke-linecap="round" opacity="0.55"/>
  <path d="M128 46.4 L148 57.4 L154 64 Q154 68 150 70 L137 70 L134 59.6 L122 46 Z" fill="${p.highlight}" opacity="0.3"/>
  <path d="M134 50.4 L148 60.4" fill="none" stroke="${p.highlight}" stroke-width="1.4" stroke-linecap="round" opacity="0.8"/>
  <path d="M38 57.6h7M38 61.4h11M52 57.6h6M52 61.4h8" fill="none" stroke="${p.deep}" stroke-width="2.4" stroke-linecap="round" opacity="0.5"/>
  <ellipse cx="118" cy="52" rx="30" ry="8" fill="${p.glow}" opacity="0.16"/>
  <path d="M72 59.6c1.6-2.6 3.4-2.2 4.2-.4 1.2-2 3.2-1.2 3.4.8.2 2.2-2.4 4-4.6 5.2-2-1.6-4.4-3.4-3-5.6z" fill="${p.glow}" opacity="0.85"/>
  <ellipse cx="90" cy="44.4" rx="26" ry="5" fill="${p.deep}" opacity="0.45"/>
  <path d="M64 44 L73 26 L95 20 L111 30 L117 44 Z" fill="url(#${u}-turret)"/>
  <path d="M74 27 L94 21.4 L106 28 L82 34 Z" fill="${p.highlight}" opacity="0.42"/>
  <path d="M69 36 L78 27" fill="none" stroke="${p.highlight}" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>
  <circle cx="92" cy="33.4" r="6.2" fill="url(#${u}-core)" stroke="${p.deep}" stroke-width="1.2" stroke-opacity="0.55"/>
  <circle cx="90.4" cy="31.6" r="1.8" fill="#fff7cc" opacity="0.9"/>
  <path d="M103 25.6l1.4 2.8 2.8 1.4-2.8 1.4-1.4 2.8-1.4-2.8-2.8-1.4 2.8-1.4z" fill="${p.glow}" opacity="0.8"/>`;
}

// --- Титан: оливково-бронзовый тяжёлый танк, толстый ствол, крупная башня ---

function titanSvg(p: TankPalette, u: string): string {
  const rivets = [32, 48, 64, 80, 96, 112, 124]
    .map(
      (x) =>
        `<circle cx="${x}" cy="45" r="1.6" fill="${p.deep}" opacity="0.5"/><circle cx="${x - 0.4}" cy="44.6" r="0.6" fill="${p.highlight}" opacity="0.7"/>`,
    )
    .join('');
  return `
  <ellipse cx="80" cy="90" rx="72" ry="5.5" fill="#141a06" opacity="0.36"/>
  ${baseDefs(p, u)}
  <defs>
    <linearGradient id="${u}-bronze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fde68a"/>
      <stop offset="0.45" stop-color="${p.accent}"/>
      <stop offset="1" stop-color="${p.accentDark}"/>
    </linearGradient>
  </defs>
  <rect x="102" y="20" width="46" height="18" rx="5" fill="url(#${u}-metal)"/>
  <rect x="103.5" y="22.2" width="38" height="3.2" rx="1.6" fill="#ffffff" opacity="0.42"/>
  <rect x="112" y="17.6" width="6" height="22.8" rx="2.4" fill="url(#${u}-bronze)"/>
  <rect x="130" y="17.6" width="6" height="22.8" rx="2.4" fill="url(#${u}-bronze)"/>
  <rect x="143" y="15.6" width="15" height="26.8" rx="4.4" fill="url(#${u}-metal)"/>
  <rect x="150.6" y="20.4" width="4.2" height="17.2" rx="2" fill="${p.deep}" opacity="0.85"/>
  <rect x="144.8" y="17.4" width="11.4" height="2.4" rx="1.2" fill="#ffffff" opacity="0.42"/>
  <circle cx="146" cy="19" r="0.9" fill="${p.deep}" opacity="0.5"/>
  <circle cx="146" cy="39" r="0.9" fill="${p.deep}" opacity="0.5"/>
  <rect x="8" y="62" width="144" height="26" rx="13" fill="url(#${u}-track)"/>
  <path d="M21 65.4h118" fill="none" stroke="${p.highlight}" stroke-width="2" stroke-linecap="round" opacity="0.24"/>
  ${treadMarks(range(20, 136, 14), 64.6, 8, 2.2, p.trackDark, 0.6)}
  ${treadMarks(range(20, 136, 14), 82.8, 8, 2.2, p.highlight, 0.2)}
  ${wheelSet([25, 47, 69, 91, 113, 135], 75.6, 8, p, u)}
  <path d="M12 71 L16 49 Q19 36 38 34 L104 34 Q126 33 141 47 L152 62 Q155 66 150 71 Z" fill="url(#${u}-hull)"/>
  <path d="M20.6 47.4 Q25 37.6 40 36.2 L102 36.2 Q120 35.6 131 44" fill="none" stroke="${p.highlight}" stroke-width="2.6" stroke-linecap="round" opacity="0.8"/>
  <path d="M14 69.4 H151" fill="none" stroke="${p.deep}" stroke-width="3.6" stroke-linecap="round" opacity="0.55"/>
  <path d="M132 40 L144 48 L153 62 Q155 66 150 71 L136 71 L134 58 Z" fill="url(#${u}-bronze)" opacity="0.9"/>
  <path d="M133 41.4 L143 48.4" fill="none" stroke="#fff7cc" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>
  <path d="M26 52.4 H128" fill="none" stroke="url(#${u}-bronze)" stroke-width="3.6" stroke-linecap="round" opacity="0.88"/>
  ${rivets}
  <path d="M44 62.6h14M74 62.6h14" fill="none" stroke="${p.deep}" stroke-width="2.4" stroke-linecap="round" opacity="0.4"/>
  <ellipse cx="84" cy="36.6" rx="31" ry="5.2" fill="${p.deep}" opacity="0.45"/>
  <path d="M46 37 Q46 18 70 15 L96 15 Q116 17 121 37 Z" fill="url(#${u}-turret)"/>
  <path d="M53 29 Q60 19 72 17.4" fill="none" stroke="${p.highlight}" stroke-width="2.6" stroke-linecap="round" opacity="0.82"/>
  <path d="M46.6 31.6 Q84 26.6 120.4 31.6 L121 37.4 Q84 32.4 46 37.4 Z" fill="url(#${u}-bronze)"/>
  <circle cx="72" cy="25.4" r="6.2" fill="${p.dark}" opacity="0.6"/>
  <circle cx="72" cy="25.4" r="5" fill="url(#${u}-metal)" stroke="${p.deep}" stroke-width="1" stroke-opacity="0.45"/>
  <circle cx="72" cy="25.4" r="1.8" fill="${p.deep}" opacity="0.7"/>
  <path d="M57 34.4l6-2M100 25.6l7 1.8" fill="none" stroke="${p.highlight}" stroke-width="1.4" stroke-linecap="round" opacity="0.6"/>`;
}

// --- Гроза: жёлто-фиолетовый ракетный танк, пакет ракет на корме, пусковая установка ---

function grozaSvg(p: TankPalette, u: string): string {
  return `
  <ellipse cx="82" cy="89" rx="66" ry="5.2" fill="#100620" opacity="0.35"/>
  ${baseDefs(p, u)}
  <defs>
    <linearGradient id="${u}-missile" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.45" stop-color="#e2e8f0"/>
      <stop offset="1" stop-color="#94a3b8"/>
    </linearGradient>
    <linearGradient id="${u}-launcher" x1="0.15" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="${p.metalLight}"/>
      <stop offset="0.35" stop-color="${p.accent}"/>
      <stop offset="0.82" stop-color="${p.accentDark}"/>
      <stop offset="1" stop-color="${p.deep}"/>
    </linearGradient>
  </defs>
  <rect x="22" y="38" width="40" height="14" rx="5" fill="url(#${u}-launcher)" transform="rotate(-16 42 45)"/>
  <g transform="rotate(-20 42 32)">
    <rect x="24" y="24" width="40" height="9" rx="3.5" fill="url(#${u}-missile)"/>
    <path d="M64 24 C70 24 75 26.4 78 28.5 C75 30.6 70 33 64 33 Z" fill="#ef4444"/>
    <path d="M27 24 L19 19.6 L24 29 Z" fill="${p.accent}"/>
    <path d="M27 33 L19 37.4 L24 28 Z" fill="${p.accentDark}"/>
    <rect x="34" y="24" width="3.2" height="9" fill="${p.accentDark}" opacity="0.65"/>
    <path d="M28 25.8h26" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.7"/>
    <rect x="24" y="38" width="40" height="9" rx="3.5" fill="url(#${u}-missile)"/>
    <path d="M64 38 C70 38 75 40.4 78 42.5 C75 44.6 70 47 64 47 Z" fill="#ef4444"/>
    <path d="M27 38 L19 33.6 L24 43 Z" fill="${p.accent}"/>
    <path d="M27 47 L19 51.4 L24 42 Z" fill="${p.accentDark}"/>
    <rect x="34" y="38" width="3.2" height="9" fill="${p.accentDark}" opacity="0.65"/>
    <path d="M28 39.8h26" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.7"/>
  </g>
  <g transform="rotate(-5 126 36)">
    <rect x="108" y="26" width="46" height="20" rx="5" fill="url(#${u}-launcher)"/>
    <rect x="110" y="28.4" width="38" height="2.6" rx="1.3" fill="#ffffff" opacity="0.35"/>
    <rect x="114" y="36" width="28" height="3" rx="1.5" fill="${p.main}" opacity="0.95"/>
    <rect x="145" y="23.6" width="11" height="24.8" rx="4.2" fill="url(#${u}-metal)"/>
    <ellipse cx="151" cy="30.4" rx="2.8" ry="3.5" fill="${p.deep}"/>
    <ellipse cx="151" cy="41.6" rx="2.8" ry="3.5" fill="${p.deep}"/>
    <ellipse cx="151" cy="30.4" rx="2.8" ry="3.5" fill="none" stroke="${p.main}" stroke-width="0.8" opacity="0.85"/>
    <ellipse cx="151" cy="41.6" rx="2.8" ry="3.5" fill="none" stroke="${p.main}" stroke-width="0.8" opacity="0.85"/>
  </g>
  <rect x="18" y="65" width="126" height="20" rx="10" fill="url(#${u}-track)"/>
  <path d="M27 67.6h108" fill="none" stroke="${p.main}" stroke-width="1.6" stroke-linecap="round" opacity="0.45"/>
  ${treadMarks(range(28, 126, 12), 67, 7, 2, p.trackDark, 0.6)}
  ${treadMarks(range(28, 126, 12), 81.4, 7, 2, p.main, 0.3)}
  ${wheelSet([38, 66, 94, 122], 75, 8, p, u)}
  <path d="M14 70 L30 54 L84 45 L128 44 L148 52 L154 62 Q154 67 149 70 Z" fill="url(#${u}-hull)"/>
  <path d="M32 54.4 L84 46.4 L126 45.4 L142 50.4 L98 55.4 L38 60 Z" fill="${p.highlight}" opacity="0.55"/>
  <path d="M20 68.4 H152" fill="none" stroke="${p.deep}" stroke-width="3" stroke-linecap="round" opacity="0.5"/>
  <path d="M128 44.4 L148 52.4 L154 62 Q154 67 149 70 L136 70 L133.6 59 L124 44.8 Z" fill="${p.accent}" opacity="0.7"/>
  <path d="M49.6 63.6 L76.4 51.4 L82.8 51.6 L56 64.4 Z" fill="${p.accent}"/>
  <path d="M60 64.6 L86 52.8 L90.6 53 L64 65.2 Z" fill="${p.accentDark}" opacity="0.85"/>
  <path d="M38 56l7-3M46 58l7-3" fill="none" stroke="${p.deep}" stroke-width="1.6" stroke-linecap="round" opacity="0.4"/>
  <path d="M112 58.6l12-2.6" fill="none" stroke="${p.accent}" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>
  <ellipse cx="88" cy="46.4" rx="25" ry="5" fill="${p.deep}" opacity="0.42"/>
  <path d="M66 46 L74 30 L98 26 L114 36 L118 46 Z" fill="url(#${u}-turret)"/>
  <path d="M76 31.2 L97 27.6 L109 34.4 L84 39 Z" fill="${p.highlight}" opacity="0.4"/>
  <path d="M70 38.6 L111 33.4" fill="none" stroke="${p.main}" stroke-width="3" stroke-linecap="round"/>
  <path d="M70 38.6 L111 33.4" fill="none" stroke="#fff7cc" stroke-width="1" stroke-linecap="round" opacity="0.45"/>
  <circle cx="86" cy="35.6" r="4.4" fill="${p.accentDark}" opacity="0.8"/>
  <circle cx="86" cy="35.6" r="2.4" fill="${p.main}"/>
  <path d="M100 22l1.2 2.4 2.4 1.2-2.4 1.2-1.2 2.4-1.2-2.4-2.4-1.2 2.4-1.2z" fill="#fef08a" opacity="0.9"/>`;
}

const TANK_DRAWERS: Readonly<Record<TankId, (palette: TankPalette, uid: string) => string>> = {
  avanguard: avanguardSvg,
  cryo: cryoSvg,
  inferno: infernoSvg,
  titan: titanSvg,
  groza: grozaSvg,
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
 * golden=true перекрашивает танк в золотой скин, сохраняя силуэт.
 */
export function tankSvg(tankId: string, opts: TankSvgOptions = {}): SVGElement {
  const known = isTankId(tankId);
  const resolvedId: TankId = known ? tankId : 'avanguard';
  const golden = opts.golden === true;
  const palette = golden ? GOLDEN_PALETTE : TANK_PALETTES[resolvedId];
  const uid = nextTankUid();
  const width = resolveWidth(opts);
  const height = resolveHeight(opts, width);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`);
  svg.setAttribute('width', formatSize(width));
  svg.setAttribute('height', formatSize(height));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${TANK_NAMES[resolvedId]}${golden ? ' (золотой скин)' : ''}`);
  const classes = [
    'tt-tank-svg',
    `tt-tank-svg--${resolvedId}`,
    known ? '' : 'tt-tank-svg--fallback',
    opts.className ?? '',
  ].filter(Boolean);
  svg.setAttribute('class', classes.join(' '));
  svg.setAttribute('data-tank', resolvedId);
  if (golden) {
    svg.setAttribute('data-golden', 'true');
  }
  svg.innerHTML = `${TANK_DRAWERS[resolvedId](palette, uid)}${golden ? sparklesSvg() : ''}`;
  return svg;
}
