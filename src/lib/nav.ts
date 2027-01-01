// src/lib/nav.ts
//
// The navigation model: one entry for every place the site's header, About
// menu, My LCA menu, phone sheet and tabs, footer, trust line and search
// link to, each with its one label, and the lists those parts are built
// from. A list names its entries by id, so a label can only come from its
// entry and no page is ever called two things (the decided board
// Nav-IA-Final, section F).
//
// Nothing here draws anything. The page frame reads the chrome's condition
// (src/App.tsx), and the new header in its desktop and tablet forms, the
// phone's app bar, the About and My LCA menus and the Menu sheet read the
// sections, the rows and the utilities (src/components/layout); the phone's
// dock and its tab bar read the tabs, the current tab and the pages that
// hide the tab bar; and the new footer reads the rest: its columns, the
// buttons beside its logo and the links of its trust line.
// Everything that depends on a switch takes the switches as its last
// argument, which defaults to FEATURES, so a test can try any combination.
// Icons are names, not components, so the model stays plain data; the part
// that draws a tab or a tile of the sheet maps the name to its icon.
import { FEATURES, type FeatureName, type Features } from '@/lib/features'
import { WORKSPACE_ROLES, canAccessAdmin, isViewOnlyAdmin, type MemberRole } from '@/areas/admin/roles'
import type { Region } from '@/lib/regions'
import { PAGES } from '@/lib/pageNames'

// The chrome's one condition

/**
 * Everything newNav turns on shows only when newLook is on as well. The new
 * chrome is drawn in the new look's colours, dark mode and focus rings, which
 * exist only under newLook; without it the gold ink is brand gold, which would
 * be gold words on the light menus. With newNav on and newLook off the site
 * keeps today's header and footer.
 */
export function chromeOn(features: Features = FEATURES): boolean {
  return features.newNav && features.newLook
}

/** The Search button, its panel and /search: siteSearch, inside the chrome. */
export function searchOn(features: Features = FEATURES): boolean {
  return chromeOn(features) && features.siteSearch
}

/** The personal event strip, the phone's event bar and its banner: eventStrip, inside the chrome. */
export function eventStripOn(features: Features = FEATURES): boolean {
  return chromeOn(features) && features.eventStrip
}

/**
 * The strip's round states: eventStripLive, inside the chrome and only with
 * the strip itself on, since without the strip there is nothing to show a
 * round in.
 */
export function eventStripLiveOn(features: Features = FEATURES): boolean {
  return eventStripOn(features) && features.eventStripLive
}

/** The public Live tag on Tournaments: liveMarker, inside the chrome. */
export function liveMarkerOn(features: Features = FEATURES): boolean {
  return chromeOn(features) && features.liveMarker
}

/**
 * A switch as the model reads it: the four that draw inside the chrome count
 * only while their gate above is open, and the Records page only with the About
 * page's tabs; every other switch is read as written.
 */
export function switchOn(name: FeatureName, features: Features = FEATURES): boolean {
  switch (name) {
    case 'siteSearch':
      return searchOn(features)
    case 'eventStrip':
      return eventStripOn(features)
    case 'eventStripLive':
      return eventStripLiveOn(features)
    case 'liveMarker':
      return liveMarkerOn(features)
    // The Records page is one of the About page's tabs, so it waits for them.
    case 'recordsPage':
      return features.newAbout && features.recordsPage
    default:
      return features[name]
  }
}

// Entries

/**
 * What kind of place an entry is:
 *
 * - page: a page anyone can open, which search can find
 * - account: a page for someone signed in (My LCA and the rows of its menu)
 * - menu: a section with no page of its own (About opens a menu)
 * - action: a button in the bar or the sheet (Log in, Join LCA, Renew,
 *   Donate, Search, Log out)
 * - control: something on the page itself (the Menu tab, the theme switch,
 *   hiding the event bar)
 * - facebook: LCA's Facebook page, which opens in a new tab
 * - instagram: LCA's Instagram account, which opens in a new tab
 * - email: LCA's email address, as a mail link
 */
export type NavKind = 'page' | 'account' | 'menu' | 'action' | 'control' | 'facebook' | 'instagram' | 'email'

/** What an entry does when it has no address of its own. */
export type NavAction = 'donate-dialog' | 'sign-out' | 'open-sheet' | 'appearance' | 'hide-event-bar'

/** The name of a tab's or a sheet tile's icon; the part that draws it maps the name to the icon. */
export type NavIcon = 'trophy' | 'users' | 'user' | 'menu' | 'graduation-cap' | 'newspaper' | 'id-card' | 'landmark' | 'house'

interface EntryDef {
  readonly label: string
  readonly kind: NavKind
  /** Where it goes today, if it goes anywhere. */
  readonly href?: string
  /** Where it goes instead once a switch is on. */
  /** Where the entry goes once `when` is on, unless the switch named by `unless` is on too. */
  readonly moves?: { readonly when: FeatureName; readonly href: string; readonly unless?: FeatureName }
  /** The switch it waits for; an entry without one is live today. */
  readonly liveWith?: FeatureName
  /** The switch that retires it: the volunteer rail takes the role rows out of the menu. */
  readonly goneWith?: FeatureName
  /** What it does while it has no address. */
  readonly does?: NavAction
}

