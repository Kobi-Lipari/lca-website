// domain/scanner/pgn.ts
//
// The server's one chess check on a scanned game (WS15): a PGN the owner's
// browser sends is kept only when it replays as legal moves from the start.
// The server never decodes a sheet and never chooses a move; the decoder in
// the browser does that (scanner/SCANNER_SPEC.md sections 2.2 and 2.3). This
// only refuses a PGN that is not a game, so a shared link or a crosstable
// never plays through an illegal move.

import { Chess } from 'chess.js'

/** The longest PGN kept: a 200-move game with its headers comes well under it. */
export const MAX_PGN_LENGTH = 20_000

export type PgnReplay =
  | { ok: true; finalFen: string; plies: number; moveCount: number }
  | { ok: false; reason: string }

/**
 * Replays a PGN with chess.js. On success, the final position, the half-moves played and the moves as the sheet
 * numbers them (a game that stops after White's 24th move has 24).
 */
export function replayPgn(pgn: string): PgnReplay {
  if (pgn.trim() === '') return { ok: false, reason: 'The PGN is empty.' }
  if (pgn.length > MAX_PGN_LENGTH) return { ok: false, reason: 'The PGN is too long.' }
  const chess = new Chess()
  try {
    chess.loadPgn(pgn)
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'The PGN could not be read.' }
  }
  const plies = chess.history().length
  if (plies === 0) return { ok: false, reason: 'The PGN has no moves.' }
  return { ok: true, finalFen: chess.fen(), plies, moveCount: Math.ceil(plies / 2) }
}
