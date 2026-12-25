// @vitest-environment jsdom
//
// Sending the newsletter later on its own page (ws16-sending-next.md, Part 1; decisions 51, 56, 88 and 91), with
// mailLater on: "Schedule it" in the Send's question, the page once a letter holds a time, the three choices of its
// button, the last 10 minutes, a letter held or not sent yet, the chooser, the phone's sheet, the media manager's view
// of typed addresses, Help's part on it and the activity log's words. The whole App is drawn with the server answered
// by a stand-in for fetch, as test/unit/admin-newsletter-send.test.tsx draws it; every word and name here is made up.
// The editor's library measures text through browser APIs jsdom lacks; they are given stand-ins here, in this file only.
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { sendAtWords, toSendAt } from '@domain/mail/sendLater'
import { useIssue } from '@/areas/admin/newsletter/useIssue'
import {
  CLOSED_NOT_SAVED,
  CLOSED_SEND_NOW,
  PICK_BOTH,
  PICK_LATER_DAY,
  SAME_AS_LAST,
  SAME_AS_LAST_LATER,
  SAME_AS_STARTED,
  SAME_AS_STARTED_LATER,
  scheduledSaid,
  SENT_RECENTLY,
  boxesRefusal,
  changeableUntil,
  goingAsItStands,
  keptLine,
  laterNote,
  scheduleButtonWords,
  scheduledByWords,
  scheduledWords,
  shortWhen,
  suggestedTime,
} from '@/areas/admin/newsletter/laterWords'
import { CountCard } from '@/areas/admin/newsletter/CountCard'

const flags = vi.hoisted(() => ({ mailLists: true, mailPage: true, mailPageSend: true, mailSendWiden: true, mailLater: true }))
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
      get mailPageSend() {
        return flags.mailPageSend
      },
      get mailSendWiden() {
        return flags.mailSendWiden
      },
      get mailLater() {
        return flags.mailLater
      },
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
const COUNT_URL = '/api/admin/mail/newsletter'
const SEND_URL = '/api/admin/mail/newsletter/issue/send'
const SCHEDULE_URL = '/api/admin/mail/newsletter/issue/schedule'
const START_URL = '/api/admin/mail/newsletter/issue/start'
const BODY = '<h2>Sample heading one</h2><p>Sample words one</p><h2>Sample heading two</h2><p>Sample words two</p>'
const MONTH = 'December 2026'
const ADDRESS = 'admin@example.org'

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
type Given = Answer | 'network' | Promise<Answer | 'network'>
let answers: Record<string, Given[]> = {}
let calls: string[] = []
let bodies: Array<{ call: string; body: Record<string, unknown> }> = []
const on = (method: string, url: string, ...list: Given[]) => {
  answers[`${method} ${url}`] = list
}
const sentTo = (method: string, url: string) => bodies.filter((b) => b.call === `${method} ${url}`).map((b) => b.body)

const MINUTE = 60_000
/** A time the boxes can hold, `minutes` from now and on a whole quarter hour, as send_at stores it. */
function sendAtIn(minutes: number, quarter = true): string {
  const step = quarter ? 15 * MINUTE : MINUTE
  return toSendAt(Math.ceil((Date.now() + minutes * MINUTE) / step) * step) as string
}
const NO_LATER = { status: 'draft', schedule: null, heldReason: null, choice: null, sameAsLastSent: false, sameAsStarted: false, sentInLast12Hours: false, lastSentAt: null }
const letter = (later: Record<string, unknown> | null = NO_LATER, extra: Record<string, unknown> = {}) => ({
  issue: { id: 'sample-letter-1', version: 3, monthLabel: MONTH, subject: 'Sample Winter Open news', preheader: '', bodyHtml: BODY, createdAt: '2026-11-16 15:00:00', updatedAt: '2026-11-16 20:15:00', ...extra },
  state: 'draft', lastSavedBy: 'Player Two', lastSavedAt: '2026-11-16 20:15:00',
  ...(later ? { later } : {}),
})
const scheduledLater = (sendAt: string, extra: Record<string, unknown> = {}) => ({
  ...NO_LATER,
  status: 'scheduled',
  schedule: { sendAt, scheduledBy: 'Player Two', scheduledAt: '2026-11-23 16:00:00' },
  choice: { alsoEnded: false, extraEmails: [], extraCount: 0 },
  ...extra,
})
const count = () => ({
  status: 200,
  body: { list: { id: 'lca-newsletter', name: 'LCA newsletter' }, from: 'x', sendsThrough: 'ses', summary: { addresses: 155, turnedOff: 0, stoppedAll: 0, doNotSend: 0, willGet: 155, recent: [], waits: null } },
})

const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const TOKEN = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: 'member-sample-admin', session_id: 'session-sample-admin', aal: 'aal2', role: 'authenticated' })}.sample-signature`
const ADMIN = {
  user: { id: 'member-sample-admin', email: ADDRESS, user_metadata: { role: 'lca_admin' } },
  session: { access_token: TOKEN },
  member: { id: 'member-sample-admin', email: ADDRESS, full_name: 'Player One', role: 'lca_admin', club_id: null, membership_status: 'active' },
  role: 'lca_admin', seats: [], managedClubs: [], isBoardMember: true, assuranceLevel: 'aal2', mfaRequired: false,
  refreshAssurance: async () => {}, directedTournaments: [], directedTournamentIds: [], loading: false, memberLoading: false,
  signOut: async () => {}, impersonating: null, exitImpersonation: async () => {},
} as unknown as AuthContextValue
const MANAGER = {
  ...ADMIN,
  user: { id: 'member-sample-media', email: 'media@example.org', user_metadata: { role: 'member' } },
  session: { access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: 'member-sample-media', session_id: 'session-sample-media', aal: 'aal1', role: 'authenticated' })}.sample-signature` },
  member: { id: 'member-sample-media', email: 'media@example.org', full_name: 'Player Three', role: 'member', club_id: null, membership_status: 'active' },
  role: 'member', seats: [{ id: 'seat-sample-media', slug: 'media-manager', role: 'Media manager', category: 'officer', started_at: '2026-11-02 15:00:00' }],
  assuranceLevel: 'aal1', mfaRequired: false,
} as unknown as AuthContextValue

