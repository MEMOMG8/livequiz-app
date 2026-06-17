"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { createRoom, joinRoom } from "@/lib/api-client"
import { generatePlayerId } from "@/lib/mock-data"

export default function LandingPage() {
  const router = useRouter()

  const [hostName, setHostName] = useState("")
  const [hostLoading, setHostLoading] = useState(false)
  const [hostError, setHostError] = useState("")

  const [joinCode, setJoinCode] = useState("")
  const [joinName, setJoinName] = useState("")
  const [joinLoading, setJoinLoading] = useState(false)
  const [joinError, setJoinError] = useState("")

  async function handleHost(e: React.FormEvent) {
    e.preventDefault()
    const displayName = hostName.trim() || "Host"
    setHostLoading(true)
    setHostError("")
    try {
      const hostPlayerId = generatePlayerId()
      const { code } = await createRoom(hostPlayerId, displayName)
      sessionStorage.setItem(
        "livequiz_session",
        JSON.stringify({ playerId: hostPlayerId, displayName, roomCode: code, isHost: true })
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
    <main className="flex-1 flex flex-col items-center justify-center px-4 py-16 min-h-screen">
      <div className="mb-12 text-center">
        <h1 className="font-display text-8xl text-accent tracking-wider leading-none">
          LIVE<span className="text-white">QUIZ</span>
        </h1>
        <p className="font-body text-white/60 mt-2 text-lg">Live multiplayer trivia</p>
      </div>

      <div className="w-full max-w-3xl grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Host card */}
        <form onSubmit={handleHost} className="bg-surface rounded-3xl p-8 flex flex-col items-center text-center gap-5 border border-white/5">
          <div className="text-5xl">🎮</div>
          <div>
            <h2 className="font-display text-4xl text-white">HOST A GAME</h2>
            <p className="font-body text-white/60 mt-2 text-sm">
              Generate a room code and share it with players.
            </p>
          </div>
          <input
            type="text"
            value={hostName}
            onChange={(e) => setHostName(e.target.value.slice(0, 20))}
            placeholder="Your name (optional)"
            className="w-full bg-stage border border-white/20 rounded-xl px-4 py-3 font-body text-white placeholder:text-white/20 focus:outline-none focus:border-accent text-sm"
          />
          {hostError && <p className="font-body text-danger text-sm">{hostError}</p>}
          <button
            type="submit"
            disabled={hostLoading}
            className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-stage font-body font-bold text-lg rounded-xl py-4 transition-colors"
          >
            {hostLoading ? "Creating room…" : "Start hosting"}
          </button>
        </form>

        {/* Join card */}
        <form onSubmit={handleJoin} className="bg-surface rounded-3xl p-8 flex flex-col gap-5 border border-white/5">
          <div className="text-center">
            <div className="text-5xl mb-3">📱</div>
            <h2 className="font-display text-4xl text-white">JOIN A GAME</h2>
            <p className="font-body text-white/60 mt-2 text-sm">
              Enter the room code shown on the host screen.
            </p>
          </div>
          <div>
            <label className="font-body text-white/70 text-xs font-semibold uppercase tracking-wide block mb-2">
              Room code
            </label>
            <input
              type="text"
              value={joinCode}
              onChange={(e) => { setJoinCode(e.target.value.toUpperCase().slice(0, 6)); setJoinError("") }}
              placeholder="QUIZ42"
              maxLength={6}
              className="w-full bg-stage border border-white/20 rounded-xl px-4 py-3 font-display text-3xl text-white text-center tracking-widest placeholder:text-white/20 focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="font-body text-white/70 text-xs font-semibold uppercase tracking-wide block mb-2">
              Your name
            </label>
            <input
              type="text"
              value={joinName}
              onChange={(e) => { setJoinName(e.target.value.slice(0, 20)); setJoinError("") }}
              placeholder="Enter your name"
              className="w-full bg-stage border border-white/20 rounded-xl px-4 py-3 font-body text-white placeholder:text-white/20 focus:outline-none focus:border-accent"
            />
          </div>
          {joinError && <p className="font-body text-danger text-sm">{joinError}</p>}
          <button
            type="submit"
            disabled={joinLoading}
            className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-stage font-body font-bold text-lg rounded-xl py-4 transition-colors"
          >
            {joinLoading ? "Joining…" : "Join game"}
          </button>
        </form>
      </div>
    </main>
  )
}
