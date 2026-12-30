// functions/api/admin/tournaments/[id].ts
import { eq } from 'drizzle-orm'
import type { Env, MemberRow, TournamentRow } from '../../../types'
import { isResponse, requireTournamentManager, requireAdmin, requireAuthedMember } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'
import { recordAdminAction } from '../../../utils/admin/audit'
import { eventCheckoutSessions, expireUnneededCheckoutsLater } from '../../../utils/payments/staleCheckouts'
import { getDb } from '../../../db/client'
import { tournaments } from '../../../db/schema'
import { updateTournamentRequestSchema } from '../../../../domain/contracts/events'
import {
  buildSaveSections,
  isSectionsConflict,
  loadSections,
  runBatch,
  savedSectionFees,
  toTournamentResponse,
  type SectionQuery,
} from '../../../utils/events/sectionsRepo'
import {
  buildSaveSchedules,
  isSchedulesConflict,
  loadSchedules,
  schedulesFitRoundsGuard,
  schedulesProblemForRounds,
  type SaveSchedulesInput,
} from '../../../utils/events/schedulesRepo'
import { CREATION_ROLES_ON, creationPerson, draftedInRegion, keptFreeBySeat } from '../../../utils/events/creation'
import { sendPublishedReviewNotice } from '../../../utils/events/publishedReview'
import { tellAdminsOfScholasticPublish } from '../../../utils/events/scholasticPublished'
import { WAITING_FOR_APPROVAL, mayList } from '../../../../domain/events/approval'
import { SECTIONS_CHANGED_MESSAGE, type TierTournament } from '../../../../domain/events/sections'
import { SCHEDULE_FORMS_MESSAGE, SCHEDULES_CHANGED_MESSAGE } from '../../../../domain/events/schedules'
import { FEES_NEED_PAYOUT_ACCOUNT, SCHOLASTIC_FREE_ONLY, canChargeFees, canDeleteDraft, feesRaised, type CreationGrant } from '../../../../domain/events/creation'
import { END_BEFORE_START_MESSAGE, ROUNDS_MESSAGE, endBeforeStart, roundsOk } from '../../../../domain/events/basics'
import { LCA_RUN_NEEDS_MEMBERSHIP } from '../../../../domain/membership/requirement'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** An event's pricing columns, in the names tierFees reads, from the columns as Drizzle names them. */
function pricingOf(event: {
  entryFee: number
  earlyDeadline: string | null
  earlyDiscount: number
  lateAfter: string | null
  lateFee: number
}): TierTournament {
  return {
    entry_fee: event.entryFee,
    early_deadline: event.earlyDeadline,
    early_discount: event.earlyDiscount,
    late_after: event.lateAfter,
    late_fee: event.lateFee,
  }
}

/**
 * Edits a tournament (adminUpdateTournament). A key left out keeps its
 * column. The tournament's own columns and, when sections or round times
 * are sent, every section and schedule write go in one D1 batch; the
 * sections go through their one writer, sectionsRepo, which refuses
 * repeated names and removing a section that still has entries or games,
 * and the round times through theirs, schedulesRepo, which refuses a merge
 * round outside the event's rounds, before anything is written. If the
 * sections or the schedules change between reading them and the batch
 * (another save at the same moment), the batch fails as a whole and the
 * answer is 409. A save that raises what an entrant pays needs someone
 * canChargeFees lets set a fee (D24): once CREATION_ROLES_ON is set, D24's
 * list; in both states, never a person whose standing on the club is the
 * region alone, and on an event marked for approval no one but an LCA admin
 * and the club's own rep. A save that publishes an event marked for approval
 * before an LCA admin approves it is refused 409 with mayList's words.
 * Once CREATION_ROLES_ON is set, the first publish of a standing director's event also
 * tells the LCA admins by email (D22), and the publish's row in the activity
 * log says whether the mark was set and how many emails went.
 */
