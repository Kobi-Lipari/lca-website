// src/areas/scanner/components/EventScoresheets.tsx
//
// The print page's Scoresheets and Blank scoresheets (WS15 part 8, behind
// scanner2 on src/pages/TournamentPrintPage.tsx). Scoresheets prints, for a
// round and the sections chosen, one LCA scoresheet for each player of each
// board, with the header typed from the pairing: the event, section, round,
// board, both names with their ratings, the round's date with its weekday
// and the time control. A bye has no game and no sheet. Before the round is
// paired it says to print after the round is published, and the blank sheet
// is still there to print. Blank scoresheets prints one sheet with the event
// typed and the rest as lines to write on.

import { ScoresheetSheet, type ScoresheetHeader } from './ScoresheetSheet'

export interface ScoresheetEvent {
  name: string
  /** The event's first day, 'YYYY-MM-DD': the date of a round the schedule does not list. */
  date: string
  time_control: string | null
  /** The main schedule's rounds, each with its day. */
  round_schedule: { round: number; date: string }[]
}

export interface ScoresheetPairing {
  id: string
  round: number
  board: number
  section: string
  white_member_id: string | null
  black_member_id: string | null
  white_name?: string
  black_name?: string
  white_rating?: number | null
  black_rating?: number | null
}

export interface EventScoresheetsProps {
  event: ScoresheetEvent
  pairings: ScoresheetPairing[]
  /** The sections being printed, in the page's order. */
  sections: string[]
  round: number
  /** Blank scoresheets rather than one for each player. */
  blank: boolean
  /** A member-created event's organizer, whose line replaces LCA's logo and name (D27). */
  organizedBy?: string | null
}

/** The day a round is played: the schedule's day for it, or the event's first day. */
function roundDate(event: ScoresheetEvent, round: number): string {
  return event.round_schedule.find((r) => r.round === round)?.date || event.date
}

export function EventScoresheets({ event, pairings, sections, round, blank, organizedBy }: EventScoresheetsProps) {
  const blankHeader: ScoresheetHeader = {
    event: event.name,
    section: sections.length === 1 ? sections[0] : null,
    timeControl: event.time_control,
  }
  const blankSheet = <ScoresheetSheet header={blankHeader} organizedBy={organizedBy} />

  if (blank) {
    return (
      <div data-slot="event-scoresheets">
        <p className="mb-4 text-sm text-muted-foreground print:hidden">
          One blank sheet, moves 1 to 50 on the front and 51 to 100 on the back. Choose how many copies in the print window, and print on both sides.
        </p>
        {blankSheet}
      </div>
    )
  }

  const games = sections.flatMap((section) => pairings
    .filter((p) => p.section === section && p.round === round && p.white_member_id && p.black_member_id)
    .sort((a, b) => a.board - b.board))

  if (games.length === 0) {
    return (
      <div data-slot="event-scoresheets">
        <div className="mb-4 rounded-md border px-4 py-3 print:hidden" role="status">
          <p className="font-semibold">Print after Round {round} is published.</p>
          <p className="mt-1 text-sm text-muted-foreground">Each player&apos;s sheet comes with the names typed once the round is paired. The blank sheet below prints now.</p>
        </div>
        {blankSheet}
      </div>
    )
  }

  const date = roundDate(event, round)
  const sheets = games.flatMap((game) => {
    const header: ScoresheetHeader = {
      event: event.name,
      section: game.section,
      round,
      board: game.board,
      white: game.white_name ?? null,
      whiteRating: game.white_rating ?? null,
      black: game.black_name ?? null,
      blackRating: game.black_rating ?? null,
      date,
      timeControl: event.time_control,
    }
    return (['White', 'Black'] as const).map((copyFor) => ({ key: `${game.id}-${copyFor}`, header, copyFor }))
  })

  return (
    <div data-slot="event-scoresheets">
      <p className="mb-4 text-sm text-muted-foreground print:hidden">
        {sheets.length} sheets: one for each player on {games.length} {games.length === 1 ? 'board' : 'boards'}. Print on both sides: moves 51 to 100 are on the back.
      </p>
      {sheets.map((sheet, i) => (
        <ScoresheetSheet key={sheet.key} header={sheet.header} copyFor={sheet.copyFor} organizedBy={organizedBy} breakBefore={i > 0} />
      ))}
    </div>
  )
}
