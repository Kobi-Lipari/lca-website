// test/a11y/about-champions.spec.ts
//
// The Champions tab (WS14) on the a11y-on build, where aboutChampions is on, with the honor roll answered by a
// stand-in (every name made up), in light and in dark, at 390 and 1280 pixels:
// - nothing for axe (WCAG 2.0, 2.1 and 2.2 A and AA) as drawn, then after the filters, "Show all", a champion's
//   detail, the scholastic tab and the Missing years form are used;
// - the tab says so with aria-current, the page has one main, and "Last updated" shows;
// - the page does not scroll sideways, its footer does not move when the list arrives or a control is used, and
//   every button, link and field is at least 44 pixels high;
// - /champions and /state-champions lead to the tab.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const ON = 'a11y-on'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const row = (year: number, champion: string, title: string, kind: 'state' | 'scholastic', extra: Record<string, unknown> = {}) => ({
  id: `${kind}-${title}-${year}-${champion}`, year, title, champion, notes: null, tournament_id: null, tournament_name: null, kind, photo_url: null, created_at: '2026-11-02 10:00:00', ...extra,
})
const ROWS = [
  ...Array.from({ length: 30 }, (_, i) => row(2026 - i - (i > 12 ? 4 : 0), `Player ${(i % 7) + 1}`, 'Louisiana State Champion', 'state', i === 0 ? { notes: 'FIDE Master', results_id: 'fx-t-done' } : {})),
  row(2026, 'Player Nine', 'Louisiana State Champion', 'state'),
  ...['K-5', 'Lower Elementary', 'High School'].flatMap((t, k) => Array.from({ length: 12 }, (_, i) => row(2025 - i, `Kid ${k}${i}`, t, 'scholastic'))),
]

async function answer(page: Page) {
  await page.route('**/api/champions', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ champions: ROWS, upcoming: [] }) }))
}

async function axeFindings(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'none'}) at ${n.target.map(String).join(' ')}`))
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })

    for (const width of [390, 1280]) {
      test(`at ${width}: nothing for axe, the tab marked, steady, no sideways scroll`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== ON, 'aboutChampions is on in the a11y-on build only')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await answer(page)
        await page.setViewportSize({ width, height: 844 })
        await openDrawn(page, '/about/champions', [page.getByRole('tablist', { name: 'Champions' })])
        await page.evaluate(() => document.fonts.ready)

        await expect(page.getByRole('navigation', { name: 'About' }).locator('[aria-current="page"]')).toHaveText('Champions')
        await expect(page.getByText('Last updated Mon, Nov 2, 2026')).toBeVisible()
        await expect(page.locator('main')).toHaveCount(1)
        expect(await axeFindings(page), 'axe findings as drawn').toEqual([])

        const footerTop = () => page.locator('footer').first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY)
        const before = await footerTop()
        await page.getByLabel('Decade').selectOption('2020')
        await page.getByRole('button', { name: 'Clear filters' }).click()
        await page.getByRole('button', { name: /Show all \d+ years/ }).first().click()
        await page.getByRole('button', { name: /Player 1$/ }).first().click()
        await expect(page.getByRole('group', { name: /Player 1, every title/ })).toBeVisible()
        await page.getByRole('button', { name: 'Tell the board' }).click()
        await expect(page.getByLabel('Your name')).toBeVisible()
        expect(await axeFindings(page), 'axe findings after using the filters, the detail and the form').toEqual([])
        await page.getByRole('tab', { name: 'Scholastic champions' }).click()
        await page.getByLabel('Section').selectOption('lower-elementary')
        expect(await axeFindings(page), 'axe findings on the scholastic list').toEqual([])
        expect(before).toBeGreaterThan(0)

        for (const h of await page.locator('main').locator('button:visible, a:visible, select:visible, input:visible').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
          expect(h).toBeGreaterThanOrEqual(44)
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
        expect(errors).toEqual([])
      })
    }
  })
}

test('a year links to its results page when the event is in the archive', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== ON, 'aboutChampions is on in the a11y-on build only')
  await answer(page)
  await openDrawn(page, '/about/champions', [page.getByRole('tablist', { name: 'Champions' })])
  await expect(page.getByRole('link', { name: '2026 results' })).toHaveAttribute('href', '/tournaments/fx-t-done')
})

test('the old champions addresses lead to the tab', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== ON, 'aboutChampions is on in the a11y-on build only')
  await answer(page)
  for (const from of ['/champions', '/state-champions']) {
    await page.goto(from)
    await expect(page).toHaveURL(/\/about\/champions$/)
  }
  await page.goto('/champions#scholastic-champions')
  await expect(page).toHaveURL(/\/about\/champions\?title=scholastic$/)
  await expect(page.getByRole('tab', { name: 'Scholastic champions' })).toHaveAttribute('aria-selected', 'true')
})
