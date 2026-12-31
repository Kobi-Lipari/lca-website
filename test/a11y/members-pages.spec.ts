// test/a11y/members-pages.spec.ts
//
// Admin's Members tab in numbered pages of 50 (src/components/Pager.tsx and
// src/areas/admin/useMembersPages.ts), in a real browser, signed in as a
// made-up LCA admin (the planted session of test/a11y/signedIn.ts), at 390 by
// 844 and at 1280 by 800, in light mode and, on the build that has it, dark:
// - the first page of 50 rows, the heading's count of every match, the count
//   line "Showing 1 to 50 of 1,203 members", and the page links under the rows:
//   Previous, 1 2 3 4 … 25 and Next, each named, the current one marked;
// - every link, and Previous held on page 1, is at least 44 by 44 pixels, and
//   axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules, run from the top of the
//   page each time, finds nothing in the tab,
//   the rows' own selects and date boxes among them, each named for its member;
// - the keyboard reaches the links in order and Enter follows one: the next
//   page is read, the address says ?page=2, the focus stays on the link, and
//   once Next stops being a link on the last page the focus is on the current
//   page's link; Back returns to the page before;
// - a search goes back to page 1, with the search in the address;
// - "US Chess names" opened on the tab: 44 pixel targets, nothing for axe, and the focus kept;
// - the page does not scroll sideways, and there is no script error and no
//   request to another host.
// Every call for the members and the board seats is answered in the browser,
// from 1,203 made-up players, so nothing reaches the local server's database.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'
import { asMembersPage } from '../unit/helpers/membersPage'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const MEMBERS = Array.from({ length: 1203 }, (_, i) => {
  const n = String(i + 1).padStart(4, '0')
  return { id: `member-${n}-example`, email: `player-${n}@example.org`, full_name: `Player ${n}`, uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-11-02 15:00:00' }
})

/** Answers the members and the board seats in the browser, and keeps what each members call asked for. */
async function standIn(page: Page): Promise<{ asked: URLSearchParams[] }> {
  const asked: URLSearchParams[] = []
  await page.route((url) => url.pathname === '/api/admin/members', (route) => {
    const url = route.request().url()
    asked.push(new URL(url).searchParams)
    return route.fulfill({ status: 200, json: asMembersPage(MEMBERS, url) })
  })
  // One seat, held by the first player, so that row draws its seat chip and the plus beside it.
  const seat = { id: 'seat-example', slug: 'seat-example', role: 'Sample seat', category: 'officer', is_active: 1, is_shared: 0, is_listed: 1, sort_order: 10, fallback_name: '', ticket_count: 0, regions: [] }
  const holder = { assignment_id: 'assignment-example', seat_id: seat.id, member_id: MEMBERS[0].id, member_name: MEMBERS[0].full_name, member_email: MEMBERS[0].email, started_at: '2026-01-01' }
  await page.route((url) => url.pathname === '/api/admin/board-seats', (route) => route.fulfill({ status: 200, json: { seats: [seat], holders: [holder], history: [], regionClubs: [] } }))
  return { asked }
}

async function axeFindings(page: Page): Promise<string[]> {
  // Each run is made from the top of the page, as the first one is. With the page scrolled down at 1280 wide, axe flags
  // the Admin sidebar's own links for target size; that sidebar is not this tab's, and this change does not touch it.
  await page.evaluate(() => window.scrollTo(0, 0))
  // axe reads the colours as they are drawn at that moment; a colour still fading (a link turning current) is not the
  // page's colour. Nothing in the tab should still be moving, and the run waits for that rather than sampling a blend.
  await page.waitForFunction(() => document.getAnimations().length === 0)
  const results = await new AxeBuilder({ page }).include('main').withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
}

const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 800 }]

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the Members tab's page links at ${size.width} by ${size.height}, ${scheme}: named, 44 pixels, nothing for axe, and the focus kept`, async ({ page, external, baseURL }, testInfo) => {
      test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      const { asked } = await standIn(page)
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      const visit = await signInAs(page, navPersona('admin'), baseURL!)
      await page.goto('/admin/members')
      await waitForMemberAnswers(visit)

      const main = page.getByRole('main')
      await expect(main.getByRole('heading', { name: 'Members · 1203 active' })).toBeVisible({ timeout: 15_000 })
      await expect(main.getByLabel(/^Name for Player /)).toHaveCount(50)
      await expect(main.getByText('Showing 1 to 50 of 1,203 members')).toBeVisible()
      await expect(main.getByRole('button', { name: 'Add a seat for Player 0001' })).toBeVisible()
      // One page asked of the server, never the whole list.
      expect(asked.every((q) => q.get('limit') === '50')).toBe(true)

      const nav = main.getByRole('navigation', { name: 'Members pages' })
      const links = nav.getByRole('link')
      await expect(links).toHaveCount(7)
      expect(await links.evaluateAll((all) => all.map((a) => a.getAttribute('aria-label')))).toEqual(
        ['Previous page', 'Page 1', 'Page 2', 'Page 3', 'Page 4', 'Page 25', 'Next page'],
      )
      await expect(nav.getByRole('link', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'page')
      await expect(nav.getByRole('link', { name: 'Previous page', exact: true })).toHaveAttribute('aria-disabled', 'true')
      for (const box of await links.evaluateAll((all) => all.map((a) => {
        const r = a.getBoundingClientRect()
        return { name: a.getAttribute('aria-label'), width: r.width, height: r.height }
      }))) {
        expect(box.width >= 44 && box.height >= 44, `${box.name} is ${box.width} by ${box.height}`).toBe(true)
      }
      expect(await axeFindings(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

      // The keyboard: Tab from Page 1 reaches Page 2, and Enter follows it; the focus stays on it.
      await nav.getByRole('link', { name: 'Page 1', exact: true }).focus()
      await page.keyboard.press('Tab')
      await expect(nav.getByRole('link', { name: 'Page 2', exact: true })).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(main.getByText('Showing 51 to 100 of 1,203 members')).toBeVisible()
      await expect(page).toHaveURL(/\/admin\/members\?page=2$/)
      await expect(nav.getByRole('link', { name: 'Page 2', exact: true })).toHaveAttribute('aria-current', 'page')
      await expect(nav.getByRole('link', { name: 'Page 2', exact: true })).toBeFocused()
      await expect(main.getByLabel('Name for Player 0051')).toBeVisible()
      expect(await axeFindings(page)).toEqual([])

      // The last page by its link, then Next is held and the focus is on the current page's link.
      await nav.getByRole('link', { name: 'Page 25', exact: true }).focus()
      await page.keyboard.press('Enter')
      await expect(main.getByText('Showing 1,201 to 1,203 of 1,203 members')).toBeVisible()
      await expect(nav.getByRole('link', { name: 'Page 25', exact: true })).toBeFocused()
      await expect(nav.getByRole('link', { name: 'Next page', exact: true })).toHaveAttribute('aria-disabled', 'true')
      const held = await nav.getByRole('link', { name: 'Next page', exact: true }).boundingBox()
      expect(held && held.width >= 44 && held.height >= 44, `Next, held, is ${held?.width} by ${held?.height}`).toBe(true)
      expect(await axeFindings(page)).toEqual([])

      // Back returns to page 2.
      await page.goBack()
      await expect(main.getByText('Showing 51 to 100 of 1,203 members')).toBeVisible()
      await expect(page).toHaveURL(/\/admin\/members\?page=2$/)

      // A search goes back to page 1, with the search in the address.
      await main.getByPlaceholder('Search name, email, US Chess ID…').fill('player 01')
      await expect(page).toHaveURL(/\/admin\/members\?q=player\+01$/)
      await expect(main.getByText('Showing 1 to 50 of 100 members')).toBeVisible()
      await expect(nav.getByRole('link', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'page')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

      expect(errors).toEqual([])
      expect(external).toEqual([])
    })
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`US Chess names on the Members tab at ${size.width} by ${size.height}, ${scheme}: 44 pixels, nothing for axe, no sideways scroll, and the focus kept`, async ({ page, external, baseURL }, testInfo) => {
      test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
      await standIn(page)
      const rows = [
        { id: 'member-0001-example', fullName: 'Player 0001', email: 'player-0001@example.org', uscfId: '70000001', uscfName: 'Robert Testwood', savedAt: '2026-12-30 18:00:00', guardian: 'Player 0002' },
        { id: 'member-0003-example', fullName: 'Player 0003', email: 'player-0003@example.org', uscfId: '70000002', uscfName: null, savedAt: '2026-12-30 18:00:00', guardian: null },
      ]
      await page.route((url) => url.pathname === '/api/admin/members/uscf-names', (route) =>
        route.fulfill({ status: 200, json: route.request().method() === 'POST' ? { ok: true } : { total: 2, members: rows } }))
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      const visit = await signInAs(page, navPersona('admin'), baseURL!)
      await page.goto('/admin/members')
      await waitForMemberAnswers(visit)

      const main = page.getByRole('main')
      await main.getByRole('button', { name: 'US Chess names' }).click()
      const panel = main.getByRole('region', { name: 'US Chess names' })
      await expect(panel.getByRole('heading', { name: 'US Chess names' })).toBeFocused()
      await expect(panel.getByText('2 names to look at.')).toBeVisible()
      for (const box of await panel.locator('button, a').evaluateAll((all) => all.map((el) => { const r = el.getBoundingClientRect(); return { name: el.textContent, width: r.width, height: r.height } }))) {
        expect(box.width >= 44 && box.height >= 44, `${box.name} is ${box.width} by ${box.height}`).toBe(true)
      }
      expect(await axeFindings(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await panel.getByRole('button', { name: 'Player 0001: this one is fine' }).click()
      await expect(panel.getByText('Player 0001 is marked as fine.')).toBeFocused()
      await panel.getByRole('button', { name: 'Close' }).click()
      await expect(main.getByRole('button', { name: 'US Chess names' })).toBeFocused()
      expect(external).toEqual([])
    })
  }
}
