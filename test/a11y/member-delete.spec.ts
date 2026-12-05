// test/a11y/member-delete.spec.ts
//
// Admin's member delete window (decisions 95 and 111) in a real browser,
// signed in as a made-up LCA admin (the planted session of
// test/a11y/signedIn.ts), at 390 by 844, on every build:
// - the row's Delete opens a check with Continue; Continue opens the window
//   with what stands in the way (a child account and a paid entry in an event
//   still to come);
// - for a member who made an event and is in the activity log, the window
//   says why the account can't be deleted and offers only to turn it off;
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing in it;
// - the window does not scroll sideways, and the focus stays inside it;
// - in forced colours, a focused select and checkbox each show an
//   outline, since the ring's shadow is taken away there;
// - no script error and no request to another host.
// Every call the page makes for the members, the board seats and the delete
// is answered in the browser, so nothing reaches the local server's database.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'
import { asMembersPage } from '../unit/helpers/membersPage'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const GONE = 'member-gone-example'

const MEMBERS = [
  { id: GONE, email: 'player.one@example.org', full_name: 'Player One', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-11-02 15:00:00' },
  { id: 'member-two-example', email: 'player.two@example.org', full_name: 'Player Two', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-11-02 15:00:00' },
]

const BLOCKERS = {
  member: { id: GONE, fullName: 'Player One', role: 'member' },
  games: { count: 0, items: [] },
  pendingPayments: 0,
  events: { count: 0, items: [] },
  children: { count: 1, items: [{ id: 'child-example', fullName: 'Child Sample' }] },
  logLines: { count: 0, items: [] },
  payments: { completed: 1, failed: 0, unfinished: 0 },
  registrations: { count: 1, items: [{ id: 'reg-example', name: 'Sample Spring Open', date: '2027-03-13' }] },
  paidUpcoming: { count: 1, items: [{ id: 'reg-example', name: 'Sample Spring Open', date: '2027-03-13', amount: 30 }] },
  counts: {
    ownTickets: 1, ratingHistory: 2, scanUsage: 0, reminders: 0, directing: 0, clubOfficer: 0, boardSeats: 0,
    campaignRecipients: 0, repRequests: 0, checkMarks: 0, repliesKept: 1, namesCleared: 1,
  },
}
const NEEDS_CHOICE = 'Nothing was changed. Choose what happens to the records below, then press Delete member.'

/** A member who made an event and is in the activity log: never deleted (decision 111). */
const KEPT = {
  ...BLOCKERS,
  events: { count: 1, items: [{ id: 'event-example', name: 'Sample Winter Open', date: '2027-01-16' }] },
  logLines: { count: 1, items: [{ id: 'log-example', action: 'tournament_create', date: '2026-11-02 15:00:00', words: 'Sample Winter Open' }] },
}
const EVENTS_KEPT = "Nothing was changed. They made events on the site, so their account can't be deleted. Turn off their account instead."

async function axeFindings(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).include('[data-slot="member-delete"]').withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
}

/** Answers the members list and the delete in the browser, and counts the deletes. */
async function standIn(page: Page, answer: { error: string; blockers: unknown } = { error: NEEDS_CHOICE, blockers: BLOCKERS }): Promise<string[]> {
  const deletes: string[] = []
  // The Members tab reads a page of the list (the paging plan's third part); a delete that needs a new guardian reads it
  // whole.
  await page.route((url) => url.pathname === '/api/admin/members', (route) => {
    const url = route.request().url()
    return route.fulfill({ status: 200, json: new URL(url).search ? asMembersPage(MEMBERS, url) : { members: MEMBERS } })
  })
  // The section reads the board seats beside the members; none here.
  await page.route((url) => url.pathname === '/api/admin/board-seats', (route) => route.fulfill({ status: 200, json: { seats: [], holders: [], history: [] } }))
  await page.route((url) => url.pathname === `/api/admin/members/${GONE}`, (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    deletes.push(route.request().postData() ?? '')
    return route.fulfill({ status: 409, json: { ...answer, fingerprint: 'fingerprint-example' } })
  })
  return deletes
}

const windowOf = (page: Page) => page.locator('[data-slot="member-delete"]')

test('the member delete window at 390 by 844: nothing for axe, no sideways scroll, the focus kept, and an outline in forced colours', async ({ page, external, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const deletes = await standIn(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const visit = await signInAs(page, navPersona('admin'), baseURL!)
  await page.goto('/admin/members')
  await waitForMemberAnswers(visit)
  const row = page.getByLabel('Name for Player One').locator('xpath=ancestor::tr')
  await expect(row).toHaveCount(1, { timeout: 15_000 })

  await row.getByRole('button', { name: 'Delete Player One' }).click()
  await expect(page.getByText("Delete Player One's account? If nothing needs a choice, it is deleted now, and that can't be undone. If something does, a list shows it first.")).toBeVisible()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(windowOf(page)).toBeVisible()
  await expect(windowOf(page).getByRole('alert')).toHaveText(NEEDS_CHOICE)
  expect(deletes).toEqual([''])

  expect(await axeFindings(page)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    expect(await windowOf(page).evaluate((el) => el.contains(document.activeElement))).toBe(true)
  }

  // Forced colours take the ring's shadow away; the outline stays.
  await page.emulateMedia({ forcedColors: 'active' })
  const controls = [
    windowOf(page).getByLabel('New guardian for Child Sample'),
    windowOf(page).getByRole('checkbox', { name: 'A refund may be owed for these entries' }),
  ]
  for (const control of controls) {
    await control.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(control).toBeFocused()
    const outline = await control.evaluate((el) => {
      const style = getComputedStyle(el)
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) }
    })
    expect(outline.style).not.toBe('none')
    expect(outline.width).toBeGreaterThan(0)
  }

  expect(errors).toEqual([])
  expect(external).toEqual([])
})

test('a member who made an event and is in the activity log: the window says why, offers only to turn the account off, and has nothing for axe', async ({ page, external, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await standIn(page, { error: EVENTS_KEPT, blockers: KEPT })
  await page.setViewportSize({ width: 390, height: 844 })
  const visit = await signInAs(page, navPersona('admin'), baseURL!)
  await page.goto('/admin/members')
  await waitForMemberAnswers(visit)
  const row = page.getByLabel('Name for Player One').locator('xpath=ancestor::tr')
  await expect(row).toHaveCount(1, { timeout: 15_000 })

  // The row's Delete button names the member (moved by the Members table's row names, #222).
  await row.getByRole('button', { name: 'Delete Player One' }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(windowOf(page)).toBeVisible()
  await expect(windowOf(page).getByRole('alert')).toHaveText(EVENTS_KEPT)
  await expect(windowOf(page).getByRole('heading', { name: 'Events they made' })).toBeVisible()
  await expect(windowOf(page).getByRole('heading', { name: 'Activity log' })).toBeVisible()
  await expect(windowOf(page).getByRole('button', { name: 'Turn off their account instead' })).toBeVisible()
  await expect(windowOf(page).getByRole('button', { name: 'Delete member' })).toHaveCount(0)

  expect(await axeFindings(page)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(errors).toEqual([])
  expect(external).toEqual([])
})
