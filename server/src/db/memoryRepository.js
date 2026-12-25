import crypto from 'node:crypto';
import { createInitialMatchState, applyDelivery, scorePrediction } from '../cricket/scoring.js';
import { DEMO_MATCH_META, SECONDARY_MATCH_META } from '../cricket/data.js';
import { hashPassword } from '../auth/auth.js';
import { config } from '../config.js';

/**
 * In-memory repository matching MySqlRepository's exact interface.
 * Used exclusively when DB_MODE=memory (e.g. automated contract tests without a running MySQL server).
 * Production default is MySQL 8 via MySqlRepository.
 */
export class MemoryRepository {
  constructor() {
    this.mode = 'memory';
    this.users = new Map();
    this.usersByEmail = new Map();
    this.matches = new Map();
    this.balls = new Map(); // matchId -> array
    this.predictions = new Map(); // matchId -> array
    this.predictionKeys = new Set();
    this.chat = new Map(); // matchId -> array
    this.summaries = new Map(); // matchId -> array
  }

  async seed() {
    if (!this.usersByEmail.has(config.admin.email)) {
      await this.createUser({
        id: crypto.randomUUID(),
        email: config.admin.email,
        passwordHash: hashPassword(config.admin.password),
        name: config.admin.name,
        role: 'admin',
      });
    }
    if (!this.matches.has(DEMO_MATCH_META.id)) {
      const state = createInitialMatchState(DEMO_MATCH_META.id, config.sim.oversPerInnings, 1);
      this.matches.set(DEMO_MATCH_META.id, {
        ...DEMO_MATCH_META,
        oversPerInnings: config.sim.oversPerInnings,
        currentCycle: 1,
        lastSeq: 0,
        state,
        updatedAt: new Date().toISOString(),
      });
      this.balls.set(DEMO_MATCH_META.id, []);
      this.predictions.set(DEMO_MATCH_META.id, []);
      this.chat.set(DEMO_MATCH_META.id, []);
      this.summaries.set(DEMO_MATCH_META.id, []);
    }
    if (!this.matches.has(SECONDARY_MATCH_META.id)) {
      const state = createInitialMatchState(SECONDARY_MATCH_META.id, 20, 1);
      state.status = 'upcoming';
      this.matches.set(SECONDARY_MATCH_META.id, {
        ...SECONDARY_MATCH_META,
        oversPerInnings: 20,
        currentCycle: 1,
        lastSeq: 0,
        state,
        updatedAt: new Date().toISOString(),
      });
      this.balls.set(SECONDARY_MATCH_META.id, []);
      this.predictions.set(SECONDARY_MATCH_META.id, []);
      this.chat.set(SECONDARY_MATCH_META.id, []);
      this.summaries.set(SECONDARY_MATCH_META.id, []);
    }
  }

  async ping() {
    return true;
  }

  async getUserByEmail(email) {
    return this.usersByEmail.get(email.toLowerCase()) || null;
  }

  async getUserById(id) {
    return this.users.get(id) || null;
  }

  async createUser({ id, email, passwordHash, name, role = 'fan' }) {
    const normalized = email.toLowerCase();
    if (this.usersByEmail.has(normalized)) {
      const err = new Error('Duplicate email');
      err.code = 'ER_DUP_ENTRY';
      throw err;
    }
    const user = {
      id,
      email: normalized,
      password_hash: passwordHash,
      name,
      role,
      created_at: new Date().toISOString(),
    };
    this.users.set(id, user);
    this.usersByEmail.set(normalized, user);
    return user;
  }

