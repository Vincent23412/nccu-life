import { gameService } from '../services/gameService.js';

const success = (res, data, status = 200) =>
  res.status(status).json({ success: true, data });

const failure = (res, status, code, message) =>
  res.status(status).json({ success: false, error: { code, message } });

const gameNotFound = (res) =>
  failure(res, 404, 'GAME_NOT_FOUND', 'Game not found');

function isJsonObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export const gameController = {
  create(req, res) {
    const body = isJsonObject(req.body) ? req.body : {};
    const { playerName, major } = body;

    if (typeof playerName !== 'string' || playerName.trim().length === 0) {
      return failure(res, 400, 'VALIDATION_ERROR', 'playerName is required');
    }
    if (major !== undefined && typeof major !== 'string') {
      return failure(res, 400, 'VALIDATION_ERROR', 'major must be a string');
    }

    const game = gameService.create({ playerName, major });
    return success(res, game, 201);
  },

  list(_req, res) {
    return success(res, gameService.list());
  },

  get(req, res) {
    const game = gameService.get(req.params.gameId);
    return game ? success(res, game) : gameNotFound(res);
  },

  delete(req, res) {
    const deleted = gameService.delete(req.params.gameId);
    return deleted
      ? success(res, { deleted: true })
      : gameNotFound(res);
  },

  actions(req, res) {
    const actions = gameService.actions(req.params.gameId);
    return actions ? success(res, actions) : gameNotFound(res);
  },

  act(req, res) {
    const { gameId } = req.params;
    if (!gameService.get(gameId)) return gameNotFound(res);

    const actionId = isJsonObject(req.body) ? req.body.actionId : undefined;
    if (typeof actionId !== 'string' || actionId.trim().length === 0) {
      return failure(res, 400, 'VALIDATION_ERROR', 'actionId is required');
    }

    const result = gameService.act(gameId, actionId.trim());
    if (result?.invalidAction) {
      return failure(res, 400, 'INVALID_ACTION', 'Unknown actionId');
    }
    if (!result) return gameNotFound(res);

    return success(res, { event: result.event, game: result.game });
  }
};
