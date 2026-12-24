// src/areas/admin/api.ts
//
// The admin area's calls to the site's API: support tickets and the
// contact form, email campaigns, site announcements, acting as a member,
// and the audit log.
//
// Moved whole from src/lib/api.ts by scripts/split-api.ts, following
// scripts/moves/api-split.json. src/lib/api.ts re-exports everything here,
// so pages and components may keep importing from '@/lib/api'. A type
// another area owns is imported from that area's api.ts, never from
// '@/lib/api', which re-exports this file.

import { ApiError, authHeaders, handleResponse } from '@/lib/http'

/**
 * Opens a support ticket, optionally routed to a board seat.
 *
 * authHeaders (not bare Content-Type): a logged-in submitter gets their
 * member_id bound to the ticket, which is what lets them reopen it from
 * /support later. Guests are unaffected — the Authorization header is only
 * added when a session exists, and the endpoint accepts anonymous requests.
 */
export async function submitContact(data: {
  name: string
  email: string
  subject: string
  body: string
  /** Seat slug, e.g. 'scholastic-director'. Omit for a general inquiry. */
  seatRef?: string
  /** 'missing-years' for the Champions tab's card, which the server counts per place. */
  source?: 'missing-years'
  /** The spam check's token; sent only when the site is built with a site key. */
  token?: string
}): Promise<{ ticketId: string; routedTo: string | null }> {
  const response = await fetch('/api/contact', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(data),
  })
  return handleResponse(response)
}

// ── Support tickets ──────────────────────────────────────────────

export interface ApiSupportTicket {
  id: string
  /** Staff/board reference, e.g. 1042. Only admin and board endpoints return it. */
  number?: number | null
  subject: string
  status: string
  created_at: string
  updated_at: string
  message_count: number
  last_message: string
}

export interface ApiSupportMessage {
  id: string
  ticket_id: string
  sender_type: string
  body: string
  created_at: string
}

export async function createSupportTicket(data: {
  name: string
  email: string
  subject: string
  body: string
  /** The spam check's token; sent only when the site is built with a site key. */
  token?: string
}): Promise<{ ticketId: string }> {
  // authHeaders (not bare Content-Type): logged-in creators get their
  // member_id bound to the ticket, which is what lets them open it later.
  // Guests are unaffected — the Authorization header is only added when a
  // session exists, and the endpoint accepts anonymous requests.
  const response = await fetch('/api/support', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(data),
  })
  return handleResponse(response)
}

