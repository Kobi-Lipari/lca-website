// src/areas/live/pages/LivePairingsPage.tsx
//
// The pairings page behind newLive (WS07): round tabs, section chips, By
// board or A to Z (each choice in the address), type-to-find, the pinned
// "Your game" card for a paired player, Find your board for everyone else,
// the text-size menu, and "Updated N min ago" with Refresh. Results show only
// once a director has entered them; until then a cell is blank and reads as
// "No result yet". Data comes from /live every 20 seconds while visible.
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { PairingsList } from '../components/PairingsList'
import { FindYourBoard } from '../components/FindYourBoard'
import { LivePageFrame, NightToggle } from '../components/LivePageFrame'
import { LiveStatus } from '../components/LiveStatus'
import { MyBoardCard } from '../components/MyBoardCard'
import { MyPlayersStrip, type MyPlayer } from '../components/MyPlayersStrip'
import { RoundTabs } from '../components/RoundTabs'
import { SectionChips } from '../components/SectionChips'
import { TextSizeMenu } from '../components/TextSizeMenu'
import { TextSizeContext, useTextSizeState } from '../textSize'
import {
  defaultRound, gamesOf, matches, minutesUntil, ownGame, roundStart, sectionNames, shownRounds, type PairingsOrder,
} from '../components/pairingsModel'
import { roundBegan } from '../scoreboardModel'
import type { LiveResponse } from '../api'
import { useAuth } from '@/contexts/auth-context'
import { useLivePoll } from '@/hooks/useLivePoll'
import { useNow } from '@/hooks/useNow'
import { usePageTitle } from '@/hooks/usePageTitle'
import { cn } from '@/lib/utils'
import { formatDate } from '@domain/format/date'

type PhoneView = 'board' | 'pairings'

export function LivePairingsPage() {
  const { id } = useParams<{ id: string }>()
  const poll = useLivePoll(id)
  const { data } = poll
  usePageTitle(data ? `${data.tournament.name}: Pairings` : 'Pairings')

  return (
    <LivePageFrame>
      {(night) => (
        <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
          {poll.error === 'missing' && <Notice title="Tournament not found" />}
          {poll.error === 'failed' && !data && <Notice title="Pairings could not load" body="Check your connection and tap Refresh." onRefresh={poll.refresh} />}
          {!data && !poll.error && <p className="text-muted-foreground" role="status">Loading pairings</p>}
          {data && <PairingsView tournamentId={id ?? data.tournament.id} data={data} checkedAt={poll.checkedAt} onRefresh={poll.refresh} night={night} />}
        </div>
      )}
    </LivePageFrame>
  )
}

function Notice({ title, body, onRefresh }: { title: string; body?: string; onRefresh?: () => void }) {
  return (
    <div className="py-12 text-center">
      <h1 className="text-2xl font-bold text-foreground">{title}</h1>
      {body && <p className="mt-2 text-muted-foreground">{body}</p>}
      {onRefresh && <button type="button" onClick={onRefresh} className="mt-4 min-h-11 rounded-md border border-border px-4 font-medium text-foreground">Refresh</button>}
      <p className="mt-6"><Link to="/tournaments" className="inline-flex min-h-11 items-center underline underline-offset-2">Back to tournaments</Link></p>
    </div>
  )
}

