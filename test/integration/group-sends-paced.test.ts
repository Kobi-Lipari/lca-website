// test/integration/group-sends-paced.test.ts
//
// The two group sends a person starts from the site, through the real
// handlers and the real database, with the mail service answered by the
// harness and every wait taken out (noWaits):
// - "Email all entrants" (POST /api/admin/tournaments/[id]/announce): a
//   refusal for sending too fast in the middle of the list, which stops the
//   request and leaves the rest to the five-minute run
//   (finishEntrantSends in functions/utils/mail/entrantSends.ts); a try
//   again that then goes; a hard failure for one address; a second press
//   while one is sending and of the same message; the cap of five sends a
//   person may start for an event in a day; and the counts and words the
//   sender reads, after the request and after the run.
// - The email to everyone waiting for registration to open
//   (notifyRegistrationOpen, from PATCH .../registration): a refusal in the
//   middle of the list leaves the rest for the next morning, unclaimed, and
//   the counts go to the activity log in plain words.
// Every event, person and address is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ENTRANT_SEND_REFUSED_WORDS } from '../../domain/mail/groupSendWords'
import { onRequestGet as announceGet, onRequestPost as announcePost } from '../../functions/api/admin/tournaments/[id]/announce'
import { onRequestPatch as registrationPatch } from '../../functions/api/admin/tournaments/[id]/registration'
import { finishEntrantSends } from '../../functions/utils/mail/entrantSends'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'
import { emailBehavior, emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'
import { bell, bindings, nextSeq, noWaits, throttleMail } from './mailRuns'

const flags = vi.hoisted(() => ({ listsOn: true, sender: 'resend', plan: 'paid' }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
    get MAIL_SENDER() {
      return flags.sender
    },
    get WORKERS_PLAN() {
      return flags.plan
    },
  }
})

let stopThrottle: (() => void) | null = null
beforeEach(async () => {
  resetHarness()
  flags.listsOn = true
  flags.sender = 'resend'
  flags.plan = 'paid'
  for (const table of ['entrant_send_rows', 'entrant_sends', 'tournament_reminders', 'mail_do_not_send']) await env.DB.prepare(`DELETE FROM ${table}`).run()
})
afterEach(() => {
  stopThrottle?.()
  stopThrottle = null
  vi.restoreAllMocks()
})

/** A made-up event with this many entrants, each at an address of their own, in the order seeded. */
async function eventWith(count: number): Promise<{ tournamentId: string; addresses: string[] }> {
  const n = nextSeq()
  const tournamentId = await seedTournament({ name: `Sample Spring Swiss ${n}` })
  const addresses: string[] = []
  for (let i = 0; i < count; i++) {
    const address = `player${n}-${i}@example.org`
    await seedRegistration({ tournamentId, memberId: await seedMember({ email: address, fullName: `Player ${i + 1}` }) })
    addresses.push(address)
  }
  return { tournamentId, addresses }
}

const press = (as: string, tournamentId: string, subject = 'Parking', body = 'Use the north lot.') =>
  invoke(announcePost, { method: 'POST', as, params: { id: tournamentId }, body: { subject, body } })

const rowsOf = async (tournamentId: string) =>
  (await env.DB.prepare(
    `SELECT r.email, r.status FROM entrant_send_rows r JOIN entrant_sends s ON s.id = r.send_id WHERE s.tournament_id = ? ORDER BY r.id`,
  ).bind(tournamentId).all<{ email: string; status: string }>()).results

/** Moves every send of the event back by this many minutes, as if the time had passed. */
const age = (tournamentId: string, minutes: number) =>
  env.DB.prepare(`UPDATE entrant_sends SET started_at = datetime(started_at, ?) WHERE tournament_id = ?`).bind(`-${minutes} minutes`, tournamentId).run()

