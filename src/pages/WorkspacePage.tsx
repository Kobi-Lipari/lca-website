// src/pages/WorkspacePage.tsx
// The club / event workspace: the tools page for club reps, tournament
// directors and auditors. It replaces the old practice of sending them into
// a trimmed-down copy of the admin panel: each role sees only what it can
// actually use, and the admin panel is left to admins.
//
//   club_rep            → My club · Events (create + manage) · Member lookup
//   tournament_director → Events (the ones they direct) · Member lookup
//   lca_auditor         → Member lookup
//
// With standingDirectors on, a tournament director is a standing director:
// their Events list gains New tournament when the server's creation answer
// says they may create, and shows the events they created.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Building2, ExternalLink, Search, Trophy, Users } from 'lucide-react'

import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { MembersTable } from '@/areas/admin/components/MembersTable'
import { useMembersPage } from '@/areas/admin/useMembersPage'
import { useCompletedPages } from '@/areas/admin/useCompletedPages'
import { TournamentList } from '@/areas/admin/components/TournamentList'
import { useAuth } from '@/contexts/auth-context'
import {
  adminGetClub,
  getTournamentCreation,
  getCurrentTournaments,
  getTournamentsByIds,
  type ApiClubDetail,
  type ApiTournamentCreation,
  type ApiCompletedTournamentLine,
  type ApiTournamentListItem,
} from '@/lib/api'
import { ROLE_LABELS, WORKSPACE_ROLES } from '@/areas/admin/roles'
import { FEATURES } from '@/lib/features'
import { clubPagesOn, keepersOn } from '@/areas/clubs/switches'
import { PEOPLE_HEADING, messagesWords } from '@domain/clubs/pageWords'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'
import { GOLD_BUTTON as GOLD } from '@/lib/brand'

type WorkspaceTab = 'club' | 'events' | 'lookup'

