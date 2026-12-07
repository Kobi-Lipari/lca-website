// test/integration/member-delete.test.ts
//
// DELETE /api/admin/members/[id] made safe (decisions 95 and 111): one
// all-or-nothing batch led by a guard, a 409 with the list of what stands in
// the way, the admin's choices sent back with a fingerprint, and "Turn off
// their account instead" for a member who has played, made an event or is
// named in the activity log, none of whom is ever deleted.
// - a member with nothing in the way is deleted by a DELETE with no body,
//   with one activity line naming no address;
// - a member with something in the way gets 409 with the list, named, and
//   nothing changes; games, an event they made, a line in the activity log
//   (as the one who acted or the one acted on) and a payment in progress
//   refuse the delete, each with its own words (decision 111);
// - choices: a child given a new guardian;
// - what stays: completed and failed payments with payer_name, replies on
//   other people's tickets; what goes:
//   entries (the place is freed), own tickets and the member's own rows;
// - the guard: a stale fingerprint and a member already gone change nothing;
// - who: not your own account, not a non-admin, not without a second factor;
//   a child's profile and a guest have no sign-in to remove;
// - migration 0075 not yet applied answers "Try again in a few minutes."
// - from the first review: a checkout started and left is kept, not a
//   blocker; two choices for one child are refused; a child's
//   profile or a walk-in is never a guardian; a child holding the member's
//   address takes the new guardian's; each kept tournament payment's event
//   is recorded; more than 100 children say so first; a walk-in turned off
//   stays a walk-in.
// - migration 0076's announce_requests: the requests the member asked for,
//   began or closed stay with the name emptied, counted with the other
//   records that name them.
// The site's clock is held at Thursday, December 3, 2026, so an event's date
// is still to come or already played on every day the tests run.
// Every person, address, club and event is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { ENTRY_GONE, onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { MEMBER_DELETE_WORDS, type MemberDeleteBlockers } from '../../domain/membership/memberDelete'
import { laggingDb } from './clubTables'
import { seedAdmin, seedMember, seedRegistration, seedSeat, seedTournament, seedTournamentDirector } from './factories'
import { emailOutbox, invoke, resetHarness, stripeSessions } from './harness'

let signIns: string[] = []
/** The sign-in service refuses the account delete, as when it is down. */
let signInFails = false
/** Runs while Stripe is making a checkout session, before it answers: a step that lands in Pay now's call. */
let whileStripeAnswers: (() => Promise<void>) | null = null
let underneath: typeof fetch
let seq = 0

/**
 * The site's clock, held at noon in Louisiana on Thursday, December 3, 2026, as published-review-edges.test.ts holds
 * its own: the delete asks which paid entries are in events still to come by the date in Central time, and the events
 * here are dated against that day. Only Date is held, so SQLite's datetime('now'), which the checkout window reads,
 * runs on as before.
 */
const TODAY = new Date('2026-12-03T18:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(TODAY)
  resetHarness()
  signIns = []
  signInFails = false
  whileStripeAnswers = null
  underneath = globalThis.fetch
  // The sign-in service's account delete answers as it does for an account it holds, and each call is counted.
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input as RequestInfo, init)
    const url = new URL(request.url)
    if (url.origin === 'https://test-supabase.local' && url.pathname.startsWith('/auth/v1/admin/users/') && request.method === 'DELETE') {
      signIns.push(decodeURIComponent(url.pathname.split('/').pop() ?? ''))
      if (signInFails) return Response.json({ msg: 'example outage' }, { status: 500 })
      return Response.json({})
    }
    if (url.hostname === 'api.stripe.com' && url.pathname === '/v1/checkout/sessions' && request.method === 'POST' && whileStripeAnswers) {
      const step = whileStripeAnswers
      whileStripeAnswers = null
      await step()
    }
    return underneath(input, init)
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = underneath
  vi.useRealTimers()
  vi.restoreAllMocks()
})

interface Refusal { error: string; blockers?: MemberDeleteBlockers; fingerprint?: string }

const remove = (as: string, id: string, body?: unknown, db?: D1Database) =>
  invoke(memberDelete, { method: 'DELETE', as, params: { id }, body, env: db ? { DB: db } : undefined })
/** A delete whose list holds paid entries in events still to come: read the list, then say a refund may be owed. */
async function removeSayingRefunds(as: string, id: string) {
  const first = await remove(as, id)
  expect(first.status).toBe(409)
  const { fingerprint, blockers } = await first.json<Refusal>()
  expect(blockers!.paidUpcoming.count).toBeGreaterThan(0)
  return remove(as, id, { fingerprint, choices: { refundsNoted: true } })
}
const exists = async (id: string) => (await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(id).first()) !== null
const one = <T = Record<string, unknown>>(sql: string, ...binds: unknown[]) => env.DB.prepare(sql).bind(...binds).first<T>()
const n = async (sql: string, ...binds: unknown[]) => (await one<{ n: number }>(sql, ...binds))!.n
const linesFor = (label: string) => env.DB.prepare("SELECT * FROM admin_audit_log WHERE action IN ('member_delete', 'member_turn_off') AND target_label = ?").bind(label).all()

/** A member with a name and address of their own. */
async function person(name: string, role = 'member'): Promise<string> {
  const k = ++seq
  return seedMember({ fullName: name, email: `person.${k}@example.org`, role })
}

/** Every row that names the member, by table, so a refusal can be shown to change nothing. */
async function snapshot(id: string): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  for (const [key, sql] of Object.entries({
    member: 'SELECT COUNT(*) AS n FROM members WHERE id = ?1',
    children: 'SELECT COUNT(*) AS n FROM members WHERE guardian_id = ?1',
    events: 'SELECT COUNT(*) AS n FROM tournaments WHERE created_by = ?1',
    entries: 'SELECT COUNT(*) AS n FROM registrations WHERE member_id = ?1',
    payments: 'SELECT COUNT(*) AS n FROM payments WHERE member_id = ?1',
    games: 'SELECT COUNT(*) AS n FROM tournament_games WHERE white_member_id = ?1 OR black_member_id = ?1',
    acted: 'SELECT COUNT(*) AS n FROM admin_audit_log WHERE actor_id = ?1',
    about: 'SELECT COUNT(*) AS n FROM admin_audit_log WHERE target_member_id = ?1',
    tickets: 'SELECT COUNT(*) AS n FROM support_tickets WHERE member_id = ?1',
    replies: 'SELECT COUNT(*) AS n FROM support_messages WHERE sender_id = ?1',
    ratings: 'SELECT COUNT(*) AS n FROM uscf_rating_history WHERE member_id = ?1',
    seats: 'SELECT COUNT(*) AS n FROM board_seat_assignments WHERE member_id = ?1',
    directing: 'SELECT COUNT(*) AS n FROM tournament_directors WHERE member_id = ?1',
    deletes: "SELECT COUNT(*) AS n FROM admin_audit_log WHERE action IN ('member_delete', 'member_turn_off') AND ?1 IS NOT NULL",
  })) counts[key] = await n(sql, id)
  return counts
}

