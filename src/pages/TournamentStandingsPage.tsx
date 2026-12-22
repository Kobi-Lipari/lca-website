// src/pages/TournamentStandingsPage.tsx
//
// Standings and crosstable of one event (WS07, newLive): one place-ordered
// table per section from /live, counting directors' results only, with the
// text-size menu, the Download menu, Find a player and the Night toggle. The
// controls stay off paper.
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ColumnChooser } from '@/areas/live/components/ColumnChooser'
import { ALL_COLUMNS, nameMatches, PHONE_COLUMNS, roundCell, type ColumnChoice } from '@/areas/live/standingsModel'
import { DownloadMenu } from '@/areas/live/components/DownloadMenu'
import { LivePageFrame, NightToggle } from '@/areas/live/components/LivePageFrame'
import { LiveStatus } from '@/areas/live/components/LiveStatus'
import { ResultsTable } from '@/areas/live/components/ResultsTable'
import { TextSizeMenu } from '@/areas/live/components/TextSizeMenu'
import { useTextSizeState } from '@/areas/live/textSize'
import type { LiveResponse, LiveStanding } from '@/areas/live/api'
import { useAuth } from '@/contexts/auth-context'
import { FilterChip } from '@/components/ui/filter-chip'
import { useManagesLiveEvent } from '@/hooks/useManagesLiveEvent'
import { useLivePoll } from '@/hooks/useLivePoll'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useWideScreen } from '@/hooks/useWideScreen'
import { formatScore } from '@/lib/format'

function FoundPlayer({ player, data }: { player: LiveStanding; data: LiveResponse }) {
  const rows = data.standings.filter((s) => s.section === player.section)
  const numbers = new Map(rows.map((r, i) => [r.member_id, i + 1]))
  const byId = new Map(rows.map((r) => [r.member_id, r]))
  const rounds = [...new Set(data.games.filter((g) => g.section === player.section).map((g) => g.round))].sort((a, b) => a - b)
  return (
    <section aria-label={`${player.full_name}, found player`} className="rounded-xl border border-border bg-card p-4 print:hidden" data-testid="found-player">
      <h3 className="font-heading text-lg font-semibold">{player.full_name}</h3>
      <p>Place {player.placeLabel || player.place} in {player.section} · {formatScore(player.score)} points</p>
      <p className="text-sm text-muted-foreground">
        {player.rating != null ? `Rating ${player.rating}, an estimate until US Chess rates the event` : 'Unrated'}
      </p>
      <ol className="mt-2 space-y-1 text-sm">
        {rounds.map((r) => {
          const game = data.games.find((g) => g.round === r && g.section === player.section && (g.whiteId === player.member_id || g.blackId === player.member_id))
          const c = roundCell(game, player.member_id, numbers)
          const opp = c.opponentId ? byId.get(c.opponentId)?.full_name : null
          const words: Record<string, string> = { W: 'Won', L: 'Lost', D: 'Drew', X: 'Won by forfeit', F: 'Lost by forfeit', B: 'Full-point bye', H: 'Half-point bye', U: 'Did not play', '': 'No result yet' }
          return <li key={r}>Round {r}: {words[c.code]}{opp ? ` against ${opp}` : ''}{c.color ? ` with ${c.color === 'white' ? 'White' : 'Black'}` : ''}</li>
        })}
      </ol>
    </section>
  )
}

