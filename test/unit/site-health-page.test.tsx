// @vitest-environment jsdom
//
// The Site health page (controlRoom), drawn from fixed made-up data: the one line at the top; the Summary tab that
// opens first with only what needs a look, each line opening the right tab at the right place; every check on Health
// with its state in words, when its trouble began and how to fix it; the wellness numbers; and that a role that looks
// only is told so and gets no button that changes anything. With the switch on, Admin has a row for it.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ControlRoomResponse } from '@domain/contracts'
import { controlRoomResponseSchema } from '@domain/contracts/controlRoom'

vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } } }))

const { SiteHealth } = await import('@/areas/admin/components/SiteHealth')
const { bytesWords, needsYouLines, overallWords, worthALookLines } = await import('@/areas/admin/siteHealthSummary')
const { homeGroups } = await import('@/areas/admin/adminGroups')
const { FEATURES } = await import('@/lib/features')

const check = (id: string, group: string, label: string, state: string, summary: string, since: string | null = null, fix: string[] = []) => ({ id, group, label, state, summary, since, fix })
const DATA = controlRoomResponseSchema.parse({
  checkedAt: '2026-12-20 12:00:00',
  health: {
    overall: 'bad',
    needLook: 2,
    checks: [
      check('database', 'core', 'Database', 'ok', 'The database answered.'),
      check('jobs', 'core', 'Scheduled jobs', 'warn', '1 job needs a look: Monthly club check emails.', '2026-12-10 12:00:00', ['Open Scheduled jobs.']),
      check('facebook', 'connection', 'Facebook', 'bad', 'Posts last read from Facebook 4 days ago.', '2026-12-16 12:00:00', ['Open the News page.', 'Tell the webmaster.']),
      check('instagram', 'connection', 'Instagram', 'unknown', 'Instagram posts are turned off in Site settings.'),
      check('email', 'connection', 'Email sending', 'ok', '60 sent in group email this week, 1 failed, 1 address bounced.'),
      check('mail_archive', 'connection', 'Mail archive', 'ok', 'Last letter filed 3 hours ago.'),
      check('payments', 'connection', 'Payments', 'ok', 'Last notice from the payment company 5 hours ago.'),
      check('sign_in', 'connection', 'Sign-in', 'unknown', 'Sign-in is run by a separate service and is not checked from this page yet.'),
      check('us_chess', 'connection', 'US Chess lookups', 'ok', 'Last US Chess lookup 2 days ago.'),
    ],
    limits: [
      { id: 'database_bytes', label: 'Database', unit: 'bytes', used: 222_298_112, limit: null },
      { id: 'emails_today', label: 'Emails sent today', unit: 'count', used: 41, limit: null },
    ],
  },
  wellness: {
    memberships: { active: 318, paid30: 14, lapsed30: 6, lapsing30: 9, weeks: Array.from({ length: 12 }, (_, i) => ({ start: `2026-10-${String(i + 1).padStart(2, '0')}`, paid: i % 4, lapsed: i % 2 })) },
    events: [{ id: 't1', name: 'Made Up Open', date: '2027-01-09', entries: 46, paid: 40, capacity: 80 }],
    stuckPayments: { count: 2, oldestSince: '2026-12-19 09:00:00' },
    messages: { open: 5, waitingLong: 3, oldestSince: '2026-12-11 12:00:00' },
    stale: { clubs: 4, events: 2 },
  },
  controls: {
    scheduled: [{ name: 'tournamentResults', label: 'Results button on Tournaments', to: 'On', at: '2099-01-04 14:00:00', when: 'Sunday, January 4, 2099 at 8:00 AM' }],
    schedulable: [
      { name: 'tournamentResults', label: 'Results button on Tournaments', values: [{ value: 'on', words: 'On' }, { value: 'off', words: 'Off' }] },
      { name: 'paymentsPaused', label: 'Pause online payments', values: [{ value: 'on', words: 'On' }, { value: 'off', words: 'Off' }] },
    ],
    jobs: [{ job: 'daily:membership_expiry', label: 'Membership expiry sweep', what: 'Marks as expired every membership whose last day has passed. Running it again changes nothing.' }],
    holders: [
      { id: 'm1', name: 'Made Up Webmaster', role: 'Admin', canChange: true, secondStep: true },
      { id: 'm2', name: 'Made Up Secretary', role: 'Admin', canChange: true, secondStep: false },
      { id: 'm3', name: 'Made Up Watcher', role: 'Observer (looks only)', canChange: false, secondStep: null },
    ],
    pauses: [
      { name: 'emailPaused', label: 'Pause all newsletter and group email', help: 'While paused, no newsletter or group email goes out.', visitorWords: null, ownWords: false, paused: true, changedAt: '2026-12-19 22:15:00' },
      { name: 'paymentsPaused', label: 'Pause online payments', help: 'While paused, no new card checkout can be started.', visitorWords: 'Online payment is paused for a short while.', ownWords: false, paused: false, changedAt: null },
    ],
  },
}) as ControlRoomResponse

