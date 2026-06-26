import { QueryCommand } from "@aws-sdk/lib-dynamodb"
import { db, TABLE, pk, skQuestion } from "@/lib/dynamo"
import type { NextRequest } from "next/server"
import type { Room, Player, Question, QuestionResults, GameSnapshot } from "@/lib/types"

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params

  // Fetch all items for this room in one Query
  const result = await db.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: "pk = :pk",
    ExpressionAttributeValues: { ":pk": pk(code) },
  }))

  if (!result.Items?.length) {
    return Response.json({ error: "Room not found" }, { status: 404 })
  }

  // Partition items by SK prefix
  let room: Room | null = null
  const players: Player[] = []
  const questions: Question[] = []
  const answersByQuestion: Record<number, { playerId: string; selectedOptionIndex: number }[]> = {}

  for (const item of result.Items) {
    if (item.sk === "METADATA") {
      room = {
        code: item.code,
        status: item.status,
        currentQuestionIndex: item.currentQuestionIndex,
        totalQuestions: item.totalQuestions,
        timeLimitSeconds: item.timeLimitSeconds,
        questionStartedAt: item.questionStartedAt ?? null,
      } as Room & { questionStartedAt: number | null }
    } else if (item.sk.startsWith("PLAYER#")) {
      players.push({
        id: item.playerId,
        displayName: item.displayName,
        score: item.score,
        isHost: item.isHost,
      })
    } else if (item.sk.startsWith("QUESTION#")) {
      questions.push({
        index: item.index,
        text: item.text,
        options: item.options,
        correctOptionIndex: item.correctOptionIndex,
      })
    } else if (item.sk.startsWith("ANSWER#")) {
      const qIndex = item.questionIndex as number
      if (!answersByQuestion[qIndex]) answersByQuestion[qIndex] = []
      answersByQuestion[qIndex].push({
        playerId: item.playerId,
        selectedOptionIndex: item.selectedOptionIndex,
      })
    }
  }

  if (!room) {
    return Response.json({ error: "Room not found" }, { status: 404 })
  }

  const qi = room.currentQuestionIndex
  const currentQuestionFull = questions.find((q) => q.index === qi)
  const answersForCurrent = answersByQuestion[qi] ?? []

  // Player-facing question never exposes correctOptionIndex (except in results phase)
  const currentQuestion: Question | undefined = currentQuestionFull
    ? {
        index: currentQuestionFull.index,
        text: currentQuestionFull.text,
        options: currentQuestionFull.options,
        correctOptionIndex:
          room.status === "results" ? currentQuestionFull.correctOptionIndex : undefined,
      }
    : undefined

  // Build results when in results phase
  let results: QuestionResults | undefined
  if (room.status === "results" && currentQuestionFull?.correctOptionIndex !== undefined) {
    const optionCounts = currentQuestionFull.options.map(
      (_, i) => answersForCurrent.filter((a) => a.selectedOptionIndex === i).length
    )

    // Grab top scorers by looking at Answer items for this question
    const answerItems = (result.Items ?? [])
      .filter((item) => item.sk.startsWith(`ANSWER#${String(qi).padStart(4, "0")}#`))
      .filter((item) => item.isCorrect)
      .sort((a, b) => b.pointsAwarded - a.pointsAwarded)
      .slice(0, 3)

    const topScorers = answerItems.map((a) => ({
      player: players.find((p) => p.id === a.playerId) ?? {
        id: a.playerId,
        displayName: "?",
        score: 0,
        isHost: false,
      },
      pointsAwarded: a.pointsAwarded,
    }))

    results = {
      correctOptionIndex: currentQuestionFull.correctOptionIndex,
      optionCounts,
      topScorers,
    }
  }

  const snapshot: GameSnapshot = {
    room,
    players: players.filter((p) => !p.isHost).sort((a, b) => b.score - a.score),
    currentQuestion,
    answeredCount: answersForCurrent.length,
    results,
  }

  return Response.json(snapshot)
}
