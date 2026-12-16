// src/areas/scanner/components/MyGamesView.tsx
//
// My games, drawn from GET /api/me/games (WS15 part 6, Scan-O with Scan-N's
// dated list). The only list of a person's games, which only they and their
// guardians see. The head: Scan a sheet (gold) with the day's count, Print
// the notation kit, a search by opponent or event, filter chips with counts
// (All · Needs a check · Checked · Shared · On the crosstable) and Cards ·
// List. A guardian also gets the chips Everyone · Priya, and "Sharing
// Priya's games: not allowed yet · Allow" for each child who needs the OK.
//
// Cards: one per tournament, newest first, with a slot for each round, then
// the games outside tournaments in a group of their own. List: every game
// in dated rows grouped by month, newest first. The states in words: Empty,
// Offline ("Showing your games as of 7:00 PM"), the Limit (Scan a sheet and
// every Scan it closed at 0) and a junior's own list. Loading and Failure
// belong to the page that fetches the answer.
import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Camera, CloudOff, Printer, Search } from 'lucide-react'

import type { MyGamesResponse, ScannedGameDetail } from '@domain/contracts'
import { matchesSearch, normalizeSearchText } from '@domain/format/searchText'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { FilterChip } from '@/components/ui/filter-chip'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { gameStateTone, gameStateWords, resultFor, visibilityWords } from '../gameWords'
import { GAMES_FILTERS, allEntries, byMonth, entrySearchText, gameDay, matchesGamesFilter, otherGameTitle, type GameEntry, type GamesFilter } from '../myGamesModel'
import { EventCard } from './EventCard'
import { GameActions } from './GameActions'
import { OtherGames } from './OtherGames'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface MyGamesViewProps {
  data: MyGamesResponse
  /** Set when the answer is the one this browser kept, shown while offline: "7:00 PM". */
  offlineAsOf?: string | null
  /** Cards or List, at first. */
  initialView?: 'cards' | 'list'
  onChanged?: (game: ScannedGameDetail) => void
  onDeleted?: (id: string) => void
  /** A guardian allows sharing a child's games, or stops it. */
  onSetSharing?: (childId: string, allowed: boolean) => void
  /** A guardian's change of sharing is being saved. */
  sharingBusy?: string | null
  className?: string
}

