// functions/utils/scan/usage.ts
//
// The day's count of scans (scan_usage), for the scanner's jobs (WS15). Each
// page of a sheet is one scan; a member has SCANS_PER_DAY in one Louisiana
// day (domain/scanner/scanDay.ts). The pages are claimed in one upsert before
// anything is read, so two uploads at once cannot both slip under the
// limit, and handed back when the limit refuses them or when the reading
// gave the member nothing for them (an unreadable page, the reading service
// busy or down, a reading that stalled), as releaseScan does in today's
// POST /api/scan.
//
// Beside that count is a second one that is never handed back: the paid
// readings started (claimReads), for each member and, summed, for the site.
// It is kept in the same table under the day followed by '#reads', so no
// migration is needed, no read of a plain day sees it, and the sweep of old
// days clears it with its day.

import { READS_PER_MEMBER_PER_DAY, READS_PER_SITE_PER_DAY, SCANS_PER_DAY, WORDS } from '../../../domain/scanner/words'

/** Claims `pages` scans on `day` and answers the day's count including them. */
export async function claimScans(db: D1Database, memberId: string, day: string, pages: number): Promise<number> {
  const row = await db
    .prepare(
      `INSERT INTO scan_usage (member_id, day, count) VALUES (?1, ?2, ?3)
       ON CONFLICT(member_id, day) DO UPDATE SET count = count + ?3
       RETURNING count`,
    )
    .bind(memberId, day, pages)
    .first<{ count: number }>()
  return row?.count ?? pages
}

/** The statement that hands `pages` scans back on `day`, never below zero; for a batch of its own. */
export function releaseStatement(db: D1Database, memberId: string, day: string, pages: number): D1PreparedStatement {
  return db
    .prepare('UPDATE scan_usage SET count = MAX(count - ?, 0) WHERE member_id = ? AND day = ?')
    .bind(pages, memberId, day)
}

/** Hands `pages` scans back on `day`. */
export async function releaseScans(db: D1Database, memberId: string, day: string, pages: number): Promise<void> {
  if (pages <= 0) return
  await releaseStatement(db, memberId, day, pages).run()
}

/** Scans left on `day`. */
export async function scansLeft(db: D1Database, memberId: string, day: string): Promise<number> {
  const row = await db.prepare('SELECT count FROM scan_usage WHERE member_id = ? AND day = ?').bind(memberId, day).first<{ count: number }>()
  return Math.max(SCANS_PER_DAY - (row?.count ?? 0), 0)
}

/** The scan_usage day under which a day's paid readings are counted. */
export const readsDay = (day: string) => `${day}#reads`

/**
 * Counts `pages` paid readings about to start on `day`. Answers null when they may start, or the words that refuse
 * them; a refused claim is taken back, so the count holds only readings that started. The claim is written before the
 * site's sum is read, so two uploads at once cannot both slip under a limit.
 */
export async function claimReads(db: D1Database, memberId: string, day: string, pages: number): Promise<string | null> {
  const key = readsDay(day)
  const own = await claimScans(db, memberId, key, pages)
  let refusal: string | null = own > READS_PER_MEMBER_PER_DAY ? WORDS.tooManyTries : null
  if (refusal === null) {
    const site = await db.prepare('SELECT SUM(count) AS n FROM scan_usage WHERE day = ?').bind(key).first<{ n: number }>()
    if ((site?.n ?? 0) > READS_PER_SITE_PER_DAY) refusal = WORDS.siteLimit
  }
  if (refusal !== null) await releaseScans(db, memberId, key, pages)
  return refusal
}
