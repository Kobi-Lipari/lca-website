// test/a11y/admin-lists-names.spec.ts
//
// The admin and Workspace lists in a real browser, signed in as a made-up LCA
// admin (the planted session of test/a11y/signedIn.ts), at 390 by 844 and at
// 1280 by 800, in light mode and, on the build that has it, dark:
// Admin › Tournaments, Admin › Clubs, Admin › Board seats, Admin › Annual meeting, Admin › Support
// tickets and the Board inbox, each with rows and a ticket open, and the
// Workspace's Events for a made-up club rep.
// - axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules finds nothing in main;
// - every control in a row is named for its row: "Manage Fixture Fall Open",
//   "Edit Sample Chess Club", "Add holder for Sample seat", and so on;
// - every button, link and select drawn in main is at least 44 by 44 pixels,
//   but a link inside running text, and Admin's own section menu and links,
//   which test/unit/admin-media-manager.test.tsx holds to the stored copy of
//   today's page and are left to their own change;
// - the ticket open is told apart by more than its colour, and says so;
// - no script error and no request to another host.
// The tournaments and the clubs are the local database's made-up ones (for the
// club rep, the first event is answered as their club's); the board seats,
// the support tickets and the board's tickets are answered in the browser, so
// nothing is written.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const MIN = 44

const SEAT = { id: 'seat-sample', slug: 'seat-sample', role: 'Sample seat', category: 'officer', is_active: 1, is_shared: 1, is_listed: 1, sort_order: 10, fallback_name: '', ticket_count: 1, regions: [] }
/** A seat no longer in use, which offers "Bring back". */
const RETIRED = { ...SEAT, id: 'seat-retired', slug: 'seat-retired', role: 'Sample retired seat', is_active: 0, ticket_count: 0, sort_order: 20 }
/** A regional seat, which draws its region buttons, held by one member, so it offers "Replace holder of". */
const REGIONAL = { ...SEAT, id: 'seat-region', slug: 'seat-region', role: 'Sample region seat', category: 'regional_rep', is_shared: 0, ticket_count: 0, sort_order: 30 }
const HOLDERS = [
  { assignment_id: 'term-one', seat_id: SEAT.id, member_id: 'member-one', member_name: 'Player One', member_email: 'player-one@example.org', started_at: '2026-01-05 15:00:00' },
  { assignment_id: 'term-two', seat_id: SEAT.id, member_id: 'member-two', member_name: 'Player Two', member_email: 'player-two@example.org', started_at: '2026-02-02 15:00:00' },
]
const HISTORY = [{ ...HOLDERS[0], assignment_id: 'term-old', started_at: '2024-01-05 15:00:00', ended_at: '2025-12-31 15:00:00' }]

const SUPPORT = [
  { id: 'support-one', number: 1041, subject: 'Sample question about a rating', status: 'open', created_at: '2026-11-02 15:00:00', updated_at: '2026-11-02 15:00:00', message_count: 1, last_message: 'Sample words.', name: 'Player One', email: 'player-one@example.org' },
  { id: 'support-two', number: 1042, subject: 'Sample question about an entry', status: 'open', created_at: '2026-11-03 15:00:00', updated_at: '2026-11-03 15:00:00', message_count: 1, last_message: 'More sample words.', name: 'Player Two', email: 'player-two@example.org' },
]
const BOARD = SUPPORT.map((t) => ({
  ...t, seat_id: SEAT.id, seat_role: SEAT.role, last_sender_type: 'guest', last_activity_at: t.updated_at, seat_holder_count: 2,
}))
const message = (ticketId: string) => ({ id: `${ticketId}-m1`, ticket_id: ticketId, sender_type: 'guest', body: 'Sample words.', created_at: '2026-11-02 15:00:00', is_note: 0, occurred_at: null, logged_by_name: null })

