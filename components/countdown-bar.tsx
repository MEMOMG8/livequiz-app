"use client"

import { useEffect, useState, useRef } from "react"

interface CountdownBarProps {
  endTime: number      // ms timestamp when question expires
  totalSeconds: number // for percentage calculation
  onExpire?: () => void
}

const RADIUS = 52
const CIRCUMFERENCE = 2 * Math.PI * RADIUS  // ≈ 326.73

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
    }, 250) // 250ms ticks → smooth ring drain
    return () => clearInterval(id)
  }, [endTime]) // eslint-disable-line react-hooks/exhaustive-deps

  const pct = totalSeconds > 0 ? remaining / totalSeconds : 0
  const dashOffset = CIRCUMFERENCE * (1 - Math.min(1, pct))
  const urgent = remaining <= 5

  return (
    <div className="flex justify-center">
      <div className={urgent ? "animate-pulse" : ""}>
        <div className="relative w-36 h-36">
          {/* SVG ring — rotated so it starts draining from the top */}
          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
            {/* Track */}
            <circle
              cx="60" cy="60" r={RADIUS}
              fill="none"
              strokeWidth="8"
              stroke="rgba(255,255,255,0.1)"
            />
            {/* Progress ring */}
            <circle
              cx="60" cy="60" r={RADIUS}
              fill="none"
              strokeWidth="8"
              strokeLinecap="round"
              style={{
                stroke: urgent ? "var(--color-danger)" : "var(--color-accent)",
                strokeDasharray: CIRCUMFERENCE,
                strokeDashoffset: dashOffset,
                transition: "stroke-dashoffset 250ms linear, stroke 400ms ease",
              }}
            />
          </svg>

          {/* Countdown number centered in the ring */}
          <div
            aria-live="polite"
            className={[
              "absolute inset-0 flex items-center justify-center",
              "font-display leading-none select-none",
              remaining >= 10 ? "text-5xl" : "text-6xl",
              urgent ? "text-danger" : "text-white",
            ].join(" ")}
          >
            {remaining}
          </div>
        </div>
      </div>
    </div>
  )
}
