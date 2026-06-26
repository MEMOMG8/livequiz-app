import { PutCommand, BatchWriteCommand } from "@aws-sdk/lib-dynamodb"
import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb"
import { db, TABLE, ttlInSeconds, pk, skMeta, skQuestion } from "@/lib/dynamo"
import type { Question } from "@/lib/types"

export async function POST(request: Request) {
  const body = await request.json()
  const { questions, timeLimitSeconds = 20, hostPlayerId, hostDisplayName, questionCount } = body as {
    questions: Array<{ text: string; options: string[]; correctOptionIndex: number; timeLimitSeconds?: number }>
    timeLimitSeconds?: number
    hostPlayerId: string
    hostDisplayName: string
    questionCount?: number
  }

  if (!questions?.length || !hostPlayerId || !hostDisplayName) {
    return Response.json({ error: "Missing required fields" }, { status: 400 })
  }

  const code = Math.random().toString(36).substring(2, 8).toUpperCase()
  const expires = ttlInSeconds(24)
  const roomPk = pk(code)

  // Write room metadata — condition prevents clobbering an existing room on the rare code collision
  try {
    await db.send(new PutCommand({
      TableName: TABLE,
      Item: {
        pk: roomPk,
        sk: skMeta(),
        code,
        status: "lobby",
        currentQuestionIndex: 0,
        totalQuestions: questionCount ?? questions.length,
        timeLimitSeconds,
        hostPlayerId,
        questionStartedAt: null,
        expiresAt: expires,
      },
      ConditionExpression: "attribute_not_exists(pk)",
    }))
  } catch (err) {
    if (err instanceof ConditionalCheckFailedException) {
      return Response.json({ error: "Room code collision — please try again" }, { status: 409 })
    }
    throw err
  }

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

  // Batch write placeholder questions (replaced by AI generation immediately after)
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

  const batchResult = await db.send(new BatchWriteCommand({
    RequestItems: { [TABLE]: questionItems },
  }))

  const unprocessed = batchResult.UnprocessedItems?.[TABLE]
  if (unprocessed && unprocessed.length > 0) {
    await new Promise((r) => setTimeout(r, 200))
    await db.send(new BatchWriteCommand({ RequestItems: { [TABLE]: unprocessed } }))
  }

  return Response.json({ code, status: "lobby" }, { status: 201 })
}
