// Каталог 10 коллекционных аватаров игрока: названия, редкость, палитры, эмблемы,
// шансы выпадения из сундуков и компенсация за дубликат.
// Чистые данные без Phaser/DOM.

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
  /** Русское название аватара. */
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
    name: 'Новобранец',
    rarity: 'common',
    description: 'Только из учебки, но уже с полным боекомплектом и упрямым характером.',
    emblem: 'chevron',
    colors: { background: '#22331f', primary: '#bef264', accent: '#fef9c3' },
  },
  {
    id: 'gunner',
    name: 'Наводчик',
    rarity: 'common',
    description: 'Видит цель сквозь дым и никогда не отпускает прицел.',
    emblem: 'reticle',
    colors: { background: '#3a1d12', primary: '#fb923c', accent: '#fde047' },
  },
  {
    id: 'sapper',
    name: 'Сапёр',
    rarity: 'common',
    description: 'Знает, где зарыта бочка с порохом, — и как рвануть её погромче.',
    emblem: 'gear',
    colors: { background: '#2b2a18', primary: '#facc15', accent: '#e2e8f0' },
  },
  {
    id: 'scout',
    name: 'Разведчик',
    rarity: 'rare',
    description: 'Первым замечает врага на горизонте и первым уходит от ответного залпа.',
    emblem: 'eye',
    colors: { background: '#0d2a3b', primary: '#38bdf8', accent: '#bae6fd' },
  },
  {
    id: 'medic',
    name: 'Медик',
    rarity: 'rare',
    description: 'Латает броню и нервы прямо под обстрелом.',
    emblem: 'cross',
    colors: { background: '#12312c', primary: '#f8fafc', accent: '#fb7185' },
  },
  {
    id: 'tanker',
    name: 'Танкист',
    rarity: 'rare',
    description: 'Сросся с бронёй и слышит двигатель через бронепластины.',
    emblem: 'shield',
    colors: { background: '#241a3d', primary: '#a78bfa', accent: '#fbbf24' },
  },
  {
    id: 'pilot',
    name: 'Пилот',
    rarity: 'epic',
    description: 'Наводит авиаудары с неба и не боится высоты.',
    emblem: 'wings',
    colors: { background: '#141e46', primary: '#818cf8', accent: '#fde047' },
  },
  {
    id: 'ranger',
    name: 'Егерь',
    rarity: 'epic',
    description: 'Читает рельеф как карту и бьёт точно в уязвимую точку.',
    emblem: 'arrow',
    colors: { background: '#123322', primary: '#4ade80', accent: '#f97316' },
  },
  {
    id: 'veteran',
    name: 'Ветеран',
    rarity: 'epic',
    description: 'За его плечами десятки кампаний и ни одной сданной позиции.',
    emblem: 'star',
    colors: { background: '#3a1526', primary: '#fb7185', accent: '#fcd34d' },
  },
  {
    id: 'ace',
    name: 'Ас',
    rarity: 'legendary',
    description: 'Легенда полигона: один выстрел — и враг уже в кислотной ванне.',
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
