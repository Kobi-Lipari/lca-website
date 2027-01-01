// test/a11y/records.spec.ts
//
// The Records page, one record and the bylaws on its reading view (recordsPage), as the live site ships them. The
// accessibility builds keep the switch off unless a build names it (A11Y_UNLESS_NAMED in src/lib/features.ts), so this
// spec serves the build's own switches file with it on. At 390 and 1280 pixels, light and dark: one h1, nothing for axe
// (WCAG 2.0, 2.1 and 2.2, A and AA), every control 44 pixels high, no sideways scroll; the kinds, the search, the years
// and a record's parts by keyboard and by address; and, on paper, the record without the site's own parts round it. The
// records are made up and answered in the browser.
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { siteFooter } from './chrome'
import { expect, openDrawn, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function turnOn(page: Page): Promise<void> {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    const found = body.split('recordsPage:!1').length - 1
    if (found !== 1) throw new Error(`expected recordsPage:!1 once in the switches file, found it ${found} times`)
    await route.fulfill({ response, body: body.replace('recordsPage:!1', 'recordsPage:!0') })
  })
}

const LONG = 'The made-up president said that the year had gone well and that more people than ever had played in the tournaments the association ran. '.repeat(5)
const doc = (id: string, category: string, title: string, doc_date: string, content: string) =>
  ({ id, category, title, filename: null, file_url: null, doc_date, year: null, created_at: '2026-01-01 00:00:00', content })
const RECORDS = [
  doc('fx-m23', 'minutes', 'Made-up minutes 2023', '2023-09-03', `<p>Made-up Business Meeting</p><p>September 3, 2023</p><p>1. Call to Order</p><p>${LONG}</p><p>2. Reports</p><p>${LONG}</p><p>3. Elections:</p><p>President: Player One</p><p>Vice-President: Player Two</p><p>Treasurer: Player Three</p><p>4. Close</p><p>${LONG}</p>`),
  doc('fx-t23', 'treasurer', "Made-up treasurer's report 2023", '2023-09-03', '<p>Beginning Balance: $4,955.08</p><p>Income:</p><p>A made-up championship with a long name that wraps: $445.00</p><p>Ending Balance: $5,951.15</p>'),
  ...[2018, 2017, 2016, 2015, 2014].flatMap((y) => [doc(`fx-m${y}`, 'minutes', `Made-up minutes ${y}`, `${y}-09-01`, '<p>Made-up words.</p>'), doc(`fx-a${y}`, 'bylaws', `${y} Amendments`, `${y}-09-01`, '<ul><li><p>A made-up change.</p></li></ul>')]),
  doc('fx-law', 'bylaws', 'Bylaws of a made-up association', '2016-09-01', `<h2>Article I: Name</h2><p>1. ${LONG}</p><p>Article II: Members</p><p>1. ${LONG}</p><p>Article III: Votes</p><p>1. President</p><p>a. ${LONG}</p>`),
]

