import { gameService } from '../services/gameService.js';
const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
const notFound = (res) => res.status(404).json({ success: false, error: { code: 'GAME_NOT_FOUND', message: 'Game not found' } });
export const gameController = {
  create: (req,res) => ok(res, gameService.create(req.body), 201), list: (_req,res) => ok(res, gameService.list()),
  get: (req,res) => { const game = gameService.get(req.params.gameId); return game ? ok(res, game) : notFound(res); },
  delete: (req,res) => gameService.delete(req.params.gameId) ? ok(res, { deleted: true }) : notFound(res),
  actions: (req,res) => { const data=gameService.actions(req.params.gameId); return data ? ok(res,data) : notFound(res); },
  act: (req,res) => { const result=gameService.act(req.params.gameId,req.body.actionId); if (!result) return notFound(res); if(result.invalidAction) return res.status(400).json({success:false,error:{code:'INVALID_ACTION',message:'Unknown actionId'}}); return ok(res,{event:result.event,game:result.game}); },
  events: (req,res) => { const data=gameService.events(req.params.gameId); return data ? ok(res,data) : notFound(res); },
  currentEvent: (req,res) => { const data=gameService.currentEvent(req.params.gameId); return data ? ok(res,data) : notFound(res); },
  choose: (req,res) => { if(!req.body.choiceId) return res.status(400).json({success:false,error:{code:'VALIDATION_ERROR',message:'choiceId is required'}}); const data=gameService.choose(req.params.gameId,req.params.eventId,req.body.choiceId); if(!data && !gameService.get(req.params.gameId)) return notFound(res); return ok(res,data); }
};
