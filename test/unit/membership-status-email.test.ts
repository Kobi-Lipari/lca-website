// The words and rules of "Am I a member?" (domain/membership/statusEmail.ts):
// the one screen answer, the limits, and the status line a member's own
// mailbox is sent, for each state of a membership.
import { describe, expect, it } from 'vitest'
import {
  STATUS_ADDRESS_ROUTE,
  STATUS_ASKED_WORDS,
  STATUS_CONNECTION_ROUTE,
  STATUS_PER_ADDRESS,
  STATUS_PER_CONNECTION,
  statusEmailContent,
  statusLine,
  tierName,
} from '@domain/membership/statusEmail'

const base = { full_name: 'Riley Fixture', first_name: 'Riley', last_name: 'Fixture' }
const TODAY = '2026-12-11'

describe('the status words', () => {
  it('has one screen answer and the limits the page promises', () => {
    expect(STATUS_ASKED_WORDS).toBe('If that address belongs to a member, we have emailed the answer to it.')
    expect([STATUS_PER_CONNECTION, STATUS_PER_ADDRESS]).toEqual([10, 3])
    expect(STATUS_CONNECTION_ROUTE).not.toBe(STATUS_ADDRESS_ROUTE)
  })

  it('names the four tiers and nothing else', () => {
    expect(['adult', 'scholastic', 'family', 'senior'].map(tierName)).toEqual(['Adult', 'Scholastic', 'Family', 'Senior'])
    expect(tierName('event')).toBeNull()
    expect(tierName(null)).toBeNull()
  })

  it.each([
    [{ membership_type: 'senior', membership_status: 'active', membership_expiry: '2027-02-14' }, 'Senior membership: active, through Sun, Feb 14, 2027.'],
    [{ membership_type: 'adult', membership_status: 'active', membership_expiry: '2026-12-11' }, 'Adult membership: active, through Fri, Dec 11, 2026.'],
    [{ membership_type: 'adult', membership_status: 'active', membership_expiry: '2026-12-10' }, 'Adult membership: ended Thu, Dec 10, 2026. You can renew on the membership page.'],
    [{ membership_type: 'scholastic', membership_status: 'expired', membership_expiry: '2026-01-05' }, 'Scholastic membership: ended Mon, Jan 5, 2026. You can renew on the membership page.'],
    [{ membership_type: null, membership_status: 'none', membership_expiry: null }, 'There is no LCA membership on this account yet. You can join on the membership page.'],
  ])('says %j', (record, words) => {
    expect(statusLine({ ...base, ...record }, TODAY)).toBe(words)
  })

  it('addresses the member by first name and holds nothing else of them', () => {
    const content = statusEmailContent({ ...base, membership_type: 'family', membership_status: 'active', membership_expiry: '2027-02-14' }, TODAY)
    expect(content.lines[0]).toBe('Hello Riley,')
    expect(content.lines.join(' ')).not.toMatch(/Fixture|@/)
  })
})
