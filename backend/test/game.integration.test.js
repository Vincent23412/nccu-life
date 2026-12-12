import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connectClients, pool, redis } from '../src/config/clients.js';
import { runMigrations } from '../src/config/migrate.js';
import { createGameService } from '../src/services/gameService.js';
import { gameRepository } from '../src/repositories/gameRepository.js';
import { GameRuleError } from '../src/game/gameEngine.js';

const enabled = process.env.RUN_DB_TESTS === 'true';
const createdIds = [];
const testAi = {
  async evaluateEventDecision({ decision }) {
    return { outcome: `AI 測試結果：${decision}`, successful: true, effects: { academic: 1, skills: 0, social: 0, stress: 0, money: 0, experience: 0 } };
  }
};
const createTestService = () => createGameService({ random: () => 1, ai: testAi, rag: { retrieve: async () => [] } });

before({ skip: !enabled }, async () => {
  await connectClients();
  await runMigrations(pool);
});

after({ skip: !enabled }, async () => {
  for (const id of createdIds) await gameRepository.delete(id);
  await redis.quit().catch(() => {});
  await pool.end();
});

test('PostgreSQL persists the twenty-event plan and advances one main-event turn', { skip: !enabled }, async () => {
  const service = createTestService();
  const game = await service.create({ playerName: 'Event Plan Integration', department: '政治系' });
  createdIds.push(game.gameId);
  assert.equal(game.state.money, 100);
  assert.equal(game.state.mainEventsTotal, 20);
  assert.equal(game.state.gameStatus, 'in_progress');
  assert.equal(game.pendingEvent.type, 'MAIN');
  assert.equal(game.pendingEvent.semesterNumber, 1);

  const choice = game.pendingEvent.choices.find((item) => item.available);
  assert.ok(choice);
  const resolved = await service.choose(game.gameId, game.pendingEvent.id, choice.id);
  assert.equal(resolved.game.state.mainEventsCompleted, 1);
  assert.equal(resolved.game.pendingEvent.type, 'MAIN');
  const persisted = await service.get(game.gameId);
  assert.equal(persisted.state.mainEventsCompleted, 1);
  assert.equal(persisted.pendingEvent.id, resolved.game.pendingEvent.id);
});

test('concurrent retries with one Idempotency-Key resolve an event once', { skip: !enabled }, async () => {
  const service = createTestService();
  const game = await service.create({ playerName: 'Event Idempotency Integration' });
  createdIds.push(game.gameId);
  const event = game.pendingEvent;
  const choice = event.choices.find((item) => item.available);
  const requestId = 'event-choice-integration-idempotency';
  const [first, second] = await Promise.all([
    service.choose(game.gameId, event.id, choice.id, requestId),
    service.choose(game.gameId, event.id, choice.id, requestId)
  ]);
  assert.equal(first.game.version, 1);
  assert.equal(second.game.version, 1);
  assert.equal(first.game.state.mainEventsCompleted, 1);
  assert.equal(second.game.state.mainEventsCompleted, 1);
  const persisted = await service.get(game.gameId);
  assert.equal(persisted.version, 1);
  assert.equal(persisted.events.filter((item) => item.status === 'resolved').length, 1);
});

test('the event loop completes twenty main events and persists graduation', { skip: !enabled }, async () => {
  const service = createTestService();
  let game = await service.create({ playerName: 'Graduation Integration' });
  createdIds.push(game.gameId);
  let turn = 0;
  while (game.state.gameStatus !== 'graduated' && turn < 40) {
    const event = game.pendingEvent;
    assert.ok(event, `expected a pending event on turn ${turn}`);
    const choice = event.choices.find((item) => item.available);
    assert.ok(choice, `expected an available option for ${event.eventKey}`);
    const result = await service.choose(game.gameId, event.id, choice.id, `graduation-integration-${turn}`);
    game = result.game;
    turn += 1;
  }
  assert.equal(game.state.mainEventsCompleted, 20);
  assert.equal(game.state.gameStatus, 'graduated');
  assert.ok(game.state.graduationResult);
  const persisted = await service.get(game.gameId);
  assert.equal(persisted.state.gameStatus, 'graduated');
  assert.equal(persisted.state.graduationResult.score, game.state.graduationResult.score);
  await assert.rejects(service.act(game.gameId, 'study'), (error) => error instanceof GameRuleError && error.code === 'ACTION_SYSTEM_RETIRED' && error.status === 409);
});
