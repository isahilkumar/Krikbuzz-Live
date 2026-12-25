import { config } from './config.js';
import { createMySqlPool } from './db/mysql.js';
import { MySqlRepository } from './db/repository.js';
import { MemoryRepository } from './db/memoryRepository.js';
import { createKrikbuzzApp } from './app.js';

async function initRepository() {
  if (config.dbMode === 'memory') {
    const memRepo = new MemoryRepository();
    await memRepo.seed();
    console.log('[db] Using in-memory repository (DB_MODE=memory)');
    return memRepo;
  }

  try {
    const pool = await createMySqlPool();
    const mysqlRepo = new MySqlRepository(pool);
    await mysqlRepo.seed();
    console.log(`[db] Connected to MySQL (${config.db.host}:${config.db.port}/${config.db.database}) and schema verified`);
    return mysqlRepo;
  } catch (err) {
    console.error(`[db] MySQL connection failed: ${err.message}`);
    if (process.env.ALLOW_MEMORY_FALLBACK === 'true') {
      console.warn('[db] ALLOW_MEMORY_FALLBACK=true set — falling back to in-memory store');
      const memRepo = new MemoryRepository();
      await memRepo.seed();
      return memRepo;
    }
    throw new Error(
      `Could not connect to MySQL at ${config.db.host}:${config.db.port}. Start MySQL (or run "docker compose up -d mysql") or set DB_MODE=memory for quick local testing.`
    );
  }
}

async function main() {
  const repo = await initRepository();
  const { server, pubsub, close } = await createKrikbuzzApp({ repo });

  server.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[krikbuzz-live] Server listening on http://localhost:${config.port} (instance=${config.instanceId}, db=${repo.mode}, pubsub=${pubsub.mode}, sim=${config.sim.enabled ? `${config.sim.intervalMs}ms` : 'off'})`
    );
    console.log(`[krikbuzz-live] WebSocket hub ready at ws://localhost:${config.port}/ws?matchId=demo`);
    console.log(`[krikbuzz-live] Seeded admin account: ${config.admin.email}`);
  });

  const shutdown = async (signal) => {
    console.log(`[krikbuzz-live] Received ${signal}, shutting down...`);
    await close();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[krikbuzz-live] Fatal startup error:', err.message);
  process.exit(1);
});
