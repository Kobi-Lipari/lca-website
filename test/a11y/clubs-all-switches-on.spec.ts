// test/a11y/clubs-all-switches-on.spec.ts
//
// The look and feel review's ten switches read together, as the live site ships them: calmSurfaces, eventRegister,
// scoreboard, quietHeader, goldForAction, loadingShapes, centeredForms, clubProfile, clubCards and clubsOwnMap. Each was read
// on its own when it was built; here they are on at once. The accessibility builds keep the ten off unless a build names them
// (A11Y_UNLESS_NAMED in src/lib/features.ts), so the older specs read the pages they were written for, and this spec serves
// the build's own switches file with all ten turned on. At 390 and 1280 pixels, light and dark: axe finds nothing under the
// WCAG 2.0, 2.1 and 2.2 A and AA rules, and nothing scrolls sideways, on the club list, its map and a club's page (the clubs
// build). test/a11y/all-switches-on.spec.ts reads the a11y-on build's pages the same way.
//
// Reads only. Every club here is made up; the towns are real, so the map has places for them.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'
import { A11Y_CLUBS_VARIANT } from './global-setup'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const TEN = ['calmSurfaces', 'eventRegister', 'scoreboard', 'quietHeader', 'goldForAction', 'loadingShapes', 'centeredForms', 'clubProfile', 'clubCards', 'clubsOwnMap'] as const

/** Serves the build's switches file with the ten turned on. The accessibility builds hold each off exactly once. */
async function turnOn(page: Page): Promise<void> {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    let body = await response.text()
    for (const name of TEN) {
      const found = body.split(`${name}:!1`).length - 1
      if (found !== 1) throw new Error(`expected ${name}:!1 once in the switches file, found it ${found} times`)
      body = body.replace(`${name}:!1`, `${name}:!0`)
    }
    await route.fulfill({ response, body })
  })
}

async function read(page: Page, what: string, found: string[]): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${what}: sideways scroll`).toBeLessThanOrEqual(0)
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  for (const v of results.violations) for (const n of v.nodes) found.push(`${what} ${v.id}: ${n.target.map(String).join(' ')} :: ${n.html.replace(/\s+/g, ' ').slice(0, 160)} :: ${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 220)}`)
}

const row = (slug: string, name: string, city: string, point: [number, number], statement: string | null) => ({
  id: slug, name, city, meeting_schedule: statement, color: '#1f4e79', image_url: null, region: 'North Louisiana', latitude: null, longitude: null,
  slug, statement, description: null, point: { latitude: point[0], longitude: point[1] }, weekend_play: false, scholastic_friendly: false,
})
const CLUBS = [
  row('example-anvil-club', 'Example Anvil Club', 'Shreveport', [32.52, -93.75], 'Saturdays 10:00 AM at Example Library. Wednesdays 6:00 PM at Example Cafe.'),
  row('example-bishops-club', 'Example Bishops Club', 'Shreveport', [32.45, -93.72], null),
  row('example-queens-club', 'Example Queens Club', 'New Orleans', [29.95, -90.07], '1st, 3rd and 5th Tuesday evenings at 5:30 PM at Example Hall.'),
]
const CLUB = {
  club: { id: 'c-full', slug: 'example-full-club', name: 'Example Full Club', city: 'Example City', region: 'North Louisiana', color: '#2e6b4f', logo: null },
  sections: ['about', 'when_and_where', 'events', 'news', 'contact'],
  about: {
    text: 'We have met in Example City for years, and most Saturdays a dozen of us play long games.', cost: 'Free.', welcome: 'All ages and all levels.',
    facebook: 'https://www.facebook.com/example-chess-club', website: 'https://example.org/chess', other: null, weekend_play: true, scholastic_friendly: true,
  },
  statement: { text: 'Saturdays 10:00 AM at Example Library. Wednesdays 6:00 PM at Example Cafe.', told: 'Last checked Nov 2026' },
  places: [
    { name: 'Example Library', street: '1 Example Street, Example City', note: 'Meeting room past the front desk.', latitude: 30.1, longitude: -91.2 },
    { name: 'Example Cafe', street: null, note: null, latitude: null, longitude: null },
  ],
  contact: { name: null, goes_to: 'club' }, suggestion: { goes_to: 'club_rep' }, rep_wanted: false, people: [], photos: [],
  events: [{ id: 'e-example', name: 'Example Open', date: '2026-12-05', end_date: null, status: 'upcoming', registration_status: 'open', max_players: 40, registered_count: 12 }],
  news: [{ id: 'n-example', title: 'Example news', excerpt: 'Made up.', news_date: '2026-11-01' }],
  nearest: [{ name: 'Example Bishops Club', city: 'Shreveport', slug: 'example-bishops-club', statement: null, distance: 'about 12 mi', logo: null }],
}

test.use({ reducedMotion: 'reduce' })

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test.describe(`all ten on, ${colorScheme} at ${width}`, () => {
      test.use({ colorScheme, viewport: { width, height: 900 } })

      test('the club list, its map and a club\'s page', async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== A11Y_CLUBS_VARIANT.name, 'the clubs pages are drawn on the clubs build alone')
        test.setTimeout(120_000)
        await turnOn(page)
        await page.route('**/api/clubs', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ clubs: CLUBS }) }))
        await page.route(`**/api/clubs/${CLUB.club.slug}/page`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(CLUB) }))
        const found: string[] = []
        const list = page.getByRole('list', { name: 'Clubs, A to Z' })
        await openDrawn(page, '/clubs', [page.getByRole('heading', { level: 1, name: 'Clubs', exact: true }), list.getByRole('link', { name: /^Example Bishops Club/ })])
        await expect(page.locator('html[data-calm-surfaces]')).toHaveCount(1)
        await read(page, 'the club list', found)
        if (width < 640) await page.getByRole('button', { name: 'Map', exact: true }).click()
        await expect(page.getByRole('group', { name: 'Map of the clubs' }).getByRole('button', { name: 'Shreveport, 2 clubs' })).toBeVisible()
        await read(page, 'the club map', found)
        await openDrawn(page, `/clubs/${CLUB.club.slug}`, [page.getByRole('heading', { level: 1, name: CLUB.club.name, exact: true }), page.locator('[data-slot="club-facts"]')])
        await read(page, 'a club\'s page', found)
        expect(found, found.join('\n')).toEqual([])
      })
    })
  }
}