async function game(event: string, white: string | null, black: string | null): Promise<void> {
  const k = ++seq
  await env.DB.prepare("INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id, result) VALUES (?, ?, 1, ?, 'Open', ?, ?, '1-0')")
    .bind(`game-${k}`, event, k, white, black).run()
}
async function payment(member: string, status: 'pending' | 'completed' | 'failed', reference = 'example-reference', type = 'membership'): Promise<string> {
  const id = `pay-${++seq}`
  await env.DB.prepare('INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 25, ?, ?, ?)').bind(id, member, type, reference, status).run()
  return id
}
/** A checkout started now and not yet finished: a pending payment with its checkout session. */
async function openCheckout(member: string): Promise<string> {
  const id = await payment(member, 'pending')
  await env.DB.prepare('UPDATE payments SET stripe_session_id = ? WHERE id = ?').bind(`cs_example_${seq}`, id).run()
  return id
}
async function logLine(actor: string, words: string, when = '2026-11-20 18:00:00'): Promise<string> {
  const id = `aud-example-${++seq}`
  await env.DB.prepare("INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label, created_at) VALUES (?, ?, 'person@example.org', 'club_edit', ?, ?)")
    .bind(id, actor, words, when).run()
  return id
}
async function child(guardian: string, name: string): Promise<string> {
  const id = `child-example-${++seq}`
  await env.DB.prepare("INSERT INTO members (id, email, full_name, guardian_id) VALUES (?, 'family@example.org', ?, ?)").bind(id, name, guardian).run()
  return id
}

describe('a member with nothing in the way', () => {
  it('is deleted by a DELETE with no body, with one activity line naming no address', async () => {
    const admin = await seedAdmin()
    // An id like the sign-in service's own, which its client asks for.
    const leaving = await seedMember({ id: crypto.randomUUID(), fullName: 'Player One', email: 'player.one@example.org', role: 'club_rep' })
    const res = await remove(admin, leaving)
    expect(res.status).toBe(200)
    expect(await res.response.text()).toBe('{"success":true,"authDeleted":true}')
    expect(await exists(leaving)).toBe(false)
    expect(signIns).toEqual([leaving])
    const lines = (await linesFor('Player One')).results as Array<Record<string, string | null>>
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ actor_id: admin, action: 'member_delete', target_member_id: null, target_label: 'Player One' })
    const detail = JSON.parse(lines[0].detail as string) as Record<string, unknown>
    expect(detail).toMatchObject({ member_id: leaving, role: 'club_rep', children: [] })
    expect(detail).not.toHaveProperty('events')
    expect(detail.counts).toMatchObject({ entries: 0, payments_kept: 0 })
    expect(lines[0].detail).not.toContain('@')
  })
})

describe('a member with something in the way', () => {
  it('gets 409 with the list, each item named, and nothing changes', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Two')
    const event = await seedTournament({ name: 'Sample Winter Open', date: '2026-12-12', createdBy: leaving })
    const kid = await child(leaving, 'Player Three')
    await logLine(leaving, 'Example Chess Club')
    const played = await seedTournament({ name: 'Sample Fall Swiss', date: '2026-10-10' })
    await seedRegistration({ tournamentId: played, memberId: leaving })
    const before = await snapshot(leaving)

    const res = await remove(admin, leaving)
    expect(res.status).toBe(409)
    const body = await res.json<Refusal>()
    // An event they made is said first; the list names the log line as well.
    expect(body.error).toBe(MEMBER_DELETE_WORDS.events)
    expect(typeof body.fingerprint).toBe('string')
    const b = body.blockers!
    expect(b.member).toEqual({ id: leaving, fullName: 'Player Two', role: 'member' })
    expect(b.events).toEqual({ count: 1, items: [{ id: event, name: 'Sample Winter Open', date: '2026-12-12' }] })
    expect(b).not.toHaveProperty('owners')
    expect(b.children).toEqual({ count: 1, items: [{ id: kid, fullName: 'Player Three' }] })
    expect(b.logLines.count).toBe(1)
    expect(b.logLines.items[0]).toMatchObject({ action: 'club_edit', date: '2026-11-20 18:00:00', words: 'Example Chess Club' })
    expect(b.registrations).toMatchObject({ count: 1, items: [{ name: 'Sample Fall Swiss', date: '2026-10-10' }] })
    expect(b.games.count).toBe(0)
    expect(b.pendingPayments).toBe(0)
    expect(await snapshot(leaving)).toEqual(before)
    expect(signIns).toEqual([])
  })

  it('asks for a choice, with its own words, when only a child account stands in the way', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Two A')
    await child(leaving, 'Player Two B')
    const res = await remove(admin, leaving)
    expect(res.status).toBe(409)
    const body = await res.json<Refusal>()
    expect(body.error).toBe(MEMBER_DELETE_WORDS.needsChoice)
    expect(body.blockers!.events.count).toBe(0)
    expect(body.blockers!.logLines.count).toBe(0)
  })

  it('names at most 20 of a kind and counts the rest', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Four')
    for (let i = 0; i < 23; i++) await seedTournament({ name: `Sample Open ${i}`, date: '2026-12-12', createdBy: leaving })
    const body = await (await remove(admin, leaving)).json<Refusal>()
    expect(body.blockers!.events.count).toBe(23)
    expect(body.blockers!.events.items).toHaveLength(20)
  })

  it('refuses a member who has played, even with choices, and offers to turn the account off', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Five')
    const opponent = await person('Player Six')
    const event = await seedTournament({ name: 'Sample Spring Swiss', date: '2026-04-11' })
    await game(event, opponent, leaving)
    const before = await snapshot(leaving)
    const first = await remove(admin, leaving)
    expect(first.status).toBe(409)
    const body = await first.json<Refusal>()
    expect(body.error).toBe(MEMBER_DELETE_WORDS.games)
    expect(body.blockers!.games).toEqual({ count: 1, items: [{ id: event, name: 'Sample Spring Swiss', date: '2026-04-11', games: 1 }] })
    const second = await remove(admin, leaving, { fingerprint: body.fingerprint, choices: {} })
    expect(second.status).toBe(409)
    expect((await second.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.games)
    expect(await snapshot(leaving)).toEqual(before)
  })

  it('refuses while a payment is in progress, with no choice', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Seven')
    await openCheckout(leaving)
    const before = await snapshot(leaving)
    const first = await remove(admin, leaving)
    expect(first.status).toBe(409)
    const body = await first.json<Refusal>()
    expect(body.error).toBe('Nothing was changed. A payment is still in progress. Try again later.')
    expect(body.blockers!.pendingPayments).toBe(1)
    const second = await remove(admin, leaving, { fingerprint: body.fingerprint, choices: {} })
    expect((await second.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.pending)
    expect(await snapshot(leaving)).toEqual(before)
  })
})

