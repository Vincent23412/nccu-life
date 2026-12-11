import { ACTIONS } from '../config/actions.js';
import { EVENT_DEFINITIONS } from '../config/eventDefinitions.js';
import { GAME_RULES } from '../config/gameRules.js';

export class GameRuleError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'GameRuleError';
    this.code = code;
    this.status = status;
  }
}

export function initializeState() {
  return structuredClone(GAME_RULES.initial);
}

function requirementFailure(state, requirements = {}) {
  if (requirements.minEnergy !== undefined && state.energy < requirements.minEnergy) {
    return { code: 'INSUFFICIENT_ENERGY', message: `At least ${requirements.minEnergy} energy is required.` };
  }
  if (requirements.minMoney !== undefined && state.money < requirements.minMoney) {
    return { code: 'INSUFFICIENT_MONEY', message: `At least ${requirements.minMoney} money is required.` };
  }
  return null;
}

export function assertChoiceAvailable(state, choice) {
  const failure = requirementFailure(state, choice.requirements);
  if (failure) throw new GameRuleError(failure.code, failure.message);
}

export function availableActions(state, hasPendingEvent = false) {
  if (hasPendingEvent) return [];
  return ACTIONS.filter((action) => action.periods.includes(state.period) && !requirementFailure(state, action.requirements))
    .map(({ effects, location, ...action }) => ({ ...action, availablePeriods: [...action.periods], requirements: { ...action.requirements } }));
}

export function validateAction(state, actionId, hasPendingEvent = false) {
  if (hasPendingEvent) throw new GameRuleError('EVENT_PENDING', 'Resolve the pending event before taking another action.', 409);
  const action = ACTIONS.find((item) => item.id === actionId);
  if (!action) throw new GameRuleError('INVALID_ACTION', 'Unknown actionId.');
  if (!action.periods.includes(state.period)) {
    throw new GameRuleError('ACTION_UNAVAILABLE', `This action is not available during ${state.period}.`);
  }
  const failure = requirementFailure(state, action.requirements);
  if (failure) throw new GameRuleError(failure.code, failure.message);
  return action;
}

export function applyEffects(state, effects = {}) {
  const next = { ...state };
  for (const [key, delta] of Object.entries(effects)) {
    if (key === 'location' || delta === undefined) continue;
    if (!Number.isFinite(delta)) throw new GameRuleError('INVALID_EFFECT', `Invalid effect for ${key}.`, 500);
    const value = (Number(next[key]) || 0) + delta;
    if (key === 'money' && value < 0) throw new GameRuleError('INSUFFICIENT_MONEY', 'This choice would make money negative.');
    const bounds = GAME_RULES.bounds[key];
    next[key] = bounds ? Math.max(bounds[0], Math.min(bounds[1], value)) : value;
  }
  if (typeof effects.location === 'string') next.location = effects.location;
  return next;
}

export function calculateChanges(before, after) {
  const changes = {};
  for (const key of ['money', 'energy', 'stress', 'happiness', 'academic', 'skills', 'social', 'experience', 'credits']) {
    const change = (after[key] ?? 0) - (before[key] ?? 0);
    if (change !== 0) changes[key] = change;
  }
  if (before.location !== after.location) changes.location = { from: before.location, to: after.location };
  return changes;
}

export function progressTime(state, academicYear, timeCost = 1) {
  const next = { ...state };
  let year = academicYear;
  for (let step = 0; step < timeCost; step += 1) {
    const periodIndex = GAME_RULES.periods.indexOf(next.period);
    if (periodIndex < 0) throw new GameRuleError('INVALID_GAME_TIME', `Unknown period: ${next.period}`, 500);
    if (periodIndex < GAME_RULES.periods.length - 1) {
      next.period = GAME_RULES.periods[periodIndex + 1];
      continue;
    }
    next.period = GAME_RULES.periods[0];
    if (next.day < GAME_RULES.daysPerWeek) {
      next.day += 1;
      continue;
    }
    next.day = 1;
    if (next.week < GAME_RULES.weeksPerSemester) {
      next.week += 1;
      continue;
    }
    next.week = 1;
    if (next.semester === '第一學期') next.semester = '第二學期';
    else {
      next.semester = '第一學期';
      year += 1;
    }
  }
  return { state: next, academicYear: year };
}

