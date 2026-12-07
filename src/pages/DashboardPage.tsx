// src/pages/DashboardPage.tsx
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Building2,
  Calendar,
  CreditCard,
  KeyRound,
  UserCircle,
  MessageSquare,
  Plus,
  Shield,
  Trophy,
  User,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/contexts/auth-context'
import {
  ApiError,
  getMe,
  getMyTickets,
  updateMe,
  type ApiMember,
  type ApiRegistration,
  type ApiSupportTicket,
} from '@/lib/api'
import { ROLE_LABELS, canAccessAdmin, holdsPresidentSeat, isViewOnlyAdmin } from '@/areas/admin/roles'
import { useMediaManager } from '@/areas/admin/useMediaManager'
import { NewsletterCard } from '@/areas/admin/newsletter/NewsletterCard'
import UscfSearchInput, { type UscfPlayerResult } from '@/areas/membership/components/UscfSearchInput'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { FEATURES } from '@/lib/features'
import { usePageTitle } from '@/hooks/usePageTitle'
import { FamilyCard } from '@/areas/households/components/FamilyCard'
import { SwitchTo } from '@/areas/households/components/SwitchTo'
import { BoardPhotoCard } from '@/areas/governance/components/BoardPhotoCard'
import { BoardEntryPrompt } from '@/areas/governance/components/BoardEntryPrompt'
import { UsChessBadge, UsChessMembershipDetail } from '@/areas/membership/components/UsChessMembership'
import { usChessState } from '@/areas/membership/usChess'
import { YourTools } from '@/components/dashboard/YourTools'
import { EMAIL_REQUESTS_HREF, REGION_CARD_ID } from '@/components/dashboard/yourTools'
import { DashboardTabList } from '@/components/dashboard/DashboardTabList'
import {
  AdminTabHead,
  AttentionList,
  BoardTabHead,
  ClubTabHead,
  MailTabHead,
  RegionTabHead,
  TournamentsTabHead,
} from '@/components/dashboard/RoleTabPanels'
import {
  attentionItems,
  dashboardTabs,
  panelIdFor,
  searchForTab,
  tabFromAddress,
  tabIdFor,
  tabsWithWaiting,
  toolsCardOnOverview,
  type TabId,
  type TabsHolder,
} from '@/components/dashboard/dashboardTabs'
import { useWaitingCounts } from '@/components/dashboard/useWaitingCounts'
import { formatDate } from '@/lib/format'
import { partsOf } from '@domain/members/nameParts'

type MembershipStatus = 'active' | 'expired' | 'none'

const statusConfig: Record<MembershipStatus, { label: string; className: string }> = {
  active: { label: 'Active', className: 'bg-ok-100 text-ok' },
  expired: { label: 'Expired', className: 'bg-destructive/10 text-destructive' },
  none: { label: 'No membership', className: 'bg-muted text-muted-foreground' },
}

const ticketStatusColors: Record<string, string> = {
  open: 'bg-info-100 text-info-800',
  new: 'bg-info-100 text-info-800',
  answered: 'bg-ok-100 text-ok',
  in_progress: 'bg-warn-yellow-100 text-warn-yellow-800',
  resolved: 'bg-quiet-100 text-quiet-600',
}

const ticketStatusLabels: Record<string, string> = {
  open: 'New',
  new: 'New',
  answered: 'Answered',
  in_progress: 'In Progress',
  resolved: 'Resolved',
}

const goldButtonClass =
  'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

