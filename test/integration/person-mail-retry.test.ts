// test/integration/person-mail-retry.test.ts
//
// Mail set off by a person's action is kept and tried again when the service
// turns it away for a passing reason (functions/utils/mail/kept.ts). For each
// send path: a passing fault and then success, a verdict on the address, a
// final failure, and no second email for one that went. Every address is
// plainly made up, and the mail service is the harness's catch point.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost as adminTicketReply } from '../../functions/api/admin/support/[id]'
import { onRequestPost as waitlistPost } from '../../functions/api/admin/tournaments/[id]/waitlist'
import { onRequestPost as boardTicketReply } from '../../functions/api/board/tickets/[id]'
import { onRequestPatch as registrationPatch } from '../../functions/api/registrations/[id]'
import { onRequestPost as registrationPost } from '../../functions/api/registrations'
import { onRequestPost as supportPost } from '../../functions/api/support'
import { onRequestPost as memberFollowUp } from '../../functions/api/support/[id]'
import { CLAIM_LOST_MIN, RETRY_WAITS_MIN, runKeptMail } from '../../functions/utils/mail/kept'
import worker from '../../workers/daily-emails/src/index'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'
import { emailBehavior, emailOutbox, invoke, resetHarness } from './harness'
import { bindings, countingDb, dayFromToday, nextSeq, noLongerReceives, noWaits, runDaily } from './mailRuns'
import { FIVE_MINUTES } from './helpers/quietRun'

const MINUTE = 60_000
const CONTACT = 'contact@louisianachess.org'
const SUPPORT = 'support@louisianachess.org'

interface KeptRowSeen { id: string; kind: string; to_address: string; subject: string; html: string; body_text: string | null; tries: number; claimed_at: string | null }
interface NotSentRow { actor_id: string | null; actor_label: string; target_label: string; detail: string }

const keptRows = async (to: string) =>
  (await env.DB.prepare('SELECT * FROM mail_retries WHERE to_address = ?').bind(to).all<KeptRowSeen>()).results
const notSentRows = async () =>
  (await env.DB.prepare(`SELECT * FROM admin_audit_log WHERE action = 'email_not_sent' ORDER BY created_at, id`).all<NotSentRow>()).results

/** The mail the catch point took for this address whose subject matches. */
const taken = (to: string, subject: RegExp) => emailOutbox.filter((e) => e.to === to && subject.test(e.subject))

/** One send path: what it is, the subject it carries, and how a person sets it off for an address. */
interface SendPath {
  name: string
  kind: string
  subject: RegExp
  /** Sets the email off, to `to` unless the path's address is the site's own. */
  setOff: (to: string) => Promise<void>
  /** The site's own address, for the notes to the staff; such a path gets no do-not-send case. */
  staff?: string
}

/** A ticket opened by a visitor whose replies go to `to`, with the mail service answering normally while it opens. */
async function openTicket(to: string, memberId?: string): Promise<string> {
  const saved = { succeed: emailBehavior.succeed, failFor: emailBehavior.failFor }
  Object.assign(emailBehavior, { succeed: true, failFor: null })
  const res = await invoke(supportPost, {
    method: 'POST',
    ...(memberId ? { as: memberId } : {}),
    body: { name: 'Player One', email: to, subject: `Parking ${nextSeq()}`, body: 'Where is parking?' },
  })
  Object.assign(emailBehavior, saved)
  expect(res.status).toBe(201)
  return (await res.json<{ ticketId: string }>()).ticketId
}

const address = () => `player-${nextSeq()}@example.org`
const addressOf = (path: SendPath) => path.staff ?? address()

