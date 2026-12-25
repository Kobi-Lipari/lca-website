// functions/utils/registration/registrationOpenNotify.ts
//
// Called from functions/api/admin/tournaments/[id]/registration.ts, only on
// the transition into registration_status = 'open'. Emails everyone who
// tapped the bell on the tournament page (tournament_reminders).
//
// The daily cron Worker also sends a "registration is open" email off the
// same table. Both flags are set here, so a subscriber told right away isn't
// told again the next morning.
//
// Under the mail engine's rules (engineRulesOn() in ../mail/rules) the loop
// reads one do-not-send gate over every subscriber first, and claims each
// row before its send with the same mark made conditional, sending only when
// the claim took. So a notice loop that an admin's reopening starts twice,
// or that meets the daily run's registration-open phase on the same rows,
// sends each notice once. With the rules off the loop is today's, marked
// after a send that worked.
//
// Either way the loop is sendPaced in ../mail/paced: a pause between sends,
// a refusal for sending too fast tried again three times with a growing
// wait, and one address's failure never stopping the rest. It stops, and
// leaves the rest, only when the service took nothing and every address
// after would meet the same, or at groupSendRoom's deadline in ../mail/plan,
// inside the 30 seconds waitUntil lasts. A claim is given back only for an
// address left; the daily run's registration-open phase sends what is left
// the next morning. The counts go back to the caller, which writes them to
// the activity log in plain words.

import { registrationOpenReminderEmail, sendEmailResult, type EmailEnv } from '../email'
import { openLoopGate } from '../mail/gate'
import { sendPaced, type PacedOptions, type PacedTally } from '../mail/paced'
import { groupSendRoom } from '../mail/plan'
import { engineRulesOn } from '../mail/rules'
import { resolveSiteUrl, type SiteEnv } from '../site'

interface NotifyEnv extends SiteEnv, EmailEnv {
  DB: D1Database
}

interface ReminderRow {
  id: string
  email: string
  full_name: string | null
}

interface TournamentRow {
  name: string
  date: string
  end_date: string | null
  location: string | null
  venue: string | null
}

export async function notifyRegistrationOpen(
  env: NotifyEnv,
  tournamentId: string,
  tournamentName: string,
  paced: PacedOptions = {},
): Promise<PacedTally> {
  // The time starts with the work, so the reads before the loop count against it too.
  const room = groupSendRoom()
  const started = Date.now()
  const { results } = await env.DB.prepare(
    // The member's address as it is now: the reminder's own copy was taken when they asked, and an address they have
    // since changed may be someone else's by now. The copy is used only when the account holds none.
    `SELECT r.id as id, COALESCE(NULLIF(TRIM(m.email), ''), r.email) as email, m.full_name as full_name
     FROM tournament_reminders r
     LEFT JOIN members m ON m.id = r.member_id
     WHERE r.tournament_id = ?
       AND r.registration_opened_notified_at IS NULL
       AND r.sent_registration_open = 0`
  ).bind(tournamentId).all<ReminderRow>()

  if (!results || results.length === 0) return { sent: 0, failed: 0, left: 0, skipped: 0, stopped: null }

  const t = await env.DB.prepare(
    'SELECT name, date, end_date, location, venue FROM tournaments WHERE id = ?',
  ).bind(tournamentId).first<TournamentRow>()
  const siteUrl = resolveSiteUrl(env)
  const notice = (sub: ReminderRow) => ({
    ...registrationOpenReminderEmail({
      siteUrl,
      memberName: sub.full_name,
      tournament: {
        name: t?.name ?? tournamentName,
        date: t?.date ?? '',
        endDate: t?.end_date,
        location: t?.location,
        venue: t?.venue,
        url: `${siteUrl}/tournaments/${tournamentId}`,
      },
    }),
    to: sub.email,
  })

  const options = { deadline: started + room.deadlineMs, maxSends: room.maxSends, ...paced }

  if (engineRulesOn()) {
    const gate = await openLoopGate(env.DB, results.map((sub) => sub.email))
    return sendPaced(results, {
      claim: async (sub) => (await env.DB.prepare(
        `UPDATE tournament_reminders
            SET registration_opened_notified_at = datetime('now'), sent_registration_open = 1
          WHERE id = ? AND sent_registration_open = 0`
      ).bind(sub.id).run()).meta.changes === 1,
      send: (sub) => sendEmailResult(env, notice(sub), gate),
      record: async (sub, verdict) => {
        // Only a row the service took nothing for is given back; the daily run sends it the next morning.
        if (verdict !== 'left') return
        await env.DB.prepare(
          `UPDATE tournament_reminders
              SET registration_opened_notified_at = NULL, sent_registration_open = 0
            WHERE id = ?`
        ).bind(sub.id).run()
      },
    }, options)
  }

  return sendPaced(results, {
    send: (sub) => sendEmailResult(env, notice(sub)),
    record: async (sub, verdict) => {
      // Mark only on success: a failed send is retried by the morning cron.
      // The row itself stays, since the pre-event reminders also use it.
      if (verdict !== 'sent') return
      await env.DB.prepare(
        `UPDATE tournament_reminders
            SET registration_opened_notified_at = datetime('now'), sent_registration_open = 1
          WHERE id = ?`
      ).bind(sub.id).run()
    },
  }, options)
}
