// My LCA's tabs as plain rules (src/components/dashboard/dashboardTabs.ts),
// since decision 112: which tabs each person has and in what order, the
// roles tab's name and parts, which tab an address opens (the tabs and
// anchors of before among them), what waits on each tab and the words a
// tab's count is read with, and the keys of the tab row. Every name here is
// made up, and nothing here reads today's date.
import { describe, expect, it } from 'vitest'
import {
  OLD_TABS,
  ROLE_SECTION_LABELS,
  TAB_LABELS,
  anchorFromAddress,
  attentionItems,
  dashboardTabs,
  itemAddress,
  placeOf,
  roleTabs,
  searchForTab,
  tabForAnchor,
  tabForKey,
  tabFromAddress,
  tabLabel,
  tabsWithWaiting,
  toolsCardOnOverview,
  type AttentionFacts,
  type RoleSection,
  type TabsHolder,
} from '@/components/dashboard/dashboardTabs'

const MEMBER: TabsHolder = {
  role: 'member', accountRole: 'member', clubId: null, seats: 0, mediaManager: false, directedTournaments: 0, managedClubs: 0,
}
const who = (over: Partial<TabsHolder>): TabsHolder => ({ ...MEMBER, ...over })
const label = (holder: TabsHolder) => dashboardTabs(holder).map((t) => tabLabel(t, roleTabs(holder)))

describe('which tabs each person has, in order (decision 112)', () => {
  it.each([
    ['a regular member', who({}), []],
    ['an LCA admin', who({ role: 'lca_admin' }), ['admin']],
    ['an LCA admin who directs an event and has a regional seat: Admin holds both', who({ role: 'lca_admin', directedTournaments: 2, managedClubs: 3, seats: 1 }), ['admin', 'board']],
    ['an officer by role, with no seat', who({ role: 'lca_officer' }), ['admin', 'board']],
    ['a member who holds an officer seat', who({ seats: 1 }), ['board']],
    ['a regional representative', who({ seats: 1, managedClubs: 4 }), ['board', 'region']],
    ['a tournament director with no event yet', who({ role: 'tournament_director' }), ['tournaments']],
    ['a member who directs one event', who({ directedTournaments: 1 }), ['tournaments']],
    ['a club manager', who({ role: 'club_rep', clubId: 'club-a' }), ['club']],
    ['a club rep with no club on the account', who({ role: 'club_rep' }), []],
    ['the Media manager', who({ seats: 1, mediaManager: true }), ['board', 'mail']],
    ['a person with several roles', who({ role: 'club_rep', clubId: 'club-a', seats: 2, managedClubs: 2, directedTournaments: 1, mediaManager: true }),
      ['board', 'region', 'tournaments', 'club', 'mail']],
  ] as const)('%s', (_name, holder, sections) => {
    expect(roleTabs(holder)).toEqual(sections)
    expect(dashboardTabs(holder)).toEqual(sections.length > 0 ? ['overview', 'roles', 'profile', 'security'] : ['overview', 'profile', 'security'])
  })

  it('has at most four tabs, Overview first and Security & support last, for everyone', () => {
    for (const holder of [who({}), who({ role: 'lca_admin' }), who({ seats: 1, managedClubs: 1, mediaManager: true })]) {
      const tabs = dashboardTabs(holder)
      expect(tabs.length).toBeLessThanOrEqual(4)
      expect(tabs[0]).toBe('overview')
      expect(tabs.at(-1)).toBe('security')
    }
  })

  it('names the roles tab for the one role a person has, and My roles for two or more', () => {
    expect(label(who({}))).toEqual(['Overview', 'Profile', 'Security & support'])
    expect(label(who({ role: 'tournament_director' }))).toEqual(['Overview', 'Tournaments', 'Profile', 'Security & support'])
    expect(label(who({ role: 'club_rep', clubId: 'c' }))).toEqual(['Overview', 'My club', 'Profile', 'Security & support'])
    expect(label(who({ seats: 1 }))).toEqual(['Overview', 'Board', 'Profile', 'Security & support'])
    expect(label(who({ seats: 1, managedClubs: 1 }))).toEqual(['Overview', 'My roles', 'Profile', 'Security & support'])
    expect(label(who({ role: 'lca_admin' }))).toEqual(['Overview', 'Admin', 'Profile', 'Security & support'])
    const one: Array<[TabsHolder, RoleSection]> = [
      [who({ role: 'lca_admin' }), 'admin'], [who({ seats: 1 }), 'board'], [who({ role: 'tournament_director' }), 'tournaments'],
      [who({ role: 'club_rep', clubId: 'c' }), 'club'], [who({ mediaManager: true }), 'mail'],
    ]
    for (const [holder, section] of one) expect(tabLabel('roles', roleTabs(holder))).toBe(ROLE_SECTION_LABELS[section])
    expect(ROLE_SECTION_LABELS).toEqual({ admin: 'Admin', board: 'Board', region: 'My region', tournaments: 'Tournaments', club: 'My club', mail: 'Mail' })
  })

  it('gives a guest account that holds a regional seat My region, as the long page drew it the clubs', () => {
    expect(roleTabs(who({ accountRole: 'guest', seats: 1, managedClubs: 2 }))).toEqual(['board', 'region'])
  })

  it('keeps the tools card on Overview only for someone whose role has no part of the roles tab, such as an LCA auditor', () => {
    expect(toolsCardOnOverview(who({ role: 'lca_auditor' }))).toBe(true)
    expect(toolsCardOnOverview(who({}))).toBe(false)
    expect(toolsCardOnOverview(who({ role: 'lca_admin' }))).toBe(false)
    expect(toolsCardOnOverview(who({ role: 'tournament_director' }))).toBe(false)
  })
})

