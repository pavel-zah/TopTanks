// 2.5D-риг живого танка для Ангара: inline-SVG на requestAnimationFrame.
// Слои (data-layer + стабильные id, пока риг один на странице):
//   #shadow — тень на полу (следует за танком и «дышит» в фазе с корпусом);
//   .tt-rig__chassis — общая группа ходовой, корпуса, башни и ствола (езда, крен, подвеска);
//   #tracks — гусеницы и катки (катки крутятся CSS-анимацией синхронно с ходом);
//   #hull — корпус (покачивание подвески; контактная тень башни остаётся на корпусе);
//   #turret-back — задняя часть башни (тёмный силуэт, лёгкий противоход yaw);
//   #turret-front — передняя часть башни (yaw-сдвиг и сжатие по X вокруг вертикальной оси);
//   #barrel-pivot — ствол(ы) вокруг центра маски: подъём (pitch), перспектива, отдача.
// Клик/тап по танку — отдача ствола, дульная вспышка и лёгкое приседание корпуса.
// Стили интерактива (.tt-rig) лежат в HANGAR_CSS экрана Hangar.

import { tr } from '../i18n.ts';
import {
  buildTankLayers,
  getTankDisplayName,
  nextTankUid,
  resolveTankId,
} from './meta/tankSvg';
import type { TankLayerKey, TankRigGeometry } from './meta/tankSvg';
import { getSkinDef } from '../meta/lootConfig';
import type { SkinId, TankId } from '../meta/types';

const SVG_NS = 'http://www.w3.org/2000/svg';

// --- Параметры анимации рига (значения в единицах viewBox 160×96) ------------

// Общие часы покоя: все каналы кратны IDLE_CYCLE_MS, поэтому цикл бесшовный.
const IDLE_CYCLE_MS = 8000;

// Ход танка по подиуму: 2 прохода вперёд-назад за цикл (туда-обратно ~4 с).
const DRIVE_AMPLITUDE = 5.5;
const DRIVE_CYCLES = 2;
const CHASSIS_LEAN_DEG = 1.3;
const CHASSIS_PIVOT_X = 80;
const CHASSIS_PIVOT_Y = 88;
const CHASSIS_BOUNCE_AMPLITUDE = 0.55;
const CHASSIS_VIBRATION_AMPLITUDE = 0.3;

// Подвеска корпуса относительно гусениц: 3 «вдоха» за цикл (~2.67 с).
const HULL_BOB_AMPLITUDE = 1.1;
const HULL_BOB_CYCLES = 3;
const SHADOW_BREATH_SCALE = 0.035;
const SHADOW_BREATH_OPACITY = 0.05;
const SHADOW_CROUCH_SCALE = 0.012;
const SHADOW_DRIVE_FOLLOW = 0.9;

// Поворот башни вокруг вертикальной оси (yaw ±1): сдвиг передней/задней части и
// перспективное сжатие по X (на краях 0.91) вокруг центра башни.
const YAW_FRONT_SHIFT = 6.5;
const YAW_BACK_SHIFT = 2.8;
const TURRET_YAW_SQUASH = 0.09;
const TURRET_CENTER_X = 84;

// Подъём ствола: 2 плавных цикла за IDLE_CYCLE_MS, дуло всегда выше горизонтали
// (минимум ~0.5°, максимум ~16.6° вверх); в renderPose rotate(-pitch).
const PITCH_BASE_DEG = 8.5;
const PITCH_SWING_DEG = 8;
const PITCH_KICK_DEG = 2;

const RECOIL_DISTANCE = 10;
const RECOIL_KICK_MS = 60;
const RECOIL_RETURN_MS = 200;
const RECOIL_TOTAL_MS = RECOIL_KICK_MS + RECOIL_RETURN_MS;
const CROUCH_DEPTH = 2.2;
const MUZZLE_FLASH_MS = 110;

// --- Стихийные частицы -------------------------------------------------------
// Немного элементов (6–8 на танк), нет Math.random: детерминированные траектории.

interface CryoFlakeSpec {
  x: number;
  y: number;
  speed: number;
  amp: number;
  driftSpeed: number;
  phase: number;
  size: number;
  rot: number;
}