const PATHS: SendPath[] = [
  {
    name: 'registration confirmation',
    kind: 'registration_confirmation',
    subject: /^You're registered: /,
    setOff: async (to) => {
      const tournamentId = await seedTournament({ name: `Sample Free Swiss ${nextSeq()}`, sections: [{ name: 'Open', entryFee: 0 }] })
      const res = await invoke(registrationPost, { method: 'POST', as: await seedMember({ email: to }), body: { tournamentId, section: 'Open' } })
      expect(res.status).toBe(201)
    },
  },
  {
    name: 'waitlist offer',
    kind: 'waitlist_offer',
    subject: /^A spot opened: /,
    setOff: async (to) => {
      const tournamentId = await seedTournament({ name: `Sample Paid Swiss ${nextSeq()}`, maxPlayers: 2, sections: [{ name: 'Open', entryFee: 20 }] })
      const registrationId = await seedRegistration({ tournamentId, memberId: await seedMember({ email: to }), paymentStatus: 'pending' })
      await env.DB.prepare(`UPDATE registrations SET waitlisted_at = datetime('now') WHERE id = ?`).bind(registrationId).run()
      const res = await invoke(waitlistPost, { method: 'POST', as: await seedAdmin(), params: { id: tournamentId }, body: { registrationId } })
      expect(res.status).toBe(200)
    },
  },
  {
    name: 'support message confirmation',
    kind: 'support_ticket',
    subject: /got your message$/,
    setOff: async (to) => {
      const res = await invoke(supportPost, { method: 'POST', body: { name: 'Player One', email: to, subject: 'Parking', body: 'Where is parking?' } })
      expect(res.status).toBe(201)
    },
  },
  {
    name: 'support reply from Admin',
    kind: 'support_reply',
    subject: /Parking/,
    setOff: async (to) => {
      const ticketId = await openTicket(to)
      const res = await invoke(adminTicketReply, { method: 'POST', as: await seedAdmin(), params: { id: ticketId }, body: { body: 'Use the north lot.' } })
      expect(res.status).toBe(201)
    },
  },
  {
    name: 'support reply from a Board seat',
    kind: 'support_reply',
    subject: /Parking/,
    setOff: async (to) => {
      const ticketId = await openTicket(to)
      const res = await invoke(boardTicketReply, { method: 'POST', as: await seedAdmin(), params: { id: ticketId }, body: { body: 'Use the south lot.' } })
      expect(res.status).toBe(201)
    },
  },
  {
    name: 'support follow-up to the staff',
    kind: 'support_note',
    subject: /Parking/,
    staff: SUPPORT,
    setOff: async () => {
      const memberId = await seedMember({ email: address() })
      const ticketId = await openTicket(address(), memberId)
      const res = await invoke(memberFollowUp, { method: 'POST', as: memberId, params: { id: ticketId }, body: { body: 'Any news?' } })
      expect(res.status).toBe(201)
    },
  },
  {
    name: 'refund note to the organizers',
    kind: 'refund_note',
    subject: /^Withdrawal: /,
    staff: CONTACT,
    setOff: async () => {
      const memberId = await seedMember({ email: address(), fullName: 'Player One' })
      const tournamentId = await seedTournament({ name: `Sample Paid Open ${nextSeq()}`, sections: [{ name: 'Open', entryFee: 25 }] })
      const registrationId = await seedRegistration({ tournamentId, memberId, paymentStatus: 'paid' })
      await env.DB.prepare(
        `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_payment_intent) VALUES (?, ?, 25, 'tournament', ?, 'completed', ?)`,
      ).bind(`pay-${nextSeq()}`, memberId, registrationId, `pi_sample_${nextSeq()}`).run()
      const res = await invoke(registrationPatch, { method: 'PATCH', as: memberId, params: { id: registrationId }, body: { withdrawn: true } })
      expect(res.status).toBe(200)
    },
  },
  {
    name: 'event reminder',
    kind: 'reminder',
    subject: /Sample Spring Swiss/,
    setOff: async (to) => {
      const tournamentId = await seedTournament({ name: `Sample Spring Swiss ${nextSeq()}`, date: dayFromToday(3), registrationStatus: 'closed' })
      await env.DB.prepare('UPDATE tournaments SET reminder_1_enabled = 1, reminder_1_days_before = 3, reminder_2_enabled = 0 WHERE id = ?').bind(tournamentId).run()
      await seedRegistration({ tournamentId, memberId: await seedMember({ email: to }), paymentStatus: 'paid' })
      noWaits()
      await runDaily()
    },
  },
]

/** The service turns away every email to this address as sending too fast. */
const tooFastFor = (to: string) => Object.assign(emailBehavior, { succeed: false, status: 429, failFor: [to] })
const serviceWell = () => Object.assign(emailBehavior, { succeed: true, failFor: null })

