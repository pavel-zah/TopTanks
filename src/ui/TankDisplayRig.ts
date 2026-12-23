// 2.5D-риг живого танка для Ангара: пятислойный inline-SVG на requestAnimationFrame.
// Слои (data-layer + стабильные id, пока риг один на странице):
//   #shadow — тень на полу (дышит в противофазе корпусу);
//   #tracks — гусеницы и катки (неподвижная база);
//   #hull — корпус (покачивание ±1.8px, период 2.2s — холостой ход двигателя);
//   #turret-back — задняя часть башни (тёмный силуэт + контактная тень, параллакс -yaw*6px);
//   #turret-front — передняя часть башни (+yaw*10px);
//   #barrel-pivot — ствол(ы) вокруг центра маски: pitch, перспективное сжатие, отдача.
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
import type { TankId } from '../meta/types';

const SVG_NS = 'http://www.w3.org/2000/svg';

// --- Параметры анимации рига (значения в единицах viewBox 160×96) ------------

const HULL_BOB_AMPLITUDE = 1.8;
const HULL_BOB_PERIOD_MS = 2200;
const SHADOW_BREATH_SCALE = 0.045;
const SHADOW_BREATH_OPACITY = 0.1;
const SHADOW_CROUCH_SCALE = 0.012;
const YAW_FRONT_SHIFT = 10;
const YAW_BACK_SHIFT = 6;
const BARREL_PERSPECTIVE_MIN = 0.8;
const BARREL_PERSPECTIVE_RANGE = 0.2;
const RECOIL_DISTANCE = 10;
const RECOIL_KICK_MS = 60;
const RECOIL_RETURN_MS = 200;
const RECOIL_TOTAL_MS = RECOIL_KICK_MS + RECOIL_RETURN_MS;
const CROUCH_DEPTH = 2.2;
const MUZZLE_FLASH_MS = 110;

interface TimelineKey {
  /** Время ключа от начала цикла, мс. */
  t: number;
  value: number;
}

// Цикл осмотра башней: yaw от -1 до +1 с паузами в крайних точках и в нуле.
const YAW_CYCLE_MS = 7300;
const YAW_KEYS: readonly TimelineKey[] = [
  { t: 0, value: 0 },
  { t: 900, value: 0 },
  { t: 2400, value: 1 },
  { t: 3200, value: 1 },
  { t: 4800, value: -1 },
  { t: 5600, value: -1 },
  { t: 7300, value: 0 },
];

// Независимый цикл наклона ствола: pitch от -6° до +14° (период не кратен yaw).
const PITCH_CYCLE_MS = 5600;
const PITCH_PHASE_OFFSET_MS = 1700;
const PITCH_KEYS: readonly TimelineKey[] = [
  { t: 0, value: -6 },
  { t: 800, value: -6 },
  { t: 2100, value: 14 },
  { t: 2800, value: 14 },
  { t: 4000, value: 2 },
  { t: 4600, value: 2 },
  { t: 5600, value: -6 },
];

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
}

export interface TankDisplayRigHandle {
  /** Корневой inline-SVG рига. */
  readonly element: SVGElement;
  setTank(tankId: string, golden?: boolean): void;
  setGolden(golden: boolean): void;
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

// Плавная выборка значения из таймлайна с паузами: между ключами — smoothstep.
function sampleTimeline(elapsedMs: number, durationMs: number, keys: readonly TimelineKey[]): number {
  if (durationMs <= 0 || keys.length === 0) {
    return 0;
  }
  const t = ((elapsedMs % durationMs) + durationMs) % durationMs;
  for (let i = 1; i < keys.length; i += 1) {
    const prev = keys[i - 1];
    const next = keys[i];
    if (prev && next && t <= next.t) {
      const span = next.t - prev.t;
      if (span <= 0) {
        return next.value;
      }
      const u = clamp((t - prev.t) / span, 0, 1);
      const eased = u * u * (3 - 2 * u);
      return prev.value + (next.value - prev.value) * eased;
    }
  }
  return keys[keys.length - 1]?.value ?? 0;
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
  let golden = options.golden === true;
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
    muzzle.setAttribute('opacity', fmt(opacity));
    muzzle.setAttribute(
      'transform',
      `translate(${fmt(geometry.muzzle.x)} ${fmt(geometry.muzzle.y)}) scale(${fmt(scale)})`,
    );
  }

  function applyStaticPose(): void {
    if (!refs) {
      return;
    }
    refs.shadow.removeAttribute('transform');
    refs.shadow.removeAttribute('opacity');
    refs.tracks.removeAttribute('transform');
    refs.hull.removeAttribute('transform');
    refs.turretBack.removeAttribute('transform');
    refs.turretFront.removeAttribute('transform');
    refs.barrel.removeAttribute('transform');
    setMuzzlePose(0, 1);
    refs.fx?.setAttribute('display', 'none');
  }

