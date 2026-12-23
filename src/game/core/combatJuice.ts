// Чистая логика боевого «сока» TopTanks (combat_juice.md §1, §4, §5.3–§5.5):
// стихия взрыва по источнику, длительность hitstop, импульс зума камеры,
// ступени тряски и приоритет аркадных выкриков.
// Без Phaser/DOM/таймеров — проверяется через `node --test` (см. combatJuice.test.mjs).
// Импорты с `.ts`, чтобы Node 24 запускал модуль без сборки.

import { CAMERA_SHAKE, CAMERA_ZOOM_IMPULSE, HITSTOP } from '../constants.ts';
import { tr } from '../../i18n.ts';

/** Стихия взрыва для стихийной палитры VfxManager. */
export type ExplosionElement = 'standard' | 'fire' | 'cryo' | 'acid' | 'electric';

// id оружия → стихия взрыва. Кислота и электричество пока не имеют прямого оружия
// среди 18 пушек, но их палитры готовы в VfxManager (дефолт — standard).
const WEAPON_ELEMENTS: Readonly<Record<string, ExplosionElement>> = {
  ice_shell: 'cryo',
  frost_mine: 'cryo',
  blizzard: 'cryo',
  napalm: 'fire',
  firestorm: 'fire',
  meteor: 'fire',
};

// «Супер-оружие» с усиленным hitstop: тяжёлые/особые пушки с ограниченным запасом.
const SUPER_WEAPON_IDS: ReadonlySet<string> = new Set([
  'meteor',
  'earthquake',
  'barrage',
  'bunker_buster',
]);

// Источники, чей взрыв даёт hitstop как прямое попадание (помимо directHit).
const DIRECT_IMPACT_SOURCES: ReadonlySet<string> = new Set([
  'barrel',
  'heavy_mine',
  'frost_mine',
]);

/** Стихия взрыва по id оружия/источника; неизвестный источник — standard. */
export function classifyExplosionElement(source: string): ExplosionElement {
  if (!source) return 'standard';
  return WEAPON_ELEMENTS[source] ?? 'standard';
}

/** Является ли источник «супер-оружием» (усиленный hitstop и порог зума). */
export function isSuperWeaponSource(source: string): boolean {
  return SUPER_WEAPON_IDS.has(source);
}

/** Достаточно ли сильный взрыв для импульса зума камеры. */
export function isStrongExplosion(source: string, blastRadius: number): boolean {
  if (!Number.isFinite(blastRadius)) return isSuperWeaponSource(source);
  return (
    blastRadius >= CAMERA_ZOOM_IMPULSE.minBlastRadius || isSuperWeaponSource(source)
  );
}

/** Контекст взрыва для выбора длительности hitstop. */
export interface HitstopContext {
  /** id оружия или 'barrel' / 'crate'. */
  source: string;
  /** Прямое попадание по танку. */
  directHit: boolean;
  /** Взрыв убил танк (финальный удар). */
  killed: boolean;
  /** Взрыв нанёс урон по криту. */
  crit: boolean;
}

/**
 * Длительность hitstop (мс): максимум из подходящих причин.
 * Убийство > крит > супер-оружие > прямое/бочка/мина > обычное попадание.
 */
export function resolveHitstopMs(context: HitstopContext): number {
  let duration: number = HITSTOP.groundMs;
  if (context.directHit || DIRECT_IMPACT_SOURCES.has(context.source)) {
    duration = Math.max(duration, HITSTOP.directMs);
  }
  if (isSuperWeaponSource(context.source)) {
    duration = Math.max(duration, HITSTOP.superWeaponMs);
  }
  if (context.crit) {
    duration = Math.max(duration, HITSTOP.critMs);
  }
  if (context.killed) {
    duration = Math.max(duration, HITSTOP.lethalMs);
  }
  return duration;
}

/**
 * Множитель зума камеры во время импульса (1.0 → peak → 1.0).
 * Плавный подъём от startFactor к peakFactor за riseFraction длительности,
 * затем smoothstep-возврат к 1. При повторном взрыве startFactor = текущий
 * множитель, поэтому зум не прыгает.
 */
