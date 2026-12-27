// test/unit/rail-address.test.ts
//
// The addresses of My LCA once the rail is on (decision 126):
// src/components/dashboard/rail/railAddress.ts. Every tab of today and of
// before decision 112, and every "#" part src/components/dashboard/dashboardTabs.ts
// knows, opens the item that now holds what it held; a "#" part wins over
// ?tab=; every other parameter is kept; an item the person does not have opens
// Home; and the Membership card's address in the navigation model opens the
// Membership item, not a route that does not exist.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ANCHOR_TABS, OLD_TABS, ROLE_SECTIONS, TAB_ORDER, roleSectionId } from '@/components/dashboard/dashboardTabs'
import {
  ANCHOR_ITEMS,
  RAIL_ITEM_IDS,
  ROLE_ITEM_IDS,
  TAB_ITEMS,
  isRailItemId,
  itemForAnchor,
  railItemFromAddress,
  searchForItem,
  type RailItemId,
} from '@/components/dashboard/rail/railAddress'
import { railItemIds } from '@/components/dashboard/rail/railModel'
import { FEATURES } from '@/lib/features'
import { navEntry } from '@/lib/nav'
import { railCase, railCases } from './fixtures/railPersonas'

const ALL: ReadonlyArray<RailItemId> = RAIL_ITEM_IDS
/** The items of a person who has every one, in the rail's own order: Me, the roles, Account. */
const ORDERED: ReadonlyArray<RailItemId> = ['home', 'registrations', 'membership', 'family', 'admin', 'email', 'inbox', 'entry', 'review', 'clubs', 'events', 'club', 'announce', 'mail', 'profile', 'security', 'support']
const ROOT = resolve(__dirname, '../..')

describe('the items', () => {
  it('are the eighteen the rail has (Payments among them, there only with the memberPayments switch on), with the ids ?tab= names', () => {
    expect([...RAIL_ITEM_IDS]).toEqual(['home', 'registrations', 'membership', 'family', 'club', 'announce', 'events', 'review', 'clubs', 'inbox', 'entry', 'admin', 'email', 'mail', 'profile', 'security', 'payments', 'support'])
    expect(isRailItemId('review')).toBe(true)
    expect(isRailItemId('overview')).toBe(false)
    expect(isRailItemId(null)).toBe(false)
    expect(isRailItemId('')).toBe(false)
  })

  it('hold the role items together, none of Me or Account', () => {
    expect([...ROLE_ITEM_IDS].sort()).toEqual(['admin', 'announce', 'club', 'clubs', 'email', 'entry', 'events', 'inbox', 'mail', 'review'])
    for (const id of ['home', 'registrations', 'membership', 'family', 'profile', 'security', 'support'] as const) expect(ROLE_ITEM_IDS).not.toContain(id)
  })
})

