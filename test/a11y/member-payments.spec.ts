// test/a11y/member-payments.spec.ts
//
// My LCA's Payments item and its receipts (switch memberPayments) at a
// phone's width (390), in light and in dark, in both test builds, for a
// parent with payments of their own and for a child. The list and the receipt
// are clean under axe at WCAG 2.2 AA, there is one h1, the last tab's sheet holds
// Payments under Account, every link and button in the content is 44 pixels
// tall, the page never scrolls sideways, opening a receipt puts it in the
// address and moves the focus to its heading, and "All payments" goes back.
//
// memberPayments ships on: the switches file the build serves is checked to hold it
// on, once. The person is the parent of test/unit/fixtures/navPersonas.ts (made
// up); the payments are made up here and answered in the browser; nothing
// reaches a database and no payment call is made.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const NOW = new Date('2026-12-09T18:00:00Z')

const PAYMENTS = [
  { id: 'pay-fx-3', kind: 'entry', what: 'Entry: Sample Winter Open, K-5', forName: 'Robin Fixture', forSelf: false, amountCents: 2000, paidAt: '2026-12-03 16:30:00', method: 'card', refunded: false, eventId: 'fx-t-open' },
  { id: 'pay-fx-2', kind: 'membership', what: 'Family membership', forName: 'Pat Fixture', forSelf: true, amountCents: 2500, paidAt: '2026-10-01 14:00:00', method: 'card', refunded: false, eventId: null },
  { id: 'pay-fx-1', kind: 'entry', what: 'Entry: Sample Fall Open, Open', forName: 'Pat Fixture', forSelf: true, amountCents: 3000, paidAt: '2026-09-12 15:00:00', method: 'recorded', refunded: true, eventId: 'fx-t-past' },
]

/** Holds the served build to what the app ships: the switches file has memberPayments on, once. Nothing is rewritten. */
async function switchOn(page: Page) {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const text = await response.text()
    const found = text.match(/memberPayments:!0/g) ?? []
    if (found.length !== 1) throw new Error(`expected memberPayments:!0 once in the switches file, found it ${found.length} times`)
    await route.fulfill({ response, body: text })
  })
}

async function open(page: Page, baseURL: string, address: string) {
  await switchOn(page)
  await page.clock.setFixedTime(NOW)
  const person = navPersona('parent', NOW)
  await page.route((url) => url.pathname === '/api/me/children', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ children: person.answers?.me.children ?? [] }),
  }))
  await page.route((url) => url.pathname === '/api/support', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tickets: [] }) }))
  await page.route((url) => url.pathname === '/api/me/payments', (route) => route.fulfill({
    status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'private, no-store' }, body: JSON.stringify({ payments: PAYMENTS, more: false }),
  }))
  await page.route((url) => url.pathname.startsWith('/api/me/payments/'), (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '')
    const payment = PAYMENTS.find((p) => p.id === id)
    return payment
      ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ payment, accountName: 'Pat Fixture' }) })
      : route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'We could not find that payment on your account.' }) })
  })
  const visit = await signInAs(page, person, baseURL)
  await page.goto(address)
  await waitForMemberAnswers(visit)
  return visit
}

/** The phone bar's last tab and the part of its sheet that holds My LCA's own groups: Menu with the chrome on (a11y-on), More with it off. */
async function openSections(page: Page) {
  const chrome = test.info().project.name === 'a11y-on'
  await page.getByRole('navigation', { name: 'My LCA sections' }).getByRole('button', { name: chrome ? 'Menu' : 'More' }).click()
  const sheet = page.getByRole('dialog', { name: chrome ? 'Menu' : 'More of My LCA' })
  return chrome ? sheet.locator('[data-slot="menu-sheet-page"]') : sheet
}

