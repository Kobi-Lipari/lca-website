// test/integration/scan-jobs.test.ts — POST /api/scan/jobs and GET /api/scan/jobs/:id (WS15).
//
// - The gate: 401 signed out, 403 membership_required for an account whose
//   own profile has no membership active today, 202 for an active member and
//   for a profile covered by a Family membership.
// - The form: 1 to 3 photos, each a JPEG, PNG or WebP within the size limit.
// - The day's 20, counted per page on the Louisiana date: the 21st page
//   answers 429 in words and reads nothing.
// - The draft is in My games from the moment the upload lands; the reading
//   runs after the answer, stores each page's reading as written, and the
//   draft reads Ready to check.
// - A scan handed back on an unreadable sheet, on the reading service busy
//   or down, and on a reading still going after 10 minutes, which the next
//   read of the job marks failed.
// - A sheet opened from a tournament game takes the pairing's names; any
//   other sheet is matched to the pairings as a suggestion.
// The reading service is stubbed at the network edge (the harness) or, for a
// different answer page by page, at extractRawScan. Every person is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anthropicBehavior, anthropicRequests, DEFAULT_SCAN_REPLY, flushWaitUntil, invoke, resetHarness } from './harness'
import { seedMember, seedTournament } from './factories'
import { inBucket, jobDay, postScan, seedChild, seedPairing, usageOn, usageToday } from './scannerFixtures'
import { scanDay } from '../../domain/scanner/scanDay'
import { onRequestGet as jobGet } from '../../functions/api/scan/jobs/[id]'
import { onRequestGet as myGames } from '../../functions/api/me/games'
import { syncFamilyCoverage } from '../../functions/utils/family'
import type { ExtractResult } from '../../functions/utils/scan/extract'
import type { Env } from '../../functions/types'

const reading = vi.hoisted(() => ({ queue: [] as unknown[] }))
vi.mock('../../functions/utils/scan/extract', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/scan/extract')>()
  return {
    ...real,
    // A queued answer, or a queued function given the real reader (to hold a reading until a test lets it go).
    extractRawScan: async (...args: Parameters<typeof real.extractRawScan>) => {
      const next = reading.queue.shift()
      if (next === undefined) return real.extractRawScan(...args)
      if (typeof next === 'function') return (next as (r: typeof real.extractRawScan, ...a: typeof args) => Promise<ExtractResult>)(real.extractRawScan, ...args)
      return next as ExtractResult
    },
  }
})

/** Holds the next `pages` readings until the answer is let go: the real reader then runs. */
function holdReadings(pages: number): () => void {
  let release = () => {}
  const gate = new Promise<void>((resolve) => { release = resolve })
  for (let i = 0; i < pages; i++) {
    reading.queue.push(async (real: (...a: unknown[]) => Promise<ExtractResult>, ...args: unknown[]) => {
      await gate
      return real(...args)
    })
  }
  return release
}

beforeEach(() => {
  resetHarness()
  reading.queue.length = 0
})
afterEach(() => {
  vi.restoreAllMocks()
})

const getJob = (as: string | undefined, id: string) => invoke(jobGet, { as, params: { id }, path: `/api/scan/jobs/${id}` })
const gameRow = (id: string) => env.DB.prepare('SELECT * FROM scanned_games WHERE id = ?').bind(id).first<Record<string, unknown>>()
const jobRow = (id: string) => env.DB.prepare('SELECT * FROM scan_jobs WHERE id = ?').bind(id).first<Record<string, unknown>>()
const ok = (scan: unknown): ExtractResult => ({ kind: 'ok', scan: scan as never, usage: { inputTokens: 1, outputTokens: 1 } })
const UNREADABLE = { header: { legibility: 'unreadable' }, rows: [], sheetNotes: ['This is a photo of a cat.'] }

