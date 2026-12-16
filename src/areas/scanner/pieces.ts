// src/areas/scanner/pieces.ts
//
// The scanner's one piece set: cburnett, the flat pieces lichess draws, kept
// in src/assets/pieces/cburnett/ with its licence (GPL 2 or later; the credit
// is recorded beside the files and on /scanner/kit). Every board the scanner
// draws uses these images, never letters in discs and never chess.com's art.
//
// Each SVG is imported as a URL, so the build fingerprints it and a board
// draws it with a plain <img>. PieceImage is that <img>, written with
// createElement so this file stays a small module of data.
import { createElement, type ImgHTMLAttributes } from 'react'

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

/** A piece as FEN writes it: upper case for White, lower case for Black. */
export type PieceCode = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P' | 'k' | 'q' | 'r' | 'b' | 'n' | 'p'

export const PIECE_CODES: readonly PieceCode[] = ['K', 'Q', 'R', 'B', 'N', 'P', 'k', 'q', 'r', 'b', 'n', 'p']

/** Each piece's image URL. */
export const PIECE_SRC: Readonly<Record<PieceCode, string>> = {
  K: wK, Q: wQ, R: wR, B: wB, N: wN, P: wP,
  k: bK, q: bQ, r: bR, b: bB, n: bN, p: bP,
}

const KINDS: Readonly<Record<string, string>> = {
  k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn',
}

/** "White knight", "Black pawn": a piece in words. */
export function pieceName(code: PieceCode): string {
  const white = code === code.toUpperCase()
  return `${white ? 'White' : 'Black'} ${KINDS[code.toLowerCase()]}`
}

export function isPieceCode(value: string): value is PieceCode {
  return (PIECE_CODES as readonly string[]).includes(value)
}

type PieceImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'> & {
  piece: PieceCode
  /**
   * The words for the image. Left out, the piece is named ("White knight");
   * a board that names its position in words as a whole passes "" so each
   * square is not read out one by one.
   */
  alt?: string
}

/** One piece image. Never a letter: the image carries the piece. */
export function PieceImage({ piece, alt, ...rest }: PieceImageProps) {
  return createElement('img', {
    ...rest,
    src: PIECE_SRC[piece],
    alt: alt ?? pieceName(piece),
    draggable: false,
    'data-piece': piece,
  })
}
