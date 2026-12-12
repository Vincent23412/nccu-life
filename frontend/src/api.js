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
  createGame: async (body) => {
    const background = await request('/generate-background', {
      method: 'POST',
      body: JSON.stringify({ player_name: body.playerName, department: body.department, academic_year: body.academicYear })
    });
    return api.getGame(background.session_id);
  },
  getGame: async (id) => {
    const game = await request(`/games/${encodeURIComponent(id)}`);
    const story = await request('/generate-story', { method: 'POST', body: JSON.stringify({ session_id: id }) });
    const pendingEvent = story.event_id ? {
      ...(game.pendingEvent || {}),
      id: story.event_id,
      eventKey: game.pendingEvent?.eventKey,
      type: story.event_type,
      category: story.category,
      status: story.status || 'pending',
      semesterNumber: story.semester_number,
      eventIndex: story.event_index,
      title: story.title,
      description: story.event_description,
      outcome: story.outcome,
      choiceId: story.choice_id,
      choices: (story.options || []).map((option) => ({ id: option.option_id, label: option.label || option.description, description: option.description, available: option.available !== false }))
    } : null;

    if (!pendingEvent && story.should_generate_result) {
      const graduation = await request('/generate-result', { method: 'POST', body: JSON.stringify({ session_id: id }) });
      game.state.graduationResult = graduation.graduation || {
        rating: graduation.ending_type,
        score: graduation.final_scores?.score,
        titles: graduation.achievements || [],
        finalStats: graduation.final_scores
      };
    }
    return { ...game, currentEvent: pendingEvent, pendingEvent };
  },
  listGames: () => request('/games'),
  deleteGame: (id) => request(`/games/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getActions: (id) => request(`/games/${encodeURIComponent(id)}/actions`),
  act: (id, actionId, idempotencyKey) => request(`/games/${encodeURIComponent(id)}/actions`, {
    method: 'POST', headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}, body: JSON.stringify({ actionId })
  }),
  choose: (id, eventId, choiceId, idempotencyKey = crypto.randomUUID()) => resolveSessionEvent(id, eventId, choiceId, idempotencyKey),
  chooseCustom: (id, eventId, customDecision, idempotencyKey = crypto.randomUUID()) => resolveSessionEvent(id, eventId, customDecision, idempotencyKey),
  generateNarrative: (id) => request(`/games/${encodeURIComponent(id)}/narrative`, { method: 'POST', body: JSON.stringify({}) }),
  getEvents: (id) => request(`/games/${encodeURIComponent(id)}/events`),
  getCurrentEvent: (id) => request(`/games/${encodeURIComponent(id)}/events/current`)
};

async function resolveSessionEvent(id, eventId, selectedOption, idempotencyKey) {
  const result = await request('/resolve-event', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ session_id: id, event: { event_id: eventId }, selected_option: selectedOption })
  });
  const game = await api.getGame(id);
  const resolvedEvent = game.events.find((event) => event.id === eventId) || result.resolved_event || {};
  const fixedChoice = resolvedEvent.choices?.find((choice) => choice.id === selectedOption || choice.label === selectedOption);
  const choice = {
    id: fixedChoice?.id || 'custom-decision',
    label: fixedChoice?.label || selectedOption,
    description: result.event_outcome
  };
  const event = {
    ...resolvedEvent,
    id: eventId,
    outcome: result.event_outcome,
    choiceId: choice.id
  };
  const changes = Object.fromEntries((result.stat_changes || []).map(({ stat, change }) => [stat, change]));
  return { game, choice, changes, event, eventResolved: true, customDecision: !fixedChoice };
}
