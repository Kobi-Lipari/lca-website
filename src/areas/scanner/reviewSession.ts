// src/areas/scanner/reviewSession.ts
//
// The member's fixes to one game, and the game they give (WS15 part 4).
//
// A fix is one of three things: a move confirmed or changed (Confirm), the
// game cut at a move (Cut the game here), or the written result kept when
// the last move isn't checkmate (Keep 1-0 as written). Confirm keeps
// everything before the move and works the rest out again in the browser,
// through the decoder with the moves so far forced (forcedSans); nothing is
// sent anywhere to do it. Undo last change puts back the game as it was
// before the last fix.
//
// The fixes are kept in order, so the same game opened on another device
// replays them onto the same reading and lands on the same game
// (replayFixes). A page sends the list to the draft whenever it changes
// (onFixesChange) and, offline, keeps it in this browser until it can
// (offlineQueue.ts).
import { useCallback, useEffect, useRef, useState } from 'react'

import { decodeInBackground } from '@/lib/scanner/decodeInBackground'
import type { DecodedGame, RawScan } from '@/lib/scanner/types'
import { fenAfter, moveState } from './reviewModel'

export type ReviewFix =
  | { kind: 'move'; ply: number; san: string }
  | { kind: 'cut'; ply: number }
  | { kind: 'keep-result' }

/** Works a game out from the reading, with the member's moves forced from the start. */
export type DecodeFn = (scan: RawScan, forcedSans?: string[]) => Promise<DecodedGame>

/** The game as the member's fixes have left it. */
export interface ReviewSnapshot {
  game: DecodedGame
  /** Plies the member confirmed or changed: You checked. */
  fixed: ReadonlySet<number>
  /** The ply the member cut the game at, or null. */
  cutAt: number | null
  /** The member chose to keep the written result as it is. */
  resultKept: boolean
}

/** What a page sends with the fixes, so the draft can say how many flags are left without decoding. */
export interface ReviewSummary {
  flagsOpen: number
  moveCount: number
  sans: string[]
  finalFen: string
}

export function startSnapshot(game: DecodedGame): ReviewSnapshot {
  return { game, fixed: new Set(), cutAt: null, resultKept: false }
}

export function summarize(snapshot: ReviewSnapshot): ReviewSummary {
  const { game, fixed } = snapshot
  const flagsOpen = game.moves.filter((m) => moveState(m, fixed) === 'check-this').length + (game.truncatedAtPly !== undefined ? 1 : 0)
  return {
    flagsOpen,
    moveCount: game.moves.length,
    sans: game.moves.map((m) => m.san),
    finalFen: fenAfter(game, game.moves.length),
  }
}

/** One fix applied to a game. A changed move decodes the rest of the game again. */
export async function applyFix(
  snapshot: ReviewSnapshot,
  scan: RawScan,
  fix: ReviewFix,
  decode: DecodeFn,
): Promise<ReviewSnapshot> {
  const { game } = snapshot
  if (fix.kind === 'keep-result') return { ...snapshot, resultKept: true }

  if (fix.kind === 'cut') {
    const ply = Math.max(1, Math.min(fix.ply, game.moves.length + 1))
    return {
      ...snapshot,
      game: { ...game, moves: game.moves.slice(0, ply - 1), truncatedAtPly: undefined },
      fixed: new Set([...snapshot.fixed].filter((p) => p < ply)),
      cutAt: ply,
    }
  }

  const { ply, san } = fix
  if (ply < 1 || ply > game.moves.length + 1) throw new Error(`There is no move ${ply} to fix.`)
  // Fixes after this move are dropped: the positions they were made in may
  // no longer come up once the rest of the game is worked out again.
  const fixed = new Set([...snapshot.fixed].filter((p) => p < ply))
  fixed.add(ply)

  // Confirming the move already there changes nothing after it: the
  // decoder's own line already agrees with it.
  if (game.moves[ply - 1]?.san === san) return { ...snapshot, fixed }

  const forced = [...game.moves.slice(0, ply - 1).map((m) => m.san), san]
  const next = await decode(scan, forced)
  return { ...snapshot, game: next, fixed, cutAt: null }
}

/** The fixes replayed in order onto a first decode: how a draft opens the same on every device. */
export async function replayFixes(
  scan: RawScan,
  fixes: readonly ReviewFix[],
  decode: DecodeFn,
  firstDecode?: DecodedGame,
): Promise<ReviewSnapshot> {
  let snapshot = startSnapshot(firstDecode ?? (await decode(scan)))
  for (const fix of fixes) snapshot = await applyFix(snapshot, scan, fix, decode)
  return snapshot
}

