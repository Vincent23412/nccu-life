import { randomUUID } from 'node:crypto';
import { pool } from '../config/clients.js';
import { GAME_RULES } from '../config/gameRules.js';

function toGame(row, events, actionHistory) {
  const state = {
    money: row.money,
    energy: row.energy,
    stress: row.stress,
    happiness: row.happiness,
    academic: row.academic,
    social: row.social,
    credits: row.credits,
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
    currentEvent: pendingEvent || events[0] || null,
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

  async create({ playerName, department, academicYear }) {
    const id = randomUUID();
    return this.withTransaction(async (client) => {
      await client.query('INSERT INTO games(id,player_name,major) VALUES($1,$2,$3)', [id, playerName, department]);
      await client.query('INSERT INTO characters(game_id,name,major,academic_year) VALUES($1,$2,$3,$4)', [id, playerName, department, academicYear]);
      const s = GAME_RULES.initial;
      await client.query(`INSERT INTO game_states(game_id,money,energy,stress,happiness,academic,social,credits,semester,week,day,period,location)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`, [id,s.money,s.energy,s.stress,s.happiness,s.academic,s.social,s.credits,s.semester,s.week,s.day,s.period,s.location]);
      return this.load(client, id);
    });
  },

  async list() {
    const { rows } = await pool.query(`SELECT g.id AS game_id,g.player_name,COALESCE(c.major,g.major) AS department,c.academic_year,g.created_at,
      s.money,s.energy,s.stress,s.happiness,s.academic,s.social,s.credits,s.semester,s.week,s.day,s.period,s.location,g.version
      FROM games g JOIN game_states s ON s.game_id=g.id LEFT JOIN characters c ON c.game_id=g.id
      ORDER BY g.created_at DESC`);
    return rows.map((row) => ({ gameId: row.game_id, player: { name: row.player_name, department: row.department || row.major, major: row.department || row.major, academicYear: row.academic_year || 1 }, state: {
      money: row.money, energy: row.energy, stress: row.stress, happiness: row.happiness, academic: row.academic, social: row.social, credits: row.credits,
      semester: row.semester, week: row.week, day: row.day, period: row.period, location: row.location
    }, version: row.version, createdAt: row.created_at }));
  },

  async get(id) {
    return this.load(pool, id);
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
      s.money,s.energy,s.stress,s.happiness,s.academic,s.social,s.credits,s.semester,s.week,s.day,s.period,s.location
      FROM games g JOIN game_states s ON s.game_id=g.id LEFT JOIN characters c ON c.game_id=g.id WHERE g.id=$1`, [id]);
    if (!rows.length) return null;
    const [eventResult, historyResult] = await Promise.all([
      client.query(`SELECT id,event_key,title,description,category,status,choices,choice_id,effects,action_id,created_at
        FROM game_events WHERE game_id=$1 ORDER BY created_at DESC,id DESC`, [id]),
      client.query(`SELECT id,action_id,action_name,period_before,period_after,state_before,state_after,effects,created_at
        FROM game_action_history WHERE game_id=$1 ORDER BY created_at DESC,id DESC`, [id])
    ]);
    const events = eventResult.rows.map((event) => ({
      id: event.id, eventKey: event.event_key, title: event.title, description: event.description, category: event.category,
      status: event.status, choices: event.choices, choiceId: event.choice_id, effects: event.effects, actionId: event.action_id, createdAt: event.created_at
    }));
    const actionHistory = historyResult.rows.map((action) => ({
      id: action.id, actionId: action.action_id, actionName: action.action_name, periodBefore: action.period_before,
      periodAfter: action.period_after, stateBefore: action.state_before, stateAfter: action.state_after, effects: action.effects, createdAt: action.created_at
    }));
    return toGame(rows[0], events, actionHistory);
  },

  async saveState(client, gameId, state, academicYear) {
    await client.query(`UPDATE game_states SET money=$2,energy=$3,stress=$4,happiness=$5,academic=$6,social=$7,credits=$8,
      semester=$9,week=$10,day=$11,period=$12,location=$13,updated_at=now() WHERE game_id=$1`,
    [gameId,state.money,state.energy,state.stress,state.happiness,state.academic,state.social,state.credits,state.semester,state.week,state.day,state.period,state.location]);
    await client.query('UPDATE characters SET academic_year=$2 WHERE game_id=$1', [gameId, academicYear]);
    await client.query('UPDATE games SET version=version+1,updated_at=now() WHERE id=$1', [gameId]);
  },

  async findActionByRequestId(client, gameId, requestId) {
    const { rows } = await client.query('SELECT result_json FROM game_action_history WHERE game_id=$1 AND request_id=$2', [gameId, requestId]);
    return rows[0]?.result_json || null;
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
    const { rows } = await client.query(`INSERT INTO game_events(game_id,event_type,event_key,category,status,title,description,choices,effects,action_id)
      VALUES($1,'story',$2,$3,'pending',$4,$5,$6,$7,$8) RETURNING id`, [gameId,event.id,event.category,event.title,event.description,JSON.stringify(event.choices),event.effects || {},actionId]);
    return rows[0].id;
  },

  async getEventForUpdate(client, gameId, eventId) {
    const { rows } = await client.query(`SELECT id,event_key,title,description,category,status,choices,choice_id,effects,action_id,created_at
      FROM game_events WHERE game_id=$1 AND id=$2 FOR UPDATE`, [gameId,eventId]);
    return rows[0] || null;
  },

  async resolveEvent(client, eventId, choiceId, effects, choices = null) {
    await client.query(`UPDATE game_events SET status='resolved',choice_id=$2,effects=$3,choices=COALESCE($4::jsonb,choices),resolved_at=now() WHERE id=$1`, [eventId,choiceId,effects,choices === null ? null : JSON.stringify(choices)]);
  }
};
