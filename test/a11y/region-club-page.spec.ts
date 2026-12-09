// test/a11y/region-club-page.spec.ts
//
// A club in My region (/workspace/region/clubs/:id), which no browser spec held, signed in as the made-up people of
// test/unit/fixtures/navPersonas.ts (the planted sign-in of test/a11y/signedIn.ts): a regional representative for the
// club their seat covers, and an LCA admin. At 390 by 844 and at 1280 by 800, in light mode and, on the build that has
// it, dark, each of the page's tabs (Listing, News, Events):
// - one h1, axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing in main, every control in main has a name
//   and is at least 44 by 44 pixels (but a link inside running text), the page does not scroll sideways, there is no
//   script error and no request to another host;
// - the tabs are buttons, the open one marked aria-current, and the page's tab order runs forward through the page:
//   the breadcrumb, Still accurate, View public page, the tabs, then the tab's own controls, each with a ring showing;
// - a tab opened with the keyboard (Enter on it) is the one open and is kept in the address.
// The club and its news are answered in the browser (the test server cannot read the planted sign-in); anything the
// page would write is refused.
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { axeFindings, outOfOrder, smallTargets, tabWalk, unnamedControls } from './sweep'
import { expect, test } from './support'
import { navPersona, type PersonaKey } from '../unit/fixtures/navPersonas'

const club = (id: string, name: string, region: string) => ({
  id, name, city: 'Example City', location: 'Fixture Library', description: 'A made-up club.', meeting_schedule: 'Tuesdays at 7:00 PM',
  contact_email: 'club@example.org', created_at: '2026-01-01 12:00:00', color: '#1f4e79', image_url: null, region, latitude: null, longitude: null,
  slug: id, about_text: 'A made-up club for the tests.', how_we_meet_text: 'Tuesdays at 7:00 PM.', cost_text: null, welcome_text: null, weekend_play: 0, scholastic_friendly: 0,
  contact_name_public: null, facebook_url: null, website_url: null, other_url: null, told_updated_at: '2026-11-15 01:00:00', told_by: 'fx-m-rep',
  last_confirmed_at: '2026-11-15 01:00:00', confirmed_by: 'fx-m-rep',
})
const NEWS = [{ id: 'fx-news-1', title: 'Fixture club news', news_date: '2026-11-20', excerpt: 'A made-up post.' }]
const EVENTS = [
  { id: 'fx-t-open', name: 'Fixture Fall Open', date: '2026-12-20', end_date: null, location: 'Fixture Library', status: 'upcoming', is_visible: 1, registration_status: 'open' },
]

/** Answers the club and its news in the browser; refuses any write. */
async function standIn(page: Page, id: string, name: string, region: string) {
  await page.route((url) => url.pathname.startsWith('/api/admin/clubs/'), (route) => {
    const url = new URL(route.request().url())
    if (route.request().method() !== 'GET') return route.fulfill({ status: 405, json: { error: 'Not in this test' } })
    if (url.pathname.endsWith('/news')) return route.fulfill({ status: 200, json: { news: NEWS } })
    return route.fulfill({ status: 200, json: { club: club(id, name, region), officers: [], roster: [], tournaments: EVENTS, places: [] } })
  })
}

const PEOPLE: { who: string; person: PersonaKey; id: string; name: string; region: string }[] = [
  { who: 'a regional representative', person: 'regional-rep', id: 'fx-club-north', name: 'Fixture North Chess Club', region: 'North Louisiana' },
  { who: 'an LCA admin', person: 'admin', id: 'fx-club-capital', name: 'Fixture Capital Chess Club', region: 'Baton Rouge / East Central' },
]
const TABS = ['Listing', 'News', 'Events'] as const

for (const one of PEOPLE) {
  for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    for (const scheme of ['light', 'dark'] as const) {
      test.describe(`a club in My region, as ${one.who}, at ${size.width} by ${size.height}, ${scheme}`, () => {
        test.beforeEach(({}, testInfo) => { // eslint-disable-line no-empty-pattern
          test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
        })

        async function openAt(page: Page, baseURL: string, tab: string) {
          await page.setViewportSize(size)
          await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
          await standIn(page, one.id, one.name, one.region)
          const visit = await signInAs(page, navPersona(one.person), baseURL)
          await page.goto(`/workspace/region/clubs/${one.id}${tab === 'Listing' ? '' : `?tab=${tab.toLowerCase()}`}`)
          await waitForMemberAnswers(visit)
          await expect(page.getByRole('heading', { level: 1, name: one.name })).toBeVisible({ timeout: 15_000 })
          await expect(page.getByRole('button', { name: tab, exact: true })).toHaveAttribute('aria-current', 'true')
          await page.waitForLoadState('networkidle')
          return visit
        }

        for (const tab of TABS) {
          test(`${tab}: one h1, named controls, 44 pixels, nothing for axe, a forward tab order with a ring`, async ({ page, external, baseURL }) => {
            const errors: string[] = []
            page.on('pageerror', (e) => errors.push(e.message))
            await openAt(page, baseURL!, tab)
            if (tab === 'Events') await expect(page.getByText('Fixture Fall Open').first()).toBeVisible()
            if (tab === 'News') await expect(page.getByText('Fixture club news').first()).toBeVisible()
            expect(await page.locator('main h1').count()).toBe(1)
            expect(await axeFindings(page)).toEqual([])
            expect(await unnamedControls(page)).toEqual([])
            expect(await smallTargets(page)).toEqual([])
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

            // The tab order: forward through the page, with a ring on every stop, through the band's controls, the tabs
            // and what the tab holds.
            const stops = await tabWalk(page, 40)
            expect(stops.length).toBeGreaterThan(6)
            expect(outOfOrder(stops)).toEqual([])
            expect(stops.filter((s) => !s.ringed).map((s) => `${s.name} ${s.detail}`), 'a ring on every stop').toEqual([])
            const names = stops.filter((s) => s.inMain).map((s) => s.name)
            const at = (word: string) => names.findIndex((n) => n.includes(word))
            const band = [at('My LCA'), at('Still accurate'), at('View public page'), at('"Listing"'), at('"News"'), at('"Events"')].filter((i) => i >= 0)
            expect(band.length).toBe(6)
            expect([...band].sort((a, b) => a - b)).toEqual(band)

            expect(errors).toEqual([])
            expect(external).toEqual([])
          })
        }

        test('the tabs are buttons: one is open, each opens with Enter and is kept in the address', async ({ page, baseURL }) => {
          await openAt(page, baseURL!, 'Listing')
          for (const tab of ['News', 'Events', 'Listing'] as const) {
            const button = page.getByRole('button', { name: tab, exact: true })
            await button.focus()
            await page.keyboard.press('Enter')
            await expect(button).toHaveAttribute('aria-current', 'true')
            for (const other of TABS.filter((t) => t !== tab)) {
              await expect(page.getByRole('button', { name: other, exact: true })).not.toHaveAttribute('aria-current', 'true')
            }
            await expect(page).toHaveURL(tab === 'Listing' ? /\/clubs\/[^?]+$/ : new RegExp(`tab=${tab.toLowerCase()}`))
            // The focus stays on the tab just opened: opening it moves nothing under the keyboard.
            await expect(button).toBeFocused()
          }
        })
      })
    }
  }
}
