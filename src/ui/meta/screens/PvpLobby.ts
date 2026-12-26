// Экран «Дуэль 1v1» (PvP-лобби): живой биом-фон на весь экран, две крупные
// карточки Игрок 1 (синий) vs Игрок 2 (красный) с эмблемой VS, панель карты и
// ландшафта, футер (Назад / Настройки боя / В БОЙ). Модалка настроек — крупные
// тактильные плитки-переключатели без браузерных чекбоксов и абзацев.

import {
  clear,
  createButton3D,
  createModal,
  el,
  formatNumber,
  icon,
  tankSvg,
} from '../index';
import type { Button3DHandle, ModalHandle } from '../index';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import { BIOMES, getBiomeById } from '../../../game/biomesConfig.ts';
import type { BiomeConfig } from '../../../game/biomesConfig.ts';
import {
  PVP_BEST_OF_OPTIONS,
  PVP_COLORS,
  PVP_TANK_IDS,
  PVP_TERRAIN_PRESETS,
  PVP_TUNING,
  PVP_TURN_TIMER_OPTIONS,
  clonePvpConfig,
  countActivePvpModifiers,
  hasAnyPvpCrateDrop,
  hasAnyPvpCrateKind,
  normalizePvpConfig,
  setPvpModifier,
} from '../../../game/pvpConfig.ts';
import type {
  PvpCrateFilter,
  PvpMatchConfig,
  PvpModifiers,
  PvpTerrainPreset,
} from '../../../game/pvpConfig.ts';
import { getTankConfig } from '../../../meta/config/index.ts';
import { getSelectedSkinId } from '../../../meta/logic/skins.ts';
import { tr } from '../../../i18n.ts';
import { showInviteBox } from '../../../platform/vkPlatform.ts';
import {
  biomeCssVars,
  biomeSceneSvg,
  hexToRgbTriplet,
  lobbyIconSvg,
  terrainArtSvg,
  vsBadgeSvg,
} from './pvpLobbyArt.ts';
import type { LobbyIconName } from './pvpLobbyArt.ts';
import './pvpLobby.css';

const PVP_TANK_SVG_WIDTH = 640;
const SETTINGS_ICON_SIZE = 20;
const SCENE_FADE_MS = 440;

const MIMIC_TRAP_PERCENT = Math.round(PVP_TUNING.mimicTrapChance * 100);

interface TileAccent {
  color: string;
  rgb: string;
}

function accent(hex: string): TileAccent {
  return { color: hex, rgb: hexToRgbTriplet(hex) };
}

const TILE_ACCENTS = {
  blue: accent('#38bdf8'),
  cyan: accent('#22d3ee'),
  teal: accent('#2dd4bf'),
  green: accent('#4ade80'),
  lime: accent('#a3e635'),
  orange: accent('#fb923c'),
  gold: accent('#fbbf24'),
  red: accent('#f87171'),
  rose: accent('#fb7185'),
} as const;

interface RadioDef<T> {
  value: T;
  titleRu: string;
  titleEn: string;
  tagRu: string;
  tagEn: string;
  descRu: string;
  descEn: string;
  icon: LobbyIconName;
  accent: TileAccent;
}

interface ModifierDef {
  key: keyof PvpModifiers;
  titleRu: string;
  titleEn: string;
  tagRu: string;
  tagEn: string;
  descRu: string;
  descEn: string;
  icon: LobbyIconName;
  accent: TileAccent;
}

interface CrateDef {
  key: keyof PvpCrateFilter;
  titleRu: string;
  titleEn: string;
  tagRu: string;
  tagEn: string;
  descRu: string;
  descEn: string;
  icon: LobbyIconName;
  accent: TileAccent;
}

// Порядок плиток: взаимоисключающая пара double_hp ↔ oneHpMode стоит рядом.
const PVP_MODIFIER_DEFS: readonly ModifierDef[] = [
  {
    key: 'double_hp',
    titleRu: 'Двойная броня',
    titleEn: 'Double armor',
    tagRu: `HP ×${PVP_TUNING.doubleHpMultiplier}`,
    tagEn: `HP ×${PVP_TUNING.doubleHpMultiplier}`,
    descRu: `У обоих игроков HP ×${PVP_TUNING.doubleHpMultiplier} — затяжной бой. Несовместимо с «1 HP (Ваншот)».`,
    descEn: `Both players get ×${PVP_TUNING.doubleHpMultiplier} HP — a longer fight. Incompatible with "1 HP (One-shot)".`,
    icon: 'double-armor',
    accent: TILE_ACCENTS.cyan,
  },
  {
    key: 'oneHpMode',
    titleRu: '1 HP (Ваншот)',
    titleEn: '1 HP (One-shot)',
    tagRu: `HP ${PVP_TUNING.oneHp}`,
    tagEn: `HP ${PVP_TUNING.oneHp}`,
    descRu: `У обоих игроков по ${PVP_TUNING.oneHp} HP — решает первое попадание. Несовместимо с «Двойная броня».`,
    descEn: `Both players have ${PVP_TUNING.oneHp} HP — the first hit decides. Incompatible with "Double armor".`,
    icon: 'one-hp',
    accent: TILE_ACCENTS.red,
  },
  {
    key: 'stormWind',
    titleRu: 'Ураганный ветер',
    titleEn: 'Hurricane wind',
    tagRu: `Ветер ±${PVP_TUNING.stormWindMax}`,
    tagEn: `Wind ±${PVP_TUNING.stormWindMax}`,
    descRu: `Ветер каждый ход меняется от ${PVP_TUNING.stormWindMin} до +${PVP_TUNING.stormWindMax} — штиля не бывает.`,
    descEn: `Wind changes every turn from ${PVP_TUNING.stormWindMin} to +${PVP_TUNING.stormWindMax} — there are no calm turns.`,
    icon: 'wind',
    accent: TILE_ACCENTS.blue,
  },
  {
    key: 'fastSuddenDeath',
    titleRu: 'Быстрая кислота',
    titleEn: 'Fast acid',
    tagRu: `С ${PVP_TUNING.fastSuddenDeathTurn}-го хода`,
    tagEn: `From turn ${PVP_TUNING.fastSuddenDeathTurn}`,
    descRu: `Жидкость снизу начинает подниматься уже с ${PVP_TUNING.fastSuddenDeathTurn}-го хода.`,
    descEn: `The liquid below starts rising from turn ${PVP_TUNING.fastSuddenDeathTurn}.`,
    icon: 'acid',
    accent: TILE_ACCENTS.lime,
  },
  {
    key: 'superKnockback',
    titleRu: 'Супер-отдача',
    titleEn: 'Super knockback',
    tagRu: `Отдача ×${PVP_TUNING.superKnockbackMultiplier}`,
    tagEn: `Knockback ×${PVP_TUNING.superKnockbackMultiplier}`,
    descRu: `Сила отбрасывания ×${PVP_TUNING.superKnockbackMultiplier} — сбросить друга в кислоту станет проще.`,
    descEn: `Knockback force ×${PVP_TUNING.superKnockbackMultiplier} — knocking your friend into acid is easier.`,
    icon: 'knockback',
    accent: TILE_ACCENTS.orange,
  },
  {
    key: 'crateRain',
    titleRu: 'Ливень коробок',
    titleEn: 'Crate rain',
    tagRu: `${PVP_TUNING.crateRainPerTurn} ящика/ход`,
    tagEn: `${PVP_TUNING.crateRainPerTurn} crates/turn`,
    descRu: `Каждый ход с неба падают ${PVP_TUNING.crateRainPerTurn} ящика.`,
    descEn: `${PVP_TUNING.crateRainPerTurn} crates fall from the sky every turn.`,
    icon: 'crate-rain',
    accent: TILE_ACCENTS.gold,
  },
];

