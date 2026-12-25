// workers/daily-emails/src/index.ts
//
// The site scheduled-jobs Worker. Two crons, dispatched below:
//
//   0 12 * * *   daily tournament emails, then the clubs' 14 days
//   */5 * * * *  the scheduled newsletter, then the scheduled letters to
//                chosen people, then the campaign sweep, then the rest of
//                each "Email all entrants" send, then the round-ready emails
//                (two phases, behind roundAlerts), then the clubs' monthly
//                check on the first Monday of the month
//
// The name is historical — it predates the sweep, and see the note in
// wrangler.toml for why renaming it would be worse than living with it.
//
// The daily half was migrated out of functions/cron/ (Pages Functions never
// run scheduled handlers — that logic had never executed in production).
// Changes made in that migration:
//  - sendEmail → trySendEmail: one bad address no longer aborts the loop.
//  - Sent-flags are only written when the send actually succeeded, so a
//    failed send retries on the next daily run instead of being lost.
//  - Each phase is isolated: a D1 error in one phase logs and moves on
//    rather than killing the remaining phases.
// The queries themselves are ported unchanged.
//
// Under the mail engine's rules (engineRulesOn() in
// functions/utils/mail/rules.ts, on since the newsletter was switched on and
// whenever Amazon SES sends) the daily run changes in three ways. Its reminder phases run before the
// rating lookups, so on the free plan the invocation's 50 outside calls go
// to mail first. Each phase reads one do-not-send gate over all its rows
// before its loop, and claims each row before its send with today's mark
// made conditional, sending only when the claim took: two runs over the
// same rows send each reminder once, and a run cut between a send and its
// mark can never send that reminder again. And on the free plan the run
// claims at most 25 reminder rows and gives the rating lookups what is
// left of 45 outside calls (dailyBudget in functions/utils/mail/plan.ts).
// A claim is given back only when the send's outcome is 'later', which also
// ends that phase; a 'never' (an address on the do-not-send list, a walk-in
// placeholder, an answer that may have come after the service took the
// message) keeps its mark and is not tried again.
//
// Only the registration-open query reads a row again on a later day. The
// week-before query names the day a week ahead and the attendee query the
// day each reminder falls on, so a row of theirs that the cap leaves
// unclaimed, or that a 'later' gives back, is not read again after its
// day; that holds with the rules off too, for a send that failed. So under
// the rules the attendee reminders and the week-before reminder run first
// and the registration-open reminders last, and the cap falls first on the
// rows that can wait. A 'later' among the attendee and week-before
// reminders is sent again in the same run, with the claim held, three
// sends at most, one second and then two seconds after the send before it,
// and from the run's first such 'later' each claim waits half a second;
// the second and third sends come out of the outside calls the rating
// lookups would have had. What a run still leaves of those rows is not
// sent, and the run logs how many rows of each such phase it left, naming
// no address: on the free plan a day with more than 25 of them together
// sends 25, and a reminder still answered later after its three sends ends
// its phase with the rows after it, as REDESIGN_STATUS.md records. With the
// rules off the run is today's, in today's order, marked only after a send
// that worked.
//
// Two club jobs run here too (WS09 steps 15 and 29), each in a phase of its
// own and each a no-op while CLUB_KEEPERS_ON is unset. The monthly check runs
// in the five-minute run, after the newsletter's phases: a date and hour test
// first, so every run but those of a first Monday from 8:00 AM Central ends
// before any query, and none in a run where a held letter was due, so it never
// takes from that run's budget. The 14 days run in the daily run: under the
// rules after the reminders and before the rating lookups, and with the rules
// off last. Under the rules on a plan with a cap they run only while
// CLOCK_ROOM outside calls are left after the reminders, and their emails
// come out of the lookups' share.
//
// On the free plan the daily run's queries are not capped once the 14 days
// have work: their read is one query when nothing is due, and a handful for
// each suggestion due. Past 50 queries a later claim of the clock or the
// lookups fails, and both are picked up by the next daily run; never a
// reminder, which runs first. But a claim the clock took near the limit whose
// send then fails may stay claimed (its CLOCK_CLAIM_KEPT_LOG line), and that
// suggestion is then not passed on. The account is on the paid plan, where
// none of this binds.
//
// Both jobs claim before they send, so a second run on the same day sends
// nothing twice. An admin's "Send overdue suggestions on" takes the clock's
// same claims, and an admin's "Send this month's check now" while the check
// is due marks each person it sends to, so the timed runs skip them; a press
// on any other day is a copy by hand and stops no timed send.
//
// Each five-minute run starts with the kept mail (functions/utils/mail/kept.ts):
// mail set off by a person's action that the service turned away for a
// passing reason, sent again after a wait that grows, five sends at most.
// An attendee or week-before reminder still turned away after its tries in
// the daily run is kept there too, its claim held, so its day does not pass
// it by, and so is each row of its phase after it, kept unsent; with the rules off such a reminder goes through sendKept and is
// marked whatever came of it.
//
// The scanner (WS15) has two phases here, each isolated like the others: the
// daily run's scanner retention (functions/utils/scan/retention.ts), which
// deletes each scan's photos 30 days after the scan, removes sheets that
// could not be read after 30 days and clears day counts older than 30 days,
// recorded as daily:scanner_retention only on a day with something due; and,
// in the five-minute run, the
// sweep of reading jobs still reading 10 minutes after they started, marked
// failed with their scans handed back, recorded only by a run that found one.
//
// The morning email about Needs attention (functions/utils/admin/queueNotice.ts) runs in the five-minute run, last, and only in the
// runs from 12:10 to 13:10 UTC (a time test before any query, so every other run ends before it reads anything), never in a run where
// a held letter was due. It is not in the daily run: on a plan with a cap the daily run's queries are spoken for by its reminders and
// lookups, and the email's reads of the queue would take from them. When the queue holds anything it goes to every LCA admin, and to
// whoever an LCA admin added on the Needs attention page; it lists counts by source and the oldest few items, holds no address and no
// member's words, does not go while email is paused, and goes once a day: the day is claimed before the first send, so the runs that
// follow it in the hour find the day taken, and a run in which not one email was taken gives the day back for the next.


