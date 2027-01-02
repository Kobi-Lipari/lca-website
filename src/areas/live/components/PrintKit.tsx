// src/areas/live/components/PrintKit.tsx
//
// The sheets of the print and QR kit (WS07), drawn from the live answer: the
// hall poster, pairings alphabetical and by board, standings, the wall chart,
// the one-page final report and, for the people who run the event, the
// rating report checklist. Paper always takes the base light look; every
// score is written with formatScore (10½, never 1½); White and Black are
// marked by shape (a ring and a disc) as well as by word; every sheet is
// black on white and fits Letter. An event a member created says so on every
// sheet and carries no LCA logo, name block or rook mark, its QR codes
// included.
import type { ReactNode } from 'react'
import type { LiveGame, LiveResponse, LiveStanding } from '../api'
import { QrCode } from './QrCode'
import { orderLine, sheetTitle } from './printSheetTitle'
import { lastPlayedRound, organizedByLine, scoresBefore, type MemberEventLine, type SheetName } from './printKitModel'
import { playoffNote } from '../standingsModel'
import { LcaLogo } from '@/components/LcaLogo'
import { formatDate, formatScore, formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface PrintKitProps {
  data: LiveResponse
  sheet: SheetName
  /** One section's name, or 'all' for every section, each on its own page. */
  section: string
  round: number
  /** Only for the people who manage the event: the checklist. */
  manager: boolean
  memberEvent?: MemberEventLine | null
  /** The phone view's address, which every QR code opens. */
  phoneUrl: string
}

const resultWords = (g: LiveGame) => (g.result === 'pending' || !g.blackId ? '' : g.result.replace('1/2-1/2', '½-½'))
const rated = (r: number | null) => (r == null ? 'unr' : String(r))

function Sheet({ data, title, order, memberEvent, brand, children, foot }: {
  data: LiveResponse
  title: string
  order?: string
  memberEvent?: MemberEventLine | null
  /** The official logo and name block: hall poster and final report of an LCA event only. */
  brand?: boolean
  children: ReactNode
  foot?: ReactNode
}) {
  const t = data.tournament
  const dates = t.endDate && t.endDate !== t.date ? `${formatDate(t.date, { year: true })} to ${formatDate(t.endDate, { year: true })}` : formatDate(t.date, { year: true })
  return (
    <article className="print-sheet mx-auto mb-10 max-w-[8in] p-6 text-black print:mb-0 print:max-w-none print:break-after-page print:p-0" data-sheet={title} style={{ backgroundColor: 'white' }}>
      <header className="mb-3 flex items-center gap-3 border-b-2 border-black pb-2">
        {brand && !memberEvent && <LcaLogo width={56} height={56} alt="Louisiana Chess Association" />}
        <div>
          {brand && !memberEvent && <p className="text-sm font-semibold">Louisiana Chess Association</p>}
          <p className="text-base">{t.name} · {dates}</p>
        </div>
      </header>
      {memberEvent && <p className="mb-2 text-sm font-semibold">{organizedByLine(memberEvent)}</p>}
      <h1 className="text-[28px] leading-tight font-bold">{title}</h1>
      {order && <p className="mb-3 text-sm">{order}</p>}
      {children}
      {foot && <p className="mt-4 border-t border-black pt-2 text-sm">{foot}</p>}
    </article>
  )
}

const ColorKey = () => (
  <p className="mb-2 text-sm">
    <span aria-hidden="true">○ </span>White <span aria-hidden="true">● </span>Black. Pts: points going into the round.
  </p>
)

function roundStart(data: LiveResponse, round: number): string {
  const r = data.schedule.find((s) => s.round === round)
  if (!r || (!r.date && !r.time)) return ''
  return `Round ${round} starts ${[r.date ? formatDate(r.date) : '', r.time ? formatTime(r.time) : ''].filter(Boolean).join(' at ')}.`
}

function BoardTable({ games, scores }: { games: readonly LiveGame[]; scores: Map<string, number> }) {
  return (
    <table className="w-full border-collapse text-[15px]">
      <thead>
        <tr className="border-b-2 border-black text-left">
          <th scope="col" className="w-12 py-1.5 pr-2">Board</th>
          <th scope="col" className="py-1.5 pr-2"><span aria-hidden="true">○ </span>White</th>
          <th scope="col" className="w-20 py-1.5 text-center">Result</th>
          <th scope="col" className="py-1.5 pl-2"><span aria-hidden="true">● </span>Black</th>
        </tr>
      </thead>
      <tbody>
        {[...games].sort((a, b) => a.board - b.board).map((g) => (
          <tr key={g.id} className="border-b border-field">
            <th scope="row" className="py-1.5 pr-2 text-left font-bold tabular-nums">{g.board}</th>
            <td className="py-1.5 pr-2">{g.whiteName} <span>({rated(g.whiteRating)}) {formatScore(scores.get(g.whiteId ?? '') ?? 0)}</span></td>
            <td className="py-1.5 text-center">{resultWords(g)}</td>
            <td className={cn('py-1.5 pl-2', !g.blackId && 'italic')}>
              {g.blackId ? <>{g.blackName} <span>({rated(g.blackRating)}) {formatScore(scores.get(g.blackId) ?? 0)}</span></> : g.result === 'bye-half' ? 'H · requested bye, ½ point' : g.result === '0-0 F' ? 'U · not paired' : 'B · pairing bye, 1 point'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function AlphaTable({ games, scores, showSection }: { games: readonly (LiveGame)[]; scores: Map<string, number>; showSection: boolean }) {
  const rows = games.flatMap((g) => {
    const byeWords = g.result === 'bye-half' ? 'H · requested bye, ½ point' : g.result === 'bye' ? 'B · pairing bye, 1 point' : 'U · not paired'
    const list = [{ key: `${g.id}w`, name: g.whiteName ?? '', section: g.section, board: g.board, color: g.blackId ? 'White' : 'Bye', opponent: g.blackId ? g.blackName ?? '' : byeWords, pts: scores.get(g.whiteId ?? '') ?? 0 }]
    if (g.blackId) list.push({ key: `${g.id}b`, name: g.blackName ?? '', section: g.section, board: g.board, color: 'Black', opponent: g.whiteName ?? '', pts: scores.get(g.blackId) ?? 0 })
    return list
  }).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <table className="w-full border-collapse text-[15px]">
      <thead>
        <tr className="border-b-2 border-black text-left">
          <th scope="col" className="py-1.5 pr-2">Player</th>
          {showSection && <th scope="col" className="py-1.5 pr-2">Section</th>}
          <th scope="col" className="w-16 py-1.5 text-center">Board</th>
          <th scope="col" className="w-24 py-1.5">Color</th>
          <th scope="col" className="py-1.5 pr-2">Opponent</th>
          <th scope="col" className="w-12 py-1.5 text-right">Pts</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-b border-field">
            <th scope="row" className="py-1.5 pr-2 text-left font-medium">{r.name}</th>
            {showSection && <td className="py-1.5 pr-2">{r.section}</td>}
            <td className="py-1.5 text-center font-bold tabular-nums">{r.color === 'Bye' ? 'None' : r.board}</td>
            <td className="py-1.5">{r.color === 'White' ? '○ White' : r.color === 'Black' ? '● Black' : 'No color'}</td>
            <td className="py-1.5 pr-2">{r.opponent}</td>
            <td className="py-1.5 text-right tabular-nums">{formatScore(r.pts)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function StandingsSheetTable({ rows }: { rows: readonly LiveStanding[] }) {
  return (
    <table className="w-full border-collapse text-[15px]">
      <thead>
        <tr className="border-b-2 border-black text-left">
          <th scope="col" className="w-14 py-1.5 pr-2">Place</th>
          <th scope="col" className="py-1.5 pr-2">Player</th>
          <th scope="col" className="w-16 py-1.5 text-right">Rating</th>
          <th scope="col" className="w-16 py-1.5 text-right">Points</th>
          <th scope="col" className="w-24 py-1.5 text-right">Modified Median</th>
          <th scope="col" className="w-20 py-1.5 text-right">Solkoff</th>
          <th scope="col" className="w-24 py-1.5 text-right">Cumulative</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => (
          <tr key={s.member_id} className="border-b border-field">
            <td className="py-1.5 pr-2 tabular-nums">{s.placeLabel}</td>
            <th scope="row" className="py-1.5 pr-2 text-left font-medium">{s.full_name}</th>
            <td className="py-1.5 text-right tabular-nums">{s.rating ?? 'unr'}</td>
            <td className="py-1.5 text-right font-bold tabular-nums">{formatScore(s.score)}</td>
            <td className="py-1.5 text-right tabular-nums">{formatScore(s.tiebreaks.modifiedMedian)}</td>
            <td className="py-1.5 text-right tabular-nums">{formatScore(s.tiebreaks.solkoff)}</td>
            <td className="py-1.5 text-right tabular-nums">{formatScore(s.tiebreaks.cumulative)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** One cell of the wall chart: the result letter, the colour as a ring or a disc, and the opponent's place. */
function wallCell(g: LiveGame | undefined, me: string, place: Map<string, number>, round: number, lastRound: number): string {
  if (!g) return round > lastRound ? '' : 'U'
  const white = g.whiteId === me
  const oppId = white ? g.blackId : g.whiteId
  if (!oppId) return g.result === 'bye-half' ? 'H' : g.result === 'bye' ? 'B' : 'U'
  const opp = place.get(oppId)
  const mark = white ? '○' : '●'
  if (g.result === 'pending') return `${mark}${opp ?? ''}`
  const iWon = (white && g.result.startsWith('1-0')) || (!white && g.result.startsWith('0-1'))
  const forfeit = g.result.endsWith('F')
  const letter = g.result === '1/2-1/2' ? 'D' : forfeit ? (iWon ? 'X' : 'F') : iWon ? 'W' : 'L'
  return `${letter} ${mark} ${opp ?? ''}`
}

function WallChart({ rows, games, rounds }: { rows: readonly LiveStanding[]; games: readonly LiveGame[]; rounds: number }) {
  const place = new Map(rows.map((s, i) => [s.member_id, i + 1]))
  const lastRound = games.reduce((n, g) => (g.round > n ? g.round : n), 0)
  const cols = Array.from({ length: rounds }, (_, i) => i + 1)
  return (
    <table className="w-full border-collapse text-[13px]">
      <thead>
        <tr className="border-b-2 border-black text-left">
          <th scope="col" className="w-8 py-1 pr-1">No.</th>
          <th scope="col" className="py-1 pr-2">Player</th>
          <th scope="col" className="w-10 py-1 text-right">Rating</th>
          {cols.map((r) => <th key={r} scope="col" className="py-1 text-center">Round {r}</th>)}
          <th scope="col" className="w-12 py-1 text-right">Points</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s, i) => (
          <tr key={s.member_id} className="border-b border-field">
            <td className="py-1 pr-1 tabular-nums">{i + 1}</td>
            <th scope="row" className="py-1 pr-2 text-left font-medium">{s.full_name}</th>
            <td className="py-1 text-right tabular-nums">{s.rating ?? 'unr'}</td>
            {cols.map((r) => (
              <td key={r} className="py-1 text-center font-mono whitespace-nowrap">
                {wallCell(games.find((g) => g.round === r && (g.whiteId === s.member_id || g.blackId === s.member_id)), s.member_id, place, r, lastRound)}
              </td>
            ))}
            <td className="py-1 text-right font-bold tabular-nums">{formatScore(s.score)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function PrintKit({ data, sheet, section, round, manager, memberEvent, phoneUrl }: PrintKitProps) {
  const names = data.sections.map((s) => s.name)
  const printed = section === 'all' ? names : [section]
  const centerMark = !memberEvent
  const final = data.tournament.liveState === 'finished' || data.tournament.status === 'completed'
  const played = lastPlayedRound(data.games) || round
  const standingsOf = (sec: string) => data.standings.filter((s) => s.section === sec).sort((a, b) => a.place - b.place || a.full_name.localeCompare(b.full_name))
  const gamesOf = (sec: string, r: number) => data.games.filter((g) => g.section === sec && g.round === r)
  const shortLink = phoneUrl.replace(/^https?:\/\//, '')

  if (sheet === 'poster') {
    return (
      <Sheet data={data} title="Pairings and results on your phone" memberEvent={memberEvent} brand>
        <div className="flex flex-col items-center gap-4 py-10 text-center">
          <QrCode value={phoneUrl} label="QR code for the pairings on your phone" size={360} centerMark={centerMark} />
          <p className="text-[32px] font-bold">Scan to find your board</p>
          <p className="text-2xl">{shortLink}</p>
        </div>
      </Sheet>
    )
  }

  if (sheet === 'alpha') {
    const games = printed.flatMap((s) => gamesOf(s, round))
    const scores = scoresBefore(data.games, round, data.tournament.rounds)
    return (
      <Sheet data={data} title={sheetTitle({ kind: 'pairings', section: section === 'all' ? 'All sections' : section, round })} order={orderLine('alphabetical')} memberEvent={memberEvent}>
        <p className="mb-2 text-sm">{roundStart(data, round)}</p>
        <ColorKey />
        {games.length === 0 ? <p>Round {round} has not been paired yet.</p> : <AlphaTable games={games} scores={scores} showSection={printed.length > 1} />}
        <div className="mt-4 flex items-center gap-3 text-sm"><QrCode value={phoneUrl} label="QR code for the pairings on your phone" size={90} centerMark={centerMark} /><span>{shortLink}</span></div>
      </Sheet>
    )
  }

  if (sheet === 'board') {
    const scores = scoresBefore(data.games, round, data.tournament.rounds)
    return (
      <>
        {printed.map((sec) => {
          const games = gamesOf(sec, round)
          return (
            <Sheet key={sec} data={data} title={sheetTitle({ kind: 'pairings', section: sec, round })} order={orderLine('board')} memberEvent={memberEvent}
              foot="A result reported on a phone counts only once the TD confirms it.">
              <p className="mb-2 text-sm">{roundStart(data, round)}</p>
              <ColorKey />
              {games.length === 0 ? <p>Round {round} has not been paired yet.</p> : <BoardTable games={games} scores={scores} />}
              <div className="mt-4 flex items-center gap-3 text-sm"><QrCode value={phoneUrl} label="QR code for the pairings on your phone" size={90} centerMark={centerMark} /><span>{shortLink}</span></div>
            </Sheet>
          )
        })}
      </>
    )
  }

  if (sheet === 'standings' || sheet === 'wall') {
    return (
      <>
        {printed.map((sec) => {
          const rows = standingsOf(sec)
          return (
            <Sheet key={sec} data={data} title={sheetTitle({ kind: sheet === 'wall' ? 'wallChart' : 'standings', section: sec, round: played, final })} memberEvent={memberEvent}>
              {sheet === 'wall'
                ? <><ColorKey /><WallChart rows={rows} games={data.games.filter((g) => g.section === sec)} rounds={data.tournament.rounds} /></>
                : <StandingsSheetTable rows={rows} />}
              {playoffNote(rows) && <p className="mt-3 text-sm">{playoffNote(rows)}</p>}
            </Sheet>
          )
        })}
      </>
    )
  }

  if (sheet === 'final') {
    // The one-page final report is for the people who manage the event.
    if (!manager) return null
    return (
      <Sheet data={data} title={`Final report · ${data.tournament.name}`} memberEvent={memberEvent} brand>
        {names.map((sec) => {
          const rows = standingsOf(sec)
          return (
            <section key={sec} className="mb-4">
              <h2 className="text-lg font-bold">{sec}: {rows.length} players</h2>
              <ol className="text-[15px]">
                {rows.slice(0, 3).map((s) => <li key={s.member_id}>{s.placeLabel}. {s.full_name} · {formatScore(s.score)}</li>)}
              </ol>
            </section>
          )
        })}
      </Sheet>
    )
  }

  if (!manager) return null
  return (
    <Sheet data={data} title="US Chess rating report checklist" memberEvent={memberEvent}>
      <dl className="mb-3 text-[15px]">
        <div className="flex gap-2"><dt className="font-semibold">Event:</dt><dd>{data.tournament.name}</dd></div>
        <div className="flex gap-2"><dt className="font-semibold">Place:</dt><dd>{data.tournament.location}</dd></div>
        <div className="flex gap-2"><dt className="font-semibold">Rounds:</dt><dd>{data.tournament.rounds}</dd></div>
        {data.tournament.timeControl && <div className="flex gap-2"><dt className="font-semibold">Time control:</dt><dd>{data.tournament.timeControl}</dd></div>}
        {data.sections.map((s) => <div key={s.id} className="flex gap-2"><dt className="font-semibold">Section {s.name}:</dt><dd>{s.players} players</dd></div>)}
      </dl>
      <ul className="space-y-2 text-[15px]">
        {['Every result is entered and confirmed.', 'Each player has a US Chess ID, or is marked unrated.', 'Section names, rounds and the time control match the event.', 'The report files are made and saved.', 'The report is submitted to US Chess.'].map((line) => (
          <li key={line} className="flex gap-2"><span aria-hidden="true">☐</span><span>{line}</span></li>
        ))}
      </ul>
    </Sheet>
  )
}