export function WorkspacePage() {
  usePageTitle('Workspace')
  const { role, member, directedTournamentIds } = useAuth()
  const [params, setParams] = useSearchParams()

  const isRep = role === 'club_rep'
  const clubId = isRep ? member?.club_id ?? null : null

  const tabs = useMemo(() => {
    const list: { id: WorkspaceTab; label: string; icon: typeof Users }[] = []
    if (clubId) list.push({ id: 'club', label: 'My club', icon: Building2 })
    if (role !== 'lca_auditor') list.push({ id: 'events', label: 'Events', icon: Trophy })
    // Member lookup comes with a role; being assigned to direct an event
    // doesn't include it.
    if (WORKSPACE_ROLES.includes(role)) list.push({ id: 'lookup', label: 'Member lookup', icon: Search })
    return list
  }, [clubId, role])

  const requested = params.get('tab') as WorkspaceTab | null
  const tab: WorkspaceTab = tabs.some((t) => t.id === requested) ? requested! : tabs[0].id

  function selectTab(next: WorkspaceTab) {
    setParams(next === tabs[0].id ? {} : { tab: next }, { replace: true })
  }

  const subtitle = role === 'lca_auditor'
    ? 'Look up a member to check their membership status.'
    : isRep
      ? 'Keep your club page current and run your club’s tournaments.'
      : 'Run the tournaments you direct.'

  return (
    <div>
      <PageHero
        title="Workspace"
        subtitle={subtitle}
        badges={<span className="rounded-full border border-white/20 px-2.5 py-0.5 text-xs text-white/80">{WORKSPACE_ROLES.includes(role) ? ROLE_LABELS[role] : 'Event director'}</span>}
        size="compact"
      />

      <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {isRep && !clubId && (
          <p className="mb-6 rounded-lg border border-lca-gold/40 bg-lca-gold/10 px-4 py-3 text-sm text-gold-ink-badge">
            Your account is a club rep account but isn’t linked to a club yet. Ask an LCA admin to assign your club,
            then you’ll be able to edit it and create its tournaments here.
          </p>
        )}

        {tabs.length > 1 && (
          <div role="tablist" className="mb-6 flex gap-1 overflow-x-auto border-b">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => selectTab(id)}
                className={cn(
                  '-mb-px flex min-h-11 flex-shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
                  tab === id ? 'border-lca-gold font-semibold text-ink' : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
        )}

        {tab === 'club' && clubId && <MyClubPanel clubId={clubId} onShowEvents={() => selectTab('events')} />}
        {tab === 'events' && (
          <EventsPanel
            role={role}
            clubId={clubId}
            memberId={member?.id ?? null}
            directedTournamentIds={directedTournamentIds}
          />
        )}
        {tab === 'lookup' && <LookupPanel />}
      </section>
    </div>
  )
}

// ── My club ──────────────────────────────────────────────────────────────────

function MyClubPanel({ clubId, onShowEvents }: { clubId: string; onShowEvents: () => void }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof adminGetClub>> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    adminGetClub(clubId)
      .then((d) => { if (!cancelled) setData(d) })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load club') })
    return () => { cancelled = true }
  }, [clubId])

  if (error) return <p className="text-sm text-destructive">{error}</p>
  if (!data) return <p className="text-muted-foreground" role="status">Loading…</p>

  const { club, roster, officers, reps, tournaments } = data
  // With clubKeepers on, editing the club opens Your club's page, by its page address or, with none, its id (WS09 step 9).
  const editTo = keepersOn() ? `/my/club/${club.slug || club.id}` : `/admin/clubs/${club.id}`
  const upcoming = tournaments.filter((t) => t.status !== 'completed')
  const drafts = tournaments.filter((t) => t.is_visible === 0 && t.status !== 'completed')

  // Things a rep would want to fix before their page looks finished.
  const gaps = [
    !club.description && 'a description',
    !club.meeting_schedule && 'a meeting schedule',
    !club.location && 'a meeting location',
    !club.contact_email && 'a contact email',
    !club.image_url && 'a logo',
  ].filter(Boolean) as string[]

  return (
    <div className="space-y-6">
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <ClubMark club={club} />
            <div className="min-w-0">
              <h2 className="truncate text-xl font-bold text-ink">{club.name}</h2>
              <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                {club.city}, LA{club.meeting_schedule ? ` · ${club.meeting_schedule}` : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm" className="min-h-11">
              <Link to={`/clubs/${club.id}`}><ExternalLink className="mr-1.5 size-3.5" /> Public page</Link>
            </Button>
            <Button asChild size="sm" className={`${GOLD} min-h-11`}>
              <Link to={editTo}>Edit club</Link>
            </Button>
          </div>
        </div>

        {clubPagesOn() && <p className="mt-4 text-sm text-ink [overflow-wrap:anywhere]">{messagesWords(club.contact_email)}</p>}

        {gaps.length > 0 && (
          <p className="mt-4 rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            Your public page is missing {listPhrase(gaps)}.{' '}
            <Link to={editTo} className="font-medium text-ink underline-offset-2 hover:underline">Add {gaps.length > 1 ? 'them' : 'it'}</Link>
          </p>
        )}
      </div>

      {/* With the club pages on two tiles share the row, the people who run the club and the events; with
          them off the three tiles share the row as before. */}
      <div className={clubPagesOn() ? 'grid gap-4 sm:grid-cols-2' : 'grid gap-4 sm:grid-cols-3'}>
        {/* With the club pages on a player is no longer tied to a club: the answer carries no roster, and the
            one count is of the people who run the club (decision 19), linked to their tab on the admin club page. */}
        {clubPagesOn() ? (
          <Stat label={PEOPLE_HEADING} value={officers?.length ?? 0} to={keepersOn() ? `${editTo}?tab=people` : `/admin/clubs/${club.id}?tab=people`} />
        ) : (
          <>
            <Stat label="Members on roster" value={roster?.length ?? 0} to={`/admin/clubs/${club.id}?tab=roster`} />
            <Stat label="Officers listed" value={officers?.length ?? 0} to={`/admin/clubs/${club.id}?tab=roster`} />
          </>
        )}
        <Stat
          label={drafts.length ? `Upcoming events · ${drafts.length} draft` : 'Upcoming events'}
          value={upcoming.length}
          onClick={onShowEvents}
        />
      </div>

      {/* A count of nobody reads as if the club had no one in charge, so it says what the count is of. */}
      {clubPagesOn() && !officers?.length && (
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
          No one is listed on your club’s page yet.
          {reps?.length ? ` ${reps.length === 1 ? 'The club rep is' : 'The club reps are'} ${reps.map((r) => r.full_name).join(', ')}.` : ''}
        </p>
      )}
    </div>
  )
}

function ClubMark({ club }: { club: ApiClubDetail }) {
  if (club.image_url) {
    return <img src={club.image_url} alt="" className="size-14 flex-shrink-0 rounded-lg border bg-white object-contain p-1" />
  }
  return (
    <div className="flex size-14 flex-shrink-0 items-center justify-center rounded-lg text-lg font-bold text-white"
      style={{ backgroundColor: club.color || '#1a2744' }}>
      {club.name.charAt(0)}
    </div>
  )
}

