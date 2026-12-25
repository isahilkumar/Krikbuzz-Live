import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { BUCKETS, isPredictionOpen, getNextOpenOver } from '../cricket/scoring.js';

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(BUCKETS),
});

export function createPredictionsRouter({ repo, authMiddleware }) {
  const router = Router();

  // POST /api/matches/:id/predictions
  router.post('/:id/predictions', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });

      const parsed = predictionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid prediction. Bucket must be 0-5, 6-10, or 11+.',
        });
      }

      const { innings, over, bucket } = parsed.data;
      const openCheck = isPredictionOpen(match.state, innings, over);
      if (!openCheck.open) {
        return res.status(409).json({
          error: openCheck.reason,
          locked: true,
          nextOpenSlot: getNextOpenOver(match.state),
        });
      }

      const prediction = await repo.createPrediction({
        id: crypto.randomUUID(),
        matchId: match.id,
        cycle: match.currentCycle,
        userId: req.user.id,
        innings,
        over,
        bucket,
      });

      return res.status(201).json({ prediction });
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          error: 'You have already submitted a prediction for this over.',
          duplicate: true,
        });
      }
      return next(err);
    }
  });

  // GET /api/matches/:id/predictions/me
  router.get('/:id/predictions/me', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });
      const predictions = await repo.getUserPredictions(match.id, req.user.id);
      // Compute accuracy & winning streak from chronological scored predictions
      const scored = [...predictions]
        .filter((p) => p.status === 'scored')
        .sort((a, b) => a.cycle - b.cycle || a.innings - b.innings || a.over - b.over);
      let currentStreak = 0;
      let bestStreak = 0;
      let exactHits = 0;
      let totalPoints = 0;
      for (const p of scored) {
        totalPoints += p.points || 0;
        if (p.points === 10) {
          exactHits += 1;
          currentStreak += 1;
          if (currentStreak > bestStreak) bestStreak = currentStreak;
        } else {
          currentStreak = 0;
        }
      }
      const accuracy = scored.length > 0 ? Math.round((exactHits / scored.length) * 100) : 0;

      res.json({
        matchId: match.id,
        nextOpenSlot: getNextOpenOver(match.state),
        predictions,
        stats: {
          totalPredictions: predictions.length,
          scoredCount: scored.length,
          exactHits,
          totalPoints,
          accuracy,
          currentStreak,
          bestStreak,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/leaderboard
  router.get('/:id/leaderboard', async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });
      const leaderboard = await repo.getLeaderboard(match.id, 50);
      res.json({ matchId: match.id, leaderboard });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
