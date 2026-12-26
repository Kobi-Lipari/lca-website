// test/integration/event-cancel.test.ts
//
// Cancelling an event in one step (POST /api/admin/tournaments/:id/cancel,
// behind CANCEL_EVENT_ON), through the real handlers on D1, with the mail
// taken by the harness. Every person and event here is made up.
//
// - with the switch unset, a manager is answered 409 and nothing is written;
// - cancelling marks the event, closes registration, emails each entrant with
//   an address once (waiting players too; never a withdrawn player or a
//   walk-in), lists the paid entries for refunding, and deletes nothing;
// - every refusal writes nothing and sends nothing: a wrong name, a note that
//   is too long or not text, a finished event, an event already cancelled, an
//   earlier email still going out, and anyone who may not manage the event;
// - a cancelled event takes no entries and cannot have its registration
//   opened until it is restored, and its reminders stop;
// - restoring clears the mark, emails nobody and leaves registration closed.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CANCEL_NOTE_MAX, CANCEL_WORDS } from '../../domain/events/cancel'
import { onRequestDelete as cancelDelete, onRequestGet as cancelGet, onRequestPost as cancelPost } from '../../functions/api/admin/tournaments/[id]/cancel'
import { onRequestPatch as registrationSettingsPatch } from '../../functions/api/admin/tournaments/[id]/registration'
import { onRequestPost as walkInPost } from '../../functions/api/admin/tournaments/[id]/walk-ins'
import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestGet as tournamentGet } from '../../functions/api/tournaments/[id]'
import { seedAdmin, seedDirector, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'
import { bell, dayFromToday, mailTo, runDaily } from './mailRuns'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/events/cancelSwitch', () => ({
  get CANCEL_EVENT_ON() {
    return flags.on
  },
}))

beforeEach(() => {
  resetHarness()
  flags.on = true
})
afterEach(() => {
  vi.restoreAllMocks()
})

const NAME = 'Example Fall Open'

const count = async (sqlText: string, ...binds: unknown[]) =>
  (await env.DB.prepare(sqlText).bind(...binds).first<{ n: number }>())?.n ?? 0
const eventRow = (id: string) =>
  env.DB.prepare('SELECT cancelled_at, registration_status, status, is_visible, name FROM tournaments WHERE id = ?').bind(id)
    .first<{ cancelled_at: string | null; registration_status: string; status: string; is_visible: number; name: string }>()

/** The activity lines of one kind about one event; the database is shared by the cases of this file. */
const logged = (action: string, id: string) =>
  count(`SELECT COUNT(*) n FROM admin_audit_log WHERE action = ? AND detail LIKE ?`, action, `%"tournament_id":"${id}"%`)

const cancel = (as: string | undefined, id: string, body: Record<string, unknown> = { confirmName: NAME }) =>
  invoke(cancelPost, { method: 'POST', as, params: { id }, body })
const restore = (as: string | undefined, id: string) => invoke(cancelDelete, { method: 'DELETE', as, params: { id } })
const state = (as: string | undefined, id: string) => invoke(cancelGet, { method: 'GET', as, params: { id } })

/** A completed payment for an entry: by card when a checkout id is given, else cash or check at the door. */
async function pay(entryId: string, memberId: string, amount: number, checkout: string | null = null) {
  await env.DB.prepare(
    `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id) VALUES (?, ?, ?, 'tournament', ?, 'completed', ?)`,
  ).bind(`pay-${entryId}`, memberId, amount, entryId, checkout).run()
}

/**
 * An open event with: Ada, who paid $30 by card; Ben, who paid $20 at the door; Cleo, whose fee is still owed; Dee,
 * who paid $30 by card and then withdrew; Eve, on the waitlist; and Walt, a walk-in with no address who paid $30 at the door.
 */