import {
  trySendEmail,
  registrationOpenReminderEmail,
  weekBeforeReminderEmail,
  attendeeReminderEmail,
  type EmailMessage,
} from '../../../functions/utils/email'
import { deliverLogged, keepForLater, notSentReason, recordNotSent, runKeptMail, sendKept } from '../../../functions/utils/mail/kept'
import { classify } from '../../../functions/utils/mail/outcome'
import { recordRun } from '../../../functions/utils/admin/automations'
import { noticeDue, runNeedsAttentionNotice } from '../../../functions/utils/admin/queueNotice'
import { sweepPendingCampaigns } from '../../../functions/utils/admin/campaigns'
import { CAMPAIGN_LATER_JOB, campaignDue, sendDueCampaigns } from '../../../functions/utils/admin/campaignLater'
import { openLoopGate } from '../../../functions/utils/mail/gate'
import { finishEntrantSends } from '../../../functions/utils/mail/entrantSends'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../../domain/mail/lists'
import { laterJobOf, laterRunsFor, letterDue, sendDueLetter } from '../../../functions/utils/mail/later'
import { dailyBudget } from '../../../functions/utils/mail/plan'
import { engineRulesOn } from '../../../functions/utils/mail/rules'
import { resolveSiteUrl } from '../../../functions/utils/site'
import { expireLapsedMemberships } from '../../../functions/utils/membership/membershipExpiry'
import { snapshotMemberRatings } from '../../../functions/utils/membership/ratingSnapshots'
import { hasPassed } from '../../../functions/utils/time'
import { runMonthlyCheck } from '../../../functions/utils/clubs/monthlyCheck'
import { MAX_SENDS as CLOCK_SENDS, runReportClock } from '../../../functions/utils/clubs/reportClock'
import { isCheckDue } from '../../../domain/clubs/monthlyCheck'
import { CLUB_KEEPERS_ON } from '../../../functions/utils/clubs/pages'
import { expireStaleAlerts, notificationCleanupDue, purgeOldNotifications, roundAlertsWaiting, sendRoundAlerts } from '../../../functions/utils/live/roundAlerts'
import { anyStuckJob, retentionDue, runScanRetention, runStuckSweep, SCAN_RETENTION_JOB, SCAN_SWEEP_JOB } from '../../../functions/utils/scan/retention'

interface Env {
  DB: D1Database
  RESEND_API_KEY: string
  FROM_EMAIL?: string
  SITE_URL?: string
  /**
   * The key the links in list mail are signed with, the same as the site's, and only while it is being changed the key
   * before it: secrets set on this worker before the newsletter is switched on. Without the key the sweep sends no
   * list campaign and its history says the key is missing (functions/utils/admin/campaigns.ts).
   */
  MAIL_LINK_SECRET?: string
  MAIL_LINK_SECRET_PREVIOUS?: string
  /**
   * Amazon SES's sending key, the same as the site's production keys: secrets set on this worker before the cutover
   * to Amazon SES. Without them a message handed to Amazon SES makes no request and is answered as a missing key, which
   * ends a campaign's run with its rows back untried.
   */
  SES_ACCESS_KEY_ID?: string
  SES_SECRET_ACCESS_KEY?: string
  /** The key the monthly check's Still accurate links are signed with, the same as the site's. Without it the check sends nothing. */
  SIGNING_SECRET?: string
  /** The scoresheet photos (WS15), production's bucket. Without it the retention phase deletes no photo and says so. */
  SCANS?: R2Bucket
}