function matchesTrigger(definition, { action, beforeState, state }) {
  const trigger = definition.trigger || {};
  if (trigger.actions && !trigger.actions.includes(action.id)) return false;
  if (trigger.periods && !trigger.periods.includes(beforeState.period)) return false;
  if (trigger.minWeek !== undefined && state.week < trigger.minWeek) return false;
  if (trigger.maxWeek !== undefined && state.week > trigger.maxWeek) return false;
  if (trigger.minStress !== undefined && state.stress < trigger.minStress) return false;
  if (trigger.maxStress !== undefined && state.stress > trigger.maxStress) return false;
  if (trigger.maxEnergy !== undefined && state.energy > trigger.maxEnergy) return false;
  if (trigger.maxMoney !== undefined && state.money > trigger.maxMoney) return false;
  if (trigger.minMoney !== undefined && state.money < trigger.minMoney) return false;
  return true;
}

export function selectTriggeredEvent(context, { random = Math.random, previouslyTriggered = new Set() } = {}) {
  const eligible = EVENT_DEFINITIONS.filter((definition) => {
    if (definition.oncePerGame && previouslyTriggered.has(definition.id)) return false;
    return matchesTrigger(definition, context);
  });
  const chooseFromPool = (pool) => {
    if (!pool.length) return null;
    // Combine eligible probabilities into one roll, then choose proportionally
    // so array order does not favor events listed earlier.
    const noEventChance = pool.reduce((remaining, event) => remaining * (1 - event.probability), 1);
    if (random() >= 1 - noEventChance) return null;
    const weightTotal = pool.reduce((sum, event) => sum + event.probability, 0);
    let selection = random() * weightTotal;
    for (const event of pool) {
      selection -= event.probability;
      if (selection < 0) return structuredClone(event);
    }
    return structuredClone(pool.at(-1));
  };

  const special = chooseFromPool(eligible.filter((definition) => definition.kind === 'special'));
  if (special) return special;
  const main = chooseFromPool(eligible.filter((definition) => definition.kind !== 'special' && definition.kind !== 'random'));
  if (main) return main;
  return chooseFromPool(eligible.filter((definition) => definition.kind === 'random'));
}

export function serializeEvent(event, state) {
  if (!event) return null;
  const rawChoices = typeof event.choices === 'string' ? JSON.parse(event.choices) : event.choices || [];
  return {
    id: event.id,
    eventKey: event.eventKey ?? event.event_key ?? null,
    type: event.type ?? event.event_type ?? null,
    title: event.title,
    description: event.description,
    category: event.category,
    status: event.status,
    choices: rawChoices.map(({ effects, requirements = {}, ...choice }) => ({
      ...choice,
      available: (event.status === 'pending') && !requirementFailure(state, requirements)
    })),
    choiceId: event.choiceId ?? event.choice_id ?? null,
    effects: event.effects || {},
    outcome: event.outcome || null,
    semesterNumber: event.semesterNumber ?? event.semester_number ?? null,
    eventIndex: event.eventIndex ?? event.event_index ?? null,
    statsBefore: event.statsBefore ?? event.stats_before ?? null,
    statsAfter: event.statsAfter ?? event.stats_after ?? null,
    tags: event.tags ?? event.event_tags ?? [],
    unlockedAt: event.unlockedAt ?? event.unlocked_at ?? null,
    triggeredAt: event.triggeredAt ?? event.triggered_at ?? null,
    successful: event.successful ?? null,
    createdAt: event.createdAt ?? event.created_at
  };
}