async function seedEvent(extra: Parameters<typeof seedTournament>[0] = {}) {
  const admin = await seedAdmin()
  const id = await seedTournament({ name: NAME, date: dayFromToday(20), registrationStatus: 'open', sections: [{ name: 'Open', entryFee: 30 }], ...extra })
  const person = async (fullName: string, email: string) => seedMember({ fullName, email })
  const ada = await person('Ada Example', 'ada@example.org')
  const ben = await person('Ben Sample', 'ben@example.org')
  const cleo = await person('Cleo Example', 'cleo@example.org')
  const dee = await person('Dee Sample', 'dee@example.org')
  const eve = await person('Eve Example', 'eve@example.org')
  const adaEntry = await seedRegistration({ tournamentId: id, memberId: ada, paymentStatus: 'paid' })
  await pay(adaEntry, ada, 30, 'cs_test_made_up_1')
  const benEntry = await seedRegistration({ tournamentId: id, memberId: ben, paymentStatus: 'paid' })
  await pay(benEntry, ben, 20)
  await seedRegistration({ tournamentId: id, memberId: cleo, paymentStatus: 'pending' })
  const deeEntry = await seedRegistration({ tournamentId: id, memberId: dee, paymentStatus: 'paid' })
  await pay(deeEntry, dee, 30, 'cs_test_made_up_2')
  await env.DB.prepare(`UPDATE registrations SET withdrawn_at = datetime('now') WHERE id = ?`).bind(deeEntry).run()
  const eveEntry = await seedRegistration({ tournamentId: id, memberId: eve, paymentStatus: 'pending' })
  await env.DB.prepare(`UPDATE registrations SET waitlisted_at = datetime('now') WHERE id = ?`).bind(eveEntry).run()
  const walk = await invoke(walkInPost, { method: 'POST', as: admin, params: { id }, body: { fullName: 'Walt Example', section: 'Open' } })
  expect(walk.status).toBe(201)
  emailOutbox.length = 0
  return { admin, id, ada, ben, cleo, dee, eve, adaEntry, benEntry, deeEntry }
}

/** How many rows the event has in each table a delete would empty. */
const rowCounts = async (id: string) => ({
  entries: await count('SELECT COUNT(*) n FROM registrations WHERE tournament_id = ?', id),
  payments: await count(`SELECT COUNT(*) n FROM payments p JOIN registrations r ON r.id = p.reference_id WHERE r.tournament_id = ?`, id),
  sections: await count('SELECT COUNT(*) n FROM tournament_sections WHERE tournament_id = ?', id),
  events: await count('SELECT COUNT(*) n FROM tournaments WHERE id = ?', id),
  guests: await count(`SELECT COUNT(*) n FROM members WHERE role = 'guest'`),
})

describe('with the switch unset', () => {
  it('answers a manager 409 to all three, anyone else as always, and writes nothing', async () => {
    const w = await seedEvent()
    const member = await seedMember()
    flags.on = false
    for (const res of [await cancel(w.admin, w.id), await restore(w.admin, w.id), await state(w.admin, w.id)]) {
      expect(res.status).toBe(409)
      expect(await res.json()).toEqual({ error: CANCEL_WORDS.off })
    }
    expect((await cancel(undefined, w.id)).status).toBe(401)
    expect((await cancel(member, w.id)).status).toBe(403)
    expect((await eventRow(w.id))?.cancelled_at).toBeNull()
    expect((await eventRow(w.id))?.registration_status).toBe('open')
    expect(emailOutbox).toHaveLength(0)
  })
})

