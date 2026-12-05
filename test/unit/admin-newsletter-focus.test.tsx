// @vitest-environment jsdom
//
// Where the focus goes on the newsletter's own page (WS16 part two, page step
// 4, the page on a computer), with src/App.tsx drawn whole and every call
// answered by a stand-in for fetch. Each thing this half opens takes the
// focus when it opens, closes on Escape and gives the focus back to the
// control that opened it:
// - the Add menu ("Add an event, line or picture" since pictures went on), whose line, chosen, goes into
//   the letter, where the focus then is;
// - the link's field, which refuses in words an address the email cannot
//   keep, and puts a kept one in the letter;
// - the Subject, which shows its count while it has the focus, a guide that
//   never stops the typing;
// - the month's box in the band, from its "Click to edit" chip;
// - Bigger box, which fills the window, takes the focus into the letter,
//   keeps the keyboard inside it, says it is pressed and closes on Escape;
// - Hide and Show the email, which stand in one place;
// - the question "Show their letter" asks, once, before it replaces the
//   person's words, and a read of their letter that fails, said at once in
//   the refusal's own region with the focus back on Show their letter.
// And the controls a keyboard moves: the tools, one stop with the arrow keys
// among them, Heading's three forms in words; Formatting, which keeps the six
// tools closed at first and remembers them on this device, the keys for bold
// and the rest at work while they are closed; and Bigger box.
// Since the second half, the page on a tablet and a phone: the saved line's
// two regions kept in place as the letter is made bigger and smaller; the
// email's sheet, from "See the email" and from the letter made bigger, which
// takes the focus, keeps it inside, closes on Escape and on Back to writing,
// gives it back and hides the page behind it from a screen reader, keeps the
// site's root inert while it is open and goes round to Back to writing on
// Shift and Tab from the email's frame and from itself; and the caret brought
// into view when the keyboard gives the letter the focus. Since page step 5,
// the line being typed kept clear of the bar at the window's foot, and Make
// bigger brought into view as a press of Make smaller leaves the focus on it.
// The editor's library measures text through browser APIs jsdom lacks; they
// are given stand-ins here, in this file only. Every word here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { holdFrames } from './helpers/holdFrames'
import type { Editor } from '@tiptap/react'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { defaultSubject } from '@domain/mail/letter'

const flags = vi.hoisted(() => ({ mailLists: true, mailPage: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get mailLists() {
        return flags.mailLists
      },
      get mailPage() {
        return flags.mailPage
      },
      mailPageSend: false,
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAnnouncements: async () => ({ announcements: [] }),
}))

const { default: App } = await import('@/App')
const { AuthContext } = await import('@/contexts/auth-context')

const ISSUE_URL = '/api/admin/mail/newsletter/issue'
const BODY = '<h2>Sample heading one</h2><p>Sample words one</p><h2>Sample heading two</h2><p>Sample words two</p>'

const saved = {
  rangeRects: Range.prototype.getClientRects,
  rangeBox: Range.prototype.getBoundingClientRect,
  elementFromPoint: document.elementFromPoint,
}
beforeAll(() => {
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  document.elementFromPoint = () => null
})
afterAll(() => {
  Range.prototype.getClientRects = saved.rangeRects
  Range.prototype.getBoundingClientRect = saved.rangeBox
  document.elementFromPoint = saved.elementFromPoint
})

interface Answer { status: number; body: unknown }
let answers: Record<string, Answer[]> = {}
let puts: Array<Record<string, unknown>> = []
const on = (method: string, url: string, ...list: Answer[]) => {
  answers[`${method} ${url}`] = list
}
const letter = (bodyHtml = BODY, version = 3) => ({
  issue: { id: 'sample-letter-1', version, monthLabel: 'December 2026', subject: defaultSubject('December 2026'), preheader: '', bodyHtml, createdAt: '2026-11-13 15:00:00', updatedAt: '2026-11-13 20:15:00' },
  state: 'draft', lastSavedBy: 'Player Two', lastSavedAt: '2026-11-13 20:15:00',
})