export function computeZoomImpulseFactor(
  elapsedMs: number,
  durationMs: number,
  startFactor: number = 1,
  peakFactor: number = CAMERA_ZOOM_IMPULSE.peakScale,
): number {
  const start = clampZoomFactor(startFactor);
  if (!(durationMs > 0) || !Number.isFinite(elapsedMs) || elapsedMs >= durationMs) {
    return 1;
  }
  if (elapsedMs <= 0) return start;

  const peak = Math.max(start, clampZoomFactor(peakFactor));
  const t = elapsedMs / durationMs;
  const rise = CAMERA_ZOOM_IMPULSE.riseFraction;
  if (t < rise) {
    const u = t / rise;
    const eased = 1 - (1 - u) * (1 - u);
    return start + (peak - start) * eased;
  }
  const u = (t - rise) / (1 - rise);
  const smooth = u * u * (3 - 2 * u);
  return peak + (1 - peak) * smooth;
}

function clampZoomFactor(value: number): number {
  return Number.isFinite(value) && value >= 1 ? value : 1;
}

/** Ступень тряски камеры по калибру взрыва (combat_juice.md §5.4). */
export type CameraShakeTier = 'light' | 'standard' | 'heavy';

export interface CameraShakeSpec {
  tier: CameraShakeTier;
  intensity: number;
  durationMs: number;
}

/**
 * Выбирает ступень тряски по радиусу взрыва:
 * мелкий выстрел (< standardMinRadius), стандарт (< heavyMinRadius), тяжёлый/бочка.
 */
export function resolveCameraShake(blastRadius: number): CameraShakeSpec {
  const radius = Number.isFinite(blastRadius) && blastRadius > 0 ? blastRadius : 0;
  if (radius >= CAMERA_SHAKE.heavyMinRadius) {
    return {
      tier: 'heavy',
      intensity: CAMERA_SHAKE.heavy.intensity,
      durationMs: CAMERA_SHAKE.heavy.durationMs,
    };
  }
  if (radius >= CAMERA_SHAKE.standardMinRadius) {
    return {
      tier: 'standard',
      intensity: CAMERA_SHAKE.standard.intensity,
      durationMs: CAMERA_SHAKE.standard.durationMs,
    };
  }
  return {
    tier: 'light',
    intensity: CAMERA_SHAKE.light.intensity,
    durationMs: CAMERA_SHAKE.light.durationMs,
  };
}

/** Виды аркадных выкриков (combat_juice.md §5.5). */
export type CalloutKind = 'direct_hit' | 'crit' | 'chain_reaction' | 'acid_drop';

export const CALLOUT_LABELS: Readonly<Record<CalloutKind, string>> = {
  get direct_hit() {
    return tr('ПРЯМОЕ ПОПАДАНИЕ!', 'DIRECT HIT!');
  },
  get crit() {
    return tr('КРИТ!', 'CRIT!');
  },
  get chain_reaction() {
    return tr('ЦЕПНАЯ РЕАКЦИЯ!', 'CHAIN REACTION!');
  },
  get acid_drop() {
    return tr('В КИСЛОТУ!', 'INTO THE ACID!');
  },
};

// Приоритет одновременных выкриков: кислота > крит > цепочка > прямое попадание.
export const CALLOUT_PRIORITY: Readonly<Record<CalloutKind, number>> = {
  direct_hit: 1,
  chain_reaction: 2,
  crit: 3,
  acid_drop: 4,
};

export type CalloutAction = 'show' | 'replace' | 'ignore';

/**
 * Один активный слот выкрика: новый показывается, если слот свободен или его
 * приоритет не ниже текущего (иначе игнорируется — тексты не накладываются).
 */
export function resolveCalloutAction(
  activeKind: CalloutKind | null,
  incomingKind: CalloutKind,
): CalloutAction {
  if (activeKind === null) return 'show';
  return CALLOUT_PRIORITY[incomingKind] >= CALLOUT_PRIORITY[activeKind]
    ? 'replace'
    : 'ignore';
}
