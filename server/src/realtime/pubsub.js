import { EventEmitter } from 'node:events';
import Redis from 'ioredis';
import { config } from '../config.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';

/**
 * G1: Pub/Sub abstraction enabling horizontal WebSocket hub scaling across 2+ instances via Redis.
 * Gracefully uses in-process EventEmitter when REDIS_URL is not configured.
 */
export async function createPubSub() {
  if (!config.redisUrl) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    return {
      mode: 'local',
      async publish(matchId, event) {
        emitter.emit(`${CHANNEL_PREFIX}${matchId}`, event);
      },
      async subscribe(matchId, handler) {
        const channel = `${CHANNEL_PREFIX}${matchId}`;
        emitter.on(channel, handler);
        return () => emitter.off(channel, handler);
      },
      async close() {
        emitter.removeAllListeners();
      },
    };
  }

  const pub = new Redis(config.redisUrl, { maxRetriesPerRequest: 3, lazyConnect: true });
  const sub = new Redis(config.redisUrl, { maxRetriesPerRequest: 3, lazyConnect: true });
  await Promise.all([pub.connect(), sub.connect()]);

  const handlers = new Map(); // channel -> Set<fn>

  sub.on('message', (channel, message) => {
    const fns = handlers.get(channel);
    if (!fns || fns.size === 0) return;
    let parsed;
    try {
      parsed = JSON.parse(message);
    } catch {
      return;
    }
    for (const fn of fns) {
      fn(parsed);
    }
  });

  return {
    mode: 'redis',
    async publish(matchId, event) {
      await pub.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(event));
    },
    async subscribe(matchId, handler) {
      const channel = `${CHANNEL_PREFIX}${matchId}`;
      let set = handlers.get(channel);
      if (!set) {
        set = new Set();
        handlers.set(channel, set);
        await sub.subscribe(channel);
      }
      set.add(handler);
      return async () => {
        set.delete(handler);
        if (set.size === 0) {
          handlers.delete(channel);
          await sub.unsubscribe(channel);
        }
      };
    },
    async close() {
      await Promise.allSettled([pub.quit(), sub.quit()]);
    },
  };
}
