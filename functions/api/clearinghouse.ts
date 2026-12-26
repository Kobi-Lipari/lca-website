import type { Env } from '../types'
import { listingContact } from '../../domain/events/lcaListing'
import { handleOptions, jsonResponse } from '../utils/response'
import { getDb } from '../db/client'
import { listedWhere } from '../utils/events/listing'
import { sectionResponsesFor } from '../utils/events/sectionsRepo'
import { MANUAL_EVENTS_ON, mergeExternal, readManualRows, readNotSame, type ExternalRow } from '../utils/events/external'
import { centralDay } from '../../domain/events/discovery'
import { settingOn } from '../utils/siteSettings'
import { cleanLocation, hasPublicName, knownPlace } from '../../domain/events/publicName'
import { registrationStatusAt } from '../utils/events/registrationState'
import { CANCEL_TIME_COLUMN, listedRow } from '../../domain/events/cancelled'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url)
  const state = url.searchParams.get('state') ?? null
  const upcoming = url.searchParams.get('upcoming') ?? 'true'

  // The homepage asks with view=home. It shows five rows, Louisiana first, and
  // a banner for the first event open for registration. So it is sent only
  // the rows that can be among those: the first five LCA events, the first
  // five Louisiana partner events, the first five elsewhere and the first open
  // LCA event. The page draws the same rows as from the whole feed.
  const home = url.searchParams.get('view') === 'home' && upcoming === 'true'

  // 1. Fetch LCA tournaments
  //
  // Public feed only: hidden drafts never appear here, even for admins and
  // club reps. This feed backs the homepage, Tournaments and Scholastic
  // pages, where a draft would look like a real published event — people
  // who manage drafts see them in the admin panel or workspace instead.
  const lcaColumns = `
      t.id,
      t.name,
      t.date AS start_date,
      COALESCE(t.end_date, t.date) AS end_date,
      COALESCE(c.name, 'Louisiana Chess Association') AS organizer,
      t.location AS city,
      'LA' AS state,
      t.venue,
      t.time_control AS rating_system,
      NULL AS eligibility,
      NULL AS contact,
      NULL AS link,
      1 AS is_lca,
      t.registration_status,
      t.registration_closes_at,
      t.registration_deadline,
      t.entry_fee,
      t.rounds,
      t.status,
      t.is_rated,
      t.time_control,
      t.max_players,
      (SELECT COUNT(*) FROM registrations r
        WHERE r.tournament_id = t.id AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL) AS registered_count,
      t.club_id,
      c.color AS club_color,
      c.name AS club_name,
      ${CANCEL_TIME_COLUMN}`
  const lcaRows = home
    ? await homeLcaRows(context.env.DB, lcaColumns)
    : await context.env.DB.prepare(`
    SELECT ${lcaColumns}
    FROM tournaments t
    LEFT JOIN clubs c ON t.club_id = c.id
    WHERE ${listedWhere('t')}
  `).all<Record<string, unknown>>()

  // 2. Fetch external clearinghouse tournaments
  const chConditions: string[] = ['is_lca = 0']
  const chBindings: string[] = []

  if (state && state !== 'all') {
    chConditions.push('state = ?')
    chBindings.push(state)
  }
  // An event stays upcoming until its last day is over in Louisiana: the feed gives days, not times, so a partner
  // event shows through the whole of its end day (or its one day) in Central time, not until midnight in UTC.
  const today = centralDay(Date.now())
  if (upcoming === 'true') {
    chConditions.push("COALESCE(NULLIF(end_date, ''), start_date) >= ?")
    chBindings.push(today)
  }

  const chSelect = (where: string[], tail: string) => `
    SELECT
      id, name, start_date, end_date, organizer, city, state,
      venue, rating_system, eligibility, contact, link, is_lca, synced_at,
      NULL AS registration_status,
      NULL AS entry_fee,
      NULL AS sections,
      NULL AS rounds,
      NULL AS status,
      NULL AS is_rated,
      NULL AS club_id,
      NULL AS club_color,
      NULL AS club_name
    FROM clearinghouse
    WHERE ${where.join(' AND ')}
    ${tail}
  `

  const chStmt = (where: string[], tail: string) => {
    const stmt = context.env.DB.prepare(chSelect(where, tail))
    return chBindings.length > 0 ? stmt.bind(...chBindings) : stmt
  }
  const chRows = home
    ? await homePartnerRows(context.env.DB, [
      chStmt([...chConditions, "state = 'LA'"], `ORDER BY start_date ASC, rowid ASC LIMIT ${HOME_ROWS}`),
      chStmt([...chConditions, "state IS NOT 'LA'"], `ORDER BY start_date ASC, rowid ASC LIMIT ${HOME_ROWS}`),
    ])
    : await chStmt(chConditions, 'ORDER BY start_date ASC').all<Record<string, unknown>>()

  // 3. Process LCA rows. The live sections of the events kept are read
  // together, in lists of ids short enough for D1, never one per event.
  const lcaKept = (lcaRows.results ?? []).filter((t) => {
    // No real name (empty, "Untitled" or "TBD"): held back from this public feed. Managers see the event in their own lists.
    if (!hasPublicName(t.name as string | null)) return false
    if (state && state !== 'all' && t.state !== state) return false
    if (upcoming === 'true' && t.status === 'completed') return false
    return true
  })
  const lcaSections = await sectionResponsesFor(getDb(context.env.DB), lcaKept.map((t) => t.id as string))
  const nowMs = Date.now()
  const lcaTournaments = lcaKept.map((t) => listedRow({
    ...t,
    // Closed from the closing time itself, as the entry endpoints are, not from the next morning's job.
    registration_status: registrationStatusAt(t.registration_status as string, t.registration_closes_at as string | null, nowMs),
    // "TBD, LA" reads as "LA": a place part that is only a placeholder is left out.
    city: cleanLocation(t.city as string | null),
    venue: knownPlace(t.venue as string | null),
    sections: lcaSections.get(t.id as string) ?? [], is_lca: 1, source: 'lca',
  }))

  // 4. Process clearinghouse rows
  const feedTournaments = (chRows.results ?? [])
    .filter((t) => hasPublicName(t.name as string | null))
    .map(t => ({
      ...t,
      contact: listingContact(t.organizer as string | null, t.contact as string | null),
      city: knownPlace(t.city as string | null),
      venue: knownPlace(t.venue as string | null),
      is_lca: 0, source: 'clearinghouse', sections: [],
    }))
  // With the manualEvents switch on, the events added by hand join the feed's
  // and each event shows once (domain/events/dedupe.ts); off, nothing changes.
  const chTournaments = MANUAL_EVENTS_ON && (await settingOn(context.env.DB, 'repEvents'))
    ? mergeExternal(
      feedTournaments as unknown as ExternalRow[],
      await readManualRows(context.env.DB, { state, upcoming: upcoming === 'true', today, homeRows: home ? HOME_ROWS : undefined }),
      await readNotSame(context.env.DB),
    )
    : feedTournaments

  // 5. Merge and sort
  const merged = [...lcaTournaments, ...chTournaments].filter((t) => hasPublicName((t as { name?: string | null }).name)).sort((a, b) => {
    const dateA = ((a as Record<string, unknown>)?.start_date as string) ?? ''
    const dateB = ((b as Record<string, unknown>)?.start_date as string) ?? ''
    return dateA.localeCompare(dateB)
  })

  return jsonResponse({ tournaments: merged })
}

