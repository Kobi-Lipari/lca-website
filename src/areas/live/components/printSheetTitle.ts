// src/areas/live/components/printSheetTitle.ts
//
// The large title of a printed sheet, "Pairings · Round 3 · Open", and the
// small order line under it. The separator is a middle dot, never a dash.
export type SheetKind = 'pairings' | 'standings' | 'wallChart'
export type PairingOrder = 'alphabetical' | 'board'

export interface SheetTitleInput {
  kind: SheetKind
  section: string
  /** The round a pairings sheet is for, or the last round played for standings and the wall chart. */
  round: number
  /** The event is over: standings and the wall chart read "Final". */
  final?: boolean
}

const KIND_WORDS: Record<SheetKind, string> = { pairings: 'Pairings', standings: 'Standings', wallChart: 'Wall chart' }

export function sheetTitle({ kind, section, round, final = false }: SheetTitleInput): string {
  const middle = kind === 'pairings' ? `Round ${round}` : final ? 'Final' : `after Round ${round}`
  return `${KIND_WORDS[kind]} · ${middle} · ${section}`
}

const ORDER_WORDS: Record<PairingOrder, string> = { alphabetical: 'Alphabetical by player', board: 'By board' }

export function orderLine(order: PairingOrder): string {
  return ORDER_WORDS[order]
}
