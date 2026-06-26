import { DynamoDBClient } from "@aws-sdk/client-dynamodb"
import { DynamoDBDocumentClient, PutCommand, DeleteCommand, GetCommand } from "@aws-sdk/lib-dynamodb"

const TABLE = process.env.DYNAMODB_TABLE ?? "LiveQuiz"
const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}))

export async function handler(event) {
  const { routeKey, connectionId, domainName, stage } = event.requestContext

  if (routeKey === "$connect") {
    return { statusCode: 200 }
  }

  if (routeKey === "$disconnect") {
    try {
      const lookup = await dynamo.send(new GetCommand({
        TableName: TABLE,
        Key: { pk: `CONNECTION#${connectionId}`, sk: "METADATA" },
      }))

      if (lookup.Item?.roomCode) {
        await dynamo.send(new DeleteCommand({
          TableName: TABLE,
          Key: { pk: `ROOM#${lookup.Item.roomCode}`, sk: `CONNECTION#${connectionId}` },
        }))
      }

      await dynamo.send(new DeleteCommand({
        TableName: TABLE,
        Key: { pk: `CONNECTION#${connectionId}`, sk: "METADATA" },
      }))
    } catch {
      // Best-effort cleanup — TTL will eventually expire stale items
    }
    return { statusCode: 200 }
  }

  // $default / subscribe — associate this connection with a room
  if (event.body) {
    try {
      const body = JSON.parse(event.body)
      if (body.action === "subscribe" && body.roomCode) {
        const roomCode = String(body.roomCode).toUpperCase().slice(0, 8)
        const ttl = Math.floor(Date.now() / 1000) + 7200 // 2-hour TTL

        await Promise.all([
          // Forward index: room → connections (used by stream handler)
          dynamo.send(new PutCommand({
            TableName: TABLE,
            Item: {
              pk: `ROOM#${roomCode}`,
              sk: `CONNECTION#${connectionId}`,
              connectionId,
              roomCode,
              domainName,
              stage,
              expiresAt: ttl,
            },
          })),
          // Reverse index: connection → room (used by $disconnect handler)
          dynamo.send(new PutCommand({
            TableName: TABLE,
            Item: {
              pk: `CONNECTION#${connectionId}`,
              sk: "METADATA",
              roomCode,
              expiresAt: ttl,
            },
          })),
        ])
      }
    } catch {
      // Ignore malformed messages
    }
  }

  return { statusCode: 200 }
}
