// src/areas/scanner/reviewModel.ts
//
// The review screen's logic, kept apart from React so each rule can be
// tested on its own (WS15 parts 3 and 4): which state each move is in and
// the words for it, the filters over the move list, which cell on the sheet
// each move came from and where that cell sits on the photo, the board at
// any move, the candidates for a misread move ranked by whether the later
// moves still work, and the game checks in words.
//
// Chess rules come only through src/lib/scanner/chessAdapter.ts, the one
// module that talks to chess.js. Nothing here corrects the reading: the
// reading stays as written and only the decoder chooses moves.
import { rankCandidates } from '@/lib/scanner/candidates'
import { createChessCache, legalMovesAt, type ChessCache } from '@/lib/scanner/chessAdapter'
import type { DecodedGame, DecodedMove, RawCell, RawScan } from '@/lib/scanner/types'
import { isPieceCode, type PieceCode } from './pieces'

// ── The reading, with where each cell sits ────────────────────────────

/**
 * Where a cell sits on the photo of its page, as fractions of the photo's
 * width and height (0 to 1, from the top left corner). The reading may add
 * it to each cell as an optional field named `place`; it carries no chess
 * knowledge, so the reading stays verbatim (SCANNER_SPEC.md section 3.1).
 * `page` is the page's number in the order the member added them, from 1;
 * a reading of one page leaves it out and tagPages() fills it in.
 */
export interface CellPlace {
  page?: number
  x: number
  y: number
  w: number
  h: number
}

/** A cell as written, with its optional place on the photo. */
export type PlacedCell = RawCell & { place?: CellPlace }

/** One cell of the sheet in reading order: its row, its column and what is written there. */
export interface CellRef {
  /** Index in reading order: row by row, White then Black. */
  slot: number
  row: number
  column: 'white' | 'black'
  /** null: the cell is blank. */
  cell: PlacedCell | null
}

/** A place the reading gave that is a real box on the photo, or null. */
export function placeOf(cell: PlacedCell | null | undefined): CellPlace | null {
  const place = cell?.place
  if (!place || typeof place !== 'object') return null
  const { x, y, w, h } = place
  const inUnit = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1
  if (![x, y, w, h].every(inUnit) || w <= 0 || h <= 0) return null
  return place
}

/**
 * Each page's reading with its page number written into every place, so a
 * place still names its page once mergePages() has joined the pages. Pages
 * are numbered from 1 in the order the member added them.
 */
export function tagPages(pages: readonly RawScan[]): RawScan[] {
  return pages.map((page, index) => ({
    ...page,
    rows: page.rows.map((row) => ({
      ...row,
      white: withPage(row.white, index + 1),
      black: withPage(row.black, index + 1),
    })),
  }))
}

function withPage(cell: PlacedCell | null, page: number): PlacedCell | null {
  if (!cell || !placeOf(cell)) return cell
  return cell.place!.page === undefined ? { ...cell, place: { ...cell.place!, page } } : cell
}

/** Every cell of the sheet in reading order, blanks included. */
export function slotsOf(scan: RawScan): CellRef[] {
  const rows = [...scan.rows].sort((a, b) => a.n - b.n)
  const slots: CellRef[] = []
  for (const row of rows) {
    slots.push({ slot: slots.length, row: row.n, column: 'white', cell: row.white as PlacedCell | null })
    slots.push({ slot: slots.length, row: row.n, column: 'black', cell: row.black as PlacedCell | null })
  }
  return slots
}

/** How far ahead a move's writing is looked for, past cells the decoder skipped. */
const ALIGN_LOOKAHEAD = 6

/**
 * The cell each move came from, by ply (index ply - 1). The decoder says
 * what was written for each move (sourceRaw) but not which cell, since it
 * may skip a stray cell or put in a move the player left out. So the cells
 * are walked in order and each move takes the next cell holding its
 * writing; a move worked out for a blank cell takes that blank; a move put
 * in between cells has none.
 */
