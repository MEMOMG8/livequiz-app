import type { Player } from "@/lib/types"
import { cn } from "@/lib/utils"

const MEDALS = ["🥇", "🥈", "🥉"]

// Indexed by rank (0 = 1st place, 1 = 2nd, 2 = 3rd)
const CONFIGS = [
  {
    height: "h-44",
    bg: "bg-accent",
    textColor: "text-stage",
    // Golden glow lifts upward from the block
    shadow: "shadow-[0_-16px_48px_rgba(255,182,39,0.45)]",
    delay: "120ms",
  },
  {
    height: "h-28",
    bg: "bg-white/20",
    textColor: "text-white",
    shadow: "",
    delay: "0ms",
  },
  {
    height: "h-20",
    bg: "bg-answer-coral/70",
    textColor: "text-white",
    shadow: "",
    delay: "240ms",
  },
]

// Display order: [2nd, 1st, 3rd] — classic podium shape
const DISPLAY_ORDER = [1, 0, 2]

interface PodiumProps {
  players: Player[]
}

export function Podium({ players }: PodiumProps) {
  const top3 = players.slice(0, 3)

  return (
    <div className="flex items-end justify-center gap-3 pt-8">
      {DISPLAY_ORDER.map((rank) => {
        const player = top3[rank]
        if (!player) return null
        const config = CONFIGS[rank]

        return (
          <div key={player.id} className="flex flex-col items-center gap-2">
            {/* Medal + name + score floats above the block */}
            <div className="text-center">
              <div className="text-4xl mb-1">{MEDALS[rank]}</div>
              <div className="font-body font-bold text-white text-sm leading-tight max-w-[96px] truncate">
                {player.displayName}
              </div>
              <div className="font-display text-accent text-2xl leading-none mt-0.5">
                {player.score.toLocaleString()}
              </div>
            </div>

            {/* Block — rises from the bottom on mount */}
            <div
              className={cn(
                "podium-block w-28 rounded-t-2xl flex items-start justify-center pt-3",
                config.height,
                config.bg,
                config.shadow,
              )}
              style={{ animationDelay: config.delay }}
            >
              <span className={cn("font-display text-5xl", config.textColor)}>
                {rank + 1}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
