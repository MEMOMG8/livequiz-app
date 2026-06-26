# LiveQuiz — Architecture

## System Overview

LiveQuiz is a real-time multiplayer trivia platform. Every component is serverless:
no servers to provision, no connection pools to manage, scales to zero when idle
and to millions when needed.

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          BROWSER (Host / Players)                       │
│                                                                         │
│   ┌──────────────┐         HTTP/S              ┌─────────────────────┐ │
│   │  Next.js UI  │ ◄────────────────────────── │   Vercel Edge CDN   │ │
│   │  (React)     │ ────────────────────────── ►│   (static assets)   │ │
│   └──────┬───────┘                             └─────────────────────┘ │
│          │                                                              │
│          │  WebSocket (wss://)          ┌──────────────────────────┐   │
│          │ ◄────────────────────────────┤  API Gateway WebSocket   │   │
│          │   { type: "invalidate" }     │  (us-east-1)             │   │
│          │                             └──────────────┬───────────┘   │
└──────────┼──────────────────────────────────────────── │ ──────────────┘
           │                                             │
           │ REST API calls                              │ PostToConnection
           ▼                                             │
┌─────────────────────────────────────────────────────── │ ──────────────┐
│                    VERCEL (Serverless Functions)        │               │
│                                                         │               │
│  POST /api/rooms              ─────────────────────►  DynamoDB         │
│  POST /api/rooms/[code]/join  ─────────────────────►  (write)          │
│  GET  /api/rooms/[code]/snapshot  ◄─────────────────  DynamoDB         │
│  POST /api/rooms/[code]/answer    ─────────────────►  (read+write)     │
│  POST /api/rooms/[code]/advance   ─────────────────►  DynamoDB         │
│                                                         │               │
│  POST /api/rooms/[code]/generate-questions              │               │
│       │                                                 │               │
│       │  fetch (HTTPS)                                  │               │
│       ▼                                                 │               │
│  ┌──────────────────┐                                  │               │
│  │  Anthropic API   │                                  │               │
│  │  claude-haiku    │                                  │               │
│  │  (AI generation) │                                  │               │
│  └────────┬─────────┘                                  │               │
│           │  5 generated questions (JSON)               │               │
│           └──────────────────────────────────────────► DynamoDB        │
│                                                        (write)          │
└─────────────────────────────────────────────────────── │ ──────────────┘
                                                          │
                        ┌─────────────────────────────────┘
                        │ DynamoDB Streams
                        │ (NEW_IMAGE on every write)
                        ▼
            ┌───────────────────────┐
            │  AWS Lambda           │
            │  livequiz-stream      │
            │                       │
            │  1. Detect ROOM#      │
            │     METADATA change   │
            │  2. Query all         │
            │     CONNECTION# items │
            │     for that room     │
            │  3. PostToConnection  │──► API Gateway WebSocket ──► Browsers
            │     { invalidate }    │
            └───────────────────────┘

            ┌───────────────────────┐
            │  AWS Lambda           │
            │  livequiz-ws          │
            │                       │
            │  $connect    → noop   │
            │  subscribe   → write  │◄── Browser sends
            │    CONNECTION# item   │    { action:"subscribe",
            │    to DynamoDB        │      roomCode:"ABC123" }
            │  $disconnect → delete │
            │    CONNECTION# item   │
            └───────────────────────┘
```

---

## DynamoDB — Single-Table Design

**Table name:** `LiveQuiz`  
**Billing:** PAY_PER_REQUEST  
**TTL attribute:** `expiresAt` (rooms auto-delete after 24 h)  
**Streams:** Enabled — `NEW_IMAGE` view type

### Entity Schema

| Entity | PK | SK | Key attributes |
|---|---|---|---|
| Room | `ROOM#{code}` | `METADATA` | status, currentQuestionIndex, totalQuestions, timeLimitSeconds, questionStartedAt, hostPlayerId |
| Player | `ROOM#{code}` | `PLAYER#{playerId}` | displayName, score, isHost |
| Question | `ROOM#{code}` | `QUESTION#{0000}` | text, options[], correctOptionIndex, timeLimitSeconds |
| Answer | `ROOM#{code}` | `ANSWER#{0000}#{playerId}` | selectedOptionIndex, isCorrect, pointsAwarded, answeredAt |
| WS Connection | `ROOM#{code}` | `CONNECTION#{connId}` | connectionId, domainName, stage |
| WS Reverse lookup | `CONNECTION#{connId}` | `METADATA` | roomCode |

### Access Patterns

| Operation | DynamoDB call | Notes |
|---|---|---|
| Get full game state | `Query PK=ROOM#{code}` | One call returns room + all players + all questions + all answers |
| Submit answer | `PutItem` + `UpdateItem ADD score` | Atomic score increment; `PutItem` acts as idempotency guard |
| Advance question | `UpdateItem` on METADATA | Conditional on `hostPlayerId` |
| Get connections for push | `Query PK=ROOM#{code}, SK begins_with CONNECTION#` | Stream Lambda fans out to all sockets |
| Disconnect cleanup | `GetItem CONNECTION#{connId}` → `DeleteItem` both items | Reverse lookup avoids a scan |

---

## Real-Time Flow (end-to-end, < 500 ms)

```
Host clicks "Next question"
    │
    ▼
POST /api/rooms/{code}/advance          (~40 ms, Vercel → DynamoDB)
    │
    ▼
DynamoDB writes METADATA item
    │
    ▼ (async, ~100 ms)
DynamoDB Streams fires NEW_IMAGE record
    │
    ▼
Lambda livequiz-stream invoked
  - reads CONNECTION# items for room
  - calls PostToConnection for each WebSocket client
    │
    ▼ (WebSocket push, ~20 ms)
All browsers receive { type: "invalidate" }
    │
    ▼
Each client calls GET /api/rooms/{code}/snapshot (~80 ms)
    │
    ▼
UI updates — total round-trip ≈ 240 ms
```

---

## Why This Scales to Millions

| Layer | Scaling mechanism |
|---|---|
| DynamoDB | Partitioned by `ROOM#{code}` — horizontal shard per room, unlimited throughput |
| Vercel Functions | Cold-start < 200 ms, auto-scale per request, no idle cost |
| API Gateway WebSocket | Managed service, designed for millions of concurrent connections |
| Lambda | Event-driven, scales to 1000 concurrent per region by default |
| TTL | Rooms expire automatically — no cleanup jobs, no storage accumulation |
