// @vitest-environment jsdom
//
// WS16 part 3, change G: "Ask LCA to announce this" on a tournament's
// manage page (src/areas/clubs/components/AnnounceAskPanel.tsx), drawn
// alone and, in a few cases, inside the real manage page. mailAsk is set on
// and off through a mocked FEATURES in this file only. The real client runs
// with fetch stubbed, so every call's address, method and body is seen. The
// words editor of change F is stood in for by two labelled fields, so a
// case can type in it; RequestStatusLine and every word are the real ones.
// Every name, date and word here is made up.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import {
  CHANGED_WORDS,
  EMPTY_DRAFT_WORDS,
  WHY_NOT,
  askRefusalWords,
} from '@domain/mail/announceRequests'

// mailOnePage ships on; this file holds the pages it describes as they are with it off.
const flags = vi.hoisted(() => ({ mailOnePage: false, mailAsk: true, regionEvents: false, standingDirectors: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-example' } } }) } },
}))
vi.mock('@/components/announce', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/announce')>()
  const { createElement } = await import('react')
  /** Change F's editor, stood in for by its two labelled fields. */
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

const { AnnounceAskPanel } = await import('@/areas/clubs/components/AnnounceAskPanel')
const { askWords } = await import('@/areas/clubs/announceAskWords')
const { TournamentManagePage } = await import('@/pages/TournamentManagePage')
const { FEATURES: REAL_FEATURES } = await vi.importActual<typeof import('@/lib/features')>('@/lib/features')

const REQUESTS = '/api/admin/mail/announce-requests'
const EVENT_ADDRESS = `${REQUESTS}?eventKind=tournament&eventId=t1`
const EVENT_NAME = 'Example Fall Open'
const DRAFT = { subject: 'Example Fall Open, Sat, Jan 9, 2027', bodyHtml: '<h2>The event</h2><p></p>' }
const WORDS = '<h2>The event</h2><p>Five rounds at Example Chess Club.</p>'

/** The event's read as the server gives it, state none and askable unless told. */
function read(over: Record<string, unknown> = {}) {
  return {
    mode: 'event', eventKind: 'tournament', eventId: 't1', state: 'none', request: null, sentCount: null, sentAt: null, sent: null,
    closedReason: null, canAsk: true, whyNot: null, draft: DRAFT, ...over,
  }
}
const askedRead = read({
  state: 'asked', canAsk: false, whyNot: WHY_NOT.open, draft: null,
  request: { id: 'req-1', version: 2, subject: 'Example Fall Open is coming', bodyHtml: WORDS, askedAt: '2026-12-03 18:00:00' },
})
const WRITING = read({
  state: 'being_written', canAsk: false, whyNot: WHY_NOT.open, draft: null,
  request: { id: 'req-1', version: 3, subject: 'Example Fall Open is coming', bodyHtml: WORDS, askedAt: '2026-12-03 18:00:00' },
})
const SENT_VERSION = { subject: 'Play in the Example Fall Open', bodyHtml: '<h2>The event</h2><p>Five rounds, changed by LCA.</p>' }

interface Seen {
  url: string
  method: string
  body: unknown
}
type Answer = { status: number; body: unknown } | (() => Promise<{ status: number; body: unknown }>)
let seen: Seen[] = []
let answers: Record<string, Answer[]> = {}

/** Queue answers for a method and path; the last one repeats. */
function answer(method: string, path: string, ...list: Answer[]) {
  answers[`${method} ${path}`] = list
}

beforeEach(() => {
  flags.mailAsk = true
  flags.regionEvents = false
  flags.standingDirectors = false
  seen = []
  answers = {}
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    seen.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const list = answers[`${method} ${url.split('?')[0]}`]
    const next = list ? (list.length > 1 ? list.shift() as Answer : list[0]) : { status: 404, body: { error: 'Not found' } }
    const { status, body } = typeof next === 'function' ? await next() : next
    return new Response(JSON.stringify(body), { status })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const callsTo = (method: string, path = REQUESTS) => seen.filter((s) => s.method === method && s.url.split('?')[0] === path)
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })

/** The panel alone, for event t1, once its read has been answered. */
async function openPanel(viewOnly = false) {
  render(<AnnounceAskPanel eventId="t1" eventName={EVENT_NAME} viewOnly={viewOnly} />)
  await settle()
}
const panel = () => screen.queryByRole('region', { name: askWords.heading })
/** The panel's own status line, beside the buttons: the last status region. */
const actionLine = () => within(panel() as HTMLElement).getAllByRole('status').at(-1) as HTMLElement
/** The request's state line: the first status region. */
const stateLine = () => within(panel() as HTMLElement).getAllByRole('status')[0]
const button = (name: string) => screen.queryByRole('button', { name }) as HTMLButtonElement | null

describe('the switch', () => {
  it('ships on', () => {
    expect(REAL_FEATURES.mailAsk).toBe(true)
  })

  it('off, the panel draws nothing and asks the server nothing', async () => {
    flags.mailAsk = false
    answer('GET', REQUESTS, { status: 200, body: read() })
    const { container } = render(<AnnounceAskPanel eventId="t1" eventName={EVENT_NAME} viewOnly={false} />)
    await settle()
    expect(container.innerHTML).toBe('')
    expect(seen).toEqual([])
  })
})

describe('reading the request', () => {
  it('reads the event\'s request once, with the event in the address', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() })
    await openPanel()
    expect(callsTo('GET')).toHaveLength(1)
    expect(callsTo('GET')[0].url).toBe(EVENT_ADDRESS)
    expect(screen.getByRole('heading', { level: 2, name: askWords.heading })).toBeTruthy()
  })

  it.each([403, 404])('draws nothing at all when the read answers %s', async (status) => {
    answer('GET', REQUESTS, { status, body: { error: status === 403 ? 'Forbidden' : 'Not found' } })
    const { container } = render(<AnnounceAskPanel eventId="t1" eventName={EVENT_NAME} viewOnly={false} />)
    await settle()
    expect(container.innerHTML).toBe('')
  })

  it('a failed read shows one plain line and Try again, which reads again', async () => {
    answer('GET', REQUESTS, { status: 500, body: { error: 'Something went wrong' } }, { status: 200, body: read() })
    await openPanel()
    expect(screen.getByText('The request could not be loaded: Something went wrong.')).toBeTruthy()
    fireEvent.click(button(askWords.tryAgain) as HTMLButtonElement)
    await settle()
    expect(callsTo('GET')).toHaveLength(2)
    expect(screen.queryByText(/could not be loaded/)).toBeNull()
    expect(button(askWords.ask)).toBeTruthy()
  })
})

