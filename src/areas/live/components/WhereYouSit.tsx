// src/areas/live/components/WhereYouSit.tsx
//
// The scoreboard's answer cards (switch scoreboard): where one person sits
// this round, and where they stand. The big number is the answer; the rest is
// one or two lines. A card says "You" for the reader and the name for a child
// of theirs or someone they typed.
import type { ReactNode } from 'react'
import type { ApiStanding } from '@/lib/api'
import type { LiveGame } from '../api'
import { ColorMark } from '@/components/ResultCell'
import { formatScore } from '@/lib/format'
import { outcomeFor } from '../scoreboardModel'
import { byePoints } from '../standingsModel'
import { isBye, playerLine } from './pairingsModel'

function Card({ label, big, slot, children }: { label: string; /** The answer in big type; null when there is none. */ big: ReactNode; slot: string; children: ReactNode }) {
  return (
    <li data-slot={slot} className="flex items-center gap-4 rounded-xl border border-gold-ink bg-status-soon-tint p-4 text-ink">
      {big !== null && <p className="min-w-16 flex-none text-center">
        <span className="block text-xs font-semibold uppercase tracking-wide">{label}</span>
        <span className="block text-4xl leading-tight font-bold whitespace-nowrap tabular-nums">{big}</span>
      </p>}
      <div className="min-w-0 text-base">{children}</div>
    </li>
  )
}

/** One person's game this round: the board, the colour, the opponent, and the start or the result. */
export function BoardCard({ game, personId, who, start, started }: {
  game: LiveGame | null
  personId: string
  /** The person's name, or null for the reader. */
  who: string | null
  /** "1:30 PM", or '' when the schedule has no time. */
  start: string
  /** Whether the round has begun. */
  started: boolean
}) {
  const has = who ? `${who} has` : 'You have'
  if (!game || (isBye(game) && game.result !== 'bye' && game.result !== 'bye-half')) {
    return <Card label="Board" big={null} slot="board-card"><h2 className="font-bold">{who ? `${who} is` : 'You are'} not paired this round</h2></Card>
  }
  if (isBye(game)) {
    return (
      <Card label="Points" big={game.result === 'bye' ? '1' : '½'} slot="board-card">
        <h2 className="font-bold break-words">{has} a bye this round</h2>
        <p>{outcomeFor(game, personId)} · {game.section}</p>
      </Card>
    )
  }
  const white = game.whiteId === personId
  const opponent = white ? playerLine(game.blackName, game.blackRating) : playerLine(game.whiteName, game.whiteRating)
  const outcome = outcomeFor(game, personId)
  return (
    <Card label="Board" big={game.board} slot="board-card">
      <h2 className="flex items-center gap-2 text-lg leading-snug font-bold break-words">
        <ColorMark color={white ? 'white' : 'black'} className="size-4" /> <span className="min-w-0">{has} {white ? 'White' : 'Black'}</span>
      </h2>
      <p className="break-words">Against {opponent || 'a player to be named'}</p>
      <p className="text-sm">{[outcome || (started ? 'Playing now' : start && `Starts ${start}`), game.section].filter(Boolean).join(' · ')}</p>
    </Card>
  )
}

/** One person's place in their section. */
export function PlaceCard({ standing, who, of }: { standing: ApiStanding; who: string | null; of: number }) {
  const points = formatScore(standing.score)
  return (
    <Card label="Place" big={standing.placeLabel || standing.place} slot="place-card">
      <h2 className="text-lg leading-snug font-bold break-words">{who ? `${who} has` : 'You have'} {points} {standing.score === 1 || standing.score === 0.5 ? 'point' : 'points'}</h2>
      <p>{of} {of === 1 ? 'player' : 'players'} in {standing.section}</p>
      <p className="text-sm">{standing.wins} won, {standing.draws} drawn, {standing.losses} lost{byePoints(standing) > 0 ? `. Byes: ${formatScore(byePoints(standing))} ${byePoints(standing) <= 1 ? 'point' : 'points'}` : ''}</p>
    </Card>
  )
}
