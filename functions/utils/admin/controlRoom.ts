// functions/utils/admin/controlRoom.ts
//
// The control room's read (controlRoom): the health of the site's parts and the wellness of the association, as plain
// numbers and lines. Read only: every statement is a bounded SELECT, nothing is written, and nothing is called outside
// the database. No row names a person or carries an address, and no key or setting of the server is read.
//
// Each check stands alone: one that cannot be read answers 'unknown' and the rest still answer. A table a build does
// not have yet reads the same way. Every moment is worked out from `nowMs`, so a test reads a fixed time.
//
// The scheduled jobs come from ./health.ts and the stuck checkouts follow the rule of the Card payments to check page;
// neither is worked out a second time here.
import type { AdminHolderShape, ControlRoomControls, ControlRoomHealth, ControlRoomWellness, HealthCheckId, HealthCheckShape, HealthLimitShape, HealthState } from '../../../domain/contracts/controlRoom'
import { RECONCILE_WINDOW_DAYS } from '../payments/reconcileTournament'
import { settingOn } from '../siteSettings'
import { PAUSE_SETTINGS, PAUSE_VISITOR_WORDS, SETTING_NAMES, SETTING_WORDS, isPause, switchOn, valueWords } from '../../../domain/settings/siteSettings'
import { readPauseWords } from '../pauses'
import { emailPaused, readSiteSettings } from '../siteSettingsRead'
import { JOB_RUNS_ON, PAUSES_ON, SCHEDULED_CHANGES_ON, WELLNESS_VIEW_ON } from './controlRoomSwitch'
import { schedulableValues } from '../../../domain/settings/scheduledChanges'
import { sendAtWords, toSendAt } from '../../../domain/mail/sendLater'
import { RUNNABLE_JOBS } from './jobRunsList'
import { loadAutomationHealth } from './health'

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** A saved copy of a feed older than this is worth a look. */
export const FEED_WARN_HOURS = 24
/** A saved copy of a feed older than this is failing. */
export const FEED_BAD_HOURS = 72
/** The share of a week's group email that may bounce before it is worth a look, and the fewest sends the share is read over. */
export const BOUNCE_WARN_SHARE = 0.02
export const BOUNCE_MIN_SENDS = 50
/** A message waiting to be sent again for longer than this is worth a look. */
export const RETRY_WARN_HOURS = 24
/** With no US Chess lookup recorded for this long, lookups are worth a look. */
export const US_CHESS_WARN_DAYS = 7
/** A checkout is left alone this long before it counts as stuck: the payer may still be on the payment page. The Card payments to check page waits as long. */
export const STUCK_AFTER_MINUTES = 30
/** A ticket open longer than this has waited long. */
export const MESSAGE_LONG_DAYS = 3
/** A club nobody has confirmed for this long is stale. */
export const CLUB_STALE_DAYS = 365
/** How many coming events the wellness read lists. */
export const EVENTS_LISTED = 5
/** The weeks of membership history. */
export const MEMBERSHIP_WEEKS = 12

export const CHECK_LABELS: Readonly<Record<HealthCheckId, string>> = {
  database: 'Database',
  jobs: 'Scheduled jobs',
  facebook: 'Facebook',
  instagram: 'Instagram',
  email: 'Email sending',
  mail_archive: 'Mail archive',
  payments: 'Payments',
  sign_in: 'Sign-in',
  us_chess: 'US Chess lookups',
}

const GROUPS: Readonly<Record<HealthCheckId, HealthCheckShape['group']>> = {
  database: 'core',
  jobs: 'core',
  facebook: 'connection',
  instagram: 'connection',
  email: 'connection',
  mail_archive: 'connection',
  payments: 'connection',
  sign_in: 'connection',
  us_chess: 'connection',
}

export const NOT_READ = 'This could not be read just now.'

/** A moment as the database stores a time (UTC). */
export const stored = (ms: number): string => new Date(ms).toISOString().replace('T', ' ').slice(0, 19)
const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10)
const storedMs = (value: string): number => Date.parse(`${value.replace(' ', 'T')}Z`)
/** A stored time made whole (a date alone reads as its midnight), or null when it is not a time. */
const wholeStored = (value: string | null | undefined): string | null => {
  if (!value) return null
  const ms = storedMs(value.length === 10 ? `${value} 00:00:00` : value.slice(0, 19))
  return Number.isFinite(ms) ? stored(ms) : null
}
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** "3 hours ago", "2 days ago", "just now". */
export function agoWords(ms: number): string {
  if (ms < HOUR) return 'less than an hour ago'
  if (ms < 2 * DAY) return `${plural(Math.floor(ms / HOUR), 'hour', 'hours')} ago`
  return `${Math.floor(ms / DAY)} days ago`
}

