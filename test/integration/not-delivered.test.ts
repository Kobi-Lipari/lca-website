// test/integration/not-delivered.test.ts
//
// The Not delivered list (decision 107): GET /api/admin/mail/not-delivered and POST
// /api/admin/mail/not-delivered/clear, through the real handlers, the real guard (requireListMailer) and the real seat
// reads, on the database every integration test builds from the migrations. MAIL_TOOLS_ON is read through a getter on
// the mocked switches module, set before every case.
//
// - Off: both answer 404 for everyone, before reading anything, and nothing is written.
// - On: an LCA admin with a second factor, the President seat's holder and the Media manager seat's holder each read
//   every address whole and may clear one; an LCA admin without a second factor is asked for one; an LCA Observer, an
//   officer, a club rep and a member are refused; signed out is 401.
// - The list counts from Friday, November 27, 2026, 9:29 PM CST: a stop or a spam report before it is not listed.
// - Clear takes a bounce or an LCA admin's stop off and writes one Admin activity row naming the address masked and
//   the reason; a spam report, an address not listed and one from before the start are refused, writing nothing.
// - The bounce rate counts the bounces of addresses a list or group message went to since the start, Amazon's own
//   suppressions left out and cleared ones kept, over those messages.
// Every address and name here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as listGet } from '../../functions/api/admin/mail/not-delivered'
import { onRequestPost as clearPost } from '../../functions/api/admin/mail/not-delivered/clear'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { NOT_ON_LIST } from '../../functions/utils/mail/notDelivered'
import { LIST_MAILERS_ONLY } from '../../functions/utils/auth'
import { seedAdmin, seedMember, seedPresident, seedSeat } from './factories'
import { invoke, resetHarness, type Aal } from './harness'
import { countingDb } from './mailRuns'

const flags = vi.hoisted(() => ({ toolsOn: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_TOOLS_ON() {
      return flags.toolsOn
    },
  }
})

const BEFORE = '2026-11-28 03:28:59'
const AT_START = '2026-11-28 03:29:00'
const ADMIN_SECOND_FACTOR = 'Two-factor authentication is required for admin access. Set it up in your account security settings.'

let seq = 0
const address = (name: string) => `${name}-${++seq}@sample.test.lca`
const member = (role?: string) => seedMember({ fullName: 'Player One', email: address(role ?? 'member'), role })

