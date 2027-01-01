// Cloudflare Worker: Gulf South Clearinghouse Sync
// Runs daily via cron trigger
// Fetches JSON from Google Apps Script, upserts into D1 clearinghouse table
//
// - A sheet that cannot be read, holds no usable row, or would take away more than half of the partner listings on the
//   site (REMOVED_AT_LEAST or more) is refused whole: nothing is written and the listings stay as they were. When the
//   sheet was made that much smaller on purpose, set ACCEPT_SMALLER_SHEET = "true" in wrangler.toml for one run.
// - A row that cannot be used is skipped and counted, and the other rows still go in. A listing whose row could not be
//   written this time is not removed.
// - Each run is recorded in automation_runs as clearinghouse_sync, for Admin and the site watch: 'failed' when the sheet
//   was refused or the run stopped, 'partial' when a row could not be written. The record holds counts alone.
//
// It imports nothing, so its own folder is all its deploy needs; the record is written as recordRun in
// functions/utils/admin/automations.ts writes one.

export interface Env {
  DB: D1Database
  CLEARINGHOUSE_JSON_URL: string
  /** "true" lets a sheet take away more than half of the partner listings; unset at any other time. */
  ACCEPT_SMALLER_SHEET?: string
}

/** The job's name in automation_runs. */
const JOB = 'clearinghouse_sync'

/** Fewer listings than this may always go, so a short list can change freely. */
const REMOVED_AT_LEAST = 3

/** How many rows one batch writes. */
const BATCH = 25

/** A sheet's row as it is stored. */
interface Listing {
  id: string
  name: string
  startDate: string
  endDate: string | null
  organizer: string | null
  city: string | null
  state: string | null
  venue: string | null
  ratingSystem: string | null
  eligibility: string | null
  contact: string | null
  link: string | null
  isLca: boolean
}

interface Report {
  outcome: 'ok' | 'partial' | 'failed'
  detail: string
}

/** A refusal of the whole sheet, in words made here, so the record never holds the sheet's. */
class Refused extends Error {}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

function makeId(name: string, startDate: string): string {
  return `${slugify(name)}-${startDate}`
}

/** A cell as text: the sheet gives a number for a cell that holds only digits. Anything else is no text. */
function cell(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return typeof value === 'string' && value !== '' ? value : null
}

/** A row as it is stored, 'left out' for a blank or tentative one, or null for one that cannot be used. */
function listingOf(row: unknown): Listing | 'left out' | null {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return null
  const r = row as Record<string, unknown>
  if (cell(r.status)?.trim().toLowerCase() === 'tentative') return 'left out'
  if (r.name === undefined || r.name === null || r.name === '') return 'left out'
  const name = cell(r.name)
  const startDate = cell(r.start_date)
  // Every reader compares the day as "YYYY-MM-DD".
  if (name === null || slugify(name) === '' || startDate === null || !/^\d{4}-\d{2}-\d{2}/.test(startDate)) return null
  const link = cell(r.link)
  return {
    id: makeId(name, startDate),
    name,
    startDate,
    endDate: cell(r.end_date),
    organizer: cell(r.organizer),
    city: cell(r.city),
    state: cell(r.state),
    venue: cell(r.venue),
    ratingSystem: cell(r.rating_system),
    eligibility: cell(r.eligibility),
    contact: cell(r.contact),
    link,
    isLca: link !== null && link.includes('louisianachess.org'),
  }
}

export default {
  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    await recorded(env.DB, () => runSync(env))
  },
}

/** Runs the sync and records it: a row opened as failed before it starts and closed with how it went. Never throws. */
async function recorded(db: D1Database, fn: () => Promise<Report>): Promise<void> {
  let id: number | null = null
  try {
    const opened = await db.prepare("INSERT INTO automation_runs (job, outcome) VALUES (?, 'failed') RETURNING id").bind(JOB).first<{ id: number }>()
    id = opened?.id ?? null
  } catch {
    console.warn('listing sync: the run record could not be written; the sync runs without it')
  }
  let report: Report
  try {
    report = await fn()
  } catch (err) {
    report = { outcome: 'failed', detail: err instanceof Refused ? err.message : 'The sync stopped before it finished.' }
    if (!(err instanceof Refused)) console.error('listing sync:', err instanceof Error ? err.message : 'unknown error')
  }
  console.log(`listing sync: ${report.outcome}. ${report.detail}`)
  if (id === null) return
  try {
    await db.prepare("UPDATE automation_runs SET finished_at = datetime('now'), outcome = ?, detail = ? WHERE id = ?").bind(report.outcome, report.detail, id).run()
  } catch {
    console.warn('listing sync: the run record could not be closed')
  }
}