/** Each email the catch point took, as "address|subject", so a case can see none went twice. */
const takenKeys = () => emailOutbox.map((e) => `${e.to}|${e.subject}`)

beforeEach(resetHarness)
afterEach(async () => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM mail_retries'),
    env.DB.prepare('DELETE FROM mail_do_not_send'),
    env.DB.prepare(`DELETE FROM admin_audit_log WHERE action = 'email_not_sent'`),
  ])
})

const notSentOf = async (kind: string) => (await notSentRows()).filter((row) => JSON.parse(row.detail).kind === kind)

describe.each(PATHS)('$name', (path) => {
  it('a passing fault and then success: kept, then sent once, the same words to the same address', async () => {
    const to = addressOf(path)
    tooFastFor(to)
    await path.setOff(to)
    expect(taken(to, path.subject)).toEqual([])
    const rows = await keptRows(to)
    expect(rows).toHaveLength(1)
    const [row] = rows
    expect(row).toMatchObject({ kind: path.kind, claimed_at: null })
    expect(row.subject).toMatch(path.subject)

    serviceWell()
    // Not before its wait, and sent once it has passed.
    const { next_at } = (await env.DB.prepare('SELECT next_at FROM mail_retries WHERE id = ?').bind(row.id).first<{ next_at: string }>())!
    expect(await runKeptMail(bindings, Date.parse(next_at) - MINUTE)).toEqual({ sent: 0, kept: 0, failed: 0 })
    expect(await runKeptMail(bindings, Date.parse(next_at))).toEqual({ sent: 1, kept: 0, failed: 0 })
    const sent = taken(to, path.subject)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ subject: row.subject, html: row.html, ...(row.body_text !== null ? { text: row.body_text } : {}) })
    expect(await keptRows(to)).toEqual([])
    expect(await notSentRows()).toEqual([])
  })

  it.skipIf(path.staff !== undefined)('a verdict on the address: not sent, not kept and not written down, since nothing may tell that a mailbox is refused', async () => {
    const to = address()
    await noLongerReceives(to)
    await path.setOff(to)
    expect(taken(to, path.subject)).toEqual([])
    expect(await keptRows(to)).toEqual([])
    expect(await notSentOf(path.kind)).toEqual([])
    await runKeptMail(bindings, Date.now() + 6 * 60 * MINUTE)
    expect(taken(to, path.subject)).toEqual([])
  })

  it('a final failure: five sends in all with a growing wait, then written down and not kept', async () => {
    const to = addressOf(path)
    tooFastFor(to)
    await path.setOff(to)
    let now = Date.now()
    const waits: number[] = []
    for (let run = 0; run < 10; run++) {
      const [row] = await keptRows(to)
      if (!row) break
      const { next_at } = (await env.DB.prepare('SELECT next_at FROM mail_retries WHERE id = ?').bind(row.id).first<{ next_at: string }>())!
      const nextAt = Date.parse(next_at)
      waits.push(Math.round((nextAt - now) / MINUTE))
      now = nextAt
      await runKeptMail(bindings, now)
    }
    expect(await keptRows(to)).toEqual([])
    expect(taken(to, path.subject)).toEqual([])
    // The daily run's three sends of a reminder come first, so its kept row waits out the last two waits only.
    expect(waits).toEqual(path.kind === 'reminder' ? [45, 120] : [5, 15, 45, 120])
    const rows = await notSentOf(path.kind)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ actor_id: null, actor_label: 'the site' })
    expect(JSON.parse(rows[0].detail)).toMatchObject({ kind: path.kind, reason: 'still_refused', tries: 5, words: expect.stringContaining('Tried 5 times.') })
    // Neither the full address nor the subject, which can carry a name.
    if (!path.staff) {
      expect(JSON.stringify(rows[0])).not.toContain(to)
      expect(JSON.parse(rows[0].detail).to).toMatch(/^p\*\*\*@example\.org$/)
    }
    expect(JSON.stringify(rows[0])).not.toMatch(/Parking|registered|Withdrawal|spot opened|Sample/)
  })

  it('no second email: one that went the first time is not kept, and one whose answer was lost is never sent again', async () => {
    const first = addressOf(path)
    await path.setOff(first)
    expect(taken(first, path.subject)).toHaveLength(1)
    expect(await keptRows(first)).toEqual([])
    expect(await notSentRows()).toEqual([])
    await runKeptMail(bindings, Date.now() + 6 * 60 * MINUTE)
    expect(taken(first, path.subject)).toHaveLength(1)

    // The service takes the next email and the answer is lost: from the site it may or may not have gone.
    emailOutbox.length = 0
    emailBehavior.loseAnswer = 1
    await path.setOff(addressOf(path))
    const went = takenKeys()
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM mail_retries').first<{ n: number }>()).toEqual({ n: 0 })
    await runKeptMail(bindings, Date.now() + 6 * 60 * MINUTE)
    expect(takenKeys()).toEqual(went)
    expect(new Set(went).size).toBe(went.length)
    const rows = await notSentRows()
    expect(rows).toHaveLength(1)
    expect(JSON.parse(rows[0].detail)).toMatchObject({ reason: 'unknown' })
  })
})

