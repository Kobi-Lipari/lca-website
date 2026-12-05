// @vitest-environment jsdom
//
// Five mends to the newsletter's own page, each held here on its own:
// - the letter's first height keeps one line's room above the bar at the
//   foot, so the bar's status line, or the head's line about a sign-in that
//   ended, taking that line covers nothing of the letter's foot;
// - the older buttons that draw no edge (Help, both "See the email" and
//   "Add the link") have one in forced colors alone, of the system's color
//   for a button, and none in either look elsewhere;
// - the phone's "See the email" is never narrower than its longest word, so
//   at a raised text size it takes a row of its own rather than letting its
//   words run past it, and stays at least 50 pixels tall;
// - a paste in the letter is an Undo step of its own, the letters typed just
//   before or after it kept out of it;
// - Back within the site, and Log out, ask before words not saved are lost,
//   and a person who stays keeps the page, its address and their words; the
//   browser's own question as the page goes stands while words wait to be
//   saved and after a save failed.
// The editor's library measures text through browser APIs jsdom lacks; they
// are given stand-ins here, in this file only. Every name, word and number
// here is made up.
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { BrowserRouter, Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Editor } from '@tiptap/react'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }) } },
}))

const { LetterEditor } = await import('@/areas/admin/newsletter/LetterEditor')
const { NewsletterHead } = await import('@/areas/admin/newsletter/NewsletterHead')
const { FootBar } = await import('@/areas/admin/newsletter/FootBar')
const { useIssue, SAVE_PAUSE_MS } = await import('@/areas/admin/newsletter/useIssue')
const { MyLcaMenu } = await import('@/components/layout/MyLcaMenu')
const { AuthContext } = await import('@/contexts/auth-context')
const { holdLeaveQuestion, mayLeavePage } = await import('@/lib/leaveGuard')

type Issue = ReturnType<typeof useIssue>

const saved = {
  rangeRects: Range.prototype.getClientRects,
  rangeBox: Range.prototype.getBoundingClientRect,
  elementFromPoint: document.elementFromPoint,
  height: window.innerHeight,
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
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: saved.height })
  try {
    window.localStorage.clear()
  } catch {
    // Nothing kept.
  }
})

const BODY = '<h2>Sample heading one</h2><p>Sample words</p>'

/** The letter's editor alone, as the page draws it, and its editor once it is ready. */
async function theLetter(initialHtml = BODY): Promise<Editor> {
  let ready = false
  await act(async () => {
    render(
      <LetterEditor initialHtml={initialHtml} month="December 2026" onMonthChange={() => {}} onChange={() => {}} bigger={false} onBiggerChange={() => {}} onReady={() => {
        ready = true
      }} />,
    )
  })
  await waitFor(() => expect(ready).toBe(true))
  return (document.querySelector('.ProseMirror') as HTMLElement & { editor: Editor }).editor
}

const classesOf = (element: Element) => (element.getAttribute('class') ?? '').split(/\s+/)

describe('one line\'s room above the bar', () => {
  const tall = (height: number) => Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height })
  const sheet = () => document.querySelector('[data-slot="letter-sheet"]') as HTMLElement

  it('keeps 31 pixels more than the bar and its room below the letter at first, so a status line takes it and covers nothing', async () => {
    tall(1000)
    await theLetter()
    // 1000 tall, less the 376 the head, the fields, the tools and the bar with its room hold, and the line's 31.
    expect(sheet().style.height).toBe('593px')
  })

  it('keeps the same line with the formatting tools open on their own row', async () => {
    tall(1000)
    window.localStorage.setItem('lca.newsletter.formatting', 'open')
    await theLetter()
    expect(sheet().style.height).toBe('541px')
  })

  it('still gives the letter at least 320 pixels on a short window', async () => {
    tall(600)
    await theLetter()
    expect(sheet().style.height).toBe('320px')
  })
})

