// test/a11y/governance-tidy.spec.ts
//
// The tidied governance pages (governanceTidy) in a real browser, on the a11y-on build alone (the only build that names
// the switch), from made-up answers given by the browser (nothing here is the association's own text or date), in light
// and in dark, at 390 and 1280 pixels:
// - Annual meeting: the next meeting's date, time, place and link when one is set, the plain line "Held each year in
//   early September. The date is announced here and by email." when none is, and no "Meeting details will be posted here.";
// - Bylaws: "Current bylaws, adopted <year>" with a download first, then the amendments, newest first, as history;
// - Minutes: the line naming the years that have none;
// - Board: the paragraph on what the board does, before the names;
// - Admin's Site settings: the Next annual meeting form (date, time, place, link, Save and Clear), empty and filled;
// and on each: one h1, nothing for axe (WCAG 2.0, 2.1 and 2.2 A and AA), every link, button and field at least 44 pixels
// high, no sideways scroll, no script error and no request to another host.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 800 }]
const NEXT = { date: '2099-09-05', time: '14:30', place: 'A made-up hall', link: 'https://example.org/join' }

const doc = (id: string, category: string, title: string, doc_date: string, content = '<p>Made-up text.</p>', file_url: string | null = null) =>
  ({ id, category, title, filename: null, file_url, doc_date, year: null, created_at: '2026-01-01 00:00:00', content })

const BYLAWS = [
  doc('b3', 'bylaws', '2018 Amendments', '2018-09-01'),
  doc('b2', 'bylaws', 'By-Laws of a Made-up Association (est. 2016)', '2016-09-01', '<h2>Article 1</h2><p>A made-up article.</p>', 'https://example.org/made-up-bylaws.pdf'),
  doc('b1', 'bylaws', '2016 Amendments', '2016-09-01'),
]
const MINUTES = [2025, 2024, 2023, 2018, 2017].map((y) => doc(`m${y}`, 'minutes', `Made-up minutes ${y}`, `${y}-09-01`))

async function answer(page: Page, options: { next?: typeof NEXT | null; noFile?: boolean } = {}) {
  await page.route('**/api/site-settings', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        repEvents: false, memberImport: true, feedStaleNote: true, instagram: false,
        eventDayCard: { value: 'off', events: [] }, live: { value: 'off', events: [] },
        nextMeeting: options.next ?? null,
      }),
    }),
  )
  await page.route('**/api/meeting', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ meeting: {} }) }))
  await page.route('**/api/governance/documents**', (route) => {
    const category = new URL(route.request().url()).searchParams.get('category')
    const documents = category === 'bylaws' ? (options.noFile ? BYLAWS.map((d) => ({ ...d, file_url: null })) : BYLAWS) : category === 'minutes' ? MINUTES : []
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ documents }) })
  })
}

/** Every control drawn in the page's content, with its box. */
async function boxes(page: Page): Promise<{ name: string; height: number }[]> {
  return page.evaluate(() => {
    const found: { name: string; height: number }[] = []
    for (const el of document.querySelectorAll<HTMLElement>('main a[href], main button, main input, main summary')) {
      const box = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      if (box.width === 0 || box.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue
      // A link inside running text is exempt, as in member-targets.spec.ts: one drawn inline whose nearest paragraph, list item, cell or quote holds more words than the link's own.
      if (el.tagName === 'A' && style.display === 'inline') {
        const block = el.closest('p, li, dd, td, blockquote, figcaption, label')
        if (block && (block.textContent ?? '').trim() !== (el.textContent ?? '').trim()) continue
      }
      found.push({ name: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 50), height: Math.round(box.height) })
    }
    return found
  })
}