export function cellsForMoves(scan: RawScan, game: DecodedGame): Array<CellRef | null> {
  const slots = slotsOf(scan)
  const found: Array<CellRef | null> = []
  let next = 0
  for (const move of game.moves) {
    if (move.sourceRaw === null) {
      const here = slots[next]
      if (here && (here.cell === null || here.cell.raw.trim() === '')) {
        found.push(here)
        next += 1
      } else {
        found.push(null)
      }
      continue
    }
    let match = -1
    for (let i = next; i < Math.min(slots.length, next + ALIGN_LOOKAHEAD); i++) {
      if (slots[i]!.cell?.raw === move.sourceRaw) {
        match = i
        break
      }
    }
    if (match === -1) {
      found.push(null)
    } else {
      found.push(slots[match]!)
      next = match + 1
    }
  }
  return found
}

/** The first written cell after the last cell a move came from: where a game cut short stopped. */
export function nextCellAfter(scan: RawScan, cells: ReadonlyArray<CellRef | null>): CellRef | null {
  const slots = slotsOf(scan)
  const last = cells.reduce((max, ref) => (ref && ref.slot > max ? ref.slot : max), -1)
  for (let i = last + 1; i < slots.length; i++) {
    if (slots[i]!.cell && slots[i]!.cell!.raw.trim() !== '') return slots[i]!
  }
  return null
}

// ── Where things sit on the photo ────────────────────────────────────

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
const percent = (n: number) => `${Math.round(n * 100000) / 1000}%`

/** A place widened by `pad` on every side and kept on the photo. */
function padded(place: CellPlace, pad: number) {
  const left = clamp01(place.x - pad)
  const top = clamp01(place.y - pad)
  const right = clamp01(place.x + place.w + pad)
  const bottom = clamp01(place.y + place.h + pad)
  return { left, top, width: right - left, height: bottom - top }
}

/** The outline around a cell on its photo, as CSS percentages of the photo. */
export function outlineBox(place: CellPlace, pad = 0.004): { left: string; top: string; width: string; height: string } {
  const box = padded(place, pad)
  return { left: percent(box.left), top: percent(box.top), width: percent(box.width), height: percent(box.height) }
}

/**
 * The crop of one cell from its photo, as a background drawn into a box:
 * the photo scaled so the cell (with a little of the sheet around it) fills
 * the box. `aspect` is the photo's width over its height, when known; a
 * scoresheet page is about 0.77 (US Letter, upright).
 */
export function cropStyle(
  place: CellPlace,
  aspect = 8.5 / 11,
  pad = 0.012,
): { backgroundSize: string; backgroundPosition: string; aspectRatio: string } {
  const box = padded(place, pad)
  const along = (start: number, size: number) => (size >= 1 ? 0 : start / (1 - size))
  return {
    backgroundSize: `${percent(1 / box.width)} ${percent(1 / box.height)}`,
    backgroundPosition: `${percent(along(box.left, box.width))} ${percent(along(box.top, box.height))}`,
    aspectRatio: `${Math.round(((box.width * aspect) / box.height) * 1000) / 1000}`,
  }
}

// ── Moves in words ───────────────────────────────────────────────────

export type Side = 'White' | 'Black'

export const moveNumber = (ply: number) => Math.ceil(ply / 2)
export const sideOf = (ply: number): Side => (ply % 2 === 1 ? 'White' : 'Black')

/** "Move 13 · Black"; the start of the game before any move. */
export function positionLabel(ply: number): string {
  return ply <= 0 ? 'Start · before move 1' : `Move ${moveNumber(ply)} · ${sideOf(ply)}`
}

/** "13. Nf3" for White, "13… Qxd7" for Black. */
export function sanLabel(ply: number, san: string): string {
  return ply % 2 === 1 ? `${moveNumber(ply)}. ${san}` : `${moveNumber(ply)}… ${san}`
}

const PIECE_WORDS: Readonly<Record<string, string>> = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight' }
const PROMOTION_WORDS: Readonly<Record<string, string>> = { Q: 'a queen', R: 'a rook', B: 'a bishop', N: 'a knight' }

/**
 * A move's shorthand in plain words, its companion where it first shows:
 * "Qxd7+" is "Queen takes on d7, check"; "O-O" is "Castles kingside".
 */
