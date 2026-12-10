// src/areas/scanner/gamePgn.ts
//
// A saved game's PGN and the ways out of the site it opens (WS15 part 5):
// the PGN built from the checked moves and the game's details, with Event,
// Site, Date, Round, Board, White, Black, WhiteElo, BlackElo and Result; a
// PGN played back into its positions for the read-only viewer; the lichess
// analysis link; the file name; and the email link. Nothing here talks to
// the server: the browser that checked the game builds its PGN, and the
// server only replays it to make sure it is legal (domain/scanner/pgn.ts).
import { Chess } from 'chess.js'

import { buildPgn } from '@/lib/scanner/chessAdapter'
import { readResult } from './reviewModel'

/** The details a PGN's tags are filled from. */
export interface PgnDetails {
  whiteName?: string | null
  blackName?: string | null
  whiteRating?: number | null
  blackRating?: number | null
  eventName?: string | null
  round?: number | string | null
  board?: number | string | null
  /** 'YYYY-MM-DD'. */
  playedOn?: string | null
  result?: string | null
}

/** Where the game was played, as a PGN Site tag: the state, since a sheet names no city. */
export const PGN_SITE = 'Louisiana USA'

const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*'])

/** The result a PGN carries: the details' result when it reads as one, else unknown ('*'). */
export function pgnResult(result: string | null | undefined): '1-0' | '0-1' | '1/2-1/2' | '*' {
  if (result && RESULTS.has(result)) return result as '1-0' | '0-1' | '1/2-1/2' | '*'
  return readResult(result) ?? '*'
}

const present = (value: number | string | null | undefined) =>
  value === null || value === undefined || String(value).trim() === '' ? undefined : String(value).trim()

/** The tag pairs of a saved game, in the order PGN readers expect them. */
export function pgnTags(details: PgnDetails): Record<string, string | undefined> {
  const date = details.playedOn && /^\d{4}-\d{2}-\d{2}$/.test(details.playedOn) ? details.playedOn.replace(/-/g, '.') : '????.??.??'
  return {
    Event: present(details.eventName) ?? '?',
    Site: PGN_SITE,
    Date: date,
    Round: present(details.round) ?? '?',
    Board: present(details.board),
    White: present(details.whiteName) ?? '?',
    Black: present(details.blackName) ?? '?',
    WhiteElo: present(details.whiteRating),
    BlackElo: present(details.blackRating),
  }
}

/** The PGN of the checked moves with the game's details; the Result tag and the movetext agree. */
export function buildGamePgn(sans: readonly string[], details: PgnDetails): string {
  return buildPgn(sans, pgnTags(details), pgnResult(details.result))
}

/** A PGN played back: its moves and the position after each, the start first. */
export interface PlayedGame {
  sans: string[]
  /** fens[0] is the start; fens[ply] the position after that ply. */
  fens: string[]
  result: string | null
}

/** Plays a PGN back with chess.js, or null when it does not read as a game. */
export function playPgn(pgn: string): PlayedGame | null {
  const reader = new Chess()
  try {
    reader.loadPgn(pgn)
  } catch {
    return null
  }
  const history = reader.history({ verbose: true }) as Array<{ san: string; before: string; after: string }>
  const start = history[0]?.before ?? new Chess().fen()
  return {
    sans: history.map((m) => m.san),
    fens: [start, ...history.map((m) => m.after)],
    result: reader.getHeaders().Result ?? null,
  }
}

/** lichess opens its analysis board from the moves in the path, with no account and no call to its API. */
export function lichessUrl(sans: readonly string[]): string {
  return `https://lichess.org/analysis/pgn/${sans.map((san) => encodeURIComponent(san)).join('_')}`
}

function fileSafe(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
}

function surname(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  return fileSafe(words[words.length - 1] ?? '')
}

/** "Landry-vs-Shah-2026-10-24.pgn", or "scanned-game.pgn" when the sheet gave no names. */
export function pgnFileName(details: Pick<PgnDetails, 'whiteName' | 'blackName' | 'playedOn'>): string {
  const white = surname(details.whiteName)
  const black = surname(details.blackName)
  const players = white && black ? `${white}-vs-${black}` : 'scanned-game'
  const day = details.playedOn && /^\d{4}-\d{2}-\d{2}$/.test(details.playedOn) ? `-${details.playedOn}` : ''
  return `${players}${day}.pgn`
}

/** Email programs cut a mailto link off past about 2,000 characters, so the PGN goes in only when it fits. */
const MAILTO_LIMIT = 1900

/** A mailto: link with the game in it: the lichess link always, and the PGN when it fits. */
export function emailLink(pgn: string, sans: readonly string[], details: Pick<PgnDetails, 'whiteName' | 'blackName'>): string {
  const title = `${details.whiteName || 'White'} vs ${details.blackName || 'Black'}`
  const intro = `${title}, from a scoresheet scanned on louisianachess.org.\n\nPlay it through on lichess:\n${lichessUrl(sans)}`
  const build = (body: string) => `mailto:?subject=${encodeURIComponent(`Chess game: ${title}`)}&body=${encodeURIComponent(body)}`
  const withPgn = build(`${intro}\n\nPGN:\n${pgn}\n`)
  if (withPgn.length <= MAILTO_LIMIT) return withPgn
  return build(`${intro}\n\n(The PGN is too long for an email link. Download it and attach the file.)\n`)
}

/** Saves text as a file through a link the page clicks for the member. */
export function downloadText(fileName: string, text: string, type = 'application/x-chess-pgn'): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Revoked on the next tick: some browsers start the download after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
