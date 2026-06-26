# LiveQuiz — Real-time AI-powered multiplayer trivia

> Type a topic. Get 5 questions. Play live with anyone.

**Live demo → https://livequiz-app-psi.vercel.app**

---

## What it does

Type a topic — "JavaScript", "World History", "Marvel Movies" — and Claude AI generates 5 custom trivia questions in ~2 seconds. Share a 6-character room code. Everyone answers simultaneously on their phones. Scores are weighted by speed. The leaderboard updates in real time via WebSocket.

No sign-up, no install. Works on any device with a browser.

## How it works

```
1. Host types a topic → Claude claude-haiku-4-5 generates 5 questions (~2s)
2. Share the 6-character room code with players
3. Players join from any device — no account needed
4. Everyone answers simultaneously, faster = more points
5. Live leaderboard updates after each question via WebSocket
6. Animated podium at the end
```

## Architecture

```
                      ┌──────────────────────────────────────┐
                      │           Vercel (serverless)         │
                      │                                       │
  Browser  ◄──REST──► │  Next.js API Routes                  │
  Browser  ◄──WS────► │  /rooms  /answer  /advance           │
                      └─────────────────┬────────────────────┘
                                        │ read / write
                                        ▼
                               ┌─────────────────┐
                               │  AWS DynamoDB    │
                               │  "LiveQuiz"      │
                               │  single-table    │
                               └────────┬─────────┘
                                        │ DynamoDB Streams
                                        ▼
                               ┌─────────────────────┐
                               │  Lambda             │
                               │  livequiz-stream    │
                               └──────────┬──────────┘
                                          │ PostToConnection
                                          ▼
                               ┌──────────────────────┐
                               │  API Gateway         │
                               │  WebSocket           │
                               └──────────┬───────────┘
                                          │ { type: "invalidate" }
                                          ▼
                                   All connected clients
                                   immediately refetch snapshot
```

### Real-time flow

1. Any state change (answer submitted, host advances) writes to DynamoDB
2. DynamoDB Stream triggers `livequiz-stream` Lambda
3. Lambda queries `CONNECTION#` items for the affected room
4. Broadcasts `{ type: "invalidate" }` via API Gateway Management API
5. Each client re-fetches `/api/rooms/[code]/snapshot` immediately
6. Stale connections (HTTP 410) are cleaned up in the same pass

**Fallback:** when `NEXT_PUBLIC_WS_URL` is not configured, the `useGameSnapshot` hook polls every 1.5 s automatically.

## Single-table DynamoDB design

| Entity | PK | SK |
|---|---|---|
| Room metadata | `ROOM#{code}` | `METADATA` |
| Player | `ROOM#{code}` | `PLAYER#{id}` |
| Question | `ROOM#{code}` | `QUESTION#{0000}` |
| Answer | `ROOM#{code}` | `ANSWER#{0000}#{playerId}` |
| WS connection | `ROOM#{code}` | `CONNECTION#{connId}` |
| Connection ↔ Room lookup | `CONNECTION#{connId}` | `METADATA` |

All items carry a **24 h TTL** (`expiresAt`). No cleanup jobs needed.

The snapshot endpoint reads all room data with a **single `QueryCommand`** on `pk = ROOM#{code}` and partitions by SK prefix — one round-trip regardless of room size.

## Scoring

Speed-weighted, calculated server-side at answer time:

```
points = round(500 + 500 × max(0, 1 − elapsed_ms / time_limit_ms))
```

Base 500 pts + up to 500 speed bonus. Answer submissions are **idempotent** — duplicate requests return the cached result.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), TypeScript, Tailwind CSS v4 |
| Fonts | Bebas Neue (display) + Manrope (body) via `next/font` |
| Database | AWS DynamoDB — single-table design with TTL |
| Real-time | API Gateway WebSocket + DynamoDB Streams + Lambda (Node.js 18) |
| AI | Anthropic Claude `claude-haiku-4-5` — 5 questions per topic |
| Hosting | Vercel — serverless API routes + Next.js frontend |
| Infra | Bash + AWS CLI (`scripts/setup-websocket.sh`) — provisions all AWS resources |

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `AWS_ACCESS_KEY_ID` | ✅ | IAM credentials for DynamoDB |
| `AWS_SECRET_ACCESS_KEY` | ✅ | IAM credentials |
| `AWS_REGION` | — | DynamoDB region (default: `us-east-1`) |
| `DYNAMODB_TABLE` | — | Table name (default: `LiveQuiz`) |
| `ANTHROPIC_API_KEY` | ✅ | Anthropic API key for question generation |
| `NEXT_PUBLIC_WS_URL` | ✅ | API Gateway WebSocket URL (e.g. `wss://xxx.execute-api.us-east-1.amazonaws.com/prod`) |

## Local development

```bash
git clone <repo>
cd livequiz-app

# Create .env.local with the variables above
cp .env.example .env.local  # fill in your values

npm install
npm run dev
# → http://localhost:3000
```

## AWS infrastructure setup

Provisions IAM role, two Lambda functions, API Gateway WebSocket API, and DynamoDB Streams in one script:

```bash
# Prerequisites: AWS CLI v2 configured, Node 18+, Python 3
bash scripts/setup-websocket.sh
```

The script prints the `NEXT_PUBLIC_WS_URL` value to add to Vercel environment variables.

---

Built for **H0: Hack the Zero Stack** — Vercel + AWS Databases track.
