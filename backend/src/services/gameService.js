import { EVENT_DEFINITIONS } from '../config/eventDefinitions.js';
import { ADVANCED_EVENTS } from '../config/advancedEvents.js';
import { GAME_RULES } from '../config/gameRules.js';
import { gameRepository } from '../repositories/gameRepository.js';
import { aiService } from './aiService.js';
import { ragService } from './ragService.js';
import { applyEffects, calculateChanges, assertChoiceAvailable, GameRuleError, serializeEvent } from '../game/gameEngine.js';
import { evaluateGraduation, normalizeLegacyEvent, SEMESTER_NAMES, semesterName } from '../game/progression.js';
import { buildEventResolutionContext } from './contextBuilder.js';
import { effectBudgetFor, sanitizeFallbackEffects, validateEventResolution } from '../validators/aiResponse.validator.js';

const STAT_KEYS = GAME_RULES.coreStats;
const numeric = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const plainStats = (state) => Object.fromEntries(STAT_KEYS.map((key) => [key, numeric(state[key])]));
const parsed = (value) => typeof value === 'string' ? JSON.parse(value) : value;
const pickWeighted = (items, random) => {
  const total = items.reduce((sum, item) => sum + Math.max(0, Number(item.weight || item.probability || 1)), 0);
  if (!total) return items[0] || null;
  let roll = random() * total;
  for (const item of items) {
    roll -= Math.max(0, Number(item.weight || item.probability || 1));
    if (roll < 0) return item;
  }
  return items.at(-1) || null;
};
const matchesConditions = (state, conditions = {}) => Object.entries(conditions).every(([key, value]) => numeric(state[key]) >= Number(value));
const matchesHistory = (definition, events) => {
  const history = definition.history || {};
  const resolved = events.filter((event) => event.status === 'resolved');
  if (history.choiceIds?.length && !resolved.some((event) => history.choiceIds.includes(event.choiceId))) return false;
  if (history.eventKeys?.length && !history.eventKeys.every((key) => resolved.some((event) => event.eventKey === key))) return false;
  if (history.eventTags?.length && !resolved.some((event) => history.eventTags.some((tag) => (event.tags || []).includes(tag)))) return false;
  return true;
};

function serializeGame(game) {
  if (!game) return null;
  const events = game.events.filter((event) => event.status === 'pending' || event.status === 'resolved').map((event) => serializeEvent(event, game.state));
  return {
    gameId: game.gameId, version: game.version, player: game.player, state: game.state,
    currentEvent: game.currentEvent ? serializeEvent(game.currentEvent, game.state) : null,
    pendingEvent: game.pendingEvent ? serializeEvent(game.pendingEvent, game.state) : null,
    events, createdAt: game.createdAt
  };
}

