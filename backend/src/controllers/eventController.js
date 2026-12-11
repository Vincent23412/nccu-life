import { eventService } from '../services/eventService.js';

const success = (res, data, status = 200) => res.status(status).json({ success: true, data });
const failure = (res, status, code, message) => res.status(status).json({ success: false, error: { code, message } });
const notFound = (res) => failure(res, 404, 'GAME_NOT_FOUND', 'Game not found');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

export const eventController = {
  history: wrap(async (req, res) => {
    const events = await eventService.history(req.params.gameId);
    return events ? success(res, events) : notFound(res);
  }),

  current: wrap(async (req, res) => {
    const event = await eventService.current(req.params.gameId);
    return event === undefined ? notFound(res) : success(res, event);
  }),

  choose: wrap(async (req, res) => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.eventId)) {
      return failure(res, 400, 'INVALID_EVENT_ID', 'eventId must be a UUID');
    }
    const body = isObject(req.body) ? req.body : {};
    const hasChoiceId = typeof body.choiceId === 'string' && Boolean(body.choiceId.trim());
    const hasCustomDecision = typeof body.customDecision === 'string' && Boolean(body.customDecision.trim());
    if (hasChoiceId === hasCustomDecision) return failure(res, 400, 'VALIDATION_ERROR', 'Provide either choiceId or customDecision.');
    if (hasCustomDecision) {
      const customDecision = body.customDecision.trim();
      if (customDecision.length < 3 || customDecision.length > 280) return failure(res, 400, 'VALIDATION_ERROR', 'customDecision must be between 3 and 280 characters.');
      const result = await eventService.chooseCustom(req.params.gameId, req.params.eventId, customDecision, req.get('Idempotency-Key') || null);
      return result ? success(res, result) : notFound(res);
    }
    const result = await eventService.choose(req.params.gameId, req.params.eventId, body.choiceId.trim(), req.get('Idempotency-Key') || null);
    return result ? success(res, result) : notFound(res);
  })
};