describe('POST /api/scan/jobs: who may scan', () => {
  it('answers 401 signed out and reads nothing', async () => {
    const res = await postScan(undefined)
    expect(res.status).toBe(401)
    expect(anthropicRequests).toHaveLength(0)
  })

  it.each([['pending'], ['expired'], ['none']])('answers 403 membership_required in words to an account whose membership is %s, and counts nothing', async (status) => {
    const member = await seedMember({ membershipStatus: status })
    const res = await postScan(member)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({
      error: 'The scanner is for LCA members. Join LCA, or renew your membership, to scan a scoresheet.',
      code: 'membership_required',
    })
    expect(await usageToday(member)).toBe(0)
  })

  it('answers 403 to a membership marked active whose last day has passed', async () => {
    const member = await seedMember()
    await env.DB.prepare("UPDATE members SET membership_expiry = '2020-01-31' WHERE id = ?").bind(member).run()
    expect((await postScan(member)).status).toBe(403)
  })

  it('answers 202 to an active member', async () => {
    const res = await postScan(await seedMember())
    expect(res.status).toBe(202)
  })

  it('answers 202 to a teen with her own login whose profile a parent\'s Family membership covers', async () => {
    const parent = await seedMember({ membershipStatus: 'none' })
    const teen = await seedChild(parent, { membershipStatus: 'none' })
    expect((await postScan(teen)).status).toBe(403)
    await env.DB.prepare("UPDATE members SET membership_status = 'active', membership_type = 'family', membership_expiry = '2099-08-31' WHERE id = ?").bind(parent).run()
    await syncFamilyCoverage(env.DB, parent)
    expect((await postScan(teen)).status).toBe(202)
  })

  it('answers 503 in today\'s words without the reading service\'s key or the photo bucket, and counts nothing', async () => {
    const member = await seedMember()
    for (const missing of [{ ANTHROPIC_API_KEY: undefined }, { SCANS: undefined }] as Array<Partial<Env>>) {
      const res = await postScan(member, [{}], {}, missing)
      expect(res.status).toBe(503)
      expect(await res.json()).toEqual({ error: 'Scoresheet scanning is not available right now.' })
    }
    expect(await usageToday(member)).toBe(0)
  })
})

describe('POST /api/scan/jobs: the form', () => {
  it('takes 1 to 3 photos and refuses a fourth page in words', async () => {
    const member = await seedMember()
    expect((await postScan(member, [])).status).toBe(400)
    const four = await postScan(member, [{}, {}, {}, {}])
    expect(four.status).toBe(400)
    expect(await four.json()).toEqual({ error: '3 of 3 pages. Scan the rest as a second game.' })
    expect(await usageToday(member)).toBe(0)
  })

  it('refuses a file that is not a JPEG, PNG or WebP, an empty one and one too large, before counting a scan', async () => {
    const member = await seedMember()
    expect((await postScan(member, [{ type: 'application/pdf' }])).status).toBe(415)
    expect((await postScan(member, [{ bytes: '' }])).status).toBe(400)
    expect((await postScan(member, [{ bytes: '<html>not a photo</html>' }])).status).toBe(415)
    expect((await postScan(member, [{ bytes: 'x'.repeat(3.5 * 1024 * 1024 + 1) }])).status).toBe(413)
    expect(await usageToday(member)).toBe(0)
    expect(anthropicRequests).toHaveLength(0)
  })

  it('refuses a body that is not a form, and a director\'s sheet until the results grid takes one', async () => {
    const member = await seedMember()
    const notForm = await invoke((await import('../../functions/api/scan/jobs')).onRequestPost, { method: 'POST', as: member, body: { photos: [] } })
    expect(notForm.status).toBe(400)
    expect((await postScan(member, [{}], { kind: 'director' })).status).toBe(400)
    expect(await usageToday(member)).toBe(0)
  })
})

