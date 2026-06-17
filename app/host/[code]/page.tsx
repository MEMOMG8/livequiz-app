"use client"

import { useEffect, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { AnswerCard } from "@/components/answer-card"
import { CountdownBar } from "@/components/countdown-bar"
import { PlayerList } from "@/components/player-list"
import { Podium } from "@/components/podium"
import { useGameSnapshot } from "@/hooks/use-game-snapshot"
import { advanceRoom } from "@/lib/api-client"

export default function HostPage() {
  const { code } = useParams<{ code: string }>()
  const router = useRouter()
  const { snapshot, loading, error } = useGameSnapshot(code)

  const [hostPlayerId, setHostPlayerId] = useState("")
  const advancingRef = useRef(false)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("livequiz_session")
      if (raw) {
        const session = JSON.parse(raw)
        if (session.isHost && session.playerId) setHostPlayerId(session.playerId)
      }
    } catch {}
  }, [])

  async function advance() {
    if (advancingRef.current || !hostPlayerId) return
    advancingRef.current = true
    try {
      await advanceRoom(code, hostPlayerId)
    } finally {
      advancingRef.current = false
    }
  }

  // Loading / error states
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

  const { room, players, currentQuestion, answeredCount, results } = snapshot!
  const isLastQuestion = room.currentQuestionIndex + 1 >= room.totalQuestions
  const endTime = room.questionStartedAt
    ? room.questionStartedAt + room.timeLimitSeconds * 1000
    : Date.now() + room.timeLimitSeconds * 1000

  return (
    <main className="min-h-screen p-6 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <button onClick={() => router.push("/")} className="font-body text-white/40 hover:text-white text-sm transition-colors">
          ← Leave
        </button>
        <div className="font-display text-white/40 text-xl tracking-widest">
          ROOM: <span className="text-accent">{code}</span>
        </div>
        {room.status !== "lobby" && (
          <div className="font-body text-white/60 text-sm">
            Q {room.currentQuestionIndex + 1}/{room.totalQuestions}
          </div>
        )}
      </div>

      {/* ── LOBBY ── */}
      {room.status === "lobby" && (
        <div className="flex-1 flex flex-col items-center justify-center max-w-2xl mx-auto w-full gap-8">
          <div className="text-center">
            <p className="font-body text-white/60 text-lg mb-2">Players join at livequiz.app with code</p>
            <div className="font-display text-9xl text-accent tracking-[0.15em] leading-none select-all">
              {code}
            </div>
          </div>
          <div className="w-full">
            <p className="font-body text-white/50 text-sm uppercase tracking-wide mb-3">
              {players.length} player{players.length !== 1 ? "s" : ""} in lobby
            </p>
            <PlayerList players={players} />
          </div>
          <div className="flex flex-col items-center gap-3">
            <button
              onClick={advance}
              disabled={players.length < 2 || !hostPlayerId}
              className="bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed text-stage font-body font-bold text-xl rounded-2xl px-12 py-5 transition-colors"
            >
              Start game
            </button>
            {players.length < 2 && (
              <p className="font-body text-white/40 text-sm">Waiting for at least 2 players</p>
            )}
          </div>
        </div>
      )}

      {/* ── ACTIVE QUESTION ── */}
      {room.status === "active" && currentQuestion && (
        <div className="flex-1 flex flex-col max-w-4xl mx-auto w-full gap-6">
          <h2 className="font-display text-5xl md:text-6xl text-white text-center leading-tight">
            {currentQuestion.text}
          </h2>

          <CountdownBar
            key={`${room.currentQuestionIndex}-${room.questionStartedAt}`}
            endTime={endTime}
            totalSeconds={room.timeLimitSeconds}
            onExpire={advance}
          />

          <div className="grid grid-cols-2 gap-4">
            {currentQuestion.options.map((opt, i) => (
              <AnswerCard key={i} index={i} text={opt} state="locked" />
            ))}
          </div>

          <div className="flex items-center justify-between bg-surface rounded-2xl px-6 py-4">
            <span className="font-body text-white/70">Players answered</span>
            <span className="font-display text-3xl text-accent">
              {answeredCount} / {players.length}
            </span>
            <button
              onClick={advance}
              className="font-body text-xs text-white/50 hover:text-white border border-white/10 rounded-lg px-3 py-1 transition-colors"
            >
              End question
            </button>
          </div>
        </div>
      )}

      {/* ── RESULTS ── */}
      {room.status === "results" && currentQuestion && results && (
        <div className="flex-1 flex flex-col max-w-3xl mx-auto w-full gap-6">
          <div className="text-center">
            <p className="font-body text-white/60 text-sm uppercase tracking-wide mb-1">Correct answer</p>
            <h2 className="font-display text-5xl text-success">
              {currentQuestion.options[results.correctOptionIndex]}
            </h2>
          </div>

          {/* Option breakdown */}
          <div className="bg-surface rounded-2xl p-6 space-y-3">
            {currentQuestion.options.map((opt, i) => {
              const count = results.optionCounts[i] ?? 0
              const total = results.optionCounts.reduce((a, b) => a + b, 0)
              const pct = total > 0 ? (count / total) * 100 : 0
              const isCorrect = i === results.correctOptionIndex
              return (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between font-body text-sm">
                    <span className={isCorrect ? "text-success font-semibold" : "text-white/60"}>{opt}</span>
                    <span className="text-white/60">{count} player{count !== 1 ? "s" : ""}</span>
                  </div>
                  <div className="h-3 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${isCorrect ? "bg-success" : "bg-white/30"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Top scorers */}
          {results.topScorers.length > 0 && (
            <div className="bg-surface rounded-2xl p-6">
              <p className="font-body text-white/50 text-sm uppercase tracking-wide mb-3">Fastest correct</p>
              <div className="flex gap-6">
                {results.topScorers.map((entry, i) => (
                  <div key={entry.player.id} className="flex items-center gap-2">
                    <span className="text-xl">{["🥇", "🥈", "🥉"][i]}</span>
                    <div>
                      <div className="font-body font-semibold text-white text-sm">{entry.player.displayName}</div>
                      <div className="font-display text-accent text-lg leading-none">+{entry.pointsAwarded}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={advance}
            className="self-center bg-accent hover:bg-accent-hover text-stage font-body font-bold text-lg rounded-2xl px-10 py-4 transition-colors"
          >
            {isLastQuestion ? "See leaderboard" : "Next question"}
          </button>
        </div>
      )}

      {/* ── FINISHED / LEADERBOARD ── */}
      {room.status === "finished" && (
        <div className="flex-1 flex flex-col max-w-2xl mx-auto w-full gap-6">
          <h2 className="font-display text-6xl text-white text-center">FINAL SCORES</h2>
          <Podium players={players} />
          <div className="bg-surface rounded-2xl divide-y divide-white/5">
            {players.slice(3).map((player, i) => (
              <div key={player.id} className="flex items-center gap-4 px-6 py-4">
                <span className="font-display text-3xl text-white/40 w-8">{i + 4}</span>
                <span className="font-body font-semibold text-white flex-1">{player.displayName}</span>
                <span className="font-display text-2xl text-accent">{player.score.toLocaleString()}</span>
              </div>
            ))}
          </div>
          <button
            onClick={() => router.push("/")}
            className="self-center bg-surface hover:bg-surface-2 border border-white/10 text-white font-body font-bold text-lg rounded-2xl px-10 py-4 transition-colors"
          >
            Play again
          </button>
        </div>
      )}
    </main>
  )
}
