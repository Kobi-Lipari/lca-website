// src/areas/live/components/PlaceTable.tsx
//
// One section's standings as a scoreboard (switch scoreboard): place, player,
// points, then wins, draws and losses, with the rating and the US Chess
// tiebreaks beside them where the screen has room. The header row stays in
// view while the page scrolls and nothing scrolls sideways: on a phone the
// rating sits under the name, and the tiebreaks show under it when asked for.
// The order, the places and the numbers are the server's, as in
// StandingsTable. The rows of the people the reader looks for sit on pale gold
// with a gold edge and a bold name.
import type { ApiStanding } from '@/lib/api'
import { formatScore } from '@/lib/format'
import { cn } from '@/lib/utils'
import { BYE_NOTE, byePoints, playoffNote } from '../standingsModel'
import { Marked } from './FindYourBoard'

const TIEBREAKS: ReadonlyArray<{ key: keyof ApiStanding['tiebreaks']; short: string; long: string }> = [
  { key: 'modifiedMedian', short: 'MM', long: 'Modified median' },
  { key: 'solkoff', short: 'Solk', long: 'Solkoff' },
  { key: 'cumulative', short: 'Cum', long: 'Cumulative' },
  { key: 'oppCumulative', short: 'OppC', long: "Opponents' cumulative" },
]

const HEAD = 'sticky top-[var(--header-h,0px)] z-10 border-b border-hairline bg-surface-2 px-2 py-2.5 text-sm font-semibold uppercase tracking-wide text-ink-muted sm:px-3 print:static'
const CELL = 'border-b border-hairline px-2 py-2.5 align-middle group-last/row:border-b-0 sm:px-3'

export function PlaceTable({ name, rows, people, query = '', tiebreaks }: {
  name: string
  /** This section's standings, in the server's order. */
  rows: readonly ApiStanding[]
  people: ReadonlySet<string>
  query?: string
  /** On a phone: whether each player's tiebreaks show under the name. */
  tiebreaks: boolean
}) {
  return (
    <div className="rounded-xl border border-hairline bg-surface print:border-0">
      <table className="w-full table-fixed border-separate border-spacing-0 text-left text-base">
        <caption className="sr-only">{name} standings</caption>
        <colgroup>
          <col className="w-14 sm:w-20" /><col /><col className="hidden w-20 md:table-column" /><col className="w-14 sm:w-20" /><col className="w-[4.5rem] sm:w-24" />
          {TIEBREAKS.map((t) => <col key={t.key} className="hidden w-16 md:table-column" />)}
        </colgroup>
        <thead>
          <tr>
            <th scope="col" aria-label="Place" className={cn(HEAD, 'rounded-tl-xl')}>Pl</th>
            <th scope="col" className={HEAD}>Player</th>
            <th scope="col" className={cn(HEAD, 'hidden text-right md:table-cell')}>Rating</th>
            <th scope="col" aria-label="Points" className={cn(HEAD, 'text-right')}>Pts</th>
            <th scope="col" aria-label="Wins, draws and losses" className={cn(HEAD, 'rounded-tr-xl text-right md:rounded-none')}>W-D-L</th>
            {TIEBREAKS.map((t, i) => (
              <th key={t.key} scope="col" aria-label={t.long} className={cn(HEAD, 'hidden text-right normal-case md:table-cell', i === TIEBREAKS.length - 1 && 'rounded-tr-xl')}>{t.short}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const mine = people.has(p.member_id)
            const quiet = mine ? 'text-ink' : 'text-ink-muted'
            return (
              <tr key={p.member_id} data-own={mine ? 'true' : undefined} className={cn('group/row break-inside-avoid', mine && 'bg-status-soon-tint')}>
                <td className={cn(CELL, 'font-bold whitespace-nowrap text-ink tabular-nums', mine && 'shadow-[inset_4px_0_0_var(--gold-ink)]')}>{p.placeLabel || p.place}</td>
                <th scope="row" className={cn(CELL, 'break-words text-ink', mine ? 'font-bold' : 'font-medium')}>
                  <Marked text={p.full_name} query={query} />
                  <span className={cn('block text-sm font-normal tabular-nums md:hidden', quiet)}>{p.rating ?? 'Unrated'}</span>
                  {tiebreaks && p.tiebreaks && (
                    <span className={cn('block text-sm font-normal tabular-nums md:hidden', quiet)}>
                      {TIEBREAKS.map((t) => `${t.short} ${formatScore(p.tiebreaks[t.key])}`).join(' · ')}
                    </span>
                  )}
                </th>
                <td className={cn(CELL, 'hidden text-right tabular-nums md:table-cell', quiet)}>{p.rating ?? 'Unr.'}</td>
                <td className={cn(CELL, 'text-right text-lg font-bold text-ink tabular-nums')}>{formatScore(p.score)}</td>
                <td className={cn(CELL, 'text-right whitespace-nowrap tabular-nums', quiet)}>{p.wins}-{p.draws}-{p.losses}</td>
                {TIEBREAKS.map((t) => (
                  <td key={t.key} className={cn(CELL, 'hidden text-right text-sm tabular-nums md:table-cell', quiet)}>
                    {p.tiebreaks ? formatScore(p.tiebreaks[t.key]) : <><span aria-hidden="true">-</span><span className="sr-only">none yet</span></>}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="border-t border-hairline px-3 py-2 text-sm text-ink-muted">
        Pl: place · Pts: points · W-D-L: wins, draws and losses<span className="hidden md:inline"> · {TIEBREAKS.map((t) => `${t.short}: ${t.long}`).join(' · ')}</span>
        {rows.some((r) => byePoints(r) > 0) && <span className="block">{BYE_NOTE}</span>}
        {playoffNote(rows) && <span className="block text-ink">{playoffNote(rows)}</span>}
      </p>
    </div>
  )
}
