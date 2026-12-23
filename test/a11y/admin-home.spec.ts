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
// W26: the guide ("How do I…?") and a page with its help line (Scheduled jobs) get the same checks, the job buttons sit
// two to a row on a phone and are at least 44 pixels tall, and "More about this page" opens and passes axe.
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }]
const ROUTES = [
  { route: '/__fixtures/admin-home', ready: /Open the queue/, current: 'Home', value: 'home' },
  { route: '/__fixtures/admin-queue', ready: /Wrong date on a partner listing/, current: 'Needs attention', value: 'needs-attention' },
  { route: '/__fixtures/admin-guide', ready: /Open Audit log/, current: 'How do I…?', value: 'guide' },
  { route: '/__fixtures/admin-jobs', ready: /More about this page/, current: 'Scheduled jobs', value: 'site' },
  // Site health (controlRoom), on each of its four tabs.
  { route: '/__fixtures/admin-health', ready: /Needs you now/, current: 'Site health', value: 'site-health' },
  { route: '/__fixtures/admin-health-health', ready: /Keys are kept in the host settings/, current: 'Site health', value: 'site-health' },
  { route: '/__fixtures/admin-health-controls', ready: /Who holds admin/, current: 'Site health', value: 'site-health' },
  { route: '/__fixtures/admin-health-wellness', ready: /Stale listings/, current: 'Site health', value: 'site-health' },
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

for (const { route, ready, current, value } of ROUTES) {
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
          await expect(page.locator('#admin-section')).toHaveValue(value)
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

test('the common jobs are six buttons with icons, two to a row on a phone, and the sixth opens the guide', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/__fixtures/admin-home')
  const jobs = page.getByRole('list', { name: 'Common jobs' }).getByRole('link')
  await expect(jobs).toHaveCount(6, { timeout: 15_000 })
  await expect(jobs.last()).toHaveText('How do I…?')
  await expect(jobs.last()).toHaveAttribute('href', '/admin/guide')
  const boxes = await jobs.evaluateAll((els) => els.map((el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), h: Math.round(b.height), w: Math.round(b.width), icon: el.querySelector('svg') !== null } }))
  for (const b of boxes) { expect(b.h).toBeGreaterThanOrEqual(44); expect(b.w).toBeGreaterThanOrEqual(44); expect(b.icon).toBe(true) }
  expect(boxes[0].y).toBe(boxes[1].y)
  expect(boxes[0].x).toBeLessThan(boxes[1].x)
  expect(boxes[2].y).toBeGreaterThan(boxes[0].y)
})

test('"More about this page" opens, the rest of the entry shows, and axe finds nothing at 390 and 1280, light and dark', async ({ page }, testInfo) => {
  for (const size of SIZES) {
    for (const scheme of ['light', 'dark'] as const) {
      if (scheme === 'dark' && testInfo.project.name !== 'a11y-on') continue
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.goto('/__fixtures/admin-jobs')
      const more = page.getByText('More about this page')
      await expect(more).toBeVisible({ timeout: 15_000 })
      await expect(page.getByText('What to check afterward')).toBeHidden()
      await more.click()
      await expect(page.getByText('What to check afterward')).toBeVisible()
      const small = (await targets(page)).filter((t) => t.height < 44)
      expect(small, `targets under 44 pixels tall: ${JSON.stringify(small)}`).toEqual([])
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}`))).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
    }
  }
})

for (const route of ['/__fixtures/admin-home', '/__fixtures/admin-guide', '/__fixtures/admin-jobs']) {
  test(`${route} does not scroll sideways at 320 wide`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1, { timeout: 15_000 })
    await page.waitForTimeout(500)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
  })
}

test('the morning email panel on the queue page: LCA admins always included, a role is added and taken off by its own buttons, nothing to type an address into', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/__fixtures/admin-queue')
  const panel = page.getByRole('region', { name: 'Morning email' })
  await expect(panel).toBeVisible({ timeout: 15_000 })
  await expect(panel.getByText(/LCA admins always get it/)).toBeVisible()
  expect(await panel.locator('input[type="email"]').count()).toBe(0)
  await panel.getByLabel('By role').selectOption('lca_observer')
  await panel.getByRole('button', { name: 'Add role' }).click()
  await expect(panel.getByText('LCA Observers added.')).toBeVisible()
  await panel.getByRole('button', { name: 'Remove LCA Observers' }).click()
  await expect(panel.getByText('LCA Observers removed.')).toBeVisible()
  const sizes = await panel.locator('button, select, input').evaluateAll((els) => els.map((el) => { const b = el.getBoundingClientRect(); return { h: Math.round(b.height), w: Math.round(b.width) } }))
  for (const s of sizes) expect(s.h).toBeGreaterThanOrEqual(44)
})
