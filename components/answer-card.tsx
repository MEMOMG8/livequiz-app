"use client"

import { cn } from "@/lib/utils"

const OPTION_STYLES = [
  { bg: "bg-answer-coral", label: "A" },
  { bg: "bg-answer-violet", label: "B" },
  { bg: "bg-answer-gold", label: "C" },
  { bg: "bg-answer-sky", label: "D" },
]

interface AnswerCardProps {
  index: number
  text: string
  state: "idle" | "selected" | "correct" | "wrong" | "locked"
  onClick?: () => void
  disabled?: boolean
}

export function AnswerCard({ index, text, state, onClick, disabled }: AnswerCardProps) {
  const style = OPTION_STYLES[index]
  const isInteractive = state === "idle" && !disabled

  return (
    <button
      onClick={onClick}
      disabled={!isInteractive}
      className={cn(
        // Base — no transition-all here; .answer-btn handles it with spring curve
        "answer-btn relative w-full rounded-2xl px-6 py-5 text-left select-none",
        "font-body font-bold text-lg text-white shadow-lg",
        style.bg,

        // Idle: subtle hover brightening
        isInteractive && "hover:brightness-110 cursor-pointer",

        // Selected: flash + ring to show lock-in, slight scale-down
        state === "selected" && "answer-flash ring-4 ring-white/60 scale-[0.97] brightness-90",

        // Correct reveal: green takeover
        state === "correct" && "!bg-success ring-4 ring-white/80 scale-[0.97]",

        // Wrong: player picked this but it's wrong — fade + desaturate
        state === "wrong" && "opacity-30 saturate-0 scale-[0.97]",

        // Locked: another option is active for this player — dimmed but readable
        state === "locked" && "opacity-40 brightness-75 cursor-not-allowed",

        // Disabled idle (host view)
        disabled && state === "idle" && "opacity-60 cursor-not-allowed",
      )}
    >
      <span className="absolute top-3 left-4 font-display text-2xl opacity-60">
        {style.label}
      </span>
      <span className="block pl-8">{text}</span>
    </button>
  )
}
