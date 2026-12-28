// functions/api/admin/mail/announce-requests.ts
//
// Asking LCA to announce an event (WS16 part 3, change F, decision 96 (5)).
// A representative, or anyone else who may manage a tournament, asks LCA
// to announce it, with the whole announcement written as a draft: its
// subject and words. LCA's senders see the open requests on the Newsletter
// page, start a letter from one (POST .../newsletter/issue/start with
// `from: { requestId, version }`), check it, change it and send it. The
// representative's words are never sent without that Start, check and send.
// The table is announce_requests (migration 0076); its contracts are in
// domain/contracts/announceRequests.ts and its words in
// domain/mail/announceRequests.ts.
//
// Every method answers 404 { error: 'Not found' } first, before it reads
// the request, the session or the database, while MAIL_ASK_ON,
// MAIL_TOURNAMENTS_ON or MAIL_PAGE_ON is unset.
//
// The event is named in the address (?eventKind=tournament&eventId=...), so
// the guard runs before any body is read. Only a tournament is taken
// (change F, open choice B): a partner listing has no one who manages it,
// and is answered 400 in words. A region's club event is a tournament row,
// so its region's representative may ask while REGION_EVENTS_ON is set, as
// canManageTournament admits them; that meets the agreement with the clubs
// stream.
// - GET with an event (requireTournamentManager): its request's state for
//   the event's managers, none, asked, being written, being sent or sent;
//   the open request with its words; once sent, the count, the time and the
//   version that was sent, read from the campaign, never the request's
//   draft; a withdrawn or declined request's reason; whether a request may
//   be opened and why not; and, when one may, a draft made from the event's
//   facts (the event's subject and the "Club tournament announcement"
//   starter's headings), and the event's facts as its row stands now, for
//   the asker's preview of the email.
// - GET ?mine=1 (requireAuthedMember): the events not yet over that the
//   caller runs as their club's representative or as a director, each with
//   its request's state, for Your tools on My LCA (part D of the one Email
//   page); none for an LCA admin.
// - GET with no event (requireListMailer): the open requests, oldest first,
//   at most 100, one statement; with ?id=, one of them with its words. The
//   event is a LEFT JOIN, so a request whose event is gone or over still
//   shows, with why a Start would refuse it.
// - POST (requireTournamentManager): opens a request, refused in words with
//   nothing saved: an open request on the event (409, the unique index the
//   last word), an event waiting for LCA's approval, hidden, over, gone or
//   at two announcements (409), words the letter cleaner refuses (400 or
//   413), a draft with no words of its own (400), and, counted only once
//   the draft and the event pass, more than ASKS_AN_HOUR in an hour from
//   one member (429).
// - PUT (requireTournamentManager): saves the draft while it is asked, at
//   the version read; 409 in words once LCA has started on it, once it is
//   closed, or when it was saved since.
// - DELETE { id }: a manager of the request's event withdraws an asked
//   request. DELETE { id, reason }: one of LCA's senders declines an open
//   request with one of DECLINE_REASONS, and the letter that carries it
//   loses the link in the same batch; the person who asked is then emailed
//   the reason and one Admin activity row is written
//   (functions/utils/mail/announceDecline.ts, S3 of the letter page plan).
//   Signed in first, then one 404 for a request not found and one not the
//   caller's to close.
// Every write binds the event the guard checked as well as the request's id.
// Only a decline sends mail, writes an activity row or reads an address.
import type { Env, MemberRow } from '../../../types'
import {
  announceRequestAskSchema,
  announceRequestCloseSchema,
  announceRequestSaveSchema,
  MINE_MAX,
  type AnnounceRequestClosed,
  type AnnounceRequestMine,
  type AnnounceRequestEvent,
  type AnnounceRequestOne,
  type AnnounceRequestOpen,
  type ListedAnnounceRequest,
} from '../../../../domain/contracts/announceRequests'
import {
  ASK_BUSY_WORDS,
  ASK_CANNOT_NOW_WORDS,
  CHANGED_WORDS,
  CLOSED_WORDS,
  DECLINE_REASON_WORDS,
  EMPTY_DRAFT_WORDS,
  LISTING_ASK_WORDS,
  NO_EVENT_ASK_WORDS,
  STARTED_NO_WITHDRAW_WORDS,
  STARTED_WORDS,
  WHY_NOT,
  askRefusalWords,
  isDeclineReason,
  requestStateOf,
  withdrawnReason,
  type AskFault,
} from '../../../../domain/mail/announceRequests'
import { MAX_ANNOUNCEMENTS, centralDate, eventFault, factsJson, isEventFacts, tournamentFacts, type TournamentFactsRow } from '../../../../domain/mail/eventFacts'
import { startSubject } from '../../../../domain/mail/letterSubject'
import { TOURNAMENTS_LIST_ID } from '../../../../domain/mail/lists'
import { adminStepMissing, isResponse, requireAuthedMember, requireListMailer, requireTournamentManager } from '../../../utils/auth'
import { canManageTournament } from '../../../utils/admin/permissions'
import { liveEvent, markedCount } from '../../../utils/mail/eventFacts'
import { cleanedLetter, sendGap, starterLetter } from '../../../utils/mail/issues'
import { listMailerStanding } from '../../../utils/mail/listMailers'
import { pageNotFound } from '../../../utils/mail/newsletterAnswers'
import { tellDeclined } from '../../../utils/mail/announceDecline'
import { MAIL_ASK_ON, MAIL_LISTS_ON, MAIL_PAGE_ON, MAIL_TOURNAMENTS_ON } from '../../../utils/mail/switches'
import { limit } from '../../../utils/rateLimit'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'

