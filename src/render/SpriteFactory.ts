// SVG-спрайты в коде (Tank Stars style): танки, бочка, ящики с парашютом, снаряды и иконки.
// Все SVG — валидный XML без внешних ссылок; текстуры растеризуются Phaser в 2x,
// а игровые объекты создаются с масштабом 0.5, чтобы логический размер совпал с геометрией.

import type Phaser from 'phaser';
import { TANK } from '../game/constants';
import type { CrateKind } from '../game/core/crates';
import { SKIN_IDS } from '../meta/lootConfig';
import type { SkinId } from '../meta/types';
import { iconInnerSvg } from '../ui/meta/icons';
import type { IconName } from '../ui/meta/icons';
import { DEPTH, THEME } from '../ui/theme';

/** Сторона танка: игрок (золотой) или враг (алый). */
export type TankSide = 'player' | 'enemy';

/** Вид снаряда: ракета/трассер или граната. */
export type ProjectileKind = 'rocket' | 'grenade';

export interface TankSprites {
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Image;
  turret: Phaser.GameObjects.Container;
  barrel: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
}

export interface CrateSprites {
  root: Phaser.GameObjects.Container;
  canopy: Phaser.GameObjects.Image;
}

// Палитра дизайн-системы, разложенная на короткие алиасы для SVG-шаблонов.
const P = THEME.colors.actors.player;
const E = THEME.colors.actors.enemy;
const ACID = THEME.colors.actors.acid;
const BARREL_C = THEME.colors.actors.barrel;
const CRATE_C = THEME.colors.actors.crate;
const PROJ_C = THEME.colors.actors.projectile;
const UI = THEME.colors.ui;
const TERRAIN = THEME.colors.terrain;

// Множитель растеризации SVG: текстура 2x, логический масштаб 0.5.
const RENDER_SCALE = 2;
const LOGIC_SCALE = 1 / RENDER_SCALE;

// Логические размеры спрайтов (px в игровом мире).
const SIZE = {
  tankBody: { w: 76, h: 44 },
  tankTurret: { w: 38, h: 32 },
  tankBarrel: { w: 52, h: 16 },
  barrel: { w: 30, h: 38 },
  crate: { w: 34, h: 34 },
  canopy: { w: 60, h: 52 },
  rocket: { w: 30, h: 12 },
  grenade: { w: 18, h: 18 },
  weaponIcon: { w: 40, h: 40 },
  weaponSwitchIcon: { w: 24, h: 24 },
  fuelIcon: { w: 24, h: 24 },
  pickupIcon: { w: 32, h: 32 },
  shadow: { w: 86, h: 18 },
  tutorialFinger: { w: 64, h: 64 },
} as const;

// Ключи текстур с префиксом spr-.
type PlayerTankVariantId = 'avanguard' | 'cryo' | 'inferno' | 'titan' | 'groza';

interface PlayerTankPalette {
  primary: string;
  light: string;
  dark: string;
  shadow: string;
}

const PLAYER_TANK_IDS: readonly PlayerTankVariantId[] = [
  'avanguard',
  'cryo',
  'inferno',
  'titan',
  'groza',
];

const FALLBACK_TANK_VARIANT: PlayerTankVariantId = 'avanguard';

// Палитры боевых спрайтов совпадают с цветами танков в мета-конфиге.
const PLAYER_TANK_PALETTES: Readonly<Record<PlayerTankVariantId, PlayerTankPalette>> = {
  avanguard: { primary: '#fbbf24', light: '#fef3c7', dark: '#b45309', shadow: '#7c2d12' },
  cryo: { primary: '#38bdf8', light: '#e0f2fe', dark: '#0369a1', shadow: '#0c4a6e' },
  inferno: { primary: '#f97316', light: '#fde68a', dark: '#b91c1c', shadow: '#7f1d1d' },
  titan: { primary: '#8a9a4b', light: '#e7d7a8', dark: '#6b4f2a', shadow: '#3f2d18' },
  groza: { primary: '#facc15', light: '#ede9fe', dark: '#7c3aed', shadow: '#4c1d95' },
};

// Единые палитры скинов для боевых спрайтов (форма танка сохраняется).
const PLAYER_TANK_SKIN_PALETTES: Readonly<Record<Exclude<SkinId, 'default'>, PlayerTankPalette>> = {
  camo: { primary: '#5f7f2a', light: '#dcecb8', dark: '#3f5a1a', shadow: '#24350d' },
  neon: { primary: '#312e81', light: '#a5f3fc', dark: '#1e1b4b', shadow: '#0f0a2e' },
  golden: { primary: '#ffd23f', light: '#fff8c9', dark: '#f59e0b', shadow: '#92400e' },
};

function resolvePlayerTankPalette(
  tankId: PlayerTankVariantId,
  skin: SkinId,
): PlayerTankPalette {
  return skin === 'default'
    ? PLAYER_TANK_PALETTES[tankId]
    : PLAYER_TANK_SKIN_PALETTES[skin];
}

function normalizePlayerTankSkin(skin: string | undefined): SkinId {
  if (skin === 'camo' || skin === 'neon' || skin === 'golden') {
    return skin;
  }
  return 'default';
}

function playerTankKeys(
  tankId: PlayerTankVariantId,
  skin: SkinId,
): { body: string; turret: string; barrel: string } {
  const prefix = `spr-tank-${tankId}-${skin}`;
  return {
    body: `${prefix}-body`,
    turret: `${prefix}-turret`,
    barrel: `${prefix}-barrel`,
  };
}

function normalizePlayerTankId(tankId: string | undefined): PlayerTankVariantId {
  if (tankId === 'cryo' || tankId === 'inferno' || tankId === 'titan' || tankId === 'groza') {
    return tankId;
  }
  return FALLBACK_TANK_VARIANT;
}

const KEY = {
  enemyBody: 'spr-tank-enemy-body',
  enemyTurret: 'spr-tank-enemy-turret',
  tankBarrel: 'spr-tank-barrel',
  barrel: 'spr-barrel',
  crateMedkit: 'spr-crate-medkit',
  crateWeapon: 'spr-crate-weapon',
  crateUtility: 'spr-crate-utility',
  canopy: 'spr-canopy',
  rocket: 'spr-projectile-rocket',
  grenade: 'spr-projectile-grenade',
  iconBazooka: 'spr-icon-bazooka',
  iconGrenade: 'spr-icon-grenade',
  iconShotgun: 'spr-icon-shotgun',
  iconFallback: 'spr-icon-fallback',
  iconWeaponSwitch: 'spr-icon-weapon-switch',
  iconFuel: 'spr-icon-fuel',
  boosterFallback: 'spr-booster-fallback',
  pickupMedkit: 'spr-pickup-medkit',
  pickupWeapon: 'spr-pickup-weapon',
  pickupUtility: 'spr-pickup-utility',
  shadow: 'spr-shadow',
  tutorialFinger: 'spr-tutorial-finger',
} as const;

// Оформление иконок и ящиков: цвета и символ для каждого типа.
const CRATE_ACCENTS: Readonly<Record<CrateKind, { light: string; main: string; dark: string }>> = {
  medkit: { light: ACID.light, main: ACID.main, dark: ACID.mid },
  weapon: { light: E.light, main: UI.red, dark: E.shadow },
  utility: { light: UI.hpPlayerLight, main: UI.blue, dark: '#1d4ed8' },
};

const CRATE_KEYS: Readonly<Record<CrateKind, string>> = {
  medkit: KEY.crateMedkit,
  weapon: KEY.crateWeapon,
  utility: KEY.crateUtility,
};

const PICKUP_KEYS: Readonly<Record<CrateKind, string>> = {
  medkit: KEY.pickupMedkit,
  weapon: KEY.pickupWeapon,
  utility: KEY.pickupUtility,
};

// Иконки 18 боевых оружий: многоцветные SVG из ui/meta/icons (viewBox 24×24).
// Базовые 3 сохраняют собственные прорисованные 40×40-иконки, остальные 15 — отсюда.
const WEAPON_ICON_NAMES: Readonly<Record<string, IconName>> = {
  bazooka: 'weapon-bazooka',
  grenade: 'weapon-grenade',
  shotgun: 'weapon-shotgun',
  airstrike: 'weapon-airstrike',
  mortar: 'weapon-mortar',
  laser: 'weapon-laser',
  ice_shell: 'weapon-ice',
  frost_mine: 'weapon-frost-mine',
  blizzard: 'weapon-blizzard',
  napalm: 'weapon-fire',
  firestorm: 'weapon-firestorm',
  meteor: 'weapon-meteor',
  bunker_buster: 'weapon-bunker',
  heavy_mine: 'weapon-heavy-mine',
  earthquake: 'weapon-earthquake',
  rocket_salvo: 'weapon-rocket',
  homing_rocket: 'weapon-homing',
  barrage: 'weapon-barrage',
};

const BASE_WEAPON_ICON_IDS: ReadonlySet<string> = new Set(['bazooka', 'grenade', 'shotgun']);

// Иконки 5 бустеров для HUD боя (те же многоцветные SVG, что в меню).
const BOOSTER_ICON_NAMES: Readonly<Record<string, IconName>> = {
  armor_plate: 'booster-armor',
  double_tank: 'booster-fuel',
  laser_ballistics: 'booster-aim',
  super_charge: 'booster-charge',
  repair_kit: 'booster-repair',
};

// Смещение купола парашюта относительно центра ящика: низ спрайта строп совпадает с верхом ящика.
const CANOPY_OFFSET_Y = -43;
// Прозрачность контактной тени танка (сам градиент — чёрный -> прозрачный).
const SHADOW_ALPHA = 0.38;
// Размер иконок по умолчанию (квадрат).
const WEAPON_ICON_SIZE = 40;
const PICKUP_ICON_SIZE = 32;

interface SvgAsset {
  key: string;
  w: number;
  h: number;
  svg: string;
}

// Кэш собранных SVG-строк: preload может вызываться повторно после scene.restart().
let cachedAssets: readonly SvgAsset[] | null = null;

// Обёртка корневого тега SVG с явными width/height и viewBox.
function svgDoc(width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}

// Phaser 4 декодирует data:-URI через atob, поэтому SVG кодируем строго в base64.
// Обёртка многоцветной SVG-иконки (viewBox 24×24) в квадрат нужного размера.
function iconSvgDoc(iconName: IconName, width: number, height: number, uid: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 24 24" fill="none">${iconInnerSvg(iconName, uid)}</svg>`;
}

