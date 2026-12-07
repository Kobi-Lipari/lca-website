// src/components/dashboard/dashboardTabs.ts
//
// The tabs of My LCA while dashboardTabs is on: which tabs a person has and
// in what order, which tab an address opens, and what waits on each tab.
// Plain data, so the rules can be tested without drawing the page.
//
// Every role check here is one the code already makes for the same block on
// the long page (src/pages/DashboardPage.tsx) or for the same link in the
// navigation bar (src/components/layout/Navbar.tsx); a tab only gathers what
// the person was already shown. No tab lets anyone in anywhere: each page a
// tab links to keeps its own guard, and the server its own checks.
import { WORKSPACE_ROLES, canAccessAdmin, type MemberRole } from '@/areas/admin/roles'
import { usChessState } from '@/areas/membership/usChess'
import { formatDate } from '@/lib/format'

/** Every tab My LCA can have, in the order they are drawn. */
export const TAB_ORDER = [
  'overview',
  'admin',
  'board',
  'region',
  'tournaments',
  'club',
  'mail',
  'profile',
  'membership',
  'registrations',
  'family',
  'security',
  'support',
] as const

export type TabId = (typeof TAB_ORDER)[number]

/** The tabs that follow a role, one per role the person holds. */
export const ROLE_TABS: ReadonlyArray<TabId> = ['admin', 'board', 'region', 'tournaments', 'club', 'mail']

/** Each tab's name. */
export const TAB_LABELS: Record<TabId, string> = {
  overview: 'Overview',
  admin: 'Admin',
  board: 'Board',
  region: 'My region',
  tournaments: 'Tournaments',
  club: 'My club',
  mail: 'Mail',
  profile: 'Profile',
  membership: 'Membership',
  registrations: 'Registrations',
  family: 'Family',
  security: 'Security',
  support: 'Support',
}

/** The query parameter that names the open tab: /dashboard?tab=membership. */
export const TAB_PARAM = 'tab'

/** The id of a tab's button, which its panel is labelled by. */
export const tabIdFor = (id: TabId) => `dashboard-tab-${id}`

/** The id of a tab's panel, which its button controls. */
export const panelIdFor = (id: TabId) => `dashboard-panel-${id}`

/** What the tabs need to know about the person signed in. */
export interface TabsHolder {
  /** The role the sign-in context resolves. */
  readonly role: MemberRole
  /** The account's own stored role: a guest account resolves to member, so only this tells it apart. */
  readonly accountRole: string | null
  /** The club a club rep represents. */
  readonly clubId: string | null
  /** How many seats the person holds now, officer and regional alike. */
  readonly seats: number
  /** The Media manager seat's holder, as useMediaManager answers it for the navigation bar. */
  readonly mediaManager: boolean
  /** How many events the person directs. */
  readonly directedTournaments: number
  /** How many clubs a regional seat covers. */
  readonly managedClubs: number
  /** The account has children on it, or a family membership: the family's own tab. */
  readonly parent: boolean
}

/**
 * Whether each role tab is the person's, by the checks the long page uses:
 * - Admin: whoever the Admin panel opens for (canAccessAdmin), as the tools card's Admin panel button.
 * - Board: an LCA officer, or a holder of any seat, officer or regional: the Board photo box's own rule.
 * - My region: the clubs in your region card's rule, a regional seat's clubs for anyone but an LCA admin.
 * - Tournaments: the tools card's Manage buttons and its tournament director heading, never an LCA admin's.
 * - My club: the tools card's Edit club page, a club rep with a club.
 * - Mail: the Media manager seat's holder.
 */
export function roleTabs(holder: TabsHolder): TabId[] {
  const { role } = holder
  const tabs: TabId[] = []
  if (canAccessAdmin(role)) tabs.push('admin')
  if (role === 'lca_officer' || holder.seats > 0) tabs.push('board')
  if (role !== 'lca_admin' && holder.managedClubs > 0) tabs.push('region')
  if (role !== 'lca_admin' && (role === 'tournament_director' || holder.directedTournaments > 0)) tabs.push('tournaments')
  if (role === 'club_rep' && !!holder.clubId) tabs.push('club')
  if (holder.mediaManager) tabs.push('mail')
  return tabs
}

/** The person's tabs, in order: Overview, a tab per role, then the tabs everyone has, with Family for a parent. */
export function dashboardTabs(holder: TabsHolder): TabId[] {
  const mine = new Set<TabId>(['overview', ...roleTabs(holder), 'profile', 'membership', 'registrations', 'security', 'support'])
  if (holder.parent) mine.add('family')
  return TAB_ORDER.filter((id) => mine.has(id))
}

/**
 * Whether the tools card of the long page still has a place on Overview: for
 * someone it offers a link to (an LCA auditor's workspace, say) whose role has
 * no tab of its own to hold it.
 */
