import { MOCK_QUESTIONS } from "./mock-data"

export async function createRoom(
  hostPlayerId: string,
  hostDisplayName: string
): Promise<{ code: string }> {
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
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error ?? "Failed to create room")
  }
  return res.json()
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
