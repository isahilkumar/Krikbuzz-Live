import { Router } from 'express';
import { z } from 'zod';
import { buildScorecardView } from '../cricket/scoring.js';
import { buildMatchInsights } from '../cricket/analytics.js';

const simulateSchema = z.object({
  action: z.enum(['ball', 'pause', 'resume', 'reset']).optional(),
  count: z.number().int().min(1).max(30).optional(),
  runs: z.number().int().min(0).max(6).optional(),
  extraType: z.enum(['wide', 'noball', 'bye', 'legbye']).nullable().optional(),
  extraRuns: z.number().int().min(1).max(6).optional(),
  isWicket: z.boolean().optional(),
  dismissalType: z.string().max(40).optional(),
  batsman: z.string().max(80).optional(),
  bowler: z.string().max(80).optional(),
});

export function createMatchesRouter({ repo, authMiddleware, simulator, wsHub }) {
  const router = Router();

  // GET /api/matches
  router.get('/', async (_req, res, next) => {
    try {
      const list = await repo.listMatches();
      const matches = list.map((m) => ({
        id: m.id,
        title: m.title,
        teamA: m.teamA,
        teamAShort: m.teamAShort,
        teamB: m.teamB,
        teamBShort: m.teamBShort,
        venue: m.venue,
        format: m.format,
        oversPerInnings: m.oversPerInnings,
        status: m.status,
        currentCycle: m.currentCycle,
        lastSeq: m.lastSeq,
        tossSummary: m.tossSummary,
        scorecard: buildScorecardView(m.state),
        updatedAt: m.updatedAt,
      }));
      res.json({ matches });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id
  router.get('/:id', async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });
      const summaries = await repo.getInningsSummaries(match.id);
      res.json({
        match: {
          id: match.id,
          title: match.title,
          teamA: match.teamA,
          teamAShort: match.teamAShort,
          teamB: match.teamB,
          teamBShort: match.teamBShort,
          venue: match.venue,
          format: match.format,
          oversPerInnings: match.oversPerInnings,
          status: match.status,
          currentCycle: match.currentCycle,
          lastSeq: match.lastSeq,
          tossSummary: match.tossSummary,
          scorecard: buildScorecardView(match.state),
          inningsSummaries: summaries,
          updatedAt: match.updatedAt,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/scorecard
  router.get('/:id/scorecard', async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });
      const summaries = await repo.getInningsSummaries(match.id);
      res.json({
        matchId: match.id,
        title: match.title,
        venue: match.venue,
        lastSeq: match.lastSeq,
        scorecard: buildScorecardView(match.state),
        inningsSummaries: summaries,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/insights (win probability, momentum graph, timeline, top players)
  router.get('/:id/insights', async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });
      const recentBalls = await repo.getRecentBalls(match.id, 120);
      res.json({
        matchId: match.id,
        insights: buildMatchInsights(match.state, recentBalls),
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/balls?since=<seq>
  router.get('/:id/balls', async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });

      const rawSince = req.query.since;
      const since = rawSince !== undefined ? Number(rawSince) : 0;
      if (!Number.isFinite(since) || since < 0) {
        return res.status(400).json({ error: 'Query parameter "since" must be a non-negative integer.' });
      }

      const limit = req.query.limit ? Number(req.query.limit) : 500;
      const balls = await repo.getBallsSince(match.id, Math.floor(since), limit);
      res.json({ matchId: match.id, since: Math.floor(since), lastSeq: match.lastSeq, balls });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/matches/:id/simulate (ADMIN ONLY)
  router.post(
    '/:id/simulate',
    authMiddleware.requireAuth,
    authMiddleware.requireAdmin,
    async (req, res, next) => {
      try {
        const match = await repo.getMatch(req.params.id);
        if (!match) return res.status(404).json({ error: 'Match not found.' });

        const parsed = simulateSchema.safeParse(req.body || {});
        if (!parsed.success) {
          return res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Invalid simulate payload.',
          });
        }

        const data = parsed.data;
        if (data.action === 'pause') {
          return res.json({ status: 'ok', simulator: simulator.setPaused(true) });
        }
        if (data.action === 'resume') {
          return res.json({ status: 'ok', simulator: simulator.setPaused(false) });
        }
        if (data.action === 'reset') {
          const reset = await repo.resetMatchCycle(match.id);
          const freshMatch = await repo.getMatch(match.id);
          const scorecard = buildScorecardView(freshMatch.state);
          await wsHub.broadcast(match.id, {
            type: 'snapshot',
            matchId: match.id,
            lastSeq: reset.lastSeq,
            scorecard,
            recentBalls: [],
            leaderboard: await repo.getLeaderboard(match.id, 20),
            inningsSummaries: await repo.getInningsSummaries(match.id),
          });
          return res.json({ status: 'ok', cycle: reset.cycle, lastSeq: reset.lastSeq, scorecard });
        }

        const count = data.count || 1;
        const explicitDelivery =
          data.runs !== undefined ||
          data.extraType !== undefined ||
          data.isWicket !== undefined ||
          data.batsman !== undefined ||
          data.bowler !== undefined
            ? {
                runs: data.runs ?? 0,
                extraType: data.extraType ?? null,
                extraRuns: data.extraRuns,
                isWicket: data.isWicket ?? false,
                dismissalType: data.dismissalType,
                batsman: data.batsman,
                bowler: data.bowler,
              }
            : null;

        const results = [];
        for (let i = 0; i < count; i++) {
          const out = await simulator.bowlOneBall(match.id, explicitDelivery);
          if (out) results.push(out);
        }
        const last = results[results.length - 1];
        res.status(201).json({
          status: 'ok',
          count: results.length,
          ball: last?.ball || null,
          balls: results.map((r) => r.ball),
          scorecard: last?.scorecard || null,
          scoredPredictions: results.flatMap((r) => r.scoredPredictions || []),
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
