// src/pages/EventSetupPage.tsx
//
// The setup checklist at /admin/tournaments/:id?view=setup, behind tdConsole:
// the ten steps one at a time. With the switch off the address goes to
// today's manage page. A new event is made from the events list, as today.
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'

import { adminGetTournamentManage } from '@/lib/api'
import { SetupChecklist, type SetupSource } from '@/areas/workspace'
import { usePageTitle } from '@/hooks/usePageTitle'
import { FEATURES } from '@/lib/features'

export function EventSetupPage() {
  const { id } = useParams<{ id: string }>()
  const [source, setSource] = useState<SetupSource | null>(null)
  const [error, setError] = useState<string | null>(null)
  usePageTitle(source ? `${source.name}: setup` : 'Event setup')

  useEffect(() => {
    if (!FEATURES.tdConsole || !id) return
    let live = true
    adminGetTournamentManage(id).then((m) => {
      if (!live) return
      const t = m.tournament
      setSource({
        name: t.name, date: t.date, endDate: t.end_date, location: t.location, venue: t.venue, timeControl: t.time_control,
        rounds: t.rounds, roundSchedule: t.round_schedule, sections: t.sections, entryFee: t.entry_fee,
        directors: m.directors.length, published: Boolean(t.is_visible) && t.registration_status !== 'draft',
      })
    }).catch((err) => { if (live) setError(err instanceof Error ? err.message : 'Could not load the event') })
    return () => { live = false }
  }, [id])

  if (!FEATURES.tdConsole) return <Navigate to={`/admin/tournaments/${id ?? ''}`} replace />
  if (!source) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        {error ? <p className="text-destructive">{error}</p> : <p className="text-muted-foreground">Loading the event…</p>}
      </div>
    )
  }
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <ol className="flex flex-wrap items-center gap-1 text-ink-muted">
          <li><Link to="/dashboard" className="underline-offset-2 hover:underline">My LCA</Link></li>
          <li aria-hidden="true">›</li>
          <li>{source.name}</li>
          <li aria-hidden="true">›</li>
          <li aria-current="page" className="text-ink">Setup</li>
        </ol>
        <Link to="/dashboard" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Back to My LCA</Link>
      </nav>
      <SetupChecklist eventId={id ?? ''} source={source} />
    </div>
  )
}
