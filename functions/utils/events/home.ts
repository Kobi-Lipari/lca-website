// functions/utils/events/home.ts
//
// What the homepage draws, read once for GET /api/home and for the page
// function of `/` that writes the hero picture's preload, so the two never
// disagree. No field is personal: the answer is the same for every visitor
// and is kept at the edge. Blocks whose source is not built yet are null
// (the recap, the featured festival, the this-week strip), and a rung whose
// data is missing is never chosen (see homeHero.ts).
import { MANUAL_EVENTS_ON, mergeExternal, readManualRows, readNotSame, type ExternalRow } from './external'
import { centralDayNumber } from '../../../domain/events/homeHero'
import { formatDate } from '../../../domain/format/date'
import type { HomeResponse } from '../../../domain/contracts/home'
import type { Env } from '../../types'
import { jsonResponse } from '../response'
import { edgeCache, type SearchCache } from '../search'
import { listedWhere } from './listing'
import { selectHeroMode, type HomeEvents, type LcaRow, type PartnerRow } from './homeHero'
import { settingOn } from '../siteSettings'
import { pagePostWhere } from '../news/readers'
import { CANCEL_TIME_COLUMN, isCancelled } from '../../../domain/events/cancelled'

/** Seconds the edge keeps an answer: a minute, and fifteen seconds while an event is being played. */
export const HOME_TTL = 60
export const HOME_TTL_EVENT_DAY = 15

const LOOKBACK_MS = 36 * 60 * 60 * 1000

interface LcaDbRow {
  id: string
  name: string
  location: string
  date: string
  end_date: string | null
  status: string
  organizer: string | null
  time_control: string | null
  rounds: number
  entry_fee: number
  registration_status: string
  registration_opens_at: string | null
  registration_closes_at: string | null
  registration_url: string | null
  early_deadline: string | null
  max_players: number | null
  registered: number
}

interface SectionDbRow { tournament_id: string; name: string; fee: number }

/** A Central calendar day as YYYY-MM-DD, for the earliest start worth reading. */
function dayText(ms: number): string {
  const d = new Date(centralDayNumber(ms) * 86_400_000)
  return d.toISOString().slice(0, 10)
}

async function readEvents(db: D1Database, nowMs: number): Promise<HomeEvents> {
  // One day back, so a multi-day event that began yesterday is still read; the ladder takes the exact edge.
  const since = dayText(nowMs - LOOKBACK_MS)
  const [lcaRes, partnerRes, syncRes] = await db.batch<Record<string, unknown>>([
    db.prepare(
      `SELECT t.id, t.name, t.location, t.date, t.end_date, t.status, t.organizer, t.time_control, t.rounds, t.entry_fee,
              t.registration_status, t.registration_opens_at,
              COALESCE(t.registration_closes_at, t.registration_deadline) AS registration_closes_at,
              t.registration_url, t.early_deadline, t.max_players, ${CANCEL_TIME_COLUMN},
              (SELECT COUNT(*) FROM registrations r
                WHERE r.tournament_id = t.id AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL) AS registered
         FROM tournaments t
        WHERE ${listedWhere('t')} AND t.status != 'completed' AND COALESCE(t.end_date, t.date) >= ?
        ORDER BY t.date ASC, t.id ASC
        LIMIT 40`,
    ).bind(since),
    db.prepare(
      `SELECT id, name, start_date, end_date, organizer, city, state, link
         FROM clearinghouse
        WHERE is_lca = 0 AND state = 'LA' AND COALESCE(NULLIF(end_date, ''), start_date) >= ?
        ORDER BY start_date ASC, id ASC
        LIMIT 40`,
    ).bind(since),
    db.prepare(`SELECT MAX(synced_at) AS newest FROM clearinghouse WHERE is_lca = 0`),
  ])
  // A cancelled event is not offered at the top of the homepage.
  const lcaRows = ((lcaRes.results ?? []) as unknown as Array<LcaDbRow & { cancelled_at?: string }>).filter((r) => !isCancelled(r.cancelled_at))

  const sections = new Map<string, SectionDbRow[]>()
  if (lcaRows.length > 0) {
    const marks = lcaRows.map(() => '?').join(', ')
    const secs = await db.prepare(
      `SELECT tournament_id, name, fee_regular AS fee
         FROM tournament_sections
        WHERE archived_at IS NULL AND tournament_id IN (${marks})
        ORDER BY position ASC, name ASC`,
    ).bind(...lcaRows.map((r) => r.id)).all<{ tournament_id: string; name: string; fee: number | null }>()
    for (const s of secs.results ?? []) {
      const list = sections.get(s.tournament_id) ?? []
      list.push({ tournament_id: s.tournament_id, name: s.name, fee: s.fee ?? Number.NaN })
      sections.set(s.tournament_id, list)
    }
  }

  const lca: LcaRow[] = lcaRows.map((r) => {
    const own = sections.get(r.id) ?? []
    // A section with no price of its own takes the event's entry fee.
    const prices = own.length > 0 ? own.map((s) => (Number.isNaN(s.fee) ? r.entry_fee : s.fee)) : [r.entry_fee]
    return {
      source: 'lca',
      id: r.id,
      name: r.name,
      location: r.location,
      date: r.date,
      end_date: r.end_date,
      status: r.status,
      organizer: r.organizer,
      time_control: r.time_control,
      rounds: r.rounds,
      registration_status: r.registration_status,
      registration_opens_at: r.registration_opens_at,
      registration_closes_at: r.registration_closes_at,
      registration_url: r.registration_url,
      early_deadline: r.early_deadline,
      max_players: r.max_players,
      registered: r.registered,
      sections: own.map((s) => s.name),
      priceFrom: prices.length > 0 ? Math.min(...prices) : null,
    }
  })
  const partners: PartnerRow[] = ((partnerRes.results ?? []) as unknown as Array<{
    id: string; name: string; start_date: string; end_date: string | null; organizer: string | null
    city: string | null; state: string | null; link: string | null
  }>).map((p) => ({
    source: 'partner', id: p.id, name: p.name, date: p.start_date, end_date: p.end_date || null,
    organizer: p.organizer, city: p.city, state: p.state, link: p.link,
  }))
  const newest = (syncRes.results?.[0] as { newest: string | null } | undefined)?.newest ?? null
  if (!MANUAL_EVENTS_ON || !(await settingOn(db, 'repEvents'))) return { lca, partners, partnersSyncedAt: newest }
  // Events added by hand join the partner rows, one card per event.
  const manual = await readManualRows(db, { state: 'LA', upcoming: true, homeRows: 5 })
  const feedAsRows = partners as unknown as ExternalRow[]
  const merged = mergeExternal(
    feedAsRows.map((p) => ({ ...p, start_date: String(p.date) })),
    manual,
    await readNotSame(db),
  ).map((r): PartnerRow => ({
    source: 'partner', id: r.id, name: r.name, date: String(r.date ?? r.start_date), end_date: (r.end_date as string | null) || null,
    organizer: (r.organizer as string | null) ?? null, city: (r.city as string | null) ?? null,
    state: (r.state as string | null) ?? null, link: (r.link as string | null) ?? null,
  })).sort((a, b) => a.date.localeCompare(b.date))
  return { lca, partners: merged, partnersSyncedAt: newest }
}

