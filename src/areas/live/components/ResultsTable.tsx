// src/areas/live/components/ResultsTable.tsx
//
// The one standings and crosstable table of the live pages (WS07): one place
// ordered table for a section, with Place and Player pinned, then Rating,
// Score, the round cells, the tiebreaks and the Prize. A round cell reads
// "W ○ 17": the result's letter, a ring for White or a disc for Black, and
// the opponent's number; tapping it moves to that opponent's row. Scores are
// written with ½. Heads that are shorthand (Rd, Pts, W-D-L) carry their words
// as their accessible name, and the key spells them out.
import { useEffect, useRef } from 'react'
import type { LiveGame, LiveStanding } from '@/areas/live/api'
import { ResultCell, ResultLegend } from '@/components/ResultCell'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/ui/table'
import { FEATURES } from '@/lib/features'
import { formatScore } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { TextSize } from '../prefs'
import { BYE_NOTE, byePoints, lastGameRound, playoffNote, rowDomId, tableCell, type ColumnChoice } from '../standingsModel'

const TIEBREAKS: ReadonlyArray<{ key: keyof LiveStanding['tiebreaks']; name: string }> = [
  { key: 'modifiedMedian', name: 'Modified median' },
  { key: 'solkoff', name: 'Solkoff' },
  { key: 'cumulative', name: 'Cumulative' },
  { key: 'oppCumulative', name: "Opponents' cumulative" },
]

const HEAD_TINT = '[--row-tint:color-mix(in_oklab,var(--muted)_50%,transparent)]'
/** The scoreboard's pale gold for the reader's own row and a found one, through --row-tint so the pinned cells take it too. */
const OWN_TINT = '[--row-tint:var(--status-soon-tint)]'
const HEAD = 'h-auto py-2.5 font-semibold text-ink'

/** The table's type by the device's text size; Large sets it to 17px. */
const SIZE: Record<TextSize, string> = { small: 'text-[13px]', medium: 'text-sm', large: 'text-[17px]' }

export interface ResultsTableProps {
  sectionName: string
  /** This section's standings in place order. */
  rows: LiveStanding[]
  /** The games the rounds are read from (any section; others are left out). */
  games: LiveGame[]
  /** The scheduled number of rounds; later rounds with games widen it. */
  rounds: number
  columns: ColumnChoice
  textSize?: TextSize
  /** A member id to highlight (Find a player). */
  highlightId?: string | null
  /** The reader's own member id, whose row sits on pale gold with the scoreboard switch on. */
  ownId?: string | null
  /** Prize text by member id; the column shows only when some player has one. */
  prizes?: ReadonlyMap<string, string>
  onSelectPlayer?: (memberId: string) => void
  /** Leaves the section's heading to the page. */
  showHeading?: boolean
}

