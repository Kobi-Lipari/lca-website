// test/integration/scanner-retention.test.ts — what the scanner keeps, and for how long (WS15, decision 28).
//
// The daily run's scanner retention phase (functions/utils/scan/retention.ts):
// - an upload's photos are gone from SCANS 30 days after the scan, and the
//   job marks them gone; a photo its owner kept with the game stays;
// - a sheet that could not be read, or whose reading failed, is removed
//   after 30 days with its draft, and not before; a game read and checked
//   stays whatever its age;
// - scan_usage rows older than 30 days are cleared.
// The five-minute run's sweep marks a job still reading 10 minutes after it
// started failed and hands its scans back, recording a run only when it
// found one. Both phases run inside workers/daily-emails, recorded in
// automation_runs. Every person is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetHarness } from './harness'
import { seedMember } from './factories'
import { inBucket, jobDay, seedScannedGame, usageOn } from './scannerFixtures'
import { runScanRetention, SCAN_RETENTION_JOB, SCAN_SWEEP_JOB } from '../../functions/utils/scan/retention'
import { addDays, scanDay } from '../../domain/scanner/scanDay'
import worker from '../../workers/daily-emails/src/index'
import type { Env } from '../../functions/types'

type WorkerEnv = Parameters<typeof worker.scheduled>[1]
const DAILY = { cron: '0 12 * * *' } as ScheduledController
const FIVE_MINUTES = { cron: '*/5 * * * *' } as ScheduledController
const bindings = env as unknown as WorkerEnv & Env

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM automation_runs').run()
})
afterEach(() => {
  vi.restoreAllMocks()
})

const daysAgo = (days: number) => `datetime('now', '-${days} days')`
async function age(jobId: string, days: number): Promise<void> {
  await env.DB.prepare(`UPDATE scan_jobs SET created_at = ${daysAgo(days)} WHERE id = ?`).bind(jobId).run()
}
const job = (id: string) => env.DB.prepare('SELECT * FROM scan_jobs WHERE id = ?').bind(id).first<Record<string, unknown>>()
const game = (id: string) => env.DB.prepare('SELECT * FROM scanned_games WHERE id = ?').bind(id).first<Record<string, unknown>>()
const runs = (name: string) => env.DB.prepare('SELECT job, outcome, finished_at, detail FROM automation_runs WHERE job = ? ORDER BY id').bind(name).all<Record<string, unknown>>()

describe('the photos', () => {
  it('are deleted 30 days after the scan, and not before; a kept photo stays with its game', async () => {
    const member = await seedMember()
    const old = await seedScannedGame({ memberId: member, photos: true, pages: 2 })
    const kept = await seedScannedGame({ memberId: member, photos: true, keepPhoto: true })
    const recent = await seedScannedGame({ memberId: member, photos: true })
    await age(old.jobId, 31)
    await age(kept.jobId, 31)
    await age(recent.jobId, 29)

    const counts = await runScanRetention(bindings)
    expect(counts).toMatchObject({ outcome: 'ok', photosDeleted: 2 })
    expect(await inBucket(`scans/${old.jobId}/1`)).toBe(false)
    expect(await inBucket(`scans/${old.jobId}/2`)).toBe(false)
    expect(await job(old.jobId)).toMatchObject({ photos_deleted_at: expect.any(String) })
    // The game keeps its moves.
    expect(await game(old.id)).toMatchObject({ pgn: expect.any(String) })
    expect(await inBucket(`scans/${kept.jobId}/1`)).toBe(false)
    expect(await inBucket(`kept/${kept.id}/1`)).toBe(true)
    expect(await inBucket(`scans/${recent.jobId}/1`)).toBe(true)
    expect(await job(recent.jobId)).toMatchObject({ photos_deleted_at: null })

    // A second run finds nothing left to delete.
    expect(await runScanRetention(bindings)).toMatchObject({ photosDeleted: 0 })
  })

  it('with no photo bucket configured, deletes no photo and says so, does the rest, and is a good run', async () => {
    const member = await seedMember()
    const old = await seedScannedGame({ memberId: member, photos: true })
    await age(old.jobId, 31)
    const counts = await runScanRetention({ DB: env.DB })
    expect(counts.outcome).toBe('ok')
    expect(counts.detail).toMatch(/no photo was deleted/)
    expect(await inBucket(`scans/${old.jobId}/1`)).toBe(true)
  })
})

describe('sheets that could not be read', () => {
  it('are removed with their draft after 30 days, and not before; a game read stays whatever its age', async () => {
    const member = await seedMember()
    const unread = await seedScannedGame({ memberId: member, status: 'unreadable', jobStatus: 'unreadable', pgn: null, photos: true })
    const failed = await seedScannedGame({ memberId: member, status: 'reading', jobStatus: 'failed', pgn: null })
    const young = await seedScannedGame({ memberId: member, status: 'unreadable', jobStatus: 'unreadable', pgn: null })
    const checked = await seedScannedGame({ memberId: member })
    await age(unread.jobId, 31)
    await age(failed.jobId, 31)
    await age(young.jobId, 20)
    await age(checked.jobId, 400)

    const counts = await runScanRetention(bindings)
    expect(counts.sheetsRemoved).toBe(2)
    expect(await game(unread.id)).toBeNull()
    expect(await job(unread.jobId)).toBeNull()
    expect(await inBucket(`scans/${unread.jobId}/1`)).toBe(false)
    expect(await game(failed.id)).toBeNull()
    expect(await game(young.id)).not.toBeNull()
    expect(await game(checked.id)).not.toBeNull()
  })
})

