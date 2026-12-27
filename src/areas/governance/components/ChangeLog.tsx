// src/areas/governance/components/ChangeLog.tsx
//
// The change log (WS14): what was proposed or changed, newest first, each
// with its weekday and date. It lists the amendment documents the board has
// published; the per-vote Added, Changed and Removed lines wait for the
// structured versions of the text.
import type { ApiGovernanceDocument } from '@/lib/api'
import { formatDate } from '@/lib/format'

export function ChangeLog({ docs, headingId = 'change-log' }: { docs: ApiGovernanceDocument[] | null | false; headingId?: string }) {
  const sorted = [...(docs || [])].sort((a, b) => (b.doc_date ?? b.created_at).localeCompare(a.doc_date ?? a.created_at))
  return (
    <section aria-labelledby={`${headingId}-title`}>
      <h2 id={`${headingId}-title`} className="mb-2 text-base font-bold text-ink">Change log</h2>
      {docs === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : docs === false ? (
        <p className="text-sm text-muted-foreground">The change log could not be loaded. Reload the page to try again.</p>
      ) : sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground">No changes are recorded yet.</p>
      ) : (
        <ol className="space-y-2 text-sm">
          {sorted.map((doc) => (
            <li key={doc.id}>
              <span className="font-medium text-ink">{doc.title}</span>
              {doc.doc_date && <span className="block text-xs text-muted-foreground">{formatDate(doc.doc_date, { year: true })}</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
