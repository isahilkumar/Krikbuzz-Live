# Krikbuzz Live

**Live Demo:** [https://krikbuzz-live-t8sd.onrender.com/](https://krikbuzz-live-t8sd.onrender.com/)  
**Health Check:** [https://krikbuzz-live-t8sd.onrender.com/api/health](https://krikbuzz-live-t8sd.onrender.com/api/health) · **WebSocket:** `wss://krikbuzz-live-t8sd.onrender.com/ws?matchId=demo`

A mobile-first, real-time cricket match centre built with **Node.js (Express + WebSockets)**, **React (Vite + PWA)**, and **MySQL 8**, featuring an always-live looping ball simulator, zero-loss reconnect replay, over predictions with live leaderboard, AI-moderated fan chat, grounded AI commentary, voice-enabled "Ask the Match", Redis pub/sub scaling, and offline PWA scorecard support.

---

## Architecture

```mermaid
flowchart LR
    Client["React Mobile-First PWA (Offline Scorecard + Voice Ask + Wicket Alerts)"]
    Nginx["Nginx Load Balancer (WS + HTTP)"]
    S1["Node Server Instance 1 (Express + wsHub + Simulator)"]
    S2["Node Server Instance 2 (Express + wsHub)"]
    Redis["Redis Pub/Sub (G1 Multi-Instance Fan-Out)"]
    MySQL["MySQL 8 (Users, Matches, Balls, Predictions, Chat, Summaries)"]
    LLM["LLM Provider (Gemini / OpenAI / Groq / OpenRouter)"]

    Client <-->|"HTTP /api + WS /ws"| Nginx
    Nginx <--> S1
    Nginx <--> S2
    S1 <-->|"Broadcast events"| Redis
    S2 <-->|"Broadcast events"| Redis
    S1 <--> MySQL
    S2 <--> MySQL
    S1 -.->|"Async commentary, moderation, Q&A, summary"| LLM
```

### Key Guarantees
- **Sub-second fan-out**: WebSocket payloads are serialized once per event and broadcast directly to every open client in the match room.
- **Zero-loss reconnect replay**: Every ball gets a monotonically increasing integer `seq` inside a MySQL transaction (`SELECT ... FOR UPDATE`). Reconnecting clients connect with `/ws?matchId=<id>&since=<lastSeq>`. The hub buffers live events while streaming missed balls in strict ascending `seq` order, then drains deduplicated live events.
- **Non-blocking AI commentary**: Deliveries persist and broadcast *immediately*; one-line grounded AI commentary generates asynchronously and patches the ball via a follow-up `commentary` WebSocket event.
- **Strict grounding & guardrails**: "Ask the Match" only answers from stored match data, runs numeric verification on LLM responses, and politely refuses questions the data cannot answer (e.g., weather, salary, off-field trivia). Deterministic fallbacks keep every feature working even without an API key.

---

## Tech Stack

- **Backend**: Node.js 22, Express 4, `ws`, `mysql2/promise`, `zod`, `ioredis` (optional G1 scaling)
- **Frontend**: React 18, Vite 6, `lucide-react`, custom broadcast-dark responsive CSS design system
- **Database**: MySQL 8 (`server/sql/schema.sql`) with `DB_MODE=memory` option strictly for running fast automated tests without a MySQL daemon
- **Scaling (G1)**: Redis Pub/Sub + Nginx + 2 Node instances via `docker-compose.yml`
- **AI**: Multi-provider client supporting Gemini, OpenAI, Groq, and OpenRouter + grounded deterministic engine fallback

---

## Quick Start

### Option 1: Docker Compose (Full Stack + MySQL + Redis + 2 Node Instances)

```bash
cp .env.example .env
# Optional: add LLM_API_KEY in .env
docker compose up --build
```

Open `http://localhost:4000` (Nginx load-balances across `server1` and `server2` with Redis pub/sub).

### Option 2: Local Development (Node + React + MySQL)

1. Start MySQL 8 locally and create credentials matching `.env`:
   ```bash
   cp .env.example .env
   ```
   The server automatically applies `server/sql/schema.sql` and seeds the `demo` always-live match plus the admin account on first boot.

2. Install dependencies:
   ```bash
   npm run install:all
   ```

3. Run server and client in dev mode:
   ```bash
   # Terminal 1 (API + WS + Simulator on :4000)
   npm run dev:server

   # Terminal 2 (React Vite dev server on :5173)
   npm run dev:client
   ```

4. Quick run without a local MySQL daemon (testing only):
   ```powershell
   # PowerShell
   $env:DB_MODE="memory"; npm run dev:server
   ```

### Seeded Admin Account
- **Email**: `admin@krikbuzz.live` (override via `ADMIN_EMAIL`)
- **Password**: `Admin@12345` (override via `ADMIN_PASSWORD`)
- Public signup (`POST /api/auth/signup`) **always** assigns role `fan`.

---

## Required API & WebSocket Contract

| Endpoint | Auth | Description |
| --- | --- | --- |
| `GET /api/health` | Public | Returns `{ "status": "ok", ... }` |
| `POST /api/auth/signup` | Public | `{ email, password, name }` → `{ token, user }` (`role: "fan"`) |
| `POST /api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET /api/auth/me` | Bearer | Returns authenticated user profile |
| `GET /api/matches` | Public | Lists matches including always-live `demo` match |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Returns `{ balls: [...] }` strictly after `seq` in order |
| `GET /api/matches/:id/scorecard` | Public | Full live batting/bowling/FOW scorecard |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Replays missed balls with `type: "ball"` and increasing `seq`, then streams live events |
| `POST /api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`). Locked once over starts (`409`); no duplicates (`409`) |
| `GET /api/matches/:id/leaderboard` | Public | Live ranked leaderboard (10 pts exact, 3 pts adjacent, 0 otherwise) |
| `GET /api/matches/:id/chat` | Public | Recent approved fan chat messages |
| `POST /api/matches/:id/chat` | Bearer | `{ text }`. Rate limited **5 / 10s** (`429`). AI moderation blocks abuse (`422`) |
| `POST /api/matches/:id/ask` | Optional | `{ question }` → `{ answer, grounded, refused, source }` |
| `POST /api/matches/:id/simulate` | **Admin only** | Injects deliveries or pauses/resumes/resets (`401` unauth, `403` fan) |

---

## Tests & Benchmarks

Run all unit and contract tests (includes the **50-client concurrent WebSocket <1s fan-out test** and **zero-loss reconnect replay test**):

```bash
npm test
```

Run the standalone 50-client load test against a live server:

```bash
npm run test:load
# or custom target / count:
node server/tests/loadTest.js http://localhost:4000 50
```

---

## Requirements Checklist

- **M1 Auth & Roles**: scrypt salted hashing, HS256 JWT Bearer auth, `fan`/`admin` enforced on server (`401`/`403`).
- **M2 Live Feed & Data Model**: MySQL transactional monotonic `seq`, legal-ball-only overs, accurate CRR/RRR, wides/no-balls/byes/legbyes/wickets.
- **M3 Realtime**: WebSocket hub with single-serialization fan-out (<1s for 50+ clients) and replay-before-live catch-up.
- **M4 Predictions & Leaderboard**: Pre-over bucket predictions (`0-5`, `6-10`, `11+`), unique constraint & over-start lock, 10/3/0 scoring, live leaderboard updates.
- **M5 Fan Chat**: Realtime WebSocket chat, 5 messages / 10s sliding-window rate limit (`429`), AI moderation blocking abuse (`422`).
- **M6 AI Features**: Non-blocking grounded 1-line commentary per ball; "Ask the Match" grounded Q&A with numeric verifier & strict refusal of out-of-scope questions.
- **M7 Product Quality**: Mobile-first responsive UI, loading/empty/error states, keyboard focus rings, ARIA live regions, reduced-motion support.
- **G1 Scaling**: Redis Pub/Sub adapter + 2-instance Docker Compose + Nginx config.
- **G2 Innings Summary**: Auto-generated 3-highlight summary persisted & broadcast when an innings concludes.
- **Bonus Features**:
  - **Wicket Push Notifications** (Browser Notification API + Service Worker + subtle audio chime toggle).
  - **Offline PWA Scorecard** (`manifest.webmanifest`, `sw.js` caching app shell & API snapshots, `localStorage` fallback scorecard with honest offline indicator).
  - **Voice "Ask the Match"** (Web Speech API microphone input + optional SpeechSynthesis read-aloud replies).

---

## Walkthrough Q&A (Evaluation Guide)

### 1. How does a reconnecting fan get every missed ball without duplicates or out-of-order updates?
1. Every delivery on a match is written inside a **MySQL transaction** (`SELECT current_cycle, last_seq FROM matches WHERE id = ? FOR UPDATE`) so `seq` is strictly contiguous and monotonically increasing (`1, 2, 3, ...`) even during concurrent writes or demo match restarts.
2. The React client tracks `lastSeqRef` for the highest ball `seq` processed. When a connection drops and reconnects, [wsClient.js](client/src/lib/wsClient.js) automatically opens `/ws?matchId=<id>&since=<lastSeq>`.
3. Inside [wsHub.js](server/src/realtime/wsHub.js), the new socket starts in `replaying = true` mode:
   - Any live balls emitted while the DB query runs are queued in `ctx.buffer` instead of overtaking replay.
   - The server streams every missed ball (`seq > since`, `ORDER BY seq ASC`) in pages of 500 and emits `replay_complete`.
   - Finally, it drains `ctx.buffer`, skipping any ball with `seq <= ctx.lastSentSeq` (strict deduplication), then switches `replaying = false` for zero-gap live streaming.

### 2. How do you stop the AI from inventing stats?
- **Calculate first, narrate second**: [askMatch.js](server/src/ai/askMatch.js) computes exact batting, bowling, run rate, boundary, target, partnership, and statistical win-probability JSON strictly from stored match state and ball records.
- **Explicit refusal layer**: Off-topic or unanswerable questions (weather, player salary, off-field news, betting odds, coding, etc.) are rejected before ever reaching an LLM.
- **Post-generation numeric verifier**: When an LLM API key is configured, every number in the LLM output is extracted and checked against the exact set of numbers present in the match facts JSON. If any number is not grounded in the facts, the answer is discarded and replaced with the deterministic verified calculation.
- **Non-blocking commentary**: Ball deliveries persist and broadcast immediately. One-line commentary ([commentary.js](server/src/ai/commentary.js)) runs asynchronously after broadcast and validates all numbers against the delivery object before patching via a follow-up `type: "commentary"` WebSocket event.

### 3. What breaks first at 100,000 concurrent fans — and how do you fix it?
1. **Single-process WebSocket fan-out & memory/FD limits**: One Node instance holding 100k TLS/WS sockets hits CPU event-loop pauses during `ws.send()` loops and OS memory/file-descriptor limits.
   - *Fix*: Scale horizontally behind Nginx/ALB using **G1 Redis Pub/Sub** (or dedicated WS fan-out tier / NATS / uWebSockets.js), pre-serializing each ball frame once and sharding ~5–10k sockets per pod.
2. **Reconnect "thundering herd" hitting MySQL**: If a brief stadium/ISP drop disconnects 50k fans and all reconnect with `since=<seq>` at the same second, 50k `SELECT * FROM balls WHERE seq > ?` queries will saturate MySQL connections.
   - *Fix*: Serve recent replay windows from a **Redis Streams / in-memory ring buffer** per match, add client **jittered exponential backoff** (already in `wsClient.js`), and route cold replays to MySQL read replicas.
3. **In-memory chat rate limiter & reaction counters**: Currently stored per Node process (`rateLimit.js` / `chat.js`). Across multiple instances, a user could bypass the 5/10s cap by hitting different nodes.
   - *Fix*: Move sliding-window rate limits and reaction counters to **Redis** (`ZREMRANGEBYSCORE` / atomic Lua script + `HINCRBY`).
4. **LLM rate limits, latency & cost**: Calling an LLM per fan question or per delivery won't survive spikes.
   - *Fix*: Generate ball commentary **once per delivery** (not per fan) and cache it; cache hot `/ask` intents (top scorer, CRR, win probability) per `seq` for a few seconds.
5. **Database write-lock contention**: `SELECT ... FOR UPDATE` on `matches` is fine for a single match (~1 ball/2.5s), but at thousands of concurrent matches or heavy chat writes, batch chat writes / partition `balls` by `match_id`.