async function phase(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn()
  } catch (err) {
    console.error(`daily-emails phase "${name}" failed:`, err instanceof Error ? err.message : err)
  }
}

/** The cron expression, verbatim from wrangler.toml, that runs the sweep. */
const SWEEP_CRON = '*/5 * * * *'

/**
 * Picks up mass-email campaigns that were left half-sent.
 *
 * A campaign is sent by the admin request that created it, in waitUntil —
 * durable enough most of the time, and not durable at all when the isolate
 * is evicted mid-send. Without this the leftover recipients simply never
 * receive anything and the campaign shows "sending" forever. Claiming makes
 * it safe to run while the original send is still going.
 */
async function sweepCampaigns(env: Env): Promise<void> {
  const result = await sweepPendingCampaigns(env)
  // Silent when there was nothing to do, which is almost every run.
  if (result.campaignsTouched > 0) {
    console.log(
      `campaign sweep: ${result.sent} sent, ${result.failed} failed across ${result.campaignsTouched} campaign(s)`,
    )
  }
}

/**
 * Finishes the "Email all entrants" sends a request could not finish in its time
 * (functions/utils/mail/entrantSends.ts): paced, a row claimed before its send, so
 * nothing goes twice. Silent when there was nothing to do.
 */
async function entrantSends(env: Env): Promise<void> {
  const result = await finishEntrantSends(env)
  if (result.sends > 0) {
    console.log(`entrant sends: ${result.sent} sent, ${result.failed} not sent, ${result.left} still to go across ${result.sends} send(s)`)
  }
}

/**
 * Sending the newsletter later (ws16-sending-next.md, rule 26): the newsletter whose time has come, held or marked for
 * sending by functions/utils/mail/later.ts, before the sweep, so the sweep in the same run starts the sending. A cheap
 * read first: with nothing due the phase returns at once and writes nothing, not even its run record, so only a run
 * that found a letter due is recorded (agreed with the clubs stream on Sunday, November 15, 2026). Since WS16 part 3,
 * change A, the same for each list the phase serves whose switch is on (laterRunsFor), each under its own job and in a
 * phase of its own, so one list's failure or hold never stops the other's. Answers whether a letter was due, so the
 * monthly check stays out of that run.
 */
async function scheduledLetter(env: Env, listId: string, name: string): Promise<boolean> {
  if (!laterRunsFor(listId) || !(await letterDue(env.DB, listId))) return false
  const report = await recordRun(env.DB, laterJobOf(listId), () => sendDueLetter(env, listId))
  // One plain line, naming no person and no address.
  console.log(`${name}: ${report.detail ?? report.outcome}`)
  return true
}

/**
 * A letter to chosen people sent later (Group email, migration 0090): each one whose time has come, held with the
 * reason in words or made a send that is 'sending', by functions/utils/admin/campaignLater.ts. It sends none of it: the
 * campaign sweep, the next phase, always runs after it in this same run, its own phase even when this one throws, and
 * sends it within the sweep's budget. A cheap read first, so a run with nothing due writes nothing, not even its run
 * record. Answers whether one was due, so the monthly check stays out of that run.
 */
async function scheduledCampaigns(env: Env): Promise<boolean> {
  if (!(await campaignDue(env.DB))) return false
  const report = await recordRun(env.DB, CAMPAIGN_LATER_JOB, () => sendDueCampaigns(env))
  // One plain line, naming no person and no address.
  console.log(`scheduled group email: ${report.detail ?? report.outcome}`)
  return true
}

/**
 * The one log line of a due check while this worker has no signing key long enough; it names no key and no value. It
 * is written once a day: only in the run that falls in the window's first five minutes, 8:00 to 8:04 AM Central.
 */
const CHECK_NO_KEY_LOG = 'club monthly check: due, but no signing key long enough is set on this worker; nothing was sent'

/** The one log line of a daily run whose reminders left the 14 days less than their bound; it names no one. */
const CLOCK_WAITS_LOG = 'club report clock: the reminders left less than its share of outside calls; it runs at the next daily run'

/** The run record names of the two round-email phases, as the admin's automations list shows them. */
export const ROUND_ALERT_EXPIRY_JOB = 'five_minute:round_alert_expiry'
export const ROUND_ALERTS_JOB = 'five_minute:round_alerts'
export const NOTIFICATION_CLEANUP_JOB = 'five_minute:notification_cleanup'

/**
 * The round-ready emails (WS07), two phases of their own so one failing never stops the other: the expiry of the
 * queued emails too old to be of use, then the send of what is queued, quiet hours holding a row for morning
 * (functions/utils/live/roundAlerts.ts). With the switch off, or nothing queued, a phase reads once and writes no run
 * record; with the switch on and the tables not yet there, the run says so and is recorded as ok.
 */
