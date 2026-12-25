// @vitest-environment jsdom
//
// The Board inbox (src/pages/BoardInboxPage.tsx) when its list does not load, and when a message is opened where it
// cannot be seen. A list that fails for any reason but the server's own refusal says it did not load and offers
// another try, which loads it; a refusal (403) still reads "No board inbox". A message opened below the screen, as on
// a phone where it sits under the whole list, is scrolled into view with the keyboard on its subject, and "Back to
// the list" returns to its row; one already on the screen is left where it is. jsdom draws no layout, so where the
// message sits is given by a stand-in for getBoundingClientRect. Every person and ticket is made up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiBoardTicket } from '@/lib/api'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const TICKET: ApiBoardTicket = {
  id: 'ticket-sample', number: 7, name: 'Player One', email: 'player-one@example.org', subject: 'Sample question about a rating',
  status: 'open', seat_id: 'seat-sample', seat_role: 'Sample seat', created_at: '2026-11-02 15:00:00', updated_at: '2026-11-02 15:00:00',
  message_count: 1, last_message: 'Sample words.', last_sender_type: 'member', last_activity_at: '2026-11-02 15:00:00', seat_holder_count: 1,
}
const list = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return { ...real, getBoardTickets: list.get, getBoardTicket: async () => ({ ticket: TICKET, messages: [] }) }
})

const { BoardInboxPage } = await import('@/pages/BoardInboxPage')
const { ApiError } = await import('@/lib/http')
const { AuthContext } = await import('@/contexts/auth-context')
const { visitor } = await import('./helpers/heritagePages')

const ANSWER = { tickets: [TICKET], seatIds: [TICKET.seat_id], isAdmin: true }
const draw = async () => {
  await act(async () => {
    render(
      <AuthContext.Provider value={visitor('lca_admin')}>
        <MemoryRouter initialEntries={['/board/inbox']}><BoardInboxPage /></MemoryRouter>
      </AuthContext.Provider>,
    )
  })
}

const scrolled: Array<{ el: Element; block: string | undefined }> = []
let detailTop = 0

beforeEach(() => {
  list.get.mockReset()
  scrolled.length = 0
  detailTop = 0
  Element.prototype.scrollIntoView = function (this: Element, arg?: boolean | ScrollIntoViewOptions) {
    scrolled.push({ el: this, block: typeof arg === 'object' ? arg.block : undefined })
  }
  // Only the open message's box is asked where it is.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top: detailTop, bottom: detailTop + 400, left: 0, right: 390, width: 390, height: 400, x: 0, y: detailTop, toJSON: () => ({}) }))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('the Board inbox when its list does not load', () => {
  it('says it did not load, not that there is no inbox, and Try again loads it', async () => {
    list.get.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(ANSWER)
    await draw()
    expect(screen.getByRole('heading', { level: 1, name: 'The board inbox did not load' })).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Check your connection, then try again.')
    expect(screen.queryByText(/currently holding a board seat/)).toBeNull()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    })
    expect(await screen.findByText(TICKET.subject)).toBeTruthy()
    expect(list.get).toHaveBeenCalledTimes(2)
  })

  it('says the same for a fault on the server', async () => {
    list.get.mockRejectedValueOnce(new ApiError('Something went wrong', 500))
    await draw()
    expect(screen.getByRole('heading', { level: 1, name: 'The board inbox did not load' })).toBeTruthy()
  })

  it('still reads "No board inbox" when the server refuses', async () => {
    list.get.mockRejectedValueOnce(new ApiError('Forbidden', 403))
    await draw()
    expect(screen.getByRole('heading', { level: 1, name: 'No board inbox' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })
})

describe('opening a message in the Board inbox', () => {
  it('brings a message that opened below the screen into view, with the keyboard on its subject', async () => {
    list.get.mockResolvedValue(ANSWER)
    await draw()
    detailTop = 1400
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(TICKET.subject) }))
    })
    const subject = await screen.findByRole('heading', { level: 2, name: TICKET.subject })
    expect(scrolled).toHaveLength(1)
    expect(scrolled[0].el.contains(subject)).toBe(true)
    expect(scrolled[0].block).toBe('start')
    expect(document.activeElement).toBe(subject)
  })

  it('leaves a message that opened on the screen where it is, and the keyboard on its row', async () => {
    list.get.mockResolvedValue(ANSWER)
    await draw()
    detailTop = 200
    const row = screen.getByRole('button', { name: new RegExp(TICKET.subject) })
    row.focus()
    await act(async () => {
      fireEvent.click(row)
    })
    await screen.findByRole('heading', { level: 2, name: TICKET.subject })
    expect(scrolled).toHaveLength(0)
    expect(document.activeElement).toBe(row)
  })

  it('Back to the list returns to the open message\'s row', async () => {
    list.get.mockResolvedValue(ANSWER)
    await draw()
    detailTop = 1400
    const row = screen.getByRole('button', { name: new RegExp(TICKET.subject) })
    await act(async () => {
      fireEvent.click(row)
    })
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Back to the list' }))
    })
    expect(scrolled[scrolled.length - 1].el).toBe(row)
    expect(document.activeElement).toBe(row)
  })
})