export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string
  const authResult = await requireTournamentManager(
    context.request,
    context.env,
    tournamentId,
  )
  if (isResponse(authResult)) return authResult

  const db = getDb(context.env.DB)
  const [existing] = await db.select().from(tournaments).where(eq(tournaments.id, tournamentId))

  if (!existing) return errorResponse('Tournament not found', 404)

  const body = await parseBody(context.request, updateTournamentRequestSchema)
  if (isResponse(body)) return body

  if (body.status && !['upcoming', 'active', 'completed'].includes(body.status)) {
    return errorResponse('Invalid status', 400)
  }
  if (body.roundSchedule !== undefined && body.schedules !== undefined) {
    return errorResponse(SCHEDULE_FORMS_MESSAGE, 400)
  }
  // A save that sends a date is refused when it would leave the event ending
  // before it starts, and one that sends a round count when the count is not
  // one the forms offer. A save that sends neither is not checked, so an
  // older event can still have its other fields saved.
  if (body.date != null || body.endDate != null) {
    if (endBeforeStart(body.date ?? existing.date, body.endDate !== undefined ? body.endDate : existing.endDate)) {
      return errorResponse(END_BEFORE_START_MESSAGE, 400)
    }
  }
  if (body.rounds != null && body.rounds !== existing.rounds && !roundsOk(body.rounds)) return errorResponse(ROUNDS_MESSAGE, 400)

  // An event marked for an LCA admin's approval, a regional representative's
  // club event (WS09 step 17), may not list until an LCA admin approves it:
  // a save that publishes it before then is refused 409, whoever makes it,
  // an LCA admin among them, whose way is Approve and publish, and nothing is
  // written. mayList reads the mark from the row read above and compares it
  // with the number 1, so a database the migration has not reached, which
  // answers the column's name as text, refuses no publish, and an event not
  // marked publishes as before.
  if (body.isVisible && !mayList({ needs_lca_approval: existing.needsLcaApproval, approved_at: existing.approvedAt })) {
    return errorResponse(WAITING_FOR_APPROVAL, 409)
  }

  // Reassigning the organizing club moves the event between reps' scopes, so
  // only an admin may do it. Checked before any write happens.
  let clubId = existing.clubId
  if (body.clubId !== undefined) {
    if (authResult.member.role !== 'lca_admin') {
      return errorResponse('Only LCA admins can change the organizing club', 403)
    }
    if (body.clubId) {
      const club = await context.env.DB.prepare('SELECT id FROM clubs WHERE id = ?')
        .bind(body.clubId)
        .first()
      if (!club) return errorResponse('Club not found', 404)
    }
    clubId = body.clubId || null
  }

  // Whether entering needs an LCA membership. Only an LCA admin or the rep
  // of the organizing club decides it, and, while REGION_EVENTS_ON is set, a
  // regional representative on a club event in their region they drafted
  // (draftedInRegion, read last and only for someone the first two do not
  // admit); an assigned director, who reaches this handler through
  // requireTournamentManager, may not, nor may a representative on a club
  // event someone else created. An LCA-run event
  // (no club, after this save) always requires one. Written only when sent
  // or when taking the club off forces it on, so an edit read before another
  // save changed it cannot put the old value back.
  let requiresLcaMembership: number | undefined
  if (body.requiresLcaMembership !== undefined) {
    const { member } = authResult
    const ownsEvent = member.role === 'club_rep' && !!existing.clubId && member.club_id === existing.clubId
    if (member.role !== 'lca_admin' && !ownsEvent && !(await draftedInRegion(context.env.DB, member, existing))) {
      return errorResponse("Only the organizing club's rep or an LCA admin can change whether an LCA membership is required", 403)
    }
    if (!body.requiresLcaMembership && !clubId) {
      return errorResponse(LCA_RUN_NEEDS_MEMBERSHIP, 400)
    }
    requiresLcaMembership = body.requiresLcaMembership ? 1 : 0
  }
  if (!clubId) requiresLcaMembership = 1

  // The event's pricing columns as this save writes them: a key left out
  // keeps its column, and a discount or a late fee is never below $0.
  const entryFee = body.entryFee ?? existing.entryFee
  const earlyDeadline = body.earlyDeadline !== undefined ? body.earlyDeadline || null : existing.earlyDeadline ?? null
  const earlyDiscount = body.earlyDiscount !== undefined ? Math.max(0, Number(body.earlyDiscount) || 0) : existing.earlyDiscount ?? 0
  const lateAfter = body.lateAfter !== undefined ? body.lateAfter || null : existing.lateAfter ?? null
  const lateFee = body.lateFee !== undefined ? Math.max(0, Number(body.lateFee) || 0) : existing.lateFee ?? 0

  // D24: a save that raises what an entrant pays, at any tier of any
  // section, is refused for anyone canChargeFees does not let set a fee. The
  // stored rows are the base, so a save that sends back what the event
  // already has changes nothing, and each section the save sends is read as
  // the writer will store it (savedSectionFees), a bare name or a section
  // with no numeric fee at the event's fee. Every row counts, archived ones
  // too, since the waitlist's offer prices an entry left in an archived
  // section from its row. Each tier is read by what it costs, as tierFees
  // gives it, and not by when it applies, so a stored late date or early
  // deadline moved earlier is not read as a raise. CREATION_ROLES_ON is read
  // here, at each request; while it is unset canChargeFees lets everyone the
  // manage check admits set a fee, as before, but for two refusals it holds
  // in both states: a person whose standing on the event's club is the
  // region alone, and, on an event marked for approval, read from the row
  // above with no query of its own, everyone but an LCA admin and the club's
  // own rep (WS09 step 17), so a director the representative names raises no
  // fee there either.
  const rolesOn = CREATION_ROLES_ON
  const stored = await loadSections(db, tournamentId, { includeArchived: true })
  const before = savedSectionFees(stored, null, pricingOf(existing))
  const after = savedSectionFees(stored, body.sections, pricingOf({ entryFee, earlyDeadline, earlyDiscount, lateAfter, lateFee }))
  // An event made through the Scholastic Director seat stays free.
  if ((await keptFreeBySeat(context.env.DB, authResult.member, existing, rolesOn)) && feesRaised(before, after)) {
    return errorResponse(SCHOLASTIC_FREE_ONLY, 403)
  }
  if (feesRaised(before, after)) {
    const person = await creationPerson(context.env.DB, authResult.member, rolesOn)
    if (!canChargeFees(person, { clubId: existing.clubId, createdBy: existing.createdBy, needsLcaApproval: existing.needsLcaApproval }, rolesOn)) {
      return errorResponse(FEES_NEED_PAYOUT_ACCOUNT, 403)
    }
  }

  const isRated = body.isRated !== undefined
    ? body.isRated ? 1 : 0
    : existing.isRated

  const pairingSystem = body.pairingSystem === undefined
    ? (existing.pairingSystem ?? 'uscf')
    : body.pairingSystem === 'fide' ? 'fide' : 'uscf'

  const accelerated = body.accelerated === undefined ? (existing.accelerated ?? 0) : body.accelerated ? 1 : 0
  const keepApart = body.keepApart === undefined
    ? (existing.keepApart ?? 'family')
    : ['family', 'family_club', 'none'].includes(body.keepApart) ? body.keepApart : 'family'

  const isVisible = body.isVisible !== undefined
    ? body.isVisible ? 1 : 0
    : existing.isVisible

  const customDetails = body.customDetails !== undefined
    ? JSON.stringify(body.customDetails)
    : existing.customDetails

  const registrationClosesAt = body.registrationClosesAt !== undefined
    ? body.registrationClosesAt
    : existing.registrationClosesAt

  const timeControl = body.timeControl !== undefined
    ? body.timeControl
    : existing.timeControl

  const reportSettings = body.reportSettings === undefined
    ? (existing.reportSettings ?? null)
    : body.reportSettings === null ? null : JSON.stringify(body.reportSettings).slice(0, 8000)

  const queries: SectionQuery[] = [
    db.update(tournaments).set({
      name: body.name ?? existing.name,
      location: body.location ?? existing.location,
      venue: body.venue !== undefined ? body.venue : existing.venue,
      date: body.date ?? existing.date,
      endDate: body.endDate !== undefined ? body.endDate : existing.endDate,
      entryFee,
      // Left out, the round count is not written at all, so an edit read
      // before another save changed it cannot put the old count back.
      rounds: body.rounds ?? undefined,
      maxPlayers: body.maxPlayers !== undefined ? body.maxPlayers : existing.maxPlayers,
      status: body.status ?? existing.status,
      description: body.description !== undefined ? body.description : existing.description,
      registrationDeadline: body.registrationDeadline !== undefined ? body.registrationDeadline : existing.registrationDeadline,
      isRated,
      isVisible,
      registrationClosesAt: registrationClosesAt ?? null,
      customDetails: customDetails ?? null,
      timeControl: timeControl ?? null,
      clubId,
      pairingSystem,
      earlyDeadline,
      earlyDiscount,
      lateAfter,
      lateFee,
      // memberDiscount is accepted and ignored: there is no member price, and
      // member_discount is no longer written.
      requiresLcaMembership,
      accelerated,
      keepApart,
      reportSettings,
      isStateChampionship: body.isStateChampionship === undefined ? (existing.isStateChampionship ?? 0) : body.isStateChampionship ? 1 : 0,
    }).where(eq(tournaments.id, tournamentId)),
  ]

  // sections: null, like leaving it out, keeps the sections as they are.
  if (body.sections != null) {
    const plan = await buildSaveSections(db, tournamentId, body.sections, { reportSettings })
    if (!plan.ok) return errorResponse(plan.error, 400)
    queries.push(...plan.queries)
  }

  // The round times, after the sections, so round_schedule is the batch's
  // last write. Left out, the schedules stay as they are. Whenever this save
  // writes the schedules or the round count, a guard as the batch runs checks
  // every second schedule still merges within the event's rounds, in case
  // another save landed between the reads here and the batch (409).
  const roundCount = body.rounds ?? existing.rounds
  let schedules: SaveSchedulesInput | null = null
  if (body.roundSchedule !== undefined) schedules = { roundSchedule: body.roundSchedule }
  if (body.schedules !== undefined) schedules = { schedules: body.schedules }
  if (schedules) {
    const plan = await buildSaveSchedules(db, tournamentId, schedules, { roundCount })
    if (!plan.ok) return errorResponse(plan.error, 400)
    // The plan ends with the round_schedule JSON; the guard goes just before
    // it, once the schedule rows are final.
    queries.push(...plan.queries.slice(0, -1), schedulesFitRoundsGuard(db, tournamentId), ...plan.queries.slice(-1))
  } else if (body.rounds != null) {
    if (roundCount !== existing.rounds) {
      const problem = await schedulesProblemForRounds(db, tournamentId, roundCount)
      if (problem) return errorResponse(problem, 400)
    }
    queries.push(schedulesFitRoundsGuard(db, tournamentId))
  }

  try {
    await runBatch(db, queries)
  } catch (err) {
    if (isSectionsConflict(err)) return errorResponse(SECTIONS_CHANGED_MESSAGE, 409)
    if (isSchedulesConflict(err)) return errorResponse(SCHEDULES_CHANGED_MESSAGE, 409)
    throw err
  }

  if (body.status && body.status !== existing.status && (body.status === 'completed' || existing.status === 'completed')) {
    await recordAdminAction(context.env.DB, authResult.member, {
      action: 'tournament_complete',
      targetLabel: String(body.name ?? existing.name),
      detail: { tournament_id: tournamentId, from: existing.status, to: body.status },
    })
  }

  // D22: on the change from unpublished to published, and only while
  // CREATION_ROLES_ON is set (rolesOn, read above for the fee rule), the LCA
  // admins are told by email that a standing director's event is listed.
  // sendPublishedReviewNotice sets the mark in the statement that decides the
  // send and sends in this request, after the save's own writes, so the row
  // below can say what it did. It never throws: an email that fails, or a
  // failure of its own reads and writes, is logged there, and the save still
  // writes the row and answers. With the constant unset the row is today's.
  let notice: { notified: boolean; sent: number } | null = null
  if (rolesOn && isVisible && !existing.isVisible) notice = await sendPublishedReviewNotice(context.env, tournamentId)

  if (Number(isVisible) !== Number(existing.isVisible)) {
    await recordAdminAction(context.env.DB, authResult.member, {
      action: isVisible ? 'tournament_publish' : 'tournament_unpublish',
      targetLabel: String(body.name ?? existing.name),
      detail: notice
        ? { tournament_id: tournamentId, review_notified: notice.notified, review_notices_sent: notice.sent }
        : { tournament_id: tournamentId },
    })
  }

  const tournament = await context.env.DB.prepare(
    'SELECT * FROM tournaments WHERE id = ?',
  ).bind(tournamentId).first<TournamentRow>()
  if (!tournament) return errorResponse('Tournament not found', 404)

  // The LCA admins hear of a scholastic event the Scholastic Director publishes (utils/events/scholasticPublished.ts).
  if (isVisible && !existing.isVisible) {
    await tellAdminsOfScholasticPublish(context, authResult.member, {
      id: tournamentId, name: tournament.name, date: tournament.date, endDate: tournament.end_date ?? null,
      clubId: tournament.club_id ?? null, sections: await loadSections(db, tournamentId),
    })
  }

  return jsonResponse({
    tournament: toTournamentResponse(tournament, await loadSections(db, tournamentId), await loadSchedules(db, tournamentId)),
  })
}

