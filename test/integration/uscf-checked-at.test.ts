// test/integration/uscf-checked-at.test.ts
//
// The rating's checked time (migration 0091): members.uscf_checked_at is the
// time a US Chess lookup last answered and orders the nightly queue, while
// uscf_rating_updated_at, the dashboard's "Updated", moves only when a rating
// was found.
// - a new US Chess ID looked up straight away (refreshUscfSoon) and found
//   writes both times; one the ratings service does not know writes the
//   checked time alone and keeps the rating's time on file; an unreachable
//   service writes neither;
// - the nightly queue takes the member checked longest ago first, by the
//   checked time, whatever the rating's time says.
// Every name, address and ID here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { refreshUscfSoon } from '../../functions/utils/uscf'
import { snapshotMemberRatings } from '../../functions/utils/membership/ratingSnapshots'
import { seedMember } from './factories'
import { resetHarness, uscfBehavior } from './harness'
import { holdClock, nextSeq, rated } from './mailRuns'

const NOW = '2026-11-12T12:00:00.000Z'
const EARLIER = '2026-10-01T12:00:00.000Z'

const times = (memberId: string) =>
  env.DB.prepare('SELECT uscf_rating, uscf_rating_updated_at, uscf_checked_at FROM members WHERE id = ?').bind(memberId)
    .first<{ uscf_rating: number | null; uscf_rating_updated_at: string | null; uscf_checked_at: string | null }>()

const newId = () => `6${String(nextSeq()).padStart(7, '0')}`

beforeEach(async () => {
  resetHarness()
  // Every member on file counts as checked now, so the queue's head is this case's members alone.
  await env.DB.prepare(`UPDATE members SET uscf_checked_at = '${NOW}' WHERE uscf_id IS NOT NULL`).run()
})
afterEach(() => {
  vi.useRealTimers()
  uscfBehavior.reachable = true
})

describe('a US Chess ID looked up straight away', () => {
  it('found, writes the rating, its time and the checked time', async () => {
    holdClock()
    const uscfId = newId()
    uscfBehavior.members[uscfId] = rated(1500)
    const member = await seedMember({ email: `found${uscfId}@example.org`, uscfId })
    await refreshUscfSoon(env.DB, member, uscfId)
    expect(await times(member)).toEqual({ uscf_rating: 1500, uscf_rating_updated_at: NOW, uscf_checked_at: NOW })
  })

  it('not known to the ratings service, writes the checked time and keeps the rating\'s time on file', async () => {
    holdClock()
    const uscfId = newId()
    const member = await seedMember({ email: `unknown${uscfId}@example.org`, uscfId })
    await env.DB.prepare('UPDATE members SET uscf_rating_updated_at = ? WHERE id = ?').bind(EARLIER, member).run()
    await refreshUscfSoon(env.DB, member, uscfId)
    expect(await times(member)).toMatchObject({ uscf_rating_updated_at: EARLIER, uscf_checked_at: NOW })
  })

  it('with the ratings service unreachable, writes neither time', async () => {
    holdClock()
    const uscfId = newId()
    const member = await seedMember({ email: `down${uscfId}@example.org`, uscfId })
    uscfBehavior.reachable = false
    await refreshUscfSoon(env.DB, member, uscfId)
    expect(await times(member)).toMatchObject({ uscf_rating_updated_at: null, uscf_checked_at: null })
  })
})

describe('the nightly queue', () => {
  it('takes the member checked longest ago first, by the checked time, not the rating\'s time', async () => {
    holdClock()
    const stale = newId()
    const fresh = newId()
    uscfBehavior.members[stale] = rated(1400)
    uscfBehavior.members[fresh] = rated(1600)
    const staleMember = await seedMember({ email: `stale${stale}@example.org`, uscfId: stale })
    const freshMember = await seedMember({ email: `fresh${fresh}@example.org`, uscfId: fresh })
    // The first holds the newer rating's time but was checked longer ago.
    await env.DB.prepare('UPDATE members SET uscf_rating_updated_at = ?, uscf_checked_at = ? WHERE id = ?').bind('2026-11-10T12:00:00.000Z', '2026-09-01T12:00:00.000Z', staleMember).run()
    await env.DB.prepare('UPDATE members SET uscf_rating_updated_at = ?, uscf_checked_at = ? WHERE id = ?').bind('2026-09-01T12:00:00.000Z', '2026-11-10T12:00:00.000Z', freshMember).run()
    expect(await snapshotMemberRatings(env.DB, { limit: 1 })).toMatchObject({ checked: 1 })
    expect(await times(staleMember)).toMatchObject({ uscf_rating: 1400, uscf_checked_at: NOW })
    expect((await times(freshMember))?.uscf_checked_at).toBe('2026-11-10T12:00:00.000Z')
  })
})
