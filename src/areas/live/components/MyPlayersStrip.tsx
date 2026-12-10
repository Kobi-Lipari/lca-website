// src/areas/live/components/MyPlayersStrip.tsx
//
// "My players": a signed-in guardian's children who play this round, one line
// each with board, colour in words and opponent.
import type { LiveGame } from '../api'
import { ColorMark } from '@/components/ResultCell'
import { playerLine } from './pairingsModel'

export interface MyPlayer { id: string; name: string; game: LiveGame | null }

export function MyPlayersStrip({ players }: { players: MyPlayer[] }) {
  if (players.length === 0) return null
  return (
    <section aria-label="My players" className="rounded-lg border border-border bg-card p-4" data-testid="my-players">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">My players</h2>
      <ul className="mt-2 space-y-2">
        {players.map((p) => {
          const white = p.game?.whiteId === p.id
          const opp = p.game ? (white ? playerLine(p.game.blackName, p.game.blackRating) : playerLine(p.game.whiteName, p.game.whiteRating)) : ''
          return (
            <li key={p.id} className="text-base text-foreground">
              <span className="font-semibold">{p.name}</span>
              {p.game ? (
                <span className="ml-2 inline-flex flex-wrap items-center gap-x-2">
                  Board {p.game.board}
                  <ColorMark color={white ? 'white' : 'black'} className="size-3" /> {white ? 'White' : 'Black'}
                  {opp && <>against {opp}</>}
                </span>
              ) : <span className="ml-2 text-muted-foreground">Not paired this round</span>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
