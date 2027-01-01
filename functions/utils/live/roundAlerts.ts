// functions/utils/live/roundAlerts.ts
//
// The round-ready emails (WS07), email only. Two halves:
//
// - enqueueRoundAlerts: what a publish calls when the request asked for it (`notify: true`, which only the director's
//   console sends). It queues one outbox row per person (per address) for the round, dedupe key
//   `round:{tournament}:{round}:{member}`, so a publish pressed twice, or a section published after another, queues
//   nobody twice. A publish that did not ask queues nothing, so a round published with every switch off emails no one.
//   Followers get a line only with FOLLOWER_ALERTS_ON.
// - sendRoundAlerts: sends queued rows, at publish time through waitUntil and every five minutes from the
//   daily-emails worker. A row is marked sent only after the send was accepted; a refused send counts one try and the
//   row stays queued until three tries are spent, then it is failed. Quiet hours hold a row for morning. A run cut
//   between a send and its mark can send that row again on a later run, at most three tries in all.
// Nothing is read or sent while ROUND_ALERTS_ON (functions/utils/live/alerts.ts) is unset, and no outside service is
// called.
/** What a run reports, the shape recordRun in ../admin/automations reads (no import, so that module's importers stay as they are). */
export interface RunReport {
  outcome: 'ok' | 'partial' | 'failed'
  sentCount?: number | null
  failedCount?: number | null
  detail?: string | null
}
import { deliverOne, type EmailEnv } from '../email'
import { classifyOnce } from '../mail/outcome'
import { openLoopGate } from '../mail/gate'
import { signToken, TokenKeyMissing } from '../tokens'
import { lcaTimeToMs } from '../time'
import { resolveSiteUrl, type SiteEnv } from '../site'
import { cleanupDue, inQuietHours, isQuietHour, mayRetry, planAlerts, roundAlertKey, roundStartWall, roundSubject, STARTS_SOON_MINUTES } from '../../../domain/live/roundAlerts'
import {
  ALERT_TABLES_MISSING_LOG,
  claimRow,
  countWaiting,
  expireStale,
  guarded,
  insertNotification,
  markFailed,
  markFailedIfSpent,
  markSent,
  mayFollowPlayer,
  purgeOld,
  readEvent,
  readQueued,
  readRoundStart,
  readSectionNames,
  type RoundAlertPayload,
} from './alertsDb'
import { NOTIFICATION_KEEP_DAYS } from '../../../domain/live/roundAlerts'
import { FOLLOWER_ALERTS_ON, ROUND_ALERTS_ON, SEND_LIMIT, STALE_AFTER_HOURS, UNSUBSCRIBE_PURPOSE, UNSUBSCRIBE_TTL_SECONDS } from './alerts'
import { recipientsForRound } from './recipients'
import { buildRoundAlertEmail } from './roundAlertEmail'

export interface PublishAsk {
  tournamentId: string
  round: number
  /** The sections this publish shows; empty or null is every section. */
  sectionIds?: readonly string[] | null
  /** The request's `notify`; anything but true queues nothing. */
  notify?: boolean | null
}

export interface EnqueueResult {
  /** Why nothing was queued, when nothing was: 'not_asked', 'off', 'tables' (not there yet), 'no_event'. */
  skipped: 'not_asked' | 'off' | 'tables' | 'no_event' | null
  queued: number
  /** The dedupe keys of every row this publish is about, new or already there, for sendRoundAlerts to send at once. */
  keys: string[]
}

/** A member-created event, as far as the site can tell until the console records it: a member's draft, with no club. */
function organizerOf(event: { clubId: string | null; organizer: string | null; creatorRole: string | null; creatorName: string | null; creatorEmail: string | null; creatorId: string | null }) {
  if (event.clubId !== null || event.creatorId === null || event.creatorRole !== 'member') return null
  const name = (event.organizer ?? '').trim() || (event.creatorName ?? '').trim()
  return name ? { name, replyTo: event.creatorEmail } : null
}

/** The round's start as an instant, or null when the event sets no time for it. */
async function startOf(db: D1Database, tournamentId: string, round: number): Promise<number | null> {
  const row = await readRoundStart(db, tournamentId, round)
  if (!row) return null
  const ms = lcaTimeToMs(roundStartWall(row.date, row.time, row.scheduleStart))
  return Number.isFinite(ms) ? ms : null
}

/** The email's subject from its lines; a line about the event itself names no one. */
const subjectOf = (round: number, eventName: string, lines: ReadonlyArray<{ name: string; reason: string }>): string =>
  roundSubject(round, lines.filter((l) => l.reason !== 'follower' || l.name !== eventName).map((l) => l.name))

/**
 * A queued email as it may be sent now: without the lines of a followed player its reader may no longer follow, or null
 * when no line is left. An email can wait overnight, and the right to follow can end in that time.
 */
