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
};

/**
 * Возвращает inline-SVG иконку нужного размера.
 * Размер по умолчанию 24px; className добавляется к классам `tt-icon tt-icon--<name>`.
 */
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
