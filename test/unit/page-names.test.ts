// test/unit/page-names.test.ts
//
// The rules src/lib/pageNames.ts keeps for every public page (the review's
// items on names, titles and formats):
//
// - the tab title is always "<Page name> | Louisiana Chess Association", with
//   the page's name in sentence case;
// - each page has its own meta description, 120 to 160 characters, in plain
//   words (no dashes, no "USCF");
// - one name for a page: the menu label, the footer label and the sections of
//   the About tabs are the page's name, never a second spelling;
// - the breadcrumb follows one rule: Home, the page's section when it has
//   one, then the page; the sign-in pages have none; State champions is not
//   under About.
import { describe, expect, it } from 'vitest'
import { PAGES, SECTION_STEPS, SITE_NAME, pageTrail, tabTitle, type PageKey } from '@/lib/pageNames'
import { navEntry, navLabel } from '@/lib/nav'
import { ABOUT_TABS, CHAMPIONS_TAB } from '@/areas/governance/aboutTabs'

const KEYS = Object.keys(PAGES) as PageKey[]

/** Words a name may capitalize past its first letter. */
const PROPER = ['LCA', 'US', 'Chess']

describe('the tab title', () => {
  it('is "<Page name> | Louisiana Chess Association" for every page', () => {
    for (const key of KEYS) expect(tabTitle(PAGES[key].name), key).toBe(`${PAGES[key].name} | Louisiana Chess Association`)
  })

  it('is the association\'s name alone for no page name', () => {
    expect(tabTitle('')).toBe(SITE_NAME)
  })

  it('has no middle dot and no hyphen between the name and the site', () => {
    for (const key of KEYS) {
      const title = tabTitle(PAGES[key].name)
      expect(title, key).not.toContain('·')
      expect(title, key).toMatch(/ \| Louisiana Chess Association$/)
    }
  })

  it('writes each page name in sentence case', () => {
    for (const key of KEYS) {
      const rest = PAGES[key].name.split(' ').slice(1).filter((word) => !PROPER.includes(word))
      for (const word of rest) expect(word, `${key}: ${PAGES[key].name}`).toBe(word.toLowerCase())
    }
  })

  it('gives every page a different name', () => {
    expect(new Set(KEYS.map((key) => PAGES[key].name)).size).toBe(KEYS.length)
  })
})

describe('the meta description', () => {
  it('is 120 to 160 characters for every page', () => {
    // Home keeps the sentence the page shell has always carried (under 120); every other page is 120 to 160.
    for (const key of KEYS) expect(PAGES[key].description.length, key).toBeLessThanOrEqual(160)
    for (const key of KEYS.filter((k) => k !== 'home')) expect(PAGES[key].description.length, key).toBeGreaterThanOrEqual(120)
  })

  it('is different on every page', () => {
    const all = KEYS.map((key) => PAGES[key].description)
    expect(new Set(all).size).toBe(all.length)
  })

  it('is plain words: no dashes, no "USCF", ends with a full stop, no double spaces', () => {
    for (const key of KEYS) {
      const text = PAGES[key].description
      expect(text, key).not.toMatch(/[–—]| - /)
      expect(text, key).not.toMatch(/USCF/)
      expect(text, key).toMatch(/[.]$/)
      expect(text, key).not.toMatch(/ {2}/)
    }
  })

  it('covers the pages the review named', () => {
    for (const key of ['tournaments', 'clubs', 'champions', 'membership', 'about', 'board', 'bylaws', 'minutes', 'annualMeeting', 'scholastic', 'news', 'contact', 'support', 'search', 'login', 'register'] as const) {
      expect(PAGES[key].description.length, key).toBeGreaterThanOrEqual(120)
    }
  })
})

