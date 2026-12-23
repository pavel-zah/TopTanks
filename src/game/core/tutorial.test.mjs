// Юнит-тесты чистой логики внутрибоевого туториала (node:test, без Phaser/DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TUTORIAL_HINTS,
  TUTORIAL_STEP,
  TUTORIAL_UI,
  canTutorialAimStick,
  canTutorialFire,
  createTutorialState,
  doesTutorialBlockGameplay,
  getTutorialHint,
  isTutorialActive,
  isTutorialOverlayVisible,
  tutorialTransition,
} from './tutorial.ts';

test('createTutorialState: старт на шаге наведения, выстрел ещё не сделан', () => {
  const state = createTutorialState();
  assert.deepEqual(state, { step: TUTORIAL_STEP.AIM, shotFired: false });
  assert.equal(TUTORIAL_STEP.AIM, 'aim');
  assert.equal(TUTORIAL_STEP.FIRE, 'fire');
  assert.equal(TUTORIAL_STEP.COMPLETED, 'completed');
});

test('aim → fire: стик или клавиатура переводят на шаг выстрела', () => {
  const aim = createTutorialState();
  const fromStick = tutorialTransition(aim, { type: 'aim_input', source: 'stick' });
  assert.deepEqual(fromStick, { step: TUTORIAL_STEP.FIRE, shotFired: false });
  const fromKeyboard = tutorialTransition(aim, { type: 'aim_input', source: 'keyboard' });
  assert.deepEqual(fromKeyboard, { step: TUTORIAL_STEP.FIRE, shotFired: false });
  // Исходное состояние не мутировано.
  assert.deepEqual(aim, { step: TUTORIAL_STEP.AIM, shotFired: false });
});

test('fire → completed: выстрел разрешён только на шаге fire и один раз', () => {
  const aim = createTutorialState();
  // На шаге наведения выстрел игнорируется (тот же объект состояния).
  assert.equal(tutorialTransition(aim, { type: 'fire_input', source: 'button' }), aim);

  const fire = tutorialTransition(aim, { type: 'aim_input', source: 'stick' });
  const done = tutorialTransition(fire, { type: 'fire_input', source: 'button' });
  assert.deepEqual(done, { step: TUTORIAL_STEP.COMPLETED, shotFired: true });

  // Повторный выстрел и повторное наведение после завершения игнорируются.
  assert.equal(tutorialTransition(done, { type: 'fire_input', source: 'button' }), done);
  assert.equal(tutorialTransition(done, { type: 'fire_input', source: 'keyboard' }), done);
  assert.equal(tutorialTransition(done, { type: 'aim_input', source: 'stick' }), done);

  // Повторное наведение на шаге fire не откатывает шаг назад.
  assert.equal(tutorialTransition(fire, { type: 'aim_input', source: 'keyboard' }), fire);
});

test('capabilities: что можно и что заблокировано на каждом шаге', () => {
  const aim = createTutorialState();
  const fire = tutorialTransition(aim, { type: 'aim_input', source: 'stick' });
  const done = tutorialTransition(fire, { type: 'fire_input', source: 'button' });

  assert.equal(isTutorialActive(null), false);
  assert.equal(isTutorialActive(aim), true);
  assert.equal(doesTutorialBlockGameplay(null), false);
  assert.equal(doesTutorialBlockGameplay(done), true);

  assert.equal(canTutorialAimStick(null), false);
  assert.equal(canTutorialAimStick(aim), true);
  assert.equal(canTutorialAimStick(fire), false);
  assert.equal(canTutorialAimStick(done), false);

  assert.equal(canTutorialFire(null), false);
  assert.equal(canTutorialFire(aim), false);
  assert.equal(canTutorialFire(fire), true);
  assert.equal(canTutorialFire(done), false);
  // Защита от состояния с shotFired=true даже на шаге fire.
  assert.equal(canTutorialFire({ step: TUTORIAL_STEP.FIRE, shotFired: true }), false);

  assert.equal(isTutorialOverlayVisible(null), false);
  assert.equal(isTutorialOverlayVisible(aim), true);
  assert.equal(isTutorialOverlayVisible(fire), true);
  assert.equal(isTutorialOverlayVisible(done), false);
});

test('подсказки и параметры оверлея заданы для шагов aim/fire', () => {
  assert.equal(getTutorialHint(TUTORIAL_STEP.AIM), TUTORIAL_HINTS.aim);
  assert.equal(getTutorialHint(TUTORIAL_STEP.FIRE), TUTORIAL_HINTS.fire);
  assert.equal(getTutorialHint(TUTORIAL_STEP.COMPLETED), '');
  assert.ok(TUTORIAL_HINTS.aim.length > 0);
  assert.ok(TUTORIAL_HINTS.fire.length > 0);
  assert.ok(TUTORIAL_UI.scrimAlpha > 0 && TUTORIAL_UI.scrimAlpha < 1);
  assert.ok(TUTORIAL_UI.guidedProjectileSpeed > 0);
  assert.ok(TUTORIAL_UI.hintRadius >= 8 && TUTORIAL_UI.hintRadius <= 10);
});