/** How many entries the event has, withdrawn ones included: every registrations row. */
async function entryCount(db: D1Database, tournamentId: string): Promise<number> {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?').bind(tournamentId).first<{ n: number }>()
  return row?.n ?? 0
}

/**
 * Everything an event's delete changes, in the order it runs, ending with the event's own row. Both paths run the whole
 * list as one batch, so either all of it happens or none of it does: before, the admin's path ran six deletes one at a
 * time and missed the round publications and the scan uploads, whose references to the event have no cascade, so the
 * event's own row could fail to delete after its entries and games were already gone.
 *
 * - A member's scanned game stays in their My games: one tied to a game of the event is untied, as the crosstable's
 *   Unlink unties it, and the event's scan uploads are kept with the event taken off them (the database already clears
 *   their game when the event's games go). The uploads hold the games and their photos, which the scan retention and a
 *   member's own delete look after.
 * - Follows of the event go, since there is nothing left to follow.
 * - The round publications and result reports go (a report also goes with its game, by cascade), then the entries (with their round email opt-outs, which cascade), the
 *   games, the directors and the reminders, then the event; its sections, schedules and entrant mail cascade from it,
 *   and a state champion row keeps its title with the event taken off it.
 * - Money records stay: payments and household orders name the event or its entries without a database reference, and
 *   are kept as the record of what was paid, as payments always were.
 */
