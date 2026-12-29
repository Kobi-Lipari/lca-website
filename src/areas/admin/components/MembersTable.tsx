// src/areas/admin/components/MembersTable.tsx
// The member directory table. Fully editable for admins; a read-only
// lookup (name, email, membership) for everyone else who can open it.
//
// Given `page` (useMembersPage), it draws the page the server read, with the
// server's counts in the heading and "Show more" under the rows (the paging
// plan's third part). Given `page` from useMembersPages (Admin's Members tab),
// it draws one numbered page of 50, with the count line and the page links of
// src/components/Pager.tsx under the rows. Given a whole list alone, it filters
// and counts it here.
import { Fragment, useEffect, useRef, useState } from 'react'
import { Check, LogIn, Search, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Pager } from '@/components/Pager'
import { Input } from '@/components/ui/input'
import { MemberSeatsCell } from '@/areas/admin/components/MemberSeatsCell'
import type {
  ApiAdminBoardSeat,
  ApiAdminMember,
  ApiClubListItem,
  ApiSeatHolder,
} from '@/lib/api'
import { offeredRoles, ROLE_LABELS, STANDING_DIRECTOR_LINE, type MemberRole } from '@/areas/admin/roles'
import { FEATURES } from '@/lib/features'
import { needsProfile } from '@domain/members/pastMember'
import { inMembersList, MEMBERS_PAGE, type MembersPage, type MembershipFilter } from '@/areas/admin/useMembersPage'
import type { MembersPages } from '@/areas/admin/useMembersPages'
import { cn } from '@/lib/utils'
import { ADMIN_SCROLL, PHONE_FLOWS } from '@/lib/brand'
import { formatDate } from '@/lib/format'

// ── Members tab content (membership-focused, searchable + filterable; edit controls admin-only) ────

// On a phone the admin's table is drawn as one card for each member, so nothing scrolls sideways. A cell that is a
// control gets the column's name above it, since the header row is not on the screen; the header stays for a screen reader.
const CARD_ROW = 'max-sm:mb-3 max-sm:flex max-sm:flex-wrap max-sm:items-start max-sm:gap-x-3 max-sm:gap-y-2 max-sm:rounded-xl max-sm:border max-sm:p-2 max-sm:last:mb-0 max-sm:last:border'
const CARD_HALF = 'max-sm:flex max-sm:w-[calc(50%-0.375rem)] max-sm:flex-col max-sm:p-0 max-sm:before:mb-1 max-sm:before:text-xs max-sm:before:font-medium max-sm:before:text-muted-foreground max-sm:[&_input]:w-full max-sm:[&_select]:w-full max-sm:[&_select]:max-w-none'
const CARD_WHOLE = 'max-sm:flex max-sm:w-[calc(100%-7.5rem)] max-sm:flex-col max-sm:items-start max-sm:p-0 max-sm:before:mb-1 max-sm:before:text-xs max-sm:before:font-medium max-sm:before:text-muted-foreground'

/** The choices beside the search, in order, with their words. "No name yet" only with memberImport on, and not in the lookup. */
function filterChoices(lookup: boolean): { value: MembershipFilter; label: string }[] {
  const choices: { value: MembershipFilter; label: string }[] = [
    { value: 'active', label: 'Active only' },
    { value: 'all', label: 'All members' },
  ]
  if (FEATURES.memberImport && !lookup) choices.push({ value: 'unclaimed', label: 'No name yet' })
  return choices
}

/**
 * Who a row's controls are for: the member's name, or for an account made ahead that has no name yet, whose name is
 * the same placeholder on every such row, its email.
 */
function rowName(m: ApiAdminMember): string {
  return needsProfile(m) && m.email ? m.email : m.full_name
}

/**
 * Inline name editor for the members table.
 *
 * Commits on blur or Enter rather than on every keystroke: the other cells
 * here are selects and date pickers where a change event is a whole edit, but
 * a text field would otherwise fire a request per character. Escape abandons
 * the edit and restores what was there.
 */
