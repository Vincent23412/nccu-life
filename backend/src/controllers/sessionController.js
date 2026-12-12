import { GAME_RULES } from '../config/gameRules.js';
import { aiService } from '../services/aiService.js';
import { gameService } from '../services/gameService.js';
import { ragService } from '../services/ragService.js';
import { buildCampusNarrativeContext } from '../services/contextBuilder.js';

const success = (res, data, status = 200) => res.status(status).json({ success: true, data });
const failure = (res, status, code, message) => res.status(status).json({ success: false, error: { code, message } });
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isUuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
const SEMESTERS = ['大一上', '大一下', '大二上', '大二下', '大三上', '大三下', '大四上', '大四下'];

function progressFor(state, pendingEvent = null) {
  const semesterNumber = pendingEvent?.semesterNumber || Math.max(1, SEMESTERS.indexOf(state.semester) + 1);
  const plannedThisSemester = GAME_RULES.semesterMainEventCounts[semesterNumber - 1] || 0;
  const completedThisSemester = pendingEvent?.eventIndex
    ? pendingEvent.eventIndex - 1
    : state.mainEventsCompleted - GAME_RULES.semesterMainEventCounts.slice(0, semesterNumber - 1).reduce((sum, count) => sum + count, 0);
  return {
    turn: state.mainEventsCompleted,
    total_turns: state.mainEventsTotal,
    phase: SEMESTERS[semesterNumber - 1],
    phase_progress: `${SEMESTERS[semesterNumber - 1]}（${Math.max(0, completedThisSemester)}/${plannedThisSemester}）`,
    turns_left: Math.max(0, state.mainEventsTotal - state.mainEventsCompleted)
  };
}

function eventPayload(event) {
  return {
    event_id: event.id,
    event_type: event.type,
    category: event.category,
    status: event.status,
    semester_number: event.semesterNumber,
    event_index: event.eventIndex,
    event_description: event.description,
    title: event.title,
    options: event.choices.map((choice) => ({ option_id: choice.id, label: choice.label, description: choice.description, available: choice.available })),
    choice_id: event.choiceId,
    outcome: event.outcome,
    image: null
  };
}

function eventHistoryPayload(event) {
  return {
    ...eventPayload(event),
    event_key: event.eventKey,
    effects: event.effects,
    stats_before: event.statsBefore,
    stats_after: event.statsAfter,
    successful: event.successful
  };
}

function sessionSnapshot(game) {
  return {
    session_id: game.gameId,
    version: game.version,
    player_identity: { name: game.player.name, department: game.player.department, academic_year: game.player.academicYear },
    player_state: game.state,
    event_history: game.events.map(eventHistoryPayload),
    game_status: game.state.gameStatus,
    graduation_result: game.state.graduationResult,
    game_progress: progressFor(game.state, game.pendingEvent),
    created_at: game.createdAt
  };
}

