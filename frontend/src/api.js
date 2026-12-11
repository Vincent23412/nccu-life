async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers }
  });
  const payload = await response.json();
  if (!response.ok || !payload.success) {
    const error = new Error(payload.error?.message || 'API request failed');
    error.status = response.status;
    error.code = payload.error?.code;
    throw error;
  }
  return payload.data;
}

export const api = {
  createGame: (body) => request('/games', { method: 'POST', body: JSON.stringify(body) }),
  getGame: (id) => request(`/games/${encodeURIComponent(id)}`),
  listGames: () => request('/games'),
  deleteGame: (id) => request(`/games/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getActions: (id) => request(`/games/${encodeURIComponent(id)}/actions`),
  act: (id, actionId, idempotencyKey) => request(`/games/${encodeURIComponent(id)}/actions`, {
    method: 'POST', headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}, body: JSON.stringify({ actionId })
  }),
  choose: (id, eventId, choiceId, idempotencyKey = crypto.randomUUID()) => request(`/games/${encodeURIComponent(id)}/events/${encodeURIComponent(eventId)}/choices`, {
    method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ choiceId })
  }),
  chooseCustom: (id, eventId, customDecision, idempotencyKey = crypto.randomUUID()) => request(`/games/${encodeURIComponent(id)}/events/${encodeURIComponent(eventId)}/choices`, {
    method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ customDecision })
  }),
  generateNarrative: (id) => request(`/games/${encodeURIComponent(id)}/narrative`, { method: 'POST', body: JSON.stringify({}) }),
  getEvents: (id) => request(`/games/${encodeURIComponent(id)}/events`),
  getCurrentEvent: (id) => request(`/games/${encodeURIComponent(id)}/events/current`)
};
