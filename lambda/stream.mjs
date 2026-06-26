import { DynamoDBClient } from "@aws-sdk/client-dynamodb"
import { DynamoDBDocumentClient, QueryCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb"
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from "@aws-sdk/client-apigatewaymanagementapi"
import { unmarshall } from "@aws-sdk/util-dynamodb"

const TABLE = process.env.DYNAMODB_TABLE ?? "LiveQuiz"
const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}))

export async function handler(event) {
  // Group affected rooms to avoid duplicate broadcasts within the same batch
  const roomCodes = new Set()

  for (const record of event.Records) {
    const newImage = record.dynamodb?.NewImage
    if (!newImage) continue

    const item = unmarshall(newImage)
    const pk = item.pk ?? ""

    // Only react to items that belong to a room (PK starts with ROOM#)
    // Skip CONNECTION# reverse-lookup items
    if (!pk.startsWith("ROOM#")) continue

    const roomCode = pk.slice(5) // strip "ROOM#"
    if (roomCode) roomCodes.add(roomCode)
  }

  for (const roomCode of roomCodes) {
    await broadcastInvalidate(roomCode)
  }
}

async function broadcastInvalidate(roomCode) {
  // Fetch all active WebSocket connections for this room
  const result = await dynamo.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
    ExpressionAttributeValues: {
      ":pk": `ROOM#${roomCode}`,
      ":prefix": "CONNECTION#",
    },
  }))

  const connections = result.Items ?? []
  if (!connections.length) return

  const { domainName, stage } = connections[0]
  const apigw = new ApiGatewayManagementApiClient({
    endpoint: `https://${domainName}/${stage}`,
  })

  const payload = JSON.stringify({ type: "invalidate", roomCode })

  await Promise.allSettled(
    connections.map(async (conn) => {
      try {
        await apigw.send(new PostToConnectionCommand({
          ConnectionId: conn.connectionId,
          Data: payload,
        }))
      } catch (err) {
        // 410 = connection no longer exists — clean up the stale item
        if (err.$metadata?.httpStatusCode === 410) {
          await dynamo.send(new DeleteCommand({
            TableName: TABLE,
            Key: { pk: `ROOM#${roomCode}`, sk: `CONNECTION#${conn.connectionId}` },
          })).catch(() => {})
        }
      }
    })
  )
}
