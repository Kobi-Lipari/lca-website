// @vitest-environment jsdom
//
// Group email's Not delivered panel (decision 107), src/areas/admin/components/NotDeliveredPanel.tsx, with every call
// answered by a stand-in for fetch: the list whole, each reason in words, each date with its weekday, the bounce rate
// beside Clear with its plain line, the confirm step before a clear, the answer after it, a spam report with no Clear,
// and the empty list. And the shared rules of domain/mail/notDelivered.ts: the start, the rate and the time words.
// Every address here is made up.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bounceRatePercent, NOT_DELIVERED_SINCE, storedTimeWords } from '@domain/mail/notDelivered'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))

const { NotDeliveredPanel } = await import('@/areas/admin/components/NotDeliveredPanel')

const ROWS = [
  { address: 'spam-one@example.org', reason: 'complaint', detail: null, at: '2026-12-02 15:30:00', clearable: false },
  { address: 'gone-one@example.org', reason: 'bounce', detail: 'NoEmail', at: '2026-12-01 01:00:00', clearable: true },
  { address: 'stopped-one@example.org', reason: 'admin', detail: null, at: '2026-11-30 18:00:00', clearable: true },
]
let rows = ROWS
let calls: Array<{ url: string; method: string; body?: string }> = []
const answer = () => ({ since: NOT_DELIVERED_SINCE, addresses: rows, more: false, bounceRate: { bounces: 3, sent: 372, percent: 0.8 } })

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)))

beforeEach(() => {
  rows = ROWS
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body as string | undefined })
    if (url === '/api/admin/mail/not-delivered/clear') {
      rows = rows.filter((r) => r.address !== 'gone-one@example.org')
      return new Response(JSON.stringify({ cleared: { address: 'gone-one@example.org', reason: 'bounce' } }), { status: 200 })
    }
    return new Response(JSON.stringify(answer()), { status: 200 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the shared rules', () => {
  it('starts on Friday, November 27, 2026 at 9:29 PM Central', () => {
    expect(storedTimeWords(NOT_DELIVERED_SINCE)).toBe('Friday, November 27, 2026 at 9:29 PM')
    expect(storedTimeWords('not a time')).toBeNull()
  })

  it('gives the rate with one decimal, and none before a message has gone', () => {
    expect(bounceRatePercent(3, 372)).toBe(0.8)
    expect(bounceRatePercent(2, 40)).toBe(5)
    expect(bounceRatePercent(0, 0)).toBeNull()
  })
})

describe('the panel', () => {
  it('lists each address whole, its reason in words and its date with a weekday, and the rate with its plain line', async () => {
    render(<NotDeliveredPanel />)
    await settle()
    const panel = screen.getByRole('region', { name: 'Not delivered' })
    for (const row of ROWS) expect(within(panel).getByText(row.address)).toBeTruthy()
    for (const words of ['Bounced', 'Stopped by an LCA admin', 'Marked as spam', 'The address does not exist.']) expect(within(panel).getByText(words)).toBeTruthy()
    expect(within(panel).getByText('Monday, November 30, 2026 at 7:00 PM')).toBeTruthy()
    expect(within(panel).getByText('Monday, November 30, 2026 at 12:00 PM')).toBeTruthy()
    expect(within(panel).getByText('Wednesday, December 2, 2026 at 9:30 AM')).toBeTruthy()
    expect(within(panel).getByText('Bounce rate Amazon watches: 0.8%')).toBeTruthy()
    expect(panel.textContent).toContain('3 bounces in 372 messages sent to lists and groups since Friday, November 27, 2026 at 9:29 PM.')
    expect(panel.textContent).toContain('Clearing an address that is still dead sends mail to it again, and each bounce raises this rate.')
    // Clear for a bounce and a stop, none for a spam report.
    expect(within(panel).getAllByRole('button', { name: /^Clear / }).map((b) => b.getAttribute('aria-label'))).toEqual(['Clear gone-one@example.org', 'Clear stopped-one@example.org'])
    expect(panel.textContent).not.toMatch(/[\u2013\u2014]/)
    // A spam report is said to stop only what it stops.
    expect(panel.textContent).toContain('the list it came from stops, and so do lists other than the LCA newsletter and LCA tournament email')
    // The status region is there before anything is said in it, so a reader announces what comes.
    expect(within(panel).getByRole('status').textContent).toBe('')
  })

  it('asks before clearing, keeps the address on "Keep it", and clears it on "Yes, clear it"', async () => {
    render(<NotDeliveredPanel />)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Clear gone-one@example.org' }))
    expect(screen.getByText(/Clear gone-one@example.org\? Mail will go to it again\./)).toBeTruthy()
    expect(document.activeElement?.textContent).toContain('Clear gone-one@example.org?')
    expect(screen.getByText(/the bounce rate, 0\.8% now, rises\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    await settle()
    expect(calls.filter((c) => c.method === 'POST')).toEqual([])
    // The focus goes back to the row's own Clear button, not to the top of the page.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear gone-one@example.org' }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear gone-one@example.org' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yes, clear it' })) })
    await settle()
    expect(calls.filter((c) => c.method === 'POST')).toEqual([{ url: '/api/admin/mail/not-delivered/clear', method: 'POST', body: JSON.stringify({ address: 'gone-one@example.org' }) }])
    expect(screen.getByRole('status').textContent).toBe('gone-one@example.org was cleared. Mail goes to it again.')
    expect(document.activeElement).toBe(screen.getByRole('status'))
    expect(screen.queryByText('gone-one@example.org')).toBeNull()
  })

  it('says so plainly when every address is getting mail', async () => {
    rows = []
    render(<NotDeliveredPanel />)
    await settle()
    expect(screen.getByText('Every address is getting mail. Nothing has bounced or been marked as spam since Friday, November 27, 2026 at 9:29 PM.')).toBeTruthy()
  })
})
