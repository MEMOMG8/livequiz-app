"use client"

import { useEffect, useState, useRef } from "react"
import { cn } from "@/lib/utils"

interface CountdownBarProps {
  endTime: number      // ms timestamp when question expires
  totalSeconds: number // for percentage bar
  onExpire?: () => void
}

export function CountdownBar({ endTime, totalSeconds, onExpire }: CountdownBarProps) {
  const calcRemaining = () => Math.max(0, Math.ceil((endTime - Date.now()) / 1000))
  const [remaining, setRemaining] = useState(calcRemaining)
  const firedRef = useRef(false)
  const onExpireRef = useRef(onExpire)
  onExpireRef.current = onExpire

  useEffect(() => {
    firedRef.current = false
    setRemaining(calcRemaining())
  }, [endTime]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = setInterval(() => {
      const r = calcRemaining()
      setRemaining(r)
      if (r === 0 && !firedRef.current) {
        firedRef.current = true
        onExpireRef.current?.()
      }
    }, 500)
    return () => clearInterval(id)
  }, [endTime]) // eslint-disable-line react-hooks/exhaustive-deps

  const pct = totalSeconds > 0 ? Math.min(100, (remaining / totalSeconds) * 100) : 0
  const urgent = remaining <= 5

  return (
    <div className="w-full space-y-1">
      <div className="flex justify-between font-body font-semibold text-white/70 text-sm">
        <span>Time left</span>
        <span className={cn("font-display text-2xl", urgent && "text-danger")}>{remaining}s</span>
      </div>
      <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-500 ease-linear",
            urgent ? "bg-danger" : "bg-accent"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