describe('the choices', () => {
  it('refuses a member who made an event, with or without choices, and changes nothing (decision 111)', async () => {
    const admin = await seedAdmin()
    const other = await person('Player Eight', 'lca_admin')
    const leaving = await person('Player Ten')
    const given = await seedTournament({ name: 'Sample Given Open', date: '2026-12-12', createdBy: leaving })
    const empty = await seedTournament({ name: 'Sample Empty Open', date: '2027-01-09', createdBy: leaving })
    const before = await snapshot(leaving)
    const first = await remove(admin, leaving)
    expect(first.status).toBe(409)
    const { error, fingerprint, blockers } = await first.json<Refusal>()
    expect(error).toBe(MEMBER_DELETE_WORDS.events)
    expect(error).toBe("Nothing was changed. They made events on the site, so their account can't be deleted. Turn off their account instead.")
    expect(blockers!.events.count).toBe(2)
    // Choices for the events, as the window once sent them, change nothing: the account is never deleted.
    for (const choices of [{}, { events: [{ id: given, action: 'give', to: other }, { id: empty, action: 'delete' }] }, { rest: admin }]) {
      const res = await remove(admin, leaving, { fingerprint, choices })
      expect(res.status).toBe(409)
      expect((await res.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.events)
    }
    expect(await snapshot(leaving)).toEqual(before)
    expect(await one('SELECT created_by FROM tournaments WHERE id = ?', given)).toEqual({ created_by: leaving })
    expect(await one('SELECT id FROM tournaments WHERE id = ?', empty)).toEqual({ id: empty })
    expect(signIns).toEqual([])
  })

  it('refuses a member who made an event even when its creator is the only thing that names them', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Eleven')
    const event = await seedTournament({ name: 'Sample Default Open', date: '2026-12-12', createdBy: leaving })
    const res = await remove(admin, leaving)
    expect(res.status).toBe(409)
    expect((await res.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.events)
    expect(await exists(leaving)).toBe(true)
    expect(await one('SELECT created_by FROM tournaments WHERE id = ?', event)).toEqual({ created_by: leaving })
  })

  it('refuses a member the activity log names as the one who acted, and keeps the line linked to them (decision 111)', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Twelve')
    const line = await logLine(leaving, 'Example Chess Club')
    const before = await snapshot(leaving)
    const first = await remove(admin, leaving)
    expect(first.status).toBe(409)
    const body = await first.json<Refusal>()
    expect(body.error).toBe(MEMBER_DELETE_WORDS.history)
    expect(body.error).toBe("Nothing was changed. They appear in the activity log, so their account can't be deleted. Turn off their account instead.")
    expect(body.blockers!.logLines).toMatchObject({ count: 1, items: [{ id: line, action: 'club_edit', words: 'Example Chess Club' }] })
    const second = await remove(admin, leaving, { fingerprint: body.fingerprint, choices: {} })
    expect(second.status).toBe(409)
    expect((await second.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.history)
    expect(await snapshot(leaving)).toEqual(before)
    expect(await one('SELECT actor_id, actor_label FROM admin_audit_log WHERE id = ?', line)).toEqual({ actor_id: leaving, actor_label: null })
  })

  it('refuses a member the activity log names as the one acted on, and lists that line too', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Fourteen')
    await env.DB.prepare("INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, created_at) VALUES ('aud-about-fourteen', ?, 'admin@example.org', 'role_change', ?, 'Player Fourteen', '2026-11-21 18:00:00')").bind(admin, leaving).run()
    const before = await snapshot(leaving)
    const res = await remove(admin, leaving)
    expect(res.status).toBe(409)
    const body = await res.json<Refusal>()
    expect(body.error).toBe(MEMBER_DELETE_WORDS.history)
    expect(body.blockers!.logLines).toMatchObject({ count: 1, items: [{ id: 'aud-about-fourteen', action: 'role_change', words: 'Player Fourteen' }] })
    expect(await snapshot(leaving)).toEqual(before)
    expect(await one("SELECT target_member_id FROM admin_audit_log WHERE id = 'aud-about-fourteen'")).toEqual({ target_member_id: leaving })
  })

  it('counts a line that names the member both ways once', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Fifteen')
    await env.DB.prepare("INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label) VALUES ('aud-self-fifteen', ?1, 'person@example.org', 'profile_edit', ?1, 'Player Fifteen')").bind(leaving).run()
    await logLine(leaving, 'Example Chess Club')
    const body = await (await remove(admin, leaving)).json<Refusal>()
    expect(body.blockers!.logLines.count).toBe(2)
  })

  it('turns off a member who made an event or is in the activity log, keeping their name on both', async () => {
    const admin = await seedAdmin()
    const maker = await seedMember({ id: crypto.randomUUID(), fullName: 'Player Twelve A', email: 'player.twelve.a@example.org', role: 'tournament_director' })
    const event = await seedTournament({ name: 'Sample Kept Open', date: '2026-12-12', createdBy: maker })
    const actor = await seedMember({ id: crypto.randomUUID(), fullName: 'Player Twelve B', email: 'player.twelve.b@example.org', role: 'club_rep' })
    const line = await logLine(actor, 'Example Chess Club')
    for (const [id, words] of [[maker, MEMBER_DELETE_WORDS.events], [actor, MEMBER_DELETE_WORDS.history]] as const) {
      const first = await (await remove(admin, id)).json<Refusal>()
      expect(first.error, id).toBe(words)
      const res = await remove(admin, id, { fingerprint: first.fingerprint, turnOff: true })
      expect(res.status, id).toBe(200)
      expect(await res.json(), id).toEqual({ success: true, turnedOff: true, authDeleted: true })
      expect(await one('SELECT role FROM members WHERE id = ?', id), id).toEqual({ role: 'member' })
    }
    expect(await one('SELECT created_by FROM tournaments WHERE id = ?', event)).toEqual({ created_by: maker })
    expect(await one('SELECT actor_id FROM admin_audit_log WHERE id = ?', line)).toEqual({ actor_id: actor })
    expect(signIns).toEqual([maker, actor])
    const detail = JSON.parse(((await linesFor('Player Twelve A')).results[0] as { detail: string }).detail) as { counts: Record<string, number> }
    expect(detail.counts).toMatchObject({ games: 0, events: 1 })
  })

  it('gives each child account a new guardian, and refuses until each has one', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Sixteen')
    const keeper = await person('Player Seventeen')
    const first = await child(leaving, 'Player Eighteen')
    const second = await child(leaving, 'Player Nineteen')
    const { fingerprint } = await (await remove(admin, leaving)).json<Refusal>()
    const before = await snapshot(leaving)
    for (const children of [[], [{ id: first, guardian: keeper }], [{ id: first, guardian: keeper }, { id: second, guardian: leaving }], [{ id: first, guardian: keeper }, { id: second, guardian: second }]]) {
      const res = await remove(admin, leaving, { fingerprint, choices: { children } })
      expect(res.status).toBe(409)
      expect((await res.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.guardian)
    }
    expect(await snapshot(leaving)).toEqual(before)
    const res = await remove(admin, leaving, { fingerprint, choices: { children: [{ id: first, guardian: keeper }, { id: second, guardian: admin }] } })
    expect(res.status).toBe(200)
    expect(await one('SELECT guardian_id FROM members WHERE id = ?', first)).toEqual({ guardian_id: keeper })
    expect(await one('SELECT guardian_id FROM members WHERE id = ?', second)).toEqual({ guardian_id: admin })
  })
})

