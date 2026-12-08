import { gameService } from './gameService.js';

export const eventService = {
  history: (gameId) => gameService.events(gameId),
  current: (gameId) => gameService.currentEvent(gameId),
  choose: (gameId, eventId, choiceId) => gameService.choose(gameId, eventId, choiceId),
  chooseCustom: (gameId, eventId, customDecision) => gameService.chooseCustom(gameId, eventId, customDecision)
};