describe('each state', () => {
  it('none, askable: the editor from the server\'s draft and the button, and an empty state line', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() })
    await openPanel()
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe(DRAFT.subject)
    expect((screen.getByLabelText('The announcement') as HTMLTextAreaElement).value).toBe(DRAFT.bodyHtml)
    expect(button(askWords.ask)).toBeTruthy()
    expect(screen.getByText(askWords.intro)).toBeTruthy()
    expect(stateLine().textContent).toBe('')
  })

  it('canAsk false with nothing open: the server\'s whyNot in words, no editor and no button', async () => {
    answer('GET', REQUESTS, { status: 200, body: read({ canAsk: false, whyNot: WHY_NOT.awaitingApproval, draft: null }) })
    await openPanel()
    expect(screen.getByText('LCA has to approve this event before it can be announced.')).toBeTruthy()
    expect(screen.queryByLabelText('Subject')).toBeNull()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('asked: the state with its weekday, the saved words in the editor, Save changes and Withdraw the request', async () => {
    answer('GET', REQUESTS, { status: 200, body: askedRead })
    await openPanel()
    expect(stateLine().textContent).toBe('Asked on Thu, Dec 3, 2026')
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('Example Fall Open is coming')
    expect((screen.getByLabelText('The announcement') as HTMLTextAreaElement).value).toBe(WORDS)
    expect(button(askWords.save)).toBeTruthy()
    expect(button(askWords.withdraw)).toBeTruthy()
    expect(button(askWords.ask)).toBeNull()
    // An open request is not a reason to show whyNot: the request is the answer.
    expect(screen.queryByText(WHY_NOT.open)).toBeNull()
  })

  it('being written: the saved words read only, with the line that LCA\'s senders are writing it now', async () => {
    answer('GET', REQUESTS, { status: 200, body: WRITING })
    await openPanel()
    expect(stateLine().textContent).toBe('Being written')
    expect(screen.getByText(askWords.beingWritten)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: askWords.savedWords })).toBeTruthy()
    expect(screen.getByText('Example Fall Open is coming')).toBeTruthy()
    expect(screen.getByText('Five rounds at Example Chess Club.')).toBeTruthy()
    // The letter's own heading sits under the panel's subheading.
    expect(screen.getByRole('heading', { level: 4, name: 'The event' })).toBeTruthy()
    expect(screen.queryByLabelText('Subject')).toBeNull()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('being sent: the state, the line, and the version being sent', async () => {
    answer('GET', REQUESTS, { status: 200, body: read({ state: 'being_sent', canAsk: false, whyNot: WHY_NOT.full, draft: null, sentAt: '2026-12-03 18:00:00', sent: SENT_VERSION }) })
    await openPanel()
    expect(stateLine().textContent).toBe('Being sent')
    expect(screen.getByText(askWords.beingSent)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: askWords.sendingWords })).toBeTruthy()
    expect(screen.getByText('Play in the Example Fall Open')).toBeTruthy()
  })

  it('sent: "Sent to N people on" a day with its weekday, and the version that was sent, read only', async () => {
    answer('GET', REQUESTS, { status: 200, body: read({ state: 'sent', canAsk: false, whyNot: WHY_NOT.full, draft: null, sentCount: 412, sentAt: '2026-12-03 18:00:00', sent: SENT_VERSION }) })
    await openPanel()
    expect(stateLine().textContent).toBe('Sent to 412 people on Thu, Dec 3, 2026')
    expect(screen.getByRole('heading', { level: 3, name: askWords.sentWords })).toBeTruthy()
    expect(screen.getByText('Play in the Example Fall Open')).toBeTruthy()
    expect(screen.getByText('Five rounds, changed by LCA.')).toBeTruthy()
    expect(screen.getByText(WHY_NOT.full)).toBeTruthy()
    expect(screen.queryByLabelText('Subject')).toBeNull()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('sent to no one: the words for it, never "Sent to 0 people"', async () => {
    answer('GET', REQUESTS, { status: 200, body: read({ state: 'sent', canAsk: false, whyNot: WHY_NOT.past, draft: null, sentCount: 0, sentAt: '2026-12-03 18:00:00', sent: SENT_VERSION }) })
    await openPanel()
    expect(stateLine().textContent).toBe('This announcement went to no one. LCA will look into it.')
  })

  it('sent, with a second announcement allowed: the version that was sent and the editor for another ask', async () => {
    answer('GET', REQUESTS, { status: 200, body: read({ state: 'sent', sentCount: 9, sentAt: '2026-12-03 18:00:00', sent: SENT_VERSION }) })
    await openPanel()
    expect(screen.getByRole('heading', { level: 3, name: askWords.sentWords })).toBeTruthy()
    expect(button(askWords.ask)).toBeTruthy()
  })

  it('declined: the reason as the state line, and the editor again while one may ask', async () => {
    answer('GET', REQUESTS, { status: 200, body: read({ closedReason: "The event's details need fixing first. Change them, then ask again." }) })
    await openPanel()
    expect(stateLine().textContent).toBe("The event's details need fixing first. Change them, then ask again.")
    expect(button(askWords.ask)).toBeTruthy()
  })

  it('draws the read-only words through the kept tags only: no script, and a link only with an address the letter keeps', async () => {
    const unsafe = '<p>Read <a href="javascript:alert(1)">this</a> and <a href="https://example.org/fall">that</a>.</p><script>window.hit = 1</script><img src="x" onerror="window.hit = 1">'
    answer('GET', REQUESTS, { status: 200, body: { ...WRITING, request: { ...WRITING.request as object, bodyHtml: unsafe } } })
    await openPanel()
    const region = panel() as HTMLElement
    expect(region.querySelector('script')).toBeNull()
    expect(region.querySelector('img')).toBeNull()
    const links = within(region).getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toBe('https://example.org/fall')
    expect(region.textContent).toContain('Read this and that.')
  })
})

