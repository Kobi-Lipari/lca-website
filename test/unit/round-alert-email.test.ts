// test/unit/round-alert-email.test.ts
// The round-ready email's words: lines, the pairings link, the unsubscribe link, the organizer's line and reply-to.
import { describe, expect, it } from 'vitest'
import { buildRoundAlertEmail } from '../../functions/utils/live/roundAlertEmail'
import type { RoundAlertPayload } from '../../functions/utils/live/alertsDb'

const payload = (over: Partial<RoundAlertPayload> = {}): RoundAlertPayload => ({
  tournamentId: 't1',
  tournamentName: 'Sample Open',
  round: 3,
  subject: 'Round 3 pairings: Maya, Leo',
  lines: [
    { name: 'Maya', text: 'Open, board 4', reason: 'guardian' },
    { name: 'Leo', text: 'U1000', reason: 'follower' },
  ],
  memberIds: ['g1'],
  startsAtMs: null,
  organizer: null,
  ...over,
})
const links = { siteUrl: 'https://site.test.lca', unsubscribeUrl: 'https://site.test.lca/api/round-alerts/unsubscribe/abc' }

describe('buildRoundAlertEmail', () => {
  it('carries the subject, one line each, the pairings link and the unsubscribe link', () => {
    const m = buildRoundAlertEmail(payload(), links)
    expect(m.subject).toBe('Round 3 pairings: Maya, Leo')
    expect(m.html).toContain('Maya:')
    expect(m.html).toContain('Leo (following):')
    expect(m.html).toContain('https://site.test.lca/tournaments/t1/pairings?round=3')
    expect(m.html).toContain(links.unsubscribeUrl)
    expect(m.text).toContain(links.unsubscribeUrl)
    expect(m.replyTo).toBeUndefined()
    expect(m.html).not.toContain('Not an LCA event')
  })

  it('adds the organizer line and the organizer as reply-to for a member-created event', () => {
    const m = buildRoundAlertEmail(payload({ organizer: { name: 'Sample Club', replyTo: 'host@sample.test.lca' } }), links)
    expect(m.html).toContain('Organized by Sample Club. Not an LCA event.')
    expect(m.text).toContain('Organized by Sample Club. Not an LCA event.')
    expect(m.replyTo).toBe('host@sample.test.lca')
  })

  it('escapes names', () => {
    const m = buildRoundAlertEmail(payload({ lines: [{ name: '<b>x</b>', text: 'Open', reason: 'player' }] }), links)
    expect(m.html).not.toContain('<b>x</b>')
    expect(m.html).toContain('&lt;b&gt;x&lt;/b&gt;')
  })
})