const PVP_CRATE_DEFS: readonly CrateDef[] = [
  {
    key: 'medkit',
    titleRu: 'Аптечки',
    titleEn: 'Medkits',
    tagRu: '+ HP',
    tagEn: '+ HP',
    descRu: 'Восстанавливают HP при подборе.',
    descEn: 'Restore HP on pickup.',
    icon: 'medkit',
    accent: TILE_ACCENTS.green,
  },
  {
    key: 'weapon',
    titleRu: 'Супер-оружие',
    titleEn: 'Super weapons',
    tagRu: 'Авиаудар',
    tagEn: 'Airstrike',
    descRu: 'Редкие мощные снаряды и авиаудары.',
    descEn: 'Rare powerful shells and airstrikes.',
    icon: 'super-weapon',
    accent: TILE_ACCENTS.gold,
  },
  {
    key: 'utility',
    titleRu: 'Утилиты',
    titleEn: 'Utilities',
    tagRu: '×2 урон',
    tagEn: '×2 damage',
    descRu: '×2 урон, лазерный прицел и другие усилители.',
    descEn: '×2 damage, laser sight and other boosters.',
    icon: 'utility',
    accent: TILE_ACCENTS.blue,
  },
  {
    key: 'mimicTrap',
    titleRu: 'Мимики-ловушки',
    titleEn: 'Mimic traps',
    tagRu: `Шанс ${MIMIC_TRAP_PERCENT}%`,
    tagEn: `Chance ${MIMIC_TRAP_PERCENT}%`,
    descRu: `С шансом ${MIMIC_TRAP_PERCENT}% коробка при подборе взрывается и подбрасывает жадного игрока.`,
    descEn: `${MIMIC_TRAP_PERCENT}% chance to explode on pickup and bounce the greedy player.`,
    icon: 'mimic',
    accent: TILE_ACCENTS.rose,
  },
];

const PVP_SERIES_DEFS: readonly RadioDef<1 | 3 | 5>[] = PVP_BEST_OF_OPTIONS.map((value) => {
  if (value === 3) {
    return {
      value,
      titleRu: 'До 2 побед',
      titleEn: 'First to 2',
      tagRu: 'Bo3',
      tagEn: 'Bo3',
      descRu: 'Серия до двух побед.',
      descEn: 'Best of three.',
      icon: 'bo3',
      accent: TILE_ACCENTS.blue,
    };
  }
  if (value === 5) {
    return {
      value,
      titleRu: 'До 3 побед',
      titleEn: 'First to 3',
      tagRu: 'Bo5',
      tagEn: 'Bo5',
      descRu: 'Серия до трёх побед.',
      descEn: 'Best of five.',
      icon: 'bo5',
      accent: TILE_ACCENTS.blue,
    };
  }
  return {
    value,
    titleRu: '1 бой',
    titleEn: 'Single match',
    tagRu: 'Bo1',
    tagEn: 'Bo1',
    descRu: 'Один решающий бой.',
    descEn: 'One decisive match.',
    icon: 'bo1',
    accent: TILE_ACCENTS.blue,
  };
});

const PVP_TIMER_DEFS: readonly RadioDef<0 | 20 | 30>[] = PVP_TURN_TIMER_OPTIONS.map((value) => {
  if (value === 20) {
    return {
      value,
      titleRu: '20 сек',
      titleEn: '20 sec',
      tagRu: 'На ход',
      tagEn: 'Per turn',
      descRu: '20 секунд на ход.',
      descEn: '20 seconds per turn.',
      icon: 'timer-20',
      accent: TILE_ACCENTS.cyan,
    };
  }
  if (value === 30) {
    return {
      value,
      titleRu: '30 сек',
      titleEn: '30 sec',
      tagRu: 'На ход',
      tagEn: 'Per turn',
      descRu: '30 секунд на ход.',
      descEn: '30 seconds per turn.',
      icon: 'timer-30',
      accent: TILE_ACCENTS.cyan,
    };
  }
  return {
    value,
    titleRu: 'Без таймера',
    titleEn: 'No timer',
    tagRu: '0 сек',
    tagEn: '0 sec',
    descRu: 'Ход не ограничен по времени.',
    descEn: 'No time limit per turn.',
    icon: 'timer-off',
    accent: TILE_ACCENTS.cyan,
  };
});

