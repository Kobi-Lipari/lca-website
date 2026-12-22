// The rules of the morning Needs attention email's recipients (domain/admin/needsAttentionMail.ts): what a stored row may hold,
// what a change may ask for, and what the email may name.
import { describe, expect, it } from 'vitest'
import {
  ADD_LCA_ADMIN_WORDS, EXTRA_ROLES, MAIL_TITLE_KINDS, MAX_MEMBERS, MAX_SEATS, TOO_MANY_MEMBERS_WORDS, TOO_MANY_SEATS_WORDS, UNKNOWN_ROLE_WORDS,
  cleanRecipients, parseRecipients,
} from '../../domain/admin/needsAttentionMail'
import { QUEUE_KINDS } from '../../functions/utils/admin/queue'

describe('parseRecipients', () => {
  it('reads no row, a row that is not JSON and one of the wrong shape as no extras', () => {
    for (const raw of [null, undefined, '', 'not json', '[]', '{"roles":"lca_officer"}', 'null']) expect(parseRecipients(raw as string | null)).toEqual({ roles: [], seats: [], members: [] })
  })

  it('keeps what is a recipient and leaves the rest: no LCA admin role, no other role, each once, within the limits', () => {
    const raw = JSON.stringify({ roles: ['lca_officer', 'lca_admin', 'club_rep', 'lca_officer', 'lca_observer'], seats: ['president', '', 'president', 7], members: ['m1', ' m1 ', 'm2'] })
    expect(parseRecipients(raw)).toEqual({ roles: ['lca_officer', 'lca_observer'], seats: ['president'], members: ['m1', 'm2'] })
    const many = JSON.stringify({ seats: Array.from({ length: 40 }, (_, i) => `s${i}`), members: Array.from({ length: 60 }, (_, i) => `m${i}`) })
    const read = parseRecipients(many)
    expect(read.seats).toHaveLength(MAX_SEATS)
    expect(read.members).toHaveLength(MAX_MEMBERS)
  })
})

describe('cleanRecipients', () => {
  it('takes the extras as asked, each once', () => {
    expect(cleanRecipients({ roles: ['lca_observer', 'lca_observer'], seats: ['a', 'b'], members: ['m'] })).toEqual({ value: { roles: ['lca_observer'], seats: ['a', 'b'], members: ['m'] }, error: null })
    expect(cleanRecipients({})).toEqual({ value: { roles: [], seats: [], members: [] }, error: null })
    expect(cleanRecipients(null)).toEqual({ value: { roles: [], seats: [], members: [] }, error: null })
  })

  it('refuses an LCA admin by role, in words, and any other role', () => {
    expect(cleanRecipients({ roles: ['lca_admin'] })).toEqual({ value: null, error: ADD_LCA_ADMIN_WORDS })
    for (const role of ['member', 'club_rep', 'tournament_director', 'lca_auditor', 'nonsense']) expect(cleanRecipients({ roles: [role] })).toEqual({ value: null, error: UNKNOWN_ROLE_WORDS })
  })

  it('refuses too many seats or people', () => {
    expect(cleanRecipients({ seats: Array.from({ length: MAX_SEATS + 1 }, (_, i) => `s${i}`) })).toEqual({ value: null, error: TOO_MANY_SEATS_WORDS })
    expect(cleanRecipients({ members: Array.from({ length: MAX_MEMBERS + 1 }, (_, i) => `m${i}`) })).toEqual({ value: null, error: TOO_MANY_MEMBERS_WORDS })
  })

  it('offers only the two roles that can see Admin', () => {
    expect([...EXTRA_ROLES]).toEqual(['lca_officer', 'lca_observer'])
  })
})

describe('what the email may name', () => {
  it('names a title only for the sources whose titles the association itself wrote, never a ticket subject', () => {
    expect([...MAIL_TITLE_KINDS].sort()).toEqual(['approval', 'automation_failure', 'club_report', 'email_failure', 'rep_request'])
    for (const kind of ['support', 'board_ticket', 'listing_report', 'event_report', 'payout_request', 'payment_review']) expect((MAIL_TITLE_KINDS as readonly string[]).includes(kind), kind).toBe(false)
    for (const kind of MAIL_TITLE_KINDS) expect((QUEUE_KINDS as readonly string[]).includes(kind), kind).toBe(true)
  })
})