describe('Ask, Save and Withdraw', () => {
  it('Ask sends the draft as typed, then shows Asked and moves the focus to the status line', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() })
    answer('POST', REQUESTS, { status: 201, body: askedRead })
    await openPanel()
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Example Fall Open is coming' } })
    fireEvent.change(screen.getByLabelText('The announcement'), { target: { value: WORDS } })
    fireEvent.click(button(askWords.ask) as HTMLButtonElement)
    await settle()
    expect(callsTo('POST')).toHaveLength(1)
    expect(callsTo('POST')[0].url).toBe(EVENT_ADDRESS)
    expect(callsTo('POST')[0].body).toEqual({ subject: 'Example Fall Open is coming', bodyHtml: WORDS })
    expect(stateLine().textContent).toBe('Asked on Thu, Dec 3, 2026')
    expect(actionLine().textContent).toBe(askWords.asked)
    expect(document.activeElement).toBe(actionLine())
    expect(button(askWords.save)).toBeTruthy()
  })

  it('Save sends the request\'s id and version with the words, takes the server\'s words back and moves the focus', async () => {
    answer('GET', REQUESTS, { status: 200, body: askedRead })
    const savedAgain = { ...askedRead, request: { ...askedRead.request as object, version: 3, subject: 'Example Fall Open, five rounds' } }
    answer('PUT', REQUESTS, { status: 200, body: savedAgain })
    await openPanel()
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Example Fall Open, five rounds' } })
    fireEvent.click(button(askWords.save) as HTMLButtonElement)
    await settle()
    expect(callsTo('PUT')).toHaveLength(1)
    expect(callsTo('PUT')[0].url).toBe(EVENT_ADDRESS)
    expect(callsTo('PUT')[0].body).toEqual({ id: 'req-1', version: 2, subject: 'Example Fall Open, five rounds', bodyHtml: WORDS })
    expect(actionLine().textContent).toBe(askWords.saved)
    expect(document.activeElement).toBe(actionLine())
    // A second save goes at the version the first one answered.
    fireEvent.click(button(askWords.save) as HTMLButtonElement)
    await settle()
    expect((callsTo('PUT')[1].body as { version: number }).version).toBe(3)
  })

  it('Withdraw asks first; a No sends nothing', async () => {
    answer('GET', REQUESTS, { status: 200, body: askedRead })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await openPanel()
    fireEvent.click(button(askWords.withdraw) as HTMLButtonElement)
    await settle()
    expect(confirm).toHaveBeenCalledWith("Withdraw the request that LCA announce Example Fall Open? LCA's senders will no longer see it.")
    expect(callsTo('DELETE')).toHaveLength(0)
    expect(button(askWords.save)).toBeTruthy()
  })

  it('Withdraw, once confirmed, sends the request\'s id, reads the request again, and says only that it was withdrawn, the date left to the state line', async () => {
    const reason = 'This request was withdrawn on Thursday, December 3, 2026.'
    answer('GET', REQUESTS, { status: 200, body: askedRead }, { status: 200, body: read({ closedReason: reason }) })
    answer('DELETE', REQUESTS, { status: 200, body: { id: 'req-1', status: 'withdrawn', closedReason: reason } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await openPanel()
    fireEvent.click(button(askWords.withdraw) as HTMLButtonElement)
    await settle()
    expect(callsTo('DELETE')).toHaveLength(1)
    expect(callsTo('DELETE')[0].url).toBe(REQUESTS)
    expect(callsTo('DELETE')[0].body).toEqual({ id: 'req-1' })
    expect(callsTo('GET')).toHaveLength(2)
    expect(stateLine().textContent).toBe(reason)
    expect(actionLine().textContent).toBe('The request was withdrawn.')
    expect(screen.getAllByText(reason)).toHaveLength(1)
    expect(document.activeElement).toBe(actionLine())
    expect(button(askWords.ask)).toBeTruthy()
  })
})