/** The association's Facebook page, as today's header and footer link it. */
export const FACEBOOK_URL = 'https://www.facebook.com/LouisianaChessAssociation'

/** The association's Instagram account, linked beside the Facebook page while the instagram switch is on. */
export const INSTAGRAM_URL = 'https://www.instagram.com/chesslouisiana/'

/** The association's email address, as the contact page gives it. */
export const LCA_EMAIL = 'info@louisianachess.org'

const ENTRIES = {
  // The phone's Home tab (tabBarHome): the site's front page, never a section and never a search result.
  home: { label: PAGES.home.name, kind: 'page', href: '/', liveWith: 'tabBarHome' },

  // The six sections. About is a menu with no page of its own.
  tournaments: { label: PAGES.tournaments.name, kind: 'page', href: '/tournaments' },
  clubs: { label: PAGES.clubs.name, kind: 'page', href: '/clubs' },
  scholastic: { label: PAGES.scholastic.name, kind: 'page', href: '/scholastic' },
  news: { label: PAGES.news.name, kind: 'page', href: '/news' },
  membership: { label: PAGES.membership.name, kind: 'page', href: '/membership' },
  about: { label: 'About', kind: 'menu' },

  // Under Tournaments. This weekend and Calendar wait for the new Tournaments
  // page, and Results for the results index.
  scanner: { label: PAGES.scanner.name, kind: 'page', href: '/scanner' },
  thisWeekend: { label: 'This weekend', kind: 'page', href: '/tournaments?when=weekend', liveWith: 'newTournaments' },
  // The public page on how to get an event listed. Linked from the new homepage's doors and side card only.
  runTournament: { label: PAGES.runTournament.name, kind: 'page', href: '/run-a-tournament' },
  calendar: { label: 'Calendar', kind: 'page', href: '/tournaments?view=calendar', liveWith: 'newTournaments' },
  results: { label: 'Results', kind: 'page', href: '/results', liveWith: 'newNews' },

  // Under Clubs. No address is set for Suggest a club yet; /clubs/suggest is
  // this model's choice until the new clubs pages give it one.
  clubMap: { label: 'Club map', kind: 'page', href: '/clubs#map' },
  listClub: { label: 'List or update your club', kind: 'page', href: '/contact?subject=club' },
  suggestClub: { label: 'Suggest a club', kind: 'page', href: '/clubs/suggest', liveWith: 'newClubs' },

  // The More menu's rows (decision 121). Governance is the one row for the
  // governance pages: it opens Board and regions, and the governance page's own
  // side navigation holds the rest. Board and regions, Bylaws and rules and
  // Minutes open the About page's tabs once newAbout is on, and State
  // champions its champions tab once newNews is on; until then each opens
  // today's page.
  aboutLca: { label: PAGES.about.name, kind: 'page', href: '/about' },
  history: { label: PAGES.history.name, kind: 'page', href: '/history' },
  governance: { label: 'Governance', kind: 'page', href: '/governance/board', moves: { when: 'newAbout', href: '/about/board' } },
  boardRegions: { label: PAGES.board.name, kind: 'page', href: '/governance/board', moves: { when: 'newAbout', href: '/about/board' } },
  bylawsRules: { label: PAGES.bylaws.name, kind: 'page', href: '/governance/bylaws', moves: { when: 'newAbout', href: '/about/bylaws' } },
  // With recordsPage on, Records takes the place of Minutes everywhere Minutes was.
  records: { label: PAGES.records.name, kind: 'page', href: PAGES.records.path, liveWith: 'recordsPage' },
  minutes: { label: PAGES.minutes.name, kind: 'page', href: '/governance/minutes', goneWith: 'recordsPage', moves: { when: 'newAbout', href: '/about/minutes' } },
  annualMeeting: { label: PAGES.annualMeeting.name, kind: 'page', href: '/meeting' },
  // With championsPage on the page is at its own address again, whatever newNews says.
  stateChampions: { label: PAGES.champions.name, kind: 'page', href: '/champions', moves: { when: 'newNews', href: '/about/champions', unless: 'championsPage' } },
  contact: { label: PAGES.contact.name, kind: 'page', href: '/contact' },
  facebook: { label: 'LCA on Facebook ↗', kind: 'facebook', href: FACEBOOK_URL },
  instagram: { label: 'LCA on Instagram ↗', kind: 'instagram', href: INSTAGRAM_URL, liveWith: 'instagram' },

  // The footer's Help and contact column, beside Contact.
  email: { label: LCA_EMAIL, kind: 'email', href: `mailto:${LCA_EMAIL}` },
  membershipHelp: { label: 'Membership help', kind: 'page', href: '/contact?subject=membership' },
  websiteHelp: { label: PAGES.support.name, kind: 'page', href: '/support' },
  // A page of chess words in plain English, linked from the footer.
  glossary: { label: 'Glossary', kind: 'page', href: '/glossary' },
  // The page for people and businesses who want to sponsor, linked from the footer and the Website help page while becomeSponsor is on.
  becomeSponsor: { label: PAGES.sponsor.name, kind: 'page', href: '/sponsor', liveWith: 'becomeSponsor' },

  // The utilities and the account. Donate, which the desktop More menu's
  // Support LCA group and the Menu sheet's More card hold, never the bar
  // (decision 68), opens today's donation dialog until the Give page exists
  // behind newMembership, then /give.
  search: { label: PAGES.search.name, kind: 'action', href: '/search', liveWith: 'siteSearch' },
  donate: { label: 'Donate', kind: 'action', does: 'donate-dialog', moves: { when: 'newMembership', href: '/give' } },
  logIn: { label: 'Log in', kind: 'action', href: '/login' },
  joinLca: { label: 'Join LCA', kind: 'action', href: '/membership' },
  renew: { label: 'Renew', kind: 'action', href: '/membership', moves: { when: 'joinPath', href: '/renew' } },

  // The My LCA menu. The card has no page of its own: it opens the Membership
  // part of My LCA, /dashboard?tab=membership (decision 126; /dashboard/you
  // was a first choice and never had a route). The three
  // role rows are today's More menu links, kept until the volunteer rail.
  // My registrations is the Menu sheet's second quick button for someone
  // signed in (decision 118): the registrations on My LCA's Overview.
  myLca: { label: 'My LCA', kind: 'account', href: '/dashboard' },
  myRegistrations: { label: 'My registrations', kind: 'account', href: '/dashboard#registrations' },
  // With dashboardTabs on, Family and My region's clubs open their own tabs of My LCA.
  family: { label: 'Family', kind: 'account', href: '/dashboard', moves: { when: 'dashboardTabs', href: '/dashboard?tab=profile#family' } },
  membershipCard: { label: 'Membership card', kind: 'account', href: '/dashboard?tab=membership', liveWith: 'newMembership' },
  workspace: { label: 'Workspace', kind: 'account', href: '/workspace', goneWith: 'myLcaRail' },
  boardInbox: { label: 'Board inbox', kind: 'account', href: '/board/inbox', goneWith: 'myLcaRail' },
  myRegionClubs: { label: 'My region’s clubs', kind: 'account', href: '/dashboard', goneWith: 'myLcaRail', moves: { when: 'dashboardTabs', href: '/dashboard?tab=roles#region-clubs' } },
  admin: { label: 'Admin', kind: 'account', href: '/admin' },
  adminViewOnly: { label: 'Admin (view only)', kind: 'account', href: '/admin' },
  logOut: { label: 'Log out', kind: 'action', does: 'sign-out' },

  // Controls of the phone's tabs and sheet.
  menu: { label: 'Menu', kind: 'control', does: 'open-sheet' },
  appearance: { label: 'Appearance', kind: 'control', does: 'appearance' },
  hideEventBar: { label: 'Hide event bar until the next update', kind: 'control', does: 'hide-event-bar', liveWith: 'eventStrip' },
} as const satisfies Record<string, EntryDef>