describe('every tab, today\'s and before', () => {
  it('has an item for each of the four tabs of today and for each tab of before decision 112', () => {
    for (const tab of TAB_ORDER) expect(Object.hasOwn(TAB_ITEMS, tab), tab).toBe(true)
    for (const tab of Object.keys(OLD_TABS)) expect(Object.hasOwn(TAB_ITEMS, tab), tab).toBe(true)
    expect(Object.keys(TAB_ITEMS).sort()).toEqual([...TAB_ORDER, ...Object.keys(OLD_TABS)].sort())
  })

  it.each([
    ['overview', 'home'],
    ['profile', 'profile'],
    ['security', 'security'],
    ['admin', 'admin'],
    ['board', 'inbox'],
    ['region', 'review'],
    ['tournaments', 'events'],
    ['club', 'club'],
    ['mail', 'mail'],
    ['membership', 'membership'],
    ['registrations', 'registrations'],
    ['family', 'family'],
    ['support', 'support'],
  ] as const)('?tab=%s opens %s', (tab, item) => {
    expect(railItemFromAddress(`?tab=${tab}`, '', ALL)).toBe(item)
    expect(TAB_ITEMS[tab]).toBe(item)
  })

  it('opens the first role item for ?tab=roles, by the person\'s own order', () => {
    expect(TAB_ITEMS.roles).toBe('first-role')
    expect(railItemFromAddress('?tab=roles', '', ORDERED)).toBe('admin')
    expect(ORDERED.filter((id) => ROLE_ITEM_IDS.includes(id))).toEqual([...ROLE_ITEM_IDS])
    const byPerson = Object.fromEntries(railCases().map((c) => [c.key, railItemFromAddress('?tab=roles', '', railItemIds(c.person))]))
    expect(byPerson).toEqual({
      member: 'home', // no role: the tab is not theirs
      'parent-pending': 'home',
      'new-member': 'home',
      'adult-player': 'home',
      'club-rep': 'club',
      'regional-rep': 'inbox',
      'tournament-director': 'events',
      'board-member': 'inbox',
      officer: 'admin',
      admin: 'admin',
      'media-manager': 'inbox',
      president: 'admin',
      'three-roles': 'inbox',
    })
  })

  it('opens an item named by its own id', () => {
    for (const id of RAIL_ITEM_IDS) expect(railItemFromAddress(`?tab=${id}`, '', ALL), id).toBe(id)
  })

  it('opens Home for no tab, an unknown tab and ?tab=home', () => {
    expect(railItemFromAddress('', '', ALL)).toBe('home')
    expect(railItemFromAddress('?tab=nonsense', '', ALL)).toBe('home')
    expect(railItemFromAddress('?tab=', '', ALL)).toBe('home')
    expect(railItemFromAddress('?tab=constructor', '', ALL)).toBe('home')
    expect(railItemFromAddress('?tab=home', '', ALL)).toBe('home')
  })
})

describe('every "#" part', () => {
  it('is mapped: each part ANCHOR_TABS knows, and each role part, has an item', () => {
    for (const anchor of Object.keys(ANCHOR_TABS)) expect(Object.hasOwn(ANCHOR_ITEMS, anchor), anchor).toBe(true)
    for (const section of ROLE_SECTIONS) expect(Object.hasOwn(ANCHOR_ITEMS, roleSectionId(section)), section).toBe(true)
    expect(Object.keys(ANCHOR_ITEMS).sort()).toEqual(Object.keys(ANCHOR_TABS).sort())
    for (const item of Object.values(ANCHOR_ITEMS)) expect(RAIL_ITEM_IDS).toContain(item)
  })

  it('keeps each part in a place its tab had it: a part of the Overview tab is on Home, Membership or Registrations, and so on', () => {
    const tabOf: Record<string, ReadonlyArray<RailItemId>> = {
      overview: ['home', 'membership', 'registrations'],
      profile: ['profile', 'family'],
      security: ['security', 'support'],
      roles: ['admin', 'inbox', 'entry', 'review', 'clubs', 'events', 'club', 'mail', 'email'],
    }
    for (const [anchor, tab] of Object.entries(ANCHOR_TABS)) expect(tabOf[tab], `${anchor} on ${tab}`).toContain(ANCHOR_ITEMS[anchor])
  })

  it.each([
    ['attention', 'home'],
    ['your-tools-heading', 'home'],
    ['your-tools-help', 'home'],
    ['your-tools-anything-else', 'home'],
    ['membership', 'membership'],
    ['registrations', 'registrations'],
    ['profile', 'profile'],
    ['email', 'profile'],
    ['firstName', 'profile'],
    ['lastName', 'profile'],
    ['fullName', 'profile'],
    ['emailChangePassword', 'profile'],
    ['family', 'family'],
    ['child-name', 'family'],
    ['security', 'security'],
    ['currentPassword', 'security'],
    ['newPassword', 'security'],
    ['confirmNewPassword', 'security'],
    ['support', 'support'],
    ['region-clubs', 'clubs'],
    ['board-photo-heading', 'entry'],
    ['board-entry-prompt-heading', 'entry'],
    ['newsletter-card-heading', 'email'],
    ['role-admin', 'admin'],
    ['role-board', 'inbox'],
    ['role-region', 'review'],
    ['role-tournaments', 'events'],
    ['role-club', 'club'],
    ['role-mail', 'mail'],
  ] as const)('#%s opens %s', (anchor, item) => {
    expect(itemForAnchor(anchor)).toBe(item)
    expect(itemForAnchor(`#${anchor}`)).toBe(item)
    expect(railItemFromAddress('', `#${anchor}`, ALL)).toBe(item)
  })

  it('knows nothing of a part it has not heard of, or one that is badly written', () => {
    expect(itemForAnchor('nothing-here')).toBeNull()
    expect(itemForAnchor('#')).toBeNull()
    expect(itemForAnchor('%E0%A4%A')).toBeNull()
    expect(itemForAnchor('toString')).toBeNull()
    expect(railItemFromAddress('', '#nothing-here', ALL)).toBe('home')
  })

  it('lets a "#" part win over ?tab=', () => {
    expect(railItemFromAddress('?tab=profile', '#security', ALL)).toBe('security')
    expect(railItemFromAddress('?tab=roles', '#family', ALL)).toBe('family')
    expect(railItemFromAddress('?tab=membership', '#region-clubs', ALL)).toBe('clubs')
  })

  it('goes on to ?tab= when the part is an item the person does not have, and to Home when that is not theirs either', () => {
    const member = railItemIds(railCase('member').person)
    expect(railItemFromAddress('?tab=support', '#region-clubs', member)).toBe('support')
    expect(railItemFromAddress('', '#region-clubs', member)).toBe('home')
    expect(railItemFromAddress('?tab=region', '', member)).toBe('home')
    expect(railItemFromAddress('?tab=email', '', member)).toBe('home')
  })

  it('opens the Board inbox for the Board entry parts of a Board holder who has no entry item, and Home for someone with no Board part', () => {
    const noEntry = railItemIds({ ...railCase('officer').person, seats: 0, role: 'lca_officer' }).filter((id) => id !== 'entry')
    expect(noEntry).toContain('inbox')
    const noItem = railItemIds({ ...railCase('officer').person, seats: 0, role: 'lca_officer' })
    expect(noItem).not.toContain('entry')
    for (const part of ['board-photo-heading', 'board-entry-prompt-heading']) {
      expect(railItemFromAddress('', `#${part}`, noItem), part).toBe('inbox')
      expect(railItemFromAddress('', `#${part}`, railItemIds(railCase('board-member').person)), part).toBe('entry')
      expect(railItemFromAddress('', `#${part}`, railItemIds(railCase('member').person)), part).toBe('home')
    }
  })

  it('opens Family for the old address of Add your children and the My LCA menu\'s Family row', () => {
    expect(railItemFromAddress('?family=setup', '#family', ALL)).toBe('family')
    expect(railItemFromAddress('?tab=profile', '#family', ALL)).toBe('family')
    expect(railItemFromAddress('?tab=roles', '#region-clubs', ALL)).toBe('clubs')
  })
})