export function describeSan(san: string): string {
  const check = san.endsWith('#') ? ', checkmate' : san.endsWith('+') ? ', check' : ''
  const bare = san.replace(/[+#!?]+$/, '')
  if (/^O-O-O$/.test(bare)) return `Castles queenside${check}`
  if (/^O-O$/.test(bare)) return `Castles kingside${check}`
  const m = /^([KQRBN])?([a-h]?[1-8]?)(x)?([a-h][1-8])(?:=([QRBN]))?$/.exec(bare)
  if (!m) return san
  const [, piece, , takes, to, promotion] = m
  const who = piece ? PIECE_WORDS[piece] : 'Pawn'
  const verb = takes ? 'takes on' : 'to'
  const becomes = promotion ? `, becomes ${PROMOTION_WORDS[promotion]}` : ''
  return `${who} ${verb} ${to}${becomes}${check}`
}

// ── Each move's state ────────────────────────────────────────────────

/**
 * A move's state on the review. as-read: the writing was a legal move as it
 * stands, so it carries no mark. The other three are shown in words beside
 * their colour: Check this (--mark-warn), Fixed automatically (a dashed
 * outline, no fill) and You checked (--mark-ok). Today's legend maps onto
 * them: "Check this move" is Check this, "Read differently from the sheet"
 * is Fixed automatically, "Fixed by you" is You checked.
 */
export type MoveState = 'as-read' | 'fixed-automatically' | 'check-this' | 'you-checked'

export const MOVE_STATE_WORDS: Readonly<Record<MoveState, string>> = {
  'as-read': 'As written',
  'fixed-automatically': 'Fixed automatically',
  'check-this': 'Check this',
  'you-checked': 'You checked',
}

export function moveState(move: DecodedMove, fixed: ReadonlySet<number>): MoveState {
  if (fixed.has(move.ply) || move.status === 'user-fixed') return 'you-checked'
  if (move.status === 'flagged' || move.status === 'guessed') return 'check-this'
  if (move.status === 'corrected') return 'fixed-automatically'
  return 'as-read'
}

export interface ReviewMove {
  ply: number
  san: string
  state: MoveState
  /** A Check this the member set aside with Skip for now. */
  skipped: boolean
  move: DecodedMove
  cell: CellRef | null
}

export function reviewMoves(
  game: DecodedGame,
  fixed: ReadonlySet<number>,
  skipped: ReadonlySet<number>,
  cells: ReadonlyArray<CellRef | null>,
): ReviewMove[] {
  return game.moves.map((move, i) => {
    const state = moveState(move, fixed)
    return { ply: move.ply, san: move.san, state, skipped: state === 'check-this' && skipped.has(move.ply), move, cell: cells[i] ?? null }
  })
}

/** The words a move's button carries beside its colour, or null for a move read as written. */
export function stateWords(move: Pick<ReviewMove, 'state' | 'skipped'>): string | null {
  if (move.state === 'as-read') return null
  const words = MOVE_STATE_WORDS[move.state]
  return move.skipped ? `${words} · skipped` : words
}

// ── Filters ──────────────────────────────────────────────────────────

export type MoveFilter = 'all' | 'needs-look' | 'fixed-automatically' | 'you-checked'

export const MOVE_FILTERS: ReadonlyArray<{ id: MoveFilter; label: string }> = [
  { id: 'all', label: 'All moves' },
  { id: 'needs-look', label: 'Needs a look' },
  { id: 'fixed-automatically', label: 'Fixed automatically' },
  { id: 'you-checked', label: 'You checked' },
]

export function matchesFilter(move: Pick<ReviewMove, 'state'>, filter: MoveFilter): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'needs-look':
      return move.state === 'check-this'
    default:
      return move.state === filter
  }
}

export function filterCounts(moves: readonly ReviewMove[]): Record<MoveFilter, number> {
  const counts: Record<MoveFilter, number> = { all: 0, 'needs-look': 0, 'fixed-automatically': 0, 'you-checked': 0 }
  for (const move of moves) {
    for (const { id } of MOVE_FILTERS) if (matchesFilter(move, id)) counts[id] += 1
  }
  return counts
}