describe('cancelling an event', () => {
  it('marks it, closes registration, and deletes nothing', async () => {
    const w = await seedEvent()
    const before = await rowCounts(w.id)
    const res = await cancel(w.admin, w.id)
    expect(res.status).toBe(200)
    const row = await eventRow(w.id)
    expect(row?.cancelled_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    expect(row?.registration_status).toBe('closed')
    // The event stays listed, upcoming and named as it was.
    expect(row).toMatchObject({ status: 'upcoming', is_visible: 1, name: NAME })
    expect(await rowCounts(w.id)).toEqual(before)
    expect(await count(`SELECT COUNT(*) n FROM registrations WHERE tournament_id = ? AND payment_status = 'paid'`, w.id)).toBe(4)
  })

  it('emails each entrant with an address once: the waiting player too, never the withdrawn player or the walk-in', async () => {
    const w = await seedEvent()
    const res = await cancel(w.admin, w.id, { confirmName: NAME, note: 'The hall is closed for repairs.' })
    const answer = await res.json() as { email: { total: number; sent: number; failed: number; left: number } | null; emailProblem: string | null; emailCount: number; noEmail: string[] }
    expect(answer.email).toMatchObject({ total: 4, sent: 4, failed: 0, left: 0 })
    expect(answer.emailProblem).toBeNull()
    expect(answer.emailCount).toBe(4)
    expect(answer.noEmail).toEqual(['Walt Example'])
    expect(emailOutbox.map((e) => e.to).sort()).toEqual(['ada@example.org', 'ben@example.org', 'cleo@example.org', 'eve@example.org'])
    expect(mailTo('dee@example.org')).toHaveLength(0)
    expect(emailOutbox.some((e) => e.to.endsWith('@walkin.lca.invalid'))).toBe(false)
    const [mail] = mailTo('ada@example.org')
    expect(mail.subject).toContain(`Cancelled: ${NAME}`)
    const words = `${mail.text ?? ''} ${mail.html ?? ''}`
    expect(words).toContain('has been cancelled')
    expect(words).toContain('The hall is closed for repairs.')
    // It promises no refund and names no amount.
    expect(words).not.toMatch(/\$\d/)
    expect(words.toLowerCase()).not.toContain('will be refunded')
  })

  it('sends one email to an address two entrants share', async () => {
    const admin = await seedAdmin()
    const id = await seedTournament({ name: NAME, sections: [{ name: 'Open', entryFee: 0 }] })
    const parent = await seedMember({ fullName: 'Pat Example', email: 'family@example.org' })
    const child = await seedMember({ fullName: 'Kit Example', email: 'kit-own@example.org' })
    await env.DB.prepare('UPDATE members SET email = ? WHERE id = ?').bind('Family@example.org', child).run().catch(() => undefined)
    await seedRegistration({ tournamentId: id, memberId: parent })
    await seedRegistration({ tournamentId: id, memberId: child })
    const answer = await (await cancel(admin, id)).json() as { emailCount: number }
    expect(emailOutbox).toHaveLength(answer.emailCount)
    expect(new Set(emailOutbox.map((e) => e.to)).size).toBe(emailOutbox.length)
  })

  it('lists the paid entries for refunding, by name, with what each paid and how, and moves no money', async () => {
    const w = await seedEvent()
    const answer = await (await cancel(w.admin, w.id)).json() as { refunds: { lines: Array<Record<string, unknown>>; totals: { card: number; door: number } } }
    expect(answer.refunds.lines.map((l) => [l.name, l.amount, l.method, l.withdrawn])).toEqual([
      ['Ada Example', 30, 'card', false],
      ['Ben Sample', 20, 'door', false],
      ['Dee Sample', 30, 'card', true],
      ['Walt Example', 30, 'door', false],
    ])
    expect(answer.refunds.totals).toEqual({ card: 60, door: 50 })
    // Cleo owes her fee and Eve is waiting: neither paid, so neither is listed.
    expect(JSON.stringify(answer.refunds)).not.toContain('Cleo')
    expect(JSON.stringify(answer.refunds)).not.toContain('Eve')
    // The list carries no address.
    expect(JSON.stringify(answer.refunds)).not.toContain('@')
    // Nothing is marked refunded and no payment row changed.
    expect(await count(`SELECT COUNT(*) n FROM registrations WHERE tournament_id = ? AND payment_status = 'refunded'`, w.id)).toBe(0)
    expect(await count(`SELECT COUNT(*) n FROM payments WHERE status != 'completed'`)).toBe(0)
  })

  it('lists an entry marked paid with no payment recorded, amount unknown, and leaves a free entry out', async () => {
    const admin = await seedAdmin()
    const id = await seedTournament({ name: NAME, sections: [{ name: 'Open', entryFee: 0 }] })
    const byHand = await seedMember({ fullName: 'Hal Example' })
    const free = await seedMember({ fullName: 'Flo Example' })
    await seedRegistration({ tournamentId: id, memberId: byHand, paymentStatus: 'paid' })
    const freeEntry = await seedRegistration({ tournamentId: id, memberId: free, paymentStatus: 'paid' })
    await pay(freeEntry, free, 0)
    const answer = await (await cancel(admin, id)).json() as { refunds: { lines: Array<Record<string, unknown>>; totals: unknown } }
    expect(answer.refunds.lines).toEqual([{ registrationId: expect.any(String), name: 'Hal Example', section: 'Open', amount: null, method: 'door', withdrawn: false }])
    expect(answer.refunds.totals).toEqual({ card: 0, door: 0 })
  })

  it('cancels an event with no entrants, and sends nothing', async () => {
    const admin = await seedAdmin()
    const id = await seedTournament({ name: NAME })
    const res = await cancel(admin, id)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ email: null, emailProblem: null, emailCount: 0, noEmail: [], refunds: { lines: [] } })
    expect(emailOutbox).toHaveLength(0)
    expect((await eventRow(id))?.cancelled_at).not.toBeNull()
  })

  it('lets the event\'s director do it, takes the name with spaces around it, and writes one activity line with no name or address', async () => {
    const w = await seedEvent()
    const director = await seedDirector()
    await seedTournamentDirector(w.id, director)
    expect((await cancel(director, w.id, { confirmName: `  ${NAME} ` })).status).toBe(200)
    const lines = await env.DB.prepare(`SELECT target_label, detail FROM admin_audit_log WHERE action = 'event_cancelled' AND detail LIKE ?`).bind(`%"tournament_id":"${w.id}"%`).all<{ target_label: string; detail: string }>()
    expect(lines.results).toHaveLength(1)
    expect(lines.results[0].target_label).toBe(NAME)
    expect(JSON.parse(lines.results[0].detail)).toMatchObject({ tournament_id: w.id, registration_was: 'open', emailed: { sent: 4, failed: 0, left: 0 }, paid_entries: 4, told_in_person: 1, note: false })
    expect(lines.results[0].detail).not.toContain('@')
    expect(lines.results[0].detail).not.toContain('Example')
  })

  it('reads back the same state afterwards', async () => {
    const w = await seedEvent()
    const posted = await (await cancel(w.admin, w.id)).json() as Record<string, unknown>
    const read = await (await state(w.admin, w.id)).json() as Record<string, unknown>
    expect(read.cancelledAt).toBe(posted.cancelledAt)
    expect(read.refunds).toEqual(posted.refunds)
    expect(read.noEmail).toEqual(['Walt Example'])
  })

  it('says so on the public event answer', async () => {
    const w = await seedEvent()
    const before = await (await invoke(tournamentGet, { method: 'GET', params: { id: w.id } })).json() as { tournament: { cancelled_at: string | null } }
    expect(before.tournament.cancelled_at).toBeNull()
    await cancel(w.admin, w.id)
    const after = await (await invoke(tournamentGet, { method: 'GET', params: { id: w.id } })).json() as { tournament: { cancelled_at: string | null; registration_status: string } }
    expect(after.tournament.cancelled_at).not.toBeNull()
    expect(after.tournament.registration_status).toBe('closed')
  })
})