function NameCell({
  value,
  label,
  disabled,
  onSave,
}: {
  value: string
  /** Who the box is for, as the row's other controls name them. */
  label: string
  disabled: boolean
  onSave: (next: string) => Promise<boolean>
}) {
  const [draft, setDraft] = useState(value)
  const [lastSaved, setLastSaved] = useState(value)

  // Follow the row when the stored name changes underneath us, e.g. after the
  // member list is refetched. Adjusting during render rather than in an effect
  // avoids a frame showing the stale draft.
  if (value !== lastSaved) {
    setLastSaved(value)
    setDraft(value)
  }

  const commit = async () => {
    const next = draft.trim()
    if (!next || next === value) {
      setDraft(value)
      return
    }
    const saved = await onSave(next)
    if (!saved) setDraft(value)
  }

  return (
    <Input
      className="h-11 w-full text-sm sm:w-[160px]"
      value={draft}
      disabled={disabled}
      aria-label={`Name for ${label}`}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        } else if (e.key === 'Escape') {
          setDraft(value)
          e.currentTarget.blur()
        }
      }}
    />
  )
}

/** The first and last year an expiry typed in the members table may hold; the server keeps the same two (membership.ts). */
const EXPIRY_YEARS = { first: 2000, last: 2100 }

/** Whether a date box's value is a whole date in a year a membership can end in. */
function plausibleExpiry(value: string): boolean {
  const year = Number(value.slice(0, 4))
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && year >= EXPIRY_YEARS.first && year <= EXPIRY_YEARS.last
}

/**
 * Inline expiry editor for the members table.
 *
 * A date box tells the page about every key: typing the year 2027 passes through the years 2, 20 and 202, each a whole
 * date. Saving on each one wrote the year 0002 to the member and, because the box is held while a save runs, threw the
 * typist out of it. So the box keeps what is typed and saves once, on leaving it or on Enter, as the name box does. A
 * date picked from the calendar is saved the same way, when the box is left. An emptied box clears the expiry; a date
 * in a year no membership ends in is put back as it was, and so is everything on Escape.
 */
function ExpiryCell({
  value,
  label,
  disabled,
  onSave,
}: {
  value: string
  /** Who the box is for, as the row's other controls name them. */
  label: string
  disabled: boolean
  onSave: (next: string) => void
}) {
  const [draft, setDraft] = useState(value)
  const [lastSaved, setLastSaved] = useState(value)

  // Follow the row when the stored date changes underneath us, as the name box does.
  if (value !== lastSaved) {
    setLastSaved(value)
    setDraft(value)
  }

  const commit = () => {
    if (draft === value) return
    if (draft !== '' && !plausibleExpiry(draft)) {
      setDraft(value)
      return
    }
    onSave(draft)
    // An emptied box shows the stored date until the save is made, since the page may ask first and be told no.
    if (draft === '') setDraft(value)
  }

  return (
    <Input
      type="date"
      className="h-11 w-[140px] text-xs"
      value={draft}
      min={`${EXPIRY_YEARS.first}-01-01`}
      max={`${EXPIRY_YEARS.last}-12-31`}
      disabled={disabled}
      aria-label={`Expires for ${label}`}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        } else if (e.key === 'Escape') {
          setDraft(value)
        }
      }}
    />
  )
}

/** Edit handlers: required when isAdmin, unused in the read-only lookup. */
export interface MembersTableAdminProps {
  clubs: ApiClubListItem[]
  savingId: string | null
  boardSeats: ApiAdminBoardSeat[]
  seatHolders: ApiSeatHolder[]
  onRoleChange: (memberId: string, role: MemberRole) => void
  onClubChange: (memberId: string, clubId: string) => void
  onMembershipChange: (memberId: string, field: 'status' | 'expiry', value: string) => void
  onNameChange: (memberId: string, fullName: string) => Promise<boolean>
  onDelete: (m: ApiAdminMember) => void
  onChangeEmail: (m: ApiAdminMember) => void
  /** The admin's own member id: their own email is changed on My LCA. */
  selfId?: string
  onImpersonate: (m: ApiAdminMember) => void
  onSeatAdd: (seatId: string, memberId: string) => void
  onSeatRemove: (seatId: string, memberId: string) => void
  /** LCA Observer: show every admin column, but as text with no controls. */
  viewOnly?: boolean
}

