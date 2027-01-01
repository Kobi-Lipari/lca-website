// functions/api/admin/tournaments/[id]/cancel.ts
//
// Cancelling an event in one step (the cancelEvent switch, CANCEL_EVENT_ON
// on the server). Nothing is deleted: the event's row is marked with the
// time (tournaments.cancelled_at, migration 0113) and its registration is
// closed, and every entry, payment, pairing and result stays as it was.
//
//   GET    the event's cancellation as it stands: when it was cancelled (or
//          null), the entries whose fee was paid, for refunding, how many
//          entrants have an address and which players have none.
//   POST   cancels the event: { confirmName, note? }. The name must be the
//          event's own, typed out. One guarded UPDATE marks the row, so two
//          presses at once cancel it once and email once. Every entrant with
//          an address is then emailed, one message each, through the same
//          paced send as "Email all entrants" (utils/mail/entrantSends.ts),
//          which the five-minute run finishes if the request cannot. The
//          answer is GET's, with the email's counts.
//   DELETE restores a cancelled event: the mark is cleared. Registration
//          stays closed until an organizer opens it, and nobody is emailed.
//
// Who: the people who may manage this event (requireTournamentManager), an
// LCA admin with the second sign-in step among them. Anyone else is refused
// first, whatever the switch says; with CANCEL_EVENT_ON unset a manager is
// then answered 409, before the database is read for the event. No money moves here: a
// refund is made by hand in Stripe and then marked on the Registration tab,
// as before. The list only says whom to refund and how much they paid.
// While the event is cancelled nothing asks for money or makes a new place:
// no checkout, waitlist offer, reinstatement, section move or walk-in.
//
// A finished event cannot be cancelled, and an event already cancelled is
// refused, so the email cannot go twice. While an earlier email to the
// entrants is still going out the cancel is refused before anything is
// written, since the cancellation email could not start behind it.
import type { Env } from '../../../../types'
import { isResponse, requireTournamentManager } from '../../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../../../utils/response'
import { recordAdminAction } from '../../../../utils/admin/audit'
import { runStartedSend, startEntrantSend } from '../../../../utils/mail/entrantSends'
import { CANCEL_EVENT_ON } from '../../../../utils/events/cancelSwitch'
import { eventCheckoutSessions, expireCheckoutsLater } from '../../../../utils/payments/staleCheckouts'
import { ENTRANT_SEND_REFUSED_WORDS } from '../../../../../domain/mail/groupSendWords'
import { formatEventDates } from '../../../../../domain/format'
import {
  CANCEL_WORDS, cancelEmail, cancelNote, cancelRefusal, isCancelled, refundList,
  type CancelAnswer, type CancelState, type PaidEntryRow,
} from '../../../../../domain/events/cancel'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

interface EventRow {
  id: string
  name: string
  date: string
  end_date: string | null
  status: string
  registration_status: string
  cancelled_at: string | null
}

// The row is read whole: a database migration 0113 has not reached (the site's build can go live a moment before it)
// has no cancelled_at key, where naming the column would fail.
const readEvent = (db: D1Database, id: string) => db.prepare('SELECT * FROM tournaments WHERE id = ?').bind(id).first<EventRow>()

/** Whether the row came from a database that has the cancel column. */
const hasCancelColumn = (event: EventRow) => 'cancelled_at' in event

/** Every entrant still in the event or waiting for a spot, with whether an email can reach them. A withdrawn entry is not told. */
async function entrants(db: D1Database, tournamentId: string): Promise<{ emails: string[]; noEmail: string[] }> {
  const { results } = await db.prepare(
    `SELECT m.email, m.full_name, (m.role = 'guest' OR m.email LIKE '%@walkin.lca.invalid') AS no_email
       FROM registrations r JOIN members m ON m.id = r.member_id
      WHERE r.tournament_id = ? AND r.withdrawn_at IS NULL
      ORDER BY m.full_name`,
  ).bind(tournamentId).all<{ email: string; full_name: string; no_email: number }>()
  const rows = results ?? []
  return {
    // One message for each address: a parent who entered two children with one address is told once.
    emails: [...new Set(rows.filter((r) => !r.no_email).map((r) => r.email))],
    noEmail: rows.filter((r) => r.no_email).map((r) => r.full_name),
  }
}

/** The entries marked paid, each with its completed payment, the latest when there are several. */
async function paidEntries(db: D1Database, tournamentId: string): Promise<PaidEntryRow[]> {
  const { results } = await db.prepare(
    `SELECT r.id AS registration_id, m.full_name, r.section, r.withdrawn_at,
            (SELECT p.amount FROM payments p
              WHERE p.reference_id = r.id AND p.type = 'tournament' AND p.status = 'completed'
              ORDER BY p.created_at DESC, p.rowid DESC LIMIT 1) AS amount,
            (SELECT p.stripe_session_id IS NOT NULL FROM payments p
              WHERE p.reference_id = r.id AND p.type = 'tournament' AND p.status = 'completed'
              ORDER BY p.created_at DESC, p.rowid DESC LIMIT 1) AS by_card
       FROM registrations r JOIN members m ON m.id = r.member_id
      WHERE r.tournament_id = ? AND r.payment_status = 'paid'`,
  ).bind(tournamentId).all<PaidEntryRow>()
  return results ?? []
}

