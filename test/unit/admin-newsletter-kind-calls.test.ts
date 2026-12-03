// test/unit/admin-newsletter-kind-calls.test.ts
//
// The Newsletter page's calls take the kind of letter (WS16 part 3, change E):
// each call in src/areas/admin/api.ts that the page makes asks with no
// query for the newsletter, byte for byte the request it made before the
// kinds, and with ?kind=tournament for a club tournament announcement; the
// events read names the tournament kind itself. The save carries
// takeEventFacts only when it is given, and the Start its event and club.
// Every call is answered by a stand-in for fetch that keeps what was asked.
// Every name, word and number here is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))

const api = await import('@/lib/api')

interface Asked {
  url: string
  method: string
  body: string | null
}
let calls: Asked[] = []
let answer: { status: number; body: unknown } = { status: 200, body: {} }

beforeEach(() => {
  calls = []
  answer = { status: 200, body: {} }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body === undefined ? null : String(init.body) })
      return new Response(JSON.stringify(answer.body), { status: answer.status })
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

const named = { issueId: 'sample-letter-1', version: 3 }
const words = { id: 'sample-letter-1', version: 3, monthLabel: 'December 2026', subject: 'Sample subject', preheader: '', bodyHtml: '<p>Sample words</p>' }

/** Each call the page makes, made for a kind (none given for the newsletter's own), with the path it asks and its method. */
const CALLS: Array<{ name: string; path: string; method: string; make: (kind?: 'newsletter' | 'tournament') => Promise<unknown>; answer?: unknown; status?: number }> = [
  { name: 'the count', path: '/api/admin/mail/newsletter', method: 'GET', make: (kind) => api.getNewsletter(kind) },
  { name: 'stop', path: '/api/admin/mail/newsletter/stop', method: 'POST', make: (kind) => api.stopNewsletter(kind) },
  { name: 'the letter', path: '/api/admin/mail/newsletter/issue', method: 'GET', make: (kind) => api.getNewsletterIssue(kind) },
  { name: 'a save', path: '/api/admin/mail/newsletter/issue', method: 'PUT', make: (kind) => api.saveNewsletterIssue(words, undefined, kind) },
  { name: 'a start', path: '/api/admin/mail/newsletter/issue/start', method: 'POST', make: (kind) => api.startNewsletterIssue({ from: 'blank', monthLabel: 'December 2026' }, kind) },
  { name: 'the last letters', path: '/api/admin/mail/newsletter/issues', method: 'GET', make: (kind) => api.getLastNewsletters(kind) },
  { name: 'the templates', path: '/api/admin/mail/newsletter/templates', method: 'GET', make: (kind) => api.getNewsletterTemplates(kind) },
  {
    name: 'a template saved',
    path: '/api/admin/mail/newsletter/templates',
    method: 'POST',
    make: (kind) => api.saveNewsletterTemplate({ name: 'Sample template', bodyHtml: '<p>Sample</p>' }, kind),
    answer: { template: { id: 'sample-template-1', name: 'Sample template', savedAt: '2026-12-02 15:00:00', by: null, version: 1 } },
  },
  { name: 'a template renamed', path: '/api/admin/mail/newsletter/templates', method: 'PUT', make: (kind) => api.renameNewsletterTemplate({ id: 'sample-template-1', version: 1, name: 'Sample name' }, kind), answer: { template: {} } },
  { name: 'a template removed', path: '/api/admin/mail/newsletter/templates', method: 'DELETE', make: (kind) => api.removeNewsletterTemplate({ id: 'sample-template-1', version: 1 }, kind) },
  { name: 'a test', path: '/api/admin/mail/newsletter/test', method: 'POST', make: (kind) => api.sendNewsletterIssueTest(named, kind), answer: { sent: true, to: 'player.one@audience.test.lca' } },
  { name: 'a send', path: '/api/admin/mail/newsletter/issue/send', method: 'POST', make: (kind) => api.sendNewsletterIssue(named, kind), answer: { campaignId: 'sample-send-1', totalRecipients: 8, status: 'sending' }, status: 201 },
  { name: 'a time', path: '/api/admin/mail/newsletter/issue/schedule', method: 'POST', make: (kind) => api.scheduleNewsletterIssue({ ...named, day: '2026-12-07', time: '09:00' }, kind), answer: { version: 4, schedule: null } },
  { name: '"Do not send it"', path: '/api/admin/mail/newsletter/issue/schedule', method: 'DELETE', make: (kind) => api.scheduleNewsletterIssue({ ...named, stop: true }, kind), answer: { version: 4, schedule: null } },
]