/** The most requests one member may open in an hour. */
export const ASKS_AN_HOUR = 20
/** The rate limiter's name for the route. */
const LIMIT_ROUTE = 'admin/mail/announce-requests'
/** The open statuses, as the one-open index names them. */
const OPEN = `status IN ('asked', 'being_written')`
/** The 404's words for a request not found, or not the caller's. */
const NOT_FOUND = 'Not found'

/** Whether requests are switched on: their own switch, LCA tournament email, and the Newsletter page. */
const switchedOn = () => MAIL_ASK_ON && MAIL_TOURNAMENTS_ON && MAIL_PAGE_ON

/** The event the address names: a tournament's id, a 400 in words for anything else, or null when none is named. */
function eventOf(request: Request): string | Response | null {
  const params = new URL(request.url).searchParams
  const kind = params.get('eventKind')
  const id = params.get('eventId')
  if (kind === null && id === null) return null
  if (kind === 'listing') return errorResponse(LISTING_ASK_WORDS, 400)
  if (kind !== 'tournament' || id === null || id.trim() === '' || id.length > 300) return errorResponse(NO_EVENT_ASK_WORDS, 400)
  return id
}

/** Why a request may not be opened for the event now, or null: its own row's faults, then two announcements, then an open request. */
async function askFault(db: D1Database, eventId: string, nowMs: number): Promise<{ fault: AskFault | null; facts: Awaited<ReturnType<typeof liveEvent>>['facts'] }> {
  const live = await liveEvent(db, 'tournament', eventId, null, centralDate(nowMs))
  if (live.facts === null) return { fault: 'gone', facts: null }
  if (live.fault !== null && live.fault !== 'lcaOwn') return { fault: live.fault, facts: live.facts }
  if (!isEventFacts(live.facts)) return { fault: 'unusable', facts: live.facts }
  if ((await markedCount(db, 'tournament', eventId)) >= MAX_ANNOUNCEMENTS) return { fault: 'full', facts: live.facts }
  const open = await db.prepare(`SELECT 1 FROM announce_requests WHERE event_kind = 'tournament' AND event_id = ?1 AND ${OPEN}`).bind(eventId).first()
  return { fault: open ? 'open' : null, facts: live.facts }
}

interface EventRequestRow {
  id: string
  version: number
  subject: string
  body_html: string
  status: string
  created_at: string
  closed_reason: string | null
  sent_count: number | null
  sent_at: string | null
  sent_subject: string | null
  sent_body: string | null
}

