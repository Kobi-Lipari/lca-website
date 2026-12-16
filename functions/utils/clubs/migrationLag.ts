// functions/utils/clubs/migrationLag.ts
//
// The site's build can reach production before the migration run that adds
// a table or column it reads, or the run can fail and wait to be run again.
// A path that is live with every switch off (the member delete, the club
// delete, the club create, and a parent's delete of a child profile) reads
// migration 0066's tables and columns, so each catches the error a missing
// one gives, writes one log line that names no club and no person, and goes
// on as it did before 0066, as the member delete does for the mail tables
// of 0060. Any other error is not caught. test/unit/club-tables-lagging-run.test.ts
// runs the four on a database built to 0060 alone. The rate limit
// (functions/utils/rateLimit.ts, WS09 step 25) reads migration 0071's table
// on the monthly check's confirm endpoints, live wherever CLUB_KEEPERS_ON is
// on, and catches a missing table in the same way;
// test/integration/rate-limit-lagging-run.test.ts runs them on a database
// with no rate_limits table. The member delete and the club delete read
// migration 0077's club_photos (WS09 step 36) the same way, each with a log
// line of its own, and so does the club page's answer
// (functions/utils/clubs/photos.ts); test/unit/club-tables-lagging-run.test.ts
// runs the two deletes on a database built to 0076. Every path that writes a
// member's name reads and writes migration 0087's first and last name columns
// the same way, through withNameParts (functions/utils/admin/members.ts);
// test/unit/name-parts-lagging-run.test.ts runs them on a database built to
// 0081.

/**
 * True when a D1 error says a table or a column is not there: "no such table: x" or "no such column: x", or, from an
 * insert that names a column, "table x has no column named y".
 */
export function isMissingTableOrColumn(err: unknown): boolean {
  const said = (e: unknown): string => (e instanceof Error ? `${e.message} ${e.cause === undefined ? '' : said(e.cause)}` : String(e))
  return /\bno such (?:table|column)\b|\bhas no column named\b/i.test(said(err))
}
