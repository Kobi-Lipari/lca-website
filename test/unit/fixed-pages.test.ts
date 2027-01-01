// test/unit/fixed-pages.test.ts
//
// Every public page in src/lib/pageNames.ts has its function file, at the
// page's own address and serving the page's own entry, so the HTML the server
// sends and the page the app draws take their title and description from the
// one table. And every one of them is an address the app serves today: a
// route written with that path in src/App.tsx, open to a visitor who is not
// signed in, whose switch is on. So a page switched off fails here until its
// entry and its file go too.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES, type FeatureName } from '@/lib/features'
import { PAGES, type PageInfo, type PageKey } from '@/lib/pageNames'
import { fixedPagePaths } from '../../functions/utils/fixedPage'

const ROOT = join(__dirname, '../..')
const APP = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
const KEYS = (Object.keys(PAGES) as PageKey[]).filter((key) => key !== 'home')
const fileOf = (key: PageKey) => `functions${PAGES[key].path}.ts`

/** The switches a page needs on to be drawn at its address, where it has any. */
const NEEDS: Partial<Record<PageKey, FeatureName[]>> = {
  records: ['recordsPage'], board: ['newAbout'], bylaws: ['newAbout'], minutes: ['newAbout'], champions: ['championsPage'], sponsor: ['becomeSponsor'],
  search: ['siteSearch'], suggestClub: ['newClubs'], results: ['newNews'], join: ['joinPath'], give: ['newMembership'],
}

/** Every file under functions/ that serves a fixed page. */
function fixedPageFiles(dir = join(ROOT, 'functions')): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return ['api', 'utils', 'db'].includes(entry.name) ? [] : fixedPageFiles(path)
    return /= fixedPage\(/.test(readFileSync(path, 'utf8')) ? [relative(ROOT, path)] : []
  })
}

describe('the fixed pages', () => {
  it.each(KEYS)('%s has its function file, serving its own entry', (key) => {
    expect(existsSync(join(ROOT, fileOf(key))), fileOf(key)).toBe(true)
    expect(readFileSync(join(ROOT, fileOf(key)), 'utf8')).toContain(`export const onRequestGet = fixedPage('${key}')`)
  })

  it('have no function file but these', () => {
    expect(fixedPageFiles().sort()).toEqual(KEYS.map(fileOf).sort())
  })

  it.each(KEYS)('%s is an address the app serves to a visitor, with its switch on', (key) => {
    const line = APP.split('\n').find((text) => text.includes(`<Route path="${PAGES[key].path}" element=`) && !text.includes('<Navigate'))
    expect(line, PAGES[key].path).toBeDefined()
    expect(line).not.toMatch(/ProtectedRoute|<RedirectKeepingQuery/)
    for (const name of NEEDS[key] ?? []) expect(FEATURES[name], `${key} needs ${name}`).toBe(true)
    // A switch the route's own line asks for is one of those named above.
    const asked = /^\s*\{FEATURES\.(\w+) &&/.exec(line ?? '')?.[1]
    if (asked) expect(NEEDS[key], key).toContain(asked)
  })

  it('are in the sitemap by address, but the home page, Search, which asks not to be listed, and Minutes, whose place Records has taken', () => {
    const paths = fixedPagePaths()
    expect(paths).toEqual(KEYS.filter((key) => key !== 'search' && key !== 'minutes').map((key) => PAGES[key].path))
    expect(paths).not.toContain('/')
    expect((PAGES.minutes as PageInfo).movedTo).toBe(PAGES.records.path)
    expect(paths.filter((path) => /^\/(admin|dashboard|account|workspace|board|manage|my|family|renew)(\/|$)/.test(path))).toEqual([])
    // The page's own noindex tag and the table's mark go together.
    expect((PAGES.search as PageInfo).noIndex).toBe(true)
    expect(readFileSync(join(ROOT, 'src/pages/SearchPage.tsx'), 'utf8')).toContain("name: 'robots', content: 'noindex")
  })
})