beforeEach(() => {
  // The cases pick fixed days to come (Monday, January 4, 2027 and the night of March 14, 2027), so today is held before them.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-03T18:00:00Z'))
  window.localStorage.setItem('lca-newsletter-page-help', 'shown')
  answers = {}
  calls = []
  bodies = []
  Object.assign(flags, { mailLists: true, mailPage: true, mailPageSend: true, mailSendWiden: true, mailLater: true })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push(`${method} ${url}`)
    if (init?.body) bodies.push({ call: `${method} ${url}`, body: JSON.parse(String(init.body)) })
    const list = answers[`${method} ${url}`]
    const answer = (await (list && list.length > 1 ? list.shift() : list?.[0])) ?? { status: 404, body: { error: 'Not found' } }
    if (answer === 'network') throw new TypeError('Failed to fetch')
    return new Response(JSON.stringify(answer.body), { status: answer.status })
  }))
  on('GET', ISSUE_URL, { status: 200, body: letter() })
  on('GET', COUNT_URL, count())
  on('PUT', ISSUE_URL, { status: 200, body: { id: 'sample-letter-1', version: 4, savedAt: '2026-11-16 20:20:00', bodyHtml: null } })
  on('GET', '/api/me/media-manager', { status: 200, body: { mediaManager: true, secondFactor: false } })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const settle = (ms = 40) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)))