export async function getMyTickets(): Promise<{
  tickets: ApiSupportTicket[]
}> {
  const response = await fetch('/api/support', {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export async function getTicket(id: string): Promise<{
  ticket: ApiSupportTicket
  messages: ApiSupportMessage[]
}> {
  const response = await fetch(`/api/support/${id}`, {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export async function replyToTicket(
  ticketId: string,
  body: string,
): Promise<void> {
  const response = await fetch(`/api/support/${ticketId}`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ body }),
  })
  return handleResponse(response)
}

export async function adminGetTickets(status?: string): Promise<{
  tickets: ApiSupportTicket[]
}> {
  const url = status ? `/api/admin/support?status=${status}` : '/api/admin/support'
  const response = await fetch(url, { headers: await authHeaders() })
  return handleResponse(response)
}

export async function adminUpdateTicket(
  ticketId: string,
  status: string,
): Promise<void> {
  const response = await fetch(`/api/admin/support/${ticketId}`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify({ status }),
  })
  return handleResponse(response)
}

/** Permanently deletes a ticket and its messages (admins only). */
export async function adminDeleteTicket(ticketId: string): Promise<void> {
  const response = await fetch(`/api/admin/support/${ticketId}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export async function adminReplyToTicket(
  ticketId: string,
  body: string,
): Promise<void> {
  const response = await fetch(`/api/admin/support/${ticketId}`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ body }),
  })
  return handleResponse(response)
}

export async function adminGetTicket(id: string): Promise<{
  ticket: ApiSupportTicket
  messages: ApiSupportMessage[]
}> {
  const response = await fetch(`/api/admin/support/${id}`, {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

// ── Append to src/lib/api.ts ──────────────────────────────────────────────────
// Uses the same handleResponse<T>() helper already defined earlier in this file.

export interface ApiCampaign {
  /** A send, or a letter to chosen people given a time that has not gone (campaignsResponseSchema in domain/contracts/campaigns.ts). */
  kind?: 'campaign' | 'schedule'
  id: string
  subject: string
  total_recipients: number
  sent_count: number
  failed_count: number
  /** 'scheduled' for a letter to chosen people waiting for its time, 'held' for one the worker held or that is 6 hours late. */
  status: 'sending' | 'completed' | 'failed' | 'scheduled' | 'held'
  created_at: string
  completed_at: string | null
  /** The time a letter to chosen people is or was to go, in UTC as the table keeps its times; empty for a send made at once. */
  send_at?: string | null
  /** Who gave or last changed that time, by name. */
  scheduled_by_name?: string | null
  /** Why a letter given a time was not sent, in words, as the worker wrote it. */
  held_reason?: string | null
  /** The list a newsletter's send went on; null for a Group email campaign, which the page may stop while it sends. */
  list_id?: string | null
}

export async function getCampaigns(): Promise<ApiCampaign[]> {
  const response = await fetch('/api/admin/campaigns', {
    headers: await authHeaders(),
  })
  const data = await handleResponse<{ campaigns: ApiCampaign[] }>(response)
  return data.campaigns
}

export async function createCampaign(payload: {
  subject: string
  bodyHtml: string
  includeMemberIds?: string[]
  /** The hand-picked people and typed-in addresses alone: the server refuses any other send (decision 107). */
  onlySelected: true
  /** Addresses that don't have an account. */
  extraEmails?: string[]
  /** When to send it, as send_at holds a time (centralInstant's sendAt); left out, it is sent now. Taken only while mailLater is on. */
  sendAt?: string
}): Promise<{ campaignId?: string; scheduleId?: string; totalRecipients: number; status: string; sendAt?: string }> {
  const response = await fetch('/api/admin/campaigns', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse(response)
}

/**
 * PUT /api/admin/campaigns/:id/schedule: a waiting letter to chosen people given a new time, by the id POST answered
 * with (scheduleId), the time as send_at holds one (centralInstant's sendAt). A refusal throws ApiError in the server's
 * words (campaignScheduleResponseSchema in domain/contracts/campaigns.ts).
 */
export async function changeCampaignSchedule(scheduleId: string, sendAt: string): Promise<{
  scheduleId: string
  status: 'scheduled'
  changed: boolean
  schedule: { sendAt: string; scheduledBy: string | null; scheduledAt: string }
}> {
  const response = await fetch(`/api/admin/campaigns/${encodeURIComponent(scheduleId)}/schedule`, {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify({ sendAt }),
  })
  return handleResponse(response)
}

/** DELETE /api/admin/campaigns/:id/schedule, "Stop it": the waiting letter is never sent. A refusal throws ApiError in the server's words. */
export async function stopCampaignSchedule(scheduleId: string): Promise<{ scheduleId: string; status: 'stopped'; heldReason: string; notSent: number }> {
  const response = await fetch(`/api/admin/campaigns/${encodeURIComponent(scheduleId)}/schedule`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export async function sendTestCampaignEmail(payload: {
  email: string
  subject: string
  bodyHtml: string
}): Promise<{ sent: true }> {
  const response = await fetch('/api/admin/campaigns/test', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse(response)
}

/** One member a letter's picker may add, as GET /api/admin/mail/people-search answers (mailPersonSchema): never an address. */
export interface ApiMailPerson {
  id: string
  name: string
  /** For a name two or more members share: the start of the member's own address, then "•••", to tell them apart. */
  hint?: string
}

/**
 * GET /api/admin/mail/people-search: one page of the members whose names hold the words, by name, and whether there are
 * more. Fewer than two characters, or words with an @, find no one. A refusal throws ApiError in the server's words.
 */
export async function searchMailPeople(words: string, page: { limit?: number; offset?: number } = {}): Promise<{ people: ApiMailPerson[]; more: boolean }> {
  const query = new URLSearchParams({ q: words })
  if (page.limit !== undefined) query.set('limit', String(page.limit))
  if (page.offset !== undefined) query.set('offset', String(page.offset))
  const response = await fetch(`/api/admin/mail/people-search?${query.toString()}`, {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/** What POST /api/admin/campaigns/:id/stop answers (groupEmailStopResponseSchema): the addresses not sent, and those sent before the stop. */
export interface ApiCampaignStopped {
  stopped: number
  sent: number
}

/** Stops one Group email campaign that is sending. A refusal throws ApiError with the server's own words. */
export async function stopCampaign(id: string): Promise<ApiCampaignStopped> {
  const response = await fetch(`/api/admin/campaigns/${encodeURIComponent(id)}/stop`, {
    method: 'POST',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export interface ApiCampaignRecipient {
  id: string
  email: string
  full_name: string
  /** A member found by the names-only search whose name others share: the hint shown under the name; never sent. */
  hint?: string
}

// The LCA newsletter in Group email (WS16 step 5): its four methods under /api/admin/mail/newsletter, behind
// requireListMailer, each answering 404 while the newsletter is switched off on the server. Their answers are the
// contracts in domain/contracts/mail.ts, written here by hand, as ApiCampaign is, since no area module but events' and
// membership's imports from @domain (test/unit/api-split-modules.test.ts). A refusal throws ApiError with the server's
// own words, which the page shows as they are.

/** What GET /api/admin/mail/newsletter answers (newsletterSummaryResponseSchema). */
export interface ApiNewsletter {
  list: { id: string; name: string }
  /** The newsletter's From line, as the server gives it. */
  from: string
  /** The service that sends now: 'resend' while the newsletter waits for Amazon SES. */
  sendsThrough: string
  summary: {
    /** Every address in the audience; the three after it may overlap. */
    addresses: number
    turnedOff: number
    stoppedAll: number
    doNotSend: number
    /** The addresses the next send goes to. */
    willGet: number
    /** The last 10 newsletter sends, newest first. */
    recent: Array<{
      id: string
      subject: string
      totalRecipients: number
      sentCount: number
      failedCount: number
      skippedCount: number
      status: 'sending' | 'completed' | 'failed'
      createdAt: string
      completedAt: string | null
    }>
    /** Why the newsletter that is sending waits, in the server's words, or null. */
    waits: string | null
  }
}

/** What POST /api/admin/mail/newsletter answers once it has made a send (newsletterResponseSchema). */
export interface ApiNewsletterSent {
  campaignId: string
  totalRecipients: number
  status: 'sending'
}

/** What POST /api/admin/mail/newsletter/stop answers (newsletterStopResponseSchema): the addresses the stop kept it from. */
export interface ApiNewsletterStopped {
  stopped: number
}

/**
 * The two kinds of letter the Newsletter page's calls serve (WS16 part 3, change E), as ?kind= names them on the server
 * (domain/mail/letterKinds.ts): the LCA newsletter, and a club tournament announcement on LCA tournament email. Written
 * here by hand, as the contracts are.
 */
export type NewsletterKind = 'newsletter' | 'tournament'

/**
 * The query a call adds for its kind: none for the newsletter, so every request the page made before the kinds is made
 * byte for byte as it was, and "?kind=tournament" for an announcement. Each call keeps its path's literal first, so the
 * route audit still reads it.
 */
export function kindQuery(kind: NewsletterKind): string {
  return kind === 'tournament' ? '?kind=tournament' : ''
}

/** The count and the last sends of the kind's list: the newsletter's, or LCA tournament email's. */
export async function getNewsletter(kind: NewsletterKind = 'newsletter'): Promise<ApiNewsletter> {
  const response = await fetch('/api/admin/mail/newsletter' + kindQuery(kind), {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/** Sends the newsletter to its list. Refused with 409 while Resend sends and while one is sending. */
export async function sendNewsletter(payload: { subject: string; bodyHtml: string }): Promise<ApiNewsletterSent> {
  const response = await fetch('/api/admin/mail/newsletter', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse(response)
}

/**
 * Sends one test of the newsletter as written to one address, with the real footer and links for it. `service` asks
 * for the test through Amazon SES, which the server allows an LCA admin alone. For the media manager the server takes
 * only their own account's address.
 */
export async function sendNewsletterTest(payload: { to: string; subject: string; bodyHtml: string; service?: 'ses' }): Promise<{ sent: true }> {
  const response = await fetch('/api/admin/mail/newsletter/test', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse(response)
}

/** Stops the newsletter that is sending: the addresses not yet reached do not get it. */
export async function stopNewsletter(kind: NewsletterKind = 'newsletter'): Promise<ApiNewsletterStopped> {
  const response = await fetch('/api/admin/mail/newsletter/stop' + kindQuery(kind), {
    method: 'POST',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

// The newsletter's own page (WS16 part two, page step 3): its four methods under /api/admin/mail/newsletter/issue and
// /issues, behind requireListMailer, each answering 404 while the page is switched off on the server. Their answers are
// the contracts in domain/contracts/newsletter.ts, written here by hand, as the newsletter's above are. The page's
// own files under src/areas/admin/newsletter call them.

/** One letter as the server keeps it (newsletterLetterSchema): its words are the cleaner's own, its times the database's. */
export interface ApiNewsletterLetter {
  id: string
  /** 1 when the letter is made, one more at each write; a save sends the version it read. */
  version: number
  monthLabel: string
  subject: string
  /** The inbox preview line. */
  preheader: string
  bodyHtml: string
  createdAt: string
  updatedAt: string
  /** The newsletter's "Add the official LCA logo": present, and false, only on a letter a person turned it off for. */
  logo?: false
}

/** A letter's time (sending later): send_at in UTC, as the table keeps its times, to read in Central; who gave it, by name; and when. */
export interface ApiNewsletterSchedule {
  sendAt: string
  scheduledBy: string | null
  scheduledAt: string
}

/**
 * What GET .../issue adds about sending the open letter later, while the server's switch for it is on: its time; why a
 * letter given a time was not sent; who it goes to, the extra addresses only to an LCA admin or the president (null to
 * anyone else, with their count); and the facts the Send's question warns with.
 */
export interface ApiNewsletterLater {
  /** Where it stands, read from the letter's row at each read: a draft (no time, or more than 6 hours past it), scheduled, or not sent yet from 15 minutes past its time. */
  status: 'draft' | 'scheduled' | 'not_sent_yet'
  schedule: ApiNewsletterSchedule | null
  heldReason: string | null
  choice: { alsoEnded: boolean; extraEmails: string[] | null; extraCount: number } | null
  sameAsLastSent: boolean
  /** The words are still the ones the letter was given (its Start's, a starter untouched, or none): the worker would hold it as unchanged. */
  sameAsStarted: boolean
  sentInLast12Hours: boolean
  /** The last newsletter's time, as the table keeps its times (the time asked for when the schedule sent it), or null when none has gone. */
  lastSentAt: string | null
}

/** What GET /api/admin/mail/newsletter/issue answers, and POST .../issue/start once it has started a letter. */
export interface ApiNewsletterIssue {
  issue: ApiNewsletterLetter | null
  state: 'none' | 'draft'
  /** Who wrote to the letter last, by name; null once their account is gone. */
  lastSavedBy: string | null
  lastSavedAt: string | null
  /** Sending later, from GET alone, while the server's switch for it is on and a letter is open. */
  later?: ApiNewsletterLater
  /** A club tournament announcement's club and event, from GET alone, for the tournament kind while a letter is open. */
  announcement?: ApiNewsletterAnnouncement
}

/**
 * What GET .../issue?kind=tournament adds about an open announcement (newsletterAnnouncementSchema, change B): the club's
 * id and name, read now (none for one of LCA's own events, or once the club is gone); the event's facts copied at Start,
 * as a loose record the page checks before it draws them (isEventFacts), or null; whether the live facts now differ, with
 * the server's words for it; and the lasting cause that would hold it now, a key of ANNOUNCEMENT_HELD_WORDS, or null.
 */
export interface ApiNewsletterAnnouncement {
  clubId: string | null
  clubName: string | null
  event: Record<string, unknown> | null
  factsChanged: boolean
  factsChangedWords: string | null
  eventFault: string | null
}

/** One event an announcement may be started for (newsletterEventsResponseSchema, change D), its public columns alone. */
export interface ApiAnnouncementEvent {
  kind: 'tournament' | 'listing'
  id: string
  name: string
  /** "YYYY-MM-DD". */
  startDate: string
  endDate: string
  city: string | null
  clubId: string | null
  clubName: string | null
  /** How many announcements it already had. */
  announcements: number
  /** False once it had the most it may have, with a note in words. */
  available: boolean
  note: string | null
}

/** What a save answers once it has saved: the new version, when, and the stored letter when the cleaner changed it, else null. */
export interface ApiNewsletterIssueSaved {
  id: string
  version: number
  savedAt: string
  bodyHtml: string | null
}

/**
 * What a save or a start refused with 409 answers, nothing written: why, who did it, by name, and when. 'changed' when
 * someone wrote to the letter after it was read, 'sent' or 'set_aside' when it was sent or a new letter took its place.
 * Since sending later (newsletterIssueRefusedSchema): 'scheduled' for a start while the letter holds a time (who gave it,
 * and when), 'sending' for a start or a time while a newsletter is sending (who sent it, and when), and 'closed' for a
 * save once a scheduled letter has closed for changes (who scheduled it, and when), each with the server's own words.
 */
export interface ApiNewsletterIssueRefused {
  error: string
  reason: 'changed' | 'sent' | 'set_aside' | 'scheduled' | 'sending' | 'closed'
  changedBy: string | null
  changedAt: string
}

/** One of the last newsletters, without its words: a letter sent or set aside, or a send on the list with no letter. */
export interface ApiLastNewsletter {
  issueId: string | null
  campaignId: string | null
  /** '' for a send with no letter. */
  monthLabel: string
  subject: string
  state: 'sending' | 'completed' | 'failed' | 'set_aside'
  at: string
  by: string | null
  /** How many a send went to; null for a letter never sent. */
  totalRecipients: number | null
}

/** The newsletter's open letter, or none, with who wrote to it last and when. */
export async function getNewsletterIssue(kind: NewsletterKind = 'newsletter'): Promise<ApiNewsletterIssue> {
  const response = await fetch('/api/admin/mail/newsletter/issue' + kindQuery(kind), {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/**
 * Saves the open letter, by the id and version the page read (id null and version 0 for the first save when it read
 * none). A 409 is answered, not thrown, so the page keeps the person's words and can name who changed the letter and
 * when; every other refusal throws ApiError with the server's words. A 400 that names a field (parseBody's `fields`)
 * throws that field's words, the first when it names more, since they say what to mend where the sentence above them
 * does not. A 400 or a 413 that brings no words of the server's own, as an empty body or a page from the edge, throws
 * with no words, so the page says it could not save rather than give a status code.
 *
 * As the page is left, the page sends the save with sign-in headers it read ahead and `keepalive`, so the request
 * starts at once, before the page goes, and outlives it (the newsletter's own page, WS16 part two, page step 4).
 */
export async function saveNewsletterIssue(payload: {
  id: string | null
  version: number
  monthLabel: string
  subject: string
  preheader: string
  bodyHtml: string
  /** A club tournament announcement only (change B): true copies its event's live facts again, as a Start would. */
  takeEventFacts?: boolean
  /** The newsletter's "Add the official LCA logo"; left out, the server leaves the choice as stored. */
  logo?: boolean
}, asPageGoes?: { headers: HeadersInit; keepalive: true }, kind: NewsletterKind = 'newsletter'): Promise<{ saved: ApiNewsletterIssueSaved } | { refused: ApiNewsletterIssueRefused }> {
  const response = await fetch('/api/admin/mail/newsletter/issue' + kindQuery(kind), {
    method: 'PUT',
    headers: asPageGoes ? asPageGoes.headers : await authHeaders(),
    body: JSON.stringify(payload),
    ...(asPageGoes ? { keepalive: true } : {}),
  })
  if (response.status === 409) {
    const refused = (await response.clone().json().catch(() => null)) as ApiNewsletterIssueRefused | null
    if (refused && typeof refused.reason === 'string') return { refused }
  }
  if (response.status === 400 || response.status === 413) {
    const refused = (await response.clone().json().catch(() => null)) as { error?: unknown; fields?: unknown } | null
    const words = response.status === 400 && refused && typeof refused.fields === 'object' && refused.fields !== null ? Object.values(refused.fields)[0] : undefined
    if (typeof words === 'string' && words !== '') throw new ApiError(words, 400)
    if (typeof refused?.error !== 'string' || refused.error === '') throw new ApiError('', response.status)
  }
  return { saved: await handleResponse<ApiNewsletterIssueSaved>(response) }
}

/**
 * POST /api/admin/mail/newsletter/picture: a picture for the letter, the JPEG the page has made at most 600 pixels
 * wide. Answers its address on the site's own storage and its size; a refusal throws ApiError with the server's words.
 */
export async function uploadLetterPicture(picture: Blob): Promise<{ src: string; width: number; height: number }> {
  const headers = new Headers(await authHeaders())
  headers.set('Content-Type', 'image/jpeg')
  const response = await fetch('/api/admin/mail/newsletter/picture', { method: 'POST', headers, body: picture })
  return handleResponse<{ src: string; width: number; height: number }>(response)
}

/**
 * Starts a new letter for a month, from a blank letter or one of LCA's starters by its id (STARTER_IDS in
 * domain/mail/letter.ts), a past letter, a past send or a saved template. The open letter is set aside, its words kept, when it holds any.
 * An announcement (the tournament kind) names its event and, for a partner listing, its club; a start from a past
 * announcement or a template takes them from here, never from the copy.
 */
export async function startNewsletterIssue(payload: {
  from: 'blank' | 'monthly' | 'results-and-thanks' | 'short-notice' | 'club-tournament' | { issueId: string } | { campaignId: string } | { templateId: string } | { requestId: string; version: number }
  monthLabel: string
  event?: { kind: 'tournament' | 'listing'; id: string }
  clubId?: string
}, kind: NewsletterKind = 'newsletter'): Promise<{ started: ApiNewsletterIssue } | { refused: ApiNewsletterIssueRefused }> {
  const response = await fetch('/api/admin/mail/newsletter/issue/start' + kindQuery(kind), {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  })
  if (response.status === 409) {
    const refused = (await response.clone().json().catch(() => null)) as ApiNewsletterIssueRefused | null
    if (refused && typeof refused.reason === 'string') return { refused }
  }
  return { started: await handleResponse<ApiNewsletterIssue>(response) }
}

/** The last newsletters, at most 20, newest first, without their words; for the tournament kind, the last announcements. */
export async function getLastNewsletters(kind: NewsletterKind = 'newsletter'): Promise<{ issues: ApiLastNewsletter[] }> {
  const response = await fetch('/api/admin/mail/newsletter/issues' + kindQuery(kind), {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/**
 * Takes one of the last newsletters out of the list for everyone who may send it: a letter never sent is deleted, a sent
 * one only leaves the list. Every refusal throws ApiError with the server's words: 409 while it is sending or holds a
 * time, 404 once it is no longer on the list.
 */
export async function removeLastNewsletter(row: { issueId: string } | { campaignId: string }, kind: NewsletterKind = 'newsletter'): Promise<{ removed: 'deleted' | 'hidden' }> {
  const response = await fetch('/api/admin/mail/newsletter/issues' + kindQuery(kind), {
    method: 'DELETE',
    headers: await authHeaders(),
    body: JSON.stringify(row),
  })
  return handleResponse(response)
}

/**
 * The events an announcement may be started for (GET .../issue/start?kind=tournament, change D), soonest first, at most
 * 100. Only the tournament kind has them, so the call names that kind itself.
 */
export async function getAnnouncementEvents(): Promise<{ events: ApiAnnouncementEvent[] }> {
  const response = await fetch('/api/admin/mail/newsletter/issue/start' + kindQuery('tournament'), {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/** One saved template, without its words (newsletterTemplateSchema): its name, when it was saved, and by whom by first name. */
export interface ApiNewsletterTemplate {
  id: string
  name: string
  savedAt: string
  /** The first name of who saved it; null once that account is gone. */
  by: string | null
  version: number
}

/** A rename or a remove that changed nothing (newsletterTemplateChangedSchema): someone wrote to the template after the list was read. */
export interface ApiNewsletterTemplateChanged {
  error: string
  changedBy: string | null
  changedAt: string
}

/** The newsletter's saved templates, newest first, shared by everyone who may open the page. */
export async function getNewsletterTemplates(kind: NewsletterKind = 'newsletter'): Promise<{ templates: ApiNewsletterTemplate[] }> {
  const response = await fetch('/api/admin/mail/newsletter/templates' + kindQuery(kind), {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/**
 * Saves a copy of words as a template under a name: the letter on the page by its words, or a past newsletter by its
 * letter's or its send's id. The letter on the page is not changed. Every refusal throws ApiError with the server's
 * words: a 400 in the words of the field it names, as a save of the letter does, or with no words when the server gave
 * none.
 */
export async function saveNewsletterTemplate(
  payload: { name: string; bodyHtml: string } | { name: string; from: { issueId: string } | { campaignId: string } },
  kind: NewsletterKind = 'newsletter',
): Promise<ApiNewsletterTemplate> {
  const response = await fetch('/api/admin/mail/newsletter/templates' + kindQuery(kind), {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  })
  if (response.status === 400 || response.status === 413) {
    const refused = (await response.clone().json().catch(() => null)) as { error?: unknown; fields?: unknown } | null
    const words = response.status === 400 && refused && typeof refused.fields === 'object' && refused.fields !== null ? Object.values(refused.fields)[0] : undefined
    if (typeof words === 'string' && words !== '') throw new ApiError(words, 400)
    if (typeof refused?.error !== 'string' || refused.error === '') throw new ApiError('', response.status)
  }
  return (await handleResponse<{ template: ApiNewsletterTemplate }>(response)).template
}

/**
 * Renames a saved template, by the version read. A 409 that lost to someone's write since then is answered, not
 * thrown; a 409 for a name taken throws its words, and a 400 the words of the field it names.
 */
export async function renameNewsletterTemplate(
  payload: { id: string; version: number; name: string },
  kind: NewsletterKind = 'newsletter',
): Promise<{ saved: ApiNewsletterTemplate } | { changed: ApiNewsletterTemplateChanged }> {
  const response = await fetch('/api/admin/mail/newsletter/templates' + kindQuery(kind), {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  })
  if (response.status === 409) {
    const changed = (await response.clone().json().catch(() => null)) as ApiNewsletterTemplateChanged | null
    if (changed && typeof changed.changedAt === 'string') return { changed }
  }
  if (response.status === 400 || response.status === 413) {
    const refused = (await response.clone().json().catch(() => null)) as { error?: unknown; fields?: unknown } | null
    const words = response.status === 400 && refused && typeof refused.fields === 'object' && refused.fields !== null ? Object.values(refused.fields)[0] : undefined
    if (typeof words === 'string' && words !== '') throw new ApiError(words, 400)
    if (typeof refused?.error !== 'string' || refused.error === '') throw new ApiError('', response.status)
  }
  return { saved: (await handleResponse<{ template: ApiNewsletterTemplate }>(response)).template }
}

/**
 * Takes a saved template out of the list for everyone, by the version read; its words are kept on the server. A 409
 * that lost to someone's write since then is answered, not thrown.
 */
export async function removeNewsletterTemplate(
  payload: { id: string; version: number },
  kind: NewsletterKind = 'newsletter',
): Promise<{ removed: true } | { changed: ApiNewsletterTemplateChanged }> {
  const response = await fetch('/api/admin/mail/newsletter/templates' + kindQuery(kind), {
    method: 'DELETE',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  })
  if (response.status === 409) {
    const changed = (await response.clone().json().catch(() => null)) as ApiNewsletterTemplateChanged | null
    if (changed && typeof changed.changedAt === 'string') return { changed }
  }
  return handleResponse(response)
}

/**
 * "Send a test to me" (page step 6): a test of the stored letter, by the id and version the page holds, to the
 * signed-in account's own address, in the navy look with the real footer, through POST /api/admin/mail/newsletter/test's
 * second form, which the server takes only while the page is switched on there. It answers the address the test went
 * to. A 409 is answered, not thrown, as a save's is, with who changed, sent or replaced the letter and when; every
 * other refusal throws ApiError with the server's own words, or with none for an answer that brings none, as a page
 * from the edge, so the page says the test could not be sent rather than give a status code.
 */
export async function sendNewsletterIssueTest(
  payload: { issueId: string; version: number },
  kind: NewsletterKind = 'newsletter',
): Promise<{ sent: { to: string } } | { refused: ApiNewsletterIssueRefused }> {
  const response = await fetch('/api/admin/mail/newsletter/test' + kindQuery(kind), {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  })
  const answer = (await response.clone().json().catch(() => null)) as { error?: unknown; reason?: unknown; sent?: unknown; to?: unknown } | null
  if (response.status === 409 && answer && typeof answer.reason === 'string') return { refused: answer as unknown as ApiNewsletterIssueRefused }
  // A 200 is a test the mail service took; the address is said when the answer names it.
  if (response.ok && answer?.sent === true) return { sent: { to: typeof answer.to === 'string' ? answer.to : '' } }
  throw new ApiError(!response.ok && typeof answer?.error === 'string' ? answer.error : '', response.status)
}

/**
 * The page's real Send: the stored letter, by the id and version the page holds, to the newsletter list in its look,
 * through POST /api/admin/mail/newsletter/issue/send, which the server takes only while the page's Send is switched on
 * there. A 201 answers the send made and how many it goes to. A 409 that names a reason is answered, not thrown, as a
 * save's is, with who changed, sent or replaced the letter and when; every other refusal throws ApiError with the
 * server's own words, or with none for an answer that brings none.
 *
 * Since decision 85 the payload may widen the send (`alsoEnded`, `extraEmails`); with `countOnly` nothing is sent and
 * the 200 answers how many that choice would reach, counted by the server as the send counts. Since sending later
 * (decision 91), `keepStoredExtras` sends a draft to the typed addresses kept with its stored choice, which the server
 * reads from the letter, so the media manager, who sees how many and not which, sends to them.
 */
export async function sendNewsletterIssue(payload: {
  issueId: string
  version: number
  alsoEnded?: boolean
  extraEmails?: string[]
  countOnly?: boolean
  keepStoredExtras?: boolean
}, kind: NewsletterKind = 'newsletter'): Promise<{ sent: ApiNewsletterSent } | { refused: ApiNewsletterIssueRefused } | { count: number }> {
  const response = await fetch('/api/admin/mail/newsletter/issue/send' + kindQuery(kind), {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  })
  const answer = (await response.clone().json().catch(() => null)) as { error?: unknown; reason?: unknown; campaignId?: unknown; willGet?: unknown } | null
  if (payload.countOnly && response.status === 200 && answer && typeof answer.willGet === 'number') return { count: answer.willGet }
  if (response.status === 409 && answer && typeof answer.reason === 'string') return { refused: answer as unknown as ApiNewsletterIssueRefused }
  if (response.status === 201 && answer && typeof answer.campaignId === 'string') return { sent: answer as unknown as ApiNewsletterSent }
  throw new ApiError(!response.ok && typeof answer?.error === 'string' ? answer.error : '', response.status)
}

/**
 * Sending later: gives the open letter a Central day ("2026-12-07") and time ("09:00"), or changes it, through POST
 * /api/admin/mail/newsletter/issue/schedule, with who it goes to (each left out keeps what is stored); or, with
 * `stop`, "Do not send it", through DELETE. A 200 answers the letter's new version and its time. A 409 that names a
 * reason is answered, not thrown, as a save's is; every other refusal throws ApiError with the server's own words.
 */
export async function scheduleNewsletterIssue(
  payload: { issueId: string; version: number } & ({ day: string; time: string; alsoEnded?: boolean; extraEmails?: string[] } | { stop: true }),
  kind: NewsletterKind = 'newsletter',
): Promise<{ scheduled: { version: number; schedule: ApiNewsletterSchedule | null } } | { refused: ApiNewsletterIssueRefused }> {
  const stop = 'stop' in payload
  const response = await fetch('/api/admin/mail/newsletter/issue/schedule' + kindQuery(kind), {
    method: stop ? 'DELETE' : 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(stop ? { issueId: payload.issueId, version: payload.version } : payload),
  })
  const answer = (await response.clone().json().catch(() => null)) as { error?: unknown; reason?: unknown; version?: unknown; schedule?: unknown } | null
  if (response.status === 409 && answer && typeof answer.reason === 'string') return { refused: answer as unknown as ApiNewsletterIssueRefused }
  if (response.status === 200 && answer && typeof answer.version === 'number') {
    return { scheduled: { version: answer.version, schedule: (answer.schedule ?? null) as ApiNewsletterSchedule | null } }
  }
  throw new ApiError(!response.ok && typeof answer?.error === 'string' ? answer.error : '', response.status)
}

// The media manager (WS16 step 6): whether the signed-in member sends the newsletter as the media manager, which only
// Admin's pages and the account menu ask, through src/areas/admin/useMediaManager.ts, once a session.

/** What GET /api/me/media-manager answers (mediaManagerResponseSchema), about the person signed in and no one else. */
export interface ApiMediaManager {
  /** True for anyone but an LCA admin who holds the Media manager seat now, an officer or LCA Observer among them; false while the newsletter is off. */
  mediaManager: boolean
  /** Whether the session carries a second factor, which sending asks of the media manager only while MEDIA_MANAGER_NEEDS_SECOND_FACTOR is set. */
  secondFactor: boolean
}

/** Asks whether the person signed in is the media manager. The answer draws the page; the newsletter's guard is the grant. */
export async function getMediaManager(): Promise<ApiMediaManager> {
  const response = await fetch('/api/me/media-manager', {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export type AnnouncementTone = 'gold' | 'navy' | 'urgent' | 'info'

export type AnnouncementSize = 'default' | 'compact'

export interface ApiAnnouncement {
  id: string
  message: string
  linkUrl: string | null
  linkLabel: string | null
  tone: AnnouncementTone
  size: AnnouncementSize
}

/** Every banner that should be on screen now, in display order. */
export async function getAnnouncements(): Promise<{ announcements: ApiAnnouncement[] }> {
  const response = await fetch('/api/announcement')
  return handleResponse(response)
}

export interface ApiAdminAnnouncement {
  id: string
  enabled: number
  message: string
  link_url: string | null
  link_label: string | null
  tone: AnnouncementTone
  size: AnnouncementSize
  sort_order: number
  /** Both null means "on until switched off", which is how it used to work. */
  starts_at: string | null
  ends_at: string | null
  updated_at: string
}

export interface AnnouncementInput {
  enabled?: boolean
  message?: string
  linkUrl?: string | null
  linkLabel?: string | null
  tone?: AnnouncementTone
  size?: AnnouncementSize
  sortOrder?: number
  startsAt?: string | null
  endsAt?: string | null
}

export async function adminGetAnnouncements(): Promise<{ announcements: ApiAdminAnnouncement[] }> {
  const response = await fetch('/api/admin/announcement', { headers: await authHeaders() })
  return handleResponse(response)
}

export async function adminCreateAnnouncement(
  body: AnnouncementInput,
): Promise<{ announcement: ApiAdminAnnouncement }> {
  const response = await fetch('/api/admin/announcement', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse(response)
}

export async function adminUpdateAnnouncement(
  id: string,
  body: AnnouncementInput,
): Promise<{ announcement: ApiAdminAnnouncement }> {
  const response = await fetch(`/api/admin/announcement/${id}`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse(response)
}

export async function adminDeleteAnnouncement(id: string): Promise<void> {
  const response = await fetch(`/api/admin/announcement/${id}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  await handleResponse(response)
}

export interface ApiImpersonateResult {
  session: { access_token: string; refresh_token: string }
  member: { id: string; fullName: string; email: string }
}

export async function adminImpersonateMember(memberId: string): Promise<ApiImpersonateResult> {
  const response = await fetch(`/api/admin/impersonate/${memberId}`, {
    method: 'POST',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

/** Closes out the audit entry. Call with the admin's restored session. */
export async function adminEndImpersonation(
  targetMemberId: string | null,
): Promise<{ ok: true }> {
  const response = await fetch('/api/admin/impersonate/end', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ targetMemberId }),
  })
  return handleResponse(response)
}

export interface ApiAuditEntry {
  id: string
  /** Empty once the member who acted is deleted; actor_label then holds their name. */
  actor_id: string | null
  actor_email: string | null
  actor_label?: string | null
  action: string
  target_member_id: string | null
  target_label: string | null
  /** JSON string, shape depends on the action. */
  detail: string | null
  created_at: string
}

export async function adminGetAuditLog(params?: {
  action?: string
  limit?: number
}): Promise<ApiAuditEntry[]> {
  const query = new URLSearchParams()
  if (params?.action) query.set('action', params.action)
  if (params?.limit) query.set('limit', String(params.limit))

  const response = await fetch(`/api/admin/audit?${query}`, {
    headers: await authHeaders(),
  })
  const data = await handleResponse<{ entries: ApiAuditEntry[] }>(response)
  return data.entries
}

// ── The LCA admins' wait for a representative's club event (WS09 step 19) ──

// Kept with the call it serves rather than at the head of the file, so the
// lines of this block stay together. An import is hoisted wherever it sits.
import type {
  MemberImportRequest,
  MemberImportResponse,
  NameChecksResponse,
  NamesSplitRequest,
  NamesSplitResponse,
  TournamentApprovalRequest,
  TournamentApprovalResponse,
} from '@domain/contracts'

/**
 * POST /api/admin/tournaments/:id/approval: one of the wait's three moves,
 * Submit for LCA review, Approve and publish or Ask for changes with its
 * note. Answers the event's four columns after the move and, in words a
 * page shows as they come, whether the email went. A refusal rejects with
 * the server's own words; a note the server refuses rejects with the note
 * field's own words as `noteError` beside them, so the form ties them to
 * the field.
 */
export async function moveTournamentApproval(
  tournamentId: string,
  body: TournamentApprovalRequest,
): Promise<TournamentApprovalResponse> {
  const response = await fetch(`/api/admin/tournaments/${encodeURIComponent(tournamentId)}/approval`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  const noteError = response.ok
    ? undefined
    : await response.clone().json().then((data: { fields?: { note?: unknown } }) => data?.fields?.note, () => undefined)
  try {
    return await handleResponse<TournamentApprovalResponse>(response)
  } catch (err) {
    if (typeof noteError === 'string' && err instanceof Error) Object.assign(err, { noteError })
    throw err
  }
}

// ── Asking LCA to announce an event (WS16 part 3, change F) ──

// The calls of functions/api/admin/mail/announce-requests.ts, each answering 404 while the requests are switched off on
// the server. Their types are the contracts' own (domain/contracts/announceRequests.ts). The event pages (the clubs
// stream's change G) call the first four, for a tournament its reader may manage; the Newsletter page calls the last two
// and getOpenAnnounceRequests for LCA's senders. A refusal rejects with the server's own words.
import type {
  AnnounceRequestClosed,
  AnnounceRequestEvent,
  AnnounceRequestOne,
  AnnounceRequestMine,
  AnnounceRequestOpen,
  AutomationsResponse, ControlRoomResponse, ControlRoomRunResponse,
  NotDeliveredClearResponse,
  NotDeliveredResponse,
  QueueResponse,
} from '@domain/contracts'

/** One tournament's request as its managers read it: its state, the request or the version sent, and whether one may be opened. */
export type ApiAnnounceRequest = AnnounceRequestEvent

/** A tournament's request, for whoever may manage the tournament. */
export async function getAnnounceRequest(eventId: string): Promise<ApiAnnounceRequest> {
  const response = await fetch(`/api/admin/mail/announce-requests?eventKind=tournament&eventId=${encodeURIComponent(eventId)}`, {
    headers: await authHeaders(),
  })
  return handleResponse<ApiAnnounceRequest>(response)
}

/** Opens a request for a tournament with the draft's subject and words; answers the tournament's request as it now stands. */
export async function askAnnounce(eventId: string, draft: { subject: string; bodyHtml: string }): Promise<ApiAnnounceRequest> {
  const response = await fetch(`/api/admin/mail/announce-requests?eventKind=tournament&eventId=${encodeURIComponent(eventId)}`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(draft),
  })
  return handleResponse<ApiAnnounceRequest>(response)
}

/** Saves an asked request's draft at the version read. */
export async function saveAnnounceRequest(
  eventId: string,
  draft: { id: string; version: number; subject: string; bodyHtml: string },
): Promise<ApiAnnounceRequest> {
  const response = await fetch(`/api/admin/mail/announce-requests?eventKind=tournament&eventId=${encodeURIComponent(eventId)}`, {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify(draft),
  })
  return handleResponse<ApiAnnounceRequest>(response)
}

/** Withdraws an asked request, for a manager of its tournament. */
export async function withdrawAnnounceRequest(id: string): Promise<AnnounceRequestClosed> {
  const response = await fetch('/api/admin/mail/announce-requests', {
    method: 'DELETE',
    headers: await authHeaders(),
    body: JSON.stringify({ id }),
  })
  return handleResponse<AnnounceRequestClosed>(response)
}

/** LCA's senders' list of open requests, oldest first, at most 100; with an id, that one request with its words. */
export async function getOpenAnnounceRequests(): Promise<AnnounceRequestOpen> {
  const response = await fetch('/api/admin/mail/announce-requests', {
    headers: await authHeaders(),
  })
  return handleResponse<AnnounceRequestOpen>(response)
}

/** The events the person runs not yet over, each with its request's state, for Your tools on My LCA (part D of the one Email page). */
export async function getMyAnnounceRequests(): Promise<AnnounceRequestMine> {
  const response = await fetch('/api/admin/mail/announce-requests?mine=1', {
    headers: await authHeaders(),
  })
  return handleResponse<AnnounceRequestMine>(response)
}

/** One open request with its words, for LCA's senders. */
export async function getOpenAnnounceRequest(id: string): Promise<AnnounceRequestOne> {
  const response = await fetch(`/api/admin/mail/announce-requests?id=${encodeURIComponent(id)}`, {
    headers: await authHeaders(),
  })
  return handleResponse<AnnounceRequestOne>(response)
}

/** Declines an open request with one of the fixed reasons (DECLINE_REASONS in domain/mail/announceRequests.ts), for LCA's senders. */
export async function declineAnnounceRequest(id: string, reason: string): Promise<AnnounceRequestClosed> {
  const response = await fetch('/api/admin/mail/announce-requests', {
    method: 'DELETE',
    headers: await authHeaders(),
    body: JSON.stringify({ id, reason }),
  })
  return handleResponse<AnnounceRequestClosed>(response)
}

/**
 * POST /api/admin/members/import: one request of Admin's "Add past members"
 * (decision 103), at most 25 pieces of text with the run's id. Answers this
 * request's counts alone, never an address. A refusal rejects with the
 * server's own words.
 */
export async function importPastMembers(body: MemberImportRequest): Promise<MemberImportResponse> {
  const response = await fetch('/api/admin/members/import', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse<MemberImportResponse>(response)
}

/**
 * GET /api/admin/members/names: Admin's "Names to check" (nameParts). The
 * counts, and the first names whose first and last name are a guess to check.
 */
export async function adminGetNameChecks(): Promise<NameChecksResponse> {
  const response = await fetch('/api/admin/members/names', { headers: await authHeaders() })
  return handleResponse<NameChecksResponse>(response)
}

/**
 * POST /api/admin/members/names: one request of the step that splits the
 * names stored before the parts existed, from where the last one stopped.
 * Answers its counts and where the next starts, or null at the end.
 */
export async function adminSplitNames(body: NamesSplitRequest): Promise<NamesSplitResponse> {
  const response = await fetch('/api/admin/members/names', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse<NamesSplitResponse>(response)
}

// ── The Not delivered list (decision 107), behind mailTools ──

/** GET /api/admin/mail/not-delivered: the addresses mail no longer goes to since the cutover, and the bounce rate. */
export async function adminGetNotDelivered(): Promise<NotDeliveredResponse> {
  const response = await fetch('/api/admin/mail/not-delivered', { headers: await authHeaders() })
  return handleResponse(response)
}

/** POST /api/admin/mail/not-delivered/clear: takes one address off the list, so mail goes to it again. */
export async function adminClearNotDelivered(address: string): Promise<NotDeliveredClearResponse> {
  const response = await fetch('/api/admin/mail/not-delivered/clear', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ address }),
  })
  return handleResponse(response)
}

// ── The admin home (WS08, adminHome) ──

/** GET /api/admin/queue: every row of Needs attention, oldest first, and how many each source holds. */
export async function adminGetQueue(): Promise<QueueResponse> {
  const response = await fetch('/api/admin/queue', { headers: await authHeaders() })
  return handleResponse(response)
}

/** GET /api/admin/automations: the health of the scheduled jobs. */
export async function adminGetAutomations(): Promise<AutomationsResponse> {
  const response = await fetch('/api/admin/automations', { headers: await authHeaders() })
  return handleResponse(response)
}

/** GET /api/admin/control-room: the health of the site's parts and the wellness numbers (controlRoom). */
export async function adminGetControlRoom(): Promise<ControlRoomResponse> {
  const response = await fetch('/api/admin/control-room', { headers: await authHeaders() })
  return handleResponse(response)
}

/** POST /api/admin/control-room: runs one listed scheduled job now (jobRuns), and answers how it went. */
export async function adminRunJob(job: string): Promise<ControlRoomRunResponse> {
  const response = await fetch('/api/admin/control-room', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ action: 'run_job', job }) })
  return handleResponse(response)
}

