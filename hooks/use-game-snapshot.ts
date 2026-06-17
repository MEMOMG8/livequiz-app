"use client"

import { useState, useEffect, useCallback } from "react"
import type { GameSnapshot } from "@/lib/types"

export function useGameSnapshot(code: string, intervalMs = 1500) {
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const poll = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${code}/snapshot`, { cache: "no-store" })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? "Room not found")
        setLoading(false)
        return
      }
      const data: GameSnapshot = await res.json()
      setSnapshot(data)
      setLoading(false)
      setError(null)
    } catch {
      setError("Connection error — retrying…")
    }
  }, [code])

  useEffect(() => {
    poll()
    const id = setInterval(poll, intervalMs)
    return () => clearInterval(id)
  }, [poll, intervalMs])

  return { snapshot, loading, error, refetch: poll }
}