export function PairingsView({ tournamentId, data, checkedAt, onRefresh, night }: {
  tournamentId: string
  data: LiveResponse
  checkedAt: number | null
  onRefresh: () => void
  night: { on: boolean; toggle: () => void }
}) {
  const [params, setParams] = useSearchParams()
  const [now] = useNow(30_000)
  const [size, setSize] = useTextSizeState()
  const { member, registrations } = useAuth()
  const [query, setQuery] = useState('')
  const [matchStep, setMatchStep] = useState({ key: '', index: 0 })
  const [phoneView, setPhoneView] = useState<PhoneView | null>(null)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const rounds = shownRounds(data)
  const roundParam = Number(params.get('round'))
  const round = rounds.includes(roundParam) ? roundParam : defaultRound(data)
  const sections = sectionNames(data, round)
  const sectionParam = params.get('section')
  const section = sectionParam && sections.includes(sectionParam) ? sectionParam : null
  const order: PairingsOrder = params.get('order') === 'name' ? 'name' : 'board'

  const setParam = (key: string, value: string | null, alsoClear?: string) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (value === null) next.delete(key); else next.set(key, value)
      if (alsoClear) next.delete(alsoClear)
      return next
    }, { replace: true })
  }

  const viewerId = member?.id ?? null
  const mine = ownGame(data, round, viewerId)
  const isCurrent = round != null && round === data.tournament.currentRound
  const pinned = mine && isCurrent ? mine : null
  const players: MyPlayer[] = (registrations ?? [])
    .filter((r) => r.tournament_id === tournamentId && r.member_id !== viewerId && r.is_child_entry && !r.withdrawn_at)
    .map((r) => ({ id: r.member_id, name: r.player_name ?? 'Player', game: ownGame(data, round, r.member_id) }))

  const roundGames = gamesOf(data, round, null)
  const chips = sections.map((name) => ({ name, count: new Set(gamesOf(data, round, name).flatMap((g) => [g.whiteId, g.blackId]).filter(Boolean)).size }))
  // Typing searches every section, so a chosen section chip never hides a match.
  const finding = query.trim().length > 0
  const shownSections = section && !finding ? [section] : sections

  const matchIds = shownSections.flatMap((s) => gamesOf(data, round, s).filter((g) => matches(g, query)).map((g) => g.id))
  const openedByMatch = new Set<string>()
  if (query.trim()) {
    for (const s of shownSections) if (gamesOf(data, round, s).some((g) => matches(g, query))) openedByMatch.add(s)
  }

  // The Enter key's position restarts whenever what was typed, the round or the section changes.
  const matchKey = `${query}|${round}|${section}`
  const matchIndex = matchStep.key === matchKey ? matchStep.index : 0
  const activeId = matchIds.length > 0 ? matchIds[matchIndex % matchIds.length] : null
  const nextMatch = () => setMatchStep({ key: matchKey, index: matchIndex + 1 })

  // The first match scrolls into view, and Enter moves to the next.
  useEffect(() => {
    if (!activeId) return
    const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-game-id]')).filter((n) => n.dataset.gameId === activeId)
    // In A to Z a game has a row for each player; the one that matches is the one to show.
    const el = rows.find((n) => n.dataset.match === 'true') ?? rows[0]
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [activeId])

  const toggleSection = (name: string) => setCollapsed((prev) => {
    const next = new Set(prev)
    if (next.has(name)) next.delete(name); else next.add(name)
    return next
  })

  const schedule = data.schedule.find((r) => r.round === round)
  const start = roundStart(data, round)
  // The day is named when the round is not today, so a time tomorrow never reads as tonight's.
  const startDay = schedule?.date && formatDate(schedule.date) !== formatDate(now) ? ` on ${formatDate(schedule.date)}` : ''
  const minutes = schedule ? minutesUntil(schedule.date, schedule.time, now) : null
  const roomNote = pinned ? data.sections.find((s) => s.name === pinned.section)?.roomNote ?? null : null
  const showFind = !pinned
  const phone: PhoneView = phoneView ?? 'board'

  return (
    <TextSizeContext.Provider value={size}>
      <header>
        <Link to={`/tournaments/${tournamentId}`} className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-2 print:hidden">Back to {data.tournament.name}</Link>
        <h1 className="mt-1 font-heading text-3xl font-bold text-foreground">Pairings</h1>
        <p className="text-muted-foreground">{data.tournament.name}</p>
        {data.tournament.currentRound != null && roundGames.length > 0 && isCurrent && (
          <p role="status" className="mt-3 rounded-md border border-gold-ink bg-card px-3 py-2 font-semibold text-foreground print:hidden">
            Round {data.tournament.currentRound} pairings are ready{start ? `. First move${startDay} at ${start}.` : '.'}
          </p>
        )}
        <nav aria-label="More live pages" className="mt-2 flex flex-wrap gap-x-4 print:hidden">
          <Link to={`/tournaments/${tournamentId}/standings`} className="inline-flex min-h-11 items-center underline underline-offset-2">Standings</Link>
          <Link to={`/tournaments/${tournamentId}/tv`} className="inline-flex min-h-11 items-center underline underline-offset-2">Hall TV</Link>
          <Link to={`/tournaments/${tournamentId}/print`} className="inline-flex min-h-11 items-center underline underline-offset-2">Print kit</Link>
        </nav>
      </header>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <LiveStatus checkedAt={checkedAt} onRefresh={onRefresh} version={data.version} />
        <div className="flex items-center gap-2">
          <NightToggle on={night.on} onToggle={night.toggle} />
          <TextSizeMenu size={size} onChange={setSize} />
        </div>
      </div>

      {/* Phones: My board (or Find your board) first, then the pairings. */}
      <div role="group" aria-label="View" className="mt-4 flex gap-2 md:hidden print:hidden">
        {([['board', pinned ? 'My board' : 'Find your board'], ['pairings', 'Pairings']] as const).map(([v, label]) => (
          <button key={v} type="button" aria-pressed={phone === v} onClick={() => setPhoneView(v)}
            className={cn('min-h-11 flex-1 rounded-md border px-3 font-medium', phone === v ? 'border-gold-ink bg-card text-foreground underline decoration-2 underline-offset-4' : 'border-border text-foreground')}>
            {label}
          </button>
        ))}
      </div>

      <div className={cn('mt-4 space-y-4 print:block', phone === 'pairings' && 'hidden md:block')}>
        {pinned && viewerId && (
          <MyBoardCard game={pinned} viewerId={viewerId} startTime={start} roomNote={roomNote} minutesLeft={minutes} checkedAt={checkedAt} now={now} />
        )}
        {players.length > 0 && <MyPlayersStrip players={players} />}
        {showFind && <FindYourBoard query={query} onQuery={setQuery} onNext={nextMatch} showLogin={!viewerId} />}
        {!showFind && (
          <details className="print:hidden">
            <summary className="min-h-11 cursor-pointer py-2 font-medium text-foreground">Find another board</summary>
            <FindYourBoard query={query} onQuery={setQuery} onNext={nextMatch} showLogin={false} />
          </details>
        )}
      </div>

      {/* On a phone, typing in the find box brings the pairings up under it, so a match is on screen. */}
      <div className={cn('mt-6 space-y-3 print:block', phone === 'board' && !finding && 'hidden md:block')}>
        <RoundTabs rounds={rounds} current={round} onChange={(r) => setParam('round', String(r), 'section')} />
        <SectionChips sections={chips} current={section} onChange={(s) => setParam('section', s)} />
        <div role="group" aria-label="Order" className="flex gap-2 print:hidden">
          {([['board', 'By board'], ['name', 'A to Z']] as const).map(([o, label]) => (
            <button key={o} type="button" aria-pressed={order === o} onClick={() => setParam('order', o === 'board' ? null : o)}
              className={cn('min-h-11 rounded-md border px-3 text-sm font-medium text-foreground', order === o ? 'border-gold-ink bg-card underline decoration-2 underline-offset-4' : 'border-border')}>
              {label}
            </button>
          ))}
        </div>
        {rounds.length === 0 && <p className="py-8 text-center text-muted-foreground">No pairings published yet. Check back once the director posts a round.</p>}
        {shownSections.map((name) => (
          <PairingsList
            key={name}
            name={name}
            games={gamesOf(data, round, name)}
            order={order}
            query={query}
            open={openedByMatch.has(name) || !collapsed.has(name)}
            onToggle={() => toggleSection(name)}
            roomNote={data.sections.find((s) => s.name === name)?.roomNote ?? null}
            viewerId={viewerId}
            activeId={activeId}
            started={isCurrent && data.tournament.liveState !== 'finished' && roundBegan(schedule, now)}
          />
        ))}
      </div>
    </TextSizeContext.Provider>
  )
}
