// The search UI's rules as plain data (WS02 step 10): src/components/search/searchModel.ts.
import { describe, expect, it } from 'vitest'
import type { SearchGroup } from '@domain/contracts/search'
import { FEATURES } from '@/lib/features'
import {
  GROUP_ORDER,
  askable,
  buildGroups,
  flatten,
  isIdLike,
  isNameLike,
  leavesSite,
  localMatches,
  resultsSentence,
  searchAddress,
  tooLong,
  usChessLookup,
} from '@/components/search/searchModel'

const ON = { ...FEATURES, newNav: true, newLook: true, siteSearch: true }

describe('askable', () => {
  it('reads 2 to 64 letters or numbers once normalised, and nothing else', () => {
    expect(askable('Café ')).toBe('cafe')
    expect(askable('a')).toBeNull()
    expect(askable(' - ')).toBeNull()
    expect(askable('x'.repeat(65))).toBeNull()
    expect(askable('Saint Martin')).toBe('st martin')
  })

  it('counts characters as the server does, so a letter outside the basic plane is one, not two', () => {
    // U+10400 and U+10401 are Deseret letters: two characters, four UTF-16 units. The server counts two and asks.
    expect(askable('\u{10400}\u{10401}')).toBe('\u{10428}\u{10429}')
    expect(askable('x'.repeat(64))).toBe('x'.repeat(64))
    expect(askable('\u{10400}'.repeat(64))).not.toBeNull()
    expect(askable('\u{10400}'.repeat(65))).toBeNull()
  })
})

describe('tooLong', () => {
  it('is true only above 64 characters once normalised, so a short or empty text is not too long', () => {
    expect(tooLong('x'.repeat(64))).toBe(false)
    expect(tooLong('x'.repeat(65))).toBe(true)
    expect(tooLong('ab '.repeat(30))).toBe(true)
    expect(tooLong('a')).toBe(false)
    expect(tooLong('')).toBe(false)
    expect(tooLong(' - '.repeat(40))).toBe(false)
  })
})

describe('the US Chess row rule', () => {
  it('takes an eight-digit ID and a name-shaped text, and nothing else', () => {
    expect(isIdLike('12345678')).toBe(true)
    expect(isIdLike('1234567')).toBe(false)
    expect(isNameLike('Paul Morphy')).toBe(true)
    expect(isNameLike("Mary O'Neil-Smith")).toBe(true)
    expect(isNameLike('baton')).toBe(false)
    expect(isNameLike('round 3 pairings 2026')).toBe(false)
  })
  it('sends the text to US Chess only inside the link it builds', () => {
    expect(usChessLookup('Paul Morphy').href).toBe('https://www.uschess.org/datapage/player-search.php?name=Paul%20Morphy')
    expect(usChessLookup('12345678').href).toBe('https://www.uschess.org/msa/MbrDtlMain.php?12345678')
    expect(usChessLookup('x y').label).toBe('Look up a rating on US Chess ↗')
  })
})

describe('what the device matches', () => {
  it('finds pages by label and by the words parents use, never a person', () => {
    const local = localMatches('kids', [], ON)
    expect(local.pages.map((p) => p.title)).toContain('Scholastic')
    expect(localMatches('bylaws', [], ON).pages.length).toBeGreaterThan(0)
    expect(localMatches('zzzz', [], ON)).toEqual({ pages: [], regions: [], tools: [] })
  })
  it('finds a region by its words or a nickname, and the tools by their names', () => {
    expect(localMatches('nola', [], ON).regions.map((r) => r.title)).toEqual(['New Orleans Metro'])
    expect(localMatches('north', [], ON).regions.map((r) => r.title)).toContain('North Louisiana')
    const tools = [{ id: 'admin', title: 'Admin', href: '/admin' }]
    expect(localMatches('adm', tools, ON).tools).toEqual([{ id: 'tool:admin', title: 'Admin', href: '/admin' }])
  })
})

describe('buildGroups and flatten', () => {
  const server: SearchGroup[] = [
    { type: 'results', label: 'Results', items: [{ id: 'r1', title: 'Final', href: '/tournaments/1' }] },
    { type: 'tournaments', label: 'Tournaments', items: [{ id: 't1', title: 'Open', href: '/tournaments/2', tag: { label: 'Opens soon', tone: 'soon' } }] },
    { type: 'clubs', label: 'Clubs', items: [1, 2, 3, 4, 5].map((n) => ({ id: `c${n}`, title: `Club ${n}`, href: `/clubs/${n}` })) },
  ]
  it('orders groups, puts regions in front of clubs at five rows, and drops empty groups', () => {
    const local = localMatches('nola', [{ id: 'admin', title: 'Admin', href: '/admin' }], ON)
    const groups = buildGroups(server, { ...local, tools: [{ id: 'tool:x', title: 'X', href: '/x' }] })
    expect(groups.map((g) => g.type)).toEqual(['tournaments', 'clubs', 'results', 'tools'])
    const clubs = groups.find((g) => g.type === 'clubs')!
    expect(clubs.items).toHaveLength(5)
    expect(clubs.items[0].title).toBe('New Orleans Metro')
    expect(GROUP_ORDER[GROUP_ORDER.length - 1]).toBe('tools')
  })
  it('puts the US Chess row last, for a name or an ID only', () => {
    const groups = buildGroups(server, { pages: [], regions: [], tools: [] })
    expect(flatten(groups, 'club').some((r) => r.lookup)).toBe(false)
    const rows = flatten(groups, 'Paul Morphy')
    expect(rows[rows.length - 1]).toMatchObject({ lookup: true, external: true })
    expect(flatten(groups, '12345678').at(-1)?.lookup).toBe(true)
  })
})

describe('small helpers', () => {
  it('says the count in words', () => {
    expect(resultsSentence(0)).toBe('No results')
    expect(resultsSentence(1)).toBe('1 result')
    expect(resultsSentence(7)).toBe('7 results')
  })
  it('knows a row that leaves the site and builds /search addresses', () => {
    expect(leavesSite({ href: 'https://example.org' })).toBe(true)
    expect(leavesSite({ href: '/clubs', external: true })).toBe(true)
    expect(leavesSite({ href: '/clubs' })).toBe(false)
    expect(searchAddress('  ')).toBe('/search')
    expect(searchAddress('a b', 'clubs')).toBe('/search?q=a+b&type=clubs')
  })
})