export function MembersTable({ members, admin, page, lookup = false, noEmail = false }: {
  /** The rows: with `page`, its rows; without, the whole list. */
  members: ApiAdminMember[]
  /** Pass to get the editable admin table; omit for a read-only lookup. */
  admin?: MembersTableAdminProps
  /**
   * The page the server read and its counts: with "Show more" (useMembersPage) or numbered (useMembersPages); omit to
   * filter and count a whole list here.
   */
  page?: MembersPage | MembersPages
  /** The Workspace's member lookup: finding a person, with nothing about accounts still to be named. */
  lookup?: boolean
  /** For a viewer who is sent no addresses: no Email column, and the search does not offer it. */
  noEmail?: boolean
}) {
  // Numbered pages, or "Show more": one of the two, or neither for a whole list.
  const numbered = page && 'pageCount' in page ? page : null
  const growing = page && !('pageCount' in page) ? page : null
  const isAdmin = !!admin
  const canEdit = isAdmin && !admin!.viewOnly
  // With the club pages on (newClubs and newLook together, as clubPagesOn in src/areas/clubs/switches.ts reads them,
  // which this area may not import), players are not tied to clubs (decision 19): no club column and no club select.
  const clubColumn = isAdmin && !(FEATURES.newClubs && FEATURES.newLook)
  const [ownFilter, setOwnFilter] = useState<MembershipFilter>('active')
  const [ownSearch, setOwnSearch] = useState('')
  const filter = page ? page.filter : ownFilter
  const setFilter = page ? page.setFilter : setOwnFilter
  const search = page ? page.search : ownSearch
  const setSearch = page ? page.setSearch : setOwnSearch
  const typed = search.trim()

  // Search matches name, email, or US Chess ID (case-insensitive substring).
  // When a search is typed, it looks across ALL members regardless of the
  // active/all toggle, so "is this person in the system?" always gets a
  // truthful answer, with the status badge/select showing whether they're
  // active. With no search, the toggle behaves as before. With `page`, the
  // rows, the heading and the words under an empty list are those of the
  // search or filter the server last answered.
  const query = page ? (page.asked?.query ?? '') : typed.toLowerCase()
  const words = page ? (page.asked?.words ?? '') : typed
  const shownFilter = page ? (page.asked?.filter ?? filter) : filter
  const filtered = members.filter((m) => inMembersList(m, shownFilter, query))
  const shown = page ? page.total : filtered.length
  const all = page ? page.all : members.length
  // Accounts made ahead that nobody has given a name yet, counted in the total's heading with memberImport on.
  const unclaimed = !FEATURES.memberImport ? 0 : page ? page.unclaimed : members.filter((m) => needsProfile(m)).length
  const heading = query
    ? `· ${shown} match${shown !== 1 ? 'es' : ''} of ${all}`
    : shownFilter === 'active'
      ? `· ${shown} active`
      : shownFilter === 'unclaimed'
        ? `· ${shown} with no name yet`
        : unclaimed > 0 && !lookup
          ? `· ${shown} total, of which ${unclaimed} with no name yet`
          : `· ${shown} total`

  // After "Show more" reads the last page, its button is gone, so the focus moves to the first row it brought, once
  // that row is drawn. While more are left, the focus stays on the button.
  const left = growing?.left ?? 0
  async function showMore() {
    if (!growing || growing.loadingMore) return
    const { first, left: still } = await growing.showMore()
    if (first && still === 0) setTimeout(() => document.getElementById(`member-row-${first}`)?.focus())
  }

  // A new numbered page starts at its first row, wherever the rows' box was scrolled to.
  const box = useRef<HTMLDivElement>(null)
  const shownPage = numbered?.pageNumber
  useEffect(() => {
    const el = box.current
    if (!el) return
    el.scrollTop = 0
    // On a phone the box has no scroll of its own, so the page is brought back to the first member instead.
    if (el.getBoundingClientRect().top < 0) el.scrollIntoView?.({ block: 'start' })
  }, [shownPage])

  // With standingDirectors on, the role select of a member who holds the
  // standing director role has the one line on what it allows beside it, as
  // visible text the select names as its description, and never as a title,
  // which a mouse alone would reach.
  const standingLine = (m: ApiAdminMember) => FEATURES.standingDirectors && m.role === 'tournament_director'

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      active: 'bg-ok-100 text-ok',
      expired: 'bg-destructive/10 text-destructive',
      none: 'bg-muted text-muted-foreground',
    }
    return map[status] ?? 'bg-muted text-muted-foreground'
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Members{' '}
          {heading}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder={noEmail ? 'Search name, US Chess ID…' : 'Search name, email, US Chess ID…'}
              aria-label={noEmail ? 'Search members by name or US Chess ID' : 'Search members by name, email or US Chess ID'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-11 w-56 pl-8 text-sm"
            />
          </div>
          <div className={cn('flex gap-1.5 rounded-lg border p-1', typed && 'opacity-50')}>
            {filterChoices(lookup).map(({ value: f, label }) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                disabled={!!typed}
                aria-pressed={filter === f}
                className={cn(
                  // With memberImport on, the choices read in sentence case ("No name yet"), and the one chosen shows
                  // a check mark too, so it is told by shape as well as by colour.
                  FEATURES.memberImport
                    ? 'inline-flex min-h-11 items-center gap-1 rounded-md px-3 py-1 text-xs font-medium transition-colors'
                    : 'min-h-11 rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors',
                  filter === f ? 'bg-brand-navy text-white' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {FEATURES.memberImport && filter === f && <Check className="size-3.5" aria-hidden="true" />}
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div ref={box} aria-busy={numbered?.loading || undefined} className={cn(`${ADMIN_SCROLL} ${PHONE_FLOWS} scroll-mt-[var(--header-h,0px)] rounded-xl border`, isAdmin && 'max-sm:border-0')}>
        {/*
          On a phone each member is a block, or for an admin a card, so nothing is cut off. The roles are written out
          because a table drawn as blocks can lose them.
        */}
        <table role="table" data-admin-table={isAdmin || undefined} className={cn('w-full text-left text-sm', 'max-sm:block', isAdmin ? 'sm:min-w-[820px]' : 'sm:min-w-[640px]')}>
          <thead role="rowgroup" className="sticky top-0 z-10 bg-muted max-sm:sr-only">
            <tr role="row" className="border-b bg-muted">
              <th role="columnheader" className="sticky left-0 z-10 bg-muted px-2 py-2.5 font-semibold">Name</th>
              {!noEmail && <th role="columnheader" className="px-2 py-2.5 font-semibold">Email</th>}
              <th role="columnheader" className="px-2 py-2.5 font-semibold">Membership</th>
              <th role="columnheader" className="px-2 py-2.5 font-semibold">Expires</th>
              {isAdmin && <th role="columnheader" className="px-2 py-2.5 font-semibold">Role</th>}
              {clubColumn && <th role="columnheader" className="px-2 py-2.5 font-semibold">Club</th>}
              {isAdmin && <th role="columnheader" className="px-2 py-2.5 font-semibold">Board seats</th>}
              {canEdit && <th role="columnheader" className="w-11 px-1 py-2.5" />}
              {canEdit && <th role="columnheader" className="w-11 px-1 py-2.5" />}
            </tr>
          </thead>
          <tbody role="rowgroup" className="max-sm:block">
            {filtered.length === 0 ? (
              <tr className="max-sm:block">
                <td role="cell" colSpan={isAdmin ? (clubColumn ? 9 : 8) : noEmail ? 3 : 4} className="px-3 py-8 text-center text-muted-foreground max-sm:block">
                  {query
                    ? <>No members match "{words}".</>
                    : shownFilter === 'active' ? 'No active members found.' : 'No members found.'}
                </td>
              </tr>
            ) : (
              filtered.map((m) => (
                <tr
                  role="row"
                  key={m.id}
                  // A row "Show more" brought can take the focus; the first page's rows are drawn as before.
                  id={growing?.more.has(m.id) ? `member-row-${m.id}` : undefined}
                  tabIndex={growing?.more.has(m.id) ? -1 : undefined}
                  className={cn(
                    'border-b last:border-0',
                    isAdmin ? CARD_ROW : 'max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-3 max-sm:py-2',
                    growing?.more.has(m.id) && 'outline-none focus:ring-3 focus:ring-inset focus:ring-focus',
                  )}
                >
                  <td role="cell" className={cn('sticky left-0 z-[5] bg-background px-2 py-2.5 font-medium max-sm:static max-sm:w-full', isAdmin ? 'max-sm:p-0' : 'max-sm:py-0.5')}>
                    {canEdit ? (
                      <NameCell
                        value={m.full_name}
                        label={rowName(m)}
                        disabled={admin!.savingId === m.id}
                        onSave={(next) => admin!.onNameChange(m.id, next)}
                      />
                    ) : (
                      m.full_name
                    )}
                  </td>
                  {!noEmail && (
                  <td role="cell" className={cn('px-2 py-2.5 text-muted-foreground', isAdmin && 'min-w-[150px] [overflow-wrap:anywhere] max-sm:w-full max-sm:p-0', !isAdmin && '[overflow-wrap:anywhere] max-sm:w-full max-sm:py-0.5')}>
                    {/* A long address breaks after the @ before it breaks inside a word. */}
                    {m.email?.split('@').map((part, i) => <Fragment key={i}>{i > 0 && <>@<wbr /></>}{part}</Fragment>)}
                    {canEdit && !m.guardian_id && m.role !== 'lca_admin' && m.id !== admin!.selfId && (
                      <button
                        type="button"
                        onClick={() => admin!.onChangeEmail(m)}
                        className="flex min-h-11 items-center whitespace-nowrap rounded-md text-sm font-medium text-ink underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-focus"
                        aria-label={`Change email for ${rowName(m)}`}
                      >
                        Change email
                      </button>
                    )}
                  </td>
                  )}
                  <td role="cell" className={cn('px-2 py-2.5', isAdmin ? `${CARD_HALF} max-sm:before:content-['Membership']` : 'max-sm:py-0.5')}>
                    {canEdit ? (
                      <select
                        className="min-h-11 rounded-md border bg-background px-2 py-1 text-xs"
                        value={m.membership_status}
                        aria-label={`Membership for ${rowName(m)}`}
                        disabled={admin!.savingId === m.id}
                        onChange={(e) => admin!.onMembershipChange(m.id, 'status', e.target.value)}
                      >
                        <option value="active">Active</option>
                        <option value="expired">Expired</option>
                        <option value="none">None</option>
                      </select>
                    ) : (
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium capitalize', statusBadge(m.membership_status))}>
                        {m.membership_status}
                      </span>
                    )}
                  </td>
                  <td
                    role="cell"
                    className={cn('px-2 py-2.5', isAdmin ? `${CARD_HALF} max-sm:before:content-['Expires']` : 'max-sm:py-0.5', !isAdmin && m.membership_expiry && "max-sm:before:mr-1 max-sm:before:text-muted-foreground max-sm:before:content-['Expires']")}
                  >
                    {canEdit ? (
                      <ExpiryCell
                        value={m.membership_expiry ?? ''}
                        label={rowName(m)}
                        disabled={admin!.savingId === m.id}
                        onSave={(next) => admin!.onMembershipChange(m.id, 'expiry', next)}
                      />
                    ) : (
                      <span className="text-muted-foreground">{m.membership_expiry ? formatDate(m.membership_expiry, { year: true }) : 'No expiry'}</span>
                    )}
                  </td>
                  {isAdmin && !canEdit && (
                    <td role="cell" className={`px-2 py-2.5 text-sm ${CARD_HALF} max-sm:before:content-['Role']`}>{ROLE_LABELS[m.role as MemberRole] ?? m.role}</td>
                  )}
                  {clubColumn && !canEdit && (
                    <td role="cell" className={`px-2 py-2.5 text-sm text-muted-foreground ${CARD_HALF} max-sm:before:content-['Club']`}>
                      {admin!.clubs.find((c) => c.id === m.club_id)?.name ?? 'No club'}
                    </td>
                  )}
                  {isAdmin && !canEdit && (
                    <td role="cell" className={`px-2 py-2.5 text-sm text-muted-foreground ${CARD_WHOLE} max-sm:before:content-['Board_seats']`}>
                      {admin!.seatHolders
                        .filter((h) => h.member_id === m.id)
                        .map((h) => admin!.boardSeats.find((b) => b.id === h.seat_id)?.role)
                        .filter(Boolean)
                        .join(', ') || 'None'}
                    </td>
                  )}
                  {canEdit && (
                    <td role="cell" className={`px-2 py-2.5 ${CARD_HALF} max-sm:before:content-['Role']`}>
                      <select
                        className="min-h-11 max-w-[140px] rounded-md border bg-background px-2 py-1 text-xs"
                        value={m.role}
                        aria-label={`Role for ${rowName(m)}`}
                        disabled={admin!.savingId === m.id}
                        aria-describedby={standingLine(m) ? `standing-director-line-${m.id}` : undefined}
                        onChange={(e) => admin!.onRoleChange(m.id, e.target.value as MemberRole)}
                      >
                        {offeredRoles(m.role as MemberRole).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                      </select>
                      {standingLine(m) && (
                        <p id={`standing-director-line-${m.id}`} className="mt-1 max-w-[240px] text-xs text-muted-foreground">
                          {STANDING_DIRECTOR_LINE}
                        </p>
                      )}
                    </td>
                  )}
                  {canEdit && clubColumn && (
                    <td role="cell" className={`px-2 py-2.5 ${CARD_HALF} max-sm:before:content-['Club']`}>
                      <select
                        className="min-h-11 max-w-[180px] rounded-md border bg-background px-2 py-1 text-sm"
                        value={m.club_id ?? ''}
                        aria-label={`Club for ${rowName(m)}`}
                        disabled={admin!.savingId === m.id}
                        onChange={(e) => admin!.onClubChange(m.id, e.target.value)}
                      >
                        <option value="">No club</option>
                        {admin!.clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </td>
                  )}
                  {canEdit && (
                    <td role="cell" className={`px-2 py-2.5 ${CARD_WHOLE} max-sm:before:content-['Board_seats']`}>
                      <MemberSeatsCell
                        member={m}
                        name={rowName(m)}
                        seats={admin!.boardSeats}
                        holders={admin!.seatHolders}
                        busy={admin!.savingId === m.id}
                        onAdd={admin!.onSeatAdd}
                        onRemove={admin!.onSeatRemove}
                      />
                    </td>
                  )}
                  {canEdit && (
                    <td role="cell" className="px-1 py-2.5 max-sm:ml-auto max-sm:self-end max-sm:p-0">
                      <button
                        type="button"
                        onClick={() => admin!.onImpersonate(m)}
                        disabled={m.role === 'lca_admin'}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
                        title={m.role === 'lca_admin' ? "Can't log in as another admin" : 'Log in as this member'}
                        aria-label={m.role === 'lca_admin' ? `Log in as ${rowName(m)}. Not for another admin.` : `Log in as ${rowName(m)}`}
                      >
                        <LogIn className="size-4" />
                      </button>
                    </td>
                  )}
                  {canEdit && (
                    <td role="cell" className="px-1 py-2.5 max-sm:self-end max-sm:p-0">
                      <button type="button" onClick={() => admin!.onDelete(m)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-destructive" title="Delete member" aria-label={`Delete ${rowName(m)}`}>
                        <Trash2 className="size-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {numbered && (
        <Pager
          page={numbered.pageNumber}
          count={numbered.pageCount}
          size={numbered.pageSize}
          total={shown}
          noun="members"
          one="member"
          hrefFor={numbered.hrefFor}
          label="Members pages"
          busy={numbered.loading}
        />
      )}
      {growing && (left > 0 || growing.moreError) && (
        <div data-slot="members-more" className="mt-3 flex flex-wrap items-center gap-3">
          {left > 0 && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 min-w-11"
              // Held rather than disabled while loading, so the focus stays on the button.
              aria-disabled={growing.loadingMore || undefined}
              onClick={() => void showMore()}
            >
              {growing.loadingMore ? 'Loading…' : `Show ${Math.min(MEMBERS_PAGE, left)} more (${left} left)`}
            </Button>
          )}
          {growing.moreError && <p role="alert" className="text-sm text-destructive">{growing.moreError}</p>}
        </div>
      )}
    </div>
  )
}
