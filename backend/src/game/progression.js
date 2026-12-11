import { GAME_RULES } from '../config/gameRules.js';

export const SEMESTER_NAMES = Object.freeze(['大一上', '大一下', '大二上', '大二下', '大三上', '大三下', '大四上', '大四下']);
export const semesterName = (number) => SEMESTER_NAMES[number - 1] || SEMESTER_NAMES.at(-1);

export function normalizeLegacyEvent(event) {
  const categoryEffects = GAME_RULES.legacyCategoryEffects[event.category] || {};
  return {
    ...structuredClone(event),
    type: event.kind === 'random' ? 'RANDOM' : event.kind === 'special' ? 'ADVANCED' : event.type || 'MAIN',
    choices: (event.choices || []).map((choice) => {
      const effects = { ...(choice.effects || {}) };
      if (effects.money && event.legacyMoneyScale !== false) {
        const scaledMoney = Math.round(effects.money / GAME_RULES.legacyMoneyUnitScale);
        effects.money = Math.sign(effects.money) * Math.max(1, Math.abs(scaledMoney));
      }
      const requirements = { ...(choice.requirements || {}) };
      if (requirements.minMoney && event.legacyMoneyScale !== false) requirements.minMoney = Math.ceil(requirements.minMoney / GAME_RULES.legacyMoneyUnitScale);
      for (const [key, value] of Object.entries(categoryEffects)) if (effects[key] === undefined) effects[key] = value;
      return { ...choice, requirements, effects, outcome: choice.outcome || choice.description, flags: choice.flags || [] };
    })
  };
}

export function planMainEvents(events, random = Math.random) {
  const pool = events.filter((event) => (event.type || (event.kind === 'random' ? 'RANDOM' : event.kind === 'special' ? 'ADVANCED' : 'MAIN')) === 'MAIN');
  const selected = [];
  const available = [...pool];
  for (let semesterNumber = 1; semesterNumber <= GAME_RULES.semesterMainEventCounts.length; semesterNumber += 1) {
    const count = GAME_RULES.semesterMainEventCounts[semesterNumber - 1];
    const eligible = available.filter((event) => !event.eligibleSemesters || event.eligibleSemesters.includes(semesterNumber));
    if (eligible.length < count) throw new Error(`Not enough MAIN events eligible for semester ${semesterNumber}: need ${count}, have ${eligible.length}.`);
    for (let eventIndex = 1; eventIndex <= count; eventIndex += 1) {
      const candidateIndex = Math.min(eligible.length - 1, Math.floor(random() * eligible.length));
      const [event] = eligible.splice(candidateIndex, 1);
      available.splice(available.indexOf(event), 1);
      selected.push({ ...normalizeLegacyEvent(event), type: 'MAIN', semesterNumber, eventIndex });
    }
  }
  return selected;
}

export function evaluateGraduation(state, history = []) {
  const average = Math.round(GAME_RULES.coreStats.reduce((sum, key) => sum + Number(state[key] || 0), 0) / GAME_RULES.coreStats.length);
  const academic = Number(state.academic || 0);
  const stressPenalty = Number(state.stress || 0) >= 180 ? 15 : Number(state.stress || 0) >= 150 ? 8 : 0;
  const score = Math.max(0, Math.min(200, Math.round(average * 0.65 + academic * 0.35 - stressPenalty)));
  const rating = score >= GAME_RULES.graduation.thresholds.honors ? '卓越畢業' : score >= GAME_RULES.graduation.thresholds.distinction ? '優良畢業' : score >= GAME_RULES.graduation.thresholds.pass ? '順利畢業' : '歷練畢業';
  const titles = GAME_RULES.graduation.titles.filter(({ when }) => Object.entries(when).every(([key, threshold]) => Number(state[key] || 0) >= threshold)).map(({ id, title }) => ({ id, title }));
  const completedAdvancedEvents = history.filter((event) => event.type === 'ADVANCED' && event.status === 'resolved');
  return {
    rating,
    score,
    completedAt: new Date().toISOString(),
    finalStats: Object.fromEntries(GAME_RULES.coreStats.map((key) => [key, Number(state[key] || 0)])),
    titles,
    advancedEvents: completedAdvancedEvents.map(({ eventKey, title, successful }) => ({ eventId: eventKey, title, successful: successful ?? null }))
  };
}