export const EVENT_DELETES = [
  `UPDATE scanned_games SET linked_at = NULL, linked_by = NULL, hidden_by_opponent_at = NULL, hidden_by = NULL, updated_at = datetime('now')
    WHERE linked_at IS NOT NULL AND game_id IN (SELECT id FROM tournament_games WHERE tournament_id = ?)`,
  'UPDATE scan_jobs SET tournament_id = NULL WHERE tournament_id = ?',
  "DELETE FROM follows WHERE target_kind = 'event' AND target_key = ?",
  'DELETE FROM round_publications WHERE tournament_id = ?',
  'DELETE FROM result_reports WHERE tournament_id = ?',
  'DELETE FROM registrations WHERE tournament_id = ?',
  'DELETE FROM tournament_games WHERE tournament_id = ?',
  'DELETE FROM tournament_directors WHERE tournament_id = ?',
  'DELETE FROM tournament_reminders WHERE tournament_id = ?',
  'DELETE FROM tournament_attendee_reminders WHERE tournament_id = ?',
  'DELETE FROM tournaments WHERE id = ?',
] as const

/** The event's delete as statements bound to the event, for one batch. */
function eventDeletes(db: D1Database, tournamentId: string): D1PreparedStatement[] {
  return EVENT_DELETES.map((statement) => db.prepare(statement).bind(tournamentId))
}

