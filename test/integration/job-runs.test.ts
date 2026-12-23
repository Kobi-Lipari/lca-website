// test/integration/job-runs.test.ts
//
// Running a scheduled job by hand from Site health (jobRuns) on D1, through the real handler:
// - the address answers 404 while either switch is off, whoever asks, and nothing runs;
// - with both on, only an LCA admin with the second sign-in step may run a job: no sign-in, a member, a director, the
//   roles that look only and an admin without the second step are each refused, and nothing runs or is logged;
// - a job that is not on the list, and a body that is not a run, are refused the same way;
// - a run does what the timer's run does, is recorded as a run marked "Run by hand.", and writes one line in the
//   activity log naming who pressed it, the job and how it went; a second run changes nothing more;
// - the page's read lists the jobs only while the switch is on.
// Every person and time here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../domain/contracts'
import { onRequestGet as controlRoomGet, onRequestPost as controlRoomPost, UNKNOWN_JOB_WORDS } from '../../functions/api/admin/control-room'
import { JOB_RUN_ACTION, MEMBERSHIP_EXPIRY_JOB, RUNNABLE_JOBS } from '../../functions/utils/admin/jobRuns'
import { SCAN_SWEEP_JOB } from '../../functions/utils/scan/retention'
import { seedAdmin, seedMember } from './factories'
import { expectContract, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ room: true, jobs: true }))
vi.mock('../../functions/utils/admin/controlRoomSwitch', () => ({
  PAUSES_ON: false,
  SCHEDULED_CHANGES_ON: false,
  WELLNESS_VIEW_ON: false,
  get CONTROL_ROOM_ON() {
    return flags.room
  },
  get JOB_RUNS_ON() {
    return flags.jobs
  },
}))

type Level = 'aal1' | 'aal2'
const run = (as: string | undefined, job: string, aal: Level = 'aal2') => invoke(controlRoomPost, { method: 'POST', as, aal, body: { action: 'run_job', job } })
const runs = async () => (await env.DB.prepare('SELECT job, outcome, detail FROM automation_runs ORDER BY id').all<{ job: string; outcome: string; detail: string | null }>()).results
const logged = async () => (await env.DB.prepare('SELECT actor_id, target_label, detail FROM admin_audit_log WHERE action = ? ORDER BY rowid').bind(JOB_RUN_ACTION).all<{ actor_id: string; target_label: string; detail: string }>()).results
const statusOf = async (id: string) => (await env.DB.prepare('SELECT membership_status FROM members WHERE id = ?').bind(id).first<{ membership_status: string }>())!.membership_status

/** A member whose membership's last day is as given. */
async function memberUntil(expiry: string | null) {
  const id = await seedMember({ membershipStatus: 'active' })
  await env.DB.prepare('UPDATE members SET membership_expiry = ? WHERE id = ?').bind(expiry, id).run()
  return id
}

beforeEach(async () => {
  resetHarness()
  flags.room = true
  flags.jobs = true
  await env.DB.prepare('DELETE FROM automation_runs').run()
  await env.DB.prepare('DELETE FROM admin_audit_log').run()
})

describe('POST /api/admin/control-room, who may', () => {
  it('answers 404 while either switch is off, whoever asks, and nothing runs', async () => {
    const admin = await seedAdmin()
    const lapsed = await memberUntil('2020-01-01')
    for (const [room, jobs] of [[true, false], [false, true], [false, false]]) {
      flags.room = room
      flags.jobs = jobs
      expect((await run(admin, MEMBERSHIP_EXPIRY_JOB)).status).toBe(404)
      expect((await run(undefined, MEMBERSHIP_EXPIRY_JOB)).status).toBe(404)
    }
    expect(await statusOf(lapsed)).toBe('active')
    expect(await runs()).toEqual([])
    expect(await logged()).toEqual([])
  })

  it('refuses everyone but an LCA admin with the second sign-in step, and nothing runs or is logged', async () => {
    const admin = await seedAdmin()
    const lapsed = await memberUntil('2020-01-01')
    expect((await run(undefined, MEMBERSHIP_EXPIRY_JOB)).status).toBe(401)
    for (const role of ['member', 'tournament_director', 'lca_observer', 'lca_officer']) {
      expect((await run(await seedMember({ role }), MEMBERSHIP_EXPIRY_JOB)).status, role).toBe(403)
    }
    expect((await run(admin, MEMBERSHIP_EXPIRY_JOB, 'aal1')).status).toBe(403)
    expect(await statusOf(lapsed)).toBe('active')
    expect(await runs()).toEqual([])
    expect(await logged()).toEqual([])
  })

  it('refuses a job that is not on the list, and a body that is not a run', async () => {
    const admin = await seedAdmin()
    for (const job of ['five_minute:group_email_later', 'five_minute:newsletter_later', 'club_monthly_check', 'clearinghouse_sync', 'anything']) {
      const answer = await run(admin, job)
      expect(answer.status, job).toBe(400)
      expect((await answer.json<{ error: string }>()).error).toBe(UNKNOWN_JOB_WORDS)
    }
    expect((await invoke(controlRoomPost, { method: 'POST', as: admin, body: { action: 'something_else', job: MEMBERSHIP_EXPIRY_JOB } })).status).toBe(400)
    expect((await invoke(controlRoomPost, { method: 'POST', as: admin, body: { job: MEMBERSHIP_EXPIRY_JOB } })).status).toBe(400)
    expect((await invoke(controlRoomPost, { method: 'POST', as: admin, body: {} })).status).toBe(400)
    expect(await runs()).toEqual([])
    expect(await logged()).toEqual([])
  })
})

