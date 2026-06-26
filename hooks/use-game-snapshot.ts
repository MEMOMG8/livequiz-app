"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import type { GameSnapshot } from "@/lib/types"

// Injected at build time by Next.js — undefined when not configured (falls back to polling)
const WS_URL = process.env.NEXT_PUBLIC_WS_URL

export function useGameSnapshot(code: string, intervalMs = 1500) {
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchSnapshot = useCallback(async () => {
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
    fetchSnapshot()

    const wsUrl = WS_URL // local copy so TypeScript can narrow the type
    console.log("[LiveQuiz] Transport:", wsUrl ? `WebSocket (${wsUrl})` : "polling (NEXT_PUBLIC_WS_URL not set)")
    if (!wsUrl) {
      // WebSocket not configured — pure polling fallback
      const id = setInterval(fetchSnapshot, intervalMs)
      return () => clearInterval(id)
    }

    let alive = true
    let pollingId: ReturnType<typeof setInterval> | null = null
    let reconnectId: ReturnType<typeof setTimeout> | null = null
    let ws: WebSocket | null = null

    function stopPolling() {
      if (pollingId !== null) { clearInterval(pollingId); pollingId = null }
    }
    function startPolling() {
      if (pollingId === null) pollingId = setInterval(fetchSnapshot, intervalMs)
    }

    function connect() {
      if (!alive || !wsUrl) return
      ws = new WebSocket(wsUrl)

      ws.onopen = () => {
        ws!.send(JSON.stringify({ action: "subscribe", roomCode: code }))
        stopPolling() // WS is live — no need to poll anymore
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string)
          // "invalidate" = room state just changed in DynamoDB; fetch the new snapshot immediately
          if (msg.type === "invalidate") fetchSnapshot()
        } catch { /* ignore malformed frames */ }
      }

      ws.onclose = () => {
        if (!alive) return
        startPolling()                              // resume polling while disconnected
        reconnectId = setTimeout(connect, 3000)     // retry WebSocket after 3s
      }

      ws.onerror = () => {
        startPolling() // ensure polling is running if WS never connects
      }
    }

    // Start polling as a safety net while the WebSocket handshake is in flight
    startPolling()
    connect()

    return () => {
      alive = false
      stopPolling()
      if (reconnectId !== null) clearTimeout(reconnectId)
      ws?.close()
    }
  }, [code, fetchSnapshot, intervalMs])

  return { snapshot, loading, error, refetch: fetchSnapshot }
}
