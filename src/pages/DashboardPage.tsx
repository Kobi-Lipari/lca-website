// src/pages/DashboardPage.tsx
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Building2,
  Calendar,
  CreditCard,
  KeyRound,
  MessageSquare,
  Plus,
  Shield,
  Trophy,
  User,
} from 'lucide-react'

import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { Input, PasswordInput } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/contexts/auth-context'
import {
  syncMember,
  updateMe,
  type ApiRegistration,
  type ApiSupportTicket,
} from '@/lib/api'
import { ROLE_LABELS, canAccessAdmin, holdsPresidentSeat, isViewOnlyAdmin, myPlaceLinks } from '@/areas/admin/roles'
import { useMediaManager } from '@/areas/admin/useMediaManager'
import { NewsletterCard } from '@/areas/admin/newsletter/NewsletterCard'
import UscfSearchInput, { type UscfPlayerResult } from '@/areas/membership/components/UscfSearchInput'
import { supabase } from '@/lib/supabase'
import { clearDraft, cn, readDraft, writeDraft } from '@/lib/utils'
import { FEATURES } from '@/lib/features'
import { usePageTitle } from '@/hooks/usePageTitle'
import { connectionWords, NO_CONNECTION, serverWords } from '@/lib/serverWords'
import { FamilyCard } from '@/areas/households/components/FamilyCard'
import { SwitchTo } from '@/areas/households/components/SwitchTo'
import { BoardPhotoCard } from '@/areas/governance/components/BoardPhotoCard'
import { BoardEntryPrompt } from '@/areas/governance/components/BoardEntryPrompt'
import { UsChessBadge, UsChessMembershipDetail } from '@/areas/membership/components/UsChessMembership'
import { usChessState } from '@/areas/membership/usChess'
import { YourTools } from '@/components/dashboard/YourTools'
import { RepRequestsWaiting } from '@/components/dashboard/RepRequestsWaiting'
import { EMAIL_REQUESTS_HREF, REGION_CARD_ID } from '@/components/dashboard/yourTools'
import { DashboardTabList } from '@/components/dashboard/DashboardTabList'
import { longDate } from '@/areas/households/childPageWords'
import {
  AdminTabHead,
  AttentionList,
  BoardTabHead,
  ClubTabHead,
  EmailTabHead,
  MailTabHead,
  RegionTabHead,
  RoleSectionFrame,
  TournamentsTabHead,
} from '@/components/dashboard/RoleTabPanels'
import {
  anchorFromAddress,
  attentionItems,
  dashboardTabs,
  panelIdFor,
  roleSectionId,
  roleTabs,
  searchForTab,
  tabFromAddress,
  tabIdFor,
  tabLabel,
  tabsWithWaiting,
  toolsCardOnOverview,
  type RoleSection,
  type TabId,
  type TabsHolder,
} from '@/components/dashboard/dashboardTabs'
import { useWaitingCounts } from '@/components/dashboard/useWaitingCounts'
import { RoundLine } from '@/components/dashboard/rail/PlayLine'
import { myEmailChoicesToken, useDashboardData } from '@/components/dashboard/useDashboardData'
import { AnnouncePanel } from '@/components/dashboard/rail/AnnouncePanel'
import { useAnnounceEvents } from '@/components/dashboard/rail/useAnnounceEvents'
import { PlaceLinks, RailPage } from '@/components/dashboard/rail/RailPage'
import { railDrawn } from '@/components/dashboard/rail/railDrawn'
import { railItemFromAddress, searchForItem, type RailItemId } from '@/components/dashboard/rail/railAddress'
import { RAIL_ITEM_LABELS, railItemIds, type RailPerson } from '@/components/dashboard/rail/railModel'
import { centralToday, membershipState, NO_FACTS, type TodoFacts } from '@/components/dashboard/rail/todoRules'
import { useTabletScreen } from '@/hooks/useWideScreen'
import { formatDate } from '@/lib/format'
import { partsOf } from '@domain/members/nameParts'
import { CANCELLED_WORD, isCancelled } from '@domain/events/cancelled'
import { confirmationFromHash, emailDiffers } from '@/components/dashboard/emailChange'

type MembershipStatus = 'active' | 'expired' | 'none'

