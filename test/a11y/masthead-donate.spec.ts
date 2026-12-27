// test/a11y/masthead-donate.spec.ts
//
// The Donate dialog with amount buttons (switch donatePresets), opened from the footer's Donate on the home page, which
// this build draws as the colophon:
// - at 390 and 1280, light and dark, with reduced motion asked for, it is clean for axe (WCAG 2.0, 2.1 and 2.2 A and AA);
// - the amounts are one radio group (the arrow keys move between them), every choice and the gold button are 44 pixels
//   high at least, the one line about a gift is shown, and the button says the amount;
// - Other opens a labelled box with the limits in plain words, takes the focus, and a bad amount is said in words with the
//   box marked invalid and nothing sent;
// - the checkout is answered by the test (the page's request is stubbed, so nothing reaches the server or Stripe), and
//   it is asked for once with the whole-dollar amount;
// - Escape closes the dialog and the focus goes back to the Donate button that opened it.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { siteFooter } from './chrome'
import { expect, test } from './support'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WIDTHS = [390, 1280] as const
const SCHEMES = ['light', 'dark'] as const

async function openDialog(page: Page, width: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  await page.goto('/')
  const footer = siteFooter(page)
  await footer.scrollIntoViewIfNeeded()
  const donate = footer.getByRole('button', { name: 'Donate' })
  await donate.click()
  const dialog = page.getByRole('dialog', { name: 'Support the Louisiana Chess Association' })
  await expect(dialog).toBeVisible()
  return { donate, dialog }
}

for (const scheme of SCHEMES) {
  for (const width of WIDTHS) {
    test(`the donation dialog at ${width}, ${scheme}: amount buttons, clean for axe, 44 pixel targets, the amount on the button`, async ({ page }, testInfo) => {
      const { dialog } = await openDialog(page, width, scheme)
      if (scheme === 'dark') expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)

      const group = dialog.getByRole('group', { name: 'Amount' })
      await expect(group.getByRole('radio')).toHaveCount(4)
      await expect(group.getByRole('radio', { name: '$25' })).toBeChecked()
      await expect(dialog.getByText('Your gift helps pay for', { exact: false })).toBeVisible()
      await expect(dialog.getByRole('button', { name: 'Donate $25' })).toBeVisible()

      // Every choice and the button are 44 pixels high at least.
      const boxes = await dialog.locator('label:has(input[type="radio"]), button[type="submit"]').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
      expect(boxes.length).toBe(5)
      for (const height of boxes) expect(height).toBeGreaterThanOrEqual(44)

      // The arrow keys move between the amounts, and the button follows.
      await group.getByRole('radio', { name: '$25' }).focus()
      await page.keyboard.press('ArrowRight')
      await expect(group.getByRole('radio', { name: '$50' })).toBeChecked()
      await expect(dialog.getByRole('button', { name: 'Donate $50' })).toBeVisible()

      const sideways = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
      expect(sideways, 'no sideways scroll').toBe(false)

      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])

      await page.screenshot({ path: testInfo.outputPath(`donate-${width}-${scheme}.png`) })
    })
  }
}

test('Other opens a labelled box, says a bad amount in words, and sends nothing until the amount is whole dollars from $1 to $10,000', async ({ page }) => {
  const asked: unknown[] = []
  await page.route('**/api/donations/checkout', async (route) => {
    asked.push(route.request().postDataJSON())
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ paymentId: 'pay-fx', paymentUrl: 'http://127.0.0.1:1/fake-stripe' }) })
  })
  await page.route('http://127.0.0.1:1/**', (route) => route.abort())
  const { dialog } = await openDialog(page, 390, 'light')

  await dialog.getByRole('radio', { name: 'Other' }).check({ force: true })
  const box = dialog.getByLabel('Other amount, in dollars')
  await expect(box).toBeFocused()
  await expect(dialog.getByText('Any whole-dollar amount from $1 to $10,000.', { exact: false })).toBeVisible()
  expect((await box.boundingBox())!.height).toBeGreaterThanOrEqual(44)

  await box.fill('12.50')
  await dialog.getByRole('button', { name: 'Donate' }).click()
  await expect(dialog.getByRole('alert').filter({ hasText: 'Whole dollars only, such as 40.' })).toBeVisible()
  await expect(box).toHaveAttribute('aria-invalid', 'true')
  expect(asked).toEqual([])

  await box.fill('10001')
  await dialog.getByRole('button', { name: 'Donate' }).click()
  await expect(dialog.getByRole('alert').filter({ hasText: 'please write to the board' })).toBeVisible()
  expect(asked).toEqual([])

  await box.fill('40')
  await dialog.getByRole('button', { name: 'Donate $40' }).click()
  await expect.poll(() => asked.length).toBe(1)
  expect(asked[0]).toEqual({ amount: 40 })
})

test('Escape closes the dialog and the focus goes back to the Donate button', async ({ page }) => {
  const { donate, dialog } = await openDialog(page, 1280, 'dark')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(donate).toBeFocused()
})