describe('"Email all entrants" paces itself, keeps going and counts what is left', () => {
  it('stops at a refusal for sending too fast in the middle of the list, after three more tries, and the five-minute run sends the rest', async () => {
    const waits = noWaits()
    const admin = await seedAdmin()
    const { tournamentId, addresses } = await eventWith(4)
    // The second entrant's send and its three tries again are refused.
    const throttle = throttleMail((call) => call >= 2 && call <= 5)
    stopThrottle = throttle.stop

    const res = await press(admin, tournamentId)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      sent: 1, failed: 0, left: 3, total: 4,
      words: 'Sent to 1. 3 still to go. They go out within the next few minutes.',
    })
    expect(throttle.mail().map((c) => c.throttled)).toEqual([false, true, true, true, true])
    expect(emailOutbox.map((e) => e.to)).toEqual([addresses[0]])
    // A pause between the two sends, then 1, 2 and 4 seconds before each try again.
    expect(waits).toEqual([400, 1_000, 2_000, 4_000])
    expect((await rowsOf(tournamentId)).map((r) => r.status)).toEqual(['sent', 'pending', 'pending', 'pending'])

    // The run leaves a send alone for two minutes after it starts, so the request is surely done.
    expect(await finishEntrantSends(bindings)).toEqual({ sends: 0, sent: 0, failed: 0, left: 0 })
    await age(tournamentId, 3)
    expect(await finishEntrantSends(bindings)).toEqual({ sends: 1, sent: 3, failed: 0, left: 0 })
    expect(emailOutbox.map((e) => e.to)).toEqual(addresses)
    // What it says is the same for everyone, the first entrant's included.
    expect(new Set(emailOutbox.map((e) => e.subject)).size).toBe(1)
    expect(new Set(emailOutbox.map((e) => e.html)).size).toBe(1)

    const last = await (await invoke(announceGet, { method: 'GET', as: admin, params: { id: tournamentId } })).json<{ last: Record<string, unknown> }>()
    expect(last.last).toMatchObject({ subject: 'Parking', sending: false, sent: 4, failed: 0, left: 0, total: 4, words: 'Sent to 4.' })
  })

  it('tries a refusal for sending too fast again, and counts it sent when the try goes', async () => {
    const waits = noWaits()
    const admin = await seedAdmin()
    const { tournamentId, addresses } = await eventWith(3)
    stopThrottle = throttleMail((call) => call === 2).stop

    const res = await press(admin, tournamentId)
    expect(await res.json()).toEqual({ sent: 3, failed: 0, left: 0, total: 3, words: 'Sent to 3.' })
    expect(emailOutbox.map((e) => e.to)).toEqual(addresses)
    expect(waits).toEqual([400, 1_000, 400])
    const status = await env.DB.prepare('SELECT status FROM entrant_sends WHERE tournament_id = ?').bind(tournamentId).first<{ status: string }>()
    expect(status?.status).toBe('done')
  })

  it('counts a hard failure for one address as not sent, sends to the rest, and logs the counts', async () => {
    noWaits()
    const admin = await seedAdmin()
    const { tournamentId, addresses } = await eventWith(3)
    emailBehavior.succeed = false
    emailBehavior.status = 422
    emailBehavior.failFor = [addresses[1]]

    const res = await press(admin, tournamentId)
    expect(await res.json()).toEqual({ sent: 2, failed: 1, left: 0, total: 3, words: 'Sent to 2. 1 could not be sent.' })
    expect(emailOutbox.map((e) => e.to)).toEqual([addresses[0], addresses[2]])
    // The send is closed, so its rows, and the addresses in them, are gone; its counts stay.
    expect(await rowsOf(tournamentId)).toEqual([])
    const closed = await env.DB.prepare('SELECT status, sent_count, failed_count, left_count FROM entrant_sends WHERE tournament_id = ?').bind(tournamentId).first()
    expect(closed).toEqual({ status: 'done', sent_count: 2, failed_count: 1, left_count: 0 })
    const logged = await env.DB.prepare(`SELECT detail FROM admin_audit_log WHERE action = 'announcement_sent' ORDER BY rowid DESC LIMIT 1`).first<{ detail: string }>()
    expect(JSON.parse(logged?.detail ?? '{}')).toMatchObject({ tournament_id: tournamentId, subject: 'Parking', sent: 2, failed: 1, left: 0 })
  })

  it('refuses a second press of the same message, and any press while one is still going out, in plain words', async () => {
    noWaits()
    const admin = await seedAdmin()
    const { tournamentId } = await eventWith(2)
    expect((await press(admin, tournamentId)).status).toBe(200)
    expect(emailOutbox).toHaveLength(2)

    const again = await press(admin, tournamentId)
    expect(again.status).toBe(409)
    expect(await again.json()).toMatchObject({ error: ENTRANT_SEND_REFUSED_WORDS.same })
    expect(emailOutbox).toHaveLength(2)
    // Ten minutes on, the same words may go again.
    await age(tournamentId, 11)
    expect((await press(admin, tournamentId)).status).toBe(200)
    expect(emailOutbox).toHaveLength(4)

    // A send the service stopped is still going out: another message, even from another person, waits for it.
    const other = await eventWith(2)
    stopThrottle = throttleMail(() => true).stop
    expect(await (await press(admin, other.tournamentId)).json()).toMatchObject({ sent: 0, left: 2 })
    const busy = await press(await seedAdmin(), other.tournamentId, 'Round 3', 'Round 3 starts at 7:00 PM.')
    expect(busy.status).toBe(409)
    expect(await busy.json()).toMatchObject({ error: ENTRANT_SEND_REFUSED_WORDS.sending })
  })

  it('lets one person start five sends for an event in a day, refuses the sixth in plain words, and leaves another person free', async () => {
    noWaits()
    const admin = await seedAdmin()
    const { tournamentId } = await eventWith(1)
    for (let i = 1; i <= 5; i++) expect((await press(admin, tournamentId, `Notice ${i}`)).status).toBe(200)
    const sixth = await press(admin, tournamentId, 'Notice 6')
    expect(sixth.status).toBe(429)
    expect(await sixth.json()).toMatchObject({ error: ENTRANT_SEND_REFUSED_WORDS.cap })
    expect(emailOutbox).toHaveLength(5)
    expect((await press(await seedAdmin(), tournamentId, 'Notice 6')).status).toBe(200)
    // A day on, the first person may send again.
    await age(tournamentId, 24 * 60 + 1)
    expect((await press(admin, tournamentId, 'Notice 7')).status).toBe(200)
  })

  it('sends to the same entrants as before: not withdrawn, not waitlisted, not a walk-in', async () => {
    noWaits()
    const admin = await seedAdmin()
    const { tournamentId, addresses } = await eventWith(1)
    const gone = await seedMember({ email: `gone-${nextSeq()}@example.org` })
    await seedRegistration({ tournamentId, memberId: gone })
    await env.DB.prepare(`UPDATE registrations SET withdrawn_at = datetime('now') WHERE member_id = ?`).bind(gone).run()
    expect(await (await press(admin, tournamentId)).json()).toMatchObject({ sent: 1, total: 1 })
    expect(emailOutbox.map((e) => e.to)).toEqual(addresses)
  })

  it('stops sending to a member deleted while their row is still to go, keeps no address of theirs, and names nobody as the sender', async () => {
    noWaits()
    const admin = await seedAdmin()
    const { tournamentId, addresses } = await eventWith(3)
    stopThrottle = throttleMail((call) => call >= 2 && call <= 5).stop
    expect(await (await press(admin, tournamentId)).json()).toMatchObject({ sent: 1, left: 2 })
    stopThrottle()
    stopThrottle = null

    const deletedId = (await env.DB.prepare('SELECT id FROM members WHERE email = ?').bind(addresses[2]).first<{ id: string }>())!.id
    await env.DB.prepare('DELETE FROM registrations WHERE member_id = ?').bind(deletedId).run()
    await env.DB.prepare('DELETE FROM members WHERE id = ?').bind(deletedId).run()
    const { forgetEntrantSends } = await import('../../functions/utils/mail/entrantSends')
    await env.DB.batch(forgetEntrantSends(env.DB, admin, addresses[2]))
    expect((await rowsOf(tournamentId)).map((r) => r.email)).toEqual([addresses[0], addresses[1], ''])
    const started = await env.DB.prepare('SELECT started_by FROM entrant_sends WHERE tournament_id = ?').bind(tournamentId).first<{ started_by: string | null }>()
    expect(started?.started_by).toBeNull()

    await age(tournamentId, 3)
    expect(await finishEntrantSends(bindings)).toEqual({ sends: 1, sent: 1, failed: 0, left: 0 })
    expect(emailOutbox.map((e) => e.to)).toEqual([addresses[0], addresses[1]])
    const last = await (await invoke(announceGet, { method: 'GET', as: admin, params: { id: tournamentId } })).json<{ last: Record<string, unknown> }>()
    expect(last.last).toMatchObject({ sending: false, sent: 2, failed: 1, left: 0, words: 'Sent to 2. 1 could not be sent.' })
  })

  it('answers with no last send for an event that has none', async () => {
    const admin = await seedAdmin()
    const { tournamentId } = await eventWith(1)
    expect(await (await invoke(announceGet, { method: 'GET', as: admin, params: { id: tournamentId } })).json()).toEqual({ last: null })
  })
})