describe('what stays and what goes', () => {
  it('keeps completed and failed payments with the payer\'s name and no member, and removes entries, freeing the place', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Twenty One')
    const event = await seedTournament({ name: 'Sample Full Open', date: '2027-02-13', maxPlayers: 1 })
    const entry = await seedRegistration({ tournamentId: event, memberId: leaving })
    const paid = await payment(leaving, 'completed', entry, 'tournament')
    const failed = await payment(leaving, 'failed')
    expect(await n('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?', event)).toBe(1)
    // A paid entry in an event still to come: the admin says a refund may be owed.
    expect((await removeSayingRefunds(admin, leaving)).status).toBe(200)
    expect(await one('SELECT member_id, payer_name, status, reference_id FROM payments WHERE id = ?', paid)).toEqual({ member_id: null, payer_name: 'Player Twenty One', status: 'completed', reference_id: entry })
    expect(await one('SELECT member_id, payer_name FROM payments WHERE id = ?', failed)).toEqual({ member_id: null, payer_name: 'Player Twenty One' })
    expect(await n('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?', event)).toBe(0)
  })

  it('keeps the member\'s replies on other people\'s tickets and removes their own tickets and the messages on them', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Twenty Three')
    const asker = await person('Player Twenty Four')
    const k = ++seq
    await env.DB.prepare("INSERT INTO support_tickets (id, member_id, name, email, subject) VALUES (?, ?, 'Player Twenty Four', 'asker@example.org', 'A question')").bind(`ticket-other-${k}`, asker).run()
    await env.DB.prepare("INSERT INTO support_tickets (id, member_id, name, email, subject) VALUES (?, ?, 'Player Twenty Three', 'own@example.org', 'My question')").bind(`ticket-own-${k}`, leaving).run()
    await env.DB.prepare("INSERT INTO support_messages (id, ticket_id, sender_id, sender_type, body) VALUES (?, ?, ?, 'admin', 'Here is the answer.')").bind(`msg-reply-${k}`, `ticket-other-${k}`, leaving).run()
    await env.DB.prepare("INSERT INTO support_messages (id, ticket_id, sender_id, sender_type, body, is_note, logged_by) VALUES (?, ?, ?, 'admin', 'A note.', 1, ?)").bind(`msg-note-${k}`, `ticket-other-${k}`, admin, leaving).run()
    await env.DB.prepare("INSERT INTO support_messages (id, ticket_id, sender_id, sender_type, body) VALUES (?, ?, ?, 'member', 'My words.')").bind(`msg-own-${k}`, `ticket-own-${k}`, leaving).run()
    const { blockers } = await (await remove(admin, leaving, undefined)).json<Refusal>().catch(() => ({ blockers: undefined }))
    expect(blockers).toBeUndefined()
    expect(await one('SELECT sender_id, body FROM support_messages WHERE id = ?', `msg-reply-${k}`)).toEqual({ sender_id: null, body: 'Here is the answer.' })
    expect(await one('SELECT logged_by, body FROM support_messages WHERE id = ?', `msg-note-${k}`)).toEqual({ logged_by: null, body: 'A note.' })
    expect(await one('SELECT id FROM support_tickets WHERE id = ?', `ticket-own-${k}`)).toBeNull()
    expect(await one('SELECT id FROM support_messages WHERE id = ?', `msg-own-${k}`)).toBeNull()
    expect(await exists(leaving)).toBe(false)
  })

  it('removes the member\'s own rows that have no choice: rating history, seats, director rows and reminders', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Twenty Five')
    const event = await seedTournament({ name: 'Sample Rows Open', date: '2027-03-13' })
    await seedTournamentDirector(event, leaving)
    await seedSeat({ slug: `sample-seat-${++seq}` }, [leaving])
    await env.DB.prepare("INSERT INTO uscf_rating_history (member_id, rating_system, rating) VALUES (?, 'R', 1500)").bind(leaving).run()
    await env.DB.prepare("INSERT INTO scan_usage (member_id, day, count) VALUES (?, '2026-11-30', 2)").bind(leaving).run()
    expect((await remove(admin, leaving)).status).toBe(200)
    for (const table of ['uscf_rating_history', 'scan_usage', 'board_seat_assignments', 'tournament_directors']) {
      expect(await n(`SELECT COUNT(*) AS n FROM ${table} WHERE member_id = ?`, leaving), table).toBe(0)
    }
  })

  it('keeps the event requests of migration 0076 the member asked for, began or closed, with the name emptied, and counts them', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Seventy One')
    const other = await person('Player Seventy Two')
    const request = async (asked: string | null, started: string | null, closed: string | null, status: string) => {
      const id = `announce-example-${++seq}`
      await env.DB.prepare("INSERT INTO announce_requests (id, event_kind, event_id, requested_by, started_by, closed_by, status) VALUES (?, 'tournament', ?, ?, ?, ?, ?)")
        .bind(id, `event-example-${seq}`, asked, started, closed, status).run()
      return id
    }
    const asked = await request(leaving, null, null, 'asked')
    const begun = await request(other, leaving, null, 'being_written')
    const closed = await request(other, other, leaving, 'closed')
    const untouched = await request(other, other, other, 'sent')
    const res = await remove(admin, leaving)
    expect(res.status).toBe(200)
    expect(await exists(leaving)).toBe(false)
    const row = (id: string) => one<Record<string, string | null>>('SELECT requested_by, started_by, closed_by, status FROM announce_requests WHERE id = ?', id)
    expect(await row(asked)).toEqual({ requested_by: null, started_by: null, closed_by: null, status: 'asked' })
    expect(await row(begun)).toEqual({ requested_by: other, started_by: null, closed_by: null, status: 'being_written' })
    expect(await row(closed)).toEqual({ requested_by: other, started_by: other, closed_by: null, status: 'closed' })
    expect(await row(untouched)).toEqual({ requested_by: other, started_by: other, closed_by: other, status: 'sent' })
    const lines = (await linesFor('Player Seventy One')).results as Array<Record<string, string | null>>
    expect(lines).toHaveLength(1)
    expect((JSON.parse(lines[0].detail as string) as { counts: Record<string, number> }).counts).toMatchObject({ names_cleared: 3 })
  })

  it('lists those requests among the other records that name the member when something else stands in the way', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Seventy Three')
    await env.DB.prepare("INSERT INTO announce_requests (id, event_kind, event_id, requested_by, started_by) VALUES (?, 'listing', ?, ?, ?)")
      .bind(`announce-example-${++seq}`, `listing-example-${seq}`, leaving, leaving).run()
    await child(leaving, 'Player Seventy Four')
    const res = await remove(admin, leaving)
    expect(res.status).toBe(409)
    const body = (await res.json()) as Refusal
    expect(body.blockers?.counts.namesCleared).toBe(2)
    expect(await n('SELECT COUNT(*) AS n FROM announce_requests WHERE requested_by = ?1 AND started_by = ?1', leaving)).toBe(1)
  })
})

