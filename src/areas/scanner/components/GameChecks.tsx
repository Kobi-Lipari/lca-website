// src/areas/scanner/components/GameChecks.tsx
//
// The game checks, in words, each with a tick or a warning and the word for
// it beside the mark (WS15 part 3): every move is legal in order; no
// position comes up three times; the result written on the sheet against
// the final position ("17. Rd8# is checkmate, which matches the result
// written on the sheet, 1-0"). A draw reads ½-½. Where a check asks
// something of the member it carries the button for it: Keep 1-0 as
// written, Edit game details, or, for a game cut short, keep the moves so
// far or fix the next one.
import { useId } from 'react'
import { CircleCheck, TriangleAlert } from 'lucide-react'

import { cn } from '@/lib/utils'
import { formatResult, readResult, type CheckAction, type CutShort, type GameCheck } from '../reviewModel'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface GameChecksProps {
  checks: readonly GameCheck[]
  /** The result as written, for "Keep 1-0 as written". */
  writtenResult?: string | null
  /** The words of a game cut short, for its two buttons. */
  short?: CutShort | null
  onAction?: (action: CheckAction) => void
  /** A change is being worked out; the buttons wait. */
  busy?: boolean
  className?: string
}

export function GameChecks({ checks, writtenResult, short, onAction, busy, className }: GameChecksProps) {
  const titleId = useId()
  const result = formatResult(readResult(writtenResult))
  const label = (action: CheckAction): string => {
    switch (action) {
      case 'keep-result':
        return `Keep ${result} as written`
      case 'edit-details':
        return 'Edit game details'
      case 'keep-first':
        return short?.keepLabel ?? 'Keep these moves'
      case 'fix-next':
        return short?.fixLabel ?? 'Fix the next move'
    }
  }

  return (
    <section data-slot="game-checks" aria-labelledby={titleId} className={cn('flex flex-col gap-2', className)}>
      <h3 id={titleId} className="text-sm font-semibold text-ink">
        Game checks
      </h3>
      <ul className="flex flex-col gap-2">
        {checks.map((check) => (
          <li
            key={check.id}
            data-check={check.id}
            data-tone={check.tone}
            className={cn(
              'flex gap-2 rounded-md border p-3 text-sm',
              check.tone === 'ok' ? 'border-hairline bg-surface' : 'border-warn-200 bg-warn-50 text-warn-950',
            )}
          >
            {check.tone === 'ok' ? (
              <CircleCheck className="mt-0.5 size-4 flex-none text-ok-700" aria-hidden="true" />
            ) : (
              <TriangleAlert className="mt-0.5 size-4 flex-none" aria-hidden="true" />
            )}
            <div className="flex min-w-0 flex-col gap-2">
              <p>
                <span className="font-semibold">{check.tone === 'ok' ? 'Looks right: ' : 'Worth a look: '}</span>
                {check.words}
              </p>
              {check.actions.length > 0 && onAction && (
                <div className="flex flex-wrap gap-2">
                  {check.actions.map((action) => (
                    <button
                      key={action}
                      type="button"
                      aria-disabled={busy || undefined}
                      onClick={() => {
                        if (!busy) onAction(action)
                      }}
                      className={cn(
                        TARGET,
                        FOCUS_RING,
                        'rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 aria-disabled:opacity-50',
                      )}
                    >
                      {label(action)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
