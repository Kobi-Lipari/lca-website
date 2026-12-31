// src/pages/AdminPage.tsx
// The LCA admin panel, lca_admin only. Club reps, directors and auditors
// have their own workspace (WorkspacePage.tsx) instead of a trimmed copy of
// this page.
//
// Sections are grouped (People / Events / Communications / System) in a
// sidebar and each has its own URL, /admin/<section>, so a section can be
// linked to and survives a reload. On phones the sidebar becomes a select.
//
// With mailLists on, the media manager (WS16 step 6), let in by the route
// though Admin does not let their role in, gets one group, Communications,
// with Group email alone: any other Admin address goes to /admin/email
// before a section is drawn, so nothing of another section is asked for.
// The President seat's holder whose role Admin does not let in gets the same
// one section, with Group email's whole form (decision 79).
import { PinnedNote } from '@/components/PinnedNote'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Award, Building2, Crown, FileText, Handshake, Image as ImageIcon, Mail, Megaphone, MessageSquare, Newspaper, Plus, Send, ShieldAlert, Trash2, Trophy, UserCheck, UserPlus, Users, Video,
  type LucideIcon,
} from 'lucide-react'

import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/contexts/auth-context'
import { AdminAnnouncementPanel } from '@/areas/admin/components/AdminAnnouncementPanel'
import { AuditLogPanel } from '@/areas/admin/components/AuditLogPanel'
import { MeetingSection } from '@/areas/admin/components/MeetingSection'
import { SeriesAdminSection } from '@/areas/series/SeriesListPanel'
import { BoardSeatsPanel } from '@/areas/admin/components/BoardSeatsPanel'
import { BoardPageChecklist } from '@/areas/governance/components/BoardPageChecklist'
import { ConfirmDialog } from '@/areas/admin/components/ConfirmDialog'
import { MemberDeleteDialog } from '@/areas/admin/components/MemberDeleteDialog'
import { ChangeEmailDialog } from '@/areas/admin/components/ChangeEmailDialog'
import { MembersTable } from '@/areas/admin/components/MembersTable'
import { useMembersPages } from '@/areas/admin/useMembersPages'
import { useCompletedPages } from '@/areas/admin/useCompletedPages'
import { clubPagesOn } from '@/areas/clubs/switches'
import { readNewClubStart } from '@/areas/clubs/newClubStart'
import { PostsPanel } from '@/areas/admin/components/PostsPanel'
import { TournamentList } from '@/areas/admin/components/TournamentList'
import { AdminEmailPage } from '@/pages/AdminEmailPage'
import { AdminSupportPage } from '@/pages/AdminSupportPage'
import {
  ApiError,
  adminAssignBoardSeat,
  adminCreateClub,
  adminDeleteClub,
  adminDeleteMemberStep,
  adminGetBoardSeats,
  adminGetMembers,
  adminRemoveBoardSeatHolder,
  adminUpdateMemberClub,
  adminUpdateMemberMembership,
  adminUpdateMemberName,
  adminUpdateMemberRole,
  adminUpdateTournament,
  getClubs,
  getTournamentCreation,
  getCurrentTournaments,
  getTournamentsByIds,
  type ApiAdminBoardSeat,
  type ApiAdminMember,
  type ApiClubListItem,
  type ApiSeatHolder,
  type ApiTournamentCreation,
  type ApiCompletedTournamentLine,
  type ApiTournamentListItem,
} from '@/lib/api'
import { useMediaManagerAnswer } from '@/areas/admin/mediaManagerAnswer'
import { canAccessAdmin, holdsMailArchiveSeat, holdsPresidentSeat, holdsSponsorSeat, isViewOnlyAdmin, presidentMayCall, ROLE_LABELS, type MemberRole } from '@/areas/admin/roles'
import { LIST_MAILERS_ONLY } from '@domain/mail/senders'
import { MEMBER_DELETE_WORDS, type MemberDeleteBlockers, type MemberDeleteRefusal, type MemberDeleteRequest } from '@domain/membership/memberDelete'
import { FEATURES } from '@/lib/features'
import { REGIONS } from '@/lib/regions'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ADMIN_SCROLL, PHONE_FLOWS, GOLD_BUTTON as GOLD } from '@/lib/brand'
import { ViewOnlyFieldset, ViewOnlyNote } from '@/lib/viewOnly'
import { useViewOnly } from '@/hooks/useViewOnly'
import { ChampionsPanel } from '@/areas/admin/components/ChampionsPanel'
import { MembersExportMenu } from '@/areas/admin/components/MembersExportMenu'
import { PastMembersImport } from '@/areas/admin/components/PastMembersImport'
import { NameCheckPanel } from '@/areas/admin/components/NameCheckPanel'
import { UscfNamesPanel } from '@/areas/admin/components/UscfNamesPanel'
import { AdminHome } from '@/areas/admin/components/AdminHome'
import { ManualEventsPanel } from '@/areas/admin/components/ManualEventsPanel'
import { InviteMemberForm } from '@/areas/admin/components/InviteMemberForm'
import { AdminSidebar } from '@/areas/admin/components/AdminSidebar'
import { AutomationHealth } from '@/areas/admin/components/AutomationHealth'
import { SiteHealth } from '@/areas/admin/components/SiteHealth'
import { NeedsAttentionQueue } from '@/areas/admin/components/NeedsAttentionQueue'
import { homeGroups, homePath, type HomeSection } from '@/areas/admin/adminGroups'
import type { GuideId } from '@/areas/admin/adminGuide'
import { AdminGuide } from '@/areas/admin/components/AdminGuide'
import { QueueRecipients } from '@/areas/admin/components/QueueRecipients'
import { AdminHelpContext } from '@/areas/admin/components/adminHelpContext'
import { PageHelp } from '@/areas/admin/components/PageHelp'
import { useAdminQueue } from '@/areas/admin/useAdminQueue'
import { useSiteSwitch } from '@/lib/siteSettings'
import { removeHolderQuestion, roleChangeQuestion, roleSavedWords } from '@/areas/admin/seatWords'
import { scanDay } from '@domain/scanner/scanDay'

// ── Sections ─────────────────────────────────────────────────────────────────

type AdminSection =
  | 'members' | 'board-seats'
  | 'tournaments' | 'external-events' | 'clubs' | 'champions'
  | 'news' | 'email' | 'newsletter' | 'mail-archive' | 'sponsors' | 'announcements' | 'meeting' | 'support'
  | 'news' | 'email' | 'newsletter' | 'mail-archive' | 'site-photos' | 'announcements' | 'meeting' | 'support'
  | 'activity'

/** The mail section's name in the list: the one Email page's with mailOnePage on (decision 109), Group email's with it off. */
const EMAIL_LABEL = FEATURES.mailOnePage ? 'Email' : 'Group email'

/** The newsletter's own page, which has its own address (/admin/newsletter); a row of the list that opens it, with its page on. */
const NEWSLETTER_ROW: { id: AdminSection; label: string; icon: LucideIcon }[] = FEATURES.mailPage ? [{ id: 'newsletter', label: 'Newsletter', icon: Send }] : []

