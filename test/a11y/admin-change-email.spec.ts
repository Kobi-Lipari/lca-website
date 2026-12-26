// test/a11y/admin-change-email.spec.ts
//
// An LCA admin's "Change email" on Admin's members list, and a member's own
// way to it on My LCA, in a real browser at 390 by 844, signed in as made-up
// people (the planted session of test/a11y/signedIn.ts):
// - the row's button opens the window, which asks for the new address, then
//   shows the old and new address before anything is sent;
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing in it,
//   the window does not scroll sideways and the focus stays inside it;
// - a notice that did not go is said after the change;
// - on My LCA, Profile shows "Change email", which opens the form at the
//   email box.
// The members list and the change are answered in the browser.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'
import { asMembersPage } from '../unit/helpers/membersPage'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const ID = 'member-one-example'
const OLD = 'player.one@example.org'
const NEW = 'player.one.new.address@example.org'

const MEMBERS = [
  { id: ID, email: OLD, full_name: 'Player One', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, guardian_id: null, created_at: '2026-11-02 15:00:00' },
  { id: 'admin-two-example', email: 'admin.two@example.org', full_name: 'Admin Two', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'lca_admin', club_id: null, guardian_id: null, created_at: '2026-11-02 15:00:00' },
  { id: 'child-example', email: OLD, full_name: 'Child Sample', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, guardian_id: ID, created_at: '2026-11-02 15:00:00' },
]

const windowOf = (page: Page) => page.locator('[data-slot="change-email"]')
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

async function axeFindings(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).include('[data-slot="change-email"]').withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
}

/** A screenshot for a person to look at, only when EMAIL_SHOTS names a folder. */
async function shot(page: Page, name: string) {
  if (process.env.EMAIL_SHOTS) await page.screenshot({ path: `${process.env.EMAIL_SHOTS}/${test.info().project.name}-${name}.png`, scale: 'css' })
}

test('an admin changes a member email at 390 by 844, after seeing the old and new address', async ({ page, baseURL }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const sent: unknown[] = []
  await page.route((url) => url.pathname === '/api/admin/members', (route) => {
    const url = route.request().url()
    return route.fulfill({ status: 200, json: new URL(url).search ? asMembersPage(MEMBERS, url) : { members: MEMBERS } })
  })
  await page.route((url) => url.pathname === '/api/admin/board-seats', (route) => route.fulfill({ status: 200, json: { seats: [], holders: [], history: [] } }))
  await page.route((url) => url.pathname === `/api/admin/members/${ID}`, (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    sent.push(route.request().postDataJSON())
    return route.fulfill({ status: 200, json: { email: NEW, notified: { old: false, new: true }, recorded: true } })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  const visit = await signInAs(page, navPersona('admin'), baseURL!)
  await page.goto('/admin/members')
  await waitForMemberAnswers(visit)

  const open = page.getByRole('button', { name: 'Change email for Player One' })
  await expect(open).toBeVisible({ timeout: 15_000 })
  // Another LCA admin's row and a child's profile have none.
  await expect(page.getByRole('cell', { name: 'admin.two@example.org' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Change email for Admin Two' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Change email for Child Sample' })).toHaveCount(0)
  await open.scrollIntoViewIfNeeded()
  await shot(page, '1-list')
  await open.click()

  await expect(windowOf(page)).toBeVisible()
  await windowOf(page).getByLabel('New email').fill('not an address')
  await windowOf(page).getByRole('button', { name: 'Continue' }).click()
  await expect(windowOf(page).getByRole('alert')).toHaveText('Enter a whole email address, like name@example.org.')
  await windowOf(page).getByLabel('New email').fill(NEW)
  await shot(page, '2-enter')
  await windowOf(page).getByRole('button', { name: 'Continue' }).click()

  await expect(windowOf(page).getByText('Old email')).toBeVisible()
  await expect(windowOf(page).getByText(OLD, { exact: true })).toBeVisible()
  await expect(windowOf(page).getByText(NEW, { exact: true })).toBeVisible()
  expect(sent).toEqual([])
  expect(await axeFindings(page)).toEqual([])
  expect(await noSideScroll(page)).toBe(true)
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab')
    expect(await windowOf(page).evaluate((el) => el.contains(document.activeElement))).toBe(true)
  }
  await shot(page, '3-check')

  await windowOf(page).getByRole('button', { name: 'Change email' }).click()
  await expect(windowOf(page).getByRole('status')).toContainText(`now signs in with ${NEW}`)
  await expect(windowOf(page).getByRole('alert')).toHaveText(`The notice to ${OLD} could not be sent.`)
  expect(sent).toEqual([{ email: NEW, currentEmail: OLD }])
  expect(await axeFindings(page)).toEqual([])
  await shot(page, '4-done')
  await windowOf(page).getByRole('button', { name: 'Close' }).click()
  await expect(windowOf(page)).toHaveCount(0)
  // The member's row and the child's profile both show the new address.
  await expect(page.getByRole('cell', { name: NEW })).toHaveCount(2)
  expect(errors).toEqual([])
})

test('a member finds Change email on My LCA at 390 by 844', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const visit = await signInAs(page, navPersona('active-member'), baseURL!)
  await page.goto('/dashboard?tab=profile')
  await waitForMemberAnswers(visit)
  const button = page.getByRole('button', { name: 'Change email' })
  await expect(button).toBeVisible({ timeout: 15_000 })
  await button.scrollIntoViewIfNeeded()
  await shot(page, '5-profile')
  await button.click()
  await expect(page.getByLabel('Email', { exact: true })).toBeFocused()
  expect(await noSideScroll(page)).toBe(true)
  await shot(page, '6-profile-form')
})