function Stat({ label, value, to, onClick }: { label: string; value: number; to?: string; onClick?: () => void }) {
  const inner = (
    <>
      <p className="text-2xl font-bold text-ink">{value}</p>
      <p className="mt-0.5 text-sm text-muted-foreground">{label}</p>
    </>
  )
  const cls = 'block rounded-xl border bg-card p-5 text-left shadow-sm transition-colors hover:border-lca-gold'
  if (to) return <Link to={to} className={cls}>{inner}</Link>
  return <button type="button" onClick={onClick} className={cn(cls, 'w-full')}>{inner}</button>
}

function listPhrase(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

// ── Events ───────────────────────────────────────────────────────────────────

function EventsPanel({ role, clubId, memberId, directedTournamentIds }: {
  role: string
  clubId: string | null
  memberId: string | null
  directedTournamentIds: string[]
}) {
  const [tournaments, setTournaments] = useState<ApiTournamentListItem[] | null>(null)
  const [completedLines, setCompletedLines] = useState<ApiCompletedTournamentLine[]>([])
  const [creation, setCreation] = useState<ApiTournamentCreation | null>(null)
  const [error, setError] = useState<string | null>(null)
  // With standingDirectors on, a tournament director asks the server what
  // they may create, and reads the list signed in, so it holds the drafts
  // they direct, the ones they created among them, with who created each.
  // A failed creation answer leaves the list without New tournament; the
  // list itself is still read signed in.
  const standing = FEATURES.standingDirectors && role === 'tournament_director'

  useEffect(() => {
    let cancelled = false
    // The events not completed, in full, and a line for each completed one (the paging plan's fourth part).
    const load = standing
      ? Promise.all([getCurrentTournaments({ signedIn: true }), getTournamentCreation().catch(() => null)])
      : getCurrentTournaments().then((list) => [list, null] as const)
    load
      .then(([list, answer]) => {
        if (cancelled) return
        setTournaments(list.tournaments)
        setCompletedLines(list.completed)
        setCreation(answer)
      })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load tournaments') })
    return () => { cancelled = true }
  }, [standing])

  // The completed events, read in full when Show completed is pressed, signed in as the first read was.
  const readCompleted = useCallback((ids: string[]) => getTournamentsByIds(ids, { signedIn: standing }), [standing])
  const directed = new Set(directedTournamentIds)
  // The list endpoint also returns every public event; keep only the ones
  // this person can manage: their club's, plus any they direct. A standing
  // director's own events count too, since the events they direct were read
  // at sign-in and one created since is not among them yet. The completed
  // events are kept by the same rule.
  const keep = (t: { id: string; club_id: string | null; created_by?: string | null }) =>
    (role === 'club_rep' && !!clubId && t.club_id === clubId) || directed.has(t.id) ||
    (standing && !!memberId && t.created_by === memberId)
  const completed = useCompletedPages(completedLines.filter(keep), readCompleted)

  if (error) return <p className="text-sm text-destructive">{error}</p>
  if (!tournaments) return <p className="text-muted-foreground" role="status">Loading…</p>

  const mine = tournaments.filter(keep)

  const ownClub = (t: ApiTournamentListItem) => role === 'club_rep' && !!clubId && t.club_id === clubId
  const creates = FEATURES.standingDirectors && creation?.canCreate === true

  return (
    <TournamentList
      tournaments={mine}
      completed={completed}
      canCreate={(role === 'club_rep' && !!clubId && !!memberId) || creates}
      canAssignDirectors={ownClub}
      emptyHint={role === 'club_rep'
        ? 'Create your club’s first tournament to get started.'
        : creates ? undefined : 'Events you’re assigned to direct will appear here.'}
    />
  )
}

// ── Member lookup ────────────────────────────────────────────────────────────

/** The member lookup, read a page at a time, with "Show more" (the paging plan's third part). */
function LookupPanel() {
  const list = useMembersPage()
  // A first page that could not be read says so in place of the table; a search that could not be read says so above
  // it, and the search box stays.
  if (!list.asked) {
    return list.error
      ? <p className="text-sm text-destructive">{list.error}</p>
      : <p className="text-muted-foreground" role="status">Loading…</p>
  }
  return (
    <>
      {list.error && <p role="alert" className="mb-3 text-sm text-destructive">{list.error}</p>}
      <MembersTable members={list.rows} page={list} />
    </>
  )
}