async function roundAlertExpiry(env: Env): Promise<void> {
  if (!(await roundAlertsWaiting(env.DB))) return
  const report = await recordRun(env.DB, ROUND_ALERT_EXPIRY_JOB, () => expireStaleAlerts(env.DB))
  console.log(`round alert expiry: ${report.detail ?? report.outcome}`)
}

/** Once a day (the first run of 3 AM Central), deletes the outbox rows older than 60 days. Runs whatever the switch says: old rows are old. */
async function notificationCleanup(env: Env, at: Date): Promise<void> {
  if (!notificationCleanupDue(at.getTime())) return
  const report = await recordRun(env.DB, NOTIFICATION_CLEANUP_JOB, () => purgeOldNotifications(env.DB))
  console.log(`notification cleanup: ${report.detail ?? report.outcome}`)
}

async function roundAlerts(env: Env): Promise<void> {
  if (!(await roundAlertsWaiting(env.DB))) return
  const report = await recordRun(env.DB, ROUND_ALERTS_JOB, () => sendRoundAlerts(env))
  // One plain line, naming no person and no address.
  console.log(`round alerts: ${report.detail ?? report.outcome}`)
}

/**
 * Mail set off by a person's action that the service turned away for a passing reason, sent again after its wait
 * (functions/utils/mail/kept.ts). Silent when there was nothing to do.
 */
async function keptMail(env: Env): Promise<void> {
  const report = await runKeptMail(env)
  if (report.sent + report.kept + report.failed > 0) {
    console.log(`kept mail: ${report.sent} sent, ${report.kept} kept for another try, ${report.failed} not sent`)
  }
}

/**
 * The monthly check's timed send (functions/utils/clubs/monthlyCheck.ts): the date and hour test first, before any
 * query, then at most TIMED_SENDS people a run, each claimed in club_check_marks before the send.
 */
async function monthlyCheck(env: Env, now: Date): Promise<void> {
  if (!isCheckDue(now)) return
  const answer = await runMonthlyCheck(env, now, false)
  // The window's first run: due now, and not five minutes ago.
  if (answer.stopped === 'key_missing' && !isCheckDue(now.getTime() - 5 * 60 * 1000)) console.warn(CHECK_NO_KEY_LOG)
  else if (answer.stopped === null) console.log(`club monthly check: ${answer.sent} sent, ${answer.notSent} not sent, ${answer.notReached} left`)
}

/** The 14 days (functions/utils/clubs/reportClock.ts). Answers the emails it tried, each one outside call. */
async function reportClock(env: Env, now: Date): Promise<number> {
  const answer = await runReportClock(env, now)
  if (answer.stopped === null) console.log(`club report clock: ${answer.passedOn} passed on, ${answer.sent} sent, ${answer.notSent} not sent`)
  return answer.sent + answer.notSent
}

/**
 * One reminder a phase found due: its address, its email, and its row's three statements. Today's mark is written
 * after a send that worked; under the rules the claim, the same mark made conditional, is written before the send,
 * and the release gives the claim back.
 */
interface DueReminder {
  to: string
  message: () => Omit<EmailMessage, 'to'>
  mark: () => D1PreparedStatement
  claim: () => D1PreparedStatement
  release: () => D1PreparedStatement
}

interface ReminderTournament {
  tournament_id: string; name: string; date: string; end_date: string | null
  location: string; venue: string | null
}

const eventOf = (siteUrl: string, row: ReminderTournament) => ({
  name: row.name,
  date: row.date,
  endDate: row.end_date,
  location: row.location,
  venue: row.venue,
  url: `${siteUrl}/tournaments/${row.tournament_id}`,
})

// 2. The registration-open reminders due: subscribers to an event whose registration is now open.
async function dueRegistrationOpen(env: Env, siteUrl: string): Promise<DueReminder[]> {
  const newlyOpenedReminders = await env.DB.prepare(
    // The member's address as it is now, not the copy taken when they asked (an address since changed may be someone else's).
    `SELECT tr.id, COALESCE(NULLIF(TRIM(m.email), ''), tr.email) AS email, tr.member_id,
            t.id as tournament_id, t.name, t.date, t.end_date, t.location, t.venue,
            m.full_name
     FROM tournament_reminders tr
     JOIN tournaments t ON tr.tournament_id = t.id
     JOIN members m ON tr.member_id = m.id
     WHERE t.registration_status = 'open'
       AND t.cancelled_at IS NULL
       AND tr.sent_registration_open = 0
       AND tr.registration_opened_notified_at IS NULL`,
  ).all<ReminderTournament & { id: string; email: string; member_id: string; full_name: string }>()

  return newlyOpenedReminders.results.map((row) => ({
    to: row.email,
    message: () => registrationOpenReminderEmail({ siteUrl, memberName: row.full_name, tournament: eventOf(siteUrl, row) }),
    mark: () => env.DB.prepare('UPDATE tournament_reminders SET sent_registration_open = 1 WHERE id = ?').bind(row.id),
    // Both marks, as the notice sent when registration opens writes them, so neither sends it again.
    claim: () => env.DB.prepare(
      `UPDATE tournament_reminders SET sent_registration_open = 1, registration_opened_notified_at = datetime('now')
        WHERE id = ? AND sent_registration_open = 0`,
    ).bind(row.id),
    release: () => env.DB.prepare(
      'UPDATE tournament_reminders SET sent_registration_open = 0, registration_opened_notified_at = NULL WHERE id = ?',
    ).bind(row.id),
  }))
}

