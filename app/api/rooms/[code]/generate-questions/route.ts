import { BatchWriteCommand, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb"
import { db, TABLE, pk, skMeta, skQuestion } from "@/lib/dynamo"
import type { NextRequest } from "next/server"

const SYSTEM_PROMPT =
  "You are a trivia question generator. Respond with ONLY valid JSON — no markdown, " +
  "no backticks, no explanations, no extra text. Output must be directly parseable by JSON.parse()."

const USER_TEMPLATE = (topic: string, count: number) =>
  `Generate exactly ${count} multiple-choice trivia questions about: "${topic}"\n\n` +
  `Return this exact JSON structure (nothing else):\n` +
  `{"questions":[{"text":"full question here?","options":["A","B","C","D"],"correctOptionIndex":0,"timeLimitSeconds":20}]}`

function parseAndValidate(raw: string, count: number) {
  let text = raw.trim()
  // Strip markdown fences that Claude sometimes adds despite instructions
  text = text.replace(/^```(?:json)?\s*/m, "").replace(/\s*```$/m, "").trim()

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    // Last resort: extract the first JSON object from the text
    const match = text.match(/\{[\s\S]*\}/)
    if (!match) throw new Error("No JSON found in response")
    parsed = JSON.parse(match[0])
  }

  if (!parsed || typeof parsed !== "object") throw new Error("Not an object")
  const obj = parsed as Record<string, unknown>
  if (!Array.isArray(obj.questions) || obj.questions.length === 0) throw new Error("No questions array")

  return (obj.questions as unknown[]).slice(0, count).map((q, i) => {
    if (!q || typeof q !== "object") throw new Error(`Question ${i} is not an object`)
    const { text: qText, options, correctOptionIndex, timeLimitSeconds } = q as Record<string, unknown>
    if (typeof qText !== "string" || !qText.trim()) throw new Error(`Question ${i} missing text`)
    if (!Array.isArray(options) || options.length < 2) throw new Error(`Question ${i} has bad options`)
    if (typeof correctOptionIndex !== "number") throw new Error(`Question ${i} missing correctOptionIndex`)
    return {
      text: qText.trim(),
      options: options.map(String),
      correctOptionIndex,
      timeLimitSeconds: typeof timeLimitSeconds === "number" ? timeLimitSeconds : 20,
    }
  })
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params
  const body = await request.json()
  const { topic, hostPlayerId, questionCount = 10 } = body as {
    topic: string
    hostPlayerId: string
    questionCount?: number
  }
  const count = Math.min(Math.max(Math.floor(questionCount), 1), 20)

  if (!topic?.trim()) {
    return Response.json({ error: "Topic is required" }, { status: 400 })
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "AI generation is not configured on this server" }, { status: 503 })
  }

  // Verify host, room status, and generation limit
  const roomResult = await db.send(new GetCommand({
    TableName: TABLE,
    Key: { pk: pk(code), sk: skMeta() },
  }))
  const room = roomResult.Item
  if (!room) return Response.json({ error: "Room not found" }, { status: 404 })
  if (room.hostPlayerId !== hostPlayerId) return Response.json({ error: "Not the host" }, { status: 403 })
  if (room.status !== "lobby") return Response.json({ error: "Game already started" }, { status: 409 })

  const generationCount = typeof room.generationCount === "number" ? room.generationCount : 0
  if (generationCount >= 5) {
    return Response.json({ error: "Question generation limit reached (5 per room)" }, { status: 429 })
  }

  // Call Anthropic API
  let anthropicRes: Response
  try {
    anthropicRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 6144,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: USER_TEMPLATE(topic.trim(), count) }],
      }),
    })
  } catch {
    return Response.json({ error: "Could not reach AI service — check your connection" }, { status: 500 })
  }

  if (!anthropicRes.ok) {
    const errBody = await anthropicRes.json().catch(() => ({}))
    const msg = (errBody as Record<string, unknown>)?.error
    return Response.json(
      { error: typeof msg === "string" ? msg : "AI generation failed — try again" },
      { status: 500 }
    )
  }

  const anthropicData = await anthropicRes.json()
  const rawText: string = anthropicData?.content?.[0]?.text ?? ""
  if (!rawText) {
    return Response.json({ error: "AI returned an empty response — try again" }, { status: 500 })
  }

  let questions: Array<{ text: string; options: string[]; correctOptionIndex: number; timeLimitSeconds: number }>
  try {
    questions = parseAndValidate(rawText, count)
  } catch (err) {
    return Response.json(
      { error: `AI returned an unexpected format — try again (${err instanceof Error ? err.message : "parse error"})` },
      { status: 500 }
    )
  }

  // Persist: overwrite QUESTION# items and update totalQuestions + generationCount
  const roomPk = pk(code)
  const expires: number = typeof room.expiresAt === "number" ? room.expiresAt : Math.floor(Date.now() / 1000) + 86400

  const batchResult = await db.send(new BatchWriteCommand({
    RequestItems: {
      [TABLE]: questions.map((q, i) => ({
        PutRequest: {
          Item: {
            pk: roomPk,
            sk: skQuestion(i),
            index: i,
            text: q.text,
            options: q.options,
            correctOptionIndex: q.correctOptionIndex,
            timeLimitSeconds: q.timeLimitSeconds,
            expiresAt: expires,
          },
        },
      })),
    },
  }))

  const unprocessed = batchResult.UnprocessedItems?.[TABLE]
  if (unprocessed && unprocessed.length > 0) {
    await new Promise((r) => setTimeout(r, 200))
    await db.send(new BatchWriteCommand({ RequestItems: { [TABLE]: unprocessed } }))
  }

  await db.send(new UpdateCommand({
    TableName: TABLE,
    Key: { pk: roomPk, sk: skMeta() },
    UpdateExpression: "SET totalQuestions = :n ADD generationCount :one",
    ExpressionAttributeValues: { ":n": questions.length, ":one": 1 },
  }))

  return Response.json({ questions })
}
