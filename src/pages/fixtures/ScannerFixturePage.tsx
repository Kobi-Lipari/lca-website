// src/pages/fixtures/ScannerFixturePage.tsx
//
// The scanner's signed-in screens with sample data, for the accessibility
// suite (test/a11y/scanner.spec.ts), at /__fixtures/scanner in the
// accessibility test build only: ScopeFixturePage draws it for that name,
// which sets the title, and that page and its route exist only in that build. The browser-test
// servers cannot sign in, so the screens are drawn here from made-up games:
// the review (whose fix panel the spec opens by choosing a move), the
// finish card, and My games as cards and as a list. Every person, event
// and club here is invented. Nothing on the page calls the server until a
// control that would is used, and the spec uses none of those.
import { useMemo } from 'react'

import type { MyGamesResponse, ScannedGameDetail, TournamentGameChoice } from '@domain/contracts'
import { FinishCard, type GameProfile } from '@/areas/scanner/components/FinishCard'
import { MyGamesView } from '@/areas/scanner/components/MyGamesView'
import { ReviewPanes } from '@/areas/scanner/components/ReviewPanes'
import { buildGamePgn } from '@/areas/scanner/gamePgn'
import { detailsOf } from '@/areas/scanner/myGamesModel'
import { fenAfter, type CellPlace, type PlacedCell } from '@/areas/scanner/reviewModel'
import { startSnapshot } from '@/areas/scanner/reviewSession'
import { decodeScan } from '@/lib/scanner/decoder'
import { renderScan } from '@/lib/scanner/synthetic'
import type { RawScan } from '@/lib/scanner/types'

/** The four-move mate as played. */
const MATE = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'] as const

/** Where a cell sits on the sample photo: row n of the grid, White's column or Black's. */
function place(n: number, column: 'white' | 'black'): CellPlace {
  return { page: 1, x: column === 'white' ? 0.14 : 0.54, y: 0.2 + (n - 1) * 0.07, w: 0.32, h: 0.06 }
}

/** The mate as a sheet might read: two moves smudged, so the review has two to check. */
function sampleReading(): RawScan {
  const scan = renderScan(MATE, '1-0')
  scan.header = { ...scan.header, whiteName: 'Avery Fontenot', blackName: 'Jordan Broussard', event: 'Fixture Fall Open', round: '2', board: '4', legibility: 'partial' }
  scan.rows[1]!.black = { raw: 'Nb6', confidence: 'medium' }
  scan.rows[2]!.white = { raw: 'Qh6', confidence: 'low' }
  scan.rows = scan.rows.map((row) => ({
    ...row,
    white: row.white ? ({ ...row.white, place: place(row.n, 'white') } as PlacedCell) : null,
    black: row.black ? ({ ...row.black, place: place(row.n, 'black') } as PlacedCell) : null,
  }))
  return scan
}