describe('paid entries in events still to come', () => {
  /** A paid entry, and its payment: by card (with a payment intent) or not. */
  async function paidEntry(member: string, event: string, card: boolean, amount = 35): Promise<string> {
    const entry = await seedRegistration({ tournamentId: event, memberId: member, paymentStatus: 'paid' })
    const id = await payment(member, 'completed', entry, 'tournament')
    await env.DB.prepare('UPDATE payments SET amount = ? WHERE id = ?').bind(amount, id).run()
    if (card) await env.DB.prepare("UPDATE payments SET stripe_payment_intent = 'pi_example' WHERE id = ?").bind(id).run()
    return entry
  }

  it('counts a card charge recorded on its own for an entry marked paid by hand, tells the organizers, and records its event', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Ninety Seven')
    const event = await seedTournament({ name: 'Sample Door Open', date: '2027-05-15' })
    // Cash recorded at the door: the entry is paid, its own row still pending.
    const entry = await seedRegistration({ tournamentId: event, memberId: leaving, paymentStatus: 'paid' })
    await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status, created_at) VALUES (?, ?, 30, 'tournament', ?, 'pending', datetime('now', '-10 days'))")
      .bind(`pay-${entry}`, leaving, entry).run()
    // An old checkout paid after that, recorded as a charge of its own (functions/utils/payments/settleTournament.ts).
    const extra = `pay-extra-pi_example_door-pay-${entry}`
    await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_payment_intent) VALUES (?, ?, 30, 'tournament', ?, 'completed', 'pi_example_door')")
      .bind(extra, leaving, `extra:${entry}`).run()

    const first = await remove(admin, leaving)
    expect(first.status).toBe(409)
    const body = await first.json<Refusal>()
    expect(body.blockers!.paidUpcoming).toEqual({ count: 1, items: [{ id: entry, name: 'Sample Door Open', date: '2027-05-15', amount: 30 }] })
    const res = await remove(admin, leaving, { fingerprint: body.fingerprint, choices: { refundsNoted: true } })
    expect(res.status).toBe(200)

    expect(emailOutbox.filter((m) => m.subject.startsWith('Member deleted: ')).map((m) => m.subject))
      .toEqual(['Member deleted: Player Ninety Seven (Sample Door Open), paid $30'])
    const detail = JSON.parse(((await linesFor('Player Ninety Seven')).results[0] as { detail: string }).detail) as { event_payments: unknown[]; paid_upcoming: string[] }
    expect(detail.paid_upcoming).toEqual([entry])
    expect(detail.event_payments).toEqual([{ payment_id: extra, event_id: event }, { payment_id: `pay-${entry}`, event_id: event }])
  })

  it('asks the admin to say a refund may be owed, refuses a delete that does not, and changes nothing', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Sixty One')
    const coming = await seedTournament({ name: 'Sample Coming Open', date: '2027-05-08' })
    const entry = await paidEntry(leaving, coming, true)
    // An earlier checkout for the same entry that failed: its amount is never the one shown.
    await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES ('pay-0-failed-example', ?, 99, 'tournament', ?, 'failed')").bind(leaving, entry).run()
    const before = await snapshot(leaving)
    const first = await remove(admin, leaving)
    expect(first.status).toBe(409)
    const body = await first.json<Refusal>()
    expect(body.error).toBe(MEMBER_DELETE_WORDS.needsChoice)
    expect(body.blockers!.paidUpcoming).toEqual({ count: 1, items: [{ id: entry, name: 'Sample Coming Open', date: '2027-05-08', amount: 35 }] })
    const unsaid = await remove(admin, leaving, { fingerprint: body.fingerprint, choices: {} })
    expect(unsaid.status).toBe(409)
    expect((await unsaid.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.refunds)
    expect(await snapshot(leaving)).toEqual(before)
    expect(emailOutbox).toHaveLength(0)
  })

  it('once said, deletes, and tells the organizers once for each entry paid by card, naming no address', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Sixty Two')
    const spring = await seedTournament({ name: 'Sample Spring Open', date: '2027-04-10' })
    const summer = await seedTournament({ name: 'Sample Summer Open', date: '2027-06-12' })
    const cash = await seedTournament({ name: 'Sample Cash Open', date: '2027-07-10' })
    const past = await seedTournament({ name: 'Sample Past Open', date: '2026-01-10' })
    const entries = [await paidEntry(leaving, spring, true), await paidEntry(leaving, summer, true, 35.5), await paidEntry(leaving, cash, false)]
    await paidEntry(leaving, past, true)
    const res = await removeSayingRefunds(admin, leaving)
    expect(res.status).toBe(200)
    expect(await exists(leaving)).toBe(false)
    const notes = emailOutbox.filter((m) => m.subject.startsWith('Member deleted: '))
    expect(notes.map((m) => [m.to, m.subject])).toEqual([
      ['contact@louisianachess.org', 'Member deleted: Player Sixty Two (Sample Spring Open), paid $35'],
      ['contact@louisianachess.org', 'Member deleted: Player Sixty Two (Sample Summer Open), paid $35.50'],
    ])
    expect(notes[0].html).toContain('Saturday, April 10, 2027')
    expect(notes[0].html).toContain('Decide on a refund in the Stripe dashboard.')
    for (const note of notes) expect(note.html).not.toContain('@')
    const detail = JSON.parse(((await linesFor('Player Sixty Two')).results[0] as { detail: string }).detail) as { paid_upcoming: string[] }
    expect([...detail.paid_upcoming].sort()).toEqual([...entries].sort())
  })

  it('needs nothing said for a paid entry in an event already played, an entry not paid, or a free one', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Sixty Three')
    await paidEntry(leaving, await seedTournament({ name: 'Sample Old Open', date: '2026-02-14' }), true)
    await seedRegistration({ tournamentId: await seedTournament({ name: 'Sample Unpaid Open', date: '2027-08-14' }), memberId: leaving, paymentStatus: 'pending' })
    // A free entry is written as paid, with a completed payment of nothing.
    await paidEntry(leaving, await seedTournament({ name: 'Sample Free Open', date: '2027-09-11' }), false, 0)
    const res = await remove(admin, leaving)
    expect(res.status).toBe(200)
    expect(emailOutbox).toHaveLength(0)
  })
})

