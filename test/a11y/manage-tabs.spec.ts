// test/a11y/manage-tabs.spec.ts
//
// A tournament's manage page, tab by tab (/admin/tournaments/:id?tab=...), beside manage-pages.spec.ts, which reads the
// page on the tab it opens on. Signed in as a made-up LCA admin (the planted sign-in of test/a11y/signedIn.ts), at
// 390 by 844 and at 1280 by 800, in light mode and, on the build that has it, dark, on each of the five tabs, Details,
// Registration, Rounds, Standings and Email:
// - one h1, axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing in main, every control in main has a name
//   and is at least 44 by 44 pixels (but a link inside running text), the page does not scroll sideways, no script error
//   and no request to another host;
// - the tab bar's five buttons each at least 44 pixels tall, the open one told apart by more than its colour
//   (aria-current), and the others not;
// - the tab order runs forward through the page, the tab bar's buttons before the open tab's own controls, each stop
//   with a ring showing; a tab opened with Enter is the one open and is kept in the address.
// The tournament is the local database's made-up one; the roster and the manage answer are given in the browser, since
// the test server cannot read the planted sign-in. Anything the page would write is refused.
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { axeFindings, outOfOrder, smallTargets, tabWalk, unnamedControls } from './sweep'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const json = (body: unknown) => ({ status: 200, json: body })

/** The legacy look's own text colours (a11y-off, the site as visitors see it today) are held by baseline.json and known-violations.json, not by this spec; every other rule runs on both builds. */
const legacySkips = (projectName: string) => (projectName === 'a11y-off' ? ['color-contrast'] : [])

async function standIn(page: Page) {
  await page.route((url) => url.pathname === '/api/admin/tournaments/fx-t-open/manage', async (route) => {
    const origin = new URL(route.request().url()).origin
    const answer = await (await route.fetch({ url: `${origin}/api/tournaments/fx-t-open` })).json() as Record<string, unknown>
    const tournament = (answer.tournament ?? answer) as Record<string, unknown>
    const roster = [
      { registration_id: 'fx-r-1', member_id: 'fx-m-p1', section: 'Open', payment_status: 'paid', bye_rounds: [], withdrawn_at: null, checked_in_at: null, rating_at_entry: 1500, waitlisted_at: null, grade: null, uscf_expiration: null, full_name: 'Player One', uscf_id: null, uscf_rating: 1500 },
      { registration_id: 'fx-r-2', member_id: 'fx-m-p2', section: 'Open', payment_status: 'pending', bye_rounds: [], withdrawn_at: null, checked_in_at: null, rating_at_entry: null, waitlisted_at: null, grade: null, uscf_expiration: null, full_name: 'Player Two', uscf_id: null, uscf_rating: null },
    ]
    return route.fulfill(json({ tournament: { created_by: 'fx-m-admin', club_name: null, club_color: null, ...tournament }, roster, games: [], standings: [], prizes: [], directors: [{ member_id: 'fx-m-director', full_name: 'Sample Director', email: 'director@example.org' }] }))
  })
  // The Email tab reads the last announcement; a write is refused.
  await page.route((url) => url.pathname.startsWith('/api/admin/tournaments/fx-t-open/') && url.pathname !== '/api/admin/tournaments/fx-t-open/manage', (route) => {
    if (route.request().method() !== 'GET') return route.fulfill({ status: 405, json: { error: 'Not in this test' } })
    return route.fallback()
  })
}

const TABS = ['Details', 'Registration', 'Rounds', 'Standings', 'Email'] as const

for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a tournament's manage tabs at ${size.width} by ${size.height}, ${scheme}`, () => {
      test.beforeEach(({}, testInfo) => { // eslint-disable-line no-empty-pattern
        test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
      })

      async function openAt(page: Page, baseURL: string, tab: string) {
        await standIn(page)
        await page.setViewportSize(size)
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
        const visit = await signInAs(page, navPersona('admin'), baseURL)
        await page.goto(`/admin/tournaments/fx-t-open?tab=${tab.toLowerCase()}`)
        await waitForMemberAnswers(visit)
        await expect(page.locator('main h1')).toBeVisible({ timeout: 15_000 })
        await page.waitForLoadState('networkidle')
      }
      const tabButton = (page: Page, tab: string) => page.getByRole('button', { name: new RegExp(`^${tab}`) }).first()

      for (const tab of TABS) {
        test(`${tab}: one h1, named controls, 44 pixels, nothing for axe, the open tab told apart, a forward tab order with a ring`, async ({ page, external, baseURL }, testInfo) => {
          const errors: string[] = []
          page.on('pageerror', (e) => errors.push(e.message))
          await openAt(page, baseURL!, tab)
          expect(await page.locator('main h1').count()).toBe(1)
          expect(await axeFindings(page, [], legacySkips(testInfo.project.name))).toEqual([])
          expect(await unnamedControls(page)).toEqual([])
          expect(await smallTargets(page)).toEqual([])
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

          // The tab bar: five buttons, 44 pixels tall at least, the open one marked by more than its colour.
          for (const name of TABS) {
            const button = tabButton(page, name)
            await expect(button).toBeVisible()
            expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
            if (name === tab) await expect(button).toHaveAttribute('aria-current', 'true')
            else await expect(button).not.toHaveAttribute('aria-current', 'true')
          }

          const stops = await tabWalk(page, 60)
          expect(outOfOrder(stops)).toEqual([])
          expect(stops.filter((s) => !s.ringed).map((s) => `${s.name} ${s.detail}`), 'a ring on every stop').toEqual([])
          const names = stops.map((s) => s.name)
          const bar = TABS.map((t) => names.findIndex((n) => n.startsWith('button') && n.includes(`"${t}`)))
          expect(bar.every((i) => i >= 0), `the five tabs are reached: ${names.join(' | ')}`).toBe(true)
          expect([...bar].sort((a, b) => a - b)).toEqual(bar)

          expect(errors).toEqual([])
          expect(external).toEqual([])
        })
      }

      test('a tab opened with Enter is the one open, and is kept in the address', async ({ page, baseURL }) => {
        await openAt(page, baseURL!, 'Details')
        for (const tab of ['Registration', 'Rounds', 'Standings', 'Email', 'Details'] as const) {
          const button = tabButton(page, tab)
          await button.focus()
          await page.keyboard.press('Enter')
          await expect(page).toHaveURL(new RegExp(`tab=${tab.toLowerCase()}`))
          await expect(button).toHaveAttribute('aria-current', 'true')
          await expect(button).toBeFocused()
        }
      })
    })
  }
}
