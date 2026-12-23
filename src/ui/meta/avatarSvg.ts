// Процедурные inline-SVG аватары коллекции (viewBox 0 0 64 64, без DOM и внешних ассетов).
// Круглая рамка окрашена в цвет редкости, фон и уникальная эмблема берутся из каталога аватаров.
// id градиентов/клипов уникальны на каждый вызов (счётчик), чтобы не конфликтовать в DOM.

import { tr } from '../../i18n.ts';
import { AVATAR_DEFS, AVATAR_RARITY_COLORS, getAvatarDef } from '../../meta/config/avatars.ts';
import type { AvatarDef, AvatarEmblem } from '../../meta/config/avatars.ts';
import { DEFAULT_AVATAR_ID } from '../../meta/types.ts';

const DEFAULT_AVATAR_SIZE = 48;
const AVATAR_VIEWBOX = '0 0 64 64';

let avatarUidSeq = 0;

function nextAvatarUid(id: string): string {
  avatarUidSeq += 1;
  return `tt-av-${id}-${avatarUidSeq}`;
}

function resolveSize(size: number): number {
  if (!Number.isFinite(size) || size <= 0) {
    return DEFAULT_AVATAR_SIZE;
  }
  return size;
}

function formatSize(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- Эмблемы (координаты в системе 64x64, центр 32,32) ---

function chevronEmblem(def: AvatarDef): string {
  const { primary, accent } = def.colors;
  return `
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 30 L32 19 L44 30" stroke="${primary}" stroke-width="5.4"/>
      <path d="M20 42 L32 31 L44 42" stroke="${accent}" stroke-width="5.4"/>
    </g>`;
}

function reticleEmblem(def: AvatarDef): string {
  const { background, primary, accent } = def.colors;
  return `
    <g fill="none" stroke="${primary}" stroke-width="3.4" stroke-linecap="round">
      <circle cx="32" cy="32" r="11.6"/>
      <path d="M32 13.5V20 M32 44V50.5 M13.5 32H20 M44 32H50.5"/>
    </g>
    <circle cx="32" cy="32" r="4.6" fill="${accent}"/>
    <circle cx="32" cy="32" r="1.7" fill="${background}"/>`;
}

function gearEmblem(def: AvatarDef): string {
  const { background, primary, accent } = def.colors;
  const teeth = Array.from({ length: 8 }, (_, index) => {
    const angle = index * 45;
    return `<rect x="-2.9" y="-19" width="5.8" height="9" rx="1.7" transform="rotate(${angle})"/>`;
  }).join('');
  return `
    <g transform="translate(32 32)" fill="${primary}">${teeth}<circle r="13.2"/></g>
    <circle cx="32" cy="32" r="9.4" fill="none" stroke="${accent}" stroke-width="1.6" opacity="0.85"/>
    <circle cx="32" cy="32" r="6.4" fill="${background}"/>`;
}

function eyeEmblem(def: AvatarDef): string {
  const { background, primary, accent } = def.colors;
  return `
    <path d="M11 32 Q32 13.5 53 32 Q32 50.5 11 32 Z" fill="${primary}"/>
    <path d="M11 32 Q32 13.5 53 32" fill="none" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="32" cy="32" r="9.2" fill="${background}"/>
    <circle cx="32" cy="32" r="6.6" fill="${accent}"/>
    <circle cx="34.2" cy="29.6" r="2.1" fill="#ffffff" opacity="0.92"/>`;
}

function crossEmblem(def: AvatarDef): string {
  const { primary, accent } = def.colors;
  return `
    <g fill="${primary}">
      <rect x="26.5" y="13.5" width="11" height="37" rx="3.2"/>
      <rect x="13.5" y="26.5" width="37" height="11" rx="3.2"/>
    </g>
    <g fill="${accent}">
      <rect x="29.9" y="20.5" width="4.2" height="23" rx="1.6"/>
      <rect x="20.5" y="29.9" width="23" height="4.2" rx="1.6"/>
    </g>`;
}

function shieldEmblem(def: AvatarDef): string {
  const { background, primary, accent } = def.colors;
  return `
    <path d="M32 10.5 L49 16 V30.5 C49 42.5 42 50.6 32 54 C22 50.6 15 42.5 15 30.5 V16 Z" fill="${primary}"/>
    <path d="M32 14.8 L45.6 19 V30.5 C45.6 40.2 40.2 46.8 32 49.9 Z" fill="${accent}" opacity="0.35"/>
    <path d="M32 10.5 L49 16 V30.5 C49 42.5 42 50.6 32 54 C22 50.6 15 42.5 15 30.5 V16 Z" fill="none" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M23 27 H41 M23 35 H41" fill="none" stroke="${background}" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>
    <circle cx="32" cy="42" r="2.6" fill="${background}" opacity="0.85"/>`;
}

function wingsEmblem(def: AvatarDef): string {
  const { background, primary, accent } = def.colors;
  return `
    <path d="M29 30 L12 17 Q9 27 12 36 Q16.5 34 19 39 Q23 36.5 29 41 Z" fill="${primary}"/>
    <path d="M35 30 L52 17 Q55 27 52 36 Q47.5 34 45 39 Q41 36.5 35 41 Z" fill="${primary}"/>
    <path d="M13 27 L25 32 M12.5 32.5 L24 36.5 M51 27 L39 32 M51.5 32.5 L40 36.5" fill="none" stroke="${accent}" stroke-width="1.6" stroke-linecap="round" opacity="0.75"/>
    <circle cx="32" cy="32" r="6.6" fill="${accent}"/>
    <circle cx="32" cy="32" r="2.4" fill="${background}"/>`;
}

function arrowEmblem(def: AvatarDef): string {
  const { primary, accent } = def.colors;
  return `
    <g transform="rotate(45 32 32)" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M32 15 V47" stroke="${primary}" stroke-width="4.2"/>
      <path d="M22 25 L32 13.5 L42 25" stroke="${primary}" stroke-width="4.6"/>
      <path d="M24 43.5 L32 47.5 L40 43.5" stroke="${accent}" stroke-width="3.2"/>
      <path d="M24 49.5 L32 53.5 L40 49.5" stroke="${accent}" stroke-width="3.2"/>
    </g>`;
}

function starEmblem(def: AvatarDef): string {
  const { primary, accent } = def.colors;
  return `
    <path d="M32 12.6 L36.7 25.4 L50.3 25.9 L39.5 34.3 L43.4 47.4 L32 39.7 L20.6 47.4 L24.5 34.3 L13.7 25.9 L27.3 25.4 Z" fill="${primary}" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M32 20.5 L34.5 27.8 L42.2 28.1 L36 32.9 L38.1 40.3 L32 36 L25.9 40.3 L28 32.9 L21.8 28.1 L29.5 27.8 Z" fill="${accent}" opacity="0.55"/>`;
}

function crownEmblem(def: AvatarDef): string {
  const { background, primary, accent } = def.colors;
  return `
    <path d="M14 42 L10.8 21.5 L23 30.5 L32 14.5 L41 30.5 L53.2 21.5 L50 42 Z" fill="${primary}" stroke="${accent}" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="14" y="44" width="36" height="6.6" rx="2.6" fill="${primary}" stroke="${accent}" stroke-width="1.6"/>
    <circle cx="32" cy="14" r="2.9" fill="${accent}"/>
    <circle cx="10.8" cy="21" r="2.5" fill="${accent}"/>
    <circle cx="53.2" cy="21" r="2.5" fill="${accent}"/>
    <circle cx="32" cy="38" r="2.6" fill="${accent}"/>
    <circle cx="22" cy="47.3" r="1.5" fill="${background}"/>
    <circle cx="32" cy="47.3" r="1.5" fill="${background}"/>
    <circle cx="42" cy="47.3" r="1.5" fill="${background}"/>`;
}

const EMBLEM_BUILDERS: Readonly<Record<AvatarEmblem, (def: AvatarDef) => string>> = {
  chevron: chevronEmblem,
  reticle: reticleEmblem,
  gear: gearEmblem,
  eye: eyeEmblem,
  cross: crossEmblem,
  shield: shieldEmblem,
  wings: wingsEmblem,
  arrow: arrowEmblem,
  star: starEmblem,
  crown: crownEmblem,
};

function legendarySparkles(): string {
  return `
    <g fill="#fffbe6" opacity="0.9">
      <path d="M16.5 15.5l.9 1.9 1.9.9-1.9.9-.9 1.9-.9-1.9-1.9-.9 1.9-.9z"/>
      <path d="M47 14.5l.7 1.5 1.5.7-1.5.7-.7 1.5-.7-1.5-1.5-.7 1.5-.7z"/>
      <circle cx="49" cy="45" r="1.2"/>
    </g>`;
}

/**
 * Возвращает строку inline-SVG аватара (viewBox="0 0 64 64") заданного размера.
 * Неизвестный id безопасно отображается как DEFAULT_AVATAR_ID (recruit);
 * некорректный size заменяется на 48. id градиентов/клипов уникальны на каждый вызов.
 */
export function avatarSvg(avatarId: string, size: number = DEFAULT_AVATAR_SIZE): string {
  const requested = typeof avatarId === 'string' ? avatarId : '';
  const knownDef = getAvatarDef(requested);
  const def: AvatarDef = knownDef ?? getAvatarDef(DEFAULT_AVATAR_ID) ?? AVATAR_DEFS[0];
  const resolvedId = def.id;
  const uid = nextAvatarUid(resolvedId);
  const dim = formatSize(resolveSize(size));
  const rarityColor = AVATAR_RARITY_COLORS[def.rarity];
  const { background, primary } = def.colors;
  const classes = [
    'tt-avatar-svg',
    `tt-avatar-svg--${resolvedId}`,
    `tt-avatar-svg--${def.rarity}`,
    knownDef ? '' : 'tt-avatar-svg--fallback',
  ]
    .filter(Boolean)
    .join(' ');
  const sparkles = def.rarity === 'legendary' ? legendarySparkles() : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${AVATAR_VIEWBOX}" width="${dim}" height="${dim}" role="img" aria-label="${escapeAttr(`${tr('Аватар: ', 'Avatar: ')}${def.name}`)}" class="${classes}" data-avatar="${resolvedId}" data-rarity="${def.rarity}">
  <defs>
    <linearGradient id="${uid}-bg" x1="0.1" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.2"/>
      <stop offset="0.45" stop-color="${background}" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0.42"/>
    </linearGradient>
    <radialGradient id="${uid}-aura" cx="0.5" cy="0.42" r="0.55">
      <stop offset="0" stop-color="${primary}" stop-opacity="0.28"/>
      <stop offset="1" stop-color="${primary}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="${uid}-clip">
      <circle cx="32" cy="32" r="27.6"/>
    </clipPath>
  </defs>
  <circle cx="32" cy="32" r="29.6" fill="${background}"/>
  <circle cx="32" cy="32" r="27.6" fill="${background}"/>
  <circle cx="32" cy="32" r="27.6" fill="url(#${uid}-bg)"/>
  <circle cx="32" cy="32" r="27.6" fill="url(#${uid}-aura)"/>
  <g clip-path="url(#${uid}-clip)">
    <path d="M-4 44 L44 -4 M10 66 L66 10" fill="none" stroke="#ffffff" stroke-width="1.2" opacity="0.06"/>
    ${EMBLEM_BUILDERS[def.emblem](def)}
    ${sparkles}
  </g>
  <circle cx="32" cy="32" r="27.6" fill="none" stroke="${rarityColor}" stroke-width="1.4" opacity="0.6"/>
  <circle cx="32" cy="32" r="29.6" fill="none" stroke="${rarityColor}" stroke-width="4"/>
  <path d="M11.2 22.3 A23 23 0 0 1 22.3 11.2" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity="0.35"/>
  <path d="M52.8 41.7 A23 23 0 0 1 41.7 52.8" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.16"/>
</svg>`;
}