export function toolsCardOnOverview(holder: TabsHolder): boolean {
  const offered = canAccessAdmin(holder.role) || WORKSPACE_ROLES.includes(holder.role) || holder.directedTournaments > 0
  return offered && roleTabs(holder).length === 0
}

/** Whether a string names a tab. */
export function isTabId(value: string | null | undefined): value is TabId {
  return !!value && (TAB_ORDER as ReadonlyArray<string>).includes(value)
}

/**
 * The parts of the long page an address can point at with "#", and the tab
 * each is on. A part that can sit on more than one tab is a function of the
 * person's tabs. The family card is on Family for a parent and on Profile for
 * anyone else; the newsletter card is on the tab of whoever may send it.
 */
const ANCHOR_TABS: Record<string, TabId | ((tabs: ReadonlyArray<TabId>) => TabId)> = {
  'your-tools-heading': 'overview',
  'your-tools-help': 'overview',
  attention: 'overview',
  profile: 'profile',
  email: 'profile',
  firstName: 'profile',
  lastName: 'profile',
  fullName: 'profile',
  emailChangePassword: 'profile',
  membership: 'membership',
  registrations: 'registrations',
  family: (tabs) => (tabs.includes('family') ? 'family' : 'profile'),
  'child-name': (tabs) => (tabs.includes('family') ? 'family' : 'profile'),
  security: 'security',
  currentPassword: 'security',
  newPassword: 'security',
  confirmNewPassword: 'security',
  support: 'support',
  'region-clubs': 'region',
  'board-photo-heading': 'board',
  'board-entry-prompt-heading': 'board',
  'newsletter-card-heading': (tabs) => (tabs.includes('mail') ? 'mail' : tabs.includes('admin') ? 'admin' : 'board'),
}