/** Answers the board seats, the support tickets and the board's tickets in the browser. */
async function standIn(page: Page) {
  // The seats panel also reads the members, for its search: none here.
  await page.route((url) => url.pathname === '/api/admin/members', (route) => route.fulfill({ status: 200, json: { members: [] } }))
  await page.route((url) => url.pathname === '/api/admin/board-seats', (route) =>
    route.fulfill({ status: 200, json: {
      seats: [SEAT, RETIRED, REGIONAL],
      holders: [...HOLDERS, { ...HOLDERS[0], assignment_id: 'term-region', seat_id: REGIONAL.id }],
      history: HISTORY,
      regionClubs: [{ region: 'Capital', clubs: 2 }],
    } }))
  // The annual meeting's details: a start and a Zoom link saved, so the Email everyone panel offers its controls; a save is
  // answered with what was sent. The newsletter's own start, save and count are answered here too, so nothing is written.
  await page.route((url) => url.pathname === '/api/admin/meeting', (route) => {
    const saved = { title: '', intro: '', startsAt: '2031-09-05 16:30', lengthMinutes: '', agenda: '', joinUrl: 'https://example.zoom.us/my/lcasample', meetingId: '', passcode: '', dialIn: '', bannerLeadHours: '', banner: '' }
    const sent = route.request().method() === 'PATCH' ? route.request().postDataJSON() : saved
    return route.fulfill({ status: 200, json: { meeting: sent } })
  })
  await page.route((url) => url.pathname === '/api/admin/mail/newsletter/issue/start', (route) =>
    route.fulfill({ status: 201, json: { issue: { id: 'issue-sample', version: 1, monthLabel: 'September 2031', subject: '', preheader: '', bodyHtml: '', createdAt: '', updatedAt: '' }, state: 'draft', lastSavedBy: null, lastSavedAt: null } }))
  await page.route((url) => url.pathname === '/api/admin/mail/newsletter/issue', (route) =>
    route.fulfill({ status: 200, json: { id: 'issue-sample', version: 2, savedAt: '2031-01-01 00:00:00', bodyHtml: null } }))
  await page.route((url) => url.pathname === '/api/admin/mail/newsletter/issue/send', (route) => route.fulfill({ status: 200, json: { willGet: 42 } }))
  await page.route((url) => url.pathname.startsWith('/api/admin/support'), (route) => {
    const id = route.request().url().split('/api/admin/support/')[1]?.split('?')[0]
    if (!id) return route.fulfill({ status: 200, json: { tickets: SUPPORT } })
    return route.fulfill({ status: 200, json: { ticket: SUPPORT.find((t) => t.id === id), messages: [message(id)] } })
  })
  await page.route((url) => url.pathname.startsWith('/api/board/tickets'), (route) => {
    const id = route.request().url().split('/api/board/tickets/')[1]?.split('?')[0]
    if (!id) return route.fulfill({ status: 200, json: { tickets: BOARD, seatIds: [SEAT.id], isAdmin: true } })
    return route.fulfill({ status: 200, json: { ticket: BOARD.find((t) => t.id === id), messages: [message(id)] } })
  })
}

/** axe's findings in main, every rule on both builds. */
async function axeFindings(page: Page): Promise<string[]> {
  // Scanned from the top of the page: a row's control scrolled into view can leave the first sidebar link partly under the sticky header, which axe reports as an obscured target.
  await page.evaluate(() => window.scrollTo(0, 0))
  const results = await new AxeBuilder({ page }).include('main').withTags(AXE_TAGS).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
}

/** Every control drawn in main under 44 pixels either way, but a link inside running text. */
function smallTargets(page: Page) {
  return page.evaluate((min) => {
    const small: string[] = []
    for (const el of Array.from(document.querySelectorAll('main a, main button, main select, main input:not([type="hidden"]), main textarea, main [role="button"], main summary'))) {
      if (el.closest('nav[aria-label="Admin sections"]') || el.id === 'admin-section') continue
      const box = el.getBoundingClientRect()
      if (box.width === 0 && box.height === 0) continue
      if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') {
        const block = el.closest('p, li, td, blockquote, label')
        if (block && (block.textContent ?? '').trim().length > (el.textContent ?? '').trim().length) continue
      }
      if (box.width < min || box.height < min) small.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 50)}" ${Math.round(box.width)}x${Math.round(box.height)}`)
    }
    return small
  }, MIN)
}