// 3. The week-before opt-in reminders due (7 days away, not yet registered).
async function dueWeekBefore(env: Env, siteUrl: string, today: Date): Promise<DueReminder[]> {
  const sevenDaysFromNow = new Date(today)
  sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7)
  const sevenDaysStr = sevenDaysFromNow.toISOString().split('T')[0]

  const weekBeforeReminders = await env.DB.prepare(
    // The member's address as it is now, not the copy taken when they asked (an address since changed may be someone else's).
    `SELECT tr.id, COALESCE(NULLIF(TRIM(m.email), ''), tr.email) AS email, tr.member_id,
            t.id as tournament_id, t.name, t.date, t.end_date, t.location, t.venue,
            m.full_name
     FROM tournament_reminders tr
     JOIN tournaments t ON tr.tournament_id = t.id
     JOIN members m ON tr.member_id = m.id
     WHERE date(t.date) = ?
       AND t.cancelled_at IS NULL
       AND tr.sent_week_before = 0
       AND NOT EXISTS (
         SELECT 1 FROM registrations r
         WHERE r.tournament_id = t.id AND r.member_id = tr.member_id
       )`,
  ).bind(sevenDaysStr).all<ReminderTournament & { id: string; email: string; member_id: string; full_name: string }>()

  return weekBeforeReminders.results.map((row) => ({
    to: row.email,
    message: () => weekBeforeReminderEmail({ siteUrl, memberName: row.full_name, tournament: eventOf(siteUrl, row) }),
    mark: () => env.DB.prepare('UPDATE tournament_reminders SET sent_week_before = 1 WHERE id = ?').bind(row.id),
    claim: () => env.DB.prepare('UPDATE tournament_reminders SET sent_week_before = 1 WHERE id = ? AND sent_week_before = 0').bind(row.id),
    release: () => env.DB.prepare('UPDATE tournament_reminders SET sent_week_before = 0 WHERE id = ?').bind(row.id),
  }))
}

// 4 & 5. The attendee reminders due (reminder 1 and 2).
async function dueAttendee(env: Env, siteUrl: string, todayStr: string, reminderNum: 1 | 2): Promise<DueReminder[]> {
  const daysCol = `reminder_${reminderNum}_days_before`
  const enabledCol = `reminder_${reminderNum}_enabled`

  const attendees = await env.DB.prepare(
    `SELECT r.member_id, r.tournament_id, r.section,
            t.name, t.date, t.end_date, t.location, t.venue,
            t.${daysCol} as days_before,
            m.email, m.full_name
     FROM registrations r
     JOIN tournaments t ON r.tournament_id = t.id
     JOIN members m ON r.member_id = m.id
     WHERE t.${enabledCol} = 1
       AND t.cancelled_at IS NULL
       AND r.withdrawn_at IS NULL
       AND r.payment_status = 'paid'
       AND m.email NOT LIKE '%@walkin.lca.invalid'
       AND date(t.date, '-' || t.${daysCol} || ' days') = ?
       AND NOT EXISTS (
         SELECT 1 FROM tournament_attendee_reminders tar
         WHERE tar.tournament_id = r.tournament_id
           AND tar.member_id = r.member_id
           AND tar.reminder_number = ?
       )`,
  ).bind(todayStr, reminderNum).all<ReminderTournament & {
    member_id: string; section: string; days_before: number; email: string; full_name: string
  }>()

  return attendees.results.map((row) => {
    const remId = `ar-${row.tournament_id}-${row.member_id}-${reminderNum}`
    // INSERT OR IGNORE, as today: the row's existence is the mark, so the insert is its own claim.
    const insert = () => env.DB.prepare(
      `INSERT OR IGNORE INTO tournament_attendee_reminders
       (id, tournament_id, member_id, reminder_number)
       VALUES (?, ?, ?, ?)`,
    ).bind(remId, row.tournament_id, row.member_id, reminderNum)
    return {
      to: row.email,
      message: () => attendeeReminderEmail({
        siteUrl,
        memberName: row.full_name,
        section: row.section,
        daysUntil: row.days_before,
        tournament: eventOf(siteUrl, row),
      }),
      mark: insert,
      claim: insert,
      release: () => env.DB.prepare('DELETE FROM tournament_attendee_reminders WHERE id = ?').bind(remId),
    }
  })
}