const CRYO_FLAKES: readonly CryoFlakeSpec[] = [
  { x: 26, y: 20, speed: 7.5, amp: 5, driftSpeed: 1.4, phase: 0.2, size: 1.15, rot: 18 },
  { x: 48, y: 58, speed: 9, amp: 4, driftSpeed: 1.1, phase: 1.7, size: 0.95, rot: -24 },
  { x: 70, y: 12, speed: 6.2, amp: 6, driftSpeed: 1.6, phase: 3.1, size: 1.3, rot: 14 },
  { x: 98, y: 44, speed: 8.4, amp: 4.5, driftSpeed: 1.25, phase: 4.4, size: 1, rot: -16 },
  { x: 122, y: 24, speed: 7, amp: 5.5, driftSpeed: 1.5, phase: 5.2, size: 1.2, rot: 22 },
  { x: 140, y: 62, speed: 9.4, amp: 3.5, driftSpeed: 1.05, phase: 2.6, size: 0.9, rot: -20 },
];

const CRYO_MISTS = [
  { x: 44, rise: 26, life: 4.6, phase: 0.1, size: 9 },
  { x: 116, rise: 24, life: 5.4, phase: 0.55, size: 11 },
] as const;

interface EmberSpec {
  x: number;
  baseY: number;
  drift: number;
  rise: number;
  life: number;
  phase: number;
  size: number;
  color: string;
}

const INFERNO_EMBERS: readonly EmberSpec[] = [
  { x: 30, baseY: 50, drift: 7, rise: 34, life: 1.9, phase: 0, size: 1.25, color: '#fde047' },
  { x: 46, baseY: 44, drift: 5, rise: 38, life: 2.3, phase: 0.35, size: 1, color: '#fb923c' },
  { x: 64, baseY: 48, drift: 8, rise: 36, life: 1.7, phase: 0.6, size: 1.35, color: '#fde047' },
  { x: 78, baseY: 42, drift: 6, rise: 40, life: 2.1, phase: 0.15, size: 0.95, color: '#f87171' },
  { x: 96, baseY: 46, drift: 7, rise: 35, life: 1.8, phase: 0.8, size: 1.15, color: '#fb923c' },
  { x: 112, baseY: 40, drift: 5, rise: 42, life: 2.4, phase: 0.5, size: 1.05, color: '#fde047' },
  { x: 124, baseY: 50, drift: 8, rise: 34, life: 2, phase: 0.25, size: 1.2, color: '#f87171' },
  { x: 138, baseY: 46, drift: 6, rise: 37, life: 1.65, phase: 0.7, size: 0.9, color: '#fbbf24' },
];

interface BoltSpec {
  path: string;
  period: number;
  /** Задержка до первой вспышки, с. */
  firstDelay: number;
  duration: number;
}

// Редкие разряды Грозы: вспышка только в каждом втором цикле (раз в ~7–9 с).
const GROZA_BOLTS: readonly BoltSpec[] = [
  {
    path: 'M134 4 L129 11 L133 13 L126 19 L131 22 L125 27',
    period: 3.4,
    firstDelay: 0.6,
    duration: 0.16,
  },
  {
    path: 'M146 38 L141 43 L144 46 L138 50 L141 55',
    period: 4.6,
    firstDelay: 2,
    duration: 0.14,
  },
];

type FxKind = 'none' | 'cryo' | 'inferno' | 'groza';

// --- Публичный API -----------------------------------------------------------

export interface TankDisplayRigOptions {
  tankId: string;
  golden?: boolean;
  skin?: SkinId;
}

export interface TankDisplayRigHandle {
  /** Корневой inline-SVG рига. */
  readonly element: SVGElement;
  setTank(tankId: string, golden?: boolean): void;
  setGolden(golden: boolean): void;
  setSkin(skin: SkinId): void;
  /** Запустить выстрел программно (клик по танку делает то же самое). */
  triggerShot(): void;
  /** Останавливает rAF, снимает слушатели и убирает SVG из DOM. */
  destroy(): void;
}

// --- Вспомогательные функции -------------------------------------------------

