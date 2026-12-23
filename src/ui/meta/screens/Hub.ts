// Главный экран «Живой Хаб» (S6a): анимированный фон биома, spotlight + sunburst,
// крупный интерактивный танк на подиуме, top bar с валютами/настройками,
// кнопка «В БОЙ» и слоты-контракты для S6b (центр) и S6c (профиль/колонки).

import {
  animateCountUp,
  cancelCurrencyFlies,
  clear,
  createButton3D,
  createCurrencyPill,
  el,
  formatNumber,
  icon,
  playCurrencyFly,
  tankSvg,
} from '../index';
import type { CurrencyKind, CurrencyPillHandle } from '../index';
import type { ScreenContext, ScreenHandle, ScreenMount } from '../../../meta/app/contracts';
import { getCampaignBiomeIndex, getTankConfig } from '../../../meta/config/index.ts';
import { getBattleModifiers } from '../../../meta/logic/progression.ts';
import type { GameProgress } from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';
import {
  mountBattleExtras,
  mountBoosterSlots,
  mountLevelSelector,
  mountTankInfo,
} from '../hub/CenterPanels';
import { mountProfileCard } from '../hub/ProfileCard';
import { mountSideColumns } from '../hub/SideColumns';
import '../hub/hub.css';

const HUB_TANK_SVG_WIDTH = 640;
const TANK_FIRE_ANIMATION_MS = 720;
const CURRENCY_COUNT_UP_MS = 650;
const FLY_ICON_COUNT_DEFAULT = 6;
const FLY_ICON_COUNT_MAX = 8;
const FLY_ICON_DELTA_STEP = 150;
const CURRENCY_KINDS: readonly CurrencyKind[] = ['coins', 'parts', 'gems'];

const CURRENCY_LABELS: Readonly<Record<CurrencyKind, { ru: string; en: string }>> = {
  coins: { ru: 'Монеты', en: 'Coins' },
  parts: { ru: 'Шестерёнки', en: 'Gears' },
  gems: { ru: 'Кристаллы', en: 'Gems' },
};

function getCurrencyLabel(kind: CurrencyKind): string {
  const label = CURRENCY_LABELS[kind];
  return tr(label.ru, label.en);
}

