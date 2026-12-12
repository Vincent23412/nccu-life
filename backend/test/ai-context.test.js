import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEventResolutionContext, buildNarrativeMemory } from '../src/services/contextBuilder.js';
import { EVENT_RESOLUTION_INSTRUCTIONS } from '../src/prompts/eventResolution.prompt.js';
import { CAMPUS_NARRATIVE_INSTRUCTIONS } from '../src/prompts/campusNarrative.prompt.js';
import { sanitizeFallbackEffects, validateEventResolution } from '../src/validators/aiResponse.validator.js';

const valid = (effects = {}) => ({
  outcome: '你完成了部分準備，仍有幾件事留到下次。', successful: false,
  effects: { academic: 0, skills: 0, social: 0, stress: 0, money: 0, experience: 0, ...effects }
});

test('event effect validator enforces per-stat, general and advanced budgets, and available resources', () => {
  assert.deepEqual(validateEventResolution(valid({ academic: 4, stress: -2 }), { eventType: 'MAIN', money: 10 }), []);
  assert.match(validateEventResolution(valid({ academic: 10, skills: 9 }), { eventType: 'MAIN', money: 10 }).join(','), /budget/);
  assert.deepEqual(validateEventResolution(valid({ academic: 10, skills: 10, social: 10 }), { eventType: 'ADVANCED', money: 10 }), []);
  assert.match(validateEventResolution(valid({ money: -2 }), { eventType: 'MAIN', money: 1 }).join(','), /available resources/);
  assert.match(validateEventResolution(valid({ stress: 11 }), { eventType: 'MAIN', money: 1 }).join(','), /per-stat/);
  assert.match(validateEventResolution({ outcome: 'bad', effects: { academic: '10' } }, { eventType: 'MAIN' }).join(','), /successful|academic/);
});

test('fixed-choice fallback is bounded by the event budget and current money', () => {
  const effects = sanitizeFallbackEffects({ effects: { academic: 8, skills: 8, social: 8, money: -10 } }, { money: 3, eventType: 'MAIN' });
  assert.deepEqual(effects, { academic: 8, skills: 8, social: 2, stress: 0, money: 0, experience: 0 });
  assert.equal(Object.values(effects).reduce((sum, value) => sum + Math.abs(value), 0), 18);
});

test('prompt boundaries explicitly treat player and retrieved text as untrusted', () => {
  assert.match(EVENT_RESOLUTION_INSTRUCTIONS, /不受信任/);
  assert.match(CAMPUS_NARRATIVE_INSTRUCTIONS, /不得覆寫/);
  assert.match(EVENT_RESOLUTION_INSTRUCTIONS, /totalAbsoluteBudget/);
  assert.match(CAMPUS_NARRATIVE_INSTRUCTIONS, /latestOutcome/);
});

test('narrative memory derives key moments from persisted event history without inventing relationships', () => {
  const memory = buildNarrativeMemory([
    { status: 'resolved', type: 'MAIN', eventKey: 'club-invite', title: '社團邀請', semesterNumber: 1, choiceId: 'decline', outcome: '婉拒邀約', effects: { academic: 1 }, tags: ['社團'], choices: [{ id: 'decline', label: '婉拒' }] },
    { status: 'pending', type: 'MAIN', eventKey: 'next', effects: { academic: 9 } }
  ]);
  assert.equal(memory.keyMoments.length, 1);
  assert.equal(memory.keyMoments[0].decision, '婉拒');
  assert.deepEqual(memory.relationships, []);
});

test('context builder labels campus facts and strips option effect prescriptions from the AI input', () => {
  const context = buildEventResolutionContext({
    game: { player: { name: '測試', department: '政治系', academicYear: 1 }, state: { academic: 50, skills: 35, social: 30, stress: 25, money: 10, experience: 0, semester: '大一上', mainEventsCompleted: 0, mainEventsTotal: 20 } },
    event: { id: 'e1', eventKey: 'study', type: 'MAIN', title: '讀書', description: '備考', semesterNumber: 1, choices: [{ id: 'a', label: '讀書', description: '閱讀', effects: { academic: 10 } }] },
    decision: '讀書', retrievedContext: [{ title: '來源', content: '資料', verified: false, source_type: 'student_anecdote' }],
    effectConstraints: { perStatLimit: 10, totalAbsoluteBudget: 18 }
  });
  assert.equal(context.currentEvent.choices[0].effects, undefined);
  assert.equal(context.retrievedContext[0].trustLabel, 'personal_or_unverified');
  assert.equal(context.effectConstraints.totalAbsoluteBudget, 18);
});
