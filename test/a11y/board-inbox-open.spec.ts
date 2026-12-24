// test/a11y/board-inbox-open.spec.ts
//
// Opening a message in the Board inbox (/board/inbox) with a list longer than the screen, beside board-inbox-keys.spec.ts.
// Signed in as a made-up LCA admin (the planted sign-in of test/a11y/signedIn.ts), with nine made-up tickets answered in
// the browser, so nothing is written:
// - at 390 by 844 the list and the open message are one column, so the message opens under the whole list: opening one
//   brings its subject onto the screen with the keyboard on it, and "Back to the list" brings its row back onto the
//   screen with the keyboard on it;
// - at 1280 by 800 the message opens beside the list: the page does not move, the keyboard stays on the row and there
//   is no "Back to the list";
// - a list that does not load says so, with a "Try again" that loads it, and never says there is no inbox;
// - axe finds nothing in main with a message open, and nothing scrolls sideways.
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { axeFindings } from './sweep'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const SEAT = { id: 'seat-sample', role: 'Sample seat' }
const TICKETS = Array.from({ length: 9 }, (_, i) => ({
  id: `support-${i + 1}`, number: 1041 + i, subject: `Sample question ${i + 1} about a rating`, status: 'open', created_at: '2026-11-02 15:00:00', updated_at: '2026-11-02 15:00:00',
  message_count: 1, last_message: 'Sample words.', name: `Player ${i + 1}`, email: `player-${i + 1}@example.org`,
  seat_id: SEAT.id, seat_role: SEAT.role, last_sender_type: 'guest', last_activity_at: '2026-11-02 15:00:00', seat_holder_count: 2,
}))
const message = (ticketId: string) => ({ id: `${ticketId}-m1`, ticket_id: ticketId, sender_type: 'guest', body: 'Sample words.', created_at: '2026-11-02 15:00:00', is_note: 0, occurred_at: null, logged_by_name: null })

/** The legacy look's own text colours are held by baseline.json, not by this spec. */
const legacySkips = (projectName: string) => (projectName === 'a11y-off' ? ['color-contrast'] : [])

/** Answers the board's tickets in the browser; `failFirst` drops the first ask for the list, as a lost connection does. */
async function standIn(page: Page, failFirst = false) {
  let asked = 0
  await page.route((url) => url.pathname.startsWith('/api/board/tickets'), (route) => {
    if (route.request().method() !== 'GET') return route.fulfill({ status: 405, json: { error: 'Not in this test' } })
    const id = route.request().url().split('/api/board/tickets/')[1]?.split('?')[0]
    if (!id) {
      asked += 1
      if (failFirst && asked === 1) return route.abort('failed')
      return route.fulfill({ status: 200, json: { tickets: TICKETS, seatIds: [SEAT.id], isAdmin: true } })
    }
    return route.fulfill({ status: 200, json: { ticket: TICKETS.find((t) => t.id === id), messages: [message(id)] } })
  })
}

/** Whether an element's top edge is on the screen, under the site's header and above the phone's tab bar. */
const onScreen = (page: Page, selector: string) => page.evaluate((sel) => {
  const el = document.querySelector(sel)
  if (!el) return false
  const box = el.getBoundingClientRect()
  return box.top >= 0 && box.top < window.innerHeight - 100
}, selector)

async function openInbox(page: Page, baseURL: string, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const visit = await signInAs(page, navPersona('admin'), baseURL)
  await page.goto('/board/inbox')
  await waitForMemberAnswers(visit)
}

test('on a phone, an opened message comes onto the screen with the keyboard on its subject, and Back to the list returns to its row', async ({ page, baseURL }, testInfo) => {
  await standIn(page)
  await openInbox(page, baseURL!, { width: 390, height: 844 })
  const row = page.getByRole('button', { name: /Sample question 2 about a rating/ })
  await expect(row).toBeVisible({ timeout: 15_000 })
  await row.click()
  const subject = page.getByRole('heading', { level: 2, name: 'Sample question 2 about a rating' })
  await expect(subject).toBeFocused()
  await expect.poll(() => onScreen(page, 'main h2')).toBe(true)
  expect(await axeFindings(page, [], legacySkips(testInfo.project.name))).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  const back = page.getByRole('button', { name: 'Back to the list' })
  expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await back.click()
  await expect(row).toBeFocused()
  await expect.poll(() => onScreen(page, 'main button[aria-current="true"]')).toBe(true)
})

test('on a wide screen, an opened message is beside the list: nothing moves and the keyboard stays on the row', async ({ page, baseURL }) => {
  await standIn(page)
  await openInbox(page, baseURL!, { width: 1280, height: 800 })
  const row = page.getByRole('button', { name: /Sample question 2 about a rating/ })
  await expect(row).toBeVisible({ timeout: 15_000 })
  await row.focus()
  const before = await page.evaluate(() => window.scrollY)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 2, name: 'Sample question 2 about a rating' })).toBeVisible()
  await expect(row).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(before)
  await expect(page.getByRole('button', { name: 'Back to the list' })).toBeHidden()
})

test('a list that does not load says so and loads on Try again', async ({ page, baseURL }) => {
  await standIn(page, true)
  await openInbox(page, baseURL!, { width: 390, height: 844 })
  await expect(page.getByRole('heading', { level: 1, name: 'The board inbox did not load' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('This page is for members currently holding a board seat.')).toHaveCount(0)
  const again = page.getByRole('button', { name: 'Try again' })
  expect((await again.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await again.click()
  await expect(page.getByRole('button', { name: /Sample question 1 about a rating/ })).toBeVisible()
})
