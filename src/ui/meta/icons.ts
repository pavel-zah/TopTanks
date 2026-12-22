// Inline-SVG иконки UI-kit меню (viewBox 0 0 24 24, без внешних ассетов).
// Монохромные иконки используют currentColor, цветные — собственные градиенты с уникальными id.

export const ICON_NAMES = [
  'coin',
  'parts',
  'gem',
  'star',
  'lock',
  'chest',
  'settings',
  'tank',
  'fire',
  'skull',
  'crown',
  'gift',
  'play',
  'back',
  'close',
  'check',
  'plus',
  'arrow-right',
  'shop',
  'progress',
  'achievement',
  'league',
  'weapon',
  'shield',
  'canister',
  'snowflake',
  'fist',
  'arrow-up',
  'flag',
  'trophy',
  'profile',
  'skill',
  'captain',
  'booster',
  'skill-engineer',
  'skill-mechanic',
  'skill-scout',
  'skill-marauder',
  'skill-pyro',
  'skill-lucky',
  'booster-armor',
  'booster-fuel',
  'booster-aim',
  'booster-charge',
  'booster-repair',
  'weapon-airstrike',
  'weapon-barrage',
  'weapon-bazooka',
  'weapon-blizzard',
  'weapon-bunker',
  'weapon-earthquake',
  'weapon-fire',
  'weapon-firestorm',
  'weapon-grenade',
  'weapon-homing',
  'weapon-ice',
  'weapon-laser',
  'weapon-meteor',
  'weapon-mine',
  'weapon-frost-mine',
  'weapon-heavy-mine',
  'weapon-mortar',
  'weapon-rocket',
  'weapon-shotgun',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

const SVG_NS = 'http://www.w3.org/2000/svg';
const DEFAULT_ICON_SIZE = 24;

type IconBuilder = (uid: string) => string;

let iconUidSeq = 0;

function nextIconUid(): string {
  iconUidSeq += 1;
  return `tt-ic${iconUidSeq}`;
}

// Зубчатое колесо: внешний контур с зубьями + круглое отверстие (evenodd).
function gearPath(teeth: number, outer: number, root: number, hole: number): string {
  const cx = 12;
  const cy = 12;
  const step = (Math.PI * 2) / teeth;
  const points: string[] = [];
  const addPoint = (radius: number, angle: number): void => {
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    points.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
  };
  for (let i = 0; i < teeth; i += 1) {
    const center = i * step - Math.PI / 2;
    addPoint(root, center - step * 0.24);
    addPoint(outer, center - step * 0.15);
    addPoint(outer, center + step * 0.15);
    addPoint(root, center + step * 0.24);
  }
  const first = points[0] ?? '12 2';
  const holePath = `M ${cx - hole} ${cy} a ${hole} ${hole} 0 1 0 ${hole * 2} 0 a ${hole} ${hole} 0 1 0 ${-hole * 2} 0 Z`;
  return `M ${first} L ${points.slice(1).join(' L ')} Z ${holePath}`;
}

const COG_PATH = gearPath(8, 10.2, 7.7, 3.1);

// Многоцветная мина: стандартная (серая), морозная (голубая) и тяжёлая (бронзово-золотая).
type MineIconVariant = 'standard' | 'frost' | 'heavy';

const MINE_PALETTES: Readonly<
  Record<
    MineIconVariant,
    { top: string; mid: string; low: string; rim: string; spike: string; coreLight: string; coreMid: string; coreDark: string; outline: string }
  >
> = {
  standard: {
    top: '#64748b',
    mid: '#334155',
    low: '#0f172a',
    rim: '#94a3b8',
    spike: '#e2e8f0',
    coreLight: '#fef08a',
    coreMid: '#ef4444',
    coreDark: '#7f1d1d',
    outline: '#0f172a',
  },
  frost: {
    top: '#e0f2fe',
    mid: '#7dd3fc',
    low: '#0369a1',
    rim: '#bae6fd',
    spike: '#f0f9ff',
    coreLight: '#ffffff',
    coreMid: '#38bdf8',
    coreDark: '#075985',
    outline: '#082f49',
  },
  heavy: {
    top: '#fde68a',
    mid: '#b45309',
    low: '#431407',
    rim: '#fbbf24',
    spike: '#fef3c7',
    coreLight: '#fffde7',
    coreMid: '#f97316',
    coreDark: '#7c2d12',
    outline: '#431407',
  },
};

function mineIconMarkup(u: string, variant: MineIconVariant): string {
  const p = MINE_PALETTES[variant];
  return `
    <defs>
      <linearGradient id="${u}a" x1="0.25" y1="0" x2="0.75" y2="1">
        <stop offset="0" stop-color="${p.top}"/>
        <stop offset="0.5" stop-color="${p.mid}"/>
        <stop offset="1" stop-color="${p.low}"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${p.spike}"/>
        <stop offset="1" stop-color="${p.mid}"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="${p.coreLight}"/>
        <stop offset="0.45" stop-color="${p.coreMid}"/>
        <stop offset="1" stop-color="${p.coreDark}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <g fill="url(#${u}b)" stroke="${p.outline}" stroke-width="0.7" stroke-linejoin="round">
      <path d="M10.5 1.6h3l.5 3.4h-4z"/>
      <path d="M10.5 1.6h3l.5 3.4h-4z" transform="rotate(45 12 12)"/>
      <path d="M10.5 1.6h3l.5 3.4h-4z" transform="rotate(90 12 12)"/>
      <path d="M10.5 1.6h3l.5 3.4h-4z" transform="rotate(135 12 12)"/>
      <path d="M10.5 1.6h3l.5 3.4h-4z" transform="rotate(180 12 12)"/>
      <path d="M10.5 1.6h3l.5 3.4h-4z" transform="rotate(225 12 12)"/>
      <path d="M10.5 1.6h3l.5 3.4h-4z" transform="rotate(270 12 12)"/>
      <path d="M10.5 1.6h3l.5 3.4h-4z" transform="rotate(315 12 12)"/>
    </g>
    <circle cx="12" cy="12" r="7.4" fill="url(#${u}a)" stroke="${p.outline}" stroke-width="1"/>
    <circle cx="12" cy="12" r="5.6" fill="none" stroke="${p.rim}" stroke-width="0.9" opacity="0.5"/>
    <circle cx="12" cy="12" r="4.4" fill="url(#${u}c)"/>
    <circle cx="12" cy="12" r="2" fill="${p.coreMid}" stroke="${p.coreDark}" stroke-width="0.6"/>
    <circle cx="11.4" cy="11.4" r="0.6" fill="#ffffff" opacity="0.9"/>
    <path d="M7.8 8.8c.9-1.2 2.1-1.9 3.5-2.1" fill="none" stroke="${p.spike}" stroke-width="1.1" stroke-linecap="round" opacity="0.65"/>
  `;
}

// Ломаная звезда-вспышка для иконок взрывов (чередование внешнего и внутреннего радиуса).
function burstPath(
  cx: number,
  cy: number,
  spikes: number,
  outer: number,
  inner: number,
  rotation: number = 0,
): string {
  const points: string[] = [];
  const step = Math.PI / spikes;
  for (let i = 0; i < spikes * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = rotation + i * step;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    points.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `M ${points.join(' L ')} Z`;
}

const ICON_BUILDERS: Readonly<Record<IconName, IconBuilder>> = {
  coin: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.12" y1="0" x2="0.88" y2="1">
        <stop offset="0" stop-color="#fef3c7"/>
        <stop offset="0.35" stop-color="#fbbf24"/>
        <stop offset="0.72" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <radialGradient id="${u}b" cx="0.32" cy="0.26" r="0.62">
        <stop offset="0" stop-color="#fffef0" stop-opacity="0.95"/>
        <stop offset="1" stop-color="#fffef0" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="9.7" fill="#92400e"/>
    <circle cx="12" cy="12" r="8.8" fill="url(#${u}a)"/>
    <circle cx="12" cy="12" r="6.3" fill="none" stroke="#b45309" stroke-width="1" opacity="0.55"/>
    <path d="M12 7.3 L13.23 10.3 L16.47 10.55 L14 12.65 L14.76 15.8 L12 14.1 L9.24 15.8 L10 12.65 L7.53 10.55 L10.77 10.3 Z" fill="#b45309" opacity="0.72"/>
    <ellipse cx="8.8" cy="7.7" rx="3.6" ry="2.1" fill="url(#${u}b)" transform="rotate(-28 8.8 7.7)"/>
    <path d="M6.2 15.6c1.1 2.2 3.2 3.7 5.8 3.7" fill="none" stroke="#fff7c2" stroke-width="1" stroke-linecap="round" opacity="0.55"/>
  `,

  parts: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#f8fafc"/>
        <stop offset="0.38" stop-color="#cbd5e1"/>
        <stop offset="0.72" stop-color="#94a3b8"/>
        <stop offset="1" stop-color="#475569"/>
      </linearGradient>
    </defs>
    <path d="${COG_PATH}" fill="url(#${u}a)" fill-rule="evenodd" stroke="#334155" stroke-width="0.7" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="5" fill="none" stroke="#f8fafc" stroke-width="1" opacity="0.45"/>
    <path d="M5.8 8.3c1.4-1.8 3.4-3 5.6-3.2" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.75"/>
  `,

  gem: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#fdf4ff"/>
        <stop offset="0.32" stop-color="#f0abfc"/>
        <stop offset="0.68" stop-color="#e879f9"/>
        <stop offset="1" stop-color="#a21caf"/>
      </linearGradient>
    </defs>
    <path d="M7 3.5h10l4.5 5.5L12 21 2.5 9z" fill="url(#${u}a)" stroke="#86198f" stroke-width="1" stroke-linejoin="round"/>
    <path d="M7 3.5h10l2.5 5.5h-15z" fill="#fdf4ff" opacity="0.42"/>
    <path d="M2.5 9h5L12 21z" fill="#86198f" opacity="0.4"/>
    <path d="M21.5 9h-5L12 21z" fill="#701a75" opacity="0.48"/>
    <path d="M4.5 9h15M7 3.5l2.5 5.5M17 3.5l-2.5 5.5M9.5 9L12 21M14.5 9L12 21" fill="none" stroke="#fdf4ff" stroke-width="0.8" stroke-linejoin="round" opacity="0.65"/>
    <path d="M8.2 5.4l.7 1.4 1.5.2-1.1 1 .3 1.5-1.4-.8-1.4.8.3-1.5-1.1-1 1.5-.2z" fill="#ffffff" opacity="0.85"/>
  `,

  star: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fff9c4"/>
        <stop offset="0.4" stop-color="#fde047"/>
        <stop offset="0.75" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
    </defs>
    <path d="M12 2.6 L14.5 8.7 L21.1 9.2 L16.1 13.5 L17.7 20 L12 16.5 L6.3 20 L7.9 13.5 L2.9 9.2 L9.5 8.7 Z" fill="url(#${u}a)" stroke="url(#${u}a)" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M8.4 9.9l1.7-2.4" fill="none" stroke="#fffbeb" stroke-width="1.3" stroke-linecap="round" opacity="0.85"/>
    <path d="M12 18.4l-3.2 1.6 1.2-3.4" fill="none" stroke="#92400e" stroke-width="0.9" stroke-linecap="round" opacity="0.45"/>
  `,

  lock: () => `
    <path d="M7.4 10.6V8a4.6 4.6 0 0 1 9.2 0v2.6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
    <rect x="4.4" y="10" width="15.2" height="10.6" rx="3.2" fill="currentColor"/>
    <circle cx="12" cy="14.4" r="1.9" fill="#2e1065" opacity="0.8"/>
    <path d="M12 15.6v2.5" fill="none" stroke="#2e1065" stroke-width="1.8" stroke-linecap="round" opacity="0.8"/>
    <path d="M6.8 11.8h3.2" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.5"/>
  `,

  chest: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#c2410c"/>
        <stop offset="1" stop-color="#7c2d12"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fbbf24"/>
        <stop offset="0.55" stop-color="#d97706"/>
        <stop offset="1" stop-color="#92400e"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.5" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
    </defs>
    <path d="M4 10.6V9.2C4 6.3 6.2 4 9 4h6c2.8 0 5 2.3 5 5.2v1.4z" fill="url(#${u}b)"/>
    <rect x="3" y="10" width="18" height="10.2" rx="2.4" fill="url(#${u}a)"/>
    <path d="M4 10.2h16" fill="none" stroke="url(#${u}c)" stroke-width="2" stroke-linecap="round"/>
    <rect x="10.4" y="4" width="3.2" height="16.2" fill="url(#${u}c)"/>
    <rect x="3" y="17.2" width="18" height="1.6" fill="#451a03" opacity="0.45"/>
    <rect x="9.3" y="9.2" width="5.4" height="5.6" rx="1.6" fill="url(#${u}c)" stroke="#78350f" stroke-width="0.8"/>
    <circle cx="12" cy="11.6" r="1.15" fill="#451a03"/>
    <path d="M12 12.4v1.5" fill="none" stroke="#451a03" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M6 6.4c.8-1 1.8-1.5 3-1.5" fill="none" stroke="#fef3c7" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>
    <circle cx="5.4" cy="12.8" r="0.7" fill="#fde68a" opacity="0.8"/>
    <circle cx="18.6" cy="12.8" r="0.7" fill="#fde68a" opacity="0.8"/>
  `,

  settings: () => `
    <path d="${COG_PATH}" fill="currentColor" fill-rule="evenodd"/>
  `,

  tank: () => `
    <rect x="2.5" y="15" width="19" height="5" rx="2.5" fill="currentColor" opacity="0.55"/>
    <circle cx="6.3" cy="17.5" r="1.5" fill="currentColor"/>
    <circle cx="12" cy="17.5" r="1.5" fill="currentColor"/>
    <circle cx="17.7" cy="17.5" r="1.5" fill="currentColor"/>
    <path d="M4.2 15.2l1.6-4.2c.3-.8 1-1.3 1.9-1.3h6.4c1.2 0 2.2.6 2.9 1.6l1.3 1.7 2.6.8c.7.2 1.1.8 1.1 1.5H4.2z" fill="currentColor"/>
    <path d="M7.5 10.4h6.2c.7 0 1.3.3 1.8.9l.8 1H6.4l1.1-1.9z" fill="#ffffff" opacity="0.22"/>
    <rect x="11.2" y="5.2" width="5" height="4" rx="1.4" fill="currentColor"/>
    <rect x="15" y="6" width="7.2" height="2.4" rx="1.2" fill="currentColor"/>
    <path d="M15.8 6.7h5" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.3"/>
  `,

  fire: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fde047"/>
        <stop offset="0.45" stop-color="#fb923c"/>
        <stop offset="1" stop-color="#dc2626"/>
      </linearGradient>
    </defs>
    <path d="M12.8 2.1c.4 3-1.7 4.7-3.2 6.8-1.2 1.7-1.8 3.3-1.3 5.2-1.2-.6-2-1.7-2.4-3.1-1.5 1.7-2.2 3.8-1.9 5.9.5 3.6 3.7 6.1 7.8 5.9 4.4-.2 7.5-3.6 7.2-7.7-.2-4.6-4.2-7.1-6.2-13z" fill="url(#${u}a)"/>
    <path d="M12.2 11.6c1.1 1.5 2 2.4 1.9 4-.1 1.6-1.4 2.8-3 2.8-1.7 0-3-1.3-3-3 0-1.4.8-2.3 1.8-3.4.4.6.8 1 1.3 1.3.1-.6.5-1.1 1-1.7z" fill="#fef9c3" opacity="0.92"/>
  `,

  skull: () => `
    <path d="M12 2.6c-4.8 0-8 3.3-8 7.5 0 2.6 1.3 4.5 3.3 5.7v3.6c0 1.1.9 2 2 2h5.4c1.1 0 2-.9 2-2v-3.6c2-1.2 3.3-3.1 3.3-5.7 0-4.2-3.2-7.5-8-7.5z" fill="currentColor"/>
    <ellipse cx="8.8" cy="10.4" rx="2.1" ry="2.4" fill="#1e1145" opacity="0.85"/>
    <ellipse cx="15.2" cy="10.4" rx="2.1" ry="2.4" fill="#1e1145" opacity="0.85"/>
    <path d="M12 12.4l-1.2 2.2h2.4z" fill="#1e1145" opacity="0.85"/>
    <path d="M9.4 17.6v2.4M12 17.6v2.4M14.6 17.6v2.4" fill="none" stroke="#1e1145" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>
    <path d="M6.8 7.3c1-2 3-3 5.2-3" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.35"/>
  `,

  crown: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.45" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#d97706"/>
      </linearGradient>
    </defs>
    <path d="M3.4 18.2L2.2 7.4l5.2 4.1L12 4l4.6 7.5 5.2-4.1-1.2 10.8z" fill="url(#${u}a)" stroke="#b45309" stroke-width="1" stroke-linejoin="round"/>
    <rect x="3.2" y="17.6" width="17.6" height="3.2" rx="1.6" fill="url(#${u}a)" stroke="#b45309" stroke-width="0.9"/>
    <circle cx="2.6" cy="6.4" r="1.6" fill="#fde68a" stroke="#b45309" stroke-width="0.8"/>
    <circle cx="21.4" cy="6.4" r="1.6" fill="#fde68a" stroke="#b45309" stroke-width="0.8"/>
    <circle cx="12" cy="3.2" r="1.8" fill="#fef3c7" stroke="#b45309" stroke-width="0.8"/>
    <circle cx="12" cy="19.2" r="1" fill="#ef4444"/>
    <circle cx="7.2" cy="19.2" r="0.9" fill="#38bdf8"/>
    <circle cx="16.8" cy="19.2" r="0.9" fill="#38bdf8"/>
    <path d="M5 9.6l1.6 1.2M19 9.6l-1.6 1.2" fill="none" stroke="#fff7c2" stroke-width="1.1" stroke-linecap="round" opacity="0.8"/>
  `,

  gift: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fb7185"/>
        <stop offset="1" stop-color="#be123c"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fde047"/>
        <stop offset="1" stop-color="#f59e0b"/>
      </linearGradient>
    </defs>
    <rect x="4" y="10" width="16" height="10.8" rx="2.2" fill="url(#${u}a)"/>
    <rect x="3" y="7.5" width="18" height="4.2" rx="1.8" fill="url(#${u}a)"/>
    <path d="M3.4 9.3h17.2" fill="none" stroke="#ffe4e6" stroke-width="1.2" opacity="0.45"/>
    <rect x="10.4" y="7.5" width="3.2" height="13.3" fill="url(#${u}b)"/>
    <path d="M12 7.2C10.2 3.4 6 2.8 5 4.7c-1 2 1.4 3 7 2.5zm0 0c1.8-3.8 6-4.4 7-2.5 1 2-1.4 3-7 2.5z" fill="url(#${u}b)" stroke="#d97706" stroke-width="0.8" stroke-linejoin="round"/>
    <circle cx="12" cy="7" r="1.5" fill="#fbbf24" stroke="#b45309" stroke-width="0.7"/>
    <path d="M6 12.4v6.2" fill="none" stroke="#fecdd3" stroke-width="1.2" stroke-linecap="round" opacity="0.55"/>
  `,

  play: () => `
    <path d="M7.2 4.6v14.8c0 1.1 1.2 1.8 2.2 1.2l11.3-7.4c.9-.6.9-1.9 0-2.5L9.4 3.4c-1-.6-2.2.1-2.2 1.2z" fill="currentColor"/>
  `,

  back: () => `
    <path d="M10.5 5.2L3.7 12l6.8 6.8M4.2 12H20" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,

  close: () => `
    <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
  `,

  check: () => `
    <path d="M4.5 12.6l4.8 4.8L19.5 6.8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  `,

  plus: () => `
    <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
  `,

  'arrow-right': () => `
    <path d="M4 12h15M13 5.5l6.5 6.5-6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,

  shop: () => `
    <path d="M4.6 10.2h14.8v8.3c0 1-.8 1.8-1.8 1.8H6.4c-1 0-1.8-.8-1.8-1.8z" fill="currentColor" opacity="0.28"/>
    <path d="M3.5 4.2h17c.5 0 .9.3 1 .8l1.2 4c.4 1.5-.7 2.8-2.1 2.8-.9 0-1.7-.5-2-1.3-.3.8-1.1 1.3-2 1.3s-1.7-.5-2-1.3c-.3.8-1.1 1.3-2 1.3s-1.7-.5-2-1.3c-.3.8-1.1 1.3-2 1.3-1.4 0-2.5-1.3-2.1-2.8l1.2-4c.1-.5.5-.8 1-.8z" fill="currentColor"/>
    <path d="M5 10.5v8.1c0 1 .8 1.8 1.8 1.8h10.4c1 0 1.8-.8 1.8-1.8v-8.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
    <rect x="8.4" y="14.3" width="7.2" height="6.1" rx="1.2" fill="currentColor" opacity="0.9"/>
    <path d="M5.6 7.2h12.8" fill="none" stroke="#000000" stroke-width="1.1" stroke-linecap="round" opacity="0.18"/>
  `,

  progress: () => `
    <path d="M4.8 20c3.6 0 3.4-4.2 7-4.2 2.4 0 3.4-2 4.4-3.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="0.5 3.4"/>
    <circle cx="4.9" cy="19.9" r="2.2" fill="currentColor"/>
    <circle cx="11.8" cy="15.8" r="1.9" fill="currentColor"/>
    <circle cx="16.2" cy="12.2" r="1.5" fill="currentColor"/>
    <path d="M18.4 4v16.4" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M18.8 4.6l3.6 2.7-3.6 2.7z" fill="currentColor"/>
    <circle cx="18.4" cy="20.5" r="1.7" fill="currentColor"/>
  `,

  achievement: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.5" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#d97706"/>
      </linearGradient>
    </defs>
    <path d="M7.2 4.2h9.6v4.6c0 3-2 5.4-4.8 5.4s-4.8-2.4-4.8-5.4z" fill="url(#${u}a)" stroke="#b45309" stroke-width="1"/>
    <path d="M7.4 5.9H4.6c-.5 0-.8.5-.7.9.5 2.3 1.8 3.8 3.9 4.1M16.6 5.9h2.8c.5 0 .8.5.7.9-.5 2.3-1.8 3.8-3.9 4.1" fill="none" stroke="#fbbf24" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M10.5 14.2h3l.4 2.7h-3.8z" fill="#d97706"/>
    <rect x="8.2" y="16.6" width="7.6" height="2.4" rx="1.1" fill="#b45309"/>
    <rect x="6.8" y="18.8" width="10.4" height="3" rx="1.5" fill="url(#${u}a)" stroke="#b45309" stroke-width="0.9"/>
    <path d="M12 6.1l.95 1.95 2.15.3-1.55 1.5.37 2.15L12 10.95 10.08 12l.37-2.15-1.55-1.5 2.15-.3z" fill="#fff7c2" opacity="0.9"/>
    <path d="M8.6 5.2h2" fill="none" stroke="#fffbe6" stroke-width="1.1" stroke-linecap="round" opacity="0.85"/>
  `,

  league: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7dd3fc"/>
        <stop offset="0.5" stop-color="#3b82f6"/>
        <stop offset="1" stop-color="#1d4ed8"/>
      </linearGradient>
    </defs>
    <path d="M12 2.4l8 3v5.5c0 4.8-3.2 8.5-8 10.7-4.8-2.2-8-5.9-8-10.7V5.4z" fill="url(#${u}a)" stroke="#1e3a8a" stroke-width="1" stroke-linejoin="round"/>
    <path d="M12 4.4l6.2 2.3v4.2c0 3.7-2.4 6.7-6.2 8.6-3.8-1.9-6.2-4.9-6.2-8.6V6.7z" fill="none" stroke="#bfdbfe" stroke-width="1" opacity="0.7"/>
    <path d="M12 7l1.4 2.8 3.1.4-2.3 2.1.6 3-2.8-1.5-2.8 1.5.6-3-2.3-2.1 3.1-.4z" fill="#fde047" stroke="#b45309" stroke-width="0.5" stroke-linejoin="round"/>
    <path d="M7.2 6.2c1-.6 2.2-1 3.3-1.3" fill="none" stroke="#e0f2fe" stroke-width="1.1" stroke-linecap="round" opacity="0.8"/>
  `,

  weapon: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f8fafc"/>
        <stop offset="0.45" stop-color="#cbd5e1"/>
        <stop offset="1" stop-color="#64748b"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fde047"/>
        <stop offset="0.55" stop-color="#f97316"/>
        <stop offset="1" stop-color="#dc2626"/>
      </linearGradient>
    </defs>
    <g transform="rotate(45 12 12) translate(12 12) scale(0.9) translate(-12 -12)">
      <path d="M12 1.8c1.9 1.7 3 3.7 3 6.2v6.4H9V8c0-2.5 1.1-4.5 3-6.2z" fill="url(#${u}a)" stroke="#475569" stroke-width="0.8" stroke-linejoin="round"/>
      <path d="M12 1.8c1.9 1.7 3 3.7 3 6.2H9c0-2.5 1.1-4.5 3-6.2z" fill="url(#${u}b)" stroke="#b45309" stroke-width="0.7" stroke-linejoin="round"/>
      <path d="M9 12.6L5.8 16v3L9 17.4zM15 12.6l3.2 3.4v3L15 17.4z" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.7" stroke-linejoin="round"/>
      <rect x="9" y="15" width="6" height="2" rx="1" fill="#475569"/>
      <path d="M10.2 18.2v2.4M12 18.2v3.6M13.8 18.2v2.4" fill="none" stroke="#f97316" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M10.4 7.4v5.6" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" opacity="0.65"/>
    </g>
  `,

  shield: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#e0f2fe"/>
        <stop offset="0.35" stop-color="#38bdf8"/>
        <stop offset="0.75" stop-color="#2563eb"/>
        <stop offset="1" stop-color="#1e3a8a"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#f8fafc"/>
        <stop offset="0.55" stop-color="#cbd5e1"/>
        <stop offset="1" stop-color="#64748b"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.32" cy="0.22" r="0.65">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path d="M12 1.9L20.4 5v6.6c0 4.6-3.3 8.6-8.4 10.6C6.9 20.2 3.6 16.2 3.6 11.6V5z" fill="url(#${u}b)" stroke="#334155" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M12 3.4l6.8 2.5v5.7c0 3.8-2.6 7.1-6.8 8.9-4.2-1.8-6.8-5.1-6.8-8.9V5.9z" fill="url(#${u}a)" stroke="#0c4a6e" stroke-width="0.7" stroke-linejoin="round"/>
    <path d="M12 4.4v13.6" fill="none" stroke="#bfdbfe" stroke-width="0.9" opacity="0.55"/>
    <path d="M12 3.4l6.8 2.5v3.2H5.2V5.9z" fill="url(#${u}c)"/>
    <path d="M7.6 7.4l2.4-1" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.85"/>
    <path d="M12 6.6l1.1 2.2 2.4.3-1.7 1.7.4 2.4-2.2-1.2-2.2 1.2.4-2.4-1.7-1.7 2.4-.3z" fill="#eff6ff" opacity="0.9"/>
  `,

  canister: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.15" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="#fde68a"/>
        <stop offset="0.35" stop-color="#fb923c"/>
        <stop offset="0.75" stop-color="#dc2626"/>
        <stop offset="1" stop-color="#7f1d1d"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#64748b"/>
        <stop offset="1" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <path d="M6.8 7.2V5.6c0-.9.7-1.6 1.6-1.6h4c.9 0 1.6.7 1.6 1.6v1.6" fill="none" stroke="#7f1d1d" stroke-width="2.1" stroke-linecap="round"/>
    <rect x="15.4" y="2.2" width="4.2" height="3.6" rx="1.2" fill="url(#${u}b)" stroke="#0f172a" stroke-width="0.7"/>
    <rect x="15.1" y="5" width="2.8" height="2.2" rx="0.8" fill="#334155"/>
    <rect x="3.6" y="6.4" width="16.8" height="15.2" rx="2.8" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.9"/>
    <path d="M6.2 18.6L15.6 8.8M15.6 18.6L6.2 8.8" fill="none" stroke="#7f1d1d" stroke-width="1.5" stroke-linecap="round" opacity="0.45"/>
    <path d="M6.8 18.2L15.2 9.4" fill="none" stroke="#fecaca" stroke-width="0.7" stroke-linecap="round" opacity="0.65"/>
    <path d="M5.2 8.6c1.6-.8 3.4-1 5.2-.6" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.55"/>
    <rect x="4.6" y="19.4" width="14.8" height="1.2" rx="0.6" fill="#7f1d1d" opacity="0.4"/>
  `,

  snowflake: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.45" stop-color="#7dd3fc"/>
        <stop offset="1" stop-color="#0284c7"/>
      </linearGradient>
      <radialGradient id="${u}b" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/>
        <stop offset="1" stop-color="#38bdf8" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="10" fill="url(#${u}b)" opacity="0.55"/>
    <g fill="none" stroke="url(#${u}a)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 2.6v18.8M12 6.4L9.2 4.2M12 6.4l2.8-2.2M12 9.8l-2.1-1.8M12 9.8l2.1-1.8"/>
      <path d="M12 2.6v18.8M12 6.4L9.2 4.2M12 6.4l2.8-2.2M12 9.8l-2.1-1.8M12 9.8l2.1-1.8" transform="rotate(60 12 12)"/>
      <path d="M12 2.6v18.8M12 6.4L9.2 4.2M12 6.4l2.8-2.2M12 9.8l-2.1-1.8M12 9.8l2.1-1.8" transform="rotate(120 12 12)"/>
      <path d="M12 2.6v18.8M12 6.4L9.2 4.2M12 6.4l2.8-2.2M12 9.8l-2.1-1.8M12 9.8l2.1-1.8" transform="rotate(180 12 12)"/>
      <path d="M12 2.6v18.8M12 6.4L9.2 4.2M12 6.4l2.8-2.2M12 9.8l-2.1-1.8M12 9.8l2.1-1.8" transform="rotate(240 12 12)"/>
      <path d="M12 2.6v18.8M12 6.4L9.2 4.2M12 6.4l2.8-2.2M12 9.8l-2.1-1.8M12 9.8l2.1-1.8" transform="rotate(300 12 12)"/>
    </g>
    <path d="M12 9.3l2.35 1.35v2.7L12 14.7l-2.35-1.35v-2.7z" fill="#e0f2fe" stroke="#0284c7" stroke-width="0.8" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="1.2" fill="#ffffff"/>
  `,

  fist: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fef3c7"/>
        <stop offset="0.4" stop-color="#fbbf24"/>
        <stop offset="0.78" stop-color="#d97706"/>
        <stop offset="1" stop-color="#92400e"/>
      </linearGradient>
    </defs>
    <g transform="translate(0 0.7)" fill="#78350f" opacity="0.55">
      <rect x="6.2" y="10.2" width="12.2" height="8.2" rx="3.4"/>
      <rect x="6.6" y="5.6" width="3.1" height="7.4" rx="1.55"/>
      <rect x="9.9" y="4.8" width="3.1" height="8.2" rx="1.55"/>
      <rect x="13.2" y="5.1" width="3.1" height="7.9" rx="1.55"/>
      <rect x="16.2" y="6.3" width="2.8" height="6.7" rx="1.4"/>
      <rect x="3.8" y="11.4" width="6.4" height="3.6" rx="1.8" transform="rotate(-22 7 13.2)"/>
      <rect x="8" y="17.2" width="8.4" height="4.4" rx="1.8"/>
    </g>
    <g fill="url(#${u}a)">
      <rect x="6.2" y="10.2" width="12.2" height="8.2" rx="3.4"/>
      <rect x="6.6" y="5.6" width="3.1" height="7.4" rx="1.55"/>
      <rect x="9.9" y="4.8" width="3.1" height="8.2" rx="1.55"/>
      <rect x="13.2" y="5.1" width="3.1" height="7.9" rx="1.55"/>
      <rect x="16.2" y="6.3" width="2.8" height="6.7" rx="1.4"/>
      <rect x="3.8" y="11.4" width="6.4" height="3.6" rx="1.8" transform="rotate(-22 7 13.2)"/>
      <rect x="8" y="17.2" width="8.4" height="4.4" rx="1.8"/>
    </g>
    <g fill="none" stroke="#92400e" stroke-width="0.8" stroke-linecap="round" opacity="0.65">
      <path d="M9.7 6.4v4.4M13 6.2v4.6M16.2 7v4.1"/>
      <path d="M6.4 12.6c1.8-.9 4-.9 5.8-.2"/>
    </g>
    <g fill="none" stroke="#fff7d6" stroke-width="1" stroke-linecap="round" opacity="0.75">
      <path d="M8 6.8v3.2M11.3 6v3.6M14.6 6.4v3.2"/>
      <path d="M9 17.6v2.8"/>
    </g>
  `,

  'arrow-up': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#ecfccb"/>
        <stop offset="0.35" stop-color="#a3e635"/>
        <stop offset="0.8" stop-color="#4d7c0f"/>
        <stop offset="1" stop-color="#365314"/>
      </linearGradient>
    </defs>
    <path d="M12 3.2l8.6 9.4h-5v8.2H8.4v-8.2h-5z" fill="#365314" transform="translate(0 0.9)"/>
    <path d="M12 2.4l8.6 9.4h-5v8.2H8.4v-8.2h-5z" fill="url(#${u}a)" stroke="#365314" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M10.2 5.8L6.4 9.9" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.8"/>
    <path d="M9.6 13v5.2" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.35"/>
  `,

  flag: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f8fafc"/>
        <stop offset="0.5" stop-color="#cbd5e1"/>
        <stop offset="1" stop-color="#64748b"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#fda4af"/>
        <stop offset="0.4" stop-color="#ef4444"/>
        <stop offset="1" stop-color="#991b1b"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="1" stop-color="#d97706"/>
      </linearGradient>
    </defs>
    <rect x="5.4" y="2.8" width="2.2" height="19" rx="1.1" fill="url(#${u}a)" stroke="#475569" stroke-width="0.6"/>
    <circle cx="6.5" cy="2.6" r="1.5" fill="url(#${u}c)" stroke="#92400e" stroke-width="0.6"/>
    <path d="M7.8 3.8c3-1.2 5.4 1 8.2 0 1.8-.6 3.5-.7 5-.3v9.4c-1.5-.4-3.2-.3-5 .3-2.8 1-5.2-1.2-8.2 0z" fill="url(#${u}b)" stroke="#7f1d1d" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M7.8 8.4c3-1.2 5.4 1 8.2 0 1.8-.6 3.5-.7 5-.3" fill="none" stroke="#fecdd3" stroke-width="1" opacity="0.55"/>
    <path d="M9.2 3.2c2-.5 4 .2 5.9.4" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.7"/>
    <path d="M12.2 5.4l.8 1.6 1.8.2-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.2z" fill="#fef3c7" opacity="0.9"/>
  `,

  trophy: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fff9c4"/>
        <stop offset="0.35" stop-color="#fde047"/>
        <stop offset="0.7" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#92400e"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.35" cy="0.25" r="0.6">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path d="M7.2 5.4H4.4c-.6 0-1 .5-.9 1 .5 2.7 1.9 4.4 4.2 4.9M16.8 5.4h2.8c.6 0 1 .5.9 1-.5 2.7-1.9 4.4-4.2 4.9" fill="none" stroke="url(#${u}b)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M6.9 3.1h10.2v4.8c0 3.1-2.1 5.5-5.1 6.3-3-.8-5.1-3.2-5.1-6.3z" fill="url(#${u}a)" stroke="#92400e" stroke-width="0.9" stroke-linejoin="round"/>
    <rect x="6.2" y="2.4" width="11.6" height="2.2" rx="1.1" fill="url(#${u}a)" stroke="#92400e" stroke-width="0.8"/>
    <path d="M9.2 15.4h5.6l-.5 2.6h-4.6z" fill="url(#${u}b)" stroke="#78350f" stroke-width="0.7" stroke-linejoin="round"/>
    <rect x="7.8" y="17.4" width="8.4" height="2.2" rx="1" fill="url(#${u}b)" stroke="#78350f" stroke-width="0.7"/>
    <rect x="6.2" y="19.4" width="11.6" height="2.8" rx="1.3" fill="url(#${u}a)" stroke="#92400e" stroke-width="0.8"/>
    <path d="M8.6 5.6v2.2c0 1.4.6 2.6 1.6 3.4" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.75"/>
    <ellipse cx="9.4" cy="6" rx="2.2" ry="2.8" fill="url(#${u}c)" opacity="0.65"/>
    <path d="M10.6 19.8h2.8" fill="none" stroke="#fffbeb" stroke-width="0.9" stroke-linecap="round" opacity="0.75"/>
  `,

  profile: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#c4b5fd"/>
        <stop offset="0.45" stop-color="#7c3aed"/>
        <stop offset="1" stop-color="#3b0764"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.5" stop-color="#e0e7ff"/>
        <stop offset="1" stop-color="#818cf8"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.32" cy="0.24" r="0.66">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.75"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="10" fill="url(#${u}a)" stroke="#2e1065" stroke-width="1"/>
    <circle cx="12" cy="12" r="8.2" fill="none" stroke="#ddd6fe" stroke-width="0.9" opacity="0.55"/>
    <circle cx="12" cy="12" r="10" fill="url(#${u}c)"/>
    <circle cx="12" cy="9.1" r="3.3" fill="url(#${u}b)" stroke="#4338ca" stroke-width="0.7"/>
    <path d="M5.9 19.4c.4-3 2.8-5 6.1-5s5.7 2 6.1 5c-1.7 1.4-3.8 2.1-6.1 2.1s-4.4-.7-6.1-2.1z" fill="url(#${u}b)" stroke="#4338ca" stroke-width="0.7" stroke-linejoin="round"/>
    <path d="M9.4 7.2c.7-.8 1.6-1.2 2.7-1.2" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.8"/>
  `,

  skill: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#60a5fa"/>
        <stop offset="0.5" stop-color="#6366f1"/>
        <stop offset="1" stop-color="#312e81"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fffde7"/>
        <stop offset="0.45" stop-color="#fde047"/>
        <stop offset="1" stop-color="#f59e0b"/>
      </linearGradient>
    </defs>
    <path d="M12 1.9l8.8 5.1v10L12 22.1l-8.8-5.1v-10z" fill="url(#${u}a)" stroke="#1e1b4b" stroke-width="1" stroke-linejoin="round"/>
    <path d="M12 3.8l7 4.1v8.2L12 20.2l-7-4.1V7.9z" fill="none" stroke="#bfdbfe" stroke-width="0.9" opacity="0.65"/>
    <path d="M13.6 5.2L7.9 12.6h3.9l-1.3 6.2 5.7-7.6h-3.9z" fill="url(#${u}b)" stroke="#b45309" stroke-width="0.7" stroke-linejoin="round"/>
    <path d="M13.2 6.8l-3.1 4" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" opacity="0.85"/>
    <circle cx="18.2" cy="6.2" r="1" fill="#fde68a" opacity="0.9"/>
  `,

  captain: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fda4af"/>
        <stop offset="0.45" stop-color="#e11d48"/>
        <stop offset="1" stop-color="#7f1d1d"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.55" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#475569"/>
        <stop offset="0.5" stop-color="#1e293b"/>
        <stop offset="1" stop-color="#020617"/>
      </linearGradient>
    </defs>
    <path d="M4.4 12.2c0-3.6 3.1-6.2 7.6-6.2s7.6 2.6 7.6 6.2v1.4H4.4z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M7.2 7.4c1.2-1 2.8-1.6 4.8-1.6s3.6.6 4.8 1.6" fill="none" stroke="#fecdd3" stroke-width="1.1" stroke-linecap="round" opacity="0.75"/>
    <rect x="4" y="11.4" width="16" height="2.4" rx="1.1" fill="url(#${u}b)" stroke="#92400e" stroke-width="0.7"/>
    <path d="M4 13.2h16c1.4.3 2.3 1.1 2.8 2.4-3 2.1-18.6 2.1-21.6 0 .5-1.3 1.4-2.1 2.8-2.4z" fill="url(#${u}c)" stroke="#020617" stroke-width="0.7" stroke-linejoin="round"/>
    <path d="M6.4 15.4c3.6.9 7.6.9 11.2 0" fill="none" stroke="#94a3b8" stroke-width="0.9" stroke-linecap="round" opacity="0.45"/>
    <circle cx="12" cy="9.4" r="2.3" fill="url(#${u}b)" stroke="#92400e" stroke-width="0.6"/>
    <path d="M12 7.9l.55 1.2 1.3.15-.95.9.25 1.3-1.15-.65-1.15.65.25-1.3-.95-.9 1.3-.15z" fill="#fff7c2"/>
  `,

  booster: (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#f0f9ff"/>
        <stop offset="0.35" stop-color="#38bdf8"/>
        <stop offset="0.75" stop-color="#2563eb"/>
        <stop offset="1" stop-color="#1e3a8a"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fef9c3"/>
        <stop offset="0.4" stop-color="#fbbf24"/>
        <stop offset="0.75" stop-color="#f97316"/>
        <stop offset="1" stop-color="#dc2626"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.38" cy="0.32" r="0.7">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.6" stop-color="#7dd3fc"/>
        <stop offset="1" stop-color="#0369a1"/>
      </radialGradient>
    </defs>
    <path d="M12 22.4c-2.4-2.4-3.4-4.7-2.8-7.2 1.4 1 2.4 1.2 2.8 1.2s1.4-.2 2.8-1.2c.6 2.5-.4 4.8-2.8 7.2z" fill="url(#${u}b)" stroke="#b45309" stroke-width="0.7" stroke-linejoin="round"/>
    <path d="M12 21.4c-1.2-1.5-1.7-2.9-1.3-4.4.8.5 1.7.5 2.6 0 .4 1.5-.1 2.9-1.3 4.4z" fill="#fff7c2" opacity="0.9"/>
    <path d="M8.8 13.6L5.6 16.2v3l3.2-1.8zM15.2 13.6l3.2 2.6v3l-3.2-1.8z" fill="url(#${u}b)" stroke="#b45309" stroke-width="0.7" stroke-linejoin="round"/>
    <rect x="8.8" y="2.8" width="6.4" height="11.4" rx="3.2" fill="url(#${u}a)" stroke="#0c4a6e" stroke-width="0.8"/>
    <circle cx="12" cy="7.8" r="1.9" fill="url(#${u}c)" stroke="#0c4a6e" stroke-width="0.7"/>
    <path d="M10.1 5v7.4" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.7"/>
    <path d="M3.8 6.2L6 7.4M20.2 6.2L18 7.4M3.4 10h2.2M20.6 10h-2.2" fill="none" stroke="#7dd3fc" stroke-width="1.1" stroke-linecap="round" opacity="0.65"/>
  `,

  'skill-engineer': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fff7cc"/>
        <stop offset="0.35" stop-color="#fbbf24"/>
        <stop offset="0.72" stop-color="#f97316"/>
        <stop offset="1" stop-color="#9a3412"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f8fafc"/>
        <stop offset="0.45" stop-color="#cbd5e1"/>
        <stop offset="1" stop-color="#64748b"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#94a3b8"/>
        <stop offset="1" stop-color="#475569"/>
      </linearGradient>
    </defs>
    <g transform="translate(12 12) scale(0.88) translate(-12 -12)">
      <path d="${COG_PATH}" fill="url(#${u}a)" fill-rule="evenodd" stroke="#7c2d12" stroke-width="0.9" stroke-linejoin="round"/>
      <circle cx="12" cy="12" r="5.2" fill="none" stroke="#fef3c7" stroke-width="0.9" opacity="0.55"/>
    </g>
    <g transform="rotate(38 12 12)">
      <rect x="10.6" y="8.4" width="2.8" height="12.6" rx="1.4" fill="url(#${u}b)" stroke="#334155" stroke-width="0.7"/>
      <path d="M7.2 5.6c0-.9.7-1.6 1.6-1.6h6.4c.9 0 1.6.7 1.6 1.6v3.2H7.2z" fill="url(#${u}c)" stroke="#1e293b" stroke-width="0.8" stroke-linejoin="round"/>
      <rect x="8.4" y="7.2" width="7.2" height="1.6" rx="0.8" fill="#e2e8f0" opacity="0.6"/>
      <path d="M9.6 4.8c.8-.5 1.7-.8 2.4-.8" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.75"/>
      <path d="M11.4 10.4v6.2" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.55"/>
    </g>
  `,

  'skill-mechanic': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.15" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="#e0f2fe"/>
        <stop offset="0.35" stop-color="#60a5fa"/>
        <stop offset="0.75" stop-color="#2563eb"/>
        <stop offset="1" stop-color="#1e3a8a"/>
      </linearGradient>
    </defs>
    <g transform="translate(12 12) scale(0.92) translate(-12 -12)">
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" fill="url(#${u}a)" stroke="#1e3a8a" stroke-width="0.9" stroke-linejoin="round"/>
      <path d="M5.2 18.8l7-7" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.75"/>
      <path d="M16.2 4.4l2.7 2.7" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" opacity="0.8"/>
    </g>
    <circle cx="19.2" cy="19.2" r="1.6" fill="#bfdbfe" stroke="#1e3a8a" stroke-width="0.6"/>
    <path d="M18.2 19.2h2" fill="none" stroke="#1e3a8a" stroke-width="0.6" stroke-linecap="round"/>
  `,

  'skill-scout': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.15" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="#e0f2fe"/>
        <stop offset="0.35" stop-color="#38bdf8"/>
        <stop offset="0.75" stop-color="#0284c7"/>
        <stop offset="1" stop-color="#0c4a6e"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#334155"/>
        <stop offset="1" stop-color="#0f172a"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.35" cy="0.3" r="0.7">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.45" stop-color="#7dd3fc"/>
        <stop offset="1" stop-color="#075985"/>
      </radialGradient>
    </defs>
    <rect x="4.4" y="4.4" width="5.2" height="4.2" rx="1.6" fill="url(#${u}b)" stroke="#020617" stroke-width="0.6"/>
    <rect x="14.4" y="4.4" width="5.2" height="4.2" rx="1.6" fill="url(#${u}b)" stroke="#020617" stroke-width="0.6"/>
    <rect x="3" y="7.4" width="8.2" height="12.4" rx="3.4" fill="url(#${u}a)" stroke="#0c4a6e" stroke-width="0.9"/>
    <rect x="12.8" y="7.4" width="8.2" height="12.4" rx="3.4" fill="url(#${u}a)" stroke="#0c4a6e" stroke-width="0.9"/>
    <rect x="9.4" y="9.8" width="5.2" height="4.2" rx="1.4" fill="#0c4a6e"/>
    <path d="M10.4 10.8h3.2" fill="none" stroke="#38bdf8" stroke-width="0.9" stroke-linecap="round" opacity="0.8"/>
    <circle cx="7.1" cy="14.4" r="2.8" fill="url(#${u}c)" stroke="#082f49" stroke-width="0.8"/>
    <circle cx="16.9" cy="14.4" r="2.8" fill="url(#${u}c)" stroke="#082f49" stroke-width="0.8"/>
    <circle cx="6.3" cy="13.5" r="0.8" fill="#ffffff" opacity="0.85"/>
    <circle cx="16.1" cy="13.5" r="0.8" fill="#ffffff" opacity="0.85"/>
    <path d="M4.8 9.4c.4-.8 1.1-1.3 2-1.4M14.6 9.4c.4-.8 1.1-1.3 2-1.4" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" opacity="0.7"/>
  `,

  'skill-marauder': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fbbf24"/>
        <stop offset="0.35" stop-color="#f97316"/>
        <stop offset="0.75" stop-color="#b45309"/>
        <stop offset="1" stop-color="#78350f"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.5" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.35" cy="0.3" r="0.65">
        <stop offset="0" stop-color="#fffef0" stop-opacity="0.85"/>
        <stop offset="1" stop-color="#fffef0" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path d="M8.8 2.2l3.2 2.4 3.2-2.4-.8 3.4H9.6z" fill="url(#${u}a)" stroke="#78350f" stroke-width="0.7" stroke-linejoin="round"/>
    <path d="M6.2 8.8c0-2.1 1.7-3.8 3.8-3.8h4c2.1 0 3.8 1.7 3.8 3.8z" fill="url(#${u}a)" stroke="#78350f" stroke-width="0.8" stroke-linejoin="round"/>
    <rect x="7.4" y="7.4" width="9.2" height="2.4" rx="1.2" fill="url(#${u}b)" stroke="#92400e" stroke-width="0.7"/>
    <path d="M6.6 9.6h10.8c1.3 1.8 2.2 4.1 2.2 6.4 0 3.9-3.1 6.2-7.6 6.2S4.4 19.9 4.4 16c0-2.3.9-4.6 2.2-6.4z" fill="url(#${u}a)" stroke="#78350f" stroke-width="0.9" stroke-linejoin="round"/>
    <circle cx="12" cy="14.9" r="3.4" fill="url(#${u}b)" stroke="#92400e" stroke-width="0.8"/>
    <circle cx="12" cy="14.9" r="2.3" fill="none" stroke="#fef3c7" stroke-width="0.8" opacity="0.75"/>
    <path d="M12 12.9l.65 1.35 1.45.2-1.05 1.05.25 1.45L12 16.35l-1.3.6.25-1.45-1.05-1.05 1.45-.2z" fill="#7c2d12" opacity="0.8"/>
    <path d="M7 11.6c.8-.8 1.7-1.3 2.8-1.5" fill="none" stroke="#fef3c7" stroke-width="1.1" stroke-linecap="round" opacity="0.8"/>
    <ellipse cx="8.8" cy="12" rx="2.4" ry="3.2" fill="url(#${u}c)" opacity="0.7" transform="rotate(-20 8.8 12)"/>
  `,

  'skill-pyro': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fb7185"/>
        <stop offset="0.4" stop-color="#dc2626"/>
        <stop offset="0.8" stop-color="#991b1b"/>
        <stop offset="1" stop-color="#450a0a"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.5" stop-color="#fb923c"/>
        <stop offset="1" stop-color="#dc2626"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.32" cy="0.26" r="0.6">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path d="M12.6 6c.2-1.9 1.6-2.7 2.8-3.4" fill="none" stroke="#a16207" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M16.8 1.3c1.4 1.1 1.8 2.6.8 3.9-.8 1-2.3.6-2.4-.5-.1-.8.4-1.3.9-1.9.2.5.5.8.9 1 0-.9-.4-1.6-.2-2.5z" fill="url(#${u}b)" stroke="#b45309" stroke-width="0.6" stroke-linejoin="round"/>
    <rect x="11.4" y="5.4" width="3.2" height="2.4" rx="0.8" fill="#475569" stroke="#1e293b" stroke-width="0.6"/>
    <rect x="10" y="7.2" width="6" height="2.8" rx="1.2" fill="url(#${u}b)" stroke="#92400e" stroke-width="0.7"/>
    <circle cx="13" cy="15" r="6.4" fill="url(#${u}a)" stroke="#450a0a" stroke-width="0.9"/>
    <circle cx="13" cy="15" r="6.4" fill="url(#${u}c)"/>
    <path d="M9.2 17.4c.9 1.4 2.3 2.2 3.9 2.2" fill="none" stroke="#fecaca" stroke-width="1" stroke-linecap="round" opacity="0.55"/>
    <circle cx="10.6" cy="12.2" r="1" fill="#ffffff" opacity="0.65"/>
  `,

  'skill-lucky': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#ecfccb"/>
        <stop offset="0.35" stop-color="#4ade80"/>
        <stop offset="0.75" stop-color="#16a34a"/>
        <stop offset="1" stop-color="#14532d"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#86efac"/>
        <stop offset="1" stop-color="#15803d"/>
      </linearGradient>
    </defs>
    <path d="M12.6 12.4c2.4 2.2 3.4 5.4 3 9.2" fill="none" stroke="url(#${u}b)" stroke-width="1.8" stroke-linecap="round"/>
    <g transform="translate(12 12) scale(0.92) translate(-12 -12)">
      <path d="M12 11.2C10 8.6 7.2 7.4 5.6 5.2 4.2 3.2 6.2 1.4 8.4 2.4c1.2.6 2 1.6 2.5 2.8.5-1.2 1.3-2.2 2.5-2.8 2.2-1 4.2.8 2.8 2.8-1.6 2.2-4.4 3.4-6.4 6z" fill="url(#${u}a)" stroke="#14532d" stroke-width="0.8" stroke-linejoin="round"/>
      <path d="M12 11.2C10 8.6 7.2 7.4 5.6 5.2 4.2 3.2 6.2 1.4 8.4 2.4c1.2.6 2 1.6 2.5 2.8.5-1.2 1.3-2.2 2.5-2.8 2.2-1 4.2.8 2.8 2.8-1.6 2.2-4.4 3.4-6.4 6z" fill="url(#${u}a)" stroke="#14532d" stroke-width="0.8" stroke-linejoin="round" transform="rotate(90 12 12)"/>
      <path d="M12 11.2C10 8.6 7.2 7.4 5.6 5.2 4.2 3.2 6.2 1.4 8.4 2.4c1.2.6 2 1.6 2.5 2.8.5-1.2 1.3-2.2 2.5-2.8 2.2-1 4.2.8 2.8 2.8-1.6 2.2-4.4 3.4-6.4 6z" fill="url(#${u}a)" stroke="#14532d" stroke-width="0.8" stroke-linejoin="round" transform="rotate(180 12 12)"/>
      <path d="M12 11.2C10 8.6 7.2 7.4 5.6 5.2 4.2 3.2 6.2 1.4 8.4 2.4c1.2.6 2 1.6 2.5 2.8.5-1.2 1.3-2.2 2.5-2.8 2.2-1 4.2.8 2.8 2.8-1.6 2.2-4.4 3.4-6.4 6z" fill="url(#${u}a)" stroke="#14532d" stroke-width="0.8" stroke-linejoin="round" transform="rotate(270 12 12)"/>
    </g>
    <circle cx="12" cy="12" r="1.5" fill="#bbf7d0" stroke="#14532d" stroke-width="0.6"/>
    <path d="M19 2.8l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="#fde047" stroke="#b45309" stroke-width="0.4"/>
    <circle cx="4.8" cy="18.8" r="0.9" fill="#fde047"/>
  `,

  'booster-armor': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#f1f5f9"/>
        <stop offset="0.35" stop-color="#93c5fd"/>
        <stop offset="0.72" stop-color="#3b82f6"/>
        <stop offset="1" stop-color="#1e3a8a"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="1" stop-color="#d97706"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.65"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path d="M7.2 2.9h9.6l4 4v10.2l-4 4H7.2l-4-4V6.9z" fill="url(#${u}a)" stroke="#172554" stroke-width="1" stroke-linejoin="round"/>
    <path d="M7.2 2.9h9.6l4 4v3H3.2v-3z" fill="url(#${u}c)"/>
    <path d="M8 4.6h8.2l3.3 3.3v8.2l-3.3 3.3H8l-3.3-3.3V7.9z" fill="none" stroke="#dbeafe" stroke-width="1" opacity="0.65"/>
    <path d="M12 7.4l4.4 3.2v2.8L12 16.6l-4.4-3.2v-2.8z" fill="url(#${u}b)" stroke="#92400e" stroke-width="0.7" stroke-linejoin="round" opacity="0.92"/>
    <path d="M12 9.1l2.5 1.8v1.5L12 14.2l-2.5-1.8v-1.5z" fill="#fffbeb" opacity="0.55"/>
    <g fill="#fef3c7" stroke="#92400e" stroke-width="0.5">
      <circle cx="6.6" cy="6.6" r="1"/>
      <circle cx="17.4" cy="6.6" r="1"/>
      <circle cx="6.6" cy="17.4" r="1"/>
      <circle cx="17.4" cy="17.4" r="1"/>
    </g>
    <path d="M7.6 4.4h7.6l3.4 3.4" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.8"/>
  `,

  'booster-fuel': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fef9c3"/>
        <stop offset="0.35" stop-color="#fbbf24"/>
        <stop offset="0.72" stop-color="#f97316"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#475569"/>
        <stop offset="1" stop-color="#0f172a"/>
      </linearGradient>
    </defs>
    <path d="M9.4 7.2V5.6c0-1 .8-1.8 1.8-1.8h1.6c1 0 1.8.8 1.8 1.8v1.6" fill="none" stroke="#334155" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="3.2" y="7.2" width="7" height="13.6" rx="3.2" fill="url(#${u}a)" stroke="#78350f" stroke-width="0.8"/>
    <rect x="13.8" y="7.2" width="7" height="13.6" rx="3.2" fill="url(#${u}a)" stroke="#78350f" stroke-width="0.8"/>
    <rect x="4.4" y="9" width="1.4" height="8" rx="0.7" fill="#ffffff" opacity="0.4"/>
    <rect x="15" y="9" width="1.4" height="8" rx="0.7" fill="#ffffff" opacity="0.4"/>
    <rect x="5.2" y="4" width="3" height="3.8" rx="1" fill="url(#${u}b)" stroke="#020617" stroke-width="0.6"/>
    <rect x="15.8" y="4" width="3" height="3.8" rx="1" fill="url(#${u}b)" stroke="#020617" stroke-width="0.6"/>
    <rect x="2.6" y="11" width="18.8" height="2.4" rx="1.2" fill="url(#${u}b)" stroke="#020617" stroke-width="0.6"/>
    <rect x="2.6" y="16.2" width="18.8" height="2.4" rx="1.2" fill="url(#${u}b)" stroke="#020617" stroke-width="0.6"/>
  `,

  'booster-aim': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#ecfeff"/>
        <stop offset="0.4" stop-color="#22d3ee"/>
        <stop offset="0.8" stop-color="#0284c7"/>
        <stop offset="1" stop-color="#0c4a6e"/>
      </linearGradient>
      <radialGradient id="${u}b" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.6" stop-color="#f97316"/>
        <stop offset="1" stop-color="#dc2626"/>
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="9.6" fill="#22d3ee" opacity="0.12"/>
    <g fill="none" stroke="url(#${u}a)" stroke-width="2.1" stroke-linecap="round">
      <path d="M12 4.2a7.8 7.8 0 0 1 7.8 7.8"/>
      <path d="M19.8 12a7.8 7.8 0 0 1-7.8 7.8"/>
      <path d="M12 19.8A7.8 7.8 0 0 1 4.2 12"/>
      <path d="M4.2 12A7.8 7.8 0 0 1 12 4.2"/>
    </g>
    <g fill="none" stroke="url(#${u}a)" stroke-width="2.1" stroke-linecap="round">
      <path d="M12 2.4v3.4M12 18.2v3.4M2.4 12h3.4M18.2 12h3.4"/>
    </g>
    <circle cx="12" cy="12" r="4.2" fill="none" stroke="#67e8f9" stroke-width="1.2" opacity="0.75"/>
    <path d="M9.4 12h5.2M12 9.4v5.2" fill="none" stroke="#a5f3fc" stroke-width="1" stroke-linecap="round" opacity="0.85"/>
    <circle cx="12" cy="12" r="2" fill="url(#${u}b)" stroke="#7f1d1d" stroke-width="0.6"/>
    <circle cx="11.4" cy="11.4" r="0.6" fill="#ffffff" opacity="0.9"/>
  `,

  'booster-charge': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#64748b"/>
        <stop offset="0.45" stop-color="#334155"/>
        <stop offset="1" stop-color="#0f172a"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fffde7"/>
        <stop offset="0.45" stop-color="#fde047"/>
        <stop offset="1" stop-color="#f59e0b"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fde68a"/>
        <stop offset="1" stop-color="#d97706"/>
      </linearGradient>
    </defs>
    <rect x="8.6" y="1.8" width="6.8" height="3.2" rx="1.2" fill="url(#${u}c)" stroke="#92400e" stroke-width="0.7"/>
    <rect x="5.8" y="4.2" width="12.4" height="17.6" rx="3" fill="url(#${u}a)" stroke="#020617" stroke-width="0.9"/>
    <rect x="7.2" y="5.8" width="9.6" height="14.4" rx="1.8" fill="#1e293b" opacity="0.55"/>
    <path d="M12.8 6.6L8.2 13h3.2l-1.1 5.2 4.8-6.6h-3.3z" fill="url(#${u}b)" stroke="#b45309" stroke-width="0.6" stroke-linejoin="round"/>
    <path d="M9.2 7.2c-.6.8-.9 1.6-1 2.6" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.65"/>
    <path d="M12.2 17.4l2.6-3.6" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.75"/>
    <path d="M4.2 9.2L2.6 10.8M19.8 9.2l1.6 1.6M4.2 15L2.6 16.6M19.8 15l1.6 1.6" fill="none" stroke="#fde047" stroke-width="1.1" stroke-linecap="round" opacity="0.75"/>
  `,

  'booster-repair': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#dcfce7"/>
        <stop offset="0.35" stop-color="#4ade80"/>
        <stop offset="0.75" stop-color="#16a34a"/>
        <stop offset="1" stop-color="#14532d"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f8fafc"/>
        <stop offset="1" stop-color="#cbd5e1"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.55"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path d="M8.6 6.4V5c0-1 .8-1.8 1.8-1.8h3.2c1 0 1.8.8 1.8 1.8v1.4" fill="none" stroke="#94a3b8" stroke-width="2.1" stroke-linecap="round"/>
    <rect x="2.8" y="6" width="18.4" height="15.4" rx="3.2" fill="url(#${u}a)" stroke="#14532d" stroke-width="0.9"/>
    <rect x="2.8" y="6" width="18.4" height="8" rx="3.2" fill="url(#${u}c)"/>
    <path d="M4.2 7.4h15.6" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.7"/>
    <path d="M10.4 10.4h3.2v3h3v3.2h-3v3h-3.2v-3h-3v-3.2h3z" fill="url(#${u}b)" stroke="#15803d" stroke-width="0.6" stroke-linejoin="round"/>
    <path d="M5.2 18.2h2.4M16.4 18.2h2.4" fill="none" stroke="#bbf7d0" stroke-width="1" stroke-linecap="round" opacity="0.65"/>
  `,

  'weapon-bazooka': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#ecfccb"/>
        <stop offset="0.45" stop-color="#84cc16"/>
        <stop offset="1" stop-color="#365314"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fca5a5"/>
        <stop offset="0.45" stop-color="#ef4444"/>
        <stop offset="1" stop-color="#7f1d1d"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fff9c4"/>
        <stop offset="0.45" stop-color="#fbbf24"/>
        <stop offset="0.8" stop-color="#f97316"/>
        <stop offset="1" stop-color="#dc2626"/>
      </linearGradient>
    </defs>
    <g transform="rotate(45 12 12)">
      <path d="M9 13.6L5.4 17v3.2L9 18.4zM15 13.6l3.6 3.4v3.2L15 18.4z" fill="url(#${u}b)" stroke="#7f1d1d" stroke-width="0.7" stroke-linejoin="round"/>
      <path d="M12 22.8c-1.7-1.4-2.6-2.8-2.4-4.6 1.2.5 2.8.5 4.8 0 .2 1.8-.7 3.2-2.4 4.6z" fill="url(#${u}c)" stroke="#b45309" stroke-width="0.5" stroke-linejoin="round"/>
      <path d="M12 21.9c-.8-.9-1.2-1.6-1.1-2.5.6.2 1.3.2 2.2 0 .1.9-.3 1.6-1.1 2.5z" fill="#fff7c2"/>
      <rect x="9" y="8.8" width="6" height="9" rx="1.4" fill="url(#${u}a)" stroke="#365314" stroke-width="0.8"/>
      <path d="M12 1.4c1.9 1.9 3 4 3 6.7v0.7H9v-.7c0-2.7 1.1-4.8 3-6.7z" fill="url(#${u}b)" stroke="#7f1d1d" stroke-width="0.7" stroke-linejoin="round"/>
      <rect x="9" y="10" width="6" height="1.5" fill="#e2e8f0" opacity="0.85"/>
      <rect x="9" y="15.4" width="6" height="1.1" fill="#fde047" opacity="0.85"/>
      <rect x="10.1" y="17.4" width="3.8" height="2" rx="0.8" fill="#475569" stroke="#1e293b" stroke-width="0.6"/>
      <path d="M10.3 9.8v6.6" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.65"/>
      <path d="M10.2 4.2c.5-1 1.1-1.7 1.8-2.2" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.75"/>
    </g>
  `,

  'weapon-grenade': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="#a5b4fc"/>
        <stop offset="0.35" stop-color="#6366f1"/>
        <stop offset="0.72" stop-color="#4338ca"/>
        <stop offset="1" stop-color="#1e1b4b"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#475569"/>
        <stop offset="1" stop-color="#0f172a"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.5" stop-color="#fb923c"/>
        <stop offset="1" stop-color="#dc2626"/>
      </linearGradient>
      <radialGradient id="${u}d" cx="0.3" cy="0.24" r="0.62">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path d="M13.6 4.2c.3-1.5 1.4-2 2.6-2.4" fill="none" stroke="#92400e" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M17.2 1.2c1.3 1 1.6 2.4.7 3.6-.8.9-2.1.5-2.2-.5-.1-.7.4-1.2.8-1.8.2.4.5.7.8.9 0-.8-.3-1.4-.1-2.2z" fill="url(#${u}c)" stroke="#b45309" stroke-width="0.6" stroke-linejoin="round"/>
    <rect x="10.4" y="4.6" width="6.2" height="3.4" rx="1.3" fill="url(#${u}b)" stroke="#020617" stroke-width="0.7" transform="rotate(14 13.5 6.3)"/>
    <rect x="9.4" y="7" width="7.4" height="2.2" rx="1" fill="#fbbf24" stroke="#92400e" stroke-width="0.6" transform="rotate(14 13.1 8.1)"/>
    <circle cx="11.8" cy="14.4" r="7.4" fill="url(#${u}a)" stroke="#1e1b4b" stroke-width="1"/>
    <circle cx="11.8" cy="14.4" r="7.4" fill="url(#${u}d)"/>
    <path d="M7.4 17.6c1.3 1.8 3.3 2.9 5.6 2.9" fill="none" stroke="#c7d2fe" stroke-width="1.1" stroke-linecap="round" opacity="0.55"/>
    <circle cx="8.9" cy="11.1" r="1.5" fill="#ffffff" opacity="0.6"/>
    <path d="M15 11.4l3.2 3.2-3.2 3.2" fill="none" stroke="#1e1b4b" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" opacity="0.35"/>
  `,

  'weapon-shotgun': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f8fafc"/>
        <stop offset="0.5" stop-color="#94a3b8"/>
        <stop offset="1" stop-color="#334155"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.45" stop-color="#fb923c"/>
        <stop offset="1" stop-color="#dc2626"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.35" cy="0.3" r="0.68">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.45" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#b45309"/>
      </radialGradient>
    </defs>
    <g fill="none" stroke="#fb923c" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="1.4 1.8" opacity="0.8">
      <path d="M11 15.8L8.2 12.5M11.4 15.6L10 9.8M12 15.4V7.4M12.6 15.6L15 9.8M13 15.8L15.8 12.5"/>
    </g>
    <circle cx="6.2" cy="11.2" r="1.35" fill="url(#${u}c)" stroke="#92400e" stroke-width="0.5"/>
    <circle cx="9.4" cy="7.6" r="1.55" fill="url(#${u}c)" stroke="#92400e" stroke-width="0.5"/>
    <circle cx="12.4" cy="5.4" r="1.7" fill="url(#${u}c)" stroke="#92400e" stroke-width="0.5"/>
    <circle cx="15.6" cy="7.4" r="1.55" fill="url(#${u}c)" stroke="#92400e" stroke-width="0.5"/>
    <circle cx="18.4" cy="11" r="1.35" fill="url(#${u}c)" stroke="#92400e" stroke-width="0.5"/>
    <path d="${burstPath(12, 17.2, 6, 4.4, 2.1, -0.5)}" fill="url(#${u}b)" stroke="#b45309" stroke-width="0.6" stroke-linejoin="round"/>
    <rect x="10.4" y="17.6" width="3.2" height="4.8" rx="1.2" fill="url(#${u}a)" stroke="#1e293b" stroke-width="0.7"/>
    <path d="M10.9 18.2h2.2" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.75"/>
  `,

  'weapon-airstrike': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.3" y1="0" x2="0.7" y2="1">
        <stop offset="0" stop-color="#fca5a5"/>
        <stop offset="0.4" stop-color="#ef4444"/>
        <stop offset="0.78" stop-color="#991b1b"/>
        <stop offset="1" stop-color="#450a0a"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#b91c1c"/>
        <stop offset="1" stop-color="#450a0a"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="1" stop-color="#f59e0b"/>
      </linearGradient>
    </defs>
    <g fill="none" stroke="#fde68a" stroke-width="1" stroke-linecap="round" opacity="0.75">
      <path d="M5.2 2.2l.4 2.2M7.6 1.6l.2 2M10.6 1.4l.4 2.4M13.4 1.2l.2 2.2M16.8 1.6l.2 2.2M19.2 2.2l.4 2.2"/>
    </g>
    <g transform="translate(6.4 9.2) scale(0.6)">
      <path d="M0-8.4 3.2-5.4V3.6C3.2 5.6 1.8 7.2 0 8.4-1.8 7.2-3.2 5.6-3.2 3.6V-5.4z" fill="url(#${u}a)" stroke="#450a0a" stroke-width="1" stroke-linejoin="round"/>
      <path d="M-3.2-6.4L-6.4-9.2l.6 4.6 2.6 1.4zM3.2-6.4L6.4-9.2l-.6 4.6-2.6 1.4z" fill="url(#${u}b)" stroke="#450a0a" stroke-width="0.9" stroke-linejoin="round"/>
      <rect x="-3.2" y="-1.6" width="6.4" height="1.8" fill="url(#${u}c)"/>
      <path d="M-1.6-4.4V3.4" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" opacity="0.65"/>
    </g>
    <g transform="translate(17.6 9.2) scale(0.6)">
      <path d="M0-8.4 3.2-5.4V3.6C3.2 5.6 1.8 7.2 0 8.4-1.8 7.2-3.2 5.6-3.2 3.6V-5.4z" fill="url(#${u}a)" stroke="#450a0a" stroke-width="1" stroke-linejoin="round"/>
      <path d="M-3.2-6.4L-6.4-9.2l.6 4.6 2.6 1.4zM3.2-6.4L6.4-9.2l-.6 4.6-2.6 1.4z" fill="url(#${u}b)" stroke="#450a0a" stroke-width="0.9" stroke-linejoin="round"/>
      <rect x="-3.2" y="-1.6" width="6.4" height="1.8" fill="url(#${u}c)"/>
      <path d="M-1.6-4.4V3.4" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" opacity="0.65"/>
    </g>
    <g transform="translate(12 11.4) scale(0.74)">
      <path d="M0-8.4 3.2-5.4V3.6C3.2 5.6 1.8 7.2 0 8.4-1.8 7.2-3.2 5.6-3.2 3.6V-5.4z" fill="url(#${u}a)" stroke="#450a0a" stroke-width="1" stroke-linejoin="round"/>
      <path d="M-3.2-6.4L-6.4-9.2l.6 4.6 2.6 1.4zM3.2-6.4L6.4-9.2l-.6 4.6-2.6 1.4z" fill="url(#${u}b)" stroke="#450a0a" stroke-width="0.9" stroke-linejoin="round"/>
      <rect x="-3.2" y="-1.6" width="6.4" height="1.8" fill="url(#${u}c)"/>
      <path d="M-1.6-4.4V3.4" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" opacity="0.65"/>
    </g>
  `,

  'weapon-mortar': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="#ecfccb"/>
        <stop offset="0.35" stop-color="#84cc16"/>
        <stop offset="0.72" stop-color="#3f6212"/>
        <stop offset="1" stop-color="#1a2e05"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.5" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#cbd5e1"/>
        <stop offset="0.5" stop-color="#64748b"/>
        <stop offset="1" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <path d="M12 1.9c2.8 0 4.9 2.9 4.9 6.7v3.6H7.1V8.6c0-3.8 2.1-6.7 4.9-6.7z" fill="url(#${u}a)" stroke="#1a2e05" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M12 1.9c2.8 0 4.9 2.9 4.9 6.7v3.6H12z" fill="#1a2e05" opacity="0.25"/>
    <rect x="7.1" y="11.4" width="9.8" height="2" fill="url(#${u}b)" stroke="#92400e" stroke-width="0.6"/>
    <rect x="8.8" y="13.2" width="6.4" height="4.4" fill="url(#${u}c)" stroke="#1e293b" stroke-width="0.8"/>
    <path d="M8.8 15.2L5.4 19.4v2.2l3.4-1.8zM15.2 15.2l3.4 4.2v2.2l-3.4-1.8z" fill="url(#${u}c)" stroke="#1e293b" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M10 17.8h4v2h-4z" fill="#475569" stroke="#1e293b" stroke-width="0.6"/>
    <path d="M9.2 4.4c.7-1 1.6-1.6 2.8-1.6" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.75"/>
    <path d="M8.8 3.4c1.6-2.2 5.2-2.4 6.8 0" fill="none" stroke="#fde047" stroke-width="0.8" stroke-linecap="round" opacity="0.55"/>
    <circle cx="12" cy="2.2" r="0.9" fill="#fef08a" opacity="0.9"/>
  `,

  'weapon-laser': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f5d0fe"/>
        <stop offset="0.35" stop-color="#e879f9"/>
        <stop offset="0.7" stop-color="#8b5cf6"/>
        <stop offset="1" stop-color="#4c1d95"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.5" stop-color="#67e8f9"/>
        <stop offset="1" stop-color="#0ea5e9"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.35" stop-color="#fef08a"/>
        <stop offset="0.7" stop-color="#f0abfc"/>
        <stop offset="1" stop-color="#a855f7" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${u}d" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#e2e8f0"/>
        <stop offset="0.5" stop-color="#64748b"/>
        <stop offset="1" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <line x1="5.4" y1="5.4" x2="17.4" y2="17.4" stroke="#a855f7" stroke-width="6" stroke-linecap="round" opacity="0.28"/>
    <line x1="5.4" y1="5.4" x2="17.4" y2="17.4" stroke="url(#${u}a)" stroke-width="3.6" stroke-linecap="round"/>
    <line x1="5.4" y1="5.4" x2="17.4" y2="17.4" stroke="url(#${u}b)" stroke-width="1.5" stroke-linecap="round"/>
    <rect x="0.8" y="2" width="5.6" height="3.2" rx="1.2" transform="rotate(45 3.6 3.6)" fill="url(#${u}d)" stroke="#0f172a" stroke-width="0.7"/>
    <circle cx="5.6" cy="5.6" r="1.2" fill="#a5f3fc" opacity="0.9"/>
    <circle cx="18.4" cy="18.4" r="5.2" fill="url(#${u}c)"/>
    <path d="${burstPath(18.4, 18.4, 8, 4.6, 1.7, -0.2)}" fill="#fef08a" opacity="0.92" stroke="#f0abfc" stroke-width="0.5" stroke-linejoin="round"/>
    <circle cx="18.4" cy="18.4" r="1.4" fill="#ffffff"/>
    <circle cx="9.8" cy="14.2" r="0.7" fill="#67e8f9" opacity="0.9"/>
    <circle cx="14.6" cy="8.8" r="0.7" fill="#f0abfc" opacity="0.9"/>
  `,

  'weapon-ice': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.3" stop-color="#bae6fd"/>
        <stop offset="0.65" stop-color="#38bdf8"/>
        <stop offset="1" stop-color="#0369a1"/>
      </linearGradient>
      <radialGradient id="${u}b" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#e0f2fe" stop-opacity="0.8"/>
        <stop offset="1" stop-color="#38bdf8" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="10" fill="url(#${u}b)" opacity="0.6"/>
    <path d="M3.4 16.2l2 2.6M6.6 19.6l1.4 1.6" fill="none" stroke="#bae6fd" stroke-width="1.2" stroke-linecap="round" opacity="0.75"/>
    <g transform="rotate(38 12 12) translate(12 12) scale(0.94) translate(-12 -12)">
      <path d="M12 1.8l4.6 5.4-1.2 10.8L12 22.2l-3.4-4.2L7.4 7.2z" fill="url(#${u}a)" stroke="#075985" stroke-width="0.9" stroke-linejoin="round"/>
      <path d="M12 1.8l4.6 5.4-1.2 10.8L12 22.2z" fill="#0369a1" opacity="0.25"/>
      <path d="M12 1.8v20.4M7.4 7.2l4.6 5.4 4.6-5.4M9.4 13l2.6 2.4 2.6-2.4" fill="none" stroke="#f0f9ff" stroke-width="0.9" stroke-linejoin="round" opacity="0.75"/>
      <path d="M9 5.6l3-2.6" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.9"/>
    </g>
    <path d="M18.8 3l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z" fill="#ffffff" opacity="0.9"/>
  `,

  'weapon-mine': (u) => mineIconMarkup(u, 'standard'),

  'weapon-frost-mine': (u) => mineIconMarkup(u, 'frost'),

  'weapon-heavy-mine': (u) => mineIconMarkup(u, 'heavy'),

  'weapon-blizzard': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.35" stop-color="#a5f3fc"/>
        <stop offset="0.7" stop-color="#38bdf8"/>
        <stop offset="1" stop-color="#1d4ed8"/>
      </linearGradient>
      <radialGradient id="${u}b" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#e0f2fe" stop-opacity="0.8"/>
        <stop offset="1" stop-color="#38bdf8" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="10" fill="url(#${u}b)" opacity="0.5"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20.8 6.2C17 2.4 9.8 3 6.4 6.8c-2.4 2.8-1.6 6.4 1.6 7.6 2.8 1 5.6-.6 5.6-3.2 0-2-1.8-3.2-3.6-2.6" stroke="#0369a1" stroke-width="3.6" opacity="0.45"/>
      <path d="M20.8 6.2C17 2.4 9.8 3 6.4 6.8c-2.4 2.8-1.6 6.4 1.6 7.6 2.8 1 5.6-.6 5.6-3.2 0-2-1.8-3.2-3.6-2.6" stroke="url(#${u}a)" stroke-width="2.2"/>
      <path d="M3.2 15.6c2.2 3.8 8.4 5.2 12.8 3.4 3-1.2 4.6-3.6 4.4-6.2" stroke="#0369a1" stroke-width="3.4" opacity="0.45"/>
      <path d="M3.2 15.6c2.2 3.8 8.4 5.2 12.8 3.4 3-1.2 4.6-3.6 4.4-6.2" stroke="url(#${u}a)" stroke-width="2"/>
    </g>
    <g fill="none" stroke="#e0f2fe" stroke-width="1.2" stroke-linecap="round">
      <path d="M17.2 16.2l1.4 2.4M19.9 14.8l-.1 2.8M15.3 18.9l-1.3 2.2"/>
    </g>
    <g fill="#ffffff">
      <circle cx="5.4" cy="11.6" r="0.8"/>
      <circle cx="8.8" cy="15.6" r="0.7"/>
      <circle cx="13.2" cy="4.8" r="0.8"/>
      <circle cx="16.4" cy="19.6" r="0.7"/>
    </g>
    <path d="M12.2 2.2l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z" fill="#e0f2fe" opacity="0.9"/>
  `,

  'weapon-fire': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.35" stop-color="#fb923c"/>
        <stop offset="0.72" stop-color="#ef4444"/>
        <stop offset="1" stop-color="#991b1b"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fffde7"/>
        <stop offset="0.6" stop-color="#fde047"/>
        <stop offset="1" stop-color="#f97316"/>
      </linearGradient>
    </defs>
    <path d="M14.6 2.4c.4 2.8-1.3 4.6-2.8 6.4-1.2 1.4-2.2 2.8-1.9 4.9-1.2-.6-2-1.5-2.4-2.8-1.2 1.6-1.6 3.4-1.1 5.2.9 3.2 3.7 5.1 7 4.8 3.6-.3 6.1-3 5.8-6.5-.2-3.7-3.6-5.7-4.6-12z" fill="url(#${u}a)" stroke="#991b1b" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M13.8 10.8c1.2 1.6 2 2.8 1.9 4.4-.1 1.7-1.5 3-3.3 3-1.8 0-3.2-1.4-3.2-3.2 0-1.5.9-2.5 2-3.6.4.6.8 1 1.3 1.3.1-.6.6-1.2 1.3-1.9z" fill="url(#${u}b)"/>
    <path d="M4.4 6.2c1.4 1 1.8 2.4 1.4 4.2-1.4-.8-2-2.2-1.4-4.2z" fill="url(#${u}a)" opacity="0.9"/>
    <path d="M5.8 2.6c.9.7 1.2 1.6 1 2.8-.9-.5-1.3-1.4-1-2.8z" fill="#fde047" opacity="0.9"/>
    <circle cx="7.6" cy="21" r="1.3" fill="url(#${u}a)"/>
    <circle cx="18.6" cy="19.6" r="1.1" fill="url(#${u}a)"/>
    <circle cx="16.2" cy="21.6" r="0.8" fill="#fde047"/>
    <path d="M10.2 4.6c.5 1.8-.2 3-.9 4.2" fill="none" stroke="#fff7c2" stroke-width="0.9" stroke-linecap="round" opacity="0.65"/>
  `,

  'weapon-firestorm': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fff7c2"/>
        <stop offset="0.35" stop-color="#fde047"/>
        <stop offset="0.7" stop-color="#f97316"/>
        <stop offset="1" stop-color="#b91c1c"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fb923c"/>
        <stop offset="0.6" stop-color="#dc2626"/>
        <stop offset="1" stop-color="#7f1d1d"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.5" cy="0.4" r="0.6">
        <stop offset="0" stop-color="#fef08a" stop-opacity="0.85"/>
        <stop offset="1" stop-color="#f97316" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="12" cy="6.4" rx="9.4" ry="4.2" fill="url(#${u}c)" opacity="0.6"/>
    <path d="M6.8 4.2c.2-1.8 1.2-2.8 2.6-3.4-.2 1.4-.2 2.6.4 3.8z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.6" stroke-linejoin="round"/>
    <path d="M14.4 3c1.6.2 2.8 1 3.4 2.4-1-.4-1.8-.4-2.8 0z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.6" stroke-linejoin="round"/>
    <path d="M2.8 5.6C5 2.4 16.2 1.8 21 4.8c-1.8 1.9-4.8 2.4-7.4 2.6-3 .2-6.8.2-10.8-1.8z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.8" stroke-linejoin="round"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4.2 8.6c3.6 1.4 11.6 1.4 15.6-.6" stroke="#7f1d1d" stroke-width="3.6" opacity="0.55"/>
      <path d="M4.2 8.6c3.6 1.4 11.6 1.4 15.6-.6" stroke="url(#${u}b)" stroke-width="2.2"/>
      <path d="M6 11.6c2.8 1.2 8.4 1.2 11.8-.2" stroke="#7f1d1d" stroke-width="3.2" opacity="0.55"/>
      <path d="M6 11.6c2.8 1.2 8.4 1.2 11.8-.2" stroke="url(#${u}a)" stroke-width="2"/>
      <path d="M8.4 14.6c2.2.9 5.4.9 8-.2" stroke="#7f1d1d" stroke-width="2.8" opacity="0.55"/>
      <path d="M8.4 14.6c2.2.9 5.4.9 8-.2" stroke="url(#${u}b)" stroke-width="1.8"/>
      <path d="M10.6 17.4c1.4.6 3 .6 4.6-.2" stroke="#7f1d1d" stroke-width="2.4" opacity="0.55"/>
      <path d="M10.6 17.4c1.4.6 3 .6 4.6-.2" stroke="url(#${u}a)" stroke-width="1.5"/>
    </g>
    <path d="M12 22.2c-1.6-2.2-2-3.8-1.2-5.4 1.2.7 2.6.7 3.8 0 .5 1.6-.1 3.2-2.6 5.4z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.8" stroke-linejoin="round"/>
    <circle cx="4.8" cy="3.8" r="0.9" fill="#fde047"/>
    <circle cx="19.4" cy="8.2" r="0.8" fill="#fb923c"/>
    <circle cx="5.2" cy="14.2" r="0.8" fill="#fde047"/>
    <circle cx="18.2" cy="16.4" r="0.9" fill="#f97316"/>
  `,

  'weapon-meteor': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff7c2"/>
        <stop offset="0.3" stop-color="#fde047"/>
        <stop offset="0.6" stop-color="#f97316"/>
        <stop offset="1" stop-color="#b91c1c"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#d97706"/>
        <stop offset="0.45" stop-color="#78350f"/>
        <stop offset="1" stop-color="#1c1917"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.35" cy="0.3" r="0.65">
        <stop offset="0" stop-color="#fbbf24" stop-opacity="0.85"/>
        <stop offset="1" stop-color="#f97316" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <path d="M2.2 2.2c.6 4.8 2.8 9 6.4 12.2l4.4-2.8c-2.4-2.4-5-4.4-8-5.8 2.4.2 4.4.2 6.2-.2-2.6-1-5.6-2-9-3.4z" fill="url(#${u}a)" stroke="#b45309" stroke-width="0.7" stroke-linejoin="round"/>
    <path d="M4.6 4.8c1.4 2.8 3.4 5.4 6 7.4l1.2-.8c-2-1.8-4.2-3.6-7.2-6.6z" fill="#fff7c2" opacity="0.8"/>
    <circle cx="15.2" cy="15" r="6.4" fill="url(#${u}c)" opacity="0.8"/>
    <path d="M12.2 11.4l4.2-2.2 4.6 1.4 2.2 4-1 4.4-4 2.6-4.6-1-2.4-3.6z" fill="url(#${u}b)" stroke="#1c1917" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M14.4 12.4l2.4-1 2.6 1" fill="none" stroke="#fbbf24" stroke-width="1" stroke-linecap="round" opacity="0.8"/>
    <path d="M13.6 15l3.4 1.6 2.8-1.2M14.6 16.6l-.6 2.6" fill="none" stroke="#f97316" stroke-width="1" stroke-linecap="round" opacity="0.85"/>
    <circle cx="17.6" cy="14.6" r="1" fill="#fde047" opacity="0.9"/>
    <circle cx="9.6" cy="6.2" r="0.8" fill="#fde047"/>
    <circle cx="6.2" cy="12.6" r="0.7" fill="#fb923c"/>
    <circle cx="19.8" cy="20.2" r="0.8" fill="#fde047"/>
  `,

  'weapon-bunker': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#f8fafc"/>
        <stop offset="0.35" stop-color="#cbd5e1"/>
        <stop offset="0.7" stop-color="#64748b"/>
        <stop offset="1" stop-color="#1e293b"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.5" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fb923c"/>
        <stop offset="1" stop-color="#b91c1c"/>
      </linearGradient>
      <linearGradient id="${u}d" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#fde68a"/>
        <stop offset="0.5" stop-color="#fb923c"/>
        <stop offset="1" stop-color="#7c2d12"/>
      </linearGradient>
    </defs>
    <path d="M4.8 8.2L1.8 5.4v4.6l3 .8zM4.8 15.8l-3 2.8v-4.6l3-.8z" fill="url(#${u}c)" stroke="#7f1d1d" stroke-width="0.7" stroke-linejoin="round"/>
    <path d="M4.6 7.6h9.8v8.8H4.6c-1.5 0-2.6-1.1-2.6-2.6v-3.6c0-1.5 1.1-2.6 2.6-2.6z" fill="url(#${u}a)" stroke="#1e293b" stroke-width="0.9" stroke-linejoin="round"/>
    <rect x="7.4" y="7.6" width="2.4" height="8.8" fill="url(#${u}b)" stroke="#92400e" stroke-width="0.6"/>
    <path d="M14.4 7.6l7 4.4-7 4.4z" fill="url(#${u}d)" stroke="#7c2d12" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M16 9.6l3.4 2.4-3.4 2.4M18.2 10.8l1.8 1.2-1.8 1.2" fill="none" stroke="#fff7c2" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>
    <path d="M5 9.4h6.6" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.8"/>
    <circle cx="12.6" cy="12" r="0.9" fill="#475569"/>
    <path d="M2.4 14.8l2.6.2M2.2 12h2.6" fill="none" stroke="#fda4af" stroke-width="0.8" stroke-linecap="round" opacity="0.7"/>
  `,

  'weapon-earthquake': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#d97706"/>
        <stop offset="0.5" stop-color="#92400e"/>
        <stop offset="1" stop-color="#431407"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.45" stop-color="#fb923c"/>
        <stop offset="1" stop-color="#dc2626"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#a3e635"/>
        <stop offset="0.6" stop-color="#4d7c0f"/>
        <stop offset="1" stop-color="#365314"/>
      </linearGradient>
    </defs>
    <g fill="none" stroke-linecap="round">
      <path d="M7.8 8.8C9.2 5.8 14.8 5.8 16.2 8.8" stroke="#7c2d12" stroke-width="3.2" opacity="0.55"/>
      <path d="M7.8 8.8C9.2 5.8 14.8 5.8 16.2 8.8" stroke="url(#${u}b)" stroke-width="1.9"/>
      <path d="M9.8 9.2C10.6 7.4 13.4 7.4 14.2 9.2" stroke="#7c2d12" stroke-width="2.8" opacity="0.5"/>
      <path d="M9.8 9.2C10.6 7.4 13.4 7.4 14.2 9.2" stroke="url(#${u}b)" stroke-width="1.6"/>
      <path d="M3.6 8.4l1.6 1.4M20.4 8.4l-1.6 1.4" stroke="url(#${u}b)" stroke-width="1.4"/>
    </g>
    <path d="M2.2 15.2l2.4-3.8 2.8 1.2 2-1.8 1.4 1.6-1 2.6 1.1 2.4-1.1 2.2.6 2.4H2.2z" fill="url(#${u}a)" stroke="#431407" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M21.8 15.2l-2.4-3.8-2.8 1.2-2-1.8-1.4 1.6 1 2.6-1.1 2.4 1.1 2.2-.6 2.4h8.2z" fill="url(#${u}a)" stroke="#431407" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M2.4 15l2.3-3.6 2.7 1.2 2-1.7M21.6 15l-2.3-3.6-2.7 1.2-2-1.7" fill="none" stroke="#a3e635" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>
    <path d="M11.8 10.8l1.6 2.4-1.6 2.2 2 2-1.4 2 1.4 1.8-1 1.2" fill="none" stroke="#7c2d12" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.6"/>
    <path d="M11.8 10.8l1.6 2.4-1.6 2.2 2 2-1.4 2 1.4 1.8-1 1.2" fill="none" stroke="url(#${u}b)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M5.4 3.4l1.4.8-.4 1.6-1.4-.6zM18.6 2.8l1.5 1-.7 1.4-1.4-.8zM15 4.4l1.2.8-.4 1.2-1.2-.6z" fill="#b45309" stroke="#431407" stroke-width="0.6" stroke-linejoin="round"/>
    <circle cx="12.2" cy="3" r="0.8" fill="#fde047"/>
    <circle cx="8.2" cy="2.4" r="0.6" fill="#fbbf24"/>
    <circle cx="20" cy="6" r="0.6" fill="#fbbf24"/>
  `,

  'weapon-rocket': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fca5a5"/>
        <stop offset="0.45" stop-color="#ef4444"/>
        <stop offset="1" stop-color="#7f1d1d"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#ecfccb"/>
        <stop offset="0.45" stop-color="#65a30d"/>
        <stop offset="1" stop-color="#365314"/>
      </linearGradient>
      <linearGradient id="${u}c" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fff9c4"/>
        <stop offset="0.4" stop-color="#fbbf24"/>
        <stop offset="0.75" stop-color="#f97316"/>
        <stop offset="1" stop-color="#dc2626"/>
      </linearGradient>
    </defs>
    <g transform="rotate(40 12 12) translate(12 12) scale(0.85) translate(-12 -12)">
      <g transform="translate(6.4 8.6) rotate(-8) scale(0.7)">
        <path d="M0-7c1.4 1.5 1.9 3.3 1.9 5.6h-3.8C-1.9-3.7-1.4-5.5 0-7z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.8" stroke-linejoin="round"/>
        <rect x="-1.9" y="-1.5" width="3.8" height="6" rx="0.5" fill="url(#${u}b)" stroke="#365314" stroke-width="0.6"/>
        <rect x="-1.9" y="0.2" width="3.8" height="1.2" fill="#fde047" opacity="0.85"/>
        <path d="M-1.9 1.4L-4.4 3.8v2.6l2.5-1zM1.9 1.4L4.4 3.8v2.6l-2.5-1z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.6" stroke-linejoin="round"/>
        <rect x="-1.2" y="4.3" width="2.4" height="1.4" rx="0.4" fill="#475569"/>
        <path d="M0 11.6c-1.5-1.5-2.2-3.1-1.9-5.1 1.2.5 2.6.5 4 0 .2 2-.5 3.6-2.1 5.1z" fill="url(#${u}c)" stroke="#b45309" stroke-width="0.5" stroke-linejoin="round"/>
        <path d="M0 10.4c-.7-.8-1-1.6-.8-2.6.5.2 1.1.2 1.7 0 .1 1-.3 1.8-.9 2.6z" fill="#fff7c2"/>
        <path d="M-0.8-4.8V2.8" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.65"/>
      </g>
      <g transform="translate(17.6 8.6) rotate(8) scale(0.7)">
        <path d="M0-7c1.4 1.5 1.9 3.3 1.9 5.6h-3.8C-1.9-3.7-1.4-5.5 0-7z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.8" stroke-linejoin="round"/>
        <rect x="-1.9" y="-1.5" width="3.8" height="6" rx="0.5" fill="url(#${u}b)" stroke="#365314" stroke-width="0.6"/>
        <rect x="-1.9" y="0.2" width="3.8" height="1.2" fill="#fde047" opacity="0.85"/>
        <path d="M-1.9 1.4L-4.4 3.8v2.6l2.5-1zM1.9 1.4L4.4 3.8v2.6l-2.5-1z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.6" stroke-linejoin="round"/>
        <rect x="-1.2" y="4.3" width="2.4" height="1.4" rx="0.4" fill="#475569"/>
        <path d="M0 11.6c-1.5-1.5-2.2-3.1-1.9-5.1 1.2.5 2.6.5 4 0 .2 2-.5 3.6-2.1 5.1z" fill="url(#${u}c)" stroke="#b45309" stroke-width="0.5" stroke-linejoin="round"/>
        <path d="M0 10.4c-.7-.8-1-1.6-.8-2.6.5.2 1.1.2 1.7 0 .1 1-.3 1.8-.9 2.6z" fill="#fff7c2"/>
        <path d="M-0.8-4.8V2.8" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.65"/>
      </g>
      <g transform="translate(12 10.6) scale(0.8)">
        <path d="M0-7c1.4 1.5 1.9 3.3 1.9 5.6h-3.8C-1.9-3.7-1.4-5.5 0-7z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.8" stroke-linejoin="round"/>
        <rect x="-1.9" y="-1.5" width="3.8" height="6" rx="0.5" fill="url(#${u}b)" stroke="#365314" stroke-width="0.6"/>
        <rect x="-1.9" y="0.2" width="3.8" height="1.2" fill="#fde047" opacity="0.85"/>
        <path d="M-1.9 1.4L-4.4 3.8v2.6l2.5-1zM1.9 1.4L4.4 3.8v2.6l-2.5-1z" fill="url(#${u}a)" stroke="#7f1d1d" stroke-width="0.6" stroke-linejoin="round"/>
        <rect x="-1.2" y="4.3" width="2.4" height="1.4" rx="0.4" fill="#475569"/>
        <path d="M0 11.6c-1.5-1.5-2.2-3.1-1.9-5.1 1.2.5 2.6.5 4 0 .2 2-.5 3.6-2.1 5.1z" fill="url(#${u}c)" stroke="#b45309" stroke-width="0.5" stroke-linejoin="round"/>
        <path d="M0 10.4c-.7-.8-1-1.6-.8-2.6.5.2 1.1.2 1.7 0 .1 1-.3 1.8-.9 2.6z" fill="#fff7c2"/>
        <path d="M-0.8-4.8V2.8" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.65"/>
      </g>
    </g>
  `,

  'weapon-homing': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#e0f2fe"/>
        <stop offset="0.5" stop-color="#38bdf8"/>
        <stop offset="1" stop-color="#1d4ed8"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#7dd3fc"/>
        <stop offset="0.5" stop-color="#2563eb"/>
        <stop offset="1" stop-color="#1e3a8a"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.5" stop-color="#f97316"/>
        <stop offset="1" stop-color="#dc2626"/>
      </radialGradient>
    </defs>
    <path d="M1.8 4.6l1.6 1.4M1.8 19.4l1.6-1.4" fill="none" stroke="#7dd3fc" stroke-width="1.1" stroke-linecap="round" opacity="0.7"/>
    <g transform="translate(8.9 7.7) rotate(29)">
      <rect x="-6.6" y="-1.15" width="8.8" height="2.3" rx="1.15" fill="url(#${u}a)" stroke="#0c4a6e" stroke-width="0.6"/>
      <path d="M1.6-3.4L7.6 0 1.6 3.4z" fill="url(#${u}b)" stroke="#0c4a6e" stroke-width="0.6" stroke-linejoin="round"/>
      <path d="M-5.6-1.1l-2-1.6v3.2l2-.5zM-5.6 1.1l-2 1.6v-3.2l2 .5z" fill="#38bdf8" stroke="#0c4a6e" stroke-width="0.5" stroke-linejoin="round"/>
      <path d="M-4.4-0.3h4.4" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.75"/>
    </g>
    <g transform="translate(8.9 16.3) rotate(-29)">
      <rect x="-6.6" y="-1.15" width="8.8" height="2.3" rx="1.15" fill="url(#${u}a)" stroke="#0c4a6e" stroke-width="0.6"/>
      <path d="M1.6-3.4L7.6 0 1.6 3.4z" fill="url(#${u}b)" stroke="#0c4a6e" stroke-width="0.6" stroke-linejoin="round"/>
      <path d="M-5.6-1.1l-2-1.6v3.2l2-.5zM-5.6 1.1l-2 1.6v-3.2l2 .5z" fill="#38bdf8" stroke="#0c4a6e" stroke-width="0.5" stroke-linejoin="round"/>
      <path d="M-4.4-0.3h4.4" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.75"/>
    </g>
    <circle cx="19" cy="12" r="2.3" fill="none" stroke="url(#${u}c)" stroke-width="1.5"/>
    <path d="M19 7.8v1.4M19 14.8v1.4M21.3 12h1.6M15.1 12h1.5" fill="none" stroke="url(#${u}c)" stroke-width="1.3" stroke-linecap="round"/>
    <circle cx="19" cy="12" r="0.9" fill="#fef08a"/>
  `,

  'weapon-barrage': (u) => `
    <defs>
      <linearGradient id="${u}a" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fffde7"/>
        <stop offset="0.35" stop-color="#fde047"/>
        <stop offset="0.7" stop-color="#f97316"/>
        <stop offset="1" stop-color="#dc2626"/>
      </linearGradient>
      <linearGradient id="${u}b" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#fb923c"/>
        <stop offset="0.55" stop-color="#ef4444"/>
        <stop offset="1" stop-color="#7f1d1d"/>
      </linearGradient>
      <radialGradient id="${u}c" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.5" stop-color="#fef08a"/>
        <stop offset="1" stop-color="#fb923c" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${u}d" x1="0.5" y1="0" x2="0.5" y2="1">
        <stop offset="0" stop-color="#64748b"/>
        <stop offset="1" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <ellipse cx="13.6" cy="19" rx="8.4" ry="3.6" fill="url(#${u}d)" opacity="0.4"/>
    <path d="${burstPath(8.6, 16.6, 7, 4.2, 2, 0.3)}" fill="url(#${u}b)" stroke="#7f1d1d" stroke-width="0.6" stroke-linejoin="round"/>
    <path d="${burstPath(17.4, 14.4, 8, 5.4, 2.6, -0.2)}" fill="url(#${u}b)" stroke="#7f1d1d" stroke-width="0.7" stroke-linejoin="round"/>
    <path d="${burstPath(17.4, 14.4, 8, 3.4, 1.6, -0.2)}" fill="url(#${u}a)"/>
    <path d="${burstPath(9.8, 9.4, 10, 7, 3.4, -0.4)}" fill="url(#${u}b)" stroke="#7f1d1d" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="${burstPath(9.8, 9.4, 10, 5.2, 2.4, -0.4)}" fill="url(#${u}a)"/>
    <circle cx="9.8" cy="9.4" r="3.2" fill="url(#${u}c)"/>
    <path d="${burstPath(9.8, 9.4, 8, 2.8, 1.3, 0.2)}" fill="#fffde7"/>
    <circle cx="4.4" cy="13.2" r="1" fill="#fde047" stroke="#b45309" stroke-width="0.4"/>
    <circle cx="21" cy="8.4" r="0.9" fill="#fb923c"/>
    <circle cx="21.2" cy="19.4" r="0.8" fill="#fde047"/>
    <path d="M4 5.2l1.2 1.2M19.4 3.4l.8 1.4M3 9.4l1-.4" fill="none" stroke="#fde68a" stroke-width="1" stroke-linecap="round" opacity="0.8"/>
  `,
};

/**
 * Возвращает inline-SVG иконку нужного размера.
 * Размер по умолчанию 24px; className добавляется к классам `tt-icon tt-icon--<name>`.
 */
/**
 * Внутренняя SVG-разметка иконки (viewBox 0 0 24 24) для растеризации вне DOM
 * (например, в Phaser-текстуры через SpriteFactory). uid должен быть уникальным
 * для градиентов внутри одного SVG.
 */
export function iconInnerSvg(name: IconName, uid: string = `tt-ic-${name}`): string {
  const builder = ICON_BUILDERS[name] ?? ICON_BUILDERS.star;
  return builder(uid);
}

export function icon(name: IconName, size: number = DEFAULT_ICON_SIZE, className: string = ''): SVGElement {
  const safeSize = Number.isFinite(size) && size > 0 ? size : DEFAULT_ICON_SIZE;
  const builder = ICON_BUILDERS[name] ?? ICON_BUILDERS.star;
  const uid = nextIconUid();
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(safeSize));
  svg.setAttribute('height', String(safeSize));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const classes = ['tt-icon', `tt-icon--${name}`, className].filter(Boolean);
  svg.setAttribute('class', classes.join(' '));
  svg.innerHTML = builder(uid);
  return svg;
}
