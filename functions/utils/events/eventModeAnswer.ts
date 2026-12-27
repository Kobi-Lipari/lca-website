// functions/utils/events/eventModeAnswer.ts
//
// GET /api/me/event-mode (functions/api/me/event-mode.ts, WS02 step 13): the
// events the signed-in person is involved in, inside their window, with the
// phase each stands in. The handler file is the page alone; what it reads and
// how the answer is built are here, so the tests can reach each part.
//
// Who is shown what (brief 1.4's "Event mode", Q18):
// - a registered player (waitlisted too, never withdrawn) sees their own
//   entry; a guardian sees one row for each child they guard (`members.
//   guardian_id`; WS06 moves this to `member_guardians`);
// - a director of the event sees its counts, never the names behind them;
// - an LCA admin sees every event run on this site, listed or hidden (the
//   decision recorded for step 13), except, once WS08 adds member-created
//   events, one of those they do not direct (`adminFollows`);
// - a partner listing (an event with a registration_url) is never returned,
//   and a plain member, an observer, an officer or an auditor with no entry or
//   directorship gets no content (204).
// One event gives one item, for the person's highest role in it: director,
// then admin, then player, then guardian.
//
// The phase is `eventPhase` of domain/events/eventMode.ts, from the event's
// days, its status, the first round time of each day as the primary schedule's
// rows give them (schedulesRepo, never the `round_schedule` column) and
// whether every section's last scheduled round has a result. Nothing here
// reads round publications or live state; WS07 adds them.
//
// The answer is private and never stored (Cache-Control: private, no-store)
// and carries an ETag over everything but its own clock, so a strip asking
// again with If-None-Match is answered 304 until something it shows changes.
import type { EventModeItem, EventModePlayer, EventModeResponse } from '../../../domain/contracts/eventMode'
import { eventPhase, firstRoundTimesFromSchedule, phaseKey, type EventPhase } from '../../../domain/events/eventMode'
import { playersSeeLine, type EventModeFacts } from '../../../domain/events/eventModeCopy'
import {
  centralInstant,
  lastRoundResultsComplete,
  planRounds,
  pollSecondsForAll,
  roundTimesMissing,
  soonerFirst,
  type GameResult,
  type PlanRound,
  type SectionEntries,
} from '../../../domain/events/eventModeItems'
import { partsOf } from '../../../domain/members/nameParts'
import { CANCEL_TIME_COLUMN, isCancelled } from '../../../domain/events/cancelled'
import { lcaTimeToMs } from '../../../domain/format/centralTime'
import { zonedParts } from '../../../domain/format/date'
import { getDb } from '../../db/client'
import type { Env } from '../../types'
import { isResponse, requireAuthedMember, steppedMember } from '../auth'
import { jsonResponse } from '../response'
import { loadSchedulesFor, roundScheduleResponse } from './schedulesRepo'
import { settingOnFor, settingsApply } from '../siteSettings'

/** How the answer is kept: by nobody. */
export const EVENT_MODE_CACHE_CONTROL = 'private, no-store'

const DAY_MS = 24 * 60 * 60 * 1000

/** Louisiana's calendar day of an instant, "YYYY-MM-DD". */
function dayOf(ms: number): string {
  const p = zonedParts(ms)
  if (!p) return new Date(ms).toISOString().slice(0, 10)
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

/**
 * Whether an LCA admin gets a line for an event. An admin follows every event
 * run on this site, but a member-created event they do not direct is followed
 * from Admin (WS08; Q18). No column marks member-created events yet, so the
 * endpoint passes `memberCreated` false until WS08 adds one.
 */
export function adminFollows(event: { memberCreated: boolean }, directs: boolean): boolean {
  return directs || !event.memberCreated
}

interface EntryRow {
  tournament_id: string
  member_id: string
  section: string
  payment_status: string
  bye_rounds: string | null
  checked_in_at: string | null
  waitlisted_at: string | null
  first_name: string | null
  full_name: string
  is_own: number
  waitlist_position: number
}

interface TournamentRow {
  id: string
  name: string
  location: string
  venue: string | null
  date: string
  end_date: string | null
  status: string
  rounds: number
}

/** The first bye round an entry asked for, as a half-point bye (a requested bye scores ½), or none. */
function byeOf(raw: string | null): EventModePlayer['bye'] {
  if (!raw) return undefined
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return undefined
    const rounds = parsed.filter((n): n is number => Number.isInteger(n) && n >= 1).sort((a, b) => a - b)
    return rounds.length > 0 ? { round: rounds[0], points: '½' } : undefined
  } catch {
    return undefined
  }
}