/** A signed-in person's token in its form, with a second factor, as the site reads one. */
const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const TOKEN = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: 'member-sample-admin', session_id: 'session-sample-admin', aal: 'aal2', role: 'authenticated' })}.sample-signature`

const ADMIN = {
  user: { id: 'member-sample-admin', email: 'admin@example.org', user_metadata: { role: 'lca_admin' } },
  session: { access_token: TOKEN },
  member: { id: 'member-sample-admin', email: 'admin@example.org', full_name: 'Player One', role: 'lca_admin', club_id: null, membership_status: 'active' },
  role: 'lca_admin', seats: [], managedClubs: [], isBoardMember: true, assuranceLevel: 'aal2', mfaRequired: false,
  refreshAssurance: async () => {}, directedTournaments: [], directedTournamentIds: [], loading: false, memberLoading: false,
  signOut: async () => {}, impersonating: null, exitImpersonation: async () => {},
} as unknown as AuthContextValue

beforeEach(() => {
  window.localStorage.setItem('lca-newsletter-page-help', 'shown') // Help has been seen once, so it does not open by itself here.
  window.localStorage.setItem('lca.newsletter.formatting', 'open') // The tools open, as this device last left them, so each case reaches them.
  answers = {}
  puts = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    if (method === 'PUT') puts.push(JSON.parse(String(init?.body)))
    const list = answers[`${method} ${url}`]
    const answer = (list && list.length > 1 ? list.shift() : list?.[0]) ?? { status: 404, body: { error: 'Not found' } }
    return new Response(JSON.stringify(answer.body), { status: answer.status })
  }))
  on('GET', ISSUE_URL, { status: 200, body: letter() })
  on('GET', '/api/admin/mail/newsletter', { status: 200, body: { list: { id: 'lca-newsletter', name: 'LCA newsletter' }, from: 'x', sendsThrough: 'resend', summary: { addresses: 9, turnedOff: 0, stoppedAll: 0, doNotSend: 0, willGet: 9, recent: [], waits: null } } })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

/** The clock on the day of the refusals below, so a refusal at 2:17 PM is today's whatever day a run is made. */
const onTheDay = () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-13T21:00:00Z'))
}

const settle = (ms = 40) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)))
/** The page signed in as an admin, drawn in `container` when one is given, as the site draws itself in its root. */
async function thePage(container?: HTMLElement) {
  await act(async () => {
    render(
      <AuthContext.Provider value={ADMIN}>
        <MemoryRouter initialEntries={['/admin/newsletter']}>
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
      container ? { container } : undefined,
    )
  })
  await screen.findByRole('heading', { level: 1, name: 'Newsletter' }, { timeout: 10_000 })
  await screen.findByRole('toolbar', { name: 'Writing tools' })
  await settle()
}
const editorOf = () => (document.querySelector('.ProseMirror') as HTMLElement & { editor: Editor }).editor
const focused = () => document.activeElement as HTMLElement
const key = (target: Element, name: string, more: Record<string, unknown> = {}) => fireEvent.keyDown(target, { key: name, ...more })

describe('the Add menu', () => {
  it('takes the focus to its first row when it opens, closes on Escape and gives the focus back', async () => {
    await thePage()
    const add = screen.getByRole('button', { name: /Add an event, line or picture/ })
    expect(add.getAttribute('aria-haspopup')).toBe('menu')
    fireEvent.click(add)
    const menu = screen.getByRole('menu', { name: 'Add' })
    expect(add.getAttribute('aria-expanded')).toBe('true')
    expect(within(menu).getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['An event', 'A line', 'A picture'])
    expect(focused().textContent).toBe('An event')
    key(focused(), 'ArrowDown')
    expect(focused().textContent).toBe('A line')
    key(focused(), 'Escape')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(focused()).toBe(add)
    expect(add.getAttribute('aria-expanded')).toBe('false')
  })

  it('puts the line in the letter, where the focus then goes, and closes at a press elsewhere without moving the focus', async () => {
    const frames = holdFrames()
    await thePage()
    const add = screen.getByRole('button', { name: /Add an event, line or picture/ })
    fireEvent.click(add)
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(add)
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'A line' }))
    })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(editorOf().getHTML()).toContain('<hr>')
    await frames.run()
    expect(editorOf().isFocused).toBe(true)
  })
})

describe('the link\'s field', () => {
  it('takes the focus to the address, refuses in words an address the email cannot keep, and gives the focus back on Escape', async () => {
    await thePage()
    const link = screen.getByRole('button', { name: 'Link' })
    fireEvent.click(link)
    expect(link.getAttribute('aria-expanded')).toBe('true')
    const address = screen.getByRole('textbox', { name: 'Link address' })
    expect(focused()).toBe(address)
    fireEvent.change(address, { target: { value: 'example.org/page' } })
    key(address, 'Enter')
    expect(screen.getByText('The email cannot keep that address. Start it with https://, http:// or mailto: and leave out spaces and quote marks.')).toBeTruthy()
    expect(address.getAttribute('aria-invalid')).toBe('true')
    expect(focused()).toBe(address)
    key(address, 'Escape')
    expect(screen.queryByRole('textbox', { name: 'Link address' })).toBeNull()
    expect(focused()).toBe(link)
    expect(editorOf().getHTML()).toBe(BODY)
  })

  it('puts a kept address in the letter, with words of its own where none were chosen, never through the browser\'s prompt', async () => {
    await thePage()
    const prompt = vi.spyOn(window, 'prompt')
    await act(async () => {
      editorOf().chain().focus().setTextSelection(editorOf().state.doc.content.size - 1).run()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Link address' }), { target: { value: ' https://example.org/a?b=1&c=2 ' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Words to show' }), { target: { value: 'Sample link' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add the link' }))
    })
    expect(editorOf().getHTML()).toContain('<a href="https://example.org/a?b=1&amp;c=2">Sample link</a>')
    expect(screen.queryByRole('textbox', { name: 'Link address' })).toBeNull()
    expect(prompt).not.toHaveBeenCalled()
    prompt.mockRestore()
    // The words typed next stay plain words: a link does not grow as the person goes on typing after it.
    await act(async () => {
      editorOf().view.dispatch(editorOf().state.tr.insertText(' and more words'))
    })
    expect(editorOf().getHTML()).toContain('<a href="https://example.org/a?b=1&amp;c=2">Sample link</a> and more words</p>')
  })
})

describe('the words a link goes on', () => {
  it('stay marked while the focus is in the link\'s field, and take the link with no words of its own asked for', async () => {
    await thePage()
    // The second line's first word, "Sample": the first heading runs from 0 to 20, so its words start at 21.
    await act(async () => {
      editorOf().chain().focus().setTextSelection({ from: 21, to: 27 }).run()
    })
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    expect(focused()).toBe(screen.getByRole('textbox', { name: 'Link address' }))
    expect(screen.queryByRole('textbox', { name: 'Words to show' })).toBeNull()
    await waitFor(() => expect(document.querySelector('.ProseMirror .kept-selection')?.textContent).toBe('Sample'))
    fireEvent.change(screen.getByRole('textbox', { name: 'Link address' }), { target: { value: 'mailto:player.one@example.org' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add the link' }))
    })
    expect(editorOf().getHTML()).toContain('<p><a href="mailto:player.one@example.org">Sample</a> words one</p>')
  })
})

describe('the Subject, the month and the side', () => {
  it('shows the Subject\'s count while it has the focus, as a guide that never stops the typing', async () => {
    await thePage()
    const subject = screen.getByRole('textbox', { name: /Subject/ }) as HTMLInputElement
    const count = document.getElementById(subject.getAttribute('aria-describedby')!)!
    expect(count.hidden).toBe(true)
    act(() => subject.focus())
    expect(count.hidden).toBe(false)
    expect(count.textContent).toBe('30 of 60 letters')
    const long = 'Sample subject that runs on well past the sixty letters an inbox shows on one line'
    fireEvent.change(subject, { target: { value: long } })
    expect(subject.value).toBe(long)
    expect(count.textContent).toBe(`${long.length} of 60 letters`)
    act(() => subject.blur())
    expect(count.hidden).toBe(true)
  })

  it('opens the month\'s box from its chip with the focus in it, and gives the focus back to the chip on Escape and on Enter', async () => {
    await thePage()
    const chip = () => screen.getByRole('button', { name: /Click to edit the month/ })
    fireEvent.click(chip())
    const box = screen.getByRole('textbox', { name: 'The month' }) as HTMLInputElement
    expect(focused()).toBe(box)
    fireEvent.change(box, { target: { value: 'Sample month' } })
    key(box, 'Escape')
    await settle()
    expect(focused()).toBe(chip())
    expect(chip().getAttribute('aria-label')).toBe('Click to edit the month, December 2026')
    fireEvent.click(chip())
    fireEvent.change(screen.getByRole('textbox', { name: 'The month' }), { target: { value: 'January 2027' } })
    key(screen.getByRole('textbox', { name: 'The month' }), 'Enter')
    await settle()
    expect(focused()).toBe(chip())
    expect(chip().getAttribute('aria-label')).toBe('Click to edit the month, January 2027')
  })

  it('moves the focus between Hide and Show the email, which stand in one place', async () => {
    await thePage()
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    expect(focused()).toBe(screen.getByRole('button', { name: 'Show the email' }))
    fireEvent.click(focused())
    expect(focused()).toBe(screen.getByRole('button', { name: 'Hide' }))
  })
})

describe('Bigger box', () => {
  it('fills the window with the letter, takes the focus into it, keeps the keyboard inside, says it is pressed and gives the focus back on Escape', async () => {
    const frames = holdFrames()
    await thePage()
    const bigger = screen.getByRole('button', { name: 'Bigger box' })
    fireEvent.click(bigger)
    const dialog = screen.getByRole('dialog', { name: 'The letter, made bigger' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(within(dialog).getByRole('button', { name: 'Bigger box' })).toBe(bigger)
    expect(bigger.getAttribute('aria-pressed')).toBe('true')
    await frames.run()
    expect(editorOf().isFocused).toBe(true)
    // The keyboard stays inside: Tab from the last control, the last of the bar at the letter's foot since page step 5,
    // goes to the first, "Show the email" in the letter's own top, and Shift and Tab from the first to the last.
    const last = [...dialog.querySelectorAll<HTMLElement>('[data-slot="foot-bar"] button')].at(-1)!
    act(() => last.focus())
    const tab = key(dialog, 'Tab')
    expect(tab).toBe(false)
    expect(within(dialog).getByRole('button', { name: 'Show the email' })).toBe(focused())
    key(dialog, 'Tab', { shiftKey: true })
    expect(focused()).toBe(last)
    key(dialog, 'Escape')
    expect(screen.queryByRole('dialog', { name: 'The letter, made bigger' })).toBeNull()
    await settle()
    expect(focused()).toBe(screen.getByRole('button', { name: 'Bigger box' }))
  })

  it('gives the page back on Escape with the caret in the letter, though the editor marks that key as its own', async () => {
    const frames = holdFrames()
    await thePage()
    fireEvent.click(screen.getByRole('button', { name: 'Bigger box' }))
    await frames.run()
    expect(editorOf().isFocused).toBe(true)
    const letter = document.querySelector('.ProseMirror') as HTMLElement
    // The key as a browser sends it: the editor reads its code, 27, and marks it handled.
    const sent = key(letter, 'Escape', { keyCode: 27 })
    expect(sent).toBe(false)
    expect(screen.queryByRole('dialog', { name: 'The letter, made bigger' })).toBeNull()
    await settle()
    expect(focused()).toBe(screen.getByRole('button', { name: 'Bigger box' }))
  })

  it('brings Bigger box into view, with no second focus, when a second press of it leaves the focus on it, and gives it the focus on Escape from the letter, asking for no scroll', async () => {
    const frames = holdFrames()
    await thePage()
    const size = screen.getByRole('button', { name: 'Bigger box' })
    const asked: unknown[] = []
    const given: Element[] = []
    const had = { into: Element.prototype.scrollIntoView, focus: HTMLElement.prototype.focus }
    const bigger = async () => {
      fireEvent.click(size)
      await frames.run()
      expect(editorOf().isFocused).toBe(true)
    }
    try {
      Element.prototype.scrollIntoView = function into(this: Element, how?: unknown) {
        if (this === size) asked.push(how)
      }
      HTMLElement.prototype.focus = function focus(this: HTMLElement, how?: FocusOptions) {
        if (this === size) given.push(this)
        had.focus.call(this, how)
      }
      // A press: the browser gives the button the focus as the pointer goes down, so it holds it as the letter is made
      // smaller, and a second focus would do nothing.
      await bigger()
      had.focus.call(size)
      fireEvent.click(size)
      await settle()
      expect(screen.queryByRole('dialog', { name: 'The letter, made bigger' })).toBeNull()
      expect(focused()).toBe(size)
      expect(asked).toEqual([{ block: 'nearest', inline: 'nearest' }])
      expect(given).toHaveLength(0)
      // Escape from the letter, which holds the focus: the button is given it, and no scroll is asked for.
      asked.length = 0
      await bigger()
      key(document.querySelector('.ProseMirror') as HTMLElement, 'Escape', { keyCode: 27 })
      await settle()
      expect(focused()).toBe(size)
      expect(given).toEqual([size])
      expect(asked).toHaveLength(0)
      // Where the runtime has no way to bring an element into view, as this one has none of its own, nothing throws.
      given.length = 0
      Element.prototype.scrollIntoView = had.into
      await bigger()
      had.focus.call(size)
      expect(() => fireEvent.click(size)).not.toThrow()
      await settle()
      expect(screen.queryByRole('dialog', { name: 'The letter, made bigger' })).toBeNull()
      expect(focused()).toBe(size)
      expect(given).toHaveLength(0)
    } finally {
      Element.prototype.scrollIntoView = had.into
      HTMLElement.prototype.focus = had.focus
    }
  })
})

describe('the saved line as the letter is made bigger and smaller', () => {
  it('keeps the line\'s two regions in place, so a refusal on it is not read out again at each change of size', async () => {
    onTheDay()
    on('PUT', ISSUE_URL, { status: 409, body: { error: 'x', reason: 'changed', changedBy: 'Player Two', changedAt: '2026-11-13 20:17:00' } })
    await thePage()
    await act(async () => {
      editorOf().chain().focus('end').insertContent('<p>Mine</p>').run()
    })
    await settle(2300)
    const line = () => document.querySelector('[data-slot="saved-line"]') as HTMLElement
    const alert = within(line()).getByRole('alert')
    const status = within(line()).getByRole('status')
    expect(alert.textContent).toBe('Player Two changed this letter at 2:17 PM. Nothing more is saved over their letter. Your words stay here for you to copy.')
    fireEvent.click(screen.getByRole('button', { name: 'Bigger box' }))
    const bigger = screen.getByRole('dialog', { name: 'The letter, made bigger' })
    // The one line, now in the bigger letter's own top, with the very regions it had.
    expect(document.querySelectorAll('[data-slot="saved-line"]')).toHaveLength(1)
    expect(bigger.contains(line())).toBe(true)
    expect(within(line()).getByRole('alert')).toBe(alert)
    expect(within(line()).getByRole('status')).toBe(status)
    fireEvent.click(within(bigger).getByRole('button', { name: 'Bigger box' }))
    await settle()
    expect(screen.queryByRole('dialog', { name: 'The letter, made bigger' })).toBeNull()
    expect(within(line()).getByRole('alert')).toBe(alert)
    expect(within(line()).getByRole('status')).toBe(status)
    expect(alert.textContent).toBe('Player Two changed this letter at 2:17 PM. Nothing more is saved over their letter. Your words stay here for you to copy.')
  })
})

describe('"See the email" and its sheet', () => {
  const sheet = () => screen.getByRole('dialog', { name: 'What members will get' })

  it('opens the sheet with the focus in it, keeps the focus inside by Tab and Shift and Tab, and gives it back on Escape and on Back to writing', async () => {
    await thePage()
    const see = screen.getByRole('button', { name: 'See the email' })
    fireEvent.click(see)
    const dialog = sheet()
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.contains(focused())).toBe(true)
    // The page behind it is hidden from a screen reader while it is open.
    expect(document.querySelector('[data-slot="newsletter-page"]')?.closest('[aria-hidden="true"]')).not.toBeNull()
    // Tab from its last control goes round to its first, and Shift and Tab from its first to its last.
    const back = within(dialog).getByRole('button', { name: 'Back to writing' })
    act(() => back.focus())
    key(back, 'Tab')
    expect(dialog.contains(focused())).toBe(true)
    expect(focused()).not.toBe(back)
    key(focused(), 'Tab', { shiftKey: true })
    expect(focused()).toBe(back)
    key(focused(), 'Escape')
    await settle()
    expect(screen.queryByRole('dialog', { name: 'What members will get' })).toBeNull()
    expect(focused()).toBe(see)
    expect(document.querySelector('[data-slot="newsletter-page"]')?.closest('[aria-hidden="true"]')).toBeNull()
    // Back to writing closes it the same way.
    fireEvent.click(see)
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Back to writing' }))
    await settle()
    expect(screen.queryByRole('dialog', { name: 'What members will get' })).toBeNull()
    expect(focused()).toBe(see)
  })

  it('opens over the letter made bigger from its "Show the email", and Escape closes the sheet alone', async () => {
    await thePage()
    fireEvent.click(screen.getByRole('button', { name: 'Bigger box' }))
    const bigger = screen.getByRole('dialog', { name: 'The letter, made bigger' })
    const show = within(bigger).getByRole('button', { name: 'Show the email' })
    fireEvent.click(show)
    expect(sheet().contains(focused())).toBe(true)
    key(focused(), 'Escape')
    await settle()
    expect(screen.queryByRole('dialog', { name: 'What members will get' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'The letter, made bigger' })).toBe(bigger)
    expect(focused()).toBe(show)
    // Escape from inside the bigger letter itself still gives the page back.
    key(focused(), 'Escape')
    expect(screen.queryByRole('dialog', { name: 'The letter, made bigger' })).toBeNull()
  })

  it('keeps the site\'s root inert while it is open, so no key can take the focus behind it, and lets it go before the focus is given back', async () => {
    // The page in the element the site draws itself in (index.html's root), which the sheet's portal stands outside.
    const root = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'root' }))
    await thePage(root)
    const see = screen.getByRole('button', { name: 'See the email' })
    const inertAsFocused: boolean[] = []
    see.addEventListener('focus', () => inertAsFocused.push(root.hasAttribute('inert')))
    for (const close of ['Escape', 'Back to writing'] as const) {
      fireEvent.click(see)
      const dialog = sheet()
      expect(root.contains(dialog), close).toBe(false)
      expect(root.hasAttribute('inert'), close).toBe(true)
      if (close === 'Escape') key(focused(), 'Escape')
      else fireEvent.click(within(dialog).getByRole('button', { name: 'Back to writing' }))
      await settle()
      expect(screen.queryByRole('dialog', { name: 'What members will get' }), close).toBeNull()
      expect(root.hasAttribute('inert'), close).toBe(false)
      expect(focused(), close).toBe(see)
    }
    // The root was let go before the focus came back to "See the email", each time, so the focus could take it.
    expect(inertAsFocused).toEqual([false, false])
  })

  it('goes round to Back to writing on Shift and Tab from the sheet itself and from the email\'s frame, which leaves the frame for the dialog\'s guard', async () => {
    await thePage()
    fireEvent.click(screen.getByRole('button', { name: 'See the email' }))
    const dialog = sheet()
    const back = within(dialog).getByRole('button', { name: 'Back to writing' })
    // As it opens the focus is on the sheet itself, and Shift and Tab from there goes round to its last control.
    expect(focused()).toBe(dialog)
    expect(key(dialog, 'Tab', { shiftKey: true })).toBe(false)
    expect(focused()).toBe(back)
    // A key pressed in the email's frame is the frame's own, which the page never hears: Shift and Tab there takes the
    // focus out of the frame to the stop before it, which, with the site's root inert, is the dialog's guard at the
    // document's start, and the focus is sent on round to Back to writing. The page hears one of two things, as a
    // browser gives them. A frame the browser's own Tab took the focus into: only the focus landing on the guard.
    const frame = dialog.querySelector<HTMLIFrameElement>('iframe[data-shown]')!
    const guard = document.body.firstElementChild as HTMLElement
    expect(guard.hasAttribute('data-radix-focus-guard')).toBe(true)
    act(() => frame.focus())
    act(() => {
      guard.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    })
    expect(focused()).toBe(back)
    // A frame the dialog put the focus in, as Tab goes round from Back to writing: the focus leaving it for the guard,
    // which the dialog's trap would answer by holding the focus in the frame.
    expect(key(back, 'Tab')).toBe(false)
    expect(focused()).toBe(frame)
    act(() => {
      frame.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: guard }))
    })
    expect(focused()).toBe(back)
    // Escape still closes the sheet.
    key(focused(), 'Escape')
    await settle()
    expect(screen.queryByRole('dialog', { name: 'What members will get' })).toBeNull()
  })
})

describe('the question before their letter takes the place of the person\'s words', () => {
  it('asks once, with the focus inside, gives it back on Escape, and shows their letter in the letter\'s place when asked to', async () => {
    on('PUT', ISSUE_URL, { status: 409, body: { error: 'x', reason: 'changed', changedBy: 'Player Two', changedAt: '2026-11-13 20:17:00' } })
    await thePage()
    await act(async () => {
      editorOf().chain().focus('end').insertContent('<p>Mine</p>').run()
    })
    await settle(2300)
    const show = await screen.findByRole('button', { name: 'Show their letter' })
    fireEvent.click(show)
    const ask = screen.getByRole('dialog', { name: 'Show their letter?' })
    expect(ask.contains(focused())).toBe(true)
    key(focused(), 'Escape')
    await settle()
    expect(screen.queryByRole('dialog', { name: 'Show their letter?' })).toBeNull()
    expect(focused()).toBe(screen.getByRole('button', { name: 'Show their letter' }))
    expect(editorOf().getHTML()).toContain('<p>Mine</p>')
    // Asked again, and answered yes: their letter is read and takes the place of the person's words, the caret in it.
    on('GET', ISSUE_URL, { status: 200, body: letter('<h2>Sample heading three</h2><p>Theirs</p>', 9) })
    fireEvent.click(screen.getByRole('button', { name: 'Show their letter' }))
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Show their letter?' })).getByRole('button', { name: 'Show their letter' }))
    })
    await settle(100)
    expect(editorOf().getHTML()).toBe('<h2>Sample heading three</h2><p>Theirs</p>')
    await waitFor(() => expect(editorOf().isFocused).toBe(true))
    expect(puts).toHaveLength(1)
  })

  it('says at once, in the refusal\'s own region, that their letter could not be read, with the focus back on Show their letter', async () => {
    onTheDay()
    on('PUT', ISSUE_URL, { status: 409, body: { error: 'x', reason: 'changed', changedBy: 'Player Two', changedAt: '2026-11-13 20:17:00' } })
    on('GET', ISSUE_URL, { status: 200, body: letter() }, { status: 500, body: { error: 'Something went wrong' } })
    await thePage()
    await act(async () => {
      editorOf().chain().focus('end').insertContent('<p>Mine</p>').run()
    })
    await settle(2300)
    const savedLine = () => document.querySelector('[data-slot="saved-line"]') as HTMLElement
    const alert = within(savedLine()).getByRole('alert')
    expect(alert.textContent).toBe('Player Two changed this letter at 2:17 PM. Nothing more is saved over their letter. Your words stay here for you to copy.')
    fireEvent.click(await screen.findByRole('button', { name: 'Show their letter' }))
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Show their letter?' })).getByRole('button', { name: 'Show their letter' }))
    })
    await settle(100)
    expect(within(savedLine()).getByRole('alert')).toBe(alert)
    expect(alert.textContent).toBe(
      'Player Two changed this letter at 2:17 PM. Nothing more is saved over their letter. Your words stay here for you to copy. Their letter could not be read. Press "Show their letter" to try again.',
    )
    expect(focused()).toBe(screen.getByRole('button', { name: 'Show their letter' }))
    expect(editorOf().getHTML()).toContain('<p>Mine</p>')
  })

  it('gives the focus to the letter once Try again after "The letter could not be read" has read it, never to the page\'s body', async () => {
    const frames = holdFrames()
    on('GET', ISSUE_URL, { status: 500, body: { error: 'Something went wrong' } }, { status: 200, body: letter() })
    await act(async () => {
      render(
        <AuthContext.Provider value={ADMIN}>
          <MemoryRouter initialEntries={['/admin/newsletter']}>
            <App />
          </MemoryRouter>
        </AuthContext.Provider>,
      )
    })
    const again = await screen.findByRole('button', { name: 'Try again' }, { timeout: 10_000 })
    expect(screen.getByRole('alert').textContent).toContain('The letter could not be read.')
    act(() => again.focus())
    key(again, 'Enter')
    fireEvent.click(again)
    expect(focused()).not.toBe(document.body)
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    await settle(100)
    await frames.run()
    expect(focused()).not.toBe(document.body)
    expect(screen.getByRole('textbox', { name: 'The letter' }).contains(focused())).toBe(true)
  })

  it('gives the focus back to the letter, its caret where it was, when Try again on the saved line is pressed by keyboard', async () => {
    on('PUT', ISSUE_URL, { status: 500, body: { error: 'Something went wrong' } }, { status: 200, body: { id: 'sample-letter-1', version: 4, savedAt: '2026-11-13 21:00:00', bodyHtml: null } })
    await thePage()
    await act(async () => {
      editorOf().chain().focus('end').insertContent('<p>Mine</p>').run()
    })
    await settle(2300)
    const savedLine = () => document.querySelector('[data-slot="saved-line"]') as HTMLElement
    expect(within(savedLine()).getByRole('alert').textContent).toBe('Could not save')
    const caret = editorOf().state.selection.from
    const again = within(savedLine()).getByRole('button', { name: 'Try again' })
    act(() => again.focus())
    key(again, 'Enter')
    fireEvent.click(again)
    await settle(100)
    expect(focused()).not.toBe(document.body)
    expect(screen.getByRole('textbox', { name: 'The letter' }).contains(focused())).toBe(true)
    expect(editorOf().state.selection.from).toBe(caret)
  })

  it('keeps the caret where it was on Try again, even where the browser puts it at the letter\'s start as the letter takes the focus', async () => {
    on('PUT', ISSUE_URL, { status: 500, body: { error: 'Something went wrong' } }, { status: 200, body: { id: 'sample-letter-1', version: 4, savedAt: '2026-11-13 21:00:00', bodyHtml: null } })
    await thePage()
    await act(async () => {
      editorOf().chain().focus('end').insertContent('<p>Mine</p>').run()
    })
    await settle(2300)
    const savedLine = () => document.querySelector('[data-slot="saved-line"]') as HTMLElement
    const caret = editorOf().state.selection.from
    expect(caret).toBeGreaterThan(1)
    // A browser that, as a box that can be typed in takes the focus, puts the caret at its start and says so a moment
    // later; on a loaded machine the editor reads that more than 200 milliseconds after the focus, past its own guard
    // against just this, and takes the caret at the start for the person's own. The clock is moved on as the focus is
    // taken, for the next 50 milliseconds alone. Before the page gave the focus back through the editor, a plain focus
    // of the letter's element, this read the caret as 1 every time, as one loaded run in twenty did.
    const box = screen.getByRole('textbox', { name: 'The letter' })
    const plainFocus = HTMLElement.prototype.focus
    const realNow = Date.now.bind(Date)
    const atStart = vi.spyOn(box, 'focus').mockImplementation(function (this: HTMLElement, options?: FocusOptions) {
      plainFocus.call(this, options)
      const clock = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 300)
      setTimeout(() => clock.mockRestore(), 50)
      document.getSelection()?.collapse(this, 0)
      // As a browser does, the word that the caret moved comes as a task of its own, never inside the focus itself.
      setTimeout(() => document.dispatchEvent(new Event('selectionchange')), 0)
    })
    const again = within(savedLine()).getByRole('button', { name: 'Try again' })
    act(() => again.focus())
    key(again, 'Enter')
    fireEvent.click(again)
    await settle(100)
    expect(atStart).toHaveBeenCalled()
    expect(box.contains(focused())).toBe(true)
    expect(editorOf().state.selection.from).toBe(caret)
    atStart.mockRestore()
  })

  it('closes alone on Escape while the letter fills the window, which stays, and gives the focus back to its button there', async () => {
    on('PUT', ISSUE_URL, { status: 409, body: { error: 'x', reason: 'changed', changedBy: 'Player Two', changedAt: '2026-11-13 20:17:00' } })
    await thePage()
    fireEvent.click(screen.getByRole('button', { name: 'Bigger box' }))
    const bigger = screen.getByRole('dialog', { name: 'The letter, made bigger' })
    await act(async () => {
      editorOf().chain().focus('end').insertContent('<p>Mine</p>').run()
    })
    await settle(2300)
    // The saved line is in the bigger letter's own top while it fills the window.
    const show = await within(bigger).findByRole('button', { name: 'Show their letter' })
    fireEvent.click(show)
    const ask = screen.getByRole('dialog', { name: 'Show their letter?' })
    expect(ask.contains(focused())).toBe(true)
    key(focused(), 'Escape')
    await settle()
    expect(screen.queryByRole('dialog', { name: 'Show their letter?' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'The letter, made bigger' })).toBe(bigger)
    expect(within(bigger).getByRole('button', { name: 'Bigger box' })).toBeTruthy()
    expect(focused()).toBe(within(bigger).getByRole('button', { name: 'Show their letter' }))
    expect(editorOf().getHTML()).toContain('<p>Mine</p>')
    // Escape from inside the bigger letter itself still gives the page back.
    key(focused(), 'Escape')
    expect(screen.queryByRole('dialog', { name: 'The letter, made bigger' })).toBeNull()
    await settle()
    expect(focused()).toBe(screen.getByRole('button', { name: 'Bigger box' }))
  })
})

describe('the controls a keyboard moves', () => {
  it('makes the tools one stop, the arrow keys moving among them, each a button with its name', async () => {
    await thePage()
    const toolbar = screen.getByRole('toolbar', { name: 'Writing tools' })
    const tools = within(toolbar).getAllByRole('button')
    expect(tools.map((t) => t.textContent)).toEqual(['Formatting', 'Add an event, line or picture', 'Bigger box', 'Bold', 'Italic', 'Heading', 'List', 'Link', 'Undo'])
    expect(tools.filter((t) => t.tabIndex === 0)).toHaveLength(1)
    act(() => tools[0].focus())
    key(tools[0], 'ArrowRight')
    expect(focused()).toBe(tools[1])
    key(tools[1], 'End')
    expect(focused()).toBe(tools[8])
    key(tools[8], 'ArrowRight')
    expect(focused()).toBe(tools[0])
    key(tools[0], 'ArrowLeft')
    expect(focused()).toBe(tools[8])
    expect(tools.filter((t) => t.tabIndex === 0)).toEqual([tools[8]])
  })

  it('says by aria-pressed when a tool is on, and Heading\'s three forms in words, a smaller heading only under a main one', async () => {
    await thePage()
    const heading = screen.getByRole('button', { name: 'Heading' })
    const bold = screen.getByRole('button', { name: 'Bold' })
    const said = () => document.querySelector('[role="toolbar"] [role="status"]')?.textContent
    // The caret in the second part's words: plain words, then a main heading, then a smaller one, then plain words.
    await act(async () => {
      editorOf().commands.setTextSelection(editorOf().state.doc.content.size - 3)
    })
    expect(heading.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(heading)
    expect(said()).toBe('Main heading')
    expect(heading.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(heading)
    expect(said()).toBe('Smaller heading')
    expect(editorOf().getHTML()).toContain('<h3>Sample words two</h3>')
    fireEvent.click(heading)
    expect(said()).toBe('No heading')
    expect(heading.getAttribute('aria-pressed')).toBe('false')
    // The letter's first heading is never offered as a smaller one: the server refuses a letter that starts with one.
    await act(async () => {
      editorOf().commands.setTextSelection(3)
    })
    fireEvent.click(heading)
    expect(said()).toBe('No heading')
    expect(editorOf().getHTML().startsWith('<p>Sample heading one</p>')).toBe(true)
    await act(async () => {
      editorOf().chain().selectAll().run()
    })
    fireEvent.click(bold)
    expect(bold.getAttribute('aria-pressed')).toBe('true')
  })

  it('brings the caret into view inside the letter\'s box when the keyboard gives the letter the focus, and leaves it where a press put it', async () => {
    await thePage()
    const scrolled: Array<{ inBox: boolean; hidden: string | null }> = []
    const had = Element.prototype.scrollIntoView
    const root = (document.querySelector('[data-slot="letter-sheet"]') as HTMLElement).parentElement
    Element.prototype.scrollIntoView = function scrolledInto(this: Element) {
      // In this runtime the browser's selection stands at the letter's start as the letter takes the focus, so the
      // editor puts its own back and scrolls to it, and so asks for the room kept for the bar too, which a browser's
      // Tab does not: that mark stands in the editor's root, outside the letter's box, and is the next case's.
      if (this.parentElement === root) return
      scrolled.push({ inBox: this.parentElement?.getAttribute('data-slot') === 'letter-sheet', hidden: this.getAttribute('aria-hidden') })
    }
    try {
      const letter = document.querySelector('.ProseMirror') as HTMLElement
      // The keyboard's focus: the browser shows the letter's top, and the caret is brought into view after it.
      await act(async () => {
        letter.focus()
        await new Promise((resolve) => requestAnimationFrame(resolve))
      })
      expect(scrolled).toEqual([{ inBox: true, hidden: 'true' }])
      // Nothing of it is left in the letter's box.
      expect(document.querySelectorAll('[data-slot="letter-sheet"] > span[aria-hidden="true"]')).toHaveLength(0)
      // A press puts the caret where it pressed, and nothing scrolls.
      act(() => letter.blur())
      fireEvent.pointerDown(letter)
      await act(async () => {
        letter.focus()
        await new Promise((resolve) => requestAnimationFrame(resolve))
      })
      expect(scrolled).toHaveLength(1)
    } finally {
      Element.prototype.scrollIntoView = had
    }
  })

  it('keeps the line being typed clear of the bar: after the editor\'s own scroll, a mark at the caret with the letter\'s room below it and none above is brought into view from outside the letter\'s box, and taken away', async () => {
    await thePage()
    const asked: Array<{ inRoot: boolean; top: string; bottom: string; hidden: string | null; how: unknown }> = []
    const had = Element.prototype.scrollIntoView
    const root = (document.querySelector('[data-slot="letter-sheet"]') as HTMLElement).parentElement as HTMLElement
    const into = function into(this: Element, how?: unknown) {
      const style = (this as HTMLElement).style
      asked.push({ inRoot: this.parentElement === root, top: style.scrollMarginTop, bottom: style.scrollMarginBottom, hidden: this.getAttribute('aria-hidden'), how })
    }
    // The room the page keeps round the letter on a phone, the width this runtime is taken for, which its stylesheet
    // gives in a browser.
    const room = document.createElement('style')
    room.textContent = '.ProseMirror { scroll-margin-top: 96px; scroll-margin-bottom: 144px }'
    document.head.appendChild(room)
    const type = (words: string) => editorOf().view.dispatch(editorOf().state.tr.insertText(words).scrollIntoView())
    const left = () => root.querySelectorAll(':scope > span[aria-hidden="true"]')
    try {
      // A press puts the caret in the letter, so the focus itself brings nothing into view.
      const letter = document.querySelector('.ProseMirror') as HTMLElement
      fireEvent.pointerDown(letter)
      act(() => letter.focus())
      Element.prototype.scrollIntoView = into
      await act(async () => {
        type(' and more words')
        await Promise.resolve()
      })
      expect(asked).toEqual([{ inRoot: true, top: '0px', bottom: '144px', hidden: 'true', how: { block: 'nearest', inline: 'nearest' } }])
      expect(left()).toHaveLength(0)
      // Where the runtime has no way to bring an element into view, nothing throws and nothing is left.
      Element.prototype.scrollIntoView = undefined as unknown as Element['scrollIntoView']
      await act(async () => {
        type(' and the next')
        await Promise.resolve()
      })
      expect(left()).toHaveLength(0)
      // With the editor taken off the page before its turn comes, nothing is asked and nothing throws.
      Element.prototype.scrollIntoView = into
      act(() => {
        type(' and the last')
        cleanup()
      })
      await act(async () => Promise.resolve())
      expect(asked).toHaveLength(1)
      expect(document.querySelectorAll('span[aria-hidden="true"][style*="scroll-margin"]')).toHaveLength(0)
    } finally {
      Element.prototype.scrollIntoView = had
      room.remove()
    }
  })

})

describe('Formatting and Bigger box', () => {
  const tool = (name: string) => screen.queryByRole('button', { name })

  it('keeps the six tools behind Formatting, closed at first, opened and closed by it and remembered on this device', async () => {
    window.localStorage.removeItem('lca.newsletter.formatting')
    await thePage()
    const formatting = screen.getByRole('button', { name: 'Formatting' })
    expect(formatting.getAttribute('aria-expanded')).toBe('false')
    expect(formatting.getAttribute('aria-controls')).toBeNull()
    expect(formatting.className).toContain('h-11')
    for (const name of ['Bold', 'Italic', 'Heading', 'List', 'Link', 'Undo']) expect(tool(name)).toBeNull()
    fireEvent.click(formatting)
    expect(formatting.getAttribute('aria-expanded')).toBe('true')
    const group = screen.getByRole('group', { name: 'Formatting' })
    expect(formatting.getAttribute('aria-controls')).toBe(group.id)
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Bold', 'Italic', 'Heading', 'List', 'Link', 'Undo'])
    expect(window.localStorage.getItem('lca.newsletter.formatting')).toBe('open')
    // The link's field goes with the tools.
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    expect(screen.getByRole('textbox', { name: 'Link address' })).toBeTruthy()
    fireEvent.click(formatting)
    expect(screen.queryByRole('group', { name: 'Formatting' })).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Link address' })).toBeNull()
    expect(window.localStorage.getItem('lca.newsletter.formatting')).toBe('closed')
    // Opened again on this device's next visit.
    fireEvent.click(formatting)
    cleanup()
    await thePage()
    expect(screen.getByRole('button', { name: 'Formatting' }).getAttribute('aria-expanded')).toBe('true')
    expect(tool('Bold')).toBeTruthy()
  })

  it('keeps the keys for bold and italic at work while the tools are closed', async () => {
    window.localStorage.removeItem('lca.newsletter.formatting')
    await thePage()
    expect(tool('Bold')).toBeNull()
    const letter = document.querySelector('.ProseMirror') as HTMLElement
    await act(async () => {
      editorOf().chain().focus().setTextSelection({ from: 21, to: 27 }).run()
    })
    await act(async () => {
      fireEvent.keyDown(letter, { key: 'b', code: 'KeyB', ctrlKey: true })
    })
    expect(editorOf().getHTML()).toContain('<strong>Sample</strong>')
    await act(async () => {
      fireEvent.keyDown(letter, { key: 'i', code: 'KeyI', ctrlKey: true })
    })
    expect(editorOf().isActive('italic')).toBe(true)
    expect(editorOf().isActive('bold')).toBe(true)
  })

  it('works the same where this device keeps nothing: closed at first, and opened and closed by its button', async () => {
    const had = { get: Storage.prototype.getItem, set: Storage.prototype.setItem }
    // Help's own memory is left alone; only the tools' throws, as a private window's storage can.
    Storage.prototype.getItem = function getItem(this: Storage, name: string) {
      if (name === 'lca.newsletter.formatting') throw new Error('No storage here')
      return had.get.call(this, name)
    }
    Storage.prototype.setItem = function setItem(this: Storage, name: string, value: string) {
      if (name === 'lca.newsletter.formatting') throw new Error('No storage here')
      return had.set.call(this, name, value)
    }
    try {
      await thePage()
      const formatting = screen.getByRole('button', { name: 'Formatting' })
      expect(formatting.getAttribute('aria-expanded')).toBe('false')
      expect(() => fireEvent.click(formatting)).not.toThrow()
      expect(formatting.getAttribute('aria-expanded')).toBe('true')
      expect(tool('Bold')).toBeTruthy()
      fireEvent.click(formatting)
      expect(tool('Bold')).toBeNull()
    } finally {
      Storage.prototype.getItem = had.get
      Storage.prototype.setItem = had.set
    }
  })

  it('gives the row\'s one stop back to Formatting when the tool last reached is put away', async () => {
    await thePage()
    const bold = screen.getByRole('button', { name: 'Bold' })
    act(() => bold.focus())
    expect(bold.tabIndex).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Formatting' }))
    const toolbar = screen.getByRole('toolbar', { name: 'Writing tools' })
    expect(within(toolbar).getAllByRole('button').filter((b) => b.tabIndex === 0)).toEqual([screen.getByRole('button', { name: 'Formatting' })])
  })

  it('puts Bigger box after the Add menu, says by aria-pressed whether the letter fills the window, and draws nothing under the letter', async () => {
    await thePage()
    const toolbar = screen.getByRole('toolbar', { name: 'Writing tools' })
    const names = within(toolbar).getAllByRole('button').map((b) => b.textContent)
    expect(names.indexOf('Bigger box')).toBe(names.indexOf('Add an event, line or picture') + 1)
    const size = screen.getByRole('button', { name: 'Bigger box' })
    expect(size.className).toContain('h-11')
    expect(size.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(size)
    expect(screen.getByRole('dialog', { name: 'The letter, made bigger' })).toBeTruthy()
    expect(size.getAttribute('aria-pressed')).toBe('true')
    expect(size.textContent).toBe('Bigger box')
    fireEvent.click(size)
    await settle()
    expect(screen.queryByRole('dialog', { name: 'The letter, made bigger' })).toBeNull()
    expect(size.getAttribute('aria-pressed')).toBe('false')
    // The grip and its row are gone: the letter's box is the last thing of the editor.
    expect(screen.queryByRole('separator')).toBeNull()
    expect(screen.queryByText('Pull to make taller')).toBeNull()
  })
})
