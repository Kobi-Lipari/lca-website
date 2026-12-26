// @vitest-environment jsdom
//
// A help request handled some other way can be marked answered with no email. Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const api = vi.hoisted(() => ({ adminGetTickets: vi.fn(), adminGetTicket: vi.fn(), adminReplyToTicket: vi.fn(), adminUpdateTicket: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { AdminSupportPage } = await import('@/pages/AdminSupportPage')

const TICKET = { id: 'ticket-1', number: 1042, name: 'Ada Example', email: 'ada@example.org', subject: 'Entry question', status: 'open', created_at: '2026-12-15 15:00:00', updated_at: '2026-12-15 16:30:00', message_count: 1, last_message: '' }
afterEach(() => { cleanup(); vi.clearAllMocks() })

async function mark() {
  const auth = { user: { id: 'me' }, member: { id: 'me', role: 'lca_admin', club_id: null }, role: 'lca_admin', loading: false } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[`/admin/support?ticket=${TICKET.id}`]}><AdminSupportPage /></MemoryRouter>
    </AuthContext.Provider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Mark answered without email' }))
}

describe('marking a help request answered without an email', () => {
  it('asks for a status the server takes, sends nothing and says so', async () => {
    api.adminGetTickets.mockResolvedValue({ tickets: [TICKET] })
    api.adminGetTicket.mockResolvedValue({ ticket: TICKET, messages: [] })
    api.adminUpdateTicket.mockResolvedValue(undefined)
    await mark()
    expect(await screen.findByText('Marked answered. No email was sent.')).toBeTruthy()
    expect(api.adminUpdateTicket).toHaveBeenCalledWith(TICKET.id, 'resolved')
    expect(api.adminReplyToTicket).not.toHaveBeenCalled()
  })

  it('shows why it could not be marked', async () => {
    api.adminGetTickets.mockResolvedValue({ tickets: [TICKET] })
    api.adminGetTicket.mockResolvedValue({ ticket: TICKET, messages: [] })
    api.adminUpdateTicket.mockRejectedValue(new Error('Request failed (500)'))
    await mark()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Request failed (500)'))
  })
})