describe('the five-minute run', () => {
  it('sends a kept email from the worker once its wait has passed', async () => {
    const to = address()
    tooFastFor(to)
    await PATHS[0].setOff(to)
    serviceWell()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + (RETRY_WAITS_MIN[0] + 1) * MINUTE)
    await worker.scheduled(FIVE_MINUTES, bindings)
    expect(taken(to, PATHS[0].subject)).toHaveLength(1)
    expect(await keptRows(to)).toEqual([])
  })

  it('never sends a row a stopped run left claimed, and writes it down as not sent', async () => {
    const to = address()
    tooFastFor(to)
    await PATHS[0].setOff(to)
    serviceWell()
    const now = Date.now() + (RETRY_WAITS_MIN[0] + 1) * MINUTE
    const claimed = new Date(now - (CLAIM_LOST_MIN + 1) * MINUTE).toISOString()
    await env.DB.prepare('UPDATE mail_retries SET claimed_at = ? WHERE to_address = ?').bind(claimed, to).run()
    expect(await runKeptMail(bindings, now)).toEqual({ sent: 0, kept: 0, failed: 1 })
    expect(taken(to, PATHS[0].subject)).toEqual([])
    expect(await keptRows(to)).toEqual([])
    expect(JSON.parse((await notSentRows())[0].detail)).toMatchObject({ reason: 'unknown' })
  })

  it('does not send a row another run sent and put back to wait after this run read it', async () => {
    const to = address()
    tooFastFor(to)
    await PATHS[0].setOff(to)
    serviceWell()
    const now = Date.now() + (RETRY_WAITS_MIN[0] + 1) * MINUTE
    // Between this run's read and its claim, another run sends the row, is turned away again, and puts it back to wait.
    const { db } = countingDb({
      afterAll: async (sql) => {
        if (sql.includes('FROM mail_retries')) {
          await env.DB.prepare('UPDATE mail_retries SET tries = tries + 1, next_at = ? WHERE to_address = ?').bind(new Date(now + 15 * MINUTE).toISOString(), to).run()
        }
      },
    })
    expect(await runKeptMail({ ...bindings, DB: db }, now)).toEqual({ sent: 0, kept: 0, failed: 0 })
    expect(taken(to, PATHS[0].subject)).toEqual([])
    expect(await keptRows(to)).toMatchObject([{ tries: 2, claimed_at: null }])
  })

  it('leaves a row another run claimed just now to that run', async () => {
    const to = address()
    tooFastFor(to)
    await PATHS[0].setOff(to)
    serviceWell()
    const now = Date.now() + (RETRY_WAITS_MIN[0] + 1) * MINUTE
    await env.DB.prepare('UPDATE mail_retries SET claimed_at = ? WHERE to_address = ?').bind(new Date(now - MINUTE).toISOString(), to).run()
    expect(await runKeptMail(bindings, now)).toEqual({ sent: 0, kept: 0, failed: 0 })
    expect(taken(to, PATHS[0].subject)).toEqual([])
    expect(await keptRows(to)).toHaveLength(1)
  })
})
