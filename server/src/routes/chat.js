import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { moderateChatMessage } from '../ai/moderation.js';
import { createSlidingWindowLimiter } from '../middleware/rateLimit.js';
import { config } from '../config.js';

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(config.chat.maxLength, `Message must be under ${config.chat.maxLength} characters`),
});

const REACTION_KEYS = ['six', 'shot', 'wicket', 'funny', 'bowl'];
const reactionSchema = z.object({
  reaction: z.enum(REACTION_KEYS),
  seq: z.number().int().positive().optional(),
});

export function createChatRouter({ repo, authMiddleware, wsHub }) {
  const router = Router();
  const limiter = createSlidingWindowLimiter({
    maxRequests: config.chat.rateLimitCount,
    windowMs: config.chat.rateLimitWindowMs,
  });

  // Live in-memory fan reaction counters per match
  const reactionsByMatch = new Map();
  const getMatchReactions = (matchId) => {
    if (!reactionsByMatch.has(matchId)) {
      reactionsByMatch.set(matchId, { six: 0, shot: 0, wicket: 0, funny: 0, bowl: 0 });
    }
    return reactionsByMatch.get(matchId);
  };

  // GET /api/matches/:id/chat
  router.get('/:id/chat', async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });
      const limit = req.query.limit ? Number(req.query.limit) : 60;
      const messages = await repo.getRecentChat(match.id, limit);
      res.json({ matchId: match.id, messages });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/matches/:id/chat
  router.post('/:id/chat', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });

      const parsed = chatSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid chat message.' });
      }

      // M5: Rate limit 5 messages per 10 seconds per user
      const rlKey = `${req.user.id}:${match.id}`;
      const rl = limiter.consume(rlKey);
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSeconds));
        return res.status(429).json({
          error: `Rate limit exceeded: max ${config.chat.rateLimitCount} messages per 10 seconds.`,
          retryAfterSeconds: rl.retryAfterSeconds,
        });
      }

      // M5: AI Moderation blocks abuse with HTTP 422
      const mod = await moderateChatMessage(parsed.data.text);
      if (!mod.allowed) {
        return res.status(422).json({
          error: 'Message blocked by moderation.',
          reason: mod.reason || 'Abusive or disallowed content detected.',
          source: mod.source,
        });
      }

      const message = await repo.createChatMessage({
        id: crypto.randomUUID(),
        matchId: match.id,
        userId: req.user.id,
        userName: req.user.name,
        userRole: req.user.role,
        text: parsed.data.text,
      });

      await wsHub.broadcast(match.id, {
        type: 'chat',
        matchId: match.id,
        message,
      });

      res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
      return res.status(201).json({ message });
    } catch (err) {
      return next(err);
    }
  });

  // DELETE /api/matches/:id/chat/:msgId (author or admin only)
  router.delete('/:id/chat/:msgId', authMiddleware.requireAuth, async (req, res, next) => {
    try {
      const result = await repo.deleteChatMessage(req.params.id, req.params.msgId, req.user);
      if (result.status === 'not_found') return res.status(404).json({ error: 'Message not found.' });
      if (result.status === 'forbidden') return res.status(403).json({ error: 'You can only delete your own messages.' });
      await wsHub.broadcast(req.params.id, {
        type: 'chat_deleted',
        matchId: req.params.id,
        msgId: req.params.msgId,
      });
      res.json({ status: 'deleted', id: req.params.msgId });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/matches/:id/reactions
  router.get('/:id/reactions', async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });
      res.json({ matchId: match.id, counts: getMatchReactions(match.id) });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/matches/:id/reactions (live stadium fan reactions)
  router.post('/:id/reactions', authMiddleware.optionalAuth, async (req, res, next) => {
    try {
      const match = await repo.getMatch(req.params.id);
      if (!match) return res.status(404).json({ error: 'Match not found.' });

      const parsed = reactionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid reaction type.' });
      }

      const counts = getMatchReactions(match.id);
      counts[parsed.data.reaction] = (counts[parsed.data.reaction] || 0) + 1;

      await wsHub.broadcast(match.id, {
        type: 'reaction',
        matchId: match.id,
        reaction: parsed.data.reaction,
        counts: { ...counts },
      });

      res.status(201).json({ matchId: match.id, counts });
    } catch (err) {
      next(err);
    }
  });

  router.limiter = limiter;
  return router;
}