/**
 * Today's loop: each reminder sent, and marked only after a send that worked. In a phase whose query names one day
 * (`oneDay`), no later run reads the row, so the reminder goes through sendKept instead and is marked whatever came of
 * it: sent, kept for the five-minute run to send again, or written down in the activity log as not sent.
 */
async function sendAsToday(env: Env, due: DueReminder[], oneDay = false): Promise<void> {
  for (const reminder of due) {
    const message = { ...reminder.message(), to: reminder.to }
    if (oneDay) {
      await sendKept(env, 'reminder', message)
      await reminder.mark().run()
      continue
    }
    const ok = await trySendEmail(env, message)
    if (!ok) continue // retry on the next run; don't burn the flag
    await reminder.mark().run()
  }
}

/** Under the rules, the most sends one reminder row of a phase that names one day takes in a run: the first and two more. */
const LATER_TRIES = 3

/**
 * The outside calls the 14 days need left before they run under a cap. Their bound is MAX_SENDS emails, but a run's
 * first suggestion is always sent whole, so its people can pass it: 15 covers a first suggestion of up to 15 people
 * inside the 45, and the 5 the plan keeps in hand cover one of up to 20.
 */
const CLOCK_ROOM = Math.max(CLOCK_SENDS, 15)

/** The wait before such a row's next send after a 'later', times the sends made for it: one second, then two. */
const LATER_WAIT_MS = 1000

/** The wait before each claim once a send of the run has been answered 'later', so the run sends more slowly. */
const SLOWED_GAP_MS = 500

/** A real wait; the tests take its time out through a spy on setTimeout. */
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * The daily run's reminders under the rules: the rows it may still claim on this plan, the sends it has tried, first
 * and repeated, each one outside call, which the rating lookups take what is left of, and whether a send of the run has
 * been answered 'later'.
 */
class ReminderBudget {
  private readonly cap = dailyBudget()
  private claimed = 0
  private tried = 0
  /** Set by the run's first 'later' that a row is sent again for: from then on each claim waits SLOWED_GAP_MS. */
  slowed = false

  /** True once the run has claimed every row it may or tried every send it may; of the rows past it, only registration-open rows wait. */
  get spent(): boolean {
    return (this.cap.reminders !== null && this.claimed >= this.cap.reminders)
      || (this.cap.outsideCalls !== null && this.tried >= this.cap.outsideCalls)
  }

  /** Counts one claim and its first send, which is one outside call. */
  take(): void {
    this.claimed++
    this.tried++
  }

  /** Counts one more send for the row in hand, or answers false when the plan has no outside call left for it. */
  again(): boolean {
    if (this.cap.outsideCalls !== null && this.tried >= this.cap.outsideCalls) return false
    this.tried++
    return true
  }

  /** Whether the 14 days may run: always on a plan with no cap, else only while CLOCK_ROOM outside calls are left. */
  clockFits(): boolean {
    return this.cap.outsideCalls === null || this.cap.outsideCalls - this.tried >= CLOCK_ROOM
  }

  /** Counts the outside calls the 14 days made, so the rating lookups take what is left after them. */
  spend(calls: number): void {
    this.tried += calls
  }

  /** The rating lookups' limit: what is left of the run's outside calls after its sends, or none on a plan with no cap. */
  ratingLimit(): number | undefined {
    return this.cap.outsideCalls === null ? undefined : Math.max(0, this.cap.outsideCalls - this.tried)
  }
}

/**
 * One phase's loop under the rules: one gate over all its rows, each row claimed before its send. In a phase whose
 * query names one day (`oneDay`: the attendee reminders and the week-before reminder), a 'later' is sent again with the
 * claim held, three sends at most, since no later day reads the row; still 'later' after that, the reminder is kept,
 * claim and all, for the five-minute run to send again (functions/utils/mail/kept.ts), and so is each row after it,
 * claimed and kept unsent, and the phase ends. Were it not
 * kept, the claim goes back, as in the registration-open phase at its first 'later'. A 'never' keeps its claim and is
 * written down in the activity log as not sent, unless it is a verdict on the address. Such a phase runs even when the budget is
 * spent, reading no gate and making no claim, so that the rows it leaves are counted in the log, which names no address.
 */
