import { gameService } from '../services/gameService.js';
import { aiService } from '../services/aiService.js';
import { ragService } from '../services/ragService.js';

const success = (res, data, status = 200) => res.status(status).json({ success: true, data });
const failure = (res, status, code, message) => res.status(status).json({ success: false, error: { code, message } });
const notFound = (res) => failure(res, 404, 'GAME_NOT_FOUND', 'Game not found');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

export const gameController = {
  create: wrap(async (req, res) => {
    const body = isObject(req.body) ? req.body : {};
    const playerName = body.playerName;
    const department = body.department ?? body.major;
    const academicYear = body.academicYear;
    if (typeof playerName !== 'string' || !playerName.trim()) return failure(res, 400, 'VALIDATION_ERROR', 'playerName is required');
    if (department !== undefined && typeof department !== 'string') return failure(res, 400, 'VALIDATION_ERROR', 'department must be a string');
    if (academicYear !== undefined && (!Number.isInteger(academicYear) || academicYear < 1)) return failure(res, 400, 'VALIDATION_ERROR', 'academicYear must be a positive integer');
    return success(res, await gameService.create({ playerName, department, academicYear }), 201);
  }),

  list: wrap(async (_req, res) => success(res, await gameService.list())),

  get: wrap(async (req, res) => {
    const game = await gameService.get(req.params.gameId);
    return game ? success(res, game) : notFound(res);
  }),

  graduation: wrap(async (req, res) => {
    const game = await gameService.get(req.params.gameId);
    if (!game) return notFound(res);
    if (game.state.gameStatus !== 'graduated') return failure(res, 409, 'GRADUATION_PENDING', 'Graduation is available after all main and pending extra events are resolved.');
    return success(res, game.state.graduationResult);
  }),

  delete: wrap(async (req, res) => {
    const deleted = await gameService.delete(req.params.gameId);
    return deleted ? success(res, { deleted: true }) : notFound(res);
  }),

  actions: wrap(async (req, res) => {
    const actions = await gameService.actions(req.params.gameId);
    return actions ? success(res, actions) : notFound(res);
  }),

  act: wrap(async (req, res) => {
    const actionId = isObject(req.body) ? req.body.actionId : undefined;
    if (typeof actionId !== 'string' || !actionId.trim()) return failure(res, 400, 'VALIDATION_ERROR', 'actionId is required');
    const requestId = req.get('Idempotency-Key') || null;
    const result = await gameService.act(req.params.gameId, actionId.trim(), requestId);
    return result ? success(res, result) : notFound(res);
  }),

  narrative: wrap(async (req, res) => {
    const game = await gameService.get(req.params.gameId);
    if (!game) return notFound(res);
    const query = `政大校園生活。玩家位於${game.state.location}，目前${game.state.semester}第${game.state.week}週${game.state.period}，剛才的行動是${game.actionHistory[0]?.actionName || '自由活動'}。`;
    let retrievedContext = [];
    try {
      retrievedContext = await ragService.retrieve(query, 5);
    } catch (error) {
      console.warn('Narrative RAG retrieval failed; continuing without retrieved context:', error.code || error.message);
    }
    let result;
    try {
      result = await aiService.generateStory({
        playerState: game.state,
        gameTime: { semester: game.state.semester, week: game.state.week, day: game.state.day, period: game.state.period },
        location: game.state.location,
        action: game.actionHistory[0]?.actionName || '自由活動',
        retrievedContext,
        rules: '只生成敘事，不得改動遊戲數值或虛構具體校務規定。'
      });
    } catch (error) {
      error.code ||= 'AI_PROVIDER_ERROR';
      throw error;
    }
    return success(res, { ...result, ragChunks: retrievedContext.length });
  })
};
