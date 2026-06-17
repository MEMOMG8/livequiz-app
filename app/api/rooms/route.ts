import { PutCommand, BatchWriteCommand } from "@aws-sdk/lib-dynamodb"
import { db, TABLE, ttlInSeconds, pk, skMeta, skQuestion } from "@/lib/dynamo"
import type { Question } from "@/lib/types"

export async function POST(request: Request) {
  const body = await request.json()
  const { questions, timeLimitSeconds = 20, hostPlayerId, hostDisplayName } = body as {
    questions: Array<{ text: string; options: string[]; correctOptionIndex: number; timeLimitSeconds?: number }>
    timeLimitSeconds?: number
    hostPlayerId: string
    hostDisplayName: string
  }

  if (!questions?.length || !hostPlayerId || !hostDisplayName) {
    return Response.json({ error: "Missing required fields" }, { status: 400 })
  }

  const code = Math.random().toString(36).substring(2, 8).toUpperCase()
  const expires = ttlInSeconds(24)
  const roomPk = pk(code)

  // Write room metadata
  await db.send(new PutCommand({
    TableName: TABLE,
    Item: {
      pk: roomPk,
      sk: skMeta(),
      code,
      status: "lobby",
      currentQuestionIndex: 0,
      totalQuestions: questions.length,
      timeLimitSeconds,
      hostPlayerId,
      questionStartedAt: null,
      expiresAt: expires,
    },
  }))

  // Write host player
  await db.send(new PutCommand({
    TableName: TABLE,
    Item: {
      pk: roomPk,
      sk: `PLAYER#${hostPlayerId}`,
      playerId: hostPlayerId,
      displayName: hostDisplayName,
      score: 0,
      isHost: true,
      expiresAt: expires,
    },
  }))

  // Batch write questions (max 25 per batch, enough for a quiz)
  const questionItems = questions.map((q, i) => ({
    PutRequest: {
      Item: {
        pk: roomPk,
        sk: skQuestion(i),
        index: i,
        text: q.text,
        options: q.options,
        correctOptionIndex: q.correctOptionIndex,
        timeLimitSeconds: q.timeLimitSeconds ?? timeLimitSeconds,
        expiresAt: expires,
      },
    },
  }))

  await db.send(new BatchWriteCommand({
    RequestItems: { [TABLE]: questionItems },
  }))

  return Response.json({ code, status: "lobby" }, { status: 201 })
}
