# Krikbuzz Live — Architecture

## 1. High-Level Overview

**Krikbuzz Live** is a mobile-first, real-time cricket match centre designed for sub-second ball fan-out, zero-loss reconnect catch-up, interactive over predictions, AI-moderated fan chat, and grounded match Q&A.

```mermaid
flowchart LR
    Client["React 18 PWA (Mobile-First, Offline Scorecard, Voice Ask)"]
    Edge["Nginx / Render Edge (HTTP + WSS)"]
    S1["Node Instance 1 (Express + wsHub + Ball Simulator)"]
    S2["Node Instance 2 (Express + wsHub)"]
    PubSub["Redis Pub/Sub (G1) / Local EventEmitter"]
    DB["MySQL 8 (Transactional Ledger) / Memory Test Adapter"]
    AI["AI Layer (Gemini/OpenAI/Groq/OpenRouter + Grounded Fallback)"]

    Client <-->|"REST /api + WS /ws"| Edge
    Edge <--> S1
    Edge <--> S2
    S1 <-->|"fan-out events"| PubSub
    S2 <-->|"fan-out events"| PubSub
    S1 <--> DB
    S2 <--> DB
    S1 -.->|"async commentary, Q&A, moderation, summary"| AI
```

---

## 2. Core Components

| Layer | Path | Responsibility |
| --- | --- | --- |
| **HTTP API** | `server/src/app.js`, `server/src/routes/*` | REST endpoints for health, auth, matches, sequenced balls, scorecard, insights, predictions, leaderboard, chat, reactions, ask, and admin simulation |
| **Auth & RBAC** | `server/src/auth/auth.js`, `server/src/auth/routes.js` | Salted `crypto.scryptSync` password hashing, timing-safe HS256 JWT Bearer tokens, public signup locked to `fan`, server-side `401`/`403` enforcement for `admin` routes |
| **Scoring Engine** | `server/src/cricket/scoring.js`, `server/src/cricket/analytics.js` | Pure deterministic cricket state transitions (wides/no-balls excluded from legal balls, strike/bowler rotation, CRR/RRR, target chase, statistical win probability, over momentum, timeline) |
| **Ball Simulator** | `server/src/cricket/simulator.js` | Drives the always-live looping `demo` match (default every 2.5 s) while preserving strictly increasing `seq` across cycles |
| **WebSocket Hub** | `server/src/realtime/wsHub.js`, `server/src/realtime/pubsub.js` | Room-based fan-out at `/ws?matchId=<id>&since=<seq>`, single JSON serialization per broadcast, heartbeat pings, replay-before-live buffering, Redis pub/sub adapter for multi-instance scaling (G1) |
| **Persistence** | `server/sql/schema.sql`, `server/src/db/repository.js`, `server/src/db/memoryRepository.js` | Normalized MySQL 8 schema (`users`, `matches`, `balls`, `predictions`, `chat_messages`, `innings_summaries`) with transactional `SELECT ... FOR UPDATE` sequencing and `UNIQUE KEY` constraints; matching in-memory adapter for CI/Render Free demo (`DB_MODE=memory`) |
| **AI & Guardrails** | `server/src/ai/*` | Non-blocking 1-line commentary (4 personalities), pre-persistence chat moderation (`422`), grounded Q&A with numeric verifier and refusal patterns, G2 3-highlight innings summary |
| **Frontend PWA** | `client/src/*`, `client/public/sw.js` | Responsive White & Sunset UI, auto-reconnecting WS client tracking `lastSeq`, offline scorecard caching (Service Worker + `localStorage`), browser wicket notifications, Web Speech API voice Q&A |

---

## 3. Data Flow & Reliability Guarantees

### A. Write Path & Non-Blocking AI Commentary
```text
Simulator / Admin POST /simulate
  -> MySQL Transaction (SELECT matches FOR UPDATE -> seq = last_seq + 1)
  -> Pure scoring update (legal balls, overs, CRR, wickets, over scoring)
  -> INSERT balls + UPDATE matches + score pending predictions
  -> COMMIT
  -> Immediately publish { type: "ball", seq, scorecard, winProbability } to Pub/Sub -> WS room
  -> (Async, never blocks broadcast) Generate 1-line commentary -> UPDATE balls -> publish { type: "commentary", seq }
  -> (If innings ended) Generate 3-highlight summary -> INSERT innings_summaries -> publish { type: "innings_summary" }
```