/** How many rows of each kind the homepage can show. */
export const HOME_ROWS = 5

type Rows = { results: Record<string, unknown>[] }

/**
 * The LCA rows the homepage can show: the first HOME_ROWS events not yet
 * completed, by date and then by the order the full read gives (rowid), and
 * the first such event open for registration, for the banner. The count of
 * entries is worked out for these rows alone, not for every event.
 */
async function homeLcaRows(db: D1Database, columns: string): Promise<Rows> {
  const pick = (extra: string, limit: number) => `
    SELECT ${columns}, t.rid
    FROM (
      SELECT rowid AS rid, * FROM tournaments
      WHERE ${listedWhere('tournaments')} AND status != 'completed'${extra}
      ORDER BY date ASC, rowid ASC
      LIMIT ${limit}
    ) t
    LEFT JOIN clubs c ON t.club_id = c.id`
  const [first, open] = await db.batch<Record<string, unknown>>([
    db.prepare(pick('', HOME_ROWS)),
    db.prepare(pick(" AND registration_status = 'open'", 1)),
  ])
  const byId = new Map<unknown, Record<string, unknown>>()
  for (const row of [...(first.results ?? []), ...(open.results ?? [])]) byId.set(row.id, row)
  const results = [...byId.values()]
    .sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)) || Number(a.rid) - Number(b.rid))
    .map((row) => { const shown = { ...row }; delete shown.rid; return shown })
  return { results }
}

/**
 * The partner rows the homepage can show: the first HOME_ROWS upcoming
 * Louisiana events and the first HOME_ROWS elsewhere, each by date.
 */
async function homePartnerRows(db: D1Database, reads: D1PreparedStatement[]): Promise<Rows> {
  const answers = await db.batch<Record<string, unknown>>(reads)
  const results = answers.flatMap((a) => a.results ?? [])
    .sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)))
  return { results }
}
