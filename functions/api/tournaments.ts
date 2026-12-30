// functions/api/tournaments.ts
import type { Env, TournamentRow } from '../types'
import { errorResponse, handleOptions, jsonResponse } from '../utils/response'
import { tournamentsListQuerySchema } from '../../domain/contracts/events'
import { isObserver, requireAuthedMember, isResponse, steppedMember, seatSteppedMember } from '../utils/auth'
import { getDb } from '../db/client'
import { loadSectionsFor, toTournamentResponse } from '../utils/events/sectionsRepo'
import { loadSchedulesFor } from '../utils/events/schedulesRepo'
import { eventsManagedBy, publicTournamentAnswer } from '../utils/events/publicAnswer'
import { regionClubIdsOf } from '../utils/events/creation'
import { hasPublicName } from '../../domain/events/publicName'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  // Hidden drafts are visible only to the people who can manage them: admins
  // see every draft, a club rep sees their own club's, anyone assigned as
  // a director sees the events they direct, and, while REGION_EVENTS_ON is
  // set, a regional representative sees the drafts of the clubs their seats
  // keep. Everyone else gets the public list.
  let viewer: { role: string; id: string; clubId: string | null } | null = null
  try {
    const authed = await requireAuthedMember(context.request, context.env)
    if (!isResponse(authed)) {
      viewer = {
        // An LCA admin's role counts only with the second step, here as on the admin routes.
        role: (await seatSteppedMember(context.request, context.env, steppedMember(context.request, authed.member))).role,
        id: authed.member.id,
        clubId: authed.member.club_id ?? null,
      }
    }
  } catch {
    // Not logged in: public view only
  }

  const base = `SELECT t.*, c.color AS club_color, c.name AS club_name
       FROM tournaments t
       LEFT JOIN clubs c ON t.club_id = c.id`

  // The clubs a regional representative runs the events of (WS09 step 17),
  // read once while REGION_EVENTS_ON is set and never for an LCA admin or an
  // observer, who see every event already; empty, with no query, while it
  // is unset, so the list is as before.
  const regionClubIds = viewer && viewer.role !== 'lca_admin' && !isObserver(viewer)
    ? await regionClubIdsOf(context.env.DB, { id: viewer.id, role: viewer.role, club_id: viewer.clubId })
    : []

  // Who may see which event, as before: an LCA admin and an observer every event; anyone else signed in the listed
  // events, a club rep's own club's drafts, the drafts of events they direct and, with REGION_EVENTS_ON, the drafts of
  // the clubs their regional seats keep; someone signed out the listed events alone.
  const { where, binds } = visibleWhere(viewer, regionClubIds)
  const db1 = context.env.DB

  // The paging plan's fourth part: with status=current, the events not completed, in full, and a short line for each
  // completed one, newest first, so a page can count and choose them; with ids, those events in full, newest first.
  // Without either, the answer is today's.
  const params = new URL(context.request.url).searchParams
  const asked = tournamentsListQuerySchema.safeParse(Object.fromEntries(['status', 'ids'].filter((key) => params.has(key)).map((key) => [key, params.get(key)])))
  if (!asked.success) return errorResponse('The list was asked for in a way it cannot answer.', 400)
  const { status, ids: idsAsked } = asked.data

  let statement: D1PreparedStatement
  if (idsAsked) {
    statement = db1.prepare(
      `${base} WHERE (${where}) AND t.id IN (SELECT value FROM json_each(?${binds.length + 1}))
       ORDER BY t.date DESC, t.rowid DESC`,
    ).bind(...binds, JSON.stringify(idsAsked))
  } else if (status === 'current') {
    statement = db1.prepare(`${base} WHERE (${where}) AND t.status != 'completed' ORDER BY t.date ASC`).bind(...binds)
  } else {
    statement = db1.prepare(`${base} WHERE ${where} ORDER BY t.date ASC`).bind(...binds)
  }

  const { results } = await statement.all<TournamentRow & { club_color: string | null; club_name: string | null }>()
  const rows = results ?? []

  // The live sections and schedules of every listed event, read together
  // in lists of ids short enough for D1, never one query per event.
  const db = getDb(context.env.DB)
  const ids = rows.map((t) => t.id)
  const sections = await loadSectionsFor(db, ids)
  const schedules = await loadSchedulesFor(db, ids)
  // The keys MANAGER_ONLY_TOURNAMENT_KEYS names go only to the people who
  // manage each event, decided row by row with one read of the viewer's
  // director assignments, never one query an event.
  const manages = await eventsManagedBy(context.env.DB, viewer, regionClubIds)
  // An event with no real name is held back from everyone who does not manage it; its managers (an admin, its club's
  // rep, its directors) still get it, and the page tells them it needs a name.
  const shown = rows.filter((t) => hasPublicName(t.name) || manages(t))
  const tournaments = shown.map((t) => publicTournamentAnswer(
    toTournamentResponse(t, sections.get(t.id) ?? [], schedules.get(t.id) ?? []),
    manages(t),
  ))

  if (status !== 'current') return jsonResponse({ tournaments })

  // The completed events, a short line each: what a page counts and chooses them by, and the starting points of New
  // tournament. Who created one is given, as on a full row, only to someone who manages it.
  const { results: done } = await db1.prepare(
    `SELECT t.id, t.name, t.date, t.is_visible, t.club_id, t.created_by
     FROM tournaments t
     WHERE (${where}) AND t.status = 'completed'
     ORDER BY t.date DESC, t.rowid DESC`,
  ).bind(...binds).all<{ id: string; name: string; date: string; is_visible: number; club_id: string | null; created_by: string | null }>()
  const completed = (done ?? []).filter((t) => hasPublicName(t.name) || manages(t)).map((t) => {
    const { created_by: createdBy, ...line } = t
    return manages(t) ? { ...line, created_by: createdBy } : line
  })
  return jsonResponse({ tournaments, completed })
}

/** The condition on t that the viewer may see an event, with its values, numbered from ?1. */
function visibleWhere(viewer: { role: string; id: string; clubId: string | null } | null, regionClubIds: readonly string[]): { where: string; binds: unknown[] } {
  if (!viewer) return { where: 't.is_visible = 1', binds: [] }
  if (viewer.role === 'lca_admin' || isObserver(viewer)) return { where: '1 = 1', binds: [] }
  if (regionClubIds.length > 0) {
    // As below, and the drafts of the clubs the representative's seats keep.
    return {
      where: `t.is_visible = 1
          OR (?1 IS NOT NULL AND t.club_id = ?1 AND ?2 = 'club_rep')
          OR t.id IN (SELECT tournament_id FROM tournament_directors WHERE member_id = ?3)
          OR t.club_id IN (SELECT value FROM json_each(?4))`,
      binds: [viewer.clubId, viewer.role, viewer.id, JSON.stringify(regionClubIds)],
    }
  }
  // Drafts: a rep's own club's, plus any event this person directs.
  return {
    where: `t.is_visible = 1
          OR (?1 IS NOT NULL AND t.club_id = ?1 AND ?2 = 'club_rep')
          OR t.id IN (SELECT tournament_id FROM tournament_directors WHERE member_id = ?3)`,
    binds: [viewer.clubId, viewer.role, viewer.id],
  }
}