describe('refusals', () => {
  it.each([
    [400, EMPTY_DRAFT_WORDS],
    [429, 'Too many requests from this account. Try again in an hour. Nothing was saved.'],
  ])('an Ask refused with %s says the server\'s words beside the button, keeps the words typed, and reads nothing again', async (status, words) => {
    answer('GET', REQUESTS, { status: 200, body: read() })
    answer('POST', REQUESTS, { status, body: { error: words } })
    await openPanel()
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'My own subject' } })
    fireEvent.click(button(askWords.ask) as HTMLButtonElement)
    await settle()
    expect(actionLine().textContent).toBe(words)
    expect(document.activeElement).toBe(actionLine())
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('My own subject')
    expect(callsTo('GET')).toHaveLength(1)
  })

  it('an Ask refused with 409 says the server\'s words and reads the request again, so the panel shows what is true now', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() }, { status: 200, body: askedRead })
    answer('POST', REQUESTS, { status: 409, body: { error: askRefusalWords('open') } })
    await openPanel()
    fireEvent.click(button(askWords.ask) as HTMLButtonElement)
    await settle()
    expect(actionLine().textContent).toBe('This event already has a request open. Nothing was saved.')
    expect(callsTo('GET')).toHaveLength(2)
    expect(stateLine().textContent).toBe('Asked on Thu, Dec 3, 2026')
    expect(button(askWords.ask)).toBeNull()
    expect(document.activeElement).toBe(actionLine())
  })

  it('a Save refused with 409 says so and reads again: started by LCA, the words are read only', async () => {
    answer('GET', REQUESTS, { status: 200, body: askedRead }, { status: 200, body: WRITING })
    answer('PUT', REQUESTS, { status: 409, body: { error: CHANGED_WORDS } })
    await openPanel()
    fireEvent.click(button(askWords.save) as HTMLButtonElement)
    await settle()
    expect(actionLine().textContent).toBe(CHANGED_WORDS)
    expect(callsTo('GET')).toHaveLength(2)
    expect(stateLine().textContent).toBe('Being written')
    expect(button(askWords.save)).toBeNull()
  })

  it('a Save refused because someone else saved first keeps the typed words in the box and takes the new version, so Save again goes through', async () => {
    const theirs = { ...askedRead, request: { ...askedRead.request as object, version: 3, subject: 'Example Fall Open, saved by Player Two' } }
    answer('GET', REQUESTS, { status: 200, body: askedRead }, { status: 200, body: theirs })
    answer('PUT', REQUESTS, { status: 409, body: { error: CHANGED_WORDS } }, { status: 200, body: { ...theirs, request: { ...theirs.request, version: 4, subject: 'My own subject' } } })
    await openPanel()
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'My own subject' } })
    fireEvent.click(button(askWords.save) as HTMLButtonElement)
    await settle()
    expect(callsTo('GET')).toHaveLength(2)
    expect(actionLine().textContent).toBe('Someone else saved this request first, so your words were not saved. They are still in the box: check them, then save again.')
    expect(document.activeElement).toBe(actionLine())
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('My own subject')
    expect((screen.getByLabelText('The announcement') as HTMLTextAreaElement).value).toBe(WORDS)
    expect(screen.queryByRole('heading', { name: 'Your words that were not saved' })).toBeNull()
    fireEvent.click(button(askWords.save) as HTMLButtonElement)
    await settle()
    expect(callsTo('PUT')).toHaveLength(2)
    expect(callsTo('PUT')[1].body).toEqual({ id: 'req-1', version: 3, subject: 'My own subject', bodyHtml: WORDS })
    expect(actionLine().textContent).toBe(askWords.saved)
  })

  it('a Save refused once LCA has started shows the saved words read only and the typed words once below them, read only, to copy', async () => {
    const started = 'LCA has started on this announcement, so it cannot be changed here. Nothing was saved.'
    answer('GET', REQUESTS, { status: 200, body: askedRead }, { status: 200, body: WRITING })
    answer('PUT', REQUESTS, { status: 409, body: { error: started } })
    await openPanel()
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'My own subject' } })
    fireEvent.change(screen.getByLabelText('The announcement'), { target: { value: '<p>My own words about the event.</p>' } })
    fireEvent.click(button(askWords.save) as HTMLButtonElement)
    await settle()
    expect(actionLine().textContent).toBe(started)
    expect(document.activeElement).toBe(actionLine())
    expect(stateLine().textContent).toBe('Being written')
    expect(screen.queryByLabelText('Subject')).toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: askWords.savedWords })).toBeTruthy()
    const notSaved = screen.getByRole('heading', { level: 3, name: 'Your words that were not saved' }).parentElement as HTMLElement
    expect(within(notSaved).getByText('My own subject')).toBeTruthy()
    expect(within(notSaved).getByText('My own words about the event.')).toBeTruthy()
    expect(screen.getAllByRole('heading', { name: 'Your words that were not saved' })).toHaveLength(1)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('an Ask refused with 409 while one may still be asked keeps the typed words in the box and says so', async () => {
    const changed = "This event's details cannot be used: check its name and its dates. Nothing was saved."
    answer('GET', REQUESTS, { status: 200, body: read() }, { status: 200, body: read({ draft: { subject: 'Example Fall Open, moved', bodyHtml: DRAFT.bodyHtml } }) })
    answer('POST', REQUESTS, { status: 409, body: { error: changed } })
    await openPanel()
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'My own subject' } })
    fireEvent.click(button(askWords.ask) as HTMLButtonElement)
    await settle()
    expect(callsTo('GET')).toHaveLength(2)
    expect(actionLine().textContent).toBe(`${changed} Your words are still in the box.`)
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('My own subject')
    expect(button(askWords.ask)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Your words that were not saved' })).toBeNull()
  })

  it('an Ask refused with 409 because a request was opened elsewhere shows that request, and the typed words once, read only', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() }, { status: 200, body: askedRead })
    answer('POST', REQUESTS, { status: 409, body: { error: askRefusalWords('open') } })
    await openPanel()
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'My own subject' } })
    fireEvent.click(button(askWords.ask) as HTMLButtonElement)
    await settle()
    expect(actionLine().textContent).toBe('This event already has a request open. Nothing was saved.')
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('Example Fall Open is coming')
    const notSaved = screen.getByRole('heading', { level: 3, name: 'Your words that were not saved' }).parentElement as HTMLElement
    expect(within(notSaved).getByText('My own subject')).toBeTruthy()
    // The next press that goes through clears them.
    answer('PUT', REQUESTS, { status: 200, body: askedRead })
    fireEvent.click(button(askWords.save) as HTMLButtonElement)
    await settle()
    expect(screen.queryByRole('heading', { name: 'Your words that were not saved' })).toBeNull()
  })

  it('a Withdraw refused with 409 says the server\'s words and reads again', async () => {
    const started = 'LCA has started on this announcement, so it cannot be withdrawn here. Nothing was saved.'
    answer('GET', REQUESTS, { status: 200, body: askedRead }, { status: 200, body: WRITING })
    answer('DELETE', REQUESTS, { status: 409, body: { error: started } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await openPanel()
    fireEvent.click(button(askWords.withdraw) as HTMLButtonElement)
    await settle()
    expect(actionLine().textContent).toBe(started)
    expect(callsTo('GET')).toHaveLength(2)
    expect(stateLine().textContent).toBe('Being written')
  })

  it('a dropped connection says so in words', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() })
    await openPanel()
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    fireEvent.click(button(askWords.ask) as HTMLButtonElement)
    await settle()
    expect(actionLine().textContent).toBe('The site could not be reached. Check your connection, then try again.')
  })
})