/** What a filter that matches nothing says. */
export const EMPTY_FILTER_WORDS: Readonly<Record<MoveFilter, string>> = {
  all: 'No moves were worked out from this sheet yet.',
  'needs-look': 'Nothing to check. Tap any move to change it.',
  'fixed-automatically': 'Nothing was fixed automatically.',
  'you-checked': "You haven't checked or changed a move yet.",
}

export interface ReviewRow {
  n: number
  white?: ReviewMove
  black?: ReviewMove
}

/**
 * The scoresheet's rows, White and Black side by side. Under a filter a row
 * stays when either of its moves matches, so the pair still reads as the
 * sheet has it.
 */
export function rowsOf(moves: readonly ReviewMove[], filter: MoveFilter = 'all'): ReviewRow[] {
  const rows: ReviewRow[] = []
  for (const move of moves) {
    const n = moveNumber(move.ply)
    const last = rows[rows.length - 1]
    const row = last && last.n === n ? last : { n }
    if (row !== last) rows.push(row)
    if (move.ply % 2 === 1) row.white = move
    else row.black = move
  }
  if (filter === 'all') return rows
  return rows.filter((row) => [row.white, row.black].some((m) => m && matchesFilter(m, filter)))
}

/** The moves still marked Check this, in order. */
export function flaggedPlies(moves: readonly ReviewMove[]): number[] {
  return moves.filter((m) => m.state === 'check-this').map((m) => m.ply)
}

export interface FlagSummary {
  /** Moves still marked Check this, skipped ones included. */
  open: number
  skipped: number
  clear: boolean
  words: string
}

/** "All clear", "Check · 1 move left", "Check · 2 moves left · 1 skipped" or "Check · 1 skipped". */
export function flagSummary(moves: readonly ReviewMove[]): FlagSummary {
  const open = moves.filter((m) => m.state === 'check-this').length
  const skipped = moves.filter((m) => m.skipped).length
  const left = open - skipped
  if (open === 0) return { open, skipped, clear: true, words: 'All clear · every move checked' }
  const parts = ['Check']
  if (left > 0) parts.push(`${left} ${left === 1 ? 'move' : 'moves'} left`)
  if (skipped > 0) parts.push(`${skipped} skipped`)
  return { open, skipped, clear: false, words: parts.join(' · ') }
}

/** From this many open flags the fix panel offers "Walk through them one by one". */
export const MANY_FLAGS = 3

/**
 * The plies the stepper walks: the flags open when the walk began and any
 * that are open now, in order, so a fix that clears later flags (or raises
 * new ones) keeps the count honest without moving the member's place.
 */
export function walkPlies(startedWith: readonly number[], openNow: readonly number[]): number[] {
  return [...new Set([...startedWith, ...openNow])].sort((a, b) => a - b)
}

// ── Stepping through the game ────────────────────────────────────────

export type NavStep = 'first' | 'back' | 'forward' | 'last'

/** The ply a step lands on; ply 0 is the start, `last` the final move. */
export function stepPly(ply: number, step: NavStep, last: number): number {
  switch (step) {
    case 'first':
      return 0
    case 'back':
      return Math.max(0, ply - 1)
    case 'forward':
      return Math.min(last, ply + 1)
    case 'last':
      return last
  }
}

/** "Cut the game here · keeps moves 1 to 12", or null for the first move, which has nothing before it. */
export function cutWords(ply: number): string | null {
  if (ply <= 1) return null
  const n = moveNumber(ply)
  if (ply % 2 === 0) {
    const before = n - 1
    return before === 0
      ? "Cut the game here · keeps White's move 1"
      : `Cut the game here · keeps moves 1 to ${before} and White's ${n}`
  }
  const kept = n - 1
  return kept === 1 ? 'Cut the game here · keeps move 1' : `Cut the game here · keeps moves 1 to ${kept}`
}

// ── The board ────────────────────────────────────────────────────────

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** A board as eight ranks from 8 down to 1, each eight files from a to h. */
export type Board = Array<Array<PieceCode | null>>

