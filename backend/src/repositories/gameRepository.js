import { randomUUID } from 'node:crypto';
const games = new Map();
const initialActions = [
  { id: 'attend-class', label: '前往上課', description: '依照課表前往教室' },
  { id: 'study', label: '找地方讀書', description: '安排一段專注讀書時間' },
  { id: 'eat', label: '吃點東西', description: '補充體力並喘口氣' },
  { id: 'socialize', label: '聯絡朋友', description: '維持與同學的互動' }
];
export const gameRepository = {
  create({ playerName, major }) {
    const id = randomUUID(); const game = { gameId: id, player: { name: playerName, major }, state: { money: 5000, energy: 80, stress: 20, happiness: 65, academic: 50, social: 40, credits: 0, semester: '大一上', week: 1, day: 1, period: '早晨', location: '指南宮校門' }, currentEvent: { id: 'welcome', title: '政大生活第一天', description: '新學期開始了，山城裡有許多新鮮事等著你探索。' }, events: [], actions: initialActions, createdAt: new Date().toISOString() }; games.set(id, game); return game;
  }, list() { return [...games.values()].map(({ gameId, player, state, createdAt }) => ({ gameId, player, state, createdAt })); },
  get(id) { return games.get(id) || null; }, delete(id) { return games.delete(id); },
  act(id, actionId) { const game = games.get(id); if (!game) return null; const action = game.actions.find(a => a.id === actionId); if (!action) return { invalidAction: true }; const event = { id: randomUUID(), title: action.label, description: `你選擇「${action.label}」。${action.description}。這是 Phase 1 的示範事件，角色數值尚未套用完整變化規則。`, createdAt: new Date().toISOString() }; game.events.unshift(event); game.currentEvent = event; return { game, event }; },
  choose(id, eventId, choiceId) { const game = games.get(id); if (!game) return null; const event = { id: randomUUID(), title: '選擇已記錄', description: `你在事件 ${eventId} 選擇了「${choiceId}」。目前為示範流程。`, createdAt: new Date().toISOString() }; game.events.unshift(event); game.currentEvent = event; return event; }
};
