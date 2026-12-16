// src/areas/scanner/components/kitPieces.ts
//
// The piece images the printed notation kit draws (WS15 part 8): the twelve
// cburnett files in src/assets/pieces/cburnett, imported here as addresses,
// with the piece names the cheat sheet writes beside each letter. The set's
// licence is recorded in src/assets/pieces/cburnett/LICENSE.md and credited
// on /scanner/kit (KIT_PIECE_CREDIT in kitSheets.ts).

import bB from '@/assets/pieces/cburnett/bB.svg'
import bK from '@/assets/pieces/cburnett/bK.svg'
import bN from '@/assets/pieces/cburnett/bN.svg'
import bP from '@/assets/pieces/cburnett/bP.svg'
import bQ from '@/assets/pieces/cburnett/bQ.svg'
import bR from '@/assets/pieces/cburnett/bR.svg'
import wB from '@/assets/pieces/cburnett/wB.svg'
import wK from '@/assets/pieces/cburnett/wK.svg'
import wN from '@/assets/pieces/cburnett/wN.svg'
import wP from '@/assets/pieces/cburnett/wP.svg'
import wQ from '@/assets/pieces/cburnett/wQ.svg'
import wR from '@/assets/pieces/cburnett/wR.svg'

/** A piece by its letter as a game record writes it: P for a pawn, which a move never writes. */
export type PieceLetter = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P'
export type PieceColor = 'w' | 'b'
/** A piece and its side, as the files are named: wK is White's king. */
export type PieceCode = `${PieceColor}${PieceLetter}`

export const KIT_PIECE_IMAGES: Record<PieceCode, string> = {
  wK, wQ, wR, wB, wN, wP,
  bK, bQ, bR, bB, bN, bP,
}

export const PIECE_NAMES: Record<PieceLetter, string> = {
  K: 'King',
  Q: 'Queen',
  R: 'Rook',
  B: 'Bishop',
  N: 'Knight',
  P: 'Pawn',
}

/** The piece a letter of a position's placement names (K is White's king, k is Black's), or null for anything else. */
export function pieceFromFen(ch: string): PieceCode | null {
  const letter = ch.toUpperCase()
  if (!(letter in PIECE_NAMES) || ch.length !== 1) return null
  return `${ch === letter ? 'w' : 'b'}${letter as PieceLetter}`
}

/** "White knight", for the words of a diagram. */
export function pieceWords(code: PieceCode): string {
  return `${code[0] === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[code[1] as PieceLetter].toLowerCase()}`
}

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const

/** The pieces of a position's placement (the first field of a FEN), by square. */
export function placement(fen: string): Map<string, PieceCode> {
  const pieces = new Map<string, PieceCode>()
  const ranks = fen.trim().split(/\s+/)[0].split('/')
  ranks.forEach((row, i) => {
    let file = 0
    for (const ch of row) {
      if (/\d/.test(ch)) { file += Number(ch); continue }
      const code = pieceFromFen(ch)
      if (code && file < 8) pieces.set(`${FILES[file]}${8 - i}`, code)
      file += 1
    }
  })
  return pieces
}

/**
 * The Opera Game, Paris, 1858, after 16. Qb8+ Nxb8: White to play 17. Rd8#.
 * test/unit/cheat-sheet.test.tsx plays the game with chess.js and checks
 * this is the position.
 */
export const OPERA_FINISH = '1n2kb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 w k - 0 17'
