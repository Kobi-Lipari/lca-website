// functions/utils/mail/entrantSends.ts
//
// "Email all entrants" on an event's page
// (functions/api/admin/tournaments/[id]/announce.ts), the one group email a
// club or regional representative can send. Each press is one row of
// entrant_sends (migration 0079) with one row of entrant_send_rows for each
// entrant, so what was sent, what failed and what is left is on record.
//
// A press starts a send only when one statement's three tests all pass, so
// two presses at once cannot both start one:
// - no send to the event's entrants is still going out (one started in the
//   last 24 hours whose status is still 'sending');
// - the same subject and words (by their SHA-256 fingerprint) did not go to
//   the event's entrants in the last SAME_MESSAGE_MINUTES (10) minutes;
// - the person has started fewer than ENTRANT_SENDS_PER_DAY (5) sends for
//   the event in the last 24 hours. Five covers a busy day of a real event
//   (a room change, a round moved, a weather notice, results) and stops a
//   run of presses well short of mailing the field all day.
// Each refusal has its words in domain/mail/groupSendWords.ts.
//
// The request then sends what it can by sendPaced in ./paced, within
// groupSendRoom in ./plan, and answers with the counts. Whatever it leaves,
// the five-minute run of workers/daily-emails finishes (finishEntrantSends):
// the queue Group email's campaigns use cannot carry these, since it wraps
// every message in Group email's own look, and these must go out in the
// event announcement's look, word for word as before. A row is claimed
// before its send, so the request and the run never send one row twice, and
// a row whose claim is older than ten minutes may have gone, so it is
// counted as not sent and never sent again. A send not finished 24 hours
// after it started is closed, its rows still to go counted as not sent.

import {
  ENTRANT_SENDS_PER_DAY,
  SAME_MESSAGE_MINUTES,
  groupSendWords,
  type EntrantSendRefusal,
  type GroupSendCounts,
} from '../../../domain/mail/groupSendWords'
import { sendEmailResult, tournamentAnnouncementEmail, type EmailEnv } from '../email'
import { resolveSiteUrl, type SiteEnv } from '../site'
import { openLoopGate } from './gate'
import { sendPaced, type PacedOptions, type PacedTally, type PacedVerdict } from './paced'
import { groupSendRoom, sizes } from './plan'

export interface EntrantSendEnv extends EmailEnv, SiteEnv {
  DB: D1Database
}

/** One send's counts as the page shows them, with the words. */
export interface EntrantSendCounts extends GroupSendCounts {
  total: number
  words: string
}

