import { WebSocketServer, WebSocket } from 'ws';
import { buildScorecardView } from '../cricket/scoring.js';
import { buildMatchInsights } from '../cricket/analytics.js';
import { buildCommentaryStyles } from '../ai/commentary.js';
import { config } from '../config.js';

/**
 * WebSocket Hub mounted at /ws?matchId=<id>&since=<seq>.
 * Guarantees:
 *   - Every ball broadcast is JSON with { type: "ball", seq: <increasing int>, ... }
 *   - Reconnecting clients passing `since=<seq>` receive EVERY missed ball in order BEFORE live ones
 *   - Single serialization per fan-out keeps 50+ client delivery well under 10ms
 *   - Multi-instance safe via PubSub (Redis when REDIS_URL is set)
 */
export function createWsHub({ server, repo, pubsub }) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const rooms = new Map(); // matchId -> Set<clientCtx>
  const roomUnsubs = new Map(); // matchId -> unsubscribe fn

  const ensureRoomSubscribed = async (matchId) => {
    if (roomUnsubs.has(matchId)) return;
    const unsub = await pubsub.subscribe(matchId, (event) => {
      deliverToRoom(matchId, event);
    });
    roomUnsubs.set(matchId, unsub);
  };

  const sendRaw = (ws, raw) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  };

  const sendJson = (ws, payload) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const deliverToRoom = (matchId, event) => {
    const clients = rooms.get(matchId);
    if (!clients || clients.size === 0) return;

    const raw = JSON.stringify(event);
    const isBall = event?.type === 'ball' && Number.isInteger(event.seq);

    for (const ctx of clients) {
      if (ctx.ws.readyState !== WebSocket.OPEN) continue;

      if (ctx.replaying) {
        ctx.buffer.push(event);
        continue;
      }

      if (isBall) {
        if (event.seq <= ctx.lastSentSeq) continue; // strict monotonicity & dedup
        ctx.lastSentSeq = event.seq;
      }
      sendRaw(ctx.ws, raw);
    }
  };

  const broadcast = async (matchId, event) => {
    await pubsub.publish(matchId, event);
  };

  const heartbeatInterval = setInterval(() => {
    for (const clients of rooms.values()) {
      for (const ctx of clients) {
        if (!ctx.isAlive) {
          ctx.ws.terminate();
          continue;
        }
        ctx.isAlive = false;
        if (ctx.ws.readyState === WebSocket.OPEN) {
          ctx.ws.ping();
        }
      }
    }
  }, 25_000);
  heartbeatInterval.unref?.();

  wss.on('connection', async (ws, req) => {
    let url;
    try {
      url = new URL(req.url || '/ws', 'http://localhost');
    } catch {
      ws.close(1008, 'Invalid request URL');
      return;
    }

    const matchId = (url.searchParams.get('matchId') || 'demo').trim();
    const hasSinceParam = url.searchParams.has('since');
    const parsedSince = hasSinceParam ? Number(url.searchParams.get('since')) : null;
    const sinceSeq =
      hasSinceParam && Number.isFinite(parsedSince) && parsedSince >= 0 ? Math.floor(parsedSince) : null;

    const ctx = {
      ws,
      matchId,
      isAlive: true,
      replaying: true,
      lastSentSeq: sinceSeq ?? 0,
      buffer: [],
    };

    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId).add(ctx);

    await ensureRoomSubscribed(matchId);

    ws.on('pong', () => {
      ctx.isAlive = true;
    });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data));
        if (msg?.type === 'ping') {
          sendJson(ws, { type: 'pong', ts: Date.now() });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    const cleanup = () => {
      const set = rooms.get(matchId);
      if (set) {
        set.delete(ctx);
        const remaining = set.size;
        if (remaining === 0) {
          rooms.delete(matchId);
          const unsub = roomUnsubs.get(matchId);
          if (unsub) {
            roomUnsubs.delete(matchId);
            Promise.resolve(unsub()).catch(() => {});
          }
        } else {
          broadcast(matchId, { type: 'presence', matchId, onlineCount: remaining }).catch(() => {});
        }
      }
    };
    ws.on('close', cleanup);
    ws.on('error', cleanup);

    try {
      const match = await repo.getMatch(matchId);
      if (!match) {
        sendJson(ws, { type: 'error', error: `Match "${matchId}" not found.` });
        ws.close(1008, 'Match not found');
        return;
      }

      if (sinceSeq !== null) {
        // Replay mode: send every missed ball after sinceSeq in strict seq order BEFORE any live balls
        let cursor = sinceSeq;
        while (ws.readyState === WebSocket.OPEN) {
          const missed = await repo.getBallsSince(matchId, cursor, 500);
          if (missed.length === 0) break;
          for (const ball of missed) {
            if (ball.seq > ctx.lastSentSeq) {
              ctx.lastSentSeq = ball.seq;
              sendJson(ws, ball);
            }
            cursor = ball.seq;
          }
          if (missed.length < 500) break;
        }

        // Send a lightweight sync marker once replay completes
        sendJson(ws, {
          type: 'replay_complete',
          matchId,
          since: sinceSeq,
          lastSeq: ctx.lastSentSeq,
          instanceId: config.instanceId,
        });
      } else {
        // Fresh connection without `since`: send instant snapshot, recent balls with commentary styles & analytics
        const recentBallsRaw = await repo.getRecentBalls(matchId, 40);
        const recentBalls = recentBallsRaw.map((b) => ({
          ...b,
          commentaryStyles: buildCommentaryStyles(b),
        }));
        const leaderboard = await repo.getLeaderboard(matchId, 20);
        const summaries = await repo.getInningsSummaries(matchId);
        const insights = buildMatchInsights(match.state, recentBallsRaw);
        const onlineCount = rooms.get(matchId)?.size || 1;
        ctx.lastSentSeq = match.lastSeq;
        sendJson(ws, {
          type: 'snapshot',
          matchId,
          instanceId: config.instanceId,
          lastSeq: match.lastSeq,
          onlineCount,
          scorecard: buildScorecardView(match.state),
          insights,
          recentBalls,
          leaderboard,
          inningsSummaries: summaries,
        });
        broadcast(matchId, { type: 'presence', matchId, onlineCount }).catch(() => {});
      }

      // Flush buffered live events that arrived while replaying (deduped by seq)
      const pending = ctx.buffer;
      ctx.buffer = [];
      for (const evt of pending) {
        if (evt?.type === 'ball' && Number.isInteger(evt.seq)) {
          if (evt.seq <= ctx.lastSentSeq) continue;
          ctx.lastSentSeq = evt.seq;
        }
        sendJson(ws, evt);
      }
      ctx.replaying = false;
    } catch (err) {
      ctx.replaying = false;
      ctx.buffer = [];
      sendJson(ws, { type: 'error', error: 'Failed to initialize match stream.' });
      console.error('[wsHub] connection init error:', err.message);
    }
  });

  const getStats = () => {
    const byMatch = {};
    let totalClients = 0;
    for (const [matchId, set] of rooms.entries()) {
      byMatch[matchId] = set.size;
      totalClients += set.size;
    }
    return { totalClients, byMatch, instanceId: config.instanceId, pubsubMode: pubsub.mode };
  };

  const close = () => {
    clearInterval(heartbeatInterval);
    return new Promise((resolve) => {
      wss.close(() => resolve());
    });
  };

  return { wss, broadcast, getStats, close };
}
