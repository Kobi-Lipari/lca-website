// src/areas/scanner/components/FixPanel.tsx
//
// Fixing a misread (WS15 part 4, Scan-K): any move, flagged or not, opens
// here, beside the board on a laptop and as a bottom sheet on a phone. It
// shows the cell cut from the photo with what was written there ("Smudged on
// the sheet. Which move is it?"), the board before the move, the candidates
// ranked by whether the later moves still work, each with its reason, and
// "Something else? Type the move" over every legal move in the position.
// Confirm keeps everything before the move and works the rest out again in
// the browser; Skip for now sets it aside; Cut the game here keeps the moves
// before it. With many flags, "Walk through them one by one" makes the panel
// a stepper ("Check 1 of 9 · Next"); nothing moves on by itself.
//
// The candidates are native radio buttons, so the arrow keys move between
// them, and every control is at least 44 pixels with the shared focus ring.
import { useId, useMemo, useState, type FormEvent } from 'react'
import { Loader2, Undo2, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { DecodedMove } from '@/lib/scanner/types'
import {
  MANY_FLAGS,
  cropStyle,
  cutWords,
  describeSan,
  legalBefore,
  matchTyped,
  moveNumber,
  pickTyped,
  placeOf,
  positionLabel,
  sideOf,
  writtenWords,
  type FixCandidate,
  type FlagSummary,
  type PlacedCell,
} from '../reviewModel'
import type { ReviewPhoto } from '../reviewTypes'
import { BoardAtMove } from './BoardAtMove'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface FixWalk {
  /** This move's place among the flags, from 1. */
  index: number
  total: number
  onPrevious: (() => void) | null
  onNext: (() => void) | null
}

export interface FixPanelProps {
  /** The move to fix; for a game cut short, a stand-in for the next move with no move chosen (san ''). */
  move: DecodedMove
  /** What is written in its cell, with the cell's place on the photo if the reading gave one. */
  cell: PlacedCell | null
  /** The photo of the cell's page, while it is kept. */
  photo: ReviewPhoto | null
  candidates: readonly FixCandidate[]
  /** Draw the board before the move. A phone holds the board at the top of the screen instead. */
  showBoard?: boolean
  updating?: boolean
  error?: string | null
  canUndo?: boolean
  /** The member set this move aside with Skip for now. */
  skipped?: boolean
  walk?: FixWalk | null
  onConfirm: (san: string) => void
  onSkip?: () => void
  /** Cut the game here; left out for the first move, which has nothing before it. */
  onCut?: (() => void) | null
  onUndo?: () => void
  onClose?: () => void
  className?: string
}

/** How many typed matches are listed at once. */
const MAX_TYPED = 12

export function FixPanel({
  move,
  cell,
  photo,
  candidates,
  showBoard = true,
  updating = false,
  error = null,
  canUndo = false,
  skipped = false,
  walk = null,
  onConfirm,
  onSkip,
  onCut,
  onUndo,
  onClose,
  className,
}: FixPanelProps) {
  const ids = useId()
  const first = candidates.find((c) => c.isCurrent)?.san ?? candidates[0]?.san ?? null
  const [chosen, setChosen] = useState<string | null>(first)
  const [query, setQuery] = useState('')
  const legal = useMemo(() => legalBefore(move), [move])
  const typed = query.trim() === '' ? [] : matchTyped(legal, query).slice(0, MAX_TYPED)
  const place = placeOf(cell)
  const noneFits = candidates.length === 0 || candidates.every((c) => !c.allWork)
  const cut = onCut ? cutWords(move.ply) : null
  const chosenIsTyped = chosen !== null && !candidates.some((c) => c.san === chosen)
  const title = positionLabel(move.ply)
  const named = `move ${moveNumber(move.ply)}, ${sideOf(move.ply)}`

  function submitTyped(event: FormEvent) {
    event.preventDefault()
    const pick = pickTyped(legal, query)
    if (pick) {
      setChosen(pick)
      setQuery('')
    }
  }

  return (
    <section data-slot="fix-panel" data-ply={move.ply} aria-labelledby={`${ids}-title`} className={cn('flex flex-col gap-4', className)}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 id={`${ids}-title`} tabIndex={-1} className="text-base font-semibold text-ink outline-none">
            Fix {title.replace('Move', 'move')}
          </h3>
          {walk && (
            <p data-slot="fix-walk" className="text-sm text-ink-muted">
              Check {walk.index} of {walk.total}
            </p>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className={cn(TARGET, FOCUS_RING, 'inline-flex items-center gap-1 rounded-md px-2 text-sm font-medium text-ink hover:bg-surface-2')}
          >
            <X className="size-4" aria-hidden="true" /> Close
          </button>
        )}
      </div>

      {walk && (
        <div role="group" aria-label="Flagged moves" className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-disabled={!walk.onPrevious || undefined}
            onClick={() => walk.onPrevious?.()}
            className={cn(TARGET, FOCUS_RING, 'rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink aria-disabled:opacity-50')}
          >
            Previous
          </button>
          <button
            type="button"
            aria-disabled={!walk.onNext || undefined}
            onClick={() => walk.onNext?.()}
            className={cn(TARGET, FOCUS_RING, 'rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink aria-disabled:opacity-50')}
          >
            Next
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {photo && place && (
            <div
              role="img"
              aria-label={`The cell for ${named}, cut from your photo`}
              data-slot="fix-crop"
              className="w-full max-w-xs rounded-md border border-hairline bg-no-repeat"
              style={{
                backgroundImage: `url("${photo.url}")`,
                ...cropStyle(place, photo.width && photo.height ? photo.width / photo.height : undefined),
              }}
            />
          )}
          <p data-slot="fix-written" className="text-sm text-ink">
            {writtenWords(cell)}
          </p>
          {skipped && <p className="text-sm text-ink-muted">You skipped this one for now. Sharing stays closed until it is checked.</p>}
        </div>
        {showBoard && (
          <div className="w-full max-w-[220px] flex-none">
            <BoardAtMove fen={move.fenBefore} label={`Board before ${named}`} />
            <p className="mt-1 text-xs text-ink-muted">The board before the move</p>
          </div>
        )}
      </div>

      <fieldset className="flex flex-col gap-2" disabled={updating}>
        <legend className="mb-1 text-sm font-semibold text-ink">Which move is it?</legend>
        {noneFits && (
          <p data-slot="fix-none-fits" className="rounded-md border border-warn-200 bg-warn-50 p-3 text-sm text-warn-950">
            No candidate fits every later move. Type the move, or cut the game here.
          </p>
        )}
        {candidates.map((c) => (
          <label
            key={c.san}
            data-slot="fix-candidate"
            className={cn(
              'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-2 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-focus',
              chosen === c.san ? 'border-ink bg-surface-2' : 'border-hairline bg-surface',
            )}
          >
            <input
              type="radio"
              name={`${ids}-candidate`}
              value={c.san}
              checked={chosen === c.san}
              onChange={() => setChosen(c.san)}
              className="mt-1 size-5 flex-none outline-none"
            />
            <span className="flex min-w-0 flex-col">
              <span className="text-sm text-ink">
                <span className="font-semibold">{c.san}</span> · {describeSan(c.san)}
                {c.isCurrent && <span className="ml-2 rounded-sm border border-hairline px-1 text-[11px] font-medium">Our reading</span>}
              </span>
              <span className="text-xs text-ink-muted">{c.reason}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <form onSubmit={submitTyped} className="flex flex-col gap-2">
        <label htmlFor={`${ids}-typed`} className="text-sm font-semibold text-ink">
          Something else? Type the move
        </label>
        <input
          id={`${ids}-typed`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="For example, Nf3"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          disabled={updating}
          className={cn(FOCUS_RING, 'h-11 rounded-md border border-field bg-surface px-3 text-sm text-ink')}
        />
        {query.trim() !== '' &&
          (typed.length > 0 ? (
            <div role="group" aria-label="Legal moves that match" className="flex flex-wrap gap-2">
              {typed.map((san) => (
                <button
                  key={san}
                  type="button"
                  onClick={() => {
                    setChosen(san)
                    setQuery('')
                  }}
                  className={cn(TARGET, FOCUS_RING, 'rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2')}
                >
                  {san}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-muted">No legal move here matches “{query.trim()}”.</p>
          ))}
        {chosenIsTyped && chosen && (
          <p data-slot="fix-typed-choice" className="text-sm text-ink">
            Your choice: <span className="font-semibold">{chosen}</span> · {describeSan(chosen)}
          </p>
        )}
      </form>

      <p role="status" data-slot="fix-status" className="flex items-center gap-2 text-sm text-ink-muted empty:hidden">
        {updating && (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Updating the rest of the game…
          </>
        )}
      </p>

      {error && (
        <div role="alert" data-slot="fix-error" className="flex flex-col gap-2 rounded-md border border-bad-200 bg-bad-50 p-3 text-sm text-bad-900">
          <p>{error}</p>
          {canUndo && onUndo && (
            <button
              type="button"
              onClick={onUndo}
              className={cn(TARGET, FOCUS_RING, 'inline-flex items-center gap-1 self-start rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink')}
            >
              <Undo2 className="size-4" aria-hidden="true" /> Undo last change
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="gold"
          className="h-11 px-5"
          disabled={chosen === null || updating}
          onClick={() => chosen && onConfirm(chosen)}
        >
          Confirm{chosen ? ` ${chosen}` : ''}
        </Button>
        {onSkip && (
          <Button type="button" variant="outline" className="h-11 px-4" disabled={updating} onClick={onSkip}>
            Skip for now
          </Button>
        )}
        {canUndo && onUndo && !error && (
          <Button type="button" variant="ghost" className="h-11 px-4" disabled={updating} onClick={onUndo}>
            <Undo2 className="size-4" aria-hidden="true" /> Undo last change
          </Button>
        )}
      </div>
      {cut && onCut && (
        <Button type="button" variant="outline" className="h-11 self-start px-4" disabled={updating} onClick={onCut}>
          {cut}
        </Button>
      )}
    </section>
  )
}

export interface FixPanelIdleProps {
  summary: FlagSummary
  /** Opens the first flagged move. */
  onStart?: () => void
  /** Starts the stepper. */
  onWalk?: () => void
  canUndo?: boolean
  onUndo?: () => void
  busy?: boolean
  className?: string
}

/**
 * The fix panel before a move is chosen: "Nothing to check. Tap any move to
 * change it" when no flag is left, and otherwise the count of flags with
 * Check the first one, and, with many, Walk through them one by one.
 */
export function FixPanelIdle({ summary, onStart, onWalk, canUndo, onUndo, busy, className }: FixPanelIdleProps) {
  return (
    <section data-slot="fix-panel-idle" aria-label="Fix a move" className={cn('flex flex-col gap-3 rounded-md border border-hairline bg-surface p-4', className)}>
      {summary.clear ? (
        <p className="text-sm text-ink">Nothing to check. Tap any move to change it.</p>
      ) : (
        <>
          <p className="text-sm text-ink">
            {summary.words}. Tap a move marked Check this, or any other move, to fix it.
          </p>
          <div className="flex flex-wrap gap-2">
            {onStart && (
              <Button type="button" variant="gold" className="h-11 px-5" disabled={busy} onClick={onStart}>
                Check the first one
              </Button>
            )}
            {onWalk && summary.open >= MANY_FLAGS && (
              <Button type="button" variant="outline" className="h-11 px-4" disabled={busy} onClick={onWalk}>
                Walk through them one by one
              </Button>
            )}
          </div>
        </>
      )}
      {canUndo && onUndo && (
        <Button type="button" variant="ghost" className="h-11 self-start px-4" disabled={busy} onClick={onUndo}>
          <Undo2 className="size-4" aria-hidden="true" /> Undo last change
        </Button>
      )}
    </section>
  )
}