async function thePage(who: AuthContextValue = ADMIN) {
  await act(async () => {
    render(
      <AuthContext.Provider value={who}>
        <MemoryRouter initialEntries={['/admin/newsletter']}>
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await screen.findByRole('heading', { level: 1, name: 'Newsletter' }, { timeout: 10_000 })
  await screen.findByRole('toolbar', { name: 'Writing tools' })
  await settle()
}
const focused = () => document.activeElement as HTMLElement
const theBar = () => screen.getByRole('region', { name: 'Pick, check and send' })
const statusLine = () => within(theBar()).getByRole('status')
const theHead = () => document.querySelector('[data-slot="later-line"]') as HTMLElement | null
function windowAt(px: number) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      const line = /^\(min-width: (\d+)px\)$/.exec(query)
      return line !== null && px >= Number(line[1])
    },
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}
/** The scheduled button in Send's own box on the bar. */
const scheduledStep = () => within(theBar()).getByRole('button', { name: /^3 Sends|^3 Not sent yet/ })

describe('the words, read in Central time', () => {
  it('say a day with its weekday, a time as 9:00 AM, and the button says exactly what it does', () => {
    expect(scheduleButtonWords('2026-12-07', '09:00')).toBe('Schedule for Monday, December 7 at 9:00 AM')
    expect(scheduleButtonWords('2026-12-07', '21:45', true)).toBe('Change to Monday, December 7 at 9:45 PM')
    expect(scheduleButtonWords('', '09:00')).toBe('Schedule it')
    // 9:00 AM on Monday, December 7, 2026 is 15:00 in UTC.
    expect(scheduledWords('2026-12-07 15:00:00', 'Player One')).toBe('Scheduled for Monday, December 7, 2026 at 9:00 AM by Player One')
    expect(shortWhen('2026-12-07 15:00:00')).toBe('Mon, Dec 7 at 9:00 AM')
    expect(changeableUntil('2026-12-07 15:00:00')).toBe('It can be changed until 8:50 AM.')
    expect(goingAsItStands('2026-12-07 15:00:00')).toBe('Going at 9:00 AM as it stands. To change it, change the time.')
    expect(scheduledByWords('Player One', '2026-11-23 16:00:00')).toBe('Scheduled by Player One on Monday, November 23, 2026')
    expect(scheduledSaid('2026-12-07 15:00:00', false)).toBe('Scheduled for Monday, December 7, 2026 at 9:00 AM. It can be changed and tested until 8:50 AM.')
    expect(SAME_AS_LAST_LATER).toBe('This letter has the same words as the last newsletter sent. If its words are not changed by 10 minutes before its time, it will not be sent.')
    expect(SAME_AS_STARTED).toBe('This letter has the same words it started with.')
    expect(SAME_AS_STARTED_LATER).toBe('This letter has the same words it started with. If they are not changed by 10 minutes before its time, it will not be sent.')
  })

  it('offers the same place in the month and time as the last one sent, and nothing with none sent', () => {
    // The first Monday of November 2026 at 9:00 AM Central; asked on Tuesday, December 1, 2026.
    const now = Date.UTC(2026, 11, 1, 18, 0)
    expect(suggestedTime('2026-11-02 15:00:00', now)).toMatchObject({ day: '2026-12-07', time: '09:00', clockSkipped: false })
    expect(suggestedTime(null, now)).toBeNull()
    expect(suggestedTime('not a time', now)).toBeNull()
  })

  it('checks the boxes before anything is asked of the server', () => {
    expect(boxesRefusal('', '09:00', '2026-12-01')).toBe(PICK_BOTH)
    expect(boxesRefusal('2026-12-07', '', '2026-12-01')).toBe(PICK_BOTH)
    expect(boxesRefusal('2026-11-30', '09:00', '2026-12-01')).toBe(PICK_LATER_DAY)
    expect(boxesRefusal('2026-12-01', '09:00', '2026-12-01')).toBeNull()
  })

  it('names typed addresses by count to anyone not shown them (rule 22)', () => {
    expect(keptLine(155, false, 0, true)).toBe('155 on the LCA newsletter list')
    expect(keptLine(155, true, 2, true)).toBe('155 on the list, plus past members and 2 extra addresses')
    expect(keptLine(155, false, 3, false)).toBe('155 on the list, plus 3 typed addresses')
  })

  it('says where the time stands: changeable until it closes, as it stands in the last 10 minutes, the same words before it', () => {
    const at = Date.UTC(2026, 11, 7, 15, 0)
    const later = scheduledLater('2026-12-07 15:00:00') as Parameters<typeof laterNote>[0]
    expect(laterNote(later, at - 60 * MINUTE)).toBe('It can be changed until 8:50 AM.')
    expect(laterNote(later, at - 5 * MINUTE)).toBe('Going at 9:00 AM as it stands. To change it, change the time.')
    expect(laterNote({ ...later, sameAsLastSent: true }, at - 60 * MINUTE)).toBe(
      'This letter has the same words as the last one sent. If it is not changed by 8:50 AM, it will not be sent and becomes a draft.',
    )
    // The words it started with, which the worker holds as unchanged just as it does the last one sent (rule 13).
    expect(laterNote({ ...later, sameAsStarted: true }, at - 60 * MINUTE)).toBe(SAME_AS_STARTED_LATER)
    expect(laterNote({ ...later, sameAsStarted: true }, at - 5 * MINUTE)).toBe(
      'This letter has the same words it started with, so at 9:00 AM it will not be sent and becomes a draft. To change it, change the time.',
    )
    // Both: the last one sent is named, once.
    expect(laterNote({ ...later, sameAsLastSent: true, sameAsStarted: true }, at - 60 * MINUTE)).toBe(
      'This letter has the same words as the last one sent. If it is not changed by 8:50 AM, it will not be sent and becomes a draft.',
    )
    expect(laterNote({ ...later, status: 'not_sent_yet', heldReason: 'Not sent yet: another newsletter is still sending.' }, at + 20 * MINUTE)).toBe(
      'Not sent yet: another newsletter is still sending.',
    )
  })
})

describe('"Schedule it" in the Send\'s window', () => {
  it('stands beside the last button, opens Day and Time in Central time filled with the date offered, and gives the time', async () => {
    windowAt(1440)
    const last = '2026-11-02 15:00:00'
    on('GET', ISSUE_URL, { status: 200, body: letter({ ...NO_LATER, lastSentAt: last }) })
    const sendAt = '2027-01-04 15:00:00'
    on('POST', SCHEDULE_URL, { status: 200, body: { version: 4, schedule: { sendAt, scheduledBy: 'Player One', scheduledAt: '2026-12-01 18:00:00' } } })
    await thePage()
    fireEvent.click(within(theBar()).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog')
    const buttons = within(question).getAllByRole('button').map((b) => b.textContent)
    expect(buttons.slice(-2)).toEqual(['Schedule it', 'Send to 155 people'])
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule it' }))
    expect(question.textContent).toContain('goes to the LCA newsletter list at the day and time picked. It can be changed and tested until 10 minutes before.')
    const day = within(question).getByLabelText('Day') as HTMLInputElement
    const time = within(question).getByLabelText('Time') as HTMLInputElement
    expect(day.type).toBe('date')
    expect(time.type).toBe('time')
    // A past day cannot be picked: the box starts at today, in Central time.
    expect(day.min).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(time.getAttribute('step')).toBe('900')
    expect(question.textContent).toContain('Central time')
    const offered = suggestedTime(last, Date.now())!
    expect(day.value).toBe(offered.day)
    expect(time.value).toBe(offered.time)
    // The window does not send at once: Send is no longer offered, and the button says exactly what it does.
    expect(within(question).queryByRole('button', { name: 'Send to 155 people' })).toBeNull()
    fireEvent.change(day, { target: { value: '2027-01-04' } })
    fireEvent.change(time, { target: { value: '09:00' } })
    expect(question.textContent).toContain('Monday, January 4, 2027')
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule for Monday, January 4 at 9:00 AM' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(sentTo('POST', SCHEDULE_URL)).toEqual([{ issueId: 'sample-letter-1', version: 3, day: '2027-01-04', time: '09:00', alsoEnded: false, extraEmails: [] }])
    expect(calls).not.toContain(`POST ${SEND_URL}`)
    await waitFor(() => expect(statusLine().textContent).toContain(`Scheduled for ${sendAtWords(sendAt)!.when}. It can be changed and tested until ${sendAtWords(sendAt)!.closes}.`))
  }, 30_000)

  it('leaves the boxes empty with no newsletter sent before, and asks for both', async () => {
    windowAt(1440)
    await thePage()
    fireEvent.click(within(theBar()).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog')
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule it' }))
    expect((within(question).getByLabelText('Day') as HTMLInputElement).value).toBe('')
    expect((within(question).getByLabelText('Time') as HTMLInputElement).value).toBe('')
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule it' }))
    expect(within(question).getByRole('alert').textContent).toBe(PICK_BOTH)
    expect(calls).not.toContain(`POST ${SCHEDULE_URL}`)
  }, 30_000)

  it('says the server\'s refusal in its own words, and stays open', async () => {
    windowAt(1440)
    const words = 'There is no 2:30 AM on Sunday, March 14, 2027: the clocks go forward an hour that night. Pick another time.'
    on('POST', SCHEDULE_URL, { status: 400, body: { error: words } })
    await thePage()
    fireEvent.click(within(theBar()).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog')
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule it' }))
    fireEvent.change(within(question).getByLabelText('Day'), { target: { value: '2027-03-14' } })
    fireEvent.change(within(question).getByLabelText('Time'), { target: { value: '02:30' } })
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule for Sunday, March 14 at 2:30 AM' }))
    await waitFor(() => expect(within(question).getByRole('alert').textContent).toBe(words))
    expect(screen.getByRole('alertdialog')).toBe(question)
  }, 30_000)

  it('warns of the same words and a newsletter sent in the last 12 hours, and does not refuse (rule 16)', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter({ ...NO_LATER, sameAsLastSent: true, sentInLast12Hours: true }) })
    on('POST', SEND_URL, { status: 201, body: { campaignId: 'campaign-sample-1', totalRecipients: 155 } })
    await thePage()
    fireEvent.click(within(theBar()).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog')
    const warnings = question.querySelector('[data-slot="send-warnings"]') as HTMLElement
    expect(warnings.textContent).toContain(SAME_AS_LAST)
    expect(warnings.textContent).toContain(SENT_RECENTLY)
    // Each beside its mark, in words, never colour alone.
    expect(warnings.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2)
    fireEvent.click(within(question).getByRole('button', { name: 'Send to 155 people' }))
    await waitFor(() => expect(sentTo('POST', SEND_URL)).toEqual([{ issueId: 'sample-letter-1', version: 3 }]))
  }, 30_000)

  it('warns of words the letter started with, as a warning and never a refusal, in the Send and beside "Schedule it" (rules 13 and 16)', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter({ ...NO_LATER, sameAsStarted: true }) })
    on('POST', SEND_URL, { status: 201, body: { campaignId: 'campaign-sample-1', totalRecipients: 155 } })
    await thePage()
    fireEvent.click(within(theBar()).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog')
    const warnings = () => question.querySelector('[data-slot="send-warnings"]') as HTMLElement
    expect(warnings().textContent).toBe(SAME_AS_STARTED)
    expect(warnings().querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1)
    // With Day and Time open it says what the worker will do.
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule it' }))
    await waitFor(() => expect(warnings().textContent).toBe(SAME_AS_STARTED_LATER))
  }, 30_000)

  it('sends a letter with the words it started with when asked to: warned, not refused', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter({ ...NO_LATER, sameAsStarted: true }) })
    on('POST', SEND_URL, { status: 201, body: { campaignId: 'campaign-sample-1', totalRecipients: 155 } })
    await thePage()
    fireEvent.click(within(theBar()).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog')
    expect((question.querySelector('[data-slot="send-warnings"]') as HTMLElement).textContent).toBe(SAME_AS_STARTED)
    fireEvent.click(within(question).getByRole('button', { name: 'Send to 155 people' }))
    await waitFor(() => expect(sentTo('POST', SEND_URL)).toEqual([{ issueId: 'sample-letter-1', version: 3 }]))
  }, 30_000)

  it('with mailLater off is the Send\'s window as before, even with the server giving a time', async () => {
    flags.mailLater = false
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAtIn(3 * 24 * 60))) })
    await thePage()
    expect(theHead()).toBeNull()
    // With no line in the head, the line under it still says where the letter stands.
    expect(document.querySelector('[data-slot="letter-state"]')?.textContent).toContain('Scheduled to send')
    fireEvent.click(within(theBar()).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog')
    expect(within(question).queryByRole('button', { name: 'Schedule it' })).toBeNull()
    expect(question.querySelector('[data-slot="send-warnings"]')).toBeNull()
  }, 30_000)
})

