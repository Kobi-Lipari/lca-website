// test/a11y/board-inbox-keys.spec.ts
//
// The Board inbox (/board/inbox) by the keyboard, beside admin-lists-names.spec.ts, which holds its names, its 44 pixel
// controls and axe for the list and a ticket open. Signed in as a made-up LCA admin (the planted sign-in of
// test/a11y/signedIn.ts), at 390 by 844 and at 1280 by 800, in light mode and, on the build that has it, dark:
// - the tab order runs forward through the page: the seat filter, Awaiting reply, each ticket, then, with a ticket
//   open, Mark resolved, Delete, Reply, Log an email, the box and Send reply; every stop shows a ring;
// - a ticket opened with Enter is the one open (aria-current), and the Awaiting reply and the Reply and Log an email
//   switches say which is on (aria-pressed) and work with the space bar;
// - the second view, Log an email, which the first spec does not open: axe finds nothing in main, every control is
//   named and at least 44 pixels each way, its date field is labelled;
// - no sideways scroll, no script error, no request to another host;
// - a ticket with a long subject and a long address does not push the page sideways on a phone, in the list or open.
// The board's tickets are answered in the browser, so nothing is written.
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { axeFindings, outOfOrder, smallTargets, tabWalk, unnamedControls } from './sweep'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const SEAT = { id: 'seat-sample', role: 'Sample seat' }
const TICKETS = [
  { id: 'support-one', number: 1041, subject: 'Sample question about a rating', status: 'open', created_at: '2026-11-02 15:00:00', updated_at: '2026-11-02 15:00:00', message_count: 1, last_message: 'Sample words.', name: 'Player One', email: 'player-one@example.org' },
  { id: 'support-two', number: 1042, subject: 'Sample question about an entry', status: 'open', created_at: '2026-11-03 15:00:00', updated_at: '2026-11-03 15:00:00', message_count: 1, last_message: 'More sample words.', name: 'Player Two', email: 'player-two@example.org' },
].map((t) => ({ ...t, seat_id: SEAT.id, seat_role: SEAT.role, last_sender_type: 'guest', last_activity_at: t.updated_at, seat_holder_count: 2 }))
const message = (ticketId: string) => ({ id: `${ticketId}-m1`, ticket_id: ticketId, sender_type: 'guest', body: 'Sample words.', created_at: '2026-11-02 15:00:00', is_note: 0, occurred_at: null, logged_by_name: null })

/** The legacy look's own text colours (a11y-off, the site as visitors see it today) are held by baseline.json and known-violations.json, not by this spec; every other rule runs on both builds. */
const legacySkips = (projectName: string) => (projectName === 'a11y-off' ? ['color-contrast'] : [])

async function standIn(page: Page) {
  await page.route((url) => url.pathname.startsWith('/api/board/tickets'), (route) => {
    if (route.request().method() !== 'GET') return route.fulfill({ status: 405, json: { error: 'Not in this test' } })
    const id = route.request().url().split('/api/board/tickets/')[1]?.split('?')[0]
    if (!id) return route.fulfill({ status: 200, json: { tickets: TICKETS, seatIds: [SEAT.id], isAdmin: true } })
    return route.fulfill({ status: 200, json: { ticket: TICKETS.find((t) => t.id === id), messages: [message(id)] } })
  })
}