describe('a refused cancel writes nothing and sends nothing', () => {
  const untouched = async (id: string) => {
    expect((await eventRow(id))?.cancelled_at).toBeNull()
    expect((await eventRow(id))?.registration_status).toBe('open')
    expect(emailOutbox).toHaveLength(0)
    expect(await logged('event_cancelled', id)).toBe(0)
    expect(await count('SELECT COUNT(*) n FROM entrant_sends WHERE tournament_id = ?', id)).toBe(0)
  }

  it.each([
    ['no name', {}],
    ['another name', { confirmName: 'Example Spring Open' }],
    ['the name in another case', { confirmName: NAME.toLowerCase() }],
    ['a name that is not text', { confirmName: 42 }],
    ['an empty body', null],
  ])('%s: 400 in plain words', async (_label, body) => {
    const w = await seedEvent()
    const res = await invoke(cancelPost, { method: 'POST', as: w.admin, params: { id: w.id }, ...(body === null ? { rawBody: '' } : { body }) })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: CANCEL_WORDS.wrongName })
    await untouched(w.id)
  })

  it('a note that is too long or not text: 400', async () => {
    const w = await seedEvent()
    const long = await cancel(w.admin, w.id, { confirmName: NAME, note: 'x'.repeat(CANCEL_NOTE_MAX + 1) })
    expect(long.status).toBe(400)
    expect(await long.json()).toEqual({ error: CANCEL_WORDS.noteTooLong })
    const notText = await cancel(w.admin, w.id, { confirmName: NAME, note: { words: 'no' } })
    expect(notText.status).toBe(400)
    expect(await notText.json()).toEqual({ error: CANCEL_WORDS.noteNotText })
    await untouched(w.id)
    // A note of exactly the limit is taken.
    expect((await cancel(w.admin, w.id, { confirmName: NAME, note: 'x'.repeat(CANCEL_NOTE_MAX) })).status).toBe(200)
  })

  it('a finished event: 409', async () => {
    const admin = await seedAdmin()
    const id = await seedTournament({ name: NAME, status: 'completed', registrationStatus: 'closed' })
    const res = await cancel(admin, id)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: CANCEL_WORDS.finished })
    expect((await eventRow(id))?.cancelled_at).toBeNull()
  })

  it('an event that is not there: 404 for an admin', async () => {
    const admin = await seedAdmin()
    expect((await cancel(admin, 'no-such-event')).status).toBe(404)
  })

  it('an event already cancelled: 409, and the entrants are not emailed again', async () => {
    const w = await seedEvent()
    expect((await cancel(w.admin, w.id)).status).toBe(200)
    const first = (await eventRow(w.id))?.cancelled_at
    const sentOnce = emailOutbox.length
    const again = await cancel(w.admin, w.id)
    expect(again.status).toBe(409)
    expect(await again.json()).toEqual({ error: CANCEL_WORDS.already })
    expect(emailOutbox).toHaveLength(sentOnce)
    expect((await eventRow(w.id))?.cancelled_at).toBe(first)
    expect(await logged('event_cancelled', w.id)).toBe(1)
  })

  it('two presses at once: one cancels and emails, the other is refused', async () => {
    const w = await seedEvent()
    const [a, b] = await Promise.all([cancel(w.admin, w.id), cancel(w.admin, w.id)])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    expect(emailOutbox.map((e) => e.to).sort()).toEqual(['ada@example.org', 'ben@example.org', 'cleo@example.org', 'eve@example.org'])
    expect(await logged('event_cancelled', w.id)).toBe(1)
  })

  it('an earlier email to the entrants still going out: 409 until it is done', async () => {
    const w = await seedEvent()
    await env.DB.prepare(
      `INSERT INTO entrant_sends (id, tournament_id, started_by, message_key, subject, body, status, total, left_count) VALUES ('send-held', ?, ?, 'key', 'Parking', 'Park behind the hall.', 'sending', 1, 1)`,
    ).bind(w.id, w.admin).run()
    const res = await cancel(w.admin, w.id)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: CANCEL_WORDS.sendGoingOut })
    expect((await eventRow(w.id))?.cancelled_at).toBeNull()
    expect((await eventRow(w.id))?.registration_status).toBe('open')
    expect(emailOutbox).toHaveLength(0)
    await env.DB.prepare(`UPDATE entrant_sends SET status = 'done' WHERE id = 'send-held'`).run()
    expect((await cancel(w.admin, w.id)).status).toBe(200)
  })

  it('a visitor who is not signed in, a plain member, an entrant and another event\'s director: refused', async () => {
    const w = await seedEvent()
    const member = await seedMember()
    const otherEvent = await seedTournament({ name: 'Example Spring Open' })
    const otherDirector = await seedDirector()
    await seedTournamentDirector(otherEvent, otherDirector)
    expect((await cancel(undefined, w.id)).status).toBe(401)
    for (const who of [member, w.ada, otherDirector]) {
      expect((await cancel(who, w.id)).status).toBe(403)
      expect((await state(who, w.id)).status).toBe(403)
      expect((await restore(who, w.id)).status).toBe(403)
    }
    await untouched(w.id)
  })

  it('an LCA admin without the second sign-in step: refused', async () => {
    const w = await seedEvent()
    const res = await invoke(cancelPost, { method: 'POST', as: w.admin, aal: 'aal1', params: { id: w.id }, body: { confirmName: NAME } })
    expect(res.status).toBe(403)
    await untouched(w.id)
  })
})

