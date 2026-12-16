// src/areas/scanner/components/ScoresheetSheet.tsx
//
// The LCA scoresheet (WS15 part 8, Scan-S): a plain sheet with no corner
// marks and no QR code, in black ink on US Letter, nothing on it relying on
// colour. The front carries the official logo with "Official scoresheet ·
// moves 1 to 50", where a QR code would be the scanner's address and rules
// in words, the header (Event, Section, Round, Board, White, Black, the date
// with its weekday and the time control), one boxed cell per move for moves
// 1 to 50, the result boxes 1-0 · ½-½ · 0-1 and the two signatures; the back
// carries moves 51 to 100. It asks for no grade and no birthdate.
//
// A header field given a value is typed; one left out is a line to write
// on, and a sheet missing its event, round or board says to write them so
// the scanner can file the game. Today's grid finder reads the sheet as it
// reads any US Chess style sheet, and the typed names match the round's
// pairings, so the server needs nothing new for it.
//
// A member-created event's sheet passes organizedBy: it then carries
// "Organized by <name>. Not an LCA event." in place of LCA's logo and name
// (D27).

import type { ReactNode } from 'react'
import { LcaLogo } from '@/components/LcaLogo'
import { formatDate, formatTimeControl } from '@/lib/format'
import { cn } from '@/lib/utils'
import { KitPage } from './KitPage'
import { BLANK_SHEET_NOTE, SCANNER_ADDRESS, SCANNER_RULES } from './kitSheets'

export interface ScoresheetHeader {
  event?: string | null
  section?: string | null
  round?: number | null
  board?: number | null
  white?: string | null
  whiteRating?: number | null
  black?: string | null
  blackRating?: number | null
  /** The day the game is played, as 'YYYY-MM-DD'; the sheet writes it with its weekday. */
  date?: string | null
  /** As the event gives it ("G/90+30"); the sheet adds its plain words. */
  timeControl?: string | null
}

export interface ScoresheetSheetProps {
  header?: ScoresheetHeader
  /** A member-created event's organizer: their line replaces LCA's logo and name (D27). */
  organizedBy?: string | null
  /** Whose copy this is, printed small at the foot, when the sheets are printed one for each player. */
  copyFor?: 'White' | 'Black'
  /** Starts a new sheet of paper when printed: every sheet but the first of a set. */
  breakBefore?: boolean
}

/** The moves of one side of the sheet, as two columns of 25. */
const FRONT: [number, number][] = [[1, 25], [26, 50]]
const BACK: [number, number][] = [[51, 75], [76, 100]]

const present = (value: string | number | null | undefined): value is string | number =>
  value !== null && value !== undefined && String(value).trim() !== ''

/** A name with its rating, as pairings show it. */
const player = (name: string | null | undefined, rating: number | null | undefined) =>
  present(name) ? (present(rating) ? `${name} (${rating})` : name) : null

/** One field of the header: its label, then its typed value or a line to write on. */
function Field({ name, label, value, className }: { name: string; label: string; value: string | number | null; className?: string }) {
  return (
    <div data-field={name} className={cn('flex min-w-0 items-end gap-2', className)}>
      <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide">{label}</span>
      <span
        data-typed={value === null ? undefined : ''}
        className="min-h-6 min-w-0 flex-1 truncate border-b border-current pb-0.5 text-[15px] font-semibold leading-tight"
      >
        {value ?? <span className="sr-only">blank, to write in</span>}
      </span>
    </div>
  )
}