export function ResultsTable({
  sectionName, rows, games, rounds, columns, textSize = 'medium', highlightId = null, ownId = null, prizes, onSelectPlayer, showHeading = true,
}: ResultsTableProps) {
  const highlighted = useRef<HTMLTableRowElement>(null)
  useEffect(() => {
    if (highlightId && highlighted.current) highlighted.current.scrollIntoView?.({ block: 'center' })
  }, [highlightId])

  if (rows.length === 0) return null
  const own = games.filter((g) => g.section === sectionName)
  const lastRound = Math.max(rounds, ...own.map((g) => g.round))
  const roundList = Array.from({ length: lastRound }, (_, i) => i + 1)
  const numbers = new Map(rows.map((r, i) => [r.member_id, i + 1]))
  const played = lastGameRound(own, sectionName)
  const showPrizes = columns.prizes && !!prizes && prizes.size > 0
  const jump = (memberId: string) => {
    const el = document.getElementById(rowDomId(sectionName, memberId))
    el?.scrollIntoView?.({ block: 'center' })
    el?.focus()
    onSelectPlayer?.(memberId)
  }

  return (
    <div className="mb-6 break-inside-avoid" data-text-size={textSize}>
      {showHeading && <h3 className="mb-3 font-heading text-base font-semibold text-ink">{sectionName}</h3>}
      <Table
        label={`${sectionName} standings and crosstable`}
        stickyFirst={2}
        bounded={FEATURES.scoreboard}
        containerClassName="rounded-xl border bg-surface print:overflow-visible"
        className={cn('min-w-[420px] text-left tabular-nums', SIZE[textSize])}
      >
        <TableHeader>
          <TableRow className={HEAD_TINT}>
            <TableHead className={cn(HEAD, 'px-2 text-right')}>Place</TableHead>
            <TableHead className={cn(HEAD, 'px-3')}>Player</TableHead>
            <TableHead className={cn(HEAD, 'px-2 text-right')}>Rating</TableHead>
            <TableHead className={cn(HEAD, 'px-2 text-center')} aria-label="Points"><abbr title="Points" className="no-underline">Pts</abbr></TableHead>
            <TableHead className={cn(HEAD, 'px-2 text-center')} aria-label="Wins, draws and losses"><abbr title="Wins, draws and losses" className="no-underline">W-D-L</abbr></TableHead>
            {columns.rounds && roundList.map((r) => (
              <TableHead key={r} className={cn(HEAD, 'px-2 text-center')} aria-label={`Round ${r}`}><abbr title={`Round ${r}`} className="no-underline">Rd {r}</abbr></TableHead>
            ))}
            {columns.tiebreaks && TIEBREAKS.map((t) => (
              <TableHead key={t.key} className={cn(HEAD, 'px-2 text-center')}>{t.name}</TableHead>
            ))}
            {showPrizes && <TableHead className={cn(HEAD, 'px-2')}>Prize</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => {
            const isHit = p.member_id === highlightId
            const lit = FEATURES.scoreboard && (isHit || p.member_id === ownId)
            return (
              <TableRow
                key={p.member_id}
                id={rowDomId(sectionName, p.member_id)}
                ref={isHit ? highlighted : undefined}
                tabIndex={-1}
                data-highlight={isHit ? 'true' : undefined}
                className={cn(isHit && 'outline outline-2 -outline-offset-2 outline-gold-ink', lit && OWN_TINT)}
              >
                <TableCell className="px-2 py-1.5 text-right font-mono text-muted-foreground">{p.placeLabel || p.place}</TableCell>
                <TableRowHeader className="px-3 py-1.5 font-medium text-ink">{p.full_name}</TableRowHeader>
                <TableCell className="px-2 py-1.5 text-right font-mono text-muted-foreground">{p.rating ?? 'Unr.'}</TableCell>
                <TableCell className="px-2 py-1.5 text-center font-mono font-semibold text-ink">{formatScore(p.score)}</TableCell>
                <TableCell className="px-2 py-1.5 text-center font-mono text-muted-foreground">{p.wins}-{p.draws}-{p.losses}</TableCell>
                {columns.rounds && roundList.map((r) => {
                  const game = own.find((g) => g.round === r && (g.whiteId === p.member_id || g.blackId === p.member_id))
                  const c = tableCell(game, p.member_id, numbers, r, played)
                  // A round not played yet is blank, never "did not play".
                  if (!c) return <TableCell key={r} className="px-1 py-0.5" />
                  const cell = <ResultCell code={c.code} opponent={c.opponent} color={c.color} />
                  return (
                    <TableCell key={r} className="px-1 py-0.5 text-center">
                      {c.opponentId ? (
                        <button
                          type="button"
                          onClick={() => jump(c.opponentId as string)}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-focus print:min-h-0"
                        >
                          {cell}
                        </button>
                      ) : cell}
                    </TableCell>
                  )
                })}
                {columns.tiebreaks && TIEBREAKS.map((t) => (
                  <TableCell key={t.key} className="px-2 py-1.5 text-center font-mono text-muted-foreground">{formatScore(p.tiebreaks[t.key])}</TableCell>
                ))}
                {showPrizes && <TableCell className="px-2 py-1.5 text-ink">{prizes?.get(p.member_id) ?? ''}</TableCell>}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <p className="mt-1.5 text-xs text-muted-foreground">Rd: round · Pts: points · W-D-L: wins, draws and losses</p>
      {rows.some((r) => byePoints(r) > 0) && <p className="mt-1.5 text-xs text-muted-foreground">{BYE_NOTE}</p>}
      {playoffNote(rows) && <p className="mt-1.5 text-sm text-ink">{playoffNote(rows)}</p>}
      <ResultLegend />
      <details className="mt-1.5 text-xs text-muted-foreground print:hidden">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-ink">How ties are broken</summary>
        <p>Players with the same score are ordered by the first tiebreak that separates them: Modified median, then Solkoff, then Cumulative, then Opponents&apos; cumulative. Players still level share the place.</p>
      </details>
    </div>
  )
}