interface SessionState {
  snapshot: ReviewSnapshot
  fixes: ReviewFix[]
  /** Moves set aside with Skip for now; this browser only, and not a fix. */
  skipped: ReadonlySet<number>
  history: Array<{ snapshot: ReviewSnapshot; fixes: ReviewFix[]; skipped: ReadonlySet<number> }>
}

export interface ReviewSession {
  snapshot: ReviewSnapshot
  fixes: readonly ReviewFix[]
  skipped: ReadonlySet<number>
  /** Working the rest of the game out again: "Updating the rest of the game…". */
  updating: boolean
  /** The last change failed; the game is as it was before it. */
  error: string | null
  canUndo: boolean
  confirm: (ply: number, san: string) => Promise<boolean>
  cut: (ply: number) => Promise<boolean>
  keepResult: () => Promise<boolean>
  skip: (ply: number) => void
  undo: () => void
}

export const UPDATE_FAILED_WORDS = "Couldn't update the rest of the game. Nothing changed; try that move again, or undo your last change."

export interface UseReviewSessionOptions {
  scan: RawScan
  initial: ReviewSnapshot
  /** The fixes the initial snapshot already holds, when a draft was opened with some. */
  initialFixes?: readonly ReviewFix[]
  decode?: DecodeFn
  /** Called with every fix so far, and the summary, after each change and each undo. */
  onFixesChange?: (fixes: ReviewFix[], summary: ReviewSummary) => void
}

/** The review's fixes and the game they give, for one reading. */
export function useReviewSession({
  scan,
  initial,
  initialFixes = [],
  decode = decodeInBackground,
  onFixesChange,
}: UseReviewSessionOptions): ReviewSession {
  const [state, setState] = useState<SessionState>(() => ({
    snapshot: initial,
    fixes: [...initialFixes],
    skipped: new Set(),
    history: [],
  }))
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The latest state, for the async fix to build on (every change goes
  // through commit or skip, which keep it), and a guard so two fixes never
  // run at once.
  const latest = useRef(state)
  const busy = useRef(false)
  const notify = useRef(onFixesChange)
  useEffect(() => {
    notify.current = onFixesChange
  }, [onFixesChange])

  const commit = useCallback((next: SessionState) => {
    latest.current = next
    setState(next)
    notify.current?.(next.fixes, summarize(next.snapshot))
  }, [])

  const run = useCallback(
    async (fix: ReviewFix): Promise<boolean> => {
      if (busy.current) return false
      busy.current = true
      setError(null)
      const before = latest.current
      const slow = fix.kind === 'move' && before.snapshot.game.moves[fix.ply - 1]?.san !== fix.san
      if (slow) setUpdating(true)
      try {
        const snapshot = await applyFix(before.snapshot, scan, fix, decode)
        const from = fix.kind === 'keep-result' ? Infinity : fix.ply
        const skipped = new Set([...before.skipped].filter((p) => p < from && moveIsOpen(snapshot, p)))
        commit({
          snapshot,
          fixes: [...before.fixes, fix],
          skipped,
          history: [...before.history, { snapshot: before.snapshot, fixes: before.fixes, skipped: before.skipped }],
        })
        return true
      } catch {
        setError(UPDATE_FAILED_WORDS)
        return false
      } finally {
        busy.current = false
        setUpdating(false)
      }
    },
    [scan, decode, commit],
  )

  const skip = useCallback((ply: number) => {
    const current = latest.current
    if (current.skipped.has(ply)) return
    const next = { ...current, skipped: new Set([...current.skipped, ply]) }
    latest.current = next
    setState(next)
  }, [])

  const undo = useCallback(() => {
    if (busy.current) return
    const current = latest.current
    const previous = current.history[current.history.length - 1]
    if (!previous) return
    setError(null)
    commit({ ...previous, history: current.history.slice(0, -1) })
  }, [commit])

  return {
    snapshot: state.snapshot,
    fixes: state.fixes,
    skipped: state.skipped,
    updating,
    error,
    canUndo: state.history.length > 0,
    confirm: (ply, san) => run({ kind: 'move', ply, san }),
    cut: (ply) => run({ kind: 'cut', ply }),
    keepResult: () => run({ kind: 'keep-result' }),
    skip,
    undo,
  }
}

function moveIsOpen(snapshot: ReviewSnapshot, ply: number): boolean {
  const move = snapshot.game.moves[ply - 1]
  return move !== undefined && moveState(move, snapshot.fixed) === 'check-this'
}
