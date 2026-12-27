// test/a11y/pay-after-entry.spec.ts
//
// Straight to payment after entering yourself (switch payAfterEntry), on the
// event page at a phone's width (390), in light and in dark, in both test
// builds. The confirmation dialog names the step and the amount on its one
// gold button, says what comes next, is clean under axe at WCAG 2.2 AA, keeps
// both buttons 44 pixels tall and never scrolls sideways. Pressing the button
// makes the entry once and sends the same tab to the payment page.
//
// payAfterEntry ships on: the switches file the build serves is checked to hold it
// on, once. The member is the one of test/unit/fixtures/navPersonas.ts (made up),
// the event and the payment address are made up here, and the calls are
// answered in the browser: nothing reaches a database, and the payment
// address is refused by the test page, so no payment page is ever opened.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const NOW = new Date('2026-10-01T17:00:00Z')
const PAY_PAGE = 'https://pay.example.org/session-1'

/** Holds the served build to what the app ships: the switches file has payAfterEntry on, once. Nothing is rewritten. */
async function switchOn(page: Page) {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const text = await response.text()
    const found = text.match(/payAfterEntry:!0/g) ?? []
    if (found.length !== 1) throw new Error(`expected payAfterEntry:!0 once in the switches file, found it ${found.length} times`)
    await route.fulfill({ response, body: text })
  })
}

const section = (id: string, name: string, fee: number) => ({
  id, name, entryFee: fee, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: null, regular: fee, late: null },
})

const EVENT = {
  id: 'fx-t-pay', name: 'Sample Winter Open', location: 'Example City, LA', venue: 'Example Hall', date: '2026-10-24', end_date: null,
  entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
  sections: [section('s1', 'Open', 30), section('s2', 'Under 1200', 25)],
  rounds: 4, max_players: 40, status: 'upcoming', description: 'A made-up event.', registration_deadline: null, club_id: null, created_by: null,
  created_at: '2026-08-01 12:00:00', registration_status: 'open', registration_opens_at: null, is_rated: 0, is_visible: 1, round_schedule: [],
  registration_closes_at: '2026-10-22', custom_details: [], time_control: 'G/60;d5', registration_url: null, eligibility: null, organizer: null,
  pairing_system: 'uscf', accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 0,
  club_name: null, club_color: null, waitlist_count: 0,
}

/** Opens the made-up event as a signed-in member, with the entry call answered in the browser and counted. */
async function open(page: Page, baseURL: string) {
  await switchOn(page)
  await page.clock.setFixedTime(NOW)
  const calls = { entries: 0 }
  const visit = await signInAs(page, navPersona('active-member', NOW), baseURL)
  await page.route((url) => url.pathname === `/api/tournaments/${EVENT.id}`, (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ tournament: EVENT, roster: [], pairings: [], myRegistration: null }),
  }))
  await page.route((url) => url.pathname === `/api/tournaments/${EVENT.id}/remind`, (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ opted_in: false }),
  }))
  await page.route((url) => url.pathname === '/api/me/children', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ children: [] }),
  }))
  await page.route((url) => url.pathname === '/api/registrations', async (route) => {
    calls.entries += 1
    await route.fulfill({
      status: 201, contentType: 'application/json',
      body: JSON.stringify({ registration: { id: 'fx-r-new' }, payment: { id: 'pay-fx-r-new', amount: 30, status: 'pending' }, paymentUrl: PAY_PAGE, warnings: [], message: 'Registered for Sample Winter Open (Open). Complete payment to confirm your spot.' }),
    })
  })
  await page.goto(`/tournaments/${EVENT.id}`)
  await waitForMemberAnswers(visit)
  await expect(page.getByRole('heading', { level: 1, name: EVENT.name })).toBeVisible({ timeout: 15_000 })
  return calls
}

const axeFaults = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}: ${n.html.slice(0, 160)}`))
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`entering yourself at 390 pixels, ${scheme}, with payAfterEntry on`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
    })

    test('the dialog names the amount on one gold button, says what comes next, and is clean under axe', async ({ page, baseURL }) => {
      await open(page, baseURL!)
      await page.getByRole('combobox', { name: 'Section' }).selectOption('Open')
      await page.getByRole('button', { name: 'Register now' }).click()
      const dialog = page.getByRole('dialog', { name: 'Confirm registration' })
      await expect(dialog).toBeVisible()
      const pay = dialog.getByRole('button', { name: 'Register and pay $30' })
      await expect(pay).toBeVisible()
      await expect(dialog.getByText("Next you pay by card on Stripe's secure page. Your spot is confirmed once you have paid.")).toBeVisible()
      await expect(dialog.getByRole('button', { name: 'Confirm', exact: true })).toHaveCount(0)
      // Both buttons are 44 pixels tall, the gold one first on a phone, and nothing scrolls sideways.
      const payBox = (await pay.boundingBox())!
      const cancelBox = (await dialog.getByRole('button', { name: 'Cancel' }).boundingBox())!
      expect(payBox.height).toBeGreaterThanOrEqual(43.5)
      expect(cancelBox.height).toBeGreaterThanOrEqual(43.5)
      expect(payBox.y).toBeLessThan(cancelBox.y)
      expect(payBox.x + payBox.width).toBeLessThanOrEqual(390)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(await axeFaults(page)).toEqual([])
    })

    test('pressing it makes the entry once and sends the same tab to the payment page', async ({ page, baseURL, context, external }) => {
      const calls = await open(page, baseURL!)
      await page.getByRole('combobox', { name: 'Section' }).selectOption('Open')
      await page.getByRole('button', { name: 'Register now' }).click()
      const dialog = page.getByRole('dialog', { name: 'Confirm registration' })
      const leaving = page.waitForRequest((request) => request.url() === PAY_PAGE && request.isNavigationRequest())
      await dialog.getByRole('button', { name: 'Register and pay $30' }).click()
      await leaving
      expect(calls.entries).toBe(1)
      await expect.poll(() => external).toContain(PAY_PAGE)
      // The same tab: no new one was opened.
      expect(context.pages()).toHaveLength(1)
    })
  })
}
