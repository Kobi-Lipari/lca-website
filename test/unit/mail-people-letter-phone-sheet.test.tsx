// @vitest-environment jsdom
//
// The letter to chosen people on a phone (src/areas/admin/mail/PeopleLetter.tsx): "Send a test to me" and "Review and
// send" are in the "See the email" sheet alone, and the sheet covers the bar where their answers are written. So the
// sheet says them too, in a line of its own, as the Newsletter page's sheet does. Calls are answered through the
// mocked '@/lib/api'. Every name and address here is made up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import { MediaManagerAnswerContext } from '@/areas/admin/mediaManagerAnswer'
import { NEWSLETTER_LIST_ID } from '@domain/mail/lists'

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, mailLists: false, mailOnePage: true } }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  searchMailPeople: vi.fn(async () => ({ people: [{ id: 'member-two', name: 'Player Two' }], more: false })),
  getCampaigns: vi.fn(async () => []),
  getClubs: vi.fn(async () => []),
  getNewsletter: vi.fn(async () => ({
    list: { id: NEWSLETTER_LIST_ID, name: 'LCA newsletter' }, from: '', sendsThrough: 'ses',
    summary: { addresses: 0, turnedOff: 0, stoppedAll: 0, doNotSend: 0, willGet: 0, recent: [], waits: null },
  })),
}))
vi.mock('@/areas/governance/components/RichTextEditor', async () => {
  const { createElement } = await import('react')
  return { RichTextEditor: ({ content }: { content: string }) => createElement('textarea', { 'aria-label': 'Message', value: content, readOnly: true }) }
})

const { MailPage } = await import('@/areas/admin/mail/MailPage')

const settle = (ms = 30) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)))

function windowAt(px: number) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: (() => {
      const line = /^\(min-width: (\d+)px\)$/.exec(query)
      return line !== null && px >= Number(line[1])
    })(),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

const AUTH = { role: 'lca_admin', seats: [], assuranceLevel: 'aal2', member: { id: 'member-sample', email: 'sender@example.org' }, user: { id: 'member-sample' } } as unknown as AuthContextValue

function drawLetter() {
  return render(
    <MemoryRouter initialEntries={['/admin/mail?tab=write&kind=people']}>
      <AuthContext.Provider value={AUTH}>
        <MediaManagerAnswerContext.Provider value={{ asking: false, mediaManager: false, secondFactor: true }}>
          <Routes>
            <Route path="/admin/mail" element={<MailPage />} />
          </Routes>
        </MediaManagerAnswerContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  windowAt(390)
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the letter to chosen people on a phone', () => {
  it('says in the sheet why a test was not sent, where the person pressing it can see it', async () => {
    drawLetter()
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'See the email' }))
    await settle()
    const sheet = screen.getByRole('dialog')
    const line = sheet.querySelector('[data-slot="sheet-test-said"]') as HTMLElement
    expect(line.getAttribute('role')).toBe('status')
    expect(line.textContent).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Send a test to me' }))
    await settle()
    expect(line.textContent).toBe('Add a subject and write the letter before sending a test.')
  })

  it('says in the sheet why the letter was not sent', async () => {
    drawLetter()
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'See the email' }))
    await settle()
    const line = screen.getByRole('dialog').querySelector('[data-slot="sheet-test-said"]') as HTMLElement
    fireEvent.click(screen.getByRole('button', { name: 'Review and send' }))
    await settle()
    expect(line.textContent).toBe('Add a subject and write the letter before sending.')
  })
})
