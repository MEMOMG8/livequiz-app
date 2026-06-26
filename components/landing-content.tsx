"use client"

import { useState, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { createRoom, joinRoom } from "@/lib/api-client"
import { generatePlayerId } from "@/lib/mock-data"

export default function LandingContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [hostName, setHostName] = useState("")
  const [hostTopic, setHostTopic] = useState("")
  const [hostQuestionCount, setHostQuestionCount] = useState(10)
  const [hostLoading, setHostLoading] = useState(false)
  const [hostError, setHostError] = useState("")

  const [joinCode, setJoinCode] = useState("")
  const [joinName, setJoinName] = useState("")
  const [joinLoading, setJoinLoading] = useState(false)
  const [joinError, setJoinError] = useState("")
  const [showJoin, setShowJoin] = useState(false)

  // Auto-expand join form and pre-fill code when ?code=XXXX is in the URL
  useEffect(() => {
    const code = searchParams.get("code")
    if (code) {
      setJoinCode(code.toUpperCase().slice(0, 6))
      setShowJoin(true)
    }
  }, [searchParams])

  async function handleHost(e: React.FormEvent) {
    e.preventDefault()
    const displayName = hostName.trim() || "Host"
    const topic = hostTopic.trim() || "General Knowledge"
    setHostLoading(true)
    setHostError("")
    try {
      const hostPlayerId = generatePlayerId()
      const { code, aiGenerated, questions } = await createRoom(hostPlayerId, displayName, topic, hostQuestionCount)
      sessionStorage.setItem(
        "livequiz_session",
        JSON.stringify({
          playerId: hostPlayerId,
          displayName,
          roomCode: code,
          isHost: true,
          topic,
          aiGenerated,
          generatedQuestions: questions,
        })
      )
      router.push(`/host/${code}`)
    } catch (err) {
      setHostError(err instanceof Error ? err.message : "Failed to create room")
      setHostLoading(false)
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault()
    const code = joinCode.trim().toUpperCase()
    const name = joinName.trim()
    if (code.length !== 6) { setJoinError("Room code must be 6 characters."); return }
    if (name.length < 2) { setJoinError("Enter a name with at least 2 characters."); return }
    setJoinLoading(true)
    setJoinError("")
    try {
      const playerId = generatePlayerId()
      await joinRoom(code, playerId, name)
      sessionStorage.setItem(
        "livequiz_session",
        JSON.stringify({ playerId, displayName: name, roomCode: code, isHost: false })
      )
      router.push(`/play/${code}`)
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "Failed to join")
      setJoinLoading(false)
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      {/* Logotype */}
      <div className="mb-8 text-center">
        <h1 className="font-display text-[clamp(4rem,12vw,7rem)] text-accent tracking-wider leading-none">
          LIVE<span className="text-white">QUIZ</span>
        </h1>
        <p className="font-body text-white/60 mt-3 text-base max-w-sm mx-auto leading-relaxed">
          Type a topic → AI generates your questions instantly →
          play live with anyone. No sign-up required.
        </p>
      </div>

      {/* Host form — primary CTA */}
      <form
        onSubmit={handleHost}
        className="w-full max-w-md bg-surface rounded-3xl p-8 flex flex-col gap-4 border border-white/5 mb-6"
      >
        <h2 className="font-display text-3xl text-white text-center">CREATE A GAME</h2>

        <div>
          <label className="font-body text-white/50 text-xs uppercase tracking-wide block mb-1.5">
            Topic <span className="text-white/30">(optional — defaults to General Knowledge)</span>
          </label>
          <input
            type="text"
            value={hostTopic}
            onChange={(e) => setHostTopic(e.target.value.slice(0, 80))}
            placeholder="e.g. World History, JavaScript, Marvel…"
            disabled={hostLoading}
            className="w-full bg-stage border border-white/20 rounded-xl px-4 py-3 font-body text-white placeholder:text-white/20 focus:outline-none focus:border-accent disabled:opacity-50 text-sm"
          />
        </div>

        <div>
          <label className="font-body text-white/50 text-xs uppercase tracking-wide block mb-1.5">
            Number of questions
          </label>
          <select
            value={hostQuestionCount}
            onChange={(e) => setHostQuestionCount(Number(e.target.value))}
            disabled={hostLoading}
            className="w-full bg-stage border border-white/20 rounded-xl px-4 py-3 font-body text-white focus:outline-none focus:border-accent disabled:opacity-50 text-sm"
          >
            <option value={5}>5 questions</option>
            <option value={10}>10 questions (recommended)</option>
            <option value={15}>15 questions</option>
            <option value={20}>20 questions</option>
          </select>
        </div>

        <input
          type="text"
          value={hostName}
          onChange={(e) => setHostName(e.target.value.slice(0, 20))}
          placeholder="Your name (optional)"
          disabled={hostLoading}
          className="w-full bg-stage border border-white/20 rounded-xl px-4 py-3 font-body text-white placeholder:text-white/20 focus:outline-none focus:border-accent disabled:opacity-50 text-sm"
        />

        {hostError && <p className="font-body text-danger text-sm">{hostError}</p>}

        <button
          type="submit"
          disabled={hostLoading}
          className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-stage font-body font-bold text-xl rounded-xl py-4 transition-colors flex items-center justify-center gap-2"
        >
          {hostLoading ? (
            <>
              <div className="w-4 h-4 border-2 border-stage/30 border-t-stage rounded-full animate-spin" />
              Generating questions…
            </>
          ) : "Create game →"}
        </button>
      </form>

      {/* Feature chips */}
      <div className="flex flex-wrap justify-center gap-2 mb-6">
        {[
          { icon: "⚡", text: "AI questions in seconds" },
          { icon: "🌍", text: "Play with anyone globally" },
          { icon: "📊", text: "Live leaderboard" },
        ].map(({ icon, text }) => (
          <span
            key={text}
            className="flex items-center gap-1.5 bg-surface border border-white/10 rounded-full px-4 py-1.5 font-body text-white/60 text-sm"
          >
            {icon} {text}
          </span>
        ))}
      </div>

      {/* Join toggle — secondary action */}
      <button
        onClick={() => setShowJoin((v) => !v)}
        className="font-body text-white/40 hover:text-white/80 text-sm transition-colors"
      >
        Have a room code? Join a game ↓
      </button>

      {showJoin && (
        <form
          onSubmit={handleJoin}
          className="mt-4 w-full max-w-md bg-surface rounded-3xl p-7 flex flex-col gap-4 border border-white/5"
        >
          <h3 className="font-display text-2xl text-white text-center">JOIN A GAME</h3>
          <input
            type="text"
            value={joinCode}
            onChange={(e) => { setJoinCode(e.target.value.toUpperCase().slice(0, 6)); setJoinError("") }}
            placeholder="ROOM CODE"
            maxLength={6}
            className="w-full bg-stage border border-white/20 rounded-xl px-4 py-3 font-display text-3xl text-white text-center tracking-widest placeholder:text-white/20 focus:outline-none focus:border-accent"
          />
          <input
            type="text"
            value={joinName}
            onChange={(e) => { setJoinName(e.target.value.slice(0, 20)); setJoinError("") }}
            placeholder="Your name"
            className="w-full bg-stage border border-white/20 rounded-xl px-4 py-3 font-body text-white placeholder:text-white/20 focus:outline-none focus:border-accent text-sm"
          />
          {joinError && <p className="font-body text-danger text-sm">{joinError}</p>}
          <button
            type="submit"
            disabled={joinLoading}
            className="w-full bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white font-body font-bold text-lg rounded-xl py-3 transition-colors"
          >
            {joinLoading ? "Joining…" : "Join game"}
          </button>
        </form>
      )}
    </main>
  )
}
