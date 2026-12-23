// Unit-тесты AnalyticsService (Спринт 5): счётчик 115321870 и безопасная отправка reachGoal.
import test from 'node:test';
import assert from 'node:assert/strict';

import { analytics, METRICA_COUNTER_ID } from './AnalyticsService.ts';

function restoreWindow(hadWindow, previous) {
  if (hadWindow) {
    globalThis.window = previous;
  } else {
    delete globalThis.window;
  }
}

const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
const previousWindow = globalThis.window;

test('METRICA_COUNTER_ID — счётчик 115321870', () => {
  assert.equal(METRICA_COUNTER_ID, 115321870);
});

test('track вызывает ym(115321870, "reachGoal", event, params)', () => {
  const calls = [];
  globalThis.window = { ym: (...args) => calls.push(args) };
  try {
    analytics.track('tutorial_start');
    analytics.track('level_win', { level_id: 'level_1', phase: 1, tutorial: false });
  } finally {
    restoreWindow(hadWindow, previousWindow);
  }
  assert.deepEqual(calls, [
    [115321870, 'reachGoal', 'tutorial_start', {}],
    [
      115321870,
      'reachGoal',
      'level_win',
      { level_id: 'level_1', phase: 1, tutorial: false },
    ],
  ]);
});

test('track безопасен без window, без ym и при исключении в ym', () => {
  const prevWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);
  try {
    delete globalThis.window;
    assert.doesNotThrow(() => analytics.track('battle_start', { level_id: 'level_1' }));

    globalThis.window = {};
    assert.doesNotThrow(() => analytics.track('battle_end', { result: 'win' }));

    globalThis.window = {
      ym: () => {
        throw new Error('metrika failure');
      },
    };
    assert.doesNotThrow(() => analytics.track('chest_opened', { kind: 'battle' }));
    assert.equal(warnings.length, 1);
  } finally {
    console.warn = prevWarn;
    restoreWindow(hadWindow, previousWindow);
  }
});