async function stillAllowed(db: D1Database, payload: RoundAlertPayload): Promise<RoundAlertPayload | null> {
  const lines: RoundAlertPayload['lines'] = []
  for (const line of payload.lines) {
    if (!line.follow || (await mayFollowPlayer(db, line.follow.memberId, line.follow.key))) lines.push(line)
  }
  if (lines.length === payload.lines.length) return payload
  return lines.length === 0 ? null : { ...payload, lines, subject: subjectOf(payload.round, payload.tournamentName, lines) }
}

export async function enqueueRoundAlerts(db: D1Database, ask: PublishAsk): Promise<EnqueueResult> {
  if (ask.notify !== true) return { skipped: 'not_asked', queued: 0, keys: [] }
  if (!ROUND_ALERTS_ON) return { skipped: 'off', queued: 0, keys: [] }
  const event = await readEvent(db, ask.tournamentId)
  if (!event) return { skipped: 'no_event', queued: 0, keys: [] }
  const sectionNames = ask.sectionIds && ask.sectionIds.length > 0 ? await readSectionNames(db, ask.tournamentId, ask.sectionIds) : null
  const startsAtMs = await startOf(db, ask.tournamentId, ask.round)
  const organizer = organizerOf(event)

  const made = await guarded(async () => {
    const candidates = await recipientsForRound(db, {
      tournamentId: ask.tournamentId,
      tournamentName: event.name,
      round: ask.round,
      sectionNames,
      includeFollowers: FOLLOWER_ALERTS_ON,
    })
    let queued = 0
    const keys: string[] = []
    for (const plan of planAlerts(candidates)) {
      const key = roundAlertKey(ask.tournamentId, ask.round, plan.sectionIds, plan.keyMemberId)
      const payload: RoundAlertPayload = {
        tournamentId: ask.tournamentId,
        tournamentName: event.name,
        round: ask.round,
        subject: subjectOf(ask.round, event.name, plan.lines),
        lines: plan.lines.map(({ name, text, reason, memberId, followKey }) => ({ name, text, reason, ...(followKey ? { follow: { memberId, key: followKey } } : {}) })),
        memberIds: plan.memberIds,
        startsAtMs,
        organizer,
      }
      if (await insertNotification(db, { memberId: plan.keyMemberId, email: plan.address, dedupeKey: key, payload })) queued += 1
      keys.push(key)
    }
    return { queued, keys }
  })
  if (made.missing) return { skipped: 'tables', queued: 0, keys: [] }
  return { skipped: null, ...made.value }
}

/** What a send needs of the environment: the mail seam's, the site's address and the signing key. */
export type AlertsEnv = EmailEnv & SiteEnv & { SIGNING_SECRET?: string; SIGNING_SECRET_PREVIOUS?: string }

/**
 * Sends queued round emails. `keys` limits it to one publish's rows (the immediate send); without it, every queued row
 * (the worker's). Never throws on a send; answers the counts as a run report, naming no person and no address.
 */
