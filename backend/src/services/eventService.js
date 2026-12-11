import { gameService } from './gameService.js';

export const eventService = {
  history: (gameId) => gameService.events(gameId),
  current: (gameId) => gameService.currentEvent(gameId),
  choose: (gameId, eventId, choiceId, requestId) => gameService.choose(gameId, eventId, choiceId, requestId),
  chooseCustom: (gameId, eventId, customDecision, requestId) => gameService.chooseCustom(gameId, eventId, customDecision, requestId)
};
