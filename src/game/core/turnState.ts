// Конечный автомат хода TopTanks (ГДД §10.1).
// Чистая логика без Phaser/DOM/таймеров/случайности — проверяется через `node --test`.
// Обычные объекты вместо TS enum: Node 24 запускает модуль без сборки (type stripping).

/** Состояния хода. BATTLE_END — терминальное состояние победы/поражения. */
export const TURN_STATE = {
  TURN_START: 'TURN_START',
  PLAYER_CONTROL: 'PLAYER_CONTROL',
  PROJECTILE_SIM: 'PROJECTILE_SIM',
  RETREAT: 'RETREAT',
  TURN_END: 'TURN_END',
  BATTLE_END: 'BATTLE_END',
} as const;

export type TurnState = (typeof TURN_STATE)[keyof typeof TURN_STATE];
export type TurnSide = 'player' | 'enemy';

/** Таблица допустимых переходов между состояниями (для проверок и `canTransition`). */
export const TURN_TRANSITIONS: Readonly<Record<TurnState, readonly TurnState[]>> = {
  TURN_START: [TURN_STATE.PLAYER_CONTROL],
  PLAYER_CONTROL: [TURN_STATE.PROJECTILE_SIM],
  PROJECTILE_SIM: [TURN_STATE.RETREAT],
  RETREAT: [TURN_STATE.TURN_END],
  TURN_END: [TURN_STATE.TURN_START, TURN_STATE.BATTLE_END],
  BATTLE_END: [],
};

/**
 * Детерминированный автомат хода:
 * TURN_START → PLAYER_CONTROL → PROJECTILE_SIM → RETREAT → TURN_END →
 * (следующий TURN_START или BATTLE_END).
 * Невалидный переход бросает Error и не меняет состояние.
 */
export class TurnStateMachine {
  private currentState: TurnState;
  private side: TurnSide;
  private number: number;

  constructor(firstSide: TurnSide = 'player') {
    this.currentState = TURN_STATE.TURN_START;
    this.side = firstSide;
    this.number = 1;
  }

  get state(): TurnState {
    return this.currentState;
  }

  get activeSide(): TurnSide {
    return this.side;
  }

  get turnNumber(): number {
    return this.number;
  }

  /** Допустим ли переход в состояние `next` из текущего. */
  canTransition(next: TurnState): boolean {
    return TURN_TRANSITIONS[this.currentState].includes(next);
  }

  /** TURN_START → PLAYER_CONTROL (для игрока или ИИ — по activeSide). */
  completeTurnStart(): void {
    this.transition(TURN_STATE.PLAYER_CONTROL, 'completeTurnStart');
  }

  /** PLAYER_CONTROL → PROJECTILE_SIM (выстрел или установка мины). */
  beginProjectile(): void {
    this.transition(TURN_STATE.PROJECTILE_SIM, 'beginProjectile');
  }

  /** PROJECTILE_SIM → RETREAT (снаряд завершил полёт: взрыв или промах). */
  beginRetreat(): void {
    this.transition(TURN_STATE.RETREAT, 'beginRetreat');
  }

  /** RETREAT → TURN_END (пауза отступления завершена). */
  finishRetreat(): void {
    this.transition(TURN_STATE.TURN_END, 'finishRetreat');
  }

  /**
   * Только из TURN_END: при battleOver → BATTLE_END (сторона и номер не меняются),
   * иначе передача хода другой стороне и переход в TURN_START.
   */
  finishTurn(battleOver = false): void {
    if (this.currentState !== TURN_STATE.TURN_END) {
      throw new Error(
        `TurnStateMachine.finishTurn(): недопустимый переход ${this.currentState} → ` +
          `${battleOver ? TURN_STATE.BATTLE_END : TURN_STATE.TURN_START}`,
      );
    }

    if (battleOver) {
      this.currentState = TURN_STATE.BATTLE_END;
      return;
    }

    this.side = this.side === 'player' ? 'enemy' : 'player';
    this.number += 1;
    this.currentState = TURN_STATE.TURN_START;
  }

  /** Возвращает автомат в начальное состояние (рестарт боя / тесты). */
  reset(firstSide: TurnSide = 'player'): void {
    this.currentState = TURN_STATE.TURN_START;
    this.side = firstSide;
    this.number = 1;
  }

  private transition(next: TurnState, action: string): void {
    if (!this.canTransition(next)) {
      throw new Error(
        `TurnStateMachine.${action}(): недопустимый переход ${this.currentState} → ${next}`,
      );
    }
    this.currentState = next;
  }
}
