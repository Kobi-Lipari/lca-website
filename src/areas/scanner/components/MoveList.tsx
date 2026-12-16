// src/areas/scanner/components/MoveList.tsx
//
// Moves, in the review (WS15 part 3, Scan-H): the scoresheet's White and
// Black columns, the move numbers as row headers, and every move a button
// that opens it in the fix panel. A move's state is in words beside its
// colour: Check this on the --mark-warn tint, Fixed automatically in a dashed
// outline, You checked on --mark-ok; a move read exactly as written carries
// no mark. The filter chips (All moves · Needs a look · Fixed automatically ·
// You checked) narrow the list; the flags are a filter, never a queue.
//
// The arrow keys move between moves (Left and Right one move, Up and Down a
// row, Home and End the first and last), moving the board and the photo
// with them; Enter or a tap opens the move to fix.
import { useRef, type KeyboardEvent, type ReactNode } from 'react'

import { FilterChip } from '@/components/ui/filter-chip'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import {
  EMPTY_FILTER_WORDS,
  MOVE_FILTERS,
  filterCounts,
  matchesFilter,
  moveNumber,
  rowsOf,
  sideOf,
  stateWords,
  type MoveFilter,
  type MoveState,
  type ReviewMove,
} from '../reviewModel'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface MoveListProps {
  moves: readonly ReviewMove[]
  selectedPly: number
  filter: MoveFilter
  onFilterChange: (filter: MoveFilter) => void
  /** The keyboard moved to a move: select it. */
  onSelect: (ply: number) => void
  /** A move was tapped or chosen with Enter: open it to fix. */
  onOpen: (ply: number) => void
  /** The game line and its Edit game details, above the filters. */
  header?: ReactNode
  /** The rest of the game is being worked out again. */
  busy?: boolean
  className?: string
}

/**
 * Each state's mark, always drawn with its words: Check this on the
 * --mark-warn tint, You checked on --mark-ok, Fixed automatically as a
 * dashed outline with no fill (today's legend, in the same tokens). Kept in
 * this file so test/unit/contrast.test.ts reads each mark with its words.
 */
const STATE_MARK: Readonly<Record<MoveState, string>> = {
  'as-read': '',
  'check-this': 'bg-mark-warn text-warn-950',
  'you-checked': 'bg-mark-ok text-ok-950',
  'fixed-automatically': 'border border-dashed border-ink/40 text-ink',
}

const KEY_OFFSETS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }

export function MoveList({ moves, selectedPly, filter, onFilterChange, onSelect, onOpen, header, busy, className }: MoveListProps) {
  const body = useRef<HTMLTableSectionElement>(null)
  const counts = filterCounts(moves)
  const rows = rowsOf(moves, filter)
  const visible = rows.flatMap((r) => [r.white, r.black]).filter((m): m is ReviewMove => m !== undefined)

  function focusPly(ply: number) {
    body.current?.querySelector<HTMLButtonElement>(`button[data-ply="${ply}"]`)?.focus()
    onSelect(ply)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTableSectionElement>) {
    const from = Number((event.target as HTMLElement).dataset.ply)
    if (!Number.isFinite(from) || visible.length === 0) return
    let to: number | undefined
    if (event.key === 'Home') to = visible[0]!.ply
    else if (event.key === 'End') to = visible[visible.length - 1]!.ply
    else if (KEY_OFFSETS[event.key] !== undefined) {
      const want = from + KEY_OFFSETS[event.key]!
      to = visible.some((m) => m.ply === want) ? want : undefined
    }
    if (to === undefined) return
    event.preventDefault()
    focusPly(to)
  }

  return (
    <div data-slot="move-list" className={cn('flex flex-col gap-3', className)}>
      {header}
      <div role="group" aria-label="Show moves" className="flex flex-wrap gap-2">
        {MOVE_FILTERS.map(({ id, label }) => (
          <FilterChip
            key={id}
            label={label}
            count={counts[id]}
            pressed={filter === id}
            onPressedChange={(on) => onFilterChange(on || id === 'all' ? id : 'all')}
            className="h-12"
          />
        ))}
      </div>

      {rows.length === 0 ? (
        <p data-slot="move-list-empty" className="rounded-md border border-dashed border-hairline p-4 text-sm text-ink-muted">
          {EMPTY_FILTER_WORDS[filter]}
        </p>
      ) : (
        <Table aria-busy={busy || undefined} className={cn(busy && 'opacity-60')}>
          <TableHeader className="sr-only">
            <TableRow>
              <TableHead>Move</TableHead>
              <TableHead>White</TableHead>
              <TableHead>Black</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody ref={body} onKeyDown={onKeyDown}>
            {rows.map((row) => (
              <TableRow key={row.n} className="hover:bg-transparent">
                <TableRowHeader className="w-12 px-2 py-1 align-top font-normal text-ink-muted tabular-nums">{row.n}.</TableRowHeader>
                {[row.white, row.black].map((move, i) => (
                  <TableCell key={i} className="px-1 py-1 align-top">
                    {move && (
                      <MoveButton
                        move={move}
                        selected={move.ply === selectedPly}
                        dimmed={!matchesFilter(move, filter)}
                        onOpen={onOpen}
                      />
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}

function MoveButton({
  move,
  selected,
  dimmed,
  onOpen,
}: {
  move: ReviewMove
  selected: boolean
  dimmed: boolean
  onOpen: (ply: number) => void
}) {
  const words = stateWords(move)
  const raw = move.move.sourceRaw
  const showWriting = move.state === 'check-this' || move.state === 'fixed-automatically'
  return (
    <button
      type="button"
      data-ply={move.ply}
      data-state={move.state}
      aria-current={selected ? 'true' : undefined}
      onClick={() => onOpen(move.ply)}
      className={cn(
        TARGET,
        FOCUS_RING,
        'flex w-full flex-col items-start justify-center gap-0.5 rounded-md border-2 px-2 py-1 text-left',
        selected ? 'border-ink bg-surface-2' : 'border-transparent hover:bg-surface-2',
      )}
      data-filtered-out={dimmed ? 'true' : undefined}
    >
      <span className="sr-only">
        Move {moveNumber(move.ply)}, {sideOf(move.ply)}:{' '}
      </span>
      <span className="text-sm font-semibold text-ink">{move.san}</span>
      {words && (
        <span data-slot="move-state" className={cn('rounded-sm px-1.5 text-[11px] leading-5 font-medium', STATE_MARK[move.state])}>
          {words}
        </span>
      )}
      {showWriting && (
        <span className="text-[11px] leading-snug text-ink-muted">
          {raw === null ? 'blank on the sheet' : `written “${raw}”`}
        </span>
      )}
    </button>
  )
}
