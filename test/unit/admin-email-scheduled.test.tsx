// @vitest-environment jsdom
// test/unit/admin-email-scheduled.test.tsx
//
// Group email's sent list (src/pages/AdminEmailPage.tsx) with a letter to
// chosen people sent later (migration 0084): a letter waiting for its time
// reads "Scheduled" beside a clock mark, and a letter the worker held reads
// "Not sent" beside its mark, whatever mailLater says, so neither is told by
// color alone or reads as sending. With mailLater on, the first gives its
// time in words on a line of its own and the second its reason on a plain
// line; with it off, neither line is drawn. mailLists is held off, so the
// page opens on Group email's own tab with its history. Every name and word
// here is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import type { ApiCampaign } from '@/lib/api'
import { CAMPAIGN_HELD_WORDS } from '@domain/mail/sendLater'

const flags = vi.hoisted(() => ({ mailLater: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get mailLater() {
        return flags.mailLater
      },
      // Group email's own page, whose history column lists the sends.
      mailLists: false,
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))
const api = vi.hoisted(() => ({
  getClubs: vi.fn(),
  adminGetMembers: vi.fn(),
  getCampaigns: vi.fn(),
  getNewsletter: vi.fn(),
  adminGetAuditLog: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/areas/governance/components/RichTextEditor', async () => {
  const { createElement } = await import('react')
  return { RichTextEditor: () => createElement('textarea', { 'aria-label': 'Message' }) }
})

const { AdminEmailPage } = await import('@/pages/AdminEmailPage')

const BASE = { total_recipients: 2, sent_count: 0, created_at: '2026-12-04 15:00:00' }
const WAITING: ApiCampaign = {
  ...BASE, kind: 'schedule', id: 'schedule-waiting', subject: 'Sample waiting letter', failed_count: 0, status: 'scheduled', completed_at: null,
  send_at: '2026-12-16 01:00:00', scheduled_by_name: 'Player One', held_reason: null,
}
const HELD: ApiCampaign = {
  ...BASE, kind: 'schedule', id: 'schedule-held', subject: 'Sample held letter', failed_count: 0, status: 'held', completed_at: '2026-12-05 15:00:00',
  send_at: '2026-12-05 14:55:00', scheduled_by_name: 'Player Two', held_reason: CAMPAIGN_HELD_WORDS.schedulerMayNotSend,
}

function draw() {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={{ role: 'lca_admin' } as unknown as AuthContextValue}><AdminEmailPage /></AuthContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset()
  api.getClubs.mockResolvedValue([])
  api.adminGetMembers.mockResolvedValue([])
  api.getCampaigns.mockResolvedValue([WAITING, HELD])
  api.getNewsletter.mockRejectedValue(new Error('Not found'))
  api.adminGetAuditLog.mockResolvedValue([])
  flags.mailLater = true
})
afterEach(cleanup)

describe('Sent, with a letter to chosen people sent later', () => {
  it('names a waiting letter "Scheduled", with its time in words in Central, and a held one with its reason, each in words', async () => {
    draw()
    await screen.findByText('Sample waiting letter')
    expect(screen.getByText('Scheduled for Tuesday, December 15, 2026 at 7:00 PM').tagName).toBe('P')
    const badge = screen.getByText('Scheduled', { exact: true })
    expect(badge.querySelector('svg')).not.toBeNull()
    expect(screen.getByText(CAMPAIGN_HELD_WORDS.schedulerMayNotSend).tagName).toBe('P')
    expect(screen.getByText('Not sent', { exact: true }).querySelector('svg')).not.toBeNull()
  })

  it('with mailLater off keeps both badges in words, with their marks, and draws neither line', async () => {
    flags.mailLater = false
    draw()
    await screen.findByText('Sample waiting letter')
    expect(screen.getByText('Scheduled', { exact: true }).querySelector('svg')).not.toBeNull()
    expect(screen.getByText('Not sent', { exact: true }).querySelector('svg')).not.toBeNull()
    expect(screen.queryByText(/Sending/)).toBeNull()
    expect(screen.queryByText(/^Scheduled for /)).toBeNull()
    expect(screen.queryByText(CAMPAIGN_HELD_WORDS.schedulerMayNotSend)).toBeNull()
  })
})
