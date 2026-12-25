/**
 * Standalone 50-client WebSocket fan-out benchmark against a running server.
 * Usage: node server/tests/loadTest.js [http://localhost:4000] [clientCount=50]
 */
import WebSocket from 'ws';

const target = process.argv[2] || 'http://localhost:4000';
const clientCount = Number(process.argv[3] || 50);
const wsUrl = `${target.replace(/^http/, 'ws')}/ws?matchId=demo`;

async function main() {
  console.log(`Connecting ${clientCount} WebSocket clients to ${wsUrl} ...`);
  const clients = await Promise.all(
    Array.from({ length: clientCount }, (_, idx) => {
      return new Promise((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        const state = { idx, ws, ready: false, received: [] };
        ws.on('open', () => resolve(state));
        ws.on('error', reject);
        ws.on('message', (data) => {
          const msg = JSON.parse(String(data));
          if (msg.type === 'snapshot' || msg.type === 'replay_complete') {
            state.ready = true;
          }
          if (msg.type === 'ball') {
            state.received.push({ seq: msg.seq, at: Date.now() });
          }
        });
      });
    })
  );

  console.log(`All ${clientCount} clients connected. Waiting for snapshots...`);
  const snapDeadline = Date.now() + 5_000;
  while (Date.now() < snapDeadline && !clients.every((c) => c.ready)) {
    await new Promise((r) => setTimeout(r, 15));
  }

  console.log(`All ${clientCount} snapshots received. Waiting for next live ball...`);
  const deadline = Date.now() + 10_000;
  let targetSeq = null;

  // Pick the highest seq any client has received after all clients are ready
  while (Date.now() < deadline) {
    const seqCounts = new Map();
    for (const c of clients) {
      for (const r of c.received) {
        seqCounts.set(r.seq, (seqCounts.get(r.seq) || 0) + 1);
      }
    }
    for (const [seq, count] of seqCounts.entries()) {
      if (count === clientCount) {
        targetSeq = seq;
        break;
      }
      if (targetSeq == null || seq > targetSeq) targetSeq = seq;
    }
    if (targetSeq != null && clients.every((c) => c.received.some((r) => r.seq === targetSeq))) {
      break;
    }
    await new Promise((r) => setTimeout(r, 20));
  }

  const hits = clients.filter((c) => c.received.some((r) => r.seq === targetSeq));
  const times = hits.map((c) => c.received.find((r) => r.seq === targetSeq).at);
  const spreadMs = times.length > 1 ? Math.max(...times) - Math.min(...times) : 0;

  console.log(`Ball seq=${targetSeq} delivered to ${hits.length}/${clientCount} clients.`);
  console.log(`Fan-out spread (last - first): ${spreadMs} ms (target: < 1000 ms)`);

  for (const c of clients) c.ws.close();
  process.exit(hits.length === clientCount && spreadMs < 1000 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