/** The SHA-256 fingerprint of a message's subject and words, in hex. */
export async function messageKey(subject: string, body: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${subject}\n${body}`))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** A send still going out: started in the last 24 hours and not yet done. */
const STILL_SENDING = `status = 'sending' AND started_at > datetime('now', '-1 day')`

/**
 * Starts a send to the given entrants, or says why not. One batch: the send's row, written only when the three tests
 * pass, and its entrants' rows, written only when the send's row was.
 */
export async function startEntrantSend(
  db: D1Database,
  input: { tournamentId: string; startedBy: string; subject: string; body: string; emails: readonly string[] },
): Promise<{ id: string } | { refused: EntrantSendRefusal }> {
  const id = crypto.randomUUID()
  const key = await messageKey(input.subject, input.body)
  const [made] = await db.batch([
    db.prepare(
      `INSERT INTO entrant_sends (id, tournament_id, started_by, message_key, subject, body, total, left_count)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7
        WHERE NOT EXISTS (SELECT 1 FROM entrant_sends WHERE tournament_id = ?2 AND ${STILL_SENDING})
          AND NOT EXISTS (SELECT 1 FROM entrant_sends WHERE tournament_id = ?2 AND message_key = ?4
                             AND started_at > datetime('now', ?8))
          AND (SELECT COUNT(*) FROM entrant_sends WHERE tournament_id = ?2 AND started_by = ?3
                  AND started_at > datetime('now', '-1 day')) < ?9`,
    ).bind(id, input.tournamentId, input.startedBy, key, input.subject, input.body, input.emails.length,
      `-${SAME_MESSAGE_MINUTES} minutes`, ENTRANT_SENDS_PER_DAY),
    db.prepare(
      `INSERT INTO entrant_send_rows (send_id, email)
       SELECT ?1, value FROM json_each(?2) WHERE EXISTS (SELECT 1 FROM entrant_sends WHERE id = ?1)`,
    ).bind(id, JSON.stringify(input.emails)),
  ])
  if (made?.meta.changes === 1) return { id }

  const why = await db.prepare(
    `SELECT
       EXISTS (SELECT 1 FROM entrant_sends WHERE tournament_id = ?1 AND ${STILL_SENDING}) AS sending,
       EXISTS (SELECT 1 FROM entrant_sends WHERE tournament_id = ?1 AND message_key = ?2
                  AND started_at > datetime('now', ?3)) AS same`,
  ).bind(input.tournamentId, key, `-${SAME_MESSAGE_MINUTES} minutes`).first<{ sending: number; same: number }>()
  if (why?.sending) return { refused: 'sending' }
  if (why?.same) return { refused: 'same' }
  return { refused: 'cap' }
}

interface SendRow {
  tournament_id: string
  subject: string
  body: string
  tournament_name: string | null
}

/** Writes a send's counts from its rows, and closes it once none is left. Returns the counts. */
async function recount(db: D1Database, sendId: string): Promise<EntrantSendCounts> {
  const left = `(SELECT COUNT(*) FROM entrant_send_rows WHERE send_id = ?1 AND status IN ('pending', 'sending'))`
  const row = await db.prepare(
    `UPDATE entrant_sends
        SET sent_count = (SELECT COUNT(*) FROM entrant_send_rows WHERE send_id = ?1 AND status = 'sent'),
            failed_count = (SELECT COUNT(*) FROM entrant_send_rows WHERE send_id = ?1 AND status = 'failed'),
            left_count = ${left},
            status = CASE WHEN ${left} = 0 THEN 'done' ELSE 'sending' END,
            finished_at = CASE WHEN ${left} = 0 THEN COALESCE(finished_at, datetime('now')) ELSE NULL END
      WHERE id = ?1
      RETURNING total, sent_count, failed_count, left_count`,
  ).bind(sendId).first<{ total: number; sent_count: number; failed_count: number; left_count: number }>()
  return countsOf(row ?? { total: 0, sent_count: 0, failed_count: 0, left_count: 0 })
}

/** A send's row as the page reads it, in the page's words. */
export function countsOf(row: { total: number; sent_count: number; failed_count: number; left_count: number }): EntrantSendCounts {
  const counts = { sent: row.sent_count, failed: row.failed_count, left: row.left_count }
  return { ...counts, total: row.total, words: groupSendWords(counts) }
}

const ROW_STATUS: Record<PacedVerdict, string> = { sent: 'sent', failed: 'failed', left: 'pending' }

/**
 * Sends the rows of one send still to go, at most `limit` of them, paced, and writes the send's counts. Used by the
 * request that started it and by the five-minute run.
 */
export async function runEntrantSend(
  env: EntrantSendEnv,
  sendId: string,
  options: PacedOptions & { limit?: number; request?: Request } = {},
): Promise<{ tally: PacedTally; counts: EntrantSendCounts }> {
  const db = env.DB
  const send = await db.prepare(
    `SELECT s.tournament_id, s.subject, s.body, t.name AS tournament_name
       FROM entrant_sends s LEFT JOIN tournaments t ON t.id = s.tournament_id
      WHERE s.id = ?`,
  ).bind(sendId).first<SendRow>()
  const none: PacedTally = { sent: 0, failed: 0, left: 0, skipped: 0, stopped: null }
  if (!send) return { tally: none, counts: countsOf({ total: 0, sent_count: 0, failed_count: 0, left_count: 0 }) }

  const { results } = await db.prepare(
    `SELECT id, email FROM entrant_send_rows WHERE send_id = ? AND status = 'pending' ORDER BY id LIMIT ?`,
  ).bind(sendId, options.limit ?? -1).all<{ id: number; email: string }>()
  const rows = results ?? []
  if (rows.length === 0) return { tally: none, counts: await recount(db, sendId) }

  const siteUrl = resolveSiteUrl(env, options.request)
  const email = tournamentAnnouncementEmail({
    siteUrl,
    tournamentName: send.tournament_name ?? '',
    tournamentUrl: `${siteUrl}/tournaments/${send.tournament_id}`,
    subject: send.subject,
    message: send.body,
  })
  // The do-not-send gate is read once for every row, and an address it refuses is counted as not sent.
  const gate = await openLoopGate(db, rows.map((r) => r.email))

  const tally = await sendPaced(rows, {
    claim: async (row) => (await db.prepare(
      `UPDATE entrant_send_rows SET status = 'sending', claimed_at = datetime('now') WHERE id = ? AND status = 'pending'`,
    ).bind(row.id).run()).meta.changes === 1,
    send: (row) => sendEmailResult(env, { ...email, to: row.email }, gate),
    record: async (row, verdict) => {
      await db.prepare(
        `UPDATE entrant_send_rows SET status = ?, claimed_at = CASE WHEN ? = 'pending' THEN NULL ELSE claimed_at END WHERE id = ?`,
      ).bind(ROW_STATUS[verdict], ROW_STATUS[verdict], row.id).run()
    },
  }, options)
  return { tally, counts: await recount(db, sendId) }
}

/** The request's share of a send it just started: what fits in groupSendRoom. */
export function runStartedSend(env: EntrantSendEnv, sendId: string, request: Request, options: PacedOptions = {}) {
  const room = groupSendRoom()
  return runEntrantSend(env, sendId, { deadline: Date.now() + room.deadlineMs, maxSends: room.maxSends, request, ...options })
}

/**
 * The five-minute run's phase: first, one batch that counts as not sent every row whose claim is older than ten
 * minutes (its message may have gone) and every row still to go of a send started more than 24 hours ago; then the
 * sends still going out, oldest first, each started at least two minutes ago so the request that started it has
 * finished, up to the plan's sweep size in rows (sizes() in ./plan). A send whose service refused for now ends the
 * phase; the next run tries again.
 */
export async function finishEntrantSends(
  env: EntrantSendEnv,
  options: PacedOptions & { budget?: number } = {},
): Promise<{ sends: number; sent: number; failed: number; left: number }> {
  const db = env.DB
  await db.batch([
    db.prepare(
      `UPDATE entrant_send_rows SET status = 'failed'
        WHERE status = 'sending' AND claimed_at <= datetime('now', '-10 minutes')`,
    ),
    db.prepare(
      `UPDATE entrant_send_rows SET status = 'failed'
        WHERE status = 'pending'
          AND send_id IN (SELECT id FROM entrant_sends WHERE status = 'sending' AND started_at <= datetime('now', '-1 day'))`,
    ),
  ])
  const { results } = await db.prepare(
    `SELECT id FROM entrant_sends
      WHERE status = 'sending' AND started_at <= datetime('now', '-2 minutes')
      ORDER BY started_at, id LIMIT 20`,
  ).all<{ id: string }>()

  const done = { sends: 0, sent: 0, failed: 0, left: 0 }
  let room = options.budget ?? sizes().sweepBatch
  for (const { id } of results ?? []) {
    if (room <= 0) {
      // No room this run: the send's counts are still brought up to date, so a written-off row shows.
      await recount(db, id)
      continue
    }
    const { tally, counts } = await runEntrantSend(env, id, { ...options, limit: room })
    done.sends++
    done.sent += tally.sent
    done.failed += tally.failed
    done.left += counts.left
    room -= tally.sent + tally.failed + tally.left
    if (tally.stopped === 'too_fast' || tally.stopped === 'service') room = 0
  }
  return done
}
