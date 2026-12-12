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
    const story = await request('/generate-story', { method: 'POST', body: JSON.stringify({ session_id: id }) });
    const pendingEvent = story.event_id ? adaptEvent(story) : null;
    const graduationResult = story.graduation_result;

    if (!pendingEvent && story.should_generate_result) {
      const graduation = await request('/generate-result', { method: 'POST', body: JSON.stringify({ session_id: id }) });
      story.player_state.graduationResult = graduation.graduation;
    }
    return {
      gameId: story.session_id,
      version: story.version,
      player: {
        name: story.player_identity.name,
        department: story.player_identity.department,
        major: story.player_identity.department,
        academicYear: story.player_identity.academic_year
      },
      state: { ...story.player_state, graduationResult: story.player_state.graduationResult || graduationResult },
      currentEvent: pendingEvent,
      pendingEvent,
      events: (story.event_history || []).map(adaptEvent),
      createdAt: story.created_at
    };
  },
  listGames: async () => {
    const { sessions } = await request('/list-sessions', { method: 'POST', body: JSON.stringify({}) });
    return sessions.map((session) => ({
      gameId: session.session_id,
      player: {
        name: session.player_identity.name,
        department: session.player_identity.department,
        academicYear: session.player_identity.academic_year
      },
      state: session.player_state,
      createdAt: session.created_at
    }));
  },
  deleteGame: (id) => request('/delete-session', { method: 'POST', body: JSON.stringify({ session_id: id }) }),
  choose: (id, eventId, choiceId, idempotencyKey = crypto.randomUUID()) => resolveSessionEvent(id, eventId, choiceId, idempotencyKey),
  chooseCustom: (id, eventId, customDecision, idempotencyKey = crypto.randomUUID()) => resolveSessionEvent(id, eventId, customDecision, idempotencyKey),
  generateNarrative: (id) => request('/generate-narrative', { method: 'POST', body: JSON.stringify({ session_id: id }) })
};

function adaptEvent(event) {
  return {
    id: event.event_id,
    eventKey: event.event_key,
    type: event.event_type,
    category: event.category,
    status: event.status,
    semesterNumber: event.semester_number,
    eventIndex: event.event_index,
    title: event.title,
    description: event.event_description,
    choices: (event.options || []).map((option) => ({
      id: option.option_id,
      label: option.label || option.description,
      description: option.description,
      available: option.available !== false
    })),
    choiceId: event.choice_id,
    effects: event.effects || {},
    outcome: event.outcome,
    statsBefore: event.stats_before,
    statsAfter: event.stats_after,
    successful: event.successful
  };
}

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
