// test/a11y/support-ticket-open.spec.ts
//
// Opening a ticket on the two support pages on a phone, with a list longer than the screen, beside board-inbox-open.spec.ts.
// Signed in as a made-up LCA admin, with nine made-up tickets answered in the browser, so nothing is written. On
// /admin/support the ticket opens under the whole list; on /support it takes the list's place. Either way the last row's
// ticket comes onto the screen with the keyboard on its subject, and going back brings that row back.
import type { Page } from '@playwright/test'
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const TICKETS = Array.from({ length: 9 }, (_, i) => ({
  id: `support-${i + 1}`, number: 1041 + i, subject: `Sample question ${i + 1} about a rating`, status: 'open', created_at: '2026-11-02 15:00:00', updated_at: '2026-11-02 15:00:00',
  message_count: 1, last_message: 'Sample words.', name: `Player ${i + 1}`, email: `player-${i + 1}@example.org`,
}))
const message = (ticketId: string) => ({ id: `${ticketId}-m1`, ticket_id: ticketId, sender_type: 'user', body: 'Sample words. '.repeat(40), created_at: '2026-11-02 15:00:00' })

async function standIn(page: Page, base: string) {
  await page.route((url) => url.pathname === base || url.pathname.startsWith(`${base}/`), (route) => {
    if (route.request().method() !== 'GET') return route.fulfill({ status: 405, json: { error: 'Not in this test' } })
    const id = new URL(route.request().url()).pathname.slice(base.length + 1)
    return route.fulfill({ status: 200, json: id ? { ticket: TICKETS.find((t) => t.id === id), messages: [message(id)] } : { tickets: TICKETS } })
  })
}

/** Whether an element's top edge is on the screen, under the site's header and above the phone's tab bar. */
const onScreen = (page: Page, text: string) => page.getByText(text, { exact: true }).last().evaluate((el) => {
  const top = el.getBoundingClientRect().top
  return top >= 56 && top < window.innerHeight - 100
})

for (const { route, api, level, back } of [
  { route: '/admin/support', api: '/api/admin/support', level: 3, back: 'Back to the list' },
  { route: '/support', api: '/api/support', level: 2, back: 'Back to tickets' },
]) {
  test(`${route} on a phone: an opened ticket comes onto the screen, and going back returns to its row`, async ({ page, baseURL }) => {
    await standIn(page, api)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const visit = await signInAs(page, navPersona('admin'), baseURL!)
    await page.goto(route)
    await waitForMemberAnswers(visit)
    const subject = 'Sample question 9 about a rating'
    const row = page.getByRole('button', { name: new RegExp(`^${subject}`) })
    await expect(row).toBeVisible({ timeout: 15_000 })
    await row.click()
    const heading = page.getByRole('heading', { level, name: subject })
    await expect(heading).toBeFocused()
    await expect.poll(() => heading.evaluate((el) => { const top = el.getBoundingClientRect().top; return top >= 56 && top < window.innerHeight - 100 })).toBe(true)
    await page.getByRole('button', { name: back }).click()
    await expect(row).toBeFocused()
    await expect.poll(() => onScreen(page, subject)).toBe(true)
  })
}
