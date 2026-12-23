// Каталог 10 коллекционных аватаров игрока: названия, редкость, палитры, эмблемы,
// шансы выпадения из сундуков и компенсация за дубликат.
// Чистые данные без Phaser/DOM.

import { tr } from '../../i18n.ts';
import type { AvatarId, ChestKind } from '../types.ts';

export type AvatarRarity = 'common' | 'rare' | 'epic' | 'legendary';

/** Символьная эмблема аватара, которую процедурно рисует avatarSvg. */
export type AvatarEmblem =
  | 'chevron'
  | 'reticle'
  | 'gear'
  | 'eye'
  | 'cross'
  | 'shield'
  | 'wings'
  | 'arrow'
  | 'star'
  | 'crown';

export interface AvatarDef {
  id: AvatarId;
  /** Название аватара на текущем языке. */
  name: string;
  rarity: AvatarRarity;
  /** Короткое атмосферное описание для карточки коллекции. */
  description: string;
  /** Уникальная эмблема для процедурного SVG. */
  emblem: AvatarEmblem;
  /** Палитра: тёмный фон подложки, основной цвет эмблемы, акцент. */
  colors: { background: string; primary: string; accent: string };
}

/** Цвета рамок/акцентов по редкости аватара. */
export const AVATAR_RARITY_COLORS: Readonly<Record<AvatarRarity, string>> = {
  common: '#94a3b8',
  rare: '#38bdf8',
  epic: '#a855f7',
  legendary: '#fbbf24',
};

/** Каталог 10 аватаров строго в каноническом порядке AVATAR_IDS. */
export const AVATAR_DEFS: readonly AvatarDef[] = [
  {
    id: 'recruit',
    get name() {
      return tr('Новобранец', 'Recruit');
    },
    rarity: 'common',
    get description() {
      return tr(
        'Только из учебки, но уже с полным боекомплектом и упрямым характером.',
        'Fresh out of training, but already fully loaded and stubborn as they come.',
      );
    },
    emblem: 'chevron',
    colors: { background: '#22331f', primary: '#bef264', accent: '#fef9c3' },
  },
  {
    id: 'gunner',
    get name() {
      return tr('Наводчик', 'Gunner');
    },
    rarity: 'common',
    get description() {
      return tr(
        'Видит цель сквозь дым и никогда не отпускает прицел.',
        'Sees the target through smoke and never lets go of the sight.',
      );
    },
    emblem: 'reticle',
    colors: { background: '#3a1d12', primary: '#fb923c', accent: '#fde047' },
  },
  {
    id: 'sapper',
    get name() {
      return tr('Сапёр', 'Sapper');
    },
    rarity: 'common',
    get description() {
      return tr(
        'Знает, где зарыта бочка с порохом, — и как рвануть её погромче.',
        'Knows where the powder barrel is buried — and how to blow it louder.',
      );
    },
    emblem: 'gear',
    colors: { background: '#2b2a18', primary: '#facc15', accent: '#e2e8f0' },
  },
  {
    id: 'scout',
    get name() {
      return tr('Разведчик', 'Scout');
    },
    rarity: 'rare',
    get description() {
      return tr(
        'Первым замечает врага на горизонте и первым уходит от ответного залпа.',
        'First to spot the enemy on the horizon and first to dodge the return fire.',
      );
    },
    emblem: 'eye',
    colors: { background: '#0d2a3b', primary: '#38bdf8', accent: '#bae6fd' },
  },
  {
    id: 'medic',
    get name() {
      return tr('Медик', 'Medic');
    },
    rarity: 'rare',
    get description() {
      return tr(
        'Латает броню и нервы прямо под обстрелом.',
        'Patches up armor and nerves right under fire.',
      );
    },
    emblem: 'cross',
    colors: { background: '#12312c', primary: '#f8fafc', accent: '#fb7185' },
  },
  {
    id: 'tanker',
    get name() {
      return tr('Танкист', 'Tanker');
    },
    rarity: 'rare',
    get description() {
      return tr(
        'Сросся с бронёй и слышит двигатель через бронепластины.',
        'Grew into his armor and hears the engine through the plates.',
      );
    },
    emblem: 'shield',
    colors: { background: '#241a3d', primary: '#a78bfa', accent: '#fbbf24' },
  },
  {
    id: 'pilot',
    get name() {
      return tr('Пилот', 'Pilot');
    },
    rarity: 'epic',
    get description() {
      return tr(
        'Наводит авиаудары с неба и не боится высоты.',
        'Calls in airstrikes from above and has no fear of heights.',
      );
    },
    emblem: 'wings',
    colors: { background: '#141e46', primary: '#818cf8', accent: '#fde047' },
  },
  {
    id: 'ranger',
    get name() {
      return tr('Егерь', 'Ranger');
    },
    rarity: 'epic',
    get description() {
      return tr(
        'Читает рельеф как карту и бьёт точно в уязвимую точку.',
        'Reads the terrain like a map and strikes the weak spot.',
      );
    },
    emblem: 'arrow',
    colors: { background: '#123322', primary: '#4ade80', accent: '#f97316' },
  },
  {
    id: 'veteran',
    get name() {
      return tr('Ветеран', 'Veteran');
    },
    rarity: 'epic',
    get description() {
      return tr(
        'За его плечами десятки кампаний и ни одной сданной позиции.',
        'Dozens of campaigns behind him and not a single position given up.',
      );
    },
    emblem: 'star',
    colors: { background: '#3a1526', primary: '#fb7185', accent: '#fcd34d' },
  },
  {
    id: 'ace',
    get name() {
      return tr('Ас', 'Ace');
    },
    rarity: 'legendary',
    get description() {
      return tr(
        'Легенда полигона: один выстрел — и враг уже в кислотной ванне.',
        'Legend of the proving ground: one shot and the enemy is already taking an acid bath.',
      );
    },
    emblem: 'crown',
    colors: { background: '#3a2c0c', primary: '#fbbf24', accent: '#fef9c3' },
  },
];

const AVATAR_DEFS_BY_ID: Readonly<Record<string, AvatarDef>> = Object.fromEntries(
  AVATAR_DEFS.map((def) => [def.id, def]),
);

/** Находит описание аватара по id; возвращает undefined для неизвестного id. */
export function getAvatarDef(id: string): AvatarDef | undefined {
  return Object.hasOwn(AVATAR_DEFS_BY_ID, id) ? AVATAR_DEFS_BY_ID[id] : undefined;
}

/**
 * Шанс (0..1) выпадения карточки аватара из сундука соответствующего типа.
 * Сначала разыгрывается шанс, затем выбирается случайный ещё не открытый аватар.
 * epic = 1 — эпический сундук гарантирует новый аватар, пока коллекция не собрана.
 */
export const AVATAR_DROP_CHANCE: Readonly<Record<ChestKind, number>> = {
  battle: 0.25,
  map: 0.6,
  free: 0.15,
  heroic: 0.8,
  epic: 1,
};

/** Монеты игроку за повторное выпадение уже открытого аватара (по редкости). */
export const DUPLICATE_AVATAR_COINS: Readonly<Record<AvatarRarity, number>> = {
  common: 30,
  rare: 60,
  epic: 120,
  legendary: 250,
};
