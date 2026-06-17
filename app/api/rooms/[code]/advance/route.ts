import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb"
import { db, TABLE, pk, skMeta } from "@/lib/dynamo"
import type { NextRequest } from "next/server"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params
  const body = await request.json()
  const { hostPlayerId } = body as { hostPlayerId: string }

  const roomResult = await db.send(new GetCommand({
    TableName: TABLE,
    Key: { pk: pk(code), sk: skMeta() },
  }))

  const room = roomResult.Item
  if (!room) return Response.json({ error: "Room not found" }, { status: 404 })
  if (room.hostPlayerId !== hostPlayerId) return Response.json({ error: "Not the host" }, { status: 403 })

  let newStatus: string
  let updateExpression: string
  let expressionValues: Record<string, unknown>

  if (room.status === "lobby") {
    // Start the game: lobby → active (question 0)
    newStatus = "active"
    updateExpression = "SET #status = :s, questionStartedAt = :t"
    expressionValues = { ":s": "active", ":t": Date.now() }
  } else if (room.status === "active") {
    // Close answers: active → results
    newStatus = "results"
    updateExpression = "SET #status = :s"
    expressionValues = { ":s": "results" }
  } else if (room.status === "results") {
    const nextIndex = room.currentQuestionIndex + 1
    if (nextIndex >= room.totalQuestions) {
      // All questions done: results → finished
      newStatus = "finished"
      updateExpression = "SET #status = :s"
      expressionValues = { ":s": "finished" }
    } else {
      // Next question: results → active (nextIndex)
      newStatus = "active"
      updateExpression = "SET #status = :s, currentQuestionIndex = :qi, questionStartedAt = :t"
      expressionValues = { ":s": "active", ":qi": nextIndex, ":t": Date.now() }
    }
  } else {
    return Response.json({ error: "Game already finished" }, { status: 409 })
  }

  await db.send(new UpdateCommand({
    TableName: TABLE,
    Key: { pk: pk(code), sk: skMeta() },
    UpdateExpression: updateExpression,
    ExpressionAttributeNames: { "#status": "status" },
    ExpressionAttributeValues: expressionValues,
  }))

  return Response.json({ status: newStatus })
}
