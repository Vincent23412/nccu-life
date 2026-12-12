import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS } from '../src/config/actions.js';
import { GAME_RULES } from '../src/config/gameRules.js';
import { EVENT_DEFINITIONS } from '../src/config/eventDefinitions.js';
import { ADVANCED_EVENTS } from '../src/config/advancedEvents.js';
import { assertChoiceAvailable, applyEffects, availableActions, GameRuleError, initializeState, progressTime, validateAction } from '../src/game/gameEngine.js';
import { planMainEvents } from '../src/game/progression.js';

test('initial state matches the event-driven graduation rules', () => {
  assert.deepEqual(initializeState(), {
    money: 100, energy: 100, stress: 25, happiness: 70, academic: 50, skills: 35, social: 30, experience: 0, credits: 0,
    mainEventsCompleted: 0, mainEventsTotal: 20, advancedEventsCompleted: 0, randomEventsCompleted: 0,
    gameStatus: 'in_progress', graduationResult: null, semester: '大一上', week: 1, day: 1,
    period: 'Morning', location: '指南宮校門'
  });
});

test('core stats clamp at 0–200 while legacy auxiliary stats retain their ranges', () => {
  const state = initializeState();
  const capped = applyEffects(state, { energy: 40, stress: 250, happiness: 80, academic: 170, skills: 250, social: 190, experience: 250 });
  assert.deepEqual([capped.energy,capped.stress,capped.happiness,capped.academic,capped.skills,capped.social,capped.experience],[100,200,100,200,200,200,200]);
  assert.throws(() => applyEffects({ ...state, money: 10 }, { money: -11 }), { code: 'INSUFFICIENT_MONEY' });
  assert.deepEqual(GAME_RULES.bounds.academic,[0,200]);
  assert.deepEqual(GAME_RULES.bounds.skills,[0,200]);
});

test('legacy Action helpers remain isolated and still enforce resource rules', () => {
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

test('retained narrative calendar helper advances date fields independently of main-event progress', () => {
  let current = progressTime(initializeState(), 1);
  assert.equal(current.state.period, 'Afternoon');
  current = progressTime({ ...current.state, period: 'Night', day: 1 }, 1);
  assert.deepEqual([current.state.day,current.state.week,current.state.period],[2,1,'Morning']);
  current = progressTime({ ...current.state, period: 'Night', day: 7, week: 1 }, 1);
  assert.deepEqual([current.state.day,current.state.week],[1,2]);
});

test('each game receives exactly twenty unique main events in the configured semester distribution', () => {
  const plan = planMainEvents(EVENT_DEFINITIONS, () => 0);
  assert.equal(plan.length, 20);
  assert.equal(new Set(plan.map((event) => event.id)).size, 20);
  assert.deepEqual(GAME_RULES.semesterMainEventCounts, [3,2,3,2,3,2,3,2]);
  for (let semester = 1; semester <= 8; semester += 1) {
    assert.equal(plan.filter((event) => event.semesterNumber === semester).length, GAME_RULES.semesterMainEventCounts[semester - 1]);
  }
  assert.deepEqual(plan.filter((event) => event.type !== 'MAIN'), []);
});

test('event content is typed and keeps additional events outside the twenty-main-event plan', () => {
  const main = EVENT_DEFINITIONS.filter((event) => event.type === 'MAIN');
  const random = EVENT_DEFINITIONS.filter((event) => event.type === 'RANDOM');
  assert.equal(main.length, 20);
  assert.ok(random.length >= 1);
  assert.ok(ADVANCED_EVENTS.some((event) => event.id === 'advanced-general-convener'));
  assert.ok(ADVANCED_EVENTS.some((event) => event.id === 'advanced-double-major'));
  assert.ok([...EVENT_DEFINITIONS, ...ADVANCED_EVENTS].every((event) =>
    event.eligibleSemesters?.length && event.choices.length >= 2 && event.choices.length <= 4
    && event.choices.every((choice) => choice.id && choice.description && choice.effects && choice.outcome && Array.isArray(choice.flags))
  ));
});

test('choice requirements reject options when resources are insufficient', () => {
  const state = { ...initializeState(), money: 0 };
  assert.throws(() => assertChoiceAvailable(state, { requirements: { minMoney: 1 } }), { code: 'INSUFFICIENT_MONEY' });
  assert.doesNotThrow(() => assertChoiceAvailable(state, { requirements: {} }));
});
