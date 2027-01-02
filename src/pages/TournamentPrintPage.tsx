// src/pages/TournamentPrintPage.tsx
//
// Printable sheets for the venue wall:
//   ?what=pairings&section=Open&round=3  — pairings by board
//   ?what=alpha&section=Open&round=3     — alphabetical "find your board"
//   ?what=standings&section=Open         — standings with tiebreaks
//   ?what=crosstable&section=Open        — crosstable (plus prize winners once finished)
//   section=all (the default with several sections) prints every section,
//   each on its own page; the alphabetical list covers them all at once.
// With scanner2 on (WS15 part 8), two more:
//   ?what=scoresheets&section=Open&round=3 — an LCA scoresheet for each player
//                                            of each board, the header typed
//   ?what=blank                            — a blank LCA scoresheet
// Plain black on white, no site header or footer when printed.
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { StandingsTable } from '@/areas/live/components/StandingsTable'
import { Crosstable } from '@/areas/live/components/Crosstable'
import { PrizeWinners } from '@/areas/events/components/PrizeWinners'
import { EventScoresheets } from '@/areas/scanner/components/EventScoresheets'
import { KitPageStyle } from '@/areas/scanner/components/KitPage'
import { getTournament, type ApiPrizeAward, type ApiStanding, type ApiTournamentDetail, type ApiTournamentPairing } from '@/lib/api'
import { usePageTitle } from '@/hooks/usePageTitle'
import { FEATURES } from '@/lib/features'
import { formatScore } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PrintKit } from '@/areas/live/components/PrintKit'
import { useManagesLiveEvent } from '@/hooks/useManagesLiveEvent'
import type { SheetName } from '@/areas/live/components/printKitModel'
import { useLivePoll } from '@/hooks/useLivePoll'
import { AuthContext, useAuth } from '@/contexts/auth-context'
import { loadPrintCopy, savePrintCopy } from '@/areas/workspace/printCopy'
import { formatTime } from '@domain/format'
import { useSiteEventSetting } from '@/lib/siteSettings'

type What = 'pairings' | 'alpha' | 'standings' | 'crosstable' | 'scoresheets' | 'blank'

const pts = (result: string, side: 'w' | 'b'): number => {
  if (result === '1/2-1/2') return 0.5
  if (result === 'bye') return side === 'w' ? 1 : 0
  if (result === 'bye-half') return side === 'w' ? 0.5 : 0
  if (result.startsWith('1-0')) return side === 'w' ? 1 : 0
  if (result.startsWith('0-1')) return side === 'w' ? 0 : 1
  return 0
}
// The score going into the round. Under the new look it is formatScore's, the
// one writer of scores. Today's own formatter, kept with newLook off, writes ½
// for a half but misprints a half score of 10 or more whose whole part ends in
// 0: its last replace also takes the 0 of the 10, so 10.5 prints as 1½, 20.5
// as 2½ and 100.5 as 10½ (REDESIGN_STATUS.md, Follow-ups, step 27).
const fmt = (n: number) => (FEATURES.newLook ? formatScore(n) : n % 1 === 0 ? String(n) : n.toFixed(1).replace('.5', '½').replace('0½', '½'))

