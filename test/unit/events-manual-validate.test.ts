import { describe, expect, it } from 'vitest'
import { isRealDate, isWebLink, validateManualEvent } from '../../domain/events/manual'
import { validateInvite } from '../../domain/members/invite'
import { FEATURES } from '../../src/lib/features'
import { MANUAL_EVENTS_ON } from '../../functions/utils/events/external'

const good = { name: 'Bayou Open', start_date: '2027-03-06', city: 'Lafayette', state: 'la', organizer: 'Club', link: 'https://example.org/x' }
const all = { kind: 'all' } as const
const la = { kind: 'state', state: 'LA' } as const

describe('validateManualEvent', () => {
  it('accepts the required fields, trims, and upper-cases the state', () => {
    const r = validateManualEvent({ ...good, name: '  Bayou   Open ' }, all)
    expect(r.ok && r.value).toMatchObject({ name: 'Bayou Open', state: 'LA', end_date: null, venue: null })
  })
  it.each(['name', 'start_date', 'city', 'state', 'organizer', 'link'])('needs %s', (k) => {
    const r = validateManualEvent({ ...good, [k]: '' }, all)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(Object.keys(r.errors)).toEqual([k])
  })
  it('checks dates, their order, links and the state', () => {
    expect(isRealDate('2027-02-30')).toBe(false)
    expect(isRealDate('2027-02-28')).toBe(true)
    expect(isWebLink('javascript:alert(1)')).toBe(false)
    expect(isWebLink('http://a.org')).toBe(true)
    const r = validateManualEvent({ ...good, end_date: '2027-03-01', state: 'LAX', link: 'ftp://x.org' }, all)
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['end_date', 'link', 'state'])
  })
  it('keeps a club manager to their own state', () => {
    expect(validateManualEvent({ ...good, state: 'TX' }, la).ok).toBe(false)
    expect(validateManualEvent(good, la).ok).toBe(true)
    expect(validateManualEvent(null, la).ok).toBe(false)
  })
  it('limits length and checks an email-shaped contact', () => {
    expect(validateManualEvent({ ...good, name: 'x'.repeat(121) }, all).ok).toBe(false)
    expect(validateManualEvent({ ...good, contact: 'bad@' }, all).ok).toBe(false)
    expect(validateManualEvent({ ...good, contact: 'Pat, 555-0100' }, all).ok).toBe(true)
  })
})

describe('validateInvite', () => {
  const ok = { fullName: 'Pat Example', email: 'Pat@Example.org' }
  it('lowercases the address and defaults the role', () => {
    const r = validateInvite(ok)
    expect(r.ok && r.value).toMatchObject({ email: 'pat@example.org', role: 'member', uscfId: null, clubId: null })
  })
  it('refuses a bad name, address, ID and an admin role', () => {
    const r = validateInvite({ fullName: ' ', email: 'x', uscfId: '123', role: 'lca_admin' })
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['email', 'fullName', 'role', 'uscfId'])
  })
  it('ties a club only to a club rep', () => {
    expect(validateInvite({ ...ok, role: 'club_rep' }).ok).toBe(false)
    expect(validateInvite({ ...ok, role: 'club_rep', clubId: 'c1' }).ok).toBe(true)
    expect(validateInvite({ ...ok, clubId: 'c1' }).ok).toBe(false)
  })
})

describe('the manualEvents switch', () => {
  it('is off on the site and on the server, and the two agree', () => {
    expect(FEATURES.manualEvents).toBe(false)
    expect(MANUAL_EVENTS_ON).toBe(FEATURES.manualEvents)
    expect(FEATURES.selfServeAdmin).toBe(false)
  })
})