for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the Board inbox by the keyboard at ${size.width} by ${size.height}, ${scheme}`, async ({ page, external, baseURL }, testInfo) => {
      test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await standIn(page)
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      const visit = await signInAs(page, navPersona('admin'), baseURL!)
      await page.goto('/board/inbox')
      await waitForMemberAnswers(visit)
      const ticket = page.getByRole('button', { name: /Sample question about an entry/ })
      await expect(ticket).toBeVisible({ timeout: 15_000 })
      await page.waitForLoadState('networkidle')

      // The list alone: filter, Awaiting reply, the two tickets, in the page's order, each with a ring.
      const list = await tabWalk(page, 60)
      const inMain = list.filter((s) => s.inMain).map((s) => s.name)
      const first = inMain.findIndex((n) => n.startsWith('select'))
      expect(first, 'the seat filter is the first stop in main').toBeGreaterThanOrEqual(0)
      expect(inMain.slice(first, first + 4).map((n) => n.replace(/\(\d+\)/, '(n)'))).toEqual([
        expect.stringMatching(/^select /), expect.stringContaining('Awaiting reply'), expect.stringContaining('Sample question about a rating'), expect.stringContaining('Sample question about an entry'),
      ])
      expect(outOfOrder(list)).toEqual([])
      expect(list.filter((s) => !s.ringed).map((s) => s.name), 'a ring on every stop').toEqual([])

      // A ticket opened with Enter is the one open.
      await ticket.focus()
      await page.keyboard.press('Enter')
      await expect(ticket).toHaveAttribute('aria-current', 'true')
      await expect(page.getByRole('heading', { level: 2, name: 'Sample question about an entry' })).toBeVisible()

      // The filter switch by the space bar.
      const awaiting = page.getByRole('button', { name: /^Awaiting reply/ })
      await awaiting.focus()
      await expect(awaiting).toHaveAttribute('aria-pressed', 'false')
      await page.keyboard.press('Space')
      await expect(awaiting).toHaveAttribute('aria-pressed', 'true')
      await page.keyboard.press('Space')
      await expect(awaiting).toHaveAttribute('aria-pressed', 'false')

      // A reply typed, so that Send reply is enabled and in the order.
      await page.getByRole('textbox', { name: /reply/i }).fill('Sample words.')

      // With the ticket open, the walk goes on into the ticket: the open ticket's own controls come after the list's.
      const open = await tabWalk(page, 80)
      expect(outOfOrder(open)).toEqual([])
      expect(open.filter((s) => !s.ringed).map((s) => s.name), 'a ring on every stop').toEqual([])
      const names = open.filter((s) => s.inMain).map((s) => s.name)
      const order = ['Mark resolved', 'Delete this ticket', 'Reply', 'Log an email', 'textarea', 'Send reply'].map((w) => names.findIndex((n) => n.includes(w)))
      expect(order.every((i) => i >= 0), `every control of the open ticket is reached: ${names.join(' | ')}`).toBe(true)
      expect([...order].sort((a, b) => a - b)).toEqual(order)

      // Log an email: the second view.
      const log = page.getByRole('button', { name: 'Log an email', exact: true })
      await log.focus()
      await page.keyboard.press('Space')
      await expect(log).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByRole('button', { name: 'Reply', exact: true })).toHaveAttribute('aria-pressed', 'false')
      await expect(page.getByLabel('When was it sent? (optional)')).toBeVisible()
      expect(await axeFindings(page, [], legacySkips(testInfo.project.name))).toEqual([])
      expect(await unnamedControls(page)).toEqual([])
      expect(await smallTargets(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      expect(errors).toEqual([])
      expect(external).toEqual([])
    })
  }
}

test('a long subject and a long address do not push the Board inbox sideways at 390 pixels, in the list or open', async ({ page, baseURL }) => {
  const long = { ...TICKETS[0], id: 'support-long', number: 1043, subject: 'Sample question for the treasurer about a refund for the autumn open that the sample player could not attend because of a storm', name: 'Player With A Rather Long Name', email: 'player.with.a.rather.long.address.indeed@a-long-sample-domain.example.org' }
  await page.route((url) => url.pathname.startsWith('/api/board/tickets'), (route) => {
    const id = route.request().url().split('/api/board/tickets/')[1]?.split('?')[0]
    if (!id) return route.fulfill({ status: 200, json: { tickets: [long], seatIds: [SEAT.id], isAdmin: true } })
    return route.fulfill({ status: 200, json: { ticket: long, messages: [message(long.id)] } })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  const visit = await signInAs(page, navPersona('admin'), baseURL!)
  await page.goto('/board/inbox')
  await waitForMemberAnswers(visit)
  const ticket = page.getByRole('button', { name: /Sample question for the treasurer/ })
  await expect(ticket).toBeVisible({ timeout: 15_000 })
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(await sideways(), 'the list scrolls sideways').toBeLessThanOrEqual(0)
  expect((await ticket.boundingBox())!.width).toBeLessThanOrEqual(390)
  await ticket.click()
  await expect(page.getByRole('heading', { level: 2, name: /Sample question for the treasurer/ })).toBeVisible()
  expect(await sideways(), 'the open ticket scrolls sideways').toBeLessThanOrEqual(0)
})
