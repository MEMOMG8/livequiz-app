# LiveQuiz — AWS Infrastructure

The `scripts/setup-websocket.sh` script provisions all AWS resources required for
real-time WebSocket support. Run it once from the repo root after cloning.

## What it creates

| Resource | Description |
|---|---|
| IAM role `livequiz-lambda-role` | Execution role for both Lambdas — DynamoDB full access + API Gateway `ManageConnections` |
| Lambda `livequiz-ws` | Handles WebSocket `$connect` / `$disconnect` / `subscribe` routes |
| Lambda `livequiz-stream` | Triggered by DynamoDB Streams, fans out `{ type: "invalidate" }` to all connected clients |
| API Gateway WebSocket API | Routes: `$connect`, `$disconnect`, `$default`, `subscribe` |
| DynamoDB Streams | Enabled on the `LiveQuiz` table with `NEW_IMAGE` view type |
| Event source mapping | Links DynamoDB Stream → `livequiz-stream` Lambda |

## Lambda source

| File | Role |
|---|---|
| `lambda/ws.mjs` | WebSocket connection manager — writes/deletes `CONNECTION#` items in DynamoDB |
| `lambda/stream.mjs` | DynamoDB Stream processor — queries `CONNECTION#` items and calls `PostToConnection` |
| `lambda/package.json` | Dependencies: `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `@aws-sdk/client-apigatewaymanagementapi`, `@aws-sdk/util-dynamodb` |

## Setup

```bash
# Prerequisites: AWS CLI v2 configured, Node.js 18+, Python 3
bash scripts/setup-websocket.sh
```

The script prints the `NEXT_PUBLIC_WS_URL` value to add to Vercel environment variables.

## Real-time flow

```
Write to DynamoDB
    │
    ▼ (~100 ms)
DynamoDB Stream fires NEW_IMAGE record
    │
    ▼
Lambda livequiz-stream
  ├── Query CONNECTION# items for the affected room
  ├── PostToConnection { type: "invalidate" } to each socket
  └── Delete stale connections (HTTP 410 response)
    │
    ▼ (WebSocket push, ~20 ms)
All browsers re-fetch /api/rooms/[code]/snapshot
```