export function createGameService({ repository = gameRepository, random = Math.random, ai = aiService, rag = ragService } = {}) {
  async function advanceAfterResolved(client, game, resolvedEvent, state, resolvedChoice) {
    const nextState = { ...state };
    const eventType = resolvedEvent.event_type || resolvedEvent.type;
    if (eventType === 'MAIN') nextState.mainEventsCompleted += 1;
    if (eventType === 'ADVANCED') nextState.advancedEventsCompleted += 1;
    if (eventType === 'RANDOM') nextState.randomEventsCompleted += 1;
    const completed = nextState.mainEventsCompleted;
    const semesterNo = Number(resolvedEvent.semester_number) || Math.max(1, SEMESTER_NAMES.indexOf(game.state.semester) + 1);
    nextState.semester = semesterName(semesterNo);
    const academicYear = Math.floor((semesterNo - 1) / 2) + 1;

    // Extra events are rolled only after a MAIN event. Resolving an extra event
    // resumes the already persisted MAIN queue without recursively rolling.
    if (eventType === 'MAIN') {
      const gameEvents = await client.query('SELECT event_key,event_type,status FROM game_events WHERE game_id=$1', [game.gameId]);
      const used = new Set(gameEvents.rows.filter((row) => row.status !== 'locked' && row.status !== 'scheduled').map((row) => row.event_key));
      const semesterIndex = Number(resolvedEvent.semester_number || semesterNo);
      const history = [...game.events.filter((item) => item.id !== resolvedEvent.id), {
        id: resolvedEvent.id, eventKey: resolvedEvent.event_key, type: eventType, status: 'resolved',
        choiceId: resolvedChoice.id, tags: resolvedChoice.tags || []
      }];
      const advanced = ADVANCED_EVENTS.find((definition) => !used.has(definition.id)
        && (definition.eligibleSemesters || []).includes(semesterIndex)
        && matchesConditions(nextState, definition.conditions)
        && matchesHistory(definition, history));
      if (advanced) {
        await repository.activateAdvancedEvent(client, game.gameId, advanced.id);
        return { state: nextState, academicYear, extraEvent: advanced.id };
      }
      const randomPool = EVENT_DEFINITIONS.filter((definition) => (definition.kind === 'random' || definition.type === 'RANDOM')
        && !used.has(definition.id) && (!definition.eligibleSemesters || definition.eligibleSemesters.includes(semesterIndex)));
      if (randomPool.length && random() < GAME_RULES.randomEventProbability) {
        const definition = pickWeighted(randomPool, random);
        await repository.insertEvent(client, game.gameId, { ...normalizeLegacyEvent(definition), type: 'RANDOM' }, null);
        return { state: nextState, academicYear, extraEvent: definition.id };
      }
    }

    if (completed >= nextState.mainEventsTotal && eventType === 'MAIN') {
      nextState.gameStatus = 'graduated';
      nextState.graduationResult = evaluateGraduation(nextState, game.events);
      return { state: nextState, academicYear, graduated: true };
    }
    if (completed >= nextState.mainEventsTotal && ['ADVANCED','RANDOM'].includes(eventType)) {
      nextState.gameStatus = 'graduated';
      nextState.graduationResult = evaluateGraduation(nextState, [...game.events, { ...resolvedEvent, type: eventType, status: 'resolved' }]);
      return { state: nextState, academicYear, graduated: true };
    }
    const nextMain = await repository.activateNextMainEvent(client, game.gameId);
    if (nextMain) {
      const nextSemester = Math.floor((nextMain.semester_number - 1) / 2) + 1;
      nextState.semester = semesterName(nextMain.semester_number);
      return { state: nextState, academicYear: nextSemester, graduated: false };
    }
    return { state: nextState, academicYear, graduated: false };
  }

  async function resolveChoice({ gameId, eventId, choiceId, customDecision, requestId = null }) {
    if (requestId && (typeof requestId !== 'string' || requestId.length > 128)) throw new GameRuleError('VALIDATION_ERROR', 'Idempotency-Key must be at most 128 characters.');
    if (requestId && repository.getEventResultByRequestId) {
      const replay = await repository.getEventResultByRequestId(gameId, requestId);
      if (replay) return replay;
    }
    const snapshot = await repository.get(gameId);
    if (!snapshot) return null;
    const snapEvent = snapshot.events.find((item) => item.id === eventId);
    if (!snapEvent) throw new GameRuleError('EVENT_NOT_FOUND', 'Event not found.', 404);
    if (snapEvent.status !== 'pending') throw new GameRuleError('EVENT_ALREADY_RESOLVED', 'This event has already been resolved.', 409);
    const snapChoices = parsed(snapEvent.choices) || [];
    const selectedChoice = customDecision ? null : snapChoices.find((item) => item.id === choiceId);
    if (!customDecision && !selectedChoice) throw new GameRuleError('INVALID_CHOICE', 'Unknown choiceId.');
    if (selectedChoice) assertChoiceAvailable(snapshot.state, selectedChoice);
    const playerDecision = customDecision || `選擇「${selectedChoice.label}」：${selectedChoice.description}`;
    const query = `${snapEvent.title} ${snapEvent.description} ${playerDecision}`;
    let retrievedContext = [];
    try { retrievedContext = await rag.retrieve(query, 5); }
    catch (error) { console.warn('Decision RAG retrieval failed:', error.code || error.message); }
    const history = snapshot.events.filter((event) => event.status === 'resolved').slice(0, 10).map((event) => ({
      type: event.type, eventKey: event.eventKey, title: event.title, semester: event.semesterNumber,
      status: event.status,
      choiceId: event.choiceId,
      decision: event.choices?.find((choice) => choice.id === event.choiceId)?.label || event.choiceId,
      effects: event.effects, outcome: event.outcome, tags: event.tags
    }));
    const eventType = snapEvent.event_type || snapEvent.type;
    const aiContext = buildEventResolutionContext({
      game: snapshot,
      event: { ...snapEvent, type: eventType, choices: snapChoices },
      decision: playerDecision,
      history,
      retrievedContext,
      effectConstraints: {
        perStatLimit: GAME_RULES.aiEffects.perStatLimit,
        totalAbsoluteBudget: effectBudgetFor(eventType),
        availableMoney: numeric(snapshot.state.money)
      }
    });
    let aiResult;
    try {
      aiResult = await ai.evaluateEventDecision(aiContext);
      const errors = validateEventResolution(aiResult, { eventType, money: numeric(snapshot.state.money), maxEffect: GAME_RULES.aiEffects.perStatLimit });
      if (errors.length) throw Object.assign(new Error(`AI response failed business validation: ${errors.join('; ')}`), { code: 'AI_INVALID_RESPONSE', status: 502 });
    } catch (error) {
      if (customDecision) throw new GameRuleError(error.code || 'AI_UNAVAILABLE', 'AI 暫時無法安全結算自訂決策，請稍後重試。', error.status || 503);
      const fallbackChoice = selectedChoice;
      aiResult = {
        outcome: fallbackChoice.outcome || fallbackChoice.description || `你選擇了「${fallbackChoice.label}」，但 AI 暫時無法連線；先依事件選項的基本結果結算。`,
        successful: false,
        effects: sanitizeFallbackEffects(fallbackChoice, { money: numeric(snapshot.state.money), eventType })
      };
      console.warn('Event AI unavailable or invalid; used validated fixed-choice fallback:', error.code || error.message);
    }

    return repository.withTransaction(async (client) => {
      if (!await repository.lockGame(client, gameId)) return null;
      if (requestId) {
        const replay = await repository.findEventResultByRequestId(client, gameId, requestId);
        if (replay) return replay;
      }
      const event = await repository.getEventForUpdate(client, gameId, eventId);
      if (!event) throw new GameRuleError('EVENT_NOT_FOUND', 'Event not found.', 404);
      if (event.status !== 'pending') throw new GameRuleError('EVENT_ALREADY_RESOLVED', 'This event has already been resolved.', 409);
      const game = await repository.load(client, gameId);
      if (snapshot && snapshot.version !== game.version) throw new GameRuleError('GAME_STATE_CHANGED', 'Game state changed while AI was evaluating; reload and try again.', 409);
      if (game.state.gameStatus !== 'in_progress') throw new GameRuleError('GAME_ALREADY_GRADUATED', 'This game has already graduated.', 409);

      const choices = parsed(event.choices) || [];
      let choice;
      let effects;
      let outcome;
      let storedChoices;
      effects = Object.fromEntries(STAT_KEYS.map((key) => {
        const value = Number(aiResult.effects?.[key]);
        if (!Number.isInteger(value)) throw new GameRuleError('AI_INVALID_RESPONSE', `AI returned an invalid ${key} effect.`, 502);
        return [key, value];
      }));
      if (typeof aiResult.outcome !== 'string' || !aiResult.outcome.trim()) throw new GameRuleError('AI_INVALID_RESPONSE', 'AI returned no outcome.', 502);
      outcome = aiResult.outcome.trim();
      effects.money = Math.max(-numeric(snapshot.state.money), effects.money);
      if (customDecision) {
        choice = { id: 'custom-decision', label: customDecision, description: outcome, outcome, requirements: {}, effects, tags: [] };
        storedChoices = [...choices, choice];
      } else {
        const originalChoice = choices.find((item) => item.id === choiceId);
        choice = originalChoice ? { ...originalChoice, effects, outcome, tags: originalChoice.tags || [] } : null;
        if (!choice) throw new GameRuleError('INVALID_CHOICE', 'Unknown choiceId.');
        assertChoiceAvailable(game.state, choice);
        storedChoices = choices.map((item) => item.id === choiceId ? { ...item, effects, outcome } : item);
      }

      const before = plainStats(game.state);
      const after = applyEffects(game.state, effects);
      const changes = calculateChanges(game.state, after);
      const resolvedWithMeta = {
        ...event,
        event_type: event.event_type,
        type: event.event_type,
        semester_number: event.semester_number
      };
      const progress = await advanceAfterResolved(client, game, resolvedWithMeta, after, choice);
      await repository.saveState(client, gameId, progress.state, progress.academicYear);
      await repository.resolveEvent(client, eventId, choice.id, changes, {
        choices: storedChoices, outcome, statsBefore: before, statsAfter: plainStats(progress.state),
        successful: event.event_type === 'ADVANCED' ? aiResult.successful : null, requestId
      });
      const updatedGame = serializeGame(await repository.load(client, gameId));
      const resolvedEvent = updatedGame.events.find((item) => item.id === eventId);
      const result = {
        game: updatedGame,
        choice: { id: choice.id, label: choice.label, description: outcome },
        changes, event: resolvedEvent, eventResolved: true,
        ...(customDecision ? { customDecision: true } : {}),
        ...(progress.graduated ? { graduation: progress.state.graduationResult } : {})
      };
      if (requestId) await repository.saveEventResult(client, eventId, result);
      return result;
    });
  }

  return {
    async create(input) {
      if (!input || typeof input.playerName !== 'string' || !input.playerName.trim()) throw new GameRuleError('VALIDATION_ERROR', 'playerName is required');
      const department = input.department ?? input.major ?? '未選擇';
      if (typeof department !== 'string') throw new GameRuleError('VALIDATION_ERROR', 'department must be a string');
      const academicYear = input.academicYear ?? 1;
      if (!Number.isInteger(academicYear) || academicYear < 1) throw new GameRuleError('VALIDATION_ERROR', 'academicYear must be a positive integer');
      return serializeGame(await repository.create({ playerName: input.playerName.trim(), department: department.trim() || '未選擇', academicYear, random }));
    },
    async list() { return repository.list(); },
    async get(gameId) { return serializeGame(await (repository.ensureMainPlan ? repository.ensureMainPlan(gameId, random) : repository.get(gameId))); },
    async delete(gameId) { return repository.delete(gameId); },
    async getLatestNarrative(gameId) { return repository.getLatestNarrative?.(gameId) || null; },
    async saveNarrative(eventId, narrative) { return repository.saveNarrative?.(eventId, narrative) || narrative; },
    async choose(gameId, eventId, choiceId, requestId) { return resolveChoice({ gameId, eventId, choiceId, requestId }); },
    async chooseCustom(gameId, eventId, customDecision, requestId) { return resolveChoice({ gameId, eventId, customDecision, requestId }); }
  };
}

export const gameService = createGameService();