async function stateOf(db: D1Database, event: EventRow): Promise<CancelState> {
  const people = await entrants(db, event.id)
  return {
    cancelledAt: isCancelled(event.cancelled_at) ? event.cancelled_at : null,
    refunds: refundList(await paidEntries(db, event.id)),
    emailCount: people.emails.length,
    noEmail: people.noEmail,
  }
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string
  const authResult = await requireTournamentManager(context.request, context.env, tournamentId)
  if (isResponse(authResult)) return authResult
  if (!CANCEL_EVENT_ON) return errorResponse(CANCEL_WORDS.off, 409)
  const event = await readEvent(context.env.DB, tournamentId)
  if (!event) return errorResponse('Tournament not found', 404)
  if (!hasCancelColumn(event)) return errorResponse(CANCEL_WORDS.off, 409)
  return jsonResponse(await stateOf(context.env.DB, event))
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string
  const authResult = await requireTournamentManager(context.request, context.env, tournamentId)
  if (isResponse(authResult)) return authResult
  if (!CANCEL_EVENT_ON) return errorResponse(CANCEL_WORDS.off, 409)
  const db = context.env.DB

  const body = await parseJsonBody<{ confirmName?: unknown; note?: unknown }>(context.request)
  const event = await readEvent(db, tournamentId)
  if (!event) return errorResponse('Tournament not found', 404)
  if (!hasCancelColumn(event)) return errorResponse(CANCEL_WORDS.off, 409)

  const refused = cancelRefusal(event, { confirmName: body?.confirmName, note: body?.note })
  if (refused) return errorResponse(refused.words, refused.status)

  // An earlier email to the entrants still going out would hold the cancellation email back, so the cancel waits for it.
  const going = await db.prepare(
    `SELECT 1 AS n FROM entrant_sends WHERE tournament_id = ? AND status = 'sending' AND started_at > datetime('now', '-1 day') LIMIT 1`,
  ).bind(tournamentId).first()
  if (going) return errorResponse(CANCEL_WORDS.sendGoingOut, 409)

  // The mark, written only on an event that is on and not finished: of two presses at once, one writes it.
  const marked = await db.prepare(
    `UPDATE tournaments SET cancelled_at = datetime('now'), registration_status = 'closed'
      WHERE id = ? AND cancelled_at IS NULL AND status != 'completed'`,
  ).bind(tournamentId).run()
  if ((marked.meta.changes ?? 0) === 0) return errorResponse(CANCEL_WORDS.already, 409)

  const people = await entrants(db, tournamentId)
  // Payment pages still open for unpaid entries are closed, after the entrants are read: a household order whose page
  // closes gives its unpaid entries back, as it does when the page lapses. A page that cannot be closed and is paid is
  // still recorded, and the organizers are told (utils/payments/settleTournament.ts).
  // An order's page is read from the order as well, so one that is on no entry's payment row is closed too.
  const orderPages = await db.prepare(
    `SELECT stripe_session_id AS id FROM registration_orders WHERE tournament_id = ? AND status = 'pending' AND stripe_session_id IS NOT NULL`,
  ).bind(tournamentId).all<{ id: string }>().then((r) => (r.results ?? []).map((row) => row.id), () => [] as string[])
  expireCheckoutsLater(context, [...new Set([...(await eventCheckoutSessions(db, tournamentId)), ...orderPages])])
  const note = cancelNote(body?.note)
  let email: CancelAnswer['email'] = null
  let emailProblem: string | null = null
  if (people.emails.length > 0) {
    const message = cancelEmail({ name: event.name, dateWords: formatEventDates(event.date, event.end_date) }, note)
    const started = await startEntrantSend(db, {
      tournamentId, startedBy: authResult.member.id, subject: message.subject, body: message.body, emails: people.emails,
    })
    if ('refused' in started) {
      // The event stays cancelled; the page says the email did not start and why, so it can be sent from the Email tab.
      emailProblem = ENTRANT_SEND_REFUSED_WORDS[started.refused]
    } else {
      const { counts } = await runStartedSend(context.env, started.id, context.request)
      email = { total: counts.total, sent: counts.sent, failed: counts.failed, left: counts.left, words: counts.words }
    }
  }

  const after = await readEvent(db, tournamentId)
  const state = await stateOf(db, after ?? event)
  await recordAdminAction(db, authResult.member, {
    action: 'event_cancelled',
    targetLabel: event.name,
    detail: {
      tournament_id: tournamentId,
      registration_was: event.registration_status,
      emailed: email ? { sent: email.sent, failed: email.failed, left: email.left } : null,
      email_not_started: emailProblem !== null,
      paid_entries: state.refunds.lines.length,
      told_in_person: state.noEmail.length,
      note: note !== '',
    },
  })

  const answer: CancelAnswer = { ...state, email, emailProblem }
  return jsonResponse(answer)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string
  const authResult = await requireTournamentManager(context.request, context.env, tournamentId)
  if (isResponse(authResult)) return authResult
  if (!CANCEL_EVENT_ON) return errorResponse(CANCEL_WORDS.off, 409)
  const db = context.env.DB

  const event = await readEvent(db, tournamentId)
  if (!event) return errorResponse('Tournament not found', 404)
  if (!hasCancelColumn(event)) return errorResponse(CANCEL_WORDS.off, 409)
  if (!isCancelled(event.cancelled_at)) return errorResponse(CANCEL_WORDS.notCancelled, 409)

  const cleared = await db.prepare('UPDATE tournaments SET cancelled_at = NULL WHERE id = ? AND cancelled_at IS NOT NULL').bind(tournamentId).run()
  if ((cleared.meta.changes ?? 0) === 0) return errorResponse(CANCEL_WORDS.notCancelled, 409)

  await recordAdminAction(db, authResult.member, {
    action: 'event_restored',
    targetLabel: event.name,
    detail: { tournament_id: tournamentId, cancelled_at: event.cancelled_at },
  })
  return jsonResponse(await stateOf(db, { ...event, cancelled_at: null }))
}
