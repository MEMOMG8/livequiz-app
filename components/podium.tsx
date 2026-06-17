import type { Player } from "@/lib/types"
import { cn } from "@/lib/utils"

const PODIUM_COLORS = ["bg-accent", "bg-white/30", "bg-answer-coral"]
const PODIUM_HEIGHTS = ["h-32", "h-24", "h-20"]
const MEDALS = ["🥇", "🥈", "🥉"]

interface PodiumProps {
  players: Player[]
}

export function Podium({ players }: PodiumProps) {
  const top3 = players.slice(0, 3)
  // Reorder: 2nd, 1st, 3rd for podium display
  const display = [top3[1], top3[0], top3[2]].filter(Boolean)
  const displayOrder = [1, 0, 2]

  return (
    <div className="flex items-end justify-center gap-4 pt-8">
      {display.map((player, i) => {
        const rank = displayOrder[i]
        return (
          <div key={player.id} className="flex flex-col items-center gap-2">
            <div className="text-center">
              <div className="text-3xl">{MEDALS[rank]}</div>
              <div className="font-display text-xl text-white">{player.displayName}</div>
              <div className="font-display text-accent text-2xl">{player.score.toLocaleString()}</div>
            </div>
            <div
              className={cn(
                "w-24 rounded-t-xl flex items-end justify-center pb-2",
                PODIUM_HEIGHTS[rank],
                PODIUM_COLORS[rank]
              )}
            >
              <span className="font-display text-4xl text-stage">{rank + 1}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
