import { Router } from 'express';

export function createHealthRouter({ repo, wsHub, simulator }) {
  const router = Router();

  router.get('/', async (_req, res) => {
    let dbOk = true;
    try {
      await repo.ping();
    } catch {
      dbOk = false;
    }

    const stats = wsHub ? wsHub.getStats() : { totalClients: 0, pubsubMode: 'local' };
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ok' : 'degraded',
      dbMode: repo.mode,
      ws: stats,
      simulator: simulator ? simulator.getStatus() : null,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
