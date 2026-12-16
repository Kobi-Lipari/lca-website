// @vitest-environment jsdom
//
// The look of the Email page's letter to chosen people (src/areas/admin/mail/PeopleLetter.tsx) with the Newsletter
// page's real parts: the letter's own tools (Formatting, Add and Bigger box) over a band that draws the email's top, with
// no "In this issue"; the email at the side as the server sends it (renderEmail, with the subject as its heading and no
// list footer); and Bigger box filling the window. Then the people picker shared with Group email
// (src/areas/admin/mail/PeoplePicker.tsx), drawn there as it always was. With mailOnePage off, the site's own routes
// draw none of this (mail-people-routes.test.tsx). Calls are answered through the mocked '@/lib/api'. Every name and address here is made up.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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
const { AdminEmailPage } = await import('@/pages/AdminEmailPage')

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
  windowAt(1280)
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the letter, with the Newsletter page\'s own parts', () => {
  it('has the letter\'s tools, and a band with the association\'s name over the subject, with no "In this issue"', async () => {
    drawLetter()
    await settle()
    const tools = screen.getByRole('toolbar', { name: 'Writing tools' })
    expect(within(tools).getByRole('button', { name: /Formatting/ })).toBeTruthy()
    // Moved by the newsletter letter's pictures: while letterPictures is on, as it ships, the Add menu offers a picture too.
    expect(within(tools).getByRole('button', { name: /^Add an event(, line or picture| or line)$/ })).toBeTruthy()
    expect(within(tools).getByRole('button', { name: /Bigger box/ })).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: 'Subject' }), { target: { value: 'Sample note to the team' } })
    const band = document.querySelector('[data-slot="plain-band"]') as HTMLElement
    expect(band.textContent).toBe('Louisiana Chess AssociationSample note to the team')
    expect(screen.queryByText('LCA Newsletter')).toBeNull()
    expect(screen.queryByText('In this issue')).toBeNull()
  })

  it('draws the email at the side as the server sends it: the subject its heading, and no list footer', async () => {
    drawLetter()
    await settle()
    fireEvent.change(screen.getByRole('textbox', { name: 'Subject' }), { target: { value: 'Sample note to the team' } })
    await settle(500)
    const side = document.querySelector('[data-slot="side-preview"]') as HTMLElement
    expect(within(side).getByRole('heading', { name: 'What they will get' })).toBeTruthy()
    const email = side.querySelector('iframe[data-shown]')?.getAttribute('srcdoc') ?? ''
    expect(email).toContain('>Sample note to the team</h1>')
    expect(email).toContain('Questions? Just reply to this email and it will reach us.')
    expect(email).not.toContain('unsubscribe')
    // The count of people picked under it, shown and not said a second time: To says it as it changes.
    const card = side.querySelector('[data-slot="count-card"]') as HTMLElement
    expect(card.textContent).toMatch(/^0 /)
    expect(card.querySelector('[role="status"]')).toBeNull()
    expect(screen.getAllByRole('status').filter((s) => /^\d+ (person|people)$|^Nobody yet$/.test(s.textContent ?? '')).length).toBe(1)
  })

  it('fills the window with Bigger box, and gives it back on Escape', async () => {
    drawLetter()
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Bigger box/ }))
    const dialog = screen.getByRole('dialog', { name: 'The letter, made bigger' })
    expect(within(dialog).getByRole('button', { name: 'Show the email' })).toBeTruthy()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'The letter, made bigger' })).toBeNull()
  })
})

describe('the people picker on Group email', () => {
  it('is Group email\'s own: names found by the server, typed addresses marked as typed, and Remove', async () => {
    render(
      <MemoryRouter>
        <AuthContext.Provider value={AUTH}>
          <AdminEmailPage />
        </AuthContext.Provider>
      </MemoryRouter>,
    )
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Choose people' }))
    const box = screen.getByPlaceholderText('Add a member by name, or type / paste email addresses…')
    fireEvent.change(box, { target: { value: 'guest@example.org' } })
    fireEvent.click(screen.getByRole('button', { name: /Add guest@example.org/ }))
    fireEvent.change(box, { target: { value: 'Player' } })
    fireEvent.click(await screen.findByRole('button', { name: /Player Two/ }))
    expect(screen.getByText('Typed address')).toBeTruthy()
    // The server answers no address, so none is shown for the member.
    expect(document.body.textContent).not.toContain('player.two@')
    expect(screen.getByRole('button', { name: 'Remove Player Two' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Remove guest@example.org' })).toBeTruthy()
  })
})
