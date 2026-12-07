// My LCA's tabs as plain rules (src/components/dashboard/dashboardTabs.ts):
// which tabs each person has and in what order, which tab an address opens,
// what waits on each tab and the words a tab's count is read with, and the
// keys of the tab row. Every name and date here is made up.
import { describe, expect, it } from 'vitest'
import {
  MEMBERSHIP_SOON_DAYS,
  TAB_LABELS,
  attentionItems,
  dashboardTabs,
  membershipEndingSoon,
  roleTabs,
  searchForTab,
  tabForAnchor,
  tabForKey,
  tabFromAddress,
  tabsWithWaiting,
  toolsCardOnOverview,
  type AttentionFacts,
  type TabId,
  type TabsHolder,
} from '@/components/dashboard/dashboardTabs'

const MEMBER: TabsHolder = {
  role: 'member', accountRole: 'member', clubId: null, seats: 0, mediaManager: false, directedTournaments: 0, managedClubs: 0, parent: false,
}
const who = (over: Partial<TabsHolder>): TabsHolder => ({ ...MEMBER, ...over })
const EVERYONE: TabId[] = ['profile', 'membership', 'registrations', 'security', 'support']

describe('which tabs each person has, in order', () => {
  it.each([
    ['a regular member', who({}), ['overview', ...EVERYONE]],
    ['an LCA admin', who({ role: 'lca_admin' }), ['overview', 'admin', ...EVERYONE]],
    ['an LCA admin who directs an event and has a regional seat: Admin holds both', who({ role: 'lca_admin', directedTournaments: 2, managedClubs: 3, seats: 1 }),
      ['overview', 'admin', 'board', ...EVERYONE]],
    ['an officer by role, with no seat', who({ role: 'lca_officer' }), ['overview', 'admin', 'board', ...EVERYONE]],
    ['a member who holds an officer seat', who({ seats: 1 }), ['overview', 'board', ...EVERYONE]],
    ['a regional representative', who({ seats: 1, managedClubs: 4 }), ['overview', 'board', 'region', ...EVERYONE]],
    ['a tournament director with no event yet', who({ role: 'tournament_director' }), ['overview', 'tournaments', ...EVERYONE]],
    ['a member who directs one event', who({ directedTournaments: 1 }), ['overview', 'tournaments', ...EVERYONE]],
    ['a club manager', who({ role: 'club_rep', clubId: 'club-a' }), ['overview', 'club', ...EVERYONE]],
    ['a club rep with no club on the account', who({ role: 'club_rep' }), ['overview', ...EVERYONE]],
    ['the Media manager', who({ seats: 1, mediaManager: true }), ['overview', 'board', 'mail', ...EVERYONE]],
    ['a parent', who({ parent: true }), ['overview', 'profile', 'membership', 'registrations', 'family', 'security', 'support']],
    ['a person with several roles', who({ role: 'club_rep', clubId: 'club-a', seats: 2, managedClubs: 2, directedTournaments: 1, mediaManager: true, parent: true }),
      ['overview', 'board', 'region', 'tournaments', 'club', 'mail', 'profile', 'membership', 'registrations', 'family', 'security', 'support']],
  ] as const)('%s', (_name, holder, tabs) => {
    expect(dashboardTabs(holder)).toEqual(tabs)
  })

  it('opens with Overview first for everyone, and ends with Security and Support', () => {
    for (const holder of [who({}), who({ role: 'lca_admin' }), who({ parent: true, seats: 1 })]) {
      const tabs = dashboardTabs(holder)
      expect(tabs[0]).toBe('overview')
      expect(tabs.slice(-2)).toEqual(['security', 'support'])
    }
  })

  it('names each tab in plain words', () => {
    expect(dashboardTabs(who({ role: 'club_rep', clubId: 'c', seats: 1, managedClubs: 1, directedTournaments: 1, mediaManager: true, parent: true })).map((t) => TAB_LABELS[t]))
      .toEqual(['Overview', 'Board', 'My region', 'Tournaments', 'My club', 'Mail', 'Profile', 'Membership', 'Registrations', 'Family', 'Security', 'Support'])
  })

  it('gives a guest account that holds a regional seat My region, as the long page drew it the clubs', () => {
    expect(roleTabs(who({ accountRole: 'guest', seats: 1, managedClubs: 2 }))).toEqual(['board', 'region'])
  })

  it('keeps the tools card on Overview only for someone whose role has no tab, such as an LCA auditor', () => {
    expect(toolsCardOnOverview(who({ role: 'lca_auditor' }))).toBe(true)
    expect(toolsCardOnOverview(who({}))).toBe(false)
    expect(toolsCardOnOverview(who({ role: 'lca_admin' }))).toBe(false)
    expect(toolsCardOnOverview(who({ role: 'tournament_director' }))).toBe(false)
  })
})

