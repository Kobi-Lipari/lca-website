// The five-minute run picks its once-a-day work by the time the schedule gave the run, not by the time each phase
// happens to be reached: a 3:00 AM run that starts a few minutes late still cleans up, and a run given another hour
// does not clean up however the machine's clock reads.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import worker, { NOTIFICATION_CLEANUP_JOB } from '../../workers/daily-emails/src/index'
import { resetHarness } from './harness'

// 3:00 AM and 3:06 AM Central on Wednesday, June 10, 2026.
const THREE_AM = Date.parse('2026-06-10T08:00:00Z')
const SIX_PAST = Date.parse('2026-06-10T08:06:00Z')

type WorkerEnv = Parameters<typeof worker.scheduled>[1]
const run = (scheduledTime: number) =>
  worker.scheduled({ cron: '*/5 * * * *', scheduledTime } as ScheduledController, env as unknown as WorkerEnv)
const cleanups = async () =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM automation_runs WHERE job = ?').bind(NOTIFICATION_CLEANUP_JOB).first<{ n: number }>())!.n

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM automation_runs').run()
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('the time a five-minute run goes by', () => {
  it('cleans up in the 3:00 AM run even when it starts six minutes late', async () => {
    vi.setSystemTime(SIX_PAST)
    await run(THREE_AM)
    expect(await cleanups()).toBe(1)
  })

  it('does not clean up in a later run that the clock still reads as 3:00 AM', async () => {
    vi.setSystemTime(THREE_AM)
    await run(SIX_PAST)
    expect(await cleanups()).toBe(0)
  })
})
