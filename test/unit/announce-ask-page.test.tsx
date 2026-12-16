// @vitest-environment jsdom
//
// The asker's view of the one Email page (src/pages/AnnounceAskPage.tsx), at /admin/tournaments/:id/announce: the
// request to LCA to announce an event, written beside the email members will get, with no test and no list, and one
// button that sends it to LCA to check. The real client runs with fetch stubbed, so every call's address, method and
// body is seen. The words editor is stood in for by two labelled fields, and the email's preview by a stand-in that
// shows the words and the event it was given, since the real one draws in frames. Every name, date and word here is
// made up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WHY_NOT } from '@domain/mail/announceRequests'

const viewOnly = vi.hoisted(() => ({ on: false }))
vi.mock('@/hooks/useViewOnly', () => ({ useViewOnly: () => viewOnly.on }))
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-example' } } }) } },
}))
vi.mock('@/components/announce', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/announce')>()
  const { createElement } = await import('react')
  function AnnouncementDraftEditor({ subject, bodyHtml, onChange, disabled }: { subject: string; bodyHtml: string; onChange: (d: { subject: string; bodyHtml: string }) => void; disabled?: boolean }) {
    return createElement('div', null,
      createElement('label', { htmlFor: 'f-subject' }, real.DRAFT_LABELS.subject),
      createElement('input', { id: 'f-subject', value: subject, disabled, onChange: (e: { target: { value: string } }) => onChange({ subject: e.target.value, bodyHtml }) }),
      createElement('label', { htmlFor: 'f-words' }, real.DRAFT_LABELS.words),
      createElement('textarea', { id: 'f-words', value: bodyHtml, disabled, onChange: (e: { target: { value: string } }) => onChange({ subject, bodyHtml: e.target.value }) }),
    )
  }
  return { ...real, AnnouncementDraftEditor }
})
vi.mock('@/areas/admin/newsletter/SidePreview', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/areas/admin/newsletter/SidePreview')>()
  const { createElement } = await import('react')
  type Props = { letter: { subject: string; bodyHtml: string }; look?: { clubName: string | null; event: Record<string, unknown> | null }; title?: string }
  /** The email beside the words: its title, the subject and the event it would be drawn for. */
  function SidePreview({ letter, look, title }: Props) {
    return createElement('aside', { 'aria-label': title, 'data-subject': letter.subject, 'data-words': letter.bodyHtml, 'data-event': String(look?.event?.name ?? ''), 'data-club': String(look?.clubName ?? '') })
  }
  function EmailSheet({ open, title }: { open: boolean; title?: string }) {
    return open ? createElement('div', { role: 'dialog', 'aria-label': title }) : null
  }
  return { ...real, SidePreview, EmailSheet }
})

const { AnnounceAskPage } = await import('@/pages/AnnounceAskPage')
const { askPageWords } = await import('@/areas/clubs/announceAskWords')

const REQUESTS = '/api/admin/mail/announce-requests'
const EVENT_ADDRESS = `${REQUESTS}?eventKind=tournament&eventId=t1`
const DRAFT = { subject: 'Example Fall Open, Sat, Jan 9, 2027', bodyHtml: '<h2>The event</h2><p></p>' }
const WORDS = '<h2>The event</h2><p>Five rounds at Example Chess Club.</p>'
const FACTS = {
  v: 1, kind: 'tournament', id: 't1', name: 'Example Fall Open', startDate: '2027-01-09', endDate: '2027-01-09', venue: 'Example Hall',
  city: 'Example City', organizer: 'Example Chess Club', registersHere: true, link: null, clubId: 'c1', clubName: 'Example Chess Club',
}

function read(over: Record<string, unknown> = {}) {
  return {
    mode: 'event', eventKind: 'tournament', eventId: 't1', state: 'none', request: null, sentCount: null, sentAt: null, sent: null,
    closedReason: null, canAsk: true, whyNot: null, draft: DRAFT, event: FACTS, ...over,
  }
}
const ASKED_REQUEST = { id: 'req-1', version: 2, subject: 'Example Fall Open is coming', bodyHtml: WORDS, askedAt: '2026-12-03 18:00:00' }
const askedRead = read({ state: 'asked', canAsk: false, whyNot: WHY_NOT.open, draft: null, request: ASKED_REQUEST })

interface Seen { url: string; method: string; body: unknown }
let seen: Seen[] = []
let answers: Record<string, Array<{ status: number; body: unknown }>> = {}
function answer(method: string, path: string, ...list: Array<{ status: number; body: unknown }>) {
  answers[`${method} ${path}`] = list
}