/** The id of one entry. */
export type NavId = keyof typeof ENTRIES

/** Every entry's id, in the order the model lists them. */
export const NAV_IDS = Object.keys(ENTRIES) as NavId[]

/** One entry as it stands with a given set of switches. */
export interface NavEntry {
  readonly id: NavId
  /** Its one label, the same wherever it appears. */
  readonly label: string
  readonly kind: NavKind
  /** Where it goes with these switches, or null when it does something instead. */
  readonly href: string | null
  /** What it does when it has no address. */
  readonly does: NavAction | null
  /** It leaves the site's pages: the Facebook page, the Instagram account and the email address. */
  readonly leavesSite: boolean
  /** It opens in a new tab: the Facebook page and the Instagram account. */
  readonly newTab: boolean
  /** False while the switch it waits for is off, and once the switch that retires it is on. */
  readonly live: boolean
  /** The switch it waits for, if any. */
  readonly liveWith: FeatureName | null
  /** The switch that retires it, if any. */
  readonly goneWith: FeatureName | null
}

/** True when the entry is live with these switches. */
export function isLive(id: NavId, features: Features = FEATURES): boolean {
  const def: EntryDef = ENTRIES[id]
  if (def.liveWith && !switchOn(def.liveWith, features)) return false
  if (def.goneWith && switchOn(def.goneWith, features)) return false
  return true
}

/** The entry as it stands with these switches. */
export function navEntry(id: NavId, features: Features = FEATURES): NavEntry {
  const def: EntryDef = ENTRIES[id]
  const moved = def.moves && switchOn(def.moves.when, features) && !(def.moves.unless && switchOn(def.moves.unless, features))
  const href = moved ? def.moves!.href : (def.href ?? null)
  return {
    id,
    label: def.label,
    kind: def.kind,
    href,
    does: href === null ? (def.does ?? null) : null,
    leavesSite: def.kind === 'facebook' || def.kind === 'instagram' || def.kind === 'email',
    newTab: def.kind === 'facebook' || def.kind === 'instagram',
    live: isLive(id, features),
    liveWith: def.liveWith ?? null,
    goneWith: def.goneWith ?? null,
  }
}

/** The one label of an entry. */
export function navLabel(id: NavId): string {
  return ENTRIES[id].label
}

