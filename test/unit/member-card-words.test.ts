// test/unit/member-card-words.test.ts
//
// membershipWord (functions/utils/memberCardWords.ts): the one word for a membership on the member card and at the console's scan.
// Pending is its own word and is never worded as expired.
import { describe, expect, it } from 'vitest'
import { membershipWord } from '../../functions/utils/memberCardWords'

const DAY = '2026-12-11'
describe('membershipWord', () => {
  it.each([
    [{ membership_status: 'active', membership_expiry: '2027-03-14' }, 'active'],
    [{ membership_status: 'active', membership_expiry: DAY }, 'active'],
    [{ membership_status: 'active', membership_expiry: null }, 'active'],
    [{ membership_status: 'active', membership_expiry: '2026-12-10' }, 'expired'],
    [{ membership_status: 'expired', membership_expiry: '2027-03-14' }, 'expired'],
    [{ membership_status: 'pending', membership_expiry: null }, 'pending'],
    [{ membership_status: 'pending', membership_expiry: '2027-03-14' }, 'pending'],
    [{ membership_status: 'none', membership_expiry: null }, 'none'],
    [{ membership_status: null, membership_expiry: null }, 'none'],
  ])('%j is %s', (member, word) => {
    expect(membershipWord(member, DAY)).toBe(word)
  })
})