/** The mail archive's row, which has an address of its own (/admin/mail-archive); added to Communications with mailArchive on, for who may read it. */
const MAIL_ARCHIVE_ROW = { id: 'mail-archive' as AdminSection, label: 'Mail archive', icon: FileText }

/** The sponsors' row, which has an address of its own (/admin/sponsors); added to Communications with sponsors on, for who may manage them. */
const SPONSORS_ROW = { id: 'sponsors' as AdminSection, label: 'Sponsors', icon: Handshake }
/** The Site photos row, which has an address of its own (/admin/site-photos); added to System with sitePhotos on, for who may manage them. */
const SITE_PHOTOS_ROW = { id: 'site-photos' as AdminSection, label: 'Site photos', icon: ImageIcon }

const GROUPS: { label: string; items: { id: AdminSection; label: string; icon: LucideIcon }[] }[] = [
  { label: 'People', items: [
    { id: 'members', label: 'Members', icon: Users },
    { id: 'board-seats', label: 'Board seats', icon: Award },
  ] },
  { label: 'Events', items: [
    { id: 'tournaments', label: 'Tournaments', icon: Trophy },
    ...(FEATURES.selfServeAdmin ? [{ id: 'external-events' as AdminSection, label: 'External tournaments', icon: Trophy }] : []),
    { id: 'clubs', label: 'Clubs', icon: Building2 },
    { id: 'champions', label: 'State champions', icon: Crown },
  ] },
  { label: 'Communications', items: [
    { id: 'news', label: 'News posts', icon: Newspaper },
    { id: 'email', label: EMAIL_LABEL, icon: Mail },
    ...NEWSLETTER_ROW,
    { id: 'announcements', label: 'Site banners', icon: Megaphone },
    { id: 'meeting', label: 'Annual meeting', icon: Video },
    { id: 'support', label: 'Support tickets', icon: MessageSquare },
  ] },
  { label: 'System', items: [
    { id: 'activity', label: 'Admin activity', icon: ShieldAlert },
  ] },
]


/** Old ?tab / section names that should still land somewhere sensible. */
const LEGACY: Record<string, AdminSection> = { boardseats: 'board-seats', audit: 'activity' }

/**
 * The header's badge for an LCA officer who holds the Media manager seat, with mailLists on and the seat's answer true:
 * Admin is read-only for them but for the newsletter, which they send. Every other officer reads "View only".
 */
const VIEW_ONLY_BUT_NEWSLETTER = 'View only, except the newsletter'

/** The same badge with mailTools on, when the seat's holder also writes News posts and site banners (decision 107). */
const VIEW_ONLY_BUT_MEDIA = 'View only, except the newsletter, News posts and site banners'

/** The media manager's Admin, with mailLists on: Communications, with Group email alone. */
const MEDIA_MANAGER_GROUPS: typeof GROUPS = [
  { label: 'Communications', items: [{ id: 'email', label: EMAIL_LABEL, icon: Mail }, ...NEWSLETTER_ROW] },
]

/** The same with the annual meeting's details, for a person who edits them (the President or Media manager seat's holder). */
const WITH_MEETING = (groups: typeof GROUPS): typeof GROUPS =>
  groups.map((g) => (g.label === 'Communications' ? { ...g, items: [...g.items, { id: 'meeting' as const, label: 'Annual meeting', icon: Video }] } : g))

/** The media manager's Admin with mailTools on as well (decision 107): Communications, with News posts, Group email and Site banners. */
const MEDIA_MANAGER_TOOLS_GROUPS: typeof GROUPS = [
  { label: 'Communications', items: [
    { id: 'news', label: 'News posts', icon: Newspaper },
    { id: 'email', label: EMAIL_LABEL, icon: Mail },
    ...NEWSLETTER_ROW,
    { id: 'announcements', label: 'Site banners', icon: Megaphone },
  ] },
]

// ── Page ─────────────────────────────────────────────────────────────────────

