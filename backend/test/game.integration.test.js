import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connectClients, pool, redis } from '../src/config/clients.js';
import { runMigrations } from '../src/config/migrate.js';
import { createGameService } from '../src/services/gameService.js';
import { gameRepository } from '../src/repositories/gameRepository.js';
import { GameRuleError } from '../src/game/gameEngine.js';

const enabled = process.env.RUN_DB_TESTS === 'true';
const createdIds = [];

before({ skip: !enabled }, async () => {
  await connectClients();
  await runMigrations(pool);
});

after({ skip: !enabled }, async () => {
  for (const id of createdIds) await gameRepository.delete(id);
  await redis.quit().catch(() => {});
  await pool.end();
});

test('PostgreSQL persists new games and action effects', { skip: !enabled }, async () => {
  const service = createGameService({ random: () => 1 });
  const game = await service.create({ playerName: 'Integration Test', department: '政治系', academicYear: 2 });
  createdIds.push(game.gameId);
  assert.equal(game.state.money, 10000);
  assert.equal(game.player.academicYear, 2);
  const action = await service.act(game.gameId, 'attend-class');
  assert.equal(action.game.state.energy, 90);
  assert.equal(action.game.state.academic, 55);
  assert.equal(action.game.state.period, 'Afternoon');
  const loaded = await service.get(game.gameId);
  assert.equal(loaded.state.energy, 90);
  assert.equal(loaded.actionHistory.length, 1);
});

test('concurrent requests with one Idempotency-Key apply an action once', { skip: !enabled }, async () => {
  const service = createGameService({ random: () => 1 });
  const game = await service.create({ playerName: 'Idempotency Test' });
  createdIds.push(game.gameId);
  const [first, second] = await Promise.all([
    service.act(game.gameId, 'study', 'phase2-idempotency-test'),
    service.act(game.gameId, 'study', 'phase2-idempotency-test')
  ]);
  assert.equal(first.game.version, 1);
  assert.equal(second.game.version, 1);
  const persisted = await service.get(game.gameId);
  assert.equal(persisted.actionHistory.length, 1);
  assert.equal(persisted.state.academic, 57);
});

test('rule-based event choices persist and cannot be selected twice', { skip: !enabled }, async () => {
  const service = createGameService({ random: () => 0 });
  const game = await service.create({ playerName: 'Event Test' });
  createdIds.push(game.gameId);
  const action = await service.act(game.gameId, 'attend-class');
  assert.equal(action.triggeredEvent.eventKey, 'rainy-morning');
  const event = action.game.pendingEvent;
  assert.ok(event.choices.length >= 2);
  const periodBeforeChoice = action.game.state.period;
  const result = await service.choose(game.gameId, event.id, 'wait-for-shuttle');
  assert.equal(result.game.state.period, periodBeforeChoice);
  assert.equal(result.game.pendingEvent, null);
  assert.equal(result.event.status, 'resolved');
  await assert.rejects(service.choose(game.gameId, event.id, 'wait-for-shuttle'), (error) => error instanceof GameRuleError && error.code === 'EVENT_ALREADY_RESOLVED' && error.status === 409);
});
