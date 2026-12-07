import { eventService } from '../services/eventService.js';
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

export const eventController = {
  history(req, res) {
    const events = eventService.history(req.params.gameId);
    return events ? success(res, events) : gameNotFound(res);
  },

  current(req, res) {
    const event = eventService.current(req.params.gameId);
    return event ? success(res, event) : gameNotFound(res);
  },

  choose(req, res) {
    const { gameId, eventId } = req.params;
    if (!gameService.get(gameId)) return gameNotFound(res);

    const choiceId = isJsonObject(req.body) ? req.body.choiceId : undefined;
    if (typeof choiceId !== 'string' || choiceId.trim().length === 0) {
      return failure(res, 400, 'VALIDATION_ERROR', 'choiceId is required');
    }

    const event = eventService.choose(gameId, eventId, choiceId.trim());
    return event ? success(res, event) : gameNotFound(res);
  }
};
