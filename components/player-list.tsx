import type { Player } from "@/lib/types"
import { cn } from "@/lib/utils"

const AVATAR_COLORS = [
  "bg-answer-coral",
  "bg-answer-violet",
  "bg-answer-gold",
  "bg-answer-sky",
  "bg-success",
  "bg-accent",
]

interface PlayerListProps {
  players: Player[]
  showScores?: boolean
}

export function PlayerList({ players, showScores = false }: PlayerListProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {players.map((player, i) => (
        <div
          key={player.id}
          className="flex items-center gap-3 bg-surface rounded-xl px-4 py-3"
        >
          <div
            className={cn(
              "w-9 h-9 rounded-full flex items-center justify-center font-display text-xl text-white flex-shrink-0",
              AVATAR_COLORS[i % AVATAR_COLORS.length]
            )}
          >
            {player.displayName[0].toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-body font-semibold text-white truncate text-sm">
              {player.displayName}
              {player.isHost && (
                <span className="ml-1 text-accent text-xs">★</span>
              )}
            </div>
            {showScores && (
              <div className="font-display text-accent text-lg leading-none">
                {player.score.toLocaleString()}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
