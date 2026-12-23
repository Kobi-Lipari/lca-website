// @vitest-environment jsdom
//
// The Site health page (controlRoom), drawn from fixed made-up data: the one line at the top; the Summary tab that
// opens first with only what needs a look, each line opening the right tab at the right place; every check on Health
// with its state in words, when its trouble began and how to fix it; the wellness numbers; and that a role that looks
// only is told so and gets no button that changes anything. With the switch off, as it ships, Admin has no row for it.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
      check('database', 'core', 'Database', 'ok', 'Answered in 4 ms.'),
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
}) as ControlRoomResponse

const CALM: ControlRoomResponse = {
  ...DATA,
  health: { ...DATA.health, overall: 'ok', needLook: 0, checks: DATA.health.checks.map((c) => (c.state === 'ok' || c.state === 'unknown' ? c : { ...c, state: 'ok', since: null, fix: [] })) },
  wellness: { ...DATA.wellness, memberships: { ...DATA.wellness.memberships, lapsing30: 0 }, stuckPayments: { count: 0, oldestSince: null }, messages: { open: 0, waitingLong: 0, oldestSince: null }, stale: { clubs: 0, events: 0 } },
}

const draw = (data: ControlRoomResponse = DATA, canChange = true) =>
  render(<MemoryRouter><SiteHealth data={data} automations={{ needLook: 0, jobs: [] }} canChange={canChange} siteSettings={canChange} /></MemoryRouter>)

/** A press as the tabs and the buttons both hear it. */
const press = async (el: HTMLElement) => {
  fireEvent.mouseDown(el, { button: 0 })
  fireEvent.click(el)
  await Promise.resolve()
}

afterEach(() => cleanup())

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
    expect(screen.getByRole('status').textContent).toContain('2 things need a look. Everything else is working.')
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
})

describe('the menu', () => {
  it('has no Site health row while the switch is off, as it ships', () => {
    expect(FEATURES.controlRoom).toBe(false)
    expect(homeGroups('Email', true).flatMap((g) => g.items).map((i) => i.id)).not.toContain('site-health')
  })
})