beforeEach(() => {
  viewOnly.on = false
  seen = []
  answers = {}
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    seen.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const list = answers[`${method} ${url.split('?')[0]}`]
    const next = list ? (list.length > 1 ? list.shift()! : list[0]) : { status: 404, body: { error: 'Not found' } }
    return new Response(JSON.stringify(next.body), { status: next.status })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
const calls = (method: string) => seen.filter((s) => s.method === method && s.url.split('?')[0] === REQUESTS)
const button = (name: string) => screen.queryByRole('button', { name }) as HTMLButtonElement | null
const preview = () => screen.getByRole('complementary', { name: askPageWords.willGet })

async function openPage() {
  render(
    <MemoryRouter initialEntries={['/admin/tournaments/t1/announce']}>
      <Routes>
        <Route path="/admin/tournaments/:id/announce" element={<AnnounceAskPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await settle()
}

describe('the asker\'s view', () => {
  it('reads the event\'s request once and names the event in its title, with a way back to the event', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() })
    await openPage()
    expect(calls('GET').map((c) => c.url)).toEqual([EVENT_ADDRESS])
    expect(screen.getByRole('heading', { level: 1, name: 'Ask LCA to announce Example Fall Open' })).toBeTruthy()
    expect(screen.getByRole('link', { name: new RegExp(askPageWords.back) }).getAttribute('href')).toBe('/admin/tournaments/t1')
  })

  it('none, askable: the server\'s draft in the editor, the email beside it in the event\'s look, and no test, list or Send', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() })
    await openPage()
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe(DRAFT.subject)
    expect(preview().getAttribute('data-subject')).toBe(DRAFT.subject)
    expect(preview().getAttribute('data-event')).toBe('Example Fall Open')
    expect(preview().getAttribute('data-club')).toBe('Example Chess Club')
    expect(button(askPageWords.send)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /test/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Send$|Review and send/ })).toBeNull()
    // The preview follows the words as they are typed.
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Play in the Example Fall Open' } })
    expect(preview().getAttribute('data-subject')).toBe('Play in the Example Fall Open')
  })

  it('"Send to LCA to check" opens the request with the words as typed, then shows them read only with Change it and Withdraw it', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() })
    answer('POST', REQUESTS, { status: 200, body: askedRead })
    await openPage()
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: ASKED_REQUEST.subject } })
    fireEvent.click(button(askPageWords.send)!)
    await settle()
    expect(calls('POST')).toHaveLength(1)
    expect(calls('POST')[0].body).toEqual({ subject: ASKED_REQUEST.subject, bodyHtml: DRAFT.bodyHtml })
    expect(screen.getByText(askPageWords.askedLine)).toBeTruthy()
    expect(screen.queryByLabelText('Subject')).toBeNull()
    expect(button(askPageWords.change)).toBeTruthy()
    expect(button(askPageWords.withdraw)).toBeTruthy()
  })

  it('asked: Change it opens the editor, Save the changes saves at the version read and closes it', async () => {
    answer('GET', REQUESTS, { status: 200, body: askedRead })
    answer('PUT', REQUESTS, { status: 200, body: read({ ...askedRead, request: { ...ASKED_REQUEST, version: 3, subject: 'Changed subject' } }) })
    await openPage()
    expect(preview().getAttribute('data-subject')).toBe(ASKED_REQUEST.subject)
    fireEvent.click(button(askPageWords.change)!)
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Changed subject' } })
    fireEvent.click(button(askPageWords.saveChanges)!)
    await settle()
    expect(calls('PUT')[0].body).toEqual({ id: 'req-1', version: 2, subject: 'Changed subject', bodyHtml: WORDS })
    expect(screen.queryByLabelText('Subject')).toBeNull()
    expect(preview().getAttribute('data-subject')).toBe('Changed subject')
  })

  it('asked: Keep it as it was puts the saved words back and closes the editor, saving nothing', async () => {
    answer('GET', REQUESTS, { status: 200, body: askedRead })
    await openPage()
    fireEvent.click(button(askPageWords.change)!)
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Not kept' } })
    fireEvent.click(button(askPageWords.keep)!)
    expect(screen.queryByLabelText('Subject')).toBeNull()
    expect(preview().getAttribute('data-subject')).toBe(ASKED_REQUEST.subject)
    expect(calls('PUT')).toHaveLength(0)
  })

  it('asked: Withdraw it asks first, naming the event from the read', async () => {
    answer('GET', REQUESTS, { status: 200, body: askedRead })
    await openPage()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fireEvent.click(button(askPageWords.withdraw)!)
    expect(confirm).toHaveBeenCalledWith("Withdraw the request that LCA announce Example Fall Open? LCA's senders will no longer see it.")
    expect(calls('DELETE')).toHaveLength(0)
  })

  it('an LCA Observer sees the state line and the email, and no editor or button but See the email', async () => {
    viewOnly.on = true
    answer('GET', REQUESTS, { status: 200, body: askedRead })
    await openPage()
    expect(screen.queryByLabelText('Subject')).toBeNull()
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([askPageWords.seeEmail])
  })

  it.each([403, 404])('a read answered %s says so in one line, with a link to the event', async (status) => {
    answer('GET', REQUESTS, { status, body: { error: 'Not found' } })
    await openPage()
    expect(screen.getByRole('status').textContent).toBe(askPageWords.notFound)
    expect(screen.getByRole('link', { name: askPageWords.toEvent }).getAttribute('href')).toBe('/admin/tournaments/t1')
  })

  it('under 1024 pixels, See the email opens the email as a sheet', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() })
    await openPage()
    fireEvent.click(button(askPageWords.seeEmail)!)
    expect(screen.getByRole('dialog', { name: askPageWords.willGet })).toBeTruthy()
  })
})
