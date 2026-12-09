// test/unit/rail-model.test.ts
//
// The rail of My LCA (decision 126): src/components/dashboard/rail/railModel.ts.
// Its groups and items in their order, who has each, and what each counts, for
// the thirteen made-up people of test/unit/fixtures/railPersonas.ts (built on
// navPersonas.ts) and for the rules on their own: a count means only what
// waits on the person, 0 is never drawn, and a count that failed is left out,
// never drawn as 0. The day is fixed: Wednesday, December 9, 2026, noon Central.
import { describe, expect, it } from 'vitest'
import { roleTabs, ROLE_SECTIONS } from '@/components/dashboard/dashboardTabs'
import { RAIL_ITEM_IDS, type RailItemId } from '@/components/dashboard/rail/railAddress'
import {
  RAIL_GROUP_IDS,
  RAIL_GROUP_LABELS,
  RAIL_ITEM_LABELS,
  groupCount,
  itemSpokenName,
  railCounts,
  railGroups,
  railItemIds,
} from '@/components/dashboard/rail/railModel'
import { NO_FACTS } from '@/components/dashboard/rail/todoRules'
import { NOW, RAIL_PERSONA_KEYS, railCase, railCases, type RailPersonaKey } from './fixtures/railPersonas'

const groupsOf = (key: RailPersonaKey) => railGroups(railCase(key).person).map((g) => [g.id, g.items.map((i) => i.id)])
const countsOf = (key: RailPersonaKey) => {
  const c = railCase(key)
  const counts = railCounts(c.person, c.facts, NOW, c.directed)
  return Object.fromEntries(Object.entries(counts).filter(([, n]) => n !== null))
}

const ME = ['me', ['home', 'registrations', 'membership', 'family']] as const
const ACCOUNT = ['account', ['profile', 'security', 'support']] as const

describe('the rail\'s names', () => {
  it('names every group and every item once, in plain words', () => {
    expect(RAIL_GROUP_IDS).toEqual(['me', 'admin', 'board', 'region', 'tournaments', 'club', 'mail', 'account'])
    expect(Object.values(RAIL_GROUP_LABELS)).toEqual(['Me', 'Admin', 'Board', 'Region', 'Tournaments', 'My club', 'Mail', 'Account'])
    expect(Object.keys(RAIL_ITEM_LABELS).sort()).toEqual([...RAIL_ITEM_IDS].sort())
    expect(RAIL_ITEM_LABELS).toMatchObject({
      home: 'Home', registrations: 'Registrations', membership: 'Membership', family: 'Family', club: 'My club', announce: 'Announce an event',
      events: 'Events you direct', review: 'Review queue', clubs: 'Clubs in your region', inbox: 'Board inbox', entry: 'Board page entry',
      admin: 'Waiting for an admin', email: 'Email', mail: 'Mail tools', profile: 'Profile', security: 'Security', support: 'Support',
    })
  })

  it('has the roles after Me in the order the page uses today, and Account last', () => {
    expect(RAIL_GROUP_IDS.slice(1, 7)).toEqual([...ROLE_SECTIONS].map((s) => (s === 'region' ? 'region' : s)))
    expect(RAIL_GROUP_IDS[0]).toBe('me')
    expect(RAIL_GROUP_IDS.at(-1)).toBe('account')
  })

  it('has no dash in a word the rail says', () => {
    for (const word of [...Object.values(RAIL_GROUP_LABELS), ...Object.values(RAIL_ITEM_LABELS)]) expect(word).not.toMatch(/[-–—]/)
  })
})