async function checks(page: Page, external: string[], errors: string[], inContent = true) {
  expect(await page.locator('h1').count(), 'one h1').toBe(1)
  await page.evaluate(() => document.fonts.ready)
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  expect(results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'none'}) at ${n.target.map(String).join(' ')}`)), 'axe findings').toEqual([])
  if (inContent) {
    // The header's and the tab row's own links are read by their own specs; here the page's content.
    for (const box of await boxes(page)) {
      if (box.name === '') continue
      expect(box.height, `${box.name} is at least 44 pixels high`).toBeGreaterThanOrEqual(44)
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scroll').toBe(true)
  expect(errors).toEqual([])
  expect(external, 'requests to another host').toEqual([])
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
    // eslint-disable-next-line no-empty-pattern -- Playwright reads the fixtures a hook asks for from this first argument
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== 'a11y-on', 'only the a11y-on build names governanceTidy')
    })

    for (const size of SIZES) {
      const at = `at ${size.width}`
      const open = async (page: Page, route: string, ready: Parameters<typeof openDrawn>[2]) => {
        await page.setViewportSize(size)
        return openDrawn(page, route, ready)
      }

      test(`Annual meeting, none set ${at}`, async ({ page, external }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await answer(page)
        await open(page, '/meeting', [page.getByRole('heading', { name: 'Next meeting' })])
        await expect(page.getByText('Held each year in early September. The date is announced here and by email.')).toBeVisible()
        await expect(page.getByText('Meeting details will be posted here.')).toHaveCount(0)
        await checks(page, external, errors)
      })

      test(`Annual meeting, one set ${at}`, async ({ page, external }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await answer(page, { next: NEXT })
        await open(page, '/meeting', [page.getByRole('heading', { name: 'Next meeting' })])
        await expect(page.getByText('Saturday, September 5, 2099')).toBeVisible()
        await expect(page.getByText('2:30 PM Central')).toBeVisible()
        await expect(page.getByText('A made-up hall')).toBeVisible()
        const link = page.getByRole('link', { name: /Meeting link/ })
        await expect(link).toHaveAttribute('href', NEXT.link)
        await expect(link).toHaveAttribute('target', '_blank')
        await checks(page, external, errors)
      })

      test(`Bylaws, current first then amendments ${at}`, async ({ page, external }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await answer(page)
        await open(page, '/about/bylaws', [page.getByRole('heading', { name: 'Current bylaws, adopted 2016' })])
        const download = page.getByRole('link', { name: /Download the bylaws \(PDF\)/ })
        await expect(download).toBeVisible()
        await expect(download).toHaveAttribute('href', 'https://example.org/made-up-bylaws.pdf')
        const headings = await page.locator('main h2').allTextContents()
        expect(headings.indexOf('Current bylaws, adopted 2016')).toBeGreaterThanOrEqual(0)
        expect(headings.indexOf('Resolutions passed at membership meetings, by year')).toBeGreaterThan(headings.indexOf('Current bylaws, adopted 2016'))
        await page.locator('summary', { hasText: '2018 Amendments' }).click()
        await checks(page, external, errors)
      })

      test(`Bylaws with no PDF show no download ${at}`, async ({ page, external }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await answer(page, { noFile: true })
        await open(page, '/about/bylaws', [page.getByRole('heading', { name: 'Current bylaws, adopted 2016' })])
        await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0)
        await expect(page.getByText(/web page file/)).toHaveCount(0)
        await checks(page, external, errors)
      })

      test(`Minutes, the years not posted ${at}`, async ({ page, external }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await answer(page)
        await open(page, '/about/minutes', [page.getByText(/Minutes for these years are not posted here: 2019 to 2022\./)])
        await checks(page, external, errors)
      })

      test(`Board, what the board does ${at}`, async ({ page, external }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await answer(page)
        await open(page, '/about/board', [page.locator('[data-slot="board-does"]')])
        await expect(page.locator('[data-slot="board-does"]')).toContainText('The board guides the Louisiana Chess Association.')
        await checks(page, external, errors, false)
      })

      for (const [route, ready] of [['/__fixtures/admin-site-settings', 'Not set'], ['/__fixtures/admin-site-settings-set', 'Set']] as const) {
        test(`Site settings, ${route.endsWith('set') ? 'a meeting saved' : 'no meeting'} ${at}`, async ({ page, external }) => {
          const errors: string[] = []
          page.on('pageerror', (e) => errors.push(e.message))
          await page.setViewportSize(size)
          await page.goto(route)
          await expect(page.locator('#settings-meeting')).toBeVisible({ timeout: 15_000 })
          await expect(page.getByText(ready, { exact: true })).toBeVisible()
          for (const label of ['Date', 'Time (Central, optional)', 'Place (optional)', 'Link to join or read more (optional, https only)']) await expect(page.getByLabel(label, { exact: true })).toBeVisible()
          await expect(page.locator('section[aria-labelledby="settings-meeting"]').getByRole('button', { name: /^Clear/ })).toBeVisible()
          await checks(page, external, errors)
        })
      }
    }
  })
}