describe('edges in forced colors', () => {
  const FORCED = ['forced-colors:border', 'forced-colors:border-[ButtonText]']

  it('frames Help and the tablet\'s "See the email" in forced colors alone', () => {
    render(
      <MemoryRouter>
        <NewsletterHead month="December 2026" state="draft" onHelp={() => {}} onSeeEmail={() => {}} />
      </MemoryRouter>,
    )
    const help = screen.getByRole('button', { name: 'Help' })
    const see = screen.getByRole('button', { name: 'See the email' })
    for (const [name, button] of [['Help', help], ['See the email', see]] as const) {
      expect(classesOf(button), name).toEqual(expect.arrayContaining(FORCED))
    }
    // No edge of its own in either look: the navy button has none at all, and Help has its one under 1024 pixels only.
    expect(classesOf(see).filter((c) => /^border(-|$)/.test(c))).toEqual([])
    expect(classesOf(help).filter((c) => /^border(-|$)/.test(c))).toEqual([])
    expect(classesOf(help)).toEqual(expect.arrayContaining(['max-lg:border', 'max-lg:border-border']))
  })

  it('frames "Add the link" and "Change the link" in forced colors alone', async () => {
    window.localStorage.setItem('lca.newsletter.formatting', 'open')
    const editor = await theLetter('<p>Sample words <a href="https://example.org/sample">sample link</a></p>')
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    const add = screen.getByRole('button', { name: 'Add the link' })
    expect(classesOf(add)).toEqual(expect.arrayContaining(FORCED))
    expect(classesOf(add).filter((c) => /^border(-|$)/.test(c))).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    // The caret in the link: the same button reads "Change the link".
    act(() => {
      editor.commands.setTextSelection(editor.state.doc.content.size - 4)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    expect(classesOf(screen.getByRole('button', { name: 'Change the link' }))).toEqual(expect.arrayContaining(FORCED))
  })
})

/** The phone's bar alone, as the page draws it with the page's own Send switched off. */
function phoneBar() {
  render(
    <FootBar
      phone
      bigger={false}
      count={155}
      onSeeEmail={() => {}}
      sheetOpen={false}
      onPick={() => {}}
      chooserOpen={false}
      cue={false}
      carry={{ hold: () => () => {}, find: () => null }}
      onTest={() => {}}
      testing={false}
      onSendNotYet={() => {}}
      said={null}
    />,
  )
  return screen.getByRole('button', { name: 'See the email' })
}

describe('the phone\'s "See the email"', () => {
  it('is never narrower than its longest word, so raised text takes it to a row of its own, at least 50 pixels tall', () => {
    const see = phoneBar()
    const classes = classesOf(see)
    expect(classes).toContain('min-w-min')
    expect(classes).not.toContain('min-w-0')
    expect(classes).toEqual(expect.arrayContaining(['flex-1', 'min-h-[50px]', '@max-[18rem]:basis-full']))
  })

  it('keeps its border of no color, which forced colors draw in the system\'s color for a button', () => {
    expect(classesOf(phoneBar())).toEqual(expect.arrayContaining(['border', 'border-transparent', 'forced-colors:border-[ButtonText]']))
  })
})

describe('a paste is an Undo step of its own', () => {
  /** Types words one letter at a time at the caret, as a person types. */
  const type = (editor: Editor, words: string) => {
    for (const letter of words) act(() => editor.view.dispatch(editor.state.tr.insertText(letter)))
  }
  /** Pastes words at the caret through the editor's own paste, as the browser hands it a paste. */
  const paste = async (editor: Editor, words: string) => {
    fireEvent.paste(editor.view.dom, { clipboardData: { getData: (kind: string) => (kind === 'text/plain' ? words : '') } })
    await act(async () => {})
  }
  const atTheEnd = (editor: Editor) => act(() => {
    editor.commands.setTextSelection(editor.state.doc.content.size - 1)
  })
  const undo = () => act(() => {
    document.querySelector<HTMLElement & { editor: Editor }>('.ProseMirror')?.editor.commands.undo()
  })
  const words = (editor: Editor) => editor.getHTML()

  it('takes away the paste alone, then the letters typed before it', async () => {
    const editor = await theLetter()
    atTheEnd(editor)
    type(editor, ' one')
    await paste(editor, ' pasted line')
    expect(words(editor)).toBe('<h2>Sample heading one</h2><p>Sample words one pasted line</p>')
    undo()
    expect(words(editor)).toBe('<h2>Sample heading one</h2><p>Sample words one</p>')
    undo()
    expect(words(editor)).toBe(BODY)
  })

  it('keeps the letters typed after a paste out of it, so Undo takes them first and the paste next', async () => {
    const editor = await theLetter()
    atTheEnd(editor)
    await paste(editor, ' pasted line')
    type(editor, ' two')
    expect(words(editor)).toBe('<h2>Sample heading one</h2><p>Sample words pasted line two</p>')
    undo()
    expect(words(editor)).toBe('<h2>Sample heading one</h2><p>Sample words pasted line</p>')
    undo()
    expect(words(editor)).toBe(BODY)
  })

  it('keeps letters typed one after another in one step, as before', async () => {
    const editor = await theLetter()
    atTheEnd(editor)
    type(editor, ' one two')
    undo()
    expect(words(editor)).toBe(BODY)
  })
})

describe('asking before words not saved are lost by Back or Log out', () => {
  const ISSUE_URL = '/api/admin/mail/newsletter/issue'
  const LATEST = 'Leave this page? Your latest words may not be saved.'
  const LETTER = {
    issue: { id: 'sample-letter-1', version: 3, monthLabel: 'December 2026', subject: 'LCA Newsletter · December 2026', preheader: '', bodyHtml: BODY, createdAt: '2026-11-13 15:00:00', updatedAt: '2026-11-13 20:15:00' },
    state: 'draft', lastSavedBy: 'Player Two', lastSavedAt: '2026-11-13 20:15:00',
  }
  const edited = { monthLabel: 'December 2026', subject: 'LCA Newsletter · December 2026', preheader: '', bodyHtml: `${BODY}<p>Sample more</p>` }
  let issue: Issue | null = null

  beforeEach(() => {
    issue = null
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url === ISSUE_URL && (init?.method ?? 'GET') === 'GET') return new Response(JSON.stringify(LETTER), { status: 200 })
      return new Response(JSON.stringify({ error: 'Something went wrong' }), { status: 500 })
    }))
  })
  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  function Desk() {
    issue = useIssue(true)
    return <p>Newsletter stand-in</p>
  }

  /** The site's own router over the browser's history: Admin, then the newsletter's page by its link, ready. */
  async function onThePage() {
    window.history.replaceState(null, '', '/admin')
    render(
      <BrowserRouter>
        <Routes>
          <Route path="/admin" element={<><p>Admin stand-in</p><Link to="/admin/newsletter">Newsletter</Link></>} />
          <Route path="/admin/newsletter" element={<Desk />} />
        </Routes>
      </BrowserRouter>,
    )
    fireEvent.click(screen.getByRole('link', { name: 'Newsletter' }))
    await waitFor(() => expect(issue?.status).toBe('ready'))
    expect(window.location.pathname).toBe('/admin/newsletter')
  }
  /** The browser's Back, and the moves that follow it, let run. */
  const back = async () => {
    await act(async () => {
      window.history.back()
      await new Promise((resolve) => setTimeout(resolve, 30))
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
    })
  }

  it('asks before Back leaves words not saved, and keeps the page, its address and the words for a person who stays', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await onThePage()
    act(() => issue?.edit(edited))
    await back()
    expect(ask).toHaveBeenCalledTimes(1)
    expect(ask).toHaveBeenCalledWith(LATEST)
    expect(screen.getByText('Newsletter stand-in')).toBeTruthy()
    expect(screen.queryByText('Admin stand-in')).toBeNull()
    expect(window.location.pathname).toBe('/admin/newsletter')
    // The way back to the page asked nothing more; Back once more asks again, and a person who goes is let go.
    ask.mockReturnValue(true)
    await back()
    expect(ask).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Admin stand-in')).toBeTruthy()
    expect(window.location.pathname).toBe('/admin')
  })

  it('asks nothing on Back once the words are saved', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await onThePage()
    await back()
    expect(ask).not.toHaveBeenCalled()
    expect(screen.getByText('Admin stand-in')).toBeTruthy()
  })

  it('has the browser ask its own question while words wait to be saved and after a save failed', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      const leaving = () => {
        const event = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(event)
        return event.defaultPrevented
      }
      const view = renderHook(() => useIssue(true))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0)
      })
      expect(view.result.current.status).toBe('ready')
      expect(leaving()).toBe(false)
      act(() => view.result.current.edit(edited))
      expect(leaving()).toBe(true)
      // The stand-in answers every save with a 500: "Could not save", and the question stays.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(SAVE_PAUSE_MS)
      })
      expect(view.result.current.line).toEqual({ kind: 'failed' })
      expect(leaving()).toBe(true)
      view.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('holds the question for Log out only while words are not saved, and lets it go with the page', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await onThePage()
    expect(mayLeavePage()).toBe(true)
    expect(ask).not.toHaveBeenCalled()
    act(() => issue?.edit(edited))
    expect(mayLeavePage()).toBe(false)
    expect(ask).toHaveBeenCalledWith(LATEST)
    ask.mockReturnValue(true)
    expect(mayLeavePage()).toBe(true)
    cleanup()
    ask.mockClear()
    expect(mayLeavePage()).toBe(true)
    expect(ask).not.toHaveBeenCalled()
  })
})

