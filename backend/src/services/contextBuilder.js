import { GAME_RULES } from '../config/gameRules.js';

const CORE_STATS = GAME_RULES.coreStats;
const magnitude = (event) => Object.values(event.effects || {}).reduce((sum, value) => sum + Math.abs(Number(value) || 0), 0);

function trustedCampusContext(chunks = []) {
  return chunks.map((chunk) => {
    const metadata = chunk.document_metadata || chunk.documentMetadata || {};
    const sourceType = chunk.source_type || chunk.sourceType || 'unknown';
    return {
      title: chunk.title,
      category: chunk.category,
      content: chunk.content,
      sourceType,
      sourceUrl: chunk.source_url || chunk.sourceUrl || null,
      verified: chunk.verified === true,
      safeAsFact: metadata.safe_as_fact === true,
      credibility: typeof metadata.credibility === 'string' ? metadata.credibility : null,
      trustLabel: chunk.verified === true ? 'verified_source' : (['anecdote', 'student_experience', 'student_anecdote', 'rumor', 'urban_legend'].includes(sourceType) ? 'personal_or_unverified' : 'unverified'),
      similarity: Number.isFinite(Number(chunk.similarity)) ? Number(chunk.similarity) : null
    };
  });
}

export function buildNarrativeMemory(events = []) {
  const resolved = events.filter((event) => event.status === 'resolved');
  const keyMoments = resolved
    .filter((event) => event.type === 'ADVANCED' || magnitude(event) >= 8 || (event.tags || []).length > 0)
    .slice(0, 6)
    .map((event) => ({
      semester: event.semesterNumber,
      event: event.eventKey,
      title: event.title,
      decision: event.decision || event.choices?.find((choice) => choice.id === event.choiceId)?.label || event.choiceId,
      outcome: event.outcome,
      tags: event.tags || []
    }));
  return {
    summary: keyMoments.length
      ? `玩家已完成 ${resolved.length} 個事件；以下重要經歷可在相關時呼應，不代表固定人格或必然後果。`
      : `玩家已完成 ${resolved.length} 個事件，目前尚無需特別延續的重要經歷。`,
    relationships: [],
    recurringCharacters: [],
    unresolvedStorylines: [],
    keyMoments
  };
}

export function buildEventResolutionContext({ game, event, decision, history = [], retrievedContext = [], effectConstraints = {} }) {
  return {
    playerProfile: { name: game.player.name, department: game.player.department, academicYear: game.player.academicYear },
    stats: Object.fromEntries(CORE_STATS.map((key) => [key, Number(game.state[key] || 0)])),
    progress: { semester: game.state.semester, academicYear: game.player.academicYear, mainEventsCompleted: game.state.mainEventsCompleted, mainEventsTotal: game.state.mainEventsTotal },
    currentEvent: { id: event.id, eventKey: event.eventKey, type: event.type, title: event.title, description: event.description, category: event.category, semester: event.semesterNumber, tags: event.tags || [], choices: event.choices.map(({ id, label, description, requirements }) => ({ id, label, description, requirements })) },
    decision,
    recentHistory: history.slice(0, 8),
    keyMoments: buildNarrativeMemory(history).keyMoments,
    retrievedContext: trustedCampusContext(retrievedContext),
    effectConstraints
  };
}

export function buildCampusNarrativeContext({ game, retrievedContext = [] }) {
  const resolved = game.events.filter((event) => event.status === 'resolved');
  const latest = resolved[0] || null;
  return {
    playerProfile: { name: game.player.name, department: game.player.department, academicYear: game.player.academicYear },
    stats: Object.fromEntries(CORE_STATS.map((key) => [key, Number(game.state[key] || 0)])),
    progress: { semester: game.state.semester, academicYear: game.player.academicYear, mainEventsCompleted: game.state.mainEventsCompleted, mainEventsTotal: game.state.mainEventsTotal },
    location: game.state.location,
    latestEvent: latest ? { eventKey: latest.eventKey, title: latest.title, type: latest.type, semester: latest.semesterNumber } : null,
    latestDecision: latest?.choices?.find((choice) => choice.id === latest.choiceId)?.label || latest?.choiceId || null,
    latestOutcome: latest?.outcome || null,
    recentHistory: resolved.slice(0, 8).map((event) => ({ eventKey: event.eventKey, type: event.type, title: event.title, semester: event.semesterNumber, decision: event.choices?.find((choice) => choice.id === event.choiceId)?.label || event.choiceId, outcome: event.outcome })),
    narrativeMemory: buildNarrativeMemory(game.events),
    retrievedContext: trustedCampusContext(retrievedContext)
  };
}