describe('the groups and items of each person', () => {
  const WANT: Record<RailPersonaKey, ReadonlyArray<readonly [string, readonly string[]]>> = {
    member: [ME, ACCOUNT],
    'parent-pending': [ME, ACCOUNT],
    'new-member': [ME, ACCOUNT],
    'adult-player': [ME, ACCOUNT],
    'club-rep': [ME, ['club', ['club', 'announce']], ACCOUNT],
    'regional-rep': [ME, ['board', ['inbox', 'entry']], ['region', ['review', 'clubs']], ACCOUNT],
    'tournament-director': [ME, ['tournaments', ['events', 'announce']], ACCOUNT],
    'board-member': [ME, ['board', ['inbox', 'entry']], ACCOUNT],
    officer: [ME, ['admin', ['admin']], ['board', ['inbox', 'entry']], ACCOUNT],
    admin: [ME, ['admin', ['admin', 'email']], ACCOUNT],
    'media-manager': [ME, ['board', ['inbox', 'entry']], ['mail', ['mail', 'email']], ACCOUNT],
    president: [ME, ['admin', ['admin']], ['board', ['inbox', 'entry', 'email']], ACCOUNT],
    'three-roles': [ME, ['board', ['inbox', 'entry']], ['region', ['review', 'clubs']], ['tournaments', ['events']], ['club', ['club', 'announce']], ACCOUNT],
  }

  it.each(RAIL_PERSONA_KEYS)('%s', (key) => {
    expect(groupsOf(key)).toEqual(WANT[key].map(([id, items]) => [id, items]))
  })

  it('never lists an item twice, and every item is one of the seventeen', () => {
    for (const c of railCases()) {
      const ids = railItemIds(c.person)
      expect(new Set(ids).size, c.key).toBe(ids.length)
      for (const id of ids) expect(RAIL_ITEM_IDS, c.key).toContain(id)
    }
  })

  it('gives a role\'s group only to someone the roles tab has a part for, by the same rule', () => {
    for (const c of railCases()) {
      const sections = roleTabs(c.person)
      const groups = railGroups(c.person).map((g) => g.id)
      for (const section of ROLE_SECTIONS) expect(groups.includes(section), `${c.key} ${section}`).toBe(sections.includes(section))
    }
  })

  it('gives Family to an adult who is not a guest and not a child account, and to no one else', () => {
    const base = railCase('member').person
    expect(railItemIds(base)).toContain('family')
    expect(railItemIds({ ...base, accountRole: 'guest' })).not.toContain('family')
    expect(railItemIds({ ...base, childAccount: true })).not.toContain('family')
  })

  it('gives Announce an event only with mailAsk on, to a club rep in My club and to a director in Tournaments', () => {
    expect(railItemIds({ ...railCase('club-rep').person, mailAsk: false })).not.toContain('announce')
    expect(railItemIds({ ...railCase('tournament-director').person, mailAsk: false })).not.toContain('announce')
    expect(railItemIds(railCase('three-roles').person).filter((id) => id === 'announce')).toHaveLength(1)
    expect(railItemIds({ ...railCase('club-rep').person, mailOnePage: false })).not.toContain('announce')
    expect(railItemIds({ ...railCase('tournament-director').person, mailOnePage: false })).not.toContain('announce')
    expect(railItemIds({ ...railCase('member').person, mailAsk: true, mailOnePage: true })).not.toContain('announce')
  })

  it('gives the Board page entry only to a seat holder with its switches on', () => {
    expect(railItemIds({ ...railCase('board-member').person, boardEntryOn: false })).not.toContain('entry')
    expect(railItemIds({ ...railCase('member').person, boardEntryOn: true })).not.toContain('entry')
  })

  it('holds Email in the Admin group for an LCA admin, in Mail for the Media manager, in Board for the President, and for no one else', () => {
    const where = (key: RailPersonaKey) => railGroups(railCase(key).person).filter((g) => g.items.some((i) => i.id === 'email')).map((g) => g.id)
    expect(where('admin')).toEqual(['admin'])
    expect(where('media-manager')).toEqual(['mail'])
    expect(where('president')).toEqual(['board'])
    for (const key of ['member', 'club-rep', 'officer', 'regional-rep'] as const) expect(where(key), key).toEqual([])
    const admin = railCase('admin').person
    expect(railGroups({ ...admin, mediaManager: true, seats: 0 }).flatMap((g) => g.items.map((i) => i.id)).filter((id) => id === 'email')).toHaveLength(1)
  })

  it('gives an LCA admin no Region group: the review queue is the Admin item\'s', () => {
    expect(railItemIds(railCase('admin').person)).not.toContain('review')
    expect(railItemIds({ ...railCase('regional-rep').person, role: 'lca_admin', accountRole: 'lca_admin' })).not.toContain('review')
  })
})

