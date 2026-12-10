// src/areas/workspace/components/AdminBackstopStrip.tsx
//
// Shown to an LCA admin who opens the console of an event they do not direct,
// so an event never stalls: who directs it, that changes are logged, and the
// way back to Admin. Never shown to one of the event's own directors.
import { Link } from 'react-router-dom'

export function AdminBackstopStrip({ eventName, directors }: { eventName: string; directors: readonly string[] }) {
  const who = directors.length > 0 ? directors.join(', ') : 'No director is named'
  return (
    <div role="note" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gold-ink bg-surface px-4 py-2 text-sm text-ink">
      <p>
        You&rsquo;re here as an LCA admin · {who} {directors.length > 0 ? `${directors.length === 1 ? 'directs' : 'direct'} ` : ''}{eventName} · your changes are logged
      </p>
      <Link to="/admin/tournaments" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Back to Admin</Link>
    </div>
  )
}
