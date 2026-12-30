// src/areas/admin/components/TournamentList.tsx
// The "your tournaments" list plus the new-tournament wizard. Shared by the
// admin panel (every event, with a club column) and the club workspace
// (only the events that person manages). Callers pass an already-scoped list.
//
// With `completed` (useCompletedPages, the paging plan's fourth part), the
// list holds the events not completed, and the completed ones are read 50 at a
// time when "Show completed" is pressed, with "Show 50 more" under them. The
// caller scopes their lines as it scopes the list, so the count is the same.
import { isCancelled } from '@domain/events/cancelled'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { EyeOff, Plus, Trophy, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { DirectorsModal } from '@/areas/admin/components/DirectorsModal'
import { TournamentWizard } from '@/areas/admin/components/TournamentWizard'
import type { ApiClubListItem, ApiTournamentListItem } from '@/lib/api'
import { COMPLETED_PAGE, type CompletedPages } from '@/areas/admin/useCompletedPages'
import { cn } from '@/lib/utils'
import { ADMIN_SCROLL, PHONE_FLOWS, GOLD_BUTTON as GOLD } from '@/lib/brand'
import { formatDate } from '@/lib/format'
import { hasPublicName, NEEDS_A_NAME } from '@domain/events/publicName'

const STATUS: Record<string, { label: string; className: string }> = {
  upcoming: { label: 'Upcoming', className: 'bg-lca-gold/15 text-gold-ink-badge border border-lca-gold/40' },
  active: { label: 'Active', className: 'bg-ok-100 text-ok' },
  completed: { label: 'Done', className: 'bg-muted text-ink border border-border' },
}

/**
 * Who a row's controls are for: the event's name and its date with the weekday, since an event held every year keeps
 * its name and the completed list holds each year's.
 */
function rowName(t: ApiTournamentListItem): string {
  return `${t.name}, ${formatDate(t.date, { year: true })}`
}

export function TournamentList({
  tournaments,
  completed: pages,
  canCreate,
  canAssignDirectors,
  clubs,
  onClubChange,
  savingId,
  emptyHint,
  help,
  scholasticOnly,
}: {
  tournaments: ApiTournamentListItem[]
  /** The completed events, read on demand; without it, `tournaments` holds them too, as before. */
  completed?: CompletedPages
  canCreate: boolean
  /** Per event: may this person add/remove its directors? */
  canAssignDirectors: (t: ApiTournamentListItem) => boolean
  /** Admins only: shows the organizing-club picker in the wizard and on each row. */
  clubs?: ApiClubListItem[]
  onClubChange?: (t: ApiTournamentListItem, clubId: string | null) => void
  savingId?: string | null
  emptyHint?: string
  /** A line under the heading row (the Admin guide's note for the page), given by Admin. */
  help?: ReactNode
  /** New events here are the Scholastic Director's: scholastic and free. */
  scholasticOnly?: boolean
}) {
  const [showCreate, setShowCreate] = useState(false)
  const [directorsFor, setDirectorsFor] = useState<ApiTournamentListItem | null>(null)
  const [showCompleted, setShowCompleted] = useState(false)
  // Where the focus goes once the rows a last page brought are drawn: the first of them, or, with none, the Show or Hide button.
  const focusAfterDraw = useRef<{ first: string | null } | null>(null)
  const [drawn, setDrawn] = useState(0)
  useEffect(() => {
    const goal = focusAfterDraw.current
    if (!goal) return
    focusAfterDraw.current = null
    ;(document.getElementById(`completed-row-${goal.first}`) ?? document.getElementById('completed-toggle'))?.focus()
  }, [drawn, pages?.rows.length])

  const current = tournaments.filter((t) => t.status !== 'completed')
  const completed = pages ? pages.rows : tournaments.filter((t) => t.status === 'completed').reverse()
  const completedCount = pages ? pages.lines.length : completed.length

  // Pressing "Show completed" the first time reads the first page; the focus stays on the button, which then reads
  // "Hide". "Show more" keeps the focus while pages are left, and moves it to the first row it brought at the end.
  async function toggleCompleted() {
    if (showCompleted || !pages || pages.rows.length > 0 || pages.left === 0) {
      setShowCompleted((v) => !v)
      return
    }
    if (pages.loading) return
    // A first page that could not be read leaves the list closed, with the words under the button.
    if (!(await pages.showMore()).failed) setShowCompleted(true)
  }
  async function showMore() {
    if (!pages || pages.loading) return
    const { first, left, failed } = await pages.showMore()
    // With none left the button goes: the focus moves to the first row it brought, or, when it brought none, to the
    // Show or Hide button above.
    if (!failed && left === 0) {
      focusAfterDraw.current = { first: first ?? null }
      setDrawn((n) => n + 1)
    }
  }

  if (showCreate) {
    return (
      <TournamentWizard
        templates={pages ? [...tournaments, ...pages.rows] : tournaments}
        moreTemplates={pages ? { lines: pages.lines, load: pages.load } : undefined}
        clubs={clubs}
        scholasticOnly={scholasticOnly}
        onCancel={() => setShowCreate(false)}
      />
    )
  }

  function row(t: ApiTournamentListItem) {
    // A cancelled event says so and nothing about coming up.
    const sc = isCancelled(t.cancelled_at) ? { label: 'Cancelled', className: 'bg-bad-100 text-bad-700' } : STATUS[t.status] ?? STATUS.upcoming
    const isDraft = t.is_visible === 0
    // A row read on demand can take the focus; every other row is drawn as before.
    const focusable = !!pages && pages.rows.some((r) => r.id === t.id)
    return (
      <div
        key={t.id}
        id={focusable ? `completed-row-${t.id}` : undefined}
        tabIndex={focusable ? -1 : undefined}
        className={cn('overflow-hidden rounded-xl border bg-card shadow-sm', focusable && 'outline-none focus:ring-3 focus:ring-focus')}
      >
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{t.name}</p>
            {/* An event with no real name is held back from the public pages; here its managers are told. */}
            {!hasPublicName(t.name) && (
              <p data-slot="needs-a-name" className="mt-0.5 text-sm font-medium text-warn-800">
                {NEEDS_A_NAME}: visitors cannot see this event until it has a real name.
              </p>
            )}
            <p className="mt-0.5 text-sm text-muted-foreground">
              {formatDate(t.date, { year: true })} · {t.location}{t.rounds ? ` · ${t.rounds} rounds` : ''}
              {!clubs && t.club_name ? ` · ${t.club_name}` : ''}
            </p>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2">
            {isDraft && (
              <span className="flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground" title="Hidden from the public until made visible">
                <EyeOff className="size-3" /> Draft
              </span>
            )}
            <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', sc.className)}>{sc.label}</span>
            <Button asChild size="sm" className={cn('min-h-11 text-xs', t.status === 'completed' ? '' : GOLD)} variant={t.status === 'completed' ? 'outline' : 'default'}>
              {/* Named for its event, so a list of links read out says which event each opens. */}
              <Link to={`/admin/tournaments/${t.id}`} aria-label={`${t.status === 'completed' ? 'Open' : 'Manage'} ${rowName(t)}`}>
                {t.status === 'completed' ? 'Open' : 'Manage'}
              </Link>
            </Button>
          </div>
        </div>
        {(clubs || canAssignDirectors(t)) && (
          <div className="flex flex-wrap items-center gap-3 border-t border-dashed border-border/60 bg-muted/10 px-5 py-2">
            {clubs && onClubChange && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Club
                <select
                  className="min-h-11 max-w-[200px] rounded-md border bg-background px-2 py-1 text-xs text-foreground"
                  aria-label={`Club for ${rowName(t)}`}
                  value={t.club_id ?? ''}
                  disabled={savingId === t.id}
                  onChange={(e) => onClubChange(t, e.target.value || null)}
                >
                  <option value="">LCA (no club)</option>
                  {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
            {canAssignDirectors(t) && (
              <button type="button" onClick={() => setDirectorsFor(t)} aria-label={`Directors for ${rowName(t)}`}
                className="ml-auto flex min-h-11 items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground">
                <Users className="size-3" aria-hidden="true" /> Directors
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {directorsFor && (
        <DirectorsModal tournament={directorsFor} onClose={() => setDirectorsFor(null)} />
      )}

      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Tournaments · {current.length} current
        </h2>
        {canCreate && (
          <Button type="button" className={cn('min-h-11', GOLD)} size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="mr-1.5 size-3.5" /> New tournament
          </Button>
        )}
      </div>
      {help && <div className="-mt-3 mb-5">{help}</div>}

      {tournaments.length === 0 && completedCount === 0 ? (
        <div className="rounded-xl border border-dashed px-6 py-12 text-center">
          <Trophy className="mx-auto mb-3 size-8 text-muted-foreground" />
          <p className="font-medium text-ink">No tournaments yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {emptyHint ?? (canCreate ? 'Create your first tournament to get started.' : 'Events you are assigned to will appear here.')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {current.length === 0 && (
            <p className="rounded-xl border border-dashed px-5 py-6 text-center text-sm text-muted-foreground">
              Nothing upcoming right now.
            </p>
          )}
          {current.length > 0 && <div className={`${ADMIN_SCROLL} ${PHONE_FLOWS} space-y-3 pr-1`}>{current.map(row)}</div>}

          {completedCount > 0 && (
            <div className="pt-3">
              <button type="button" id={pages ? 'completed-toggle' : undefined} onClick={() => void toggleCompleted()} aria-expanded={showCompleted}
                aria-disabled={(pages?.loading && !showCompleted) || undefined}
                className="min-h-11 text-sm font-medium text-ink hover:underline">
                {pages?.loading && !showCompleted ? 'Loading…' : `${showCompleted ? 'Hide' : 'Show'} ${completedCount} completed`}
              </button>
              {showCompleted && <div className={`${ADMIN_SCROLL} ${PHONE_FLOWS} mt-3 space-y-3 pr-1`}>{completed.map(row)}</div>}
              {pages && (showCompleted || pages.rows.length === 0) && (pages.error || (showCompleted && pages.left > 0)) && (
                <div data-slot="completed-more" className="mt-3 flex flex-wrap items-center gap-3">
                  {showCompleted && pages.left > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 min-w-11"
                      aria-disabled={pages.loading || undefined}
                      onClick={() => void showMore()}
                    >
                      {pages.loading ? 'Loading…' : `Show ${Math.min(COMPLETED_PAGE, pages.left)} more (${pages.left} left)`}
                    </Button>
                  )}
                  {pages.error && <p role="alert" className="text-sm text-destructive">{pages.error}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  )
}
