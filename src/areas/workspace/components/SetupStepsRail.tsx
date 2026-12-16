// src/areas/workspace/components/SetupStepsRail.tsx
//
// The steps rail: the ten steps, each with a status word. Any step can be
// opened. The current one carries aria-current="step" and a gold-ink bar. On a
// narrow screen it is a row of numbered chips, the current one named.
import { cn } from '@/lib/utils'
import type { SetupStepId, SetupStepState } from '../setupSteps'

export function SetupStepsRail({ steps, current, onSelect }: {
  steps: readonly SetupStepState[]
  current: SetupStepId
  onSelect: (id: SetupStepId) => void
}) {
  return (
    <nav aria-label="Setup steps">
      <ol className="flex flex-wrap gap-2 lg:flex-col lg:flex-nowrap lg:gap-1">
        {steps.map((s) => {
          const now = s.id === current
          return (
            <li key={s.id} className="lg:w-full">
              <button
                type="button"
                aria-current={now ? 'step' : undefined}
                onClick={() => onSelect(s.id)}
                className={cn(
                  'relative flex min-h-11 w-full items-center gap-2 rounded-md border px-3 py-1.5 text-left text-sm',
                  now ? 'border-gold-ink bg-surface font-semibold text-ink' : 'bg-card text-ink hover:bg-muted',
                )}
              >
                {now && <span aria-hidden="true" className="absolute inset-y-1 left-0 w-1 rounded-r bg-gold-ink" />}
                <span className="font-mono text-xs text-ink-muted">{s.number}</span>{' '}
                <span className="flex-1">{s.title}</span>{' '}
                <span className="text-xs text-ink-muted">{now ? 'Now' : s.status}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