/**
 * What the guard of a creator's delete raises: json_extract with a malformed
 * path, as the section and schedule guards raise it (sectionsRepo), with a
 * path of its own, so the error can be told apart from any other.
 */
const DRAFT_GUARD_PATH = '$draft changed'
const DRAFT_GUARD_ERROR = `bad JSON path: '${DRAFT_GUARD_PATH}`

/**
 * The first statement of a creator's delete batch. It fails the batch, so
 * nothing is deleted, when the event, as the batch runs, is no longer what
 * canDeleteDraft was asked about: published, moved to another club, or with
 * an entry, any of which can land between the rule and the deletes. The
 * path holds the event's id, so SQLite raises it only for the row the WHERE
 * keeps.
 */
function draftGuard(db: D1Database, tournamentId: string, clubId: string | null): D1PreparedStatement {
  return db.prepare(
    `SELECT json_extract('{}', '${DRAFT_GUARD_PATH} ' || id) FROM tournaments
      WHERE id = ? AND (is_visible IS NOT 0 OR club_id IS NOT ? OR EXISTS (SELECT 1 FROM registrations WHERE tournament_id = ?))`,
  ).bind(tournamentId, clubId, tournamentId)
}

/** True when a batch failed because draftGuard raised. The error's causes are read too, as isSectionsConflict reads them. */
function isDraftChanged(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e != null && depth < 5; depth++) {
    const message = typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string'
      ? (e as { message: string }).message
      : String(e)
    if (message.includes(DRAFT_GUARD_ERROR)) return true
    e = typeof e === 'object' ? (e as { cause?: unknown }).cause : undefined
  }
  return false
}

/** Whether a run of `DELETE FROM tournaments` took the event's row, which only one delete of an event can. */
const tookEvent = (result: D1Result | undefined) => (result?.meta.changes ?? 0) > 0

/** The activity log's row for a delete, which a caller writes only while CREATION_ROLES_ON is set. */
function recordDelete(db: D1Database, member: MemberRow, existing: TournamentRow, entries: number, grant: CreationGrant): Promise<void> {
  return recordAdminAction(db, member, {
    action: 'tournament_delete',
    targetLabel: existing.name,
    detail: { tournament_id: existing.id, entries, was_visible: existing.is_visible, grant },
  })
}

