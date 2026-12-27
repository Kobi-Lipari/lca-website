// @vitest-environment jsdom
//
// Replying to a help request: the reply is sent once, the page says it was sent, and a failure is shown.
// The server marks the ticket itself when it saves a reply, so the page asks for no status change.
// Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const api = vi.hoisted(() => ({
  adminGetTickets: vi.fn(),
  adminGetTicket: vi.fn(),
  adminReplyToTicket: vi.fn(),
  adminUpdateTicket: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { AdminSupportPage } = await import('@/pages/AdminSupportPage')

const TICKET = { id: 'ticket-1766000000000-ab12cd', number: 1042, name: 'Ada Example', email: 'ada@example.org', subject: 'Entry question', status: 'open', created_at: '2026-12-15 15:00:00', updated_at: '2026-12-15 16:30:00', message_count: 1, last_message: '' }

beforeEach(() => {
  api.adminGetTickets.mockResolvedValue({ tickets: [TICKET] })
  api.adminGetTicket.mockResolvedValue({ ticket: TICKET, messages: [] })
  api.adminReplyToTicket.mockResolvedValue(undefined)
  // What the server does with a status the table does not take.
  api.adminUpdateTicket.mockRejectedValue(new Error('status must be open, in_progress, or resolved'))
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

async function typeAndSend() {
  const auth = { user: { id: 'me' }, member: { id: 'me', role: 'lca_admin', club_id: null }, session: null, role: 'lca_admin', loading: false, directedTournamentIds: [] } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[`/admin/support?ticket=${TICKET.id}`]}><AdminSupportPage /></MemoryRouter>
    </AuthContext.Provider>,
  )
  const box = await screen.findByLabelText('Reply to member') as HTMLTextAreaElement
  fireEvent.change(box, { target: { value: 'Yes, there is room.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send reply & mark answered' }))
  return box
}

describe('replying to a help request', () => {
  it('sends once, clears the box and says the reply was sent', async () => {
    const box = await typeAndSend()
    expect((await screen.findByText('Reply sent')).getAttribute('role')).toBe('status')
    expect(box.value).toBe('')
    expect(api.adminReplyToTicket).toHaveBeenCalledTimes(1)
    expect(api.adminUpdateTicket).not.toHaveBeenCalled()
  })

  it('still says sent, with an empty box, when only the reload after it fails', async () => {
    api.adminReplyToTicket.mockImplementation(async () => { api.adminGetTicket.mockRejectedValue(new Error('offline')) })
    const box = await typeAndSend()
    await screen.findByText('Reply sent')
    expect(box.value).toBe('')
  })

  it('shows why a reply failed and keeps the words', async () => {
    api.adminReplyToTicket.mockRejectedValue(new Error('Request failed (500)'))
    const box = await typeAndSend()
    expect((await screen.findByRole('alert')).textContent).toContain('Request failed (500)')
    await waitFor(() => expect(box.value).toBe('Yes, there is room.'))
    expect(screen.queryByText('Reply sent')).toBeNull()
  })
})
