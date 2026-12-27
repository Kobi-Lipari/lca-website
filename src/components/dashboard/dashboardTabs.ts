// src/components/dashboard/dashboardTabs.ts
//
// The tabs of My LCA while dashboardTabs is on: which tabs a person has and
// in what order, which tab an address opens, and what waits on each tab.
// Plain data, so the rules can be tested without drawing the page.
//
// Since decision 112 there are at most four: Overview, one tab for all the
// person's roles with a part for each, Profile, and Security & support. The
// tabs of before (?tab=membership, ?tab=region and the rest) open the tab
// that now holds what they held, at its place.
//
// Every role check here is one the code already makes for the same block on
// the long page (src/pages/DashboardPage.tsx) or for the same link in the
// navigation bar (src/components/layout/Navbar.tsx); a tab only gathers what
// the person was already shown. No tab lets anyone in anywhere: each page a
// tab links to keeps its own guard, and the server its own checks.
import { WORKSPACE_ROLES, canAccessAdmin, type MemberRole } from '@/areas/admin/roles'

/**
 * Every tab My LCA can have, in the order they are drawn (decision 112):
 * Overview, one tab for the person's roles, Profile, and Security & support.
 */
export const TAB_ORDER = ['overview', 'roles', 'profile', 'security'] as const

export type TabId = (typeof TAB_ORDER)[number]

/** The parts of the roles tab, one per role the person holds, in the order they are drawn. */
export const ROLE_SECTIONS = ['admin', 'board', 'region', 'tournaments', 'club', 'mail'] as const

export type RoleSection = (typeof ROLE_SECTIONS)[number]

/** Each tab's name. The roles tab is named for its one role when there is only one (see tabLabel). */
export const TAB_LABELS: Record<TabId, string> = {
  overview: 'Overview',
  roles: 'My roles',
  profile: 'Profile',
  security: 'Security & support',
}

/** Each role's name, the heading of its part of the roles tab. */
export const ROLE_SECTION_LABELS: Record<RoleSection, string> = {
  admin: 'Admin',
  board: 'Board',
  region: 'My region',
  tournaments: 'Tournaments',
  club: 'My club',
  mail: 'Mail',
}

/** The query parameter that names the open tab: /dashboard?tab=profile. */
export const TAB_PARAM = 'tab'

/** The id of a tab's button, which its panel is labelled by. */
export const tabIdFor = (id: TabId) => `dashboard-tab-${id}`

/** The id of a tab's panel, which its button controls. */
export const panelIdFor = (id: TabId) => `dashboard-panel-${id}`

/** The id of a role's part of the roles tab, which a link's "#" can point at. */
export const roleSectionId = (section: RoleSection) => `role-${section}`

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
}

/**
 * The parts of the roles tab that are the person's, in order, by the checks the long page uses:
 * - Admin: whoever the Admin panel opens for (canAccessAdmin), as the tools card's Admin panel button.
 * - Board: an LCA officer, or a holder of any seat, officer or regional: the Board photo box's own rule.
 * - My region: the clubs in your region card's rule, a regional seat's clubs for anyone but an LCA admin.
 * - Tournaments: the tools card's Manage buttons and its tournament director heading, never an LCA admin's.
 * - My club: the tools card's Edit club page, a club rep with a club.
 * - Mail: the Media manager seat's holder.
 */
export function roleTabs(holder: TabsHolder): RoleSection[] {
  const { role } = holder
  const sections: RoleSection[] = []
  if (canAccessAdmin(role)) sections.push('admin')
  if (role === 'lca_officer' || holder.seats > 0) sections.push('board')
  if (role !== 'lca_admin' && holder.managedClubs > 0) sections.push('region')
  if (role !== 'lca_admin' && (role === 'tournament_director' || holder.directedTournaments > 0)) sections.push('tournaments')
  if (role === 'club_rep' && !!holder.clubId) sections.push('club')
  if (holder.mediaManager) sections.push('mail')
  return sections
}

/** The person's tabs, in order: Overview, the roles tab for someone with a role, Profile, and Security & support. */
export function dashboardTabs(holder: TabsHolder): TabId[] {
  return roleTabs(holder).length > 0 ? ['overview', 'roles', 'profile', 'security'] : ['overview', 'profile', 'security']
}

/** A tab's name: the roles tab is named for its role when there is one, and "My roles" for two or more. */
export function tabLabel(id: TabId, sections: ReadonlyArray<RoleSection>): string {
  if (id === 'roles' && sections.length === 1) return ROLE_SECTION_LABELS[sections[0]]
  return TAB_LABELS[id]
}

/**
 * Whether the tools card of the long page still has a place on Overview: for
 * someone it offers a link to (an LCA auditor's workspace, say) whose role has
 * no part of the roles tab to hold it.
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
 * The tabs My LCA had before decision 112, and where each is now: the tab
 * that holds what it held, and the part of the page to go to. Links and
 * emails sent before keep working.
 */