describe('the page once a letter holds a time', () => {
  it('says so in the head, for when and by whom, with when it closes, and Send\'s box holds its button', async () => {
    windowAt(1440)
    const sendAt = sendAtIn(3 * 24 * 60)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt)) })
    await thePage()
    const head = theHead()!
    expect(head.textContent).toContain(`Scheduled for ${sendAtWords(sendAt)!.when} by Player Two`)
    expect(head.textContent).toContain(`It can be changed until ${sendAtWords(sendAt)!.closes}.`)
    expect(document.body.textContent).toContain(`${MONTH} · Scheduled`)
    // The head says the time, so the line under it does not say it again.
    expect(document.querySelector('[data-slot="letter-state"]')).toBeNull()
    expect(document.body.textContent).not.toContain('Scheduled to send')
    const step = scheduledStep()
    expect(step.textContent).toContain('Sends')
    expect(step.textContent).toContain(shortWhen(sendAt))
    expect(step.getAttribute('aria-expanded')).toBe('false')
    expect(within(theBar()).queryByRole('button', { name: '3 Review and send' })).toBeNull()
    // Who it goes to is the time's: no "Add people" while it holds one.
    expect(screen.queryByRole('button', { name: 'Add people' })).toBeNull()
  }, 30_000)

  it('opens three choices with who scheduled it, the focus on the first; Escape closes them and gives the focus back', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAtIn(3 * 24 * 60))) })
    await thePage()
    fireEvent.click(scheduledStep())
    const choices = theBar().querySelector('[data-slot="scheduled-choices"]') as HTMLElement
    expect(choices.hidden).toBe(false)
    expect(within(choices).getAllByRole('button').map((b) => b.textContent)).toEqual(['Change the day or time', 'Send now', 'Do not send it'])
    expect(choices.textContent).toContain('Scheduled by Player Two on Monday, November 23, 2026')
    await waitFor(() => expect(focused()).toBe(within(choices).getByRole('button', { name: 'Change the day or time' })))
    fireEvent.keyDown(focused(), { key: 'Escape' })
    expect(choices.hidden).toBe(true)
    expect(focused()).toBe(scheduledStep())
  }, 30_000)

  it('"Do not send it" makes it a draft again at the version read, and the focus goes to the Send in its place', async () => {
    windowAt(1440)
    // The read as the page opens, the read that checks the letter is still the page's before the time is taken away, and
    // the read after it.
    const timedLetter = { status: 200, body: letter(scheduledLater(sendAtIn(3 * 24 * 60))) }
    on('GET', ISSUE_URL, timedLetter, timedLetter, { status: 200, body: letter(NO_LATER, { version: 4 }) })
    on('DELETE', SCHEDULE_URL, { status: 200, body: { version: 4, schedule: null } })
    await thePage()
    fireEvent.click(scheduledStep())
    fireEvent.click(within(theBar()).getByRole('button', { name: 'Do not send it' }))
    await waitFor(() => expect(sentTo('DELETE', SCHEDULE_URL)).toEqual([{ issueId: 'sample-letter-1', version: 3 }]))
    await waitFor(() => expect(within(theBar()).getByRole('button', { name: '3 Review and send' })).toBeTruthy())
    await waitFor(() => expect(focused()).toBe(within(theBar()).getByRole('button', { name: '3 Review and send' })))
    expect(statusLine().textContent).toContain('It will not be sent. It is a draft again.')
    expect(theHead()).toBeNull()
  }, 30_000)

  it('"Change the day or time" opens the boxes on its time and changes it, keeping who it goes to', async () => {
    windowAt(1440)
    const sendAt = '2027-01-04 15:00:00'
    const moved = '2027-01-04 16:30:00'
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt)) })
    on('POST', SCHEDULE_URL, { status: 200, body: { version: 4, schedule: { sendAt: moved, scheduledBy: 'Player One', scheduledAt: '2026-12-01 18:00:00' } } })
    await thePage()
    fireEvent.click(scheduledStep())
    fireEvent.click(within(theBar()).getByRole('button', { name: 'Change the day or time' }))
    const window = await screen.findByRole('dialog', { name: 'Change the day or time' })
    const day = within(window).getByLabelText('Day') as HTMLInputElement
    await waitFor(() => expect(focused()).toBe(day))
    expect(day.value).toBe('2027-01-04')
    expect((within(window).getByLabelText('Time') as HTMLInputElement).value).toBe('09:00')
    expect(window.textContent).toContain('It goes to 155 on the LCA newsletter list.')
    fireEvent.change(within(window).getByLabelText('Time'), { target: { value: '10:30' } })
    fireEvent.click(within(window).getByRole('button', { name: 'Change to Monday, January 4 at 10:30 AM' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Change the day or time' })).toBeNull())
    expect(sentTo('POST', SCHEDULE_URL)).toEqual([{ issueId: 'sample-letter-1', version: 3, day: '2027-01-04', time: '10:30' }])
    await waitFor(() => expect(statusLine().textContent).toContain(`The time is now ${sendAtWords(moved)!.when}.`))
  }, 30_000)

  it('"Send now" asks the Send\'s question about the stored choice, and sends the letter alone (rule 21)', async () => {
    windowAt(1440)
    const sendAt = '2027-01-04 15:00:00'
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt, { choice: { alsoEnded: true, extraEmails: [], extraCount: 0 } })) })
    on('POST', SEND_URL, { status: 200, body: { willGet: 212 } }, { status: 200, body: { willGet: 212 } }, { status: 201, body: { campaignId: 'campaign-sample-1', totalRecipients: 212 } })
    await thePage()
    fireEvent.click(scheduledStep())
    fireEvent.click(within(theBar()).getByRole('button', { name: 'Send now' }))
    const question = await screen.findByRole('alertdialog', {}, { timeout: 5_000 })
    expect(within(question).getByRole('heading').textContent).toBe('Send to 212 people now?')
    expect(question.textContent).toContain('goes now, not at 9:00 AM on Monday, January 4')
    expect(question.textContent).toContain('155 on the list, plus past members')
    expect(within(question).queryByRole('button', { name: 'Change' })).toBeNull()
    expect(within(question).queryByRole('button', { name: 'Schedule it' })).toBeNull()
    fireEvent.click(within(question).getByRole('button', { name: 'Send to 212 people now' }))
    await waitFor(() => expect(sentTo('POST', SEND_URL).filter((b) => !b.countOnly)).toEqual([{ issueId: 'sample-letter-1', version: 3 }]))
  }, 30_000)

  it('in the last 10 minutes says it goes as it stands, and tries no save of words typed then (rule 8)', async () => {
    windowAt(1440)
    const sendAt = sendAtIn(5, false)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt)) })
    await thePage()
    expect(theHead()!.textContent).toContain(`Going at ${sendAtWords(sendAt)!.time} as it stands. To change it, change the time.`)
    const subject = screen.getByRole('textbox', { name: 'Subject' })
    fireEvent.change(subject, { target: { value: 'Sample Winter Open news, changed' } })
    await settle(2_400)
    expect(calls).not.toContain(`PUT ${ISSUE_URL}`)
    const line = document.querySelector('[data-slot="saved-line"]') as HTMLElement
    // Said once, briefly: the head's line already says it goes as it stands and how to change it.
    expect(within(line).getByRole('alert').textContent).toBe(CLOSED_NOT_SAVED)
    expect(document.body.textContent?.split('To change it, change the time.').length).toBe(2)
    expect((screen.getByRole('textbox', { name: 'Subject' }) as HTMLInputElement).value).toBe('Sample Winter Open news, changed')
  }, 30_000)

  it('keeps the words and says they were not saved when the server refuses a save as closed', async () => {
    windowAt(1440)
    const sendAt = sendAtIn(60)
    const words = 'This letter goes on a sample day and closed for changes, so your words were not saved. To change it, change the time or choose "Do not send it".'
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt)) })
    on('PUT', ISSUE_URL, { status: 409, body: { error: words, reason: 'closed', changedBy: 'Player Two', changedAt: '2026-11-23 16:00:00' } })
    await thePage()
    fireEvent.change(screen.getByRole('textbox', { name: 'Subject' }), { target: { value: 'Sample Winter Open news, changed' } })
    await settle(2_400)
    const line = document.querySelector('[data-slot="saved-line"]') as HTMLElement
    await waitFor(() => expect(within(line).getByRole('alert').textContent).toBe(CLOSED_NOT_SAVED))
    expect((screen.getByRole('textbox', { name: 'Subject' }) as HTMLInputElement).value).toBe('Sample Winter Open news, changed')
    // Nothing more is tried until the time changes.
    fireEvent.change(screen.getByRole('textbox', { name: 'Subject' }), { target: { value: 'Sample Winter Open news, changed again' } })
    await settle(2_400)
    expect(calls.filter((c) => c === `PUT ${ISSUE_URL}`)).toHaveLength(1)
  }, 30_000)

  it('says the same words as the last one sent before the time (rule 15)', async () => {
    windowAt(1440)
    const sendAt = sendAtIn(3 * 24 * 60)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt, { sameAsLastSent: true })) })
    await thePage()
    const note = theHead()!.querySelector('[data-slot="later-note"]') as HTMLElement
    expect(note.getAttribute('role')).toBe('status')
    expect(note.textContent).toBe(`This letter has the same words as the last one sent. If it is not changed by ${sendAtWords(sendAt)!.closes}, it will not be sent and becomes a draft.`)
    expect(note.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
  }, 30_000)
})

