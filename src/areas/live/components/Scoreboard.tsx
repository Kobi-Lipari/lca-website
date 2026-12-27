// src/areas/live/components/Scoreboard.tsx
//
// Today's pairings page as a scoreboard (switch scoreboard, look and feel
// review change 13, option 1). Every player's question between rounds is
// "where do I sit", so the page answers it first: a find box and a card with
// the board or the place, for the reader and their children without typing,
// and for anyone a typed name finds. The full tables follow, by section, with
// the header row held in view. Pairings, Standings and Crosstable are three
// views of the one address, and the round and the section are in it too, so a
// view can be shared. It reads the event answer the page already has and asks
// the server for nothing more; names are drawn as the server sends them. The
// tournament page loads it (src/pages/TournamentPairingsPage.tsx).
import { useContext, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHero } from '@/components/PageHero'
import { AuthContext } from '@/contexts/auth-context'
import { useNow } from '@/hooks/useNow'
import type { ApiStanding, ApiTournamentDetail, ApiTournamentPairing } from '@/lib/api'
import { formatDate, formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { allIn, findPeople, peopleOf, roundBegan, toGame, viewOf, type Person, type ScoreView } from '../scoreboardModel'
import { BoardTable } from './BoardTable'
import { Crosstable } from './Crosstable'
import { PlaceTable } from './PlaceTable'
import { RoundTabs } from './RoundTabs'
import { SectionChips } from './SectionChips'
import { BoardCard, PlaceCard } from './WhereYouSit'

/** The most cards a typed name shows; past it the page asks for more letters. */
const MOST_CARDS = 3

const VIEWS: ReadonlyArray<readonly [ScoreView, string]> = [['pairings', 'Pairings'], ['standings', 'Standings'], ['crosstable', 'Crosstable']]

export interface ScoreboardProps {
  tournament: ApiTournamentDetail
  pairings: ApiTournamentPairing[]
  standings: ApiStanding[]
  /** The prize winners of a section, drawn by the page over its final standings. */
  prizeWinners: (section: string) => ReactNode
  /** The line saying when the answer was read, with Refresh. */
  updated?: ReactNode
}

export function Scoreboard({ tournament, pairings, standings, prizeWinners, updated }: ScoreboardProps) {
  const [params, setParams] = useSearchParams()
  const [typed, setTyped] = useState('')
  const [tiebreaks, setTiebreaks] = useState(false)
  const [now] = useNow(30_000)
  const auth = useContext(AuthContext)

  const completed = tournament.status === 'completed'
  const view = viewOf(params.get('view'), completed)
  const games = pairings.map(toGame)
  const rounds = [...new Set(games.map((g) => g.round))].sort((a, b) => a - b)
  const latest = rounds[rounds.length - 1] ?? null
  const asked = Number(params.get('round'))
  const picked = rounds.includes(asked) ? asked : null
  // With no round picked, each section shows its own latest round: one section may be a round behind the others.
  const latestIn = new Map<string, number>()
  for (const g of games) if (g.round > (latestIn.get(g.section) ?? 0)) latestIn.set(g.section, g.round)
  const inRound = games.filter((g) => g.round === (picked ?? latestIn.get(g.section)))
  const shownRounds = new Set(inRound.map((g) => g.round))
  /** The one round on screen, or null when the sections are on different rounds. */
  const round = picked ?? (shownRounds.size === 1 ? latest : null)
  const hasScores = standings.some((s) => s.score > 0)

  // The sections in the event's own order, then any the pairings alone name.
  const inView = new Set(view === 'pairings' ? inRound.map((g) => g.section) : standings.map((s) => s.section))
  const ordered = tournament.sections.map((s) => s.name)
  const sections = [...ordered, ...[...inView].filter((s) => !ordered.includes(s))].filter((s) => inView.has(s))
  const wanted = params.get('section')
  const section = wanted && sections.includes(wanted) ? wanted : null
  const shown = section ? [section] : sections
  const count = (name: string) => view === 'pairings'
    ? new Set(inRound.filter((g) => g.section === name).flatMap((g) => [g.whiteId, g.blackId]).filter(Boolean)).size
    : standings.filter((s) => s.section === name).length

  const set = (key: string, value: string | null) => setParams((before) => {
    const next = new URLSearchParams(before)
    if (value === null) next.delete(key)
    else next.set(key, value)
    return next
  }, { replace: true })

  const slotOf = (at: number | null | undefined) => (tournament.round_schedule ?? []).find((r) => r.round === at)
  const startOf = (at: number | null | undefined) => {
    const slot = slotOf(at)
    return slot?.time ? formatTime(slot.time) : ''
  }
  // Only a section's newest round, in an event that is not over, can be under way.
  const startedIn = (name: string, at: number | undefined) => !completed && at === latestIn.get(name) && roundBegan(slotOf(at), now)
  const schedule = slotOf(round)
  const start = startOf(round)
  const started = !completed && round === latest && roundBegan(schedule, now)
  const results = allIn(inRound)

  // The reader, then their children entered here; or, once a name is typed, the people it finds.
  const viewerId = auth?.member?.id ?? null
  const own: Array<Person & { who: string | null }> = [
    ...(viewerId ? [{ id: viewerId, name: '', who: null }] : []),
    ...(auth?.registrations ?? [])
      .filter((r) => r.tournament_id === tournament.id && r.member_id !== viewerId && r.is_child_entry && !r.withdrawn_at)
      .map((r) => ({ id: r.member_id, name: r.player_name ?? 'Player', who: r.player_name ?? 'Player' })),
  ].filter((p) => inRound.some((g) => g.whiteId === p.id || g.blackId === p.id) || standings.some((s) => s.member_id === p.id))
  const typing = typed.trim().length >= 2
  const found = findPeople(peopleOf(standings, inRound), typed)
  const cards = typing ? found.slice(0, MOST_CARDS).map((p) => ({ ...p, who: p.name as string | null })) : own
  const lit = new Set([...own.map((p) => p.id), ...(typing ? found.map((p) => p.id) : [])])

  const title = view === 'standings' ? (completed ? 'Final standings' : 'Standings') : view === 'crosstable' ? 'Crosstable' : round === null ? `Latest ${results ? 'results' : 'pairings'}` : `Round ${round} ${results ? 'results' : 'pairings'}`
  const scored = games.filter((g) => g.result && g.result !== 'pending' && g.blackId).reduce((n, g) => Math.max(n, g.round), 0)
  const subtitle = view === 'pairings'
    ? schedule?.date
      ? `${formatDate(schedule.date)}${start ? `, ${results || started ? 'started' : 'starts'} ${start}` : ''}`
      : tournament.name
    : scored > 0 ? `After round ${scored} of ${tournament.rounds}` : tournament.name

  return (
    <div>
      <PageHero
        title={title} subtitle={subtitle} backTo={{ to: `/tournaments/${tournament.id}`, label: tournament.name }}
        trail={[{ label: 'Home', to: '/' }, { label: 'Tournaments', to: '/tournaments' }, { label: tournament.name, to: `/tournaments/${tournament.id}` }, { label: 'Pairings and standings' }]}
      />
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="space-y-3 print:hidden">
          {updated}
          <div>
            <label htmlFor="find-your-name" className="block text-sm font-semibold text-ink">Find your name</label>
            <input
              id="find-your-name" type="search" value={typed} autoComplete="off" placeholder="First or last name" onChange={(e) => setTyped(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-field bg-surface px-3 text-base text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
            />
          </div>
          {cards.length > 0 && (
            <ul aria-label={typing ? 'Players found' : 'Your players'} className={cn('grid gap-3', cards.length > 1 && 'sm:grid-cols-2')}>
              {cards.map((p) => {
                if (view === 'pairings') {
                  const game = inRound.find((g) => g.whiteId === p.id || g.blackId === p.id) ?? null
                  return <BoardCard key={p.id} personId={p.id} who={p.who} start={startOf(game?.round ?? latest)} started={!!game && startedIn(game.section, game.round)} game={game} />
                }
                const standing = standings.find((s) => s.member_id === p.id)
                return standing ? <PlaceCard key={p.id} standing={standing} who={p.who} of={standings.filter((s) => s.section === standing.section).length} /> : null
              })}
            </ul>
          )}
          <p role="status" className={cn('text-sm text-ink-muted', typing && found.length > 0 && found.length <= MOST_CARDS && 'sr-only')}>
            {!typing ? '' : found.length === 0 ? 'No player here by that name. Try the last name alone.'
              : found.length > MOST_CARDS ? `${found.length} players match. Type more letters to narrow it down.`
              : `${found.length} ${found.length === 1 ? 'player' : 'players'} found`}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-hairline print:hidden">
          <div role="group" aria-label="Show" className="flex gap-1">
            {VIEWS.map(([v, label]) => (
              <button
                key={v} type="button" aria-pressed={view === v} onClick={() => set('view', v)}
                className={cn('-mb-px inline-flex min-h-11 items-center border-b-2 px-2 sm:px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-focus', view === v ? 'border-gold-ink font-semibold text-ink' : 'border-transparent font-medium text-ink-muted hover:text-ink')}
              >
                {label}
              </button>
            ))}
          </div>
          <Button asChild variant="outline" size="sm" className="mb-2 min-h-11 px-3">
            <Link to={`/tournaments/${tournament.id}/print`}><Printer aria-hidden="true" /> Print</Link>
          </Button>
        </div>

        <div className="space-y-3">
          {view === 'pairings' && rounds.length > 1 && <RoundTabs rounds={rounds} current={round} onChange={(r) => set('round', String(r))} />}
          <SectionChips sections={sections.map((s) => ({ name: s, count: count(s) }))} current={section} onChange={(s) => set('section', s)} />
          {view === 'standings' && hasScores && (
            <Button type="button" variant="outline" size="sm" aria-pressed={tiebreaks} onClick={() => setTiebreaks((t) => !t)} className="min-h-11 px-3 md:hidden print:hidden">
              {tiebreaks ? 'Hide tiebreaks' : 'Show tiebreaks'}
            </Button>
          )}
        </div>

        {view !== 'pairings' && !hasScores && <p className="py-8 text-center text-ink-muted">No results yet. Standings appear once a round has a result.</p>}

        {(view === 'pairings' || hasScores) && shown.map((name) => (
          <section key={name} aria-label={name} className="space-y-3">
            <h2 className="text-xl font-bold text-ink">
              {name}{view === 'pairings' && round === null && <span className="ml-2 text-sm font-normal text-ink-muted">Round {latestIn.get(name)}</span>}
            </h2>
            {view === 'pairings' && <BoardTable name={name} games={inRound.filter((g) => g.section === name)} started={startedIn(name, inRound.find((g) => g.section === name)?.round)} people={lit} query={typing ? typed : ''} />}
            {view === 'standings' && (
              <>
                {completed && prizeWinners(name)}
                <PlaceTable name={name} rows={standings.filter((s) => s.section === name)} people={lit} query={typing ? typed : ''} tiebreaks={tiebreaks} />
              </>
            )}
            {view === 'crosstable' && <Crosstable standings={standings} pairings={pairings} sectionName={name} rounds={tournament.rounds} showHeading={false} />}
          </section>
        ))}
        {view === 'standings' && hasScores && (
          <p className="text-sm text-ink-muted">Ties are broken by US Chess tiebreaks in order: Modified median (MM), Solkoff (Solk), Cumulative (Cum), Opponents&apos; cumulative (OppC), then most games with Black.</p>
        )}
      </div>
    </div>
  )
}