describe('the guard', () => {
  it('refuses a stale fingerprint with "Nothing was changed." and answers the list read again', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Twenty Six')
    await seedTournament({ name: 'Sample Stale Open', date: '2026-12-12', createdBy: leaving })
    const first = await (await remove(admin, leaving)).json<Refusal>()
    await env.DB.prepare("INSERT INTO uscf_rating_history (member_id, rating_system, rating) VALUES (?, 'R', 1400)").bind(leaving).run()
    const before = await snapshot(leaving)
    const res = await remove(admin, leaving, { fingerprint: first.fingerprint, choices: {} })
    expect(res.status).toBe(409)
    const body = await res.json<Refusal>()
    expect(body.error).toBe(MEMBER_DELETE_WORDS.changed)
    expect(body.error.startsWith('Nothing was changed.')).toBe(true)
    expect(body.fingerprint).not.toBe(first.fingerprint)
    expect(body.blockers!.counts.ratingHistory).toBe(1)
    expect(await snapshot(leaving)).toEqual(before)
  })

  it('stops the batch when a checkout begins between the read and the write', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Twenty Seven')
    const db = env.DB
    // A checkout begins just before the batch runs, after every read. No foreign key stops the batch for it: a
    // payment row would only lose its member, so only the guard keeps the payer from being charged for nothing.
    let started: string | null = null
    const racing = {
      prepare: (sql: string) => db.prepare(sql),
      batch: async (statements: D1PreparedStatement[]) => {
        if (!started) started = await openCheckout(leaving)
        return db.batch(statements)
      },
    } as unknown as D1Database
    const res = await remove(admin, leaving, undefined, racing)
    expect(res.status).toBe(409)
    expect((await res.json<Refusal>()).error).toMatch(/^Nothing was changed\./)
    expect(await exists(leaving)).toBe(true)
    expect(await one('SELECT member_id, payer_name FROM payments WHERE id = ?', started)).toEqual({ member_id: leaving, payer_name: null })
    expect(await n("SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'member_delete' AND target_label = 'Player Twenty Seven'")).toBe(0)
  })

  it('refuses a member already gone when the batch runs, and writes no line', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Twenty Nine')
    const db = env.DB
    const racing = {
      prepare: (sql: string) => db.prepare(sql),
      batch: async (statements: D1PreparedStatement[]) => {
        await db.prepare('DELETE FROM members WHERE id = ?').bind(leaving).run()
        return db.batch(statements)
      },
    } as unknown as D1Database
    const res = await remove(admin, leaving, undefined, racing)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: MEMBER_DELETE_WORDS.gone })
    expect(await n("SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'member_delete' AND target_label = 'Player Twenty Nine'")).toBe(0)
    expect(signIns).toEqual([])
  })
})

describe('who may delete, and the sign-in', () => {
  it('refuses the admin\'s own account', async () => {
    const admin = await seedAdmin()
    const res = await remove(admin, admin)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: MEMBER_DELETE_WORDS.ownAccount })
    expect(await exists(admin)).toBe(true)
  })

  it('refuses a non-admin and an admin without a second factor', async () => {
    const leaving = await person('Player Thirty')
    const plain = await person('Player Thirty One')
    const admin = await seedAdmin()
    expect((await remove(plain, leaving)).status).toBe(403)
    expect((await invoke(memberDelete, { method: 'DELETE', as: admin, aal: 'aal1', params: { id: leaving } })).status).toBe(403)
    expect(await exists(leaving)).toBe(true)
  })

  it('skips the sign-in for a child\'s profile and for a guest, and answers authDeleted true', async () => {
    const admin = await seedAdmin()
    const guardian = await person('Player Thirty Two')
    const kid = await child(guardian, 'Player Thirty Three')
    const guest = await person('Player Thirty Four', 'guest')
    for (const id of [kid, guest]) {
      const res = await remove(admin, id)
      expect(res.status, id).toBe(200)
      expect(await res.response.text(), id).toBe('{"success":true,"authDeleted":true}')
    }
    expect(signIns).toEqual([])
  })

  it('answers "Try again in a few minutes." before migration 0075 has run, for a delete that needs its columns', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Thirty Five')
    await payment(leaving, 'completed')
    const before = await snapshot(leaving)
    for (const name of ['payer_name', 'actor_label']) {
      const res = await remove(admin, leaving, undefined, laggingDb({ name, kind: 'column' }))
      expect(res.status, name).toBe(409)
      expect(await res.json(), name).toEqual({ error: 'Nothing was changed. Try again in a few minutes.' })
    }
    expect(await snapshot(leaving)).toEqual(before)
    // A member with nothing to keep is deleted as before.
    const plain = await person('Player Thirty Six')
    expect((await remove(admin, plain, undefined, laggingDb({ name: 'payer_name', kind: 'column' }))).status).toBe(200)
    expect(await exists(plain)).toBe(false)
  })
})

describe('a sign-in that could not be removed', () => {
  const leftLines = (label: string) =>
    env.DB.prepare("SELECT actor_id, target_member_id, target_label, detail FROM admin_audit_log WHERE action = 'member_signin_left' AND target_label = ?").bind(label).all<Record<string, string | null>>()

  it('after a delete, answers authDeleted false and writes a second line with the sign-in\'s id, naming no address', async () => {
    const admin = await seedAdmin()
    const leaving = await seedMember({ id: crypto.randomUUID(), fullName: 'Player Sixty Four', email: 'player.sixty.four@example.org' })
    signInFails = true
    const res = await remove(admin, leaving)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, authDeleted: false })
    expect(signIns).toEqual([leaving])
    expect(await exists(leaving)).toBe(false)
    const lines = (await leftLines('Player Sixty Four')).results
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ actor_id: admin, target_member_id: null, target_label: 'Player Sixty Four' })
    expect(JSON.parse(lines[0].detail!)).toEqual({ member_id: leaving, after: 'delete' })
    expect(lines[0].detail).not.toContain('@')
  })

  it('after a turn off, answers authDeleted false and writes the line naming the member, who stays', async () => {
    const admin = await seedAdmin()
    const leaving = await seedMember({ id: crypto.randomUUID(), fullName: 'Player Sixty Five', email: 'player.sixty.five@example.org', role: 'club_rep' })
    const opponent = await person('Player Sixty Six')
    await game(await seedTournament({ name: 'Sample Turn Off Open', date: '2026-03-14' }), leaving, opponent)
    const { fingerprint } = await (await remove(admin, leaving)).json<Refusal>()
    signInFails = true
    const res = await remove(admin, leaving, { fingerprint, turnOff: true })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, turnedOff: true, authDeleted: false })
    expect(await exists(leaving)).toBe(true)
    const lines = (await leftLines('Player Sixty Five')).results
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ actor_id: admin, target_member_id: leaving })
    expect(JSON.parse(lines[0].detail!)).toEqual({ member_id: leaving, after: 'turn_off' })
  })

  it('writes no such line when the sign-in was removed', async () => {
    const admin = await seedAdmin()
    const leaving = await seedMember({ id: crypto.randomUUID(), fullName: 'Player Sixty Seven', email: 'player.sixty.seven@example.org' })
    expect(await (await remove(admin, leaving)).json()).toEqual({ success: true, authDeleted: true })
    expect((await leftLines('Player Sixty Seven')).results).toHaveLength(0)
  })
})