describe('which tab an address opens', () => {
  const tabs = dashboardTabs(who({ seats: 1, managedClubs: 1, parent: true }))

  it('opens Overview with no tab named, and the named tab with ?tab=', () => {
    expect(tabFromAddress('', '', tabs)).toBe('overview')
    expect(tabFromAddress('?tab=membership', '', tabs)).toBe('membership')
    expect(tabFromAddress('?family=setup&tab=family', '', tabs)).toBe('family')
  })

  it('opens Overview for a tab the person does not have, or a name that is no tab', () => {
    expect(tabFromAddress('?tab=admin', '', tabs)).toBe('overview')
    expect(tabFromAddress('?tab=nothing', '', tabs)).toBe('overview')
    expect(tabFromAddress('?tab=family', '', dashboardTabs(who({})))).toBe('overview')
  })

  it.each([
    ['#profile', 'profile'],
    ['#email', 'profile'],
    ['#family', 'family'],
    ['#region-clubs', 'region'],
    ['#board-photo-heading', 'board'],
    ['#board-entry-prompt-heading', 'board'],
    ['#security', 'security'],
    ['#support', 'support'],
    ['#registrations', 'registrations'],
    ['#membership', 'membership'],
  ] as const)('opens the tab that holds %s', (hash, tab) => {
    expect(tabFromAddress('', hash, tabs)).toBe(tab)
  })

  it('lets a known anchor win over ?tab=, so an in-page link from one tab to another part works', () => {
    expect(tabFromAddress('?tab=membership', '#profile', tabs)).toBe('profile')
    // An anchor the page does not know leaves ?tab= to decide.
    expect(tabFromAddress('?tab=membership', '#nowhere', tabs)).toBe('membership')
  })

  it('opens the family card where it is: Family for a parent, Profile for any other adult', () => {
    expect(tabForAnchor('#family', tabs)).toBe('family')
    expect(tabForAnchor('#family', dashboardTabs(who({})))).toBe('profile')
    expect(tabFromAddress('?family=setup', '#family', dashboardTabs(who({})))).toBe('profile')
  })

  it('opens the newsletter card on the tab of whoever sends it', () => {
    expect(tabForAnchor('#newsletter-card-heading', ['overview', 'board', 'mail'])).toBe('mail')
    expect(tabForAnchor('#newsletter-card-heading', ['overview', 'admin'])).toBe('admin')
    expect(tabForAnchor('#newsletter-card-heading', ['overview', 'board'])).toBe('board')
  })

  it('opens Overview for an anchor that names a tab the person does not have', () => {
    expect(tabFromAddress('', '#region-clubs', dashboardTabs(who({})))).toBe('overview')
  })

  it('writes the address for a tab, keeping the other parameters and naming Overview by none', () => {
    expect(searchForTab('', 'membership')).toBe('?tab=membership')
    expect(searchForTab('?tab=membership', 'overview')).toBe('')
    expect(searchForTab('?family=setup', 'family')).toBe('?family=setup&tab=family')
    expect(searchForTab('?family=setup&tab=family', 'overview')).toBe('?family=setup')
  })
})

