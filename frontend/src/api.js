async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, { ...options, headers: { 'Content-Type':'application/json', ...options.headers } });
  const payload = await response.json();
  if(!response.ok || !payload.success) throw new Error(payload.error?.message || 'API request failed');
  return payload.data;
}
export const api = {
  createGame: (body) => request('/games',{method:'POST',body:JSON.stringify(body)}),
  getGame: (id) => request(`/games/${encodeURIComponent(id)}`),
  listGames: () => request('/games'),
  deleteGame: (id) => request(`/games/${encodeURIComponent(id)}`,{method:'DELETE'}),
  getActions: (id) => request(`/games/${encodeURIComponent(id)}/actions`),
  act: (id,actionId) => request(`/games/${encodeURIComponent(id)}/actions`,{method:'POST',body:JSON.stringify({actionId})}),
  getEvents: (id) => request(`/games/${encodeURIComponent(id)}/events`),
  getCurrentEvent: (id) => request(`/games/${encodeURIComponent(id)}/events/current`)
};
