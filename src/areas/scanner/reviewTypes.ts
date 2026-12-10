// src/areas/scanner/reviewTypes.ts
//
// The shapes the review components take as props, so a page can fill them
// from the draft it loads (src/areas/scanner/api.ts) and send the fixes back.
import type { CellRef } from './reviewModel'

/** One page's photo, while it is kept. */
export interface ReviewPhoto {
  /** The page's number in the order the member added them, from 1. */
  page: number
  url: string
  /** The photo's size in pixels, when known, so a cell's crop keeps its shape. */
  width?: number
  height?: number
}

/** The game line's details: from the sheet, from Edit game details, or from the pairing. */
export interface GameDetails {
  white?: string | null
  black?: string | null
  event?: string | null
  section?: string | null
  round?: string | number | null
  board?: string | number | null
  /** 'YYYY-MM-DD'. */
  playedOn?: string | null
  /** The result as written, or as given in Edit game details. */
  result?: string | null
  /** The game is tied to its tournament game, whose names and colours it takes. */
  matchedFromPairings?: boolean
  /** A junior's game: the child's first name, for "Priya's game · only you and your family can see it". */
  juniorFirstName?: string | null
}

/** One cell of the reading with the move it became, if any. */
export interface ReadingCell {
  ref: CellRef
  ply: number | null
}