describe('the words it started with, under the time (rules 13 and 15)', () => {
  it('says so beside a mark before the time, as the worker would hold it', async () => {
    windowAt(1440)
    const sendAt = sendAtIn(3 * 24 * 60)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt, { sameAsStarted: true })) })
    await thePage()
    const note = theHead()!.querySelector('[data-slot="later-note"]') as HTMLElement
    expect(note.getAttribute('role')).toBe('status')
    expect(note.textContent).toBe(SAME_AS_STARTED_LATER)
    expect(note.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
  }, 30_000)
})

describe('after a hold, and a letter not sent yet (rules 15 and 19)', () => {
  it('a held letter says why and offers to schedule it again, opening the boxes', async () => {
    windowAt(1440)
    const reason = 'Not sent: its words are the same as the last newsletter sent, or as when it was started.'
    on('GET', ISSUE_URL, { status: 200, body: letter({ ...NO_LATER, heldReason: reason }) })
    await thePage()
    const head = theHead()!
    expect(head.textContent).toContain(reason)
    fireEvent.click(within(head).getByRole('button', { name: 'Schedule it again' }))
    const question = await screen.findByRole('alertdialog', {}, { timeout: 5_000 })
    expect(within(question).getByRole('heading').textContent).toBe('Pick a day and a time')
    await waitFor(() => expect(focused()).toBe(within(question).getByLabelText('Day')))
  }, 30_000)

  it('a letter 15 minutes past its time reads "Not sent yet" with its reason, and its choices stay', async () => {
    windowAt(1440)
    const sendAt = toSendAt(Math.floor((Date.now() - 20 * MINUTE) / MINUTE) * MINUTE) as string
    const reason = 'Not sent yet: another newsletter is still sending. It is tried again every 5 minutes.'
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt, { status: 'not_sent_yet', heldReason: reason })) })
    await thePage()
    expect(theHead()!.textContent).toContain(reason)
    expect(document.querySelector('[data-slot="letter-state"]')).toBeNull()
    const step = scheduledStep()
    expect(step.textContent).toContain('Not sent yet')
    fireEvent.click(step)
    expect(within(theBar()).getByRole('button', { name: 'Do not send it' })).toBeTruthy()
  }, 30_000)
})

describe('the chooser while a letter holds a time (answer 3)', () => {
  it('says so in words, offers that letter, and starts nothing', async () => {
    windowAt(1440)
    const sendAt = sendAtIn(3 * 24 * 60)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt)) })
    await thePage()
    fireEvent.click(within(theBar()).getByRole('button', { name: /Pick a template/ }))
    const chooser = await screen.findByRole('dialog', { name: 'Pick a template to start from' })
    const words = `This letter is scheduled for ${sendAtWords(sendAt)!.when}. A new letter can be started once it has gone, or after "Do not send it".`
    expect(chooser.querySelector('[data-slot="chooser-scheduled"]')?.textContent).toContain(words)
    fireEvent.click(within(chooser).getByRole('button', { name: 'Use this: Blank letter' }))
    await waitFor(() => expect(within(chooser).getAllByRole('alert').some((a) => a.textContent === words)).toBe(true))
    expect(calls).not.toContain(`POST ${START_URL}`)
    fireEvent.click(within(chooser).getByRole('button', { name: 'Back to the scheduled letter' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pick a template to start from' })).toBeNull())
  }, 30_000)
})