function StandingsBody({ data, checkedAt, refresh, tournamentId, night }: {
  data: LiveResponse
  checkedAt: number | null
  refresh: () => void
  tournamentId: string
  night: { on: boolean; toggle: () => void }
}) {
  const manages = useManagesLiveEvent(tournamentId)
  const { member } = useAuth()
  const [size, setSize] = useTextSizeState()
  const wide = useWideScreen()
  const [chosen, setChosen] = useState<ColumnChoice | null>(null)
  const columns = chosen ?? (wide ? ALL_COLUMNS : PHONE_COLUMNS)
  const sections = data.sections.filter((s) => data.standings.some((st) => st.section === s.name))
  const [sectionName, setSectionName] = useState<string | null>(null)
  const current = sections.find((s) => s.name === sectionName) ?? sections[0]
  const rows = data.standings.filter((s) => s.section === current?.name)
  const [typed, setTyped] = useState('')
  const [hit, setHit] = useState(0)

  const matches = typed.trim().length < 3 ? [] : data.standings.filter((s) => nameMatches(s.full_name, typed))
  const found = matches.length ? matches[hit % matches.length] : null
  // The found row is in the section on show: finding someone in another section opens that section (see find below).
  const shown = found && current && found.section === current.name ? found : null
  const find = (nextTyped: string, nextHit: number) => {
    setTyped(nextTyped)
    setHit(nextHit)
    const list = nextTyped.trim().length < 3 ? [] : data.standings.filter((s) => nameMatches(s.full_name, nextTyped))
    const next = list.length ? list[nextHit % list.length] : null
    if (next) setSectionName(next.section)
  }

  const { round, confirmed, total } = data.progress
  const finished = data.tournament.liveState === 'finished'

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground"><Link className="underline" to={`/tournaments/${tournamentId}`}>{data.tournament.name}</Link></p>
        <h1 className="font-heading text-3xl font-bold">{finished ? 'Final results' : 'Standings'}</h1>
        {!finished && round != null && (
          <p>after Round {round} · {confirmed} of {total} results confirmed</p>
        )}
        {finished && <p><Link className="inline-flex min-h-11 items-center underline" to={`/tournaments/${tournamentId}`}>Read the recap</Link></p>}
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex flex-1 basis-56 flex-col text-sm font-medium print:hidden">
          Find a player
          <input
            type="search"
            value={typed}
            autoComplete="off"
            onChange={(e) => find(e.target.value, 0)}
            onKeyDown={(e) => { if (e.key === 'Enter' && matches.length > 1) { e.preventDefault(); find(typed, hit + 1) } }}
            className="mt-1 min-h-11 rounded-md border border-border bg-card px-3 text-base text-foreground"
          />
        </label>
        <LiveStatus checkedAt={checkedAt} onRefresh={refresh} />
        <NightToggle on={night.on} onToggle={night.toggle} />
        <TextSizeMenu size={size} onChange={setSize} />
        {current && <DownloadMenu tournamentId={tournamentId} sectionName={current.name} rows={rows} games={data.games} rounds={data.tournament.rounds} manages={manages} />}
      </div>

      {sections.length > 1 && (
        <div role="group" aria-label="Section" className="flex flex-wrap gap-2 print:hidden">
          {sections.map((s) => (
            <FilterChip key={s.id} label={s.name} count={data.standings.filter((st) => st.section === s.name).length} pressed={s.name === current?.name} onPressedChange={() => setSectionName(s.name)} className="h-11" />
          ))}
        </div>
      )}
      <ColumnChooser value={columns} onChange={setChosen} hidePrizes className="lg:hidden" />

      {shown && <FoundPlayer player={shown} data={data} />}

      {current ? (
        <ResultsTable
          sectionName={current.name}
          rows={rows}
          games={data.games}
          rounds={data.tournament.rounds}
          columns={columns}
          textSize={size}
          highlightId={shown?.member_id ?? null}
          ownId={member?.id ?? null}
        />
      ) : (
        <p>No results yet. Standings appear once a round has a result.</p>
      )}
    </div>
  )
}

export function TournamentStandingsPage() {
  const { id } = useParams<{ id: string }>()
  const poll = useLivePoll(id)
  usePageTitle(poll.data ? `Standings · ${poll.data.tournament.name}` : 'Standings')
  return (
    <LivePageFrame>
      {(night) => {
        if (poll.error === 'missing') return <p className="px-4 py-10">Event not found.</p>
        if (!poll.data || !id) return <p className="px-4 py-10" role="status">{poll.error === 'failed' ? 'Standings could not load. Try Refresh.' : 'Loading standings'}</p>
        return <StandingsBody data={poll.data} checkedAt={poll.checkedAt} refresh={poll.refresh} tournamentId={id} night={night} />
      }}
    </LivePageFrame>
  )
}