describe('while a call runs', () => {
  it('every button and the editor are disabled, and the pressed one says what is on the way', async () => {
    let finish: (value: { status: number; body: unknown }) => void = () => {}
    answer('GET', REQUESTS, { status: 200, body: askedRead })
    answer('PUT', REQUESTS, () => new Promise((resolve) => { finish = resolve }))
    await openPanel()
    fireEvent.click(button(askWords.save) as HTMLButtonElement)
    await settle()
    expect(button(askWords.saving)?.disabled).toBe(true)
    expect(button(askWords.withdraw)?.disabled).toBe(true)
    expect((screen.getByLabelText('Subject') as HTMLInputElement).disabled).toBe(true)
    expect(actionLine().textContent).toBe(askWords.savingLine)
    await act(async () => { finish({ status: 200, body: askedRead }) })
    await settle()
    expect(button(askWords.save)?.disabled).toBe(false)
    expect((screen.getByLabelText('Subject') as HTMLInputElement).disabled).toBe(false)
  })

  it('the Ask button says Asking… and is disabled until the answer comes', async () => {
    let finish: (value: { status: number; body: unknown }) => void = () => {}
    answer('GET', REQUESTS, { status: 200, body: read() })
    answer('POST', REQUESTS, () => new Promise((resolve) => { finish = resolve }))
    await openPanel()
    fireEvent.click(button(askWords.ask) as HTMLButtonElement)
    await settle()
    expect(button(askWords.asking)?.disabled).toBe(true)
    fireEvent.click(button(askWords.asking) as HTMLButtonElement)
    await act(async () => { finish({ status: 201, body: askedRead }) })
    await settle()
    expect(callsTo('POST')).toHaveLength(1)
  })
})

