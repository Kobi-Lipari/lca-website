// src/areas/scanner/components/OtherGames.tsx
//
// The games outside tournaments in My games (WS15 part 6): club nights,
// casual games and events not on LCA's site, in a group of their own below
// the tournament cards. They are gathered by the event or club named on the
// sheet or in Edit game details, newest first, and each is drawn as a
// tournament slot is: the final position in piece images, the opponent,
// the result in words, the date with its weekday and the state, with the
// same More menu.
import { useId } from 'react'

import type { ScannedGameDetail, ScannedGameSummary } from '@domain/contracts'
import { cn } from '@/lib/utils'
import { gameDay, groupByEvent, otherGameTitle } from '../myGamesModel'
import { GameTile } from './EventCard'

export interface OtherGamesProps {
  games: readonly ScannedGameSummary[]
  /** Each profile's first name, to tell which side the player was on. */
  firstNames: ReadonlyMap<string, string>
  /** The caller's own profile, whose games need no name on them. */
  selfId?: string | null
  onChanged?: (game: ScannedGameDetail) => void
  onDeleted?: (id: string) => void
  className?: string
}

export function OtherGames({ games, firstNames, selfId, onChanged, onDeleted, className }: OtherGamesProps) {
  const titleId = useId()
  const groups = groupByEvent(games)
  return (
    <section aria-labelledby={titleId} data-slot="other-games" className={cn('flex flex-col gap-4', className)}>
      <div>
        <h2 id={titleId} className="text-xl font-bold text-ink">
          Games outside tournaments
        </h2>
        <p className="text-sm text-ink-muted">Club nights, casual games and events not on LCA's site, by the event named on the sheet.</p>
      </div>
      {groups.map((group) => (
        <section key={group.name} aria-label={group.name} data-slot="other-games-group" className="flex flex-col gap-2">
          <h3 className="text-base font-semibold text-ink">{group.name}</h3>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {group.games.map((game) => {
              const firstName = firstNames.get(game.memberId)
              const title = otherGameTitle(game, firstName)
              const whose = selfId && game.memberId !== selfId && firstName ? `${firstName}'s game · ` : ''
              return (
                <li key={game.id}>
                  <GameTile
                    game={game}
                    title={title}
                    detail={`${whose}${gameDay(game)}`}
                    label={`game of ${gameDay(game)}, ${title}`}
                    onChanged={onChanged}
                    onDeleted={onDeleted}
                  />
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </section>
  )
}