  function renderPose(now: number): void {
    if (!refs) {
      return;
    }
    const elapsed = now - startTime;
    const tSec = elapsed / 1000;
    const bobWave = Math.sin((elapsed / HULL_BOB_PERIOD_MS) * Math.PI * 2);
    const yaw = sampleTimeline(elapsed, YAW_CYCLE_MS, YAW_KEYS);
    const pitch = sampleTimeline(elapsed + PITCH_PHASE_OFFSET_MS, PITCH_CYCLE_MS, PITCH_KEYS);
    const perspective = BARREL_PERSPECTIVE_MIN + BARREL_PERSPECTIVE_RANGE * Math.cos(yaw);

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
    const frontShift = yaw * YAW_FRONT_SHIFT;
    const backShift = -yaw * YAW_BACK_SHIFT;

    // Тень на полу дышит в противофазе корпусу (корпус вниз — тень сжимается).
    const shadowScale = 1 - bobWave * SHADOW_BREATH_SCALE + crouch * SHADOW_CROUCH_SCALE;
    const shadowOpacity = clamp(1 + bobWave * SHADOW_BREATH_OPACITY, 0.78, 1.12);
    const sx = geometry.shadow.x;
    const sy = geometry.shadow.y;
    refs.shadow.setAttribute(
      'transform',
      `translate(${fmt(sx)} ${fmt(sy)}) scale(${fmt(shadowScale)}) translate(${fmt(-sx)} ${fmt(-sy)})`,
    );
    refs.shadow.setAttribute('opacity', fmt(shadowOpacity));

    // Корпус качается; башня и ствол едут вместе с ним, чтобы шов не разваливался.
    refs.hull.setAttribute('transform', `translate(0 ${fmt(hullY)})`);
    refs.turretBack.setAttribute('transform', `translate(${fmt(backShift)} ${fmt(hullY)})`);
    refs.turretFront.setAttribute('transform', `translate(${fmt(frontShift)} ${fmt(hullY)})`);

    // Ствол: перспективное сжатие по X, наклон (pitch) и отдача вокруг маски пушки.
    const px = geometry.pivot.x;
    const py = geometry.pivot.y;
    refs.barrel.setAttribute(
      'transform',
      `translate(${fmt(frontShift)} ${fmt(hullY)}) translate(${fmt(px)} ${fmt(py)}) rotate(${fmt(pitch)}) scale(${fmt(perspective)} 1) translate(${fmt(-recoil)} 0) translate(${fmt(-px)} ${fmt(-py)})`,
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
    const set = buildTankLayers(tankId, golden, uid, { muzzleFlash: true });
    geometry = set.geometry;
    const fx = buildFxMarkup(tankId);
    fxKind = fx.kind;
    const order: readonly TankLayerKey[] = set.geometry.barrelOverTurret
      ? ['shadow', 'tracks', 'hull', 'turretBack', 'turretFront', 'barrel']
      : ['shadow', 'tracks', 'hull', 'turretBack', 'barrel', 'turretFront'];
    const layersHtml = order
      .map((key) => {
        const layerName = LAYER_IDS[key];
        return `<g id="${ids[key]}" data-layer="${layerName}" class="tt-rig__layer tt-rig__layer--${layerName}">${set.layers[key]}</g>`;
      })
      .join('');
    const title = `${getTankDisplayName(tankId)}${golden ? tr(' (золотой скин)', ' (golden skin)') : ''}${tr(' — нажмите, чтобы выстрелить', ' — tap to fire')}`;
    const sparkles = set.sparkles
      ? `<g class="tt-rig__sparkles" aria-hidden="true" pointer-events="none">${set.sparkles}</g>`
      : '';
    return (
      `<title>${escapeXml(title)}</title>` +
      `<rect class="tt-rig__hit" x="0" y="0" width="160" height="96" fill="none" pointer-events="all"/>` +
      `${set.defs}${layersHtml}${sparkles}${fx.markup}`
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
    svg.setAttribute('class', `tt-tank-svg tt-rig tt-rig--${tankId}`);
    svg.setAttribute('aria-label', getTankDisplayName(tankId));
    svg.setAttribute('data-tank', tankId);
    if (golden) {
      svg.setAttribute('data-golden', 'true');
    } else {
      svg.removeAttribute('data-golden');
    }
    svg.innerHTML = markup;
    refs = {
      shadow: requireLayer('shadow'),
      tracks: requireLayer('tracks'),
      hull: requireLayer('hull'),
      turretBack: requireLayer('turretBack'),
      turretFront: requireLayer('turretFront'),
      barrel: requireLayer('barrel'),
      muzzle: svg.querySelector<SVGGElement>('.tt-rig__muzzle'),
      fx: svg.querySelector<SVGGElement>('.tt-rig__fx'),
    };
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

  function tick(): void {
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
      renderPose(performance.now());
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
      const nextIsGolden = nextGolden === undefined ? golden : nextGolden === true;
      if (resolved === tankId && nextIsGolden === golden) {
        return;
      }
      tankId = resolved;
      golden = nextIsGolden;
      rebuild(true);
      if (!reducedMotion) {
        startLoop();
      }
    },
    setGolden(nextGolden: boolean): void {
      if (destroyed) {
        return;
      }
      const value = nextGolden === true;
      if (value === golden) {
        return;
      }
      golden = value;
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