/** A drawn scoresheet to stand in for the photo: the grid and the moves written in it. */
function samplePhoto(scan: RawScan): string {
  const cells = scan.rows.flatMap((row) =>
    (['white', 'black'] as const).flatMap((side) => {
      const cell = row[side] as PlacedCell | null
      if (!cell?.place) return []
      const { x, y, h } = cell.place
      return [`<text x="${(x + 0.02) * 600}" y="${(y + h * 0.7) * 800}" font-family="cursive" font-size="28" fill="#1f2a44">${cell.raw}</text>`]
    }),
  )
  const lines = Array.from({ length: 8 }, (_, i) => `<line x1="60" x2="540" y1="${(0.2 + i * 0.07) * 800}" y2="${(0.2 + i * 0.07) * 800}" stroke="#8a8f99" stroke-width="1"/>`)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800"><rect width="600" height="800" fill="#fbfaf6"/><text x="60" y="90" font-family="sans-serif" font-size="24" fill="#1f2a44">Fixture Fall Open, Round 2</text><line x1="300" x2="300" y1="150" y2="700" stroke="#8a8f99"/>${lines.join('')}${cells.join('')}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const SELF = 'fx-member-avery'
const CHILD = 'fx-member-lena'

const PROFILES: GameProfile[] = [
  { memberId: SELF, name: 'Avery', self: true, junior: false, sharingAllowed: true },
  { memberId: CHILD, name: 'Lena', self: false, junior: true, sharingAllowed: false },
]

const FINAL = 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4'

function summary(id: string, over: Partial<ScannedGameDetail> = {}): ScannedGameDetail {
  return {
    id,
    memberId: SELF,
    state: 'checked',
    flagsOpen: 0,
    whiteName: 'Avery Fontenot',
    blackName: 'Jordan Broussard',
    whiteRating: 1450,
    blackRating: 1380,
    eventName: 'Fixture Fall Open',
    section: 'Open',
    round: 2,
    board: 4,
    playedOn: '2026-10-24',
    result: '1-0',
    finalFen: FINAL,
    moveCount: 4,
    tournamentGameId: 'fx-tg-2',
    linked: false,
    shared: false,
    photoKept: false,
    photoAvailable: true,
    photoDeletesOn: '2026-11-23',
    createdAt: '2026-10-24 19:40:00',
    jobId: 'fx-job-1',
    pages: 1,
    stage: 'ready',
    reading: null,
    notes: [],
    fixes: [],
    pgn: null,
    shareSlug: null,
    linkedAt: null,
    hiddenByOpponent: false,
    junior: false,
    sharingAllowed: true,
    sheetResult: '1-0',
    suggestedMemberId: null,
    suggestedGameId: null,
    ...over,
  }
}

/** Strips a detail down to the summary My games lists. */
function listed(game: ScannedGameDetail): MyGamesResponse['otherGames'][number] {
  const { id, memberId, state, flagsOpen, whiteName, blackName, whiteRating, blackRating, eventName, section, round, board, playedOn, result, finalFen, moveCount, tournamentGameId, linked, shared, photoKept, photoAvailable, photoDeletesOn, createdAt } = game
  return { id, memberId, state, flagsOpen, whiteName, blackName, whiteRating, blackRating, eventName, section, round, board, playedOn, result, finalFen, moveCount, tournamentGameId, linked, shared, photoKept, photoAvailable, photoDeletesOn, createdAt }
}

const CHOICES: TournamentGameChoice[] = [
  { tournamentGameId: 'fx-tg-2', tournamentId: 'fx-open', eventName: 'Fixture Fall Open', date: '2026-10-24', dateLabel: 'Sat, Oct 24', section: 'Open', round: 2, board: 4, colour: 'white', memberId: SELF, opponentName: 'Jordan Broussard', result: '1-0', linked: false, current: false },
  { tournamentGameId: 'fx-tg-1', tournamentId: 'fx-open', eventName: 'Fixture Fall Open', date: '2026-10-24', dateLabel: 'Sat, Oct 24', section: 'Open', round: 1, board: 7, colour: 'black', memberId: SELF, opponentName: 'Sam Thibodeaux', result: '1/2-1/2', linked: false, current: false },
  { tournamentGameId: 'fx-tg-9', tournamentId: 'fx-summer', eventName: 'Fixture Summer Swiss', date: '2026-08-15', dateLabel: 'Sat, Aug 15', section: 'Reserve', round: 3, board: 2, colour: 'white', memberId: CHILD, opponentName: 'Riley Hebert', result: '0-1', linked: true, current: false },
]

function myGames(): MyGamesResponse {
  const r1 = summary('fx-g-1', { round: 1, board: 7, whiteName: 'Sam Thibodeaux', blackName: 'Avery Fontenot', result: '1/2-1/2', tournamentGameId: 'fx-tg-1', linked: true, shared: true })
  const r2 = summary('fx-g-2', { state: 'to_check', flagsOpen: 1, finalFen: null })
  const r4 = summary('fx-g-4', { state: 'reading', flagsOpen: null, finalFen: null, round: 4, board: 3, tournamentGameId: 'fx-tg-4' })
  const club1 = summary('fx-g-club-1', { eventName: 'Fixture Chess Club night', section: null, round: null, board: null, playedOn: '2026-10-08', tournamentGameId: null, blackName: 'Casey Landreneau', photoAvailable: false, photoDeletesOn: null })
  const club2 = summary('fx-g-club-2', { memberId: CHILD, eventName: null, section: null, round: null, board: null, playedOn: '2026-09-20', tournamentGameId: null, whiteName: 'Morgan Guidry', blackName: 'Lena Fontenot', result: '0-1', state: 'to_check', flagsOpen: null, finalFen: null })
  return {
    scansPerDay: 20,
    scansLeftToday: 17,
    profiles: PROFILES,
    tournaments: [
      {
        tournamentId: 'fx-open',
        name: 'Fixture Fall Open',
        startDate: '2026-10-24',
        endDate: '2026-10-25',
        memberId: SELF,
        section: 'Open',
        rounds: 5,
        roundsScanned: 3,
        slots: [
          { round: 1, tournamentGameId: 'fx-tg-1', board: 7, colour: 'black', opponentName: 'Sam Thibodeaux', result: '1/2-1/2', gameId: 'fx-g-1' },
          { round: 2, tournamentGameId: 'fx-tg-2', board: 4, colour: 'white', opponentName: 'Jordan Broussard', result: '1-0', gameId: 'fx-g-2' },
          { round: 3, tournamentGameId: 'fx-tg-3', board: 5, colour: 'black', opponentName: 'Riley Hebert', result: '0-1', gameId: null },
          { round: 4, tournamentGameId: 'fx-tg-4', board: 3, colour: 'white', opponentName: 'Drew Savoie', result: 'pending', gameId: 'fx-g-4' },
          { round: 5, tournamentGameId: null, board: null, colour: null, opponentName: null, result: null, gameId: null },
        ],
        games: [r1, r2, r4].map(listed),
      },
    ],
    otherGames: [club1, club2].map(listed),
  }
}

export function ScannerFixturePage() {
  const reading = useMemo(() => sampleReading(), [])
  const initial = useMemo(() => startSnapshot(decodeScan(reading)), [reading])
  const photo = useMemo(() => samplePhoto(reading), [reading])
  const data = useMemo(() => myGames(), [])
  const finished = useMemo(() => summary('fx-g-2', { shared: true, shareSlug: 'fxFixtureSlug0001', suggestedGameId: null }), [])
  const sans = [...MATE]
  const finalFen = fenAfter(decodeScan(renderScan(MATE, '1-0')), MATE.length)

  return (
    <div data-fixture="scanner" className="bg-background text-foreground">
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        <header>
          <h1 className="text-3xl font-bold">Fixture: scanner</h1>
          <p className="mt-2 text-muted-foreground">The scanner's signed-in screens with made-up games. Sat, Oct 24 at 7:40 PM.</p>
        </header>

        <section aria-labelledby="fx-review" data-fixture-part="review" className="space-y-4">
          <h2 id="fx-review" className="text-2xl font-semibold">Review</h2>
          <ReviewPanes
            scan={reading}
            initial={initial}
            photos={[{ page: 1, url: photo, width: 600, height: 800 }]}
            details={{ white: 'Avery Fontenot', black: 'Jordan Broussard', event: 'Fixture Fall Open', section: 'Open', round: 2, board: 4, playedOn: '2026-10-24', result: '1-0', matchedFromPairings: true }}
            onEditDetails={() => {}}
          />
        </section>

        <section aria-labelledby="fx-finish" data-fixture-part="finish" className="space-y-4">
          <h2 id="fx-finish" className="text-2xl font-semibold">Finish card</h2>
          <FinishCard
            game={finished}
            sans={sans}
            pgn={buildGamePgn(sans, detailsOf(finished))}
            finalFen={finalFen}
            flagsOpen={0}
            profiles={PROFILES}
            choices={CHOICES}
            cellCodes={{ mine: 'W12', theirs: 'L3' }}
            onPatch={() => {}}
            onDone={() => {}}
          />
        </section>

        <section aria-labelledby="fx-cards" data-fixture-part="my-games-cards" className="space-y-4">
          <h2 id="fx-cards" className="text-2xl font-semibold">My games: cards</h2>
          <MyGamesView data={data} onSetSharing={() => {}} />
        </section>

        <section aria-labelledby="fx-list" data-fixture-part="my-games-list" className="space-y-4">
          <h2 id="fx-list" className="text-2xl font-semibold">My games: list</h2>
          <MyGamesView data={data} initialView="list" />
        </section>
      </div>
    </div>
  )
}
