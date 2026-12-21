// Unit-тесты конечного автомата хода TopTanks (встроенный node --test, без зависимостей).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TURN_STATE,
  TURN_TRANSITIONS,
  TurnStateMachine,
} from './turnState.ts';

/** Проводит автомат по полному ходу до TURN_END. */
function playTurnToEnd(turn) {
  turn.completeTurnStart();
  turn.beginProjectile();
  turn.beginRetreat();
  turn.finishRetreat();
}

/** Проверяет, что вызов бросает ошибку и не меняет состояние/сторону/номер хода. */
function assertInvalid(turn, action, label) {
  const before = {
    state: turn.state,
    side: turn.activeSide,
    turnNumber: turn.turnNumber,
  };
  assert.throws(action, /недопустимый переход/, label);
  assert.equal(turn.state, before.state, `${label}: состояние изменилось`);
  assert.equal(turn.activeSide, before.side, `${label}: сторона изменилась`);
  assert.equal(turn.turnNumber, before.turnNumber, `${label}: номер хода изменился`);
}

test('начальное состояние: TURN_START, ход игрока, номер 1', () => {
  const turn = new TurnStateMachine();

  assert.equal(turn.state, TURN_STATE.TURN_START);
  assert.equal(turn.state, 'TURN_START');
  assert.equal(turn.activeSide, 'player');
  assert.equal(turn.turnNumber, 1);

  assert.equal(turn.canTransition(TURN_STATE.PLAYER_CONTROL), true);
  assert.equal(turn.canTransition(TURN_STATE.PROJECTILE_SIM), false);
  assert.equal(turn.canTransition(TURN_STATE.TURN_START), false);
  assert.equal(turn.canTransition(TURN_STATE.BATTLE_END), false);

  // Можно стартовать с хода врага (например, для тестов/будущих режимов).
  const enemyFirst = new TurnStateMachine('enemy');
  assert.equal(enemyFirst.state, TURN_STATE.TURN_START);
  assert.equal(enemyFirst.activeSide, 'enemy');
  assert.equal(enemyFirst.turnNumber, 1);
});

test('полный цикл игрока передаёт ход противнику', () => {
  const turn = new TurnStateMachine();

  turn.completeTurnStart();
  assert.equal(turn.state, TURN_STATE.PLAYER_CONTROL);
  turn.beginProjectile();
  assert.equal(turn.state, TURN_STATE.PROJECTILE_SIM);
  turn.beginRetreat();
  assert.equal(turn.state, TURN_STATE.RETREAT);
  turn.finishRetreat();
  assert.equal(turn.state, TURN_STATE.TURN_END);

  turn.finishTurn(false);
  assert.equal(turn.state, TURN_STATE.TURN_START);
  assert.equal(turn.activeSide, 'enemy');
  assert.equal(turn.turnNumber, 2);
});

test('полный цикл врага возвращает ход игроку (номер 3)', () => {
  const turn = new TurnStateMachine();

  playTurnToEnd(turn);
  turn.finishTurn(false);
  assert.equal(turn.activeSide, 'enemy');
  assert.equal(turn.turnNumber, 2);

  playTurnToEnd(turn);
  assert.equal(turn.state, TURN_STATE.TURN_END);
  turn.finishTurn(false);
  assert.equal(turn.state, TURN_STATE.TURN_START);
  assert.equal(turn.activeSide, 'player');
  assert.equal(turn.turnNumber, 3);
});

test('finishTurn(true) из TURN_END переводит в BATTLE_END без смены стороны и номера', () => {
  const turn = new TurnStateMachine();
  playTurnToEnd(turn);
  assert.equal(turn.state, TURN_STATE.TURN_END);

  turn.finishTurn(true);
  assert.equal(turn.state, TURN_STATE.BATTLE_END);
  assert.equal(turn.activeSide, 'player');
  assert.equal(turn.turnNumber, 1);

  // То же для хода врага: сторона и номер фиксируются на момент окончания боя.
  const enemyTurn = new TurnStateMachine();
  playTurnToEnd(enemyTurn);
  enemyTurn.finishTurn(false);
  playTurnToEnd(enemyTurn);
  enemyTurn.finishTurn(true);
  assert.equal(enemyTurn.state, TURN_STATE.BATTLE_END);
  assert.equal(enemyTurn.activeSide, 'enemy');
  assert.equal(enemyTurn.turnNumber, 2);
});