describe('a cancelled event', () => {
  it('takes no online entry: registration is closed', async () => {
    const w = await seedEvent()
    await cancel(w.admin, w.id)
    const late = await seedMember()
    const res = await invoke(registrationsPost, { method: 'POST', as: late, body: { tournamentId: w.id, section: 'Open' } })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(await count('SELECT COUNT(*) n FROM registrations WHERE tournament_id = ? AND member_id = ?', w.id, late)).toBe(0)
  })

  it.each([['open'], ['draft']])('cannot have its registration set to %s until it is restored; closed is still taken', async (status) => {
    const w = await seedEvent()
    await cancel(w.admin, w.id)
    const res = await invoke(registrationSettingsPatch, { method: 'PATCH', as: w.admin, params: { id: w.id }, body: { registration_status: status } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: CANCEL_WORDS.registrationHeld })
    expect((await eventRow(w.id))?.registration_status).toBe('closed')
    const closed = await invoke(registrationSettingsPatch, { method: 'PATCH', as: w.admin, params: { id: w.id }, body: { registration_status: 'closed', reminder_1_enabled: false } })
    expect(closed.status).toBe(200)
  })

  it('an event that is on can still have its registration opened', async () => {
    const admin = await seedAdmin()
    const id = await seedTournament({ name: NAME, registrationStatus: 'draft' })
    const res = await invoke(registrationSettingsPatch, { method: 'PATCH', as: admin, params: { id }, body: { registration_status: 'open' } })
    expect(res.status).toBe(200)
  })

  it('sends no reminders: not to its entrants, and not to the people who asked to be reminded of it', async () => {
    const admin = await seedAdmin()
    const make = async (name: string) => {
      const id = await seedTournament({ name, date: dayFromToday(7), registrationStatus: 'closed' })
      await env.DB.prepare('UPDATE tournaments SET reminder_1_enabled = 1, reminder_1_days_before = 7, reminder_2_enabled = 0 WHERE id = ?').bind(id).run()
      return id
    }
    const off = await make(NAME)
    const on = await make('Example Winter Open')
    const entrant = await seedMember({ email: 'entrant@example.org' })
    const watcher = await seedMember({ email: 'watcher@example.org' })
    for (const id of [off, on]) {
      await seedRegistration({ tournamentId: id, memberId: entrant, paymentStatus: 'paid' })
      await bell(id, watcher, 'watcher@example.org', { registrationOpen: 1 })
    }
    expect((await cancel(admin, off)).status).toBe(200)
    emailOutbox.length = 0
    await runDaily()
    const about = (name: string) => emailOutbox.filter((e) => `${e.subject} ${e.text ?? ''} ${e.html ?? ''}`.includes(name))
    // The event that is on reminds both people; the cancelled one reminds nobody.
    expect(about('Example Winter Open').map((e) => e.to).sort()).toEqual(['entrant@example.org', 'watcher@example.org'])
    expect(about(NAME)).toHaveLength(0)
  })
})

describe('restoring a cancelled event', () => {
  it('clears the mark, emails nobody, leaves registration closed and every row in place', async () => {
    const w = await seedEvent()
    await cancel(w.admin, w.id)
    const before = await rowCounts(w.id)
    emailOutbox.length = 0
    const res = await restore(w.admin, w.id)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ cancelledAt: null })
    const row = await eventRow(w.id)
    expect(row?.cancelled_at).toBeNull()
    expect(row?.registration_status).toBe('closed')
    expect(emailOutbox).toHaveLength(0)
    expect(await rowCounts(w.id)).toEqual(before)
    expect(await logged('event_restored', w.id)).toBe(1)
    // Registration can be opened again by hand.
    const open = await invoke(registrationSettingsPatch, { method: 'PATCH', as: w.admin, params: { id: w.id }, body: { registration_status: 'open' } })
    expect(open.status).toBe(200)
  })

  it('refuses an event that is not cancelled, and one that is not there', async () => {
    const w = await seedEvent()
    const res = await restore(w.admin, w.id)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: CANCEL_WORDS.notCancelled })
    expect((await restore(w.admin, 'no-such-event')).status).toBe(404)
    expect(await logged('event_restored', w.id)).toBe(0)
  })
})