/** Every address the model opens with these switches: the address of each live entry, once. */
export function openedAddresses(features: Features = FEATURES): string[] {
  const out = new Set<string>()
  for (const id of NAV_IDS) {
    const entry = navEntry(id, features)
    if (entry.live && entry.href !== null) out.add(entry.href)
  }
  return [...out]
}

/**
 * Routes a switch needs beyond the addresses its rows open. The volunteer
 * rail takes Workspace, Board inbox and My region's clubs out of the menu,
 * and its Member lookup at /workspace/lookup is where that work goes.
 */
export const SWITCH_NEEDS: Partial<Record<FeatureName, readonly string[]>> = {
  myLcaRail: ['/workspace/lookup'],
}

// Sections

/** The six sections, in the order the header and the sheet show them. */
export const SECTIONS = ['tournaments', 'clubs', 'scholastic', 'news', 'membership', 'about'] as const

/** The id of one section, which is also the id of its entry. */
export type SectionId = (typeof SECTIONS)[number]

/**
 * The addresses each section owns, for aria-current and the sheet's "You
 * are here". Each page lives under one section; /support, /search, /login,
 * /dashboard and the pages for volunteers belong to none.
 */
export const SECTION_ROUTES: { readonly [S in SectionId]: readonly string[] } = {
  tournaments: ['/tournaments', '/scanner', '/results'],
  clubs: ['/clubs'],
  scholastic: ['/scholastic'],
  news: ['/news'],
  membership: ['/membership', '/donate', '/give'],
  about: ['/about', '/history', '/governance', '/champions', '/state-champions', '/meeting', '/contact'],
}

/** The line under each section's title on its tile in the sheet, and under the title of its second level (decision 118). */
export const SECTION_NOTES: { readonly [S in SectionId]: string } = {
  tournaments: 'Calendar, map and results',
  clubs: 'Find a club near you',
  scholastic: 'Kids and school chess',
  news: 'Stories and announcements',
  membership: 'Join, renew and benefits',
  about: 'Board, bylaws and minutes',
}

/** The icon of each section's tile in the sheet (decision 118), from the site's icon set. */
export const SECTION_ICONS: { readonly [S in SectionId]: NavIcon } = {
  tournaments: 'trophy',
  clubs: 'users',
  scholastic: 'graduation-cap',
  news: 'newspaper',
  membership: 'id-card',
  about: 'landmark',
}

/**
 * The entry whose label titles a section's tile and its second level: the
 * section itself, but About, a menu with no page of its own, which takes
 * About LCA, the label of the About page.
 */
const SECTION_TITLES: { readonly [S in SectionId]: NavId } = {
  tournaments: 'tournaments',
  clubs: 'clubs',
  scholastic: 'scholastic',
  news: 'news',
  membership: 'membership',
  about: 'aboutLca',
}

/** A section's title on its tile and its second level in the sheet: Tournaments, ..., About LCA. */
export function sectionTitle(section: SectionId): string {
  return navLabel(SECTION_TITLES[section])
}

/**
 * The desktop header's button for the About section's menu (decision 121):
 * the section is still About everywhere else (the phone's app bar, the
 * sheet), but its button in the row of sections reads More.
 */
export const MORE_LABEL = 'More'

/**
 * The words of the State champions link in the header's condensed bar: Champions, so the row of
 * sections fits its width and About's arrow stays clear of Search. The page, the footer and the menus
 * keep the entry's label, State champions.
 */
export const BAR_CHAMPIONS_LABEL = 'Champions'

/** The words beside the current section in the sheet and the current row of the More menu. */
export const YOU_ARE_HERE = 'You are here'

/**
 * True when the path is the address or under it. The path is compared in
 * small letters, as the router matches a route whatever its letters' case,
 * so /Clubs is under /clubs; every address here is written in small letters.
 * Today's header keeps its own rule.
 */
export function pathIsUnder(pathname: string, address: string): boolean {
  const path = pathname.toLowerCase()
  return path === address || path.startsWith(`${address}/`)
}

/** The section that owns a path, or null for a page outside the six. */
export function sectionFor(pathname: string): SectionId | null {
  return SECTIONS.find((id) => SECTION_ROUTES[id].some((address) => pathIsUnder(pathname, address))) ?? null
}

/** The header's six sections, in order. */
export function headerSections(): readonly SectionId[] {
  return SECTIONS
}

// The header's utilities

/** The slot after Log in or My LCA: Join LCA, Renew, or nothing. */
export type JoinSlot = 'joinLca' | 'renew' | null

/** What the bar knows about the visitor. */
export interface NavAccount {
  readonly signedIn: boolean
  /**
   * For someone signed in, whether the slot holds Join LCA, Renew or nothing;
   * who gets which is the header's to decide. Someone signed out always gets
   * Join LCA.
   */
  readonly joinSlot?: JoinSlot
}

/**
 * Donate, Log in or My LCA, and the join slot. From 1024 pixels up the
 * header's bar draws Log in or My LCA, then the join slot, but never Donate
 * (decision 68), which is the More menu's Support LCA group there instead;
 * the tablet header's row leaves Donate to its drawer, whose More card opens
 * with it, as the Menu sheet's does.
 */
