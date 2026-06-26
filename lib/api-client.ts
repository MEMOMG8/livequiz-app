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
  topic: string = "General Knowledge"
): Promise<{ code: string; aiGenerated: boolean; questions: GeneratedQuestion[] }> {
  // Step 1: create room — retry once on the rare code collision (1-in-2B chance)
  let result = await createRoomOnce(hostPlayerId, hostDisplayName)
  if ("collision" in result) {
    result = await createRoomOnce(hostPlayerId, hostDisplayName)
    if ("collision" in result) throw new Error("Room code collision — please try again")
  }
  const { code } = result

  // Step 2: generate AI questions immediately and replace the fallback ones
  try {
    const result = await generateQuestions(code, topic, hostPlayerId)
    return { code, aiGenerated: true, questions: result.questions }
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
  await fetch(`/api/rooms/${code}/advance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hostPlayerId }),
  })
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
  hostPlayerId: string
): Promise<{ questions: GeneratedQuestion[] }> {
  const res = await fetch(`/api/rooms/${code}/generate-questions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, hostPlayerId }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error((data as Record<string, unknown>).error as string ?? "Failed to generate questions")
  }
  return res.json()
}