describe('which tab an address opens', () => {
  const tabs = dashboardTabs(who({ seats: 1, managedClubs: 1 }))
  const plain = dashboardTabs(who({}))

  it('opens Overview with no tab named, and the named tab with ?tab=', () => {
    expect(tabFromAddress('', '', tabs)).toBe('overview')
    expect(tabFromAddress('?tab=roles', '', tabs)).toBe('roles')
    expect(tabFromAddress('?tab=profile', '', tabs)).toBe('profile')
    expect(tabFromAddress('?family=setup&tab=security', '', tabs)).toBe('security')
  })

  it('opens Overview for a tab the person does not have, or a name that is no tab', () => {
    expect(tabFromAddress('?tab=roles', '', plain)).toBe('overview')
    expect(tabFromAddress('?tab=nothing', '', tabs)).toBe('overview')
    expect(tabFromAddress('?tab=admin', '', plain)).toBe('overview')
  })

  it.each([
    ['admin', 'roles', 'role-admin'],
    ['board', 'roles', 'role-board'],
    ['region', 'roles', 'role-region'],
    ['tournaments', 'roles', 'role-tournaments'],
    ['club', 'roles', 'role-club'],
    ['mail', 'roles', 'role-mail'],
    ['membership', 'overview', 'membership'],
    ['registrations', 'overview', 'registrations'],
    ['family', 'profile', 'family'],
    ['support', 'security', 'support'],
  ] as const)('opens the old ?tab=%s on the tab that now holds it, at its place', (old, tab, anchor) => {
    expect(OLD_TABS[old]).toEqual({ tab, anchor })
    const roles = dashboardTabs(who({ role: 'lca_admin' }))
    expect(tabFromAddress(`?tab=${old}`, '', roles)).toBe(tab)
    expect(anchorFromAddress(`?tab=${old}`, '')).toBe(anchor)
    // Someone with no role is shown Overview for an old role tab, and the rest where they are.
    expect(tabFromAddress(`?tab=${old}`, '', plain)).toBe(tab === 'roles' ? 'overview' : tab)
  })

  it('goes to the "#" part when there is one, and to nothing for a tab of today', () => {
    expect(anchorFromAddress('?tab=region', '#region-clubs')).toBe('region-clubs')
    expect(anchorFromAddress('?tab=roles', '')).toBeNull()
    expect(anchorFromAddress('', '')).toBeNull()
    expect(anchorFromAddress('?tab=nothing', '')).toBeNull()
  })

  it.each([
    ['#attention', 'overview'],
    ['#your-tools-heading', 'overview'],
    ['#membership', 'overview'],
    ['#registrations', 'overview'],
    ['#profile', 'profile'],
    ['#email', 'profile'],
    ['#family', 'profile'],
    ['#child-name', 'profile'],
    ['#security', 'security'],
    ['#currentPassword', 'security'],
    ['#support', 'security'],
    ['#region-clubs', 'roles'],
    ['#board-photo-heading', 'roles'],
    ['#board-entry-prompt-heading', 'roles'],
    ['#newsletter-card-heading', 'roles'],
    ['#role-admin', 'roles'],
    ['#role-board', 'roles'],
    ['#role-region', 'roles'],
    ['#role-tournaments', 'roles'],
    ['#role-club', 'roles'],
    ['#role-mail', 'roles'],
  ] as const)('opens the tab that holds %s', (hash, tab) => {
    expect(tabForAnchor(hash)).toBe(tab)
    expect(tabFromAddress('', hash, dashboardTabs(who({ role: 'lca_admin', seats: 1 })))).toBe(tab)
  })

  it('lets a known anchor win over ?tab=, so an in-page link from one tab to another part works', () => {
    expect(tabFromAddress('?tab=profile', '#role-board', tabs)).toBe('roles')
    expect(tabFromAddress('?tab=roles', '#profile', tabs)).toBe('profile')
    // An anchor the page does not know leaves ?tab= to decide.
    expect(tabFromAddress('?tab=security', '#nowhere', tabs)).toBe('security')
  })

  it('opens Overview for an anchor in the roles tab when the person has no role', () => {
    expect(tabFromAddress('', '#region-clubs', plain)).toBe('overview')
  })

  it('writes the address for a tab, keeping the other parameters and naming Overview by none', () => {
    expect(searchForTab('', 'profile')).toBe('?tab=profile')
    expect(searchForTab('?tab=profile', 'overview')).toBe('')
    expect(searchForTab('?family=setup', 'profile')).toBe('?family=setup&tab=profile')
    expect(searchForTab('?family=setup&tab=profile', 'overview')).toBe('?family=setup')
  })
})