/** The event's request as its managers read it: the open one, else the last one. Two queries and the event's own reads. */
async function eventRead(db: D1Database, eventId: string, nowMs: number = Date.now()): Promise<AnnounceRequestEvent> {
  const row = await db
    .prepare(
      `SELECT r.id, r.version, r.subject, r.body_html, r.status, r.created_at, r.closed_reason, r.sent_count, r.sent_at,
              c.subject AS sent_subject, c.body_html AS sent_body
         FROM announce_requests r LEFT JOIN email_campaigns c ON c.id = r.campaign_id
        WHERE r.event_kind = 'tournament' AND r.event_id = ?1
        ORDER BY (r.${OPEN}) DESC, r.created_at DESC, r.rowid DESC LIMIT 1`,
    )
    .bind(eventId)
    .first<EventRequestRow>()
  const state = requestStateOf(row)
  const { fault, facts } = await askFault(db, eventId, nowMs)
  const marked = row !== null && (state === 'being_sent' || state === 'sent')
  const draft =
    fault === null && facts !== null
      ? { subject: startSubject('tournament', '', factsJson(facts)), bodyHtml: starterLetter('club-tournament') }
      : null
  return {
    mode: 'event',
    eventKind: 'tournament',
    eventId,
    state,
    request: row && (state === 'asked' || state === 'being_written') ? { id: row.id, version: row.version, subject: row.subject, bodyHtml: row.body_html, askedAt: row.created_at } : null,
    sentCount: marked ? row.sent_count : null,
    sentAt: marked ? row.sent_at : null,
    sent: marked && row.sent_subject !== null && row.sent_body !== null ? { subject: row.sent_subject, bodyHtml: row.sent_body } : null,
    closedReason: state === 'none' && row ? row.closed_reason : null,
    canAsk: fault === null,
    whyNot: fault === null ? null : WHY_NOT[fault],
    draft,
    event: facts === null ? null : { ...facts },
  }
}

interface ListedRow {
  id: string
  version: number
  event_id: string
  created_at: string
  subject: string
  status: 'asked' | 'being_written'
  body_html: string
  t_id: string | null
  t_name: string | null
  location: string | null
  venue: string | null
  date: string | null
  end_date: string | null
  organizer: string | null
  registration_url: string | null
  club_id: string | null
  club_name: string | null
  is_visible: number | null
  needs_lca_approval: number | null
  approved_at: string | null
  asked_by: string | null
  started_by: string | null
  marked: number
}

/** A name as an account holds it, or null for an account that is gone or holds none. */
const nameOf = (name: string | null): string | null => (name !== null && name.trim() !== '' ? name : null)

/** Why a Start from an asked request would be refused now, in plain words, or null; a request being written is not started again. */
function startFaultOf(row: ListedRow, onDay: string): string | null {
  if (row.status !== 'asked') return null
  if (row.t_id === null || row.t_name === null || row.date === null) return WHY_NOT.gone
  const facts = tournamentFacts({ ...(row as unknown as TournamentFactsRow), id: row.t_id, name: row.t_name, date: row.date })
  const fault = eventFault(facts, { is_visible: row.is_visible ?? 0, needs_lca_approval: row.needs_lca_approval ?? 0, approved_at: row.approved_at }, onDay)
  if (fault !== null && fault !== 'lcaOwn') return WHY_NOT[fault]
  if (!isEventFacts(facts)) return WHY_NOT.unusable
  if (row.marked >= MAX_ANNOUNCEMENTS) return WHY_NOT.full
  return null
}

function listed(row: ListedRow, onDay: string): ListedAnnounceRequest {
  return {
    id: row.id,
    version: row.version,
    eventKind: 'tournament',
    eventId: row.event_id,
    eventName: row.t_name,
    startDate: row.date === null ? null : row.date.slice(0, 10),
    endDate: row.date === null ? null : (row.end_date ?? row.date).slice(0, 10),
    clubName: row.club_name,
    askedBy: nameOf(row.asked_by),
    askedAt: row.created_at,
    subject: row.subject,
    status: row.status,
    startedBy: nameOf(row.started_by),
    startFault: startFaultOf(row, onDay),
  }
}

