// @vitest-environment jsdom
//
// Group email with the mail tools' switch, mailTools (decision 107), off and on: the Not delivered panel is drawn, and
// its list asked for, only while the switch is on, for an LCA admin and for the media manager's own form of the page
// alike; off, the page asks for nothing of it. The page's other calls are answered through the mocked '@/lib/api', as
// test/unit/admin-email-newsletter.test.tsx answers them, and the panel's own through a stand-in for fetch. Every
// name and address here is made up.
import { act, cleanup, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import { NEWSLETTER_LIST_ID } from '@domain/mail/lists'

const flags = vi.hoisted(() => ({ mailTools: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      mailLists: true,
      get mailTools() {
        return flags.mailTools
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getClubs: vi.fn(async () => []),
  adminGetMembers: vi.fn(async () => []),
  getCampaigns: vi.fn(async () => []),
  getNewsletter: vi.fn(async () => ({
    list: { id: NEWSLETTER_LIST_ID, name: 'LCA newsletter' },
    from: 'Sample Sender <newsletter@example.org>',
    sendsThrough: 'ses',
    summary: { addresses: 12, turnedOff: 1, stoppedAll: 1, doNotSend: 1, willGet: 9, recent: [], waits: null },
  })),
}))
vi.mock('@/areas/governance/components/RichTextEditor', async () => {
  const { createElement } = await import('react')
  return { RichTextEditor: ({ content }: { content: string }) => createElement('textarea', { 'aria-label': 'Message', value: content, readOnly: true }) }
})

const { AdminEmailPage } = await import('@/pages/AdminEmailPage')

let asked: string[] = []
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)))

function draw(page: ReactElement) {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={{ role: 'lca_admin', member: { id: 'member-sample' }, user: { id: 'member-sample' } } as unknown as AuthContextValue}>{page}</AuthContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  flags.mailTools = false
  asked = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    asked.push(url)
    if (url === '/api/admin/mail/not-delivered') {
      return new Response(JSON.stringify({ since: '2026-11-28 03:29:00', addresses: [{ address: 'gone-one@example.org', reason: 'bounce', detail: 'General', at: '2026-12-01 12:00:00', clearable: true }], more: false, bounceRate: { bounces: 1, sent: 40, percent: 2.5 } }), { status: 200 })
    }
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Group email and the Not delivered panel', () => {
  it('draws no panel and asks for no list while mailTools is off', async () => {
    draw(<AdminEmailPage embedded />)
    await settle()
    expect(screen.queryByRole('region', { name: 'Not delivered' })).toBeNull()
    expect(asked).not.toContain('/api/admin/mail/not-delivered')
  })

  it('draws the panel for an LCA admin and in the media manager\'s form while mailTools is on', async () => {
    flags.mailTools = true
    for (const page of [<AdminEmailPage key="admin" embedded />, <AdminEmailPage key="mm" embedded mediaManager={{ secondFactor: false }} />]) {
      draw(page)
      await settle()
      expect(screen.getByRole('region', { name: 'Not delivered' })).toBeTruthy()
      expect(screen.getByText('gone-one@example.org')).toBeTruthy()
      expect(screen.getByText('Bounce rate Amazon watches: 2.5%')).toBeTruthy()
      cleanup()
    }
    expect(asked.filter((u) => u === '/api/admin/mail/not-delivered')).toHaveLength(2)
  })
})