type ProfileDraft = { fullName: string; firstName: string; lastName: string; uscfId: string }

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
  // Goes up when the photo or bio is changed below, so the Board page reminder reads the list again.
  const [boardEntryVersion, setBoardEntryVersion] = useState(0)
  const [editing, setEditing] = useState(false)
  const [fullName, setFullName] = useState('')
  // With nameParts on, the name is asked for in two parts.
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  // "Change email" is a form of its own: the new address and the password.
  const [changingEmailAddress, setChangingEmailAddress] = useState(false)
  const [emailInput, setEmailInput] = useState('')
  const [choicesError, setChoicesError] = useState<string | null>(null)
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

  const { member, setMember, registrations, children, setChildren, tickets, repRequests, loadingData, loadError, ticketsState, reload, refresh } = useDashboardData(user?.id, (loaded) => {
    setFullName(loaded.full_name)
    setFirstName(partsOf(loaded).first)
    setLastName(partsOf(loaded).last)
    setUscfIdDraft(loaded.uscf_id ?? '')
    // An edit half made before leaving comes back.
    const kept = readDraft<ProfileDraft>(`profile_${loaded.id}`)
    if (kept) {
      setFullName(kept.fullName ?? loaded.full_name)
      setFirstName(kept.firstName ?? partsOf(loaded).first)
      setLastName(kept.lastName ?? partsOf(loaded).last)
      setUscfIdDraft(kept.uscfId ?? loaded.uscf_id ?? '')
      setEditing(true)
    }
  })

  const draftName = member ? `profile_${member.id}` : null
  useEffect(() => {
    if (!editing || !draftName || !member) return
    const parts = partsOf(member)
    const changed = fullName !== member.full_name || firstName !== parts.first || lastName !== parts.last || uscfIdDraft !== (member.uscf_id ?? '')
    if (changed) writeDraft(draftName, { fullName, firstName, lastName, uscfId: uscfIdDraft })
    else clearDraft(draftName)
  }, [editing, draftName, member, fullName, firstName, lastName, uscfIdDraft])

  usePageTitle('My LCA')

  // What an emailed confirmation link said on the way back here, read once as the page opens.
  const [linkWords] = useState(() => confirmationFromHash(window.location.hash))
  // The sign-in's address is ahead of the record just after a change is confirmed: the record is synced before it is
  // drawn as old.
  const signInEmail = user?.email
  const recordEmail = member?.email
  const syncedFor = useRef<string | null>(null)
  useEffect(() => {
    if (!signInEmail || !recordEmail || !emailDiffers(signInEmail, recordEmail) || syncedFor.current === signInEmail) return
    syncedFor.current = signInEmail
    syncMember()
      .then((synced) => {
        setMember(synced)
      })
      .catch(() => {
        // The record stays as drawn; the next sign-in syncs it.
      })
  }, [signInEmail, recordEmail, setMember])

  // A form opened by its button takes the focus at its first field.
  const focusOnOpen = useRef<string | null>(null)
  useEffect(() => {
    if (!focusOnOpen.current) return
    document.getElementById(focusOnOpen.current)?.focus()
    focusOnOpen.current = null
  }, [editing, changingEmailAddress, changingPassword])
  // A refused save takes the focus to its words.
  const saveRefusal = useRef<HTMLParagraphElement>(null)
  const passwordRefusal = useRef<HTMLParagraphElement>(null)
  useEffect(() => { saveRefusal.current?.focus() }, [saveError])
  useEffect(() => { passwordRefusal.current?.focus() }, [passwordError])
  // With dashboardRail on, a window 768 pixels wide or more draws the rail (decision 126).
  const tablet = useTabletScreen()
  const location = useLocation()
  const navigate = useNavigate()

  // With dashboardTabs on, an address's "#" part opens its tab (below), then
  // the page goes to the part itself once the page's answers are in; so does
  // a tab of before, such as ?tab=region, at the part that now holds it.
  useEffect(() => {
    if (!FEATURES.dashboardTabs || loadingData) return
    const id = anchorFromAddress(location.search, location.hash)
    if (!id) return
    const timer = window.setTimeout(() => {
      const target = document.getElementById(id)
      if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'start' })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadingData, location.search, location.hash])

  /**
   * Proves the person at the keyboard knows the current password, not just
   * that a session is open. Changing either the password or the email is
   * enough to take an account over for good — a new address plus a password
   * reset locks the real owner out — so both are gated the same way.
   */
  async function reauthenticate(password: string): Promise<boolean> {
    // The sign-in's own address first: the record can lag a change just confirmed.
    const accountEmail = user?.email || member?.email || ''
    if (!accountEmail) return false
    const { error } = await supabase.auth.signInWithPassword({
      email: accountEmail,
      password,
    })
    return !error
  }

  async function handleProfileSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setSaving(true)
    setSaveError(null)
    setSaveNotice(null)
    try {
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
      clearDraft(`profile_${updated.id}`)
      setEditing(false)
    } catch (err) {
      setSaveError(err instanceof Error ? connectionWords(err.message) : 'Failed to save profile')
    } finally {
      setSaving(false)
    }
  }

  async function handleEmailSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedEmail = emailInput.trim()
    setSaving(true)
    setSaveError(null)
    setSaveNotice(null)
    try {
      if (!emailDiffers(trimmedEmail, member?.email ?? '')) {
        setSaveError('That is already your email address.')
        return
      }
      if (!(await reauthenticate(emailChangePassword))) {
        setSaveError('That password is incorrect, so your email was not changed.')
        return
      }
      // Email lives on the Supabase auth identity, not the D1 member row:
      // its confirmation link gates when the change takes effect.
      const { error: emailError } = await supabase.auth.updateUser(
        { email: trimmedEmail },
        { emailRedirectTo: `${window.location.origin}/dashboard?tab=profile` },
      )
      if (emailError) {
        setSaveError(`Your email address was not changed: ${connectionWords(emailError.message)}`)
        return
      }
      closeEmailForm()
      setSaveNotice(`Check ${trimmedEmail} for a link to confirm your new email address. If a link also arrives at your current address, open both. Your email won't change until you do.`)
    } catch (err) {
      setSaveError(err instanceof Error ? connectionWords(err.message) : 'Your email address was not changed.')
    } finally {
      setSaving(false)
    }
  }

  function closeEmailForm() {
    setChangingEmailAddress(false)
    setEmailInput('')
    setEmailChangePassword('')
    setSaveError(null)
  }

  async function openEmailChoices() {
    setChoicesError(null)
    try {
      navigate(`/email/preferences/${encodeURIComponent(await myEmailChoicesToken())}`)
    } catch (err) {
      setChoicesError(serverWords(err, NO_CONNECTION))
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
        setPasswordError(connectionWords(updateError.message))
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
  const childIsMember = children.some((c) => !!c.membership_status && membershipState({ membership_status: c.membership_status, membership_expiry: c.membership_expiry ?? null }, centralToday(new Date())) === 'active')
  const membershipExpiry = member?.membership_expiry ? longDate(member.membership_expiry) : 'Not yet purchased'

  const upcomingRegistrations = registrations.filter(
    (reg) => !reg.withdrawn_at && (reg.payment_status === 'paid' || reg.payment_status === 'pending'),
  )

  // With dashboardTabs on, the page is in tabs (see src/components/dashboard/dashboardTabs.ts).
  // Since decision 112 there are at most four: Overview, one tab for the
  // person's roles, Profile, and Security & support. With it off, the long
  // page draws every block below in its own order, as it always did.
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
  }
  const tabIds = dashboardTabs(tabsHolder)
  // With dashboardRail on, 768 pixels and wider, the rail draws every item (decision 126): the Me group, each role's
  // group and Account. Only "More of My LCA" (?view=classic) draws the tabs page, as with the switch off; below 768 the tabs page stays.
  const railPerson: RailPerson = {
    ...tabsHolder,
    childAccount: !!member?.guardian_id,
    sendsNewsletter: !!sendsNewsletter,
    mailAsk: FEATURES.mailAsk,
    mailOnePage: FEATURES.mailOnePage,
    payments: FEATURES.memberPayments,
  }
  const railCurrent = railItemFromAddress(location.search, location.hash, railItemIds(railPerson))
  const railDraws = FEATURES.dashboardRail && new URLSearchParams(location.search).get('view') !== 'classic' && railDrawn(railCurrent)
  // The Account cards sit under the item's own h2 in the rail, so their own names are one level down there.
  const AccountHeading = railDraws ? 'h3' : 'h2'
  // The events a club rep or director may ask LCA to announce: asked only for a person with that item (the item's rule is
  // mayAsk's), while the rail is drawn.
  const announceItem = railItemIds(railPerson).includes('announce')
  // The Email item holds the announce requests and the not delivered addresses its count is made of; the Admin and Mail
  // items do not list them while the rail is drawn.
  const emailItem = railDraws && railItemIds(railPerson).includes('email')
  const announceEvents = useAnnounceEvents(railDraws && announceItem)
  const sections = roleTabs(tabsHolder)
  const rolesLabel = tabLabel('roles', sections)
  const current = tabFromAddress(location.search, location.hash, tabIds)
  const has = (section: RoleSection) => sections.includes(section)
  // The newsletter card is in the part of whoever sends it: the Media
  // manager's Mail, an LCA admin's Admin, the President's Board.
  const newsletterSection: RoleSection = holdsMediaManager ? 'mail' : role === 'lca_admin' ? 'admin' : 'board'
  const reviewSection: RoleSection | null = role === 'lca_admin' ? 'admin' : has('region') ? 'region' : null
  const regionalSeat = authMember?.role !== 'guest' && seats.some((seat) => seat.category === 'regional_rep')
  const counts = useWaitingCounts({
    announceRequests: sendsNewsletter && FEATURES.mailAsk,
    region: role === 'lca_admin' || (reviewSection === 'region' && regionalSeat),
    notDelivered: role === 'lca_admin' || holdsMediaManager,
    queue: canAccessAdmin(role),
  }, (tabsOn || railDraws) && !loadingData && !loadError)
  const items = attentionItems({
    sections,
    ticketsAnswered: tickets.filter((t) => t.status === 'answered').length,
    announceRequests: counts.announceRequests,
    announceSection: sendsNewsletter ? newsletterSection : null,
    announceHref: FEATURES.mailOnePage ? EMAIL_REQUESTS_HREF : '/admin/newsletter',
    clubRequests: counts.clubRequests,
    eventsInReview: counts.eventsInReview,
    reviewSection,
    notDelivered: counts.notDelivered,
    notDeliveredSection: role === 'lca_admin' ? 'admin' : holdsMediaManager ? 'mail' : null,
    needsAttention: counts.needsAttention,
  })
  const EMAIL_ITEMS = ['announce-requests', 'not-delivered']
  const itemsIn = (section: RoleSection) => items.filter((item) => item.section === section && !(emailItem && EMAIL_ITEMS.includes(item.id)))
  const emailWaiting = items.filter((item) => EMAIL_ITEMS.includes(item.id))

  /** Opens a tab: a click is a step Back returns from; a key press only replaces the open tab. */
  function selectTab(id: TabId, how: 'key' | 'click') {
    navigate({ pathname: location.pathname, search: searchForTab(location.search, id) }, { replace: how === 'key' })
  }

  // The cards inside a role's part of the roles tab head themselves one level under its heading.
  const CardHeading = tabsOn || railDraws ? 'h3' : 'h2'
  const cardLevel = tabsOn || railDraws ? 3 : 2

  // The tools card: on the long page for whoever it offers a link to; with
  // dashboardTabs on, on Overview only for someone whose role has no part of
  // the roles tab to hold its links.
  const places = myPlaceLinks({ role, accountRole: authMember?.role, clubId: authMember?.club_id, seats })
  const toolsOffered = canAccessAdmin(role) || role === 'club_rep' || role === 'tournament_director' || role === 'lca_auditor' || directedTournaments.length > 0
  // The rail items that link to /workspace: Events you direct and My club. Without either (and without Your tools),
  // someone the tools card offers Open workspace to would have no way in, so Home draws the card.
  const railHoldsWorkspace = canAccessAdmin(role) || railItemIds(railPerson).some((id) => id === 'events' || id === 'club')
  const toolsCard = (
    <div className="mb-8 rounded-xl border bg-card p-6 shadow-sm">
      <AccountHeading className="text-lg font-bold text-ink">
        {role === 'member' ? 'Event director' : ROLE_LABELS[role]} tools
      </AccountHeading>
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
            <Link to={FEATURES.clubKeepers ? `/my/club/${authMember.club_id}` : `/admin/clubs/${authMember.club_id}`}>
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
  )

  // Regional representatives manage every club in their region. A guest
  // account is offered no Open My region: My region's guard and its answer
  // turn a guest away, seat or no seat. Nor is a guest drawn a club's Manage
  // link, since the server refuses a guest the club's admin page: each club
  // is a plain row.
  const regionClubsCard = role !== 'lca_admin' && managedClubs.length > 0 && (
    <div id={REGION_CARD_ID} className="mb-8 scroll-mt-24 rounded-xl border bg-card p-6 shadow-sm">
      <CardHeading className="flex items-center gap-2 text-lg font-bold text-ink">
        <Building2 className="size-5 text-gold-ink" /> Clubs in your region
      </CardHeading>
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
  )

  const profileCard = (
    <div id="profile" className="scroll-mt-24 rounded-xl border bg-card p-6 shadow-sm lg:col-span-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <User className="size-5 text-gold-ink" />
          <AccountHeading className="text-lg font-bold text-ink">Profile</AccountHeading>
        </div>
        {!editing && !changingEmailAddress && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-sm min-h-11 min-w-11"
            onClick={() => {
              focusOnOpen.current = FEATURES.nameParts ? 'firstName' : 'fullName'
              setSaveNotice(null)
              setEditing(true)
            }}
          >
            Edit
          </Button>
        )}
      </div>

      {linkWords && (
        <p role="status" className="mt-3 rounded-lg border border-lca-gold/30 bg-lca-gold/10 px-3 py-2 text-xs text-ink">
          {linkWords}
        </p>
      )}

      {saveNotice && !editing && !changingEmailAddress && (
        <p role="status" className="mt-3 rounded-lg border border-lca-gold/30 bg-lca-gold/10 px-3 py-2 text-xs text-ink">
          {saveNotice}
        </p>
      )}

      {changingEmailAddress ? (
        <form onSubmit={handleEmailSave} className="mt-4 max-w-sm space-y-4">
          {saveError && (
            <p ref={saveRefusal} role="alert" tabIndex={-1} className="text-sm text-destructive">{saveError}</p>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">New email</Label>
            <Input id="email" type="email" autoComplete="email" value={emailInput} onChange={(e) => setEmailInput(e.target.value)} required disabled={saving} />
            <p className="text-xs text-muted-foreground">We send a link there. The change happens when you open it.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="emailChangePassword">Confirm your password to change your email</Label>
            <PasswordInput id="emailChangePassword" autoComplete="current-password" value={emailChangePassword} onChange={(e) => setEmailChangePassword(e.target.value)} required disabled={saving} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className={goldButtonClass} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
            <Button type="button" variant="outline" disabled={saving} onClick={closeEmailForm}>Cancel</Button>
          </div>
        </form>
      ) : editing ? (
        <form onSubmit={handleProfileSave} className="mt-4 space-y-4">
          {saveError && (
            <p ref={saveRefusal} role="alert" tabIndex={-1} className="text-sm text-destructive">{saveError}</p>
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

          {/* USCF lookup — replaces the old plain text input */}
          <UscfSearchInput
            onSelect={(player) => setUscfPlayer(player)}
            onIdChange={setUscfIdDraft}
            initialUscfId={uscfPlayer?.uscfId ?? uscfIdDraft}
          />

          {/* Show current US Chess ID if they haven't changed it */}
          {!uscfPlayer && member?.uscf_id && (
            <p className="text-xs text-muted-foreground">
              Current US Chess ID: {member.uscf_id}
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
                setUscfPlayer(null)
                if (draftName) clearDraft(draftName)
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
            <dd className="break-all text-muted-foreground">{email}</dd>
            <dd>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-sm mt-2 min-h-11"
                onClick={() => {
                  focusOnOpen.current = 'email'
                  setSaveNotice(null)
                  setSaveError(null)
                  setChangingEmailAddress(true)
                }}
              >
                Change email
              </Button>
            </dd>
          </div>
          {member?.uscf_id && (
            <div>
              <dt className="font-medium text-ink">US Chess ID</dt>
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

      {!editing && !changingEmailAddress && (
        <div className="mt-4 border-t pt-4">
          <p className="text-sm text-muted-foreground">Choose which emails you get from LCA.</p>
          <Button type="button" variant="outline" size="sm" className="mt-2 min-h-11" onClick={openEmailChoices}>Email settings</Button>
          {choicesError && <p role="alert" className="mt-2 text-sm text-destructive">{choicesError}</p>}
        </div>
      )}
    </div>
  )

  const membershipCard = (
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
              {member?.membership_expiry ? <> (it ran through <span className="font-medium text-ink">{longDate(member.membership_expiry)}</span>)</> : null}.
              Renew to keep your member benefits.
            </>
          ) : childIsMember ? (
            <>Your children are members. A membership of your own is optional.</>
          ) : (
            <>No LCA membership on this account yet.</>
          )}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild variant={membershipStatus === 'none' && childIsMember ? 'outline' : 'default'} className={membershipStatus === 'none' && childIsMember ? undefined : goldButtonClass}>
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
  )

  const familyCard = (
    <FamilyCardSlot
      planActive={member?.membership_type === 'family' && member?.membership_status === 'active'}
      openToAll={FEATURES.familyView && !!member && !member.guardian_id && member.role !== 'guest'}
      hadFamilyPlan={member?.membership_type === 'family'}
      onChildrenChange={setChildren}
    />
  )

  // A reminder for a seat holder whose Board page entry
  // has no photo or no bio yet. It draws itself only then.
  const boardEntryPrompt = seats.length > 0 && member && (
    <BoardEntryPrompt memberId={member.id} version={boardEntryVersion} headingLevel={cardLevel} />
  )

  // Decision 19: a seat holder's own photo for the Board page. It draws
  // itself only for someone the Board page lists as a holder.
  const boardPhotoCard = seats.length > 0 && member && (
    <BoardPhotoCard memberId={member.id} memberName={member.full_name} onChanged={() => setBoardEntryVersion((v) => v + 1)} headingLevel={cardLevel} />
  )

  const newsletterCard = sendsNewsletter && <NewsletterCard headingLevel={cardLevel} />

  const securityCard = (
    <div id="security" className={cn(railDraws ? '' : 'mt-6', 'scroll-mt-24 rounded-xl border bg-card p-6 shadow-sm')}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="size-5 text-gold-ink" />
          <AccountHeading className="text-lg font-bold text-ink">Security</AccountHeading>
        </div>
        {!changingPassword && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-sm min-h-11"
            onClick={() => {
              focusOnOpen.current = 'currentPassword'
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
            <p ref={passwordRefusal} role="alert" tabIndex={-1} className="text-sm text-destructive">{passwordError}</p>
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
  )

  // A seat holder's photo and bio for the Board page are in the Board part of the roles tab.
  const boardNoteTarget: RailItemId = railItemIds(railPerson).includes('entry') ? 'entry' : 'inbox'
  const boardNote = has('board') && (
    <p className="mt-6 text-sm text-muted-foreground">
      You hold a seat on the LCA Board. Your photo and bio for the Board page are on the{' '}
      <Link
        to={railDraws
          ? { search: searchForItem(location.search, boardNoteTarget) }
          : { search: searchForTab(location.search, 'roles'), hash: `#${roleSectionId('board')}` }}
        className="font-medium text-ink underline underline-offset-4"
      >
        {railDraws ? RAIL_ITEM_LABELS[boardNoteTarget] : rolesLabel === 'Board' ? 'Board tab' : `${rolesLabel} tab, under Board`}
      </Link>
      .
    </p>
  )

  /** What each role's part of the roles tab holds: its head, then the cards the role tab of before held. */
  function roleSection(section: RoleSection): ReactNode {
    switch (section) {
      case 'admin':
        return (
          <>
            <AdminTabHead viewOnly={role !== 'lca_admin'} items={itemsIn('admin')} boardInbox={isBoardMember && !has('board')} />
            {newsletterSection === 'admin' && newsletterCard}
          </>
        )
      case 'board':
        return (
          <>
            <BoardTabHead seats={seats} boardInbox={isBoardMember} groupEmail={holdsPresidentSeat(seats) && !canAccessAdmin(role)} />
            {newsletterSection === 'board' && newsletterCard}
            {boardEntryPrompt}
            {boardPhotoCard}
          </>
        )
      case 'region':
        return (
          <>
            <RegionTabHead items={itemsIn('region')} regionOpen={FEATURES.clubKeepers && regionalSeat} onLca={counts.eventsInReview} />
            {regionClubsCard}
          </>
        )
      case 'tournaments':
        return <TournamentsTabHead events={directedTournaments} standing={FEATURES.standingDirectors && role === 'tournament_director'} />
      case 'club':
        return authMember?.club_id ? <ClubTabHead clubId={authMember.club_id} creates={role === 'club_rep' && !!authMember.id} /> : null
      case 'mail':
        return (
          <>
            <MailTabHead items={itemsIn('mail')} />
            {newsletterSection === 'mail' && newsletterCard}
          </>
        )
    }
  }

  /** The open tab's blocks, with dashboardTabs on. */
  function tabBody(): ReactNode {
    switch (current) {
      case 'overview':
        return (
          <>
            <AttentionList items={items} rolesLabel={rolesLabel} />
            <RepRequestsWaiting requests={repRequests} />
            <div className="mb-8">{membershipCard}</div>
            <div className="mb-8">
              <RegistrationsBlock registrations={upcomingRegistrations} heading="Upcoming registrations" />
            </div>
            {/* With mailOnePage on, Your tools takes the tools card's place and
                holds every tool's link, the region card's way in among them. */}
            {FEATURES.mailOnePage && <YourTools />}
            {!FEATURES.mailOnePage && toolsCardOnOverview(tabsHolder) && toolsOffered && toolsCard}
          </>
        )
      case 'roles':
        return sections.map((section) => (
          <RoleSectionFrame key={section} section={section}>
            {roleSection(section)}
          </RoleSectionFrame>
        ))
      case 'profile':
        return (
          <>
            {profileCard}
            {boardNote}
            {familyCard}
          </>
        )
      case 'security':
        return (
          <>
            {securityCard}
            <div className="mt-8">
              <SupportBlock tickets={tickets} />
            </div>
          </>
        )
    }
  }

  // With dashboardRail on, 768 pixels and wider, the rail draws every item (decision 126). "More of My LCA"
  // (?view=classic) draws the tabs page below, as with the switch off, and below 768 the tabs page stays.
  if (railDraws) {
    const settled = !loadingData && !loadError
    const facts: TodoFacts = {
      ...NO_FACTS,
      renewPath: FEATURES.joinPath ? '/renew' : '/membership',
      member: settled ? member : null,
      registrations: settled ? registrations : null,
      childCount: settled ? children.length : null,
      childIsMember,
      canAddChildren: !!member && member.role !== 'guest' && !member.guardian_id,
      clubRequests: counts.clubRequests,
      eventsInReview: counts.eventsInReview,
      reviewItem: reviewSection === 'admin' ? 'admin' : reviewSection === 'region' && regionalSeat ? 'review' : null,
      announceRequests: counts.announceRequests,
      announceHref: FEATURES.mailOnePage ? EMAIL_REQUESTS_HREF : '/admin/newsletter',
      announceOn: announceItem,
      announceEvents: announceEvents.state === 'ready' ? announceEvents.events.map((e) => ({ id: e.eventId, name: e.eventName, date: e.startDate, canAnnounce: e.canAsk && !directedTournaments.some((t) => t.id === e.eventId && t.status === 'completed'), hasRequest: e.state !== 'none' })) : null,
      notDelivered: counts.notDelivered,
      needsAttention: counts.needsAttention,
      answeredTickets: ticketsState === 'ready' ? tickets.filter((t) => t.status === 'answered').map((t) => ({ id: t.id, answeredAt: t.updated_at })) : null,
    }
    const railTools = FEATURES.mailOnePage ? <YourTools headingLevel={3} askable={announceEvents.state === 'ready' ? announceEvents.events : []} clubsAddress={`${location.pathname}${searchForItem(location.search, 'clubs')}`} /> : toolsOffered && (toolsCardOnOverview(tabsHolder) || !railHoldsWorkspace) ? toolsCard : null
    return (
      <RailPage
        person={railPerson}
        facts={facts}
        current={railCurrent}
        navKey={location.key}
        displayName={displayName}
        places={places}
        member={member}
        registrations={registrations}
        children={children}
        loading={loadingData}
        error={loadError}
        onRetry={reload}
        onRefresh={refresh}
        hash={location.hash}
        tools={repRequests.length > 0 ? <><RepRequestsWaiting requests={repRequests} />{railTools}</> : railTools}
        directed={directedTournaments.filter((t) => !!t.date).map((t) => ({ date: t.date as string, status: t.status === 'completed' ? 'completed' : 'upcoming' }))}
        roles={{
          admin: <AdminTabHead viewOnly={role !== 'lca_admin'} items={itemsIn('admin')} boardInbox={isBoardMember && !has('board')} />,
          email: <>{newsletterCard}<EmailTabHead items={emailWaiting} /></>,
          inbox: <BoardTabHead seats={seats} boardInbox={isBoardMember} groupEmail={holdsPresidentSeat(seats) && !canAccessAdmin(role)} />,
          entry: <><p className="mb-4 text-sm text-muted-foreground">Your photo and bio for the Board page. Anything left to add shows below once your profile is ready.</p>{boardEntryPrompt}{boardPhotoCard}</>,
          review: <RegionTabHead items={itemsIn('region')} regionOpen={FEATURES.clubKeepers && regionalSeat} clubsLink={{ search: searchForItem(location.search, 'clubs') }} onLca={counts.eventsInReview} />,
          clubs: regionClubsCard,
          events: <TournamentsTabHead events={directedTournaments} standing={FEATURES.standingDirectors && role === 'tournament_director'} />,
          club: authMember?.club_id ? <ClubTabHead clubId={authMember.club_id} creates={role === 'club_rep' && !!authMember.id} /> : null,
          announce: <AnnouncePanel events={announceEvents} />,
          mail: <MailTabHead items={itemsIn('mail')} />,
        }}
        phone={!tablet}
        account={{
          profile: <>{profileCard}{boardNote}</>,
          security: securityCard,
          support: <SupportBlock tickets={tickets} headingLevel={3} ticketsState={ticketsState} />,
        }}
        family={{
          planActive: member?.membership_type === 'family' && member?.membership_status === 'active',
          openToAll: FEATURES.familyView && !!member && !member.guardian_id && member.role !== 'guest',
          hadFamilyPlan: member?.membership_type === 'family',
          setup: new URLSearchParams(location.search).get('family') === 'setup',
          onChildrenChange: setChildren,
        }}
      />
    )
  }

  return (
    <div>
      <PageHero
        title="My LCA"
        subtitle={<>Welcome back, {displayName}. Manage your membership, view registrations, and track your tournament history.</>}
        meta={
          /* Switch to sits in the heading band, so the page below has one row of navigation, its tabs (decision 119). */
          !loadingData && !loadError ? <><PlaceLinks places={places} /><SwitchTo children={children} current="me" tone="hero" className="mt-3" /></> : undefined
        }
      />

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
            above={tabsOn && <DashboardTabList tabs={tabsWithWaiting(tabIds, items, sections)} current={current} onSelect={selectTab} />}
          >
            {tabsOn ? tabBody() : (
              <>
                {/* With mailOnePage on, Your tools takes the tools card's place and
                    holds every tool's link, the region card's way in among them. */}
                <RepRequestsWaiting requests={repRequests} />
                {FEATURES.mailOnePage && <YourTools />}
                {!FEATURES.mailOnePage && toolsOffered && toolsCard}
                {newsletterCard}
                {regionClubsCard}
                <div className="grid gap-6 lg:grid-cols-3">
                  {profileCard}
                  {membershipCard}
                </div>
                {familyCard}
                {boardEntryPrompt}
                {boardPhotoCard}
                {securityCard}
              </>
            )}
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
                <RoundLine reg={reg} />
                {reg.payment_status === 'paid' && !reg.waitlisted_at && !isCancelled(reg.cancelled_at) && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    To change your section, <Link to="/contact" className="font-medium text-ink underline underline-offset-4">contact the organizers</Link>.
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-medium',
                    reg.waitlisted_at || isCancelled(reg.cancelled_at)
                      ? 'bg-muted text-muted-foreground'
                      : reg.payment_status === 'paid'
                      ? 'bg-ok-100 text-ok'
                      : 'bg-lca-gold/20 text-ink',
                  )}
                >
                  {isCancelled(reg.cancelled_at) ? CANCELLED_WORD : reg.waitlisted_at ? 'Waitlisted' : reg.payment_status === 'paid' ? 'Paid' : 'Payment pending'}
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
function SupportBlock({ tickets, headingLevel = 2, ticketsState = 'ready' }: { tickets: ApiSupportTicket[]; headingLevel?: 2 | 3; ticketsState?: 'loading' | 'ready' | 'failed' }) {
  const Title = headingLevel === 3 ? 'h3' : 'h2'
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
            <Title className="text-2xl font-bold text-ink">My Support Tickets</Title>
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
        <Button asChild className={cn(goldButtonClass, headingLevel === 3 && 'min-h-11')}>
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
      ) : ticketsState !== 'ready' ? (
        <div className="mt-6 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {ticketsState === 'loading' ? (
            <p role="status">Loading your tickets…</p>
          ) : (
            <p role="alert">
              We could not load your tickets.{' '}
              <Link to="/support" className="font-medium text-ink underline underline-offset-4">
                View them on the Support page
              </Link>
              .
            </p>
          )}
        </div>
      ) : (
        <div className="mt-6 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          <p>
            No support tickets yet. If you hit a problem or have a question,{' '}
            <Link to="/support?new=1" className="font-medium text-ink underline underline-offset-4">
              open a ticket
            </Link>{' '}
            and the LCA team will get back to you.
          </p>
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