describe('each call the page makes, by kind', () => {
  it.each(CALLS)('$name asks $path with no query for the newsletter, given or not, and with ?kind=tournament for an announcement', async (call) => {
    answer = { status: call.status ?? 200, body: call.answer ?? {} }
    await call.make().catch(() => {})
    await call.make('newsletter').catch(() => {})
    await call.make('tournament').catch(() => {})
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([`${call.method} ${call.path}`, `${call.method} ${call.path}`, `${call.method} ${call.path}?kind=tournament`])
    // The body is the same whatever the kind: the kind is in the address alone.
    expect(calls[2].body).toBe(calls[0].body)
    expect(calls[1].body).toBe(calls[0].body)
  })

  it('a save sends the newsletter\'s body as it did before the kinds, with no takeEventFacts, and takeEventFacts only when given', async () => {
    await api.saveNewsletterIssue(words)
    await api.saveNewsletterIssue({ ...words, takeEventFacts: true }, undefined, 'tournament')
    expect(JSON.parse(calls[0].body ?? '')).toEqual(words)
    expect(calls[0].body).toBe(JSON.stringify(words))
    expect(JSON.parse(calls[1].body ?? '')).toEqual({ ...words, takeEventFacts: true })
  })

  it('a save as the page goes keeps its headers and keepalive, and its kind', async () => {
    const init: Array<RequestInit | undefined> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, given?: RequestInit) => {
        calls.push({ url, method: given?.method ?? 'GET', body: null })
        init.push(given)
        return new Response('{}', { status: 200 })
      }),
    )
    await api.saveNewsletterIssue(words, { headers: { Authorization: 'Bearer sample' }, keepalive: true }, 'tournament')
    expect(calls[0].url).toBe('/api/admin/mail/newsletter/issue?kind=tournament')
    expect(init[0]?.keepalive).toBe(true)
    expect(init[0]?.headers).toEqual({ Authorization: 'Bearer sample' })
  })

  it('a Start of an announcement carries its event and, for a partner listing, its club', async () => {
    answer = { status: 201, body: { issue: null, state: 'none', lastSavedBy: null, lastSavedAt: null } }
    await api.startNewsletterIssue({ from: 'club-tournament', monthLabel: 'December 2026', event: { kind: 'listing', id: 'sample-listing-1' }, clubId: 'sample-club-1' }, 'tournament')
    expect(calls[0].url).toBe('/api/admin/mail/newsletter/issue/start?kind=tournament')
    expect(JSON.parse(calls[0].body ?? '')).toEqual({ from: 'club-tournament', monthLabel: 'December 2026', event: { kind: 'listing', id: 'sample-listing-1' }, clubId: 'sample-club-1' })
  })
})

describe('the events read', () => {
  it('asks GET .../issue/start?kind=tournament and answers the events as the server gives them', async () => {
    const events = [
      { kind: 'tournament', id: 'sample-event-1', name: 'Sample Winter Open', startDate: '2027-01-09', endDate: '2027-01-10', city: 'Sample City', clubId: 'sample-club-1', clubName: 'Example Chess Club', announcements: 0, available: true, note: null },
    ]
    answer = { status: 200, body: { events } }
    expect(await api.getAnnouncementEvents()).toEqual({ events })
    expect(calls).toEqual([{ url: '/api/admin/mail/newsletter/issue/start?kind=tournament', method: 'GET', body: null }])
  })

  it('throws the server\'s words for a refusal', async () => {
    answer = { status: 404, body: { error: 'Not found' } }
    await expect(api.getAnnouncementEvents()).rejects.toThrow('Not found')
  })
})

describe('kindQuery', () => {
  it('is empty for the newsletter and ?kind=tournament for an announcement', () => {
    expect(api.kindQuery('newsletter')).toBe('')
    expect(api.kindQuery('tournament')).toBe('?kind=tournament')
  })
})
