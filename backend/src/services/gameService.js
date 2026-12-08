import { ACTIONS } from '../config/actions.js';
import { gameRepository } from '../repositories/gameRepository.js';
import { aiService } from './aiService.js';
import { applyEffects, availableActions, calculateChanges, assertChoiceAvailable, GameRuleError, initializeState, progressTime, selectTriggeredEvent, serializeEvent, validateAction } from '../game/gameEngine.js';

function stateTime(state) {
  return { semester: state.semester, week: state.week, day: state.day, period: state.period };
}

function serializeGame(game) {
  if (!game) return null;
  const events = game.events.map((event) => serializeEvent(event, game.state));
  return {
    gameId: game.gameId,
    version: game.version,
    player: game.player,
    state: game.state,
    currentEvent: game.currentEvent ? serializeEvent(game.currentEvent, game.state) : null,
    pendingEvent: game.pendingEvent ? serializeEvent(game.pendingEvent, game.state) : null,
    events,
    actionHistory: game.actionHistory,
    availableActions: availableActions(game.state, Boolean(game.pendingEvent)),
    createdAt: game.createdAt
  };
}

export function createGameService({ repository = gameRepository, random = Math.random } = {}) {
  return {
    async create(input) {
      if (!input || typeof input.playerName !== 'string' || !input.playerName.trim()) {
        throw new GameRuleError('VALIDATION_ERROR', 'playerName is required');
      }
      const department = input.department ?? input.major ?? '未選擇';
      if (typeof department !== 'string') throw new GameRuleError('VALIDATION_ERROR', 'department must be a string');
      const academicYear = input.academicYear ?? 1;
      if (!Number.isInteger(academicYear) || academicYear < 1) throw new GameRuleError('VALIDATION_ERROR', 'academicYear must be a positive integer');
      const game = await repository.create({ playerName: input.playerName.trim(), department: department.trim() || '未選擇', academicYear });
      return serializeGame(game);
    },

    async list() { return repository.list(); },

    async get(gameId) { return serializeGame(await repository.get(gameId)); },

    async delete(gameId) { return repository.delete(gameId); },

    async actions(gameId) {
      const game = await repository.get(gameId);
      return game ? availableActions(game.state, Boolean(game.pendingEvent)) : null;
    },

    async act(gameId, actionId, requestId = null) {
      if (requestId !== null && (typeof requestId !== 'string' || requestId.length > 128)) {
        throw new GameRuleError('VALIDATION_ERROR', 'Idempotency-Key must be a string of at most 128 characters.');
      }
      return repository.withTransaction(async (client) => {
        if (!await repository.lockGame(client, gameId)) return null;
        if (requestId) {
          const replay = await repository.findActionByRequestId(client, gameId, requestId);
          if (replay) return replay;
        }

        const game = await repository.load(client, gameId);
        const action = validateAction(game.state, actionId, Boolean(game.pendingEvent));
        const stateBefore = game.state;
        const afterEffects = applyEffects(stateBefore, { ...action.effects, location: action.location });
        const progressed = progressTime(afterEffects, game.player.academicYear, action.timeCost);
        await repository.saveState(client, gameId, progressed.state, progressed.academicYear);

        const previouslyTriggered = new Set(game.events.map((event) => event.eventKey).filter(Boolean));
        const definition = selectTriggeredEvent({ action, beforeState: stateBefore, state: progressed.state }, { random, previouslyTriggered });
        const triggeredEventId = definition ? await repository.insertEvent(client, gameId, definition, action.id) : null;
        const historyId = await repository.insertAction(client, {
          gameId,
          actionId: action.id,
          actionName: action.name,
          periodBefore: stateBefore.period,
          periodAfter: progressed.state.period,
          stateBefore,
          stateAfter: progressed.state,
          effects: calculateChanges(stateBefore, progressed.state),
          requestId
        });

        const updatedGame = serializeGame(await repository.load(client, gameId));
        const triggeredEvent = triggeredEventId ? updatedGame.events.find((event) => event.id === triggeredEventId) : null;
        const changes = calculateChanges(stateBefore, progressed.state);
        const timeBefore = stateTime(stateBefore);
        const timeAfter = stateTime(progressed.state);
        if (JSON.stringify(timeBefore) !== JSON.stringify(timeAfter)) changes.time = { from: timeBefore, to: timeAfter };
        const result = {
          game: updatedGame,
          action: { id: action.id, name: action.name, label: action.label, description: action.description },
          changes,
          triggeredEvent
        };
        await repository.saveActionResult(client, historyId, result);
        return result;
      });
    },

    async events(gameId) {
      const game = await repository.get(gameId);
      return game ? game.events.map((event) => serializeEvent(event, game.state)) : null;
    },

    async currentEvent(gameId) {
      const game = await repository.get(gameId);
      return game ? (game.currentEvent ? serializeEvent(game.currentEvent, game.state) : null) : undefined;
    },

    async choose(gameId, eventId, choiceId) {
      return repository.withTransaction(async (client) => {
        if (!await repository.lockGame(client, gameId)) return null;
        const event = await repository.getEventForUpdate(client, gameId, eventId);
        if (!event) throw new GameRuleError('EVENT_NOT_FOUND', 'Event not found.', 404);
        if (event.status !== 'pending') throw new GameRuleError('EVENT_ALREADY_RESOLVED', 'This event has already been resolved.', 409);

        const choices = typeof event.choices === 'string' ? JSON.parse(event.choices) : event.choices;
        const choice = choices.find((item) => item.id === choiceId);
        if (!choice) throw new GameRuleError('INVALID_CHOICE', 'Unknown choiceId.');
        const game = await repository.load(client, gameId);
        assertChoiceAvailable(game.state, choice);
        const stateBefore = game.state;
        const nextState = applyEffects(stateBefore, choice.effects);
        await repository.saveState(client, gameId, nextState, game.player.academicYear);
        await repository.resolveEvent(client, eventId, choiceId, calculateChanges(stateBefore, nextState));

        const updatedGame = serializeGame(await repository.load(client, gameId));
        const resolvedEvent = updatedGame.events.find((item) => item.id === eventId);
        return {
          game: updatedGame,
          choice: { id: choice.id, label: choice.label },
          changes: calculateChanges(stateBefore, nextState),
          event: resolvedEvent,
          eventResolved: true
        };
      });
    },

    async chooseCustom(gameId, eventId, customDecision) {
      const snapshot = await repository.get(gameId);
      if (!snapshot) return null;
      const snapshotEvent = snapshot.events.find((item) => item.id === eventId);
      if (!snapshotEvent) throw new GameRuleError('EVENT_NOT_FOUND', 'Event not found.', 404);
      if (snapshotEvent.status !== 'pending') throw new GameRuleError('EVENT_ALREADY_RESOLVED', 'This event has already been resolved.', 409);

      const outcome = await aiService.evaluateCustomDecision({
        playerState: snapshot.state,
        event: {
          title: snapshotEvent.title,
          description: snapshotEvent.description,
          category: snapshotEvent.category,
          choices: snapshotEvent.choices.map(({ id, label, description }) => ({ id, label, description }))
        },
        customDecision
      });

      return repository.withTransaction(async (client) => {
        if (!await repository.lockGame(client, gameId)) return null;
        const event = await repository.getEventForUpdate(client, gameId, eventId);
        if (!event) throw new GameRuleError('EVENT_NOT_FOUND', 'Event not found.', 404);
        if (event.status !== 'pending') throw new GameRuleError('EVENT_ALREADY_RESOLVED', 'This event has already been resolved.', 409);

        const game = await repository.load(client, gameId);
        const choiceCaps = { money: [-Math.min(500, game.state.money), 500], energy: [-10, 10], stress: [-10, 10], happiness: [-10, 10], academic: [-10, 10], social: [-10, 10] };
        const effects = Object.fromEntries(Object.entries(choiceCaps).map(([key, [min, max]]) => [key, Math.max(min, Math.min(max, outcome.effects[key]))]));
        const choice = { id: 'custom-decision', label: customDecision, description: outcome.narrative, requirements: {}, effects };
        const storedChoices = typeof event.choices === 'string' ? JSON.parse(event.choices) : event.choices;
        const nextState = applyEffects(game.state, effects);
        await repository.saveState(client, gameId, nextState, game.player.academicYear);
        await repository.resolveEvent(client, eventId, choice.id, calculateChanges(game.state, nextState), [...storedChoices, choice]);

        const updatedGame = serializeGame(await repository.load(client, gameId));
        const resolvedEvent = updatedGame.events.find((item) => item.id === eventId);
        return {
          game: updatedGame,
          choice: { id: choice.id, label: choice.label, description: choice.description },
          changes: calculateChanges(game.state, nextState),
          event: resolvedEvent,
          eventResolved: true,
          customDecision: true
        };
      });
    }
  };
}

export const gameService = createGameService();
export { initializeState, ACTIONS };