### B. Zero-Loss Reconnect Replay (`M3`)
1. Every delivery gets a contiguous, monotonically increasing integer `seq` per match.
2. `client/src/lib/wsClient.js` tracks `lastSeq` and reconnects using `/ws?matchId=<id>&since=<lastSeq>` with exponential backoff.
3. On connection with `since`, `wsHub.js` marks the client `replaying = true`:
   - Any live events emitted while the replay query executes are appended to `ctx.buffer`.
   - Missed balls (`seq > since`, `ORDER BY seq ASC`) are streamed in pages of 500, followed by `replay_complete`.
   - `ctx.buffer` is flushed, skipping any ball with `seq <= ctx.lastSentSeq` (strict deduplication & order guarantee).
   - The client transitions to `replaying = false` for live delivery.

### C. Predictions Integrity (`M4`)
- Over numbers are 1-indexed. As soon as any ball in `(innings, over)` is recorded (including a wide or no-ball), `overStarted[over] = true` locks new predictions (`HTTP 409`).
- Double predictions are prevented both in validation and via MySQL `UNIQUE KEY (match_id, match_cycle, user_id, innings, over_num)` (`HTTP 409`).
- On over completion, pending predictions are scored atomically: `+10` exact bucket, `+3` adjacent bucket (`0-5 ↔ 6-10 ↔ 11+`), `0` otherwise.

### D. AI Grounding & Safety Guardrails (`M5`, `M6`)
- **Chat moderation**: Sliding-window per-user limiter (`5 messages / 10 seconds` → `HTTP 429` with `Retry-After`). Deterministic profanity/obfuscation/harassment/spam filter plus optional LLM classifier rejects abuse before DB insert or broadcast (`HTTP 422`).
- **Ask the Match**: Backend computes structured match facts from stored state and balls first. Off-topic/unanswerable prompts are refused immediately. Optional LLM responses undergo a post-generation numeric check — if any number is absent from the verified facts JSON, the answer falls back to the deterministic calculation.

---

## 4. Scaling to 100,000 Concurrent Fans

### What Breaks First
1. **Single-process WS fan-out & socket limits**: One Node instance holding 100k open sockets hits file-descriptor limits, memory pressure, and event-loop stalls during broadcast loops.
2. **Reconnect thundering herd on MySQL**: Tens of thousands of simultaneous `since=<seq>` queries after a brief ISP outage can exhaust the MySQL connection pool.
3. **Per-process rate limiting & reaction counters**: In-memory maps in `rateLimit.js` and `chat.js` do not share state across multiple instances.
4. **LLM latency & API quotas**: Calling an external LLM per fan request spikes latency and cost.

### Production Scaling Strategy
- **Horizontal WS tier**: Run multiple stateless Node instances (already demonstrated with `docker-compose.yml` + `nginx.conf` + Redis Pub/Sub) with sticky/least-conn routing and ~5–10k sockets per pod.
- **Hot replay cache**: Mirror the last ~500 balls per match in **Redis Streams** or an in-memory ring buffer; hit MySQL read replicas only for cold replays, with client jittered backoff.
- **Shared state in Redis**: Move chat rate limiting (atomic sliding-window Lua script) and live reaction counters to Redis.
- **Single AI generation per ball**: Generate commentary and innings summaries once per event, cache common `/ask` intents per `seq`, and isolate LLM calls behind timeouts + grounded fallbacks.
- **Database optimization**: Index `(match_id, seq)` (already defined in `schema.sql`), partition historical balls by match/cycle, and decouple high-volume chat inserts via an async write queue.

---

## 5. Verification & Testing

- **Unit tests**: `server/tests/scoring.test.js`, `server/tests/predictions.test.js`, `server/tests/ai.test.js`
- **Contract & realtime tests**: `server/tests/contract.test.js` (auth, RBAC, predictions locking/scoring, 50-client WS `< 1s` fan-out, reconnect replay, chat `429`/`422`, Ask grounding/refusal)
- **Standalone load test**: `node server/tests/loadTest.js [url] [clients]` (verified locally: **50/50 clients**, **7–20 ms** fan-out spread)