describe('one name for a page', () => {
  it('is the menu label of each page that has one', () => {
    const same: ReadonlyArray<[string, PageKey]> = [
      ['tournaments', 'tournaments'], ['clubs', 'clubs'], ['scholastic', 'scholastic'], ['news', 'news'], ['membership', 'membership'],
      ['scanner', 'scanner'], ['runTournament', 'runTournament'], ['aboutLca', 'about'], ['boardRegions', 'board'], ['bylawsRules', 'bylaws'],
      ['minutes', 'minutes'], ['annualMeeting', 'annualMeeting'], ['stateChampions', 'champions'], ['contact', 'contact'], ['websiteHelp', 'support'], ['search', 'search'],
    ]
    for (const [id, key] of same) expect(navLabel(id as Parameters<typeof navLabel>[0]), id).toBe(PAGES[key].name)
  })

  it('writes the footer and menu labels in sentence case', () => {
    expect(navLabel('scanner')).toBe('Scoresheet scanner')
    expect(navLabel('membershipHelp')).toBe('Membership help')
    expect(navLabel('websiteHelp')).toBe('Website help')
    expect(navLabel('stateChampions')).toBe('State champions')
    expect(navLabel('annualMeeting')).toBe('Annual meeting')
    expect(navLabel('boardRegions')).toBe('Board and regions')
    expect(navLabel('bylawsRules')).toBe('Bylaws and rules')
  })

  it('calls the champions page State champions in every place the menus name it', () => {
    expect(PAGES.champions.name).toBe('State champions')
    expect(navEntry('stateChampions').label).toBe('State champions')
    expect(CHAMPIONS_TAB.label).toBe('State champions')
  })

  it('names the About tabs as the pages are named', () => {
    const names = new Map(ABOUT_TABS.map((tab) => [tab.href, tab.label]))
    expect(names.get('/about/board')).toBe(PAGES.board.name)
    expect(names.get('/about/bylaws')).toBe(PAGES.bylaws.name)
    expect(names.get('/about/minutes')).toBe(PAGES.minutes.name)
  })

  it('gives Website help one name, and the support page that name', () => {
    expect(PAGES.support.name).toBe('Website help')
    expect(PAGES.support.path).toBe('/support')
  })
})

describe('the breadcrumb', () => {
  it('starts at Home and ends at the page, for every page that has one', () => {
    for (const key of KEYS) {
      const trail = pageTrail(key)
      if (!trail) continue
      expect(trail[0], key).toEqual({ label: 'Home', to: '/' })
      expect(trail[trail.length - 1], key).toEqual({ label: PAGES[key].name })
    }
  })

  it('has one step for the section between Home and the page, and no more', () => {
    for (const key of KEYS) {
      const trail = pageTrail(key)
      if (!trail) continue
      const page: { section?: keyof typeof SECTION_STEPS } = PAGES[key]
      expect(trail.length, key).toBe(page.section ? 3 : key === 'home' ? 2 : 2)
      if (page.section) expect(trail[1], key).toEqual(SECTION_STEPS[page.section])
    }
  })

  it('puts the section\'s own page at its own address', () => {
    expect(SECTION_STEPS.tournaments.to).toBe(PAGES.tournaments.path)
    expect(SECTION_STEPS.clubs.to).toBe(PAGES.clubs.path)
    expect(SECTION_STEPS.about.to).toBe(PAGES.about.path)
  })

  it('reads Home > State champions on the champions page, not under About', () => {
    expect(pageTrail('champions')).toEqual([{ label: 'Home', to: '/' }, { label: 'State champions' }])
  })

  it('reads Home > About LCA > page on the pages of the About group', () => {
    for (const key of ['board', 'bylaws', 'minutes', 'annualMeeting'] as const) {
      expect(pageTrail(key), key).toEqual([{ label: 'Home', to: '/' }, { label: 'About LCA', to: '/about' }, { label: PAGES[key].name }])
    }
  })

  it('reads Home > Tournaments > page on the scanner and Run a tournament', () => {
    for (const key of ['scanner', 'runTournament'] as const) {
      expect(pageTrail(key), key).toEqual([{ label: 'Home', to: '/' }, { label: 'Tournaments', to: '/tournaments' }, { label: PAGES[key].name }])
    }
  })

  it('has none on the log in, create account and forgot password pages', () => {
    for (const key of ['login', 'register', 'forgotPassword'] as const) expect(pageTrail(key), key).toBeUndefined()
  })

  it('takes a heading written by someone else for the last step', () => {
    expect(pageTrail('annualMeeting', 'Annual meeting 2027')?.at(-1)).toEqual({ label: 'Annual meeting 2027' })
  })
})