const CALM: ControlRoomResponse = {
  ...DATA,
  health: { ...DATA.health, overall: 'ok', needLook: 0, checks: DATA.health.checks.map((c) => (c.state === 'ok' || c.state === 'unknown' ? c : { ...c, state: 'ok', since: null, fix: [] })) },
  controls: { scheduled: [], schedulable: [], jobs: [], holders: null, pauses: DATA.controls.pauses.map((p) => ({ ...p, paused: false })) },
  wellness: { ...DATA.wellness, memberships: { ...DATA.wellness.memberships, lapsing30: 0 }, stuckPayments: { count: 0, oldestSince: null }, messages: { open: 0, waitingLong: 0, oldestSince: null }, stale: { clubs: 0, events: 0 } },
}

const draw = (data: ControlRoomResponse = DATA, canChange = true, secondStep = true) =>
  render(<MemoryRouter><SiteHealth data={data} automations={{ needLook: 0, jobs: [] }} canChange={canChange} siteSettings={canChange} secondStep={secondStep} /></MemoryRouter>)

const calls: { url: string; method: string; body: unknown }[] = []
let answerStatus = 200
beforeEach(() => {
  calls.length = 0
  answerStatus = 200
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : null })
    return new Response(JSON.stringify(answerStatus === 200 ? {} : { error: 'Sign in with your second sign-in step.' }), { status: answerStatus })
  }))
})

/** A press as the tabs and the buttons both hear it. */
const press = async (el: HTMLElement) => {
  fireEvent.mouseDown(el, { button: 0 })
  fireEvent.click(el)
  await Promise.resolve()
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the words worked out from the data', () => {
  it('the one line counts what needs a look, and says all is well when nothing does', () => {
    expect(overallWords(DATA.health)).toEqual({ tone: 'bad', head: '2 things need a look.', rest: 'Everything else is working.' })
    expect(overallWords({ ...DATA.health, overall: 'warn', needLook: 1 }).head).toBe('1 thing needs a look.')
    expect(overallWords(CALM.health)).toMatchObject({ tone: 'ok', head: 'All is well.' })
  })

  it('needs you now lists failing checks first, then the ones to check, and never an unknown one', () => {
    expect(needsYouLines(DATA.health).map((l) => [l.title, l.tone, l.tab, l.target])).toEqual([
      ['Facebook', 'bad', 'health', 'health-facebook'],
      ['Scheduled jobs', 'warn', 'health', 'health-jobs'],
    ])
    expect(needsYouLines(CALM.health)).toEqual([])
  })

  it('worth a look lists only the numbers that are not zero', () => {
    expect(worthALookLines(DATA.wellness).map((l) => [l.title, l.target])).toEqual([
      ['2 payments are stuck', 'wellness-payments'],
      ['3 messages have waited more than 3 days', 'wellness-messages'],
      ['9 memberships lapse in the next 30 days', 'wellness-memberships'],
      ['6 listings are out of date', 'wellness-stale'],
    ])
    expect(worthALookLines(CALM.wellness)).toEqual([])
  })

  it('a size reads in plain units', () => {
    expect(bytesWords(512)).toBe('512 bytes')
    expect(bytesWords(2048)).toBe('2 KB')
    expect(bytesWords(222_298_112)).toBe('212 MB')
    expect(bytesWords(3.1 * 1024 ** 3)).toBe('3.1 GB')
  })
})