export function boardFromFen(fen: string): Board {
  const placement = fen.trim().split(/\s+/)[0] ?? ''
  const ranks = placement.split('/')
  const board: Board = []
  for (let r = 0; r < 8; r++) {
    const rank: Array<PieceCode | null> = []
    for (const ch of ranks[r] ?? '') {
      if (/[1-8]/.test(ch)) for (let i = 0; i < Number(ch); i++) rank.push(null)
      else if (isPieceCode(ch)) rank.push(ch)
    }
    while (rank.length < 8) rank.push(null)
    board.push(rank.slice(0, 8))
  }
  return board
}

const FILES = 'abcdefgh'

/** "e4" for the square at a rank row (0 is rank 8) and file column (0 is a). */
export function squareName(rankRow: number, fileCol: number): string {
  return `${FILES[fileCol]}${8 - rankRow}`
}

export function pieceAt(board: Board, square: string): PieceCode | null {
  const col = FILES.indexOf(square[0] ?? '')
  const row = 8 - Number(square[1])
  return board[row]?.[col] ?? null
}

/** The squares whose piece differs between two positions: where the last move went from and to. */
export function changedSquares(before: string, after: string): Set<string> {
  const a = boardFromFen(before)
  const b = boardFromFen(after)
  const changed = new Set<string>()
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) if (a[r]![f] !== b[r]![f]) changed.add(squareName(r, f))
  }
  return changed
}

/** The position after a ply (0: the start), worked out from the decoded moves. */
export function fenAfter(game: DecodedGame, ply: number, cache: ChessCache = createChessCache()): string {
  if (ply <= 0 || game.moves.length === 0) return game.moves[0]?.fenBefore ?? START_FEN
  const at = Math.min(ply, game.moves.length)
  const next = game.moves[at]
  if (next) return next.fenBefore
  const last = game.moves[at - 1]!
  return cache.applyMove(last.fenBefore, last.san)
}

/** A board's text alternative: the move its position follows, in shorthand and in words. */
export function boardLabel(game: DecodedGame, ply: number): string {
  const move = ply > 0 ? game.moves[ply - 1] : undefined
  if (!move) return 'Board at the start of the game, before move 1'
  return `Board after move ${moveNumber(ply)}, ${sideOf(ply)}: ${move.san}, ${describeSan(move.san)}`
}

// ── Candidates for a misread move ────────────────────────────────────