export function AdminPage() {
  const { section: rawSection } = useParams<{ section?: string }>()
  const navigate = useNavigate()

  const viewOnly = useViewOnly()
  const { role, seats, assuranceLevel } = useAuth()
  // The President seat's holder sends Group email whatever their role (decision 79); the server reads the seat again at
  // each request. One whose role Admin does not let in, let in by the route on the seat, gets Group email alone.
  const president = holdsPresidentSeat(seats)
  const presidentOutside = president && !canAccessAdmin(role)
  // The route lets in a role outside Admin's for the media manager, on the server's answer, which it hands down, and
  // for the President seat's holder; this page asks nothing itself.
  const mediaManager = useMediaManagerAnswer()
  const asMediaManager = FEATURES.mailLists && !president && !canAccessAdmin(role) && mediaManager.mediaManager
  // A view-only person (an LCA officer or LCA Observer) who holds the Media manager seat (decision 52, checkpoint
  // M's review, decision 79), with mailLists on, keeps every read-only section and gains Group email in the media
  // manager's form; while the answer is on the way their Admin is the one their role gives, without Group email.
  const viewOnlyMediaManager = FEATURES.mailLists && !president && isViewOnlyAdmin(role) && mediaManager.mediaManager
  // A view-only person who opened Group email's own address while the answer is on the way keeps the address, its
  // section showing the loading line until the answer says whether it is theirs; every other section draws at once.
  const viewOnlyWaitsOnEmail = FEATURES.mailLists && !president && isViewOnlyAdmin(role) && mediaManager.asking && rawSection === 'email'
  // Group email is for an LCA admin and the President seat's holder, and in its newsletter form for the media manager.
  const mailing = role === 'lca_admin' || president
  // An LCA Observer who sends no Group email and opens its address reads why, in Admin's frame, where an officer is
  // sent to Admin as before.
  const observerRefused = role === 'lca_observer' && !mailing && !viewOnlyMediaManager && !viewOnlyWaitsOnEmail && rawSection === 'email'
  // With mailTools on, the Media manager seat's holder, whatever their role, also writes News posts and site banners,
  // the President seat's holder who also holds it among them, as the server's own rule (sendsAsMediaManager) has it.
  const writesPosts = FEATURES.mailTools && role !== 'lca_admin' && mediaManager.mediaManager
  // The annual meeting's details are edited by an LCA admin, the President seat's holder and the Media manager seat's
  // holder, whatever their role (the server's requireMeetingEditor reads the seats again at each request).
  const canEditMeeting = role === 'lca_admin' || president || (FEATURES.mailTools && mediaManager.mediaManager)
  const baseGroups = asMediaManager || presidentOutside
    ? WITH_MEETING(writesPosts ? MEDIA_MANAGER_TOOLS_GROUPS : MEDIA_MANAGER_GROUPS)
    : mailing || viewOnlyMediaManager
      ? GROUPS
      : GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => i.id !== 'email' && i.id !== 'newsletter') }))
  const groups = canEditMeeting ? baseGroups : baseGroups.map((g) => ({ ...g, items: g.items.filter((i) => i.id !== 'meeting') }))
  // With adminHome on, Admin is the grouped sidebar with a home, Needs attention and Site; the media manager's and the
  // President seat's one-section Admin keeps today's frame.
  const homeMode = FEATURES.adminHome && !asMediaManager && !presidentOutside
  // The mail archive is for an LCA admin and the holders of the President and Secretary-Treasurer seats (the server's requireMailArchiveReader).
  const archiveRow = FEATURES.mailArchive && (role === 'lca_admin' || holdsMailArchiveSeat(seats))
  // Sponsors are for an LCA admin and the holders of the President and Media manager seats (the server's requireSponsorManager).
  const sponsorsRow = FEATURES.sponsors && (role === 'lca_admin' || holdsSponsorSeat(seats))
  const extraRows = [...(archiveRow ? [MAIL_ARCHIVE_ROW] : []), ...(sponsorsRow ? [SPONSORS_ROW] : [])]
  const groupsWithArchive = extraRows.length > 0
    ? groups.some((g) => g.label === 'Communications')
      ? groups.map((g) => (g.label === 'Communications' ? { ...g, items: [...g.items, ...extraRows] } : g))
      : [...groups, { label: 'Communications', items: extraRows }]
    : groups
  // Site photos is for an LCA admin here; the President and Media manager seats' holders, whose Admin is one section, reach it from Your tools.
  const photosRow = FEATURES.sitePhotos && FEATURES.siteSettings && role === 'lca_admin'
  const groupsWithPhotos = photosRow
    ? groupsWithArchive.some((g) => g.label === 'System')
      ? groupsWithArchive.map((g) => (g.label === 'System' ? { ...g, items: [...g.items, SITE_PHOTOS_ROW] } : g))
      : [...groupsWithArchive, { label: 'System', items: [SITE_PHOTOS_ROW] }]
    : groupsWithArchive
  const queueState = useAdminQueue(homeMode)
  // Site settings is an LCA admin's page alone (its route and the server's routes let nobody else in).
  const settingsRow = FEATURES.siteSettings && role === 'lca_admin'
  const homeList = homeGroups(EMAIL_LABEL, mailing || viewOnlyMediaManager, archiveRow, sponsorsRow, photosRow, canEditMeeting, settingsRow, role === 'lca_admin')
  const section = (LEGACY[rawSection ?? ''] ?? rawSection ?? (homeMode ? 'home' : 'members')) as AdminSection | HomeSection
  const current = homeMode
    ? homeList.flatMap((g) => g.items).find((s) => s.id === section)
    : groupsWithPhotos.flatMap((g) => g.items).find((s) => s.id === section)
  usePageTitle(current ? `Admin · ${current.label}` : 'Admin panel')
  // The screens the guide describes: the sidebar's rows, and the pages that have an address but no row.
  const guideAvailable = new Set<string>(homeList.flatMap((g) => g.items.map((i) => i.id)))
  if (FEATURES.mailPage && mailing) guideAvailable.add('newsletter')
  if (FEATURES.siteSettings && role === 'lca_admin') guideAvailable.add('site-settings')
  if (guideAvailable.has('board-seats')) guideAvailable.add('hand-over')

  // With mailOnePage on, the mail section is the one Email page, which has its own address.
  if (FEATURES.mailOnePage && rawSection === 'email') return <Navigate to="/admin/mail" replace />
  // Any other Admin address, typed by hand or followed from an old link, goes to Group email before anything is drawn.
  if ((asMediaManager || presidentOutside) && rawSection !== 'email' && !current) return <Navigate to="/admin/email" replace />
  if (!current && !viewOnlyWaitsOnEmail && !observerRefused) return <Navigate to="/admin" replace />
  // Minutes and documents live on their own pages; their Admin addresses lead there.
  if (homeMode && (section === 'minutes' || section === 'documents')) return <Navigate to={homePath(section)} replace />
  if (rawSection && LEGACY[rawSection]) return <Navigate to={`/admin/${section}`} replace />

  const body = (
    viewOnlyWaitsOnEmail ? (
              <p className="text-muted-foreground">Loading...</p>
            ) : observerRefused ? (
              <p role="status" className="text-ink">{LIST_MAILERS_ONLY}</p>
            ) : (
              section === 'home' ? (
                <AdminHome state={queueState} canMark={!viewOnly} viewOnly={viewOnly} />
              ) : section === 'needs-attention' ? (
                <>
                  <NeedsAttentionQueue data={queueState.queue} error={queueState.error} />
                  {role === 'lca_admin' && !viewOnly && <QueueRecipients />}
                </>
              ) : section === 'guide' ? (
                <AdminGuide available={guideAvailable} />
              ) : section === 'site-health' && FEATURES.controlRoom ? (
                <>
                  <SectionHeading title="Site health" description="How the website is doing, the controls that change it, and how the association is doing." guide="site-health" />
                  <SiteHealth automations={queueState.automations} canChange={!viewOnly} siteSettings={FEATURES.siteSettings && role === 'lca_admin'} secondStep={assuranceLevel === 'aal2'} onJobsChanged={() => void queueState.reload()} recipients={role === 'lca_admin' && !viewOnly ? <QueueRecipients /> : undefined} />
                </>
              ) : section === 'site' ? (
                <>
                  <SectionHeading title="Scheduled jobs" description="Each scheduled job's last run and how it went." guide="site" />
                  <AutomationHealth data={queueState.automations} error={queueState.error} canMark={!viewOnly} onChanged={() => void queueState.reload()} />
                </>
              ) : (
              <AdminSectionView
                section={section as AdminSection}
                mediaManager={asMediaManager || viewOnlyMediaManager ? { secondFactor: mediaManager.secondFactor } : undefined}
                noSecondFactor={president && (role === 'lca_admin' ? assuranceLevel !== 'aal2' : !presidentMayCall(assuranceLevel))}
                writesPosts={writesPosts}
              />
              )
            )
  )

  return (
    <div>
      <PageHero
        title={homeMode && section === 'home' ? 'Admin home' : 'Admin panel'}
        subtitle={asMediaManager || presidentOutside
          ? undefined
          : viewOnly
            ? mailing
              ? role === 'lca_observer'
                ? 'See everything across the LCA. You can send group email; other changes are made by admins.'
                : 'See everything across the LCA. You can send group email; other changes are made by admins.'
              : viewOnlyMediaManager
                ? writesPosts
                  ? 'See everything across the LCA. You can send the LCA newsletter, write News posts and site banners; other changes are made by admins.'
                  : 'See everything across the LCA. You can send the LCA newsletter; other changes are made by admins.'
                : role === 'lca_observer'
                  ? 'See everything across the LCA. Changes are made by admins.'
                  : 'See everything across the LCA. Changes are made by admins.'
            : 'Manage members, clubs, tournaments and communications across the LCA.'}
        badges={viewOnly ? <span className="rounded-full border border-white/25 px-2.5 py-0.5 text-xs text-white/85">{writesPosts ? VIEW_ONLY_BUT_MEDIA : viewOnlyMediaManager ? VIEW_ONLY_BUT_NEWSLETTER : 'View only'}</span> : undefined}
        size="compact"
      />

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8 lg:py-8">
        {homeMode && <AdminSidebar groups={homeList} current={section as HomeSection} needsAttention={queueState.queue?.total ?? null} refused={observerRefused ? { id: 'email', label: EMAIL_LABEL } : undefined} />}
        {/* Phone / tablet: a select instead of the sidebar */}
        {!homeMode && <div className="mb-6 lg:hidden">
          <Label htmlFor="admin-section" className="sr-only">Section</Label>
          <select
            id="admin-section"
            className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm font-medium text-ink"
            value={section}
            onChange={(e) => navigate(`/admin/${e.target.value}`)}
          >
            {/* The refused observer's picker names the address shown, so every real section stays a change. */}
            {observerRefused && <option value="email" disabled>Group email</option>}
            {groupsWithArchive.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.items.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </optgroup>
            ))}
          </select>
        </div>}

        {!homeMode && <nav aria-label="Admin sections" className="hidden lg:block">
          <div className="sticky top-6 space-y-5">
            {groupsWithArchive.map((g) => (
              <div key={g.label}>
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</p>
                <ul className="space-y-0.5">
                  {g.items.map(({ id, label, icon: Icon }) => (
                    <li key={id}>
                      <Link
                        to={`/admin/${id}`}
                        aria-current={section === id ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
                          section === id
                            ? 'bg-brand-navy font-medium text-white'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                      >
                        <Icon className={cn('size-4', section === id && 'text-lca-gold')} /> {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>}

        {/* The site's own frame draws the page's one main landmark, so with adminHome on this is a plain element. */}
        <AdminHelpContext.Provider value={homeMode}>
          {homeMode ? <div className="min-w-0">{body}</div> : <main className="min-w-0">{body}</main>}
        </AdminHelpContext.Provider>
      </div>
    </div>
  )
}

function SectionHeading({ title, description, action, guide }: { title: string; description?: string; action?: ReactNode; guide?: GuideId }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold text-ink">{title}</h2>
        {guide
          ? <PageHelp id={guide} fallback={description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>} />
          : description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  )
}

// Keyed by section so each one mounts fresh and loads only what it shows. The media manager reaches the email section
// alone, which then draws their own form of Group email; the President seat's holder without a second factor, only
// while PRESIDENT_NEEDS_SECOND_FACTOR is set (it ships unset), reads the line to set it up there in place of the send
// buttons. An LCA admin who holds the seat reads it whenever the session has no second factor, as before.
// With mailTools on, the Media manager seat's holder (writesPosts) writes News posts and site banners, so those two
// sections are not view only for them whatever their role.
function AdminSectionView({ section, mediaManager, noSecondFactor, writesPosts }: { section: AdminSection; mediaManager?: { secondFactor: boolean }; noSecondFactor?: boolean; writesPosts?: boolean }) {
  const postsViewOnly = writesPosts ? false : undefined
  switch (section) {
    case 'members': return <MembersSection key="members" />
    case 'board-seats': return <><SectionHeading title="Board seats" description="Who holds each board seat, and for how long." guide="board-seats" /><ViewOnlyNote /><BoardPageChecklist /><ViewOnlyFieldset><BoardSeatsPanel /></ViewOnlyFieldset></>
    case 'tournaments': return <><TournamentsSection key="tournaments" /><SeriesAdminSection /></>
    case 'external-events': return <><SectionHeading title="External tournaments" description="Add a tournament the US Chess feed does not carry, and see which events show as one card." guide="external-events" /><ManualEventsPanel isAdmin /></>
    case 'clubs': return <ClubsSection key="clubs" />
    case 'champions': return <><SectionHeading title="State champions" description="The honor roll on the public State champions page." guide="champions" /><ViewOnlyNote /><ChampionsPanel /></>
    case 'news': return <PostsPanel viewOnly={postsViewOnly} />
    case 'email': return <AdminEmailPage embedded mediaManager={mediaManager} noSecondFactor={noSecondFactor} />
    // The newsletter has its own address, which the list's row opens; an address typed as /admin/newsletter never reaches here.
    case 'newsletter': return <Navigate to="/admin/newsletter" replace />
    case 'announcements': return <><SectionHeading title="Site banners" description="Short notices shown across the top of every page. For full announcements, use News posts." guide="announcements" /><ViewOnlyNote viewOnly={postsViewOnly} /><ViewOnlyFieldset viewOnly={postsViewOnly}><AdminAnnouncementPanel /></ViewOnlyFieldset></>
    case 'meeting': return <><SectionHeading title="Annual meeting" description="The join details shown on the public Annual meeting page." guide="meeting" /><MeetingSection /></>
    case 'support': return <AdminSupportPage embedded />
    case 'activity': return <><SectionHeading title="Admin activity" description="Who changed what: roles, memberships, events, payments and club pages." guide="activity" />{FEATURES.siteSettings && <SiteSettingsLink />}<AuditLogPanel /></>
  }
}

/** The way to Site settings (siteSettings), for an LCA admin only: the page and its routes are theirs alone. */
function SiteSettingsLink() {
  const { member } = useAuth()
  if (member?.role !== 'lca_admin') return null
  return (
    <p className="mb-5 text-sm">
      <Link to="/admin/site-settings" className="font-semibold underline underline-offset-2">Site settings</Link>: turn parts of the site on and off, with the log of every change.
    </p>
  )
}

function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null
  return (
    // An alert, so a change that did not save is heard, and not only seen above the table by someone looking there.
    <PinnedNote><p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p></PinnedNote>
  )
}

// ── Members ──────────────────────────────────────────────────────────────────

/** Said in the delete window when the members to choose a new guardian from could not be read. */
const GUARDIANS_UNREAD = 'The members to choose a guardian from could not be loaded. Close this window and try again.'

function MembersSection() {
  const { startImpersonation, role, user } = useAuth()
  const viewOnly = useViewOnly()
  const navigate = useNavigate()

  // The rows in numbered pages of 50, with the counts for the heading and the page in the address.
  const list = useMembersPages()
  const setMembers = list.update
  const [clubs, setClubs] = useState<ApiClubListItem[]>([])
  const [boardSeats, setBoardSeats] = useState<ApiAdminBoardSeat[]>([])
  const [seatHolders, setSeatHolders] = useState<ApiSeatHolder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{ message: string; onConfirm: () => void; confirmLabel?: string; other?: { label: string; onClick: () => void }; plain?: boolean } | null>(null)
  // What the last role or seat change did, in words.
  const [savedNote, setSavedNote] = useState<string | null>(null)
  // A member delete that needs choices: the member, and the server's list with its fingerprint (decision 95).
  const [deleting, setDeleting] = useState<{ member: ApiAdminMember; refusal: MemberDeleteRefusal } | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  // A delete that needs a new guardian for a child account offers every member, so the whole list is read then alone,
  // once for each delete. When it cannot be read, the window says so and offers nobody.
  const [guardianPool, setGuardianPool] = useState<ApiAdminMember[] | null>(null)
  const [guardiansFailed, setGuardiansFailed] = useState(false)
  const needsGuardian = (deleting?.refusal.blockers?.children.items.length ?? 0) > 0
  useEffect(() => {
    if (!needsGuardian || guardianPool || guardiansFailed) return
    let cancelled = false
    adminGetMembers()
      .then((all) => { if (!cancelled) setGuardianPool(all) })
      .catch(() => {
        if (cancelled) return
        setGuardiansFailed(true)
        setDeleting((open) => (open ? { ...open, refusal: { ...open.refusal, error: `${open.refusal.error} ${GUARDIANS_UNREAD}` } } : null))
      })
    return () => { cancelled = true }
  }, [needsGuardian, guardianPool, guardiansFailed])
  // What the last delete did, or why it did nothing, in words; drawn only once there is something to say.
  const [deleteNote, setDeleteNote] = useState<{ words: string; failed: boolean } | null>(null)
  // The member whose sign-in email is being changed, and the button that asked.
  const [changingEmail, setChangingEmail] = useState<ApiAdminMember | null>(null)
  const emailFrom = useRef<HTMLElement | null>(null)
  // The row's Delete button the delete started from, where the focus goes back to.
  const deleteFrom = useRef<HTMLElement | null>(null)
  const deleteNoteRef = useRef<HTMLParagraphElement>(null)
  // A delete step that ends with the window closed, or never opened, takes the focus to its line, so it is heard.
  useEffect(() => {
    if (!deleteNote || deleting) return
    const timer = setTimeout(() => deleteNoteRef.current?.focus())
    return () => clearTimeout(timer)
  }, [deleteNote, deleting])
  // Admin's "Add past members" (memberImport): an LCA admin who is not view-only, as the server allows.
  const importOn = useSiteSwitch('memberImport')
  const canImport = importOn && !viewOnly && role === 'lca_admin'
  const canInvite = FEATURES.selfServeAdmin && !viewOnly && role === 'lca_admin'
  const [inviteOpen, setInviteOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importRunning, setImportRunning] = useState(false)
  const importButton = useRef<HTMLButtonElement>(null)
  // Admin's "Names to check" (nameParts): an LCA admin who is not view-only, as the server allows.
  const canCheckNames = FEATURES.nameParts && !viewOnly && role === 'lca_admin'
  const [namesOpen, setNamesOpen] = useState(false)
  const namesButton = useRef<HTMLButtonElement>(null)
  // "US Chess names": the same admins.
  const [uscfOpen, setUscfOpen] = useState(false)
  const uscfButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([getClubs(), adminGetBoardSeats()])
      .then(([clubList, seatData]) => {
        if (cancelled) return
        setClubs(clubList)
        setBoardSeats(seatData.seats)
        setSeatHolders(seatData.holders)
      })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load members') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  // Seat assignment is deliberately NOT a members.role change: a seat is a
  // time-bounded grant, so holding one never disturbs whether someone is a
  // club_rep, and losing one never touches their account.
  async function refreshSeats() {
    const seatData = await adminGetBoardSeats()
    setBoardSeats(seatData.seats)
    setSeatHolders(seatData.holders)
  }

  /** After a seat is taken from someone: the site role they still have, which their row changes. */
  function noteSeatEnded(holders: ApiSeatHolder[], seatName: string) {
    if (holders.length === 0) return
    setSavedNote(holders.map((h) => `${h.member_name} no longer holds ${seatName}.${h.member_role ? ` They still have the site role ${ROLE_LABELS[h.member_role as MemberRole] ?? h.member_role}, which you can change in their row.` : ''}`).join(' '))
  }

  async function handleSeatAdd(seatId: string, memberId: string) {
    const seat = boardSeats.find((s) => s.id === seatId)
    const replaced = seat && !seat.is_shared ? seatHolders.filter((h) => h.seat_id === seatId && h.member_id !== memberId) : []
    setSavingId(memberId)
    setSavedNote(null)
    try {
      await adminAssignBoardSeat(seatId, memberId)
      noteSeatEnded(replaced, seat?.role ?? 'this seat')
      await refreshSeats()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign seat')
    } finally { setSavingId(null) }
  }

  async function handleSeatRemove(seatId: string, memberId: string) {
    // The chip's small x ended a term at one press. It asks first now, as Board seats does.
    const holder = seatHolders.find((h) => h.seat_id === seatId && h.member_id === memberId)
    const seat = boardSeats.find((s) => s.id === seatId)
    if (!window.confirm(removeHolderQuestion(holder?.member_name ?? 'this member', seat?.role ?? 'this seat'))) return
    setSavingId(memberId)
    try {
      await adminRemoveBoardSeatHolder(seatId, memberId)
      noteSeatEnded(holder ? [holder] : [], seat?.role ?? 'this seat')
      await refreshSeats()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove seat')
    } finally { setSavingId(null) }
  }

  function handleRoleChange(memberId: string, newRole: MemberRole) {
    const m = list.rows.find((x) => x.id === memberId)
    if (!m) return
    const question = roleChangeQuestion(m.full_name, m.role as MemberRole, newRole, memberId === user?.id)
    setConfirm({ ...question, plain: true, onConfirm: () => { setConfirm(null); void saveRole(memberId, m.full_name, newRole) } })
  }

  async function saveRole(memberId: string, name: string, newRole: MemberRole) {
    setSavingId(memberId)
    setSavedNote(null)
    setError(null)
    try {
      await adminUpdateMemberRole(memberId, newRole)
      setMembers((prev) => prev.map((m) => m.id === memberId ? { ...m, role: newRole } : m))
      setSavedNote(roleSavedWords(name, newRole))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role')
    } finally { setSavingId(null) }
  }

  async function handleClubChange(memberId: string, clubId: string) {
    setSavingId(memberId)
    try {
      const updated = await adminUpdateMemberClub(memberId, clubId || null)
      setMembers((prev) => prev.map((m) =>
        m.id === memberId ? { ...m, club_id: updated.club_id, club_name: clubs.find((c) => c.id === updated.club_id)?.name } : m))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update club')
    } finally { setSavingId(null) }
  }

  function handleMembershipChange(memberId: string, field: 'status' | 'expiry', value: string) {
    const body = field === 'status' ? { membershipStatus: value } : { membershipExpiry: value || null }
    const m = list.rows.find((x) => x.id === memberId)
    // Emptying the end date of an Active membership leaves it running for good, so it asks first.
    if (m && field === 'expiry' && !value && m.membership_status === 'active') {
      setConfirm({
        message: `Remove the end date for ${m.full_name}? The membership is Active, so it would never run out.`,
        confirmLabel: 'Remove end date',
        plain: true,
        onConfirm: () => { setConfirm(null); void saveMembership(memberId, body) },
      })
      return
    }
    if (!(m && field === 'status' && value === 'active' && !m.membership_expiry)) {
      void saveMembership(memberId, body)
      return
    }
    const save = (chosen: { membershipStatus?: string; membershipExpiry?: string | null }) => { setConfirm(null); void saveMembership(memberId, chosen) }
    const nextYear = new Date(`${scanDay()}T00:00:00Z`)
    nextYear.setUTCFullYear(nextYear.getUTCFullYear() + 1)
    setConfirm({
      message: `Set ${m.full_name} to Active with no end date? The membership would never run out.`,
      confirmLabel: 'Add one year',
      plain: true,
      onConfirm: () => save({ ...body, membershipExpiry: nextYear.toISOString().slice(0, 10) }),
      other: { label: 'No end date', onClick: () => save(body) },
    })
  }

  async function saveMembership(memberId: string, body: { membershipStatus?: string; membershipExpiry?: string | null }) {
    setSavingId(memberId)
    try {
      const updated = await adminUpdateMemberMembership(memberId, body)
      setMembers((prev) => prev.map((m) =>
        m.id === memberId ? { ...m, membership_status: updated.membership_status, membership_expiry: updated.membership_expiry } : m))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update membership')
    } finally { setSavingId(null) }
  }

  /** Returns false when the save failed, so the cell can restore what was stored. */
  async function handleNameChange(memberId: string, fullName: string): Promise<boolean> {
    setSavingId(memberId)
    try {
      const updated = await adminUpdateMemberName(memberId, fullName)
      setMembers((prev) => prev.map((m) =>
        m.id === memberId ? { ...m, full_name: updated.full_name } : m))
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update name')
      return false
    } finally { setSavingId(null) }
  }

  function confirmDelete(message: string, action: () => Promise<void>, confirmLabel?: string) {
    setConfirm({ message, confirmLabel, onConfirm: async () => { setConfirm(null); try { await action() } catch (err) { setError(err instanceof Error ? err.message : 'Delete failed') } } })
  }

  /**
   * One step of a member delete: the first try, with no body, or the dialog's choices. A delete or a turn off that went
   * through says so; a 409 with the list opens the dialog, or keeps it open with the list read again; any other refusal
   * closes it and shows the server's words.
   */
  async function deleteStep(m: ApiAdminMember, body?: MemberDeleteRequest) {
    setDeleteBusy(true)
    // Words alone, with no list: an open window keeps the choices made and says them at its top; with none open they
    // go to the delete's line.
    const refusedWith = (words: string) => {
      if (body) setDeleting((open) => (open ? { ...open, refusal: { ...open.refusal, error: words } } : null))
      else setDeleteNote({ words, failed: true })
    }
    const gone = () => {
      setDeleting(null)
      setMembers((prev) => prev.filter((x) => x.id !== m.id))
      setDeleteNote({ words: `${m.full_name}'s account had already been deleted.`, failed: false })
    }
    try {
      const step = await adminDeleteMemberStep<MemberDeleteBlockers>(m.id, body)
      if (step.kind === 'done') {
        setDeleting(null)
        if (step.result.turnedOff) {
          // As the server does: a walk-in keeps the guest role; anyone else becomes a member.
          setMembers((prev) => prev.map((x) => x.id === m.id ? { ...x, role: x.role === 'guest' ? 'guest' : 'member' } : x))
          setDeleteNote({ words: step.result.authDeleted ? `${m.full_name}'s account was turned off. Their name stays on results.` : MEMBER_DELETE_WORDS.turnOffSignInKept, failed: false })
        } else {
          setMembers((prev) => prev.filter((x) => x.id !== m.id))
          setDeleteNote({ words: step.result.authDeleted ? `${m.full_name}'s account was deleted.` : MEMBER_DELETE_WORDS.signInKept, failed: false })
        }
      } else if (step.refusal.blockers && step.refusal.fingerprint) {
        setDeleting({ member: m, refusal: step.refusal })
      } else if (step.refusal.error === MEMBER_DELETE_WORDS.gone) {
        gone()
      } else {
        refusedWith(step.refusal.error)
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) gone()
      else refusedWith(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setDeleteBusy(false)
    }
  }

  function handleDeleteMember(m: ApiAdminMember) {
    setGuardianPool(null)
    setGuardiansFailed(false)
    const from = document.activeElement
    deleteFrom.current = from instanceof HTMLElement && from !== document.body ? from : null
    // A check before the first step: the account goes now only when nothing needs a choice; otherwise the window
    // shows what stands in the way and nothing is deleted until its own Delete member.
    confirmDelete(`Delete ${m.full_name}'s account? If nothing needs a choice, it is deleted now, and that can't be undone. If something does, a list shows it first.`, async () => {
      setDeleteNote(null)
      setError(null)
      await deleteStep(m)
    }, 'Continue')
  }

  async function handleImpersonate(m: ApiAdminMember) {
    setError(null)
    try {
      await startImpersonation(m.id)
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start impersonation')
    }
  }

  return (
    <>
      {confirm && <ConfirmDialog message={confirm.message} confirmLabel={confirm.confirmLabel} other={confirm.other} plain={confirm.plain} onConfirm={confirm.onConfirm} onCancel={() => setConfirm(null)} />}
      <MemberDeleteDialog
        name={deleting?.member.full_name ?? ''}
        refusal={deleting?.refusal ?? null}
        members={guardianPool ?? []}
        busy={deleteBusy}
        onSubmit={(body) => { if (deleting) void deleteStep(deleting.member, body) }}
        onCancel={() => setDeleting(null)}
        returnTo={() => deleteNoteRef.current ?? (deleteFrom.current?.isConnected ? deleteFrom.current : null)}
      />
      {changingEmail && (
        <ChangeEmailDialog
          key={changingEmail.id}
          member={changingEmail}
          onChanged={(email) => {
            const { id, email: before } = changingEmail
            // The member's row, and their children's profiles that held the address, as the server moved them.
            setMembers((prev) => prev.map((m) => (m.id === id || (m.guardian_id === id && m.email.toLowerCase() === before.toLowerCase()) ? { ...m, email } : m)))
          }}
          onClose={() => setChangingEmail(null)}
          returnTo={() => emailFrom.current}
        />
      )}
      <SectionHeading
        title="Members"
        guide="members"
        description={clubPagesOn()
          ? 'Edit roles and membership; log in as a member to see what they see.'
          : 'Edit roles, clubs, and membership; log in as a member to see what they see.'}
        action={canImport || canCheckNames || canInvite ? (
          <div className="flex flex-wrap items-start gap-2">
            {canInvite && (
              <Button type="button" variant="outline" size="sm" className="min-h-11" aria-expanded={inviteOpen} onClick={() => setInviteOpen((open) => !open)}>
                <UserPlus className="mr-1.5 size-3.5" aria-hidden="true" /> Invite a member
              </Button>
            )}
            {canCheckNames && (
              <Button ref={namesButton} type="button" variant="outline" size="sm" className="min-h-11" aria-expanded={namesOpen} onClick={() => setNamesOpen((open) => !open)}>
                <UserCheck className="mr-1.5 size-3.5" aria-hidden="true" /> Names to check
              </Button>
            )}
            {canCheckNames && (
              <Button ref={uscfButton} type="button" variant="outline" size="sm" className="min-h-11" aria-expanded={uscfOpen} onClick={() => setUscfOpen((open) => !open)}>
                <UserCheck className="mr-1.5 size-3.5" aria-hidden="true" /> US Chess names
              </Button>
            )}
            {canImport && (
              <Button ref={importButton} type="button" variant="outline" size="sm" className="min-h-11" aria-expanded={importOpen} disabled={importRunning} onClick={() => setImportOpen((open) => !open)}>
                <UserPlus className="mr-1.5 size-3.5" aria-hidden="true" /> Add past members
              </Button>
            )}
            {!viewOnly && <MembersExportMenu />}
          </div>
        ) : viewOnly ? undefined : <MembersExportMenu />}
      />
      {canInvite && inviteOpen && <InviteMemberForm clubs={clubs} onInvited={() => list.reload()} />}
      {canCheckNames && namesOpen && (
        <NameCheckPanel
          onClose={() => { setNamesOpen(false); namesButton.current?.focus() }}
          onSaved={(updated) => setMembers((prev) => prev.map((m) => (m.id === updated.id ? { ...m, full_name: updated.full_name } : m)))}
          onSplit={() => list.reload()}
        />
      )}
      {canCheckNames && uscfOpen && <UscfNamesPanel onClose={() => { setUscfOpen(false); uscfButton.current?.focus() }} />}
      {canImport && importOpen && (
        <PastMembersImport
          onClose={() => { setImportOpen(false); importButton.current?.focus() }}
          onAdded={() => list.reload()}
          onRunningChange={setImportRunning}
        />
      )}
      <ErrorNote error={error ?? list.error} />
      {savedNote && <p role="status" className="mb-5 rounded-lg bg-ok-100 px-3 py-2 text-sm text-ok">{savedNote}</p>}
      {deleteNote && (
        <p
          ref={deleteNoteRef}
          role={deleteNote.failed ? 'alert' : 'status'}
          tabIndex={-1}
          className={deleteNote.failed
            ? 'mb-5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive outline-none'
            : 'mb-5 rounded-lg bg-ok-100 px-3 py-2 text-sm text-ok outline-none'}
        >
          {deleteNote.words}
        </p>
      )}
      {loading || (!list.asked && !list.error) ? <p className="text-muted-foreground" role="status">Loading…</p> : list.asked && (
        <MembersTable
          members={list.rows}
          page={list}
          admin={{
            viewOnly,
            clubs, savingId, boardSeats, seatHolders,
            onRoleChange: handleRoleChange,
            onClubChange: handleClubChange,
            onMembershipChange: handleMembershipChange,
            onNameChange: handleNameChange,
            onDelete: handleDeleteMember,
            onChangeEmail: (m) => {
              emailFrom.current = document.activeElement as HTMLElement | null
              setChangingEmail(m)
            },
            selfId: user?.id,
            onImpersonate: handleImpersonate,
            onSeatAdd: handleSeatAdd,
            onSeatRemove: handleSeatRemove,
          }}
        />
      )}
    </>
  )
}

// ── Tournaments ──────────────────────────────────────────────────────────────

/** What the first read of the tournaments list gives: the events not completed, and the completed ones lined. */
type CurrentTournaments = Awaited<ReturnType<typeof getCurrentTournaments>>

function TournamentsSection() {
  const viewOnly = useViewOnly()
  const { role, member, directedTournamentIds } = useAuth()
  const [tournaments, setTournaments] = useState<ApiTournamentListItem[]>([])
  const [completedLines, setCompletedLines] = useState<ApiCompletedTournamentLine[]>([])
  const [readSignedIn, setReadSignedIn] = useState(false)
  const readCompleted = useCallback((ids: string[]) => getTournamentsByIds(ids, { signedIn: readSignedIn }), [readSignedIn])
  const [clubs, setClubs] = useState<ApiClubListItem[]>([])
  const [creation, setCreation] = useState<ApiTournamentCreation | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  // With standingDirectors on, an observer or an officer asks the server what
  // they may create, since the President seat, not the role, is the grant.
  // The president's list is then read signed in, so it holds who created
  // each event and the president's own drafts; everyone else's list is
  // today's. A failed creation answer leaves the section as it is today.
  // So is the list of an Observer who creates as a standing director (decision 18).
  const asksCreation = FEATURES.standingDirectors && (role === 'lca_observer' || role === 'lca_officer')

  useEffect(() => {
    let cancelled = false
    // The events not completed, in full, and a line for each completed one (the paging plan's fourth part); the
    // completed ones are read in full when Show completed is pressed, signed in as the first read was.
    const load: Promise<readonly [CurrentTournaments, ApiClubListItem[], ApiTournamentCreation | null, boolean]> = asksCreation
      ? getTournamentCreation()
        .catch(() => null)
        .then((answer) => {
          const signedIn = answer?.grant === 'president' || answer?.grant === 'standing_director'
          return Promise.all([getCurrentTournaments({ signedIn }), getClubs()])
            .then(([list, clubList]) => [list, clubList, answer, signedIn] as const)
        })
      : Promise.all([getCurrentTournaments(), getClubs()]).then(([list, clubList]) => [list, clubList, null, false] as const)
    load
      .then(([list, clubList, answer, signedIn]) => {
        if (cancelled) return
        setTournaments(list.tournaments)
        setCompletedLines(list.completed)
        setReadSignedIn(signedIn)
        setClubs(clubList)
        setCreation(answer)
      })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load tournaments') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [asksCreation])

  // The president creates LCA-run events from the view-only Admin, with no
  // club picker, so the wizard sends no club, and names directors on the
  // LCA-run events they created, as the server's naming rule allows. The
  // signed-in answer gives an observer every draft on the site, so the
  // president's section keeps today's list, the listed events, and adds the
  // president's own drafts alone; the wizard's starting points are the same.
  // An Observer who creates as a standing director (decision 18) gets the
  // same New tournament and the same list, with the drafts they direct as
  // well, and names no directors, as a standing director names none. Each
  // event they direct opens editable; every other stays view-only.
  const president = FEATURES.standingDirectors && creation?.grant === 'president'
  const standing = FEATURES.standingDirectors && creation?.grant === 'standing_director'
  const directed = new Set(directedTournamentIds)
  const keep = (t: { id: string; is_visible: number; created_by?: string | null }) =>
    !(president || standing) || t.is_visible === 1 || (!!member && t.created_by === member.id) || (standing && directed.has(t.id))
  const listed = tournaments.filter(keep)
  // The completed events, scoped by the same rule, so Show completed counts the ones the list showed before.
  const completed = useCompletedPages(completedLines.filter(keep), readCompleted)

  async function handleClubChange(t: ApiTournamentListItem, clubId: string | null) {
    setSavingId(t.id)
    setError(null)
    try {
      await adminUpdateTournament(t.id, { clubId })
      const club = clubs.find((c) => c.id === clubId)
      const moved = (rows: ApiTournamentListItem[]) => rows.map((x) => x.id === t.id
        ? { ...x, club_id: clubId, club_name: club?.name ?? null, club_color: club?.color ?? null }
        : x)
      setTournaments(moved)
      completed.update(moved)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change the organizing club')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <>
      <ErrorNote error={error} />
      {loading ? <p className="text-muted-foreground" role="status">Loading…</p> : (
        <TournamentList
          tournaments={listed}
          completed={completed}
          canCreate={!viewOnly || president || standing}
          canAssignDirectors={(t) => !viewOnly || (president && !!member && t.created_by === member.id && !t.club_id)}
          clubs={viewOnly ? undefined : clubs}
          onClubChange={viewOnly ? undefined : handleClubChange}
          savingId={savingId}
          help={<PageHelp id="tournaments" />}
        />
      )}
      {role === 'lca_admin' && !viewOnly && (
        <p className="mt-6 text-sm">
          <Link to="/admin/payments" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Card payments to check</Link>
        </p>
      )}
    </>
  )
}

// ── Clubs ────────────────────────────────────────────────────────────────────

function ClubsSection() {
  const [clubs, setClubs] = useState<ApiClubListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{ message: string; onConfirm: () => void } | null>(null)
  // Add the club, on a suggested club in My region, hands over what the person typed: the form opens with it filled in.
  const location = useLocation()
  const start = readNewClubStart(location.state)
  const [showNew, setShowNew] = useState(start !== null)
  const [newClub, setNewClub] = useState(start ?? { name: '', city: '', region: '' })
  const [creating, setCreating] = useState(false)
  const [search, setSearch] = useState('')
  const navigate = useNavigate()
  const viewOnly = useViewOnly()

  // What was handed over is used once: it is taken off this visit, so a reload or a step back opens the page as usual.
  const handedOver = start !== null
  useEffect(() => {
    if (handedOver) navigate(location.pathname, { replace: true, state: null })
  }, [handedOver, navigate, location.pathname])

  useEffect(() => {
    let cancelled = false
    getClubs()
      .then((list) => { if (!cancelled) setClubs(list) })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load clubs') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setCreating(true)
    setError(null)
    try {
      const club = await adminCreateClub({
        name: newClub.name.trim(),
        city: newClub.city.trim(),
        region: newClub.region || null,
      })
      navigate(`/admin/clubs/${club.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create club')
      setCreating(false)
    }
  }

  function handleDelete(club: ApiClubListItem) {
    setConfirm({
      message: `Delete club "${club.name}"? Members will be unassigned. This cannot be undone.`,
      onConfirm: async () => {
        setConfirm(null)
        try {
          await adminDeleteClub(club.id)
          setClubs((prev) => prev.filter((c) => c.id !== club.id))
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Delete failed')
        }
      },
    })
  }

  const q = search.trim().toLowerCase()
  const visible = q
    ? clubs.filter((c) => c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q))
    : clubs

  return (
    <>
      {confirm && <ConfirmDialog message={confirm.message} onConfirm={confirm.onConfirm} onCancel={() => setConfirm(null)} />}
      <SectionHeading
        title="Clubs"
        guide="clubs"
        description={`${clubs.length} clubs. Club reps can edit their own club; renaming, region and deleting stay with admins.`}
        action={!showNew && !viewOnly && (
          <Button type="button" size="sm" className={cn('min-h-11', GOLD)} onClick={() => setShowNew(true)}>
            <Plus className="mr-1.5 size-3.5" /> New club
          </Button>
        )}
      />
      <ErrorNote error={error} />

      {showNew && !viewOnly && (
        <form onSubmit={handleCreate} className="mb-6 rounded-xl border bg-card p-5 shadow-sm">
          <p className="mb-4 text-sm font-semibold text-ink">New club</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="nc-name">Name</Label>
              <Input id="nc-name" className="h-11" required value={newClub.name} onChange={(e) => setNewClub((p) => ({ ...p, name: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nc-city">City</Label>
              <Input id="nc-city" className="h-11" required value={newClub.city} onChange={(e) => setNewClub((p) => ({ ...p, city: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nc-region">Region</Label>
              {/* Asked for, as the name and city are: a club with no region is on no representative's list and gets no monthly check. */}
              <select id="nc-region" required className="min-h-11 w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={newClub.region} onChange={(e) => setNewClub((p) => ({ ...p, region: e.target.value }))}>
                <option value="">Select a region…</option>
                {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {clubPagesOn()
              ? "You'll add the description, meeting details, logo and the people who run the club on the next screen."
              : "You'll add the description, meeting details, logo and officers on the next screen."}
          </p>
          <div className="mt-4 flex gap-2">
            <Button type="submit" className={cn('min-h-11', GOLD)} disabled={creating}>{creating ? 'Creating…' : 'Create club'}</Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setShowNew(false)}>Cancel</Button>
          </div>
        </form>
      )}

      {loading ? <p className="text-muted-foreground" role="status">Loading…</p> : (
        <>
          <Input type="search" placeholder="Search clubs by name or city…" aria-label="Search clubs by name or city" value={search}
            onChange={(e) => setSearch(e.target.value)} className="mb-4 h-11 max-w-sm text-sm" />
          <ul className={`${ADMIN_SCROLL} ${PHONE_FLOWS} divide-y rounded-xl border bg-card shadow-sm`}>
            {visible.map((club) => (
              <li key={club.id} className="flex items-center gap-3 px-4 py-3">
                <span className="size-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: club.color || '#c8a94a' }} />
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium text-ink">{club.name}</p>
                  <p className="break-words text-xs text-muted-foreground">
                    {club.city}{club.region ? ` · ${club.region}` : ''}{club.meeting_schedule ? ` · ${club.meeting_schedule}` : ''}
                  </p>
                </div>
                <Button asChild size="sm" variant="outline" className="min-h-11">
                  {/* Named for its club, so a list of links read out says which club each opens. */}
                  <Link to={`/admin/clubs/${club.id}`} aria-label={`${viewOnly ? 'View' : 'Edit'} ${club.name}`}>{viewOnly ? 'View' : 'Edit'}</Link>
                </Button>
                {!viewOnly && (
                  <button type="button" onClick={() => handleDelete(club)} title={`Delete ${club.name}`} aria-label={`Delete ${club.name}`}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-destructive">
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
            {visible.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-muted-foreground">No clubs match "{search.trim()}".</li>
            )}
          </ul>
        </>
      )}
    </>
  )
}