async function sendClaimed(env: Env, name: string, due: DueReminder[], budget: ReminderBudget, oneDay: boolean): Promise<void> {
  let left = due.length
  try {
    if (due.length === 0 || budget.spent) return
    const gate = await openLoopGate(env.DB, due.map((reminder) => reminder.to))
    for (const [index, reminder] of due.entries()) {
      if (budget.spent) return
      // Before the claim, so that no claim is held across the gap.
      if (budget.slowed) await wait(SLOWED_GAP_MS)
      budget.take()
      const claim = await reminder.claim().run()
      // Another run has the row: it sends the reminder, so this one does not.
      if (claim.meta.changes !== 1) {
        left--
        continue
      }
      const message = { ...reminder.message(), to: reminder.to }
      let result = await deliverLogged(env, message, gate)
      let outcome = classify(result)
      let sends = 1
      for (; oneDay && outcome === 'later' && sends < LATER_TRIES && budget.again(); sends++) {
        budget.slowed = true
        await wait(LATER_WAIT_MS * sends)
        result = await deliverLogged(env, message, gate)
        outcome = classify(result)
      }
      // No later day reads the row: the reminder is kept, with its claim, for the five-minute run to send again.
      if (outcome === 'later' && oneDay && (await keepForLater(env, 'reminder', message, sends))) {
        left--
        // The service is pushing back, and no later day reads these rows: each one after it is claimed and kept unsent.
        for (const rest of due.slice(index + 1)) {
          const taken = await rest.claim().run()
          if (taken.meta.changes !== 1) left--
          else if (await keepForLater(env, 'reminder', { ...rest.message(), to: rest.to }, 0)) left--
          else await rest.release().run()
        }
        return
      }
      if (outcome === 'later') {
        // Proved not taken: the claim goes back and the phase stops here. A later run reads a registration-open row
        // again; the rows of the other phases are read again only by another run on the same day (see the header).
        await reminder.release().run()
        return
      }
      // A final failure keeps its claim, as before, and is written down where an LCA admin can see it.
      if (!result.ok) await recordNotSent(env.DB, 'reminder', message, notSentReason(result), sends)
      left--
    }
  } finally {
    if (oneDay && left > 0) console.warn(`daily-emails: ${left} row(s) of "${name}" not sent today`)
  }
}

/**
 * Records each member's US Chess rating: at most `limit` lookups when one is given, and with `stampUnanswered` a
 * checked time for an ID whose lookup finds nothing, which the run asks for under the rules.
 */
async function ratingSnapshots(env: Env, opts: { limit?: number; stampUnanswered?: boolean } = {}): Promise<void> {
  const { checked, changed, unreachable } = await snapshotMemberRatings(env.DB, opts)
  // Quiet on a normal night: ratings move a few times a year each.
  if (changed > 0 || unreachable > 0) {
    console.log(
      `rating snapshots: ${changed} change(s) across ${checked} member(s)` +
      (unreachable > 0 ? `, ${unreachable} unreachable` : ''),
    )
  }
}

