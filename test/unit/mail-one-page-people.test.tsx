// @vitest-environment jsdom
//
// A letter to chosen people under the one Email page (AdminEmailPeoplePage in src/pages/AdminEmailPage.tsx), opened
// from Write while mailOnePage is on: the LCA admins and the President seat's holder get today's Specific people form
// alone, with no newsletter tab, no Send history and no Not delivered list, which the Sent tab holds; anyone else is
// sent to the Email page. Calls are answered through the mocked '@/lib/api'. Every name and address here is made up.
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import { NEWSLETTER_LIST_ID } from '@domain/mail/lists'

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, mailLists: true, mailOnePage: true, mailTools: true } }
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

const { AdminEmailPeoplePage } = await import('@/pages/AdminEmailPage')

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)))

function draw(role: string, seats: Array<{ slug: string }> = []) {
  const auth = { role, seats, assuranceLevel: 'aal2', member: { id: 'member-sample' }, user: { id: 'member-sample' } } as unknown as AuthContextValue
  return render(
    <MemoryRouter initialEntries={['/admin/mail/people']}>
      <AuthContext.Provider value={auth}>
        <Routes>
          <Route path="/admin/mail/people" element={<AdminEmailPeoplePage />} />
          <Route path="/admin/mail" element={<p>The Email page</p>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

let asked: string[] = []
beforeEach(() => {
  asked = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    asked.push(url)
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a letter to chosen people under the Email page', () => {
  it('gives an LCA admin the Specific people form alone, with the way back to Email', async () => {
    draw('lca_admin')
    await settle()
    expect(screen.getByRole('heading', { level: 1, name: 'A letter to chosen people' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Email/ }).getAttribute('href')).toBe('/admin/mail')
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Specific people'])
    expect(screen.queryByRole('heading', { name: 'Send history' })).toBeNull()
    expect(asked).not.toContain('/api/admin/mail/not-delivered')
  })

  it('lets the President seat\'s holder in whatever their role', async () => {
    draw('member', [{ slug: 'president' }])
    await settle()
    expect(screen.getByRole('heading', { level: 1, name: 'A letter to chosen people' })).toBeTruthy()
  })

  it('sends anyone else to the Email page', async () => {
    draw('lca_officer')
    await settle()
    expect(screen.getByText('The Email page')).toBeTruthy()
  })
})