describe('Turn off their account instead', () => {
  it('keeps the name on results, ends the seats, removes the roles, writes its line and removes the sign-in', async () => {
    const admin = await seedAdmin()
    const leaving = await seedMember({ id: crypto.randomUUID(), fullName: 'Player Thirty Seven', email: 'player.thirty.seven@example.org', role: 'tournament_director' })
    const opponent = await person('Player Thirty Eight')
    const event = await seedTournament({ name: 'Sample Results Open', date: '2026-09-12' })
    await game(event, leaving, opponent)
    await seedTournamentDirector(event, leaving)
    await seedSeat({ slug: `sample-turn-off-${++seq}` }, [leaving])
    const club = `club-example-${seq}`
    await env.DB.prepare("INSERT INTO clubs (id, name, city) VALUES (?, 'Example Chess Club', 'Example City')").bind(club).run()
    await env.DB.prepare("INSERT INTO club_officers (id, club_id, member_id, role) VALUES (?, ?, ?, 'President')").bind(`officer-${seq}`, club, leaving).run()
    const first = await (await remove(admin, leaving)).json<Refusal>()
    expect(first.error).toBe(MEMBER_DELETE_WORDS.games)

    const stale = await remove(admin, leaving, { fingerprint: 'not the list', turnOff: true })
    expect(stale.status).toBe(409)
    expect((await stale.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.changed)

    const res = await remove(admin, leaving, { fingerprint: first.fingerprint, turnOff: true })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, turnedOff: true, authDeleted: true })
    expect(await one('SELECT full_name, role FROM members WHERE id = ?', leaving)).toEqual({ full_name: 'Player Thirty Seven', role: 'member' })
    expect(await n('SELECT COUNT(*) AS n FROM tournament_games WHERE white_member_id = ?', leaving)).toBe(1)
    expect(await n('SELECT COUNT(*) AS n FROM board_seat_assignments WHERE member_id = ? AND ended_at IS NULL', leaving)).toBe(0)
    expect(await n('SELECT COUNT(*) AS n FROM board_seat_assignments WHERE member_id = ? AND ended_at IS NOT NULL', leaving)).toBe(1)
    expect(await n('SELECT COUNT(*) AS n FROM tournament_directors WHERE member_id = ?', leaving)).toBe(0)
    expect(await n('SELECT COUNT(*) AS n FROM club_officers WHERE member_id = ?', leaving)).toBe(0)
    const lines = (await linesFor('Player Thirty Seven')).results as Array<Record<string, string | null>>
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ action: 'member_turn_off', actor_id: admin, target_member_id: leaving })
    expect(lines[0].detail).not.toContain('@')
    expect(signIns).toEqual([leaving])
  })
})

