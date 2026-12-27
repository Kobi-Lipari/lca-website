// test/a11y/who-is-playing.spec.ts
//
// One "Who is playing?" list on the event page (switch whoIsPlaying) at a
// phone's width (390), in light and in dark, in both test builds, for a
// parent with two children. The card draws one list and one gold button and
// no single Register form; it is clean under axe at WCAG 2.2 AA; every box,
// section and button in it is 44 pixels tall; the page never scrolls
// sideways; and the one press enters everyone ticked, once, and sends the
// same tab to the one payment page.
//
// whoIsPlaying ships on: the switches file the build serves is checked to hold it
// on, once. The
// parent is the one of test/unit/fixtures/navPersonas.ts (made up); the
// event, the children's entries and the payment address are made up here and
// answered in the browser. Nothing reaches a database, and the payment
// address is refused by the test page, so no payment page is ever opened.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const NOW = new Date('2026-10-01T17:00:00Z')
const PAY_PAGE = 'https://pay.example.org/family-1'

/** Holds the served build to what the app ships: the switches file has whoIsPlaying on, once. Nothing is rewritten. */
async function switchOn(page: Page) {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const text = await response.text()
    const found = text.match(/whoIsPlaying:!0/g) ?? []
    if (found.length !== 1) throw new Error(`expected whoIsPlaying:!0 once in the switches file, found it ${found.length} times`)
    await route.fulfill({ response, body: text })
  })
}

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

/** Opens the made-up event as the parent, with the family's calls answered in the browser and the entry call counted. */
async function open(page: Page, baseURL: string, children: unknown[]) {
  await switchOn(page)
  await page.clock.setFixedTime(NOW)
  const sent: unknown[] = []
  const visit = await signInAs(page, navPersona('parent', NOW), baseURL)
  await page.route((url) => url.pathname === `/api/tournaments/${EVENT.id}`, (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ tournament: EVENT, roster: [], pairings: [], myRegistration: null }),
  }))
  await page.route((url) => url.pathname === `/api/tournaments/${EVENT.id}/remind`, (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ opted_in: false }),
  }))
  await page.route((url) => url.pathname === '/api/me/children', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ children }),
  }))
  await page.route((url) => url.pathname === '/api/registrations/batch', async (route) => {
    sent.push(route.request().postDataJSON())
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ registrations: [], total: 50, paymentUrl: PAY_PAGE, message: 'Registered.' }) })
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

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`"Who is playing?" at 390 pixels, ${scheme}, with whoIsPlaying on`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
    })

    test('one list and one gold button, no single form, clean under axe, 44 pixel targets, no sideways scroll', async ({ page, baseURL }) => {
      await open(page, baseURL!, [child('fx-c-1', 'Robin Fixture'), child('fx-c-2', 'Sam Fixture')])
      const list = page.locator('[data-slot="who-is-playing"]')
      await expect(list.getByRole('heading', { level: 3, name: 'Who is playing?' })).toBeVisible()
      await expect(list.getByRole('checkbox')).toHaveCount(3)
      await expect(page.getByRole('button', { name: 'Register now' })).toHaveCount(0)
      await expect(page.getByText('Register your family')).toHaveCount(0)
      // Nothing ticked: the one button is off and says what to do.
      await expect(list.getByRole('button', { name: 'Choose who is playing' })).toBeDisabled()
      expect(await axeFaults(page)).toEqual([])

      await list.getByRole('checkbox', { name: 'Robin Fixture' }).check()
      await list.getByRole('checkbox', { name: 'Sam Fixture' }).check()
      await list.getByLabel('Section for Robin Fixture').selectOption('Open')
      await list.getByLabel('Section for Sam Fixture').selectOption('Reserve')
      await expect(list.getByText('Total $50')).toBeVisible()
      const button = list.getByRole('button', { name: 'Register 2, pay $50' })
      await expect(button).toBeEnabled()

      // One gold button in the card, and every target in the list is 44 pixels tall.
      const gold = await page.locator('main button').evaluateAll((els) => els.filter((el) => (el as HTMLElement).offsetParent !== null && getComputedStyle(el).backgroundColor === 'rgb(200, 169, 74)').length)
      expect(gold).toBe(1)
      const short = await list.locator('label:has(input[type="checkbox"]):not(:has(input.size-4)), select, button').evaluateAll((els) =>
        els.filter((el) => el.getBoundingClientRect().height > 0 && el.getBoundingClientRect().height < 43.5).map((el) => `${el.tagName} ${el.textContent?.trim().slice(0, 30)} ${el.getBoundingClientRect().height}`))
      expect(short).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(await axeFaults(page)).toEqual([])
    })

    test('the one press enters everyone ticked, once, and sends the same tab to the one payment page', async ({ page, baseURL, context, external }) => {
      const sent = await open(page, baseURL!, [child('fx-c-1', 'Robin Fixture'), child('fx-c-2', 'Sam Fixture')])
      const list = page.locator('[data-slot="who-is-playing"]')
      await list.getByRole('checkbox', { name: /\(me\)$/ }).check()
      await list.getByRole('checkbox', { name: 'Sam Fixture' }).check()
      await list.getByRole('combobox', { name: /Section for .*\(me\)$/ }).selectOption('Open')
      await list.getByLabel('Section for Sam Fixture').selectOption('Reserve')
      const leaving = page.waitForRequest((request) => request.url() === PAY_PAGE && request.isNavigationRequest())
      await list.getByRole('button', { name: 'Register 2, pay $50' }).click()
      await leaving
      expect(sent).toEqual([{ tournamentId: EVENT.id, entries: [{ section: 'Open', byeRounds: [], gradeRange: null }, { memberId: 'fx-c-2', section: 'Reserve', byeRounds: [], gradeRange: null }] }])
      await expect.poll(() => external).toContain(PAY_PAGE)
      expect(context.pages()).toHaveLength(1)
    })

    test('a child already entered is listed with where the entry stands, clean under axe', async ({ page, baseURL }) => {
      await open(page, baseURL!, [
        child('fx-c-1', 'Robin Fixture', { id: 'fx-r-1', section: 'Open', payment_status: 'pending', withdrawn_at: null, waitlisted_at: null }),
        child('fx-c-2', 'Sam Fixture'),
      ])
      const list = page.locator('[data-slot="who-is-playing"]')
      await expect(list.getByRole('list', { name: 'Already entered' })).toContainText('Robin Fixture · Open · payment pending')
      await expect(list.getByRole('checkbox')).toHaveCount(2)
      expect(await axeFaults(page)).toEqual([])
    })
  })
}