describe('the Site health page', () => {
  it('opens on Summary with the one line and only what needs a look', () => {
    draw()
    expect(screen.getByRole('status').textContent).toContain('2 things need a look. Everything else is working. 1 pause is on.')
    expect(screen.getByRole('tab', { name: 'Summary' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Summary', 'Health2 need a look', 'Controls', 'Wellness'])
    const needs = screen.getByRole('region', { name: 'Needs you now · 2' })
    expect(within(needs).getAllByRole('listitem').map((li) => li.querySelector('p')?.textContent)).toEqual(['Facebook', 'Scheduled jobs'])
    expect(within(screen.getByRole('region', { name: 'Worth a look this week · 4' })).getAllByRole('listitem')).toHaveLength(4)
    expect(screen.queryByText('Mail archive')).toBeNull()
  })

  it('a calm day reads as one calm line and two empty lists', () => {
    draw(CALM)
    expect(screen.getByRole('status').textContent).toContain('All is well.')
    expect(screen.getByText('Nothing needs you now.')).toBeTruthy()
    expect(screen.getByText('Nothing stands out this week.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /See in/ })).toBeNull()
  })

  it('a summary line opens its tab and moves to its exact place', async () => {
    draw()
    await press(screen.getByRole('button', { name: 'See in Health: Facebook' }))
    expect(screen.getByRole('tab', { name: /^Health/ }).getAttribute('aria-selected')).toBe('true')
    await waitFor(() => expect(document.activeElement?.id).toBe('health-facebook'))
    const row = document.getElementById('health-facebook')!
    expect(within(row).getByText('Failing')).toBeTruthy()
    expect(row.textContent).toContain('Since ')
    expect(within(row).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Open the News page.', 'Tell the webmaster.'])
  })

  it('a wellness line opens Wellness at its card', async () => {
    draw()
    await press(screen.getByRole('button', { name: 'See in Wellness: 2 payments are stuck' }))
    expect(screen.getByRole('tab', { name: 'Wellness' }).getAttribute('aria-selected')).toBe('true')
    await waitFor(() => expect(document.activeElement?.id).toBe('wellness-payments'))
    expect(screen.getByRole('region', { name: 'Memberships' }).textContent).toContain('318 active now')
    expect(screen.getByRole('region', { name: 'Event sign-ups' }).textContent).toContain('46 entered of 80 places · 40 paid')
  })

  it('Health names every check with its state in words, and says keys are never shown', async () => {
    draw()
    await press(screen.getByRole('tab', { name: /^Health/ }))
    for (const c of DATA.health.checks) expect(document.getElementById(`health-${c.id.replace(/_/g, '-')}`)?.textContent, c.id).toContain(c.label)
    expect(within(document.getElementById('health-sign-in')!).getByText('Not checked')).toBeTruthy()
    expect(within(document.getElementById('health-database')!).getByText('Working')).toBeTruthy()
    expect(within(document.getElementById('health-jobs')!).getByText('Check')).toBeTruthy()
    expect(screen.getByText('Keys are kept in the host settings and are never shown or typed here.')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Storage and use' }).textContent).toContain('212 MB')
  })

  it('a role that looks only is told so, and Controls offers it no Site settings', async () => {
    draw(DATA, false)
    expect(screen.getByText('You can look at everything here. Only an admin with the second sign-in step can change a control.')).toBeTruthy()
    await press(screen.getByRole('tab', { name: 'Controls' }))
    expect(screen.queryByRole('link', { name: 'Site settings' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Audit log' })).toBeTruthy()
  })

  it('an admin sees Site settings on Controls, and no person or address anywhere', async () => {
    const { container } = draw()
    await press(screen.getByRole('tab', { name: 'Controls' }))
    expect(screen.getByRole('link', { name: 'Site settings' }).getAttribute('href')).toBe('/admin/site-settings')
    expect(container.textContent).not.toContain('@')
  })

  it('Controls lists who holds admin with the second sign-in step in words, and leaves the card out when the list is not sent', async () => {
    draw()
    await press(screen.getByRole('tab', { name: 'Controls' }))
    const card = screen.getByRole('region', { name: 'Who holds admin' })
    expect(within(card).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Made Up WebmasterAdminSecond step: on',
      'Made Up SecretaryAdminSecond step: not set up',
      'Made Up WatcherObserver (looks only)Second step: not known',
    ])
    cleanup()
    draw(CALM, false)
    await press(screen.getByRole('tab', { name: 'Controls' }))
    expect(screen.queryByRole('region', { name: 'Who holds admin' })).toBeNull()
  })
})

describe('the Pauses card', () => {
  const openControls = () => press(screen.getByRole('tab', { name: 'Controls' }))
  const dialog = () => screen.getByRole('dialog')

  it('the Summary lists what is paused and opens Controls at that pause', async () => {
    draw()
    const paused = screen.getByRole('region', { name: 'Paused now · 1' })
    expect(within(paused).getByText('All newsletter and group email')).toBeTruthy()
    await press(within(paused).getByRole('button', { name: /See in Controls/ }))
    await waitFor(() => expect(document.activeElement?.id).toBe('control-emailPaused'))
    expect(within(document.getElementById('control-emailPaused')!).getByText('Paused')).toBeTruthy()
    expect(within(document.getElementById('control-paymentsPaused')!).getByText('Running')).toBeTruthy()
  })

  it('a role that looks only sees how each pause stands and gets no button', async () => {
    draw(DATA, false)
    await openControls()
    expect(screen.getByText('Only an admin can change a pause.')).toBeTruthy()
    expect(screen.getByText('Pause online payments')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Pause|^Turn back on/ })).toBeNull()
  })

  it('an admin without the second sign-in step gets no button either, and is told why', async () => {
    draw(DATA, true, false)
    await openControls()
    expect(screen.getByText('Sign in with your second sign-in step to change a pause.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Pause|^Turn back on/ })).toBeNull()
  })

  it('pausing asks first: it says what stops and what visitors are told, and will not go on without a reason', async () => {
    draw()
    await openControls()
    await press(screen.getByRole('button', { name: 'Pause: online payments' }))
    expect(within(dialog()).getByRole('heading', { name: 'Pause online payments?' })).toBeTruthy()
    expect(dialog().textContent).toContain('Visitors are told: “Online payment is paused for a short while.”')
    expect(dialog().textContent).toContain('Your name, the time and your reason go in the log.')
    const go = within(dialog()).getByRole('button', { name: 'Pause it' }) as HTMLButtonElement
    expect(go.disabled).toBe(true)
    fireEvent.change(within(dialog()).getByLabelText('Reason (required)'), { target: { value: '   ' } })
    expect(go.disabled).toBe(true)
    expect(calls).toEqual([])
  })

  it('Cancel changes nothing', async () => {
    draw()
    await openControls()
    await press(screen.getByRole('button', { name: 'Pause: online payments' }))
    fireEvent.change(within(dialog()).getByLabelText('Reason (required)'), { target: { value: 'A made-up reason' } })
    await press(within(dialog()).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls).toEqual([])
  })

  it('with a reason, the confirm button sends the one change with its reason', async () => {
    draw()
    await openControls()
    await press(screen.getByRole('button', { name: 'Pause: online payments' }))
    fireEvent.change(within(dialog()).getByLabelText('Reason (required)'), { target: { value: '  Card errors at checkout.  ' } })
    await press(within(dialog()).getByRole('button', { name: 'Pause it' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls).toEqual([{ url: '/api/admin/site-settings', method: 'PATCH', body: { name: 'paymentsPaused', value: 'on', reason: 'Card errors at checkout.' } }])
  })

  it('turning a pause back on asks too, and needs no reason', async () => {
    draw()
    await openControls()
    await press(screen.getByRole('button', { name: 'Turn back on: all newsletter and group email' }))
    expect(within(dialog()).getByLabelText('Reason (optional)')).toBeTruthy()
    await press(within(dialog()).getByRole('button', { name: 'Turn it back on' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls).toEqual([{ url: '/api/admin/site-settings', method: 'PATCH', body: { name: 'emailPaused', value: 'off' } }])
  })

  it('the message for visitors is shown, and an admin can change it after a confirm step; Cancel saves nothing', async () => {
    draw()
    await openControls()
    expect(document.getElementById('control-paymentsPaused')!.textContent).toContain('Visitors are told: “Online payment is paused for a short while.”')
    await press(screen.getByRole('button', { name: 'Change the message: online payments' }))
    expect(within(dialog()).getByRole('heading', { name: 'What visitors are told: online payments' })).toBeTruthy()
    fireEvent.change(within(dialog()).getByLabelText(/^Your words/), { target: { value: '  Card payments are back at 6 PM.  ' } })
    await press(within(dialog()).getByRole('button', { name: 'Cancel' }))
    expect(calls).toEqual([])
    await press(screen.getByRole('button', { name: 'Change the message: online payments' }))
    fireEvent.change(within(dialog()).getByLabelText(/^Your words/), { target: { value: '  Card payments are back at 6 PM.  ' } })
    await press(within(dialog()).getByRole('button', { name: 'Save the message' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls).toEqual([{ url: '/api/admin/site-settings', method: 'PUT', body: { name: 'pauseWords.paymentsPaused', value: 'Card payments are back at 6 PM.' } }])
  })

  it('nobody who cannot change a pause can change its message, and the pause of email has none', async () => {
    draw(DATA, false)
    await openControls()
    expect(screen.queryByRole('button', { name: /Change the message/ })).toBeNull()
    cleanup()
    draw()
    await openControls()
    expect(screen.queryByRole('button', { name: /Change the message: all newsletter/ })).toBeNull()
  })

  it('a refusal from the server is shown in its own words and the step stays open', async () => {
    answerStatus = 403
    draw()
    await openControls()
    await press(screen.getByRole('button', { name: 'Pause: online payments' }))
    fireEvent.change(within(dialog()).getByLabelText('Reason (required)'), { target: { value: 'A reason' } })
    await press(within(dialog()).getByRole('button', { name: 'Pause it' }))
    await waitFor(() => expect(within(dialog()).getByRole('alert').textContent).toBe('Sign in with your second sign-in step.'))
  })
})

describe('the Run a job by hand card', () => {
  const openControls = () => press(screen.getByRole('tab', { name: 'Controls' }))
  const dialog = () => screen.getByRole('dialog')

  it('lists each job with what it does, and asks before it runs; Cancel runs nothing', async () => {
    draw()
    await openControls()
    const card = screen.getByRole('region', { name: 'Run a job by hand' })
    expect(card.textContent).toContain('Membership expiry sweep')
    await press(within(card).getByRole('button', { name: 'Run now: Membership expiry sweep' }))
    expect(within(dialog()).getByRole('heading', { name: 'Run now: Membership expiry sweep?' })).toBeTruthy()
    expect(dialog().textContent).toContain('Your name, the time and how it went go in the log.')
    await press(within(dialog()).getByRole('button', { name: 'Cancel' }))
    expect(calls).toEqual([])
  })

  it('the confirm button sends the one job and the page says how the run went', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : null })
      return new Response(JSON.stringify({ job: 'daily:membership_expiry', label: 'Membership expiry sweep', outcome: 'ok', detail: 'Run by hand. 2 memberships marked expired.' }), { status: 200 })
    }))
    draw()
    await openControls()
    await press(screen.getByRole('button', { name: 'Run now: Membership expiry sweep' }))
    await press(within(dialog()).getByRole('button', { name: 'Run it now' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls).toEqual([{ url: '/api/admin/control-room', method: 'POST', body: { action: 'run_job', job: 'daily:membership_expiry' } }])
    expect(within(screen.getByRole('region', { name: 'Run a job by hand' })).getByRole('status').textContent).toBe('Membership expiry sweep: Ran. Run by hand. 2 memberships marked expired.')
  })

  it('a role that looks only, and an admin without the second sign-in step, get no Run now', async () => {
    draw(DATA, false)
    await openControls()
    expect(screen.queryByRole('button', { name: /^Run now/ })).toBeNull()
    cleanup()
    draw(DATA, true, false)
    await openControls()
    expect(screen.queryByRole('button', { name: /^Run now/ })).toBeNull()
    expect(screen.getAllByText('Sign in with your second sign-in step to change a control.').length).toBeGreaterThan(0)
  })

  it('the card is left out when no job is offered', async () => {
    draw(CALM)
    await openControls()
    expect(screen.queryByRole('region', { name: 'Run a job by hand' })).toBeNull()
  })
})

describe('the Scheduled changes card', () => {
  const openControls = () => press(screen.getByRole('tab', { name: 'Controls' }))
  const dialog = () => screen.getByRole('dialog')
  const card = () => screen.getByRole('region', { name: 'Scheduled changes' })

  it('the Summary lists what is coming up and opens Controls at that change', async () => {
    draw()
    const coming = screen.getByRole('region', { name: 'Coming up · 1' })
    expect(coming.textContent).toContain('Results button on Tournaments: On')
    expect(coming.textContent).toContain('Sunday, January 4, 2099 at 8:00 AM, Central time')
    await press(within(coming).getByRole('button', { name: /See in Controls/ }))
    await waitFor(() => expect(document.activeElement?.id).toBe('control-schedule-tournamentResults'))
  })

  it('a calm day has no Coming up list', () => {
    draw(CALM)
    expect(screen.queryByRole('region', { name: /Coming up/ })).toBeNull()
  })

  it('will not schedule until a day, a time and a reason are given, then asks, and sends the one change with its Central day and time', async () => {
    draw()
    await openControls()
    const go = within(card()).getByRole('button', { name: 'Schedule it' }) as HTMLButtonElement
    expect(go.disabled).toBe(true)
    fireEvent.change(within(card()).getByLabelText('Switch or pause'), { target: { value: 'paymentsPaused' } })
    fireEvent.change(within(card()).getByLabelText('Change it to'), { target: { value: 'on' } })
    fireEvent.change(within(card()).getByLabelText('Day'), { target: { value: '2099-06-05' } })
    fireEvent.change(within(card()).getByLabelText('Time (Central)'), { target: { value: '18:00' } })
    expect(go.disabled).toBe(true)
    fireEvent.change(within(card()).getByLabelText('Reason (required)'), { target: { value: '  Planned bank work.  ' } })
    expect(go.disabled).toBe(false)
    await press(go)
    expect(dialog().textContent).toContain('Pause online payments becomes On on 2099-06-05 at 18:00, Central time.')
    expect(calls).toEqual([])
    await press(within(dialog()).getByRole('button', { name: 'Schedule it' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls).toEqual([{ url: '/api/admin/site-settings', method: 'PATCH', body: { name: 'paymentsPaused', value: 'on', reason: 'Planned bank work.', day: '2099-06-05', time: '18:00' } }])
  })

  it('Cancel on a waiting change asks first; Keep it sends nothing, and the confirm button sends the cancel', async () => {
    draw()
    await openControls()
    await press(within(card()).getByRole('button', { name: /^Cancel ?the change to Results button on Tournaments$/ }))
    expect(dialog().textContent).toContain('It will stay as it is.')
    await press(within(dialog()).getByRole('button', { name: 'Keep it' }))
    expect(calls).toEqual([])
    await waitFor(() => expect(within(card()).queryByRole('button', { name: /^Cancel ?the change to Results button on Tournaments$/ })).not.toBeNull())
    await press(within(card()).getByRole('button', { name: /^Cancel ?the change to Results button on Tournaments$/ }))
    await press(within(dialog()).getByRole('button', { name: 'Cancel the change' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls).toEqual([{ url: '/api/admin/site-settings', method: 'DELETE', body: { name: 'tournamentResults' } }])
  })

  it('a role that looks only sees what is waiting, with no form and no Cancel', async () => {
    draw(DATA, false)
    await openControls()
    expect(card().textContent).toContain('Results button on Tournaments: On')
    expect(within(card()).queryByRole('button')).toBeNull()
    expect(within(card()).queryByLabelText('Day')).toBeNull()
  })

  it('the card is left out when nothing can be scheduled', async () => {
    draw(CALM)
    await openControls()
    expect(screen.queryByRole('region', { name: 'Scheduled changes' })).toBeNull()
  })
})

describe('the fuller wellness view', () => {
  const FULL: ControlRoomResponse = { ...DATA, wellness: { ...DATA.wellness, memberships: { ...DATA.wellness.memberships, joined30: 5, renewed30: 9 }, failedPayments: { count: 3, latestAt: '2026-12-18 15:00:00' } } }

  it('without it, the page draws as before: joined and renewed together, and stuck payments alone', async () => {
    draw()
    await press(screen.getByRole('tab', { name: 'Wellness' }))
    expect(screen.getByRole('region', { name: 'Memberships' }).textContent).toContain('Joined or renewed14')
    expect(screen.getByRole('region', { name: 'Stuck payments · 2' })).toBeTruthy()
    expect(document.getElementById('wellness-failed')).toBeNull()
  })

  it('with it, joins and renewals are counted apart and failed payments sit beside the stuck ones', async () => {
    draw(FULL)
    expect(within(screen.getByRole('region', { name: /Worth a look this week/ })).getByText('3 payments failed in the last 30 days')).toBeTruthy()
    expect(screen.getByText('5 joined, 9 renewed and 6 lapsed in the last 30 days.')).toBeTruthy()
    await press(screen.getByRole('button', { name: 'See in Wellness: 3 payments failed in the last 30 days' }))
    await waitFor(() => expect(document.activeElement?.id).toBe('wellness-payments'))
    const members = screen.getByRole('region', { name: 'Memberships' }).textContent
    expect(members).toContain('Joined5')
    expect(members).toContain('Renewed9')
    expect(members).not.toContain('Joined or renewed14')
    expect(screen.getByRole('region', { name: 'Stuck or failed payments · 5' }).textContent).toContain('3 failed in the last 30 days')
  })
})

describe('the menu', () => {
  it('has a Site health row first in the Site group, now that the switch is on', () => {
    expect(FEATURES.controlRoom).toBe(true)
    const site = homeGroups('Email', true).find((g) => g.label === 'Site')!
    expect(site.items.map((i) => [i.id, i.label])).toEqual([['site-health', 'Site health'], ['site', 'Scheduled jobs']])
  })
})
