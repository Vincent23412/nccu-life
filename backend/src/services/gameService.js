import { gameRepository } from '../repositories/gameRepository.js';
export const gameService = {
  create(input) { if (!input?.playerName?.trim()) throw Object.assign(new Error('playerName is required'), { code: 'VALIDATION_ERROR', status: 400 }); return gameRepository.create({ playerName: input.playerName.trim(), major: input.major?.trim() || '未選擇' }); },
  list() { return gameRepository.list(); }, get(id) { return gameRepository.get(id); }, delete(id) { return gameRepository.delete(id); },
  actions(id) { const game = gameRepository.get(id); return game?.actions || null; }, act(id, actionId) { return gameRepository.act(id, actionId); }, events(id) { return gameRepository.get(id)?.events || null; }, currentEvent(id) { return gameRepository.get(id)?.currentEvent || null; }, choose(id,eventId,choiceId) { return gameRepository.choose(id,eventId,choiceId); }
};
