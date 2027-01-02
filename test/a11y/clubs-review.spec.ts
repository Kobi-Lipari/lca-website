// test/a11y/clubs-review.spec.ts
//
// The club page as a profile (clubProfile), the directory's rows to scan (clubCards) and the site's own map of the clubs
// (clubsOwnMap), read on the clubs build (the a11y-clubs project) before any of the three is turned on. The site ships them
// off, so the spec serves the build's own switches file with the three turned on, as holdTodaysHome in support.ts turns one
// off, and no build of its own is needed. At 1280 by 800, 390 by 844 and 320 by 568, in the light and the dark look: nothing
// scrolls sideways, every control of the header is at least 44 pixels tall, and axe finds nothing on a full club, on a club
// that has said little, on the list, on the map and with a town's card open.
// Every club here is made up; the towns are real, so the map has places for them.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'
import { A11Y_CLUBS_VARIANT } from './global-setup'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [[1280, 800], [390, 844], [320, 568]] as const
const SCHEMES = ['light', 'dark'] as const

test.use({ reducedMotion: 'reduce' })

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== A11Y_CLUBS_VARIANT.name, 'the clubs pages are drawn on the clubs build alone')
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    let text = await response.text()
    for (const name of ['clubProfile', 'clubCards', 'clubsOwnMap']) {
      const found = text.match(new RegExp(`${name}:!1`, 'g')) ?? []
      if (found.length !== 1) throw new Error(`expected ${name}:!1 once in the switches file, found it ${found.length} times`)
      text = text.replace(`${name}:!1`, `${name}:!0`)
    }
    await route.fulfill({ response, body: text })
  })
})

const row = (slug: string, name: string, city: string, point: [number, number], statement: string | null) => ({
  id: slug, name, city, meeting_schedule: statement, color: '#1f4e79', image_url: null, region: 'North Louisiana', latitude: null, longitude: null,
  slug, statement, description: null, point: { latitude: point[0], longitude: point[1] }, weekend_play: false, scholastic_friendly: false,
})
const CLUBS = [
  row('example-anvil-club', 'Example Anvil Club', 'Shreveport', [32.52, -93.75], 'Saturdays 10:00 AM at Example Library. Wednesdays 6:00 PM at Example Cafe.'),
  row('example-bishops-club', 'Example Bishops Club', 'Shreveport', [32.45, -93.72], null),
  row('example-castles-club', 'Example Castles and Everything Else Homeschool Chess Club', 'Monroe', [32.51, -92.12], 'Meets monthly at Example Hall. Bring a board.'),
  row('example-queens-club', 'Example Queens Club', 'New Orleans', [29.95, -90.07], '1st, 3rd and 5th Tuesday evenings at 5:30 PM at Example Hall.'),
]

const nearest = [
  { name: 'Example Bishops Club', city: 'Shreveport', slug: 'example-bishops-club', statement: null, distance: 'about 12 mi', logo: null },
  { name: 'Example Queens Club', city: 'New Orleans', slug: 'example-queens-club', statement: 'Wednesdays during summer at 1:00 PM.', distance: 'about 39 mi', logo: null },
]
const FULL = {
  club: { id: 'c-full', slug: 'example-full-club', name: 'Example Castles and Everything Else Homeschool Chess Club', city: 'Example City', region: 'North Louisiana', color: '#2e6b4f', logo: null },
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
  nearest,
}
const LITTLE = {
  ...FULL,
  club: { ...FULL.club, id: 'c-little', slug: 'example-little-club', name: 'Example Little Club' },
  sections: ['when_and_where', 'contact'],
  about: { text: null, cost: null, welcome: null, facebook: null, website: null, other: null, weekend_play: false, scholastic_friendly: false },
  statement: { text: null, told: '' }, places: [FULL.places[0]], contact: { name: null, goes_to: 'region' }, suggestion: { goes_to: 'region' }, events: [], news: [],
}

async function clean(page: Page, what: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${what} scrolls sideways`).toBeLessThanOrEqual(0)
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), what).toEqual([])
}

for (const [width, height] of SIZES) {
  for (const colorScheme of SCHEMES) {
    test.describe(`${width} ${colorScheme}`, () => {
      test.use({ colorScheme, viewport: { width, height } })

      for (const answer of [FULL, LITTLE]) {
        test(`the profile of ${answer.club.slug}`, async ({ page }) => {
          await page.route(`**/api/clubs/${answer.club.slug}/page`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answer) }))
          const h1 = page.getByRole('heading', { level: 1, name: answer.club.name, exact: true })
          await openDrawn(page, `/clubs/${answer.club.slug}`, [h1, page.locator('[data-slot="club-facts"]')])
          const header = page.locator('[data-slot="club-profile-header"]')
          for (const control of [header.getByRole('link', { name: 'Contact the club' }), header.getByRole('link', { name: /^Directions to/ }), header.getByRole('button', { name: 'Share' })]) {
            expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
          }
          const facts = (await page.locator('[data-slot="club-facts"]').boundingBox())!
          const contact = (await page.locator('#contact').boundingBox())!
          // Beside the page's other parts on a wide page, and before them on a phone.
          if (width === 1280) expect(facts.x).toBeGreaterThan(contact.x + contact.width - 1)
          else expect(facts.y).toBeLessThan(contact.y)
          await clean(page, answer.club.slug)
        })
      }

      test('the directory\'s rows, its map and a town\'s card', async ({ page }) => {
        await page.route('**/api/clubs', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ clubs: CLUBS }) }))
        const list = page.getByRole('list', { name: 'Clubs, A to Z' })
        await openDrawn(page, '/clubs', [page.getByRole('heading', { level: 1, name: 'Clubs', exact: true }), list.getByRole('link', { name: /^Example Bishops Club/ })])
        await expect(list.getByRole('link', { name: 'Example Anvil Club Shreveport Sat 10 AM Wed 6 PM' })).toBeVisible()
        await clean(page, 'the list')
        if (width < 640) await page.getByRole('button', { name: 'Map', exact: true }).click()
        const map = page.getByRole('group', { name: 'Map of the clubs' })
        const pin = map.getByRole('button', { name: 'Shreveport, 2 clubs' })
        await expect(pin).toBeVisible()
        await clean(page, 'the map')
        await pin.press('Enter')
        const card = page.getByRole('dialog', { name: 'Clubs in Shreveport' })
        await expect(card.getByRole('button', { name: /^Example Anvil Club/ })).toBeFocused()
        await clean(page, 'a town\'s card')
        await page.keyboard.press('Escape')
        await expect(card).toHaveCount(0)
        await expect(pin).toBeFocused()
      })
    })
  }
}
