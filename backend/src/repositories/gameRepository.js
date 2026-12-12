import { randomUUID } from 'node:crypto';
import { pool } from '../config/clients.js';
import { GAME_RULES } from '../config/gameRules.js';
import { EVENT_DEFINITIONS } from '../config/eventDefinitions.js';
import { ADVANCED_EVENTS } from '../config/advancedEvents.js';
import { planMainEvents } from '../game/progression.js';

function toGame(row, events, actionHistory) {
  const state = {
    money: row.money,
    energy: row.energy,
    stress: row.stress,
    happiness: row.happiness,
    academic: row.academic,
    skills: row.skills,
    social: row.social,
    experience: row.experience,
    credits: row.credits,
    mainEventsCompleted: row.main_events_completed,
    mainEventsTotal: row.main_events_total,
    advancedEventsCompleted: row.advanced_events_completed,
    randomEventsCompleted: row.random_events_completed,
    gameStatus: row.game_status,
    graduationResult: row.graduation_result,
    semester: row.semester,
    week: row.week,
    day: row.day,
    period: row.period,
    location: row.location
  };
  const pendingEvent = events.find((event) => event.status === 'pending') || null;
  return {
    gameId: row.game_id,
    version: row.version,
    player: { name: row.player_name, department: row.department, major: row.department, academicYear: row.academic_year },
    state,
    currentEvent: pendingEvent,
    pendingEvent,
    events,
    actionHistory,
    createdAt: row.created_at
  };
}

