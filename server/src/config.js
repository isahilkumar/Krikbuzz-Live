import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const env = process.env;

export const config = {
  port: Number(env.PORT || 4000),
  nodeEnv: env.NODE_ENV || 'development',
  instanceId: env.INSTANCE_ID || `node-${process.pid}`,
  jwtSecret: env.JWT_SECRET || 'krikbuzz-dev-secret-change-in-production-min-32-chars',
  tokenTtlSeconds: Number(env.TOKEN_TTL_SECONDS || 60 * 60 * 24 * 7),
  clientOrigin: env.CLIENT_ORIGIN || 'http://localhost:5173',

  dbMode: (env.DB_MODE || 'mysql').toLowerCase(),
  databaseUrl: env.DATABASE_URL || '',
  db: {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || 'krikbuzz_password',
    database: env.DB_NAME || 'krikbuzz_live',
    connectionLimit: Number(env.DB_POOL_SIZE || 20),
  },

  redisUrl: env.REDIS_URL || '',

  admin: {
    email: (env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
    password: env.ADMIN_PASSWORD || 'Admin@12345',
    name: env.ADMIN_NAME || 'Match Admin',
  },

  sim: {
    enabled: String(env.SIM_ENABLED ?? 'true').toLowerCase() !== 'false',
    intervalMs: Math.max(250, Number(env.SIM_INTERVAL_MS || 2500)),
    oversPerInnings: Math.max(1, Number(env.DEMO_MATCH_OVERS || 20)),
  },

  llm: {
    provider: (env.LLM_PROVIDER || 'gemini').toLowerCase(),
    apiKey: env.LLM_API_KEY || env.GEMINI_API_KEY || env.OPENAI_API_KEY || env.GROQ_API_KEY || env.OPENROUTER_API_KEY || '',
    model: env.LLM_MODEL || '',
    baseUrl: env.LLM_BASE_URL || '',
    timeoutMs: Number(env.LLM_TIMEOUT_MS || 6000),
  },

  chat: {
    rateLimitCount: 5,
    rateLimitWindowMs: 10_000,
    maxLength: 400,
  },
};