describe('POST /api/scan/jobs: the job and its draft', () => {
  it('answers 202 before the reading, with the draft already in My games, then reads each page once and stores the reading as written', async () => {
    const member = await seedMember()
    const letGo = holdReadings(2)
    const res = await postScan(member, [{ type: 'image/png' }, { type: 'image/webp' }])
    expect(res.status).toBe(202)
    const body = await res.json<{ jobId: string; gameIds: string[]; scansLeftToday: number }>()
    expect(body.scansLeftToday).toBe(18)
    expect(body.gameIds).toHaveLength(1)
    // Nothing read yet: the answer came first.
    expect(anthropicRequests).toHaveLength(0)
    expect(await jobRow(body.jobId)).toMatchObject({ status: 'reading', reading_json: null })
    expect(await inBucket(`scans/${body.jobId}/1`)).toBe(true)
    expect(await inBucket(`scans/${body.jobId}/2`)).toBe(true)
    expect((await (env as unknown as Env).SCANS!.get(`scans/${body.jobId}/2`))?.httpMetadata?.contentType).toBe('image/webp')

    const before = await (await invoke(myGames, { as: member })).json<{ otherGames: Array<{ id: string; state: string }> }>()
    expect(before.otherGames).toEqual([expect.objectContaining({ id: body.gameIds[0], state: 'reading' })])
    const stage = await (await getJob(member, body.jobId)).json()
    expect(stage).toEqual({ status: 'reading', stage: 'reading', notes: [], gameIds: body.gameIds })

    letGo()
    await flushWaitUntil()
    expect(anthropicRequests.map((r) => r.mediaType)).toEqual(['image/png', 'image/webp'])
    const job = await jobRow(body.jobId)
    expect(job).toMatchObject({ status: 'read', sheet_result: '1-0', pages: 2, kind: 'player', started_by: member })
    expect(JSON.parse(String(job?.reading_json))).toEqual([JSON.parse(DEFAULT_SCAN_REPLY), JSON.parse(DEFAULT_SCAN_REPLY)])
    expect(await gameRow(body.gameIds[0])).toMatchObject({
      status: 'to_check', member_id: member, white_name: 'White Player', black_name: 'Black Player', result: '1-0',
    })
    const done = await getJob(member, body.jobId)
    expect(done.response.headers.get('Cache-Control')).toBe('no-store')
    expect(await done.json()).toEqual({ status: 'read', stage: 'ready', notes: [], gameIds: body.gameIds })
    expect(await usageToday(member)).toBe(2)
  })

  it('lets only the person who started a job read it', async () => {
    const member = await seedMember()
    const { jobId } = await (await postScan(member)).json<{ jobId: string }>()
    expect((await getJob(undefined, jobId)).status).toBe(401)
    expect((await getJob(await seedMember(), jobId)).status).toBe(404)
    expect((await getJob(await seedMember({ role: 'lca_admin' }), jobId)).status).toBe(404)
    expect((await getJob(member, 'no-such-job')).status).toBe(404)
  })
})

describe('the day\'s 20', () => {
  it('counts each page on the Louisiana date and answers the 21st page 429 in words, reading nothing', async () => {
    const member = await seedMember()
    await env.DB.prepare('INSERT INTO scan_usage (member_id, day, count) VALUES (?, ?, 19)')
      .bind(member, (await import('../../domain/scanner/scanDay')).scanDay()).run()
    const last = await postScan(member)
    expect(last.status).toBe(202)
    expect((await last.json<{ scansLeftToday: number }>()).scansLeftToday).toBe(0)
    await flushWaitUntil()
    const requests = anthropicRequests.length

    const refused = await postScan(member)
    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual({ error: "You've used all 20 scans for today. The limit resets at midnight.", scansLeftToday: 0 })
    expect(await usageToday(member)).toBe(20)
    expect(anthropicRequests).toHaveLength(requests)
  })

  it('refuses a sheet with more pages than are left, saying how many are left', async () => {
    const member = await seedMember()
    await env.DB.prepare('INSERT INTO scan_usage (member_id, day, count) VALUES (?, ?, 19)')
      .bind(member, (await import('../../domain/scanner/scanDay')).scanDay()).run()
    const res = await postScan(member, [{}, {}])
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: 'You have 1 scan left today, and this sheet has 2 pages. The limit resets at midnight.', scansLeftToday: 1 })
    expect(await usageToday(member)).toBe(19)
  })

  it('does not count yesterday\'s scans: the count is the Louisiana day\'s own', async () => {
    const member = await seedMember()
    await env.DB.prepare("INSERT INTO scan_usage (member_id, day, count) VALUES (?, '2020-01-01', 20)").bind(member).run()
    expect((await postScan(member)).status).toBe(202)
  })
})

