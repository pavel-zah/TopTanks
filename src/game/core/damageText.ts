// Чистые правила всплывающих цифр урона (8.md §5): три градации размера/стиля
// по величине урона и криту, вспышка и подпись «КРИТ!» для крита, форматирование
// больших чисел с пробелами разрядов. Без Phaser/DOM — проверяется node --test.

import { onLocaleChange, tr } from '../../i18n.ts';

const DAMAGE_TEXT_CRIT_RU = 'КРИТ!';
const DAMAGE_TEXT_CRIT_EN = 'CRIT!';

/** Вид всплывающего текста урона (как в VfxManager.damageText). */
export type DamageTextKind = 'normal' | 'crit' | 'heal';

/** Ступень визуала: обычная, крупная, гигантская или лечение. */
export type DamageTextTier = 'normal' | 'big' | 'huge' | 'heal';

/** Пороги градаций размера цифр урона (8.md §5). */
export const DAMAGE_TEXT_THRESHOLDS = {
  /** Больше 600 — крупные 32 px с лёгким отскоком. */
  bigFrom: 600,
  /** 1200 и больше (или крит) — гигантские 40 px со вспышкой. */
  hugeFrom: 1200,
} as const;

/** Подпись критического удара (встраивается в крит-цифру вместо дубля выкрика). */
export let DAMAGE_TEXT_CRIT_LABEL = tr(DAMAGE_TEXT_CRIT_RU, DAMAGE_TEXT_CRIT_EN);
onLocaleChange(() => {
  DAMAGE_TEXT_CRIT_LABEL = tr(DAMAGE_TEXT_CRIT_RU, DAMAGE_TEXT_CRIT_EN);
});

/** Палитра цифр урона (CSS-строки для Phaser.Text). */
export const DAMAGE_TEXT_COLORS = {
  normal: '#ffffff',
  crit: '#fff3b0',
  heal: '#4ade80',
  stroke: '#080c14',
  shadow: '#000000',
} as const;

/** Готовый стиль одной градации всплывающего урона. */
export interface DamageTextSpec {
  tier: DamageTextTier;
  fontSize: number;
  strokeThickness: number;
  color: string;
  shadowEnabled: boolean;
  shadowOffsetX: number;
  shadowOffsetY: number;
  shadowBlur: number;
  /** Пик pop-анимации (лёгкий отскок у крупных и гигантских цифр). */
  popPeak: number;
  /** Подъём текста вверх за время жизни, px. */
  risePx: number;
  /** Яркая белая вспышка позади цифры (1200+ и крит). */
  flash: boolean;
  /** Подпись «КРИТ!» перед числом (только крит). */
  critLabel: boolean;
}

const NORMAL_SPEC: DamageTextSpec = {
  tier: 'normal',
  fontSize: 26,
  strokeThickness: 4,
  color: DAMAGE_TEXT_COLORS.normal,
  shadowEnabled: false,
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  shadowBlur: 0,
  popPeak: 1.18,
  risePx: 46,
  flash: false,
  critLabel: false,
};

const BIG_SPEC: DamageTextSpec = {
  tier: 'big',
  fontSize: 32,
  strokeThickness: 5,
  color: DAMAGE_TEXT_COLORS.normal,
  shadowEnabled: true,
  shadowOffsetX: 0,
  shadowOffsetY: 2,
  shadowBlur: 0,
  popPeak: 1.3,
  risePx: 50,
  flash: false,
  critLabel: false,
};

const HUGE_SPEC: DamageTextSpec = {
  tier: 'huge',
  fontSize: 40,
  strokeThickness: 7,
  color: DAMAGE_TEXT_COLORS.normal,
  shadowEnabled: true,
  shadowOffsetX: 0,
  shadowOffsetY: 4,
  shadowBlur: 2,
  popPeak: 1.4,
  risePx: 56,
  flash: true,
  critLabel: false,
};

const CRIT_SPEC: DamageTextSpec = {
  ...HUGE_SPEC,
  color: DAMAGE_TEXT_COLORS.crit,
  critLabel: true,
};

const HEAL_SPEC: DamageTextSpec = {
  tier: 'heal',
  fontSize: 26,
  strokeThickness: 4,
  color: DAMAGE_TEXT_COLORS.heal,
  shadowEnabled: false,
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  shadowBlur: 0,
  popPeak: 1.2,
  risePx: 46,
  flash: false,
  critLabel: false,
};

/** Безопасное целое неотрицательное значение урона (NaN/отрицательные → 0). */
function normalizeAmount(amount: number): number {
  return Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
}

/**
 * Стиль всплывающего текста:
 * - лечение — зелёное 26 px;
 * - крит — 40 px, вспышка, тёмная тень, подпись «КРИТ!»;
 * - 1200+ — 40 px, вспышка, тёмная тень;
 * - 600–1200 (строго >600) — 32 px с лёгким отскоком;
 * - до 600 — белые 26 px.
 */
export function resolveDamageTextSpec(
  amount: number,
  kind: DamageTextKind = 'normal',
): DamageTextSpec {
  if (kind === 'heal') return HEAL_SPEC;
  if (kind === 'crit') return CRIT_SPEC;
  const safeAmount = normalizeAmount(amount);
  if (safeAmount >= DAMAGE_TEXT_THRESHOLDS.hugeFrom) return HUGE_SPEC;
  if (safeAmount > DAMAGE_TEXT_THRESHOLDS.bigFrom) return BIG_SPEC;
  return NORMAL_SPEC;
}

/** Большое число с пробелами разрядов: 1234 → «1 234», 8000 → «8 000». */
export function formatBattleNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Текст всплывающей цифры: «-450», «+250», «КРИТ! -1 200». */
export function buildDamageText(
  amount: number,
  kind: DamageTextKind = 'normal',
): string {
  const digits = formatBattleNumber(normalizeAmount(amount));
  if (kind === 'heal') return `+${digits}`;
  const body = `-${digits}`;
  return kind === 'crit' ? `${tr(DAMAGE_TEXT_CRIT_RU, DAMAGE_TEXT_CRIT_EN)} ${body}` : body;
}
