import crypto from 'node:crypto';
import { config } from '../config.js';

const SCRYPT_KEYLEN = 64;

/**
 * Hashes a plaintext password using scrypt with a random 16-byte salt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored salt:hash using timing-safe comparison.
 */
export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64').toString('utf8');
}

/**
 * Signs a standard HS256 JWT token without external native dependencies.
 */
export function signToken(user, secret = config.jwtSecret, ttlSeconds = config.tokenTtlSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      iat: now,
      exp: now + ttlSeconds,
    })
  );
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${payload}.${sig}`;
}

/**
 * Verifies an HS256 JWT token and returns the payload, or null if invalid/expired.
 */
export function verifyToken(token, secret = config.jwtSecret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const data = JSON.parse(base64UrlDecode(payload));
    const now = Math.floor(Date.now() / 1000);
    if (data.exp && now >= data.exp) return null;
    if (!data.sub || !data.role) return null;
    return data;
  } catch {
    return null;
  }
}

export function extractBearerToken(req) {
  const header = req.headers.authorization || req.headers.Authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.created_at || user.createdAt || null,
  };
}

export function createAuthMiddleware(repo) {
  const resolveUser = async (token) => {
    const payload = verifyToken(token);
    if (!payload) return null;
    // Fetch fresh user from DB so deleted users or changed roles take effect immediately
    const user = await repo.getUserById(payload.sub);
    if (!user) return null;
    return sanitizeUser(user);
  };

  const requireAuth = async (req, res, next) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        return res.status(401).json({ error: 'Authentication required. Provide a Bearer token.' });
      }
      const user = await resolveUser(token);
      if (!user) {
        return res.status(401).json({ error: 'Invalid or expired token.' });
      }
      req.user = user;
      return next();
    } catch (err) {
      return next(err);
    }
  };

  const optionalAuth = async (req, _res, next) => {
    try {
      const token = extractBearerToken(req);
      if (token) {
        req.user = await resolveUser(token);
      }
      return next();
    } catch {
      return next();
    }
  };

  const requireAdmin = (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required.' });
    }
    return next();
  };

  return { requireAuth, optionalAuth, requireAdmin };
}