export async function sendRoundAlerts(env: AlertsEnv, opts: { now?: number; keys?: readonly string[] | null; limit?: number } = {}): Promise<RunReport> {
  if (!ROUND_ALERTS_ON) return { outcome: 'ok', sentCount: 0, failedCount: 0, detail: 'Round emails are switched off.' }
  const now = opts.now ?? Date.now()
  // In quiet hours only the rows that may still go are read, so a long line of held rows cannot crowd them out of the limit.
  const quiet = isQuietHour(now) ? { nowMs: now, soonMs: STARTS_SOON_MINUTES * 60_000 } : null
  const queuedRows = await guarded(() => readQueued(env.DB, opts.limit ?? SEND_LIMIT, opts.keys ?? null, quiet))
  if (queuedRows.missing) return { outcome: 'ok', sentCount: 0, failedCount: 0, detail: ALERT_TABLES_MISSING_LOG }
  const rows = queuedRows.value
  if (rows.length === 0) {
    const waiting = quiet ? await guarded(() => countWaiting(env.DB)) : null
    const heldAll = waiting && !waiting.missing ? waiting.value : 0
    return { outcome: 'ok', sentCount: 0, failedCount: 0, detail: heldAll > 0 ? `0 sent, 0 not sent, ${heldAll} held for morning.` : 'Nothing was waiting.' }
  }

  // The rows held for morning were not read in quiet hours; they are counted, not loaded.
  let held = 0
  if (quiet && !opts.keys) {
    const waiting = await guarded(() => countWaiting(env.DB))
    if (!waiting.missing) held = Math.max(0, waiting.value - rows.length)
  }
  const siteUrl = resolveSiteUrl(env)
  const gate = await openLoopGate(env.DB, rows.map((r) => r.email ?? ''))
  let sent = 0
  let failed = 0
  for (const row of rows) {
    let payload: RoundAlertPayload
    try {
      payload = JSON.parse(row.payload_json) as RoundAlertPayload
    } catch {
      await markFailed(env.DB, row.id)
      failed += 1
      continue
    }
    if (inQuietHours(now, payload.startsAtMs ?? null)) {
      held += 1
      continue
    }
    const allowed = await stillAllowed(env.DB, payload)
    if (allowed === null) {
      // Nothing in it is for this reader any more: closed unsent, and no failure.
      await markFailed(env.DB, row.id)
      continue
    }
    payload = allowed
    let token: string
    try {
      token = await signToken(env.SIGNING_SECRET, UNSUBSCRIBE_PURPOSE, { m: payload.memberIds.join(','), t: payload.tournamentId }, UNSUBSCRIBE_TTL_SECONDS, new Date(now))
    } catch (err) {
      if (err instanceof TokenKeyMissing) return { outcome: 'failed', sentCount: sent, failedCount: failed, detail: 'No signing key long enough is set; no round email was sent.' }
      throw err
    }
    if (!(await claimRow(env.DB, row))) continue
    const message = { ...buildRoundAlertEmail(payload, { siteUrl, unsubscribeUrl: `${siteUrl}/api/round-alerts/unsubscribe/${encodeURIComponent(token)}` }), to: row.email ?? '' }
    const result = await deliverOne(env, message, gate)
    const outcome = classifyOnce(result)
    if (result.ok) {
      await markSent(env.DB, row.id)
      sent += 1
    } else if (outcome === 'never') {
      await markFailed(env.DB, row.id)
      failed += 1
    } else {
      await markFailedIfSpent(env.DB, row.id)
      if (!mayRetry(row.attempts + 1)) failed += 1
    }
  }
  const outcome = failed > 0 ? (sent > 0 ? 'partial' : 'failed') : 'ok'
  return { outcome, sentCount: sent, failedCount: failed, detail: `${sent} sent, ${failed} not sent, ${held} held for morning.` }
}

/**
 * True when the worker has something to record: the switch is on and a round email is waiting, or the tables are not
 * there yet (the run then says so). With the switch off, or nothing waiting, the worker writes no run record.
 */
export async function roundAlertsWaiting(db: D1Database): Promise<boolean> {
  if (!ROUND_ALERTS_ON) return false
  const waiting = await guarded(() => countWaiting(db))
  return waiting.missing || waiting.value > 0
}

/** Fails the queued emails too old to be of use. Records nothing and sends nothing; the worker's second, separate phase. */
export async function expireStaleAlerts(db: D1Database): Promise<RunReport> {
  if (!ROUND_ALERTS_ON) return { outcome: 'ok', sentCount: 0, failedCount: 0, detail: 'Round emails are switched off.' }
  const done = await guarded(() => expireStale(db, STALE_AFTER_HOURS))
  if (done.missing) return { outcome: 'ok', sentCount: 0, failedCount: 0, detail: ALERT_TABLES_MISSING_LOG }
  return { outcome: 'ok', sentCount: 0, failedCount: done.value, detail: `${done.value} stale round emails dropped.` }
}

/** True once a day, at the first run of 3 AM Central: the worker's cleanup phase has work to do then and not at any other run. */
export function notificationCleanupDue(now: number = Date.now()): boolean {
  return cleanupDue(now)
}

/** Deletes the outbox rows (sent or failed) older than NOTIFICATION_KEEP_DAYS days. Never touches a queued row; names no one. */
export async function purgeOldNotifications(db: D1Database): Promise<RunReport> {
  const done = await guarded(() => purgeOld(db, NOTIFICATION_KEEP_DAYS))
  if (done.missing) return { outcome: 'ok', sentCount: 0, failedCount: 0, detail: ALERT_TABLES_MISSING_LOG }
  return { outcome: 'ok', sentCount: 0, failedCount: 0, detail: `${done.value} old outbox rows deleted.` }
}

/**
 * How many emails a publish of these sections would queue now, one per address, for the console's "about N emails"
 * line. Null when the emails are off or their tables are not there yet. Reads only; queues and sends nothing.
 */
export async function countRoundAlertEmails(db: D1Database, tournamentId: string, round: number, sectionIds: readonly string[]): Promise<number | null> {
  if (!ROUND_ALERTS_ON) return null
  const event = await readEvent(db, tournamentId)
  if (!event) return null
  const sectionNames = sectionIds.length > 0 ? await readSectionNames(db, tournamentId, sectionIds) : null
  const counted = await guarded(async () => {
    const candidates = await recipientsForRound(db, { tournamentId, tournamentName: event.name, round, sectionNames, includeFollowers: FOLLOWER_ALERTS_ON })
    return planAlerts(candidates).length
  })
  return counted.missing ? null : counted.value
}