/** LCA's senders' read of the open requests, oldest first, at most 100, or of one by its id: one statement either way. */
async function openRows(db: D1Database, id: string | null): Promise<ListedRow[]> {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.version, r.event_id, r.created_at, r.subject, r.status, r.body_html,
              t.id AS t_id, t.name AS t_name, t.location, t.venue, t.date, t.end_date, t.organizer, t.registration_url, t.club_id,
              k.name AS club_name, t.is_visible, t.needs_lca_approval, t.approved_at,
              a.full_name AS asked_by, s.full_name AS started_by,
              (SELECT COUNT(*) FROM newsletter_issues i
                WHERE i.list_id = ?1 AND i.event_kind = r.event_kind AND i.event_id = r.event_id AND i.campaign_id IS NOT NULL) AS marked
         FROM announce_requests r
         LEFT JOIN tournaments t ON t.id = r.event_id
         LEFT JOIN clubs k ON k.id = COALESCE(t.club_id, r.club_id)
         LEFT JOIN members a ON a.id = r.requested_by
         LEFT JOIN members s ON s.id = r.started_by
        WHERE r.event_kind = 'tournament' AND r.${OPEN} AND (?2 IS NULL OR r.id = ?2)
        ORDER BY r.created_at, r.rowid
        LIMIT 100`,
    )
    .bind(TOURNAMENTS_LIST_ID, id)
    .all<ListedRow>()
  return results ?? []
}

/** The draft's words through the letter cleaner, refused in the letter's own words, or with no words of its own. */
async function cleanedDraft(subject: string, bodyHtml: string): Promise<{ cleaned: string } | Response> {
  const letter = await cleanedLetter(bodyHtml, 'save')
  if ('refused' in letter) return errorResponse(letter.refused.error, letter.refused.status)
  if (sendGap({ subject, bodyHtml: letter.cleaned }) !== null) return errorResponse(EMPTY_DRAFT_WORDS, 400)
  return letter
}

/** Whether an error is the one-open index refusing a second open request. */
const isOneOpen = (err: unknown) => err instanceof Error && /UNIQUE constraint failed|announce_requests_one_open/.test(err.message)

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/**
 * The events the member runs and may be asked about now (GET ?mine=1): not yet over in Central time, a tournament of
 * the club they represent or one they direct, soonest first; each checked again with canManageTournament, so the list
 * never holds an event the event read would refuse them; kept when it may be asked for or already has a request. An
 * LCA admin sends rather than asks, so is answered none. Three times MINE_MAX rows are read and the list stops at
 * MINE_MAX kept, so hidden drafts dated first do not crowd out an event that may be asked for.
 */
async function mineRead(db: D1Database, member: MemberRow, nowMs: number = Date.now()): Promise<AnnounceRequestMine> {
  if (member.role === 'lca_admin' || member.role === 'guest') return { mode: 'mine', events: [] }
  const today = centralDate(nowMs)
  const clubId = member.role === 'club_rep' ? member.club_id : null
  const { results } = await db
    .prepare(
      `SELECT t.id, t.name, t.date, t.status FROM tournaments t
        WHERE ((?1 IS NOT NULL AND t.club_id = ?1) OR t.id IN (SELECT tournament_id FROM tournament_directors WHERE member_id = ?2))
          AND COALESCE(t.end_date, t.date) >= ?3
        ORDER BY t.date ASC, t.id ASC LIMIT ?4`,
    )
    .bind(clubId, member.id, today, MINE_MAX * 3)
    .all<{ id: string; name: string; date: string; status: string }>()
  const events: AnnounceRequestMine['events'] = []
  for (const row of results ?? []) {
    if (events.length >= MINE_MAX) break
    if (!(await canManageTournament(db, member, row.id))) continue
    const read = await eventRead(db, row.id, nowMs)
    if (!read.canAsk && read.state === 'none') continue
    events.push({
      eventId: row.id,
      eventName: row.name,
      startDate: row.date,
      state: read.state,
      askedAt: read.request?.askedAt ?? null,
      sentCount: read.sentCount,
      sentAt: read.sentAt,
      canAsk: read.canAsk,
      finished: row.status === 'completed',
    })
  }
  return { mode: 'mine', events }
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!switchedOn()) return pageNotFound()
  const eventId = eventOf(context.request)
  if (eventId instanceof Response) return eventId
  const db = context.env.DB
  if (eventId === null && new URL(context.request.url).searchParams.get('mine') === '1') {
    const authed = await requireAuthedMember(context.request, context.env)
    if (isResponse(authed)) return authed
    return jsonResponse(await mineRead(db, authed.member))
  }
  if (eventId !== null) {
    const authed = await requireTournamentManager(context.request, context.env, eventId)
    if (isResponse(authed)) return authed
    return jsonResponse(await eventRead(db, eventId))
  }
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed
  const id = new URL(context.request.url).searchParams.get('id')
  const onDay = centralDate(Date.now())
  if (id !== null) {
    const row = (await openRows(db, id))[0]
    if (!row) return errorResponse(NOT_FOUND, 404)
    const body: AnnounceRequestOne = { mode: 'one', request: { ...listed(row, onDay), bodyHtml: row.body_html } }
    return jsonResponse(body)
  }
  const body: AnnounceRequestOpen = { mode: 'open', requests: (await openRows(db, null)).map((row) => listed(row, onDay)) }
  return jsonResponse(body)
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!switchedOn()) return pageNotFound()
  const eventId = eventOf(context.request)
  if (eventId instanceof Response) return eventId
  if (eventId === null) return errorResponse(NO_EVENT_ASK_WORDS, 400)
  const authed = await requireTournamentManager(context.request, context.env, eventId)
  if (isResponse(authed)) return authed
  const ask = await parseBody(context.request, announceRequestAskSchema)
  if (ask instanceof Response) return ask

  const draft = await cleanedDraft(ask.subject, ask.bodyHtml)
  if (draft instanceof Response) return draft

  const db = context.env.DB
  const { fault, facts } = await askFault(db, eventId, Date.now())
  if (fault !== null) return errorResponse(askRefusalWords(fault), 409)
  // Counted only once the draft and the event pass, so a refused ask uses none of the hour's requests.
  const counted = await limit(context.env, context.request, LIMIT_ROUTE, { perHour: ASKS_AN_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? ASK_BUSY_WORDS : ASK_CANNOT_NOW_WORDS, counted.status)
  try {
    const made = await db
      .prepare(
        `INSERT INTO announce_requests (id, event_kind, event_id, club_id, requested_by, subject, body_html)
         SELECT lower(hex(randomblob(16))), 'tournament', ?1, ?2, ?3, ?4, ?5
          WHERE NOT EXISTS (SELECT 1 FROM announce_requests WHERE event_kind = 'tournament' AND event_id = ?1 AND ${OPEN})`,
      )
      .bind(eventId, facts?.clubId ?? null, authed.member.id, ask.subject, draft.cleaned)
      .run()
    if (made.meta.changes !== 1) return errorResponse(askRefusalWords('open'), 409)
  } catch (err) {
    if (isOneOpen(err)) return errorResponse(askRefusalWords('open'), 409)
    throw err
  }
  return jsonResponse(await eventRead(db, eventId), 201)
}

export const onRequestPut: PagesFunction<Env> = async (context) => {
  if (!switchedOn()) return pageNotFound()
  const eventId = eventOf(context.request)
  if (eventId instanceof Response) return eventId
  if (eventId === null) return errorResponse(NO_EVENT_ASK_WORDS, 400)
  const authed = await requireTournamentManager(context.request, context.env, eventId)
  if (isResponse(authed)) return authed
  const save = await parseBody(context.request, announceRequestSaveSchema)
  if (save instanceof Response) return save
  const draft = await cleanedDraft(save.subject, save.bodyHtml)
  if (draft instanceof Response) return draft

  const db = context.env.DB
  const [saved, read] = await db.batch([
    db
      .prepare(
        `UPDATE announce_requests SET subject = ?4, body_html = ?5, version = version + 1, updated_at = datetime('now')
          WHERE id = ?1 AND event_kind = 'tournament' AND event_id = ?2 AND status = 'asked' AND version = ?3`,
      )
      .bind(save.id, eventId, save.version, save.subject, draft.cleaned),
    db.prepare(`SELECT status, version FROM announce_requests WHERE id = ?1 AND event_kind = 'tournament' AND event_id = ?2`).bind(save.id, eventId),
  ])
  if (saved?.meta.changes !== 1) {
    const row = (read?.results as Array<{ status: string; version: number }> | undefined)?.[0]
    if (!row) return errorResponse(NOT_FOUND, 404)
    if (row.status === 'being_written') return errorResponse(STARTED_WORDS, 409)
    if (row.status !== 'asked') return errorResponse(CLOSED_WORDS, 409)
    return errorResponse(CHANGED_WORDS, 409)
  }
  return jsonResponse(await eventRead(db, eventId))
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  if (!switchedOn()) return pageNotFound()
  const signedIn = await requireAuthedMember(context.request, context.env)
  if (isResponse(signedIn)) return signedIn
  const close = await parseBody(context.request, announceRequestCloseSchema)
  if (close instanceof Response) return close

  const db = context.env.DB
  const row = await db
    .prepare(`SELECT id, event_id, status FROM announce_requests WHERE id = ?1 AND event_kind = 'tournament'`)
    .bind(close.id)
    .first<{ id: string; event_id: string; status: string }>()
  if (!row) return errorResponse(NOT_FOUND, 404)

  // A reason means a decline, by LCA's senders alone; no reason means a withdrawal, by a manager of the event.
  if (close.reason !== undefined) {
    const standing = await listMailerStanding(db, signedIn.member, MAIL_LISTS_ON)
    if (standing === 'forbidden' || standing === 'list_mailers_only') return errorResponse(NOT_FOUND, 404)
    const authed = await requireListMailer(context.request, context.env)
    if (isResponse(authed)) return authed
    if (!isDeclineReason(close.reason)) return errorResponse(DECLINE_REASON_WORDS, 400)
    const [declined] = await db.batch([
      db
        .prepare(
          `UPDATE announce_requests SET status = 'declined', closed_by = ?3, closed_reason = ?4, started_by = NULL, version = version + 1, updated_at = datetime('now')
            WHERE id = ?1 AND event_kind = 'tournament' AND event_id = ?2 AND ${OPEN}`,
        )
        .bind(row.id, row.event_id, authed.member.id, close.reason),
      db.prepare(`UPDATE newsletter_issues SET request_id = NULL WHERE request_id = ?1 AND campaign_id IS NULL`).bind(row.id),
    ])
    if (declined?.meta.changes !== 1) return errorResponse(CLOSED_WORDS, 409)
    // The decline stands whatever the email does; a request closed meanwhile never reaches here, so it is told once.
    await tellDeclined(context.env, context.request, authed.member, { requestId: row.id, eventId: row.event_id, reason: close.reason })
    const body: AnnounceRequestClosed = { id: row.id, status: 'declined', closedReason: close.reason }
    return jsonResponse(body)
  }

  if (!(await canManageTournament(db, signedIn.member, row.event_id))) return errorResponse(NOT_FOUND, 404)
  // An LCA admin's role counts only with the second step, as requireTournamentManager asks it on the other methods.
  const step = adminStepMissing(context.request, signedIn.member)
  if (step) return step
  if (row.status === 'being_written') return errorResponse(STARTED_NO_WITHDRAW_WORDS, 409)
  const reason = withdrawnReason(Date.now())
  const withdrawn = await db
    .prepare(
      `UPDATE announce_requests SET status = 'withdrawn', closed_by = ?3, closed_reason = ?4, version = version + 1, updated_at = datetime('now')
        WHERE id = ?1 AND event_kind = 'tournament' AND event_id = ?2 AND status = 'asked'`,
    )
    .bind(row.id, row.event_id, signedIn.member.id, reason)
    .run()
  if (withdrawn.meta.changes !== 1) {
    // A Start that took the request between the read and the write: it is being written now, not closed.
    const now = await db.prepare('SELECT status FROM announce_requests WHERE id = ?1').bind(row.id).first<{ status: string }>()
    return errorResponse(now?.status === 'being_written' ? STARTED_NO_WITHDRAW_WORDS : CLOSED_WORDS, 409)
  }
  const body: AnnounceRequestClosed = { id: row.id, status: 'withdrawn', closedReason: reason }
  return jsonResponse(body)
}