describe('the count card on a scheduled letter (decision 94)', () => {
  const card = () => document.querySelector('[data-slot="count-card"]') as HTMLElement | null

  it('keeps the one block on a scheduled letter: the whole sentence, its number in bold, and no "Add people"', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAtIn(3 * 24 * 60))) })
    await thePage()
    await waitFor(() => expect(card()?.querySelector('[data-slot="count-row"]')).toBeTruthy())
    const number = card()!.querySelector('[data-slot="count-number"]')!
    expect(number.textContent).toBe('155')
    expect(within(card()!).getByRole('status').textContent).toBe('155 people will get it')
    expect(within(card()!).queryByRole('button', { name: 'Add people' })).toBeNull()
    expect(card()!.querySelector('[data-slot="count-added"]')).toBeNull()
  }, 30_000)

  it('shows the line of what the stored choice adds under the row, by count alone', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAtIn(3 * 24 * 60), { choice: { alsoEnded: false, extraEmails: null, extraCount: 2 } })) })
    on('POST', SEND_URL, { status: 200, body: { willGet: 157 } })
    await thePage(MANAGER)
    await waitFor(() => expect(card()?.querySelector('[data-slot="count-added"]')?.textContent).toBe('155 on the list, plus 2 typed addresses'))
    expect(card()!.querySelector('[data-slot="count-row"]')).toBeTruthy()
    expect(within(card()!).queryByRole('button', { name: 'Add people' })).toBeNull()
  }, 30_000)

  it('leaves a draft as it was: the one row with "Add people"', async () => {
    windowAt(1440)
    await thePage()
    await waitFor(() => expect(card()?.querySelector('[data-slot="count-row"]')).toBeTruthy())
    expect(within(card()!).getByRole('button', { name: 'Add people' })).toBeTruthy()
  }, 30_000)

  it('draws the card with neither the row nor "Add people" as before: the whole sentence, with no row', () => {
    render(<CountCard count={155} />)
    expect(card()!.textContent).toBe('155 people will get it')
    expect(card()!.querySelector('[data-slot="count-row"]')).toBeNull()
    cleanup()
    render(<CountCard count={null} row />)
    expect(card()!.textContent).toBe('Counting the people who will get it')
    expect(card()!.querySelector('[data-slot="count-row"]')).toBeNull()
  })
})

describe('the media manager and typed addresses (decision 91)', () => {
  it('sees how many and never which, on a scheduled letter, and may change its time', async () => {
    windowAt(1440)
    const sendAt = '2027-01-04 15:00:00'
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt, { choice: { alsoEnded: false, extraEmails: null, extraCount: 2 } })) })
    on('POST', SEND_URL, { status: 200, body: { willGet: 157 } })
    await thePage(MANAGER)
    expect(document.body.textContent).not.toContain('@example.com')
    fireEvent.click(scheduledStep())
    fireEvent.click(within(theBar()).getByRole('button', { name: 'Change the day or time' }))
    const window = await screen.findByRole('dialog', { name: 'Change the day or time' })
    expect(window.textContent).toContain('155 on the list, plus 2 typed addresses')
  }, 30_000)

  it('sends a draft to the kept addresses with keepStoredExtras, never naming them', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter({ ...NO_LATER, choice: { alsoEnded: false, extraEmails: null, extraCount: 2 } }) })
    on('POST', SEND_URL, { status: 200, body: { willGet: 157 } }, { status: 200, body: { willGet: 157 } }, { status: 201, body: { campaignId: 'campaign-sample-1', totalRecipients: 157 } })
    await thePage(MANAGER)
    await waitFor(() => expect(document.querySelector('[data-slot="count-card"]')?.textContent).toContain('155 on the list, plus 2 typed addresses'))
    fireEvent.click(within(theBar()).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog', {}, { timeout: 5_000 })
    expect(question.textContent).toContain('155 on the list, plus 2 typed addresses')
    fireEvent.click(within(question).getByRole('button', { name: 'Send to 157 people' }))
    await waitFor(() => expect(sentTo('POST', SEND_URL).filter((b) => !b.countOnly)).toEqual([{ issueId: 'sample-letter-1', version: 3, alsoEnded: false, keepStoredExtras: true }]))
    for (const body of sentTo('POST', SEND_URL)) expect(body).not.toHaveProperty('extraEmails')
  }, 30_000)

  it('schedules for the media manager without naming typed addresses, so the stored ones are kept', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter({ ...NO_LATER, choice: { alsoEnded: false, extraEmails: null, extraCount: 2 } }) })
    on('POST', SEND_URL, { status: 200, body: { willGet: 157 } })
    on('POST', SCHEDULE_URL, { status: 200, body: { version: 4, schedule: { sendAt: '2027-01-04 15:00:00', scheduledBy: 'Player Three', scheduledAt: '2026-12-01 18:00:00' } } })
    await thePage(MANAGER)
    fireEvent.click(within(theBar()).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog', {}, { timeout: 5_000 })
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule it' }))
    fireEvent.change(within(question).getByLabelText('Day'), { target: { value: '2027-01-04' } })
    fireEvent.change(within(question).getByLabelText('Time'), { target: { value: '09:00' } })
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule for Monday, January 4 at 9:00 AM' }))
    await waitFor(() => expect(sentTo('POST', SCHEDULE_URL)).toEqual([{ issueId: 'sample-letter-1', version: 3, day: '2027-01-04', time: '09:00', alsoEnded: false }]))
  }, 30_000)
})

describe('on a phone', () => {
  it('the email sheet holds the scheduled button the sheet\'s width, its three choices under it, each 48 pixels', async () => {
    windowAt(390)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAtIn(3 * 24 * 60))) })
    await thePage()
    fireEvent.click(within(theBar()).getByRole('button', { name: 'See the email' }))
    await settle()
    const foot = document.querySelector('[data-slot="email-sheet-foot"]') as HTMLElement
    const step = foot.querySelector('[data-slot="scheduled-step"]') as HTMLElement
    const button = within(step).getAllByRole('button')[0]
    expect(button.className).toContain('w-full')
    expect(button.className).toContain('min-h-[50px]')
    expect(within(foot).queryByRole('button', { name: 'Review and send' })).toBeNull()
    fireEvent.click(button)
    const choices = step.querySelector('[data-slot="scheduled-choices"]') as HTMLElement
    expect(choices.hidden).toBe(false)
    expect(choices.className).not.toContain('absolute')
    for (const choice of within(choices).getAllByRole('button')) expect(choice.className.split(' ')).toEqual(expect.arrayContaining(['min-h-12', 'md:min-h-11']))
  }, 30_000)
})

