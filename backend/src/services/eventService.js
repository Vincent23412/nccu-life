import { gameService } from './gameService.js';
export const eventService = { history: (id) => gameService.events(id), current: (id) => gameService.currentEvent(id), choose: (id,eventId,choiceId) => gameService.choose(id,eventId,choiceId) };