function svgToDataUri(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

// --- Боевые спрайты танков игрока (5 вариантов, смотрят вправо) ---

function playerTankBodySvg(tankId: PlayerTankVariantId, skin: SkinId): string {
  const c = resolvePlayerTankPalette(tankId, skin);
  const p = `${tankId}-${skin}`;
  const treads = [8.4, 16.4, 24.4, 32.4, 40.4, 48.4, 56.4, 64.4]
    .map(
      (x) =>
        `<rect x="${x}" y="41.3" width="5.4" height="2.3" rx="1.1" fill="${c.shadow}" opacity="0.6"/>`,
    )
    .join('');
  const wheels = [14, 26, 38, 50, 62]
    .map(
      (cx) => `
    <circle cx="${cx}" cy="35.8" r="5.5" fill="url(#${p}-wheel)" stroke="${c.shadow}" stroke-width="0.8" stroke-opacity="0.55"/>
    <circle cx="${cx}" cy="35.8" r="2.6" fill="${c.shadow}"/>
    <circle cx="${cx}" cy="35.8" r="1.1" fill="${c.light}"/>`,
    )
    .join('');

  const hullShapes: Readonly<Record<PlayerTankVariantId, string>> = {
    avanguard:
      'M 8 33 L 6 26 Q 6 20.5 12 19 L 48 12 Q 57 10 64 14 L 72 21 Q 75.5 24.5 73 28.5 L 70 33 Z',
    cryo: 'M 8 33 L 7 25 L 15 17 L 45 11 L 62 13 L 72 21 L 73 27 L 70 33 Z',
    inferno: 'M 8 33 L 6 25 L 11 18 L 42 12 L 62 14 L 73 22 L 70 33 Z',
    titan: 'M 8 33 L 5 24 L 9 17 L 44 11 L 65 14 L 74 22 L 71 33 Z',
    groza: 'M 8 33 L 6 25 L 13 18 L 46 11 L 63 13 L 74 23 L 70 33 Z',
  };

  const extras: Readonly<Record<PlayerTankVariantId, string>> = {
    avanguard: `
  <path d="M 51 21.5 L 56 24 L 51 26.5" stroke="${c.shadow}" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M 56 21.5 L 61 24 L 56 26.5" stroke="${c.shadow}" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    cryo: `
  <path d="M 10 18.5 L 12.5 7.5 L 15.5 17.5 Z" fill="#bae6fd" stroke="#0369a1" stroke-width="0.6"/>
  <path d="M 15 17 L 18.5 5.5 L 21.5 15.5 Z" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.6"/>
  <path d="M 21 15.5 L 24.5 8.5 L 26.5 14.5 Z" fill="#7dd3fc" stroke="#0369a1" stroke-width="0.6"/>
  <path d="M 14 25.5 L 30 22.5" stroke="#e0f2fe" stroke-width="1.4" opacity="0.75" stroke-linecap="round"/>`,
    inferno: `
  <rect x="2" y="14.5" width="18" height="15.5" rx="7" fill="#dc2626" stroke="${c.shadow}" stroke-width="0.9"/>
  <rect x="5.5" y="15" width="2.2" height="14.5" fill="#7f1d1d" opacity="0.7"/>
  <rect x="12.5" y="15" width="2.2" height="14.5" fill="#7f1d1d" opacity="0.7"/>
  <path d="M 14 17.5 Q 20 14 22 17" stroke="#fde68a" stroke-width="1.6" fill="none" opacity="0.7" stroke-linecap="round"/>
  <path d="M 20 22 Q 26 19.5 30 21.5" stroke="#7f1d1d" stroke-width="1.8" fill="none" stroke-linecap="round"/>
  <rect x="52" y="20" width="8" height="3.2" rx="1.2" fill="#fde68a" opacity="0.6"/>`,
    titan: `
  <rect x="9" y="21.5" width="55" height="8.5" rx="2.2" fill="${c.dark}" opacity="0.88"/>
  <path d="M 17 21.5 V 30 M 27 21.5 V 30 M 37 21.5 V 30 M 47 21.5 V 30 M 57 21.5 V 30" stroke="${c.shadow}" stroke-width="1.1" opacity="0.65"/>
  <rect x="59" y="16.5" width="12.5" height="10.5" rx="2.4" fill="${c.light}" opacity="0.35"/>
  <circle cx="14" cy="25.6" r="1.1" fill="${c.light}" opacity="0.85"/>
  <circle cx="32" cy="25.6" r="1.1" fill="${c.light}" opacity="0.85"/>
  <circle cx="52" cy="25.6" r="1.1" fill="${c.light}" opacity="0.85"/>`,
    groza: `
  <path d="M 10 21.5 L 26 18.5 L 26 23.5 L 10 26.5 Z" fill="${c.dark}" opacity="0.9"/>
  <path d="M 36 19.5 L 37.8 23 L 41.5 23.4 L 38.7 25.9 L 39.5 29.4 L 36 27.5 L 32.5 29.4 L 33.3 25.9 L 30.5 23.4 L 34.2 23 Z" fill="${c.light}" opacity="0.95"/>
  <path d="M 46 19 L 60 21.5" stroke="${c.dark}" stroke-width="2.2" opacity="0.85" stroke-linecap="round"/>`,
  };

  const body = `
  <defs>
    <linearGradient id="${p}-hull" x1="0.1" y1="0" x2="0.55" y2="1">
      <stop offset="0" stop-color="${c.light}"/>
      <stop offset="0.4" stop-color="${c.primary}"/>
      <stop offset="1" stop-color="${c.dark}"/>
    </linearGradient>
    <linearGradient id="${p}-front" x1="0" y1="0" x2="0.6" y2="1">
      <stop offset="0" stop-color="${c.light}"/>
      <stop offset="0.55" stop-color="${c.primary}"/>
      <stop offset="1" stop-color="${c.dark}"/>
    </linearGradient>
    <linearGradient id="${p}-track" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c.dark}"/>
      <stop offset="0.45" stop-color="#2f2418"/>
      <stop offset="1" stop-color="#17110a"/>
    </linearGradient>
    <radialGradient id="${p}-wheel" cx="0.35" cy="0.3" r="0.75">
      <stop offset="0" stop-color="${c.light}"/>
      <stop offset="0.55" stop-color="${c.dark}"/>
      <stop offset="1" stop-color="${c.shadow}"/>
    </radialGradient>
  </defs>
  <rect x="4" y="28" width="68" height="16" rx="8" fill="url(#${p}-track)"/>
  <path d="M 8 30.6 L 68 30.6" stroke="${c.light}" stroke-width="1" opacity="0.3"/>
  ${wheels}
  ${treads}
  <path d="${hullShapes[tankId]}" fill="url(#${p}-hull)"/>
  <path d="M 12.5 19 L 48 12.2 Q 56.5 10.4 63.4 14 L 54 18.2 Q 47 20 40 20.8 L 15 23.6 Z" fill="${c.light}" opacity="0.42"/>
  <path d="M 8.4 31 L 69.5 31 L 68.8 33 L 9.4 33 Z" fill="${c.shadow}" opacity="0.9"/>
  <path d="M 64 14 L 72 21 Q 75.5 24.5 73 28.5 L 70 33 L 62.5 33 L 63.5 27.5 L 60.5 19.5 Z" fill="url(#${p}-front)"/>
  <path d="M 63.6 14.6 L 61.3 20 L 62.5 33" stroke="${c.shadow}" stroke-width="1.1" fill="none" opacity="0.6"/>
  <path d="M 64.6 15.2 L 71.8 21.8" stroke="#ffffff" stroke-width="1.6" fill="none" opacity="0.85" stroke-linecap="round"/>
  <path d="M 65.6 22.8 L 70.6 27.6 M 64.4 26.8 L 68.4 30.6" stroke="${c.light}" stroke-width="1.5" fill="none" opacity="0.7" stroke-linecap="round"/>
  <path d="M 12 19.4 L 48 12.6 Q 56.5 10.8 63.4 14.4" stroke="#ffffff" stroke-width="2.2" fill="none" opacity="0.8" stroke-linecap="round"/>
  <path d="M 10.6 24.6 L 17.5 23.1 M 11.2 27.2 L 18 25.7" stroke="${c.shadow}" stroke-width="1.7" fill="none" opacity="0.55" stroke-linecap="round"/>
  <circle cx="13" cy="21.4" r="0.9" fill="${c.shadow}" opacity="0.65"/>
  <circle cx="20" cy="19.9" r="0.9" fill="${c.shadow}" opacity="0.65"/>
  <ellipse cx="38" cy="15.4" rx="17" ry="5.2" fill="${c.shadow}" opacity="0.55"/>
  <ellipse cx="38" cy="14" rx="16" ry="4.4" fill="${c.dark}"/>
  <path d="M 24 13.2 Q 38 9.6 52 13.2" stroke="${c.light}" stroke-width="1.4" fill="none" opacity="0.85" stroke-linecap="round"/>
  ${extras[tankId]}`;
  return svgDoc(SIZE.tankBody.w, SIZE.tankBody.h, body);
}

function playerTankTurretSvg(tankId: PlayerTankVariantId, skin: SkinId): string {
  const c = resolvePlayerTankPalette(tankId, skin);
  const p = `${tankId}-${skin}`;
  const defs = `
  <defs>
    <linearGradient id="${p}-tower" x1="0.15" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="${c.light}"/>
      <stop offset="0.45" stop-color="${c.primary}"/>
      <stop offset="1" stop-color="${c.dark}"/>
    </linearGradient>
    <linearGradient id="${p}-tower-shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c.shadow}" stop-opacity="0"/>
      <stop offset="1" stop-color="${c.shadow}" stop-opacity="0.6"/>
    </linearGradient>
    <radialGradient id="${p}-hatch" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stop-color="${c.light}"/>
      <stop offset="0.55" stop-color="${c.primary}"/>
      <stop offset="1" stop-color="${c.dark}"/>
    </radialGradient>
  </defs>`;

  let body: string;
  if (tankId === 'cryo') {
    body = `${defs}
  <path d="M 5 22 L 7 11 L 16 4 L 28 4 L 36 12 L 34 26 L 24 30 L 10 28 Z" fill="url(#${p}-tower)"/>
  <path d="M 7 11 L 16 4 L 28 4 L 21 9 L 12 10 Z" fill="${c.light}" opacity="0.55"/>
  <path d="M 27 6 L 30 0.8 L 32 7 Z" fill="#bae6fd" stroke="#0369a1" stroke-width="0.6"/>
  <path d="M 31 9 L 35 4.5 L 35.5 11 Z" fill="#e0f2fe" stroke="#0369a1" stroke-width="0.6"/>
  <path d="M 12 24 L 27 22" stroke="#e0f2fe" stroke-width="1.4" opacity="0.8" stroke-linecap="round"/>
  <rect x="14" y="14" width="10" height="9" rx="2.2" fill="${c.dark}" opacity="0.75"/>
  <circle cx="19" cy="18.5" r="3" fill="url(#${p}-hatch)" stroke="${c.shadow}" stroke-width="0.8"/>
  <circle cx="30" cy="17" r="2.4" fill="${c.light}" opacity="0.85"/>
  <circle cx="30" cy="23" r="2.4" fill="${c.light}" opacity="0.7"/>`;
  } else if (tankId === 'inferno') {
    body = `${defs}
  <path d="M 3 17 L 7 8 L 24 6 L 36 14 L 34 27 L 8 29 Z" fill="url(#${p}-tower)"/>
  <path d="M 7 8 L 24 6 L 35 13 L 26 11 L 11 12 Z" fill="${c.light}" opacity="0.55"/>
  <path d="M 18 23 C 13.5 20 15 14.5 18.5 11 C 19.5 14.5 23 15.5 21.5 19.5 C 21 21.5 19.5 23.5 18 23 Z" fill="#fde047" stroke="#b45309" stroke-width="0.7"/>
  <rect x="9" y="21" width="7" height="3.2" rx="1.4" fill="${c.shadow}" opacity="0.65"/>
  <rect x="25" y="19" width="8" height="3.2" rx="1.4" fill="${c.shadow}" opacity="0.55"/>
  <circle cx="28" cy="12" r="2.4" fill="url(#${p}-hatch)" stroke="${c.shadow}" stroke-width="0.8"/>`;
  } else if (tankId === 'titan') {
    body = `${defs}
  <path d="M 3 24 L 5 10 L 10 5 L 30 5 L 36 12 L 35 25 L 28 30 L 8 29 Z" fill="url(#${p}-tower)"/>
  <path d="M 5 10 L 10 5 L 30 5 L 34 11 L 12 12 Z" fill="${c.light}" opacity="0.45"/>
  <rect x="7" y="16" width="27" height="10" rx="2.4" fill="${c.dark}" opacity="0.72"/>
  <path d="M 12 16 V 26 M 20 16 V 26 M 28 16 V 26" stroke="${c.shadow}" stroke-width="1" opacity="0.55"/>
  <circle cx="16" cy="18.2" r="1" fill="${c.light}" opacity="0.85"/>
  <circle cx="24" cy="18.2" r="1" fill="${c.light}" opacity="0.85"/>
  <circle cx="16" cy="23.8" r="1" fill="${c.light}" opacity="0.85"/>
  <circle cx="24" cy="23.8" r="1" fill="${c.light}" opacity="0.85"/>
  <circle cx="19" cy="11" r="4" fill="url(#${p}-hatch)" stroke="${c.shadow}" stroke-width="1"/>
  <path d="M 15.5 9.2 Q 18 7.4 21 8.2" stroke="#ffffff" stroke-width="1.2" fill="none" opacity="0.8" stroke-linecap="round"/>`;
  } else if (tankId === 'groza') {
    const tubes = [
      [9, 11],
      [19, 11],
      [29, 11],
      [9, 19],
      [19, 19],
      [29, 19],
    ]
      .map(
        ([cx, cy]) =>
          `<circle cx="${cx}" cy="${cy}" r="3.1" fill="#1e1b4b" stroke="${c.light}" stroke-width="0.8"/><circle cx="${cx - 0.8}" cy="${cy - 0.8}" r="1" fill="${c.primary}" opacity="0.85"/>`,
      )
      .join('');
    body = `${defs}
  <rect x="2" y="4" width="34" height="24" rx="4" fill="url(#${p}-tower)" stroke="${c.shadow}" stroke-width="0.9"/>
  <rect x="2" y="21" width="34" height="5.4" rx="2.4" fill="${c.dark}" opacity="0.9"/>
  <rect x="4" y="5.5" width="30" height="3" rx="1.5" fill="${c.light}" opacity="0.7"/>
  ${tubes}
  <rect x="6" y="27.6" width="26" height="2.2" rx="1.1" fill="${c.light}" opacity="0.55"/>`;
  } else {
    const dome =
      'M 2.5 17 C 2.5 8.5 8.5 3.5 19 3.5 C 28.5 3.5 35.5 8 35.5 16.5 C 35.5 23.5 30.5 28.5 22.5 28.5 L 15.5 28.5 C 7.5 28.5 2.5 24 2.5 17 Z';
    body = `${defs}
  <clipPath id="${p}-clip"><path d="${dome}"/></clipPath>
  <rect x="23" y="4.6" width="10" height="2.5" rx="1.2" fill="${c.shadow}"/>
  <path d="M 32 3.8 L 37 3.4" stroke="#e2e8f0" stroke-width="1.7" stroke-linecap="round"/>
  <path d="${dome}" fill="url(#${p}-tower)"/>
  <rect x="0" y="17" width="38" height="14" fill="url(#${p}-tower-shade)" clip-path="url(#${p}-clip)"/>
  <ellipse cx="17" cy="8.4" rx="9.5" ry="2.8" fill="${c.light}" opacity="0.7"/>
  <path d="M 9.5 9.5 C 12 6.5 16 5 20.5 5" stroke="#ffffff" stroke-width="1.6" fill="none" opacity="0.85" stroke-linecap="round"/>
  <circle cx="18" cy="16.5" r="7.4" fill="${c.dark}" opacity="0.7"/>
  <circle cx="18" cy="16.5" r="6.5" fill="url(#${p}-hatch)" stroke="${c.shadow}" stroke-width="1" stroke-opacity="0.6"/>
  <circle cx="18" cy="16.5" r="3.8" fill="none" stroke="${c.shadow}" stroke-width="0.9" opacity="0.5"/>
  <circle cx="18" cy="16.5" r="1.3" fill="${c.shadow}"/>
  <path d="M 13.8 13.4 Q 15.8 11.6 18.6 11.8" stroke="#ffffff" stroke-width="1.3" fill="none" opacity="0.85" stroke-linecap="round"/>
  <rect x="30.5" y="13" width="6" height="5.6" rx="2" fill="${c.shadow}" opacity="0.8"/>
  <rect x="31.2" y="13.6" width="4.6" height="3.4" rx="1.4" fill="${c.light}"/>
  <circle cx="8.6" cy="13.2" r="1.1" fill="${c.shadow}" opacity="0.65"/>
  <circle cx="29" cy="12.4" r="1.1" fill="${c.shadow}" opacity="0.65"/>
  <circle cx="29.8" cy="20.6" r="1.1" fill="${c.shadow}" opacity="0.65"/>
  <circle cx="8.8" cy="20.8" r="1.1" fill="${c.shadow}" opacity="0.65"/>`;
  }
  return svgDoc(SIZE.tankTurret.w, SIZE.tankTurret.h, body);
}

function playerTankBarrelSvg(tankId: PlayerTankVariantId, skin: SkinId): string {
  const c = resolvePlayerTankPalette(tankId, skin);
  const p = `${tankId}-${skin}`;
  let body: string;
  if (tankId === 'cryo') {
    body = `
  <defs>
    <linearGradient id="${p}-tube" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f0f9ff"/>
      <stop offset="0.45" stop-color="${c.primary}"/>
      <stop offset="1" stop-color="${c.dark}"/>
    </linearGradient>
  </defs>
  <rect x="0" y="2.6" width="43" height="4.4" rx="2.2" fill="url(#${p}-tube)"/>
  <rect x="0" y="9" width="43" height="4.4" rx="2.2" fill="url(#${p}-tube)"/>
  <rect x="2" y="3.5" width="35" height="1.2" rx="0.6" fill="#ffffff" opacity="0.75"/>
  <rect x="2" y="9.9" width="35" height="1.2" rx="0.6" fill="#ffffff" opacity="0.75"/>
  <rect x="38" y="1.6" width="13" height="5.2" rx="2" fill="${c.light}" stroke="${c.dark}" stroke-width="0.7"/>
  <rect x="38" y="8.8" width="13" height="5.2" rx="2" fill="${c.light}" stroke="${c.dark}" stroke-width="0.7"/>
  <rect x="41" y="3.2" width="8" height="2.2" rx="1.1" fill="${c.dark}" opacity="0.75"/>
  <rect x="41" y="10.4" width="8" height="2.2" rx="1.1" fill="${c.dark}" opacity="0.75"/>`;
  } else if (tankId === 'inferno') {
    body = `
  <defs>
    <linearGradient id="${p}-tube" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fde68a"/>
      <stop offset="0.4" stop-color="${c.primary}"/>
      <stop offset="1" stop-color="${c.dark}"/>
    </linearGradient>
  </defs>
  <rect x="0" y="2.4" width="42" height="11.2" rx="3" fill="url(#${p}-tube)"/>
  <rect x="2" y="3.2" width="35" height="2" rx="1" fill="#fff7ed" opacity="0.65"/>
  <rect x="4" y="2.4" width="4" height="11.2" rx="1.4" fill="${c.shadow}" opacity="0.8"/>
  <rect x="30" y="2.4" width="4" height="11.2" rx="1.4" fill="${c.shadow}" opacity="0.8"/>
  <path d="M 37 2.4 L 52 0.8 L 52 15.2 L 37 13.6 Z" fill="#b91c1c" stroke="${c.shadow}" stroke-width="0.8"/>
  <path d="M 41 4.4 L 50 3.4 L 50 12.6 L 41 11.6 Z" fill="#7f1d1d" opacity="0.8"/>
  <path d="M 42 7 L 49 6.6 L 49 9.6 L 42 9.2 Z" fill="#fde047" opacity="0.75"/>`;
  } else if (tankId === 'titan') {
    body = `
  <defs>
    <linearGradient id="${p}-tube" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c.light}"/>
      <stop offset="0.4" stop-color="${c.primary}"/>
      <stop offset="1" stop-color="${c.dark}"/>
    </linearGradient>
  </defs>
  <rect x="0" y="1.8" width="40" height="12.4" rx="3" fill="url(#${p}-tube)" stroke="${c.shadow}" stroke-width="0.7"/>
  <rect x="2" y="2.8" width="33" height="2.2" rx="1.1" fill="${c.light}" opacity="0.65"/>
  <rect x="3" y="1.8" width="5" height="12.4" rx="1.6" fill="${c.shadow}" opacity="0.8"/>
  <rect x="28" y="1.8" width="4" height="12.4" rx="1.4" fill="${c.shadow}" opacity="0.8"/>
  <rect x="33" y="0.6" width="19" height="14.8" rx="3.2" fill="${c.dark}" stroke="${c.shadow}" stroke-width="0.8"/>
  <rect x="36" y="2" width="13" height="2.4" rx="1.2" fill="${c.light}" opacity="0.55"/>
  <rect x="42" y="4.4" width="3" height="8.2" rx="1.5" fill="${c.shadow}" opacity="0.85"/>
  <circle cx="38" cy="12" r="1" fill="${c.light}" opacity="0.8"/>
  <circle cx="47" cy="12" r="1" fill="${c.light}" opacity="0.8"/>`;
  } else if (tankId === 'groza') {
    body = `
  <defs>
    <linearGradient id="${p}-tube" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c.light}"/>
      <stop offset="0.45" stop-color="${c.primary}"/>
      <stop offset="1" stop-color="#a16207"/>
    </linearGradient>
  </defs>
  <rect x="0" y="1.4" width="46" height="13.2" rx="2.6" fill="url(#${p}-tube)" stroke="${c.shadow}" stroke-width="0.8"/>
  <rect x="2" y="2.4" width="42" height="2" rx="1" fill="#ffffff" opacity="0.55"/>
  <rect x="4" y="4.6" width="32" height="2.4" rx="1.2" fill="${c.dark}" opacity="0.9"/>
  <rect x="4" y="9" width="32" height="2.4" rx="1.2" fill="${c.dark}" opacity="0.9"/>
  <rect x="37" y="4.6" width="6" height="2.4" rx="1.2" fill="${c.dark}" opacity="0.9"/>
  <rect x="37" y="9" width="6" height="2.4" rx="1.2" fill="${c.dark}" opacity="0.9"/>
  <circle cx="40" cy="5.8" r="1.4" fill="#fca5a5"/>
  <circle cx="40" cy="10.2" r="1.4" fill="#fca5a5"/>
  <circle cx="46" cy="8" r="1.7" fill="#fca5a5" stroke="${c.dark}" stroke-width="0.6"/>
  <circle cx="49.5" cy="8" r="1.7" fill="#fca5a5" stroke="${c.dark}" stroke-width="0.6"/>`;
  } else {
    body = `
  <defs>
    <linearGradient id="${p}-tube" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f8fafc"/>
      <stop offset="0.28" stop-color="#94a3b8"/>
      <stop offset="0.65" stop-color="#475569"/>
      <stop offset="1" stop-color="#334155"/>
    </linearGradient>
    <linearGradient id="${p}-gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c.light}"/>
      <stop offset="0.5" stop-color="${c.primary}"/>
      <stop offset="1" stop-color="${c.dark}"/>
    </linearGradient>
  </defs>
  <rect x="0" y="4" width="41" height="8" rx="2" fill="url(#${p}-tube)"/>
  <rect x="1" y="4.8" width="38" height="2" rx="1" fill="#f8fafc" opacity="0.55"/>
  <rect x="1" y="10.4" width="38" height="1.4" rx="0.7" fill="#334155" opacity="0.5"/>
  <rect x="1.5" y="3.2" width="4.8" height="9.6" rx="1.6" fill="url(#${p}-gold)"/>
  <rect x="2.3" y="4" width="1.4" height="7" rx="0.7" fill="#ffffff" opacity="0.7"/>
  <rect x="30.6" y="3.6" width="4" height="8.8" rx="1.4" fill="url(#${p}-gold)"/>
  <rect x="38" y="2.2" width="12" height="11.6" rx="2.6" fill="#64748b"/>
  <rect x="39.3" y="3" width="9.6" height="1.8" rx="0.9" fill="#f1f5f9" opacity="0.6"/>
  <rect x="40.3" y="5.2" width="2.2" height="5.6" rx="1" fill="#334155" opacity="0.9"/>
  <rect x="45.6" y="5.2" width="2.2" height="5.6" rx="1" fill="#334155" opacity="0.9"/>
  <rect x="39" y="11.4" width="10.4" height="1.4" rx="0.7" fill="#334155" opacity="0.55"/>`;
  }
  return svgDoc(SIZE.tankBarrel.w, SIZE.tankBarrel.h, body);
}

function enemyBodySvg(): string {
  const treads = [8, 16.8, 25.6, 34.4, 43.2, 52, 60.8]
    .map(
      (x) =>
        `<rect x="${x}" y="41" width="5.8" height="2.4" rx="0.7" fill="${E.shadow}" stroke="${E.light}" stroke-width="0.5" stroke-opacity="0.35"/>`,
    )
    .join('');
  const wheels = [15, 30, 45, 60]
    .map(
      (cx) => `
    <circle cx="${cx}" cy="36" r="6.4" fill="#3a1010"/>
    <circle cx="${cx}" cy="36" r="5.4" fill="url(#eb-wheel)"/>
    <circle cx="${cx}" cy="36" r="2.4" fill="${E.shadow}"/>
    <circle cx="${cx}" cy="36" r="1" fill="#ffd0d0"/>`,
    )
    .join('');

  const body = `
  <defs>
    <linearGradient id="eb-hull" x1="0.1" y1="0" x2="0.6" y2="1">
      <stop offset="0" stop-color="${E.light}"/>
      <stop offset="0.4" stop-color="${E.main}"/>
      <stop offset="1" stop-color="${E.dark}"/>
    </linearGradient>
    <linearGradient id="eb-front" x1="0" y1="0" x2="0.6" y2="1">
      <stop offset="0" stop-color="#ffd0d0"/>
      <stop offset="0.55" stop-color="${E.main}"/>
      <stop offset="1" stop-color="${E.dark}"/>
    </linearGradient>
    <linearGradient id="eb-track" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5c1a1a"/>
      <stop offset="0.5" stop-color="#3a1010"/>
      <stop offset="1" stop-color="#220909"/>
    </linearGradient>
    <radialGradient id="eb-wheel" cx="0.35" cy="0.3" r="0.75">
      <stop offset="0" stop-color="#ffb3b3"/>
      <stop offset="0.5" stop-color="${E.main}"/>
      <stop offset="1" stop-color="${E.shadow}"/>
    </radialGradient>
    <linearGradient id="eb-fin" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#ffe1e1"/>
      <stop offset="1" stop-color="${E.light}"/>
    </linearGradient>
  </defs>
  <path d="M 5 44 L 3 35 L 9 29 L 67 29 L 73 34 L 71 44 Z" fill="url(#eb-track)"/>
  <path d="M 6.5 33.4 L 10 30.4 M 66.5 30.4 L 70.2 33.4" stroke="#a33a3a" stroke-width="1" opacity="0.6" stroke-linecap="round"/>
  ${wheels}
  ${treads}
  <path d="M 15 15 L 5 13.5 L 11 19 Z" fill="url(#eb-fin)"/>
  <path d="M 9 33 L 5 25 L 15 15 L 43 10 L 67 17 L 74 25 L 69 33 Z" fill="url(#eb-hull)"/>
  <path d="M 15 15 L 43 10 L 67 17 L 39 20 L 18 19 Z" fill="${E.light}" opacity="0.55"/>
  <path d="M 10 30.6 L 66 30.6 L 68.6 32.9 L 9.4 32.9 Z" fill="${E.shadow}" opacity="0.88"/>
  <path d="M 67 17 L 74 25 L 69 33 L 63.5 33 L 65.5 25 L 61 19.5 Z" fill="url(#eb-front)"/>
  <path d="M 62 19.4 L 64.9 25 L 63.3 33" stroke="${E.shadow}" stroke-width="1.1" fill="none" opacity="0.6"/>
  <path d="M 67.6 18 L 73 24.8" stroke="#ffe1e1" stroke-width="1.5" fill="none" opacity="0.85" stroke-linecap="round"/>
  <path d="M 15 14.8 L 43 9.8 L 67 16.8" stroke="#ffd0d0" stroke-width="1.8" fill="none" opacity="0.85" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M 7 27.4 L 16.4 25.8 L 17.4 29.4 L 8.6 31 Z" fill="${TERRAIN.rockDark}"/>
  <path d="M 8.2 28 L 16.2 26.6" stroke="${TERRAIN.rockLight}" stroke-width="1" opacity="0.8" stroke-linecap="round"/>
  <path d="M 14 26.4 L 19 20.4 L 21.4 20.1 L 16.4 26.1 Z" fill="${E.shadow}" opacity="0.55"/>
  <path d="M 19 25.8 L 24 19.8 L 26.4 19.5 L 21.4 25.5 Z" fill="${E.shadow}" opacity="0.55"/>
  <path d="M 67.2 21.6 L 71.4 26.2 M 65.4 25.4 L 68.8 29" stroke="#ffe1e1" stroke-width="1.5" fill="none" opacity="0.75" stroke-linecap="round"/>
  <circle cx="24" cy="15.4" r="0.9" fill="${E.shadow}" opacity="0.65"/>
  <circle cx="46" cy="12.8" r="0.9" fill="${E.shadow}" opacity="0.65"/>
  <ellipse cx="38" cy="15.4" rx="17" ry="5.2" fill="${E.shadow}" opacity="0.6"/>
  <ellipse cx="38" cy="14" rx="15.5" ry="4.2" fill="${E.dark}"/>
  <path d="M 25 13.2 Q 38 10 51 13.2" stroke="${E.light}" stroke-width="1.3" fill="none" opacity="0.85" stroke-linecap="round"/>`;
  return svgDoc(SIZE.tankBody.w, SIZE.tankBody.h, body);
}

function enemyTurretSvg(): string {
  const shell = 'M 19 2.5 L 28.5 5.5 L 35.5 13 L 35.5 19 L 28.5 26.5 L 19 29.5 L 9.5 26.5 L 2.5 19 L 2.5 13 L 9.5 5.5 Z';
  const body = `
  <defs>
    <linearGradient id="et-shell" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="${E.light}"/>
      <stop offset="0.45" stop-color="${E.main}"/>
      <stop offset="1" stop-color="${E.dark}"/>
    </linearGradient>
    <radialGradient id="et-core" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#ffd0d0"/>
      <stop offset="0.5" stop-color="${E.main}"/>
      <stop offset="1" stop-color="${E.shadow}"/>
    </radialGradient>
  </defs>
  <path d="M 3 12.5 L 0.8 16 L 3 19.5 Z" fill="${E.light}"/>
  <path d="M 35 12.5 L 37.2 16 L 35 19.5 Z" fill="${E.light}"/>
  <path d="${shell}" fill="url(#et-shell)"/>
  <path d="M 9.5 5.5 L 19 2.5 L 28.5 5.5 L 21 9 L 17 9 Z" fill="#ffb3b3" opacity="0.55"/>
  <path d="M 9.5 26.5 L 19 29.5 L 28.5 26.5 L 21 23 L 17 23 Z" fill="${E.shadow}" opacity="0.45"/>
  <path d="M 9.5 5.5 L 19 2.5 L 28.5 5.5" stroke="#ffd0d0" stroke-width="1.5" fill="none" opacity="0.85" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M 9.5 26.5 L 19 29.5 L 28.5 26.5" stroke="${E.shadow}" stroke-width="1.4" fill="none" opacity="0.7" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="19" cy="16" r="7.8" fill="${E.shadow}" opacity="0.55"/>
  <circle cx="19" cy="16" r="7" fill="url(#et-core)" stroke="${E.shadow}" stroke-width="1.1" stroke-opacity="0.6"/>
  <circle cx="19" cy="16" r="4.3" fill="#ffb3b3" opacity="0.5"/>
  <circle cx="19" cy="16" r="1.5" fill="${E.shadow}"/>
  <path d="M 14.6 12.6 Q 16.8 10.8 19.6 11" stroke="#fff0f0" stroke-width="1.4" fill="none" opacity="0.85" stroke-linecap="round"/>
  <circle cx="10.5" cy="10.5" r="1" fill="${E.shadow}" opacity="0.6"/>
  <circle cx="27.5" cy="10.5" r="1" fill="${E.shadow}" opacity="0.6"/>
  <circle cx="27.5" cy="21.5" r="1" fill="${E.shadow}" opacity="0.6"/>
  <circle cx="10.5" cy="21.5" r="1" fill="${E.shadow}" opacity="0.6"/>`;
  return svgDoc(SIZE.tankTurret.w, SIZE.tankTurret.h, body);
}

// --- Общий ствол (сталь + золотые акценты), дульный срез на x=50 ---

function tankBarrelSvg(): string {
  const body = `
  <defs>
    <linearGradient id="gb-tube" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e2e8f0"/>
      <stop offset="0.28" stop-color="${TERRAIN.rockLight}"/>
      <stop offset="0.65" stop-color="${TERRAIN.rockDark}"/>
      <stop offset="1" stop-color="${TERRAIN.rockDark}"/>
    </linearGradient>
    <linearGradient id="gb-muzzle" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#cbd5e1"/>
      <stop offset="0.35" stop-color="${TERRAIN.rock}"/>
      <stop offset="1" stop-color="${TERRAIN.rockDark}"/>
    </linearGradient>
    <linearGradient id="gb-gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${P.light}"/>
      <stop offset="0.5" stop-color="${P.main}"/>
      <stop offset="1" stop-color="${P.dark}"/>
    </linearGradient>
  </defs>
  <rect x="0" y="4" width="41" height="8" rx="2" fill="url(#gb-tube)"/>
  <rect x="1" y="4.8" width="38" height="2" rx="1" fill="#f8fafc" opacity="0.55"/>
  <rect x="1" y="10.4" width="38" height="1.4" rx="0.7" fill="${TERRAIN.rockDark}" opacity="0.5"/>
  <rect x="1.5" y="3.2" width="4.8" height="9.6" rx="1.6" fill="url(#gb-gold)"/>
  <rect x="2.3" y="4" width="1.4" height="7" rx="0.7" fill="#fff6c9" opacity="0.75"/>
  <rect x="30.6" y="3.6" width="4" height="8.8" rx="1.4" fill="url(#gb-gold)"/>
  <rect x="31.5" y="4.4" width="1.2" height="6.4" rx="0.6" fill="#fff6c9" opacity="0.65"/>
  <rect x="38" y="2.2" width="12" height="11.6" rx="2.6" fill="url(#gb-muzzle)"/>
  <rect x="39.3" y="3" width="9.6" height="1.8" rx="0.9" fill="#f1f5f9" opacity="0.6"/>
  <rect x="40.3" y="5.2" width="2.2" height="5.6" rx="1" fill="${TERRAIN.rockDark}" opacity="0.9"/>
  <rect x="45.6" y="5.2" width="2.2" height="5.6" rx="1" fill="${TERRAIN.rockDark}" opacity="0.9"/>
  <rect x="39" y="11.4" width="10.4" height="1.4" rx="0.7" fill="${TERRAIN.rockDark}" opacity="0.55"/>
  <rect x="49.1" y="3.4" width="0.9" height="9.2" rx="0.45" fill="#cbd5e1" opacity="0.65"/>`;
  return svgDoc(SIZE.tankBarrel.w, SIZE.tankBarrel.h, body);
}

// --- Взрывная бочка (объёмный красный цилиндр с обручами и знаком огня) ---

function barrelSvg(): string {
  const b = BARREL_C;
  const body = `
  <defs>
    <linearGradient id="br-body" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#b23a26"/>
      <stop offset="0.18" stop-color="${b.light}"/>
      <stop offset="0.42" stop-color="${b.main}"/>
      <stop offset="0.78" stop-color="${b.dark}"/>
      <stop offset="1" stop-color="#6e1a11"/>
    </linearGradient>
    <linearGradient id="br-rim" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${b.light}"/>
      <stop offset="0.5" stop-color="${b.main}"/>
      <stop offset="1" stop-color="${b.dark}"/>
    </linearGradient>
    <linearGradient id="br-band" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff3c4"/>
      <stop offset="0.45" stop-color="${b.band}"/>
      <stop offset="1" stop-color="#b8862e"/>
    </linearGradient>
    <linearGradient id="br-flame" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff7e6"/>
      <stop offset="0.5" stop-color="${P.light}"/>
      <stop offset="1" stop-color="${UI.gold}"/>
    </linearGradient>
    <linearGradient id="br-shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#4a0f0a" stop-opacity="0"/>
      <stop offset="1" stop-color="#4a0f0a" stop-opacity="0.5"/>
    </linearGradient>
    <clipPath id="br-clip"><rect x="4" y="5" width="22" height="29" rx="4.5"/></clipPath>
  </defs>
  <ellipse cx="15" cy="35.2" rx="11.5" ry="2.2" fill="#3a0d09" opacity="0.35"/>
  <rect x="4" y="5" width="22" height="29" rx="4.5" fill="url(#br-body)"/>
  <g clip-path="url(#br-clip)">
    <rect x="4" y="24" width="22" height="11" fill="url(#br-shade)"/>
    <rect x="7.6" y="8" width="2.6" height="22" rx="1.3" fill="#ffd9c9" opacity="0.6"/>
    <rect x="11.2" y="9" width="1" height="18" rx="0.5" fill="#ffb199" opacity="0.35"/>
  </g>
  <ellipse cx="15" cy="6.6" rx="11" ry="4.3" fill="url(#br-rim)"/>
  <ellipse cx="15" cy="6.9" rx="8.2" ry="2.7" fill="#5e150e"/>
  <path d="M 8.4 6.2 Q 15 3.8 21.6 6.2" stroke="#ffd0bd" stroke-width="1" fill="none" opacity="0.75" stroke-linecap="round"/>
  <rect x="2.6" y="11.2" width="24.8" height="4" rx="2" fill="url(#br-band)"/>
  <rect x="4" y="11.8" width="22" height="1.1" rx="0.55" fill="#fff7d6" opacity="0.65"/>
  <rect x="2.6" y="13.4" width="24.8" height="1.5" rx="0.75" fill="#8a5a1a" opacity="0.35"/>
  <rect x="2.6" y="25.6" width="24.8" height="4" rx="2" fill="url(#br-band)"/>
  <rect x="4" y="26.2" width="22" height="1.1" rx="0.55" fill="#fff7d6" opacity="0.65"/>
  <rect x="2.6" y="27.8" width="24.8" height="1.5" rx="0.75" fill="#8a5a1a" opacity="0.35"/>
  <circle cx="4.8" cy="13.2" r="0.9" fill="#8a5a1a" opacity="0.65"/>
  <circle cx="4.8" cy="27.6" r="0.9" fill="#8a5a1a" opacity="0.65"/>
  <path d="M 15.2 15.2 C 16.6 17.4 18.8 18.6 18.8 21 C 18.8 23.2 17.2 24.8 15 24.8 C 12.8 24.8 11.2 23.2 11.2 21 C 11.2 19.3 12.2 18 13 16.6 C 13.6 17.6 14.2 18.2 14.8 18.8 C 14.9 17.5 14.8 16.3 15.2 15.2 Z" fill="url(#br-flame)"/>
  <path d="M 15.3 19 C 16.2 20.3 16.9 21 16.9 22.2 C 16.9 23.3 16 24.2 15 24.2 C 14 24.2 13.1 23.3 13.1 22.2 C 13.1 21.1 14.3 20.4 15.3 19 Z" fill="#fff7e6" opacity="0.9"/>`;
  return svgDoc(SIZE.barrel.w, SIZE.barrel.h, body);
}

// --- Ящики (деревянный кейс с металлическими уголками и яркой эмблемой типа) ---

function crateSymbolSvg(kind: CrateKind): string {
  if (kind === 'medkit') {
    return `
  <rect x="15.2" y="12.4" width="3.6" height="11.6" rx="1.5" fill="${CRATE_C.symbol}"/>
  <rect x="11.2" y="16.4" width="11.6" height="3.6" rx="1.5" fill="${CRATE_C.symbol}"/>`;
  }
  if (kind === 'weapon') {
    return `
  <path d="M 15.2 15.4 Q 17 10.8 18.8 15.4 L 18.8 21.8 Q 18.8 22.6 18 22.6 L 16 22.6 Q 15.2 22.6 15.2 21.8 Z" fill="${CRATE_C.symbol}"/>
  <rect x="14" y="22.6" width="6" height="2" rx="0.9" fill="${CRATE_C.symbol}"/>`;
  }
  return `
  <path d="M 18.6 11.8 L 12.6 19.2 L 16.4 19.2 L 15 24.8 L 21.4 17.2 L 17.6 17.2 Z" fill="${CRATE_C.symbol}"/>`;
}

function crateSvg(kind: CrateKind): string {
  const accent = CRATE_ACCENTS[kind];
  const corners = [
    [2.5, 5.5],
    [25.5, 5.5],
    [2.5, 26],
    [25.5, 26],
  ]
    .map(
      ([x, y]) => `
    <rect x="${x}" y="${y}" width="6" height="6" rx="2.2" fill="url(#cr-metal)"/>
    <circle cx="${(x + 3).toFixed(1)}" cy="${(y + 3).toFixed(1)}" r="0.9" fill="${TERRAIN.rockDark}" opacity="0.7"/>`,
    )
    .join('');

  const body = `
  <defs>
    <linearGradient id="cr-wood" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="${CRATE_C.woodLight}"/>
      <stop offset="0.45" stop-color="${CRATE_C.wood}"/>
      <stop offset="1" stop-color="${CRATE_C.woodDark}"/>
    </linearGradient>
    <linearGradient id="cr-lid" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e0b25e"/>
      <stop offset="1" stop-color="${CRATE_C.wood}"/>
    </linearGradient>
    <linearGradient id="cr-metal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#e2e8f0"/>
      <stop offset="0.45" stop-color="${CRATE_C.metal}"/>
      <stop offset="1" stop-color="${CRATE_C.metalDark}"/>
    </linearGradient>
    <radialGradient id="cr-badge" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stop-color="${accent.light}"/>
      <stop offset="0.5" stop-color="${accent.main}"/>
      <stop offset="1" stop-color="${accent.dark}"/>
    </radialGradient>
  </defs>
  <rect x="2.5" y="5.5" width="29" height="26.5" rx="4.5" fill="url(#cr-wood)"/>
  <path d="M 7 5.5 L 27 5.5 Q 31.5 5.5 31.5 10 L 31.5 13.5 L 2.5 13.5 L 2.5 10 Q 2.5 5.5 7 5.5 Z" fill="url(#cr-lid)"/>
  <path d="M 8 7.8 L 26 7.8" stroke="#ffe2a8" stroke-width="1.4" stroke-linecap="round" opacity="0.6"/>
  <rect x="2.5" y="13" width="29" height="1.6" fill="${CRATE_C.woodDark}" opacity="0.7"/>
  <rect x="2.5" y="14.6" width="29" height="1" fill="#e6b865" opacity="0.35"/>
  <path d="M 11.5 15.5 L 11.5 31 M 22.5 15.5 L 22.5 31" stroke="${CRATE_C.woodDark}" stroke-width="0.9" opacity="0.35"/>
  <rect x="2.5" y="23.2" width="29" height="2.4" fill="${CRATE_C.metalDark}" opacity="0.8"/>
  <rect x="2.5" y="23.2" width="29" height="0.8" fill="#cbd5e1" opacity="0.6"/>
  ${corners}
  <circle cx="17" cy="18.8" r="9.6" fill="${CRATE_C.woodDark}" opacity="0.45"/>
  <circle cx="17" cy="18.2" r="9" fill="url(#cr-badge)"/>
  <circle cx="17" cy="18.2" r="9" fill="none" stroke="${accent.dark}" stroke-width="1.2" opacity="0.75"/>
  <path d="M 10.6 15.2 Q 13 11.6 17.4 10.9" stroke="#ffffff" stroke-width="1.6" fill="none" opacity="0.5" stroke-linecap="round"/>
  ${crateSymbolSvg(kind)}`;
  return svgDoc(SIZE.crate.w, SIZE.crate.h, body);
}

// --- Купол парашюта со стропами (низ строп на SVG y=51 совпадает с верхом ящика) ---

function canopySvg(): string {
  const dome = 'M 3 28 C 3 12 12 3 30 3 C 48 3 57 12 57 28 Q 52.5 23.5 48 28 Q 43.5 23.5 39 28 Q 34.5 23.5 30 28 Q 25.5 23.5 21 28 Q 16.5 23.5 12 28 Q 7.5 23.5 3 28 Z';
  const body = `
  <defs>
    <linearGradient id="cp-dome" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="${P.light}"/>
      <stop offset="0.4" stop-color="${P.main}"/>
      <stop offset="0.85" stop-color="${P.dark}"/>
      <stop offset="1" stop-color="${P.shadow}"/>
    </linearGradient>
    <clipPath id="cp-clip"><path d="${dome}"/></clipPath>
  </defs>
  <path d="M 10.5 26.5 L 20.5 51" stroke="${UI.textLight}" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/>
  <path d="M 49.5 26.5 L 39.5 51" stroke="${UI.textLight}" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/>
  <path d="M 21 29 L 25.5 51 M 39 29 L 34.5 51" stroke="${UI.textLight}" stroke-width="1.2" stroke-linecap="round" opacity="0.6"/>
  <circle cx="20.5" cy="50.6" r="1.8" fill="${BARREL_C.band}"/>
  <circle cx="39.5" cy="50.6" r="1.8" fill="${BARREL_C.band}"/>
  <circle cx="25.5" cy="50.6" r="1.3" fill="${BARREL_C.band}" opacity="0.8"/>
  <circle cx="34.5" cy="50.6" r="1.3" fill="${BARREL_C.band}" opacity="0.8"/>
  <path d="${dome}" fill="url(#cp-dome)"/>
  <g clip-path="url(#cp-clip)">
    <path d="M 30 3 C 12 3 3 12 3 28 Q 7.5 23.5 12 28 C 12.5 18 18 9.5 30 3 Z" fill="${P.shadow}" opacity="0.22"/>
    <path d="M 30 3 C 48 3 57 12 57 28 Q 52.5 23.5 48 28 C 47.5 18 42 9.5 30 3 Z" fill="${P.shadow}" opacity="0.22"/>
    <path d="M 30 3 C 25 12 22 20 21 28 Q 25.5 23.5 30 28 Q 34.5 23.5 39 28 C 38 20 35 12 30 3 Z" fill="#fff3b0" opacity="0.35"/>
  </g>
  <path d="M 30 3 C 20 10 14 18 12 28 M 30 3 C 25 12 22 20 21 28 M 30 3 C 40 10 46 18 48 28 M 30 3 C 35 12 38 20 39 28" stroke="${P.shadow}" stroke-width="1.2" fill="none" opacity="0.45" stroke-linecap="round"/>
  <path d="M 3 28 Q 7.5 23.5 12 28 Q 16.5 23.5 21 28 Q 25.5 23.5 30 28 Q 34.5 23.5 39 28 Q 43.5 23.5 48 28 Q 52.5 23.5 57 28" stroke="${P.shadow}" stroke-width="1.4" fill="none" opacity="0.55" stroke-linecap="round"/>
  <ellipse cx="24" cy="10" rx="10" ry="3.4" fill="#fff6c9" opacity="0.55" transform="rotate(-14 24 10)"/>
  <path d="M 15 15 C 19 7.5 27 4.8 35 5.5" stroke="#fffbe0" stroke-width="1.8" fill="none" opacity="0.75" stroke-linecap="round"/>
  <rect x="26.5" y="1" width="7" height="4.2" rx="2" fill="${P.dark}"/>
  <rect x="27.6" y="1.6" width="4.6" height="1.4" rx="0.7" fill="${P.light}" opacity="0.85"/>`;
  return svgDoc(SIZE.canopy.w, SIZE.canopy.h, body);
}

// --- Снаряды ---

function rocketSvg(): string {
  const body = `
  <defs>
    <linearGradient id="rk-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff6c9"/>
      <stop offset="0.32" stop-color="${P.light}"/>
      <stop offset="0.62" stop-color="${PROJ_C.bazooka}"/>
      <stop offset="1" stop-color="${P.dark}"/>
    </linearGradient>
    <linearGradient id="rk-nose" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fffbe0"/>
      <stop offset="0.5" stop-color="${P.light}"/>
      <stop offset="1" stop-color="${P.dark}"/>
    </linearGradient>
    <linearGradient id="rk-fin" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${CRATE_C.metal}"/>
      <stop offset="1" stop-color="${TERRAIN.rockDark}"/>
    </linearGradient>
  </defs>
  <path d="M 1.4 6 L 5 3.8 L 5 8.2 Z" fill="${PROJ_C.bazooka}" opacity="0.85"/>
  <path d="M 5.2 3.2 L 5.2 1.4 L 10.2 3.2 Z" fill="url(#rk-fin)"/>
  <path d="M 5.2 8.8 L 5.2 10.6 L 10.2 8.8 Z" fill="url(#rk-fin)"/>
  <rect x="3.6" y="4.4" width="2.8" height="3.2" rx="1" fill="${TERRAIN.rockDark}"/>
  <rect x="5.5" y="3" width="16" height="6" rx="1.8" fill="url(#rk-body)"/>
  <path d="M 21 3 C 24 3 26.6 4.3 28.4 6 C 26.6 7.7 24 9 21 9 Z" fill="url(#rk-nose)"/>
  <rect x="16.8" y="3" width="1.8" height="6" fill="${P.shadow}" opacity="0.85"/>
  <rect x="6.8" y="3.9" width="13.5" height="1.4" rx="0.7" fill="#fffbe0" opacity="0.8"/>
  <path d="M 21.8 4.2 C 23.8 4.4 25.4 5.1 26.6 6" stroke="#fffbe0" stroke-width="1.1" fill="none" opacity="0.8" stroke-linecap="round"/>
  <rect x="6.5" y="7.7" width="14.2" height="1.1" rx="0.55" fill="${P.shadow}" opacity="0.5"/>`;
  return svgDoc(SIZE.rocket.w, SIZE.rocket.h, body);
}

function grenadeSvg(): string {
  const body = `
  <defs>
    <radialGradient id="gr-ball" cx="0.35" cy="0.3" r="0.78">
      <stop offset="0" stop-color="#e2e8f0"/>
      <stop offset="0.35" stop-color="${CRATE_C.metal}"/>
      <stop offset="0.72" stop-color="${PROJ_C.grenade}"/>
      <stop offset="1" stop-color="${TERRAIN.rockDark}"/>
    </radialGradient>
    <linearGradient id="gr-cap" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${P.light}"/>
      <stop offset="0.5" stop-color="${P.dark}"/>
      <stop offset="1" stop-color="${P.shadow}"/>
    </linearGradient>
  </defs>
  <circle cx="4.6" cy="2.8" r="1.8" fill="none" stroke="${BARREL_C.band}" stroke-width="1.1"/>
  <path d="M 10.4 2.8 Q 13.4 3.2 14.6 5.6" stroke="${P.dark}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  <circle cx="9" cy="10.2" r="6.5" fill="url(#gr-ball)"/>
  <path d="M 2.6 10 Q 9 12.6 15.4 10" stroke="${TERRAIN.rockDark}" stroke-width="0.9" fill="none" opacity="0.55"/>
  <path d="M 9 3.8 Q 5.8 10 9 16.6 M 9 3.8 Q 12.2 10 9 16.6" stroke="${TERRAIN.rockDark}" stroke-width="0.8" fill="none" opacity="0.35"/>
  <rect x="6.1" y="1.9" width="5.8" height="3.2" rx="1.3" fill="url(#gr-cap)"/>
  <rect x="7" y="2.4" width="2.6" height="1" rx="0.5" fill="#fffbe0" opacity="0.8"/>
  <ellipse cx="6.4" cy="7.6" rx="2.1" ry="1.3" fill="#f8fafc" opacity="0.65" transform="rotate(-28 6.4 7.6)"/>`;
  return svgDoc(SIZE.grenade.w, SIZE.grenade.h, body);
}

// --- Иконки оружия 40x40 ---

function bazookaIconSvg(): string {
  const body = `
  <defs>
    <linearGradient id="ib-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f1f5f9"/>
      <stop offset="0.3" stop-color="${CRATE_C.metal}"/>
      <stop offset="0.7" stop-color="${PROJ_C.grenade}"/>
      <stop offset="1" stop-color="${TERRAIN.rockDark}"/>
    </linearGradient>
    <linearGradient id="ib-nose" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fffbe0"/>
      <stop offset="0.45" stop-color="${P.light}"/>
      <stop offset="0.8" stop-color="${PROJ_C.bazooka}"/>
      <stop offset="1" stop-color="${P.dark}"/>
    </linearGradient>
    <linearGradient id="ib-fin" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${CRATE_C.metal}"/>
      <stop offset="1" stop-color="${TERRAIN.rockDark}"/>
    </linearGradient>
  </defs>
  <g transform="rotate(-45 20 20)">
    <path d="M 5.5 15.5 L 5.5 11.5 L 10.5 15.5 Z" fill="url(#ib-fin)"/>
    <path d="M 5.5 24.5 L 5.5 28.5 L 10.5 24.5 Z" fill="url(#ib-fin)"/>
    <rect x="3.5" y="17.5" width="4" height="5" rx="1.2" fill="${TERRAIN.rockDark}"/>
    <rect x="7" y="15" width="17" height="10" rx="2.5" fill="url(#ib-body)"/>
    <rect x="15" y="15" width="2.6" height="10" fill="${P.dark}"/>
    <path d="M 23 15 C 27.5 15 31 17 34.5 20 C 31 23 27.5 25 23 25 Z" fill="url(#ib-nose)"/>
    <rect x="8.5" y="16.6" width="13.5" height="2.2" rx="1.1" fill="#fffbe0" opacity="0.8"/>
    <path d="M 23.8 16.8 C 26.8 17 29.4 18.4 31.4 20" stroke="#fffbe0" stroke-width="1.4" fill="none" opacity="0.8" stroke-linecap="round"/>
  </g>`;
  return svgDoc(SIZE.weaponIcon.w, SIZE.weaponIcon.h, body);
}

function grenadeIconSvg(): string {
  const body = `
  <defs>
    <radialGradient id="ig-ball" cx="0.35" cy="0.3" r="0.78">
      <stop offset="0" stop-color="#e2e8f0"/>
      <stop offset="0.35" stop-color="${CRATE_C.metal}"/>
      <stop offset="0.72" stop-color="${PROJ_C.grenade}"/>
      <stop offset="1" stop-color="${TERRAIN.rockDark}"/>
    </radialGradient>
    <linearGradient id="ig-cap" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${P.light}"/>
      <stop offset="0.5" stop-color="${P.dark}"/>
      <stop offset="1" stop-color="${P.shadow}"/>
    </linearGradient>
  </defs>
  <circle cx="11.5" cy="7.2" r="3.4" fill="none" stroke="${BARREL_C.band}" stroke-width="2"/>
  <path d="M 25.5 6.5 Q 31.5 8 33.5 15" stroke="${P.dark}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <circle cx="20" cy="22.5" r="11.5" fill="url(#ig-ball)"/>
  <path d="M 8.8 21 Q 20 25.5 31.2 21" stroke="${TERRAIN.rockDark}" stroke-width="1.6" fill="none" opacity="0.55"/>
  <path d="M 20 11 Q 13.5 22.5 20 34 M 20 11 Q 26.5 22.5 20 34" stroke="${TERRAIN.rockDark}" stroke-width="1.4" fill="none" opacity="0.35"/>
  <rect x="14.2" y="5" width="11.6" height="5.8" rx="2.4" fill="url(#ig-cap)"/>
  <rect x="16" y="6.1" width="5.4" height="1.8" rx="0.9" fill="#fffbe0" opacity="0.8"/>
  <ellipse cx="13.8" cy="15.6" rx="4.2" ry="2.5" fill="#f8fafc" opacity="0.65" transform="rotate(-28 13.8 15.6)"/>`;
  return svgDoc(SIZE.weaponIcon.w, SIZE.weaponIcon.h, body);
}

function shotgunIconSvg(): string {
  const body = `
  <defs>
    <linearGradient id="is-hull" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#b91c1c"/>
      <stop offset="0.22" stop-color="${E.light}"/>
      <stop offset="0.45" stop-color="${UI.red}"/>
      <stop offset="0.8" stop-color="#b91c1c"/>
      <stop offset="1" stop-color="${E.shadow}"/>
    </linearGradient>
    <linearGradient id="is-brass" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#b8862e"/>
      <stop offset="0.25" stop-color="#fff3c4"/>
      <stop offset="0.5" stop-color="${BARREL_C.band}"/>
      <stop offset="0.85" stop-color="#b8862e"/>
      <stop offset="1" stop-color="#8a5a1a"/>
    </linearGradient>
  </defs>
  <path d="M 12 30 L 12 10 Q 12 6 16 6 L 24 6 Q 28 6 28 10 L 28 30 Z" fill="url(#is-hull)"/>
  <path d="M 14.5 6.6 Q 20 9.4 25.5 6.6" stroke="#ffd0d0" stroke-width="1.2" fill="none" opacity="0.8" stroke-linecap="round"/>
  <rect x="15.2" y="9.5" width="2.6" height="17" rx="1.3" fill="#ffd0d0" opacity="0.6"/>
  <rect x="11" y="29.5" width="18" height="8.5" rx="2" fill="url(#is-brass)"/>
  <rect x="12.5" y="30.4" width="15" height="1.4" rx="0.7" fill="#fffbe0" opacity="0.75"/>
  <path d="M 11.5 33.4 L 28.5 33.4" stroke="#8a5a1a" stroke-width="1.1" opacity="0.55"/>
  <path d="M 32 7.5 L 33 10 L 35.5 11 L 33 12 L 32 14.5 L 31 12 L 28.5 11 L 31 10 Z" fill="${P.light}"/>`;
  return svgDoc(SIZE.weaponIcon.w, SIZE.weaponIcon.h, body);
}

function fallbackIconSvg(): string {
  const body = `
  <defs>
    <linearGradient id="if-body" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${TERRAIN.rockDark}"/>
      <stop offset="0.25" stop-color="#e2e8f0"/>
      <stop offset="0.5" stop-color="${CRATE_C.metal}"/>
      <stop offset="0.85" stop-color="${TERRAIN.rockDark}"/>
      <stop offset="1" stop-color="#1e293b"/>
    </linearGradient>
    <linearGradient id="if-band" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${P.shadow}"/>
      <stop offset="0.3" stop-color="${P.light}"/>
      <stop offset="0.6" stop-color="${P.main}"/>
      <stop offset="1" stop-color="${P.dark}"/>
    </linearGradient>
  </defs>
  <path d="M 14 31 L 14 16 Q 14 7 20 5 Q 26 7 26 16 L 26 31 Z" fill="url(#if-body)"/>
  <rect x="14" y="21" width="12" height="4" fill="url(#if-band)"/>
  <rect x="16.6" y="11.5" width="2.2" height="8" rx="1.1" fill="#f8fafc" opacity="0.6"/>
  <rect x="12.5" y="30" width="15" height="5.5" rx="2" fill="${TERRAIN.rockDark}"/>
  <rect x="14" y="31" width="12" height="1.2" rx="0.6" fill="${CRATE_C.metal}" opacity="0.55"/>`;
  return svgDoc(SIZE.weaponIcon.w, SIZE.weaponIcon.h, body);
}

// --- Иконки подбора 32x32 (круглый бейдж в цвете типа ящика) ---

function pickupSymbolSvg(kind: CrateKind): string {
  if (kind === 'medkit') {
    return `
  <rect x="14.2" y="8.5" width="3.6" height="15" rx="1.6" fill="${CRATE_C.symbol}"/>
  <rect x="8.5" y="14.2" width="15" height="3.6" rx="1.6" fill="${CRATE_C.symbol}"/>`;
  }
  if (kind === 'weapon') {
    return `
  <path d="M 13.6 13 Q 16 7.2 18.4 13 L 18.4 20.4 Q 18.4 21.4 17.4 21.4 L 14.6 21.4 Q 13.6 21.4 13.6 20.4 Z" fill="${CRATE_C.symbol}"/>
  <rect x="12.2" y="21.4" width="7.6" height="2.6" rx="1.1" fill="${CRATE_C.symbol}"/>`;
  }
  return `
  <path d="M 17.8 7.8 L 10.2 17.4 L 15.2 17.4 L 13.6 24.4 L 21.8 14.6 L 16.8 14.6 Z" fill="${CRATE_C.symbol}"/>`;
}

function pickupIconSvg(kind: CrateKind): string {
  const accent = CRATE_ACCENTS[kind];
  const body = `
  <defs>
    <radialGradient id="pk-badge" cx="0.35" cy="0.3" r="0.82">
      <stop offset="0" stop-color="${accent.light}"/>
      <stop offset="0.5" stop-color="${accent.main}"/>
      <stop offset="1" stop-color="${accent.dark}"/>
    </radialGradient>
  </defs>
  <circle cx="16" cy="16" r="13.5" fill="url(#pk-badge)"/>
  <circle cx="16" cy="16" r="13.5" fill="none" stroke="${accent.dark}" stroke-width="1.4" opacity="0.75"/>
  <path d="M 6.8 11.8 Q 10 5.6 17 4.8" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.5" stroke-linecap="round"/>
  ${pickupSymbolSvg(kind)}`;
  return svgDoc(SIZE.pickupIcon.w, SIZE.pickupIcon.h, body);
}

// --- Контактная тень (мягкий чёрный эллипс, прозрачность задаётся при создании) ---

function shadowSvg(): string {
  const body = `
  <defs>
    <radialGradient id="sh-grad" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#000000" stop-opacity="1"/>
      <stop offset="0.55" stop-color="#000000" stop-opacity="0.72"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="43" cy="9" rx="43" ry="9" fill="url(#sh-grad)"/>`;
  return svgDoc(SIZE.shadow.w, SIZE.shadow.h, body);
}

// Белая SVG-иконка смены оружия: две стрелки по кругу (viewBox 24×24, без заливки фона).
function weaponSwitchIconSvg(): string {
  const body = `
  <path d="M 6.0 9.2 A 6.6 6.6 0 0 1 18.0 9.2" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>
  <polygon points="15.7 9.8 19.4 12.1 19.9 7.8" fill="#ffffff"/>
  <path d="M 18.0 14.8 A 6.6 6.6 0 0 1 6.0 14.8" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>
  <polygon points="8.3 14.3 4.6 11.9 4.1 16.2" fill="#ffffff"/>`;
  return svgDoc(SIZE.weaponSwitchIcon.w, SIZE.weaponSwitchIcon.h, body);
}

// Белая контрастная иконка «палец» для туториала (Спринт 4): указательный палец
// смотрит вверх, тёмная обводка в цвет HUD-скрима, без внешних ассетов.
function tutorialFingerSvg(): string {
  const ink = '#101828';
  const body = `
  <path d="M26 12 Q26 6 32 6 Q38 6 38 12 L38 36 L44 33 Q51 31 53 37 Q54 42 51 48 L47 54 Q44 58 37 58 L26 58 Q19 58 16 51 L11 40 Q9 34 14 32 Q18 30 22 34 L26 39 Z"
    fill="#ffffff" stroke="${ink}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M39 40 Q43 38 46 39" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" opacity="0.55"/>
  <path d="M40 47 Q43 45 46 46" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" opacity="0.55"/>
  <path d="M30 16 L30 29" fill="none" stroke="${ink}" stroke-width="1.5" stroke-linecap="round" opacity="0.18"/>`;
  return svgDoc(SIZE.tutorialFinger.w, SIZE.tutorialFinger.h, body);
}

// Собирает полный реестр SVG-ассетов (один раз за жизнь страницы).
function buildAssets(): readonly SvgAsset[] {
  const assets: SvgAsset[] = [
    { key: KEY.enemyBody, ...SIZE.tankBody, svg: enemyBodySvg() },
    { key: KEY.enemyTurret, ...SIZE.tankTurret, svg: enemyTurretSvg() },
    { key: KEY.tankBarrel, ...SIZE.tankBarrel, svg: tankBarrelSvg() },
    { key: KEY.barrel, ...SIZE.barrel, svg: barrelSvg() },
    { key: KEY.canopy, ...SIZE.canopy, svg: canopySvg() },
    { key: KEY.rocket, ...SIZE.rocket, svg: rocketSvg() },
    { key: KEY.grenade, ...SIZE.grenade, svg: grenadeSvg() },
    { key: KEY.iconBazooka, ...SIZE.weaponIcon, svg: bazookaIconSvg() },
    { key: KEY.iconGrenade, ...SIZE.weaponIcon, svg: grenadeIconSvg() },
    { key: KEY.iconShotgun, ...SIZE.weaponIcon, svg: shotgunIconSvg() },
    { key: KEY.iconFallback, ...SIZE.weaponIcon, svg: fallbackIconSvg() },
    { key: KEY.iconWeaponSwitch, ...SIZE.weaponSwitchIcon, svg: weaponSwitchIconSvg() },
    {
      key: KEY.iconFuel,
      ...SIZE.fuelIcon,
      svg: iconSvgDoc('canister', SIZE.fuelIcon.w, SIZE.fuelIcon.h, 'spr-icon-fuel'),
    },
    {
      key: KEY.boosterFallback,
      ...SIZE.weaponIcon,
      svg: iconSvgDoc('booster', SIZE.weaponIcon.w, SIZE.weaponIcon.h, 'spr-booster-fallback'),
    },
    { key: KEY.shadow, ...SIZE.shadow, svg: shadowSvg() },
    { key: KEY.tutorialFinger, ...SIZE.tutorialFinger, svg: tutorialFingerSvg() },
  ];
  for (const [weaponId, iconName] of Object.entries(WEAPON_ICON_NAMES)) {
    if (BASE_WEAPON_ICON_IDS.has(weaponId)) continue;
    assets.push({
      key: `spr-icon-${weaponId}`,
      ...SIZE.weaponIcon,
      svg: iconSvgDoc(iconName, SIZE.weaponIcon.w, SIZE.weaponIcon.h, `spr-icon-${weaponId}`),
    });
  }
  for (const [boosterId, iconName] of Object.entries(BOOSTER_ICON_NAMES)) {
    assets.push({
      key: `spr-booster-${boosterId}`,
      ...SIZE.weaponIcon,
      svg: iconSvgDoc(iconName, SIZE.weaponIcon.w, SIZE.weaponIcon.h, `spr-booster-${boosterId}`),
    });
  }
  for (const kind of ['medkit', 'weapon', 'utility'] as const) {
    assets.push({ key: CRATE_KEYS[kind], ...SIZE.crate, svg: crateSvg(kind) });
    assets.push({ key: PICKUP_KEYS[kind], ...SIZE.pickupIcon, svg: pickupIconSvg(kind) });
  }
  for (const tankId of PLAYER_TANK_IDS) {
    for (const skin of SKIN_IDS) {
      const keys = playerTankKeys(tankId, skin);
      assets.push({ key: keys.body, ...SIZE.tankBody, svg: playerTankBodySvg(tankId, skin) });
      assets.push({ key: keys.turret, ...SIZE.tankTurret, svg: playerTankTurretSvg(tankId, skin) });
      assets.push({ key: keys.barrel, ...SIZE.tankBarrel, svg: playerTankBarrelSvg(tankId, skin) });
    }
  }
  return assets;
}

function getAssets(): readonly SvgAsset[] {
  if (!cachedAssets) {
    cachedAssets = buildAssets();
  }
  return cachedAssets;
}

// Ключ иконки оружия по id (все 18 пушек); для неизвестных id — запасная иконка.
function weaponIconKey(weaponId: string): string {
  if (weaponId === 'bazooka') return KEY.iconBazooka;
  if (weaponId === 'grenade') return KEY.iconGrenade;
  if (weaponId === 'shotgun') return KEY.iconShotgun;
  if (Object.hasOwn(WEAPON_ICON_NAMES, weaponId)) return `spr-icon-${weaponId}`;
  return KEY.iconFallback;
}

// Ключ иконки бустера по id; неизвестный id — общая иконка бустера.
function boosterIconKey(boosterId: string): string {
  if (Object.hasOwn(BOOSTER_ICON_NAMES, boosterId)) return `spr-booster-${boosterId}`;
  return KEY.boosterFallback;
}

/** Фабрика SVG-спрайтов: предзагрузка в preload() и создание игровых объектов. */
export class SpriteFactory {
  /** Ставит в очередь загрузки все SVG-текстуры (2x) и пропускает уже существующие ключи. */
  static preload(scene: Phaser.Scene): void {
    for (const asset of getAssets()) {
      if (scene.textures.exists(asset.key)) continue;
      scene.load.svg(asset.key, svgToDataUri(asset.svg), {
        width: asset.w * RENDER_SCALE,
        height: asset.h * RENDER_SCALE,
      });
    }
  }

  /** Создаёт танк из трёх спрайтов (корпус, башня, ствол) и отдельной контактной тени. */
  static createTank(
    scene: Phaser.Scene,
    side: TankSide,
    tankId?: string,
    skinId: SkinId = 'default',
  ): TankSprites {
    const variant = normalizePlayerTankId(tankId);
    const skin = normalizePlayerTankSkin(skinId);
    const playerKeys = playerTankKeys(variant, skin);
    // В PvP обе стороны могут выбрать любой танк: для врага с tankId берём
    // модель выбранного танка (с зеркалированием влево), иначе — классический алый враг.
    const useVariantArt = side === 'player' || tankId !== undefined;
    const bodyKey = useVariantArt ? playerKeys.body : KEY.enemyBody;
    const turretKey = useVariantArt ? playerKeys.turret : KEY.enemyTurret;
    const barrelKey = useVariantArt ? playerKeys.barrel : KEY.tankBarrel;

    const root = scene.add.container(0, 0).setDepth(DEPTH.TANKS);

    // Корпус: origin внизу по центру, низ спрайта на y=0 root (у земли).
    const body = scene.add.image(0, 0, bodyKey).setOrigin(0.5, 1).setScale(LOGIC_SCALE);
    // Модели танков нарисованы «смотрящими вправо» — для врага зеркалим влево.
    if (side === 'enemy') {
      body.setFlipX(true);
    }
    root.add(body);

    // Башня: pivot ровно там, откуда логика считает точку дула (root.y - TANK.turretPivotY).
    const turret = scene.add.container(0, -TANK.turretPivotY);
    const barrel = scene.add.image(0, 0, barrelKey).setOrigin(0, 0.5).setScale(LOGIC_SCALE);
    // Ствол добавляется первым, чтобы визуально выходить из-под башни.
    turret.add(barrel);
    const turretImage = scene.add.image(0, 0, turretKey).setOrigin(0.5, 0.5).setScale(LOGIC_SCALE);
    // У врага контейнер башни повёрнут на 180°+угол ради наведения влево;
    // для модели выбранного танка компенсируем переворот по Y, чтобы башня не была вверх ногами.
    if (side === 'enemy' && tankId !== undefined) {
      turretImage.setFlipY(true);
    }
    turret.add(turretImage);
    root.add(turret);

    // Отдельная тень: depth SHADOW, позиционируется сценой под гусеницами.
    const shadow = scene.add
      .image(0, 0, KEY.shadow)
      .setOrigin(0.5, 0.5)
      .setScale(LOGIC_SCALE)
      .setAlpha(SHADOW_ALPHA)
      .setDepth(DEPTH.SHADOW);

    return { root, body, turret, barrel, shadow };
  }

  /** Создаёт взрывную бочку (контейнер в (x, y), глубина DEPTH.BARRELS). */
  static createBarrel(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
    const root = scene.add.container(x, y).setDepth(DEPTH.BARRELS);
    const image = scene.add.image(0, 0, KEY.barrel).setScale(LOGIC_SCALE);
    root.add(image);
    return root;
  }

  /** Создаёт парашютный ящик: контейнер в (x, y), глубина DEPTH.CRATES, купол скрывается через canopy. */
  static createCrate(scene: Phaser.Scene, kind: CrateKind, x: number, y: number): CrateSprites {
    const root = scene.add.container(x, y).setDepth(DEPTH.CRATES);
    const box = scene.add.image(0, 0, CRATE_KEYS[kind]).setScale(LOGIC_SCALE);
    root.add(box);
    const canopy = scene.add.image(0, CANOPY_OFFSET_Y, KEY.canopy).setScale(LOGIC_SCALE);
    root.add(canopy);
    return { root, canopy };
  }

  /** Создаёт спрайт снаряда (ракета смотрит вправо, +X; граната круглая), глубина DEPTH.PROJECTILE. */
  static createProjectile(scene: Phaser.Scene, kind: ProjectileKind): Phaser.GameObjects.Image {
    const key = kind === 'rocket' ? KEY.rocket : KEY.grenade;
    return scene.add
      .image(0, 0, key)
      .setOrigin(0.5, 0.5)
      .setScale(LOGIC_SCALE)
      .setDepth(DEPTH.PROJECTILE);
  }

  /** Создаёт квадратную иконку оружия (все 18 пушек, иначе fallback). */
  static createWeaponIcon(
    scene: Phaser.Scene,
    weaponId: string,
    size: number = WEAPON_ICON_SIZE,
  ): Phaser.GameObjects.Image {
    const display = size > 0 ? size : WEAPON_ICON_SIZE;
    return scene.add
      .image(0, 0, weaponIconKey(weaponId))
      .setOrigin(0.5, 0.5)
      .setDisplaySize(display, display);
  }

  /** Создаёт квадратную иконку бустера (armor_plate / double_tank / ...), иначе fallback. */
  static createBoosterIcon(
    scene: Phaser.Scene,
    boosterId: string,
    size: number = WEAPON_ICON_SIZE,
  ): Phaser.GameObjects.Image {
    const display = size > 0 ? size : WEAPON_ICON_SIZE;
    return scene.add
      .image(0, 0, boosterIconKey(boosterId))
      .setOrigin(0.5, 0.5)
      .setDisplaySize(display, display);
  }

  /** Иконка канистры с молнией (топливо) для боевого HUD; квадратная, по умолчанию 24px. */
  static createFuelIcon(
    scene: Phaser.Scene,
    size: number = SIZE.fuelIcon.w,
  ): Phaser.GameObjects.Image {
    const display = size > 0 ? size : SIZE.fuelIcon.w;
    return scene.add
      .image(0, 0, KEY.iconFuel)
      .setOrigin(0.5, 0.5)
      .setDisplaySize(display, display);
  }

  /** Белая иконка смены оружия (две стрелки по кругу) для кнопки выбора оружия. */
  static createWeaponSwitchIcon(
    scene: Phaser.Scene,
    size: number = SIZE.weaponSwitchIcon.w,
  ): Phaser.GameObjects.Image {
    const display = size > 0 ? size : SIZE.weaponSwitchIcon.w;
    return scene.add
      .image(0, 0, KEY.iconWeaponSwitch)
      .setOrigin(0.5, 0.5)
      .setDisplaySize(display, display);
  }

  /** Создаёт круглую иконку подбора (medkit / weapon / utility) размером 32x32 по умолчанию. */
  static createPickupIcon(
    scene: Phaser.Scene,
    kind: CrateKind,
    size: number = PICKUP_ICON_SIZE,
  ): Phaser.GameObjects.Image {
    const display = size > 0 ? size : PICKUP_ICON_SIZE;
    return scene.add
      .image(0, 0, PICKUP_KEYS[kind])
      .setOrigin(0.5, 0.5)
      .setDisplaySize(display, display);
  }

  /** Белая иконка «палец» для туториального оверлея (Спринт 4). */
  static createTutorialFinger(scene: Phaser.Scene): Phaser.GameObjects.Image {
    return scene.add
      .image(0, 0, KEY.tutorialFinger)
      .setOrigin(0.5, 0.5)
      .setDisplaySize(SIZE.tutorialFinger.w, SIZE.tutorialFinger.h);
  }
}