function normalizeCurrency(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function resolveFlyIconCount(delta: number): number {
  return Math.min(
    FLY_ICON_COUNT_MAX,
    FLY_ICON_COUNT_DEFAULT + Math.floor(delta / FLY_ICON_DELTA_STEP),
  );
}

interface ParticleSpec {
  x: number;
  size: number;
  delay: number;
  duration: number;
  drift: number;
}

// Детерминированный набор частиц пыли/искр (без Math.random — стабильная картинка).
const HUB_PARTICLES: readonly ParticleSpec[] = [
  { x: 6, size: 4, delay: 0, duration: 15, drift: 26 },
  { x: 14, size: 3, delay: 4, duration: 18, drift: -18 },
  { x: 23, size: 5, delay: 8, duration: 16, drift: 20 },
  { x: 32, size: 3, delay: 2, duration: 20, drift: -24 },
  { x: 41, size: 4, delay: 11, duration: 15, drift: 14 },
  { x: 52, size: 3, delay: 6, duration: 19, drift: -16 },
  { x: 61, size: 5, delay: 1, duration: 17, drift: 22 },
  { x: 70, size: 3, delay: 9, duration: 21, drift: -20 },
  { x: 78, size: 4, delay: 13, duration: 14, drift: 18 },
  { x: 87, size: 3, delay: 5, duration: 18, drift: -14 },
  { x: 93, size: 5, delay: 12, duration: 16, drift: 12 },
  { x: 48, size: 2, delay: 15, duration: 22, drift: 10 },
];

const FAR_HILLS_SVG = `
<svg viewBox="0 0 1200 240" preserveAspectRatio="none" aria-hidden="true" focusable="false">
  <path d="M0 196 C110 140 220 148 330 178 C430 132 520 118 640 160 C760 118 860 138 960 170 C1060 144 1140 148 1200 174 L1200 240 L0 240 Z"/>
</svg>`;

const NEAR_HILLS_SVG = `
<svg viewBox="0 0 1200 240" preserveAspectRatio="none" aria-hidden="true" focusable="false">
  <path d="M0 214 C90 184 170 180 250 200 C340 166 430 156 520 184 C610 206 700 204 790 180 C890 150 980 154 1080 184 C1130 196 1170 202 1200 200 L1200 240 L0 240 Z"/>
  <path d="M872 240 L872 196 L900 174 L962 174 L990 196 L990 240 Z"/>
  <rect x="918" y="132" width="5" height="46" rx="2.5"/>
  <path d="M924 134 L952 124 L948 142 L924 148 Z"/>
  <rect class="tt-hub__base-light" x="916" y="204" width="12" height="9" rx="1.5"/>
  <rect class="tt-hub__base-light" x="936" y="204" width="12" height="9" rx="1.5"/>
  <path d="M154 240 L154 200 L176 172 L212 172 L232 200 L232 240 Z"/>
  <rect x="190" y="140" width="4" height="36" rx="2"/>
  <rect x="188" y="134" width="8" height="8" rx="1"/>
  <path d="M236 200 L262 186 L262 240 L236 240 Z"/>
  <rect class="tt-hub__base-light" x="178" y="206" width="10" height="8" rx="1.5"/>
  <rect x="1040" y="186" width="44" height="30" rx="3"/>
  <path d="M1044 186 L1062 170 L1100 170 L1118 186 Z"/>
  <rect class="tt-hub__base-light" x="1052" y="196" width="9" height="8" rx="1.5"/>
</svg>`;

function resolveGoldenSkin(progress: GameProgress): boolean {
  try {
    return getBattleModifiers(progress).goldenSkin;
  } catch (error) {
    console.error('[Hub] getBattleModifiers failed', error);
    return false;
  }
}

function createBackgroundLayer(): HTMLElement {
  const clouds = [
    el('div', { className: 'tt-hub__clouds tt-hub__clouds--far' }),
    el('div', { className: 'tt-hub__clouds tt-hub__clouds--mid' }),
    el('div', { className: 'tt-hub__clouds tt-hub__clouds--near' }),
  ];

  const particles = el('div', { className: 'tt-hub__particles' });
  for (const spec of HUB_PARTICLES) {
    particles.append(
      el('span', {
        className: 'tt-hub__particle',
        style: {
          '--x': `${spec.x}%`,
          '--s': `${spec.size}px`,
          '--dur': `${spec.duration}s`,
          '--delay': `${-spec.delay}s`,
          '--drift': `${spec.drift}px`,
        },
      }),
    );
  }

  const farHills = el('div', {
    className: 'tt-hub__hills tt-hub__hills--far',
    html: FAR_HILLS_SVG,
  });
  const nearHills = el('div', {
    className: 'tt-hub__hills tt-hub__hills--near',
    html: NEAR_HILLS_SVG,
  });

  return el(
    'div',
    { className: 'tt-hub__bg', attrs: { 'aria-hidden': 'true' } },
    clouds,
    particles,
    farHills,
    nearHills,
  );
}

interface CurrencyControl {
  element: HTMLElement;
  pill: CurrencyPillHandle;
}

export const mount: ScreenMount = (container: HTMLElement, ctx: ScreenContext): ScreenHandle => {
  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let lastSoundMuted = ctx.store.getState().settings.soundMuted;
  let lastBiome = getCampaignBiomeIndex(lastProgress.currentCampaignLevel);
  let lastTankId = lastProgress.selectedTankId;
  let lastGoldenSkin = resolveGoldenSkin(lastProgress);
  let fireTimer: number | null = null;

  const currencyValues: Record<CurrencyKind, number> = {
    coins: normalizeCurrency(lastProgress.coins),
    parts: normalizeCurrency(lastProgress.parts),
    gems: normalizeCurrency(lastProgress.gems),
  };
  const countUpCancels: Record<CurrencyKind, (() => void) | null> = {
    coins: null,
    parts: null,
    gems: null,
  };

  const slotHandles: ScreenHandle[] = [];

  // --- Верхняя панель: слот профиля, настройки, валюты с «+» ----------------

  const profileSlot = el('div', {
    className: 'tt-hub__profile-slot',
    attrs: { 'data-hub-slot': 'profile' },
  });

  const settingsButton = el('button', {
    className: 'tt-hub__settings',
    attrs: {
      type: 'button',
      'aria-label': tr('Настройки', 'Settings'),
      title: tr('Настройки', 'Settings'),
    },
    onClick: () => {
      if (!destroyed) {
        ctx.openSettings();
      }
    },
  });
  settingsButton.append(icon('settings', 20));

  const soundButton = el('button', {
    className: 'tt-hub__sound',
    attrs: {
      type: 'button',
      'aria-label': tr('Выключить звук', 'Mute sound'),
      title: tr('Выключить звук', 'Mute sound'),
      'aria-pressed': String(lastSoundMuted),
    },
    onClick: () => {
      if (destroyed) {
        return;
      }
      const muted = ctx.store.getState().settings.soundMuted;
      ctx.store.updateSettings({ soundMuted: !muted });
    },
  });

  function renderSoundButton(muted: boolean): void {
    const label = muted
      ? tr('Включить звук', 'Unmute sound')
      : tr('Выключить звук', 'Mute sound');
    soundButton.setAttribute('aria-label', label);
    soundButton.title = label;
    soundButton.setAttribute('aria-pressed', String(muted));
    soundButton.classList.toggle('is-muted', muted);
    clear(soundButton);
    soundButton.append(icon(muted ? 'sound-off' : 'sound-on', 20));
  }

  renderSoundButton(lastSoundMuted);

  function createCurrencyControl(kind: CurrencyKind, initialValue: number): CurrencyControl {
    const pill = createCurrencyPill({ kind, value: initialValue });
    const label = getCurrencyLabel(kind);
    const plusButton = el('button', {
      className: 'tt-hub__plus',
      attrs: {
        type: 'button',
        'aria-label': tr(
          `Пополнить: ${label}. Открыть магазин`,
          `Top up: ${label}. Open the shop`,
        ),
        title: tr(
          `В магазин за ${label.toLowerCase()}`,
          `Go to the shop for ${label.toLowerCase()}`,
        ),
      },
      onClick: () => {
        if (!destroyed) {
          ctx.navigate('shop');
        }
      },
    });
    plusButton.append(icon('plus', 13));
    const element = el(
      'div',
      { className: `tt-hub__currency tt-hub__currency--${kind}` },
      pill.element,
      plusButton,
    );
    return { element, pill };
  }

  const coinsControl = createCurrencyControl('coins', lastProgress.coins);
  const partsControl = createCurrencyControl('parts', lastProgress.parts);
  const gemsControl = createCurrencyControl('gems', lastProgress.gems);
  const currencyControls: Readonly<Record<CurrencyKind, CurrencyControl>> = {
    coins: coinsControl,
    parts: partsControl,
    gems: gemsControl,
  };

  const topbar = el(
    'header',
    { className: 'tt-hub__topbar' },
    el('div', { className: 'tt-hub__topbar-left' }, profileSlot, soundButton, settingsButton),
    el(
      'div',
      { className: 'tt-hub__topbar-right' },
      coinsControl.element,
      partsControl.element,
      gemsControl.element,
    ),
  );

  // --- Центральная колонка: слоты S6b + сцена с танком -----------------------

  const tankInfoSlot = el('div', {
    className: 'tt-hub__tank-info-slot',
    attrs: { 'data-hub-slot': 'tank-info' },
  });
  const levelSlot = el('div', {
    className: 'tt-hub__level-slot',
    attrs: { 'data-hub-slot': 'level' },
  });
  const boostersSlot = el('div', {
    className: 'tt-hub__boosters-slot',
    attrs: { 'data-hub-slot': 'boosters' },
  });

  const spotlight = el('div', {
    className: 'tt-hub__spotlight',
    attrs: { 'aria-hidden': 'true' },
  });
  const rays = el('div', {
    className: 'tt-hub__rays',
    attrs: { 'aria-hidden': 'true' },
  });
  const tankIdle = el('span', { className: 'tt-hub__tank-idle' });
  const exhaust = el(
    'span',
    { className: 'tt-hub__exhaust', attrs: { 'aria-hidden': 'true' } },
    el('span', { className: 'tt-hub__puff' }),
    el('span', { className: 'tt-hub__puff' }),
    el('span', { className: 'tt-hub__puff' }),
  );
  const flash = el('span', {
    className: 'tt-hub__flash',
    attrs: { 'aria-hidden': 'true' },
  });
  const shotSmoke = el(
    'span',
    { className: 'tt-hub__shot-smoke', attrs: { 'aria-hidden': 'true' } },
    el('span', { className: 'tt-hub__shot-puff' }),
    el('span', { className: 'tt-hub__shot-puff' }),
    el('span', { className: 'tt-hub__shot-puff' }),
  );
  const tankRig = el(
    'span',
    { className: 'tt-hub__tank-rig' },
    exhaust,
    tankIdle,
    flash,
    shotSmoke,
  );
  const tankButton = el(
    'button',
    { className: 'tt-hub__tank-btn', attrs: { type: 'button' } },
    tankRig,
  );
  const podium = el('div', {
    className: 'tt-hub__podium',
    attrs: { 'aria-hidden': 'true' },
  });
  const hero = el('div', { className: 'tt-hub__hero' }, spotlight, rays, tankButton, podium);
  const stage = el('div', { className: 'tt-hub__stage' }, hero);

  const center = el(
    'main',
    { className: 'tt-hub__center' },
    tankInfoSlot,
    stage,
    levelSlot,
    boostersSlot,
  );

  // --- Боковые колонки (S6c) и блок боя --------------------------------------

  const leftColumn = el('aside', {
    className: 'tt-hub__left',
    attrs: { 'aria-label': tr('Активности и цели', 'Activities and goals') },
  });
  const rightSlot = el('div', {
    className: 'tt-hub__right-slot',
    attrs: { 'data-hub-slot': 'right' },
  });
  const battleExtrasSlot = el('div', {
    className: 'tt-hub__battle-extras-slot',
    attrs: { 'data-hub-slot': 'battle-extras' },
  });
  const battleButton = createButton3D({
    label: tr('В БОЙ', 'TO BATTLE'),
    scheme: 'green',
    size: 'lg',
    icon: 'play',
    className: 'tt-hub__battle-btn',
    onClick: () => {
      if (!destroyed) {
        ctx.startBattle();
      }
    },
  });
  const duelButton = el(
    'button',
    {
      className: 'tt-hub__duel-btn',
      attrs: {
        type: 'button',
        'aria-label': tr('Дуэль 1 на 1 с другом', 'Local 1v1 duel with a friend'),
        title: tr('Локальная дуэль 1v1', 'Local 1v1 duel'),
      },
      onClick: () => {
        if (!destroyed) {
          ctx.navigate('pvp');
        }
      },
    },
    el('span', {
      className: 'tt-hub__duel-icon',
      attrs: { 'aria-hidden': 'true' },
      html: `<svg viewBox="0 0 44 24" aria-hidden="true" focusable="false">
        <g fill="#60a5fa">
          <rect x="2" y="15" width="15" height="5.4" rx="1"/>
          <rect x="6" y="10.4" width="8" height="4.8" rx="1"/>
          <rect x="14" y="11.8" width="8" height="2.2" rx="0.6"/>
        </g>
        <rect x="4.4" y="16.4" width="4" height="2" rx="0.5" fill="#1d4ed8" opacity="0.8"/>
        <g fill="#f87171">
          <rect x="27" y="15" width="15" height="5.4" rx="1"/>
          <rect x="30" y="10.4" width="8" height="4.8" rx="1"/>
          <rect x="22" y="11.8" width="8" height="2.2" rx="0.6"/>
        </g>
        <rect x="35.6" y="16.4" width="4" height="2" rx="0.5" fill="#b91c1c" opacity="0.8"/>
        <path d="M22 5.4l2.2 2.6L22 10.6 19.8 8z" fill="#ffffff"/>
        <path d="M22 14.4l2.2 2.6L22 19.6 19.8 17z" fill="#ffffff"/>
      </svg>`,
    }),
    el('span', { className: 'tt-hub__duel-label', text: tr('ДУЭЛЬ 1v1', 'DUEL 1v1') }),
  );
  const battleBlock = el(
    'div',
    { className: 'tt-hub__battle' },
    battleExtrasSlot,
    duelButton,
    battleButton.element,
  );
  const rightColumn = el(
    'aside',
    {
      className: 'tt-hub__right',
      attrs: { 'aria-label': tr('Прокачка и магазин', 'Upgrades and shop') },
    },
    rightSlot,
    battleBlock,
  );

  const grid = el('div', { className: 'tt-hub__grid' }, leftColumn, center, rightColumn);
  const content = el('div', { className: 'tt-hub__content' }, grid);
  const background = createBackgroundLayer();
  const root = el(
    'div',
    { className: 'tt-screen tt-hub', attrs: { 'data-screen': 'hub' } },
    background,
    topbar,
    content,
  );
  root.dataset.biome = String(lastBiome);
  container.append(root);

  // --- Танк: отрисовка и клик-микроанимация ---------------------------------

  function renderTank(progress: GameProgress, golden: boolean): void {
    clear(tankIdle);
    tankIdle.append(
      tankSvg(progress.selectedTankId, { width: HUB_TANK_SVG_WIDTH, golden }),
    );
    const tankName = getTankConfig(progress.selectedTankId)?.name ?? tr('Танк', 'Tank');
    tankButton.setAttribute(
      'aria-label',
      tr(`${tankName}: нажмите, чтобы выстрелить`, `${tankName}: tap to fire`),
    );
    tankButton.title = tr(
      `${tankName} — нажмите для выстрела`,
      `${tankName} — tap to fire`,
    );
    tankButton.dataset.tank = progress.selectedTankId;
  }

  function handleTankClick(): void {
    if (destroyed) {
      return;
    }
    tankButton.classList.remove('is-firing');
    // Принудительный reflow перезапускает CSS-анимации при повторном клике.
    void tankButton.offsetWidth;
    tankButton.classList.add('is-firing');
    if (fireTimer !== null) {
      window.clearTimeout(fireTimer);
    }
    fireTimer = window.setTimeout(() => {
      fireTimer = null;
      tankButton.classList.remove('is-firing');
    }, TANK_FIRE_ANIMATION_MS);
  }

  tankButton.addEventListener('click', handleTankClick);
  renderTank(lastProgress, lastGoldenSkin);

  // --- Подписка на стор и слоты следующих спринтов ----------------------------

  function updateCurrency(kind: CurrencyKind, previous: number, next: number): void {
    const control = currencyControls[kind];
    const cancelPrevious = countUpCancels[kind];
    if (cancelPrevious) {
      cancelPrevious();
      countUpCancels[kind] = null;
    }
    if (next <= previous) {
      control.pill.setValue(next);
      return;
    }
    const delta = next - previous;
    const label = getCurrencyLabel(kind);
    // Итоговое значение для скринридера доступно сразу, число «накручивается» визуально.
    control.pill.element.setAttribute('aria-label', `${label}: ${formatNumber(next)}`);
    countUpCancels[kind] = animateCountUp(
      control.pill.valueElement,
      previous,
      next,
      CURRENCY_COUNT_UP_MS,
      formatNumber,
    );
    playCurrencyFly({
      kind,
      from: tankButton,
      to: control.element,
      count: resolveFlyIconCount(delta),
    });
  }

  function updateCurrencies(progress: GameProgress): void {
    const nextValues: Record<CurrencyKind, number> = {
      coins: normalizeCurrency(progress.coins),
      parts: normalizeCurrency(progress.parts),
      gems: normalizeCurrency(progress.gems),
    };
    for (const kind of CURRENCY_KINDS) {
      const previous = currencyValues[kind];
      const next = nextValues[kind];
      if (next !== previous) {
        updateCurrency(kind, previous, next);
        currencyValues[kind] = next;
      }
    }
  }

  function mountSlot(create: () => ScreenHandle): void {
    try {
      const handle = create();
      if (handle && typeof handle.destroy === 'function') {
        slotHandles.push(handle);
      }
    } catch (error) {
      console.error('[Hub] slot mount failed', error);
    }
  }

  // Контракты слотов: S6b (CenterPanels) и S6c (ProfileCard + SideColumns).
  mountSlot(() => mountProfileCard(profileSlot, ctx));
  mountSlot(() => mountTankInfo(tankInfoSlot, ctx));
  mountSlot(() => mountLevelSelector(levelSlot, ctx));
  mountSlot(() => mountBoosterSlots(boostersSlot, ctx));
  mountSlot(() => mountBattleExtras(battleExtrasSlot, ctx));
  mountSlot(() => mountSideColumns(leftColumn, rightSlot, ctx));

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed) {
      return;
    }
    if (state.settings.soundMuted !== lastSoundMuted) {
      lastSoundMuted = state.settings.soundMuted;
      renderSoundButton(lastSoundMuted);
    }
    const progress = state.progress;
    if (progress === lastProgress) {
      return;
    }
    lastProgress = progress;
    updateCurrencies(progress);

    const biome = getCampaignBiomeIndex(progress.currentCampaignLevel);
    if (biome !== lastBiome) {
      lastBiome = biome;
      root.dataset.biome = String(biome);
    }

    const golden = resolveGoldenSkin(progress);
    if (progress.selectedTankId !== lastTankId || golden !== lastGoldenSkin) {
      lastTankId = progress.selectedTankId;
      lastGoldenSkin = golden;
      renderTank(progress, golden);
    }
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      tankButton.removeEventListener('click', handleTankClick);
      if (fireTimer !== null) {
        window.clearTimeout(fireTimer);
        fireTimer = null;
      }
      for (const kind of CURRENCY_KINDS) {
        const cancel = countUpCancels[kind];
        if (cancel) {
          cancel();
          countUpCancels[kind] = null;
        }
      }
      cancelCurrencyFlies();
      for (let index = slotHandles.length - 1; index >= 0; index -= 1) {
        try {
          slotHandles[index]?.destroy();
        } catch (error) {
          console.error('[Hub] slot destroy failed', error);
        }
      }
      slotHandles.length = 0;
      coinsControl.pill.destroy();
      partsControl.pill.destroy();
      gemsControl.pill.destroy();
      battleButton.destroy();
      root.remove();
    },
  };
};