export const sessionController = {
  generateBackground: wrap(async (req, res) => {
    const body = isObject(req.body) ? req.body : {};
    const playerName = body.player_name ?? body.playerName;
    const department = body.department ?? body.major ?? '未選擇';
    const academicYear = body.academic_year ?? body.academicYear ?? 1;
    if (typeof playerName !== 'string' || !playerName.trim()) return failure(res, 400, 'VALIDATION_ERROR', 'player_name is required');
    if (typeof department !== 'string') return failure(res, 400, 'VALIDATION_ERROR', 'department must be a string');
    if (!Number.isInteger(academicYear) || academicYear < 1 || academicYear > 4) return failure(res, 400, 'VALIDATION_ERROR', 'academic_year must be an integer from 1 to 4');

    const game = await gameService.create({ playerName, department, academicYear });
    return success(res, {
      session_id: game.gameId,
      background: '你成為國立政治大學的一名學生，將在山城校園裡經歷課業、人際、社團與生活選擇。每一學期都有新的事件，選擇會逐步形塑你的大學生活。',
      player_identity: { name: game.player.name, department: game.player.department, academic_year: game.player.academicYear },
      life_goal: '在課業、身心、人際與經濟之間找到自己的平衡，完成四年大學生活。',
      game_progress: progressFor(game.state, game.pendingEvent),
      image: null
    }, 201);
  }),

  generateStory: wrap(async (req, res) => {
    const body = isObject(req.body) ? req.body : {};
    const sessionId = body.session_id ?? body.sessionId;
    if (!isUuid(sessionId)) return failure(res, 400, 'INVALID_SESSION_ID', 'session_id must be a UUID');
    const game = await gameService.get(sessionId);
    if (!game) return failure(res, 404, 'SESSION_NOT_FOUND', 'Game session not found');
    const snapshot = sessionSnapshot(game);
    if (!game.pendingEvent) return success(res, { ...snapshot, should_generate_result: game.state.gameStatus === 'graduated', event: null });
    return success(res, {
      ...snapshot,
      ...eventPayload(game.pendingEvent),
      should_generate_result: false,
      game_progress: progressFor(game.state, game.pendingEvent)
    });
  }),

  listSessions: wrap(async (_req, res) => {
    const sessions = await gameService.list();
    return success(res, { sessions: sessions.map((game) => ({
      session_id: game.gameId,
      player_identity: { name: game.player.name, department: game.player.department, academic_year: game.player.academicYear },
      player_state: game.state,
      game_progress: progressFor(game.state),
      game_status: game.state.gameStatus,
      created_at: game.createdAt
    })) });
  }),

  deleteSession: wrap(async (req, res) => {
    const body = isObject(req.body) ? req.body : {};
    const sessionId = body.session_id ?? body.sessionId;
    if (!isUuid(sessionId)) return failure(res, 400, 'INVALID_SESSION_ID', 'session_id must be a UUID');
    const deleted = await gameService.delete(sessionId);
    return deleted ? success(res, { deleted: true }) : failure(res, 404, 'SESSION_NOT_FOUND', 'Game session not found');
  }),

  resolveEvent: wrap(async (req, res) => {
    const body = isObject(req.body) ? req.body : {};
    const sessionId = body.session_id ?? body.sessionId;
    const eventObject = isObject(body.event) ? body.event : {};
    const eventId = body.event_id ?? eventObject.event_id ?? eventObject.id;
    const selectedOption = body.selected_option ?? body.selectedOption;
    if (!isUuid(sessionId)) return failure(res, 400, 'INVALID_SESSION_ID', 'session_id must be a UUID');
    if (!isUuid(eventId)) return failure(res, 400, 'INVALID_EVENT_ID', 'event.event_id must be a UUID');
    if (typeof selectedOption !== 'string' || !selectedOption.trim()) return failure(res, 400, 'VALIDATION_ERROR', 'selected_option is required');
    const game = await gameService.get(sessionId);
    if (!game) return failure(res, 404, 'SESSION_NOT_FOUND', 'Game session not found');
    const requestId = req.get('Idempotency-Key') || null;
    const eventForChoice = game.pendingEvent?.id === eventId
      ? game.pendingEvent
      : requestId ? game.events.find((event) => event.id === eventId) : null;
    if ((!game.pendingEvent || game.pendingEvent.id !== eventId) && !requestId) return failure(res, 409, 'EVENT_NOT_CURRENT', 'The supplied event is not the current pending event. Fetch the latest story first.');

    const fixedChoice = eventForChoice?.choices.find((choice) => choice.id === selectedOption || choice.label === selectedOption);
    if (!fixedChoice && (selectedOption.trim().length < 3 || selectedOption.trim().length > 280)) return failure(res, 400, 'VALIDATION_ERROR', 'Custom selected_option must be between 3 and 280 characters.');
    const result = fixedChoice
      ? await gameService.choose(sessionId, eventId, fixedChoice.id, requestId)
      : await gameService.chooseCustom(sessionId, eventId, selectedOption.trim(), requestId);
    if (!result) return failure(res, 404, 'SESSION_NOT_FOUND', 'Game session not found');
    const statChanges = Object.entries(result.changes || {}).map(([stat, change]) => ({ stat, change, reason: result.choice.description }));
    const recentResolved = result.game.events.find((event) => event.id === eventId);
    return success(res, {
      event_outcome: result.choice.description,
      updated_player_state: result.game.state,
      stat_changes: statChanges,
      current_summary: `${result.game.state.semester}，已完成 ${result.game.state.mainEventsCompleted}/${result.game.state.mainEventsTotal} 個主線事件。`,
      game_progress: progressFor(result.game.state, result.game.pendingEvent),
      resolved_event: recentResolved ? eventPayload({ ...recentResolved, choices: recentResolved.choices || [] }) : null,
      should_generate_result: result.game.state.gameStatus === 'graduated',
      image: null
    });
  }),

  generateResult: wrap(async (req, res) => {
    const body = isObject(req.body) ? req.body : {};
    const sessionId = body.session_id ?? body.sessionId;
    if (!isUuid(sessionId)) return failure(res, 400, 'INVALID_SESSION_ID', 'session_id must be a UUID');
    const game = await gameService.get(sessionId);
    if (!game) return failure(res, 404, 'SESSION_NOT_FOUND', 'Game session not found');
    if (game.state.gameStatus !== 'graduated') return failure(res, 409, 'GRADUATION_PENDING', 'The session has not reached graduation yet.');
    const graduation = game.state.graduationResult;
    const keyDecisions = game.events.filter((event) => event.status === 'resolved').slice().reverse().map((event) => ({
      event_description: event.title,
      decision: event.choices?.find((choice) => choice.id === event.choiceId)?.label || event.choiceId,
      impact: event.outcome
    }));
    return success(res, {
      summary: `你完成了四年政大生活，最終評級為「${graduation.rating}」。`,
      final_scores: graduation.finalStats,
      achievements: graduation.titles.map((title) => ({ title: title.title, description: title.description || '', icon: title.icon || null })),
      key_decisions: keyDecisions,
      ending_type: graduation.rating,
      ending_title: `${graduation.rating}：政大生活結算`,
      image: null,
      graduation
    });
  }),

  generateNarrative: wrap(async (req, res) => {
    const body = isObject(req.body) ? req.body : {};
    const sessionId = body.session_id ?? body.sessionId;
    if (!isUuid(sessionId)) return failure(res, 400, 'INVALID_SESSION_ID', 'session_id must be a UUID');
    const game = await gameService.get(sessionId);
    if (!game) return failure(res, 404, 'SESSION_NOT_FOUND', 'Game session not found');
    const cached = await gameService.getLatestNarrative(sessionId);
    if (cached?.narrative) return success(res, cached.narrative);
    const latestResolved = game.events.find((event) => event.status === 'resolved');
    const latestDecision = latestResolved?.choices?.find((choice) => choice.id === latestResolved.choiceId)?.label || latestResolved?.choiceId || '';
    const query = `政大校園生活。${game.state.semester}，玩家位於${game.state.location}。最近事件：${latestResolved?.title || '大學生活'}。選擇：${latestDecision}。結果：${latestResolved?.outcome || ''}`;
    let retrievedContext = [];
    try { retrievedContext = await ragService.retrieve(query, 5); }
    catch (error) { console.warn('Narrative RAG retrieval failed; continuing without retrieved context:', error.code || error.message); }
    const narrativeContext = buildCampusNarrativeContext({ game, retrievedContext });
    const result = await aiService.generateStory(narrativeContext);
    const payload = { ...result, ragChunks: retrievedContext.length };
    if (latestResolved && gameService.saveNarrative) {
      const persisted = await gameService.saveNarrative(latestResolved.id, payload);
      return success(res, persisted);
    }
    return success(res, payload);
  })
};
