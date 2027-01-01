// test/integration/clearinghouse-sync.test.ts
//
// The listing sync (workers/clearinghouse-sync): a sheet that is empty, unreadable or much smaller than the site's list
// changes nothing; one row that cannot be used or written does not stop the others; and each run leaves its record.
// The sheet is stood in for here. Every event is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import sync, { type Env } from '../../workers/clearinghouse-sync/index'

const row = (name: unknown, more: Record<string, unknown> = {}) => ({
  name, start_date: '2027-05-01', end_date: '', organizer: '', city: 'Houma', state: 'LA', venue: '', rating_system: '', eligibility: '', contact: '', link: '', status: '', ...more,
})
const NAMES = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot']
const FULL = NAMES.map((n) => row(n))

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })
beforeEach(async () => {
  await env.DB.prepare('DELETE FROM clearinghouse').run()
  await env.DB.prepare('DELETE FROM automation_runs').run()
})

/** One run on a sheet that answers `body`, every stored row made a day old first. */
async function run(body: unknown, more: Partial<Env> = {}, status = 200) {
  await env.DB.prepare(`UPDATE clearinghouse SET synced_at = datetime('now', '-1 day')`).run()
  globalThis.fetch = (async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as typeof fetch
  await sync.scheduled({} as ScheduledEvent, { DB: env.DB, CLEARINGHOUSE_JSON_URL: 'https://sheet.test', ...more })
}
const names = async () => (await env.DB.prepare('SELECT name FROM clearinghouse ORDER BY name').all<{ name: string }>()).results.map((r) => r.name)
const fresh = async () => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM clearinghouse WHERE synced_at > datetime('now', '-1 hour')`).first<{ n: number }>())!.n
const last = () => env.DB.prepare(`SELECT job, outcome, finished_at IS NOT NULL AS finished, detail FROM automation_runs ORDER BY id DESC LIMIT 1`).first<{ job: string; outcome: string; finished: number; detail: string }>()

describe('a sheet that is refused', () => {
  it.each([
    ['an empty list', [], 200],
    ['rows with nothing usable', [row(''), row('Golf', { start_date: 'Invalid Date' })], 200],
    ['something that is no list', { error: 'x' }, 200],
    ['a page that is not JSON', '<html></html>', 200],
    ['an error', [], 500],
    ['two of six listings', FULL.slice(0, 2), 200],
  ])('%s: nothing is changed and the run is recorded as failed', async (_what, body, status) => {
    await run(FULL)
    await run(body, {}, status)
    expect(await names()).toEqual(NAMES)
    expect(await fresh()).toBe(0)
    expect(await last()).toMatchObject({ job: 'clearinghouse_sync', outcome: 'failed', finished: 1, detail: expect.stringContaining('Nothing was changed.') })
  })

  it('a smaller sheet goes in when it is said to be meant', async () => {
    await run(FULL)
    await run(FULL.slice(0, 2), { ACCEPT_SMALLER_SHEET: 'true' })
    expect(await names()).toEqual(['Alpha', 'Bravo'])
  })
})

describe('a sheet that is taken', () => {
  it('removes the few listings it no longer names, and never one of LCA\'s own', async () => {
    await run([...FULL, row('Own', { link: 'https://www.louisianachess.org/x' })])
    await run(FULL.slice(1))
    expect(await names()).toEqual([...NAMES.slice(1), 'Own'])
    expect(await last()).toMatchObject({ outcome: 'ok', detail: '5 listings synced, 1 removed, 0 unusable rows skipped, 0 not written.' })
  })

  it('skips a row that cannot be used and takes the rest, a name of digits among them', async () => {
    await run([row('Alpha'), null, row({ a: 1 }), row('Bravo', { venue: { a: 1 } }), row(2027), row('Hotel', { start_date: 'TBD' }), row('India', { status: 'Tentative' }), row('Charlie')])
    expect(await names()).toEqual(['2027', 'Alpha', 'Bravo', 'Charlie'])
    expect(await last()).toMatchObject({ outcome: 'ok', detail: '4 listings synced, 0 removed, 3 unusable rows skipped, 0 not written.' })
  })

  it('goes on past a row the database refuses, keeps that row\'s listing as it was, and says so', async () => {
    await run(FULL)
    await env.DB.prepare(`CREATE TRIGGER sync_refuses_bravo BEFORE UPDATE ON clearinghouse WHEN new.name = 'Bravo' AND new.city = 'Gray' BEGIN SELECT RAISE(ABORT, 'refused'); END`).run()
    try {
      await run(NAMES.map((n) => row(n, { city: 'Gray' })))
    } finally {
      await env.DB.prepare('DROP TRIGGER sync_refuses_bravo').run()
    }
    expect(await names()).toEqual(NAMES)
    expect((await env.DB.prepare(`SELECT name FROM clearinghouse WHERE city = 'Gray' ORDER BY name`).all<{ name: string }>()).results).toHaveLength(5)
    expect(await last()).toMatchObject({ outcome: 'partial', detail: '5 listings synced, 0 removed, 0 unusable rows skipped, 1 not written.' })
  })

  it('syncs with no run record when the record cannot be written', async () => {
    const real = env.DB
    const DB = { prepare: (sql: string) => { if (sql.includes('automation_runs')) throw new Error('no such table'); return real.prepare(sql) }, batch: (s: D1PreparedStatement[]) => real.batch(s) } as unknown as D1Database
    await run(FULL, { DB })
    expect(await names()).toEqual(NAMES)
  })
})
