// test/a11y/pinned-note.spec.ts
//
// A refusal that is written at the top of a long page, on a phone. The Board inbox is the case: with a list longer than
// the screen the open message and its Send reply button are far below the top of the page, where the words "That reply
// didn't send" are drawn. They must still be on the screen, and the person must keep their place. Signed in as a
// made-up LCA admin, with made-up tickets answered in the browser, so nothing is written.
import { signInAs, waitForMemberAnswers } from './signedIn'
import { expect, test } from './support'
import { navPersona } from '../unit/fixtures/navPersonas'

const SEAT = { id: 'seat-sample', role: 'Sample seat' }
const TICKETS = Array.from({ length: 12 }, (_, i) => ({
  id: `support-${i + 1}`, number: 1041 + i, subject: `Sample question ${i + 1} about a rating`, status: 'open', created_at: '2026-11-02 15:00:00', updated_at: '2026-11-02 15:00:00',
  message_count: 1, last_message: 'Sample words.', name: `Player ${i + 1}`, email: `player-${i + 1}@example.org`,
  seat_id: SEAT.id, seat_role: SEAT.role, last_sender_type: 'guest', last_activity_at: '2026-11-02 15:00:00', seat_holder_count: 2,
}))
const message = (ticketId: string) => ({ id: `${ticketId}-m1`, ticket_id: ticketId, sender_type: 'guest', body: 'Sample words.', created_at: '2026-11-02 15:00:00', is_note: 0, occurred_at: null, logged_by_name: null })

test('on a phone, a reply that does not send says so on the screen, without moving the page', async ({ page, baseURL }) => {
  await page.route((url) => url.pathname.startsWith('/api/board/tickets'), (route) => {
    if (route.request().method() !== 'GET') return route.fulfill({ status: 500, json: { error: 'Not in this test' } })
    const id = route.request().url().split('/api/board/tickets/')[1]?.split('?')[0]
    return route.fulfill({ status: 200, json: id ? { ticket: TICKETS.find((t) => t.id === id), messages: [message(id)] } : { tickets: TICKETS, seatIds: [SEAT.id], isAdmin: true } })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const visit = await signInAs(page, navPersona('admin'), baseURL!)
  await page.goto('/board/inbox')
  await waitForMemberAnswers(visit)
  await page.getByRole('button', { name: /^Sample seat Sample question 2 about/i }).or(page.getByRole('button', { name: /Sample question 2 about a rating/ })).first().click()
  await expect(page.getByRole('heading', { level: 2, name: 'Sample question 2 about a rating' })).toBeFocused()
  await page.getByPlaceholder('Write a reply').fill('A sample reply.')
  const send = page.getByRole('button', { name: 'Send reply' })
  await send.scrollIntoViewIfNeeded()
  // Where the button sits on the screen. The browser moves the scroll position itself by the note's height, to hold the
  // words being read still, so the scroll position alone would not tell.
  const before = (await send.boundingBox())!.y
  await send.click()
  const refusal = page.getByRole('alert').filter({ hasText: /didn.t send/ })
  await expect(refusal).toBeVisible()
  await expect(refusal).toBeInViewport({ ratio: 1 })
  expect(Math.abs((await send.boundingBox())!.y - before)).toBeLessThan(5)
})