type Found = Pick<HealthCheckShape, 'state' | 'summary'> & Partial<Pick<HealthCheckShape, 'since' | 'fix'>>

async function check(id: HealthCheckId, read: () => Promise<Found>): Promise<HealthCheckShape> {
  const base = { id, group: GROUPS[id], label: CHECK_LABELS[id] }
  try {
    const found = await read()
    const open = found.state === 'warn' || found.state === 'bad'
    return { ...base, state: found.state, summary: found.summary, since: open ? (found.since ?? null) : null, fix: open ? (found.fix ?? []) : [] }
  } catch {
    return { ...base, state: 'unknown', summary: NOT_READ, since: null, fix: [] }
  }
}

const TELL_WEBMASTER = 'If it is still this way tomorrow, tell the webmaster.'

/** A feed's saved copy by its age. */
function feedFound(name: string, cachedAt: string | null, nowMs: number): Found {
  const at = wholeStored(cachedAt)
  if (!at) return { state: 'unknown', summary: `No ${name} posts have been saved yet.` }
  const age = nowMs - storedMs(at)
  const summary = `Posts last read from ${name} ${agoWords(age)}.`
  if (age <= FEED_WARN_HOURS * HOUR) return { state: 'ok', summary }
  return {
    state: age > FEED_BAD_HOURS * HOUR ? 'bad' : 'warn',
    summary: `${summary} The site is showing the saved posts.`,
    since: at,
    fix: [
      `Open the News page and see whether new ${name} posts show.`,
      `If they do not, ${name} has most likely stopped accepting the site's saved sign-in. The webmaster renews it in the host settings.`,
    ],
  }
}

