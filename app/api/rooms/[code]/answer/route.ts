import { PutCommand, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb"
import { db, TABLE, ttlInSeconds, pk, skMeta, skQuestion, skAnswer } from "@/lib/dynamo"
import type { NextRequest } from "next/server"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params
  const body = await request.json()
  const { playerId, questionIndex, selectedOptionIndex } = body as {
    playerId: string
    questionIndex: number
    selectedOptionIndex: number
  }

  if (!playerId || questionIndex === undefined || selectedOptionIndex === undefined) {
    return Response.json({ error: "Missing fields" }, { status: 400 })
  }

  // Fetch room + question in parallel
  const [roomResult, questionResult] = await Promise.all([
    db.send(new GetCommand({ TableName: TABLE, Key: { pk: pk(code), sk: skMeta() } })),
    db.send(new GetCommand({ TableName: TABLE, Key: { pk: pk(code), sk: skQuestion(questionIndex) } })),
  ])

  const room = roomResult.Item
  const question = questionResult.Item

  if (!room) return Response.json({ error: "Room not found" }, { status: 404 })
  if (!question) return Response.json({ error: "Question not found" }, { status: 404 })
  if (room.status !== "active") return Response.json({ error: "Question not active" }, { status: 409 })
  if (room.currentQuestionIndex !== questionIndex) {
    return Response.json({ error: "Wrong question index" }, { status: 409 })
  }

  // Idempotency: if already answered, return existing answer
  const existingAnswer = await db.send(new GetCommand({
    TableName: TABLE,
    Key: { pk: pk(code), sk: skAnswer(questionIndex, playerId) },
  }))
  if (existingAnswer.Item) {
    return Response.json({
      isCorrect: existingAnswer.Item.isCorrect,
      pointsAwarded: existingAnswer.Item.pointsAwarded,
    })
  }

  // Calculate speed-weighted score
  const isCorrect = selectedOptionIndex === question.correctOptionIndex
  let pointsAwarded = 0
  if (isCorrect && room.questionStartedAt) {
    const elapsed = Date.now() - room.questionStartedAt
    const timeLimit = (question.timeLimitSeconds ?? room.timeLimitSeconds) * 1000
    const speedFactor = Math.max(0, 1 - elapsed / timeLimit)
    pointsAwarded = Math.round(500 + 500 * speedFactor)
  }

  const expires = ttlInSeconds(24)

  await Promise.all([
    // Write answer
    db.send(new PutCommand({
      TableName: TABLE,
      Item: {
        pk: pk(code),
        sk: skAnswer(questionIndex, playerId),
        playerId,
        questionIndex,
        selectedOptionIndex,
        isCorrect,
        pointsAwarded,
        answeredAt: Date.now(),
        expiresAt: expires,
      },
    })),
    // Update player score atomically
    db.send(new UpdateCommand({
      TableName: TABLE,
      Key: { pk: pk(code), sk: `PLAYER#${playerId}` },
      UpdateExpression: "ADD score :pts",
      ExpressionAttributeValues: { ":pts": pointsAwarded },
    })),
  ])

  return Response.json({ isCorrect, pointsAwarded })
}
