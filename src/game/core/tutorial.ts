// Чистая логика внутрибоевого туториала (Спринт 4): state machine шагов
// aim → fire → completed, правила ввода и параметры оверлея.
// Без Phaser/DOM — проверяется через `node --test` (tutorial.test.mjs).

import { tr } from '../../i18n.ts';

/** Шаги туториала: наведение правым стиком → выстрел кнопкой → завершено. */
export const TUTORIAL_STEP = {
  AIM: 'aim',
  FIRE: 'fire',
  COMPLETED: 'completed',
} as const;

export type TutorialStep = (typeof TUTORIAL_STEP)[keyof typeof TUTORIAL_STEP];

/** Состояние туториала в одном бою (иммутабельно, переходы — через tutorialTransition). */
export interface TutorialState {
  readonly step: TutorialStep;
  /** Туториальный выстрел уже сделан (защита от повторного выстрела). */
  readonly shotFired: boolean;
}

/** События, продвигающие сценарий туториала. */
export type TutorialEvent =
  | { type: 'aim_input'; source: 'stick' | 'keyboard' }
  | { type: 'fire_input'; source: 'button' | 'keyboard' };

export type TutorialHintStep = 'aim' | 'fire';

/** Подсказки-тексты под шаг туториала (читают текущую локаль при обращении). */
export const TUTORIAL_HINTS: Readonly<Record<TutorialHintStep, string>> = {
  get aim() {
    return tr('Наведись стиком на врага', 'Aim at the enemy with the stick');
  },
  get fire() {
    return tr('Нажми «ОГОНЬ!»', 'Press «FIRE!»');
  },
};

/** Визуальные параметры оверлея туториала (scrim, вырез, подсветка, палец, подсказка). */
export const TUTORIAL_UI = {
  scrimColor: 0x05070d,
  scrimAlpha: 0.74,
  // Вырез под правый стик (круг) и кнопку «ОГОНЬ!» (скруглённый прямоугольник).
  stickHolePadding: 16,
  fireHolePadding: 12,
  // Подсветка-кольцо вокруг активного элемента.
  stickRingPadding: 4,
  fireRingPadding: 4,
  highlightLineWidth: 3,
  highlightPulsePeriodMs: 1000,
  ringAlphaMin: 0.55,
  ringAlphaMax: 0.95,
  ringExpandPx: 2,
  // Палец: белая SVG-иконка, размеры относительно стика/кнопки.
  fingerOriginY: 0.1,
  fingerStickSizeRatio: 0.95,
  fingerFireSizeRatio: 0.8,
  fingerMinSize: 44,
  fingerMaxSize: 96,
  fingerAimRotationDeg: -16,
  // Шаг 1: палец плавно ведёт ручку стика по диагонали вверх-вправо (наведение).
  fingerDragPeriodMs: 1400,
  fingerDragTravel: 0.72,
  fingerDragDirX: 0.7,
  fingerDragDirY: -0.714,
  // Шаг 2: палец «тапает» по кнопке + расходящаяся волна нажатия.
  fingerTapPeriodMs: 1100,
  fingerTapLiftPx: 10,
  fingerTapDipPx: 4,
  rippleStartRadius: 8,
  rippleMaxRadius: 44,
  // Подсказка-плашка.
  hintFontSize: 18,
  hintPadX: 16,
  hintPadY: 10,
  hintRadius: 10,
  hintGap: 20,
  hintMargin: 10,
  // Самонаведение туториального снаряда (px/с).
  guidedProjectileSpeed: 1100,
} as const;

/** Начальное состояние туториального боя: шаг наведения. */
export function createTutorialState(): TutorialState {
  return { step: TUTORIAL_STEP.AIM, shotFired: false };
}

/**
 * Переходы state machine:
 * - aim_input (стик/клавиатура) переводит aim → fire;
 * - fire_input (кнопка/пробел) переводит fire → completed и помечает shotFired;
 * - недопустимые события игнорируются (возвращается тот же объект состояния).
 */
export function tutorialTransition(state: TutorialState, event: TutorialEvent): TutorialState {
  if (event.type === 'aim_input') {
    if (state.step !== TUTORIAL_STEP.AIM) return state;
    return { step: TUTORIAL_STEP.FIRE, shotFired: false };
  }
  if (event.type === 'fire_input') {
    if (state.step !== TUTORIAL_STEP.FIRE || state.shotFired) return state;
    return { step: TUTORIAL_STEP.COMPLETED, shotFired: true };
  }
  return state;
}

/** Активен ли туториальный бой (state существует на протяжении всего боя). */
export function isTutorialActive(state: TutorialState | null): boolean {
  return state !== null;
}

/** Можно ли сейчас захватывать/вести правый стик прицела (шаг наведения). */
export function canTutorialAimStick(state: TutorialState | null): boolean {
  return state?.step === TUTORIAL_STEP.AIM;
}

/** Можно ли сейчас стрелять (только шаг выстрела и ещё не стреляли). */
export function canTutorialFire(state: TutorialState | null): boolean {
  return state?.step === TUTORIAL_STEP.FIRE && !state.shotFired;
}

/** Нужно ли показывать scrim/подсветку/палец (шаги aim и fire). */
export function isTutorialOverlayVisible(state: TutorialState | null): boolean {
  return state?.step === TUTORIAL_STEP.AIM || state?.step === TUTORIAL_STEP.FIRE;
}

/** Блокирует ли туториал движение, камеру, селектор оружия, таймер и ход ИИ. */
export function doesTutorialBlockGameplay(state: TutorialState | null): boolean {
  return isTutorialActive(state);
}

/** Подсказка для текущего шага (пустая строка для completed). */
export function getTutorialHint(step: TutorialStep): string {
  if (step === TUTORIAL_STEP.AIM) return TUTORIAL_HINTS.aim;
  if (step === TUTORIAL_STEP.FIRE) return TUTORIAL_HINTS.fire;
  return '';
}