export const OLD_TABS: Readonly<Record<string, { readonly tab: TabId; readonly anchor: string }>> = {
  admin: { tab: 'roles', anchor: roleSectionId('admin') },
  board: { tab: 'roles', anchor: roleSectionId('board') },
  region: { tab: 'roles', anchor: roleSectionId('region') },
  tournaments: { tab: 'roles', anchor: roleSectionId('tournaments') },
  club: { tab: 'roles', anchor: roleSectionId('club') },
  mail: { tab: 'roles', anchor: roleSectionId('mail') },
  membership: { tab: 'overview', anchor: 'membership' },
  registrations: { tab: 'overview', anchor: 'registrations' },
  family: { tab: 'profile', anchor: 'family' },
  support: { tab: 'security', anchor: 'support' },
}

/** The parts of the page an address can point at with "#", and the tab each is on. */
export const ANCHOR_TABS: Record<string, TabId> = {
  'your-tools-heading': 'overview',
  'your-tools-help': 'overview',
  attention: 'overview',
  membership: 'overview',
  registrations: 'overview',
  profile: 'profile',
  email: 'profile',
  firstName: 'profile',
  lastName: 'profile',
  fullName: 'profile',
  emailChangePassword: 'profile',
  family: 'profile',
  'child-name': 'profile',
  security: 'security',
  currentPassword: 'security',
  newPassword: 'security',
  confirmNewPassword: 'security',
  support: 'security',
  'region-clubs': 'roles',
  'board-photo-heading': 'roles',
  'board-entry-prompt-heading': 'roles',
  'newsletter-card-heading': 'roles',
  ...Object.fromEntries(ROLE_SECTIONS.map((section) => [roleSectionId(section), 'roles' as const])),
}