/** The health of the site's parts. */
export async function loadHealth(db: D1Database, nowMs: number = Date.now()): Promise<ControlRoomHealth> {
  const weekAgo = stored(nowMs - 7 * DAY)
  let databaseBytes: number | null = null

  const checks = await Promise.all([
    check('database', async () => {
      const read = await db.prepare('SELECT 1 AS one').all()
      const size = (read.meta as { size_after?: number } | undefined)?.size_after
      if (typeof size === 'number' && size >= 0) databaseBytes = size
      return { state: 'ok', summary: 'The database answered.' }
    }),

    check('jobs', async () => {
      const jobs = await loadAutomationHealth(db, nowMs)
      const open = jobs.filter((j) => j.needsLook)
      if (jobs.length === 0) return { state: 'unknown', summary: 'No scheduled job has recorded a run yet.' }
      if (open.length === 0) return { state: 'ok', summary: `${plural(jobs.length, 'job', 'jobs')} ran as expected.` }
      const failed = open.some((j) => j.outcome === 'failed')
      const since = open.map((j) => wholeStored(j.lastRunAt)).filter((s): s is string => s !== null).sort()[0] ?? null
      return {
        state: failed ? 'bad' : 'warn',
        summary: `${open.length === 1 ? '1 job needs' : `${open.length} jobs need`} a look: ${open.map((j) => j.label).join(', ')}.`,
        since,
        fix: ['Open Scheduled jobs and read the last run of each job named here.', 'A failed run clears when you mark it seen. A missed run clears when the job next runs.', TELL_WEBMASTER],
      }
    }),

    check('facebook', async () => {
      const row = await db.prepare('SELECT cached_at FROM facebook_feed_cache WHERE id = 1').first<{ cached_at: string | null }>()
      return feedFound('Facebook', row?.cached_at ?? null, nowMs)
    }),

    check('instagram', async () => {
      if (!(await settingOn(db, 'instagram'))) return { state: 'unknown', summary: 'Instagram posts are turned off in Site settings.' }
      const row = await db.prepare('SELECT cached_at FROM instagram_feed_cache WHERE id = 1').first<{ cached_at: string | null }>()
      return feedFound('Instagram', row?.cached_at ?? null, nowMs)
    }),

    check('email', async () => {
      const sends = await db
        .prepare(`SELECT SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent, SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
                  FROM email_campaign_recipients WHERE COALESCE(sent_at, claimed_at) >= ?`)
        .bind(weekAgo)
        .first<{ sent: number | null; failed: number | null }>()
      const bounced = await db
        .prepare(`SELECT COUNT(*) AS n FROM mail_do_not_send WHERE reason = 'bounce' AND created_at >= ?`)
        .bind(weekAgo)
        .first<{ n: number }>()
      const retry = await db.prepare('SELECT COUNT(*) AS n, MIN(created_at) AS oldest FROM mail_retries').first<{ n: number; oldest: string | null }>()
      const paused = await emailPaused(db)
      const sent = sends?.sent ?? 0
      const failed = sends?.failed ?? 0
      const bounces = bounced?.n ?? 0
      const oldest = wholeStored(retry?.oldest)
      const summary = `${sent} sent in group email this week, ${failed} failed, ${plural(bounces, 'address', 'addresses')} bounced.${paused ? ' Newsletter and group email is paused in Site settings.' : ''}`
      if (oldest && nowMs - storedMs(oldest) > RETRY_WARN_HOURS * HOUR) {
        return {
          state: 'warn',
          summary: `${plural(retry?.n ?? 0, 'message is', 'messages are')} still waiting to be sent again. ${summary}`,
          since: oldest,
          fix: ['Messages that fail are tried again by themselves for a while.', 'If the count does not fall by tomorrow, tell the webmaster, who checks the mail service.'],
        }
      }
      if (sent + failed >= BOUNCE_MIN_SENDS && bounces / (sent + failed) > BOUNCE_WARN_SHARE) {
        return {
          state: 'warn',
          summary: `More than ${BOUNCE_WARN_SHARE * 100}% of this week's group email bounced. ${summary}`,
          since: weekAgo,
          fix: ['Hold the next group email until the list is checked.', 'Bounced addresses are already set aside and get no more group email.', 'Look for a batch of old or mistyped addresses added lately.'],
        }
      }
      return { state: 'ok', summary }
    }),

    check('mail_archive', async () => {
      const row = await db
        .prepare(`SELECT MAX(received_at) AS last, SUM(CASE WHEN forward_status = 'failed' AND received_at >= ? THEN 1 ELSE 0 END) AS failed,
                         MIN(CASE WHEN forward_status = 'failed' AND received_at >= ? THEN received_at END) AS first_failed
                  FROM mail_archive`)
        .bind(weekAgo, weekAgo)
        .first<{ last: string | null; failed: number | null; first_failed: string | null }>()
      const last = wholeStored(row?.last)
      if (!last) return { state: 'unknown', summary: 'No letter has been filed yet.' }
      const summary = `Last letter filed ${agoWords(nowMs - storedMs(last))}.`
      const failed = row?.failed ?? 0
      if (failed === 0) return { state: 'ok', summary }
      return {
        state: 'warn',
        summary: `${plural(failed, 'letter was', 'letters were')} filed this week but not passed on. ${summary}`,
        since: wholeStored(row?.first_failed),
        fix: ['Open Mail archive and read the letters marked as not passed on.', 'Each is safe in the archive. Forward by hand any that needs an answer.', TELL_WEBMASTER],
      }
    }),

    check('payments', async () => {
      const notice = await db.prepare('SELECT MAX(received_at) AS last FROM stripe_events').first<{ last: string | null }>()
      const stuck = await stuckCheckouts(db, nowMs)
      const last = wholeStored(notice?.last)
      const summary = last ? `Last notice from the payment company ${agoWords(nowMs - storedMs(last))}.` : 'No notice from the payment company has been recorded yet.'
      // A checkout begun after the last notice arrived, and still unconfirmed, may mean notices have stopped coming.
      if (stuck.count > 0 && stuck.newest && (!last || last < stuck.newest)) {
        return {
          state: 'warn',
          summary: `${plural(stuck.count, 'checkout is', 'checkouts are')} unconfirmed and no notice has come since. ${summary}`,
          since: stuck.oldest,
          fix: ['Open Card payments to check and press Check with Stripe now.', 'If that records a payment, notices from the payment company are not arriving. Tell the webmaster.'],
        }
      }
      return { state: last ? 'ok' : 'unknown', summary }
    }),

    check('sign_in', async () => ({ state: 'unknown', summary: 'Sign-in is run by a separate service and is not checked from this page yet.' })),

    check('us_chess', async () => {
      const row = await db.prepare('SELECT MAX(uscf_checked_at) AS last FROM members').first<{ last: string | null }>()
      const last = wholeStored(row?.last)
      if (!last) return { state: 'unknown', summary: 'No US Chess lookup has been recorded yet.' }
      const age = nowMs - storedMs(last)
      const summary = `Last US Chess lookup ${agoWords(age)}.`
      if (age <= US_CHESS_WARN_DAYS * DAY) return { state: 'ok', summary }
      return {
        state: 'warn',
        summary: `${summary} Saved ratings are shown meanwhile.`,
        since: last,
        fix: ['Open a member and press the rating refresh to try one lookup.', 'If it fails, check that the US Chess site is up.', TELL_WEBMASTER],
      }
    }),
  ])

  const limits: HealthLimitShape[] = []
  if (databaseBytes !== null) limits.push({ id: 'database_bytes', label: 'Database', unit: 'bytes', used: databaseBytes, limit: null })
  try {
    const archive = await db.prepare('SELECT COALESCE(SUM(size), 0) AS bytes FROM mail_archive').first<{ bytes: number }>()
    limits.push({ id: 'mail_archive_bytes', label: 'Mail archive', unit: 'bytes', used: Math.max(0, archive?.bytes ?? 0), limit: null })
  } catch { /* a build without the table lists no measure */ }
  try {
    const today = `${day(nowMs)} 00:00:00`
    const group = await db.prepare(`SELECT COUNT(*) AS n FROM email_campaign_recipients WHERE status = 'sent' AND sent_at >= ?`).bind(today).first<{ n: number }>()
    const alerts = await db.prepare(`SELECT COUNT(*) AS n FROM notifications WHERE status = 'sent' AND sent_at >= ?`).bind(today).first<{ n: number }>()
    limits.push({ id: 'emails_today', label: 'Emails sent today', unit: 'count', used: (group?.n ?? 0) + (alerts?.n ?? 0), limit: null })
  } catch { /* as above */ }

  return { ...overallOf(checks), checks, limits }
}

