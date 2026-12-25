// The five-minute run of the daily-emails worker, at a time of day when none of its once-a-day work is due.
//
// The worker picks two of those by the run's scheduled time: the notification cleanup (3:00 to 3:04 AM Central) and
// the Needs attention email (12:10 to 13:10 UTC). A test that gives no time takes the machine's, and inside one of
// those hours the run writes a record or sends mail the test did not ask for. A test about one of those phases passes
// its own time instead.

/** Wednesday, June 10, 2026, 1:00 PM Central. */
export const QUIET_RUN_AT = Date.parse('2026-06-10T18:00:00Z')

export const FIVE_MINUTES = { cron: '*/5 * * * *', scheduledTime: QUIET_RUN_AT } as ScheduledController