/** One column of moves: the move's number, then a box for White's move and a box for Black's. */
function MoveColumn({ from, to }: { from: number; to: number }) {
  const rows = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  return (
    <table className="w-full table-fixed border-collapse text-[11px]" aria-label={`Moves ${from} to ${to}`}>
      <thead>
        <tr>
          <th scope="col" className="w-11 border border-current px-1 py-0.5 text-center font-semibold">Move</th>
          <th scope="col" className="border border-current px-1 py-0.5 text-left font-semibold">White</th>
          <th scope="col" className="border border-current px-1 py-0.5 text-left font-semibold">Black</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((n) => (
          <tr key={n} data-move={n} className="h-[0.245in]">
            <th scope="row" className="border border-current px-1 text-center font-semibold tabular-nums">{n}</th>
            <td className="border border-current" />
            <td className="border border-current" />
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Moves({ columns }: { columns: [number, number][] }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {columns.map(([from, to]) => <MoveColumn key={from} from={from} to={to} />)}
    </div>
  )
}

/** The foot line of each side. */
function Foot({ children, copyFor }: { children: ReactNode; copyFor?: 'White' | 'Black' }) {
  return (
    <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-[10px]">
      <span>{children}</span>
      {copyFor && <span data-copy-for={copyFor}>{copyFor}&apos;s copy</span>}
    </p>
  )
}

export function ScoresheetSheet({ header = {}, organizedBy, copyFor, breakBefore = false }: ScoresheetSheetProps) {
  const h = header
  const date = present(h.date) ? formatDate(h.date, { year: true }) : null
  const timeControl = present(h.timeControl) ? formatTimeControl(h.timeControl) : null
  const white = player(h.white, h.whiteRating)
  const black = player(h.black, h.blackRating)
  const needsWriting = !present(h.event) || !present(h.round) || !present(h.board)
  const memberEvent = present(organizedBy)
  const title = memberEvent ? 'Scoresheet · moves 1 to 50' : 'Official scoresheet · moves 1 to 50'
  const who = [white, black].filter(Boolean).join(' vs ')

  return (
    <div data-slot="scoresheet" data-member-event={memberEvent ? '' : undefined}>
      <KitPage label={`${title}${who ? `, ${who}` : ''}, front`} breakBefore={breakBefore}>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-current pb-3">
          <div className="flex min-w-0 items-center gap-3">
            {!memberEvent && <LcaLogo width={52} height={52} />}
            <div className="min-w-0">
              {memberEvent
                ? <p data-slot="organized-by" className="text-sm font-semibold">Organized by {organizedBy}. Not an LCA event.</p>
                : <p className="text-sm font-semibold">Louisiana Chess Association</p>}
              <h2 className="text-lg font-bold leading-tight">{title}</h2>
            </div>
          </div>
          <div className="text-right text-[11px] leading-snug">
            <p className="font-semibold">Scan it at {SCANNER_ADDRESS}</p>
            <p>{SCANNER_RULES}</p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-6">
          <Field name="event" label="Event" value={present(h.event) ? h.event : null} className="sm:col-span-6" />
          <Field name="section" label="Section" value={present(h.section) ? h.section : null} className="sm:col-span-2" />
          <Field name="round" label="Round" value={present(h.round) ? h.round : null} className="sm:col-span-2" />
          <Field name="board" label="Board" value={present(h.board) ? h.board : null} className="sm:col-span-2" />
          <Field name="white" label="White" value={white} className="sm:col-span-3" />
          <Field name="black" label="Black" value={black} className="sm:col-span-3" />
          <Field name="date" label="Date" value={date} className="sm:col-span-3" />
          <Field name="time-control" label="Time control" value={timeControl} className="sm:col-span-3" />
        </div>
        {needsWriting && <p data-slot="blank-note" className="mt-2 text-[11px] font-semibold">{BLANK_SHEET_NOTE}</p>}

        <div className="mt-3">
          <Moves columns={FRONT} />
        </div>
        <Foot copyFor={copyFor}>Pen or dark pencil · one move in each box · moves 51 to 100 are on the back</Foot>

        <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2" role="group" aria-label="Result: tick one box">
          <span className="text-[11px] font-semibold uppercase tracking-wide">Result · tick one box</span>
          {['1-0', '½-½', '0-1'].map((result) => (
            <span key={result} data-result={result} className="flex items-center gap-2 text-[15px] font-semibold">
              <span aria-hidden="true" className="inline-block size-5 border-2 border-current" />
              {result}
            </span>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          <Field name="white-signature" label="White's signature" value={null} />
          <Field name="black-signature" label="Black's signature" value={null} />
        </div>
      </KitPage>

      <KitPage label={`${title}${who ? `, ${who}` : ''}, back`} breakBefore>
        <div className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-current pb-2">
          <h2 className="text-lg font-bold">Moves 51 to 100</h2>
          <p className="text-[11px]">
            {[present(h.round) ? `Round ${h.round}` : null, present(h.board) ? `Board ${h.board}` : null, who || null].filter(Boolean).join(' · ') || 'Write the round, board and players on the front.'}
          </p>
        </div>
        <div className="mt-3">
          <Moves columns={BACK} />
        </div>
        <Foot copyFor={copyFor}>Scan both sides: the scanner takes up to 3 pages for one game.</Foot>
      </KitPage>
    </div>
  )
}