describe('what waits on each tab', () => {
  const sections = roleTabs(who({ role: 'lca_admin' }))
  const tabs = dashboardTabs(who({ role: 'lca_admin' }))
  const base: AttentionFacts = {
    sections: [], ticketsAnswered: 0, announceRequests: null, announceSection: null, announceHref: '/admin/newsletter',
    clubRequests: null, eventsInReview: null, reviewSection: null, notDelivered: null, notDeliveredSection: null,
  }
  const facts = (over: Partial<AttentionFacts>): AttentionFacts => ({ ...base, ...over })

  it('lists nothing for a member with nothing waiting', () => {
    expect(attentionItems(base)).toEqual([])
    expect(tabsWithWaiting(dashboardTabs(who({})), []).every((t) => t.waiting === null)).toBe(true)
  })

  it('lists no membership item: the membership card on Overview says where it stands', () => {
    // The facts the list is drawn from hold no membership at all.
    expect(Object.keys(base).filter((key) => /membership|uscf|chess/i.test(key))).toEqual([])
    const everything = attentionItems(facts({
      sections, ticketsAnswered: 1, clubRequests: 1, eventsInReview: 1, reviewSection: 'admin', announceRequests: 1, announceSection: 'admin', notDelivered: 1, notDeliveredSection: 'admin',
    }))
    expect(everything.map((i) => i.id)).toEqual(['club-requests', 'events-in-review', 'announce-requests', 'not-delivered', 'tickets-answered'])
    for (const item of everything) expect(item.words).not.toMatch(/membership/i)
  })

  it('counts the support tickets the LCA team answered on Security & support', () => {
    const items = attentionItems(facts({ ticketsAnswered: 2 }))
    expect(items).toEqual([{ id: 'tickets-answered', tab: 'security', count: 2, words: '2 support tickets answered and waiting on you' }])
    expect(attentionItems(facts({ ticketsAnswered: 1 }))[0].words).toBe('1 support ticket answered and waiting on you')
    const security = tabsWithWaiting(dashboardTabs(who({})), items).find((t) => t.id === 'security')!
    expect(security).toEqual({ id: 'security', label: 'Security & support', waiting: { count: 2, words: '2 support tickets answered and waiting on you' } })
  })

  it('puts an LCA admin\'s queues in Admin on the roles tab, in order, and adds the counts on the tab', () => {
    const items = attentionItems(facts({
      sections, clubRequests: 3, eventsInReview: 1, reviewSection: 'admin', announceRequests: 2, announceSection: 'admin', notDelivered: 4, notDeliveredSection: 'admin', ticketsAnswered: 1,
    }))
    expect(items.map((i) => [i.tab, i.section ?? null, i.words, i.href ?? null])).toEqual([
      ['roles', 'admin', '3 club requests waiting for review', '/workspace/region'],
      ['roles', 'admin', '1 region event waiting for approval', '/workspace/region'],
      ['roles', 'admin', '2 requests to announce an event waiting', '/admin/newsletter'],
      ['roles', 'admin', '4 addresses on the Not delivered list', '/admin/email'],
      ['security', null, '1 support ticket answered and waiting on you', null],
    ])
    const roles = tabsWithWaiting(tabs, items, sections).find((t) => t.id === 'roles')!
    expect(roles.label).toBe('Admin')
    expect(roles.waiting).toEqual({
      count: 10,
      words: '3 club requests waiting for review; 1 region event waiting for approval; 2 requests to announce an event waiting; 4 addresses on the Not delivered list',
    })
  })

  it('sums the waiting of every role on the one roles tab, in the order of the roles', () => {
    const mine = roleTabs(who({ seats: 1, managedClubs: 2, mediaManager: true }))
    const items = attentionItems(facts({
      sections: mine, notDelivered: 2, notDeliveredSection: 'mail', clubRequests: 1, reviewSection: 'region', announceRequests: 3, announceSection: 'mail',
    }))
    expect(items.map((i) => [i.section, i.count])).toEqual([['region', 1], ['mail', 3], ['mail', 2]])
    const roles = tabsWithWaiting(dashboardTabs(who({ seats: 1, managedClubs: 2, mediaManager: true })), items, mine).find((t) => t.id === 'roles')!
    expect(roles.label).toBe('My roles')
    expect(roles.waiting?.count).toBe(6)
  })

  it('puts a regional representative\'s review in My region', () => {
    const mine = roleTabs(who({ seats: 1, managedClubs: 2 }))
    const items = attentionItems(facts({ sections: mine, clubRequests: 1, eventsInReview: 0, reviewSection: 'region' }))
    expect(items.map((i) => [i.tab, i.section, i.count, i.words])).toEqual([['roles', 'region', 1, '1 club request waiting for review']])
  })

  it('leaves out a count of none, a count not known, and a count for a role the person does not have', () => {
    expect(attentionItems(facts({ clubRequests: 0, reviewSection: 'admin', sections }))).toEqual([])
    expect(attentionItems(facts({ clubRequests: 5, reviewSection: 'admin' }))).toEqual([])
    expect(attentionItems(facts({ sections, clubRequests: null, reviewSection: 'admin' }))).toEqual([])
  })

  it('marks a tab with a dot, not a number, when something on it has no number', () => {
    const items = [{ id: 'x', tab: 'roles' as const, section: 'board' as const, count: null, words: 'Something to look at' }]
    const roles = tabsWithWaiting(['overview', 'roles'], items, ['board']).find((t) => t.id === 'roles')!
    expect(roles.waiting).toEqual({ count: null, words: 'Something to look at' })
  })

  it('links an item with no page of its own to its tab, at its role\'s part for one on the roles tab', () => {
    expect(itemAddress({ id: 'x', tab: 'roles', section: 'region', count: 1, words: 'x' }, '?family=setup')).toEqual({ search: '?family=setup&tab=roles', hash: '#role-region' })
    expect(itemAddress({ id: 'y', tab: 'security', count: 1, words: 'y' }, '')).toEqual({ search: '?tab=security', hash: '' })
  })

  it('says where an item is: its tab, and its role on the roles tab when that tab is My roles', () => {
    const item = { id: 'x', tab: 'roles' as const, section: 'region' as const, count: 1, words: 'x' }
    expect(placeOf(item, 'My region')).toBe('My region tab')
    expect(placeOf(item, 'My roles')).toBe('My roles tab, My region')
    expect(placeOf({ id: 'y', tab: 'security', count: 1, words: 'y' }, 'My roles')).toBe('Security & support tab')
  })

  it('shows no count on Overview, which lists everything', () => {
    const items = attentionItems(facts({ ticketsAnswered: 1 }))
    expect(tabsWithWaiting(dashboardTabs(who({})), items).find((t) => t.id === 'overview')!.waiting).toBeNull()
  })

  it('writes no dash in any words it shows', () => {
    const items = attentionItems(facts({
      sections, ticketsAnswered: 3, clubRequests: 2, eventsInReview: 2, reviewSection: 'admin', announceRequests: 1, announceSection: 'admin', notDelivered: 1, notDeliveredSection: 'admin',
    }))
    for (const item of items) expect(item.words).not.toMatch(/[-–—]/)
    for (const words of [...Object.values(TAB_LABELS), ...Object.values(ROLE_SECTION_LABELS)]) expect(words).not.toMatch(/[-–—]/)
  })
})

describe('the keys of the tab row', () => {
  it('moves right and left, wrapping at either end, and goes to the first and last with Home and End', () => {
    expect(tabForKey('ArrowRight', 0, 4)).toBe(1)
    expect(tabForKey('ArrowRight', 3, 4)).toBe(0)
    expect(tabForKey('ArrowLeft', 0, 4)).toBe(3)
    expect(tabForKey('ArrowLeft', 2, 4)).toBe(1)
    expect(tabForKey('Home', 2, 4)).toBe(0)
    expect(tabForKey('End', 1, 4)).toBe(3)
  })

  it('leaves every other key to the browser', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'Enter', ' ', 'Tab', 'a']) expect(tabForKey(key, 1, 4)).toBeNull()
    expect(tabForKey('ArrowRight', 0, 0)).toBeNull()
  })
})