/** The worst state among the checks, and how many need a look. 'unknown' counts for neither. */
export function overallOf(checks: readonly { state: HealthState }[]): { overall: ControlRoomHealth['overall']; needLook: number } {
  const bad = checks.filter((c) => c.state === 'bad').length
  const warn = checks.filter((c) => c.state === 'warn').length
  return { overall: bad > 0 ? 'bad' : warn > 0 ? 'warn' : 'ok', needLook: bad + warn }
}

/** Card checkouts on tournament entries begun and never confirmed, by the rule of the Card payments to check page. */
async function stuckCheckouts(db: D1Database, nowMs: number): Promise<{ count: number; oldest: string | null; newest: string | null }> {
  const started = 'COALESCE(p.checkout_at, p.created_at)'
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n, MIN(${started}) AS oldest, MAX(${started}) AS newest
       FROM payments p LEFT JOIN registrations r ON r.id = p.reference_id
       WHERE p.type = 'tournament' AND p.status = 'pending' AND p.stripe_session_id IS NOT NULL AND p.amount > 0
         AND ${started} <= ? AND ${started} > ?
         AND (r.id IS NULL OR r.payment_status = 'pending')`,
    )
    .bind(stored(nowMs - STUCK_AFTER_MINUTES * 60_000), stored(nowMs - RECONCILE_WINDOW_DAYS * DAY))
    .first<{ n: number; oldest: string | null; newest: string | null }>()
  return { count: row?.n ?? 0, oldest: wholeStored(row?.oldest), newest: wholeStored(row?.newest) }
}

/** Runs a read and gives `empty` when it cannot be made, so one missing table leaves the rest of the numbers standing. */
async function orEmpty<T>(read: () => Promise<T>, empty: T): Promise<T> {
  try {
    return await read()
  } catch {
    return empty
  }
}

/** The wellness of the association, as numbers. */
export async function loadWellness(db: D1Database, nowMs: number = Date.now()): Promise<ControlRoomWellness> {
  const today = day(nowMs)
  const monthAgo = day(nowMs - 30 * DAY)
  const monthAhead = day(nowMs + 30 * DAY)
  // Twelve whole weeks ending today: the first week starts 83 days back.
  const firstDay = nowMs - (MEMBERSHIP_WEEKS * 7 - 1) * DAY
  const weekOf = (value: string): number => Math.floor((Date.parse(`${value.slice(0, 10)}T00:00:00Z`) - Date.parse(`${day(firstDay)}T00:00:00Z`)) / (7 * DAY))

  const memberships = await orEmpty(async () => {
    const counts = await db
      .prepare(
        `SELECT SUM(CASE WHEN membership_status = 'active' AND (membership_expiry IS NULL OR substr(membership_expiry, 1, 10) >= ?1) THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN membership_status = 'active' AND substr(membership_expiry, 1, 10) >= ?1 AND substr(membership_expiry, 1, 10) <= ?2 THEN 1 ELSE 0 END) AS lapsing
         FROM members`,
      )
      .bind(today, monthAhead)
      .first<{ active: number | null; lapsing: number | null }>()
    const paid = await db
      .prepare(`SELECT substr(created_at, 1, 10) AS d, COUNT(*) AS n FROM payments WHERE type = 'membership' AND status = 'completed' AND created_at >= ? GROUP BY d`)
      .bind(`${day(firstDay)} 00:00:00`)
      .all<{ d: string; n: number }>()
    const lapsed = await db
      .prepare(`SELECT substr(membership_expiry, 1, 10) AS d, COUNT(*) AS n FROM members WHERE membership_expiry IS NOT NULL AND substr(membership_expiry, 1, 10) >= ? AND substr(membership_expiry, 1, 10) < ? GROUP BY d`)
      .bind(day(firstDay), today)
      .all<{ d: string; n: number }>()
    const weeks = Array.from({ length: MEMBERSHIP_WEEKS }, (_, i) => ({ start: day(firstDay + i * 7 * DAY), paid: 0, lapsed: 0 }))
    let paid30 = 0
    let lapsed30 = 0
    for (const r of paid.results) {
      const w = weeks[weekOf(r.d)]
      if (w) w.paid += r.n
      if (r.d >= monthAgo) paid30 += r.n
    }
    for (const r of lapsed.results) {
      const w = weeks[weekOf(r.d)]
      if (w) w.lapsed += r.n
      if (r.d >= monthAgo) lapsed30 += r.n
    }
    // Joins and renewals apart (wellnessView): a join is the first membership payment a person ever completed.
    let apart: { joined30: number; renewed30: number } | Record<string, never> = {}
    if (WELLNESS_VIEW_ON) {
      const joined = await db
        .prepare(
          `SELECT COUNT(*) AS n FROM payments p
           WHERE p.type = 'membership' AND p.status = 'completed' AND p.created_at >= ?
             AND NOT EXISTS (SELECT 1 FROM payments e WHERE e.type = 'membership' AND e.status = 'completed' AND e.member_id = p.member_id AND (e.created_at < p.created_at OR (e.created_at = p.created_at AND e.id < p.id)))`,
        )
        .bind(`${monthAgo} 00:00:00`)
        .first<{ n: number }>()
      const joined30 = Math.min(paid30, joined?.n ?? 0)
      apart = { joined30, renewed30: paid30 - joined30 }
    }
    return { active: counts?.active ?? 0, paid30, ...apart, lapsed30, lapsing30: counts?.lapsing ?? 0, weeks }
  }, { active: 0, paid30: 0, lapsed30: 0, lapsing30: 0, weeks: [] })

  const events = await orEmpty(async () => {
    const found = await db
      .prepare(
        `SELECT t.id, t.name, t.date, t.max_players,
                (SELECT COUNT(*) FROM registrations r WHERE r.tournament_id = t.id AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL) AS entries,
                (SELECT COUNT(*) FROM registrations r WHERE r.tournament_id = t.id AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL AND r.payment_status = 'paid') AS paid
         FROM tournaments t
         WHERE t.is_visible = 1 AND t.status = 'upcoming' AND substr(t.date, 1, 10) >= ?
         ORDER BY t.date ASC, t.id LIMIT ${EVENTS_LISTED}`,
      )
      .bind(today)
      .all<{ id: string; name: string; date: string; max_players: number | null; entries: number; paid: number }>()
    return found.results.map((t) => ({ id: t.id, name: t.name.trim() || 'Event', date: t.date, entries: t.entries, paid: t.paid, capacity: t.max_players !== null && t.max_players >= 0 ? t.max_players : null }))
  }, [])

  const stuckPayments = await orEmpty(async () => {
    const stuck = await stuckCheckouts(db, nowMs)
    return { count: stuck.count, oldestSince: stuck.oldest }
  }, { count: 0, oldestSince: null })

  const failedPayments = WELLNESS_VIEW_ON
    ? await orEmpty(async () => {
        const row = await db
          .prepare(`SELECT COUNT(*) AS n, MAX(created_at) AS latest FROM payments WHERE status = 'failed' AND created_at >= ?`)
          .bind(stored(nowMs - 30 * DAY))
          .first<{ n: number; latest: string | null }>()
        return { count: row?.n ?? 0, latestAt: wholeStored(row?.latest) }
      }, { count: 0, latestAt: null })
    : undefined

  const messages = await orEmpty(async () => {
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS open, SUM(CASE WHEN created_at <= ? THEN 1 ELSE 0 END) AS long, MIN(created_at) AS oldest
         FROM support_tickets WHERE status IN ('open', 'in_progress')`,
      )
      .bind(stored(nowMs - MESSAGE_LONG_DAYS * DAY))
      .first<{ open: number; long: number | null; oldest: string | null }>()
    return { open: row?.open ?? 0, waitingLong: row?.long ?? 0, oldestSince: wholeStored(row?.oldest) }
  }, { open: 0, waitingLong: 0, oldestSince: null })

  const stale = await orEmpty(async () => {
    const clubs = await db
      .prepare('SELECT COUNT(*) AS n FROM clubs WHERE COALESCE(last_confirmed_at, created_at) < ?')
      .bind(stored(nowMs - CLUB_STALE_DAYS * DAY))
      .first<{ n: number }>()
    const past = await db
      .prepare(`SELECT COUNT(*) AS n FROM tournaments WHERE is_visible = 1 AND status = 'upcoming' AND substr(COALESCE(end_date, date), 1, 10) < ?`)
      .bind(today)
      .first<{ n: number }>()
    return { clubs: clubs?.n ?? 0, events: past?.n ?? 0 }
  }, { clubs: 0, events: 0 })

  return { memberships, events, stuckPayments, ...(failedPayments ? { failedPayments } : {}), messages, stale }
}