  async listMatches() {
    return Array.from(this.matches.values()).sort((a, b) => {
      const order = { live: 0, upcoming: 1, completed: 2 };
      return (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.id.localeCompare(b.id);
    });
  }

  async getMatch(matchId) {
    return this.matches.get(matchId) || null;
  }

  async resetMatchCycle(matchId, oversPerInnings = config.sim.oversPerInnings) {
    const m = this.matches.get(matchId);
    if (!m) return null;
    m.currentCycle += 1;
    m.status = 'live';
    m.state = createInitialMatchState(matchId, oversPerInnings, m.currentCycle);
    m.updatedAt = new Date().toISOString();
    return { cycle: m.currentCycle, lastSeq: m.lastSeq, state: m.state };
  }

  async recordDelivery(matchId, delivery = {}) {
    const m = this.matches.get(matchId);
    if (!m) return null;

    let state = m.state;
    if (!state || state.status === 'upcoming') {
      state = createInitialMatchState(matchId, m.oversPerInnings, m.currentCycle);
    }
    if (state.status === 'completed') {
      m.currentCycle += 1;
      state = createInitialMatchState(matchId, m.oversPerInnings, m.currentCycle);
    }

    const nextSeq = m.lastSeq + 1;
    const { state: nextState, ball, events } = applyDelivery(state, nextSeq, delivery);
    m.lastSeq = nextSeq;
    m.status = nextState.status === 'completed' ? 'completed' : 'live';
    m.state = nextState;
    m.updatedAt = ball.timestamp;

    const list = this.balls.get(matchId) || [];
    list.push(ball);
    this.balls.set(matchId, list);

    const scoredPredictions = [];
    if (events.completedOver) {
      const { innings, over, runs } = events.completedOver;
      const preds = this.predictions.get(matchId) || [];
      for (const p of preds) {
        if (p.cycle === m.currentCycle && p.innings === innings && p.over === over && p.status === 'pending') {
          const result = scorePrediction(p.bucket, runs);
          p.actualRuns = runs;
          p.actualBucket = result.actualBucket;
          p.points = result.points;
          p.status = 'scored';
          p.scoredAt = new Date().toISOString();
          scoredPredictions.push({
            id: p.id,
            userId: p.userId,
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
    }

    return { ball, state: nextState, events, scoredPredictions };
  }

  async updateBallCommentary(matchId, seq, commentary, source = 'grounded') {
    const list = this.balls.get(matchId) || [];
    const target = list.find((b) => b.seq === seq);
    if (target) {
      target.commentary = commentary;
      target.commentarySource = source;
    }
  }

  async getBallsSince(matchId, sinceSeq = 0, limit = 500) {
    const safeSince = Math.max(0, Number(sinceSeq) || 0);
    const safeLimit = Math.min(2000, Math.max(1, Number(limit) || 500));
    const list = this.balls.get(matchId) || [];
    return list.filter((b) => b.seq > safeSince).slice(0, safeLimit);
  }

  async getRecentBalls(matchId, limit = 40) {
    const list = this.balls.get(matchId) || [];
    return list.slice(-limit);
  }

  async createPrediction({ id, matchId, cycle, userId, innings, over, bucket }) {
    const key = `${matchId}:${cycle}:${userId}:${innings}:${over}`;
    if (this.predictionKeys.has(key)) {
      const err = new Error('Duplicate prediction');
      err.code = 'ER_DUP_ENTRY';
      throw err;
    }
    this.predictionKeys.add(key);
    const record = {
      id,
      matchId,
      cycle,
      userId,
      innings,
      over,
      bucket,
      actualRuns: null,
      actualBucket: null,
      points: null,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    const preds = this.predictions.get(matchId) || [];
    preds.push(record);
    this.predictions.set(matchId, preds);
    return { ...record };
  }

  async getUserPredictions(matchId, userId) {
    const preds = this.predictions.get(matchId) || [];
    return preds
      .filter((p) => p.userId === userId)
      .sort((a, b) => b.cycle - a.cycle || b.innings - a.innings || b.over - a.over)
      .slice(0, 50);
  }

  async getLeaderboard(matchId, limit = 50) {
    const preds = this.predictions.get(matchId) || [];
    const byUser = new Map();
    for (const p of preds) {
      if (!byUser.has(p.userId)) {
        const user = this.users.get(p.userId);
        byUser.set(p.userId, {
          userId: p.userId,
          name: user?.name || 'Fan',
          points: 0,
          exactHits: 0,
          closeHits: 0,
          totalPredictions: 0,
          scoredPredictions: 0,
        });
      }
      const entry = byUser.get(p.userId);
      entry.totalPredictions += 1;
      if (p.status === 'scored') {
        entry.scoredPredictions += 1;
        entry.points += p.points || 0;
        if (p.points === 10) entry.exactHits += 1;
        if (p.points === 3) entry.closeHits += 1;
      }
    }
    return Array.from(byUser.values())
      .sort((a, b) => b.points - a.points || b.exactHits - a.exactHits || b.closeHits - a.closeHits || a.name.localeCompare(b.name))
      .slice(0, limit)
      .map((entry, idx) => ({ rank: idx + 1, ...entry }));
  }

  async createChatMessage({ id, matchId, userId, userName, userRole, text }) {
    const msg = {
      id,
      matchId,
      userId,
      userName,
      userRole,
      text,
      timestamp: new Date().toISOString(),
    };
    const list = this.chat.get(matchId) || [];
    list.push(msg);
    this.chat.set(matchId, list);
    return msg;
  }

  async deleteChatMessage(matchId, msgId, requesterUser) {
    const list = this.chat.get(matchId) || [];
    const idx = list.findIndex((m) => m.id === msgId);
    if (idx === -1) return { status: 'not_found' };
    if (list[idx].userId !== requesterUser.id && requesterUser.role !== 'admin') {
      return { status: 'forbidden' };
    }
    list.splice(idx, 1);
    return { status: 'deleted', id: msgId };
  }

  async getRecentChat(matchId, limit = 60) {
    const list = this.chat.get(matchId) || [];
    return list.slice(-limit);
  }

  async saveInningsSummary({ id, matchId, cycle, innings, battingTeam, summary, highlights, source }) {
    const record = {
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
    const list = this.summaries.get(matchId) || [];
    const idx = list.findIndex((s) => s.cycle === cycle && s.innings === innings);
    if (idx >= 0) list[idx] = record;
    else list.unshift(record);
    this.summaries.set(matchId, list);
    return record;
  }

  async getInningsSummaries(matchId) {
    const list = this.summaries.get(matchId) || [];
    return list.slice(0, 10);
  }

  async close() {}
}