describe('a run by hand', () => {
  it('the membership sweep marks what has lapsed, is recorded as run by hand and logged; a second run changes nothing more', async () => {
    const admin = await seedAdmin()
    const lapsed = await memberUntil('2020-01-01')
    const current = await memberUntil('2099-01-01')
    const noTerm = await memberUntil(null)

    const first = await expectContract(await run(admin, MEMBERSHIP_EXPIRY_JOB), contracts['admin/control-room'].POST.response)
    expect(first).toMatchObject({ job: MEMBERSHIP_EXPIRY_JOB, label: 'Membership expiry sweep', outcome: 'ok' })
    expect(first.detail).toMatch(/^Run by hand\. \d+ memberships? marked expired\.$/)
    expect(await statusOf(lapsed)).toBe('expired')
    expect(await statusOf(current)).toBe('active')
    expect(await statusOf(noTerm)).toBe('active')

    const second = await (await run(admin, MEMBERSHIP_EXPIRY_JOB)).json<{ detail: string }>()
    expect(second.detail).toBe('Run by hand. 0 memberships marked expired.')

    expect((await runs()).map((r) => [r.job, r.outcome])).toEqual([[MEMBERSHIP_EXPIRY_JOB, 'ok'], [MEMBERSHIP_EXPIRY_JOB, 'ok']])
    const log = await logged()
    expect(log.map((l) => [l.actor_id, l.target_label])).toEqual([[admin, 'Membership expiry sweep'], [admin, 'Membership expiry sweep']])
    expect(JSON.parse(log[1].detail)).toEqual({ job: MEMBERSHIP_EXPIRY_JOB, outcome: 'ok', detail: 'Run by hand. 0 memberships marked expired.' })
    expect(JSON.stringify(log)).not.toContain('@')
  })

  it('the scanner sweep runs and is recorded and logged', async () => {
    const admin = await seedAdmin()
    const answer = await expectContract(await run(admin, SCAN_SWEEP_JOB), contracts['admin/control-room'].POST.response)
    expect(answer.outcome).toBe('ok')
    expect(answer.detail.startsWith('Run by hand.')).toBe(true)
    expect((await runs()).map((r) => r.job)).toEqual([SCAN_SWEEP_JOB])
    expect(await logged()).toHaveLength(1)
  })

  it('every job on the list can be asked for and answers how it went', async () => {
    const admin = await seedAdmin()
    for (const { job, label } of RUNNABLE_JOBS) {
      const answer = await expectContract(await run(admin, job), contracts['admin/control-room'].POST.response)
      expect(answer, job).toMatchObject({ job, label })
    }
    expect(await logged()).toHaveLength(RUNNABLE_JOBS.length)
  })
})

describe('the page\'s read', () => {
  it('lists the jobs only while the switch is on', async () => {
    const admin = await seedAdmin()
    const jobs = async () => (await (await invoke(controlRoomGet, { as: admin })).json<{ controls: { jobs: { job: string }[] } }>()).controls.jobs.map((j) => j.job)
    expect(await jobs()).toEqual(RUNNABLE_JOBS.map((j) => j.job))
    flags.jobs = false
    expect(await jobs()).toEqual([])
  })
})
