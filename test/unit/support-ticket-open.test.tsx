// @vitest-environment jsdom
//
// Opening a ticket on the two support pages (src/pages/SupportPage.tsx and AdminSupportPage.tsx) where it cannot be
// seen: on a phone the admin ticket sits under the whole list, and the member's takes the list's place with the screen
// left where it was. Each is scrolled into view with the keyboard on its subject, and going back returns to its row.
// jsdom draws no layout, so where the ticket sits is given by a stand-in for getBoundingClientRect. All made up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const TICKET = vi.hoisted(() => ({
  id: 'ticket-sample', number: 7, name: 'Player One', email: 'player-one@example.org', subject: 'Sample question about a rating',
  status: 'open', created_at: '2026-11-02 15:00:00', updated_at: '2026-11-02 15:00:00', message_count: 1, last_message: 'Sample words.',
}))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  const list = async () => ({ tickets: [TICKET] })
  const one = async () => ({ ticket: TICKET, messages: [] })
  return { ...real, getMyTickets: list, getTicket: one, adminGetTickets: list, adminGetTicket: one }
})

const { SupportPage } = await import('@/pages/SupportPage')
const { AdminSupportPage } = await import('@/pages/AdminSupportPage')
const { AuthContext } = await import('@/contexts/auth-context')
const { visitor } = await import('./helpers/heritagePages')

const signedIn = { ...visitor('lca_admin'), user: { id: 'user-sample', email: 'player-one@example.org', user_metadata: {} } as never }

const draw = async (page: React.ReactNode) => {
  await act(async () => {
    render(<AuthContext.Provider value={signedIn}><MemoryRouter>{page}</MemoryRouter></AuthContext.Provider>)
  })
}

const scrolled: Array<{ el: Element; block: string | undefined }> = []
let top = 0

beforeEach(() => {
  scrolled.length = 0
  top = 1400
  Element.prototype.scrollIntoView = function (this: Element, arg?: boolean | ScrollIntoViewOptions) {
    scrolled.push({ el: this, block: typeof arg === 'object' ? arg.block : undefined })
  }
  vi.stubGlobal('CSS', { escape: (s: string) => s })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top, bottom: top + 400, left: 0, right: 390, width: 390, height: 400, x: 0, y: top, toJSON: () => ({}) }))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const open = async () => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: new RegExp('^' + TICKET.subject) })) })
}
const click = async (name: string) => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name })) })
}

describe.each([
  { who: 'the admin page', page: <AdminSupportPage />, level: 3, back: 'Back to the list' },
  { who: 'the member page', page: <SupportPage />, level: 2, back: 'Back to tickets' },
])('opening a ticket on $who', ({ page, level, back }) => {
  const subject = () => screen.getByRole('heading', { level, name: TICKET.subject })

  it('brings it into view with the keyboard on its subject, and goes back to its row', async () => {
    await draw(page)
    await open()
    expect(scrolled).toHaveLength(1)
    expect(scrolled[0].el.contains(subject())).toBe(true)
    expect(scrolled[0].block).toBe('start')
    expect(document.activeElement).toBe(subject())
    await click(back)
    const row = screen.getByRole('button', { name: new RegExp('^' + TICKET.subject) })
    expect(scrolled[scrolled.length - 1].el).toBe(row)
    expect(document.activeElement).toBe(row)
    // The same ticket tapped again is shown again.
    await open()
    expect(document.activeElement).toBe(subject())
  })

  it('leaves the screen alone when the ticket opened on it', async () => {
    top = 200
    await draw(page)
    await open()
    expect(subject()).toBeTruthy()
    expect(scrolled).toHaveLength(0)
  })
})