/** Today's print page, which the kit replaces once newLive is on. */
function TodaysPrintPage({ offlineCopy }: { offlineCopy: boolean }) {
  const { id } = useParams<{ id: string }>()
  const [params, setParams] = useSearchParams()
  const [tournament, setTournament] = useState<ApiTournamentDetail | null>(null)
  const [pairings, setPairings] = useState<ApiTournamentPairing[]>([])
  const [standings, setStandings] = useState<ApiStanding[]>([])
  const [prizes, setPrizes] = useState<ApiPrizeAward[]>([])
  const [error, setError] = useState<string | null>(null)
  // With consoleOutbox on, the page keeps what it loads on this device and opens that copy when the load fails.
  const authed = useContext(AuthContext)
  const keepFor = FEATURES.consoleOutbox || offlineCopy ? (authed?.member?.id ?? 'public') : null
  const [copyAt, setCopyAt] = useState<string | null>(null)
  usePageTitle(tournament ? `Print · ${tournament.name}` : 'Print')

  useEffect(() => {
    if (!id) return
    const show = (d: Awaited<ReturnType<typeof getTournament>>) => { setTournament(d.tournament); setPairings(d.pairings ?? []); setStandings(d.standings ?? []); setPrizes(d.prizes ?? []) }
    getTournament(id)
      .then((d) => {
        show(d)
        if (keepFor) void savePrintCopy('public', keepFor, id, { ...d, myRegistration: undefined })
      })
      .catch(async (e) => {
        const held = keepFor ? await loadPrintCopy<Awaited<ReturnType<typeof getTournament>>>('public', keepFor, id) : null
        if (held) { show(held.data); setCopyAt(held.savedAt) } else setError(e instanceof Error ? e.message : 'Failed to load')
      })
  }, [id, keepFor])

  if (error) return <p className="mx-auto max-w-3xl px-4 sm:px-6 py-12 text-destructive">{error}</p>
  if (!tournament) return <p className="mx-auto max-w-3xl px-4 sm:px-6 py-12 text-muted-foreground">Loading…</p>

  const sections = tournament.sections.map((s) => s.name)
  const what = (params.get('what') as What) || 'pairings'
  const wanted = params.get('section')
  // 'all' prints every section, each starting on its own page.
  const all = sections.length > 1 && (wanted === 'all' || wanted === null)
  const section = wanted && sections.includes(wanted) ? wanted : sections[0]
  const printed = all ? sections : [section]
  const rounds = [...new Set(pairings.filter((p) => printed.includes(p.section)).map((p) => p.round))].sort((a, b) => a - b)
  const round = Number(params.get('round')) || rounds[rounds.length - 1] || 1
  // The scanner's scoresheets (scanner2): any other value of what is today's page.
  const kit = FEATURES.scanner2 && (what === 'scoresheets' || what === 'blank')
  // Scoresheets can be chosen for the round after the last one paired too, which says to print once it is published.
  const nextRound = (rounds[rounds.length - 1] ?? 0) + 1
  const sheetRounds = nextRound <= Math.max(tournament.rounds, 1) && !rounds.includes(nextRound) ? [...rounds, nextRound] : rounds
  const set = (k: string, v: string) => { const next = new URLSearchParams(params); next.set(k, v); setParams(next, { replace: true }) }

  // Score going into the round, for the pairing sheet. A round past the advertised number is a playoff and adds nothing.
  const scoreBefore = new Map<string, number>()
  for (const p of pairings) {
    if (!printed.includes(p.section) || p.round >= round || p.round > tournament.rounds) continue
    if (p.white_member_id) scoreBefore.set(p.white_member_id, (scoreBefore.get(p.white_member_id) ?? 0) + pts(p.result, 'w'))
    if (p.black_member_id) scoreBefore.set(p.black_member_id, (scoreBefore.get(p.black_member_id) ?? 0) + pts(p.result, 'b'))
  }
  const boardsIn = (sec: string) => pairings.filter((p) => p.section === sec && p.round === round).sort((a, b) => a.board - b.board)
  // One alphabetical list across everything printed: players find their name, then the section and board.
  const alpha = printed.flatMap((sec) => boardsIn(sec).flatMap((p) => {
    const rows = [{ name: p.white_name ?? '', section: sec, board: p.board, color: p.black_member_id ? 'White' : 'Bye', opponent: p.black_name ?? '' }]
    if (p.black_member_id) rows.push({ name: p.black_name ?? '', section: sec, board: p.board, color: 'Black', opponent: p.white_name ?? '' })
    return rows
  })).sort((a, b) => a.name.localeCompare(b.name))

  const label = all ? 'All sections' : section
  const title = kit
    ? (what === 'blank' ? 'Blank scoresheets' : `${label}: Round ${round} scoresheets`)
    : what === 'standings' || what === 'crosstable'
    ? `${label}: ${what === 'crosstable' ? 'Crosstable' : 'Standings'}${rounds.length ? ` after round ${rounds[rounds.length - 1]}` : ''}`
    : `${label}: Round ${round} pairings${what === 'alpha' ? ' (alphabetical)' : ''}`

  const pairingSheet = (sec: string) => {
    const boards = boardsIn(sec)
    if (boards.length === 0) return <p>Round {round} hasn't been paired{all ? ` in ${sec}` : ''} yet.</p>
    return (
      <table className="w-full border-collapse text-[15px]">
        <thead>
          <tr className="border-b-2 border-black text-left">
            <th className="w-12 py-1.5 pr-2">Bd</th>
            <th className="py-1.5 pr-2">White</th>
            <th className="w-20 py-1.5 text-center">Result</th>
            <th className="py-1.5 pl-2">Black</th>
          </tr>
        </thead>
        <tbody>
          {boards.map((p) => (
            <tr key={p.id} className="border-b border-gray-300">
              <td className="py-1.5 pr-2 font-bold tabular-nums">{p.board}</td>
              <td className="py-1.5 pr-2">
                {p.white_name} <span className="text-quiet-600">({p.white_rating ?? 'unr'}) {fmt(scoreBefore.get(p.white_member_id ?? '') ?? 0)}</span>
              </td>
              <td className="py-1.5 text-center">{p.black_member_id ? (p.result === 'pending' ? '' : p.result.replace('1/2-1/2', '½-½')) : ''}</td>
              <td className={cn('py-1.5 pl-2', !p.black_member_id && 'italic')}>
                {p.black_member_id
                  ? <>{p.black_name} <span className="text-quiet-600">({p.black_rating ?? 'unr'}) {fmt(scoreBefore.get(p.black_member_id) ?? 0)}</span></>
                  : p.result === 'bye-half' ? 'Half-point bye' : p.result === '0-0 F' ? 'Zero-point bye' : 'Bye'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 print:max-w-none print:px-0 print:py-0 print:text-black">
      {copyAt && <p role="status" className="mb-4 rounded-md border bg-muted p-3 text-sm print:hidden">Offline copy from {formatTime(copyAt)}. These sheets are from the last time this device reached the server.</p>}
      {!tournament.is_visible && (
        <p className="mb-4 rounded-md border border-warn-300 bg-warn-50 px-3 py-2 text-sm text-warn-900 print:hidden">
          Preview: this event is hidden from the public. Printing works as normal.
        </p>
      )}
      <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <Button asChild variant="outline" size="sm" className="min-h-11">
          <Link to={`/tournaments/${id}/pairings`}><ArrowLeft className="size-4" /> Back</Link>
        </Button>
        <select aria-label="What to print" className="min-h-11 rounded-md border bg-background px-2.5 py-1.5 text-sm" value={what} onChange={(e) => set('what', e.target.value)}>
          <option value="pairings">Pairings by board</option>
          <option value="alpha">Pairings alphabetical</option>
          <option value="standings">Standings</option>
          <option value="crosstable">Crosstable</option>
          {FEATURES.scanner2 && <option value="scoresheets">Scoresheets</option>}
          {FEATURES.scanner2 && <option value="blank">Blank scoresheets</option>}
        </select>
        {sections.length > 1 && (
          <select aria-label="Section" className="min-h-11 rounded-md border bg-background px-2.5 py-1.5 text-sm" value={all ? 'all' : section} onChange={(e) => set('section', e.target.value)}>
            <option value="all">All sections</option>
            {sections.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
        {kit && what === 'scoresheets' && (
          <select aria-label="Round" className="min-h-11 rounded-md border bg-background px-2.5 py-1.5 text-sm" value={round} onChange={(e) => set('round', e.target.value)}>
            {sheetRounds.map((r) => <option key={r} value={r}>Round {r}</option>)}
          </select>
        )}
        {(what === 'pairings' || what === 'alpha') && rounds.length > 0 && (
          <select aria-label="Round" className="min-h-11 rounded-md border bg-background px-2.5 py-1.5 text-sm" value={round} onChange={(e) => set('round', e.target.value)}>
            {rounds.map((r) => <option key={r} value={r}>Round {r}</option>)}
          </select>
        )}
        <Button type="button" size="sm" className="ml-auto min-h-11" onClick={() => window.print()}>
          <Printer className="size-4" /> Print
        </Button>
      </div>

      {/* The scoresheets carry their own head, so the page's heading stays off the paper. */}
      <header className={kit ? 'mb-4 border-b-2 border-black pb-2 print:hidden' : 'mb-4 border-b-2 border-black pb-2'}>
        <p className="text-sm">{tournament.name}</p>
        <h1 className="text-2xl font-bold">{title}</h1>
      </header>

      {kit && (
        <>
          <KitPageStyle />
          <EventScoresheets event={tournament} pairings={pairings} sections={printed} round={round} blank={what === 'blank'} />
        </>
      )}

      {what === 'alpha' && (
        alpha.length === 0 ? <p>This round hasn't been paired yet.</p> : (
          <table className="w-full border-collapse text-[15px]">
            <thead>
              <tr className="border-b-2 border-black text-left">
                <th className="py-1.5 pr-2">Player</th>
                {all && <th className="py-1.5 pr-2">Section</th>}
                <th className="w-16 py-1.5 text-center">Board</th>
                <th className="w-20 py-1.5">Color</th>
                <th className="py-1.5">Opponent</th>
              </tr>
            </thead>
            <tbody>
              {alpha.map((r) => (
                <tr key={`${r.section}-${r.name}-${r.board}-${r.color}`} className="border-b border-gray-300">
                  <td className="py-1.5 pr-2 font-medium">{r.name}</td>
                  {all && <td className="py-1.5 pr-2">{r.section}</td>}
                  <td className="py-1.5 text-center font-bold tabular-nums">{r.color === 'Bye' ? 'None' : r.board}</td>
                  <td className="py-1.5">{r.color}</td>
                  <td className="py-1.5">{r.opponent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      )}

      {what !== 'alpha' && !kit && printed.map((sec, i) => (
        <section key={sec} className={cn(all && i > 0 && 'mt-10 print:mt-0 print:break-before-page')}>
          {all && <h2 className="mb-2 border-b border-black pb-1 text-lg font-bold">{sec}</h2>}
          {what === 'standings' && <StandingsTable standings={standings} sectionName={sec} showHeading={false} />}
          {what === 'crosstable' && (
            <>
              <Crosstable standings={standings} pairings={pairings} sectionName={sec} rounds={tournament.rounds} showHeading={false} />
              <PrizeWinners prizes={prizes} standings={standings} sectionName={sec} />
            </>
          )}
          {what === 'pairings' && pairingSheet(sec)}
        </section>
      ))}
    </div>
  )
}

// ── The print and QR kit (WS07, newLive) ───────────────────────────────────

const SHEET_LABELS: Array<[SheetName, string]> = [
  ['poster', 'Hall poster'],
  ['board', 'Pairings by board'],
  ['alpha', 'Pairings alphabetical'],
  ['standings', 'Standings'],
  ['wall', 'Wall chart'],
  ['final', 'Final report'],
  ['checklist', 'Rating report checklist'],
]

function PrintKitPage({ offlineCopy }: { offlineCopy: boolean }) {
  const { id } = useParams<{ id: string }>()
  const [params, setParams] = useSearchParams()
  const { member: kitMember } = useAuth()
  const { data, error, copyAt } = useLivePoll(id, 10 * 60_000, FEATURES.consoleOutbox || offlineCopy ? { userId: kitMember?.id ?? 'public' } : undefined)
  const manager = useManagesLiveEvent(id)
  const [menu, setMenu] = useState(false)
  // The Print Round N set button asks for the set, then prints once the set is on the page.
  const printAsked = useRef(false)
  const showingSet = params.get('what') === 'set' && !!data
  useEffect(() => {
    if (!printAsked.current || !showingSet) return
    printAsked.current = false
    window.print()
  }, [showingSet])
  usePageTitle(data ? `Print · ${data.tournament.name}` : 'Print')

  const names = useMemo(() => data?.sections.map((s) => s.name) ?? [], [data])
  const rounds = useMemo(() => [...new Set(data?.games.map((g) => g.round) ?? [])].sort((a, b) => a - b), [data])

  if (error) return <p className="mx-auto max-w-3xl px-4 sm:px-6 py-12 text-destructive">The sheets could not be loaded.</p>
  if (!data || !id) return <p className="mx-auto max-w-3xl px-4 sm:px-6 py-12 text-muted-foreground">Loading…</p>

  const wantedSheet = params.get('what')
  const allowed = SHEET_LABELS.filter(([name]) => (name !== 'checklist' && name !== 'final') || manager)
  const sheet: SheetName | 'set' = wantedSheet === 'set' ? 'set' : (allowed.find(([name]) => name === wantedSheet)?.[0] ?? 'board')
  const wantedSection = params.get('section')
  const section = wantedSection === 'all' || (wantedSection && names.includes(wantedSection)) ? wantedSection : 'all'
  const round = Number(params.get('round')) || data.tournament.currentRound || rounds[rounds.length - 1] || 1
  const set = (k: string, v: string) => { const next = new URLSearchParams(params); next.set(k, v); setParams(next, { replace: true }) }
  const kit = { data, section: section ?? 'all', round, manager, phoneUrl: `${window.location.origin}/tournaments/${id}/pairings` }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 print:max-w-none print:px-0 print:py-0 print:text-black">
      <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <Button asChild variant="outline" size="sm" className="min-h-11">
          <Link to={`/tournaments/${id}/pairings`}><ArrowLeft className="size-4" /> Back</Link>
        </Button>
        {names.length > 1 && (
          <select aria-label="Section" className="min-h-11 rounded-md border bg-background px-2.5 py-1.5 text-sm" value={section ?? 'all'} onChange={(e) => set('section', e.target.value)}>
            <option value="all">All sections</option>
            {names.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
        {rounds.length > 0 && (
          <select aria-label="Round" className="min-h-11 rounded-md border bg-background px-2.5 py-1.5 text-sm" value={round} onChange={(e) => set('round', e.target.value)}>
            {rounds.map((r) => <option key={r} value={r}>Round {r}</option>)}
          </select>
        )}
        <div className="relative">
          <Button type="button" variant="outline" size="sm" className="min-h-11" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>Download</Button>
          {menu && (
            <ul className="absolute left-0 z-30 mt-1 min-w-56 rounded-md border bg-card p-1 shadow-lg">
              {allowed.map(([name, label]) => (
                <li key={name}>
                  <button type="button" className="flex min-h-11 w-full items-center rounded px-3 text-left text-sm hover:bg-muted" aria-current={sheet === name ? 'true' : undefined} onClick={() => { set('what', name); setMenu(false) }}>{label}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Button type="button" size="sm" className="ml-auto min-h-11" onClick={() => { if (showingSet) window.print(); else { printAsked.current = true; set('what', 'set') } }}>
          <Printer className="size-4" /> Print Round {round} set
        </Button>
      </div>

      {copyAt && <p role="status" className="mb-4 rounded-md border bg-muted p-3 text-sm print:hidden">Offline copy from {formatTime(copyAt)}. These sheets are from the last time this device reached the server.</p>}
      {sheet === 'set' ? (
        <>
          <PrintKit {...kit} sheet="poster" />
          <PrintKit {...kit} sheet="alpha" />
          <PrintKit {...kit} sheet="board" />
        </>
      ) : <PrintKit {...kit} sheet={sheet} />}
    </div>
  )
}

/** `offlineCopy` turns the offline copy on for the accessibility test build's fixture route; the site's own route leaves it to consoleOutbox. */
export function TournamentPrintPage({ offlineCopy = false }: { offlineCopy?: boolean } = {}) {
  const { id } = useParams()
  return useSiteEventSetting('live', id ?? null) ? <PrintKitPage offlineCopy={offlineCopy} /> : <TodaysPrintPage offlineCopy={offlineCopy} />
}
