// src/areas/events/components/discovery/InfoNote.tsx
//
// The one muted note under the filter line (WS04, Tourn-List-Final note 13):
// what is showing, how many the LCA runs and how many outside organizers do,
// and where each kind registers. Nothing else sits between the
// filters and the list. The count is worked out here from the rows, so the
// note can never disagree with the list under it.
import { Info } from 'lucide-react'
import type { EventRow } from '@domain/contracts'
import { rangeWords } from './eventsView'

export function InfoNote({ rows, feedHref }: { rows: readonly EventRow[]; feedHref?: string | null }) {
  const lca = rows.filter((r) => r.source === 'lca').length
  const partner = rows.length - lca
  return (
    <div className="flex items-start gap-3 rounded-lg border border-hairline bg-surface p-3 text-sm text-ink-muted">
      <Info className="mt-0.5 size-4 flex-none text-ink-muted" aria-hidden="true" />
      <p>
        {rows.length > 0 && <>{rangeWords(rows)} · {lca} run by the LCA · {partner} by outside {partner === 1 ? 'organizer' : 'organizers'}. </>}
        {/* On a phone the rows say it already; the long sentence would push the list a screen down. */}
        <span className="hidden sm:inline">LCA events register here. Events from outside organizers come from the Gulf South tournament calendar and register on the organizer&apos;s site, which opens in a new tab.</span>
        {feedHref && <> <a href={feedHref} className="font-medium text-ink underline underline-offset-2">Subscribe to this list</a></>}
      </p>
    </div>
  )
}
