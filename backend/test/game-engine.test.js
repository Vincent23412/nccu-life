import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS } from '../src/config/actions.js';
import { GAME_RULES } from '../src/config/gameRules.js';
import { assertChoiceAvailable, applyEffects, availableActions, GameRuleError, initializeState, progressTime, selectTriggeredEvent, validateAction } from '../src/game/gameEngine.js';

test('initial state matches the Phase 2 starting rules', () => {
  assert.deepEqual(initializeState(), {
    money: 10000, energy: 100, stress: 20, happiness: 70, academic: 50, social: 30, credits: 0,
    semester: '第一學期', week: 1, day: 1, period: 'Morning', location: '指南宮校門'
  });
});

test('stat effects clamp bounded attributes and never allow negative money', () => {
  const state = initializeState();
  const capped = applyEffects(state, { energy: 40, stress: -50, happiness: 80, academic: 70, social: 90 });
  assert.deepEqual([capped.energy,capped.stress,capped.happiness,capped.academic,capped.social],[100,0,100,100,100]);
  assert.throws(() => applyEffects({ ...state, money: 10 }, { money: -11 }), { code: 'INSUFFICIENT_MONEY' });
  assert.deepEqual(GAME_RULES.bounds.energy,[0,100]);
});

test('actions enforce time and resource requirements and pending-event lock', () => {
  const state = initializeState();
  assert.equal(validateAction(state, 'attend-class').id, 'attend-class');
  assert.throws(() => validateAction(state, 'sleep'), { code: 'ACTION_UNAVAILABLE' });
  assert.throws(() => validateAction(state, 'attend-class', true), { code: 'EVENT_PENDING', status: 409 });
  assert.throws(() => validateAction({ ...state, energy: 0 }, 'attend-class'), { code: 'INSUFFICIENT_ENERGY' });
  assert.throws(() => validateAction({ ...state, money: 0 }, 'eat'), { code: 'INSUFFICIENT_MONEY' });
  assert.ok(availableActions(state).some((action) => action.id === 'study'));
  assert.deepEqual(availableActions(state, true), []);
  assert.ok(ACTIONS.length >= 8);
});

test('time progression advances periods, weekdays, weeks, semesters and academic years', () => {
  let current = progressTime(initializeState(), 1);
  assert.equal(current.state.period, 'Afternoon');
  current = progressTime({ ...current.state, period: 'Night', day: 1 }, 1);
  assert.deepEqual([current.state.day,current.state.week,current.state.period],[2,1,'Morning']);
  current = progressTime({ ...current.state, period: 'Night', day: 7, week: 1 }, 1);
  assert.deepEqual([current.state.day,current.state.week],[1,2]);
  current = progressTime({ ...current.state, period: 'Night', day: 7, week: 18, semester: '第一學期' }, 1);
  assert.deepEqual([current.state.semester,current.state.week,current.academicYear],['第二學期',1,1]);
  current = progressTime({ ...current.state, period: 'Night', day: 7, week: 18, semester: '第二學期' }, 1);
  assert.deepEqual([current.state.semester,current.state.week,current.academicYear],['第一學期',1,2]);
});

test('event triggering is deterministic with injected random and honors once-per-game cooldown', async () => {
  const context = { action: ACTIONS.find((item) => item.id === 'attend-class'), beforeState: initializeState(), state: initializeState() };
  const event = selectTriggeredEvent(context, { random: () => 0 });
  assert.equal(event.id, 'rainy-morning');
  const { EVENT_DEFINITIONS } = await import('../src/config/eventDefinitions.js');
  const allEventsUsed = new Set(EVENT_DEFINITIONS.map((item) => item.id));
  assert.equal(selectTriggeredEvent(context, { random: () => 0, previouslyTriggered: allEventsUsed }), null);
});

test('special events take priority over the main event pool when exceptional conditions match', () => {
  const state = { ...initializeState(), energy: 10, stress: 75 };
  const context = { action: ACTIONS.find((item) => item.id === 'attend-class'), beforeState: initializeState(), state };
  assert.equal(selectTriggeredEvent(context, { random: () => 0 }).id, 'energy-crash');
});

test('supplementary random events are separate and can appear when no main event triggers', async () => {
  const { EVENT_DEFINITIONS } = await import('../src/config/eventDefinitions.js');
  const mainEvents = EVENT_DEFINITIONS.filter((item) => item.kind !== 'special' && item.kind !== 'random');
  const mainEventsUsed = new Set(mainEvents.map((item) => item.id));
  const context = { action: ACTIONS.find((item) => item.id === 'exercise'), beforeState: initializeState(), state: initializeState() };
  assert.equal(selectTriggeredEvent(context, { random: () => 0, previouslyTriggered: mainEventsUsed }).kind, 'random');
});

test('choice requirements reject unaffordable options', () => {
  const state = { ...initializeState(), money: 20 };
  assert.throws(() => assertChoiceAvailable(state, { requirements: { minMoney: 80 } }), { code: 'INSUFFICIENT_MONEY' });
  assert.doesNotThrow(() => assertChoiceAvailable(state, { requirements: {} }));
});

test('game rules define exactly twenty main events and keep special events separate', async () => {
  const { EVENT_DEFINITIONS } = await import('../src/config/eventDefinitions.js');
  const mainEvents = EVENT_DEFINITIONS.filter((event) => event.kind !== 'special' && event.kind !== 'random');
  const specialEvents = EVENT_DEFINITIONS.filter((event) => event.kind === 'special');
  const randomEvents = EVENT_DEFINITIONS.filter((event) => event.kind === 'random');
  assert.equal(mainEvents.length, 20);
  assert.ok(specialEvents.length >= 1);
  assert.ok(randomEvents.length >= 1);
  assert.ok(EVENT_DEFINITIONS.every((event) => event.choices.length >= 2 && event.choices.length <= 4));
});