/** The three latest posts the News page may list, dated with their weekday. */
async function readNews(db: D1Database): Promise<HomeResponse['news']> {
  const { results } = await db.prepare(
    `SELECT id, slug, title, published_at FROM lca_posts
      WHERE ${pagePostWhere()}
      ORDER BY pinned DESC, published_at DESC, created_at DESC
      LIMIT 3`,
  ).all<{ id: string; slug: string; title: string; published_at: string | null }>()
  return (results ?? []).map((p) => ({
    id: p.id,
    title: p.title,
    date: p.published_at ? formatDate(p.published_at, { year: true }) : '',
    href: `/news/${p.slug}`,
  }))
}

/**
 * The newest state title and the newest scholastic title; null when there are
 * none or the newest is more than 13 months old (a title of year Y is dated at
 * its year's end, so it is hidden from the start of February, Y + 2).
 */
async function readChampions(db: D1Database, nowMs: number): Promise<HomeResponse['champions']> {
  const { results } = await db.prepare(
    `SELECT year, title, champion, kind FROM state_champions ORDER BY year DESC, title ASC, champion ASC`,
  ).all<{ year: number; title: string; champion: string; kind: string }>()
  const rows = results ?? []
  const newest = (kind: string) => rows.find((r) => r.kind === kind)
  const current = [newest('state'), newest('scholastic')].filter((r): r is NonNullable<typeof r> => Boolean(r))
  if (current.length === 0) return null
  const top = Math.max(...current.map((r) => r.year))
  if (nowMs >= Date.UTC(top + 2, 1, 1)) return null
  return current.map((r) => ({ year: r.year, title: r.title, name: r.champion }))
}

/** The whole answer to GET /api/home at `nowMs`. */
export async function loadHome(db: D1Database, nowMs: number): Promise<HomeResponse> {
  const [events, news, champions] = await Promise.all([readEvents(db, nowMs), readNews(db), readChampions(db, nowMs)])
  const { hero, upcoming } = selectHeroMode(nowMs, events)
  return { hero, week: null, upcoming, recap: null, champions, news, featured_festival: null }
}

/** How long the edge may keep an answer. */
export function homeTtl(home: HomeResponse): number {
  return home.hero.mode === 'eventDay' || home.hero.mode === 'live' ? HOME_TTL_EVENT_DAY : HOME_TTL
}

/** What the two callers of the answer read of a request's context. */
export type HomeContext = Pick<EventContext<Env, string, unknown>, 'request' | 'env' | 'waitUntil'>

/** The key the answer is kept under at the edge, on the request's own origin. */
export function homeCacheKey(origin: string): string {
  return `${origin}/api/home`
}

/**
 * GET /api/home's answer: from the edge's cache when it holds one, else read
 * from the database and kept for a minute (fifteen seconds while an event is
 * played). The page function for `/` takes its data from here too, so the
 * hero picture it preloads is the one the page is about to draw.
 */
export async function answerHome(context: HomeContext, cache: SearchCache | null = edgeCache()): Promise<Response> {
  const key = homeCacheKey(new URL(context.request.url).origin)
  if (cache) {
    try {
      const kept = await cache.match(key)
      if (kept) return kept
    } catch {
      // Read the database instead.
    }
  }
  const home = await loadHome(context.env.DB, Date.now())
  const response = jsonResponse(home, 200, { 'Cache-Control': `public, max-age=0, s-maxage=${homeTtl(home)}` })
  if (cache) {
    try {
      context.waitUntil(cache.put(key, response.clone()))
    } catch {
      // The next request reads the database again.
    }
  }
  return response
}
