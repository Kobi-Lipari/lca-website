// test/unit/helpers/scanReview.ts
//
// Readings and games for the scanner's review tests. Each reading is a
// short game written cell by cell as the reading service would give it,
// with a place on the photo for every cell (a plain grid: White's column on
// the left, Black's on the right), and the decoder run on it directly, so
// the tests use the real chess rules with no worker and no server.
import { decodeScan } from '@/lib/scanner/decoder'
import { renderScan } from '@/lib/scanner/synthetic'
import type { DecodedGame, RawScan } from '@/lib/scanner/types'
import type { CellPlace, PlacedCell } from '@/areas/scanner/reviewModel'
import { startSnapshot, type DecodeFn, type ReviewSnapshot } from '@/areas/scanner/reviewSession'

/** The decoder, run at once on the main thread, with the member's moves forced. */
export const syncDecode: DecodeFn = async (scan, forcedSans) => decodeScan(scan, forcedSans ? { forcedSans } : {})

/** Where a cell sits on a page: row n of a 40-row grid, White's column or Black's. */
export function gridPlace(n: number, column: 'white' | 'black', page = 1): CellPlace {
  return { page, x: column === 'white' ? 0.2 : 0.55, y: 0.1 + (n - 1) * 0.02, w: 0.3, h: 0.018 }
}

/** A reading with every written cell given its place on the photo. */
export function withPlaces(scan: RawScan): RawScan {
  return {
    ...scan,
    rows: scan.rows.map((row) => ({
      ...row,
      white: row.white ? ({ ...row.white, place: gridPlace(row.n, 'white') } as PlacedCell) : null,
      black: row.black ? ({ ...row.black, place: gridPlace(row.n, 'black') } as PlacedCell) : null,
    })),
  }
}

/** The four-move mate, as played. */
export const MATE_SANS = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'] as const

/**
 * The four-move mate as a member's sheet might read: 2… Nc6 smudged as
 * "Nb6" and 3. Qh5 smudged as "Qh6", so the decoder flags both (Check
 * this). With `places`, every cell has its place on the photo.
 * `result` is what is written in the sheet's result box.
 */
export function smudgedMate({
  places = true,
  result = '1-0',
  threeFlags = false,
}: { places?: boolean; result?: string; threeFlags?: boolean } = {}): RawScan {
  const scan = renderScan(MATE_SANS, result)
  scan.rows[1]!.black = { raw: 'Nb6', confidence: 'medium' }
  scan.rows[2]!.white = { raw: 'Qh6', confidence: 'low' }
  // With threeFlags, 1. e4 is smudged to "e9" as well.
  if (threeFlags) scan.rows[0]!.white = { raw: 'e9', confidence: 'low' }
  return places ? withPlaces(scan) : scan
}

/** A reading, decoded, as a review starts from it. */
export function decoded(scan: RawScan): { scan: RawScan; game: DecodedGame; initial: ReviewSnapshot } {
  const game = decodeScan(scan)
  return { scan, game, initial: startSnapshot(game) }
}

/** A clean reading of any game, every cell written as played. */
export function cleanGame(sans: readonly string[], result = '*'): { scan: RawScan; game: DecodedGame; initial: ReviewSnapshot } {
  return decoded(withPlaces(renderScan(sans, result)))
}