export const gameRepository = {
  async withTransaction(work) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async create({ playerName, department, academicYear, random = Math.random }) {
    const id = randomUUID();
    return this.withTransaction(async (client) => {
      await client.query("INSERT INTO games(id,player_name,major,status) VALUES($1,$2,$3,'in_progress')", [id, playerName, department]);
      await client.query('INSERT INTO characters(game_id,name,major,academic_year) VALUES($1,$2,$3,$4)', [id, playerName, department, academicYear]);
      const s = GAME_RULES.initial;
      await client.query(`INSERT INTO game_states(game_id,money,energy,stress,happiness,academic,skills,social,experience,credits,semester,week,day,period,location,main_events_total,game_status)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`, [id,s.money,s.energy,s.stress,s.happiness,s.academic,s.skills,s.social,s.experience,s.credits,s.semester,s.week,s.day,s.period,s.location,s.mainEventsTotal,s.gameStatus]);
      const plan = planMainEvents(EVENT_DEFINITIONS, random);
      for (const event of plan) await this.insertScheduledEvent(client, id, event, event.semesterNumber === 1 && event.eventIndex === 1 ? 'pending' : 'scheduled');
      for (const event of ADVANCED_EVENTS) await this.insertScheduledEvent(client, id, event, 'locked');
      return this.load(client, id);
    });
  },

  async list() {
    const { rows } = await pool.query(`SELECT g.id AS game_id,g.player_name,COALESCE(c.major,g.major) AS department,c.academic_year,g.created_at,
      s.money,s.energy,s.stress,s.happiness,s.academic,s.skills,s.social,s.experience,s.credits,s.semester,s.week,s.day,s.period,s.location,
      s.main_events_completed,s.main_events_total,s.advanced_events_completed,s.random_events_completed,s.game_status,s.graduation_result,g.version
      FROM games g JOIN game_states s ON s.game_id=g.id LEFT JOIN characters c ON c.game_id=g.id
      ORDER BY g.created_at DESC`);
    return rows.map((row) => ({ gameId: row.game_id, player: { name: row.player_name, department: row.department || row.major, major: row.department || row.major, academicYear: row.academic_year || 1 }, state: {
      money: row.money, energy: row.energy, stress: row.stress, happiness: row.happiness, academic: row.academic, skills: row.skills, social: row.social, experience: row.experience, credits: row.credits,
      mainEventsCompleted: row.main_events_completed, mainEventsTotal: row.main_events_total, advancedEventsCompleted: row.advanced_events_completed, randomEventsCompleted: row.random_events_completed, gameStatus: row.game_status, graduationResult: row.graduation_result,
      semester: row.semester, week: row.week, day: row.day, period: row.period, location: row.location
    }, version: row.version, createdAt: row.created_at }));
  },

  async get(id) {
    return this.load(pool, id);
  },

  async ensureMainPlan(id, random = Math.random) {
    return this.withTransaction(async (client) => {
      if (!await this.lockGame(client, id)) return null;
      const { rows } = await client.query("SELECT count(*)::int AS count FROM game_events WHERE game_id=$1 AND event_type='MAIN'", [id]);
      if (rows[0].count === 0) {
        const { rows: pending } = await client.query("SELECT id FROM game_events WHERE game_id=$1 AND status='pending' LIMIT 1", [id]);
        const plan = planMainEvents(EVENT_DEFINITIONS, random);
        for (const event of plan) await this.insertScheduledEvent(client, id, event, !pending.length && event.semesterNumber === 1 && event.eventIndex === 1 ? 'pending' : 'scheduled');
        await client.query("UPDATE game_states SET main_events_completed=0,main_events_total=20,game_status='in_progress',semester='大一上' WHERE game_id=$1", [id]);
      }
      return this.load(client, id);
    });
  },

  async delete(id) {
    const { rowCount } = await pool.query('DELETE FROM games WHERE id=$1', [id]);
    return rowCount > 0;
  },

  async lockGame(client, id) {
    const { rowCount } = await client.query('SELECT id FROM games WHERE id=$1 FOR UPDATE', [id]);
    return rowCount > 0;
  },

  async load(client, id) {
    const { rows } = await client.query(`SELECT g.id AS game_id,g.player_name,COALESCE(c.major,g.major) AS department,c.academic_year,g.created_at,g.version,
      s.money,s.energy,s.stress,s.happiness,s.academic,s.skills,s.social,s.experience,s.credits,s.semester,s.week,s.day,s.period,s.location,
      s.main_events_completed,s.main_events_total,s.advanced_events_completed,s.random_events_completed,s.game_status,s.graduation_result
      FROM games g JOIN game_states s ON s.game_id=g.id LEFT JOIN characters c ON c.game_id=g.id WHERE g.id=$1`, [id]);
    if (!rows.length) return null;
    const [eventResult, historyResult] = await Promise.all([
      client.query(`SELECT id,event_key,event_type,title,description,category,status,choices,choice_id,effects,action_id,created_at,resolved_at,semester_number,event_index,outcome,stats_before,stats_after,event_tags,unlocked_at,triggered_at,successful,definition
        FROM game_events WHERE game_id=$1 ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'resolved' THEN 1 WHEN 'locked' THEN 2 ELSE 3 END,CASE WHEN status='resolved' THEN resolved_at END DESC NULLS LAST,semester_number NULLS LAST,event_index NULLS LAST,created_at DESC,id DESC`, [id]),
      client.query(`SELECT id,action_id,action_name,period_before,period_after,state_before,state_after,effects,created_at
        FROM game_action_history WHERE game_id=$1 ORDER BY created_at DESC,id DESC`, [id])
    ]);
    const events = eventResult.rows.map((event) => ({
      id: event.id, eventKey: event.event_key, type: event.event_type === 'story' ? 'RANDOM' : event.event_type, title: event.title, description: event.description, category: event.category,
      status: event.status, choices: event.choices, choiceId: event.choice_id, effects: event.effects, actionId: event.action_id, createdAt: event.created_at,
      semesterNumber: event.semester_number, eventIndex: event.event_index, outcome: event.outcome, statsBefore: event.stats_before, statsAfter: event.stats_after, tags: event.event_tags, unlockedAt: event.unlocked_at, triggeredAt: event.triggered_at, successful: event.successful, definition: event.definition
    }));
    const actionHistory = historyResult.rows.map((action) => ({
      id: action.id, actionId: action.action_id, actionName: action.action_name, periodBefore: action.period_before,
      periodAfter: action.period_after, stateBefore: action.state_before, stateAfter: action.state_after, effects: action.effects, createdAt: action.created_at
    }));
    return toGame(rows[0], events, actionHistory);
  },

  async saveState(client, gameId, state, academicYear) {
    await client.query(`UPDATE game_states SET money=$2,energy=$3,stress=$4,happiness=$5,academic=$6,skills=$7,social=$8,experience=$9,credits=$10,
      semester=$11,week=$12,day=$13,period=$14,location=$15,main_events_completed=$16,main_events_total=$17,advanced_events_completed=$18,random_events_completed=$19,game_status=$20,graduation_result=$21,updated_at=now() WHERE game_id=$1`,
    [gameId,state.money,state.energy,state.stress,state.happiness,state.academic,state.skills,state.social,state.experience,state.credits,state.semester,state.week,state.day,state.period,state.location,state.mainEventsCompleted,state.mainEventsTotal,state.advancedEventsCompleted,state.randomEventsCompleted,state.gameStatus,state.graduationResult]);
    await client.query('UPDATE characters SET academic_year=$2 WHERE game_id=$1', [gameId, academicYear]);
    await client.query('UPDATE games SET status=$2,version=version+1,updated_at=now() WHERE id=$1', [gameId,state.gameStatus]);
  },

  async findActionByRequestId(client, gameId, requestId) {
    const { rows } = await client.query('SELECT result_json FROM game_action_history WHERE game_id=$1 AND request_id=$2', [gameId, requestId]);
    return rows[0]?.result_json || null;
  },

  async findEventResultByRequestId(client, gameId, requestId) {
    const { rows } = await client.query('SELECT result_json FROM game_events WHERE game_id=$1 AND request_id=$2', [gameId,requestId]);
    return rows[0]?.result_json || null;
  },

  async getEventResultByRequestId(gameId, requestId) {
    const { rows } = await pool.query('SELECT result_json FROM game_events WHERE game_id=$1 AND request_id=$2', [gameId,requestId]);
    return rows[0]?.result_json || null;
  },

  async getLatestNarrative(gameId) {
    const { rows } = await pool.query(`SELECT id,narrative_json FROM game_events WHERE game_id=$1 AND status='resolved' ORDER BY resolved_at DESC,id DESC LIMIT 1`, [gameId]);
    return rows[0] ? { eventId: rows[0].id, narrative: rows[0].narrative_json } : null;
  },

  async saveNarrative(eventId, narrative) {
    await pool.query(`UPDATE game_events SET narrative_json=$2 WHERE id=$1 AND status='resolved' AND narrative_json IS NULL`, [eventId, narrative]);
    const { rows } = await pool.query('SELECT narrative_json FROM game_events WHERE id=$1', [eventId]);
    return rows[0]?.narrative_json || narrative;
  },

  async insertAction(client, data) {
    const { rows } = await client.query(`INSERT INTO game_action_history(game_id,action_id,action_name,period_before,period_after,state_before,state_after,effects,request_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, [data.gameId,data.actionId,data.actionName,data.periodBefore,data.periodAfter,data.stateBefore,data.stateAfter,data.effects,data.requestId]);
    return rows[0].id;
  },

  async saveActionResult(client, actionHistoryId, result) {
    await client.query('UPDATE game_action_history SET result_json=$2 WHERE id=$1', [actionHistoryId, result]);
  },

  async insertEvent(client, gameId, event, actionId) {
    const { rows } = await client.query(`INSERT INTO game_events(game_id,event_type,event_key,category,status,title,description,choices,effects,action_id,semester_number,event_index,event_tags,unlocked_at,triggered_at,definition)
      VALUES($1,$2,$3,$4,'pending',$5,$6,$7,$8,$9,$10,$11,$12,now(),now(),$13) RETURNING id`, [gameId,event.type || 'RANDOM',event.id,event.category,event.title,event.description,JSON.stringify(event.choices),event.effects || {},actionId,event.semesterNumber ?? null,event.eventIndex ?? null,JSON.stringify(event.tags || []),event]);
    return rows[0].id;
  },

  async insertScheduledEvent(client, gameId, event, status) {
    const { rows } = await client.query(`INSERT INTO game_events(game_id,event_type,event_key,category,status,title,description,choices,effects,semester_number,event_index,event_tags,unlocked_at,triggered_at,definition)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,'{}'::jsonb,$9,$10,$11,CASE WHEN $5='pending' THEN now() ELSE NULL END,CASE WHEN $5='pending' THEN now() ELSE NULL END,$12) RETURNING id`,
    [gameId,event.type || 'MAIN',event.id,event.category,status,event.title,event.description,JSON.stringify(event.choices),event.semesterNumber ?? null,event.eventIndex ?? null,JSON.stringify(event.tags || []),event]);
    return rows[0].id;
  },

  async activateNextMainEvent(client, gameId) {
    const { rows } = await client.query(`UPDATE game_events SET status='pending',unlocked_at=now(),triggered_at=now()
      WHERE id=(SELECT id FROM game_events WHERE game_id=$1 AND event_type='MAIN' AND status='scheduled' ORDER BY semester_number,event_index LIMIT 1)
      RETURNING id,semester_number,event_index`, [gameId]);
    return rows[0] || null;
  },

  async activateAdvancedEvent(client, gameId, eventKey) {
    const { rows } = await client.query(`UPDATE game_events SET status='pending',unlocked_at=now(),triggered_at=now()
      WHERE game_id=$1 AND event_key=$2 AND status='locked' RETURNING id`, [gameId,eventKey]);
    return rows[0]?.id || null;
  },

  async getEventForUpdate(client, gameId, eventId) {
    const { rows } = await client.query(`SELECT id,event_key,event_type,title,description,category,status,choices,choice_id,effects,action_id,created_at,semester_number,event_index,outcome,stats_before,stats_after,event_tags,unlocked_at,triggered_at,successful,definition
      FROM game_events WHERE game_id=$1 AND id=$2 FOR UPDATE`, [gameId,eventId]);
    return rows[0] || null;
  },

  async resolveEvent(client, eventId, choiceId, effects, metadata = {}) {
    await client.query(`UPDATE game_events SET status='resolved',choice_id=$2,effects=$3,choices=COALESCE($4::jsonb,choices),outcome=$5,stats_before=$6,stats_after=$7,successful=$8,request_id=$9,resolved_at=now() WHERE id=$1`,
      [eventId,choiceId,effects,metadata.choices === undefined ? null : JSON.stringify(metadata.choices),metadata.outcome || null,metadata.statsBefore || null,metadata.statsAfter || null,metadata.successful ?? null,metadata.requestId || null]);
  },

  async saveEventResult(client, eventId, result) {
    await client.query('UPDATE game_events SET result_json=$2 WHERE id=$1',[eventId,result]);
  }
};
