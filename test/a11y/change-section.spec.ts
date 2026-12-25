// test/a11y/change-section.spec.ts
//
// "Change section" on an entry that is not paid yet (switch changeSection),
// on the event page at a phone's width (390), in light and in dark, in both
// test builds, for a parent whose child has an unpaid entry. The button opens
// its form in place; the form is clean under axe at WCAG 2.2 AA, every
// control in it is 44 pixels tall and the page never scrolls sideways; a
// grade section keeps Save off until its box is ticked; saving sends the one
// change, once, and the page then says where the entry is and what the fee
// is now. A refusal is shown in words and the entry stays as it was.
//
// changeSection ships on: the switches file the build serves is checked to hold it
// on, once. The
// parent is the one of test/unit/fixtures/navPersonas.ts (made up); the
// event and the child's entry are made up here and answered in the browser.
// Nothing reaches a database and no payment call is made.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const NOW = new Date('2026-10-01T17:00:00Z')

/** Holds the served build to what the app ships: the switches file has changeSection on, once. Nothing is rewritten. */
async function switchOn(page: Page) {
  await page.route((url) => /\/assets\/features-[^/]+\.js$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    const text = await response.text()
    const found = text.match(/changeSection:!0/g) ?? []
    if (found.length !== 1) throw new Error(`expected changeSection:!0 once in the switches file, found it ${found.length} times`)
    await route.fulfill({ response, body: text })
  })
}

const section = (id: string, name: string, fee: number) => ({
  id, name, entryFee: fee, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, fees: { early: null, regular: fee, late: null },
})

const EVENT = {
  id: 'fx-t-family', name: 'Sample Fall Scholastic', location: 'Example City, LA', venue: 'Example Hall', date: '2026-10-24', end_date: null,
  entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
  sections: [section('s1', 'Open', 30), section('s2', 'Reserve', 20), { ...section('s3', 'K-5', 10), gradeMin: 0, gradeMax: 5 }],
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

/** Opens the made-up event as the parent of a child with an unpaid entry; the change is answered in the browser and kept. */
async function open(page: Page, baseURL: string, answer: { status: number; body: unknown }) {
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
    status: 200, contentType: 'application/json', body: JSON.stringify({ children: [child('fx-c-1', 'Robin Fixture', ENTRY), child('fx-c-2', 'Sam Fixture')] }),
  }))
  await page.route((url) => url.pathname === `/api/registrations/${ENTRY.id}`, async (route) => {
    sent.push(route.request().postDataJSON())
    await route.fulfill({ status: answer.status, contentType: 'application/json', body: JSON.stringify(answer.body) })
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

const SAVED = { status: 200, body: { registration: { ...ENTRY, section: 'K-5', bye_rounds: [] }, feeNote: 'The entry fee is now $10.' } }

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`"Change section" at 390 pixels, ${scheme}, with changeSection on`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
    })

    test('the button and its form: clean under axe, 44 pixel targets, no sideways scroll, and Save waits for the grade box', async ({ page, baseURL }) => {
      const sent = await open(page, baseURL!, SAVED)
      const button = page.getByRole('button', { name: 'Change section for Robin Fixture' })
      await expect(button).toBeVisible()
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
      expect(await axeFaults(page)).toEqual([])

      await button.click()
      const form = page.locator('[data-slot="change-section"]')
      const select = form.getByLabel("New section for Robin Fixture's entry")
      await expect(select).toBeFocused()
      await select.selectOption('K-5')
      const save = form.getByRole('button', { name: 'Save section' })
      await expect(save).toBeDisabled()
      const short = await form.locator('select, button').evaluateAll((els) =>
        els.filter((el) => el.getBoundingClientRect().height > 0 && el.getBoundingClientRect().height < 43.5).map((el) => `${el.tagName} ${el.textContent?.trim().slice(0, 30)} ${el.getBoundingClientRect().height}`))
      expect(short).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(await axeFaults(page)).toEqual([])

      await form.getByRole('checkbox').check()
      await expect(save).toBeEnabled()
      await save.click()
      await expect(form.getByRole('status')).toHaveText('Robin Fixture is now in K-5. The entry fee is now $10.')
      await expect(page.getByText('Robin Fixture · K-5 · payment pending')).toBeVisible()
      expect(sent).toEqual([{ section: 'K-5', gradeRange: '0-5' }])
      expect(await axeFaults(page)).toEqual([])
    })

    test('a refusal is shown in words, and the entry stays as it was', async ({ page, baseURL }) => {
      await open(page, baseURL!, { status: 400, body: { error: 'This player has already been paired and cannot change sections' } })
      await page.getByRole('button', { name: 'Change section for Robin Fixture' }).click()
      const form = page.locator('[data-slot="change-section"]')
      await form.getByRole('button', { name: 'Save section' }).click()
      await expect(form.getByRole('alert')).toHaveText('This player has already been paired and cannot change sections')
      await expect(page.getByText('Robin Fixture · Open · payment pending')).toBeVisible()
      expect(await axeFaults(page)).toEqual([])
    })
  })
}