describe('what the first review found', () => {
  it('keeps a checkout started and left, or one begun more than three days ago, as a record; only an open checkout refuses', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Forty')
    const left = await payment(leaving, 'pending')
    const old = await openCheckout(leaving)
    await env.DB.prepare("UPDATE payments SET created_at = datetime('now', '-4 days'), checkout_at = datetime('now', '-4 days') WHERE id = ?").bind(old).run()
    const res = await remove(admin, leaving)
    expect(res.status).toBe(200)
    for (const id of [left, old]) {
      expect(await one('SELECT member_id, payer_name, status FROM payments WHERE id = ?', id)).toEqual({ member_id: null, payer_name: 'Player Forty', status: 'pending' })
    }
    const detail = JSON.parse(((await linesFor('Player Forty')).results[0] as { detail: string }).detail) as { counts: Record<string, number> }
    expect(detail.counts.payments_kept).toBe(2)
  })

  it('counts a checkout begun two days ago as still open, since Stripe may yet report it', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Eighty One')
    const recent = await openCheckout(leaving)
    await env.DB.prepare("UPDATE payments SET created_at = datetime('now', '-2 days'), checkout_at = datetime('now', '-2 days') WHERE id = ?").bind(recent).run()
    const res = await remove(admin, leaving)
    expect(res.status).toBe(409)
    expect((await res.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.pending)
    expect(await exists(leaving)).toBe(true)
  })

  it('refuses a member who pressed Pay now today on an entry made ten days ago', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Forty Five')
    const event = await seedTournament({ name: 'Sample Pay Now Open', date: '2027-04-10' })
    const entry = await seedRegistration({ tournamentId: event, memberId: leaving, paymentStatus: 'pending' })
    // The entry's own checkout was begun and left ten days ago.
    const paymentId = `pay-${entry}`
    await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id, created_at, checkout_at) VALUES (?, ?, 30, 'tournament', ?, 'pending', 'cs_example_left', datetime('now', '-10 days'), datetime('now', '-10 days'))")
      .bind(paymentId, leaving, entry).run()
    // A child account needs a choice, so the first read changes nothing and hands back the list.
    const kid = await child(leaving, 'Player Eighty Two')
    const before = await snapshot(leaving)
    const first = await remove(admin, leaving)
    expect(first.status).toBe(409)
    const { fingerprint, blockers } = await first.json<Refusal>()
    expect(blockers!.pendingPayments).toBe(0)
    // Pay now reuses the same row and sends the member to a new checkout.
    const pay = await invoke(payPost, { method: 'POST', as: leaving, params: { id: entry } })
    expect(pay.status).toBe(200)
    const row = await one<{ id: string; stripe_session_id: string; recent: number }>("SELECT id, stripe_session_id, checkout_at > datetime('now', '-1 hour') AS recent FROM payments WHERE reference_id = ?", entry)
    expect(row).toMatchObject({ id: paymentId, recent: 1 })
    // A single entry's row moves to the newest checkout, Pay now's, and checkout_at says when it was pressed. A family
    // checkout's row keeps its family checkout instead (test/integration/stale-checkouts.test.ts).
    expect(row!.stripe_session_id).toBe(stripeSessions.at(-1)!.id)
    expect(row!.stripe_session_id).not.toBe('cs_example_left')
    // Neither a delete read afresh nor one sent with the list read before Pay now goes through.
    const fresh = await remove(admin, leaving)
    expect(fresh.status).toBe(409)
    expect((await fresh.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.pending)
    const stale = await remove(admin, leaving, { fingerprint, choices: { children: [{ id: kid, guardian: admin }] } })
    expect(stale.status).toBe(409)
    expect(await exists(leaving)).toBe(true)
    expect(await n('SELECT COUNT(*) AS n FROM registrations WHERE id = ?', entry)).toBe(1)
    expect((await snapshot(leaving)).payments).toBe(before.payments)
  })

  it('refuses a delete that comes while Stripe makes Pay now\'s checkout, even for a row with no session yet', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Eighty Three')
    const event = await seedTournament({ name: 'Sample Waiting Open', date: '2027-05-15' })
    const entry = await seedRegistration({ tournamentId: event, memberId: leaving, paymentStatus: 'pending' })
    // A place offered from the waiting list: a pending row with no checkout session and no mark, made days before.
    await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status, created_at) VALUES (?, ?, 30, 'tournament', ?, 'pending', datetime('now', '-6 days'))")
      .bind(`pay-${entry}`, leaving, entry).run()
    let during: Response | null = null
    whileStripeAnswers = async () => {
      during = (await remove(admin, leaving)).response
    }
    const pay = await invoke(payPost, { method: 'POST', as: leaving, params: { id: entry } })
    expect(pay.status).toBe(200)
    expect(during!.status).toBe(409)
    expect((await during!.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.pending)
    expect(await exists(leaving)).toBe(true)
    expect(await one<{ s: string | null }>('SELECT stripe_session_id AS s FROM payments WHERE reference_id = ?', entry)).not.toEqual({ s: null })
  })

  it('Pay now refuses, and writes no session, when the entry was removed while Stripe answered', async () => {
    const leaving = await person('Player Eighty Four')
    const event = await seedTournament({ name: 'Sample Gone Open', date: '2027-05-22' })
    const entry = await seedRegistration({ tournamentId: event, memberId: leaving, paymentStatus: 'pending' })
    await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id) VALUES (?, ?, 30, 'tournament', ?, 'pending', 'cs_example_before')")
      .bind(`pay-${entry}`, leaving, entry).run()
    // As a delete that went through before the mark would leave it: the entry gone and the row without its member.
    whileStripeAnswers = async () => {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM registrations WHERE id = ?').bind(entry),
        env.DB.prepare('UPDATE payments SET member_id = NULL WHERE reference_id = ?').bind(entry),
      ])
    }
    const pay = await invoke(payPost, { method: 'POST', as: leaving, params: { id: entry } })
    expect(pay.status).toBe(409)
    expect((await pay.json<{ error: string }>()).error).toBe(ENTRY_GONE)
    expect(await one('SELECT stripe_session_id FROM payments WHERE reference_id = ?', entry)).toEqual({ stripe_session_id: 'cs_example_before' })
  })

  it('refuses two choices for the same child as a request it cannot read', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Forty One')
    const player = await person('Player Forty Two')
    const kid = await child(leaving, 'Player Forty Three')
    const { fingerprint } = await (await remove(admin, leaving)).json<Refusal>()
    const before = await snapshot(leaving)
    const res = await remove(admin, leaving, { fingerprint, choices: { children: [{ id: kid, guardian: admin }, { id: kid, guardian: player }] } })
    expect(res.status).toBe(400)
    expect((await remove(admin, leaving, { fingerprint, turnOff: 'yes' })).status).toBe(400)
    expect(await snapshot(leaving)).toEqual(before)
  })

  it('refuses a child\'s profile or a walk-in as a new guardian', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Forty Four')
    const first = await child(leaving, 'Player Forty Five')
    const second = await child(leaving, 'Player Forty Six')
    const guest = await person('Player Forty Seven', 'guest')
    const { fingerprint } = await (await remove(admin, leaving)).json<Refusal>()
    const before = await snapshot(leaving)
    for (const guardian of [second, guest]) {
      const res = await remove(admin, leaving, { fingerprint, choices: { children: [{ id: first, guardian }, { id: second, guardian: admin }] } })
      expect(res.status, guardian).toBe(409)
      expect((await res.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.guardian)
    }
    expect(await snapshot(leaving)).toEqual(before)
  })

  it('gives a child that held the member\'s address the new guardian\'s, and leaves a child with its own address as it was', async () => {
    const admin = await seedAdmin()
    const leaving = await seedMember({ fullName: 'Player Forty Eight', email: 'Family@Example.org', role: 'member' })
    const keeper = await seedMember({ fullName: 'Player Forty Nine', email: 'keeper.family@example.org', role: 'member' })
    const shared = await child(leaving, 'Player Fifty')
    const own = await child(leaving, 'Player Fifty One')
    await env.DB.prepare("UPDATE members SET email = 'own.address@example.org' WHERE id = ?").bind(own).run()
    const { fingerprint } = await (await remove(admin, leaving)).json<Refusal>()
    const res = await remove(admin, leaving, { fingerprint, choices: { children: [{ id: shared, guardian: keeper }, { id: own, guardian: keeper }] } })
    expect(res.status).toBe(200)
    expect(await one('SELECT guardian_id, email FROM members WHERE id = ?', shared)).toEqual({ guardian_id: keeper, email: 'keeper.family@example.org' })
    expect(await one('SELECT guardian_id, email FROM members WHERE id = ?', own)).toEqual({ guardian_id: keeper, email: 'own.address@example.org' })
  })

  it('records the event of each tournament payment it keeps, since the entry it names goes', async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Fifty Two')
    const event = await seedTournament({ name: 'Sample Paid Open', date: '2026-12-12' })
    const entry = await seedRegistration({ tournamentId: event, memberId: leaving })
    const paid = await payment(leaving, 'completed', entry, 'tournament')
    expect((await removeSayingRefunds(admin, leaving)).status).toBe(200)
    expect(await one('SELECT id FROM registrations WHERE id = ?', entry)).toBeNull()
    const detail = JSON.parse(((await linesFor('Player Fifty Two')).results[0] as { detail: string }).detail) as { event_payments: unknown[] }
    expect(detail.event_payments).toEqual([{ payment_id: paid, event_id: event }])
  })

  it('with more child accounts than the list can name, says so before asking for guardians', { timeout: 30_000 }, async () => {
    const admin = await seedAdmin()
    const leaving = await person('Player Fifty Three')
    for (let i = 0; i < 101; i++) await child(leaving, `Player Many ${i}`)
    const first = await (await remove(admin, leaving)).json<Refusal>()
    expect(first.blockers!.children).toMatchObject({ count: 101 })
    expect(first.blockers!.children.items).toHaveLength(100)
    const children = first.blockers!.children.items.map((k) => ({ id: k.id, guardian: admin }))
    const res = await remove(admin, leaving, { fingerprint: first.fingerprint, choices: { children } })
    expect(res.status).toBe(409)
    expect((await res.json<Refusal>()).error).toBe(MEMBER_DELETE_WORDS.tooMany)
    expect(await exists(leaving)).toBe(true)
  })

  it('turns off a walk-in who has played without making them a member', async () => {
    const admin = await seedAdmin()
    const walkIn = await person('Player Fifty Four', 'guest')
    const opponent = await person('Player Fifty Five')
    const event = await seedTournament({ name: 'Sample Walk-in Open', date: '2026-09-12' })
    await game(event, walkIn, opponent)
    const { fingerprint } = await (await remove(admin, walkIn)).json<Refusal>()
    const res = await remove(admin, walkIn, { fingerprint, turnOff: true })
    expect(res.status).toBe(200)
    expect(await one('SELECT role FROM members WHERE id = ?', walkIn)).toEqual({ role: 'guest' })
    expect(signIns).toEqual([])
  })
})
