import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { hashPassword, verifyPassword, signToken, sanitizeUser } from './auth.js';

const signupSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(255),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  name: z.string().trim().min(1, 'Name is required').max(100),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(255),
  password: z.string().min(1, 'Password is required').max(128),
});

export function createAuthRouter(repo, authMiddleware) {
  const router = Router();

  router.post('/signup', async (req, res, next) => {
    try {
      const parsed = signupSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid signup payload',
          details: parsed.error.issues,
        });
      }

      const email = parsed.data.email.toLowerCase();
      const existing = await repo.getUserByEmail(email);
      if (existing) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }

      // Always enforce 'fan' role on public signup (never trust client-supplied role)
      const user = await repo.createUser({
        id: crypto.randomUUID(),
        email,
        passwordHash: hashPassword(parsed.data.password),
        name: parsed.data.name,
        role: 'fan',
      });

      const safeUser = sanitizeUser(user);
      const token = signToken(safeUser);
      return res.status(201).json({ token, user: safeUser });
    } catch (err) {
      if (err?.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      return next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid login payload',
        });
      }

      const email = parsed.data.email.toLowerCase();
      const user = await repo.getUserByEmail(email);
      if (!user || !verifyPassword(parsed.data.password, user.password_hash || user.passwordHash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const safeUser = sanitizeUser(user);
      const token = signToken(safeUser);
      return res.json({ token, user: safeUser });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', authMiddleware.requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
