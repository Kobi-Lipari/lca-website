// @vitest-environment jsdom
//
// A message that was filed from an emailed reply says "Sent by email" after its time on Admin's Help requests page;
// a message written on the site, and an answer from LCA, say nothing more than before. Every name is made up.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const api = vi.hoisted(() => ({
  adminGetTickets: vi.fn(async () => ({ tickets: [] })),
  adminGetTicket: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { AdminSupportPage } = await import('@/pages/AdminSupportPage')

afterEach(cleanup)

const TICKET = { id: 'ticket-1766000000000-ab12cd', number: 1042, name: 'Ada Example', email: 'ada@example.org', subject: 'Entry question', status: 'open', created_at: '2026-12-15 15:00:00', updated_at: '2026-12-15 16:30:00', message_count: 3, last_message: '' }
const message = (id: string, senderType: string, body: string) => ({ id, ticket_id: TICKET.id, sender_id: null, sender_type: senderType, body, created_at: '2026-12-15 16:30:00', is_note: 0 })

describe('the "Sent by email" mark on a help request\'s messages', () => {
  it('is on the message filed from an email, and on no other', async () => {
    api.adminGetTicket.mockResolvedValue({
      ticket: TICKET,
      messages: [
        message('msg-1766000000000-aaaaaa', 'guest', 'Can I still enter the open section?'),
        message('msg-1766000001000-bbbbbb', 'admin', 'Yes, there is room.'),
        message('msg-mail-0123456789abcdef0123456789abcdef', 'guest', 'Thank you, I will bring my card.'),
      ],
    })
    const auth = { user: { id: 'me' }, member: { id: 'me', role: 'lca_admin', club_id: null }, session: null, role: 'lca_admin', loading: false, directedTournamentIds: [] } as unknown as AuthContextValue
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[`/admin/support?ticket=${TICKET.id}`]}><AdminSupportPage /></MemoryRouter>
      </AuthContext.Provider>,
    )
    const byEmail = (await screen.findByText('Thank you, I will bring my card.')).parentElement as HTMLElement
    expect(within(byEmail).getByText(/Sent by email/).textContent).toMatch(/^Ada Example · .+ · Sent by email$/)
    for (const words of ['Can I still enter the open section?', 'Yes, there is room.']) {
      const other = screen.getByText(words).parentElement as HTMLElement
      expect(within(other).queryByText(/Sent by email/)).toBeNull()
    }
  })
})
