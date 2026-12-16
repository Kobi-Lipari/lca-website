// src/areas/workspace/components/SetupPreview.tsx
//
// The sticky preview beside the step: the event card as the step leaves it,
// and what this step changes on the public page.
import { formatDate } from '@domain/format'
import type { SetupSource, SetupStepState } from '../setupSteps'

export function SetupPreview({ source, step }: { source: SetupSource; step: SetupStepState }) {
  return (
    <aside aria-label="Preview" className="space-y-3 lg:sticky lg:top-4">
      <div className="rounded-xl border bg-card p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{source.date ? formatDate(source.date, { year: true }) : 'Date to come'}</p>
        <p className="mt-1 text-lg font-bold text-ink">{source.name || 'Untitled event'}</p>
        <p className="text-sm text-ink-muted">{source.location || 'Place to come'}</p>
        {source.sections.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1 text-xs">
            {source.sections.map((s) => <li key={s.name} className="rounded border px-2 py-0.5 text-ink">{s.name}</li>)}
          </ul>
        )}
      </div>
      <div className="rounded-xl border bg-card p-4 text-sm">
        <p className="font-semibold text-ink">What this step changes on the page</p>
        <p className="mt-1 text-ink-muted">{step.changes}</p>
      </div>
    </aside>
  )
}