describe('scans handed back', () => {
  it('on a sheet that could not be read: the draft reads unreadable with the sheet\'s notes, and nothing is counted', async () => {
    const member = await seedMember()
    anthropicBehavior.reply = JSON.stringify(UNREADABLE)
    const { jobId, gameIds } = await (await postScan(member)).json<{ jobId: string; gameIds: string[] }>()
    expect(await usageToday(member)).toBe(1)
    await flushWaitUntil()
    expect(await usageToday(member)).toBe(0)
    expect(await (await getJob(member, jobId)).json()).toEqual({ status: 'unreadable', stage: 'unreadable', notes: ['This is a photo of a cat.'], gameIds })
    expect(await gameRow(gameIds[0])).toMatchObject({ status: 'unreadable' })
  })

  it('for the one page of three that could not be read, and keeps the other two', async () => {
    const member = await seedMember()
    const sheet = JSON.parse(DEFAULT_SCAN_REPLY)
    reading.queue.push(ok(sheet), ok(UNREADABLE), ok(sheet))
    const { jobId } = await (await postScan(member, [{}, {}, {}])).json<{ jobId: string }>()
    await flushWaitUntil()
    expect(await usageToday(member)).toBe(2)
    expect(await jobRow(jobId)).toMatchObject({ status: 'read' })
  })

  it.each([
    ['busy', 529, 'The scanner is busy. Please try again in a minute.'],
    ['down', 500, 'The scanner is unavailable right now. Please try again later.'],
  ])('when the reading service is %s: the job fails in today\'s words, every page is handed back, and the photo stays for Try again', async (_label, status, words) => {
    const member = await seedMember()
    anthropicBehavior.status = status
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { jobId, gameIds } = await (await postScan(member, [{}, {}])).json<{ jobId: string; gameIds: string[] }>()
    await flushWaitUntil()
    expect(await usageToday(member)).toBe(0)
    expect(await (await getJob(member, jobId)).json()).toEqual({ status: 'failed', stage: 'failed', notes: [words], gameIds })
    expect(await inBucket(`scans/${jobId}/1`)).toBe(true)
    const games = await (await invoke(myGames, { as: member })).json<{ otherGames: Array<{ id: string; state: string }> }>()
    expect(games.otherGames).toEqual([expect.objectContaining({ id: gameIds[0], state: 'failed' })])
  })

  it('on a reading still going 10 minutes after it started: the next read marks it failed and hands its scans back once', async () => {
    const member = await seedMember()
    const letGo = holdReadings(2)
    const { jobId, gameIds } = await (await postScan(member, [{}, {}])).json<{ jobId: string; gameIds: string[] }>()
    // The reading has not finished (as when the request's background work is cut off): age the job.
    await env.DB.prepare("UPDATE scan_jobs SET created_at = datetime('now', '-11 minutes') WHERE id = ?").bind(jobId).run()
    // Its scans are counted on the Louisiana day it started, which 11 minutes ago was yesterday when this runs just
    // after midnight there: put the count on that day, where a job this old has it.
    const day = await jobDay(jobId)
    await env.DB.prepare('UPDATE scan_usage SET day = ? WHERE member_id = ? AND day = ?').bind(day, member, scanDay()).run()
    expect(await usageOn(member, day)).toBe(2)
    const first = await getJob(member, jobId)
    expect(await first.json()).toEqual({
      status: 'failed', stage: 'failed', notes: ['The reading took too long and was stopped. Nothing was counted; please try again.'], gameIds,
    })
    expect(await usageOn(member, day)).toBe(0)
    // A late finish of the reading changes nothing, and the scans are not handed back twice.
    letGo()
    await flushWaitUntil()
    expect(await jobRow(jobId)).toMatchObject({ status: 'failed' })
    expect(await usageOn(member, day)).toBe(0)
    await getJob(member, jobId)
    expect(await usageOn(member, day)).toBe(0)
  })

  it('a reading that finishes sends no email, and a failed one neither (the ready email waits for the outbox)', async () => {
    const member = await seedMember()
    await postScan(member)
    await flushWaitUntil()
    const { emailOutbox } = await import('./harness')
    expect(emailOutbox).toHaveLength(0)
  })
})