const AREAS: { name: string; route: string; persona?: 'admin' | 'club-rep'; ready: (page: Page) => Promise<void> }[] = [
  {
    name: 'Admin › Tournaments',
    route: '/admin/tournaments',
    ready: async (page) => {
      // Named for the event and its date, so a yearly event's rows are told apart.
      await expect(page.getByRole('link', { name: /^Manage Fixture Fall Open, [A-Z][a-z]{2}, [A-Z][a-z]{2} \d+, \d{4}$/ })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('combobox', { name: /^Club for Fixture Fall Open, / })).toBeVisible()
      await expect(page.getByRole('button', { name: /^Directors for Fixture Fall Open, / })).toBeVisible()
      // The completed events, read when asked for, and their rows.
      const completed = page.locator('#completed-toggle')
      await expect(completed).toHaveText(/^Show \d+ completed$/)
      await completed.click()
      await expect(completed).toHaveText(/^Hide \d+ completed$/)
      await expect(completed).toHaveAttribute('aria-expanded', 'true')
      await expect(page.getByRole('link', { name: /^Open Fixture / }).first()).toBeVisible()
    },
  },
  {
    name: 'Admin › Clubs',
    route: '/admin/clubs',
    ready: async (page) => {
      const edit = page.getByRole('link', { name: /^Edit / }).first()
      await expect(edit).toBeVisible({ timeout: 15_000 })
      const club = (await edit.getAttribute('aria-label'))!.slice('Edit '.length)
      await expect(page.getByRole('button', { name: `Delete ${club}` })).toBeVisible()
      await expect(page.getByRole('searchbox', { name: 'Search clubs by name or city' })).toBeVisible()
      // The new club's form, open above the list.
      await page.getByRole('button', { name: 'New club' }).click()
      await expect(page.getByRole('button', { name: 'Create club' })).toBeVisible()
    },
  },
  {
    name: 'Admin › Board seats',
    route: '/admin/board-seats',
    ready: async (page) => {
      await expect(page.getByRole('button', { name: 'Add holder for Sample seat' })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('button', { name: 'Vacate all of Sample seat' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Remove Player Two from Sample seat' })).toBeVisible()
      const history = page.getByRole('button', { name: '1 term on record for Sample seat' })
      await history.click()
      await expect(history).toHaveAttribute('aria-expanded', 'true')
      await expect(page.getByRole('button', { name: 'Bring back Sample retired seat' })).toBeVisible()
      await expect(page.getByRole('group', { name: 'Regions covered by Sample region seat' })).toBeVisible()
      // The seat's search, open: named for the seat it fills.
      const replace = page.getByRole('button', { name: 'Replace holder of Sample region seat' })
      await replace.click()
      await expect(replace).toHaveAttribute('aria-expanded', 'true')
      await expect(page.getByRole('textbox', { name: 'Search members by name or email, to hold Sample region seat' })).toBeVisible()
    },
  },
  {
    name: 'Admin › Annual meeting',
    route: '/admin/meeting',
    ready: async (page) => {
      for (const label of ['Page title', 'Intro line', 'Start', 'Length', 'Agenda note', 'Join link', 'Meeting ID', 'Passcode', 'Dial-in number', 'Banner lead time']) await expect(page.getByLabel(label, { exact: true })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('button', { name: 'Save meeting page' })).toBeVisible()
      // The email panel: its button, then its confirm step, then the letter made and its count and time controls.
      await page.getByRole('button', { name: 'Email everyone to join' }).click()
      await expect(page.getByRole('group', { name: 'Confirm the email' })).toBeVisible()
      await page.getByRole('button', { name: 'Make the email' }).click()
      await expect(page.getByTestId('recipient-count')).toHaveText('It goes to 42 people.')
      await expect(page.getByRole('button', { name: 'Send me a test' })).toBeVisible()
      await expect(page.getByLabel('Send it at (Central time)')).toBeVisible()
    },
  },
  {
    name: 'Admin › Support tickets',
    route: '/admin/support',
    ready: async (page) => {
      await expect(page.getByRole('button', { name: /^New/ })).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 })
      const ticket = page.getByRole('button', { name: /^Sample question about an entry/ })
      await ticket.click()
      await expect(ticket).toHaveAttribute('aria-current', 'true')
      await expect(page.getByRole('button', { name: /^Sample question about a rating/ })).not.toHaveAttribute('aria-current', 'true')
      await expect(page.getByRole('button', { name: 'Delete ticket: Sample question about an entry' })).toBeVisible()
    },
  },
  {
    name: 'the Workspace\'s Events for a club rep',
    route: '/workspace?tab=events',
    persona: 'club-rep',
    ready: async (page) => {
      // The local list's first event not yet completed, answered as the rep's club's, so the rep's list has a row to name.
      await page.route((url) => url.pathname === '/api/tournaments', async (route) => {
        const answer = await (await route.fetch()).json() as { tournaments: Array<Record<string, unknown>> }
        const at = answer.tournaments.findIndex((t) => t.status !== 'completed')
        answer.tournaments[at] = { ...answer.tournaments[at], club_id: 'fx-club-capital', club_name: 'Fixture Capital Chess Club' }
        return route.fulfill({ status: 200, json: answer })
      })
      await page.reload()
      const manage = page.getByRole('link', { name: /^(Manage|Open) / }).first()
      await expect(manage).toBeVisible({ timeout: 15_000 })
      const event = (await manage.getAttribute('aria-label'))!.replace(/^(Manage|Open) /, '')
      await expect(page.getByRole('button', { name: `Directors for ${event}` })).toBeVisible()
    },
  },
  {
    name: 'the Board inbox',
    route: '/board/inbox',
    ready: async (page) => {
      const ticket = page.getByRole('button', { name: /Sample question about an entry/ })
      await expect(ticket).toBeVisible({ timeout: 15_000 })
      await ticket.click()
      await expect(ticket).toHaveAttribute('aria-current', 'true')
      // The ticket open shows a thick edge, not a colour alone.
      expect(await ticket.evaluate((el) => parseFloat(getComputedStyle(el).borderLeftWidth))).toBeGreaterThanOrEqual(4)
    },
  },
]

for (const area of AREAS) {
  for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`${area.name} at ${size.width} by ${size.height}, ${scheme}: each control named for its row, 44 pixels, nothing for axe`, async ({ page, external, baseURL }, testInfo) => {
        test.skip(scheme === 'dark' && testInfo.project.name !== 'a11y-on', 'only the a11y-on build has dark mode')
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        await standIn(page)
        await page.setViewportSize(size)
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
        const visit = await signInAs(page, navPersona(area.persona ?? 'admin'), baseURL!)
        await page.goto(area.route)
        await waitForMemberAnswers(visit)
        await area.ready(page)
        expect(await axeFindings(page)).toEqual([])
        expect(await smallTargets(page)).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        expect(errors).toEqual([])
        expect(external).toEqual([])
      })
    }
  }
}