describe('the query, kept', () => {
  it('names the item, keeps every other parameter, and names Home by no tab at all', () => {
    expect(searchForItem('', 'review')).toBe('?tab=review')
    expect(searchForItem('?family=setup', 'family')).toBe('?family=setup&tab=family')
    expect(searchForItem('?tab=review&family=setup', 'home')).toBe('?family=setup')
    expect(searchForItem('?tab=review', 'home')).toBe('')
    expect(searchForItem('?tab=profile&x=1', 'support')).toBe('?tab=support&x=1')
  })

  it('opens again the item it was made for', () => {
    for (const id of RAIL_ITEM_IDS) expect(railItemFromAddress(searchForItem('?family=setup', id), '', ALL), id).toBe(id)
  })
})

describe('the Membership card\'s address', () => {
  it('opens the Membership item: the navigation model points at ?tab=membership, not at /dashboard/you', () => {
    const entry = navEntry('membershipCard', { ...FEATURES, newMembership: true })
    expect(entry.href).toBe('/dashboard?tab=membership')
    const nav = readFileSync(join(ROOT, 'src/lib/nav.ts'), 'utf8')
    expect(nav).not.toContain("'/dashboard/you'")
    const [path, search] = entry.href!.split('?')
    expect(path).toBe('/dashboard')
    expect(railItemFromAddress(`?${search}`, '', ALL)).toBe('membership')
  })

  it('goes to a route: /dashboard is one, and /dashboard/you is not', () => {
    const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
    expect(app).toMatch(/path="\/dashboard"/)
    expect(app).not.toMatch(/path="\/dashboard\/you"/)
  })
})
