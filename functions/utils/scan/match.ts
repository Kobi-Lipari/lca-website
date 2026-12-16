// functions/utils/scan/match.ts
//
// Matching a sheet to the pairings (WS15 part 7). A game opened from a
// player's cell or a round's slot already knows its tournament game, and its
// draft takes the names, colours, event, section, round and board from the
// pairing. Otherwise the names, round and board the reading copied off the
// sheet are set against the pairings of the person who scanned it and of the
// child profiles they look after, and the best match is stored as a
// suggestion for the owner to confirm ("Is this Round 4, Board 6?"); nothing
// is tied until they do. When no pairing matches, the names alone can still
// say whose game it looks like ("This looks like Priya's game").

export interface SheetNames {
  whiteName?: string | null
  blackName?: string | null
  round?: number | null
  board?: number | null
}

export interface PairingRow {
  id: string
  tournament_id: string
  tournament_name: string
  tournament_date: string
  section: string
  round: number
  board: number
  white_member_id: string | null
  black_member_id: string | null
  white_name: string | null
  black_name: string | null
}

export interface SheetMatch {
  /** The tournament game the sheet looks like, or null. */
  gameId: string | null
  /** The profile, among the ones given, whose game it looks like, or null. */
  memberId: string | null
}

/** A name's words, lower case and without marks: "Marcus Landry" and "LANDRY, Marcus." read the same. */
export function nameWords(name: string | null | undefined): string[] {
  if (!name) return []
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 1)
}

/** 2 when the names have the same words, 1 when they share a surname-length word, 0 otherwise. */
export function nameScore(onSheet: string | null | undefined, inPairing: string | null | undefined): number {
  const a = nameWords(onSheet)
  const b = nameWords(inPairing)
  if (a.length === 0 || b.length === 0) return 0
  if ([...a].sort().join(' ') === [...b].sort().join(' ')) return 2
  return a.some((w) => w.length >= 3 && b.includes(w)) ? 1 : 0
}

/** The pairing columns a match reads, joined to the event and the two players' names. */
export const PAIRING_SELECT = `SELECT g.id, g.tournament_id, t.name AS tournament_name, t.date AS tournament_date, g.section, g.round, g.board,
       g.white_member_id, g.black_member_id, w.full_name AS white_name, b.full_name AS black_name
  FROM tournament_games g
  JOIN tournaments t ON t.id = g.tournament_id
  LEFT JOIN members w ON w.id = g.white_member_id
  LEFT JOIN members b ON b.id = g.black_member_id`

/** One pairing by id, or null. */
export async function pairingById(db: D1Database, gameId: string): Promise<PairingRow | null> {
  return db.prepare(`${PAIRING_SELECT} WHERE g.id = ?`).bind(gameId).first<PairingRow>()
}

/** The profile among `owners` that played the pairing, the first named winning when two did; or null. */
export function ownerIn(pairing: Pick<PairingRow, 'white_member_id' | 'black_member_id'>, owners: string[]): string | null {
  for (const owner of owners) {
    if (pairing.white_member_id === owner || pairing.black_member_id === owner) return owner
  }
  return null
}

/** How well a pairing fits the sheet: the names first, then the round and the board. */
function fit(sheet: SheetNames, pairing: PairingRow): number {
  const names = nameScore(sheet.whiteName, pairing.white_name) + nameScore(sheet.blackName, pairing.black_name)
  if (names === 0) return 0
  return names + (sheet.round != null && sheet.round === pairing.round ? 1 : 0) + (sheet.board != null && sheet.board === pairing.board ? 1 : 0)
}

/** A fit this good or better is offered: both surnames, or one full name with the round. */
const MATCH_AT = 3

/**
 * The tournament game the sheet looks like among the pairings of `owners` (the scanner's own profile first, then the
 * children they look after), and whose game it is. One clear best fit is offered; a tie offers no game.
 */
export async function matchSheet(db: D1Database, owners: string[], sheet: SheetNames, names: Map<string, string>): Promise<SheetMatch> {
  const marks = owners.map((_, i) => `?${i + 1}`).join(', ')
  const { results } = await db
    .prepare(`${PAIRING_SELECT} WHERE g.white_member_id IN (${marks}) OR g.black_member_id IN (${marks})
              ORDER BY t.date DESC, g.round DESC LIMIT 300`)
    .bind(...owners)
    .all<PairingRow>()
  let best: PairingRow | null = null
  let bestFit = 0
  let tied = false
  for (const pairing of results ?? []) {
    const f = fit(sheet, pairing)
    if (f > bestFit) {
      best = pairing
      bestFit = f
      tied = false
    } else if (f === bestFit && f > 0) {
      tied = true
    }
  }
  if (best && bestFit >= MATCH_AT && !tied) return { gameId: best.id, memberId: ownerIn(best, owners) }

  // No pairing: whose name is on the sheet, when exactly one profile's full name is.
  const named = owners.filter((id) => {
    const name = names.get(id)
    return nameScore(sheet.whiteName, name) === 2 || nameScore(sheet.blackName, name) === 2
  })
  return { gameId: null, memberId: named.length === 1 ? named[0] : null }
}