async function mediaManager(role?: string): Promise<string> {
  const id = await member(role)
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(MEDIA_MANAGER_SEAT).first<{ id: string }>()
  if (!seat) await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [id])
  else {
    await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`)
      .bind(`term-nd-${++seq}`, seat.id, id).run()
  }
  return id
}

async function president(): Promise<string> {
  const id = await member()
  await seedPresident(id)
  return id
}

async function stop(addr: string, reason: 'bounce' | 'admin', at: string, detail: string | null = 'General') {
  await env.DB.prepare('INSERT INTO mail_do_not_send (address, reason, detail, created_at) VALUES (?, ?, ?, ?)').bind(addr, reason, detail, at).run()
}

async function complaint(addr: string, at: string) {
  await env.DB.prepare('INSERT INTO mail_contacts (id, address, complained_at) VALUES (?, ?, ?)').bind(`contact-nd-${++seq}`, addr, at).run()
}

/** Sent messages since the start, each to a made-up member, in one campaign. */
async function sent(count: number, at = '2026-12-01 15:00:00', to: string[] = []) {
  const by = await member()
  const campaign = `campaign-nd-${++seq}`
  await env.DB.prepare(`INSERT INTO email_campaigns (id, subject, body_html, filter_json, created_by) VALUES (?, 'Sample newsletter', '<p>Example</p>', '{}', ?)`)
    .bind(campaign, by).run()
  for (let i = 0; i < count; i++) {
    await env.DB.prepare(`INSERT INTO email_campaign_recipients (id, campaign_id, member_id, email, status, sent_at) VALUES (?, ?, ?, ?, 'sent', ?)`)
      .bind(`recipient-nd-${++seq}`, campaign, by, to[i] ?? address('reader'), at).run()
  }
}

const list = async (as: string | undefined, aal: Aal = 'aal2') => {
  const res = await invoke(listGet, { as, aal, path: '/api/admin/mail/not-delivered' })
  return { status: res.status, body: await res.json<Record<string, unknown>>() }
}
const clear = async (as: string | undefined, addr: unknown, aal: Aal = 'aal2') => {
  const res = await invoke(clearPost, { method: 'POST', as, aal, body: { address: addr }, path: '/api/admin/mail/not-delivered/clear' })
  return { status: res.status, body: await res.json<Record<string, unknown>>() }
}
const clearedRows = async () => (await env.DB.prepare(
  `SELECT actor_id, target_label, detail FROM admin_audit_log WHERE action = 'mail_address_cleared' ORDER BY rowid`,
).all<{ actor_id: string; target_label: string; detail: string }>()).results

beforeEach(async () => {
  resetHarness()
  flags.toolsOn = true
  for (const table of ['mail_do_not_send', 'mail_contacts', 'admin_audit_log', 'email_campaign_recipients']) await env.DB.prepare(`DELETE FROM ${table}`).run()
})

describe('with the mail tools off', () => {
  it('answers 404 to everyone from both, reading nothing and writing nothing', async () => {
    flags.toolsOn = false
    const admin = await seedAdmin()
    const gone = address('gone')
    await stop(gone, 'bounce', '2026-12-01 12:00:00')
    for (const who of [admin, await president(), await mediaManager(), await member(), undefined]) {
      const { db, ran } = countingDb()
      const listed = await invoke(listGet, { as: who, env: { DB: db } })
      const cleared = await invoke(clearPost, { method: 'POST', as: who, body: { address: gone }, env: { DB: db } })
      expect([listed.status, await listed.json(), cleared.status, await cleared.json()]).toEqual([404, { error: 'Not found' }, 404, { error: 'Not found' }])
      expect(ran).toEqual([])
    }
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM mail_do_not_send').first<{ n: number }>())!.n).toBe(1)
  })
})

describe('with the mail tools on', () => {
  it('lists every address whole since the start, newest first, with why, and leaves out what came before it', async () => {
    const bounced = address('bounced'), stopped = address('stopped'), spam = address('spam'), old = address('old'), oldSpam = address('oldspam')
    await stop(old, 'bounce', BEFORE)
    await complaint(oldSpam, BEFORE)
    await stop(bounced, 'bounce', AT_START, 'NoEmail')
    await stop(stopped, 'admin', '2026-12-01 12:00:00', null)
    await complaint(spam, '2026-12-02T09:30:00.000Z')
    const { status, body } = await list(await seedAdmin())
    expect(status).toBe(200)
    expect(body.since).toBe(AT_START)
    expect(body.more).toBe(false)
    expect(body.addresses).toEqual([
      { address: spam, reason: 'complaint', detail: null, at: '2026-12-02 09:30:00', clearable: false },
      { address: stopped, reason: 'admin', detail: null, at: '2026-12-01 12:00:00', clearable: true },
      { address: bounced, reason: 'bounce', detail: 'NoEmail', at: AT_START, clearable: true },
    ])
  })

  it('lets an LCA admin, the president and the media manager read it whole, and refuses everyone else', async () => {
    const gone = address('gone')
    await stop(gone, 'bounce', '2026-12-01 12:00:00')
    for (const who of [await seedAdmin(), await president(), await mediaManager(), await mediaManager('lca_observer'), await mediaManager('lca_officer')]) {
      const { status, body } = await list(who)
      expect(status).toBe(200)
      expect((body.addresses as Array<{ address: string }>).map((a) => a.address)).toEqual([gone])
    }
    expect(await list(await seedAdmin(), 'aal1')).toEqual({ status: 403, body: { error: ADMIN_SECOND_FACTOR, mfaRequired: true } })
    for (const role of ['lca_observer', 'lca_officer']) expect(await list(await member(role))).toEqual({ status: 403, body: { error: LIST_MAILERS_ONLY } })
    // Everyone else gets the guard's own refusal, in one of its two forms of words, and no row.
    for (const role of ['member', 'club_rep', 'tournament_director']) {
      const refused = await list(await member(role))
      expect(refused.status, role).toBe(403)
      expect([LIST_MAILERS_ONLY, 'Forbidden'], role).toContain(refused.body.error)
      expect(refused.body.addresses, role).toBeUndefined()
    }
    expect(await list(undefined)).toEqual({ status: 401, body: { error: 'Unauthorized' } })
  })

  it('lets each of the three clear a bounce or a stop, writing one activity row each, with the address masked', async () => {
    const people = [await seedAdmin(), await president(), await mediaManager()]
    const addresses = [address('one'), address('two'), address('three')]
    await stop(addresses[0], 'bounce', '2026-12-01 12:00:00')
    await stop(addresses[1], 'admin', '2026-12-01 12:00:00', null)
    await stop(addresses[2], 'bounce', '2026-12-01 12:00:00')
    for (let i = 0; i < 3; i++) {
      const reason = i === 1 ? 'admin' : 'bounce'
      expect(await clear(people[i], `  ${addresses[i].toUpperCase()} `)).toEqual({ status: 200, body: { cleared: { address: addresses[i], reason } } })
    }
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM mail_do_not_send').first<{ n: number }>())!.n).toBe(0)
    const rows = await clearedRows()
    expect(rows).toEqual(people.map((actor, i) => ({ actor_id: actor, target_label: `${addresses[i][0]}...@sample.test.lca`, detail: JSON.stringify({ reason: i === 1 ? 'admin' : 'bounce', counted: false }) })))
  })

  it('refuses to clear a spam report, an address not listed, one from before the start, one cleared already, and a body with no address, writing nothing', async () => {
    const admin = await seedAdmin()
    const spam = address('spam'), old = address('old'), gone = address('gone')
    await complaint(spam, '2026-12-01 12:00:00')
    await stop(old, 'bounce', BEFORE)
    await stop(gone, 'bounce', '2026-12-01 12:00:00')
    expect(await clear(admin, gone)).toMatchObject({ status: 200 })
    for (const addr of [spam, old, gone, address('never')]) expect(await clear(admin, addr)).toEqual({ status: 404, body: { error: NOT_ON_LIST } })
    for (const body of [undefined, '', '   ', 7]) expect((await clear(admin, body)).status).toBe(400)
    expect(await clearedRows()).toHaveLength(1)
    expect((await env.DB.prepare('SELECT address FROM mail_do_not_send').all()).results).toEqual([{ address: old }])
  })

  it('refuses a clear to everyone the list refuses, writing nothing', async () => {
    const gone = address('gone')
    await stop(gone, 'bounce', '2026-12-01 12:00:00')
    for (const who of [await member('lca_observer'), await member(), undefined]) expect((await clear(who, gone)).status).toBeGreaterThanOrEqual(401)
    expect((await clear(await seedAdmin(), gone, 'aal1')).status).toBe(403)
    expect(await clearedRows()).toEqual([])
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM mail_do_not_send').first<{ n: number }>())!.n).toBe(1)
  })

  it('counts a bounce only for an address a message went to since the start, leaves out Amazon\'s own suppressions, and keeps a cleared one', async () => {
    const admin = await seedAdmin()
    expect((await list(admin)).body.bounceRate).toEqual({ bounces: 0, sent: 0, percent: null })
    const one = address('one'), two = address('two'), suppressed = address('suppressed'), elsewhere = address('elsewhere'), early = address('early')
    await sent(40, '2026-12-01 15:00:00', [one, `  ${two.toUpperCase()} `, suppressed])
    await sent(5, BEFORE, [early])
    await stop(one, 'bounce', '2026-12-01 16:00:00')
    await stop(two, 'bounce', '2026-12-01 16:00:00', 'NoEmail')
    await stop(suppressed, 'bounce', '2026-12-01 16:00:00', 'OnAccountSuppressionList')
    // A bounce of mail the lists did not send (a reply to a typed address), one whose only message came before the start, and a stop.
    await stop(elsewhere, 'bounce', '2026-12-01 16:00:00')
    await stop(early, 'bounce', '2026-12-01 16:00:00')
    await stop(address('three'), 'admin', '2026-12-01 12:00:00', null)
    expect((await list(admin)).body.bounceRate).toEqual({ bounces: 2, sent: 40, percent: 5 })
    await clear(admin, one)
    await clear(admin, elsewhere)
    expect((await list(admin)).body.bounceRate).toEqual({ bounces: 2, sent: 40, percent: 5 })
    expect((await clearedRows()).map((r) => JSON.parse(r.detail))).toEqual([{ reason: 'bounce', counted: true }, { reason: 'bounce', counted: false }])
  })
})
