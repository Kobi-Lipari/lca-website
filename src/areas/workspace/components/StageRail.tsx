// src/areas/workspace/components/StageRail.tsx
//
// The console's stage rail: Check-in, each round, Hall TV and Close-out, each
// tab with its state in words. Tapping one shows that stage alone. The
// current one carries aria-current and the word Now beside a gold-ink bar;
// the rail wraps to a second row and never scrolls sideways.
import { cn } from '@/lib/utils'
import type { Stage, StageId } from '../consoleState'

export function StageRail({ stages, current, now, onSelect }: {
  stages: readonly Stage[]
  current: StageId
  /** The stage the event is at, which carries the word Now. */
  now: StageId
  onSelect: (id: StageId) => void
}) {
  return (
    <nav aria-label="Event stages">
      <ul className="flex flex-wrap gap-2">
        {stages.map((stage) => {
          const open = stage.id === current
          return (
            <li key={stage.id} className="min-w-[8rem] flex-1 basis-[8rem]">
              <button
                type="button"
                aria-current={open ? 'true' : undefined}
                onClick={() => onSelect(stage.id)}
                className={cn(
                  'relative flex min-h-14 w-full flex-col items-start justify-center rounded-lg border px-3 py-2 text-left',
                  open ? 'border-gold-ink bg-surface text-ink' : 'bg-card text-ink hover:bg-muted',
                )}
              >
                {open && <span aria-hidden="true" className="absolute inset-x-3 top-0 h-1 rounded-b bg-gold-ink" />}
                <span className="text-sm font-semibold">
                  {stage.label}
                  {stage.id === now && <span className="ml-2 text-xs font-bold uppercase tracking-wide text-ink">Now</span>}
                </span>
                <span className="text-xs text-ink-muted">{stage.state}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