/** A stored check-in time as an instant with Louisiana's offset (the column holds an ISO time). */
function checkedInAt(value: string | null): string | undefined {
  if (!value) return undefined
  const ms = lcaTimeToMs(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(value.trim()) ? value : `${value.trim().replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? centralInstant(ms) : undefined
}

function playerOf(row: EntryRow): EventModePlayer {
  const first = row.first_name?.trim() || partsOf({ full_name: row.full_name, first_name: row.first_name }).first
  const waiting = row.waitlisted_at !== null
  const bye = byeOf(row.bye_rounds)
  const at = checkedInAt(row.checked_in_at)
  return {
    memberId: row.member_id,
    firstName: first || row.full_name,
    section: row.section,
    paid: row.payment_status === 'paid',
    ...(waiting ? { waitlistPosition: Math.max(1, row.waitlist_position) } : {}),
    ...(bye ? { bye } : {}),
    ...(at ? { checkedInAt: at } : {}),
  }
}

/** What one event needs beyond its row: its rounds, the facts of the last round and a director's counts. */
interface EventFacts {
  rounds: PlanRound[]
  lastRound: number | null
  complete: boolean
  counts: { registered: number; unpaid: number; waitlisted: number; checkedIn: number }
}

async function loadEventFacts(
  db: D1Database,
  row: TournamentRow,
  rounds: PlanRound[],
  withCounts: boolean,
): Promise<EventFacts> {
  const lastRound = rounds.length > 0 ? Math.max(...rounds.map((r) => r.round)) : null
  const statements = [
    db.prepare(
      `SELECT s.name AS name,
              (SELECT COUNT(*) FROM registrations r
                WHERE r.tournament_id = s.tournament_id AND r.section = s.name
                  AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL) AS entries
         FROM tournament_sections s
        WHERE s.tournament_id = ? AND s.archived_at IS NULL`,
    ).bind(row.id),
    db.prepare('SELECT section, round, result FROM tournament_games WHERE tournament_id = ? AND round = ?')
      .bind(row.id, lastRound ?? 0),
    db.prepare(
      `SELECT COUNT(CASE WHEN withdrawn_at IS NULL AND waitlisted_at IS NULL THEN 1 END) AS registered,
              COUNT(CASE WHEN withdrawn_at IS NULL AND waitlisted_at IS NULL AND payment_status = 'pending' THEN 1 END) AS unpaid,
              COUNT(CASE WHEN withdrawn_at IS NULL AND waitlisted_at IS NOT NULL THEN 1 END) AS waitlisted,
              COUNT(CASE WHEN withdrawn_at IS NULL AND waitlisted_at IS NULL AND checked_in_at IS NOT NULL THEN 1 END) AS checked_in
         FROM registrations WHERE tournament_id = ?`,
    ).bind(row.id),
  ]
  // A completed event is final whatever its games say, so its sections and games are not read.
  const needResults = row.status !== 'completed' && lastRound !== null
  const run = [
    needResults ? statements[0] : null,
    needResults ? statements[1] : null,
    withCounts ? statements[2] : null,
  ]
  const toRun = run.filter((s): s is D1PreparedStatement => s !== null)
  // A batch of none is an error in D1: a completed event of a viewer who needs no counts reads nothing here.
  const answers = toRun.length > 0 ? await db.batch(toRun) : []
  const sections = needResults ? ((answers[0].results ?? []) as unknown as SectionEntries[]) : []
  const games = needResults ? ((answers[1].results ?? []) as unknown as GameResult[]) : []
  const counted = withCounts
    ? ((answers[needResults ? 2 : 0].results?.[0] ?? {}) as { registered?: number; unpaid?: number; waitlisted?: number; checked_in?: number })
    : {}
  return {
    rounds,
    lastRound,
    complete: needResults && lastRoundResultsComplete(sections, games, lastRound),
    counts: {
      registered: counted.registered ?? 0,
      unpaid: counted.unpaid ?? 0,
      waitlisted: counted.waitlisted ?? 0,
      checkedIn: counted.checked_in ?? 0,
    },
  }
}

const ROUND_TIMES_FIXIT = "Round times missing: players see 'time to be announced'"
const FIXIT_PHASES: ReadonlySet<EventPhase> = new Set(['week', 'dayBefore', 'checkin', 'eventDay'])

/** The ETag of an answer: a hash of everything in it but its own clock, of which only whether it is before 6:00 AM counts, and the day: the words read those. */
async function etagOf(items: readonly EventModeItem[], pollSeconds: number): Promise<string> {
  const body = JSON.stringify({ items: items.map((i) => ({ ...i, updatedAt: `${i.updatedAt.slice(0, 10)} ${Number(i.updatedAt.slice(11, 13)) < 6 ? 'night' : 'day'}` })), pollSeconds })
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))
  const hex = [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('')
  return `"${hex}"`
}

/** True when the request's If-None-Match names this ETag (a weak tag counts, and a list is read). */
export function etagMatches(header: string | null, etag: string): boolean {
  if (!header) return false
  if (header.trim() === '*') return true
  return header.split(',').some((part) => part.trim().replace(/^W\//, '') === etag)
}

/**
 * The events a member is involved in, as the answer's items, sooner first.
 * `now` is an instant in milliseconds; the answer's clock is read once.
 */
export async function buildEventModeItems(
  env: Env,
  member: { id: string; role: string },
  now: number,
): Promise<EventModeItem[]> {
  const db = env.DB
  // Every event whose window can hold `now`: it opens six days before day 1 and closes 48 hours after the last
  // day, so day 1 is at most 7 days ahead and the last day at most 3 days back. eventPhase draws the exact line.
  const latest = dayOf(now + 7 * DAY_MS)
  const earliest = dayOf(now - 3 * DAY_MS)
  const window = 't.date <= ?2 AND COALESCE(t.end_date, t.date) >= ?3 AND (t.registration_url IS NULL OR TRIM(t.registration_url) = \'\')'

  const [entries, directed, all] = await db.batch([
    db.prepare(
      `SELECT r.tournament_id, r.member_id, r.section, r.payment_status, r.bye_rounds, r.checked_in_at, r.waitlisted_at,
              m.first_name, m.full_name, (r.member_id = ?1) AS is_own,
              (SELECT COUNT(*) FROM registrations w
                WHERE w.tournament_id = r.tournament_id AND w.withdrawn_at IS NULL AND w.waitlisted_at IS NOT NULL
                  AND (w.waitlisted_at < r.waitlisted_at OR (w.waitlisted_at = r.waitlisted_at AND w.rowid <= r.rowid))) AS waitlist_position
         FROM registrations r
         JOIN members m ON m.id = r.member_id
         JOIN tournaments t ON t.id = r.tournament_id
        WHERE r.member_id IN (SELECT ?1 UNION ALL SELECT id FROM members WHERE guardian_id = ?1)
          AND r.withdrawn_at IS NULL AND ${window}
        ORDER BY is_own DESC, r.registered_at, r.rowid`,
    ).bind(member.id, latest, earliest),
    db.prepare(
      `SELECT d.tournament_id AS id FROM tournament_directors d JOIN tournaments t ON t.id = d.tournament_id
        WHERE d.member_id = ?1 AND ${window}`,
    ).bind(member.id, latest, earliest),
    // An LCA admin's own query; for anyone else it reads nothing (the id never matches).
    db.prepare(`SELECT t.id AS id FROM tournaments t WHERE ?1 = 'lca_admin' AND ${window}`).bind(member.role, latest, earliest),
  ])

  const entryRows = (entries.results ?? []) as unknown as EntryRow[]
  const directs = new Set(((directed.results ?? []) as Array<{ id: string }>).map((r) => r.id))
  const admins = new Set(((all.results ?? []) as Array<{ id: string }>).map((r) => r.id))
  const ids = [...new Set([...entryRows.map((r) => r.tournament_id), ...directs, ...admins])]
  if (ids.length === 0) return []

  const marks = ids.map(() => '?').join(', ')
  const tournaments = ((await db.prepare(
    `SELECT id, name, location, venue, date, end_date, status, rounds, ${CANCEL_TIME_COLUMN} FROM tournaments WHERE id IN (${marks})`,
  ).bind(...ids).all()).results ?? []) as unknown as Array<TournamentRow & { cancelled_at?: string }>
  const schedules = await loadSchedulesFor(getDb(db), ids)

  const items: EventModeItem[] = []
  await Promise.all(tournaments.map(async (row) => {
    // A cancelled event is not played, so it is on nobody's event day.
    if (isCancelled(row.cancelled_at)) return
    const directing = directs.has(row.id)
    const following = admins.has(row.id) && adminFollows({ memberCreated: false }, directing)
    const mine = entryRows.filter((r) => r.tournament_id === row.id)
    const viewer: EventModeItem['viewer'] | null = directing
      ? 'td'
      : following
        ? 'admin'
        : mine.some((r) => r.is_own === 1)
          ? 'player'
          : mine.length > 0
            ? 'guardian'
            : null
    if (viewer === null) return

    const rounds = roundScheduleResponse(schedules.get(row.id) ?? []).map((r) => ({ round: r.round, date: r.date, time: r.time }))
    const facts = await loadEventFacts(db, row, rounds, viewer === 'td' || viewer === 'admin')
    const phase = eventPhase({
      date: row.date,
      endDate: row.end_date,
      status: row.status,
      firstRoundTimes: firstRoundTimesFromSchedule(rounds, row.date, row.end_date),
      lastRoundResultsComplete: facts.complete,
    }, now)
    if (phase === null) return

    const plan = planRounds(rounds, phase, now)
    const staff = viewer === 'td' || viewer === 'admin'
    const venue = [row.venue, row.location].map((s) => s?.trim()).filter(Boolean).join(', ')
    const href = `/tournaments/${row.id}`
    const base = {
      tournamentId: row.id,
      name: row.name,
      href,
      viewer,
      phase,
      ...(plan.round !== undefined ? { round: plan.round } : {}),
      roundsTotal: facts.lastRound ?? row.rounds ?? 0,
      ...(plan.nextRoundStart ? { nextRoundStart: plan.nextRoundStart } : {}),
      updatedAt: centralInstant(now),
      startDate: row.date,
      endDate: row.end_date && row.end_date > row.date ? row.end_date : null,
      venue: venue || null,
      status: row.status as EventModeItem['status'],
      resultsComplete: facts.complete,
      ...(plan.nextRound !== undefined ? { nextRound: plan.nextRound } : {}),
      players: staff ? [] : mine.map(playerOf),
      ...(staff
        ? {
            td: {
              ...facts.counts,
              fixits: FIXIT_PHASES.has(phase) && roundTimesMissing(rounds)
                ? [{ code: 'round_times_missing' as const, text: ROUND_TIMES_FIXIT, href: `/admin/tournaments/${row.id}` }]
                : [],
            },
          }
        : {}),
    } satisfies EventModeFacts
    items.push({ ...base, playersSee: playersSeeLine(base), key: phaseKey(row.id, phase, plan.round) })
  }))
  return soonerFirst(items, now)
}

/** GET /api/me/event-mode: 401 when signed out, 204 with nothing to show, 304 when the caller's copy is current. */
/** The items whose event the event-day card is on for in Site settings. */
async function keepEventDayCards<T extends { tournamentId: string }>(db: D1Database, items: T[]): Promise<T[]> {
  const kept: T[] = []
  for (const item of items) if (await settingOnFor(db, 'eventDayCard', item.tournamentId)) kept.push(item)
  return kept
}

export async function answerEventMode(context: Parameters<PagesFunction<Env>>[0]): Promise<Response> {
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const headers = { 'Cache-Control': EVENT_MODE_CACHE_CONTROL }

  // An LCA admin's role counts only with the second step: without it they are answered their own events alone.
  const built = await buildEventModeItems(context.env, steppedMember(context.request, authed.member), Date.now())
  // Admin's Site settings choose the events the card is on for; with them off, every event is answered as before.
  const items = (await settingsApply(context.env.DB))
    ? await keepEventDayCards(context.env.DB, built)
    : built
  if (items.length === 0) return new Response(null, { status: 204, headers })

  const body: EventModeResponse = { items, pollSeconds: pollSecondsForAll(items.map((i) => i.phase)) }
  const etag = await etagOf(items, body.pollSeconds)
  if (etagMatches(context.request.headers.get('If-None-Match'), etag)) {
    return new Response(null, { status: 304, headers: { ...headers, ETag: etag } })
  }
  return jsonResponse(body, 200, { ...headers, ETag: etag })
}
