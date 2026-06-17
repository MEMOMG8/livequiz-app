"use client"

import { cn } from "@/lib/utils"

const OPTION_STYLES = [
  { bg: "bg-answer-coral", hover: "hover:brightness-110", label: "A" },
  { bg: "bg-answer-violet", hover: "hover:brightness-110", label: "B" },
  { bg: "bg-answer-gold hover:brightness-110", hover: "", label: "C" },
  { bg: "bg-answer-sky", hover: "hover:brightness-110", label: "D" },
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

  return (
    <button
      onClick={onClick}
      disabled={disabled || state === "selected" || state === "correct" || state === "wrong"}
      className={cn(
        "relative w-full rounded-2xl px-6 py-5 text-left transition-all duration-150 select-none",
        "font-body font-bold text-lg text-white shadow-lg",
        "active:scale-95",
        style.bg,
        style.hover,
        state === "idle" && "cursor-pointer scale-100",
        state === "selected" && "ring-4 ring-white/60 scale-[0.97] brightness-90",
        state === "correct" && "bg-success ring-4 ring-white scale-[0.97]",
        state === "wrong" && "opacity-40 scale-[0.97]",
        state === "locked" && "opacity-50 cursor-not-allowed",
        (disabled && state === "idle") && "opacity-70 cursor-not-allowed",
      )}
    >
      <span className="absolute top-3 left-4 font-display text-2xl opacity-60">
        {style.label}
      </span>
      <span className="block pl-8">{text}</span>
    </button>
  )
}
