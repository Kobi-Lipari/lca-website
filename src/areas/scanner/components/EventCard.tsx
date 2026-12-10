// src/areas/scanner/components/EventCard.tsx
//
// One tournament's card in My games (WS15 part 6, Scan-O): the event's name
// and section, its dates with their weekdays, "3 of 5 rounds scanned" and a
// link to the event. Each round of the player's section has a slot: the
// game's final position in piece images, "Round 4 · Board 6 · vs Priya Shah
// · won", who can see it, its state in words beside its colour (StatusBadge)
// and More. A round with no game is a dashed slot, "Round 3 · no sheet
// scanned", with Scan it, closed at the day's limit.
//
// GameTile is the one drawing of a saved game, shared with the games
// outside tournaments (OtherGames) so both read the same way.
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Camera } from 'lucide-react'

import type { MyGamesSlot, MyGamesTournament, ScannedGameDetail, ScannedGameSummary } from '@domain/contracts'
import { StatusBadge } from '@/components/StatusBadge'
import { cn } from '@/lib/utils'
import { gameStateTone, gameStateWords, resultFor, scanItHref, visibilityWords } from '../gameWords'
import { eventDates } from '../myGamesModel'
import { BoardAtMove } from './BoardAtMove'
import { GameActions } from './GameActions'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface GameTileProps {
  game: ScannedGameSummary
  /** The tile's first line: "Round 4 · Board 6 · vs Priya Shah · won". */
  title: string
  /** A second line: the date and the event, for a game outside tournaments. */
  detail?: ReactNode
  /** The name the More button gives the game. */
  label: string
  onChanged?: (game: ScannedGameDetail) => void
  onDeleted?: (id: string) => void
}