/** A move with its check and capture marks taken off, castling with letter Os, any case: "nf3" finds Nxf3+. */
export function looseSan(san: string): string {
  return san.replace(/[+#!?x:]/g, '').replace(/0/g, 'O').toLowerCase()
}

/** Legal moves that start like what the member typed. */
export function matchTyped(legal: readonly string[], query: string): string[] {
  const q = looseSan(query.trim())
  if (q === '') return [...legal]
  return legal.filter((san) => looseSan(san).startsWith(q))
}

/** The one legal move the member's typing names: an exact match, or the only one that starts that way. */
export function pickTyped(legal: readonly string[], query: string): string | null {
  const q = looseSan(query.trim())
  if (q === '') return null
  const exact = legal.find((san) => looseSan(san) === q)
  if (exact) return exact
  const starts = matchTyped(legal, query)
  return starts.length === 1 ? starts[0]! : null
}

export interface FixCandidate {
  san: string
  /** The move the decoder chose: "Our reading". */
  isCurrent: boolean
  /** How many of the later moves still work after this one, in order. */
  laterWorking: number
  laterTotal: number
  allWork: boolean
  /** In words: "Legal here, but then 15. Bxd7+ would capture nothing". */
  reason: string
  /** The decoder's own score for it, 0 to 1, for ties. */
  score: number
}

/** The most candidates the panel lists. */
export const MAX_CANDIDATES = 5

/**
 * The moves a misread cell could be, ranked by whether the later moves still
 * work after each one. The pool is the decoder's chosen move and its
 * alternatives, legal in the position; when that gives fewer than three,
 * the legal moves closest to the writing are added. Each is then played and
 * the later moves replayed after it, as written by the decoder, until one
 * no longer fits; the reason says which, and why, in words.
 */
export function rankFixCandidates(
  game: DecodedGame,
  move: DecodedMove,
  cell: Pick<RawCell, 'raw' | 'alts'> | null,
): FixCandidate[] {
  const cache = createChessCache()
  const legal = cache.legalSans(move.fenBefore)
  const scores = new Map<string, number>()
  const pool: string[] = []
  const add = (san: string, score: number) => {
    if (!san || !legal.includes(san) || scores.has(san)) return
    scores.set(san, score)
    pool.push(san)
  }
  add(move.san, move.confidence)
  for (const alt of move.alternatives) add(alt.san, alt.score)
  if (pool.length < 3 && cell && cell.raw.trim() !== '') {
    for (const near of rankCandidates(legal, cell)) {
      if (pool.length >= 4) break
      add(near.san, Math.exp(-near.cost))
    }
  }

  const later = game.moves.filter((m) => m.ply > move.ply)
  const ranked = pool.map((san, order) => ({ candidate: replayAfter(cache, move, san, scores.get(san) ?? 0, later), order }))
  ranked.sort(
    (a, b) =>
      Number(b.candidate.allWork) - Number(a.candidate.allWork) ||
      b.candidate.laterWorking - a.candidate.laterWorking ||
      b.candidate.score - a.candidate.score ||
      a.order - b.order,
  )
  return ranked.slice(0, MAX_CANDIDATES).map((r) => r.candidate)
}

/** One candidate played, and the later moves replayed after it until one no longer fits. */
function replayAfter(cache: ChessCache, at: DecodedMove, san: string, score: number, rest: readonly DecodedMove[]): FixCandidate {
  let fen = cache.applyMove(at.fenBefore, san)
  let working = 0
  let reason =
    rest.length > 0
      ? 'Legal here, and every later move still works'
      : at.san === ''
        ? 'Legal here. The moves after it are worked out again when you confirm'
        : 'Legal here, and it is the last move'
  for (const next of rest) {
    // Only the check marks may differ: a capture that is now a plain move, or
    // the other way round, is a different move.
    const fit = cache.legalSans(fen).find((o) => bareSan(o) === bareSan(next.san))
    if (!fit) {
      reason = `Legal here, but then ${sanLabel(next.ply, next.san)} ${whyNot(fen, next.san)}`
      break
    }
    fen = cache.applyMove(fen, fit)
    working += 1
  }
  return {
    san,
    isCurrent: san === at.san,
    laterWorking: working,
    laterTotal: rest.length,
    allWork: working === rest.length,
    reason,
    score,
  }
}

/** A move without its check or mate mark. */
const bareSan = (san: string) => san.replace(/[+#!?]+$/, '')

/** Why a later move no longer fits the position, in words. */
function whyNot(fen: string, san: string): string {
  const bare = san.replace(/[+#!?]+$/, '')
  const to = /([a-h][1-8])(?:=[QRBN])?$/.exec(bare)?.[1]
  if (bare.includes('x') && to) {
    const enPassant = fen.trim().split(/\s+/)[3]
    const pawnTakes = /^[a-h]x/.test(bare)
    if (!pieceAt(boardFromFen(fen), to) && !(pawnTakes && enPassant === to)) return 'would capture nothing'
  }
  return "isn't possible any more"
}

/** What the sheet has in a cell, in words, above "Which move is it?". */
export function writtenWords(cell: PlacedCell | null): string {
  const raw = cell?.raw.trim() ?? ''
  if (!cell || raw === '') return 'Blank on the sheet.'
  if (cell.struck) return `Crossed out on the sheet: “${raw}”.`
  if (cell.confidence === 'low') return `Smudged on the sheet: “${raw}”.`
  return `Written on the sheet: “${raw}”.`
}

/** Every legal move before a ply, for "Something else? Type the move". */
export function legalBefore(move: Pick<DecodedMove, 'fenBefore'>): string[] {
  return legalMovesAt(move.fenBefore)
}

/**
 * The move after the last one the decoder could follow, when the game was
 * cut short: a stand-in with no move chosen yet, its candidates the legal
 * moves closest to what is written in the next cell.
 */
export function nextMoveAfterCut(game: DecodedGame, cell: CellRef | null): DecodedMove {
  const ply = game.moves.length + 1
  const fenBefore = fenAfter(game, game.moves.length)
  const raw = cell?.cell?.raw ?? null
  const alternatives = raw
    ? rankCandidates(createChessCache().legalSans(fenBefore), { raw, alts: cell?.cell?.alts })
        .slice(0, MAX_CANDIDATES)
        .map((c) => ({ san: c.san, score: Math.exp(-c.cost) }))
    : []
  return { ply, san: '', sourceRaw: raw, confidence: 0, status: 'flagged', alternatives, fenBefore }
}

// ── Game checks ──────────────────────────────────────────────────────

export type WrittenResult = '1-0' | '0-1' | '1/2-1/2'

/** The result written on the sheet, read the way the decoder reads it, or null. */
export function readResult(raw: string | null | undefined): WrittenResult | null {
  if (!raw) return null
  const s = raw.trim().toLowerCase().replace(/\s+/g, '')
  if (s === '1-0') return '1-0'
  if (s === '0-1') return '0-1'
  if (['1/2-1/2', '1/2', '½-½', '½', 'draw'].includes(s)) return '1/2-1/2'
  return null
}

/** A result as the site writes it: a draw is ½-½. */
export function formatResult(result: string | null | undefined): string {
  if (result === '1/2-1/2') return '½-½'
  if (result === '1-0' || result === '0-1') return result
  return 'no result'
}

/** The first ply at which some position comes up for the third time, or null. */
export function thirdRepetition(game: DecodedGame, cache: ChessCache = createChessCache()): number | null {
  const seen = new Map<string, number>()
  const key = (fen: string) => fen.trim().split(/\s+/).slice(0, 4).join(' ')
  for (let ply = 0; ply <= game.moves.length; ply++) {
    const k = key(fenAfter(game, ply, cache))
    const count = (seen.get(k) ?? 0) + 1
    seen.set(k, count)
    if (count === 3) return ply
  }
  return null
}

export type FinalOutcome = 'white-mates' | 'black-mates' | 'stalemate' | 'none'

/** How the final position ends the game, if it does. */
export function finalOutcome(game: DecodedGame, cache: ChessCache = createChessCache()): FinalOutcome {
  const last = game.moves[game.moves.length - 1]
  if (!last) return 'none'
  if (last.san.endsWith('#')) return last.ply % 2 === 1 ? 'white-mates' : 'black-mates'
  if (cache.legalSans(fenAfter(game, game.moves.length, cache)).length === 0) return 'stalemate'
  return 'none'
}

export type CheckAction = 'keep-result' | 'edit-details' | 'keep-first' | 'fix-next'

export interface GameCheck {
  id: 'legal' | 'repetition' | 'result'
  tone: 'ok' | 'warn'
  words: string
  actions: CheckAction[]
}

export interface CutShort {
  /** "We could follow the game to move 24. Keep the first 24 moves, or fix move 25." */
  words: string
  keepLabel: string
  fixLabel: string
  /** The ply to fix: the first one the decoder could not follow. */
  nextPly: number
}

/** The words for a game the decoder could follow only part of the way, or null. */
export function cutShort(game: DecodedGame): CutShort | null {
  if (game.truncatedAtPly === undefined) return null
  const done = game.moves.length
  const nextPly = done + 1
  if (done === 0) {
    return {
      words: "We couldn't follow the game from its first move. Fix move 1 to start it.",
      keepLabel: '',
      fixLabel: 'Fix move 1',
      nextPly,
    }
  }
  const reached = done % 2 === 0 ? `move ${done / 2}` : `White's move ${moveNumber(done)}`
  const keepLabel = done % 2 === 0
    ? done === 2 ? 'Keep the first move' : `Keep the first ${done / 2} moves`
    : `Keep the moves up to White's ${moveNumber(done)}`
  const fixLabel = nextPly % 2 === 1 ? `Fix move ${moveNumber(nextPly)}` : `Fix Black's move ${moveNumber(nextPly)}`
  const fixLower = fixLabel.charAt(0).toLowerCase() + fixLabel.slice(1)
  return { words: `We could follow the game to ${reached}. ${keepLabel}, or ${fixLower}.`, keepLabel, fixLabel, nextPly }
}

export interface CheckOptions {
  /** The result written on the sheet, or given in Edit game details. */
  writtenResult: string | null | undefined
  /** The member chose "Keep 1-0 as written". */
  resultKept?: boolean
  /** The member cut the game at this ply. */
  cutAt?: number | null
}

/**
 * The three game checks, each in words with a tick or a warning: every move
 * legal in order; no position three times; the written result against the
 * final position. A draw reads ½-½.
 */
export function gameChecks(game: DecodedGame, options: CheckOptions): GameCheck[] {
  const cache = createChessCache()
  const written = readResult(options.writtenResult)
  const short = cutShort(game)
  const checks: GameCheck[] = []

  if (game.moves.length === 0 && !short) {
    checks.push({ id: 'legal', tone: 'warn', words: "We couldn't work out any legal moves from this sheet.", actions: [] })
  } else if (short) {
    checks.push({ id: 'legal', tone: 'warn', words: short.words, actions: short.keepLabel ? ['keep-first', 'fix-next'] : ['fix-next'] })
  } else {
    const upTo = options.cutAt ? ', up to where you cut the game' : ''
    checks.push({ id: 'legal', tone: 'ok', words: `Every move is legal, in the order written${upTo}.`, actions: [] })
  }

  const third = thirdRepetition(game, cache)
  if (third === null) {
    checks.push({ id: 'repetition', tone: 'ok', words: 'No position comes up three times.', actions: [] })
  } else {
    const after = third === 0 ? 'the start' : sanLabel(third, game.moves[third - 1]!.san)
    checks.push(
      written === '1/2-1/2'
        ? { id: 'repetition', tone: 'ok', words: `The position after ${after} comes up three times, which fits the draw written on the sheet, ½-½.`, actions: [] }
        : { id: 'repetition', tone: 'warn', words: `The position after ${after} comes up three times. Either player could have claimed a draw there.`, actions: [] },
    )
  }

  checks.push(resultCheck(game, written, options, short !== null, cache))
  return checks
}

function resultCheck(
  game: DecodedGame,
  written: WrittenResult | null,
  options: CheckOptions,
  isShort: boolean,
  cache: ChessCache,
): GameCheck {
  const id = 'result' as const
  if (!written) {
    return { id, tone: 'warn', words: 'No result is written on the sheet. Add it in Edit game details.', actions: ['edit-details'] }
  }
  const shown = formatResult(written)
  if (isShort) {
    return { id, tone: 'warn', words: `The sheet says ${shown}. We'll check it against the final position once the game runs to its end.`, actions: [] }
  }
  const outcome = finalOutcome(game, cache)
  const last = game.moves[game.moves.length - 1]
  if (outcome === 'white-mates' || outcome === 'black-mates') {
    const mate = sanLabel(last!.ply, last!.san)
    const expected = outcome === 'white-mates' ? '1-0' : '0-1'
    return written === expected
      ? { id, tone: 'ok', words: `${mate} is checkmate, which matches the result written on the sheet, ${shown}.`, actions: [] }
      : { id, tone: 'warn', words: `${mate} is checkmate for ${outcome === 'white-mates' ? 'White' : 'Black'}, but the sheet says ${shown}.`, actions: ['edit-details'] }
  }
  if (outcome === 'stalemate') {
    return written === '1/2-1/2'
      ? { id, tone: 'ok', words: 'The game ends in stalemate, which matches the result written on the sheet, ½-½.', actions: [] }
      : { id, tone: 'warn', words: `The game ends in stalemate, a draw, but the sheet says ${shown}.`, actions: ['edit-details'] }
  }
  if (written === '1/2-1/2') {
    return { id, tone: 'ok', words: 'The sheet says ½-½: a draw agreed or claimed at the board.', actions: [] }
  }
  if (options.resultKept) {
    return { id, tone: 'ok', words: `Keeping ${shown} as written. The last move isn't checkmate; resignations happen.`, actions: [] }
  }
  return {
    id,
    tone: 'warn',
    words: `The sheet says ${shown}, and the last move isn't checkmate. Resignations happen.`,
    actions: ['keep-result'],
  }
}
