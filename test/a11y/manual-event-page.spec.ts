// test/a11y/manual-event-page.spec.ts
//
// The partner page of a hand-entered tournament (GET /api/events/partner/:slug answering with manual: true), run
// through the browser with newTournaments on, at 1280 and 390 pixels on a light and a dark device: axe with the WCAG
// 2.0, 2.1 and 2.2 A and AA rules finds nothing, there is one h1, the facts card never hides a row, the source line
// says the Louisiana Chess Association listed it (not the clearinghouse), no sync notice is shown, the page does not
// scroll sideways, raises no script error and asks no host but the local server. The answer is made up in the test
// (the test servers keep the manual-events switch off), the page and its words are the site's own.
//
// Only the a11y-tournaments build runs this file (playwright.config.ts).
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const ANSWER = {
  listing: {
    id: 'manual-fx-1', slug: 'bayou-spring-open-2099-03-06', name: 'Bayou Spring Open', start_date: '2099-03-06', end_date: '2099-03-07',
    organizer: 'Made Up Chess Club', city: 'Lafayette', state: 'LA', venue: 'Made Up Hall', rating_system: 'US Chess regular',
    eligibility: null, contact: 'td@example.org', link: 'https://example.org/bayou', synced_at: null, manual: true,
  },
  also_near: [],
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 390] as const) {
    test(`a hand-entered tournament's page reads clean on a ${scheme} device at ${width} pixels`, async ({ page, external }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.route('**/api/events/partner/bayou-spring-open-2099-03-06', (route) => route.fulfill({ json: ANSWER }))
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/tournaments/p/bayou-spring-open-2099-03-06')
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveCount(1, { timeout: 15_000 })
      await expect(page.getByText('Bayou Spring Open').first()).toBeVisible()
      await expect(page.getByText('Listed by the Louisiana Chess Association')).toBeVisible()
      await expect(page.getByText(/Gulf South Tournament Clearinghouse/)).toHaveCount(0)
      await expect(page.getByText(/has not updated this listing/)).toHaveCount(0)
      await expect(page.getByText('Not in the listing yet').first()).toBeVisible()
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.map((v) => `${v.id} at ${v.nodes.map((n) => n.target.map(String).join(' ')).join('; ')}`)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true)
      expect(errors, 'script errors on the page').toEqual([])
      expect(external, 'requests to hosts other than the local server').toEqual([])
    })
  }
}
