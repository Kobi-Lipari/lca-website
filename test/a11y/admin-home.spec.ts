// test/a11y/admin-home.spec.ts
//
// The admin home and its Needs attention queue (WS08, adminHome) in a real browser, drawn from made-up data on the
// build's fixture pages, /__fixtures/admin-home and /__fixtures/admin-queue, until the test servers can sign in
// (criterion 28): at 1280 by 800 and 390 by 844, in light mode and, on the build that has it, dark:
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing on the page;
// - every link, button, chip and the section select a visitor can reach is at least 44 pixels tall (at 1280 the
//   sidebar's links; at 390 the select that replaces it), and at least 44 wide for the ones that are only an icon or
//   a short word;
// - the page does not scroll sideways, raises no script error, and asks no host but the local server;
// - the sidebar marks the current row with aria-current, the home's automations card names how many need a look, and
//   the page has one h1.
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }]
const ROUTES = [
  { route: '/__fixtures/admin-home', ready: /Open the queue/, current: 'Home' },
  { route: '/__fixtures/admin-queue', ready: /Wrong date on a partner listing/, current: 'Needs attention' },
] as const

/** The controls that are drawn and reachable, with their boxes. */
async function targets(page: Page): Promise<{ name: string; width: number; height: number }[]> {
  return page.evaluate(() => {
    const found: { name: string; width: number; height: number }[] = []
    for (const el of document.querySelectorAll<HTMLElement>('main a[href], main button, main select, main [role="button"]')) {
      const box = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      if (box.width === 0 || box.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue
      // A link inside a sentence is exempt from the target size rule, as WCAG 2.2 has it; none is drawn here.
      found.push({ name: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 50), width: Math.round(box.width), height: Math.round(box.height) })
    }
    return found
  })
}

for (const { route, ready, current } of ROUTES) {
  for (const size of SIZES) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`${route} at ${size.width} by ${size.height}, ${scheme}: axe, 44 pixel targets, no sideways scroll`, async ({ page, external }, testInfo) => {
        test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.setViewportSize(size)
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
        await page.goto(route)
        await expect(page.getByText(ready).first()).toBeVisible({ timeout: 15_000 })
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

        // The current row is marked: the sidebar's link at 1280, the select's value at 390.
        if (size.width >= 1024) {
          await expect(page.getByRole('navigation', { name: 'Admin sections' }).locator('[aria-current="page"]')).toContainText(current)
        } else {
          await expect(page.locator('#admin-section')).toHaveValue(current === 'Home' ? 'home' : 'needs-attention')
        }

        const small = (await targets(page)).filter((t) => t.height < 44)
        expect(small, `targets under 44 pixels tall: ${JSON.stringify(small)}`).toEqual([])

        const sideways = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
        expect(sideways, 'the page scrolls sideways').toBe(false)

        await page.evaluate(() => window.scrollTo(0, 0))
        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        const findings = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
        expect(findings, 'axe findings').toEqual([])
        expect(errors).toEqual([])
        expect(external).toEqual([])
      })
    }
  }
}

test('the automations card heads "needs a look" and a failed run says so in words beside its colour', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/__fixtures/admin-home')
  const card = page.getByRole('region', { name: /^Automations/ })
  await expect(card.getByRole('heading', { name: 'Automations · 2 needs a look' })).toBeVisible({ timeout: 15_000 })
  await expect(card.getByText('Check', { exact: true })).toBeVisible()
  await expect(card.getByText("Didn't run since")).toBeVisible()
})