describe('matching the sheet to the pairings', () => {
  it('opened from a tournament game, the draft is tied to it and takes the pairing\'s names, event, section, round and board', async () => {
    const member = await seedMember({ fullName: 'Marcus Landry' })
    const opponent = await seedMember({ fullName: 'Priya Shah' })
    const tournamentId = await seedTournament({ name: 'Example Open', date: '2026-10-24' })
    const tg = await seedPairing({ tournamentId, white: member, black: opponent, round: 4, board: 6 })
    const { gameIds } = await (await postScan(member, [{}], { gameId: tg })).json<{ gameIds: string[] }>()
    expect(await gameRow(gameIds[0])).toMatchObject({ game_id: tg, member_id: member })
    await flushWaitUntil()
    expect(await gameRow(gameIds[0])).toMatchObject({
      status: 'to_check', white_name: 'Marcus Landry', black_name: 'Priya Shah', event_name: 'Example Open', section: 'Open', round: 4, board: 6,
      played_on: '2026-10-24', suggested_game_id: null,
    })
  })

  it('a guardian scanning from a child\'s cell files the draft under the child', async () => {
    const parent = await seedMember()
    const child = await seedChild(parent)
    const tournamentId = await seedTournament()
    const tg = await seedPairing({ tournamentId, white: await seedMember(), black: child })
    const { gameIds } = await (await postScan(parent, [{}], { gameId: tg })).json<{ gameIds: string[] }>()
    expect(await gameRow(gameIds[0])).toMatchObject({ member_id: child, game_id: tg })
  })

  it('refuses with 403 a tournament game neither the caller nor a child they look after played, and counts nothing', async () => {
    const member = await seedMember()
    const tournamentId = await seedTournament()
    const tg = await seedPairing({ tournamentId, white: await seedMember(), black: await seedMember() })
    const res = await postScan(member, [{}], { gameId: tg })
    expect(res.status).toBe(403)
    expect(await usageToday(member)).toBe(0)
  })

  it('otherwise suggests the tournament game whose names, round and board match the sheet, and the profile that played it', async () => {
    const parent = await seedMember({ fullName: 'Dana Example' })
    const child = await seedChild(parent, { fullName: 'Priya Shah' })
    const opponent = await seedMember({ fullName: 'Marcus Landry' })
    const tournamentId = await seedTournament()
    await seedPairing({ tournamentId, white: opponent, black: child, round: 3, board: 2 })
    const match = await seedPairing({ tournamentId, white: opponent, black: child, round: 4, board: 6 })
    anthropicBehavior.reply = JSON.stringify({
      header: { whiteName: 'Landry, Marcus', blackName: 'Priya Shah', round: '4', board: '6', result: '½-½', legibility: 'clear' },
      rows: [{ n: 1, white: { raw: 'e4', confidence: 'high' }, black: null }],
    })
    const { jobId, gameIds } = await (await postScan(parent)).json<{ jobId: string; gameIds: string[] }>()
    await flushWaitUntil()
    expect(await gameRow(gameIds[0])).toMatchObject({ member_id: parent, game_id: null, suggested_game_id: match, suggested_member_id: child, result: '1/2-1/2', round: 4, board: 6 })
    expect(await jobRow(jobId)).toMatchObject({ sheet_result: '1/2-1/2' })
  })

  it('with no pairing, says whose game it looks like from the names alone', async () => {
    const parent = await seedMember({ fullName: 'Dana Example' })
    const child = await seedChild(parent, { fullName: 'Priya Shah' })
    anthropicBehavior.reply = JSON.stringify({ header: { whiteName: 'Priya Shah', blackName: 'Club Friend', legibility: 'clear' }, rows: [] })
    const { gameIds } = await (await postScan(parent)).json<{ gameIds: string[] }>()
    await flushWaitUntil()
    expect(await gameRow(gameIds[0])).toMatchObject({ suggested_game_id: null, suggested_member_id: child })
  })
})

describe('paid readings are not handed back', () => {
  it('refuses another reading once the day\'s paid readings are used up, though every failed one was handed back', async () => {
    const member = await seedMember()
    const { scanDay } = await import('../../domain/scanner/scanDay')
    await env.DB.prepare('INSERT INTO scan_usage (member_id, day, count) VALUES (?, ?, 39)').bind(member, `${scanDay()}#reads`).run()
    anthropicBehavior.status = 500
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await postScan(member)).status).toBe(202)
    await flushWaitUntil()
    expect(await usageToday(member)).toBe(0)
    const refused = await postScan(member)
    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual({ error: 'You have tried too many scans today. Please try again tomorrow.', scansLeftToday: 20 })
    expect(anthropicRequests).toHaveLength(1)
  })
})
