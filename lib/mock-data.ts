import type { Room, Player, Question } from "./types"

export const MOCK_ROOM: Room = {
  code: "QUIZ42",
  status: "lobby",
  currentQuestionIndex: 0,
  totalQuestions: 5,
  timeLimitSeconds: 20,
  questionStartedAt: null,
}

export const MOCK_PLAYERS: Player[] = [
  { id: "p1", displayName: "Alex", score: 3200, isHost: true },
  { id: "p2", displayName: "Jordan", score: 2800, isHost: false },
  { id: "p3", displayName: "Sam", score: 2400, isHost: false },
  { id: "p4", displayName: "Riley", score: 1900, isHost: false },
  { id: "p5", displayName: "Casey", score: 1500, isHost: false },
  { id: "p6", displayName: "Morgan", score: 1200, isHost: false },
]

export const MOCK_QUESTIONS: Question[] = [
  {
    index: 0,
    text: "What is the capital city of Australia?",
    options: ["Sydney", "Melbourne", "Canberra", "Brisbane"],
    correctOptionIndex: 2,
  },
  {
    index: 1,
    text: "Which planet is known as the Red Planet?",
    options: ["Venus", "Mars", "Jupiter", "Saturn"],
    correctOptionIndex: 1,
  },
  {
    index: 2,
    text: "Who painted the Mona Lisa?",
    options: ["Michelangelo", "Raphael", "Leonardo da Vinci", "Caravaggio"],
    correctOptionIndex: 2,
  },
  {
    index: 3,
    text: "What is the chemical symbol for gold?",
    options: ["Go", "Gd", "Au", "Ag"],
    correctOptionIndex: 2,
  },
  {
    index: 4,
    text: "In what year did the Berlin Wall fall?",
    options: ["1987", "1989", "1991", "1993"],
    correctOptionIndex: 1,
  },
]

export function generateRoomCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase()
}

export function generatePlayerId(): string {
  return Math.random().toString(36).substring(2, 10)
}