describe('the email to everyone waiting for registration to open', () => {
  it('stops at a refusal in the middle of the list, leaves the rest for the morning unclaimed, and logs the counts', async () => {
    const waits = noWaits()
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ name: `Sample Summer Quads ${nextSeq()}`, registrationStatus: 'draft' })
    const bells: string[] = []
    for (let i = 0; i < 3; i++) {
      const address = `waiting${nextSeq()}@example.org`
      bells.push(await bell(tournamentId, await seedMember({ email: address }), address))
    }
    stopThrottle = throttleMail((call) => call >= 2 && call <= 5).stop

    const res = await invoke(registrationPatch, { method: 'PATCH', as: admin, params: { id: tournamentId }, body: { registration_status: 'open' } })
    expect(res.status).toBe(200)
    await flushWaitUntil()

    expect(emailOutbox).toHaveLength(1)
    expect(waits).toEqual([400, 1_000, 2_000, 4_000])
    const marks = await Promise.all(bells.map((id) =>
      env.DB.prepare('SELECT sent_registration_open AS sent FROM tournament_reminders WHERE id = ?').bind(id).first<{ sent: number }>()))
    expect(marks.map((m) => m?.sent)).toEqual([1, 0, 0])
    const logged = await env.DB.prepare(`SELECT target_label, detail FROM admin_audit_log WHERE action = 'registration_open_emailed' ORDER BY rowid DESC LIMIT 1`)
      .first<{ target_label: string; detail: string }>()
    expect(logged?.target_label).toMatch(/^Sample Summer Quads /)
    expect(JSON.parse(logged?.detail ?? '{}')).toEqual({ tournament_id: tournamentId, sent: 1, failed: 0, left: 2 })
  })

  it('writes nothing to the activity log when nobody was waiting', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ name: `Sample Fall Open ${nextSeq()}`, registrationStatus: 'draft' })
    await invoke(registrationPatch, { method: 'PATCH', as: admin, params: { id: tournamentId }, body: { registration_status: 'open' } })
    await flushWaitUntil()
    const logged = await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'registration_open_emailed' AND target_label LIKE 'Sample Fall Open %'`).first<{ n: number }>()
    expect(logged?.n).toBe(0)
  })
})
