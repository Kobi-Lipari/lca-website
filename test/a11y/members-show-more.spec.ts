// test/a11y/members-show-more.spec.ts
//
// Admin's Members tab read a page at a time (the paging plan's third part), in
// a real browser, signed in as a made-up LCA admin (the planted session of
// test/a11y/signedIn.ts), at 390 by 844 and at 1280 by 800, in light mode and,
// on the build that has it, dark:
// - the first page of 100 rows, the heading's count of every match, and a
//   "Show more" button under the rows that says how many are left;
// - the button is at least 44 by 44 pixels, and axe with the WCAG 2.0, 2.1 and
//   2.2 A and AA rules finds nothing in the tab, the rows' own selects and date
//   boxes among them, each named for its member;
// - while the next page loads, the button reads "Loading…", is held, and keeps
//   the focus; once the last page is in, the button is gone and the focus is
//   on the first row it brought;
// - the page does not scroll sideways, and there is no script error and no
//   request to another host.
// Every call for the members and the board seats is answered in the browser,
// from 250 made-up players, so nothing reaches the local server's database.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'
import { asMembersPage } from '../unit/helpers/membersPage'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const MEMBERS = Array.from({ length: 250 }, (_, i) => {
  const n = String(i + 1).padStart(3, '0')
  return { id: `member-${n}-example`, email: `player-${n}@example.org`, full_name: `Player ${n}`, uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-11-02 15:00:00' }
})

/** Answers the members and the board seats in the browser; a later page waits until `release` is called. */
async function standIn(page: Page): Promise<{ release: () => void }> {
  let release!: () => void
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route((url) => url.pathname === '/api/admin/members', async (route) => {
    const url = route.request().url()
    if (Number(new URL(url).searchParams.get('offset') ?? 0) > 0) await held
    return route.fulfill({ status: 200, json: asMembersPage(MEMBERS, url) })
  })
  // One seat, held by the first player, so that row draws its seat chip and the plus beside it.
  const seat = { id: 'seat-example', slug: 'seat-example', role: 'Sample seat', category: 'officer', is_active: 1, is_shared: 0, is_listed: 1, sort_order: 10, fallback_name: '', ticket_count: 0, regions: [] }
  const holder = { assignment_id: 'assignment-example', seat_id: seat.id, member_id: MEMBERS[0].id, member_name: MEMBERS[0].full_name, member_email: MEMBERS[0].email, started_at: '2026-01-01' }
  await page.route((url) => url.pathname === '/api/admin/board-seats', (route) => route.fulfill({ status: 200, json: { seats: [seat], holders: [holder], history: [], regionClubs: [] } }))
  return { release: () => release() }
}

async function axeFindings(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).include('main').withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
}

const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 800 }]

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the Members tab's "Show more" at ${size.width} by ${size.height}, ${scheme}: 44 pixels, nothing for axe, and the focus kept`, async ({ page, external, baseURL }, testInfo) => {
      test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      const { release } = await standIn(page)
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      const visit = await signInAs(page, navPersona('admin'), baseURL!)
      await page.goto('/admin/members')
      await waitForMemberAnswers(visit)

      const main = page.getByRole('main')
      await expect(main.getByRole('heading', { name: 'Members · 250 active' })).toBeVisible({ timeout: 15_000 })
      await expect(main.getByLabel(/^Name for Player /)).toHaveCount(100)
      const more = main.getByRole('button', { name: 'Show 100 more (150 left)' })
      await expect(more).toBeVisible()
      await expect(main.getByRole('button', { name: 'Add a seat for Player 001' })).toBeVisible()
      const box = await more.boundingBox()
      expect(box && box.width >= 44 && box.height >= 44, `the button is ${box?.width} by ${box?.height}`).toBe(true)
      expect(await axeFindings(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

      // The next page is held: the button says so, is held, and keeps the focus.
      await more.focus()
      await page.keyboard.press('Enter')
      const loading = main.getByRole('button', { name: 'Loading…' })
      await expect(loading).toHaveAttribute('aria-disabled', 'true')
      await expect(loading).toBeFocused()
      release()
      const last = main.getByRole('button', { name: 'Show 50 more (50 left)' })
      await expect(last).toBeFocused()
      await expect(main.getByLabel(/^Name for Player /)).toHaveCount(200)

      // The last page: the button is gone, and the focus is on the first row it brought.
      await page.keyboard.press('Enter')
      await expect(main.getByLabel(/^Name for Player /)).toHaveCount(250)
      await expect(main.getByRole('button', { name: /^Show \d+ more/ })).toHaveCount(0)
      await expect(page.locator('#member-row-member-201-example')).toBeFocused()
      // The row that took the focus, with the rows it came with: axe finds nothing.
      expect(await axeFindings(page)).toEqual([])
      const ring = await page.locator('#member-row-member-201-example').evaluate((el) => getComputedStyle(el).boxShadow)
      expect(ring, 'the focused row shows a ring').not.toBe('none')

      expect(errors).toEqual([])
      expect(external).toEqual([])
    })
  }
}