describe('the day\'s counts', () => {
  it('are cleared once older than 30 days', async () => {
    const member = await seedMember()
    const today = scanDay()
    for (const [day, count] of [[addDays(today, -31), 5], [addDays(today, -30), 4], [today, 3]] as const) {
      await env.DB.prepare('INSERT INTO scan_usage (member_id, day, count) VALUES (?, ?, ?)').bind(member, day, count).run()
    }
    await runScanRetention(bindings)
    const { results } = await env.DB.prepare('SELECT day, count FROM scan_usage WHERE member_id = ? ORDER BY day').bind(member).all()
    expect(results).toEqual([{ day: addDays(today, -30), count: 4 }, { day: today, count: 3 }])
  })
})

describe('in workers/daily-emails', () => {
  it('the daily run runs the retention phase and records it as daily:scanner_retention', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const member = await seedMember()
    const old = await seedScannedGame({ memberId: member, photos: true })
    await age(old.jobId, 31)
    await worker.scheduled(DAILY, bindings)
    expect(await inBucket(`scans/${old.jobId}/1`)).toBe(false)
    const { results } = await runs(SCAN_RETENTION_JOB)
    expect(results).toEqual([{ job: 'daily:scanner_retention', outcome: 'ok', finished_at: expect.any(String), detail: expect.stringMatching(/^1 scan\(s\) had their photos deleted/) }])
  })

  it('on a day with nothing due, the retention phase reads once and writes nothing, not even its run record', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await env.DB.prepare('DELETE FROM scan_usage').run()
    await env.DB.prepare("UPDATE scan_jobs SET photos_deleted_at = datetime('now') WHERE photos_deleted_at IS NULL").run()
    await env.DB.prepare("UPDATE scan_jobs SET created_at = datetime('now') WHERE status IN ('unreadable', 'failed')").run()
    await worker.scheduled(DAILY, bindings)
    expect((await runs(SCAN_RETENTION_JOB)).results).toEqual([])
  })

  it('the five-minute run marks a job still reading after 10 minutes failed, hands its scans back once, and records only a run that found one', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const member = await seedMember()
    // Nothing stalled: the sweep writes nothing, not even its run record.
    await worker.scheduled(FIVE_MINUTES, bindings)
    expect((await runs(SCAN_SWEEP_JOB)).results).toEqual([])

    const stalled = await seedScannedGame({ memberId: member, status: 'reading', jobStatus: 'reading', pgn: null, pages: 3 })
    const fresh = await seedScannedGame({ memberId: member, status: 'reading', jobStatus: 'reading', pgn: null })
    await env.DB.prepare(`UPDATE scan_jobs SET created_at = datetime('now', '-11 minutes') WHERE id = ?`).bind(stalled.jobId).run()
    // The stalled job's scans are counted on the Louisiana day it started, which 11 minutes ago was yesterday when this
    // runs just after midnight there.
    const day = await jobDay(stalled.jobId)
    await env.DB.prepare('INSERT INTO scan_usage (member_id, day, count) VALUES (?, ?, 4)').bind(member, day).run()

    await worker.scheduled(FIVE_MINUTES, bindings)
    expect(await job(stalled.jobId)).toMatchObject({ status: 'failed', notes_json: JSON.stringify(['The reading took too long and was stopped. Nothing was counted; please try again.']) })
    expect(await job(fresh.jobId)).toMatchObject({ status: 'reading' })
    expect(await usageOn(member, day)).toBe(1)
    expect((await runs(SCAN_SWEEP_JOB)).results).toEqual([
      { job: 'five_minute:scan_jobs_stuck', outcome: 'ok', finished_at: expect.any(String), detail: '1 reading job(s) stopped after 10 minutes, their scans handed back' },
    ])

    await worker.scheduled(FIVE_MINUTES, bindings)
    expect(await usageOn(member, day)).toBe(1)
    expect((await runs(SCAN_SWEEP_JOB)).results).toHaveLength(1)
  })

  it('a job that started before midnight in Louisiana and is stopped after it has its scans handed back on the day it started', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const member = await seedMember()
    const today = scanDay()
    const yesterday = addDays(today, -1)
    // 6:00 PM UTC is noon or 1:00 PM in Louisiana on the same date, in winter and in summer.
    const stalled = await seedScannedGame({ memberId: member, status: 'reading', jobStatus: 'reading', pgn: null, pages: 3, createdAt: `${yesterday} 18:00:00` })
    for (const [on, count] of [[yesterday, 5], [today, 4]] as const) {
      await env.DB.prepare('INSERT INTO scan_usage (member_id, day, count) VALUES (?, ?, ?)').bind(member, on, count).run()
    }

    await worker.scheduled(FIVE_MINUTES, bindings)
    expect(await job(stalled.jobId)).toMatchObject({ status: 'failed' })
    expect(await usageOn(member, yesterday)).toBe(2)
    expect(await usageOn(member, today)).toBe(4)
  })
})
