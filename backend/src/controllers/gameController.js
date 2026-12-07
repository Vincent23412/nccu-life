import { gameService } from '../services/gameService.js';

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
  })
};