const PVP_BALANCE_DEFS: readonly RadioDef<boolean>[] = [
  {
    value: true,
    titleRu: 'Равные статы',
    titleEn: 'Equal stats',
    tagRu: 'Fair Play',
    tagEn: 'Fair Play',
    descRu: 'У обоих игроков одинаковые базовые характеристики.',
    descEn: 'Both players share the same base stats.',
    icon: 'balance',
    accent: TILE_ACCENTS.teal,
  },
  {
    value: false,
    titleRu: 'Из прокачки',
    titleEn: 'From upgrades',
    tagRu: 'Прокачка',
    tagEn: 'Upgrades',
    descRu: 'Характеристики берутся из прокачки танка.',
    descEn: 'Stats come from tank upgrades.',
    icon: 'upgrade',
    accent: TILE_ACCENTS.orange,
  },
];

interface PvpStatMax {
  hp: number;
  damage: number;
  fuel: number;
}

function resolveStatMax(): PvpStatMax {
  let hp = 1;
  let damage = 1;
  let fuel = 1;
  for (const tankId of PVP_TANK_IDS) {
    const stats = getTankConfig(tankId)?.baseStats;
    if (!stats) {
      continue;
    }
    hp = Math.max(hp, stats.hp);
    damage = Math.max(damage, stats.damage);
    fuel = Math.max(fuel, stats.fuel);
  }
  return { hp, damage, fuel };
}

const PVP_STAT_MAX = resolveStatMax();

function resolveBiome(biomeId: string): BiomeConfig {
  return getBiomeById(biomeId) ?? BIOMES[0]!;
}

function biomeIndex(biomeId: string): number {
  const index = BIOMES.findIndex((biome) => biome.id === biomeId);
  return index >= 0 ? index : 0;
}

function randomIndex(length: number): number {
  if (length <= 0) {
    return 0;
  }
  return Math.floor(Math.random() * length);
}

function resolveTankIndex(tankId: string): number {
  const index = (PVP_TANK_IDS as readonly string[]).indexOf(tankId);
  return index >= 0 ? index : 0;
}

function statPercent(value: number, max: number): string {
  const ratio = max > 0 ? (value / max) * 100 : 0;
  return `${Math.max(4, Math.min(100, ratio)).toFixed(1)}%`;
}

function applyBiomeVars(element: HTMLElement, biome: BiomeConfig): void {
  const vars = biomeCssVars(biome);
  for (const [name, value] of Object.entries(vars)) {
    element.style.setProperty(name, value);
  }
}

interface BiomePreviewHandle {
  element: HTMLElement;
  setBiome: (biome: BiomeConfig) => void;
}

function createBiomePreview(): BiomePreviewHandle {
  const element = el('span', {
    className: 'tt-pvp__biome-preview',
    attrs: { 'aria-hidden': 'true' },
  });
  function setBiome(biome: BiomeConfig): void {
    applyBiomeVars(element, biome);
    element.innerHTML = biomeSceneSvg(biome.id);
    element.dataset.biome = biome.id;
    element.title = biome.name;
  }
  return { element, setBiome };
}

interface TileOptions {
  role: 'checkbox' | 'radio';
  title: string;
  tag: string;
  desc: string;
  iconName: LobbyIconName;
  accent: TileAccent;
  badgeText: string;
  onClick: () => void;
}

interface TileHandle {
  element: HTMLButtonElement;
  setActive: (active: boolean) => void;
}

function createTile(opts: TileOptions): TileHandle {
  const badge = el('span', {
    className: 'tt-pvp-tile__badge',
    text: opts.badgeText,
    attrs: { 'aria-hidden': 'true' },
  });
  badge.hidden = true;
  const iconEl = el('span', {
    className: 'tt-pvp-tile__icon',
    attrs: { 'aria-hidden': 'true' },
    html: lobbyIconSvg(opts.iconName),
  });
  const bodyEl = el(
    'span',
    { className: 'tt-pvp-tile__body' },
    el('span', { className: 'tt-pvp-tile__title', text: opts.title }),
    el('span', { className: 'tt-pvp-tile__tag', text: opts.tag }),
  );
  const element = el(
    'button',
    {
      className: 'tt-pvp-tile',
      attrs: {
        type: 'button',
        role: opts.role,
        'aria-checked': 'false',
        title: `${opts.title} — ${opts.tag}. ${opts.desc}`,
      },
      onClick: opts.onClick,
    },
    iconEl,
    bodyEl,
    badge,
  );
  element.style.setProperty('--tile-accent', opts.accent.color);
  element.style.setProperty('--tile-accent-rgb', opts.accent.rgb);
  return {
    element,
    setActive(active: boolean): void {
      element.classList.toggle('is-active', active);
      element.setAttribute('aria-checked', String(active));
      badge.hidden = !active;
    },
  };
}

