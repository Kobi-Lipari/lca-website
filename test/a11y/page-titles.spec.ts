// test/a11y/page-titles.spec.ts
//
// The names, titles and breadcrumbs of the public pages, read in a built
// site (src/lib/pageNames.ts is the one table behind them):
//
// - the browser tab reads "<Page name> | Louisiana Chess Association", with
//   the page's name in sentence case and no middle dot;
// - the page's heading is its name;
// - each page has its own meta description, 120 to 160 characters, and no two
//   pages share one;
// - the breadcrumb is Home, the section when the page has one, then the page;
//   the State champions page is not under About; the sign-in pages have none.
import { PAGES, type PageKey } from '../../src/lib/pageNames'
import { expect, openDrawn, test } from './support'

interface Route {
  readonly route: string
  readonly page: PageKey
  /** The heading is the page's name (the Annual meeting page's heading is the title the board sets). */
  readonly h1?: boolean
  /** Needs the new navigation, so the a11y-on build only. */
  readonly chrome?: boolean
}

const ROUTES: readonly Route[] = [
  { route: '/tournaments', page: 'tournaments' },
  { route: '/clubs', page: 'clubs' },
  { route: '/champions', page: 'champions' },
  { route: '/membership', page: 'membership' },
  { route: '/about', page: 'about' },
  { route: '/history', page: 'history' },
  { route: '/history/longer', page: 'longerHistory' },
  { route: '/governance/board', page: 'board' },
  { route: '/governance/bylaws', page: 'bylaws' },
  { route: '/governance/minutes', page: 'minutes' },
  { route: '/meeting', page: 'annualMeeting', h1: false },
  { route: '/scholastic', page: 'scholastic' },
  { route: '/news', page: 'news' },
  { route: '/contact', page: 'contact' },
  { route: '/support', page: 'support' },
  { route: '/search', page: 'search', chrome: true },
  { route: '/login', page: 'login' },
  { route: '/register', page: 'register' },
  { route: '/forgot-password', page: 'forgotPassword' },
  { route: '/scanner', page: 'scanner' },
  { route: '/run-a-tournament', page: 'runTournament' },
]

test.use({ reducedMotion: 'reduce' })

const seen = new Map<string, string>()

for (const { route, page: key, h1 = true, chrome = false } of ROUTES) {
  test(`${route}: tab title, heading, meta description and breadcrumb follow the page's entry`, async ({ page }, testInfo) => {
    test.skip(chrome && testInfo.project.name !== 'a11y-on', 'the Search page needs the new navigation')
    await page.setViewportSize({ width: 1280, height: 900 })
    await openDrawn(page, route, [page.locator('h1')])
    const info = PAGES[key]
    const name = h1 ? info.name : (await page.locator('h1').first().innerText()).trim()

    await expect(page).toHaveTitle(`${name} | Louisiana Chess Association`)
    expect(await page.title()).not.toContain('·')
    if (h1) await expect(page.locator('h1').first()).toHaveText(info.name)

    const description = await page.locator('head meta[name="description"]').first().getAttribute('content')
    expect(description, 'meta description').toBe(info.description)
    expect(description!.length).toBeGreaterThanOrEqual(120)
    expect(description!.length).toBeLessThanOrEqual(160)
    const other = seen.get(description!)
    expect(other, `${route} shares its description with ${other}`).toBeUndefined()
    seen.set(description!, route)

    const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
    if ('noTrail' in info) {
      await expect(crumbs).toHaveCount(0)
      return
    }
    const steps = (await crumbs.locator('li').allInnerTexts()).map((s) => s.trim())
    expect(steps[0], 'first step').toBe('Home')
    expect(steps[steps.length - 1], 'last step').toBe(name)
    expect(steps.length, 'steps').toBe('section' in info ? 3 : 2)
  })
}

test('/champions reads Home, State champions, and is not under About', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await openDrawn(page, '/champions', [page.locator('h1')])
  const steps = (await page.getByRole('navigation', { name: 'Breadcrumb' }).locator('li').allInnerTexts()).map((s) => s.trim())
  expect(steps).toEqual(['Home', 'State champions'])
})

for (const width of [1280, 390]) {
  for (const route of ['/', '/tournaments', '/clubs']) {
    test(`${route} at ${width}: every link, to /membership and /contact included, has an accessible name`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await openDrawn(page, route, [page.locator('h1')])
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Accessibility.enable')
      const { nodes } = await cdp.send('Accessibility.getFullAXTree')
      const unnamed = nodes.filter((n) => n.role?.value === 'link' && !n.ignored && !String(n.name?.value ?? '').trim())
      expect(unnamed.map((n) => n.backendDOMNodeId)).toEqual([])
      await cdp.detach()
    })
  }
}

test('the HTML the server sends holds each page\'s own title, description and address before any script runs', async ({ request }) => {
  for (const [key, info] of Object.entries(PAGES).filter(([name]) => name !== 'home')) {
    const response = await request.get(info.path)
    expect(response.status(), key).toBe(200)
    expect(response.headers()['x-frame-options'], key).toBe('SAMEORIGIN')
    const html = await response.text()
    expect(html, key).toContain(`<title>${info.name} | Louisiana Chess Association</title>`)
    expect(html, key).toContain(`content="${info.description}"`)
    const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1] ?? ''
    expect(new URL(canonical).pathname, key).toBe(info.path)
  }
  // The home page has the association's name alone and its own address; an address the site does not have answers 404.
  for (const [path, status] of [['/', 200], ['/no-such-page', 404]] as const) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(status)
    const html = await response.text()
    expect(html, path).toContain('<title>Louisiana Chess Association</title>')
    const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1]
    expect(canonical && new URL(canonical).pathname, path).toBe(path === '/' ? '/' : undefined)
  }
})
