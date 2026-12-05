// @vitest-environment jsdom
//
// Group email's own Stop in Send history, with its switch, groupEmailStop, off and on: while it is on, a Group email
// row that is still sending carries "Stop sending" (44px tall, the subject in its name for a screen reader), a
// newsletter's sending row and a finished row carry none, and a press asks first, naming the subject, then says in
// the history's status line how many were sent it and how many were not, and reads the history again. A refusal's
// words go in the same line. The page's calls are answered through the mocked '@/lib/api'. Every name, subject and
// address here is made up. The activity log reads the stop as "Stopped a group email", apart from a newsletter's stop,
// and its Group email filter asks for it.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import { groupStopWords } from '@domain/mail/groupSendWords'

const flags = vi.hoisted(() => ({ groupEmailStop: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      mailLists: false,
      mailTools: false,
      get groupEmailStop() {
        return flags.groupEmailStop
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))

const ROWS = [
  { id: 'campaign-group', subject: 'Sample group message', total_recipients: 42, sent_count: 12, failed_count: 0, status: 'sending', created_at: '2026-12-04 15:00:00', completed_at: null, list_id: null },
  { id: 'campaign-letter', subject: 'Sample newsletter', total_recipients: 90, sent_count: 10, failed_count: 0, status: 'sending', created_at: '2026-12-04 14:00:00', completed_at: null, list_id: 'newsletter' },
  { id: 'campaign-done', subject: 'Sample finished message', total_recipients: 3, sent_count: 3, failed_count: 0, status: 'completed', created_at: '2026-12-03 15:00:00', completed_at: '2026-12-03 15:01:00', list_id: null },
]
const api = vi.hoisted(() => ({
  getCampaigns: vi.fn(),
  stopCampaign: vi.fn(),
  adminGetAuditLog: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  adminGetMembers: vi.fn(async () => []),
  getCampaigns: api.getCampaigns,
  stopCampaign: api.stopCampaign,
  adminGetAuditLog: api.adminGetAuditLog,
}))
vi.mock('@/areas/governance/components/RichTextEditor', async () => {
  const { createElement } = await import('react')
  return { RichTextEditor: ({ content }: { content: string }) => createElement('textarea', { 'aria-label': 'Message', value: content, readOnly: true }) }
})

const { AdminEmailPage } = await import('@/pages/AdminEmailPage')
const { AuditLogPanel } = await import('@/areas/admin/components/AuditLogPanel')

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)))

function draw() {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={{ role: 'lca_admin', member: { id: 'member-sample' }, user: { id: 'member-sample' } } as unknown as AuthContextValue}>
        <AdminEmailPage embedded />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

const stopButtons = () => screen.queryAllByRole('button', { name: /^Stop sending/ })

beforeEach(() => {
  flags.groupEmailStop = false
  api.getCampaigns.mockReset().mockResolvedValue(ROWS)
  api.stopCampaign.mockReset().mockResolvedValue({ stopped: 30, sent: 12 })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Group email\'s Stop in Send history', () => {
  it('draws no Stop and no status line while groupEmailStop is off', async () => {
    draw()
    await settle()
    expect(screen.getByText('Sample group message')).toBeTruthy()
    expect(stopButtons()).toEqual([])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('offers Stop on the Group email row that is sending alone, 44px tall, with the subject in its name', async () => {
    flags.groupEmailStop = true
    draw()
    await settle()
    const buttons = stopButtons()
    expect(buttons).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Stop sending: Sample group message' })).toBe(buttons[0])
    expect(buttons[0].className).toContain('min-h-11')
    // The words the eye reads are "Stop sending"; the subject is for a screen reader.
    expect(buttons[0].querySelector('.sr-only')?.textContent).toBe(': Sample group message')
  })

  it('asks first, naming the subject, and sends nothing when the answer is no', async () => {
    flags.groupEmailStop = true
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    draw()
    await settle()
    fireEvent.click(stopButtons()[0])
    await settle()
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(confirm.mock.calls[0][0]).toBe('Stop sending “Sample group message”? People it has not reached yet will not get it.')
    expect(api.stopCampaign).not.toHaveBeenCalled()
  })

  it('stops it on yes, says how many were sent it and how many were not, and reads the history again', async () => {
    flags.groupEmailStop = true
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    draw()
    await settle()
    const readsBefore = api.getCampaigns.mock.calls.length
    api.getCampaigns.mockResolvedValue([{ ...ROWS[0], status: 'completed', failed_count: 30 }, ROWS[1], ROWS[2]])
    fireEvent.click(stopButtons()[0])
    await settle()
    expect(api.stopCampaign).toHaveBeenCalledWith('campaign-group')
    expect(screen.getByRole('status').textContent).toBe('Stopped. 12 people were sent it. 30 were not.')
    // The Stop button is gone with its row, so focus is on the status line, which takes it without a tab stop.
    expect(document.activeElement).toBe(screen.getByRole('status'))
    expect(screen.getByRole('status').getAttribute('tabindex')).toBe('-1')
    expect(api.getCampaigns.mock.calls.length).toBeGreaterThan(readsBefore)
    // The row is no longer sending, so its Stop is gone, and its state is in words beside the colour.
    expect(stopButtons()).toEqual([])
    expect(screen.getAllByText('Completed').length).toBeGreaterThan(0)
  })

  it('puts a refusal\'s words in the same status line', async () => {
    flags.groupEmailStop = true
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    api.stopCampaign.mockRejectedValue(new Error('This email is not sending now, so there is nothing to stop.'))
    draw()
    await settle()
    fireEvent.click(stopButtons()[0])
    await settle()
    expect(screen.getByRole('status').textContent).toBe('This email is not sending now, so there is nothing to stop.')
    expect(document.activeElement).toBe(screen.getByRole('status'))
  })

  it('reads in the activity log as "Stopped a group email" with its counts, and the Group email filter asks for it', async () => {
    api.adminGetAuditLog.mockReset().mockResolvedValue([{
      id: 'audit-sample', actor_id: 'member-1', actor_email: 'player-one@example.org', action: 'group_email_send_stopped', target_member_id: null,
      target_label: 'Sample group message', detail: JSON.stringify({ campaign_id: 'campaign-group', stopped: 30, sent: 12 }), created_at: '2026-12-04 15:10:00',
    }])
    render(<AuditLogPanel />)
    expect(await screen.findByText('Stopped a group email')).toBeTruthy()
    expect(screen.queryByText('Stopped a newsletter')).toBeNull()
    expect(screen.getByText('12 sent before the stop, 30 not sent', { exact: false })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Group email' }))
    await waitFor(() => expect(api.adminGetAuditLog).toHaveBeenLastCalledWith({ action: 'group_email_sent,group_email_stopped,group_email_send_stopped,newsletter_removed', limit: 200 }))
  })

  it('says one person in the singular', () => {
    expect(groupStopWords({ stopped: 1, sent: 1 })).toBe('Stopped. 1 person was sent it. 1 was not.')
    expect(groupStopWords({ stopped: 0, sent: 0 })).toBe('Stopped. 0 people were sent it. 0 were not.')
  })
})