describe('Help', () => {
  it('opened from its button gains a card on sending later; opened by itself the first time it is as it was', async () => {
    windowAt(1440)
    await thePage()
    fireEvent.click(screen.getByRole('button', { name: 'Help' }))
    const help = await screen.findByRole('dialog', { name: 'Help, step 1 of 7' })
    for (let i = 0; i < 6; i++) fireEvent.click(within(help).getByRole('button', { name: 'Next' }))
    expect(help.textContent).toContain('Send it later')
    expect(help.textContent).toContain('Press Review and send, then Schedule it, and pick a day and a time. The time is Central time.')
    expect(help.textContent).not.toMatch(/\bwe\b/i)
    cleanup()
    window.localStorage.removeItem('lca-newsletter-page-help')
    await act(async () => {
      render(
        <AuthContext.Provider value={ADMIN}>
          <MemoryRouter initialEntries={['/admin/newsletter']}>
            <App />
          </MemoryRouter>
        </AuthContext.Provider>,
      )
    })
    expect(await screen.findByRole('dialog', { name: 'Help, step 1 of 6' }, { timeout: 10_000 })).toBeTruthy()
  }, 30_000)
})

describe('the activity log', () => {
  it('labels the four actions in plain words, with the day and time', async () => {
    vi.resetModules()
    const rows = [
      { action: 'newsletter_scheduled', detail: { month: MONTH, day: '2026-12-07', time: '09:00' } },
      { action: 'newsletter_time_changed', detail: { month: MONTH, day: '2026-12-07', time: '10:30', from: '2026-12-07 15:00:00' } },
      { action: 'newsletter_unscheduled', detail: { month: MONTH, day: '2026-12-07', time: '09:00' } },
      { action: 'newsletter_held', detail: { month: MONTH, reason: 'Not sent: it has no subject.' } },
    ].map((r, i) => ({ id: `fx-${i}`, actor_id: 'fx-admin', actor_email: 'player.one@example.org', action: r.action, target_member_id: null, target_label: 'Sample Winter Open news', detail: JSON.stringify(r.detail), created_at: '2026-12-01 19:00:00' }))
    vi.doMock('@/lib/api', () => ({ adminGetAuditLog: vi.fn(async () => rows) }))
    const { AuditLogPanel } = await import('@/areas/admin/components/AuditLogPanel')
    render(<AuditLogPanel />)
    await screen.findByText('Scheduled the newsletter', { selector: 'span' })
    expect(document.body.textContent).toContain('For Monday, December 7, 2026 at 9:00 AM')
    expect(screen.getByText("Changed the newsletter's time", { selector: 'span' })).toBeTruthy()
    expect(document.body.textContent).toContain('From Monday, December 7, 2026 at 9:00 AM to Monday, December 7, 2026 at 10:30 AM')
    expect(screen.getByText('Chose not to send the newsletter', { selector: 'span' })).toBeTruthy()
    expect(screen.getByText('Newsletter not sent', { selector: 'span' })).toBeTruthy()
    expect(document.body.textContent).toContain('Not sent: it has no subject.')
    expect(screen.getByRole('button', { name: 'Scheduled newsletters' })).toBeTruthy()
    for (const r of rows) expect(document.body.textContent).not.toContain(r.action)
    vi.doUnmock('@/lib/api')
  })
})