test('невалидные переходы из TURN_START и PLAYER_CONTROL бросают ошибку', () => {
  const turn = new TurnStateMachine();

  assertInvalid(turn, () => turn.beginProjectile(), 'beginProjectile из TURN_START');
  assertInvalid(turn, () => turn.beginRetreat(), 'beginRetreat из TURN_START');
  assertInvalid(turn, () => turn.finishRetreat(), 'finishRetreat из TURN_START');
  assertInvalid(turn, () => turn.finishTurn(), 'finishTurn из TURN_START');
  assertInvalid(turn, () => turn.finishTurn(true), 'finishTurn(true) из TURN_START');

  turn.completeTurnStart();
  assert.equal(turn.state, TURN_STATE.PLAYER_CONTROL);

  assertInvalid(turn, () => turn.completeTurnStart(), 'повторный completeTurnStart');
  assertInvalid(turn, () => turn.beginRetreat(), 'beginRetreat из PLAYER_CONTROL');
  assertInvalid(turn, () => turn.finishRetreat(), 'finishRetreat из PLAYER_CONTROL');
  assertInvalid(turn, () => turn.finishTurn(), 'finishTurn из PLAYER_CONTROL');
  assertInvalid(turn, () => turn.finishTurn(true), 'finishTurn(true) из PLAYER_CONTROL');
});

test('невалидные переходы из PROJECTILE_SIM, RETREAT и TURN_END бросают ошибку', () => {
  const turn = new TurnStateMachine();
  turn.completeTurnStart();
  turn.beginProjectile();
  assert.equal(turn.state, TURN_STATE.PROJECTILE_SIM);

  assertInvalid(turn, () => turn.completeTurnStart(), 'completeTurnStart из PROJECTILE_SIM');
  assertInvalid(turn, () => turn.beginProjectile(), 'повторный beginProjectile');
  assertInvalid(turn, () => turn.finishRetreat(), 'finishRetreat из PROJECTILE_SIM');
  assertInvalid(turn, () => turn.finishTurn(), 'finishTurn из PROJECTILE_SIM');

  turn.beginRetreat();
  assert.equal(turn.state, TURN_STATE.RETREAT);

  assertInvalid(turn, () => turn.completeTurnStart(), 'completeTurnStart из RETREAT');
  assertInvalid(turn, () => turn.beginProjectile(), 'beginProjectile из RETREAT');
  assertInvalid(turn, () => turn.beginRetreat(), 'повторный beginRetreat');
  assertInvalid(turn, () => turn.finishTurn(), 'finishTurn из RETREAT');

  turn.finishRetreat();
  assert.equal(turn.state, TURN_STATE.TURN_END);

  assertInvalid(turn, () => turn.completeTurnStart(), 'completeTurnStart из TURN_END');
  assertInvalid(turn, () => turn.beginProjectile(), 'beginProjectile из TURN_END');
  assertInvalid(turn, () => turn.beginRetreat(), 'beginRetreat из TURN_END');
  assertInvalid(turn, () => turn.finishRetreat(), 'повторный finishRetreat');

  // После ошибок автомат всё ещё в TURN_END и корректно завершает ход.
  turn.finishTurn(false);
  assert.equal(turn.state, TURN_STATE.TURN_START);
  assert.equal(turn.activeSide, 'enemy');
  assert.equal(turn.turnNumber, 2);
});

test('BATTLE_END — тупик: любые переходы бросают ошибку', () => {
  const turn = new TurnStateMachine();
  playTurnToEnd(turn);
  turn.finishTurn(true);
  assert.equal(turn.state, TURN_STATE.BATTLE_END);

  for (const state of Object.values(TURN_STATE)) {
    assert.equal(turn.canTransition(state), false, `canTransition(${state})`);
  }
  assert.deepEqual([...TURN_TRANSITIONS.BATTLE_END], []);

  assertInvalid(turn, () => turn.completeTurnStart(), 'completeTurnStart из BATTLE_END');
  assertInvalid(turn, () => turn.beginProjectile(), 'beginProjectile из BATTLE_END');
  assertInvalid(turn, () => turn.beginRetreat(), 'beginRetreat из BATTLE_END');
  assertInvalid(turn, () => turn.finishRetreat(), 'finishRetreat из BATTLE_END');
  assertInvalid(turn, () => turn.finishTurn(), 'finishTurn(false) из BATTLE_END');
  assertInvalid(turn, () => turn.finishTurn(true), 'повторный finishTurn(true) из BATTLE_END');
});