export function DashboardPage() {
  const { user, role, member: authMember, directedTournaments, managedClubs, seats, isBoardMember } = useAuth()
  // Who may send the newsletter, as the menu reads it for its Newsletter link: an LCA admin, the President seat's
  // holder and the Media manager seat's holder, with the newsletter's page on.
  const mayBeMediaManager = FEATURES.mailLists && isBoardMember && (!canAccessAdmin(role) || (isViewOnlyAdmin(role) && seats.length > 0))
  const mediaManager = useMediaManager(mayBeMediaManager)
  const sendsNewsletter = FEATURES.mailPage && (role === 'lca_admin' || holdsPresidentSeat(seats) || (mayBeMediaManager && mediaManager.mediaManager))
  const [member, setMember] = useState<ApiMember | null>(null)
  const [registrations, setRegistrations] = useState<ApiRegistration[]>([])
  // The children on the account, for "Switch to" (decision 104); kept in step with the family card.
  const [children, setChildren] = useState<Array<{ id: string; full_name: string }>>([])
  // Goes up when the photo or bio is changed below, so the Board page reminder reads the list again.
  const [boardEntryVersion, setBoardEntryVersion] = useState(0)
  const [tickets, setTickets] = useState<ApiSupportTicket[]>([])
  const [loadingData, setLoadingData] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [fullName, setFullName] = useState('')
  // With nameParts on, the name is asked for in two parts.
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [emailInput, setEmailInput] = useState('')
  const [emailChangePassword, setEmailChangePassword] = useState('')
  const [uscfPlayer, setUscfPlayer] = useState<UscfPlayerResult | null>(null)
  // What is actually in the ID box. uscfPlayer only exists once US Chess has
  // confirmed a record, and a save must still honour an unconfirmed ID or a
  // cleared field — both of which leave uscfPlayer null.
  const [uscfIdDraft, setUscfIdDraft] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveNotice, setSaveNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [changingPassword, setChangingPassword] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null)
  const [passwordSaving, setPasswordSaving] = useState(false)

  usePageTitle('My Profile')
  const location = useLocation()
  const navigate = useNavigate()

  // With dashboardTabs on, an address's "#" part opens its tab (above), then
  // the page goes to the part itself once the page's answers are in.
  useEffect(() => {
    if (!FEATURES.dashboardTabs || loadingData || !location.hash) return
    const id = decodeURIComponent(location.hash.slice(1))
    const timer = window.setTimeout(() => {
      const target = document.getElementById(id)
      if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'start' })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadingData, location.hash])

  useEffect(() => {
    async function load() {
      try {
        const data = await getMe()
        setMember(data.member)
        setRegistrations(data.registrations)
        setChildren(data.children ?? [])
        setFullName(data.member.full_name)
        setFirstName(partsOf(data.member).first)
        setLastName(partsOf(data.member).last)
        setEmailInput(data.member.email)
        setUscfIdDraft(data.member.uscf_id ?? '')
        setLoadError(null)
      } catch (err) {
        // AuthContext signs out on a 401, so ProtectedRoute is about to send
        // them to /login — say something human in the moment before it does,
        // rather than flashing a bare "Unauthorized".
        setLoadError(
          err instanceof ApiError && err.status === 401
            ? 'Your session has expired. Taking you back to the login page…'
            : err instanceof Error
              ? err.message
              : 'Failed to load profile',
        )
      } finally {
        setLoadingData(false)
      }
      // Tickets load separately and best-effort: a support hiccup should
      // never block the dashboard itself.
      try {
        const t = await getMyTickets()
        setTickets(t.tickets)
      } catch {
        // leave tickets empty; the section still links to /support
      }
    }
    load()
  }, [user?.id])

  /**
   * Proves the person at the keyboard knows the current password, not just
   * that a session is open. Changing either the password or the email is
   * enough to take an account over for good — a new address plus a password
   * reset locks the real owner out — so both are gated the same way.
   */
  async function reauthenticate(password: string): Promise<boolean> {
    const accountEmail = member?.email || user?.email || ''
    if (!accountEmail) return false
    const { error } = await supabase.auth.signInWithPassword({
      email: accountEmail,
      password,
    })
    return !error
  }

  async function handleProfileSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedEmail = emailInput.trim()
    const changingEmail = !!trimmedEmail && trimmedEmail !== member?.email

    setSaving(true)
    setSaveError(null)
    setSaveNotice(null)
    try {
      // Checked before anything is written, so a wrong password leaves the
      // profile untouched rather than half-saved.
      if (changingEmail && !(await reauthenticate(emailChangePassword))) {
        setSaveError('That password is incorrect, so your email was not changed.')
        return
      }

      const updated = await updateMe({
        ...(FEATURES.nameParts ? { firstName, lastName } : { fullName }),
        uscfId: uscfPlayer?.uscfId ?? (uscfIdDraft.trim() || null),
      })
      setMember(updated)
      setFullName(updated.full_name)
      setFirstName(partsOf(updated).first)
      setLastName(partsOf(updated).last)
      setUscfPlayer(null)
      setUscfIdDraft(updated.uscf_id ?? '')

      // Email lives on the Supabase auth identity, not the D1 member row —
      // change it separately and let Supabase's confirmation-link flow
      // gate when it actually takes effect.
      let emailChangeStarted = false
      if (changingEmail) {
        const { error: emailError } = await supabase.auth.updateUser({ email: trimmedEmail })
        if (emailError) {
          // The profile write above has already committed. Saying only that
          // the email failed would read as "nothing saved", so name the part
          // that did land — and leave the form open so they can correct the
          // address without retyping everything.
          setSaveError(
            `Saved your name and US Chess details, but the email address was not changed: ${emailError.message}`,
          )
          return
        }
        emailChangeStarted = true
      }

      setEditing(false)
      setEmailChangePassword('')
      setSaveNotice(
        emailChangeStarted
          ? `Saved. Check ${trimmedEmail} for a link to confirm your new email address. It won't change until you do.`
          : null,
      )
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save profile')
    } finally {
      setSaving(false)
    }
  }

  async function handlePasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPasswordError(null)
    setPasswordNotice(null)

    if (newPassword !== confirmNewPassword) {
      setPasswordError('New passwords do not match.')
      return
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.')
      return
    }
    setPasswordSaving(true)
    try {
      if (!(await reauthenticate(currentPassword))) {
        setPasswordError('Current password is incorrect.')
        return
      }

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
      if (updateError) {
        setPasswordError(updateError.message)
        return
      }

      setPasswordNotice('Password updated.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      setChangingPassword(false)
    } finally {
      setPasswordSaving(false)
    }
  }

  const displayName = member?.full_name || user?.email?.split('@')[0] || 'Member'
  const email = member?.email || user?.email || ''
  const membershipStatus = (member?.membership_status ?? 'none') as MembershipStatus
  const status = statusConfig[membershipStatus]
  const membershipExpiry = member?.membership_expiry ?? 'Not yet purchased'

  const upcomingRegistrations = registrations.filter(
    (reg) => !reg.withdrawn_at && (reg.payment_status === 'paid' || reg.payment_status === 'pending'),
  )

  // With dashboardTabs on, the page is in tabs (see src/components/dashboard/dashboardTabs.ts):
  // `show` says whether one of the long page's blocks is drawn (always, with
  // the switch off), and `only` whether one of the tabs' own parts is.
  const tabsOn = FEATURES.dashboardTabs
  const holdsMediaManager = mayBeMediaManager && mediaManager.mediaManager
  const tabsHolder: TabsHolder = {
    role,
    accountRole: authMember?.role ?? null,
    clubId: authMember?.club_id ?? null,
    seats: seats.length,
    mediaManager: holdsMediaManager,
    directedTournaments: directedTournaments.length,
    managedClubs: managedClubs.length,
    parent: children.length > 0 || member?.membership_type === 'family',
  }
  const tabIds = dashboardTabs(tabsHolder)
  const current = tabFromAddress(location.search, location.hash, tabIds)
  const show = (tab: TabId) => !tabsOn || current === tab
  const only = (tab: TabId) => tabsOn && current === tab
  // The newsletter card is on the tab of whoever sends it: the Media manager's
  // Mail, an LCA admin's Admin, the President's Board.
  const newsletterTab: TabId = holdsMediaManager ? 'mail' : role === 'lca_admin' ? 'admin' : 'board'
  // The family card is on Family for a parent, and on Profile for any other adult, who adds a child there.
  const familyTab: TabId = tabIds.includes('family') ? 'family' : 'profile'
  const reviewTab: TabId | null = role === 'lca_admin' ? 'admin' : tabIds.includes('region') ? 'region' : null
  const regionalSeat = authMember?.role !== 'guest' && seats.some((seat) => seat.category === 'regional_rep')
  const counts = useWaitingCounts({
    announceRequests: sendsNewsletter && FEATURES.mailAsk,
    region: role === 'lca_admin' || (reviewTab === 'region' && regionalSeat),
    notDelivered: role === 'lca_admin' || holdsMediaManager,
  }, tabsOn && !loadingData && !loadError)
  const items = attentionItems({
    tabs: tabIds,
    membershipStatus: member?.membership_status ?? null,
    membershipExpiry: member?.membership_expiry ?? null,
    uscfId: member?.uscf_id ?? null,
    uscfExpiration: member?.uscf_expiration ?? null,
    ticketsAnswered: tickets.filter((t) => t.status === 'answered').length,
    announceRequests: counts.announceRequests,
    announceTab: sendsNewsletter ? newsletterTab : null,
    announceHref: FEATURES.mailOnePage ? EMAIL_REQUESTS_HREF : '/admin/newsletter',
    clubRequests: counts.clubRequests,
    eventsInReview: counts.eventsInReview,
    reviewTab,
    notDelivered: counts.notDelivered,
    notDeliveredTab: role === 'lca_admin' ? 'admin' : holdsMediaManager ? 'mail' : null,
  })
  const itemsOn = (tab: TabId) => items.filter((item) => item.tab === tab)

  /** Opens a tab: a click is a step Back returns from; a key press only replaces the open tab. */
  function selectTab(id: TabId, how: 'key' | 'click') {
    navigate({ pathname: location.pathname, search: searchForTab(location.search, id) }, { replace: how === 'key' })
  }

  return (
    <div>
      <section className="border-b-4 border-lca-gold bg-brand-navy text-white">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <div className="flex items-center gap-3">
            <UserCircle className="size-8 text-lca-gold sm:size-10" />
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                My Profile
              </h1>
              <p className="mt-2 max-w-2xl text-white/80">
                Welcome back, {displayName}. Manage your membership, view
                registrations, and track your tournament history.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-12">
        {loadingData && (
          <p className="text-muted-foreground" role="status">Loading your profile...</p>
        )}
        {loadError && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {loadError}
          </p>
        )}

        {!loadingData && !loadError && (
          <PanelFrame
            tabsOn={tabsOn}
            current={current}
            above={
              <>
                <SwitchTo children={children} current="me" className="mb-8" />
                {tabsOn && <DashboardTabList tabs={tabsWithWaiting(tabIds, items)} current={current} onSelect={selectTab} />}
              </>
            }
          >
            {only('overview') && <AttentionList items={items} />}
            {/* With mailOnePage on, Your tools takes the tools card's place and
                holds every tool's link, the region card's way in among them. */}
            {FEATURES.mailOnePage && show('overview') && <YourTools />}
            {/* With dashboardTabs on, the card's links are on the role tabs; it stays on Overview only for
                someone whose role has no tab to hold them. */}
            {!FEATURES.mailOnePage && (!tabsOn || (current === 'overview' && toolsCardOnOverview(tabsHolder))) && (canAccessAdmin(role) || role === 'club_rep' || role === 'tournament_director' || role === 'lca_auditor' || directedTournaments.length > 0) && (
              <div className="mb-8 rounded-xl border bg-card p-6 shadow-sm">
                <h2 className="text-lg font-bold text-ink">
                  {role === 'member' ? 'Event director' : ROLE_LABELS[role]} tools
                </h2>
                <div className="mt-4 flex flex-wrap gap-3">
                  {canAccessAdmin(role) ? (
                    <Button asChild className={goldButtonClass}>
                      <Link to="/admin">
                        <Shield className="size-4" />
                        Admin Panel
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild className={goldButtonClass}>
                      <Link to="/workspace">
                        <Shield className="size-4" />
                        Open workspace
                      </Link>
                    </Button>
                  )}
                  {role === 'club_rep' && authMember?.club_id && (
                    <Button asChild variant="outline">
                      <Link to={`/admin/clubs/${authMember.club_id}`}>
                        <Building2 className="size-4" />
                        Edit club page
                      </Link>
                    </Button>
                  )}
                  {role !== 'lca_admin' &&
                    directedTournaments.map((t) => (
                      <Button key={t.id} asChild variant="outline">
                        <Link to={`/admin/tournaments/${t.id}`}>
                          <Trophy className="size-4" />
                          Manage {t.name}
                        </Link>
                      </Button>
                    ))}
                </div>
              </div>
            )}

            {only('admin') && <AdminTabHead viewOnly={role !== 'lca_admin'} items={itemsOn('admin')} />}
            {only('board') && (
              <BoardTabHead seats={seats} boardInbox={isBoardMember} groupEmail={holdsPresidentSeat(seats) && !canAccessAdmin(role)} />
            )}
            {only('tournaments') && (
              <TournamentsTabHead events={directedTournaments} standing={FEATURES.standingDirectors && role === 'tournament_director'} />
            )}
            {only('club') && authMember?.club_id && (
              <ClubTabHead clubId={authMember.club_id} creates={role === 'club_rep' && !!authMember.id} />
            )}
            {only('mail') && <MailTabHead items={itemsOn('mail')} />}
            {sendsNewsletter && show(newsletterTab) && <NewsletterCard />}
            {only('region') && <RegionTabHead items={itemsOn('region')} regionOpen={FEATURES.clubKeepers && regionalSeat} />}

            {/* Regional representatives manage every club in their region. A
                guest account is offered no Open My region: My region's guard
                and its answer turn a guest away, seat or no seat. Nor is a
                guest drawn a club's Manage link, since the server refuses a
                guest the club's admin page: each club is a plain row. */}
            {show('region') && role !== 'lca_admin' && managedClubs.length > 0 && (
              <div id={REGION_CARD_ID} className="mb-8 scroll-mt-24 rounded-xl border bg-card p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                  <Building2 className="size-5 text-gold-ink" /> Clubs in your region
                </h2>
                {/* With clubKeepers on, the way into My region (WS09 step 11). */}
                {FEATURES.clubKeepers && !FEATURES.mailOnePage && authMember?.role !== 'guest' && (
                  <Button asChild variant="outline" className="mt-3 min-h-11 px-4">
                    <Link to="/workspace/region">Open My region</Link>
                  </Button>
                )}
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {managedClubs.map((c) =>
                    authMember?.role === 'guest' ? (
                      <li
                        key={c.id}
                        className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-ink">{c.name}</span>
                          {c.region && <span className="block text-xs text-muted-foreground">{c.region}</span>}
                        </span>
                      </li>
                    ) : (
                      <li key={c.id}>
                        <Link
                          to={`/admin/clubs/${c.id}`}
                          className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors hover:border-ink/40 hover:bg-muted/40"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-ink">{c.name}</span>
                            {c.region && <span className="block text-xs text-muted-foreground">{c.region}</span>}
                          </span>
                          <span className="flex-shrink-0 text-xs font-medium text-ink">Manage →</span>
                        </Link>
                      </li>
                    ),
                  )}
                </ul>
              </div>
            )}

            <div className={tabsOn ? undefined : 'grid gap-6 lg:grid-cols-3'}>
              {show('profile') && (
                <div id="profile" className="scroll-mt-24 rounded-xl border bg-card p-6 shadow-sm lg:col-span-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <User className="size-5 text-gold-ink" />
                      <h2 className="text-lg font-bold text-ink">Profile</h2>
                    </div>
                    {!editing && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 min-w-11"
                        onClick={() => setEditing(true)}
                      >
                        Edit
                      </Button>
                    )}
                  </div>

                  {saveNotice && !editing && (
                    <p className="mt-3 rounded-lg border border-lca-gold/30 bg-lca-gold/10 px-3 py-2 text-xs text-ink">
                      {saveNotice}
                    </p>
                  )}

                  {editing ? (
                    <form onSubmit={handleProfileSave} className="mt-4 space-y-4">
                      {saveError && (
                        <p className="text-sm text-destructive">{saveError}</p>
                      )}
                      {FEATURES.nameParts ? (
                        <fieldset className="grid gap-4 sm:grid-cols-2">
                          <legend className="mb-2 text-sm font-medium text-ink sm:col-span-2">Your name</legend>
                          <div className="space-y-2">
                            <Label htmlFor="firstName">First name</Label>
                            <Input
                              id="firstName"
                              value={firstName}
                              onChange={(e) => setFirstName(e.target.value)}
                              autoComplete="given-name"
                              required
                              disabled={saving}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="lastName">Last name</Label>
                            <Input
                              id="lastName"
                              value={lastName}
                              onChange={(e) => setLastName(e.target.value)}
                              autoComplete="family-name"
                              disabled={saving}
                            />
                          </div>
                        </fieldset>
                      ) : (
                        <div className="space-y-2">
                          <Label htmlFor="fullName">Full Name</Label>
                          <Input
                            id="fullName"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required
                            disabled={saving}
                          />
                        </div>
                      )}

                      <div className="space-y-2">
                        <Label htmlFor="email">Email</Label>
                        <Input
                          id="email"
                          type="email"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          required
                          disabled={saving}
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Changing this sends a confirmation link to the new address. It
                          won't take effect until you click it.
                        </p>
                      </div>

                      {/* Only asked for when the address actually changed, so
                          editing a name stays a one-field edit. */}
                      {emailInput.trim() !== (member?.email ?? '') && (
                        <div className="space-y-2 rounded-lg border border-lca-gold/40 bg-lca-gold/5 p-3">
                          <Label htmlFor="emailChangePassword" className="text-xs">
                            Confirm your password to change your email
                          </Label>
                          <Input
                            id="emailChangePassword"
                            type="password"
                            autoComplete="current-password"
                            value={emailChangePassword}
                            onChange={(e) => setEmailChangePassword(e.target.value)}
                            required
                            disabled={saving}
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Your email address is how you sign in and how you recover the
                            account, so we check it's really you.
                          </p>
                        </div>
                      )}

                      {/* USCF lookup — replaces the old plain text input */}
                      <UscfSearchInput
                        onSelect={(player) => setUscfPlayer(player)}
                        onIdChange={setUscfIdDraft}
                        initialUscfId={member?.uscf_id ?? ''}
                      />

                      {/* Show current USCF ID if they haven't changed it */}
                      {!uscfPlayer && member?.uscf_id && (
                        <p className="text-xs text-muted-foreground">
                          Current USCF ID: {member.uscf_id}
                          {member.uscf_rating != null && ` · Rating: ${member.uscf_rating}`}
                        </p>
                      )}

                      <div className="flex gap-2">
                        <Button
                          type="submit"
                          className={goldButtonClass}
                          disabled={saving}
                        >
                          {saving ? 'Saving...' : 'Save'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={saving}
                          onClick={() => {
                            setEditing(false)
                            setFullName(member?.full_name ?? '')
                            setFirstName(member ? partsOf(member).first : '')
                            setLastName(member ? partsOf(member).last : '')
                            setEmailInput(member?.email ?? '')
                            setEmailChangePassword('')
                            setUscfPlayer(null)
                            setUscfIdDraft(member?.uscf_id ?? '')
                            setSaveError(null)
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <dl className="mt-4 space-y-3 text-sm">
                      <div>
                        <dt className="font-medium text-ink">Name</dt>
                        <dd className="text-muted-foreground">{displayName}</dd>
                      </div>
                      <div>
                        <dt className="font-medium text-ink">Email</dt>
                        <dd className="text-muted-foreground">{email}</dd>
                      </div>
                      {member?.uscf_id && (
                        <div>
                          <dt className="font-medium text-ink">USCF ID</dt>
                          <dd className="text-muted-foreground">{member.uscf_id}</dd>
                        </div>
                      )}
                      {member?.uscf_rating != null && (
                        <div>
                          <dt className="font-medium text-ink">US Chess Rating</dt>
                          <dd className="text-muted-foreground">
                            {member.uscf_rating}
                            {member.uscf_rating_updated_at && (
                              <span className="block text-xs text-muted-foreground/80">
                                Updated{' '}
                                {formatDate(member.uscf_rating_updated_at, { stored: 'utc', year: true })}
                              </span>
                            )}
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                </div>
              )}

              {show('membership') && (
                <div id="membership" className="grid scroll-mt-24 gap-6 rounded-xl border bg-card p-6 shadow-sm sm:grid-cols-2 sm:divide-x lg:col-span-2">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CreditCard className="size-5 text-gold-ink" />
                        <h2 className="text-lg font-bold text-ink">LCA membership</h2>
                      </div>
                      <span
                        className={cn(
                          'w-fit rounded-full px-2.5 py-0.5 text-xs font-medium',
                          status.className,
                        )}
                      >
                        {status.label}
                      </span>
                    </div>
                    <p className="mt-4 text-sm text-muted-foreground">
                      {membershipStatus === 'active' ? (
                        <>
                          Your LCA membership is valid through{' '}
                          <span className="font-medium text-ink">{membershipExpiry}</span>.
                        </>
                      ) : membershipStatus === 'expired' ? (
                        <>
                          Your membership has expired
                          {member?.membership_expiry ? <> (it ran through <span className="font-medium text-ink">{member.membership_expiry}</span>)</> : null}.
                          Renew to keep your member benefits.
                        </>
                      ) : (
                        <>No LCA membership on this account yet.</>
                      )}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button asChild className={goldButtonClass}>
                        <Link to="/membership">Join / Renew Membership</Link>
                      </Button>
                      {membershipStatus === 'none' && (
                        <Button asChild variant="outline">
                          <Link to="/membership/success">Check my last payment</Link>
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="sm:pl-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-lg font-bold text-ink">US Chess membership</h2>
                      <UsChessBadge state={usChessState(member?.uscf_id, member?.uscf_expiration)} />
                    </div>
                    <div className="mt-4">
                      <UsChessMembershipDetail uscfId={member?.uscf_id} expiration={member?.uscf_expiration} />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* With dashboardTabs on, a seat holder's photo and bio for the Board page are on the Board tab. */}
            {only('profile') && tabIds.includes('board') && (
              <p className="mt-6 text-sm text-muted-foreground">
                You hold a seat on the LCA Board. Your photo and bio for the Board page are on the{' '}
                <Link to={{ search: searchForTab(location.search, 'board') }} className="font-medium text-ink underline underline-offset-4">
                  Board tab
                </Link>
                .
              </p>
            )}

            {show(familyTab) && (
              <FamilyCardSlot
                planActive={member?.membership_type === 'family' && member?.membership_status === 'active'}
                openToAll={FEATURES.familyView && !!member && !member.guardian_id && member.role !== 'guest'}
                hadFamilyPlan={member?.membership_type === 'family'}
                onChildrenChange={setChildren}
              />
            )}

            {/* With boardBios on, a reminder for a seat holder whose Board page
                entry has no photo or no bio yet. It draws itself only then. */}
            {show('board') && FEATURES.boardBios && seats.length > 0 && member && <BoardEntryPrompt memberId={member.id} version={boardEntryVersion} />}

            {/* Decision 19: a seat holder's own photo for the Board page. It
                draws itself only for someone the Board page lists as a holder. */}
            {show('board') && FEATURES.boardPhotosSelf && seats.length > 0 && member && (
              <BoardPhotoCard memberId={member.id} memberName={member.full_name} onChanged={() => setBoardEntryVersion((v) => v + 1)} />
            )}

            {show('security') && (
              <div id="security" className="mt-6 scroll-mt-24 rounded-xl border bg-card p-6 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="size-5 text-gold-ink" />
                    <h2 className="text-lg font-bold text-ink">Security</h2>
                  </div>
                  {!changingPassword && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      onClick={() => {
                        setChangingPassword(true)
                        setPasswordNotice(null)
                        setPasswordError(null)
                      }}
                    >
                      Change password
                    </Button>
                  )}
                </div>

                {passwordNotice && !changingPassword && (
                  <p className="mt-3 rounded-lg border border-ok-200 bg-ok-50 px-3 py-2 text-xs text-ok">
                    {passwordNotice}
                  </p>
                )}

                {changingPassword ? (
                  <form onSubmit={handlePasswordChange} className="mt-4 max-w-sm space-y-4">
                    {passwordError && (
                      <p className="text-sm text-destructive">{passwordError}</p>
                    )}
                    <div className="space-y-2">
                      <Label htmlFor="currentPassword">Current Password</Label>
                      <Input
                        id="currentPassword"
                        type="password"
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        required
                        disabled={passwordSaving}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="newPassword">New Password</Label>
                      <Input
                        id="newPassword"
                        type="password"
                        autoComplete="new-password"
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                        disabled={passwordSaving}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="confirmNewPassword">Confirm New Password</Label>
                      <Input
                        id="confirmNewPassword"
                        type="password"
                        autoComplete="new-password"
                        minLength={6}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        required
                        disabled={passwordSaving}
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button type="submit" className={goldButtonClass} disabled={passwordSaving}>
                        {passwordSaving ? 'Updating...' : 'Update password'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={passwordSaving}
                        onClick={() => {
                          setChangingPassword(false)
                          setCurrentPassword('')
                          setNewPassword('')
                          setConfirmNewPassword('')
                          setPasswordError(null)
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Update the password you use to sign in.
                  </p>
                )}

                <div className="mt-4 border-t pt-4">
                  <p className="text-sm font-medium text-ink">
                    Two-factor authentication
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {role === 'lca_admin'
                      ? 'Required for admin accounts: the admin panel stays locked until it is set up.'
                      : 'Add a code from your phone on top of your password.'}
                  </p>
                  <Button asChild variant="outline" size="sm" className="mt-3 min-h-11">
                    <Link to="/account/security">Manage two-factor</Link>
                  </Button>
                </div>
              </div>
            )}

            {only('overview') && (
              <div className="mt-8">
                <RegistrationsBlock registrations={upcomingRegistrations} heading="Upcoming registrations" />
              </div>
            )}
            {only('registrations') && <RegistrationsBlock registrations={upcomingRegistrations} />}
            {only('support') && <SupportBlock tickets={tickets} />}
          </PanelFrame>
        )}
      </section>

      {/* With dashboardTabs off, the long page's last two sections, as before. */}
      {!tabsOn && (
        <section className="bg-muted/30">
          <div className="mx-auto max-w-6xl px-6 py-12">
            <RegistrationsBlock registrations={upcomingRegistrations} />
          </div>
        </section>
      )}

      {!tabsOn && (
        <section className="mx-auto max-w-6xl px-6 py-12">
          <SupportBlock tickets={tickets} />
        </section>
      )}
    </div>
  )
}

/**
 * The family card, only for family memberships (it hides itself otherwise);
 * with familyView on, for any adult account (decision 104).
 */
function FamilyCardSlot({ planActive, openToAll, hadFamilyPlan, onChildrenChange }: {
  planActive: boolean
  openToAll: boolean
  hadFamilyPlan: boolean
  onChildrenChange: (children: Array<{ id: string; full_name: string }>) => void
}) {
  const [params] = useSearchParams()
  return (
    <div className="mt-6 empty:hidden">
      <FamilyCard
        planActive={planActive}
        setup={params.get('family') === 'setup'}
        openToAll={openToAll}
        hadFamilyPlan={hadFamilyPlan}
        onChildrenChange={onChildrenChange}
      />
    </div>
  )
}

/** My Registrations: the entries not withdrawn, paid or waiting for payment. */
function RegistrationsBlock({ registrations: upcomingRegistrations, heading = 'My Registrations' }: {
  registrations: ApiRegistration[]
  heading?: string
}) {
  return (
    <div id="registrations" className="scroll-mt-24">
      <div className="flex items-center gap-2">
        <Calendar className="size-6 text-gold-ink" />
        <h2 className="text-2xl font-bold text-ink">{heading}</h2>
      </div>
      <p className="mt-1 text-muted-foreground">
        Tournaments you and your children are registered for.
      </p>
      {upcomingRegistrations.length > 0 ? (
        <ul className="mt-8 space-y-4">
          {upcomingRegistrations.map((reg) => (
            <li
              key={reg.id}
              className="flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h3 className="font-semibold text-ink">
                  {reg.tournament_name ?? reg.tournament_id}
                </h3>
                {reg.is_child_entry === 1 && reg.player_name && (
                  <p className="text-sm font-medium text-ink/80">For {reg.player_name}</p>
                )}
                <p className="mt-1 text-sm text-muted-foreground">
                  {reg.tournament_date ?? ''}{' '}
                  {reg.tournament_location ? `· ${reg.tournament_location}` : ''}{' '}
                  · {reg.section}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-medium',
                    reg.waitlisted_at
                      ? 'bg-muted text-muted-foreground'
                      : reg.payment_status === 'paid'
                      ? 'bg-ok-100 text-ok'
                      : 'bg-lca-gold/20 text-ink',
                  )}
                >
                  {reg.waitlisted_at ? 'Waitlisted' : reg.payment_status === 'paid' ? 'Paid' : 'Payment pending'}
                </span>
                <Button asChild variant="outline" size="sm" className="min-h-11">
                  <Link to={`/tournaments/${reg.tournament_id}`}>View</Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-8 text-sm text-muted-foreground">
          No registrations yet.{' '}
          <Link to="/tournaments" className="text-ink underline underline-offset-4">
            Browse tournaments
          </Link>
        </p>
      )}
    </div>
  )
}

/** My Support Tickets: the three most recently updated, and the way to the rest. */
function SupportBlock({ tickets }: { tickets: ApiSupportTicket[] }) {
  // Most recently updated first; the dashboard shows the top 3.
  const recentTickets = [...tickets]
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
    .slice(0, 3)
  const openCount = tickets.filter(
    (t) => t.status !== 'resolved',
  ).length
  return (
    <div id="support" className="scroll-mt-24">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquare className="size-6 text-gold-ink" />
            <h2 className="text-2xl font-bold text-ink">My Support Tickets</h2>
            {openCount > 0 && (
              <span className="rounded-full bg-lca-gold/20 px-2.5 py-0.5 text-xs font-semibold text-ink">
                {openCount} open
              </span>
            )}
          </div>
          <p className="mt-1 text-muted-foreground">
            Questions and issues you've raised with the LCA team, and our replies.
          </p>
        </div>
        <Button asChild className={goldButtonClass}>
          <Link to="/support?new=1">
            <Plus className="size-4" />
            New ticket
          </Link>
        </Button>
      </div>

      {recentTickets.length > 0 ? (
        <>
          <ul className="mt-6 space-y-3">
            {recentTickets.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  to={`/support?ticket=${encodeURIComponent(ticket.id)}`}
                  className="flex flex-col gap-2 rounded-xl border bg-card p-5 shadow-sm transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">
                      {ticket.subject}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">
                      {ticket.last_message}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      {formatDate(ticket.updated_at, { stored: 'utc', year: true })} ·{' '}
                      {ticket.message_count} message{ticket.message_count !== 1 ? 's' : ''}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-xs font-medium',
                        ticketStatusColors[ticket.status] ?? 'bg-muted text-muted-foreground',
                      )}
                    >
                      {ticketStatusLabels[ticket.status] ?? ticket.status}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {tickets.length > recentTickets.length && (
            <p className="mt-4 text-sm">
              <Link to="/support" className="font-medium text-ink hover:underline">
                View all {tickets.length} tickets →
              </Link>
            </p>
          )}
        </>
      ) : (
        <div className="mt-6 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          No support tickets yet. If you hit a problem or have a question,{' '}
          <Link to="/support?new=1" className="font-medium text-ink underline underline-offset-4">
            open a ticket
          </Link>{' '}
          and the LCA team will get back to you.
        </div>
      )}
    </div>
  )
}

/**
 * With dashboardTabs on, the open tab's panel under the row of tabs; with it
 * off, the long page's blocks as they always were, with nothing around them.
 */
function PanelFrame({ tabsOn, current, above, children }: {
  tabsOn: boolean
  current: TabId
  above: ReactNode
  children: ReactNode
}) {
  if (!tabsOn) {
    return (
      <>
        {above}
        {children}
      </>
    )
  }
  return (
    <>
      {above}
      <div
        role="tabpanel"
        id={panelIdFor(current)}
        aria-labelledby={tabIdFor(current)}
        tabIndex={0}
        className="pt-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {children}
      </div>
    </>
  )
}
