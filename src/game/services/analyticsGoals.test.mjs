// Unit-тесты реестра целей аналитики/VK (Спринт 5):
// уникальность/валидность ID, соответствие events.ts, группам и приоритетам,
// а также выбор вех после боя.
import test from 'node:test';
import assert from 'node:assert/strict';

import { ANALYTICS_EVENTS } from '../core/events.ts';
import {
  ANALYTICS_GOALS,
  GOAL_GROUPS,
  GOAL_PRIORITIES,
  getBattleMilestoneGoals,
} from './analyticsGoals.ts';

const MINIMAL_REQUIRED_GOALS = [
  'tutorial_start',
  'tutorial_aim_done',
  'tutorial_fire_done',
  'tutorial_win',
  'tutorial_chest_opened',
  'tutorial_complete',
  'battle_start',
  'level_win',
  'level_fail',
  'level_1_win',
  'level_5_win',
  'level_10_win',
  'level_15_win',
  'boss_win',
  'campaign_complete',
  'player_level_up',
  'league_up',
  'chest_opened',
  'tank_upgraded',
  'weapon_upgraded',
  'mission_claimed',
  'login_reward_claimed',
];

test('реестр целей: строки snake_case, уникальны и входят в ANALYTICS_EVENTS', () => {
  const eventSet = new Set(ANALYTICS_EVENTS);
  const goalIds = ANALYTICS_GOALS.map((goal) => goal.id);
  assert.equal(new Set(goalIds).size, goalIds.length, 'ID целей должны быть уникальны');
  assert.ok(goalIds.length > 0);
  for (const goal of ANALYTICS_GOALS) {
    assert.equal(typeof goal.id, 'string');
    assert.match(goal.id, /^[a-z][a-z0-9_]*$/);
    assert.ok(eventSet.has(goal.id), `цель ${goal.id} отсутствует в ANALYTICS_EVENTS`);
    assert.ok(GOAL_GROUPS.includes(goal.group), `неизвестная группа ${goal.group}`);
    assert.ok(GOAL_PRIORITIES.includes(goal.priority), `неизвестный приоритет ${goal.priority}`);
  }
});

test('минимальный набор целей присутствует в реестре с приоритетом required', () => {
  const required = new Set(
    ANALYTICS_GOALS.filter((goal) => goal.priority === 'required').map((goal) => goal.id),
  );
  for (const id of MINIMAL_REQUIRED_GOALS) {
    assert.ok(required.has(id), `обязательная цель ${id} не отмечена required`);
  }
  assert.equal(required.size, MINIMAL_REQUIRED_GOALS.length);
});

test('getBattleMilestoneGoals: туториал даёт только level_1_win', () => {
  assert.deepEqual(
    getBattleMilestoneGoals({ outcome: 'win', level: 1, firstClear: true, tutorial: true }),
    ['level_1_win'],
  );
  assert.deepEqual(
    getBattleMilestoneGoals({ outcome: 'lose', level: 1, firstClear: false, tutorial: true }),
    [],
  );
});

test('getBattleMilestoneGoals: вехи первой победы и боссы', () => {
  assert.deepEqual(
    getBattleMilestoneGoals({ outcome: 'win', level: 1, firstClear: true, tutorial: false }),
    ['level_1_win'],
  );
  assert.deepEqual(
    getBattleMilestoneGoals({ outcome: 'win', level: 5, firstClear: true, tutorial: false }),
    ['level_5_win', 'boss_win'],
  );
  assert.deepEqual(
    getBattleMilestoneGoals({ outcome: 'win', level: 10, firstClear: true, tutorial: false }),
    ['level_10_win', 'boss_win'],
  );
  assert.deepEqual(
    getBattleMilestoneGoals({ outcome: 'win', level: 15, firstClear: true, tutorial: false }),
    ['level_15_win', 'boss_win'],
  );
  assert.deepEqual(
    getBattleMilestoneGoals({ outcome: 'win', level: 20, firstClear: true, tutorial: false }),
    ['boss_win'],
  );
  assert.deepEqual(
    getBattleMilestoneGoals({ outcome: 'win', level: 30, firstClear: true, tutorial: false }),
    ['boss_win', 'campaign_complete'],
  );
  assert.deepEqual(
    getBattleMilestoneGoals({ outcome: 'win', level: 5, firstClear: false, tutorial: false }),
    [],
  );
  assert.deepEqual(
    getBattleMilestoneGoals({ outcome: 'lose', level: 5, firstClear: false, tutorial: false }),
    [],
  );
});