describe('an LCA Observer (viewOnly)', () => {
  it('sees the state line only: no editor, no buttons, no whyNot', async () => {
    answer('GET', REQUESTS, { status: 200, body: askedRead })
    await openPanel(true)
    expect(stateLine().textContent).toBe('Asked on Thu, Dec 3, 2026')
    expect(within(panel() as HTMLElement).getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByLabelText('Subject')).toBeNull()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    cleanup()
    answer('GET', REQUESTS, { status: 200, body: read({ canAsk: false, whyNot: WHY_NOT.awaitingApproval, draft: null }) })
    await openPanel(true)
    expect(screen.queryByText(WHY_NOT.awaitingApproval)).toBeNull()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })
})

// ── Inside the manage page ──

const MANAGE = '/api/admin/tournaments/t1/manage'

function manageAnswer(over: Record<string, unknown> = {}, approval: { maySubmit: boolean; mayDecide: boolean } | null = null) {
  const tournament = {
    id: 't1', name: EVENT_NAME, location: 'Example City', venue: null, date: '2027-01-09', end_date: null,
    entry_fee: 0, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0, member_discount: 0, requires_lca_membership: 0,
    sections: [], rounds: 5, max_players: null, status: 'upcoming', description: null, registration_deadline: null,
    club_id: null, created_by: 'm-rep', created_at: '2026-11-10 18:00:00', registration_status: 'open', registration_opens_at: null,
    is_rated: 1, is_visible: 1, round_schedule: [], registration_closes_at: null, custom_details: [], time_control: null,
    registration_url: null, eligibility: null, organizer: null, pairing_system: 'uscf', accelerated: 0, keep_apart: 'family',
    report_settings: null, is_state_championship: 0, review_notified_at: null, club_name: null, club_color: null,
    needs_lca_approval: 0, approval_requested_at: null, approved_at: null, approved_by: null, ...over,
  }
  return { tournament, roster: [], games: [], standings: [], prizes: [], directors: [], ...(approval ? { approval } : {}) }
}

