// src/areas/live/components/MyBoardCard.tsx
//
// "Your game", pinned at the top for a signed-in player paired this round:
// the board in big type, the colour in words and by shape, the opponent with
// rating, the start time, where the board is in the room, and when the page
// was last updated. `reportSlot` is where Report your result draws.
import type { ReactNode } from 'react'
import type { LiveGame } from '../api'
import { ColorMark } from '@/components/ResultCell'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'
import { byeWords, isBye, playerLine, resultText } from './pairingsModel'
import { updatedWords } from '../updatedWords'

export function MyBoardCard({ game, viewerId, startTime, roomNote, minutesLeft, checkedAt, now, title = 'Your game', reportSlot }: {
  game: LiveGame
  viewerId: string
  startTime: string
  roomNote: string | null
  minutesLeft?: number | null
  checkedAt: number | null
  now: number
  title?: string
  reportSlot?: ReactNode
}) {
  const white = game.whiteId === viewerId
  const opp = white ? playerLine(game.blackName, game.blackRating) : playerLine(game.whiteName, game.whiteRating)
  const result = resultText(game)
  const bye = isBye(game)
  return (
    <section aria-label={title} className={cn('rounded-lg border-2 border-gold-ink bg-card p-4', FEATURES.scoreboard && 'bg-status-soon-tint')} data-testid="my-board-card">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      <div className="mt-2 flex items-end gap-4">
        {!bye && (
          <div>
            <p className="text-xs text-muted-foreground">Board</p>
            <p className="font-heading text-6xl leading-none font-bold tabular-nums text-foreground">{game.board}</p>
          </div>
        )}
        {bye ? (
          <p className="pb-1 text-lg font-semibold text-foreground">{byeWords(game)}</p>
        ) : (
          <p className="flex items-center gap-2 pb-1 text-lg font-semibold text-foreground">
            <ColorMark color={white ? 'white' : 'black'} className="size-4" />
            You have {white ? 'White' : 'Black'}
          </p>
        )}
      </div>
      <dl className="mt-3 grid gap-1 text-base text-foreground">
        {!bye && <div className="flex gap-2"><dt className="text-muted-foreground">Opponent</dt><dd className="font-medium">{opp || 'No opponent'}</dd></div>}
        {startTime && <div className="flex gap-2"><dt className="text-muted-foreground">Starts</dt><dd>{startTime}{minutesLeft != null ? `, in ${minutesLeft} min` : ''}</dd></div>}
        {roomNote && <div className="flex gap-2"><dt className="text-muted-foreground">Where</dt><dd>{roomNote}</dd></div>}
        {!bye && <div className="flex gap-2"><dt className="text-muted-foreground">Result</dt><dd>{result || 'No result yet'}</dd></div>}
      </dl>
      <p className="mt-2 text-sm text-muted-foreground">{updatedWords(checkedAt, now)}</p>
      {reportSlot}
    </section>
  )
}