function fmt(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeSkin(value: SkinId | undefined, golden = false): SkinId {
  if (value === 'default' || value === 'camo' || value === 'neon' || value === 'golden') {
    return value;
  }
  return golden ? 'golden' : 'default';
}

// Кэш последних записанных атрибутов: не трогаем DOM, если значение округлилось
// до того же (меньше мутаций SVG — анимация легче для слабых устройств).
type AttrCache = WeakMap<Element, Map<string, string>>;

function setCachedAttr(cache: AttrCache, el: Element, name: string, value: string): void {
  let attrs = cache.get(el);
  if (!attrs) {
    attrs = new Map();
    cache.set(el, attrs);
  }
  if (attrs.get(name) === value) {
    return;
  }
  attrs.set(name, value);
  el.setAttribute(name, value);
}

function removeCachedAttr(cache: AttrCache, el: Element, name: string): void {
  cache.get(el)?.delete(name);
  el.removeAttribute(name);
}

function buildCryoFxMarkup(): string {
  const flakes = CRYO_FLAKES.map(
    () =>
      `<g class="tt-rig__flake" opacity="0"><path d="M0 -2.6V2.6M-2.25 -1.3L2.25 1.3M-2.25 1.3L2.25 -1.3" fill="none" stroke="#e0f2fe" stroke-width="0.62" stroke-linecap="round"/><circle r="0.72" fill="#ffffff"/></g>`,
  ).join('');
  const mists = CRYO_MISTS.map(
    () => `<circle class="tt-rig__mist" r="1" fill="#bae6fd" opacity="0"/>`,
  ).join('');
  return `<g class="tt-rig__fx tt-rig__fx--cryo" data-fx="cryo" aria-hidden="true" pointer-events="none">${mists}${flakes}</g>`;
}

function buildInfernoFxMarkup(): string {
  const embers = INFERNO_EMBERS.map(
    (spec) => `<circle class="tt-rig__ember" r="1.25" fill="${spec.color}" opacity="0"/>`,
  ).join('');
  return `<g class="tt-rig__fx tt-rig__fx--inferno" data-fx="inferno" aria-hidden="true" pointer-events="none">${embers}</g>`;
}

function buildGrozaFxMarkup(): string {
  const bolts = GROZA_BOLTS.map(
    (spec) =>
      `<g class="tt-rig__bolt" opacity="0"><path d="${spec.path}" fill="none" stroke="#a855f7" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" opacity="0.55"/><path d="${spec.path}" fill="none" stroke="#f5f3ff" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  ).join('');
  return `<g class="tt-rig__fx tt-rig__fx--groza" data-fx="groza" aria-hidden="true" pointer-events="none">${bolts}</g>`;
}

function buildFxMarkup(tankId: TankId): { kind: FxKind; markup: string } {
  switch (tankId) {
    case 'cryo':
      return { kind: 'cryo', markup: buildCryoFxMarkup() };
    case 'inferno':
      return { kind: 'inferno', markup: buildInfernoFxMarkup() };
    case 'groza':
      return { kind: 'groza', markup: buildGrozaFxMarkup() };
    default:
      return { kind: 'none', markup: '' };
  }
}

function updateCryoFx(
  flakes: readonly SVGGElement[],
  mists: readonly SVGCircleElement[],
  tSec: number,
): void {
  for (let i = 0; i < flakes.length; i += 1) {
    const el = flakes[i];
    const spec = CRYO_FLAKES[i];
    if (!el || !spec) {
      continue;
    }
    const y = 6 + ((spec.y + tSec * spec.speed) % 76);
    const p = (y - 6) / 76;
    const x = spec.x + Math.sin(tSec * spec.driftSpeed + spec.phase) * spec.amp;
    const rot = (spec.rot * tSec + spec.phase * 57.3) % 360;
    el.setAttribute('transform', `translate(${fmt(x)} ${fmt(y)}) rotate(${fmt(rot)}) scale(${fmt(spec.size)})`);
    el.setAttribute('opacity', fmt(Math.sin(Math.PI * p) * 0.9));
  }
  for (let i = 0; i < mists.length; i += 1) {
    const el = mists[i];
    const spec = CRYO_MISTS[i];
    if (!el || !spec) {
      continue;
    }
    const prog = ((tSec / spec.life + spec.phase) % 1 + 1) % 1;
    const x = spec.x + Math.sin(tSec * 0.7 + spec.phase * 6.28) * 6;
    const y = 76 - prog * spec.rise;
    const scale = spec.size * (0.8 + prog * 0.5);
    el.setAttribute('transform', `translate(${fmt(x)} ${fmt(y)}) scale(${fmt(scale)})`);
    el.setAttribute('opacity', fmt(Math.sin(Math.PI * prog) * 0.11));
  }
}

function updateInfernoFx(embers: readonly SVGCircleElement[], tSec: number): void {
  for (let i = 0; i < embers.length; i += 1) {
    const el = embers[i];
    const spec = INFERNO_EMBERS[i];
    if (!el || !spec) {
      continue;
    }
    const prog = ((tSec / spec.life + spec.phase) % 1 + 1) % 1;
    const y = spec.baseY - prog * spec.rise;
    const sway = Math.sin(prog * Math.PI * 2 + spec.phase * 6.28) * spec.drift * (0.35 + prog * 0.65);
    const scale = spec.size * (1 - 0.55 * prog);
    el.setAttribute('transform', `translate(${fmt(spec.x + sway)} ${fmt(y)}) scale(${fmt(scale)})`);
    el.setAttribute('opacity', fmt(Math.sin(Math.PI * prog) * 0.95));
  }
}

function updateGrozaFx(bolts: readonly SVGGElement[], tSec: number): void {
  for (let i = 0; i < bolts.length; i += 1) {
    const el = bolts[i];
    const spec = GROZA_BOLTS[i];
    if (!el || !spec) {
      continue;
    }
    const shifted = tSec - spec.firstDelay;
    const cycle = Math.floor(shifted / spec.period);
    const local = shifted - cycle * spec.period;
    const visible = local < spec.duration && cycle >= 0 && cycle % 2 === 0;
    if (!visible) {
      if (el.getAttribute('opacity') !== '0') {
        el.setAttribute('opacity', '0');
      }
      continue;
    }
    const u = local / spec.duration;
    const pulse = u < 0.3 ? 1 : u < 0.5 ? 0.25 : u < 0.75 ? 0.95 : 0.4;
    const dx = Math.sin(cycle * 12.9898 + i * 4.1) * 1.6;
    const dy = Math.cos(cycle * 7.233 + i * 2.7) * 1.2;
    el.setAttribute('transform', `translate(${fmt(dx)} ${fmt(dy)})`);
    el.setAttribute('opacity', fmt(pulse));
  }
}

// --- Фабрика рига -------------------------------------------------------------

const LAYER_IDS: Readonly<Record<TankLayerKey, string>> = {
  shadow: 'shadow',
  tracks: 'tracks',
  hull: 'hull',
  turretBack: 'turret-back',
  turretFront: 'turret-front',
  barrel: 'barrel-pivot',
};

interface RigRefs {
  shadow: SVGGElement;
  chassis: SVGGElement;
  tracks: SVGGElement;
  hull: SVGGElement;
  turretBack: SVGGElement;
  turretFront: SVGGElement;
  barrel: SVGGElement;
  muzzle: SVGGElement | null;
  fx: SVGGElement | null;
}

const EMPTY_GEOMETRY: TankRigGeometry = {
  pivot: { x: 0, y: 0 },
  shadow: { x: 0, y: 0 },
  muzzle: { x: 0, y: 0 },
  barrelOverTurret: false,
};

/**
 * Создаёт 2.5D-риг танка (SVG-элемент) без монтирования в DOM.
 * Вызывающий обязан вызвать destroy() при удалении рига.
 */
export function createTankDisplayRig(options: TankDisplayRigOptions): TankDisplayRigHandle {
  let tankId: TankId = resolveTankId(options.tankId);
  let skin: SkinId = normalizeSkin(options.skin, options.golden === true);
  let geometry: TankRigGeometry = EMPTY_GEOMETRY;
  let refs: RigRefs | null = null;
  let fxKind: FxKind = 'none';
  let flakes: SVGGElement[] = [];
  let mists: SVGCircleElement[] = [];
  let embers: SVGCircleElement[] = [];
  let bolts: SVGGElement[] = [];

  let destroyed = false;
  let reducedMotion = false;
  let rafId: number | null = null;
  let startTime = 0;
  let recoilStart: number | null = null;
  let flashStart: number | null = null;
  let muzzleVisible = false;
  let manualFlashTimer: number | null = null;
  let motionQuery: MediaQueryList | null = null;
  let attrCache: AttrCache = new WeakMap();

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 160 96');
  svg.setAttribute('width', '160');
  svg.setAttribute('height', '96');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', getTankDisplayName(tankId));
  svg.setAttribute('data-rig', 'tank');
  svg.setAttribute('class', 'tt-tank-svg tt-rig');

  function clearManualFlashTimer(): void {
    if (manualFlashTimer !== null) {
      window.clearTimeout(manualFlashTimer);
      manualFlashTimer = null;
    }
  }

  function setMuzzlePose(opacity: number, scale: number): void {
    const muzzle = refs?.muzzle;
    if (!muzzle) {
      return;
    }
    muzzleVisible = opacity > 0;
    setCachedAttr(attrCache, muzzle, 'opacity', fmt(opacity));
    setCachedAttr(
      attrCache,
      muzzle,
      'transform',
      `translate(${fmt(geometry.muzzle.x)} ${fmt(geometry.muzzle.y)}) scale(${fmt(scale)})`,
    );
  }

  function applyStaticPose(): void {
    if (!refs) {
      return;
    }
    attrCache = new WeakMap();
    removeCachedAttr(attrCache, refs.shadow, 'transform');
    removeCachedAttr(attrCache, refs.shadow, 'opacity');
    removeCachedAttr(attrCache, refs.chassis, 'transform');
    removeCachedAttr(attrCache, refs.tracks, 'transform');
    removeCachedAttr(attrCache, refs.hull, 'transform');
    removeCachedAttr(attrCache, refs.turretBack, 'transform');
    removeCachedAttr(attrCache, refs.turretFront, 'transform');
    removeCachedAttr(attrCache, refs.barrel, 'transform');
    setMuzzlePose(0, 1);
    refs.fx?.setAttribute('display', 'none');
  }

  function renderPose(now: number): void {
    if (!refs) {
      return;
    }
    const elapsed = now - startTime;
    const tSec = elapsed / 1000;
    const phase = ((elapsed % IDLE_CYCLE_MS) / IDLE_CYCLE_MS) * Math.PI * 2;

    // Общие каналы покоя: непрерывные синусоиды без пауз — движение не «замирает».
    const yaw = Math.sin(phase);
    const turretScale = 1 - TURRET_YAW_SQUASH * yaw * yaw;
    const driveWave = Math.sin(phase * DRIVE_CYCLES);
    const driveX = driveWave * DRIVE_AMPLITUDE;
    const chassisBounce =
      Math.sin(phase * 4) * CHASSIS_BOUNCE_AMPLITUDE +
      Math.sin(phase * 6) * CHASSIS_VIBRATION_AMPLITUDE;
    const leanDeg = -driveWave * CHASSIS_LEAN_DEG;
    const bobWave = Math.sin(phase * HULL_BOB_CYCLES);
    const pitch =
      PITCH_BASE_DEG -
      PITCH_SWING_DEG * Math.cos(phase * 2) +
      PITCH_KICK_DEG * Math.sin(phase * 2);

    // Отдача и приседание: резкий удар за 60 мс, плавный возврат за 200 мс.
    let recoil = 0;
    let crouch = 0;
    if (recoilStart !== null) {
      const since = now - recoilStart;
      if (since >= RECOIL_TOTAL_MS) {
        recoilStart = null;
      } else if (since >= 0) {
        const kick =
          since <= RECOIL_KICK_MS
            ? 1 - Math.pow(1 - since / RECOIL_KICK_MS, 2)
            : Math.pow(1 - (since - RECOIL_KICK_MS) / RECOIL_RETURN_MS, 2);
        recoil = RECOIL_DISTANCE * kick;
        crouch = CROUCH_DEPTH * kick;
      }
    }

    // Дульная вспышка живёт ~110 мс, суммируется с текущей позой ствола.
    let flashOpacity = 0;
    let flashScale = 1;
    if (flashStart !== null) {
      const since = now - flashStart;
      if (since >= MUZZLE_FLASH_MS) {
        flashStart = null;
      } else if (since >= 0) {
        const k = since / MUZZLE_FLASH_MS;
        flashOpacity = k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4);
        flashScale = 0.82 + 0.42 * Math.sin(Math.PI * Math.min(1, k * 1.15));
      }
    }

    const hullY = bobWave * HULL_BOB_AMPLITUDE + crouch;

    // Тень на полу: следует за ходом танка (чуть отставая) и дышит в фазе с корпусом.
    const shadowScale = 1 + bobWave * SHADOW_BREATH_SCALE + crouch * SHADOW_CROUCH_SCALE;
    const shadowOpacity = clamp(0.95 + bobWave * SHADOW_BREATH_OPACITY, 0.9, 1);
    const sx = geometry.shadow.x + driveX * SHADOW_DRIVE_FOLLOW;
    const sy = geometry.shadow.y;
    setCachedAttr(
      attrCache,
      refs.shadow,
      'transform',
      `translate(${fmt(sx)} ${fmt(sy)}) scale(${fmt(shadowScale)}) translate(${fmt(-sx)} ${fmt(-sy)})`,
    );
    setCachedAttr(attrCache, refs.shadow, 'opacity', fmt(shadowOpacity));

    // Ходовая, корпус, башня и ствол едут одним блоком; катки крутятся синхронно с ходом.
    setCachedAttr(
      attrCache,
      refs.chassis,
      'transform',
      `translate(${fmt(driveX)} ${fmt(chassisBounce)}) rotate(${fmt(leanDeg)} ${fmt(CHASSIS_PIVOT_X)} ${fmt(CHASSIS_PIVOT_Y)})`,
    );

    // Корпус качается на подвеске; башня и ствол едут вместе с ним.
    setCachedAttr(attrCache, refs.hull, 'transform', `translate(0 ${fmt(hullY)})`);

    // Башня поворачивается вокруг вертикальной оси: перед/зад расходятся по X,
    // а ширина сжимается по перспективе (контактная тень осталась в слое корпуса).
    const frontShift = yaw * YAW_FRONT_SHIFT;
    const backShift = -yaw * YAW_BACK_SHIFT;
    const squashShift = (1 - turretScale) * TURRET_CENTER_X;
    setCachedAttr(
      attrCache,
      refs.turretBack,
      'transform',
      `translate(${fmt(backShift + squashShift)} ${fmt(hullY)}) scale(${fmt(turretScale)} 1)`,
    );
    setCachedAttr(
      attrCache,
      refs.turretFront,
      'transform',
      `translate(${fmt(frontShift + squashShift)} ${fmt(hullY)}) scale(${fmt(turretScale)} 1)`,
    );

    // Ствол крепится к маске башни: учитываем сдвиг и сжатие башни, затем подъём,
    // перспективу и отдачу вокруг центра маски.
    const px = geometry.pivot.x;
    const py = geometry.pivot.y;
    const barrelShift = frontShift - (1 - turretScale) * (px - TURRET_CENTER_X);
    setCachedAttr(
      attrCache,
      refs.barrel,
      'transform',
      `translate(${fmt(barrelShift)} ${fmt(hullY)}) translate(${fmt(px)} ${fmt(py)}) rotate(${fmt(-pitch)}) scale(${fmt(turretScale)} 1) translate(${fmt(-recoil)} 0) translate(${fmt(-px)} ${fmt(-py)})`,
    );

    if (refs.muzzle) {
      if (flashOpacity > 0 || muzzleVisible) {
        setMuzzlePose(flashOpacity, flashScale);
      }
    }

    if (fxKind === 'cryo') {
      updateCryoFx(flakes, mists, tSec);
    } else if (fxKind === 'inferno') {
      updateInfernoFx(embers, tSec);
    } else if (fxKind === 'groza') {
      updateGrozaFx(bolts, tSec);
    }
  }

  function allocateLayerIds(uid: string): Record<TankLayerKey, string> {
    const ids = {} as Record<TankLayerKey, string>;
    for (const key of Object.keys(LAYER_IDS) as TankLayerKey[]) {
      const base = LAYER_IDS[key];
      // Если базовый id уже занят другим ригом на странице — суффикс уникальности.
      ids[key] = document.getElementById(base) === null ? base : `${base}-${uid}`;
    }
    return ids;
  }

  function requireLayer(key: TankLayerKey): SVGGElement {
    const el = svg.querySelector<SVGGElement>(`[data-layer="${LAYER_IDS[key]}"]`);
    if (!el) {
      throw new Error(`TankDisplayRig: не найден слой ${LAYER_IDS[key]}`);
    }
    return el;
  }

  function buildMarkup(uid: string, ids: Record<TankLayerKey, string>): string {
    const set = buildTankLayers(tankId, skin, uid, { muzzleFlash: true });
    geometry = set.geometry;
    const fx = buildFxMarkup(tankId);
    fxKind = fx.kind;
    const order: readonly TankLayerKey[] = set.geometry.barrelOverTurret
      ? ['shadow', 'tracks', 'hull', 'turretBack', 'turretFront', 'barrel']
      : ['shadow', 'tracks', 'hull', 'turretBack', 'barrel', 'turretFront'];
    // Тень остаётся на полу, остальные слои едут одним блоком .tt-rig__chassis.
    const shadowLayer =
      '<g id="' +
      ids.shadow +
      '" data-layer="' +
      LAYER_IDS.shadow +
      '" class="tt-rig__layer tt-rig__layer--' +
      LAYER_IDS.shadow +
      '">' +
      set.layers.shadow +
      '</g>';
    const chassisHtml = order
      .filter((key) => key !== 'shadow')
      .map((key) => {
        const layerName = LAYER_IDS[key];
        return `<g id="${ids[key]}" data-layer="${layerName}" class="tt-rig__layer tt-rig__layer--${layerName}">${set.layers[key]}</g>`;
      })
      .join('');
    const skinName = skin !== 'default' ? getSkinDef(skin)?.name : undefined;
    const title = `${getTankDisplayName(tankId)}${skinName ? ` (${skinName})` : ''}${tr(' — нажмите, чтобы выстрелить', ' — tap to fire')}`;
    const sparkles = set.sparkles
      ? `<g class="tt-rig__sparkles" aria-hidden="true" pointer-events="none">${set.sparkles}</g>`
      : '';
    return (
      `<title>${escapeXml(title)}</title>` +
      `<rect class="tt-rig__hit" x="0" y="0" width="160" height="96" fill="none" pointer-events="all"/>` +
      `${set.defs}${shadowLayer}<g class="tt-rig__chassis">${chassisHtml}${sparkles}${fx.markup}</g>`
    );
  }

  function rebuild(resetClock: boolean): void {
    clearManualFlashTimer();
    // Чистим старые слои до проверки id, чтобы пересоздание не считало свои же id чужими.
    while (svg.firstChild) {
      svg.removeChild(svg.firstChild);
    }
    tankId = resolveTankId(tankId);
    const uid = nextTankUid();
    const ids = allocateLayerIds(uid);
    const markup = buildMarkup(uid, ids);
    svg.setAttribute(
      'class',
      `tt-tank-svg tt-rig tt-rig--${tankId} tt-rig--skin-${skin}`,
    );
    const skinName = skin !== 'default' ? getSkinDef(skin)?.name : undefined;
    svg.setAttribute(
      'aria-label',
      `${getTankDisplayName(tankId)}${skinName ? ` (${skinName})` : ''}`,
    );
    svg.setAttribute('data-tank', tankId);
    svg.setAttribute('data-skin', skin);
    if (skin === 'golden') {
      svg.setAttribute('data-golden', 'true');
    } else {
      svg.removeAttribute('data-golden');
    }
    svg.innerHTML = markup;
    const chassisEl = svg.querySelector<SVGGElement>('.tt-rig__chassis');
    if (!chassisEl) {
      throw new Error('TankDisplayRig: не найдена группа .tt-rig__chassis');
    }
    refs = {
      shadow: requireLayer('shadow'),
      chassis: chassisEl,
      tracks: requireLayer('tracks'),
      hull: requireLayer('hull'),
      turretBack: requireLayer('turretBack'),
      turretFront: requireLayer('turretFront'),
      barrel: requireLayer('barrel'),
      muzzle: svg.querySelector<SVGGElement>('.tt-rig__muzzle'),
      fx: svg.querySelector<SVGGElement>('.tt-rig__fx'),
    };
    attrCache = new WeakMap();
    flakes = Array.from(svg.querySelectorAll<SVGGElement>('.tt-rig__flake'));
    mists = Array.from(svg.querySelectorAll<SVGCircleElement>('.tt-rig__mist'));
    embers = Array.from(svg.querySelectorAll<SVGCircleElement>('.tt-rig__ember'));
    bolts = Array.from(svg.querySelectorAll<SVGGElement>('.tt-rig__bolt'));
    recoilStart = null;
    flashStart = null;
    muzzleVisible = false;
    if (resetClock) {
      startTime = performance.now();
    }
    if (reducedMotion) {
      applyStaticPose();
    } else {
      refs.fx?.removeAttribute('display');
      renderPose(performance.now());
    }
  }

  function stopLoop(): void {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function tick(now: number): void {
    rafId = null;
    if (destroyed) {
      return;
    }
    if (reducedMotion) {
      applyStaticPose();
      return;
    }
    // Скрытая вкладка не тратит кадры на пересчёт позы.
    if (!document.hidden) {
      renderPose(now);
    }
    rafId = requestAnimationFrame(tick);
  }

  function startLoop(): void {
    if (destroyed || reducedMotion || rafId !== null) {
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  function triggerReducedShot(): void {
    clearManualFlashTimer();
    setMuzzlePose(1, 1.12);
    manualFlashTimer = window.setTimeout(() => {
      manualFlashTimer = null;
      if (destroyed) {
        return;
      }
      setMuzzlePose(0, 1);
    }, MUZZLE_FLASH_MS);
  }

  function triggerShot(): void {
    if (destroyed || !refs) {
      return;
    }
    if (reducedMotion) {
      triggerReducedShot();
      return;
    }
    const now = performance.now();
    recoilStart = now;
    flashStart = now;
    startLoop();
  }

  function handlePointerDown(event: PointerEvent): void {
    if (destroyed) {
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    // Не даём выделять текст/перетаскивать SVG при выстреле (мышь и тач).
    if (event.cancelable) {
      event.preventDefault();
    }
    triggerShot();
  }

  function handleMotionChange(): void {
    if (destroyed) {
      return;
    }
    reducedMotion = motionQuery?.matches ?? false;
    if (reducedMotion) {
      stopLoop();
      clearManualFlashTimer();
      recoilStart = null;
      flashStart = null;
      applyStaticPose();
      return;
    }
    refs?.fx?.removeAttribute('display');
    setMuzzlePose(0, 1);
    startTime = performance.now();
    startLoop();
  }

  if (typeof window.matchMedia === 'function') {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = motionQuery.matches;
  }

  rebuild(true);
  svg.addEventListener('pointerdown', handlePointerDown);
  motionQuery?.addEventListener('change', handleMotionChange);
  if (!reducedMotion) {
    startLoop();
  }

  return {
    element: svg,
    setTank(nextTankId: string, nextGolden?: boolean): void {
      if (destroyed) {
        return;
      }
      const resolved = resolveTankId(nextTankId);
      const nextSkin =
        nextGolden === undefined ? skin : nextGolden ? 'golden' : 'default';
      if (resolved === tankId && nextSkin === skin) {
        return;
      }
      tankId = resolved;
      skin = nextSkin;
      rebuild(true);
      if (!reducedMotion) {
        startLoop();
      }
    },
    setGolden(nextGolden: boolean): void {
      if (destroyed) {
        return;
      }
      const nextSkin: SkinId =
        nextGolden === true ? 'golden' : skin === 'golden' ? 'default' : skin;
      if (nextSkin === skin) {
        return;
      }
      skin = nextSkin;
      rebuild(true);
      if (!reducedMotion) {
        startLoop();
      }
    },
    setSkin(nextSkinId: SkinId): void {
      if (destroyed) {
        return;
      }
      const nextSkin = normalizeSkin(nextSkinId);
      if (nextSkin === skin) {
        return;
      }
      skin = nextSkin;
      rebuild(true);
      if (!reducedMotion) {
        startLoop();
      }
    },
    triggerShot,
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      stopLoop();
      clearManualFlashTimer();
      svg.removeEventListener('pointerdown', handlePointerDown);
      motionQuery?.removeEventListener('change', handleMotionChange);
      motionQuery = null;
      refs = null;
      flakes = [];
      mists = [];
      embers = [];
      bolts = [];
      svg.remove();
    },
  };
}

/** Создаёт риг и сразу монтирует его в host (например, .tt-hangar__tank-float). */
export function mountTankDisplayRig(
  host: HTMLElement,
  options: TankDisplayRigOptions,
): TankDisplayRigHandle {
  const handle = createTankDisplayRig(options);
  host.append(handle.element);
  return handle;
}