test('reset() возвращает начальное состояние', () => {
  const turn = new TurnStateMachine('enemy');
  playTurnToEnd(turn);
  turn.finishTurn(true);
  assert.equal(turn.state, TURN_STATE.BATTLE_END);
  assert.equal(turn.activeSide, 'enemy');
  assert.equal(turn.turnNumber, 1);

  turn.reset();
  assert.equal(turn.state, TURN_STATE.TURN_START);
  assert.equal(turn.activeSide, 'player');
  assert.equal(turn.turnNumber, 1);

  playTurnToEnd(turn);
  turn.finishTurn(false);
  assert.equal(turn.turnNumber, 2);

  turn.reset('enemy');
  assert.equal(turn.state, TURN_STATE.TURN_START);
  assert.equal(turn.activeSide, 'enemy');
  assert.equal(turn.turnNumber, 1);
});

test('детерминированность и согласованность таблицы переходов', () => {
  // Таблица переходов совпадает с фактическим поведением canTransition.
  const actions = {
    TURN_START: (turn) => turn.completeTurnStart(),
    PLAYER_CONTROL: (turn) => turn.beginProjectile(),
    PROJECTILE_SIM: (turn) => turn.beginRetreat(),
    RETREAT: (turn) => turn.finishRetreat(),
  };
  const nextStateByAction = {
    TURN_START: TURN_STATE.PLAYER_CONTROL,
    PLAYER_CONTROL: TURN_STATE.PROJECTILE_SIM,
    PROJECTILE_SIM: TURN_STATE.RETREAT,
    RETREAT: TURN_STATE.TURN_END,
  };

  for (const state of Object.values(TURN_STATE)) {
    const turn = new TurnStateMachine();
    // Приводим автомат в нужное состояние по цепочке переходов.
    if (state === TURN_STATE.PLAYER_CONTROL) turn.completeTurnStart();
    if (state === TURN_STATE.PROJECTILE_SIM) {
      turn.completeTurnStart();
      turn.beginProjectile();
    }
    if (state === TURN_STATE.RETREAT) {
      turn.completeTurnStart();
      turn.beginProjectile();
      turn.beginRetreat();
    }
    if (state === TURN_STATE.TURN_END) {
      turn.completeTurnStart();
      turn.beginProjectile();
      turn.beginRetreat();
      turn.finishRetreat();
    }
    if (state === TURN_STATE.BATTLE_END) {
      turn.completeTurnStart();
      turn.beginProjectile();
      turn.beginRetreat();
      turn.finishRetreat();
      turn.finishTurn(true);
    }
    assert.equal(turn.state, state);

    for (const candidate of Object.values(TURN_STATE)) {
      assert.equal(
        turn.canTransition(candidate),
        TURN_TRANSITIONS[state].includes(candidate),
        `таблица переходов ${state} → ${candidate}`,
      );
    }

    if (actions[state]) {
      assert.equal(turn.canTransition(nextStateByAction[state]), true);
      actions[state](turn);
      assert.equal(turn.state, nextStateByAction[state]);
    }
  }

  // Одинаковая последовательность вызовов на двух автоматах даёт одинаковый результат.
  function runScript() {
    const turn = new TurnStateMachine();
    const trace = [];
    const snap = () =>
      trace.push(`${turn.state}/${turn.activeSide}/${turn.turnNumber}`);

    snap();
    for (let i = 0; i < 3; i += 1) {
      turn.completeTurnStart();
      snap();
      turn.beginProjectile();
      snap();
      turn.beginRetreat();
      snap();
      turn.finishRetreat();
      snap();
      turn.finishTurn(false);
      snap();
    }
    playTurnToEnd(turn);
    turn.finishTurn(true);
    snap();
    return trace;
  }

  assert.deepEqual(runScript(), runScript());
});