describe('what waits on each tab', () => {
  const NOW = new Date('2026-12-07T18:00:00Z') // Monday, December 7, 2026, at 12:00 PM Central
  const base: AttentionFacts = {
    tabs: dashboardTabs(who({})), membershipStatus: 'active', membershipExpiry: '2027-12-31', uscfId: null, uscfExpiration: null,
    ticketsAnswered: 0, announceRequests: null, announceTab: null, announceHref: '/admin/newsletter',
    clubRequests: null, eventsInReview: null, reviewTab: null, notDelivered: null, notDeliveredTab: null,
  }
  const facts = (over: Partial<AttentionFacts>): AttentionFacts => ({ ...base, ...over })

  it('lists nothing for a member with nothing waiting', () => {
    expect(attentionItems(base, NOW)).toEqual([])
    expect(tabsWithWaiting(base.tabs, []).every((t) => t.waiting === null)).toBe(true)
  })

  it('says when LCA membership ends soon, with the weekday, and when it has ended', () => {
    const soon = attentionItems(facts({ membershipExpiry: '2026-12-31' }), NOW)
    expect(soon).toEqual([{ id: 'membership-soon', tab: 'membership', count: null, words: 'Your LCA membership ends Thu, Dec 31, 2026' }])
    expect(attentionItems(facts({ membershipStatus: 'expired', membershipExpiry: '2026-11-30' }), NOW).map((i) => i.words))
      .toEqual(['Your LCA membership has ended'])
  })

  it('counts ending soon within 45 days, the last day counted whole', () => {
    expect(MEMBERSHIP_SOON_DAYS).toBe(45)
    expect(membershipEndingSoon('active', '2027-01-20', NOW)).toBe(true)
    expect(membershipEndingSoon('active', '2027-01-22', NOW)).toBe(false)
    expect(membershipEndingSoon('active', '2026-12-07', NOW)).toBe(true)
    expect(membershipEndingSoon('active', '2026-12-06', NOW)).toBe(false)
    expect(membershipEndingSoon('expired', '2026-12-20', NOW)).toBe(false)
    expect(membershipEndingSoon('active', null, NOW)).toBe(false)
    expect(membershipEndingSoon('active', 'not a date', NOW)).toBe(false)
  })

  it('says when US Chess membership ends soon or has ended', () => {
    expect(attentionItems(facts({ uscfId: '12345678', uscfExpiration: '2026-12-20' }), NOW).map((i) => i.words))
      .toEqual(['Your US Chess membership ends Sun, Dec 20, 2026'])
    expect(attentionItems(facts({ uscfId: '12345678', uscfExpiration: '2026-10-01' }), NOW).map((i) => i.words))
      .toEqual(['Your US Chess membership has ended'])
  })

  it('counts the support tickets the LCA team answered, which wait on the person', () => {
    const items = attentionItems(facts({ ticketsAnswered: 2 }), NOW)
    expect(items).toEqual([{ id: 'tickets-answered', tab: 'support', count: 2, words: '2 support tickets answered and waiting on you' }])
    expect(attentionItems(facts({ ticketsAnswered: 1 }), NOW)[0].words).toBe('1 support ticket answered and waiting on you')
  })

  it('puts an LCA admin\'s queues on Admin, in the order of the tabs, and adds the counts on the tab', () => {
    const tabs = dashboardTabs(who({ role: 'lca_admin' }))
    const items = attentionItems(facts({
      tabs, clubRequests: 3, eventsInReview: 1, reviewTab: 'admin', announceRequests: 2, announceTab: 'admin', notDelivered: 4, notDeliveredTab: 'admin', ticketsAnswered: 1,
    }), NOW)
    expect(items.map((i) => [i.tab, i.words, i.href ?? null])).toEqual([
      ['admin', '3 club requests waiting for review', '/workspace/region'],
      ['admin', '1 region event waiting for approval', '/workspace/region'],
      ['admin', '2 requests to announce an event waiting', '/admin/newsletter'],
      ['admin', '4 addresses on the Not delivered list', '/admin/email'],
      ['support', '1 support ticket answered and waiting on you', null],
    ])
    const admin = tabsWithWaiting(tabs, items).find((t) => t.id === 'admin')!
    expect(admin.waiting).toEqual({
      count: 10,
      words: '3 club requests waiting for review; 1 region event waiting for approval; 2 requests to announce an event waiting; 4 addresses on the Not delivered list',
    })
  })

  it('puts a regional representative\'s review on My region', () => {
    const tabs = dashboardTabs(who({ seats: 1, managedClubs: 2 }))
    const items = attentionItems(facts({ tabs, clubRequests: 1, eventsInReview: 0, reviewTab: 'region' }), NOW)
    expect(items.map((i) => [i.tab, i.count, i.words])).toEqual([['region', 1, '1 club request waiting for review']])
  })

  it('leaves out a count of none, a count not known, and a count for a tab the person does not have', () => {
    expect(attentionItems(facts({ clubRequests: 0, reviewTab: 'admin' }), NOW)).toEqual([])
    expect(attentionItems(facts({ clubRequests: 5, reviewTab: 'admin' }), NOW)).toEqual([])
    expect(attentionItems(facts({ tabs: dashboardTabs(who({ role: 'lca_admin' })), clubRequests: null, reviewTab: 'admin' }), NOW)).toEqual([])
  })

  it('marks a tab with a dot, not a number, when something on it has no number', () => {
    const items = attentionItems(facts({ membershipStatus: 'expired', uscfId: '1', uscfExpiration: '2026-12-20' }), NOW)
    const membership = tabsWithWaiting(base.tabs, items).find((t) => t.id === 'membership')!
    expect(membership.waiting).toEqual({ count: null, words: 'Your LCA membership has ended; Your US Chess membership ends Sun, Dec 20, 2026' })
  })

  it('shows no count on Overview, which lists everything', () => {
    const items = attentionItems(facts({ ticketsAnswered: 1 }), NOW)
    expect(tabsWithWaiting(base.tabs, items).find((t) => t.id === 'overview')!.waiting).toBeNull()
  })

  it('writes no dash in any words it shows', () => {
    const tabs = dashboardTabs(who({ role: 'lca_admin' }))
    const items = attentionItems(facts({
      tabs, membershipExpiry: '2026-12-31', uscfId: '1', uscfExpiration: '2026-12-20', ticketsAnswered: 3,
      clubRequests: 2, eventsInReview: 2, reviewTab: 'admin', announceRequests: 1, announceTab: 'admin', notDelivered: 1, notDeliveredTab: 'admin',
    }), NOW)
    for (const item of items) expect(item.words).not.toMatch(/[-–—]/)
    for (const label of Object.values(TAB_LABELS)) expect(label).not.toMatch(/[-–—]/)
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