/** The tab a "#" part of the address is on, or null for a part the page does not know. */
export function tabForAnchor(anchor: string): TabId | null {
  const name = decodeURIComponent(anchor.replace(/^#/, ''))
  if (!Object.prototype.hasOwnProperty.call(ANCHOR_TABS, name)) return null
  return ANCHOR_TABS[name]
}

/**
 * The tab an address opens. A known "#" part wins, so the anchors in links
 * and emails sent before the tabs still open the tab their part is on; then
 * ?tab=, a tab of today or one of before (OLD_TABS); then Overview. A tab the
 * person does not have opens Overview.
 */
export function tabFromAddress(search: string, hash: string, tabs: ReadonlyArray<TabId>): TabId {
  const byAnchor = hash ? tabForAnchor(hash) : null
  if (byAnchor && tabs.includes(byAnchor)) return byAnchor
  const asked = new URLSearchParams(search).get(TAB_PARAM)
  if (isTabId(asked) && tabs.includes(asked)) return asked
  const old = asked && Object.prototype.hasOwnProperty.call(OLD_TABS, asked) ? OLD_TABS[asked] : null
  if (old && tabs.includes(old.tab)) return old.tab
  return 'overview'
}

/** The part of the page an address goes to once it is drawn: its "#" part, or the part an old ?tab= named; null for none. */
export function anchorFromAddress(search: string, hash: string): string | null {
  if (hash && hash !== '#') return decodeURIComponent(hash.replace(/^#/, ''))
  const asked = new URLSearchParams(search).get(TAB_PARAM)
  if (asked && !isTabId(asked) && Object.prototype.hasOwnProperty.call(OLD_TABS, asked)) return OLD_TABS[asked].anchor
  return null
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
  /** The role's part of the roles tab it is in, for an item on that tab. */
  readonly section?: RoleSection
  /** How many, or null when it is one thing with no number to give. */
  readonly count: number | null
  /** What waits, in plain words. */
  readonly words: string
  /** Where to act on it, when that is another page; otherwise its tab, at its role's part for one on the roles tab. */
  readonly href?: string
}

/** What the waiting list is drawn from: the person's own facts and the counts the page asked for. */
export interface AttentionFacts {
  /** The parts of the roles tab the person has. */
  readonly sections: ReadonlyArray<RoleSection>
  /** Support tickets the LCA team has answered, which wait on the person. */
  readonly ticketsAnswered: number
  /** Clubs' requests to announce an event, not yet taken up, and the role's part that holds the newsletter card. */
  readonly announceRequests: number | null
  readonly announceSection: RoleSection | null
  readonly announceHref: string
  /** Suggest a club, Start a club and Ask to be its named rep rows waiting for review, from My region's answer. */
  readonly clubRequests: number | null
  /** Events waiting in LCA review, from My region's answer. */
  readonly eventsInReview: number | null
  /** The part those two are in: Admin for an LCA admin, My region for a regional rep. */
  readonly reviewSection: RoleSection | null
  /** Addresses mail no longer goes to, from the Not delivered list. */
  readonly notDelivered: number | null
  readonly notDeliveredSection: RoleSection | null
  /** How many items Needs attention holds, for who has the Admin panel. */
  readonly needsAttention?: number | null
}

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n.toLocaleString('en-US')} ${many}`)

/**
 * Everything waiting for the person, in the order of their tabs and of the
 * roles tab's parts; a count of none is left out. Membership is not on the
 * list: Overview's membership card, right under it, says where it stands.
 */
export function attentionItems(facts: AttentionFacts): AttentionItem[] {
  const items: AttentionItem[] = []
  const has = (section: RoleSection | null): section is RoleSection => !!section && facts.sections.includes(section)
  const some = (n: number | null): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0

  if (has(facts.reviewSection) && some(facts.clubRequests)) {
    items.push({
      id: 'club-requests', tab: 'roles', section: facts.reviewSection, count: facts.clubRequests, href: '/workspace/region',
      words: `${plural(facts.clubRequests, 'club request', 'club requests')} waiting for review`,
    })
  }
  // Only an LCA admin approves an event, so it waits on nobody else (RegionTabHead says it is waiting on LCA).
  if (facts.reviewSection === 'admin' && has(facts.reviewSection) && some(facts.eventsInReview)) {
    items.push({
      id: 'events-in-review', tab: 'roles', section: facts.reviewSection, count: facts.eventsInReview, href: '/workspace/region',
      words: `${plural(facts.eventsInReview, 'region event', 'region events')} waiting for approval`,
    })
  }
  if (has(facts.announceSection) && some(facts.announceRequests)) {
    items.push({
      id: 'announce-requests', tab: 'roles', section: facts.announceSection, count: facts.announceRequests, href: facts.announceHref,
      words: `${plural(facts.announceRequests, 'request', 'requests')} to announce an event waiting`,
    })
  }
  if (has(facts.notDeliveredSection) && some(facts.notDelivered)) {
    items.push({
      id: 'not-delivered', tab: 'roles', section: facts.notDeliveredSection, count: facts.notDelivered, href: '/admin/email',
      words: `${plural(facts.notDelivered, 'address', 'addresses')} on the Not delivered list`,
    })
  }

  // No count of its own for the tab's number: its items can be the same ones the rows above count.
  const needs = facts.needsAttention ?? null
  if (has('admin') && some(needs)) {
    items.push({ id: 'needs-attention', tab: 'roles', section: 'admin', count: null, href: '/admin/needs-attention', words: `${plural(needs, 'item', 'items')} in Needs attention` })
  }

  if (some(facts.ticketsAnswered)) {
    items.push({
      id: 'tickets-answered', tab: 'security', count: facts.ticketsAnswered,
      words: `${plural(facts.ticketsAnswered, 'support ticket', 'support tickets')} answered and waiting on you`,
    })
  }

  const order = (item: AttentionItem) =>
    TAB_ORDER.indexOf(item.tab) * 10 + (item.section ? ROLE_SECTIONS.indexOf(item.section) : 0)
  return items.map((item, i) => ({ item, i })).sort((a, b) => order(a.item) - order(b.item) || a.i - b.i).map(({ item }) => item)
}

/**
 * Where an item is, in words: its tab, and on the roles tab the role's part
 * as well, unless the tab is already named for that one role.
 */
export function placeOf(item: AttentionItem, rolesLabel: string): string {
  if (item.tab !== 'roles' || !item.section) return `${TAB_LABELS[item.tab]} tab`
  const role = ROLE_SECTION_LABELS[item.section]
  return role === rolesLabel ? `${role} tab` : `${rolesLabel} tab, ${role}`
}

/** Where an item with no page of its own links to: its tab, at its role's part for one on the roles tab. */
export function itemAddress(item: AttentionItem, search: string): { search: string; hash: string } {
  return { search: searchForTab(search, item.tab), hash: item.section ? `#${roleSectionId(item.section)}` : '' }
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

/** Each tab with its name and what waits on it, from the waiting list. Overview, which lists them all, shows none of its own. */
export function tabsWithWaiting(tabs: ReadonlyArray<TabId>, items: ReadonlyArray<AttentionItem>, sections: ReadonlyArray<RoleSection> = []): DashboardTab[] {
  return tabs.map((id) => {
    const label = tabLabel(id, sections)
    const mine = items.filter((item) => item.tab === id)
    if (id === 'overview' || mine.length === 0) return { id, label, waiting: null }
    const counted = mine.every((item) => item.count !== null)
    const count = counted ? mine.reduce((sum, item) => sum + (item.count ?? 0), 0) : null
    return { id, label, waiting: { count, words: mine.map((item) => item.words).join('; ') } }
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
