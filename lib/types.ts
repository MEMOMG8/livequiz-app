export type RoomStatus = "lobby" | "active" | "results" | "finished"

export interface Room {
  code: string
  status: RoomStatus
  currentQuestionIndex: number
  totalQuestions: number
  timeLimitSeconds: number
  questionStartedAt: number | null
}

export interface Player {
  id: string
  displayName: string
  score: number
  isHost: boolean
}

export interface Question {
  index: number
  text: string
  options: string[]
  correctOptionIndex?: number // omitted from player-facing data until reveal
}

export interface Answer {
  playerId: string
  questionIndex: number
  selectedOptionIndex: number
  isCorrect: boolean
  pointsAwarded: number
}

export interface QuestionResults {
  correctOptionIndex: number
  optionCounts: number[]
  topScorers: Array<{ player: Player; pointsAwarded: number }>
}

export interface GameSnapshot {
  room: Room
  players: Player[]
  currentQuestion?: Question
  answeredCount: number
  results?: QuestionResults
}

export interface PlayerSession {
  playerId: string
  displayName: string
  roomCode: string
}