describe('the reviews\' mends', () => {
  /** Lays out the letter's box as a browser would, its top `top` pixels down a window `tall` pixels high. */
  function laidOut(top: number, tall: number) {
    const real = HTMLElement.prototype.getBoundingClientRect
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.dataset.slot === 'letter-sheet' ? new DOMRect(0, top, 800, 400) : real.call(this)
    })
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: tall })
  }
  afterEach(() => vi.restoreAllMocks())

  it('gives the letter a first height from where its box stands, so its foot shows above the bar under a taller head', async () => {
    windowAt(1440)
    laidOut(343, 900)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAtIn(3 * 24 * 60))) })
    await thePage()
    // 900 tall, less the box's top, the 84 pixels kept for the bar and the room above it, and one line's room, 31.
    expect((document.querySelector('[data-slot="letter-sheet"]') as HTMLElement).style.height).toBe('442px')
  }, 30_000)

  it('lets that first height go under 320 where the window leaves less room', async () => {
    windowAt(1024)
    laidOut(547, 900)
    on('GET', ISSUE_URL, { status: 200, body: letter({ ...NO_LATER, heldReason: 'Not sent: it has no subject.' }) })
    await thePage()
    // 900 less 547, 84 and the line's 31 is 238, held to the least first height, 240.
    expect((document.querySelector('[data-slot="letter-sheet"]') as HTMLElement).style.height).toBe('240px')
  }, 30_000)

  it('offers "Schedule it" on a letter started here, whose start gave no time', async () => {
    windowAt(1440)
    const blank = { issue: null, state: 'none', lastSavedBy: null, lastSavedAt: null }
    const started = { issue: { id: 'sample-letter-2', version: 1, monthLabel: MONTH, subject: 'December 2026 newsletter', preheader: '', bodyHtml: '', createdAt: '2026-12-01 18:00:00', updatedAt: '2026-12-01 18:00:00' }, state: 'draft', lastSavedBy: 'Player One', lastSavedAt: '2026-12-01 18:00:00' }
    on('GET', ISSUE_URL, { status: 200, body: blank }, { status: 200, body: { ...letter(NO_LATER, { id: 'sample-letter-2', version: 2 }) } })
    on('POST', START_URL, { status: 201, body: started })
    on('PUT', ISSUE_URL, { status: 200, body: { id: 'sample-letter-2', version: 2, savedAt: '2026-12-01 18:01:00', bodyHtml: null } })
    await thePage()
    fireEvent.click(within(theBar()).getByRole('button', { name: /Pick a template/ }))
    const chooser = await screen.findByRole('dialog', { name: 'Pick a template to start from' })
    fireEvent.click(within(chooser).getByRole('button', { name: 'Use this: Blank letter' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pick a template to start from' })).toBeNull())
    fireEvent.change(screen.getByRole('textbox', { name: 'Subject' }), { target: { value: 'Sample Winter Open news' } })
    const editor = screen.getByRole('textbox', { name: 'The letter' })
    editor.innerHTML = BODY
    fireEvent.input(editor)
    await settle(2_400)
    fireEvent.click(within(theBar()).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog', {}, { timeout: 5_000 })
    expect(within(question).getByRole('button', { name: 'Schedule it' })).toBeTruthy()
  }, 30_000)

  it('says a scheduled letter sent while words on the page were not saved was sent, and keeps the words to copy', async () => {
    const sendAt = toSendAt(Math.floor((Date.now() - 2 * MINUTE) / MINUTE) * MINUTE) as string
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAt)) }, { status: 200, body: { issue: null, state: 'none', lastSavedBy: null, lastSavedAt: null } })
    const { result } = renderHook(() => useIssue(true))
    await waitFor(() => expect(result.current.status).toBe('ready'))
    act(() => result.current.edit({ monthLabel: MONTH, subject: 'Words typed after it closed', preheader: '', bodyHtml: BODY }))
    await act(async () => result.current.refreshLater())
    expect(result.current.later).toBeNull()
    expect(result.current.line).toMatchObject({ kind: 'conflict', reason: 'sent', by: 'Player Two', at: sendAt })
    expect(calls).not.toContain(`PUT ${ISSUE_URL}`)
  })

  it('takes the version someone else\'s time moved, its words unchanged, and saves again rather than refusing', async () => {
    windowAt(1440)
    const sendAt = sendAtIn(3 * 24 * 60)
    on('GET', ISSUE_URL, { status: 200, body: letter(NO_LATER) }, { status: 200, body: letter(scheduledLater(sendAt), { version: 5 }) })
    on('PUT', ISSUE_URL, { status: 409, body: { error: 'x', reason: 'changed', changedBy: 'Player Two', changedAt: '2026-12-01 18:00:00' } }, { status: 200, body: { id: 'sample-letter-1', version: 6, savedAt: '2026-12-01 18:02:00', bodyHtml: null } })
    await thePage()
    fireEvent.change(screen.getByRole('textbox', { name: 'Subject' }), { target: { value: 'Sample Winter Open news, changed' } })
    await settle(2_400)
    await waitFor(() => expect(sentTo('PUT', ISSUE_URL)).toHaveLength(2))
    expect(sentTo('PUT', ISSUE_URL).map((b) => b.version)).toEqual([3, 5])
    expect(document.querySelector('[data-slot="saved-line"] [role="alert"]')?.textContent).toBe('')
    await waitFor(() => expect(theHead()?.textContent).toContain('Scheduled for'))
  }, 30_000)

  it('gives the focus back to the sheet\'s own button on a phone once a time is given from it', async () => {
    windowAt(390)
    // The reads as the page opens, before the question and before the time, then the letter as it stands once given one.
    const draft = { status: 200, body: letter() }
    on('GET', ISSUE_URL, draft, draft, draft, draft, { status: 200, body: letter(scheduledLater('2027-01-04 15:00:00'), { version: 4 }) })
    on('POST', SCHEDULE_URL, { status: 200, body: { version: 4, schedule: { sendAt: '2027-01-04 15:00:00', scheduledBy: 'Player One', scheduledAt: '2026-12-01 18:00:00' } } })
    await thePage()
    fireEvent.click(within(theBar()).getByRole('button', { name: 'See the email' }))
    await settle()
    const foot = () => document.querySelector('[data-slot="email-sheet-foot"]') as HTMLElement
    fireEvent.click(within(foot()).getByRole('button', { name: 'Review and send' }))
    const question = await screen.findByRole('alertdialog', {}, { timeout: 5_000 })
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule it' }))
    fireEvent.change(within(question).getByLabelText('Day'), { target: { value: '2027-01-04' } })
    fireEvent.change(within(question).getByLabelText('Time'), { target: { value: '09:00' } })
    fireEvent.click(within(question).getByRole('button', { name: 'Schedule for Monday, January 4 at 9:00 AM' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(focused()).toBe(foot().querySelector('[data-slot="scheduled-step"] button')))
  }, 30_000)

  it('closes the three choices as the focus leaves them (WCAG 2.4.11)', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAtIn(3 * 24 * 60))) })
    await thePage()
    fireEvent.click(scheduledStep())
    const choices = theBar().querySelector('[data-slot="scheduled-choices"]') as HTMLElement
    await waitFor(() => expect(focused()).toBe(within(choices).getByRole('button', { name: 'Change the day or time' })))
    const elsewhere = within(theBar()).getByRole('button', { name: /Send a test to me/ })
    fireEvent.blur(focused(), { relatedTarget: elsewhere })
    expect(choices.hidden).toBe(true)
  }, 30_000)

  it('"Send now" in the last 10 minutes with words typed since says those were not saved, and sends the letter as scheduled', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAtIn(5, false))) })
    on('POST', SEND_URL, { status: 201, body: { campaignId: 'campaign-sample-1', totalRecipients: 155 } })
    await thePage()
    fireEvent.change(screen.getByRole('textbox', { name: 'Subject' }), { target: { value: 'Words typed after it closed' } })
    await settle(2_400)
    fireEvent.click(scheduledStep())
    fireEvent.click(within(theBar()).getByRole('button', { name: 'Send now' }))
    const question = await screen.findByRole('alertdialog', {}, { timeout: 5_000 })
    expect(question.querySelector('[data-slot="send-warnings"]')?.textContent).toContain(CLOSED_SEND_NOW)
    fireEvent.click(within(question).getByRole('button', { name: 'Send to 155 people now' }))
    await waitFor(() => expect(sentTo('POST', SEND_URL)).toEqual([{ issueId: 'sample-letter-1', version: 3 }]))
    expect(calls).not.toContain(`PUT ${ISSUE_URL}`)
  }, 30_000)

  it('Help\'s card on a letter that holds a time says what its button does, and where the letter is not', async () => {
    windowAt(1440)
    on('GET', ISSUE_URL, { status: 200, body: letter(scheduledLater(sendAtIn(3 * 24 * 60))) })
    await thePage()
    fireEvent.click(screen.getByRole('button', { name: 'Help' }))
    const help = await screen.findByRole('dialog', { name: 'Help, step 1 of 7' })
    for (let i = 0; i < 6; i++) fireEvent.click(within(help).getByRole('button', { name: 'Next' }))
    expect(help.textContent).toContain('This letter is scheduled. Change the day or time, send it now, or choose "Do not send it".')
    expect(help.textContent).not.toContain('Press Review and send')
  }, 30_000)
})
