// test/unit/site-watch.test.ts
//
// The checks behind .github/workflows/site-watch.yml: each warning fires when its thing has stopped, and stays quiet
// when it has not. Nothing here reaches a network or a database.
import { describe, expect, it } from 'vitest'
import { EXPECTED_INTERVAL_DAYS } from '../../functions/utils/admin/automations'
import { d1Query, databaseId, EXPECTED_DAYS, jobChecks, QUERIES, report, run, siteChecks } from '../../scripts/watch/watch.mjs'

type Result = { level: string; name: string; text: string }

const NOW = Date.parse('2026-03-10T13:00:00Z')
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString().replace('T', ' ').slice(0, 19)
const failed = (results: Result[]) => results.filter((r) => r.level === 'fail').map((r) => r.name)

interface Site {
  health?: [number, string]
  home?: [number, string]
  news?: [number, string]
  facebook?: [number, string]
}

const posts = (hours: number) => [{ createdAt: ago(hours) }]
const GOOD: Required<Site> = {
  health: [200, '{"status":"ok"}'],
  home: [200, '<div id="root"></div>'],
  news: [200, '{"latest":{"items":[]}}'],
  facebook: [200, JSON.stringify({ posts: posts(24) })],
}

async function site(change: Site) {
  const answers = { ...GOOD, ...change }
  const get = async (url: string, init: { method: string }) => {
    expect(init.method).toBe('GET')
    const path = new URL(url).pathname
    const key = path === '/' ? 'home' : path === '/api/facebook-posts' ? 'facebook' : (path.slice(5) as 'health' | 'news')
    const [status, body] = answers[key]
    return new Response(body, { status })
  }
  return (await siteChecks({ get: get as unknown as typeof fetch, wait: async () => undefined, now: NOW })) as Result[]
}

const stale = (hours: number) => ({ facebook: [200, JSON.stringify({ posts: posts(24), stale: true, cachedAt: ago(hours) })] as [number, string] })

describe('the live site', () => {
  it('a healthy site fails nothing', async () => {
    expect(failed(await site({}))).toEqual([])
  })

  it.each([
    ['Health', { health: [500, ''] }],
    ['Home page', { home: [200, 'a parked page'] }],
    ['News page', { news: [500, ''] }],
    ['Facebook copy', { facebook: [424, '{"error":"x"}'] }],
    ['News freshness', { facebook: [200, JSON.stringify({ posts: posts(31 * 24) })] }],
    ['Facebook copy', stale(25)],
  ] as [string, Site][])('%s fails', async (name, change) => {
    expect(failed(await site(change))).toContain(name)
  })

  it('a saved copy less than a day old only warns', async () => {
    const results = await site(stale(5))
    expect(failed(results)).toEqual([])
    expect(results.find((r) => r.name === 'Facebook copy')?.level).toBe('note')
  })

  it('a site that does not answer fails every check', async () => {
    const get = async () => { throw new TypeError('no network') }
    const results = (await siteChecks({ get: get as unknown as typeof fetch, wait: async () => undefined, now: NOW })) as Result[]
    expect(failed(results)).toEqual(['Health', 'Home page', 'News page', 'Facebook copy'])
  })
})

type Rows = Record<string, unknown>[]
const QUIET: Record<keyof typeof QUERIES, Rows> = {
  daily: [{ newest: ago(1) }],
  notSent: [{ n: 0 }],
  runs: [{ job: 'club_report_clock', started_at: ago(1), finished_at: ago(1), outcome: 'ok', seen_at: null }],
  listing: [{ newest: ago(7) }],
  mail: [{ newest: ago(2), failed: 0 }],
}

async function jobs(change: Partial<Record<keyof typeof QUERIES, Rows>>) {
  const answers = { ...QUIET, ...change }
  const query = async (sql: string) => answers[(Object.keys(QUERIES) as (keyof typeof QUERIES)[]).find((k) => QUERIES[k] === sql)!]
  return (await jobChecks({ query, now: NOW })) as Result[]
}

const lastRun = (row: Record<string, unknown>) => ({ runs: [{ job: 'club_report_clock', started_at: ago(5), finished_at: ago(5), outcome: 'ok', seen_at: null, ...row }] })

describe('the scheduled jobs', () => {
  it('jobs that ran fail nothing', async () => {
    expect(failed(await jobs({}))).toEqual([])
  })

  it.each([
    ['Daily emails', { daily: [{ newest: ago(51) }] }],
    ['Daily emails', { daily: [{ newest: null }] }],
    ['Emails not sent', { notSent: [{ n: 3 }] }],
    ['Job club_report_clock', lastRun({ outcome: 'failed' })],
    ['Job club_report_clock', lastRun({ outcome: 'partial' })],
    ['Job club_report_clock', lastRun({ outcome: 'failed', finished_at: null })],
    ['Job club_monthly_check', lastRun({ job: 'club_monthly_check', started_at: ago(36 * 24) })],
    ['Listing sync', { listing: [{ newest: ago(37) }] }],
    ['Mail archive', { mail: [{ newest: ago(8 * 24), failed: 0 }] }],
    ['Mail forwarding', { mail: [{ newest: ago(1), failed: 3 }] }],
  ] as [string, Partial<Record<keyof typeof QUERIES, Rows>>][])('%s fails', async (name, change) => {
    expect(failed(await jobs(change))).toEqual([name])
  })

  it('a failure marked seen, a run still going and an empty archive fail nothing', async () => {
    expect(failed(await jobs(lastRun({ outcome: 'failed', seen_at: ago(1) })))).toEqual([])
    expect(failed(await jobs(lastRun({ outcome: 'failed', started_at: ago(0), finished_at: null })))).toEqual([])
    expect(failed(await jobs({ mail: [{ newest: null, failed: 0 }] }))).toEqual([])
  })

  it('a database that cannot be read fails every check', async () => {
    const results = (await jobChecks({ query: async () => { throw new Error('Cloudflare answered 403') }, now: NOW })) as Result[]
    expect(failed(results)).toHaveLength(5)
  })

  it('every query only reads', async () => {
    for (const sql of Object.values(QUERIES)) expect(sql).toMatch(/^SELECT\b/)
    const query = d1Query({ account: 'a', token: 't', database: 'd', get: (async () => new Response('{}')) as unknown as typeof fetch })
    await expect(query('DELETE FROM members')).rejects.toThrow('only SELECT')
    await expect(query('SELECT 1')).rejects.toThrow('Cloudflare answered 200')
  })

  it('without the secrets the check is skipped and passes', async () => {
    expect(await run('jobs', {})).toBe(0)
  })

  it('knows the live database and the same expected intervals as the admin home', () => {
    expect(databaseId()).toMatch(/^[0-9a-f-]{36}$/)
    expect(EXPECTED_DAYS).toEqual(EXPECTED_INTERVAL_DAYS)
  })

  it('a failed check ends the run with an error', () => {
    const lines: string[] = []
    const code = report([{ level: 'fail', name: 'Health', text: 'down' }], { log: (l: string) => lines.push(l), summary: undefined })
    expect(code).toBe(1)
    expect(lines).toEqual(['::error::Health: down'])
  })
})