export default {
  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    if (controller.cron === SWEEP_CRON) {
      // The run's own time of day, the one the schedule gave it: the notification cleanup and the Needs attention email
      // are chosen by it, so a run that starts late still does its hour's work.
      const at = new Date(controller.scheduledTime ?? Date.now())
      // First, so that mail a person is waiting for is not held behind a newsletter's sending.
      await phase('kept mail', () => keptMail(env))
      let letterDueNow = false
      await phase('scheduled newsletter', async () => {
        if (await scheduledLetter(env, NEWSLETTER_LIST_ID, 'scheduled newsletter')) letterDueNow = true
      })
      await phase('scheduled tournament announcement', async () => {
        if (await scheduledLetter(env, TOURNAMENTS_LIST_ID, 'scheduled tournament announcement')) letterDueNow = true
      })
      await phase('scheduled group email', async () => {
        if (await scheduledCampaigns(env)) letterDueNow = true
      })
      await phase('campaign sweep', () => sweepCampaigns(env))
      await phase('entrant sends', () => entrantSends(env))
      // A cheap read first: a run with no reading job stalled writes nothing, not even its run record.
      await phase('scanner stuck jobs', async () => {
        if (!(await anyStuckJob(env.DB))) return
        const report = await recordRun(env.DB, SCAN_SWEEP_JOB, () => runStuckSweep(env.DB))
        console.log(`scanner stuck jobs: ${report.detail ?? report.outcome}`)
      })
      await phase('round alert expiry', () => roundAlertExpiry(env))
      await phase('round alerts', () => roundAlerts(env))
      await phase('notification cleanup', () => notificationCleanup(env, at))
      // After the newsletter's phases, and not in a run where a letter was due: the next run, five minutes on, has it.
      if (!letterDueNow) await phase('club monthly check', () => monthlyCheck(env, new Date()))
      // Last: a run outside the hour after 12:10 UTC ends here, before any query.
      if (!letterDueNow && noticeDue(at)) {
        await phase('needs attention email', async () => {
          const done = await runNeedsAttentionNotice(env, at)
          console.log(`needs attention email: ${done.stopped ?? `${done.sent} sent, ${done.notSent} not sent`} (${done.waiting} waiting)`)
        })
      }
      return
    }

    // No request to derive an origin from out here, so this is config or the
    // built-in default — never a deployment URL that happened to be in scope.
    const SITE_URL = resolveSiteUrl(env)

    const today = new Date()
    const todayStr = today.toISOString().split('T')[0]

    // 1. Auto-open tournaments where registration_opens_at <= today
    await phase('auto-open', async () => {
      await env.DB.prepare(
        `UPDATE tournaments
         SET registration_status = 'open'
         WHERE registration_status = 'draft'
           AND registration_opens_at IS NOT NULL
           AND registration_opens_at <= ?`,
      ).bind(todayStr).run()
    })

    // 1b. Auto-close registrations past their closing datetime
    // Close times are Central wall-clock values, so compare as instants in
    // code rather than as strings in SQL (utils/time).
    await phase('auto-close', async () => {
      const { results } = await env.DB.prepare(
        `SELECT id, registration_closes_at FROM tournaments
          WHERE registration_closes_at IS NOT NULL AND registration_status = 'open'`,
      ).all<{ id: string; registration_closes_at: string }>()
      for (const t of results ?? []) {
        if (!hasPassed(t.registration_closes_at)) continue
        await env.DB.prepare(`UPDATE tournaments SET registration_status = 'closed' WHERE id = ?`).bind(t.id).run()
      }
    })

    // 1c. Lapse memberships whose paid term has ended. Semantics and the
    //     reasoning behind them live in functions/utils/membership/membershipExpiry.ts,
    //     where they can be tested — this Worker has no harness of its own.
    await phase('membership expiry', async () => {
      const { lapsed } = await expireLapsedMemberships(env.DB, todayStr)
      // Silent on the usual day, when nobody lapsed.
      if (lapsed > 0) console.log(`membership expiry: ${lapsed} membership(s) lapsed`)
    })

    // The scanner's retention (WS15): photos 30 days after the scan, unread sheets, old day counts. No outside call. A
    // cheap read first: a day with nothing due costs one query and writes nothing, not even its run record.
    await phase('scanner retention', async () => {
      if (!(await retentionDue(env.DB))) return
      await recordRun(env.DB, SCAN_RETENTION_JOB, () => runScanRetention(env))
    })

    if (engineRulesOn()) {
      // Under the rules: the reminders first, within the plan's budget, then the rating lookups with what is left.
      // The reminders whose queries name one day go first and the registration-open reminders, whose rows a later run
      // reads again, last, so the cap falls first on the rows that can wait (see the header).
      const budget = new ReminderBudget()
      // A phase whose query names one day reads its rows even once the budget is spent, so the rows it leaves are
      // counted in the log; the registration-open phase, whose rows a later run reads again, does not.
      const remind = (name: string, due: () => Promise<DueReminder[]>, oneDay: boolean) =>
        phase(name, async () => {
          if (budget.spent && !oneDay) return
          await sendClaimed(env, name, await due(), budget, oneDay)
        })
      for (const reminderNum of [1, 2] as const) {
        await remind(`attendee reminder ${reminderNum}`, () => dueAttendee(env, SITE_URL, todayStr, reminderNum), true)
      }
      await remind('week-before reminders', () => dueWeekBefore(env, SITE_URL, today), true)
      await remind('registration-open reminders', () => dueRegistrationOpen(env, SITE_URL), false)
      // The 14 days' share: after the reminders, out of what the rating lookups would have had.
      await phase('club report clock', async () => {
        // The clock reads its switch first; with it unset there is nothing to wait for and no line.
        if (!CLUB_KEEPERS_ON) return
        if (!budget.clockFits()) return console.warn(CLOCK_WAITS_LOG)
        budget.spend(await reportClock(env, today))
      })
      await phase('rating snapshots', () => {
        const limit = budget.ratingLimit()
        return ratingSnapshots(env, { ...(limit === undefined ? {} : { limit }), stampUnanswered: true })
      })
      return
    }

    // 1d. Record each member's US Chess rating.
    //
    // Last of the bookkeeping phases on purpose: it makes one outbound call
    // per member with a USCF id, so it is the slowest thing here and the most
    // likely to be interrupted. Nothing below depends on it, and a partial
    // pass is fine — the next night picks up where it left off, because
    // members are ordered by how long it has been since they were checked.
    await phase('rating snapshots', () => ratingSnapshots(env))

    // 2. Send registration-open reminders
    await phase('registration-open reminders', async () => {
      await sendAsToday(env, await dueRegistrationOpen(env, SITE_URL))
    })

    // 3. Send week-before opt-in reminders (7 days away, not yet registered)
    await phase('week-before reminders', async () => {
      await sendAsToday(env, await dueWeekBefore(env, SITE_URL, today), true)
    })

    // 4 & 5. Send attendee reminders (reminder 1 and 2)
    for (const reminderNum of [1, 2] as const) {
      await phase(`attendee reminder ${reminderNum}`, async () => {
        await sendAsToday(env, await dueAttendee(env, SITE_URL, todayStr, reminderNum), true)
      })
    }

    await phase('club report clock', () => reportClock(env, today).then(() => undefined))
  },
}
