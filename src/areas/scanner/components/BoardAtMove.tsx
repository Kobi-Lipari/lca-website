// src/areas/scanner/components/BoardAtMove.tsx
//
// The board at one move of a scanned game (WS15 part 3, Scan-H): the
// position in piece images, never letters, with a text alternative naming
// the move the position follows. BoardNav steps through the game with First,
// Back, Forward and Last, and says where it is in words ("Move 13 · Black");
// the arrow keys, Home and End do the same while the focus is on it, so no
// dragging is ever needed.
//
// Until the game is worked out the board's space is kept, so nothing jumps
// when it arrives (the Loading state).
import type { KeyboardEvent } from 'react'
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from 'lucide-react'

import { cn } from '@/lib/utils'
import { PieceImage } from '../pieces'
import { boardFromFen, positionLabel, squareName, stepPly, type NavStep } from '../reviewModel'
import { FOCUS_RING, SQUARE_DARK, SQUARE_LIGHT, TARGET } from './reviewClasses'

export interface BoardAtMoveProps {
  /** The position as FEN; null while the game is being worked out. */
  fen: string | null
  /** The board's text alternative: "Board after move 13, Black: Qxd7, Queen takes on d7". */
  label: string
  /** Squares the last move went from and to, outlined. */
  highlight?: ReadonlySet<string>
  /** Black at the bottom. */
  flipped?: boolean
  className?: string
}

export function BoardAtMove({ fen, label, highlight, flipped = false, className }: BoardAtMoveProps) {
  if (fen === null) {
    return (
      <div
        data-slot="board-at-move"
        data-state="loading"
        className={cn('flex aspect-square w-full items-center justify-center rounded-md border border-hairline bg-surface-2', className)}
      >
        <p role="status" className="px-4 text-center text-sm text-ink-muted">
          Working out the moves…
        </p>
      </div>
    )
  }

  const board = boardFromFen(fen)
  const order = [0, 1, 2, 3, 4, 5, 6, 7]
  const rows = flipped ? [...order].reverse() : order
  const cols = flipped ? [...order].reverse() : order

  return (
    <div
      data-slot="board-at-move"
      role="img"
      aria-label={label}
      className={cn('grid aspect-square w-full grid-cols-8 overflow-hidden rounded-md border border-hairline', className)}
    >
      {rows.map((r) =>
        cols.map((f) => {
          const square = squareName(r, f)
          const piece = board[r]![f]
          const moved = highlight?.has(square)
          return (
            <div
              key={square}
              data-square={square}
              data-moved={moved ? 'true' : undefined}
              className="relative"
              style={{
                backgroundColor: (r + f) % 2 === 0 ? SQUARE_LIGHT : SQUARE_DARK,
                boxShadow: moved ? 'inset 0 0 0 3px rgba(26, 39, 68, 0.75)' : undefined,
              }}
            >
              {piece && <PieceImage piece={piece} alt="" className="absolute inset-0 size-full" />}
            </div>
          )
        }),
      )}
    </div>
  )
}

export interface BoardNavProps {
  /** The ply the board shows; 0 is the start. */
  ply: number
  /** The last ply of the game. */
  lastPly: number
  onGo: (ply: number) => void
  disabled?: boolean
  className?: string
}

const STEPS: ReadonlyArray<{ step: NavStep; label: string; Icon: typeof ChevronFirst }> = [
  { step: 'first', label: 'First', Icon: ChevronFirst },
  { step: 'back', label: 'Back', Icon: ChevronLeft },
  { step: 'forward', label: 'Forward', Icon: ChevronRight },
  { step: 'last', label: 'Last', Icon: ChevronLast },
]

const KEY_STEPS: Readonly<Record<string, NavStep>> = {
  ArrowLeft: 'back',
  ArrowRight: 'forward',
  Home: 'first',
  End: 'last',
}

/** First · Back · Forward · Last, with where the board is in words. */
export function BoardNav({ ply, lastPly, onGo, disabled, className }: BoardNavProps) {
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = KEY_STEPS[event.key]
    if (!step || disabled) return
    event.preventDefault()
    onGo(stepPly(ply, step, lastPly))
  }

  const atStart = ply <= 0
  const atEnd = ply >= lastPly
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <p data-slot="board-position" className="text-sm font-semibold text-ink tabular-nums">
        {positionLabel(ply)}
      </p>
      <div role="group" aria-label="Step through the game" onKeyDown={onKeyDown} className="flex flex-wrap gap-2">
        {STEPS.map(({ step, label, Icon }) => {
          const off = disabled || ((step === 'first' || step === 'back') && atStart) || ((step === 'forward' || step === 'last') && atEnd)
          return (
            // aria-disabled rather than disabled, so a button that turns off
            // under the focus (Last, at the last move) keeps it.
            <button
              key={step}
              type="button"
              aria-disabled={off || undefined}
              onClick={() => {
                if (!off) onGo(stepPly(ply, step, lastPly))
              }}
              className={cn(
                TARGET,
                FOCUS_RING,
                'inline-flex items-center justify-center gap-1 rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 aria-disabled:opacity-50',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
