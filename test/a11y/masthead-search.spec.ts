// test/a11y/masthead-search.spec.ts
//
// The home page's masthead Search control (build spec 5.1, with siteSearch on), read in the browser on the a11y-masthead
// build. Run by the a11y-masthead project alone.
//
// At 360, 390, 601 and 820 pixels, in light and in dark:
// - the control is a link named Search, drawn at the left of the masthead's row, before the brand's link, at least 44 by
//   44 pixels, and with the same name to a screen reader as to the eye (no other words)
// - it is the first control the Tab key reaches in the page after the skip link, shows a ring, and Enter opens the search
//   panel, whose box has the focus, with the panel inside the window
// - a text typed there asks the server and lists the seeded event; Escape closes the panel and the focus goes back to
//   the control; Ctrl K opens it too
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing in the masthead or on the open panel, and the page
//   does not scroll sideways
//
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [360, 390, 601, 820] as const
const SCHEMES = ['light', 'dark'] as const

const form = (width: number) => (width >= 901 ? 'desktop' : width >= 601 ? 'tablet' : 'phone')

async function openHome(page: Page, width: number, scheme: 'light' | 'dark'): Promise<Locator> {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: 844 })
  await page.goto('/')
  const masthead = page.locator('[data-slot="masthead"]')
  await expect(masthead).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  return masthead
}

const panel = (page: Page) => page.getByRole('dialog', { name: 'Search', exact: true })

for (const scheme of SCHEMES) {
  test.describe(`${scheme} theme`, () => {
    for (const width of WIDTHS) {
      test(`at ${width}: the magnifier is the left control, 44 by 44, named Search, and opens the panel by the keyboard`, async ({ page }, testInfo) => {
        const masthead = await openHome(page, width, scheme)
        if (scheme === 'dark') expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)
        await expect(masthead).toHaveAttribute('data-form', form(width))
        const search = masthead.getByRole('link', { name: 'Search', exact: true })
        await expect(search).toHaveCount(1)
        // Its name is the one word: whatever words it holds, drawn or for a screen reader, are Search.
        expect(((await search.textContent()) ?? '').trim()).toBe('Search')

        const box = (await search.boundingBox())!
        const brand = (await masthead.getByRole('link', { name: 'The Louisiana Chess Association, home' }).boundingBox())!
        expect(box.width, 'wide enough').toBeGreaterThanOrEqual(44)
        expect(box.height, 'high enough').toBeGreaterThanOrEqual(44)
        expect(box.x + box.width, 'to the left of the brand').toBeLessThanOrEqual(brand.x + 1)
        expect(box.x, 'inside the window, at its left edge').toBeLessThan(width / 3)
        expect(box.x).toBeGreaterThanOrEqual(0)

        // The keyboard: the first control after the skip link, a ring, Enter.
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
        await page.keyboard.press('Tab')
        const skip = await page.evaluate(() => document.activeElement?.hasAttribute('data-skip-link') ?? false)
        if (skip) await page.keyboard.press('Tab')
        await expect(search).toBeFocused()
        const ring = await search.evaluate((n) => {
          const s = getComputedStyle(n)
          return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow !== 'none' && s.boxShadow !== '') || s.textDecorationLine.includes('underline')
        })
        expect(ring, 'a ring on the control').toBe(true)
        await page.keyboard.press('Enter')
        await expect(panel(page)).toBeVisible()
        const field = panel(page).getByRole('combobox')
        await expect(field).toBeFocused()
        const dialog = (await panel(page).boundingBox())!
        expect(dialog.x).toBeGreaterThanOrEqual(0)
        expect(dialog.x + dialog.width).toBeLessThanOrEqual(width)
        expect(dialog.y).toBeGreaterThanOrEqual(0)

        await field.fill('fixture')
        await expect(panel(page).getByRole('option', { name: /Fixture Fall Open/ })).toBeVisible()
        const found = await new AxeBuilder({ page }).include('[data-slot="search-panel"]').withTags(AXE_TAGS).analyze()
        const open = found.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.map(String).join(' ')).join(' | ')}`)
        await testInfo.attach(`axe-search-panel-${width}-${scheme}.json`, { body: JSON.stringify(open, null, 2), contentType: 'application/json' })
        expect(open, 'axe on the open panel').toEqual([])

        await page.keyboard.press('Escape')
        await expect(panel(page)).toBeHidden()
        await expect(search).toBeFocused()

        await page.keyboard.press('Control+k')
        await expect(panel(page)).toBeVisible()
        await expect(panel(page).getByRole('combobox')).toBeFocused()
        await page.keyboard.press('Escape')
        await expect(panel(page)).toBeHidden()

        const axe = await new AxeBuilder({ page }).include('[data-slot="masthead"]').withTags(AXE_TAGS).analyze()
        expect(axe.violations.map((v) => v.id), 'axe on the masthead').toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
      })
    }

    test('a failed search says so in words beside the box and Try again asks once more', async ({ page }) => {
      await openHome(page, 390, scheme)
      let calls = 0
      await page.route('**/api/search?q=boom*', (route) => {
        calls += 1
        return calls === 1 ? route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"down"}' }) : route.continue()
      })
      await page.locator('[data-slot="masthead"]').getByRole('link', { name: 'Search', exact: true }).click()
      const field = panel(page).getByRole('combobox')
      await field.fill('boom')
      await expect(panel(page).getByText('Search is not available right now.')).toBeVisible()
      await panel(page).getByRole('button', { name: 'Try again' }).click()
      await expect(field).toBeFocused()
      await expect(panel(page).getByText('No results for “boom”', { exact: false })).toBeVisible()
      expect(calls).toBe(2)
    })
  })
}
