import { Router } from 'express';
import { z } from 'zod';
import { answerMatchQuestion } from '../ai/askMatch.js';

const askSchema = z.object({
  question: z.string().trim().min(2, 'Please enter a valid question').max(300, 'Question is too long'),
});

export function createAskRouter({ repo, authMiddleware }) {
  const router = Router();

  // POST /api/matches/:id/ask { question } -> { answer, grounded, refused, source }
  router.post('/:id/ask', authMiddleware.optionalAuth, async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });

      const parsed = askSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid question.' });
      }

      const recentBalls = await repo.getRecentBalls(match.id, 30);
      const result = await answerMatchQuestion(parsed.data.question, match, recentBalls);

      res.json({
        matchId: match.id,
        question: parsed.data.question,
        answer: result.answer,
        grounded: result.grounded,
        refused: result.refused,
        source: result.source,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