/**
 * Deletes an event and every row under it (adminDeleteTournament). An LCA
 * admin, with two-step sign-in, deletes any event, as before. Once
 * CREATION_ROLES_ON is set, so may the event's creator, while they still hold
 * the grant that let them create it and the event is an unpublished draft
 * with no entries, as canDeleteDraft decides. The role is read first, so an
 * admin, and everyone while the constant is unset, is answered by
 * requireAdmin before anything about the event is read, and the six deletes
 * run one at a time, as before. Anyone else gets the same 403 whether the
 * event exists or not, so the answer says nothing about a hidden draft, and
 * the creator's six deletes run in one batch led by draftGuard, so a draft
 * published, moved or entered after the rule was asked is not deleted. The
 * delete goes in the activity log only while the constant is set, and only
 * from the request that took the event's row.
 */
export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const tournamentId = context.params.id as string
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const { member } = authed
  // Read here, at each request, as the save reads it.
  const rolesOn = CREATION_ROLES_ON

  if (member.role === 'lca_admin' || !rolesOn) {
    // Today's path: requireAdmin answers anyone but an admin, and an admin
    // without two-step sign-in, before the event is read.
    const authResult = await requireAdmin(context.request, context.env)
    if (isResponse(authResult)) return authResult

    const existing = await context.env.DB.prepare(
      'SELECT * FROM tournaments WHERE id = ?',
    ).bind(tournamentId).first<TournamentRow>()

    if (!existing) return errorResponse('Tournament not found', 404)
    // Counted only for the activity log's row.
    const entries = rolesOn ? await entryCount(context.env.DB, tournamentId) : 0

    // The entries' open checkouts can pay for nothing once the entries are
    // gone, so they are closed after the deletes, away from the response. They
    // are read first, since the deletes take the entries. A family checkout is
    // made for the entries of one event (functions/api/registrations/batch.ts),
    // so it goes too; one that an entry still on the site needs is kept
    // (unneededCheckoutSessions), a read that runs in the background work, so
    // it can neither fail this answer nor keep the delete from being logged.
    // A payment that lands all the same is recorded, and the organizers are
    // told of it ("Paid for a removed entry",
    // functions/utils/payments/settleTournament.ts).
    //
    // A known limit: a Pay now checkout pressed on a family entry is not
    // recorded on any payment row (the row keeps its family checkout,
    // functions/api/registrations/[id]/pay.ts), so it is not closed here. A
    // payment on it is still recorded, with the same note to the organizers.
    const checkouts = await eventCheckoutSessions(context.env.DB, tournamentId)

    // The whole delete in one batch: all of it or, if any statement fails, none of it.
    const removed = (await context.env.DB.batch(eventDeletes(context.env.DB, tournamentId))).at(-1)
    expireUnneededCheckoutsLater(context, context.env.DB, checkouts, [])

    // An admin's delete sent twice at once is logged by the one that took the event's row.
    if (rolesOn && tookEvent(removed)) await recordDelete(context.env.DB, member, existing, entries, 'admin')
    return jsonResponse({ success: true })
  }

  // The creator's path, once the constant is set: a missing event and one
  // the person may not delete get the same answer.
  const existing = await context.env.DB.prepare(
    'SELECT * FROM tournaments WHERE id = ?',
  ).bind(tournamentId).first<TournamentRow>()
  const entries = await entryCount(context.env.DB, tournamentId)
  const person = await creationPerson(context.env.DB, member, rolesOn)
  if (!existing || !canDeleteDraft(person, { clubId: existing.club_id, createdBy: existing.created_by, isVisible: existing.is_visible, entries }, rolesOn)) {
    return errorResponse('Forbidden', 403)
  }

  // The same delete, in one batch led by draftGuard, which checks the
  // draft again as the batch runs.
  let results: D1Result[]
  try {
    results = await context.env.DB.batch([
      draftGuard(context.env.DB, tournamentId, existing.club_id),
      ...eventDeletes(context.env.DB, tournamentId),
    ])
  } catch (err) {
    if (isDraftChanged(err)) return errorResponse('Forbidden', 403)
    throw err
  }
  // Another delete took the draft first: answered as a missing draft is, and not logged twice.
  if (!tookEvent(results.at(-1))) return errorResponse('Forbidden', 403)

  await recordDelete(context.env.DB, member, existing, entries, person.grant)
  return jsonResponse({ success: true })
}