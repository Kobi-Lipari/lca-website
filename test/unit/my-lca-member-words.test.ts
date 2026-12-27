// What My LCA asks about the LCA membership: a parent whose children are
// members is not asked to join, someone who never joined is never said to
// need renewing, and a lapsed member is told the membership ended.
import { describe, expect, it } from 'vitest'
import { NO_FACTS, todoRows, type TodoFacts } from '@/components/dashboard/rail/todoRules'
import { railCounts, type RailPerson } from '@/components/dashboard/rail/railModel'

const NOW = new Date('2026-12-09T18:00:00Z')
const PERSON: RailPerson = {
  role: 'member', accountRole: 'member', clubId: null, seats: 0, mediaManager: false, directedTournaments: 0, managedClubs: 0,
  childAccount: false, sendsNewsletter: false, mailAsk: false, mailOnePage: false,
}
const member = (status: 'active' | 'expired' | 'none', expiry: string | null) => ({ membership_status: status, membership_expiry: expiry, membership_type: null, uscf_id: null, uscf_expiration: null })
const facts = (over: Partial<TodoFacts>): TodoFacts => ({ ...NO_FACTS, registrations: [], ...over })

describe('the membership row and count', () => {
  it('asks nothing of a parent whose child is a member', () => {
    const f = facts({ member: member('none', null), childIsMember: true })
    expect(todoRows(f, NOW)).toEqual([])
    expect(railCounts(PERSON, f, NOW).membership).toBeNull()
  })

  it('never counts someone who never joined as needing to renew', () => {
    const f = facts({ member: member('none', null) })
    expect(todoRows(f, NOW).map((r) => r.words)).toEqual(['You are not an LCA member yet'])
    expect(railCounts(PERSON, f, NOW).membership).toBeNull()
  })

  it('lists a lapsed membership with no event to come', () => {
    const f = facts({ member: member('expired', '2026-11-19') })
    expect(todoRows(f, NOW).map((r) => r.words)).toEqual(['Your LCA membership ended Thursday, November 19, 2026'])
    expect(railCounts(PERSON, f, NOW).membership).toBe(1)
  })
})