async function openManage(role: string, body: unknown, tab = 'details') {
  answer('GET', MANAGE, { status: 200, body })
  const member = { id: 'm-one', role, club_id: null, full_name: 'Player One' }
  answer('GET', '/api/me', { status: 200, body: { member, registrations: [], directedTournaments: [] } })
  const auth = {
    user: { id: 'm-one' }, member, session: null, role, loading: false, memberLoading: false,
    directedTournamentIds: [], directedTournaments: [],
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[`/admin/tournaments/t1?tab=${tab}`]}>
        <Routes><Route path="/admin/tournaments/:id" element={<TournamentManagePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 1, name: EVENT_NAME })
  await settle()
  await settle()
}

describe('on the manage page', () => {
  it('with the switch off, the page asks nothing about a request and draws no panel', async () => {
    flags.mailAsk = false
    await openManage('lca_admin', manageAnswer())
    expect(callsTo('GET')).toHaveLength(0)
    expect(panel()).toBeNull()
  })

  it('with the switch on, the Details tab draws the panel as a second-level heading after the event\'s details, before the Danger zone', async () => {
    answer('GET', REQUESTS, { status: 200, body: read() })
    await openManage('lca_admin', manageAnswer())
    expect(callsTo('GET')).toHaveLength(1)
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings.indexOf(askWords.heading)).toBeGreaterThan(headings.indexOf('Tournament details'))
    expect(headings.indexOf(askWords.heading)).toBeLessThan(headings.indexOf('Danger zone'))
    expect(button(askWords.ask)).toBeTruthy()
  })

  it('with the switch on, an observer sees the state line only', async () => {
    answer('GET', REQUESTS, { status: 200, body: askedRead })
    await openManage('lca_observer', manageAnswer())
    expect(within(panel() as HTMLElement).getAllByRole('status')).toHaveLength(1)
    expect(stateLine().textContent).toBe('Asked on Thu, Dec 3, 2026')
    expect(within(panel() as HTMLElement).queryAllByRole('button')).toHaveLength(0)
  })

  it('a club event waiting for LCA shows the plain line, and once an LCA admin approves it the request is read again and the button shows', async () => {
    flags.regionEvents = true
    answer('GET', REQUESTS,
      { status: 200, body: read({ canAsk: false, whyNot: WHY_NOT.awaitingApproval, draft: null }) },
      { status: 200, body: read() })
    answer('POST', '/api/admin/tournaments/t1/approval', {
      status: 200,
      body: { needs_lca_approval: 1, approval_requested_at: '2026-12-01 18:00:00', approved_at: '2026-12-03 18:00:00', approved_by: 'm-one', email: 'The representative was told by email.' },
    })
    await openManage('lca_admin', manageAnswer({ needs_lca_approval: 1, approval_requested_at: '2026-12-01 18:00:00', is_visible: 0 }, { maySubmit: true, mayDecide: true }))
    expect(within(panel() as HTMLElement).getByText(WHY_NOT.awaitingApproval)).toBeTruthy()
    expect(button(askWords.ask)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Approve and publish' }))
    await settle()
    await settle()
    expect(callsTo('GET')).toHaveLength(2)
    expect(button(askWords.ask)).toBeTruthy()
  })
})