export function headerUtilities(account: NavAccount): NavId[] {
  const slot: JoinSlot = account.signedIn ? (account.joinSlot ?? null) : 'joinLca'
  return ['donate', account.signedIn ? 'myLca' : 'logIn', ...(slot ? [slot] : [])]
}

// The More menu (the desktop header's About menu until decision 121)

/**
 * The More menu's page rows, in order: Governance is the one row for the
 * governance pages, since its tabs reach About LCA, Annual Meeting and State
 * Champions (decision 123). The sheet's About tile goes straight to
 * Governance (decision 125), so the sheet has no About level.
 */
export const ABOUT_ROWS = ['governance', 'history', 'contact'] as const satisfies readonly NavId[]

/** The More menu's footer row. */
export const ABOUT_FOOTER_ROW = 'facebook' satisfies NavId

/** The heading over the More menu's last group, LCA on Facebook and LCA on Instagram. */
export const ABOUT_FOOTER_TITLE = 'Follow LCA'

/** One group of the More menu's rows: under its heading, or at the menu's top with none. */
export interface AboutGroup {
  readonly title: string | null
  readonly rows: readonly NavId[]
}

/**
 * The More menu's groups (decision 123): Governance, Our history and Scoresheet
 * Scanner (decision 113) at the top under no heading, then Get in Touch (Contact,
 * Website Help), and Support LCA with Donate, which the header's bar does not
 * hold (decision 68), so the bar fits its window at any text size, and Become
 * a sponsor under it while becomeSponsor is on. The social
 * links follow as the last group, under ABOUT_FOOTER_TITLE. Governance is one
 * row that opens Board & Regions; the governance pages' own side tabs reach
 * About LCA, Annual Meeting and State Champions, so the menu does not repeat
 * them.
 */
export const ABOUT_GROUPS: readonly AboutGroup[] = [
  { title: null, rows: ['governance', 'history', 'scanner'] },
  { title: 'Get in Touch', rows: ['contact', 'websiteHelp'] },
  { title: 'Support LCA', rows: ['donate', 'becomeSponsor'] },
]

/**
 * The addresses a row counts as its own for the "You are here" mark: its own
 * address, but Governance, which is current on every page its side tabs
 * reach (decision 123): About LCA and its tabs, the governance pages, Annual
 * Meeting and State Champions, at the addresses they have with newAbout and
 * newNews on or off.
 */
