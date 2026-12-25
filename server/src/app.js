import express from 'express';
import cors from 'cors';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { createAuthMiddleware } from './auth/auth.js';
import { createAuthRouter } from './auth/routes.js';
import { createHealthRouter } from './routes/health.js';
import { createMatchesRouter } from './routes/matches.js';
import { createPredictionsRouter } from './routes/predictions.js';
import { createChatRouter } from './routes/chat.js';
import { createAskRouter } from './routes/ask.js';
import { createWsHub } from './realtime/wsHub.js';
import { createPubSub } from './realtime/pubsub.js';
import { createMatchSimulator } from './cricket/simulator.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Builds the complete HTTP + Express + WebSocket + Simulator application.
 * Exported as a factory so contract tests can spin up isolated servers easily.
 */
export async function createKrikbuzzApp({ repo, startSimulator = config.sim.enabled, simIntervalMs = config.sim.intervalMs } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const pubsub = await createPubSub();
  const wsHub = createWsHub({ server, repo, pubsub });
  const simulator = createMatchSimulator({ repo, wsHub });
  const authMiddleware = createAuthMiddleware(repo);

  const chatRouter = createChatRouter({ repo, authMiddleware, wsHub });

  app.use('/api/health', createHealthRouter({ repo, wsHub, simulator }));
  app.use('/api/auth', createAuthRouter(repo, authMiddleware));
  app.use('/api/matches', createMatchesRouter({ repo, authMiddleware, simulator, wsHub }));
  app.use('/api/matches', createPredictionsRouter({ repo, authMiddleware }));
  app.use('/api/matches', chatRouter);
  app.use('/api/matches', createAskRouter({ repo, authMiddleware }));

  // Serve built React client in production if present
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api\/|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  if (startSimulator) {
    simulator.start(simIntervalMs);
  }

  const close = async () => {
    simulator.stop();
    chatRouter.limiter?.close();
    await wsHub.close();
    await pubsub.close();
    if (server.listening) {
      await new Promise((resolve) => server.close(() => resolve()));
    }
    await repo.close();
  };

  return { app, server, wsHub, simulator, pubsub, close };
}