/** POST /api/admin/automations/:id/seen: marks a failed run seen. */
export async function adminMarkAutomationSeen(runId: number): Promise<void> {
  const response = await fetch(`/api/admin/automations/${runId}/seen`, { method: 'POST', headers: await authHeaders(), body: '{}' })
  await handleResponse(response)
}

// ── Annual meeting details ───────────────────────────────────────

/** The meeting's join details (domain/meeting/details), each a string, empty where not filled in. */
export interface ApiMeetingDetails {
  title: string
  intro: string
  /** Central time, "YYYY-MM-DD HH:MM". */
  startsAt: string
  lengthMinutes: string
  agenda: string
  joinUrl: string
  meetingId: string
  passcode: string
  dialIn: string
  bannerLeadHours: string
  /** "off" keeps the site-wide banner from showing. */
  banner: string
}

/** The public page's details: only the fields that are filled in are present. */
export async function getMeetingDetails(): Promise<{ meeting: Partial<ApiMeetingDetails> }> {
  const response = await fetch('/api/meeting')
  return handleResponse(response)
}

/** The Admin form's details: all four, empty where not filled in. */
export async function adminGetMeetingDetails(): Promise<{ meeting: ApiMeetingDetails }> {
  const response = await fetch('/api/admin/meeting', { headers: await authHeaders() })
  return handleResponse(response)
}

export async function adminSaveMeetingDetails(body: ApiMeetingDetails): Promise<{ meeting: ApiMeetingDetails }> {
  const response = await fetch('/api/admin/meeting', {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse(response)
}