async function checks(page: Page): Promise<void> {
  expect(await page.locator('h1').count(), 'one h1').toBe(1)
  await page.evaluate(() => document.fonts.ready)
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.map(String).join(' ')}`)), 'axe findings').toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'sideways scroll').toBeLessThanOrEqual(0)
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main a[href], main button, main input, main select, main summary')].flatMap((el) => {
      const box = el.getBoundingClientRect()
      // A link in running text is exempt, as in member-targets.spec.ts.
      if (box.width === 0 || (el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p'))) return []
      return Math.round(box.height) < 44 ? [`${(el.textContent ?? '').trim().slice(0, 40)} ${Math.round(box.height)}`] : []
    }))
  expect(small, 'controls under 44 pixels').toEqual([])
}

test.use({ reducedMotion: 'reduce' })

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test.describe(`the records, ${colorScheme} at ${width}`, () => {
      test.use({ colorScheme, viewport: { width, height: 900 } })
      test.beforeEach(async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'a11y-on', 'read on the a11y-on build, which draws the new look')
        await turnOn(page)
        await page.route('**/api/governance/documents**', (route) => {
          const category = new URL(route.request().url()).searchParams.get('category')
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ documents: RECORDS.filter((d) => !category || d.category === category) }) })
        })
      })

      test('the Records page: the years, one kind, a search, a year', async ({ page }) => {
        await openDrawn(page, '/about/records', [page.getByRole('heading', { name: '2023', level: 3 })])
        await expect(page.locator('[data-slot="records-gap"]')).toContainText('2019 to 2022')
        await checks(page)
        await page.getByRole('button', { name: 'Treasurer 1' }).click()
        await expect(page).toHaveURL(/\/about\/records#treasurer$/)
        await expect(page.getByRole('region', { name: 'Year by year' }).getByRole('link')).toHaveCount(1)
        await page.getByRole('button', { name: 'All years' }).click()
        await page.getByLabel('Go to year').selectOption('2014')
        await expect(page.locator('#y2014')).toBeInViewport()
        await expect(page.locator('#y2014')).toBeFocused()
        await page.getByLabel('Search all records').fill('tournaments')
        await expect(page.getByRole('region', { name: 'Search results' }).locator('mark').first()).toBeVisible()
        await checks(page)
      })

      test('one record: its parts, its officers, then a report as a ledger', async ({ page }) => {
        await openDrawn(page, '/about/records/fx-m23', [page.getByRole('heading', { name: '2. Reports' })])
        await checks(page)
        if (width < 1024) await page.locator('summary', { hasText: 'In this record' }).press('Enter')
        await page.locator('main').getByRole('link', { name: '4. Close' }).locator('visible=true').click()
        await expect(page.getByRole('heading', { name: '4. Close' })).toBeInViewport()
        await openDrawn(page, '/about/records/fx-t23', [page.getByRole('row').first()])
        await expect(page.getByRole('rowheader', { name: 'Ending Balance:' })).toBeVisible()
        await checks(page)
      })

      test('Back from a record: the same place in the list, and the same search and kind', async ({ page }) => {
        await openDrawn(page, '/about/records', [page.getByRole('heading', { name: '2023', level: 3 })])
        const at = () => page.evaluate(() => Math.round(window.scrollY))
        const older = page.getByRole('link', { name: 'Minutes 2014' })
        await older.scrollIntoViewIfNeeded()
        const was = await at()
        expect(was).toBeGreaterThan(0)
        await older.click()
        await expect(page.locator('h1')).toHaveText('Made-up minutes 2014')
        await page.goBack()
        await expect.poll(at).toBe(was)
        await page.getByRole('button', { name: 'Minutes 6' }).click()
        await page.getByLabel('Search all records').fill('made-up words')
        const results = page.getByRole('region', { name: 'Search results' })
        await expect(results.getByRole('link')).toHaveCount(5)
        await results.getByRole('link').last().click()
        await expect(page.locator('h1')).toHaveText('Made-up minutes 2014')
        await page.goBack()
        await expect(page.getByLabel('Search all records')).toHaveValue('made-up words')
        await expect(page.getByRole('button', { name: 'Minutes 6' })).toHaveAttribute('aria-pressed', 'true')
        await expect(results.getByRole('link')).toHaveCount(5)
      })

      test('the bylaws, and the old addresses', async ({ page }) => {
        await openDrawn(page, '/about/bylaws#tournament-rules', [page.getByRole('heading', { name: 'Article II: Members', level: 3 })])
        await expect(page.getByRole('heading', { name: 'Tournament rules' })).toBeInViewport()
        await checks(page)
        for (const from of ['/governance/minutes#treasurer', '/about/minutes#treasurer']) {
          await page.goto(from)
          await expect(page).toHaveURL(/\/about\/records#treasurer$/)
        }
      })

      test('on paper: the record and its name, and none of the site round it', async ({ page }) => {
        await openDrawn(page, '/about/records/fx-m23', [page.getByRole('heading', { name: '2. Reports' })])
        await page.emulateMedia({ media: 'print' })
        await expect(page.locator('p', { hasText: 'Made-up minutes 2023' })).toBeVisible()
        await expect(page.getByRole('heading', { name: '2. Reports' })).toBeVisible()
        await expect(page.locator('h1')).toBeHidden()
        await expect(page.getByRole('button', { name: 'Print' })).toBeHidden()
        await expect(siteFooter(page)).toBeHidden()
      })
    })
  }
}
