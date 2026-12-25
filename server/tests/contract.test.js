import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { MemoryRepository } from '../src/db/memoryRepository.js';
import { createKrikbuzzApp } from '../src/app.js';
import { config } from '../src/config.js';

function openWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages = [];
    ws.on('message', (data) => {
      try {
        messages.push(JSON.parse(String(data)));
      } catch {
        // ignore
      }
    });
    ws.on('open', () => resolve({ ws, messages }));
    ws.on('error', reject);
  });
}

function waitFor(conditionFn, timeoutMs = 3000, pollMs = 15) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (conditionFn()) return resolve();
      if (Date.now() - start > timeoutMs) return reject(new Error('waitFor timed out'));
      setTimeout(tick, pollMs);
    };
    tick();
  });
}

describe('Krikbuzz Live Contract & Realtime Tests', () => {
  let appCtx;
  let baseUrl;
  let wsBaseUrl;
  let fanToken;
  let fan2Token;
  let adminToken;

  before(async () => {
    const repo = new MemoryRepository();
    await repo.seed();
    appCtx = await createKrikbuzzApp({ repo, startSimulator: false });
    await new Promise((resolve) => appCtx.server.listen(0, '127.0.0.1', resolve));
    const addr = appCtx.server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
    wsBaseUrl = `ws://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await appCtx.close();
  });

  async function apiFetch(path, { method = 'GET', token, body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  it('GET /api/health returns { status: "ok" }', async () => {
    const { status, data } = await apiFetch('/api/health');
    assert.equal(status, 200);
    assert.equal(data.status, 'ok');
  });

  it('M1: Auth signup enforces fan role & login works for fan + admin', async () => {
    // Attempt role escalation on signup
    const signup = await apiFetch('/api/auth/signup', {
      method: 'POST',
      body: { email: 'fan1@test.com', password: 'Password123', name: 'Fan One', role: 'admin' },
    });
    assert.equal(signup.status, 201);
    assert.ok(signup.data.token);
    assert.equal(signup.data.user.role, 'fan');
    fanToken = signup.data.token;

    const signup2 = await apiFetch('/api/auth/signup', {
      method: 'POST',
      body: { email: 'fan2@test.com', password: 'Password123', name: 'Fan Two' },
    });
    assert.equal(signup2.status, 201);
    fan2Token = signup2.data.token;

    // Admin login
    const adminLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: config.admin.email, password: config.admin.password },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.user.role, 'admin');
    adminToken = adminLogin.data.token;

    // Fan cannot call simulate (403); unauth gets 401
    const unauthSim = await apiFetch('/api/matches/demo/simulate', { method: 'POST', body: { runs: 1 } });
    assert.equal(unauthSim.status, 401);

    const fanSim = await apiFetch('/api/matches/demo/simulate', {
      method: 'POST',
      token: fanToken,
      body: { runs: 1 },
    });
    assert.equal(fanSim.status, 403);
  });

  it('GET /api/matches lists the demo match', async () => {
    const { status, data } = await apiFetch('/api/matches');
    assert.equal(status, 200);
    assert.ok(data.matches.some((m) => m.id === 'demo'));
  });

  it('M4: Predictions lock when over starts, prevent duplicates, score 10/3/0, and update leaderboard', async () => {
    // Predict Over 1 before it starts
    const p1 = await apiFetch('/api/matches/demo/predictions', {
      method: 'POST',
      token: fanToken,
      body: { innings: 1, over: 1, bucket: '6-10' },
    });
    assert.equal(p1.status, 201);

    // Duplicate prediction for same over rejected (409)
    const dup = await apiFetch('/api/matches/demo/predictions', {
      method: 'POST',
      token: fanToken,
      body: { innings: 1, over: 1, bucket: '0-5' },
    });
    assert.equal(dup.status, 409);

    // Second fan picks 11+ (opposite? no, adjacent to 6-10 -> 3 pts!)
    const p2 = await apiFetch('/api/matches/demo/predictions', {
      method: 'POST',
      token: fan2Token,
      body: { innings: 1, over: 1, bucket: '11+' },
    });
    assert.equal(p2.status, 201);

    // Admin bowls first ball (2 runs) -> Over 1 is now LOCKED
    const b1 = await apiFetch('/api/matches/demo/simulate', {
      method: 'POST',
      token: adminToken,
      body: { runs: 2 },
    });
    assert.equal(b1.status, 201);

    // Late prediction for Over 1 must be rejected (409)
    const late = await apiFetch('/api/matches/demo/predictions', {
      method: 'POST',
      token: adminToken,
      body: { innings: 1, over: 1, bucket: '6-10' },
    });
    assert.equal(late.status, 409);

    // Complete Over 1 with 5 more balls: 2+1+1+1+2+1 = 8 runs (bucket 6-10)
    const rest = [1, 1, 1, 2, 1];
    for (const runs of rest) {
      const r = await apiFetch('/api/matches/demo/simulate', {
        method: 'POST',
        token: adminToken,
        body: { runs },
      });
      assert.equal(r.status, 201);
    }

    const lb = await apiFetch('/api/matches/demo/leaderboard');
    assert.equal(lb.status, 200);
    const fan1Row = lb.data.leaderboard.find((r) => r.name === 'Fan One');
    const fan2Row = lb.data.leaderboard.find((r) => r.name === 'Fan Two');
    assert.equal(fan1Row.points, 10);
    assert.equal(fan2Row.points, 3);
  });

  it('M3: 50 concurrent WebSocket clients receive every live ball within 1 second + zero-loss reconnect replay', async () => {
    const clients = await Promise.all(
      Array.from({ length: 50 }, () => openWs(`${wsBaseUrl}/ws?matchId=demo`))
    );

    try {
      // Wait for all 50 snapshots
      await waitFor(() => clients.every((c) => c.messages.some((m) => m.type === 'snapshot')), 3000);

      // Broadcast one ball and measure delivery to all 50 clients
      const t0 = Date.now();
      const simRes = await apiFetch('/api/matches/demo/simulate', {
        method: 'POST',
        token: adminToken,
        body: { runs: 4 },
      });
      assert.equal(simRes.status, 201);
      const targetSeq = simRes.data.ball.seq;

      await waitFor(
        () => clients.every((c) => c.messages.some((m) => m.type === 'ball' && m.seq === targetSeq)),
        1000
      );
      const elapsedMs = Date.now() - t0;
      assert.ok(elapsedMs < 1000, `Expected 50-client fan-out < 1000ms, got ${elapsedMs}ms`);

      // Test GET /api/matches/demo/balls?since=<seq>
      const missedBefore = await apiFetch(`/api/matches/demo/balls?since=${targetSeq - 3}`);
      assert.equal(missedBefore.status, 200);
      assert.equal(missedBefore.data.balls.length, 3);
      assert.deepEqual(
        missedBefore.data.balls.map((b) => b.seq),
        [targetSeq - 2, targetSeq - 1, targetSeq]
      );

      // Reconnect replay test: bowl 3 balls while disconnected, reconnect with since=targetSeq
      const missedSeqs = [];
      for (const runs of [1, 6, 0]) {
        const r = await apiFetch('/api/matches/demo/simulate', {
          method: 'POST',
          token: adminToken,
          body: { runs },
        });
        missedSeqs.push(r.data.ball.seq);
      }

      const reconnected = await openWs(`${wsBaseUrl}/ws?matchId=demo&since=${targetSeq}`);
      try {
        await waitFor(
          () => reconnected.messages.some((m) => m.type === 'replay_complete'),
          2000
        );
        const replayedBalls = reconnected.messages.filter((m) => m.type === 'ball').map((m) => m.seq);
        assert.deepEqual(replayedBalls, missedSeqs);

        // Now send a live ball and confirm it arrives strictly AFTER replay
        const liveRes = await apiFetch('/api/matches/demo/simulate', {
          method: 'POST',
          token: adminToken,
          body: { runs: 2 },
        });
        const liveSeq = liveRes.data.ball.seq;
        await waitFor(
          () => reconnected.messages.some((m) => m.type === 'ball' && m.seq === liveSeq),
          1000
        );
        const allSeqs = reconnected.messages.filter((m) => m.type === 'ball').map((m) => m.seq);
        assert.deepEqual(allSeqs, [...missedSeqs, liveSeq]);
      } finally {
        reconnected.ws.close();
      }
    } finally {
      for (const c of clients) c.ws.close();
    }
  });

  it('M5: Fan chat blocks abusive messages (422) and enforces 5 msgs / 10s rate limit (429)', async () => {
    // Abusive message -> 422
    const bad = await apiFetch('/api/matches/demo/chat', {
      method: 'POST',
      token: fanToken,
      body: { text: 'You are an idiot!' },
    });
    assert.equal(bad.status, 422);

    // 5 valid messages succeed (wait: 422 ran AFTER rate limiter consumed 1 slot — so check fan2 for clean 5+1!)
    for (let i = 1; i <= 5; i++) {
      const ok = await apiFetch('/api/matches/demo/chat', {
        method: 'POST',
        token: fan2Token,
        body: { text: `Great match! Cheer #${i}` },
      });
      assert.equal(ok.status, 201);
    }
    const sixth = await apiFetch('/api/matches/demo/chat', {
      method: 'POST',
      token: fan2Token,
      body: { text: 'Sixth message should hit limit' },
    });
    assert.equal(sixth.status, 429);
  });

  it('M6: Ask the match returns grounded answers and refuses out-of-scope questions', async () => {
    const top = await apiFetch('/api/matches/demo/ask', {
      method: 'POST',
      body: { question: 'Who is the top scorer?' },
    });
    assert.equal(top.status, 200);
    assert.ok(typeof top.data.answer === 'string' && top.data.answer.length > 5);
    assert.equal(top.data.refused, false);

    const oos = await apiFetch('/api/matches/demo/ask', {
      method: 'POST',
      body: { question: 'What is the weather tomorrow in Mumbai?' },
    });
    assert.equal(oos.status, 200);
    assert.equal(oos.data.refused, true);
  });
});