export function rowAddresses(id: NavId, features: Features = FEATURES): string[] {
  const entry = navEntry(id, features)
  if (entry.href === null) return []
  if (id === 'governance') return ['/about', '/meeting', ...(features.newAbout ? [] : ['/governance']), ...(features.newNews ? [] : ['/champions'])]
  return [entry.href.split(/[?#]/)[0]]
}

/**
 * The More menu: its groups, each a list of live rows, rows those rows in
 * order, and LCA on Facebook below them. footerRows is what the menu draws
 * in its last group: LCA on Facebook, and LCA on Instagram under it while the
 * instagram switch is on.
 */
export function aboutMenu(features: Features = FEATURES): { groups: AboutGroup[]; rows: NavId[]; footer: NavId; footerRows: NavId[] } {
  const groups = ABOUT_GROUPS.map((group) => ({ title: group.title, rows: live(group.rows, features) })).filter((group) => group.rows.length > 0)
  return { groups, rows: groups.flatMap((group) => group.rows), footer: ABOUT_FOOTER_ROW, footerRows: live([ABOUT_FOOTER_ROW, 'instagram'], features) }
}

// The My LCA menu

/**
 * What the My LCA menu needs to know about the person, as plain data. The
 * site works these out from what it loads for the person: isBoardMember as
 * today's header has it (a current seat, an LCA admin, or a view-only admin),
 * the clubs a regional seat covers, the events the person directs, and
 * whether they look after children on a family account.
 */
export interface MyLcaPerson {
  readonly role: MemberRole
  readonly isBoardMember: boolean
  readonly managedClubs: number
  readonly directedEvents: number
  readonly hasChildren: boolean
}

/** One row of the My LCA menu. */
export interface MyLcaRow {
  readonly id: NavId
  readonly label: string
  /** Null for Log out, which signs the person out. */
  readonly href: string | null
  /** One of today's role rows (Workspace, Board inbox, My region's clubs), kept until the volunteer rail. */
  readonly roleRow: boolean
}

/** The Admin row a person holds: Admin for an LCA admin, view only for the officers and the president, or none. */
export function adminRowFor(role: MemberRole): 'admin' | 'adminViewOnly' | null {
  if (role === 'lca_admin') return 'admin'
  if (isViewOnlyAdmin(role)) return 'adminViewOnly'
  return null
}

/**
 * Today's role rows for a person, with the conditions today's header uses:
 * Workspace for someone who has no Admin and holds a workspace role or
 * directs an event; Board inbox for a board member; My region's clubs for
 * anyone but an LCA admin who manages a region's clubs.
 */
export function todaysRoleRows(person: MyLcaPerson): NavId[] {
  const rows: NavId[] = []
  if (!canAccessAdmin(person.role) && (WORKSPACE_ROLES.includes(person.role) || person.directedEvents > 0)) rows.push('workspace')
  if (person.isBoardMember) rows.push('boardInbox')
  if (person.role !== 'lca_admin' && person.managedClubs > 0) rows.push('myRegionClubs')
  return rows
}

/**
 * The rows of the My LCA menu, in order: My LCA; Family for a parent or
 * guardian; Membership card once the card exists; today's role rows until
 * the volunteer rail is on; the Admin row the person holds; Log out. The
 * to-do group and the event line join later. With mailOnePage on, the role
 * rows and the Admin row leave the menu: each is a row of Your tools on My
 * LCA itself.
 */
export function myLcaRows(person: MyLcaPerson, features: Features = FEATURES): MyLcaRow[] {
  const ids: NavId[] = ['myLca']
  if (person.hasChildren) ids.push('family')
  ids.push('membershipCard')
  if (!features.mailOnePage) {
    ids.push(...todaysRoleRows(person))
    const admin = adminRowFor(person.role)
    if (admin) ids.push(admin)
  }
  ids.push('logOut')
  const roleRows: readonly NavId[] = ['workspace', 'boardInbox', 'myRegionClubs']
  return ids
    .map((id) => navEntry(id, features))
    .filter((entry) => entry.live)
    .map((entry) => ({ id: entry.id, label: entry.label, href: entry.href, roleRow: roleRows.includes(entry.id) }))
}

// The phone's tabs

/** The id of one tab. */
export type TabId = 'home' | 'tournaments' | 'clubs' | 'scholastic' | 'account' | 'menu'

/** One tab of the phone's tab bar. */
export interface NavTab {
  readonly id: TabId
  /** The entry the tab is: its label and its address come from the entry. */
  readonly entry: NavId
  readonly icon: NavIcon
}

/**
 * The four tabs: the Tournaments and Clubs entries themselves, Log in or My
 * LCA (the same icon in the same place either way), and Menu, which keeps
 * its word while the sheet is open and shows as the current tab then; the
 * sheet's own close control is the one Close (decision 118).
 *
 * With tabBarHome on there are five: Home, Tournaments, Clubs, then
 * Scholastic for someone signed out and My LCA for someone signed in, and
 * Menu. Log in is then the top button of the Menu sheet and nowhere in the bar.
 */
export function navTabs(signedIn: boolean, features: Features = FEATURES): NavTab[] {
  if (features.tabBarHome) {
    return [
      { id: 'home', entry: 'home', icon: 'house' },
      { id: 'tournaments', entry: 'tournaments', icon: 'trophy' },
      { id: 'clubs', entry: 'clubs', icon: 'users' },
      signedIn ? { id: 'account', entry: 'myLca', icon: 'user' } : { id: 'scholastic', entry: 'scholastic', icon: 'graduation-cap' },
      { id: 'menu', entry: 'menu', icon: 'menu' },
    ]
  }
  return [
    { id: 'tournaments', entry: 'tournaments', icon: 'trophy' },
    { id: 'clubs', entry: 'clubs', icon: 'users' },
    { id: 'account', entry: signedIn ? 'myLca' : 'logIn', icon: 'user' },
    { id: 'menu', entry: 'menu', icon: 'menu' },
  ]
}

/**
 * The tab that is current on a path: Tournaments and Clubs for their
 * sections, the third tab on /login and /dashboard, and Menu on the pages of
 * the other four sections, which live in the sheet. With tabBarHome on, Home
 * is current on the front page, Scholastic on its section (for someone signed
 * out, and Menu's when signed in, as there is no Scholastic tab then), My LCA
 * on /dashboard for someone signed in, no tab on /login (Log in is in the
 * sheet), and the other sections are still Menu's.
 */
export function currentTab(pathname: string, signedIn = false, features: Features = FEATURES): TabId | null {
  const section = sectionFor(pathname)
  if (section === 'tournaments' || section === 'clubs') return section
  if (features.tabBarHome) {
    if (pathname === '/') return 'home'
    if (section === 'scholastic' && !signedIn) return 'scholastic'
    if (section) return 'menu'
    return signedIn && pathIsUnder(pathname, '/dashboard') ? 'account' : null
  }
  if (section) return 'menu'
  if (pathIsUnder(pathname, '/login') || pathIsUnder(pathname, '/dashboard')) return 'account'
  return null
}

// The phone's sheet

/** A row of a section's second level in the sheet. */
export interface SheetRow {
  readonly entry: NavId
  /** The section's own page, the level's first row, labelled "All of" and the section's title ("All of Tournaments"). */
  readonly all: boolean
}

/** One section of the sheet: a tile, and the second level it opens when it has rows. */
export interface SheetSection {
  readonly section: SectionId
  /** The tile's title: the section's label, and About LCA for About. */
  readonly title: string
  /** The line under the title. */
  readonly note: string
  readonly icon: NavIcon
  /** The section the page is in. */
  readonly current: boolean
  /** The second level's rows, its own page first; none for a tile that goes straight to its page. */
  readonly rows: readonly SheetRow[]
}

/**
 * The sheet, top to bottom (decision 118): the navy band's buttons, the
 * tiles, the person's role rows, the More card's rows, its controls and,
 * for someone signed in, Log out at its foot.
 */
export interface NavSheet {
  /** The band's two buttons: Join LCA and Log in for someone signed out, My LCA and My registrations for someone signed in. */
  readonly utilities: readonly NavId[]
  /** For someone signed in, the link beside the membership words: Join LCA with no membership, Renew once it has ended, else nothing. */
  readonly join: readonly NavId[]
  /** The six tiles, in the header's order. */
  readonly sections: readonly SheetSection[]
  /** Today's role rows until the volunteer rail is on, then the Admin row the person holds. */
  readonly roles: readonly NavId[]
  /** The More card's rows: Donate, Contact, Website help, LCA on Facebook, and LCA on Instagram while the instagram switch is on. */
  readonly more: readonly NavId[]
  /** The More card's controls: the theme switch, and Hide event bar while event mode is on. */
  readonly controls: readonly NavId[]
  /** Log out for someone signed in, the More card's last row; nothing for someone signed out. */
  readonly logOut: readonly NavId[]
}

/** What the sheet needs to know. */
export interface SheetInput extends NavAccount {
  readonly pathname: string
  /** The person signed in, for the role rows; null when signed out. */
  readonly person?: MyLcaPerson | null
  /** True while the person's event strip is showing. */
  readonly eventMode?: boolean
  /**
   * The bar the sheet opens from: the phone's app bar and tab bar (the
   * default), or the tablet header, whose row already holds Log in or the My
   * LCA menu, so the sheet's band leaves that one out.
   */
  readonly bar?: 'phone' | 'tablet'
}

const live = (ids: readonly NavId[], features: Features) => ids.filter((id) => isLive(id, features))

/** The More card's rows, before the live check. */
const MORE_ROWS: readonly NavId[] = ['donate', 'becomeSponsor', 'contact', 'websiteHelp', 'facebook', 'instagram']

/**
 * The rows of each section's second level, before the live check: the
 * section's own page first, then its pages. Scholastic, News and Membership
 * have none, so their tiles go straight to their pages, and so does About's,
 * to About LCA, so its list is empty too.
 */
const SHEET_ROWS: { readonly [S in SectionId]: readonly SheetRow[] } = {
  tournaments: [
    { entry: 'tournaments', all: true },
    { entry: 'scanner', all: false },
    { entry: 'thisWeekend', all: false },
    { entry: 'results', all: false },
  ],
  clubs: [
    { entry: 'clubs', all: true },
    { entry: 'clubMap', all: false },
    { entry: 'listClub', all: false },
    { entry: 'suggestClub', all: false },
  ],
  scholastic: [],
  news: [],
  membership: [],
  about: [],
}

/**
 * The page a tile with no second level goes to, when it is not the section's
 * own entry: About, a menu with no page of its own, goes to the About page,
 * which its tile is named for and whose tabs reach the rest of the section.
 */
const TILE_LINKS: { readonly [S in SectionId]?: NavId } = { about: 'aboutLca' }

/** The entry a section's tile links to: the section itself, but About, which links to About LCA. */
export function tileEntry(section: SectionId, features: Features = FEATURES): NavEntry {
  return navEntry(TILE_LINKS[section] ?? section, features)
}

/** The words of a row of a second level: the entry's label, or "All of" and the entry's label for the section's own page. */
export function sheetRowLabel(row: SheetRow): string {
  const label = navLabel(row.entry)
  return row.all ? `All of ${label}` : label
}

/** The mark some labels end with for a page that opens in a new tab, which the sheet draws as an icon instead. */
export const NEW_TAB_MARK = '↗'

/**
 * An entry's label without the new tab mark: LCA on Facebook. The sheet
 * draws the external link icon in its place and says "opens in a new tab"
 * to a screen reader, never the arrow as a glyph (decision 118).
 */
export function plainLabel(id: NavId): string {
  return navLabel(id).replace(new RegExp(`\\s*${NEW_TAB_MARK}$`), '')
}

/**
 * The Menu sheet (decision 118): Join LCA and Log in in the band for
 * someone signed out, My LCA and My registrations for someone signed in,
 * with Join LCA or Renew beside the membership words by the member's
 * status; the six tiles with the section the page is in marked, each with
 * its second level's rows; the role rows; the More card's rows (Donate,
 * Contact, Website help, LCA on Facebook and LCA on Instagram while the
 * instagram switch is on); the theme switch, and Hide event bar while event
 * mode is on; and Log out for someone signed in. Opened from the tablet
 * header, whose row holds Log in or the My LCA menu, the band leaves that
 * one out, so nothing the header shows beside the sheet is in it twice but
 * the tiles themselves.
 */
export function navSheet(input: SheetInput, features: Features = FEATURES): NavSheet {
  const current = sectionFor(input.pathname)
  const person = input.signedIn ? (input.person ?? null) : null
  const admin = person ? adminRowFor(person.role) : null
  const roles = person ? myLcaRows(person, features).filter((row) => row.roleRow || row.id === admin).map((row) => row.id) : []
  const slot = input.signedIn ? (input.joinSlot ?? null) : null
  const inBar: NavId = input.signedIn ? 'myLca' : 'logIn'
  const utilities: NavId[] = input.signedIn ? ['myLca', 'myRegistrations'] : ['joinLca', 'logIn']
  return {
    utilities: live(input.bar === 'tablet' ? utilities.filter((id) => id !== inBar) : utilities, features),
    join: slot ? live([slot], features) : [],
    sections: SECTIONS.map((section) => ({
      section,
      title: sectionTitle(section),
      note: SECTION_NOTES[section],
      icon: SECTION_ICONS[section],
      current: section === current,
      rows: SHEET_ROWS[section].filter((row) => isLive(row.entry, features)),
    })),
    roles,
    more: live(MORE_ROWS, features),
    controls: live(['appearance', ...(input.eventMode ? (['hideEventBar'] as const) : [])], features),
    logOut: input.signedIn ? live(['logOut'], features) : [],
  }
}

// The footer

/** One column of the footer. */
export interface FooterColumn {
  readonly title: string
  /** The name its nav goes by for a screen reader, where the heading alone would repeat another nav's on the same page. */
  readonly name?: string
  readonly links: readonly NavId[]
}

/**
 * The footer's four columns. Donate is the brand block's button alone, not
 * also the Contact column's last link, as the chrome design review that
 * followed decision 118 asked: no item twice in the footer. About holds State champions, and Help and contact the
 * glossary.
 */
const FOOTER_COLUMNS: readonly FooterColumn[] = [
  { title: 'Play', links: ['tournaments', 'calendar', 'results', 'scholastic', 'runTournament', 'scanner'] },
  { title: 'Community', links: ['clubs', 'clubMap', 'listClub', 'suggestClub', 'news', 'facebook', 'instagram'] },
  { title: 'About', name: 'About LCA', links: ['aboutLca', 'history', 'boardRegions', 'bylawsRules', 'records', 'minutes', 'annualMeeting', 'stateChampions'] },
  { title: 'Help and contact', links: ['email', 'contact', 'membershipHelp', 'websiteHelp', 'becomeSponsor', 'glossary'] },
]

/** The footer's four columns, each link an entry by id, with the links that are not live yet left out. */
export function footerColumns(features: Features = FEATURES): FooterColumn[] {
  return FOOTER_COLUMNS.map((column) => ({ ...column, links: live(column.links, features) }))
}

/** The buttons beside the footer's mark. */
export const FOOTER_BRAND_ACTIONS = ['joinLca', 'donate'] as const satisfies readonly NavId[]

/**
 * The links of the footer's trust line: none since the chrome design review
 * that followed decision 118, as Bylaws & Rules and Minutes are the About
 * LCA column's already; the line keeps its facts.
 */
export const TRUST_LINE_LINKS = [] as const satisfies readonly NavId[]

// Pages without the tab bar

/**
 * The pages that hide the phone's tab bar, as today's site has them.
 * Registration, checkout, the hall TV and scanner capture join with the
 * parts that build them.
 */
export const HIDE_TAB_BAR_ROUTES = ['/tournaments/:id/print', '/membership/success', '/donate/success', '/give/thanks'] as const

/** True when a route pattern matches a path, each ":name" standing for one part of the path. */
export function routeMatches(pattern: string, pathname: string): boolean {
  const trim = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path)
  const want = trim(pattern).split('/')
  const got = trim(pathname).split('/')
  return want.length === got.length && want.every((part, i) => (part.startsWith(':') ? got[i] !== '' : part === got[i]))
}

/** True when a path hides the phone's tab bar. */
export function hidesTabBar(pathname: string): boolean {
  return HIDE_TAB_BAR_ROUTES.some((pattern) => routeMatches(pattern, pathname))
}

// Search

/** The pages search matches on the device: every live entry that is a page anyone can open, but Governance, which is the way in to Board and regions and has no page of its own to find. */
export function searchPages(features: Features = FEATURES): NavId[] {
  return NAV_IDS.filter((id) => ENTRIES[id].kind === 'page' && id !== 'governance' && id !== 'home' && isLive(id, features))
}

/**
 * Words parents use, each pointing at the entry it means. Lower case; the
 * search matches them as whole words. The first tournament page is part of
 * the Scholastic page, so its words point there.
 */
export const SEARCH_SYNONYMS = {
  kids: 'scholastic',
  youth: 'scholastic',
  school: 'scholastic',
  'first tournament': 'scholastic',
  history: 'history',
  bylaws: 'bylawsRules',
  rules: 'bylawsRules',
  // Records answers to what it holds; with recordsPage off, Minutes is found by its own name.
  minutes: 'records',
  treasurer: 'records',
  amendments: 'records',
  board: 'boardRegions',
  officers: 'boardRegions',
  regions: 'boardRegions',
  join: 'membership',
  renew: 'membership',
  donate: 'donate',
  scoresheet: 'scanner',
  scanner: 'scanner',
  support: 'websiteHelp',
  help: 'websiteHelp',
} as const satisfies Record<string, NavId>

/** Other names for the club regions, each pointing at its region. Lower case. */
export const REGION_ALIASES = {
  nola: 'New Orleans Metro',
  northshore: 'New Orleans Metro',
  acadiana: 'Lafayette / South Central',
} as const satisfies Record<string, Region>
