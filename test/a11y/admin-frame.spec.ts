// test/a11y/admin-frame.spec.ts
//
// The admin workspace frame (adminFrame), as the live site ships it. The accessibility builds keep it off unless a build
// names it (A11Y_UNLESS_NAMED in src/lib/features.ts), so this spec serves the build's own switches file with it on. An
// LCA admin reads admin home and the Needs attention queue, at 390 and 1280 pixels, light and dark: the admin bar stands
// in the place of the public header, tab bar and footer, axe finds nothing under the WCAG 2.0, 2.1 and 2.2 A and AA rules,
// and nothing scrolls sideways. The queue's rows and the automations are made up and answered in the browser.
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { navPersona } from '../unit/fixtures/navPersonas'
import { SITE } from './chrome'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function turnOn(page: Page): Promise<void> {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    const found = body.split('adminFrame:!1').length - 1
    if (found !== 1) throw new Error(`expected adminFrame:!1 once in the switches file, found it ${found} times`)
    await route.fulfill({ response, body: body.replace('adminFrame:!1', 'adminFrame:!0') })
  })
}

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 19).replace('T', ' ')

/** One row at each of the three ages. */
const QUEUE = {
  total: 3,
  counts: { automation_failure: 0, email_failure: 0, approval: 0, support: 1, board_ticket: 0, club_report: 1, rep_request: 0, listing_report: 1, event_report: 0, payout_request: 0, payment_review: 0 },
  items: [
    { kind: 'club_report', id: '1', source: 'Club report', title: 'Fixture Capital Chess Club', detail: null, since: ago(16), href: '/admin/clubs' },
    { kind: 'listing_report', id: '2', source: 'Listing problem', title: 'Wrong date on a fixture listing', detail: null, since: ago(4), href: '/admin/support' },
    { kind: 'support', id: '3', source: 'Support ticket', title: 'Fixture login question', detail: null, since: ago(0), href: '/admin/support' },
  ],
}

test.use({ reducedMotion: 'reduce' })

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test.describe(`the admin frame, ${colorScheme} at ${width}`, () => {
      test.use({ colorScheme, viewport: { width, height: 900 } })

      test('admin home and the Needs attention queue', async ({ page, baseURL }, testInfo) => {
        test.skip(testInfo.project.name !== 'a11y-on', 'read on the a11y-on build, which draws the new look')
        test.setTimeout(90_000)
        await turnOn(page)
        const visit = await signInAs(page, navPersona('admin'), baseURL!)
        await page.route((url) => url.pathname === '/api/admin/queue', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(QUEUE) }))
        // Admin home asks for the queue and the automations together, and shows neither when one is refused.
        await page.route((url) => url.pathname === '/api/admin/automations', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ needLook: 0, jobs: [] }) }))
        const found: string[] = []
        for (const route of ['/admin', '/admin/needs-attention']) {
          await page.goto(route)
          await waitForMemberAnswers(visit)
          await expect(page.locator('[data-slot="admin-bar"]'), route).toBeVisible()
          await expect(page.getByText('Fixture Capital Chess Club').first(), route).toBeVisible()
          await expect(page.locator(SITE.footer), route).toHaveCount(0)
          await expect(page.getByRole('link', { name: 'Join LCA' }), route).toHaveCount(0)
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${route}: sideways scroll`).toBeLessThanOrEqual(0)
          const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
          found.push(...violations.flatMap((v) => v.nodes.map((n) => `${route} ${v.id}: ${n.target.map(String).join(' ')}`)))
        }
        expect(found).toEqual([])
      })
    })
  }
}
