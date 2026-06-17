import { PutCommand, GetCommand } from "@aws-sdk/lib-dynamodb"
import { db, TABLE, ttlInSeconds, pk, skMeta } from "@/lib/dynamo"
import type { NextRequest } from "next/server"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params
  const body = await request.json()
  const { playerId, displayName } = body as { playerId: string; displayName: string }

  if (!playerId || !displayName?.trim()) {
    return Response.json({ error: "Missing playerId or displayName" }, { status: 400 })
  }

  // Check room exists and is in lobby
  const roomResult = await db.send(new GetCommand({
    TableName: TABLE,
    Key: { pk: pk(code), sk: skMeta() },
  }))

  if (!roomResult.Item) {
    return Response.json({ error: "Room not found" }, { status: 404 })
  }
  if (roomResult.Item.status !== "lobby") {
    return Response.json({ error: "Game already started" }, { status: 409 })
  }

  await db.send(new PutCommand({
    TableName: TABLE,
    Item: {
      pk: pk(code),
      sk: `PLAYER#${playerId}`,
      playerId,
      displayName: displayName.trim().slice(0, 20),
      score: 0,
      isHost: false,
      expiresAt: ttlInSeconds(24),
    },
  }))

  return Response.json({ playerId, displayName: displayName.trim(), roomCode: code })
}