export function GameTile({ game, title, detail, label, onChanged, onDeleted }: GameTileProps) {
  return (
    <div data-slot="game-tile" data-game={game.id} data-state={game.state} className="flex h-full flex-col gap-3 rounded-md border border-hairline bg-surface p-3">
      <div className="flex gap-3">
        {game.finalFen ? (
          <BoardAtMove fen={game.finalFen} label={`Final position of the ${label}`} className="w-20 flex-none" />
        ) : (
          <div className="flex size-20 flex-none items-center justify-center rounded-md border border-dashed border-field bg-surface-2 p-1 text-center text-xs text-ink-muted">
            Board once checked
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <p className="font-semibold text-ink">{title}</p>
          {detail && <p className="text-ink-muted">{detail}</p>}
          <p className="text-ink-muted">{visibilityWords(game)}</p>
          <StatusBadge tone={gameStateTone(game)} on="light" className="self-start">
            <span data-status-words={game.state}>{gameStateWords(game)}</span>
          </StatusBadge>
          {!game.photoAvailable && <p className="text-xs text-ink-muted">Photo not kept; the moves we read are kept</p>}
        </div>
      </div>
      <GameActions game={game} label={label} onChanged={onChanged} onDeleted={onDeleted} className="mt-auto self-end" />
    </div>
  )
}

function slotTitle(slot: MyGamesSlot): string {
  return [
    `Round ${slot.round}`,
    slot.board !== null ? `Board ${slot.board}` : null,
    slot.opponentName ? `vs ${slot.opponentName}` : null,
    resultFor(slot.result, slot.colour),
  ]
    .filter(Boolean)
    .join(' · ')
}

export interface EventCardProps {
  tournament: MyGamesTournament
  /** A child's first name, when a guardian sees the card among everyone's: "Priya's games". */
  ownerName?: string | null
  /** Scans left today: at 0 every Scan it is closed. */
  scansLeft: number
  /** Only these games' slots are drawn, with no empty slots: the search or a filter is on. */
  onlyGames?: ReadonlySet<string> | null
  onChanged?: (game: ScannedGameDetail) => void
  onDeleted?: (id: string) => void
  className?: string
}

export function EventCard({ tournament, ownerName, scansLeft, onlyGames, onChanged, onDeleted, className }: EventCardProps) {
  const headingId = useId()
  const byId = new Map(tournament.games.map((g) => [g.id, g]))
  const slotted = new Set(tournament.slots.map((s) => s.gameId).filter(Boolean))
  const extra = tournament.games.filter((g) => !slotted.has(g.id))
  const shown = (id: string | null) => !onlyGames || (id !== null && onlyGames.has(id))

  return (
    <section aria-labelledby={headingId} data-slot="event-card" data-tournament={tournament.tournamentId} className={cn('flex flex-col gap-4 rounded-lg border border-hairline bg-surface p-4', className)}>
      <header className="flex flex-col gap-1">
        {ownerName && <p className="text-sm font-semibold text-ink">{ownerName}'s games · family only</p>}
        <h3 id={headingId} className="text-lg font-bold text-ink">
          {tournament.name}
          {tournament.section && <span className="font-normal text-ink-muted"> · {tournament.section}</span>}
        </h3>
        <p className="text-sm text-ink-muted">
          {eventDates(tournament.startDate, tournament.endDate)} · {tournament.roundsScanned} of {tournament.rounds} {tournament.rounds === 1 ? 'round' : 'rounds'} scanned
        </p>
        <Link to={`/tournaments/${encodeURIComponent(tournament.tournamentId)}`} className={cn(FOCUS_RING, 'inline-flex min-h-11 items-center self-start text-sm font-semibold text-ink underline underline-offset-2')}>
          Event page and results<span className="sr-only">: {tournament.name}</span>
        </Link>
      </header>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tournament.slots.map((slot) => {
          const game = slot.gameId ? byId.get(slot.gameId) : undefined
          if (!shown(game?.id ?? null)) return null
          return (
            <li key={slot.round} data-round={slot.round}>
              {game ? (
                <GameTile game={game} title={slotTitle(slot)} label={`Round ${slot.round} game${slot.opponentName ? ` vs ${slot.opponentName}` : ''}`} onChanged={onChanged} onDeleted={onDeleted} />
              ) : (
                <EmptySlot slot={slot} scansLeft={scansLeft} />
              )}
            </li>
          )
        })}
        {extra.filter((g) => shown(g.id)).map((game) => (
          <li key={game.id}>
            <GameTile
              game={game}
              title={game.round ? `Round ${game.round} · another sheet` : 'Another sheet for this event'}
              label={`sheet for ${tournament.name}`}
              onChanged={onChanged}
              onDeleted={onDeleted}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

function EmptySlot({ slot, scansLeft }: { slot: MyGamesSlot; scansLeft: number }) {
  const unplayed = slot.result === 'bye' || slot.result === 'bye-half' || slot.result === '0-0 F'
  const canScan = slot.tournamentGameId !== null && !unplayed
  return (
    <div data-slot="empty-slot" className="flex h-full flex-col gap-2 rounded-md border-2 border-dashed border-field p-3 text-sm">
      <p className="font-semibold text-ink">
        Round {slot.round} · {slot.tournamentGameId === null ? 'not paired' : unplayed ? resultFor(slot.result, slot.colour) : 'no sheet scanned'}
      </p>
      {slot.opponentName && !unplayed && <p className="text-ink-muted">{[slot.board !== null ? `Board ${slot.board}` : null, `vs ${slot.opponentName}`].filter(Boolean).join(' · ')}</p>}
      {canScan &&
        (scansLeft > 0 ? (
          <Link
            to={scanItHref(slot.tournamentGameId)}
            className={cn(TARGET, FOCUS_RING, 'mt-auto inline-flex items-center gap-2 self-start rounded-md border border-hairline bg-surface px-3 font-medium text-ink hover:bg-surface-2')}
          >
            <Camera className="size-4" aria-hidden="true" /> Scan it<span className="sr-only">: Round {slot.round}</span>
          </Link>
        ) : (
          <span role="link" aria-disabled="true" className={cn(TARGET, 'mt-auto inline-flex items-center gap-2 self-start rounded-md border border-hairline px-3 font-medium text-ink-muted')}>
            <Camera className="size-4" aria-hidden="true" /> Scan it<span className="sr-only">: Round {slot.round}, no scans left today</span>
          </span>
        ))}
    </div>
  )
}
