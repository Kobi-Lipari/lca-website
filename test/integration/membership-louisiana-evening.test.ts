// A membership is good through its last day in Louisiana. From 6:00 PM (7:00 PM in summer) the UTC day is already
// tomorrow, so anything that reads "today" from the UTC clock ends a membership hours early, on the evening of an
// event. Each case here runs at 7:00 PM Louisiana time on Saturday, December 12, 2026, which is 1:00 AM UTC on the 13th.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestPatch as membershipPatch } from '../../functions/api/admin/members/[id]/membership'
import { onRequestPost as statusEmailPost } from '../../functions/api/membership/status-email'
import { MEMBERSHIP_EXPIRY_JOB, runJobByHand } from '../../functions/utils/admin/jobRuns'
import { activateMembershipPayment, renewalExpiry } from '../../functions/utils/membership/membershipActivation'
import { seedAdmin, seedMember } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'

vi.mock('../../functions/utils/membershipSwitch', () => ({ NEW_MEMBERSHIP_ON: true }))

const SATURDAY_EVENING = Date.UTC(2026, 11, 13, 1, 0)
const SUNDAY_MORNING = Date.UTC(2026, 11, 13, 12, 0)

const statusOf = async (id: string) =>
  (await env.DB.prepare('SELECT membership_status FROM members WHERE id = ?').bind(id).first<{ membership_status: string }>())!.membership_status

async function memberUntil(expiry: string, email?: string) {
  const id = await seedMember({ membershipStatus: 'active', ...(email ? { email } : {}) })
  await env.DB.prepare('UPDATE members SET membership_expiry = ? WHERE id = ?').bind(expiry, id).run()
  return id
}

beforeEach(() => {
  resetHarness()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(SATURDAY_EVENING)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('a membership on the evening of its last day in Louisiana', () => {
  it('is not ended by the expiry sweep run by hand that evening, and is the next morning', async () => {
    const endsToday = await memberUntil('2026-12-12')
    const endedYesterday = await memberUntil('2026-12-11')

    await runJobByHand(env as never, MEMBERSHIP_EXPIRY_JOB)
    expect(await statusOf(endsToday)).toBe('active')
    expect(await statusOf(endedYesterday)).toBe('expired')

    vi.setSystemTime(SUNDAY_MORNING)
    await runJobByHand(env as never, MEMBERSHIP_EXPIRY_JOB)
    expect(await statusOf(endsToday)).toBe('expired')
  })

  it('is active when an admin sets its last day to today that evening', async () => {
    const admin = await seedAdmin()
    const member = await seedMember({ membershipStatus: 'none' })
    const res = await invoke(membershipPatch, { method: 'PATCH', as: admin, params: { id: member }, body: { membershipExpiry: '2026-12-12' } })
    expect(res.status).toBe(200)
    expect(await statusOf(member)).toBe('active')

    const other = await seedMember({ membershipStatus: 'active' })
    await invoke(membershipPatch, { method: 'PATCH', as: admin, params: { id: other }, body: { membershipExpiry: '2026-12-11' } })
    expect(await statusOf(other)).toBe('expired')
  })

  it('is active in the status email asked for that evening', async () => {
    const address = 'evening.fixture@example.org'
    await memberUntil('2026-12-12', address)
    await invoke(statusEmailPost as never, {
      method: 'POST', body: { email: address }, headers: { 'CF-Connecting-IP': '203.0.113.77' },
      env: { SIGNING_SECRET: 'example-made-up-signing-key-for-status-email-0002' },
    })
    await flushWaitUntil()
    expect(emailOutbox).toHaveLength(1)
    expect(emailOutbox[0].text ?? '').toContain('active, through Sat, Dec 12, 2026.')
  })
})

describe('a membership paid for in the evening', () => {
  async function pay(memberId: string) {
    const paymentId = `pay-evening-${memberId}`
    await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 30, 'membership', 'adult', 'pending')")
      .bind(paymentId, memberId).run()
    await activateMembershipPayment(env.DB, { paymentId, memberId })
    return (await env.DB.prepare('SELECT membership_expiry FROM members WHERE id = ?').bind(memberId).first<{ membership_expiry: string }>())!.membership_expiry
  }

  // SQLite reads the machine's clock, not the test's, so the day the row is written from is checked against the same
  // instant renewalExpiry is given.
  it('runs a year from that day in Louisiana, not from the next day in UTC', async () => {
    expect(renewalExpiry(null, new Date(SATURDAY_EVENING))).toBe('2027-12-12')
    expect(await pay(await seedMember({ membershipStatus: 'none' }))).toBe('2027-12-12')
    expect(await pay(await memberUntil('2026-11-30'))).toBe('2027-12-12')
  })
})