async function readSheet(url: string): Promise<unknown[]> {
  let rows: unknown
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Refused(`The sheet answered ${res.status}. Nothing was changed.`)
    rows = await res.json()
  } catch (err) {
    if (err instanceof Refused) throw err
    throw new Refused('The sheet could not be read. Nothing was changed.')
  }
  if (!Array.isArray(rows)) throw new Refused('The sheet gave no list of rows. Nothing was changed.')
  return rows
}

function upsert(db: D1Database, l: Listing): D1PreparedStatement {
  return db.prepare(`
      INSERT INTO clearinghouse (
        id, slug, name, start_date, end_date, organizer, city, state,
        venue, rating_system, eligibility, contact, link, is_lca, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        slug          = COALESCE(clearinghouse.slug, excluded.slug),
        name          = excluded.name,
        start_date    = excluded.start_date,
        end_date      = excluded.end_date,
        organizer     = excluded.organizer,
        city          = excluded.city,
        state         = excluded.state,
        venue         = excluded.venue,
        rating_system = excluded.rating_system,
        eligibility   = excluded.eligibility,
        contact       = excluded.contact,
        link          = excluded.link,
        is_lca        = excluded.is_lca,
        synced_at     = datetime('now')
    `).bind(
    l.id, l.id, l.name, l.startDate, l.endDate, l.organizer, l.city, l.state, l.venue, l.ratingSystem, l.eligibility, l.contact, l.link, l.isLca ? 1 : 0,
  )
}

/** Writes the listings a batch at a time; a batch that fails is written row by row. Answers how many rows were not written. */
async function writeAll(db: D1Database, listings: Listing[]): Promise<number> {
  let notWritten = 0
  for (let i = 0; i < listings.length; i += BATCH) {
    const some = listings.slice(i, i + BATCH)
    try {
      await db.batch(some.map((l) => upsert(db, l)))
    } catch {
      for (const l of some) {
        try {
          await upsert(db, l).run()
        } catch (err) {
          notWritten++
          console.error('listing sync: a row could not be written:', err instanceof Error ? err.message : 'unknown error')
        }
      }
    }
  }
  return notWritten
}

async function runSync(env: Env): Promise<Report> {
  const url = env.CLEARINGHOUSE_JSON_URL
  if (!url) throw new Refused('CLEARINGHOUSE_JSON_URL is not set. Nothing was changed.')

  const rows = await readSheet(url)
  const read = rows.map(listingOf)
  const listings = read.filter((l): l is Listing => l !== null && l !== 'left out')
  const unusable = read.filter((l) => l === null).length
  if (listings.length === 0) throw new Refused(`The sheet held no usable listing in ${rows.length} rows. Nothing was changed.`)

  // What the sheet no longer names, of the partner listings alone; LCA's own rows are never removed here.
  const ids = JSON.stringify(listings.map((l) => l.id))
  const held = await env.DB.prepare(
    `SELECT COUNT(*) AS stored, COALESCE(SUM(id NOT IN (SELECT value FROM json_each(?))), 0) AS missing FROM clearinghouse WHERE is_lca = 0`,
  ).bind(ids).first<{ stored: number; missing: number }>()
  const stored = held?.stored ?? 0
  const missing = held?.missing ?? 0
  if (missing >= REMOVED_AT_LEAST && missing * 2 > stored && env.ACCEPT_SMALLER_SHEET !== 'true') {
    throw new Refused(`The sheet lacks ${missing} of the ${stored} partner listings. Nothing was changed.`)
  }

  const notWritten = await writeAll(env.DB, listings)

  // Remove stale rows (not in the sheet, not synced in last 2 hours, not LCA-hosted)
  const removed = await env.DB.prepare(`
    DELETE FROM clearinghouse
    WHERE synced_at < datetime('now', '-2 hours')
    AND is_lca = 0
    AND id NOT IN (SELECT value FROM json_each(?))
  `).bind(ids).run()

  return {
    outcome: notWritten > 0 ? 'partial' : 'ok',
    detail: `${listings.length - notWritten} listings synced, ${removed.meta?.changes ?? 0} removed, ${unusable} unusable rows skipped, ${notWritten} not written.`,
  }
}