/**
 * The pauses as they stand: the pause of email, and the control room's own once they are on this site. `holders` is
 * who holds admin, read by the caller for an LCA admin (./adminHolders.ts); without it the answer names no person.
 */
export async function loadControls(db: D1Database, holders: AdminHolderShape[] | null = null): Promise<ControlRoomControls> {
  const settings = await readSiteSettings(db)
  const own = PAUSES_ON ? await readPauseWords(db) : null
  const names = ['emailPaused' as const, ...(PAUSES_ON ? PAUSE_SETTINGS : [])]
  const scheduled = SCHEDULED_CHANGES_ON
    ? SETTING_NAMES.flatMap((name) => {
        const change = settings.waiting?.[name]
        const sendAt = change ? toSendAt(change.ms) : null
        const when = sendAt ? sendAtWords(sendAt)?.when : null
        return change && when ? [{ name, label: SETTING_WORDS[name].label, to: valueWords(change.value), at: stored(change.ms), when }] : []
      }).sort((a, b) => a.at.localeCompare(b.at))
    : []
  // What can be scheduled: every setting this site lists, and the pauses once they are on it.
  const schedulable = SCHEDULED_CHANGES_ON
    ? SETTING_NAMES.filter((name) => PAUSES_ON || !isPause(name)).map((name) => ({ name, label: SETTING_WORDS[name].label, values: schedulableValues(name).map((value) => ({ value, words: valueWords(value) })) }))
    : []
  return {
    scheduled,
    schedulable,
    jobs: JOB_RUNS_ON ? RUNNABLE_JOBS.map((j) => ({ ...j })) : [],
    holders,
    pauses: names.map((name) => ({
      name,
      label: SETTING_WORDS[name].label,
      help: SETTING_WORDS[name].help,
      visitorWords: name === 'emailPaused' ? null : own?.[name] || PAUSE_VISITOR_WORDS[name],
      ownWords: name !== 'emailPaused' && !!own?.[name],
      paused: switchOn(name, true, settings.stored[name]),
      changedAt: wholeStored(settings.changed[name]?.at),
    })),
  }
}
