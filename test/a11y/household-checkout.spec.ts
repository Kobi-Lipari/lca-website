// test/a11y/household-checkout.spec.ts
//
// The household checkout (WS06, householdCheckout) in a real browser, drawn from made-up data on the build's fixture
// pages, /__fixtures/household-checkout (the picker and "Check your answers"), /__fixtures/household-order (an
// order held for review) and /__fixtures/household-review (the admin's list of held orders, with Settle and Release), at 1280 by 800 and 390 by 844, in light mode and, on the build that has it, dark:
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing on the page;
// - every select, button and link is at least 44 pixels tall, and so is the label row that toggles each checkbox;
// - the page does not scroll sideways, raises no script error, and has one h1;
// - the picker's total is the sum of its lines, and a held order says its payment is being checked and offers no
//   way to pay again;
// - changing a section does not move the heading (no layout shift above the change).
// Reads only.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }]
const ROUTES = [
  { route: '/__fixtures/household-checkout', ready: /Check your answers/ },
  { route: '/__fixtures/household-order', ready: /Your payment is being checked/ },
  { route: '/__fixtures/household-review', ready: /Settle this order/ },
] as const

async function targets(page: Page): Promise<{ name: string; height: number }[]> {
  return page.evaluate(() => {
    const found: { name: string; height: number }[] = []
    for (const el of document.querySelectorAll<HTMLElement>('main a[href], main button, main select, main input[type="checkbox"]')) {
      // A checkbox is pressed through its label, which spans the whole row: the label's box is the target.
      const target = el instanceof HTMLInputElement ? (el.labels?.[0] ?? el) : el
      const box = target.getBoundingClientRect()
      const style = getComputedStyle(el)
      if (box.width === 0 || box.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue
      found.push({ name: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 50), height: Math.round(box.height) })
    }
    return found
  })
}

for (const { route, ready } of ROUTES) {
  for (const size of SIZES) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`${route} at ${size.width} by ${size.height}, ${scheme}: axe, 44 pixel targets, no sideways scroll`, async ({ page }, testInfo) => {
        test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.setViewportSize(size)
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
        await page.goto(route)
        await expect(page.getByText(ready).first()).toBeVisible({ timeout: 15_000 })
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

        const small = (await targets(page)).filter((t) => t.height < 44)
        expect(small, `targets under 44 pixels tall: ${JSON.stringify(small)}`).toEqual([])

        const sideways = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
        expect(sideways, 'the page scrolls sideways').toBe(false)

        const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
        const findings = results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
        expect(findings, 'axe findings').toEqual([])
        expect(errors).toEqual([])
      })
    }
  }
}

test('the picker prices Family once, adds the fourth child as Scholastic and keeps the total honest', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/__fixtures/household-checkout')
  await expect(page.getByText('Check your answers')).toBeVisible({ timeout: 15_000 })
  // Open 30 + Under 1200 20 + 20 + free + free = 70, Family 25 + one Scholastic 5 = 30.
  await expect(page.getByTestId('household-total')).toHaveText('$100.00')
  await expect(page.getByText(/covers you and up to 3 children/)).toBeVisible()
  const heading = page.getByRole('heading', { level: 1 })
  const before = await heading.boundingBox()
  await page.getByLabel('Section for Fixture Child 1').selectOption('Free play')
  await expect(page.getByTestId('household-total')).toHaveText('$80.00')
  const after = await heading.boundingBox()
  expect(after?.y).toBe(before?.y)
})

test('an order held for review says so and offers no way to pay again', async ({ page }) => {
  await page.goto('/__fixtures/household-order')
  await expect(page.getByText(/Your payment is being checked by LCA/)).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('link', { name: /Continue to payment/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Cancel this order/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: /registered/i })).toHaveCount(0)
})

test('the admin asks before settling or releasing a held order', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/__fixtures/household-review')
  await expect(page.getByText('cs_test_fixture_session_0001')).toBeVisible({ timeout: 15_000 })
  // An order with a withdrawn entry can only be released.
  const first = page.getByRole('listitem').filter({ hasText: 'ord-fixture-1' }).first()
  await expect(first.getByRole('button', { name: 'Settle this order' })).toBeDisabled()
  const second = page.getByRole('listitem').filter({ hasText: 'ord-fixture-2' }).first()
  await second.getByRole('button', { name: 'Release this order' }).click()
  await expect(second.getByText(/refunded by hand in Stripe/)).toBeVisible()
  await expect(second.getByRole('button', { name: 'Yes, release it' })).toBeVisible()
  await second.getByRole('button', { name: 'Not yet' }).click()
  await expect(second.getByRole('button', { name: 'Settle this order' })).toBeEnabled()
})
