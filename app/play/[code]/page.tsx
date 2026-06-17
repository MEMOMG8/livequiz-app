"use client"

import { useEffect, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { AnswerCard } from "@/components/answer-card"
import { CountdownBar } from "@/components/countdown-bar"
import { Podium } from "@/components/podium"
import { useGameSnapshot } from "@/hooks/use-game-snapshot"
import { submitAnswer } from "@/lib/api-client"

interface MyResult {
  isCorrect: boolean
  pointsAwarded: number
}

export default function PlayerPage() {
  const { code } = useParams<{ code: string }>()
  const router = useRouter()
  const { snapshot, loading, error } = useGameSnapshot(code)

  const [playerId, setPlayerId] = useState("")
  const [displayName, setDisplayName] = useState("You")

  // Per-question local state — cleared when question index changes
  const [selectedOption, setSelectedOption] = useState<number | null>(null)
  const [myResult, setMyResult] = useState<MyResult | null>(null)
  const submittingRef = useRef(false)
  const lastQuestionRef = useRef<number>(-1)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("livequiz_session")
      if (raw) {
        const session = JSON.parse(raw)
        if (session.playerId) setPlayerId(session.playerId)
        if (session.displayName) setDisplayName(session.displayName)
      }
    } catch {}
  }, [])

  // Reset per-question state when a new question starts
  useEffect(() => {
    if (!snapshot) return
    const qi = snapshot.room.currentQuestionIndex
    if (qi !== lastQuestionRef.current && snapshot.room.status === "active") {
      lastQuestionRef.current = qi
      setSelectedOption(null)
      setMyResult(null)
      submittingRef.current = false
    }
  }, [snapshot?.room.currentQuestionIndex, snapshot?.room.status])

  async function handleSelectOption(i: number) {
    if (selectedOption !== null || submittingRef.current || !playerId || !snapshot) return
    if (snapshot.room.status !== "active") return
    setSelectedOption(i)
    submittingRef.current = true
    try {
      const result = await submitAnswer(code, playerId, snapshot.room.currentQuestionIndex, i)
      setMyResult(result)
    } catch {
      // answer stored locally even if request fails; server handles idempotency
    } finally {
      submittingRef.current = false
    }
  }

  function getCardState(i: number, correctOptionIndex?: number) {
    if (snapshot?.room.status === "results") {
      if (i === correctOptionIndex) return "correct" as const
      if (i === selectedOption) return "wrong" as const
      return "locked" as const
    }
    if (selectedOption === i) return "selected" as const
    if (selectedOption !== null) return "locked" as const
    return "idle" as const
  }

  // ── Loading / error ──
  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <p className="font-display text-3xl text-white/40 animate-pulse">CONNECTING…</p>
      </main>
    )
  }

  if (error) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="font-display text-3xl text-danger">ROOM NOT FOUND</p>
        <p className="font-body text-white/50 text-sm">{error}</p>
        <button onClick={() => router.push("/")} className="font-body text-accent underline text-sm">
          Back to home
        </button>
      </main>
    )
  }

  const { room, players, currentQuestion, results } = snapshot!
  const myPlayer = players.find((p) => p.id === playerId)
  const myScore = myPlayer?.score ?? 0
  const myRank = players.findIndex((p) => p.id === playerId) + 1

  const endTime = room.questionStartedAt
    ? room.questionStartedAt + room.timeLimitSeconds * 1000
    : Date.now() + room.timeLimitSeconds * 1000

  return (
    <main className="min-h-screen flex flex-col p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => router.push("/")} className="font-body text-white/40 hover:text-white text-sm">
          ← Leave
        </button>
        <div className="font-body text-white/50 text-sm">{code}</div>
        {room.status !== "lobby" && (
          <div className="font-display text-accent text-2xl leading-none">
            {myScore.toLocaleString()} pts
          </div>
        )}
      </div>

      {/* ── LOBBY ── */}
      {room.status === "lobby" && (
        <div className="flex-1 flex flex-col items-center justify-center gap-8 text-center">
          <div className="bg-surface rounded-3xl px-10 py-8">
            <div className="font-display text-6xl text-accent">{displayName.toUpperCase()}</div>
            <p className="font-body text-white/50 mt-2">You&apos;re in the game</p>
          </div>
          <div className="font-body text-white/60">
            {players.length} player{players.length !== 1 ? "s" : ""} in the lobby
          </div>
          <div className="bg-surface rounded-2xl px-6 py-4 max-w-xs">
            <p className="font-body text-white/70 text-sm">
              Waiting for the host to start the game…
            </p>
          </div>
        </div>
      )}

      {/* ── ACTIVE QUESTION ── */}
      {room.status === "active" && currentQuestion && (
        <div className="flex-1 flex flex-col gap-4">
          <div className="bg-surface rounded-xl px-4 py-3 text-center">
            <p className="font-body text-white/50 text-xs uppercase tracking-wide">
              Question {room.currentQuestionIndex + 1} of {room.totalQuestions}
            </p>
            <p className="font-body text-white/90 text-sm mt-1 font-medium">
              {currentQuestion.text}
            </p>
          </div>

          <CountdownBar
            key={`${room.currentQuestionIndex}-${room.questionStartedAt}`}
            endTime={endTime}
            totalSeconds={room.timeLimitSeconds}
          />

          <div className="flex-1 grid grid-cols-2 gap-3">
            {currentQuestion.options.map((opt, i) => (
              <AnswerCard
                key={i}
                index={i}
                text={opt}
                state={getCardState(i)}
                onClick={() => handleSelectOption(i)}
              />
            ))}
          </div>

          {selectedOption !== null && (
            <div className="text-center font-body text-white/60 text-sm py-2">
              Answer locked in — waiting for results…
            </div>
          )}
        </div>
      )}

      {/* ── RESULTS ── */}
      {room.status === "results" && (
        <div className="flex-1 flex flex-col items-center justify-center gap-6 text-center">
          {myResult?.isCorrect ? (
            <div>
              <div className="text-6xl mb-2">✅</div>
              <h2 className="font-display text-5xl text-success">CORRECT!</h2>
            </div>
          ) : !myResult && selectedOption === null ? (
            <div>
              <div className="text-6xl mb-2">⏱️</div>
              <h2 className="font-display text-5xl text-white/60">TIME&apos;S UP</h2>
            </div>
          ) : (
            <div>
              <div className="text-6xl mb-2">❌</div>
              <h2 className="font-display text-5xl text-danger">WRONG</h2>
            </div>
          )}

          <div className="bg-surface rounded-2xl px-10 py-6">
            <div className="font-display text-6xl text-accent">
              +{myResult?.pointsAwarded ?? 0}
            </div>
            <p className="font-body text-white/50 text-sm mt-1">points earned</p>
          </div>

          {/* Show the answer cards with reveal */}
          {currentQuestion && results && (
            <div className="w-full grid grid-cols-2 gap-3 max-w-sm">
              {currentQuestion.options.map((opt, i) => (
                <AnswerCard
                  key={i}
                  index={i}
                  text={opt}
                  state={getCardState(i, results.correctOptionIndex)}
                />
              ))}
            </div>
          )}

          <div className="font-body text-white/60">
            Total: <span className="font-display text-2xl text-white">{myScore.toLocaleString()} pts</span>
          </div>

          <p className="font-body text-white/40 text-sm">Waiting for host to continue…</p>
        </div>
      )}

      {/* ── FINISHED / LEADERBOARD ── */}
      {room.status === "finished" && (
        <div className="flex-1 flex flex-col gap-5">
          <h2 className="font-display text-5xl text-white text-center">FINAL SCORES</h2>

          <div className="bg-surface rounded-2xl px-6 py-4 text-center">
            <p className="font-body text-white/50 text-sm">Your rank</p>
            <div className="font-display text-6xl text-accent">#{myRank || "?"}</div>
            <div className="font-display text-3xl text-white">{myScore.toLocaleString()} pts</div>
          </div>

          <Podium players={players} />

          <div className="bg-surface rounded-2xl divide-y divide-white/5">
            {players.slice(3).map((player, i) => (
              <div
                key={player.id}
                className={`flex items-center gap-4 px-5 py-3 ${player.id === playerId ? "bg-accent/10" : ""}`}
              >
                <span className="font-display text-2xl text-white/40 w-6">{i + 4}</span>
                <span className={`font-body font-semibold flex-1 text-sm ${player.id === playerId ? "text-accent" : "text-white"}`}>
                  {player.displayName}{player.id === playerId ? " (you)" : ""}
                </span>
                <span className="font-display text-xl text-accent">{player.score.toLocaleString()}</span>
              </div>
            ))}
          </div>

          <button
            onClick={() => router.push("/")}
            className="self-center font-body text-white/50 hover:text-white text-sm border border-white/10 rounded-xl px-6 py-3 transition-colors"
          >
            Leave game
          </button>
        </div>
      )}
    </main>
  )
}