export function MyGamesView({ data, offlineAsOf, initialView = 'cards', onChanged, onDeleted, onSetSharing, sharingBusy, className }: MyGamesViewProps) {
  const ids = useId()
  const [profile, setProfile] = useState<string>('everyone')
  const [filter, setFilter] = useState<GamesFilter>('all')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'cards' | 'list'>(initialView)

  const self = data.profiles.find((p) => p.self) ?? null
  const children = data.profiles.filter((p) => !p.self)
  const guardian = children.length > 0
  const firstNames = useMemo(() => new Map(data.profiles.map((p) => [p.memberId, p.name])), [data.profiles])
  const entries = useMemo(() => allEntries(data), [data])
  const asked = normalizeSearchText(query)

  const inProfile = (e: GameEntry) => profile === 'everyone' || e.game.memberId === profile
  const inSearch = (e: GameEntry) => asked === '' || matchesSearch(entrySearchText(e), asked)
  const base = entries.filter((e) => inProfile(e) && inSearch(e))
  const counts = Object.fromEntries(GAMES_FILTERS.map((f) => [f.id, base.filter((e) => matchesGamesFilter(e.game, f.id)).length])) as Record<GamesFilter, number>
  const matching = base.filter((e) => matchesGamesFilter(e.game, filter))
  const narrowed = filter !== 'all' || asked !== ''
  const matchingIds = new Set(matching.map((e) => e.game.id))

  const cards = data.tournaments.filter((t) => (profile === 'everyone' || t.memberId === profile) && (!narrowed || t.games.some((g) => matchingIds.has(g.id))))
  const others = data.otherGames.filter((g) => matchingIds.has(g.id))
  const limitReached = data.scansLeftToday === 0
  const nothingAtAll = entries.length === 0

  const months = byMonth(matching)

  return (
    <div data-slot="my-games" className={cn('flex flex-col gap-6', className)}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {limitReached ? (
            <Button type="button" variant="gold" className="h-11 px-5" disabled>
              <Camera className="size-4" aria-hidden="true" /> Scan a sheet
            </Button>
          ) : (
            <Button asChild variant="gold" className="h-11 px-5">
              <Link to="/scanner">
                <Camera className="size-4" aria-hidden="true" /> Scan a sheet
              </Link>
            </Button>
          )}
          <p data-slot="scans-left" className="text-sm text-ink">
            {data.scansLeftToday} of {data.scansPerDay} scans left today · resets at midnight
          </p>
          <Link to="/scanner/kit" className={cn(FOCUS_RING, 'inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink underline underline-offset-2')}>
            <Printer className="size-4" aria-hidden="true" /> Print the notation kit
          </Link>
        </div>
        {limitReached && (
          <p data-slot="limit" className="text-sm text-ink">
            {`You've used all ${data.scansPerDay} scans for today. Reviewing and saving games already read still works.`}
          </p>
        )}
        {offlineAsOf && (
          <p role="status" data-slot="offline" className="flex items-center gap-2 rounded-md border border-hairline bg-surface-2 p-3 text-sm text-ink">
            <CloudOff className="size-4 flex-none" aria-hidden="true" /> You're offline. Showing your games as of {offlineAsOf}.
          </p>
        )}

        {guardian && (
          <div className="flex flex-col gap-2">
            <div role="group" aria-label="Whose games" className="flex flex-wrap gap-2">
              <FilterChip label="Everyone" pressed={profile === 'everyone'} onPressedChange={() => setProfile('everyone')} className="h-12" />
              {self && <FilterChip label="You" pressed={profile === self.memberId} onPressedChange={() => setProfile(self.memberId)} className="h-12" />}
              {children.map((child) => (
                <FilterChip key={child.memberId} label={child.name} pressed={profile === child.memberId} onPressedChange={() => setProfile(child.memberId)} className="h-12" />
              ))}
            </div>
            {children
              .filter((child) => child.junior)
              .map((child) => (
                <p key={child.memberId} data-slot="sharing-ok" data-child={child.memberId} className="flex flex-wrap items-center gap-2 text-sm text-ink">
                  <span>
                    Sharing {child.name}'s games: {child.sharingAllowed ? 'allowed' : 'not allowed yet'}
                  </span>
                  {onSetSharing && (
                    <button
                      type="button"
                      disabled={sharingBusy === child.memberId}
                      aria-label={child.sharingAllowed ? `Stop sharing ${child.name}'s games` : `Allow sharing ${child.name}'s games`}
                      onClick={() => onSetSharing(child.memberId, !child.sharingAllowed)}
                      className={cn(TARGET, FOCUS_RING, 'rounded-md border border-hairline bg-surface px-3 font-medium text-ink hover:bg-surface-2 disabled:opacity-50')}
                    >
                      {child.sharingAllowed ? 'Stop sharing' : 'Allow'}
                    </button>
                  )}
                </p>
              ))}
          </div>
        )}

        {!nothingAtAll && (
          <>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${ids}-search`} className="text-sm font-semibold text-ink">
                Search your games
              </label>
              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                <input
                  id={`${ids}-search`}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Opponent or event"
                  className={cn(FOCUS_RING, 'min-h-11 w-full rounded-md border border-field bg-background pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted')}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
                {GAMES_FILTERS.map((f) => (
                  <FilterChip key={f.id} label={f.label} count={counts[f.id]} pressed={filter === f.id} onPressedChange={() => setFilter(f.id)} className="h-12" />
                ))}
              </div>
              <div role="group" aria-label="View" className="inline-flex rounded-md border border-hairline bg-surface-2 p-1">
                {(['cards', 'list'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={cn(TARGET, FOCUS_RING, 'rounded-sm px-4 text-sm font-medium text-ink', view === v ? 'border border-ink bg-surface' : 'border border-transparent')}
                  >
                    {v === 'cards' ? 'Cards' : 'List'}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {nothingAtAll ? (
        <div data-slot="my-games-empty" className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-field p-6">
          <p className="text-base font-semibold text-ink">No games yet. Scan a scoresheet after your next game</p>
          <p className="text-sm text-ink-muted">Your games are saved here, where only you can see them.</p>
        </div>
      ) : matching.length === 0 && narrowed ? (
        <p data-slot="no-matches" className="text-sm text-ink">
          No games match. Clear the search, or choose All.
        </p>
      ) : view === 'cards' ? (
        <div data-slot="cards-view" className="flex flex-col gap-6">
          {cards.length > 0 && (
            <section aria-labelledby={`${ids}-tournaments`} className="flex flex-col gap-4">
              <h2 id={`${ids}-tournaments`} className="text-xl font-bold text-ink">
                Tournaments
              </h2>
              {cards.map((t) => (
                <EventCard
                  key={`${t.tournamentId}:${t.memberId}`}
                  tournament={t}
                  ownerName={guardian && profile === 'everyone' && t.memberId !== self?.memberId ? firstNames.get(t.memberId) : null}
                  scansLeft={data.scansLeftToday}
                  onlyGames={narrowed ? matchingIds : null}
                  onChanged={onChanged}
                  onDeleted={onDeleted}
                />
              ))}
            </section>
          )}
          {others.length > 0 && <OtherGames games={others} firstNames={firstNames} selfId={self?.memberId ?? null} onChanged={onChanged} onDeleted={onDeleted} />}
        </div>
      ) : (
        <div data-slot="list-view" className="flex flex-col gap-6">
          {months.map((month) => (
            <section key={month.label} aria-label={month.label} className="flex flex-col gap-2">
              <h2 className="text-lg font-bold text-ink">{month.label}</h2>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Date</TableHead>
                      <TableHead scope="col">Game</TableHead>
                      <TableHead scope="col">Event</TableHead>
                      <TableHead scope="col">State</TableHead>
                      <TableHead scope="col">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {month.rows.map(({ game, tournament }) => {
                      const slot = tournament?.slots.find((s) => s.gameId === game.id)
                      const title = slot
                        ? [slot.opponentName ? `vs ${slot.opponentName}` : null, resultFor(slot.result, slot.colour)].filter(Boolean).join(' · ') || `Round ${slot.round}`
                        : otherGameTitle(game, firstNames.get(game.memberId))
                      const event = tournament ? [tournament.name, slot ? `Round ${slot.round}` : null].filter(Boolean).join(' · ') : game.eventName || 'No event named'
                      return (
                        <TableRow key={game.id} data-game={game.id}>
                          <TableRowHeader className="whitespace-nowrap">{gameDay(game)}</TableRowHeader>
                          <TableCell>
                            <span className="font-medium">{title}</span>
                            <span className="block text-xs text-ink-muted">{visibilityWords(game)}</span>
                          </TableCell>
                          <TableCell>{event}</TableCell>
                          <TableCell>
                            <StatusBadge tone={gameStateTone(game)} on="light">
                              <span data-status-words={game.state}>{gameStateWords(game)}</span>
                            </StatusBadge>
                          </TableCell>
                          <TableCell>
                            <GameActions game={game} label={`game of ${gameDay(game)}, ${title}`} onChanged={onChanged} onDeleted={onDeleted} />
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