describe('the counts of each person', () => {
  const WANT: Record<RailPersonaKey, Partial<Record<RailItemId, number>>> = {
    member: {},
    'parent-pending': { home: 3, registrations: 2, support: 1 },
    'new-member': { home: 1, membership: 1 },
    'adult-player': { home: 1 },
    'club-rep': { home: 1, announce: 2 },
    'regional-rep': { home: 2, review: 4 },
    'tournament-director': { home: 1, events: 1, announce: 1 },
    'board-member': { home: 1, entry: 1 },
    officer: {},
    admin: { home: 4, admin: 3, email: 5 },
    'media-manager': { home: 3, entry: 1, email: 5 },
    president: { home: 1, email: 3 },
    'three-roles': { home: 3, review: 1, entry: 1, events: 1, announce: 1 },
  }

  it.each(RAIL_PERSONA_KEYS)('%s', (key) => {
    expect(countsOf(key)).toEqual(WANT[key])
  })

  it('has a key for every item the person has, and for no other', () => {
    for (const c of railCases()) {
      expect(Object.keys(railCounts(c.person, c.facts, NOW, c.directed)).sort(), c.key).toEqual([...railItemIds(c.person)].sort())
    }
  })

  it('counts Registrations as the entries with a payment pending for an event not past, a child\'s included', () => {
    const c = railCase('parent-pending')
    expect(railCounts(c.person, c.facts, NOW, c.directed).registrations).toBe(2)
    // The same entries once the first event is over: one is left.
    expect(railCounts(c.person, c.facts, new Date('2026-12-16T06:00:00Z'), c.directed).registrations).toBe(1)
  })

  it('counts Membership as 1 when the membership is expired or none, and nothing when it is active', () => {
    const c = railCase('member')
    const at = (status: 'active' | 'expired' | 'none', expiry: string | null) =>
      railCounts(c.person, { ...c.facts, member: { ...c.facts.member!, membership_status: status, membership_expiry: expiry } }, NOW).membership
    expect(at('active', '2027-01-01')).toBeNull()
    expect(at('expired', '2026-11-01')).toBe(1)
    expect(at('none', null)).toBe(1)
    expect(at('active', '2026-12-08')).toBe(1)
  })

  it('counts only the events still to come in Events you direct and Announce an event', () => {
    const c = railCase('three-roles')
    const done = [{ id: 'a', date: '2026-12-08', status: 'upcoming' }, { id: 'b', date: '2026-12-20', status: 'completed' }, { id: 'c', date: '2026-12-09', status: 'upcoming' }]
    expect(railCounts(c.person, c.facts, NOW, done).events).toBe(1)
    const announce = railCounts(c.person, { ...c.facts, announceEvents: [
      { id: 'x', name: 'X', date: '2026-12-08', canAnnounce: true, hasRequest: false },
      { id: 'y', name: 'Y', date: '2026-12-20', canAnnounce: true, hasRequest: true },
      { id: 'z', name: 'Z', date: '2026-12-20', canAnnounce: false, hasRequest: false },
      { id: 'w', name: 'W', date: '2026-12-20', canAnnounce: true, hasRequest: false },
    ] }, NOW).announce
    expect(announce).toBe(1)
  })

  it('leaves out a count that failed and never draws it as 0', () => {
    for (const c of railCases()) {
      const failed = railCounts(c.person, NO_FACTS, NOW, [])
      for (const id of railItemIds(c.person)) expect(failed[id], `${c.key} ${id}`).toBeNull()
    }
  })

  it('leaves out a count of 0', () => {
    const c = railCase('admin')
    const counts = railCounts(c.person, { ...c.facts, clubRequests: 0, eventsInReview: 0, announceRequests: 0, notDelivered: 0 }, NOW)
    expect(counts.admin).toBeNull()
    expect(counts.email).toBeNull()
  })

  it('has Review queue and Waiting for an admin each count only the queue that is the person\'s', () => {
    const regional = railCase('regional-rep')
    expect(railCounts(regional.person, { ...regional.facts, reviewItem: 'admin' }, NOW).review).toBeNull()
    const admin = railCase('admin')
    expect(railCounts({ ...admin.person, role: 'lca_officer' }, admin.facts, NOW).admin).toBeNull()
  })

  it('counts Not delivered in Email, as its panel lists it, and in Mail tools only for a person with no Email item', () => {
    const mm = railCase('media-manager')
    const both = railCounts(mm.person, mm.facts, NOW)
    expect(both.mail).toBeNull()
    expect(both.email).toBe(5)
    const groups = railGroups(mm.person)
    expect(groupCount(groups.find((g) => g.id === 'mail')!, both)).toBe(5)
    expect(railCounts({ ...mm.person, sendsNewsletter: false }, mm.facts, NOW).mail).toBe(4)
    const admin = railCase('admin')
    expect(railCounts(admin.person, admin.facts, NOW).email).toBe(5)
  })

  it('has Announce an event count nothing unless both switches are on', () => {
    const c = railCase('club-rep')
    expect(railCounts(c.person, c.facts, NOW).announce).toBe(2)
    expect(railCounts(c.person, { ...c.facts, announceOn: false }, NOW).announce).toBeNull()
  })

  it('counts nothing for Family, My club, Clubs in your region, Board inbox, Profile and Security', () => {
    for (const c of railCases()) {
      const counts = railCounts(c.person, c.facts, NOW, c.directed)
      for (const id of ['family', 'club', 'clubs', 'inbox', 'profile', 'security'] as const) if (id in counts) expect(counts[id], `${c.key} ${id}`).toBeNull()
    }
  })
})

describe('what a count says aloud, and a phone\'s tab', () => {
  it('names an item with its count, so the count is never only in a pill', () => {
    expect(itemSpokenName({ id: 'review', label: 'Review queue' }, 4)).toBe('Review queue, 4 waiting')
    expect(itemSpokenName({ id: 'review', label: 'Review queue' }, 1200)).toBe('Review queue, 1,200 waiting')
    expect(itemSpokenName({ id: 'review', label: 'Review queue' }, null)).toBe('Review queue')
  })

  it('sums a group\'s counts for a tab, and shows none when none is known', () => {
    const c = railCase('media-manager')
    const counts = railCounts(c.person, c.facts, NOW, c.directed)
    const groups = railGroups(c.person)
    expect(groups.map((g) => [g.id, groupCount(g, counts)])).toEqual([['me', 3], ['board', 1], ['mail', 5], ['account', null]])
    expect(groupCount(groups[0], {})).toBeNull()
  })
})