export const mount: ScreenMount = (
  container: HTMLElement,
  ctx: ScreenContext,
): ScreenHandle => {
  let destroyed = false;
  let config: PvpMatchConfig = clonePvpConfig(normalizePvpConfig(ctx.getPvpConfig()));
  let settingsModal: ModalHandle | null = null;
  const buttons: Button3DHandle[] = [];
  const onBadgeText = tr('ВКЛ', 'ON');

  function persist(): void {
    if (destroyed) {
      return;
    }
    ctx.savePvpConfig(clonePvpConfig(config));
  }

  // --- Живой фон биома (два слоя для плавного кроссфейда) ---------------------

  const sceneLayerEls: [HTMLElement, HTMLElement] = [
    el('div', { className: 'tt-pvp__scene-layer', attrs: { 'aria-hidden': 'true' } }),
    el('div', { className: 'tt-pvp__scene-layer', attrs: { 'aria-hidden': 'true' } }),
  ];
  let activeSceneLayer = 0;
  let sceneInitialized = false;
  let sceneTimer: number | null = null;

  function prefersReducedMotion(): boolean {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function applyBiomeLayer(layer: HTMLElement, biome: BiomeConfig): void {
    applyBiomeVars(layer, biome);
    layer.dataset.biome = biome.id;
    layer.innerHTML = biomeSceneSvg(biome.id);
  }

  function finalizeSceneTransition(): void {
    if (sceneTimer !== null) {
      window.clearTimeout(sceneTimer);
      sceneTimer = null;
    }
    const current = sceneLayerEls[activeSceneLayer];
    const other = sceneLayerEls[1 - activeSceneLayer];
    current.classList.add('is-active');
    current.style.zIndex = '1';
    other.classList.remove('is-active');
    other.style.zIndex = '0';
  }

  function renderBiomeScene(biome: BiomeConfig, immediate: boolean): void {
    if (!sceneInitialized || immediate || prefersReducedMotion()) {
      if (sceneTimer !== null) {
        window.clearTimeout(sceneTimer);
        sceneTimer = null;
      }
      const current = sceneLayerEls[activeSceneLayer];
      const other = sceneLayerEls[1 - activeSceneLayer];
      applyBiomeLayer(current, biome);
      current.classList.add('is-active');
      current.style.zIndex = '1';
      other.classList.remove('is-active');
      other.style.zIndex = '0';
      sceneInitialized = true;
      return;
    }
    // Завершаем возможный предыдущий переход и проявляем новый слой поверх текущего.
    finalizeSceneTransition();
    const nextIndex = 1 - activeSceneLayer;
    const next = sceneLayerEls[nextIndex];
    applyBiomeLayer(next, biome);
    next.style.zIndex = '2';
    void next.offsetWidth;
    next.classList.add('is-active');
    activeSceneLayer = nextIndex;
    sceneTimer = window.setTimeout(() => {
      sceneTimer = null;
      if (!destroyed) {
        finalizeSceneTransition();
      }
    }, SCENE_FADE_MS);
  }

  // --- Блок A: карточки Игрок 1 vs Игрок 2 -----------------------------------

  interface FighterCard {
    element: HTMLElement;
    update: (tankId: string) => void;
  }

  function createFighterCard(player: 1 | 2): FighterCard {
    const accentColor = player === 1 ? PVP_COLORS.p1Css : PVP_COLORS.p2Css;
    const accentRgb = hexToRgbTriplet(accentColor);
    const labelText = player === 1 ? tr('Игрок 1', 'Player 1') : tr('Игрок 2', 'Player 2');
    const playerTag = player === 1 ? 'P1' : 'P2';

    const head = el(
      'div',
      { className: 'tt-pvp__card-head' },
      el('span', {
        className: 'tt-pvp__player-badge',
        text: playerTag,
        attrs: { 'aria-hidden': 'true' },
      }),
      el('span', { className: 'tt-pvp__player-label', text: labelText }),
    );

    const previewEl = el('div', {
      className: 'tt-pvp__tank-preview',
      attrs: { 'aria-hidden': 'true' },
    });
    const nameEl = el('div', {
      className: 'tt-pvp__tank-name',
      attrs: { 'aria-live': 'polite' },
    });

    const prevLabel =
      player === 1
        ? tr('Предыдущий танк игрока 1', 'Previous tank for Player 1')
        : tr('Предыдущий танк игрока 2', 'Previous tank for Player 2');
    const nextLabel =
      player === 1
        ? tr('Следующий танк игрока 1', 'Next tank for Player 1')
        : tr('Следующий танк игрока 2', 'Next tank for Player 2');
    const randomLabel =
      player === 1
        ? tr('Случайный танк игрока 1', 'Random tank for Player 1')
        : tr('Случайный танк игрока 2', 'Random tank for Player 2');

    const prevButton = el('button', {
      className: 'tt-pvp__arrow-btn tt-pvp__arrow-btn--tank',
      attrs: { type: 'button', 'aria-label': prevLabel, title: prevLabel },
      html: lobbyIconSvg('chevron-left'),
      onClick: () => cycleTank(player, -1),
    });
    const nextButton = el('button', {
      className: 'tt-pvp__arrow-btn tt-pvp__arrow-btn--tank',
      attrs: { type: 'button', 'aria-label': nextLabel, title: nextLabel },
      html: lobbyIconSvg('chevron-right'),
      onClick: () => cycleTank(player, 1),
    });
    const randomButton = el(
      'button',
      {
        className: 'tt-pvp__random-btn',
        attrs: { type: 'button', 'aria-label': randomLabel, title: randomLabel },
        onClick: () => randomizeTank(player),
      },
      el('span', {
        className: 'tt-pvp__random-icon',
        attrs: { 'aria-hidden': 'true' },
        html: lobbyIconSvg('dice'),
      }),
      el('span', { className: 'tt-pvp__random-label', text: tr('Случайный', 'Random') }),
    );

    const buildStat = (
      iconName: LobbyIconName,
      label: string,
    ): { row: HTMLElement; fill: HTMLElement; value: HTMLElement } => {
      const fill = el('span', { className: 'tt-pvp__stat-fill' });
      const value = el('span', { className: 'tt-pvp__stat-value' });
      const row = el(
        'div',
        { className: 'tt-pvp__stat', attrs: { title: label } },
        el('span', {
          className: 'tt-pvp__stat-icon',
          attrs: { 'aria-hidden': 'true' },
          html: lobbyIconSvg(iconName),
        }),
        el('span', { className: 'tt-pvp__stat-track', attrs: { 'aria-hidden': 'true' } }, fill),
        value,
      );
      return { row, fill, value };
    };

    const hpStat = buildStat('shield', 'HP');
    const damageLabel = tr('Урон', 'Damage');
    const fuelLabel = tr('Топливо', 'Fuel');
    const damageStat = buildStat('burst', damageLabel);
    const fuelStat = buildStat('canister', fuelLabel);
    const statsEl = el(
      'div',
      { className: 'tt-pvp__stats' },
      hpStat.row,
      damageStat.row,
      fuelStat.row,
    );

    const stageEl = el(
      'div',
      { className: 'tt-pvp__tank-stage' },
      prevButton,
      previewEl,
      nextButton,
    );
    const tankRowEl = el('div', { className: 'tt-pvp__tank-row' }, nameEl, randomButton);

    const element = el(
      'div',
      {
        className: `tt-pvp__card tt-pvp__card--p${player}`,
        attrs: { role: 'group', 'aria-label': labelText },
        dataset: { player: String(player) },
      },
      head,
      stageEl,
      tankRowEl,
      statsEl,
    );
    element.style.setProperty('--pvp-accent', accentColor);
    element.style.setProperty('--pvp-accent-rgb', accentRgb);

    let lastTankId: string | null = null;
    let lastSkinKey = '';

    function update(tankId: string): void {
      const skin = getSelectedSkinId(ctx.store.getState().progress, tankId);
      if (lastTankId === tankId && lastSkinKey === skin) {
        return;
      }
      lastTankId = tankId;
      lastSkinKey = skin;
      const tankConfig = getTankConfig(tankId);
      const stats = tankConfig?.baseStats ?? { hp: 0, damage: 0, fuel: 0 };
      clear(previewEl);
      previewEl.append(tankSvg(tankId, { width: PVP_TANK_SVG_WIDTH, skin }));
      const tankName = tankConfig?.name ?? tr('Танк', 'Tank');
      nameEl.textContent = tankName;
      hpStat.fill.style.width = statPercent(stats.hp, PVP_STAT_MAX.hp);
      hpStat.value.textContent = formatNumber(stats.hp);
      hpStat.row.setAttribute('aria-label', `HP: ${formatNumber(stats.hp)}`);
      damageStat.fill.style.width = statPercent(stats.damage, PVP_STAT_MAX.damage);
      damageStat.value.textContent = formatNumber(stats.damage);
      damageStat.row.setAttribute('aria-label', `${damageLabel}: ${formatNumber(stats.damage)}`);
      fuelStat.fill.style.width = statPercent(stats.fuel, PVP_STAT_MAX.fuel);
      fuelStat.value.textContent = formatNumber(stats.fuel);
      fuelStat.row.setAttribute('aria-label', `${fuelLabel}: ${formatNumber(stats.fuel)}`);
      element.dataset.tank = tankId;
      element.setAttribute('aria-label', `${labelText}: ${tankName}`);
    }

    return { element, update };
  }

  const cardP1 = createFighterCard(1);
  const cardP2 = createFighterCard(2);

  const unlockLabel = tr('Все танки открыты в PvP', 'All tanks unlocked in PvP');
  const vsColumn = el(
    'div',
    { className: 'tt-pvp__vs' },
    el(
      'div',
      { className: 'tt-pvp__vs-shield', attrs: { 'aria-hidden': 'true' } },
      el('span', { className: 'tt-pvp__vs-art', html: vsBadgeSvg() }),
      el('span', { className: 'tt-pvp__vs-text', text: 'VS' }),
    ),
    el('span', {
      className: 'tt-pvp__unlock-chip',
      attrs: { role: 'img', 'aria-label': unlockLabel, title: unlockLabel },
      html: lobbyIconSvg('lock-open'),
    }),
  );
  const arenaEl = el(
    'div',
    { className: 'tt-pvp__arena' },
    cardP1.element,
    vsColumn,
    cardP2.element,
  );
  const arenaBlock = el(
    'section',
    {
      className: 'tt-pvp__arena-block',
      attrs: {
        'aria-label': tr(
          'Выбор техники — все танки открыты в PvP',
          'Tank selection — all tanks unlocked in PvP',
        ),
      },
    },
    arenaEl,
  );

  function setPlayerTank(player: 1 | 2, tankId: string): void {
    if (player === 1) {
      if (config.player1UnitId === tankId) {
        return;
      }
      config.player1UnitId = tankId;
      persist();
      cardP1.update(tankId);
    } else {
      if (config.player2UnitId === tankId) {
        return;
      }
      config.player2UnitId = tankId;
      persist();
      cardP2.update(tankId);
    }
  }

  function cycleTank(player: 1 | 2, delta: number): void {
    if (destroyed) {
      return;
    }
    const currentId = player === 1 ? config.player1UnitId : config.player2UnitId;
    const index = resolveTankIndex(currentId);
    const length = PVP_TANK_IDS.length;
    const nextIndex = (((index + delta) % length) + length) % length;
    const nextTank = PVP_TANK_IDS[nextIndex];
    if (nextTank) {
      setPlayerTank(player, nextTank);
    }
  }

  function randomizeTank(player: 1 | 2): void {
    if (destroyed) {
      return;
    }
    const nextTank = PVP_TANK_IDS[randomIndex(PVP_TANK_IDS.length)];
    if (nextTank) {
      setPlayerTank(player, nextTank);
    }
  }

  // --- Блок B: карта/биом и тип ландшафта -------------------------------------

  const biomePreview = createBiomePreview();
  const biomeNameEl = el('span', {
    className: 'tt-pvp__biome-name',
    attrs: { 'aria-live': 'polite' },
  });
  const biomePrevButton = el('button', {
    className: 'tt-pvp__arrow-btn tt-pvp__arrow-btn--map',
    attrs: {
      type: 'button',
      title: tr('Предыдущая карта', 'Previous map'),
      'aria-label': tr('Предыдущая карта', 'Previous map'),
    },
    html: lobbyIconSvg('chevron-left'),
    onClick: () => cycleBiome(-1),
  });
  const biomeNextButton = el('button', {
    className: 'tt-pvp__arrow-btn tt-pvp__arrow-btn--map',
    attrs: {
      type: 'button',
      title: tr('Следующая карта', 'Next map'),
      'aria-label': tr('Следующая карта', 'Next map'),
    },
    html: lobbyIconSvg('chevron-right'),
    onClick: () => cycleBiome(1),
  });
  const biomeRandomLabel = tr('Случайная карта', 'Random map');
  const biomeRandomButton = el(
    'button',
    {
      className: 'tt-pvp__random-btn tt-pvp__random-btn--map',
      attrs: { type: 'button', title: biomeRandomLabel, 'aria-label': biomeRandomLabel },
      onClick: () => randomizeBiome(),
    },
    el('span', {
      className: 'tt-pvp__random-icon',
      attrs: { 'aria-hidden': 'true' },
      html: lobbyIconSvg('dice'),
    }),
    el('span', { className: 'tt-pvp__random-label', text: tr('Случайная', 'Random') }),
  );
  const biomePlate = el(
    'div',
    { className: 'tt-pvp__biome-plate' },
    biomePreview.element,
    biomeNameEl,
  );
  const biomePicker = el(
    'div',
    {
      className: 'tt-pvp__biome-picker',
      attrs: { role: 'group', 'aria-label': tr('Выбор карты', 'Map selection') },
    },
    biomePrevButton,
    biomePlate,
    biomeNextButton,
    biomeRandomButton,
  );
  const mapGroup = el(
    'div',
    { className: 'tt-pvp__map-group' },
    el('span', {
      className: 'tt-pvp__group-label',
      text: tr('Карта', 'Map'),
      attrs: { 'aria-hidden': 'true' },
    }),
    biomePicker,
  );

  const terrainButtons: Array<{ id: PvpTerrainPreset; button: HTMLButtonElement }> = [];
  const terrainOptionsEl = el('div', {
    className: 'tt-pvp__terrain-options',
    attrs: { role: 'group', 'aria-label': tr('Тип ландшафта', 'Terrain type') },
  });
  for (const preset of PVP_TERRAIN_PRESETS) {
    const label = tr(preset.ru, preset.en);
    const button = el(
      'button',
      {
        className: 'tt-pvp__terrain-btn',
        attrs: { type: 'button', title: label, 'aria-pressed': 'false' },
        onClick: () => selectTerrain(preset.id),
      },
      el('span', {
        className: 'tt-pvp__terrain-art',
        attrs: { 'aria-hidden': 'true' },
        html: terrainArtSvg(preset.id),
      }),
      el('span', { className: 'tt-pvp__terrain-label', text: label }),
    );
    button.dataset.terrain = preset.id;
    terrainButtons.push({ id: preset.id, button });
    terrainOptionsEl.append(button);
  }
  const terrainGroup = el(
    'div',
    { className: 'tt-pvp__terrain-group' },
    el('span', {
      className: 'tt-pvp__group-label',
      text: tr('Ландшафт', 'Terrain'),
      attrs: { 'aria-hidden': 'true' },
    }),
    terrainOptionsEl,
  );

  const mapBar = el(
    'section',
    {
      className: 'tt-pvp__mapbar',
      attrs: { 'aria-label': tr('Карта и ландшафт', 'Map and terrain') },
    },
    mapGroup,
    terrainGroup,
  );

  // --- Блок C: футер (Назад / Настройки боя / В БОЙ) --------------------------

  const settingsBadge = el('span', {
    className: 'tt-pvp__settings-badge',
    attrs: { 'aria-hidden': 'true' },
  });
  settingsBadge.hidden = true;
  const settingsLabel = el('span', {
    className: 'tt-pvp__settings-label',
    text: tr('Настройки боя', 'Battle settings'),
  });
  const settingsIconWrap = el(
    'span',
    { className: 'tt-pvp__settings-icon', attrs: { 'aria-hidden': 'true' } },
    icon('settings', SETTINGS_ICON_SIZE),
  );
  const settingsButton = el(
    'button',
    {
      className: 'tt-pvp__settings-btn',
      attrs: {
        type: 'button',
        'aria-haspopup': 'dialog',
        'aria-expanded': 'false',
      },
      onClick: () => openSettingsModal(),
    },
    settingsIconWrap,
    settingsLabel,
    settingsBadge,
  );

  const backButton = createButton3D({
    label: tr('НАЗАД', 'BACK'),
    scheme: 'neutral',
    size: 'md',
    icon: 'back',
    className: 'tt-pvp__back-btn',
    onClick: () => {
      if (destroyed) {
        return;
      }
      persist();
      ctx.navigate('hub');
    },
  });
  backButton.element.title = tr('Вернуться в главное меню', 'Back to main menu');
  backButton.element.setAttribute(
    'aria-label',
    tr('← Назад в главное меню', '← Back to main menu'),
  );
  buttons.push(backButton);

  const inviteButton = createButton3D({
    label: tr('ПРИГЛАСИТЬ ДРУГА', 'INVITE FRIEND'),
    scheme: 'blue',
    size: 'md',
    icon: 'profile',
    className: 'tt-pvp__invite-btn',
    onClick: () => {
      if (destroyed) {
        return;
      }
      void showInviteBox();
    },
  });
  inviteButton.element.title = tr(
    'Пригласить друга сыграть в Дуэль 1v1',
    'Invite a friend to a 1v1 duel',
  );
  buttons.push(inviteButton);

  const startButton = createButton3D({
    label: tr('В БОЙ', 'TO BATTLE'),
    scheme: 'green',
    size: 'lg',
    icon: 'play',
    className: 'tt-pvp__start-btn',
    onClick: () => {
      if (destroyed) {
        return;
      }
      persist();
      ctx.startPvpBattle(clonePvpConfig(config));
    },
  });
  startButton.element.title = tr('Начать дуэль 1v1', 'Start 1v1 duel');
  buttons.push(startButton);

  const footer = el(
    'footer',
    { className: 'tt-pvp__footer' },
    el(
      'div',
      { className: 'tt-pvp__footer-left' },
      backButton.element,
      inviteButton.element,
    ),
    el('div', { className: 'tt-pvp__footer-center' }, settingsButton),
    el('div', { className: 'tt-pvp__footer-right' }, startButton.element),
  );

  // --- Модалка «Настройки боя» ------------------------------------------------

  function updateSettingsBadge(): void {
    const count = countActivePvpModifiers(config.modifiers);
    settingsBadge.textContent = count > 0 ? String(count) : '';
    settingsBadge.hidden = count <= 0;
    const label =
      count > 0
        ? tr(
            `Настройки боя, активных модификаторов: ${count}`,
            `Battle settings, active modifiers: ${count}`,
          )
        : tr('Настройки боя', 'Battle settings');
    settingsButton.setAttribute('aria-label', label);
    settingsButton.title = label;
  }

  function createRadioGroup<T>(
    label: string,
    defs: readonly RadioDef<T>[],
    readValue: () => T,
    writeValue: (value: T) => void,
    onChanged: () => void,
  ): HTMLElement {
    const items: Array<{ def: RadioDef<T>; tile: TileHandle }> = [];
    const tilesEl = el('div', { className: 'tt-pvp-optgroup__tiles' });

    function sync(): void {
      const current = readValue();
      for (const item of items) {
        item.tile.setActive(item.def.value === current);
      }
    }

    for (const def of defs) {
      const tile = createTile({
        role: 'radio',
        title: tr(def.titleRu, def.titleEn),
        tag: tr(def.tagRu, def.tagEn),
        desc: tr(def.descRu, def.descEn),
        iconName: def.icon,
        accent: def.accent,
        badgeText: onBadgeText,
        onClick: () => {
          if (destroyed || readValue() === def.value) {
            return;
          }
          writeValue(def.value);
          sync();
          onChanged();
        },
      });
      items.push({ def, tile });
      tilesEl.append(tile.element);
    }
    sync();

    return el(
      'div',
      { className: 'tt-pvp-optgroup', attrs: { role: 'radiogroup', 'aria-label': label } },
      el('span', {
        className: 'tt-pvp-optgroup__label',
        text: label,
        attrs: { 'aria-hidden': 'true' },
      }),
      tilesEl,
    );
  }

  function buildSettingsContent(onChanged: () => void): HTMLElement {
    // Блок 1: формат боя (серия / таймер / баланс статов).
    const formatBlock = el(
      'section',
      { className: 'tt-pvp-block tt-pvp-block--format' },
      el('h3', {
        className: 'tt-pvp-block__title',
        text: tr('Формат боя', 'Match format'),
      }),
      el(
        'div',
        { className: 'tt-pvp-format' },
        createRadioGroup(
          tr('Серия', 'Series'),
          PVP_SERIES_DEFS,
          () => config.bestOf,
          (value) => {
            config.bestOf = value;
          },
          onChanged,
        ),
        createRadioGroup(
          tr('Таймер хода', 'Turn timer'),
          PVP_TIMER_DEFS,
          () => config.turnTimerSec,
          (value) => {
            config.turnTimerSec = value;
          },
          onChanged,
        ),
        createRadioGroup(
          tr('Баланс статов', 'Stat balance'),
          PVP_BALANCE_DEFS,
          () => config.fairPlayStats,
          (value) => {
            config.fairPlayStats = value;
          },
          onChanged,
        ),
      ),
    );

    // Блок 2: модификаторы боя (3 колонки, 6 плиток — 2 ряда).
    const modifierItems: Array<{ def: ModifierDef; tile: TileHandle }> = [];
    const modifiersGrid = el('div', {
      className: 'tt-pvp-tile-grid tt-pvp-tile-grid--mods',
      attrs: { role: 'group', 'aria-label': tr('Модификаторы боя', 'Battle modifiers') },
    });

    function syncModifierTiles(): void {
      for (const item of modifierItems) {
        item.tile.setActive(config.modifiers[item.def.key] === true);
      }
    }

    for (const def of PVP_MODIFIER_DEFS) {
      const tile = createTile({
        role: 'checkbox',
        title: tr(def.titleRu, def.titleEn),
        tag: tr(def.tagRu, def.tagEn),
        desc: tr(def.descRu, def.descEn),
        iconName: def.icon,
        accent: def.accent,
        badgeText: onBadgeText,
        onClick: () => {
          if (destroyed) {
            return;
          }
          setPvpModifier(config.modifiers, def.key, !config.modifiers[def.key]);
          syncModifierTiles();
          onChanged();
        },
      });
      modifierItems.push({ def, tile });
      modifiersGrid.append(tile.element);
    }
    syncModifierTiles();

    const modifiersBlock = el(
      'section',
      { className: 'tt-pvp-block' },
      el(
        'div',
        { className: 'tt-pvp-block__head' },
        el('h3', {
          className: 'tt-pvp-block__title',
          text: tr('Модификаторы боя', 'Battle modifiers'),
        }),
        el('span', {
          className: 'tt-pvp-block__hint',
          text: tr('Кроме несовместимых пар', 'Except incompatible pairs'),
        }),
      ),
      modifiersGrid,
    );

    // Блок 3: какие коробки падают с неба (4 колонки; на узком — 2×2).
    const crateStatus = el('span', {
      className: 'tt-pvp-status-chip',
      attrs: { role: 'status', 'aria-live': 'polite' },
    });
    crateStatus.hidden = true;
    const crateItems: Array<{ def: CrateDef; tile: TileHandle }> = [];
    const cratesGrid = el('div', {
      className: 'tt-pvp-tile-grid tt-pvp-tile-grid--crates',
      attrs: { role: 'group', 'aria-label': tr('Какие коробки падают с неба', 'Crates dropping from the sky') },
    });

    function syncCrateTiles(): void {
      for (const item of crateItems) {
        item.tile.setActive(config.crateFilter[item.def.key] === true);
      }
    }

    function updateCrateStatus(): void {
      const noDrop = !hasAnyPvpCrateDrop(config.crateFilter);
      const trapsOnly = !noDrop && !hasAnyPvpCrateKind(config.crateFilter);
      let text = '';
      if (noDrop) {
        text = tr('Дроп отключён — чистый хардкор', 'No drops — pure hardcore');
      } else if (trapsOnly) {
        text = tr('Только мимики-ловушки', 'Only mimic traps');
      }
      crateStatus.textContent = text;
      crateStatus.hidden = text === '';
      crateStatus.classList.toggle('is-danger', noDrop);
      crateStatus.classList.toggle('is-warn', trapsOnly);
    }

    for (const def of PVP_CRATE_DEFS) {
      const tile = createTile({
        role: 'checkbox',
        title: tr(def.titleRu, def.titleEn),
        tag: tr(def.tagRu, def.tagEn),
        desc: tr(def.descRu, def.descEn),
        iconName: def.icon,
        accent: def.accent,
        badgeText: onBadgeText,
        onClick: () => {
          if (destroyed) {
            return;
          }
          config.crateFilter[def.key] = !config.crateFilter[def.key];
          syncCrateTiles();
          updateCrateStatus();
          onChanged();
        },
      });
      crateItems.push({ def, tile });
      cratesGrid.append(tile.element);
    }
    syncCrateTiles();
    updateCrateStatus();

    const cratesBlock = el(
      'section',
      { className: 'tt-pvp-block' },
      el(
        'div',
        { className: 'tt-pvp-block__head' },
        el('h3', {
          className: 'tt-pvp-block__title',
          text: tr('Какие коробки падают с неба', 'Crates dropping from the sky'),
        }),
        crateStatus,
      ),
      cratesGrid,
    );

    return el(
      'div',
      { className: 'tt-pvp-modal__content' },
      formatBlock,
      modifiersBlock,
      cratesBlock,
    );
  }

  function openSettingsModal(): void {
    if (destroyed || settingsModal) {
      return;
    }
    const content = buildSettingsContent(() => {
      persist();
      updateSettingsBadge();
    });
    const modal = createModal({
      title: tr('Настройки боя', 'Battle settings'),
      content,
      className: 'tt-pvp-modal',
      onClose: () => {
        settingsModal = null;
        settingsButton.setAttribute('aria-expanded', 'false');
        persist();
        updateSettingsBadge();
      },
    });
    // Локальный класс подложки: отключает общий backdrop-filter только у PvP-модалки.
    modal.element.classList.add('tt-pvp-backdrop');
    settingsModal = modal;
    settingsButton.setAttribute('aria-expanded', 'true');
  }

  // --- Отрисовка / изменение биома и ландшафта --------------------------------

  function renderBiome(immediateScene = false): void {
    const biome = resolveBiome(config.biomeId);
    biomePreview.setBiome(biome);
    biomeNameEl.textContent = biome.name;
    biomeNameEl.title = biome.name;
    root.dataset.biome = biome.id;
    biomePicker.setAttribute(
      'aria-label',
      tr(`Выбор карты: ${biome.name}`, `Map selection: ${biome.name}`),
    );
    renderBiomeScene(biome, immediateScene);
  }

  function selectBiome(biomeId: string): void {
    if (config.biomeId === biomeId) {
      return;
    }
    config.biomeId = biomeId;
    persist();
    renderBiome();
  }

  function cycleBiome(delta: number): void {
    if (destroyed) {
      return;
    }
    const index = biomeIndex(config.biomeId);
    const length = BIOMES.length;
    const nextIndex = (((index + delta) % length) + length) % length;
    const nextBiome = BIOMES[nextIndex];
    if (nextBiome) {
      selectBiome(nextBiome.id);
    }
  }

  function randomizeBiome(): void {
    if (destroyed) {
      return;
    }
    const nextBiome = BIOMES[randomIndex(BIOMES.length)];
    if (nextBiome) {
      selectBiome(nextBiome.id);
    }
  }

  function renderTerrain(): void {
    root.dataset.terrain = config.terrainPreset;
    for (const item of terrainButtons) {
      const active = item.id === config.terrainPreset;
      item.button.classList.toggle('is-active', active);
      item.button.setAttribute('aria-pressed', String(active));
    }
  }

  function selectTerrain(preset: PvpTerrainPreset): void {
    if (destroyed || config.terrainPreset === preset) {
      return;
    }
    config.terrainPreset = preset;
    persist();
    renderTerrain();
  }

  // --- Сборка экрана -----------------------------------------------------------

  const sceneEl = el(
    'div',
    { className: 'tt-pvp__scene', attrs: { 'aria-hidden': 'true' } },
    sceneLayerEls[0],
    sceneLayerEls[1],
    el('div', { className: 'tt-pvp__scene-shade' }),
  );
  const main = el(
    'main',
    { className: 'tt-pvp__main' },
    arenaBlock,
    mapBar,
  );
  const root = el(
    'div',
    {
      className: 'tt-screen tt-pvp',
      attrs: { 'data-screen': 'pvp' },
    },
    sceneEl,
    main,
    footer,
  );
  root.style.setProperty('--pvp-p1', PVP_COLORS.p1Css);
  root.style.setProperty('--pvp-p2', PVP_COLORS.p2Css);
  root.style.setProperty('--pvp-p1-rgb', hexToRgbTriplet(PVP_COLORS.p1Css));
  root.style.setProperty('--pvp-p2-rgb', hexToRgbTriplet(PVP_COLORS.p2Css));
  container.append(root);

  cardP1.update(config.player1UnitId);
  cardP2.update(config.player2UnitId);
  renderTerrain();
  renderBiome(true);
  updateSettingsBadge();

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      if (sceneTimer !== null) {
        window.clearTimeout(sceneTimer);
        sceneTimer = null;
      }
      const modal = settingsModal;
      settingsModal = null;
      if (modal) {
        try {
          modal.destroy();
        } catch (error) {
          console.error('[PvpLobby] settings modal destroy failed', error);
        }
      }
      for (const button of buttons) {
        try {
          button.destroy();
        } catch (error) {
          console.error('[PvpLobby] button destroy failed', error);
        }
      }
      buttons.length = 0;
      root.remove();
    },
  };
};