const axeFaults = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}: ${n.html.slice(0, 160)}`))
}

/** The links and buttons of the page's content shorter than 44 pixels; a link inside a sentence is left out (2.5.8). */
const shortTargets = (page: Page) => page.locator('#my-lca-content a, #my-lca-content button').evaluateAll((els) => {
  const inRunningText = (el: Element) => el.tagName === 'A' && Array.from(el.parentElement?.childNodes ?? [])
    .some((node) => node !== el && node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '')
  return els.filter((el) => !inRunningText(el) && el.getBoundingClientRect().height > 0 && el.getBoundingClientRect().height < 43.5)
    .map((el) => `${el.textContent?.trim()} ${el.getBoundingClientRect().height}`)
})

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`Payments at 390 pixels, ${scheme}, with memberPayments on`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
    })

    test('the list: what was paid, for whom, the day and the amount, clean under axe, 44 pixel targets, no sideways scroll', async ({ page, baseURL }) => {
      const visit = await open(page, baseURL!, '/dashboard?tab=payments')
      await expect(page.getByRole('heading', { level: 2, name: 'Payments' })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      const rows = page.getByRole('list', { name: 'Payments' }).getByRole('listitem')
      await expect(rows).toHaveCount(3)
      await expect(rows.nth(0)).toContainText('Entry: Sample Winter Open, K-5')
      await expect(rows.nth(0)).toContainText('For Robin Fixture · Thu, Dec 3, 2026')
      await expect(rows.nth(0)).toContainText('$20')
      await expect(rows.nth(1)).toContainText('For you')
      await expect(rows.nth(2)).toContainText('Marked refunded')
      await expect(rows.nth(0).getByRole('link', { name: 'Receipt, $20, Entry: Sample Winter Open, K-5, for Robin Fixture' })).toBeVisible()
      expect(await shortTargets(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(await axeFaults(page)).toEqual([])
      expect(visit.signInCalls).toEqual([])
    })

    test('the last tab opens a sheet with Payments under Account, and choosing it opens the list', async ({ page, baseURL }) => {
      await open(page, baseURL!, '/dashboard')
      const nav = page.getByRole('navigation', { name: 'My LCA sections' })
      await expect(nav).toBeVisible({ timeout: 15_000 })
      const sheet = await openSections(page)
      const link = sheet.getByRole('link', { name: 'Payments' })
      await expect(link).toBeVisible()
      // Measured once the sheet has finished opening.
      await expect.poll(async () => (await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(43.5)
      expect(await axeFaults(page)).toEqual([])
      await link.click()
      await expect(page).toHaveURL(/\/dashboard\?tab=payments$/)
      await expect(page.getByRole('heading', { level: 2, name: 'Payments' })).toBeFocused()
      await expect(page.getByRole('list', { name: 'Payments' })).toBeVisible()
    })

    test('a receipt: opened from its row, in the address, focus on its heading, clean under axe, and back again', async ({ page, baseURL }) => {
      await open(page, baseURL!, '/dashboard?tab=payments')
      await page.getByRole('link', { name: 'Receipt, $20, Entry: Sample Winter Open, K-5, for Robin Fixture' }).click()
      await expect(page).toHaveURL(/\/dashboard\?tab=payments&receipt=pay-fx-3$/)
      const heading = page.getByRole('heading', { level: 3, name: 'Payment receipt' })
      await expect(heading).toBeVisible()
      await expect(heading).toBeFocused()
      const receipt = page.getByRole('article', { name: 'Payment receipt' })
      await expect(receipt).toContainText('Louisiana Chess Association')
      await expect(receipt).toContainText('$20')
      await expect(receipt).toContainText('Paid by card on this site')
      await expect(receipt).toContainText('Thursday, December 3, 2026')
      await expect(receipt).toContainText('Robin Fixture')
      await expect(receipt).toContainText('pay-fx-3')
      await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeVisible()
      expect(await shortTargets(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(await axeFaults(page)).toEqual([])
      await page.getByRole('link', { name: 'All payments' }).click()
      await expect(page).toHaveURL(/\/dashboard\?tab=payments$/)
      await expect(page.getByRole('list', { name: 'Payments' })).toBeVisible()
    })

    test('a receipt that is not the reader\'s says so in words, clean under axe', async ({ page, baseURL }) => {
      await open(page, baseURL!, '/dashboard?tab=payments&receipt=pay-fx-someone-elses')
      await expect(page.getByRole('alert')).toContainText('We could not find that payment on your account.')
      await expect(page.getByRole('link', { name: 'All payments' })).toBeVisible()
      expect(await axeFaults(page)).toEqual([])
    })
  })
}

test.describe('Payments with the switch off', () => {
  test('there is no Payments item, and its address opens Home', async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.setFixedTime(NOW)
    const person = navPersona('parent', NOW)
    const asked: string[] = []
    // The switches file is rewritten in the browser to turn memberPayments off again.
    await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
      const response = await route.fetch()
      const text = await response.text()
      expect(text.match(/memberPayments:!0/g) ?? []).toHaveLength(1)
      await route.fulfill({ response, body: text.replace('memberPayments:!0', 'memberPayments:!1') })
    })
    await page.route((url) => url.pathname.startsWith('/api/me/payments'), (route) => { asked.push(route.request().url()); return route.abort() })
    await page.route((url) => url.pathname === '/api/me/children', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ children: person.answers?.me.children ?? [] }) }))
    await page.route((url) => url.pathname === '/api/support', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tickets: [] }) }))
    const visit = await signInAs(page, person, baseURL!)
    await page.goto('/dashboard?tab=payments')
    await waitForMemberAnswers(visit)
    await expect(page.getByRole('heading', { level: 2, name: 'Home' })).toBeVisible({ timeout: 15_000 })
    const sheet = await openSections(page)
    await expect(sheet.getByRole('link', { name: 'Security' })).toBeVisible()
    await expect(sheet.getByRole('link', { name: 'Payments' })).toHaveCount(0)
    expect(asked).toEqual([])
  })
})