/** The tab a "#" part of the address is on, or null for a part the page does not know. */
export function tabForAnchor(anchor: string, tabs: ReadonlyArray<TabId>): TabId | null {
  const name = decodeURIComponent(anchor.replace(/^#/, ''))
  if (!Object.prototype.hasOwnProperty.call(ANCHOR_TABS, name)) return null
  const found = ANCHOR_TABS[name]
  return typeof found === 'function' ? found(tabs) : found
}

/**
 * The tab an address opens. A known "#" part wins, so the anchors in links
 * and emails sent before the tabs still open the tab their part is on; then
 * ?tab=; then Overview. A tab the person does not have opens Overview.
 */
export function tabFromAddress(search: string, hash: string, tabs: ReadonlyArray<TabId>): TabId {
  const byAnchor = hash ? tabForAnchor(hash, tabs) : null
  if (byAnchor && tabs.includes(byAnchor)) return byAnchor
  const asked = new URLSearchParams(search).get(TAB_PARAM)
  if (isTabId(asked) && tabs.includes(asked)) return asked
  return 'overview'
}

/**
 * The address's query for a tab: every other parameter kept (such as
 * ?family=setup), the tab named, and Overview named by no tab at all.
 */
export function searchForTab(search: string, id: TabId): string {
  const params = new URLSearchParams(search)
  if (id === 'overview') params.delete(TAB_PARAM)
  else params.set(TAB_PARAM, id)
  const text = params.toString()
  return text ? `?${text}` : ''
}

/** Something waiting for the person, on a tab. */
export interface AttentionItem {
  /** Stable and unique: a key, and a test's handle. */
  readonly id: string
  /** The tab it is on. */
  readonly tab: TabId
  /** How many, or null when it is one thing with no number to give. */
  readonly count: number | null
  /** What waits, in plain words. */
  readonly words: string
  /** Where to act on it, when that is another page; otherwise its tab. */
  readonly href?: string
}

/** What the waiting list is drawn from: the person's own facts and the counts the page asked for. */
export interface AttentionFacts {
  readonly tabs: ReadonlyArray<TabId>
  readonly membershipStatus: string | null
  readonly membershipExpiry: string | null
  readonly uscfId: string | null
  readonly uscfExpiration: string | null
  /** Support tickets the LCA team has answered, which wait on the person. */
  readonly ticketsAnswered: number
  /** Clubs' requests to announce an event, not yet taken up, and the tab that holds the newsletter card. */
  readonly announceRequests: number | null
  readonly announceTab: TabId | null
  readonly announceHref: string
  /** Suggest a club, Start a club and Ask to be its named rep rows waiting for review, from My region's answer. */
  readonly clubRequests: number | null
  /** Events waiting in LCA review, from My region's answer. */
  readonly eventsInReview: number | null
  /** The tab those two are on: Admin for an LCA admin, My region for a regional rep. */
  readonly reviewTab: TabId | null
  /** Addresses mail no longer goes to, from the Not delivered list. */
  readonly notDelivered: number | null
  readonly notDeliveredTab: TabId | null
}

/** How many days LCA membership counts as ending soon: the same 45 days as US Chess's "Expiring soon". */
export const MEMBERSHIP_SOON_DAYS = 45

/** Whether an active LCA membership ends within MEMBERSHIP_SOON_DAYS of `now`, its last day read whole. */
export function membershipEndingSoon(status: string | null, expiry: string | null, now: Date = new Date()): boolean {
  if (status !== 'active' || !expiry) return false
  const end = new Date(`${expiry.slice(0, 10)}T23:59:59`)
  if (Number.isNaN(end.getTime())) return false
  return end >= now && end.getTime() - now.getTime() < MEMBERSHIP_SOON_DAYS * 86_400_000
}

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n.toLocaleString('en-US')} ${many}`)

/** Everything waiting for the person, in the order of their tabs; a count of none is left out. */
export function attentionItems(facts: AttentionFacts, now: Date = new Date()): AttentionItem[] {
  const items: AttentionItem[] = []
  const has = (tab: TabId | null): tab is TabId => !!tab && facts.tabs.includes(tab)
  const some = (n: number | null): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0

  if (has(facts.reviewTab) && some(facts.clubRequests)) {
    items.push({
      id: 'club-requests', tab: facts.reviewTab, count: facts.clubRequests, href: '/workspace/region',
      words: `${plural(facts.clubRequests, 'club request', 'club requests')} waiting for review`,
    })
  }
  if (has(facts.reviewTab) && some(facts.eventsInReview)) {
    items.push({
      id: 'events-in-review', tab: facts.reviewTab, count: facts.eventsInReview, href: '/workspace/region',
      words: `${plural(facts.eventsInReview, 'region event', 'region events')} waiting for approval`,
    })
  }
  if (has(facts.announceTab) && some(facts.announceRequests)) {
    items.push({
      id: 'announce-requests', tab: facts.announceTab, count: facts.announceRequests, href: facts.announceHref,
      words: `${plural(facts.announceRequests, 'request', 'requests')} to announce an event waiting`,
    })
  }
  if (has(facts.notDeliveredTab) && some(facts.notDelivered)) {
    items.push({
      id: 'not-delivered', tab: facts.notDeliveredTab, count: facts.notDelivered, href: '/admin/email',
      words: `${plural(facts.notDelivered, 'address', 'addresses')} on the Not delivered list`,
    })
  }

  if (facts.membershipStatus === 'expired') {
    items.push({ id: 'membership-expired', tab: 'membership', count: null, words: 'Your LCA membership has ended' })
  } else if (membershipEndingSoon(facts.membershipStatus, facts.membershipExpiry, now)) {
    items.push({
      id: 'membership-soon', tab: 'membership', count: null,
      words: `Your LCA membership ends ${formatDate(facts.membershipExpiry!, { year: true })}`,
    })
  }
  const usChess = usChessState(facts.uscfId, facts.uscfExpiration, now)
  if (usChess === 'expired') {
    items.push({ id: 'uschess-expired', tab: 'membership', count: null, words: 'Your US Chess membership has ended' })
  } else if (usChess === 'soon') {
    items.push({
      id: 'uschess-soon', tab: 'membership', count: null,
      words: `Your US Chess membership ends ${formatDate(facts.uscfExpiration!, { year: true })}`,
    })
  }

  if (some(facts.ticketsAnswered)) {
    items.push({
      id: 'tickets-answered', tab: 'support', count: facts.ticketsAnswered,
      words: `${plural(facts.ticketsAnswered, 'support ticket', 'support tickets')} answered and waiting on you`,
    })
  }

  const order = (tab: TabId) => facts.tabs.indexOf(tab)
  return items.map((item, i) => ({ item, i })).sort((a, b) => order(a.item.tab) - order(b.item.tab) || a.i - b.i).map(({ item }) => item)
}

/** What a tab's count or dot says: the sum of its items, or a dot when none of them has a number. */
export interface TabWaiting {
  readonly count: number | null
  readonly words: string
}

/** A tab with its name and what waits on it. */
export interface DashboardTab {
  readonly id: TabId
  readonly label: string
  readonly waiting: TabWaiting | null
}

/** Each tab with what waits on it, from the waiting list. Overview, which lists them all, shows none of its own. */
export function tabsWithWaiting(tabs: ReadonlyArray<TabId>, items: ReadonlyArray<AttentionItem>): DashboardTab[] {
  return tabs.map((id) => {
    const mine = items.filter((item) => item.tab === id)
    if (id === 'overview' || mine.length === 0) return { id, label: TAB_LABELS[id], waiting: null }
    const counted = mine.every((item) => item.count !== null)
    const count = counted ? mine.reduce((sum, item) => sum + (item.count ?? 0), 0) : null
    return { id, label: TAB_LABELS[id], waiting: { count, words: mine.map((item) => item.words).join('; ') } }
  })
}

/** The tab to open for a key press on the tab at `index`, or null for a key the list does not use. */
export function tabForKey(key: string, index: number, count: number): number | null {
  if (count <= 0) return null
  switch (key) {
    case 'ArrowRight':
      return (index + 1) % count
    case 'ArrowLeft':
      return (index - 1 + count) % count
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}
