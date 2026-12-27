// test/unit/helpers/casesSinceOldMail.ts
//
// How many cases each of these test files gained or lost when the old mail
// service and its rules-off path were removed. The records in docs/history
// count the files as they were before, so a record test takes this off the
// count it reads in the file today.
export const CASES_SINCE_OLD_MAIL: Record<string, number> = {
  'test/integration/club-check-edges.test.ts': -2,
  'test/integration/club-check-emails.test.ts': -1,
  'test/integration/club-contact-relay.test.ts': 1,
  'test/integration/club-report-clock-edges.test.ts': -1,
  'test/integration/club-reports.test.ts': 1,
  'test/integration/club-suggest-club.test.ts': 1,
  'test/integration/mail-gate.test.ts': -3,
  'test/integration/mail-reminders-left.test.ts': -1,
  'test/integration/region-events-mail-rules.test.ts': -2,
}
