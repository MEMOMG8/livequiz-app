"use client"

import { useEffect, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { AnswerCard } from "@/components/answer-card"
import { CountdownBar } from "@/components/countdown-bar"
import { PlayerList } from "@/components/player-list"
import { Podium } from "@/components/podium"
import { useGameSnapshot } from "@/hooks/use-game-snapshot"
import { advanceRoom, generateQuestions, type GeneratedQuestion } from "@/lib/api-client"
import { QRCodeSVG } from "qrcode.react"

export default function HostPage() {
  const { code } = useParams<{ code: string }>()
  const router = useRouter()
  const { snapshot, loading, error } = useGameSnapshot(code)

  const [hostPlayerId, setHostPlayerId] = useState("")
  const [topic, setTopic] = useState("")
  const [aiGenerated, setAiGenerated] = useState(false)
  const advancingRef = useRef(false)

  const [topicInput, setTopicInput] = useState("")
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState("")
  const [aiQuestions, setAiQuestions] = useState<GeneratedQuestion[] | null>(null)
  const [copied, setCopied] = useState(false)
  const [advanceError, setAdvanceError] = useState("")

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("livequiz_session")
      if (raw) {
        const session = JSON.parse(raw)
        if (session.isHost && session.playerId) setHostPlayerId(session.playerId)
        if (session.topic) {
          setTopic(session.topic)
          setTopicInput(session.topic)
        }
        if (session.aiGenerated !== undefined) setAiGenerated(session.aiGenerated)
        if (Array.isArray(session.generatedQuestions)) setAiQuestions(session.generatedQuestions)
      }
    } catch {}
  }, [])

  async function advance() {
    if (advancingRef.current || !hostPlayerId) return
    advancingRef.current = true
    setAdvanceError("")
    try {
      await advanceRoom(code, hostPlayerId)
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to advance — try again"
      setAdvanceError(msg)
      setTimeout(() => setAdvanceError(""), 3000)
    } finally {
      advancingRef.current = false
    }
  }

  async function handleGenerate() {
    const t = topicInput.trim()
    if (!t || aiLoading || !hostPlayerId) return
    setAiLoading(true)
    setAiError("")
    try {
      const result = await generateQuestions(code, t, hostPlayerId)
      setAiQuestions(result.questions)
      setTopic(t)
      setAiGenerated(true)
      try {
        const raw = sessionStorage.getItem("livequiz_session")
        if (raw) {
          const session = JSON.parse(raw)
          sessionStorage.setItem(
            "livequiz_session",
            JSON.stringify({ ...session, topic: t, aiGenerated: true, generatedQuestions: result.questions })
          )
        }
      } catch {}
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Generation failed — try again")
    } finally {
      setAiLoading(false)
    }
  }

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

  const shareUrl = typeof window !== "undefined"
    ? `${window.location.origin}/?code=${code}`
    : `https://livequiz-app-psi.vercel.app/?code=${code}`

  function copyLink() {
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  const hasQuestions = aiQuestions !== null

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
        <div className="flex-1 flex flex-col items-center justify-center max-w-2xl mx-auto w-full gap-6">
          {/* Room code + QR */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
            {/* Room code */}
            <div className="text-center">
              <div className="inline-block bg-surface rounded-3xl px-10 py-6 border border-accent/25 shadow-[0_0_80px_rgba(255,182,39,0.1)]">
                <div className="font-display text-9xl text-accent tracking-[0.2em] leading-none select-all [text-shadow:0_0_60px_rgba(255,182,39,0.55),0_0_120px_rgba(255,182,39,0.25)]">
                  {code}
                </div>
              </div>
              {/* Share link with copy button */}
              <div className="mt-3 flex items-center justify-center gap-2">
                <span className="font-body text-white/40 text-xs truncate max-w-[200px]">
                  {shareUrl}
                </span>
                <button
                  onClick={copyLink}
                  className="shrink-0 flex items-center gap-1.5 bg-surface hover:bg-white/10 border border-white/10 text-white/70 hover:text-white font-body text-xs rounded-lg px-3 py-1.5 transition-colors"
                >
                  {copied ? "✓ Copied!" : "Copy link"}
                </button>
              </div>
            </div>

            {/* QR code */}
            <div className="flex flex-col items-center gap-2">
              <div className="p-3 bg-surface rounded-2xl border border-accent/20">
                <QRCodeSVG
                  value={shareUrl}
                  size={160}
                  bgColor="#0E2A39"
                  fgColor="#FFB627"
                  level="M"
                />
              </div>
              <p className="font-body text-white/40 text-xs">Scan to join</p>
            </div>
          </div>

          {/* Topic badge + questions status */}
          {topic && (
            <div className="flex items-center gap-3">
              <span className="bg-surface border border-white/10 rounded-full px-4 py-1.5 font-body text-white/70 text-sm">
                Topic: <span className="text-accent font-semibold">{topic}</span>
              </span>
              {aiGenerated ? (
                <span className="font-body text-success text-sm font-semibold">✓ AI questions ready</span>
              ) : (
                <span className="font-body text-white/40 text-sm">Using fallback questions</span>
              )}
            </div>
          )}

          {/* Players */}
          <div className="w-full">
            <p className="font-body text-white/50 text-sm uppercase tracking-wide mb-3">
              {players.length} player{players.length !== 1 ? "s" : ""} in lobby
            </p>
            <PlayerList players={players} />
          </div>

          {/* AI Question Generation / Regeneration */}
          <div className="w-full bg-surface rounded-2xl p-5 space-y-4 border border-white/5">
            <div className="flex items-center gap-2">
              <span className="text-xl">✨</span>
              <h3 className="font-display text-2xl text-white">
                {hasQuestions ? "CHANGE TOPIC" : "GENERATE WITH AI"}
              </h3>
            </div>
            <div className="flex gap-3">
              <input
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value.slice(0, 80))}
                onKeyDown={(e) => e.key === "Enter" && handleGenerate()}
                placeholder={hasQuestions ? "Try a different topic…" : "e.g. history of Mexico, Marvel, JavaScript…"}
                disabled={aiLoading}
                className="flex-1 bg-stage border border-white/20 rounded-xl px-4 py-3 font-body text-white placeholder:text-white/20 focus:outline-none focus:border-accent disabled:opacity-50 text-sm"
              />
              <button
                onClick={handleGenerate}
                disabled={!topicInput.trim() || aiLoading || !hostPlayerId}
                className="shrink-0 bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed text-stage font-body font-bold rounded-xl px-5 py-3 transition-colors flex items-center gap-2"
              >
                {aiLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-stage/30 border-t-stage rounded-full animate-spin" />
                    <span>Generating…</span>
                  </>
                ) : hasQuestions ? "Regenerate" : "Generate"}
              </button>
            </div>
            {aiError && <p className="font-body text-danger text-sm">{aiError}</p>}
            {aiQuestions && (
              <div className="space-y-2 pt-1">
                <p className="font-body text-success text-sm font-semibold">✓ {aiQuestions.length} questions ready</p>
                <ol className="space-y-1">
                  {aiQuestions.map((q, i) => (
                    <li key={i} className="font-body text-white/60 text-sm leading-snug">
                      {i + 1}. {q.text}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {/* Start button */}
          <div className="flex flex-col items-center gap-3">
            <button
              onClick={advance}
              disabled={!hostPlayerId}
              className="bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed text-stage font-body font-bold text-xl rounded-2xl px-12 py-5 transition-colors"
            >
              Start game
            </button>
            <p className="font-body text-white/40 text-sm">
              {!hostPlayerId
                ? "Setting up your room…"
                : players.length === 0
                  ? "Share the code or scan the QR to invite players"
                  : `${players.length} player${players.length !== 1 ? "s" : ""} ready to play`}
            </p>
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
      {advanceError && (
        <div className="fixed top-4 right-4 bg-danger/10 border border-danger/30 text-danger font-body text-sm rounded-xl px-4 py-3 z-50">
          {advanceError}
        </div>
      )}
    </main>
  )
}