describe('Log out in the My LCA menu', () => {
  function signedIn(signOut: () => Promise<void>): AuthContextValue {
    return {
      user: { id: 'fx-m-leave' } as User,
      session: null,
      member: { id: 'fx-m-leave', membership_status: 'active', membership_expiry: '2027-06-30' },
      role: 'lca_admin',
      seats: [],
      managedClubs: [],
      isBoardMember: false,
      assuranceLevel: 'aal2',
      mfaRequired: false,
      directedTournaments: [],
      directedTournamentIds: [],
      loading: false,
      memberLoading: false,
      signOut,
    } as unknown as AuthContextValue
  }
  const logOut = () => {
    fireEvent.click(screen.getByRole('button', { name: 'My LCA' }))
    const panel = document.querySelector('[data-slot="my-lca-menu"]') as HTMLElement
    fireEvent.click(within(panel).getByRole('button', { name: 'Log out' }))
  }

  it('signs nobody out while the page\'s question is answered by staying, and signs out once it lets the person go', async () => {
    const signOut = vi.fn(async () => {})
    render(
      <MemoryRouter>
        <AuthContext.Provider value={signedIn(signOut)}>
          <MyLcaMenu buttonClassName="" />
        </AuthContext.Provider>
      </MemoryRouter>,
    )
    const letGo = holdLeaveQuestion(() => false)
    try {
      logOut()
      await act(async () => {})
      expect(signOut).not.toHaveBeenCalled()
      // The menu stays open for a person who stays.
      expect(document.querySelector('[data-slot="my-lca-menu"]')).not.toBeNull()
    } finally {
      letGo()
    }
    fireEvent.click(within(document.querySelector('[data-slot="my-lca-menu"]') as HTMLElement).getByRole('button', { name: 'Log out' }))
    await act(async () => {})
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('leaves a newer question in place when an older one is let go', () => {
    const first = holdLeaveQuestion(() => false)
    const second = holdLeaveQuestion(() => false)
    first()
    expect(mayLeavePage()).toBe(false)
    second()
    expect(mayLeavePage()).toBe(true)
  })
})
