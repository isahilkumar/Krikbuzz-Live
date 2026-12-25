import crypto from 'node:crypto';
import { createInitialMatchState, applyDelivery, scorePrediction } from '../cricket/scoring.js';
import { DEMO_MATCH_META, SECONDARY_MATCH_META } from '../cricket/data.js';
import { hashPassword } from '../auth/auth.js';
import { config } from '../config.js';

function parseJson(val, fallback = null) {
  if (val == null) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function rowToBall(row) {
  const score = parseJson(row.score_json, {});
  return {
    type: 'ball',
    matchId: row.match_id,
    cycle: row.match_cycle,
    seq: Number(row.seq),
    innings: Number(row.innings),
    over: Number(row.over_num),
    ballInOver: Number(row.ball_in_over),
    displayOver: row.display_over,
    legalBall: Boolean(row.legal_ball),
    runs: Number(row.runs),
    batsmanRuns: Number(row.batsman_runs),
    extras: Number(row.extras),
    extraType: row.extra_type || null,
    isWicket: Boolean(row.is_wicket),
    dismissalType: row.dismissal_type || null,
    dismissedBatter: row.dismissed_batter || null,
    batsman: row.batsman,
    nonStriker: row.non_striker,
    bowler: row.bowler,
    battingTeam: row.batting_team,
    bowlingTeam: row.bowling_team,
    badge: row.is_wicket
      ? 'W'
      : row.extra_type === 'wide'
        ? row.extras > 1 ? `${row.extras}WD` : 'WD'
        : row.extra_type === 'noball'
          ? row.batsman_runs > 0 ? `${row.batsman_runs}+NB` : 'NB'
          : row.extra_type === 'bye'
            ? `${row.extras}B`
            : row.extra_type === 'legbye'
              ? `${row.extras}LB`
              : String(row.batsman_runs),
    totalRuns: Number(row.total_runs),
    wickets: Number(row.wickets),
    legalBalls: Number(row.legal_balls),
    runRate: Number(row.run_rate),
    target: row.target != null ? Number(row.target) : null,
    score,
    commentary: row.commentary || null,
    commentarySource: row.commentary_source || null,
    timestamp: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

function rowToMatch(row) {
  return {
    id: row.id,
    title: row.title,
    teamA: row.team_a,
    teamAShort: row.team_a_short,
    teamB: row.team_b,
    teamBShort: row.team_b_short,
    venue: row.venue,
    format: row.format,
    oversPerInnings: Number(row.overs_per_innings),
    status: row.status,
    currentCycle: Number(row.current_cycle),
    lastSeq: Number(row.last_seq),
    tossSummary: row.toss_summary,
    state: parseJson(row.state_json, null),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

export class MySqlRepository {
  constructor(pool) {
    this.pool = pool;
    this.mode = 'mysql';
  }

  async seed() {
    // Seed admin user
    const existingAdmin = await this.getUserByEmail(config.admin.email);
    if (!existingAdmin) {
      await this.createUser({
        id: crypto.randomUUID(),
        email: config.admin.email,
        passwordHash: hashPassword(config.admin.password),
        name: config.admin.name,
        role: 'admin',
      });
    }

    // Seed demo always-live match
    const demo = await this.getMatch(DEMO_MATCH_META.id);
    if (!demo) {
      const initialState = createInitialMatchState(DEMO_MATCH_META.id, config.sim.oversPerInnings, 1);
      await this.pool.query(
        `INSERT INTO matches (id, title, team_a, team_a_short, team_b, team_b_short, venue, format, overs_per_innings, status, current_cycle, last_seq, toss_summary, state_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`,
        [
          DEMO_MATCH_META.id,
          DEMO_MATCH_META.title,
          DEMO_MATCH_META.teamA,
          DEMO_MATCH_META.teamAShort,
          DEMO_MATCH_META.teamB,
          DEMO_MATCH_META.teamBShort,
          DEMO_MATCH_META.venue,
          DEMO_MATCH_META.format,
          config.sim.oversPerInnings,
          'live',
          DEMO_MATCH_META.tossSummary,
          JSON.stringify(initialState),
        ]
      );
    }

    // Seed secondary match for richer match switcher UI
    const second = await this.getMatch(SECONDARY_MATCH_META.id);
    if (!second) {
      const secondState = createInitialMatchState(SECONDARY_MATCH_META.id, 20, 1);
      secondState.status = 'upcoming';
      await this.pool.query(
        `INSERT INTO matches (id, title, team_a, team_a_short, team_b, team_b_short, venue, format, overs_per_innings, status, current_cycle, last_seq, toss_summary, state_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`,
        [
          SECONDARY_MATCH_META.id,
          SECONDARY_MATCH_META.title,
          SECONDARY_MATCH_META.teamA,
          SECONDARY_MATCH_META.teamAShort,
          SECONDARY_MATCH_META.teamB,
          SECONDARY_MATCH_META.teamBShort,
          SECONDARY_MATCH_META.venue,
          SECONDARY_MATCH_META.format,
          20,
          'upcoming',
          SECONDARY_MATCH_META.tossSummary,
          JSON.stringify(secondState),
        ]
      );
    }
  }

  async ping() {
    await this.pool.query('SELECT 1');
    return true;
  }

  // ---- Users ----
  async getUserByEmail(email) {
    const [rows] = await this.pool.query('SELECT * FROM users WHERE email = ? LIMIT 1', [email.toLowerCase()]);
    return rows[0] || null;
  }

  async getUserById(id) {
    const [rows] = await this.pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
    return rows[0] || null;
  }

  async createUser({ id, email, passwordHash, name, role = 'fan' }) {
    await this.pool.query(
      'INSERT INTO users (id, email, password_hash, name, role) VALUES (?, ?, ?, ?, ?)',
      [id, email.toLowerCase(), passwordHash, name, role]
    );
    return this.getUserById(id);
  }

  // ---- Matches ----
  async listMatches() {
    const [rows] = await this.pool.query(
      "SELECT * FROM matches ORDER BY FIELD(status, 'live', 'upcoming', 'completed'), id ASC"
    );
    return rows.map(rowToMatch);
  }

  async getMatch(matchId) {
    const [rows] = await this.pool.query('SELECT * FROM matches WHERE id = ? LIMIT 1', [matchId]);
    return rows[0] ? rowToMatch(rows[0]) : null;
  }

  async resetMatchCycle(matchId, oversPerInnings = config.sim.oversPerInnings) {
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query('SELECT current_cycle, last_seq FROM matches WHERE id = ? FOR UPDATE', [matchId]);
      if (!rows[0]) {
        await conn.rollback();
        return null;
      }
      const nextCycle = Number(rows[0].current_cycle) + 1;
      const freshState = createInitialMatchState(matchId, oversPerInnings, nextCycle);
      await conn.query(
        'UPDATE matches SET current_cycle = ?, status = ?, state_json = ? WHERE id = ?',
        [nextCycle, 'live', JSON.stringify(freshState), matchId]
      );
      await conn.commit();
      return { cycle: nextCycle, lastSeq: Number(rows[0].last_seq), state: freshState };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  // ---- Balls (transactional monotonic seq) ----
  async recordDelivery(matchId, delivery = {}) {
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query(
        'SELECT current_cycle, last_seq, overs_per_innings, state_json FROM matches WHERE id = ? FOR UPDATE',
        [matchId]
      );
      if (!rows[0]) {
        await conn.rollback();
        return null;
      }

      const row = rows[0];
      let state = parseJson(row.state_json);
      let cycle = Number(row.current_cycle);

      // If match was upcoming, start it live
      if (!state || state.status === 'upcoming') {
        state = createInitialMatchState(matchId, Number(row.overs_per_innings), cycle);
      }
      // If demo match completed and caller requested auto-loop, caller resets cycle before calling
      if (state.status === 'completed') {
        cycle += 1;
        state = createInitialMatchState(matchId, Number(row.overs_per_innings), cycle);
      }

      const nextSeq = Number(row.last_seq) + 1;
      const { state: nextState, ball, events } = applyDelivery(state, nextSeq, delivery);

      await conn.query(
        `INSERT INTO balls (
          match_id, match_cycle, seq, innings, over_num, ball_in_over, display_over,
          legal_ball, runs, batsman_runs, extras, extra_type, is_wicket, dismissal_type,
          dismissed_batter, batsman, non_striker, bowler, batting_team, bowling_team,
          total_runs, wickets, legal_balls, run_rate, target, score_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          matchId,
          cycle,
          nextSeq,
          ball.innings,
          ball.over,
          ball.ballInOver,
          ball.displayOver,
          ball.legalBall ? 1 : 0,
          ball.runs,
          ball.batsmanRuns,
          ball.extras,
          ball.extraType,
          ball.isWicket ? 1 : 0,
          ball.dismissalType,
          ball.dismissedBatter,
          ball.batsman,
          ball.nonStriker,
          ball.bowler,
          ball.battingTeam,
          ball.bowlingTeam,
          ball.totalRuns,
          ball.wickets,
          ball.legalBalls,
          ball.runRate,
          ball.target,
          JSON.stringify(ball.score),
        ]
      );

      await conn.query(
        'UPDATE matches SET current_cycle = ?, last_seq = ?, status = ?, state_json = ? WHERE id = ?',
        [cycle, nextSeq, nextState.status === 'completed' ? 'completed' : 'live', JSON.stringify(nextState), matchId]
      );

      // Score pending predictions if an over completed
      let scoredPredictions = [];
      if (events.completedOver) {
        const { innings, over, runs } = events.completedOver;
        const [pending] = await conn.query(
          `SELECT id, user_id, bucket FROM predictions
           WHERE match_id = ? AND match_cycle = ? AND innings = ? AND over_num = ? AND status = 'pending'`,
          [matchId, cycle, innings, over]
        );
        for (const p of pending) {
          const result = scorePrediction(p.bucket, runs);
          await conn.query(
            `UPDATE predictions
             SET actual_runs = ?, actual_bucket = ?, points = ?, status = 'scored', scored_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [runs, result.actualBucket, result.points, p.id]
          );
          scoredPredictions.push({
            id: p.id,
            userId: p.user_id,
            innings,
            over,
            predictedBucket: p.bucket,
            actualRuns: runs,
            actualBucket: result.actualBucket,
            points: result.points,
            outcome: result.outcome,
          });
        }
      }

      await conn.commit();
      return { ball, state: nextState, events, scoredPredictions };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async updateBallCommentary(matchId, seq, commentary, source = 'grounded') {
    await this.pool.query(
      'UPDATE balls SET commentary = ?, commentary_source = ? WHERE match_id = ? AND seq = ?',
      [commentary, source, matchId, seq]
    );
  }

  async getBallsSince(matchId, sinceSeq = 0, limit = 500) {
    const safeSince = Math.max(0, Number(sinceSeq) || 0);
    const safeLimit = Math.min(2000, Math.max(1, Number(limit) || 500));
    const [rows] = await this.pool.query(
      'SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?',
      [matchId, safeSince, safeLimit]
    );
    return rows.map(rowToBall);
  }

  async getRecentBalls(matchId, limit = 40) {
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 40));
    const [rows] = await this.pool.query(
      'SELECT * FROM balls WHERE match_id = ? ORDER BY seq DESC LIMIT ?',
      [matchId, safeLimit]
    );
    return rows.reverse().map(rowToBall);
  }

  // ---- Predictions & Leaderboard ----
  async createPrediction({ id, matchId, cycle, userId, innings, over, bucket }) {
    await this.pool.query(
      `INSERT INTO predictions (id, match_id, match_cycle, user_id, innings, over_num, bucket, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [id, matchId, cycle, userId, innings, over, bucket]
    );
    return {
      id,
      matchId,
      cycle,
      userId,
      innings,
      over,
      bucket,
      status: 'pending',
      points: null,
      actualRuns: null,
      actualBucket: null,
      createdAt: new Date().toISOString(),
    };
  }

  async getUserPredictions(matchId, userId) {
    const [rows] = await this.pool.query(
      `SELECT id, match_id, match_cycle, user_id, innings, over_num, bucket,
              actual_runs, actual_bucket, points, status, created_at, scored_at
       FROM predictions
       WHERE match_id = ? AND user_id = ?
       ORDER BY match_cycle DESC, innings DESC, over_num DESC
       LIMIT 50`,
      [matchId, userId]
    );
    return rows.map((r) => ({
      id: r.id,
      matchId: r.match_id,
      cycle: Number(r.match_cycle),
      userId: r.user_id,
      innings: Number(r.innings),
      over: Number(r.over_num),
      bucket: r.bucket,
      actualRuns: r.actual_runs != null ? Number(r.actual_runs) : null,
      actualBucket: r.actual_bucket || null,
      points: r.points != null ? Number(r.points) : null,
      status: r.status,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  }

  async getLeaderboard(matchId, limit = 50) {
    const [rows] = await this.pool.query(
      `SELECT
         u.id AS user_id,
         u.name AS user_name,
         COALESCE(SUM(CASE WHEN p.status = 'scored' THEN p.points ELSE 0 END), 0) AS total_points,
         SUM(CASE WHEN p.status = 'scored' AND p.points = 10 THEN 1 ELSE 0 END) AS exact_hits,
         SUM(CASE WHEN p.status = 'scored' AND p.points = 3 THEN 1 ELSE 0 END) AS close_hits,
         COUNT(p.id) AS total_predictions,
         SUM(CASE WHEN p.status = 'scored' THEN 1 ELSE 0 END) AS scored_predictions
       FROM predictions p
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = ?
       GROUP BY u.id, u.name
       ORDER BY total_points DESC, exact_hits DESC, close_hits DESC, u.name ASC
       LIMIT ?`,
      [matchId, limit]
    );
    return rows.map((r, idx) => ({
      rank: idx + 1,
      userId: r.user_id,
      name: r.user_name,
      points: Number(r.total_points),
      exactHits: Number(r.exact_hits),
      closeHits: Number(r.close_hits),
      totalPredictions: Number(r.total_predictions),
      scoredPredictions: Number(r.scored_predictions),
    }));
  }

  // ---- Chat ----
  async createChatMessage({ id, matchId, userId, userName, userRole, text }) {
    await this.pool.query(
      `INSERT INTO chat_messages (id, match_id, user_id, user_name, user_role, text, moderation_status)
       VALUES (?, ?, ?, ?, ?, ?, 'approved')`,
      [id, matchId, userId, userName, userRole, text]
    );
    return {
      id,
      matchId,
      userId,
      userName,
      userRole,
      text,
      timestamp: new Date().toISOString(),
    };
  }

  async deleteChatMessage(matchId, msgId, requesterUser) {
    const [rows] = await this.pool.query(
      'SELECT id, user_id FROM chat_messages WHERE id = ? AND match_id = ? LIMIT 1',
      [msgId, matchId]
    );
    if (!rows[0]) return { status: 'not_found' };
    if (rows[0].user_id !== requesterUser.id && requesterUser.role !== 'admin') {
      return { status: 'forbidden' };
    }
    await this.pool.query('DELETE FROM chat_messages WHERE id = ? AND match_id = ?', [msgId, matchId]);
    return { status: 'deleted', id: msgId };
  }

  async getRecentChat(matchId, limit = 60) {
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 60));
    const [rows] = await this.pool.query(
      'SELECT * FROM chat_messages WHERE match_id = ? ORDER BY created_at DESC LIMIT ?',
      [matchId, safeLimit]
    );
    return rows.reverse().map((r) => ({
      id: r.id,
      matchId: r.match_id,
      userId: r.user_id,
      userName: r.user_name,
      userRole: r.user_role,
      text: r.text,
      timestamp: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  }

  // ---- Innings summaries (G2) ----
  async saveInningsSummary({ id, matchId, cycle, innings, battingTeam, summary, highlights, source }) {
    await this.pool.query(
      `INSERT INTO innings_summaries (id, match_id, match_cycle, innings, batting_team, summary_text, highlights_json, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         summary_text = VALUES(summary_text),
         highlights_json = VALUES(highlights_json),
         source = VALUES(source)`,
      [id, matchId, cycle, innings, battingTeam, summary, JSON.stringify(highlights), source]
    );
    return {
      id,
      matchId,
      cycle,
      innings,
      battingTeam,
      summary,
      highlights,
      source,
      timestamp: new Date().toISOString(),
    };
  }

  async getInningsSummaries(matchId) {
    const [rows] = await this.pool.query(
      'SELECT * FROM innings_summaries WHERE match_id = ? ORDER BY match_cycle DESC, innings DESC LIMIT 10',
      [matchId]
    );
    return rows.map((r) => ({
      id: r.id,
      matchId: r.match_id,
      cycle: Number(r.match_cycle),
      innings: Number(r.innings),
      battingTeam: r.batting_team,
      summary: r.summary_text,
      highlights: parseJson(r.highlights_json, []),
      source: r.source,
      timestamp: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  }

  async close() {
    await this.pool.end();
  }
}
