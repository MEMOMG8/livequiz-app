import { MOCK_QUESTIONS } from "./mock-data"

export interface GeneratedQuestion {
  text: string
  options: string[]
  correctOptionIndex: number
  timeLimitSeconds: number
}

async function createRoomOnce(
  hostPlayerId: string,
  hostDisplayName: string,
  questionCount: number,
): Promise<{ code: string } | { collision: true }> {
  const res = await fetch("/api/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      questions: MOCK_QUESTIONS.map((q) => ({
        text: q.text,
        options: q.options,
        correctOptionIndex: q.correctOptionIndex!,
        timeLimitSeconds: 20,
      })),
      hostPlayerId,
      hostDisplayName,
      questionCount,
    }),
  })
  if (res.status === 409) return { collision: true }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error ?? "Failed to create room")
  }
  return res.json()
}

export async function createRoom(
  hostPlayerId: string,
  hostDisplayName: string,
  topic: string = "General Knowledge",
  questionCount: number = 10,
): Promise<{ code: string; aiGenerated: boolean; questions: GeneratedQuestion[] }> {
  // Step 1: create room — retry once on the rare code collision (1-in-2B chance)
  let result = await createRoomOnce(hostPlayerId, hostDisplayName, questionCount)
  if ("collision" in result) {
    result = await createRoomOnce(hostPlayerId, hostDisplayName, questionCount)
    if ("collision" in result) throw new Error("Room code collision — please try again")
  }
  const { code } = result

  // Step 2: generate AI questions immediately and replace the fallback ones
  try {
    const aiResult = await generateQuestions(code, topic, hostPlayerId, questionCount)
    return { code, aiGenerated: true, questions: aiResult.questions }
  } catch (err) {
    console.warn("[LiveQuiz] AI generation failed, keeping fallback questions:", err)
    return {
      code,
      aiGenerated: false,
      questions: MOCK_QUESTIONS.map((q) => ({
        text: q.text,
        options: q.options,
        correctOptionIndex: q.correctOptionIndex!,
        timeLimitSeconds: 20,
      })),
    }
  }
}

export async function joinRoom(
  code: string,
  playerId: string,
  displayName: string
): Promise<void> {
  const res = await fetch(`/api/rooms/${code}/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerId, displayName }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error ?? "Failed to join room")
  }
}

export async function advanceRoom(code: string, hostPlayerId: string): Promise<void> {
  const res = await fetch(`/api/rooms/${code}/advance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hostPlayerId }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error((data as Record<string, unknown>).error as string ?? `Advance failed: ${res.status}`)
  }
}

export async function submitAnswer(
  code: string,
  playerId: string,
  questionIndex: number,
  selectedOptionIndex: number
): Promise<{ isCorrect: boolean; pointsAwarded: number }> {
  const res = await fetch(`/api/rooms/${code}/answer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerId, questionIndex, selectedOptionIndex }),
  })
  if (!res.ok) throw new Error("Failed to submit answer")
  return res.json()
}

export async function generateQuestions(
  code: string,
  topic: string,
  hostPlayerId: string,
  questionCount: number = 10,
): Promise<{ questions: GeneratedQuestion[] }> {
  const res = await fetch(`/api/rooms/${code}/generate-questions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, hostPlayerId, questionCount }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error((data as Record<string, unknown>).error as string ?? "Failed to generate questions")
  }
  return res.json()
}
