// src/pages/EventConsolePage.tsx
//
// The TD console at /admin/tournaments/:id?view=live, behind tdConsole: the
// event's check-in, rounds, Hall TV and close-out, one stage at a time. With
// the switch off the address goes to today's manage page. The page only
// composes the workspace area.
import { Link, Navigate, useParams } from 'react-router-dom'

import { ConsoleAttentionList, ConsoleBackupPanel, ConsoleReadyPanel, EventConsole, useEventConsole } from '@/areas/workspace'
import { useAuth } from '@/contexts/auth-context'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useViewOnly } from '@/hooks/useViewOnly'
import { formatTime } from '@domain/format'
import { FEATURES } from '@/lib/features'

export function EventConsolePage() {
  const { id } = useParams<{ id: string }>() // /admin/tournaments/:id?view=live
  const { role, member } = useAuth()
  const viewOnly = useViewOnly()
  const c = useEventConsole(FEATURES.tdConsole ? id : undefined, { userId: member?.id, userName: member?.full_name })
  usePageTitle(c.data ? `${c.data.tournament.name}: event day` : 'Event day')

  if (!FEATURES.tdConsole) return <Navigate to={`/admin/tournaments/${id ?? ''}`} replace />
  if (c.loading) return <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12"><p className="text-muted-foreground">Loading the event…</p></div>
  if (!c.data) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 text-center">
        <p className="text-destructive">{c.error ?? 'Event not found'}</p>
        <Link to="/workspace?tab=events" className="mt-4 inline-flex min-h-11 items-center underline">Back to My LCA</Link>
      </div>
    )
  }
  const { tournament: t, roster, games, directors } = c.data
  const directsIt = member ? directors.some((d) => d.member_id === member.id) : false
  const backstop = role === 'lca_admin' && !directsIt ? { directors: directors.map((d) => d.full_name) } : undefined

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <ol className="flex flex-wrap items-center gap-1 text-ink-muted">
          <li><Link to="/dashboard" className="underline-offset-2 hover:underline">My LCA</Link></li>
          <li aria-hidden="true">›</li>
          <li>{t.name}</li>
          <li aria-hidden="true">›</li>
          <li aria-current="page" className="text-ink">Event day</li>
        </ol>
        <Link to="/workspace?tab=events" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Exit console</Link>
      </nav>
      {c.offlineCopyAt && (
        <p role="status" className="rounded-lg border border-border bg-muted p-3 text-sm text-ink">
          Offline copy from {formatTime(c.offlineCopyAt)}. The event could not be reached, so this is the last copy kept on this device. Results you enter are saved here and upload when the connection returns.
        </p>
      )}
      {c.refreshFailedAt && (
        <p role="status" className="text-sm text-ink-muted">Could not refresh, showing the last copy from {formatTime(c.refreshFailedAt)}.</p>
      )}
      <ConsoleAttentionList entries={c.attention} onResolve={c.resolveConflict} onRetry={c.retryRefused} onDismiss={c.dismissRefused} />
      {c.keyboard && <ConsoleReadyPanel readiness={c.readiness} running={c.preparing} onRun={() => void c.getReady()} onUpdate={c.canUpdateNow ? () => void c.updateNow() : undefined} />}
      {c.keyboard && <ConsoleBackupPanel onFile={c.downloadEventFile} onCsv={c.downloadStandings} kept={c.keptFile} onKept={() => void c.downloadKeptFile()} />}
      {c.error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{c.error}</p>}
      <EventConsole
        info={{ id: t.id, name: t.name, date: t.date, timeControl: t.time_control, rounds: t.rounds, status: t.status, isRated: Boolean(t.is_rated) }}
        sections={t.sections.map((s) => s.name)}
        roster={roster} games={games} report={c.report} reportLoading={c.reportLoading}
        canEdit={!viewOnly} busy={c.busy} saving={c.saving} savedGameId={c.savedGameId} waitingGames={c.waitingGames} waitingNotes={c.waitingNotes} keyboard={c.keyboard} sync={c.sync} backstop={backstop}
        onCardCheckedIn={c.reload} onCheckIn={c.checkIn} onCheckInMany={c.checkInMany} onResult={c.setResult} onSwap={c.swap}
        onPair={c.pairNext} onLoadReport={c.loadReport} onDownloadCsv={c.downloadCsv} onFinish={c.finish}
      />
    </div>
  )
}
