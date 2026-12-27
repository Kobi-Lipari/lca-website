// test/a11y/member-features-together.spec.ts
//
// The member features together on the event page, as the app ships them (no
// switch is rewritten), at a phone's width (390), in light and in dark, in
// both test builds: a parent with one child entered and unpaid and one not
// entered. The "Who is playing?" list offers Change section on the unpaid
// entry; the move is saved; then the other child is ticked and the one press
// sends the same tab to the payment page. The page stays clean under axe at
// WCAG 2.2 AA, every button and select in the list is 44 pixels tall and
// nothing scrolls sideways. A member with no children goes straight to payment
// from the confirmation dialog. The people, the event and the payment address
// are made up and every call is answered in the browser.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const NOW = new Date('2026-10-01T17:00:00Z')
const PAY_PAGE = 'https://pay.example.org/family-1'

/** Holds the served build to what the app ships: the switches file has whoIsPlaying on, once. Nothing is rewritten. */

const section = (id: string, name: string, fee: number) => ({
  id, name, entryFee: fee, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: null, regular: fee, late: null },
})

const EVENT = {
  id: 'fx-t-family', name: 'Sample Fall Scholastic', location: 'Example City, LA', venue: 'Example Hall', date: '2026-10-24', end_date: null,
  entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
  sections: [section('s1', 'Open', 30), section('s2', 'Reserve', 20)],
  rounds: 4, max_players: 40, status: 'upcoming', description: 'A made-up event.', registration_deadline: null, club_id: null, created_by: null,
  created_at: '2026-08-01 12:00:00', registration_status: 'open', registration_opens_at: null, is_rated: 0, is_visible: 1, round_schedule: [],
  registration_closes_at: '2026-10-22', custom_details: [], time_control: 'G/60;d5', registration_url: null, eligibility: null, organizer: null,
  pairing_system: 'uscf', accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 0,
  club_name: null, club_color: null, waitlist_count: 0,
}

const child = (id: string, name: string, registration: unknown = null) => ({
  id, full_name: name, uscf_id: '22220000', uscf_rating: 900, membership_status: 'active', membership_expiry: '2027-05-01', membership_type: 'family',
  created_at: '2026-01-01', registration,
})

const ENTRY = { id: 'fx-r-1', section: 'Open', payment_status: 'pending', withdrawn_at: null, waitlisted_at: null }

async function open(page: Page, baseURL: string, children: unknown[]) {
  await page.clock.setFixedTime(NOW)
  const sent = { moves: [] as unknown[], family: [] as unknown[], single: [] as unknown[] }
  const visit = await signInAs(page, navPersona('parent', NOW), baseURL)
  const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
  await page.route((url) => url.pathname === `/api/tournaments/${EVENT.id}`, (route) => route.fulfill(json({ tournament: EVENT, roster: [], pairings: [], myRegistration: null })))
  await page.route((url) => url.pathname === `/api/tournaments/${EVENT.id}/remind`, (route) => route.fulfill(json({ opted_in: false })))
  await page.route((url) => url.pathname === '/api/me/children', (route) => route.fulfill(json({ children })))
  await page.route((url) => url.pathname === `/api/registrations/${ENTRY.id}`, async (route) => {
    sent.moves.push(route.request().postDataJSON())
    await route.fulfill(json({ registration: { ...ENTRY, section: 'Reserve' }, feeNote: 'The entry fee is now $20.' }))
  })
  await page.route((url) => url.pathname === '/api/registrations/batch', async (route) => {
    sent.family.push(route.request().postDataJSON())
    await route.fulfill(json({ registrations: [], total: 30, paymentUrl: PAY_PAGE, message: 'Registered.' }, 201))
  })
  await page.route((url) => url.pathname === '/api/registrations', async (route) => {
    sent.single.push(route.request().postDataJSON())
    await route.fulfill(json({ registration: { ...ENTRY, id: 'fx-r-2' }, paymentUrl: PAY_PAGE, message: 'Registered.' }, 201))
  })
  await page.goto(`/tournaments/${EVENT.id}`)
  await waitForMemberAnswers(visit)
  await expect(page.getByRole('heading', { level: 1, name: EVENT.name })).toBeVisible({ timeout: 15_000 })
  return sent
}

const axeFaults = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} at ${n.target.map(String).join(' ')}: ${n.html.slice(0, 160)}`))
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const short = (page: Page) => page.locator('[data-slot="who-is-playing"] button, [data-slot="who-is-playing"] select').evaluateAll((els) => els
  .filter((el) => (el as HTMLElement).offsetParent !== null && el.getBoundingClientRect().height < 43.5).map((el) => el.outerHTML.slice(0, 120)))

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the member features together at 390 pixels, ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 390, height: 844 }) })

    test('a parent moves an unpaid entry, then enters the other child and is sent to payment', async ({ page, baseURL }) => {
      const sent = await open(page, baseURL!, [child('fx-c-1', 'Robin Fixture', ENTRY), child('fx-c-2', 'Sam Fixture')])
      const list = page.locator('[data-slot="who-is-playing"]')
      await expect(list.getByRole('heading', { name: 'Who is playing?' })).toBeVisible()
      await list.getByRole('button', { name: 'Change section for Robin Fixture' }).click()
      await list.getByRole('combobox', { name: /New section/ }).selectOption('Reserve')
      expect(await axeFaults(page)).toEqual([])
      expect(await short(page)).toEqual([])
      expect(await sideways(page)).toBe(0)
      await list.getByRole('button', { name: 'Save section' }).click()
      await expect(list).toContainText('The entry fee is now $20.')
      await expect(list).toContainText('Robin Fixture · Reserve · payment pending')
      expect(sent.moves).toHaveLength(1)
      await list.getByRole('checkbox', { name: /Sam Fixture/ }).check()
      await list.getByRole('combobox', { name: 'Section for Sam Fixture' }).selectOption('Open')
      // The button comes on with a short fade; axe reads it once it has its full colour.
      await expect(list.getByRole('button', { name: 'Register Sam Fixture, pay $30' })).toHaveCSS('opacity', '1')
      expect(await axeFaults(page)).toEqual([])
      expect(await short(page)).toEqual([])
      expect(await sideways(page)).toBe(0)
      const left = page.waitForRequest(PAY_PAGE)
      await list.getByRole('button', { name: 'Register Sam Fixture, pay $30' }).click()
      await left
      expect(sent.family).toHaveLength(1)
      expect(sent.single).toHaveLength(0)
    })

    test('a member with no children goes straight to payment from the dialog', async ({ page, baseURL }) => {
      const sent = await open(page, baseURL!, [])
      await page.getByRole('combobox', { name: 'Section' }).selectOption('Open')
      await page.getByRole('button', { name: 'Register now' }).last().click()
      const dialog = page.getByRole('dialog')
      expect(await axeFaults(page)).toEqual([])
      expect(await sideways(page)).toBe(0)
      const left = page.waitForRequest(PAY_PAGE)
      await dialog.getByRole('button', { name: 'Register and pay $30' }).click()
      await left
      expect(sent.single).toHaveLength(1)
      expect(sent.family).toHaveLength(0)
    })
  })
}
